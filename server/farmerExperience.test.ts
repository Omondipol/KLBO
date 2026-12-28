import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFarmerHomeSummary,
  canFarmerEditAnimalField,
  generateLearnPagePdfBuffer,
  getRichLearnPages,
} from './farmerExperience';
import { canAddAnimalToFarm } from './onboarding';
import { canAccessFarmRecord, canWriteAccounts } from './authSecurity';
import { checkAnimalMilkEligibility } from './milkRecording';
import { isFarmerCertificateReleased } from './certificates';
import { createSeedDatabase } from './seed';
import type { Animal, Certificate } from '../src/domain/types';

test('getRichLearnPages puts Boran, Friesian, and Jersey first with images, verification steps, and checklists', () => {
  const db = createSeedDatabase();
  const pages = getRichLearnPages(db);
  assert.ok(pages.length >= 3);

  const firstThree = pages.slice(0, 3).map((p) => p.breedName.toLowerCase());
  assert.ok(firstThree.some((n) => n.includes('boran')));
  assert.ok(firstThree.some((n) => n.includes('friesian')));
  assert.ok(firstThree.some((n) => n.includes('jersey')));

  for (const p of pages.slice(0, 3)) {
    assert.ok(p.imageUrl && p.imageUrl.startsWith('/assets/learn/'));
    assert.ok(p.verificationSteps && p.verificationSteps.length > 40);
    assert.ok(p.inspectorChecklist && p.inspectorChecklist.length > 40);
    assert.ok(p.sections && p.sections.length >= 3);
  }
});

test('generateLearnPagePdfBuffer emits a valid PDF document with letterhead', async () => {
  const db = createSeedDatabase();
  const boran = getRichLearnPages(db).find((p) => p.breedName.toLowerCase().includes('boran'));
  assert.ok(boran);
  const buf = await generateLearnPagePdfBuffer(boran!);
  assert.ok(buf.length > 1500);
  assert.equal(buf.subarray(0, 5).toString('utf8'), '%PDF-');
});

test('buildFarmerHomeSummary scopes strictly to owned farms and computes dairy/beef/waiting cards', () => {
  const db = createSeedDatabase();
  const farmerUser = db.users.find((u) => u.role === 'farmer');
  assert.ok(farmerUser);

  const summary = buildFarmerHomeSummary(db, farmerUser!.id);
  const farmerRecordIds = new Set(
    db.farmers.filter((fm) => fm.userId === farmerUser!.id).map((fm) => fm.id)
  );
  const ownedFarmIds = new Set(
    db.farms.filter((f) => farmerRecordIds.has(f.farmerId)).map((f) => f.id)
  );

  for (const f of summary.farms) {
    assert.ok(ownedFarmIds.has(f.id));
  }
  assert.equal(
    summary.cards.totalAnimals,
    db.animals.filter((a) => ownedFarmIds.has(a.farmId)).length
  );
  assert.equal(typeof summary.hasDairyAnimals, 'boolean');

  // Empty farm owner should have hasDairyAnimals === false and 0 animals
  const emptySummary = buildFarmerHomeSummary(db, 'non-existent-farmer-user');
  assert.equal(emptySummary.hasDairyAnimals, false);
  assert.equal(emptySummary.cards.totalAnimals, 0);
  assert.equal(emptySummary.primaryFarm, null);
});

test('canFarmerEditAnimalField blocks editing grade, status, K number, and locked verified fields', () => {
  const verifiedAnimal: Animal = {
    id: 'a-test',
    tempRef: 'APP-2026-0001',
    kNumber: 'K26000001',
    regNumber: '100.LXXXV',
    farmId: 'f-1',
    name: 'Nyota',
    earTag: 'KE-001',
    breedId: 'b-friesian',
    sex: 'female',
    birthDate: '2024-01-01',
    damId: null,
    sireId: null,
    animalClass: 'Purebred',
    ruleVersionUsed: 1,
    status: 'verified',
    verificationRoute: 'office',
    firstPaymentAmount: 500,
    createdAt: new Date().toISOString(),
  };

  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { animalClass: 'Pedigree' }).ok, false);
  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { breedId: 'b-boran' }).ok, false);
  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { earTag: 'KE-999' }).ok, false);
  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { status: 'draft' }).ok, false);
  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { kNumber: 'K26999999' }).ok, false);
  assert.equal(canFarmerEditAnimalField(verifiedAnimal, { notes: 'Updated pasture note' }).ok, true);

  // Even on a draft, farmers cannot directly overwrite animalClass or status
  const draftAnimal: Animal = { ...verifiedAnimal, status: 'draft', kNumber: null, regNumber: null };
  assert.equal(canFarmerEditAnimalField(draftAnimal, { animalClass: 'Pedigree' }).ok, false);
  assert.equal(canFarmerEditAnimalField(draftAnimal, { status: 'verified' }).ok, false);
  assert.equal(canFarmerEditAnimalField(draftAnimal, { name: 'Nyota II' }).ok, true);
});

