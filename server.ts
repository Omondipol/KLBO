import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import {
  appendAudit,
  queryAuditLog,
  readDb,
  runWithAuditContext,
  sanitizeUser,
  withDbLock,
} from './server/store';
import { hashPassword, verifyPassword, type StoredUser } from './server/seed';
import {
  KENYA_COUNTIES,
  SPECIES_OPTIONS,
  canAddAnimalToFarm,
  checkFarmVerificationTransition,
  findRegionalRecordingOfficers,
  formatHerdNumber,
  resolveRegionForCounty,
  validateBankSlipDataUrl,
  validateFarmCoordinates,
} from './server/onboarding';
import { getReceiptPdfPath, saveReceiptPdf } from './server/receiptPdf';
import {
  LOCKOUT_DURATION_MS,
  LOCKOUT_MAX_ATTEMPTS,
  PASSWORD_RESET_TTL_MS,
  applyFailedLoginAttempt,
  buildOtpAuthUri,
  canAccessFarmRecord,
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
  remainingLockoutMinutes,
  requiresTwoFactor,
  resolveTwoFactorMethod,
  verifyTotp,
  type SessionPolicyRecord,
} from './server/authSecurity';
import {
  calculateAnimalClass,
  calculateUpgradeFee,
  formatAppRef,
  formatCertificateNumber,
  formatCreditNoteNumber,
  formatInvoiceNumber,
  formatKNumber,
  formatReceiptNumber,
  formatRegNumber,
  validateUpgrade,
} from './src/domain/classRules';
import {
  validateLabEntry,
  validateLactationCertEligibility,
  validateMilkEntry,
} from './src/domain/validation';
import type {
  AnimalClass,
  Certificate,
  Invoice,
  StaffSpecialization,
  TwoFactorMethod,
  UserRole,
  WorkerMetricSummary,
} from './src/domain/types';

dotenv.config();

const app = express();
app.set('trust proxy', true);
const PORT = Number(process.env.PORT || 3000);
const ALLOW_DEMO_LOGIN = process.env.ALLOW_DEMO_LOGIN !== 'false';

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
app.use(express.json({ limit: '8mb' }));

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

// Automatically attach caller IP and parsed device to AsyncLocalStorage for every audit row
app.use((req, _res, next) => {
  runWithAuditContext(
    {
      ipAddress: extractClientIp(req),
      device: parseDeviceLabel(req.headers['user-agent']),
    },
    next
  );
});

// In-memory session store (tokens held in client React memory, never localStorage)
const sessions = new Map<string, SessionPolicyRecord>();

interface Pending2FAChallenge {
  userId: string;
  method: TwoFactorMethod;
  smsCode: string;
  trustedDevice: boolean;
  expiresAt: number;
  attempts: number;
}
const pending2fa = new Map<string, Pending2FAChallenge>();
const pendingProfileSms = new Map<string, { code: string; expiresAt: number }>();

const DEMO_ROLE_USER_MAP: Record<string, string> = {
  farmer: 'u-farmer-1',
  farmer_new: 'u-farmer-2',
  recording_officer: 'u-staff-rec',
  milk_recorder: 'u-staff-milk',
  lab_staff: 'u-staff-lab',
  inspector: 'u-staff-insp',
  accountant: 'u-accountant',
  it_admin: 'u-it-admin',
  ceo: 'u-ceo',
};

function issueSession(userId: string, trustedDevice: boolean, req: Request): {
  token: string;
  session: SessionPolicyRecord;
} {
  const token = crypto.randomBytes(32).toString('hex');
  const timing = createSessionTiming(trustedDevice, Date.now());
  const session: SessionPolicyRecord = {
    userId,
    trustedDevice,
    ...timing,
    ipAddress: extractClientIp(req),
    device: parseDeviceLabel(req.headers['user-agent']),
  };
  sessions.set(token, session);
  return { token, session };
}

function revokeAllUserSessions(userId: string, exceptToken?: string): number {
  let removed = 0;
  for (const [tok, sess] of sessions.entries()) {
    if (sess.userId === userId && tok !== exceptToken) {
      sessions.delete(tok);
      removed += 1;
    }
  }
  return removed;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function getAuthenticatedSession(req: Request): {
  user: StoredUser;
  token: string;
  session: SessionPolicyRecord;
  expiredReason?: string;
} | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess) return null;
  const now = Date.now();
  const check = isSessionExpired(sess, now);
  if (check.expired) {
    sessions.delete(token);
    return null;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === sess.userId);
  if (!user) {
    sessions.delete(token);
    return null;
  }
  // Sliding idle timer refresh
  sess.lastActivityAt = now;
  return { user, token, session: sess };
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionToken?: string;
  sessionRecord?: SessionPolicyRecord;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = getAuthenticatedSession(req);
  if (!auth) {
    res.status(401).json({ error: 'Authentication required or session expired. Please sign in.' });
    return;
  }
  if (auth.user.blocked || auth.user.active === false) {
    sessions.delete(auth.token);
    res.status(403).json({ error: 'This account has been deactivated or blocked.' });
    return;
  }
  req.currentUser = auth.user;
  req.sessionToken = auth.token;
  req.sessionRecord = auth.session;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = req.currentUser;
    if (!user || !roles.includes(user.role)) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    next();
  };
}

function getFarmerOwnedFarmIds(userId: string): string[] {
  const db = readDb();
  const farmerIds = db.farmers.filter((f) => f.userId === userId).map((f) => f.id);
  return db.farms.filter((f) => farmerIds.includes(f.farmerId)).map((f) => f.id);
}

function isCertificateUnlockedForFarmer(certificate: Certificate): boolean {
  const db = readDb();
  if (certificate.status === 'revoked') return false;
  if (certificate.type === 'lactation') return true;
  const animalInvoices = db.invoices.filter(
    (inv) =>
      inv.animalId === certificate.animalId &&
      (inv.purpose === 'animal_registration' || inv.purpose === 'animal_upgrade')
  );
  if (animalInvoices.length === 0) return false;
  return animalInvoices.every((inv) => inv.status === 'paid' || inv.status === 'credited');
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function safeEqualCode(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function serializeSessionMeta(session: SessionPolicyRecord) {
  return {
    trustedDevice: session.trustedDevice,
    idleTimeoutMinutes: Math.round(session.idleTimeoutMs / 60_000),
    expiresAt: new Date(session.expiresAt).toISOString(),
    lastActivityAt: new Date(session.lastActivityAt).toISOString(),
    device: session.device,
    ipAddress: session.ipAddress,
  };
}

function create2FAChallenge(
  user: StoredUser,
  trustedDevice: boolean
): {
  requires2FA: true;
  challengeId: string;
  method: TwoFactorMethod;
  availableMethods: TwoFactorMethod[];
  maskedPhone: string;
  userName: string;
  role: UserRole;
  demoCodeHint?: string;
} {
  const challengeId = makeId('2fa');
  const method = resolveTwoFactorMethod(user.role, user.twoFactorMethod);
  const smsCode = String(crypto.randomInt(100000, 999999));
  pending2fa.set(challengeId, {
    userId: user.id,
    method,
    smsCode,
    trustedDevice,
    expiresAt: Date.now() + 5 * 60 * 1000,
    attempts: 0,
  });

  if (method === 'sms') {
    withDbLock((draft) => {
      draft.outboundMessages.unshift({
        id: makeId('sms'),
        channel: 'sms',
        to: user.phone,
        subject: 'KLBA 2-Step Verification Code',
        body: `Your KLBA Stud Book sign-in code is ${smsCode}. It expires in 5 minutes.`,
        status: 'sent',
        createdAt: new Date().toISOString(),
        sentAt: new Date().toISOString(),
      });
    }).catch(() => undefined);
  }

  let demoCodeHint: string | undefined;
  if (ALLOW_DEMO_LOGIN) {
    if (method === 'totp' && user.totpSecret) {
      demoCodeHint = computeTotp(user.totpSecret);
    } else {
      demoCodeHint = smsCode;
    }
  }

  const availableMethods: TwoFactorMethod[] = user.totpSecret ? ['totp', 'sms'] : ['sms'];

  return {
    requires2FA: true,
    challengeId,
    method,
    availableMethods,
    maskedPhone: user.phone.replace(/.(?=.{4})/g, '•'),
    userName: user.name,
    role: user.role,
    demoCodeHint,
  };
}

// -----------------------------------------------------------------------------
// PUBLIC ENDPOINTS (QR Certificate Verification & Auth)
// -----------------------------------------------------------------------------

app.get('/api/public/verify-cert/:certNumber', (req, res) => {
  const db = readDb();
  const cert = db.certificates.find(
    (c) => c.certNumber.toLowerCase() === String(req.params.certNumber).toLowerCase()
  );
  if (!cert) {
    res.status(404).json({ valid: false, error: 'Certificate number not found in KLBA registry.' });
    return;
  }
  res.json({
    valid: cert.status === 'active',
    certNumber: cert.certNumber,
    type: cert.type,
    status: cert.status,
    version: cert.version,
    kNumber: cert.snapshotKNumber,
    regNumber: cert.snapshotRegNumber,
    animalName: cert.snapshotAnimalName,
    breed: cert.snapshotBreedName,
    animalClass: cert.snapshotClass,
    issuedAt: cert.issuedAt,
  });
});

app.post('/api/auth/login', async (req, res) => {
  const rawIdentifier = req.body?.identifier ?? req.body?.email ?? req.body?.phone;
  const password = req.body?.password;
  const trustedDevice = Boolean(req.body?.trustedDevice);

  if (typeof rawIdentifier !== 'string' || typeof password !== 'string' || !rawIdentifier.trim() || !password) {
    res.status(400).json({ error: 'Email or phone number and password are required.' });
    return;
  }

  const db = readDb();
  const matched = db.users.find((u) => matchesUserIdentifier(u, rawIdentifier));
  if (!matched) {
    res.status(401).json({ error: 'Invalid email/phone or password.' });
    return;
  }

  if (matched.blocked || matched.active === false) {
    res.status(403).json({ error: 'This account has been deactivated or blocked. Contact IT Admin or the CEO.' });
    return;
  }

  if (isAccountLocked(matched.lockedUntil)) {
    const mins = remainingLockoutMinutes(matched.lockedUntil);
    res.status(423).json({
      error: `Account temporarily locked after ${LOCKOUT_MAX_ATTEMPTS} failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      lockedUntil: matched.lockedUntil,
      remainingMinutes: mins,
    });
    return;
  }

  if (!verifyPassword(password, matched.passwordHash)) {
    const lockout = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === matched.id)!;
      const oldAttempts = target.failedLoginAttempts ?? 0;
      const outcome = applyFailedLoginAttempt(oldAttempts, Date.now(), LOCKOUT_MAX_ATTEMPTS, LOCKOUT_DURATION_MS);
      target.failedLoginAttempts = outcome.failedLoginAttempts;
      target.lockedUntil = outcome.lockedUntil;
      appendAudit(
        draft,
        target,
        outcome.justLocked ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        'users',
        target.id,
        { failedLoginAttempts: oldAttempts },
        { failedLoginAttempts: outcome.failedLoginAttempts, lockedUntil: outcome.lockedUntil }
      );
      return outcome;
    });

    if (lockout.justLocked) {
      res.status(423).json({
        error: `Account locked for 15 minutes after ${LOCKOUT_MAX_ATTEMPTS} failed login attempts.`,
        lockedUntil: lockout.lockedUntil,
        remainingMinutes: 15,
      });
      return;
    }

    const left = Math.max(0, LOCKOUT_MAX_ATTEMPTS - lockout.failedLoginAttempts);
    res.status(401).json({
      error: `Invalid email/phone or password. ${left} attempt${left === 1 ? '' : 's'} left before 15-minute lockout.`,
      attemptsRemaining: left,
    });
    return;
  }

  // Clear lockout counter on valid password
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === matched.id)!;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
  });

  if (matched.twoFactorEnabled || requiresTwoFactor(matched.role)) {
    const challenge = create2FAChallenge(matched, trustedDevice);
    res.json(challenge);
    return;
  }

  const { token, session } = issueSession(matched.id, trustedDevice, req);
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === matched.id)!;
    target.lastLoginAt = new Date().toISOString();
    appendAudit(draft, target, 'SESSION_STARTED', 'sessions', target.id, null, {
      trustedDevice,
      method: 'password',
    });
  });

  res.json({ token, user: sanitizeUser(matched), session: serializeSessionMeta(session) });
});

app.post('/api/auth/demo-login', async (req, res) => {
  if (!ALLOW_DEMO_LOGIN) {
    res.status(403).json({ error: 'Demo login is disabled.' });
    return;
  }
  const { roleKey, trustedDevice } = req.body ?? {};
  const userId = DEMO_ROLE_USER_MAP[String(roleKey)];
  if (!userId) {
    res.status(400).json({ error: 'Unknown role key.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    res.status(404).json({ error: 'Sample account not found.' });
    return;
  }
  if (user.blocked || user.active === false) {
    res.status(403).json({ error: 'This account is currently deactivated or blocked.' });
    return;
  }
  if (isAccountLocked(user.lockedUntil)) {
    const mins = remainingLockoutMinutes(user.lockedUntil);
    res.status(423).json({
      error: `Account temporarily locked. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      lockedUntil: user.lockedUntil,
      remainingMinutes: mins,
    });
    return;
  }
  // 2FA is strictly enforced on the server for required roles (IT admin, accountant, CEO) — no client bypass
  if (user.twoFactorEnabled || requiresTwoFactor(user.role)) {
    res.json(create2FAChallenge(user, Boolean(trustedDevice)));
    return;
  }
  const { token, session } = issueSession(user.id, Boolean(trustedDevice), req);
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === user.id)!;
    target.lastLoginAt = new Date().toISOString();
    appendAudit(draft, target, 'SESSION_STARTED', 'sessions', user.id, null, {
      role: user.role,
      trustedDevice: Boolean(trustedDevice),
    });
  });
  res.json({ token, user: sanitizeUser(user), session: serializeSessionMeta(session) });
});

