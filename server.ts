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
import {
  ANIMAL_FIELD_LABELS,
  FARM_FIELD_LABELS,
  FARMER_FIELD_LABELS,
  applyModificationMeta,
  buildModificationHistory,
  canStaffEditVerifiedRecords,
  computeFieldDiffs,
  formatFieldValueForDiff,
} from './server/recordModifications';
import {
  buildBatchBirthNotificationLetterPayload,
  buildBirthNotificationLetterPayload,
  ensureBirthNotificationsConfig,
  evaluateThirtyDayRule,
  findBoranBreed,
  formatBirthLetterNumber,
  formatBirthNotificationRef,
  isBirthNotificationAccessibleByUser,
  isBoranBreed,
  isValidBirthDateStr,
  validateSameDayBatch,
} from './server/birthNotifications';
import {
  generateBatchBirthLetterPdfBuffer,
  generateBirthLetterPdfBuffer,
  getBirthLetterPdfPath,
  saveBatchBirthLetterPdf,
  saveBirthLetterPdf,
} from './server/birthNotificationsPdf';
import { hashPassword, verifyPassword, type KlbaDatabase, type StoredUser } from './server/seed';
import {
  canItAdminAccessUser,
  cancelFarmerDeletionRequest,
  completeAccountDeletion,
  filterUsersForViewer,
  isEmployeeRole,
  listAccountDeletionRequests,
  processDueAccountDeletions,
  submitFarmerAccountDeletionRequest,
} from './server/accountDeletion';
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
  addDaysIso,
  buildCsvDocument,
  buildDailyPaymentsReport,
  buildUnpaidReport,
  confirmBankSlipPayment,
  createPriceItem,
  createUpgradeInvoiceIfDue,
  ensureAccountsConfig,
  isAccountsAuditEntry,
  issueCreditNote,
  overrideCertificateRelease,
  recordInvoicePayment,
  resolveActiveFee,
  reversePaymentWithLock,
  updatePriceWithHistory,
} from './server/accounts';
import {
  generateAccountsReportPdfBuffer,
  getInvoicePdfPath,
  saveInvoicePdf,
} from './server/accountsPdf';
import {
  buildPublicVerifyUrl,
  createRegistrationCertificateForAnimal,
  editCertificateWithVersioning,
  ensureVerifiedAnimalsHaveCertificates,
  formatFarmerAddress,
  formatFarmerAddressLines,
  formatLetterDate,
  isFarmerCertificateReleased,
  issueLactationCertificate,
  logCertificateAccess,
  payOwnershipTransferFee,
  rejectOwnershipTransfer,
  requestOwnershipTransfer,
  resolvePublicCertificateVerification,
  searchTransferRecipientFarms,
  syncActiveCertificatesForFarm,
  syncActiveCertificatesForFarmer,
  syncActiveCertificatesFromAnimal,
  transferAnimals,
  verifyOwnershipTransfer,
} from './server/certificates';
import {
  generateAnimalDetailsSheetPdfBuffer,
  generateFarmDetailsSheetPdfBuffer,
  generateLactationCertPdfBuffer,
  generateRegistrationCertPdfBuffer,
  generateTransferLetterPdfBuffer,
  getCertificateFilePath,
  saveLactationCertPdf,
  saveRegistrationCertPdf,
  saveTransferLetterPdf,
} from './server/certificatesPdf';
import {
  canUserSeeNotification,
  checkAnimalMilkEligibility,
  createMilkEntryWithRules,
  editMilkEntryWithReason,
  endLactationRecord,
  farmHasDairyAnimals,
  isDairyBreed,
  matchesRegion,
  openLactationRecord,
  recordLabTestDayBatch,
  userHasSpecialization,
} from './server/milkRecording';
import {
  applyOfficeSyncBatch,
  buildMysqlEnvTemplate,
  buildMysqlSyncScript,
  getOfficeSyncStatus,
  verifyOfficeSyncAuth,
  type OfficeSyncBatchInput,
} from './server/officeSync';
import {
  emitPaymentNotifications,
  sanitizeAnimalForUser,
  sanitizeFarmVerificationItemForUser,
  sanitizeNotificationForUser,
} from './server/notificationsPrivacy';
import {
  buildFarmAnimalsCsv,
  buildPedigreeAndPerformance,
  computeAnalytics,
  computeBreedTotals,
  queryAlertCentre,
  queryAnimalsServerSide,
  queryFarmsServerSide,
} from './server/staffTools';
import {
  buildPrebuiltReport,
  buildWorkerProfile,
  computeCeoDashboard,
  computeWorkerPerformance,
  ensureNotificationRules,
  pushCeoAlert,
  recordChangeReview,
  reportToCsv,
  reportToPdfBuffer,
  rollbackChangeReview,
  type PrebuiltReportKey,
} from './server/adminExecutive';
import {
  buildFarmerHomeSummary,
  buildGradingOverviewLearnPage,
  canFarmerEditAnimalField,
  generateLearnPagePdfBuffer,
  getRichLearnPages,
} from './server/farmerExperience';
import {
  nextRegistrationBatchId,
  payFarmerBatch,
  queuePaidInvoiceEmail,
} from './server/batchPayments';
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
  isPrivateOrLoopbackIp,
  pickClientIpFromHeaders,
  resolveIpLocation,
} from './server/ipGeo';
import {
  VERIFICATION_PHOTOS_DIR,
  buildLineageChecklist,
  determineVerificationRoute,
  ensureVerificationConfig,
  findAnimalWithSameName,
  findRegionalInspectors,
  issueVerificationNumbers,
  normalizeAnimalName,
  saveInspectorPhoto,
  type IncomingInspectorPhoto,
} from './server/verification';
import {
  MAX_INSPECTOR_PHOTOS,
  MIN_INSPECTOR_PHOTOS,
  calculateAnimalClass,
  calculateUpgradeFee,
  formatAnnualKNumber,
  formatAppRef,
  formatCertificateNumber,
  formatCreditNoteNumber,
  formatHerdBookNumber,
  formatInvoiceNumber,
  formatKNumber,
  formatReceiptNumber,
  formatRegNumber,
  validateInspectorPhotoCount,
  validateUpgrade,
} from './src/domain/classRules';
import {
  validateLabEntry,
  validateLactationCertEligibility,
  validateMilkEntry,
} from './src/domain/validation';
import type {
  Animal,
  AnimalClass,
  Certificate,
  Invoice,
  StaffSpecialization,
  TwoFactorMethod,
  UserRole,
  WorkerMetricSummary,
} from './src/domain/types';
import type {
  CertLactationDetails,
  LactationHistoryRow,
  LactationTestRow,
} from './src/domain/breedSocieties';
import { computeLactationMetrics } from './src/domain/lactationRules';

dotenv.config();

const app = express();
app.set('trust proxy', true);
const PORT = Number(process.env.PORT || 3000);
const ALLOW_DEMO_LOGIN = process.env.ALLOW_DEMO_LOGIN !== 'false';

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
app.use(express.json({ limit: '8mb' }));

function extractClientIp(req: Request): string {
  return pickClientIpFromHeaders(req.headers, req.ip || req.socket.remoteAddress);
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

const SAMPLE_ACCOUNT_ROLE_KEYS = [
  'farmer',
  'farmer_new',
  'recording_officer',
  'accountant',
  'it_admin',
  'ceo',
] as const;

function buildSampleAccountDetail(db: KlbaDatabase, user: StoredUser, roleKey: string): string {
  if (user.role === 'farmer') {
    const farmer = db.farmers.find((f) => f.userId === user.id);
    const farm = farmer ? db.farms.find((fm) => fm.farmerId === farmer.id) : undefined;
    return farm?.name || user.region || 'Registered Farm';
  }
  if (user.role === 'accountant') return `Finance & Billing · ${user.region}`;
  if (user.role === 'it_admin') return `System Administration · ${user.region}`;
  if (user.role === 'ceo') return `Chief Executive Officer · ${user.region}`;
  if (roleKey === 'recording_officer') {
    return `Recording Officer & Inspector · ${user.region}`;
  }
  const specs = user.specializations ?? [];
  const label = specs.length > 0 ? specs.map((s) => s.replace(/_/g, ' ')).join(' & ') : 'Registry Staff';
  return `${label} · ${user.region}`;
}

function getSampleRoleLabel(user: StoredUser): string {
  if (user.role === 'farmer') return 'Farmer';
  if (user.role === 'accountant') return 'Accountant';
  if (user.role === 'it_admin') return 'IT Admin';
  if (user.role === 'ceo') return 'CEO';
  return 'Staff';
}

/**
 * Propagates updated user identity fields (name / phone) across active linked records
 * while leaving immutable historical audit logs intact.
 */
function syncUserProfileReferences(
  draft: KlbaDatabase,
  user: StoredUser,
  oldName: string
): void {
  const newName = user.name;
  const nameChanged = Boolean(oldName && oldName !== newName);

  // Sync linked farmer contact record
  const farmer = draft.farmers.find((f) => f.userId === user.id);
  if (farmer) {
    farmer.phone = user.phone;
    if (nameChanged && (farmer.type === 'individual' || farmer.fullName === oldName)) {
      farmer.fullName = newName;
    }
    if (nameChanged) {
      const farmIds = new Set(draft.farms.filter((fm) => fm.farmerId === farmer.id).map((fm) => fm.id));
      for (const animal of draft.animals) {
        if (!farmIds.has(animal.farmId)) continue;
        if (animal.breederName === oldName) animal.breederName = newName;
        if (animal.currentOwnerName === oldName) animal.currentOwnerName = newName;
      }
    }
  }

  if (!nameChanged) return;

  for (const fm of draft.farmers) {
    if (fm.verifiedBy === user.id) fm.verifiedByName = newName;
  }
  for (const farm of draft.farms) {
    if (farm.verifiedBy === user.id) farm.verifiedByName = newName;
    if (farm.infoRequestedBy === user.id) farm.infoRequestedByName = newName;
  }
  for (const animal of draft.animals) {
    if (animal.verifiedBy === user.id) animal.verifiedByName = newName;
  }
  for (const vr of draft.verificationRequests) {
    if (vr.infoRequestedBy === user.id) vr.infoRequestedByName = newName;
    if (vr.completedBy === user.id) vr.completedByName = newName;
  }
  for (const me of draft.milkEntries) {
    if (me.verifiedBy === user.id) me.verifiedByName = newName;
  }
  for (const cr of draft.changeReviews) {
    if (cr.madeBy === user.id) cr.madeByName = newName;
  }
}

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
  const animal = db.animals.find((a) => a.id === certificate.animalId);
  if (animal && typeof animal.certificateReleased === 'boolean') {
    return animal.certificateReleased;
  }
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
    location: session.location ?? null,
  };
}

async function attachSessionLocation(session: SessionPolicyRecord, req?: Request): Promise<void> {
  if (req) {
    const incomingIp = extractClientIp(req);
    if (
      incomingIp &&
      incomingIp !== 'unknown' &&
      incomingIp !== session.ipAddress &&
      (!isPrivateOrLoopbackIp(incomingIp) || isPrivateOrLoopbackIp(session.ipAddress) || session.ipAddress === 'unknown')
    ) {
      session.ipAddress = incomingIp;
      session.location = undefined;
    }
  }
  if (!session.location || session.location.ip !== session.ipAddress) {
    session.location = await resolveIpLocation(session.ipAddress).catch(() => ({
      ip: session.ipAddress,
      label: session.ipAddress === 'unknown' ? 'Unavailable' : `IP ${session.ipAddress}`,
      isLocal: isPrivateOrLoopbackIp(session.ipAddress),
      resolvedAt: new Date().toISOString(),
    }));
  }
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

app.get('/verify/:certNumber', (req, res) => {
  const certNumber = String(req.params.certNumber || '').trim();
  const rawV = req.query.v !== undefined ? String(req.query.v).trim() : '';
  const vQuery = /^\d+$/.test(rawV) ? `?v=${rawV}` : '';
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, `/#/verify-cert/${encodeURIComponent(certNumber)}${vQuery}`);
});

app.get('/api/public/verify-cert/:certNumber', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = readDb();
  const rawV = req.query.v !== undefined ? String(req.query.v).trim() : '';
  const requestedVersion = /^\d+$/.test(rawV) ? Number(rawV) : null;
  const result = resolvePublicCertificateVerification(
    db,
    String(req.params.certNumber),
    requestedVersion !== null && Number.isFinite(requestedVersion) ? requestedVersion : null
  );
  if (!result) {
    res.status(404).json({ valid: false, error: 'Certificate number not found in KLBA registry.' });
    return;
  }
  res.json(result);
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
  await attachSessionLocation(session, req);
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
  await attachSessionLocation(session, req);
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
  await attachSessionLocation(session, req);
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

  let previewResetCode: string | undefined;
  let staffBlocked = false;
  await withDbLock((draft) => {
    const user = draft.users.find((u) => u.email.toLowerCase() === email);
    if (!user) return;
    if (user.role !== 'farmer') {
      staffBlocked = true;
      return;
    }

    // Invalidate any previous unused reset codes for this farmer
    for (const r of draft.passwordResetTokens) {
      if (r.userId === user.id && !r.used) r.used = true;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    draft.passwordResetTokens.unshift({
      id: makeId('rst'),
      userId: user.id,
      tokenHash: codeHash,
      codeHash,
      channel: 'code',
      expiresAt,
      used: false,
      createdAt: nowIso,
    });
    draft.outboundMessages.unshift({
      id: makeId('msg'),
      channel: 'email',
      to: user.email,
      subject: 'Your KLBA password reset code',
      body: `Hello ${user.name},\n\nYour 6-digit password reset code is: ${code}\n\nThis code expires in 15 minutes. If you did not request a password reset, you can ignore this email.\n\nKenya Livestock Breeders Association`,
      status: 'sent',
      createdAt: nowIso,
      sentAt: nowIso,
    });
    appendAudit(draft, user, 'PASSWORD_RESET_REQUESTED', 'users', user.id, null, {
      email: user.email,
      channel: 'email_code',
      expiresAt,
    });
    if (ALLOW_DEMO_LOGIN) {
      previewResetCode = code;
    }
  });

  if (staffBlocked) {
    res.status(403).json({
      error:
        'Staff and employee passwords can only be reset by the IT Admin. Please contact your IT Admin to receive a new password.',
      staffOnlyReset: true,
    });
    return;
  }

  res.json({
    ok: true,
    channel: 'code',
    message:
      'If a farmer account matches that email address, a 6-digit password reset code has been sent to your email.',
    previewResetCode,
  });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const rawCode = String(req.body?.code || '').trim();
  const rawToken = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!rawCode && !rawToken) {
    res.status(400).json({ error: 'Enter the 6-digit reset code sent to your email.' });
    return;
  }
  if (rawCode && (!email || !/^\d{6}$/.test(rawCode))) {
    res.status(400).json({ error: 'Enter your email address and the 6-digit reset code.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  try {
    const out = await withDbLock((draft) => {
      let record;
      let user: StoredUser | undefined;

      if (rawCode) {
        user = draft.users.find((u) => u.email.toLowerCase() === email);
        if (!user) {
          throw new Error('This reset code is invalid or has expired.');
        }
        if (user.role !== 'farmer') {
          const err = new Error(
            'Staff and employee passwords can only be reset by the IT Admin.'
          ) as Error & { status?: number };
          err.status = 403;
          throw err;
        }
        const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
        record = draft.passwordResetTokens.find(
          (r) =>
            !r.used &&
            r.userId === user!.id &&
            safeEqualCode(r.codeHash ?? r.tokenHash, codeHash)
        );
      } else {
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        record = draft.passwordResetTokens.find(
          (r) => !r.used && safeEqualCode(r.tokenHash, tokenHash)
        );
        if (record) {
          user = draft.users.find((u) => u.id === record!.userId);
        }
      }

      if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
        throw new Error('This password reset code is invalid or has expired.');
      }
      if (!user) throw new Error('Account not found.');

      record.used = true;
      user.passwordHash = hashPassword(newPassword);
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      revokeAllUserSessions(user.id);
      appendAudit(draft, user, 'PASSWORD_RESET_COMPLETED', 'users', user.id, null, {
        resetAt: new Date().toISOString(),
        channel: rawCode ? 'email_code' : 'token',
        sessionsRevoked: true,
      });
      return { email: user.email };
    });
    res.json({
      ok: true,
      email: out.email,
      message: 'Password updated. You can now sign in with your new password.',
    });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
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

app.get('/api/public/sample-accounts', (_req, res) => {
  if (!ALLOW_DEMO_LOGIN) {
    res.json({ accounts: [] });
    return;
  }
  const db = readDb();
  const accounts = SAMPLE_ACCOUNT_ROLE_KEYS.map((roleKey) => {
    const userId = DEMO_ROLE_USER_MAP[roleKey];
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.blocked || user.active === false) return null;
    return {
      roleKey,
      name: user.name,
      roleLabel: getSampleRoleLabel(user),
      identifier: user.email,
      detail: buildSampleAccountDetail(db, user, roleKey),
      needs2FA: Boolean(user.twoFactorEnabled || requiresTwoFactor(user.role)),
    };
  }).filter(Boolean);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ accounts });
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

      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        title: isBusiness
          ? `New business account: ${farmer.fullName}`
          : `New farmer registered: ${farmer.fullName}`,
        message: `${farmer.fullName} (${resolvedAccountType}) · ${farmer.county} County`,
        entityType: 'farmer',
        entityId: farmerId,
        readBy: [],
        createdAt: nowIso,
      });

      if (farmId) {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'recording_officer',
          title: `New farm submitted: ${String(farmName).trim()}`,
          message: `${String(farmName).trim()} (${farmer.county} County) · Owner: ${farmer.fullName}`,
          entityType: 'farm',
          entityId: farmId,
          readBy: [],
          createdAt: nowIso,
        });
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
    await attachSessionLocation(session, req);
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

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  if (req.sessionRecord) {
    await attachSessionLocation(req.sessionRecord, req);
  }
  res.json({
    user: sanitizeUser(req.currentUser!),
    session: req.sessionRecord ? serializeSessionMeta(req.sessionRecord) : undefined,
  });
});

// -----------------------------------------------------------------------------
// MY PROFILE & TWO-STEP VERIFICATION MANAGEMENT
// -----------------------------------------------------------------------------

app.get('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const matchingSessions = Array.from(sessions.entries())
    .filter(([, s]) => s.userId === user.id && !isSessionExpired(s).expired);

  await Promise.all(
    matchingSessions.map(([tok, s]) =>
      attachSessionLocation(s, tok === req.sessionToken ? req : undefined)
    )
  );

  const activeSessions = matchingSessions.map(([tok, s]) => ({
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
      const oldName = target.name;
      target.name = String(name).trim();
      target.phone = String(phone).trim();
      target.region = String(region).trim();
      syncUserProfileReferences(draft, target, oldName);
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
  if (typeof currentPassword !== 'string' || !currentPassword) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  try {
    await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === current.id);
      if (!target) throw new Error('User not found.');
      if (!verifyPassword(currentPassword, target.passwordHash)) {
        const err = new Error('Current password is incorrect.') as Error & { status?: number };
        err.status = 400;
        throw err;
      }
      target.passwordHash = hashPassword(newPassword);
      target.failedLoginAttempts = 0;
      target.lockedUntil = null;
      revokeAllUserSessions(target.id, req.sessionToken);
      appendAudit(draft, target, 'PASSWORD_CHANGED', 'users', target.id, null, {
        otherSessionsRevoked: true,
      });
    });
    res.json({ ok: true, message: 'Password updated and other sessions signed out.' });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not change password.' });
  }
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

app.get(
  '/api/farmers',
  requireAuth,
  requireRoles('staff', 'ceo', 'it_admin', 'accountant'),
  (_req, res) => {
    const db = readDb();
    res.json({ farmers: db.farmers });
  }
);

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
  res.json({
    farms,
    registrationFeeKes: user.role === 'staff' ? null : registrationFeeKes,
  });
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

      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        title: `New farm submitted: ${farm.name}`,
        message: `${farm.name} (${farm.county}, ${farm.subCounty}) · Submitted by ${farmer.fullName}`,
        entityType: 'farm',
        entityId: farmId,
        readBy: [],
        createdAt: nowIso,
      });
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'ceo',
        title: `New farm submitted: ${farm.name}`,
        message: `${farm.name} (${farm.county}, ${farm.subCounty}) · Submitted by ${farmer.fullName}`,
        entityType: 'farm',
        entityId: farmId,
        readBy: [],
        createdAt: nowIso,
      });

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
  const animals = db.animals
    .filter((a) => a.farmId === farm.id)
    .map((a) => sanitizeAnimalForUser(a, user));
  const farmer = db.farmers.find((fm) => fm.id === farm.farmerId) ?? null;
  const registrationInvoice =
    user.role === 'staff'
      ? null
      : db.invoices.find((i) => i.farmId === farm.id && i.purpose === 'farm_registration') ?? null;
  const receipts =
    user.role === 'staff' ? [] : db.receipts.filter((r) => r.farmId === farm.id);
  const registrationFeeKes =
    user.role === 'staff'
      ? null
      : db.feeSchedule.find((f) => f.category === 'farm_registration')?.amountKes ??
        db.settings.farmRegistrationFeeKes;
  const historyTargets: Array<{
    entityType: 'animal' | 'farm' | 'farmer';
    entityId: string;
    actions: string[];
    labels: Record<string, string>;
  }> = [
    {
      entityType: 'farm',
      entityId: farm.id,
      actions: ['FARM_UPDATED', 'FARM_VERIFIED', 'FARM_INFO_REQUESTED', 'FARM_RESUBMITTED', 'FARM_BLOCKED', 'FARM_UNBLOCKED'],
      labels: FARM_FIELD_LABELS,
    },
  ];
  if (farmer) {
    historyTargets.push({
      entityType: 'farmer',
      entityId: farmer.id,
      actions: ['FARMER_UPDATED'],
      labels: FARMER_FIELD_LABELS,
    });
  }
  const modificationHistory = buildModificationHistory(db.auditLog, historyTargets);
  res.json({
    farm,
    farmer,
    animals,
    registrationInvoice,
    receipts,
    registrationFeeKes,
    canAddAnimal: canAddAnimalToFarm(farm.status, farm.verified),
    modificationHistory,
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
    const result = await withDbLock((draft) => {
      const f = draft.farms.find((item) => item.id === farmId);
      if (!f) throw new Error('Farm not found.');
      const linkedFarmer = draft.farmers.find((fm) => fm.id === f.farmerId);
      const prevFarmAddress = formatFarmerAddress(linkedFarmer, f);
      const oldValue: Record<string, unknown> = {
        name: f.name,
        county: f.county,
        subCounty: f.subCounty,
        ward: f.ward ?? '',
        physicalLocation: f.physicalLocation ?? '',
        locationCoords: f.locationCoords ?? null,
        sizeAcres: f.sizeAcres ?? null,
        speciesKept: Array.isArray(f.speciesKept) ? [...f.speciesKept] : [],
        productionType: f.productionType ?? '',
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
      const newValue: Record<string, unknown> = {
        name: f.name,
        county: f.county,
        subCounty: f.subCounty,
        ward: f.ward ?? '',
        physicalLocation: f.physicalLocation ?? '',
        locationCoords: f.locationCoords ?? null,
        sizeAcres: f.sizeAcres ?? null,
        speciesKept: Array.isArray(f.speciesKept) ? [...f.speciesKept] : [],
        productionType: f.productionType ?? '',
      };
      const changes = computeFieldDiffs(oldValue, newValue, FARM_FIELD_LABELS);
      const editReason = typeof req.body?.editReason === 'string' ? req.body.editReason.trim() : '';
      let syncedCerts: Certificate[] = [];
      if (changes.length > 0 || editReason) {
        const nowIso = new Date().toISOString();
        applyModificationMeta(f, user, editReason || undefined, nowIso);
        syncedCerts = syncActiveCertificatesForFarm(
          draft,
          f.id,
          user,
          editReason || `Auto-synced from updated farm record (${f.name})`,
          { prevFarmAddress }
        );
        appendAudit(draft, user, 'FARM_UPDATED', 'farms', f.id, oldValue, {
          ...newValue,
          changes,
          ...(editReason ? { editReason } : {}),
        });
      }
      return { farm: f, syncedCerts };
    });
    if (result.syncedCerts.length > 0) {
      const freshDb = readDb();
      const baseUrl = resolveAppBaseUrl(req);
      for (const c of result.syncedCerts) {
        await buildAndSaveCertPdf(freshDb, c, baseUrl).catch(() => undefined);
      }
    }
    res.json({ farm: result.farm });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Farm update failed.' });
  }
});

app.put(
  '/api/farmers/:id',
  requireAuth,
  requireRoles('staff', 'ceo', 'it_admin'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const farmerId = String(req.params.id);
    try {
      const result = await withDbLock((draft) => {
        const fm = draft.farmers.find((item) => item.id === farmerId);
        if (!fm) {
          const err = new Error('Farmer owner record not found.');
          (err as Error & { status?: number }).status = 404;
          throw err;
        }
        const prevFarmAddresses: Record<string, string> = {};
        for (const ownedFarm of draft.farms) {
          if (ownedFarm.farmerId === fm.id) {
            prevFarmAddresses[ownedFarm.id] = formatFarmerAddress(fm, ownedFarm);
          }
        }
        const oldValue: Record<string, unknown> = {
          fullName: fm.fullName,
          accountType: fm.accountType ?? (fm.type === 'business' ? fm.businessType ?? 'company' : 'individual'),
          nationalIdOrReg: fm.nationalIdOrReg,
          phone: fm.phone,
          email: fm.email,
          county: fm.county,
          postalAddress: fm.postalAddress ?? null,
        };
        const oldName = fm.fullName;

        if (typeof req.body?.fullName === 'string' && req.body.fullName.trim()) {
          fm.fullName = req.body.fullName.trim();
        }
        if (
          req.body?.accountType === 'individual' ||
          req.body?.accountType === 'company' ||
          req.body?.accountType === 'cooperative' ||
          req.body?.accountType === 'dealer'
        ) {
          fm.accountType = req.body.accountType;
          const isBiz = req.body.accountType !== 'individual';
          fm.type = isBiz ? 'business' : 'individual';
          fm.businessType = isBiz ? req.body.accountType : undefined;
        }
        if (typeof req.body?.nationalIdOrReg === 'string' && req.body.nationalIdOrReg.trim()) {
          fm.nationalIdOrReg = req.body.nationalIdOrReg.trim();
        }
        if (typeof req.body?.phone === 'string' && req.body.phone.trim()) {
          fm.phone = normalizePhone(req.body.phone.trim());
        }
        if (typeof req.body?.email === 'string' && req.body.email.trim()) {
          const nextEmail = req.body.email.trim().toLowerCase();
          if (!nextEmail.includes('@')) {
            const err = new Error('Enter a valid email address.');
            (err as Error & { status?: number }).status = 400;
            throw err;
          }
          const linkedUser = draft.users.find((u) => u.id === fm.userId);
          const dupUser = draft.users.find(
            (u) => u.id !== fm.userId && u.email.toLowerCase() === nextEmail
          );
          if (dupUser) {
            const err = new Error('Another account already uses that email address.');
            (err as Error & { status?: number }).status = 409;
            throw err;
          }
          fm.email = nextEmail;
          if (linkedUser) linkedUser.email = nextEmail;
        }
        if (typeof req.body?.county === 'string' && req.body.county.trim()) {
          fm.county = req.body.county.trim();
        }
        if (req.body?.postalAddress && typeof req.body.postalAddress === 'object') {
          const poBox = String(req.body.postalAddress.poBox ?? fm.postalAddress?.poBox ?? '').trim();
          const town = String(req.body.postalAddress.town ?? fm.postalAddress?.town ?? '').trim();
          const postalCode = String(
            req.body.postalAddress.postalCode ?? fm.postalAddress?.postalCode ?? ''
          ).trim();
          fm.postalAddress = { poBox, town, postalCode };
        }

        // Sync linked user identity fields so sign-in/contact records remain consistent
        const linkedUser = draft.users.find((u) => u.id === fm.userId);
        if (linkedUser) {
          linkedUser.phone = fm.phone;
          if (fm.fullName && (fm.type === 'individual' || linkedUser.name === oldName)) {
            linkedUser.name = fm.fullName;
          }
          if (fm.county) {
            linkedUser.region = resolveRegionForCounty(fm.county);
          }
          if (oldName !== fm.fullName) {
            syncUserProfileReferences(draft, linkedUser, oldName);
          }
        }

        const newValue: Record<string, unknown> = {
          fullName: fm.fullName,
          accountType: fm.accountType ?? (fm.type === 'business' ? fm.businessType ?? 'company' : 'individual'),
          nationalIdOrReg: fm.nationalIdOrReg,
          phone: fm.phone,
          email: fm.email,
          county: fm.county,
          postalAddress: fm.postalAddress ?? null,
        };
        const changes = computeFieldDiffs(oldValue, newValue, FARMER_FIELD_LABELS);
        const editReason = typeof req.body?.editReason === 'string' ? req.body.editReason.trim() : '';
        let syncedCerts: Certificate[] = [];
        if (changes.length > 0 || editReason) {
          const nowIso = new Date().toISOString();
          applyModificationMeta(fm, user, editReason || undefined, nowIso);
          syncedCerts = syncActiveCertificatesForFarmer(
            draft,
            fm.id,
            user,
            editReason || `Auto-synced from updated owner record (${fm.fullName})`,
            { fullName: oldName, farmAddresses: prevFarmAddresses }
          );
          appendAudit(draft, user, 'FARMER_UPDATED', 'farmers', fm.id, oldValue, {
            ...newValue,
            changes,
            ...(editReason ? { editReason } : {}),
          });
        }
        return { farmer: fm, syncedCerts };
      });
      if (result.syncedCerts.length > 0) {
        const freshDb = readDb();
        const baseUrl = resolveAppBaseUrl(req);
        for (const c of result.syncedCerts) {
          await buildAndSaveCertPdf(freshDb, c, baseUrl).catch(() => undefined);
        }
      }
      res.json({ farmer: result.farmer });
    } catch (err) {
      const status = (err as Error & { status?: number }).status ?? 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Owner update failed.' });
    }
  }
);

