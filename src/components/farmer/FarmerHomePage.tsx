import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Beef,
  BookOpen,
  ChevronRight,
  Clock,
  Milk,
  PawPrint,
  Plus,
  Receipt,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SkeletonCard,
  StatusChip,
  type StatusKind,
} from '../ds/Primitives';
import { foundationApi } from '../../lib/foundationApi';
import { appAssetUrl } from '../../lib/assets';
import { readCached, writeCached } from '../../lib/offlineCache';
import type { AnimalStatus, User } from '../../domain/types';

type FarmerHomeData = Awaited<ReturnType<typeof foundationApi.getFarmerHome>>;

function mapStatus(status: AnimalStatus): { kind: StatusKind; label: string } {
  switch (status) {
    case 'verified':
      return { kind: 'verified', label: 'Verified' };
    case 'pending_verification':
      return { kind: 'pending', label: 'Waiting verification' };
    case 'rejected':
      return { kind: 'error', label: 'Rejected' };
    default:
      return { kind: 'locked', label: 'Draft' };
  }
}

export function FarmerHomePage({
  currentUser,
  onOpenHerd,
  onOpenAnimal,
  onRegisterAnimal,
  onRegisterFarm,
  onOpenPayments,
  onOpenLearn,
  onOpenMilk,
  onDairyVisibilityChange,
}: {
  currentUser: User;
  onOpenHerd: () => void;
  onOpenAnimal: (animalId: string) => void;
  onRegisterAnimal: (farmId?: string) => void;
  onRegisterFarm: () => void;
  onOpenPayments: () => void;
  onOpenLearn: () => void;
  onOpenMilk: () => void;
  onDairyVisibilityChange: (hasDairy: boolean) => void;
}) {
  const cacheKey = `farmer-home:${currentUser.id}`;
  const [data, setData] = useState<FarmerHomeData | null>(
    () => readCached<FarmerHomeData>(cacheKey)?.data ?? null
  );
  const [loading, setLoading] = useState(() => !readCached<FarmerHomeData>(cacheKey));
  const [error, setError] = useState<string | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    let active = true;
    foundationApi
      .getFarmerHome()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
        writeCached(cacheKey, res);
        onDairyVisibilityChange(res.hasDairyAnimals);
      })
      .catch((err) => {
        if (!active) return;
        if (!readCached(cacheKey)) {
          setError(err instanceof Error ? err.message : 'Could not load farm home.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cacheKey, onDairyVisibilityChange]);

  if (loading && !data) return <SkeletonCard />;

  const primaryFarm = data?.primaryFarm ?? null;
  const hasVerifiedFarm = Boolean(data?.farms.some((f) => f.verified));
  const cards = data?.cards ?? {
    totalAnimals: 0,
    dairyAnimals: 0,
    beefAnimals: 0,
    waitingVerification: 0,
  };
  const unpaidCount = data?.unpaidInvoicesCount ?? 0;
  const heroImg =
    data?.hasDairyAnimals === false
      ? appAssetUrl('/src/assets/images/klba_boran_beef_1798083196301.jpg')
      : appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg');

  const kpis = [
    {
      label: 'Total animals',
      value: cards.totalAnimals,
      sub: 'Recorded on your farm',
      Icon: PawPrint,
      tint: 'bg-[#E5F5D7] text-[#265E10] dark:bg-[#1F3B13] dark:text-[#B0E888]',
      onClick: onOpenHerd,
    },
    {
      label: 'Dairy animals',
      value: cards.dairyAnimals,
      sub: 'Dairy & dual-purpose breeds',
      Icon: Milk,
      tint: 'bg-[#E8EEF9] text-[#2E4B8A] dark:bg-[#1B2B4A] dark:text-[#9BB8F0]',
      onClick: onOpenHerd,
    },
    {
      label: 'Beef animals',
      value: cards.beefAnimals,
      sub: 'Beef-purpose breeds',
      Icon: Beef,
      tint: 'bg-[#FBEAEA] text-[#7B1113] dark:bg-[#4A191A] dark:text-[#F7B4B5]',
      onClick: onOpenHerd,
    },
    {
      label: 'Waiting verification',
      value: cards.waitingVerification,
      sub: 'In review or visit queue',
      Icon: Clock,
      tint: 'bg-[#FEF3DB] text-[#945600] dark:bg-[#46320E] dark:text-[#FFD27D]',
      onClick: onOpenHerd,
    },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Farm Home' }]} />

      {/* Photorealistic Farm Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[#193014] text-white shadow-[var(--shadow-sm)] min-h-[178px] flex items-end">
        {!heroFailed && (
          <img
            src={heroImg}
            alt="Registered livestock pasture"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#122410]/95 via-[#182F14]/80 to-[#3E0F10]/45"
        />
        <div className="relative z-10 w-full p-6 sm:p-7 flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            {primaryFarm && (
              <p className="text-[12.5px] font-semibold text-[#B0E888]">
                {primaryFarm.verified ? 'Verified KLBA Farm' : 'Pending farm verification'} · {primaryFarm.county} County
              </p>
            )}
            <h1 className="text-[clamp(1.5rem,2.6vw,2rem)] font-bold tracking-[-0.025em] leading-tight text-white">
              {primaryFarm ? primaryFarm.name : `Welcome, ${currentUser.name}`}
            </h1>
            <p className="text-[14px] text-white/80 leading-relaxed">
              {primaryFarm ? (
                <>
                  Herd Number:{' '}
                  <strong className="font-mono text-white">
                    {primaryFarm.herdNumber || 'Assigned after verification'}
                  </strong>
                  {data && data.farms.length > 1 ? ` · ${data.farms.length} registered farms` : ''}
                </>
              ) : (
                'Register your farm to begin recording livestock in the Kenya Stud Book.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {hasVerifiedFarm ? (
              <Button
                variant="primary"
                onClick={() => onRegisterAnimal(primaryFarm?.id)}
                className="bg-[#B0E888] hover:bg-[#9FD976] text-[#141914] font-bold"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Register animal
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={onRegisterFarm}
                className="bg-[#B0E888] hover:bg-[#9FD976] text-[#141914] font-bold"
              >
                <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                {primaryFarm ? 'Register another farm' : 'Register your farm'}
              </Button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <Card className="border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)] text-[14px] font-semibold">
          {error}
        </Card>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map(({ label, value, sub, Icon, tint, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="text-left rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-xs)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)] transition-all duration-150 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="text-[12.5px] sm:text-[13px] font-semibold text-[var(--text-muted)] leading-snug">
                {label}
              </span>
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tint}`}>
                <Icon className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div>
              <p className="text-[26px] sm:text-[28px] font-bold tracking-[-0.03em] tabular-nums leading-none text-[var(--text-primary)]">
                {value}
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-1.5">{sub}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Quick Actions Grid */}
      <Card className="space-y-4">
        <h2 className="klba-section-heading">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={onOpenHerd}
            className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3.5 text-left hover:border-[var(--green-700)]/50 hover:bg-[var(--bg-hover)] transition-all group"
          >
            <span className="w-9 h-9 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center text-[var(--green-700)] dark:text-[#B0E888] shrink-0">
              <PawPrint className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold truncate">My Herd</p>
              <p className="text-[12px] text-[var(--text-muted)] truncate">View all animals</p>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] opacity-50 group-hover:opacity-100 transition-opacity" />
          </button>

          {data?.hasDairyAnimals && (
            <button
              type="button"
              onClick={onOpenMilk}
              className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3.5 text-left hover:border-[var(--green-700)]/50 hover:bg-[var(--bg-hover)] transition-all group"
            >
              <span className="w-9 h-9 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center text-[var(--blue-dark)] dark:text-[#9BB8F0] shrink-0">
                <Milk className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold truncate">Milk Recording</p>
                <p className="text-[12px] text-[var(--text-muted)] truncate">Log daily yields</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] opacity-50 group-hover:opacity-100 transition-opacity" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPayments}
            className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3.5 text-left hover:border-[var(--green-700)]/50 hover:bg-[var(--bg-hover)] transition-all group"
          >
            <span className="w-9 h-9 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center text-[var(--text-heading)] shrink-0">
              <Receipt className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold truncate">
                Payments
                {unpaidCount > 0 ? ` (${unpaidCount} due)` : ''}
              </p>
              <p className="text-[12px] text-[var(--text-muted)] truncate">Invoices &amp; receipts</p>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] opacity-50 group-hover:opacity-100 transition-opacity" />
          </button>

          <button
            type="button"
            onClick={onOpenLearn}
            className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3.5 text-left hover:border-[var(--green-700)]/50 hover:bg-[var(--bg-hover)] transition-all group"
          >
            <span className="w-9 h-9 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center text-[var(--status-pending-fg)] shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold truncate">Breed Guides</p>
              <p className="text-[12px] text-[var(--text-muted)] truncate">Grading &amp; husbandry</p>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)] opacity-50 group-hover:opacity-100 transition-opacity" />
          </button>
        </div>
      </Card>

      {/* Latest Registered Animals */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="klba-section-heading">Latest Registered Animals</h2>
          <Button variant="ghost" onClick={onOpenHerd} className="text-[13px] px-3 min-h-[36px] text-[var(--text-link)]">
            <span>View full herd</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>

        {!data || data.latestAnimals.length === 0 ? (
          <EmptyState
            message={
              hasVerifiedFarm
                ? 'No animals registered on your farm yet.'
                : 'Once your farm is verified by KLBA staff, you can register your first animal here.'
            }
            actionLabel={hasVerifiedFarm ? 'Register first animal' : 'View Learn guides'}
            onAction={() => (hasVerifiedFarm ? onRegisterAnimal(primaryFarm?.id) : onOpenLearn())}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Identifier</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Animal</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Breed</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Class</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Certificate</th>
                  <th className="px-3 py-2.5 w-10" aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {data.latestAnimals.map((a, idx) => {
                  const st = mapStatus(a.status);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => onOpenAnimal(a.id)}
                      className={`border-b border-[var(--line)] last:border-b-0 cursor-pointer hover:bg-[var(--bg-hover)] transition-colors group ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {a.kNumber ? (
                          <KNumberTag value={a.kNumber} />
                        ) : a.tempRef ? (
                          <span className="font-mono text-[12.5px] font-semibold">{a.tempRef}</span>
                        ) : (
                          <StatusChip status="locked" label="Draft" />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[var(--text-primary)]">{a.name}</div>
                        <div className="text-[12px] text-[var(--text-muted)] font-mono tabular-nums">{a.earTag}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{a.breedName}</td>
                      <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{a.animalClass}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusChip status={st.kind} label={st.label} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-[13px]">
                        {a.status !== 'verified' ? (
                          <span className="text-[var(--text-muted)]">—</span>
                        ) : a.certificateReleased ? (
                          <span className="font-semibold text-[var(--green-700)] dark:text-[#B0E888]">Ready</span>
                        ) : (
                          <span className="text-[var(--status-pending-fg)] font-semibold">
                            Awaiting payment
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--text-muted)]">
                        <ChevronRight className="w-4 h-4 inline opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" aria-hidden="true" />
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
