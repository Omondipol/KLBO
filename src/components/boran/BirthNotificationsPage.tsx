import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import boranHeroImg from '../../assets/images/klba_boran_beef_1798083196301.jpg';
import { KlbaLogo } from '../ds/KlbaLogo';
import { ParentPicker } from '../animals/ParentPicker';
import {
  Breadcrumbs,
  Button,
  EmptyState,
  KNumberTag,
  type ToastItem,
} from '../ds/Primitives';
import { foundationApi, type ParentSummary } from '../../lib/foundationApi';
import type {
  BirthNotification,
  BirthNotificationLetterPayload,
  BirthNotificationStatus,
  Sex,
  User,
} from '../../domain/types';

interface BirthNotificationsPageProps {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (tone: ToastItem['kind'], message: string) => void;
}

interface EligiblePayload {
  boranBreed: { id: string; name: string; code: string; species: string };
  farms: Array<{
    id: string;
    name: string;
    herdNumber: string;
    county: string;
    verified: boolean;
    status: string;
  }>;
}

const STATUS_TABS: Array<{ id: BirthNotificationStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All Records' },
  { id: 'pending_review', label: 'Pending Review' },
  { id: 'approved', label: 'Approved Letters' },
  { id: 'rejected', label: 'Returned / Rejected' },
];

function statusLabel(status: BirthNotificationStatus): string {
  switch (status) {
    case 'pending_review':
      return 'Pending Review';
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
  }
}

function StatusBadge({ status }: { status: BirthNotificationStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-verified-border)] px-2.5 py-0.5 text-[12px] font-semibold bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Approved
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-error-border)] px-2.5 py-0.5 text-[12px] font-semibold bg-[var(--status-error-bg)] text-[var(--status-error-fg)]">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-pending-border)] px-2.5 py-0.5 text-[12px] font-semibold bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      Pending Review
    </span>
  );
}

function computeClientThirtyDayInfo(birthDate: string): { days: number; within30: boolean } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const birthMs = Date.parse(`${birthDate}T00:00:00.000Z`);
  if (!Number.isFinite(birthMs)) return null;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = Date.parse(`${todayStr}T00:00:00.000Z`);
  const diffDays = Math.round((todayMs - birthMs) / 86_400_000);
  if (diffDays < 0) return { days: diffDays, within30: false };
  return { days: diffDays, within30: diffDays <= 30 };
}

