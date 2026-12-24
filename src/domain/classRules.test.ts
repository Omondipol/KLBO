import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAnimalClass,
  calculateUpgradeFee,
  formatAppRef,
  formatKNumber,
  formatRegNumber,
  validateUpgrade,
} from './classRules';
import type { Animal, Breed, ClassRule } from './types';

const friesian: Breed = {
  id: 'b-hf',
  code: 'HF',
  name: 'Friesian',
  species: 'cattle',
  purpose: 'dairy',
  gradingGroup: 'FRIESIAN',
  description: 'Dairy breed',
};

const jersey: Breed = {
  id: 'b-jr',
  code: 'JR',
  name: 'Jersey',
  species: 'cattle',
  purpose: 'dairy',
  gradingGroup: 'JERSEY',
  description: 'Dairy breed',
};

const ayrshire: Breed = {
  id: 'b-ay',
  code: 'AY',
  name: 'Ayrshire',
  species: 'cattle',
  purpose: 'unknown',
  gradingGroup: 'AYRSHIRE',
  description: 'Cattle breed',
};

const rules: ClassRule[] = [
  {
    id: 'r1',
    breedGroup: 'FRIESIAN',
    damClass: 'Foundation',
    sireClass: 'Pedigree',
    resultingClass: 'Purebred',
    version: 1,
    active: true,
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'u-it',
  },
  {
    id: 'r2',
    breedGroup: 'FRIESIAN',
    damClass: 'Purebred',
    sireClass: 'Pedigree',
    resultingClass: 'Pedigree',
    version: 1,
    active: true,
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'u-it',
  },
  {
    id: 'r3-old',
    breedGroup: 'FRIESIAN',
    damClass: 'Foundation',
    sireClass: 'Foundation',
    resultingClass: 'Purebred',
    version: 1,
    active: false,
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'u-it',
  },
  {
    id: 'r3-new',
    breedGroup: 'FRIESIAN',
    damClass: 'Foundation',
    sireClass: 'Foundation',
    resultingClass: 'Foundation',
    version: 2,
    active: true,
    updatedAt: '2026-02-01T00:00:00Z',
    updatedBy: 'u-it',
  },
];

function makeAnimal(overrides: Partial<Animal>): Animal {
  return {
    id: 'a-1',
    tempRef: 'APP-2026-000123',
    kNumber: 'K25006395',
    regNumber: 'HF-KE-000101',
    farmId: 'f-1',
    name: 'Nyota',
    earTag: 'KE-101',
    breedId: 'b-hf',
    sex: 'female',
    birthDate: '2024-03-10',
    damId: null,
    sireId: null,
    animalClass: 'Foundation',
    ruleVersionUsed: 1,
    status: 'verified',
    verificationRoute: 'office',
    firstPaymentAmount: 1500,
    createdAt: '2025-01-10T08:00:00Z',
    ...overrides,
  };
}

test('missing dam or sire results in Foundation class without staff flag', () => {
  const res = calculateAnimalClass({ breed: friesian, dam: null, sire: null, rules });
  assert.equal(res.animalClass, 'Foundation');
  assert.equal(res.flaggedForStaff, false);

  const resOnlyDam = calculateAnimalClass({
    breed: friesian,
    dam: makeAnimal({ id: 'd1', animalClass: 'Pedigree', sex: 'female' }),
    sire: null,
    rules,
  });
  assert.equal(resOnlyDam.animalClass, 'Foundation');
  assert.equal(resOnlyDam.flaggedForStaff, false);
});

test('crossbreed parents (Friesian dam x Jersey sire) result in Pool class', () => {
  const res = calculateAnimalClass({
    breed: friesian,
    dam: makeAnimal({ id: 'd1', breedId: friesian.id, animalClass: 'Pedigree', sex: 'female' }),
    sire: makeAnimal({ id: 's1', breedId: jersey.id, animalClass: 'Pedigree', sex: 'male' }),
    rules,
  });
  assert.equal(res.animalClass, 'Pool');
  assert.equal(res.flaggedForStaff, false);
});

test('same-breed active rule table promotes Foundation x Pedigree to Purebred and ignores inactive rules', () => {
  const res = calculateAnimalClass({
    breed: friesian,
    dam: makeAnimal({ id: 'd1', animalClass: 'Foundation', sex: 'female' }),
    sire: makeAnimal({ id: 's1', animalClass: 'Pedigree', sex: 'male' }),
    rules,
  });
  assert.equal(res.animalClass, 'Purebred');
  assert.equal(res.flaggedForStaff, false);

  const resVersioned = calculateAnimalClass({
    breed: friesian,
    dam: makeAnimal({ id: 'd2', animalClass: 'Foundation', sex: 'female' }),
    sire: makeAnimal({ id: 's2', animalClass: 'Foundation', sex: 'male' }),
    rules,
  });
  assert.equal(resVersioned.animalClass, 'Foundation');
  assert.equal(resVersioned.ruleVersion, 2);
});

test('unmatched class rule defaults to Foundation and flags animal for staff', () => {
  const res = calculateAnimalClass({
    breed: ayrshire,
    dam: makeAnimal({ id: 'd1', breedId: ayrshire.id, animalClass: 'Foundation', sex: 'female' }),
    sire: makeAnimal({ id: 's1', breedId: ayrshire.id, animalClass: 'Pedigree', sex: 'male' }),
    rules,
  });
  assert.equal(res.animalClass, 'Foundation');
  assert.equal(res.flaggedForStaff, true);
  assert.ok(res.flagReason && res.flagReason.length > 0);
});

test('upgrade validation enforces registered parents, sex, breed, and upward-only class move', () => {
  const target = makeAnimal({ id: 'a-target', animalClass: 'Foundation' });
  const dam = makeAnimal({ id: 'a-dam', animalClass: 'Foundation', sex: 'female', kNumber: 'K25006301' });
  const sire = makeAnimal({ id: 'a-sire', animalClass: 'Pedigree', sex: 'male', kNumber: 'K25006302' });

  const ok = validateUpgrade({ animal: target, dam, sire, breed: friesian, rules });
  assert.equal(ok.valid, true);
  assert.equal(ok.resultingClass, 'Purebred');

  const unregParent = validateUpgrade({
    animal: target,
    dam: { ...dam, status: 'draft', kNumber: null },
    sire,
    breed: friesian,
    rules,
  });
  assert.equal(unregParent.valid, false);

  const wrongSex = validateUpgrade({
    animal: target,
    dam: { ...dam, sex: 'male' },
    sire,
    breed: friesian,
    rules,
  });
  assert.equal(wrongSex.valid, false);

  const downgrade = validateUpgrade({
    animal: makeAnimal({ id: 'a-ped', animalClass: 'Pedigree' }),
    dam,
    sire,
    breed: friesian,
    rules,
  });
  assert.equal(downgrade.valid, false);
});

test('upgrade invoice formula subtracts first payment and skips zero/negative balances', () => {
  assert.deepEqual(calculateUpgradeFee(2500, 1500), { amountKes: 1000, issueInvoice: true });
  assert.deepEqual(calculateUpgradeFee(1500, 1500), { amountKes: 0, issueInvoice: false });
  assert.deepEqual(calculateUpgradeFee(1200, 1500), { amountKes: 0, issueInvoice: false });
});

test('K number, Herd Book reg number, and APP temporary reference formatting match spec', () => {
  assert.equal(formatKNumber(25006395), 'K25006395');
  assert.equal(formatRegNumber('hf', 412), 'HF-KE-000412');
  assert.equal(formatAppRef(123, 2026), 'APP-2026-000123');
});
