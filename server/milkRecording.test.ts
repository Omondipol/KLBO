import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  canUserSeeNotification,
  createMilkEntryWithRules,
  editMilkEntryWithReason,
  ensureMilkConfig,
  openLactationRecord,
  recordLabTestDayBatch,
} from './milkRecording';

test('TEST 1: Beef animal, bull, dry cow with no active lactation, and unverified animal are all rejected', () => {
  const db = createSeedDatabase();
  ensureMilkConfig(db);

  const farmerUser = db.users.find((u) => u.role === 'farmer')!;
  const farm = db.farms.find((f) => f.farmerId === db.farmers.find((fm) => fm.userId === farmerUser.id)!.id)!;
  const dairyBreed = db.breeds.find((b) => b.purpose === 'dairy')!;
  let beefBreed = db.breeds.find((b) => b.purpose === 'beef');
  if (!beefBreed) {
    beefBreed = {
      id: 'b-beef-test',
      code: 'ANG',
      name: 'Aberdeen Angus',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'BEEF',
      description: 'Test beef breed',
    };
    db.breeds.push(beefBreed);
  }

  const baseAnimal = {
    tempRef: 'APP-T1',
    farmId: farm.id,
    earTag: 'T1-TAG',
    birthDate: '2022-01-01',
    damId: null,
    sireId: null,
    animalClass: 'Foundation' as const,
    ruleVersionUsed: 1,
    verificationRoute: 'office' as const,
    firstPaymentAmount: 0,
    createdAt: new Date().toISOString(),
  };

  // 1) Beef animal (even if verified female with active lactation)
  const beefAnimal = {
    ...baseAnimal,
    id: 'a-beef-t1',
    name: 'Beef Cow',
    kNumber: 'K26900001',
    regNumber: 'B1',
    breedId: beefBreed.id,
    sex: 'female' as const,
    status: 'verified' as const,
  };
  db.animals.push(beefAnimal);
  db.lactations.push({
    id: 'lac-beef-t1',
    animalId: beefAnimal.id,
    farmId: farm.id,
    lactationNumber: 1,
    calvingDate: '2026-01-01',
    status: 'active',
    unresolvedFlags: false,
  });
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: beefAnimal.id, date: '2026-02-01', morningYield: 5, eveningYield: 5 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /beef/i
  );

  // 2) Bull (verified male dairy)
  const bull = {
    ...baseAnimal,
    id: 'a-bull-t1',
    name: 'Dairy Bull',
    kNumber: 'K26900002',
    regNumber: 'B2',
    breedId: dairyBreed.id,
    sex: 'male' as const,
    status: 'verified' as const,
  };
  db.animals.push(bull);
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: bull.id, date: '2026-02-01', morningYield: 5, eveningYield: 5 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /female/i
  );

  // 3) Dry cow with no active lactation
  const dryCow = {
    ...baseAnimal,
    id: 'a-dry-t1',
    name: 'Dry Cow',
    kNumber: 'K26900003',
    regNumber: 'B3',
    breedId: dairyBreed.id,
    sex: 'female' as const,
    status: 'verified' as const,
  };
  db.animals.push(dryCow);
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: dryCow.id, date: '2026-02-01', morningYield: 5, eveningYield: 5 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /active lactation/i
  );

  // 4) Unverified animal (no K number)
  const unverified = {
    ...baseAnimal,
    id: 'a-unv-t1',
    name: 'Pending Heifer',
    kNumber: null,
    regNumber: null,
    breedId: dairyBreed.id,
    sex: 'female' as const,
    status: 'pending_verification' as const,
  };
  db.animals.push(unverified);
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: unverified.id, date: '2026-02-01', morningYield: 5, eveningYield: 5 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /verified/i
  );
});

