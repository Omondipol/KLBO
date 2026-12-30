import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BellRing,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Layers,
  Printer,
  Search,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  type AlertCentreItem,
  type AlertCentreResponse,
  type AnimalSearchResponse,
  type BreedTotalsResponse,
  type FarmSearchRow,
  type PaginatedResponse,
  type StaffAnalyticsResponse,
} from '../../lib/foundationApi';
import type { Breed, Farm, User } from '../../domain/types';

export type StaffToolsTab = 'alerts' | 'farms' | 'animals' | 'breeds' | 'analytics';

const PAGE_SIZE = 50;

function mapGenericStatus(status: string): { kind: StatusKind; label: string } {
  switch (status) {
    case 'verified':
      return { kind: 'verified', label: 'Verified' };
    case 'pending_verification':
    case 'awaiting_verification':
    case 'paid':
    case 'needs_information':
      return { kind: 'pending', label: status.replace(/_/g, ' ') };
    case 'rejected':
    case 'blocked':
      return { kind: 'error', label: status.replace(/_/g, ' ') };
    default:
      return { kind: 'locked', label: status.replace(/_/g, ' ') || 'Draft' };
  }
}

function PaginationBar({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (next: number) => void;
}) {
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)] text-[13px]">
      <span className="text-[var(--text-muted)] tabular-nums">
        Showing <strong>{start}</strong>–<strong>{end}</strong> of <strong>{total}</strong> records (50 per page)
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPage(Math.max(1, page - 1))}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          Previous
        </Button>
        <span className="px-2 font-bold tabular-nums">
          Page {page} / {totalPages}
        </span>
        <Button
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => onPage(Math.min(totalPages, page + 1))}
        >
          Next
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function StaffToolsPage({
  currentUser,
  initialTab = 'alerts',
  onNavigateHome,
  onOpenFarm,
  onOpenAnimal,
  onOpenFarmVerifications,
  onOpenAnimalVerifications,
  onShowToast,
}: {
  currentUser: User;
  initialTab?: StaffToolsTab;
  onNavigateHome: () => void;
  onOpenFarm: (farmId: string) => void;
  onOpenAnimal: (animalId: string) => void;
  onOpenFarmVerifications: () => void;
  onOpenAnimalVerifications: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [tab, setTab] = useState<StaffToolsTab>(initialTab);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [allFarms, setAllFarms] = useState<Farm[]>([]);

  useEffect(() => {
    Promise.all([
      foundationApi.listBreeds().catch(() => ({ breeds: [] })),
      foundationApi.listFarms().catch(() => ({ farms: [] })),
    ]).then(([bRes, fRes]) => {
      setBreeds(bRes.breeds);
      setAllFarms(fRes.farms);
    });
  }, []);

  // 1. Alert Centre state
  const [alertType, setAlertType] = useState<'all' | 'farm' | 'farmer' | 'business' | 'animal'>('all');
  const [alertRegion, setAlertRegion] = useState('');
  const [alertAge, setAlertAge] = useState<'all' | 'today' | 'gt24h' | 'gt3d' | 'gt7d'>('all');
  const [alertSearch, setAlertSearch] = useState('');
  const [alertPage, setAlertPage] = useState(1);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsData, setAlertsData] = useState<AlertCentreResponse | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    try {
      const res = await foundationApi.getStaffAlerts({
        type: alertType,
        region: alertRegion || undefined,
        age: alertAge,
        search: alertSearch.trim() || undefined,
        page: alertPage,
        pageSize: PAGE_SIZE,
      });
      setAlertsData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load alert centre.');
    } finally {
      setAlertsLoading(false);
    }
  }, [alertType, alertRegion, alertAge, alertSearch, alertPage, onShowToast]);

  useEffect(() => {
    if (tab === 'alerts') void loadAlerts();
  }, [tab, loadAlerts]);

  const handleMarkRead = async (item: AlertCentreItem) => {
    setMarkingId(item.id);
    try {
      await foundationApi.markStaffAlertRead(item.id);
      setAlertsData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((x) => (x.id === item.id ? { ...x, read: true } : x)),
            }
          : prev
      );
      onShowToast('success', 'Marked as read.');
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to mark as read.');
    } finally {
      setMarkingId(null);
    }
  };

  const handleOpenAlert = (item: AlertCentreItem) => {
    if (item.openTarget.page === 'farm-detail') onOpenFarm(item.openTarget.id);
    else if (item.openTarget.page === 'animal-detail') onOpenAnimal(item.openTarget.id);
    else if (item.openTarget.page === 'farm-verifications') onOpenFarmVerifications();
    else onOpenAnimalVerifications();
  };

  // 2. Farm View state
  const [farmQuery, setFarmQuery] = useState('');
  const [farmCounty, setFarmCounty] = useState('');
  const [farmStatus, setFarmStatus] = useState('');
  const [farmPage, setFarmPage] = useState(1);
  const [farmsLoading, setFarmsLoading] = useState(false);
  const [farmsData, setFarmsData] = useState<PaginatedResponse<FarmSearchRow> | null>(null);
  const [farmBusyKey, setFarmBusyKey] = useState<string | null>(null);

  const loadFarms = useCallback(async () => {
    setFarmsLoading(true);
    try {
      const res = await foundationApi.searchFarms({
        q: farmQuery.trim() || undefined,
        county: farmCounty || undefined,
        status: farmStatus || undefined,
        page: farmPage,
        pageSize: PAGE_SIZE,
      });
      setFarmsData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to search farms.');
    } finally {
      setFarmsLoading(false);
    }
  }, [farmQuery, farmCounty, farmStatus, farmPage, onShowToast]);

  useEffect(() => {
    if (tab === 'farms') void loadFarms();
  }, [tab, loadFarms]);

  // 3. Animal Search state
  const [anQuery, setAnQuery] = useState('');
  const [anBreedId, setAnBreedId] = useState('');
  const [anClass, setAnClass] = useState('');
  const [anSex, setAnSex] = useState('');
  const [anSpecies, setAnSpecies] = useState('');
  const [anFarmId, setAnFarmId] = useState('');
  const [anCounty, setAnCounty] = useState('');
  const [anStatus, setAnStatus] = useState('');
  const [anYear, setAnYear] = useState('');
  const [anEarTag, setAnEarTag] = useState('');
  const [anKNumber, setAnKNumber] = useState('');
  const [anRegNumber, setAnRegNumber] = useState('');
  const [anPage, setAnPage] = useState(1);
  const [anLoading, setAnLoading] = useState(false);
  const [anData, setAnData] = useState<AnimalSearchResponse | null>(null);

  const loadAnimals = useCallback(async () => {
    setAnLoading(true);
    try {
      const res = await foundationApi.searchAnimals({
        q: anQuery.trim() || undefined,
        breedId: anBreedId || undefined,
        animalClass: anClass || undefined,
        sex: anSex || undefined,
        species: anSpecies || undefined,
        farmId: anFarmId || undefined,
        county: anCounty || undefined,
        status: anStatus || undefined,
        year: anYear || undefined,
        earTag: anEarTag.trim() || undefined,
        kNumber: anKNumber.trim() || undefined,
        regNumber: anRegNumber.trim() || undefined,
        page: anPage,
        pageSize: PAGE_SIZE,
      });
      setAnData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to search animals.');
    } finally {
      setAnLoading(false);
    }
  }, [
    anQuery,
    anBreedId,
    anClass,
    anSex,
    anSpecies,
    anFarmId,
    anCounty,
    anStatus,
    anYear,
    anEarTag,
    anKNumber,
    anRegNumber,
    anPage,
    onShowToast,
  ]);

  useEffect(() => {
    if (tab === 'animals') void loadAnimals();
  }, [tab, loadAnimals]);

  // 4. Breed Totals state
  const [breedPurpose, setBreedPurpose] = useState<'all' | 'dairy' | 'beef'>('all');
  const [breedLoading, setBreedLoading] = useState(false);
  const [breedData, setBreedData] = useState<BreedTotalsResponse | null>(null);

  const loadBreeds = useCallback(async () => {
    setBreedLoading(true);
    try {
      const res = await foundationApi.getBreedTotals(breedPurpose);
      setBreedData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load breed totals.');
    } finally {
      setBreedLoading(false);
    }
  }, [breedPurpose, onShowToast]);

  useEffect(() => {
    if (tab === 'breeds') void loadBreeds();
  }, [tab, loadBreeds]);

  // 5. Analytics state
  const todayIso = new Date().toISOString().slice(0, 10);
  const yearAgoDate = new Date();
  yearAgoDate.setUTCFullYear(yearAgoDate.getUTCFullYear() - 1);
  const yearAgoIso = yearAgoDate.toISOString().slice(0, 10);

  const [granularity, setGranularity] = useState<'week' | 'month' | 'year'>('month');
  const [dateFrom, setDateFrom] = useState(yearAgoIso);
  const [dateTo, setDateTo] = useState(todayIso);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<StaffAnalyticsResponse | null>(null);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await foundationApi.getStaffAnalytics({ granularity, dateFrom, dateTo });
      setAnalyticsData(res);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [granularity, dateFrom, dateTo, onShowToast]);

  useEffect(() => {
    if (tab === 'analytics') void loadAnalytics();
  }, [tab, loadAnalytics]);

  const countiesList = [...new Set(allFarms.map((f) => f.county).filter(Boolean))].sort();

  const clearAnimalFilters = () => {
    setAnQuery('');
    setAnBreedId('');
    setAnClass('');
    setAnSex('');
    setAnSpecies('');
    setAnFarmId('');
    setAnCounty('');
    setAnStatus('');
    setAnYear('');
    setAnEarTag('');
    setAnKNumber('');
    setAnRegNumber('');
    setAnPage(1);
  };

  const tabs: Array<{ id: StaffToolsTab; label: string; icon: typeof BellRing }> = [
    { id: 'alerts', label: 'Alert Centre', icon: BellRing },
    { id: 'farms', label: 'Farm View', icon: Building2 },
    { id: 'animals', label: 'Animal Search', icon: Search },
    { id: 'breeds', label: 'Breed Totals', icon: Layers },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  ];

  const isAllowed =
    currentUser.role === 'staff' ||
    currentUser.role === 'ceo' ||
    currentUser.role === 'it_admin';

  if (!isAllowed) {
    return (
      <Card className="space-y-3 border-[var(--maroon)] bg-[var(--status-error-bg)]">
        <h1 className="klba-page-title text-[var(--status-error-fg)]">Access restricted</h1>
        <p className="text-[14px] text-[var(--status-error-fg)]">
          Staff Tools are available to KLBA Staff, CEO, and IT Admin accounts only.
        </p>
        <Button variant="secondary" onClick={onNavigateHome}>
          Back to dashboard
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Staff Tools' },
          ]}
        />
        <h1 className="klba-page-title">Staff Tools</h1>
        <p className="text-[15px] text-[var(--text-muted)]">
          Monitor submissions, search farms and animals server-side, inspect breed totals, and track registry growth.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--line)] overflow-x-auto" role="tablist" aria-label="Staff tools sections">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] font-semibold border-b-2 -mb-[1px] transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#3E7D1F] dark:border-[#B0E888] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#3E7D1F] dark:text-[#B0E888]' : ''}`} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. ALERT CENTRE */}
      {tab === 'alerts' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="klba-section-heading">Submission Alert Centre</h2>
            {alertsData && (
              <div className="flex flex-wrap gap-2 text-[12px] font-bold">
                {(['all', 'farm', 'farmer', 'business', 'animal'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setAlertType(k);
                      setAlertPage(1);
                    }}
                    className={`rounded-md border px-2.5 py-1 capitalize transition-colors ${
                      alertType === k
                        ? 'bg-[#7B1113] text-white border-[#7B1113] dark:bg-[#9E2427] dark:border-[#9E2427]'
                        : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:border-[var(--line-strong)]'
                    }`}
                  >
                    {k} ({alertsData.countsByType[k] ?? 0})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2 lg:col-span-2">
              <TextField
                id="alert-search"
                label="Search submissions"
                placeholder="Name, ear tag, K number, owner..."
                value={alertSearch}
                onChange={(e) => {
                  setAlertSearch(e.target.value);
                  setAlertPage(1);
                }}
              />
            </div>
            <SelectField
              id="alert-type"
              label="Type"
              value={alertType}
              onChange={(e) => {
                setAlertType(e.target.value as typeof alertType);
                setAlertPage(1);
              }}
            >
              <option value="all">All types</option>
              <option value="farm">Farms</option>
              <option value="farmer">Farmers</option>
              <option value="business">Businesses</option>
              <option value="animal">Animals</option>
            </SelectField>
            <SelectField
              id="alert-region"
              label="Region / County"
              value={alertRegion}
              onChange={(e) => {
                setAlertRegion(e.target.value);
                setAlertPage(1);
              }}
            >
              <option value="">All regions</option>
              {(alertsData?.regions ?? []).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="alert-age"
              label="Waiting time"
              value={alertAge}
              onChange={(e) => {
                setAlertAge(e.target.value as typeof alertAge);
                setAlertPage(1);
              }}
            >
              <option value="all">Any age</option>
              <option value="today">Within 24 hours</option>
              <option value="gt24h">Older than 24 hours</option>
              <option value="gt3d">Older than 3 days</option>
              <option value="gt7d">Older than 7 days</option>
            </SelectField>
          </div>

          {alertsLoading ? (
            <SkeletonTable rows={6} />
          ) : !alertsData || alertsData.items.length === 0 ? (
            <EmptyState
              message="No submissions match your current filters."
              actionLabel="Clear filters"
              onAction={() => {
                setAlertType('all');
                setAlertRegion('');
                setAlertAge('all');
                setAlertSearch('');
                setAlertPage(1);
              }}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr className="text-[12px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5 font-semibold">Type</th>
                      <th className="px-3.5 py-2.5 font-semibold">Submission</th>
                      <th className="px-3.5 py-2.5 font-semibold">Region</th>
                      <th className="px-3.5 py-2.5 font-semibold">Status</th>
                      <th className="px-3.5 py-2.5 font-semibold">Waited</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {alertsData.items.map((item) => {
                      const chip = mapGenericStatus(item.status);
                      const rowTone: Record<
                        StatusKind,
                        { unread: string; readBar: string; typeText: string }
                      > = {
                        verified: {
                          unread:
                            'bg-[#F1F8EB] hover:bg-[#E5F2D9] shadow-[inset_3px_0_0_#3E7D1F] dark:bg-[rgba(62,125,31,0.12)] dark:hover:bg-[rgba(62,125,31,0.19)] dark:shadow-[inset_3px_0_0_#6BC441]',
                          readBar: 'shadow-[inset_2px_0_0_rgba(62,125,31,0.45)] dark:shadow-[inset_2px_0_0_rgba(107,196,65,0.45)]',
                          typeText: 'text-[#265E10] dark:text-[#9BE374]',
                        },
                        pending: {
                          unread:
                            'bg-[#FFF8E6] hover:bg-[#FEF0CB] shadow-[inset_3px_0_0_#D99B26] dark:bg-[rgba(217,155,38,0.12)] dark:hover:bg-[rgba(217,155,38,0.19)] dark:shadow-[inset_3px_0_0_#F2B84B]',
                          readBar: 'shadow-[inset_2px_0_0_rgba(217,155,38,0.45)] dark:shadow-[inset_2px_0_0_rgba(242,184,75,0.45)]',
                          typeText: 'text-[#945600] dark:text-[#FFD27D]',
                        },
                        locked: {
                          unread:
                            'bg-[#F3F5F3] hover:bg-[#E8ECE8] shadow-[inset_3px_0_0_#7A8680] dark:bg-[rgba(130,145,138,0.09)] dark:hover:bg-[rgba(130,145,138,0.15)] dark:shadow-[inset_3px_0_0_#8C9991]',
                          readBar: 'shadow-[inset_2px_0_0_rgba(122,134,128,0.35)] dark:shadow-[inset_2px_0_0_rgba(140,153,145,0.35)]',
                          typeText: 'text-[#4B534A] dark:text-[#C5CFC3]',
                        },
                        error: {
                          unread:
                            'bg-[#FBEFEE] hover:bg-[#F5DFDE] shadow-[inset_3px_0_0_#B32629] dark:bg-[rgba(179,38,41,0.14)] dark:hover:bg-[rgba(179,38,41,0.22)] dark:shadow-[inset_3px_0_0_#E36568]',
                          readBar: 'shadow-[inset_2px_0_0_rgba(179,38,41,0.45)] dark:shadow-[inset_2px_0_0_rgba(227,101,104,0.45)]',
                          typeText: 'text-[#7B1113] dark:text-[#F7A3A5]',
                        },
                      };
                      const tone = rowTone[chip.kind];
                      return (
                        <tr
                          key={item.id}
                          className={
                            item.read
                              ? `bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] transition-colors ${tone.readBar}`
                              : `transition-colors ${tone.unread}`
                          }
                        >
                          <td className={`px-3.5 py-3 font-semibold text-[11.5px] tracking-wide uppercase whitespace-nowrap ${tone.typeText}`}>
                            {item.type}
                          </td>
                          <td className="px-3.5 py-3 min-w-[220px]">
                            <p className={item.read ? 'font-medium text-[var(--text-muted)]' : 'font-semibold text-[var(--text-primary)]'}>
                              {item.title}
                            </p>
                            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5 break-words">{item.subtitle}</p>
                          </td>
                          <td className={`px-3.5 py-3 whitespace-nowrap ${item.read ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                            {item.region}
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <StatusChip status={chip.kind} label={chip.label} />
                          </td>
                          <td className={`px-3.5 py-3 whitespace-nowrap tabular-nums font-semibold ${item.read ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                            {item.waitLabel}
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-2">
                              {!item.read && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={markingId === item.id}
                                  onClick={() => handleMarkRead(item)}
                                >
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  {markingId === item.id ? 'Saving...' : 'Mark read'}
                                </Button>
                              )}
                              <Button size="sm" variant="primary" onClick={() => handleOpenAlert(item)}>
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                Open
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={alertsData.page}
                totalPages={alertsData.totalPages}
                total={alertsData.total}
                pageSize={alertsData.pageSize}
                onPage={setAlertPage}
              />
            </>
          )}
        </Card>
      )}

      {/* 2. FARM VIEW */}
      {tab === 'farms' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading">Farm View &amp; Export</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TextField
              id="sf-query"
              label="Search herd number, name, owner, or county"
              placeholder="e.g. H-2026-001, Mwangi, Nakuru..."
              value={farmQuery}
              onChange={(e) => {
                setFarmQuery(e.target.value);
                setFarmPage(1);
              }}
            />
            <SelectField
              id="sf-county"
              label="County"
              value={farmCounty}
              onChange={(e) => {
                setFarmCounty(e.target.value);
                setFarmPage(1);
              }}
            >
              <option value="">All counties</option>
              {countiesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="sf-status"
              label="Status"
              value={farmStatus}
              onChange={(e) => {
                setFarmStatus(e.target.value);
                setFarmPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="verified">Verified</option>
              <option value="paid">Paid (awaiting verification)</option>
              <option value="needs_information">Needs information</option>
              <option value="draft">Draft</option>
              <option value="blocked">Blocked</option>
            </SelectField>
          </div>

          {farmsLoading ? (
            <SkeletonTable rows={6} />
          ) : !farmsData || farmsData.items.length === 0 ? (
            <EmptyState
              message="No farms matched your search."
              actionLabel="Reset search"
              onAction={() => {
                setFarmQuery('');
                setFarmCounty('');
                setFarmStatus('');
                setFarmPage(1);
              }}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Herd No.</th>
                      <th className="px-3 py-2.5 font-bold">Farm Name</th>
                      <th className="px-3 py-2.5 font-bold">Owner &amp; Contacts</th>
                      <th className="px-3 py-2.5 font-bold">County</th>
                      <th className="px-3 py-2.5 font-bold">Animals</th>
                      <th className="px-3 py-2.5 font-bold">Status</th>
                      <th className="px-3 py-2.5 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {farmsData.items.map((f) => {
                      const chip = mapGenericStatus(f.status || (f.verified ? 'verified' : 'draft'));
                      const exportKey = `${f.id}:csv`;
                      const pdfKey = `${f.id}:pdf`;
                      return (
                        <tr key={f.id} className="hover:bg-[var(--bg-zebra)]">
                          <td className="px-3 py-2.5 font-mono font-bold whitespace-nowrap">
                            {f.herdNumber || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-bold">{f.name}</td>
                          <td className="px-3 py-2.5">
                            <p className="font-bold">{f.ownerName}</p>
                            <p className="text-[12px] text-[var(--text-muted)]">
                              {f.ownerPhone} · {f.ownerEmail}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{f.county}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                            <strong>{f.animalCount}</strong> ({f.verifiedAnimalCount} verified)
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusChip status={chip.kind} label={chip.label} />
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button variant="primary" onClick={() => onOpenFarm(f.id)}>
                                Open farm
                              </Button>
                              <Button
                                variant="secondary"
                                disabled={farmBusyKey === exportKey}
                                onClick={async () => {
                                  setFarmBusyKey(exportKey);
                                  try {
                                    await foundationApi.downloadFarmAnimalsCsv(
                                      f.id,
                                      `Farm-Animals-${(f.herdNumber || f.name).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`
                                    );
                                    onShowToast('success', 'Exported farm animals to Excel CSV.');
                                  } catch (err) {
                                    onShowToast('error', err instanceof Error ? err.message : 'Export failed.');
                                  } finally {
                                    setFarmBusyKey(null);
                                  }
                                }}
                              >
                                <Download className="w-4 h-4" aria-hidden="true" />
                                Excel
                              </Button>
                              <Button
                                variant="secondary"
                                disabled={farmBusyKey === pdfKey}
                                onClick={async () => {
                                  setFarmBusyKey(pdfKey);
                                  try {
                                    await foundationApi.downloadFarmDetailsSheetPdf(
                                      f.id,
                                      `Farm-Details-${(f.herdNumber || f.name).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
                                      true
                                    );
                                  } catch (err) {
                                    onShowToast('error', err instanceof Error ? err.message : 'Print failed.');
                                  } finally {
                                    setFarmBusyKey(null);
                                  }
                                }}
                              >
                                <Printer className="w-4 h-4" aria-hidden="true" />
                                Print
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={farmsData.page}
                totalPages={farmsData.totalPages}
                total={farmsData.total}
                pageSize={farmsData.pageSize}
                onPage={setFarmPage}
              />
            </>
          )}
        </Card>
      )}

      {/* 3. ANIMAL SEARCH */}
      {tab === 'animals' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading">Server-Side Animal Search</h2>
            <Button variant="secondary" onClick={clearAnimalFilters}>
              Clear all filters
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <TextField
              id="sa-q"
              label="Search box"
              placeholder="Name, owner, farm, ear tag, K number..."
              value={anQuery}
              onChange={(e) => {
                setAnQuery(e.target.value);
                setAnPage(1);
              }}
            />
            <TextField
              id="sa-k"
              label="K Number"
              placeholder="e.g. K26003777"
              value={anKNumber}
              onChange={(e) => {
                setAnKNumber(e.target.value);
                setAnPage(1);
              }}
            />
            <TextField
              id="sa-reg"
              label="Herd Book Number"
              placeholder="e.g. 3484.LXXXV"
              value={anRegNumber}
              onChange={(e) => {
                setAnRegNumber(e.target.value);
                setAnPage(1);
              }}
            />
            <TextField
              id="sa-tag"
              label="Ear Tag"
              placeholder="e.g. KE-101"
              value={anEarTag}
              onChange={(e) => {
                setAnEarTag(e.target.value);
                setAnPage(1);
              }}
            />
            <SelectField
              id="sa-breed"
              label="Breed"
              value={anBreedId}
              onChange={(e) => {
                setAnBreedId(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All breeds</option>
              {breeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="sa-class"
              label="Class / Grade"
              value={anClass}
              onChange={(e) => {
                setAnClass(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All classes</option>
              <option value="Pedigree">Pedigree</option>
              <option value="Purebred">Purebred</option>
              <option value="Foundation">Foundation</option>
              <option value="Pool">Pool</option>
            </SelectField>
            <SelectField
              id="sa-sex"
              label="Sex"
              value={anSex}
              onChange={(e) => {
                setAnSex(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">Any sex</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </SelectField>
            <SelectField
              id="sa-species"
              label="Species"
              value={anSpecies}
              onChange={(e) => {
                setAnSpecies(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All species</option>
              <option value="cattle">Cattle</option>
              <option value="goat">Goat</option>
              <option value="sheep">Sheep</option>
              <option value="pig">Pig</option>
              <option value="poultry">Poultry</option>
              <option value="rabbit">Rabbit</option>
              <option value="camel">Camel</option>
              <option value="donkey">Donkey</option>
              <option value="horse">Horse</option>
            </SelectField>
            <SelectField
              id="sa-farm"
              label="Farm"
              value={anFarmId}
              onChange={(e) => {
                setAnFarmId(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All farms</option>
              {allFarms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.herdNumber || 'Pending'})
                </option>
              ))}
            </SelectField>
            <SelectField
              id="sa-county"
              label="County"
              value={anCounty}
              onChange={(e) => {
                setAnCounty(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All counties</option>
              {(anData?.counties ?? countiesList).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="sa-status"
              label="Status"
              value={anStatus}
              onChange={(e) => {
                setAnStatus(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="verified">Verified</option>
              <option value="pending_verification">Pending verification</option>
              <option value="draft">Draft</option>
              <option value="rejected">Rejected</option>
            </SelectField>
            <SelectField
              id="sa-year"
              label="Year of registration"
              value={anYear}
              onChange={(e) => {
                setAnYear(e.target.value);
                setAnPage(1);
              }}
            >
              <option value="">All years</option>
              {(anData?.years ?? []).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </SelectField>
          </div>

          {anLoading ? (
            <SkeletonTable rows={8} />
          ) : !anData || anData.items.length === 0 ? (
            <EmptyState
              message="No animals match your search criteria."
              actionLabel="Clear all filters"
              onAction={clearAnimalFilters}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">K Number</th>
                      <th className="px-3 py-2.5 font-bold">Herd Book No.</th>
                      <th className="px-3 py-2.5 font-bold">Name</th>
                      <th className="px-3 py-2.5 font-bold">Ear Tag</th>
                      <th className="px-3 py-2.5 font-bold">Breed</th>
                      <th className="px-3 py-2.5 font-bold">Sex</th>
                      <th className="px-3 py-2.5 font-bold">Class</th>
                      <th className="px-3 py-2.5 font-bold">Farm / County</th>
                      <th className="px-3 py-2.5 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {anData.items.map((a) => {
                      const chip = mapGenericStatus(a.status);
                      return (
                        <tr
                          key={a.id}
                          onClick={() => onOpenAnimal(a.id)}
                          className="cursor-pointer hover:bg-[var(--bg-zebra)]"
                        >
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {a.kNumber ? <KNumberTag value={a.kNumber} /> : <span className="text-[var(--text-muted)]">—</span>}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[13px] whitespace-nowrap">
                            {a.regNumber || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-[var(--text-link)]">{a.name}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{a.earTag}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{a.breedName}</td>
                          <td className="px-3 py-2.5 capitalize whitespace-nowrap">{a.sex}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap font-bold">{a.animalClass}</td>
                          <td className="px-3 py-2.5">
                            <p className="font-bold">{a.farmName}</p>
                            <p className="text-[12px] text-[var(--text-muted)]">{a.county}</p>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusChip status={chip.kind} label={chip.label} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={anData.page}
                totalPages={anData.totalPages}
                total={anData.total}
                pageSize={anData.pageSize}
                onPage={setAnPage}
              />
            </>
          )}
        </Card>
      )}

      {/* 4. BREED TOTALS */}
      {tab === 'breeds' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="klba-section-heading">Registered Animals by Breed</h2>
                {breedData && (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Total: <strong>{breedData.totalAnimals}</strong> animals ({breedData.totalVerified} verified)
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {(['all', 'dairy', 'beef'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setBreedPurpose(p)}
                    className={`rounded-lg border px-3 min-h-[38px] text-[13px] font-bold capitalize ${
                      breedPurpose === p
                        ? 'bg-[#7B1113] text-white border-[#7B1113]'
                        : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {breedLoading ? (
              <SkeletonTable rows={6} />
            ) : !breedData || breedData.rows.length === 0 ? (
              <EmptyState
                message="No breeds found for this filter."
                actionLabel="Show all breeds"
                onAction={() => setBreedPurpose('all')}
              />
            ) : (
              <>
                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={breedData.rows}
                      margin={{ top: 10, right: 20, left: 0, bottom: 32 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                      <XAxis dataKey="name" angle={-20} textAnchor="end" interval={0} height={60} fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="verified" name="Verified" fill="#3E7D1F" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="pending" name="Pending" fill="#B26A00" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="total" name="Total" fill="#7B1113" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3 py-2.5 font-bold">Code</th>
                        <th className="px-3 py-2.5 font-bold">Breed</th>
                        <th className="px-3 py-2.5 font-bold">Species</th>
                        <th className="px-3 py-2.5 font-bold">Purpose</th>
                        <th className="px-3 py-2.5 font-bold text-right">Verified</th>
                        <th className="px-3 py-2.5 font-bold text-right">Pending</th>
                        <th className="px-3 py-2.5 font-bold text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {breedData.rows.map((r) => (
                        <tr key={r.breedId} className="hover:bg-[var(--bg-zebra)]">
                          <td className="px-3 py-2.5 font-mono font-bold">{r.code}</td>
                          <td className="px-3 py-2.5 font-bold">{r.name}</td>
                          <td className="px-3 py-2.5 capitalize">{r.species}</td>
                          <td className="px-3 py-2.5 capitalize">{r.purpose}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-[var(--status-verified-fg)] font-bold">
                            {r.verified}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{r.pending}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-bold">{r.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* 5. ANALYTICS */}
      {tab === 'analytics' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="klba-section-heading flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[var(--text-heading)]" aria-hidden="true" />
                  Registry Analytics &amp; Year-over-Year Comparison
                </h2>
                {analyticsData && (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Comparing <strong>{analyticsData.dateFrom}</strong> to <strong>{analyticsData.dateTo}</strong> against same period last year ({analyticsData.prevDateFrom} to {analyticsData.prevDateTo}).
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <SelectField
                  id="an-gran"
                  label="Group by"
                  value={granularity}
                  onChange={(e) => setGranularity(e.target.value as typeof granularity)}
                >
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </SelectField>
                <TextField
                  id="an-from"
                  label="Date from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
                <TextField
                  id="an-to"
                  label="Date to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
            </div>

            {analyticsLoading || !analyticsData ? (
              <SkeletonTable rows={4} />
            ) : (
              <>
                {/* Summary KPI cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-zebra)] p-4">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Total Farms
                    </p>
                    <p className="text-[28px] font-bold tabular-nums mt-1">
                      {analyticsData.cards.totalFarms}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] mt-1">
                      Period: <strong>{analyticsData.comparison.currentPeriodFarms}</strong> vs{' '}
                      {analyticsData.comparison.prevYearFarms} last year
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-zebra)] p-4">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Total Animals
                    </p>
                    <p className="text-[28px] font-bold tabular-nums mt-1">
                      {analyticsData.cards.totalAnimals}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] mt-1">
                      Period: <strong>{analyticsData.comparison.currentPeriodAnimals}</strong> vs{' '}
                      {analyticsData.comparison.prevYearAnimals} last year
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--status-pending-bg)] p-4">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--status-pending-fg)]">
                      Awaiting Verification
                    </p>
                    <p className="text-[28px] font-bold tabular-nums mt-1 text-[var(--status-pending-fg)]">
                      {analyticsData.cards.awaitingVerification}
                    </p>
                    <p className="text-[12px] text-[var(--status-pending-fg)] mt-1">
                      Animals in queue
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--status-verified-bg)] p-4">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--status-verified-fg)]">
                      Avg Days to Verify
                    </p>
                    <p className="text-[28px] font-bold tabular-nums mt-1 text-[var(--status-verified-fg)]">
                      {analyticsData.cards.avgDaysToVerify}
                    </p>
                    <p className="text-[12px] text-[var(--status-verified-fg)] mt-1">
                      Days from submission to K number
                    </p>
                  </div>
                </div>

                {analyticsData.series.length === 0 ? (
                  <EmptyState
                    message="No farm or animal registrations fall inside the selected date range."
                    actionLabel="Reset to last 12 months"
                    onAction={() => {
                      setDateFrom(yearAgoIso);
                      setDateTo(todayIso);
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[var(--line)] p-4 space-y-2">
                      <h3 className="text-[15px] font-bold">New Farms vs Same Period Last Year</h3>
                      <div className="h-[280px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analyticsData.series}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                            <XAxis dataKey="period" fontSize={11} />
                            <YAxis allowDecimals={false} fontSize={11} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="newFarms" name="This period" fill="#3E7D1F" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="prevYearFarms" name="Last year" fill="#B8C4B0" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--line)] p-4 space-y-2">
                      <h3 className="text-[15px] font-bold">New Animals vs Same Period Last Year</h3>
                      <div className="h-[280px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analyticsData.series}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                            <XAxis dataKey="period" fontSize={11} />
                            <YAxis allowDecimals={false} fontSize={11} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="newAnimals" name="This period" fill="#7B1113" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="prevYearAnimals" name="Last year" fill="#D9B4B4" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
