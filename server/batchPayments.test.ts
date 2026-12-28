import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRegistrationBatchId,
  nextRegistrationBatchId,
  payFarmerBatch,
} from './batchPayments';
import { generateInvoicePdfBuffer } from './accountsPdf';
import { recalculateInvoiceAndLock } from './accounts';
import { createSeedDatabase } from './seed';
import type { Animal, Invoice, User } from '../src/domain/types';

function setupBatchFixtures() {
  const db = createSeedDatabase();
  const farmer = db.farmers[0];
  const farm = db.farms.find((f) => f.farmerId === farmer.id)!;
  const user: User = db.users.find((u) => u.id === farmer.userId)!;
  const nowIso = new Date().toISOString();
  const batchA = nextRegistrationBatchId(db, nowIso);
  const batchB = nextRegistrationBatchId(db, nowIso);

  const makeAnimalAndInvoice = (
    suffix: string,
    name: string,
    kNumber: string,
    fee: number,
    batchId?: string
  ): { animal: Animal; invoice: Invoice } => {
    const animal: Animal = {
      id: `a-batch-${suffix}`,
      tempRef: `APP-2026-9${suffix}`,
      kNumber,
      regNumber: `9${suffix}.LXXXV`,
      farmId: farm.id,
      name,
      earTag: `KE-BAT-${suffix}`,
      breedId: db.breeds[0].id,
      sex: 'female',
      birthDate: '2025-01-10',
      damId: null,
      sireId: null,
      animalClass: 'Purebred',
      ruleVersionUsed: 1,
      status: 'verified',
      verificationRoute: 'office',
      firstPaymentAmount: 0,
      certificateReleased: false,
      registrationBatchId: batchId,
      createdAt: nowIso,
    };
    const invoice: Invoice = {
      id: `inv-batch-${suffix}`,
      invoiceNumber: `INV-2026-9000${suffix}`,
      farmId: farm.id,
      farmerId: farmer.id,
      animalId: animal.id,
      animalName: animal.name,
      kNumber,
      farmerName: farmer.fullName,
      purpose: 'animal_registration',
      animalClass: 'Purebred',
      lines: [
        {
          description: `Animal Registration — ${animal.name} (Purebred)`,
          animalName: animal.name,
          kNumber,
          animalClass: 'Purebred',
          quantity: 1,
          unitAmountKes: fee,
          totalKes: fee,
        },
      ],
      totalKes: fee,
      paidKes: 0,
      creditedKes: 0,
      status: 'issued',
      issuedAt: nowIso,
      issuedBy: 'system',
      emailedTo: farmer.email,
      emailedAt: nowIso,
      registrationBatchId: batchId,
      animalIds: [animal.id],
    };
    db.animals.unshift(animal);
    db.invoices.unshift(invoice);
    return { animal, invoice };
  };

  const a1 = makeAnimalAndInvoice('1', 'Simba', 'K26900001', 1500, batchA);
  const a2 = makeAnimalAndInvoice('2', 'Nyota', 'K26900002', 2000, batchA);
  const a3 = makeAnimalAndInvoice('3', 'Baraka', 'K26900003', 1500, batchA);
  const otherBatch = makeAnimalAndInvoice('4', 'Taji', 'K26900004', 1800, batchB);
  const noBatch = makeAnimalAndInvoice('5', 'Legacy', 'K26900005', 1500, undefined);

  return { db, farmer, farm, user, batchA, batchB, a1, a2, a3, otherBatch, noBatch };
}

test('formatRegistrationBatchId formats padded BATCH series', () => {
  assert.equal(formatRegistrationBatchId(1, 2026), 'BATCH-2026-00001');
  assert.equal(formatRegistrationBatchId(42, 2026), 'BATCH-2026-00042');
});

