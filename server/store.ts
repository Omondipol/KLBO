import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createSeedDatabase, type KlbaDatabase, type StoredUser } from './seed';
import {
  generateTotpSecret,
  normalizeSpecializations,
  requiresTwoFactor,
  resolveTwoFactorMethod,
} from './authSecurity';
import { buildDefaultBreedsCatalog, buildDefaultClassRules } from './breedsCatalog';
import { ensureVerificationConfig } from './verification';
import { ensureAccountsConfig } from './accounts';
import { ensureCertificatesConfig } from './certificates';
import { ensureMilkConfig } from './milkRecording';
import { ensureAccountDeletionConfig } from './accountDeletion';
import { ensureBirthNotificationsConfig } from './birthNotifications';
import { normalizeStoredNotificationsPrivacy } from './notificationsPrivacy';
import type { AuditLogEntry, User } from '../src/domain/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'klba-store.json');
const AUDIT_LEDGER_PATH = path.join(DATA_DIR, 'audit-log.jsonl');

export interface RequestAuditContext {
  ipAddress: string;
  device: string;
}

const auditContextStore = new AsyncLocalStorage<RequestAuditContext>();

export function runWithAuditContext<T>(ctx: RequestAuditContext, fn: () => T): T {
  return auditContextStore.run(ctx, fn);
}

export function getCurrentAuditContext(): RequestAuditContext {
  return (
    auditContextStore.getStore() ?? {
      ipAddress: 'internal',
      device: 'KLBA Server',
    }
  );
}

let db: KlbaDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function normalizeAuditEntry(entry: AuditLogEntry): AuditLogEntry {
  const time = entry.time ?? entry.timestamp;
  const user = entry.user ?? entry.actorName;
  const role = entry.role ?? entry.actorRole;
  const table = entry.table ?? entry.entityType;
  const recordId = entry.recordId ?? entry.entityId;
  return Object.freeze({
    ...entry,
    time,
    timestamp: time,
    user,
    role,
    table,
    recordId,
    ipAddress: entry.ipAddress ?? entry.ipNote ?? '10.20.1.1',
    device: entry.device ?? 'Office Browser',
  });
}

