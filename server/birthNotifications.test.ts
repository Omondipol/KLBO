import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBirthNotificationLetterPayload,
  evaluateThirtyDayRule,
  formatBirthLetterNumber,
  formatBirthNotificationRef,
  isBirthNotificationAccessibleByUser,
  isBoranBreed,
} from './birthNotifications';
import { generateBirthLetterPdfBuffer } from './birthNotificationsPdf';
import type { BirthNotification } from '../src/domain/types';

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
  const sample: BirthNotification = {
    id: 'bn-test-1',
    referenceNumber: 'BN-2026-00001',
    letterNumber: 'BNL-2026-00001',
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
    letterFileName: 'BNL-2026-00001.pdf',
    createdAt: '2026-12-22T09:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
  };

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
  const sample: BirthNotification = {
    id: 'bn-test-opt',
    referenceNumber: 'BN-2026-00002',
    letterNumber: 'BNL-2026-00002',
    farmId: 'f-2',
    farmName: 'Laikipia Highlands Ranch',
    herdNumber: 'HRD-KLBA-00413',
    farmerId: 'fm-2',
    farmerName: 'Jane Wanjiku',
    farmerEmail: 'jane@laikipiaranch.co.ke',
    farmerAddress: '',
    breedId: 'b-bn',
    breedName: 'Boran',
    calfName: 'Laikipia Nyota',
    earTag: 'BN-2026-042',
    sex: 'male',
    birthDate: '',
    coatColour: '',
    markings: '',
    damType: 'unknown',
    damId: null,
    damName: 'Not recorded',
    sireType: 'unknown',
    sireId: null,
    sireName: 'Not recorded',
    status: 'approved',
    within30Days: null,
    daysFromBirthAtSubmission: null,
    deadlineDate: null,
    submittedBy: 'u-farmer-2',
    submittedByName: 'Jane Wanjiku',
    submittedAt: '2026-12-22T09:00:00.000Z',
    reviewedBy: 'u-staff-rec',
    reviewedByName: 'Grace Muthoni',
    reviewedAt: '2026-12-28T08:00:00.000Z',
    letterIssuedAt: '2026-12-28T08:00:00.000Z',
    createdAt: '2026-12-22T09:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
  };

  const payload = buildBirthNotificationLetterPayload(sample);
  assert.equal(payload.birthDate, '');
  assert.equal(payload.within30Days, null);
  assert.equal(payload.damDisplay, 'Not recorded');
  assert.equal(payload.sireDisplay, 'Not recorded');

  const pdfBuffer = await generateBirthLetterPdfBuffer(payload);
  assert.ok(pdfBuffer.length > 2000);
  assert.equal(pdfBuffer.subarray(0, 5).toString('utf-8'), '%PDF-');
});

