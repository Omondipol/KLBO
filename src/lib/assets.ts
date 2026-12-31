function readImportMetaEnv(): { BASE_URL?: string; VITE_API_BASE_URL?: string } {
  try {
    return ((import.meta as { env?: { BASE_URL?: string; VITE_API_BASE_URL?: string } }).env ?? {});
  } catch {
    return {};
  }
}

export function normalizeBasePath(base?: string | null): string {
  const trimmed = String(base ?? '/').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * Resolves static asset URLs against Vite's configured `BASE_URL`
 * so root deployments (`/`) and subpath deployments (e.g. `/KLBO/` on GitHub Pages)
 * both load public and unbundled assets without 404 errors.
 */
export function appAssetUrl(assetPath: string, baseOverride?: string): string {
  if (!assetPath) return assetPath;
  if (/^(?:https?:|data:|blob:)/i.test(assetPath)) {
    return assetPath;
  }
  const clean = assetPath.replace(/^\/+/, '');
  const base = normalizeBasePath(baseOverride ?? readImportMetaEnv().BASE_URL ?? '/');
  return `${base}${clean}`;
}

export function getApiBaseUrl(override?: string): string {
  const raw = (override ?? readImportMetaEnv().VITE_API_BASE_URL ?? '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

/**
 * Resolves `/api/...` paths against an optional `VITE_API_BASE_URL`
 * while preserving same-origin relative paths when no external API URL is configured.
 */
export function apiUrl(path: string, apiBaseOverride?: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl(apiBaseOverride);
  if (!base) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
