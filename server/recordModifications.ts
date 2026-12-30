import type {
  AuditLogEntry,
  FieldChangeDiff,
  RecordModificationEntry,
  User,
  UserRole,
} from '../src/domain/types';

export const ANIMAL_FIELD_LABELS: Record<string, string> = {
  name: 'Animal name',
  earTag: 'Ear tag',
  breedId: 'Breed',
  sex: 'Sex',
  birthDate: 'Date of birth',
  birthWeightKg: 'Birth weight (kg)',
  colourMarkings: 'Colour & markings',
  notes: 'Notes',
  damId: 'Dam (mother)',
  sireId: 'Sire (father)',
  animalClass: 'Animal class',
  breederName: 'Breeder / 1st owner',
  breederAddress: 'Breeder address',
  currentOwnerName: 'Current owner',
  currentOwnerAddress: 'Current owner address',
  kNumber: 'K Number',
  regNumber: 'Herd Book Number',
};

export const FARM_FIELD_LABELS: Record<string, string> = {
  name: 'Farm name',
  county: 'County',
  subCounty: 'Sub-county',
  ward: 'Ward',
  physicalLocation: 'Physical location',
  locationCoords: 'GPS coordinates',
  sizeAcres: 'Size (acres)',
  speciesKept: 'Species kept',
  productionType: 'Production type',
  herdNumber: 'Herd number',
};

export const FARMER_FIELD_LABELS: Record<string, string> = {
  fullName: 'Owner / business name',
  accountType: 'Account type',
  nationalIdOrReg: 'National ID / Reg no.',
  phone: 'Phone number',
  email: 'Email address',
  county: 'County',
  postalAddress: 'Postal address',
};

export interface ModifiableMeta {
  lastModifiedAt?: string;
  lastModifiedBy?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: UserRole;
  lastModifiedReason?: string;
}

export function canStaffEditVerifiedRecords(role: UserRole): boolean {
  return role === 'staff' || role === 'ceo' || role === 'it_admin';
}

export function formatFieldValueForDiff(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) {
    return value.length > 0 ? value.map((v) => String(v)).join(', ') : '—';
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('lat' in obj && 'lng' in obj && obj.lat !== undefined && obj.lng !== undefined) {
      const lat = Number(obj.lat);
      const lng = Number(obj.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      }
    }
    if ('poBox' in obj || 'town' in obj || 'postalCode' in obj) {
      const parts = [
        obj.poBox ? `P.O. Box ${String(obj.poBox)}` : '',
        obj.postalCode ? String(obj.postalCode) : '',
        obj.town ? String(obj.town) : '',
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(', ') : '—';
    }
    return JSON.stringify(value);
  }
  return String(value);
}

function areValuesEqual(a: unknown, b: unknown): boolean {
  return formatFieldValueForDiff(a) === formatFieldValueForDiff(b);
}

export function computeFieldDiffs(
  oldValue: Record<string, unknown> | null | undefined,
  newValue: Record<string, unknown> | null | undefined,
  labels: Record<string, string>,
  valueResolver?: (field: string, raw: unknown) => string
): FieldChangeDiff[] {
  const oldObj = oldValue ?? {};
  const newObj = newValue ?? {};
  const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
  const diffs: FieldChangeDiff[] = [];

  for (const key of keys) {
    if (key === 'reason' || key === 'editReason' || key === 'changes' || key === 'previousStatus') {
      continue;
    }
    const rawOld = oldObj[key];
    const rawNew = newObj[key];
    if (areValuesEqual(rawOld, rawNew)) continue;

    const format = (raw: unknown) =>
      valueResolver ? valueResolver(key, raw) : formatFieldValueForDiff(raw);

    diffs.push({
      field: key,
      label: labels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
      oldValue: format(rawOld),
      newValue: format(rawNew),
    });
  }

  return diffs;
}

export function applyModificationMeta(
  record: ModifiableMeta,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  reason?: string,
  nowIso: string = new Date().toISOString()
): void {
  record.lastModifiedAt = nowIso;
  record.lastModifiedBy = actor.id;
  record.lastModifiedByName = actor.name;
  record.lastModifiedByRole = actor.role;
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  record.lastModifiedReason = trimmedReason || undefined;
}

export function buildModificationHistory(
  auditLog: AuditLogEntry[],
  targets: Array<{
    entityType: 'animal' | 'farm' | 'farmer';
    entityId: string;
    actions: string[];
    labels: Record<string, string>;
  }>,
  valueResolver?: (field: string, raw: unknown) => string
): RecordModificationEntry[] {
  const targetMap = new Map<
    string,
    {
      entityType: 'animal' | 'farm' | 'farmer';
      actions: Set<string>;
      labels: Record<string, string>;
    }
  >();

  for (const t of targets) {
    targetMap.set(`${t.entityType}:${t.entityId}`, {
      entityType: t.entityType,
      actions: new Set(t.actions),
      labels: t.labels,
    });
  }

  const entries: RecordModificationEntry[] = [];

  for (const row of auditLog) {
    const table = (row.table ?? row.entityType).toLowerCase();
    const recordId = row.recordId ?? row.entityId;

    // Normalize plural table names to singular entityType
    const normalizedType: 'animal' | 'farm' | 'farmer' | null =
      table === 'animals' || table === 'animal'
        ? 'animal'
        : table === 'farms' || table === 'farm'
        ? 'farm'
        : table === 'farmers' || table === 'farmer'
        ? 'farmer'
        : null;

    if (!normalizedType) continue;
    const match = targetMap.get(`${normalizedType}:${recordId}`);
    if (!match || !match.actions.has(row.action)) continue;

    const newObj = (row.newValue ?? {}) as Record<string, unknown>;
    const rawChanges = Array.isArray(newObj.changes)
      ? (newObj.changes as FieldChangeDiff[]).filter(
          (c) => c && typeof c.field === 'string' && typeof c.label === 'string'
        )
      : null;

    const changes =
      rawChanges && rawChanges.length > 0
        ? rawChanges
        : computeFieldDiffs(row.oldValue, row.newValue, match.labels, valueResolver);

    const reasonText =
      typeof newObj.editReason === 'string' && newObj.editReason.trim()
        ? newObj.editReason.trim()
        : typeof newObj.reason === 'string' && newObj.reason.trim()
        ? newObj.reason.trim()
        : undefined;

    if (changes.length === 0 && !reasonText) continue;

    entries.push({
      id: row.id,
      entityType: normalizedType,
      entityId: recordId,
      modifiedAt: row.time ?? row.timestamp,
      modifiedBy: row.actorId,
      modifiedByName: row.user ?? row.actorName,
      modifiedByRole: row.role ?? row.actorRole,
      reason: reasonText,
      changes,
    });
  }

  return entries.sort(
    (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
  );
}
