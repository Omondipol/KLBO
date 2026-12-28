import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { KlbaDatabase } from './seed';
import {
  DEFAULT_HERD_BOOK_TEMPLATES,
  DEFAULT_HERD_BOOK_VOLUME,
  determineVerificationRoute,
  formatAnnualKNumber,
  formatHerdBookNumber,
  formatRegNumber,
} from '../src/domain/classRules';
import { resolveRegionForCounty } from './onboarding';
import { normalizeSpecializations } from './authSecurity';
import type { Animal, AnimalClass, Breed, User, VerificationPhoto } from '../src/domain/types';

export { determineVerificationRoute };

export const VERIFICATION_PHOTOS_DIR = path.resolve(
  process.cwd(),
  'data',
  'uploads',
  'verifications'
);

const ALLOWED_PHOTO_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB compressed photo cap

export interface LineageCheckItem {
  key: 'parents_exist' | 'parents_verified' | 'breeds_consistent' | 'ear_tag_unique';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export function buildLineageChecklist(
  animal: Animal,
  allAnimals: ReadonlyArray<Animal>,
  breeds: ReadonlyArray<Breed>
): LineageCheckItem[] {
  const breedMap = new Map(breeds.map((b) => [b.id, b]));
  const animalBreed = breedMap.get(animal.breedId);

  const dam = animal.damId ? allAnimals.find((a) => a.id === animal.damId) ?? null : null;
  const sire = animal.sireId ? allAnimals.find((a) => a.id === animal.sireId) ?? null : null;

  // 1. Parents exist
  let parentsExist: LineageCheckItem;
  if (!animal.damId && !animal.sireId) {
    parentsExist = {
      key: 'parents_exist',
      label: 'Parents exist',
      status: animal.animalClass === 'Foundation' || animal.animalClass === 'Pool' ? 'warn' : 'fail',
      detail: 'No dam or sire linked (expected only for Foundation or Pool registrations).',
    };
  } else if (animal.damId && !dam) {
    parentsExist = {
      key: 'parents_exist',
      label: 'Parents exist',
      status: 'fail',
      detail: 'Recorded dam ID could not be found in the registry.',
    };
  } else if (animal.sireId && !sire) {
    parentsExist = {
      key: 'parents_exist',
      label: 'Parents exist',
      status: 'fail',
      detail: 'Recorded sire ID could not be found in the registry.',
    };
  } else if (!dam || !sire) {
    parentsExist = {
      key: 'parents_exist',
      label: 'Parents exist',
      status: 'warn',
      detail: dam
        ? 'Dam found; sire not recorded (Foundation class rule applies).'
        : 'Sire found; dam not recorded (Foundation class rule applies).',
    };
  } else {
    parentsExist = {
      key: 'parents_exist',
      label: 'Parents exist',
      status: 'pass',
      detail: `Dam (${dam.name}) and Sire (${sire.name}) both exist in the registry.`,
    };
  }

  // 2. Parents verified
  let parentsVerified: LineageCheckItem;
  if (!dam && !sire) {
    parentsVerified = {
      key: 'parents_verified',
      label: 'Parents verified',
      status: 'warn',
      detail: 'No parents linked to verify.',
    };
  } else {
    const unverified: string[] = [];
    if (dam && (dam.status !== 'verified' || !dam.kNumber)) unverified.push(`Dam (${dam.name})`);
    if (sire && (sire.status !== 'verified' || !sire.kNumber)) unverified.push(`Sire (${sire.name})`);
    if (unverified.length > 0) {
      parentsVerified = {
        key: 'parents_verified',
        label: 'Parents verified',
        status: 'fail',
        detail: `${unverified.join(' and ')} must be verified with a K number.`,
      };
    } else {
      parentsVerified = {
        key: 'parents_verified',
        label: 'Parents verified',
        status: 'pass',
        detail: [
          dam ? `Dam ${dam.kNumber}` : null,
          sire ? `Sire ${sire.kNumber}` : null,
        ]
          .filter(Boolean)
          .join(' · ') + ' verified.',
      };
    }
  }

  // 3. Breeds consistent
  let breedsConsistent: LineageCheckItem;
  if (!dam && !sire) {
    breedsConsistent = {
      key: 'breeds_consistent',
      label: 'Breeds consistent',
      status: 'pass',
      detail: `Single breed declared: ${animalBreed?.name ?? animal.breedId}.`,
    };
  } else {
    const mismatches: string[] = [];
    if (dam && dam.breedId !== animal.breedId) {
      mismatches.push(`Dam is ${breedMap.get(dam.breedId)?.name ?? dam.breedId}`);
    }
    if (sire && sire.breedId !== animal.breedId) {
      mismatches.push(`Sire is ${breedMap.get(sire.breedId)?.name ?? sire.breedId}`);
    }
    if (mismatches.length === 0) {
      breedsConsistent = {
        key: 'breeds_consistent',
        label: 'Breeds consistent',
        status: 'pass',
        detail: `Parents match declared breed (${animalBreed?.name ?? animal.breedId}).`,
      };
    } else if (animal.animalClass === 'Pool') {
      breedsConsistent = {
        key: 'breeds_consistent',
        label: 'Breeds consistent',
        status: 'warn',
        detail: `Crossbreed recorded as Pool class (${mismatches.join(', ')}).`,
      };
    } else {
      breedsConsistent = {
        key: 'breeds_consistent',
        label: 'Breeds consistent',
        status: 'fail',
        detail: `Mismatch with ${animalBreed?.name ?? animal.breedId}: ${mismatches.join(', ')}.`,
      };
    }
  }

  // 4. Ear tag not already used
  const normalizedTag = animal.earTag.trim().toUpperCase();
  const duplicateTagAnimals = allAnimals.filter(
    (a) =>
      a.id !== animal.id &&
      a.status !== 'rejected' &&
      a.earTag.trim().toUpperCase() === normalizedTag
  );
  const earTagUnique: LineageCheckItem =
    duplicateTagAnimals.length === 0
      ? {
          key: 'ear_tag_unique',
          label: 'Ear tag not already used',
          status: 'pass',
          detail: `Ear tag ${normalizedTag} is unique in the registry.`,
        }
      : {
          key: 'ear_tag_unique',
          label: 'Ear tag not already used',
          status: 'fail',
          detail: `Duplicate ear tag found on ${duplicateTagAnimals
            .map((a) => `${a.name}${a.kNumber ? ` (${a.kNumber})` : ''}`)
            .join(', ')}.`,
        };

  return [parentsExist, parentsVerified, breedsConsistent, earTagUnique];
}

export function findRegionalInspectors(
  users: ReadonlyArray<User>,
  county: string
): User[] {
  const region = resolveRegionForCounty(county).toLowerCase();
  const countyLower = county.trim().toLowerCase();
  const inspectors = users.filter((u) => {
    if (u.role !== 'staff' || u.blocked || u.active === false) return false;
    const specs = normalizeSpecializations(
      u.specializations && u.specializations.length > 0
        ? u.specializations
        : u.specialization
        ? [u.specialization]
        : []
    );
    return specs.includes('inspector');
  });

  const matched = inspectors.filter((u) => {
    const r = u.region.toLowerCase();
    return r.includes(countyLower) || r.includes(region) || region.includes(r);
  });
  return matched.length > 0 ? matched : inspectors;
}

/**
 * Ensures number counters and templates exist on any loaded DB snapshot.
 */
export function ensureVerificationConfig(draft: KlbaDatabase): void {
  if (typeof draft.settings.kNumberStartOffset !== 'number' || !Number.isFinite(draft.settings.kNumberStartOffset)) {
    draft.settings.kNumberStartOffset = 0;
  }
  if (typeof draft.settings.herdBookVolume !== 'number' || !Number.isFinite(draft.settings.herdBookVolume)) {
    draft.settings.herdBookVolume = DEFAULT_HERD_BOOK_VOLUME;
  }
  if (!draft.settings.herdBookTemplates) {
    draft.settings.herdBookTemplates = { ...DEFAULT_HERD_BOOK_TEMPLATES };
  } else {
    draft.settings.herdBookTemplates = {
      Pedigree:
        draft.settings.herdBookTemplates.Pedigree ?? DEFAULT_HERD_BOOK_TEMPLATES.Pedigree,
      Purebred:
        draft.settings.herdBookTemplates.Purebred ?? DEFAULT_HERD_BOOK_TEMPLATES.Purebred,
      Foundation:
        draft.settings.herdBookTemplates.Foundation ?? DEFAULT_HERD_BOOK_TEMPLATES.Foundation,
      Pool: draft.settings.herdBookTemplates.Pool ?? DEFAULT_HERD_BOOK_TEMPLATES.Pool,
    };
  }
  if (!draft.numberCounters.herdBookSeqByClass) {
    draft.numberCounters.herdBookSeqByClass = {
      Pedigree: 3482,
      Purebred: 20022,
      Foundation: 0,
      Pool: 0,
    };
  }
  if (!Array.isArray(draft.correctionRequests)) {
    draft.correctionRequests = [];
  }
}

/**
 * Issue unique K number and class-based herd book number atomically.
 * MUST be invoked strictly inside withDbLock() so concurrent verifications serialize cleanly.
 * Counters never decrement and numbers are never reused.
 */
export function issueVerificationNumbers(
  draft: KlbaDatabase,
  animal: Animal,
  breed: Breed,
  year = new Date().getFullYear()
): { kNumber: string; regNumber: string | null; kSequence: number; classSequence: number } {
  ensureVerificationConfig(draft);

  // If the counter is below the configured start offset (first run after continuing from legacy DB),
  // advance the counter floor to the start offset without ever moving backwards.
  const startOffset = Math.max(0, Math.floor(draft.settings.kNumberStartOffset ?? 0));
  const currentK = Math.max(0, Math.floor(draft.numberCounters.kNumberSeq ?? 0));
  // Guard against legacy 8-digit seeded value (e.g. 25006396) overflowing 6-digit annual counter
  const normalizedCurrent =
    currentK >= 1_000_000 && !draft.numberCounters.kNumberStartApplied ? 0 : currentK;
  const baseK = Math.max(normalizedCurrent, startOffset);
  const nextKSeq = baseK + 1;
  draft.numberCounters.kNumberSeq = nextKSeq;
  draft.numberCounters.kNumberStartApplied = 1;

  const kNumber = formatAnnualKNumber(nextKSeq, year, draft.settings.kNumberPrefix || 'K');

  const classCounters = draft.numberCounters.herdBookSeqByClass!;
  const currentClassSeq = Math.max(0, Math.floor(classCounters[animal.animalClass] ?? 0));
  const nextClassSeq = currentClassSeq + 1;
  classCounters[animal.animalClass] = nextClassSeq;

  const template = draft.settings.herdBookTemplates?.[animal.animalClass] ?? '';
  const templatedReg = formatHerdBookNumber(template, {
    seq: nextClassSeq,
    volume: draft.settings.herdBookVolume ?? DEFAULT_HERD_BOOK_VOLUME,
    year,
    breedCode: breed.code,
  });

  // Also bump legacy breed sequence for backward compatibility
  draft.numberCounters.regNumberSeqByBreed[breed.code] =
    (draft.numberCounters.regNumberSeqByBreed[breed.code] ?? 0) + 1;

  // Ensure every animal receives a Reg No. automatically even when class template is blank (e.g. Foundation)
  const regNumber =
    templatedReg ??
    formatRegNumber(breed.code, draft.numberCounters.regNumberSeqByBreed[breed.code]);

  return { kNumber, regNumber, kSequence: nextKSeq, classSequence: nextClassSeq };
}

export function normalizeAnimalName(name: string): string {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findAnimalWithSameName(
  animals: Animal[],
  candidateName: string,
  excludeId?: string
): Animal | undefined {
  const norm = normalizeAnimalName(candidateName);
  if (!norm) return undefined;
  return animals.find(
    (a) =>
      a.id !== excludeId &&
      a.status !== 'rejected' &&
      normalizeAnimalName(a.name) === norm
  );
}

export interface IncomingInspectorPhoto {
  dataUrl: string;
  capturedAt?: string;
  gps?: { lat: number; lng: number } | null;
}

export function saveInspectorPhoto(
  input: IncomingInspectorPhoto,
  vrId: string,
  index: number
): VerificationPhoto {
  const raw = String(input?.dataUrl || '');
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error(`Photo ${index + 1} must be a valid JPEG, PNG, or WebP image.`);
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const ext = ALLOWED_PHOTO_MIMES[mimeType] || 'jpg';
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_PHOTO_BYTES) {
    throw new Error(`Photo ${index + 1} must be under 4 MB after compression.`);
  }

  if (!fs.existsSync(VERIFICATION_PHOTOS_DIR)) {
    fs.mkdirSync(VERIFICATION_PHOTOS_DIR, { recursive: true });
  }

  const safeVr = vrId.replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = `${safeVr}-${Date.now()}-${index}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
  const resolvedPath = path.resolve(VERIFICATION_PHOTOS_DIR, fileName);
  if (!resolvedPath.startsWith(VERIFICATION_PHOTOS_DIR + path.sep)) {
    throw new Error('Invalid photo storage path.');
  }
  fs.writeFileSync(resolvedPath, buf);

  let gps: { lat: number; lng: number } | null = null;
  if (
    input.gps &&
    typeof input.gps.lat === 'number' &&
    typeof input.gps.lng === 'number' &&
    Number.isFinite(input.gps.lat) &&
    Number.isFinite(input.gps.lng) &&
    input.gps.lat >= -90 &&
    input.gps.lat <= 90 &&
    input.gps.lng >= -180 &&
    input.gps.lng <= 180
  ) {
    gps = {
      lat: Number(input.gps.lat.toFixed(6)),
      lng: Number(input.gps.lng.toFixed(6)),
    };
  }

  const parsedTime = input.capturedAt ? new Date(input.capturedAt) : new Date();
  const capturedAt = Number.isNaN(parsedTime.getTime())
    ? new Date().toISOString()
    : parsedTime.toISOString();

  return {
    id: `vp-${Date.now()}-${index}-${crypto.randomBytes(2).toString('hex')}`,
    storedFile: fileName,
    mimeType,
    sizeBytes: buf.length,
    capturedAt,
    gps,
  };
}
