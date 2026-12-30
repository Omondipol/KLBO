import type {
  BirthNotification,
  BirthNotificationBatchLetterItem,
  BirthNotificationBatchLetterPayload,
  BirthNotificationLetterPayload,
  Breed,
  UserRole,
} from '../src/domain/types';
import { formatFarmerAddressLines } from './certificates';
import type { KlbaDatabase } from './seed';

export const BORAN_BREED_ID = 'b-bn';

/**
 * Strictly checks whether a breed record is Boran cattle.
 * Birth notifications are exclusively permitted for Boran cattle.
 */
export function isBoranBreed(breed: Pick<Breed, 'id' | 'name' | 'gradingGroup'> | null | undefined): boolean {
  if (!breed) return false;
  if (breed.id === BORAN_BREED_ID) return true;
  if (breed.gradingGroup === 'BORAN') return true;
  return breed.name.trim().toLowerCase() === 'boran';
}

export function findBoranBreed(breeds: Breed[]): Breed | undefined {
  return breeds.find((b) => isBoranBreed(b));
}

export function ensureBirthNotificationsConfig(db: KlbaDatabase): void {
  if (!Array.isArray(db.birthNotifications)) {
    db.birthNotifications = [];
  }
  if (!db.numberCounters) {
    db.numberCounters = {
      kNumberSeq: 0,
      regNumberSeqByBreed: {},
      invoiceSeq: 104,
      receiptSeq: 88,
      creditNoteSeq: 1,
      regCertSeq: 539,
      lactCertSeq: 120,
      birthNotificationSeq: 0,
      birthLetterSeq: 0,
    };
  }
  if (typeof db.numberCounters.birthNotificationSeq !== 'number') {
    db.numberCounters.birthNotificationSeq = db.birthNotifications.length;
  }
  if (typeof db.numberCounters.birthLetterSeq !== 'number') {
    db.numberCounters.birthLetterSeq = db.birthNotifications.filter((bn) => Boolean(bn.letterNumber)).length;
  }
}

export function formatBirthNotificationRef(seq: number, year = new Date().getUTCFullYear()): string {
  return `BN-${year}-${String(seq).padStart(5, '0')}`;
}

export function formatBirthLetterNumber(seq: number, year = new Date().getUTCFullYear()): string {
  return `BNL-${year}-${String(seq).padStart(5, '0')}`;
}

