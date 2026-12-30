import crypto from 'node:crypto';
import type { IpLocationInfo, StaffSpecialization, TwoFactorMethod, UserRole } from '../src/domain/types';

export const LOCKOUT_MAX_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const IDLE_SESSION_MS = 30 * 60 * 1000; // 30 minutes idle on office computers
export const TRUSTED_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days on trusted phone
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

export const CANONICAL_SPECIALIZATIONS: Exclude<StaffSpecialization, 'lab_staff'>[] = [
  'recording_officer',
  'milk_recorder',
  'lab',
  'inspector',
];

export function normalizeSpecialization(spec: StaffSpecialization): Exclude<StaffSpecialization, 'lab_staff'> {
  return spec === 'lab_staff' ? 'lab' : spec;
}

export function normalizeSpecializations(specs?: StaffSpecialization[]): Exclude<StaffSpecialization, 'lab_staff'>[] {
  if (!Array.isArray(specs)) return [];
  const unique = new Set<Exclude<StaffSpecialization, 'lab_staff'>>();
  for (const s of specs) {
    if (CANONICAL_SPECIALIZATIONS.includes(normalizeSpecialization(s))) {
      unique.add(normalizeSpecialization(s));
    }
  }
  return Array.from(unique);
}

/**
 * Normalizes Kenyan and international phone numbers to digits with leading country code (e.g. 254712340001).
 */
export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) return `254${digits}`;
  return digits;
}

export function matchesUserIdentifier(
  user: { email: string; phone: string },
  identifier: string
): boolean {
  const trimmed = String(identifier || '').trim();
  if (!trimmed) return false;
  if (trimmed.includes('@')) {
    return user.email.toLowerCase() === trimmed.toLowerCase();
  }
  const inputPhone = normalizePhone(trimmed);
  if (inputPhone.length >= 9) {
    return normalizePhone(user.phone) === inputPhone;
  }
  return user.email.toLowerCase() === trimmed.toLowerCase();
}

export function requiresTwoFactor(role: UserRole): boolean {
  return role === 'it_admin' || role === 'accountant' || role === 'ceo';
}

export function isAccountLocked(lockedUntil: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lockedUntil) return false;
  const untilMs = new Date(lockedUntil).getTime();
  return Number.isFinite(untilMs) && untilMs > nowMs;
}

export function remainingLockoutMinutes(lockedUntil: string | null | undefined, nowMs = Date.now()): number {
  if (!lockedUntil) return 0;
  const diff = new Date(lockedUntil).getTime() - nowMs;
  return diff > 0 ? Math.ceil(diff / 60000) : 0;
}

export interface LockoutOutcome {
  failedLoginAttempts: number;
  lockedUntil: string | null;
  justLocked: boolean;
}

export function applyFailedLoginAttempt(
  currentAttempts: number,
  nowMs = Date.now(),
  maxAttempts = LOCKOUT_MAX_ATTEMPTS,
  durationMs = LOCKOUT_DURATION_MS
): LockoutOutcome {
  const nextAttempts = Math.max(0, currentAttempts) + 1;
  if (nextAttempts >= maxAttempts) {
    return {
      failedLoginAttempts: nextAttempts,
      lockedUntil: new Date(nowMs + durationMs).toISOString(),
      justLocked: true,
    };
  }
  return {
    failedLoginAttempts: nextAttempts,
    lockedUntil: null,
    justLocked: false,
  };
}

export interface SessionPolicyRecord {
  userId: string;
  trustedDevice: boolean;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  idleTimeoutMs: number;
  ipAddress: string;
  device: string;
  location?: IpLocationInfo;
}

export function createSessionTiming(trustedDevice: boolean, nowMs = Date.now()): {
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  idleTimeoutMs: number;
} {
  const timeout = trustedDevice ? TRUSTED_SESSION_MS : IDLE_SESSION_MS;
  return {
    createdAt: nowMs,
    lastActivityAt: nowMs,
    expiresAt: nowMs + timeout,
    idleTimeoutMs: timeout,
  };
}