app.post('/api/auth/send-2fa-sms', async (req, res) => {
  const { challengeId } = req.body ?? {};
  const pending = pending2fa.get(String(challengeId));
  if (!pending || pending.expiresAt < Date.now()) {
    res.status(401).json({ error: 'Verification challenge expired. Please sign in again.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === pending.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const newCode = String(crypto.randomInt(100000, 999999));
  pending.method = 'sms';
  pending.smsCode = newCode;
  pending.expiresAt = Date.now() + 5 * 60 * 1000;
  await withDbLock((draft) => {
    draft.outboundMessages.unshift({
      id: makeId('sms'),
      channel: 'sms',
      to: user.phone,
      subject: 'KLBA 2-Step Verification Code',
      body: `Your KLBA Stud Book SMS verification code is ${newCode}. Expires in 5 minutes.`,
      status: 'sent',
      createdAt: new Date().toISOString(),
      sentAt: new Date().toISOString(),
    });
  });
  res.json({
    ok: true,
    method: 'sms',
    maskedPhone: user.phone.replace(/.(?=.{4})/g, '•'),
    demoCodeHint: ALLOW_DEMO_LOGIN ? newCode : undefined,
  });
});

app.post('/api/auth/verify-2fa', async (req, res) => {
  const { challengeId, code, method } = req.body ?? {};
  const cid = String(challengeId || '');
  const pending = pending2fa.get(cid);
  if (!pending || pending.expiresAt < Date.now()) {
    pending2fa.delete(cid);
    res.status(401).json({ error: 'Verification challenge expired. Please sign in again.' });
    return;
  }

  const db = readDb();
  const user = db.users.find((u) => u.id === pending.userId);
  if (!user || user.blocked || user.active === false) {
    pending2fa.delete(cid);
    res.status(403).json({ error: 'Account unavailable.' });
    return;
  }

  if (isAccountLocked(user.lockedUntil)) {
    pending2fa.delete(cid);
    res.status(423).json({ error: 'Account is temporarily locked.' });
    return;
  }

  const useMethod: TwoFactorMethod =
    method === 'sms' || method === 'totp' ? method : pending.method;
  const submitted = String(code || '').replace(/\s/g, '');
  let ok = false;
  if (useMethod === 'totp' && user.totpSecret) {
    ok = verifyTotp(user.totpSecret, submitted);
  } else {
    ok = safeEqualCode(submitted, pending.smsCode);
  }

  if (!ok) {
    pending.attempts += 1;
    const outcome = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === user.id)!;
      const resLock = applyFailedLoginAttempt(
        target.failedLoginAttempts ?? 0,
        Date.now(),
        LOCKOUT_MAX_ATTEMPTS,
        LOCKOUT_DURATION_MS
      );
      target.failedLoginAttempts = resLock.failedLoginAttempts;
      target.lockedUntil = resLock.lockedUntil;
      appendAudit(
        draft,
        target,
        resLock.justLocked ? 'ACCOUNT_LOCKED' : 'TWO_FACTOR_FAILED',
        'users',
        target.id,
        null,
        { method: useMethod, failedLoginAttempts: resLock.failedLoginAttempts }
      );
      return resLock;
    });
    if (outcome.justLocked || pending.attempts >= 5) {
      pending2fa.delete(cid);
      res.status(423).json({ error: 'Account locked for 15 minutes after repeated failed attempts.' });
      return;
    }
    res.status(401).json({ error: 'Incorrect 6-digit verification code.' });
    return;
  }

  pending2fa.delete(cid);
  const { token, session } = issueSession(user.id, pending.trustedDevice, req);
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === user.id)!;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
    target.lastLoginAt = new Date().toISOString();
    appendAudit(draft, target, 'SESSION_2FA_VERIFIED', 'sessions', user.id, null, {
      role: user.role,
      method: useMethod,
      trustedDevice: pending.trustedDevice,
    });
  });

  res.json({ token, user: sanitizeUser(user), session: serializeSessionMeta(session) });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  let previewResetToken: string | undefined;
  await withDbLock((draft) => {
    const user = draft.users.find((u) => u.email.toLowerCase() === email);
    if (!user) return;
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS).toISOString();
    draft.passwordResetTokens.unshift({
      id: makeId('rst'),
      userId: user.id,
      tokenHash,
      expiresAt,
      used: false,
      createdAt: nowIso,
    });
    draft.outboundMessages.unshift({
      id: makeId('msg'),
      channel: 'email',
      to: user.email,
      subject: 'Reset your KLBA Stud Book password',
      body: `Use this one-time link token within 30 minutes to reset your password: ${rawToken}`,
      status: 'sent',
      createdAt: nowIso,
      sentAt: nowIso,
    });
    appendAudit(draft, user, 'PASSWORD_RESET_REQUESTED', 'users', user.id, null, {
      email: user.email,
      expiresAt,
    });
    if (ALLOW_DEMO_LOGIN) {
      previewResetToken = rawToken;
    }
  });

  // Always return a non-enumerating success message
  res.json({
    ok: true,
    message: 'If an account matches that email address, a password reset link has been sent.',
    previewResetToken,
  });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const rawToken = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!rawToken) {
    res.status(400).json({ error: 'Reset token is required.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  try {
    const out = await withDbLock((draft) => {
      const record = draft.passwordResetTokens.find(
        (r) => !r.used && safeEqualCode(r.tokenHash, tokenHash)
      );
      if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
        throw new Error('This password reset link is invalid or has expired.');
      }
      const user = draft.users.find((u) => u.id === record.userId);
      if (!user) throw new Error('Account not found.');

      record.used = true;
      user.passwordHash = hashPassword(newPassword);
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      revokeAllUserSessions(user.id);
      appendAudit(draft, user, 'PASSWORD_RESET_COMPLETED', 'users', user.id, null, {
        resetAt: new Date().toISOString(),
        sessionsRevoked: true,
      });
      return { email: user.email };
    });
    res.json({ ok: true, email: out.email, message: 'Password updated. You can now sign in with your new password.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
  }
});

app.get('/api/public/onboarding-config', (_req, res) => {
  const db = readDb();
  const farmFeeItem = db.feeSchedule.find((f) => f.category === 'farm_registration');
  const feeKes = farmFeeItem ? farmFeeItem.amountKes : db.settings.farmRegistrationFeeKes;
  res.json({
    farmRegistrationFeeKes: feeKes,
    counties: KENYA_COUNTIES,
    speciesOptions: SPECIES_OPTIONS,
  });
});

app.get('/api/breeds', requireAuth, (_req, res) => {
  const db = readDb();
  const unclassifiedBreeds = db.breeds.filter((b) => b.purpose === 'unknown');
  res.json({ breeds: db.breeds, unclassifiedBreeds });
});

app.get('/api/class-rules', requireAuth, (req, res) => {
  const db = readDb();
  const includeHistory = req.query.includeHistory === 'true';
  const rules = includeHistory
    ? db.classRules
    : db.classRules.filter((r) => r.active !== false);
  res.json({ rules });
});

app.post('/api/auth/register-farmer', async (req, res) => {
  const {
    accountType,
    type,
    businessType,
    fullName,
    nationalIdOrReg,
    phone,
    email,
    password,
    postalAddress,
    county,
    farmName,
    subCounty,
  } = req.body ?? {};

  const resolvedAccountType: 'individual' | 'company' | 'cooperative' | 'dealer' =
    accountType === 'company' || accountType === 'cooperative' || accountType === 'dealer'
      ? accountType
      : type === 'business'
      ? businessType === 'cooperative' || businessType === 'dealer'
        ? businessType
        : 'company'
      : 'individual';

  if (
    !String(fullName || '').trim() ||
    !String(nationalIdOrReg || '').trim() ||
    !String(phone || '').trim() ||
    !String(email || '').trim().includes('@') ||
    !String(county || '').trim() ||
    !password ||
    String(password).length < 8
  ) {
    res.status(400).json({
      error: 'Account type, full/business name, ID/registration number, phone, valid email, county, and password (8+ characters) are required.',
    });
    return;
  }

  const poBox = String(postalAddress?.poBox || '').trim();
  const town = String(postalAddress?.town || '').trim();
  const postalCode = String(postalAddress?.postalCode || '').trim();

  if (postalAddress && (!poBox || !town || !postalCode)) {
    res.status(400).json({ error: 'Complete postal address (P.O. Box, town, and postal code) is required.' });
    return;
  }

  try {
    const result = await withDbLock((draft) => {
      const normalizedEmail = String(email).trim().toLowerCase();
      const exists = draft.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (exists) {
        throw new Error('An account with that email already exists.');
      }
      const normalizedPhone = normalizePhone(String(phone));
      const nowIso = new Date().toISOString();
      const userId = makeId('u-farmer');
      const farmerId = makeId('fm');
      const verifyTokenRaw = crypto.randomBytes(24).toString('hex');
      const verifyTokenHash = crypto.createHash('sha256').update(verifyTokenRaw).digest('hex');

      const newUser: StoredUser = {
        id: userId,
        name: String(fullName).trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        role: 'farmer',
        specializations: [],
        region: resolveRegionForCounty(String(county)),
        blocked: false,
        active: true,
        emailVerified: false,
        twoFactorEnabled: false,
        twoFactorRequired: false,
        twoFactorMethod: 'sms',
        failedLoginAttempts: 0,
        lockedUntil: null,
        createdAt: nowIso,
        passwordHash: hashPassword(String(password)),
      };
      draft.users.push(newUser);

      draft.emailVerificationTokens.push({
        id: makeId('ev'),
        userId,
        tokenHash: verifyTokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        used: false,
        createdAt: nowIso,
      });

      const isBusiness = resolvedAccountType !== 'individual';
      const farmer = {
        id: farmerId,
        userId,
        type: (isBusiness ? 'business' : 'individual') as 'individual' | 'business',
        accountType: resolvedAccountType,
        businessType: isBusiness
          ? (resolvedAccountType as 'company' | 'cooperative' | 'dealer')
          : undefined,
        fullName: String(fullName).trim(),
        nationalIdOrReg: String(nationalIdOrReg).trim(),
        phone: normalizedPhone,
        email: normalizedEmail,
        postalAddress: {
          poBox: poBox || 'Not specified',
          town: town || String(county).trim(),
          postalCode: postalCode || '',
        },
        county: String(county).trim(),
        emailVerified: false,
        verified: false,
        registrationFeePaid: false,
      };
      draft.farmers.push(farmer);

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: normalizedEmail,
        subject: 'Verify your KLBA Stud Book account',
        body: `Welcome to the Kenya Livestock Breeders Association, ${farmer.fullName}. Please verify your email address using link: #/verify-email?token=${verifyTokenRaw}`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      let farmId: string | undefined;
      let inv: Invoice | undefined;
      if (farmName && String(farmName).trim()) {
        farmId = makeId('f');
        draft.farms.push({
          id: farmId,
          farmerId,
          herdNumber: null,
          name: String(farmName).trim(),
          county: String(county).trim(),
          subCounty: String(subCounty || 'Central').trim(),
          status: 'draft',
          verified: false,
          continuing: false,
          registrationFeePaid: false,
          speciesKept: ['cattle'],
          productionType: 'dairy',
          createdAt: nowIso,
        });

        const fee = draft.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes
          ?? draft.settings.farmRegistrationFeeKes;
        draft.numberCounters.invoiceSeq += 1;
        inv = {
          id: makeId('inv'),
          invoiceNumber: formatInvoiceNumber(draft.numberCounters.invoiceSeq),
          farmId,
          farmerId,
          purpose: 'farm_registration',
          lines: [
            {
              description: `Farm Registration Fee — ${String(farmName).trim()}`,
              quantity: 1,
              unitAmountKes: fee,
              totalKes: fee,
            },
          ],
          totalKes: fee,
          paidKes: 0,
          status: 'unpaid',
          issuedAt: nowIso,
          issuedBy: 'system',
          emailedTo: normalizedEmail,
          emailedAt: nowIso,
        };
        draft.invoices.push(inv);
      }

      appendAudit(draft, newUser, 'FARMER_REGISTERED', 'farmers', farmerId, null, {
        accountType: resolvedAccountType,
        fullName: farmer.fullName,
        county: farmer.county,
        emailVerified: false,
      });

      return {
        user: sanitizeUser(newUser),
        farmer,
        farmId,
        invoice: inv,
        previewVerificationToken: verifyTokenRaw,
      };
    });

    const { token, session } = issueSession(result.user.id, false, req);
    res.status(201).json({ token, session: serializeSessionMeta(session), ...result });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

app.post('/api/auth/verify-email', async (req, res) => {
  const rawToken = String(req.body?.token || '').trim();
  if (!rawToken) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  try {
    const out = await withDbLock((draft) => {
      const rec = draft.emailVerificationTokens.find(
        (t) => t.tokenHash === tokenHash && !t.used
      );
      if (!rec || new Date(rec.expiresAt).getTime() < Date.now()) {
        throw new Error('This verification link is invalid or has expired.');
      }
      const user = draft.users.find((u) => u.id === rec.userId);
      if (!user) throw new Error('Account not found.');
      rec.used = true;
      user.emailVerified = true;
      const farmer = draft.farmers.find((fm) => fm.userId === user.id);
      if (farmer) farmer.emailVerified = true;
      appendAudit(draft, user, 'EMAIL_VERIFIED', 'users', user.id, { emailVerified: false }, { emailVerified: true });
      return { user: sanitizeUser(user), email: user.email };
    });
    res.json({ ok: true, ...out, message: 'Email address verified successfully.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
  }
});

app.post('/api/auth/resend-verification', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const out = await withDbLock((draft) => {
    const stored = draft.users.find((u) => u.id === user.id);
    if (!stored) throw new Error('Account not found.');
    if (stored.emailVerified) {
      return { alreadyVerified: true as const };
    }
    const raw = crypto.randomBytes(24).toString('hex');
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    const nowIso = new Date().toISOString();
    draft.emailVerificationTokens.push({
      id: makeId('ev'),
      userId: stored.id,
      tokenHash: hash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      used: false,
      createdAt: nowIso,
    });
    draft.outboundMessages.unshift({
      id: makeId('msg'),
      channel: 'email',
      to: stored.email,
      subject: 'Verify your KLBA Stud Book account',
      body: `Please verify your email address using link: #/verify-email?token=${raw}`,
      status: 'sent',
      createdAt: nowIso,
      sentAt: nowIso,
    });
    return { alreadyVerified: false as const, previewVerificationToken: raw };
  });
  res.json({ ok: true, ...out });
});

app.post('/api/auth/logout', async (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const sess = sessions.get(token);
    sessions.delete(token);
    if (sess) {
      const db = readDb();
      const user = db.users.find((u) => u.id === sess.userId);
      if (user) {
        await withDbLock((draft) => {
          appendAudit(draft, user, 'SESSION_ENDED', 'sessions', user.id, null, {
            trustedDevice: sess.trustedDevice,
          });
        }).catch(() => undefined);
      }
    }
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({
    user: sanitizeUser(req.currentUser!),
    session: req.sessionRecord ? serializeSessionMeta(req.sessionRecord) : undefined,
  });
});

// -----------------------------------------------------------------------------
// MY PROFILE & TWO-STEP VERIFICATION MANAGEMENT
// -----------------------------------------------------------------------------

app.get('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const activeSessions = Array.from(sessions.entries())
    .filter(([, s]) => s.userId === user.id && !isSessionExpired(s).expired)
    .map(([tok, s]) => ({
      current: tok === req.sessionToken,
      ...serializeSessionMeta(s),
    }));

  res.json({
    user: sanitizeUser(user),
    twoFactorRequired: requiresTwoFactor(user.role),
    hasTotpSecret: Boolean(user.totpSecret),
    currentSession: req.sessionRecord ? serializeSessionMeta(req.sessionRecord) : null,
    activeSessions,
  });
});

app.put('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  const { name, phone, region } = req.body ?? {};
  if (!name?.trim() || !phone?.trim() || !region?.trim()) {
    res.status(400).json({ error: 'Name, phone number, and region are required.' });
    return;
  }
  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === current.id);
      if (!target) throw new Error('User not found.');
      const normalizedNewPhone = normalizePhone(String(phone));
      if (normalizedNewPhone.length < 9) {
        throw new Error('Enter a valid phone number.');
      }
      const oldValue = { name: target.name, phone: target.phone, region: target.region };
      target.name = String(name).trim();
      target.phone = String(phone).trim();
      target.region = String(region).trim();
      const newValue = { name: target.name, phone: target.phone, region: target.region };
      appendAudit(draft, target, 'PROFILE_UPDATED', 'users', target.id, oldValue, newValue);
      return sanitizeUser(target);
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
  }
});

app.post('/api/profile/change-password', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, current.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === current.id)!;
    target.passwordHash = hashPassword(newPassword);
    revokeAllUserSessions(target.id, req.sessionToken);
    appendAudit(draft, target, 'PASSWORD_CHANGED', 'users', target.id, null, {
      otherSessionsRevoked: true,
    });
  });
  res.json({ ok: true, message: 'Password updated and other sessions signed out.' });
});

app.post('/api/profile/2fa/setup-totp', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  const secret = generateTotpSecret();
  await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === current.id)!;
    target.pendingTotpSecret = secret;
  });
  res.json({
    secret,
    otpAuthUri: buildOtpAuthUri(secret, current.email),
    demoCurrentCode: ALLOW_DEMO_LOGIN ? computeTotp(secret) : undefined,
  });
});

app.post('/api/profile/2fa/send-sms', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  const code = String(crypto.randomInt(100000, 999999));
  pendingProfileSms.set(current.id, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
  await withDbLock((draft) => {
    draft.outboundMessages.unshift({
      id: makeId('sms'),
      channel: 'sms',
      to: current.phone,
      subject: 'KLBA 2FA Setup Code',
      body: `Your KLBA two-step verification setup code is ${code}.`,
      status: 'sent',
      createdAt: new Date().toISOString(),
      sentAt: new Date().toISOString(),
    });
  });
  res.json({
    ok: true,
    maskedPhone: current.phone.replace(/.(?=.{4})/g, '•'),
    demoCodeHint: ALLOW_DEMO_LOGIN ? code : undefined,
  });
});

app.post('/api/profile/2fa/enable', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  const method: TwoFactorMethod = req.body?.method === 'sms' ? 'sms' : 'totp';
  const code = String(req.body?.code || '').replace(/\s/g, '');

  if (method === 'totp') {
    const secret = current.pendingTotpSecret || current.totpSecret;
    if (!secret) {
      res.status(400).json({ error: 'Generate an authenticator app key first.' });
      return;
    }
    if (!verifyTotp(secret, code)) {
      res.status(400).json({ error: 'Incorrect 6-digit authenticator code.' });
      return;
    }
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === current.id)!;
      const oldVal = { twoFactorEnabled: target.twoFactorEnabled, twoFactorMethod: target.twoFactorMethod };
      target.totpSecret = secret;
      target.pendingTotpSecret = undefined;
      target.twoFactorEnabled = true;
      target.twoFactorMethod = 'totp';
      appendAudit(draft, target, 'TWO_FACTOR_ENABLED', 'users', target.id, oldVal, {
        twoFactorEnabled: true,
        twoFactorMethod: 'totp',
      });
      return sanitizeUser(target);
    });
    res.json({ user: updated });
    return;
  }

  const smsChallenge = pendingProfileSms.get(current.id);
  if (!smsChallenge || smsChallenge.expiresAt < Date.now() || !safeEqualCode(code, smsChallenge.code)) {
    res.status(400).json({ error: 'Invalid or expired SMS verification code.' });
    return;
  }
  pendingProfileSms.delete(current.id);
  const updated = await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === current.id)!;
    const oldVal = { twoFactorEnabled: target.twoFactorEnabled, twoFactorMethod: target.twoFactorMethod };
    target.twoFactorEnabled = true;
    target.twoFactorMethod = 'sms';
    appendAudit(draft, target, 'TWO_FACTOR_ENABLED', 'users', target.id, oldVal, {
      twoFactorEnabled: true,
      twoFactorMethod: 'sms',
    });
    return sanitizeUser(target);
  });
  res.json({ user: updated });
});