app.get('/api/animals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    res.json({ animals: db.animals.filter((a) => owned.includes(a.farmId)) });
    return;
  }
  res.json({ animals: db.animals.map((a) => sanitizeAnimalForUser(a, user)) });
});

app.get('/api/animals/search-parents', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const sexFilter = req.query.sex === 'female' || req.query.sex === 'male' ? req.query.sex : '';
  const breedIdFilter = String(req.query.breedId || '').trim();
  const excludeId = String(req.query.excludeId || '').trim();

  // Privacy guard: never return a full animal list without a meaningful search query
  if (q.length < 2) {
    res.json({ parents: [], requiresQuery: true });
    return;
  }

  const breedMap = new Map(db.breeds.map((b) => [b.id, b]));

  const matches = db.animals
    .filter((a) => {
      if (a.status !== 'verified' || !a.kNumber) return false;
      if (excludeId && a.id === excludeId) return false;
      if (sexFilter && a.sex !== sexFilter) return false;
      if (breedIdFilter && a.breedId !== breedIdFilter) return false;
      return (
        a.kNumber.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.earTag.toLowerCase().includes(q) ||
        (a.regNumber || '').toLowerCase().includes(q)
      );
    })
    .slice(0, 10)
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

  res.json({ parents: matches, requiresQuery: false });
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
  const rawActiveRegCert =
    db.certificates.find(
      (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
    ) ?? null;
  const certificateLockedForFarmer = Boolean(
    user.role === 'farmer' &&
      animal.status === 'verified' &&
      rawActiveRegCert &&
      !isFarmerCertificateReleased(db, rawActiveRegCert)
  );
  const liveBaseUrl = resolveAppBaseUrl(req);
  const enrichCert = (cert: Certificate) =>
    enrichCertificateWithLiveAnimalData(db, cert, liveBaseUrl);
  const activeCertificate =
    user.role === 'farmer' && rawActiveRegCert && !isFarmerCertificateReleased(db, rawActiveRegCert)
      ? null
      : rawActiveRegCert
        ? enrichCert(rawActiveRegCert)
        : null;
  const allAnimalCerts = db.certificates.filter((c) => c.animalId === animal.id);
  const certificates = (
    user.role === 'farmer'
      ? allAnimalCerts.filter((c) => c.status === 'active' && isFarmerCertificateReleased(db, c))
      : allAnimalCerts
  ).map(enrichCert);
  const certIds = new Set(allAnimalCerts.map((c) => c.id));
  const certificateLogs =
    user.role === 'farmer'
      ? []
      : db.certificateLogs.filter((l) => certIds.has(l.certificateId));
  const animalLactations = db.lactations
    .filter((l) => l.animalId === animal.id)
    .sort((a, b) => b.lactationNumber - a.lactationNumber);
  const animalMilkEntries = db.milkEntries
    .filter((m) => m.animalId === animal.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const milkEligibility = checkAnimalMilkEligibility(db, animal);
  const perf = buildPedigreeAndPerformance(db, animal.id);
  const resolveAnimalAuditValue = (field: string, raw: unknown): string => {
    if (field === 'breedId' && typeof raw === 'string' && raw) {
      const b = db.breeds.find((item) => item.id === raw);
      return b ? `${b.name} (${b.code})` : raw;
    }
    if ((field === 'damId' || field === 'sireId') && typeof raw === 'string' && raw) {
      const p = db.animals.find((item) => item.id === raw);
      return p ? `${p.name}${p.kNumber ? ` (${p.kNumber})` : ` (${p.earTag})`}` : raw;
    }
    return formatFieldValueForDiff(raw);
  };
  const modificationHistory = buildModificationHistory(
    db.auditLog,
    [
      {
        entityType: 'animal',
        entityId: animal.id,
        actions: ['ANIMAL_UPDATED', 'ANIMAL_CLASS_UPGRADED'],
        labels: ANIMAL_FIELD_LABELS,
      },
    ],
    resolveAnimalAuditValue
  );
  res.json({
    animal: sanitizeAnimalForUser(animal, user),
    breed,
    farm,
    dam: summarizeParent(animal.damId),
    sire: summarizeParent(animal.sireId),
    classHistory,
    activeCertificate,
    certificateLockedForFarmer,
    certificates,
    certificateLogs,
    lactations: animalLactations,
    milkEntries: animalMilkEntries,
    isDairy: isDairyBreed(breed),
    milkEligible: milkEligibility.eligible,
    milkIneligibleReasons: milkEligibility.reasons,
    pedigree: perf?.pedigree ?? null,
    offspring: perf?.offspring ?? [],
    performanceSeries: perf?.performanceSeries ?? [],
    modificationHistory,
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
      const isStaffEditor = canStaffEditVerifiedRecords(user.role);
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!canAccessFarmRecord(user.role, owned, a.farmId)) {
          const err = new Error('Access denied. You can only edit animals on your own farm.');
          (err as Error & { status?: number }).status = 403;
          throw err;
        }
        const editCheck = canFarmerEditAnimalField(a, req.body as Record<string, unknown>);
        if (!editCheck.ok) {
          const err = new Error(editCheck.error || 'This animal field cannot be edited by farmers.');
          (err as Error & { status?: number }).status = 403;
          throw err;
        }
      }
      if (
        (req.body?.kNumber !== undefined && req.body.kNumber !== a.kNumber) ||
        (req.body?.regNumber !== undefined && req.body.regNumber !== a.regNumber)
      ) {
        const err = new Error(
          'K numbers and herd book numbers are system-assigned and cannot be edited. Submit a Correction request instead.'
        );
        (err as Error & { status?: number }).status = 403;
        throw err;
      }

      const oldValue: Record<string, unknown> = {
        name: a.name,
        earTag: a.earTag,
        breedId: a.breedId,
        sex: a.sex,
        birthDate: a.birthDate,
        birthWeightKg: a.birthWeightKg ?? null,
        colourMarkings: a.colourMarkings ?? '',
        notes: a.notes ?? '',
        damId: a.damId,
        sireId: a.sireId,
        animalClass: a.animalClass,
        breederName: a.breederName ?? '',
        breederAddress: a.breederAddress ?? '',
        currentOwnerName: a.currentOwnerName ?? '',
        currentOwnerAddress: a.currentOwnerAddress ?? '',
      };
      const prevClass = a.animalClass;
      const prevDamId = a.damId;
      const prevSireId = a.sireId;

      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        const nextName = req.body.name.trim();
        const dupName = findAnimalWithSameName(draft.animals, nextName, a.id);
        if (dupName) {
          const err = new Error(
            `An animal named "${nextName}" is already registered (${dupName.kNumber || dupName.earTag}). Each animal must have a unique name.`
          );
          (err as Error & { status?: number }).status = 409;
          throw err;
        }
        a.name = nextName;
      }
      if (typeof req.body?.earTag === 'string' && req.body.earTag.trim()) {
        a.earTag = req.body.earTag.trim().toUpperCase();
      }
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

      // Drafts can be edited by owners/staff; verified/pending/rejected extended fields can be edited by staff/CEO/IT Admin
      const canEditExtendedFields = a.status === 'draft' || isStaffEditor;
      if (canEditExtendedFields) {
        if (req.body?.sex === 'female' || req.body?.sex === 'male') a.sex = req.body.sex;
        if (typeof req.body?.birthDate === 'string') {
          const nextDob = req.body.birthDate.trim();
          if (nextDob) {
            if (!isValidBirthDateStr(nextDob)) {
              const err = new Error('Birth date must be a valid YYYY-MM-DD date.');
              (err as Error & { status?: number }).status = 400;
              throw err;
            }
            if (nextDob > new Date().toISOString().slice(0, 10)) {
              const err = new Error('Birth date cannot be in the future.');
              (err as Error & { status?: number }).status = 400;
              throw err;
            }
          }
          a.birthDate = nextDob;
        }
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

        if (a.damId === a.id || a.sireId === a.id) {
          const err = new Error('An animal cannot be listed as its own parent.');
          (err as Error & { status?: number }).status = 400;
          throw err;
        }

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

        if (a.status === 'draft') {
          const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });
          a.animalClass = calc.animalClass;
          a.ruleVersionUsed = calc.ruleVersion;
          a.flaggedForStaff = calc.flaggedForStaff;
          a.flagReason = calc.flagReason;
          // Drafts never hold a K number or herd book number
          a.kNumber = null;
          a.regNumber = null;
        }
      }

      if (isStaffEditor) {
        const validClasses: AnimalClass[] = ['Pool', 'Foundation', 'Purebred', 'Pedigree'];
        if (
          typeof req.body?.animalClass === 'string' &&
          validClasses.includes(req.body.animalClass as AnimalClass)
        ) {
          a.animalClass = req.body.animalClass as AnimalClass;
        }
        if (typeof req.body?.breederName === 'string') a.breederName = req.body.breederName.trim();
        if (typeof req.body?.breederAddress === 'string') a.breederAddress = req.body.breederAddress.trim();
        if (typeof req.body?.currentOwnerName === 'string') a.currentOwnerName = req.body.currentOwnerName.trim();
        if (typeof req.body?.currentOwnerAddress === 'string') a.currentOwnerAddress = req.body.currentOwnerAddress.trim();
      }

      const newValue: Record<string, unknown> = {
        name: a.name,
        earTag: a.earTag,
        breedId: a.breedId,
        sex: a.sex,
        birthDate: a.birthDate,
        birthWeightKg: a.birthWeightKg ?? null,
        colourMarkings: a.colourMarkings ?? '',
        notes: a.notes ?? '',
        damId: a.damId,
        sireId: a.sireId,
        animalClass: a.animalClass,
        breederName: a.breederName ?? '',
        breederAddress: a.breederAddress ?? '',
        currentOwnerName: a.currentOwnerName ?? '',
        currentOwnerAddress: a.currentOwnerAddress ?? '',
      };

      const resolveAuditVal = (field: string, raw: unknown): string => {
        if (field === 'breedId' && typeof raw === 'string' && raw) {
          const b = draft.breeds.find((item) => item.id === raw);
          return b ? `${b.name} (${b.code})` : raw;
        }
        if ((field === 'damId' || field === 'sireId') && typeof raw === 'string' && raw) {
          const p = draft.animals.find((item) => item.id === raw);
          return p ? `${p.name}${p.kNumber ? ` (${p.kNumber})` : ` (${p.earTag})`}` : raw;
        }
        return formatFieldValueForDiff(raw);
      };

      const changes = computeFieldDiffs(oldValue, newValue, ANIMAL_FIELD_LABELS, resolveAuditVal);
      const editReason = typeof req.body?.editReason === 'string' ? req.body.editReason.trim() : '';

      let syncedCerts: Certificate[] = [];
      if (changes.length > 0 || editReason || prevDamId !== a.damId || prevSireId !== a.sireId) {
        const nowIso = new Date().toISOString();
        applyModificationMeta(a, user, editReason || undefined, nowIso);

        // Track class changes on verified animals in class history
        if (a.status !== 'draft' && prevClass !== a.animalClass) {
          draft.classHistory.unshift({
            id: makeId('ch'),
            animalId: a.id,
            previousClass: prevClass,
            newClass: a.animalClass,
            damId: a.damId,
            sireId: a.sireId,
            ruleVersion: a.ruleVersionUsed,
            reason: editReason || `Updated by ${user.name} (${user.role})`,
            changedBy: user.id,
            changedByName: user.name,
            changedAt: nowIso,
          });
        }

        // Automatically sync active registration & lactation certificates (plus direct offspring active certs)
        syncedCerts = syncActiveCertificatesFromAnimal(
          draft,
          a,
          user,
          editReason || `Auto-synced from updated animal record (${a.name})`
        );

        appendAudit(draft, user, 'ANIMAL_UPDATED', 'animals', a.id, oldValue, {
          ...newValue,
          changes,
          ...(editReason ? { editReason } : {}),
        });
      }
      return { animal: a, syncedCerts };
    });
    if (animal.syncedCerts.length > 0) {
      const freshDb = readDb();
      const baseUrl = resolveAppBaseUrl(req);
      for (const c of animal.syncedCerts) {
        await buildAndSaveCertPdf(freshDb, c, baseUrl).catch(() => undefined);
      }
    }
    res.json({ animal: animal.animal });
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 404;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Animal update failed.' });
  }
});

app.delete('/api/animals/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'farmer') {
    res.status(403).json({
      error: 'Farmers cannot delete registered animals. Use Request removal to send a request to staff.',
    });
    return;
  }
  res.status(403).json({
    error: 'Registered Stud Book records cannot be permanently deleted. Contact the CEO to archive or correct a record.',
  });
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
  const animals = (
    isFarmer
      ? db.animals.filter((a) => ownedFarmIds.includes(a.farmId))
      : db.animals
  ).map((a) => sanitizeAnimalForUser(a, user));

  const verifiedParentIndex = db.animals
    .filter((a) => {
      if (a.status !== 'verified' || !a.kNumber) return false;
      // Privacy guard: farmers only receive their own farm's verified animals in bootstrap;
      // other registered parents must be discovered via targeted search-parents queries.
      if (isFarmer) return ownedFarmIds.includes(a.farmId);
      return true;
    })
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

  const canViewAllAccounts =
    user.role === 'accountant' || user.role === 'ceo' || user.role === 'it_admin';

  const invoices = isFarmer
    ? db.invoices.filter((i) => ownedFarmIds.includes(i.farmId))
    : canViewAllAccounts
    ? db.invoices
    : [];

  const payments = isFarmer
    ? db.payments.filter((p) => ownedFarmIds.includes(p.farmId))
    : canViewAllAccounts
    ? db.payments
    : [];

  const receipts = isFarmer
    ? db.receipts.filter((r) => ownedFarmIds.includes(r.farmId))
    : canViewAllAccounts
    ? db.receipts
    : [];

  const creditNotes = isFarmer
    ? db.creditNotes.filter((cn) => ownedFarmIds.includes(cn.farmId))
    : canViewAllAccounts
    ? db.creditNotes
    : [];

  const notifications = db.notifications
    .filter((n) => canUserSeeNotification(n, user))
    .map((n) => sanitizeNotificationForUser(n, user));
  const hasDairyAnimals = isFarmer ? farmHasDairyAnimals(db, ownedFarmIds) : true;

  res.json({
    user: sanitizeUser(user),
    hasDairyAnimals,
    breeds: db.breeds,
    classRules: db.classRules,
    learnPages: db.learnPages,
    feeSchedule: canViewAllAccounts ? db.feeSchedule : [],
    settings: db.settings,
    farms,
    farmers,
    animals,
    verifiedParentIndex,
    verifications,
    lactations,
    milkEntries,
    labTestDays: db.labTestDays ?? [],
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
    users: isPrivileged ? filterUsersForViewer(db.users, user.role) : [],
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

      // Notify ALL recording_officer staff in the farm's region ("Paid" only, no amounts)
      // and notify IT Admin, CEO, and Accountant with the exact figure paid
      const officers = findRegionalRecordingOfficers(draft.users, farm.county);
      const regionName = resolveRegionForCounty(farm.county);
      const amountText = `KES ${inv.totalKes.toLocaleString()}`;
      const methodLabel = method.toUpperCase();
      emitPaymentNotifications(draft, {
        entityType: 'farm',
        entityId: farmId,
        amountKes: inv.totalKes,
        method,
        reference,
        createdAt: nowIso,
        staffSpecialization: 'recording_officer',
        staffTitle: 'Paid — farm registration ready for verification',
        staffMessage: `${farm.name} (${farm.county}, ${regionName}) — Paid (${reference}). Please continue with farm verification.`,
        exactTitle: `Farm registration paid — ${amountText}`,
        exactMessage: `${farm.name} (${farm.county}, ${regionName}) — ${amountText} paid via ${methodLabel} (${reference}).`,
      });
      for (const officer of officers) {
        draft.outboundMessages.unshift({
          id: makeId('msg'),
          channel: 'email',
          to: officer.email,
          subject: `Verification Needed: ${farm.name} (${farm.county})`,
          body: `${farm.name} (${farm.county}) status is Paid. Please review and continue processing in Farm Verifications.`,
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
  if (user.role === 'staff') {
    res.status(403).json({ error: 'Accounts and receipts are not accessible to staff.' });
    return;
  }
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
  if (user.role === 'staff') {
    res.status(403).json({ error: 'Payment slips are restricted to Accounts, CEO, and IT Admin.' });
    return;
  }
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
  const user = req.currentUser!;
  const db = readDb();
  const statusFilter = String(req.query.status || '').trim();
  const items = db.farms
    .filter((f) => (statusFilter ? (f.status || (f.verified ? 'verified' : 'draft')) === statusFilter : true))
    .map((f) => {
      const farmer = db.farmers.find((fm) => fm.id === f.farmerId) ?? null;
      const receipt = db.receipts.find((r) => r.farmId === f.id) ?? null;
      const invoice = db.invoices.find((i) => i.farmId === f.id && i.purpose === 'farm_registration') ?? null;
      return sanitizeFarmVerificationItemForUser({ farm: f, farmer, receipt, invoice }, user);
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

      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        title: 'Farm resubmitted for verification',
        message: `${f.name} (${f.county}) updated details and is ready for review.`,
        entityType: 'farm',
        entityId: f.id,
        readBy: [],
        createdAt: nowIso,
      });
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'ceo',
        title: 'Farm resubmitted for verification',
        message: `${f.name} (${f.county}) updated details and is ready for review.`,
        entityType: 'farm',
        entityId: f.id,
        readBy: [],
        createdAt: nowIso,
      });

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
    registrationBatchId,
  } = req.body ?? {};

  const isDraft = saveAs === 'draft';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEarTag = typeof earTag === 'string' ? earTag.trim() : '';
  const cleanBirthDate = typeof birthDate === 'string' ? birthDate.trim() : '';

  if (!cleanName || !cleanEarTag || !breedId || !sex) {
    res.status(400).json({ error: 'Name, ear tag, breed, and sex are required.' });
    return;
  }
  if (sex !== 'female' && sex !== 'male') {
    res.status(400).json({ error: 'Sex must be female or male.' });
    return;
  }
  if (cleanBirthDate) {
    if (!isValidBirthDateStr(cleanBirthDate)) {
      res.status(400).json({ error: 'Birth date must be a valid YYYY-MM-DD date.' });
      return;
    }
    if (cleanBirthDate > new Date().toISOString().slice(0, 10)) {
      res.status(400).json({ error: 'Birth date cannot be in the future.' });
      return;
    }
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

      const dupName = findAnimalWithSameName(draft.animals, cleanName);
      if (dupName) {
        const err = new Error(
          `An animal named "${cleanName}" is already registered (${dupName.kNumber || dupName.earTag}). Each animal must have a unique name.`
        );
        (err as Error & { status?: number }).status = 409;
        throw err;
      }

      const dam = damId ? draft.animals.find((a) => a.id === damId && a.status === 'verified' && a.kNumber) ?? null : null;
      const sire = sireId ? draft.animals.find((a) => a.id === sireId && a.status === 'verified' && a.kNumber) ?? null : null;

      if (damId && !dam) throw new Error('Selected dam is not a registered verified animal.');
      if (sireId && !sire) throw new Error('Selected sire is not a registered verified animal.');
      if (dam && dam.sex !== 'female') throw new Error('Selected dam must be female.');
      if (sire && sire.sex !== 'male') throw new Error('Selected sire must be male.');

      const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });

      // Automatic route determination (server-authoritative; farmer cannot choose)
      const route = determineVerificationRoute(farm.id, draft.animals);
      const regionalInspector =
        route === 'inspector' ? findRegionalInspectors(draft.users, farm.county)[0] : undefined;
      const defaultAssignedId =
        route === 'inspector'
          ? regionalInspector?.id ?? 'u-staff-insp'
          : 'u-staff-rec';
      const defaultAssignedName =
        draft.users.find((u) => u.id === defaultAssignedId)?.name;

      const nowIso = new Date().toISOString();
      const animalId = makeId('a');
      let tempRef = '';
      let autoKNumber: string | null = null;
      let autoRegNumber: string | null = null;

      if (!isDraft) {
        draft.numberCounters.appRefSeq = (draft.numberCounters.appRefSeq ?? 122) + 1;
        tempRef = formatAppRef(draft.numberCounters.appRefSeq);
      }

      let resolvedBatchId: string;
      if (typeof registrationBatchId === 'string' && registrationBatchId.trim()) {
        const candidateBatch = registrationBatchId.trim();
        const existingSameFarmBatch = draft.animals.some(
          (a) => a.farmId === farm.id && a.registrationBatchId === candidateBatch
        );
        resolvedBatchId = existingSameFarmBatch ? candidateBatch : nextRegistrationBatchId(draft, nowIso);
      } else {
        resolvedBatchId = nextRegistrationBatchId(draft, nowIso);
      }

      const animal = {
        id: animalId,
        tempRef,
        kNumber: autoKNumber as string | null,
        regNumber: autoRegNumber as string | null,
        farmId: farm.id,
        name: cleanName,
        earTag: cleanEarTag.toUpperCase(),
        breedId: breed.id,
        sex: sex as 'female' | 'male',
        birthDate: cleanBirthDate,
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
        registrationBatchId: resolvedBatchId,
        createdAt: nowIso,
      };

      // Automatically issue K No. & Reg No. using KLBA's automated sequence on submission
      if (!isDraft) {
        const issued = issueVerificationNumbers(draft, animal, breed);
        animal.kNumber = issued.kNumber;
        animal.regNumber = issued.regNumber;
      }

      draft.animals.unshift(animal);

      let vr = null;
      if (!isDraft) {
        vr = {
          id: makeId('vr'),
          animalId,
          farmId: farm.id,
          route,
          status: 'pending' as const,
          assignedStaffId: defaultAssignedId,
          assignedStaffName: defaultAssignedName,
          visitDate: route === 'inspector' ? nowIso.slice(0, 10) : undefined,
          requestedBy: user.id,
          requestedAt: nowIso,
          photos: [],
          structuredPhotos: [],
          notes:
            calc.flaggedForStaff && calc.flagReason
              ? calc.flagReason
              : route === 'inspector'
              ? 'New farm (no verified animals yet). Field inspection with GPS and photos required.'
              : 'Continuing farm. Office desk check against lineage records.',
        };
        draft.verificationRequests.unshift(vr);

        // Always notify staff & CEO on every new animal submission
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'recording_officer',
          title: calc.flaggedForStaff
            ? `Rule check needed: ${animal.name} (${tempRef})`
            : `New ${breed.name} submission (${tempRef})`,
          message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name} · Route: ${route === 'inspector' ? 'Inspector' : 'Office'}`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'ceo',
          title: calc.flaggedForStaff
            ? `Rule check needed: ${animal.name} (${tempRef})`
            : `New ${breed.name} submission (${tempRef})`,
          message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name} · Route: ${route === 'inspector' ? 'Inspector' : 'Office'}`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });

        // Also notify field visit queue if routed to inspection
        if (route === 'inspector') {
          draft.notifications.unshift({
            id: makeId('n'),
            recipientRole: 'staff',
            recipientSpecialization: 'inspector',
            title: `Field visit assigned: ${farm.name}`,
            message: `${animal.name} (${animal.earTag}) · ${farm.county} County (${tempRef})`,
            entityType: 'verification',
            entityId: vr.id,
            readBy: [],
            createdAt: nowIso,
          });
        }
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
    const status = (err as { status?: number })?.status || 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to register animal.' });
  }
});

