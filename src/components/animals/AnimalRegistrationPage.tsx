import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowLeft, Save, Send } from 'lucide-react';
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

  const submitForm = async (saveAs: 'draft' | 'submit') => {
    setError(null);
    if (!farmId) {
      setError('Select a verified farm before saving.');
      return;
    }
    if (!name.trim() || !earTag.trim() || !breedId || !birthDate) {
      setError('Name, ear tag, breed, sex, and birth date are required.');
      return;
    }
    setSubmitting(saveAs);
    try {
      const res = await foundationApi.createAnimal({
        farmId,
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
        saveAs,
      });
      if (saveAs === 'draft') {
        onShowToast('success', `Draft saved for ${res.animal.name}.`);
      } else {
        onShowToast(
          'success',
          `Registration submitted (${res.animal.tempRef}) — Class ${res.animal.animalClass}.`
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
          Submit a new animal registration for a verified farm or save it as a draft.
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
              label="Date of birth"
              type="date"
              required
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ParentPicker
              id="reg-dam"
              label="Dam (mother)"
              sex="female"
              value={dam}
              onChange={setDam}
            />
            <ParentPicker
              id="reg-sire"
              label="Sire (father)"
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
              <p className="text-[var(--text-muted)]">{liveCalc.reason}</p>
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
              label="Colour and markings"
              placeholder="e.g. Black and white pied, white star"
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

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            disabled={submitting !== null}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting === 'submit' ? 'Submitting...' : 'Submit registration'}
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
