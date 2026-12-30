import net from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';
import type { IpLocationInfo } from '../src/domain/types';

const SUCCESS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FAILURE_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const MAX_CACHE_ENTRIES = 2000;
const DEFAULT_LOOKUP_TIMEOUT_MS = 1800;

interface CacheEntry {
  value: IpLocationInfo;
  expiresAt: number;
}

const geoCache = new Map<string, CacheEntry>();
const inFlightLookups = new Map<string, Promise<IpLocationInfo>>();

/**
 * Normalizes IPv4, IPv4-with-port, bracketed IPv6, and IPv4-mapped IPv6 (`::ffff:1.2.3.4`).
 * Returns an empty string if the candidate is not a syntactically valid IPv4/IPv6 address.
 */
export function normalizeIpAddress(raw: string | undefined | null): string {
  let s = String(raw || '').trim();
  if (!s) return '';

  // Strip surrounding quotes if present (e.g., Forwarded: for="[2001:db8::1]:4711")
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }

  // Bracketed IPv6 with optional port: [::1]:1234 -> ::1
  const bracketMatch = /^\[([^\]]+)\](?::\d+)?$/.exec(s);
  if (bracketMatch) {
    s = bracketMatch[1];
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(s)) {
    // IPv4 with port: 41.90.64.1:54321 -> 41.90.64.1
    s = s.split(':')[0];
  }

  // Strip IPv6 zone index (e.g. fe80::1%eth0)
  const pctIdx = s.indexOf('%');
  if (pctIdx !== -1) {
    s = s.slice(0, pctIdx);
  }

  // Strip IPv4-mapped IPv6 prefix
  if (s.toLowerCase().startsWith('::ffff:')) {
    const mapped = s.slice(7);
    if (net.isIPv4(mapped)) {
      s = mapped;
    }
  }

  return net.isIP(s) ? s : '';
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const clean = normalizeIpAddress(ip);
  if (!clean) return false;

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number(n));
    const [a, b] = parts;
    if (a === 127 || a === 0) return true; // Loopback / unspecified
    if (a === 10) return true; // RFC1918 10.0.0.0/8
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 169 && b === 254) return true; // Link-local 169.254.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }

  const lower = clean.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local fc00::/7
  if (/^fe[89ab]/.test(lower)) return true; // Link-local fe80::/10
  return false;
}

function parseForwardedForList(raw: string | string[] | undefined): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const ips: string[] = [];
  for (const item of list) {
    for (const part of item.split(',')) {
      const normalized = normalizeIpAddress(part);
      if (normalized) ips.push(normalized);
    }
  }
  return ips;
}

function parseRfc7239Forwarded(raw: string | string[] | undefined): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const ips: string[] = [];
  for (const headerVal of list) {
    for (const entry of headerVal.split(',')) {
      const match = /\bfor=([^;\s]+)/i.exec(entry);
      if (match) {
        const normalized = normalizeIpAddress(match[1]);
        if (normalized) ips.push(normalized);
      }
    }
  }
  return ips;
}

/**
 * Extracts the best client IP address from reverse-proxy headers and socket fallbacks.
 * Prefers the first valid public IP in the proxy chain, falling back to private/local IPs if no public IP is present.
 */
export function pickClientIpFromHeaders(
  headers: IncomingHttpHeaders,
  fallbackIp?: string | null
): string {
  const candidates: string[] = [
    ...parseForwardedForList(headers['cf-connecting-ip']),
    ...parseForwardedForList(headers['true-client-ip']),
    ...parseForwardedForList(headers['x-real-ip']),
    ...parseForwardedForList(headers['x-forwarded-for']),
    ...parseRfc7239Forwarded(headers['forwarded']),
  ];

  const normalizedFallback = normalizeIpAddress(fallbackIp);
  if (normalizedFallback) {
    candidates.push(normalizedFallback);
  }

  const firstPublic = candidates.find((ip) => !isPrivateOrLoopbackIp(ip));
  if (firstPublic) return firstPublic;

  if (candidates.length > 0) return candidates[0];
  return 'unknown';
}

