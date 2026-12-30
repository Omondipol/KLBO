import crypto from 'node:crypto';
import type { KlbaDatabase, StoredUser } from './seed';
import { appendAudit } from './store';
import { normalizeSpecializations } from './authSecurity';
import {
  calculateLabComponentKgs,
  validateLabEntry,
  validateMilkEntry,
} from '../src/domain/validation';
import type {
  Animal,
  Breed,
  LabTestDay,
  Lactation,
  LactationStartCode,
  MilkEntry,
  NotificationItem,
  StaffSpecialization,
  User,
} from '../src/domain/types';

function makeMilkId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isDairyBreed(breed: Breed | undefined | null): boolean {
  return Boolean(breed && (breed.purpose === 'dairy' || breed.purpose === 'both'));
}

export function ensureMilkConfig(draft: KlbaDatabase): void {
  if (!Array.isArray(draft.labTestDays)) {
    draft.labTestDays = [];
  }
  const farmById = new Map(draft.farms.map((f) => [f.id, f]));
  for (const lac of draft.lactations) {
    if (!lac.startCode) lac.startCode = 'calving';
    if (!lac.calvingHerd) {
      const f = farmById.get(lac.farmId);
      lac.calvingHerd = f?.herdNumber || f?.name || '—';
    }
  }
}

export function farmHasDairyAnimals(db: KlbaDatabase, farmIds: string[]): boolean {
  const allowed = new Set(farmIds);
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  return db.animals.some(
    (a) => allowed.has(a.farmId) && isDairyBreed(breedById.get(a.breedId))
  );
}

export function checkAnimalMilkEligibility(
  db: KlbaDatabase,
  animal: Animal | null | undefined,
  actorFarmIds?: string[]
): {
  eligible: boolean;
  reasons: string[];
  breed: Breed | null;
  activeLactation: Lactation | null;
} {
  const reasons: string[] = [];
  if (!animal) {
    return { eligible: false, reasons: ['Animal record not found.'], breed: null, activeLactation: null };
  }
  if (actorFarmIds && !actorFarmIds.includes(animal.farmId)) {
    reasons.push('You can only record milk for animals belonging to your own farm.');
  }
  const breed = db.breeds.find((b) => b.id === animal.breedId) ?? null;
  const activeLactation =
    db.lactations.find((l) => l.animalId === animal.id && l.status === 'active') ?? null;

  if (animal.status !== 'verified' || !animal.kNumber) {
    reasons.push('Animal is not verified (a verified K number is required).');
  }
  if (animal.sex !== 'female') {
    reasons.push('Only female animals can have milk records.');
  }
  if (!isDairyBreed(breed)) {
    reasons.push(
      `Breed (${breed?.name ?? 'Unknown'}) is beef-only. Only dairy or dual-purpose breeds support milk recording.`
    );
  }
  if (!activeLactation) {
    reasons.push('Animal has no active lactation (dry cow or calving not yet recorded).');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    breed,
    activeLactation,
  };
}

export function userHasSpecialization(
  user: Pick<User, 'role' | 'specialization' | 'specializations'>,
  spec: StaffSpecialization
): boolean {
  if (user.role !== 'staff') return false;
  const normalizedTarget = spec === 'lab' ? 'lab_staff' : spec;
  const specs = normalizeSpecializations(
    user.specializations && user.specializations.length > 0
      ? user.specializations
      : user.specialization
      ? [user.specialization]
      : []
  );
  return specs.some((s) => (s === 'lab' ? 'lab_staff' : s) === normalizedTarget);
}

export function matchesRegion(userRegion: string | undefined, county: string | undefined): boolean {
  const r = (userRegion || '').trim().toLowerCase();
  const c = (county || '').trim().toLowerCase();
  if (!r || !c) return false;
  if (r === 'all' || r === 'national' || r === 'headquarters') return true;
  return r === c || r.includes(c) || c.includes(r);
}

export function findRegionalMilkRecorders(db: KlbaDatabase, county: string): StoredUser[] {
  return db.users.filter(
    (u) =>
      !u.blocked &&
      u.role === 'staff' &&
      userHasSpecialization(u, 'milk_recorder') &&
      matchesRegion(u.region, county)
  );
}

