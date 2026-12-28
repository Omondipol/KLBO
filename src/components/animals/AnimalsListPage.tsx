import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, Plus, RotateCcw, Search, X } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SkeletonTable,
  StatusChip,
  type StatusKind,
} from '../ds/Primitives';
import { foundationApi } from '../../lib/foundationApi';
import { readCached, writeCached } from '../../lib/offlineCache';
import type { Animal, AnimalClass, AnimalStatus, Breed, Farm, User } from '../../domain/types';

interface CachedHerdPayload {
  animals: Animal[];
  breeds: Breed[];
  farms: Farm[];
}

function mapAnimalStatus(status: AnimalStatus): { kind: StatusKind; label: string } {
  switch (status) {
    case 'verified':
      return { kind: 'verified', label: 'Verified' };
    case 'pending_verification':
      return { kind: 'pending', label: 'Pending verification' };
    case 'rejected':
      return { kind: 'error', label: 'Rejected' };
    default:
      return { kind: 'locked', label: 'Draft' };
  }
}

function isDairyPurpose(purpose?: string): boolean {
  return purpose === 'dairy' || purpose === 'both';
}

export function AnimalsListPage({
  currentUser,
  onNavigateHome,
  onOpenAnimal,
  onRegisterAnimal,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenAnimal: (id: string) => void;
  onRegisterAnimal: () => void;
}) {
  const cacheKey = `herd-list:${currentUser.id}`;
  const cached = readCached<CachedHerdPayload>(cacheKey);

  const [animals, setAnimals] = useState<Animal[]>(cached?.data.animals ?? []);
  const [breeds, setBreeds] = useState<Breed[]>(cached?.data.breeds ?? []);
  const [farms, setFarms] = useState<Farm[]>(cached?.data.farms ?? []);
  const [loading, setLoading] = useState(!cached);
  const [search, setSearch] = useState('');
  const [purposeFilter, setPurposeFilter] = useState<'all' | 'dairy' | 'beef'>('all');
  const [classFilter, setClassFilter] = useState<'all' | AnimalClass>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AnimalStatus | 'flagged'>('all');

  useEffect(() => {
    Promise.all([
      foundationApi.listAnimals(),
      foundationApi.listBreeds(),
      foundationApi.listFarms(),
    ])
      .then(([aRes, bRes, fRes]) => {
        setAnimals(aRes.animals);
        setBreeds(bRes.breeds);
        setFarms(fRes.farms);
        writeCached<CachedHerdPayload>(cacheKey, {
          animals: aRes.animals,
          breeds: bRes.breeds,
          farms: fRes.farms,
        });
      })
      .finally(() => setLoading(false));
  }, [cacheKey]);

  const breedMap = useMemo(() => new Map(breeds.map((b) => [b.id, b])), [breeds]);
  const farmMap = useMemo(() => new Map(farms.map((f) => [f.id, f])), [farms]);
  const hasVerifiedFarm = farms.some((f) => f.status === 'verified' || f.verified);
  const canAdd = currentUser.role !== 'accountant' && hasVerifiedFarm;

  const dairyCount = useMemo(
    () => animals.filter((a) => isDairyPurpose(breedMap.get(a.breedId)?.purpose)).length,
    [animals, breedMap]
  );
  const beefCount = useMemo(
    () => animals.filter((a) => breedMap.get(a.breedId)?.purpose === 'beef').length,
    [animals, breedMap]
  );
  const verifiedCount = useMemo(
    () => animals.filter((a) => a.status === 'verified').length,
    [animals]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return animals.filter((a) => {
      const breed = breedMap.get(a.breedId);
      if (purposeFilter === 'dairy' && !isDairyPurpose(breed?.purpose)) return false;
      if (purposeFilter === 'beef' && breed?.purpose !== 'beef') return false;
      if (classFilter !== 'all' && a.animalClass !== classFilter) return false;
      if (statusFilter === 'flagged') {
        if (!a.flaggedForStaff) return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const breedName = breed?.name.toLowerCase() ?? '';
      const farmName = farmMap.get(a.farmId)?.name.toLowerCase() ?? '';
      return (
        a.name.toLowerCase().includes(q) ||
        a.earTag.toLowerCase().includes(q) ||
        (a.kNumber || '').toLowerCase().includes(q) ||
        (a.tempRef || '').toLowerCase().includes(q) ||
        (a.regNumber || '').toLowerCase().includes(q) ||
        breedName.includes(q) ||
        farmName.includes(q)
      );
    });
  }, [animals, search, purposeFilter, classFilter, statusFilter, breedMap, farmMap]);

  const statusTabs: { id: 'all' | AnimalStatus | 'flagged'; label: string }[] = [
    { id: 'all', label: `All (${animals.length})` },
    { id: 'verified', label: `Verified (${verifiedCount})` },
    {
      id: 'pending_verification',
      label: `Pending (${animals.filter((a) => a.status === 'pending_verification').length})`,
    },
    { id: 'draft', label: `Draft (${animals.filter((a) => a.status === 'draft').length})` },
    { id: 'rejected', label: `Rejected (${animals.filter((a) => a.status === 'rejected').length})` },
  ];
  const flaggedCount = animals.filter((a) => a.flaggedForStaff).length;
  if (flaggedCount > 0 && currentUser.role !== 'farmer') {
    statusTabs.push({ id: 'flagged', label: `Rule check (${flaggedCount})` });
  }

  const classOptions: Array<'all' | AnimalClass> = [
    'all',
    'Pedigree',
    'Purebred',
    'Foundation',
    'Pool',
  ];

  const isFiltered =
    search.trim() !== '' ||
    purposeFilter !== 'all' ||
    classFilter !== 'all' ||
    statusFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setPurposeFilter('all');
    setClassFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: currentUser.role === 'farmer' ? 'Farm Home' : 'Dashboard', onClick: onNavigateHome },
              { label: currentUser.role === 'farmer' ? 'My Herd' : 'Animals' },
            ]}
          />
          <h1 className="klba-page-title">{currentUser.role === 'farmer' ? 'My Herd' : 'Animals'}</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            {currentUser.role === 'farmer'
              ? 'Search and filter your herd by purpose, stud book class, and verification status.'
              : 'Registered livestock, draft applications, K numbers, and class upgrades.'}
          </p>
        </div>
        {canAdd && (
          <Button variant="primary" onClick={onRegisterAnimal}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add animal
          </Button>
        )}
      </div>

      {/* Compact Herd Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total animals', value: animals.length },
          { label: 'Dairy & dual-purpose', value: dairyCount },
          { label: 'Beef breeds', value: beefCount },
          { label: 'Verified in stud book', value: verifiedCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-xs)]"
          >
            <p className="text-[12px] font-medium text-[var(--text-muted)]">{stat.label}</p>
            <p className="text-[22px] font-bold tracking-[-0.02em] tabular-nums mt-0.5 text-[var(--text-primary)]">
              {stat.value.toLocaleString('en-KE')}
            </p>
          </div>
        ))}
      </div>

      {currentUser.role === 'farmer' && !loading && !hasVerifiedFarm && (
        <Card className="border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] text-[14px] font-semibold">
          Animals can be registered once at least one of your farms is verified by a recording officer.
        </Card>
      )}

      <Card className="space-y-4">
        <div className="space-y-3">
          {/* Search + Clear row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-md">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search animals"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search K number, APP ref, name, ear tag, or breed"
                className="w-full min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-10 pr-9 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all hover:border-[var(--line-strong)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-[var(--text-muted)] tabular-nums">
                Showing <strong className="text-[var(--text-primary)]">{filtered.length}</strong> of {animals.length}
              </span>
              {isFiltered && (
                <Button variant="ghost" onClick={clearFilters} className="min-h-[34px] px-2.5 text-[13px] text-[var(--text-link)]">
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Segmented Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)]">
              {[
                { id: 'all' as const, label: 'All types' },
                { id: 'dairy' as const, label: 'Dairy' },
                { id: 'beef' as const, label: 'Beef' },
              ].map((item) => {
                const active = purposeFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPurposeFilter(item.id)}
                    className={`min-h-[30px] px-3 rounded-md text-[12.5px] font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)]">
              {classOptions.map((cls) => {
                const active = classFilter === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setClassFilter(cls)}
                    className={`min-h-[30px] px-3 rounded-md text-[12.5px] font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cls === 'all' ? 'All classes' : cls}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status Segmented Bar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-[var(--line)] -mb-1">
            {statusTabs.map((item) => {
              const active = statusFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-3 py-2 text-[13px] font-semibold border-b-2 -mb-[1px] transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#3E7D1F] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <SkeletonTable rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={
              animals.length === 0
                ? 'No animals recorded yet.'
                : 'No animals match the current search or filters.'
            }
            actionLabel={canAdd && animals.length === 0 ? 'Register first animal' : 'Clear filters'}
            onAction={canAdd && animals.length === 0 ? onRegisterAnimal : clearFilters}
          />
        ) : (
          <div className="overflow-x-auto max-h-[65vh] rounded-xl border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Identifier</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Name &amp; Ear Tag</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Breed</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Sex</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Farm</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Class</th>
                  <th className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap">Status</th>
                  <th className="px-3 py-2.5 w-10" aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((a, idx) => {
                  const statusInfo = mapAnimalStatus(a.status);
                  const breedName = breedMap.get(a.breedId)?.name ?? a.breedId;
                  const farmName = farmMap.get(a.farmId)?.name ?? '—';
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
                          <span className="font-mono text-[12.5px] font-semibold text-[var(--text-primary)]">
                            {a.tempRef}
                          </span>
                        ) : (
                          <StatusChip status="locked" label="Draft" />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[var(--text-primary)]">{a.name}</div>
                        <div className="text-[12px] text-[var(--text-muted)] font-mono tabular-nums">{a.earTag}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{breedName}</td>
                      <td className="px-4 py-2.5 capitalize whitespace-nowrap">{a.sex}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{farmName}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold">{a.animalClass}</span>
                          {a.flaggedForStaff && (
                            <span
                              title={a.flagReason || 'Flagged for staff rule review'}
                              className="inline-flex items-center text-[var(--status-pending-fg)]"
                            >
                              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusChip status={statusInfo.kind} label={statusInfo.label} />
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