app.post('/api/profile/2fa/disable', requireAuth, async (req: AuthedRequest, res) => {
  const current = req.currentUser!;
  if (requiresTwoFactor(current.role)) {
    res.status(403).json({
      error: 'Two-step verification is mandatory for IT Admin, Accountant, and CEO accounts.',
    });
    return;
  }
  const updated = await withDbLock((draft) => {
    const target = draft.users.find((u) => u.id === current.id)!;
    const oldVal = { twoFactorEnabled: target.twoFactorEnabled, twoFactorMethod: target.twoFactorMethod };
    target.twoFactorEnabled = false;
    target.totpSecret = undefined;
    target.pendingTotpSecret = undefined;
    appendAudit(draft, target, 'TWO_FACTOR_DISABLED', 'users', target.id, oldVal, {
      twoFactorEnabled: false,
    });
    return sanitizeUser(target);
  });
  res.json({ user: updated });
});

app.post('/api/profile/sessions/revoke-others', requireAuth, async (req: AuthedRequest, res) => {
  const revoked = revokeAllUserSessions(req.currentUser!.id, req.sessionToken);
  await withDbLock((draft) => {
    appendAudit(draft, req.currentUser!, 'OTHER_SESSIONS_REVOKED', 'sessions', req.currentUser!.id, null, {
      revokedCount: revoked,
    });
  });
  res.json({ ok: true, revoked });
});

// -----------------------------------------------------------------------------
// SINGLE-RECORD FARM & ANIMAL ROUTES (STRICT SERVER-SIDE FARM ISOLATION)
// -----------------------------------------------------------------------------

app.get('/api/farms', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const farms =
    user.role === 'farmer'
      ? db.farms.filter((f) => getFarmerOwnedFarmIds(user.id).includes(f.id))
      : db.farms;
  const registrationFeeKes =
    db.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes ??
    db.settings.farmRegistrationFeeKes;
  res.json({ farms, registrationFeeKes });
});

app.post('/api/farms', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'accountant') {
    res.status(403).json({ error: 'Accountants cannot register farms.' });
    return;
  }

  const {
    name,
    county,
    subCounty,
    ward,
    physicalLocation,
    locationCoords,
    sizeAcres,
    speciesKept,
    productionType,
    farmerId: requestedFarmerId,
  } = req.body ?? {};

  if (!String(name || '').trim() || !String(county || '').trim() || !String(subCounty || '').trim()) {
    res.status(400).json({ error: 'Farm name, county, and sub-county are required.' });
    return;
  }
  const acres = Number(sizeAcres);
  if (!Number.isFinite(acres) || acres <= 0) {
    res.status(400).json({ error: 'Enter a valid farm size in acres greater than 0.' });
    return;
  }
  const speciesList = Array.isArray(speciesKept)
    ? speciesKept.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
    : [];
  if (speciesList.length === 0) {
    res.status(400).json({ error: 'Select at least one species kept on the farm.' });
    return;
  }
  const validProduction =
    productionType === 'dairy' || productionType === 'beef' || productionType === 'both'
      ? productionType
      : 'dairy';

  const coords = locationCoords
    ? validateFarmCoordinates(locationCoords.lat, locationCoords.lng)
    : null;
  if (locationCoords && (locationCoords.lat !== undefined || locationCoords.lng !== undefined) && !coords) {
    res.status(400).json({ error: 'Enter valid GPS coordinates (latitude -90..90, longitude -180..180).' });
    return;
  }

  try {
    const out = await withDbLock((draft) => {
      let farmer =
        user.role === 'farmer'
          ? draft.farmers.find((fm) => fm.userId === user.id)
          : draft.farmers.find((fm) => fm.id === requestedFarmerId);

      if (!farmer) {
        if (user.role === 'farmer') {
          throw new Error('Farmer profile not found for this account.');
        }
        throw new Error('Select a valid farmer account for this farm.');
      }

      const nowIso = new Date().toISOString();
      const farmId = makeId('f');
      const farm = {
        id: farmId,
        farmerId: farmer.id,
        herdNumber: null,
        name: String(name).trim(),
        county: String(county).trim(),
        subCounty: String(subCounty).trim(),
        ward: String(ward || '').trim(),
        physicalLocation: String(physicalLocation || '').trim(),
        locationCoords: coords ?? undefined,
        sizeAcres: Number(acres.toFixed(2)),
        speciesKept: speciesList,
        productionType: validProduction as 'dairy' | 'beef' | 'both',
        status: 'draft' as const,
        verified: false,
        continuing: false,
        registrationFeePaid: false,
        createdAt: nowIso,
      };
      draft.farms.unshift(farm);

      const fee =
        draft.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes ??
        draft.settings.farmRegistrationFeeKes;
      draft.numberCounters.invoiceSeq += 1;
      const inv: Invoice = {
        id: makeId('inv'),
        invoiceNumber: formatInvoiceNumber(draft.numberCounters.invoiceSeq),
        farmId,
        farmerId: farmer.id,
        purpose: 'farm_registration',
        lines: [
          {
            description: `Farm Registration Fee — ${farm.name}`,
            quantity: 1,
            unitAmountKes: fee,
            totalKes: fee,
          },
        ],
        totalKes: fee,
        paidKes: 0,
        status: 'unpaid',
        issuedAt: nowIso,
        issuedBy: 'system',
        emailedTo: farmer.email,
        emailedAt: nowIso,
      };
      draft.invoices.push(inv);

      appendAudit(draft, user, 'FARM_CREATED', 'farms', farmId, null, {
        name: farm.name,
        county: farm.county,
        subCounty: farm.subCounty,
        sizeAcres: farm.sizeAcres,
        speciesKept: farm.speciesKept,
        productionType: farm.productionType,
        status: 'draft',
      });

      return { farm, invoice: inv, registrationFeeKes: fee };
    });

    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not register farm.' });
  }
});

app.get('/api/farms/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const db = readDb();
  const farm = db.farms.find((f) => f.id === farmId);
  if (!farm) {
    res.status(404).json({ error: 'Farm record not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!canAccessFarmRecord(user.role, owned, farm.id)) {
      withDbLock((draft) => {
        appendAudit(draft, user, 'FARM_READ_BLOCKED', 'farms', farm.id, null, {
          reason: 'Cross-farm access attempt denied',
        });
      }).catch(() => undefined);
      res.status(403).json({ error: 'Access denied. You can only view your own farm records.' });
      return;
    }
  }
  const animals = db.animals.filter((a) => a.farmId === farm.id);
  const farmer = db.farmers.find((fm) => fm.id === farm.farmerId) ?? null;
  const registrationInvoice =
    db.invoices.find((i) => i.farmId === farm.id && i.purpose === 'farm_registration') ?? null;
  const receipts = db.receipts.filter((r) => r.farmId === farm.id);
  const registrationFeeKes =
    db.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes ??
    db.settings.farmRegistrationFeeKes;
  res.json({
    farm,
    farmer,
    animals,
    registrationInvoice,
    receipts,
    registrationFeeKes,
    canAddAnimal: canAddAnimalToFarm(farm.status, farm.verified),
  });
});

app.put('/api/farms/:id', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  if (user.role === 'accountant') {
    res.status(403).json({ error: 'Accountants have read-only access to farm records.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!canAccessFarmRecord(user.role, owned, farmId)) {
      res.status(403).json({ error: 'Access denied. You can only edit your own farm.' });
      return;
    }
  }
  try {
    const farm = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) throw new Error('Farm not found.');
      const oldValue = {
        name: f.name,
        county: f.county,
        subCounty: f.subCounty,
        ward: f.ward,
        physicalLocation: f.physicalLocation,
        sizeAcres: f.sizeAcres,
        productionType: f.productionType,
      };
      if (typeof req.body?.name === 'string' && req.body.name.trim()) f.name = req.body.name.trim();
      if (typeof req.body?.county === 'string' && req.body.county.trim()) f.county = req.body.county.trim();
      if (typeof req.body?.subCounty === 'string' && req.body.subCounty.trim()) f.subCounty = req.body.subCounty.trim();
      if (typeof req.body?.ward === 'string') f.ward = req.body.ward.trim();
      if (typeof req.body?.physicalLocation === 'string') f.physicalLocation = req.body.physicalLocation.trim();
      if (req.body?.locationCoords) {
        const coords = validateFarmCoordinates(req.body.locationCoords.lat, req.body.locationCoords.lng);
        if (coords) f.locationCoords = coords;
      }
      if (req.body?.sizeAcres !== undefined) {
        const acres = Number(req.body.sizeAcres);
        if (Number.isFinite(acres) && acres > 0) f.sizeAcres = Number(acres.toFixed(2));
      }
      if (Array.isArray(req.body?.speciesKept) && req.body.speciesKept.length > 0) {
        f.speciesKept = req.body.speciesKept.map((s: unknown) => String(s).trim().toLowerCase()).filter(Boolean);
      }
      if (req.body?.productionType === 'dairy' || req.body?.productionType === 'beef' || req.body?.productionType === 'both') {
        f.productionType = req.body.productionType;
      }
      const newValue = {
        name: f.name,
        county: f.county,
        subCounty: f.subCounty,
        ward: f.ward,
        physicalLocation: f.physicalLocation,
        sizeAcres: f.sizeAcres,
        productionType: f.productionType,
      };
      appendAudit(draft, user, 'FARM_UPDATED', 'farms', f.id, oldValue, newValue);
      return f;
    });
    res.json({ farm });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Farm update failed.' });
  }
});

app.get('/api/animals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    res.json({ animals: db.animals.filter((a) => owned.includes(a.farmId)) });
    return;
  }
  res.json({ animals: db.animals });
});

app.get('/api/animals/search-parents', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const sexFilter = req.query.sex === 'female' || req.query.sex === 'male' ? req.query.sex : '';
  const breedIdFilter = String(req.query.breedId || '').trim();
  const excludeId = String(req.query.excludeId || '').trim();

  const breedMap = new Map(db.breeds.map((b) => [b.id, b]));

  const matches = db.animals
    .filter((a) => {
      if (a.status !== 'verified' || !a.kNumber) return false;
      if (excludeId && a.id === excludeId) return false;
      if (sexFilter && a.sex !== sexFilter) return false;
      if (breedIdFilter && a.breedId !== breedIdFilter) return false;
      if (!q) return true;
      return (
        a.kNumber.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.earTag.toLowerCase().includes(q) ||
        (a.regNumber || '').toLowerCase().includes(q)
      );
    })
    .slice(0, 25)
    .map((a) => {
      const b = breedMap.get(a.breedId);
      return {
        id: a.id,
        kNumber: a.kNumber!,
        regNumber: a.regNumber,
        name: a.name,
        earTag: a.earTag,
        breedId: a.breedId,
        breedName: b?.name ?? 'Unknown',
        gradingGroup: b?.gradingGroup ?? '',
        sex: a.sex,
        animalClass: a.animalClass,
        status: a.status,
      };
    });

  res.json({ parents: matches });
});

