import crypto from 'node:crypto';
import type { KlbaDatabase } from './seed';
import { appendAudit } from './store';
import { ensureAccountsConfig, resolveActiveFee, addDaysIso } from './accounts';
import { emitPaymentNotifications } from './notificationsPrivacy';
import {
  formatCertificateNumber,
  formatInvoiceNumber,
  formatReceiptNumber,
  formatTransferLetterNumber,
} from '../src/domain/classRules';
import { validateLactationCertEligibility } from '../src/domain/validation';
import { computeLactationMetrics } from '../src/domain/lactationRules';
import type {
  Animal,
  Certificate,
  CertificateLogEntry,
  Farm,
  Farmer,
  Invoice,
  OwnershipTransfer,
  OwnershipTransferAnimalSnapshot,
  Receipt,
  User,
} from '../src/domain/types';

function makeCertId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

export function formatFarmerAddress(farmer: Farmer | undefined, farm: Farm | undefined): string {
  if (!farmer && !farm) return 'Address on file';
  const parts: string[] = [];
  if (farmer?.postalAddress?.poBox) {
    parts.push(`P.O. Box ${farmer.postalAddress.poBox}`);
  }
  const town = farmer?.postalAddress?.town || farm?.subCounty || farm?.county;
  const code = farmer?.postalAddress?.postalCode;
  if (town) parts.push(code ? `${town} - ${code}` : town);
  if (farm?.county && (!town || !town.toLowerCase().includes(farm.county.toLowerCase()))) {
    parts.push(`${farm.county} County`);
  }
  parts.push('KENYA');
  return parts.join(', ');
}

