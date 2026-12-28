import crypto from 'node:crypto';
import type {
  AccountDeletionRequest,
  AccountDeletionStatus,
  NotificationItem,
  User,
  UserRole,
} from '../src/domain/types';
import type { KlbaDatabase, StoredUser } from './seed';
import { appendAudit, sanitizeUser } from './store';
import { recordChangeReview } from './adminExecutive';

export const DEFAULT_DELETION_GRACE_DAYS = 7;

export function ensureAccountDeletionConfig(db: KlbaDatabase): void {
  if (!Array.isArray(db.accountDeletionRequests)) {
    db.accountDeletionRequests = [];
  }
}

export function isEmployeeRole(role: UserRole): boolean {
  return role !== 'farmer';
}

export function hasActiveDeletionRequest(
  db: KlbaDatabase,
  userId: string
): boolean {
  ensureAccountDeletionConfig(db);
  return db.accountDeletionRequests.some(
    (r) => r.userId === userId && r.status === 'pending'
  );
}

/**
 * Enforce strict visibility rules:
 * - IT Admin sees ONLY staff and employees in the regular Users list (never farmers).
 * - CEO retains full visibility.
 */
export function filterUsersForViewer(
  users: StoredUser[],
  viewerRole: UserRole
): User[] {
  const list = viewerRole === 'it_admin'
    ? users.filter((u) => isEmployeeRole(u.role))
    : users;
  return list.map(sanitizeUser);
}

export function canItAdminAccessUser(
  db: KlbaDatabase,
  target: StoredUser,
  allowDeletionException = false
): boolean {
  if (isEmployeeRole(target.role)) return true;
  if (allowDeletionException) {
    return hasActiveDeletionRequest(db, target.id);
  }
  return false;
}

function makeDeletionId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function pushNotification(
  draft: KlbaDatabase,
  input: Omit<NotificationItem, 'id' | 'readBy' | 'createdAt'>
): void {
  draft.notifications.unshift({
    id: makeDeletionId('ntf'),
    ...input,
    readBy: [],
    createdAt: new Date().toISOString(),
  });
}

export interface SubmitDeletionInput {
  reason: string;
  confirmation: string;
  graceDays?: number;
  now?: Date;
}