app.get('/api/animals/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  const db = readDb();
  const animal = db.animals.find((a) => a.id === animalId);
  if (!animal) {
    res.status(404).json({ error: 'Animal record not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!canAccessFarmRecord(user.role, owned, animal.farmId)) {
      withDbLock((draft) => {
        appendAudit(draft, user, 'ANIMAL_READ_BLOCKED', 'animals', animal.id, null, {
          reason: 'Cross-farm animal access attempt denied',
        });
      }).catch(() => undefined);
      res.status(403).json({ error: 'Access denied. You can only view animals belonging to your own farm.' });
      return;
    }
  }
  const breed = db.breeds.find((b) => b.id === animal.breedId) ?? null;
  const farm = db.farms.find((f) => f.id === animal.farmId) ?? null;
  const summarizeParent = (id: string | null) => {
    if (!id) return null;
    const p = db.animals.find((a) => a.id === id);
    if (!p) return null;
    const pb = db.breeds.find((b) => b.id === p.breedId);
    return {
      id: p.id,
      kNumber: p.kNumber,
      regNumber: p.regNumber,
      name: p.name,
      earTag: p.earTag,
      breedId: p.breedId,
      breedName: pb?.name ?? 'Unknown',
      sex: p.sex,
      animalClass: p.animalClass,
      status: p.status,
    };
  };
  const classHistory = db.classHistory
    .filter((ch) => ch.animalId === animal.id)
    .map((ch) => ({
      ...ch,
      changedByName: ch.changedByName ?? db.users.find((u) => u.id === ch.changedBy)?.name ?? ch.changedBy,
    }));
  const activeCertificate = db.certificates.find(
    (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
  ) ?? null;
  res.json({
    animal,
    breed,
    farm,
    dam: summarizeParent(animal.damId),
    sire: summarizeParent(animal.sireId),
    classHistory,
    activeCertificate,
  });
});

app.put('/api/animals/:id', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  if (user.role === 'accountant') {
    res.status(403).json({ error: 'Accountants have read-only access to animal records.' });
    return;
  }
  try {
    const animal = await withDbLock((draft) => {
      const a = draft.animals.find((item) => item.id === animalId);
      if (!a) throw new Error('Animal not found.');
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!canAccessFarmRecord(user.role, owned, a.farmId)) {
          const err = new Error('Access denied. You can only edit animals on your own farm.');
          (err as Error & { status?: number }).status = 403;
          throw err;
        }
      }
      const oldValue = { name: a.name, earTag: a.earTag, animalClass: a.animalClass };
      if (typeof req.body?.name === 'string' && req.body.name.trim()) a.name = req.body.name.trim();
      if (typeof req.body?.earTag === 'string' && req.body.earTag.trim()) a.earTag = req.body.earTag.trim().toUpperCase();
      if (typeof req.body?.colourMarkings === 'string') a.colourMarkings = req.body.colourMarkings.trim();
      if (typeof req.body?.notes === 'string') a.notes = req.body.notes.trim();
      if (req.body?.birthWeightKg !== undefined) {
        const w = req.body.birthWeightKg === '' || req.body.birthWeightKg === null ? null : Number(req.body.birthWeightKg);
        if (w !== null && (!Number.isFinite(w) || w <= 0 || w > 120)) {
          const err = new Error('Birth weight must be between 0.1 and 120 kg.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }
        a.birthWeightKg = w;
      }

      if (a.status === 'draft') {
        if (req.body?.sex === 'female' || req.body?.sex === 'male') a.sex = req.body.sex;
        if (typeof req.body?.birthDate === 'string' && req.body.birthDate) a.birthDate = req.body.birthDate;
        if (typeof req.body?.breedId === 'string' && req.body.breedId) {
          const b = draft.breeds.find((item) => item.id === req.body.breedId);
          if (!b) {
            const err = new Error('Selected breed not found.');
            (err as Error & { status?: number }).status = 400;
            throw err;
          }
          a.breedId = b.id;
        }
        if (req.body?.damId !== undefined) a.damId = req.body.damId || null;
        if (req.body?.sireId !== undefined) a.sireId = req.body.sireId || null;

        const breed = draft.breeds.find((b) => b.id === a.breedId)!;
        const dam = a.damId ? draft.animals.find((x) => x.id === a.damId && x.status === 'verified') ?? null : null;
        const sire = a.sireId ? draft.animals.find((x) => x.id === a.sireId && x.status === 'verified') ?? null : null;
        if (a.damId && !dam) {
          const err = new Error('Selected dam is not a registered verified animal.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }
        if (a.sireId && !sire) {
          const err = new Error('Selected sire is not a registered verified animal.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }
        if (dam && dam.sex !== 'female') {
          const err = new Error('Selected dam must be female.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }
        if (sire && sire.sex !== 'male') {
          const err = new Error('Selected sire must be male.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }

        const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });
        a.animalClass = calc.animalClass;
        a.ruleVersionUsed = calc.ruleVersion;
        a.flaggedForStaff = calc.flaggedForStaff;
        a.flagReason = calc.flagReason;
        // Drafts never hold a K number or herd book number
        a.kNumber = null;
        a.regNumber = null;
      }

      const newValue = { name: a.name, earTag: a.earTag, animalClass: a.animalClass };
      appendAudit(draft, user, 'ANIMAL_UPDATED', 'animals', a.id, oldValue, newValue);
      return a;
    });
    res.json({ animal });
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 404;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Animal update failed.' });
  }
});

// -----------------------------------------------------------------------------
// BOOTSTRAP / DASHBOARD (STRICT ROLE & FARM ISOLATION)
// -----------------------------------------------------------------------------

app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const isFarmer = user.role === 'farmer';
  const isPrivileged = user.role === 'it_admin' || user.role === 'ceo';
  const isAccounts = user.role === 'accountant' || user.role === 'ceo';

  const ownedFarmIds = isFarmer ? getFarmerOwnedFarmIds(user.id) : [];

  const farms = isFarmer ? db.farms.filter((f) => ownedFarmIds.includes(f.id)) : db.farms;
  const farmers = isFarmer
    ? db.farmers.filter((f) => f.userId === user.id)
    : db.farmers;

  // Animals: farmers see ONLY their own farm animals; for parent lookup on verified animals, we expose a separate safe verifiedParentIndex!
  const animals = isFarmer
    ? db.animals.filter((a) => ownedFarmIds.includes(a.farmId))
    : db.animals;

  const verifiedParentIndex = db.animals
    .filter((a) => a.status === 'verified' && a.kNumber)
    .map((a) => ({
      id: a.id,
      kNumber: a.kNumber!,
      regNumber: a.regNumber,
      name: a.name,
      earTag: a.earTag,
      breedId: a.breedId,
      sex: a.sex,
      animalClass: a.animalClass,
      farmId: a.farmId,
    }));

  const verifications = isFarmer
    ? db.verificationRequests.filter((v) => ownedFarmIds.includes(v.farmId))
    : db.verificationRequests;

  const lactations = isFarmer
    ? db.lactations.filter((l) => ownedFarmIds.includes(l.farmId))
    : db.lactations;

  const milkEntries = isFarmer
    ? db.milkEntries.filter((m) => ownedFarmIds.includes(m.farmId))
    : db.milkEntries;

  const rawCerts = isFarmer
    ? db.certificates.filter((c) => ownedFarmIds.includes(c.farmId))
    : db.certificates;

  const certificates = rawCerts.map((c) => ({
    ...c,
    farmerUnlocked: isCertificateUnlockedForFarmer(c),
  }));

  const invoices = isFarmer
    ? db.invoices.filter((i) => ownedFarmIds.includes(i.farmId))
    : db.invoices;

  const payments = isFarmer
    ? db.payments.filter((p) => ownedFarmIds.includes(p.farmId))
    : db.payments;

  const receipts = isFarmer
    ? db.receipts.filter((r) => ownedFarmIds.includes(r.farmId))
    : db.receipts;

  const creditNotes = isFarmer
    ? db.creditNotes.filter((cn) => ownedFarmIds.includes(cn.farmId))
    : db.creditNotes;

  const notifications = db.notifications.filter((n) => {
    if (n.recipientUserId && n.recipientUserId === user.id) return true;
    if (n.recipientRole === user.role) {
      if (user.role === 'staff' && n.recipientSpecialization) {
        return n.recipientSpecialization === user.specialization;
      }
      return true;
    }
    return false;
  });

  res.json({
    user: sanitizeUser(user),
    breeds: db.breeds,
    classRules: db.classRules,
    learnPages: db.learnPages,
    feeSchedule: db.feeSchedule,
    settings: db.settings,
    farms,
    farmers,
    animals,
    verifiedParentIndex,
    verifications,
    lactations,
    milkEntries,
    certificates,
    certificateLogs: isFarmer ? [] : db.certificateLogs,
    invoices,
    payments,
    receipts,
    creditNotes,
    notifications,
    classHistory: isFarmer
      ? db.classHistory.filter((h) => animals.some((a) => a.id === h.animalId))
      : db.classHistory,
    numberCounters: isFarmer ? undefined : db.numberCounters,
    users: isPrivileged ? db.users.map(sanitizeUser) : [],
    auditLog: isPrivileged ? db.auditLog : [],
    changeReviews: isPrivileged ? db.changeReviews : [],
    outboundMessages: isPrivileged || isAccounts ? db.outboundMessages : [],
    permissions: {
      canEditAccounts: isAccounts,
      canVerifyAnimals: user.role === 'staff' || user.role === 'ceo',
      canEditAdmin: isPrivileged,
      canReviewChanges: user.role === 'ceo',
      canViewWorkerMetrics: isPrivileged,
    },
  });
});

// -----------------------------------------------------------------------------
// FARM ONBOARDING & VERIFICATION
// -----------------------------------------------------------------------------

app.post('/api/farms/:id/pay-fee', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const owned = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  if (user.role === 'farmer' && !owned.includes(farmId)) {
    res.status(403).json({ error: 'Cannot pay fees for another farm.' });
    return;
  }

  const rawMethod = req.body?.method;
  const method: 'mpesa' | 'card' | 'bank' =
    rawMethod === 'card' || rawMethod === 'bank' ? rawMethod : 'mpesa';

  let bankSlipData: { buffer: Buffer; ext: string; mimeType: string; originalName: string } | null = null;
  if (method === 'bank' && req.body?.bankSlipDataUrl) {
    const validated = validateBankSlipDataUrl(
      String(req.body.bankSlipDataUrl),
      String(req.body.bankSlipName || 'bank-slip.pdf')
    );
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    bankSlipData = {
      buffer: validated.buffer,
      ext: validated.meta.ext,
      mimeType: validated.meta.mimeType,
      originalName: validated.safeOriginalName,
    };
  }

  try {
    const out = await withDbLock((draft) => {
      const farm = draft.farms.find((f) => f.id === farmId);
      if (!farm) throw new Error('Farm not found.');
      if (farm.status === 'blocked') throw new Error('This farm is currently blocked.');
      const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId);
      if (!farmer) throw new Error('Farmer not found.');

      let inv = draft.invoices.find(
        (i) => i.farmId === farmId && i.purpose === 'farm_registration'
      );
      const currentFee =
        draft.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes ??
        draft.settings.farmRegistrationFeeKes;
      const nowIso = new Date().toISOString();

      if (!inv) {
        draft.numberCounters.invoiceSeq += 1;
        inv = {
          id: makeId('inv'),
          invoiceNumber: formatInvoiceNumber(draft.numberCounters.invoiceSeq),
          farmId,
          farmerId: farmer.id,
          purpose: 'farm_registration',
          lines: [
            {
              description: `Farm Registration Fee — ${farm.name}`,
              quantity: 1,
              unitAmountKes: currentFee,
              totalKes: currentFee,
            },
          ],
          totalKes: currentFee,
          paidKes: 0,
          status: 'unpaid',
          issuedAt: nowIso,
          issuedBy: 'system',
          emailedTo: farmer.email,
          emailedAt: nowIso,
        };
        draft.invoices.push(inv);
      }

      if (inv.status === 'paid' && farm.registrationFeePaid) {
        throw new Error('The registration fee for this farm has already been paid.');
      }

      // Sync unpaid registration fee to current settings amount
      if (inv.status === 'unpaid' && inv.totalKes !== currentFee) {
        inv.totalKes = currentFee;
        inv.lines = [
          {
            description: `Farm Registration Fee — ${farm.name}`,
            quantity: 1,
            unitAmountKes: currentFee,
            totalKes: currentFee,
          },
        ];
      }

      let storedSlipFile: string | undefined;
      if (bankSlipData) {
        if (!fs.existsSync(UPLOADS_DIR)) {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        }
        storedSlipFile = `slip-${farmId}-${Date.now()}${bankSlipData.ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, storedSlipFile), bankSlipData.buffer);
        farm.bankSlip = {
          fileName: bankSlipData.originalName,
          mimeType: bankSlipData.mimeType,
          sizeBytes: bankSlipData.buffer.length,
          storedFile: storedSlipFile,
          uploadedAt: nowIso,
        };
      }

      const defaultPrefix = method === 'mpesa' ? 'STK' : method === 'card' ? 'CRD' : 'BNK';
      const reference = String(
        req.body?.reference || `${defaultPrefix}-${Date.now().toString().slice(-6)}`
      ).trim();
      const paymentId = makeId('pay');

      draft.payments.push({
        id: paymentId,
        invoiceId: inv.id,
        farmId,
        method,
        reference,
        amountKes: inv.totalKes,
        status: 'completed',
        bankSlipFile: storedSlipFile,
        recordedBy: user.id,
        recordedAt: nowIso,
      });
      inv.paidKes = inv.totalKes;
      inv.status = 'paid';
      farm.registrationFeePaid = true;
      farm.status = 'paid';
      farmer.registrationFeePaid = true;

      draft.numberCounters.receiptSeq += 1;
      const receiptNumber = formatReceiptNumber(draft.numberCounters.receiptSeq);
      const receipt = {
        id: makeId('rct'),
        receiptNumber,
        invoiceId: inv.id,
        paymentId,
        farmId,
        herdNumber: farm.herdNumber ?? null,
        farmerName: farmer.fullName,
        farmName: farm.name,
        amountKes: inv.totalKes,
        method,
        reference,
        issuedAt: nowIso,
        emailedTo: farmer.email,
        pdfFile: `${receiptNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
      };
      draft.receipts.unshift(receipt);

      const postalLine = farmer.postalAddress
        ? `P.O. Box ${farmer.postalAddress.poBox}, ${farmer.postalAddress.town} ${farmer.postalAddress.postalCode}`.trim()
        : undefined;

      // Notify farmer via email record
      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: farmer.email,
        subject: `Receipt ${receipt.receiptNumber} — Farm Registration Paid`,
        body: `Dear ${farmer.fullName}, we received KES ${inv.totalKes.toLocaleString()} for ${farm.name} (Ref: ${reference}). Your official PDF receipt (${receipt.receiptNumber}) is attached and available in your account.`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      // Notify ALL recording_officer staff in the farm's region (bell + email)
      const officers = findRegionalRecordingOfficers(draft.users, farm.county);
      const regionName = resolveRegionForCounty(farm.county);
      for (const officer of officers) {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'recording_officer',
          recipientUserId: officer.id,
          title: 'Paid farm registration ready for verification',
          message: `${farm.name} (${farm.county}, ${regionName}) — KES ${inv.totalKes.toLocaleString()} paid (${reference}).`,
          entityType: 'farm',
          entityId: farmId,
          readBy: [],
          createdAt: nowIso,
        });
        draft.outboundMessages.unshift({
          id: makeId('msg'),
          channel: 'email',
          to: officer.email,
          subject: `Verification Needed: ${farm.name} (${farm.county})`,
          body: `${farmer.fullName} has paid the registration fee (KES ${inv.totalKes.toLocaleString()}, Ref: ${reference}) for ${farm.name} in ${farm.county}. Please review and verify in Farm Verifications.`,
          status: 'sent',
          createdAt: nowIso,
          sentAt: nowIso,
        });
      }

      appendAudit(
        draft,
        user,
        'FARM_FEE_PAID',
        'farms',
        farmId,
        { status: 'draft', registrationFeePaid: false },
        { status: 'paid', registrationFeePaid: true, method, reference, amountKes: inv.totalKes }
      );

      return {
        farm,
        receipt,
        invoice: inv,
        notifiedOfficers: officers.map((o) => o.name),
        pdfInput: {
          receiptNumber: receipt.receiptNumber,
          invoiceNumber: inv.invoiceNumber,
          farmerName: farmer.fullName,
          farmerEmail: farmer.email,
          postalAddress: postalLine,
          farmName: farm.name,
          herdNumber: farm.herdNumber ?? null,
          county: farm.county,
          description: `Farm Registration Fee — ${farm.name}`,
          amountKes: inv.totalKes,
          method,
          reference,
          issuedAt: nowIso,
        },
      };
    });

    await saveReceiptPdf(out.pdfInput);

    res.json({
      farm: out.farm,
      receipt: out.receipt,
      invoice: out.invoice,
      notifiedOfficers: out.notifiedOfficers,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment failed.' });
  }
});

app.get('/api/receipts/:id/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const receipt = db.receipts.find((r) => r.id === req.params.id || r.receiptNumber === req.params.id);
  if (!receipt) {
    res.status(404).json({ error: 'Receipt not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(receipt.farmId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const farm = db.farms.find((f) => f.id === receipt.farmId);
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const inv = db.invoices.find((i) => i.id === receipt.invoiceId);
  const fileName = receipt.pdfFile || `${receipt.receiptNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  const fullPath = getReceiptPdfPath(fileName);

  // Always regenerate cleanly if missing or to reflect the latest assigned Herd Number
  const postalLine = farmer?.postalAddress
    ? `P.O. Box ${farmer.postalAddress.poBox}, ${farmer.postalAddress.town} ${farmer.postalAddress.postalCode}`.trim()
    : undefined;
  await saveReceiptPdf({
    receiptNumber: receipt.receiptNumber,
    invoiceNumber: inv?.invoiceNumber || receipt.invoiceId,
    farmerName: receipt.farmerName || farmer?.fullName || 'KLBA Member',
    farmerEmail: receipt.emailedTo || farmer?.email || '',
    postalAddress: postalLine,
    farmName: receipt.farmName || farm?.name || 'Registered Farm',
    herdNumber: farm?.herdNumber || receipt.herdNumber || null,
    county: farm?.county || '',
    description: inv?.lines?.[0]?.description || `Payment — ${farm?.name || receipt.farmId}`,
    amountKes: receipt.amountKes,
    method: receipt.method,
    reference: receipt.reference,
    issuedAt: receipt.issuedAt,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
  res.sendFile(fullPath);
});

app.get('/api/farms/:id/bank-slip', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const db = readDb();
  const farm = db.farms.find((f) => f.id === farmId);
  if (!farm || !farm.bankSlip) {
    res.status(404).json({ error: 'No bank slip uploaded for this farm.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(farm.id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const safeFile = path.basename(farm.bankSlip.storedFile);
  const fullPath = path.join(UPLOADS_DIR, safeFile);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Uploaded bank slip file is missing.' });
    return;
  }
  res.setHeader('Content-Type', farm.bankSlip.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${farm.bankSlip.fileName}"`);
  res.sendFile(fullPath);
});

app.get('/api/farm-verifications', requireAuth, requireRoles('staff', 'ceo', 'it_admin', 'accountant'), (req: AuthedRequest, res) => {
  const db = readDb();
  const statusFilter = String(req.query.status || '').trim();
  const items = db.farms
    .filter((f) => (statusFilter ? (f.status || (f.verified ? 'verified' : 'draft')) === statusFilter : true))
    .map((f) => {
      const farmer = db.farmers.find((fm) => fm.id === f.farmerId) ?? null;
      const receipt = db.receipts.find((r) => r.farmId === f.id) ?? null;
      const invoice = db.invoices.find((i) => i.farmId === f.id && i.purpose === 'farm_registration') ?? null;
      return { farm: f, farmer, receipt, invoice };
    })
    .sort((a, b) => {
      const order: Record<string, number> = { paid: 0, needs_information: 1, draft: 2, verified: 3, blocked: 4 };
      const sa = a.farm.status || (a.farm.verified ? 'verified' : 'draft');
      const sb = b.farm.status || (b.farm.verified ? 'verified' : 'draft');
      return (order[sa] ?? 5) - (order[sb] ?? 5);
    });
  res.json({ items });
});

app.post('/api/farms/:id/request-info', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const note = String(req.body?.note || '').trim();
  if (!note) {
    res.status(400).json({ error: 'Enter details explaining what information is needed.' });
    return;
  }

  try {
    const farm = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) throw new Error('Farm not found.');
      if (f.verified || f.status === 'verified') {
        throw new Error('This farm has already been verified.');
      }
      const fm = draft.farmers.find((item) => item.id === f.farmerId);
      const nowIso = new Date().toISOString();
      const oldStatus = f.status;
      f.status = 'needs_information';
      f.infoRequestNote = note;
      f.infoRequestedBy = user.id;
      f.infoRequestedByName = user.name;
      f.infoRequestedAt = nowIso;

      if (fm) {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'farmer',
          recipientUserId: fm.userId,
          title: 'More information requested for your farm',
          message: `${f.name}: ${note}`,
          entityType: 'farm',
          entityId: f.id,
          readBy: [],
          createdAt: nowIso,
        });
        draft.outboundMessages.unshift({
          id: makeId('msg'),
          channel: 'email',
          to: fm.email,
          subject: `Action Required: ${f.name} Registration`,
          body: `Dear ${fm.fullName}, our recording officer (${user.name}) requested additional information for ${f.name}: "${note}". Please update your farm details and resubmit.`,
          status: 'sent',
          createdAt: nowIso,
          sentAt: nowIso,
        });
      }

      appendAudit(
        draft,
        user,
        'FARM_INFO_REQUESTED',
        'farms',
        f.id,
        { status: oldStatus },
        { status: 'needs_information', note }
      );
      return f;
    });
    res.json({ farm });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed.' });
  }
});

