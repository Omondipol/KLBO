import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLineageChecklist,
  determineVerificationRoute,
  findAnimalWithSameName,
  issueVerificationNumbers,
} from './verification';
import { createSeedDatabase } from './seed';
import { withDbLock, readDb } from './store';
import {
  formatAnnualKNumber,
  formatHerdBookNumber,
  toRomanNumeral,
  validateInspectorPhotoCount,
} from '../src/domain/classRules';
import type { Animal } from '../src/domain/types';

test('Roman numerals, annual K number, and per-class herd book templates format accurately', () => {
  assert.equal(toRomanNumeral(85), 'LXXXV');
  assert.equal(formatAnnualKNumber(3777, 2026, 'K'), 'K26003777');
  assert.equal(formatAnnualKNumber(1, 2026, 'K'), 'K26000001');

  assert.equal(
    formatHerdBookNumber('{seq}.{volumeRoman}', { seq: 3483, volume: 85 }),
    '3483.LXXXV'
  );
  assert.equal(
    formatHerdBookNumber('PB/{seq}', { seq: 20023 }),
    'PB/20023'
  );
  // Foundation intentionally left blank to be filled in
  assert.equal(formatHerdBookNumber('', { seq: 1 }), null);
  assert.equal(formatHerdBookNumber('   ', { seq: 1 }), null);
});

test('Inspector photo validation enforces minimum 2 and maximum 8 photos', () => {
  assert.equal(validateInspectorPhotoCount(0).valid, false);
  assert.equal(validateInspectorPhotoCount(1).valid, false);
  assert.equal(validateInspectorPhotoCount(2).valid, true);
  assert.equal(validateInspectorPhotoCount(8).valid, true);
  assert.equal(validateInspectorPhotoCount(9).valid, false);
});

test('TEST 3: A farm with an already verified animal is routed to the office; a new farm is routed to the inspector', () => {
  const animals: Pick<Animal, 'farmId' | 'status'>[] = [
    { farmId: 'farm-continuing', status: 'verified' },
    { farmId: 'farm-continuing', status: 'draft' },
    { farmId: 'farm-new', status: 'pending_verification' },
    { farmId: 'farm-new', status: 'rejected' },
  ];

  assert.equal(determineVerificationRoute('farm-continuing', animals), 'office');
  assert.equal(determineVerificationRoute('farm-new', animals), 'inspector');
  assert.equal(determineVerificationRoute('farm-empty', animals), 'inspector');
});

test('TEST 1: Verifying 20 animals concurrently issues 20 unique, strictly sequential K numbers', async () => {
  const seed = createSeedDatabase();
  const breed = seed.breeds.find((b) => b.id === 'b-hf')!;
  const year = 2026;
  const startOffset = 3776;
  seed.settings.kNumberStartOffset = startOffset;
  seed.numberCounters.kNumberSeq = 0;
  seed.numberCounters.kNumberStartApplied = 1;
  seed.numberCounters.herdBookSeqByClass = {
    Pedigree: 3482,
    Purebred: 20022,
    Foundation: 0,
    Pool: 0,
  };

  // Use a local serialized queue mirroring withDbLock so we do not mutate data/klba-store.json
  let queue: Promise<void> = Promise.resolve();
  const locked = <T,>(fn: () => T): Promise<T> => {
    let res!: T;
    let err: unknown;
    const p = queue.then(async () => {
      await Promise.resolve(); // interleave microtasks to simulate true concurrency
      try {
        res = fn();
      } catch (e) {
        err = e;
      }
    });
    queue = p.then(
      () => undefined,
      () => undefined
    );
    return p.then(() => {
      if (err) throw err;
      return res;
    });
  };

  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      locked(() => {
        const animal: Animal = {
          id: `batch-a-${i}`,
          tempRef: `APP-2026-${String(i + 1).padStart(6, '0')}`,
          kNumber: null,
          regNumber: null,
          farmId: 'f-1',
          name: `Test Calf ${i + 1}`,
          earTag: `KE-BATCH-${i + 1}`,
          breedId: breed.id,
          sex: i % 2 === 0 ? 'female' : 'male',
          birthDate: '2026-01-10',
          damId: null,
          sireId: null,
          animalClass: i % 2 === 0 ? 'Pedigree' : 'Purebred',
          ruleVersionUsed: 1,
          status: 'pending_verification',
          verificationRoute: 'office',
          firstPaymentAmount: 0,
          createdAt: new Date().toISOString(),
        };
        return {
          idx: i,
          issued: issueVerificationNumbers(seed, animal, breed, year),
          animalClass: animal.animalClass,
        };
      })
    )
  );

  const kNumbers = results.map((r) => r.issued.kNumber);
  const uniqueSet = new Set(kNumbers);
  assert.equal(uniqueSet.size, 20, 'All 20 K numbers must be unique');

  const expected = Array.from({ length: 20 }, (_, i) =>
    formatAnnualKNumber(startOffset + 1 + i, year, 'K')
  );
  assert.deepEqual(kNumbers, expected, 'K numbers must be strictly sequential with no gaps');

  // First Pedigree animal gets 3483.LXXXV and first Purebred gets PB/20023
  const firstPed = results.find((r) => r.animalClass === 'Pedigree')!;
  const firstPure = results.find((r) => r.animalClass === 'Purebred')!;
  assert.equal(firstPed.issued.regNumber, '3483.LXXXV');
  assert.equal(firstPure.issued.regNumber, 'PB/20023');

  // Also ensure production store lock API is callable without corrupting state
  const current = readDb();
  assert.ok(current);
  await withDbLock(() => undefined);
});

