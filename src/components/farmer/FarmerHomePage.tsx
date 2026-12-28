import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  Clock,
  Milk,
  PawPrint,
  Plus,
  Receipt,
  Beef,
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
import { DataSaverToggle, PWAInstallButton } from '../pwa/PWAInstallControls';
import { foundationApi } from '../../lib/foundationApi';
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

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Breadcrumbs items={[{ label: 'Farm Home' }]} />
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="klba-page-title">
              {primaryFarm ? `Welcome, ${primaryFarm.name}` : `Welcome, ${currentUser.name}`}
            </h1>
            {primaryFarm && (
              <StatusChip
                status={primaryFarm.verified ? 'verified' : 'pending'}
                label={primaryFarm.verified ? 'Verified farm' : 'Pending farm verification'}
              />
            )}
          </div>
          <p className="text-[14px] text-[var(--text-muted)]">
            {primaryFarm ? (
              <>
                Herd Number:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {primaryFarm.herdNumber || 'Assigned after verification'}
                </strong>{' '}
                · County: <strong>{primaryFarm.county}</strong>
                {data && data.farms.length > 1 ? ` · ${data.farms.length} registered farms` : ''}
              </>
            ) : (
              'Register your farm to begin recording livestock in the Kenya Stud Book.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DataSaverToggle />
          <PWAInstallButton />
        </div>
      </div>

      {error && (
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)] text-[14px] font-bold">
          {error}
        </Card>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--text-muted)] text-[13px] font-bold">
            <PawPrint className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Total animals</span>
          </div>
          <p className="text-[28px] font-bold tabular-nums leading-tight">{cards.totalAnimals}</p>
          <p className="text-[12px] text-[var(--text-muted)]">Recorded on your farm</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--text-muted)] text-[13px] font-bold">
            <Milk className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Dairy animals</span>
          </div>
          <p className="text-[28px] font-bold tabular-nums leading-tight">{cards.dairyAnimals}</p>
          <p className="text-[12px] text-[var(--text-muted)]">Dairy &amp; dual-purpose breeds</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--text-muted)] text-[13px] font-bold">
            <Beef className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Beef animals</span>
          </div>
          <p className="text-[28px] font-bold tabular-nums leading-tight">{cards.beefAnimals}</p>
          <p className="text-[12px] text-[var(--text-muted)]">Beef-purpose breeds</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--text-muted)] text-[13px] font-bold">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Waiting verification</span>
          </div>
          <p className="text-[28px] font-bold tabular-nums leading-tight">
            {cards.waitingVerification}
          </p>
          <p className="text-[12px] text-[var(--text-muted)]">In review or visit queue</p>
        </Card>
      </div>

      {/* Quick Links including Learn (only linked from menu & farm home) */}
      <Card className="space-y-3">
        <h2 className="klba-section-heading">Quick Actions</h2>
        <div className="flex flex-wrap gap-2.5">
          {hasVerifiedFarm ? (
            <Button variant="primary" onClick={() => onRegisterAnimal(primaryFarm?.id)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Register animal
            </Button>
          ) : (
            <Button variant="primary" onClick={onRegisterFarm}>
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              {primaryFarm ? 'Register another farm' : 'Register your farm'}
            </Button>
          )}
          <Button variant="secondary" onClick={onOpenHerd}>
            <PawPrint className="w-4 h-4" aria-hidden="true" />
            My Herd
          </Button>
          {data?.hasDairyAnimals && (
            <Button variant="secondary" onClick={onOpenMilk}>
              <Milk className="w-4 h-4" aria-hidden="true" />
              Milk Recording
            </Button>
          )}
          <Button variant="secondary" onClick={onOpenPayments}>
            <Receipt className="w-4 h-4" aria-hidden="true" />
            Payments
            {(data?.unpaidInvoicesCount ?? 0) > 0 && (
              <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-[#7B1113] text-white text-[11px] font-bold tabular-nums">
                {data!.unpaidInvoicesCount}
              </span>
            )}
          </Button>
          <Button variant="secondary" onClick={onOpenLearn}>
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            Learn — Breed Guides
          </Button>
        </div>
      </Card>

      {/* Latest Registered Animals */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="klba-section-heading">Latest Registered Animals</h2>
          <Button variant="secondary" onClick={onOpenHerd} className="text-[13px] px-3 min-h-[36px]">
            View full herd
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
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Identifier</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Animal</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Breed</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Class</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Certificate</th>
                </tr>
              </thead>
              <tbody>
                {data.latestAnimals.map((a, idx) => {
                  const st = mapStatus(a.status);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => onOpenAnimal(a.id)}
                      className={`border-b border-[var(--line)] last:border-b-0 cursor-pointer hover:bg-[#B0E888]/20 transition-colors ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {a.kNumber ? (
                          <KNumberTag value={a.kNumber} />
                        ) : a.tempRef ? (
                          <span className="font-mono text-[13px] font-bold">{a.tempRef}</span>
                        ) : (
                          <StatusChip status="locked" label="Draft" />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-[var(--text-primary)]">{a.name}</div>
                        <div className="text-[12px] text-[var(--text-muted)] font-mono">{a.earTag}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{a.breedName}</td>
                      <td className="px-4 py-2.5 font-bold whitespace-nowrap">{a.animalClass}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusChip status={st.kind} label={st.label} />
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-[13px]">
                        {a.status !== 'verified' ? (
                          <span className="text-[var(--text-muted)]">—</span>
                        ) : a.certificateReleased ? (
                          <span className="font-bold text-[var(--green-700)]">Ready</span>
                        ) : (
                          <span className="text-[var(--status-pending-fg)] font-bold">
                            Awaiting payment
                          </span>
                        )}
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
