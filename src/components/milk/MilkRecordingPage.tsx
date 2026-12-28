import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Flag,
  FlaskConical,
  Milk,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type MilkOverviewAnimal,
  type MilkOverviewResponse,
} from '../../lib/foundationApi';
import {
  MAX_MILK_YIELD_LITRES,
  applyFixedTwoDecimalMilkInput,
  calculateLabComponentKgs,
  formatMilkYield,
} from '../../domain/validation';
import type { LabTestDay, LactationStartCode, MilkEntry, User } from '../../domain/types';

interface MilkRecordingPageProps {
  currentUser: User;
  onOpenAnimal: (animalId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

type MilkTab = 'entries' | 'charts' | 'lactations' | 'lab';

interface LabRowDraft {
  animalId: string;
  amYield: string;
  pmYield: string;
  daysYield: string;
  fatPercent: string;
  proteinPercent: string;
  cellCount: string;
  lactose: string;
  sampleNumber: string;
  testGroup: string;
}

function userSpecs(user: User): string[] {
  const list =
    user.specializations && user.specializations.length > 0
      ? user.specializations
      : user.specialization
      ? [user.specialization]
      : [];
  return list.map((s) => (s === 'lab' ? 'lab_staff' : s));
}

export function MilkRecordingPage({
  currentUser,
  onOpenAnimal,
  onShowToast,
}: MilkRecordingPageProps) {
  const isFarmer = currentUser.role === 'farmer';
  const specs = userSpecs(currentUser);
  const isLab = currentUser.role === 'ceo' || specs.includes('lab_staff');
  const isRecorder =
    currentUser.role === 'ceo' ||
    specs.includes('milk_recorder') ||
    specs.includes('recording_officer');
  const isStaffOrCeo = currentUser.role === 'staff' || currentUser.role === 'ceo';

  const [tab, setTab] = useState<MilkTab>(
    !isFarmer && isLab && !specs.includes('milk_recorder') ? 'lab' : 'entries'
  );
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<MilkOverviewResponse | null>(null);

  // Farmer / Staff new entry form
  const [entryAnimalId, setEntryAnimalId] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [morningYield, setMorningYield] = useState('');
  const [eveningYield, setEveningYield] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Chart animal selector
  const [chartAnimalId, setChartAnimalId] = useState('');

  // Filter for staff verification list
  const [entryFilter, setEntryFilter] = useState<'all' | 'unverified' | 'flagged'>('all');

  // Edit milk entry modal (reason required)
  const [editTarget, setEditTarget] = useState<MilkEntry | null>(null);
  const [editMorning, setEditMorning] = useState('');
  const [editEvening, setEditEvening] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  // Flag modal
  const [flagTarget, setFlagTarget] = useState<MilkEntry | null>(null);
  const [flagReason, setFlagReason] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);

  // New lactation form (staff/CEO)
  const [lacAnimalId, setLacAnimalId] = useState('');
  const [lacDate, setLacDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lacStartCode, setLacStartCode] = useState<LactationStartCode>('calving');
  const [lacHerd, setLacHerd] = useState('');
  const [lacBusy, setLacBusy] = useState(false);

  // Lab test day batch form
  const [tdFarmId, setTdFarmId] = useState('');
  const [tdDate, setTdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tdType, setTdType] = useState<LabTestDay['type']>('official');
  const [labRows, setLabRows] = useState<LabRowDraft[]>([]);
  const [labBusy, setLabBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foundationApi.getMilkOverview();
      setOverview(res);
      if (res.eligibleAnimals.length > 0 && !entryAnimalId) {
        setEntryAnimalId(res.eligibleAnimals[0].id);
      }
      if (res.dairyAnimals.length > 0 && !chartAnimalId) {
        setChartAnimalId(res.dairyAnimals[0].id);
      }
      if (res.dairyFarms.length > 0 && !tdFarmId) {
        setTdFarmId(res.dairyFarms[0].id);
      }
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load milk records.');
    } finally {
      setLoading(false);
    }
  }, [entryAnimalId, chartAnimalId, tdFarmId, onShowToast]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animalById = useMemo(() => {
    const map = new Map<string, MilkOverviewAnimal>();
    for (const a of overview?.dairyAnimals ?? []) map.set(a.id, a);
    return map;
  }, [overview]);

