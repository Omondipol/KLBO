import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSeedDatabase } from './seed';
import { canWriteAccounts } from './authSecurity';
import {
  buildCsvDocument,
  buildDailyPaymentsReport,
  buildUnpaidReport,
  confirmBankSlipPayment,
  createUpgradeInvoiceIfDue,
  ensureAccountsConfig,
  issueCreditNote,
  overrideCertificateRelease,
  recordInvoicePayment,
  resolveActiveFee,
  reversePaymentWithLock,
  updatePriceWithHistory,
} from './accounts';
import {
  generateAccountsReportPdfBuffer,
  generateInvoicePdfBuffer,
} from './accountsPdf';

const accountant = { id: 'u-accountant', name: 'Grace Mwangi', role: 'accountant' as const };
const ceo = { id: 'u-ceo', name: 'Dr. Kamau', role: 'ceo' as const };

describe('KLBA Accounts Section', () => {
  it('Test 1: blocks IT admin, staff, and farmer from writing to accounts tables', () => {
    assert.equal(canWriteAccounts('it_admin'), false);
    assert.equal(canWriteAccounts('staff'), false);
    assert.equal(canWriteAccounts('farmer'), false);
    assert.equal(canWriteAccounts('accountant'), true);
    assert.equal(canWriteAccounts('ceo'), true);
  });

  it('Test 2: paying an invoice twice with the same idempotency key makes exactly one receipt', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);
    const unpaid = db.invoices.find((i) => i.status === 'unpaid' || i.status === 'issued')!;
    assert.ok(unpaid, 'Seed should contain an unpaid invoice');

    const startReceipts = db.receipts.length;
    const startPayments = db.payments.length;
    const key = 'idem-test-key-001';

    const first = recordInvoicePayment(
      db,
      unpaid.id,
      { method: 'mpesa', reference: 'MPESA123', amountKes: unpaid.totalKes, idempotencyKey: key },
      accountant
    );
    assert.equal(first.duplicate, false);
    assert.ok(first.receipt);
    assert.equal(first.invoice.status, 'paid');

    const second = recordInvoicePayment(
      db,
      unpaid.id,
      { method: 'mpesa', reference: 'MPESA123', amountKes: unpaid.totalKes, idempotencyKey: key },
      accountant
    );
    assert.equal(second.duplicate, true);
    assert.equal(second.payment.id, first.payment.id);
    assert.equal(second.receipt?.id, first.receipt?.id);
    assert.equal(db.receipts.length, startReceipts + 1);
    assert.equal(db.payments.length, startPayments + 1);

    const staffNotice = db.notifications.find(
      (n) => n.recipientRole === 'staff' && n.title.toLowerCase().includes('payment confirmed')
    );
    assert.ok(staffNotice, 'Staff should receive a payment confirmation notification');
    assert.ok(!staffNotice.message.includes('KES'), 'Staff notification must not expose KES amounts');
  });

  it('Test 3: upgrade invoice equals new class fee minus first payment (and skips when <= 0)', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);

    const animal = db.animals.find((a) => a.status === 'verified')!;
    assert.ok(animal);

    // Pedigree fee is 3500; firstPaymentAmount = 1500 => upgrade invoice = 2000
    animal.firstPaymentAmount = 1500;
    const pedFee = resolveActiveFee(db.feeSchedule, {
      category: 'animal_registration',
      animalClass: 'Pedigree',
    })!;
    assert.equal(pedFee.amountKes, 3500);

    const upgradeInv = createUpgradeInvoiceIfDue(db, {
      animal,
      previousClass: 'Foundation',
      newClass: 'Pedigree',
      breedCode: 'HF',
      actor: accountant,
    });
    assert.ok(upgradeInv, 'Upgrade invoice should be created when diff > 0');
    assert.equal(upgradeInv.totalKes, 2000);
    assert.match(upgradeInv.invoiceNumber, /^INV-\d{4}-\d{5}$/);
    assert.equal(upgradeInv.lines[0].animalName, animal.name);
    assert.equal(upgradeInv.lines[0].animalClass, 'Pedigree');

    // When firstPaymentAmount >= newClassFee, NO invoice is created
    const invCountBefore = db.invoices.length;
    animal.firstPaymentAmount = 3500;
    const zeroInv = createUpgradeInvoiceIfDue(db, {
      animal,
      previousClass: 'Purebred',
      newClass: 'Pedigree',
      actor: accountant,
    });
    assert.equal(zeroInv, null);
    assert.equal(db.invoices.length, invCountBefore);
  });

  it('preserves old price rows in history when updated', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);
    const activePed = resolveActiveFee(db.feeSchedule, {
      category: 'animal_registration',
      animalClass: 'Pedigree',
    })!;
    const oldCount = db.feeSchedule.length;

    const { oldItem, newItem } = updatePriceWithHistory(
      db,
      activePed.id,
      { amountKes: 4200 },
      accountant
    );
    assert.equal(db.feeSchedule.length, oldCount + 1);
    assert.equal(oldItem.active, false);
    assert.ok(oldItem.validTo);
    assert.equal(oldItem.amountKes, 3500);
    assert.equal(newItem.active, true);
    assert.equal(newItem.validTo, null);
    assert.equal(newItem.amountKes, 4200);

    const resolved = resolveActiveFee(db.feeSchedule, {
      category: 'animal_registration',
      animalClass: 'Pedigree',
    });
    assert.equal(resolved?.amountKes, 4200);
  });

  it('toggles certificateReleased true on paid, false on reversal, and allows CEO/accountant override', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);
    const inv = db.invoices.find((i) => i.animalId && i.purpose === 'animal_registration' && i.status === 'unpaid')!;
    assert.ok(inv && inv.animalId);
    const animal = db.animals.find((a) => a.id === inv.animalId)!;
    assert.equal(animal.certificateReleased, false);

    // Partial payment keeps invoice part_paid and certificate locked
    const part = recordInvoicePayment(
      db,
      inv.id,
      { method: 'card', amountKes: 1000, idempotencyKey: 'part-1' },
      accountant
    );
    assert.equal(part.invoice.status, 'part_paid');
    assert.equal(animal.certificateReleased, false);

    // Remaining payment pays invoice and unlocks certificate
    const rest = recordInvoicePayment(
      db,
      inv.id,
      { method: 'mpesa', amountKes: inv.totalKes - 1000, idempotencyKey: 'part-2' },
      accountant
    );
    assert.equal(rest.invoice.status, 'paid');
    assert.equal(animal.certificateReleased, true);

    // Reversal immediately locks certificate again
    const rev = reversePaymentWithLock(db, rest.payment.id, 'Chargeback', accountant);
    assert.equal(rev.certificateReleased, false);
    assert.equal(animal.certificateReleased, false);

    // CEO override can release it explicitly
    overrideCertificateRelease(db, animal.id, true, 'Executive clearance', ceo);
    assert.equal(animal.certificateReleased, true);
    assert.equal(animal.certificateReleasedOverride, true);
  });

  it('supports pending bank slip confirmation and CN-series credit notes', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);
    const inv = db.invoices.find((i) => i.status === 'unpaid' || i.status === 'issued')!;

    const slip = recordInvoicePayment(
      db,
      inv.id,
      {
        method: 'bank',
        reference: 'KCB-SLIP-1',
        amountKes: 1000,
        idempotencyKey: 'slip-1',
        bankSlipFile: 'slip.pdf',
        confirmImmediately: false,
      },
      accountant
    );
    assert.equal(slip.payment.status, 'pending_confirmation');
    assert.equal(slip.receipt, null);

    const confirmed = confirmBankSlipPayment(db, slip.payment.id, accountant);
    assert.equal(confirmed.payment.status, 'completed');
    assert.match(confirmed.receipt.receiptNumber, /^RCT-\d{4}-\d{5}$/);

    const cn = issueCreditNote(
      db,
      inv.id,
      { amountKes: inv.totalKes - 1000, reason: 'Adjusted balance' },
      accountant
    );
    assert.match(cn.creditNote.creditNoteNumber, /^CN-\d{4}-\d{5}$/);
    assert.equal(cn.creditNote.invoiceId, inv.id);
    assert.equal(cn.invoice.status, 'paid');
  });

  it('builds reports, escapes CSV formulas, and generates valid PDFs', async () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);

    const daily = buildDailyPaymentsReport(db);
    assert.ok(daily.count > 0);
    assert.ok(daily.totalKes > 0);

    const unpaid = buildUnpaidReport(db);
    assert.ok(unpaid.rows.length > 0);

    const csv = buildCsvDocument(['Farmer', 'Amount'], [['=CMD("x")', 2500]]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes(`"'=CMD(""x"")"`));

    const invPdf = await generateInvoicePdfBuffer({
      invoiceNumber: 'INV-2026-00001',
      status: 'issued',
      issuedAt: new Date().toISOString(),
      farmerName: 'Test Farmer',
      farmerEmail: 'test@klba.or.ke',
      farmName: 'Rift Valley Farm',
      county: 'Nakuru',
      lines: [
        {
          description: 'Animal Registration',
          animalName: 'Nyota',
          kNumber: 'K26000001',
          animalClass: 'Pedigree',
          quantity: 1,
          unitAmountKes: 3500,
          totalKes: 3500,
        },
      ],
      totalKes: 3500,
      paidKes: 0,
    });
    assert.equal(invPdf.subarray(0, 4).toString('ascii'), '%PDF');

    const reportPdf = await generateAccountsReportPdfBuffer({
      title: 'DAILY PAYMENTS REPORT',
      subtitle: 'Test run',
      generatedAt: new Date().toISOString(),
      summaryLine: 'Total: KES 3,500',
      headers: ['Invoice', 'Amount'],
      rows: [['INV-2026-00001', '3,500']],
    });
    assert.equal(reportPdf.subarray(0, 4).toString('ascii'), '%PDF');
  });
});
