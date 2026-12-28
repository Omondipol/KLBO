import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Hash, Save, Trash2, AlertTriangle } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SkeletonCard,
  StatusChip,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type NumberingSettingsResponse,
} from '../../lib/foundationApi';
import type { AnimalClass, CorrectionRequest, User } from '../../domain/types';

const CLASSES: AnimalClass[] = ['Pedigree', 'Purebred', 'Foundation', 'Pool'];

export function NumberingSettingsPage({
  currentUser,
  onNavigateHome,
  onOpenAnimal,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenAnimal: (animalId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const canEditTemplates = currentUser.role === 'it_admin' || currentUser.role === 'ceo';
  const canSeeCorrections = currentUser.role === 'ceo' || currentUser.role === 'it_admin';
  const canRemoveCorrections = currentUser.role === 'ceo';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<NumberingSettingsResponse | null>(null);
  const [kPrefix, setKPrefix] = useState('K');
  const [kStartOffset, setKStartOffset] = useState('0');
  const [volume, setVolume] = useState('85');
  const [templates, setTemplates] = useState<Record<AnimalClass, string>>({
    Pedigree: '{seq}.{volumeRoman}',
    Purebred: 'PB/{seq}',
    Foundation: '',
    Pool: 'PL/{seq}',
  });
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const settingsRes = await foundationApi.getNumberingSettings();
      setData(settingsRes);
      setKPrefix(settingsRes.kNumberPrefix);
      setKStartOffset(String(settingsRes.kNumberStartOffset));
      setVolume(String(settingsRes.herdBookVolume));
      setTemplates({ ...settingsRes.herdBookTemplates });
      if (canSeeCorrections) {
        const corRes = await foundationApi.listAllCorrectionRequests();
        setCorrections(corRes.correctionRequests);
      }
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load numbering settings.');
    } finally {
      setLoading(false);
    }
  }, [canSeeCorrections, onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Parameters<typeof foundationApi.updateNumberingSettings>[0] = {
        kNumberStartOffset: Number(kStartOffset) || 0,
      };
      if (canEditTemplates) {
        payload.kNumberPrefix = kPrefix.trim() || 'K';
        payload.herdBookVolume = Number(volume) || 85;
        payload.herdBookTemplates = templates;
      }
      await foundationApi.updateNumberingSettings(payload);
      onShowToast('success', 'Numbering settings saved.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCorrection = async (id: string) => {
    setRemovingId(id);
    try {
      await foundationApi.removeCorrectionRequest(id);
      setCorrections((prev) => prev.filter((c) => c.id !== id));
      onShowToast('success', 'Correction request removed.');
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not remove request.');
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) return <SkeletonCard />;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Numbers & Formats' },
          ]}
        />
        <h1 className="klba-page-title">Automatic Numbers &amp; Herd Book Formats</h1>
        <p className="text-[15px] text-[var(--text-muted)]">
          K numbers and herd book numbers are issued automatically inside a single locked transaction at verification. They are never reused or edited directly.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading flex items-center gap-2">
              <Hash className="w-5 h-5 text-[var(--maroon)]" aria-hidden="true" />
              K Number Sequence
            </h2>
            {data && (
              <StatusChip
                status="verified"
                label={`Next K Number: ${data.nextKNumberPreview}`}
              />
            )}
          </div>
          <p className="text-[14px] text-[var(--text-muted)]">
            Format: Letter prefix + 2-digit year + 6-digit sequence (e.g. <strong className="font-mono">K26003777</strong>). Set the starting number below to continue from the old database (default 0).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TextField
              id="k-start-offset"
              label="Start Counter From (Legacy DB Offset)"
              type="number"
              min={0}
              max={999999}
              value={kStartOffset}
              onChange={(e) => setKStartOffset(e.target.value)}
            />
            <TextField
              id="k-prefix"
              label="Letter Prefix"
              disabled={!canEditTemplates}
              maxLength={3}
              value={kPrefix}
              onChange={(e) => setKPrefix(e.target.value.toUpperCase())}
            />
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--bg-zebra)] p-3 flex flex-col justify-center">
              <span className="text-[12px] font-bold uppercase text-[var(--text-muted)]">
                Current Counter
              </span>
              <span className="font-mono text-[20px] font-bold tabular-nums">
                {data?.currentKNumberSeq ?? 0}
              </span>
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading">Herd Book Format Templates (Per Class)</h2>
            {!canEditTemplates && (
              <StatusChip status="locked" label="IT Admin / CEO only" />
            )}
          </div>
          <p className="text-[14px] text-[var(--text-muted)]">
            Supported tokens: <code className="font-mono">{'{seq}'}</code>,{' '}
            <code className="font-mono">{'{volumeRoman}'}</code>,{' '}
            <code className="font-mono">{'{roman}'}</code>,{' '}
            <code className="font-mono">{'{year}'}</code>,{' '}
            <code className="font-mono">{'{yy}'}</code>,{' '}
            <code className="font-mono">{'{breed}'}</code>. Leave Foundation blank until the society specifies its format.
          </p>

          <div className="max-w-xs">
            <TextField
              id="hb-volume"
              label="Herd Book Volume Number (Roman numeral)"
              type="number"
              min={1}
              max={3999}
              disabled={!canEditTemplates}
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CLASSES.map((cls) => (
              <div
                key={cls}
                className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[15px]">{cls}</span>
                  <span className="text-[12px] font-mono text-[var(--text-muted)]">
                    Counter: {data?.herdBookSeqByClass[cls] ?? 0}
                  </span>
                </div>
                <TextField
                  id={`tpl-${cls}`}
                  label="Template"
                  disabled={!canEditTemplates}
                  placeholder={cls === 'Foundation' ? 'Leave blank until confirmed' : '{seq}'}
                  value={templates[cls]}
                  onChange={(e) =>
                    setTemplates((prev) => ({ ...prev, [cls]: e.target.value }))
                  }
                />
                <p className="text-[13px] text-[var(--text-muted)]">
                  Next preview:{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {data?.herdBookPreviews[cls] ?? 'Pending template'}
                  </strong>
                </p>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Numbering Settings'}
          </Button>
        </div>
      </form>

      {canSeeCorrections && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[var(--status-pending-fg)]" aria-hidden="true" />
              Correction Requests ({corrections.length})
            </h2>
          </div>
          {corrections.length === 0 ? (
            <EmptyState
              message="No correction requests yet. Requests submitted for locked K numbers or herd book numbers appear here for CEO review."
              actionLabel="Refresh"
              onAction={() => void load()}
            />
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {corrections.map((req) => (
                <div
                  key={req.id}
                  className="py-3.5 flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="space-y-1 text-[14px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAnimal(req.animalId)}
                        className="font-bold text-[var(--text-link)] hover:underline"
                      >
                        {req.animalName}
                      </button>
                      <span className="font-mono text-[13px] text-[var(--text-muted)]">
                        K: {req.currentKNumber ?? '—'} · HB: {req.currentRegNumber ?? '—'}
                      </span>
                      <StatusChip status="pending" label={req.requestedField} />
                    </div>
                    <p>{req.reason}</p>
                    {req.proposedValue && (
                      <p className="text-[13px] text-[var(--text-muted)]">
                        Proposed: <strong className="font-mono">{req.proposedValue}</strong>
                      </p>
                    )}
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Requested by {req.requestedByName} ({req.requestedByRole}) ·{' '}
                      {new Date(req.requestedAt).toLocaleString()}
                    </p>
                  </div>
                  {canRemoveCorrections && (
                    <Button
                      variant="danger"
                      className="min-h-[38px] text-[13px]"
                      disabled={removingId === req.id}
                      onClick={() => handleRemoveCorrection(req.id)}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      {removingId === req.id ? 'Removing...' : 'Remove'}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
