import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBatchBirthNotificationLetterPayload,
  buildBirthNotificationLetterPayload,
  evaluateThirtyDayRule,
  formatBirthLetterNumber,
  formatBirthNotificationRef,
  getNotificationRegistrationDay,
  isBirthNotificationAccessibleByUser,
  isBoranBreed,
  validateSameDayBatch,
} from './birthNotifications';
import {
  generateBatchBirthLetterPdfBuffer,
  generateBirthLetterPdfBuffer,
} from './birthNotificationsPdf';
import type { BirthNotification } from '../src/domain/types';

function makeSampleNotification(overrides: Partial<BirthNotification> = {}): BirthNotification {
  return {
    id: 'bn-sample-1',
    referenceNumber: 'BN-2026-00010',
    letterNumber: 'BNL-2026-00010',
    farmId: 'f-2',
    farmName: 'Laikipia Highlands Ranch',
    herdNumber: 'HRD-KLBA-00413',
    farmerId: 'fm-2',
    farmerName: 'Jane Wanjiku',
    farmerEmail: 'jane@laikipiaranch.co.ke',
    farmerAddress: 'P.O. Box 120 - 10400, Nanyuki, Laikipia',
    breedId: 'b-bn',
    breedName: 'Boran',
    calfName: 'Laikipia Baraka',
    earTag: 'BN-2026-041',
    sex: 'female',
    birthDate: '2026-12-10',
    birthWeightKg: 28.5,
    coatColour: 'White',
    markings: 'Dark ears',
    damType: 'registered',
    damId: 'a-108',
    damName: 'Nanyuki Pride',
    damKNumberOrReg: 'LH-0001',
    sireType: 'registered',
    sireId: 'a-105',
    sireName: 'Ol Pejeta Simba',
    sireKNumberOrReg: 'BN-KE-002310',
    status: 'approved',
    within30Days: true,
    daysFromBirthAtSubmission: 12,
    deadlineDate: '2027-01-09',
    submittedBy: 'u-farmer-2',
    submittedByName: 'Jane Wanjiku',
    submittedAt: '2026-12-22T09:00:00.000Z',
    reviewedBy: 'u-staff-rec',
    reviewedByName: 'Grace Muthoni',
    reviewedAt: '2026-12-28T08:00:00.000Z',
    letterIssuedAt: '2026-12-28T08:00:00.000Z',
    letterFileName: 'BNL-2026-00010.pdf',
    createdAt: '2026-12-22T09:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
    ...overrides,
  };
}

test('isBoranBreed strictly matches Boran only', () => {
  assert.equal(isBoranBreed({ id: 'b-bn', name: 'Boran', gradingGroup: 'BORAN' }), true);
  assert.equal(isBoranBreed({ id: 'custom-1', name: ' boran ', gradingGroup: 'BEEF_INDIGENOUS' }), true);
  assert.equal(isBoranBreed({ id: 'b-hf', name: 'Friesian', gradingGroup: 'FRIESIAN' }), false);
  assert.equal(isBoranBreed({ id: 'b-ay', name: 'Ayrshire', gradingGroup: 'AYRSHIRE' }), false);
  assert.equal(isBoranBreed({ id: 'b-sw', name: 'Sahiwal', gradingGroup: 'SAHIWAL' }), false);
  assert.equal(isBoranBreed({ id: 'b-br', name: 'Brahman', gradingGroup: 'BEEF_INDIGENOUS' }), false);
  assert.equal(isBoranBreed(null), false);
  assert.equal(isBoranBreed(undefined), false);
});

test('evaluateThirtyDayRule computes on-time and late statuses', () => {
  const onTime = evaluateThirtyDayRule('2026-12-01', '2026-12-20T09:00:00.000Z');
  assert.equal(onTime.within30Days, true);
  assert.equal(onTime.daysFromBirth, 19);

  const boundary = evaluateThirtyDayRule('2026-12-01', '2026-12-31T23:59:59.000Z');
  assert.equal(boundary.within30Days, true);
  assert.equal(boundary.daysFromBirth, 30);

  const late = evaluateThirtyDayRule('2026-11-01', '2026-12-10T09:00:00.000Z');
  assert.equal(late.within30Days, false);
  assert.equal(late.daysFromBirth, 39);
});

