import crypto from 'node:crypto';
import type { KlbaDatabase } from './seed';
import { appendAudit } from './store';
import { resolveActiveFee, addDaysIso } from './accounts';
import {
  formatCertificateNumber,
  formatInvoiceNumber,
  formatTransferLetterNumber,
} from '../src/domain/classRules';
import { validateLactationCertEligibility } from '../src/domain/validation';
import type {
  Animal,
  Certificate,
  CertificateLogEntry,
  Farm,
  Farmer,
  Invoice,
  OwnershipTransfer,
  OwnershipTransferAnimalSnapshot,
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

  const verifiedEntries = draft.milkEntries.filter(
    (m) => m.animalId === animal.id && m.lactationId === lactation.id && m.verified
  );
  const totalYield = verifiedEntries.reduce((sum, m) => sum + m.totalYield, 0);
  const avgDailyYield =
    verifiedEntries.length > 0 ? totalYield / verifiedEntries.length : check.avgDailyYield;
  const labEntries = verifiedEntries.filter((m) => m.labResult);
  const avgFatPercent =
    labEntries.length > 0
      ? labEntries.reduce((s, m) => s + (m.labResult?.fatPercent ?? 0), 0) / labEntries.length
      : null;
  const avgProteinPercent =
    labEntries.length > 0
      ? labEntries.reduce((s, m) => s + (m.labResult?.proteinPercent ?? 0), 0) / labEntries.length
      : null;

  const calvingMs = new Date(lactation.calvingDate).getTime();
  const daysInMilk = Math.max(1, Math.floor((Date.now() - calvingMs) / 86_400_000));

  const farm = draft.farms.find((f) => f.id === animal.farmId)!;
  const farmer = draft.farmers.find((fm) => fm.id === farm.farmerId)!;
  const dam = animal.damId ? draft.animals.find((a) => a.id === animal.damId) : null;
  const sire = animal.sireId ? draft.animals.find((a) => a.id === animal.sireId) : null;
  const nowIso = new Date().toISOString();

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
    daysInMilk,
    avgDailyYield: newCert.avgDailyYield,
    verifiedRecords: verifiedEntries.length,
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
    previousOwnerName: prevOwnerName,
    previousOwnerAddress: prevOwnerAddress,
    newOwnerFarmerId: destFarmer?.id,
    newOwnerFarmId: destFarm?.id,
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