export function formatIpLocationLabel(parts: {
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
}): string {
  const city = String(parts.city || '').trim();
  const region = String(parts.region || '').trim();
  const country = String(parts.country || '').trim();
  const countryCode = String(parts.countryCode || '').trim().toUpperCase();

  const segments: string[] = [];
  if (city) segments.push(city);

  if (region) {
    const cityLower = city.toLowerCase();
    const regionLower = region.toLowerCase();
    const redundantWithCity =
      cityLower &&
      (regionLower === cityLower ||
        regionLower.startsWith(`${cityLower} `) ||
        cityLower.startsWith(`${regionLower} `));
    if (!redundantWithCity) {
      segments.push(region);
    }
  }

  if (country) {
    segments.push(country);
  } else if (countryCode) {
    segments.push(countryCode);
  }

  if (segments.length === 0) return 'Unknown location';

  const joined = segments.join(', ');
  if (joined.length > 36 && segments.length === 3 && countryCode) {
    // Keep compact for narrow dashboard cards when city + region + full country is long
    const compact = `${segments[0]}, ${segments[1]}, ${countryCode}`;
    if (compact.length <= 36) return compact;
    return `${segments[0]}, ${country || countryCode}`;
  }
  return joined;
}

function setGeoCache(ip: string, value: IpLocationInfo, ttlMs: number): void {
  if (geoCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = geoCache.keys().next().value;
    if (oldestKey) geoCache.delete(oldestKey);
  }
  geoCache.set(ip, { value, expiresAt: Date.now() + ttlMs });
}