test('reference and letter number formatters', () => {
  assert.equal(formatBirthNotificationRef(1, 2026), 'BN-2026-00001');
  assert.equal(formatBirthNotificationRef(42, 2026), 'BN-2026-00042');
  assert.equal(formatBirthLetterNumber(7, 2026), 'BNL-2026-00007');
});

test('farmer access check isolates birth notifications by farm ownership', () => {
  assert.equal(isBirthNotificationAccessibleByUser('farmer', ['f-1'], { farmId: 'f-1' }), true);
  assert.equal(isBirthNotificationAccessibleByUser('farmer', ['f-1'], { farmId: 'f-2' }), false);
  assert.equal(isBirthNotificationAccessibleByUser('staff', [], { farmId: 'f-2' }), true);
  assert.equal(isBirthNotificationAccessibleByUser('ceo', [], { farmId: 'f-2' }), true);
});

test('confirmation letter payload and PDF generation work cleanly', async () => {
  const sample = makeSampleNotification({
    id: 'bn-test-1',
    referenceNumber: 'BN-2026-00001',
    letterNumber: 'BNL-2026-00001',
    letterFileName: 'BNL-2026-00001.pdf',
  });

  const payload = buildBirthNotificationLetterPayload(sample);
  assert.equal(payload.breedName, 'Boran');
  assert.equal(payload.letterNumber, 'BNL-2026-00001');
  assert.equal(payload.damDisplay, 'Nanyuki Pride (LH-0001)');
  assert.equal(payload.sireDisplay, 'Ol Pejeta Simba (BN-KE-002310)');

  const pdfBuffer = await generateBirthLetterPdfBuffer(payload);
  assert.ok(pdfBuffer.length > 2000, 'PDF buffer should contain full letter content');
  assert.equal(pdfBuffer.subarray(0, 5).toString('utf-8'), '%PDF-');
});

test('confirmation letter handles missing birth date, colour, markings, and parents', async () => {
  const sample = makeSampleNotification({
    id: 'bn-test-opt',
    referenceNumber: 'BN-2026-00002',
    letterNumber: 'BNL-2026-00002',
    farmerAddress: '',
    calfName: 'Laikipia Nyota',
    earTag: 'BN-2026-042',
    sex: 'male',
    birthDate: '',
    coatColour: '',
    markings: '',
    damType: 'unknown',
    damId: null,
    damName: 'Not recorded',
    damKNumberOrReg: undefined,
    sireType: 'unknown',
    sireId: null,
    sireName: 'Not recorded',
    sireKNumberOrReg: undefined,
    within30Days: null,
    daysFromBirthAtSubmission: null,
    deadlineDate: null,
  });

  const payload = buildBirthNotificationLetterPayload(sample);
  assert.equal(payload.birthDate, '');
  assert.equal(payload.within30Days, null);
  assert.equal(payload.damDisplay, 'Not recorded');
  assert.equal(payload.sireDisplay, 'Not recorded');

  const pdfBuffer = await generateBirthLetterPdfBuffer(payload);
  assert.ok(pdfBuffer.length > 2000);
  assert.equal(pdfBuffer.subarray(0, 5).toString('utf-8'), '%PDF-');
});

test('getNotificationRegistrationDay extracts UTC YYYY-MM-DD', () => {
  assert.equal(getNotificationRegistrationDay('2026-12-22T09:15:00.000Z'), '2026-12-22');
  assert.equal(getNotificationRegistrationDay('2026-12-22T23:59:59.000Z'), '2026-12-22');
  assert.equal(getNotificationRegistrationDay('2026-12-23T00:00:00.000Z'), '2026-12-23');
});