function hydrateDatabase(loaded: KlbaDatabase): KlbaDatabase {
  if (!Array.isArray(loaded.passwordResetTokens)) {
    loaded.passwordResetTokens = [];
  }
  if (!Array.isArray(loaded.emailVerificationTokens)) {
    loaded.emailVerificationTokens = [];
  }
  if (!Array.isArray(loaded.auditLog)) {
    loaded.auditLog = [];
  }
  if (!loaded.officeSync || typeof loaded.officeSync !== 'object') {
    loaded.officeSync = {
      lastSyncAt: null,
      lastSource: null,
      lastSummary: null,
      history: [],
    };
  } else if (!Array.isArray(loaded.officeSync.history)) {
    loaded.officeSync.history = [];
  }
  if (typeof loaded.numberCounters?.herdNumberSeq !== 'number') {
    loaded.numberCounters.herdNumberSeq = 413;
  }
  if (typeof loaded.numberCounters?.appRefSeq !== 'number') {
    loaded.numberCounters.appRefSeq = 122;
  }
  ensureVerificationConfig(loaded);
  ensureAccountsConfig(loaded);
  ensureCertificatesConfig(loaded);
  ensureMilkConfig(loaded);
  ensureAccountDeletionConfig(loaded);
  ensureBirthNotificationsConfig(loaded);
  // Ensure full breed catalog exists (22 cattle breeds + goats, sheep, pigs, chickens)
  const catalogBreeds = buildDefaultBreedsCatalog();
  const existingBreedIds = new Set(loaded.breeds.map((b) => b.id));
  for (const cb of catalogBreeds) {
    if (!existingBreedIds.has(cb.id)) {
      loaded.breeds.push(cb);
    }
  }
  // Align grading groups and automatically classify any breed still marked 'unknown'
  const catalogById = new Map(catalogBreeds.map((cb) => [cb.id, cb]));
  for (const b of loaded.breeds) {
    if (b.id === 'b-hf') {
      b.gradingGroup = 'FRIESIAN';
      if (b.name === 'Holstein Friesian') b.name = 'Friesian';
    } else if (b.id === 'b-jr') {
      b.gradingGroup = 'JERSEY';
    } else if (b.id === 'b-ay' && b.gradingGroup === 'DAIRY_EXOTIC') {
      b.gradingGroup = 'AYRSHIRE';
    } else if (b.id === 'b-bn' && b.gradingGroup === 'BEEF_INDIGENOUS') {
      b.gradingGroup = 'BORAN';
    } else if (b.id === 'b-sw' && b.gradingGroup === 'BEEF_INDIGENOUS') {
      b.gradingGroup = 'SAHIWAL';
    }

    const official = catalogById.get(b.id);
    if (official && b.purpose === 'unknown') {
      b.purpose = official.purpose;
      b.description = official.description;
    } else if (official && (b.id === 'b-hf' || b.id === 'b-jr') && !b.description.startsWith('Official ')) {
      b.description = official.description;
    }
  }
  // Ensure official KSB/KLBA grading-up class rules exist for every breed group
  for (const r of loaded.classRules) {
    if (r.active === undefined) {
      r.active = true;
    }
  }
  const existingRuleGroups = new Set(loaded.classRules.map((r) => `${r.breedGroup}:${r.damClass}:${r.sireClass}`));
  const defaultRules = buildDefaultClassRules(new Date().toISOString());
  for (const sr of defaultRules) {
    const key = `${sr.breedGroup}:${sr.damClass}:${sr.sireClass}`;
    if (!existingRuleGroups.has(key) && !loaded.classRules.some((r) => r.id === sr.id)) {
      loaded.classRules.push(sr);
      existingRuleGroups.add(key);
    }
  }
  const userById: Record<string, string> = {};
  for (const u of loaded.users) {
    userById[u.id] = u.name;
  }
  for (const fm of loaded.farmers) {
    if (fm.emailVerified === undefined) fm.emailVerified = true;
    if (!fm.accountType) {
      fm.accountType = fm.type === 'business' ? fm.businessType || 'company' : 'individual';
    }
    if (fm.verified && !fm.verifiedByName && fm.verifiedBy) {
      fm.verifiedByName = userById[fm.verifiedBy] || fm.verifiedBy;
    }
  }
  for (const f of loaded.farms) {
    if (!f.status) {
      f.status = f.verified ? 'verified' : f.registrationFeePaid ? 'paid' : 'draft';
    }
    if (f.verified && !f.herdNumber) {
      f.herdNumber = f.legacyHerdId || `HRD-KLBA-${String(loaded.numberCounters.herdNumberSeq + 1).padStart(5, '0')}`;
      if (!f.legacyHerdId) loaded.numberCounters.herdNumberSeq += 1;
    }
    if (f.verified && !f.verifiedByName && f.verifiedBy) {
      f.verifiedByName = userById[f.verifiedBy] || f.verifiedBy;
    }
    if (!Array.isArray(f.speciesKept)) f.speciesKept = ['cattle'];
    if (!f.productionType) f.productionType = 'both';
  }
  for (const u of loaded.users) {
    if (u.emailVerified === undefined) u.emailVerified = true;
    const specs = normalizeSpecializations(
      u.specializations && u.specializations.length > 0
        ? u.specializations
        : u.specialization
        ? [u.specialization]
        : []
    );
    u.specializations = specs;
    if (u.role === 'staff' && specs.length > 0) {
      u.specialization = specs[0];
    }
    u.active = !u.blocked;
    u.twoFactorRequired = requiresTwoFactor(u.role);
    if (u.twoFactorRequired) {
      u.twoFactorEnabled = true;
      if (!u.twoFactorMethod) u.twoFactorMethod = 'totp';
      if (u.twoFactorMethod === 'totp' && !u.totpSecret) {
        u.totpSecret = generateTotpSecret();
      }
    } else if (!u.twoFactorMethod) {
      u.twoFactorMethod = resolveTwoFactorMethod(u.role, u.twoFactorMethod);
    }
    if (typeof u.failedLoginAttempts !== 'number') {
      u.failedLoginAttempts = 0;
    }
    if (u.lockedUntil === undefined) {
      u.lockedUntil = null;
    }
  }
  loaded.auditLog = loaded.auditLog.map(normalizeAuditEntry);
  normalizeStoredNotificationsPrivacy(loaded);
  return loaded;
}

function ensureLoaded(): KlbaDatabase {
  if (db) return db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as KlbaDatabase;
      db = hydrateDatabase(parsed);
      persistSync(db);
      return db;
    } catch {
      // Fall back to fresh seed if store is unreadable
    }
  }
  db = hydrateDatabase(createSeedDatabase());
  persistSync(db);
  // Mirror initial seed entries to append-only ledger if ledger does not yet exist
  if (!fs.existsSync(AUDIT_LEDGER_PATH)) {
    for (const entry of [...db.auditLog].reverse()) {
      fs.appendFileSync(AUDIT_LEDGER_PATH, `${JSON.stringify(entry)}\n`, 'utf-8');
    }
  }
  return db;
}

