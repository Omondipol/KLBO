import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  buildPublicVerifyUrl,
  editCertificateWithVersioning,
  ensureCertificatesConfig,
  formatFarmerAddressLines,
  formatLetterDate,
  isFarmerCertificateReleased,
  issueLactationCertificate,
  logCertificateAccess,
  resolvePublicCertificateVerification,
  transferAnimals,
} from './certificates';
import {
  generateAnimalDetailsSheetPdfBuffer,
  generateLactationCertPdfBuffer,
  generateRegistrationCertPdfBuffer,
  generateTransferLetterPdfBuffer,
} from './certificatesPdf';
import { getAllCertificateThemes, getBreedSocietyTheme } from '../src/domain/breedSocieties';

test('Test 1: Farmer cannot access registration certificate until paid; staff always can', () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const staff = db.users.find((u) => u.role === 'staff')!;
  const animal = db.animals.find((a) => a.status === 'verified')!;
  const farm = db.farms.find((f) => f.id === animal.farmId)!;

  // Unpaid animal (certificateReleased = false)
  animal.certificateReleased = false;
  const cert = {
    id: 'cert-lock-test',
    certNumber: 'REG-2026-99001',
    type: 'registration' as const,
    animalId: animal.id,
    farmId: farm.id,
    version: 1,
    status: 'active' as const,
    issuedAt: new Date().toISOString(),
    issuedBy: staff.id,
    snapshotClass: animal.animalClass,
    snapshotKNumber: animal.kNumber || 'K26000001',
    snapshotRegNumber: animal.regNumber || '100.LXXXV',
    snapshotBreedName: 'Friesian',
    snapshotAnimalName: animal.name,
    snapshotEarTag: animal.earTag,
    snapshotFarmName: farm.name,
    snapshotOwnerName: 'Test Owner',
    snapshotSex: animal.sex,
    snapshotBirthDate: animal.birthDate,
    snapshotDamKNumber: null,
    snapshotSireKNumber: null,
    qrPayload: buildPublicVerifyUrl('https://klba.or.ke', 'REG-2026-99001', 1),
  };
  db.certificates.unshift(cert);

  // Farmer is blocked while unpaid
  assert.equal(isFarmerCertificateReleased(db, cert), false);

  // Mark paid / released -> farmer now unlocked
  animal.certificateReleased = true;
  assert.equal(isFarmerCertificateReleased(db, cert), true);

  // Reversal relocks farmer again
  animal.certificateReleased = false;
  assert.equal(isFarmerCertificateReleased(db, cert), false);
});

test('Test 2: Editing a downloaded certificate creates version 2 and marks old QR as superseded', async () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const staff = db.users.find((u) => u.role === 'staff')!;
  const animal = db.animals.find((a) => a.status === 'verified')!;
  const farm = db.farms.find((f) => f.id === animal.farmId)!;

  const certNumber = 'REG-2026-99002';
  const v1Cert = {
    id: 'cert-v1-test',
    certNumber,
    type: 'registration' as const,
    animalId: animal.id,
    farmId: farm.id,
    version: 1,
    status: 'active' as const,
    issuedAt: new Date().toISOString(),
    issuedBy: staff.id,
    snapshotClass: animal.animalClass,
    snapshotKNumber: animal.kNumber || 'K26000002',
    snapshotRegNumber: animal.regNumber || '101.LXXXV',
    snapshotBreedName: 'Friesian',
    snapshotAnimalName: 'Original Name',
    snapshotEarTag: animal.earTag,
    snapshotFarmName: farm.name,
    snapshotOwnerName: 'Owner One',
    snapshotSex: animal.sex,
    snapshotBirthDate: animal.birthDate,
    snapshotDamKNumber: null,
    snapshotSireKNumber: null,
    qrPayload: buildPublicVerifyUrl('https://klba.or.ke', certNumber, 1),
  };
  db.certificates.unshift(v1Cert);

  // Editing BEFORE download updates in place (stays v1)
  const beforeDl = editCertificateWithVersioning(
    db,
    v1Cert.id,
    { snapshotAnimalName: 'Pre-Download Edit' },
    staff,
    'https://klba.or.ke'
  );
  assert.equal(beforeDl.versioned, false);
  assert.equal(beforeDl.certificate.version, 1);

  // Now simulate downloading the certificate
  logCertificateAccess(db, v1Cert, 'download', staff, 'Downloaded official PDF');

  // Editing AFTER download creates version 2 and marks v1 superseded
  const afterDl = editCertificateWithVersioning(
    db,
    v1Cert.id,
    { snapshotAnimalName: 'Corrected Post-Download Name', note: 'Typo fix' },
    staff,
    'https://klba.or.ke'
  );
  assert.equal(afterDl.versioned, true);
  assert.equal(afterDl.certificate.version, 2);
  assert.equal(afterDl.certificate.status, 'active');
  assert.equal(afterDl.supersededCertificate?.status, 'superseded');
  assert.equal(afterDl.supersededCertificate?.supersededByVersion, 2);

  // Old QR (?v=1) reports superseded
  const oldQrCheck = resolvePublicCertificateVerification(db, certNumber, 1);
  assert.ok(oldQrCheck);
  assert.equal(oldQrCheck.valid, false);
  assert.equal(oldQrCheck.status, 'superseded');
  assert.equal(oldQrCheck.version, 1);
  assert.equal(oldQrCheck.latestVersion, 2);

  // New QR (?v=2) and bare cert lookup report valid active v2
  const newQrCheck = resolvePublicCertificateVerification(db, certNumber, 2);
  assert.ok(newQrCheck);
  assert.equal(newQrCheck.valid, true);
  assert.equal(newQrCheck.status, 'active');
  assert.equal(newQrCheck.version, 2);

  const latestCheck = resolvePublicCertificateVerification(db, certNumber, null);
  assert.ok(latestCheck);
  assert.equal(latestCheck.valid, true);
  assert.equal(latestCheck.version, 2);

  // Registration PDF renders cleanly with embedded QR code
  const pdfBuf = await generateRegistrationCertPdfBuffer({
    certNumber,
    version: 2,
    status: 'active',
    herdNumber: farm.herdNumber || 'HRD-001',
    kNumber: afterDl.certificate.snapshotKNumber,
    regName: afterDl.certificate.snapshotAnimalName,
    earTag: afterDl.certificate.snapshotEarTag,
    sex: animal.sex,
    breed: 'Friesian',
    regNumber: afterDl.certificate.snapshotRegNumber,
    grade: animal.animalClass,
    birthDate: animal.birthDate,
    sireName: 'Bull A',
    sireKNumber: 'K22000111',
    damName: 'Cow B',
    damKNumber: 'K22000222',
    breederName: 'Original Breeder',
    breederAddress: 'P.O. Box 100, Nakuru, KENYA',
    currentOwnerName: 'Owner One',
    currentOwnerAddress: 'P.O. Box 100, Nakuru, KENYA',
    issuedAt: afterDl.certificate.issuedAt,
    qrPayload: afterDl.certificate.qrPayload,
  });
  assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
  assert.ok(pdfBuf.length > 2000);
});

