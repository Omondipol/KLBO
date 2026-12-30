import crypto from 'node:crypto';
import type { KlbaDatabase } from './seed';
import type {
  Animal,
  Farm,
  Farmer,
  Invoice,
  NotificationItem,
  Receipt,
  User,
  UserRole,
} from '../src/domain/types';

export const PRIVILEGED_PAYMENT_NOTIFICATION_ROLES: readonly ('it_admin' | 'ceo' | 'accountant')[] = [
  'it_admin',
  'ceo',
  'accountant',
];

export function canUserSeeExactPaidAmounts(role: UserRole): boolean {
  return role === 'it_admin' || role === 'ceo' || role === 'accountant' || role === 'farmer';
}

export function canUserViewManagementAmountAlerts(role: UserRole): boolean {
  return role === 'it_admin' || role === 'ceo' || role === 'accountant';
}

/**
 * Strips monetary figures (KES / KSh / numbers paired with paid/billed/received/settled)
 * so staff only see "Paid" status and never exact paid amounts.
 */
export function redactPaymentAmountsForStaff(text: string): string {
  if (!text) return text;
  let out = String(text);

  // Specific phrase replacements first so grammar remains crisp
  out = out.replace(
    /\(\s*(?:KES|KSh|KSH)\s*[\d,]+(?:\.\d{1,2})?\s*(?:paid|settled|received|billed)?\s*\)/gi,
    '(Paid)'
  );
  out = out.replace(
    /\bpaid\s+(?:KES|KSh|KSH)\s*[\d,]+(?:\.\d{1,2})?/gi,
    'Paid'
  );
  out = out.replace(
    /\b(?:KES|KSh|KSH)\s*[\d,]+(?:\.\d{1,2})?\s*(?:paid|settled|received|credited|refunded)\b/gi,
    'Paid'
  );
  out = out.replace(
    /\b(?:received|settled|billed|credited|refunded)\s+(?:KES|KSh|KSH)\s*[\d,]+(?:\.\d{1,2})?/gi,
    'Paid'
  );
  out = out.replace(/\b(?:KES|KSh|KSH)\s*[\d,]+(?:\.\d{1,2})?/gi, 'Paid');

  // Collapse repeated "Paid" tokens caused by overlapping phrases (e.g. "Paid (Paid)" or "Paid paid")
  out = out.replace(/\bPaid\s*\(\s*Paid\s*\)/gi, 'Paid');
  out = out.replace(/\bPaid(?:\s+Paid)+\b/gi, 'Paid');
  out = out.replace(/Payment confirmed\s*[-–—:]\s*Paid\b/gi, 'Payment confirmed (Paid)');

  return out;
}

export function sanitizeNotificationForUser<T extends NotificationItem>(
  n: T,
  user: Pick<User, 'role'>
): T {
  if (user.role !== 'staff') return n;
  const cleanTitle = redactPaymentAmountsForStaff(n.title);
  const cleanMessage = redactPaymentAmountsForStaff(n.message);
  if (cleanTitle === n.title && cleanMessage === n.message) return n;
  return {
    ...n,
    title: cleanTitle,
    message: cleanMessage,
  };
}

export interface EmitPaymentNotificationOptions {
  entityType: string;
  entityId: string;
  amountKes: number;
  method: string;
  reference: string;
  createdAt: string;
  staffTitle: string;
  staffMessage: string;
  exactTitle: string;
  exactMessage: string;
  staffOfficers?: Pick<User, 'id'>[];
  staffSpecialization?: 'recording_officer' | 'inspector' | 'milk_recorder';
}

function makeNotifId(prefix = 'n'): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Emits payment confirmation notifications with strict role separation:
 * - Staff receive ONLY "Paid" / confirmation status with zero monetary amounts.
 * - IT Admin, CEO, and Accountant receive the exact figure paid.
 */
export function emitPaymentNotifications(
  draft: KlbaDatabase,
  opts: EmitPaymentNotificationOptions
): void {
  const safeStaffTitle = redactPaymentAmountsForStaff(opts.staffTitle);
  const safeStaffMessage = redactPaymentAmountsForStaff(opts.staffMessage);

  if (opts.staffOfficers && opts.staffOfficers.length > 0) {
    for (const officer of opts.staffOfficers) {
      draft.notifications.unshift({
        id: makeNotifId('n'),
        recipientRole: 'staff',
        recipientSpecialization: opts.staffSpecialization ?? 'recording_officer',
        recipientUserId: officer.id,
        title: safeStaffTitle,
        message: safeStaffMessage,
        entityType: opts.entityType,
        entityId: opts.entityId,
        readBy: [],
        createdAt: opts.createdAt,
      });
    }
  } else {
    draft.notifications.unshift({
      id: makeNotifId('n'),
      recipientRole: 'staff',
      recipientSpecialization: opts.staffSpecialization ?? 'recording_officer',
      title: safeStaffTitle,
      message: safeStaffMessage,
      entityType: opts.entityType,
      entityId: opts.entityId,
      readBy: [],
      createdAt: opts.createdAt,
    });
  }

  for (const role of PRIVILEGED_PAYMENT_NOTIFICATION_ROLES) {
    draft.notifications.unshift({
      id: makeNotifId('n'),
      recipientRole: role,
      title: opts.exactTitle,
      message: opts.exactMessage,
      entityType: opts.entityType,
      entityId: opts.entityId,
      readBy: [],
      createdAt: opts.createdAt,
    });
  }
}

