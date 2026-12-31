import crypto from 'node:crypto';
import type { KlbaDatabase, StoredUser } from './seed';
import { hashPassword } from './seed';
import { appendAudit } from './store';
import {
  ensureVerifiedAnimalsHaveCertificates,
  formatFarmerAddress,
  syncActiveCertificatesForFarm,
  syncActiveCertificatesForFarmer,
  syncActiveCertificatesFromAnimal,
} from './certificates';
import type {
  Animal,
  AnimalClass,
  AnimalStatus,
  BreedPurpose,
  Farm,
  Farmer,
  Lactation,
  MilkEntry,
  OfficeSyncEntityCounts,
  OfficeSyncRunEntry,
  OfficeSyncState,
  OfficeSyncSummary,
  Sex,
  User,
} from '../src/domain/types';

export const OFFICE_SYNC_ACTOR: Pick<User, 'id' | 'name' | 'role'> = {
  id: 'system-office-mysql-sync',
  name: 'Office MySQL Sync',
  role: 'it_admin',
};

const MAX_ITEMS_PER_ENTITY = 500;
const MAX_SAMPLE_ERRORS = 12;
const MAX_HISTORY_ENTRIES = 50;

const VALID_CLASSES: ReadonlySet<AnimalClass> = new Set([
  'Pool',
  'Foundation',
  'Purebred',
  'Pedigree',
]);

const VALID_STATUSES: ReadonlySet<AnimalStatus> = new Set([
  'draft',
  'pending_verification',
  'verified',
  'rejected',
]);

const VALID_SEXES: ReadonlySet<Sex> = new Set(['female', 'male']);

const VALID_PURPOSES: ReadonlySet<BreedPurpose> = new Set([
  'dairy',
  'beef',
  'both',
  'unknown',
]);

export interface SyncFarmerInput {
  legacyId?: unknown;
  fullName?: unknown;
  email?: unknown;
  phone?: unknown;
  nationalIdOrReg?: unknown;
  county?: unknown;
  type?: unknown;
  poBox?: unknown;
  town?: unknown;
  postalCode?: unknown;
  verified?: unknown;
  registrationFeePaid?: unknown;
}

export interface SyncFarmInput {
  legacyHerdId?: unknown;
  herdNumber?: unknown;
  farmerLegacyId?: unknown;
  farmerEmail?: unknown;
  farmerId?: unknown;
  name?: unknown;
  county?: unknown;
  subCounty?: unknown;
  ward?: unknown;
  physicalLocation?: unknown;
  sizeAcres?: unknown;
  productionType?: unknown;
  speciesKept?: unknown;
  lat?: unknown;
  lng?: unknown;
  verified?: unknown;
  continuing?: unknown;
  registrationFeePaid?: unknown;
}

export interface SyncAnimalInput {
  legacyId?: unknown;
  tempRef?: unknown;
  kNumber?: unknown;
  regNumber?: unknown;
  farmLegacyHerdId?: unknown;
  herdNumber?: unknown;
  farmId?: unknown;
  name?: unknown;
  earTag?: unknown;
  breedId?: unknown;
  breedCode?: unknown;
  breedName?: unknown;
  sex?: unknown;
  birthDate?: unknown;
  animalClass?: unknown;
  status?: unknown;
  damLegacyId?: unknown;
  damKNumber?: unknown;
  sireLegacyId?: unknown;
  sireKNumber?: unknown;
  birthWeightKg?: unknown;
  colourMarkings?: unknown;
  notes?: unknown;
  certificateReleased?: unknown;
}

export interface SyncMilkEntryInput {
  legacyId?: unknown;
  animalLegacyId?: unknown;
  animalKNumber?: unknown;
  earTag?: unknown;
  animalId?: unknown;
  date?: unknown;
  morningYield?: unknown;
  eveningYield?: unknown;
  totalYield?: unknown;
  lactationNumber?: unknown;
  calvingDate?: unknown;
  notes?: unknown;
  verified?: unknown;
  fatPercent?: unknown;
  proteinPercent?: unknown;
  cellCount?: unknown;
  lactose?: unknown;
  sampleNumber?: unknown;
}

export interface OfficeSyncBatchInput {
  source?: unknown;
  farmers?: unknown;
  farms?: unknown;
  animals?: unknown;
  milkEntries?: unknown;
}

export interface OfficeSyncAuthResult {
  ok: boolean;
  status: number;
  error?: string;
}

export function isOfficeSyncConfigured(): boolean {
  const key = (process.env.OFFICE_SYNC_API_KEY || '').trim();
  return key.length >= 16;
}

export function verifyOfficeSyncAuth(
  authorizationHeader: string | undefined,
  syncKeyHeader: string | undefined
): OfficeSyncAuthResult {
  const expected = (process.env.OFFICE_SYNC_API_KEY || '').trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error:
        'Office MySQL sync is not enabled yet. Set OFFICE_SYNC_API_KEY (at least 16 characters) in your server environment secrets.',
    };
  }
  if (expected.length < 16) {
    return {
      ok: false,
      status: 503,
      error:
        'OFFICE_SYNC_API_KEY is too short. Use a random secret of at least 16 characters.',
    };
  }

  let provided = '';
  if (typeof authorizationHeader === 'string' && authorizationHeader.startsWith('Bearer ')) {
    provided = authorizationHeader.slice('Bearer '.length).trim();
  } else if (typeof syncKeyHeader === 'string') {
    provided = syncKeyHeader.trim();
  }

  if (!provided) {
    return { ok: false, status: 401, error: 'Missing sync API key header.' };
  }

  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const providedHash = crypto.createHash('sha256').update(provided, 'utf8').digest();
  if (!crypto.timingSafeEqual(expectedHash, providedHash)) {
    return { ok: false, status: 401, error: 'Invalid sync API key.' };
  }

  return { ok: true, status: 200 };
}

function cleanStr(value: unknown, maxLen = 160): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    return '';
  }
  return String(value).replace(/\u0000/g, '').trim().slice(0, maxLen);
}

function cleanOptionalStr(value: unknown, maxLen = 160): string | undefined {
  const out = cleanStr(value, maxLen);
  return out ? out : undefined;
}

function cleanDateOnly(value: unknown): string | null {
  const raw = cleanStr(value, 32);
  if (!raw) return null;
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime())) return isoMatch[1];
  }
  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function cleanNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function cleanBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase();
    if (norm === 'true' || norm === '1' || norm === 'yes' || norm === 'y') return true;
    if (norm === 'false' || norm === '0' || norm === 'no' || norm === 'n') return false;
  }
  return fallback;
}

