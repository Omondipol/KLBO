import crypto from 'node:crypto';
import type { KlbaDatabase } from './seed';
import { appendAudit } from './store';
import { escapeCsvCell } from './authSecurity';
import { emitPaymentNotifications } from './notificationsPrivacy';
import {
  calculateUpgradeFee,
  formatCreditNoteNumber,
  formatInvoiceNumber,
  formatReceiptNumber,
} from '../src/domain/classRules';
import type {
  Animal,
  AnimalClass,
  AuditLogEntry,
  CreditNote,
  FeeCategory,
  FeeScheduleItem,
  Invoice,
  Payment,
  Receipt,
  User,
} from '../src/domain/types';

function makeAccId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export const ACCOUNTS_AUDIT_TABLES = new Set([
  'accounts',
  'fee_schedule',
  'invoice',
  'invoices',
  'payment',
  'payments',
  'receipt',
  'receipts',
  'credit_note',
  'credit_notes',
  'certificate_release',
]);

export function isAccountsAuditEntry(entry: AuditLogEntry): boolean {
  const tbl = (entry.table ?? entry.entityType ?? '').toLowerCase();
  if (ACCOUNTS_AUDIT_TABLES.has(tbl)) return true;
  const act = (entry.action ?? '').toUpperCase();
  return (
    act.includes('INVOICE') ||
    act.includes('PAYMENT') ||
    act.includes('RECEIPT') ||
    act.includes('CREDIT_NOTE') ||
    act.includes('FEE') ||
    act.includes('CERTIFICATE_RELEASE') ||
    act.includes('ACCOUNTS_')
  );
}

export function isInvoiceOutstanding(inv: Invoice): boolean {
  if (inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'credited') {
    return false;
  }
  const balance = inv.totalKes - inv.paidKes - (inv.creditedKes ?? 0);
  return balance > 0;
}

export function getInvoiceBalanceKes(inv: Invoice): number {
  return Math.max(0, Math.round(inv.totalKes - inv.paidKes - (inv.creditedKes ?? 0)));
}

