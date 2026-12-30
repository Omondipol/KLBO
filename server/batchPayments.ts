import crypto from 'node:crypto';
import type { Animal, Farmer, Invoice, InvoiceLine, Payment, Receipt, User } from '../src/domain/types';
import { formatInvoiceNumber } from '../src/domain/classRules';
import type { KlbaDatabase } from './seed';
import { appendAudit } from './store';
import {
  getInvoiceBalanceKes,
  issueReceiptForPayment,
  recordInvoicePayment,
} from './accounts';
import { emitPaymentNotifications } from './notificationsPrivacy';

function makeBatchUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export function formatRegistrationBatchId(seq: number, year = new Date().getFullYear()): string {
  return `BATCH-${year}-${String(seq).padStart(5, '0')}`;
}

export function nextRegistrationBatchId(draft: KlbaDatabase, nowIso?: string): string {
  draft.numberCounters.registrationBatchSeq = (draft.numberCounters.registrationBatchSeq ?? 0) + 1;
  const year = nowIso ? new Date(nowIso).getFullYear() : new Date().getFullYear();
  return formatRegistrationBatchId(draft.numberCounters.registrationBatchSeq, year);
}

/**
 * Resolves the authoritative registration batch ID for an invoice.
 * Legacy invoices without an explicit registrationBatchId return null so unrelated
 * animals registered at different times can NEVER be accidentally grouped together.
 */
export function getInvoiceRegistrationBatchId(inv: Invoice, animals: Animal[]): string | null {
  if (inv.registrationBatchId && inv.registrationBatchId.trim()) {
    return inv.registrationBatchId.trim();
  }
  if (inv.animalId) {
    const animal = animals.find((a) => a.id === inv.animalId);
    if (animal?.registrationBatchId && animal.registrationBatchId.trim()) {
      return animal.registrationBatchId.trim();
    }
  }
  return null;
}

/**
 * Sends a PAID invoice email to the farmer listing every animal paid for,
 * payment method/reference, receipt number, and PDF filename.
 */