function normalizeSex(value: unknown): Sex | null {
  const s = cleanStr(value, 16).toLowerCase();
  if (s === 'female' || s === 'f' || s === 'cow' || s === 'heifer' || s === 'doe' || s === 'ewe' || s === 'sow' || s === 'hen') {
    return 'female';
  }
  if (s === 'male' || s === 'm' || s === 'bull' || s === 'steer' || s === 'buck' || s === 'ram' || s === 'boar' || s === 'cock') {
    return 'male';
  }
  return VALID_SEXES.has(s as Sex) ? (s as Sex) : null;
}

function normalizeAnimalClass(value: unknown): AnimalClass {
  const raw = cleanStr(value, 32).toLowerCase();
  if (raw === 'pb' || raw === 'pedigree') return 'Pedigree';
  if (raw === 'pr' || raw === 'purebred' || raw === 'pure') return 'Purebred';
  if (raw === 'fn' || raw === 'foundation' || raw === 'f') return 'Foundation';
  if (raw === 'pl' || raw === 'pool' || raw === 'grade' || raw === 'p') return 'Pool';
  const title = raw ? `${raw[0].toUpperCase()}${raw.slice(1)}` : '';
  return VALID_CLASSES.has(title as AnimalClass) ? (title as AnimalClass) : 'Pool';
}

function normalizeStatus(value: unknown, hasKNumber: boolean): AnimalStatus {
  const s = cleanStr(value, 32).toLowerCase().replace(/\s+/g, '_');
  if (VALID_STATUSES.has(s as AnimalStatus)) return s as AnimalStatus;
  if (s === 'active' || s === 'approved' || s === 'registered') return 'verified';
  if (s === 'pending') return 'pending_verification';
  return hasKNumber ? 'verified' : 'pending_verification';
}

function makeEmptyCounts(): OfficeSyncEntityCounts {
  return { created: 0, updated: 0, skipped: 0, failed: 0 };
}

