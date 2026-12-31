import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileCheck2,
  Hash,
  LayoutDashboard,
  MapPin,
  Milk,
  PawPrint,
  Receipt,
  ScrollText,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { Breadcrumbs, Button, Card, StatusChip } from './Primitives';
import { appAssetUrl } from '../../lib/assets';
import {
  foundationApi,
  formatRoleLabel,
  type ClientNotification,
  type SessionMeta,
} from '../../lib/foundationApi';
import type { Animal, Farm, User } from '../../domain/types';

interface OfficeDashboardProps {
  currentUser: User;
  roleSubtitle: string;
  sessionMeta: SessionMeta | null;
  notifications: ClientNotification[];
  unreadCount: number;
  onNavigate: (page: string) => void;
  onOpenSearch: () => void;
}

interface QuickActionDef {
  id: string;
  title: string;
  desc: string;
  icon: typeof Building2;
  visible: boolean;
}

export function OfficeDashboard({
  currentUser,
  roleSubtitle,
  sessionMeta,
  notifications,
  unreadCount,
  onNavigate,
  onOpenSearch,
}: OfficeDashboardProps) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      foundationApi.listFarms().catch(() => ({ farms: [] as Farm[] })),
      foundationApi.listAnimals().catch(() => ({ animals: [] as Animal[] })),
    ])
      .then(([fRes, aRes]) => {
        if (!active) return;
        setFarms(fRes.farms || []);
        setAnimals(aRes.animals || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const verifiedFarms = farms.filter((f) => f.status === 'verified' || f.verified).length;
  const pendingFarms = farms.filter(
    (f) => f.status === 'paid' || f.status === 'needs_information'
  ).length;
  const verifiedAnimals = animals.filter((a) => a.status === 'verified').length;
  const pendingAnimals = animals.filter((a) => a.status === 'pending_verification').length;

  const actions: QuickActionDef[] = [
    {
      id: 'farms',
      title: 'Farms Registry',
      desc: 'Browse herds, coordinates & status',
      icon: Building2,
      visible: true,
    },
    {
      id: 'animals',
      title: 'Animals & Pedigrees',
      desc: 'Search K numbers, tags & classes',
      icon: PawPrint,
      visible: true,
    },
    {
      id: 'farm-verifications',
      title: 'Farm Verifications',
      desc: 'Review submitted farm records',
      icon: ClipboardCheck,
      visible: currentUser.role === 'staff' || currentUser.role === 'ceo',
    },
    {
      id: 'animal-verifications',
      title: 'Animal Verification',
      desc: 'Approve lineage & issue K numbers',
      icon: ShieldCheck,
      visible: currentUser.role === 'staff' || currentUser.role === 'ceo',
    },
    {
      id: 'inspector-visits',
      title: 'My Field Visits',
      desc: 'Scheduled farm inspections & photos',
      icon: MapPin,
      visible: currentUser.role === 'staff' || currentUser.role === 'ceo',
    },
    {
      id: 'birth-notifications',
      title: 'Birth Notifications',
      desc: 'Add & verify Boran calf births',
      icon: FileCheck2,
      visible:
        currentUser.role === 'staff' ||
        currentUser.role === 'ceo' ||
        currentUser.role === 'it_admin',
    },
    {
      id: 'milk',
      title: 'Milk Recording',
      desc: 'Test days, yields & lab results',
      icon: Milk,
      visible: currentUser.role === 'staff' || currentUser.role === 'ceo',
    },
    {
      id: 'staff-tools',
      title: 'Staff Tools',
      desc: 'Alert centre, search & analytics',
      icon: Wrench,
      visible:
        currentUser.role === 'staff' ||
        currentUser.role === 'ceo' ||
        currentUser.role === 'it_admin',
    },
    {
      id: 'admin-executive',
      title: 'Executive Suite',
      desc: 'KPIs, reviews, settings & reports',
      icon: LayoutDashboard,
      visible: currentUser.role === 'ceo' || currentUser.role === 'it_admin',
    },
    {
      id: 'accounts',
      title: 'Accounts & Billing',
      desc: 'Invoices, receipts & fee schedule',
      icon: Receipt,
      visible: currentUser.role !== 'staff',
    },
    {
      id: 'numbering-settings',
      title: 'Numbers & Formats',
      desc: 'Herd & K-number rules and sequences',
      icon: Hash,
      visible:
        currentUser.role === 'staff' ||
        currentUser.role === 'it_admin' ||
        currentUser.role === 'ceo',
    },
    {
      id: 'breeds-rules',
      title: 'Breeds & Class Rules',
      desc: 'Grading-up criteria & catalogs',
      icon: BookOpen,
      visible: currentUser.role === 'it_admin' || currentUser.role === 'ceo',
    },
    {
      id: 'users',
      title: 'User Management',
      desc: 'Roles, regions & security access',
      icon: Users,
      visible: currentUser.role === 'it_admin' || currentUser.role === 'ceo',
    },
    {
      id: 'audit-log',
      title: 'Audit Log',
      desc: 'Immutable record of system changes',
      icon: ScrollText,
      visible: currentUser.role === 'it_admin' || currentUser.role === 'ceo',
    },
  ].filter((a) => a.visible);

  const kpis = [
    {
      label: 'Registered farms',
      value: farms.length,
      detail: `${verifiedFarms} verified · ${pendingFarms} awaiting review`,
      icon: Building2,
      tint: 'bg-[#E5F5D7] text-[#265E10] dark:bg-[#1F3B13] dark:text-[#B0E888]',
      onClick: () => onNavigate('farms'),
    },
    {
      label: 'Recorded animals',
      value: animals.length,
      detail: `${verifiedAnimals} verified in stud book`,
      icon: PawPrint,
      tint: 'bg-[#E8EEF9] text-[#2E4B8A] dark:bg-[#1B2B4A] dark:text-[#9BB8F0]',
      onClick: () => onNavigate('animals'),
    },
    {
      label: 'Pending animal reviews',
      value: pendingAnimals,
      detail: pendingAnimals === 1 ? 'Application in queue' : 'Applications in queue',
      icon: ShieldCheck,
      tint: 'bg-[#FEF3DB] text-[#945600] dark:bg-[#46320E] dark:text-[#FFD27D]',
      onClick: () =>
        onNavigate(
          currentUser.role === 'staff' || currentUser.role === 'ceo'
            ? 'animal-verifications'
            : 'animals'
        ),
    },
    {
      label: 'Unread alerts',
      value: unreadCount,
      detail: 'Notifications requiring attention',
      icon: Bell,
      tint: 'bg-[#FBEAEA] text-[#7B1113] dark:bg-[#4A191A] dark:text-[#F7B4B5]',
      onClick: () =>
        onNavigate(
          currentUser.role === 'staff' ||
            currentUser.role === 'ceo' ||
            currentUser.role === 'it_admin'
            ? 'staff-tools'
            : 'accounts'
        ),
    },
  ];

  const firstName = currentUser.name.split(' ')[0];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Dashboard' }]} />

      {/* Editorial Welcome Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[#193014] text-white shadow-[var(--shadow-sm)] min-h-[168px] flex items-end">
        {!heroFailed && (
          <img
            src={appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg')}
            alt="Kenyan highland dairy livestock pasture"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#122410]/95 via-[#182F14]/82 to-[#4C1011]/45"
        />
        <div className="relative z-10 w-full p-6 sm:p-7 flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[12.5px] font-medium text-[#B0E888] tracking-wide">
              {roleSubtitle} · {currentUser.region}
            </p>
            <h1 className="text-[clamp(1.5rem,2.6vw,2rem)] font-bold tracking-[-0.025em] leading-tight text-white">
              Welcome back, {firstName}
            </h1>
            <p className="text-[14px] text-white/80 leading-relaxed max-w-xl">
              Manage stud book registrations, farm inspections, milk recording, and official pedigree certification across Kenya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 rounded-lg bg-white/14 hover:bg-white/22 backdrop-blur-md border border-white/25 px-4 min-h-[42px] text-[13.5px] font-semibold text-white transition-colors whitespace-nowrap"
            >
              <span>Quick search</span>
              <span className="font-mono text-[11px] bg-white/15 px-1.5 py-0.5 rounded">⌘K</span>
            </button>
            <Button
              variant="primary"
              onClick={() =>
                onNavigate(
                  currentUser.role === 'accountant'
                    ? 'accounts'
                    : currentUser.role === 'ceo'
                    ? 'admin-executive'
                    : 'animal-verifications'
                )
              }
              className="bg-[#B0E888] hover:bg-[#9FD976] text-[#141914] font-bold"
            >
              <span>
                {currentUser.role === 'accountant'
                  ? 'Open Accounts'
                  : currentUser.role === 'ceo'
                  ? 'Executive Suite'
                  : 'Open Review Queue'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="text-left rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)] transition-all duration-150 group flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                  {kpi.label}
                </span>
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${kpi.tint}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div>
                {loading ? (
                  <div className="klba-skeleton h-8 w-16 rounded-md mb-1" />
                ) : (
                  <p className="text-[28px] font-bold tracking-[-0.03em] leading-none tabular-nums text-[var(--text-primary)]">
                    {kpi.value.toLocaleString('en-KE')}
                  </p>
                )}
                <p className="text-[12.5px] text-[var(--text-muted)] mt-1.5">{kpi.detail}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Quick Actions Grid + Activity & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="klba-section-heading">Workspaces &amp; Quick Actions</h2>
            <span className="text-[12.5px] text-[var(--text-muted)]">
              {actions.length} modules
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onNavigate(action.id)}
                  className="flex items-center gap-3.5 rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-3.5 text-left transition-all duration-150 hover:border-[var(--green-700)]/50 hover:bg-[var(--bg-hover)] group"
                >
                  <span className="w-10 h-10 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center shrink-0 text-[var(--green-700)] dark:text-[#B0E888] group-hover:scale-105 transition-transform">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                      {action.title}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-muted)] truncate mt-0.5">
                      {action.desc}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 text-[var(--text-muted)] shrink-0 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </Card>

        <div className="lg:col-span-4 space-y-5">
          {/* Recent Activity */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="klba-section-heading">Recent Alerts</h2>
              <span className="text-[12.5px] font-semibold text-[var(--text-muted)] tabular-nums">
                {unreadCount} unread
              </span>
            </div>
            {notifications.length === 0 ? (
              <p className="text-[13.5px] text-[var(--text-muted)] py-4">
                You are all caught up. New verification and registry updates will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className={`text-[13.5px] leading-snug ${!n.read ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
                      {n.title}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-muted)] mt-1 tabular-nums">
                      {new Date(n.createdAt).toLocaleString('en-KE', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Session & Security Summary */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="klba-section-heading">Session &amp; Security</h2>
              <StatusChip
                status={currentUser.twoFactorEnabled ? 'verified' : 'pending'}
                label={currentUser.twoFactorEnabled ? '2FA active' : 'Standard'}
              />
            </div>
            <dl className="space-y-2 text-[13.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Role</dt>
                <dd className="font-semibold text-[var(--text-primary)]">
                  {formatRoleLabel(currentUser.role)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Device</dt>
                <dd className="font-medium text-[var(--text-primary)] truncate max-w-[185px]">
                  {sessionMeta?.trustedDevice ? 'Trusted mobile' : sessionMeta?.device ?? 'Office browser'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Location</dt>
                <dd
                  className="font-medium text-[var(--text-primary)] text-right truncate max-w-[195px]"
                  title={
                    sessionMeta?.location
                      ? [
                          sessionMeta.location.city,
                          sessionMeta.location.region,
                          sessionMeta.location.country,
                          sessionMeta.location.isp,
                          sessionMeta.ipAddress,
                        ]
                          .filter(Boolean)
                          .join(' • ')
                      : sessionMeta?.ipAddress || undefined
                  }
                >
                  {sessionMeta?.location?.label ??
                    (sessionMeta?.ipAddress ? `IP ${sessionMeta.ipAddress}` : 'Unavailable')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">IP Address</dt>
                <dd className="font-mono text-[12.5px] font-medium text-[var(--text-primary)] truncate max-w-[185px]">
                  {sessionMeta?.ipAddress ?? '—'}
                </dd>
              </div>
            </dl>
            <Button
              variant="secondary"
              onClick={() => onNavigate('profile')}
              className="w-full text-[13.5px]"
            >
              Manage profile &amp; security
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
