import { useState } from 'react';
import { Banknote, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react';
import { apiRequest, type BootstrapPayload } from '../lib/api';

interface AccountsViewsProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

export function AccountsViews({ data, onRefresh }: AccountsViewsProps) {
  const canEdit = data.permissions.canEditAccounts;
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [payRefMap, setPayRefMap] = useState<Record<string, string>>({});
  const [payMethodMap, setPayMethodMap] = useState<Record<string, 'mpesa' | 'bank'>>({});
  const [feeEdits, setFeeEdits] = useState<Record<string, string>>({});
  const [creditInvoiceId, setCreditInvoiceId] = useState<string | null>(null);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');

  const totalBilled = data.invoices.reduce((sum, i) => sum + i.totalKes, 0);
  const totalCollected = data.invoices.reduce((sum, i) => sum + i.paidKes, 0);
  const unpaidCount = data.invoices.filter((i) => i.status === 'unpaid').length;

  const handleSaveFee = async (feeId: string, fallbackAmt: number) => {
    setFeedback(null);
    const amountKes = Number(feeEdits[feeId] ?? fallbackAmt);
    try {
      await apiRequest(`/api/accounts/fees/${feeId}`, {
        method: 'PUT',
        body: JSON.stringify({ amountKes }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Fee schedule updated and logged in the audit trail.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update blocked.' });
    }
  };

  const handleRecordPayment = async (invoiceId: string, remainingKes: number) => {
    setFeedback(null);
    try {
      const out = await apiRequest<{ receipt: { receiptNumber: string } }>(
        `/api/accounts/invoices/${invoiceId}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            method: payMethodMap[invoiceId] || 'mpesa',
            reference: payRefMap[invoiceId] || `MP${Date.now().toString().slice(-6)}`,
            amountKes: remainingKes,
          }),
        }
      );
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Payment recorded. Receipt ${out.receipt.receiptNumber} issued and farmer certificate access unlocked.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Payment failed.' });
    }
  };

  const handleReversePayment = async (paymentId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/accounts/payments/${paymentId}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Reversed by Accounts — farmer access withdrawn' }),
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Payment reversed. Farmer certificate view/download access has been withdrawn on the server.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Reversal failed.' });
    }
  };

  const handleIssueCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditInvoiceId) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/accounts/invoices/${creditInvoiceId}/credit-notes`, {
        method: 'POST',
        body: JSON.stringify({ amountKes: Number(creditAmount), reason: creditReason }),
      });
      await onRefresh();
      setCreditInvoiceId(null);
      setCreditAmount('');
      setCreditReason('');
      setFeedback({ type: 'ok', text: 'Credit note issued without overwriting the original invoice.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Credit note failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#17211C]">Accounts & Billing Console</h2>
        <p className="text-sm text-[#56635C] mt-1">
          Issued invoices are never overwritten. Corrections are recorded as credit notes. Only the Accountant and CEO can write to accounts tables.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 flex items-center gap-3 text-sm text-amber-900">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <div>
            <strong>Read-only for {data.user.role.replace('_', ' ')}:</strong>{' '}
            Write access to fees, invoices, payments, and credit notes is strictly blocked on the server for IT Admin and Staff accounts.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#BCE0CD] bg-[#EAF4EF] text-[#145338]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Total Invoiced</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#17211C]">
            KES {totalBilled.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Total Collected</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#1F6E4A]">
            KES {totalCollected.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Unpaid Invoices</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {unpaidCount}
          </p>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E5E0]">
          <h3 className="text-base font-semibold text-[#17211C]">Invoices & Payments</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                <th className="py-2.5 px-6 font-medium">Invoice</th>
                <th className="py-2.5 px-4 font-medium">Farm & Item</th>
                <th className="py-2.5 px-4 font-medium text-right">Total (KES)</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-6 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv) => {
                const farm = data.farms.find((f) => f.id === inv.farmId);
                const remaining = Math.max(0, inv.totalKes - inv.paidKes);
                return (
                  <tr key={inv.id} className="border-b border-[#EEF0EC]">
                    <td className="py-3 px-6 font-mono text-xs tabular-nums">
                      {inv.invoiceNumber}
                      <p className="text-[11px] text-[#56635C] capitalize">{inv.purpose.replace('_', ' ')}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#17211C]">{farm?.name}</p>
                      <p className="text-xs text-[#56635C]">{inv.lines[0]?.description}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {inv.totalKes.toLocaleString()}
                      {inv.paidKes > 0 && inv.paidKes < inv.totalKes && (
                        <p className="text-[11px] text-[#56635C]">Paid {inv.paidKes.toLocaleString()}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium capitalize">
                      <span
                        className={
                          inv.status === 'paid'
                            ? 'text-[#1F6E4A]'
                            : inv.status === 'reversed'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      {canEdit && (inv.status === 'unpaid' || inv.status === 'reversed') && (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <select
                            aria-label={`Payment method for ${inv.invoiceNumber}`}
                            value={payMethodMap[inv.id] || 'mpesa'}
                            onChange={(e) =>
                              setPayMethodMap((m) => ({
                                ...m,
                                [inv.id]: e.target.value as 'mpesa' | 'bank',
                              }))
                            }
                            className="rounded border border-[#D4D9D2] px-2 py-1 text-xs bg-white"
                          >
                            <option value="mpesa">M-Pesa</option>
                            <option value="bank">Bank</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Ref code"
                            value={payRefMap[inv.id] || ''}
                            onChange={(e) =>
                              setPayRefMap((m) => ({ ...m, [inv.id]: e.target.value }))
                            }
                            className="w-24 rounded border border-[#D4D9D2] px-2 py-1 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleRecordPayment(inv.id, remaining)}
                            className="inline-flex items-center gap-1 rounded bg-[#1F6E4A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#18583B]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Paid
                          </button>
                        </div>
                      )}
                      {canEdit && inv.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCreditInvoiceId(inv.id);
                            setCreditAmount(String(inv.totalKes));
                          }}
                          className="text-xs font-medium text-[#56635C] hover:text-[#17211C] hover:underline"
                        >
                          Issue Credit Note
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payments Ledger with Reversal */}
      <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E5E0]">
          <h3 className="text-base font-semibold text-[#17211C]">Recorded Payments</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                <th className="py-2.5 px-6 font-medium">Reference</th>
                <th className="py-2.5 px-4 font-medium">Invoice</th>
                <th className="py-2.5 px-4 font-medium text-right">Amount (KES)</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-6 font-medium text-right">Control</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((p) => {
                const inv = data.invoices.find((i) => i.id === p.invoiceId);
                return (
                  <tr key={p.id} className="border-b border-[#EEF0EC]">
                    <td className="py-3 px-6 font-mono text-xs uppercase">
                      {p.method} · {p.reference}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">{inv?.invoiceNumber}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {p.amountKes.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium capitalize">
                      <span className={p.status === 'completed' ? 'text-[#1F6E4A]' : 'text-red-700'}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      {canEdit && p.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleReversePayment(p.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reverse Payment
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Price / Fee Schedule */}
      <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center gap-2">
          <Banknote className="w-4 h-4 text-[#1F6E4A]" />
          <h3 className="text-base font-semibold text-[#17211C]">Fee Schedule by Class</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                <th className="py-2.5 px-6 font-medium">Code</th>
                <th className="py-2.5 px-4 font-medium">Description</th>
                <th className="py-2.5 px-4 font-medium">Class</th>
                <th className="py-2.5 px-6 font-medium text-right">Amount (KES)</th>
              </tr>
            </thead>
            <tbody>
              {data.feeSchedule.map((f) => (
                <tr key={f.id} className="border-b border-[#EEF0EC]">
                  <td className="py-3 px-6 font-mono text-xs">{f.code}</td>
                  <td className="py-3 px-4 text-[#17211C]">{f.label}</td>
                  <td className="py-3 px-4 text-xs text-[#56635C]">{f.animalClass || 'Farm'}</td>
                  <td className="py-3 px-6 text-right">
                    <div className="inline-flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        value={feeEdits[f.id] ?? String(f.amountKes)}
                        onChange={(e) =>
                          setFeeEdits((prev) => ({ ...prev, [f.id]: e.target.value }))
                        }
                        className="w-24 rounded border border-[#D4D9D2] px-2 py-1 text-right font-mono text-xs tabular-nums disabled:bg-[#F6F7F5]"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleSaveFee(f.id, f.amountKes)}
                          className="rounded border border-[#D4D9D2] px-2.5 py-1 text-xs font-medium text-[#17211C] hover:bg-[#F0F2EF]"
                        >
                          Save
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit Note Modal */}
      {creditInvoiceId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleIssueCreditNote}
            className="w-full max-w-md rounded-xl bg-white border border-[#E2E5E0] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-semibold text-[#17211C]">Issue Credit Note</h3>
            <p className="text-xs text-[#56635C]">
              Preserves the original invoice record permanently while adjusting the billed balance.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Credit Amount (KES)
              </label>
              <input
                type="number"
                required
                min={1}
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">Reason</label>
              <input
                type="text"
                required
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="e.g. Duplicate fee adjustment"
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreditInvoiceId(null)}
                className="rounded-lg border border-[#D4D9D2] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white"
              >
                Issue Credit Note
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
