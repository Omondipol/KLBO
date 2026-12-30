import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  FileUp,
  Lock,
  MapPin,
  MessageSquareWarning,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonCard,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  TextField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import { LastModifiedBadge, ModificationHistoryCard } from '../ds/ModificationInfo';
import { FarmMapPicker } from '../onboarding/FarmMapPicker';
import { ApiError, foundationApi } from '../../lib/foundationApi';
import type {
  Animal,
  Breed,
  BreedPurpose,
  Farm,
  Farmer,
  FarmerAccountType,
  FarmStatus,
  FeeScheduleItem,
  Invoice,
  Receipt,
  RecordModificationEntry,
  User,
} from '../../domain/types';

function mapFarmStatus(status: FarmStatus): { kind: StatusKind; label: string } {
  switch (status) {
    case 'verified':
      return { kind: 'verified', label: 'Verified' };
    case 'paid':
      return { kind: 'pending', label: 'Paid · Awaiting verification' };
    case 'needs_information':
      return { kind: 'pending', label: 'Needs information' };
    case 'blocked':
      return { kind: 'error', label: 'Blocked' };
    default:
      return { kind: 'locked', label: 'Draft' };
  }
}

const SPECIES_OPTIONS = [
  { value: 'cattle', label: 'Cattle' },
  { value: 'goat', label: 'Goats' },
  { value: 'sheep', label: 'Sheep' },
  { value: 'camel', label: 'Camels' },
  { value: 'pig', label: 'Pigs' },
];

/* -------------------------------------------------------------------------- */
/* FARMS LIST (#/farms)                                                        */
/* -------------------------------------------------------------------------- */

