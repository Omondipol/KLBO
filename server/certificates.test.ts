import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  buildPublicVerifyUrl,
  editCertificateWithVersioning,
  ensureCertificatesConfig,
  ensureVerifiedAnimalsHaveCertificates,
  formatFarmerAddressLines,
  formatLetterDate,
  isFarmerCertificateReleased,
  isLegacyVerifyUrl,
  issueLactationCertificate,
  logCertificateAccess,
  payOwnershipTransferFee,
  rejectOwnershipTransfer,
  requestOwnershipTransfer,
  resolvePublicCertificateVerification,
  searchTransferRecipientFarms,
  transferAnimals,
  verifyOwnershipTransfer,
} from './certificates';
import {
  generateAnimalDetailsSheetPdfBuffer,
  generateLactationCertPdfBuffer,
  generateRegistrationCertPdfBuffer,
  generateTransferLetterPdfBuffer,
} from './certificatesPdf';
import { getAllCertificateThemes, getBreedSocietyTheme } from '../src/domain/breedSocieties';
import { computeLactationMetrics } from '../src/domain/lactationRules';
import type { MilkEntry } from '../src/domain/types';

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

test('Test 6: DRSK / ICAR Section 2 Test Interval Method rules (colostrum, 305d interp, weighting, schemes)', () => {
  const makeEntry = (
    id: string,
    date: string,
    am: number,
    pm: number,
    opts?: {
      source?: MilkEntry['source'];
      lab?: MilkEntry['labResult'];
    }
  ): MilkEntry => ({
    id,
    animalId: 'a1',
    farmId: 'f1',
    lactationId: 'l1',
    date,
    morningYield: am,
    eveningYield: pm,
    totalYield: am + pm,
    source: opts?.source ?? 'farmer_reported',
    verified: true,
    flagged: false,
    notes: '',
    createdBy: 'u1',
    createdAt: date,
    labResult: opts?.lab,
  });

  // Calving: 2026-01-01
  // Day 2 (2026-01-03): colostrum -> MUST be excluded!
  // Day 20 (2026-01-21): 30 kg, official lab 4.0% F, 3.2% P, 4.8% L, 120k SCC
  // Day 50 (2026-02-20): 34 kg, official lab 3.8% F, 3.1% P, 4.85% L, 100k SCC
  // Day 80 (2026-03-22): 32 kg, official lab 4.1% F, 3.3% P, 4.78% L, 140k SCC
  // Day 140 (2026-05-21): 28 kg (60-day gap > 45d -> irregularIntervalsCount === 1)
  // Day 315 (2026-11-12): 10.5 kg (spans day 305 -> exact linear interpolation)
  const entries: MilkEntry[] = [
    makeEntry('e0', '2026-01-03', 8, 7, { source: 'milk_recorder' }), // DIM 2 -> excluded
    makeEntry('e1', '2026-01-21', 16, 14, {
      source: 'milk_recorder',
      lab: { sampleNumber: 'DRSK-1', testDayType: 'official', fatPercent: 4.0, proteinPercent: 3.2, lactose: 4.8, cellCount: 120000, recordedBy: 'lab-1', recordedAt: '2026-01-22' },
    }),
    makeEntry('e2', '2026-02-20', 18, 16, {
      source: 'milk_recorder',
      lab: { sampleNumber: 'DRSK-2', testDayType: 'official', fatPercent: 3.8, proteinPercent: 3.1, lactose: 4.85, cellCount: 100000, recordedBy: 'lab-1', recordedAt: '2026-02-21' },
    }),
    makeEntry('e3', '2026-03-22', 17, 15, {
      source: 'milk_recorder',
      lab: { sampleNumber: 'DRSK-3', testDayType: 'official', fatPercent: 4.1, proteinPercent: 3.3, lactose: 4.78, cellCount: 140000, recordedBy: 'lab-1', recordedAt: '2026-03-23' },
    }),
    makeEntry('e4', '2026-05-21', 15, 13, { source: 'milk_recorder' }),
    makeEntry('e5', '2026-11-12', 5.5, 5.0, { source: 'milk_recorder' }),
  ];

  const resA4 = computeLactationMetrics({
    calvingDate: '2026-01-01',
    endDate: '2026-11-12',
    status: 'ended',
    entries,
  });

  // Hand-verify exact TIM math:
  // startDim = 3 (colostrum days 1–3 excluded)
  // I_0 = 20 - 3 = 17  => 17 * 30 = 510
  // I_1 = 50 - 20 = 30 => 30 * (30 + 34)/2 = 960
  // I_2 = 80 - 50 = 30 => 30 * (34 + 32)/2 = 990
  // I_3 = 140 - 80 = 60 => 60 * (32 + 28)/2 = 1800
  // I_4 = 315 - 140 = 175 => 175 * (28 + 10.5)/2 = 3368.75
  // actualTotalYieldKg = 510 + 960 + 990 + 1800 + 3368.75 = 7628.75
  assert.equal(resA4.colostrumExcludedCount, 1);
  assert.equal(resA4.actualDim, 315);
  assert.equal(resA4.effectiveDimFor305, 305);
  assert.equal(resA4.isStandard305Complete, true);
  assert.equal(resA4.actualTotalYieldKg, 7628.75);

  // Interpolation at DIM 305:
  // span = 175, frac = (305 - 140) / 175 = 165 / 175
  // yieldAt305 = 28 + (165/175) * (10.5 - 28) = 28 - 16.5 = 11.5
  // segment(140..305) = 165 * (28 + 11.5)/2 = 3258.75
  // std305YieldKg = 510 + 960 + 990 + 1800 + 3258.75 = 7518.75
  assert.equal(resA4.std305YieldKg, 7518.75);
  assert.ok(resA4.std305YieldKg < resA4.actualTotalYieldKg);

  // Yield-weighted fat % = (4.0*30 + 3.8*34 + 4.1*32) / (30 + 34 + 32) = 380.4 / 96 = 3.9625 -> 3.96
  assert.equal(resA4.weightedFatPct, 3.96);
  // Total fat kg = round(7518.75 * 0.0396, 1) = 297.7
  assert.equal(resA4.totalFatKg, 297.7);

  // Yield-weighted protein % = (3.2*30 + 3.1*34 + 3.3*32) / 96 = 307 / 96 = 3.1979 -> 3.20
  assert.equal(resA4.weightedProteinPct, 3.2);
  assert.equal(resA4.totalProteinKg, 240.6);

  // Scheme & advisory flags
  assert.equal(resA4.recordingScheme, 'A4');
  assert.equal(resA4.calculationMethod, 'ICAR TIM');
  assert.equal(resA4.irregularIntervalsCount, 2); // 60d (80->140) and 175d (140->315)
  assert.equal(resA4.lateFirstTest, false);
  assert.match(resA4.complianceNote, /ICAR Test Interval Method/i);
  assert.match(resA4.complianceNote, /colostrum/i);
  assert.match(resA4.complianceNote, /2 gap\(s\) >45d/i);
  assert.equal(resA4.dailyTests[0].intervalDays, 17);
  assert.equal(resA4.dailyTests[3].intervalDays, 60);

  // Scheme B4: owner-sampled with lab results, no milk_recorder
  const resB4 = computeLactationMetrics({
    calvingDate: '2026-01-01',
    endDate: '2026-03-01',
    status: 'active',
    entries: [
      makeEntry('b1', '2026-01-25', 14, 12, {
        source: 'farmer_reported',
        lab: { sampleNumber: 'OWN-1', testDayType: 'owner_sampler', fatPercent: 4.2, proteinPercent: 3.3, lactose: 4.8, cellCount: 150000, recordedBy: 'lab-1', recordedAt: '2026-01-26' },
      }),
    ],
  });
  assert.equal(resB4.recordingScheme, 'B4');
  assert.equal(resB4.isStandard305Complete, false);

  // Scheme C: owner-recorded without lab samples or milk_recorder
  const resC = computeLactationMetrics({
    calvingDate: '2026-01-01',
    endDate: '2026-04-01',
    status: 'ended',
    entries: [
      makeEntry('c1', '2026-02-20', 10, 9, { source: 'farmer_reported' }),
    ],
  });
  assert.equal(resC.recordingScheme, 'C');
  assert.equal(resC.isShortLactation, true);
  assert.equal(resC.lateFirstTest, true);
});