export function submitFarmerAccountDeletionRequest(
  draft: KlbaDatabase,
  actor: StoredUser,
  input: SubmitDeletionInput
): AccountDeletionRequest {
  ensureAccountDeletionConfig(draft);
  if (actor.role !== 'farmer') {
    throw new Error('Only farmer accounts can submit self-service deletion requests.');
  }
  if (String(input.confirmation || '').trim().toUpperCase() !== 'DELETE') {
    throw new Error('Type DELETE in uppercase to confirm your account deletion request.');
  }
  const existing = draft.accountDeletionRequests.find(
    (r) => r.userId === actor.id && r.status === 'pending'
  );
  if (existing) {
    throw new Error('You already have a pending account deletion request.');
  }

  const nowDate = input.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const graceDays =
    typeof input.graceDays === 'number' && input.graceDays >= 0
      ? input.graceDays
      : DEFAULT_DELETION_GRACE_DAYS;
  const scheduledFor = new Date(nowDate.getTime() + graceDays * 86_400_000).toISOString();

  const storedUser = draft.users.find((u) => u.id === actor.id);
  if (!storedUser) {
    throw new Error('User account not found.');
  }

  const farmer = draft.farmers.find((f) => f.userId === actor.id);
  const ownedFarms = farmer
    ? draft.farms.filter((fm) => fm.farmerId === farmer.id)
    : [];
  const farmIds = new Set(ownedFarms.map((fm) => fm.id));
  const animalCount = draft.animals.filter((a) => farmIds.has(a.farmId)).length;
  const unpaidInvoiceCount = draft.invoices.filter((inv) => {
    if (!farmIds.has(inv.farmId) || inv.coveredByBatchInvoiceId) return false;
    if (inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'credited' || inv.status === 'reversed') {
      return false;
    }
    const remaining = inv.totalKes - inv.paidKes - (inv.creditedKes ?? 0);
    return remaining > 0;
  }).length;

  const request: AccountDeletionRequest = {
    id: makeDeletionId('adr'),
    userId: storedUser.id,
    farmerId: farmer?.id,
    userName: storedUser.name,
    userEmail: storedUser.email,
    userPhone: storedUser.phone,
    userRegion: farmer?.county || storedUser.region,
    userRole: storedUser.role,
    reason: String(input.reason || '').trim() || 'No reason provided.',
    status: 'pending',
    requestedAt: nowIso,
    scheduledFor,
    farmCount: ownedFarms.length,
    animalCount,
    unpaidInvoiceCount,
  };

  draft.accountDeletionRequests.unshift(request);
  storedUser.deletionRequestedAt = nowIso;
  storedUser.deletionStatus = 'pending';
  storedUser.deletionScheduledFor = scheduledFor;

  // Automatically notify IT Admin so the farmer becomes immediately visible in the deletion queue
  pushNotification(draft, {
    recipientRole: 'it_admin',
    title: 'Farmer account deletion requested',
    message: `${storedUser.name} (${storedUser.email}) requested account deletion. Automatically scheduled for ${scheduledFor.slice(0, 10)}.`,
    entityType: 'account_deletion',
    entityId: request.id,
  });

  // Also alert CEO for high-risk account activity
  pushNotification(draft, {
    recipientRole: 'ceo',
    title: 'High-risk: Farmer account deletion requested',
    message: `${storedUser.name} submitted an automated account deletion request (${ownedFarms.length} farm(s), ${animalCount} animal(s)).`,
    entityType: 'account_deletion',
    entityId: request.id,
  });

  // Queue outbound email notice to IT Admin & farmer
  draft.outboundMessages.unshift({
    id: makeDeletionId('msg'),
    channel: 'email',
    to: storedUser.email,
    subject: 'KLBA Account Deletion Request Received',
    body: `Dear ${storedUser.name},\n\nYour request to delete your KLBA account was received on ${nowIso.slice(0, 10)}. Unless you cancel it before ${scheduledFor.slice(0, 10)}, your account will be automatically deactivated and your personal login details removed. Issued certificates, receipts, and stud book histories remain archived for compliance.\n\nKenya Livestock Breeders Association`,
    status: 'queued',
    createdAt: nowIso,
  });

  recordChangeReview(draft, sanitizeUser(storedUser), {
    entityType: 'user',
    entityId: storedUser.id,
    summary: `Farmer requested automated account deletion: ${storedUser.name} (${storedUser.email})`,
    oldValue: { deletionStatus: null, active: !storedUser.blocked },
    newValue: {
      deletionStatus: 'pending',
      scheduledFor,
      reason: request.reason,
    },
    riskLevel: 'high',
  });

  appendAudit(
    draft,
    sanitizeUser(storedUser),
    'ACCOUNT_DELETION_REQUESTED',
    'users',
    storedUser.id,
    { deletionStatus: null },
    {
      requestId: request.id,
      reason: request.reason,
      scheduledFor,
      farmCount: ownedFarms.length,
      animalCount,
      unpaidInvoiceCount,
    }
  );

  return request;
}

export function cancelFarmerDeletionRequest(
  draft: KlbaDatabase,
  actor: User,
  requestId: string,
  reason: string,
  revokeSessionsFn?: (userId: string) => void
): AccountDeletionRequest {
  ensureAccountDeletionConfig(draft);
  const req = draft.accountDeletionRequests.find((r) => r.id === requestId);
  if (!req) {
    throw new Error('Deletion request not found.');
  }
  if (req.status !== 'pending') {
    throw new Error(`This deletion request is already ${req.status}.`);
  }
  if (actor.role === 'farmer' && req.userId !== actor.id) {
    throw new Error('You can only cancel your own deletion request.');
  }
  void revokeSessionsFn;

  const nowIso = new Date().toISOString();
  req.status = 'cancelled';
  req.cancelledAt = nowIso;
  req.cancelledBy = actor.id;
  req.cancelledByName = actor.name;
  req.cancellationReason =
    String(reason || '').trim() ||
    (actor.role === 'farmer' ? 'Cancelled by farmer.' : `Cancelled by ${actor.name}.`);

  const target = draft.users.find((u) => u.id === req.userId);
  if (target) {
    target.deletionStatus = 'cancelled';
    target.deletionScheduledFor = null;
  }

  pushNotification(draft, {
    recipientRole: 'farmer',
    recipientUserId: req.userId,
    title: 'Account deletion request cancelled',
    message: `Your account deletion request was cancelled (${req.cancellationReason}). Your account remains active.`,
    entityType: 'account_deletion',
    entityId: req.id,
  });

  if (actor.role === 'farmer') {
    pushNotification(draft, {
      recipientRole: 'it_admin',
      title: 'Farmer cancelled deletion request',
      message: `${req.userName} cancelled their pending account deletion request.`,
      entityType: 'account_deletion',
      entityId: req.id,
    });
  }

  appendAudit(
    draft,
    actor,
    'ACCOUNT_DELETION_CANCELLED',
    'users',
    req.userId,
    { status: 'pending', requestId: req.id },
    { status: 'cancelled', reason: req.cancellationReason }
  );

  return req;
}