// Batch animal registration: registers 1+ animals at the same time under one shared registrationBatchId
app.post('/api/animals/batch', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { farmId, animals: items, saveAs } = req.body ?? {};
  const isDraft = saveAs === 'draft';

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Include at least one animal in the batch.' });
    return;
  }
  if (items.length > 50) {
    res.status(400).json({ error: 'Maximum 50 animals per registration batch.' });
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < items.length; i++) {
    const it = items[i] ?? {};
    if (!it.name?.trim() || !it.earTag?.trim() || !it.breedId || !it.sex) {
      res.status(400).json({
        error: `Animal #${i + 1}: name, ear tag, breed, and sex are required.`,
      });
      return;
    }
    if (it.sex !== 'female' && it.sex !== 'male') {
      res.status(400).json({ error: `Animal #${i + 1}: sex must be female or male.` });
      return;
    }
    const cleanDob = typeof it.birthDate === 'string' ? it.birthDate.trim() : '';
    if (cleanDob) {
      if (!isValidBirthDateStr(cleanDob)) {
        res.status(400).json({ error: `Animal #${i + 1}: birth date must be a valid YYYY-MM-DD date.` });
        return;
      }
      if (cleanDob > todayStr) {
        res.status(400).json({ error: `Animal #${i + 1}: birth date cannot be in the future.` });
        return;
      }
    }
    if (it.birthWeightKg !== undefined && it.birthWeightKg !== null && it.birthWeightKg !== '') {
      const w = Number(it.birthWeightKg);
      if (!Number.isFinite(w) || w <= 0 || w > 120) {
        res.status(400).json({ error: `Animal #${i + 1}: birth weight must be between 0.1 and 120 kg.` });
        return;
      }
    }
  }

  try {
    const result = await withDbLock((draft) => {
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

      const nowIso = new Date().toISOString();
      const batchId = nextRegistrationBatchId(draft, nowIso);
      const route = determineVerificationRoute(farm.id, draft.animals);
      const regionalInspector =
        route === 'inspector' ? findRegionalInspectors(draft.users, farm.county)[0] : undefined;
      const defaultAssignedId =
        route === 'inspector'
          ? regionalInspector?.id ?? 'u-staff-insp'
          : 'u-staff-rec';
      const defaultAssignedName = draft.users.find((u) => u.id === defaultAssignedId)?.name;

      const createdAnimals = [];
      const createdVrs = [];
      const seenTags = new Set<string>();
      const seenNames = new Set<string>();

      for (const it of items) {
        const cleanItemName = String(it.name).trim();
        const normName = normalizeAnimalName(cleanItemName);
        if (seenNames.has(normName)) {
          throw Object.assign(new Error(`Duplicate animal name "${cleanItemName}" in the same batch. Each animal must have a unique name.`), { status: 409 });
        }
        const dupName = findAnimalWithSameName(draft.animals, cleanItemName);
        if (dupName) {
          throw Object.assign(
            new Error(`An animal named "${cleanItemName}" is already registered (${dupName.kNumber || dupName.earTag}). Each animal must have a unique name.`),
            { status: 409 }
          );
        }
        seenNames.add(normName);

        const upperTag = String(it.earTag).trim().toUpperCase();
        if (seenTags.has(upperTag)) {
          throw new Error(`Duplicate ear tag "${upperTag}" in the same batch.`);
        }
        seenTags.add(upperTag);

        const breed = draft.breeds.find((b) => b.id === it.breedId);
        if (!breed) throw new Error(`Breed not found for "${cleanItemName}".`);

        const dam = it.damId
          ? draft.animals.find((a) => a.id === it.damId && a.status === 'verified' && a.kNumber) ?? null
          : null;
        const sire = it.sireId
          ? draft.animals.find((a) => a.id === it.sireId && a.status === 'verified' && a.kNumber) ?? null
          : null;
        if (it.damId && !dam) throw new Error(`Selected dam for "${cleanItemName}" is not a verified animal.`);
        if (it.sireId && !sire) throw new Error(`Selected sire for "${cleanItemName}" is not a verified animal.`);

        const calc = calculateAnimalClass({ breed, dam, sire, rules: draft.classRules });
        const animalId = makeId('a');
        let tempRef = '';
        if (!isDraft) {
          draft.numberCounters.appRefSeq = (draft.numberCounters.appRefSeq ?? 122) + 1;
          tempRef = formatAppRef(draft.numberCounters.appRefSeq);
        }

        const wRaw = it.birthWeightKg;
        const parsedWeight =
          wRaw !== undefined && wRaw !== null && wRaw !== '' ? Number(wRaw) : null;
        const cleanDob = typeof it.birthDate === 'string' ? it.birthDate.trim() : '';

        const animal = {
          id: animalId,
          tempRef,
          kNumber: null as string | null,
          regNumber: null as string | null,
          farmId: farm.id,
          name: cleanItemName,
          earTag: upperTag,
          breedId: breed.id,
          sex: it.sex as 'female' | 'male',
          birthDate: cleanDob,
          damId: dam?.id ?? null,
          sireId: sire?.id ?? null,
          birthWeightKg: parsedWeight,
          colourMarkings: typeof it.colourMarkings === 'string' ? it.colourMarkings.trim() : '',
          notes: typeof it.notes === 'string' ? it.notes.trim() : '',
          animalClass: calc.animalClass,
          ruleVersionUsed: calc.ruleVersion,
          flaggedForStaff: calc.flaggedForStaff,
          flagReason: calc.flagReason,
          status: isDraft ? ('draft' as const) : ('pending_verification' as const),
          verificationRoute: route,
          firstPaymentAmount: 0,
          registrationBatchId: batchId,
          createdAt: nowIso,
        };
        if (!isDraft) {
          const issued = issueVerificationNumbers(draft, animal, breed);
          animal.kNumber = issued.kNumber;
          animal.regNumber = issued.regNumber;
        }
        draft.animals.unshift(animal);
        createdAnimals.push(animal);

        if (!isDraft) {
          const vr = {
            id: makeId('vr'),
            animalId,
            farmId: farm.id,
            route,
            status: 'pending' as const,
            assignedStaffId: defaultAssignedId,
            assignedStaffName: defaultAssignedName,
            visitDate: route === 'inspector' ? nowIso.slice(0, 10) : undefined,
            requestedBy: user.id,
            requestedAt: nowIso,
            photos: [],
            structuredPhotos: [],
            notes: `Batch ${batchId} (${items.length} animals) — ${
              route === 'inspector'
                ? 'Field inspection with GPS and photos required.'
                : 'Office desk check against lineage records.'
            }`,
          };
          draft.verificationRequests.unshift(vr);
          createdVrs.push(vr);
        }
      }

      if (!isDraft && createdVrs.length > 0) {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'recording_officer',
          title: `Batch submission: ${createdAnimals.length} animals (${batchId})`,
          message: `${farm.name} submitted ${createdAnimals.length} animals together for ${route === 'inspector' ? 'inspector visit' : 'office review'}.`,
          entityType: 'verification',
          entityId: createdVrs[0].id,
          readBy: [],
          createdAt: nowIso,
        });
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'ceo',
          title: `Batch submission: ${createdAnimals.length} animals (${batchId})`,
          message: `${farm.name} submitted ${createdAnimals.length} animals together for ${route === 'inspector' ? 'inspector visit' : 'office review'}.`,
          entityType: 'verification',
          entityId: createdVrs[0].id,
          readBy: [],
          createdAt: nowIso,
        });
      }

      appendAudit(
        draft,
        user,
        isDraft ? 'ANIMAL_BATCH_DRAFT_SAVED' : 'ANIMAL_BATCH_SUBMITTED',
        'animals',
        batchId,
        null,
        {
          registrationBatchId: batchId,
          farmId: farm.id,
          animalCount: createdAnimals.length,
          animalIds: createdAnimals.map((a) => a.id),
          route,
        }
      );

      return {
        registrationBatchId: batchId,
        animals: createdAnimals,
        verificationRequests: createdVrs,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Batch registration failed.' });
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

      const route = determineVerificationRoute(farm.id, draft.animals);
      const regionalInspector =
        route === 'inspector' ? findRegionalInspectors(draft.users, farm.county)[0] : undefined;
      const defaultAssignedId =
        route === 'inspector'
          ? regionalInspector?.id ?? 'u-staff-insp'
          : 'u-staff-rec';
      const defaultAssignedName =
        draft.users.find((u) => u.id === defaultAssignedId)?.name;

      draft.numberCounters.appRefSeq = (draft.numberCounters.appRefSeq ?? 122) + 1;
      const tempRef = formatAppRef(draft.numberCounters.appRefSeq);
      const nowIso = new Date().toISOString();

      const dupName = findAnimalWithSameName(draft.animals, animal.name, animal.id);
      if (dupName) {
        throw new Error(
          `An animal named "${animal.name}" is already registered (${dupName.kNumber || dupName.earTag}). Please rename this draft before submitting.`
        );
      }

      animal.tempRef = tempRef;
      animal.status = 'pending_verification';
      animal.verificationRoute = route;
      animal.animalClass = calc.animalClass;
      animal.ruleVersionUsed = calc.ruleVersion;
      animal.flaggedForStaff = calc.flaggedForStaff;
      animal.flagReason = calc.flagReason;
      if (!animal.kNumber || !animal.regNumber) {
        const issued = issueVerificationNumbers(draft, animal, breed);
        animal.kNumber = animal.kNumber || issued.kNumber;
        animal.regNumber = animal.regNumber || issued.regNumber;
      }

      const vr = {
        id: makeId('vr'),
        animalId: animal.id,
        farmId: farm.id,
        route,
        status: 'pending' as const,
        assignedStaffId: defaultAssignedId,
        assignedStaffName: defaultAssignedName,
        visitDate: route === 'inspector' ? nowIso.slice(0, 10) : undefined,
        requestedBy: user.id,
        requestedAt: nowIso,
        photos: [],
        structuredPhotos: [],
        notes: calc.flaggedForStaff && calc.flagReason
          ? calc.flagReason
          : route === 'inspector'
          ? 'New farm (no verified animals yet). Field inspection with GPS and photos required.'
          : 'Continuing farm. Office desk check against lineage records.',
      };
      draft.verificationRequests.unshift(vr);

      // Always notify staff & CEO
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        title: calc.flaggedForStaff
          ? `Rule check needed: ${animal.name} (${tempRef})`
          : `New ${breed.name} submission (${tempRef})`,
        message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name} · Route: ${route === 'inspector' ? 'Inspector' : 'Office'}`,
        entityType: 'verification',
        entityId: vr.id,
        readBy: [],
        createdAt: nowIso,
      });
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'ceo',
        title: calc.flaggedForStaff
          ? `Rule check needed: ${animal.name} (${tempRef})`
          : `New ${breed.name} submission (${tempRef})`,
        message: `${animal.name} (${animal.earTag}) · Class ${calc.animalClass} · ${farm.name} · Route: ${route === 'inspector' ? 'Inspector' : 'Office'}`,
        entityType: 'verification',
        entityId: vr.id,
        readBy: [],
        createdAt: nowIso,
      });

      if (route === 'inspector') {
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'inspector',
          title: `Field visit assigned: ${farm.name}`,
          message: `${animal.name} (${animal.earTag}) · ${farm.county} County (${tempRef})`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });
      }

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
      animal.certificateNeedsNewVersion = false;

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

      // Automatically sync active registration & lactation certificates (same K & herd book numbers kept)
      const syncedCerts = syncActiveCertificatesFromAnimal(
        draft,
        animal,
        user,
        `Auto-synced after class upgrade (${previousClass} → ${check.resultingClass}).`
      );

      // Automatically issue upgrade invoice if (new class fee - first payment) > 0
      const upgradeInvoice = createUpgradeInvoiceIfDue(draft, {
        animal,
        previousClass,
        newClass: check.resultingClass,
        breedGroup: breed.gradingGroup,
        breedCode: breed.code,
        actor: user,
        nowIso,
      });

      appendAudit(draft, user, 'ANIMAL_UPGRADED', 'animals', animal.id, { animalClass: previousClass }, {
        animalClass: check.resultingClass,
        kNumber: animal.kNumber,
        regNumber: animal.regNumber,
        damId: dam.id,
        sireId: sire.id,
        certificateNeedsNewVersion: false,
        upgradeInvoiceNumber: upgradeInvoice?.invoiceNumber ?? null,
      });

      const farm = draft.farms.find((f) => f.id === animal.farmId) ?? null;
      const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) ?? null : null;
      return {
        animal,
        classHistoryEntry: historyEntry,
        certificateNeedsNewVersion: false,
        upgradeInvoice,
        farm,
        farmer,
        syncedCerts,
      };
    });

    if (out.syncedCerts.length > 0) {
      const freshDb = readDb();
      const baseUrl = resolveAppBaseUrl(req);
      for (const c of out.syncedCerts) {
        await buildAndSaveCertPdf(freshDb, c, baseUrl).catch(() => undefined);
      }
    }

    if (out.upgradeInvoice && out.farm && out.farmer) {
      const postalLine = out.farmer.postalAddress
        ? `P.O. Box ${out.farmer.postalAddress.poBox}, ${out.farmer.postalAddress.town} ${out.farmer.postalAddress.postalCode}`.trim()
        : undefined;
      await saveInvoicePdf({
        invoiceNumber: out.upgradeInvoice.invoiceNumber,
        status: out.upgradeInvoice.status,
        issuedAt: out.upgradeInvoice.issuedAt,
        dueDate: out.upgradeInvoice.dueDate,
        farmerName: out.farmer.fullName,
        farmerEmail: out.farmer.email,
        postalAddress: postalLine,
        farmName: out.farm.name,
        herdNumber: out.farm.herdNumber ?? null,
        county: out.farm.county,
        lines: out.upgradeInvoice.lines,
        totalKes: out.upgradeInvoice.totalKes,
        paidKes: out.upgradeInvoice.paidKes,
        creditedKes: out.upgradeInvoice.creditedKes,
      }).catch(() => undefined);
    }

    res.json({
      animal: out.animal,
      classHistoryEntry: out.classHistoryEntry,
      certificateNeedsNewVersion: out.certificateNeedsNewVersion,
      upgradeInvoice: out.upgradeInvoice,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upgrade failed.' });
  }
});

// -----------------------------------------------------------------------------
// VERIFICATION QUEUE, OFFICE REVIEW, INSPECTOR VISITS & ATOMIC NUMBERING
// -----------------------------------------------------------------------------

function enrichVerificationItem(
  db: ReturnType<typeof readDb>,
  vr: ReturnType<typeof readDb>['verificationRequests'][number]
) {
  const animal = db.animals.find((a) => a.id === vr.animalId) ?? null;
  const farm = db.farms.find((f) => f.id === vr.farmId) ?? null;
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) ?? null : null;
  const breed = animal ? db.breeds.find((b) => b.id === animal.breedId) ?? null : null;
  const dam = animal?.damId ? db.animals.find((a) => a.id === animal.damId) ?? null : null;
  const sire = animal?.sireId ? db.animals.find((a) => a.id === animal.sireId) ?? null : null;
  const damBreed = dam ? db.breeds.find((b) => b.id === dam.breedId)?.name ?? dam.breedId : null;
  const sireBreed = sire ? db.breeds.find((b) => b.id === sire.breedId)?.name ?? sire.breedId : null;
  const assignedUser = vr.assignedStaffId
    ? db.users.find((u) => u.id === vr.assignedStaffId) ?? null
    : null;
  const regionalInspectors = farm
    ? findRegionalInspectors(db.users, farm.county).map((u) => ({
        id: u.id,
        name: u.name,
        region: u.region,
      }))
    : [];

  const lineageChecklist = animal
    ? buildLineageChecklist(animal, db.animals, db.breeds)
    : [];

  const isNewFarm = farm
    ? !db.animals.some((a) => a.farmId === farm.id && a.status === 'verified')
    : false;

  return {
    verificationRequest: {
      ...vr,
      assignedStaffName: assignedUser?.name ?? vr.assignedStaffName ?? null,
    },
    animal,
    farm,
    farmer,
    breed,
    dam: dam
      ? {
          id: dam.id,
          name: dam.name,
          kNumber: dam.kNumber,
          regNumber: dam.regNumber,
          animalClass: dam.animalClass,
          breedId: dam.breedId,
          breedName: damBreed,
          status: dam.status,
          earTag: dam.earTag,
        }
      : null,
    sire: sire
      ? {
          id: sire.id,
          name: sire.name,
          kNumber: sire.kNumber,
          regNumber: sire.regNumber,
          animalClass: sire.animalClass,
          breedId: sire.breedId,
          breedName: sireBreed,
          status: sire.status,
          earTag: sire.earTag,
        }
      : null,
    lineageChecklist,
    isNewFarm,
    regionalInspectors,
  };
}

function listAllInspectorUsers(db: ReturnType<typeof readDb>) {
  return db.users
    .filter((u) => {
      if (u.role !== 'staff' || u.blocked || u.active === false) return false;
      const specs = normalizeSpecializations(
        u.specializations && u.specializations.length > 0
          ? u.specializations
          : u.specialization
          ? [u.specialization]
          : []
      );
      return specs.includes('inspector');
    })
    .map((u) => ({ id: u.id, name: u.name, region: u.region, phone: u.phone }));
}

app.get(
  '/api/verifications',
  requireAuth,
  requireRoles('staff', 'ceo', 'it_admin'),
  (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = readDb();
    const routeFilter = String(req.query.route || '').toLowerCase();
    const statusFilter = String(req.query.status || '').toLowerCase();
    const mineOnly = req.query.mine === 'true';

    let items = db.verificationRequests.slice();
    if (routeFilter === 'office' || routeFilter === 'inspector') {
      items = items.filter((r) => r.route === routeFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      items = items.filter((r) => r.status === statusFilter);
    }
    if (mineOnly) {
      items = items.filter(
        (r) => r.assignedStaffId === user.id || (!r.assignedStaffId && r.route === 'inspector')
      );
    }

    const enriched = items.map((vr) => enrichVerificationItem(db, vr));
    const inspectors = listAllInspectorUsers(db);
    res.json({ items: enriched, inspectors });
  }
);

app.get(
  '/api/verifications/:id',
  requireAuth,
  requireRoles('staff', 'ceo', 'it_admin'),
  (req: AuthedRequest, res) => {
    const db = readDb();
    const vr = db.verificationRequests.find((r) => r.id === req.params.id);
    if (!vr) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }
    res.json({
      ...enrichVerificationItem(db, vr),
      inspectors: listAllInspectorUsers(db),
      breeds: db.breeds,
    });
  }
);

app.get(
  '/api/verifications/:id/photos/:fileName',
  requireAuth,
  (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = readDb();
    const vr = db.verificationRequests.find((r) => r.id === req.params.id);
    if (!vr) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }
    if (user.role === 'farmer') {
      const owned = getFarmerOwnedFarmIds(user.id);
      if (!owned.includes(vr.farmId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    }
    const requestedFile = path.basename(String(req.params.fileName));
    const photoMeta = vr.structuredPhotos?.find((p) => p.storedFile === requestedFile);
    if (!photoMeta) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    const resolved = path.resolve(VERIFICATION_PHOTOS_DIR, requestedFile);
    if (!resolved.startsWith(VERIFICATION_PHOTOS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Photo file missing.' });
      return;
    }
    res.setHeader('Content-Type', photoMeta.mimeType || 'image/jpeg');
    res.sendFile(resolved);
  }
);

app.post(
  '/api/verifications/:id/assign',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const vrId = String(req.params.id);
    const { inspectorId, visitDate } = req.body ?? {};
    try {
      const out = await withDbLock((draft) => {
        const vr = draft.verificationRequests.find((r) => r.id === vrId);
        if (!vr) throw new Error('Verification request not found.');
        if (vr.status === 'approved' || vr.status === 'rejected') {
          throw new Error('Completed verification requests cannot be reassigned.');
        }
        const farm = draft.farms.find((f) => f.id === vr.farmId);
        const inspector = inspectorId
          ? draft.users.find((u) => u.id === inspectorId && u.role === 'staff' && !u.blocked)
          : farm
          ? findRegionalInspectors(draft.users, farm.county)[0]
          : undefined;
        if (!inspector) throw new Error('Select a valid active inspector.');

        const oldAssignee = vr.assignedStaffId;
        vr.assignedStaffId = inspector.id;
        vr.assignedStaffName = inspector.name;
        vr.route = 'inspector';
        if (typeof visitDate === 'string' && visitDate.trim()) {
          vr.visitDate = visitDate.trim().slice(0, 10);
        } else if (!vr.visitDate) {
          vr.visitDate = new Date().toISOString().slice(0, 10);
        }
        const animal = draft.animals.find((a) => a.id === vr.animalId);
        if (animal) animal.verificationRoute = 'inspector';

        const nowIso = new Date().toISOString();
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'inspector',
          title: `Inspection visit assigned: ${farm?.name ?? 'Farm'}`,
          message: `${animal?.name ?? 'Animal'} · Scheduled ${vr.visitDate} · Assigned to ${inspector.name} by ${user.name}`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'ceo',
          title: `Inspection visit assigned: ${farm?.name ?? 'Farm'}`,
          message: `${animal?.name ?? 'Animal'} · Scheduled ${vr.visitDate} · Assigned to ${inspector.name} by ${user.name}`,
          entityType: 'verification',
          entityId: vr.id,
          readBy: [],
          createdAt: nowIso,
        });

        appendAudit(
          draft,
          user,
          'INSPECTOR_ASSIGNED',
          'verification',
          vr.id,
          { assignedStaffId: oldAssignee ?? null },
          { assignedStaffId: inspector.id, assignedStaffName: inspector.name, visitDate: vr.visitDate }
        );
        return vr;
      });
      res.json({ verificationRequest: out });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Assignment failed.' });
    }
  }
);

app.post(
  '/api/verifications/:id/request-info',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const vrId = String(req.params.id);
    const note = String(req.body?.note || req.body?.notes || '').trim();
    if (!note) {
      res.status(400).json({ error: 'Enter the information needed from the farmer.' });
      return;
    }
    try {
      const out = await withDbLock((draft) => {
        const vr = draft.verificationRequests.find((r) => r.id === vrId);
        if (!vr) throw new Error('Verification request not found.');
        if (vr.status === 'approved' || vr.status === 'rejected') {
          throw new Error('Cannot request info on a completed verification.');
        }
        const animal = draft.animals.find((a) => a.id === vr.animalId);
        const farm = draft.farms.find((f) => f.id === vr.farmId);
        const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : null;
        const nowIso = new Date().toISOString();

        vr.status = 'needs_information';
        vr.infoRequestNote = note;
        vr.infoRequestedBy = user.id;
        vr.infoRequestedByName = user.name;
        vr.infoRequestedAt = nowIso;
        vr.notes = note;

        if (farmer) {
          draft.notifications.unshift({
            id: makeId('n'),
            recipientRole: 'farmer',
            recipientUserId: farmer.userId,
            title: `More information requested — ${animal?.name ?? 'Animal'}`,
            message: note,
            entityType: 'animal',
            entityId: vr.animalId,
            readBy: [],
            createdAt: nowIso,
          });
          draft.outboundMessages.unshift({
            id: makeId('msg'),
            channel: 'email',
            to: farmer.email,
            subject: `KLBA Verification: More info needed for ${animal?.name ?? 'your animal'}`,
            body: `Hello ${farmer.fullName}, our recording office reviewed ${animal?.name ?? 'your submission'} and needs the following details: ${note}`,
            status: 'sent',
            createdAt: nowIso,
            sentAt: nowIso,
          });
        }

        appendAudit(
          draft,
          user,
          'VERIFICATION_INFO_REQUESTED',
          'verification',
          vr.id,
          { status: 'pending' },
          { status: 'needs_information', note }
        );
        return vr;
      });
      res.json({ verificationRequest: out });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Request info failed.' });
    }
  }
);

app.post(
  '/api/verifications/:id/approve',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const vrId = String(req.params.id);
    const {
      gps,
      photos,
      structuredPhotos,
      notes,
      confirmedBreedId,
      confirmedSex,
      confirmedEarTag,
      confirmedClass,
      requirePhotos,
    } = req.body ?? {};

    // Save uploaded compressed photos before acquiring DB lock (keeps lock hold minimal)
    let savedStructuredPhotos: ReturnType<typeof saveInspectorPhoto>[] = [];
    const incomingPhotos: IncomingInspectorPhoto[] = Array.isArray(structuredPhotos)
      ? structuredPhotos
      : [];

    try {
      const checkPhotoReq = requirePhotos === true || incomingPhotos.length > 0;
      if (checkPhotoReq) {
        const countCheck = validateInspectorPhotoCount(incomingPhotos.length);
        if (!countCheck.valid) {
          res.status(400).json({ error: countCheck.error });
          return;
        }
        savedStructuredPhotos = incomingPhotos.map((p, idx) =>
          saveInspectorPhoto(p, vrId, idx)
        );
      }

      const out = await withDbLock((draft) => {
        const vr = draft.verificationRequests.find((r) => r.id === vrId);
        if (!vr) throw new Error('Verification request not found.');
        if (vr.status === 'approved') throw new Error('This animal has already been verified.');
        if (vr.status === 'rejected') throw new Error('Rejected verifications cannot be approved.');

        const animal = draft.animals.find((a) => a.id === vr.animalId);
        if (!animal) throw new Error('Animal not found.');
        const farm = draft.farms.find((f) => f.id === animal.farmId)!;
        const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId)!;

        // Apply inspector-confirmed details if supplied
        if (typeof confirmedBreedId === 'string' && confirmedBreedId.trim()) {
          const b = draft.breeds.find((item) => item.id === confirmedBreedId.trim());
          if (b) {
            animal.breedId = b.id;
            vr.confirmedBreedId = b.id;
          }
        }
        if (confirmedSex === 'female' || confirmedSex === 'male') {
          animal.sex = confirmedSex;
          vr.confirmedSex = confirmedSex;
        }
        if (typeof confirmedEarTag === 'string' && confirmedEarTag.trim()) {
          animal.earTag = confirmedEarTag.trim().toUpperCase();
          vr.confirmedEarTag = animal.earTag;
        }
        if (
          confirmedClass === 'Pool' ||
          confirmedClass === 'Foundation' ||
          confirmedClass === 'Purebred' ||
          confirmedClass === 'Pedigree'
        ) {
          animal.animalClass = confirmedClass;
          vr.confirmedClass = confirmedClass;
        }

        const breed = draft.breeds.find((b) => b.id === animal.breedId)!;

        // Atomic unique number issuance inside serialized lock (preserve numbers already issued on submission)
        let kNumber = animal.kNumber;
        let regNumber = animal.regNumber;
        if (!kNumber || !regNumber) {
          const issued = issueVerificationNumbers(draft, animal, breed);
          kNumber = kNumber || issued.kNumber;
          regNumber = regNumber || issued.regNumber;
        }

        const nowIso = new Date().toISOString();
        animal.kNumber = kNumber;
        animal.regNumber = regNumber;
        animal.status = 'verified';
        animal.verifiedAt = nowIso;
        animal.verifiedBy = user.id;
        animal.verifiedByName = user.name;

        // Inspector confirmation completes verification for a new farm
        if (vr.route === 'inspector' || !farm.verified) {
          if (!farm.verified) {
            farm.verified = true;
            farm.status = 'verified';
            farm.verifiedAt = nowIso;
            farm.verifiedBy = user.id;
            farm.verifiedByName = user.name;
            if (!farm.herdNumber) {
              draft.numberCounters.herdNumberSeq = (draft.numberCounters.herdNumberSeq ?? 413) + 1;
              farm.herdNumber = formatHerdNumber(draft.numberCounters.herdNumberSeq);
            }
            if (!farmer.verified) {
              farmer.verified = true;
              farmer.verifiedBy = user.id;
              farmer.verifiedByName = user.name;
              farmer.verifiedAt = nowIso;
            }
          }
        }
        // Mark farm as continuing once it has a verified animal
        farm.continuing = true;

        vr.status = 'approved';
        vr.completedAt = nowIso;
        vr.completedBy = user.id;
        vr.completedByName = user.name;
        if (gps && typeof gps.lat === 'number' && typeof gps.lng === 'number') {
          vr.gps = { lat: Number(gps.lat.toFixed(6)), lng: Number(gps.lng.toFixed(6)) };
        } else if (savedStructuredPhotos.find((p) => p.gps)) {
          vr.gps = savedStructuredPhotos.find((p) => p.gps)!.gps!;
        }
        if (savedStructuredPhotos.length > 0) {
          vr.structuredPhotos = [...(vr.structuredPhotos ?? []), ...savedStructuredPhotos];
          vr.photos = [
            ...vr.photos,
            ...savedStructuredPhotos.map((p) => `/api/verifications/${vr.id}/photos/${p.storedFile}`),
          ];
        } else if (Array.isArray(photos)) {
          vr.photos = [...vr.photos, ...photos.slice(0, MAX_INSPECTOR_PHOTOS).map(String)];
        }
        if (notes) vr.notes = String(notes);

        // Preserve breeder / 1st owner and initialize current owner on verification
        const initialAddress = formatFarmerAddress(farmer, farm);
        if (!animal.breederFarmerId) animal.breederFarmerId = farmer.id;
        if (!animal.breederName) animal.breederName = farmer.fullName;
        if (!animal.breederAddress) animal.breederAddress = initialAddress;
        if (!animal.currentOwnerName) animal.currentOwnerName = farmer.fullName;
        if (!animal.currentOwnerAddress) animal.currentOwnerAddress = initialAddress;

        // Issue registration certificate (staff can view/print immediately without unpaid mark)
        const appBaseUrl = resolveAppBaseUrl(req);
        const { certificate } = createRegistrationCertificateForAnimal(draft, animal, user, appBaseUrl, {
          note: `Issued on ${vr.route} verification`,
          issuedAt: nowIso,
          kNumber,
          regNumber,
        });
        const certNumber = certificate.certNumber;

        // Automatically generate Accounts invoice priced by active price table
        const feeItem = resolveActiveFee(draft.feeSchedule, {
          category: 'animal_registration',
          breedGroup: breed.gradingGroup,
          animalClass: animal.animalClass,
        });
        const feeKes = feeItem?.amountKes ?? 1500;
        draft.numberCounters.invoiceSeq += 1;
        const invoiceNumber = formatInvoiceNumber(draft.numberCounters.invoiceSeq);
        const invoice: Invoice = {
          id: makeId('inv'),
          invoiceNumber,
          farmId: farm.id,
          farmerId: farmer.id,
          animalId: animal.id,
          animalName: animal.name,
          kNumber,
          farmerName: farmer.fullName,
          purpose: 'animal_registration',
          animalClass: animal.animalClass,
          lines: [
            {
              description: `Animal Registration — ${animal.name} (${animal.animalClass}, ${breed.code})`,
              animalName: animal.name,
              kNumber,
              animalClass: animal.animalClass,
              quantity: 1,
              unitAmountKes: feeKes,
              totalKes: feeKes,
            },
          ],
          totalKes: feeKes,
          paidKes: 0,
          creditedKes: 0,
          status: 'issued',
          issuedAt: nowIso,
          dueDate: addDaysIso(nowIso, 30),
          issuedBy: 'system',
          emailedTo: farmer.email,
          emailedAt: nowIso,
          pdfFile: `${invoiceNumber}.pdf`,
          registrationBatchId: animal.registrationBatchId,
          animalIds: [animal.id],
        };
        draft.invoices.unshift(invoice);
        animal.certificateReleased = false;

        const hbLabel = regNumber ?? 'pending format setting';
        // Notify farmer by EMAIL
        draft.outboundMessages.unshift({
          id: makeId('msg'),
          channel: 'email',
          to: farmer.email,
          subject: `Verified! ${animal.name} assigned ${kNumber} — Invoice ${invoice.invoiceNumber}`,
          body: `Your animal ${animal.name} (${animal.earTag}) has been verified and issued K Number ${kNumber} and Herd Book ${hbLabel}. Official letterhead invoice PDF (${invoice.pdfFile}) is attached. Please settle KES ${feeKes.toLocaleString()} to unlock certificate download.`,
          status: 'sent',
          createdAt: nowIso,
          sentAt: nowIso,
        });
        // Notify farmer by SMS
        draft.outboundMessages.unshift({
          id: makeId('sms'),
          channel: 'sms',
          to: farmer.phone,
          subject: 'KLBA Animal Verified',
          body: `KLBA: ${animal.name} verified! K No: ${kNumber}. Herd Book: ${hbLabel}. Invoice ${invoice.invoiceNumber} (KES ${feeKes.toLocaleString()}).`,
          status: 'sent',
          createdAt: nowIso,
          sentAt: nowIso,
        });
        // In-app notification for farmer
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'farmer',
          recipientUserId: farmer.userId,
          title: `Verified: ${animal.name} (${kNumber})`,
          message: `Herd Book: ${hbLabel} · Verified via ${vr.route === 'inspector' ? 'field inspection' : 'office review'}.`,
          entityType: 'animal',
          entityId: animal.id,
          readBy: [],
          createdAt: nowIso,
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
          {
            status: 'verified',
            kNumber,
            regNumber,
            certNumber,
            invoiceNumber: invoice.invoiceNumber,
            photoCount: savedStructuredPhotos.length,
          }
        );

        return { animal, farm, farmer, verificationRequest: vr, certificate, invoice };
      });

      // Generate official letterhead PDF outside the DB lock
      const postalLine = out.farmer.postalAddress
        ? `P.O. Box ${out.farmer.postalAddress.poBox}, ${out.farmer.postalAddress.town} ${out.farmer.postalAddress.postalCode}`.trim()
        : undefined;
      await saveInvoicePdf({
        invoiceNumber: out.invoice.invoiceNumber,
        status: out.invoice.status,
        issuedAt: out.invoice.issuedAt,
        dueDate: out.invoice.dueDate,
        farmerName: out.farmer.fullName,
        farmerEmail: out.farmer.email,
        postalAddress: postalLine,
        farmName: out.farm.name,
        herdNumber: out.farm.herdNumber ?? null,
        county: out.farm.county,
        lines: out.invoice.lines,
        totalKes: out.invoice.totalKes,
        paidKes: out.invoice.paidKes,
        creditedKes: out.invoice.creditedKes,
      }).catch(() => undefined);

      res.json({
        animal: sanitizeAnimalForUser(out.animal, user),
        farm: out.farm,
        verificationRequest: out.verificationRequest,
        certificate: out.certificate,
        invoice:
          user.role === 'staff'
            ? {
                id: out.invoice.id,
                invoiceNumber: out.invoice.invoiceNumber,
                status: out.invoice.status,
              }
            : out.invoice,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
    }
  }
);

app.post(
  '/api/verifications/:id/escalate',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const vrId = String(req.params.id);
    const { reason, inspectorId } = req.body ?? {};
    try {
      const vr = await withDbLock((draft) => {
        const item = draft.verificationRequests.find((r) => r.id === vrId);
        if (!item) throw new Error('Verification request not found.');
        if (item.status === 'approved' || item.status === 'rejected') {
          throw new Error('Cannot send a completed verification to an inspector.');
        }
        const animal = draft.animals.find((a) => a.id === item.animalId);
        const farm = draft.farms.find((f) => f.id === item.farmId);
        const targetInspector = inspectorId
          ? draft.users.find((u) => u.id === inspectorId && u.role === 'staff' && !u.blocked)
          : farm
          ? findRegionalInspectors(draft.users, farm.county)[0]
          : undefined;

        item.route = 'inspector';
        item.status = 'pending';
        item.assignedStaffId = targetInspector?.id ?? 'u-staff-insp';
        item.assignedStaffName = targetInspector?.name ?? 'Field Inspector';
        item.visitDate = item.visitDate || new Date().toISOString().slice(0, 10);
        item.escalationReason = String(
          reason || 'Lineage did not match office records. Sent for field inspection.'
        );
        if (animal) animal.verificationRoute = 'inspector';
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'staff',
          recipientSpecialization: 'inspector',
          title: 'Animal sent to field inspection',
          message: `${animal?.name || 'Animal'} (${farm?.name ?? ''}): ${item.escalationReason}`,
          entityType: 'verification',
          entityId: item.id,
          readBy: [],
          createdAt: new Date().toISOString(),
        });
        draft.notifications.unshift({
          id: makeId('n'),
          recipientRole: 'ceo',
          title: 'Animal sent to field inspection',
          message: `${animal?.name || 'Animal'} (${farm?.name ?? ''}): ${item.escalationReason}`,
          entityType: 'verification',
          entityId: item.id,
          readBy: [],
          createdAt: new Date().toISOString(),
        });
        appendAudit(
          draft,
          user,
          'VERIFICATION_ESCALATED',
          'verification',
          item.id,
          { route: 'office' },
          {
            route: 'inspector',
            assignedStaffId: item.assignedStaffId,
            reason: item.escalationReason,
          }
        );
        return item;
      });
      res.json({ verificationRequest: vr });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Escalation failed.' });
    }
  }
);

app.post(
  '/api/verifications/:id/reject',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const vrId = String(req.params.id);
    const reason = String(req.body?.reason ?? req.body?.notes ?? '').trim();
    if (!reason) {
      res.status(400).json({ error: 'A rejection reason is required.' });
      return;
    }
    try {
      const out = await withDbLock((draft) => {
        const item = draft.verificationRequests.find((r) => r.id === vrId);
        if (!item) throw new Error('Verification request not found.');
        if (item.status === 'approved') {
          throw new Error('Cannot reject an already verified animal.');
        }
        const animal = draft.animals.find((a) => a.id === item.animalId);
        const farm = animal ? draft.farms.find((f) => f.id === animal.farmId) : null;
        const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : null;
        const nowIso = new Date().toISOString();

        item.status = 'rejected';
        item.completedAt = nowIso;
        item.completedBy = user.id;
        item.completedByName = user.name;
        item.rejectionReason = reason;
        item.notes = reason;

        // Rejected animals strictly receive NO K number and NO herd book number
        if (animal) {
          animal.status = 'rejected';
          animal.kNumber = null;
          animal.regNumber = null;
        }

        if (farmer) {
          draft.notifications.unshift({
            id: makeId('n'),
            recipientRole: 'farmer',
            recipientUserId: farmer.userId,
            title: `Application rejected: ${animal?.name ?? 'Animal'}`,
            message: `Reason: ${reason}. No K number was issued.`,
            entityType: 'animal',
            entityId: item.animalId,
            readBy: [],
            createdAt: nowIso,
          });
          draft.outboundMessages.unshift({
            id: makeId('msg'),
            channel: 'email',
            to: farmer.email,
            subject: `KLBA Verification Update: ${animal?.name ?? 'Animal'} rejected`,
            body: `Your submission for ${animal?.name ?? 'your animal'} was rejected. Reason: ${reason}. No K number or herd book number was issued.`,
            status: 'sent',
            createdAt: nowIso,
            sentAt: nowIso,
          });
          draft.outboundMessages.unshift({
            id: makeId('sms'),
            channel: 'sms',
            to: farmer.phone,
            subject: 'KLBA Application Rejected',
            body: `KLBA: ${animal?.name ?? 'Submission'} rejected. Reason: ${reason}. No K number issued.`,
            status: 'sent',
            createdAt: nowIso,
            sentAt: nowIso,
          });
        }

        appendAudit(
          draft,
          user,
          'VERIFICATION_REJECTED',
          'animal',
          item.animalId,
          { status: 'pending_verification' },
          { status: 'rejected', kNumber: null, regNumber: null, reason }
        );
        return { verificationRequest: item, animal };
      });
      res.json(out);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Rejection failed.' });
    }
  }
);

// -----------------------------------------------------------------------------
// NUMBERING SETTINGS & FORMAT TEMPLATES (K NUMBER + PER-CLASS HERD BOOK)
// -----------------------------------------------------------------------------

app.get(
  '/api/admin/numbering-settings',
  requireAuth,
  requireRoles('staff', 'it_admin', 'ceo'),
  (_req, res) => {
    const db = readDb();
    ensureVerificationConfig(db);
    const year = new Date().getFullYear();
    const startOffset = db.settings.kNumberStartOffset ?? 0;
    const currentK = db.numberCounters.kNumberSeq ?? 0;
    const effectiveBase = Math.max(
      currentK >= 1_000_000 && !db.numberCounters.kNumberStartApplied ? 0 : currentK,
      startOffset
    );
    const prefix = db.settings.kNumberPrefix || 'K';
    const volume = db.settings.herdBookVolume ?? 85;
    const templates = db.settings.herdBookTemplates!;
    const seqByClass = db.numberCounters.herdBookSeqByClass!;

    res.json({
      kNumberPrefix: prefix,
      kNumberStartOffset: startOffset,
      currentKNumberSeq: currentK,
      nextKNumberPreview: formatAnnualKNumber(effectiveBase + 1, year, prefix),
      herdBookVolume: volume,
      herdBookTemplates: templates,
      herdBookSeqByClass: seqByClass,
      herdBookPreviews: {
        Pedigree: formatHerdBookNumber(templates.Pedigree, {
          seq: (seqByClass.Pedigree ?? 0) + 1,
          volume,
          year,
          breedCode: 'HF',
        }),
        Purebred: formatHerdBookNumber(templates.Purebred, {
          seq: (seqByClass.Purebred ?? 0) + 1,
          volume,
          year,
          breedCode: 'HF',
        }),
        Foundation: formatHerdBookNumber(templates.Foundation, {
          seq: (seqByClass.Foundation ?? 0) + 1,
          volume,
          year,
          breedCode: 'HF',
        }),
        Pool: formatHerdBookNumber(templates.Pool, {
          seq: (seqByClass.Pool ?? 0) + 1,
          volume,
          year,
          breedCode: 'HF',
        }),
      },
      minPhotos: MIN_INSPECTOR_PHOTOS,
      maxPhotos: MAX_INSPECTOR_PHOTOS,
    });
  }
);

app.put(
  '/api/admin/numbering-settings',
  requireAuth,
  requireRoles('staff', 'it_admin', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const { kNumberStartOffset, kNumberPrefix, herdBookVolume, herdBookTemplates } = req.body ?? {};
    const canEditTemplates = user.role === 'it_admin' || user.role === 'ceo';

    if ((herdBookTemplates !== undefined || herdBookVolume !== undefined || kNumberPrefix !== undefined) && !canEditTemplates) {
      res.status(403).json({
        error: 'Only IT Admin or CEO can edit herd book format templates.',
      });
      return;
    }

    try {
      const updated = await withDbLock((draft) => {
        ensureVerificationConfig(draft);
        const oldSnapshot = {
          kNumberPrefix: draft.settings.kNumberPrefix,
          kNumberStartOffset: draft.settings.kNumberStartOffset,
          herdBookVolume: draft.settings.herdBookVolume,
          herdBookTemplates: { ...draft.settings.herdBookTemplates },
        };

        if (kNumberStartOffset !== undefined) {
          const parsed = Number(kNumberStartOffset);
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 999999) {
            throw new Error('K number start value must be between 0 and 999999.');
          }
          draft.settings.kNumberStartOffset = Math.floor(parsed);
        }

        if (canEditTemplates && typeof kNumberPrefix === 'string' && kNumberPrefix.trim()) {
          draft.settings.kNumberPrefix = kNumberPrefix.trim().toUpperCase().slice(0, 3);
        }

        if (canEditTemplates && herdBookVolume !== undefined) {
          const vol = Number(herdBookVolume);
          if (!Number.isFinite(vol) || vol < 1 || vol >= 4000) {
            throw new Error('Herd book volume must be a number between 1 and 3999.');
          }
          draft.settings.herdBookVolume = Math.floor(vol);
        }

        if (canEditTemplates && herdBookTemplates && typeof herdBookTemplates === 'object') {
          const classes: AnimalClass[] = ['Pedigree', 'Purebred', 'Foundation', 'Pool'];
          for (const cls of classes) {
            if (typeof herdBookTemplates[cls] === 'string') {
              draft.settings.herdBookTemplates![cls] = herdBookTemplates[cls].trim();
            }
          }
        }

        draft.settings.updatedAt = new Date().toISOString();
        draft.settings.updatedBy = user.id;

        const newSnapshot = {
          kNumberPrefix: draft.settings.kNumberPrefix,
          kNumberStartOffset: draft.settings.kNumberStartOffset,
          herdBookVolume: draft.settings.herdBookVolume,
          herdBookTemplates: { ...draft.settings.herdBookTemplates },
        };

        recordChangeReview(draft, user, {
          entityType: 'herd_book_template',
          entityId: 'numbering',
          summary: `Updated herd book templates / numbering (prefix: ${oldSnapshot.kNumberPrefix} → ${newSnapshot.kNumberPrefix}, vol: ${oldSnapshot.herdBookVolume} → ${newSnapshot.herdBookVolume})`,
          oldValue: oldSnapshot,
          newValue: newSnapshot,
          riskLevel: 'normal',
        });
        appendAudit(draft, user, 'NUMBERING_SETTINGS_UPDATED', 'settings', 'numbering', oldSnapshot, newSnapshot);
        return newSnapshot;
      });
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update numbering settings.' });
    }
  }
);

// -----------------------------------------------------------------------------
// NUMBER CORRECTION REQUESTS (CEO SEES & REMOVES; NO DIRECT NUMBER EDITS)
// -----------------------------------------------------------------------------

app.get('/api/animals/:id/correction-requests', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  ensureVerificationConfig(db);
  const animal = db.animals.find((a) => a.id === req.params.id);
  if (!animal) {
    res.status(404).json({ error: 'Animal not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(animal.farmId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const items = db.correctionRequests.filter((c) => c.animalId === animal.id);
  res.json({ correctionRequests: items });
});

app.post('/api/animals/:id/correction-requests', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  const { requestedField, proposedValue, reason } = req.body ?? {};
  const trimmedReason = String(reason || '').trim();
  if (!trimmedReason) {
    res.status(400).json({ error: 'Explain why a number correction is requested.' });
    return;
  }
  const field: 'kNumber' | 'regNumber' | 'both' | 'other' =
    requestedField === 'kNumber' ||
    requestedField === 'regNumber' ||
    requestedField === 'both'
      ? requestedField
      : 'other';

  try {
    const created = await withDbLock((draft) => {
      ensureVerificationConfig(draft);
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal) throw new Error('Animal not found.');
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(animal.farmId)) throw new Error('Access denied for this animal.');
      }
      const nowIso = new Date().toISOString();
      const entry = {
        id: makeId('cor'),
        animalId: animal.id,
        animalName: animal.name,
        currentKNumber: animal.kNumber,
        currentRegNumber: animal.regNumber,
        requestedField: field,
        proposedValue: String(proposedValue || '').trim(),
        reason: trimmedReason,
        requestedBy: user.id,
        requestedByName: user.name,
        requestedByRole: user.role,
        requestedAt: nowIso,
        status: 'pending' as const,
      };
      draft.correctionRequests.unshift(entry);
      draft.notifications.unshift({
        id: makeId('n'),
        recipientRole: 'ceo',
        title: `Correction request: ${animal.name} (${animal.kNumber ?? 'unnumbered'})`,
        message: `${user.name} requested a ${field} correction: ${trimmedReason}`,
        entityType: 'correction_request',
        entityId: entry.id,
        readBy: [],
        createdAt: nowIso,
      });
      appendAudit(draft, user, 'CORRECTION_REQUEST_CREATED', 'correction_requests', entry.id, null, {
        animalId: animal.id,
        requestedField: field,
        proposedValue: entry.proposedValue,
        reason: trimmedReason,
      });
      return entry;
    });
    res.status(201).json({ correctionRequest: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not submit correction request.' });
  }
});

// Farmer removal request (never deletes directly; notifies staff + CEO)
app.post('/api/animals/:id/request-removal', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const animalId = String(req.params.id);
  const trimmedReason = String(req.body?.reason || '').trim();
  if (!trimmedReason) {
    res.status(400).json({ error: 'Please explain why you are requesting removal of this animal.' });
    return;
  }
  try {
    const created = await withDbLock((draft) => {
      ensureVerificationConfig(draft);
      const animal = draft.animals.find((a) => a.id === animalId);
      if (!animal) {
        const err = new Error('Animal not found.');
        (err as Error & { status?: number }).status = 404;
        throw err;
      }
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(animal.farmId)) {
          const err = new Error('Access denied. You can only request removal for your own farm animals.');
          (err as Error & { status?: number }).status = 403;
          throw err;
        }
      }
      const nowIso = new Date().toISOString();
      const entry = {
        id: makeId('rmv'),
        animalId: animal.id,
        animalName: animal.name,
        currentKNumber: animal.kNumber,
        currentRegNumber: animal.regNumber,
        requestedField: 'other' as const,
        proposedValue: 'REMOVE RECORD',
        reason: `[REMOVAL REQUEST] ${trimmedReason}`,
        requestedBy: user.id,
        requestedByName: user.name,
        requestedByRole: user.role,
        requestedAt: nowIso,
        status: 'pending' as const,
      };
      draft.correctionRequests.unshift(entry);
      draft.notifications.unshift(
        {
          id: makeId('n'),
          recipientRole: 'staff',
          title: `Removal request: ${animal.name} (${animal.kNumber ?? animal.tempRef ?? 'draft'})`,
          message: `${user.name} requested removal: ${trimmedReason}`,
          entityType: 'correction_request',
          entityId: entry.id,
          readBy: [],
          createdAt: nowIso,
        },
        {
          id: makeId('n'),
          recipientRole: 'ceo',
          title: `Removal request: ${animal.name} (${animal.kNumber ?? animal.tempRef ?? 'draft'})`,
          message: `${user.name} requested removal: ${trimmedReason}`,
          entityType: 'correction_request',
          entityId: entry.id,
          readBy: [],
          createdAt: nowIso,
        }
      );
      appendAudit(draft, user, 'ANIMAL_REMOVAL_REQUESTED', 'correction_requests', entry.id, null, {
        animalId: animal.id,
        reason: trimmedReason,
      });
      return entry;
    });
    res.status(201).json({ removalRequest: created });
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 400;
    res.status(status).json({
      error: err instanceof Error ? err.message : 'Could not submit removal request.',
    });
  }
});

app.get(
  '/api/admin/correction-requests',
  requireAuth,
  requireRoles('ceo', 'it_admin'),
  (_req, res) => {
    const db = readDb();
    ensureVerificationConfig(db);
    res.json({ correctionRequests: db.correctionRequests });
  }
);

app.delete(
  '/api/admin/correction-requests/:id',
  requireAuth,
  requireRoles('ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const reqId = String(req.params.id);
    try {
      const removed = await withDbLock((draft) => {
        ensureVerificationConfig(draft);
        const idx = draft.correctionRequests.findIndex((c) => c.id === reqId);
        if (idx === -1) throw new Error('Correction request not found.');
        const [item] = draft.correctionRequests.splice(idx, 1);
        appendAudit(
          draft,
          user,
          'CORRECTION_REQUEST_REMOVED',
          'correction_requests',
          reqId,
          { animalId: item.animalId, requestedField: item.requestedField, reason: item.reason },
          null
        );
        return item;
      });
      res.json({ ok: true, removed });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Could not remove request.' });
    }
  }
);

// -----------------------------------------------------------------------------
// CERTIFICATES, DETAILS SHEET & TRANSFERS (SERVER-SIDE PAYMENT LOCK FOR FARMERS)
// -----------------------------------------------------------------------------

function resolveDefaultAppBaseUrl(): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return configured.replace(/\/+$/, '');
      }
    } catch {
      // Ignore malformed APP_URL and fall back to local origin
    }
  }
  return `http://localhost:${PORT}`;
}

