import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Download, Layers, MailCheck, Smartphone, X } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import { foundationApi } from '../../lib/foundationApi';
import { readCached, writeCached } from '../../lib/offlineCache';
import type { Invoice, InvoiceStatus, Receipt, User } from '../../domain/types';

interface CachedFarmerAccounts {
  invoices: Invoice[];
  receipts: Receipt[];
}

interface UnpaidBatchGroup {
  batchId: string;
  invoices: Invoice[];
  totalBalanceKes: number;
  animalCount: number;
}

function invoiceStatusInfo(status: InvoiceStatus): { kind: StatusKind; label: string } {
  switch (status) {
    case 'paid':
      return { kind: 'verified', label: 'Paid' };
    case 'part_paid':
      return { kind: 'pending', label: 'Part paid' };
    case 'cancelled':
    case 'reversed':
      return { kind: 'error', label: status === 'cancelled' ? 'Cancelled' : 'Reversed' };
    case 'credited':
      return { kind: 'locked', label: 'Credited' };
    default:
      return { kind: 'pending', label: 'Unpaid' };
  }
}

function formatKes(value: number): string {
  return `KES ${Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
}

function remainingBalance(inv: Invoice): number {
  if (inv.coveredByBatchInvoiceId || inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'credited') {
    return 0;
  }
  return Math.max(0, inv.totalKes - inv.paidKes - (inv.creditedKes || 0));
}

export function FarmerPaymentsPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const cacheKey = `farmer-payments:${currentUser.id}`;
  const cached = readCached<CachedFarmerAccounts>(cacheKey);
  const [invoices, setInvoices] = useState<Invoice[]>(cached?.data.invoices ?? []);
  const [receipts, setReceipts] = useState<Receipt[]>(cached?.data.receipts ?? []);
  const [loading, setLoading] = useState(!cached);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payingBatch, setPayingBatch] = useState<UnpaidBatchGroup | null>(null);
  const [method, setMethod] = useState<'mpesa' | 'card'>('mpesa');
  const [reference, setReference] = useState('');
  const [payKey, setPayKey] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await foundationApi.getAccounts();
      setInvoices(res.invoices);
      setReceipts(res.receipts);
      writeCached<CachedFarmerAccounts>(cacheKey, {
        invoices: res.invoices,
        receipts: res.receipts,
      });
    } catch (err) {
      if (!readCached(cacheKey)) {
        onShowToast('error', err instanceof Error ? err.message : 'Could not load payments.');
      }
    } finally {
      setLoading(false);
    }
  }, [cacheKey, onShowToast]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  // Exclude sub-invoices already consolidated into a paid batch invoice to prevent double display/totals
  const displayInvoices = useMemo(
    () => invoices.filter((inv) => !inv.coveredByBatchInvoiceId),
    [invoices]
  );

  // Group unpaid invoices strictly by explicit registrationBatchId (only animals registered together!)
  const payableBatchGroups = useMemo<UnpaidBatchGroup[]>(() => {
    const map = new Map<string, Invoice[]>();
    for (const inv of displayInvoices) {
      if (inv.isBatchInvoice) continue;
      if (!inv.registrationBatchId) continue;
      if (remainingBalance(inv) <= 0) continue;
      const list = map.get(inv.registrationBatchId) ?? [];
      list.push(inv);
      map.set(inv.registrationBatchId, list);
    }
    const groups: UnpaidBatchGroup[] = [];
    for (const [batchId, list] of map.entries()) {
      if (list.length < 2) continue;
      groups.push({
        batchId,
        invoices: list,
        totalBalanceKes: list.reduce((sum, i) => sum + remainingBalance(i), 0),
        animalCount: list.reduce((sum, i) => sum + Math.max(1, i.lines.length), 0),
      });
    }
    return groups;
  }, [displayInvoices]);

  const openPayDialog = (inv: Invoice) => {
    setPayingBatch(null);
    setPayingInvoice(inv);
    setMethod('mpesa');
    setReference('');
    setPayKey(`fp-${inv.id}-${Date.now()}`);
  };

  const openBatchPayDialog = (batch: UnpaidBatchGroup) => {
    setPayingInvoice(null);
    setPayingBatch(batch);
    setMethod('mpesa');
    setReference('');
    setPayKey(`fb-${batch.batchId}-${Date.now()}`);
  };

  const closeModal = () => {
    setPayingInvoice(null);
    setPayingBatch(null);
  };

  const handleConfirmPay = async () => {
    setBusy(true);
    try {
      if (payingBatch) {
        const res = await foundationApi.payFarmerBatch({
          batchId: payingBatch.batchId,
          invoiceIds: payingBatch.invoices.map((i) => i.id),
          method,
          reference: reference.trim() || undefined,
          idempotencyKey: payKey,
        });
        onShowToast(
          'success',
          `Batch paid in full! PAID invoice ${res.invoice.invoiceNumber} (${res.invoice.lines.length} animals) has been emailed to you.`
        );
      } else if (payingInvoice) {
        const res = await foundationApi.payFarmerInvoice(payingInvoice.id, {
          method,
          reference: reference.trim() || undefined,
          idempotencyKey: payKey,
        });
        onShowToast(
          'success',
          `Payment confirmed! PAID invoice ${res.invoice.invoiceNumber}${res.receipt ? ` & receipt ${res.receipt.receiptNumber}` : ''} have been emailed to you.`
        );
      }
      closeModal();
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Payment could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const totalOutstanding = useMemo(
    () => displayInvoices.reduce((sum, inv) => sum + remainingBalance(inv), 0),
    [displayInvoices]
  );

  const totalPaid = useMemo(
    () => receipts.reduce((sum, r) => sum + Number(r.amountKes || 0), 0),
    [receipts]
  );

  const modalAmount = payingBatch
    ? payingBatch.totalBalanceKes
    : payingInvoice
    ? remainingBalance(payingInvoice)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Farm Home', onClick: onNavigateHome },
            { label: 'Payments' },
          ]}
        />
        <h1 className="klba-page-title">Payments &amp; Receipts</h1>
        <p className="text-[14px] text-[var(--text-muted)] mt-1">
          Pay individual invoices or settle all animals registered together in the same batch at once. After payment you receive an official PAID invoice PDF.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="space-y-1">
          <p className="text-[13px] font-bold text-[var(--text-muted)]">Outstanding balance</p>
          <p className="text-[24px] font-bold tabular-nums">{formatKes(totalOutstanding)}</p>
        </Card>
        <Card className="space-y-1">
          <p className="text-[13px] font-bold text-[var(--text-muted)]">Total paid</p>
          <p className="text-[24px] font-bold tabular-nums text-[var(--green-700)]">
            {formatKes(totalPaid)}
          </p>
        </Card>
        <Card className="space-y-1">
          <p className="text-[13px] font-bold text-[var(--text-muted)]">Receipts issued</p>
          <p className="text-[24px] font-bold tabular-nums">{receipts.length}</p>
        </Card>
      </div>

      {/* Same-Batch Pay All Cards */}
      {payableBatchGroups.length > 0 && (
        <div className="space-y-4">
          {payableBatchGroups.map((batch) => (
            <Card key={batch.batchId} className="space-y-4 border-[#3E7D1F] bg-[#F1FAE9]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[#265011]">
                    <Layers className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <h2 className="text-[18px] font-bold">
                      Pay All Together — {batch.animalCount} Animals Registered Together
                    </h2>
                  </div>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Batch <strong className="font-mono">{batch.batchId}</strong> · Only animals registered at the same time can be paid in one combined payment. You will receive one PAID invoice listing all {batch.animalCount} animals.
                  </p>
                </div>
                <Button variant="primary" onClick={() => openBatchPayDialog(batch)}>
                  Pay all {batch.animalCount} ({formatKes(batch.totalBalanceKes)})
                </Button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--bg-surface)]">
                <table className="w-full border-collapse klba-table-text text-left">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-4 py-2 font-bold whitespace-nowrap">Invoice</th>
                      <th className="px-4 py-2 font-bold whitespace-nowrap">Animal &amp; K No.</th>
                      <th className="px-4 py-2 font-bold whitespace-nowrap">Class</th>
                      <th className="px-4 py-2 font-bold text-right whitespace-nowrap">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batch.invoices.map((inv) => (
                      <tr key={inv.id} className="border-b border-[var(--line)] last:border-b-0">
                        <td className="px-4 py-2 font-mono text-[13px] font-bold whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-2">
                          {inv.animalName || inv.lines[0]?.animalName || '—'}{' '}
                          <span className="font-mono text-[12px] text-[var(--text-muted)]">
                            ({inv.kNumber || inv.lines[0]?.kNumber || '—'})
                          </span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          {inv.animalClass || inv.lines[0]?.animalClass || '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                          {formatKes(remainingBalance(inv))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Invoices */}
      <Card className="space-y-4">
        <h2 className="klba-section-heading">Invoices</h2>
        {loading ? (
          <SkeletonTable rows={4} />
        ) : displayInvoices.length === 0 ? (
          <EmptyState
            message="No invoices have been issued for your farm yet."
            actionLabel="Back to Farm Home"
            onAction={onNavigateHome}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Invoice</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Animals / Description</th>
                  <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">Total</th>
                  <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">Balance</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayInvoices.map((inv, idx) => {
                  const st = invoiceStatusInfo(inv.status);
                  const balance = remainingBalance(inv);
                  const isPaid = inv.status === 'paid';
                  const canPay =
                    balance > 0 && inv.status !== 'paid' && inv.status !== 'cancelled';
                  return (
                    <tr
                      key={inv.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[13px]">{inv.invoiceNumber}</div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {inv.issuedAt.slice(0, 10)}
                        </div>
                        {inv.registrationBatchId && (
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">
                            {inv.registrationBatchId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-bold">
                          {inv.isBatchInvoice
                            ? `Batch Paid Invoice (${inv.lines.length} animals)`
                            : inv.animalName
                            ? `${inv.animalName} (${inv.kNumber || '—'})`
                            : inv.purpose.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {inv.lines.length > 1
                            ? inv.lines
                                .map((l) => `${l.animalName || l.description}${l.kNumber ? ` (${l.kNumber})` : ''}`)
                                .join(', ')
                            : inv.lines.map((l) => l.description).join(' · ')}
                        </div>
                        {isPaid && inv.paidInvoiceEmailedAt && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#265011] mt-1">
                            <MailCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Paid invoice emailed
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">
                        {formatKes(inv.totalKes)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatKes(balance)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusChip status={st.kind} label={st.label} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="flex flex-wrap gap-2">
                          {canPay && (
                            <Button
                              variant="primary"
                              onClick={() => openPayDialog(inv)}
                              className="text-[13px] px-3 min-h-[36px]"
                            >
                              Pay now
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            onClick={() =>
                              void foundationApi
                                .downloadInvoicePdf(
                                  inv.id,
                                  isPaid ? `${inv.invoiceNumber}-PAID` : inv.invoiceNumber
                                )
                                .catch((err) =>
                                  onShowToast(
                                    'error',
                                    err instanceof Error ? err.message : 'Download failed.'
                                  )
                                )
                            }
                            className="text-[13px] px-3 min-h-[36px]"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            {isPaid ? 'Paid Invoice PDF' : 'PDF'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Receipts */}
      <Card className="space-y-4">
        <h2 className="klba-section-heading">Receipts</h2>
        {receipts.length === 0 ? (
          <p className="text-[14px] text-[var(--text-muted)]">No receipts issued yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Receipt</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Method</th>
                  <th className="px-4 py-2.5 font-bold text-right whitespace-nowrap">Amount</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Download</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((r, idx) => (
                  <tr
                    key={r.id}
                    className={`border-b border-[var(--line)] last:border-b-0 ${
                      idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-[13px] whitespace-nowrap">
                      {r.receiptNumber}
                    </td>
                    <td className="px-4 py-2.5 uppercase text-[13px] whitespace-nowrap">
                      {r.method}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatKes(r.amountKes)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {r.issuedAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void foundationApi
                            .openReceiptPdf(r.id, r.receiptNumber, true)
                            .catch((err: unknown) =>
                              onShowToast(
                                'error',
                                err instanceof Error ? err.message : 'Receipt download failed.'
                              )
                            )
                        }
                        className="text-[13px] px-3 min-h-[36px]"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Receipt PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pay Single or Batch Modal */}
      {(payingInvoice || payingBatch) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={payingBatch ? 'Pay batch invoice' : 'Pay invoice'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-md space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">
                {payingBatch
                  ? `Pay Batch (${payingBatch.animalCount} animals)`
                  : `Pay ${payingInvoice?.invoiceNumber}`}
              </h2>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={closeModal}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {payingBatch && (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-3 space-y-1.5 text-[13px]">
                <p className="font-bold text-[#265011] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Animals included in {payingBatch.batchId}:
                </p>
                <ul className="space-y-1 pl-5 list-disc text-[var(--text-primary)]">
                  {payingBatch.invoices.map((i) => (
                    <li key={i.id}>
                      <strong>{i.animalName || i.lines[0]?.animalName || 'Animal'}</strong>
                      {i.kNumber ? ` (${i.kNumber})` : ''} — {formatKes(remainingBalance(i))}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg bg-[var(--bg-zebra)] border border-[var(--line)] p-3 text-[14px]">
              <p className="text-[var(--text-muted)]">Amount due (read-only)</p>
              <p className="text-[22px] font-bold tabular-nums">{formatKes(modalAmount)}</p>
            </div>

            <SelectField
              id="fp-method"
              label="Payment method"
              value={method}
              onChange={(e) => setMethod(e.target.value as 'mpesa' | 'card')}
            >
              <option value="mpesa">M-Pesa STK Push</option>
              <option value="card">Card payment</option>
            </SelectField>

            <TextField
              id="fp-ref"
              label={method === 'mpesa' ? 'M-Pesa phone number or reference' : 'Card holder note'}
              placeholder={method === 'mpesa' ? 'e.g. 0712 345 678' : 'e.g. Visa ending 4242'}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />

            <p className="text-[12px] text-[var(--text-muted)] flex items-center gap-1.5">
              {method === 'mpesa' ? (
                <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              Simulated payment gateway — confirming emails your official PAID invoice PDF (listing all paid animals) and receipt immediately.
            </p>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={closeModal} disabled={busy}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void handleConfirmPay()} disabled={busy}>
                {busy ? 'Processing...' : payingBatch ? `Pay all ${payingBatch.animalCount}` : 'Confirm payment'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
