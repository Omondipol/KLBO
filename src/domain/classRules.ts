import type { Animal, AnimalClass, Breed, ClassRule } from './types';

export const CLASS_LADDER: readonly AnimalClass[] = [
  'Pool',
  'Foundation',
  'Purebred',
  'Pedigree',
] as const;

export function getClassRank(animalClass: AnimalClass): number {
  return CLASS_LADDER.indexOf(animalClass);
}

export interface ClassCalculationInput {
  breed: Breed;
  dam: Pick<Animal, 'id' | 'breedId' | 'animalClass' | 'sex' | 'status'> | null;
  sire: Pick<Animal, 'id' | 'breedId' | 'animalClass' | 'sex' | 'status'> | null;
  rules: ClassRule[];
}

export interface ClassCalculationResult {
  animalClass: AnimalClass;
  reason: string;
  ruleVersion: number;
  flaggedForStaff: boolean;
  flagReason?: string;
}

/**
 * Automatic class rules:
 * 1. Missing dam, missing sire, or both -> Foundation.
 * 2. Dam and sire are different breeds (crossbreed) -> Pool.
 * 3. Otherwise look up active rules for the breed grading group, dam class, and sire class.
 *    If no active row matches, set class to Foundation and flag the animal for staff.
 */
export function calculateAnimalClass(
  input: ClassCalculationInput
): ClassCalculationResult {
  const { breed, dam, sire, rules } = input;

  if (!dam || !sire) {
    return {
      animalClass: 'Foundation',
      reason: 'Missing dam or sire.',
      ruleVersion: 1,
      flaggedForStaff: false,
    };
  }

  if (dam.breedId !== sire.breedId) {
    return {
      animalClass: 'Pool',
      reason: 'Parents are from different breeds.',
      ruleVersion: 1,
      flaggedForStaff: false,
    };
  }

  if (dam.breedId !== breed.id) {
    return {
      animalClass: 'Pool',
      reason: 'Selected parent breed differs from the animal breed.',
      ruleVersion: 1,
      flaggedForStaff: false,
    };
  }

  const groupRules = rules.filter(
    (r) =>
      r.active !== false &&
      r.breedGroup.toUpperCase() === breed.gradingGroup.toUpperCase() &&
      r.damClass === dam.animalClass &&
      r.sireClass === sire.animalClass
  );

  if (groupRules.length === 0) {
    const flagReason = `No active class rule matched ${breed.name} (${breed.gradingGroup}): ${dam.animalClass} × ${sire.animalClass}. Flagged for staff review.`;
    return {
      animalClass: 'Foundation',
      reason: flagReason,
      ruleVersion: 0,
      flaggedForStaff: true,
      flagReason,
    };
  }

  const latestRule = groupRules.reduce((acc, cur) =>
    cur.version > acc.version ? cur : acc
  );

  return {
    animalClass: latestRule.resultingClass,
    reason: `Matched ${breed.gradingGroup} rule v${latestRule.version}: dam ${dam.animalClass} × sire ${sire.animalClass} → ${latestRule.resultingClass}.`,
    ruleVersion: latestRule.version,
    flaggedForStaff: false,
  };
}

export interface UpgradeValidationResult {
  valid: boolean;
  errors: string[];
  resultingClass?: AnimalClass;
  ruleVersion?: number;
  reason?: string;
}

/**
 * Validates upgrading an existing verified animal by linking verified dam and sire.
 * Class can only move up on CLASS_LADDER.
 */
export function validateUpgrade(input: {
  animal: Animal;
  dam: Animal | null;
  sire: Animal | null;
  breed: Breed;
  rules: ClassRule[];
}): UpgradeValidationResult {
  const { animal, dam, sire, breed, rules } = input;
  const errors: string[] = [];

  if (animal.status !== 'verified' || !animal.kNumber) {
    errors.push('Only verified animals with an issued K number can be upgraded.');
  }

  if (!dam) {
    errors.push('A registered dam (by K number) must be selected.');
  } else {
    if (dam.id === animal.id) errors.push('An animal cannot be its own dam.');
    if (dam.status !== 'verified' || !dam.kNumber) {
      errors.push('Selected dam must be verified with a K number.');
    }
    if (dam.sex !== 'female') {
      errors.push('Selected dam must be female.');
    }
    if (dam.breedId !== animal.breedId) {
      errors.push('Selected dam must match the animal breed for an upgrade.');
    }
  }

  if (!sire) {
    errors.push('A registered sire (by K number) must be selected.');
  } else {
    if (sire.id === animal.id) errors.push('An animal cannot be its own sire.');
    if (sire.status !== 'verified' || !sire.kNumber) {
      errors.push('Selected sire must be verified with a K number.');
    }
    if (sire.sex !== 'male') {
      errors.push('Selected sire must be male.');
    }
    if (sire.breedId !== animal.breedId) {
      errors.push('Selected sire must match the animal breed for an upgrade.');
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const calc = calculateAnimalClass({ breed, dam, sire, rules });
  if (getClassRank(calc.animalClass) <= getClassRank(animal.animalClass)) {
    return {
      valid: false,
      errors: [
        `Calculated class (${calc.animalClass}) is not higher than current class (${animal.animalClass}). Class can only move up.`,
      ],
    };
  }

  return {
    valid: true,
    errors: [],
    resultingClass: calc.animalClass,
    ruleVersion: calc.ruleVersion,
    reason: calc.reason,
  };
}

/**
 * Upgrade billing rule (KLBA Section 9):
 * Upgrade invoice = today's fee for the new class minus the first payment recorded for that animal.
 * If the result is zero or negative, no invoice is issued.
 */
export function calculateUpgradeFee(
  newClassFeeKes: number,
  firstPaymentRecordedKes: number
): { amountKes: number; issueInvoice: boolean } {
  const diff = Math.round(newClassFeeKes - firstPaymentRecordedKes);
  if (diff <= 0) {
    return { amountKes: 0, issueInvoice: false };
  }
  return { amountKes: diff, issueInvoice: true };
}

export function formatKNumber(sequence: number, prefix = 'K'): string {
  return `${prefix}${String(sequence).padStart(8, '0')}`;
}

export function formatRegNumber(breedCode: string, sequence: number): string {
  return `${breedCode.toUpperCase()}-KE-${String(sequence).padStart(6, '0')}`;
}

export function formatInvoiceNumber(sequence: number, year = new Date().getFullYear()): string {
  return `INV-${year}-${String(sequence).padStart(5, '0')}`;
}

export function formatReceiptNumber(sequence: number, year = new Date().getFullYear()): string {
  return `RCT-${year}-${String(sequence).padStart(5, '0')}`;
}

export function formatCreditNoteNumber(sequence: number, year = new Date().getFullYear()): string {
  return `CRN-${year}-${String(sequence).padStart(5, '0')}`;
}

export function formatAppRef(sequence: number, year = new Date().getFullYear()): string {
  return `APP-${year}-${String(sequence).padStart(6, '0')}`;
}

export function formatCertificateNumber(
  type: 'registration' | 'lactation',
  sequence: number,
  year = new Date().getFullYear()
): string {
  const tag = type === 'registration' ? 'REG' : 'LAC';
  return `KLBA-${tag}-${year}-${String(sequence).padStart(6, '0')}`;
}