function ensureSyncState(draft: KlbaDatabase): OfficeSyncState {
  if (!draft.officeSync || typeof draft.officeSync !== 'object') {
    draft.officeSync = {
      lastSyncAt: null,
      lastSource: null,
      lastSummary: null,
      history: [],
    };
  }
  if (!Array.isArray(draft.officeSync.history)) {
    draft.officeSync.history = [];
  }
  return draft.officeSync;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveBreedId(draft: KlbaDatabase, input: SyncAnimalInput): string | null {
  const byId = cleanStr(input.breedId, 64);
  if (byId && draft.breeds.some((b) => b.id === byId)) return byId;

  const byCode = cleanStr(input.breedCode, 24).toUpperCase();
  if (byCode) {
    const match = draft.breeds.find((b) => b.code.toUpperCase() === byCode);
    if (match) return match.id;
  }

  const byName = cleanStr(input.breedName, 80).toLowerCase();
  if (byName) {
    const match = draft.breeds.find(
      (b) =>
        b.name.toLowerCase() === byName ||
        b.name.toLowerCase().includes(byName) ||
        byName.includes(b.name.toLowerCase())
    );
    if (match) return match.id;
  }

  return null;
}

function findAnimalRef(
  draft: KlbaDatabase,
  opts: { id?: string; legacyId?: string; kNumber?: string; earTag?: string }
): Animal | undefined {
  if (opts.id) {
    const match = draft.animals.find((a) => a.id === opts.id);
    if (match) return match;
  }
  if (opts.legacyId) {
    const match = draft.animals.find((a) => a.legacyId === opts.legacyId);
    if (match) return match;
  }
  if (opts.kNumber) {
    const norm = opts.kNumber.toUpperCase();
    const match = draft.animals.find((a) => (a.kNumber || '').toUpperCase() === norm);
    if (match) return match;
  }
  if (opts.earTag) {
    const norm = opts.earTag.toUpperCase();
    const match = draft.animals.find((a) => (a.earTag || '').toUpperCase() === norm);
    if (match) return match;
  }
  return undefined;
}

function makeSyncId(prefix: string): string {
  return `${prefix}-sync-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function assignDefined<T extends object>(
  target: T,
  patch: Partial<T>
): boolean {
  let changed = false;
  for (const key of Object.keys(patch) as Array<keyof T>) {
    const nextVal = patch[key];
    if (nextVal === undefined) continue;
    if (target[key] !== nextVal) {
      target[key] = nextVal as T[keyof T];
      changed = true;
    }
  }
  return changed;
}

/**
 * Applies a validated office MySQL push-sync batch atomically inside withDbLock.
 * Matches existing records by legacyId/legacyHerdId, email, herdNumber, kNumber,
 * or earTag so re-running syncs is idempotent and never duplicates records.
 */
export function applyOfficeSyncBatch(
  draft: KlbaDatabase,
  payload: OfficeSyncBatchInput,
  baseUrl: string
): { run: OfficeSyncRunEntry; errors: string[] } {
  const startedAt = Date.now();
  const nowIso = new Date().toISOString();
  const source = cleanStr(payload.source, 80) || 'mysql-office';

  const farmersRaw = Array.isArray(payload.farmers) ? payload.farmers : [];
  const farmsRaw = Array.isArray(payload.farms) ? payload.farms : [];
  const animalsRaw = Array.isArray(payload.animals) ? payload.animals : [];
  const milkRaw = Array.isArray(payload.milkEntries) ? payload.milkEntries : [];

  if (
    farmersRaw.length > MAX_ITEMS_PER_ENTITY ||
    farmsRaw.length > MAX_ITEMS_PER_ENTITY ||
    animalsRaw.length > MAX_ITEMS_PER_ENTITY ||
    milkRaw.length > MAX_ITEMS_PER_ENTITY
  ) {
    throw new Error(
      `Each entity array in a single sync request may contain at most ${MAX_ITEMS_PER_ENTITY} records. Send larger datasets in chunks.`
    );
  }

  const summary: OfficeSyncSummary = {
    farmers: makeEmptyCounts(),
    farms: makeEmptyCounts(),
    animals: makeEmptyCounts(),
    milkEntries: makeEmptyCounts(),
    certificatesIssued: 0,
    certificatesSynced: 0,
  };
  const errors: string[] = [];
  const recordError = (msg: string) => {
    errors.push(msg.slice(0, 240));
  };

  const touchedFarmerIds = new Set<string>();
  const touchedFarmIds = new Set<string>();
  const touchedAnimalIds = new Set<string>();
  const prevFarmerSnapshots = new Map<
    string,
    { fullName: string; farmAddresses: Record<string, string> }
  >();
  const prevFarmAddresses = new Map<string, string>();

  // 1. Farmers
  farmersRaw.forEach((raw, idx) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as SyncFarmerInput;
    const legacyId = cleanOptionalStr(item.legacyId, 80);
    const fullName = cleanStr(item.fullName, 140);
    const emailRaw = cleanStr(item.email, 160).toLowerCase();
    const email = isValidEmail(emailRaw) ? emailRaw : '';
    const phone = cleanStr(item.phone, 40) || '';
    const nationalIdOrReg = cleanStr(item.nationalIdOrReg, 60) || '';
    const county = cleanStr(item.county, 80) || 'Unspecified';

    if (!fullName) {
      summary.farmers.failed += 1;
      recordError(`farmers[${idx}]: fullName is required.`);
      return;
    }
    if (!legacyId && !email) {
      summary.farmers.failed += 1;
      recordError(`farmers[${idx}] (${fullName}): legacyId or valid email is required.`);
      return;
    }

    const poBox = cleanOptionalStr(item.poBox, 40);
    const town = cleanOptionalStr(item.town, 80);
    const postalCode = cleanOptionalStr(item.postalCode, 20);
    const type: 'individual' | 'business' =
      cleanStr(item.type, 20).toLowerCase() === 'business' ? 'business' : 'individual';

    let existing =
      (legacyId ? draft.farmers.find((f) => f.legacyId === legacyId) : undefined) ||
      (email ? draft.farmers.find((f) => f.email.toLowerCase() === email) : undefined) ||
      (nationalIdOrReg
        ? draft.farmers.find((f) => f.nationalIdOrReg && f.nationalIdOrReg === nationalIdOrReg)
        : undefined);

    if (existing) {
      const farmAddresses: Record<string, string> = {};
      for (const fm of draft.farms.filter((f) => f.farmerId === existing!.id)) {
        farmAddresses[fm.id] = formatFarmerAddress(existing, fm);
      }
      prevFarmerSnapshots.set(existing.id, { fullName: existing.fullName, farmAddresses });

      const changed = assignDefined(existing, {
        legacyId: legacyId ?? existing.legacyId,
        fullName,
        email: email || existing.email,
        phone: phone || existing.phone,
        nationalIdOrReg: nationalIdOrReg || existing.nationalIdOrReg,
        county: county || existing.county,
        type,
        verified: item.verified !== undefined ? cleanBool(item.verified, existing.verified) : existing.verified,
        registrationFeePaid:
          item.registrationFeePaid !== undefined
            ? cleanBool(item.registrationFeePaid, existing.registrationFeePaid)
            : existing.registrationFeePaid,
      });

      let addrChanged = false;
      if (poBox || town || postalCode) {
        const nextAddr = {
          poBox: poBox ?? existing.postalAddress?.poBox ?? '',
          town: town ?? existing.postalAddress?.town ?? county,
          postalCode: postalCode ?? existing.postalAddress?.postalCode ?? '',
        };
        if (
          existing.postalAddress?.poBox !== nextAddr.poBox ||
          existing.postalAddress?.town !== nextAddr.town ||
          existing.postalAddress?.postalCode !== nextAddr.postalCode
        ) {
          existing.postalAddress = nextAddr;
          addrChanged = true;
        }
      }

      if (changed || addrChanged) {
        existing.lastModifiedAt = nowIso;
        existing.lastModifiedBy = OFFICE_SYNC_ACTOR.id;
        existing.lastModifiedByName = OFFICE_SYNC_ACTOR.name;
        existing.lastModifiedByRole = OFFICE_SYNC_ACTOR.role;
        existing.lastModifiedReason = `Synced from ${source}`;
        summary.farmers.updated += 1;
        touchedFarmerIds.add(existing.id);
      } else {
        summary.farmers.skipped += 1;
      }
      return;
    }

    const fallbackEmail =
      email || `synced-${crypto.createHash('sha1').update(legacyId || fullName).digest('hex').slice(0, 10)}@sync.invalid`;
    let ownerUser = draft.users.find((u) => u.email.toLowerCase() === fallbackEmail.toLowerCase());
    if (!ownerUser) {
      ownerUser = {
        id: makeSyncId('u-farmer'),
        name: fullName,
        email: fallbackEmail,
        phone: phone || '—',
        role: 'farmer',
        specializations: [],
        region: county,
        blocked: false,
        active: true,
        twoFactorEnabled: false,
        twoFactorRequired: false,
        twoFactorMethod: 'sms',
        failedLoginAttempts: 0,
        lockedUntil: null,
        createdAt: nowIso,
        legacyId,
        // Unusable random password hash until the farmer claims/resets their account
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      } satisfies StoredUser;
      draft.users.push(ownerUser);
    }

    const verified = cleanBool(item.verified, true);
    const created: Farmer = {
      id: makeSyncId('fm'),
      userId: ownerUser.id,
      type,
      accountType: type === 'business' ? 'company' : 'individual',
      fullName,
      nationalIdOrReg: nationalIdOrReg || legacyId || 'On file',
      phone: phone || '—',
      email: fallbackEmail,
      postalAddress:
        poBox || town || postalCode
          ? {
              poBox: poBox || '',
              town: town || county,
              postalCode: postalCode || '',
            }
          : undefined,
      county,
      emailVerified: Boolean(email),
      verified,
      verifiedAt: verified ? nowIso : undefined,
      verifiedBy: verified ? OFFICE_SYNC_ACTOR.id : undefined,
      verifiedByName: verified ? OFFICE_SYNC_ACTOR.name : undefined,
      registrationFeePaid: cleanBool(item.registrationFeePaid, verified),
      lastModifiedAt: nowIso,
      lastModifiedBy: OFFICE_SYNC_ACTOR.id,
      lastModifiedByName: OFFICE_SYNC_ACTOR.name,
      lastModifiedByRole: OFFICE_SYNC_ACTOR.role,
      lastModifiedReason: `Imported from ${source}`,
      legacyId,
    };
    draft.farmers.push(created);
    summary.farmers.created += 1;
    touchedFarmerIds.add(created.id);
  });

  // 2. Farms
  farmsRaw.forEach((raw, idx) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as SyncFarmInput;
    const legacyHerdId = cleanOptionalStr(item.legacyHerdId, 80);
    const herdNumber = cleanOptionalStr(item.herdNumber, 60);
    const name = cleanStr(item.name, 140);
    const county = cleanStr(item.county, 80) || 'Unspecified';
    const subCounty = cleanStr(item.subCounty, 80) || county;

    if (!name) {
      summary.farms.failed += 1;
      recordError(`farms[${idx}]: name is required.`);
      return;
    }
    if (!legacyHerdId && !herdNumber) {
      summary.farms.failed += 1;
      recordError(`farms[${idx}] (${name}): legacyHerdId or herdNumber is required.`);
      return;
    }

    const farmerLegacyId = cleanOptionalStr(item.farmerLegacyId, 80);
    const farmerEmail = cleanStr(item.farmerEmail, 160).toLowerCase();
    const farmerIdRef = cleanOptionalStr(item.farmerId, 80);

    const ownerFarmer =
      (farmerIdRef ? draft.farmers.find((f) => f.id === farmerIdRef) : undefined) ||
      (farmerLegacyId ? draft.farmers.find((f) => f.legacyId === farmerLegacyId) : undefined) ||
      (farmerEmail ? draft.farmers.find((f) => f.email.toLowerCase() === farmerEmail) : undefined);

    let existing =
      (legacyHerdId ? draft.farms.find((f) => f.legacyHerdId === legacyHerdId) : undefined) ||
      (herdNumber
        ? draft.farms.find((f) => (f.herdNumber || '').toUpperCase() === herdNumber.toUpperCase())
        : undefined);

    if (!existing && !ownerFarmer) {
      summary.farms.failed += 1;
      recordError(`farms[${idx}] (${name}): linked farmer not found.`);
      return;
    }

    const prodRaw = cleanStr(item.productionType, 20).toLowerCase() as BreedPurpose;
    const productionType = VALID_PURPOSES.has(prodRaw) ? prodRaw : undefined;
    const sizeAcres = cleanNumber(item.sizeAcres, 0, 1_000_000) ?? undefined;
    const lat = cleanNumber(item.lat, -90, 90);
    const lng = cleanNumber(item.lng, -180, 180);
    const speciesKept = Array.isArray(item.speciesKept)
      ? item.speciesKept
          .map((s) => cleanStr(s, 32).toLowerCase())
          .filter(Boolean)
          .slice(0, 10)
      : undefined;

    if (existing) {
      const ownerForAddr = draft.farmers.find((fm) => fm.id === existing!.farmerId);
      prevFarmAddresses.set(existing.id, formatFarmerAddress(ownerForAddr, existing));

      const changed = assignDefined(existing, {
        legacyHerdId: legacyHerdId ?? existing.legacyHerdId,
        herdNumber: herdNumber ?? existing.herdNumber,
        farmerId: ownerFarmer ? ownerFarmer.id : existing.farmerId,
        name,
        county: county || existing.county,
        subCounty: subCounty || existing.subCounty,
        ward: cleanOptionalStr(item.ward, 80),
        physicalLocation: cleanOptionalStr(item.physicalLocation, 200),
        sizeAcres,
        productionType,
        verified: item.verified !== undefined ? cleanBool(item.verified, existing.verified) : existing.verified,
        continuing:
          item.continuing !== undefined ? cleanBool(item.continuing, existing.continuing) : existing.continuing,
        registrationFeePaid:
          item.registrationFeePaid !== undefined
            ? cleanBool(item.registrationFeePaid, existing.registrationFeePaid)
            : existing.registrationFeePaid,
      });

      let extraChanged = false;
      if (lat !== null && lng !== null) {
        if (existing.locationCoords?.lat !== lat || existing.locationCoords?.lng !== lng) {
          existing.locationCoords = { lat, lng };
          extraChanged = true;
        }
      }
      if (speciesKept && speciesKept.length > 0) {
        const prev = (existing.speciesKept || []).join(',');
        if (prev !== speciesKept.join(',')) {
          existing.speciesKept = speciesKept;
          extraChanged = true;
        }
      }
      if (existing.verified && existing.status !== 'blocked') {
        existing.status = 'verified';
      }

      if (changed || extraChanged) {
        existing.lastModifiedAt = nowIso;
        existing.lastModifiedBy = OFFICE_SYNC_ACTOR.id;
        existing.lastModifiedByName = OFFICE_SYNC_ACTOR.name;
        existing.lastModifiedByRole = OFFICE_SYNC_ACTOR.role;
        existing.lastModifiedReason = `Synced from ${source}`;
        summary.farms.updated += 1;
        touchedFarmIds.add(existing.id);
      } else {
        summary.farms.skipped += 1;
      }
      return;
    }

    const verified = cleanBool(item.verified, true);
    const created: Farm = {
      id: makeSyncId('farm'),
      farmerId: ownerFarmer!.id,
      herdNumber: herdNumber || null,
      name,
      county,
      subCounty,
      ward: cleanOptionalStr(item.ward, 80),
      physicalLocation: cleanOptionalStr(item.physicalLocation, 200),
      locationCoords: lat !== null && lng !== null ? { lat, lng } : undefined,
      sizeAcres,
      speciesKept: speciesKept && speciesKept.length > 0 ? speciesKept : ['cattle'],
      productionType: productionType || 'both',
      status: verified ? 'verified' : 'paid',
      verified,
      verifiedAt: verified ? nowIso : undefined,
      verifiedBy: verified ? OFFICE_SYNC_ACTOR.id : undefined,
      verifiedByName: verified ? OFFICE_SYNC_ACTOR.name : undefined,
      continuing: cleanBool(item.continuing, true),
      registrationFeePaid: cleanBool(item.registrationFeePaid, verified),
      legacyHerdId,
      lastModifiedAt: nowIso,
      lastModifiedBy: OFFICE_SYNC_ACTOR.id,
      lastModifiedByName: OFFICE_SYNC_ACTOR.name,
      lastModifiedByRole: OFFICE_SYNC_ACTOR.role,
      lastModifiedReason: `Imported from ${source}`,
      createdAt: nowIso,
    };
    draft.farms.push(created);
    summary.farms.created += 1;
    touchedFarmIds.add(created.id);
  });

  // 3. Animals (Pass 1: create/update rows; Pass 2: link dam/sire lineage even when out-of-order)
  const pendingLineageLinks: Array<{ animal: Animal; input: SyncAnimalInput }> = [];

  animalsRaw.forEach((raw, idx) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as SyncAnimalInput;
    const legacyId = cleanOptionalStr(item.legacyId, 80);
    const kNumber = cleanOptionalStr(item.kNumber, 40)?.toUpperCase();
    const earTag = cleanStr(item.earTag, 60);
    const name = cleanStr(item.name, 140);
    const sex = normalizeSex(item.sex);
    const birthDate = cleanDateOnly(item.birthDate);
    const breedId = resolveBreedId(draft, item);

    if (!name) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}]: name is required.`);
      return;
    }
    if (!legacyId && !kNumber && !earTag) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}] (${name}): legacyId, kNumber, or earTag is required.`);
      return;
    }
    if (!sex) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}] (${name}): valid sex (male/female) is required.`);
      return;
    }
    if (!birthDate) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}] (${name}): valid birthDate (YYYY-MM-DD) is required.`);
      return;
    }
    if (!breedId) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}] (${name}): breedId, breedCode, or breedName did not match any KLBA breed.`);
      return;
    }

    const farmLegacyHerdId = cleanOptionalStr(item.farmLegacyHerdId, 80);
    const herdNumber = cleanOptionalStr(item.herdNumber, 60);
    const farmIdRef = cleanOptionalStr(item.farmId, 80);
    const farm =
      (farmIdRef ? draft.farms.find((f) => f.id === farmIdRef) : undefined) ||
      (farmLegacyHerdId ? draft.farms.find((f) => f.legacyHerdId === farmLegacyHerdId) : undefined) ||
      (herdNumber
        ? draft.farms.find((f) => (f.herdNumber || '').toUpperCase() === herdNumber.toUpperCase())
        : undefined);

    const existing = findAnimalRef(draft, { legacyId, kNumber, earTag });

    if (!existing && !farm) {
      summary.animals.failed += 1;
      recordError(`animals[${idx}] (${name}): linked farm not found.`);
      return;
    }

    const animalClass = normalizeAnimalClass(item.animalClass);
    const status = normalizeStatus(item.status, Boolean(kNumber));
    const regNumber = cleanOptionalStr(item.regNumber, 60);
    const birthWeightKg = cleanNumber(item.birthWeightKg, 0, 2000);
    const colourMarkings = cleanOptionalStr(item.colourMarkings, 160);
    const notes = cleanOptionalStr(item.notes, 500);
    const certReleased =
      item.certificateReleased !== undefined ? cleanBool(item.certificateReleased, true) : undefined;

    if (existing) {
      const changed = assignDefined(existing, {
        legacyId: legacyId ?? existing.legacyId,
        kNumber: kNumber ?? existing.kNumber,
        regNumber: regNumber ?? existing.regNumber,
        farmId: farm ? farm.id : existing.farmId,
        name,
        earTag: earTag || existing.earTag,
        breedId,
        sex,
        birthDate,
        animalClass,
        status,
        birthWeightKg: birthWeightKg !== null ? birthWeightKg : existing.birthWeightKg,
        colourMarkings: colourMarkings ?? existing.colourMarkings,
        notes: notes ?? existing.notes,
        certificateReleased: certReleased ?? existing.certificateReleased,
      });

      pendingLineageLinks.push({ animal: existing, input: item });
      if (changed) {
        existing.lastModifiedAt = nowIso;
        existing.lastModifiedBy = OFFICE_SYNC_ACTOR.id;
        existing.lastModifiedByName = OFFICE_SYNC_ACTOR.name;
        existing.lastModifiedByRole = OFFICE_SYNC_ACTOR.role;
        existing.lastModifiedReason = `Synced from ${source}`;
        summary.animals.updated += 1;
        touchedAnimalIds.add(existing.id);
      } else {
        summary.animals.skipped += 1;
      }
      return;
    }

    const ownerFarmer = draft.farmers.find((fm) => fm.id === farm!.farmerId);
    const ownerAddress = formatFarmerAddress(ownerFarmer, farm);
    const tempRef =
      cleanOptionalStr(item.tempRef, 60) ||
      `SYNC-${(legacyId || kNumber || earTag).replace(/[^A-Za-z0-9-]/g, '').slice(0, 18)}`;

    const created: Animal = {
      id: makeSyncId('an'),
      tempRef,
      kNumber: kNumber || null,
      regNumber: regNumber || null,
      farmId: farm!.id,
      name,
      earTag: earTag || tempRef,
      breedId,
      sex,
      birthDate,
      damId: null,
      sireId: null,
      birthWeightKg,
      colourMarkings,
      notes,
      animalClass,
      ruleVersionUsed: 1,
      certificateReleased: certReleased ?? (status === 'verified'),
      breederFarmerId: ownerFarmer?.id,
      breederName: ownerFarmer?.fullName || farm!.name,
      breederAddress: ownerAddress,
      currentOwnerName: ownerFarmer?.fullName || farm!.name,
      currentOwnerAddress: ownerAddress,
      status,
      verificationRoute: 'office',
      firstPaymentAmount: 0,
      createdAt: nowIso,
      verifiedAt: status === 'verified' ? nowIso : undefined,
      verifiedBy: status === 'verified' ? OFFICE_SYNC_ACTOR.id : undefined,
      verifiedByName: status === 'verified' ? OFFICE_SYNC_ACTOR.name : undefined,
      lastModifiedAt: nowIso,
      lastModifiedBy: OFFICE_SYNC_ACTOR.id,
      lastModifiedByName: OFFICE_SYNC_ACTOR.name,
      lastModifiedByRole: OFFICE_SYNC_ACTOR.role,
      lastModifiedReason: `Imported from ${source}`,
      legacyId,
    };

    draft.animals.push(created);
    pendingLineageLinks.push({ animal: created, input: item });
    summary.animals.created += 1;
    touchedAnimalIds.add(created.id);
  });

  // Pass 2: link dam/sire lineage references across newly imported and pre-existing animals
  for (const { animal, input } of pendingLineageLinks) {
    let linked = false;
    const damLegacy = cleanOptionalStr(input.damLegacyId, 80);
    const damK = cleanOptionalStr(input.damKNumber, 40)?.toUpperCase();
    if (damLegacy || damK) {
      const dam = findAnimalRef(draft, { legacyId: damLegacy, kNumber: damK });
      if (dam && dam.id !== animal.id && animal.damId !== dam.id) {
        animal.damId = dam.id;
        linked = true;
      }
    }
    const sireLegacy = cleanOptionalStr(input.sireLegacyId, 80);
    const sireK = cleanOptionalStr(input.sireKNumber, 40)?.toUpperCase();
    if (sireLegacy || sireK) {
      const sire = findAnimalRef(draft, { legacyId: sireLegacy, kNumber: sireK });
      if (sire && sire.id !== animal.id && animal.sireId !== sire.id) {
        animal.sireId = sire.id;
        linked = true;
      }
    }
    if (linked) {
      touchedAnimalIds.add(animal.id);
    }
  }

  // 4. Milk Entries
  milkRaw.forEach((raw, idx) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as SyncMilkEntryInput;
    const animal = findAnimalRef(draft, {
      id: cleanOptionalStr(item.animalId, 80),
      legacyId: cleanOptionalStr(item.animalLegacyId, 80),
      kNumber: cleanOptionalStr(item.animalKNumber, 40)?.toUpperCase(),
      earTag: cleanOptionalStr(item.earTag, 60),
    });
    const date = cleanDateOnly(item.date);
    if (!animal) {
      summary.milkEntries.failed += 1;
      recordError(`milkEntries[${idx}]: linked animal not found.`);
      return;
    }
    if (!date) {
      summary.milkEntries.failed += 1;
      recordError(`milkEntries[${idx}] (${animal.name}): valid date (YYYY-MM-DD) is required.`);
      return;
    }

    const morningYield = cleanNumber(item.morningYield, 0, 200) ?? 0;
    const eveningYield = cleanNumber(item.eveningYield, 0, 200) ?? 0;
    const explicitTotal = cleanNumber(item.totalYield, 0, 400);
    const totalYield =
      explicitTotal !== null ? explicitTotal : Number((morningYield + eveningYield).toFixed(2));
    if (totalYield <= 0) {
      summary.milkEntries.failed += 1;
      recordError(`milkEntries[${idx}] (${animal.name} ${date}): yield must be greater than 0.`);
      return;
    }

    const lactNum = Math.max(1, Math.round(cleanNumber(item.lactationNumber, 1, 30) ?? 1));
    let lactation: Lactation | undefined = draft.lactations.find(
      (l) => l.animalId === animal.id && l.lactationNumber === lactNum
    );
    if (!lactation) {
      lactation = {
        id: makeSyncId('lac'),
        animalId: animal.id,
        farmId: animal.farmId,
        lactationNumber: lactNum,
        calvingDate: cleanDateOnly(item.calvingDate) || date,
        status: 'active',
        unresolvedFlags: false,
      };
      draft.lactations.push(lactation);
    }

    const legacyId = cleanOptionalStr(item.legacyId, 80);
    const clientSubmissionId = legacyId ? `mysql:${legacyId}` : undefined;
    const existing =
      (clientSubmissionId
        ? draft.milkEntries.find((m) => m.clientSubmissionId === clientSubmissionId)
        : undefined) ||
      draft.milkEntries.find((m) => m.animalId === animal.id && m.date === date);

    const fatPercent = cleanNumber(item.fatPercent, 0, 20);
    const proteinPercent = cleanNumber(item.proteinPercent, 0, 20);
    const cellCount = cleanNumber(item.cellCount, 0, 20_000_000);
    const lactose = cleanNumber(item.lactose, 0, 20);
    const sampleNumber = cleanOptionalStr(item.sampleNumber, 40);
    const hasLab =
      fatPercent !== null || proteinPercent !== null || cellCount !== null || lactose !== null;
    const verified = cleanBool(item.verified, true);
    const notes = cleanStr(item.notes, 300);

    if (existing) {
      const changed = assignDefined(existing, {
        farmId: animal.farmId,
        lactationId: lactation.id,
        date,
        morningYield,
        eveningYield,
        totalYield,
        notes: notes || existing.notes,
        verified,
        clientSubmissionId: clientSubmissionId ?? existing.clientSubmissionId,
      });
      let labChanged = false;
      if (hasLab) {
        const nextLab = {
          fatPercent: fatPercent ?? existing.labResult?.fatPercent ?? 0,
          proteinPercent: proteinPercent ?? existing.labResult?.proteinPercent ?? 0,
          cellCount: cellCount ?? existing.labResult?.cellCount ?? 0,
          lactose: lactose ?? existing.labResult?.lactose ?? 0,
          sampleNumber: sampleNumber || existing.labResult?.sampleNumber || `SYNC-${date}`,
          recordedBy: OFFICE_SYNC_ACTOR.id,
          recordedByName: OFFICE_SYNC_ACTOR.name,
          recordedAt: nowIso,
        };
        if (
          !existing.labResult ||
          existing.labResult.fatPercent !== nextLab.fatPercent ||
          existing.labResult.proteinPercent !== nextLab.proteinPercent ||
          existing.labResult.cellCount !== nextLab.cellCount ||
          existing.labResult.lactose !== nextLab.lactose
        ) {
          existing.labResult = nextLab;
          labChanged = true;
        }
      }
      if (changed || labChanged) {
        existing.editedAt = nowIso;
        existing.editedBy = OFFICE_SYNC_ACTOR.id;
        existing.editedByName = OFFICE_SYNC_ACTOR.name;
        existing.editReason = `Synced from ${source}`;
        summary.milkEntries.updated += 1;
        touchedAnimalIds.add(animal.id);
      } else {
        summary.milkEntries.skipped += 1;
      }
      return;
    }

    const created: MilkEntry = {
      id: makeSyncId('milk'),
      animalId: animal.id,
      farmId: animal.farmId,
      lactationId: lactation.id,
      date,
      morningYield,
      eveningYield,
      totalYield,
      notes,
      source: 'milk_recorder',
      verified,
      verifiedBy: verified ? OFFICE_SYNC_ACTOR.id : undefined,
      verifiedByName: verified ? OFFICE_SYNC_ACTOR.name : undefined,
      verifiedAt: verified ? nowIso : undefined,
      labResult: hasLab
        ? {
            fatPercent: fatPercent ?? 0,
            proteinPercent: proteinPercent ?? 0,
            cellCount: cellCount ?? 0,
            lactose: lactose ?? 0,
            sampleNumber: sampleNumber || `SYNC-${date}`,
            recordedBy: OFFICE_SYNC_ACTOR.id,
            recordedByName: OFFICE_SYNC_ACTOR.name,
            recordedAt: nowIso,
          }
        : undefined,
      flagged: false,
      createdBy: OFFICE_SYNC_ACTOR.id,
      createdAt: nowIso,
      clientSubmissionId,
    };
    draft.milkEntries.push(created);
    summary.milkEntries.created += 1;
    touchedAnimalIds.add(animal.id);
  });

  // 5. Auto-sync and auto-issue certificates for updated/verified records
  const syncedCertIds = new Set<string>();
  for (const farmerId of touchedFarmerIds) {
    const synced = syncActiveCertificatesForFarmer(
      draft,
      farmerId,
      OFFICE_SYNC_ACTOR,
      `Synced owner details from ${source}`,
      prevFarmerSnapshots.get(farmerId)
    );
    for (const c of synced) syncedCertIds.add(c.id);
  }
  for (const farmId of touchedFarmIds) {
    const synced = syncActiveCertificatesForFarm(
      draft,
      farmId,
      OFFICE_SYNC_ACTOR,
      `Synced farm details from ${source}`,
      { prevFarmAddress: prevFarmAddresses.get(farmId) }
    );
    for (const c of synced) syncedCertIds.add(c.id);
  }
  for (const animalId of touchedAnimalIds) {
    const animal = draft.animals.find((a) => a.id === animalId);
    if (!animal) continue;
    const synced = syncActiveCertificatesFromAnimal(
      draft,
      animal,
      OFFICE_SYNC_ACTOR,
      `Synced animal details from ${source}`,
      { includeOffspring: true }
    );
    for (const c of synced) syncedCertIds.add(c.id);
  }
  summary.certificatesSynced = syncedCertIds.size;

  const autoCertRes = ensureVerifiedAnimalsHaveCertificates(draft, baseUrl, OFFICE_SYNC_ACTOR);
  summary.certificatesIssued = autoCertRes.issuedCertificates.length;

  const run: OfficeSyncRunEntry = {
    id: makeSyncId('syncrun'),
    receivedAt: nowIso,
    source,
    durationMs: Math.max(1, Date.now() - startedAt),
    summary,
    errorCount: errors.length,
    sampleErrors: errors.slice(0, MAX_SAMPLE_ERRORS),
  };

  const state = ensureSyncState(draft);
  state.lastSyncAt = nowIso;
  state.lastSource = source;
  state.lastSummary = summary;
  state.history.unshift(run);
  if (state.history.length > MAX_HISTORY_ENTRIES) {
    state.history = state.history.slice(0, MAX_HISTORY_ENTRIES);
  }

  appendAudit(
    draft,
    OFFICE_SYNC_ACTOR,
    'OFFICE_MYSQL_SYNC',
    'office_sync',
    run.id,
    null,
    {
      source,
      farmers: summary.farmers,
      farms: summary.farms,
      animals: summary.animals,
      milkEntries: summary.milkEntries,
      certificatesIssued: summary.certificatesIssued,
      certificatesSynced: summary.certificatesSynced,
      errorCount: run.errorCount,
    },
    { device: 'Office MySQL Sync Agent' }
  );

  return { run, errors };
}