test('validateSameDayBatch allows same farm + same day and rejects mismatches', () => {
  const a = makeSampleNotification({
    id: 'bn-1',
    referenceNumber: 'BN-2026-00011',
    submittedAt: '2026-12-22T08:00:00.000Z',
  });
  const b = makeSampleNotification({
    id: 'bn-2',
    referenceNumber: 'BN-2026-00012',
    submittedAt: '2026-12-22T18:30:00.000Z',
  });
  const diffDay = makeSampleNotification({
    id: 'bn-3',
    referenceNumber: 'BN-2026-00013',
    submittedAt: '2026-12-23T08:00:00.000Z',
  });
  const diffFarm = makeSampleNotification({
    id: 'bn-4',
    referenceNumber: 'BN-2026-00014',
    farmId: 'f-99',
    farmName: 'Other Ranch',
    farmerId: 'fm-99',
    submittedAt: '2026-12-22T09:00:00.000Z',
  });

  const okRes = validateSameDayBatch([a, b]);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.farmId, 'f-2');
    assert.equal(okRes.registeredDate, '2026-12-22');
  }

  const emptyRes = validateSameDayBatch([]);
  assert.equal(emptyRes.ok, false);

  const dayMismatch = validateSameDayBatch([a, diffDay]);
  assert.equal(dayMismatch.ok, false);

  const farmMismatch = validateSameDayBatch([a, diffFarm]);
  assert.equal(farmMismatch.ok, false);
});

test('batch combined confirmation letter payload and multi-calf/multi-page PDFs render cleanly', async () => {
  const items = [
    makeSampleNotification({
      id: 'bn-b-2',
      referenceNumber: 'BN-2026-00022',
      calfName: 'Laikipia Mwamba',
      earTag: 'BN-2026-102',
      sex: 'male',
      birthDate: '2026-12-15',
      birthWeightKg: 31,
      submittedAt: '2026-12-22T14:20:00.000Z',
      letterNumber: 'BNL-2026-00020',
      batchLetterCount: 2,
      batchRegisteredDate: '2026-12-22',
    }),
    makeSampleNotification({
      id: 'bn-b-1',
      referenceNumber: 'BN-2026-00021',
      calfName: 'Laikipia Neema',
      earTag: 'BN-2026-101',
      sex: 'female',
      birthDate: '2026-12-14',
      birthWeightKg: 27.5,
      submittedAt: '2026-12-22T09:10:00.000Z',
      letterNumber: 'BNL-2026-00020',
      batchLetterCount: 2,
      batchRegisteredDate: '2026-12-22',
    }),
  ];

  const payload = buildBatchBirthNotificationLetterPayload(items, {
    reviewNotes: 'All calves verified during the same ranch inspection.',
  });
  assert.equal(payload.isBatch, true);
  assert.equal(payload.letterNumber, 'BNL-2026-00020');
  assert.equal(payload.entries.length, 2);
  assert.deepEqual(payload.referenceNumbers, ['BN-2026-00021', 'BN-2026-00022']);
  assert.equal(payload.subject, 'RE: OFFICIAL CONFIRMATION OF 2 BORAN CALF BIRTH NOTIFICATIONS');
  assert.equal(payload.registeredDate, '2026-12-22');

  const pdf2 = await generateBatchBirthLetterPdfBuffer(payload);
  assert.ok(pdf2.length > 2500, '2-calf combined PDF should contain full letter');
  assert.equal(pdf2.subarray(0, 5).toString('utf-8'), '%PDF-');

  // Stress-test pagination with 12 calves registered the same day
  const manyItems = Array.from({ length: 12 }, (_, idx) =>
    makeSampleNotification({
      id: `bn-many-${idx + 1}`,
      referenceNumber: `BN-2026-${String(100 + idx).padStart(5, '0')}`,
      calfName: `Laikipia Calf ${idx + 1}`,
      earTag: `BN-2026-M${String(idx + 1).padStart(2, '0')}`,
      sex: idx % 2 === 0 ? 'female' : 'male',
      submittedAt: '2026-12-22T10:00:00.000Z',
      letterNumber: 'BNL-2026-00099',
    })
  );
  const manyPayload = buildBatchBirthNotificationLetterPayload(manyItems);
  const pdf12 = await generateBatchBirthLetterPdfBuffer(manyPayload);
  assert.ok(pdf12.length > pdf2.length, '12-calf combined PDF should be larger than 2-calf PDF');
  assert.equal(pdf12.subarray(0, 5).toString('utf-8'), '%PDF-');
});