function resolveAppBaseUrl(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return configured.replace(/\/+$/, '');
      }
    } catch {
      // Fall back to request headers below
    }
  }
  const forwardedProtoRaw = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim().toLowerCase();
  const proto =
    forwardedProtoRaw === 'https' || forwardedProtoRaw === 'http'
      ? forwardedProtoRaw
      : req.protocol === 'https'
        ? 'https'
        : 'http';
  const forwardedHostRaw = String(req.headers['x-forwarded-host'] || '').split(',')[0]?.trim();
  const fallbackHost = String(req.get('host') || '').trim();
  const hostPattern = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;
  const host = hostPattern.test(forwardedHostRaw)
    ? forwardedHostRaw
    : hostPattern.test(fallbackHost)
      ? fallbackHost
      : `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getRequestBaseUrl(req: express.Request): string {
  return resolveAppBaseUrl(req);
}

function buildCertPedigreeTree(
  animals: ReadonlyArray<Animal>,
  root?: Animal | null
) {
  if (!root) return undefined;
  const byId = new Map(animals.map((a) => [a.id, a]));
  const toRef = (a?: Animal | null) =>
    a
      ? {
          name: a.name,
          kNumber: a.kNumber || a.tempRef || null,
          regNumber: a.regNumber || null,
          grade: a.animalClass || null,
        }
      : null;

  const pick = (id: string | null | undefined, seen: Set<string>): Animal | null => {
    if (!id || seen.has(id)) return null;
    const found = byId.get(id);
    return found ?? null;
  };

  const s0 = new Set([root.id]);
  const sire = pick(root.sireId, s0);
  const dam = pick(root.damId, s0);

  const sSire = sire ? new Set([...s0, sire.id]) : s0;
  const ss = sire ? pick(sire.sireId, sSire) : null;
  const sd = sire ? pick(sire.damId, sSire) : null;

  const sDam = dam ? new Set([...s0, dam.id]) : s0;
  const ds = dam ? pick(dam.sireId, sDam) : null;
  const dd = dam ? pick(dam.damId, sDam) : null;

  const g3 = (parent: Animal | null, branch: Set<string>, field: 'sireId' | 'damId') => {
    if (!parent) return null;
    const next = new Set([...branch, parent.id]);
    return toRef(pick(parent[field], next));
  };

  return {
    sire: toRef(sire),
    dam: toRef(dam),
    ss: toRef(ss),
    sd: toRef(sd),
    ds: toRef(ds),
    dd: toRef(dd),
    sss: g3(ss, sSire, 'sireId'),
    ssd: g3(ss, sSire, 'damId'),
    sds: g3(sd, sSire, 'sireId'),
    sdd: g3(sd, sSire, 'damId'),
    dss: g3(ds, sDam, 'sireId'),
    dsd: g3(ds, sDam, 'damId'),
    dds: g3(dd, sDam, 'sireId'),
    ddd: g3(dd, sDam, 'damId'),
  };
}

function daysBetweenIso(startIso?: string | null, endIso?: string | null): number | null {
  if (!startIso || !endIso) return null;
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : null;
}

function buildCertLactationDetails(
  db: ReturnType<typeof readDb>,
  cert: Certificate
): CertLactationDetails | undefined {
  if (cert.type !== 'lactation') return undefined;
  const animal = db.animals.find((a) => a.id === cert.animalId);
  const allLacts = (db.lactations || [])
    .filter((l) => l.animalId === cert.animalId)
    .sort((a, b) => a.lactationNumber - b.lactationNumber);

  const currentLact =
    (cert.lactationId ? allLacts.find((l) => l.id === cert.lactationId) : undefined) ??
    allLacts.find((l) => l.lactationNumber === (cert.lactationNumber ?? 1));

  const prevLact = currentLact
    ? [...allLacts]
        .reverse()
        .find((l) => l.lactationNumber < currentLact.lactationNumber)
    : undefined;

  const calvingDate = currentLact?.calvingDate || cert.calvingDate || cert.issuedAt.slice(0, 10);
  const ageDays = daysBetweenIso(animal?.birthDate, calvingDate);
  const ageAtCalvingMonths = ageDays != null ? Math.round((ageDays / 30.4375) * 10) / 10 : null;
  const calvingIntervalDays = prevLact ? daysBetweenIso(prevLact.calvingDate, calvingDate) : null;

  const rawEntries = (db.milkEntries || [])
    .filter(
      (m) =>
        m.animalId === cert.animalId &&
        m.verified &&
        !m.flagged &&
        (currentLact ? m.lactationId === currentLact.id : true)
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const tim = computeLactationMetrics({
    calvingDate,
    endDate: currentLact?.endDate || null,
    referenceDate: cert.issuedAt,
    status: currentLact?.status || 'active',
    entries: rawEntries,
  });

  // Keep up to 10 crisp rows on A4 landscape; prioritize official/lab test days when truncating
  const MAX_ROWS = 10;
  let selectedDaily = tim.dailyTests;
  let testRowsTruncated = false;
  if (tim.dailyTests.length > MAX_ROWS) {
    testRowsTruncated = true;
    const withLab = tim.dailyTests.filter((d) => d.fatPct != null || d.proteinPct != null || d.hasOfficialLab);
    const withoutLab = tim.dailyTests.filter((d) => !(d.fatPct != null || d.proteinPct != null || d.hasOfficialLab));
    const picked = new Set<string>();
    for (const d of withLab.slice(-MAX_ROWS)) picked.add(d.date);
    if (picked.size < MAX_ROWS) {
      const rem = MAX_ROWS - picked.size;
      const step = Math.max(1, withoutLab.length / rem);
      for (let i = 0; i < rem; i++) {
        const idx = Math.min(withoutLab.length - 1, Math.floor(i * step));
        picked.add(withoutLab[idx].date);
      }
    }
    selectedDaily = tim.dailyTests.filter((d) => picked.has(d.date)).slice(0, MAX_ROWS);
  }

  const testRows: LactationTestRow[] = selectedDaily.map((d) => ({
    date: d.date,
    dim: d.dim,
    intervalDays: d.intervalDays,
    typeLabel: d.typeLabel,
    amKg: d.amKg,
    pmKg: d.pmKg,
    totalKg: d.totalKg,
    fatPct: d.fatPct,
    proteinPct: d.proteinPct,
    lactosePct: d.lactosePct,
    cellCountK: d.cellCountK,
    sampleRef: d.sampleRef,
  }));

  // Lifetime / Previous Lactations History (up to 4 most recent cycles) using real TIM calculation
  const historyRows: LactationHistoryRow[] = [...allLacts]
    .sort((a, b) => b.lactationNumber - a.lactationNumber)
    .slice(0, 4)
    .map((lact) => {
      const ents = (db.milkEntries || []).filter(
        (m) => m.animalId === cert.animalId && m.lactationId === lact.id && m.verified && !m.flagged
      );
      const isCurrent = Boolean(
        currentLact ? lact.id === currentLact.id : lact.lactationNumber === (cert.lactationNumber ?? 1)
      );
      const lTim = computeLactationMetrics({
        calvingDate: lact.calvingDate,
        endDate: lact.endDate || null,
        referenceDate: cert.issuedAt,
        status: lact.status,
        entries: ents,
      });
      return {
        lactationNumber: lact.lactationNumber,
        calvingDate: lact.calvingDate,
        endDate: lact.endDate || null,
        status: lact.status,
        dim: lTim.effectiveDimFor305 || (isCurrent ? cert.daysInMilk ?? 0 : 0),
        totalYieldKg: lTim.std305YieldKg > 0 ? lTim.std305YieldKg : isCurrent ? Number(cert.totalYield ?? 0) : 0,
        avgDailyKg: lTim.weightedAvgDailyKg > 0 ? lTim.weightedAvgDailyKg : isCurrent ? Number(cert.avgDailyYield ?? 0) : 0,
        avgFatPct: lTim.weightedFatPct,
        avgProteinPct: lTim.weightedProteinPct,
        verifiedCount: lTim.verifiedTestCount,
        isCurrent,
      };
    });

  return {
    endDate: currentLact?.endDate || null,
    startCode: currentLact?.startCode || null,
    terminationCode: currentLact?.terminationCode || null,
    recordingScheme: tim.recordingScheme,
    recordingSchemeLabel: tim.recordingSchemeLabel,
    calculationMethod: tim.calculationMethod,
    std305YieldKg: tim.std305YieldKg,
    isStandard305Complete: tim.isStandard305Complete,
    colostrumExcludedCount: tim.colostrumExcludedCount,
    labSamplesCount: tim.labSamplesCount,
    irregularIntervalsCount: tim.irregularIntervalsCount,
    complianceNote: tim.complianceNote,
    ageAtCalvingMonths,
    calvingIntervalDays,
    peakDailyYield: tim.peakDailyYieldKg,
    totalFatKg: tim.totalFatKg,
    totalProteinKg: tim.totalProteinKg,
    avgLactosePercent: tim.avgLactosePct,
    avgCellCountK: tim.avgCellCountK,
    totalVerifiedRecords: tim.verifiedTestCount || cert.verifiedRecordsCount || 0,
    testRowsTruncated,
    testRows,
    historyRows,
  };
}

function enrichCertificateWithLiveAnimalData(
  db: ReturnType<typeof readDb>,
  cert: Certificate,
  liveBaseUrl: string
) {
  const animal = db.animals.find((a) => a.id === cert.animalId);
  const breed = animal ? db.breeds.find((b) => b.id === animal.breedId) : undefined;
  const farm = db.farms.find((f) => f.id === (animal?.farmId || cert.farmId));
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const dam = animal?.damId ? db.animals.find((a) => a.id === animal.damId) : undefined;
  const sire = animal?.sireId ? db.animals.find((a) => a.id === animal.sireId) : undefined;
  const fallbackAddress = farmer || farm ? formatFarmerAddress(farmer, farm) : '';
  const qrPayload = buildPublicVerifyUrl(liveBaseUrl, cert.certNumber, cert.version);
  const pedigree = buildCertPedigreeTree(db.animals, animal);
  const lactationDetails = buildCertLactationDetails(db, cert);

  const liveSnapshot =
    cert.status === 'active' && animal
      ? {
          snapshotClass: animal.animalClass,
          snapshotKNumber: animal.kNumber || cert.snapshotKNumber,
          snapshotRegNumber: animal.regNumber ?? cert.snapshotRegNumber,
          snapshotBreedName: breed?.name || cert.snapshotBreedName,
          snapshotAnimalName: animal.name,
          snapshotEarTag: animal.earTag,
          snapshotFarmName: farm?.name || cert.snapshotFarmName,
          snapshotHerdNumber: farm?.herdNumber ?? null,
          snapshotSex: animal.sex,
          snapshotBirthDate: animal.birthDate,
          snapshotDamKNumber: dam?.kNumber ?? null,
          snapshotDamName: dam?.name ?? null,
          snapshotSireKNumber: sire?.kNumber ?? null,
          snapshotSireName: sire?.name ?? null,
          snapshotBreederName:
            animal.breederName || farmer?.fullName || cert.snapshotBreederName || cert.snapshotOwnerName,
          snapshotBreederAddress:
            animal.breederAddress || fallbackAddress || cert.snapshotBreederAddress,
          snapshotOwnerName: animal.currentOwnerName || farmer?.fullName || cert.snapshotOwnerName,
          snapshotOwnerAddress:
            animal.currentOwnerAddress || fallbackAddress || cert.snapshotOwnerAddress,
        }
      : {};

  return {
    ...cert,
    ...liveSnapshot,
    qrPayload,
    birthWeightKg: animal?.birthWeightKg ?? null,
    colourMarkings: animal?.colourMarkings || '',
    pedigree,
    lactationDetails,
  };
}

async function buildAndSaveCertPdf(db: ReturnType<typeof readDb>, cert: Certificate, baseUrl: string): Promise<string> {
  const enriched = enrichCertificateWithLiveAnimalData(db, cert, baseUrl);
  const farm = db.farms.find((f) => f.id === cert.farmId);
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const fallbackAddress = formatFarmerAddress(farmer, farm);

  if (enriched.type === 'lactation') {
    const saved = await saveLactationCertPdf({
      certNumber: enriched.certNumber,
      version: enriched.version,
      status: enriched.status,
      herdNumber: enriched.snapshotHerdNumber || farm?.herdNumber || farm?.name || '—',
      kNumber: enriched.snapshotKNumber,
      regName: enriched.snapshotAnimalName,
      earTag: enriched.snapshotEarTag,
      breed: enriched.snapshotBreedName,
      regNumber: enriched.snapshotRegNumber,
      grade: enriched.snapshotClass,
      birthDate: enriched.snapshotBirthDate || '',
      ownerName: enriched.snapshotOwnerName || farmer?.fullName || '—',
      sireName: enriched.snapshotSireName || undefined,
      sireKNumber: enriched.snapshotSireKNumber || undefined,
      damName: enriched.snapshotDamName || undefined,
      damKNumber: enriched.snapshotDamKNumber || undefined,
      pedigree: enriched.pedigree,
      lactationNumber: enriched.lactationNumber ?? 1,
      calvingDate: enriched.calvingDate ?? enriched.issuedAt.slice(0, 10),
      daysInMilk: enriched.daysInMilk ?? 0,
      totalYield: enriched.totalYield ?? 0,
      avgDailyYield: enriched.avgDailyYield ?? 0,
      avgFatPercent: enriched.avgFatPercent ?? null,
      avgProteinPercent: enriched.avgProteinPercent ?? null,
      verifiedRecordsCount: enriched.verifiedRecordsCount ?? 0,
      lactationDetails: enriched.lactationDetails,
      issuedAt: enriched.issuedAt,
      qrPayload: enriched.qrPayload,
    });
    return saved.fullPath;
  }

  const saved = await saveRegistrationCertPdf({
    certNumber: enriched.certNumber,
    version: enriched.version,
    status: enriched.status,
    herdNumber: enriched.snapshotHerdNumber || farm?.herdNumber || farm?.name || '—',
    kNumber: enriched.snapshotKNumber,
    regName: enriched.snapshotAnimalName,
    earTag: enriched.snapshotEarTag,
    sex: enriched.snapshotSex,
    breed: enriched.snapshotBreedName,
    regNumber: enriched.snapshotRegNumber,
    grade: enriched.snapshotClass,
    birthDate: enriched.snapshotBirthDate,
    birthWeightKg: enriched.birthWeightKg ?? null,
    colourMarkings: enriched.colourMarkings || '',
    sireName: enriched.snapshotSireName || 'Not recorded',
    sireKNumber: enriched.snapshotSireKNumber || '',
    damName: enriched.snapshotDamName || 'Not recorded',
    damKNumber: enriched.snapshotDamKNumber || '',
    pedigree: enriched.pedigree,
    breederName: enriched.snapshotBreederName || farmer?.fullName || '—',
    breederAddress: enriched.snapshotBreederAddress || fallbackAddress,
    currentOwnerName: enriched.snapshotOwnerName || farmer?.fullName || '—',
    currentOwnerAddress: enriched.snapshotOwnerAddress || fallbackAddress,
    issuedAt: enriched.issuedAt,
    qrPayload: enriched.qrPayload,
  });
  return saved.fullPath;
}

app.get('/api/certificates', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const liveBaseUrl = resolveAppBaseUrl(req);
  let db = readDb();
  const hasVerifiedMissingReg = db.animals.some(
    (a) =>
      a.status === 'verified' &&
      !db.certificates.some((c) => c.animalId === a.id && c.type === 'registration' && c.status === 'active')
  );
  if (hasVerifiedMissingReg) {
    await withDbLock((draft) => {
      ensureVerifiedAnimalsHaveCertificates(draft, liveBaseUrl);
    });
    db = readDb();
  }
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const typeFilter = String(req.query.type ?? 'all').toLowerCase();
  const purposeFilter = String(req.query.purpose ?? 'all').toLowerCase();
  const statusFilter = String(req.query.status ?? 'active').toLowerCase();

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : null;

  const enriched = db.certificates
    .filter((cert) => {
      if (ownedFarmIds !== null && !ownedFarmIds.includes(cert.farmId)) return false;
      return true;
    })
    .map((cert) => {
      const animal = db.animals.find((a) => a.id === cert.animalId);
      const breed = animal ? db.breeds.find((b) => b.id === animal.breedId) : undefined;
      const farm = db.farms.find((f) => f.id === (animal?.farmId || cert.farmId));
      const farmerUnlocked =
        user.role === 'farmer' ? isFarmerCertificateReleased(db, cert) : true;
      const breedPurpose =
        cert.type === 'lactation' ? 'dairy' : (breed?.purpose ?? 'dual');

      return {
        ...enrichCertificateWithLiveAnimalData(db, cert, liveBaseUrl),
        farmerUnlocked,
        breedPurpose,
        farmName: farm?.name || '',
        county: farm?.county || '',
        animalStatus: animal?.status || 'verified',
      };
    });

  const summary = {
    total: enriched.length,
    active: enriched.filter((c) => c.status === 'active').length,
    registration: enriched.filter((c) => c.type === 'registration' && c.status === 'active').length,
    lactation: enriched.filter((c) => c.type === 'lactation' && c.status === 'active').length,
    unlocked: enriched.filter((c) => c.farmerUnlocked && c.status === 'active').length,
    locked: enriched.filter((c) => !c.farmerUnlocked && c.status === 'active').length,
  };

  const filtered = enriched
    .filter((c) => {
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (purposeFilter !== 'all') {
        if (purposeFilter === 'lactation' && c.type !== 'lactation') return false;
        if (purposeFilter === 'dairy' && (c.type !== 'registration' || c.breedPurpose !== 'dairy')) return false;
        if (purposeFilter === 'beef' && (c.type !== 'registration' || c.breedPurpose !== 'beef')) return false;
        if (purposeFilter === 'dual' && (c.type !== 'registration' || c.breedPurpose !== 'both')) return false;
      }
      if (q) {
        const hay = [
          c.certNumber,
          c.snapshotKNumber,
          c.snapshotRegNumber,
          c.snapshotAnimalName,
          c.snapshotEarTag,
          c.snapshotBreedName,
          c.snapshotOwnerName,
          c.snapshotHerdNumber,
          c.farmName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  res.json({ certificates: filtered, summary });
});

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
    if (!isFarmerCertificateReleased(db, cert)) {
      res.status(402).json({
        error: 'Verified, awaiting payment. This certificate unlocks once the registration invoice is paid.',
      });
      return;
    }
  }
  const liveBaseUrl = resolveAppBaseUrl(req);
  res.json({
    certificate: enrichCertificateWithLiveAnimalData(db, cert, liveBaseUrl),
  });
});

app.get('/api/certificates/:id/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const certId = String(req.params.id);
  const mode = req.query.mode === 'print' ? 'print' : 'download';
  const db = readDb();
  const cert = db.certificates.find((c) => c.id === certId);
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
    if (!isFarmerCertificateReleased(db, cert)) {
      res.status(402).json({
        error: 'Verified, awaiting payment. This certificate unlocks once the registration invoice is paid.',
      });
      return;
    }
  }

  try {
    const baseUrl = getRequestBaseUrl(req);
    const pdfPath = await buildAndSaveCertPdf(db, cert, baseUrl);
    await withDbLock((draft) => {
      const target = draft.certificates.find((c) => c.id === certId);
      if (target) {
        logCertificateAccess(
          draft,
          target,
          mode,
          user,
          `${mode === 'print' ? 'Printed' : 'Downloaded'} PDF v${target.version}`
        );
      }
    });

    const downloadName = `${cert.certNumber}-v${cert.version}.pdf`.replace(/[^a-zA-Z0-9_.-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${mode === 'print' ? 'inline' : 'attachment'}; filename="${downloadName}"`
    );
    res.sendFile(pdfPath);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not generate certificate PDF.' });
  }
});

