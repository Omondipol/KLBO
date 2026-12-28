import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  DEFAULT_PAGE_SIZE,
  buildFarmAnimalsCsv,
  buildPedigreeAndPerformance,
  computeAnalytics,
  computeBreedTotals,
  formatWaitDuration,
  queryAlertCentre,
  queryAnimalsServerSide,
  queryFarmsServerSide,
} from './staffTools';
import { generateFarmDetailsSheetPdfBuffer } from './certificatesPdf';

test('Alert centre returns farms, farmers, businesses, and animals with wait time, filters, and read state', () => {
  const db = createSeedDatabase();
  const user = { id: 'u-staff-test' };

  // Add a business farmer and mark one alert read
  db.farmers.push({
    id: 'fm-biz-1',
    userId: 'u-biz-1',
    fullName: 'Highland Dairy Ltd',
    type: 'business',
    nationalIdOrReg: 'PVT-9988',
    email: 'info@highland.test',
    phone: '+254700111222',
    county: 'Nakuru',
    verified: false,
    registrationFeePaid: false,
  });

  const allRes = queryAlertCentre(db, user);
  assert.ok(allRes.countsByType.farm > 0);
  assert.ok(allRes.countsByType.farmer > 0);
  assert.ok(allRes.countsByType.business >= 1);
  assert.ok(allRes.countsByType.animal > 0);
  assert.equal(allRes.pageSize, DEFAULT_PAGE_SIZE);

  const bizOnly = queryAlertCentre(db, user, { type: 'business' });
  const addedBiz = bizOnly.items.find((i) => i.id === 'business:fm-biz-1');
  assert.ok(addedBiz);
  assert.equal(addedBiz.title, 'Highland Dairy Ltd');
  assert.equal(addedBiz.read, false);

  // Persist read state via db.notifications
  db.notifications.push({
    id: 'acr-1',
    recipientRole: 'staff',
    title: 'Alert centre read marker',
    message: '',
    entityType: 'alert_centre_read',
    entityId: 'business:fm-biz-1',
    createdAt: new Date().toISOString(),
    readBy: [user.id],
  });
  const bizAfterRead = queryAlertCentre(db, user, { type: 'business' });
  const addedBizAfter = bizAfterRead.items.find((i) => i.id === 'business:fm-biz-1');
  assert.ok(addedBizAfter);
  assert.equal(addedBizAfter.read, true);

  // Wait duration formatter sanity
  const now = Date.parse('2026-06-10T12:00:00Z');
  assert.equal(formatWaitDuration('2026-06-10T11:30:00Z', now).waitLabel, '30m');
  assert.equal(formatWaitDuration('2026-06-10T06:00:00Z', now).waitLabel, '6h 0m');
  assert.equal(formatWaitDuration('2026-06-05T12:00:00Z', now).waitLabel, '5d 0h');
});

test('Server-side farm & animal search paginate at 50 rows and apply multi-filters', () => {
  const db = createSeedDatabase();
  const baseFarm = db.farms[0];
  const baseAnimal = db.animals[0];

  // Seed 65 animals to verify 50-row pagination
  for (let i = 0; i < 65; i++) {
    db.animals.push({
      ...baseAnimal,
      id: `an-bulk-${i}`,
      name: `BulkCow-${i}`,
      earTag: `BLK-${String(i).padStart(3, '0')}`,
      kNumber: `K2690${String(i).padStart(4, '0')}`,
      regNumber: `HB-${i}`,
      createdAt: new Date(Date.now() - i * 60_000).toISOString(),
    });
  }

  const page1 = queryAnimalsServerSide(db, { page: 1 });
  assert.equal(page1.pageSize, 50);
  assert.equal(page1.items.length, 50);
  assert.ok(page1.total >= 65);
  assert.ok(page1.totalPages >= 2);

  const page2 = queryAnimalsServerSide(db, { page: 2 });
  assert.ok(page2.items.length >= 15);

  const byTag = queryAnimalsServerSide(db, { earTag: 'BLK-042' });
  assert.equal(byTag.items.length, 1);
  assert.equal(byTag.items[0].name, 'BulkCow-42');

  const byK = queryAnimalsServerSide(db, { kNumber: 'K26900011' });
  assert.equal(byK.items.length, 1);
  assert.equal(byK.items[0].name, 'BulkCow-11');

  const byHb = queryAnimalsServerSide(db, { regNumber: 'HB-7' });
  assert.ok(byHb.items.some((a) => a.name === 'BulkCow-7'));

  const farmsRes = queryFarmsServerSide(db, { q: baseFarm.county });
  assert.ok(farmsRes.items.length >= 1);
  assert.equal(farmsRes.pageSize, 50);
});

test('Farm animals CSV export includes UTF-8 BOM and escapes spreadsheet formulas', () => {
  const db = createSeedDatabase();
  const farm = db.farms[0];
  db.animals.push({
    ...db.animals[0],
    id: 'an-formula',
    farmId: farm.id,
    name: '=HYPERLINK("http://evil.test")',
    earTag: '+1234',
  });

  const { fileName, csv } = buildFarmAnimalsCsv(db, farm.id);
  assert.ok(fileName.endsWith('.csv'));
  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Excel');
  assert.ok(csv.includes("'=HYPERLINK"), 'Formula prefix should be escaped with leading quote');
  assert.ok(csv.includes("'+1234"), 'Plus prefix should be escaped with leading quote');
});

