import type {
  BirthNotification,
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