app.put('/api/certificates/:id', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const certId = String(req.params.id);
  const {
    snapshotAnimalName,
    snapshotEarTag,
    snapshotBreedName,
    snapshotOwnerName,
    snapshotOwnerAddress,
    note,
  } = req.body ?? {};
  try {
    const baseUrl = getRequestBaseUrl(req);
    const result = await withDbLock((draft) =>
      editCertificateWithVersioning(
        draft,
        certId,
        {
          snapshotAnimalName,
          snapshotEarTag,
          snapshotBreedName,
          snapshotOwnerName,
          snapshotOwnerAddress,
          note,
        },
        user,
        baseUrl
      )
    );
    // Regenerate PDFs outside lock (also marks superseded PDF cleanly if versioned)
    const freshDb = readDb();
    await buildAndSaveCertPdf(freshDb, result.certificate, baseUrl);
    if (result.supersededCertificate) {
      await buildAndSaveCertPdf(freshDb, result.supersededCertificate, baseUrl);
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update certificate.' });
  }
});

app.post('/api/certificates/:id/log', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const certId = String(req.params.id);
  const action = String(req.body?.action || 'view') as 'view' | 'print' | 'download';
  try {
    const entry = await withDbLock((draft) => {
      const cert = draft.certificates.find((c) => c.id === certId);
      if (!cert) return null;
      if (user.role === 'farmer') {
        const owned = getFarmerOwnedFarmIds(user.id);
        if (!owned.includes(cert.farmId) || !isFarmerCertificateReleased(draft, cert)) {
          throw new Error('Verified, awaiting payment. Certificate locked for farmer until paid.');
        }
      }
      return logCertificateAccess(
        draft,
        cert,
        action,
        user,
        req.body?.note ? String(req.body.note) : undefined
      );
    });
    if (!entry) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    res.json({ log: entry });
  } catch (err) {
    res.status(402).json({ error: err instanceof Error ? err.message : 'Certificate access denied.' });
  }
});

app.post('/api/certificates/lactation', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { animalId } = req.body ?? {};
  try {
    const baseUrl = getRequestBaseUrl(req);
    const cert = await withDbLock((draft) =>
      issueLactationCertificate(draft, String(animalId || ''), user, baseUrl)
    );
    await buildAndSaveCertPdf(readDb(), cert, baseUrl);
    res.status(201).json({ certificate: cert });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cannot issue lactation certificate.' });
  }
});

app.get('/api/animals/:id/details-sheet/pdf', requireAuth, async (req: AuthedRequest, res) => {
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
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const farm = db.farms.find((f) => f.id === animal.farmId);
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const breed = db.breeds.find((b) => b.id === animal.breedId);
  const dam = animal.damId ? db.animals.find((a) => a.id === animal.damId) : undefined;
  const sire = animal.sireId ? db.animals.find((a) => a.id === animal.sireId) : undefined;
  const activeCert = db.certificates.find(
    (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
  );
  const hideCertForFarmer =
    user.role === 'farmer' && activeCert && !isFarmerCertificateReleased(db, activeCert);

  try {
    const buf = await generateAnimalDetailsSheetPdfBuffer({
      herdNumber: farm?.herdNumber || '—',
      farmName: farm?.name || '—',
      county: farm?.county || '—',
      tempRef: animal.tempRef,
      kNumber: animal.kNumber || 'Pending verification',
      regNumber: animal.regNumber || 'Pending verification',
      name: animal.name,
      earTag: animal.earTag,
      breed: breed?.name || 'Unknown',
      sex: animal.sex === 'female' ? 'Female' : 'Male',
      birthDate: animal.birthDate,
      grade: animal.animalClass,
      status: animal.status,
      verificationRoute: animal.verificationRoute || '—',
      verifiedBy: animal.verifiedByName || animal.verifiedBy || '—',
      verifiedAt: animal.verifiedAt ? new Date(animal.verifiedAt).toLocaleDateString('en-GB') : '—',
      damDisplay: dam ? `${dam.name} (${dam.kNumber || dam.tempRef})` : 'Not recorded',
      sireDisplay: sire ? `${sire.name} (${sire.kNumber || sire.tempRef})` : 'Not recorded',
      breederName: animal.breederName || farmer?.fullName || '—',
      breederAddress: animal.breederAddress || formatFarmerAddress(farmer, farm),
      currentOwnerName: animal.currentOwnerName || farmer?.fullName || '—',
      currentOwnerAddress: animal.currentOwnerAddress || formatFarmerAddress(farmer, farm),
      birthWeightKg: animal.birthWeightKg != null ? `${animal.birthWeightKg} kg` : '—',
      colourMarkings: animal.colourMarkings || '—',
      notes: animal.notes || '—',
      certificateNumber: hideCertForFarmer ? 'Awaiting payment' : activeCert?.certNumber || 'Not issued',
      certificateStatus: hideCertForFarmer
        ? 'Verified, awaiting payment'
        : activeCert
        ? `${activeCert.status} (v${activeCert.version})`
        : '—',
    });
    const safeFile = `Animal-Details-${(animal.kNumber || animal.earTag || animal.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFile}"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not generate details sheet.' });
  }
});

// -----------------------------------------------------------------------------
// OWNERSHIP TRANSFERS & TRANSFER CERTIFICATE LETTER PDF
// -----------------------------------------------------------------------------

function sanitizeTransferForUser<T extends { transferFeeKes?: number | null }>(
  transfer: T,
  role: string
): T {
  if (role !== 'staff') return transfer;
  return {
    ...transfer,
    transferFeeKes: null,
  };
}

app.get(
  '/api/transfers',
  requireAuth,
  requireRoles('farmer', 'staff', 'ceo', 'it_admin', 'accountant'),
  (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = readDb();
    ensureAccountsConfig(db);
    const isFarmer = user.role === 'farmer';
    const isStaff = user.role === 'staff';
    const ownedFarmIds = isFarmer ? getFarmerOwnedFarmIds(user.id) : [];
    const myFarmer = isFarmer ? db.farmers.find((fm) => fm.userId === user.id) : undefined;

    const allTransfers = (db.transfers ?? []).map((t) => ({
      ...t,
      status: t.status ?? 'verified',
      paymentStatus:
        t.paymentStatus ?? ((t.transferFeeKes ?? 0) > 0 ? 'paid' : 'waived'),
    }));

    const transfers = isFarmer
      ? allTransfers.filter(
          (t) =>
            (myFarmer &&
              (t.previousOwnerFarmerId === myFarmer.id ||
                t.newOwnerFarmerId === myFarmer.id)) ||
            t.requestedBy === user.id
        )
      : allTransfers;

    const animals = db.animals
      .filter((a) => a.status === 'verified' && (!isFarmer || ownedFarmIds.includes(a.farmId)))
      .map((a) => {
        const farm = db.farms.find((f) => f.id === a.farmId);
        const breed = db.breeds.find((b) => b.id === a.breedId);
        const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
        return {
          id: a.id,
          name: a.name,
          kNumber: a.kNumber,
          earTag: a.earTag,
          regNumber: a.regNumber,
          sex: a.sex,
          animalClass: a.animalClass,
          breedName: breed?.name || 'Unknown',
          farmId: a.farmId,
          farmName: farm?.name || '—',
          herdNumber: farm?.herdNumber || '—',
          breederName: a.breederName || farmer?.fullName || '—',
          breederAddress: a.breederAddress || formatFarmerAddress(farmer, farm),
          currentOwnerName: a.currentOwnerName || farmer?.fullName || '—',
          currentOwnerAddress: a.currentOwnerAddress || formatFarmerAddress(farmer, farm),
        };
      });

    const activeTransferFee = resolveActiveFee(db.feeSchedule, { category: 'transfer' });
    res.json({
      transfers: transfers.map((t) => sanitizeTransferForUser(t, user.role)),
      animals,
      // Do not preload directory of other farmers/farms/herd numbers in transfer view
      farmers: [],
      farms: [],
      transferFeeKes: isStaff ? null : (activeTransferFee?.amountKes ?? 0),
      feeRedactedForRole: isStaff,
    });
  }
);

app.get(
  '/api/transfers/search-recipients',
  requireAuth,
  requireRoles('farmer', 'staff', 'ceo', 'it_admin'),
  (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = readDb();
    const query = String(req.query.q || '').trim();
    if (!query) {
      res.json({ recipients: [] });
      return;
    }

    const excludeFarmerIds: string[] = [];
    const excludeFarmIds: string[] = [];

    if (user.role === 'farmer') {
      const myFarmer = db.farmers.find((fm) => fm.userId === user.id);
      if (myFarmer) excludeFarmerIds.push(myFarmer.id);
      excludeFarmIds.push(...getFarmerOwnedFarmIds(user.id));
    }

    const sourceAnimalIdsRaw = String(req.query.sourceAnimalIds || '').trim();
    if (sourceAnimalIdsRaw) {
      const ids = sourceAnimalIdsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      for (const aid of ids) {
        const animal = db.animals.find((a) => a.id === aid);
        if (animal) {
          excludeFarmIds.push(animal.farmId);
          const farm = db.farms.find((f) => f.id === animal.farmId);
          if (farm) excludeFarmerIds.push(farm.farmerId);
        }
      }
    }

    const recipients = searchTransferRecipientFarms(
      db,
      query,
      excludeFarmerIds,
      excludeFarmIds
    );
    res.json({ recipients });
  }
);

app.post(
  '/api/transfers',
  requireAuth,
  requireRoles('farmer', 'staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    try {
      const { transfer, invoice } = await withDbLock((draft) =>
        requestOwnershipTransfer(draft, req.body ?? {}, user)
      );
      if (invoice) {
        const dbRef = readDb();
        const invFarm = dbRef.farms.find((f) => f.id === invoice.farmId);
        await saveInvoicePdf({
          invoiceNumber: invoice.invoiceNumber,
          status: invoice.status,
          issuedAt: invoice.issuedAt,
          dueDate: invoice.dueDate,
          farmerName: transfer.previousOwnerName,
          farmerEmail: invoice.emailedTo || 'info@klba.or.ke',
          postalAddress: transfer.previousOwnerAddress,
          farmName: invFarm?.name || transfer.previousOwnerName,
          herdNumber: invFarm?.herdNumber ?? null,
          county: invFarm?.county || '',
          lines: invoice.lines,
          totalKes: invoice.totalKes,
          paidKes: invoice.paidKes,
          creditedKes: invoice.creditedKes,
        });
      }
      res.status(201).json({
        transfer: sanitizeTransferForUser(transfer, user.role),
        invoice: user.role === 'staff' ? null : invoice,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer request failed.' });
    }
  }
);

app.post(
  '/api/transfers/:id/pay',
  requireAuth,
  requireRoles('farmer', 'staff', 'ceo', 'accountant'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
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

    let storedSlipFile: string | undefined;
    if (bankSlipData) {
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
      storedSlipFile = `slip-trf-${String(req.params.id)}-${Date.now()}${bankSlipData.ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, storedSlipFile), bankSlipData.buffer);
    }

    try {
      const out = await withDbLock((draft) =>
        payOwnershipTransferFee(
          draft,
          String(req.params.id),
          {
            method,
            reference: req.body?.reference ? String(req.body.reference) : undefined,
            bankSlipFile: storedSlipFile,
            bankSlipOriginalName: bankSlipData?.originalName,
            bankSlipMimeType: bankSlipData?.mimeType,
          },
          user
        )
      );

      const dbRef = readDb();
      const invFarm = dbRef.farms.find((f) => f.id === out.invoice.farmId);
      await saveInvoicePdf({
        invoiceNumber: out.invoice.invoiceNumber,
        status: out.invoice.status,
        issuedAt: out.invoice.issuedAt,
        dueDate: out.invoice.dueDate,
        farmerName: out.transfer.previousOwnerName,
        farmerEmail: out.invoice.emailedTo || 'info@klba.or.ke',
        postalAddress: out.transfer.previousOwnerAddress,
        farmName: invFarm?.name || out.transfer.previousOwnerName,
        herdNumber: invFarm?.herdNumber ?? null,
        county: invFarm?.county || '',
        lines: out.invoice.lines,
        totalKes: out.invoice.totalKes,
        paidKes: out.invoice.paidKes,
        creditedKes: out.invoice.creditedKes,
        paidAt: out.invoice.paidAt,
        paidMethod: out.invoice.paidMethod,
        paidReference: out.invoice.paidReference,
        receiptNumber: out.invoice.receiptNumber,
      });

      res.json({
        transfer: sanitizeTransferForUser(out.transfer, user.role),
        invoice: user.role === 'staff' ? null : out.invoice,
        receipt: user.role === 'staff' ? null : out.receipt,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer payment failed.' });
    }
  }
);

app.post(
  '/api/transfers/:id/verify',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    try {
      const { transfer, emailedRecipients } = await withDbLock((draft) =>
        verifyOwnershipTransfer(draft, String(req.params.id), user)
      );
      await saveTransferLetterPdf({
        letterNumber: transfer.letterNumber,
        transferDateFormatted: formatLetterDate(transfer.transferDate),
        newOwnerName: transfer.newOwnerName,
        newOwnerAddressLines: formatFarmerAddressLines(transfer.newOwnerAddress),
        breederName: transfer.breederName,
        breederAddress: transfer.breederAddress,
        animals: transfer.animals,
      });
      res.json({
        transfer: sanitizeTransferForUser(transfer, user.role),
        emailedRecipients,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer verification failed.' });
    }
  }
);

app.post(
  '/api/transfers/:id/reject',
  requireAuth,
  requireRoles('staff', 'ceo'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    try {
      const transfer = await withDbLock((draft) =>
        rejectOwnershipTransfer(draft, String(req.params.id), String(req.body?.reason || ''), user)
      );
      res.json({ transfer: sanitizeTransferForUser(transfer, user.role) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not reject ownership transfer.' });
    }
  }
);

app.get(
  '/api/transfers/:id/pdf',
  requireAuth,
  requireRoles('farmer', 'staff', 'ceo', 'it_admin'),
  async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = readDb();
    const transfer = (db.transfers ?? []).find((t) => t.id === req.params.id);
    if (!transfer) {
      res.status(404).json({ error: 'Transfer letter not found.' });
      return;
    }
    if (user.role === 'farmer') {
      const myFarmer = db.farmers.find((fm) => fm.userId === user.id);
      const isParty =
        (myFarmer &&
          (transfer.previousOwnerFarmerId === myFarmer.id ||
            transfer.newOwnerFarmerId === myFarmer.id)) ||
        transfer.requestedBy === user.id;
      if (!isParty) {
        res.status(403).json({ error: 'You do not have access to this transfer letter.' });
        return;
      }
    }
    if (transfer.status && transfer.status !== 'verified') {
      res.status(400).json({ error: 'Transfer Certificate Letter PDF is available only after verification.' });
      return;
    }
    try {
      let fullPath = getCertificateFilePath(transfer.pdfFile || `${transfer.letterNumber}.pdf`);
      if (!fs.existsSync(fullPath)) {
        const saved = await saveTransferLetterPdf({
          letterNumber: transfer.letterNumber,
          transferDateFormatted: formatLetterDate(transfer.transferDate),
          newOwnerName: transfer.newOwnerName,
          newOwnerAddressLines: formatFarmerAddressLines(transfer.newOwnerAddress),
          breederName: transfer.breederName,
          breederAddress: transfer.breederAddress,
          animals: transfer.animals,
        });
        fullPath = saved.fullPath;
      }
      const safeName = `${transfer.letterNumber}.pdf`.replace(/[^a-zA-Z0-9_.-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.sendFile(fullPath);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not serve transfer letter PDF.' });
    }
  }
);

// -----------------------------------------------------------------------------
// MILK RECORDING, LACTATIONS & LAB TEST DAYS (STRICT SERVER-SIDE ELIGIBILITY)
// -----------------------------------------------------------------------------

app.get('/api/milk/overview', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const isFarmer = user.role === 'farmer';
  const ownedFarmIds = isFarmer ? getFarmerOwnedFarmIds(user.id) : [];
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  const farmById = new Map(db.farms.map((f) => [f.id, f]));

  // Beef animals NEVER appear in milk screens
  const visibleFarms = isFarmer
    ? db.farms.filter((f) => ownedFarmIds.includes(f.id))
    : db.farms;
  const visibleFarmIds = new Set(visibleFarms.map((f) => f.id));

  const dairyAnimals = db.animals
    .filter((a) => visibleFarmIds.has(a.farmId) && isDairyBreed(breedById.get(a.breedId)))
    .map((a) => {
      const breed = breedById.get(a.breedId)!;
      const farm = farmById.get(a.farmId);
      const elig = checkAnimalMilkEligibility(db, a, isFarmer ? ownedFarmIds : undefined);
      const lactations = db.lactations
        .filter((l) => l.animalId === a.id)
        .sort((x, y) => y.lactationNumber - x.lactationNumber);
      const activeLactation = lactations.find((l) => l.status === 'active') ?? null;
      const animalEntries = db.milkEntries.filter((m) => m.animalId === a.id);
      const verifiedCount = activeLactation
        ? animalEntries.filter((m) => m.lactationId === activeLactation.id && m.verified && !m.flagged).length
        : 0;
      const cert = db.certificates.find(
        (c) => c.animalId === a.id && c.type === 'lactation' && c.status === 'active'
      ) ?? null;
      return {
        ...a,
        breedName: breed.name,
        breedPurpose: breed.purpose,
        farmName: farm?.name || '—',
        herdNumber: farm?.herdNumber || '—',
        county: farm?.county || '—',
        milkEligible: elig.eligible,
        milkIneligibleReasons: elig.reasons,
        activeLactation,
        lactations,
        verifiedMilkCount: verifiedCount,
        lactationCert: cert,
      };
    });

  const dairyAnimalIds = new Set(dairyAnimals.map((a) => a.id));
  const isRecorderOnly =
    user.role === 'staff' &&
    userHasSpecialization(user, 'milk_recorder') &&
    !userHasSpecialization(user, 'recording_officer') &&
    !userHasSpecialization(user, 'lab_staff');

  const milkEntries = db.milkEntries
    .filter((m) => {
      if (!dairyAnimalIds.has(m.animalId)) return false;
      if (isFarmer) return ownedFarmIds.includes(m.farmId);
      if (isRecorderOnly) {
        const f = farmById.get(m.farmId);
        return matchesRegion(user.region, f?.county);
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const dairyFarms = visibleFarms.filter((f) =>
    dairyAnimals.some((a) => a.farmId === f.id)
  );

  res.json({
    hasDairyAnimals: dairyAnimals.length > 0,
    minLactationVerifiedRecords: db.settings.minLactationVerifiedRecords ?? 5,
    dairyFarms,
    dairyAnimals,
    eligibleAnimals: dairyAnimals.filter((a) => a.milkEligible),
    milkEntries,
    labTestDays: (db.labTestDays ?? []).filter((td) =>
      isFarmer ? ownedFarmIds.includes(td.farmId) : true
    ),
  });
});

app.post('/api/milk/entries', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'accountant' || user.role === 'it_admin') {
    res.status(403).json({ error: 'Only farmers, milk recorders, or CEO can record milk entries.' });
    return;
  }
  const { animalId, date, morningYield, eveningYield, notes, clientSubmissionId } = req.body ?? {};
  try {
    const out = await withDbLock((draft) =>
      createMilkEntryWithRules(
        draft,
        {
          animalId: String(animalId || ''),
          date: String(date || ''),
          morningYield,
          eveningYield,
          notes: notes !== undefined ? String(notes) : '',
          clientSubmissionId: clientSubmissionId ? String(clientSubmissionId) : undefined,
        },
        user,
        {
          actorFarmIds: user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : undefined,
        }
      )
    );
    res.status(out.duplicate ? 200 : 201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Milk entry rejected.' });
  }
});

app.put('/api/milk/entries/:id', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { morningYield, eveningYield, date, notes, reason } = req.body ?? {};
  try {
    const entry = await withDbLock((draft) =>
      editMilkEntryWithReason(
        draft,
        String(req.params.id),
        {
          morningYield: Number(morningYield),
          eveningYield: Number(eveningYield),
          date: date ? String(date) : undefined,
          notes: notes !== undefined ? String(notes) : undefined,
          reason: String(reason || ''),
        },
        user
      )
    );
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update milk entry.' });
  }
});

app.post('/api/milk/entries/:id/verify', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const entry = await withDbLock((draft) => {
      const item = draft.milkEntries.find((m) => m.id === req.params.id);
      if (!item) throw new Error('Milk entry not found.');
      item.verified = true;
      item.flagged = false;
      item.flagReason = undefined;
      item.verifiedBy = user.id;
      item.verifiedByName = user.name;
      item.verifiedAt = new Date().toISOString();
      appendAudit(draft, user, 'MILK_RECORD_VERIFIED', 'milk_entry', item.id, { verified: false }, { verified: true });
      return item;
    });
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not verify entry.' });
  }
});

app.post('/api/milk/entries/:id/flag', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const entry = await withDbLock((draft) => {
      const item = draft.milkEntries.find((m) => m.id === req.params.id);
      if (!item) throw new Error('Milk entry not found.');
      item.flagged = true;
      item.verified = false;
      item.flagReason = String(req.body?.reason || 'Requires milk recorder follow-up.');
      appendAudit(draft, user, 'MILK_RECORD_FLAGGED', 'milk_entry', item.id, { flagged: false }, { flagged: true, reason: item.flagReason });
      return item;
    });
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not flag entry.' });
  }
});

app.post('/api/milk/entries/:id/lab', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const {
    fatPercent,
    proteinPercent,
    cellCount,
    lactose,
    sampleNumber,
    amYield,
    pmYield,
    daysYield,
    testGroup,
    testDayType,
  } = req.body ?? {};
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
  try {
    const entry = await withDbLock((draft) => {
      const item = draft.milkEntries.find((m) => m.id === req.params.id);
      if (!item) throw new Error('Milk entry not found.');
      const am = amYield !== undefined && amYield !== '' ? Number(amYield) : item.morningYield;
      const pm = pmYield !== undefined && pmYield !== '' ? Number(pmYield) : item.eveningYield;
      const effectiveDaysYield =
        daysYield !== undefined && daysYield !== '' && Number(daysYield) > 0
          ? Number(daysYield)
          : Math.round((am + pm) * 100) / 100 || item.totalYield;
      const fatKg = Math.round(((effectiveDaysYield * Number(fatPercent)) / 100) * 1000) / 1000;
      const proteinKg = Math.round(((effectiveDaysYield * Number(proteinPercent)) / 100) * 1000) / 1000;
      item.labResult = {
        testDayType: testDayType ? String(testDayType) : 'official',
        amYield: am,
        pmYield: pm,
        daysYield: effectiveDaysYield,
        fatPercent: Number(fatPercent),
        fatKg,
        proteinPercent: Number(proteinPercent),
        proteinKg,
        cellCount: Number(cellCount),
        lactose: Number(lactose),
        sampleNumber: String(sampleNumber).trim(),
        testGroup: testGroup ? String(testGroup).trim() : undefined,
        recordedBy: user.id,
        recordedByName: user.name,
        recordedAt: new Date().toISOString(),
      };
      appendAudit(draft, user, 'LAB_RESULT_RECORDED', 'milk_entry', item.id, null, {
        sampleNumber: item.labResult.sampleNumber,
        fatPercent: item.labResult.fatPercent,
        fatKg,
        proteinPercent: item.labResult.proteinPercent,
        proteinKg,
      });
      return item;
    });
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not save lab result.' });
  }
});

app.post('/api/milk/lab-test-days', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const out = await withDbLock((draft) => recordLabTestDayBatch(draft, req.body ?? {}, user));
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not record test day.' });
  }
});

app.post('/api/milk/lactations', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const lactation = await withDbLock((draft) => openLactationRecord(draft, req.body ?? {}, user));
    res.status(201).json({ lactation });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not open lactation.' });
  }
});

app.post('/api/milk/lactations/:id/end', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const lactation = await withDbLock((draft) =>
      endLactationRecord(draft, String(req.params.id), req.body ?? {}, user)
    );
    res.json({ lactation });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not end lactation.' });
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

function persistReceiptPdfSafely(
  db: ReturnType<typeof readDb>,
  receipt: ReturnType<typeof readDb>['receipts'][number]
) {
  const farm = db.farms.find((f) => f.id === receipt.farmId);
  const farmer = farm ? db.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const inv = db.invoices.find((i) => i.id === receipt.invoiceId);
  const postalLine = farmer?.postalAddress
    ? `P.O. Box ${farmer.postalAddress.poBox}, ${farmer.postalAddress.town} ${farmer.postalAddress.postalCode}`.trim()
    : undefined;
  return saveReceiptPdf({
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
  }).catch(() => undefined);
}

// Read endpoint for Accountant, CEO, read-only IT Admin (to check for errors), and own-farm Farmers. Staff get 403.
app.get('/api/accounts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'staff') {
    res.status(403).json({
      error: 'Accounts and funds are not accessible to staff. You will receive payment confirmation notifications to continue processing.',
    });
    return;
  }
  const db = readDb();
  ensureAccountsConfig(db);
  const isFarmer = user.role === 'farmer';
  const isCeo = user.role === 'ceo';
  const ownedFarmIds = isFarmer ? getFarmerOwnedFarmIds(user.id) : [];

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
    ? db.creditNotes.filter((c) => ownedFarmIds.includes(c.farmId))
    : db.creditNotes;
  const farms = isFarmer ? db.farms.filter((f) => ownedFarmIds.includes(f.id)) : db.farms;
  const farmers = isFarmer
    ? db.farmers.filter((fm) => fm.userId === user.id)
    : db.farmers;
  const animals = isFarmer
    ? db.animals.filter((a) => ownedFarmIds.includes(a.farmId))
    : db.animals;

  const accountsFeed = isCeo ? db.auditLog.filter(isAccountsAuditEntry).slice(0, 100) : [];

  res.json({
    canEdit: canWriteAccounts(user.role),
    feeSchedule: db.feeSchedule,
    invoices,
    payments,
    receipts,
    creditNotes,
    farms: farms.map((f) => ({ id: f.id, name: f.name, county: f.county, herdNumber: f.herdNumber ?? null, farmerId: f.farmerId })),
    farmers: farmers.map((fm) => ({ id: fm.id, fullName: fm.fullName, email: fm.email })),
    animals: animals.map((a) => ({
      id: a.id,
      name: a.name,
      kNumber: a.kNumber,
      animalClass: a.animalClass,
      farmId: a.farmId,
      certificateReleased: Boolean(a.certificateReleased),
      certificateReleasedOverride: Boolean(a.certificateReleasedOverride),
      certificateReleasedOverrideByName: a.certificateReleasedOverrideByName,
      certificateReleasedOverrideReason: a.certificateReleasedOverrideReason,
    })),
    accountsFeed,
  });
});