export function findTechnicalStaffForRegion(db: KlbaDatabase, county: string): StoredUser[] {
  return db.users.filter(
    (u) =>
      !u.blocked &&
      u.role === 'staff' &&
      (userHasSpecialization(u, 'recording_officer') || userHasSpecialization(u, 'inspector')) &&
      matchesRegion(u.region, county)
  );
}

export function findLabStaff(db: KlbaDatabase): StoredUser[] {
  return db.users.filter(
    (u) => !u.blocked && u.role === 'staff' && userHasSpecialization(u, 'lab_staff')
  );
}

export function detectAbnormalYield(
  entries: ReadonlyArray<MilkEntry>,
  animalId: string,
  newTotalYield: number,
  excludeEntryId?: string
): { abnormal: boolean; avgYield: number; percentDiff: number } {
  const recent = entries
    .filter((e) => e.id !== excludeEntryId && e.animalId === animalId && e.totalYield > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);
  if (recent.length < 2) {
    return { abnormal: false, avgYield: 0, percentDiff: 0 };
  }
  const avg = recent.reduce((sum, e) => sum + e.totalYield, 0) / recent.length;
  if (avg <= 0) return { abnormal: false, avgYield: 0, percentDiff: 0 };
  const ratio = newTotalYield / avg;
  const percentDiff = Math.round((ratio - 1) * 100);
  const abnormal = ratio > 1.5 || ratio < 0.5;
  return { abnormal, avgYield: Math.round(avg * 10) / 10, percentDiff };
}

const SPECIALIZED_MILK_ENTITY_TYPES = new Set(['milk', 'milk_lab', 'milk_abnormal']);

export function canUserSeeNotification(
  n: NotificationItem,
  user: Pick<User, 'id' | 'role' | 'specialization' | 'specializations' | 'region'>
): boolean {
  const isMilkSpecAlert = SPECIALIZED_MILK_ENTITY_TYPES.has(n.entityType);
  if (n.recipientUserId && (n.recipientRole !== 'staff' || isMilkSpecAlert)) {
    return n.recipientUserId === user.id;
  }
  if (n.recipientRole !== user.role) return false;
  if (n.recipientSpecialization) {
    if (user.role !== 'staff') return false;
    if (isMilkSpecAlert) {
      return userHasSpecialization(user, n.recipientSpecialization);
    }
    return true;
  }
  return true;
}

export interface CreateMilkEntryInput {
  animalId: string;
  date: string;
  morningYield: number | string;
  eveningYield: number | string;
  notes?: string;
  clientSubmissionId?: string;
}

