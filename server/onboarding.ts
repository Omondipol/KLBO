import type { FarmStatus, User } from '../src/domain/types';

export const KENYA_COUNTIES: string[] = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa',
  'Homa Bay', 'Isiolo', 'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi',
  'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu',
  'Machakos', 'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa',
  'Murang’a', 'Nairobi', 'Nakuru', 'Nandi', 'Narok', 'Nyamira', 'Nyandarua',
  'Nyeri', 'Samburu', 'Siaya', 'Taita-Taveta', 'Tana River', 'Tharaka-Nithi',
  'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'Vihiga', 'Wajir', 'West Pokot',
];

export const SPECIES_OPTIONS = [
  { value: 'cattle', label: 'Cattle' },
  { value: 'goat', label: 'Goats' },
  { value: 'sheep', label: 'Sheep' },
  { value: 'camel', label: 'Camels' },
  { value: 'pig', label: 'Pigs' },
] as const;

const COUNTY_TO_REGION: Record<string, string> = {
  nakuru: 'Rift Valley',
  laikipia: 'Rift Valley',
  kericho: 'Rift Valley',
  bomet: 'Rift Valley',
  nandi: 'Rift Valley',
  baringo: 'Rift Valley',
  'uasin gishu': 'Rift Valley',
  'trans nzoia': 'Rift Valley',
  'elgeyo-marakwet': 'Rift Valley',
  narok: 'Rift Valley',
  kajiado: 'Rift Valley',
  samburu: 'Rift Valley',
  turkana: 'Rift Valley',
  'west pokot': 'Rift Valley',
  nyeri: 'Central',
  kiambu: 'Central',
  nyandarua: 'Central',
  kirinyaga: 'Central',
  "murang'a": 'Central',
  'murang’a': 'Central',
  nairobi: 'Nairobi',
  meru: 'Eastern',
  embu: 'Eastern',
  machakos: 'Eastern',
  makueni: 'Eastern',
  kitui: 'Eastern',
  'tharaka-nithi': 'Eastern',
  isiolo: 'Eastern',
  marsabit: 'Eastern',
  kisumu: 'Nyanza',
  kisii: 'Nyanza',
  nyamira: 'Nyanza',
  'homa bay': 'Nyanza',
  migori: 'Nyanza',
  siaya: 'Nyanza',
  kakamega: 'Western',
  bungoma: 'Western',
  busia: 'Western',
  vihiga: 'Western',
  mombasa: 'Coast',
  kilifi: 'Coast',
  kwale: 'Coast',
  lamu: 'Coast',
  'taita-taveta': 'Coast',
  'tana river': 'Coast',
  garissa: 'North Eastern',
  wajir: 'North Eastern',
  mandera: 'North Eastern',
};

export function resolveRegionForCounty(county: string): string {
  const key = county.trim().toLowerCase();
  return COUNTY_TO_REGION[key] ?? county.trim();
}

export function formatHerdNumber(seq: number): string {
  return `HRD-KLBA-${String(seq).padStart(5, '0')}`;
}

export function canAddAnimalToFarm(status?: FarmStatus, verified?: boolean): boolean {
  if (status) {
    return status === 'verified';
  }
  return Boolean(verified);
}

/**
 * Matches all active recording_officer staff responsible for a farm's county/region.
 * Falls back to all active recording officers if no regional officer is assigned yet.
 */
export function findRegionalRecordingOfficers(users: User[], county: string): User[] {
  const region = resolveRegionForCounty(county).toLowerCase();
  const countyKey = county.trim().toLowerCase();

  const officers = users.filter((u) => {
    if (u.role !== 'staff' || u.blocked) return false;
    const specs = u.specializations && u.specializations.length > 0
      ? u.specializations
      : u.specialization
      ? [u.specialization]
      : [];
    return specs.includes('recording_officer');
  });

  const regional = officers.filter((u) => {
    const staffRegion = (u.region || '').trim().toLowerCase();
    if (!staffRegion) return false;
    return (
      staffRegion === region ||
      staffRegion === countyKey ||
      staffRegion === 'all' ||
      staffRegion === 'national' ||
      /\bhq\b/.test(staffRegion) ||
      staffRegion.includes(region) ||
      staffRegion.includes(countyKey)
    );
  });

  return regional.length > 0 ? regional : officers;
}

export interface AllowedUploadMeta {
  ext: string;
  mimeType: string;
}

const ALLOWED_SLIP_TYPES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/pdf': '.pdf',
};

export function validateBankSlipDataUrl(
  dataUrl: string,
  originalName: string
): { ok: true; buffer: Buffer; meta: AllowedUploadMeta; safeOriginalName: string } | { ok: false; error: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, error: 'Invalid bank slip file format. Upload a PNG, JPG, or PDF.' };
  }
  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_SLIP_TYPES[mimeType];
  if (!ext) {
    return { ok: false, error: 'Only PNG, JPG, or PDF bank slips are accepted.' };
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded bank slip file is empty.' };
  }
  if (buffer.length > 5 * 1024 * 1024) {
    return { ok: false, error: 'Bank slip file must be 5 MB or smaller.' };
  }
  // Basic magic byte verification
  if (mimeType === 'application/pdf' && buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
    return { ok: false, error: 'Uploaded file does not appear to be a valid PDF.' };
  }
  if (
    mimeType === 'image/png' &&
    !(buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)
  ) {
    return { ok: false, error: 'Uploaded file does not appear to be a valid PNG image.' };
  }
  if (mimeType === 'image/jpeg' && !(buffer[0] === 0xff && buffer[1] === 0xd8)) {
    return { ok: false, error: 'Uploaded file does not appear to be a valid JPEG image.' };
  }
  const cleanName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || `bank-slip${ext}`;
  return { ok: true, buffer, meta: { ext, mimeType }, safeOriginalName: cleanName };
}

export function validateFarmCoordinates(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
    return null;
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return null;
  return { lat: Number(nLat.toFixed(6)), lng: Number(nLng.toFixed(6)) };
}

/**
 * Pure transition guard preventing duplicate verification by two officers.
 */
export function checkFarmVerificationTransition(farm: {
  status?: FarmStatus;
  verified: boolean;
  verifiedByName?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  registrationFeePaid: boolean;
}): { allowed: true } | { allowed: false; statusCode: number; error: string } {
  if (farm.verified || farm.status === 'verified') {
    const who = farm.verifiedByName || farm.verifiedBy || 'another officer';
    const when = farm.verifiedAt ? ` on ${new Date(farm.verifiedAt).toLocaleDateString()}` : '';
    return {
      allowed: false,
      statusCode: 409,
      error: `This farm has already been verified by ${who}${when}.`,
    };
  }
  if (farm.status === 'blocked') {
    return {
      allowed: false,
      statusCode: 409,
      error: 'Blocked farms cannot be verified until unblocked.',
    };
  }
  if (!farm.registrationFeePaid && farm.status !== 'paid' && farm.status !== 'needs_information') {
    return {
      allowed: false,
      statusCode: 400,
      error: 'Registration fee must be paid before farm verification.',
    };
  }
  return { allowed: true };
}
