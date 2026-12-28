import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileBarChart2,
  LayoutDashboard,
  Lock,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import type {
  AnimalClass,
  AuditLogEntry,
  BreedPurpose,
  ChangeReview,
  LearnPage,
  NotificationRule,
  User,
} from '../../domain/types';

export type AdminExecTab = 'dashboard' | 'reviews' | 'tools' | 'workers' | 'reports';

const PIE_COLORS = ['#3E7D1F', '#B26A00', '#9CA3AF'];
const REV_COLORS = ['#3E7D1F', '#7B1113'];

const REPORT_OPTIONS: Array<{ key: PrebuiltReportKey; label: string; desc: string }> = [
  { key: 'registrations', label: 'Registrations by Period', desc: 'All animals submitted and verified in date range' },
  { key: 'revenue', label: 'Revenue by Period', desc: 'Completed payments collected in KES' },
  { key: 'unpaid-invoices', label: 'Unpaid Invoices', desc: 'Open balances across issued and part-paid invoices' },
  { key: 'milk-by-farm', label: 'Milk Records by Farm', desc: 'Total recorded and verified litres grouped by farm' },
  { key: 'staff-performance', label: 'Staff Performance', desc: 'Volume, quality score, turnaround and backlog metrics' },
  { key: 'audit-trail', label: 'Audit Trail', desc: 'Latest 500 immutable system actions' },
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
  onShowToast,
}: {
  currentUser: User;
  initialTab?: AdminExecTab;
  onNavigateHome: () => void;
  onOpenBreedsRules: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const defaultTab: AdminExecTab =
    initialTab ?? (currentUser.role === 'ceo' ? 'dashboard' : 'tools');
  const [tab, setTab] = useState<AdminExecTab>(defaultTab);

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
  const [revLoading, setRevLoading] = useState(false);
  const [reviews, setReviews] = useState<ChangeReview[]>([]);
  const [revUsers, setRevUsers] = useState<User[]>([]);
  const [revBusyId, setRevBusyId] = useState<string | null>(null);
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
      setRevUsers(ovRes.users);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load review feed.');
    } finally {
      setRevLoading(false);
    }
  }, [revStatus, revRisk, onShowToast]);

  // 3. IT Admin Tools
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [minLact, setMinLact] = useState('5');
  const [syncSecs, setSyncSecs] = useState('30');
  const [dataSaver, setDataSaver] = useState(false);
  const [kPrefix, setKPrefix] = useState('K');
  const [hbVolume, setHbVolume] = useState('85');
  const [hbTemplates, setHbTemplates] = useState<Record<AnimalClass, string>>({
    Pedigree: '',
    Purebred: '',
    Foundation: '',
    Pool: '',
  });
  const [notifRules, setNotifRules] = useState<NotificationRule[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [savingNotifs, setSavingNotifs] = useState(false);
  const [editingLearn, setEditingLearn] = useState<LearnPage | null>(null);
  const [learnBusy, setLearnBusy] = useState(false);
  const [breedBusyId, setBreedBusyId] = useState<string | null>(null);
  const [ruleBusyId, setRuleBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const res = await foundationApi.getAdminOverview();
      setOverview(res);
      setMinLact(String(res.settings.minLactationVerifiedRecords ?? 5));
      setSyncSecs(String(res.settings.syncIntervalSeconds ?? 30));
      setDataSaver(Boolean(res.settings.dataSaverDefault));
      setKPrefix(res.settings.kNumberPrefix || 'K');
      setHbVolume(String(res.settings.herdBookVolume ?? 85));
      setHbTemplates(
        res.settings.herdBookTemplates ?? {
          Pedigree: '',
          Purebred: '',
          Foundation: '',
          Pool: '',
        }
      );
      setNotifRules(res.settings.notificationRules ?? []);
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
  const [wkLoading, setWkLoading] = useState(false);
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

  const openWorkerProfile = async (userId: string) => {
    setSelectedWorkerId(userId);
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
  };

  // 5. Reports
  const [reportKey, setReportKey] = useState<PrebuiltReportKey>('registrations');
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');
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

  if (currentUser.role !== 'ceo' && currentUser.role !== 'it_admin') {
    return (
      <Card className="space-y-3 border-[var(--maroon)] bg-[var(--status-error-bg)]">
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

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await foundationApi.updateAdminSettings({
        minLactationVerifiedRecords: Number(minLact),
        syncIntervalSeconds: Number(syncSecs),
        dataSaverDefault: dataSaver,
      });
      onShowToast('success', 'System settings updated and logged for CEO review.');
      await loadOverview();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveTemplates = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTemplates(true);
    try {
      await foundationApi.updateNumberingSettings({
        kNumberPrefix: kPrefix,
        herdBookVolume: Number(hbVolume),
        herdBookTemplates: hbTemplates,
      });
      onShowToast('success', 'Herd book number templates updated and logged.');
      await loadOverview();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to save templates.');
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleSaveNotifRules = async () => {
    setSavingNotifs(true);
    try {
      await foundationApi.updateNotificationRules(notifRules);
      onShowToast('success', 'Notification rules saved and logged.');
      await loadOverview();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to save notification rules.');
    } finally {
      setSavingNotifs(false);
    }
  };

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

  const tabs: Array<{ id: AdminExecTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'CEO Dashboard', icon: LayoutDashboard },
    { id: 'reviews', label: 'CEO Review Feed', icon: ShieldAlert },
    { id: 'tools', label: 'IT Admin Tools', icon: Settings2 },
    { id: 'workers', label: 'Worker Performance', icon: Users },
    { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Admin & Executive' },
          ]}
        />
        <h1 className="klba-page-title">Admin &amp; Executive Suite</h1>
        <p className="text-[15px] text-[var(--text-muted)]">
          Governance controls, CEO review feed with rollback, operational KPIs, staff performance, and prebuilt reports.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--line)] overflow-x-auto" role="tablist" aria-label="Admin and executive sections">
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
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] font-semibold border-b-2 -mb-[1px] transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#3E7D1F] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#3E7D1F] dark:text-[#B0E888]' : ''}`} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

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
                <Card className="space-y-1">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Farms Registered
                  </p>
                  <p className="text-[28px] font-bold tabular-nums">{dash.cards.totalFarms}</p>
                  <p className="text-[12px] text-[var(--status-verified-fg)] font-bold">
                    {dash.cards.verifiedFarms} verified
                  </p>
                </Card>
                <Card className="space-y-1">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Animals Registered
                  </p>
                  <p className="text-[28px] font-bold tabular-nums">{dash.cards.totalAnimals}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    <strong>{dash.cards.verifiedAnimals}</strong> verified ·{' '}
                    <strong>{dash.cards.awaitingAnimals}</strong> waiting
                  </p>
                </Card>
                <Card className="space-y-1">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Revenue Collected
                  </p>
                  <p className="text-[26px] font-bold tabular-nums text-[var(--status-verified-fg)]">
                    KES {dash.cards.revenueCollectedKes.toLocaleString()}
                  </p>
                  <p className="text-[12px] text-[var(--maroon)] font-bold">
                    Outstanding: KES {dash.cards.outstandingKes.toLocaleString()}
                  </p>
                </Card>
                <Card className="space-y-1">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Certificates &amp; Alerts
                  </p>
                  <p className="text-[28px] font-bold tabular-nums">{dash.cards.certificatesIssued}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {dash.cards.pendingReviewsTotal} pending reviews
                    {dash.cards.highRiskPendingReviews > 0 && (
                      <span className="text-[var(--maroon)] font-bold">
                        {' '}· {dash.cards.highRiskPendingReviews} high-risk
                      </span>
                    )}
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card className="space-y-2">
                  <h2 className="klba-section-heading">Verified vs Waiting Animals</h2>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={dash.verificationSplit}
                          dataKey="value"
                          nameKey="name"
                          outerRadius={88}
                          label
                        >
                          {dash.verificationSplit.map((entry, idx) => (
                            <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="space-y-2">
                  <h2 className="klba-section-heading">Revenue Collected vs Outstanding (KES)</h2>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dash.revenueSplit}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="value" name="KES" radius={[6, 6, 0, 0]}>
                          {dash.revenueSplit.map((entry, idx) => (
                            <Cell key={entry.name} fill={REV_COLORS[idx % REV_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="space-y-2">
                  <h2 className="klba-section-heading">Top Regions (Farms &amp; Animals)</h2>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dash.topRegions} margin={{ bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                        <XAxis dataKey="region" angle={-20} textAnchor="end" interval={0} fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="farms" name="Farms" fill="#3E7D1F" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="animals" name="Animals" fill="#7B1113" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="space-y-2">
                  <h2 className="klba-section-heading">Monthly Registrations Trend</h2>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={dash.monthlyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                        <XAxis dataKey="month" fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="farms" name="Farms" stroke="#3E7D1F" strokeWidth={2.5} />
                        <Line type="monotone" dataKey="animals" name="Animals" stroke="#7B1113" strokeWidth={2.5} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>

              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="klba-section-heading">Worker Activity Summary</h2>
                  <Button variant="secondary" onClick={() => setTab('workers')}>
                    Open full performance view
                  </Button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3 py-2 font-bold">Staff Member</th>
                        <th className="px-3 py-2 font-bold">Role</th>
                        <th className="px-3 py-2 font-bold">Region</th>
                        <th className="px-3 py-2 font-bold text-right">Visits</th>
                        <th className="px-3 py-2 font-bold text-right">Verified</th>
                        <th className="px-3 py-2 font-bold text-right">Quality %</th>
                        <th className="px-3 py-2 font-bold text-right">Actions Logged</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {dash.workerActivity.map((w) => (
                        <tr key={w.userId} className="hover:bg-[var(--bg-zebra)]">
                          <td className="px-3 py-2 font-bold">{w.name}</td>
                          <td className="px-3 py-2">{formatRoleLabel(w.role)}</td>
                          <td className="px-3 py-2">{w.region}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{w.visitsCompleted}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{w.animalsVerified}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold">{w.qualityScorePct}%</td>
                          <td className="px-3 py-2 text-right tabular-nums">{w.totalActionsLogged}</td>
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="klba-section-heading">Live IT Admin &amp; High-Risk Change Feed</h2>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Newest first. Removing a change rolls back future settings without altering already-issued invoices, certificates, or verified animals.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <SelectField id="rev-status" label="Status" value={revStatus} onChange={(e) => setRevStatus(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="pending">Pending review</option>
                  <option value="approved">Approved</option>
                  <option value="rolled_back">Rolled back</option>
                </SelectField>
                <SelectField id="rev-risk" label="Risk" value={revRisk} onChange={(e) => setRevRisk(e.target.value)}>
                  <option value="all">All levels</option>
                  <option value="high">High risk only</option>
                  <option value="normal">Normal</option>
                </SelectField>
              </div>
            </div>

            {revLoading ? (
              <SkeletonTable rows={5} />
            ) : reviews.length === 0 ? (
              <EmptyState
                message="No changes match the current filters."
                actionLabel="Show all changes"
                onAction={() => {
                  setRevStatus('all');
                  setRevRisk('all');
                }}
              />
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => {
                  const chip = mapReviewStatus(r.status);
                  const isHigh = r.riskLevel === 'high';
                  return (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isHigh && r.status === 'pending'
                          ? 'border-[var(--maroon)] bg-[#FFF7F7]'
                          : 'border-[var(--line)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {isHigh && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--maroon)] px-2 py-0.5 text-[11px] font-bold text-white">
                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                HIGH RISK
                              </span>
                            )}
                            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                              {r.entityType.replace(/_/g, ' ')}
                            </span>
                            <StatusChip status={chip.kind} label={chip.label} />
                          </div>
                          <p className="text-[15px] font-bold">{r.summary}</p>
                          <p className="text-[12px] text-[var(--text-muted)]">
                            By <strong>{r.madeByName}</strong> · {new Date(r.madeAt).toLocaleString('en-KE')}
                            {r.reviewNote && (
                              <span> · Note: <em>{r.reviewNote}</em></span>
                            )}
                          </p>
                        </div>

                        {currentUser.role === 'ceo' && r.status === 'pending' && (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="primary"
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
                        <div className="rounded-lg bg-[var(--bg-zebra)] border border-[var(--line)] p-2.5 overflow-x-auto">
                          <p className="font-bold text-[var(--text-muted)] mb-1">Old Value</p>
                          <pre className="whitespace-pre-wrap font-mono text-[11px]">{formatJsonCompact(r.oldValue)}</pre>
                        </div>
                        <div className="rounded-lg bg-[#F5FBF0] border border-[#CFE5BE] p-2.5 overflow-x-auto">
                          <p className="font-bold text-[var(--status-verified-fg)] mb-1">New Value</p>
                          <pre className="whitespace-pre-wrap font-mono text-[11px]">{formatJsonCompact(r.newValue)}</pre>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {currentUser.role === 'ceo' && (
            <Card className="space-y-3">
              <h2 className="klba-section-heading">Account Block / Unblock Control</h2>
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Name</th>
                      <th className="px-3 py-2 font-bold">Email</th>
                      <th className="px-3 py-2 font-bold">Role</th>
                      <th className="px-3 py-2 font-bold">Region</th>
                      <th className="px-3 py-2 font-bold">Status</th>
                      <th className="px-3 py-2 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {revUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2 font-bold">{u.name}</td>
                        <td className="px-3 py-2">{u.email}</td>
                        <td className="px-3 py-2">{formatRoleLabel(u.role)}</td>
                        <td className="px-3 py-2">{u.region}</td>
                        <td className="px-3 py-2">
                          <StatusChip status={u.blocked ? 'error' : 'verified'} label={u.blocked ? 'Blocked' : 'Active'} />
                        </td>
                        <td className="px-3 py-2 text-right">
                          {u.id !== currentUser.id && (
                            <Button
                              variant="secondary"
                              onClick={async () => {
                                try {
                                  await foundationApi.ceoBlockUser(u.id, !u.blocked);
                                  onShowToast('success', `${u.name} ${!u.blocked ? 'blocked' : 'unblocked'}.`);
                                  await loadReviews();
                                } catch (err) {
                                  onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
                                }
                              }}
                            >
                              {u.blocked ? <Unlock className="w-4 h-4" aria-hidden="true" /> : <Lock className="w-4 h-4" aria-hidden="true" />}
                              {u.blocked ? 'Unblock' : 'Block'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* 3. IT ADMIN TOOLS */}
      {tab === 'tools' && (
        <div className="space-y-5">
          {overviewLoading || !overview ? (
            <Card>
              <SkeletonTable rows={6} />
            </Card>
          ) : (
            <>
              {/* Min Lactation Cert Records & General Settings */}
              <Card className="space-y-4">
                <h2 className="klba-section-heading">System &amp; Lactation Certificate Settings</h2>
                <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <TextField
                    id="set-min-lact"
                    label="Min verified milk records for lactation cert"
                    type="number"
                    min={1}
                    value={minLact}
                    onChange={(e) => setMinLact(e.target.value)}
                  />
                  <TextField
                    id="set-sync"
                    label="Inspector offline sync interval (seconds)"
                    type="number"
                    min={5}
                    value={syncSecs}
                    onChange={(e) => setSyncSecs(e.target.value)}
                  />
                  <label className="flex items-center gap-2 min-h-[44px] text-[14px] font-bold">
                    <input
                      type="checkbox"
                      checked={dataSaver}
                      onChange={(e) => setDataSaver(e.target.checked)}
                      className="w-4 h-4"
                    />
                    Default photo data saver (Wi-Fi only)
                  </label>
                  <div className="sm:col-span-3">
                    <Button type="submit" variant="primary" disabled={savingSettings}>
                      <Save className="w-4 h-4" aria-hidden="true" />
                      {savingSettings ? 'Saving...' : 'Save system settings'}
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Herd Book Number Templates */}
              <Card className="space-y-4">
                <h2 className="klba-section-heading">Herd Book Number Templates</h2>
                <form onSubmit={handleSaveTemplates} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextField
                      id="hb-prefix"
                      label="K Number Prefix"
                      value={kPrefix}
                      onChange={(e) => setKPrefix(e.target.value.toUpperCase())}
                    />
                    <TextField
                      id="hb-vol"
                      label="Herd Book Volume (Roman numeral integer)"
                      type="number"
                      min={1}
                      max={3999}
                      value={hbVolume}
                      onChange={(e) => setHbVolume(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['Pedigree', 'Purebred', 'Foundation', 'Pool'] as AnimalClass[]).map((cls) => (
                      <TextField
                        key={cls}
                        id={`hb-tpl-${cls}`}
                        label={`${cls} template`}
                        value={hbTemplates[cls] ?? ''}
                        onChange={(e) =>
                          setHbTemplates((prev) => ({ ...prev, [cls]: e.target.value }))
                        }
                      />
                    ))}
                  </div>
                  <Button type="submit" variant="primary" disabled={savingTemplates}>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {savingTemplates ? 'Saving...' : 'Save herd book templates'}
                  </Button>
                </form>
              </Card>

              {/* Breed Purpose Tags */}
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="klba-section-heading">Breed Purpose Tags</h2>
                  <Button variant="secondary" onClick={onOpenBreedsRules}>
                    Open full Breeds &amp; Rules page
                  </Button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3 py-2 font-bold">Code</th>
                        <th className="px-3 py-2 font-bold">Breed</th>
                        <th className="px-3 py-2 font-bold">Species</th>
                        <th className="px-3 py-2 font-bold">Purpose Tag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {overview.breeds.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2 font-mono font-bold">{b.code}</td>
                          <td className="px-3 py-2 font-bold">{b.name}</td>
                          <td className="px-3 py-2 capitalize">{b.species}</td>
                          <td className="px-3 py-2">
                            <select
                              aria-label={`Purpose for ${b.name}`}
                              disabled={breedBusyId === b.id}
                              value={b.purpose}
                              onChange={async (e) => {
                                const nextPurpose = e.target.value as BreedPurpose;
                                setBreedBusyId(b.id);
                                try {
                                  await foundationApi.updateBreedPurpose(b.id, { purpose: nextPurpose });
                                  onShowToast('success', `${b.name} purpose changed to ${nextPurpose}.`);
                                  await loadOverview();
                                } catch (err) {
                                  onShowToast('error', err instanceof Error ? err.message : 'Update failed.');
                                } finally {
                                  setBreedBusyId(null);
                                }
                              }}
                              className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] font-bold"
                            >
                              <option value="dairy">Dairy</option>
                              <option value="beef">Beef</option>
                              <option value="both">Both</option>
                              <option value="unknown">Unknown</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Active Class Rule Tables */}
              <Card className="space-y-3">
                <h2 className="klba-section-heading">Class Grading Rule Table (Active Versions)</h2>
                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3 py-2 font-bold">Breed Group</th>
                        <th className="px-3 py-2 font-bold">Dam × Sire</th>
                        <th className="px-3 py-2 font-bold">Resulting Class</th>
                        <th className="px-3 py-2 font-bold">Version</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {overview.classRules
                        .filter((r) => r.active)
                        .slice(0, 20)
                        .map((rule) => (
                          <tr key={rule.id}>
                            <td className="px-3 py-2 font-bold">{rule.breedGroup}</td>
                            <td className="px-3 py-2">{rule.damClass} × {rule.sireClass}</td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Resulting class for ${rule.breedGroup} ${rule.damClass} x ${rule.sireClass}`}
                                disabled={ruleBusyId === rule.id}
                                value={rule.resultingClass}
                                onChange={async (e) => {
                                  const nextClass = e.target.value as AnimalClass;
                                  setRuleBusyId(rule.id);
                                  try {
                                    await foundationApi.updateClassRule(rule.id, nextClass);
                                    onShowToast('success', 'Rule updated (new version saved, CEO alerted).');
                                    await loadOverview();
                                  } catch (err) {
                                    onShowToast('error', err instanceof Error ? err.message : 'Rule update failed.');
                                  } finally {
                                    setRuleBusyId(null);
                                  }
                                }}
                                className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] font-bold"
                              >
                                <option value="Pool">Pool</option>
                                <option value="Foundation">Foundation</option>
                                <option value="Purebred">Purebred</option>
                                <option value="Pedigree">Pedigree</option>
                              </select>
                            </td>
                            <td className="px-3 py-2 font-mono">v{rule.version}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Notification Rules */}
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="klba-section-heading">Notification Rules</h2>
                  <Button variant="primary" disabled={savingNotifs} onClick={handleSaveNotifRules}>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {savingNotifs ? 'Saving...' : 'Save notification rules'}
                  </Button>
                </div>
                <div className="space-y-2">
                  {notifRules.map((rule, idx) => (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold">{rule.label}</span>
                          {rule.highRisk && (
                            <span className="rounded bg-[var(--maroon)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              HIGH RISK
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[var(--text-muted)]">
                          Recipients: {rule.recipientRoles.join(', ')} · Channels: {rule.channels.join(', ')}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 font-bold text-[13px]">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            setNotifRules((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x))
                            )
                          }
                          className="w-4 h-4"
                        />
                        Enabled
                      </label>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Learn Pages */}
              <Card className="space-y-3">
                <h2 className="klba-section-heading">Learn Pages</h2>
                {overview.learnPages.length === 0 ? (
                  <p className="text-[14px] text-[var(--text-muted)]">No Learn pages found.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {overview.learnPages.map((p) => (
                      <div key={p.id} className="rounded-lg border border-[var(--line)] p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold">{p.title}</p>
                            <p className="text-[12px] text-[var(--text-muted)]">{p.breedName}</p>
                          </div>
                          <Button variant="secondary" onClick={() => setEditingLearn({ ...p })}>
                            Edit
                          </Button>
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)] line-clamp-2">{p.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* 4. WORKER PERFORMANCE */}
      {tab === 'workers' && (
        <div className="space-y-4">
          {selectedWorkerId && workerProfile ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Button variant="secondary" onClick={() => setSelectedWorkerId(null)}>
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg bg-[var(--bg-zebra)] p-3">
                  <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Visits Done</p>
                  <p className="text-[22px] font-bold tabular-nums">{workerProfile.metric.visitsCompleted}</p>
                </div>
                <div className="rounded-lg bg-[var(--bg-zebra)] p-3">
                  <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Approvals / Rejections</p>
                  <p className="text-[22px] font-bold tabular-nums">
                    {workerProfile.metric.approvals} / {workerProfile.metric.rejections}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--bg-zebra)] p-3">
                  <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Avg Action Time</p>
                  <p className="text-[22px] font-bold tabular-nums">{workerProfile.metric.avgActionHours}h</p>
                </div>
                <div className="rounded-lg bg-[var(--bg-zebra)] p-3">
                  <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Backlog / Corrections</p>
                  <p className="text-[22px] font-bold tabular-nums">
                    {workerProfile.metric.backlogCount} / {workerProfile.metric.correctionsNeeded}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-[14px] font-bold">Full Activity Timeline ({workerProfile.timeline.length})</h3>
                {profileLoading ? (
                  <SkeletonTable rows={4} />
                ) : workerProfile.timeline.length === 0 ? (
                  <p className="text-[14px] text-[var(--text-muted)]">No logged actions in this date range.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                        <tr>
                          <th className="px-3 py-2 font-bold">Time</th>
                          <th className="px-3 py-2 font-bold">Action</th>
                          <th className="px-3 py-2 font-bold">Entity</th>
                          <th className="px-3 py-2 font-bold">Record ID</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {workerProfile.timeline.map((log) => (
                          <tr key={log.id}>
                            <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                              {new Date(log.timestamp).toLocaleString('en-KE')}
                            </td>
                            <td className="px-3 py-2 font-bold">{log.action}</td>
                            <td className="px-3 py-2">{log.entityType}</td>
                            <td className="px-3 py-2 font-mono text-[12px]">{log.entityId}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="klba-section-heading">Staff Performance &amp; Quality</h2>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => foundationApi.downloadWorkersExport('csv', { dateFrom: wkFrom || undefined, dateTo: wkTo || undefined })}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Excel (CSV)
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => foundationApi.downloadWorkersExport('pdf', { dateFrom: wkFrom || undefined, dateTo: wkTo || undefined })}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    PDF Report
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <SelectField id="wk-role" label="Role" value={wkRole} onChange={(e) => setWkRole(e.target.value)}>
                  <option value="all">All roles</option>
                  {wkRolesList.map((r) => (
                    <option key={r} value={r}>{r}</option>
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
              ) : workers.length === 0 ? (
                <EmptyState
                  message="No staff members match these filters."
                  actionLabel="Clear filters"
                  onAction={() => {
                    setWkRole('all');
                    setWkRegion('all');
                    setWkFrom('');
                    setWkTo('');
                  }}
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3 py-2.5 font-bold">Staff Member</th>
                        <th className="px-3 py-2.5 font-bold">Role / Region</th>
                        <th className="px-3 py-2.5 font-bold text-right">Visits</th>
                        <th className="px-3 py-2.5 font-bold text-right">Verified</th>
                        <th className="px-3 py-2.5 font-bold text-right">Appr / Rej</th>
                        <th className="px-3 py-2.5 font-bold text-right">Avg Hrs</th>
                        <th className="px-3 py-2.5 font-bold text-right">Backlog</th>
                        <th className="px-3 py-2.5 font-bold text-right">Corrections</th>
                        <th className="px-3 py-2.5 font-bold text-right">Quality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {workers.map((w) => (
                        <tr
                          key={w.userId}
                          onClick={() => openWorkerProfile(w.userId)}
                          className="cursor-pointer hover:bg-[var(--bg-zebra)]"
                        >
                          <td className="px-3 py-2.5 font-bold text-[var(--text-link)]">{w.name}</td>
                          <td className="px-3 py-2.5">
                            <p className="font-bold">{formatRoleLabel(w.role)}</p>
                            <p className="text-[12px] text-[var(--text-muted)]">{w.region}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{w.visitsCompleted}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{w.animalsVerified}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {w.approvals} / {w.rejections}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{w.avgActionHours}h</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{w.backlogCount}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{w.correctionsNeeded}</td>
                          <td className="px-3 py-2.5 text-right">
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
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {REPORT_OPTIONS.map((opt) => {
              const active = reportKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setReportKey(opt.key)}
                  className={`text-left rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-[#3E7D1F] bg-[#EBF7E2]'
                      : 'border-[var(--line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  <p className="font-bold text-[15px]">{opt.label}</p>
                  <p className="text-[12px] text-[var(--text-muted)] mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="klba-section-heading">{repData?.title ?? 'Report Preview'}</h2>
                {repData && (
                  <p className="text-[13px] text-[var(--text-muted)]">{repData.summaryLine}</p>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-2">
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
                  Excel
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
                  PDF
                </Button>
              </div>
            </div>

            {repLoading || !repData ? (
              <SkeletonTable rows={6} />
            ) : repData.rows.length === 0 ? (
              <EmptyState
                message="No rows found for this report and date range."
                actionLabel="Clear dates"
                onAction={() => {
                  setRepFrom('');
                  setRepTo('');
                }}
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      {repData.headers.map((h) => (
                        <th key={h} className="px-3 py-2 font-bold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {repData.rows.slice(0, 100).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-zebra)]">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 whitespace-nowrap tabular-nums">
                            {String(cell ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Rollback Modal */}
      {rollbackTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove and roll back change"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Remove &amp; Roll Back Change</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setRollbackTarget(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[14px]">
              Rolling back: <strong>{rollbackTarget.summary}</strong>
            </p>
            <p className="text-[13px] text-[var(--text-muted)]">
              The change will revert to its old value while preserving full history. Already-issued invoices, receipts, certificates, and verified animals will not be altered.
            </p>
            <form onSubmit={handleConfirmRollback} className="space-y-3">
              <TextAreaField
                id="rb-reason"
                label="Reason for rollback (required)"
                rows={3}
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="Explain why this change is being removed..."
              />
              {rollbackError && (
                <p role="alert" className="text-[13px] font-bold text-[var(--status-error-fg)]">
                  {rollbackError}
                </p>
              )}
              <div className="flex justify-end gap-2">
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

      {/* Edit Learn Page Modal */}
      {editingLearn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit learn page"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Edit Learn Page — {editingLearn.breedName}</h2>
              <button
                type="button"
                aria-label="Close learn modal"
                onClick={() => setEditingLearn(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLearnBusy(true);
                try {
                  await foundationApi.updateLearnPage(editingLearn.id, {
                    title: editingLearn.title,
                    summary: editingLearn.summary,
                    gradingNotes: editingLearn.gradingNotes,
                    upgradePath: editingLearn.upgradePath,
                    verificationSteps: editingLearn.verificationSteps,
                    inspectorChecklist: editingLearn.inspectorChecklist,
                    imageUrl: editingLearn.imageUrl,
                  });
                  onShowToast('success', 'Learn page saved with old/new history.');
                  setEditingLearn(null);
                  await loadOverview();
                } catch (err) {
                  onShowToast('error', err instanceof Error ? err.message : 'Save failed.');
                } finally {
                  setLearnBusy(false);
                }
              }}
              className="space-y-3"
            >
              <TextField
                id="lp-title"
                label="Title"
                value={editingLearn.title}
                onChange={(e) => setEditingLearn({ ...editingLearn, title: e.target.value })}
              />
              <TextField
                id="lp-image"
                label="Image URL (optional)"
                placeholder="/assets/learn/boran.jpg"
                value={editingLearn.imageUrl ?? ''}
                onChange={(e) => setEditingLearn({ ...editingLearn, imageUrl: e.target.value })}
              />
              <TextAreaField
                id="lp-summary"
                label="Summary"
                rows={3}
                value={editingLearn.summary}
                onChange={(e) => setEditingLearn({ ...editingLearn, summary: e.target.value })}
              />
              <TextAreaField
                id="lp-grading"
                label="How Animals Are Rated & Classes Reached"
                rows={3}
                value={editingLearn.gradingNotes}
                onChange={(e) => setEditingLearn({ ...editingLearn, gradingNotes: e.target.value })}
              />
              <TextAreaField
                id="lp-verification"
                label="What Happens at Verification"
                rows={3}
                value={editingLearn.verificationSteps ?? ''}
                onChange={(e) =>
                  setEditingLearn({ ...editingLearn, verificationSteps: e.target.value })
                }
              />
              <TextAreaField
                id="lp-inspector"
                label="What Inspectors Look At"
                rows={3}
                value={editingLearn.inspectorChecklist ?? ''}
                onChange={(e) =>
                  setEditingLearn({ ...editingLearn, inspectorChecklist: e.target.value })
                }
              />
              <TextAreaField
                id="lp-upgrade"
                label="Upgrade Path"
                rows={2}
                value={editingLearn.upgradePath}
                onChange={(e) => setEditingLearn({ ...editingLearn, upgradePath: e.target.value })}
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditingLearn(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={learnBusy}>
                  {learnBusy ? 'Saving...' : 'Save page'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