export function createMilkEntryWithRules(
  draft: KlbaDatabase,
  payload: CreateMilkEntryInput,
  actor: Pick<User, 'id' | 'name' | 'role' | 'region'>,
  options?: { actorFarmIds?: string[]; todayStr?: string }
): { duplicate?: boolean; entry: MilkEntry; warnings: string[]; abnormalAlert: boolean } {
  ensureMilkConfig(draft);
  const todayStr = options?.todayStr ?? new Date().toISOString().slice(0, 10);

  if (
    payload.clientSubmissionId &&
    draft.processedSubmissionIds.includes(String(payload.clientSubmissionId))
  ) {
    const dup = draft.milkEntries.find((m) => m.clientSubmissionId === payload.clientSubmissionId);
    if (dup) {
      return { duplicate: true, entry: dup, warnings: dup.warning ? [dup.warning] : [], abnormalAlert: false };
    }
  }

  const animal = draft.animals.find((a) => a.id === payload.animalId) ?? null;
  const eligibility = checkAnimalMilkEligibility(
    draft,
    animal,
    actor.role === 'farmer' ? options?.actorFarmIds ?? [] : undefined
  );

  // Run full date/yield/duplicate validation alongside eligibility
  const morningRaw = payload.morningYield;
  const eveningRaw = payload.eveningYield;
  const rawMorning = morningRaw === '' || morningRaw === null || morningRaw === undefined ? NaN : Number(morningRaw);
  const rawEvening = eveningRaw === '' || eveningRaw === null || eveningRaw === undefined ? NaN : Number(eveningRaw);
  const morning = Number.isFinite(rawMorning) ? Math.round(rawMorning * 100) / 100 : NaN;
  const evening = Number.isFinite(rawEvening) ? Math.round(rawEvening * 100) / 100 : NaN;

  const check = validateMilkEntry({
    animal,
    breed: eligibility.breed,
    lactation: eligibility.activeLactation,
    existingEntries: draft.milkEntries,
    date: String(payload.date || '').trim(),
    morningYield: rawMorning,
    eveningYield: rawEvening,
    todayStr,
  });

  const combinedErrors = [...new Set([...eligibility.reasons, ...check.errors])];
  if (combinedErrors.length > 0) {
    throw new Error(combinedErrors.join(' '));
  }

  const farm = draft.farms.find((f) => f.id === animal!.farmId);
  const county = farm?.county ?? '';
  const nowIso = new Date().toISOString();
  const isStaff = actor.role === 'staff' || actor.role === 'ceo';

  const entry: MilkEntry = {
    id: makeMilkId('m'),
    animalId: animal!.id,
    farmId: animal!.farmId,
    lactationId: eligibility.activeLactation!.id,
    date: String(payload.date).trim(),
    morningYield: morning,
    eveningYield: evening,
    totalYield: check.totalYield,
    warning: check.warnings.length > 0 ? check.warnings.join(' ') : undefined,
    notes: String(payload.notes || '').trim(),
    source: isStaff ? 'milk_recorder' : 'farmer_reported',
    verified: isStaff,
    verifiedBy: isStaff ? actor.id : undefined,
    verifiedByName: isStaff ? actor.name : undefined,
    verifiedAt: isStaff ? nowIso : undefined,
    flagged: false,
    createdBy: actor.id,
    createdAt: nowIso,
    clientSubmissionId: payload.clientSubmissionId ? String(payload.clientSubmissionId) : undefined,
  };
  draft.milkEntries.unshift(entry);
  if (payload.clientSubmissionId) {
    draft.processedSubmissionIds.push(String(payload.clientSubmissionId));
  }

  // 1. Regional milk recorder alerts ONLY for recorders assigned to this county/region
  const regionalRecorders = findRegionalMilkRecorders(draft, county);
  for (const recorder of regionalRecorders) {
    draft.notifications.unshift({
      id: makeMilkId('n'),
      recipientRole: 'staff',
      recipientSpecialization: 'milk_recorder',
      recipientUserId: recorder.id,
      title: `New milk record (${county}) — ${animal!.name}`,
      message: `${check.totalYield.toFixed(2)} L on ${entry.date} (${entry.source === 'farmer_reported' ? 'Farmer — unverified' : 'Staff verified'}).`,
      entityType: 'milk',
      entityId: entry.id,
      readBy: [],
      createdAt: nowIso,
    });
  }

  // 2. Abnormal yield (>50% above or below recent average) notifies technical staff ONLY
  const abnormality = detectAbnormalYield(draft.milkEntries, animal!.id, check.totalYield, entry.id);
  if (abnormality.abnormal) {
    entry.warning = [
      entry.warning,
      `Abnormal yield: ${abnormality.percentDiff > 0 ? '+' : ''}${abnormality.percentDiff}% vs recent avg (${abnormality.avgYield} L).`,
    ]
      .filter(Boolean)
      .join(' ');
    const techStaff = findTechnicalStaffForRegion(draft, county);
    for (const officer of techStaff) {
      draft.notifications.unshift({
        id: makeMilkId('n'),
        recipientRole: 'staff',
        recipientSpecialization: officer.specialization ?? 'recording_officer',
        recipientUserId: officer.id,
        title: `Abnormal yield alert — ${animal!.name} (${animal!.kNumber})`,
        message: `${check.totalYield} L on ${entry.date} is ${abnormality.percentDiff > 0 ? '+' : ''}${abnormality.percentDiff}% from recent average (${abnormality.avgYield} L) in ${county}.`,
        entityType: 'milk_abnormal',
        entityId: entry.id,
        readBy: [],
        createdAt: nowIso,
      });
    }
  }

  // 3. Lab results needed notifies lab staff ONLY (specialization = lab_staff)
  const labStaff = findLabStaff(draft);
  for (const labUser of labStaff) {
    draft.notifications.unshift({
      id: makeMilkId('n'),
      recipientRole: 'staff',
      recipientSpecialization: 'lab_staff',
      recipientUserId: labUser.id,
      title: `Lab results needed — ${animal!.kNumber || animal!.name}`,
      message: `${animal!.name} (${farm?.herdNumber || farm?.name || county}) recorded ${check.totalYield.toFixed(2)} L on ${entry.date}.`,
      entityType: 'milk_lab',
      entityId: entry.id,
      readBy: [],
      createdAt: nowIso,
    });
  }

  // 4. One daily summary notification for admin/CEO (deduplicated per date)
  const dayKey = entry.date;
  const todaysEntries = draft.milkEntries.filter((e) => e.date === dayKey);
  const existingSummary = draft.notifications.find(
    (n) => n.entityType === 'daily_milk_summary' && n.entityId === dayKey
  );
  if (existingSummary) {
    const unverifiedCount = todaysEntries.filter((e) => !e.verified).length;
    existingSummary.message = `${todaysEntries.length} milk record(s) logged on ${dayKey} (${unverifiedCount} awaiting recorder verification).`;
  } else {
    draft.notifications.unshift({
      id: makeMilkId('n'),
      recipientRole: 'ceo',
      title: `Daily Milk Summary — ${dayKey}`,
      message: `1 milk record logged on ${dayKey}.`,
      entityType: 'daily_milk_summary',
      entityId: dayKey,
      readBy: [],
      createdAt: nowIso,
    });
    draft.notifications.unshift({
      id: makeMilkId('n'),
      recipientRole: 'it_admin',
      title: `Daily Milk Summary — ${dayKey}`,
      message: `1 milk record logged on ${dayKey}.`,
      entityType: 'daily_milk_summary',
      entityId: dayKey,
      readBy: [],
      createdAt: nowIso,
    });
  }

  appendAudit(draft, actor, 'MILK_RECORD_ADDED', 'milk_entry', entry.id, null, {
    animalId: animal!.id,
    date: entry.date,
    totalYield: entry.totalYield,
    source: entry.source,
    abnormal: abnormality.abnormal,
  });

  return {
    entry,
    warnings: check.warnings,
    abnormalAlert: abnormality.abnormal,
  };
}

