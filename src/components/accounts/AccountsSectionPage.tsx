import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Plus,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type AccountsAnimalLite,
  type AccountsFarmerLite,
  type AccountsFarmLite,
  type DailyPaymentsReportResponse,
  type UnpaidReportResponse,
} from '../../lib/foundationApi';
import type {
  AnimalClass,
  AuditLogEntry,
  CreditNote,
  FeeCategory,
  FeeScheduleItem,
  Invoice,
  Payment,
  Receipt,
  User,
} from '../../domain/types';

type AccountsTab = 'invoices' | 'prices' | 'reports' | 'feed';
type InvoiceFilter = 'all' | 'unpaid' | 'part_paid' | 'paid' | 'overdue' | 'cancelled';

function formatKes(value: number): string {
  return `KES ${Math.round(Number(value || 0)).toLocaleString('en-KE')}`;
}

function getBalance(inv: Invoice): number {
  return Math.max(0, Math.round(inv.totalKes - inv.paidKes - (inv.creditedKes ?? 0)));
}

function isOverdue(inv: Invoice): boolean {
  if (inv.status === 'paid' || inv.status === 'cancelled' || inv.status === 'credited') {
    return false;
  }
  if (getBalance(inv) <= 0 || !inv.dueDate) return false;
  return new Date(inv.dueDate).getTime() < Date.now();
}

function invoiceStatusChip(inv: Invoice): { kind: StatusKind; label: string } {
  if (isOverdue(inv)) return { kind: 'error', label: 'Overdue' };
  switch (inv.status) {
    case 'paid':
      return { kind: 'verified', label: 'Paid' };
    case 'part_paid':
      return { kind: 'pending', label: 'Part paid' };
    case 'credited':
      return { kind: 'verified', label: 'Credited' };
    case 'cancelled':
      return { kind: 'locked', label: 'Cancelled' };
    case 'reversed':
      return { kind: 'error', label: 'Reversed' };
    default:
      return { kind: 'pending', label: 'Issued' };
  }
}

