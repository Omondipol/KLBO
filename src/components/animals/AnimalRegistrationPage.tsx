import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowLeft, Plus, Save, Send, Trash2 } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonCard,
  StatusChip,
  TextAreaField,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import { ParentPicker } from './ParentPicker';
import { foundationApi, type ParentSummary } from '../../lib/foundationApi';
import { calculateAnimalClass } from '../../domain/classRules';
import type { Animal, AnimalClass, Breed, ClassRule, Farm } from '../../domain/types';

function classStatusKind(cls: AnimalClass): StatusKind {
  switch (cls) {
    case 'Pedigree':
    case 'Purebred':
      return 'verified';
    case 'Pool':
      return 'locked';
    default:
      return 'pending';
  }
}

export function AnimalRegistrationPage({
  initialFarmId,
  onNavigateHome,
  onBackToAnimals,
  onCreated,
  onOpenFarm,
  onShowToast,
}: {
  initialFarmId?: string;
  onNavigateHome: () => void;
  onBackToAnimals: () => void;
  onCreated: (animalId: string) => void;
  onOpenFarm: (farmId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [rules, setRules] = useState<ClassRule[]>([]);

  const [farmId, setFarmId] = useState(initialFarmId || '');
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

  const [submitting, setSubmitting] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [batchQueue, setBatchQueue] = useState<
    Array<{
      key: string;
      name: string;
      earTag: string;
      breedId: string;
      sex: 'female' | 'male';
      birthDate: string;
      damId: string | null;
      sireId: string | null;
      birthWeightKg: number | null;
      colourMarkings: string;
      notes: string;
      breedName: string;
      animalClass: AnimalClass;
    }>
  >([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      foundationApi.listFarms(),
      foundationApi.listBreeds(),
      foundationApi.listClassRules(false),
    ])
      .then(([farmsRes, breedsRes, rulesRes]) => {
        if (!active) return;
        const verifiedFarms = farmsRes.farms.filter((f) => f.status === 'verified' || f.verified);
        setFarms(verifiedFarms);
        if (initialFarmId && verifiedFarms.some((f) => f.id === initialFarmId)) {
          setFarmId(initialFarmId);
        } else if (verifiedFarms[0]) {
          setFarmId(verifiedFarms[0].id);
        }
        setBreeds(breedsRes.breeds);
        if (breedsRes.breeds[0]) setBreedId(breedsRes.breeds[0].id);
        setRules(rulesRes.rules);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load form data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialFarmId]);

  const selectedBreed = useMemo(
    () => breeds.find((b) => b.id === breedId) ?? null,
    [breeds, breedId]
  );

  const liveCalc = useMemo(() => {
    if (!selectedBreed) return null;
    const toAnimalStub = (p: ParentSummary | null): Animal | null => {
      if (!p) return null;
      return {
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
      };
    };
    return calculateAnimalClass({
      breed: selectedBreed,
      dam: toAnimalStub(dam),
      sire: toAnimalStub(sire),
      rules,
    });
  }, [selectedBreed, dam, sire, rules]);

  const breedsBySpecies = useMemo(() => {
    const groups: Record<string, Breed[]> = {};
    for (const b of breeds) {
      const key = b.species || 'other';
      if (!groups[key]) groups[key] = [];
      groups[key].push(b);
    }
    return groups;
  }, [breeds]);

  const isBoranSelected = Boolean(
    selectedBreed &&
      (selectedBreed.id === 'b-bn' ||
        selectedBreed.gradingGroup === 'BORAN' ||
        selectedBreed.name.trim().toLowerCase() === 'boran')
  );

  const addCurrentToBatch = () => {
    setError(null);
    if (!name.trim() || !earTag.trim() || !breedId) {
      setError('Fill in name, ear tag, breed, and sex before adding to batch.');
      return;
    }
    const normName = name.trim().replace(/\s+/g, ' ').toLowerCase();
    if (batchQueue.some((item) => item.name.trim().replace(/\s+/g, ' ').toLowerCase() === normName)) {
      setError(`Animal name "${name.trim()}" is already in this batch. Each animal must have a unique name.`);
      return;
    }
    const upperTag = earTag.trim().toUpperCase();
    if (batchQueue.some((item) => item.earTag === upperTag)) {
      setError(`Ear tag "${upperTag}" is already in this batch.`);
      return;
    }
    setBatchQueue((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        earTag: upperTag,
        breedId,
        sex,
        birthDate,
        damId: dam?.id ?? null,
        sireId: sire?.id ?? null,
        birthWeightKg: birthWeightKg.trim() !== '' ? Number(birthWeightKg) : null,
        colourMarkings: colourMarkings.trim(),
        notes: notes.trim(),
        breedName: selectedBreed?.name ?? breedId,
        animalClass: liveCalc?.animalClass ?? 'Foundation',
      },
    ]);
    setName('');
    setEarTag('');
    setDam(null);
    setSire(null);
    setBirthWeightKg('');
    setColourMarkings('');
    setNotes('');
    onShowToast('info', `${name.trim()} added to this registration batch.`);
  };

  const submitForm = async (saveAs: 'draft' | 'submit') => {
    setError(null);
    if (!farmId) {
      setError('Select a verified farm before saving.');
      return;
    }
    const hasCurrentFields = Boolean(name.trim() || earTag.trim());
    if (batchQueue.length === 0 && (!name.trim() || !earTag.trim() || !breedId)) {
      setError('Name, ear tag, breed, and sex are required.');
      return;
    }
    if (hasCurrentFields && (!name.trim() || !earTag.trim() || !breedId)) {
      setError('Complete the current animal name, ear tag, and breed or clear them before submitting the batch.');
      return;
    }
    setSubmitting(saveAs);
    try {
      const batchItems = [
        ...batchQueue.map((item) => ({
          name: item.name,
          earTag: item.earTag,
          breedId: item.breedId,
          sex: item.sex,
          birthDate: item.birthDate,
          damId: item.damId,
          sireId: item.sireId,
          birthWeightKg: item.birthWeightKg,
          colourMarkings: item.colourMarkings,
          notes: item.notes,
        })),
        ...(hasCurrentFields
          ? [
              {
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
              },
            ]
          : []),
      ];

      if (batchItems.length > 1) {
        const res = await foundationApi.createAnimalBatch({
          farmId,
          animals: batchItems,
          saveAs,
        });
        onShowToast(
          'success',
          `${res.animals.length} animals ${saveAs === 'draft' ? 'saved' : 'submitted'} together (${res.registrationBatchId}). You can pay for this batch all at once after verification.`
        );
        onBackToAnimals();
        return;
      }

      const single = batchItems[0];
      const res = await foundationApi.createAnimal({
        farmId,
        ...single,
        saveAs,
      });
      if (saveAs === 'draft') {
        onShowToast('success', `Draft saved for ${res.animal.name}.`);
      } else {
        const ids = [
          res.animal.kNumber ? `K No. ${res.animal.kNumber}` : null,
          res.animal.regNumber ? `Reg. No. ${res.animal.regNumber}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
        onShowToast(
          'success',
          `Registered ${res.animal.name} — Class ${res.animal.animalClass}${ids ? ` · ${ids}` : ''}.`
        );
      }
      onCreated(res.animal.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save animal registration.');
    } finally {
      setSubmitting(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm('submit');
  };

  if (loading) return <SkeletonCard />;

  if (farms.length === 0) {
    return (
      <div className="space-y-5">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Animals', onClick: onBackToAnimals },
            { label: 'Register Animal' },
          ]}
        />
        <h1 className="klba-page-title">Register Animal</h1>
        <Card className="space-y-3 border-[#B26A00] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
          <p className="font-bold text-[15px]">No verified farm available</p>
          <p className="text-[14px]">
            Animals can only be registered on a farm that has been verified by a KLBA recording officer.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onBackToAnimals}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to animals
            </Button>
            {initialFarmId && (
              <Button variant="primary" onClick={() => onOpenFarm(initialFarmId)}>
                Open farm record
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Animals', onClick: onBackToAnimals },
            { label: 'Register Animal' },
          ]}
        />
        <h1 className="klba-page-title">Register Animal</h1>
        <p className="text-[14px] text-[var(--text-muted)] mt-1">
          Submit a new animal registration for a verified farm or save as a draft. K No. and Reg. No. are assigned automatically on submission, and grading is calculated from whatever details are provided.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="space-y-5">
          <h2 className="klba-section-heading">Animal Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <SelectField
              id="reg-farm"
              label="Verified farm"
              required
              value={farmId}
              onChange={(e) => setFarmId(e.target.value)}
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {f.herdNumber ? ` (${f.herdNumber})` : ''}
                </option>
              ))}
            </SelectField>

            <TextField
              id="reg-name"
              label="Animal name"
              required
              placeholder="e.g. Kipchoge Star"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <TextField
              id="reg-eartag"
              label="Ear tag"
              required
              placeholder="e.g. KE-NKR-204"
              value={earTag}
              onChange={(e) => setEarTag(e.target.value)}
            />

            <SelectField
              id="reg-breed"
              label="Breed"
              required
              value={breedId}
              onChange={(e) => setBreedId(e.target.value)}
            >
              {Object.entries(breedsBySpecies).map(([species, list]) => (
                <optgroup
                  key={species}
                  label={species.charAt(0).toUpperCase() + species.slice(1)}
                >
                  {list.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </optgroup>
              ))}
            </SelectField>

            <SelectField
              id="reg-sex"
              label="Sex"
              required
              value={sex}
              onChange={(e) => setSex(e.target.value as 'female' | 'male')}
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
            </SelectField>

            <TextField
              id="reg-dob"
              label="Date of birth (optional)"
              type="date"
              helper="Leave blank if exact birth date is unknown."
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </div>
        </Card>

        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="klba-section-heading">Parentage &amp; Calculated Class</h2>
            {liveCalc && (
              <div className="flex items-center gap-2" aria-live="polite">
                <span className="text-[14px] font-bold text-[var(--text-muted)]">
                  Calculated class:
                </span>
                <StatusChip
                  status={classStatusKind(liveCalc.animalClass)}
                  label={liveCalc.animalClass}
                />
              </div>
            )}
          </div>

          <p className="text-[13px] text-[var(--text-muted)]">
            Dam and sire are optional if unknown. Type at least 2 characters (K No., Reg. No., ear tag, or name) to search registered parents.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ParentPicker
              id="reg-dam"
              label="Dam (mother, optional)"
              sex="female"
              value={dam}
              onChange={setDam}
            />
            <ParentPicker
              id="reg-sire"
              label="Sire (father, optional)"
              sex="male"
              value={sire}
              onChange={setSire}
            />
          </div>

          {liveCalc && (
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] px-4 py-3 space-y-1 text-[14px]">
              <p className="font-bold text-[var(--text-primary)]">
                Class: {liveCalc.animalClass}
                {liveCalc.ruleVersion > 0 ? ` · Rule v${liveCalc.ruleVersion}` : ''}
              </p>
              {liveCalc.flaggedForStaff && (
                <p className="inline-flex items-center gap-1.5 text-[var(--status-pending-fg)] font-bold pt-1">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  This record will be flagged for staff rule review on submission.
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="space-y-5">
          <h2 className="klba-section-heading">Additional Details (Optional)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              id="reg-weight"
              label="Birth weight (kg)"
              type="number"
              step="0.1"
              min="0.1"
              max="120"
              placeholder="e.g. 38.5"
              value={birthWeightKg}
              onChange={(e) => setBirthWeightKg(e.target.value)}
            />
            <TextField
              id="reg-colour"
              label="Colour and markings (optional)"
              placeholder={
                isBoranSelected
                  ? 'Optional — can be added later as coat changes'
                  : 'e.g. Black and white pied, white star'
              }
              helper={
                isBoranSelected
                  ? 'Boran coat colour and markings change as cattle mature and are administered later.'
                  : undefined
              }
              value={colourMarkings}
              onChange={(e) => setColourMarkings(e.target.value)}
            />
          </div>
          <TextAreaField
            id="reg-notes"
            label="Notes"
            placeholder="Any relevant registration notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--maroon)] bg-[var(--status-error-bg)] px-4 py-3 text-[14px] font-bold text-[var(--status-error-fg)]"
          >
            {error}
          </div>
        )}

        {batchQueue.length > 0 && (
          <Card className="space-y-3 border-[#3E7D1F] bg-[#F1FAE9]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="klba-section-heading">
                Animals in This Batch ({batchQueue.length})
              </h2>
              <span className="text-[12px] font-bold text-[#265011]">
                Registered together — can be paid all at once after verification
              </span>
            </div>
            <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)]">
              {batchQueue.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px]">
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">
                      {item.name}{' '}
                      <span className="font-mono text-[12px] text-[var(--text-muted)]">
                        ({item.earTag})
                      </span>
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {item.breedName} · <span className="capitalize">{item.sex}</span> · Class {item.animalClass}
                      {item.birthDate ? ` · DOB ${item.birthDate}` : ' · DOB not recorded'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name} from batch`}
                    onClick={() => setBatchQueue((prev) => prev.filter((x) => x.key !== item.key))}
                    className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg text-[var(--status-error-fg)] hover:bg-[var(--status-error-bg)]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            disabled={submitting !== null}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting === 'submit'
              ? 'Submitting...'
              : batchQueue.length > 0
              ? `Submit batch (${batchQueue.length + (name.trim() && earTag.trim() ? 1 : 0)} animals)`
              : 'Submit registration'}
          </Button>
          <Button
            variant="secondary"
            disabled={submitting !== null}
            onClick={addCurrentToBatch}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add another animal to this batch
          </Button>
          <Button
            variant="secondary"
            disabled={submitting !== null}
            onClick={() => void submitForm('draft')}
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {submitting === 'draft' ? 'Saving draft...' : 'Save as draft'}
          </Button>
          <Button variant="secondary" disabled={submitting !== null} onClick={onBackToAnimals}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