app.post('/api/farms/:id/resubmit', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const owned = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  if (user.role === 'farmer' && !owned.includes(farmId)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  try {
    const farm = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) throw new Error('Farm not found.');
      if (f.status !== 'needs_information') {
        throw new Error('Only farms awaiting information can be resubmitted.');
      }
      const nowIso = new Date().toISOString();
      f.status = 'paid';
      f.infoRequestNote = null;

      const officers = findRegionalRecordingOfficers(draft.users, f.county);
      for (const officer of officers) {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'recording_officer',
          recipientUserId: officer.id,
          title: 'Farm resubmitted for verification',
          message: `${f.name} (${f.county}) updated details and is ready for review.`,
          entityType: 'farm',
          entityId: f.id,
          readBy: [],
          createdAt: nowIso,
        });
      }

      appendAudit(draft, user, 'FARM_RESUBMITTED', 'farms', f.id, { status: 'needs_information' }, { status: 'paid' });
      return f;
    });
    res.json({ farm });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Resubmit failed.' });
  }
});

app.post('/api/farms/:id/block', requireAuth, requireRoles('ceo', 'it_admin'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const blocked = Boolean(req.body?.blocked);
  try {
    const farm = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) throw new Error('Farm not found.');
      const oldStatus = f.status;
      f.status = blocked ? 'blocked' : f.verified ? 'verified' : f.registrationFeePaid ? 'paid' : 'draft';
      appendAudit(draft, user, blocked ? 'FARM_BLOCKED' : 'FARM_UNBLOCKED', 'farms', f.id, { status: oldStatus }, { status: f.status });
      return f;
    });
    res.json({ farm });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Action failed.' });
  }
});

app.post('/api/farms/:id/verify', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  try {
    const out = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) return { statusCode: 404, error: 'Farm not found.' } as const;

      const check = checkFarmVerificationTransition(f);
      if (!check.allowed) {
        return { statusCode: check.statusCode, error: check.error } as const;
      }

      const fm = draft.farmers.find((item) => item.id === f.farmerId);
      const nowIso = new Date().toISOString();
      const oldValue = {
        status: f.status,
        verified: f.verified,
        herdNumber: f.herdNumber ?? null,
      };

      // Generate sequential unique Herd Number atomically on verification
      if (!f.herdNumber) {
        draft.numberCounters.herdNumberSeq = (draft.numberCounters.herdNumberSeq ?? 413) + 1;
        f.herdNumber = formatHerdNumber(draft.numberCounters.herdNumberSeq);
      }

      f.status = 'verified';
      f.verified = true;
      f.verifiedAt = nowIso;
      f.verifiedBy = user.id;
      f.verifiedByName = user.name;
      f.infoRequestNote = null;

      if (fm) {
        fm.verified = true;
        fm.verifiedAt = nowIso;
        fm.verifiedBy = user.id;
        fm.verifiedByName = user.name;

        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'farmer',
          recipientUserId: fm.userId,
          title: 'Your farm is verified',
          message: `${f.name} has been verified. Your Herd Number is ${f.herdNumber}.`,
          entityType: 'farm',
          entityId: f.id,
          readBy: [],
          createdAt: nowIso,
        });
        draft.outboundMessages.unshift({
          id: makeId('msg'),
          channel: 'email',
          to: fm.email,
          subject: `Farm Verified — Herd Number ${f.herdNumber}`,
          body: `Congratulations ${fm.fullName}, ${f.name} has been verified by ${user.name}. Your official Herd Number is ${f.herdNumber}. Please quote this number on all correspondence. You can now add animals to your farm.`,
          status: 'sent',
          createdAt: nowIso,
          sentAt: nowIso,
        });
      }

      // Attach assigned herd number to any existing receipts for this farm
      for (const r of draft.receipts) {
        if (r.farmId === f.id) r.herdNumber = f.herdNumber;
      }

      appendAudit(draft, user, 'FARM_VERIFIED', 'farms', f.id, oldValue, {
        status: 'verified',
        verified: true,
        herdNumber: f.herdNumber,
        verifiedByName: user.name,
      });

      return { statusCode: 200, farm: f, farmer: fm ?? null } as const;
    });

    if ('error' in out) {
      res.status(out.statusCode).json({ error: out.error });
      return;
    }

    res.json({ farm: out.farm, farmer: out.farmer });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not verify farm.' });
  }
});

// -----------------------------------------------------------------------------
// ANIMALS, AUTOMATIC CLASS CALCULATION & UPGRADES
// -----------------------------------------------------------------------------

app.post('/api/animals', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const {
    farmId,
    name,
    earTag,
    breedId,
    sex,
    birthDate,
    damId,
    sireId,
    birthWeightKg,
    colourMarkings,
    notes,
    saveAs,
    clientSubmissionId,
  } = req.body ?? {};

  const isDraft = saveAs === 'draft';

  if (!name?.trim() || !earTag?.trim() || !breedId || !sex || !birthDate) {
    res.status(400).json({ error: 'Name, ear tag, breed, sex, and birth date are required.' });
    return;
  }
  if (sex !== 'female' && sex !== 'male') {
    res.status(400).json({ error: 'Sex must be female or male.' });
    return;
  }

  let parsedWeight: number | null = null;
  if (birthWeightKg !== undefined && birthWeightKg !== null && birthWeightKg !== '') {
    const w = Number(birthWeightKg);
    if (!Number.isFinite(w) || w <= 0 || w > 120) {
      res.status(400).json({ error: 'Birth weight must be between 0.1 and 120 kg.' });
      return;
    }
    parsedWeight = w;
  }

  try {
    const result = await withDbLock((draft) => {
      if (clientSubmissionId && draft.processedSubmissionIds.includes(String(clientSubmissionId))) {
        const existing = draft.animals.find((a) => a.earTag === earTag.trim());
        return { duplicate: true, animal: existing };
      }

      const targetFarmId = String(farmId || (user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id)[0] : ''));
      const farm = draft.farms.find((f) => f.id === targetFarmId);
      if (!farm) throw new Error('Farm not found.');

      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(farm.id)) throw new Error('Access denied for this farm.');
      }

      if (!canAddAnimalToFarm(farm.status, farm.verified)) {
        throw new Error('Animals can only be added once the farm is verified.');
      }

      const breed = draft.breeds.find((b) => b.id === breedId);
      if (!breed) throw new Error('Breed not found.');

      const dam = damId ? draft.animals.find((a) => a.id === damId && a.status === 'verified' && a.kNumber) ?? null : null;
      const sire = sireId ? draft.animals.find((a) => a.id === sireId && a.status === 'verified' && a.kNumber) ?? null : null;

      if (damId && !dam) throw new Error('Selected dam is not a registered verified animal.');
      if (sireId && !sire) throw new Error('Selected sire is not a registered verified animal.');
      if (dam && dam.sex !== 'female') throw new Error('Selected dam must be female.');
      if (sire && sire.sex !== 'male') throw new Error('Selected sire must be male.');

      const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });

      // Automatic route determination: new farm (no verified animals) -> inspector, continuing -> office
      const verifiedAnimalsOnFarm = draft.animals.filter(
        (a) => a.farmId === farm.id && a.status === 'verified'
      ).length;
      const route: 'inspector' | 'office' = verifiedAnimalsOnFarm === 0 ? 'inspector' : 'office';

      const nowIso = new Date().toISOString();
      const animalId = makeId('a');
      let tempRef = '';
      if (!isDraft) {
        draft.numberCounters.appRefSeq = (draft.numberCounters.appRefSeq ?? 122) + 1;
        tempRef = formatAppRef(draft.numberCounters.appRefSeq);
      }

      const animal = {
        id: animalId,
        tempRef,
        kNumber: null,
        regNumber: null,
        farmId: farm.id,
        name: name.trim(),
        earTag: earTag.trim().toUpperCase(),
        breedId: breed.id,
        sex: sex as 'female' | 'male',
        birthDate: String(birthDate),
        damId: dam?.id ?? null,
        sireId: sire?.id ?? null,
        birthWeightKg: parsedWeight,
        colourMarkings: typeof colourMarkings === 'string' ? colourMarkings.trim() : '',
        notes: typeof notes === 'string' ? notes.trim() : '',
        animalClass: calc.animalClass,
        ruleVersionUsed: calc.ruleVersion,
        flaggedForStaff: calc.flaggedForStaff,
        flagReason: calc.flagReason,
        status: isDraft ? ('draft' as const) : ('pending_verification' as const),
        verificationRoute: route,
        firstPaymentAmount: 0,
        createdAt: nowIso,
      };
      draft.animals.unshift(animal);

      let vr = null;
      if (!isDraft) {
        vr = {
          id: makeId('vr'),
          animalId,
          farmId: farm.id,
          route,
          status: 'pending' as const,
          assignedStaffId: route === 'inspector' ? 'u-staff-insp' : 'u-staff-rec',
          requestedBy: user.id,
          requestedAt: nowIso,
          photos: [],
          notes:
            calc.flaggedForStaff && calc.flagReason
              ? calc.flagReason
              : route === 'inspector'
              ? 'New farm (no verified animals yet). Field inspection with GPS and photos required.'
              : 'Continuing farm. Office desk check against lineage records.',
        };
        draft.verificationRequests.unshift(vr);

        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: route === 'inspector' ? 'inspector' : 'recording_officer',
          title: calc.flaggedForStaff
            ? `Rule check needed: ${animal.name} (${tempRef})`
            : `New ${breed.name} registration (${tempRef})`,
          message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name}`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });
      }

      if (clientSubmissionId) draft.processedSubmissionIds.push(String(clientSubmissionId));

      appendAudit(draft, user, isDraft ? 'ANIMAL_DRAFT_SAVED' : 'ANIMAL_SUBMITTED', 'animals', animal.id, null, {
        tempRef,
        status: animal.status,
        animalClass: calc.animalClass,
        flaggedForStaff: calc.flaggedForStaff,
        route,
      });

      return { animal, verificationRequest: vr, calculation: calc };
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to register animal.' });
  }
});

app.post('/api/animals/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  try {
    const out = await withDbLock((draft) => {
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal) throw new Error('Animal not found.');
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(animal.farmId)) throw new Error('Access denied for this animal.');
      }
      if (animal.status !== 'draft') {
        throw new Error('Only draft animals can be submitted.');
      }
      const farm = draft.farms.find((f) => f.id === animal.farmId)!;
      if (!canAddAnimalToFarm(farm.status, farm.verified)) {
        throw new Error('Farm must be verified before submitting an animal.');
      }
      const breed = draft.breeds.find((b) => b.id === animal.breedId)!;
      const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId && a.status === 'verified') ?? null : null;
      const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId && a.status === 'verified') ?? null : null;
      const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });

      const verifiedAnimalsOnFarm = draft.animals.filter(
        (a) => a.farmId === farm.id && a.status === 'verified'
      ).length;
      const route: 'inspector' | 'office' = verifiedAnimalsOnFarm === 0 ? 'inspector' : 'office';

      draft.numberCounters.appRefSeq = (draft.numberCounters.appRefSeq ?? 122) + 1;
      const tempRef = formatAppRef(draft.numberCounters.appRefSeq);
      const nowIso = new Date().toISOString();

      animal.tempRef = tempRef;
      animal.kNumber = null;
      animal.regNumber = null;
      animal.status = 'pending_verification';
      animal.verificationRoute = route;
      animal.animalClass = calc.animalClass;
      animal.ruleVersionUsed = calc.ruleVersion;
      animal.flaggedForStaff = calc.flaggedForStaff;
      animal.flagReason = calc.flagReason;

      const vr = {
        id: makeId('vr'),
        animalId: animal.id,
        farmId: farm.id,
        route,
        status: 'pending' as const,
        assignedStaffId: route === 'inspector' ? 'u-staff-insp' : 'u-staff-rec',
        requestedBy: user.id,
        requestedAt: nowIso,
        photos: [],
        notes: calc.flaggedForStaff && calc.flagReason
          ? calc.flagReason
          : route === 'inspector'
          ? 'New farm (no verified animals yet). Field inspection with GPS and photos required.'
          : 'Continuing farm. Office desk check against lineage records.',
      };
      draft.verificationRequests.unshift(vr);

      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: route === 'inspector' ? 'inspector' : 'recording_officer',
        title: calc.flaggedForStaff
          ? `Rule check needed: ${animal.name} (${tempRef})`
          : `New ${breed.name} registration (${tempRef})`,
        message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name}`,
        entityType: 'verification',
        entityId: vr.id,
        readBy: [],
        createdAt: nowIso,
      });

      appendAudit(draft, user, 'ANIMAL_SUBMITTED', 'animals', animal.id, { status: 'draft' }, {
        tempRef,
        status: 'pending_verification',
        animalClass: calc.animalClass,
        flaggedForStaff: calc.flaggedForStaff,
      });

      return { animal, verificationRequest: vr, calculation: calc };
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Submission failed.' });
  }
});

app.post('/api/animals/:id/upgrade', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  const { damId, sireId } = req.body ?? {};

  try {
    const out = await withDbLock((draft) => {
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal) throw new Error('Animal not found.');
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(animal.farmId)) throw new Error('Access denied for this animal.');
      }
      const breed = draft.breeds.find((b) => b.id === animal.breedId);
      if (!breed) throw new Error('Breed not found.');

      const dam = damId ? draft.animals.find((a) => a.id === damId) ?? null : null;
      const sire = sireId ? draft.animals.find((a) => a.id === sireId) ?? null : null;

      if (!dam) {
        throw new Error('Selected dam is not a registered animal in the database.');
      }
      if (!sire) {
        throw new Error('Selected sire is not a registered animal in the database.');
      }

      const check = validateUpgrade({ animal, dam, sire, breed, rules: draft.classRules });
      if (!check.valid || !check.resultingClass) {
        throw new Error(check.errors.join(' '));
      }

      const previousClass = animal.animalClass;
      const nowIso = new Date().toISOString();
      animal.damId = dam.id;
      animal.sireId = sire.id;
      animal.animalClass = check.resultingClass;
      animal.ruleVersionUsed = check.ruleVersion ?? 1;
      animal.certificateNeedsNewVersion = true;

      const historyEntry = {
        id: makeId('ch'),
        animalId: animal.id,
        previousClass,
        newClass: check.resultingClass,
        damId: dam.id,
        sireId: sire.id,
        ruleVersion: animal.ruleVersionUsed,
        reason: check.reason || 'Upgraded by linking registered parents.',
        changedBy: user.id,
        changedByName: user.name,
        changedAt: nowIso,
      };
      draft.classHistory.unshift(historyEntry);

      // Mark existing registration certificates as needing a new version (same K & herd book numbers kept)
      const activeCerts = draft.certificates.filter(
        (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
      );
      for (const cert of activeCerts) {
        cert.needsNewVersion = true;
        draft.certificateLogs.unshift({
          id: makeId('cl'),
          certificateId: cert.id,
          action: 'edit',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          timestamp: nowIso,
          note: `Marked as needing a new certificate version after upgrade (${previousClass} → ${check.resultingClass}).`,
        });
      }

      appendAudit(draft, user, 'ANIMAL_UPGRADED', 'animals', animal.id, { animalClass: previousClass }, {
        animalClass: check.resultingClass,
        kNumber: animal.kNumber,
        regNumber: animal.regNumber,
        damId: dam.id,
        sireId: sire.id,
        certificateNeedsNewVersion: true,
      });

      return { animal, classHistoryEntry: historyEntry, certificateNeedsNewVersion: true };
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upgrade failed.' });
  }
});

// -----------------------------------------------------------------------------
// VERIFICATION QUEUE & ATOMIC K-NUMBER / REG-NUMBER ISSUANCE
// -----------------------------------------------------------------------------