test('Test 3: Transfer letter lists several animals in one table and preserves original breeder', async () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const staff = db.users.find((u) => u.role === 'staff')!;
  const verifiedAnimals = db.animals.filter((a) => a.status === 'verified').slice(0, 3);
  assert.ok(verifiedAnimals.length >= 2, 'Seed must contain at least 2 verified animals');

  const originalBreeders = verifiedAnimals.map((a) => ({
    id: a.id,
    breederName: a.breederName,
    breederAddress: a.breederAddress,
  }));

  const { transfer, invoice } = transferAnimals(
    db,
    {
      animalIds: verifiedAnimals.map((a) => a.id),
      transferDate: '2026-12-08',
      newOwnerName: 'Rift Valley Dairy Cooperative',
      newOwnerAddress: 'P.O. Box 550, Eldoret - 30100, KENYA',
    },
    staff
  );

  assert.match(transfer.letterNumber, /^TRF-2026-\d{5}$/);
  assert.equal(transfer.animals.length, verifiedAnimals.length);
  assert.equal(transfer.newOwnerName, 'Rift Valley Dairy Cooperative');
  if (invoice) {
    assert.equal(invoice.purpose, 'transfer');
    assert.equal(invoice.lines.length, verifiedAnimals.length);
  }

  // Verify original breeder / 1st owner is strictly preserved while current owner changed
  for (const orig of originalBreeders) {
    const updated = db.animals.find((a) => a.id === orig.id)!;
    assert.equal(updated.breederName, orig.breederName);
    assert.equal(updated.breederAddress, orig.breederAddress);
    assert.equal(updated.currentOwnerName, 'Rift Valley Dairy Cooperative');
  }

  // Verify Transfer Certificate Letter PDF renders validly
  const pdfBuf = await generateTransferLetterPdfBuffer({
    letterNumber: transfer.letterNumber,
    transferDateFormatted: formatLetterDate(transfer.transferDate),
    newOwnerName: transfer.newOwnerName,
    newOwnerAddressLines: formatFarmerAddressLines(transfer.newOwnerAddress),
    breederName: transfer.breederName,
    breederAddress: transfer.breederAddress,
    animals: transfer.animals,
  });
  assert.equal(formatLetterDate('2026-12-08'), '08-December-2026');
  assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
  assert.ok(pdfBuf.length > 1500);
});