test('TEST 2: Duplicate entry for same animal and date is rejected; before-lactation date rejected; >40L warns', () => {
  const db = createSeedDatabase();
  ensureMilkConfig(db);

  const farmerUser = db.users.find((u) => u.role === 'farmer')!;
  const staffUser = db.users.find((u) => u.role === 'staff')!;
  const farm = db.farms.find((f) => f.farmerId === db.farmers.find((fm) => fm.userId === farmerUser.id)!.id)!;
  const dairyBreed = db.breeds.find((b) => b.purpose === 'dairy')!;

  const cow = {
    id: 'a-dup-t2',
    tempRef: 'APP-T2',
    kNumber: 'K26900010',
    regNumber: 'HB-10',
    farmId: farm.id,
    name: 'Daisy Milk',
    earTag: 'T2-TAG',
    breedId: dairyBreed.id,
    sex: 'female' as const,
    birthDate: '2022-01-01',
    damId: null,
    sireId: null,
    animalClass: 'Pedigree' as const,
    ruleVersionUsed: 1,
    status: 'verified' as const,
    verificationRoute: 'office' as const,
    firstPaymentAmount: 0,
    createdAt: new Date().toISOString(),
  };
  db.animals.push(cow);
  openLactationRecord(db, { animalId: cow.id, calvingDate: '2026-05-01', startCode: 'calving' }, staffUser);

  // Date before lactation start rejected
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: cow.id, date: '2026-04-30', morningYield: 10, eveningYield: 10 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /lactation start/i
  );

  // Valid entry (>40L warning on morning milking)
  const first = createMilkEntryWithRules(
    db,
    { animalId: cow.id, date: '2026-06-01', morningYield: 42, eveningYield: 15 },
    farmerUser,
    { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
  );
  assert.equal(first.entry.source, 'farmer_reported');
  assert.equal(first.entry.verified, false);
  assert.ok(first.warnings.length > 0, 'Should warn above 40L per milking');

  // Duplicate on same animal + date rejected
  assert.throws(
    () =>
      createMilkEntryWithRules(
        db,
        { animalId: cow.id, date: '2026-06-01', morningYield: 12, eveningYield: 10 },
        farmerUser,
        { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
      ),
    /already exists/i
  );

  // Recorder edit requires a reason
  assert.throws(
    () =>
      editMilkEntryWithReason(
        db,
        first.entry.id,
        { morningYield: 20, eveningYield: 15, reason: '' },
        staffUser
      ),
    /reason is required/i
  );
});

test('TEST 3: Milk recorder only gets alerts for their own region and matching specialization', () => {
  const db = createSeedDatabase();
  ensureMilkConfig(db);

  const farmerUser = db.users.find((u) => u.role === 'farmer')!;
  const farm = db.farms.find((f) => f.farmerId === db.farmers.find((fm) => fm.userId === farmerUser.id)!.id)!;
  const farmCounty = farm.county;
  const otherCounty = farmCounty.toLowerCase() === 'meru' ? 'Kisumu' : 'Meru';

  const localRecorder = {
    ...db.users.find((u) => u.role === 'staff')!,
    id: 'u-rec-local',
    name: 'Local Recorder',
    role: 'staff' as const,
    specialization: 'milk_recorder' as const,
    specializations: ['milk_recorder' as const],
    region: farmCounty,
    blocked: false,
  };
  const remoteRecorder = {
    ...localRecorder,
    id: 'u-rec-remote',
    name: 'Remote Recorder',
    region: otherCounty,
  };
  const labUser = {
    ...localRecorder,
    id: 'u-lab-only',
    name: 'Lab Tech',
    specialization: 'lab_staff' as const,
    specializations: ['lab_staff' as const],
    region: farmCounty,
  };
  db.users.push(localRecorder, remoteRecorder, labUser);

  const dairyBreed = db.breeds.find((b) => b.purpose === 'dairy')!;
  const cow = {
    id: 'a-reg-t3',
    tempRef: 'APP-T3',
    kNumber: 'K26900020',
    regNumber: 'HB-20',
    farmId: farm.id,
    name: 'Regional Star',
    earTag: 'T3-TAG',
    breedId: dairyBreed.id,
    sex: 'female' as const,
    birthDate: '2022-01-01',
    damId: null,
    sireId: null,
    animalClass: 'Pedigree' as const,
    ruleVersionUsed: 1,
    status: 'verified' as const,
    verificationRoute: 'office' as const,
    firstPaymentAmount: 0,
    createdAt: new Date().toISOString(),
  };
  db.animals.push(cow);
  openLactationRecord(db, { animalId: cow.id, calvingDate: '2026-01-10', startCode: 'calving' }, localRecorder);

  const res = createMilkEntryWithRules(
    db,
    { animalId: cow.id, date: '2026-07-01', morningYield: 12, eveningYield: 11 },
    farmerUser,
    { actorFarmIds: [farm.id], todayStr: '2026-12-23' }
  );

  const entryNotifs = db.notifications.filter((n) => n.entityId === res.entry.id);
  const localVisible = entryNotifs.filter((n) => canUserSeeNotification(n, localRecorder));
  const remoteVisible = entryNotifs.filter((n) => canUserSeeNotification(n, remoteRecorder));
  const labVisible = entryNotifs.filter((n) => canUserSeeNotification(n, labUser));

  assert.equal(localVisible.length, 1, 'Local milk recorder receives the new entry alert');
  assert.equal(remoteVisible.length, 0, 'Remote region recorder receives NO alert');
  assert.equal(labVisible.length, 1, 'Lab staff receives only lab-needed notification');
  assert.equal(labVisible[0].entityType, 'milk_lab');
  assert.equal(localVisible[0].entityType, 'milk');

  // Test day batch auto-calculates fatKg and proteinKg
  const td = recordLabTestDayBatch(
    db,
    {
      farmId: farm.id,
      date: '2026-07-01',
      type: 'official',
      results: [
        {
          animalId: cow.id,
          amYield: 12,
          pmYield: 11,
          fatPercent: 4.0,
          proteinPercent: 3.5,
          cellCount: 150000,
          lactose: 4.7,
          sampleNumber: 'LAB-701',
          testGroup: 'Group A',
        },
      ],
    },
    labUser
  );
  const savedLab = td.updatedEntries[0].labResult!;
  assert.equal(savedLab.daysYield, 23);
  assert.equal(savedLab.fatKg, 0.92); // 23 * 4%
  assert.equal(savedLab.proteinKg, 0.805); // 23 * 3.5%
});
