import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedDatabase } from './seed';
import {
  applyOfficeSyncBatch,
  buildMysqlEnvTemplate,
  buildMysqlSyncScript,
  getOfficeSyncStatus,
  verifyOfficeSyncAuth,
} from './officeSync';

test('verifyOfficeSyncAuth enforces configured secret and constant-time Bearer/header checks', () => {
  const prev = process.env.OFFICE_SYNC_API_KEY;
  try {
    delete process.env.OFFICE_SYNC_API_KEY;
    const unset = verifyOfficeSyncAuth('Bearer some-long-secret-key-1234', undefined);
    assert.equal(unset.ok, false);
    assert.equal(unset.status, 503);

    process.env.OFFICE_SYNC_API_KEY = 'short';
    const tooShort = verifyOfficeSyncAuth('Bearer short', undefined);
    assert.equal(tooShort.ok, false);
    assert.equal(tooShort.status, 503);

    const secret = 'klba-test-sync-secret-9876543210';
    process.env.OFFICE_SYNC_API_KEY = secret;
    assert.equal(verifyOfficeSyncAuth(undefined, undefined).status, 401);
    assert.equal(verifyOfficeSyncAuth('Bearer wrong-secret-value-0000', undefined).status, 401);
    assert.equal(verifyOfficeSyncAuth(`Bearer ${secret}`, undefined).ok, true);
    assert.equal(verifyOfficeSyncAuth(undefined, secret).ok, true);
  } finally {
    if (prev === undefined) delete process.env.OFFICE_SYNC_API_KEY;
    else process.env.OFFICE_SYNC_API_KEY = prev;
  }
});

