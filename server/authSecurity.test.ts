import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_SESSION_MS,
  LOCKOUT_DURATION_MS,
  TRUSTED_SESSION_MS,
  applyFailedLoginAttempt,
  base32Decode,
  base32Encode,
  canAccessFarmRecord,
  canManageUsers,
  canViewAuditLog,
  canWriteAccounts,
  computeTotp,
  createSessionTiming,
  escapeCsvCell,
  generateTotpSecret,
  isAccountLocked,
  isSessionExpired,
  matchesUserIdentifier,
  normalizePhone,
  normalizeSpecializations,
  parseDeviceLabel,
  requiresTwoFactor,
  verifyTotp,
} from './authSecurity';

describe('authSecurity helpers', () => {
  it('normalizes Kenyan phone numbers and matches email or phone identifiers', () => {
    assert.equal(normalizePhone('0712 340 001'), '254712340001');
    assert.equal(normalizePhone('+254-712-340-001'), '254712340001');
    assert.equal(normalizePhone('712340001'), '254712340001');
    const user = { email: 'farmer@riftvalley.co.ke', phone: '+254712340001' };
    assert.equal(matchesUserIdentifier(user, 'FARMER@riftvalley.co.ke'), true);
    assert.equal(matchesUserIdentifier(user, '0712340001'), true);
    assert.equal(matchesUserIdentifier(user, '+254 712 340 001'), true);
    assert.equal(matchesUserIdentifier(user, '0799999999'), false);
  });

  it('requires 2FA for IT admin, accountant, and CEO, optional for farmer and staff', () => {
    assert.equal(requiresTwoFactor('it_admin'), true);
    assert.equal(requiresTwoFactor('accountant'), true);
    assert.equal(requiresTwoFactor('ceo'), true);
    assert.equal(requiresTwoFactor('farmer'), false);
    assert.equal(requiresTwoFactor('staff'), false);
  });

  it('locks accounts for 15 minutes on the 5th failed login attempt', () => {
    const now = Date.UTC(2026, 11, 23, 12, 0, 0);
    let attempts = 0;
    for (let i = 1; i <= 4; i += 1) {
      const res = applyFailedLoginAttempt(attempts, now);
      attempts = res.failedLoginAttempts;
      assert.equal(res.justLocked, false);
      assert.equal(res.lockedUntil, null);
    }
    const fifth = applyFailedLoginAttempt(attempts, now);
    assert.equal(fifth.justLocked, true);
    assert.equal(fifth.failedLoginAttempts, 5);
    assert.equal(isAccountLocked(fifth.lockedUntil, now + 10_000), true);
    assert.equal(isAccountLocked(fifth.lockedUntil, now + LOCKOUT_DURATION_MS + 1), false);
  });

  it('enforces 30 min idle expiry on office computers and 7 days on trusted phones', () => {
    const start = Date.UTC(2026, 11, 23, 8, 0, 0);
    const office = createSessionTiming(false, start);
    assert.equal(office.idleTimeoutMs, IDLE_SESSION_MS);
    assert.equal(isSessionExpired({ ...office, trustedDevice: false }, start + 29 * 60_000).expired, false);
    assert.equal(isSessionExpired({ ...office, trustedDevice: false }, start + 31 * 60_000).expired, true);

    const trusted = createSessionTiming(true, start);
    assert.equal(trusted.idleTimeoutMs, TRUSTED_SESSION_MS);
    assert.equal(isSessionExpired({ ...trusted, trustedDevice: true }, start + 6 * 86_400_000).expired, false);
    assert.equal(isSessionExpired({ ...trusted, trustedDevice: true }, start + 7 * 86_400_000 + 1).expired, true);
  });

  it('round-trips Base32 and verifies RFC 6238 TOTP codes with +-1 step window', () => {
    const secret = generateTotpSecret();
    const decoded = base32Decode(secret);
    assert.equal(base32Encode(decoded), secret);

    const now = Date.UTC(2026, 11, 23, 9, 30, 0);
    const currentCode = computeTotp(secret, now);
    assert.match(currentCode, /^\d{6}$/);
    assert.equal(verifyTotp(secret, currentCode, now), true);
    assert.equal(verifyTotp(secret, currentCode, now + 29_000), true);
    assert.equal(verifyTotp(secret, currentCode, now + 120_000), false);
    assert.equal(verifyTotp(secret, '000000', now), currentCode === '000000');
  });

  it('enforces RBAC policies strictly', () => {
    assert.equal(canWriteAccounts('accountant'), true);
    assert.equal(canWriteAccounts('ceo'), true);
    assert.equal(canWriteAccounts('it_admin'), false);
    assert.equal(canWriteAccounts('staff'), false);
    assert.equal(canWriteAccounts('farmer'), false);

    assert.equal(canManageUsers('it_admin'), true);
    assert.equal(canManageUsers('ceo'), false);
    assert.equal(canManageUsers('staff'), false);

    assert.equal(canViewAuditLog('it_admin'), true);
    assert.equal(canViewAuditLog('ceo'), true);
    assert.equal(canViewAuditLog('accountant'), false);
    assert.equal(canViewAuditLog('staff'), false);
    assert.equal(canViewAuditLog('farmer'), false);

    assert.equal(canAccessFarmRecord('farmer', ['f-1'], 'f-1'), true);
    assert.equal(canAccessFarmRecord('farmer', ['f-1'], 'f-2'), false);
    assert.equal(canAccessFarmRecord('staff', [], 'f-2'), true);
  });

  it('normalizes legacy lab_staff specialization and protects CSV export against formula injection', () => {
    assert.deepEqual(normalizeSpecializations(['lab_staff', 'recording_officer', 'lab']), [
      'lab',
      'recording_officer',
    ]);
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('+254712340001'), `"'${'+254712340001'}"`);
    assert.equal(escapeCsvCell('hello, world'), `"hello, world"`);
    assert.equal(parseDeviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0'), 'Chrome on Windows');
    assert.equal(parseDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1'), 'Safari on iPhone');
  });
});