function persistSync(snapshot: KlbaDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function readDb(): KlbaDatabase {
  return ensureLoaded();
}

/**
 * Serialized mutex transaction for atomic updates (e.g., issuing unique K numbers & herd book numbers).
 */
export async function withDbLock<T>(mutator: (draft: KlbaDatabase) => T): Promise<T> {
  let result!: T;
  let failure: unknown;
  const run = writeQueue.then(() => {
    try {
      const current = ensureLoaded();
      result = mutator(current);
      persistSync(current);
    } catch (err) {
      failure = err;
    }
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  await run;
  if (failure) {
    throw failure;
  }
  return result;
}

/**
 * Strips all server-side authentication secrets before returning user records to clients.
 */
export function sanitizeUser(user: StoredUser): User {
  const {
    passwordHash: _omitPass,
    totpSecret: _omitTotp,
    pendingTotpSecret: _omitPending,
    ...safe
  } = user;
  const specs = normalizeSpecializations(
    safe.specializations && safe.specializations.length > 0
      ? safe.specializations
      : safe.specialization
      ? [safe.specialization]
      : []
  );
  return {
    ...safe,
    specializations: specs,
    specialization: specs[0],
    active: !safe.blocked,
    twoFactorRequired: requiresTwoFactor(safe.role),
    twoFactorMethod: resolveTwoFactorMethod(safe.role, safe.twoFactorMethod),
    failedLoginAttempts: safe.failedLoginAttempts ?? 0,
    lockedUntil: safe.lockedUntil ?? null,
  };
}

/**
 * Shared append-only audit log writer (INSERT only).
 * Mirrors every entry to data/audit-log.jsonl and freezes the in-memory object.
 * Never exposes UPDATE or DELETE operations.
 */
export function appendAudit(
  draft: KlbaDatabase,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  action: string,
  table: string,
  recordId: string,
  oldValue: Record<string, unknown> | null,
  newValue: Record<string, unknown> | null,
  meta?: { ipAddress?: string; device?: string }
): AuditLogEntry {
  const ctx = getCurrentAuditContext();
  const nowIso = new Date().toISOString();
  const entry: AuditLogEntry = Object.freeze({
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    time: nowIso,
    timestamp: nowIso,
    user: actor.name,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    actorRole: actor.role,
    action,
    table,
    entityType: table,
    recordId,
    entityId: recordId,
    oldValue: oldValue ? { ...oldValue } : null,
    newValue: newValue ? { ...newValue } : null,
    ipAddress: meta?.ipAddress ?? ctx.ipAddress,
    device: meta?.device ?? ctx.device,
  });

  // Strict INSERT-only append
  draft.auditLog.unshift(entry);

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.appendFileSync(AUDIT_LEDGER_PATH, `${JSON.stringify(entry)}\n`, 'utf-8');
  } catch {
    // Primary snapshot still persists via withDbLock
  }

  return entry;
}

/**
 * Read-only query helper over the append-only audit_log table.
 */
export function queryAuditLog(
  filters: {
    user?: string;
    table?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  } = {}
): AuditLogEntry[] {
  const dbRef = ensureLoaded();
  const userFilter = (filters.user || '').trim().toLowerCase();
  const tableFilter = (filters.table || '').trim().toLowerCase();
  const actionFilter = (filters.action || '').trim().toLowerCase();
  const fromMs = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00.000Z`).getTime() : null;
  const toMs = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999Z`).getTime() : null;
  const q = (filters.search || '').trim().toLowerCase();

  return dbRef.auditLog.filter((row) => {
    const rowTime = row.time ?? row.timestamp;
    const rowUser = (row.user ?? row.actorName).toLowerCase();
    const rowTable = (row.table ?? row.entityType).toLowerCase();
    const rowAction = row.action.toLowerCase();
    const rowRecord = (row.recordId ?? row.entityId).toLowerCase();

    if (userFilter && !rowUser.includes(userFilter) && row.actorId.toLowerCase() !== userFilter) {
      return false;
    }
    if (tableFilter && rowTable !== tableFilter) {
      return false;
    }
    if (actionFilter && rowAction !== actionFilter) {
      return false;
    }
    if (fromMs !== null && Number.isFinite(fromMs)) {
      if (new Date(rowTime).getTime() < fromMs) return false;
    }
    if (toMs !== null && Number.isFinite(toMs)) {
      if (new Date(rowTime).getTime() > toMs) return false;
    }
    if (q) {
      const haystack = [
        row.id,
        rowUser,
        row.role ?? row.actorRole,
        rowAction,
        rowTable,
        rowRecord,
        row.ipAddress ?? '',
        row.device ?? '',
        JSON.stringify(row.oldValue ?? {}),
        JSON.stringify(row.newValue ?? {}),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function getAuditLedgerPath(): string {
  return AUDIT_LEDGER_PATH;
}