// Farmer Home summary (strictly scoped to own farms)
app.get('/api/farmer/home', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  ensureAccountsConfig(db);
  res.json(buildFarmerHomeSummary(db, user.id));
});

// Farmer read-only Pay Now action for their own unpaid invoices (idempotent; cannot edit invoice amounts)
app.post('/api/farmer/invoices/:id/pay', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role !== 'farmer') {
    res.status(403).json({ error: 'Use the accounts payment endpoint for staff payment entry.' });
    return;
  }
  const invoiceId = String(req.params.id);
  const { method, reference, idempotencyKey } = req.body ?? {};
  const payMethod: 'mpesa' | 'card' = method === 'card' ? 'card' : 'mpesa';
  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      const ownedFarmIds = getFarmerOwnedFarmIds(user.id);
      const inv = draft.invoices.find((i) => i.id === invoiceId || i.invoiceNumber === invoiceId);
      if (!inv) {
        const err = new Error('Invoice not found.');
        (err as Error & { status?: number }).status = 404;
        throw err;
      }
      if (!ownedFarmIds.includes(inv.farmId)) {
        const err = new Error('Access denied. You can only pay invoices for your own farm.');
        (err as Error & { status?: number }).status = 403;
        throw err;
      }
      if (inv.status === 'paid' || inv.status === 'cancelled') {
        const err = new Error(`This invoice is already ${inv.status}.`);
        (err as Error & { status?: number }).status = 400;
        throw err;
      }
      const balance = Math.max(0, inv.totalKes - inv.paidKes - (inv.creditedKes || 0));
      if (balance <= 0) {
        const err = new Error('No balance remaining on this invoice.');
        (err as Error & { status?: number }).status = 400;
        throw err;
      }
      const paidRef = reference || `${payMethod.toUpperCase()}-${Date.now().toString().slice(-6)}`;
      const paidRes = recordInvoicePayment(
        draft,
        inv.id,
        {
          method: payMethod,
          reference: paidRef,
          amountKes: balance,
          idempotencyKey: idempotencyKey || `farmer-pay-${inv.id}-${Date.now()}`,
          confirmImmediately: true,
        },
        user
      );
      const nowIso = new Date().toISOString();
      paidRes.invoice.paidAt = nowIso;
      paidRes.invoice.paidMethod = payMethod;
      paidRes.invoice.paidReference = paidRef;
      paidRes.invoice.receiptNumber = paidRes.receipt?.receiptNumber;
      const farmer = draft.farmers.find((fm) => fm.id === paidRes.invoice.farmerId) ?? null;
      if (!paidRes.duplicate && farmer) {
        queuePaidInvoiceEmail(draft, paidRes.invoice, paidRes.receipt, farmer, nowIso);
      }
      const farm = draft.farms.find((f) => f.id === paidRes.invoice.farmId) ?? null;
      return { ...paidRes, farmer, farm };
    });

    if (out.receipt) {
      await persistReceiptPdfSafely(readDb(), out.receipt);
    }

    // Regenerate official PAID invoice PDF with PAID stamp & payment details
    if (out.invoice && out.farm && out.farmer) {
      const postalLine = out.farmer.postalAddress
        ? `P.O. Box ${out.farmer.postalAddress.poBox}, ${out.farmer.postalAddress.town} ${out.farmer.postalAddress.postalCode}`.trim()
        : undefined;
      await saveInvoicePdf({
        invoiceNumber: out.invoice.invoiceNumber,
        status: out.invoice.status,
        issuedAt: out.invoice.issuedAt,
        dueDate: out.invoice.dueDate,
        farmerName: out.farmer.fullName,
        farmerEmail: out.invoice.emailedTo || out.farmer.email,
        postalAddress: postalLine,
        farmName: out.farm.name,
        herdNumber: out.farm.herdNumber ?? null,
        county: out.farm.county,
        lines: out.invoice.lines,
        totalKes: out.invoice.totalKes,
        paidKes: out.invoice.paidKes,
        creditedKes: out.invoice.creditedKes,
        paidAt: out.invoice.paidAt,
        paidMethod: out.invoice.paidMethod,
        paidReference: out.invoice.paidReference,
        receiptNumber: out.invoice.receiptNumber,
        registrationBatchId: out.invoice.registrationBatchId,
      }).catch(() => undefined);
    }

    res.status(out.duplicate ? 200 : 201).json({
      duplicate: out.duplicate,
      invoice: out.invoice,
      payment: out.payment,
      receipt: out.receipt,
    });
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Payment failed.' });
  }
});

// Farmer batch Pay All action: settles all unpaid invoices from the SAME registrationBatchId together
app.post('/api/farmer/batches/pay', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role !== 'farmer') {
    res.status(403).json({ error: 'Only farmers can pay registration batches here.' });
    return;
  }
  const { batchId, invoiceIds, method, reference, idempotencyKey } = req.body ?? {};
  const payMethod: 'mpesa' | 'card' = method === 'card' ? 'card' : 'mpesa';
  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      const ownedFarmIds = getFarmerOwnedFarmIds(user.id);
      const resPay = payFarmerBatch(
        draft,
        {
          batchId: typeof batchId === 'string' ? batchId : undefined,
          invoiceIds: Array.isArray(invoiceIds) ? invoiceIds : undefined,
          method: payMethod,
          reference: typeof reference === 'string' ? reference : undefined,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
        },
        user,
        ownedFarmIds
      );
      const farm = draft.farms.find((f) => f.id === resPay.invoice.farmId) ?? null;
      return { ...resPay, farm };
    });

    if (out.receipt) {
      await persistReceiptPdfSafely(readDb(), out.receipt);
    }

    if (out.invoice && out.farm && out.farmer) {
      const postalLine = out.farmer.postalAddress
        ? `P.O. Box ${out.farmer.postalAddress.poBox}, ${out.farmer.postalAddress.town} ${out.farmer.postalAddress.postalCode}`.trim()
        : undefined;
      await saveInvoicePdf({
        invoiceNumber: out.invoice.invoiceNumber,
        status: out.invoice.status,
        issuedAt: out.invoice.issuedAt,
        dueDate: out.invoice.dueDate,
        farmerName: out.farmer.fullName,
        farmerEmail: out.invoice.emailedTo || out.farmer.email,
        postalAddress: postalLine,
        farmName: out.farm.name,
        herdNumber: out.farm.herdNumber ?? null,
        county: out.farm.county,
        lines: out.invoice.lines,
        totalKes: out.invoice.totalKes,
        paidKes: out.invoice.paidKes,
        creditedKes: out.invoice.creditedKes,
        paidAt: out.invoice.paidAt,
        paidMethod: out.invoice.paidMethod,
        paidReference: out.invoice.paidReference,
        receiptNumber: out.invoice.receiptNumber,
        registrationBatchId: out.invoice.registrationBatchId,
      }).catch(() => undefined);
    }

    res.status(out.duplicate ? 200 : 201).json({
      duplicate: out.duplicate,
      invoice: out.invoice,
      coveredInvoices: out.coveredInvoices,
      payment: out.payment,
      receipt: out.receipt,
    });
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Batch payment failed.' });
  }
});

// Blanket guard ensuring ANY POST/PUT/PATCH/DELETE under /api/accounts is rejected with 403 for IT admin, staff, farmer
app.all('/api/accounts/*', requireAuth, (req: AuthedRequest, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  enforceAccountsWriteAccess(req, res, next);
});

// Explicit immutability rules: issued invoices can never be edited or deleted
const rejectInvoiceMutation = (_req: AuthedRequest, res: Response) => {
  res.status(403).json({
    error: 'Issued invoices cannot be edited or deleted. Issue a credit note (CN series) instead.',
  });
};
app.put('/api/accounts/invoices/:id', requireAuth, enforceAccountsWriteAccess, rejectInvoiceMutation);
app.patch('/api/accounts/invoices/:id', requireAuth, enforceAccountsWriteAccess, rejectInvoiceMutation);
app.delete('/api/accounts/invoices/:id', requireAuth, enforceAccountsWriteAccess, rejectInvoiceMutation);

// Create a new price table entry (preserves history by closing matching active row)
app.post('/api/accounts/fees', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const fee = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      const created = createPriceItem(draft, req.body ?? {}, user);
      recordChangeReview(draft, user, {
        entityType: 'price',
        entityId: created.id,
        summary: `Added price item ${created.label} (${created.code}): KES ${created.amountKes.toLocaleString()}`,
        oldValue: null,
        newValue: { code: created.code, label: created.label, amountKes: created.amountKes },
        riskLevel: 'high',
      });
      return created;
    });
    res.status(201).json({ fee });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create price.' });
  }
});

// Update a price table entry while keeping the old price row in history
app.put('/api/accounts/fees/:id', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      const updated = updatePriceWithHistory(draft, String(req.params.id), req.body ?? {}, user);
      recordChangeReview(draft, user, {
        entityType: 'price',
        entityId: updated.newItem.id,
        summary: `Updated price ${updated.newItem.label}: KES ${updated.oldItem.amountKes.toLocaleString()} → KES ${updated.newItem.amountKes.toLocaleString()}`,
        oldValue: { amountKes: updated.oldItem.amountKes, label: updated.oldItem.label },
        newValue: { amountKes: updated.newItem.amountKes, label: updated.newItem.label },
        riskLevel: 'high',
      });
      return updated;
    });
    res.json({ fee: out.newItem, archivedFee: out.oldItem });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
  }
});

app.delete('/api/accounts/fees/:id', requireAuth, enforceAccountsWriteAccess, (_req, res) => {
  res.status(403).json({ error: 'Prices cannot be deleted because historical rates must be preserved.' });
});

// Download official KLBA letterhead invoice PDF (Bearer auth + farm isolation for farmers)
app.get('/api/accounts/invoices/:id/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'staff') {
    res.status(403).json({ error: 'Accounts and invoices are not accessible to staff.' });
    return;
  }
  const db = readDb();
  ensureAccountsConfig(db);
  const inv = db.invoices.find(
    (i) => i.id === req.params.id || i.invoiceNumber === req.params.id
  );
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(inv.farmId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const farm = db.farms.find((f) => f.id === inv.farmId);
  const farmer = db.farmers.find((fm) => fm.id === inv.farmerId);
  const postalLine = farmer?.postalAddress
    ? `P.O. Box ${farmer.postalAddress.poBox}, ${farmer.postalAddress.town} ${farmer.postalAddress.postalCode}`.trim()
    : undefined;

  try {
    const saved = await saveInvoicePdf({
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      issuedAt: inv.issuedAt,
      dueDate: inv.dueDate,
      farmerName: farmer?.fullName || inv.farmerName || 'KLBA Member',
      farmerEmail: inv.emailedTo || farmer?.email || '',
      postalAddress: postalLine,
      farmName: farm?.name || 'Registered Farm',
      herdNumber: farm?.herdNumber ?? null,
      county: farm?.county || '',
      lines: inv.lines,
      totalKes: inv.totalKes,
      paidKes: inv.paidKes,
      creditedKes: inv.creditedKes,
      paidAt: inv.paidAt,
      paidMethod: inv.paidMethod,
      paidReference: inv.paidReference,
      receiptNumber: inv.receiptNumber,
      registrationBatchId: inv.registrationBatchId,
    });
    const safePath = getInvoicePdfPath(saved.fileName);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${saved.fileName}"`);
    res.sendFile(safePath);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate invoice PDF.' });
  }
});

// Record payment (idempotent by idempotencyKey, supports mpesa, card, bank slip upload)
app.post('/api/accounts/invoices/:id/payments', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const {
    method,
    reference,
    amountKes,
    idempotencyKey,
    bankSlipDataUrl,
    bankSlipName,
    confirmImmediately,
  } = req.body ?? {};

  let storedSlipFile: string | undefined;
  let storedSlipMime: string | undefined;
  let originalSlipName: string | undefined;
  if (method === 'bank' && bankSlipDataUrl) {
    const parsed = validateBankSlipDataUrl(String(bankSlipDataUrl), String(bankSlipName || 'bank-slip.pdf'));
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error || 'Invalid bank slip file.' });
      return;
    }
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    storedSlipFile = `slip-inv-${String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}${parsed.meta.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, storedSlipFile);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, parsed.buffer);
    storedSlipMime = parsed.meta.mimeType;
    originalSlipName = parsed.safeOriginalName;
  }

  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      return recordInvoicePayment(
        draft,
        String(req.params.id),
        {
          method: method === 'bank' ? 'bank' : method === 'card' ? 'card' : 'mpesa',
          reference,
          amountKes,
          idempotencyKey,
          bankSlipFile: storedSlipFile,
          bankSlipOriginalName: originalSlipName,
          bankSlipMimeType: storedSlipMime,
          confirmImmediately:
            method === 'bank' ? (confirmImmediately === true ? true : bankSlipDataUrl ? false : true) : true,
        },
        user
      );
    });

    if (out.receipt) {
      await persistReceiptPdfSafely(readDb(), out.receipt);
    }

    res.status(out.duplicate ? 200 : 201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment recording failed.' });
  }
});

// Accountant/CEO confirms a pending bank slip upload
app.post('/api/accounts/payments/:id/confirm', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      return confirmBankSlipPayment(draft, String(req.params.id), user);
    });
    await persistReceiptPdfSafely(readDb(), out.receipt);
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Bank slip confirmation failed.' });
  }
});

// Download uploaded bank slip attached to an invoice payment
app.get('/api/accounts/payments/:id/bank-slip', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  if (user.role === 'staff') {
    res.status(403).json({ error: 'Accounts and bank slips are not accessible to staff.' });
    return;
  }
  const db = readDb();
  const payment = db.payments.find((p) => p.id === req.params.id);
  if (!payment || !payment.bankSlipFile) {
    res.status(404).json({ error: 'Bank slip not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!owned.includes(payment.farmId)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }
  const safeName = path.basename(payment.bankSlipFile);
  const fullPath = path.resolve(UPLOADS_DIR, safeName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Bank slip file is missing.' });
    return;
  }
  res.setHeader('Content-Type', payment.bankSlipMimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.sendFile(fullPath);
});

app.post('/api/accounts/payments/:id/reverse', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const reason = String(req.body?.reason || 'Payment reversed by Accounts');
  try {
    const out = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      const result = reversePaymentWithLock(draft, String(req.params.id), reason, user);
      if (user.role !== 'ceo') {
        pushCeoAlert(
          draft,
          'Accounts Alert: Payment Reversed',
          `${user.name} reversed payment ${result.payment.reference || result.payment.id} (KES ${result.payment.amountKes.toLocaleString()}). Reason: ${reason}`,
          'accounts',
          result.payment.id
        );
      }
      return result;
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
      ensureAccountsConfig(draft);
      const result = issueCreditNote(draft, String(req.params.id), { amountKes, reason }, user);
      if (user.role !== 'ceo') {
        pushCeoAlert(
          draft,
          `Accounts Alert: Credit Note ${result.creditNote.creditNoteNumber}`,
          `${user.name} issued credit note for KES ${result.creditNote.amountKes.toLocaleString()} on invoice ${result.invoice.invoiceNumber}.`,
          'accounts',
          result.creditNote.id
        );
      }
      return result;
    });
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Credit note failed.' });
  }
});

app.post('/api/accounts/invoices/:id/cancel', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const reason = String(req.body?.reason || 'Cancelled by Accounts').trim();
  try {
    const inv = await withDbLock((draft) => {
      const target = draft.invoices.find((i) => i.id === req.params.id);
      if (!target) throw new Error('Invoice not found.');
      if (target.paidKes > 0) {
        throw new Error('Cannot cancel an invoice that has payments recorded. Reverse payment or issue a credit note.');
      }
      const prev = target.status;
      target.status = 'cancelled';
      appendAudit(draft, user, 'INVOICE_CANCELLED', 'invoice', target.id, { status: prev }, {
        invoiceNumber: target.invoiceNumber,
        status: 'cancelled',
        reason,
      });
      if (user.role !== 'ceo') {
        pushCeoAlert(
          draft,
          `Accounts Alert: Invoice ${target.invoiceNumber} Cancelled`,
          `${user.name} cancelled invoice ${target.invoiceNumber}. Reason: ${reason}`,
          'accounts',
          target.id
        );
      }
      return target;
    });
    res.json({ invoice: inv });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cancel failed.' });
  }
});

// Accountant/CEO override for animal certificateReleased payment lock
app.post('/api/accounts/animals/:id/certificate-release', requireAuth, enforceAccountsWriteAccess, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const released = Boolean(req.body?.released);
  const reason = String(req.body?.reason || 'Manual override').trim();
  try {
    const animal = await withDbLock((draft) => {
      ensureAccountsConfig(draft);
      return overrideCertificateRelease(draft, String(req.params.id), released, reason, user);
    });
    res.json({ animal });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Override failed.' });
  }
});

// Reports: Accountant & CEO (full access + export) and IT Admin (read-only inspection). Staff blocked.
app.get('/api/accounts/reports/daily-payments', requireAuth, requireRoles('accountant', 'ceo', 'it_admin'), (req, res) => {
  const db = readDb();
  ensureAccountsConfig(db);
  const dateFilter = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;
  res.json(buildDailyPaymentsReport(db, dateFilter));
});

app.get('/api/accounts/reports/unpaid', requireAuth, requireRoles('accountant', 'ceo', 'it_admin'), (_req, res) => {
  const db = readDb();
  ensureAccountsConfig(db);
  res.json(buildUnpaidReport(db));
});

app.get('/api/accounts/reports/:type/export.csv', requireAuth, requireRoles('accountant', 'ceo'), (req, res) => {
  const db = readDb();
  ensureAccountsConfig(db);
  const reportType = String(req.params.type);
  if (reportType === 'daily-payments') {
    const dateFilter = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;
    const report = buildDailyPaymentsReport(db, dateFilter);
    const csv = buildCsvDocument(
      ['Date', 'Receipt No.', 'Invoice No.', 'Farmer', 'Farm', 'Method', 'Reference', 'Amount (KES)'],
      report.rows.map((r) => [r.date, r.receiptNumber, r.invoiceNumber, r.farmerName, r.farmName, r.method, r.reference, r.amountKes])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="klba-daily-payments-${dateFilter || 'all'}.csv"`);
    res.send(csv);
    return;
  }
  if (reportType === 'unpaid') {
    const report = buildUnpaidReport(db);
    const csv = buildCsvDocument(
      ['Invoice No.', 'Farmer', 'Farm', 'Animal', 'K Number', 'Class', 'Total (KES)', 'Paid (KES)', 'Balance (KES)', 'Status', 'Issued', 'Due Date'],
      report.rows.map((r) => [r.invoiceNumber, r.farmerName, r.farmName, r.animalName, r.kNumber, r.animalClass, r.totalKes, r.paidKes, r.balanceKes, r.status, r.issuedAt, r.dueDate])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="klba-unpaid-invoices.csv"');
    res.send(csv);
    return;
  }
  res.status(404).json({ error: 'Unknown report type.' });
});

app.get('/api/accounts/reports/:type/export.pdf', requireAuth, requireRoles('accountant', 'ceo'), async (req, res) => {
  const db = readDb();
  ensureAccountsConfig(db);
  const reportType = String(req.params.type);
  const generatedAt = new Date().toISOString();
  try {
    if (reportType === 'daily-payments') {
      const dateFilter = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;
      const report = buildDailyPaymentsReport(db, dateFilter);
      const buf = await generateAccountsReportPdfBuffer({
        title: 'DAILY PAYMENTS REPORT',
        subtitle: dateFilter ? `Date: ${dateFilter}` : 'All completed payments',
        generatedAt,
        summaryLine: `Transactions: ${report.count}  |  Total Collected: KES ${report.totalKes.toLocaleString()}  |  M-Pesa: KES ${(report.byMethod.mpesa ?? 0).toLocaleString()}  |  Card: KES ${(report.byMethod.card ?? 0).toLocaleString()}  |  Bank: KES ${(report.byMethod.bank ?? 0).toLocaleString()}`,
        headers: ['Date', 'Receipt', 'Invoice', 'Farmer', 'Method', 'Reference', 'Amount (KES)'],
        rows: report.rows.map((r) => [r.date, r.receiptNumber, r.invoiceNumber, r.farmerName, r.method, r.reference, r.amountKes.toLocaleString()]),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="klba-daily-payments-${dateFilter || 'all'}.pdf"`);
      res.send(buf);
      return;
    }
    if (reportType === 'unpaid') {
      const report = buildUnpaidReport(db);
      const buf = await generateAccountsReportPdfBuffer({
        title: 'UNPAID & OVERDUE INVOICES REPORT',
        subtitle: `As of ${generatedAt.slice(0, 10)}`,
        generatedAt,
        summaryLine: `Open Invoices: ${report.rows.length}  |  Overdue: ${report.overdueCount}  |  Total Outstanding: KES ${report.totalOutstandingKes.toLocaleString()}`,
        headers: ['Invoice', 'Farmer', 'Animal', 'K No.', 'Class', 'Balance (KES)', 'Due Date', 'Status'],
        rows: report.rows.map((r) => [r.invoiceNumber, r.farmerName, r.animalName, r.kNumber, r.animalClass, r.balanceKes.toLocaleString(), r.dueDate, r.status.toUpperCase()]),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="klba-unpaid-invoices.pdf"');
      res.send(buf);
      return;
    }
    res.status(404).json({ error: 'Unknown report type.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'PDF export failed.' });
  }
});

// CEO-only feed of every accounts change
app.get('/api/accounts/change-feed', requireAuth, requireRoles('ceo'), (_req, res) => {
  const db = readDb();
  res.json({ entries: db.auditLog.filter(isAccountsAuditEntry).slice(0, 200) });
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
    recordChangeReview(draft, user, {
      entityType: 'class_rule',
      entityId: newRule.id,
      summary: `Created rule ${breedGroup} (${damClass} × ${sireClass}) → ${resultingClass} (v${newRule.version})`,
      oldValue: null,
      newValue: { breedGroup, damClass, sireClass, resultingClass, version: newRule.version },
      riskLevel: 'high',
    });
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
      const review = recordChangeReview(draft, user, {
        entityType: 'class_rule',
        entityId: newRule.id,
        summary: `Updated ${oldRule.breedGroup} (${oldRule.damClass} × ${oldRule.sireClass}): ${oldRule.resultingClass} → ${resultingClass} (v${nextVersion})`,
        oldValue,
        newValue,
        riskLevel: 'high',
      });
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

app.get('/api/learn', requireAuth, (_req: AuthedRequest, res) => {
  const db = readDb();
  res.json({
    pages: getRichLearnPages(db),
    breeds: db.breeds,
    gradingOverview: buildGradingOverviewLearnPage(db),
  });
});

app.get('/api/learn/:id/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const db = readDb();
  const page =
    req.params.id === 'lp-grading-overview' || req.params.id === 'grading-overview'
      ? buildGradingOverviewLearnPage(db)
      : getRichLearnPages(db).find(
          (p) => p.id === req.params.id || p.breedId === req.params.id
        );
  if (!page) {
    res.status(404).json({ error: 'Learn page not found.' });
    return;
  }
  try {
    const pdfBuf = await generateLearnPagePdfBuffer(page);
    const safeSlug = page.breedName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="KLBA-Learn-${safeSlug}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate PDF guide.' });
  }
});

app.put('/api/learn/:id', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { title, summary, gradingNotes, upgradePath, verificationSteps, inspectorChecklist, imageUrl } = req.body ?? {};
  const page = await withDbLock((draft) => {
    const p = draft.learnPages.find((item) => item.id === req.params.id);
    if (!p) throw new Error('Learn page not found.');
    const oldVal = {
      title: p.title,
      summary: p.summary,
      gradingNotes: p.gradingNotes,
      upgradePath: p.upgradePath,
      verificationSteps: p.verificationSteps ?? '',
      inspectorChecklist: p.inspectorChecklist ?? '',
      imageUrl: p.imageUrl ?? '',
    };
    if (title !== undefined) p.title = String(title);
    if (summary !== undefined) p.summary = String(summary);
    if (gradingNotes !== undefined) p.gradingNotes = String(gradingNotes);
    if (upgradePath !== undefined) p.upgradePath = String(upgradePath);
    if (verificationSteps !== undefined) p.verificationSteps = String(verificationSteps);
    if (inspectorChecklist !== undefined) p.inspectorChecklist = String(inspectorChecklist);
    if (imageUrl !== undefined) {
      const cleaned = String(imageUrl).trim();
      if (!cleaned || cleaned.startsWith('/') || cleaned.startsWith('https://')) {
        p.imageUrl = cleaned || undefined;
      }
    }
    p.updatedAt = new Date().toISOString();
    p.updatedBy = user.id;
    const newVal = {
      title: p.title,
      summary: p.summary,
      gradingNotes: p.gradingNotes,
      upgradePath: p.upgradePath,
      verificationSteps: p.verificationSteps ?? '',
      inspectorChecklist: p.inspectorChecklist ?? '',
      imageUrl: p.imageUrl ?? '',
    };
    recordChangeReview(draft, user, {
      entityType: 'learn_page',
      entityId: p.id,
      summary: `Updated Learn page "${p.title}"`,
      oldValue: oldVal,
      newValue: newVal,
      riskLevel: 'normal',
    });
    appendAudit(draft, user, 'LEARN_PAGE_UPDATED', 'learn_page', p.id, oldVal, newVal);
    return p;
  });
  res.json({ page });
});

app.put('/api/admin/settings', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { minLactationVerifiedRecords, syncIntervalSeconds, dataSaverDefault } = req.body ?? {};
  const out = await withDbLock((draft) => {
    const oldVal = {
      minLactationVerifiedRecords: draft.settings.minLactationVerifiedRecords,
      syncIntervalSeconds: draft.settings.syncIntervalSeconds,
      dataSaverDefault: Boolean(draft.settings.dataSaverDefault),
    };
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
    const newVal = {
      minLactationVerifiedRecords: draft.settings.minLactationVerifiedRecords,
      syncIntervalSeconds: draft.settings.syncIntervalSeconds,
      dataSaverDefault: Boolean(draft.settings.dataSaverDefault),
    };
    draft.changeReviews.unshift({
      id: makeId('rev'),
      entityType: 'setting',
      entityId: 'system_settings',
      summary: `Updated system settings (min lactation: ${oldVal.minLactationVerifiedRecords} → ${newVal.minLactationVerifiedRecords}, sync: ${oldVal.syncIntervalSeconds}s → ${newVal.syncIntervalSeconds}s)`,
      madeBy: user.id,
      madeByName: user.name,
      madeAt: draft.settings.updatedAt,
      oldValue: oldVal,
      newValue: newVal,
      riskLevel: newVal.minLactationVerifiedRecords < oldVal.minLactationVerifiedRecords ? 'high' : 'normal',
      status: user.role === 'ceo' ? 'approved' : 'pending',
    });
    appendAudit(draft, user, 'SETTINGS_UPDATED', 'settings', 'system_settings', oldVal, newVal);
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
    const reason = String(req.body?.reason || req.body?.note || '').trim();
    const out = await withDbLock((draft) =>
      rollbackChangeReview(draft, user, String(req.params.id), reason || 'Rolled back by CEO.')
    );
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
  }
});

// IT Admin Overview (settings, breeds, class rules, learn pages, notification rules, reviews)
app.get('/api/admin/overview', requireAuth, requireRoles('it_admin', 'ceo'), (req: AuthedRequest, res) => {
  const db = readDb();
  const rules = ensureNotificationRules(db);
  res.json({
    breeds: db.breeds,
    classRules: db.classRules,
    learnPages: db.learnPages,
    settings: { ...db.settings, notificationRules: rules },
    changeReviews: db.changeReviews,
    users: filterUsersForViewer(db.users, req.currentUser!.role),
  });
});

// -----------------------------------------------------------------------------
// OFFICE MYSQL PUSH SYNC (SERVER-TO-SERVER API KEY + ADMIN SETUP/STATUS)
// -----------------------------------------------------------------------------

app.get('/api/sync/mysql/health', (req, res) => {
  const auth = verifyOfficeSyncAuth(
    req.headers.authorization,
    typeof req.headers['x-sync-key'] === 'string' ? req.headers['x-sync-key'] : undefined
  );
  if (!auth.ok) {
    res.status(auth.status).json({ ok: false, error: auth.error });
    return;
  }
  const db = readDb();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    status: 'ready',
    lastSyncAt: db.officeSync?.lastSyncAt ?? null,
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/sync/mysql', async (req, res) => {
  const auth = verifyOfficeSyncAuth(
    req.headers.authorization,
    typeof req.headers['x-sync-key'] === 'string' ? req.headers['x-sync-key'] : undefined
  );
  if (!auth.ok) {
    res.status(auth.status).json({ ok: false, error: auth.error });
    return;
  }
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as OfficeSyncBatchInput;
  const hasAnyArray =
    Array.isArray(body.farmers) ||
    Array.isArray(body.farms) ||
    Array.isArray(body.animals) ||
    Array.isArray(body.milkEntries);
  if (!hasAnyArray) {
    res.status(400).json({
      ok: false,
      error: 'Provide at least one array: farmers, farms, animals, or milkEntries.',
    });
    return;
  }
  try {
    const baseUrl = resolveAppBaseUrl(req);
    const result = await withDbLock((draft) => applyOfficeSyncBatch(draft, body, baseUrl));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      runId: result.run.id,
      receivedAt: result.run.receivedAt,
      durationMs: result.run.durationMs,
      summary: result.run.summary,
      errorCount: result.run.errorCount,
      errors: result.errors.slice(0, 50),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to process office MySQL sync batch.',
    });
  }
});

app.get(
  '/api/admin/office-sync/status',
  requireAuth,
  requireRoles('it_admin', 'ceo'),
  (req: AuthedRequest, res) => {
    const db = readDb();
    res.setHeader('Cache-Control', 'no-store');
    res.json(getOfficeSyncStatus(db, resolveAppBaseUrl(req)));
  }
);

app.get(
  '/api/admin/office-sync/script',
  requireAuth,
  requireRoles('it_admin', 'ceo'),
  (req: AuthedRequest, res) => {
    const fileType = req.query.file === 'env' ? 'env' : 'script';
    res.setHeader('Cache-Control', 'no-store');
    if (fileType === 'env') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename=".env.mysql.example"');
      res.send(buildMysqlEnvTemplate(resolveAppBaseUrl(req)));
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="klba-mysql-sync.mjs"');
    res.send(buildMysqlSyncScript());
  }
);

app.put('/api/admin/notification-rules', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const incoming = req.body?.rules;
  if (!Array.isArray(incoming)) {
    res.status(400).json({ error: 'rules array is required.' });
    return;
  }
  const out = await withDbLock((draft) => {
    const oldRules = ensureNotificationRules(draft).map((r) => ({ ...r, channels: [...r.channels], recipientRoles: [...r.recipientRoles] }));
    const cleaned = incoming.map((raw) => ({
      id: String(raw.id || makeId('nr')),
      eventKey: String(raw.eventKey || ''),
      label: String(raw.label || 'Notification Rule'),
      enabled: Boolean(raw.enabled),
      channels: (Array.isArray(raw.channels) ? raw.channels : ['in_app']).filter((c: string) =>
        ['in_app', 'email', 'sms'].includes(c)
      ) as Array<'in_app' | 'email' | 'sms'>,
      recipientRoles: (Array.isArray(raw.recipientRoles) ? raw.recipientRoles : ['ceo']).filter((r: string) =>
        ['farmer', 'staff', 'accountant', 'it_admin', 'ceo'].includes(r)
      ) as UserRole[],
      highRisk: Boolean(raw.highRisk),
    }));
    draft.settings.notificationRules = cleaned;
    draft.settings.updatedAt = new Date().toISOString();
    draft.settings.updatedBy = user.id;
    recordChangeReview(draft, user, {
      entityType: 'notification_rules',
      entityId: 'notification_rules',
      summary: `Updated ${cleaned.length} notification rules`,
      oldValue: { rules: oldRules },
      newValue: { rules: cleaned },
      riskLevel: cleaned.some((r) => r.highRisk && !r.enabled) ? 'high' : 'normal',
    });
    appendAudit(draft, user, 'NOTIFICATION_RULES_UPDATED', 'settings', 'notification_rules', { rules: oldRules }, { rules: cleaned });
    return cleaned;
  });
  res.json({ rules: out });
});

app.get('/api/ceo/dashboard', requireAuth, requireRoles('ceo', 'it_admin'), (_req, res) => {
  const db = readDb();
  ensureAccountsConfig(db);
  res.json(computeCeoDashboard(db));
});

app.get('/api/ceo/change-reviews', requireAuth, requireRoles('ceo', 'it_admin'), (req, res) => {
  const db = readDb();
  const status = String(req.query.status || 'all').toLowerCase();
  const risk = String(req.query.riskLevel || 'all').toLowerCase();
  const reviews = db.changeReviews.filter((r) => {
    if (status !== 'all' && r.status !== status) return false;
    if (risk !== 'all' && (r.riskLevel || 'normal') !== risk) return false;
    return true;
  });
  res.json({ reviews, pendingCount: db.changeReviews.filter((r) => r.status === 'pending').length });
});

app.get('/api/admin/workers', requireAuth, requireRoles('it_admin', 'ceo'), (req, res) => {
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  res.json(
    computeWorkerPerformance(db, {
      role: q.role,
      region: q.region,
      dateFrom: q.dateFrom,
      dateTo: q.dateTo,
    })
  );
});

app.get('/api/admin/workers/export.:format', requireAuth, requireRoles('it_admin', 'ceo'), async (req, res) => {
  const format = String(req.params.format || '').toLowerCase();
  if (format !== 'csv' && format !== 'pdf') {
    res.status(400).json({ error: 'Format must be csv or pdf.' });
    return;
  }
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const report = buildPrebuiltReport(db, 'staff-performance', {
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
  });
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.fileNameBase}.csv"`);
    res.send(reportToCsv(report));
    return;
  }
  const pdf = await reportToPdfBuffer(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${report.fileNameBase}.pdf"`);
  res.send(pdf);
});

app.get('/api/admin/workers/:id', requireAuth, requireRoles('it_admin', 'ceo'), (req, res) => {
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const profile = buildWorkerProfile(db, String(req.params.id), {
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
  });
  if (!profile) {
    res.status(404).json({ error: 'Worker not found.' });
    return;
  }
  res.json(profile);
});

const VALID_REPORT_KEYS: PrebuiltReportKey[] = [
  'registrations',
  'revenue',
  'unpaid-invoices',
  'milk-by-farm',
  'staff-performance',
  'audit-trail',
];

app.get('/api/reports/:reportKey', requireAuth, requireRoles('it_admin', 'ceo'), (req, res) => {
  const key = String(req.params.reportKey) as PrebuiltReportKey;
  if (!VALID_REPORT_KEYS.includes(key)) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  res.json(buildPrebuiltReport(db, key, { dateFrom: q.dateFrom, dateTo: q.dateTo }));
});

app.get('/api/reports/:reportKey/export.:format', requireAuth, requireRoles('it_admin', 'ceo'), async (req, res) => {
  const key = String(req.params.reportKey) as PrebuiltReportKey;
  const format = String(req.params.format || '').toLowerCase();
  if (!VALID_REPORT_KEYS.includes(key)) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (format !== 'csv' && format !== 'pdf') {
    res.status(400).json({ error: 'Format must be csv or pdf.' });
    return;
  }
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const report = buildPrebuiltReport(db, key, { dateFrom: q.dateFrom, dateTo: q.dateTo });
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.fileNameBase}.csv"`);
    res.send(reportToCsv(report));
    return;
  }
  const pdf = await reportToPdfBuffer(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${report.fileNameBase}.pdf"`);
  res.send(pdf);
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

app.get('/api/admin/users', requireAuth, requireRoles('it_admin', 'ceo'), (req: AuthedRequest, res) => {
  const db = readDb();
  res.json({ users: filterUsersForViewer(db.users, req.currentUser!.role) });
});

app.post('/api/admin/users', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const { name, email, phone, role, specializations, region, password } = req.body ?? {};
  const validRoles: UserRole[] = ['staff', 'accountant', 'it_admin', 'ceo'];

  if (!name?.trim() || !email?.trim() || !phone?.trim() || !region?.trim()) {
    res.status(400).json({ error: 'Name, email, phone, and region are required.' });
    return;
  }
  if (role === 'farmer') {
    res.status(403).json({
      error: 'IT Admin can only create staff and employee accounts. Farmers register through self-service.',
    });
    return;
  }
  if (!validRoles.includes(role)) {
    res.status(400).json({ error: 'Select a valid employee role.' });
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
  const validRoles: UserRole[] = ['staff', 'accountant', 'it_admin', 'ceo'];

  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      if (!isEmployeeRole(target.role)) {
        const err = new Error(
          'IT Admin can only view and manage staff and employee accounts. Farmer accounts are only accessible via Account Deletion Requests.'
        ) as Error & { status?: number };
        err.status = 403;
        throw err;
      }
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
      syncUserProfileReferences(draft, target, oldValue.name);

      if (role !== undefined) {
        if (!validRoles.includes(role)) {
          throw new Error('Select a valid employee role.');
        }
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

      if (oldValue.role !== newValue.role) {
        recordChangeReview(draft, actor, {
          entityType: 'user',
          entityId: target.id,
          summary: `Changed role for ${target.name}: ${oldValue.role} → ${newValue.role}`,
          oldValue,
          newValue,
          riskLevel: 'high',
        });
      }
      appendAudit(draft, actor, 'USER_UPDATED', 'users', target.id, oldValue, newValue);
      return sanitizeUser(target);
    });
    res.json({ user: updated });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
  }
});

app.post('/api/admin/users/:id/deactivate', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      if (!canItAdminAccessUser(draft, target, true)) {
        const err = new Error(
          'IT Admin cannot manage regular farmer accounts. Only farmers with an active account deletion request are visible.'
        ) as Error & { status?: number };
        err.status = 403;
        throw err;
      }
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
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not deactivate user.' });
  }
});