test('Breed totals filter properly by dairy and beef purpose', () => {
  const db = createSeedDatabase();
  db.breeds.push(
    {
      id: 'br-test-dairy',
      code: 'TDA',
      name: 'Test Dairy Breed',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'dairy_cattle',
      description: 'Test dairy cattle breed',
    },
    {
      id: 'br-test-beef',
      code: 'TBF',
      name: 'Test Beef Breed',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'beef_cattle',
      description: 'Test beef cattle breed',
    }
  );
  db.animals.push(
    { ...db.animals[0], id: 'an-td', breedId: 'br-test-dairy', status: 'verified' },
    { ...db.animals[0], id: 'an-tb', breedId: 'br-test-beef', status: 'pending_verification' }
  );

  const dairy = computeBreedTotals(db, 'dairy');
  assert.ok(dairy.rows.some((r) => r.breedId === 'br-test-dairy' && r.total === 1));
  assert.ok(!dairy.rows.some((r) => r.breedId === 'br-test-beef'));

  const beef = computeBreedTotals(db, 'beef');
  assert.ok(beef.rows.some((r) => r.breedId === 'br-test-beef' && r.total === 1));
  assert.ok(!beef.rows.some((r) => r.breedId === 'br-test-dairy'));
});

test('Analytics computes KPI cards and compares current period vs same period last year', () => {
  const db = createSeedDatabase();
  db.farms.push(
    { ...db.farms[0], id: 'f-cur', createdAt: '2026-03-15T10:00:00Z' },
    { ...db.farms[0], id: 'f-prev', createdAt: '2025-03-15T10:00:00Z' }
  );
  db.animals.push(
    {
      ...db.animals[0],
      id: 'a-cur',
      createdAt: '2026-03-10T00:00:00Z',
      verifiedAt: '2026-03-14T00:00:00Z',
      status: 'verified',
    },
    {
      ...db.animals[0],
      id: 'a-prev',
      createdAt: '2025-03-10T00:00:00Z',
      status: 'pending_verification',
    }
  );

  const analytics = computeAnalytics(db, {
    granularity: 'month',
    dateFrom: '2026-03-01',
    dateTo: '2026-03-31',
  });
  assert.equal(analytics.comparison.currentPeriodFarms, 1);
  assert.equal(analytics.comparison.prevYearFarms, 1);
  assert.equal(analytics.comparison.currentPeriodAnimals, 1);
  assert.equal(analytics.comparison.prevYearAnimals, 1);
  assert.equal(analytics.cards.totalFarms, db.farms.length);
  assert.equal(analytics.cards.totalAnimals, db.animals.length);
  assert.ok(analytics.cards.avgDaysToVerify >= 0);
  const marchPoint = analytics.series.find((s) => s.period === '2026-03');
  assert.ok(marchPoint);
  assert.equal(marchPoint.newFarms, 1);
  assert.equal(marchPoint.prevYearFarms, 1);
});

test('Pedigree builds 4 generations without cycles and lists offspring', () => {
  const db = createSeedDatabase();
  const base = db.animals[0];
  db.animals.push(
    { ...base, id: 'g3-sss', name: 'GG-Sire', sex: 'male', sireId: null, damId: null },
    { ...base, id: 'g2-ss', name: 'Grand-Sire', sex: 'male', sireId: 'g3-sss', damId: null },
    { ...base, id: 'g1-s', name: 'Sire-One', sex: 'male', sireId: 'g2-ss', damId: null },
    { ...base, id: 'g0-subj', name: 'Subject-Cow', sex: 'female', sireId: 'g1-s', damId: null },
    { ...base, id: 'child-1', name: 'Calf-One', sex: 'female', sireId: null, damId: 'g0-subj' }
  );

  const res = buildPedigreeAndPerformance(db, 'g0-subj');
  assert.ok(res?.pedigree);
  assert.equal(res.pedigree.generation, 0);
  assert.equal(res.pedigree.sire?.name, 'Sire-One');
  assert.equal(res.pedigree.sire?.sire?.name, 'Grand-Sire');
  assert.equal(res.pedigree.sire?.sire?.sire?.name, 'GG-Sire');
  assert.equal(res.pedigree.sire?.sire?.sire?.generation, 3);
  assert.equal(res.offspring.length, 1);
  assert.equal(res.offspring[0].name, 'Calf-One');
});

test('Farm details sheet PDF generator returns valid PDF buffer', async () => {
  const buf = await generateFarmDetailsSheetPdfBuffer({
    herdNumber: 'H-2026-001',
    farmName: 'Rift Valley Demo Farm',
    status: 'verified',
    county: 'Nakuru',
    subCounty: 'Naivasha',
    ward: 'Biashara',
    physicalLocation: 'Off Moi South Lake Rd',
    sizeAcres: '45',
    speciesKept: 'cattle',
    productionType: 'dairy',
    ownerName: 'Jane Wanjiku',
    ownerIdOrReg: '12345678',
    ownerPhone: '+254712345678',
    ownerEmail: 'jane@example.test',
    ownerAddress: 'P.O. Box 100, Naivasha',
    verifiedBy: 'Officer John',
    verifiedAt: '2026-03-01',
    totalAnimals: 1,
    verifiedAnimals: 1,
    animalsSummary: [
      {
        kNumber: 'K26000001',
        name: 'Bella',
        breed: 'Friesian',
        sex: 'female',
        grade: 'Pedigree',
        status: 'verified',
      },
    ],
  });
  assert.ok(buf.length > 500);
  assert.equal(buf.subarray(0, 5).toString('utf8'), '%PDF-');
});