function categoryLabel(cat: FeeCategory): string {
  switch (cat) {
    case 'farm_registration':
      return 'Farm registration';
    case 'animal_registration':
      return 'Animal registration';
    case 'upgrade_difference':
      return 'Upgrade difference';
    case 'lactation_certificate':
      return 'Lactation certificate';
    case 'transfer':
      return 'Transfer';
  }
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pay-${crypto.randomUUID()}`;
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AccountsSectionPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const isFarmer = currentUser.role === 'farmer';
  const isCeo = currentUser.role === 'ceo';

  const [tab, setTab] = useState<AccountsTab>('invoices');
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);

  const [feeSchedule, setFeeSchedule] = useState<FeeScheduleItem[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [farms, setFarms] = useState<AccountsFarmLite[]>([]);
  const [farmers, setFarmers] = useState<AccountsFarmerLite[]>([]);
  const [animals, setAnimals] = useState<AccountsAnimalLite[]>([]);
  const [changeFeed, setChangeFeed] = useState<AuditLogEntry[]>([]);

  // Invoice filters
  const [statusFilter, setStatusFilter] = useState<InvoiceFilter>('all');
  const [farmerSearch, setFarmerSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);

  // Payment modal
  const [payModalInvoice, setPayModalInvoice] = useState<Invoice | null>(null);
  const [payMethod, setPayMethod] = useState<'mpesa' | 'card' | 'bank'>('mpesa');
  const [payAmount, setPayAmount] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState('');
  const [bankSlipDataUrl, setBankSlipDataUrl] = useState<string | null>(null);
  const [bankSlipName, setBankSlipName] = useState('');
  const [confirmSlipNow, setConfirmSlipNow] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);

  // Credit note modal
  const [cnModalInvoice, setCnModalInvoice] = useState<Invoice | null>(null);
  const [cnAmount, setCnAmount] = useState('');
  const [cnReason, setCnReason] = useState('');
  const [submittingCn, setSubmittingCn] = useState(false);

  // Reverse payment modal
  const [reverseTarget, setReverseTarget] = useState<Payment | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [submittingReverse, setSubmittingReverse] = useState(false);

  // Certificate lock override modal
  const [overrideReason, setOverrideReason] = useState('');
  const [submittingOverride, setSubmittingOverride] = useState(false);

  // Price table state
  const [showPriceHistory, setShowPriceHistory] = useState(false);
  const [feeEdits, setFeeEdits] = useState<Record<string, string>>({});
  const [savingFeeId, setSavingFeeId] = useState<string | null>(null);
  const [addFeeOpen, setAddFeeOpen] = useState(false);
  const [newFeeCode, setNewFeeCode] = useState('');
  const [newFeeLabel, setNewFeeLabel] = useState('');
  const [newFeeCategory, setNewFeeCategory] = useState<FeeCategory>('animal_registration');
  const [newFeeGroup, setNewFeeGroup] = useState('ALL');
  const [newFeeClass, setNewFeeClass] = useState<string>('');
  const [newFeeAmount, setNewFeeAmount] = useState('');
  const [creatingFee, setCreatingFee] = useState(false);

  // Reports state
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dailyReport, setDailyReport] = useState<DailyPaymentsReportResponse | null>(null);
  const [unpaidReport, setUnpaidReport] = useState<UnpaidReportResponse | null>(null);
  const [loadingReports, setLoadingReports] = useState(false);

  const isRestrictedRole = currentUser.role === 'staff';

  const loadAccounts = useCallback(async () => {
    if (isRestrictedRole) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await foundationApi.getAccounts();
      setCanEdit(res.canEdit);
      setFeeSchedule(res.feeSchedule);
      setInvoices(res.invoices);
      setPayments(res.payments);
      setReceipts(res.receipts);
      setCreditNotes(res.creditNotes);
      setFarms(res.farms);
      setFarmers(res.farmers);
      setAnimals(res.animals);
      setChangeFeed(res.accountsFeed);

      const drafts: Record<string, string> = {};
      for (const f of res.feeSchedule) {
        if (f.active !== false) drafts[f.id] = String(f.amountKes);
      }
      setFeeEdits(drafts);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [isRestrictedRole, onShowToast]);

  const loadReports = useCallback(
    async (date?: string) => {
      if (isFarmer || isRestrictedRole) return;
      setLoadingReports(true);
      try {
        const [daily, unpaid] = await Promise.all([
          foundationApi.getDailyPaymentsReport(date || undefined),
          foundationApi.getUnpaidReport(),
        ]);
        setDailyReport(daily);
        setUnpaidReport(unpaid);
      } catch (err) {
        onShowToast('error', err instanceof Error ? err.message : 'Failed to load reports.');
      } finally {
        setLoadingReports(false);
      }
    },
    [isFarmer, isRestrictedRole, onShowToast]
  );

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (tab === 'reports' && !isFarmer && !isRestrictedRole) {
      void loadReports('');
    }
  }, [tab, isFarmer, isRestrictedRole, loadReports]);

  const farmById = useMemo(() => new Map(farms.map((f) => [f.id, f])), [farms]);
  const farmerById = useMemo(() => new Map(farmers.map((f) => [f.id, f])), [farmers]);
  const animalById = useMemo(() => new Map(animals.map((a) => [a.id, a])), [animals]);

  const filteredInvoices = useMemo(() => {
    const q = farmerSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      const overdue = isOverdue(inv);
      if (statusFilter === 'paid' && inv.status !== 'paid') return false;
      if (
        statusFilter === 'unpaid' &&
        !(inv.status === 'issued' || inv.status === 'unpaid' || inv.status === 'reversed')
      ) {
        return false;
      }
      if (statusFilter === 'part_paid' && inv.status !== 'part_paid') return false;
      if (statusFilter === 'overdue' && !overdue) return false;
      if (statusFilter === 'cancelled' && inv.status !== 'cancelled') return false;

      const invDate = inv.issuedAt.slice(0, 10);
      if (dateFrom && invDate < dateFrom) return false;
      if (dateTo && invDate > dateTo) return false;

      if (q) {
        const farmerName = (farmerById.get(inv.farmerId)?.fullName ?? inv.farmerName ?? '').toLowerCase();
        const farmName = (farmById.get(inv.farmId)?.name ?? '').toLowerCase();
        const animalName = (inv.animalName ?? '').toLowerCase();
        const hay = `${inv.invoiceNumber} ${farmerName} ${farmName} ${animalName} ${inv.kNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, statusFilter, farmerSearch, dateFrom, dateTo, farmById, farmerById]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId]
  );

  const selectedAnimal = useMemo(() => {
    if (!selectedInvoice?.animalId) return null;
    return animalById.get(selectedInvoice.animalId) ?? null;
  }, [selectedInvoice, animalById]);

  const totalBilled = useMemo(() => invoices.reduce((s, i) => s + i.totalKes, 0), [invoices]);
  const totalCollected = useMemo(() => invoices.reduce((s, i) => s + i.paidKes, 0), [invoices]);
  const totalOutstanding = useMemo(() => invoices.reduce((s, i) => s + getBalance(i), 0), [invoices]);

  const openPayModal = (inv: Invoice) => {
    setPayModalInvoice(inv);
    setPayMethod('mpesa');
    setPayAmount(String(getBalance(inv)));
    setPayReference('');
    setPayIdempotencyKey(generateIdempotencyKey());
    setBankSlipDataUrl(null);
    setBankSlipName('');
    setConfirmSlipNow(false);
  };

  const handleBankSlipPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('error', 'Bank slip must be 5 MB or smaller.');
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
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    setSubmittingPay(true);
    try {
      const res = await foundationApi.recordInvoicePayment(payModalInvoice.id, {
        method: payMethod,
        amountKes: Number(payAmount),
        reference: payReference.trim() || undefined,
        idempotencyKey: payIdempotencyKey,
        bankSlipDataUrl: payMethod === 'bank' ? bankSlipDataUrl ?? undefined : undefined,
        bankSlipName: payMethod === 'bank' ? bankSlipName || undefined : undefined,
        confirmImmediately: payMethod === 'bank' ? confirmSlipNow : true,
      });
      if (res.duplicate) {
        onShowToast('info', 'Duplicate payment key detected — existing receipt returned.');
      } else if (res.receipt) {
        onShowToast(
          'success',
          `Payment recorded. Receipt ${res.receipt.receiptNumber} generated and emailed.`
        );
      } else {
        onShowToast('success', 'Bank slip uploaded. Confirm it once cleared to issue receipt.');
      }
      setPayModalInvoice(null);
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleConfirmSlip = async (paymentId: string) => {
    try {
      const res = await foundationApi.confirmBankSlipPayment(paymentId);
      onShowToast('success', `Bank slip confirmed. Receipt ${res.receipt.receiptNumber} issued.`);
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Confirmation failed.');
    }
  };

  const handleReversePayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setSubmittingReverse(true);
    try {
      await foundationApi.reversePayment(
        reverseTarget.id,
        reverseReason.trim() || 'Reversed by Accounts'
      );
      onShowToast('success', 'Payment reversed. Registration certificate lock restored.');
      setReverseTarget(null);
      setReverseReason('');
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Reversal failed.');
    } finally {
      setSubmittingReverse(false);
    }
  };

  const handleIssueCreditNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!cnModalInvoice) return;
    setSubmittingCn(true);
    try {
      const res = await foundationApi.issueCreditNote(cnModalInvoice.id, {
        amountKes: Number(cnAmount),
        reason: cnReason.trim(),
      });
      onShowToast('success', `Credit note ${res.creditNote.creditNoteNumber} issued.`);
      setCnModalInvoice(null);
      setCnAmount('');
      setCnReason('');
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not issue credit note.');
    } finally {
      setSubmittingCn(false);
    }
  };

  const handleToggleCertRelease = async (animal: AccountsAnimalLite, release: boolean) => {
    setSubmittingOverride(true);
    try {
      await foundationApi.overrideCertificateRelease(animal.id, {
        released: release,
        reason: overrideReason.trim() || `Manual ${release ? 'release' : 'lock'} by ${currentUser.role}`,
      });
      onShowToast(
        'success',
        `Certificate release ${release ? 'unlocked' : 'locked'} for ${animal.name}.`
      );
      setOverrideReason('');
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Override failed.');
    } finally {
      setSubmittingOverride(false);
    }
  };

  const handleSaveFee = async (fee: FeeScheduleItem) => {
    const val = Number(feeEdits[fee.id]);
    if (!Number.isFinite(val) || val < 0) {
      onShowToast('error', 'Enter a valid non-negative KES amount.');
      return;
    }
    setSavingFeeId(fee.id);
    try {
      await foundationApi.updateFee(fee.id, { amountKes: val });
      onShowToast('success', `Updated ${fee.label}. Previous rate kept in history.`);
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to update price.');
    } finally {
      setSavingFeeId(null);
    }
  };

  const handleCreateFee = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingFee(true);
    try {
      await foundationApi.createFee({
        code: newFeeCode.trim(),
        label: newFeeLabel.trim(),
        category: newFeeCategory,
        breedGroup: newFeeGroup.trim() || 'ALL',
        animalClass: newFeeClass ? (newFeeClass as AnimalClass) : undefined,
        amountKes: Number(newFeeAmount),
      });
      onShowToast('success', 'New price added to schedule.');
      setAddFeeOpen(false);
      setNewFeeCode('');
      setNewFeeLabel('');
      setNewFeeAmount('');
      setNewFeeClass('');
      await loadAccounts();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not add price.');
    } finally {
      setCreatingFee(false);
    }
  };

  const handleDownloadInvoice = async (inv: Invoice) => {
    try {
      await foundationApi.downloadInvoicePdf(inv.id, `${inv.invoiceNumber}.pdf`);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Invoice PDF failed.');
    }
  };

  const handleDownloadReceipt = async (r: Receipt) => {
    try {
      await foundationApi.openReceiptPdf(r.id, r.receiptNumber, true);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Receipt PDF failed.');
    }
  };

  const displayedFees = useMemo(
    () => (showPriceHistory ? feeSchedule : feeSchedule.filter((f) => f.active !== false)),
    [feeSchedule, showPriceHistory]
  );

  if (isRestrictedRole) {
    return (
      <div className="space-y-6">
        <Breadcrumbs
          items={[{ label: 'Dashboard', onClick: onNavigateHome }, { label: 'Accounts & Billing' }]}
        />
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] space-y-3">
          <div className="flex items-center gap-2 text-[var(--status-error-fg)]">
            <Lock className="w-6 h-6" aria-hidden="true" />
            <h1 className="klba-page-title">Access Restricted</h1>
          </div>
          <p className="text-[15px] text-[var(--status-error-fg)]">
            Accounts, funds, invoices, receipts, and financial reports are not accessible to staff.
            You automatically receive a notification when a payment is confirmed so processing can continue.
          </p>
          <Button variant="secondary" onClick={onNavigateHome}>
            Return to Dashboard
          </Button>
        </Card>
      </div>
    );
  }

  // Farmer view: strictly read-only list of own invoices and receipts with download buttons
  if (isFarmer) {
    return (
      <div className="space-y-6">
        <div>
          <Breadcrumbs
            items={[{ label: 'Dashboard', onClick: onNavigateHome }, { label: 'Invoices & Receipts' }]}
          />
          <h1 className="klba-page-title">My Invoices &amp; Receipts</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Read-only billing records for your registered farms. Download official KLBA letterhead PDFs anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Total Billed</p>
            <p className="text-[22px] font-bold tabular-nums mt-1">{formatKes(totalBilled)}</p>
          </Card>
          <Card>
            <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Paid</p>
            <p className="text-[22px] font-bold tabular-nums text-[var(--green-700)] mt-1">{formatKes(totalCollected)}</p>
          </Card>
          <Card>
            <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Outstanding</p>
            <p className="text-[22px] font-bold tabular-nums text-[var(--maroon)] mt-1">{formatKes(totalOutstanding)}</p>
          </Card>
        </div>

        {loading ? (
          <SkeletonTable rows={4} />
        ) : (
          <>
            <Card className="space-y-4">
              <h2 className="klba-section-heading">Invoices</h2>
              {invoices.length === 0 ? (
                <EmptyState
                  message="No invoices have been issued for your farm yet."
                  actionLabel="Back to Dashboard"
                  onAction={onNavigateHome}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14px]">
                    <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">Invoice</th>
                        <th className="py-2 pr-3">Animal / Description</th>
                        <th className="py-2 pr-3">Issued</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3 text-right">Balance</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {invoices.map((inv) => {
                        const chip = invoiceStatusChip(inv);
                        return (
                          <tr key={inv.id}>
                            <td className="py-3 pr-3 font-bold tabular-nums">{inv.invoiceNumber}</td>
                            <td className="py-3 pr-3">
                              {inv.animalName ? (
                                <span>
                                  <strong>{inv.animalName}</strong>{' '}
                                  {inv.kNumber && <KNumberTag value={inv.kNumber} />}
                                  {inv.animalClass && <span className="text-[var(--text-muted)]"> · {inv.animalClass}</span>}
                                </span>
                              ) : (
                                inv.lines?.[0]?.description ?? inv.purpose
                              )}
                            </td>
                            <td className="py-3 pr-3 tabular-nums">{inv.issuedAt.slice(0, 10)}</td>
                            <td className="py-3 pr-3 text-right tabular-nums">{formatKes(inv.totalKes)}</td>
                            <td className="py-3 pr-3 text-right tabular-nums font-bold">{formatKes(getBalance(inv))}</td>
                            <td className="py-3 pr-3">
                              <StatusChip status={chip.kind} label={chip.label} />
                            </td>
                            <td className="py-3 text-right">
                              <Button variant="secondary" onClick={() => void handleDownloadInvoice(inv)}>
                                <Download className="w-4 h-4" aria-hidden="true" />
                                PDF
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <h2 className="klba-section-heading">Receipts</h2>
              {receipts.length === 0 ? (
                <EmptyState
                  message="No payment receipts yet."
                  actionLabel="Back to Dashboard"
                  onAction={onNavigateHome}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14px]">
                    <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">Receipt</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">Reference</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {receipts.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 pr-3 font-bold tabular-nums">{r.receiptNumber}</td>
                          <td className="py-3 pr-3 uppercase">{r.method}</td>
                          <td className="py-3 pr-3 tabular-nums">{r.reference}</td>
                          <td className="py-3 pr-3 tabular-nums">{r.issuedAt.slice(0, 10)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums font-bold">{formatKes(r.amountKes)}</td>
                          <td className="py-3 text-right">
                            <Button variant="secondary" onClick={() => void handleDownloadReceipt(r)}>
                              <Download className="w-4 h-4" aria-hidden="true" />
                              PDF
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[{ label: 'Dashboard', onClick: onNavigateHome }, { label: 'Accounts & Billing' }]}
          />
          <h1 className="klba-page-title">Accounts &amp; Billing</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Official KLBA price table, immutable invoices, credit notes (CN series), receipts, and financial reports.
          </p>
        </div>
        {!canEdit && (
          <StatusChip status="locked" label="Read-only access (Accountant/CEO only to edit)" />
        )}
      </div>

      {/* Role Summary Banner when read-only (IT Admin) */}
      {!canEdit && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] flex items-center gap-3 text-[14px] text-[var(--status-pending-fg)]">
          <Lock className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>
            Read-only inspection mode ({currentUser.role.replace('_', ' ')}). You can view records to check for errors,
            but creating or correcting prices, invoices, payments, credit notes, or certificate locks is blocked on both the screen and the server.
          </span>
        </Card>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Total Invoiced</p>
          <p className="text-[22px] font-bold tabular-nums mt-1">{formatKes(totalBilled)}</p>
        </Card>
        <Card>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Collected</p>
          <p className="text-[22px] font-bold tabular-nums text-[var(--green-700)] mt-1">{formatKes(totalCollected)}</p>
        </Card>
        <Card>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Outstanding</p>
          <p className="text-[22px] font-bold tabular-nums text-[var(--maroon)] mt-1">{formatKes(totalOutstanding)}</p>
        </Card>
        <Card>
          <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">Pending Slips</p>
          <p className="text-[22px] font-bold tabular-nums mt-1">
            {payments.filter((p) => p.status === 'pending_confirmation').length}
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--line)] overflow-x-auto">
        {(
          [
            { id: 'invoices', label: 'Invoices & Payments', icon: FileText },
            { id: 'prices', label: 'Price Table', icon: History },
            { id: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet },
            ...(isCeo ? [{ id: 'feed', label: 'CEO Change Feed', icon: ScrollText }] : []),
          ] as { id: AccountsTab; label: string; icon: typeof FileText }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] font-semibold border-b-2 -mb-[1px] transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#3E7D1F] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#3E7D1F] dark:text-[#B0E888]' : ''}`} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : tab === 'invoices' ? (
        <div className="space-y-5">
          {/* Filters */}
          <Card className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <SelectField
              id="acc-filter-status"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as InvoiceFilter)}
            >
              <option value="all">All invoices</option>
              <option value="unpaid">Issued / Unpaid</option>
              <option value="part_paid">Part paid</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
              <option value="cancelled">Cancelled</option>
            </SelectField>
            <TextField
              id="acc-filter-search"
              label="Farmer / Animal / Invoice"
              value={farmerSearch}
              onChange={(e) => setFarmerSearch(e.target.value)}
              placeholder="Search name, K number, INV..."
            />
            <TextField
              id="acc-filter-date-from"
              label="Date from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <TextField
              id="acc-filter-date-to"
              label="Date to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </Card>

          {/* Invoices table */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="klba-section-heading">Invoices ({filteredInvoices.length})</h2>
              <span className="text-[12px] text-[var(--text-muted)]">
                Issued invoices are locked — use credit notes (CN) for adjustments.
              </span>
            </div>

            {filteredInvoices.length === 0 ? (
              <EmptyState
                message="No invoices match your current filters."
                actionLabel="Clear filters"
                onAction={() => {
                  setStatusFilter('all');
                  setFarmerSearch('');
                  setDateFrom('');
                  setDateTo('');
                }}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Invoice</th>
                      <th className="py-2 pr-3">Farmer / Farm</th>
                      <th className="py-2 pr-3">Animal / Line</th>
                      <th className="py-2 pr-3">Issued</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3 text-right">Balance</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {filteredInvoices.map((inv) => {
                      const chip = invoiceStatusChip(inv);
                      const farmerName = farmerById.get(inv.farmerId)?.fullName ?? inv.farmerName ?? '—';
                      const farmName = farmById.get(inv.farmId)?.name ?? '—';
                      const balance = getBalance(inv);
                      return (
                        <tr
                          key={inv.id}
                          className={selectedInvoiceId === inv.id ? 'bg-[var(--green-50)]' : undefined}
                        >
                          <td className="py-3 pr-3 font-bold tabular-nums">{inv.invoiceNumber}</td>
                          <td className="py-3 pr-3">
                            <div className="font-semibold">{farmerName}</div>
                            <div className="text-[12px] text-[var(--text-muted)]">{farmName}</div>
                          </td>
                          <td className="py-3 pr-3">
                            {inv.animalName ? (
                              <span>
                                {inv.animalName}{' '}
                                {inv.kNumber && <KNumberTag value={inv.kNumber} />}
                                {inv.animalClass && (
                                  <span className="text-[12px] text-[var(--text-muted)]"> · {inv.animalClass}</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-[13px]">{inv.lines?.[0]?.description ?? inv.purpose}</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 tabular-nums text-[13px]">{inv.issuedAt.slice(0, 10)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums">{formatKes(inv.totalKes)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums font-bold">{formatKes(balance)}</td>
                          <td className="py-3 pr-3">
                            <StatusChip status={chip.kind} label={chip.label} />
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button variant="secondary" onClick={() => setSelectedInvoiceId(inv.id)}>
                                Details
                              </Button>
                              <Button variant="secondary" onClick={() => void handleDownloadInvoice(inv)}>
                                <Download className="w-4 h-4" aria-hidden="true" />
                              </Button>
                              {canEdit && balance > 0 && inv.status !== 'cancelled' && (
                                <Button variant="primary" onClick={() => openPayModal(inv)}>
                                  Pay now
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

          {/* Invoice Detail Panel */}
          {selectedInvoice && (
            <Card className="space-y-5 border-[var(--green-700)]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="klba-section-heading">Invoice {selectedInvoice.invoiceNumber}</h3>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Issued {selectedInvoice.issuedAt.slice(0, 10)} · Due{' '}
                    {selectedInvoice.dueDate?.slice(0, 10) ?? 'On receipt'} · Emailed to{' '}
                    {selectedInvoice.emailedTo}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={() => void handleDownloadInvoice(selectedInvoice)}>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download PDF
                  </Button>
                  {canEdit && getBalance(selectedInvoice) > 0 && selectedInvoice.status !== 'cancelled' && (
                    <Button variant="primary" onClick={() => openPayModal(selectedInvoice)}>
                      Record payment / Pay now
                    </Button>
                  )}
                  {canEdit && selectedInvoice.status !== 'cancelled' && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setCnModalInvoice(selectedInvoice);
                        setCnAmount(String(getBalance(selectedInvoice) || selectedInvoice.totalKes));
                        setCnReason('');
                      }}
                    >
                      Issue Credit Note (CN)
                    </Button>
                  )}
                  <button
                    type="button"
                    aria-label="Close invoice detail"
                    onClick={() => setSelectedInvoiceId(null)}
                    className="p-2 rounded-lg hover:bg-[var(--bg-zebra)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Lines */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Animal / Description</th>
                      <th className="py-2 pr-3">K Number</th>
                      <th className="py-2 pr-3">Class</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {selectedInvoice.lines.map((line, i) => (
                      <tr key={i}>
                        <td className="py-2.5 pr-3">
                          {line.animalName ? <strong>{line.animalName} — </strong> : null}
                          {line.description}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">{line.kNumber ?? '—'}</td>
                        <td className="py-2.5 pr-3">{line.animalClass ?? '—'}</td>
                        <td className="py-2.5 text-right tabular-nums font-bold">{formatKes(line.totalKes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Certificate Payment Lock status & Accountant/CEO Override */}
              {selectedAnimal && (
                <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[14px] font-bold">
                      {selectedAnimal.certificateReleased ? (
                        <Unlock className="w-4 h-4 text-[var(--green-700)]" aria-hidden="true" />
                      ) : (
                        <Lock className="w-4 h-4 text-[var(--maroon)]" aria-hidden="true" />
                      )}
                      Certificate Release Lock — {selectedAnimal.name}:{' '}
                      <span
                        className={
                          selectedAnimal.certificateReleased
                            ? 'text-[var(--green-700)]'
                            : 'text-[var(--maroon)]'
                        }
                      >
                        {selectedAnimal.certificateReleased ? 'RELEASED' : 'LOCKED'}
                      </span>
                    </div>
                    {selectedAnimal.certificateReleasedOverride && (
                      <StatusChip status="pending" label="Manual override active" />
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[200px]">
                        <TextField
                          id="acc-override-reason"
                          label="Override reason"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Reason for locking or releasing certificate"
                        />
                      </div>
                      <Button
                        variant="secondary"
                        disabled={submittingOverride}
                        onClick={() =>
                          void handleToggleCertRelease(selectedAnimal, !selectedAnimal.certificateReleased)
                        }
                      >
                        {selectedAnimal.certificateReleased ? 'Lock certificate' : 'Release certificate'}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Payments & Receipts linked to this invoice */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h4 className="font-bold text-[14px]">Payments</h4>
                  {payments.filter((p) => p.invoiceId === selectedInvoice.id).length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">No payments recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {payments
                        .filter((p) => p.invoiceId === selectedInvoice.id)
                        .map((p) => {
                          const rct = receipts.find((r) => r.paymentId === p.id);
                          return (
                            <div
                              key={p.id}
                              className="rounded-lg border border-[var(--line)] p-3 text-[13px] space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <strong className="uppercase">{p.method}</strong> · {p.reference} ·{' '}
                                  <span className="tabular-nums font-bold">{formatKes(p.amountKes)}</span>
                                </div>
                                <StatusChip
                                  status={
                                    p.status === 'completed'
                                      ? 'verified'
                                      : p.status === 'pending_confirmation'
                                      ? 'pending'
                                      : 'error'
                                  }
                                  label={p.status.replace('_', ' ')}
                                />
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {p.bankSlipFile && (
                                  <Button
                                    variant="secondary"
                                    onClick={() =>
                                      void foundationApi.downloadPaymentBankSlip(
                                        p.id,
                                        p.bankSlipOriginalName || p.bankSlipFile!
                                      )
                                    }
                                  >
                                    Bank slip
                                  </Button>
                                )}
                                {rct && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => void handleDownloadReceipt(rct)}
                                  >
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                    {rct.receiptNumber}
                                  </Button>
                                )}
                                {canEdit && p.status === 'pending_confirmation' && (
                                  <Button variant="primary" onClick={() => void handleConfirmSlip(p.id)}>
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Confirm slip
                                  </Button>
                                )}
                                {canEdit && p.status === 'completed' && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => {
                                      setReverseTarget(p);
                                      setReverseReason('');
                                    }}
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                    Reverse
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-[14px]">Credit Notes (CN series)</h4>
                  {creditNotes.filter((c) => c.invoiceId === selectedInvoice.id).length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">No credit notes issued.</p>
                  ) : (
                    <div className="space-y-2">
                      {creditNotes
                        .filter((c) => c.invoiceId === selectedInvoice.id)
                        .map((c) => (
                          <div key={c.id} className="rounded-lg border border-[var(--line)] p-3 text-[13px]">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="tabular-nums">{c.creditNoteNumber}</strong>
                              <span className="tabular-nums font-bold">{formatKes(c.amountKes)}</span>
                            </div>
                            <p className="text-[var(--text-muted)] mt-1">{c.reason}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}
        </div>
      ) : tab === 'prices' ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="klba-section-heading">KLBA Price Table</h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Editing a price archives the previous row with a closing date so history is always kept.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setShowPriceHistory((v) => !v)}>
                <History className="w-4 h-4" aria-hidden="true" />
                {showPriceHistory ? 'Active prices only' : 'Show price history'}
              </Button>
              {canEdit && (
                <Button variant="primary" onClick={() => setAddFeeOpen((v) => !v)}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add price row
                </Button>
              )}
            </div>
          </div>

          {canEdit && addFeeOpen && (
            <form
              onSubmit={handleCreateFee}
              className="rounded-lg border border-[var(--line)] bg-[var(--green-50)] p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
            >
              <SelectField
                id="acc-new-fee-category"
                label="Item"
                value={newFeeCategory}
                onChange={(e) => setNewFeeCategory(e.target.value as FeeCategory)}
              >
                <option value="farm_registration">Farm registration</option>
                <option value="animal_registration">Animal registration</option>
                <option value="upgrade_difference">Upgrade difference</option>
                <option value="lactation_certificate">Lactation certificate</option>
                <option value="transfer">Transfer</option>
              </SelectField>
              <TextField
                id="acc-new-fee-code"
                label="Code"
                value={newFeeCode}
                onChange={(e) => setNewFeeCode(e.target.value)}
                placeholder="e.g. HF-PED"
                required
              />
              <TextField
                id="acc-new-fee-label"
                label="Label"
                value={newFeeLabel}
                onChange={(e) => setNewFeeLabel(e.target.value)}
                placeholder="e.g. Friesian Pedigree Registration"
                required
              />
              <TextField
                id="acc-new-fee-group"
                label="Breed group"
                value={newFeeGroup}
                onChange={(e) => setNewFeeGroup(e.target.value)}
                placeholder="ALL or FRIESIAN"
              />
              <SelectField
                id="acc-new-fee-class"
                label="Class (optional)"
                value={newFeeClass}
                onChange={(e) => setNewFeeClass(e.target.value)}
              >
                <option value="">All classes</option>
                <option value="Pool">Pool</option>
                <option value="Foundation">Foundation</option>
                <option value="Purebred">Purebred</option>
                <option value="Pedigree">Pedigree</option>
              </SelectField>
              <TextField
                id="acc-new-fee-amount"
                label="Amount (KES)"
                type="number"
                min={0}
                value={newFeeAmount}
                onChange={(e) => setNewFeeAmount(e.target.value)}
                required
              />
              <div className="md:col-span-3 flex gap-2">
                <Button type="submit" variant="primary" disabled={creatingFee}>
                  {creatingFee ? 'Saving...' : 'Save new price'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setAddFeeOpen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Label</th>
                  <th className="py-2 pr-3">Breed Group</th>
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Valid From</th>
                  <th className="py-2 pr-3">Valid To</th>
                  <th className="py-2 pr-3 text-right">Amount (KES)</th>
                  {canEdit && <th className="py-2 text-right">Update</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {displayedFees.map((fee) => {
                  const isActive = fee.active !== false;
                  return (
                    <tr key={fee.id} className={!isActive ? 'opacity-65' : undefined}>
                      <td className="py-3 pr-3">{categoryLabel(fee.category)}</td>
                      <td className="py-3 pr-3 font-semibold">
                        {fee.label}
                        {!isActive && <span className="ml-2 text-[11px] uppercase text-[var(--text-muted)]">(History)</span>}
                      </td>
                      <td className="py-3 pr-3">{fee.breedGroup ?? 'ALL'}</td>
                      <td className="py-3 pr-3">{fee.animalClass ?? 'All'}</td>
                      <td className="py-3 pr-3 tabular-nums text-[13px]">{fee.validFrom?.slice(0, 10) ?? '—'}</td>
                      <td className="py-3 pr-3 tabular-nums text-[13px]">{fee.validTo ? fee.validTo.slice(0, 10) : 'Current'}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {canEdit && isActive ? (
                          <input
                            type="number"
                            min={0}
                            aria-label={`Amount for ${fee.label}`}
                            value={feeEdits[fee.id] ?? String(fee.amountKes)}
                            onChange={(e) =>
                              setFeeEdits((prev) => ({ ...prev, [fee.id]: e.target.value }))
                            }
                            className="w-28 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-2 py-1 text-right text-[14px] font-bold tabular-nums"
                          />
                        ) : (
                          <strong>{formatKes(fee.amountKes)}</strong>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-3 text-right">
                          {isActive ? (
                            <Button
                              variant="secondary"
                              disabled={savingFeeId === fee.id}
                              onClick={() => void handleSaveFee(fee)}
                            >
                              {savingFeeId === fee.id ? 'Saving...' : 'Save new rate'}
                            </Button>
                          ) : (
                            <span className="text-[12px] text-[var(--text-muted)]">Archived</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : tab === 'reports' ? (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="klba-section-heading">Daily Payments Report</h2>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Completed payments collected via M-Pesa, Card, and confirmed Bank Slips.
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <TextField
                  id="acc-report-date"
                  label="Filter by date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                />
                <Button variant="secondary" onClick={() => void loadReports(reportDate)}>
                  Apply date
                </Button>
                <Button variant="secondary" onClick={() => void loadReports('')}>
                  All dates
                </Button>
                {canEdit && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void foundationApi.downloadAccountsReport('daily-payments', 'csv')
                      }
                    >
                      <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                      Excel (CSV)
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void foundationApi.downloadAccountsReport('daily-payments', 'pdf')
                      }
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      PDF
                    </Button>
                  </>
                )}
              </div>
            </div>

            {loadingReports ? (
              <SkeletonTable rows={3} />
            ) : dailyReport && dailyReport.rows.length > 0 ? (
              <div className="space-y-3">
                <p className="text-[14px] font-bold">
                  Total: {formatKes(dailyReport.totalKes)} ({dailyReport.count} transactions) · M-Pesa:{' '}
                  {formatKes(dailyReport.byMethod.mpesa ?? 0)} · Card:{' '}
                  {formatKes(dailyReport.byMethod.card ?? 0)} · Bank:{' '}
                  {formatKes(dailyReport.byMethod.bank ?? 0)}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Receipt</th>
                        <th className="py-2 pr-3">Invoice</th>
                        <th className="py-2 pr-3">Farmer</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">Reference</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {dailyReport.rows.map((r) => (
                        <tr key={r.paymentId}>
                          <td className="py-2 pr-3 tabular-nums">{r.date}</td>
                          <td className="py-2 pr-3 font-bold tabular-nums">{r.receiptNumber}</td>
                          <td className="py-2 pr-3 tabular-nums">{r.invoiceNumber}</td>
                          <td className="py-2 pr-3">{r.farmerName}</td>
                          <td className="py-2 pr-3">{r.method}</td>
                          <td className="py-2 pr-3 tabular-nums">{r.reference}</td>
                          <td className="py-2 text-right tabular-nums font-bold">{formatKes(r.amountKes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <EmptyState
                message="No payments found for this date."
                actionLabel="Show all dates"
                onAction={() => void loadReports('')}
              />
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="klba-section-heading">Unpaid &amp; Overdue Report</h2>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Open registration and upgrade balances awaiting settlement.
                </p>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => void foundationApi.downloadAccountsReport('unpaid', 'csv')}
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    Excel (CSV)
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => void foundationApi.downloadAccountsReport('unpaid', 'pdf')}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    PDF
                  </Button>
                </div>
              )}
            </div>

            {unpaidReport && unpaidReport.rows.length > 0 ? (
              <div className="space-y-3">
                <p className="text-[14px] font-bold">
                  Outstanding: {formatKes(unpaidReport.totalOutstandingKes)} · Open:{' '}
                  {unpaidReport.rows.length} · Overdue: {unpaidReport.overdueCount}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-[var(--line)] text-[12px] uppercase text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">Invoice</th>
                        <th className="py-2 pr-3">Farmer</th>
                        <th className="py-2 pr-3">Animal</th>
                        <th className="py-2 pr-3">Due Date</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {unpaidReport.rows.map((r) => (
                        <tr key={r.invoiceId}>
                          <td className="py-2 pr-3 font-bold tabular-nums">{r.invoiceNumber}</td>
                          <td className="py-2 pr-3">{r.farmerName}</td>
                          <td className="py-2 pr-3">
                            {r.animalName} {r.kNumber !== '—' ? `(${r.kNumber})` : ''}
                          </td>
                          <td className="py-2 pr-3 tabular-nums">{r.dueDate}</td>
                          <td className="py-2 pr-3">
                            <StatusChip
                              status={r.overdue ? 'error' : 'pending'}
                              label={r.overdue ? 'Overdue' : r.status}
                            />
                          </td>
                          <td className="py-2 text-right tabular-nums font-bold">{formatKes(r.balanceKes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <EmptyState
                message="All invoices are settled."
                actionLabel="Back to Invoices"
                onAction={() => setTab('invoices')}
              />
            )}
          </Card>
        </div>
      ) : (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--green-700)]" aria-hidden="true" />
            <h2 className="klba-section-heading">CEO Accounts Change Feed</h2>
          </div>
          <p className="text-[13px] text-[var(--text-muted)]">
            Every price change, invoice, payment, confirmation, reversal, credit note, certificate release override, and blocked write attempt.
          </p>
          {changeFeed.length === 0 ? (
            <EmptyState
              message="No accounts changes recorded yet."
              actionLabel="Back to Invoices"
              onAction={() => setTab('invoices')}
            />
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {changeFeed.map((entry) => (
                <div key={entry.id} className="py-3 text-[13px] space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{entry.action}</span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {new Date(entry.timestamp).toLocaleString('en-KE')}
                    </span>
                  </div>
                  <p className="text-[var(--text-muted)]">
                    By <strong>{entry.actorName}</strong> ({entry.actorRole}) · Record{' '}
                    <span className="font-mono">{entry.recordId ?? entry.entityId}</span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Pay Now / Record Payment Modal */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="klba-section-heading">Pay Invoice {payModalInvoice.invoiceNumber}</h3>
              <button
                type="button"
                onClick={() => setPayModalInvoice(null)}
                aria-label="Close payment dialog"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">
              Balance due: <strong className="tabular-nums">{formatKes(getBalance(payModalInvoice))}</strong> · Request key:{' '}
              <span className="font-mono text-[12px]">{payIdempotencyKey}</span>
            </p>
            <form onSubmit={handleSubmitPayment} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'mpesa', label: 'M-Pesa STK', icon: Smartphone },
                    { id: 'card', label: 'Card', icon: CreditCard },
                    { id: 'bank', label: 'Bank Slip', icon: Upload },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPayMethod(m.id)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-lg border p-3 text-[13px] font-bold ${
                        payMethod === m.id
                          ? 'border-[var(--green-700)] bg-[var(--green-50)]'
                          : 'border-[var(--line)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <TextField
                id="acc-pay-amount"
                label="Amount (KES)"
                type="number"
                min={1}
                max={getBalance(payModalInvoice)}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
              <TextField
                id="acc-pay-reference"
                label="Payment Reference"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="Auto-generated if left blank"
              />

              {payMethod === 'bank' && (
                <div className="space-y-2">
                  <label className="block text-[13px] font-bold">
                    Upload Bank Slip (PDF, JPG, PNG)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    onChange={handleBankSlipPick}
                    className="block w-full text-[13px]"
                  />
                  {bankSlipName && (
                    <p className="text-[12px] text-[var(--green-700)] font-semibold">
                      Attached: {bankSlipName}
                    </p>
                  )}
                  <label className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={confirmSlipNow}
                      onChange={(e) => setConfirmSlipNow(e.target.checked)}
                    />
                    Confirm bank slip immediately and issue receipt now
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setPayModalInvoice(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingPay}>
                  {submittingPay ? 'Processing...' : payMethod === 'bank' && !confirmSlipNow ? 'Upload slip' : 'Pay now'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Credit Note Modal */}
      {cnModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <h3 className="klba-section-heading">Issue Credit Note — {cnModalInvoice.invoiceNumber}</h3>
            <form onSubmit={handleIssueCreditNote} className="space-y-3">
              <TextField
                id="acc-cn-amount"
                label="Credit Amount (KES)"
                type="number"
                min={1}
                max={cnModalInvoice.totalKes - (cnModalInvoice.creditedKes ?? 0)}
                value={cnAmount}
                onChange={(e) => setCnAmount(e.target.value)}
                required
              />
              <TextField
                id="acc-cn-reason"
                label="Reason"
                value={cnReason}
                onChange={(e) => setCnReason(e.target.value)}
                placeholder="Billing adjustment or duplicate charge"
                required
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setCnModalInvoice(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingCn}>
                  {submittingCn ? 'Issuing...' : 'Issue Credit Note'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Reverse Payment Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <h3 className="klba-section-heading">Reverse Payment ({reverseTarget.reference})</h3>
            <p className="text-[13px] text-[var(--text-muted)]">
              Reversing this payment immediately sets the animal&apos;s registration certificate lock back to locked.
            </p>
            <form onSubmit={handleReversePayment} className="space-y-3">
              <TextField
                id="acc-reverse-reason"
                label="Reversal reason"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Chargeback, bounced cheque, or entry error"
                required
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setReverseTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingReverse}>
                  {submittingReverse ? 'Reversing...' : 'Confirm reversal'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