export interface OfficeSyncStatusResponse {
  configured: boolean;
  endpointUrl: string;
  healthUrl: string;
  lastSyncAt: string | null;
  lastSource: string | null;
  lastSummary: OfficeSyncSummary | null;
  syncedCounts: {
    farmers: number;
    farms: number;
    animals: number;
    milkEntries: number;
  };
  history: OfficeSyncRunEntry[];
}

export function getOfficeSyncStatus(db: KlbaDatabase, baseUrl: string): OfficeSyncStatusResponse {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const state = db.officeSync ?? {
    lastSyncAt: null,
    lastSource: null,
    lastSummary: null,
    history: [],
  };
  return {
    configured: isOfficeSyncConfigured(),
    endpointUrl: `${cleanBase}/api/sync/mysql`,
    healthUrl: `${cleanBase}/api/sync/mysql/health`,
    lastSyncAt: state.lastSyncAt,
    lastSource: state.lastSource,
    lastSummary: state.lastSummary,
    syncedCounts: {
      farmers: db.farmers.filter((f) => Boolean(f.legacyId)).length,
      farms: db.farms.filter((f) => Boolean(f.legacyHerdId)).length,
      animals: db.animals.filter((a) => Boolean(a.legacyId)).length,
      milkEntries: db.milkEntries.filter((m) =>
        Boolean(m.clientSubmissionId && m.clientSubmissionId.startsWith('mysql:'))
      ).length,
    },
    history: state.history.slice(0, 20),
  };
}