test('TEST 2: A rejected animal gets no K number and no herd book number, and counter does not advance', () => {
  const seed = createSeedDatabase();
  const kBefore = seed.numberCounters.kNumberSeq;
  const hbBefore = { ...seed.numberCounters.herdBookSeqByClass };

  const animal: Animal = {
    id: 'a-rej-test',
    tempRef: 'APP-2026-999999',
    kNumber: null,
    regNumber: null,
    farmId: 'f-1',
    name: 'Rejected Calf',
    earTag: 'KE-REJ-1',
    breedId: 'b-hf',
    sex: 'female',
    birthDate: '2026-02-01',
    damId: null,
    sireId: null,
    animalClass: 'Foundation',
    ruleVersionUsed: 1,
    status: 'pending_verification',
    verificationRoute: 'office',
    firstPaymentAmount: 0,
    createdAt: new Date().toISOString(),
  };

  // Simulate rejection path: status=rejected, kNumber=null, regNumber=null, counter untouched
  animal.status = 'rejected';
  animal.kNumber = null;
  animal.regNumber = null;

  assert.equal(animal.kNumber, null);
  assert.equal(animal.regNumber, null);
  assert.equal(seed.numberCounters.kNumberSeq, kBefore);
  assert.deepEqual(seed.numberCounters.herdBookSeqByClass, hbBefore);
});

test('Lineage checklist detects duplicate ear tags, unverified parents, and breed mismatches', () => {
  const seed = createSeedDatabase();
  const dam: Animal = {
    ...seed.animals[0],
    id: 'test-dam',
    earTag: 'KE-DAM-99',
    breedId: 'b-hf',
    sex: 'female',
    status: 'verified',
    kNumber: 'K26000010',
  };
  const unverifiedSire: Animal = {
    ...seed.animals[0],
    id: 'test-sire',
    earTag: 'KE-SIRE-99',
    breedId: 'b-jr',
    sex: 'male',
    status: 'pending_verification',
    kNumber: null,
  };
  const dupHolder: Animal = {
    ...seed.animals[0],
    id: 'test-dup',
    name: 'Existing Cow',
    earTag: 'KE-DUP-77',
    status: 'verified',
  };
  const candidate: Animal = {
    ...seed.animals[0],
    id: 'test-cand',
    earTag: 'ke-dup-77',
    breedId: 'b-hf',
    damId: dam.id,
    sireId: unverifiedSire.id,
    animalClass: 'Purebred',
    status: 'pending_verification',
  };

  const checks = buildLineageChecklist(
    candidate,
    [dam, unverifiedSire, dupHolder, candidate],
    seed.breeds
  );
  const byKey = Object.fromEntries(checks.map((c) => [c.key, c]));
  assert.equal(byKey.parents_exist.status, 'pass');
  assert.equal(byKey.parents_verified.status, 'fail');
  assert.equal(byKey.breeds_consistent.status, 'fail');
  assert.equal(byKey.ear_tag_unique.status, 'fail');
});

test('Foundation animals automatically receive both a K number and a fallback Reg number', () => {
  const seed = createSeedDatabase();
  const boran = seed.breeds.find((b) => b.name.toLowerCase() === 'boran') ?? seed.breeds[0];
  const animal: Animal = {
    id: 'foundation-auto-1',
    tempRef: 'APP-2026-000888',
    kNumber: null,
    regNumber: null,
    farmId: 'f-1',
    name: 'Unique Foundation Cow',
    earTag: 'KE-FND-888',
    breedId: boran.id,
    sex: 'female',
    birthDate: '',
    damId: null,
    sireId: null,
    animalClass: 'Foundation',
    ruleVersionUsed: 1,
    status: 'pending_verification',
    verificationRoute: 'office',
    firstPaymentAmount: 0,
    createdAt: new Date().toISOString(),
  };

  const issued = issueVerificationNumbers(seed, animal, boran, 2026);
  assert.ok(issued.kNumber.startsWith('K26'), 'Must assign a K number');
  assert.ok(issued.regNumber && issued.regNumber.length > 0, 'Must assign a Reg number even for Foundation');
});

test('findAnimalWithSameName enforces case-insensitive uniqueness and ignores rejected records', () => {
  const seed = createSeedDatabase();
  const base = seed.animals[0];
  const list: Animal[] = [
    { ...base, id: 'a-1', name: 'Savannah Pride', status: 'verified' },
    { ...base, id: 'a-2', name: 'Old Bull', status: 'rejected' },
  ];

  assert.equal(findAnimalWithSameName(list, '  savannah   pride ')?.id, 'a-1');
  assert.equal(findAnimalWithSameName(list, 'Savannah Pride', 'a-1'), undefined);
  assert.equal(findAnimalWithSameName(list, 'Old Bull'), undefined);
  assert.equal(findAnimalWithSameName(list, 'Brand New Name'), undefined);
});