app.post('/api/admin/users/:id/reactivate', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  try {
    const updated = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      if (!canItAdminAccessUser(draft, target, false)) {
        const err = new Error(
          'IT Admin can only reactivate staff and employee accounts.'
        ) as Error & { status?: number };
        err.status = 403;
        throw err;
      }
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
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not reactivate user.' });
  }
});

app.post('/api/admin/users/:id/reset-password', requireAuth, requireRoles('it_admin'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const targetId = String(req.params.id);
  const requestedPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

  if (requestedPassword && requestedPassword.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const temporaryPassword =
    requestedPassword || `KLBA-${crypto.randomBytes(6).toString('base64url').slice(0, 8)}`;

  try {
    const out = await withDbLock((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (!target) throw new Error('User not found.');
      if (!isEmployeeRole(target.role)) {
        const err = new Error(
          'IT Admin can only reset passwords for staff and employee accounts. Farmers must use the email reset code flow.'
        ) as Error & { status?: number };
        err.status = 403;
        throw err;
      }

      const nowIso = new Date().toISOString();
      target.passwordHash = hashPassword(temporaryPassword);
      target.failedLoginAttempts = 0;
      target.lockedUntil = null;
      revokeAllUserSessions(target.id);

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: target.email,
        subject: 'Your KLBA staff password was reset by IT Admin',
        body: `Hello ${target.name},\n\nYour KLBA staff account password was reset by ${actor.name} on ${nowIso.slice(0, 10)}. Please sign in using your new temporary password provided by IT Admin and change it from My Profile.\n\nKenya Livestock Breeders Association`,
        status: 'queued',
        createdAt: nowIso,
      });

      recordChangeReview(draft, actor, {
        entityType: 'user',
        entityId: target.id,
        summary: `IT Admin reset password for staff member: ${target.name} (${target.email})`,
        oldValue: { sessionsActive: true },
        newValue: { passwordResetAt: nowIso, sessionsRevoked: true, resetBy: actor.name },
        riskLevel: 'high',
      });

      appendAudit(draft, actor, 'STAFF_PASSWORD_RESET_BY_ADMIN', 'users', target.id, null, {
        resetAt: nowIso,
        targetEmail: target.email,
        targetRole: target.role,
        sessionsRevoked: true,
      });

      return {
        user: sanitizeUser(target),
        email: target.email,
        temporaryPassword,
      };
    });

    res.json({ ok: true, ...out });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 400;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not reset password.' });
  }
});

// -----------------------------------------------------------------------------
// AUTOMATED FARMER ACCOUNT DELETION REQUESTS
// - Farmers submit/view/cancel their own deletion request.
// - IT Admin automatically sees ONLY farmers who requested deletion (not regular farmers).
// - Scheduler automatically processes overdue requests every 60s and on read.
// -----------------------------------------------------------------------------

app.get('/api/profile/deletion-request', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  const requests = (db.accountDeletionRequests ?? [])
    .filter((r) => r.userId === user.id)
    .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
  res.json({ request: requests[0] ?? null });
});

app.post('/api/profile/deletion-request', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const { reason, confirmation } = req.body ?? {};
  try {
    const created = await withDbLock((draft) =>
      submitFarmerAccountDeletionRequest(draft, user, {
        reason: String(reason ?? ''),
        confirmation: String(confirmation ?? ''),
      })
    );
    res.status(201).json({ request: created });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not submit deletion request.',
    });
  }
});

app.delete('/api/profile/deletion-request', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  try {
    const cancelled = await withDbLock((draft) => {
      const pending = (draft.accountDeletionRequests ?? []).find(
        (r) => r.userId === user.id && r.status === 'pending'
      );
      if (!pending) throw new Error('No pending account deletion request found.');
      return cancelFarmerDeletionRequest(
        draft,
        sanitizeUser(user),
        pending.id,
        'Cancelled by farmer.',
        revokeAllUserSessions
      );
    });
    res.json({ request: cancelled });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not cancel deletion request.',
    });
  }
});

app.get('/api/admin/deletion-requests', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  // Automatically process any overdue deletion requests before returning the list
  await withDbLock((draft) => {
    processDueAccountDeletions(draft, revokeAllUserSessions);
  });
  const db = readDb();
  const requests = listAccountDeletionRequests(db, status);
  const pendingCount = (db.accountDeletionRequests ?? []).filter((r) => r.status === 'pending').length;
  res.json({ requests, pendingCount });
});

app.post('/api/admin/deletion-requests/:id/process', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const requestId = String(req.params.id);
  try {
    const completed = await withDbLock((draft) =>
      completeAccountDeletion(
        draft,
        requestId,
        { id: actor.id, name: actor.name, role: actor.role },
        revokeAllUserSessions
      )
    );
    res.json({ request: completed });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not process deletion request.',
    });
  }
});

app.post('/api/admin/deletion-requests/:id/cancel', requireAuth, requireRoles('it_admin', 'ceo'), async (req: AuthedRequest, res) => {
  const actor = req.currentUser!;
  const requestId = String(req.params.id);
  const reason = String(req.body?.reason ?? '').trim();
  try {
    const cancelled = await withDbLock((draft) =>
      cancelFarmerDeletionRequest(
        draft,
        sanitizeUser(actor),
        requestId,
        reason || `Cancelled by ${actor.name}.`,
        revokeAllUserSessions
      )
    );
    res.json({ request: cancelled });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not cancel deletion request.',
    });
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
    ensureAccountsConfig(draft);
    const oldAmt = draft.settings.farmRegistrationFeeKes;
    const activeFarmFee = resolveActiveFee(draft.feeSchedule, { category: 'farm_registration' });
    if (activeFarmFee) {
      updatePriceWithHistory(draft, activeFarmFee.id, { amountKes: rounded }, user);
    } else {
      draft.settings.farmRegistrationFeeKes = rounded;
    }
    draft.settings.updatedAt = new Date().toISOString();
    draft.settings.updatedBy = user.id;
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
    .filter((n) => canUserSeeNotification(n, user))
    .slice(0, 30)
    .map((n) => ({
      ...sanitizeNotificationForUser(n, user),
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
// STAFF TOOLS (ALERT CENTRE, SEARCH, BREED TOTALS, ANALYTICS, EXPORTS & PDF)
// -----------------------------------------------------------------------------

app.get('/api/staff-tools/alerts', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), (req: AuthedRequest, res) => {
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const result = queryAlertCentre(db, req.currentUser!, {
    type: q.type,
    region: q.region,
    age: q.age,
    search: q.search,
    page: q.page,
    pageSize: q.pageSize,
  });
  res.json(result);
});

app.post('/api/staff-tools/alerts/read', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const alertId = String(req.body?.alertId || '').trim();
  if (!alertId || alertId.length > 160) {
    res.status(400).json({ error: 'Valid alertId is required.' });
    return;
  }
  await withDbLock((draft) => {
    let existing = draft.notifications.find(
      (n) => n.entityType === 'alert_centre_read' && n.entityId === alertId
    );
    if (!existing) {
      const marker = {
        id: `acr-${crypto.randomUUID()}`,
        recipientRole: user.role,
        title: 'Alert centre read marker',
        message: '',
        entityType: 'alert_centre_read',
        entityId: alertId,
        createdAt: new Date().toISOString(),
        readBy: [user.id],
      };
      draft.notifications.push(marker);
    } else if (!existing.readBy.includes(user.id)) {
      existing.readBy.push(user.id);
    }
  });
  res.json({ ok: true, alertId });
});

app.get('/api/staff-tools/farms', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), (req: AuthedRequest, res) => {
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const result = queryFarmsServerSide(db, {
    q: q.q,
    county: q.county,
    status: q.status,
    page: q.page,
    pageSize: q.pageSize,
  });
  res.json(result);
});

app.get('/api/staff-tools/animals', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), (req: AuthedRequest, res) => {
  const db = readDb();
  const q = req.query as Record<string, string | undefined>;
  const result = queryAnimalsServerSide(db, {
    q: q.q,
    breedId: q.breedId,
    animalClass: q.animalClass,
    sex: q.sex,
    species: q.species,
    farmId: q.farmId,
    county: q.county,
    status: q.status,
    year: q.year,
    earTag: q.earTag,
    kNumber: q.kNumber,
    regNumber: q.regNumber,
    page: q.page,
    pageSize: q.pageSize,
  });
  res.json(result);
});

app.get('/api/staff-tools/breed-totals', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), (req: AuthedRequest, res) => {
  const db = readDb();
  const rawPurpose = String(req.query.purpose || 'all').toLowerCase();
  const purpose = (['all', 'dairy', 'beef', 'both', 'unknown'].includes(rawPurpose)
    ? rawPurpose
    : 'all') as 'all' | 'dairy' | 'beef' | 'both' | 'unknown';
  res.json(computeBreedTotals(db, purpose));
});

app.get('/api/staff-tools/analytics', requireAuth, requireRoles('staff', 'ceo', 'it_admin'), (req: AuthedRequest, res) => {
  const db = readDb();
  const rawGran = String(req.query.granularity || 'month').toLowerCase();
  const granularity = (['week', 'month', 'year'].includes(rawGran)
    ? rawGran
    : 'month') as 'week' | 'month' | 'year';
  const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
  const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
  res.json(computeAnalytics(db, { granularity, dateFrom, dateTo }));
});

app.get('/api/farms/:id/animals/export', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const db = readDb();
  const farm = db.farms.find((f) => f.id === farmId);
  if (!farm) {
    res.status(404).json({ error: 'Farm not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!canAccessFarmRecord(user.role, owned, farm.id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  } else if (!['staff', 'ceo', 'it_admin', 'accountant'].includes(user.role)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const { fileName, csv } = buildFarmAnimalsCsv(db, farm.id);
  const safeFile = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFile}"`);
  res.send(csv);
});

app.get('/api/farms/:id/details-sheet/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const farmId = String(req.params.id);
  const db = readDb();
  const farm = db.farms.find((f) => f.id === farmId);
  if (!farm) {
    res.status(404).json({ error: 'Farm not found.' });
    return;
  }
  if (user.role === 'farmer') {
    const owned = getFarmerOwnedFarmIds(user.id);
    if (!canAccessFarmRecord(user.role, owned, farm.id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  } else if (!['staff', 'ceo', 'it_admin', 'accountant'].includes(user.role)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const farmer = db.farmers.find((fm) => fm.id === farm.farmerId) ?? null;
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  const animals = db.animals.filter((a) => a.farmId === farm.id);
  try {
    const pdfBuf = await generateFarmDetailsSheetPdfBuffer({
      herdNumber: farm.herdNumber || 'Pending',
      farmName: farm.name,
      status: farm.status || (farm.verified ? 'verified' : 'draft'),
      county: farm.county || '—',
      subCounty: farm.subCounty || '—',
      ward: farm.ward || '—',
      physicalLocation: farm.physicalLocation || '—',
      sizeAcres: farm.sizeAcres ? String(farm.sizeAcres) : '—',
      speciesKept: farm.speciesKept?.length ? farm.speciesKept.join(', ') : '—',
      productionType: farm.productionType || '—',
      ownerName: farmer?.fullName || '—',
      ownerIdOrReg: farmer?.nationalIdOrReg || '—',
      ownerPhone: farmer?.phone || '—',
      ownerEmail: farmer?.email || '—',
      ownerAddress: farmer ? formatFarmerAddress(farmer, farm) : '—',
      verifiedBy: farm.verifiedByName || '—',
      verifiedAt: farm.verifiedAt ? new Date(farm.verifiedAt).toLocaleDateString('en-KE') : '—',
      totalAnimals: animals.length,
      verifiedAnimals: animals.filter((a) => a.status === 'verified').length,
      animalsSummary: animals.map((a) => ({
        kNumber: a.kNumber || a.tempRef || '—',
        name: a.name,
        breed: breedById.get(a.breedId)?.name || 'Unknown',
        sex: a.sex,
        grade: a.animalClass,
        status: a.status,
      })),
    });
    const safeHerd = (farm.herdNumber || farm.name).replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Farm-Details-${safeHerd}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate farm sheet PDF.' });
  }
});

// -----------------------------------------------------------------------------
// BORAN-ONLY BIRTH NOTIFICATIONS & OFFICIAL CONFIRMATION LETTERS
// -----------------------------------------------------------------------------

app.get('/api/birth-notifications/eligible', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  ensureBirthNotificationsConfig(db);

  const boranBreed = findBoranBreed(db.breeds);
  if (!boranBreed) {
    res.status(500).json({ error: 'Boran breed configuration not found in catalog.' });
    return;
  }

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  const farms = db.farms
    .filter((f) => (user.role === 'farmer' ? ownedFarmIds.includes(f.id) : true))
    .map((f) => ({
      id: f.id,
      name: f.name,
      herdNumber: f.herdNumber || 'Pending',
      county: f.county || '',
      verified: Boolean(f.verified),
      status: f.status || (f.verified ? 'verified' : 'draft'),
    }));

  // Privacy guard: do NOT return full lists of Boran dams/sires here.
  // Farmers must search by K No., Reg. No., ear tag, or name via /api/birth-notifications/search-parents.
  res.json({
    boranBreed: {
      id: boranBreed.id,
      name: boranBreed.name,
      code: boranBreed.code,
      species: boranBreed.species,
    },
    farms,
  });
});

app.get('/api/birth-notifications/search-parents', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const sexFilter = req.query.sex === 'female' || req.query.sex === 'male' ? req.query.sex : '';

  // Privacy guard: never leak the full animal list; require a search query
  if (q.length < 2) {
    res.json({ parents: [], requiresQuery: true });
    return;
  }

  const breedMap = new Map(db.breeds.map((b) => [b.id, b]));
  const matches = db.animals
    .filter((a) => {
      if (a.status === 'rejected' || a.status === 'draft') return false;
      const b = breedMap.get(a.breedId);
      if (!isBoranBreed(b)) return false;
      if (sexFilter && a.sex !== sexFilter) return false;
      return (
        (a.kNumber || '').toLowerCase().includes(q) ||
        (a.regNumber || '').toLowerCase().includes(q) ||
        a.earTag.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q)
      );
    })
    .slice(0, 10)
    .map((a) => ({
      id: a.id,
      kNumber: a.kNumber || '',
      regNumber: a.regNumber,
      name: a.name,
      earTag: a.earTag,
      breedId: a.breedId,
      breedName: 'Boran',
      gradingGroup: 'BORAN',
      sex: a.sex,
      animalClass: a.animalClass,
      status: a.status,
    }));

  res.json({ parents: matches, requiresQuery: false });
});

