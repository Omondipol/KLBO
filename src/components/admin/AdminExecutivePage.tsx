import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  FileBarChart2,
  Hash,
  LayoutDashboard,
  Lock,
  PawPrint,
  Printer,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Settings2,
  ShieldAlert,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  formatRoleLabel,
  type AdminOverviewResponse,
  type BuiltReportResponse,
  type CeoDashboardResponse,
  type EnrichedWorkerMetric,
  type PrebuiltReportKey,
} from '../../lib/foundationApi';
import type { AuditLogEntry, ChangeReview, User } from '../../domain/types';
import { ExecutiveCharts } from './ExecutiveCharts';
import { AdminToolsSection } from './AdminToolsSection';

export type AdminExecTab = 'dashboard' | 'reviews' | 'tools' | 'workers' | 'reports';

const REPORT_OPTIONS: Array<{ key: PrebuiltReportKey; label: string; desc: string }> = [
  {
    key: 'registrations',
    label: 'Registrations by Period',
    desc: 'All animals submitted and verified in date range',
  },
  {
    key: 'revenue',
    label: 'Revenue by Period',
    desc: 'Completed payments collected in KES',
  },
  {
    key: 'unpaid-invoices',
    label: 'Unpaid Invoices',
    desc: 'Open balances across issued and part-paid invoices',
  },
  {
    key: 'milk-by-farm',
    label: 'Milk Records by Farm',
    desc: 'Total recorded and verified litres grouped by farm',
  },
  {
    key: 'staff-performance',
    label: 'Staff Performance',
    desc: 'Volume, quality score, turnaround and backlog metrics',
  },
  {
    key: 'audit-trail',
    label: 'Audit Trail',
    desc: 'Latest 500 immutable system actions',
  },
];

function mapReviewStatus(status: ChangeReview['status']): { kind: StatusKind; label: string } {
  if (status === 'approved') return { kind: 'verified', label: 'Approved' };
  if (status === 'rolled_back') return { kind: 'error', label: 'Rolled back' };
  return { kind: 'pending', label: 'Pending review' };
}

function formatJsonCompact(obj: Record<string, unknown> | null): string {
  if (!obj) return '—';
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
}