export function editMilkEntryWithReason(
  draft: KlbaDatabase,
  entryId: string,
  updates: { morningYield: number; eveningYield: number; date?: string; notes?: string; reason: string },
  actor: Pick<User, 'id' | 'name' | 'role'>
): MilkEntry {
  const item = draft.milkEntries.find((m) => m.id === entryId);
  if (!item) throw new Error('Milk entry not found.');
  const reason = String(updates.reason || '').trim();
  if (!reason) throw new Error('A reason is required when editing a milk entry.');

  const animal = draft.animals.find((a) => a.id === item.animalId) ?? null;
  const breed = animal ? draft.breeds.find((b) => b.id === animal.breedId) ?? null : null;
  const lactation = draft.lactations.find((l) => l.id === item.lactationId) ?? null;
  const nextDate = updates.date ? String(updates.date).trim() : item.date;

  const check = validateMilkEntry({
    animal,
    breed,
    lactation,
    existingEntries: draft.milkEntries,
    date: nextDate,
    morningYield: Number(updates.morningYield),
    eveningYield: Number(updates.eveningYield),
    todayStr: new Date().toISOString().slice(0, 10),
    excludeEntryId: item.id,
  });
  if (!check.valid) throw new Error(check.errors.join(' '));

  const oldSnap = {
    date: item.date,
    morningYield: item.morningYield,
    eveningYield: item.eveningYield,
    totalYield: item.totalYield,
  };
  item.date = nextDate;
  item.morningYield = Math.round(Number(updates.morningYield) * 100) / 100;
  item.eveningYield = Math.round(Number(updates.eveningYield) * 100) / 100;
  item.totalYield = check.totalYield;
  if (updates.notes !== undefined) item.notes = String(updates.notes).trim();
  item.warning = check.warnings.length > 0 ? check.warnings.join(' ') : undefined;
  item.editedBy = actor.id;
  item.editedByName = actor.name;
  item.editedAt = new Date().toISOString();
  item.editReason = reason;

  appendAudit(draft, actor, 'MILK_RECORD_EDITED', 'milk_entry', item.id, oldSnap, {
    date: item.date,
    morningYield: item.morningYield,
    eveningYield: item.eveningYield,
    totalYield: item.totalYield,
    reason,
  });
  return item;
}