test('Test 7: auto-generates certificates and working QR URLs for every verified animal', () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  // Simulate legacy dead QR URLs and a lagging regCertSeq counter
  db.numberCounters.regCertSeq = 10;
  db.certificates[0].qrPayload = `https://klba.or.ke/verify/${db.certificates[0].certNumber}`;
  assert.equal(isLegacyVerifyUrl(db.certificates[0].qrPayload), true);

  const liveBase = 'https://example-klba.run.app';
  const firstRun = ensureVerifiedAnimalsHaveCertificates(db, liveBase);
  assert.ok(firstRun.issuedCertificates.length >= 1, 'should issue missing certs for verified animals without one');
  assert.ok(firstRun.normalizedQrCount >= 1, 'should normalize legacy QR URLs');

  const verifiedAnimals = db.animals.filter((a) => a.status === 'verified');
  const certNumbers = new Set<string>();
  for (const animal of verifiedAnimals) {
    const activeCert = db.certificates.find(
      (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
    );
    assert.ok(activeCert, `verified animal ${animal.id} (${animal.name}) must have an active registration certificate`);
    assert.equal(certNumbers.has(activeCert.certNumber), false, `duplicate cert number ${activeCert.certNumber}`);
    certNumbers.add(activeCert.certNumber);
    assert.equal(
      activeCert.qrPayload,
      `${liveBase}/#/verify-cert/${encodeURIComponent(activeCert.certNumber)}?v=${activeCert.version}`
    );
    assert.equal(isLegacyVerifyUrl(activeCert.qrPayload), false);

    const verifyRes = resolvePublicCertificateVerification(db, activeCert.certNumber, activeCert.version);
    assert.ok(verifyRes, `public verification must resolve ${activeCert.certNumber}`);
    assert.equal(verifyRes.valid, true);
    assert.equal(verifyRes.isLatest, true);
    assert.equal(verifyRes.status, 'active');
  }

  // Idempotent: second run must issue nothing and change nothing
  const secondRun = ensureVerifiedAnimalsHaveCertificates(db, liveBase);
  assert.equal(secondRun.issuedCertificates.length, 0);
  assert.equal(secondRun.normalizedQrCount, 0);
  assert.equal(secondRun.changed, false);
});