export function AdminExecutivePage({
  currentUser,
  initialTab,
  onNavigateHome,
  onOpenBreedsRules,
  onOpenUserManagement,
  onOpenAuditLog,
  onOpenNumbering,
  onOpenLetterhead,
  onShowToast,
}: {
  currentUser: User;
  initialTab?: AdminExecTab;
  onNavigateHome: () => void;
  onOpenBreedsRules: () => void;
  onOpenUserManagement?: () => void;
  onOpenAuditLog?: () => void;
  onOpenNumbering?: () => void;
  onOpenLetterhead?: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const defaultTab: AdminExecTab =
    initialTab ?? (currentUser.role === 'ceo' ? 'dashboard' : 'tools');
  const [tab, setTab] = useState<AdminExecTab>(defaultTab);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // 1. CEO Dashboard
  const [dashLoading, setDashLoading] = useState(false);
  const [dash, setDash] = useState<CeoDashboardResponse | null>(null);

  const loadDash = useCallback(async () => {
    setDashLoading(true);
    try {
      const res = await foundationApi.getCeoDashboard();
      setDash(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load CEO dashboard.');
    } finally {
      setDashLoading(false);
    }
  }, [onShowToast]);

  // 2. CEO Review Feed
  const [revStatus, setRevStatus] = useState('all');
  const [revRisk, setRevRisk] = useState('all');
  const [revSearch, setRevSearch] = useState('');
  const [revLoading, setRevLoading] = useState(false);
  const [reviews, setReviews] = useState<ChangeReview[]>([]);
  const [pendingReviewsCount, setPendingReviewsCount] = useState<number>(0);
  const [revUsers, setRevUsers] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [revBusyId, setRevBusyId] = useState<string | null>(null);
  const [blockBusyId, setBlockBusyId] = useState<string | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<ChangeReview | null>(null);
  const [rollbackReason, setRollbackReason] = useState('');
  const [rollbackError, setRollbackError] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setRevLoading(true);
    try {
      const [revRes, ovRes] = await Promise.all([
        foundationApi.getCeoChangeReviews({ status: revStatus, riskLevel: revRisk }),
        foundationApi.getAdminOverview(),
      ]);
      setReviews(revRes.reviews);
      setPendingReviewsCount(revRes.pendingCount);
      setRevUsers(ovRes.users);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load review feed.');
    } finally {
      setRevLoading(false);
    }
  }, [revStatus, revRisk, onShowToast]);

  // 3. IT Admin Tools Overview
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const res = await foundationApi.getAdminOverview();
      setOverview(res);
      setPendingReviewsCount(res.changeReviews.filter((r) => r.status === 'pending').length);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load IT Admin settings.');
    } finally {
      setOverviewLoading(false);
    }
  }, [onShowToast]);

  // 4. Worker Performance
  const [wkRole, setWkRole] = useState('all');
  const [wkRegion, setWkRegion] = useState('all');
  const [wkFrom, setWkFrom] = useState('');
  const [wkTo, setWkTo] = useState('');
  const [wkSearch, setWkSearch] = useState('');
  const [wkLoading, setWkLoading] = useState(false);
  const [wkExporting, setWkExporting] = useState<'csv' | 'pdf' | null>(null);
  const [workers, setWorkers] = useState<EnrichedWorkerMetric[]>([]);
  const [wkRolesList, setWkRolesList] = useState<string[]>([]);
  const [wkRegionsList, setWkRegionsList] = useState<string[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [workerProfile, setWorkerProfile] = useState<{
    metric: EnrichedWorkerMetric;
    timeline: AuditLogEntry[];
  } | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadWorkers = useCallback(async () => {
    setWkLoading(true);
    try {
      const res = await foundationApi.getWorkerPerformance({
        role: wkRole !== 'all' ? wkRole : undefined,
        region: wkRegion !== 'all' ? wkRegion : undefined,
        dateFrom: wkFrom || undefined,
        dateTo: wkTo || undefined,
      });
      setWorkers(res.workers);
      setWkRolesList(res.roles);
      setWkRegionsList(res.regions);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load worker metrics.');
    } finally {
      setWkLoading(false);
    }
  }, [wkRole, wkRegion, wkFrom, wkTo, onShowToast]);

  const openWorkerProfile = useCallback(
    async (userId: string) => {
      setTab('workers');
      setSelectedWorkerId(userId);
      setWorkerProfile(null);
      setProfileLoading(true);
      try {
        const res = await foundationApi.getWorkerProfile(userId, {
          dateFrom: wkFrom || undefined,
          dateTo: wkTo || undefined,
        });
        setWorkerProfile(res);
      } catch (err) {
        onShowToast('error', err instanceof Error ? err.message : 'Failed to load worker profile.');
        setSelectedWorkerId(null);
      } finally {
        setProfileLoading(false);
      }
    },
    [wkFrom, wkTo, onShowToast]
  );

  // 5. Reports
  const [reportKey, setReportKey] = useState<PrebuiltReportKey>('registrations');
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');
  const [repSearch, setRepSearch] = useState('');
  const [repLoading, setRepLoading] = useState(false);
  const [repData, setRepData] = useState<BuiltReportResponse | null>(null);
  const [repExporting, setRepExporting] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setRepLoading(true);
    try {
      const res = await foundationApi.getPrebuiltReport(reportKey, {
        dateFrom: repFrom || undefined,
        dateTo: repTo || undefined,
      });
      setRepData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load report.');
    } finally {
      setRepLoading(false);
    }
  }, [reportKey, repFrom, repTo, onShowToast]);

  useEffect(() => {
    if (tab === 'dashboard') void loadDash();
    if (tab === 'reviews') void loadReviews();
    if (tab === 'tools') void loadOverview();
    if (tab === 'workers') void loadWorkers();
    if (tab === 'reports') void loadReport();
  }, [tab, loadDash, loadReviews, loadOverview, loadWorkers, loadReport]);

  useEffect(() => {
    if (!rollbackTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRollbackTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rollbackTarget]);

  const handleRefreshActiveTab = async () => {
    setRefreshing(true);
    try {
      if (tab === 'dashboard') await loadDash();
      else if (tab === 'reviews') await loadReviews();
      else if (tab === 'tools') await loadOverview();
      else if (tab === 'workers') {
        await loadWorkers();
        if (selectedWorkerId) await openWorkerProfile(selectedWorkerId);
      } else if (tab === 'reports') await loadReport();
      onShowToast('info', 'Suite data refreshed.');
    } finally {
      setRefreshing(false);
    }
  };

  const filteredReviews = useMemo(() => {
    const q = revSearch.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter((r) =>
      `${r.summary} ${r.entityType} ${r.madeByName} ${r.reviewNote || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [reviews, revSearch]);

  const filteredRevUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return revUsers.filter((u) => {
      if (userRoleFilter === 'farmer' && u.role !== 'farmer') return false;
      if (userRoleFilter === 'employees' && u.role === 'farmer') return false;
      if (!q) return true;
      return `${u.name} ${u.email} ${u.region} ${u.role}`.toLowerCase().includes(q);
    });
  }, [revUsers, userSearch, userRoleFilter]);

  const filteredWorkers = useMemo(() => {
    const q = wkSearch.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter((w) =>
      `${w.name} ${w.email} ${w.region} ${formatRoleLabel(w.role)}`.toLowerCase().includes(q)
    );
  }, [workers, wkSearch]);

  const filteredReportRows = useMemo(() => {
    if (!repData) return [];
    const q = repSearch.trim().toLowerCase();
    if (!q) return repData.rows;
    return repData.rows.filter((row) =>
      row.some((cell) => String(cell ?? '').toLowerCase().includes(q))
    );
  }, [repData, repSearch]);

  if (currentUser.role !== 'ceo' && currentUser.role !== 'it_admin') {
    return (
      <Card className="space-y-3 border-[var(--status-error-border)] bg-[var(--status-error-bg)]">
        <h1 className="klba-page-title text-[var(--status-error-fg)]">Access restricted</h1>
        <p className="text-[14px] text-[var(--status-error-fg)]">
          Admin and Executive tools are restricted to the CEO and IT Admin.
        </p>
        <Button variant="secondary" onClick={onNavigateHome}>
          Back to dashboard
        </Button>
      </Card>
    );
  }

  const handleConfirmRollback = async (e: FormEvent) => {
    e.preventDefault();
    if (!rollbackTarget) return;
    if (!rollbackReason.trim()) {
      setRollbackError('Please enter a reason for removing/rolling back this change.');
      return;
    }
    setRevBusyId(rollbackTarget.id);
    setRollbackError(null);
    try {
      const res = await foundationApi.rollbackChangeReview(rollbackTarget.id, rollbackReason.trim());
      onShowToast('success', res.note);
      setRollbackTarget(null);
      setRollbackReason('');
      await loadReviews();
    } catch (err) {
      setRollbackError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRevBusyId(null);
    }
  };

  const pendingBadgeCount = dash?.cards.pendingReviewsTotal ?? pendingReviewsCount;

  const tabs: Array<{ id: AdminExecTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'CEO Dashboard', icon: LayoutDashboard },
    {
      id: 'reviews',
      label: pendingBadgeCount > 0 ? `CEO Review Feed (${pendingBadgeCount})` : 'CEO Review Feed',
      icon: ShieldAlert,
    },
    { id: 'tools', label: 'IT Admin Tools', icon: Settings2 },
    { id: 'workers', label: 'Worker Performance', icon: Users },
    { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  ];

  const suiteLinks = [
    onOpenUserManagement && { label: 'User Management', icon: Users, onClick: onOpenUserManagement },
    onOpenAuditLog && { label: 'Audit Log', icon: ScrollText, onClick: onOpenAuditLog },
    onOpenNumbering && { label: 'Numbers & Formats', icon: Hash, onClick: onOpenNumbering },
    { label: 'Breeds & Rules', icon: BookOpen, onClick: onOpenBreedsRules },
    onOpenLetterhead && { label: 'Official Letterhead', icon: Printer, onClick: onOpenLetterhead },
  ].filter(Boolean) as Array<{ label: string; icon: typeof Users; onClick: () => void }>;

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Admin & Executive Suite' },
            ]}
          />
          <h1 className="klba-page-title">Admin &amp; Executive Suite</h1>
          <p className="text-[14.5px] text-[var(--text-muted)] max-w-2xl">
            Registry oversight, high-risk change approvals with rollback, system governance, worker quality metrics, and audit-ready reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" onClick={handleRefreshActiveTab} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          {currentUser.role === 'ceo' && pendingBadgeCount > 0 && tab !== 'reviews' && (
            <Button
              variant="primary"
              onClick={() => {
                setRevStatus('pending');
                setTab('reviews');
              }}
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              Review pending ({pendingBadgeCount})
            </Button>
          )}
        </div>
      </div>

      {/* Connected Administration Modules Bar */}
      {suiteLinks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-[var(--shadow-xs)]">
          <span className="text-[12.5px] font-semibold text-[var(--text-muted)] mr-1">
            Administration modules:
          </span>
          {suiteLinks.map((lnk) => {
            const Icon = lnk.icon;
            return (
              <button
                key={lnk.label}
                type="button"
                onClick={lnk.onClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-transparent hover:border-[var(--line)] hover:bg-[var(--bg-surface-muted)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <Icon className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                {lnk.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div
        className="flex items-center gap-1 border-b border-[var(--line)] overflow-x-auto"
        role="tablist"
        aria-label="Admin and executive sections"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(t.id);
                setSelectedWorkerId(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-semibold border-b-2 -mb-[1px] transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[var(--green-700)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${active ? 'text-[#3E7D1F] dark:text-[#B0E888]' : ''}`}
                aria-hidden="true"
              />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content Panel */}
      <div key={tab} className="klba-page-enter">
        {/* 1. CEO DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            {dashLoading || !dash ? (
              <Card>
                <SkeletonTable rows={5} />
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                        Farms Registered
                      </span>
                      <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#E5F5D7] text-[#265E10] dark:bg-[#1F3B13] dark:text-[#B0E888]">
                        <Building2 className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <p className="text-[28px] font-bold tracking-[-0.02em] tabular-nums leading-tight">
                        {dash.cards.totalFarms}
                      </p>
                      <p className="text-[12.5px] text-[var(--status-verified-fg)] font-semibold mt-1 tabular-nums">
                        {dash.cards.verifiedFarms} verified farms
                      </p>
                    </div>
                  </Card>

                  <Card className="flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                        Animals Registered
                      </span>
                      <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#E8EEF9] text-[#2E4B8A] dark:bg-[#1B2B4A] dark:text-[#9BB8F0]">
                        <PawPrint className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <p className="text-[28px] font-bold tracking-[-0.02em] tabular-nums leading-tight">
                        {dash.cards.totalAnimals}
                      </p>
                      <p className="text-[12.5px] text-[var(--text-muted)] mt-1 tabular-nums">
                        <strong className="text-[var(--text-primary)]">{dash.cards.verifiedAnimals}</strong> verified ·{' '}
                        <strong className="text-[var(--text-primary)]">{dash.cards.awaitingAnimals}</strong> waiting
                      </p>
                    </div>
                  </Card>

                  <button
                    type="button"
                    onClick={() => {
                      setReportKey('revenue');
                      setTab('reports');
                    }}
                    className="text-left rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)] transition-all duration-150 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                        Revenue Collected
                      </span>
                      <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#E5F5D7] text-[#265E10] dark:bg-[#1F3B13] dark:text-[#B0E888]">
                        <Wallet className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <p className="text-[24px] font-bold tracking-[-0.02em] tabular-nums text-[var(--status-verified-fg)] leading-tight">
                        KES {dash.cards.revenueCollectedKes.toLocaleString('en-KE')}
                      </p>
                      <p className="text-[12.5px] text-[var(--status-error-fg)] font-semibold mt-1 tabular-nums">
                        Outstanding: KES {dash.cards.outstandingKes.toLocaleString('en-KE')}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRevStatus(dash.cards.pendingReviewsTotal > 0 ? 'pending' : 'all');
                      setTab('reviews');
                    }}
                    className="text-left rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)] transition-all duration-150 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                        Certificates &amp; Alerts
                      </span>
                      <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#FEF3DB] text-[#945600] dark:bg-[#46320E] dark:text-[#FFD27D]">
                        <Award className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <p className="text-[28px] font-bold tracking-[-0.02em] tabular-nums leading-tight">
                        {dash.cards.certificatesIssued}
                      </p>
                      <p className="text-[12.5px] text-[var(--text-muted)] mt-1 tabular-nums">
                        {dash.cards.pendingReviewsTotal} pending reviews
                        {dash.cards.highRiskPendingReviews > 0 && (
                          <span className="text-[var(--status-error-fg)] font-semibold">
                            {' '}· {dash.cards.highRiskPendingReviews} high-risk
                          </span>
                        )}
                      </p>
                    </div>
                  </button>
                </div>

                <ExecutiveCharts dash={dash} />

                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="klba-section-heading">Worker Activity Summary</h2>
                      <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
                        Top active registry staff — select any row to inspect their full audit timeline.
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setTab('workers')}>
                      Open full performance view
                    </Button>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                    <table className="w-full text-left border-collapse text-[14px]">
                      <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Staff Member</th>
                          <th className="px-3.5 py-2.5 font-semibold">Role</th>
                          <th className="px-3.5 py-2.5 font-semibold">Region</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Visits</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Verified</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Quality %</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Actions Logged</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {dash.workerActivity.map((w) => (
                          <tr
                            key={w.userId}
                            onClick={() => openWorkerProfile(w.userId)}
                            className="cursor-pointer hover:bg-[var(--bg-zebra)] transition-colors"
                          >
                            <td className="px-3.5 py-2.5 font-semibold text-[var(--text-link)]">
                              {w.name}
                            </td>
                            <td className="px-3.5 py-2.5">{formatRoleLabel(w.role)}</td>
                            <td className="px-3.5 py-2.5 text-[var(--text-muted)]">{w.region}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.visitsCompleted}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.animalsVerified}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold">
                              {w.qualityScorePct}%
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.totalActionsLogged}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </>
            )}
          </div>
        )}

        {/* 2. CEO REVIEW FEED */}
        {tab === 'reviews' && (
          <div className="space-y-5">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="klba-section-heading">Live IT Admin &amp; High-Risk Change Feed</h2>
                  <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                    Newest first. Rolling back reverts future configuration without altering already-issued invoices, certificates, or verified animals.
                  </p>
                </div>
                {currentUser.role !== 'ceo' && (
                  <StatusChip status="locked" label="CEO approval required for sign-off" />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_190px_190px] gap-3 items-end">
                <div className="space-y-1.5">
                  <label htmlFor="rev-search" className="block text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Search changes
                  </label>
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="rev-search"
                      type="search"
                      value={revSearch}
                      onChange={(e) => setRevSearch(e.target.value)}
                      placeholder="Filter by summary, actor, entity, or rollback note..."
                      className="w-full min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
                    />
                  </div>
                </div>
                <SelectField id="rev-status" label="Status" value={revStatus} onChange={(e) => setRevStatus(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="pending">Pending review</option>
                  <option value="approved">Approved</option>
                  <option value="rolled_back">Rolled back</option>
                </SelectField>
                <SelectField id="rev-risk" label="Risk level" value={revRisk} onChange={(e) => setRevRisk(e.target.value)}>
                  <option value="all">All levels</option>
                  <option value="high">High risk only</option>
                  <option value="normal">Normal</option>
                </SelectField>
              </div>

              {revLoading ? (
                <SkeletonTable rows={5} />
              ) : filteredReviews.length === 0 ? (
                <EmptyState
                  message="No changes match the current filters."
                  actionLabel="Show all changes"
                  onAction={() => {
                    setRevStatus('all');
                    setRevRisk('all');
                    setRevSearch('');
                  }}
                />
              ) : (
                <div className="space-y-3">
                  {filteredReviews.map((r) => {
                    const chip = mapReviewStatus(r.status);
                    const isHigh = r.riskLevel === 'high';
                    const highlightPending = isHigh && r.status === 'pending';
                    return (
                      <div
                        key={r.id}
                        className={`rounded-xl border p-4 space-y-3 transition-colors ${
                          highlightPending
                            ? 'border-[var(--status-error-border)] bg-[var(--status-error-bg)]/45'
                            : 'border-[var(--line)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                              <StatusChip status={chip.kind} label={chip.label} />
                              <span className="font-semibold text-[var(--text-muted)] capitalize">
                                {r.entityType.replace(/_/g, ' ')}
                              </span>
                              {isHigh && (
                                <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-error-fg)]">
                                  <span aria-hidden="true">·</span>
                                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                  High risk
                                </span>
                              )}
                            </div>
                            <p className="text-[15px] font-semibold text-[var(--text-primary)]">{r.summary}</p>
                            <p className="text-[12.5px] text-[var(--text-muted)]">
                              By <strong className="text-[var(--text-primary)]">{r.madeByName}</strong> ·{' '}
                              <span className="tabular-nums">{new Date(r.madeAt).toLocaleString('en-KE')}</span>
                              {r.reviewNote && (
                                <span> · Note: <em>{r.reviewNote}</em></span>
                              )}
                            </p>
                          </div>

                          {currentUser.role === 'ceo' && r.status === 'pending' && (
                            <div className="flex flex-wrap gap-2 shrink-0">
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={revBusyId === r.id}
                                onClick={async () => {
                                  setRevBusyId(r.id);
                                  try {
                                    await foundationApi.approveChangeReview(r.id);
                                    onShowToast('success', 'Change approved.');
                                    await loadReviews();
                                  } catch (err) {
                                    onShowToast('error', err instanceof Error ? err.message : 'Approval failed.');
                                  } finally {
                                    setRevBusyId(null);
                                  }
                                }}
                              >
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                Approve
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={revBusyId === r.id}
                                onClick={() => {
                                  setRollbackTarget(r);
                                  setRollbackReason('');
                                  setRollbackError(null);
                                }}
                              >
                                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                                Remove / Roll back
                              </Button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                          <div className="rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] p-3 overflow-x-auto">
                            <p className="font-semibold text-[var(--text-muted)] mb-1">Previous Value</p>
                            <pre className="whitespace-pre-wrap font-mono text-[11.5px] text-[var(--text-primary)] leading-relaxed">
                              {formatJsonCompact(r.oldValue)}
                            </pre>
                          </div>
                          <div className="rounded-lg bg-[var(--status-verified-bg)]/45 border border-[var(--status-verified-border)] p-3 overflow-x-auto">
                            <p className="font-semibold text-[var(--status-verified-fg)] mb-1">Updated Value</p>
                            <pre className="whitespace-pre-wrap font-mono text-[11.5px] text-[var(--text-primary)] leading-relaxed">
                              {formatJsonCompact(r.newValue)}
                            </pre>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {currentUser.role === 'ceo' && (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="klba-section-heading">Account Block / Unblock Control</h2>
                    <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                      Immediately suspend or restore login access for any user account.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        aria-label="Search accounts"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, email, region..."
                        className="min-h-[38px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                    <select
                      aria-label="Filter accounts by type"
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      className="min-h-[38px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[13px] font-semibold text-[var(--text-primary)]"
                    >
                      <option value="all">All accounts ({revUsers.length})</option>
                      <option value="employees">Staff &amp; Leadership</option>
                      <option value="farmer">Farmers</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Name</th>
                        <th className="px-3.5 py-2.5 font-semibold">Email</th>
                        <th className="px-3.5 py-2.5 font-semibold">Role</th>
                        <th className="px-3.5 py-2.5 font-semibold">Region</th>
                        <th className="px-3.5 py-2.5 font-semibold">Status</th>
                        <th className="px-3.5 py-2.5 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {filteredRevUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[var(--bg-zebra)] transition-colors">
                          <td className="px-3.5 py-2.5 font-semibold">{u.name}</td>
                          <td className="px-3.5 py-2.5 text-[var(--text-muted)]">{u.email}</td>
                          <td className="px-3.5 py-2.5">{formatRoleLabel(u.role)}</td>
                          <td className="px-3.5 py-2.5 text-[var(--text-muted)]">{u.region}</td>
                          <td className="px-3.5 py-2.5">
                            <StatusChip status={u.blocked ? 'error' : 'verified'} label={u.blocked ? 'Blocked' : 'Active'} />
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {u.id !== currentUser.id ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={blockBusyId === u.id}
                                onClick={async () => {
                                  setBlockBusyId(u.id);
                                  try {
                                    await foundationApi.ceoBlockUser(u.id, !u.blocked);
                                    onShowToast('success', `${u.name} ${!u.blocked ? 'blocked' : 'unblocked'}.`);
                                    await loadReviews();
                                  } catch (err) {
                                    onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
                                  } finally {
                                    setBlockBusyId(null);
                                  }
                                }}
                              >
                                {u.blocked ? (
                                  <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                {u.blocked ? 'Unblock' : 'Block'}
                              </Button>
                            ) : (
                              <span className="text-[12px] text-[var(--text-muted)]">Current session</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredRevUsers.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-[13.5px] text-[var(--text-muted)]">
                            No accounts match your search filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* 3. IT ADMIN TOOLS */}
        {tab === 'tools' && (
          <AdminToolsSection
            loading={overviewLoading}
            overview={overview}
            onRefresh={loadOverview}
            onOpenBreedsRules={onOpenBreedsRules}
            onOpenNumbering={onOpenNumbering}
            onShowToast={onShowToast}
          />
        )}

        {/* 4. WORKER PERFORMANCE */}
        {tab === 'workers' && (
          <div className="space-y-4">
            {selectedWorkerId ? (
              profileLoading || !workerProfile ? (
                <Card className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Button variant="secondary" size="sm" onClick={() => setSelectedWorkerId(null)}>
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      Back to table
                    </Button>
                    <span className="text-[14px] text-[var(--text-muted)]">Loading staff timeline...</span>
                  </div>
                  <SkeletonTable rows={5} />
                </Card>
              ) : (
                <Card className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <Button variant="secondary" size="sm" onClick={() => setSelectedWorkerId(null)}>
                        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                        Back to table
                      </Button>
                      <div>
                        <h2 className="klba-section-heading">{workerProfile.metric.name}</h2>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {formatRoleLabel(workerProfile.metric.role)} · {workerProfile.metric.region} · {workerProfile.metric.email}
                        </p>
                      </div>
                    </div>
                    <StatusChip
                      status={workerProfile.metric.qualityScorePct >= 80 ? 'verified' : 'pending'}
                      label={`Quality Score: ${workerProfile.metric.qualityScorePct}%`}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Visits Done</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">{workerProfile.metric.visitsCompleted}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Appr / Rej</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">
                        {workerProfile.metric.approvals} / {workerProfile.metric.rejections}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Milk Verified</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">{workerProfile.metric.milkEntriesVerified}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Lab Tests</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">{workerProfile.metric.labTestsEntered}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Avg Action Time</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">{workerProfile.metric.avgActionHours}h</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 p-3.5">
                      <p className="text-[12px] font-medium text-[var(--text-muted)]">Backlog / Corr.</p>
                      <p className="text-[22px] font-bold tabular-nums mt-0.5">
                        {workerProfile.metric.backlogCount} / {workerProfile.metric.correctionsNeeded}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-[14.5px] font-semibold">
                      Full Activity Timeline ({workerProfile.timeline.length})
                    </h3>
                    {workerProfile.timeline.length === 0 ? (
                      <p className="text-[14px] text-[var(--text-muted)]">No logged actions in this date range.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                        <table className="w-full text-left border-collapse text-[13px]">
                          <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                            <tr>
                              <th className="px-3.5 py-2.5 font-semibold">Time</th>
                              <th className="px-3.5 py-2.5 font-semibold">Action</th>
                              <th className="px-3.5 py-2.5 font-semibold">Entity</th>
                              <th className="px-3.5 py-2.5 font-semibold">Record ID</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--line)]">
                            {workerProfile.timeline.map((log) => (
                              <tr key={log.id} className="hover:bg-[var(--bg-zebra)] transition-colors">
                                <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                                  {new Date(log.timestamp).toLocaleString('en-KE')}
                                </td>
                                <td className="px-3.5 py-2.5 font-semibold">{log.action}</td>
                                <td className="px-3.5 py-2.5">{log.entityType}</td>
                                <td className="px-3.5 py-2.5 font-mono text-[12px] text-[var(--text-muted)]">
                                  {log.entityId}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </Card>
              )
            ) : (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="klba-section-heading">Staff Performance &amp; Quality</h2>
                    <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                      Click any staff member to inspect their complete audit timeline.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={wkExporting !== null}
                      onClick={async () => {
                        setWkExporting('csv');
                        try {
                          await foundationApi.downloadWorkersExport('csv', {
                            dateFrom: wkFrom || undefined,
                            dateTo: wkTo || undefined,
                          });
                          onShowToast('success', 'Staff performance CSV downloaded.');
                        } catch (err) {
                          onShowToast('error', err instanceof Error ? err.message : 'Export failed.');
                        } finally {
                          setWkExporting(null);
                        }
                      }}
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      {wkExporting === 'csv' ? 'Exporting...' : 'Excel (CSV)'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={wkExporting !== null}
                      onClick={async () => {
                        setWkExporting('pdf');
                        try {
                          await foundationApi.downloadWorkersExport('pdf', {
                            dateFrom: wkFrom || undefined,
                            dateTo: wkTo || undefined,
                          });
                          onShowToast('success', 'Staff performance PDF downloaded.');
                        } catch (err) {
                          onShowToast('error', err instanceof Error ? err.message : 'Export failed.');
                        } finally {
                          setWkExporting(null);
                        }
                      }}
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      {wkExporting === 'pdf' ? 'Exporting...' : 'PDF Report'}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <div className="space-y-1.5">
                    <label htmlFor="wk-search" className="block text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Search staff
                    </label>
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="wk-search"
                        type="search"
                        value={wkSearch}
                        onChange={(e) => setWkSearch(e.target.value)}
                        placeholder="Name, email, region..."
                        className="w-full min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                  </div>
                  <SelectField id="wk-role" label="Role" value={wkRole} onChange={(e) => setWkRole(e.target.value)}>
                    <option value="all">All roles</option>
                    {wkRolesList.map((r) => (
                      <option key={r} value={r}>
                        {formatRoleLabel(r as User['role'])}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField id="wk-region" label="Region" value={wkRegion} onChange={(e) => setWkRegion(e.target.value)}>
                    <option value="all">All regions</option>
                    {wkRegionsList.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </SelectField>
                  <TextField id="wk-from" label="From date" type="date" value={wkFrom} onChange={(e) => setWkFrom(e.target.value)} />
                  <TextField id="wk-to" label="To date" type="date" value={wkTo} onChange={(e) => setWkTo(e.target.value)} />
                </div>

                {wkLoading ? (
                  <SkeletonTable rows={6} />
                ) : filteredWorkers.length === 0 ? (
                  <EmptyState
                    message="No staff members match these filters."
                    actionLabel="Clear filters"
                    onAction={() => {
                      setWkRole('all');
                      setWkRegion('all');
                      setWkFrom('');
                      setWkTo('');
                      setWkSearch('');
                    }}
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                    <table className="w-full text-left border-collapse text-[14px]">
                      <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Staff Member</th>
                          <th className="px-3.5 py-2.5 font-semibold">Role · Region</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Visits</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Verified</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Appr / Rej</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Avg Hrs</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Backlog</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Corrections</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Quality</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {filteredWorkers.map((w) => (
                          <tr
                            key={w.userId}
                            onClick={() => openWorkerProfile(w.userId)}
                            className="cursor-pointer hover:bg-[var(--bg-zebra)] transition-colors"
                          >
                            <td className="px-3.5 py-2.5 font-semibold text-[var(--text-link)]">{w.name}</td>
                            <td className="px-3.5 py-2.5">
                              <p className="font-semibold text-[var(--text-primary)]">{formatRoleLabel(w.role)}</p>
                              <p className="text-[12px] text-[var(--text-muted)]">{w.region}</p>
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.visitsCompleted}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.animalsVerified}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">
                              {w.approvals} / {w.rejections}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.avgActionHours}h</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.backlogCount}</td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{w.correctionsNeeded}</td>
                            <td className="px-3.5 py-2.5 text-right">
                              <StatusChip
                                status={w.qualityScorePct >= 80 ? 'verified' : 'pending'}
                                label={`${w.qualityScorePct}%`}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}
          </div>
        )}

        {/* 5. PREBUILT REPORTS */}
        {tab === 'reports' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {REPORT_OPTIONS.map((opt) => {
                const active = reportKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setReportKey(opt.key)}
                    className={`text-left rounded-xl border p-4 transition-all duration-150 ${
                      active
                        ? 'border-[var(--green-700)] bg-[var(--status-verified-bg)]/60 text-[var(--text-primary)] ring-1 ring-[var(--green-700)]/30 shadow-[var(--shadow-xs)]'
                        : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-zebra)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[15px] text-[var(--text-primary)]">{opt.label}</p>
                      {active && (
                        <CheckCircle2
                          className="w-4 h-4 shrink-0 text-[var(--status-verified-fg)] mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="text-[12.5px] text-[var(--text-muted)] mt-1 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            <Card className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="klba-section-heading">{repData?.title ?? 'Report Preview'}</h2>
                  {repData && (
                    <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{repData.summaryLine}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-end gap-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="rep-search" className="block text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Filter rows
                    </label>
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="rep-search"
                        type="search"
                        value={repSearch}
                        onChange={(e) => setRepSearch(e.target.value)}
                        placeholder="Search preview..."
                        className="min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                  </div>
                  <TextField id="rep-from" label="From" type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} />
                  <TextField id="rep-to" label="To" type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} />
                  <Button
                    variant="secondary"
                    disabled={repExporting === 'csv'}
                    onClick={async () => {
                      setRepExporting('csv');
                      try {
                        await foundationApi.downloadPrebuiltReport(reportKey, 'csv', {
                          dateFrom: repFrom || undefined,
                          dateTo: repTo || undefined,
                        });
                        onShowToast('success', 'Excel CSV report downloaded.');
                      } catch (err) {
                        onShowToast('error', err instanceof Error ? err.message : 'Export failed.');
                      } finally {
                        setRepExporting(null);
                      }
                    }}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {repExporting === 'csv' ? 'Exporting...' : 'Excel'}
                  </Button>
                  <Button
                    variant="primary"
                    disabled={repExporting === 'pdf'}
                    onClick={async () => {
                      setRepExporting('pdf');
                      try {
                        await foundationApi.downloadPrebuiltReport(reportKey, 'pdf', {
                          dateFrom: repFrom || undefined,
                          dateTo: repTo || undefined,
                        });
                        onShowToast('success', 'PDF report downloaded.');
                      } catch (err) {
                        onShowToast('error', err instanceof Error ? err.message : 'Export failed.');
                      } finally {
                        setRepExporting(null);
                      }
                    }}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {repExporting === 'pdf' ? 'Exporting...' : 'PDF'}
                  </Button>
                </div>
              </div>

              {repLoading || !repData ? (
                <SkeletonTable rows={6} />
              ) : filteredReportRows.length === 0 ? (
                <EmptyState
                  message="No rows found for this report and filter criteria."
                  actionLabel="Reset filters"
                  onAction={() => {
                    setRepFrom('');
                    setRepTo('');
                    setRepSearch('');
                  }}
                />
              ) : (
                <div className="space-y-2">
                  <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                        <tr>
                          {repData.headers.map((h) => (
                            <th key={h} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {filteredReportRows.slice(0, 100).map((row, idx) => (
                          <tr key={idx} className="hover:bg-[var(--bg-zebra)] transition-colors">
                            {row.map((cell, ci) => (
                              <td key={ci} className="px-3.5 py-2.5 whitespace-nowrap tabular-nums">
                                {String(cell ?? '—')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)] tabular-nums">
                    Showing {Math.min(100, filteredReportRows.length)} of {filteredReportRows.length} rows
                    {filteredReportRows.length > 100 ? ' — export Excel or PDF for the complete dataset.' : '.'}
                  </p>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* Rollback Modal */}
      {rollbackTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove and roll back change"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRollbackTarget(null);
          }}
          className="klba-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          <Card className="klba-pop-enter w-full max-w-lg space-y-4 shadow-[var(--shadow-md)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Remove &amp; Roll Back Change</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setRollbackTarget(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-zebra)] transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[14px]">
              Rolling back: <strong>{rollbackTarget.summary}</strong>
            </p>
            <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
              The change will revert to its previous value while preserving full audit history. Already-issued invoices, receipts, certificates, and verified animals will not be altered.
            </p>
            <form onSubmit={handleConfirmRollback} className="space-y-3">
              <TextAreaField
                id="rb-reason"
                label="Reason for rollback"
                required
                rows={3}
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="Explain why this change is being removed..."
              />
              {rollbackError && (
                <p role="alert" className="text-[13px] font-semibold text-[var(--status-error-fg)]">
                  {rollbackError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setRollbackTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={revBusyId === rollbackTarget.id}>
                  {revBusyId === rollbackTarget.id ? 'Rolling back...' : 'Confirm rollback'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
