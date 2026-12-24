import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Plus, Search } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonTable,
  StatusChip,
  type ToastItem,
} from '../ds/Primitives';
import { foundationApi } from '../../lib/foundationApi';
import type { AnimalClass, Breed, BreedPurpose, ClassRule, User } from '../../domain/types';

const CLASS_OPTIONS: AnimalClass[] = ['Pool', 'Foundation', 'Purebred', 'Pedigree'];
const PURPOSE_OPTIONS: { value: BreedPurpose; label: string }[] = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'beef', label: 'Beef' },
  { value: 'both', label: 'Both' },
];

export function BreedsAndRulesPage({
  currentUser,
  onNavigateHome,
  onBreedsChanged,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onBreedsChanged?: (unclassified: Breed[]) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const canEdit = currentUser.role === 'it_admin' || currentUser.role === 'ceo';

  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [unclassified, setUnclassified] = useState<Breed[]>([]);
  const [rules, setRules] = useState<ClassRule[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [breedSearch, setBreedSearch] = useState('');

  // Inline breed edits
  const [breedDrafts, setBreedDrafts] = useState<
    Record<string, { purpose: BreedPurpose; gradingGroup: string }>
  >({});
  const [savingBreedId, setSavingBreedId] = useState<string | null>(null);

  // Inline rule edit (creates new version!)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingResultClass, setEditingResultClass] = useState<AnimalClass>('Foundation');
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);

  // New rule form
  const [newGroup, setNewGroup] = useState('FRIESIAN');
  const [newDamClass, setNewDamClass] = useState<AnimalClass>('Foundation');
  const [newSireClass, setNewSireClass] = useState<AnimalClass>('Purebred');
  const [newResultClass, setNewResultClass] = useState<AnimalClass>('Purebred');
  const [creatingRule, setCreatingRule] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, rRes] = await Promise.all([
        foundationApi.listBreeds(),
        foundationApi.listClassRules(showHistory),
      ]);
      setBreeds(bRes.breeds);
      setUnclassified(bRes.unclassifiedBreeds);
      onBreedsChanged?.(bRes.unclassifiedBreeds);
      const map: Record<string, { purpose: BreedPurpose; gradingGroup: string }> = {};
      for (const b of bRes.breeds) {
        map[b.id] = { purpose: b.purpose, gradingGroup: b.gradingGroup };
      }
      setBreedDrafts(map);
      setRules(rRes.rules);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load breeds and rules.');
    } finally {
      setLoading(false);
    }
  }, [showHistory, onBreedsChanged, onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredBreeds = useMemo(() => {
    const q = breedSearch.trim().toLowerCase();
    if (!q) return breeds;
    return breeds.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.species.toLowerCase().includes(q) ||
        b.gradingGroup.toLowerCase().includes(q) ||
        b.purpose.toLowerCase().includes(q)
    );
  }, [breeds, breedSearch]);

  const handleSaveBreed = async (id: string) => {
    const draft = breedDrafts[id];
    if (!draft) return;
    setSavingBreedId(id);
    try {
      await foundationApi.updateBreed(id, {
        purpose: draft.purpose,
        gradingGroup: draft.gradingGroup.trim().toUpperCase(),
      });
      onShowToast('success', 'Breed updated.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to update breed.');
    } finally {
      setSavingBreedId(null);
    }
  };

  const handleSaveRuleVersion = async (ruleId: string) => {
    setSavingRuleId(ruleId);
    try {
      const res = await foundationApi.updateClassRule(ruleId, editingResultClass);
      setEditingRuleId(null);
      onShowToast(
        'success',
        `Saved rule v${res.rule.version} (${res.rule.damClass} × ${res.rule.sireClass} → ${res.rule.resultingClass}). Previous version preserved.`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to update rule.');
    } finally {
      setSavingRuleId(null);
    }
  };

  const handleCreateRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!newGroup.trim()) return;
    setCreatingRule(true);
    try {
      const res = await foundationApi.createClassRule({
        breedGroup: newGroup.trim().toUpperCase(),
        damClass: newDamClass,
        sireClass: newSireClass,
        resultingClass: newResultClass,
      });
      onShowToast(
        'success',
        `Created ${res.rule.breedGroup} rule v${res.rule.version}.`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to create rule.');
    } finally {
      setCreatingRule(false);
    }
  };

  const gradingGroups = useMemo(() => {
    const set = new Set<string>();
    for (const b of breeds) {
      if (b.gradingGroup) set.add(b.gradingGroup.toUpperCase());
    }
    return Array.from(set).sort();
  }, [breeds]);

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Breeds & Class Rules' },
          ]}
        />
        <h1 className="klba-page-title">Breeds &amp; Class Rules</h1>
        <p className="text-[14px] text-[var(--text-muted)] mt-1">
          Manage the KLBA breeds catalogue and versioned parentage grading rules.
        </p>
      </div>

      {/* Unclassified breeds banner for IT admin / CEO */}
      {canEdit && unclassified.length > 0 && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-[15px]">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>
              {unclassified.length} {unclassified.length === 1 ? 'breed is' : 'breeds are'} still
              unclassified (purpose: unknown)
            </span>
          </div>
          <p className="text-[14px]">
            {unclassified.map((b) => b.name).join(', ')}.
          </p>
        </Card>
      )}

      {/* Class Rules Section */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Class Rules</h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              Editing a rule creates a new active version and preserves the previous version. Existing animals keep their original class.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-[14px] font-bold min-h-[44px] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showHistory}
              onChange={(e) => setShowHistory(e.target.checked)}
              className="w-4 h-4 accent-[#3E7D1F]"
            />
            Show version history
          </label>
        </div>

        {canEdit && (
          <form
            onSubmit={handleCreateRule}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div className="space-y-1.5">
              <label htmlFor="new-rule-group" className="block text-[14px] font-bold text-[var(--text-primary)]">
                Grading group
              </label>
              <input
                id="new-rule-group"
                list="grading-group-options"
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-3 py-2 text-[16px]"
              />
              <datalist id="grading-group-options">
                {gradingGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <SelectField
              id="new-rule-dam"
              label="Dam class"
              value={newDamClass}
              onChange={(e) => setNewDamClass(e.target.value as AnimalClass)}
            >
              {CLASS_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="new-rule-sire"
              label="Sire class"
              value={newSireClass}
              onChange={(e) => setNewSireClass(e.target.value as AnimalClass)}
            >
              {CLASS_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="new-rule-result"
              label="Result"
              value={newResultClass}
              onChange={(e) => setNewResultClass(e.target.value as AnimalClass)}
            >
              {CLASS_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <Button type="submit" variant="primary" disabled={creatingRule}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              {creatingRule ? 'Adding...' : 'Add rule'}
            </Button>
          </form>
        )}

        {loading ? (
          <SkeletonTable rows={4} />
        ) : (
          <div className="overflow-x-auto max-h-[68vh] rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Grading group</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Dam class</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Sire class</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Result</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Version</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Status</th>
                  {canEdit && <th className="px-4 py-2.5 font-bold whitespace-nowrap">Action</th>}
                </tr>
              </thead>
              <tbody>
                {rules.map((r, idx) => {
                  const isActive = r.active !== false;
                  const isEditing = editingRuleId === r.id;
                  return (
                    <tr
                      key={r.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono font-bold whitespace-nowrap">
                        {r.breedGroup}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.damClass}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{r.sireClass}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {isEditing ? (
                          <select
                            aria-label="New resulting class"
                            value={editingResultClass}
                            onChange={(e) => setEditingResultClass(e.target.value as AnimalClass)}
                            className="min-h-[38px] rounded border border-[var(--line)] bg-[var(--bg-surface)] px-2 text-[14px]"
                          >
                            {CLASS_OPTIONS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-bold">{r.resultingClass}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums whitespace-nowrap">v{r.version}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusChip
                          status={isActive ? 'verified' : 'locked'}
                          label={isActive ? 'Active' : 'Superseded'}
                        />
                      </td>
                      {canEdit && (
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {isEditing ? (
                            <div className="flex gap-2">
                              <Button
                                variant="primary"
                                disabled={savingRuleId === r.id}
                                onClick={() => void handleSaveRuleVersion(r.id)}
                                className="text-[13px] px-3 min-h-[36px]"
                              >
                                Save new version
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={() => setEditingRuleId(null)}
                                className="text-[13px] px-3 min-h-[36px]"
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : isActive ? (
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setEditingRuleId(r.id);
                                setEditingResultClass(r.resultingClass);
                              }}
                              className="text-[13px] px-3 min-h-[36px]"
                            >
                              Edit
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
        )}
      </Card>

      {/* Breeds Table Section */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="klba-section-heading">Breeds &amp; Species ({breeds.length})</h2>
          <div className="relative min-w-[240px] max-w-sm flex-1">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search breeds"
              value={breedSearch}
              onChange={(e) => setBreedSearch(e.target.value)}
              placeholder="Search breeds, code, species, or group"
              className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px]"
            />
          </div>
        </div>

        {loading ? (
          <SkeletonTable rows={6} />
        ) : (
          <div className="overflow-x-auto max-h-[65vh] rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Code</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Name</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Species</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Purpose</th>
                  <th className="px-4 py-2.5 font-bold whitespace-nowrap">Grading group</th>
                  {canEdit && <th className="px-4 py-2.5 font-bold whitespace-nowrap">Action</th>}
                </tr>
              </thead>
              <tbody>
                {filteredBreeds.map((b, idx) => {
                  const draft = breedDrafts[b.id] ?? {
                    purpose: b.purpose,
                    gradingGroup: b.gradingGroup,
                  };
                  const dirty =
                    draft.purpose !== b.purpose ||
                    draft.gradingGroup.trim().toUpperCase() !== b.gradingGroup.toUpperCase();
                  return (
                    <tr
                      key={b.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono font-bold whitespace-nowrap">
                        {b.code}
                      </td>
                      <td className="px-4 py-2.5 font-bold whitespace-nowrap">{b.name}</td>
                      <td className="px-4 py-2.5 capitalize whitespace-nowrap">{b.species}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {canEdit ? (
                          <select
                            aria-label={`Purpose for ${b.name}`}
                            value={draft.purpose}
                            onChange={(e) =>
                              setBreedDrafts((prev) => ({
                                ...prev,
                                [b.id]: { ...draft, purpose: e.target.value as BreedPurpose },
                              }))
                            }
                            className="min-h-[38px] rounded border border-[var(--line)] bg-[var(--bg-surface)] px-2 text-[14px]"
                          >
                            {PURPOSE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusChip
                            status={b.purpose === 'unknown' ? 'pending' : 'verified'}
                            label={b.purpose === 'unknown' ? 'Unknown' : b.purpose}
                          />
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {canEdit ? (
                          <input
                            aria-label={`Grading group for ${b.name}`}
                            type="text"
                            value={draft.gradingGroup}
                            onChange={(e) =>
                              setBreedDrafts((prev) => ({
                                ...prev,
                                [b.id]: { ...draft, gradingGroup: e.target.value },
                              }))
                            }
                            className="w-40 min-h-[38px] rounded border border-[var(--line)] bg-[var(--bg-surface)] px-2 font-mono text-[13px]"
                          />
                        ) : (
                          <span className="font-mono text-[13px]">{b.gradingGroup}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <Button
                            variant={dirty ? 'primary' : 'secondary'}
                            disabled={!dirty || savingBreedId === b.id}
                            onClick={() => void handleSaveBreed(b.id)}
                            className="text-[13px] px-3 min-h-[36px]"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            {savingBreedId === b.id ? 'Saving...' : 'Save'}
                          </Button>
                        </td>
                      )}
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