app.post('/api/verifications/:id/approve', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const vrId = String(req.params.id);
  const { gps, photos, notes } = req.body ?? {};

  try {
    const out = await withDbLock((draft) => {
      const vr = draft.verificationRequests.find((r) => r.id === vrId);
      if (!vr) throw new Error('Verification request not found.');
      if (vr.status === 'approved') throw new Error('This animal has already been verified.');

      const animal = draft.animals.find((a) => a.id === vr.animalId);
      if (!animal) throw new Error('Animal not found.');
      const farm = draft.farms.find((f) => f.id === animal.farmId)!;
      const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId)!;
      const breed = draft.breeds.find((b) => b.id === animal.breedId)!;

      // Atomic unique number issuance inside serialized lock
      draft.numberCounters.kNumberSeq += 1;
      const kNumber = formatKNumber(draft.numberCounters.kNumberSeq, draft.settings.kNumberPrefix);

      const currentBreedSeq = draft.numberCounters.regNumberSeqByBreed[breed.code] ?? 0;
      const nextBreedSeq = currentBreedSeq + 1;
      draft.numberCounters.regNumberSeqByBreed[breed.code] = nextBreedSeq;
      const regNumber = formatRegNumber(breed.code, nextBreedSeq);

      const nowIso = new Date().toISOString();
      animal.kNumber = kNumber;
      animal.regNumber = regNumber;
      animal.status = 'verified';
      animal.verifiedAt = nowIso;
      animal.verifiedBy = user.id;

      // Mark farm as continuing once it has a verified animal
      farm.continuing = true;

      vr.status = 'approved';
      vr.completedAt = nowIso;
      vr.completedBy = user.id;
      if (gps && typeof gps.lat === 'number' && typeof gps.lng === 'number') {
        vr.gps = gps;
      }
      if (Array.isArray(photos)) {
        vr.photos = [...vr.photos, ...photos.slice(0, 4).map(String)];
      }
      if (notes) vr.notes = String(notes);

      // Issue registration certificate (staff can view/print immediately without unpaid mark)
      draft.numberCounters.regCertSeq += 1;
      const certNumber = formatCertificateNumber('registration', draft.numberCounters.regCertSeq);
      const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
      const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;
      const certificate: Certificate = {
        id: makeId('cert'),
        certNumber,
        type: 'registration',
        animalId: animal.id,
        farmId: farm.id,
        version: 1,
        status: 'active',
        issuedAt: nowIso,
        issuedBy: user.id,
        snapshotClass: animal.animalClass,
        snapshotKNumber: kNumber,
        snapshotRegNumber: regNumber,
        snapshotBreedName: breed.name,
        snapshotAnimalName: animal.name,
        snapshotEarTag: animal.earTag,
        snapshotFarmName: farm.name,
        snapshotOwnerName: farmer.fullName,
        snapshotSex: animal.sex,
        snapshotBirthDate: animal.birthDate,
        snapshotDamKNumber: dam?.kNumber ?? null,
        snapshotSireKNumber: sire?.kNumber ?? null,
        qrPayload: `https://klba.or.ke/verify/${certNumber}`,
      };
      draft.certificates.unshift(certificate);
      draft.certificateLogs.unshift({
        id: makeId('cl'),
        certificateId: certificate.id,
        action: 'issue',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        timestamp: nowIso,
        note: `Issued on ${vr.route} verification`,
      });

      // Automatically generate Accounts invoice priced by class
      const feeItem = draft.feeSchedule.find(
        (f) => f.category === 'animal_registration' && f.animalClass === animal.animalClass
      );
      const feeKes = feeItem?.amountKes ?? 1500;
      draft.numberCounters.invoiceSeq += 1;
      const invoice: Invoice = {
        id: makeId('inv'),
        invoiceNumber: formatInvoiceNumber(draft.numberCounters.invoiceSeq),
        farmId: farm.id,
        farmerId: farmer.id,
        animalId: animal.id,
        purpose: 'animal_registration',
        animalClass: animal.animalClass,
        lines: [
          {
            description: `Animal Registration — ${animal.name} (${animal.animalClass}, ${breed.code})`,
            quantity: 1,
            unitAmountKes: feeKes,
            totalKes: feeKes,
          },
        ],
        totalKes: feeKes,
        paidKes: 0,
        status: 'unpaid',
        issuedAt: nowIso,
        issuedBy: 'system',
        emailedTo: farmer.email,
        emailedAt: nowIso,
      };
      draft.invoices.unshift(invoice);

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: farmer.email,
        subject: `Verified! ${animal.name} assigned ${kNumber} — Invoice ${invoice.invoiceNumber}`,
        body: `Your animal has been verified and issued K Number ${kNumber} and Herd Book ${regNumber}. Please settle KES ${feeKes.toLocaleString()} to unlock certificate download.`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'accountant',
        title: `Invoice queued — ${invoice.invoiceNumber}`,
        message: `${animal.name} (${kNumber}) verified. KES ${feeKes.toLocaleString()} billed to ${farm.name}.`,
        entityType: 'invoice',
        entityId: invoice.id,
        readBy: [],
        createdAt: nowIso,
      });

      appendAudit(
        draft,
        user,
        vr.route === 'inspector' ? 'ANIMAL_VERIFIED_FIELD' : 'ANIMAL_VERIFIED_OFFICE',
        'animal',
        animal.id,
        { status: 'pending_verification', kNumber: null, regNumber: null },
        { status: 'verified', kNumber, regNumber, certNumber, invoiceNumber: invoice.invoiceNumber }
      );

      return { animal, verificationRequest: vr, certificate, invoice };
    });

    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
  }
});

app.post('/api/verifications/:id/escalate', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const vrId = String(req.params.id);
  const { reason } = req.body ?? {};
  try {
    const vr = await withDbLock((draft) => {
      const item = draft.verificationRequests.find((r) => r.id === vrId);
      if (!item) throw new Error('Verification request not found.');
      const animal = draft.animals.find((a) => a.id === item.animalId);
      item.route = 'inspector';
      item.status = 'pending';
      item.assignedStaffId = 'u-staff-insp';
      item.escalationReason = String(reason || 'Flagged for on-site inspector confirmation.');
      if (animal) animal.verificationRoute = 'inspector';
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'inspector',
        title: 'Animal escalated to field inspection',
        message: `${animal?.name || 'Animal'}: ${item.escalationReason}`,
        entityType: 'verification',
        entityId: item.id,
        readBy: [],
        createdAt: new Date().toISOString(),
      });
      appendAudit(draft, user, 'VERIFICATION_ESCALATED', 'verification', item.id, { route: 'office' }, { route: 'inspector', reason: item.escalationReason });
      return item;
    });
    res.json({ verificationRequest: vr });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Escalation failed.' });
  }
});

app.post('/api/verifications/:id/reject', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const vrId = String(req.params.id);
  const { notes } = req.body ?? {};
  try {
    const vr = await withDbLock((draft) => {
      const item = draft.verificationRequests.find((r) => r.id === vrId);
      if (!item) throw new Error('Verification request not found.');
      const animal = draft.animals.find((a) => a.id === item.animalId);
      item.status = 'rejected';
      item.completedAt = new Date().toISOString();
      item.completedBy = user.id;
      item.notes = String(notes || 'Rejected during verification review.');
      if (animal) animal.status = 'rejected';
      appendAudit(draft, user, 'VERIFICATION_REJECTED', 'animal', item.animalId, { status: 'pending_verification' }, { status: 'rejected', notes: item.notes });
      return item;
    });
    res.json({ verificationRequest: vr });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rejection failed.' });
  }
});

// -----------------------------------------------------------------------------
// CERTIFICATES (SERVER-SIDE PAYMENT LOCK FOR FARMERS)
// -----------------------------------------------------------------------------

app.get('/api/certificates/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const cert = db.certificates.find((c) => c.id === req.params.id);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(cert.farmId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (!isCertificateUnlockedForFarmer(cert)) {
      res.status(402).json({
        error: 'This certificate is locked until the registration invoice is paid in full.',
      });
      return;
    }
  }
  res.json({ certificate: cert });
});

app.post('/api/certificates/:id/log', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const certId = String(req.params.id);
  const action = String(req.body?.action || 'view') as 'view' | 'print' | 'download';
  const entry = await withDbLock((draft) => {
    const cert = draft.certificates.find((c) => c.id === certId);
    if (!cert) return null;
    if (user.role === 'farmer') {
      const owned = getFarmerOwnedFarmIds(user.id);
      if (!owned.includes(cert.farmId) || !isCertificateUnlockedForFarmer(cert)) {
        throw new Error('Certificate locked for farmer until paid.');
      }
    }
    const log = {
      id: makeId('cl'),
      certificateId: cert.id,
      action,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      timestamp: new Date().toISOString(),
      note: req.body?.note ? String(req.body.note) : undefined,
    };
    draft.certificateLogs.unshift(log);
    return log;
  });
  res.json({ log: entry });
});

app.post('/api/certificates/lactation', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { animalId } = req.body ?? {};
  try {
    const cert = await withDbLock((draft) => {
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal) throw new Error('Animal not found.');
      const breed = draft.breeds.find((b) => b.id === animal.breedId)!;
      const lactation = draft.lactations.find((l) => l.animalId === animal.id && l.status === 'active') ?? null;
      const check = validateLactationCertEligibility({
        animal,
        breed,
        lactation,
        milkEntries: draft.milkEntries,
        minVerifiedRecords: draft.settings.minLactationVerifiedRecords,
      });
      if (!check.eligible) {
        throw new Error(check.reasons.join(' '));
      }
      const farm = draft.farms.find((f) => f.id === animal.farmId)!;
      const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId)!;
      const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
      const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;
      const nowIso = new Date().toISOString();

      draft.numberCounters.lactCertSeq += 1;
      const certNumber = formatCertificateNumber('lactation', draft.numberCounters.lactCertSeq);
      const newCert: Certificate = {
        id: makeId('cert'),
        certNumber,
        type: 'lactation',
        animalId: animal.id,
        farmId: farm.id,
        version: 1,
        status: 'active',
        issuedAt: nowIso,
        issuedBy: user.id,
        snapshotClass: animal.animalClass,
        snapshotKNumber: animal.kNumber!,
        snapshotRegNumber: animal.regNumber!,
        snapshotBreedName: breed.name,
        snapshotAnimalName: animal.name,
        snapshotEarTag: animal.earTag,
        snapshotFarmName: farm.name,
        snapshotOwnerName: farmer.fullName,
        snapshotSex: animal.sex,
        snapshotBirthDate: animal.birthDate,
        snapshotDamKNumber: dam?.kNumber ?? null,
        snapshotSireKNumber: sire?.kNumber ?? null,
        qrPayload: `https://klba.or.ke/verify/${certNumber}`,
        lactationId: lactation!.id,
        avgDailyYield: check.avgDailyYield,
        verifiedRecordsCount: check.verifiedCount,
      };
      draft.certificates.unshift(newCert);
      appendAudit(draft, user, 'LACTATION_CERT_ISSUED', 'certificate', newCert.id, null, {
        certNumber,
        avgDailyYield: check.avgDailyYield,
        verifiedRecords: check.verifiedCount,
      });
      return newCert;
    });
    res.status(201).json({ certificate: cert });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cannot issue lactation certificate.' });
  }
});

// -----------------------------------------------------------------------------
// MILK RECORDING & LAB TESTS (SERVER-SIDE DAIRY & LACTATION CHECKS)
// -----------------------------------------------------------------------------

app.post('/api/milk/entries', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { animalId, date, morningYield, eveningYield, notes, clientSubmissionId } = req.body ?? {};
  const todayStr = new Date().toISOString().slice(0, 10);

  try {
    const out = await withDbLock((draft) => {
      if (clientSubmissionId && draft.processedSubmissionIds.includes(String(clientSubmissionId))) {
        const dup = draft.milkEntries.find((m) => m.clientSubmissionId === clientSubmissionId);
        return { duplicate: true, entry: dup };
      }

      const animal = draft.animals.find((a) => a.id === animalId) ?? null;
      if (user.role === 'farmer' && animal) {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(animal.farmId)) {
          throw new Error('You can only log milk records for your own farm.');
        }
      }
      const breed = animal ? draft.breeds.find((b) => b.id === animal.breedId) ?? null : null;
      const lactation = animal
        ? draft.lactations.find((l) => l.animalId === animal.id && l.status === 'active') ?? null
        : null;

      const check = validateMilkEntry({
        animal,
        breed,
        lactation,
        existingEntries: draft.milkEntries,
        date: String(date || ''),
        morningYield: Number(morningYield),
        eveningYield: Number(eveningYield),
        todayStr,
      });

      if (!check.valid) {
        throw new Error(check.errors.join(' '));
      }

      const nowIso = new Date().toISOString();
      const isStaff = user.role === 'staff' || user.role === 'ceo';
      const entry = {
        id: makeId('m'),
        animalId: animal!.id,
        farmId: animal!.farmId,
        lactationId: lactation!.id,
        date: String(date),
        morningYield: Number(morningYield),
        eveningYield: Number(eveningYield),
        totalYield: check.totalYield,
        notes: String(notes || '').trim(),
        source: isStaff ? ('milk_recorder' as const) : ('farmer_reported' as const),
        verified: isStaff,
        verifiedBy: isStaff ? user.id : undefined,
        verifiedAt: isStaff ? nowIso : undefined,
        flagged: false,
        createdBy: user.id,
        createdAt: nowIso,
        clientSubmissionId: clientSubmissionId ? String(clientSubmissionId) : undefined,
      };
      draft.milkEntries.unshift(entry);
      if (clientSubmissionId) draft.processedSubmissionIds.push(String(clientSubmissionId));

      // Notify by role (milk recorders, lab staff) — NOT everyone
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'milk_recorder',
        title: `New milk record — ${animal!.name}`,
        message: `${check.totalYield} L logged on ${date} (${entry.source === 'farmer_reported' ? 'Farmer-reported' : 'Staff verified'}).`,
        entityType: 'milk',
        entityId: entry.id,
        readBy: [],
        createdAt: nowIso,
      });
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'lab_staff',
        title: `Sample eligible for lab test — ${animal!.kNumber}`,
        message: `${animal!.name} recorded ${check.totalYield} L on ${date}.`,
        entityType: 'milk',
        entityId: entry.id,
        readBy: [],
        createdAt: nowIso,
      });

      appendAudit(draft, user, 'MILK_RECORD_ADDED', 'milk_entry', entry.id, null, {
        animalId: animal!.id,
        date,
        totalYield: check.totalYield,
      });

      return { entry };
    });

    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Milk entry rejected.' });
  }
});

app.post('/api/milk/entries/:id/verify', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const entry = await withDbLock((draft) => {
    const item = draft.milkEntries.find((m) => m.id === req.params.id);
    if (!item) throw new Error('Milk entry not found.');
    item.verified = true;
    item.flagged = false;
    item.flagReason = undefined;
    item.verifiedBy = user.id;
    item.verifiedAt = new Date().toISOString();
    appendAudit(draft, user, 'MILK_RECORD_VERIFIED', 'milk_entry', item.id, { verified: false }, { verified: true });
    return item;
  });
  res.json({ entry });
});

app.post('/api/milk/entries/:id/flag', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const entry = await withDbLock((draft) => {
    const item = draft.milkEntries.find((m) => m.id === req.params.id);
    if (!item) throw new Error('Milk entry not found.');
    item.flagged = true;
    item.flagReason = String(req.body?.reason || 'Requires milk recorder follow-up.');
    appendAudit(draft, user, 'MILK_RECORD_FLAGGED', 'milk_entry', item.id, { flagged: false }, { flagged: true, reason: item.flagReason });
    return item;
  });
  res.json({ entry });
});

app.post('/api/milk/entries/:id/lab', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { fatPercent, proteinPercent, cellCount, lactose, sampleNumber } = req.body ?? {};
  const check = validateLabEntry({
    fatPercent: Number(fatPercent),
    proteinPercent: Number(proteinPercent),
    cellCount: Number(cellCount),
    lactose: Number(lactose),
    sampleNumber: String(sampleNumber || ''),
  });
  if (!check.valid) {
    res.status(400).json({ error: check.errors.join(' ') });
    return;
  }
  const entry = await withDbLock((draft) => {
    const item = draft.milkEntries.find((m) => m.id === req.params.id);
    if (!item) throw new Error('Milk entry not found.');
    item.labResult = {
      fatPercent: Number(fatPercent),
      proteinPercent: Number(proteinPercent),
      cellCount: Number(cellCount),
      lactose: Number(lactose),
      sampleNumber: String(sampleNumber).trim(),
      recordedBy: user.id,
      recordedAt: new Date().toISOString(),
    };
    appendAudit(draft, user, 'LAB_RESULT_RECORDED', 'milk_entry', item.id, null, {
      sampleNumber: item.labResult.sampleNumber,
      fatPercent: item.labResult.fatPercent,
      proteinPercent: item.labResult.proteinPercent,
    });
    return item;
  });
  res.json({ entry });
});

app.post('/api/milk/lactations', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { animalId, calvingDate } = req.body ?? {};
  try {
    const lactation = await withDbLock((draft) => {
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal || animal.sex !== 'female' || animal.status !== 'verified') {
        throw new Error('Animal must be a verified female.');
      }
      const breed = draft.breeds.find((b) => b.id === animal.breedId);
      if (!breed || breed.purpose === 'beef') {
        throw new Error('Lactations can only be opened for dairy or dual-purpose breeds.');
      }
      for (const old of draft.lactations.filter((l) => l.animalId === animal.id && l.status === 'active')) {
        old.status = 'ended';
        old.endDate = new Date().toISOString().slice(0, 10);
      }
      const nextNo = draft.lactations.filter((l) => l.animalId === animal.id).length + 1;
      const newLac = {
        id: makeId('lac'),
        animalId: animal.id,
        farmId: animal.farmId,
        lactationNumber: nextNo,
        calvingDate: String(calvingDate || new Date().toISOString().slice(0, 10)),
        status: 'active' as const,
        unresolvedFlags: false,
      };
      draft.lactations.unshift(newLac);
      appendAudit(draft, user, 'LACTATION_OPENED', 'lactation', newLac.id, null, { animalId: animal.id, lactationNumber: nextNo });
      return newLac;
    });
    res.status(201).json({ lactation });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not open lactation.' });
  }
});