export function buildMysqlEnvTemplate(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return [
    '# KLBA Office MySQL -> Website Sync Configuration',
    '# Save as .env next to klba-mysql-sync.mjs on your office server.',
    '# NEVER commit this file or share OFFICE_SYNC_API_KEY publicly.',
    '',
    '# Office MySQL database connection (read-only user recommended)',
    'MYSQL_HOST=127.0.0.1',
    'MYSQL_PORT=3306',
    'MYSQL_USER=klba_sync_readonly',
    'MYSQL_PASSWORD=',
    'MYSQL_DATABASE=klba_office',
    '',
    '# Website sync endpoint and matching secret key',
    `KLBA_SYNC_URL=${cleanBase}/api/sync/mysql`,
    'OFFICE_SYNC_API_KEY=',
    'KLBA_SYNC_SOURCE=klba-office-mysql',
    'KLBA_SYNC_BATCH_SIZE=250',
    '',
  ].join('\n');
}

export function buildMysqlSyncScript(): string {
  return `/**
 * KLBA Office MySQL -> Website Automatic Push Sync Agent
 *
 * Setup on your office server (Node.js 18+):
 *   1. mkdir klba-sync && cd klba-sync
 *   2. npm init -y && npm install mysql2 dotenv
 *   3. Save this file as klba-mysql-sync.mjs and fill in .env (from .env.mysql.example)
 *   4. Test connectivity:  node klba-mysql-sync.mjs --health
 *   5. Preview first sync: node klba-mysql-sync.mjs --full --dry-run
 *   6. Run first sync:     node klba-mysql-sync.mjs --full
 *   7. Schedule automatic incremental syncs (every 10 minutes):
 *        Linux cron:   */10 * * * * cd /path/to/klba-sync && /usr/bin/node klba-mysql-sync.mjs >> sync.log 2>&1
 *        Windows Task: Program = node, Arguments = klba-mysql-sync.mjs, Start in = C:\\klba-sync
 *
 * IMPORTANT: Adjust the SELECT column aliases below to match your office MySQL table/column names.
 * All SQL queries use parameterized (?) placeholders and never expose your MySQL port to the internet.
 */

import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const args = new Set(process.argv.slice(2));
const IS_HEALTH = args.has('--health');
const IS_FULL = args.has('--full');
const IS_DRY_RUN = args.has('--dry-run');

const STATE_FILE = path.resolve(process.cwd(), '.klba-sync-state.json');
const SYNC_URL = (process.env.KLBA_SYNC_URL || '').trim();
const API_KEY = (process.env.OFFICE_SYNC_API_KEY || '').trim();
const SOURCE = (process.env.KLBA_SYNC_SOURCE || 'klba-office-mysql').trim();
const BATCH_SIZE = Math.min(500, Math.max(10, Number(process.env.KLBA_SYNC_BATCH_SIZE) || 250));

function assertSafeSyncUrl(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error('KLBA_SYNC_URL is missing or not a valid URL.');
  }
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('KLBA_SYNC_URL must use HTTPS for security (HTTP is only allowed for localhost).');
  }
  return parsed;
}

function readLastCursor() {
  if (IS_FULL || !fs.existsSync(STATE_FILE)) return '1970-01-01 00:00:00';
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    return typeof parsed.lastSyncCursor === 'string' ? parsed.lastSyncCursor : '1970-01-01 00:00:00';
  } catch {
    return '1970-01-01 00:00:00';
  }
}

function writeLastCursor(cursorMysql) {
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify({ lastSyncCursor: cursorMysql, updatedAt: new Date().toISOString() }, null, 2),
    'utf-8'
  );
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function postBatch(endpointUrl, body) {
  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: \`Bearer \${API_KEY}\`,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(\`Sync HTTP \${res.status}: \${text.slice(0, 400)}\`);
  }
  return JSON.parse(text);
}

async function checkHealth(endpointUrl) {
  const healthUrl = \`\${endpointUrl.replace(/\\/+$/, '')}/health\`;
  const res = await fetch(healthUrl, {
    headers: { Authorization: \`Bearer \${API_KEY}\` },
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(\`Health check failed (HTTP \${res.status}): \${body.slice(0, 300)}\`);
  }
  console.log('Health check OK:', body);
}

async function main() {
  assertSafeSyncUrl(SYNC_URL);
  if (!API_KEY || API_KEY.length < 16) {
    throw new Error('OFFICE_SYNC_API_KEY must be set in .env (at least 16 characters).');
  }

  if (IS_HEALTH) {
    await checkHealth(SYNC_URL);
    return;
  }

  const since = readLastCursor();
  const nextCursor = new Date().toISOString().slice(0, 19).replace('T', ' ');
  console.log(\`[\${new Date().toISOString()}] Reading office MySQL changes since \${since}...\`);

  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    dateStrings: true,
  });

  try {
    // 1. Farmers / Breeders (adjust table & column names to match your MySQL schema)
    const [farmers] = await conn.execute(
      \`SELECT
         id AS legacyId,
         full_name AS fullName,
         email,
         phone,
         national_id AS nationalIdOrReg,
         county,
         po_box AS poBox,
         town,
         postal_code AS postalCode,
         verified,
         registration_fee_paid AS registrationFeePaid
       FROM farmers
       WHERE updated_at >= ?
       ORDER BY updated_at ASC\`,
      [since]
    );

    // 2. Farms / Herds
    const [farms] = await conn.execute(
      \`SELECT
         id AS legacyHerdId,
         herd_number AS herdNumber,
         farmer_id AS farmerLegacyId,
         name,
         county,
         sub_county AS subCounty,
         ward,
         physical_location AS physicalLocation,
         size_acres AS sizeAcres,
         production_type AS productionType,
         verified,
         continuing
       FROM farms
       WHERE updated_at >= ?
       ORDER BY updated_at ASC\`,
      [since]
    );

    // 3. Animals & Pedigrees
    const [animals] = await conn.execute(
      \`SELECT
         id AS legacyId,
         k_number AS kNumber,
         reg_number AS regNumber,
         farm_id AS farmLegacyHerdId,
         name,
         ear_tag AS earTag,
         breed_code AS breedCode,
         sex,
         birth_date AS birthDate,
         animal_class AS animalClass,
         status,
         dam_id AS damLegacyId,
         sire_id AS sireLegacyId,
         birth_weight_kg AS birthWeightKg,
         colour_markings AS colourMarkings,
         notes
       FROM animals
       WHERE updated_at >= ?
       ORDER BY updated_at ASC\`,
      [since]
    );

    // 4. Milk Recording Entries
    const [milkEntries] = await conn.execute(
      \`SELECT
         id AS legacyId,
         animal_id AS animalLegacyId,
         record_date AS date,
         morning_yield AS morningYield,
         evening_yield AS eveningYield,
         total_yield AS totalYield,
         lactation_number AS lactationNumber,
         fat_percent AS fatPercent,
         protein_percent AS proteinPercent,
         cell_count AS cellCount,
         lactose,
         sample_number AS sampleNumber,
         verified,
         notes
       FROM milk_records
       WHERE updated_at >= ?
       ORDER BY updated_at ASC\`,
      [since]
    );

    console.log(
      \`Found: \${farmers.length} farmers, \${farms.length} farms, \${animals.length} animals, \${milkEntries.length} milk records.\`
    );

    if (IS_DRY_RUN) {
      console.log('Dry run complete. No data was sent to the website.');
      return;
    }

    // Push in safe relational order: farmers -> farms -> animals -> milkEntries
    for (const part of chunk(farmers, BATCH_SIZE)) {
      const res = await postBatch(SYNC_URL, { source: SOURCE, farmers: part });
      console.log('Farmers batch:', JSON.stringify(res.summary?.farmers));
    }
    for (const part of chunk(farms, BATCH_SIZE)) {
      const res = await postBatch(SYNC_URL, { source: SOURCE, farms: part });
      console.log('Farms batch:', JSON.stringify(res.summary?.farms));
    }
    for (const part of chunk(animals, BATCH_SIZE)) {
      const res = await postBatch(SYNC_URL, { source: SOURCE, animals: part });
      console.log('Animals batch:', JSON.stringify(res.summary?.animals));
    }
    for (const part of chunk(milkEntries, BATCH_SIZE)) {
      const res = await postBatch(SYNC_URL, { source: SOURCE, milkEntries: part });
      console.log('Milk batch:', JSON.stringify(res.summary?.milkEntries));
    }

    writeLastCursor(nextCursor);
    console.log(\`Sync completed. Saved cursor: \${nextCursor}\`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('KLBA MySQL sync failed:', err.message);
  process.exit(1);
});
`;
}