export function isSessionExpired(
  session: Pick<SessionPolicyRecord, 'trustedDevice' | 'lastActivityAt' | 'expiresAt' | 'idleTimeoutMs'>,
  nowMs = Date.now()
): { expired: boolean; reason?: 'idle_timeout' | 'absolute_expiry' } {
  if (nowMs >= session.expiresAt) {
    return { expired: true, reason: 'absolute_expiry' };
  }
  if (!session.trustedDevice && nowMs - session.lastActivityAt > session.idleTimeoutMs) {
    return { expired: true, reason: 'idle_timeout' };
  }
  return { expired: false };
}

/* -------------------------------------------------------------------------- */
/* RFC 6238 TOTP (Authenticator App) — pure node:crypto implementation         */
/* -------------------------------------------------------------------------- */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i += 1) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) throw new Error('Invalid Base32 character in TOTP secret.');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function computeTotp(secretBase32: string, timestampMs = Date.now(), stepSec = 30): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotp(
  secretBase32: string,
  candidateCode: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const clean = String(candidateCode || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = computeTotp(secretBase32, timestampMs + delta * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(clean), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(
  secretBase32: string,
  accountEmail: string,
  issuer = 'KLBA Stud Book System'
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountEmail)}`;
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

/* -------------------------------------------------------------------------- */
/* ROLE-BASED ACCESS CONTROL (SERVER POLICY)                                   */
/* -------------------------------------------------------------------------- */

export function canWriteAccounts(role: UserRole): boolean {
  return role === 'accountant' || role === 'ceo';
}

export function canReadAccounts(_role: UserRole): boolean {
  return true; // Farmers are separately filtered to own farmId only
}

export function canWriteFarmData(role: UserRole): boolean {
  return role === 'farmer' || role === 'staff' || role === 'it_admin' || role === 'ceo';
}

export function canManageUsers(role: UserRole): boolean {
  return role === 'it_admin';
}

export function canReadUsers(role: UserRole): boolean {
  return role === 'it_admin' || role === 'ceo';
}

export function canViewAuditLog(role: UserRole): boolean {
  return role === 'it_admin' || role === 'ceo';
}

export function canAccessFarmRecord(
  role: UserRole,
  ownedFarmIds: string[],
  targetFarmId: string
): boolean {
  if (role === 'farmer') {
    return ownedFarmIds.includes(targetFarmId);
  }
  return true;
}

export function resolveTwoFactorMethod(
  role: UserRole,
  configuredMethod?: TwoFactorMethod
): TwoFactorMethod {
  if (configuredMethod === 'totp' || configuredMethod === 'sms') return configuredMethod;
  return requiresTwoFactor(role) ? 'totp' : 'sms';
}

/* -------------------------------------------------------------------------- */
/* AUDIT LOG HELPERS & CSV EXPORT                                              */
/* -------------------------------------------------------------------------- */

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes CSV cells safely.
 */
export function escapeCsvCell(raw: unknown): string {
  let value: string;
  if (raw === null || raw === undefined) {
    value = '';
  } else if (typeof raw === 'object') {
    value = JSON.stringify(raw);
  } else {
    value = String(raw);
  }
  if (/^[=+\-@\t\r]/.test(value)) {
    value = `'${value}`;
  }
  return `"${value.replace(/"/g, '""')}"`;
}

export function parseDeviceLabel(userAgentHeader: string | undefined): string {
  const ua = String(userAgentHeader || '').trim();
  if (!ua) return 'Unknown device';
  const os = /iPhone/i.test(ua)
    ? 'iPhone'
    : /iPad/i.test(ua)
    ? 'iPad'
    : /Android/i.test(ua)
    ? 'Android'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : /curl|node|undici|postman/i.test(ua)
    ? 'API Client'
    : 'Browser';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
    ? 'Safari'
    : os === 'API Client'
    ? ''
    : 'Web';

  return browser ? `${browser} on ${os}` : os;
}
