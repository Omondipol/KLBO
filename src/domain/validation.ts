import type { Animal, Breed, Lactation, MilkEntry } from './types';

export interface MilkValidationResult {
  valid: boolean;
  errors: string[];
  totalYield: number;
}

export function validateMilkEntry(input: {
  animal: Animal | null;
  breed: Breed | null;
  lactation: Lactation | null;
  existingEntries: MilkEntry[];
  date: string;
  morningYield: number;
  eveningYield: number;
  todayStr: string;
}): MilkValidationResult {
  const { animal, breed, lactation, existingEntries, date, morningYield, eveningYield, todayStr } =
    input;
  const errors: string[] = [];

  if (!animal || !breed) {
    return { valid: false, errors: ['Animal record not found.'], totalYield: 0 };
  }

  if (animal.status !== 'verified' || !animal.kNumber) {
    errors.push('Milk records are only accepted for verified animals with a K number.');
  }
  if (animal.sex !== 'female') {
    errors.push('Milk records are only accepted for female animals.');
  }
  if (breed.purpose !== 'dairy' && breed.purpose !== 'both') {
    errors.push(`${breed.name} is tagged as beef only and does not support milk recording.`);
  }
  if (!lactation || lactation.status !== 'active') {
    errors.push('An active lactation is required before logging milk records.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.push('Enter a valid date (YYYY-MM-DD).');
  } else if (date > todayStr) {
    errors.push('Future dates are not allowed for milk recording.');
  }

  const dup = existingEntries.find(
    (e) => e.animalId === animal.id && e.date === date
  );
  if (dup) {
    errors.push(`A milk entry already exists for ${animal.name} on ${date}.`);
  }

  const morning = Number(morningYield);
  const evening = Number(eveningYield);

  if (Number.isNaN(morning) || morning < 0 || morning > 45) {
    errors.push('Morning yield must be between 0 and 45 litres.');
  }
  if (Number.isNaN(evening) || evening < 0 || evening > 45) {
    errors.push('Evening yield must be between 0 and 45 litres.');
  }

  const totalYield = Math.round((morning + evening) * 100) / 100;
  if (totalYield <= 0) {
    errors.push('Combined daily yield must be greater than 0 litres.');
  } else if (totalYield > 75) {
    errors.push('Combined daily yield above 75 litres exceeds realistic bounds.');
  }

  return {
    valid: errors.length === 0,
    errors,
    totalYield,
  };
}

export function validateLabEntry(input: {
  fatPercent: number;
  proteinPercent: number;
  cellCount: number;
  lactose: number;
  sampleNumber: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.sampleNumber.trim()) errors.push('Sample number is required.');
  if (input.fatPercent < 1 || input.fatPercent > 10) {
    errors.push('Fat percent must be between 1.0% and 10.0%.');
  }
  if (input.proteinPercent < 1 || input.proteinPercent > 7) {
    errors.push('Protein percent must be between 1.0% and 7.0%.');
  }
  if (input.cellCount < 0 || input.cellCount > 5000000) {
    errors.push('Somatic cell count must be between 0 and 5,000,000 cells/mL.');
  }
  if (input.lactose < 2 || input.lactose > 7) {
    errors.push('Lactose percent must be between 2.0% and 7.0%.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateLactationCertEligibility(input: {
  animal: Animal;
  breed: Breed;
  lactation: Lactation | null;
  milkEntries: MilkEntry[];
  minVerifiedRecords: number;
}): { eligible: boolean; reasons: string[]; verifiedCount: number; avgDailyYield: number } {
  const { animal, breed, lactation, milkEntries, minVerifiedRecords } = input;
  const reasons: string[] = [];

  if (animal.status !== 'verified') {
    reasons.push('Animal is not yet verified.');
  }
  if (breed.purpose !== 'dairy' && breed.purpose !== 'both') {
    reasons.push('Breed is not tagged for dairy milk recording.');
  }
  if (!lactation) {
    reasons.push('No lactation exists for this animal.');
  } else {
    if (lactation.status !== 'active') {
      reasons.push('Lactation has ended. Certificates can only be issued for an active lactation.');
    }
    if (lactation.unresolvedFlags) {
      reasons.push(`Unresolved lactation flag: ${lactation.flagReason || 'Pending review'}.`);
    }
  }

  const relevantEntries = lactation
    ? milkEntries.filter((e) => e.animalId === animal.id && e.lactationId === lactation.id)
    : [];

  const flaggedEntries = relevantEntries.filter((e) => e.flagged);
  if (flaggedEntries.length > 0) {
    reasons.push(`${flaggedEntries.length} milk entry record(s) have unresolved flags.`);
  }

  const verifiedEntries = relevantEntries.filter((e) => e.verified && !e.flagged);
  if (verifiedEntries.length < minVerifiedRecords) {
    reasons.push(
      `Needs at least ${minVerifiedRecords} verified milk records (currently ${verifiedEntries.length}).`
    );
  }

  const avgDailyYield =
    verifiedEntries.length > 0
      ? Math.round(
          (verifiedEntries.reduce((sum, e) => sum + e.totalYield, 0) /
            verifiedEntries.length) *
            10
        ) / 10
      : 0;

  return {
    eligible: reasons.length === 0,
    reasons,
    verifiedCount: verifiedEntries.length,
    avgDailyYield,
  };
}