test('Test 8: transfer recipient search requires typing, excludes own farms, and hides farm numbers', () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const farmer1 = db.farmers.find((f) => f.userId === 'u-farmer-1')!;
  const ownFarms = db.farms.filter((f) => f.farmerId === farmer1.id).map((f) => f.id);

  // Empty query returns zero farms
  assert.deepEqual(searchTransferRecipientFarms(db, '', [farmer1.id], ownFarms), []);
  assert.deepEqual(searchTransferRecipientFarms(db, '   ', [farmer1.id], ownFarms), []);

  // Typing own farm or own business name never returns own farm
  const selfMatches = searchTransferRecipientFarms(db, 'Rift Valley', [farmer1.id], ownFarms);
  assert.equal(selfMatches.length, 0);

  // Typing another farmer's name or farm name returns only name/ownerName without herdNumber/email/phone
  const otherByFarm = searchTransferRecipientFarms(db, 'Laikipia', [farmer1.id], ownFarms);
  assert.equal(otherByFarm.length, 1);
  assert.equal(otherByFarm[0].farmName, 'Laikipia Highlands Ranch');
  assert.equal(otherByFarm[0].ownerName, 'Grace Wanjiku');
  assert.equal('herdNumber' in otherByFarm[0], false);
  assert.equal('email' in otherByFarm[0], false);
  assert.equal('phone' in otherByFarm[0], false);

  const otherByFarmer = searchTransferRecipientFarms(db, 'Grace', [farmer1.id], ownFarms);
  assert.equal(otherByFarmer.length, 1);
  assert.equal(otherByFarmer[0].farmId, otherByFarm[0].farmId);
});