// -----------------------------------------------------------------------------
// ACCOUNTS (STRICTLY ACCOUNTANT & CEO WRITABLE — IT ADMIN BLOCKED AT SERVER LEVEL)
// -----------------------------------------------------------------------------

function enforceAccountsWriteAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = req.currentUser!;
  if (!canWriteAccounts(user.role)) {
    withDbLock((draft) => {
      appendAudit(
        draft,
        user,
        'ACCOUNTS_WRITE_BLOCKED',
        'accounts',
        req.originalUrl,
        null,
        { attemptedRole: user.role, method: req.method }
      );
    }).catch(() => undefined);
    res.status(403).json({
      error: 'Accounts tables can only be modified by the Accountant or CEO. Write access is blocked on the server.',
    });
    return;
  }
  next();
}

// Blanket read endpoint for accounts workspace (filtered strictly to own farm for farmers)
app.get('/api/accounts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const isFarmer = user.role === 'farmer';
  const ownedFarmIds = isFarmer ? getFarmerOwnedFarmIds(user.id) : [];
  res.json({
    canEdit: canWriteAccounts(user.role),
    feeSchedule: db.feeSchedule,
    invoices: isFarmer ? db.invoices.filter((i) => ownedFarmIds.includes(i.farmId)) : db.invoices,
    payments: isFarmer ? db.payments.filter((p) => ownedFarmIds.includes(p.farmId)) : db.payments,
    receipts: isFarmer ? db.receipts.filter((r) => ownedFarmIds.includes(r.farmId)) : db.receipts,
    creditNotes: isFarmer ? db.creditNotes.filter((c) => ownedFarmIds.includes(c.farmId)) : db.creditNotes,
  });
});

// Blanket guard ensuring ANY POST/PUT/PATCH/DELETE under /api/accounts is rejected with 403 for IT admin, staff, farmer
app.all('/api/accounts/*', requireAuth, (req: AuthedRequest, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  enforceAccountsWriteAccess(req, res, next);
});

app.put('/api/accounts/fees/:id', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const amountKes = Number(req.body?.amountKes);
  if (!Number.isFinite(amountKes) || amountKes < 0) {
    res.status(400).json({ error: 'Valid non-negative fee amount in KES is required.' });
    return;
  }
  try {
    const fee = await withDbLock((draft) => {
      const item = draft.feeSchedule.find((f) => f.id === req.params.id);
      if (!item) throw new Error('Fee item not found.');
      const oldAmt = item.amountKes;
      item.amountKes = Math.round(amountKes);
      item.updatedAt = new Date().toISOString();
      item.updatedBy = user.id;
      if (item.category === 'farm_registration') {
        draft.settings.farmRegistrationFeeKes = item.amountKes;
      }
      appendAudit(draft, user, 'FEE_UPDATED', 'fee_schedule', item.id, { amountKes: oldAmt }, { amountKes: item.amountKes });
      return item;
    });
    res.json({ fee });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Update failed.' });
  }
});

app.post('/api/accounts/invoices/:id/payments', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { method, reference, amountKes } = req.body ?? {};
  try {
    const out = await withDbLock((draft) => {
      const inv = draft.invoices.find((i) => i.id === req.params.id);
      if (!inv) throw new Error('Invoice not found.');
      if (inv.status === 'paid') throw new Error('Invoice is already paid.');
      const amt = Math.round(Number(amountKes ?? inv.totalKes - inv.paidKes));
      if (!Number.isFinite(amt) || amt <= 0) throw new Error('Payment amount must be positive.');
      const nowIso = new Date().toISOString();
      const paymentId = makeId('pay');
      const payment = {
        id: paymentId,
        invoiceId: inv.id,
        farmId: inv.farmId,
        method: method === 'bank' ? ('bank' as const) : ('mpesa' as const),
        reference: String(reference || `TXN-${Date.now().toString().slice(-6)}`).trim(),
        amountKes: amt,
        status: 'completed' as const,
        recordedBy: user.id,
        recordedAt: nowIso,
      };
      draft.payments.unshift(payment);
      inv.paidKes += amt;
      if (inv.paidKes >= inv.totalKes) {
        inv.status = 'paid';
      }

      // Track first payment recorded for animal (used for upgrade invoice math)
      if (inv.animalId && inv.purpose === 'animal_registration') {
        const animal = draft.animals.find((a) => a.id === inv.animalId);
        if (animal && animal.firstPaymentAmount === 0) {
          animal.firstPaymentAmount = amt;
        }
      }

      draft.numberCounters.receiptSeq += 1;
      const receipt = {
        id: makeId('rct'),
        receiptNumber: formatReceiptNumber(draft.numberCounters.receiptSeq),
        invoiceId: inv.id,
        paymentId,
        farmId: inv.farmId,
        amountKes: amt,
        method: payment.method,
        reference: payment.reference,
        issuedAt: nowIso,
        emailedTo: inv.emailedTo,
      };
      draft.receipts.unshift(receipt);
      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: inv.emailedTo,
        subject: `Receipt ${receipt.receiptNumber} — Payment Confirmed`,
        body: `Received KES ${amt.toLocaleString()} (${payment.method.toUpperCase()} ${payment.reference}) against ${inv.invoiceNumber}.`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });
      appendAudit(draft, user, 'PAYMENT_RECORDED', 'invoice', inv.id, { paidKes: inv.paidKes - amt }, {
        paidKes: inv.paidKes,
        receiptNumber: receipt.receiptNumber,
        reference: payment.reference,
      });
      return { invoice: inv, payment, receipt };
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment recording failed.' });
  }
});

app.post('/api/accounts/payments/:id/reverse', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const reason = String(req.body?.reason || 'Payment reversed by Accounts');
  try {
    const out = await withDbLock((draft) => {
      const payment = draft.payments.find((p) => p.id === req.params.id);
      if (!payment) throw new Error('Payment not found.');
      if (payment.status === 'reversed') throw new Error('Payment already reversed.');
      const inv = draft.invoices.find((i) => i.id === payment.invoiceId);
      if (!inv) throw new Error('Invoice not found.');
      const nowIso = new Date().toISOString();
      payment.status = 'reversed';
      payment.reversedBy = user.id;
      payment.reversedAt = nowIso;
      payment.reversalReason = reason;
      inv.paidKes = Math.max(0, inv.paidKes - payment.amountKes);
      inv.status = 'reversed'; // Immediately withdraws farmer certificate access on server!
      appendAudit(draft, user, 'PAYMENT_REVERSED', 'payment', payment.id, { status: 'completed' }, {
        status: 'reversed',
        invoiceStatus: 'reversed',
        reason,
      });
      return { payment, invoice: inv };
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Reversal failed.' });
  }
});

app.post('/api/accounts/invoices/:id/credit-notes', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { amountKes, reason } = req.body ?? {};
  try {
    const out = await withDbLock((draft) => {
      const inv = draft.invoices.find((i) => i.id === req.params.id);
      if (!inv) throw new Error('Invoice not found.');
      const amt = Math.round(Number(amountKes));
      if (!Number.isFinite(amt) || amt <= 0 || amt > inv.totalKes) {
        throw new Error(`Credit note amount must be between 1 and ${inv.totalKes}.`);
      }
      draft.numberCounters.creditNoteSeq += 1;
      const cn = {
        id: makeId('crn'),
        creditNoteNumber: formatCreditNoteNumber(draft.numberCounters.creditNoteSeq),
        invoiceId: inv.id,
        farmId: inv.farmId,
        amountKes: amt,
        reason: String(reason || 'Billing adjustment'),
        issuedBy: user.id,
        issuedAt: new Date().toISOString(),
      };
      draft.creditNotes.unshift(cn);
      if (amt >= inv.totalKes) inv.status = 'credited';
      appendAudit(draft, user, 'CREDIT_NOTE_ISSUED', 'invoice', inv.id, null, {
        creditNoteNumber: cn.creditNoteNumber,
        amountKes: amt,
        reason: cn.reason,
      });
      return { creditNote: cn, invoice: inv };
    });
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Credit note failed.' });
  }
});

// -----------------------------------------------------------------------------
// IT ADMIN & CEO GOVERNANCE (RULES, LEARN PAGES, SETTINGS, REVIEW FEED, METRICS)
// -----------------------------------------------------------------------------

app.post('/api/class-rules', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const breedGroup = String(req.body?.breedGroup || '').trim().toUpperCase();
  const damClass = req.body?.damClass as AnimalClass;
  const sireClass = req.body?.sireClass as AnimalClass;
  const resultingClass = req.body?.resultingClass as AnimalClass;
  const validClasses: AnimalClass[] = ['Pool', 'Foundation', 'Purebred', 'Pedigree'];
  if (!breedGroup || !validClasses.includes(damClass) || !validClasses.includes(sireClass) || !validClasses.includes(resultingClass)) {
    res.status(400).json({ error: 'Grading group, dam class, sire class, and resulting class are required.' });
    return;
  }
  const out = await withDbLock((draft) => {
    const matching = draft.classRules.filter(
      (r) => r.breedGroup.toUpperCase() === breedGroup && r.damClass === damClass && r.sireClass === sireClass
    );
    const maxVersion = matching.length > 0 ? Math.max(...matching.map((r) => r.version)) : 0;
    for (const old of matching) old.active = false;
    const nowIso = new Date().toISOString();
    const newRule = {
      id: makeId('cr'),
      breedGroup,
      damClass,
      sireClass,
      resultingClass,
      version: maxVersion + 1,
      active: true,
      updatedAt: nowIso,
      updatedBy: user.id,
    };
    draft.classRules.unshift(newRule);
    appendAudit(draft, user, 'CLASS_RULE_CREATED', 'class_rules', newRule.id, null, {
      breedGroup,
      damClass,
      sireClass,
      resultingClass,
      version: newRule.version,
    });
    return { rule: newRule };
  });
  res.status(201).json(out);
});

app.put('/api/class-rules/:id', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const resultingClass = req.body?.resultingClass as AnimalClass;
  const validClasses: AnimalClass[] = ['Pool', 'Foundation', 'Purebred', 'Pedigree'];
  if (!validClasses.includes(resultingClass)) {
    res.status(400).json({ error: 'Invalid resulting class.' });
    return;
  }
  try {
    const out = await withDbLock((draft) => {
      const oldRule = draft.classRules.find((r) => r.id === req.params.id);
      if (!oldRule) throw new Error('Class rule not found.');
      const nowIso = new Date().toISOString();
      // Preserve old row strictly (mark inactive); create a new version row
      oldRule.active = false;
      const groupRows = draft.classRules.filter(
        (r) =>
          r.breedGroup.toUpperCase() === oldRule.breedGroup.toUpperCase() &&
          r.damClass === oldRule.damClass &&
          r.sireClass === oldRule.sireClass
      );
      const nextVersion = Math.max(...groupRows.map((r) => r.version)) + 1;
      const newRule = {
        id: makeId('cr'),
        breedGroup: oldRule.breedGroup,
        damClass: oldRule.damClass,
        sireClass: oldRule.sireClass,
        resultingClass,
        version: nextVersion,
        active: true,
        updatedAt: nowIso,
        updatedBy: user.id,
      };
      draft.classRules.unshift(newRule);

      const oldValue = { id: oldRule.id, resultingClass: oldRule.resultingClass, version: oldRule.version, active: false };
      const newValue = { id: newRule.id, resultingClass: newRule.resultingClass, version: newRule.version, active: true };
      const review = {
        id: makeId('rev'),
        entityType: 'class_rule' as const,
        entityId: newRule.id,
        summary: `Updated ${oldRule.breedGroup} (${oldRule.damClass} × ${oldRule.sireClass}): ${oldRule.resultingClass} → ${resultingClass} (v${nextVersion})`,
        madeBy: user.id,
        madeByName: user.name,
        madeAt: nowIso,
        oldValue,
        newValue,
        status: user.role === 'ceo' ? ('approved' as const) : ('pending' as const),
      };
      draft.changeReviews.unshift(review);
      appendAudit(draft, user, 'CLASS_RULE_VERSIONED', 'class_rules', newRule.id, oldValue, newValue);
      return { rule: newRule, previousRule: oldRule, review };
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rule update failed.' });
  }
});

app.put('/api/breeds/:id', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { purpose, gradingGroup } = req.body ?? {};
  const breed = await withDbLock((draft) => {
    const b = draft.breeds.find((item) => item.id === req.params.id);
    if (!b) throw new Error('Breed not found.');
    const oldVal = { purpose: b.purpose, gradingGroup: b.gradingGroup };
    if (purpose === 'dairy' || purpose === 'beef' || purpose === 'both' || purpose === 'unknown') {
      b.purpose = purpose;
    }
    if (gradingGroup) b.gradingGroup = String(gradingGroup).trim().toUpperCase();
    const newVal = { purpose: b.purpose, gradingGroup: b.gradingGroup };
    draft.changeReviews.unshift({
      id: makeId('rev'),
      entityType: 'breed',
      entityId: b.id,
      summary: `Updated breed ${b.name}: purpose ${oldVal.purpose} → ${newVal.purpose}`,
      madeBy: user.id,
      madeByName: user.name,
      madeAt: new Date().toISOString(),
      oldValue: oldVal,
      newValue: newVal,
      status: user.role === 'ceo' ? 'approved' : 'pending',
    });
    appendAudit(draft, user, 'BREED_UPDATED', 'breeds', b.id, oldVal, newVal);
    return b;
  });
  res.json({ breed });
});

app.put('/api/learn/:id', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { title, summary, gradingNotes, upgradePath } = req.body ?? {};
  const page = await withDbLock((draft) => {
    const p = draft.learnPages.find((item) => item.id === req.params.id);
    if (!p) throw new Error('Learn page not found.');
    const oldVal = { title: p.title, summary: p.summary };
    if (title) p.title = String(title);
    if (summary) p.summary = String(summary);
    if (gradingNotes) p.gradingNotes = String(gradingNotes);
    if (upgradePath) p.upgradePath = String(upgradePath);
    p.updatedAt = new Date().toISOString();
    p.updatedBy = user.id;
    appendAudit(draft, user, 'LEARN_PAGE_UPDATED', 'learn_page', p.id, oldVal, { title: p.title, summary: p.summary });
    return p;
  });
  res.json({ page });
});

app.put('/api/admin/settings', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { minLactationVerifiedRecords, syncIntervalSeconds, dataSaverDefault } = req.body ?? {};
  const out = await withDbLock((draft) => {
    const oldVal = { ...draft.settings };
    if (Number.isFinite(Number(minLactationVerifiedRecords)) && Number(minLactationVerifiedRecords) >= 1) {
      draft.settings.minLactationVerifiedRecords = Math.round(Number(minLactationVerifiedRecords));
    }
    if (Number.isFinite(Number(syncIntervalSeconds)) && Number(syncIntervalSeconds) >= 5) {
      draft.settings.syncIntervalSeconds = Math.round(Number(syncIntervalSeconds));
    }
    if (typeof dataSaverDefault === 'boolean') {
      draft.settings.dataSaverDefault = dataSaverDefault;
    }
    draft.settings.updatedAt = new Date().toISOString();
    draft.settings.updatedBy = user.id;
    draft.changeReviews.unshift({
      id: makeId('rev'),
      entityType: 'setting',
      entityId: 'system_settings',
      summary: `Updated system settings (min lactation records: ${oldVal.minLactationVerifiedRecords} → ${draft.settings.minLactationVerifiedRecords})`,
      madeBy: user.id,
      madeByName: user.name,
      madeAt: draft.settings.updatedAt,
      oldValue: { minLactationVerifiedRecords: oldVal.minLactationVerifiedRecords, syncIntervalSeconds: oldVal.syncIntervalSeconds },
      newValue: { minLactationVerifiedRecords: draft.settings.minLactationVerifiedRecords, syncIntervalSeconds: draft.settings.syncIntervalSeconds },
      status: user.role === 'ceo' ? 'approved' : 'pending',
    });
    appendAudit(draft, user, 'SETTINGS_UPDATED', 'settings', 'system_settings', oldVal, { ...draft.settings });
    return draft.settings;
  });
  res.json({ settings: out });
});

