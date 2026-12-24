import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAddAnimalToFarm,
  checkFarmVerificationTransition,
  findRegionalRecordingOfficers,
  formatHerdNumber,
  resolveRegionForCounty,
  validateBankSlipDataUrl,
  validateFarmCoordinates,
} from './onboarding';
import { generateReceiptPdfBuffer } from './receiptPdf';
import type { User } from '../src/domain/types';

test('formatHerdNumber generates padded sequential herd numbers', () => {
  assert.equal(formatHerdNumber(413), 'HRD-KLBA-00413');
  assert.equal(formatHerdNumber(1), 'HRD-KLBA-00001');
  assert.equal(formatHerdNumber(12345), 'HRD-KLBA-12345');
});

test('canAddAnimalToFarm allows adding animals only when farm status is verified', () => {
  assert.equal(canAddAnimalToFarm('draft', false), false);
  assert.equal(canAddAnimalToFarm('paid', false), false);
  assert.equal(canAddAnimalToFarm('needs_information', false), false);
  assert.equal(canAddAnimalToFarm('blocked', true), false);
  assert.equal(canAddAnimalToFarm('verified', true), true);
});

test('findRegionalRecordingOfficers matches officers in the farm county region', () => {
  const users: User[] = [
    {
      id: 'u1',
      name: 'Rift Officer',
      email: 'rv@klba.or.ke',
      phone: '+254700000001',
      role: 'staff',
      specializations: ['recording_officer'],
      region: 'Rift Valley',
      blocked: false,
      twoFactorEnabled: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'u2',
      name: 'Coast Officer',
      email: 'coast@klba.or.ke',
      phone: '+254700000002',
      role: 'staff',
      specializations: ['recording_officer'],
      region: 'Coast',
      blocked: false,
      twoFactorEnabled: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'u3',
      name: 'Inspector Only',
      email: 'insp@klba.or.ke',
      phone: '+254700000003',
      role: 'staff',
      specializations: ['inspector'],
      region: 'Rift Valley',
      blocked: false,
      twoFactorEnabled: false,
      createdAt: new Date().toISOString(),
    },
  ];

  assert.equal(resolveRegionForCounty('Nakuru'), 'Rift Valley');
  const nakuruOfficers = findRegionalRecordingOfficers(users, 'Nakuru');
  assert.deepEqual(
    nakuruOfficers.map((o) => o.id),
    ['u1']
  );

  const kilifiOfficers = findRegionalRecordingOfficers(users, 'Kilifi');
  assert.deepEqual(
    kilifiOfficers.map((o) => o.id),
    ['u2']
  );
});

test('checkFarmVerificationTransition prevents verifying the same farm twice', () => {
  const firstCheck = checkFarmVerificationTransition({
    status: 'paid',
    verified: false,
    registrationFeePaid: true,
  });
  assert.equal(firstCheck.allowed, true);

  const secondCheck = checkFarmVerificationTransition({
    status: 'verified',
    verified: true,
    verifiedByName: 'Daniel Kiprop',
    verifiedAt: '2026-12-23T10:00:00.000Z',
    registrationFeePaid: true,
  });
  assert.equal(secondCheck.allowed, false);
  if (!secondCheck.allowed) {
    assert.equal(secondCheck.statusCode, 409);
    assert.match(secondCheck.error, /already been verified/i);
    assert.match(secondCheck.error, /Daniel Kiprop/);
  }
});

test('validateBankSlipDataUrl accepts valid PDF and rejects invalid MIME types', () => {
  const pdfBase64 = Buffer.from('%PDF-1.4\n%test\n').toString('base64');
  const ok = validateBankSlipDataUrl(`data:application/pdf;base64,${pdfBase64}`, 'slip.pdf');
  assert.equal(ok.ok, true);

  const badMime = validateBankSlipDataUrl('data:text/html;base64,PHNjcmlwdD4=', 'evil.html');
  assert.equal(badMime.ok, false);

  const spoofedPdf = validateBankSlipDataUrl('data:application/pdf;base64,bm90YXBkZg==', 'fake.pdf');
  assert.equal(spoofedPdf.ok, false);
});

test('validateFarmCoordinates validates numeric lat/lng ranges', () => {
  assert.deepEqual(validateFarmCoordinates(-0.3031, 36.08), { lat: -0.3031, lng: 36.08 });
  assert.equal(validateFarmCoordinates(120, 36.08), null);
  assert.equal(validateFarmCoordinates('', ''), null);
});

test('generateReceiptPdfBuffer creates a PDF containing letterhead, farmer name, amount, reference, and date', async () => {
  const buf = await generateReceiptPdfBuffer(
    {
      receiptNumber: 'RCT-2026-00099',
      invoiceNumber: 'INV-2026-00120',
      farmerName: 'Mary Wambui',
      farmerEmail: 'mary@example.co.ke',
      postalAddress: 'P.O. Box 112, Naivasha 20117',
      farmName: 'Naivasha Green Pastures',
      herdNumber: 'HRD-KLBA-00415',
      county: 'Nakuru',
      description: 'Farm Registration Fee — Naivasha Green Pastures',
      amountKes: 5000,
      method: 'mpesa',
      reference: 'STK-992817',
      issuedAt: '2026-12-23T12:30:00.000Z',
    },
    { compress: false }
  );

  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
  const raw = buf.toString('latin1');
  const extracted = Array.from(raw.matchAll(/\[((?:<[0-9a-fA-F]+>|\s|-?\d+)+)\]\s*TJ/g))
    .map((m) =>
      Array.from(m[1].matchAll(/<([0-9a-fA-F]+)>/g))
        .map((h) => Buffer.from(h[1], 'hex').toString('latin1'))
        .join('')
    )
    .join('\n');

  assert.ok(extracted.includes('KENYA LIVESTOCK BREEDERS ASSOCIATION'));
  assert.ok(extracted.includes('KENYA STUD BOOK AND DAIRY RECORDING SERVICE OF KENYA'));
  assert.ok(extracted.includes('Mary Wambui'));
  assert.ok(extracted.includes('5,000.00'));
  assert.ok(extracted.includes('STK-992817'));
  assert.ok(extracted.includes('HRD-KLBA-00415'));
  assert.ok(extracted.includes('2026'));
  assert.ok(extracted.includes('KENYA STUD BOOK'));
});
