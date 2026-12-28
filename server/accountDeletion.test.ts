import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeedDatabase } from './seed';
import { sanitizeUser } from './store';
import {
  canItAdminAccessUser,
  cancelFarmerDeletionRequest,
  filterUsersForViewer,
  processDueAccountDeletions,
  submitFarmerAccountDeletionRequest,
} from './accountDeletion';

test('IT Admin only sees staff and employees in the regular user list; CEO sees everyone', () => {
  const db = createSeedDatabase();
  const hasFarmerInSeed = db.users.some((u) => u.role === 'farmer');
  assert.equal(hasFarmerInSeed, true);

  const itAdminView = filterUsersForViewer(db.users, 'it_admin');
  assert.equal(itAdminView.some((u) => u.role === 'farmer'), false);
  assert.equal(itAdminView.length > 0, true);

  const ceoView = filterUsersForViewer(db.users, 'ceo');
  assert.equal(ceoView.some((u) => u.role === 'farmer'), true);
  assert.equal(ceoView.length, db.users.length);
});

test('Farmer becomes automatically visible to IT Admin only while a deletion request is pending', () => {
  const db = createSeedDatabase();
  const farmerUser = db.users.find((u) => u.role === 'farmer')!;
  const staffUser = db.users.find((u) => u.role === 'staff')!;

  assert.equal(canItAdminAccessUser(db, staffUser, false), true);
  assert.equal(canItAdminAccessUser(db, farmerUser, false), false);
  assert.equal(canItAdminAccessUser(db, farmerUser, true), false);

  // Must confirm with DELETE
  assert.throws(() =>
    submitFarmerAccountDeletionRequest(db, farmerUser, {
      reason: 'Closing farm',
      confirmation: 'wrong',
    })
  );

  // Non-farmers cannot use self-service farmer deletion
  assert.throws(() =>
    submitFarmerAccountDeletionRequest(db, staffUser, {
      reason: 'Leaving job',
      confirmation: 'DELETE',
    })
  );

  const req = submitFarmerAccountDeletionRequest(db, farmerUser, {
    reason: 'Retiring from farming',
    confirmation: 'DELETE',
    graceDays: 7,
  });
  assert.equal(req.status, 'pending');
  assert.equal(farmerUser.deletionStatus, 'pending');

  // Automatically visible to IT Admin via the deletion exception ONLY (still excluded from regular users list)
  assert.equal(canItAdminAccessUser(db, farmerUser, true), true);
  assert.equal(canItAdminAccessUser(db, farmerUser, false), false);
  assert.equal(
    filterUsersForViewer(db.users, 'it_admin').some((u) => u.id === farmerUser.id),
    false
  );

  // IT Admin and CEO automatically notified
  assert.equal(
    db.notifications.some(
      (n) => n.recipientRole === 'it_admin' && n.entityType === 'account_deletion' && n.entityId === req.id
    ),
    true
  );
  assert.equal(
    db.notifications.some(
      (n) => n.recipientRole === 'ceo' && n.entityType === 'account_deletion' && n.entityId === req.id
    ),
    true
  );

  // Duplicate pending request rejected
  assert.throws(() =>
    submitFarmerAccountDeletionRequest(db, farmerUser, {
      reason: 'Again',
      confirmation: 'DELETE',
    })
  );

  // Farmer cancels request -> IT Admin loses exception visibility automatically
  cancelFarmerDeletionRequest(db, sanitizeUser(farmerUser), req.id, 'Changed my mind');
  assert.equal(req.status, 'cancelled');
  assert.equal(canItAdminAccessUser(db, farmerUser, true), false);
});

test('Automated deletion scheduler anonymizes due farmer accounts while preserving stud book records', () => {
  const db = createSeedDatabase();
  const farmerUser = db.users.find((u) => u.role === 'farmer')!;
  const originalEmail = farmerUser.email;
  const animalsBefore = db.animals.length;
  const invoicesBefore = db.invoices.length;
  let revokedUserId: string | null = null;

  const requestedAt = new Date('2026-12-01T10:00:00.000Z');
  const req = submitFarmerAccountDeletionRequest(db, farmerUser, {
    reason: 'Sold farm',
    confirmation: 'DELETE',
    graceDays: 7,
    now: requestedAt,
  });

  // Before grace period elapses -> nothing processed
  const earlyCount = processDueAccountDeletions(
    db,
    (id) => {
      revokedUserId = id;
    },
    new Date('2026-12-05T10:00:00.000Z')
  );
  assert.equal(earlyCount, 0);
  assert.equal(req.status, 'pending');
  assert.equal(farmerUser.blocked, false);

  // After 7 days -> automatically completed & anonymized
  const dueCount = processDueAccountDeletions(
    db,
    (id) => {
      revokedUserId = id;
    },
    new Date('2026-12-08T10:01:00.000Z')
  );
  assert.equal(dueCount, 1);
  assert.equal(req.status, 'completed');
  assert.equal(req.processedBy, 'system:auto');
  assert.equal(farmerUser.blocked, true);
  assert.equal(farmerUser.active, false);
  assert.equal(farmerUser.deletionStatus, 'completed');
  assert.notEqual(farmerUser.email, originalEmail);
  assert.equal(farmerUser.email.endsWith('@removed.klba.local'), true);
  assert.equal(revokedUserId, farmerUser.id);

  // Historical stud book & accounting records stay intact
  assert.equal(db.animals.length, animalsBefore);
  assert.equal(db.invoices.length, invoicesBefore);
});