export interface RedactedReceiptSummary {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  paymentId: string;
  farmId: string;
  herdNumber?: string | null;
  farmerName?: string;
  farmName?: string;
  method: Receipt['method'];
  reference: string;
  issuedAt: string;
  emailedTo: string;
  paid: true;
  amountKes?: number;
}

export interface RedactedInvoiceSummary {
  id: string;
  invoiceNumber: string;
  farmId: string;
  farmerId: string;
  purpose: Invoice['purpose'];
  status: Invoice['status'];
  issuedAt: string;
  paid: boolean;
  totalKes?: number;
  paidKes?: number;
}

export function sanitizeFarmVerificationItemForUser(
  item: {
    farm: Farm;
    farmer: Farmer | null;
    receipt: Receipt | null;
    invoice: Invoice | null;
  },
  user: Pick<User, 'role'>
): {
  farm: Farm;
  farmer: Farmer | null;
  receipt: Receipt | RedactedReceiptSummary | null;
  invoice: Invoice | RedactedInvoiceSummary | null;
} {
  if (user.role !== 'staff') return item;

  const redactedReceipt: RedactedReceiptSummary | null = item.receipt
    ? {
        id: item.receipt.id,
        receiptNumber: item.receipt.receiptNumber,
        invoiceId: item.receipt.invoiceId,
        paymentId: item.receipt.paymentId,
        farmId: item.receipt.farmId,
        herdNumber: item.receipt.herdNumber,
        farmerName: item.receipt.farmerName,
        farmName: item.receipt.farmName,
        method: item.receipt.method,
        reference: item.receipt.reference,
        issuedAt: item.receipt.issuedAt,
        emailedTo: item.receipt.emailedTo,
        paid: true,
      }
    : null;

  const redactedInvoice: RedactedInvoiceSummary | null = item.invoice
    ? {
        id: item.invoice.id,
        invoiceNumber: item.invoice.invoiceNumber,
        farmId: item.invoice.farmId,
        farmerId: item.invoice.farmerId,
        purpose: item.invoice.purpose,
        status: item.invoice.status,
        issuedAt: item.invoice.issuedAt,
        paid: item.invoice.status === 'paid' || item.invoice.status === 'credited',
      }
    : null;

  return {
    farm: item.farm,
    farmer: item.farmer,
    receipt: redactedReceipt,
    invoice: redactedInvoice,
  };
}

export function sanitizeAnimalForUser(animal: Animal, user: Pick<User, 'role'>): Animal {
  if (user.role !== 'staff') return animal;
  if (!animal.firstPaymentAmount) return animal;
  return {
    ...animal,
    firstPaymentAmount: 0,
  };
}

/**
 * Normalizes persisted notifications on DB hydration:
 * 1. Scrubs any currency amounts from legacy staff-targeted notifications -> "Paid".
 * 2. Backfills deterministic exact-amount payment notifications for IT Admin, CEO, and Accountant
 *    from completed receipts when not already present, without duplicating across restarts.
 */
export function normalizeStoredNotificationsPrivacy(draft: KlbaDatabase): boolean {
  let changed = false;

  for (const n of draft.notifications) {
    if (n.recipientRole === 'staff') {
      const cleanTitle = redactPaymentAmountsForStaff(n.title);
      const cleanMessage = redactPaymentAmountsForStaff(n.message);
      if (cleanTitle !== n.title || cleanMessage !== n.message) {
        n.title = cleanTitle;
        n.message = cleanMessage;
        changed = true;
      }
    }
  }

  for (const rct of draft.receipts) {
    const farm = draft.farms.find((f) => f.id === rct.farmId);
    const inv = draft.invoices.find((i) => i.id === rct.invoiceId);
    const entityType = inv?.animalId ? 'animal' : 'farm';
    const entityId = inv?.animalId ?? rct.farmId;
    const subjectLabel = inv?.animalName
      ? `${inv.animalName}${inv.kNumber ? ` (${inv.kNumber})` : ''}`
      : farm?.name ?? rct.farmName ?? 'Registered Farm';
    const countyLabel = farm?.county ? ` (${farm.county})` : '';
    const amountText = `KES ${Number(rct.amountKes || 0).toLocaleString()}`;
    const exactTitle =
      inv?.purpose === 'farm_registration'
        ? `Farm registration paid — ${amountText}`
        : `Payment received — ${amountText} (${rct.receiptNumber})`;
    const exactMessage = `${subjectLabel}${countyLabel} — ${amountText} paid via ${String(
      rct.method || 'mpesa'
    ).toUpperCase()} (${rct.reference}).`;

    for (const role of PRIVILEGED_PAYMENT_NOTIFICATION_ROLES) {
      const stableId = `n-paid-${role}-${rct.id}`;
      const alreadyExists = draft.notifications.some(
        (existing) =>
          existing.id === stableId ||
          (existing.recipientRole === role &&
            existing.entityType === entityType &&
            existing.entityId === entityId &&
            existing.message.includes(rct.reference) &&
            existing.message.includes('KES'))
      );
      if (!alreadyExists) {
        draft.notifications.unshift({
          id: stableId,
          recipientRole: role,
          title: exactTitle,
          message: exactMessage,
          entityType,
          entityId,
          readBy: [],
          createdAt: rct.issuedAt,
        });
        changed = true;
      }
    }
  }

  return changed;
}