export function formatConfirmationLetterDate(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString.slice(0, 10);
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function isValidBirthDateStr(birthDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false;
  const parsed = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === birthDate;
}

/**
 * Evaluates the Boran Cattle Breeders' Society (BCBS) 30-day birth notification rule.
 * Computes calendar days elapsed from birth date to submission date (UTC).
 */
export function evaluateThirtyDayRule(
  birthDate: string,
  submittedAtIso: string
): { daysFromBirth: number; within30Days: boolean; deadlineDate: string } {
  const birthMs = Date.parse(`${birthDate}T00:00:00.000Z`);
  const submitDay = submittedAtIso.slice(0, 10);
  const submitMs = Date.parse(`${submitDay}T00:00:00.000Z`);
  const rawDiff = Math.round((submitMs - birthMs) / 86_400_000);
  const daysFromBirth = Math.max(0, Number.isFinite(rawDiff) ? rawDiff : 0);
  const deadlineMs = birthMs + 30 * 86_400_000;
  const deadlineDate = Number.isFinite(deadlineMs)
    ? new Date(deadlineMs).toISOString().slice(0, 10)
    : birthDate;
  return {
    daysFromBirth,
    within30Days: daysFromBirth <= 30,
    deadlineDate,
  };
}

export function isBirthNotificationAccessibleByUser(
  role: UserRole,
  ownedFarmIds: string[],
  item: Pick<BirthNotification, 'farmId'>
): boolean {
  if (role === 'staff' || role === 'ceo' || role === 'it_admin' || role === 'accountant') {
    return true;
  }
  if (role === 'farmer') {
    return ownedFarmIds.includes(item.farmId);
  }
  return false;
}

export function buildBirthNotificationLetterPayload(
  item: BirthNotification
): BirthNotificationLetterPayload {
  const issuedAt = item.letterIssuedAt || item.reviewedAt || item.updatedAt;
  const damDisplay = item.damKNumberOrReg
    ? `${item.damName} (${item.damKNumberOrReg})`
    : item.damName;
  const sireDisplay = item.sireKNumberOrReg
    ? `${item.sireName} (${item.sireKNumberOrReg})`
    : item.sireName;

  return {
    letterNumber: item.letterNumber || 'PENDING',
    referenceNumber: item.referenceNumber,
    issuedAt,
    issuedDateFormatted: formatConfirmationLetterDate(issuedAt),
    recipientName: item.farmerName,
    recipientEmail: item.farmerEmail,
    recipientAddressLines: formatFarmerAddressLines(item.farmerAddress),
    farmName: item.farmName,
    herdNumber: item.herdNumber || 'Pending',
    subject: 'RE: OFFICIAL CONFIRMATION OF BORAN CALF BIRTH NOTIFICATION',
    calfName: item.calfName,
    earTag: item.earTag,
    breedName: 'Boran',
    sex: item.sex,
    birthDate: item.birthDate,
    birthWeightKg: item.birthWeightKg,
    coatColour: item.coatColour,
    markings: item.markings,
    damDisplay,
    sireDisplay,
    submittedAt: item.submittedAt,
    daysFromBirthAtSubmission: item.daysFromBirthAtSubmission,
    within30Days: item.within30Days,
    approvedByName: item.reviewedByName || 'Kenya Stud Book Officer',
    approvedAt: item.reviewedAt || issuedAt,
    reviewNotes: item.reviewNotes,
  };
}

export function getNotificationRegistrationDay(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return String(isoString || '').slice(0, 10);
  return dt.toISOString().slice(0, 10);
}

/**
 * Validates that selected Boran birth notifications belong to the same farm/farmer
 * and were all registered on the exact same calendar day (UTC).
 */
export function validateSameDayBatch(
  items: ReadonlyArray<BirthNotification>
):
  | { ok: true; farmId: string; farmerId: string; registeredDate: string }
  | { ok: false; error: string } {
  if (!items || items.length === 0) {
    return { ok: false, error: 'Select at least one Boran birth notification.' };
  }
  const first = items[0];
  const registeredDate = getNotificationRegistrationDay(first.submittedAt);

  for (const item of items) {
    if (item.farmerId !== first.farmerId || item.farmId !== first.farmId) {
      return {
        ok: false,
        error: 'Combined confirmation letters can only include notifications from the same farm and farmer.',
      };
    }
    const itemDay = getNotificationRegistrationDay(item.submittedAt);
    if (itemDay !== registeredDate) {
      return {
        ok: false,
        error: `All selected notifications must be registered on the same day (found ${registeredDate} and ${itemDay}).`,
      };
    }
  }

  return {
    ok: true,
    farmId: first.farmId,
    farmerId: first.farmerId,
    registeredDate,
  };
}

export function buildBatchBirthNotificationLetterPayload(
  items: ReadonlyArray<BirthNotification>,
  opts?: {
    letterNumber?: string;
    issuedAt?: string;
    approvedByName?: string;
    reviewNotes?: string;
  }
): BirthNotificationBatchLetterPayload {
  if (items.length === 0) {
    throw new Error('At least one birth notification is required to build a confirmation letter.');
  }
  const sorted = [...items].sort((a, b) =>
    a.referenceNumber.localeCompare(b.referenceNumber)
  );
  const first = sorted[0];
  const issuedAt =
    opts?.issuedAt || first.letterIssuedAt || first.reviewedAt || first.updatedAt;
  const registeredDate = getNotificationRegistrationDay(first.submittedAt);
  const letterNumber = opts?.letterNumber || first.letterNumber || 'PENDING';
  const approvedByName =
    opts?.approvedByName || first.reviewedByName || 'Kenya Stud Book Officer';
  const reviewNotes =
    opts?.reviewNotes !== undefined
      ? opts.reviewNotes.trim() || undefined
      : first.reviewNotes?.trim() || undefined;

  const entries: BirthNotificationBatchLetterItem[] = sorted.map((item) => ({
    id: item.id,
    referenceNumber: item.referenceNumber,
    calfName: item.calfName,
    earTag: item.earTag,
    sex: item.sex,
    birthDate: item.birthDate,
    birthWeightKg: item.birthWeightKg,
    coatColour: item.coatColour,
    markings: item.markings,
    damDisplay: item.damKNumberOrReg
      ? `${item.damName} (${item.damKNumberOrReg})`
      : item.damName,
    sireDisplay: item.sireKNumberOrReg
      ? `${item.sireName} (${item.sireKNumberOrReg})`
      : item.sireName,
    submittedAt: item.submittedAt,
    daysFromBirthAtSubmission: item.daysFromBirthAtSubmission,
    within30Days: item.within30Days,
  }));

  return {
    isBatch: true,
    letterNumber,
    issuedAt,
    issuedDateFormatted: formatConfirmationLetterDate(issuedAt),
    registeredDate,
    registeredDateFormatted: formatConfirmationLetterDate(`${registeredDate}T00:00:00.000Z`),
    recipientName: first.farmerName,
    recipientEmail: first.farmerEmail,
    recipientAddressLines: formatFarmerAddressLines(first.farmerAddress),
    farmName: first.farmName,
    herdNumber: first.herdNumber || 'Pending',
    subject:
      entries.length === 1
        ? 'RE: OFFICIAL CONFIRMATION OF BORAN CALF BIRTH NOTIFICATION'
        : `RE: OFFICIAL CONFIRMATION OF ${entries.length} BORAN CALF BIRTH NOTIFICATIONS`,
    referenceNumbers: entries.map((e) => e.referenceNumber),
    entries,
    approvedByName,
    approvedAt: first.reviewedAt || issuedAt,
    reviewNotes,
  };
}
