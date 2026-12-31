import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, Edit3, Save, Search, X } from 'lucide-react';
import {
  Button,
  Card,
  SelectField,
  SkeletonTable,
  TextAreaField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import { foundationApi, type AdminOverviewResponse } from '../../lib/foundationApi';
import { formatAnnualKNumber, formatHerdBookNumber } from '../../domain/classRules';
import type { AnimalClass, BreedPurpose, LearnPage, NotificationRule } from '../../domain/types';
import { OfficeSyncPanel } from './OfficeSyncPanel';

interface AdminToolsSectionProps {
  loading: boolean;
  overview: AdminOverviewResponse | null;
  onRefresh: () => Promise<void>;
  onOpenBreedsRules: () => void;
  onOpenNumbering?: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

const CHANNEL_LABELS: Array<{ key: 'in_app' | 'email' | 'sms'; label: string }> = [
  { key: 'in_app', label: 'In-app' },
  { key: 'email', label: 'Email' },
  { key: 'sms', label: 'SMS' },
];

export function AdminToolsSection({
  loading,
  overview,
  onRefresh,
  onOpenBreedsRules,
  onOpenNumbering,
  onShowToast,
}: AdminToolsSectionProps) {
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

  const [breedQuery, setBreedQuery] = useState('');
  const [purposeFilter, setPurposeFilter] = useState<'all' | BreedPurpose>('all');
  const [breedBusyId, setBreedBusyId] = useState<string | null>(null);

  const [ruleGroupFilter, setRuleGroupFilter] = useState('all');
  const [ruleBusyId, setRuleBusyId] = useState<string | null>(null);

  const [editingLearn, setEditingLearn] = useState<LearnPage | null>(null);
  const [learnBusy, setLearnBusy] = useState(false);

  useEffect(() => {
    if (!overview) return;
    setMinLact(String(overview.settings.minLactationVerifiedRecords ?? 5));
    setSyncSecs(String(overview.settings.syncIntervalSeconds ?? 30));
    setDataSaver(Boolean(overview.settings.dataSaverDefault));
    setKPrefix(overview.settings.kNumberPrefix || 'K');
    setHbVolume(String(overview.settings.herdBookVolume ?? 85));
    setHbTemplates(
      overview.settings.herdBookTemplates ?? {
        Pedigree: '',
        Purebred: '',
        Foundation: '',
        Pool: '',
      }
    );
    setNotifRules(overview.settings.notificationRules ?? []);
  }, [overview]);

  useEffect(() => {
    if (!editingLearn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingLearn(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingLearn]);

  const filteredBreeds = useMemo(() => {
    if (!overview) return [];
    const q = breedQuery.trim().toLowerCase();
    return overview.breeds.filter((b) => {
      if (purposeFilter !== 'all' && b.purpose !== purposeFilter) return false;
      if (!q) return true;
      return `${b.code} ${b.name} ${b.species} ${b.gradingGroup}`.toLowerCase().includes(q);
    });
  }, [overview, breedQuery, purposeFilter]);

  const activeClassRules = useMemo(() => {
    if (!overview) return [];
    return overview.classRules.filter((r) => r.active !== false);
  }, [overview]);

  const breedGroups = useMemo(() => {
    return Array.from(new Set(activeClassRules.map((r) => r.breedGroup))).sort();
  }, [activeClassRules]);

  const filteredClassRules = useMemo(() => {
    if (ruleGroupFilter === 'all') return activeClassRules;
    return activeClassRules.filter((r) => r.breedGroup === ruleGroupFilter);
  }, [activeClassRules, ruleGroupFilter]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const minRecords = Number(minLact);
    const interval = Number(syncSecs);
    if (!Number.isFinite(minRecords) || minRecords < 1) {
      onShowToast('error', 'Minimum verified milk records must be at least 1.');
      return;
    }
    if (!Number.isFinite(interval) || interval < 5) {
      onShowToast('error', 'Offline sync interval must be at least 5 seconds.');
      return;
    }
    setSavingSettings(true);
    try {
      await foundationApi.updateAdminSettings({
        minLactationVerifiedRecords: Math.round(minRecords),
        syncIntervalSeconds: Math.round(interval),
        dataSaverDefault: dataSaver,
      });
      onShowToast('success', 'System settings updated and logged for CEO review.');
      await onRefresh();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveTemplates = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPrefix = kPrefix.trim().toUpperCase();
    const vol = Number(hbVolume);
    if (!cleanPrefix || cleanPrefix.length > 3) {
      onShowToast('error', 'K Number prefix must be 1 to 3 characters.');
      return;
    }
    if (!Number.isFinite(vol) || vol < 1 || vol > 3999) {
      onShowToast('error', 'Herd Book volume must be between 1 and 3999.');
      return;
    }
    setSavingTemplates(true);
    try {
      await foundationApi.updateNumberingSettings({
        kNumberPrefix: cleanPrefix,
        herdBookVolume: Math.round(vol),
        herdBookTemplates: hbTemplates,
      });
      onShowToast('success', 'Herd book number templates updated and logged.');
      await onRefresh();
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
      await onRefresh();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to save notification rules.');
    } finally {
      setSavingNotifs(false);
    }
  };

  if (loading || !overview) {
    return (
      <Card>
        <SkeletonTable rows={6} />
      </Card>
    );
  }

  const parsedVol = Math.max(1, Math.min(3999, Number(hbVolume) || 85));
  const previewK = formatAnnualKNumber(3777, new Date().getFullYear(), kPrefix || 'K');

  return (
    <div className="space-y-5">
      {/* System & Herd Book Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <Card className="space-y-4">
          <div>
            <h2 className="klba-section-heading">System &amp; Lactation Settings</h2>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Registry certification thresholds and inspector field sync defaults.
            </p>
          </div>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
              <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Default photo data saver (auto on metered data, off on Wi-Fi)
              </span>
              <input
                type="checkbox"
                checked={dataSaver}
                onChange={(e) => setDataSaver(e.target.checked)}
                className="w-4 h-4 accent-[#3E7D1F]"
              />
            </label>
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[12px] text-[var(--text-muted)]">
                Changes are recorded in the CEO Review Feed.
              </span>
              <Button type="submit" variant="primary" disabled={savingSettings}>
                <Save className="w-4 h-4" aria-hidden="true" />
                {savingSettings ? 'Saving...' : 'Save system settings'}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="klba-section-heading">Herd Book Number Templates</h2>
              <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                Live preview updates as you edit tokens (<code className="font-mono text-[12px]">{'{seq}'}</code>,{' '}
                <code className="font-mono text-[12px]">{'{volumeRoman}'}</code>).
              </p>
            </div>
            {onOpenNumbering && (
              <Button variant="secondary" size="sm" onClick={onOpenNumbering}>
                Full numbering page
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
          <form onSubmit={handleSaveTemplates} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextField
                id="hb-prefix"
                label="K Number Prefix"
                value={kPrefix}
                maxLength={3}
                helper={`Preview: ${previewK}`}
                onChange={(e) => setKPrefix(e.target.value.toUpperCase())}
              />
              <TextField
                id="hb-vol"
                label="Herd Book Volume"
                type="number"
                min={1}
                max={3999}
                value={hbVolume}
                onChange={(e) => setHbVolume(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['Pedigree', 'Purebred', 'Foundation', 'Pool'] as AnimalClass[]).map((cls) => {
                const sample = formatHerdBookNumber(hbTemplates[cls], {
                  seq: 3482,
                  volume: parsedVol,
                  breedCode: 'FR',
                });
                return (
                  <TextField
                    key={cls}
                    id={`hb-tpl-${cls}`}
                    label={`${cls} template`}
                    placeholder="Blank = not assigned"
                    helper={sample ? `Sample: ${sample}` : 'No Herd Book number assigned'}
                    value={hbTemplates[cls] ?? ''}
                    onChange={(e) =>
                      setHbTemplates((prev) => ({ ...prev, [cls]: e.target.value }))
                    }
                  />
                );
              })}
            </div>
            <div className="flex justify-end pt-1">
              <Button type="submit" variant="primary" disabled={savingTemplates}>
                <Save className="w-4 h-4" aria-hidden="true" />
                {savingTemplates ? 'Saving...' : 'Save herd book templates'}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Office MySQL Automatic Push Sync */}
      <OfficeSyncPanel onShowToast={onShowToast} />

      {/* Breed Purpose Tags */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Breed Purpose Tags</h2>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Classify breeds as Dairy, Beef, or Both for milk recording and grading eligibility.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenBreedsRules}>
            Open full Breeds &amp; Rules
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-breed-search"
              type="search"
              aria-label="Search breeds"
              value={breedQuery}
              onChange={(e) => setBreedQuery(e.target.value)}
              placeholder="Search by code, breed name, species, or grading group..."
              className="w-full min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
            />
          </div>
          <select
            aria-label="Filter breeds by purpose"
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value as 'all' | BreedPurpose)}
            className="min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[13.5px] font-semibold text-[var(--text-primary)]"
          >
            <option value="all">All purposes ({overview.breeds.length})</option>
            <option value="dairy">Dairy</option>
            <option value="beef">Beef</option>
            <option value="both">Both</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Code</th>
                <th className="px-3.5 py-2.5 font-semibold">Breed</th>
                <th className="px-3.5 py-2.5 font-semibold">Species · Group</th>
                <th className="px-3.5 py-2.5 font-semibold">Purpose Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filteredBreeds.map((b) => (
                <tr key={b.id} className="hover:bg-[var(--bg-zebra)] transition-colors">
                  <td className="px-3.5 py-2.5 font-mono font-semibold tabular-nums">{b.code}</td>
                  <td className="px-3.5 py-2.5 font-semibold">{b.name}</td>
                  <td className="px-3.5 py-2.5 text-[13px] text-[var(--text-muted)] capitalize">
                    {b.species} · {b.gradingGroup}
                  </td>
                  <td className="px-3.5 py-2.5">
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
                          await onRefresh();
                        } catch (err) {
                          onShowToast('error', err instanceof Error ? err.message : 'Update failed.');
                        } finally {
                          setBreedBusyId(null);
                        }
                      }}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] font-semibold text-[var(--text-primary)]"
                    >
                      <option value="dairy">Dairy</option>
                      <option value="beef">Beef</option>
                      <option value="both">Both</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </td>
                </tr>
              ))}
              {filteredBreeds.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[13.5px] text-[var(--text-muted)]">
                    No breeds match the current search or purpose filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Active Class Grading Rule Table */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Class Grading Rule Table (Active Versions)</h2>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Showing {filteredClassRules.length} of {activeClassRules.length} active grading rules. Updates create a new version and alert the CEO.
            </p>
          </div>
          <select
            aria-label="Filter class rules by breed group"
            value={ruleGroupFilter}
            onChange={(e) => setRuleGroupFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[13px] font-semibold text-[var(--text-primary)]"
          >
            <option value="all">All breed groups ({activeClassRules.length})</option>
            {breedGroups.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-lg border border-[var(--line)]">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Breed Group</th>
                <th className="px-3.5 py-2.5 font-semibold">Dam × Sire</th>
                <th className="px-3.5 py-2.5 font-semibold">Resulting Class</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Version</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filteredClassRules.map((rule) => (
                <tr key={rule.id} className="hover:bg-[var(--bg-zebra)] transition-colors">
                  <td className="px-3.5 py-2.5 font-semibold">{rule.breedGroup}</td>
                  <td className="px-3.5 py-2.5 text-[var(--text-primary)]">
                    {rule.damClass} × {rule.sireClass}
                  </td>
                  <td className="px-3.5 py-2.5">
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
                          await onRefresh();
                        } catch (err) {
                          onShowToast('error', err instanceof Error ? err.message : 'Rule update failed.');
                        } finally {
                          setRuleBusyId(null);
                        }
                      }}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[13px] font-semibold text-[var(--text-primary)]"
                    >
                      <option value="Pool">Pool</option>
                      <option value="Foundation">Foundation</option>
                      <option value="Purebred">Purebred</option>
                      <option value="Pedigree">Pedigree</option>
                    </select>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[var(--text-muted)]">
                    v{rule.version}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Notification Rules */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Notification &amp; Alert Rules</h2>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Control delivery channels and active alerts across registry roles.
            </p>
          </div>
          <Button variant="primary" disabled={savingNotifs} onClick={handleSaveNotifRules}>
            <Save className="w-4 h-4" aria-hidden="true" />
            {savingNotifs ? 'Saving...' : 'Save notification rules'}
          </Button>
        </div>

        <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] overflow-hidden">
          {notifRules.map((rule, idx) => (
            <div
              key={rule.id}
              className="bg-[var(--bg-surface)] hover:bg-[var(--bg-zebra)]/60 p-3.5 flex flex-wrap items-center justify-between gap-3 text-[13.5px] transition-colors"
            >
              <div className="space-y-1 min-w-[220px]">
                <p className="font-semibold text-[var(--text-primary)]">
                  {rule.label}
                  {rule.highRisk && (
                    <span className="ml-2 text-[12px] font-semibold text-[var(--status-error-fg)]">
                      · High risk
                    </span>
                  )}
                </p>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Recipients: {rule.recipientRoles.join(', ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-3">
                  {CHANNEL_LABELS.map((ch) => {
                    const active = rule.channels.includes(ch.key);
                    return (
                      <label
                        key={ch.key}
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-muted)] cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setNotifRules((prev) =>
                              prev.map((x, i) => {
                                if (i !== idx) return x;
                                const nextChannels = checked
                                  ? Array.from(new Set([...x.channels, ch.key]))
                                  : x.channels.filter((c) => c !== ch.key);
                                return {
                                  ...x,
                                  channels: nextChannels.length > 0 ? nextChannels : ['in_app'],
                                };
                              })
                            );
                          }}
                          className="w-3.5 h-3.5 accent-[#3E7D1F]"
                        />
                        {ch.label}
                      </label>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-2 font-semibold text-[13px] text-[var(--text-primary)] cursor-pointer select-none border-l border-[var(--line)] pl-4">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) =>
                      setNotifRules((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x))
                      )
                    }
                    className="w-4 h-4 accent-[#3E7D1F]"
                  />
                  Enabled
                </label>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Learn Pages */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="klba-section-heading">Learn Pages Content</h2>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Edit public breed education guides and verification checklists.
            </p>
          </div>
          <span className="text-[12.5px] font-medium text-[var(--text-muted)] tabular-nums">
            {overview.learnPages.length} guides
          </span>
        </div>

        {overview.learnPages.length === 0 ? (
          <p className="text-[14px] text-[var(--text-muted)]">No Learn pages found.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {overview.learnPages.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/40 p-4 flex flex-col justify-between gap-3 hover:border-[var(--line-strong)] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{p.breedName}</span>
                    </p>
                    <p className="font-semibold text-[15px] text-[var(--text-primary)] mt-0.5">
                      {p.title}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setEditingLearn({ ...p })}>
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                </div>
                <p className="text-[13px] text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                  {p.summary}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Learn Page Modal */}
      {editingLearn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit learn page"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingLearn(null);
          }}
          className="klba-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          <Card className="klba-pop-enter w-full max-w-xl space-y-4 max-h-[90vh] overflow-y-auto shadow-[var(--shadow-md)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <h2 className="klba-section-heading">Edit Learn Page</h2>
                <p className="text-[12.5px] text-[var(--text-muted)]">{editingLearn.breedName}</p>
              </div>
              <button
                type="button"
                aria-label="Close learn modal"
                onClick={() => setEditingLearn(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-zebra)] transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editingLearn.title.trim() || !editingLearn.summary.trim()) {
                  onShowToast('error', 'Title and summary are required.');
                  return;
                }
                setLearnBusy(true);
                try {
                  await foundationApi.updateLearnPage(editingLearn.id, {
                    title: editingLearn.title.trim(),
                    summary: editingLearn.summary.trim(),
                    gradingNotes: editingLearn.gradingNotes,
                    upgradePath: editingLearn.upgradePath,
                    verificationSteps: editingLearn.verificationSteps,
                    inspectorChecklist: editingLearn.inspectorChecklist,
                    imageUrl: editingLearn.imageUrl,
                  });
                  onShowToast('success', 'Learn page saved with old/new history.');
                  setEditingLearn(null);
                  await onRefresh();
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
                required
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
                required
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
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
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
