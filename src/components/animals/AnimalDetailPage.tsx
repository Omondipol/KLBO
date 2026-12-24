import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  FileWarning,
  Save,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  KNumberTag,
  SelectField,
  SkeletonCard,
  StatusChip,
  TextAreaField,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import { ParentPicker } from './ParentPicker';
import {
  ApiError,
  foundationApi,
  type AnimalDetailResponse,
  type ParentSummary,
} from '../../lib/foundationApi';
import { calculateAnimalClass, validateUpgrade } from '../../domain/classRules';
import type { Animal, AnimalStatus, Breed, ClassRule, User } from '../../domain/types';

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

export function AnimalDetailPage({
  animalId,
  currentUser,
  onNavigateHome,
  onBack,
  onOpenFarm,
  onOpenAnimal,
  onShowToast,
}: {
  animalId: string;
  currentUser: User;
  onNavigateHome: () => void;
  onBack: () => void;
  onOpenFarm: (farmId: string) => void;
  onOpenAnimal: (animalId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnimalDetailResponse | null>(null);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [rules, setRules] = useState<ClassRule[]>([]);

  // Draft editing state
  const [name, setName] = useState('');
  const [earTag, setEarTag] = useState('');
  const [breedId, setBreedId] = useState('');
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [birthDate, setBirthDate] = useState('');
  const [dam, setDam] = useState<ParentSummary | null>(null);
  const [sire, setSire] = useState<ParentSummary | null>(null);
  const [birthWeightKg, setBirthWeightKg] = useState('');
  const [colourMarkings, setColourMarkings] = useState('');
  const [notes, setNotes] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingDraft, setSubmittingDraft] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  // Upgrade Class modal state
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeDam, setUpgradeDam] = useState<ParentSummary | null>(null);
  const [upgradeSire, setUpgradeSire] = useState<ParentSummary | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, breedsRes, rulesRes] = await Promise.all([
        foundationApi.getAnimal(animalId),
        foundationApi.listBreeds(),
        foundationApi.listClassRules(false),
      ]);
      setData(detail);
      setBreeds(breedsRes.breeds);
      setRules(rulesRes.rules);

      const a = detail.animal;
      setName(a.name);
      setEarTag(a.earTag);
      setBreedId(a.breedId);
      setSex(a.sex);
      setBirthDate(a.birthDate);
      setDam(detail.dam);
      setSire(detail.sire);
      setBirthWeightKg(a.birthWeightKg != null ? String(a.birthWeightKg) : '');
      setColourMarkings(a.colourMarkings ?? '');
      setNotes(a.notes ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load animal record.');
    } finally {
      setLoading(false);
    }
  }, [animalId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toStub = (p: ParentSummary | null): Animal | null =>
    p
      ? {
          id: p.id,
          tempRef: '',
          kNumber: p.kNumber,
          regNumber: p.regNumber,
          farmId: '',
          name: p.name,
          earTag: p.earTag,
          breedId: p.breedId,
          sex: p.sex,
          birthDate: '',
          damId: null,
          sireId: null,
          animalClass: p.animalClass,
          ruleVersionUsed: 1,
          status: 'verified',
          verificationRoute: 'office',
          firstPaymentAmount: 0,
          createdAt: '',
        }
      : null;

  const draftSelectedBreed = useMemo(
    () => breeds.find((b) => b.id === breedId) ?? data?.breed ?? null,
    [breeds, breedId, data]
  );

  const draftLiveCalc = useMemo(() => {
    if (!draftSelectedBreed) return null;
    return calculateAnimalClass({
      breed: draftSelectedBreed,
      dam: toStub(dam),
      sire: toStub(sire),
      rules,
    });
  }, [draftSelectedBreed, dam, sire, rules]);

  const upgradePreview = useMemo(() => {
    if (!data || !data.breed) return null;
    if (!upgradeDam || !upgradeSire) return null;
    return validateUpgrade({
      animal: data.animal,
      dam: toStub(upgradeDam),
      sire: toStub(upgradeSire),
      breed: data.breed,
      rules,
    });
  }, [data, upgradeDam, upgradeSire, rules]);

  const handleSaveDraft = async (e: FormEvent) => {
    e.preventDefault();
    setDraftError(null);
    setSavingDraft(true);
    try {
      await foundationApi.updateAnimal(animalId, {
        name: name.trim(),
        earTag: earTag.trim(),
        breedId,
        sex,
        birthDate,
        damId: dam?.id ?? null,
        sireId: sire?.id ?? null,
        birthWeightKg: birthWeightKg.trim() !== '' ? Number(birthWeightKg) : null,
        colourMarkings: colourMarkings.trim(),
        notes: notes.trim(),
      });
      onShowToast('success', 'Draft updated.');
      await load();
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Failed to update draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitDraft = async () => {
    setDraftError(null);
    setSubmittingDraft(true);
    try {
      await foundationApi.updateAnimal(animalId, {
        name: name.trim(),
        earTag: earTag.trim(),
        breedId,
        sex,
        birthDate,
        damId: dam?.id ?? null,
        sireId: sire?.id ?? null,
        birthWeightKg: birthWeightKg.trim() !== '' ? Number(birthWeightKg) : null,
        colourMarkings: colourMarkings.trim(),
        notes: notes.trim(),
      });
      const res = await foundationApi.submitAnimal(animalId);
      onShowToast(
        'success',
        `Registration submitted (${res.animal.tempRef}) — Class ${res.animal.animalClass}.`
      );
      await load();
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Could not submit draft.');
    } finally {
      setSubmittingDraft(false);
    }
  };

  const openUpgradeModal = () => {
    setUpgradeDam(data?.dam ?? null);
    setUpgradeSire(data?.sire ?? null);
    setUpgradeError(null);
    setUpgradeOpen(true);
  };

  const handleConfirmUpgrade = async (e: FormEvent) => {
    e.preventDefault();
    setUpgradeError(null);
    if (!upgradeDam || !upgradeSire) {
      setUpgradeError('Select both a registered dam and a registered sire from the database.');
      return;
    }
    setUpgrading(true);
    try {
      const res = await foundationApi.upgradeAnimal(animalId, {
        damId: upgradeDam.id,
        sireId: upgradeSire.id,
      });
      setUpgradeOpen(false);
      onShowToast(
        'success',
        `Class upgraded to ${res.animal.animalClass}. K number ${res.animal.kNumber} kept.`
      );
      await load();
    } catch (err) {
      setUpgradeError(err instanceof Error ? err.message : 'Upgrade failed.');
    } finally {
      setUpgrading(false);
    }
  };

  if (loading) return <SkeletonCard />;

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Animals', onClick: onBack },
            { label: animalId },
          ]}
        />
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] space-y-3">
          <div className="flex items-center gap-2 text-[var(--status-error-fg)]">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            <h1 className="klba-page-title">Access Denied</h1>
          </div>
          <p className="text-[15px] text-[var(--status-error-fg)]">
            {error || 'Animal record not found.'}
          </p>
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to animals
          </Button>
        </Card>
      </div>
    );
  }

  const { animal, breed, farm, classHistory, activeCertificate } = data;
  const statusInfo = mapAnimalStatus(animal.status);
  const canEditDraft = animal.status === 'draft' && currentUser.role !== 'accountant';
  const canUpgrade =
    animal.status === 'verified' &&
    animal.animalClass === 'Foundation' &&
    currentUser.role !== 'accountant';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Animals', onClick: onBack },
              { label: animal.name },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="klba-page-title">{animal.name}</h1>
            <StatusChip status={statusInfo.kind} label={statusInfo.label} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[14px]">
            {animal.kNumber ? (
              <KNumberTag value={animal.kNumber} />
            ) : animal.tempRef ? (
              <span className="inline-flex items-center rounded-full bg-[var(--bg-zebra)] border border-[var(--line)] px-3 py-0.5 font-mono text-[13px] font-bold">
                Application Ref: {animal.tempRef}
              </span>
            ) : (
              <StatusChip status="locked" label="Draft — no K number" />
            )}
            {animal.regNumber && (
              <span className="font-mono font-bold text-[var(--text-primary)]">
                Reg: {animal.regNumber}
              </span>
            )}
            <span className="font-bold text-[var(--text-primary)]">
              Class: {animal.animalClass}
            </span>
            {animal.ruleVersionUsed > 0 && (
              <span className="text-[var(--text-muted)]">Rule v{animal.ruleVersionUsed}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {canUpgrade && (
            <Button variant="primary" onClick={openUpgradeModal}>
              <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
              Upgrade class
            </Button>
          )}
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to animals
          </Button>
        </div>
      </div>

      {/* Flagged for staff review notice */}
      {animal.flaggedForStaff && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[14px]">
            <p className="font-bold">Flagged for staff rule review</p>
            <p>{animal.flagReason || 'No matching active class rule was found for this parentage.'}</p>
          </div>
        </Card>
      )}

      {/* Certificate needs new version notice after upgrade */}
      {(animal.certificateNeedsNewVersion || activeCertificate?.needsNewVersion) && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] flex items-start gap-2.5">
          <FileWarning className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[14px]">
            <p className="font-bold">Certificate needs a new version</p>
            <p>
              This animal&apos;s class was upgraded while keeping the same K number and Herd Book
              registration number. A new registration certificate version is required.
            </p>
          </div>
        </Card>
      )}

      {/* Draft edit form */}
      {canEditDraft ? (
        <Card className="space-y-5">
          <h2 className="klba-section-heading">Edit Draft Registration</h2>
          <form onSubmit={handleSaveDraft} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <TextField
                id="draft-name"
                label="Animal name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <TextField
                id="draft-eartag"
                label="Ear tag"
                required
                value={earTag}
                onChange={(e) => setEarTag(e.target.value)}
              />
              <SelectField
                id="draft-breed"
                label="Breed"
                required
                value={breedId}
                onChange={(e) => setBreedId(e.target.value)}
              >
                {breeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="draft-sex"
                label="Sex"
                required
                value={sex}
                onChange={(e) => setSex(e.target.value as 'female' | 'male')}
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
              </SelectField>
              <TextField
                id="draft-dob"
                label="Date of birth"
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
              <TextField
                id="draft-weight"
                label="Birth weight (kg)"
                type="number"
                step="0.1"
                min="0.1"
                max="120"
                value={birthWeightKg}
                onChange={(e) => setBirthWeightKg(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ParentPicker
                id="draft-dam"
                label="Dam (mother)"
                sex="female"
                value={dam}
                excludeId={animal.id}
                onChange={setDam}
              />
              <ParentPicker
                id="draft-sire"
                label="Sire (father)"
                sex="male"
                value={sire}
                excludeId={animal.id}
                onChange={setSire}
              />
            </div>

            {draftLiveCalc && (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] px-4 py-3 text-[14px]">
                <span className="font-bold">Calculated class: {draftLiveCalc.animalClass}</span>
                <span className="text-[var(--text-muted)]"> · {draftLiveCalc.reason}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="draft-colour"
                label="Colour and markings"
                value={colourMarkings}
                onChange={(e) => setColourMarkings(e.target.value)}
              />
              <TextAreaField
                id="draft-notes"
                label="Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {draftError && (
              <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                {draftError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                disabled={savingDraft || submittingDraft}
                onClick={handleSubmitDraft}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {submittingDraft ? 'Submitting...' : 'Submit registration'}
              </Button>
              <Button
                type="submit"
                variant="secondary"
                disabled={savingDraft || submittingDraft}
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {savingDraft ? 'Saving...' : 'Save draft'}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <h2 className="klba-section-heading">Animal Record</h2>
            <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-[14px]">
              <dt className="text-[var(--text-muted)]">Ear tag</dt>
              <dd className="font-mono font-bold">{animal.earTag}</dd>
              <dt className="text-[var(--text-muted)]">Breed</dt>
              <dd className="font-bold">
                {breed ? `${breed.name} (${breed.code})` : animal.breedId}
              </dd>
              <dt className="text-[var(--text-muted)]">Sex</dt>
              <dd className="capitalize font-bold">{animal.sex}</dd>
              <dt className="text-[var(--text-muted)]">Date of birth</dt>
              <dd className="tabular-nums">{animal.birthDate}</dd>
              <dt className="text-[var(--text-muted)]">Birth weight</dt>
              <dd className="tabular-nums">
                {animal.birthWeightKg != null ? `${animal.birthWeightKg} kg` : '—'}
              </dd>
              <dt className="text-[var(--text-muted)]">Colour &amp; markings</dt>
              <dd>{animal.colourMarkings || '—'}</dd>
              <dt className="text-[var(--text-muted)]">Farm</dt>
              <dd>
                {farm ? (
                  <button
                    type="button"
                    onClick={() => onOpenFarm(farm.id)}
                    className="text-[var(--text-link)] hover:underline font-bold"
                  >
                    {farm.name}
                    {farm.herdNumber ? ` (${farm.herdNumber})` : ''}
                  </button>
                ) : (
                  '—'
                )}
              </dd>
              <dt className="text-[var(--text-muted)]">Notes</dt>
              <dd>{animal.notes || '—'}</dd>
            </dl>
          </Card>

          <Card className="space-y-3">
            <h2 className="klba-section-heading">Registered Parentage</h2>
            <div className="space-y-3 text-[14px]">
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3 space-y-1">
                <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Dam (Mother)
                </p>
                {data.dam ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {data.dam.kNumber && <KNumberTag value={data.dam.kNumber} />}
                    <button
                      type="button"
                      onClick={() => onOpenAnimal(data.dam!.id)}
                      className="font-bold text-[var(--text-link)] hover:underline"
                    >
                      {data.dam.name}
                    </button>
                    <span className="text-[var(--text-muted)]">
                      {data.dam.breedName} · {data.dam.animalClass}
                    </span>
                  </div>
                ) : (
                  <p className="text-[var(--text-muted)]">None recorded</p>
                )}
              </div>

              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3 space-y-1">
                <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Sire (Father)
                </p>
                {data.sire ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {data.sire.kNumber && <KNumberTag value={data.sire.kNumber} />}
                    <button
                      type="button"
                      onClick={() => onOpenAnimal(data.sire!.id)}
                      className="font-bold text-[var(--text-link)] hover:underline"
                    >
                      {data.sire.name}
                    </button>
                    <span className="text-[var(--text-muted)]">
                      {data.sire.breedName} · {data.sire.animalClass}
                    </span>
                  </div>
                ) : (
                  <p className="text-[var(--text-muted)]">None recorded</p>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Class History Table */}
      <Card className="space-y-4">
        <h2 className="klba-section-heading">Class History ({classHistory.length})</h2>
        {classHistory.length === 0 ? (
          <p className="text-[14px] text-[var(--text-muted)]">
            No class changes have been recorded for this animal yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Date</th>
                  <th className="px-4 py-2.5 font-bold">Previous class</th>
                  <th className="px-4 py-2.5 font-bold">New class</th>
                  <th className="px-4 py-2.5 font-bold">Rule version</th>
                  <th className="px-4 py-2.5 font-bold">Changed by</th>
                  <th className="px-4 py-2.5 font-bold">Reason</th>
                </tr>
              </thead>
              <tbody>
                {classHistory.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    className={`border-b border-[var(--line)] last:border-b-0 ${
                      idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                      {new Date(entry.changedAt).toLocaleString('en-KE')}
                    </td>
                    <td className="px-4 py-2.5 font-bold">{entry.previousClass}</td>
                    <td className="px-4 py-2.5">
                      <StatusChip status="verified" label={entry.newClass} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">v{entry.ruleVersion}</td>
                    <td className="px-4 py-2.5">{entry.changedByName || entry.changedBy}</td>
                    <td className="px-4 py-2.5 text-[var(--text-muted)]">{entry.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Upgrade Class Modal (Database-only parent selection) */}
      {upgradeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Upgrade animal class"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">Upgrade Class — {animal.name}</h2>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Current class: <strong>{animal.animalClass}</strong> · K number:{' '}
                  <strong>{animal.kNumber}</strong> (retained after upgrade)
                </p>
              </div>
              <button
                type="button"
                aria-label="Close upgrade modal"
                onClick={() => setUpgradeOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmUpgrade} className="space-y-4">
              <ParentPicker
                id="upgrade-dam"
                label="Registered dam (mother)"
                sex="female"
                breedId={animal.breedId}
                excludeId={animal.id}
                required
                value={upgradeDam}
                onChange={(p) => {
                  setUpgradeDam(p);
                  setUpgradeError(null);
                }}
              />
              <ParentPicker
                id="upgrade-sire"
                label="Registered sire (father)"
                sex="male"
                breedId={animal.breedId}
                excludeId={animal.id}
                required
                value={upgradeSire}
                onChange={(p) => {
                  setUpgradeSire(p);
                  setUpgradeError(null);
                }}
              />

              {upgradePreview && (
                <div
                  className={`rounded-lg border px-4 py-3 text-[14px] ${
                    upgradePreview.valid
                      ? 'border-[var(--green-700)] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
                      : 'border-[var(--maroon)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]'
                  }`}
                >
                  {upgradePreview.valid ? (
                    <p className="font-bold">
                      New calculated class: {upgradePreview.resultingClass} (Rule v
                      {upgradePreview.ruleVersion})
                    </p>
                  ) : (
                    <p className="font-bold">{upgradePreview.errors.join(' ')}</p>
                  )}
                </div>
              )}

              {upgradeError && (
                <p
                  role="alert"
                  className="rounded-lg border border-[var(--maroon)] bg-[var(--status-error-bg)] px-3 py-2 text-[14px] font-bold text-[var(--status-error-fg)]"
                >
                  {upgradeError}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setUpgradeOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={upgrading || !upgradeDam || !upgradeSire || (upgradePreview ? !upgradePreview.valid : false)}
                >
                  {upgrading ? 'Upgrading...' : 'Confirm upgrade'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