test('Test 9: farmer cannot self-transfer, must pay fee before verification, and verification emails both farmers', () => {
  const db = createSeedDatabase();
  ensureCertificatesConfig(db);

  const farmer1User = db.users.find((u) => u.id === 'u-farmer-1')!;
  const farmer2 = db.farmers.find((f) => f.userId === 'u-farmer-2')!;
  const ownFarm = db.farms.find((f) => f.farmerId === 'fm-1')!;
  const otherFarm = db.farms.find((f) => f.farmerId === farmer2.id)!;
  const staff = db.users.find((u) => u.role === 'staff')!;
  const animal = db.animals.find((a) => a.farmId === ownFarm.id && a.status === 'verified')!;
  const originalBreeder = animal.breederName;

  // Cannot transfer to own farm
  assert.throws(
    () =>
      requestOwnershipTransfer(
        db,
        { animalIds: [animal.id], newOwnerFarmId: ownFarm.id },
        farmer1User
      ),
    /own farm/i
  );

  // Request transfer to another farmer's farm -> starts pending_payment (animal stays with original farm)
  const { transfer, invoice } = requestOwnershipTransfer(
    db,
    { animalIds: [animal.id], newOwnerFarmId: otherFarm.id, transferDate: '2026-12-30' },
    farmer1User
  );
  assert.equal(transfer.status, 'pending_payment');
  assert.equal(transfer.paymentStatus, 'unpaid');
  assert.ok(invoice && invoice.totalKes > 0);
  assert.equal(animal.farmId, ownFarm.id);

  // Verification is blocked until fee is paid
  assert.throws(
    () => verifyOwnershipTransfer(db, transfer.id, staff),
    /fee must be paid/i
  );

  // Pay transfer fee first -> advances to pending_verification, staff notif shows Paid without KES
  const payRes = payOwnershipTransferFee(
    db,
    transfer.id,
    { method: 'mpesa', reference: 'STK-991122' },
    farmer1User
  );
  assert.equal(payRes.transfer.status, 'pending_verification');
  assert.equal(payRes.transfer.paymentStatus, 'paid');

  const staffNotif = db.notifications.find(
    (n) => n.recipientRole === 'staff' && n.entityType === 'transfer' && n.entityId === transfer.id
  )!;
  assert.ok(staffNotif);
  assert.match(staffNotif.message, /\bPaid\b/);
  assert.equal(/KES\s*[\d,]+/i.test(staffNotif.title + ' ' + staffNotif.message), false);

  const ceoNotif = db.notifications.find(
    (n) => n.recipientRole === 'ceo' && n.entityType === 'transfer' && n.entityId === transfer.id
  )!;
  assert.ok(ceoNotif);
  assert.match(ceoNotif.message, /KES\s*1,500/);

  // Staff verifies transfer -> updates farm & owner, preserves breeder, emails BOTH farmers
  const verifiedRes = verifyOwnershipTransfer(db, transfer.id, staff);
  assert.equal(verifiedRes.transfer.status, 'verified');
  assert.equal(animal.farmId, otherFarm.id);
  assert.equal(animal.currentOwnerName, farmer2.fullName);
  assert.equal(animal.breederName, originalBreeder);

  const farmer1 = db.farmers.find((f) => f.id === 'fm-1')!;
  assert.deepEqual(
    verifiedRes.emailedRecipients.slice().sort(),
    [farmer1.email.toLowerCase(), farmer2.email.toLowerCase()].sort()
  );
  const transferEmails = db.outboundMessages.filter((m) =>
    m.subject.includes(transfer.letterNumber) && m.subject.includes('Ownership Transfer Letter')
  );
  assert.equal(transferEmails.length, 2);
  assert.ok(transferEmails.some((m) => m.to.toLowerCase() === farmer1.email.toLowerCase()));
  assert.ok(transferEmails.some((m) => m.to.toLowerCase() === farmer2.email.toLowerCase()));
});