test('payFarmerBatch pays all animals in the same registration batch at once and emails a PAID invoice with all animals', () => {
  const { db, farm, user, batchA, a1, a2, a3 } = setupBatchFixtures();
  const paymentsBefore = db.payments.length;
  const receiptsBefore = db.receipts.length;

  const result = payFarmerBatch(
    db,
    {
      batchId: batchA,
      method: 'mpesa',
      reference: 'MPESA-BAT-01',
      idempotencyKey: 'idem-batch-test-1',
    },
    user,
    [farm.id]
  );

  assert.equal(result.duplicate, false);
  assert.equal(result.invoice.isBatchInvoice, true);
  assert.equal(result.invoice.status, 'paid');
  assert.equal(result.invoice.totalKes, 5000);
  assert.equal(result.invoice.paidKes, 5000);
  assert.equal(result.invoice.lines.length, 3);
  assert.equal(result.invoice.registrationBatchId, batchA);
  assert.ok(result.receipt);
  assert.equal(result.invoice.receiptNumber, result.receipt!.receiptNumber);

  // Only ONE payment and ONE receipt added (zero double counting!)
  assert.equal(db.payments.length, paymentsBefore + 1);
  assert.equal(db.receipts.length, receiptsBefore + 1);

  // All 3 animals unlocked and all 3 sub-invoices marked paid + covered
  for (const item of [a1, a2, a3]) {
    assert.equal(item.animal.certificateReleased, true);
    assert.equal(item.invoice.status, 'paid');
    assert.equal(item.invoice.coveredByBatchInvoiceId, result.invoice.id);
    // Recalculate preserves covered sub-invoice as paid
    recalculateInvoiceAndLock(db, item.invoice);
    assert.equal(item.invoice.status, 'paid');
  }

  // PAID invoice email lists ALL 3 animals paid for
  const paidEmail = db.outboundMessages.find(
    (m) => m.channel === 'email' && m.subject.includes('PAID Invoice') && m.subject.includes(result.invoice.invoiceNumber)
  );
  assert.ok(paidEmail);
  assert.ok(paidEmail!.body.includes('Simba'));
  assert.ok(paidEmail!.body.includes('Nyota'));
  assert.ok(paidEmail!.body.includes('Baraka'));
  assert.ok(paidEmail!.body.includes(batchA));

  // Idempotent retry returns the same invoice/payment/receipt without duplicates
  const retry = payFarmerBatch(
    db,
    {
      batchId: batchA,
      method: 'mpesa',
      idempotencyKey: 'idem-batch-test-1',
    },
    user,
    [farm.id]
  );
  assert.equal(retry.duplicate, true);
  assert.equal(retry.invoice.id, result.invoice.id);
  assert.equal(db.payments.length, paymentsBefore + 1);
  assert.equal(db.receipts.length, receiptsBefore + 1);
});

test('payFarmerBatch rejects mixing animals from different registration batches or without a shared batch', () => {
  const { db, farm, user, a1, otherBatch, noBatch } = setupBatchFixtures();

  assert.throws(
    () =>
      payFarmerBatch(
        db,
        {
          invoiceIds: [a1.invoice.id, otherBatch.invoice.id],
          method: 'mpesa',
        },
        user,
        [farm.id]
      ),
    /Only animals registered at the same time can be paid together/
  );

  assert.throws(
    () =>
      payFarmerBatch(
        db,
        {
          invoiceIds: [a1.invoice.id, noBatch.invoice.id],
          method: 'card',
        },
        user,
        [farm.id]
      ),
    /Only animals registered at the same time can be paid together/
  );
});

test('payFarmerBatch blocks paying another farmer farm invoices with 403', () => {
  const { db, user, batchA } = setupBatchFixtures();

  assert.throws(
    () =>
      payFarmerBatch(
        db,
        {
          batchId: batchA,
          invoiceIds: ['inv-batch-1'],
          method: 'mpesa',
        },
        user,
        ['some-other-farm-id']
      ),
    (err: unknown) => (err as Error & { status?: number }).status === 403
  );
});

test('payFarmerBatch single invoice also emits a PAID invoice email and receipt', () => {
  const { db, farm, user, noBatch } = setupBatchFixtures();
  const res = payFarmerBatch(
    db,
    {
      invoiceIds: [noBatch.invoice.id],
      method: 'card',
      reference: 'VISA-4242',
      idempotencyKey: 'single-paid-inv-1',
    },
    user,
    [farm.id]
  );
  assert.equal(res.invoice.status, 'paid');
  assert.equal(res.invoice.paidMethod, 'card');
  assert.equal(res.invoice.paidReference, 'VISA-4242');
  assert.ok(res.invoice.paidInvoiceEmailedAt);
  const email = db.outboundMessages.find(
    (m) => m.channel === 'email' && m.subject.includes(`PAID Invoice ${res.invoice.invoiceNumber}`)
  );
  assert.ok(email);
  assert.ok(email!.body.includes('Legacy'));
});

test('generateInvoicePdfBuffer renders a valid multi-page PAID batch invoice PDF', async () => {
  const lines = Array.from({ length: 22 }, (_, i) => ({
    description: `Animal Registration — Animal ${i + 1}`,
    animalName: `Cow ${i + 1}`,
    kNumber: `K2690${String(i + 1).padStart(4, '0')}`,
    animalClass: 'Purebred' as const,
    quantity: 1,
    unitAmountKes: 1500,
    totalKes: 1500,
  }));
  const buf = await generateInvoicePdfBuffer({
    invoiceNumber: 'INV-2026-99999',
    status: 'paid',
    issuedAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
    paidMethod: 'mpesa',
    paidReference: 'STK-99999',
    receiptNumber: 'RCT-2026-99999',
    registrationBatchId: 'BATCH-2026-00099',
    farmerName: 'Test Farmer',
    farmerEmail: 'farmer@example.com',
    farmName: 'Highland Farm',
    herdNumber: '00123',
    county: 'Nakuru',
    lines,
    totalKes: 22 * 1500,
    paidKes: 22 * 1500,
  });
  assert.equal(buf.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(buf.length > 3000);
});