export function BirthNotificationsPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: BirthNotificationsPageProps) {
  const canCreate = ['farmer', 'staff', 'ceo'].includes(currentUser.role);
  const canReview = currentUser.role === 'staff' || currentUser.role === 'ceo';

  const [records, setRecords] = useState<BirthNotification[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending_review: 0,
    approved: 0,
    rejected: 0,
  });
  const [eligible, setEligible] = useState<EligiblePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<BirthNotificationStatus | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // New notification modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [farmId, setFarmId] = useState('');
  const [calfName, setCalfName] = useState('');
  const [earTag, setEarTag] = useState('');
  const [sex, setSex] = useState<Sex>('female');
  const [birthDate, setBirthDate] = useState('');
  const [birthWeightKg, setBirthWeightKg] = useState('');
  const [coatColour, setCoatColour] = useState('');
  const [markings, setMarkings] = useState('');
  const [damType, setDamType] = useState<'registered' | 'external' | 'unknown'>('registered');
  const [selectedDam, setSelectedDam] = useState<ParentSummary | null>(null);
  const [damName, setDamName] = useState('');
  const [damReg, setDamReg] = useState('');
  const [sireType, setSireType] = useState<'registered' | 'external' | 'unknown'>('registered');
  const [selectedSire, setSelectedSire] = useState<ParentSummary | null>(null);
  const [sireName, setSireName] = useState('');
  const [sireReg, setSireReg] = useState('');
  const [notes, setNotes] = useState('');

  // Staff review modal state
  const [reviewTarget, setReviewTarget] = useState<BirthNotification | null>(null);
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject'>('approve');
  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Detail modal (for non-approved items when not reviewing)
  const [detailTarget, setDetailTarget] = useState<BirthNotification | null>(null);

  // Confirmation letter modal state
  const [letterModal, setLetterModal] = useState<{
    notification: BirthNotification;
    letter: BirthNotificationLetterPayload;
  } | null>(null);
  const [letterLoading, setLetterLoading] = useState(false);
  const [pdfDownloadingId, setPdfDownloadingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, eligRes] = await Promise.all([
        foundationApi.listBirthNotifications({ status: activeTab, search: searchTerm }),
        foundationApi.getBirthNotificationEligible(),
      ]);
      setRecords(listRes.notifications);
      setSummary(listRes.summary);
      setEligible(eligRes);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load Boran birth notifications.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchTerm, onShowToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const searchBoranDams = useCallback(
    (q: string) => foundationApi.searchBoranParents({ q, sex: 'female' }),
    []
  );
  const searchBoranSires = useCallback(
    (q: string) => foundationApi.searchBoranParents({ q, sex: 'male' }),
    []
  );

  const thirtyDayPreview = useMemo(() => computeClientThirtyDayInfo(birthDate), [birthDate]);

  const openCreateModal = () => {
    setFormError(null);
    const defaultFarm = eligible?.farms[0]?.id || '';
    setFarmId(defaultFarm);
    setDamType('registered');
    setSelectedDam(null);
    setDamName('');
    setDamReg('');
    setSireType('registered');
    setSelectedSire(null);
    setSireName('');
    setSireReg('');
    setCalfName('');
    setEarTag('');
    setSex('female');
    setBirthDate('');
    setBirthWeightKg('');
    setCoatColour('');
    setMarkings('');
    setNotes('');
    setShowCreateModal(true);
  };

  const handleFarmChange = (nextFarmId: string) => {
    setFarmId(nextFarmId);
  };

  const handleSubmitNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!eligible?.boranBreed) {
      setFormError('Boran breed metadata is unavailable.');
      return;
    }
    if (!farmId) {
      setFormError('Please select a farm.');
      return;
    }
    if (!calfName.trim() || !earTag.trim()) {
      setFormError('Calf name and ear tag number are required.');
      return;
    }
    setSubmitting(true);
    try {
      const effectiveDamType: 'registered' | 'external' | 'unknown' =
        damType === 'registered' && !selectedDam
          ? 'unknown'
          : damType === 'external' && !damName.trim()
          ? 'unknown'
          : damType;
      const effectiveSireType: 'registered' | 'external' | 'unknown' =
        sireType === 'registered' && !selectedSire
          ? 'unknown'
          : sireType === 'external' && !sireName.trim()
          ? 'unknown'
          : sireType;

      const res = await foundationApi.createBirthNotification({
        farmId,
        breedId: eligible.boranBreed.id,
        calfName: calfName.trim(),
        earTag: earTag.trim(),
        sex,
        birthDate: birthDate.trim() || undefined,
        birthWeightKg: birthWeightKg.trim() ? Number(birthWeightKg) : null,
        coatColour: coatColour.trim() || undefined,
        markings: markings.trim() || undefined,
        damType: effectiveDamType,
        damId: effectiveDamType === 'registered' ? selectedDam?.id : undefined,
        damName: effectiveDamType === 'external' ? damName.trim() : undefined,
        damKNumberOrReg: effectiveDamType === 'external' ? damReg.trim() : undefined,
        sireType: effectiveSireType,
        sireId: effectiveSireType === 'registered' ? selectedSire?.id : undefined,
        sireName: effectiveSireType === 'external' ? sireName.trim() : undefined,
        sireKNumberOrReg: effectiveSireType === 'external' ? sireReg.trim() : undefined,
        notes: notes.trim() || undefined,
      });
      setShowCreateModal(false);
      onShowToast(
        'success',
        `Boran birth notification ${res.notification.referenceNumber} submitted for staff review.`
      );
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not submit birth notification.');
    } finally {
      setSubmitting(false);
    }
  };

  const openReviewModal = (item: BirthNotification) => {
    setReviewTarget(item);
    setReviewMode('approve');
    setReviewNotes('');
    setRejectionReason('');
    setReviewError(null);
  };

  const handleConfirmReview = async () => {
    if (!reviewTarget) return;
    setReviewError(null);
    if (reviewMode === 'reject' && !rejectionReason.trim()) {
      setReviewError('Please provide a reason for rejecting this birth notification.');
      return;
    }
    setReviewBusy(true);
    try {
      if (reviewMode === 'approve') {
        const res = await foundationApi.approveBirthNotification(reviewTarget.id, reviewNotes.trim());
        setReviewTarget(null);
        onShowToast(
          'success',
          `Approved! Confirmation letter ${res.letter.letterNumber} issued to ${res.notification.farmerName}.`
        );
        await loadData();
        setLetterModal({ notification: res.notification, letter: res.letter });
      } else {
        const res = await foundationApi.rejectBirthNotification(reviewTarget.id, rejectionReason.trim());
        setReviewTarget(null);
        onShowToast(
          'info',
          `Birth notification ${res.notification.referenceNumber} returned and farmer notified.`
        );
        await loadData();
      }
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleOpenLetter = async (item: BirthNotification) => {
    setLetterLoading(true);
    try {
      const res = await foundationApi.getBirthNotificationLetter(item.id);
      setLetterModal(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not load confirmation letter.');
    } finally {
      setLetterLoading(false);
    }
  };

  const handleDownloadPdf = async (item: BirthNotification) => {
    setPdfDownloadingId(item.id);
    try {
      await foundationApi.downloadBirthNotificationLetterPdf(item.id, item.letterNumber);
      onShowToast('success', `Downloaded official confirmation letter ${item.letterNumber || ''}.`);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setPdfDownloadingId(null);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Dashboard', onClick: onNavigateHome },
          { label: 'Boran Birth Notifications' },
        ]}
      />

      {/* Institutional Boran-Only Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]">
        <img
          src={boranHeroImg}
          alt="Kenyan Boran cattle on pasture"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-20 dark:opacity-15 pointer-events-none"
        />
        <div
          className="relative p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
          style={{
            background:
              'linear-gradient(105deg, var(--bg-surface) 40%, color-mix(in srgb, var(--bg-surface) 82%, transparent) 100%)',
          }}
        >
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7B1113]/25 bg-[#7B1113]/10 px-3 py-1 text-[12px] font-semibold text-[#7B1113] dark:text-[#F09A9C] dark:border-[#F09A9C]/30 dark:bg-[#7B1113]/25">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Boran Cattle Only &bull; BCBS / KSB Exclusive
            </div>
            <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
              Birth Notifications
            </h1>
            <p className="text-[14px] sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
              Submit official calf birth notifications exclusively for{' '}
              <strong className="text-[var(--text-primary)] font-semibold">Boran cattle</strong>.
              Non-Boran breeds are automatically blocked. Once approved by KLBA staff, an official
              confirmation letter is issued to the farmer with a verifiable PDF copy.
            </p>
            <p className="text-[12.5px] font-medium text-[#3E7D1F] dark:text-[#9BE071]">
              Boran 30-Day Rule: Notify births within 30 days of calving to remain on time for Kenya Stud Book entry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </Button>
            {canCreate && (
              <Button variant="primary" onClick={openCreateModal} disabled={!eligible}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                New Boran Notification
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Birth notification totals">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)]">
          <p className="text-[12.5px] font-medium text-[var(--text-muted)]">Total Boran Births</p>
          <p className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)]">
          <p className="text-[12.5px] font-medium text-[var(--status-pending-fg)]">Pending Review</p>
          <p className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
            {summary.pending_review}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)]">
          <p className="text-[12.5px] font-medium text-[var(--status-verified-fg)]">Letters Issued</p>
          <p className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
            {summary.approved}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)]">
          <p className="text-[12.5px] font-medium text-[var(--status-error-fg)]">Returned / Rejected</p>
          <p className="mt-1.5 text-[28px] font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
            {summary.rejected}
          </p>
        </div>
      </section>

      {/* Filters & Table Card */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] overflow-hidden">
        <div className="px-4 sm:px-6 pt-4 border-b border-[var(--line)] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filter notifications by status">
            {STATUS_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-2.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    active
                      ? 'border-[#7B1113] text-[#7B1113] dark:border-[#F09A9C] dark:text-[#F09A9C]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative pb-3 md:pb-2 w-full md:w-72">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ref, ear tag, calf, farm..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)] text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-[14px] text-[var(--text-muted)]">
            Loading Boran birth notifications&hellip;
          </div>
        ) : records.length === 0 ? (
          <div className="p-6">
            {canCreate && activeTab === 'all' && !searchTerm ? (
              <EmptyState
                message="No Boran birth notifications yet. Submit your first Boran calf birth notification to begin review and receive an official KLBA confirmation letter upon approval."
                actionLabel="New Boran Notification"
                onAction={openCreateModal}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-10 px-4">
                <span className="w-12 h-12 rounded-2xl border border-[var(--line)] bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-muted)] mb-3">
                  <FileCheck2 className="w-5 h-5" aria-hidden="true" />
                </span>
                <p className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  No matching birth notifications
                </p>
                <p className="text-[13.5px] text-[var(--text-muted)] mt-1">
                  Try switching status tabs or clearing your search filter.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--bg-surface-muted)]/60 text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="py-3 px-4 sm:px-6">Reference</th>
                  <th className="py-3 px-4">Boran Calf</th>
                  <th className="py-3 px-4">Parentage (Boran)</th>
                  <th className="py-3 px-4">Farm / Herd</th>
                  <th className="py-3 px-4">Birth Date &amp; Rule</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Letter No.</th>
                  <th className="py-3 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-[13.5px]">
                {records.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--bg-hover)]/70 transition-colors"
                  >
                    <td className="py-3.5 px-4 sm:px-6 align-top whitespace-nowrap">
                      <span className="font-mono text-[12.5px] font-semibold text-[var(--text-primary)]">
                        {item.referenceNumber}
                      </span>
                      <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                        {new Date(item.submittedAt).toLocaleDateString('en-KE')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-semibold text-[var(--text-primary)]">{item.calfName}</p>
                      <div className="flex items-center gap-2 mt-0.5 text-[12px] text-[var(--text-muted)]">
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {item.earTag}
                        </span>
                        <span>&bull;</span>
                        <span className="capitalize">{item.sex}</span>
                        <span>&bull;</span>
                        <span className="font-semibold text-[#7B1113] dark:text-[#F09A9C]">Boran</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top text-[12.5px]">
                      <p className="text-[var(--text-primary)]">
                        <span className="text-[var(--text-muted)]">Dam:</span> {item.damName}
                      </p>
                      <p className="text-[var(--text-primary)] mt-0.5">
                        <span className="text-[var(--text-muted)]">Sire:</span> {item.sireName}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-medium text-[var(--text-primary)]">{item.farmName}</p>
                      <div className="mt-1">
                        <KNumberTag value={item.herdNumber} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <p className="font-mono text-[12.5px] text-[var(--text-primary)]">
                        {item.birthDate || 'Not recorded'}
                      </p>
                      <p
                        className={`text-[11.5px] font-medium mt-0.5 ${
                          item.within30Days === null
                            ? 'text-[var(--text-muted)]'
                            : item.within30Days
                            ? 'text-[var(--status-verified-fg)]'
                            : 'text-[var(--status-pending-fg)]'
                        }`}
                      >
                        {item.within30Days === null
                          ? 'Pending date'
                          : item.within30Days
                          ? `On time (${item.daysFromBirthAtSubmission}d)`
                          : `Late (${item.daysFromBirthAtSubmission}d)`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      {item.letterNumber ? (
                        <span className="font-mono text-[12.5px] font-semibold text-[#3E7D1F] dark:text-[#9BE071]">
                          {item.letterNumber}
                        </span>
                      ) : (
                        <span className="text-[12px] text-[var(--text-muted)]">&mdash;</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {item.status === 'pending_review' && canReview && (
                          <Button
                            variant="primary"
                            className="min-h-[34px] px-3 text-[13px]"
                            onClick={() => openReviewModal(item)}
                          >
                            Review
                          </Button>
                        )}
                        {item.status === 'approved' && (
                          <>
                            <Button
                              variant="secondary"
                              className="min-h-[34px] px-3 text-[13px]"
                              onClick={() => void handleOpenLetter(item)}
                              disabled={letterLoading}
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              Letter
                            </Button>
                            <Button
                              variant="ghost"
                              className="min-h-[34px] px-2.5 text-[13px]"
                              onClick={() => void handleDownloadPdf(item)}
                              disabled={pdfDownloadingId === item.id}
                              aria-label={`Download PDF letter ${item.letterNumber || ''}`}
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              PDF
                            </Button>
                          </>
                        )}
                        {!(item.status === 'pending_review' && canReview) &&
                          item.status !== 'approved' && (
                            <Button
                              variant="ghost"
                              className="min-h-[34px] px-2.5 text-[13px]"
                              onClick={() => setDetailTarget(item)}
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              View
                            </Button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CREATE BORAN BIRTH NOTIFICATION MODAL */}
      {showCreateModal && eligible && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-bn-title"
        >
          <div className="klba-pop-in w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--line)] flex items-start justify-between gap-4">
              <div>
                <h2 id="create-bn-title" className="text-[19px] font-bold text-[var(--text-primary)]">
                  New Boran Birth Notification
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                  Exclusively for Boran calves. Submitted records are reviewed by KLBA staff before your confirmation letter is issued.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNotification} className="overflow-y-auto px-6 py-5 space-y-5">
              {formError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-[13.5px] text-[var(--status-error-fg)]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Locked Boran Breed Guard */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5">
                    Breed (Locked)
                  </label>
                  <div className="h-10 px-3 rounded-lg border border-[#7B1113]/30 bg-[#7B1113]/8 text-[#7B1113] dark:text-[#F09A9C] dark:border-[#F09A9C]/30 flex items-center justify-between text-[13.5px] font-semibold">
                    <span>Boran Cattle ({eligible.boranBreed.code})</span>
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <p className="text-[11.5px] text-[var(--text-muted)] mt-1">
                    Other breeds cannot be submitted here.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="bn-farm"
                    className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Farm / Herd <span className="text-[#7B1113]">*</span>
                  </label>
                  <select
                    id="bn-farm"
                    value={farmId}
                    onChange={(e) => handleFarmChange(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                  >
                    {eligible.farms.length === 0 && <option value="">No accessible farms</option>}
                    {eligible.farms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.herdNumber})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Calf Core Details */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="bn-calf-name"
                    className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Calf Name <span className="text-[#7B1113]">*</span>
                  </label>
                  <input
                    id="bn-calf-name"
                    type="text"
                    required
                    value={calfName}
                    onChange={(e) => setCalfName(e.target.value)}
                    placeholder="e.g. Laikipia Baraka"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bn-ear-tag"
                    className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Ear Tag Number <span className="text-[#7B1113]">*</span>
                  </label>
                  <input
                    id="bn-ear-tag"
                    type="text"
                    required
                    value={earTag}
                    onChange={(e) => setEarTag(e.target.value)}
                    placeholder="e.g. BN-2026-041"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] font-mono text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <span className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5">
                    Sex <span className="text-[#7B1113]">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)]">
                    {(['female', 'male'] as Sex[]).map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSex(val)}
                        className={`h-8 rounded-md text-[13px] font-semibold transition-colors ${
                          sex === val
                            ? 'bg-[var(--bg-surface)] text-[#7B1113] dark:text-[#F09A9C] shadow-xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {val === 'female' ? 'Female' : 'Male'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="bn-birth-date"
                    className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Date of Birth (optional)
                  </label>
                  <input
                    id="bn-birth-date"
                    type="date"
                    max={todayIso}
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                  />
                  {thirtyDayPreview && thirtyDayPreview.days >= 0 ? (
                    <p
                      className={`text-[11.5px] font-medium mt-1 ${
                        thirtyDayPreview.within30
                          ? 'text-[var(--status-verified-fg)]'
                          : 'text-[var(--status-pending-fg)]'
                      }`}
                    >
                      {thirtyDayPreview.within30
                        ? `On time (${thirtyDayPreview.days}d since birth)`
                        : `Late (${thirtyDayPreview.days}d — exceeds 30-day rule)`}
                    </p>
                  ) : (
                    <p className="text-[11.5px] text-[var(--text-muted)] mt-1">
                      Leave blank if unknown.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="bn-weight"
                    className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Birth Weight (kg, optional)
                  </label>
                  <input
                    id="bn-weight"
                    type="number"
                    min="1"
                    max="120"
                    step="0.1"
                    value={birthWeightKg}
                    onChange={(e) => setBirthWeightKg(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="bn-colour"
                      className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                    >
                      Coat Colour (optional)
                    </label>
                    <input
                      id="bn-colour"
                      type="text"
                      value={coatColour}
                      onChange={(e) => setCoatColour(e.target.value)}
                      placeholder="Can be added later"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bn-markings"
                      className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                    >
                      Distinguishing Markings (optional)
                    </label>
                    <input
                      id="bn-markings"
                      type="text"
                      value={markings}
                      onChange={(e) => setMarkings(e.target.value)}
                      placeholder="Can be added later"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                    />
                  </div>
                </div>
                <p className="text-[11.5px] text-[var(--text-muted)]">
                  Boran coat colour and markings change as cattle mature and will be administered later. You can save without them.
                </p>
              </div>

              {/* Boran Dam */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[var(--text-primary)]">
                    Dam (Boran Female, Optional)
                  </span>
                  <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-0.5">
                    {([
                      ['registered', 'Search Registered'],
                      ['external', 'External Boran'],
                      ['unknown', 'Not Known'],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setDamType(mode)}
                        className={`px-2.5 py-1 text-[12px] font-semibold rounded-md transition-colors ${
                          damType === mode
                            ? 'bg-[#7B1113] text-white'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {damType === 'registered' ? (
                  <ParentPicker
                    id="bn-dam-search"
                    label="Search Registered Boran Dam"
                    sex="female"
                    value={selectedDam}
                    onChange={setSelectedDam}
                    searchFn={searchBoranDams}
                    placeholder="Type K No., Reg. No., ear tag, or name (min 2 chars)"
                  />
                ) : damType === 'external' ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={damName}
                      onChange={(e) => setDamName(e.target.value)}
                      placeholder="Boran dam name (optional)"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      value={damReg}
                      onChange={(e) => setDamReg(e.target.value)}
                      placeholder="K-No. / Reg. No. / Ear tag"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] font-mono text-[13px] text-[var(--text-primary)]"
                    />
                  </div>
                ) : (
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    Dam information will be saved as &ldquo;Not recorded&rdquo; and can be updated later.
                  </p>
                )}
              </div>

              {/* Boran Sire */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[var(--text-primary)]">
                    Sire (Boran Male, Optional)
                  </span>
                  <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-0.5">
                    {([
                      ['registered', 'Search Registered'],
                      ['external', 'External / AI'],
                      ['unknown', 'Not Known'],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSireType(mode)}
                        className={`px-2.5 py-1 text-[12px] font-semibold rounded-md transition-colors ${
                          sireType === mode
                            ? 'bg-[#7B1113] text-white'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {sireType === 'registered' ? (
                  <ParentPicker
                    id="bn-sire-search"
                    label="Search Registered Boran Sire"
                    sex="male"
                    value={selectedSire}
                    onChange={setSelectedSire}
                    searchFn={searchBoranSires}
                    placeholder="Type K No., Reg. No., ear tag, or name (min 2 chars)"
                  />
                ) : sireType === 'external' ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={sireName}
                      onChange={(e) => setSireName(e.target.value)}
                      placeholder="Boran bull / AI straw name (optional)"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      value={sireReg}
                      onChange={(e) => setSireReg(e.target.value)}
                      placeholder="K-No. / Bull Code / Reg. No."
                      className="w-full h-10 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] font-mono text-[13px] text-[var(--text-primary)]"
                    />
                  </div>
                ) : (
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    Sire information will be saved as &ldquo;Not recorded&rdquo; and can be updated later.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="bn-notes"
                  className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5"
                >
                  Additional Notes (optional)
                </label>
                <textarea
                  id="bn-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Birth condition, twin birth note, AI date, etc."
                  className="w-full p-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#7B1113]/25 focus:border-[#7B1113]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[var(--line)]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Boran Birth Notification'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STAFF REVIEW MODAL */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-bn-title"
        >
          <div className="klba-pop-in w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--line)] flex items-start justify-between gap-4">
              <div>
                <h2 id="review-bn-title" className="text-[18px] font-bold text-[var(--text-primary)]">
                  Review Boran Birth Notification
                </h2>
                <p className="text-[12.5px] font-mono text-[var(--text-muted)] mt-0.5">
                  {reviewTarget.referenceNumber} &bull; {reviewTarget.farmName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                aria-label="Close review modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-[13px] rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-4">
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Calf Name</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">{reviewTarget.calfName}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Ear Tag</dt>
                  <dd className="font-mono font-semibold text-[var(--text-primary)]">{reviewTarget.earTag}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Breed &amp; Sex</dt>
                  <dd className="font-semibold text-[var(--text-primary)] capitalize">
                    Boran &bull; {reviewTarget.sex}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Birth Date</dt>
                  <dd className="font-mono text-[var(--text-primary)]">{reviewTarget.birthDate || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Dam (Boran)</dt>
                  <dd className="text-[var(--text-primary)]">
                    {reviewTarget.damName}
                    {reviewTarget.damKNumberOrReg ? ` (${reviewTarget.damKNumberOrReg})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Sire (Boran)</dt>
                  <dd className="text-[var(--text-primary)]">
                    {reviewTarget.sireName}
                    {reviewTarget.sireKNumberOrReg ? ` (${reviewTarget.sireKNumberOrReg})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">Farmer</dt>
                  <dd className="text-[var(--text-primary)]">{reviewTarget.farmerName}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)] text-[11.5px]">30-Day Rule</dt>
                  <dd
                    className={`font-semibold ${
                      reviewTarget.within30Days === null
                        ? 'text-[var(--text-muted)]'
                        : reviewTarget.within30Days
                        ? 'text-[var(--status-verified-fg)]'
                        : 'text-[var(--status-pending-fg)]'
                    }`}
                  >
                    {reviewTarget.within30Days === null
                      ? 'Pending birth date'
                      : reviewTarget.within30Days
                      ? `On time (${reviewTarget.daysFromBirthAtSubmission} days)`
                      : `Late (${reviewTarget.daysFromBirthAtSubmission} days)`}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setReviewMode('approve')}
                  className={`h-9 rounded-md text-[13px] font-semibold transition-colors ${
                    reviewMode === 'approve'
                      ? 'bg-[#3E7D1F] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Approve &amp; Issue Letter
                </button>
                <button
                  type="button"
                  onClick={() => setReviewMode('reject')}
                  className={`h-9 rounded-md text-[13px] font-semibold transition-colors ${
                    reviewMode === 'reject'
                      ? 'bg-[#7B1113] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Reject / Return
                </button>
              </div>

              {reviewMode === 'approve' ? (
                <div>
                  <label className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5">
                    Officer Remarks (optional — printed on confirmation letter)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="e.g. Verified against herd register and BCBS guidelines."
                    className="w-full p-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
                  />
                  <p className="text-[12px] text-[var(--text-muted)] mt-2">
                    Approving automatically generates the official KLBA Confirmation Letter PDF and notifies{' '}
                    <strong className="text-[var(--text-primary)]">{reviewTarget.farmerName}</strong> in-app and via email record.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-[12.5px] font-semibold text-[var(--text-primary)] mb-1.5">
                    Reason for Rejection <span className="text-[#7B1113]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Explain what needs correction before resubmission."
                    className="w-full p-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
                  />
                </div>
              )}

              {reviewError && (
                <div className="rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-[13px] text-[var(--status-error-fg)]">
                  {reviewError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setReviewTarget(null)} disabled={reviewBusy}>
                  Cancel
                </Button>
                <Button
                  variant={reviewMode === 'approve' ? 'primary' : 'danger'}
                  onClick={() => void handleConfirmReview()}
                  disabled={reviewBusy}
                >
                  {reviewBusy
                    ? 'Processing…'
                    : reviewMode === 'approve'
                    ? 'Approve & Issue Letter'
                    : 'Confirm Rejection'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL (Pending for farmer / Rejected) */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="klba-pop-in w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--line)] flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                  {detailTarget.calfName}
                </h2>
                <p className="text-[12.5px] font-mono text-[var(--text-muted)] mt-0.5">
                  {detailTarget.referenceNumber} &bull; {statusLabel(detailTarget.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4 text-[13.5px]">
              <StatusBadge status={detailTarget.status} />
              {detailTarget.status === 'rejected' && detailTarget.rejectionReason && (
                <div className="rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-3.5 text-[var(--status-error-fg)]">
                  <p className="font-semibold text-[12.5px]">Reason Returned</p>
                  <p className="mt-1">{detailTarget.rejectionReason}</p>
                </div>
              )}
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 p-4 text-[13px]">
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Ear Tag</dt>
                  <dd className="font-mono font-semibold text-[var(--text-primary)]">{detailTarget.earTag}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Breed / Sex</dt>
                  <dd className="font-semibold text-[var(--text-primary)] capitalize">
                    Boran &bull; {detailTarget.sex}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Birth Date</dt>
                  <dd className="font-mono text-[var(--text-primary)]">{detailTarget.birthDate || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Farm</dt>
                  <dd className="text-[var(--text-primary)]">{detailTarget.farmName}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Dam (Boran)</dt>
                  <dd className="text-[var(--text-primary)]">{detailTarget.damName}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[var(--text-muted)]">Sire (Boran)</dt>
                  <dd className="text-[var(--text-primary)]">{detailTarget.sireName}</dd>
                </div>
              </dl>
              <div className="flex justify-end">
                <Button variant="secondary" onClick={() => setDetailTarget(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL CONFIRMATION LETTER MODAL */}
      {letterModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="letter-modal-title"
        >
          <div className="klba-pop-in w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
            <div className="no-print px-5 py-3.5 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="letter-modal-title" className="text-[15.5px] font-bold text-[var(--text-primary)]">
                  Official Confirmation Letter &mdash;{' '}
                  <span className="font-mono">{letterModal.letter.letterNumber}</span>
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Issued by Kenya Livestock Breeders Association &bull; Kenya Stud Book
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="min-h-[34px] px-3 text-[13px]"
                  onClick={() => window.print()}
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  Print
                </Button>
                <Button
                  variant="primary"
                  className="min-h-[34px] px-3 text-[13px]"
                  onClick={() => void handleDownloadPdf(letterModal.notification)}
                  disabled={pdfDownloadingId === letterModal.notification.id}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download PDF
                </Button>
                <button
                  type="button"
                  onClick={() => setLetterModal(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  aria-label="Close letter"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6 bg-[#EFECE6] dark:bg-[#171614]">
              <article className="print-letterhead-sheet mx-auto max-w-[680px] rounded-lg border border-[#D4D0C8] bg-white text-[#111111] p-6 sm:p-10 shadow-sm space-y-5">
                {/* Official KLBA Letterhead */}
                <header className="pb-3.5 border-b-2 border-[#7B1113]">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="shrink-0">
                      <KlbaLogo size={100} className="p-[3px]" />
                    </div>
                    <div className="flex-1 text-center leading-snug">
                      <p className="text-[17px] sm:text-[18px] font-bold tracking-tight text-[#111111]">
                        KENYA LIVESTOCK BREEDERS ASSOCIATION
                      </p>
                      <p className="mt-0.5 text-[12.5px] sm:text-[13px] font-bold text-[#111111]">
                        KENYA STUD BOOK AND DAIRY RECORDING SERVICE OF KENYA
                      </p>
                      <p className="mt-1 text-[11px] sm:text-[11.5px] text-[#333333]">
                        P.O BOX 478 - 20100, NAKURU, 20100 KENYA. TEL: +254 768 279 529, +254 051 2216996
                      </p>
                      <p className="text-[11px] sm:text-[11.5px] text-[#333333]">
                        Email: info@klba.or.ke, www.klba.or.ke
                      </p>
                    </div>
                    <div className="hidden sm:block w-[100px] shrink-0" aria-hidden="true" />
                  </div>
                </header>

                {/* Ref & Date */}
                <div className="flex flex-wrap items-start justify-between gap-2 text-[12.5px]">
                  <div>
                    <p className="font-bold font-mono">
                      OUR REF: KLBA/KSB/{letterModal.letter.letterNumber}
                    </p>
                    <p className="text-[#444444] font-mono text-[12px]">
                      Notification Ref: {letterModal.letter.referenceNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">Date: {letterModal.letter.issuedDateFormatted}</p>
                    <p className="text-[#444444] font-mono text-[12px]">
                      Herd No.: {letterModal.letter.herdNumber}
                    </p>
                  </div>
                </div>

                {/* Recipient */}
                <div className="text-[13px] leading-snug">
                  <p className="font-bold uppercase">{letterModal.letter.recipientName}</p>
                  <p className="font-semibold uppercase text-[#222222]">{letterModal.letter.farmName}</p>
                  {letterModal.letter.recipientAddressLines.map((line, i) => (
                    <p key={i} className="text-[#333333]">{line}</p>
                  ))}
                  {letterModal.letter.recipientEmail && (
                    <p className="text-[#333333]">Email: {letterModal.letter.recipientEmail}</p>
                  )}
                </div>

                <p className="text-[13px]">Dear Member / Breeder,</p>

                <p className="text-[13.5px] font-bold underline text-[#7B1113]">
                  {letterModal.letter.subject}
                </p>

                <div className="space-y-3 text-[13px] leading-relaxed text-[#1A1A1A] text-justify">
                  <p>
                    The Kenya Livestock Breeders Association (KLBA) &mdash; Kenya Stud Book hereby officially
                    confirms that your Boran calf birth notification under reference{' '}
                    <strong className="font-mono">{letterModal.letter.referenceNumber}</strong> has been
                    received, reviewed, and approved by the Institute in accordance with the Boran Cattle
                    Breeders&rsquo; Society (BCBS) stud book rules.
                  </p>
                  <p>
                    Please retain this confirmation letter for your herd records and quote both your Herd
                    Number (<strong className="font-mono">{letterModal.letter.herdNumber}</strong>) and
                    Notification Reference (
                    <strong className="font-mono">{letterModal.letter.referenceNumber}</strong>) in all
                    future registration, inspection, or pedigree correspondence.
                  </p>
                </div>

                {/* Structured Birth Summary Table */}
                <div className="space-y-2">
                  <p className="text-[12.5px] font-bold tracking-wide text-[#111111]">
                    CONFIRMED BORAN BIRTH DETAILS
                  </p>
                  <table className="w-full border-collapse text-[12.5px]">
                    <tbody>
                      {[
                        ['Calf Name', letterModal.letter.calfName],
                        ['Ear Tag Number', letterModal.letter.earTag],
                        ['Breed', 'Boran Cattle (BCBS / KSB Exclusive Birth Notification)'],
                        [
                          'Sex',
                          letterModal.letter.sex === 'female'
                            ? 'Female (Heifer Calf)'
                            : 'Male (Bull Calf)',
                        ],
                        ['Date of Birth', letterModal.letter.birthDate || 'Not recorded'],
                        [
                          'Birth Weight',
                          letterModal.letter.birthWeightKg != null
                            ? `${letterModal.letter.birthWeightKg} kg`
                            : 'Not specified',
                        ],
                        [
                          'Coat Colour / Markings',
                          [letterModal.letter.coatColour, letterModal.letter.markings]
                            .filter(Boolean)
                            .join(' — ') || 'To be recorded later',
                        ],
                        ['Dam (Boran)', letterModal.letter.damDisplay],
                        ['Sire (Boran)', letterModal.letter.sireDisplay],
                        [
                          '30-Day Rule Status',
                          letterModal.letter.within30Days === null ||
                          letterModal.letter.daysFromBirthAtSubmission === null
                            ? 'Not evaluated (birth date not recorded)'
                            : letterModal.letter.within30Days
                            ? `On Time — Submitted ${letterModal.letter.daysFromBirthAtSubmission} day(s) after birth`
                            : `Late — Submitted ${letterModal.letter.daysFromBirthAtSubmission} day(s) after birth`,
                        ],
                      ].map(([label, val], idx) => (
                        <tr
                          key={label}
                          className={idx % 2 === 0 ? 'bg-[#F6FAF2]' : 'bg-white'}
                        >
                          <th className="w-[38%] border border-[#CFCBC3] px-3 py-1.5 text-left font-bold text-[#2C2C2C]">
                            {label}
                          </th>
                          <td className="border border-[#CFCBC3] px-3 py-1.5 text-[#111111]">
                            {val}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {letterModal.letter.reviewNotes && (
                  <p className="text-[12.5px] text-[#333333]">
                    <strong>Officer Remarks:</strong> {letterModal.letter.reviewNotes}
                  </p>
                )}

                <p className="text-[11.5px] italic text-[#444444]">
                  Note: This confirmation letter records receipt and approval of the birth notification only.
                  Full stud book registration and issuance of a K-Number / Registration Certificate remain
                  subject to the Association&rsquo;s verification and fee requirements.
                </p>

                {/* Signature */}
                <div className="pt-2 text-[13px] space-y-6">
                  <p>Yours faithfully,</p>
                  <div>
                    <div className="w-44 border-b border-[#111111] mb-1" />
                    <p className="font-bold text-[#111111]">Registrar &mdash; Kenya Stud Book</p>
                    <p className="text-[12px] text-[#333333]">
                      Approved by: {letterModal.letter.approvedByName}
                    </p>
                    <p className="text-[12px] text-[#333333]">
                      Approval Date: {letterModal.letter.issuedDateFormatted}
                    </p>
                  </div>
                </div>

                <footer className="pt-3 border-t border-[#111111] text-[11px] text-center text-[#333333]">
                  NB: Cheques to be written in favour of &ldquo;KENYA STUD BOOK&rdquo; for further queries
                  you can send us email to info@klba.or.ke. Always remember to quote your Herd Number for
                  all correspondences made to KLBA.
                </footer>
              </article>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
