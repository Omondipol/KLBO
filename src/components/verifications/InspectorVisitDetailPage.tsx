import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonCard,
  StatusChip,
  TextAreaField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type VerificationQueueItem,
} from '../../lib/foundationApi';
import {
  MAX_INSPECTOR_PHOTOS,
  MIN_INSPECTOR_PHOTOS,
  validateInspectorPhotoCount,
} from '../../domain/classRules';
import {
  captureDeviceGps,
  compressPhotoKeepMeta,
  listQueuedInspections,
  saveQueuedInspection,
  shouldHoldForDataSaver,
  type CapturedInspectorPhoto,
} from '../../lib/inspectorOffline';
import { useDataSaverState } from '../../lib/offlineCache';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
} from '../../lib/mapLinks';
import type { AnimalClass, Breed, Sex } from '../../domain/types';

const buildMapLink = buildGoogleMapsPinUrl;

export function InspectorVisitDetailPage({
  vrId,
  onNavigateHome,
  onBack,
  onShowToast,
}: {
  vrId: string;
  onNavigateHome: () => void;
  onBack: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<
    (VerificationQueueItem & { breeds: Breed[] }) | null
  >(null);
  const [photos, setPhotos] = useState<CapturedInspectorPhoto[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [waitingToSend, setWaitingToSend] = useState(false);
  const {
    enabled: dataSaver,
    isAuto: dataSaverAuto,
    setEnabled: setDataSaverEnabled,
  } = useDataSaverState();

  // Confirmation fields
  const [breedId, setBreedId] = useState('');
  const [sex, setSex] = useState<Sex>('female');
  const [earTag, setEarTag] = useState('');
  const [animalClass, setAnimalClass] = useState<AnimalClass>('Foundation');
  const [comments, setComments] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [detail, queued] = await Promise.all([
        foundationApi.getVerification(vrId),
        listQueuedInspections(),
      ]);
      setData(detail);
      if (detail.animal) {
        setBreedId(detail.animal.breedId);
        setSex(detail.animal.sex);
        setEarTag(detail.animal.earTag);
        setAnimalClass(detail.animal.animalClass);
      }
      const existingQueue = queued.find((q) => q.vrId === vrId);
      if (existingQueue) {
        setWaitingToSend(true);
        setComments(existingQueue.payload.notes);
        setBreedId(existingQueue.payload.confirmedBreedId);
        setSex(existingQueue.payload.confirmedSex);
        setEarTag(existingQueue.payload.confirmedEarTag);
        setAnimalClass(existingQueue.payload.confirmedClass);
        setPhotos(
          existingQueue.payload.structuredPhotos.map((p, i) => ({
            id: `queued-${i}`,
            dataUrl: p.dataUrl,
            capturedAt: p.capturedAt,
            gps: p.gps,
            sizeBytes: Math.ceil(((p.dataUrl.split(',')[1] || '').length * 3) / 4),
            originalSizeBytes: 0,
          }))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load visit details.');
    } finally {
      setLoading(false);
    }
  }, [vrId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_INSPECTOR_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      onShowToast('warning', `Maximum ${MAX_INSPECTOR_PHOTOS} photos allowed per animal.`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setCapturing(true);
    setError(null);
    try {
      // Capture original timestamp and GPS BEFORE compressing
      const originalTimestamp = new Date().toISOString();
      const gps = await captureDeviceGps(5000);
      const compressedList: CapturedInspectorPhoto[] = [];
      for (const file of toProcess) {
        const compressed = await compressPhotoKeepMeta(file, gps, originalTimestamp);
        compressedList.push(compressed);
      }
      setPhotos((prev) => [...prev, ...compressedList].slice(0, MAX_INSPECTOR_PHOTOS));
      if (files.length > remainingSlots) {
        onShowToast('warning', `Only the first ${remainingSlots} photo(s) fit the 8-photo limit.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture photo.');
    } finally {
      setCapturing(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const countCheck = validateInspectorPhotoCount(photos.length);
    if (!countCheck.valid) {
      setError(countCheck.error || 'Capture between 2 and 8 photos.');
      return;
    }
    if (!earTag.trim()) {
      setError('Confirm the animal ear tag number.');
      return;
    }

    const primaryGps = photos.find((p) => p.gps)?.gps ?? undefined;
    const payload = {
      notes: comments.trim() || 'Confirmed on site by field inspector.',
      gps: primaryGps,
      structuredPhotos: photos.map((p) => ({
        dataUrl: p.dataUrl,
        capturedAt: p.capturedAt,
        gps: p.gps,
      })),
      confirmedBreedId: breedId,
      confirmedSex: sex,
      confirmedEarTag: earTag.trim().toUpperCase(),
      confirmedClass: animalClass,
      requirePhotos: true as const,
    };

    const queueOffline = async (reason: 'offline' | 'data_saver_waiting_wifi' | 'network_error') => {
      await saveQueuedInspection({
        vrId,
        animalName: data?.animal?.name ?? 'Animal',
        farmName: data?.farm?.name ?? 'Farm',
        queuedAt: new Date().toISOString(),
        reason,
        payload,
      });
      setWaitingToSend(true);
      onShowToast(
        'info',
        reason === 'data_saver_waiting_wifi'
          ? 'Saved on phone (Waiting to send on Wi-Fi).'
          : 'Saved on phone (Waiting to send when signal returns).'
      );
      onBack();
    };

    setSubmitting(true);
    try {
      if (!navigator.onLine) {
        await queueOffline('offline');
        return;
      }
      if (shouldHoldForDataSaver()) {
        await queueOffline('data_saver_waiting_wifi');
        return;
      }
      const res = await foundationApi.approveVerification(vrId, payload);
      onShowToast(
        'success',
        `Inspection complete! Issued ${res.animal.kNumber}${
          res.animal.regNumber ? ` · HB ${res.animal.regNumber}` : ''
        }. Farmer notified by email & SMS.`
      );
      onBack();
    } catch (err) {
      // Network failure -> fall back cleanly to offline queue on phone
      if (err instanceof TypeError) {
        await queueOffline('network_error');
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not submit visit.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <SkeletonCard />;
  if (!data || !data.animal) {
    return (
      <Card className="space-y-3">
        <p className="text-[var(--status-error-fg)] font-bold">
          {error || 'Visit record not found.'}
        </p>
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to My Visits
        </Button>
      </Card>
    );
  }

  const { farm, animal, farmer, breeds } = data;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'My Visits', onClick: onBack },
            { label: animal.name },
          ]}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="klba-page-title">Field Visit — {animal.name}</h1>
          {waitingToSend && <StatusChip status="pending" label="Waiting to send" />}
        </div>
      </div>

      {/* Farm & Animal Summary */}
      <Card className="p-4 space-y-2.5 text-[14px]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-bold">{farm?.name}</h2>
            <p className="text-[var(--text-muted)]">
              {[farm?.physicalLocation, farm?.subCounty, farm?.county]
                .filter(Boolean)
                .join(', ')}
            </p>
            {farmer && (
              <p className="text-[13px] text-[var(--text-muted)]">
                Owner: {farmer.fullName} · {farmer.phone}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildMapLink(farm)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg-zebra)] text-[13px] font-bold text-[var(--text-link)]"
            >
              <MapPin className="w-4 h-4 text-[#7B1113]" aria-hidden="true" />
              Google Maps Pin
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href={buildGoogleMapsDirectionsUrl(farm)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-[8px] border border-[var(--green-700)] bg-[var(--green-50)] text-[13px] font-bold text-[#111111]"
            >
              <Navigation className="w-4 h-4 text-[#3E7D1F]" aria-hidden="true" />
              Directions
            </a>
          </div>
        </div>
        {data.isNewFarm && (
          <p className="text-[13px] font-bold text-[var(--status-pending-fg)]">
            Confirming this visit also completes verification for this new farm.
          </p>
        )}
      </Card>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Photo Capture (Min 2, Max 8) */}
        <Card className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="klba-section-heading">Photos ({photos.length}/{MAX_INSPECTOR_PHOTOS})</h2>
              <p className="text-[13px] text-[var(--text-muted)]">
                Minimum {MIN_INSPECTOR_PHOTOS}, maximum {MAX_INSPECTOR_PHOTOS}. Compressed automatically with original GPS &amp; timestamp kept.
              </p>
            </div>
            <StatusChip
              status={photos.length >= MIN_INSPECTOR_PHOTOS ? 'verified' : 'pending'}
              label={
                photos.length >= MIN_INSPECTOR_PHOTOS
                  ? 'Minimum met'
                  : `Need ${MIN_INSPECTOR_PHOTOS - photos.length} more`
              }
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onChange={handlePhotoSelect}
          />

          <Button
            type="button"
            variant="secondary"
            disabled={capturing || photos.length >= MAX_INSPECTOR_PHOTOS}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[52px] justify-center text-[15px]"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            {capturing ? 'Capturing GPS & compressing...' : 'Take or add photo'}
          </Button>

          {photos.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="rounded-[10px] border border-[var(--line)] overflow-hidden bg-[var(--bg-zebra)]"
                >
                  <div className="relative aspect-[4/3] bg-black/10">
                    <img
                      src={photo.dataUrl}
                      alt={`Inspection photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-9 h-9 rounded-full bg-black/70 text-white"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="p-2 text-[11px] space-y-0.5 text-[var(--text-muted)]">
                    <p className="flex items-center gap-1 truncate">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {new Date(photo.capturedAt).toLocaleString()}
                    </p>
                    <p className="flex items-center gap-1 truncate font-mono">
                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {photo.gps
                        ? `${photo.gps.lat.toFixed(5)}, ${photo.gps.lng.toFixed(5)}`
                        : 'GPS unavailable'}
                    </p>
                    <p className="font-mono">
                      {Math.max(1, Math.round(photo.sizeBytes / 1024))} KB compressed
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Confirm Animal Fields */}
        <Card className="p-4 space-y-4">
          <h2 className="klba-section-heading">Confirm Animal Details</h2>
          <SelectField
            id="insp-breed"
            label="Breed"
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
            id="insp-sex"
            label="Sex"
            value={sex}
            onChange={(e) => setSex(e.target.value as Sex)}
          >
            <option value="female">Female</option>
            <option value="male">Male</option>
          </SelectField>
          <TextField
            id="insp-ear-tag"
            label="Ear Tag"
            value={earTag}
            onChange={(e) => setEarTag(e.target.value.toUpperCase())}
            className="font-mono"
          />
          <SelectField
            id="insp-grade"
            label="Grade / Class"
            value={animalClass}
            onChange={(e) => setAnimalClass(e.target.value as AnimalClass)}
          >
            <option value="Pool">Pool</option>
            <option value="Foundation">Foundation</option>
            <option value="Purebred">Purebred</option>
            <option value="Pedigree">Pedigree</option>
          </SelectField>
          <TextAreaField
            id="insp-comments"
            label="Comments"
            rows={3}
            placeholder="Condition, markings, ear tag visibility, or lineage notes..."
            value={comments}
            onChange={(e) => setComments(e.target.value)}
          />
        </Card>

        {/* Data Saver Setting */}
        <Card className="p-4">
          <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={dataSaver}
              onChange={(e) => {
                setDataSaverEnabled(e.target.checked);
              }}
              className="h-5 w-5 rounded border-[var(--line)] accent-[#3E7D1F]"
            />
            <span className="text-[14px]">
              <strong>Data saver{dataSaver && dataSaverAuto ? ' (Auto on metered data)' : ''}:</strong>{' '}
              send photos only on Wi-Fi
            </span>
          </label>
        </Card>

        {error && (
          <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
            {error}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={onBack} className="min-h-[50px]">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={submitting || capturing}
            className="flex-1 min-h-[50px] justify-center text-[15px]"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {submitting ? 'Submitting...' : 'Submit Verification'}
          </Button>
        </div>
      </form>
    </div>
  );
}
