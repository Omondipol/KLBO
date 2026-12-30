import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSeedDatabase } from './seed';
import { ensureAccountsConfig, recordInvoicePayment } from './accounts';
import { payFarmerBatch } from './batchPayments';
import { canUserSeeNotification } from './milkRecording';
import {
  emitPaymentNotifications,
  normalizeStoredNotificationsPrivacy,
  redactPaymentAmountsForStaff,
  sanitizeAnimalForUser,
  sanitizeFarmVerificationItemForUser,
  sanitizeNotificationForUser,
} from './notificationsPrivacy';

describe('Notification & Payment Privacy Controls', () => {
  it('strips exact currency figures from staff notifications while showing Paid', () => {
    assert.equal(
      redactPaymentAmountsForStaff(
        'Menengai North Farm (Nakuru, Rift Valley) — KES 5,000 paid (STK-251634).'
      ),
      'Menengai North Farm (Nakuru, Rift Valley) — Paid (STK-251634).'
    );
    assert.equal(
      redactPaymentAmountsForStaff('Paid KES 2,500 via MPESA (Ref-123)'),
      'Paid via MPESA (Ref-123)'
    );
    assert.equal(
      redactPaymentAmountsForStaff('Invoice INV-1 settled KSh 1,250.00'),
      'Invoice INV-1 Paid'
    );

    const sample = {
      id: 'n-legacy',
      recipientRole: 'staff' as const,
      title: 'Paid KES 5,000 — Menengai North Farm',
      message: 'Menengai North Farm (Nakuru) — KES 5,000 paid (STK-251634).',
      entityType: 'farm',
      entityId: 'f-1',
      readBy: [],
      createdAt: new Date().toISOString(),
    };

    const forStaff = sanitizeNotificationForUser(sample, { role: 'staff' });
    assert.ok(!/KES|KSh|5,000/i.test(forStaff.title));
    assert.ok(!/KES|KSh|5,000/i.test(forStaff.message));
    assert.ok(forStaff.title.includes('Paid'));
    assert.ok(forStaff.message.includes('Paid'));

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const forPriv = sanitizeNotificationForUser(sample, { role });
      assert.equal(forPriv.message, sample.message);
      assert.ok(forPriv.message.includes('KES 5,000'));
    }
  });

  it('emitPaymentNotifications sends Paid-only to staff and exact figures to IT Admin, CEO, and Accountant', () => {
    const db = createSeedDatabase();
    db.notifications = [];

    emitPaymentNotifications(db, {
      entityType: 'farm',
      entityId: 'f-test',
      amountKes: 5000,
      method: 'mpesa',
      reference: 'STK-999111',
      createdAt: new Date().toISOString(),
      staffTitle: 'Paid — farm registration ready for verification',
      staffMessage: 'Highlands Farm (Nakuru) — Paid (STK-999111).',
      exactTitle: 'Farm registration paid — KES 5,000',
      exactMessage: 'Highlands Farm (Nakuru) — KES 5,000 paid via MPESA (STK-999111).',
    });

    const staffNotices = db.notifications.filter((n) => n.recipientRole === 'staff');
    assert.equal(staffNotices.length, 1);
    assert.ok(staffNotices[0].message.includes('Paid'));
    assert.ok(!/KES|5,000/i.test(staffNotices[0].title + ' ' + staffNotices[0].message));

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const privNotice = db.notifications.find((n) => n.recipientRole === role);
      assert.ok(privNotice, `Expected exact-amount notification for ${role}`);
      assert.ok(privNotice.message.includes('KES 5,000'));
    }
  });

  it('recordInvoicePayment and payFarmerBatch keep exact paid figures exclusive to IT, CEO, and Accountant', () => {
    const db = createSeedDatabase();
    ensureAccountsConfig(db);
    db.notifications = [];

    const accountant = { id: 'u-accountant', name: 'Grace Mwangi', role: 'accountant' as const };
    const unpaid = db.invoices.find((i) => i.status === 'unpaid' || i.status === 'issued')!;
    assert.ok(unpaid);

    recordInvoicePayment(
      db,
      unpaid.id,
      { method: 'mpesa', reference: 'STK-PAY1', amountKes: unpaid.totalKes, idempotencyKey: 'k1' },
      accountant
    );

    const staffMsg = db.notifications.find((n) => n.recipientRole === 'staff');
    assert.ok(staffMsg);
    assert.ok(!/KES/i.test(staffMsg.title + ' ' + staffMsg.message));
    assert.ok(/paid/i.test(staffMsg.title + ' ' + staffMsg.message));

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const msg = db.notifications.find((n) => n.recipientRole === role);
      assert.ok(msg, `Missing exact-amount alert for ${role}`);
      assert.ok(msg.message.includes(`KES ${unpaid.totalKes.toLocaleString()}`));
    }

    // Batch payment also follows the same rule
    const batchFarm = db.farms[0];
    const batchFarmer = db.farmers.find((fm) => fm.id === batchFarm.farmerId)!;
    const batchId = 'BATCH-2026-TEST1';
    const invA = {
      ...unpaid,
      id: 'inv-batch-a',
      invoiceNumber: 'INV-2026-99001',
      status: 'issued' as const,
      paidKes: 0,
      creditedKes: 0,
      totalKes: 1500,
      registrationBatchId: batchId,
      animalId: 'a-batch-1',
      animalName: 'Calf One',
      animalIds: ['a-batch-1'],
    };
    const invB = {
      ...unpaid,
      id: 'inv-batch-b',
      invoiceNumber: 'INV-2026-99002',
      status: 'issued' as const,
      paidKes: 0,
      creditedKes: 0,
      totalKes: 2000,
      registrationBatchId: batchId,
      animalId: 'a-batch-2',
      animalName: 'Calf Two',
      animalIds: ['a-batch-2'],
    };
    db.invoices.push(invA, invB);
    db.notifications = [];

    payFarmerBatch(
      db,
      { batchId, method: 'mpesa', reference: 'STK-BATCH1', idempotencyKey: 'batch-k1' },
      { id: batchFarmer.userId, name: batchFarmer.fullName, role: 'farmer' },
      [batchFarm.id]
    );

    const batchStaff = db.notifications.filter((n) => n.recipientRole === 'staff');
    assert.ok(batchStaff.length >= 1);
    for (const n of batchStaff) {
      assert.ok(!/KES|3,500/i.test(n.title + ' ' + n.message));
      assert.ok(/paid/i.test(n.title + ' ' + n.message));
    }

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const priv = db.notifications.filter((n) => n.recipientRole === role);
      assert.ok(
        priv.some((n) => n.message.includes('KES 3,500')),
        `Expected KES 3,500 notification for ${role}`
      );
    }
  });

  it('redacts farm verification receipt/invoice amounts and animal firstPaymentAmount for staff', () => {
    const db = createSeedDatabase();
    const farm = db.farms[0];
    const farmer = db.farmers[0];
    const receipt = {
      id: 'rct-1',
      receiptNumber: 'RCT-2026-00001',
      invoiceId: 'inv-1',
      paymentId: 'pay-1',
      farmId: farm.id,
      farmerName: farmer.fullName,
      farmName: farm.name,
      amountKes: 5000,
      method: 'mpesa' as const,
      reference: 'STK-123456',
      issuedAt: new Date().toISOString(),
      emailedTo: farmer.email,
    };
    const invoice = {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-00001',
      farmId: farm.id,
      farmerId: farmer.id,
      purpose: 'farm_registration' as const,
      lines: [{ description: 'Farm Reg', quantity: 1, unitAmountKes: 5000, totalKes: 5000 }],
      totalKes: 5000,
      paidKes: 5000,
      status: 'paid' as const,
      issuedAt: new Date().toISOString(),
      issuedBy: 'system',
      emailedTo: farmer.email,
      emailedAt: new Date().toISOString(),
    };

    const staffView = sanitizeFarmVerificationItemForUser(
      { farm, farmer, receipt, invoice },
      { role: 'staff' }
    );
    assert.equal(staffView.receipt?.amountKes, undefined);
    assert.equal((staffView.receipt as { paid?: boolean })?.paid, true);
    assert.equal(staffView.invoice?.totalKes, undefined);
    assert.equal(staffView.invoice?.paidKes, undefined);
    assert.equal((staffView.invoice as { paid?: boolean })?.paid, true);

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const privView = sanitizeFarmVerificationItemForUser(
        { farm, farmer, receipt, invoice },
        { role }
      );
      assert.equal(privView.receipt?.amountKes, 5000);
      assert.equal(privView.invoice?.totalKes, 5000);
    }

    const animal = { ...db.animals[0], firstPaymentAmount: 2500 };
    assert.equal(sanitizeAnimalForUser(animal, { role: 'staff' }).firstPaymentAmount, 0);
    assert.equal(sanitizeAnimalForUser(animal, { role: 'accountant' }).firstPaymentAmount, 2500);
  });

  it('normalizes legacy stored notifications idempotently and verifies visibility', () => {
    const db = createSeedDatabase();
    const farm = db.farms[0];
    db.notifications = [
      {
        id: 'n-legacy-staff',
        recipientRole: 'staff',
        recipientSpecialization: 'recording_officer',
        recipientUserId: 'u-staff-rec',
        title: 'Paid farm registration ready for verification',
        message: 'Menengai North Farm (Nakuru, Rift Valley) — KES 5,000 paid (STK-251634).',
        entityType: 'farm',
        entityId: farm.id,
        readBy: [],
        createdAt: new Date().toISOString(),
      },
    ];
    db.receipts.push({
      id: 'rct-legacy-1',
      receiptNumber: 'RCT-2026-00010',
      invoiceId: db.invoices[0]?.id ?? 'inv-legacy',
      paymentId: 'pay-legacy-1',
      farmId: farm.id,
      farmerName: 'Test Farmer',
      farmName: 'Menengai North Farm',
      amountKes: 5000,
      method: 'mpesa',
      reference: 'STK-251634',
      issuedAt: new Date().toISOString(),
      emailedTo: 'farmer@example.com',
    });

    const changedFirst = normalizeStoredNotificationsPrivacy(db);
    assert.equal(changedFirst, true);

    const staffRow = db.notifications.find((n) => n.id === 'n-legacy-staff')!;
    assert.equal(staffRow.message, 'Menengai North Farm (Nakuru, Rift Valley) — Paid (STK-251634).');

    const staffUser = db.users.find((u) => u.id === 'u-staff-rec')!;
    const staffVisible = db.notifications.filter((n) => canUserSeeNotification(n, staffUser));
    assert.ok(staffVisible.every((n) => !/KES\s*\d/i.test(n.title + ' ' + n.message)));

    for (const role of ['it_admin', 'ceo', 'accountant'] as const) {
      const privUser = db.users.find((u) => u.role === role)!;
      const privVisible = db.notifications.filter((n) => canUserSeeNotification(n, privUser));
      assert.ok(privVisible.some((n) => n.message.includes('KES 5,000')));
    }

    const changedSecond = normalizeStoredNotificationsPrivacy(db);
    assert.equal(changedSecond, false);
  });

  it('allows all staff specializations to see operational verification alerts while keeping milk/lab alerts specialization-scoped', () => {
    const db = createSeedDatabase();
    const milkStaff = db.users.find((u) => u.id === 'u-staff-milk')!;
    const labStaff = db.users.find((u) => u.id === 'u-staff-lab')!;
    const inspStaff = db.users.find((u) => u.id === 'u-staff-insp')!;
    const recStaff = db.users.find((u) => u.id === 'u-staff-rec')!;

    const farmPaidNotif = {
      id: 'n-op-farm-1',
      recipientRole: 'staff' as const,
      recipientSpecialization: 'recording_officer' as const,
      title: 'Paid — farm registration ready for verification',
      message: 'Highland Farm (Nakuru) — Paid (STK-1001).',
      entityType: 'farm',
      entityId: 'f-1',
      readBy: [],
      createdAt: new Date().toISOString(),
    };
    const birthNotif = {
      id: 'n-op-bn-1',
      recipientRole: 'staff' as const,
      recipientSpecialization: 'recording_officer' as const,
      title: 'New Boran Birth Notification (BN-2026-0001)',
      message: 'Calf Simba at Laikipia Ranch.',
      entityType: 'birth_notification',
      entityId: 'bn-1',
      readBy: [],
      createdAt: new Date().toISOString(),
    };
    const fieldVisitNotif = {
      id: 'n-op-vr-1',
      recipientRole: 'staff' as const,
      recipientSpecialization: 'inspector' as const,
      recipientUserId: inspStaff.id,
      title: 'Field visit assigned: Highland Farm',
      message: 'Boran Cow · Nakuru County',
      entityType: 'verification',
      entityId: 'vr-1',
      readBy: [],
      createdAt: new Date().toISOString(),
    };
    const milkLabNotif = {
      id: 'n-milk-lab-1',
      recipientRole: 'staff' as const,
      recipientSpecialization: 'lab_staff' as const,
      recipientUserId: labStaff.id,
      title: 'Lab results needed',
      message: 'Cow K26000001',
      entityType: 'milk_lab',
      entityId: 'm-1',
      readBy: [],
      createdAt: new Date().toISOString(),
    };

    for (const staffUser of [recStaff, milkStaff, labStaff, inspStaff]) {
      assert.equal(canUserSeeNotification(farmPaidNotif, staffUser), true);
      assert.equal(canUserSeeNotification(birthNotif, staffUser), true);
      assert.equal(canUserSeeNotification(fieldVisitNotif, staffUser), true);
    }

    assert.equal(canUserSeeNotification(milkLabNotif, labStaff), true);
    assert.equal(canUserSeeNotification(milkLabNotif, milkStaff), false);
    assert.equal(canUserSeeNotification(milkLabNotif, inspStaff), false);
  });
});