export function queuePaidInvoiceEmail(
  draft: KlbaDatabase,
  invoice: Invoice,
  receipt: Receipt | null,
  farmer: Farmer,
  paidAt: string
): void {
  const linesSummary = invoice.lines
    .map((l) => {
      const tag = l.kNumber ? ` (${l.kNumber})` : '';
      const cls = l.animalClass ? `, ${l.animalClass}` : '';
      return `• ${l.animalName || l.description}${tag}${cls}: KES ${Number(l.totalKes || 0).toLocaleString()}`;
    })
    .join('\n');

  const animalCount = invoice.lines.length;
  const subject =
    animalCount > 1
      ? `PAID Invoice ${invoice.invoiceNumber} — All ${animalCount} Animals Paid in Full`
      : `PAID Invoice ${invoice.invoiceNumber} — Payment Confirmed`;

  const body = [
    `Dear ${farmer.fullName},`,
    ``,
    `Your payment of KES ${Number(invoice.totalKes || 0).toLocaleString()} has been received in full.`,
    invoice.registrationBatchId ? `Registration Batch: ${invoice.registrationBatchId}` : null,
    `Official Paid Invoice: ${invoice.invoiceNumber} (${invoice.pdfFile || `${invoice.invoiceNumber}.pdf`})`,
    receipt ? `Receipt Number: ${receipt.receiptNumber}` : null,
    `Payment Method: ${(invoice.paidMethod || 'mpesa').toUpperCase()}`,
    `Reference: ${invoice.paidReference || '—'}`,
    `Date Paid: ${new Date(paidAt).toLocaleDateString('en-KE', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    ``,
    `Animals Paid For:`,
    linesSummary,
    ``,
    `All registration certificates for the paid animals listed above are now unlocked for download.`,
    ``,
    `Kenya Livestock Breeders Association (KLBA)`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  invoice.paidInvoiceEmailedAt = paidAt;

  draft.outboundMessages.unshift({
    id: makeBatchUid('msg'),
    channel: 'email',
    to: farmer.email,
    subject,
    body,
    status: 'sent',
    createdAt: paidAt,
    sentAt: paidAt,
  });

  draft.notifications.unshift({
    id: makeBatchUid('n'),
    recipientRole: 'farmer',
    recipientUserId: farmer.userId,
    title: `Paid invoice ready: ${invoice.invoiceNumber}`,
    message:
      animalCount > 1
        ? `All ${animalCount} animals in batch ${invoice.registrationBatchId || ''} are paid in full. Download your PAID invoice PDF.`
        : `Payment received in full. Your PAID invoice PDF (${invoice.invoiceNumber}) is ready.`,
    entityType: 'invoice',
    entityId: invoice.id,
    readBy: [],
    createdAt: paidAt,
  });

  // Notify staff ("Paid" only) and IT Admin, CEO, Accountant (exact figure paid)
  const paidAmt = Number(invoice.paidKes || invoice.totalKes || 0);
  const amountText = `KES ${paidAmt.toLocaleString()}`;
  const methodLabel = String(invoice.paidMethod || 'mpesa').toUpperCase();
  const refLabel = invoice.paidReference || invoice.receiptNumber || invoice.invoiceNumber;
  emitPaymentNotifications(draft, {
    entityType: 'invoice',
    entityId: invoice.id,
    amountKes: paidAmt,
    method: invoice.paidMethod || 'mpesa',
    reference: refLabel,
    createdAt: paidAt,
    staffTitle: `Paid — ${invoice.invoiceNumber}`,
    staffMessage:
      animalCount > 1
        ? `${farmer.fullName} — Paid (batch ${invoice.registrationBatchId || ''}, ${animalCount} animals).`
        : `${farmer.fullName} — Paid (${invoice.invoiceNumber}).`,
    exactTitle: `Batch payment received — ${amountText} (${invoice.invoiceNumber})`,
    exactMessage:
      animalCount > 1
        ? `${farmer.fullName} paid ${amountText} via ${methodLabel} (${refLabel}) covering batch ${invoice.registrationBatchId || ''} (${animalCount} animals).`
        : `${farmer.fullName} paid ${amountText} via ${methodLabel} (${refLabel}) for ${invoice.invoiceNumber}.`,
  });
}

export interface PayBatchInput {
  batchId?: string;
  invoiceIds?: string[];
  method: 'mpesa' | 'card';
  reference?: string;
  idempotencyKey?: string;
}

export interface PayBatchResult {
  duplicate: boolean;
  invoice: Invoice;
  coveredInvoices: Invoice[];
  payment: Payment;
  receipt: Receipt | null;
  farmer: Farmer;
}

/**
 * Pays all unpaid animal registration invoices from the SAME registration batch all at once.
 * Strictly rejects any request that mixes animals/invoices from different registration batches.
 */
export function payFarmerBatch(
  draft: KlbaDatabase,
  input: PayBatchInput,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  ownedFarmIds: string[]
): PayBatchResult {
  const method: 'mpesa' | 'card' = input.method === 'card' ? 'card' : 'mpesa';
  const key = input.idempotencyKey ? String(input.idempotencyKey).trim() : '';

  // Idempotency check across consolidated batch invoices & payments
  if (key) {
    const existingPayment = draft.payments.find(
      (p) => p.idempotencyKey === key && ownedFarmIds.includes(p.farmId)
    );
    if (existingPayment) {
      const existingInv = draft.invoices.find((i) => i.id === existingPayment.invoiceId)!;
      const existingReceipt =
        draft.receipts.find((r) => r.paymentId === existingPayment.id) ?? null;
      const farmer = draft.farmers.find((fm) => fm.id === existingInv.farmerId)!;
      const covered = existingInv.coveredInvoiceIds?.length
        ? draft.invoices.filter((i) => existingInv.coveredInvoiceIds!.includes(i.id))
        : [existingInv];
      return {
        duplicate: true,
        invoice: existingInv,
        coveredInvoices: covered,
        payment: existingPayment,
        receipt: existingReceipt,
        farmer,
      };
    }
  }

  let candidateInvoices: Invoice[] = [];
  const requestedBatchId = input.batchId ? String(input.batchId).trim() : '';
  const requestedIds = Array.isArray(input.invoiceIds)
    ? input.invoiceIds.map((id) => String(id).trim()).filter(Boolean)
    : [];

  if (requestedIds.length > 0) {
    for (const invId of requestedIds) {
      const found = draft.invoices.find((i) => i.id === invId || i.invoiceNumber === invId);
      if (!found) {
        const err = new Error(`Invoice ${invId} not found.`);
        (err as Error & { status?: number }).status = 404;
        throw err;
      }
      if (!ownedFarmIds.includes(found.farmId)) {
        const err = new Error('Access denied. You can only pay invoices for your own farm.');
        (err as Error & { status?: number }).status = 403;
        throw err;
      }
      candidateInvoices.push(found);
    }
  } else if (requestedBatchId) {
    candidateInvoices = draft.invoices.filter(
      (inv) =>
        ownedFarmIds.includes(inv.farmId) &&
        !inv.isBatchInvoice &&
        !inv.coveredByBatchInvoiceId &&
        inv.status !== 'paid' &&
        inv.status !== 'cancelled' &&
        inv.status !== 'credited' &&
        getInvoiceRegistrationBatchId(inv, draft.animals) === requestedBatchId
    );
  } else {
    const err = new Error('Provide a registration batchId or list of invoiceIds from the same batch.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  // Deduplicate
  const seen = new Set<string>();
  candidateInvoices = candidateInvoices.filter((inv) => {
    if (seen.has(inv.id)) return false;
    seen.add(inv.id);
    return true;
  });

  if (candidateInvoices.length === 0) {
    const err = new Error('No unpaid invoices found for this registration batch.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  // Strictly enforce: ALL invoices in a batch payment MUST be from the EXACT SAME registrationBatchId
  const batchKeys = candidateInvoices.map((inv) => getInvoiceRegistrationBatchId(inv, draft.animals));
  if (candidateInvoices.length > 1) {
    if (batchKeys.some((k) => !k)) {
      const err = new Error(
        'Only animals registered at the same time can be paid together. One or more selected animals were not registered in a shared batch.'
      );
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
    const uniqueBatches = new Set(batchKeys);
    if (uniqueBatches.size > 1) {
      const err = new Error(
        'Only animals registered at the same time can be paid together. Selected invoices belong to different registration batches.'
      );
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
    if (requestedBatchId && !uniqueBatches.has(requestedBatchId)) {
      const err = new Error('Selected invoices do not match the requested registration batch.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
  }

  const farmIds = new Set(candidateInvoices.map((i) => i.farmId));
  if (farmIds.size > 1) {
    const err = new Error('Only animals registered on the same farm at the same time can be paid together.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const resolvedBatchId = requestedBatchId || batchKeys[0] || undefined;

  // Validate payable balance on each invoice
  for (const inv of candidateInvoices) {
    if (inv.coveredByBatchInvoiceId) {
      const err = new Error(`Invoice ${inv.invoiceNumber} is already paid under batch invoice ${inv.coveredByBatchInvoiceNumber || ''}.`);
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
    if (inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'credited') {
      const err = new Error(`Invoice ${inv.invoiceNumber} is already ${inv.status}.`);
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
    if (getInvoiceBalanceKes(inv) <= 0) {
      const err = new Error(`Invoice ${inv.invoiceNumber} has no remaining balance.`);
      (err as Error & { status?: number }).status = 400;
      throw err;
    }
  }

  const nowIso = new Date().toISOString();
  const reference = String(
    input.reference || `${method.toUpperCase()}-${Date.now().toString().slice(-6)}`
  ).trim();

  // Single invoice case — pay directly and email PAID invoice PDF
  if (candidateInvoices.length === 1) {
    const targetInv = candidateInvoices[0];
    const balance = getInvoiceBalanceKes(targetInv);
    const out = recordInvoicePayment(
      draft,
      targetInv.id,
      {
        method,
        reference,
        amountKes: balance,
        idempotencyKey: key || `farmer-pay-${targetInv.id}-${Date.now()}`,
        confirmImmediately: true,
      },
      actor
    );
    out.invoice.paidAt = nowIso;
    out.invoice.paidMethod = method;
    out.invoice.paidReference = reference;
    out.invoice.receiptNumber = out.receipt?.receiptNumber;
    if (resolvedBatchId && !out.invoice.registrationBatchId) {
      out.invoice.registrationBatchId = resolvedBatchId;
    }
    const farmer = draft.farmers.find((fm) => fm.id === out.invoice.farmerId)!;
    if (!out.duplicate && farmer) {
      queuePaidInvoiceEmail(draft, out.invoice, out.receipt, farmer, nowIso);
    }
    return {
      duplicate: out.duplicate,
      invoice: out.invoice,
      coveredInvoices: [out.invoice],
      payment: out.payment,
      receipt: out.receipt,
      farmer,
    };
  }

  // Multi-animal batch payment: create ONE consolidated PAID invoice listing EVERY animal paid for
  const firstInv = candidateInvoices[0];
  const farm = draft.farms.find((f) => f.id === firstInv.farmId)!;
  const farmer = draft.farmers.find((fm) => fm.id === firstInv.farmerId)!;

  const combinedLines: InvoiceLine[] = [];
  const animalIds: string[] = [];
  let totalBalanceKes = 0;

  for (const inv of candidateInvoices) {
    const bal = getInvoiceBalanceKes(inv);
    totalBalanceKes += bal;
    if (inv.animalId && !animalIds.includes(inv.animalId)) {
      animalIds.push(inv.animalId);
    }
    for (const line of inv.lines) {
      combinedLines.push({ ...line });
    }
  }
  totalBalanceKes = Math.round(totalBalanceKes);

  draft.numberCounters.invoiceSeq += 1;
  const batchInvoiceNumber = formatInvoiceNumber(
    draft.numberCounters.invoiceSeq,
    new Date(nowIso).getFullYear()
  );
  const batchInvoiceId = makeBatchUid('inv');

  const batchInvoice: Invoice = {
    id: batchInvoiceId,
    invoiceNumber: batchInvoiceNumber,
    farmId: farm.id,
    farmerId: farmer.id,
    farmerName: farmer.fullName,
    purpose: 'animal_registration',
    lines: combinedLines,
    totalKes: totalBalanceKes,
    paidKes: totalBalanceKes,
    creditedKes: 0,
    status: 'paid',
    issuedAt: nowIso,
    dueDate: nowIso,
    issuedBy: actor.id,
    emailedTo: farmer.email,
    emailedAt: nowIso,
    pdfFile: `${batchInvoiceNumber}.pdf`,
    registrationBatchId: resolvedBatchId,
    isBatchInvoice: true,
    animalIds,
    coveredInvoiceIds: candidateInvoices.map((i) => i.id),
    paidAt: nowIso,
    paidMethod: method,
    paidReference: reference,
  };
  draft.invoices.unshift(batchInvoice);

  // Record ONE payment against the consolidated batch invoice (prevents double counting revenue!)
  const paymentId = makeBatchUid('pay');
  const payment: Payment = {
    id: paymentId,
    invoiceId: batchInvoice.id,
    farmId: farm.id,
    method,
    reference,
    idempotencyKey: key || `batch-pay-${resolvedBatchId}-${Date.now()}`,
    amountKes: totalBalanceKes,
    status: 'completed',
    confirmedBy: actor.id,
    confirmedByName: actor.name,
    confirmedAt: nowIso,
    recordedBy: actor.id,
    recordedByName: actor.name,
    recordedAt: nowIso,
    registrationBatchId: resolvedBatchId,
  };
  draft.payments.unshift(payment);

  const receipt = issueReceiptForPayment(draft, batchInvoice, payment, nowIso);
  batchInvoice.receiptNumber = receipt.receiptNumber;

  // Settle every covered sub-invoice & unlock certificates for every animal in the batch
  for (const sub of candidateInvoices) {
    const subBalance = getInvoiceBalanceKes(sub);
    sub.paidKes = Math.round(sub.paidKes + subBalance);
    sub.status = 'paid';
    sub.coveredByBatchInvoiceId = batchInvoice.id;
    sub.coveredByBatchInvoiceNumber = batchInvoice.invoiceNumber;
    sub.paidAt = nowIso;
    sub.paidMethod = method;
    sub.paidReference = reference;
    sub.receiptNumber = receipt.receiptNumber;
    if (resolvedBatchId && !sub.registrationBatchId) {
      sub.registrationBatchId = resolvedBatchId;
    }

    if (sub.animalId) {
      const animal = draft.animals.find((a) => a.id === sub.animalId);
      if (animal) {
        if (animal.firstPaymentAmount === 0) {
          animal.firstPaymentAmount = subBalance;
        }
        if (!animal.certificateReleasedOverride) {
          animal.certificateReleased = true;
        }
      }
    }
  }

  queuePaidInvoiceEmail(draft, batchInvoice, receipt, farmer, nowIso);

  appendAudit(
    draft,
    actor,
    'BATCH_PAYMENT_RECORDED',
    'invoice',
    batchInvoice.id,
    { coveredInvoiceIds: batchInvoice.coveredInvoiceIds },
    {
      invoiceNumber: batchInvoice.invoiceNumber,
      registrationBatchId: resolvedBatchId,
      animalCount: combinedLines.length,
      totalKes: totalBalanceKes,
      method,
      reference,
      receiptNumber: receipt.receiptNumber,
    }
  );

  return {
    duplicate: false,
    invoice: batchInvoice,
    coveredInvoices: candidateInvoices,
    payment,
    receipt,
    farmer,
  };
}
