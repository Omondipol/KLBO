import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search } from 'lucide-react';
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
import type { Animal, AnimalStatus, Breed, Farm, User } from '../../domain/types';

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
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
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
      })
      .finally(() => setLoading(false));
  }, []);

  const breedMap = useMemo(() => new Map(breeds.map((b) => [b.id, b])), [breeds]);
  const farmMap = useMemo(() => new Map(farms.map((f) => [f.id, f])), [farms]);
  const hasVerifiedFarm = farms.some((f) => f.status === 'verified' || f.verified);
  const canAdd =
    currentUser.role !== 'accountant' && hasVerifiedFarm;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return animals.filter((a) => {
      if (statusFilter === 'flagged') {
        if (!a.flaggedForStaff) return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const breedName = breedMap.get(a.breedId)?.name.toLowerCase() ?? '';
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
  }, [animals, search, statusFilter, breedMap, farmMap]);

  const filterChips: { id: 'all' | AnimalStatus | 'flagged'; label: string }[] = [
    { id: 'all', label: `All (${animals.length})` },
    { id: 'draft', label: `Draft (${animals.filter((a) => a.status === 'draft').length})` },
    {
      id: 'pending_verification',
      label: `Pending (${animals.filter((a) => a.status === 'pending_verification').length})`,
    },
    { id: 'verified', label: `Verified (${animals.filter((a) => a.status === 'verified').length})` },
  ];
  const flaggedCount = animals.filter((a) => a.flaggedForStaff).length;
  if (flaggedCount > 0 && currentUser.role !== 'farmer') {
    filterChips.push({ id: 'flagged', label: `Rule check (${flaggedCount})` });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Animals' },
            ]}
          />
          <h1 className="klba-page-title">Animals</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Registered livestock, draft applications, K numbers, and class upgrades.
          </p>
        </div>
        {canAdd && (
          <Button variant="primary" onClick={onRegisterAnimal}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add animal
          </Button>
        )}
      </div>

      {currentUser.role === 'farmer' && !loading && !hasVerifiedFarm && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] text-[14px] font-bold">
          Animals can be registered once at least one of your farms is verified by a recording officer.
        </Card>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search animals"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by K number, APP ref, name, ear tag, or breed"
              className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {filterChips.map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`min-h-[38px] px-3 rounded-lg border text-[13px] font-bold transition-colors ${
                    active
                      ? 'bg-[#B0E888] border-[#3E7D1F] text-[#7B1113]'
                      : 'bg-[var(--bg-surface)] border-[var(--line)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  {chip.label}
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
                : 'No animals match the current search or filter.'
            }
            actionLabel={canAdd ? 'Register first animal' : 'Clear filters'}
            onAction={
              canAdd && animals.length === 0
                ? onRegisterAnimal
                : () => {
                    setSearch('');
                    setStatusFilter('all');
                  }
            }
          />
        ) : (
          <div className="overflow-x-auto max-h-[65vh] rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Identifier</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Name &amp; Ear Tag</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Breed</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Sex</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Farm</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Class</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Action</th>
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
                      className={`border-b border-[var(--line)] last:border-b-0 cursor-pointer hover:bg-[#B0E888]/20 transition-colors ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {a.kNumber ? (
                          <KNumberTag value={a.kNumber} />
                        ) : a.tempRef ? (
                          <span className="font-mono text-[13px] font-bold text-[var(--text-primary)]">
                            {a.tempRef}
                          </span>
                        ) : (
                          <StatusChip status="locked" label="Draft" />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-[var(--text-primary)]">{a.name}</div>
                        <div className="text-[12px] text-[var(--text-muted)] font-mono">{a.earTag}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{breedName}</td>
                      <td className="px-4 py-2.5 capitalize whitespace-nowrap">{a.sex}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{farmName}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold">{a.animalClass}</span>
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
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <Button
                          variant="secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenAnimal(a.id);
                          }}
                          className="text-[13px] px-3 min-h-[36px]"
                        >
                          Open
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
    </div>
  );
}
