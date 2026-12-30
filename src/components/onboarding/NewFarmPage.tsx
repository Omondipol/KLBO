import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import { FarmMapPicker } from './FarmMapPicker';
import { ApiError, foundationApi, type OnboardingConfig } from '../../lib/foundationApi';
import type { BreedPurpose, Farmer, User } from '../../domain/types';

interface NewFarmPageProps {
  currentUser: User;
  onNavigateHome: () => void;
  onBackToFarms: () => void;
  onCreated: (farmId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

const DEFAULT_SPECIES = [
  { value: 'cattle', label: 'Cattle' },
  { value: 'goats', label: 'Dairy Goats' },
  { value: 'sheep', label: 'Sheep' },
  { value: 'pigs', label: 'Pigs' },
  { value: 'camels', label: 'Camels' },
];

const DEFAULT_COUNTIES = [
  'Nakuru', 'Laikipia', 'Nyeri', 'Kiambu', 'Uasin Gishu', 'Kericho', 'Nairobi', 'Meru', 'Kisumu', 'Kilifi',
];

export function NewFarmPage({
  currentUser,
  onNavigateHome,
  onBackToFarms,
  onCreated,
  onShowToast,
}: NewFarmPageProps) {
  const [config, setConfig] = useState<OnboardingConfig | null>(null);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [farmerId, setFarmerId] = useState('');
  const [name, setName] = useState('');
  const [county, setCounty] = useState('Nakuru');
  const [subCounty, setSubCounty] = useState('');
  const [ward, setWard] = useState('');
  const [physicalLocation, setPhysicalLocation] = useState('');
  const [lat, setLat] = useState('-0.303100');
  const [lng, setLng] = useState('36.080000');
  const [sizeAcres, setSizeAcres] = useState('');
  const [speciesKept, setSpeciesKept] = useState<string[]>(['cattle']);
  const [productionType, setProductionType] = useState<BreedPurpose>('dairy');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFarmer = currentUser.role === 'farmer';
  const hideFeeFigures = currentUser.role === 'staff';

  useEffect(() => {
    foundationApi
      .getOnboardingConfig()
      .then((c) => setConfig(c))
      .catch(() => undefined);
    if (!isFarmer) {
      foundationApi
        .listFarmers()
        .then((res) => {
          setFarmers(res.farmers);
          if (res.farmers[0]) {
            setFarmerId((prev) => prev || res.farmers[0].id);
          }
        })
        .catch(() => undefined);
    }
  }, [isFarmer]);

  const counties = config?.counties ?? DEFAULT_COUNTIES;
  const speciesOptions = config?.speciesOptions ?? DEFAULT_SPECIES;
  const feeKes = hideFeeFigures ? undefined : config?.farmRegistrationFeeKes;

  const toggleSpecies = (val: string) => {
    setSpeciesKept((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Enter the farm name.');
      return;
    }
    if (!subCounty.trim()) {
      setError('Enter the sub-county.');
      return;
    }
    if (!ward.trim()) {
      setError('Enter the ward.');
      return;
    }
    const acres = Number(sizeAcres);
    if (!Number.isFinite(acres) || acres <= 0) {
      setError('Enter a valid farm size in acres.');
      return;
    }
    if (speciesKept.length === 0) {
      setError('Select at least one livestock species kept on this farm.');
      return;
    }

    const parsedLat = lat.trim() !== '' ? Number(lat) : NaN;
    const parsedLng = lng.trim() !== '' ? Number(lng) : NaN;
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setError('Place the farm pin on the map or enter valid GPS coordinates.');
      return;
    }

    if (!isFarmer && !farmerId) {
      setError('Select the farmer / breeder account for this farm.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await foundationApi.createFarm({
        ...(isFarmer ? {} : { farmerId }),
        name: name.trim(),
        county,
        subCounty: subCounty.trim(),
        ward: ward.trim(),
        physicalLocation: physicalLocation.trim(),
        locationCoords: { lat: parsedLat, lng: parsedLng },
        sizeAcres: acres,
        speciesKept,
        productionType,
      });
      onShowToast(
        'success',
        hideFeeFigures
          ? 'Farm saved and registered. Payment can be completed to proceed to verification.'
          : `Farm saved. Complete the KES ${res.registrationFeeKes.toLocaleString()} registration fee to submit for verification.`
      );
      onCreated(res.farm.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not register farm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Farms', onClick: onBackToFarms },
            { label: 'Register Farm' },
          ]}
        />
        <h1 className="klba-page-title">Register a Farm</h1>
        <p className="text-[15px] text-[var(--text-muted)] mt-1">
          Submit your farm details and map location.
          {typeof feeKes === 'number' && (
            <> Registration fee: <strong className="tabular-nums">KES {feeKes.toLocaleString()}</strong>.</>
          )}
        </p>
      </div>

      <Card className="p-6 space-y-6">
        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: 'var(--status-error-bg)',
              color: 'var(--status-error-fg)',
              borderColor: 'var(--maroon)',
            }}
            className="rounded-lg border px-4 py-3 text-[14px] font-bold"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {!isFarmer && (
              <SelectField
                id="new-farm-farmer"
                label="Farmer / Breeder Account"
                required
                value={farmerId}
                onChange={(e) => setFarmerId(e.target.value)}
              >
                <option value="">Choose farmer…</option>
                {farmers.map((fm) => (
                  <option key={fm.id} value={fm.id}>
                    {fm.fullName} ({fm.county})
                  </option>
                ))}
              </SelectField>
            )}
            <TextField
              id="new-farm-name"
              label="Farm name"
              required
              placeholder="e.g. Menengai Green Pastures"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              id="new-farm-acres"
              label="Farm size (acres)"
              type="number"
              min="0.1"
              step="any"
              required
              placeholder="e.g. 25"
              value={sizeAcres}
              onChange={(e) => setSizeAcres(e.target.value)}
            />
            <SelectField
              id="new-farm-county"
              label="County"
              required
              value={county}
              onChange={(e) => setCounty(e.target.value)}
            >
              {counties.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <TextField
              id="new-farm-subcounty"
              label="Sub-county"
              required
              placeholder="e.g. Nakuru Town East"
              value={subCounty}
              onChange={(e) => setSubCounty(e.target.value)}
            />
            <TextField
              id="new-farm-ward"
              label="Ward"
              required
              placeholder="e.g. Menengai"
              value={ward}
              onChange={(e) => setWard(e.target.value)}
            />
            <TextField
              id="new-farm-location"
              label="Physical location / nearest landmark"
              placeholder="e.g. 4 km off Nakuru–Nyahururu road"
              value={physicalLocation}
              onChange={(e) => setPhysicalLocation(e.target.value)}
            />
          </div>

          <div className="pt-4 border-t border-[var(--line)] space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-[14px] font-bold text-[var(--text-primary)]">
                Livestock species kept <span className="text-[var(--text-heading)]">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {speciesOptions.map((opt) => {
                  const selected = speciesKept.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleSpecies(opt.value)}
                      className={`min-h-[44px] rounded-lg border px-4 text-[14px] font-bold transition-colors ${
                        selected
                          ? 'bg-[#B0E888] border-[#3E7D1F] text-[#111111]'
                          : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[14px] font-bold text-[var(--text-primary)]">
                Production type <span className="text-[var(--text-heading)]">*</span>
              </legend>
              <div className="grid grid-cols-3 gap-2 max-w-md">
                {(
                  [
                    { value: 'dairy', label: 'Dairy' },
                    { value: 'beef', label: 'Beef' },
                    { value: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => {
                  const active = productionType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setProductionType(opt.value)}
                      className={`min-h-[44px] rounded-lg border px-3 text-[14px] font-bold transition-colors ${
                        active
                          ? 'bg-[#B0E888] border-[#3E7D1F] text-[#111111]'
                          : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div className="pt-4 border-t border-[var(--line)]">
            <FarmMapPicker
              lat={lat}
              lng={lng}
              county={county}
              placeLabel={name || 'New farm'}
              onChange={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
              }}
              label="Physical location & GPS pin"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting
                ? 'Saving farm...'
                : hideFeeFigures
                ? 'Save farm'
                : 'Save farm & continue to payment'}
            </Button>
            <Button variant="secondary" onClick={onBackToFarms} disabled={submitting}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