export function openLactationRecord(
  draft: KlbaDatabase,
  payload: {
    animalId: string;
    calvingDate?: string;
    startCode?: LactationStartCode;
    calvingHerd?: string;
    terminationCode?: string;
  },
  actor: Pick<User, 'id' | 'name' | 'role'>
): Lactation {
  ensureMilkConfig(draft);
  const animal = draft.animals.find((a) => a.id === payload.animalId);
  if (!animal || animal.sex !== 'female' || animal.status !== 'verified') {
    throw new Error('Animal must be a verified female with a K number.');
  }
  const breed = draft.breeds.find((b) => b.id === animal.breedId);
  if (!isDairyBreed(breed)) {
    throw new Error('Lactations can only be opened for dairy or dual-purpose breeds.');
  }
  const farm = draft.farms.find((f) => f.id === animal.farmId);
  const startDate = String(payload.calvingDate || new Date().toISOString().slice(0, 10)).trim();
  const startCode: LactationStartCode =
    payload.startCode === 'abortion' || payload.startCode === 'other'
      ? payload.startCode
      : 'calving';

  for (const old of draft.lactations.filter((l) => l.animalId === animal.id && l.status === 'active')) {
    old.status = 'ended';
    old.endDate = startDate;
    old.terminationCode = payload.terminationCode || 'new_lactation';
  }
  const nextNo = draft.lactations.filter((l) => l.animalId === animal.id).length + 1;
  const newLac: Lactation = {
    id: makeMilkId('lac'),
    animalId: animal.id,
    farmId: animal.farmId,
    lactationNumber: nextNo,
    calvingDate: startDate,
    startCode,
    calvingHerd: payload.calvingHerd?.trim() || farm?.herdNumber || farm?.name || '—',
    status: 'active',
    unresolvedFlags: false,
  };
  draft.lactations.unshift(newLac);
  appendAudit(draft, actor, 'LACTATION_OPENED', 'lactation', newLac.id, null, {
    animalId: animal.id,
    lactationNumber: nextNo,
    startCode,
    calvingDate: startDate,
  });
  return newLac;
}

export function endLactationRecord(
  draft: KlbaDatabase,
  lactationId: string,
  payload: { endDate?: string; terminationCode?: string },
  actor: Pick<User, 'id' | 'name' | 'role'>
): Lactation {
  const lac = draft.lactations.find((l) => l.id === lactationId);
  if (!lac) throw new Error('Lactation not found.');
  lac.status = 'ended';
  lac.endDate = String(payload.endDate || new Date().toISOString().slice(0, 10));
  lac.terminationCode = String(payload.terminationCode || 'dried_off').trim();
  appendAudit(draft, actor, 'LACTATION_ENDED', 'lactation', lac.id, null, {
    endDate: lac.endDate,
    terminationCode: lac.terminationCode,
  });
  return lac;
}