app.get('/api/birth-notifications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const db = readDb();
  ensureBirthNotificationsConfig(db);

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  const statusFilter = String(req.query.status || 'all').toLowerCase();
  const q = String(req.query.search || '').trim().toLowerCase();

  const allAccessible = db.birthNotifications.filter((bn) =>
    isBirthNotificationAccessibleByUser(user.role, ownedFarmIds, bn)
  );

  const summary = {
    total: allAccessible.length,
    pending_review: allAccessible.filter((bn) => bn.status === 'pending_review').length,
    approved: allAccessible.filter((bn) => bn.status === 'approved').length,
    rejected: allAccessible.filter((bn) => bn.status === 'rejected').length,
  };

  const notifications = allAccessible
    .filter((bn) => (statusFilter === 'all' ? true : bn.status === statusFilter))
    .filter((bn) => {
      if (!q) return true;
      const hay = [
        bn.referenceNumber,
        bn.letterNumber || '',
        bn.calfName,
        bn.earTag,
        bn.farmName,
        bn.herdNumber,
        bn.farmerName,
        bn.damName,
        bn.sireName,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({ notifications, summary });
});

app.post('/api/birth-notifications', requireAuth, requireRoles('farmer', 'staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const body = (req.body || {}) as Record<string, unknown>;

  const requestedBreedId = typeof body.breedId === 'string' ? body.breedId.trim() : '';
  const requestedBreedName = typeof body.breedName === 'string' ? body.breedName.trim() : '';
  const farmId = String(body.farmId || '').trim();
  const calfName = String(body.calfName || '').trim();
  const earTag = String(body.earTag || '').trim();
  const sexRaw = String(body.sex || '').trim().toLowerCase();
  const birthDate = String(body.birthDate || '').trim();
  const birthWeightRaw = body.birthWeightKg;
  const coatColour = typeof body.coatColour === 'string' ? body.coatColour.trim() : '';
  const markings = typeof body.markings === 'string' ? body.markings.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  const damType = body.damType === 'external' ? 'external' : body.damType === 'unknown' ? 'unknown' : 'registered';
  const damId = typeof body.damId === 'string' ? body.damId.trim() : '';
  const damNameInput = typeof body.damName === 'string' ? body.damName.trim() : '';
  const damRegInput = typeof body.damKNumberOrReg === 'string' ? body.damKNumberOrReg.trim() : '';

  const sireType = body.sireType === 'external' ? 'external' : body.sireType === 'unknown' ? 'unknown' : 'registered';
  const sireId = typeof body.sireId === 'string' ? body.sireId.trim() : '';
  const sireNameInput = typeof body.sireName === 'string' ? body.sireName.trim() : '';
  const sireRegInput = typeof body.sireKNumberOrReg === 'string' ? body.sireKNumberOrReg.trim() : '';

  if (requestedBreedName && requestedBreedName.toLowerCase() !== 'boran') {
    res.status(400).json({
      error: 'Birth notifications are exclusively restricted to Boran cattle. Non-Boran breeds cannot be submitted.',
    });
    return;
  }

  if (!farmId) {
    res.status(400).json({ error: 'Please select a farm.' });
    return;
  }
  if (!calfName) {
    res.status(400).json({ error: 'Calf name is required.' });
    return;
  }
  if (!earTag) {
    res.status(400).json({ error: 'Calf ear tag number is required.' });
    return;
  }
  if (sexRaw !== 'female' && sexRaw !== 'male') {
    res.status(400).json({ error: 'Please select the calf sex (female or male).' });
    return;
  }
  if (birthDate) {
    if (!isValidBirthDateStr(birthDate)) {
      res.status(400).json({ error: 'Please enter a valid birth date (YYYY-MM-DD).' });
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    if (birthDate > todayStr) {
      res.status(400).json({ error: 'Birth date cannot be in the future.' });
      return;
    }
  }

  let birthWeightKg: number | undefined;
  if (birthWeightRaw !== undefined && birthWeightRaw !== null && String(birthWeightRaw).trim() !== '') {
    const parsed = Number(birthWeightRaw);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 120) {
      res.status(400).json({ error: 'Birth weight must be between 1 and 120 kg.' });
      return;
    }
    birthWeightKg = Math.round(parsed * 10) / 10;
  }

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];

  try {
    const created = await withDbLock((draft) => {
      ensureBirthNotificationsConfig(draft);

      const boranBreed = findBoranBreed(draft.breeds);
      if (!boranBreed) {
        throw Object.assign(new Error('Boran breed configuration not found.'), { status: 500 });
      }
      if (requestedBreedId) {
        const chosenBreed = draft.breeds.find((b) => b.id === requestedBreedId);
        if (!chosenBreed || !isBoranBreed(chosenBreed)) {
          throw Object.assign(
            new Error('Birth notifications are exclusively restricted to Boran cattle. Non-Boran breeds cannot be submitted.'),
            { status: 400 }
          );
        }
      }

      const farm = draft.farms.find((f) => f.id === farmId);
      if (!farm) {
        throw Object.assign(new Error('Selected farm was not found.'), { status: 404 });
      }
      if (user.role === 'farmer' && !ownedFarmIds.includes(farm.id)) {
        throw Object.assign(new Error('You can only submit birth notifications for your own farms.'), { status: 403 });
      }

      // Enforce unique calf/animal name across registry and active birth notifications
      const dupAnimal = findAnimalWithSameName(draft.animals, calfName);
      if (dupAnimal) {
        throw Object.assign(
          new Error(`An animal named "${calfName}" is already registered (${dupAnimal.kNumber || dupAnimal.earTag}). Each animal must have a unique name.`),
          { status: 409 }
        );
      }
      const normCalfName = normalizeAnimalName(calfName);
      const dupBnName = draft.birthNotifications.find(
        (bn) => bn.status !== 'rejected' && normalizeAnimalName(bn.calfName) === normCalfName
      );
      if (dupBnName) {
        throw Object.assign(
          new Error(`A birth notification for "${calfName}" already exists (${dupBnName.referenceNumber}). Each animal must have a unique name.`),
          { status: 409 }
        );
      }

      const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId);
      const breedById = new Map(draft.breeds.map((b) => [b.id, b]));

      // Enforce duplicate ear tag guard per farm among active notifications
      const dup = draft.birthNotifications.find(
        (bn) =>
          bn.farmId === farm.id &&
          bn.status !== 'rejected' &&
          bn.earTag.trim().toLowerCase() === earTag.toLowerCase()
      );
      if (dup) {
        throw Object.assign(
          new Error(`An active Boran birth notification already exists for ear tag ${earTag} on ${farm.name} (${dup.referenceNumber}).`),
          { status: 409 }
        );
      }

      // Validate Dam (optional; if provided and registered, MUST be Boran female)
      let resolvedDamId: string | null = null;
      let resolvedDamName = 'Not recorded';
      let resolvedDamReg = '';

      if (damType === 'registered' && damId) {
        const dam = draft.animals.find((a) => a.id === damId);
        if (!dam) {
          throw Object.assign(new Error('Selected dam record was not found.'), { status: 404 });
        }
        const damBreed = breedById.get(dam.breedId);
        if (!isBoranBreed(damBreed)) {
          throw Object.assign(
            new Error(`Selected dam "${dam.name}" is ${damBreed?.name || 'not Boran'}. Birth notifications are strictly for Boran cattle only.`),
            { status: 400 }
          );
        }
        if (dam.sex !== 'female') {
          throw Object.assign(new Error('Selected dam must be a female Boran.'), { status: 400 });
        }
        resolvedDamId = dam.id;
        resolvedDamName = dam.name;
        resolvedDamReg = dam.regNumber || dam.kNumber || dam.earTag;
      } else if (damType === 'external' && damNameInput) {
        resolvedDamName = damNameInput;
        resolvedDamReg = damRegInput;
      }

      // Validate Sire (optional; if provided and registered, MUST be Boran male)
      let resolvedSireId: string | null = null;
      let resolvedSireName = 'Not recorded';
      let resolvedSireReg = '';

      if (sireType === 'registered' && sireId) {
        const sire = draft.animals.find((a) => a.id === sireId);
        if (!sire) {
          throw Object.assign(new Error('Selected sire record was not found.'), { status: 404 });
        }
        const sireBreed = breedById.get(sire.breedId);
        if (!isBoranBreed(sireBreed)) {
          throw Object.assign(
            new Error(`Selected sire "${sire.name}" is ${sireBreed?.name || 'not Boran'}. Birth notifications are strictly for Boran cattle only.`),
            { status: 400 }
          );
        }
        if (sire.sex !== 'male') {
          throw Object.assign(new Error('Selected sire must be a male Boran.'), { status: 400 });
        }
        resolvedSireId = sire.id;
        resolvedSireName = sire.name;
        resolvedSireReg = sire.regNumber || sire.kNumber || sire.earTag;
      } else if (sireType === 'external' && sireNameInput) {
        resolvedSireName = sireNameInput;
        resolvedSireReg = sireRegInput;
      }

      const nowIso = new Date().toISOString();
      const ruleEval = birthDate ? evaluateThirtyDayRule(birthDate, nowIso) : null;
      const nextSeq = (draft.numberCounters.birthNotificationSeq ?? 0) + 1;
      draft.numberCounters.birthNotificationSeq = nextSeq;
      const referenceNumber = formatBirthNotificationRef(nextSeq);

      const resolvedDamType: 'registered' | 'external' | 'unknown' = resolvedDamId
        ? 'registered'
        : damType === 'external' && damNameInput
        ? 'external'
        : 'unknown';
      const resolvedSireType: 'registered' | 'external' | 'unknown' = resolvedSireId
        ? 'registered'
        : sireType === 'external' && sireNameInput
        ? 'external'
        : 'unknown';

      const record = {
        id: makeId('bn'),
        referenceNumber,
        farmId: farm.id,
        farmName: farm.name,
        herdNumber: farm.herdNumber || 'Pending',
        farmerId: farmer?.id || farm.farmerId,
        farmerName: farmer?.fullName || user.name,
        farmerEmail: farmer?.email || user.email,
        farmerAddress: formatFarmerAddress(farmer, farm),
        breedId: boranBreed.id,
        breedName: 'Boran' as const,
        calfName,
        earTag,
        sex: sexRaw as 'female' | 'male',
        birthDate,
        birthWeightKg,
        coatColour: coatColour || undefined,
        markings: markings || undefined,
        damType: resolvedDamType,
        damId: resolvedDamId,
        damName: resolvedDamName,
        damKNumberOrReg: resolvedDamReg || undefined,
        sireType: resolvedSireType,
        sireId: resolvedSireId,
        sireName: resolvedSireName,
        sireKNumberOrReg: resolvedSireReg || undefined,
        notes: notes || undefined,
        status: 'pending_review' as const,
        within30Days: ruleEval ? ruleEval.within30Days : null,
        daysFromBirthAtSubmission: ruleEval ? ruleEval.daysFromBirth : null,
        deadlineDate: ruleEval ? ruleEval.deadlineDate : null,
        submittedBy: user.id,
        submittedByName: user.name,
        submittedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      draft.birthNotifications.unshift(record);

      // Notify Recording Officers & CEO
      draft.notifications.unshift({
        id: makeId('notif'),
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        title: `New Boran Birth Notification (${referenceNumber})`,
        message: `${record.farmerName} notified birth of Boran calf "${record.calfName}" (${record.earTag}) at ${record.farmName}.`,
        entityType: 'birth_notification',
        entityId: record.id,
        readBy: [],
        createdAt: nowIso,
      });
      draft.notifications.unshift({
        id: makeId('notif'),
        recipientRole: 'ceo',
        title: `New Boran Birth Notification (${referenceNumber})`,
        message: `${record.farmerName} notified birth of Boran calf "${record.calfName}" (${record.earTag}).`,
        entityType: 'birth_notification',
        entityId: record.id,
        readBy: [],
        createdAt: nowIso,
      });

      appendAudit(
        draft,
        user,
        'BORAN_BIRTH_NOTIFICATION_SUBMITTED',
        'birth_notifications',
        record.id,
        null,
        {
          referenceNumber: record.referenceNumber,
          farmName: record.farmName,
          calfName: record.calfName,
          earTag: record.earTag,
          breed: 'Boran',
          within30Days: record.within30Days,
        }
      );

      return record;
    });

    res.status(201).json({ notification: created });
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to submit birth notification.' });
  }
});

function parseBirthNotificationIds(
  raw: unknown
): { ok: true; ids: string[] } | { ok: false; error: string } {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : null;
  if (!list) {
    return { ok: false, error: 'Please provide a valid list of birth notification IDs.' };
  }
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of list) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > 120) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      ids.push(trimmed);
    }
  }
  if (ids.length === 0) {
    return { ok: false, error: 'Select at least one Boran birth notification.' };
  }
  if (ids.length > 100) {
    return { ok: false, error: 'A combined confirmation letter can include at most 100 notifications at once.' };
  }
  return { ok: true, ids };
}

function resolveCombinedLetterMeta(
  sortedItems: ReturnType<typeof readDb>['birthNotifications'],
  allDbNotifications: ReturnType<typeof readDb>['birthNotifications'],
  registeredDate: string
): {
  letterNumber: string;
  issuedAt: string;
  isExactIssuedBatch: boolean;
  storedFileName?: string;
} {
  const first = sortedItems[0];
  const uniqueLetters = Array.from(
    new Set(sortedItems.map((bn) => bn.letterNumber).filter((v): v is string => Boolean(v)))
  );
  if (uniqueLetters.length === 1) {
    const issuedLetterNo = uniqueLetters[0];
    const fullBatchCount = allDbNotifications.filter(
      (bn) => bn.status === 'approved' && bn.letterNumber === issuedLetterNo
    ).length;
    if (fullBatchCount === sortedItems.length) {
      return {
        letterNumber: issuedLetterNo,
        issuedAt: first.letterIssuedAt || first.reviewedAt || first.updatedAt,
        isExactIssuedBatch: true,
        storedFileName: first.letterFileName || `${issuedLetterNo}.pdf`,
      };
    }
  }
  const compactDate = registeredDate.replace(/-/g, '');
  const refSuffix = first.referenceNumber.replace(/[^a-zA-Z0-9]/g, '').slice(-5);
  return {
    letterNumber: `BNL-GRP-${compactDate}-${refSuffix}-${sortedItems.length}`,
    issuedAt: new Date().toISOString(),
    isExactIssuedBatch: false,
  };
}

app.post('/api/birth-notifications/batch-approve', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const parsed = parseBirthNotificationIds(req.body?.ids);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const reviewNotes = typeof req.body?.reviewNotes === 'string' ? req.body.reviewNotes.trim().slice(0, 1000) : '';

  try {
    const result = await withDbLock((draft) => {
      ensureBirthNotificationsConfig(draft);
      const idSet = new Set(parsed.ids);
      const matched = draft.birthNotifications.filter((bn) => idSet.has(bn.id));
      if (matched.length !== parsed.ids.length) {
        throw Object.assign(new Error('One or more selected birth notifications could not be found.'), { status: 404 });
      }
      const nonPending = matched.filter((bn) => bn.status !== 'pending_review');
      if (nonPending.length > 0) {
        throw Object.assign(
          new Error(
            `Only pending notifications can be approved together (${nonPending
              .map((bn) => bn.referenceNumber)
              .join(', ')} is not pending).`
          ),
          { status: 409 }
        );
      }

      const batchCheck = validateSameDayBatch(matched);
      if (!batchCheck.ok) {
        throw Object.assign(new Error(batchCheck.error), { status: 400 });
      }

      const sorted = [...matched].sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));
      const nowIso = new Date().toISOString();
      const nextLetterSeq = (draft.numberCounters.birthLetterSeq ?? 0) + 1;
      draft.numberCounters.birthLetterSeq = nextLetterSeq;
      const letterNumber = formatBirthLetterNumber(nextLetterSeq);
      const letterFileName = `${letterNumber}.pdf`;

      for (const item of sorted) {
        item.status = 'approved';
        item.letterNumber = letterNumber;
        item.letterFileName = letterFileName;
        item.reviewedBy = user.id;
        item.reviewedByName = user.name;
        item.reviewedAt = nowIso;
        item.letterIssuedAt = nowIso;
        item.reviewNotes = reviewNotes || undefined;
        item.rejectionReason = undefined;
        item.updatedAt = nowIso;
        item.batchLetterCount = sorted.length;
        item.batchRegisteredDate = batchCheck.registeredDate;
      }

      const first = sorted[0];
      const farmerRec = draft.farmers.find((fm) => fm.id === first.farmerId);
      const farmerUserId = farmerRec?.userId;
      const isMulti = sorted.length > 1;
      const refsList = sorted.map((bn) => bn.referenceNumber).join(', ');
      const calfSummaryLines = sorted
        .map(
          (bn, idx) =>
            `${idx + 1}. ${bn.referenceNumber} — "${bn.calfName}" (Ear Tag: ${bn.earTag}, Sex: ${bn.sex}, Born: ${bn.birthDate || 'Not recorded'}, Dam: ${bn.damName}, Sire: ${bn.sireName})`
        )
        .join('\n');

      draft.notifications.unshift({
        id: makeId('notif'),
        recipientRole: 'farmer',
        recipientUserId: farmerUserId,
        title: isMulti
          ? `Combined Confirmation Letter Issued (${letterNumber} · ${sorted.length} calves)`
          : `Confirmation Letter Issued (${letterNumber})`,
        message: isMulti
          ? `${sorted.length} Boran birth notifications registered on ${batchCheck.registeredDate} (${refsList}) have been approved together. Your combined official KLBA confirmation letter is ready to view and download.`
          : `Your Boran birth notification ${first.referenceNumber} for "${first.calfName}" (${first.earTag}) has been approved. Your official KLBA confirmation letter is ready to view and download.`,
        entityType: 'birth_notification',
        entityId: first.id,
        readBy: [],
        createdAt: nowIso,
      });

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: first.farmerEmail,
        subject: isMulti
          ? `KLBA Combined Confirmation Letter ${letterNumber} — ${sorted.length} Boran Birth Notifications (${batchCheck.registeredDate})`
          : `KLBA Confirmation Letter ${letterNumber} — Boran Birth Notification (${first.referenceNumber})`,
        body: isMulti
          ? `Dear ${first.farmerName},\n\nThe Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book confirms that the following ${sorted.length} Boran calf birth notifications registered on ${batchCheck.registeredDate} at ${first.farmName} (${first.herdNumber}) have been approved together by ${user.name}:\n\n${calfSummaryLines}\n\nOfficial Combined Confirmation Letter Number: ${letterNumber}.\nYou may view, print, or download the signed combined PDF letter from the Birth Notifications section of your portal.\n\nKenya Stud Book, Nakuru`
          : `Dear ${first.farmerName},\n\nThe Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book confirms that your Boran calf birth notification ${first.referenceNumber} for "${first.calfName}" (Ear Tag: ${first.earTag}, Born: ${first.birthDate}) at ${first.farmName} (${first.herdNumber}) has been approved by ${user.name}.\n\nOfficial Confirmation Letter Number: ${letterNumber}.\nYou may view, print, or download the signed PDF letter from the Birth Notifications section of your portal.\n\nKenya Stud Book, Nakuru`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      appendAudit(
        draft,
        user,
        isMulti ? 'BORAN_BIRTH_NOTIFICATIONS_BATCH_APPROVED' : 'BORAN_BIRTH_NOTIFICATION_APPROVED',
        'birth_notifications',
        first.id,
        { statuses: sorted.map((bn) => ({ id: bn.id, status: 'pending_review' })) },
        {
          status: 'approved',
          letterNumber,
          count: sorted.length,
          registeredDate: batchCheck.registeredDate,
          referenceNumbers: sorted.map((bn) => bn.referenceNumber),
          farmName: first.farmName,
        }
      );

      return {
        approvedRecords: sorted.map((bn) => ({ ...bn })),
        registeredDate: batchCheck.registeredDate,
        letterNumber,
        letterFileName,
      };
    });

    let fileName = result.letterFileName;
    if (result.approvedRecords.length > 1) {
      const batchPayload = buildBatchBirthNotificationLetterPayload(result.approvedRecords);
      const saved = await saveBatchBirthLetterPdf(batchPayload);
      fileName = saved.fileName;
      if (fileName !== result.letterFileName) {
        await withDbLock((draft) => {
          for (const rec of result.approvedRecords) {
            const target = draft.birthNotifications.find((bn) => bn.id === rec.id);
            if (target) target.letterFileName = fileName;
          }
        });
        for (const rec of result.approvedRecords) {
          rec.letterFileName = fileName;
        }
      }
      res.json({ notifications: result.approvedRecords, letter: batchPayload });
      return;
    }

    const singleRecord = result.approvedRecords[0];
    const singlePayload = buildBirthNotificationLetterPayload(singleRecord);
    const saved = await saveBirthLetterPdf(singlePayload);
    if (saved.fileName !== singleRecord.letterFileName) {
      await withDbLock((draft) => {
        const target = draft.birthNotifications.find((bn) => bn.id === singleRecord.id);
        if (target) target.letterFileName = saved.fileName;
      });
      singleRecord.letterFileName = saved.fileName;
    }
    const batchPayload = buildBatchBirthNotificationLetterPayload(result.approvedRecords);
    res.json({ notifications: result.approvedRecords, letter: batchPayload });
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to approve birth notifications.' });
  }
});

app.post('/api/birth-notifications/combined-letter', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const parsed = parseBirthNotificationIds(req.body?.ids);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const db = readDb();
  ensureBirthNotificationsConfig(db);
  const idSet = new Set(parsed.ids);
  const matched = db.birthNotifications.filter((bn) => idSet.has(bn.id));
  if (matched.length !== parsed.ids.length) {
    res.status(404).json({ error: 'One or more selected birth notifications could not be found.' });
    return;
  }

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  for (const item of matched) {
    if (!isBirthNotificationAccessibleByUser(user.role, ownedFarmIds, item)) {
      res.status(403).json({ error: 'Access denied for one or more selected birth notifications.' });
      return;
    }
  }

  const notApproved = matched.filter((bn) => bn.status !== 'approved' || !bn.letterNumber);
  if (notApproved.length > 0) {
    res.status(409).json({
      error: 'A combined confirmation letter can only include approved Boran birth notifications.',
    });
    return;
  }

  const batchCheck = validateSameDayBatch(matched);
  if (!batchCheck.ok) {
    res.status(400).json({ error: batchCheck.error });
    return;
  }

  const sorted = [...matched].sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));
  const meta = resolveCombinedLetterMeta(sorted, db.birthNotifications, batchCheck.registeredDate);
  const payload = buildBatchBirthNotificationLetterPayload(sorted, {
    letterNumber: meta.letterNumber,
    issuedAt: meta.issuedAt,
  });

  res.json({ notifications: sorted, letter: payload });
});

app.get('/api/birth-notifications/combined-letter/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const parsed = parseBirthNotificationIds(req.query.ids);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const db = readDb();
  ensureBirthNotificationsConfig(db);
  const idSet = new Set(parsed.ids);
  const matched = db.birthNotifications.filter((bn) => idSet.has(bn.id));
  if (matched.length !== parsed.ids.length) {
    res.status(404).json({ error: 'One or more selected birth notifications could not be found.' });
    return;
  }

  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  for (const item of matched) {
    if (!isBirthNotificationAccessibleByUser(user.role, ownedFarmIds, item)) {
      res.status(403).json({ error: 'Access denied for one or more selected birth notifications.' });
      return;
    }
  }

  const notApproved = matched.filter((bn) => bn.status !== 'approved' || !bn.letterNumber);
  if (notApproved.length > 0) {
    res.status(409).json({
      error: 'A combined confirmation letter PDF is only available for approved Boran birth notifications.',
    });
    return;
  }

  const batchCheck = validateSameDayBatch(matched);
  if (!batchCheck.ok) {
    res.status(400).json({ error: batchCheck.error });
    return;
  }

  try {
    const sorted = [...matched].sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));
    const meta = resolveCombinedLetterMeta(sorted, db.birthNotifications, batchCheck.registeredDate);
    const payload = buildBatchBirthNotificationLetterPayload(sorted, {
      letterNumber: meta.letterNumber,
      issuedAt: meta.issuedAt,
    });
    const safeLabel = meta.letterNumber.replace(/[^a-zA-Z0-9_.-]/g, '_');

    let pdfBuffer: Buffer;
    if (meta.isExactIssuedBatch && meta.storedFileName) {
      const safeFileName = meta.storedFileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const storedPath = getBirthLetterPdfPath(safeFileName);
      if (fs.existsSync(storedPath)) {
        pdfBuffer = fs.readFileSync(storedPath);
      } else {
        pdfBuffer = await generateBatchBirthLetterPdfBuffer(payload);
        await saveBatchBirthLetterPdf(payload);
      }
    } else {
      pdfBuffer = await generateBatchBirthLetterPdfBuffer(payload);
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="KLBA-Boran-Combined-Confirmation-${safeLabel}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate combined confirmation letter PDF.',
    });
  }
});

app.post('/api/birth-notifications/:id/approve', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const bnId = String(req.params.id);
  const reviewNotes = typeof req.body?.reviewNotes === 'string' ? req.body.reviewNotes.trim() : '';

  try {
    const approvedRecord = await withDbLock((draft) => {
      ensureBirthNotificationsConfig(draft);
      const item = draft.birthNotifications.find((bn) => bn.id === bnId);
      if (!item) {
        throw Object.assign(new Error('Birth notification not found.'), { status: 404 });
      }
      if (item.status !== 'pending_review') {
        throw Object.assign(new Error(`Only pending notifications can be approved (current status: ${item.status}).`), { status: 409 });
      }

      const nowIso = new Date().toISOString();
      const nextLetterSeq = (draft.numberCounters.birthLetterSeq ?? 0) + 1;
      draft.numberCounters.birthLetterSeq = nextLetterSeq;
      const letterNumber = formatBirthLetterNumber(nextLetterSeq);

      const previousStatus = item.status;
      item.status = 'approved';
      item.letterNumber = letterNumber;
      item.reviewedBy = user.id;
      item.reviewedByName = user.name;
      item.reviewedAt = nowIso;
      item.letterIssuedAt = nowIso;
      item.reviewNotes = reviewNotes || undefined;
      item.rejectionReason = undefined;
      item.updatedAt = nowIso;
      item.letterFileName = `${letterNumber}.pdf`;

      // Resolve farmer user account for direct in-app delivery
      const farmerRec = draft.farmers.find((fm) => fm.id === item.farmerId);
      const farmerUserId = farmerRec?.userId;

      draft.notifications.unshift({
        id: makeId('notif'),
        recipientRole: 'farmer',
        recipientUserId: farmerUserId,
        title: `Confirmation Letter Issued (${letterNumber})`,
        message: `Your Boran birth notification ${item.referenceNumber} for "${item.calfName}" (${item.earTag}) has been approved. Your official KLBA confirmation letter is ready to view and download.`,
        entityType: 'birth_notification',
        entityId: item.id,
        readBy: [],
        createdAt: nowIso,
      });

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: item.farmerEmail,
        subject: `KLBA Confirmation Letter ${letterNumber} — Boran Birth Notification (${item.referenceNumber})`,
        body: `Dear ${item.farmerName},\n\nThe Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book confirms that your Boran calf birth notification ${item.referenceNumber} for "${item.calfName}" (Ear Tag: ${item.earTag}, Born: ${item.birthDate}) at ${item.farmName} (${item.herdNumber}) has been approved by ${user.name}.\n\nOfficial Confirmation Letter Number: ${letterNumber}.\nYou may view, print, or download the signed PDF letter from the Birth Notifications section of your portal.\n\nKenya Stud Book, Nakuru`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      appendAudit(
        draft,
        user,
        'BORAN_BIRTH_NOTIFICATION_APPROVED',
        'birth_notifications',
        item.id,
        { status: previousStatus },
        {
          status: item.status,
          letterNumber: item.letterNumber,
          referenceNumber: item.referenceNumber,
          earTag: item.earTag,
        }
      );

      return { ...item };
    });

    // Generate and store official PDF confirmation letter
    const letterPayload = buildBirthNotificationLetterPayload(approvedRecord);
    const { fileName } = await saveBirthLetterPdf(letterPayload);
    if (fileName !== approvedRecord.letterFileName) {
      await withDbLock((draft) => {
        const rec = draft.birthNotifications.find((bn) => bn.id === approvedRecord.id);
        if (rec) rec.letterFileName = fileName;
      });
      approvedRecord.letterFileName = fileName;
    }

    res.json({ notification: approvedRecord, letter: letterPayload });
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to approve birth notification.' });
  }
});

app.post('/api/birth-notifications/:id/reject', requireAuth, requireRoles('staff', 'ceo'), async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const bnId = String(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!reason) {
    res.status(400).json({ error: 'Please provide a reason for rejecting this birth notification.' });
    return;
  }

  try {
    const rejectedRecord = await withDbLock((draft) => {
      ensureBirthNotificationsConfig(draft);
      const item = draft.birthNotifications.find((bn) => bn.id === bnId);
      if (!item) {
        throw Object.assign(new Error('Birth notification not found.'), { status: 404 });
      }
      if (item.status !== 'pending_review') {
        throw Object.assign(new Error(`Only pending notifications can be rejected (current status: ${item.status}).`), { status: 409 });
      }

      const nowIso = new Date().toISOString();
      const previousStatus = item.status;
      item.status = 'rejected';
      item.reviewedBy = user.id;
      item.reviewedByName = user.name;
      item.reviewedAt = nowIso;
      item.rejectionReason = reason;
      item.updatedAt = nowIso;

      const farmerRec = draft.farmers.find((fm) => fm.id === item.farmerId);
      draft.notifications.unshift({
        id: makeId('notif'),
        recipientRole: 'farmer',
        recipientUserId: farmerRec?.userId,
        title: `Birth Notification Returned (${item.referenceNumber})`,
        message: `Your Boran birth notification for "${item.calfName}" (${item.earTag}) was not approved: ${reason}`,
        entityType: 'birth_notification',
        entityId: item.id,
        readBy: [],
        createdAt: nowIso,
      });

      draft.outboundMessages.unshift({
        id: makeId('msg'),
        channel: 'email',
        to: item.farmerEmail,
        subject: `Boran Birth Notification ${item.referenceNumber} — Action Required`,
        body: `Dear ${item.farmerName},\n\nYour Boran calf birth notification ${item.referenceNumber} for "${item.calfName}" (${item.earTag}) could not be approved.\n\nReason: ${reason}\n\nPlease review the details and resubmit if needed.\n\nKenya Stud Book, Nakuru`,
        status: 'sent',
        createdAt: nowIso,
        sentAt: nowIso,
      });

      appendAudit(
        draft,
        user,
        'BORAN_BIRTH_NOTIFICATION_REJECTED',
        'birth_notifications',
        item.id,
        { status: previousStatus },
        { status: item.status, reason }
      );

      return { ...item };
    });

    res.json({ notification: rejectedRecord });
  } catch (err) {
    const status = (err as { status?: number })?.status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to reject birth notification.' });
  }
});

app.get('/api/birth-notifications/:id/letter', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const bnId = String(req.params.id);
  const db = readDb();
  ensureBirthNotificationsConfig(db);

  const item = db.birthNotifications.find((bn) => bn.id === bnId);
  if (!item) {
    res.status(404).json({ error: 'Birth notification not found.' });
    return;
  }
  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  if (!isBirthNotificationAccessibleByUser(user.role, ownedFarmIds, item)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (item.status !== 'approved' || !item.letterNumber) {
    res.status(409).json({ error: 'Confirmation letter is only issued after staff approval.' });
    return;
  }

  const peers = db.birthNotifications
    .filter((bn) => bn.status === 'approved' && bn.letterNumber === item.letterNumber)
    .sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));

  if (peers.length > 1) {
    res.json({
      notification: item,
      notifications: peers,
      letter: buildBirthNotificationLetterPayload(item),
      batchLetter: buildBatchBirthNotificationLetterPayload(peers),
    });
    return;
  }

  res.json({
    notification: item,
    letter: buildBirthNotificationLetterPayload(item),
  });
});

app.get('/api/birth-notifications/:id/letter/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const bnId = String(req.params.id);
  const db = readDb();
  ensureBirthNotificationsConfig(db);

  const item = db.birthNotifications.find((bn) => bn.id === bnId);
  if (!item) {
    res.status(404).json({ error: 'Birth notification not found.' });
    return;
  }
  const ownedFarmIds = user.role === 'farmer' ? getFarmerOwnedFarmIds(user.id) : [];
  if (!isBirthNotificationAccessibleByUser(user.role, ownedFarmIds, item)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (item.status !== 'approved' || !item.letterNumber) {
    res.status(409).json({ error: 'Confirmation letter PDF is only available after staff approval.' });
    return;
  }

  const peers = db.birthNotifications
    .filter((bn) => bn.status === 'approved' && bn.letterNumber === item.letterNumber)
    .sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));

  try {
    const safeFileName = (item.letterFileName || `${item.letterNumber}.pdf`).replace(/[^a-zA-Z0-9_.-]/g, '_');
    let pdfBuffer: Buffer;
    const storedPath = getBirthLetterPdfPath(safeFileName);
    if (fs.existsSync(storedPath)) {
      pdfBuffer = fs.readFileSync(storedPath);
    } else if (peers.length > 1) {
      const batchPayload = buildBatchBirthNotificationLetterPayload(peers);
      pdfBuffer = await generateBatchBirthLetterPdfBuffer(batchPayload);
      await saveBatchBirthLetterPdf(batchPayload);
    } else {
      const payload = buildBirthNotificationLetterPayload(item);
      pdfBuffer = await generateBirthLetterPdfBuffer(payload);
      await saveBirthLetterPdf(payload);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="KLBA-Boran-Confirmation-${safeFileName}"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate confirmation letter PDF.' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy', service: 'klba-registry' });
});

// -----------------------------------------------------------------------------
// VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD)
// -----------------------------------------------------------------------------

async function startServer() {
  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const isBuiltBundle = path.basename(process.argv[1] || '') === 'server.mjs';
  const useProdStatic =
    process.env.NODE_ENV === 'production' || (isBuiltBundle && fs.existsSync(distIndex));

  if (useProdStatic) {
    app.use('/api/*', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    // HMR is disabled in this environment; stub /@vite/client so Vite 8 does not open a failing WebSocket
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(
        [
          'export class ErrorOverlay extends (globalThis.HTMLElement || class {}) {}',
          'export function createHotContext() { return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} }; }',
          'function findStyle(id) { const nodes = document.querySelectorAll("style[data-vite-dev-id]"); for (const n of nodes) { if (n.getAttribute("data-vite-dev-id") === id) return n; } return null; }',
          'export function updateStyle(id, content) { let el = findStyle(id); if (!el) { el = document.createElement("style"); el.setAttribute("data-vite-dev-id", id); document.head.appendChild(el); } el.textContent = content; }',
          'export function removeStyle(id) { const el = findStyle(id); if (el) el.remove(); }',
          'export function injectQuery(url) { return url; }',
        ].join('\n')
      );
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Automated sweep for due farmer account deletion requests (runs on startup and every 60s)
  const runDeletionSweep = () => {
    void withDbLock((draft) => {
      const count = processDueAccountDeletions(draft, revokeAllUserSessions);
      if (count > 0) {
        console.log(`Automatically completed ${count} scheduled farmer account deletion request(s).`);
      }
    }).catch((err) => {
      console.error('Account deletion sweep error:', err);
    });
  };
  runDeletionSweep();
  const deletionTimer = setInterval(runDeletionSweep, 60_000);
  if (typeof deletionTimer.unref === 'function') deletionTimer.unref();

  // Ensure every verified registered animal has an active certificate & live QR verification URL
  const defaultBaseUrl = resolveDefaultAppBaseUrl();
  await withDbLock((draft) => {
    const syncResult = ensureVerifiedAnimalsHaveCertificates(draft, defaultBaseUrl);
    if (syncResult.issuedCertificates.length > 0 || syncResult.normalizedQrCount > 0) {
      console.log(
        `Synced certificates: issued ${syncResult.issuedCertificates.length} missing cert(s), updated ${syncResult.normalizedQrCount} QR URL(s).`
      );
    }
  }).catch((err) => {
    console.error('Certificate QR sync error:', err);
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KLBA Registry office server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KLBA server:', err);
  process.exit(1);
});