export function formatFarmerAddressLines(address: string): string[] {
  return address
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Formats ISO date into e.g. "08-December-2026" as required on Transfer Certificate Letters. */
export function formatLetterDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = months[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

export function ensureCertificatesConfig(draft: KlbaDatabase): void {
  ensureAccountsConfig(draft);
  if (!Array.isArray(draft.transfers)) {
    draft.transfers = [];
  }
  const farmById = new Map(draft.farms.map((f) => [f.id, f]));
  const farmerById = new Map(draft.farmers.map((fm) => [fm.id, fm]));
  const certById = new Map(draft.certificates.map((c) => [c.id, c]));

  for (const a of draft.animals) {
    const farm = farmById.get(a.farmId);
    const farmer = farm ? farmerById.get(farm.farmerId) : undefined;
    if (!a.breederFarmerId && farmer) a.breederFarmerId = farmer.id;
    if (!a.breederName && farmer) a.breederName = farmer.fullName;
    if (!a.breederAddress && (farmer || farm)) a.breederAddress = formatFarmerAddress(farmer, farm);
    if (!a.currentOwnerName && farmer) a.currentOwnerName = farmer.fullName;
    if (!a.currentOwnerAddress && (farmer || farm)) a.currentOwnerAddress = formatFarmerAddress(farmer, farm);
  }

  for (const log of draft.certificateLogs) {
    if (!log.certificateNumber) {
      log.certificateNumber = certById.get(log.certificateId)?.certNumber;
    }
  }

  for (const trf of draft.transfers) {
    if (!trf.status) trf.status = 'verified';
    if (!trf.paymentStatus) {
      trf.paymentStatus = (trf.transferFeeKes ?? 0) > 0 ? 'paid' : 'waived';
    }
  }
}

export function hasCertificateBeenDownloaded(
  logs: ReadonlyArray<CertificateLogEntry>,
  certificateId: string
): boolean {
  return logs.some((l) => l.certificateId === certificateId && l.action === 'download');
}

export function logCertificateAccess(
  draft: KlbaDatabase,
  cert: Pick<Certificate, 'id' | 'certNumber'>,
  action: CertificateLogEntry['action'],
  actor: Pick<User, 'id' | 'name' | 'role'>,
  note?: string
): CertificateLogEntry {
  const entry: CertificateLogEntry = {
    id: makeCertId('cl'),
    certificateId: cert.id,
    certificateNumber: cert.certNumber,
    action,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    timestamp: new Date().toISOString(),
    note,
  };
  draft.certificateLogs.unshift(entry);
  return entry;
}

/**
 * Checks whether a certificate is unlocked for a farmer.
 * Staff/CEO/IT Admin/Accountant can ALWAYS view/print/download registration certificates.
 * Farmers ONLY when animal.certificateReleased === true (paid in full or accountant/CEO override).
 */
export function isFarmerCertificateReleased(
  draft: KlbaDatabase,
  certificate: Certificate
): boolean {
  if (certificate.status === 'revoked') return false;
  if (certificate.type === 'lactation') return true;
  const animal = draft.animals.find((a) => a.id === certificate.animalId);
  if (animal && typeof animal.certificateReleased === 'boolean') {
    return animal.certificateReleased;
  }
  const animalInvoices = draft.invoices.filter(
    (inv) =>
      inv.animalId === certificate.animalId &&
      (inv.purpose === 'animal_registration' || inv.purpose === 'animal_upgrade')
  );
  if (animalInvoices.length === 0) return false;
  return animalInvoices.every((inv) => inv.status === 'paid' || inv.status === 'credited');
}

export function buildPublicVerifyUrl(baseUrl: string, certNumber: string, version: number): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/#/verify-cert/${encodeURIComponent(certNumber)}?v=${version}`;
}

export function isLegacyVerifyUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (!trimmed.includes('/#/verify-cert/')) return true;
  if (!/[?&]v=\d+/.test(trimmed)) return true;
  if (/^https?:\/\/klba\.or\.ke\/verify\//i.test(trimmed)) return true;
  return false;
}

/**
 * Ensures regCertSeq is at least the highest numeric suffix found in existing
 * registration certificates so newly issued certificate numbers never collide.
 */
export function ensureRegCertSeqSynced(draft: KlbaDatabase): void {
  if (!draft.numberCounters) return;
  let maxSeq = Number(draft.numberCounters.regCertSeq || 0);
  for (const cert of draft.certificates) {
    if (cert.type !== 'registration') continue;
    const match = /-(\d+)$/.exec(cert.certNumber);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  draft.numberCounters.regCertSeq = maxSeq;
}

/**
 * Issues an active registration certificate (idempotent per animal) with a live QR
 * verification URL and snapshots of breeder, owner, and parentage details.
 */
export function createRegistrationCertificateForAnimal(
  draft: KlbaDatabase,
  animal: Animal,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  baseUrl: string,
  opts?: { note?: string; issuedAt?: string; kNumber?: string; regNumber?: string | null }
): { certificate: Certificate; created: boolean } {
  const existingActive = draft.certificates.find(
    (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
  );
  if (existingActive) {
    if (baseUrl && isLegacyVerifyUrl(existingActive.qrPayload)) {
      existingActive.qrPayload = buildPublicVerifyUrl(
        baseUrl,
        existingActive.certNumber,
        existingActive.version
      );
    }
    return { certificate: existingActive, created: false };
  }

  ensureRegCertSeqSynced(draft);
  const farm = draft.farms.find((f) => f.id === animal.farmId);
  const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
  const breed = draft.breeds.find((b) => b.id === animal.breedId);
  const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
  const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;

  const issuedAt = opts?.issuedAt || animal.verifiedAt || new Date().toISOString();
  const issueYear = Number.isNaN(new Date(issuedAt).getTime())
    ? new Date().getFullYear()
    : new Date(issuedAt).getFullYear();

  const initialAddress = formatFarmerAddress(farmer, farm);
  if (!animal.breederFarmerId && farmer) animal.breederFarmerId = farmer.id;
  if (!animal.breederName && farmer) animal.breederName = farmer.fullName;
  if (!animal.breederAddress && (farmer || farm)) animal.breederAddress = initialAddress;
  if (!animal.currentOwnerName && farmer) animal.currentOwnerName = farmer.fullName;
  if (!animal.currentOwnerAddress && (farmer || farm)) animal.currentOwnerAddress = initialAddress;

  draft.numberCounters.regCertSeq += 1;
  const certNumber = formatCertificateNumber('registration', draft.numberCounters.regCertSeq, issueYear);
  const kNumber = opts?.kNumber || animal.kNumber || animal.tempRef;
  const regNumber = opts?.regNumber !== undefined ? opts.regNumber : animal.regNumber;

  const certificate: Certificate = {
    id: makeCertId('cert'),
    certNumber,
    type: 'registration',
    animalId: animal.id,
    farmId: animal.farmId,
    version: 1,
    status: 'active',
    issuedAt,
    issuedBy: actor.id,
    snapshotClass: animal.animalClass,
    snapshotKNumber: kNumber,
    snapshotRegNumber: regNumber ?? 'Pending format',
    snapshotBreedName: breed?.name || 'Unknown breed',
    snapshotAnimalName: animal.name,
    snapshotEarTag: animal.earTag,
    snapshotFarmName: farm?.name || 'Unknown farm',
    snapshotHerdNumber: farm?.herdNumber ?? null,
    snapshotOwnerName: animal.currentOwnerName || farmer?.fullName || 'Owner on file',
    snapshotOwnerAddress: animal.currentOwnerAddress || initialAddress,
    snapshotBreederName: animal.breederName || farmer?.fullName || 'Breeder on file',
    snapshotBreederAddress: animal.breederAddress || initialAddress,
    snapshotSex: animal.sex,
    snapshotBirthDate: animal.birthDate,
    snapshotDamKNumber: dam?.kNumber ?? null,
    snapshotDamName: dam?.name ?? null,
    snapshotSireKNumber: sire?.kNumber ?? null,
    snapshotSireName: sire?.name ?? null,
    qrPayload: buildPublicVerifyUrl(baseUrl, certNumber, 1),
    pdfFile: `${certNumber}-v1.pdf`,
  };

  draft.certificates.unshift(certificate);
  logCertificateAccess(
    draft,
    certificate,
    'issue',
    actor,
    opts?.note || 'Auto-generated registration certificate for verified animal'
  );
  return { certificate, created: true };
}

/**
 * Guarantees every verified animal has an active registration certificate and
 * updates any dead/legacy QR payloads to the live /#/verify-cert/...?v=N URL.
 */
export function ensureVerifiedAnimalsHaveCertificates(
  draft: KlbaDatabase,
  baseUrl: string,
  actor: Pick<User, 'id' | 'name' | 'role'> = {
    id: 'system',
    name: 'KLBA Registry Auto-Issue',
    role: 'staff',
  }
): { issuedCertificates: Certificate[]; normalizedQrCount: number; changed: boolean } {
  ensureRegCertSeqSynced(draft);
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const issuedCertificates: Certificate[] = [];
  let normalizedQrCount = 0;

  if (cleanBase) {
    for (const cert of draft.certificates) {
      const expected = buildPublicVerifyUrl(cleanBase, cert.certNumber, cert.version);
      if (isLegacyVerifyUrl(cert.qrPayload) || cert.qrPayload !== expected) {
        cert.qrPayload = expected;
        normalizedQrCount += 1;
      }
    }
  }

  for (const animal of draft.animals) {
    if (animal.status !== 'verified') continue;
    const hasActiveReg = draft.certificates.some(
      (c) => c.animalId === animal.id && c.type === 'registration' && c.status === 'active'
    );
    if (!hasActiveReg) {
      const { certificate, created } = createRegistrationCertificateForAnimal(
        draft,
        animal,
        actor,
        cleanBase || 'http://localhost:3000',
        { note: 'Auto-issued on verification sync for verified registered animal' }
      );
      if (created) {
        issuedCertificates.push(certificate);
      }
    }
  }

  return {
    issuedCertificates,
    normalizedQrCount,
    changed: issuedCertificates.length > 0 || normalizedQrCount > 0,
  };
}

/**
 * Staff edit on a certificate.
 * If the certificate has ALREADY been downloaded, creates a NEW version (v+1),
 * marks the old certificate as 'superseded', and updates QR links so old QR scans show superseded.
 */
export function editCertificateWithVersioning(
  draft: KlbaDatabase,
  certId: string,
  updates: {
    snapshotAnimalName?: string;
    snapshotEarTag?: string;
    snapshotBreedName?: string;
    snapshotOwnerName?: string;
    snapshotOwnerAddress?: string;
    note?: string;
  },
  actor: Pick<User, 'id' | 'name' | 'role'>,
  baseUrl = 'https://klba.or.ke'
): { certificate: Certificate; supersededCertificate: Certificate | null; versioned: boolean } {
  const existing = draft.certificates.find((c) => c.id === certId);
  if (!existing) throw new Error('Certificate not found.');
  if (existing.status === 'superseded') {
    throw new Error('Cannot edit a superseded certificate. Edit the latest active version instead.');
  }

  const nowIso = new Date().toISOString();
  const downloaded = hasCertificateBeenDownloaded(draft.certificateLogs, existing.id);

  if (downloaded) {
    const newVersion = (existing.version ?? 1) + 1;
    const newId = makeCertId('cert');
    const newCert: Certificate = {
      ...existing,
      id: newId,
      version: newVersion,
      status: 'active',
      issuedAt: nowIso,
      issuedBy: actor.id,
      snapshotAnimalName: updates.snapshotAnimalName?.trim() || existing.snapshotAnimalName,
      snapshotEarTag: updates.snapshotEarTag?.trim().toUpperCase() || existing.snapshotEarTag,
      snapshotBreedName: updates.snapshotBreedName?.trim() || existing.snapshotBreedName,
      snapshotOwnerName: updates.snapshotOwnerName?.trim() || existing.snapshotOwnerName,
      snapshotOwnerAddress: updates.snapshotOwnerAddress?.trim() || existing.snapshotOwnerAddress,
      needsNewVersion: false,
      supersededByCertId: undefined,
      supersededByVersion: undefined,
      qrPayload: buildPublicVerifyUrl(baseUrl, existing.certNumber, newVersion),
      pdfFile: `${existing.certNumber}-v${newVersion}.pdf`,
    };

    existing.status = 'superseded';
    existing.supersededByCertId = newId;
    existing.supersededByVersion = newVersion;

    draft.certificates.unshift(newCert);
    logCertificateAccess(
      draft,
      existing,
      'supersede',
      actor,
      updates.note || `Superseded by version ${newVersion} after staff edit.`
    );
    logCertificateAccess(
      draft,
      newCert,
      'issue',
      actor,
      updates.note || `Issued version ${newVersion} after editing downloaded certificate.`
    );
    appendAudit(
      draft,
      actor,
      'CERTIFICATE_VERSIONED',
      'certificate',
      newCert.id,
      { certId: existing.id, version: existing.version, status: 'superseded' },
      { certNumber: newCert.certNumber, version: newVersion, status: 'active' }
    );

    return { certificate: newCert, supersededCertificate: existing, versioned: true };
  }

  // Not yet downloaded: update active record in place
  if (updates.snapshotAnimalName?.trim()) existing.snapshotAnimalName = updates.snapshotAnimalName.trim();
  if (updates.snapshotEarTag?.trim()) existing.snapshotEarTag = updates.snapshotEarTag.trim().toUpperCase();
  if (updates.snapshotBreedName?.trim()) existing.snapshotBreedName = updates.snapshotBreedName.trim();
  if (updates.snapshotOwnerName?.trim()) existing.snapshotOwnerName = updates.snapshotOwnerName.trim();
  if (updates.snapshotOwnerAddress?.trim()) existing.snapshotOwnerAddress = updates.snapshotOwnerAddress.trim();
  existing.qrPayload = buildPublicVerifyUrl(baseUrl, existing.certNumber, existing.version);

  logCertificateAccess(draft, existing, 'edit', actor, updates.note || 'Updated before first download.');
  appendAudit(draft, actor, 'CERTIFICATE_EDITED', 'certificate', existing.id, null, {
    certNumber: existing.certNumber,
    version: existing.version,
  });

  return { certificate: existing, supersededCertificate: null, versioned: false };
}

/**
 * Resolves a public QR certificate check (supports ?v=N to detect superseded old QR codes).
 */
export function resolvePublicCertificateVerification(
  db: KlbaDatabase,
  certNumberOrId: string,
  requestedVersionRaw?: number | null
) {
  const q = certNumberOrId.trim().toLowerCase();
  const matches = db.certificates.filter(
    (c) => c.certNumber.toLowerCase() === q || c.id.toLowerCase() === q
  );
  if (matches.length === 0) return null;

  const latest =
    matches.find((c) => c.status === 'active') ??
    [...matches].sort((a, b) => b.version - a.version)[0];

  // If matched by cert.id directly (specific historical version), inspect that version
  const exactById = matches.find((c) => c.id.toLowerCase() === q);
  const inspected =
    exactById ??
    (requestedVersionRaw != null && Number.isFinite(requestedVersionRaw)
      ? matches.find((c) => c.version === requestedVersionRaw) ?? latest
      : latest);

  const isLatest = inspected.id === latest.id && inspected.status === 'active';
  return {
    valid: isLatest,
    isLatest,
    certNumber: inspected.certNumber,
    type: inspected.type,
    status: isLatest ? 'active' : inspected.status === 'revoked' ? 'revoked' : 'superseded',
    version: inspected.version,
    latestVersion: latest.version,
    kNumber: latest.snapshotKNumber,
    regNumber: latest.snapshotRegNumber,
    herdNumber: latest.snapshotHerdNumber ?? null,
    animalName: latest.snapshotAnimalName,
    breed: latest.snapshotBreedName,
    animalClass: latest.snapshotClass,
    issuedAt: inspected.issuedAt,
    latestIssuedAt: latest.issuedAt,
  };
}

/**
 * Issues a LAC-YYYY-00001 lactation certificate after verifying dairy breed, active lactation,
 * and minimum VERIFIED milk records setting (default 5).
 */
export function issueLactationCertificate(
  draft: KlbaDatabase,
  animalId: string,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  baseUrl = 'https://klba.or.ke'
): Certificate {
  const animal = draft.animals.find((a) => a.id === animalId);
  if (!animal) throw new Error('Animal not found.');
  const breed = draft.breeds.find((b) => b.id === animal.breedId);
  if (!breed) throw new Error('Breed not found.');

  const lactation =
    draft.lactations.find((l) => l.animalId === animal.id && l.status === 'active') ?? null;
  const check = validateLactationCertEligibility({
    animal,
    breed,
    lactation,
    milkEntries: draft.milkEntries,
    minVerifiedRecords: draft.settings.minLactationVerifiedRecords ?? 5,
  });
  if (!check.eligible || !lactation) {
    throw new Error(check.reasons.join(' '));
  }

  const nowIso = new Date().toISOString();
  const verifiedEntries = draft.milkEntries.filter(
    (m) => m.animalId === animal.id && m.lactationId === lactation.id && m.verified && !m.flagged
  );
  const tim = computeLactationMetrics({
    calvingDate: lactation.calvingDate,
    endDate: lactation.endDate || null,
    referenceDate: nowIso,
    status: lactation.status,
    entries: verifiedEntries,
  });

  const totalYield = tim.std305YieldKg;
  const avgDailyYield = tim.weightedAvgDailyKg;
  const avgFatPercent = tim.weightedFatPct;
  const avgProteinPercent = tim.weightedProteinPct;
  const daysInMilk = Math.max(1, tim.effectiveDimFor305 || tim.actualDim);

  const farm = draft.farms.find((f) => f.id === animal.farmId)!;
  const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId)!;
  const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
  const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;

  draft.numberCounters.lactCertSeq += 1;
  const certNumber = formatCertificateNumber(
    'lactation',
    draft.numberCounters.lactCertSeq,
    new Date(nowIso).getFullYear()
  );

  const newCert: Certificate = {
    id: makeCertId('cert'),
    certNumber,
    type: 'lactation',
    animalId: animal.id,
    farmId: farm.id,
    version: 1,
    status: 'active',
    issuedAt: nowIso,
    issuedBy: actor.id,
    snapshotClass: animal.animalClass,
    snapshotKNumber: animal.kNumber || animal.tempRef,
    snapshotRegNumber: animal.regNumber || 'Pending format',
    snapshotBreedName: breed.name,
    snapshotAnimalName: animal.name,
    snapshotEarTag: animal.earTag,
    snapshotFarmName: farm.name,
    snapshotHerdNumber: farm.herdNumber ?? null,
    snapshotOwnerName: animal.currentOwnerName || farmer.fullName,
    snapshotOwnerAddress: animal.currentOwnerAddress || formatFarmerAddress(farmer, farm),
    snapshotBreederName: animal.breederName || farmer.fullName,
    snapshotBreederAddress: animal.breederAddress || formatFarmerAddress(farmer, farm),
    snapshotSex: animal.sex,
    snapshotBirthDate: animal.birthDate,
    snapshotDamKNumber: dam?.kNumber ?? null,
    snapshotDamName: dam?.name ?? null,
    snapshotSireKNumber: sire?.kNumber ?? null,
    snapshotSireName: sire?.name ?? null,
    qrPayload: buildPublicVerifyUrl(baseUrl, certNumber, 1),
    lactationId: lactation.id,
    lactationNumber: lactation.lactationNumber,
    calvingDate: lactation.calvingDate,
    daysInMilk,
    totalYield: Number(totalYield.toFixed(2)),
    avgDailyYield: Number(avgDailyYield.toFixed(2)),
    avgFatPercent: avgFatPercent != null ? Number(avgFatPercent.toFixed(2)) : null,
    avgProteinPercent: avgProteinPercent != null ? Number(avgProteinPercent.toFixed(2)) : null,
    verifiedRecordsCount: verifiedEntries.length,
    pdfFile: `${certNumber}-v1.pdf`,
  };
  draft.certificates.unshift(newCert);
  logCertificateAccess(draft, newCert, 'issue', actor, 'Issued lactation certificate');
  appendAudit(draft, actor, 'LACTATION_CERT_ISSUED', 'certificate', newCert.id, null, {
    certNumber,
    animalId: animal.id,
    recordingScheme: tim.recordingScheme,
    calculationMethod: tim.calculationMethod,
    daysInMilk,
    std305YieldKg: tim.std305YieldKg,
    avgDailyYield: newCert.avgDailyYield,
    verifiedRecords: verifiedEntries.length,
    colostrumExcludedCount: tim.colostrumExcludedCount,
  });
  return newCert;
}

export interface TransferAnimalsPayload {
  animalIds: string[];
  transferDate?: string;
  /** Registered farmer destination (optional) */
  newOwnerFarmerId?: string;
  newOwnerFarmId?: string;
  /** Free-text new owner (used if not picking a registered farmer) */
  newOwnerName?: string;
  newOwnerAddress?: string;
}

/**
 * Transfers one or many animals to a new owner while strictly preserving
 * the original Breeder / 1st Owner unchanged. Creates a Transfer Certificate Letter
 * record and, if a transfer fee exists in the active price table, issues an invoice.
 */
export function transferAnimals(
  draft: KlbaDatabase,
  payload: TransferAnimalsPayload,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { transfer: OwnershipTransfer; invoice: Invoice | null } {
  ensureCertificatesConfig(draft);

  const uniqueIds = [...new Set((payload.animalIds || []).map(String).filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one animal to transfer.');
  }

  const targetAnimals: Animal[] = uniqueIds.map((id) => {
    const a = draft.animals.find((item) => item.id === id);
    if (!a) throw new Error(`Animal ${id} not found.`);
    return a;
  });

  // Resolve new owner (either registered farmer or typed manually)
  let destFarmer: Farmer | undefined;
  let destFarm: Farm | undefined;
  if (payload.newOwnerFarmId) {
    destFarm = draft.farms.find((f) => f.id === payload.newOwnerFarmId);
    if (destFarm) destFarmer = draft.farmers.find((fm) => fm.id === destFarm!.farmerId);
  }
  if (!destFarmer && payload.newOwnerFarmerId) {
    destFarmer = draft.farmers.find((fm) => fm.id === payload.newOwnerFarmerId);
    if (destFarmer && !destFarm) {
      destFarm = draft.farms.find((f) => f.farmerId === destFarmer!.id);
    }
  }

  // Prevent transferring an animal to its own farm or own farmer account
  for (const animal of targetAnimals) {
    const oldFarm = draft.farms.find((f) => f.id === animal.farmId);
    if (destFarm && destFarm.id === animal.farmId) {
      throw new Error('Cannot transfer an animal to its own current farm.');
    }
    if (destFarmer && oldFarm && destFarmer.id === oldFarm.farmerId) {
      throw new Error('Cannot transfer an animal to a farm owned by the same farmer.');
    }
  }

  const newOwnerName = (destFarmer?.fullName || payload.newOwnerName || '').trim();
  const newOwnerAddress = (
    payload.newOwnerAddress?.trim() ||
    (destFarmer ? formatFarmerAddress(destFarmer, destFarm) : '')
  ).trim();
  if (!newOwnerName) throw new Error('New owner name is required.');
  if (!newOwnerAddress) throw new Error('New owner address is required.');

  const nowIso = new Date().toISOString();
  const transferDate = payload.transferDate
    ? new Date(payload.transferDate).toISOString()
    : nowIso;

  // Capture source info from the first animal for letter header & CC
  const firstAnimal = targetAnimals[0];
  const firstFarm = draft.farms.find((f) => f.id === firstAnimal.farmId);
  const firstFarmer = firstFarm ? draft.farmers.find((fm) => fm.id === firstFarm.farmerId) : undefined;
  const ccBreederName = firstAnimal.breederName || firstFarmer?.fullName || 'Original Breeder';
  const ccBreederAddress =
    firstAnimal.breederAddress || formatFarmerAddress(firstFarmer, firstFarm);
  const prevOwnerName = firstAnimal.currentOwnerName || firstFarmer?.fullName || ccBreederName;
  const prevOwnerAddress =
    firstAnimal.currentOwnerAddress || formatFarmerAddress(firstFarmer, firstFarm);

  const snapshots: OwnershipTransferAnimalSnapshot[] = [];

  for (const animal of targetAnimals) {
    const oldFarm = draft.farms.find((f) => f.id === animal.farmId);
    const oldFarmer = oldFarm ? draft.farmers.find((fm) => fm.id === oldFarm.farmerId) : undefined;

    // Preserve Breeder / 1st Owner PERMANENTLY
    const breederName = animal.breederName || oldFarmer?.fullName || 'Original Breeder';
    const breederAddress = animal.breederAddress || formatFarmerAddress(oldFarmer, oldFarm);
    animal.breederName = breederName;
    animal.breederAddress = breederAddress;
    if (!animal.breederFarmerId && oldFarmer) {
      animal.breederFarmerId = oldFarmer.id;
    }

    snapshots.push({
      animalId: animal.id,
      herdNumber: oldFarm?.herdNumber || oldFarm?.name || '—',
      kNumber: animal.kNumber || animal.tempRef,
      name: animal.name,
      earTag: animal.earTag,
      sex: animal.sex,
      regNumber: animal.regNumber || '—',
      grade: animal.animalClass,
      breederName,
      breederAddress,
      previousOwnerName: animal.currentOwnerName || oldFarmer?.fullName || breederName,
      previousOwnerAddress: animal.currentOwnerAddress || formatFarmerAddress(oldFarmer, oldFarm),
    });

    // Update current owner (and farm if transferring to a registered farm)
    animal.currentOwnerName = newOwnerName;
    animal.currentOwnerAddress = newOwnerAddress;
    animal.transferredAt = transferDate;
    if (destFarm) {
      animal.farmId = destFarm.id;
    }
  }

  const seq = draft.transfers.length + 1;
  const letterNumber = formatTransferLetterNumber(seq, new Date(transferDate).getFullYear());

  // Automatically create transfer invoice from price table if transfer fee > 0
  const transferFeeItem = resolveActiveFee(draft.feeSchedule, { category: 'transfer' });
  const unitFee = transferFeeItem?.amountKes ?? 0;
  let invoice: Invoice | null = null;
  if (unitFee > 0) {
    draft.numberCounters.invoiceSeq += 1;
    const invoiceNumber = formatInvoiceNumber(
      draft.numberCounters.invoiceSeq,
      new Date(transferDate).getFullYear()
    );
    const totalKes = unitFee * targetAnimals.length;
    invoice = {
      id: makeCertId('inv'),
      invoiceNumber,
      farmId: destFarm?.id || firstAnimal.farmId,
      farmerId: destFarmer?.id || firstFarmer?.id || 'external',
      farmerName: newOwnerName,
      purpose: 'transfer',
      lines: targetAnimals.map((a) => ({
        description: `Transfer of Ownership — ${a.name}`,
        animalName: a.name,
        kNumber: a.kNumber,
        animalClass: a.animalClass,
        quantity: 1,
        unitAmountKes: unitFee,
        totalKes: unitFee,
      })),
      totalKes,
      paidKes: 0,
      creditedKes: 0,
      status: 'issued',
      issuedAt: nowIso,
      dueDate: addDaysIso(nowIso, 30),
      issuedBy: actor.id,
      emailedTo: destFarmer?.email || firstFarmer?.email || 'info@klba.or.ke',
      emailedAt: nowIso,
      pdfFile: `${invoiceNumber}.pdf`,
    };
    draft.invoices.unshift(invoice);
  }

  const transfer: OwnershipTransfer = {
    id: makeCertId('trf'),
    letterNumber,
    transferDate,
    status: 'verified',
    paymentStatus: invoice ? 'unpaid' : 'waived',
    previousOwnerFarmerId: firstFarmer?.id,
    previousOwnerFarmId: firstFarm?.id,
    previousOwnerEmail: firstFarmer?.email,
    previousOwnerName: prevOwnerName,
    previousOwnerAddress: prevOwnerAddress,
    newOwnerFarmerId: destFarmer?.id,
    newOwnerFarmId: destFarm?.id,
    newOwnerFarmName: destFarm?.name,
    newOwnerEmail: destFarmer?.email,
    newOwnerName,
    newOwnerAddress,
    breederName: ccBreederName,
    breederAddress: ccBreederAddress,
    animalIds: uniqueIds,
    animals: snapshots,
    invoiceId: invoice?.id,
    invoiceNumber: invoice?.invoiceNumber,
    transferFeeKes: invoice?.totalKes ?? 0,
    pdfFile: `${letterNumber}.pdf`,
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: nowIso,
  };
  draft.transfers.unshift(transfer);

  appendAudit(draft, actor, 'ANIMALS_TRANSFERRED', 'transfer', transfer.id, null, {
    letterNumber,
    count: targetAnimals.length,
    animalIds: uniqueIds,
    newOwnerName,
    invoiceNumber: invoice?.invoiceNumber ?? null,
    transferFeeKes: transfer.transferFeeKes,
  });

  return { transfer, invoice };
}

export interface TransferRecipientSearchResult {
  farmId: string;
  farmName: string;
  ownerName: string;
  accountType: Farmer['type'];
}

/**
 * Searches eligible destination farms ONLY after the user starts typing a farmer name,
 * farm name, or business name. Excludes the caller/source farmer's own farms and
 * intentionally omits farm/herd numbers and contact info from results.
 */
export function searchTransferRecipientFarms(
  db: KlbaDatabase,
  query: string,
  excludeFarmerIds: ReadonlyArray<string> = [],
  excludeFarmIds: ReadonlyArray<string> = []
): TransferRecipientSearchResult[] {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 1) return [];

  const excludedFarmerSet = new Set(excludeFarmerIds.filter(Boolean));
  const excludedFarmSet = new Set(excludeFarmIds.filter(Boolean));
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));

  const matches: TransferRecipientSearchResult[] = [];
  for (const farm of db.farms) {
    if (farm.status === 'blocked') continue;
    if (excludedFarmSet.has(farm.id)) continue;
    if (excludedFarmerSet.has(farm.farmerId)) continue;

    const farmer = farmerById.get(farm.farmerId);
    if (!farmer) continue;

    const haystack = [farm.name, farmer.fullName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) continue;

    matches.push({
      farmId: farm.id,
      farmName: farm.name,
      ownerName: farmer.fullName,
      accountType: farmer.type,
    });
  }

  return matches.slice(0, 20);
}

/**
 * Step 1 of the verified ownership transfer workflow:
 * Creates an ownership transfer request without modifying animal ownership yet.
 * Enforces that a farmer cannot transfer animals to their own farm or account.
 * If an active transfer fee > 0 applies, the transfer starts in `pending_payment`
 * so the fee must be paid before verification can take place.
 */
export function requestOwnershipTransfer(
  draft: KlbaDatabase,
  payload: TransferAnimalsPayload,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { transfer: OwnershipTransfer; invoice: Invoice | null } {
  ensureCertificatesConfig(draft);

  const uniqueIds = [...new Set((payload.animalIds || []).map(String).filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one verified animal to transfer.');
  }

  const targetAnimals: Animal[] = uniqueIds.map((id) => {
    const a = draft.animals.find((item) => item.id === id);
    if (!a) throw new Error(`Animal ${id} not found.`);
    if (a.status !== 'verified') {
      throw new Error(`Only verified animals can be transferred (${a.name} is ${a.status}).`);
    }
    return a;
  });

  // Prevent duplicate open transfer requests on any selected animal
  const openTransfer = draft.transfers.find(
    (t) =>
      (t.status === 'pending_payment' || t.status === 'pending_verification') &&
      t.animalIds.some((aid) => uniqueIds.includes(aid))
  );
  if (openTransfer) {
    throw new Error(
      `An ownership transfer (${openTransfer.letterNumber}) is already in progress for one of the selected animals.`
    );
  }

  const sourceFarmIds = [...new Set(targetAnimals.map((a) => a.farmId))];
  const sourceFarms = sourceFarmIds
    .map((fid) => draft.farms.find((f) => f.id === fid))
    .filter((f): f is Farm => Boolean(f));
  const sourceFarmerIds = [...new Set(sourceFarms.map((f) => f.farmerId))];
  if (sourceFarmerIds.length !== 1) {
    throw new Error('Select animals belonging to one owner per ownership transfer request.');
  }
  const sourceFarmerId = sourceFarmerIds[0];
  const sourceFarmer = draft.farmers.find((fm) => fm.id === sourceFarmerId);

  if (actor.role === 'farmer') {
    const actorFarmer = draft.farmers.find((fm) => fm.userId === actor.id);
    if (!actorFarmer || actorFarmer.id !== sourceFarmerId) {
      throw new Error('You can only request ownership transfers for verified animals from your own farm.');
    }
  }

  // Destination must be a registered farm owned by a DIFFERENT farmer
  let destFarm: Farm | undefined;
  let destFarmer: Farmer | undefined;
  if (payload.newOwnerFarmId) {
    destFarm = draft.farms.find((f) => f.id === payload.newOwnerFarmId);
    if (!destFarm) throw new Error('Selected destination farm was not found.');
    destFarmer = draft.farmers.find((fm) => fm.id === destFarm!.farmerId);
  } else if (payload.newOwnerFarmerId) {
    destFarmer = draft.farmers.find((fm) => fm.id === payload.newOwnerFarmerId);
    if (destFarmer) {
      destFarm = draft.farms.find((f) => f.farmerId === destFarmer!.id && f.status !== 'blocked');
    }
  }

  if (actor.role === 'farmer' && !destFarm) {
    throw new Error('Search and select another registered farm as the recipient.');
  }
  if (!destFarm && !payload.newOwnerName?.trim()) {
    throw new Error('Select a destination farm owned by another farmer.');
  }
  if (destFarm && destFarm.status === 'blocked') {
    throw new Error('The selected destination farm is blocked and cannot receive transfers.');
  }

  // Strict self-transfer block: same farm OR any farm owned by the same farmer
  if (destFarm && (sourceFarmIds.includes(destFarm.id) || destFarm.farmerId === sourceFarmerId)) {
    throw new Error('You cannot transfer an animal to your own farm. Select another farmer’s farm.');
  }
  if (destFarmer && destFarmer.id === sourceFarmerId) {
    throw new Error('You cannot transfer an animal to your own account. Select another farm.');
  }
  if (actor.role === 'farmer' && destFarmer && destFarmer.userId === actor.id) {
    throw new Error('You cannot transfer an animal to your own account.');
  }

  const newOwnerName = (destFarmer?.fullName || payload.newOwnerName || '').trim();
  const newOwnerAddress = (
    payload.newOwnerAddress?.trim() ||
    (destFarmer ? formatFarmerAddress(destFarmer, destFarm) : '')
  ).trim();
  if (!newOwnerName) throw new Error('Recipient farmer or owner name is required.');
  if (!newOwnerAddress) throw new Error('Recipient postal address is required.');

  const nowIso = new Date().toISOString();
  const transferDate = payload.transferDate
    ? new Date(payload.transferDate).toISOString()
    : nowIso;

  const firstAnimal = targetAnimals[0];
  const firstFarm = sourceFarms[0];
  const ccBreederName = firstAnimal.breederName || sourceFarmer?.fullName || 'Original Breeder';
  const ccBreederAddress =
    firstAnimal.breederAddress || formatFarmerAddress(sourceFarmer, firstFarm);
  const prevOwnerName = firstAnimal.currentOwnerName || sourceFarmer?.fullName || ccBreederName;
  const prevOwnerAddress =
    firstAnimal.currentOwnerAddress || formatFarmerAddress(sourceFarmer, firstFarm);

  const snapshots: OwnershipTransferAnimalSnapshot[] = targetAnimals.map((animal) => {
    const oldFarm = draft.farms.find((f) => f.id === animal.farmId);
    const oldFarmer = oldFarm ? draft.farmers.find((fm) => fm.id === oldFarm.farmerId) : undefined;
    const breederName = animal.breederName || oldFarmer?.fullName || 'Original Breeder';
    const breederAddress = animal.breederAddress || formatFarmerAddress(oldFarmer, oldFarm);
    return {
      animalId: animal.id,
      herdNumber: oldFarm?.herdNumber || oldFarm?.name || '—',
      kNumber: animal.kNumber || animal.tempRef,
      name: animal.name,
      earTag: animal.earTag,
      sex: animal.sex,
      regNumber: animal.regNumber || '—',
      grade: animal.animalClass,
      breederName,
      breederAddress,
      previousOwnerName: animal.currentOwnerName || oldFarmer?.fullName || breederName,
      previousOwnerAddress: animal.currentOwnerAddress || formatFarmerAddress(oldFarmer, oldFarm),
    };
  });

  const seq = draft.transfers.length + 1;
  const letterNumber = formatTransferLetterNumber(seq, new Date(transferDate).getFullYear());

  const transferFeeItem = resolveActiveFee(draft.feeSchedule, { category: 'transfer' });
  const unitFee = transferFeeItem?.amountKes ?? 0;
  let invoice: Invoice | null = null;
  if (unitFee > 0) {
    draft.numberCounters.invoiceSeq += 1;
    const invoiceNumber = formatInvoiceNumber(
      draft.numberCounters.invoiceSeq,
      new Date(transferDate).getFullYear()
    );
    const totalKes = unitFee * targetAnimals.length;
    invoice = {
      id: makeCertId('inv'),
      invoiceNumber,
      farmId: firstFarm?.id || firstAnimal.farmId,
      farmerId: sourceFarmer?.id || destFarmer?.id || 'external',
      farmerName: prevOwnerName,
      purpose: 'transfer',
      lines: targetAnimals.map((a) => ({
        description: `Transfer of Ownership — ${a.name}`,
        animalName: a.name,
        kNumber: a.kNumber,
        animalClass: a.animalClass,
        quantity: 1,
        unitAmountKes: unitFee,
        totalKes: unitFee,
      })),
      totalKes,
      paidKes: 0,
      creditedKes: 0,
      status: 'unpaid',
      issuedAt: nowIso,
      dueDate: addDaysIso(nowIso, 30),
      issuedBy: actor.id,
      emailedTo: sourceFarmer?.email || destFarmer?.email || 'info@klba.or.ke',
      emailedAt: nowIso,
      pdfFile: `${invoiceNumber}.pdf`,
    };
    draft.invoices.unshift(invoice);
  }

  const requiresFeeFirst = Boolean(invoice && invoice.totalKes > 0);
  const transfer: OwnershipTransfer = {
    id: makeCertId('trf'),
    letterNumber,
    transferDate,
    status: requiresFeeFirst ? 'pending_payment' : 'pending_verification',
    paymentStatus: requiresFeeFirst ? 'unpaid' : 'waived',
    previousOwnerFarmerId: sourceFarmer?.id,
    previousOwnerFarmId: firstFarm?.id,
    previousOwnerEmail: sourceFarmer?.email,
    previousOwnerName: prevOwnerName,
    previousOwnerAddress: prevOwnerAddress,
    newOwnerFarmerId: destFarmer?.id,
    newOwnerFarmId: destFarm?.id,
    newOwnerFarmName: destFarm?.name,
    newOwnerEmail: destFarmer?.email,
    newOwnerName,
    newOwnerAddress,
    breederName: ccBreederName,
    breederAddress: ccBreederAddress,
    animalIds: uniqueIds,
    animals: snapshots,
    invoiceId: invoice?.id,
    invoiceNumber: invoice?.invoiceNumber,
    transferFeeKes: invoice?.totalKes ?? 0,
    requestedBy: actor.id,
    requestedByName: actor.name,
    pdfFile: `${letterNumber}.pdf`,
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: nowIso,
  };
  draft.transfers.unshift(transfer);

  if (!requiresFeeFirst) {
    const noticeMsg = `${prevOwnerName} requested ownership transfer ${letterNumber} (${targetAnimals.length} animal(s)) to ${destFarm?.name || newOwnerName}. Ready for verification.`;
    draft.notifications.unshift(
      {
        id: makeCertId('n'),
        recipientRole: 'staff',
        title: `Ownership transfer awaiting verification (${letterNumber})`,
        message: noticeMsg,
        entityType: 'transfer',
        entityId: transfer.id,
        readBy: [],
        createdAt: nowIso,
      },
      {
        id: makeCertId('n'),
        recipientRole: 'ceo',
        title: `Ownership transfer awaiting verification (${letterNumber})`,
        message: noticeMsg,
        entityType: 'transfer',
        entityId: transfer.id,
        readBy: [],
        createdAt: nowIso,
      }
    );
  }

  appendAudit(draft, actor, 'OWNERSHIP_TRANSFER_REQUESTED', 'transfer', transfer.id, null, {
    letterNumber,
    count: targetAnimals.length,
    animalIds: uniqueIds,
    fromFarmId: firstFarm?.id ?? null,
    toFarmId: destFarm?.id ?? null,
    newOwnerName,
    status: transfer.status,
    transferFeeKes: transfer.transferFeeKes,
  });

  return { transfer, invoice };
}

export interface PayOwnershipTransferInput {
  method?: 'mpesa' | 'card' | 'bank';
  reference?: string;
  bankSlipFile?: string;
  bankSlipOriginalName?: string;
  bankSlipMimeType?: string;
}

/**
 * Step 2 of the verified ownership transfer workflow:
 * Processes transfer fee payment first and advances the transfer to `pending_verification`.
 * Emits role-separated payment notifications (Staff only see "Paid"; IT, CEO & Accountant see exact amount).
 */
export function payOwnershipTransferFee(
  draft: KlbaDatabase,
  transferId: string,
  input: PayOwnershipTransferInput,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { transfer: OwnershipTransfer; invoice: Invoice; receipt: Receipt } {
  ensureCertificatesConfig(draft);
  const transfer = draft.transfers.find((t) => t.id === transferId);
  if (!transfer) throw new Error('Ownership transfer request not found.');
  if (transfer.status === 'verified') {
    throw new Error('This ownership transfer has already been verified.');
  }
  if (transfer.status === 'rejected') {
    throw new Error('Rejected ownership transfers cannot be paid.');
  }
  if (transfer.paymentStatus === 'paid' && transfer.status === 'pending_verification') {
    throw new Error('The transfer fee for this request has already been paid.');
  }

  if (actor.role === 'farmer') {
    const actorFarmer = draft.farmers.find((fm) => fm.userId === actor.id);
    const isParty =
      transfer.requestedBy === actor.id ||
      (actorFarmer &&
        (actorFarmer.id === transfer.previousOwnerFarmerId ||
          actorFarmer.id === transfer.newOwnerFarmerId));
    if (!isParty) {
      throw new Error('You are not authorized to pay fees for this ownership transfer.');
    }
  }

  const nowIso = new Date().toISOString();
  const method: 'mpesa' | 'card' | 'bank' =
    input.method === 'card' || input.method === 'bank' ? input.method : 'mpesa';
  const defaultPrefix = method === 'mpesa' ? 'STK' : method === 'card' ? 'CRD' : 'BNK';
  const reference = String(
    input.reference || `${defaultPrefix}-${Date.now().toString().slice(-6)}`
  ).trim();

  const sourceFarm = transfer.previousOwnerFarmId
    ? draft.farms.find((f) => f.id === transfer.previousOwnerFarmId)
    : undefined;
  const sourceFarmer = transfer.previousOwnerFarmerId
    ? draft.farmers.find((fm) => fm.id === transfer.previousOwnerFarmerId)
    : undefined;
  const payerEmail = transfer.previousOwnerEmail || sourceFarmer?.email || transfer.newOwnerEmail || 'info@klba.or.ke';

  let inv = transfer.invoiceId
    ? draft.invoices.find((i) => i.id === transfer.invoiceId)
    : undefined;
  if (!inv) {
    const transferFeeItem = resolveActiveFee(draft.feeSchedule, { category: 'transfer' });
    const unitFee = transferFeeItem?.amountKes ?? 1500;
    const totalKes = Math.max(unitFee * transfer.animalIds.length, Number(transfer.transferFeeKes || 0));
    draft.numberCounters.invoiceSeq += 1;
    const invoiceNumber = formatInvoiceNumber(draft.numberCounters.invoiceSeq);
    inv = {
      id: makeCertId('inv'),
      invoiceNumber,
      farmId: sourceFarm?.id || transfer.newOwnerFarmId || 'unknown',
      farmerId: sourceFarmer?.id || transfer.newOwnerFarmerId || 'external',
      farmerName: transfer.previousOwnerName,
      purpose: 'transfer',
      lines: transfer.animals.map((a) => ({
        description: `Transfer of Ownership — ${a.name}`,
        animalName: a.name,
        kNumber: a.kNumber,
        animalClass: a.grade,
        quantity: 1,
        unitAmountKes: unitFee,
        totalKes: unitFee,
      })),
      totalKes,
      paidKes: 0,
      creditedKes: 0,
      status: 'unpaid',
      issuedAt: nowIso,
      dueDate: addDaysIso(nowIso, 30),
      issuedBy: actor.id,
      emailedTo: payerEmail,
      emailedAt: nowIso,
      pdfFile: `${invoiceNumber}.pdf`,
    };
    draft.invoices.unshift(inv);
    transfer.invoiceId = inv.id;
    transfer.invoiceNumber = inv.invoiceNumber;
  }

  const amountKes = inv.totalKes;
  const paymentId = makeCertId('pay');
  draft.payments.push({
    id: paymentId,
    invoiceId: inv.id,
    farmId: inv.farmId,
    method,
    reference,
    amountKes,
    status: 'completed',
    bankSlipFile: input.bankSlipFile,
    bankSlipOriginalName: input.bankSlipOriginalName,
    bankSlipMimeType: input.bankSlipMimeType,
    recordedBy: actor.id,
    recordedByName: actor.name,
    recordedAt: nowIso,
  });

  draft.numberCounters.receiptSeq += 1;
  const receiptNumber = formatReceiptNumber(draft.numberCounters.receiptSeq);
  const receipt: Receipt = {
    id: makeCertId('rct'),
    receiptNumber,
    invoiceId: inv.id,
    paymentId,
    farmId: inv.farmId,
    herdNumber: sourceFarm?.herdNumber ?? null,
    farmerName: transfer.previousOwnerName,
    farmName: sourceFarm?.name ?? transfer.previousOwnerName,
    amountKes,
    method,
    reference,
    issuedAt: nowIso,
    emailedTo: payerEmail,
  };
  draft.receipts.unshift(receipt);

  inv.paidKes = amountKes;
  inv.status = 'paid';
  inv.paidAt = nowIso;
  inv.paidMethod = method;
  inv.paidReference = reference;
  inv.receiptNumber = receiptNumber;

  transfer.paymentStatus = 'paid';
  transfer.status = 'pending_verification';
  transfer.transferFeeKes = amountKes;
  transfer.paymentId = paymentId;
  transfer.receiptId = receipt.id;
  transfer.receiptNumber = receiptNumber;
  transfer.paymentMethod = method;
  transfer.paymentReference = reference;
  transfer.paidAt = nowIso;
  transfer.paidBy = actor.id;

  const destLabel = transfer.newOwnerFarmName || transfer.newOwnerName;
  const fromLabel = sourceFarm?.name || transfer.previousOwnerName;
  const amountText = `KES ${amountKes.toLocaleString()}`;

  emitPaymentNotifications(draft, {
    entityType: 'transfer',
    entityId: transfer.id,
    amountKes,
    method,
    reference,
    createdAt: nowIso,
    staffTitle: `Paid ownership transfer ready for verification (${transfer.letterNumber})`,
    staffMessage: `${fromLabel} to ${destLabel} (${transfer.animals.length} animal(s)) — Paid (${reference}).`,
    exactTitle: `Ownership transfer fee paid — ${amountText} (${receiptNumber})`,
    exactMessage: `${fromLabel} to ${destLabel} (${transfer.letterNumber}, ${transfer.animals.length} animal(s)) — ${amountText} paid via ${method.toUpperCase()} (${reference}).`,
  });

  if (sourceFarmer?.userId) {
    draft.notifications.unshift({
      id: makeCertId('n'),
      recipientRole: 'farmer',
      recipientUserId: sourceFarmer.userId,
      title: `Transfer fee paid — ${transfer.letterNumber} (${amountText})`,
      message: `Your ownership transfer fee (${amountText}, Receipt ${receiptNumber}) was received. Awaiting KLBA staff verification before transfer letter issuance.`,
      entityType: 'transfer',
      entityId: transfer.id,
      readBy: [],
      createdAt: nowIso,
    });
  }

  draft.outboundMessages.unshift({
    id: makeCertId('msg'),
    channel: 'email',
    to: payerEmail,
    subject: `KLBA Transfer Fee Receipt ${receiptNumber} — ${transfer.letterNumber}`,
    body: `Dear ${transfer.previousOwnerName},\n\nWe have received ${amountText} via ${method.toUpperCase()} (${reference}) for ownership transfer request ${transfer.letterNumber} (${transfer.animals.length} animal(s) to ${destLabel}).\n\nOfficial Receipt Number: ${receiptNumber}\nYour request is now queued for KLBA verification. Once verified, the signed Transfer Certificate Letter will be emailed to both farms.\n\nKenya Stud Book, Nakuru`,
    status: 'sent',
    createdAt: nowIso,
    sentAt: nowIso,
  });

  appendAudit(draft, actor, 'OWNERSHIP_TRANSFER_FEE_PAID', 'transfer', transfer.id, null, {
    letterNumber: transfer.letterNumber,
    receiptNumber,
    amountKes,
    method,
    reference,
  });

  return { transfer, invoice: inv, receipt };
}

/**
 * Step 3 of the verified ownership transfer workflow:
 * Verifies a fee-paid ownership transfer, updates animal ownership & farm while permanently
 * preserving original Breeder / 1st Owner, and issues the Transfer Letter to BOTH farmers' emails.
 */
export function verifyOwnershipTransfer(
  draft: KlbaDatabase,
  transferId: string,
  actor: Pick<User, 'id' | 'name' | 'role'>
): { transfer: OwnershipTransfer; emailedRecipients: string[] } {
  ensureCertificatesConfig(draft);
  if (actor.role !== 'staff' && actor.role !== 'ceo') {
    throw new Error('Only KLBA staff or the CEO can verify ownership transfers.');
  }

  const transfer = draft.transfers.find((t) => t.id === transferId);
  if (!transfer) throw new Error('Ownership transfer request not found.');
  if (transfer.status === 'verified') {
    throw new Error('This ownership transfer is already verified.');
  }
  if (transfer.status === 'rejected') {
    throw new Error('Rejected ownership transfers cannot be verified.');
  }
  if ((transfer.transferFeeKes ?? 0) > 0 && transfer.paymentStatus !== 'paid') {
    throw new Error('Transfer fee must be paid first before verifying this ownership transfer.');
  }

  const destFarm = transfer.newOwnerFarmId
    ? draft.farms.find((f) => f.id === transfer.newOwnerFarmId)
    : undefined;
  const destFarmer = transfer.newOwnerFarmerId
    ? draft.farmers.find((fm) => fm.id === transfer.newOwnerFarmerId)
    : destFarm
    ? draft.farmers.find((fm) => fm.id === destFarm.farmerId)
    : undefined;
  const sourceFarmer = transfer.previousOwnerFarmerId
    ? draft.farmers.find((fm) => fm.id === transfer.previousOwnerFarmerId)
    : undefined;

  if (destFarm && sourceFarmer && destFarm.farmerId === sourceFarmer.id) {
    throw new Error('Cannot verify a transfer to the same farmer’s own farm.');
  }

  const nowIso = new Date().toISOString();
  for (const animalId of transfer.animalIds) {
    const animal = draft.animals.find((a) => a.id === animalId);
    if (!animal) throw new Error(`Animal ${animalId} no longer exists.`);
    if (destFarm && animal.farmId === destFarm.id) {
      throw new Error(`Animal ${animal.name} already belongs to destination farm ${destFarm.name}.`);
    }
    const oldFarm = draft.farms.find((f) => f.id === animal.farmId);
    const oldFarmer = oldFarm ? draft.farmers.find((fm) => fm.id === oldFarm.farmerId) : undefined;

    // Preserve Breeder / 1st Owner PERMANENTLY
    animal.breederName = animal.breederName || oldFarmer?.fullName || transfer.breederName;
    animal.breederAddress =
      animal.breederAddress || formatFarmerAddress(oldFarmer, oldFarm) || transfer.breederAddress;
    if (!animal.breederFarmerId && oldFarmer) {
      animal.breederFarmerId = oldFarmer.id;
    }

    animal.currentOwnerName = transfer.newOwnerName;
    animal.currentOwnerAddress = transfer.newOwnerAddress;
    animal.transferredAt = transfer.transferDate;
    if (destFarm) {
      animal.farmId = destFarm.id;
    }
  }

  transfer.status = 'verified';
  transfer.verifiedBy = actor.id;
  transfer.verifiedByName = actor.name;
  transfer.verifiedAt = nowIso;

  const prevEmail = (transfer.previousOwnerEmail || sourceFarmer?.email || '').trim().toLowerCase();
  const newEmail = (transfer.newOwnerEmail || destFarmer?.email || '').trim().toLowerCase();
  const recipients = [...new Set([prevEmail, newEmail].filter((e) => e.includes('@')))];

  const animalLines = transfer.animals
    .map(
      (a, idx) =>
        `${idx + 1}. ${a.name} (${a.kNumber || a.earTag}) · Ear Tag: ${a.earTag} · Class: ${a.grade} · Original Breeder: ${a.breederName}`
    )
    .join('\n');
  const transferDateLabel = formatLetterDate(transfer.transferDate);
  const destLabel = transfer.newOwnerFarmName
    ? `${transfer.newOwnerFarmName} (${transfer.newOwnerName})`
    : transfer.newOwnerName;

  for (const recipientEmail of recipients) {
    const isIncomingOwner = recipientEmail === newEmail;
    const recipientName = isIncomingOwner ? transfer.newOwnerName : transfer.previousOwnerName;
    draft.outboundMessages.unshift({
      id: makeCertId('msg'),
      channel: 'email',
      to: recipientEmail,
      subject: `KLBA Ownership Transfer Letter ${transfer.letterNumber} — ${transfer.animals.length} Animal(s)`,
      body: `Dear ${recipientName},\n\nThe Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book confirms that Ownership Transfer ${transfer.letterNumber} dated ${transferDateLabel} has been verified by ${actor.name}.\n\nFrom: ${transfer.previousOwnerName}\nTo: ${destLabel}\nOfficial Transfer Certificate Letter: ${transfer.letterNumber}.pdf\n\nTransferred Animal(s) (Original Breeder / 1st Owner preserved):\n${animalLines}\n\nYou may download the official signed Transfer Certificate Letter PDF from the Ownership Transfers section of your KLBA portal.\n\nKenya Stud Book, Nakuru`,
      status: 'sent',
      createdAt: nowIso,
      sentAt: nowIso,
    });
  }

  transfer.emailedRecipients = recipients;
  transfer.emailedAt = nowIso;

  if (sourceFarmer?.userId) {
    draft.notifications.unshift({
      id: makeCertId('n'),
      recipientRole: 'farmer',
      recipientUserId: sourceFarmer.userId,
      title: `Transfer Letter Issued (${transfer.letterNumber})`,
      message: `Ownership transfer ${transfer.letterNumber} to ${destLabel} has been verified and the official transfer letter has been sent to both farmers' emails.`,
      entityType: 'transfer',
      entityId: transfer.id,
      readBy: [],
      createdAt: nowIso,
    });
  }
  if (destFarmer?.userId && destFarmer.userId !== sourceFarmer?.userId) {
    draft.notifications.unshift({
      id: makeCertId('n'),
      recipientRole: 'farmer',
      recipientUserId: destFarmer.userId,
      title: `Ownership Transferred to Your Herd (${transfer.letterNumber})`,
      message: `${transfer.animals.length} animal(s) from ${transfer.previousOwnerName} have been verified and transferred to ${destLabel}. The official transfer letter has been sent to both farmers' emails.`,
      entityType: 'transfer',
      entityId: transfer.id,
      readBy: [],
      createdAt: nowIso,
    });
  }

  appendAudit(draft, actor, 'OWNERSHIP_TRANSFER_VERIFIED', 'transfer', transfer.id, null, {
    letterNumber: transfer.letterNumber,
    animalIds: transfer.animalIds,
    newOwnerFarmId: transfer.newOwnerFarmId ?? null,
    newOwnerName: transfer.newOwnerName,
    emailedRecipients: recipients,
  });

  return { transfer, emailedRecipients: recipients };
}

export function rejectOwnershipTransfer(
  draft: KlbaDatabase,
  transferId: string,
  reason: string,
  actor: Pick<User, 'id' | 'name' | 'role'>
): OwnershipTransfer {
  ensureCertificatesConfig(draft);
  if (actor.role !== 'staff' && actor.role !== 'ceo') {
    throw new Error('Only KLBA staff or the CEO can reject ownership transfers.');
  }
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) throw new Error('Enter a reason for rejecting this ownership transfer.');

  const transfer = draft.transfers.find((t) => t.id === transferId);
  if (!transfer) throw new Error('Ownership transfer request not found.');
  if (transfer.status === 'verified') {
    throw new Error('Verified ownership transfers cannot be rejected.');
  }

  const nowIso = new Date().toISOString();
  transfer.status = 'rejected';
  transfer.rejectionReason = cleanReason;
  transfer.rejectedBy = actor.id;
  transfer.rejectedByName = actor.name;
  transfer.rejectedAt = nowIso;

  const sourceFarmer = transfer.previousOwnerFarmerId
    ? draft.farmers.find((fm) => fm.id === transfer.previousOwnerFarmerId)
    : undefined;
  if (sourceFarmer?.userId) {
    draft.notifications.unshift({
      id: makeCertId('n'),
      recipientRole: 'farmer',
      recipientUserId: sourceFarmer.userId,
      title: `Ownership Transfer Rejected (${transfer.letterNumber})`,
      message: `Ownership transfer ${transfer.letterNumber} was not approved: ${cleanReason}`,
      entityType: 'transfer',
      entityId: transfer.id,
      readBy: [],
      createdAt: nowIso,
    });
  }

  appendAudit(draft, actor, 'OWNERSHIP_TRANSFER_REJECTED', 'transfer', transfer.id, null, {
    letterNumber: transfer.letterNumber,
    reason: cleanReason,
  });

  return transfer;
}

/**
 * Synchronizes every ACTIVE certificate (registration & lactation) for an animal
 * with the live animal, farm, breed, breeder, owner, and parent records.
 * Historical superseded and revoked certificates are never mutated.
 * Optionally cascades parent name/K-number changes to direct offspring active certificates.
 */
export function syncActiveCertificatesFromAnimal(
  draft: KlbaDatabase,
  animal: Animal,
  actor?: Pick<User, 'id' | 'name' | 'role'>,
  note?: string,
  opts?: { includeOffspring?: boolean }
): Certificate[] {
  const synced: Certificate[] = [];
  const activeCerts = draft.certificates.filter(
    (c) => c.animalId === animal.id && c.status === 'active'
  );

  if (activeCerts.length > 0) {
    const farm = draft.farms.find((f) => f.id === animal.farmId);
    const farmer = farm ? draft.farmers.find((fm) => fm.id === farm.farmerId) : undefined;
    const breed = draft.breeds.find((b) => b.id === animal.breedId);
    const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
    const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;
    const fallbackAddress = farmer || farm ? formatFarmerAddress(farmer, farm) : '';

    for (const cert of activeCerts) {
      const next: Partial<Certificate> = {
        snapshotClass: animal.animalClass,
        snapshotKNumber: animal.kNumber || cert.snapshotKNumber,
        snapshotRegNumber: animal.regNumber ?? cert.snapshotRegNumber,
        snapshotBreedName: breed?.name || cert.snapshotBreedName,
        snapshotAnimalName: animal.name,
        snapshotEarTag: animal.earTag,
        snapshotFarmName: farm?.name || cert.snapshotFarmName,
        snapshotHerdNumber: farm?.herdNumber ?? null,
        snapshotSex: animal.sex,
        snapshotBirthDate: animal.birthDate,
        snapshotDamKNumber: dam?.kNumber ?? null,
        snapshotDamName: dam?.name ?? null,
        snapshotSireKNumber: sire?.kNumber ?? null,
        snapshotSireName: sire?.name ?? null,
        snapshotBreederName:
          animal.breederName || farmer?.fullName || cert.snapshotBreederName || cert.snapshotOwnerName,
        snapshotBreederAddress:
          animal.breederAddress || fallbackAddress || cert.snapshotBreederAddress,
        snapshotOwnerName: animal.currentOwnerName || farmer?.fullName || cert.snapshotOwnerName,
        snapshotOwnerAddress:
          animal.currentOwnerAddress || fallbackAddress || cert.snapshotOwnerAddress,
      };

      const changedFields: string[] = [];
      for (const [key, value] of Object.entries(next) as Array<[keyof Certificate, unknown]>) {
        if (cert[key] !== value) {
          (cert as unknown as Record<string, unknown>)[key] = value;
          changedFields.push(String(key));
        }
      }

      const clearedFlag = Boolean(cert.needsNewVersion);
      cert.needsNewVersion = false;

      if (changedFields.length > 0 || clearedFlag) {
        if (actor && changedFields.length > 0) {
          logCertificateAccess(
            draft,
            cert,
            'edit',
            actor,
            note || `Auto-synced from updated animal record (${changedFields.length} field${changedFields.length === 1 ? '' : 's'})`
          );
        }
        synced.push(cert);
      }
    }

    animal.certificateNeedsNewVersion = false;
  }

  if (opts?.includeOffspring !== false) {
    const offspring = draft.animals.filter(
      (a) => a.id !== animal.id && (a.damId === animal.id || a.sireId === animal.id)
    );
    for (const child of offspring) {
      const childSynced = syncActiveCertificatesFromAnimal(
        draft,
        child,
        actor,
        note || `Auto-synced parent details from ${animal.name}`,
        { includeOffspring: false }
      );
      synced.push(...childSynced);
    }
  }

  return synced;
}

/**
 * Synchronizes active certificates for all animals stationed on a given farm.
 * When prevFarmAddress is provided, also updates animal owner/breeder addresses
 * that still matched the farm's previous formatted address.
 */
export function syncActiveCertificatesForFarm(
  draft: KlbaDatabase,
  farmId: string,
  actor?: Pick<User, 'id' | 'name' | 'role'>,
  note?: string,
  opts?: { prevFarmAddress?: string }
): Certificate[] {
  const farm = draft.farms.find((f) => f.id === farmId);
  if (!farm) return [];
  const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId);
  const nextAddress = formatFarmerAddress(farmer, farm);
  const prevAddress = opts?.prevFarmAddress;

  const synced: Certificate[] = [];
  const seenCertIds = new Set<string>();
  const animalsOnFarm = draft.animals.filter((a) => a.farmId === farmId);

  for (const animal of animalsOnFarm) {
    if (prevAddress && prevAddress !== nextAddress) {
      if (!animal.currentOwnerAddress || animal.currentOwnerAddress === prevAddress) {
        animal.currentOwnerAddress = nextAddress;
      }
      if (
        farmer &&
        animal.breederFarmerId === farmer.id &&
        (!animal.breederAddress || animal.breederAddress === prevAddress)
      ) {
        animal.breederAddress = nextAddress;
      }
    }
    const updatedCerts = syncActiveCertificatesFromAnimal(
      draft,
      animal,
      actor,
      note || `Auto-synced from updated farm record (${farm.name})`,
      { includeOffspring: false }
    );
    for (const c of updatedCerts) {
      if (!seenCertIds.has(c.id)) {
        seenCertIds.add(c.id);
        synced.push(c);
      }
    }
  }

  return synced;
}

/**
 * Synchronizes owner/breeder details and active certificates for a farmer/owner record.
 * Carefully preserves transferred animal boundaries:
 * - Current owner fields update only on animals currently stationed on the farmer's farms
 *   (and only if they still matched the farmer's previous name/address).
 * - Breeder fields update only on animals originally bred by this farmer
 *   (and only if they still matched the farmer's previous name/address).
 */
export function syncActiveCertificatesForFarmer(
  draft: KlbaDatabase,
  farmerId: string,
  actor?: Pick<User, 'id' | 'name' | 'role'>,
  note?: string,
  prevSnapshot?: { fullName: string; farmAddresses: Record<string, string> }
): Certificate[] {
  const farmer = draft.farmers.find((fm) => fm.id === farmerId);
  if (!farmer) return [];

  const ownedFarms = draft.farms.filter((f) => f.farmerId === farmerId);
  const ownedFarmIds = new Set(ownedFarms.map((f) => f.id));
  const primaryFarm = ownedFarms[0];
  const prevName = prevSnapshot?.fullName;
  const fallbackPrevAddresses = new Set(
    Object.values(prevSnapshot?.farmAddresses ?? {}).filter(Boolean)
  );
  const synced: Certificate[] = [];
  const seenCertIds = new Set<string>();

  for (const animal of draft.animals) {
    const isCurrentFarm = ownedFarmIds.has(animal.farmId);
    const isOriginalBreeder = animal.breederFarmerId === farmer.id;
    if (!isCurrentFarm && !isOriginalBreeder) continue;

    let animalTouched = false;
    const targetFarm = isCurrentFarm
      ? ownedFarms.find((f) => f.id === animal.farmId)
      : primaryFarm;
    const nextAddress = formatFarmerAddress(farmer, targetFarm);
    const prevFarmAddress = targetFarm
      ? prevSnapshot?.farmAddresses[targetFarm.id]
      : undefined;

    if (isCurrentFarm) {
      if (
        !animal.currentOwnerName ||
        (prevName && animal.currentOwnerName === prevName)
      ) {
        if (animal.currentOwnerName !== farmer.fullName) {
          animal.currentOwnerName = farmer.fullName;
          animalTouched = true;
        }
      }
      if (
        !animal.currentOwnerAddress ||
        (prevFarmAddress && animal.currentOwnerAddress === prevFarmAddress) ||
        fallbackPrevAddresses.has(animal.currentOwnerAddress)
      ) {
        if (animal.currentOwnerAddress !== nextAddress) {
          animal.currentOwnerAddress = nextAddress;
          animalTouched = true;
        }
      }
    }

    if (isOriginalBreeder) {
      if (
        !animal.breederName ||
        (prevName && animal.breederName === prevName)
      ) {
        if (animal.breederName !== farmer.fullName) {
          animal.breederName = farmer.fullName;
          animalTouched = true;
        }
      }
      if (
        !animal.breederAddress ||
        (prevFarmAddress && animal.breederAddress === prevFarmAddress) ||
        fallbackPrevAddresses.has(animal.breederAddress)
      ) {
        if (animal.breederAddress !== nextAddress) {
          animal.breederAddress = nextAddress;
          animalTouched = true;
        }
      }
    }

    if (animalTouched || isCurrentFarm) {
      const updatedCerts = syncActiveCertificatesFromAnimal(
        draft,
        animal,
        actor,
        note || `Auto-synced from updated owner record (${farmer.fullName})`,
        { includeOffspring: false }
      );
      for (const c of updatedCerts) {
        if (!seenCertIds.has(c.id)) {
          seenCertIds.add(c.id);
          synced.push(c);
        }
      }
    }
  }

  return synced;
}