export function recordLabTestDayBatch(
  draft: KlbaDatabase,
  payload: {
    farmId: string;
    date: string;
    type: LabTestDay['type'];
    results: Array<{
      animalId: string;
      amYield: number;
      pmYield: number;
      daysYield?: number;
      fatPercent: number;
      proteinPercent: number;
      cellCount: number;
      lactose: number;
      sampleNumber: string;
      testGroup?: string;
    }>;
  },
  actor: Pick<User, 'id' | 'name' | 'role'>
): { testDay: LabTestDay; updatedEntries: MilkEntry[] } {
  ensureMilkConfig(draft);
  const farm = draft.farms.find((f) => f.id === payload.farmId);
  if (!farm) throw new Error('Herd / farm not found.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.date || ''))) {
    throw new Error('Valid test day date (YYYY-MM-DD) is required.');
  }
  if (!Array.isArray(payload.results) || payload.results.length === 0) {
    throw new Error('Add at least one animal result for this test day.');
  }

  const nowIso = new Date().toISOString();
  const testDay: LabTestDay = {
    id: makeMilkId('td'),
    farmId: farm.id,
    herdNumber: farm.herdNumber || farm.name,
    date: payload.date,
    type: payload.type || 'official',
    recordedBy: actor.id,
    recordedByName: actor.name,
    createdAt: nowIso,
  };

  const updatedEntries: MilkEntry[] = [];
  for (const row of payload.results) {
    const check = validateLabEntry({
      fatPercent: Number(row.fatPercent),
      proteinPercent: Number(row.proteinPercent),
      cellCount: Number(row.cellCount),
      lactose: Number(row.lactose),
      sampleNumber: String(row.sampleNumber || ''),
    });
    if (!check.valid) throw new Error(check.errors.join(' '));

    const animal = draft.animals.find((a) => a.id === row.animalId);
    if (!animal) throw new Error(`Animal ${row.animalId} not found.`);
    const breed = draft.breeds.find((b) => b.id === animal.breedId);
    if (!isDairyBreed(breed)) {
      throw new Error(`${animal.name} is not a dairy or dual-purpose animal.`);
    }

    const rawAm = Number(row.amYield);
    const rawPm = Number(row.pmYield);
    if (!Number.isFinite(rawAm) || rawAm < 0 || rawAm > 100) {
      throw new Error(`AM yield for ${animal.name} must be between 0.00 and 100.00 litres.`);
    }
    if (!Number.isFinite(rawPm) || rawPm < 0 || rawPm > 100) {
      throw new Error(`PM yield for ${animal.name} must be between 0.00 and 100.00 litres.`);
    }
    const am = Math.round(rawAm * 100) / 100;
    const pm = Math.round(rawPm * 100) / 100;
    const daysYield =
      row.daysYield != null && Number.isFinite(Number(row.daysYield)) && Number(row.daysYield) > 0
        ? Math.round(Number(row.daysYield) * 100) / 100
        : Math.round((am + pm) * 100) / 100;
    const { fatKg, proteinKg } = calculateLabComponentKgs(
      daysYield,
      Number(row.fatPercent),
      Number(row.proteinPercent)
    );

    let entry = draft.milkEntries.find(
      (m) => m.animalId === animal.id && m.date === payload.date
    );
    if (!entry) {
      const activeLac = draft.lactations.find(
        (l) => l.animalId === animal.id && l.status === 'active'
      );
      if (!activeLac) {
        throw new Error(`${animal.name} has no active lactation for test day ${payload.date}.`);
      }
      entry = {
        id: makeMilkId('m'),
        animalId: animal.id,
        farmId: animal.farmId,
        lactationId: activeLac.id,
        date: payload.date,
        morningYield: am,
        eveningYield: pm,
        totalYield: daysYield,
        notes: `Test day (${testDay.type})`,
        source: 'milk_recorder',
        verified: true,
        verifiedBy: actor.id,
        verifiedByName: actor.name,
        verifiedAt: nowIso,
        flagged: false,
        createdBy: actor.id,
        createdAt: nowIso,
      };
      draft.milkEntries.unshift(entry);
    }

    entry.labResult = {
      testDayId: testDay.id,
      testDayType: testDay.type,
      amYield: am,
      pmYield: pm,
      daysYield,
      fatPercent: Number(row.fatPercent),
      fatKg,
      proteinPercent: Number(row.proteinPercent),
      proteinKg,
      cellCount: Number(row.cellCount),
      lactose: Number(row.lactose),
      sampleNumber: String(row.sampleNumber).trim(),
      testGroup: row.testGroup?.trim() || undefined,
      recordedBy: actor.id,
      recordedByName: actor.name,
      recordedAt: nowIso,
    };
    updatedEntries.push(entry);
  }

  draft.labTestDays.unshift(testDay);
  appendAudit(draft, actor, 'LAB_TEST_DAY_RECORDED', 'lab_test_day', testDay.id, null, {
    herdNumber: testDay.herdNumber,
    date: testDay.date,
    type: testDay.type,
    animalsTested: updatedEntries.length,
  });

  return { testDay, updatedEntries };
}