export function FarmsListPage({
  currentUser,
  onNavigateHome,
  onOpenFarm,
  onRegisterFarm,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenFarm: (id: string) => void;
  onRegisterFarm: () => void;
}) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [registrationFeeKes, setRegistrationFeeKes] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FarmStatus>('all');

  useEffect(() => {
    foundationApi
      .listFarms()
      .then((res) => {
        setFarms(res.farms);
        setRegistrationFeeKes(res.registrationFeeKes);
      })
      .finally(() => setLoading(false));
  }, []);

  const canCreateFarm =
    currentUser.role === 'farmer' ||
    currentUser.role === 'staff' ||
    currentUser.role === 'ceo';

  const filteredFarms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return farms.filter((f) => {
      const st = f.status ?? (f.verified ? 'verified' : 'draft');
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return [f.name, f.herdNumber || '', f.county, f.subCounty, f.ward || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [farms, query, statusFilter]);

  const statusTabs: { id: 'all' | FarmStatus; label: string }[] = [
    { id: 'all', label: `All (${farms.length})` },
    {
      id: 'verified',
      label: `Verified (${farms.filter((f) => (f.status ?? (f.verified ? 'verified' : 'draft')) === 'verified').length})`,
    },
    {
      id: 'paid',
      label: `Awaiting verification (${farms.filter((f) => f.status === 'paid').length})`,
    },
    {
      id: 'draft',
      label: `Draft (${farms.filter((f) => (f.status ?? (f.verified ? 'verified' : 'draft')) === 'draft').length})`,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Farms' },
            ]}
          />
          <h1 className="klba-page-title">Farms</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Registered livestock farms, Herd Numbers, and verification status.
            {typeof registrationFeeKes === 'number' && canCreateFarm && currentUser.role !== 'staff' && (
              <> Registration fee: <strong className="tabular-nums">KES {registrationFeeKes.toLocaleString()}</strong> per farm.</>
            )}
          </p>
        </div>
        {canCreateFarm && (
          <Button variant="primary" onClick={onRegisterFarm}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Register New Farm
          </Button>
        )}
      </div>

      {!loading && farms.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-md">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search farms"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search farm name, herd number, or county..."
                className="w-full min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-10 pr-9 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all hover:border-[var(--line-strong)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <span className="text-[13px] text-[var(--text-muted)] tabular-nums">
              {filteredFarms.length} of {farms.length} farms
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 border-b border-[var(--line)]">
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
      )}

      {loading ? (
        <SkeletonTable rows={3} />
      ) : farms.length === 0 ? (
        <EmptyState
          message="No farms registered yet."
          actionLabel={canCreateFarm ? 'Register your first farm' : 'Return to Dashboard'}
          onAction={canCreateFarm ? onRegisterFarm : onNavigateHome}
        />
      ) : filteredFarms.length === 0 ? (
        <EmptyState
          message="No farms match your current search or filter."
          actionLabel="Clear filters"
          onAction={() => {
            setQuery('');
            setStatusFilter('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredFarms.map((farm) => {
            const chip = mapFarmStatus(farm.status ?? (farm.verified ? 'verified' : 'draft'));
            return (
              <button
                key={farm.id}
                type="button"
                onClick={() => onOpenFarm(farm.id)}
                className="text-left rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] hover:border-[var(--green-700)]/50 hover:shadow-[var(--shadow-sm)] transition-all duration-150 space-y-3 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="klba-section-heading truncate group-hover:text-[var(--text-heading)] transition-colors">
                      {farm.name}
                    </h2>
                    <p className="text-[13px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      <span className="truncate">
                        {farm.county}, {farm.subCounty}
                        {farm.ward ? `, ${farm.ward} Ward` : ''}
                      </span>
                    </p>
                  </div>
                  <StatusChip status={chip.kind} label={chip.label} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    {farm.herdNumber ? (
                      <KNumberTag value={`Herd ${farm.herdNumber}`} />
                    ) : (
                      <span className="text-[var(--text-muted)]">Herd No. pending</span>
                    )}
                    {farm.sizeAcres ? (
                      <span className="text-[var(--text-muted)] tabular-nums">
                        · {farm.sizeAcres} acres
                      </span>
                    ) : null}
                    {farm.productionType ? (
                      <span className="text-[var(--text-muted)] capitalize">
                        · {farm.productionType}
                      </span>
                    ) : null}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--text-link)] shrink-0">
                    Open
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SINGLE FARM DETAIL (#/farms/:id)                                            */
/* -------------------------------------------------------------------------- */

export function FarmDetailPage({
  farmId,
  currentUser,
  onBack,
  onNavigateHome,
  onAddAnimal,
  onOpenAnimal,
  onShowToast,
}: {
  farmId: string;
  currentUser: User;
  onBack: () => void;
  onNavigateHome: () => void;
  onAddAnimal?: (farmId: string) => void;
  onOpenAnimal?: (animalId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [farm, setFarm] = useState<Farm | null>(null);
  const [farmer, setFarmer] = useState<Farmer | null>(null);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [registrationInvoice, setRegistrationInvoice] = useState<Invoice | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [registrationFeeKes, setRegistrationFeeKes] = useState<number>(2500);
  const [canAddAnimal, setCanAddAnimal] = useState(false);

  // Editable farm fields
  const [name, setName] = useState('');
  const [county, setCounty] = useState('');
  const [subCounty, setSubCounty] = useState('');
  const [ward, setWard] = useState('');
  const [physicalLocation, setPhysicalLocation] = useState('');
  const [sizeAcres, setSizeAcres] = useState('');
  const [speciesKept, setSpeciesKept] = useState<string[]>(['cattle']);
  const [productionType, setProductionType] = useState<BreedPurpose>('dairy');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [farmEditReason, setFarmEditReason] = useState('');
  const [modificationHistory, setModificationHistory] = useState<RecordModificationEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [printingSheet, setPrintingSheet] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Staff Edit Owner/Farmer modal state
  const [editOwnerOpen, setEditOwnerOpen] = useState(false);
  const [owFullName, setOwFullName] = useState('');
  const [owAccountType, setOwAccountType] = useState<FarmerAccountType>('individual');
  const [owNationalId, setOwNationalId] = useState('');
  const [owPhone, setOwPhone] = useState('');
  const [owEmail, setOwEmail] = useState('');
  const [owCounty, setOwCounty] = useState('');
  const [owPoBox, setOwPoBox] = useState('');
  const [owTown, setOwTown] = useState('');
  const [owPostalCode, setOwPostalCode] = useState('');
  const [owReason, setOwReason] = useState('');
  const [owBusy, setOwBusy] = useState(false);
  const [owError, setOwError] = useState<string | null>(null);

  // Payment state
  const [payMethod, setPayMethod] = useState<'mpesa' | 'card' | 'bank'>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [payRef, setPayRef] = useState('');
  const [bankSlipDataUrl, setBankSlipDataUrl] = useState<string | null>(null);
  const [bankSlipName, setBankSlipName] = useState<string>('');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);

  // Add Animal Modal state (ONLY reachable when farm.status === 'verified')
  const [addAnimalOpen, setAddAnimalOpen] = useState(false);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [animalName, setAnimalName] = useState('');
  const [earTag, setEarTag] = useState('');
  const [breedId, setBreedId] = useState('');
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [birthDate, setBirthDate] = useState('');
  const [savingAnimal, setSavingAnimal] = useState(false);
  const [animalError, setAnimalError] = useState<string | null>(null);

  const isStaffEditor =
    currentUser.role === 'staff' || currentUser.role === 'ceo' || currentUser.role === 'it_admin';
  const canEdit =
    currentUser.role !== 'accountant' && (farm?.status !== 'blocked' || isStaffEditor);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await foundationApi.getFarm(farmId);
      setFarm(res.farm);
      setFarmer(res.farmer);
      setAnimals(res.animals);
      setRegistrationInvoice(res.registrationInvoice);
      setReceipts(res.receipts);
      setRegistrationFeeKes(res.registrationFeeKes ?? 0);
      setCanAddAnimal(res.canAddAnimal);
      setName(res.farm.name);
      setCounty(res.farm.county);
      setSubCounty(res.farm.subCounty);
      setWard(res.farm.ward ?? '');
      setPhysicalLocation(res.farm.physicalLocation ?? '');
      setSizeAcres(res.farm.sizeAcres ? String(res.farm.sizeAcres) : '');
      setSpeciesKept(res.farm.speciesKept?.length ? res.farm.speciesKept : ['cattle']);
      setProductionType(res.farm.productionType ?? 'dairy');
      setLat(res.farm.locationCoords ? String(res.farm.locationCoords.lat) : '');
      setLng(res.farm.locationCoords ? String(res.farm.locationCoords.lng) : '');
      setModificationHistory(res.modificationHistory ?? []);
      setMpesaPhone(res.farmer?.phone ?? currentUser.phone ?? '');
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ status: 500, message: 'Failed to load farm.' });
      }
    } finally {
      setLoading(false);
    }
  }, [farmId, currentUser.phone]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const coords =
        lat.trim() !== '' && lng.trim() !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
          ? { lat: Number(lat), lng: Number(lng) }
          : undefined;
      await foundationApi.updateFarm(farmId, {
        name,
        county,
        subCounty,
        ward,
        physicalLocation,
        locationCoords: coords,
        sizeAcres: sizeAcres ? Number(sizeAcres) : undefined,
        speciesKept,
        productionType,
        editReason: farmEditReason.trim() || undefined,
      });
      setFarmEditReason('');
      onShowToast('success', 'Farm details updated and logged in Modification History.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const openEditOwnerModal = () => {
    if (!farmer) return;
    setOwFullName(farmer.fullName);
    setOwAccountType(
      farmer.accountType ?? (farmer.type === 'business' ? farmer.businessType ?? 'company' : 'individual')
    );
    setOwNationalId(farmer.nationalIdOrReg);
    setOwPhone(farmer.phone);
    setOwEmail(farmer.email);
    setOwCounty(farmer.county);
    setOwPoBox(farmer.postalAddress?.poBox ?? '');
    setOwTown(farmer.postalAddress?.town ?? '');
    setOwPostalCode(farmer.postalAddress?.postalCode ?? '');
    setOwReason('');
    setOwError(null);
    setEditOwnerOpen(true);
  };

  const handleSaveOwner = async (e: FormEvent) => {
    e.preventDefault();
    if (!farmer) return;
    setOwError(null);
    if (!owFullName.trim() || !owNationalId.trim() || !owPhone.trim() || !owEmail.trim()) {
      setOwError('Full name, ID/registration number, phone, and email are required.');
      return;
    }
    setOwBusy(true);
    try {
      await foundationApi.updateFarmer(farmer.id, {
        fullName: owFullName.trim(),
        accountType: owAccountType,
        nationalIdOrReg: owNationalId.trim(),
        phone: owPhone.trim(),
        email: owEmail.trim(),
        county: owCounty.trim(),
        postalAddress: {
          poBox: owPoBox.trim(),
          town: owTown.trim(),
          postalCode: owPostalCode.trim(),
        },
        editReason: owReason.trim() || undefined,
      });
      setEditOwnerOpen(false);
      onShowToast('success', 'Owner details updated and logged in Modification History.');
      await load();
    } catch (err) {
      setOwError(err instanceof Error ? err.message : 'Failed to update owner details.');
    } finally {
      setOwBusy(false);
    }
  };

  const handleBankSlipChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setPayError('Bank slip file must be 5 MB or smaller (PDF, JPG, or PNG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBankSlipDataUrl(reader.result);
        setBankSlipName(file.name);
        setPayError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePayNow = async () => {
    setPayError(null);
    if (payMethod === 'bank' && !bankSlipDataUrl) {
      setPayError('Please upload your bank deposit slip (PDF, JPG, or PNG) before submitting.');
      return;
    }
    setPaying(true);
    try {
      const res = await foundationApi.payFarmFee(farmId, {
        method: payMethod,
        phone: payMethod === 'mpesa' ? mpesaPhone.trim() : undefined,
        reference: payRef.trim() || undefined,
        bankSlipDataUrl: payMethod === 'bank' ? (bankSlipDataUrl ?? undefined) : undefined,
        bankSlipName: payMethod === 'bank' ? bankSlipName : undefined,
      });
      setLastReceipt(res.receipt);
      onShowToast(
        'success',
        `Payment received (${res.receipt.receiptNumber}). Receipt PDF created and emailed.`
      );
      await load();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setPaying(false);
    }
  };

  const handleResubmit = async () => {
    setResubmitting(true);
    try {
      await foundationApi.resubmitFarm(farmId);
      onShowToast('success', 'Farm resubmitted for recording officer review.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not resubmit farm.');
    } finally {
      setResubmitting(false);
    }
  };

  const openAddAnimalModal = async () => {
    setAnimalError(null);
    setAnimalName('');
    setEarTag('');
    setBirthDate('');
    setSex('female');
    setAddAnimalOpen(true);
    if (breeds.length === 0) {
      try {
        const res = await foundationApi.listBreeds();
        setBreeds(res.breeds);
        if (res.breeds[0]) setBreedId(res.breeds[0].id);
      } catch {
        setAnimalError('Could not load breeds list.');
      }
    }
  };

  const handleCreateAnimal = async (e: FormEvent) => {
    e.preventDefault();
    setAnimalError(null);
    if (!animalName.trim() || !earTag.trim() || !breedId || !birthDate) {
      setAnimalError('Complete all required animal fields.');
      return;
    }
    setSavingAnimal(true);
    try {
      await foundationApi.createAnimal({
        farmId,
        name: animalName.trim(),
        earTag: earTag.trim(),
        breedId,
        sex,
        birthDate,
      });
      setAddAnimalOpen(false);
      onShowToast('success', 'Animal registered on this farm.');
      await load();
    } catch (err) {
      setAnimalError(err instanceof Error ? err.message : 'Could not register animal.');
    } finally {
      setSavingAnimal(false);
    }
  };

  if (loading) return <SkeletonCard />;

  if (error || !farm) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Farms', onClick: onBack },
            { label: farmId },
          ]}
        />
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] space-y-3">
          <div className="flex items-center gap-2 text-[var(--status-error-fg)]">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            <h1 className="klba-page-title">Access Denied</h1>
          </div>
          <p className="text-[15px] text-[var(--status-error-fg)]">
            {error?.message ?? 'Farm record not found.'}
          </p>
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to my farms
          </Button>
        </Card>
      </div>
    );
  }

  const chip = mapFarmStatus(farm.status ?? (farm.verified ? 'verified' : 'draft'));
  const showAddAnimalButton = canAddAnimal && farm.status === 'verified';
  const showPaymentPanel =
    !farm.registrationFeePaid &&
    farm.status !== 'blocked' &&
    (currentUser.role === 'farmer' || currentUser.role === 'ceo' || currentUser.role === 'accountant');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Farms', onClick: onBack },
              { label: farm.name },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="klba-page-title">{farm.name}</h1>
            <StatusChip status={chip.kind} label={chip.label} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[14px]">
            {farm.herdNumber && (
              <span className="inline-flex items-center rounded-full bg-[#B0E888] px-3 py-0.5 font-bold text-[#111111] tabular-nums">
                Herd Number: {farm.herdNumber}
              </span>
            )}
            {farm.verified && farm.verifiedAt && (
              <span className="inline-flex items-center gap-1.5 text-[var(--status-verified-fg)] font-bold">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Farm Verified {new Date(farm.verifiedAt).toLocaleDateString('en-KE')}
                {farm.verifiedByName ? ` · ${farm.verifiedByName}` : ''}
              </span>
            )}
            {farmer && (
              <span className="inline-flex flex-wrap items-center gap-1.5 text-[var(--text-muted)]">
                Owner: <strong className="text-[var(--text-primary)]">{farmer.fullName}</strong>
                {farmer.phone && <span>· {farmer.phone}</span>}
                {farmer.email && <span>· {farmer.email}</span>}
                {farmer.verified && <StatusChip status="verified" label="Verified" />}
              </span>
            )}
          </div>
          {(farm.lastModifiedAt || modificationHistory[0]?.modifiedAt) && (
            <div className="pt-0.5">
              <LastModifiedBadge
                modifiedAt={farm.lastModifiedAt ?? modificationHistory[0]?.modifiedAt}
                modifiedByName={farm.lastModifiedByName ?? modificationHistory[0]?.modifiedByName}
                modifiedByRole={farm.lastModifiedByRole ?? modificationHistory[0]?.modifiedByRole}
                reason={farm.lastModifiedReason ?? modificationHistory[0]?.reason}
                onViewHistory={
                  modificationHistory.length > 0
                    ? () =>
                        document
                          .getElementById('farm-modification-history')
                          ?.scrollIntoView({ behavior: 'smooth' })
                    : undefined
                }
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={printingSheet}
            onClick={async () => {
              setPrintingSheet(true);
              try {
                await foundationApi.downloadFarmDetailsSheetPdf(
                  farm.id,
                  `Farm-Details-${(farm.herdNumber || farm.name).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
                  true
                );
              } catch (err) {
                onShowToast('error', err instanceof Error ? err.message : 'Could not print farm sheet.');
              } finally {
                setPrintingSheet(false);
              }
            }}
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            {printingSheet ? 'Preparing...' : 'Print details'}
          </Button>
          <Button
            variant="secondary"
            disabled={exportingCsv}
            onClick={async () => {
              setExportingCsv(true);
              try {
                await foundationApi.downloadFarmAnimalsCsv(
                  farm.id,
                  `Farm-Animals-${(farm.herdNumber || farm.name).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`
                );
                onShowToast('success', 'Exported registered animals to Excel CSV.');
              } catch (err) {
                onShowToast('error', err instanceof Error ? err.message : 'Could not export animals.');
              } finally {
                setExportingCsv(false);
              }
            }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            {exportingCsv ? 'Exporting...' : 'Export to Excel'}
          </Button>
          {/* Add animal button appears ONLY when the farm is verified */}
          {showAddAnimalButton && (
            <Button
              variant="primary"
              onClick={() => (onAddAnimal ? onAddAnimal(farm.id) : void openAddAnimalModal())}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add animal
            </Button>
          )}
        </div>
      </div>

      {/* Needs Information Banner */}
      {farm.status === 'needs_information' && (
        <Card className="border-[#B26A00] bg-[var(--status-pending-bg)] space-y-3">
          <div className="flex items-start gap-2.5 text-[var(--status-pending-fg)]">
            <MessageSquareWarning className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold text-[15px]">More information requested by the recording officer</p>
              <p className="text-[14px]">
                {farm.infoRequestNote || 'Please review and update your farm details, then resubmit.'}
              </p>
            </div>
          </div>
          {canEdit && (
            <Button variant="primary" onClick={handleResubmit} disabled={resubmitting}>
              {resubmitting ? 'Resubmitting...' : 'Resubmit for verification'}
            </Button>
          )}
        </Card>
      )}

      {/* Blocked Banner */}
      {farm.status === 'blocked' && (
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]">
          <p className="font-bold">This farm account is currently blocked. Contact KLBA Nakuru HQ for assistance.</p>
        </Card>
      )}

      {/* Registration Fee Payment Panel */}
      {showPaymentPanel && (
        <Card className="p-6 space-y-5 border-[#3E7D1F]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="klba-section-heading">Farm Registration Fee</h2>
              <p className="text-[14px] text-[var(--text-muted)] mt-0.5">
                {registrationInvoice
                  ? `Invoice ${registrationInvoice.invoiceNumber}`
                  : 'Complete payment to notify the recording officer in your region.'}
              </p>
            </div>
            <p className="text-[22px] font-bold text-[var(--maroon)] tabular-nums">
              KES {(registrationInvoice?.totalKes ?? registrationFeeKes).toLocaleString()}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'mpesa', label: 'M-Pesa STK Push', icon: Smartphone },
                { id: 'card', label: 'Card', icon: CreditCard },
                { id: 'bank', label: 'Bank Slip Upload', icon: FileUp },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = payMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPayMethod(opt.id);
                    setPayError(null);
                  }}
                  className={`flex items-center justify-center gap-2 min-h-[48px] rounded-lg border px-3 text-[14px] font-bold transition-colors ${
                    active
                      ? 'bg-[#B0E888] border-[#3E7D1F] text-[#111111]'
                      : 'bg-[var(--bg-surface)] border-[var(--line)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {payMethod === 'mpesa' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="pay-mpesa-phone"
                label="M-Pesa phone number"
                placeholder="+254712345678"
                value={mpesaPhone}
                onChange={(e) => setMpesaPhone(e.target.value)}
              />
              <TextField
                id="pay-mpesa-ref"
                label="Reference (optional)"
                placeholder="Generated automatically if blank"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
          )}

          {payMethod === 'card' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="pay-card-ref"
                label="Card authorization reference (optional)"
                placeholder="Generated automatically if blank"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
          )}

          {payMethod === 'bank' && (
            <div className="space-y-3">
              <TextField
                id="pay-bank-ref"
                label="Bank deposit reference (optional)"
                placeholder="e.g. KCB-2026-8841"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
              <div className="space-y-1.5">
                <label
                  htmlFor="pay-bank-slip"
                  className="block text-[14px] font-bold text-[var(--text-primary)]"
                >
                  Upload bank slip (PDF, JPG, or PNG, max 5 MB){' '}
                  <span className="text-[var(--text-heading)]">*</span>
                </label>
                <label
                  htmlFor="pay-bank-slip"
                  className="flex items-center justify-center gap-2 min-h-[56px] rounded-lg border border-dashed border-[var(--green-700)] bg-[var(--bg-zebra)] px-4 cursor-pointer text-[14px] font-bold hover:opacity-90"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>{bankSlipName || 'Choose bank slip file'}</span>
                </label>
                <input
                  id="pay-bank-slip"
                  type="file"
                  accept="image/png,image/jpeg,application/pdf"
                  className="sr-only"
                  onChange={handleBankSlipChange}
                />
              </div>
            </div>
          )}

          {payError && (
            <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
              {payError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" disabled={paying} onClick={handlePayNow}>
              {paying
                ? 'Processing payment...'
                : `Pay now — KES ${(registrationInvoice?.totalKes ?? registrationFeeKes).toLocaleString()}`}
            </Button>
          </div>
        </Card>
      )}

      {/* Newly Issued Receipt Confirmation */}
      {lastReceipt && (
        <Card className="border-[var(--green-700)] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)] space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">
                Payment confirmed — Receipt {lastReceipt.receiptNumber}
              </p>
              <p className="text-[14px]">
                KES {lastReceipt.amountKes.toLocaleString()} paid via {lastReceipt.method.toUpperCase()}. A PDF copy has been emailed to you and the regional recording officer has been notified.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => foundationApi.openReceiptPdf(lastReceipt.id, lastReceipt.receiptNumber, true)}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Download receipt PDF
            </Button>
            <Button
              variant="secondary"
              onClick={() => foundationApi.openReceiptPdf(lastReceipt.id, lastReceipt.receiptNumber, false)}
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              Open PDF
            </Button>
          </div>
        </Card>
      )}

      {/* Farm Details Form */}
      <Card className="space-y-5">
        <h2 className="klba-section-heading">Farm Details</h2>
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <TextField
              id="farm-name"
              label="Farm name"
              required
              disabled={!canEdit}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              id="farm-county"
              label="County"
              required
              disabled={!canEdit}
              value={county}
              onChange={(e) => setCounty(e.target.value)}
            />
            <TextField
              id="farm-subcounty"
              label="Sub-county"
              required
              disabled={!canEdit}
              value={subCounty}
              onChange={(e) => setSubCounty(e.target.value)}
            />
            <TextField
              id="farm-ward"
              label="Ward"
              disabled={!canEdit}
              value={ward}
              onChange={(e) => setWard(e.target.value)}
            />
            <TextField
              id="farm-landmark"
              label="Physical location"
              disabled={!canEdit}
              value={physicalLocation}
              onChange={(e) => setPhysicalLocation(e.target.value)}
            />
            <TextField
              id="farm-acres"
              label="Size (acres)"
              type="number"
              step="any"
              disabled={!canEdit}
              value={sizeAcres}
              onChange={(e) => setSizeAcres(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <span className="block text-[14px] font-bold">Species kept</span>
              <div className="flex flex-wrap gap-2">
                {SPECIES_OPTIONS.map((opt) => {
                  const active = speciesKept.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setSpeciesKept((prev) =>
                          prev.includes(opt.value)
                            ? prev.filter((x) => x !== opt.value)
                            : [...prev, opt.value]
                        )
                      }
                      className={`min-h-[38px] rounded-lg border px-3 text-[13px] font-bold ${
                        active
                          ? 'bg-[#B0E888] border-[#3E7D1F] text-[#111111]'
                          : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      } disabled:opacity-60`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <SelectField
              id="farm-production"
              label="Production type"
              disabled={!canEdit}
              value={productionType}
              onChange={(e) => setProductionType(e.target.value as BreedPurpose)}
            >
              <option value="dairy">Dairy</option>
              <option value="beef">Beef</option>
              <option value="both">Both</option>
            </SelectField>
          </div>

          <div className="pt-2 border-t border-[var(--line)]">
            <FarmMapPicker
              lat={lat}
              lng={lng}
              county={county}
              placeLabel={name || 'Farm location'}
              readOnly={!canEdit}
              onChange={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
              }}
              label="Farm GPS Location"
            />
          </div>

          {canEdit && (isStaffEditor || farm.status === 'verified') && (
            <div className="pt-2 border-t border-[var(--line)]">
              <TextAreaField
                id="farm-edit-reason"
                label="Reason for modification (optional — shown in Modification History)"
                rows={2}
                placeholder="e.g. Updated physical directions and farm acreage after site visit"
                value={farmEditReason}
                onChange={(e) => setFarmEditReason(e.target.value)}
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save farm changes'}
              </Button>
            )}
            <Button variant="secondary" onClick={onBack}>
              Back to farms
            </Button>
          </div>
        </form>
      </Card>

      {/* Owner / Farmer Information Card */}
      {farmer && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="klba-section-heading">Owner / Farmer Details</h2>
              {farmer.lastModifiedAt && (
                <div className="mt-1.5">
                  <LastModifiedBadge
                    modifiedAt={farmer.lastModifiedAt}
                    modifiedByName={farmer.lastModifiedByName}
                    modifiedByRole={farmer.lastModifiedByRole}
                    reason={farmer.lastModifiedReason}
                  />
                </div>
              )}
            </div>
            {isStaffEditor && (
              <Button variant="secondary" onClick={openEditOwnerModal}>
                <Pencil className="w-4 h-4" aria-hidden="true" />
                Edit owner details
              </Button>
            )}
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-[14px]">
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Full / Business Name
              </dt>
              <dd className="font-semibold text-[var(--text-primary)]">{farmer.fullName}</dd>
            </div>
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Account Type
              </dt>
              <dd className="capitalize font-semibold text-[var(--text-primary)]">
                {farmer.accountType ?? farmer.type}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                National ID / Reg No.
              </dt>
              <dd className="font-mono font-semibold text-[var(--text-primary)]">
                {farmer.nationalIdOrReg}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Phone
              </dt>
              <dd className="font-semibold text-[var(--text-primary)]">{farmer.phone}</dd>
            </div>
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Email
              </dt>
              <dd className="font-semibold text-[var(--text-primary)] break-all">{farmer.email}</dd>
            </div>
            <div>
              <dt className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Postal Address
              </dt>
              <dd className="text-[var(--text-primary)]">
                {farmer.postalAddress
                  ? `P.O. Box ${farmer.postalAddress.poBox}${farmer.postalAddress.postalCode ? `, ${farmer.postalAddress.postalCode}` : ''}, ${farmer.postalAddress.town}`
                  : '—'}
              </dd>
            </div>
          </dl>
        </Card>
      )}

      {/* Payment Status (Staff see Paid only; Farmer/Accountant/CEO/IT see receipts) */}
      {currentUser.role === 'staff' && farm.registrationFeePaid && (
        <Card className="flex items-center justify-between gap-3">
          <div>
            <h2 className="klba-section-heading">Farm Registration Fee</h2>
            <p className="text-[13px] text-[var(--text-muted)]">Payment confirmed for verification.</p>
          </div>
          <StatusChip status="verified" label="Paid" />
        </Card>
      )}
      {currentUser.role !== 'staff' && receipts.length > 0 && (
        <Card className="space-y-3">
          <h2 className="klba-section-heading">Receipts ({receipts.length})</h2>
          <div className="divide-y divide-[var(--line)]">
            {receipts.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-bold tabular-nums">{r.receiptNumber}</p>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    KES {r.amountKes.toLocaleString()} · {r.method.toUpperCase()} · Ref: {r.reference} ·{' '}
                    {new Date(r.issuedAt).toLocaleDateString('en-KE')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => foundationApi.openReceiptPdf(r.id, r.receiptNumber, true)}
                    className="text-[13px] px-3 min-h-[38px]"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    PDF Receipt
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Animals Section */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="klba-section-heading">Registered Animals ({animals.length})</h2>
          {showAddAnimalButton && (
            <Button
              variant="secondary"
              onClick={() => (onAddAnimal ? onAddAnimal(farm.id) : void openAddAnimalModal())}
              className="text-[13px] min-h-[38px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add animal
            </Button>
          )}
        </div>
        {!showAddAnimalButton && farm.status !== 'verified' && (
          <p className="text-[14px] text-[var(--text-muted)]">
            Animals can be added once this farm has been verified by a KLBA recording officer.
          </p>
        )}
        {animals.length === 0 ? (
          <p className="text-[14px] text-[var(--text-muted)] py-2">
            No animals recorded on this farm yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {animals.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onOpenAnimal?.(a.id)}
                className="w-full text-left py-2.5 px-1 -mx-1 rounded-lg hover:bg-[var(--bg-zebra)] flex flex-wrap items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {a.kNumber ? (
                    <KNumberTag value={a.kNumber} />
                  ) : a.tempRef ? (
                    <span className="text-[12px] font-mono text-[var(--text-muted)]">{a.tempRef}</span>
                  ) : (
                    <StatusChip status="locked" label="Draft" />
                  )}
                  <span className="font-bold">{a.name}</span>
                  <span className="text-[13px] text-[var(--text-muted)]">({a.earTag})</span>
                </div>
                <StatusChip
                  status={a.status === 'verified' ? 'verified' : a.status === 'draft' ? 'locked' : 'pending'}
                  label={a.animalClass}
                />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Modification History Card */}
      <ModificationHistoryCard
        id="farm-modification-history"
        title="Modification History"
        subtitle="Permanent audit trail of every change made to this farm or its owner record, with date modified and by whom."
        entries={modificationHistory}
        showEntityBadge
      />

      {/* Staff Edit Owner Details Modal */}
      {editOwnerOpen && farmer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit owner details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <h2 className="klba-section-heading">Edit Owner / Farmer Details</h2>
                <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                  Changes sync with the linked user profile and are permanently logged with date modified and your name.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close owner modal"
                onClick={() => setEditOwnerOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOwner} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <TextField
                  id="ow-name"
                  label="Full / business name"
                  required
                  value={owFullName}
                  onChange={(e) => setOwFullName(e.target.value)}
                />
                <SelectField
                  id="ow-type"
                  label="Account type"
                  value={owAccountType}
                  onChange={(e) => setOwAccountType(e.target.value as FarmerAccountType)}
                >
                  <option value="individual">Individual</option>
                  <option value="company">Company</option>
                  <option value="cooperative">Cooperative</option>
                  <option value="dealer">Dealer</option>
                </SelectField>
                <TextField
                  id="ow-id"
                  label="National ID / Registration no."
                  required
                  value={owNationalId}
                  onChange={(e) => setOwNationalId(e.target.value)}
                />
                <TextField
                  id="ow-county"
                  label="County"
                  required
                  value={owCounty}
                  onChange={(e) => setOwCounty(e.target.value)}
                />
                <TextField
                  id="ow-phone"
                  label="Phone number"
                  required
                  value={owPhone}
                  onChange={(e) => setOwPhone(e.target.value)}
                />
                <TextField
                  id="ow-email"
                  label="Email address"
                  type="email"
                  required
                  value={owEmail}
                  onChange={(e) => setOwEmail(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 border-t border-[var(--line)] pt-3">
                <TextField
                  id="ow-pobox"
                  label="P.O. Box"
                  value={owPoBox}
                  onChange={(e) => setOwPoBox(e.target.value)}
                />
                <TextField
                  id="ow-code"
                  label="Postal code"
                  value={owPostalCode}
                  onChange={(e) => setOwPostalCode(e.target.value)}
                />
                <TextField
                  id="ow-town"
                  label="Town"
                  value={owTown}
                  onChange={(e) => setOwTown(e.target.value)}
                />
              </div>
              <TextAreaField
                id="ow-reason"
                label="Reason for modification (optional)"
                rows={2}
                placeholder="e.g. Updated owner phone number and postal address per signed request"
                value={owReason}
                onChange={(e) => setOwReason(e.target.value)}
              />
              {owError && (
                <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                  {owError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setEditOwnerOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={owBusy}>
                  {owBusy ? 'Saving...' : 'Save owner details'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Add Animal Modal */}
      {addAnimalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add animal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold">Add Animal — {farm.name}</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAddAnimalOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {animalError && (
              <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                {animalError}
              </p>
            )}
            <form onSubmit={handleCreateAnimal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextField
                  id="animal-name"
                  label="Animal name"
                  required
                  value={animalName}
                  onChange={(e) => setAnimalName(e.target.value)}
                />
                <TextField
                  id="animal-eartag"
                  label="Ear tag"
                  required
                  value={earTag}
                  onChange={(e) => setEarTag(e.target.value)}
                />
                <SelectField
                  id="animal-breed"
                  label="Breed"
                  required
                  value={breedId}
                  onChange={(e) => setBreedId(e.target.value)}
                >
                  {breeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="animal-sex"
                  label="Sex"
                  required
                  value={sex}
                  onChange={(e) => setSex(e.target.value as 'female' | 'male')}
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </SelectField>
              </div>
              <TextField
                id="animal-dob"
                label="Date of birth"
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setAddAnimalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={savingAnimal}>
                  {savingAnimal ? 'Saving...' : 'Save animal'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ACCOUNTS (ACCOUNTANT & CEO WRITE; IT ADMIN STRICTLY READ-ONLY)              */
/* -------------------------------------------------------------------------- */

export function AccountsFoundationPage({
  onNavigateHome,
  onShowToast,
}: {
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [fees, setFees] = useState<FeeScheduleItem[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foundationApi.getAccounts();
      setCanEdit(res.canEdit);
      setFees(res.feeSchedule);
      setInvoices(res.invoices);
      setReceipts(res.receipts);
      const map: Record<string, string> = {};
      for (const f of res.feeSchedule) map[f.id] = String(f.amountKes);
      setDraftAmounts(map);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveFee = async (id: string) => {
    const val = Number(draftAmounts[id]);
    try {
      await foundationApi.updateFee(id, val);
      onShowToast('success', 'Fee updated.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Unable to update fee.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Accounts & Billing' },
          ]}
        />
        <h1 className="klba-page-title">Accounts &amp; Billing</h1>
        {!canEdit && (
          <p className="text-[14px] text-[var(--status-pending-fg)] bg-[var(--status-pending-bg)] border border-[#B26A00] rounded-lg px-3 py-2 mt-2 inline-flex items-center gap-2 font-bold">
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            Read-only access. Contact Accounts or the CEO to make changes.
          </p>
        )}
      </div>

      {loading ? (
        <SkeletonTable rows={5} />
      ) : (
        <>
          <Card className="space-y-4">
            <h2 className="klba-section-heading">Fee Schedule</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse klba-table-text text-left">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Code</th>
                    <th className="px-4 py-2.5 font-bold">Description</th>
                    <th className="px-4 py-2.5 font-bold">Amount (KES)</th>
                    <th className="px-4 py-2.5 font-bold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {fees.map((f, idx) => (
                    <tr
                      key={f.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono">{f.code}</td>
                      <td className="px-4 py-2.5">{f.label}</td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {canEdit ? (
                          <input
                            aria-label={`Amount for ${f.label}`}
                            type="number"
                            min={0}
                            value={draftAmounts[f.id] ?? String(f.amountKes)}
                            onChange={(e) =>
                              setDraftAmounts((prev) => ({ ...prev, [f.id]: e.target.value }))
                            }
                            className="w-32 min-h-[38px] rounded border border-[var(--line)] bg-[var(--bg-surface)] px-2 tabular-nums"
                          />
                        ) : (
                          `KES ${f.amountKes.toLocaleString()}`
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {canEdit ? (
                          <Button
                            variant="primary"
                            onClick={() => handleSaveFee(f.id)}
                            className="text-[13px] px-3 min-h-[36px]"
                          >
                            Save
                          </Button>
                        ) : (
                          <StatusChip status="locked" label="Read-only" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="klba-section-heading">Invoices ({invoices.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse klba-table-text text-left">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Invoice No.</th>
                    <th className="px-4 py-2.5 font-bold">Purpose</th>
                    <th className="px-4 py-2.5 font-bold">Total (KES)</th>
                    <th className="px-4 py-2.5 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv, idx) => (
                    <tr
                      key={inv.id}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono">{inv.invoiceNumber}</td>
                      <td className="px-4 py-2.5">{inv.lines[0]?.description ?? inv.purpose}</td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {inv.totalKes.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusChip
                          status={
                            inv.status === 'paid' || inv.status === 'credited'
                              ? 'verified'
                              : inv.status === 'reversed'
                              ? 'error'
                              : 'pending'
                          }
                          label={inv.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {receipts.length > 0 && (
            <Card className="space-y-4">
              <h2 className="klba-section-heading">Receipts ({receipts.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse klba-table-text text-left">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Receipt No.</th>
                      <th className="px-4 py-2.5 font-bold">Herd No.</th>
                      <th className="px-4 py-2.5 font-bold">Amount (KES)</th>
                      <th className="px-4 py-2.5 font-bold">Reference</th>
                      <th className="px-4 py-2.5 font-bold">PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((r, idx) => (
                      <tr
                        key={r.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono">{r.receiptNumber}</td>
                        <td className="px-4 py-2.5 tabular-nums">{r.herdNumber || '—'}</td>
                        <td className="px-4 py-2.5 tabular-nums">{r.amountKes.toLocaleString()}</td>
                        <td className="px-4 py-2.5 font-mono text-[13px]">{r.reference}</td>
                        <td className="px-4 py-2.5">
                          <Button
                            variant="secondary"
                            onClick={() => foundationApi.openReceiptPdf(r.id, r.receiptNumber, true)}
                            className="text-[13px] px-3 min-h-[34px]"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            PDF
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