app.post('/api/admin/users/:id/block', requireAuth, requireRoles('ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const blocked = Boolean(req.body?.blocked);
  try {
    const target = await withDbLock((draft) => {
      const t = draft.users.find((u) => u.id === req.params.id);
      if (!t) throw new Error('User not found.');
      if (t.id === user.id) throw new Error('CEO cannot block their own account.');
      const old = { blocked: t.blocked };
      t.blocked = blocked;
      appendAudit(draft, user, blocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED', 'user', t.id, old, { blocked });
      return sanitizeUser(t);
    });
    res.json({ user: target });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Action failed.' });
  }
});

app.post('/api/admin/change-reviews/:id/approve', requireAuth, requireRoles('ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const review = await withDbLock((draft) => {
    const rev = draft.changeReviews.find((r) => r.id === req.params.id);
    if (!rev) throw new Error('Review entry not found.');
    rev.status = 'approved';
    rev.reviewedBy = user.id;
    rev.reviewedAt = new Date().toISOString();
    appendAudit(draft, user, 'CHANGE_APPROVED', 'change_review', rev.id, { status: 'pending' }, { status: 'approved' });
    return rev;
  });
  res.json({ review });
});

app.post('/api/admin/change-reviews/:id/rollback', requireAuth, requireRoles('ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const review = await withDbLock((draft) => {
      const rev = draft.changeReviews.find((r) => r.id === req.params.id);
      if (!rev) throw new Error('Review entry not found.');
      if (rev.status === 'rolled_back') throw new Error('Already rolled back.');

      // Apply rollback to target entity while preserving complete history
      if (rev.entityType === 'class_rule' && rev.oldValue) {
        const rule = draft.classRules.find((r) => r.id === rev.entityId);
        if (rule && typeof rev.oldValue.resultingClass === 'string') {
          rule.resultingClass = rev.oldValue.resultingClass as AnimalClass;
          rule.version += 1;
          rule.updatedAt = new Date().toISOString();
          rule.updatedBy = user.id;
        }
      } else if (rev.entityType === 'setting' && rev.oldValue) {
        if (typeof rev.oldValue.minLactationVerifiedRecords === 'number') {
          draft.settings.minLactationVerifiedRecords = rev.oldValue.minLactationVerifiedRecords;
        }
        if (typeof rev.oldValue.syncIntervalSeconds === 'number') {
          draft.settings.syncIntervalSeconds = rev.oldValue.syncIntervalSeconds;
        }
      } else if (rev.entityType === 'breed' && rev.oldValue) {
        const breed = draft.breeds.find((b) => b.id === rev.entityId);
        if (breed && typeof rev.oldValue.purpose === 'string') {
          breed.purpose = rev.oldValue.purpose as 'dairy' | 'beef' | 'both';
        }
      }

      rev.status = 'rolled_back';
      rev.reviewedBy = user.id;
      rev.reviewedAt = new Date().toISOString();
      rev.reviewNote = String(req.body?.note || 'Rolled back by CEO.');
      appendAudit(draft, user, 'CHANGE_ROLLED_BACK', rev.entityType, rev.entityId, rev.newValue, rev.oldValue);
      return rev;
    });
    res.json({ review });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
  }
});

app.get('/api/admin/worker-metrics', requireAuth, requireRoles('it_admin', 'ceo'), (req, res) => {
  const db = readDb();
  const workers = db.users.filter((u) => u.role !== 'farmer');
  const metrics: WorkerMetricSummary[] = workers.map((w) => {
    const visitsDone = db.verificationRequests.filter(
      (v) => v.route === 'inspector' && v.completedBy === w.id
    ).length;
    const approvals = db.verificationRequests.filter(
      (v) => v.status === 'approved' && v.completedBy === w.id
    ).length;
    const rejections = db.verificationRequests.filter(
      (v) => v.status === 'rejected' && v.completedBy === w.id
    ).length;
    const milkEntriesVerified = db.milkEntries.filter((m) => m.verifiedBy === w.id).length;
    const labTestsEntered = db.milkEntries.filter((m) => m.labResult?.recordedBy === w.id).length;
    const backlogCount = db.verificationRequests.filter(
      (v) => v.status === 'pending' && v.assignedStaffId === w.id
    ).length;
    const errorsFlagged = db.milkEntries.filter((m) => m.flagged && m.createdBy === w.id).length;
    const totalActionsLogged = db.auditLog.filter((a) => a.actorId === w.id).length;
    const completedVrs = db.verificationRequests.filter(
      (v) => v.completedBy === w.id && v.completedAt
    );
    const avgReviewHours =
      completedVrs.length > 0
        ? Math.round(
            (completedVrs.reduce(
              (sum, v) =>
                sum + (new Date(v.completedAt!).getTime() - new Date(v.requestedAt).getTime()) / 3600000,
              0
            ) /
              completedVrs.length) *
              10
          ) / 10
        : 0;

    return {
      userId: w.id,
      name: w.name,
      role: w.role,
      specialization: w.specialization,
      region: w.region,
      visitsDone,
      approvals,
      rejections,
      milkEntriesVerified,
      labTestsEntered,
      avgReviewHours,
      backlogCount,
      errorsFlagged,
      totalActionsLogged,
    };
  });
  res.json({ metrics });
});

// -----------------------------------------------------------------------------
// USER MANAGEMENT (IT ADMIN ONLY FOR CREATE / EDIT / SPECIALIZATION / DEACTIVATE)
// -----------------------------------------------------------------------------

app.get('/api/admin/users', requireAuth, requireRoles('it_admin', 'ceo'), (_req, res) => {
  const db = readDb();
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/admin/users', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { name, email, phone, role, specializations, region, password } = req.body ?? {};
  const validRoles: UserRole[] = ['farmer', 'staff', 'accountant', 'it_admin', 'ceo'];

  if (!name?.trim() || !email?.trim() || !phone?.trim() || !region?.trim()) {
    res.status(400).json({ error: 'Name, email, phone, and region are required.' });
    return;
  }
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: 'Select a valid role.' });
    return;
  }
  const normalizedSpecs =
    role === 'staff'
      ? normalizeSpecializations(Array.isArray(specializations) ? specializations : [])
      : [];
  if (role === 'staff' && normalizedSpecs.length === 0) {
    res.status(400).json({ error: 'Select at least one specialization for staff members.' });
    return;
  }

  const rawPassword =
    typeof password === 'string' && password.length >= 8
      ? password
      : crypto.randomBytes(9).toString('base64url');

  try {
    const out = await withDbLock((draft) => {
      const lowerEmail = String(email).trim().toLowerCase();
      if (draft.users.some((u) => u.email.toLowerCase() === lowerEmail)) {
        throw new Error('A user with this email address already exists.');
      }
      const need2fa = requiresTwoFactor(role);
      const newUser: StoredUser = {
        id: makeId('u'),
        name: String(name).trim(),
        email: lowerEmail,
        phone: String(phone).trim(),
        role,
        specialization: normalizedSpecs[0],
        specializations: normalizedSpecs,
        region: String(region).trim(),
        blocked: false,
        active: true,
        twoFactorEnabled: need2fa,
        twoFactorRequired: need2fa,
        twoFactorMethod: need2fa ? 'totp' : 'sms',
        totpSecret: need2fa ? generateTotpSecret() : undefined,
        failedLoginAttempts: 0,
        lockedUntil: null,
        createdAt: new Date().toISOString(),
        passwordHash: hashPassword(rawPassword),
      };
      draft.users.unshift(newUser);
      appendAudit(draft, actor, 'USER_CREATED', 'users', newUser.id, null, {
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        specializations: newUser.specializations,
        region: newUser.region,
      });
      return { user: sanitizeUser(newUser), tempPasswordGenerated: !(typeof password === 'string' && password.length >= 8) };
    });
    res.status(201).json(out);
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Failed to create user.' });
  }
});

app.put('/api/admin/users/:id', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  const { name, phone, role, specializations, region, active, unlock } = req.body ?? {};
  const validRoles: UserRole[] = ['farmer', 'staff', 'accountant', 'it_admin', 'ceo'];

  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      const oldValue = {
        name: target.name,
        phone: target.phone,
        role: target.role,
        specializations: target.specializations ?? [],
        region: target.region,
        active: !target.blocked,
        lockedUntil: target.lockedUntil ?? null,
      };

      if (typeof name === 'string' && name.trim()) target.name = name.trim();
      if (typeof phone === 'string' && phone.trim()) target.phone = phone.trim();
      if (typeof region === 'string' && region.trim()) target.region = region.trim();

      if (role !== undefined) {
        if (!validRoles.includes(role)) throw new Error('Invalid role.');
        target.role = role;
        const need2fa = requiresTwoFactor(role);
        target.twoFactorRequired = need2fa;
        if (need2fa) {
          target.twoFactorEnabled = true;
          if (!target.totpSecret) target.totpSecret = generateTotpSecret();
          if (!target.twoFactorMethod) target.twoFactorMethod = 'totp';
        }
      }

      if (target.role === 'staff') {
        if (Array.isArray(specializations)) {
          const normalized = normalizeSpecializations(specializations as StaffSpecialization[]);
          if (normalized.length === 0) {
            throw new Error('Staff users must have at least one specialization.');
          }
          target.specializations = normalized;
          target.specialization = normalized[0];
        }
      } else {
        target.specializations = [];
        target.specialization = undefined;
      }

      if (typeof active === 'boolean') {
        if (target.id === actor.id && !active) {
          throw new Error('You cannot deactivate your own IT Admin account.');
        }
        target.active = active;
        target.blocked = !active;
        if (!active) revokeAllUserSessions(target.id);
      }

      if (unlock === true) {
        target.failedLoginAttempts = 0;
        target.lockedUntil = null;
      }

      const newValue = {
        name: target.name,
        phone: target.phone,
        role: target.role,
        specializations: target.specializations ?? [],
        region: target.region,
        active: !target.blocked,
        lockedUntil: target.lockedUntil ?? null,
      };

      appendAudit(draft, actor, 'USER_UPDATED', 'users', target.id, oldValue, newValue);
      return sanitizeUser(target);
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
  }
});

app.post('/api/admin/users/:id/deactivate', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      if (target.id === actor.id) throw new Error('You cannot deactivate your own account.');
      const oldValue = { active: !target.blocked, blocked: target.blocked };
      target.blocked = true;
      target.active = false;
      revokeAllUserSessions(target.id);
      appendAudit(draft, actor, 'USER_DEACTIVATED', 'users', target.id, oldValue, {
        active: false,
        blocked: true,
      });
      return sanitizeUser(target);
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not deactivate user.' });
  }
});

app.post('/api/admin/users/:id/reactivate', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      const oldValue = { active: !target.blocked, blocked: target.blocked };
      target.blocked = false;
      target.active = true;
      target.failedLoginAttempts = 0;
      target.lockedUntil = null;
      appendAudit(draft, actor, 'USER_REACTIVATED', 'users', target.id, oldValue, {
        active: true,
        blocked: false,
      });
      return sanitizeUser(target);
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not reactivate user.' });
  }
});

// -----------------------------------------------------------------------------
// APPEND-ONLY AUDIT LOG (IT ADMIN & CEO READ/EXPORT; NO EDIT/DELETE ANYWHERE)
// -----------------------------------------------------------------------------

app.get('/api/audit-log', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (!canViewAuditLog(user.role)) {
    res.status(403).json({ error: 'Only IT Admin and CEO can view the audit log.' });
    return;
  }
  const rows = queryAuditLog({
    user: typeof req.query.user === 'string' ? req.query.user : undefined,
    table: typeof req.query.table === 'string' ? req.query.table : undefined,
    action: typeof req.query.action === 'string' ? req.query.action : undefined,
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });

  const all = readDb().auditLog;
  const users = Array.from(new Set(all.map((a) => a.user ?? a.actorName))).sort();
  const tables = Array.from(new Set(all.map((a) => a.table ?? a.entityType))).sort();
  const actions = Array.from(new Set(all.map((a) => a.action))).sort();

  res.json({ rows, totalCount: all.length, facets: { users, tables, actions } });
});

app.get('/api/audit-log/export.csv', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (!canViewAuditLog(user.role)) {
    res.status(403).json({ error: 'Only IT Admin and CEO can export the audit log.' });
    return;
  }
  const filters = {
    user: typeof req.query.user === 'string' ? req.query.user : undefined,
    table: typeof req.query.table === 'string' ? req.query.table : undefined,
    action: typeof req.query.action === 'string' ? req.query.action : undefined,
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  };
  const rows = queryAuditLog(filters);

  await withDbLock((draft) => {
    appendAudit(draft, user, 'AUDIT_EXPORTED', 'audit_log', 'export.csv', null, {
      rowCount: rows.length,
      filters,
    });
  });

  const header = [
    'ID',
    'Time',
    'User',
    'Role',
    'Action',
    'Table',
    'Record ID',
    'Old Value',
    'New Value',
    'IP Address',
    'Device',
  ]
    .map(escapeCsvCell)
    .join(',');

  const lines = rows.map((r) =>
    [
      r.id,
      r.time ?? r.timestamp,
      r.user ?? r.actorName,
      r.role ?? r.actorRole,
      r.action,
      r.table ?? r.entityType,
      r.recordId ?? r.entityId,
      r.oldValue ? JSON.stringify(r.oldValue) : '',
      r.newValue ? JSON.stringify(r.newValue) : '',
      r.ipAddress ?? '',
      r.device ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="klba-audit-log.csv"');
  res.send([header, ...lines].join('\r\n'));
});

// Explicitly block every attempt to forge, edit, or delete audit_log rows (HTTP 403)
const rejectAuditTamper = (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  withDbLock((draft) => {
    appendAudit(draft, user, 'AUDIT_TAMPER_BLOCKED', 'audit_log', req.params.id || 'all', null, {
      method: req.method,
      path: req.originalUrl,
    });
  }).catch(() => undefined);
  res.status(403).json({
    error: 'Audit log records cannot be modified or deleted.',
  });
};

app.post('/api/audit-log', requireAuth, rejectAuditTamper);
app.put('/api/audit-log', requireAuth, rejectAuditTamper);
app.patch('/api/audit-log', requireAuth, rejectAuditTamper);
app.delete('/api/audit-log', requireAuth, rejectAuditTamper);
app.put('/api/audit-log/:id', requireAuth, rejectAuditTamper);
app.patch('/api/audit-log/:id', requireAuth, rejectAuditTamper);
app.delete('/api/audit-log/:id', requireAuth, rejectAuditTamper);

app.put('/api/settings/registration-fee', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const amountKes = Number(req.body?.amountKes);
  if (!Number.isFinite(amountKes) || amountKes < 0) {
    res.status(400).json({ error: 'Enter a valid non-negative registration fee in KES.' });
    return;
  }
  const rounded = Math.round(amountKes);
  const out = await withDbLock((draft) => {
    const oldAmt = draft.settings.farmRegistrationFeeKes;
    draft.settings.farmRegistrationFeeKes = rounded;
    draft.settings.updatedAt = new Date().toISOString();
    draft.settings.updatedBy = user.id;
    const feeItem = draft.feeSchedule.find((f) => f.category === 'farm_registration');
    if (feeItem) {
      feeItem.amountKes = rounded;
      feeItem.updatedAt = draft.settings.updatedAt;
      feeItem.updatedBy = user.id;
    }
    appendAudit(draft, user, 'REGISTRATION_FEE_UPDATED', 'settings', 'system_settings', { farmRegistrationFeeKes: oldAmt }, { farmRegistrationFeeKes: rounded });
    return { farmRegistrationFeeKes: rounded };
  });
  res.json(out);
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const userSpecs = user.specializations && user.specializations.length > 0
    ? user.specializations
    : user.specialization
    ? [user.specialization]
    : [];

  const items = db.notifications
    .filter((n) => {
      if (n.recipientUserId) return n.recipientUserId === user.id;
      if (user.role === 'ceo') return true;
      if (n.recipientRole !== user.role) return false;
      if (n.recipientSpecialization && user.role === 'staff') {
        return userSpecs.includes(n.recipientSpecialization);
      }
      return true;
    })
    .slice(0, 30)
    .map((n) => ({
      ...n,
      read: n.readBy.includes(user.id),
    }));

  res.json({ notifications: items, unreadCount: items.filter((n) => !n.read).length });
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  await withDbLock((draft) => {
    const n = draft.notifications.find((item) => item.id === req.params.id);
    if (n && !n.readBy.includes(user.id)) n.readBy.push(user.id);
  });
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  await withDbLock((draft) => {
    for (const n of draft.notifications) {
      if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
    }
  });
  res.json({ ok: true });
});

// -----------------------------------------------------------------------------
// VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD)
// -----------------------------------------------------------------------------

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KLBA Registry office server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KLBA server:', err);
  process.exit(1);
});
