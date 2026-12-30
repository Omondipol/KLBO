import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from './seed';
import {
  buildPrebuiltReport,
  buildWorkerProfile,
  computeCeoDashboard,
  computeWorkerPerformance,
  ensureNotificationRules,
  recordChangeReview,
  reportToCsv,
  reportToPdfBuffer,
  rollbackChangeReview,
  type PrebuiltReportKey,
} from './adminExecutive';

test('High-risk changes notify CEO and rollback reverts settings without altering issued records', () => {
  const db = createSeedDatabase();
  const itAdmin = { id: 'u-it-1', name: 'IT Admin', role: 'it_admin' as const };
  const ceo = { id: 'u-ceo-1', name: 'KLBA CEO', role: 'ceo' as const };

  // Record a high-risk class rule change
  const originalRule = db.classRules.find((r) => r.active)!;
  const oldResulting = originalRule.resultingClass;
  const newResulting: typeof oldResulting =
    oldResulting === 'Pedigree' ? 'Purebred' : 'Pedigree';
  const changedRule = {
    ...originalRule,
    id: 'cr-new-test',
    resultingClass: newResulting,
    version: originalRule.version + 1,
    active: true,
  };
  originalRule.active = false;
  db.classRules.unshift(changedRule);

  // Snapshot an already-issued invoice and verified animal
  const issuedInvoice = db.invoices[0];
  const origInvoiceTotal = issuedInvoice.totalKes;

  const rev = recordChangeReview(db, itAdmin, {
    entityType: 'class_rule',
    entityId: changedRule.id,
    summary: `Rule changed ${oldResulting} -> ${newResulting}`,
    oldValue: { resultingClass: oldResulting, version: originalRule.version },
    newValue: { resultingClass: newResulting, version: changedRule.version },
    riskLevel: 'high',
  });

  assert.equal(rev.riskLevel, 'high');
  assert.equal(rev.status, 'pending');
  assert.ok(
    db.notifications.some(
      (n) => n.recipientRole === 'ceo' && n.entityType === 'change_review' && n.entityId === rev.id
    ),
    'CEO should receive an alert for high-risk changes'
  );

  // CEO rolls back with required reason
  const rb = rollbackChangeReview(db, ceo, rev.id, 'Unapproved rule modification');
  assert.equal(rb.review.status, 'rolled_back');
  assert.equal(rb.review.reviewNote, 'Unapproved rule modification');
  assert.equal(db.classRules[0].resultingClass, oldResulting);
  assert.equal(db.classRules[0].active, true);
  assert.equal(issuedInvoice.totalKes, origInvoiceTotal, 'Issued invoice must not change');

  // Price change rollback preserves already-issued invoices
  const fee = db.feeSchedule[0];
  const oldFeeAmt = fee.amountKes;
  fee.amountKes = oldFeeAmt + 5000;
  const priceRev = recordChangeReview(db, itAdmin, {
    entityType: 'price',
    entityId: fee.id,
    summary: 'Price increased',
    oldValue: { amountKes: oldFeeAmt },
    newValue: { amountKes: fee.amountKes },
    riskLevel: 'high',
  });
  rollbackChangeReview(db, ceo, priceRev.id, 'Revert price hike');
  assert.equal(db.feeSchedule[0].amountKes, oldFeeAmt);
  assert.equal(issuedInvoice.totalKes, origInvoiceTotal, 'Already-issued invoice stays at original price');

  // Notification rules default & rollback
  const rules = ensureNotificationRules(db);
  assert.ok(rules.length >= 4);
  const oldRulesSnapshot = rules.map((r) => ({ ...r }));
  db.settings.notificationRules = rules.map((r, i) => (i === 0 ? { ...r, enabled: false } : r));
  const notifRev = recordChangeReview(db, itAdmin, {
    entityType: 'notification_rules',
    entityId: 'notification_rules',
    summary: 'Disabled role alert',
    oldValue: { rules: oldRulesSnapshot },
    newValue: { rules: db.settings.notificationRules },
    riskLevel: 'high',
  });
  rollbackChangeReview(db, ceo, notifRev.id, 'Keep role alerts enabled');
  assert.equal(db.settings.notificationRules![0].enabled, true);

  // System setting rollback preserves dataSaverDefault
  const prevSaver = Boolean(db.settings.dataSaverDefault);
  db.settings.dataSaverDefault = !prevSaver;
  const setRev = recordChangeReview(db, itAdmin, {
    entityType: 'setting',
    entityId: 'system_settings',
    summary: 'Toggled data saver',
    oldValue: { minLactationVerifiedRecords: 5, syncIntervalSeconds: 8, dataSaverDefault: prevSaver },
    newValue: { minLactationVerifiedRecords: 5, syncIntervalSeconds: 8, dataSaverDefault: !prevSaver },
  });
  rollbackChangeReview(db, ceo, setRev.id, 'Restore default data saver');
  assert.equal(db.settings.dataSaverDefault, prevSaver);
});

test('CEO dashboard computes cards, splits, top regions, trends, and worker activity', () => {
  const db = createSeedDatabase();
  const dash = computeCeoDashboard(db);
  assert.equal(dash.cards.totalFarms, db.farms.length);
  assert.equal(dash.cards.totalAnimals, db.animals.length);
  assert.equal(dash.verificationSplit.length, 3);
  assert.equal(dash.revenueSplit.length, 2);
  assert.ok(dash.topRegions.length > 0);
  assert.ok(dash.workerActivity.length > 0);
});

test('Worker performance filters by role/region/date and builds action timeline', () => {
  const db = createSeedDatabase();
  const all = computeWorkerPerformance(db);
  assert.ok(all.workers.length > 0);
  assert.ok(all.roles.length > 0);

  const staffOnly = computeWorkerPerformance(db, { role: 'staff' });
  assert.ok(staffOnly.workers.every((w) => w.role === 'staff'));

  const target = all.workers[0];
  db.auditLog.push({
    id: 'al-wk-test',
    timestamp: new Date().toISOString(),
    actorId: target.userId,
    actorName: target.name,
    actorRole: target.role,
    action: 'TEST_WORKER_ACTION',
    entityType: 'animals',
    entityId: 'an-1',
    oldValue: null,
    newValue: { ok: true },
  });

  const profile = buildWorkerProfile(db, target.userId);
  assert.ok(profile);
  assert.ok(profile.timeline.some((a) => a.action === 'TEST_WORKER_ACTION'));
  assert.ok(profile.metric.qualityScorePct >= 0 && profile.metric.qualityScorePct <= 100);
});

test('All 6 prebuilt reports generate UTF-8 BOM CSV and valid PDF buffers', async () => {
  const db = createSeedDatabase();
  const keys: PrebuiltReportKey[] = [
    'registrations',
    'revenue',
    'unpaid-invoices',
    'milk-by-farm',
    'staff-performance',
    'audit-trail',
  ];

  for (const key of keys) {
    const report = buildPrebuiltReport(db, key);
    assert.ok(report.headers.length > 0, `Report ${key} should have headers`);
    const csv = reportToCsv(report);
    assert.ok(csv.startsWith('\uFEFF'), `Report ${key} CSV should start with UTF-8 BOM`);
    const pdf = await reportToPdfBuffer(report);
    assert.ok(pdf.length > 400, `Report ${key} PDF should not be empty`);
    assert.equal(pdf.subarray(0, 5).toString('utf8'), '%PDF-');
  }
});
