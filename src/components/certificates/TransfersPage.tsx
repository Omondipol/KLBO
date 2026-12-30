import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  CheckSquare,
  Clock,
  CreditCard,
  Download,
  FileText,
  Mail,
  Search,
  ShieldCheck,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import type { OwnershipTransfer, OwnershipTransferStatus, User } from '../../domain/types';
import {
  foundationApi,
  type TransferAnimalOption,
  type TransferRecipientOption,
} from '../../lib/foundationApi';
import {
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SkeletonTable,
  TextField,
} from '../ds/Primitives';

interface TransfersPageProps {
  currentUser: User;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenAnimal?: (animalId: string) => void;
}

const STATUS_BADGE: Record<OwnershipTransferStatus, { label: string; cls: string }> = {
  pending_payment: {
    label: 'Pending Transfer Fee',
    cls: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  pending_verification: {
    label: 'Awaiting Verification',
    cls: 'bg-sky-50 text-sky-800 border border-sky-200',
  },
  verified: {
    label: 'Verified · Letter Issued',
    cls: 'bg-[#EEF6E8] text-[#24520E] border border-[#C6E5AC]',
  },
  rejected: {
    label: 'Rejected',
    cls: 'bg-red-50 text-red-700 border border-red-200',
  },
};

export function TransfersPage({ currentUser, onToast, onOpenAnimal }: TransfersPageProps) {
  const isStaff = currentUser.role === 'staff';
  const canVerify = currentUser.role === 'staff' || currentUser.role === 'ceo';
  const canInitiate =
    currentUser.role === 'farmer' || currentUser.role === 'staff' || currentUser.role === 'ceo';
  const canPay =
    currentUser.role === 'farmer' ||
    currentUser.role === 'staff' ||
    currentUser.role === 'ceo' ||
    currentUser.role === 'accountant';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [transfers, setTransfers] = useState<OwnershipTransfer[]>([]);
  const [animals, setAnimals] = useState<TransferAnimalOption[]>([]);
  const [transferFeeKes, setTransferFeeKes] = useState<number | null>(null);
  const [feeRedactedForRole, setFeeRedactedForRole] = useState(isStaff);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Search-to-reveal recipient state (shows zero other farms until user types)
  const [recipientQuery, setRecipientQuery] = useState('');
  const [searchingRecipients, setSearchingRecipients] = useState(false);
  const [recipientResults, setRecipientResults] = useState<TransferRecipientOption[]>([]);
  const [selectedRecipient, setSelectedRecipient] = useState<TransferRecipientOption | null>(null);

  // Payment modal/panel state for fee-first settlement
  const [payingTransfer, setPayingTransfer] = useState<OwnershipTransfer | null>(null);
  const [payMethod, setPayMethod] = useState<'mpesa' | 'card' | 'bank'>('mpesa');
  const [payReference, setPayReference] = useState('');
  const [bankSlipDataUrl, setBankSlipDataUrl] = useState<string | undefined>();
  const [bankSlipName, setBankSlipName] = useState<string | undefined>();
  const [paying, setPaying] = useState(false);

  // Verification / Rejection state
  const [actingTransferId, setActingTransferId] = useState<string | null>(null);
  const [rejectingTransfer, setRejectingTransfer] = useState<OwnershipTransfer | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending_payment' | 'pending_verification' | 'verified'
  >('all');

  async function loadData() {
    setLoading(true);
    try {
      const res = await foundationApi.listTransfers();
      setTransfers(res.transfers);
      setAnimals(res.animals);
      setTransferFeeKes(res.transferFeeKes ?? null);
      setFeeRedactedForRole(Boolean(res.feeRedactedForRole || isStaff));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load transfers.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only search other farms after the user starts typing a farmer, farm, or business name
  const selectedIdsKey = selectedIds.join(',');
  useEffect(() => {
    const q = recipientQuery.trim();
    if (!q || selectedRecipient) {
      setRecipientResults([]);
      setSearchingRecipients(false);
      return;
    }
    let cancelled = false;
    setSearchingRecipients(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await foundationApi.searchTransferRecipients(
          q,
          selectedIds.length > 0 ? selectedIds : undefined
        );
        if (!cancelled) {
          setRecipientResults(res.recipients);
        }
      } catch {
        if (!cancelled) setRecipientResults([]);
      } finally {
        if (!cancelled) setSearchingRecipients(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [recipientQuery, selectedIdsKey, selectedRecipient, selectedIds]);

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return animals;
    return animals.filter((a) =>
      [a.name, a.kNumber || '', a.earTag, a.currentOwnerName, a.farmName, a.breedName]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [animals, search]);

  const filteredTransfers = useMemo(() => {
    if (statusFilter === 'all') return transfers;
    return transfers.filter((t) => (t.status ?? 'verified') === statusFilter);
  }, [transfers, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: transfers.length,
      pending_payment: transfers.filter((t) => t.status === 'pending_payment').length,
      pending_verification: transfers.filter((t) => t.status === 'pending_verification').length,
      verified: transfers.filter((t) => (t.status ?? 'verified') === 'verified').length,
    };
  }, [transfers]);

  function toggleAnimal(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAllFiltered() {
    const filteredIds = filteredAnimals.map((a) => a.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...filteredIds])]);
    }
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!canInitiate) return;
    if (selectedIds.length === 0) {
      onToast('Select at least one verified animal to transfer.', 'error');
      return;
    }
    if (!selectedRecipient) {
      onToast(
        'Type a recipient farmer, farm, or business name and select another registered farm.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await foundationApi.createTransfer({
        animalIds: selectedIds,
        transferDate,
        newOwnerFarmId: selectedRecipient.farmId,
      });

      setSelectedIds([]);
      setSelectedRecipient(null);
      setRecipientQuery('');
      setRecipientResults([]);
      await loadData();

      if (res.transfer.status === 'pending_payment') {
        onToast(
          `Transfer request ${res.transfer.letterNumber} created. Complete transfer fee payment next so KLBA can verify and issue the transfer letter.`,
          'info'
        );
        if (canPay) {
          setPayingTransfer(res.transfer);
          setPayMethod('mpesa');
          setPayReference('');
          setBankSlipDataUrl(undefined);
          setBankSlipName(undefined);
        }
      } else {
        onToast(
          `Transfer request ${res.transfer.letterNumber} submitted for KLBA verification.`,
          'success'
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Transfer request failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePayFeeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payingTransfer) return;
    if (payMethod === 'bank' && !payReference.trim() && !bankSlipDataUrl) {
      onToast('Enter a bank reference or upload a bank slip.', 'error');
      return;
    }
    setPaying(true);
    try {
      const res = await foundationApi.payTransferFee(payingTransfer.id, {
        method: payMethod,
        reference: payReference.trim() || undefined,
        bankSlipDataUrl,
        bankSlipName,
      });
      onToast(
        isStaff
          ? `Transfer fee marked Paid for ${res.transfer.letterNumber}. Request is now ready for verification.`
          : `Transfer fee paid (${res.receipt?.receiptNumber || 'confirmed'}). Request ${res.transfer.letterNumber} is now awaiting verification.`,
        'success'
      );
      setPayingTransfer(null);
      setPayReference('');
      setBankSlipDataUrl(undefined);
      setBankSlipName(undefined);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setPaying(false);
    }
  }

  async function handleVerify(trf: OwnershipTransfer) {
    if (!canVerify) return;
    setActingTransferId(trf.id);
    try {
      const res = await foundationApi.verifyTransfer(trf.id);
      const emailCount = res.emailedRecipients?.length ?? 0;
      onToast(
        `Verified ${res.transfer.letterNumber} and sent the Transfer Certificate Letter to ${emailCount} farmer email(s).`,
        'success'
      );
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setActingTransferId(null);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectingTransfer || !rejectReason.trim()) {
      onToast('Enter a reason for rejection.', 'error');
      return;
    }
    setActingTransferId(rejectingTransfer.id);
    try {
      await foundationApi.rejectTransfer(rejectingTransfer.id, rejectReason.trim());
      onToast(`Transfer ${rejectingTransfer.letterNumber} rejected.`, 'info');
      setRejectingTransfer(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Rejection failed.', 'error');
    } finally {
      setActingTransferId(null);
    }
  }

  async function handleDownloadLetter(transfer: OwnershipTransfer) {
    try {
      await foundationApi.downloadTransferLetterPdf(
        transfer.id,
        `${transfer.letterNumber}.pdf`
      );
      onToast(`Downloaded ${transfer.letterNumber}.pdf`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    }
  }

  function handleBankSlipFileChange(file: File | null) {
    if (!file) {
      setBankSlipDataUrl(undefined);
      setBankSlipName(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBankSlipDataUrl(reader.result);
        setBankSlipName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  const estimatedTotalKes =
    !feeRedactedForRole && transferFeeKes !== null && transferFeeKes > 0
      ? transferFeeKes * selectedIds.length
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">Ownership Transfers</h1>
          <p className="text-sm text-[#585858] mt-1">
            Transfer verified animals to another registered farm. Transfer fee must be paid first
            before KLBA verification and issuance of the official transfer letter to both farmers&apos;
            emails.
          </p>
        </div>
        {!feeRedactedForRole && transferFeeKes !== null && transferFeeKes > 0 && (
          <div className="text-sm text-[#3E7D1F] font-semibold bg-[#F1FAE9] border border-[#C6E5AC] px-3 py-1.5 rounded-lg">
            Transfer Fee: KES {transferFeeKes.toLocaleString()} / animal
          </div>
        )}
      </div>

      {canInitiate && (
        <form onSubmit={handleSubmitRequest} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#111111]">
                1. Select Verified Animals ({selectedIds.length} selected)
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search K no., ear tag, animal…"
                    className="pl-9 pr-3 py-1.5 text-sm border border-[#D4DACF] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3E7D1F]"
                  />
                </div>
                <Button type="button" variant="secondary" onClick={toggleAllFiltered}>
                  Toggle all
                </Button>
              </div>
            </div>

            {loading ? (
              <SkeletonTable rows={5} />
            ) : filteredAnimals.length === 0 ? (
              <EmptyState
                message={
                  currentUser.role === 'farmer'
                    ? 'No verified animals on your farm match this search.'
                    : 'No verified animals match your search.'
                }
                actionLabel={search ? 'Clear search' : 'Refresh'}
                onAction={search ? () => setSearch('') : loadData}
              />
            ) : (
              <div className="overflow-x-auto max-h-80 border border-[#E1E7DC] rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F4F9F0] text-xs uppercase text-[#585858] sticky top-0">
                    <tr>
                      <th className="p-2.5 w-10"></th>
                      <th className="p-2.5">K No.</th>
                      <th className="p-2.5">Animal / Tag</th>
                      <th className="p-2.5">Grade</th>
                      <th className="p-2.5">Current Farm / Owner</th>
                      <th className="p-2.5">Breeder / 1st Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EA]">
                    {filteredAnimals.map((a) => {
                      const checked = selectedIds.includes(a.id);
                      return (
                        <tr
                          key={a.id}
                          onClick={() => toggleAnimal(a.id)}
                          className={`cursor-pointer transition-colors ${
                            checked ? 'bg-[#F1FAE9]' : 'hover:bg-[#FAFBF8]'
                          }`}
                        >
                          <td className="p-2.5">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#3E7D1F]" />
                            ) : (
                              <Square className="w-4 h-4 text-[#999999]" />
                            )}
                          </td>
                          <td className="p-2.5">
                            <KNumberTag value={a.kNumber || '—'} />
                          </td>
                          <td className="p-2.5">
                            <div className="font-semibold text-[#111111]">{a.name}</div>
                            <div className="text-xs text-[#666666]">
                              {a.earTag} · {a.breedName}
                            </div>
                          </td>
                          <td className="p-2.5 text-xs font-medium">{a.animalClass}</td>
                          <td className="p-2.5 text-xs text-[#333333]">
                            <div className="font-medium">{a.farmName}</div>
                            <div className="text-[#666666]">{a.currentOwnerName}</div>
                          </td>
                          <td className="p-2.5 text-xs text-[#585858]">{a.breederName}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">2. Recipient Farm & Fee</h2>

            <TextField
              id="transfer-date"
              label="Transfer Date"
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              required
            />

            <div className="space-y-2">
              <label
                htmlFor="recipient-farm-search"
                className="block text-sm font-medium text-[#17211C]"
              >
                Find Recipient Farm *
              </label>
              {selectedRecipient ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#C6E5AC] bg-[#F1FAE9] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#17211C] truncate">
                      {selectedRecipient.farmName}
                    </p>
                    <p className="text-xs text-[#4C6640] truncate">
                      {selectedRecipient.ownerName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRecipient(null);
                      setRecipientQuery('');
                      setRecipientResults([]);
                    }}
                    aria-label="Clear selected recipient farm"
                    className="p-1 rounded-md text-[#4C6640] hover:bg-[#DCEFCC]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="recipient-farm-search"
                      type="text"
                      value={recipientQuery}
                      onChange={(e) => setRecipientQuery(e.target.value)}
                      placeholder="Type farmer, farm, or business name…"
                      autoComplete="off"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4DACF] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3E7D1F]"
                    />
                  </div>
                  <p className="text-xs text-[#666666]">
                    Start typing another farmer, farm, or business name to search. Only farm and
                    owner names are shown — you cannot transfer to your own farm.
                  </p>

                  {recipientQuery.trim().length > 0 && (
                    <div
                      data-testid="recipient-search-results"
                      className="border border-[#E1E7DC] rounded-lg bg-white max-h-48 overflow-y-auto divide-y divide-[#EEF2EA]"
                    >
                      {searchingRecipients ? (
                        <p className="p-3 text-xs text-[#666666]">Searching registered farms…</p>
                      ) : recipientResults.length === 0 ? (
                        <p className="p-3 text-xs text-[#666666]">
                          No eligible recipient farm matches &ldquo;{recipientQuery.trim()}&rdquo;.
                        </p>
                      ) : (
                        recipientResults.map((rec) => (
                          <button
                            key={rec.farmId}
                            type="button"
                            onClick={() => {
                              setSelectedRecipient(rec);
                              setRecipientResults([]);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-[#F4F9F0] transition-colors"
                          >
                            <div className="text-sm font-semibold text-[#111111]">
                              {rec.farmName}
                            </div>
                            <div className="text-xs text-[#585858]">{rec.ownerName}</div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {selectedIds.length > 0 && (
              <div className="p-3 rounded-lg bg-[#F4F9F0] border border-[#D9DED5] text-sm">
                <div className="flex justify-between">
                  <span className="text-[#585858]">Transfer fee</span>
                  <span className="font-bold text-[#111111]">
                    {feeRedactedForRole
                      ? 'Fee required before verification'
                      : estimatedTotalKes !== null
                      ? `KES ${estimatedTotalKes.toLocaleString()}`
                      : 'No fee'}
                  </span>
                </div>
                <div className="text-xs text-[#666666] mt-0.5">
                  Payment is processed first before KLBA verifies ownership and emails both farmers.
                </div>
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || selectedIds.length === 0 || !selectedRecipient}
            >
              <ArrowRightLeft className="w-4 h-4 mr-1.5" />
              {submitting
                ? 'Submitting Request…'
                : `Request Transfer (${selectedIds.length || 0} Animal${selectedIds.length === 1 ? '' : 's'})`}
            </Button>
          </Card>
        </form>
      )}

      {payingTransfer && (
        <Card className="p-5 border-2 border-[#3E7D1F] bg-[#FAFDF7] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#111111] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#3E7D1F]" />
                Process Transfer Fee — {payingTransfer.letterNumber}
              </h2>
              <p className="text-xs text-[#585858] mt-0.5">
                {payingTransfer.previousOwnerName} &rarr;{' '}
                {payingTransfer.newOwnerFarmName || payingTransfer.newOwnerName} (
                {payingTransfer.animals.length} animal(s))
                {!feeRedactedForRole &&
                payingTransfer.transferFeeKes !== null &&
                payingTransfer.transferFeeKes !== undefined
                  ? ` · Amount due: KES ${Number(payingTransfer.transferFeeKes).toLocaleString()}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPayingTransfer(null)}
              className="text-xs font-medium text-[#585858] hover:text-[#111111]"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handlePayFeeSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="transfer-pay-method" className="block text-xs font-medium text-[#17211C] mb-1">
                Payment Method
              </label>
              <select
                id="transfer-pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as 'mpesa' | 'card' | 'bank')}
                className="w-full rounded-lg border border-[#D4DACF] bg-white px-3 py-2 text-sm"
              >
                <option value="mpesa">M-Pesa STK Push</option>
                <option value="card">Debit / Credit Card</option>
                <option value="bank">Bank Deposit / EFT Slip</option>
              </select>
            </div>

            <TextField
              id="transfer-pay-ref"
              label={payMethod === 'bank' ? 'Bank Reference / Slip No.' : 'Transaction Reference (optional)'}
              value={payReference}
              onChange={(e) => setPayReference(e.target.value)}
              placeholder={payMethod === 'mpesa' ? 'Auto-generated if blank' : 'e.g. BNK-402911'}
            />

            <div className="flex items-center gap-2">
              {payMethod === 'bank' && (
                <label className="text-xs text-[#3E7D1F] font-medium cursor-pointer underline">
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    className="sr-only"
                    onChange={(e) => handleBankSlipFileChange(e.target.files?.[0] || null)}
                  />
                  {bankSlipName ? bankSlipName : 'Attach slip'}
                </label>
              )}
              <Button type="submit" disabled={paying} className="w-full">
                {paying ? 'Processing Payment…' : 'Pay Transfer Fee Now'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {rejectingTransfer && (
        <Card className="p-5 border-2 border-red-300 bg-red-50/40 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-red-900">
              Reject Ownership Transfer — {rejectingTransfer.letterNumber}
            </h2>
            <button
              type="button"
              onClick={() => {
                setRejectingTransfer(null);
                setRejectReason('');
              }}
              className="text-xs text-[#585858]"
            >
              Cancel
            </button>
          </div>
          <form onSubmit={handleRejectSubmit} className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[260px]">
              <TextField
                id="transfer-reject-reason"
                label="Rejection Reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this ownership transfer cannot be verified…"
                required
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              disabled={actingTransferId === rejectingTransfer.id}
            >
              Confirm Rejection
            </Button>
          </form>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#3E7D1F]" />
            <h2 className="text-base font-bold text-[#111111]">
              Ownership Transfer Queue &amp; Certificate Letters ({transfers.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `All (${counts.all})`],
                ['pending_payment', `Pending Fee (${counts.pending_payment})`],
                ['pending_verification', `Awaiting Verification (${counts.pending_verification})`],
                ['verified', `Verified Letters (${counts.verified})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === key
                    ? 'bg-[#3E7D1F] text-white'
                    : 'bg-[#F4F9F0] text-[#355E20] hover:bg-[#E4F1D9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <SkeletonTable rows={3} />
        ) : filteredTransfers.length === 0 ? (
          <EmptyState
            message="No ownership transfers in this view yet."
            actionLabel="Refresh list"
            onAction={loadData}
          />
        ) : (
          <div className="overflow-x-auto border border-[#E1E7DC] rounded-lg">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F9F0] text-xs uppercase text-[#585858]">
                <tr>
                  <th className="p-3">Ref / Date</th>
                  <th className="p-3">From &rarr; To</th>
                  <th className="p-3">Animals</th>
                  <th className="p-3">Fee Status</th>
                  <th className="p-3">Verification</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EA]">
                {filteredTransfers.map((trf) => {
                  const status = trf.status ?? 'verified';
                  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.verified;
                  const feePaid = trf.paymentStatus === 'paid' || trf.paymentStatus === 'waived';
                  return (
                    <tr key={trf.id} className="hover:bg-[#FAFBF8] align-top">
                      <td className="p-3">
                        <div className="font-mono font-semibold text-[#111111]">
                          {trf.letterNumber}
                        </div>
                        <div className="text-xs text-[#666666]">
                          {new Date(trf.transferDate).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </td>

                      <td className="p-3">
                        <div className="text-xs text-[#585858]">
                          From: <span className="font-medium text-[#111111]">{trf.previousOwnerName}</span>
                        </div>
                        <div className="text-xs text-[#585858] mt-0.5">
                          To:{' '}
                          <span className="font-semibold text-[#111111]">
                            {trf.newOwnerFarmName || trf.newOwnerName}
                          </span>
                          {trf.newOwnerFarmName && trf.newOwnerName !== trf.newOwnerFarmName
                            ? ` (${trf.newOwnerName})`
                            : ''}
                        </div>
                      </td>

                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5">
                          {trf.animals.map((a) => (
                            <button
                              key={a.animalId}
                              type="button"
                              onClick={() => onOpenAnimal?.(a.animalId)}
                              className="text-xs font-mono px-2 py-0.5 rounded bg-[#EEF6E8] text-[#24520E] hover:bg-[#DCF0CD]"
                            >
                              {a.kNumber || a.earTag} · {a.name}
                            </button>
                          ))}
                        </div>
                      </td>

                      <td className="p-3 text-xs">
                        {feePaid ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#24520E] bg-[#EEF6E8] px-2 py-0.5 rounded-md">
                              <CheckCircle2 className="w-3 h-3" />
                              Paid
                            </span>
                            {!feeRedactedForRole &&
                              trf.transferFeeKes !== null &&
                              trf.transferFeeKes !== undefined &&
                              trf.transferFeeKes > 0 && (
                                <div className="text-[#444444] font-medium">
                                  KES {Number(trf.transferFeeKes).toLocaleString()}
                                </div>
                              )}
                            {!feeRedactedForRole && trf.receiptNumber && (
                              <div className="font-mono text-[#666666]">{trf.receiptNumber}</div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md">
                              <Clock className="w-3 h-3" />
                              Unpaid
                            </span>
                            {!feeRedactedForRole &&
                              trf.transferFeeKes !== null &&
                              trf.transferFeeKes !== undefined &&
                              trf.transferFeeKes > 0 && (
                                <div className="text-[#444444] font-medium">
                                  KES {Number(trf.transferFeeKes).toLocaleString()}
                                </div>
                              )}
                          </div>
                        )}
                      </td>

                      <td className="p-3 text-xs space-y-1">
                        <span className={`inline-block font-semibold px-2 py-0.5 rounded-md ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {status === 'verified' && trf.emailedRecipients && trf.emailedRecipients.length > 0 && (
                          <div className="text-[11px] text-[#355E20] flex items-center gap-1">
                            <Mail className="w-3 h-3 shrink-0" />
                            Sent to {trf.emailedRecipients.length} farmer email(s)
                          </div>
                        )}
                        {status === 'rejected' && trf.rejectionReason && (
                          <div className="text-[11px] text-red-700">{trf.rejectionReason}</div>
                        )}
                      </td>

                      <td className="p-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          {status === 'pending_payment' && canPay && (
                            <Button
                              type="button"
                              onClick={() => {
                                setPayingTransfer(trf);
                                setPayMethod('mpesa');
                                setPayReference('');
                                setBankSlipDataUrl(undefined);
                                setBankSlipName(undefined);
                              }}
                            >
                              <CreditCard className="w-3.5 h-3.5 mr-1" />
                              Pay Transfer Fee
                            </Button>
                          )}

                          {status === 'pending_verification' && canVerify && (
                            <>
                              <Button
                                type="button"
                                disabled={actingTransferId === trf.id}
                                onClick={() => handleVerify(trf)}
                              >
                                <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                                {actingTransferId === trf.id
                                  ? 'Verifying…'
                                  : 'Verify & Issue Letter'}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={actingTransferId === trf.id}
                                onClick={() => {
                                  setRejectingTransfer(trf);
                                  setRejectReason('');
                                }}
                              >
                                <XCircle className="w-3.5 h-3.5 mr-1" />
                                Reject
                              </Button>
                            </>
                          )}

                          {status === 'verified' && (
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => handleDownloadLetter(trf)}
                            >
                              <Download className="w-3.5 h-3.5 mr-1" />
                              Letter PDF
                            </Button>
                          )}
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
    </div>
  );
}