export function completeAccountDeletion(
  draft: KlbaDatabase,
  requestId: string,
  processedBy: { id: string; name: string; role: UserRole },
  revokeSessionsFn?: (userId: string) => void,
  now: Date = new Date()
): AccountDeletionRequest {
  ensureAccountDeletionConfig(draft);
  const req = draft.accountDeletionRequests.find((r) => r.id === requestId);
  if (!req) {
    throw new Error('Deletion request not found.');
  }
  if (req.status !== 'pending') {
    throw new Error(`This deletion request is already ${req.status}.`);
  }

  const nowIso = now.toISOString();
  const target = draft.users.find((u) => u.id === req.userId);
  const oldSnapshot = target
    ? {
        name: target.name,
        email: target.email,
        blocked: target.blocked,
        active: !target.blocked,
      }
    : null;

  if (target) {
    const anonymizedEmail = `deleted-${target.id}@removed.klba.local`;
    target.name = 'Deleted Farmer Account';
    target.email = anonymizedEmail;
    target.phone = '';
    target.blocked = true;
    target.active = false;
    target.deletionStatus = 'completed';
    target.deletionScheduledFor = null;
    target.deletedAt = nowIso;
    target.passwordHash = `deleted:${crypto.randomBytes(24).toString('hex')}`;
    target.totpSecret = undefined;
    target.pendingTotpSecret = undefined;
    target.twoFactorEnabled = false;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
    revokeSessionsFn?.(target.id);
  }

  // Also anonymize PII on farmer profile while preserving historical stud book links
  const farmer = draft.farmers.find((f) => f.userId === req.userId);
  if (farmer) {
    farmer.fullName = 'Deleted Farmer Account';
    farmer.email = target?.email ?? `deleted-${req.userId}@removed.klba.local`;
    farmer.phone = '';
    farmer.nationalIdOrReg = 'REMOVED';
  }

  req.status = 'completed';
  req.completedAt = nowIso;
  req.anonymizedAt = nowIso;
  req.processedBy = processedBy.id;
  req.processedByName = processedBy.name;

  pushNotification(draft, {
    recipientRole: 'it_admin',
    title: 'Account deletion completed',
    message: `Deletion request ${req.id} (${req.userName}) was completed automatically by ${processedBy.name}. Personal login details removed; stud book records preserved.`,
    entityType: 'account_deletion',
    entityId: req.id,
  });

  pushNotification(draft, {
    recipientRole: 'ceo',
    title: 'High-risk: Account deletion completed',
    message: `Farmer account ${req.userName} was permanently deactivated and anonymized by ${processedBy.name}.`,
    entityType: 'account_deletion',
    entityId: req.id,
  });

  appendAudit(
    draft,
    {
      id: processedBy.id,
      name: processedBy.name,
      role: processedBy.role,
    },
    'ACCOUNT_DELETION_COMPLETED',
    'users',
    req.userId,
    oldSnapshot,
    {
      requestId: req.id,
      processedBy: processedBy.id,
      processedByName: processedBy.name,
      deletedAt: nowIso,
      status: 'completed',
    }
  );

  return req;
}

/**
 * Automatically completes any pending farmer deletion requests whose grace period has elapsed.
 * Safe and idempotent to call on startup, on a timer, and on read.
 */
export function processDueAccountDeletions(
  draft: KlbaDatabase,
  revokeSessionsFn?: (userId: string) => void,
  now: Date = new Date()
): number {
  ensureAccountDeletionConfig(draft);
  const nowMs = now.getTime();
  const due = draft.accountDeletionRequests.filter(
    (r) =>
      r.status === 'pending' &&
      new Date(r.scheduledFor).getTime() <= nowMs
  );
  for (const req of due) {
    completeAccountDeletion(
      draft,
      req.id,
      { id: 'system:auto', name: 'Automated Deletion Scheduler', role: 'it_admin' },
      revokeSessionsFn,
      now
    );
  }
  return due.length;
}

export function listAccountDeletionRequests(
  db: KlbaDatabase,
  statusFilter?: string
): AccountDeletionRequest[] {
  ensureAccountDeletionConfig(db);
  const normalized = (statusFilter || 'all').toLowerCase() as AccountDeletionStatus | 'all';
  return db.accountDeletionRequests
    .filter((r) => (normalized === 'all' ? true : r.status === normalized))
    .slice()
    .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
}