test('Lactation certificate uses LAC-YYYY-00001 series and generates valid PDF + details sheet', async () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const staff = db.users.find((u) => u.role === 'staff')!;
  const activeLact = db.lactations.find((l) => l.status === 'active');
  if (activeLact) {
    const animal = db.animals.find((a) => a.id === activeLact.animalId)!;
    const verifiedCount = db.milkEntries.filter(
      (m) => m.animalId === animal.id && m.lactationId === activeLact.id && m.verified
    ).length;
    if (verifiedCount >= (db.settings.minLactationVerifiedRecords ?? 5)) {
      const lacCert = issueLactationCertificate(db, animal.id, staff, 'https://klba.or.ke');
      assert.match(lacCert.certNumber, /^LAC-\d{4}-\d{5}$/);
      assert.equal(lacCert.type, 'lactation');

      const lacPdf = await generateLactationCertPdfBuffer({
        certNumber: lacCert.certNumber,
        version: lacCert.version,
        status: lacCert.status,
        herdNumber: 'HRD-001',
        kNumber: lacCert.snapshotKNumber,
        regName: lacCert.snapshotAnimalName,
        earTag: lacCert.snapshotEarTag,
        breed: lacCert.snapshotBreedName,
        regNumber: lacCert.snapshotRegNumber,
        grade: lacCert.snapshotClass,
        ownerName: lacCert.snapshotOwnerName,
        lactationNumber: lacCert.lactationNumber ?? 1,
        calvingDate: lacCert.calvingDate ?? '2026-01-15',
        daysInMilk: lacCert.daysInMilk ?? 120,
        totalYield: lacCert.totalYield ?? 100,
        avgDailyYield: lacCert.avgDailyYield ?? 20,
        avgFatPercent: lacCert.avgFatPercent ?? 3.8,
        avgProteinPercent: lacCert.avgProteinPercent ?? 3.2,
        verifiedRecordsCount: lacCert.verifiedRecordsCount ?? 5,
        issuedAt: lacCert.issuedAt,
        qrPayload: lacCert.qrPayload,
      });
      assert.ok(lacPdf.subarray(0, 5).toString('ascii') === '%PDF-');
    }
  }

  const sheetBuf = await generateAnimalDetailsSheetPdfBuffer({
    herdNumber: 'HRD-KLBA-00413',
    farmName: 'Highland Dairy Farm',
    county: 'Nakuru',
    tempRef: 'APP-2026-00010',
    kNumber: 'K26003777',
    regNumber: '3483.LXXXV',
    name: 'Kiboko Star',
    earTag: 'KE-00123',
    breed: 'Friesian',
    sex: 'Female',
    birthDate: '2024-03-14',
    grade: 'Pedigree',
    status: 'verified',
    verificationRoute: 'office',
    verifiedBy: 'Officer Jane',
    verifiedAt: '10/12/2026',
    damDisplay: 'Queen (K22000100)',
    sireDisplay: 'King (K21000055)',
    breederName: 'Farmer John',
    breederAddress: 'P.O. Box 12, Nakuru, KENYA',
    currentOwnerName: 'Farmer John',
    currentOwnerAddress: 'P.O. Box 12, Nakuru, KENYA',
    birthWeightKg: '38 kg',
    colourMarkings: 'Black and white',
    notes: 'Healthy calf',
    certificateNumber: 'REG-2026-00001',
    certificateStatus: 'active (v1)',
  });
  assert.ok(sheetBuf.subarray(0, 5).toString('ascii') === '%PDF-');
});

test('Kenyan breeding society themes resolve aliases and render bespoke landscape PDFs', async () => {
  assert.equal(getBreedSocietyTheme('Holstein Friesian').breedCode, 'HF');
  assert.equal(getBreedSocietyTheme('Boran').breedCode, 'BN');
  assert.equal(getBreedSocietyTheme('Sahiwal').breedCode, 'SW');
  assert.equal(getBreedSocietyTheme('Aberdeen-Angus').breedCode, 'AA');
  assert.equal(getBreedSocietyTheme('Limousin').breedCode, 'LM');
  assert.equal(getBreedSocietyTheme('Dairy Goats').breedCode, 'GT');
  assert.equal(getBreedSocietyTheme('Dorper Sheep').breedCode, 'SH');
  assert.equal(getBreedSocietyTheme('Friesian', 'lactation').breedCode, 'DRSK');
  assert.ok(getAllCertificateThemes().length >= 27);

  for (const breed of ['Holstein Friesian', 'Boran', 'Sahiwal', 'Simmental', 'Goats']) {
    const buf = await generateRegistrationCertPdfBuffer({
      certNumber: `REG-2026-${breed.slice(0, 2).toUpperCase()}01`,
      version: 1,
      status: 'active',
      herdNumber: 'HRD-NK-0148',
      kNumber: 'K-2026-00999',
      regName: `${breed} Pride`,
      earTag: 'KE-0099',
      sex: 'female',
      breed,
      regNumber: 'PED/2026/0099',
      grade: 'Pedigree',
      birthDate: '2024-02-14',
      sireName: 'Champion Sire',
      sireKNumber: 'K-2021-00011',
      damName: 'Royal Dam',
      damKNumber: 'K-2022-00022',
      breederName: 'Highland Ranch',
      breederAddress: 'Nakuru, Kenya',
      currentOwnerName: 'Highland Ranch',
      currentOwnerAddress: 'Nakuru, Kenya',
      issuedAt: '2026-12-28T08:00:00.000Z',
      qrPayload: 'https://klba.or.ke/#/verify-cert/REG-2026-00001?v=1',
    });
    assert.ok(buf.subarray(0, 5).toString('ascii') === '%PDF-');
    assert.ok(buf.length > 2500);
  }
});