test('server-side farmer restrictions cover cross-farm, accounts write, unverified farm add, certificate lock, and milk eligibility', () => {
  // Cannot see another farm
  assert.equal(canAccessFarmRecord('farmer', ['farm-a'], 'farm-b'), false);
  assert.equal(canAccessFarmRecord('farmer', ['farm-a'], 'farm-a'), true);

  // Cannot edit any invoice/receipt/price table
  assert.equal(canWriteAccounts('farmer'), false);

  // Cannot add animals before farm is verified
  assert.equal(canAddAnimalToFarm('draft', false), false);
  assert.equal(canAddAnimalToFarm('paid', false), false);
  assert.equal(canAddAnimalToFarm('verified', true), true);

  // Cannot download certificate before payment
  const db = createSeedDatabase();
  const unpaidAnimal: Animal = {
    id: 'a-unpaid',
    tempRef: 'APP-2',
    kNumber: 'K26000002',
    regNumber: '101.LXXXV',
    farmId: 'farm-a',
    name: 'Malaika',
    earTag: 'KE-002',
    breedId: 'b-jersey',
    sex: 'female',
    birthDate: '2024-02-01',
    damId: null,
    sireId: null,
    animalClass: 'Foundation',
    ruleVersionUsed: 1,
    status: 'verified',
    verificationRoute: 'office',
    firstPaymentAmount: 0,
    certificateReleased: false,
    createdAt: new Date().toISOString(),
  };
  db.animals.push(unpaidAnimal);
  const cert: Certificate = {
    id: 'cert-unpaid',
    certNumber: 'REG-2026-00001',
    type: 'registration',
    animalId: unpaidAnimal.id,
    farmId: unpaidAnimal.farmId,
    version: 1,
    status: 'active',
    issuedAt: new Date().toISOString(),
    issuedBy: 'u-staff',
    snapshotClass: 'Foundation',
    snapshotKNumber: 'K26000002',
    snapshotRegNumber: '101.LXXXV',
    snapshotBreedName: 'Jersey',
    snapshotAnimalName: 'Malaika',
    snapshotEarTag: 'KE-002',
    snapshotFarmName: 'Farm A',
    snapshotOwnerName: 'Farmer A',
    snapshotSex: 'female',
    snapshotBirthDate: '2024-02-01',
    snapshotDamKNumber: null,
    snapshotSireKNumber: null,
    qrPayload: 'https://klba.or.ke/verify/REG-2026-00001',
  };
  assert.equal(isFarmerCertificateReleased(db, cert), false);
  unpaidAnimal.certificateReleased = true;
  assert.equal(isFarmerCertificateReleased(db, cert), true);

  // Cannot add milk records for beef or unregistered animals
  const beefBreed = {
    id: 'b-test-beef',
    code: 'TBF',
    name: 'Test Boran Beef',
    species: 'cattle' as const,
    purpose: 'beef' as const,
    gradingGroup: 'beef',
    description: 'Test beef breed for milk eligibility verification.',
    active: true,
    updatedAt: new Date().toISOString(),
  };
  db.breeds.push(beefBreed);
  const beefCheck = checkAnimalMilkEligibility(
    db,
    {
      ...unpaidAnimal,
      breedId: beefBreed.id,
    },
    ['farm-a']
  );
  assert.equal(beefCheck.eligible, false);
});