  const morningNum = Number(morningYield);
  const eveningNum = Number(eveningYield);
  const highMorningWarn =
    morningYield !== '' &&
    Number.isFinite(morningNum) &&
    morningNum > 40 &&
    morningNum <= MAX_MILK_YIELD_LITRES;
  const highEveningWarn =
    eveningYield !== '' &&
    Number.isFinite(eveningNum) &&
    eveningNum > 40 &&
    eveningNum <= MAX_MILK_YIELD_LITRES;
  const previewTotalYield =
    (morningYield !== '' && Number.isFinite(morningNum) ? morningNum : 0) +
    (eveningYield !== '' && Number.isFinite(eveningNum) ? eveningNum : 0);

  const selectedEntryAnimal = entryAnimalId ? animalById.get(entryAnimalId) : undefined;

  const filteredEntries = useMemo(() => {
    const all = overview?.milkEntries ?? [];
    if (entryFilter === 'unverified') return all.filter((e) => !e.verified);
    if (entryFilter === 'flagged') return all.filter((e) => e.flagged);
    return all;
  }, [overview, entryFilter]);

  const chartAnimal = chartAnimalId ? animalById.get(chartAnimalId) : undefined;
  const chartData = useMemo(() => {
    if (!chartAnimalId) return [];
    return (overview?.milkEntries ?? [])
      .filter((m) => m.animalId === chartAnimalId)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({
        date: m.date,
        totalYield: m.totalYield,
        morning: m.morningYield,
        evening: m.eveningYield,
      }));
  }, [overview, chartAnimalId]);

  const tdFarmAnimals = useMemo(() => {
    if (!tdFarmId) return [];
    return (overview?.dairyAnimals ?? []).filter((a) => a.farmId === tdFarmId && a.activeLactation);
  }, [overview, tdFarmId]);

  useEffect(() => {
    if (tdFarmAnimals.length > 0 && labRows.every((r) => !tdFarmAnimals.some((a) => a.id === r.animalId))) {
      setLabRows([
        {
          animalId: tdFarmAnimals[0].id,
          amYield: '',
          pmYield: '',
          daysYield: '',
          fatPercent: '',
          proteinPercent: '',
          cellCount: '',
          lactose: '',
          sampleNumber: `SMP-${tdDate.replace(/-/g, '')}-01`,
          testGroup: 'Group A',
        },
      ]);
    }
  }, [tdFarmAnimals, tdDate, labRows]);

  const handleSaveEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!entryAnimalId) {
      onShowToast('error', 'Select an eligible dairy animal first.');
      return;
    }
    setSavingEntry(true);
    try {
      const res = await foundationApi.addMilkEntry({
        animalId: entryAnimalId,
        date: entryDate,
        morningYield,
        eveningYield,
        notes: entryNotes,
      });
      setMorningYield('');
      setEveningYield('');
      setEntryNotes('');
      const warnSuffix =
        res.warnings && res.warnings.length > 0 ? ` Warning: ${res.warnings.join(' ')}` : '';
      const alertSuffix = res.abnormalAlert ? ' Technical staff notified of abnormal yield.' : '';
      onShowToast(
        res.abnormalAlert || (res.warnings?.length ?? 0) > 0 ? 'info' : 'success',
        `Milk record saved (${res.entry.totalYield.toFixed(2)} L).${warnSuffix}${alertSuffix}`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Milk entry rejected.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleVerify = async (entry: MilkEntry) => {
    try {
      await foundationApi.verifyMilkEntry(entry.id);
      onShowToast('success', `Entry on ${entry.date} verified.`);
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not verify entry.');
    }
  };

  const openEditModal = (entry: MilkEntry) => {
    setEditTarget(entry);
    setEditMorning(formatMilkYield(entry.morningYield));
    setEditEvening(formatMilkYield(entry.eveningYield));
    setEditDate(entry.date);
    setEditNotes(entry.notes);
    setEditReason('');
  };

  const handleConfirmEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editReason.trim()) {
      onShowToast('error', 'Enter a reason for editing this milk entry.');
      return;
    }
    setEditBusy(true);
    try {
      await foundationApi.editMilkEntry(editTarget.id, {
        morningYield: Number(editMorning),
        eveningYield: Number(editEvening),
        date: editDate,
        notes: editNotes,
        reason: editReason.trim(),
      });
      setEditTarget(null);
      onShowToast('success', 'Milk entry updated with reason logged.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Edit failed.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmFlag = async (e: FormEvent) => {
    e.preventDefault();
    if (!flagTarget) return;
    setFlagBusy(true);
    try {
      await foundationApi.flagMilkEntry(
        flagTarget.id,
        flagReason.trim() || 'Requires milk recorder follow-up.'
      );
      setFlagTarget(null);
      setFlagReason('');
      onShowToast('info', 'Milk entry flagged for follow-up.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not flag entry.');
    } finally {
      setFlagBusy(false);
    }
  };

  const handleOpenLactation = async (e: FormEvent) => {
    e.preventDefault();
    if (!lacAnimalId) {
      onShowToast('error', 'Select a verified female dairy animal.');
      return;
    }
    setLacBusy(true);
    try {
      const res = await foundationApi.openLactation({
        animalId: lacAnimalId,
        calvingDate: lacDate,
        startCode: lacStartCode,
        calvingHerd: lacHerd.trim() || undefined,
      });
      setLacHerd('');
      onShowToast(
        'success',
        `Lactation #${res.lactation.lactationNumber} opened (${res.lactation.startCode}).`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not open lactation.');
    } finally {
      setLacBusy(false);
    }
  };

  const handleSaveTestDay = async (e: FormEvent) => {
    e.preventDefault();
    if (!tdFarmId || labRows.length === 0) {
      onShowToast('error', 'Choose a dairy herd and add at least one animal result.');
      return;
    }
    setLabBusy(true);
    try {
      const res = await foundationApi.recordLabTestDay({
        farmId: tdFarmId,
        date: tdDate,
        type: tdType,
        results: labRows.map((r) => ({
          animalId: r.animalId,
          amYield: Number(r.amYield || 0),
          pmYield: Number(r.pmYield || 0),
          daysYield: r.daysYield !== '' ? Number(r.daysYield) : undefined,
          fatPercent: Number(r.fatPercent),
          proteinPercent: Number(r.proteinPercent),
          cellCount: Number(r.cellCount),
          lactose: Number(r.lactose),
          sampleNumber: r.sampleNumber.trim(),
          testGroup: r.testGroup.trim() || undefined,
        })),
      });
      onShowToast(
        'success',
        `Saved test day ${res.testDay.date} for ${res.updatedEntries.length} animal(s) with auto-calculated fat kg & protein kg.`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Test day submission failed.');
    } finally {
      setLabBusy(false);
    }
  };

  if (loading && !overview) return <SkeletonTable rows={6} />;

  if (isFarmer && overview && !overview.hasDairyAnimals) {
    return (
      <Card className="p-8 text-center space-y-2">
        <Milk className="w-10 h-10 mx-auto text-[var(--text-muted)]" />
        <h1 className="klba-page-title">Milk Recording Unavailable</h1>
        <p className="text-[14px] text-[var(--text-muted)]">
          Milk recording is only shown for farms with dairy or dual-purpose animals. Beef-only
          animals never appear in milk recording.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="klba-page-title">Milk Recording &amp; Lab Testing</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Dairy &amp; dual-purpose animals only. Beef animals are excluded across all milk
            screens.
          </p>
        </div>
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--line)]">
          {(
            [
              { id: 'entries' as const, label: 'Milk Entries' },
              { id: 'charts' as const, label: 'Yield Chart & Certs' },
              ...(isStaffOrCeo ? [{ id: 'lactations' as const, label: 'Lactations' }] : []),
              ...(isLab || isStaffOrCeo
                ? [{ id: 'lab' as const, label: 'Lab Test Days', icon: FlaskConical }]
                : []),
            ] as Array<{ id: MilkTab; label: string; icon?: typeof FlaskConical }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-lg text-[13.5px] font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MILK ENTRIES */}
      {tab === 'entries' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {(isFarmer || isRecorder || currentUser.role === 'ceo') && (
            <Card className="p-5 space-y-4">
              <h2 className="klba-section-heading">Log Daily Milk Record</h2>
              {(overview?.eligibleAnimals.length ?? 0) === 0 ? (
                <p className="text-[14px] text-[var(--text-muted)]">
                  No eligible animals found. An animal must be verified (K number), female, dairy or
                  dual-purpose breed, and have an active lactation.
                </p>
              ) : (
                <form onSubmit={handleSaveEntry} className="space-y-3.5">
                  <SelectField
                    id="milk-animal"
                    label="Eligible dairy animal"
                    required
                    value={entryAnimalId}
                    onChange={(e) => setEntryAnimalId(e.target.value)}
                  >
                    {(overview?.eligibleAnimals ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.kNumber}) — {a.breedName}
                      </option>
                    ))}
                  </SelectField>
                  {selectedEntryAnimal?.activeLactation && (
                    <p className="text-[12px] text-[var(--text-muted)] bg-[var(--bg-zebra)] border border-[var(--line)] rounded-lg px-3 py-2">
                      Active Lactation #{selectedEntryAnimal.activeLactation.lactationNumber} ·
                      Started{' '}
                      <strong>{selectedEntryAnimal.activeLactation.calvingDate}</strong> (dates
                      before this are blocked)
                    </p>
                  )}
                  <TextField
                    id="milk-date"
                    label="Milking date"
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    min={selectedEntryAnimal?.activeLactation?.calvingDate}
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <TextField
                      id="milk-am"
                      label="Morning AM (L)"
                      type="text"
                      inputMode="numeric"
                      required
                      value={morningYield}
                      onChange={(e) =>
                        setMorningYield(applyFixedTwoDecimalMilkInput(e.target.value, morningYield))
                      }
                      placeholder="0.00"
                      className="tabular-nums font-mono"
                    />
                    <TextField
                      id="milk-pm"
                      label="Evening PM (L)"
                      type="text"
                      inputMode="numeric"
                      required
                      value={eveningYield}
                      onChange={(e) =>
                        setEveningYield(applyFixedTwoDecimalMilkInput(e.target.value, eveningYield))
                      }
                      placeholder="0.00"
                      className="tabular-nums font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                    <span>Digits auto-format to 2 decimals (max 10000 = 100.00 L)</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                      Total: {previewTotalYield.toFixed(2)} L
                    </span>
                  </div>
                  {(highMorningWarn || highEveningWarn) && (
                    <div className="rounded-lg border border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] px-3 py-2 text-[12px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Yield above 40.00 litres per milking is unusually high. Please double-check
                        before saving.
                      </span>
                    </div>
                  )}
                  <TextAreaField
                    id="milk-notes"
                    label="Notes (optional)"
                    rows={2}
                    value={entryNotes}
                    onChange={(e) => setEntryNotes(e.target.value)}
                    placeholder="Feed change, health observation..."
                  />
                  <Button type="submit" variant="primary" className="w-full" disabled={savingEntry}>
                    <Plus className="w-4 h-4" />
                    {savingEntry ? 'Saving...' : 'Save milk record'}
                  </Button>
                  {isFarmer && (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Saved as source: <strong>farmer</strong> (unverified until confirmed by your
                      regional milk recorder).
                    </p>
                  )}
                </form>
              )}
            </Card>
          )}

          <Card
            className={`${
              isFarmer || isRecorder || currentUser.role === 'ceo' ? 'lg:col-span-2' : 'lg:col-span-3'
            } p-5 space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="klba-section-heading">
                Milk Records ({filteredEntries.length})
              </h2>
              <div className="flex gap-2">
                <Button
                  variant={entryFilter === 'all' ? 'primary' : 'secondary'}
                  onClick={() => setEntryFilter('all')}
                >
                  All
                </Button>
                <Button
                  variant={entryFilter === 'unverified' ? 'primary' : 'secondary'}
                  onClick={() => setEntryFilter('unverified')}
                >
                  Unverified
                </Button>
                <Button
                  variant={entryFilter === 'flagged' ? 'primary' : 'secondary'}
                  onClick={() => setEntryFilter('flagged')}
                >
                  Flagged
                </Button>
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <EmptyState
                message="No milk entries match this filter."
                actionLabel="Show all"
                onAction={() => setEntryFilter('all')}
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full border-collapse text-[13px] text-left">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Date</th>
                      <th className="px-3 py-2.5 font-bold">Animal</th>
                      <th className="px-3 py-2.5 font-bold">AM / PM / Total</th>
                      <th className="px-3 py-2.5 font-bold">Source</th>
                      <th className="px-3 py-2.5 font-bold">Status</th>
                      {isStaffOrCeo && <th className="px-3 py-2.5 font-bold text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((m, idx) => {
                      const a = animalById.get(m.animalId);
                      return (
                        <tr
                          key={m.id}
                          className={`border-b border-[var(--line)] last:border-b-0 ${
                            idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                          }`}
                        >
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{m.date}</td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => onOpenAnimal(m.animalId)}
                              className="font-bold text-[var(--text-link)] hover:underline"
                            >
                              {a?.name || m.animalId}
                            </button>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {a?.kNumber} · {a?.county}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                            {m.morningYield.toFixed(2)} + {m.eveningYield.toFixed(2)} ={' '}
                            <strong>{m.totalYield.toFixed(2)} L</strong>
                            {m.warning && (
                              <div className="text-[11px] text-[#8A4F00]">{m.warning}</div>
                            )}
                            {m.labResult && (
                              <div className="text-[11px] text-[#24520E]">
                                Lab: Fat {m.labResult.fatPercent}% ({m.labResult.fatKg ?? '—'} kg) ·
                                Prot {m.labResult.proteinPercent}% ({m.labResult.proteinKg ?? '—'}{' '}
                                kg)
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {m.source === 'farmer_reported' ? 'Farmer' : 'Recorder'}
                            {m.editReason && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                Edited: {m.editReason}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {m.flagged ? (
                              <StatusChip status="error" label="Flagged" />
                            ) : m.verified ? (
                              <StatusChip status="verified" label="Verified" />
                            ) : (
                              <StatusChip status="pending" label="Unverified" />
                            )}
                            {m.flagReason && (
                              <div className="text-[11px] text-[var(--status-error-fg)] mt-0.5">
                                {m.flagReason}
                              </div>
                            )}
                          </td>
                          {isStaffOrCeo && (
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex gap-1.5">
                                {!m.verified && (
                                  <Button
                                    variant="primary"
                                    onClick={() => handleVerify(m)}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Verify
                                  </Button>
                                )}
                                <Button
                                  variant="secondary"
                                  onClick={() => openEditModal(m)}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => {
                                    setFlagTarget(m);
                                    setFlagReason(m.flagReason || '');
                                  }}
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                  Flag
                                </Button>
                              </div>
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
      )}

      {/* TAB 2: FARMER YIELD CHART & LACTATION CERT */}
      {tab === 'charts' && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-full max-w-sm">
                <SelectField
                  id="chart-animal"
                  label="Select dairy animal"
                  value={chartAnimalId}
                  onChange={(e) => setChartAnimalId(e.target.value)}
                >
                  {(overview?.dairyAnimals ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.kNumber || a.tempRef}) — {a.breedName}
                    </option>
                  ))}
                </SelectField>
              </div>
              {chartAnimal?.lactationCert && (
                <Button
                  variant="primary"
                  onClick={() =>
                    foundationApi
                      .downloadCertificatePdf(
                        chartAnimal.lactationCert!.id,
                        `${chartAnimal.lactationCert!.certNumber}.pdf`,
                        'download'
                      )
                      .then(() =>
                        onShowToast(
                          'success',
                          `Downloaded ${chartAnimal.lactationCert!.certNumber}.pdf`
                        )
                      )
                      .catch((err) => onShowToast('error', err.message))
                  }
                >
                  <Download className="w-4 h-4" />
                  Download {chartAnimal.lactationCert.certNumber}
                </Button>
              )}
            </div>

            {chartAnimal && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[14px]">
                <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3">
                  <div className="text-[12px] text-[var(--text-muted)] font-bold uppercase">
                    Active Lactation
                  </div>
                  <div className="font-bold mt-1">
                    {chartAnimal.activeLactation
                      ? `#${chartAnimal.activeLactation.lactationNumber} (Started ${chartAnimal.activeLactation.calvingDate})`
                      : 'Dry / No active lactation'}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3">
                  <div className="text-[12px] text-[var(--text-muted)] font-bold uppercase">
                    Verified Milk Records
                  </div>
                  <div className="font-bold mt-1">
                    {chartAnimal.verifiedMilkCount} / {overview?.minLactationVerifiedRecords ?? 5}{' '}
                    for Lactation Certificate
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3">
                  <div className="text-[12px] text-[var(--text-muted)] font-bold uppercase">
                    Certificate Status
                  </div>
                  <div className="font-bold mt-1">
                    {chartAnimal.lactationCert
                      ? `${chartAnimal.lactationCert.certNumber} issued`
                      : chartAnimal.verifiedMilkCount >= (overview?.minLactationVerifiedRecords ?? 5)
                      ? 'Eligible — ready for staff issue'
                      : 'Needs more verified records'}
                  </div>
                </div>
              </div>
            )}

            {chartData.length === 0 ? (
              <EmptyState
                message="No milk entries logged yet for this animal."
                actionLabel="Log milk entry"
                onAction={() => setTab('entries')}
              />
            ) : (
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E7DC" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis unit=" L" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="totalYield"
                      name="Total Yield (L)"
                      stroke="#3E7D1F"
                      fill="#DCEFD0"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: LACTATIONS MANAGEMENT */}
      {tab === 'lactations' && isStaffOrCeo && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-5 space-y-4">
            <h2 className="klba-section-heading">Open Lactation (Calving)</h2>
            <form onSubmit={handleOpenLactation} className="space-y-3.5">
              <SelectField
                id="lac-animal"
                label="Verified female dairy animal"
                required
                value={lacAnimalId}
                onChange={(e) => setLacAnimalId(e.target.value)}
              >
                <option value="">Choose animal…</option>
                {(overview?.dairyAnimals ?? [])
                  .filter((a) => a.sex === 'female' && a.status === 'verified')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.kNumber}) — {a.herdNumber}
                    </option>
                  ))}
              </SelectField>
              <TextField
                id="lac-date"
                label="Start / Calving date"
                type="date"
                required
                value={lacDate}
                onChange={(e) => setLacDate(e.target.value)}
              />
              <SelectField
                id="lac-start-code"
                label="Start code"
                value={lacStartCode}
                onChange={(e) => setLacStartCode(e.target.value as LactationStartCode)}
              >
                <option value="calving">Calving</option>
                <option value="abortion">Abortion</option>
                <option value="other">Other</option>
              </SelectField>
              <TextField
                id="lac-herd"
                label="Calving herd (optional)"
                value={lacHerd}
                onChange={(e) => setLacHerd(e.target.value)}
                placeholder="Defaults to animal herd number"
              />
              <Button type="submit" variant="primary" className="w-full" disabled={lacBusy}>
                {lacBusy ? 'Opening...' : 'Open lactation'}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 p-5 space-y-4">
            <h2 className="klba-section-heading">Dairy Herd Lactations</h2>
            <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
              <table className="w-full border-collapse text-[13px] text-left">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2 font-bold">Animal</th>
                    <th className="px-3 py-2 font-bold">Lac #</th>
                    <th className="px-3 py-2 font-bold">Start Date / Code</th>
                    <th className="px-3 py-2 font-bold">Herd</th>
                    <th className="px-3 py-2 font-bold">Status</th>
                    <th className="px-3 py-2 font-bold">End / Term Code</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.dairyAnimals ?? [])
                    .flatMap((a) => a.lactations.map((lac) => ({ a, lac })))
                    .map(({ a, lac }, i) => (
                      <tr
                        key={lac.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          i % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                        }`}
                      >
                        <td className="px-3 py-2">
                          <KNumberTag value={a.kNumber || a.tempRef} />{' '}
                          <span className="font-bold">{a.name}</span>
                        </td>
                        <td className="px-3 py-2 font-bold">#{lac.lactationNumber}</td>
                        <td className="px-3 py-2">
                          {lac.calvingDate} · <span className="capitalize">{lac.startCode || 'calving'}</span>
                        </td>
                        <td className="px-3 py-2">{lac.calvingHerd || a.herdNumber}</td>
                        <td className="px-3 py-2">
                          <StatusChip
                            status={lac.status === 'active' ? 'verified' : 'locked'}
                            label={lac.status}
                          />
                        </td>
                        <td className="px-3 py-2 text-[var(--text-muted)]">
                          {lac.endDate ? `${lac.endDate} (${lac.terminationCode || 'ended'})` : '—'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: LAB TEST DAYS */}
      {tab === 'lab' && (isLab || isStaffOrCeo) && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <h2 className="klba-section-heading">Record Lab Test Day Results</h2>
            <form onSubmit={handleSaveTestDay} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <SelectField
                  id="td-farm"
                  label="Dairy herd / farm"
                  value={tdFarmId}
                  onChange={(e) => setTdFarmId(e.target.value)}
                >
                  {(overview?.dairyFarms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.herdNumber || f.county})
                    </option>
                  ))}
                </SelectField>
                <TextField
                  id="td-date"
                  label="Test day date"
                  type="date"
                  required
                  value={tdDate}
                  onChange={(e) => setTdDate(e.target.value)}
                />
                <SelectField
                  id="td-type"
                  label="Test day type"
                  value={tdType}
                  onChange={(e) => setTdType(e.target.value as LabTestDay['type'])}
                >
                  <option value="official">Official</option>
                  <option value="owner_sampler">Owner Sampler</option>
                  <option value="check">Check Test</option>
                  <option value="other">Other</option>
                </SelectField>
              </div>

              {tdFarmAnimals.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  No animals with an active lactation found in this dairy herd.
                </p>
              ) : (
                <div className="space-y-3">
                  {labRows.map((row, idx) => {
                    const am = Number(row.amYield || 0);
                    const pm = Number(row.pmYield || 0);
                    const daysY =
                      row.daysYield !== '' ? Number(row.daysYield) : Math.round((am + pm) * 100) / 100;
                    const { fatKg, proteinKg } = calculateLabComponentKgs(
                      daysY,
                      Number(row.fatPercent || 0),
                      Number(row.proteinPercent || 0)
                    );
                    const updateRow = (patch: Partial<LabRowDraft>) =>
                      setLabRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                      );
                    return (
                      <div
                        key={idx}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="w-full max-w-xs">
                            <SelectField
                              id={`lr-animal-${idx}`}
                              label="Animal"
                              value={row.animalId}
                              onChange={(e) => updateRow({ animalId: e.target.value })}
                            >
                              {tdFarmAnimals.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.kNumber})
                                </option>
                              ))}
                            </SelectField>
                          </div>
                          <div className="text-[13px] font-bold text-[#24520E]">
                            Auto Fat: {fatKg.toFixed(3)} kg · Auto Protein:{' '}
                            {proteinKg.toFixed(3)} kg
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                          <TextField
                            id={`lr-am-${idx}`}
                            label="AM Yield (L)"
                            type="text"
                            inputMode="numeric"
                            placeholder="0.00"
                            value={row.amYield}
                            onChange={(e) =>
                              updateRow({
                                amYield: applyFixedTwoDecimalMilkInput(e.target.value, row.amYield),
                              })
                            }
                            className="tabular-nums font-mono"
                            required
                          />
                          <TextField
                            id={`lr-pm-${idx}`}
                            label="PM Yield (L)"
                            type="text"
                            inputMode="numeric"
                            placeholder="0.00"
                            value={row.pmYield}
                            onChange={(e) =>
                              updateRow({
                                pmYield: applyFixedTwoDecimalMilkInput(e.target.value, row.pmYield),
                              })
                            }
                            className="tabular-nums font-mono"
                            required
                          />
                          <TextField
                            id={`lr-day-${idx}`}
                            label="Days Yield (auto)"
                            type="number"
                            step="0.01"
                            value={row.daysYield}
                            onChange={(e) => updateRow({ daysYield: e.target.value })}
                            placeholder={daysY.toFixed(2)}
                          />
                          <TextField
                            id={`lr-fat-${idx}`}
                            label="Fat %"
                            type="number"
                            step="0.01"
                            value={row.fatPercent}
                            onChange={(e) => updateRow({ fatPercent: e.target.value })}
                            required
                          />
                          <TextField
                            id={`lr-prot-${idx}`}
                            label="Protein %"
                            type="number"
                            step="0.01"
                            value={row.proteinPercent}
                            onChange={(e) => updateRow({ proteinPercent: e.target.value })}
                            required
                          />
                          <TextField
                            id={`lr-scc-${idx}`}
                            label="Cell count"
                            type="number"
                            value={row.cellCount}
                            onChange={(e) => updateRow({ cellCount: e.target.value })}
                            required
                          />
                          <TextField
                            id={`lr-lac-${idx}`}
                            label="Lactose %"
                            type="number"
                            step="0.01"
                            value={row.lactose}
                            onChange={(e) => updateRow({ lactose: e.target.value })}
                            required
                          />
                          <TextField
                            id={`lr-smp-${idx}`}
                            label="Sample No."
                            value={row.sampleNumber}
                            onChange={(e) => updateRow({ sampleNumber: e.target.value })}
                            required
                          />
                          <TextField
                            id={`lr-grp-${idx}`}
                            label="Test group"
                            value={row.testGroup}
                            onChange={(e) => updateRow({ testGroup: e.target.value })}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setLabRows((prev) => [
                          ...prev,
                          {
                            animalId: tdFarmAnimals[0].id,
                            amYield: '',
                            pmYield: '',
                            daysYield: '',
                            fatPercent: '',
                            proteinPercent: '',
                            cellCount: '',
                            lactose: '',
                            sampleNumber: `SMP-${tdDate.replace(/-/g, '')}-${String(
                              prev.length + 1
                            ).padStart(2, '0')}`,
                            testGroup: 'Group A',
                          },
                        ])
                      }
                    >
                      <Plus className="w-4 h-4" />
                      Add animal row
                    </Button>
                    <Button type="submit" variant="primary" disabled={labBusy}>
                      {labBusy ? 'Saving test day...' : 'Save test day results'}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </Card>

          {(overview?.labTestDays.length ?? 0) > 0 && (
            <Card className="p-5 space-y-3">
              <h2 className="klba-section-heading">Recorded Test Days</h2>
              <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
                <table className="w-full border-collapse text-[13px] text-left">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Date</th>
                      <th className="px-3 py-2 font-bold">Herd</th>
                      <th className="px-3 py-2 font-bold">Type</th>
                      <th className="px-3 py-2 font-bold">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview!.labTestDays.map((td, idx) => (
                      <tr
                        key={td.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                        }`}
                      >
                        <td className="px-3 py-2">{td.date}</td>
                        <td className="px-3 py-2 font-mono">{td.herdNumber}</td>
                        <td className="px-3 py-2 capitalize">{td.type.replace('_', ' ')}</td>
                        <td className="px-3 py-2">{td.recordedByName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Edit Milk Entry Modal (reason required) */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Edit Milk Entry</h2>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close"
                className="p-2 rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmEdit} className="space-y-3">
              <TextField
                id="em-date"
                label="Date"
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  id="em-am"
                  label="Morning AM (L)"
                  type="text"
                  inputMode="numeric"
                  placeholder="0.00"
                  value={editMorning}
                  onChange={(e) =>
                    setEditMorning(applyFixedTwoDecimalMilkInput(e.target.value, editMorning))
                  }
                  className="tabular-nums font-mono"
                  required
                />
                <TextField
                  id="em-pm"
                  label="Evening PM (L)"
                  type="text"
                  inputMode="numeric"
                  placeholder="0.00"
                  value={editEvening}
                  onChange={(e) =>
                    setEditEvening(applyFixedTwoDecimalMilkInput(e.target.value, editEvening))
                  }
                  className="tabular-nums font-mono"
                  required
                />
              </div>
              <p className="text-[12px] text-[var(--text-muted)]">
                Digits auto-format to 2 decimals (max 10000 = 100.00 L).
              </p>
              <TextAreaField
                id="em-reason"
                label="Reason for edit (required)"
                rows={2}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                required
                placeholder="e.g. Verified against parlour sheet"
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={editBusy}>
                  {editBusy ? 'Saving...' : 'Save edit'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Flag Modal */}
      {flagTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Flag Milk Entry</h2>
              <button
                type="button"
                onClick={() => setFlagTarget(null)}
                aria-label="Close"
                className="p-2 rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmFlag} className="space-y-3">
              <TextAreaField
                id="fl-reason"
                label="Flag reason"
                rows={3}
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                placeholder="Explain discrepancy for follow-up..."
                required
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setFlagTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={flagBusy}>
                  {flagBusy ? 'Flagging...' : 'Confirm flag'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
