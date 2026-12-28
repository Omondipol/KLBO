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
  return `CN-${year}-${String(sequence).padStart(5, '0')}`;
}

export function formatAppRef(sequence: number, year = new Date().getFullYear()): string {
  return `APP-${year}-${String(sequence).padStart(6, '0')}`;
}

export function formatCertificateNumber(
  type: 'registration' | 'lactation',
  sequence: number,
  year = new Date().getFullYear()
): string {
  if (type === 'lactation') {
    return `LAC-${year}-${String(sequence).padStart(5, '0')}`;
  }
  return `KLBA-REG-${year}-${String(sequence).padStart(6, '0')}`;
}

export function formatTransferLetterNumber(
  sequence: number,
  year = new Date().getFullYear()
): string {
  return `TRF-${year}-${String(sequence).padStart(5, '0')}`;
}

export const DEFAULT_HERD_BOOK_TEMPLATES: Record<AnimalClass, string> = {
  Pedigree: '{seq}.{volumeRoman}',
  Purebred: 'PB/{seq}',
  Foundation: '',
  Pool: 'PL/{seq}',
};

export const DEFAULT_HERD_BOOK_VOLUME = 85; // LXXXV

export function toRomanNumeral(num: number): string {
  const n = Math.floor(num);
  if (!Number.isFinite(n) || n <= 0 || n >= 4000) return String(num);
  const pairs: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let remaining = n;
  let out = '';
  for (const [value, symbol] of pairs) {
    while (remaining >= value) {
      out += symbol;
      remaining -= value;
    }
  }
  return out;
}

/**
 * Spec K number format: letter K (or prefix), two-digit year, six-digit sequence.
 * Example: sequence 3777 in 2026 -> K26003777.
 */
export function formatAnnualKNumber(
  sequence: number,
  year = new Date().getFullYear(),
  prefix = 'K'
): string {
  const yy = String(year).slice(-2).padStart(2, '0');
  const seqStr = String(Math.max(0, Math.floor(sequence))).padStart(6, '0');
  return `${prefix.toUpperCase()}${yy}${seqStr}`;
}

/**
 * Format a herd book number from an editable per-class template.
 * Returns null if the template is blank (e.g. Foundation awaiting configuration).
 * Supported tokens: {seq}, {seq:N}, {roman}, {volumeRoman}, {year}, {yy}, {breed}.
 */
export function formatHerdBookNumber(
  template: string | undefined | null,
  ctx: {
    seq: number;
    volume?: number;
    year?: number;
    breedCode?: string;
  }
): string | null {
  const trimmed = String(template ?? '').trim();
  if (!trimmed) return null;
  const year = ctx.year ?? new Date().getFullYear();
  const volumeRoman = toRomanNumeral(ctx.volume ?? DEFAULT_HERD_BOOK_VOLUME);
  const seqRoman = toRomanNumeral(ctx.seq);
  const paddedRegex = /\{seq:(\d+)\}/g;
  return trimmed
    .replace(paddedRegex, (_match, width) => {
      const w = Math.max(1, Math.min(12, Number(width) || 1));
      return String(ctx.seq).padStart(w, '0');
    })
    .replaceAll('{seq}', String(ctx.seq))
    .replaceAll('{roman}', seqRoman)
    .replaceAll('{volumeRoman}', volumeRoman)
    .replaceAll('{year}', String(year))
    .replaceAll('{yy}', String(year).slice(-2).padStart(2, '0'))
    .replaceAll('{breed}', String(ctx.breedCode ?? '').toUpperCase());
}

/**
 * Automatic verification route:
 * - Farm has NO verified animals yet -> 'inspector' (field visit required)
 * - Otherwise -> 'office' (desk check against lineage records)
 */
export function determineVerificationRoute(
  farmId: string,
  animals: ReadonlyArray<Pick<Animal, 'farmId' | 'status'>>
): 'inspector' | 'office' {
  const hasVerified = animals.some(
    (a) => a.farmId === farmId && a.status === 'verified'
  );
  return hasVerified ? 'office' : 'inspector';
}

export const MIN_INSPECTOR_PHOTOS = 2;
export const MAX_INSPECTOR_PHOTOS = 8;

export function validateInspectorPhotoCount(count: number): {
  valid: boolean;
  error?: string;
} {
  if (count < MIN_INSPECTOR_PHOTOS) {
    return {
      valid: false,
      error: `Capture at least ${MIN_INSPECTOR_PHOTOS} photos before submitting the inspection.`,
    };
  }
  if (count > MAX_INSPECTOR_PHOTOS) {
    return {
      valid: false,
      error: `Maximum ${MAX_INSPECTOR_PHOTOS} photos allowed per animal.`,
    };
  }
  return { valid: true };
}