test('applyOfficeSyncBatch imports farmers, farms, out-of-order pedigree animals, milk records, and auto-issues certificates idempotently', () => {
  const db = createSeedDatabase();
  const baseUrl = 'https://klba.example.org';
  const initFarmers = db.farmers.filter((f) => Boolean(f.legacyId)).length;
  const initFarms = db.farms.filter((f) => Boolean(f.legacyHerdId)).length;
  const initAnimals = db.animals.filter((a) => Boolean(a.legacyId)).length;

  // Sync offspring BEFORE its parents inside the same batch to verify two-pass linking
  const batch = {
    source: 'office-mysql-test',
    farmers: [
      {
        legacyId: 'MYSQL-FM-9001',
        fullName: 'Rift Valley Test Breeder',
        email: 'rv.sync@example.org',
        phone: '+254700999888',
        nationalIdOrReg: 'ID-9001-RV',
        county: 'Nakuru',
        poBox: '450',
        town: 'Naivasha',
        postalCode: '20117',
        verified: true,
      },
    ],
    farms: [
      {
        legacyHerdId: 'MYSQL-HRD-9001',
        herdNumber: 'HRD-MYSQL-9001',
        farmerLegacyId: 'MYSQL-FM-9001',
        name: 'Naivasha Sync Ranch',
        county: 'Nakuru',
        subCounty: 'Naivasha',
        productionType: 'dairy',
        verified: true,
      },
    ],
    animals: [
      {
        legacyId: 'MYSQL-AN-CHILD',
        kNumber: 'K26900003',
        farmLegacyHerdId: 'MYSQL-HRD-9001',
        name: 'Sync Calf',
        earTag: 'KE-SYNC-003',
        breedCode: 'HF',
        sex: 'female',
        birthDate: '2026-01-10',
        animalClass: 'Pedigree',
        status: 'verified',
        damLegacyId: 'MYSQL-AN-DAM',
        sireLegacyId: 'MYSQL-AN-SIRE',
      },
      {
        legacyId: 'MYSQL-AN-DAM',
        kNumber: 'K22900002',
        farmLegacyHerdId: 'MYSQL-HRD-9001',
        name: 'Sync Dam',
        earTag: 'KE-SYNC-002',
        breedCode: 'HF',
        sex: 'female',
        birthDate: '2022-04-12',
        animalClass: 'Pedigree',
        status: 'verified',
      },
      {
        legacyId: 'MYSQL-AN-SIRE',
        kNumber: 'K21900001',
        farmLegacyHerdId: 'MYSQL-HRD-9001',
        name: 'Sync Sire',
        earTag: 'KE-SYNC-001',
        breedCode: 'HF',
        sex: 'male',
        birthDate: '2021-02-20',
        animalClass: 'Pedigree',
        status: 'verified',
      },
    ],
    milkEntries: [
      {
        legacyId: 'MYSQL-MLK-1',
        animalLegacyId: 'MYSQL-AN-DAM',
        date: '2026-06-15',
        morningYield: 14.5,
        eveningYield: 11.5,
        lactationNumber: 2,
        fatPercent: 3.9,
        proteinPercent: 3.2,
        cellCount: 180000,
        lactose: 4.8,
        verified: true,
      },
    ],
  };

  const first = applyOfficeSyncBatch(db, batch, baseUrl);
  assert.equal(first.errors.length, 0, first.errors.join('; '));
  assert.equal(first.run.summary.farmers.created, 1);
  assert.equal(first.run.summary.farms.created, 1);
  assert.equal(first.run.summary.animals.created, 3);
  assert.equal(first.run.summary.milkEntries.created, 1);
  assert.ok(first.run.summary.certificatesIssued >= 3);

  const calf = db.animals.find((a) => a.legacyId === 'MYSQL-AN-CHILD');
  const dam = db.animals.find((a) => a.legacyId === 'MYSQL-AN-DAM');
  const sire = db.animals.find((a) => a.legacyId === 'MYSQL-AN-SIRE');
  assert.ok(calf && dam && sire);
  assert.equal(calf.damId, dam.id);
  assert.equal(calf.sireId, sire.id);

  // Re-running the exact same payload must not duplicate any records
  const second = applyOfficeSyncBatch(db, batch, baseUrl);
  assert.equal(second.errors.length, 0);
  assert.equal(second.run.summary.farmers.created, 0);
  assert.equal(second.run.summary.farms.created, 0);
  assert.equal(second.run.summary.animals.created, 0);
  assert.equal(second.run.summary.milkEntries.created, 0);
  assert.equal(db.farmers.filter((f) => f.legacyId === 'MYSQL-FM-9001').length, 1);
  assert.equal(db.farms.filter((f) => f.legacyHerdId === 'MYSQL-HRD-9001').length, 1);
  assert.equal(db.animals.filter((a) => a.legacyId === 'MYSQL-AN-CHILD').length, 1);
  assert.equal(
    db.milkEntries.filter((m) => m.clientSubmissionId === 'mysql:MYSQL-MLK-1').length,
    1
  );

  // Updating an animal name cascades cleanly to its active certificate
  applyOfficeSyncBatch(
    db,
    {
      source: 'office-mysql-test',
      animals: [
        {
          ...batch.animals[0],
          name: 'Sync Calf Renamed',
        },
      ],
    },
    baseUrl
  );
  const calfCert = db.certificates.find((c) => c.animalId === calf.id && c.status === 'active');
  assert.ok(calfCert);
  assert.equal(calfCert.snapshotAnimalName, 'Sync Calf Renamed');

  // Status never exposes any secret key
  const status = getOfficeSyncStatus(db, baseUrl);
  assert.equal(status.syncedCounts.farmers, initFarmers + 1);
  assert.equal(status.syncedCounts.farms, initFarms + 1);
  assert.equal(status.syncedCounts.animals, initAnimals + 3);
  assert.equal(status.syncedCounts.milkEntries, 1);
  assert.equal(status.endpointUrl, 'https://klba.example.org/api/sync/mysql');
  assert.equal('apiKey' in (status as unknown as Record<string, unknown>), false);
});

test('applyOfficeSyncBatch isolates invalid rows without failing valid rows', () => {
  const db = createSeedDatabase();
  const res = applyOfficeSyncBatch(
    db,
    {
      source: 'partial-test',
      farmers: [
        { legacyId: 'BAD-1', email: 'not-an-email' }, // missing fullName
        { legacyId: 'GOOD-1', fullName: 'Good Sync Farmer', email: 'good@sync.example.org', county: 'Meru' },
      ],
    },
    'https://klba.example.org'
  );
  assert.equal(res.run.summary.farmers.failed, 1);
  assert.equal(res.run.summary.farmers.created, 1);
  assert.equal(res.errors.length, 1);
});

test('Generated MySQL sync script and env template use parameterized queries and contain no hardcoded secrets', () => {
  const script = buildMysqlSyncScript();
  const env = buildMysqlEnvTemplate('https://klba.example.org');
  assert.ok(script.includes('WHERE updated_at >= ?'));
  assert.ok(script.includes('process.env.OFFICE_SYNC_API_KEY'));
  assert.ok(script.includes('process.env.MYSQL_PASSWORD'));
  assert.ok(script.includes("parsed.protocol !== 'https:'"));
  assert.ok(env.includes('OFFICE_SYNC_API_KEY=\n'));
  assert.ok(env.includes('MYSQL_PASSWORD=\n'));
});
