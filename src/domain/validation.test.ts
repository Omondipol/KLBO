import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFixedTwoDecimalMilkInput,
  formatMilkYield,
  validateLabEntry,
  validateLactationCertEligibility,
  validateMilkEntry,
} from './validation';
import type { Animal, Breed, Lactation, MilkEntry } from './types';

const dairyBreed: Breed = {
  id: 'b-hf',
  code: 'HF',
  name: 'Holstein Friesian',
  species: 'cattle',
  purpose: 'dairy',
  gradingGroup: 'DAIRY_EXOTIC',
  description: 'Dairy',
};

const beefBreed: Breed = {
  id: 'b-bn',
  code: 'BN',
  name: 'Boran',
  species: 'cattle',
  purpose: 'beef',
  gradingGroup: 'BEEF_INDIGENOUS',
  description: 'Beef',
};

const cow: Animal = {
  id: 'a-cow',
  tempRef: 'TMP-1',
  kNumber: 'K25006395',
  regNumber: 'HF-KE-000101',
  farmId: 'f-1',
  name: 'Baraka',
  earTag: 'KE-01',
  breedId: 'b-hf',
  sex: 'female',
  birthDate: '2022-04-01',
  damId: null,
  sireId: null,
  animalClass: 'Purebred',
  ruleVersionUsed: 1,
  status: 'verified',
  verificationRoute: 'office',
  firstPaymentAmount: 2000,
  createdAt: '2023-01-01T00:00:00Z',
};

const activeLactation: Lactation = {
  id: 'lac-1',
  animalId: 'a-cow',
  farmId: 'f-1',
  lactationNumber: 2,
  calvingDate: '2026-09-01',
  status: 'active',
  unresolvedFlags: false,
};

const existingEntry: MilkEntry = {
  id: 'm-1',
  animalId: 'a-cow',
  farmId: 'f-1',
  lactationId: 'lac-1',
  date: '2026-12-20',
  morningYield: 14,
  eveningYield: 11,
  totalYield: 25,
  notes: '',
  source: 'farmer_reported',
  verified: true,
  flagged: false,
  createdBy: 'u-farmer',
  createdAt: '2026-12-20T10:00:00Z',
};

test('valid milk entry passes checks', () => {
  const res = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [existingEntry],
    date: '2026-12-21',
    morningYield: 13.5,
    eveningYield: 10.5,
    todayStr: '2026-12-23',
  });
  assert.equal(res.valid, true);
  assert.equal(res.totalYield, 24);
});

test('milk entry rejects future date, duplicate date, beef breed, male, and unrealistic yields', () => {
  const future = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-29',
    morningYield: 12,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(future.valid, false);

  const dup = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [existingEntry],
    date: '2026-12-20',
    morningYield: 12,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(dup.valid, false);

  const beef = validateMilkEntry({
    animal: { ...cow, breedId: beefBreed.id },
    breed: beefBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-21',
    morningYield: 12,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(beef.valid, false);

  const bull = validateMilkEntry({
    animal: { ...cow, sex: 'male' },
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-21',
    morningYield: 12,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(bull.valid, false);

  const highWarn = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-21',
    morningYield: 44,
    eveningYield: 40,
    todayStr: '2026-12-23',
  });
  assert.equal(highWarn.valid, true);
  assert.ok(highWarn.warnings.length > 0);

  const atMax = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-21',
    morningYield: 100,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(atMax.valid, true);
  assert.ok(atMax.warnings.length > 0);

  const excessive = validateMilkEntry({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    existingEntries: [],
    date: '2026-12-21',
    morningYield: 100.01,
    eveningYield: 10,
    todayStr: '2026-12-23',
  });
  assert.equal(excessive.valid, false);
});

test('fixed 2-decimal milk yield formatter shifts digits and caps at 10000 (100.00 L)', () => {
  assert.equal(applyFixedTwoDecimalMilkInput(''), '');
  assert.equal(applyFixedTwoDecimalMilkInput('25'), '0.25');
  assert.equal(applyFixedTwoDecimalMilkInput('250'), '2.50');
  assert.equal(applyFixedTwoDecimalMilkInput('2500'), '25.00');
  assert.equal(applyFixedTwoDecimalMilkInput('10000'), '100.00');
  assert.equal(applyFixedTwoDecimalMilkInput('10001'), '100.00');
  assert.equal(applyFixedTwoDecimalMilkInput('2.500', '2.50'), '25.00');
  assert.equal(applyFixedTwoDecimalMilkInput('0.0', '0.00'), '');
  assert.equal(formatMilkYield(14), '14.00');
  assert.equal(formatMilkYield(12.5), '12.50');
});

test('lactation certificate checks active lactation, flags, and minimum verified count', () => {
  const entries = [
    existingEntry,
    { ...existingEntry, id: 'm-2', date: '2026-12-21', totalYield: 23 },
    { ...existingEntry, id: 'm-3', date: '2026-12-22', totalYield: 27 },
  ];

  const eligible = validateLactationCertEligibility({
    animal: cow,
    breed: dairyBreed,
    lactation: activeLactation,
    milkEntries: entries,
    minVerifiedRecords: 3,
  });
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.avgDailyYield, 25);

  const ended = validateLactationCertEligibility({
    animal: cow,
    breed: dairyBreed,
    lactation: { ...activeLactation, status: 'ended' },
    milkEntries: entries,
    minVerifiedRecords: 3,
  });
  assert.equal(ended.eligible, false);
});

test('lab validation checks biological ranges', () => {
  assert.equal(
    validateLabEntry({
      fatPercent: 3.9,
      proteinPercent: 3.3,
      cellCount: 145000,
      lactose: 4.8,
      sampleNumber: 'LAB-2026-081',
    }).valid,
    true
  );
  assert.equal(
    validateLabEntry({
      fatPercent: 18,
      proteinPercent: 3.3,
      cellCount: 145000,
      lactose: 4.8,
      sampleNumber: 'LAB-2026-082',
    }).valid,
    false
  );
});