export function isInvoiceOverdue(inv: Invoice, asOfIso = new Date().toISOString()): boolean {
  if (!isInvoiceOutstanding(inv)) return false;
  if (!inv.dueDate) return false;
  return new Date(inv.dueDate).getTime() < new Date(asOfIso).getTime();
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

/**
 * Backfills price-table history columns, default extra fee categories,
 * invoice due dates/line metadata, and animal certificateReleased payment lock flags.
 */
export function ensureAccountsConfig(draft: KlbaDatabase): void {
  const nowIso = new Date().toISOString();

  // Ensure every fee schedule row carries breedGroup, validFrom, validTo, active
  for (const fee of draft.feeSchedule) {
    if (!fee.breedGroup) fee.breedGroup = 'ALL';
    if (!fee.validFrom) fee.validFrom = fee.updatedAt || nowIso;
    if (fee.validTo === undefined) fee.validTo = null;
    if (fee.active === undefined) fee.active = fee.validTo === null;
  }

  // Ensure default rows exist for upgrade_difference, lactation_certificate, transfer
  const defaultExtras: Omit<FeeScheduleItem, 'updatedAt' | 'updatedBy'>[] = [
    {
      id: 'fee-upgrade-diff',
      code: 'ANM-UPG',
      label: 'Class Upgrade Difference (Base Fee)',
      category: 'upgrade_difference',
      breedGroup: 'ALL',
      purpose: 'all',
      amountKes: 1000,
      validFrom: nowIso,
      validTo: null,
      active: true,
    },
    {
      id: 'fee-lact-cert',
      code: 'LAC-CERT',
      label: 'Lactation Certificate Fee',
      category: 'lactation_certificate',
      breedGroup: 'ALL',
      purpose: 'dairy',
      amountKes: 1000,
      validFrom: nowIso,
      validTo: null,
      active: true,
    },
    {
      id: 'fee-transfer',
      code: 'ANM-TRF',
      label: 'Animal Ownership Transfer Fee',
      category: 'transfer',
      breedGroup: 'ALL',
      purpose: 'all',
      amountKes: 1500,
      validFrom: nowIso,
      validTo: null,
      active: true,
    },
  ];
  for (const extra of defaultExtras) {
    if (!draft.feeSchedule.some((f) => f.category === extra.category)) {
      draft.feeSchedule.push({
        ...extra,
        updatedAt: nowIso,
        updatedBy: 'u-accountant',
      });
    }
  }

  // Normalize invoice dueDate, creditedKes, and animal line metadata
  const animalById = new Map(draft.animals.map((a) => [a.id, a]));
  const farmerById = new Map(draft.farmers.map((f) => [f.id, f]));
  for (const inv of draft.invoices) {
    if (!inv.dueDate) inv.dueDate = addDaysIso(inv.issuedAt, 30);
    if (inv.creditedKes === undefined) {
      inv.creditedKes = draft.creditNotes
        .filter((cn) => cn.invoiceId === inv.id)
        .reduce((sum, cn) => sum + cn.amountKes, 0);
    }
    const animal = inv.animalId ? animalById.get(inv.animalId) : undefined;
    const farmer = farmerById.get(inv.farmerId);
    if (animal && !inv.animalName) inv.animalName = animal.name;
    if (animal && inv.kNumber === undefined) inv.kNumber = animal.kNumber;
    if (farmer && !inv.farmerName) inv.farmerName = farmer.fullName;
    if (animal && inv.lines) {
      for (const line of inv.lines) {
        if (!line.animalName) line.animalName = animal.name;
        if (line.kNumber === undefined) line.kNumber = animal.kNumber;
        if (!line.animalClass) line.animalClass = inv.animalClass ?? animal.animalClass;
      }
    }
  }

  // Backfill payment lock flag on animals
  for (const animal of draft.animals) {
    if (animal.certificateReleased === undefined) {
      const regInvoices = draft.invoices.filter(
        (i) => i.animalId === animal.id && i.purpose === 'animal_registration'
      );
      if (regInvoices.length > 0) {
        animal.certificateReleased = regInvoices.every(
          (i) => i.status === 'paid' || i.status === 'credited'
        );
      } else {
        animal.certificateReleased = false;
      }
    }
  }
}

/**
 * Resolves the currently active price row for a category / breedGroup / animalClass.
 * Respects validFrom / validTo date window and ignores inactive historical rows.
 */
export function resolveActiveFee(
  feeSchedule: ReadonlyArray<FeeScheduleItem>,
  query: {
    category: FeeCategory;
    breedGroup?: string;
    animalClass?: AnimalClass;
    asOfDate?: string;
  }
): FeeScheduleItem | null {
  const asOfMs = query.asOfDate ? new Date(query.asOfDate).getTime() : Date.now();
  const groupNorm = (query.breedGroup || 'ALL').trim().toUpperCase();

  const candidates = feeSchedule.filter((f) => {
    if (f.category !== query.category) return false;
    if (f.active === false) return false;
    if (f.validFrom && new Date(f.validFrom).getTime() > asOfMs) return false;
    if (f.validTo && new Date(f.validTo).getTime() <= asOfMs) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  const exactMatch = candidates.find(
    (f) =>
      (f.breedGroup || 'ALL').toUpperCase() === groupNorm &&
      (query.animalClass ? f.animalClass === query.animalClass : true)
  );
  if (exactMatch) return exactMatch;

  const classMatch = query.animalClass
    ? candidates.find(
        (f) =>
          (f.breedGroup || 'ALL').toUpperCase() === 'ALL' && f.animalClass === query.animalClass
      )
    : undefined;
  if (classMatch) return classMatch;

  const groupMatch = candidates.find(
    (f) => (f.breedGroup || 'ALL').toUpperCase() === groupNorm && !f.animalClass
  );
  if (groupMatch) return groupMatch;

  return candidates.find((f) => (f.breedGroup || 'ALL').toUpperCase() === 'ALL') ?? candidates[0];
}

/**
 * Updates a price table entry while preserving history:
 * closes the old row (validTo = now, active = false) and inserts a new active row.
 */
export function updatePriceWithHistory(
  draft: KlbaDatabase,
  itemId: string,
  payload: {
    amountKes: number;
    label?: string;
    breedGroup?: string;
    animalClass?: AnimalClass;
    validFrom?: string;
  },
  actor: Pick<User, 'id' | 'name' | 'role'>
): { oldItem: FeeScheduleItem; newItem: FeeScheduleItem } {
  const oldItem = draft.feeSchedule.find((f) => f.id === itemId);
  if (!oldItem) throw new Error('Price item not found.');
  if (oldItem.active === false) {
    throw new Error('Historical price rows cannot be edited. Update the active price row instead.');
  }
  const amountKes = Math.round(Number(payload.amountKes));
  if (!Number.isFinite(amountKes) || amountKes < 0) {
    throw new Error('Valid non-negative amount in KES is required.');
  }
  const nowIso = new Date().toISOString();
  const validFrom = payload.validFrom ? new Date(payload.validFrom).toISOString() : nowIso;

  // Preserve historical row untouched except closing validity window
  oldItem.validTo = nowIso;
  oldItem.active = false;
  oldItem.updatedAt = nowIso;
  oldItem.updatedBy = actor.id;

  const newItem: FeeScheduleItem = {
    id: makeAccId('fee'),
    code: oldItem.code,
    label: String(payload.label || oldItem.label).trim(),
    category: oldItem.category,
    breedGroup: String(payload.breedGroup || oldItem.breedGroup || 'ALL').trim().toUpperCase(),
    purpose: oldItem.purpose ?? 'all',
    animalClass: payload.animalClass ?? oldItem.animalClass,
    amountKes,
    validFrom,
    validTo: null,
    active: true,
    updatedAt: nowIso,
    updatedBy: actor.id,
  };
  oldItem.replacedById = newItem.id;
  draft.feeSchedule.unshift(newItem);

  if (newItem.category === 'farm_registration') {
    draft.settings.farmRegistrationFeeKes = amountKes;
  }

  appendAudit(
    draft,
    actor,
    'FEE_PRICE_REPLACED',
    'fee_schedule',
    newItem.id,
    {
      previousId: oldItem.id,
      amountKes: oldItem.amountKes,
      validFrom: oldItem.validFrom,
      validTo: oldItem.validTo,
    },
    {
      code: newItem.code,
      label: newItem.label,
      category: newItem.category,
      breedGroup: newItem.breedGroup,
      animalClass: newItem.animalClass ?? null,
      amountKes: newItem.amountKes,
      validFrom: newItem.validFrom,
    }
  );

  return { oldItem, newItem };
}

export function createPriceItem(
  draft: KlbaDatabase,
  payload: {
    code: string;
    label: string;
    category: FeeCategory;
    breedGroup?: string;
    animalClass?: AnimalClass;
    amountKes: number;
    validFrom?: string;
  },
  actor: Pick<User, 'id' | 'name' | 'role'>
): FeeScheduleItem {
  const validCategories: FeeCategory[] = [
    'farm_registration',
    'animal_registration',
    'upgrade_difference',
    'lactation_certificate',
    'transfer',
  ];
  if (!validCategories.includes(payload.category)) {
    throw new Error('Invalid price category.');
  }
  const amountKes = Math.round(Number(payload.amountKes));
  if (!Number.isFinite(amountKes) || amountKes < 0) {
    throw new Error('Valid non-negative amount in KES is required.');
  }
  const label = String(payload.label || '').trim();
  if (!label) throw new Error('Item label is required.');
  const code = String(payload.code || payload.category.toUpperCase()).trim().toUpperCase();
  const breedGroup = String(payload.breedGroup || 'ALL').trim().toUpperCase();
  const nowIso = new Date().toISOString();

  // Close any existing active row matching the exact same tuple so history is preserved
  const existing = draft.feeSchedule.filter(
    (f) =>
      f.active !== false &&
      f.category === payload.category &&
      (f.breedGroup || 'ALL').toUpperCase() === breedGroup &&
      (f.animalClass ?? null) === (payload.animalClass ?? null)
  );
  for (const old of existing) {
    old.validTo = nowIso;
    old.active = false;
  }

  const item: FeeScheduleItem = {
    id: makeAccId('fee'),
    code,
    label,
    category: payload.category,
    breedGroup,
    purpose: 'all',
    animalClass: payload.animalClass,
    amountKes,
    validFrom: payload.validFrom ? new Date(payload.validFrom).toISOString() : nowIso,
    validTo: null,
    active: true,
    updatedAt: nowIso,
    updatedBy: actor.id,
  };
  draft.feeSchedule.unshift(item);

  if (item.category === 'farm_registration') {
    draft.settings.farmRegistrationFeeKes = amountKes;
  }

  appendAudit(draft, actor, 'FEE_PRICE_CREATED', 'fee_schedule', item.id, null, {
    code: item.code,
    label: item.label,
    category: item.category,
    breedGroup: item.breedGroup,
    animalClass: item.animalClass ?? null,
    amountKes: item.amountKes,
  });

  return item;
}

/**
 * Computes and issues an upgrade invoice if (newClassFee - firstPaymentAmount) > 0.
 * Returns null if the difference is zero or negative (no invoice created).
 */
export function createUpgradeInvoiceIfDue(
  draft: KlbaDatabase,
  params: {
    animal: Animal;
    previousClass: AnimalClass;
    newClass: AnimalClass;
    breedGroup?: string;
    breedCode?: string;
    actor: Pick<User, 'id' | 'name' | 'role'>;
    nowIso?: string;
  }
): Invoice | null {
  const { animal, previousClass, newClass, breedGroup, breedCode, actor } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  const newClassFeeItem = resolveActiveFee(draft.feeSchedule, {
    category: 'animal_registration',
    breedGroup,
    animalClass: newClass,
  });
  const newClassFeeKes = newClassFeeItem?.amountKes ?? 0;
  const firstPaid = Number(animal.firstPaymentAmount ?? 0);

  const calc = calculateUpgradeFee(newClassFeeKes, firstPaid);
  if (!calc.issueInvoice || calc.amountKes <= 0) {
    return null;
  }

  const farm = draft.farms.find((f) => f.id === animal.farmId);
  const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  if (!farm || !farmer) return null;

  draft.numberCounters.invoiceSeq += 1;
  const invoiceNumber = formatInvoiceNumber(draft.numberCounters.invoiceSeq, new Date(nowIso).getFullYear());
  const invoice: Invoice = {
    id: makeAccId('inv'),
    invoiceNumber,
    farmId: farm.id,
    farmerId: farmer.id,
    animalId: animal.id,
    animalName: animal.name,
    kNumber: animal.kNumber,
    farmerName: farmer.fullName,
    purpose: 'animal_upgrade',
    animalClass: newClass,
    lines: [
      {
        description: `Class Upgrade Difference (${previousClass} → ${newClass}${breedCode ? `, ${breedCode}` : ''}; less first payment KES ${firstPaid.toLocaleString()})`,
        animalName: animal.name,
        kNumber: animal.kNumber,
        animalClass: newClass,
        quantity: 1,
        unitAmountKes: calc.amountKes,
        totalKes: calc.amountKes,
      },
    ],
    totalKes: calc.amountKes,
    paidKes: 0,
    creditedKes: 0,
    status: 'issued',
    issuedAt: nowIso,
    dueDate: addDaysIso(nowIso, 30),
    issuedBy: actor.id,
    emailedTo: farmer.email,
    emailedAt: nowIso,
    pdfFile: `${invoiceNumber}.pdf`,
  };
  draft.invoices.unshift(invoice);

  draft.outboundMessages.unshift({
    id: makeAccId('msg'),
    channel: 'email',
    to: farmer.email,
    subject: `Upgrade Invoice ${invoice.invoiceNumber} — ${animal.name} (${previousClass} → ${newClass})`,
    body: `An upgrade invoice (${invoice.invoiceNumber}) for KES ${calc.amountKes.toLocaleString()} has been issued (new ${newClass} fee KES ${newClassFeeKes.toLocaleString()} minus first payment KES ${firstPaid.toLocaleString()}). Official letterhead PDF attached.`,
    status: 'sent',
    createdAt: nowIso,
    sentAt: nowIso,
  });

  draft.notifications.unshift({
    id: makeAccId('n'),
    recipientRole: 'accountant',
    title: `Upgrade invoice — ${invoice.invoiceNumber}`,
    message: `${animal.name} (${animal.kNumber ?? 'N/A'}) upgraded ${previousClass} → ${newClass}. KES ${calc.amountKes.toLocaleString()} billed.`,
    entityType: 'invoice',
    entityId: invoice.id,
    readBy: [],
    createdAt: nowIso,
  });

  appendAudit(draft, actor, 'UPGRADE_INVOICE_ISSUED', 'invoice', invoice.id, null, {
    invoiceNumber,
    animalId: animal.id,
    previousClass,
    newClass,
    newClassFeeKes,
    firstPaymentDeductedKes: firstPaid,
    totalKes: calc.amountKes,
  });

  return invoice;
}

export function recalculateInvoiceAndLock(draft: KlbaDatabase, inv: Invoice): void {
  if (inv.coveredByBatchInvoiceId) {
    inv.status = 'paid';
    if (inv.animalId && inv.purpose === 'animal_registration') {
      const animal = draft.animals.find((a) => a.id === inv.animalId);
      if (animal && !animal.certificateReleasedOverride) {
        animal.certificateReleased = true;
      }
    }
    return;
  }
  const completedPaid = draft.payments
    .filter((p) => p.invoiceId === inv.id && p.status === 'completed')
    .reduce((sum, p) => sum + p.amountKes, 0);
  const credited = draft.creditNotes
    .filter((cn) => cn.invoiceId === inv.id)
    .reduce((sum, cn) => sum + cn.amountKes, 0);

  inv.paidKes = Math.round(completedPaid);
  inv.creditedKes = Math.round(credited);

  if (inv.status === 'cancelled') return;

  const netTotal = Math.max(0, inv.totalKes - inv.creditedKes);
  if (inv.creditedKes >= inv.totalKes) {
    inv.status = 'credited';
  } else if (inv.paidKes >= netTotal && netTotal > 0) {
    inv.status = 'paid';
  } else if (inv.paidKes > 0) {
    inv.status = 'part_paid';
  } else if (draft.payments.some((p) => p.invoiceId === inv.id && p.status === 'reversed')) {
    inv.status = 'reversed';
  } else {
    inv.status = 'issued';
  }

  // Update certificateReleased payment lock for registration invoices unless overridden
  if (inv.animalId && inv.purpose === 'animal_registration') {
    const animal = draft.animals.find((a) => a.id === inv.animalId);
    if (animal && !animal.certificateReleasedOverride) {
      animal.certificateReleased = inv.status === 'paid' || inv.status === 'credited';
    }
  }
}

export interface RecordPaymentPayload {
  method: 'mpesa' | 'card' | 'bank';
  reference?: string;
  amountKes?: number;
  idempotencyKey?: string;
  bankSlipFile?: string;
  bankSlipOriginalName?: string;
  bankSlipMimeType?: string;
  /** True when accountant/CEO explicitly confirms a bank slip immediately on entry. */
  confirmImmediately?: boolean;
}

export interface RecordPaymentResult {
  duplicate: boolean;
  payment: Payment;
  receipt: Receipt | null;
  invoice: Invoice;
}

/**
 * Records a payment against an invoice safely and idempotently.
 * If the same idempotencyKey has already been processed, returns the existing
 * payment and receipt without creating a duplicate receipt.
 */
export function recordInvoicePayment(
  draft: KlbaDatabase,
  invoiceId: string,
  payload: RecordPaymentPayload,
  actor: Pick<User, 'id' | 'name' | 'role'>
): RecordPaymentResult {
  const inv = draft.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error('Invoice not found.');

  const key = payload.idempotencyKey ? String(payload.idempotencyKey).trim() : '';
  if (key) {
    const existingPayment = draft.payments.find(
      (p) => p.idempotencyKey === key && p.invoiceId === inv.id
    );
    if (existingPayment) {
      const existingReceipt =
        draft.receipts.find((r) => r.paymentId === existingPayment.id) ?? null;
      return {
        duplicate: true,
        payment: existingPayment,
        receipt: existingReceipt,
        invoice: inv,
      };
    }
  }

  if (inv.status === 'paid') {
    throw new Error('Invoice is already fully paid.');
  }
  if (inv.status === 'cancelled' || inv.status === 'credited') {
    throw new Error(`Cannot record payment on a ${inv.status} invoice.`);
  }

  const remaining = getInvoiceBalanceKes(inv);
  const amt = Math.round(Number(payload.amountKes ?? remaining));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Payment amount must be positive.');
  }
  if (amt > remaining && remaining > 0) {
    throw new Error(`Payment amount cannot exceed remaining balance of KES ${remaining.toLocaleString()}.`);
  }

  const method: 'mpesa' | 'card' | 'bank' =
    payload.method === 'bank' ? 'bank' : payload.method === 'card' ? 'card' : 'mpesa';
  const defaultPrefix = method === 'mpesa' ? 'STK' : method === 'card' ? 'CRD' : 'BNK';
  const reference = String(
    payload.reference || `${defaultPrefix}-${Date.now().toString().slice(-6)}`
  ).trim();
  const nowIso = new Date().toISOString();

  // Bank slip uploads wait for accountant confirmation unless confirmImmediately is set
  const isPendingSlip = method === 'bank' && payload.confirmImmediately === false;
  const paymentId = makeAccId('pay');
  const payment: Payment = {
    id: paymentId,
    invoiceId: inv.id,
    farmId: inv.farmId,
    method,
    reference,
    idempotencyKey: key || undefined,
    amountKes: amt,
    status: isPendingSlip ? 'pending_confirmation' : 'completed',
    bankSlipFile: payload.bankSlipFile,
    bankSlipOriginalName: payload.bankSlipOriginalName,
    bankSlipMimeType: payload.bankSlipMimeType,
    confirmedBy: isPendingSlip ? undefined : actor.id,
    confirmedByName: isPendingSlip ? undefined : actor.name,
    confirmedAt: isPendingSlip ? undefined : nowIso,
    recordedBy: actor.id,
    recordedByName: actor.name,
    recordedAt: nowIso,
  };
  draft.payments.unshift(payment);

  let receipt: Receipt | null = null;
  if (!isPendingSlip) {
    const prevPaid = inv.paidKes;
    recalculateInvoiceAndLock(draft, inv);

    if (inv.animalId && inv.purpose === 'animal_registration') {
      const animal = draft.animals.find((a) => a.id === inv.animalId);
      if (animal && animal.firstPaymentAmount === 0) {
        animal.firstPaymentAmount = amt;
      }
    }

    receipt = issueReceiptForPayment(draft, inv, payment, nowIso);
    appendAudit(draft, actor, 'PAYMENT_RECORDED', 'payment', payment.id, { paidKes: prevPaid }, {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      paidKes: inv.paidKes,
      status: inv.status,
      method: payment.method,
      reference: payment.reference,
      receiptNumber: receipt.receiptNumber,
      idempotencyKey: key || null,
    });
  } else {
    appendAudit(draft, actor, 'BANK_SLIP_PENDING', 'payment', payment.id, null, {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      amountKes: amt,
      reference: payment.reference,
      status: 'pending_confirmation',
    });
  }

  return { duplicate: false, payment, receipt, invoice: inv };
}

export function issueReceiptForPayment(
  draft: KlbaDatabase,
  inv: Invoice,
  payment: Payment,
  nowIso: string
): Receipt {
  const farm = draft.farms.find((f) => f.id === inv.farmId);
  const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  draft.numberCounters.receiptSeq += 1;
  const receiptNumber = formatReceiptNumber(
    draft.numberCounters.receiptSeq,
    new Date(nowIso).getFullYear()
  );
  const pdfFile = `${receiptNumber}.pdf`;
  const receipt: Receipt = {
    id: makeAccId('rct'),
    receiptNumber,
    invoiceId: inv.id,
    paymentId: payment.id,
    farmId: inv.farmId,
    herdNumber: farm?.herdNumber ?? null,
    farmerName: farmer?.fullName ?? inv.farmerName,
    farmName: farm?.name,
    amountKes: payment.amountKes,
    method: payment.method,
    reference: payment.reference,
    issuedAt: nowIso,
    emailedTo: inv.emailedTo,
    pdfFile,
  };
  draft.receipts.unshift(receipt);
  draft.outboundMessages.unshift({
    id: makeAccId('msg'),
    channel: 'email',
    to: inv.emailedTo,
    subject: `Receipt ${receipt.receiptNumber} — Payment Confirmed`,
    body: `Received KES ${payment.amountKes.toLocaleString()} (${payment.method.toUpperCase()} ${payment.reference}) against ${inv.invoiceNumber}. Official receipt PDF (${pdfFile}) attached.`,
    status: 'sent',
    createdAt: nowIso,
    sentAt: nowIso,
  });

  // Notify staff ("Paid" only, zero monetary amounts) and IT/CEO/Accountant (exact figure paid)
  const subjectLabel = inv.animalName
    ? `${inv.animalName}${inv.kNumber ? ` (${inv.kNumber})` : ''}`
    : farm?.name ?? 'Registered Farm';
  const amountText = `KES ${payment.amountKes.toLocaleString()}`;
  const methodLabel = payment.method.toUpperCase();
  emitPaymentNotifications(draft, {
    entityType: inv.animalId ? 'animal' : 'farm',
    entityId: inv.animalId ?? inv.farmId,
    amountKes: payment.amountKes,
    method: payment.method,
    reference: payment.reference,
    createdAt: nowIso,
    staffTitle: 'Payment confirmed (Paid) — proceed with processing',
    staffMessage: `Paid for ${subjectLabel} (${farm?.name ?? 'Farm'}). You may continue processing.`,
    exactTitle: `Payment received — ${amountText} (${receipt.receiptNumber})`,
    exactMessage: `${subjectLabel} (${farm?.name ?? 'Farm'}) — ${amountText} paid via ${methodLabel} (${payment.reference}) against ${inv.invoiceNumber}.`,
  });
  return receipt;
}

export function confirmBankSlipPayment(
  draft: KlbaDatabase,
  paymentId: string,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { payment: Payment; receipt: Receipt; invoice: Invoice } {
  const payment = draft.payments.find((p) => p.id === paymentId);
  if (!payment) throw new Error('Payment not found.');
  if (payment.status !== 'pending_confirmation') {
    throw new Error(`Payment is already ${payment.status}.`);
  }
  const inv = draft.invoices.find((i) => i.id === payment.invoiceId);
  if (!inv) throw new Error('Invoice not found.');
  const nowIso = new Date().toISOString();

  payment.status = 'completed';
  payment.confirmedBy = actor.id;
  payment.confirmedByName = actor.name;
  payment.confirmedAt = nowIso;

  recalculateInvoiceAndLock(draft, inv);

  if (inv.animalId && inv.purpose === 'animal_registration') {
    const animal = draft.animals.find((a) => a.id === inv.animalId);
    if (animal && animal.firstPaymentAmount === 0) {
      animal.firstPaymentAmount = payment.amountKes;
    }
  }

  const receipt = issueReceiptForPayment(draft, inv, payment, nowIso);
  appendAudit(
    draft,
    actor,
    'BANK_SLIP_CONFIRMED',
    'payment',
    payment.id,
    { status: 'pending_confirmation' },
    {
      status: 'completed',
      invoiceNumber: inv.invoiceNumber,
      invoiceStatus: inv.status,
      receiptNumber: receipt.receiptNumber,
    }
  );
  return { payment, receipt, invoice: inv };
}

export function reversePaymentWithLock(
  draft: KlbaDatabase,
  paymentId: string,
  reason: string,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { payment: Payment; invoice: Invoice; certificateReleased: boolean | null } {
  const payment = draft.payments.find((p) => p.id === paymentId);
  if (!payment) throw new Error('Payment not found.');
  if (payment.status === 'reversed') throw new Error('Payment already reversed.');
  const inv = draft.invoices.find((i) => i.id === payment.invoiceId);
  if (!inv) throw new Error('Invoice not found.');

  const nowIso = new Date().toISOString();
  const prevStatus = payment.status;
  payment.status = 'reversed';
  payment.reversedBy = actor.id;
  payment.reversedAt = nowIso;
  payment.reversalReason = String(reason || 'Payment reversed by Accounts').trim();

  // Clear override if reversal happens? No, keep override only if explicitly overridden; otherwise lock certificate.
  let certReleased: boolean | null = null;
  if (inv.animalId && inv.purpose === 'animal_registration') {
    const animal = draft.animals.find((a) => a.id === inv.animalId);
    if (animal) {
      animal.certificateReleasedOverride = false;
      animal.certificateReleased = false;
      certReleased = false;
    }
  }

  recalculateInvoiceAndLock(draft, inv);

  appendAudit(
    draft,
    actor,
    'PAYMENT_REVERSED',
    'payment',
    payment.id,
    { status: prevStatus },
    {
      status: 'reversed',
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceStatus: inv.status,
      certificateReleased: certReleased,
      reason: payment.reversalReason,
    }
  );

  return { payment, invoice: inv, certificateReleased: certReleased };
}

export function issueCreditNote(
  draft: KlbaDatabase,
  invoiceId: string,
  payload: { amountKes: number; reason: string },
  actor: Pick<User, 'id' | 'name' | 'role'>
): { creditNote: CreditNote; invoice: Invoice } {
  const inv = draft.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error('Invoice not found.');
  const amt = Math.round(Number(payload.amountKes));
  const maxCredit = Math.max(0, inv.totalKes - (inv.creditedKes ?? 0));
  if (!Number.isFinite(amt) || amt <= 0 || amt > maxCredit) {
    throw new Error(`Credit note amount must be between 1 and ${maxCredit}.`);
  }
  const reason = String(payload.reason || '').trim();
  if (!reason) throw new Error('A reason is required to issue a credit note.');

  const nowIso = new Date().toISOString();
  draft.numberCounters.creditNoteSeq += 1;
  const creditNoteNumber = formatCreditNoteNumber(
    draft.numberCounters.creditNoteSeq,
    new Date(nowIso).getFullYear()
  );

  const cn: CreditNote = {
    id: makeAccId('cn'),
    creditNoteNumber,
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    farmId: inv.farmId,
    amountKes: amt,
    reason,
    issuedBy: actor.id,
    issuedByName: actor.name,
    issuedAt: nowIso,
  };
  draft.creditNotes.unshift(cn);
  recalculateInvoiceAndLock(draft, inv);

  draft.outboundMessages.unshift({
    id: makeAccId('msg'),
    channel: 'email',
    to: inv.emailedTo,
    subject: `Credit Note ${creditNoteNumber} — ${inv.invoiceNumber}`,
    body: `Credit Note ${creditNoteNumber} for KES ${amt.toLocaleString()} has been applied against ${inv.invoiceNumber}. Reason: ${reason}.`,
    status: 'sent',
    createdAt: nowIso,
    sentAt: nowIso,
  });

  appendAudit(draft, actor, 'CREDIT_NOTE_ISSUED', 'credit_note', cn.id, null, {
    creditNoteNumber,
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    amountKes: amt,
    reason,
    invoiceStatus: inv.status,
  });

  return { creditNote: cn, invoice: inv };
}

export function overrideCertificateRelease(
  draft: KlbaDatabase,
  animalId: string,
  released: boolean,
  reason: string,
  actor: Pick<User, 'id' | 'name' | 'role'>
): Animal {
  const animal = draft.animals.find((a) => a.id === animalId);
  if (!animal) throw new Error('Animal not found.');
  const nowIso = new Date().toISOString();
  const prev = Boolean(animal.certificateReleased);
  animal.certificateReleased = released;
  animal.certificateReleasedOverride = true;
  animal.certificateReleasedOverrideBy = actor.id;
  animal.certificateReleasedOverrideByName = actor.name;
  animal.certificateReleasedOverrideAt = nowIso;
  animal.certificateReleasedOverrideReason = String(reason || 'Manual override by Accounts/CEO').trim();

  appendAudit(
    draft,
    actor,
    'CERTIFICATE_RELEASE_OVERRIDDEN',
    'certificate_release',
    animal.id,
    { certificateReleased: prev },
    {
      certificateReleased: released,
      animalName: animal.name,
      kNumber: animal.kNumber,
      reason: animal.certificateReleasedOverrideReason,
    }
  );
  return animal;
}

export interface DailyPaymentRow {
  paymentId: string;
  receiptNumber: string;
  invoiceNumber: string;
  farmerName: string;
  farmName: string;
  method: string;
  reference: string;
  amountKes: number;
  recordedAt: string;
  date: string;
}

export function buildDailyPaymentsReport(
  db: KlbaDatabase,
  dateFilter?: string
): { rows: DailyPaymentRow[]; totalKes: number; count: number; byMethod: Record<string, number> } {
  const invById = new Map(db.invoices.map((i) => [i.id, i]));
  const farmById = new Map(db.farms.map((f) => [f.id, f]));
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));
  const receiptByPayId = new Map(db.receipts.map((r) => [r.paymentId, r]));

  const rows: DailyPaymentRow[] = [];
  const byMethod: Record<string, number> = { mpesa: 0, card: 0, bank: 0 };
  let totalKes = 0;

  for (const p of db.payments) {
    if (p.status !== 'completed') continue;
    const payDate = p.recordedAt.slice(0, 10);
    if (dateFilter && payDate !== dateFilter) continue;
    const inv = invById.get(p.invoiceId);
    const farm = farmById.get(p.farmId);
    const farmer = farm ? farmerById.get(farm.farmerId) : undefined;
    const receipt = receiptByPayId.get(p.id);
    rows.push({
      paymentId: p.id,
      receiptNumber: receipt?.receiptNumber ?? '—',
      invoiceNumber: inv?.invoiceNumber ?? p.invoiceId,
      farmerName: farmer?.fullName ?? inv?.farmerName ?? 'Unknown',
      farmName: farm?.name ?? 'Unknown',
      method: p.method.toUpperCase(),
      reference: p.reference,
      amountKes: p.amountKes,
      recordedAt: p.recordedAt,
      date: payDate,
    });
    totalKes += p.amountKes;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amountKes;
  }

  return { rows, totalKes, count: rows.length, byMethod };
}

export interface UnpaidReportRow {
  invoiceId: string;
  invoiceNumber: string;
  farmerName: string;
  farmName: string;
  animalName: string;
  kNumber: string;
  animalClass: string;
  totalKes: number;
  paidKes: number;
  balanceKes: number;
  status: string;
  issuedAt: string;
  dueDate: string;
  overdue: boolean;
}

export function buildUnpaidReport(
  db: KlbaDatabase,
  asOfIso = new Date().toISOString()
): { rows: UnpaidReportRow[]; totalOutstandingKes: number; overdueCount: number } {
  const farmById = new Map(db.farms.map((f) => [f.id, f]));
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));
  const animalById = new Map(db.animals.map((a) => [a.id, a]));

  const rows: UnpaidReportRow[] = [];
  let totalOutstandingKes = 0;
  let overdueCount = 0;

  for (const inv of db.invoices) {
    if (!isInvoiceOutstanding(inv)) continue;
    const balanceKes = getInvoiceBalanceKes(inv);
    if (balanceKes <= 0) continue;
    const farm = farmById.get(inv.farmId);
    const farmer = farmerById.get(inv.farmerId);
    const animal = inv.animalId ? animalById.get(inv.animalId) : undefined;
    const overdue = isInvoiceOverdue(inv, asOfIso);
    if (overdue) overdueCount += 1;
    totalOutstandingKes += balanceKes;
    rows.push({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      farmerName: farmer?.fullName ?? inv.farmerName ?? 'Unknown',
      farmName: farm?.name ?? 'Unknown',
      animalName: inv.animalName ?? animal?.name ?? inv.lines?.[0]?.animalName ?? '—',
      kNumber: inv.kNumber ?? animal?.kNumber ?? '—',
      animalClass: inv.animalClass ?? animal?.animalClass ?? '—',
      totalKes: inv.totalKes,
      paidKes: inv.paidKes,
      balanceKes,
      status: overdue ? 'overdue' : inv.status,
      issuedAt: inv.issuedAt.slice(0, 10),
      dueDate: inv.dueDate ? inv.dueDate.slice(0, 10) : '—',
      overdue,
    });
  }

  return { rows, totalOutstandingKes, overdueCount };
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}