export type IpGeoFetcher = (
  url: string,
  init: { signal: AbortSignal }
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  fetcher: IpGeoFetcher
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryPublicGeoProviders(
  ip: string,
  timeoutMs: number,
  fetcher: IpGeoFetcher
): Promise<IpLocationInfo | null> {
  const nowIso = new Date().toISOString();
  const encodedIp = encodeURIComponent(ip);

  // Provider 1: ipwho.is (HTTPS, no key required)
  const rawPrimary = (await fetchJsonWithTimeout(
    `https://ipwho.is/${encodedIp}`,
    timeoutMs,
    fetcher
  )) as Record<string, unknown> | null;

  if (rawPrimary && rawPrimary.success === true) {
    const city = typeof rawPrimary.city === 'string' ? rawPrimary.city.trim() : undefined;
    const region = typeof rawPrimary.region === 'string' ? rawPrimary.region.trim() : undefined;
    const country = typeof rawPrimary.country === 'string' ? rawPrimary.country.trim() : undefined;
    const countryCode =
      typeof rawPrimary.country_code === 'string' ? rawPrimary.country_code.trim() : undefined;
    const conn =
      rawPrimary.connection && typeof rawPrimary.connection === 'object'
        ? (rawPrimary.connection as Record<string, unknown>)
        : null;
    const isp =
      conn && typeof conn.isp === 'string'
        ? conn.isp.trim()
        : conn && typeof conn.org === 'string'
        ? conn.org.trim()
        : undefined;
    const tzObj =
      rawPrimary.timezone && typeof rawPrimary.timezone === 'object'
        ? (rawPrimary.timezone as Record<string, unknown>)
        : null;
    const timezone = tzObj && typeof tzObj.id === 'string' ? tzObj.id : undefined;

    const label = formatIpLocationLabel({ city, region, country, countryCode });
    if (label !== 'Unknown location') {
      return {
        ip,
        city,
        region,
        country,
        countryCode,
        label,
        isp,
        latitude: typeof rawPrimary.latitude === 'number' ? rawPrimary.latitude : undefined,
        longitude: typeof rawPrimary.longitude === 'number' ? rawPrimary.longitude : undefined,
        timezone,
        isLocal: false,
        resolvedAt: nowIso,
      };
    }
  }

  // Provider 2 fallback: get.geojs.io (HTTPS, no key required)
  const rawFallback = (await fetchJsonWithTimeout(
    `https://get.geojs.io/v1/ip/geo/${encodedIp}.json`,
    timeoutMs,
    fetcher
  )) as Record<string, unknown> | null;

  if (rawFallback) {
    const city = typeof rawFallback.city === 'string' ? rawFallback.city.trim() : undefined;
    const region = typeof rawFallback.region === 'string' ? rawFallback.region.trim() : undefined;
    const country = typeof rawFallback.country === 'string' ? rawFallback.country.trim() : undefined;
    const countryCode =
      typeof rawFallback.country_code === 'string' ? rawFallback.country_code.trim() : undefined;
    const isp =
      typeof rawFallback.organization_name === 'string'
        ? rawFallback.organization_name.trim()
        : typeof rawFallback.organization === 'string'
        ? rawFallback.organization.trim()
        : undefined;
    const timezone = typeof rawFallback.timezone === 'string' ? rawFallback.timezone : undefined;
    const latNum = Number(rawFallback.latitude);
    const lngNum = Number(rawFallback.longitude);
    const label = formatIpLocationLabel({ city, region, country, countryCode });

    if (label !== 'Unknown location') {
      return {
        ip,
        city,
        region,
        country,
        countryCode,
        label,
        isp,
        latitude: Number.isFinite(latNum) ? latNum : undefined,
        longitude: Number.isFinite(lngNum) ? lngNum : undefined,
        timezone,
        isLocal: false,
        resolvedAt: nowIso,
      };
    }
  }

  return null;
}

/**
 * Resolves the real geographic location of a client IP address with caching and local/private handling.
 */
export async function resolveIpLocation(
  rawIp: string,
  opts?: { timeoutMs?: number; fetcher?: IpGeoFetcher; bypassCache?: boolean }
): Promise<IpLocationInfo> {
  const nowIso = new Date().toISOString();
  const ip = normalizeIpAddress(rawIp);

  if (!ip) {
    return {
      ip: String(rawIp || 'unknown'),
      label: 'Unavailable',
      isLocal: false,
      resolvedAt: nowIso,
    };
  }

  if (isPrivateOrLoopbackIp(ip)) {
    const isLoopback = ip === '127.0.0.1' || ip === '::1';
    return {
      ip,
      label: isLoopback ? 'Localhost (127.0.0.1)' : `Local Network (${ip})`,
      isLocal: true,
      resolvedAt: nowIso,
    };
  }

  if (!opts?.bypassCache) {
    const cached = geoCache.get(ip);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    const existingFlight = inFlightLookups.get(ip);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const timeoutMs = opts?.timeoutMs ?? DEFAULT_LOOKUP_TIMEOUT_MS;
  const fetcher: IpGeoFetcher =
    opts?.fetcher ?? ((url, init) => fetch(url, init));

  const promise = (async () => {
    const resolved = await queryPublicGeoProviders(ip, timeoutMs, fetcher);
    if (resolved) {
      setGeoCache(ip, resolved, SUCCESS_CACHE_TTL_MS);
      return resolved;
    }
    const fallback: IpLocationInfo = {
      ip,
      label: `IP ${ip} (Location unavailable)`,
      isLocal: false,
      resolvedAt: new Date().toISOString(),
    };
    setGeoCache(ip, fallback, FAILURE_CACHE_TTL_MS);
    return fallback;
  })();

  if (!opts?.bypassCache) {
    inFlightLookups.set(ip, promise);
  }
  try {
    return await promise;
  } finally {
    if (!opts?.bypassCache) {
      inFlightLookups.delete(ip);
    }
  }
}

export function clearIpGeoCache(): void {
  geoCache.clear();
  inFlightLookups.clear();
}
