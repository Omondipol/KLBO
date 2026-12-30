import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileWarning,
  Lock,
  Milk,
  Pencil,
  Printer,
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
import { LastModifiedBadge, ModificationHistoryCard } from '../ds/ModificationInfo';
import {
  CertificateTemplateCard,
  certificateToTemplateData,
} from '../certificates/CertificateTemplateCard';
import { getBreedSocietyTheme } from '../../domain/breedSocieties';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ApiError,
  foundationApi,
  type AnimalDetailResponse,
  type ParentSummary,
  type PedigreeNode,
} from '../../lib/foundationApi';
import { calculateAnimalClass, validateUpgrade } from '../../domain/classRules';
import type { Animal, AnimalClass, AnimalStatus, Breed, Certificate, ClassRule, User } from '../../domain/types';

function PedigreeBox({
  node,
  roleLabel,
  onOpenAnimal,
  isSubject,
}: {
  node: PedigreeNode | null | undefined;
  roleLabel: string;
  onOpenAnimal: (id: string) => void;
  isSubject?: boolean;
}) {
  if (!node) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px] text-[var(--text-muted)]">
        <p className="text-[10px] font-bold uppercase tracking-wide">{roleLabel}</p>
        <p>Not recorded</p>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        if (!isSubject) onOpenAnimal(node.id);
      }}
      className={`w-full text-left rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
        isSubject
          ? 'border-[#3E7D1F] bg-[#EBF7E2] cursor-default'
          : node.sex === 'male'
          ? 'border-[#9AC0DA] bg-[#F2F8FC] hover:bg-[#E4F0F8]'
          : 'border-[#D9B4B4] bg-[#FDF5F5] hover:bg-[#F7EAEA]'
      }`}
    >
      <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
        {roleLabel}
      </p>
      <p className="font-bold text-[12px] truncate text-[var(--text-primary)]">{node.name}</p>
      <p className="font-mono text-[11px] text-[var(--text-muted)] truncate">
        {node.kNumber || node.earTag} · {node.animalClass}
      </p>
    </button>
  );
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

  // Correction Request modal state (K number / herd book number cannot be edited directly)
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [removalOpen, setRemovalOpen] = useState(false);
  const [removalReason, setRemovalReason] = useState('');
  const [removalBusy, setRemovalBusy] = useState(false);
  const [removalError, setRemovalError] = useState<string | null>(null);
  const [correctionField, setCorrectionField] = useState<'kNumber' | 'regNumber' | 'both' | 'other'>('kNumber');
  const [correctionProposed, setCorrectionProposed] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionBusy, setCorrectionBusy] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  // Certificates & Details Sheet state
  const [certBusy, setCertBusy] = useState<string | null>(null);
  const [previewCert, setPreviewCert] = useState<Certificate | null>(null);
  const [printingSheet, setPrintingSheet] = useState(false);
  const [issuingLact, setIssuingLact] = useState(false);
  const [editCertOpen, setEditCertOpen] = useState(false);
  const [editCertTarget, setEditCertTarget] = useState<Certificate | null>(null);
  const [editCertName, setEditCertName] = useState('');
  const [editCertTag, setEditCertTag] = useState('');
  const [editCertBreed, setEditCertBreed] = useState('');
  const [editCertOwner, setEditCertOwner] = useState('');
  const [editCertOwnerAddr, setEditCertOwnerAddr] = useState('');
  const [editCertNote, setEditCertNote] = useState('');
  const [editCertBusy, setEditCertBusy] = useState(false);
  const [editCertError, setEditCertError] = useState<string | null>(null);

  // Staff Edit Record modal state (verified / pending / rejected animals)
  const [editAnimalOpen, setEditAnimalOpen] = useState(false);
  const [eaName, setEaName] = useState('');
  const [eaEarTag, setEaEarTag] = useState('');
  const [eaBreedId, setEaBreedId] = useState('');
  const [eaSex, setEaSex] = useState<'female' | 'male'>('female');
  const [eaBirthDate, setEaBirthDate] = useState('');
  const [eaBirthWeightKg, setEaBirthWeightKg] = useState('');
  const [eaColourMarkings, setEaColourMarkings] = useState('');
  const [eaAnimalClass, setEaAnimalClass] = useState<AnimalClass>('Foundation');
  const [eaDam, setEaDam] = useState<ParentSummary | null>(null);
  const [eaSire, setEaSire] = useState<ParentSummary | null>(null);
  const [eaBreederName, setEaBreederName] = useState('');
  const [eaBreederAddress, setEaBreederAddress] = useState('');
  const [eaOwnerName, setEaOwnerName] = useState('');
  const [eaOwnerAddress, setEaOwnerAddress] = useState('');
  const [eaNotes, setEaNotes] = useState('');
  const [eaReason, setEaReason] = useState('');
  const [eaBusy, setEaBusy] = useState(false);
  const [eaError, setEaError] = useState<string | null>(null);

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
      const numbers = [
        res.animal.kNumber ? `K No. ${res.animal.kNumber}` : null,
        res.animal.regNumber ? `Reg No. ${res.animal.regNumber}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      onShowToast(
        'success',
        `Registration submitted (${res.animal.tempRef}) — Class ${res.animal.animalClass}${numbers ? ` · ${numbers}` : ''}.`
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

  const handleConfirmCorrection = async (e: FormEvent) => {
    e.preventDefault();
    setCorrectionError(null);
    if (!correctionReason.trim()) {
      setCorrectionError('Explain why a number correction is requested.');
      return;
    }
    setCorrectionBusy(true);
    try {
      await foundationApi.createCorrectionRequest(animalId, {
        requestedField: correctionField,
        proposedValue: correctionProposed.trim(),
        reason: correctionReason.trim(),
      });
      setCorrectionOpen(false);
      setCorrectionProposed('');
      setCorrectionReason('');
      onShowToast('success', 'Correction request sent to the CEO.');
    } catch (err) {
      setCorrectionError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setCorrectionBusy(false);
    }
  };

  const handleConfirmRemoval = async (e: FormEvent) => {
    e.preventDefault();
    setRemovalError(null);
    if (!removalReason.trim()) {
      setRemovalError('Please explain why you are requesting removal of this animal.');
      return;
    }
    setRemovalBusy(true);
    try {
      await foundationApi.requestAnimalRemoval(animalId, removalReason.trim());
      setRemovalOpen(false);
      setRemovalReason('');
      onShowToast('success', 'Removal request sent to KLBA staff for review.');
    } catch (err) {
      setRemovalError(err instanceof Error ? err.message : 'Could not submit removal request.');
    } finally {
      setRemovalBusy(false);
    }
  };

  const handlePrintDetailsSheet = async () => {
    setPrintingSheet(true);
    try {
      const tag = data?.animal.kNumber || data?.animal.earTag || animalId;
      await foundationApi.downloadAnimalDetailsSheetPdf(
        animalId,
        `Animal-Details-${tag}.pdf`
      );
      onShowToast('success', 'Animal details sheet PDF downloaded.');
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not print details sheet.');
    } finally {
      setPrintingSheet(false);
    }
  };

  const handleCertPdf = async (cert: Certificate, mode: 'download' | 'print') => {
    setCertBusy(`${cert.id}:${mode}`);
    try {
      await foundationApi.downloadCertificatePdf(
        cert.id,
        `${cert.certNumber}-v${cert.version}.pdf`,
        mode
      );
      onShowToast(
        'success',
        mode === 'print'
          ? `Opened ${cert.certNumber} v${cert.version} for printing.`
          : `Downloaded ${cert.certNumber}-v${cert.version}.pdf.`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Certificate PDF failed.');
    } finally {
      setCertBusy(null);
    }
  };

  const openEditCertModal = (cert: Certificate) => {
    setEditCertTarget(cert);
    setEditCertName(cert.snapshotAnimalName);
    setEditCertTag(cert.snapshotEarTag);
    setEditCertBreed(cert.snapshotBreedName);
    setEditCertOwner(cert.snapshotOwnerName);
    setEditCertOwnerAddr(cert.snapshotOwnerAddress || '');
    setEditCertNote('');
    setEditCertError(null);
    setEditCertOpen(true);
  };

  const handleConfirmEditCert = async (e: FormEvent) => {
    e.preventDefault();
    if (!editCertTarget) return;
    setEditCertBusy(true);
    setEditCertError(null);
    try {
      const res = await foundationApi.editCertificate(editCertTarget.id, {
        snapshotAnimalName: editCertName.trim(),
        snapshotEarTag: editCertTag.trim(),
        snapshotBreedName: editCertBreed.trim(),
        snapshotOwnerName: editCertOwner.trim(),
        snapshotOwnerAddress: editCertOwnerAddr.trim(),
        note: editCertNote.trim() || undefined,
      });
      setEditCertOpen(false);
      onShowToast(
        'success',
        res.versioned
          ? `New version v${res.certificate.version} created. Previous version marked superseded.`
          : `Certificate ${res.certificate.certNumber} updated.`
      );
      await load();
    } catch (err) {
      setEditCertError(err instanceof Error ? err.message : 'Could not update certificate.');
    } finally {
      setEditCertBusy(false);
    }
  };

  const handleIssueLactationCert = async () => {
    setIssuingLact(true);
    try {
      const res = await foundationApi.issueLactationCertificate(animalId);
      onShowToast('success', `Lactation certificate ${res.certificate.certNumber} issued.`);
      await load();
    } catch (err) {
      onShowToast(
        'error',
        err instanceof Error ? err.message : 'Animal is not eligible for a lactation certificate.'
      );
    } finally {
      setIssuingLact(false);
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
  const canStaffEditRecord =
    animal.status !== 'draft' &&
    (currentUser.role === 'staff' || currentUser.role === 'ceo' || currentUser.role === 'it_admin');
  const canUpgrade =
    animal.status === 'verified' &&
    animal.animalClass === 'Foundation' &&
    currentUser.role !== 'accountant';
  const modificationHistory = data.modificationHistory ?? [];
  const latestMod = modificationHistory[0] ?? null;

  const openEditAnimalModal = () => {
    setEaName(animal.name);
    setEaEarTag(animal.earTag);
    setEaBreedId(animal.breedId);
    setEaSex(animal.sex);
    setEaBirthDate(animal.birthDate || '');
    setEaBirthWeightKg(animal.birthWeightKg != null ? String(animal.birthWeightKg) : '');
    setEaColourMarkings(animal.colourMarkings ?? '');
    setEaAnimalClass(animal.animalClass);
    setEaDam(data.dam);
    setEaSire(data.sire);
    setEaBreederName(animal.breederName ?? '');
    setEaBreederAddress(animal.breederAddress ?? '');
    setEaOwnerName(animal.currentOwnerName ?? '');
    setEaOwnerAddress(animal.currentOwnerAddress ?? '');
    setEaNotes(animal.notes ?? '');
    setEaReason('');
    setEaError(null);
    setEditAnimalOpen(true);
  };

  const handleSaveAnimalRecord = async (e: FormEvent) => {
    e.preventDefault();
    setEaError(null);
    if (!eaName.trim() || !eaEarTag.trim()) {
      setEaError('Animal name and ear tag are required.');
      return;
    }
    if (animal.status === 'verified' && !eaReason.trim()) {
      setEaError('Please enter a brief reason for modifying this verified animal record.');
      return;
    }
    setEaBusy(true);
    try {
      await foundationApi.updateAnimal(animal.id, {
        name: eaName.trim(),
        earTag: eaEarTag.trim(),
        breedId: eaBreedId,
        sex: eaSex,
        birthDate: eaBirthDate,
        birthWeightKg: eaBirthWeightKg.trim() !== '' ? Number(eaBirthWeightKg) : null,
        colourMarkings: eaColourMarkings.trim(),
        animalClass: eaAnimalClass,
        damId: eaDam?.id ?? null,
        sireId: eaSire?.id ?? null,
        breederName: eaBreederName.trim(),
        breederAddress: eaBreederAddress.trim(),
        currentOwnerName: eaOwnerName.trim(),
        currentOwnerAddress: eaOwnerAddress.trim(),
        notes: eaNotes.trim(),
        editReason: eaReason.trim() || undefined,
      });
      setEditAnimalOpen(false);
      onShowToast('success', 'Animal record updated and logged in Modification History.');
      await load();
    } catch (err) {
      setEaError(err instanceof Error ? err.message : 'Failed to update animal record.');
    } finally {
      setEaBusy(false);
    }
  };

  const scrollToHistory = () => {
    document.getElementById('animal-modification-history')?.scrollIntoView({ behavior: 'smooth' });
  };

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
          {(animal.lastModifiedAt || latestMod?.modifiedAt) && (
            <div className="pt-0.5">
              <LastModifiedBadge
                modifiedAt={animal.lastModifiedAt ?? latestMod?.modifiedAt}
                modifiedByName={animal.lastModifiedByName ?? latestMod?.modifiedByName}
                modifiedByRole={animal.lastModifiedByRole ?? latestMod?.modifiedByRole}
                reason={animal.lastModifiedReason ?? latestMod?.reason}
                onViewHistory={modificationHistory.length > 0 ? scrollToHistory : undefined}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {canStaffEditRecord && (
            <Button variant="primary" onClick={openEditAnimalModal}>
              <Pencil className="w-4 h-4" aria-hidden="true" />
              Edit record
            </Button>
          )}
          {canUpgrade && (
            <Button variant={canStaffEditRecord ? 'secondary' : 'primary'} onClick={openUpgradeModal}>
              <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
              Upgrade class
            </Button>
          )}
          {animal.status === 'verified' && currentUser.role !== 'accountant' && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setCorrectionError(null);
                  setCorrectionOpen(true);
                }}
              >
                <FileWarning className="w-4 h-4" aria-hidden="true" />
                Request correction
              </Button>
              {currentUser.role === 'farmer' && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRemovalError(null);
                    setRemovalOpen(true);
                  }}
                >
                  Request removal
                </Button>
              )}
            </>
          )}
          <Button
            variant="secondary"
            onClick={handlePrintDetailsSheet}
            disabled={printingSheet}
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            {printingSheet ? 'Preparing PDF...' : 'Print details'}
          </Button>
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
                label="Date of birth (optional)"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
              <TextField
                id="draft-weight"
                label="Birth weight (kg, optional)"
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
                label="Dam (mother, optional)"
                sex="female"
                value={dam}
                excludeId={animal.id}
                onChange={setDam}
              />
              <ParentPicker
                id="draft-sire"
                label="Sire (father, optional)"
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
                label="Colour and markings (optional)"
                helper={
                  draftSelectedBreed?.name.trim().toLowerCase() === 'boran'
                    ? 'Boran coat colour changes as cattle mature and can be recorded later.'
                    : undefined
                }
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
              <dd className="tabular-nums">{animal.birthDate || 'Not recorded'}</dd>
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
              <dt className="text-[var(--text-muted)]">Breeder / 1st owner</dt>
              <dd>
                <span className="font-bold">{animal.breederName || '—'}</span>
                {animal.breederAddress && (
                  <span className="block text-[12px] text-[var(--text-muted)]">
                    {animal.breederAddress}
                  </span>
                )}
              </dd>
              <dt className="text-[var(--text-muted)]">Current owner</dt>
              <dd>
                <span className="font-bold">{animal.currentOwnerName || '—'}</span>
                {animal.currentOwnerAddress && (
                  <span className="block text-[12px] text-[var(--text-muted)]">
                    {animal.currentOwnerAddress}
                  </span>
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

      {/* Certificates & Letters Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[var(--green-700)]" aria-hidden="true" />
            <h2 className="klba-section-heading">Certificates &amp; Letters</h2>
          </div>
          {animal.status === 'verified' &&
            (currentUser.role === 'staff' || currentUser.role === 'ceo') && (
              <Button
                variant="secondary"
                disabled={issuingLact}
                onClick={handleIssueLactationCert}
              >
                <Milk className="w-4 h-4" aria-hidden="true" />
                {issuingLact ? 'Issuing...' : 'Issue lactation certificate'}
              </Button>
            )}
        </div>

        {/* Farmer payment lock notice */}
        {currentUser.role === 'farmer' && data.certificateLockedForFarmer && (
          <div className="rounded-lg border border-[#B26A00] bg-[var(--status-pending-bg)] p-4 flex items-start gap-3 text-[var(--status-pending-fg)]">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-[14px]">
              <p className="font-bold">Verified, awaiting payment</p>
              <p>
                This animal has been verified by KLBA. Your Registration Certificate will unlock
                for viewing and download as soon as the registration invoice is paid in full.
              </p>
            </div>
          </div>
        )}

        {/* Active Registration Certificate */}
        {activeCertificate && (
          <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-[15px]">
                  {activeCertificate.certNumber}
                </span>
                <StatusChip status="verified" label={`Active · v${activeCertificate.version}`} />
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">
                Certificate of Registration · Issued{' '}
                {new Date(activeCertificate.issuedAt).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
                {currentUser.role !== 'farmer' && ' · Official copy (no unpaid watermark)'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                onClick={() => setPreviewCert(activeCertificate)}
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                View certificate
              </Button>
              <Button
                variant="secondary"
                disabled={certBusy === `${activeCertificate.id}:download`}
                onClick={() => handleCertPdf(activeCertificate, 'download')}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {certBusy === `${activeCertificate.id}:download` ? 'Generating...' : 'Download PDF'}
              </Button>
              <Button
                variant="secondary"
                disabled={certBusy === `${activeCertificate.id}:print`}
                onClick={() => handleCertPdf(activeCertificate, 'print')}
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                Print
              </Button>
              <a
                href={`#/verify-cert/${encodeURIComponent(activeCertificate.certNumber)}?v=${activeCertificate.version}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-[13px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-table-head)]"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Verify QR
              </a>
              {(currentUser.role === 'staff' || currentUser.role === 'ceo') && (
                <Button
                  variant="secondary"
                  onClick={() => openEditCertModal(activeCertificate)}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit certificate
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Lactation Certificates & Superseded Versions */}
        {(() => {
          const allCerts = data.certificates ?? [];
          const lactCerts = allCerts.filter((c) => c.type === 'lactation');
          const supersededCerts = allCerts.filter((c) => c.status === 'superseded');
          return (
            <>
              {lactCerts.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[13px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Lactation Certificates
                  </h3>
                  <div className="space-y-2">
                    {lactCerts.map((lc) => (
                      <div
                        key={lc.id}
                        className="rounded-lg border border-[var(--line)] p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="text-[14px]">
                          <span className="font-mono font-bold">{lc.certNumber}</span>{' '}
                          <span className="text-[var(--text-muted)]">
                            · Avg {lc.avgDailyYield?.toFixed(2) ?? '—'} kg/day ·{' '}
                            {lc.verifiedRecordsCount ?? 0} verified records
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            onClick={() => setPreviewCert(lc)}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View certificate
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={certBusy === `${lc.id}:print`}
                            onClick={() => handleCertPdf(lc, 'print')}
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            Print
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={certBusy === `${lc.id}:download`}
                            onClick={() => handleCertPdf(lc, 'download')}
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Download LAC PDF
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentUser.role !== 'farmer' && supersededCerts.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[13px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Previous Superseded Versions ({supersededCerts.length})
                  </h3>
                  <div className="space-y-1.5">
                    {supersededCerts.map((sc) => (
                      <div
                        key={sc.id}
                        className="rounded-lg border border-[var(--line)] bg-[#FAFBF8] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold">{sc.certNumber}</span>
                          <StatusChip status="error" label={`Superseded · v${sc.version}`} />
                          <span className="text-[var(--text-muted)]">
                            Issued {new Date(sc.issuedAt).toLocaleDateString('en-GB')}
                          </span>
                        </div>
                        <a
                          href={`#/verify-cert/${encodeURIComponent(sc.certNumber)}?v=${sc.version}`}
                          className="text-[var(--text-link)] font-bold hover:underline"
                        >
                          Check old QR status
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        })()}

        {!activeCertificate &&
          !(currentUser.role === 'farmer' && data.certificateLockedForFarmer) &&
          (data.certificates?.length ?? 0) === 0 && (
            <p className="text-[14px] text-[var(--text-muted)]">
              No certificate has been issued yet. Certificates are issued automatically once the
              animal is verified.
            </p>
          )}

        {/* Certificate Access Log (staff/CEO/IT admin/accountant only) */}
        {currentUser.role !== 'farmer' && (data.certificateLogs?.length ?? 0) > 0 && (
          <div className="space-y-2 pt-2">
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Certificate Access Log ({data.certificateLogs?.length})
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[var(--line)] max-h-56">
              <table className="w-full border-collapse text-[13px] text-left">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)] sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-bold">When</th>
                    <th className="px-3 py-2 font-bold">Certificate No.</th>
                    <th className="px-3 py-2 font-bold">Action</th>
                    <th className="px-3 py-2 font-bold">User</th>
                    <th className="px-3 py-2 font-bold">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {data.certificateLogs?.map((log, i) => (
                    <tr
                      key={log.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        i % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">
                        {new Date(log.timestamp).toLocaleString('en-KE')}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold">
                        {log.certificateNumber || log.certificateId}
                      </td>
                      <td className="px-3 py-1.5 capitalize font-bold">{log.action}</td>
                      <td className="px-3 py-1.5">
                        {log.actorName} ({log.actorRole})
                      </td>
                      <td className="px-3 py-1.5 text-[var(--text-muted)]">{log.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* Lactation History Table (dairy & dual-purpose animals only; beef animals excluded) */}
      {data.isDairy && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading">
              Lactation History ({data.lactations?.length ?? 0})
            </h2>
            {(data.milkEntries?.length ?? 0) > 0 && (
              <span className="text-[13px] text-[var(--text-muted)]">
                {data.milkEntries!.length} milk record(s) logged
              </span>
            )}
          </div>
          {(data.lactations?.length ?? 0) === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">
              No lactations recorded yet. Staff open the first lactation when a calving is recorded.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
              <table className="w-full border-collapse klba-table-text text-left">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Lactation #</th>
                    <th className="px-4 py-2.5 font-bold">Start date</th>
                    <th className="px-4 py-2.5 font-bold">Start code</th>
                    <th className="px-4 py-2.5 font-bold">Calving herd</th>
                    <th className="px-4 py-2.5 font-bold">Status</th>
                    <th className="px-4 py-2.5 font-bold">Termination date / code</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.lactations ?? []).map((lac, idx) => (
                    <tr
                      key={lac.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold">#{lac.lactationNumber}</td>
                      <td className="px-4 py-2.5 tabular-nums">{lac.calvingDate}</td>
                      <td className="px-4 py-2.5 capitalize">{lac.startCode || 'calving'}</td>
                      <td className="px-4 py-2.5">{lac.calvingHerd || farm?.herdNumber || '—'}</td>
                      <td className="px-4 py-2.5">
                        <StatusChip
                          status={lac.status === 'active' ? 'verified' : 'locked'}
                          label={lac.status}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-[var(--text-muted)]">
                        {lac.endDate
                          ? `${lac.endDate} (${lac.terminationCode || 'ended'})`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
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

      {/* 4-Generation Pedigree Tree */}
      {data.pedigree && (
        <Card className="space-y-4">
          <div>
            <h2 className="klba-section-heading">Pedigree Tree (4 Generations)</h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              Click any sire, dam, grandparent, or great-grandparent to open their record.
            </p>
          </div>
          {(() => {
            const g0 = data.pedigree;
            const s = g0.sire;
            const d = g0.dam;
            const ss = s?.sire ?? null;
            const sd = s?.dam ?? null;
            const ds = d?.sire ?? null;
            const dd = d?.dam ?? null;
            const gen4: Array<{ label: string; node: PedigreeNode | null }> = [
              { label: 'SSS (Sire·Sire·Sire)', node: ss?.sire ?? null },
              { label: 'SSD (Sire·Sire·Dam)', node: ss?.dam ?? null },
              { label: 'SDS (Sire·Dam·Sire)', node: sd?.sire ?? null },
              { label: 'SDD (Sire·Dam·Dam)', node: sd?.dam ?? null },
              { label: 'DSS (Dam·Sire·Sire)', node: ds?.sire ?? null },
              { label: 'DSD (Dam·Sire·Dam)', node: ds?.dam ?? null },
              { label: 'DDS (Dam·Dam·Sire)', node: dd?.sire ?? null },
              { label: 'DDD (Dam·Dam·Dam)', node: dd?.dam ?? null },
            ];
            return (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[820px] grid grid-cols-4 gap-3 items-stretch">
                  <div className="flex flex-col justify-center gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Gen 1 · Subject
                    </p>
                    <PedigreeBox node={g0} roleLabel="Subject" isSubject onOpenAnimal={onOpenAnimal} />
                  </div>
                  <div className="flex flex-col justify-around gap-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Gen 2 · Parents
                    </p>
                    <PedigreeBox node={s} roleLabel="Sire (Father)" onOpenAnimal={onOpenAnimal} />
                    <PedigreeBox node={d} roleLabel="Dam (Mother)" onOpenAnimal={onOpenAnimal} />
                  </div>
                  <div className="flex flex-col justify-around gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Gen 3 · Grandparents
                    </p>
                    <PedigreeBox node={ss} roleLabel="Paternal Grandsire" onOpenAnimal={onOpenAnimal} />
                    <PedigreeBox node={sd} roleLabel="Paternal Granddam" onOpenAnimal={onOpenAnimal} />
                    <PedigreeBox node={ds} roleLabel="Maternal Grandsire" onOpenAnimal={onOpenAnimal} />
                    <PedigreeBox node={dd} roleLabel="Maternal Granddam" onOpenAnimal={onOpenAnimal} />
                  </div>
                  <div className="flex flex-col justify-between gap-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Gen 4 · Great-Grandparents
                    </p>
                    {gen4.map((item) => (
                      <PedigreeBox
                        key={item.label}
                        node={item.node}
                        roleLabel={item.label}
                        onOpenAnimal={onOpenAnimal}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </Card>
      )}

      {/* Offspring List */}
      <Card className="space-y-3">
        <h2 className="klba-section-heading">
          Offspring ({data.offspring?.length ?? 0})
        </h2>
        {!data.offspring || data.offspring.length === 0 ? (
          <p className="text-[14px] text-[var(--text-muted)]">
            No registered offspring linked to this animal yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-3 py-2 font-bold">K Number</th>
                  <th className="px-3 py-2 font-bold">Name</th>
                  <th className="px-3 py-2 font-bold">Ear Tag</th>
                  <th className="px-3 py-2 font-bold">Breed</th>
                  <th className="px-3 py-2 font-bold">Sex</th>
                  <th className="px-3 py-2 font-bold">Birth Date</th>
                  <th className="px-3 py-2 font-bold">Class</th>
                  <th className="px-3 py-2 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.offspring.map((o) => {
                  const chip = mapAnimalStatus(o.status as AnimalStatus);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onOpenAnimal(o.id)}
                      className="cursor-pointer hover:bg-[var(--bg-zebra)]"
                    >
                      <td className="px-3 py-2 whitespace-nowrap">
                        {o.kNumber ? <KNumberTag value={o.kNumber} /> : '—'}
                      </td>
                      <td className="px-3 py-2 font-bold text-[var(--text-link)]">{o.name}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{o.earTag}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{o.breedName}</td>
                      <td className="px-3 py-2 capitalize">{o.sex}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{o.birthDate || '—'}</td>
                      <td className="px-3 py-2 font-bold">{o.animalClass}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <StatusChip status={chip.kind} label={chip.label} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Dairy Performance & Lab Test Results Chart */}
      {data.isDairy && (
        <Card className="space-y-3">
          <div>
            <h2 className="klba-section-heading flex items-center gap-2">
              <Milk className="w-5 h-5 text-[var(--green-700)]" aria-hidden="true" />
              Lactation Yield &amp; Lab Test Results Over Time
            </h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              Tracks total daily milk yield (litres) alongside lab-tested Fat % and Protein %.
            </p>
          </div>
          {!data.performanceSeries || data.performanceSeries.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">
              No milk entries or lab test results recorded for this animal yet.
            </p>
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.performanceSeries} margin={{ top: 10, right: 24, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E0E0E0" />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis yAxisId="yield" fontSize={11} label={{ value: 'Litres', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                  <YAxis yAxisId="pct" orientation="right" fontSize={11} label={{ value: '%', angle: 90, position: 'insideRight', fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line yAxisId="yield" type="monotone" dataKey="totalYield" name="Daily Yield (L)" stroke="#3E7D1F" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line yAxisId="pct" type="monotone" dataKey="fatPercent" name="Fat %" stroke="#7B1113" strokeWidth={2} connectNulls dot={{ r: 3 }} />
                  <Line yAxisId="pct" type="monotone" dataKey="proteinPercent" name="Protein %" stroke="#1D5D88" strokeWidth={2} connectNulls dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}

      {/* Modification History Card */}
      <ModificationHistoryCard
        id="animal-modification-history"
        title="Modification History"
        subtitle="Complete audit trail showing every change made to this animal record, the date & time modified, and who made it."
        entries={modificationHistory}
      />

      {/* Staff Edit Animal Record Modal */}
      {editAnimalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-animal-modal-title"
        >
          <Card className="w-full max-w-3xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <h2 id="edit-animal-modal-title" className="klba-section-heading">
                  Edit Animal Record — {animal.name}
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                  All changes are permanently recorded with your name, role, date &amp; time, and reason.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close edit animal dialog"
                onClick={() => setEditAnimalOpen(false)}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {animal.status === 'verified' && (
              <div className="rounded-lg border border-[#E5B968] bg-[var(--status-pending-bg)] p-3 text-[13px] text-[var(--status-pending-fg)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">Modifying a verified Stud Book record</p>
                  <p>
                    System-assigned identifiers (<strong className="font-mono">{animal.kNumber || '—'}</strong> /{' '}
                    <strong className="font-mono">{animal.regNumber || '—'}</strong>) stay locked — use{' '}
                    <button
                      type="button"
                      className="underline font-bold"
                      onClick={() => {
                        setEditAnimalOpen(false);
                        setCorrectionError(null);
                        setCorrectionOpen(true);
                      }}
                    >
                      Request correction
                    </button>{' '}
                    if those need updating. Active registration and lactation certificates automatically update to reflect every detail saved on this animal.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveAnimalRecord} className="space-y-5">
              <div className="space-y-3">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Identity &amp; Classification
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <TextField
                    id="ea-name"
                    label="Animal name"
                    required
                    value={eaName}
                    onChange={(e) => setEaName(e.target.value)}
                  />
                  <TextField
                    id="ea-eartag"
                    label="Ear tag"
                    required
                    value={eaEarTag}
                    onChange={(e) => setEaEarTag(e.target.value)}
                  />
                  <SelectField
                    id="ea-breed"
                    label="Breed"
                    required
                    value={eaBreedId}
                    onChange={(e) => setEaBreedId(e.target.value)}
                  >
                    {breeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="ea-sex"
                    label="Sex"
                    required
                    value={eaSex}
                    onChange={(e) => setEaSex(e.target.value as 'female' | 'male')}
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </SelectField>
                  <TextField
                    id="ea-dob"
                    label="Date of birth"
                    type="date"
                    value={eaBirthDate}
                    onChange={(e) => setEaBirthDate(e.target.value)}
                  />
                  <TextField
                    id="ea-weight"
                    label="Birth weight (kg)"
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="120"
                    value={eaBirthWeightKg}
                    onChange={(e) => setEaBirthWeightKg(e.target.value)}
                  />
                  <SelectField
                    id="ea-class"
                    label="Animal class"
                    value={eaAnimalClass}
                    onChange={(e) => setEaAnimalClass(e.target.value as AnimalClass)}
                  >
                    <option value="Pool">Pool</option>
                    <option value="Foundation">Foundation</option>
                    <option value="Purebred">Purebred</option>
                    <option value="Pedigree">Pedigree</option>
                  </SelectField>
                  <div className="sm:col-span-2">
                    <TextField
                      id="ea-colour"
                      label="Colour & markings"
                      value={eaColourMarkings}
                      onChange={(e) => setEaColourMarkings(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Parentage
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <ParentPicker
                    id="ea-dam"
                    label="Dam (mother)"
                    sex="female"
                    value={eaDam}
                    excludeId={animal.id}
                    onChange={setEaDam}
                  />
                  <ParentPicker
                    id="ea-sire"
                    label="Sire (father)"
                    sex="male"
                    value={eaSire}
                    excludeId={animal.id}
                    onChange={setEaSire}
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Breeder &amp; Ownership Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <TextField
                    id="ea-breeder-name"
                    label="Breeder / 1st owner name"
                    value={eaBreederName}
                    onChange={(e) => setEaBreederName(e.target.value)}
                  />
                  <TextField
                    id="ea-breeder-addr"
                    label="Breeder address"
                    value={eaBreederAddress}
                    onChange={(e) => setEaBreederAddress(e.target.value)}
                  />
                  <TextField
                    id="ea-owner-name"
                    label="Current owner name"
                    value={eaOwnerName}
                    onChange={(e) => setEaOwnerName(e.target.value)}
                  />
                  <TextField
                    id="ea-owner-addr"
                    label="Current owner address"
                    value={eaOwnerAddress}
                    onChange={(e) => setEaOwnerAddress(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <TextAreaField
                  id="ea-notes"
                  label="Notes"
                  rows={2}
                  value={eaNotes}
                  onChange={(e) => setEaNotes(e.target.value)}
                />
                <TextAreaField
                  id="ea-reason"
                  label={
                    animal.status === 'verified'
                      ? 'Reason for modification (required)'
                      : 'Reason for modification (optional)'
                  }
                  rows={2}
                  required={animal.status === 'verified'}
                  placeholder="e.g. Corrected birth date and ear tag from inspector field sheet"
                  value={eaReason}
                  onChange={(e) => setEaReason(e.target.value)}
                />
              </div>

              {eaError && (
                <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                  {eaError}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setEditAnimalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={eaBusy}>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {eaBusy ? 'Saving changes...' : 'Save changes'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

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

      {correctionOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="correction-modal-title"
        >
          <Card className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 id="correction-modal-title" className="klba-section-heading">
                Request Number Correction
              </h2>
              <button
                type="button"
                aria-label="Close correction dialog"
                onClick={() => setCorrectionOpen(false)}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[14px] text-[var(--text-muted)]">
              K numbers (<strong className="font-mono">{animal.kNumber ?? '—'}</strong>) and herd book numbers (<strong className="font-mono">{animal.regNumber ?? '—'}</strong>) are locked and cannot be edited directly. Submit a request for the CEO to review.
            </p>
            <form onSubmit={handleConfirmCorrection} className="space-y-4">
              <SelectField
                id="cor-field"
                label="Number to correct"
                value={correctionField}
                onChange={(e) => setCorrectionField(e.target.value as typeof correctionField)}
              >
                <option value="kNumber">K Number</option>
                <option value="regNumber">Herd Book Number</option>
                <option value="both">Both K Number &amp; Herd Book Number</option>
                <option value="other">Other registry detail</option>
              </SelectField>
              <TextField
                id="cor-proposed"
                label="Proposed value (optional)"
                placeholder="e.g. K26003778 or 3484.LXXXV"
                value={correctionProposed}
                onChange={(e) => setCorrectionProposed(e.target.value)}
              />
              <TextAreaField
                id="cor-reason"
                label="Reason for correction (required)"
                rows={3}
                placeholder="Describe the discrepancy or old herd book reference..."
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
              />
              {correctionError && (
                <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                  {correctionError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setCorrectionOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={correctionBusy}>
                  {correctionBusy ? 'Submitting...' : 'Send request'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {removalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="removal-modal-title"
        >
          <Card className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 id="removal-modal-title" className="klba-section-heading">
                Request Animal Removal
              </h2>
              <button
                type="button"
                aria-label="Close removal dialog"
                onClick={() => setRemovalOpen(false)}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[14px] text-[var(--text-muted)]">
              Registered animals cannot be deleted by farmers. Submit a removal request for{' '}
              <strong>{animal.name}</strong> ({animal.kNumber ?? animal.earTag}) and KLBA staff will review it.
            </p>
            <form onSubmit={handleConfirmRemoval} className="space-y-4">
              <TextAreaField
                id="rmv-reason"
                label="Reason for removal request (required)"
                rows={3}
                placeholder="e.g. Animal sold, deceased, or entered in error..."
                value={removalReason}
                onChange={(e) => setRemovalReason(e.target.value)}
              />
              {removalError && (
                <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                  {removalError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setRemovalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={removalBusy}>
                  {removalBusy ? 'Submitting...' : 'Send removal request'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Edit Certificate Modal (creates new version if already downloaded) */}
      {editCertOpen && editCertTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-cert-modal-title"
        >
          <Card className="w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 id="edit-cert-modal-title" className="klba-section-heading">
                Edit Certificate — {editCertTarget.certNumber} (v{editCertTarget.version})
              </h2>
              <button
                type="button"
                aria-label="Close edit certificate dialog"
                onClick={() => setEditCertOpen(false)}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">
              If this certificate has already been downloaded, saving creates a new official version
              (v{editCertTarget.version + 1}), marks version {editCertTarget.version} as{' '}
              <strong>superseded</strong>, and updates the public QR verification status.
            </p>
            <form onSubmit={handleConfirmEditCert} className="space-y-3.5">
              <TextField
                id="ec-name"
                label="Animal registered name"
                value={editCertName}
                onChange={(e) => setEditCertName(e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextField
                  id="ec-tag"
                  label="Ear tag"
                  value={editCertTag}
                  onChange={(e) => setEditCertTag(e.target.value)}
                  required
                />
                <TextField
                  id="ec-breed"
                  label="Breed"
                  value={editCertBreed}
                  onChange={(e) => setEditCertBreed(e.target.value)}
                  required
                />
              </div>
              <TextField
                id="ec-owner"
                label="Current owner name"
                value={editCertOwner}
                onChange={(e) => setEditCertOwner(e.target.value)}
                required
              />
              <TextField
                id="ec-owner-addr"
                label="Current owner address"
                value={editCertOwnerAddr}
                onChange={(e) => setEditCertOwnerAddr(e.target.value)}
              />
              <TextAreaField
                id="ec-note"
                label="Reason for edit"
                rows={2}
                value={editCertNote}
                onChange={(e) => setEditCertNote(e.target.value)}
                placeholder="e.g. Corrected spelling of registered name"
              />
              {editCertError && (
                <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                  {editCertError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setEditCertOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={editCertBusy}>
                  {editCertBusy ? 'Saving...' : 'Save certificate'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
      {/* Interactive Society Certificate Preview Modal */}
      {previewCert &&
        createPortal(
          <CertificatePreviewPortal
            onClose={() => setPreviewCert(null)}
          >
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#121914] px-4 py-3 text-white sm:px-6">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  {previewCert.certNumber} · {previewCert.snapshotAnimalName}
                </p>
                <p className="truncate text-xs text-white/70">
                  {getBreedSocietyTheme(previewCert.snapshotBreedName, previewCert.type).societyName} · A4 Landscape
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={certBusy === `${previewCert.id}:print`}
                  onClick={() => void handleCertPdf(previewCert, 'print')}
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  {certBusy === `${previewCert.id}:print` ? 'Preparing...' : 'Print PDF'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={certBusy === `${previewCert.id}:download`}
                  onClick={() => void handleCertPdf(previewCert, 'download')}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {certBusy === `${previewCert.id}:download` ? 'Downloading...' : 'Download PDF'}
                </Button>
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  aria-label="Close certificate preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 text-white hover:bg-white/15"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div
              className="flex-1 overflow-auto p-4 sm:p-8"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPreviewCert(null);
              }}
            >
              <div className="klba-cert-sheet-enter mx-auto max-w-[1080px]">
                <CertificateTemplateCard data={certificateToTemplateData(previewCert)} />
              </div>
            </div>
          </CertificatePreviewPortal>,
          document.body
        )}
    </div>
  );
}

function CertificatePreviewPortal({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const prevActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (prevActive) {
        window.requestAnimationFrame(() => prevActive.focus());
      }
    };
  }, [onClose]);

  return (
    <div
      className="klba-backdrop-enter fixed inset-0 z-[100] flex flex-col bg-[#0F1411]/82 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Certificate Preview"
    >
      {children}
    </div>
  );
}
