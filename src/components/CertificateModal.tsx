import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Lock, Printer, ShieldCheck, X } from 'lucide-react';
import type { CertificateWithAccess } from '../lib/api';
import { apiRequest } from '../lib/api';
import { appAssetUrl } from '../lib/assets';
import type { UserRole } from '../domain/types';

interface CertificateModalProps {
  certificate: CertificateWithAccess;
  role: UserRole;
  onClose: () => void;
}

export function CertificateModal({
  certificate,
  role,
  onClose,
}: CertificateModalProps) {
  const isFarmerLocked = role === 'farmer' && !certificate.farmerUnlocked;
  const [publicCheck, setPublicCheck] = useState<string | null>(null);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://klba.or.ke';
  const verifyUrl = `${origin}/#/verify-cert/${encodeURIComponent(certificate.certNumber)}?v=${certificate.version}`;

  useEffect(() => {
    if (!isFarmerLocked) {
      apiRequest(`/api/certificates/${certificate.id}/log`, {
        method: 'POST',
        body: JSON.stringify({ action: 'view' }),
      }).catch(() => undefined);
    }
  }, [certificate.id, isFarmerLocked]);

  const handlePrint = async () => {
    await apiRequest(`/api/certificates/${certificate.id}/log`, {
      method: 'POST',
      body: JSON.stringify({ action: 'print' }),
    }).catch(() => undefined);
    window.print();
  };

  const handleDownload = async () => {
    await apiRequest(`/api/certificates/${certificate.id}/log`, {
      method: 'POST',
      body: JSON.stringify({ action: 'download' }),
    }).catch(() => undefined);
    const content = [
      'KENYA LIVESTOCK BREEDERS ASSOCIATION (KLBA)',
      certificate.type === 'lactation'
        ? 'OFFICIAL LACTATION CERTIFICATE'
        : 'OFFICIAL REGISTRATION CERTIFICATE',
      '--------------------------------------------------',
      `Certificate No: ${certificate.certNumber}`,
      `Version: v${certificate.version} (${certificate.status.toUpperCase()})`,
      `K Number: ${certificate.snapshotKNumber}`,
      `Herd Book No: ${certificate.snapshotRegNumber}`,
      `Animal Name: ${certificate.snapshotAnimalName}`,
      `Ear Tag: ${certificate.snapshotEarTag}`,
      `Breed: ${certificate.snapshotBreedName}`,
      `Class: ${certificate.snapshotClass}`,
      `Sex: ${certificate.snapshotSex}`,
      `Birth Date: ${certificate.snapshotBirthDate}`,
      `Farm: ${certificate.snapshotFarmName}`,
      `Owner: ${certificate.snapshotOwnerName}`,
      `Dam K Number: ${certificate.snapshotDamKNumber || 'Not Supplied'}`,
      `Sire K Number: ${certificate.snapshotSireKNumber || 'Not Supplied'}`,
      certificate.type === 'lactation'
        ? `Avg Daily Yield: ${certificate.avgDailyYield} L (${certificate.verifiedRecordsCount} verified records)`
        : '',
      `Issued: ${new Date(certificate.issuedAt).toLocaleDateString('en-KE')}`,
      `Verify QR: ${verifyUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${certificate.certNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerifyQR = async () => {
    try {
      const data = await apiRequest<{ valid: boolean; status: string; kNumber: string; version: number; latestVersion: number }>(
        `/api/public/verify-cert/${encodeURIComponent(certificate.certNumber)}?v=${encodeURIComponent(String(certificate.version))}`
      );
      setPublicCheck(
        data.valid
          ? `Authentic active certificate verified for ${data.kNumber} (v${data.version}).`
          : `Certificate status: ${data.status} (latest v${data.latestVersion}).`
      );
    } catch (err) {
      setPublicCheck(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Official KLBA Certificate"
    >
      <div className="w-full max-w-3xl rounded-xl bg-white shadow-xl border border-[#E2E5E0] overflow-hidden my-6">
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-[#E2E5E0] bg-[#F6F7F5]">
          <div>
            <h2 className="text-base font-semibold text-[#17211C]">
              {certificate.type === 'lactation'
                ? 'Lactation Certificate'
                : 'Registration Certificate'}
            </h2>
            <p className="text-xs text-[#56635C] font-mono tabular-nums mt-0.5">
              {certificate.certNumber} · Version {certificate.version} · {certificate.status}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isFarmerLocked && (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-1.5 text-xs font-medium text-[#17211C] hover:bg-[#F0F2EF] whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6E4A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#18583B] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate"
              className="rounded-lg p-1.5 text-[#56635C] hover:bg-[#E7EAE5] hover:text-[#17211C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isFarmerLocked ? (
          <div className="p-10 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-[#17211C]">
              Certificate Pending Payment Settlement
            </h3>
            <p className="mt-2 max-w-md mx-auto text-sm text-[#56635C] leading-relaxed">
              Registration for <strong>{certificate.snapshotAnimalName}</strong> ({certificate.snapshotKNumber}) is verified. Farmer viewing and download unlock automatically once the registration invoice is paid in full.
            </p>
            <p className="mt-3 text-xs text-[#56635C]">
              If a payment is reversed, farmer access is withdrawn until settled.
            </p>
          </div>
        ) : (
          <div className="print-sheet p-8 bg-white">
            <div className="border-2 border-[#14231D] p-7">
              <div className="flex items-start justify-between gap-6 border-b border-[#14231D]/20 pb-5">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#1F6E4A] uppercase">
                    Kenya Livestock Breeders Association
                  </p>
                  <h3 className="mt-1 text-2xl font-bold tracking-tight text-[#14231D]">
                    {certificate.type === 'lactation'
                      ? 'Official Lactation Certificate'
                      : 'Certificate of Livestock Registration'}
                  </h3>
                  <p className="mt-1 text-xs text-[#56635C]">
                    National Herd Book Registry · Nairobi, Kenya
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-xs text-[#56635C]">Certificate Serial</p>
                  <p className="font-mono text-sm font-semibold text-[#14231D] tabular-nums">
                    {certificate.certNumber}
                  </p>
                  <p className="mt-1 text-xs text-[#56635C]">
                    Version {certificate.version} · {certificate.status === 'superseded' ? 'Superseded' : 'Active'}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-5 border-b border-[#E2E5E0] pb-6">
                <div>
                  <p className="text-xs text-[#56635C]">K Number</p>
                  <p className="mt-1 font-mono text-base font-semibold text-[#14231D] tabular-nums">
                    {certificate.snapshotKNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Herd Book Number</p>
                  <p className="mt-1 font-mono text-base font-semibold text-[#14231D] tabular-nums">
                    {certificate.snapshotRegNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Registered Class</p>
                  <p className="mt-1 text-base font-semibold text-[#1F6E4A]">
                    {certificate.snapshotClass}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Breed</p>
                  <p className="mt-1 text-base font-semibold text-[#17211C]">
                    {certificate.snapshotBreedName}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
                <div>
                  <p className="text-xs text-[#56635C]">Animal Name</p>
                  <p className="font-medium text-[#17211C]">{certificate.snapshotAnimalName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Ear Tag</p>
                  <p className="font-mono text-[#17211C] tabular-nums">{certificate.snapshotEarTag}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Sex / Birth Date</p>
                  <p className="text-[#17211C] capitalize tabular-nums">
                    {certificate.snapshotSex} · {certificate.snapshotBirthDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Registered Owner</p>
                  <p className="font-medium text-[#17211C]">{certificate.snapshotOwnerName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Farm / Herd</p>
                  <p className="font-medium text-[#17211C]">{certificate.snapshotFarmName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Issue Date</p>
                  <p className="text-[#17211C] tabular-nums">
                    {new Date(certificate.issuedAt).toLocaleDateString('en-KE')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Dam (Mother K No.)</p>
                  <p className="font-mono text-[#17211C] tabular-nums">
                    {certificate.snapshotDamKNumber || 'Not supplied'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Sire (Father K No.)</p>
                  <p className="font-mono text-[#17211C] tabular-nums">
                    {certificate.snapshotSireKNumber || 'Not supplied'}
                  </p>
                </div>
                {certificate.type === 'lactation' && (
                  <div>
                    <p className="text-xs text-[#56635C]">Verified Milk Average</p>
                    <p className="font-mono font-semibold text-[#1F6E4A] tabular-nums">
                      {certificate.avgDailyYield} L/day ({certificate.verifiedRecordsCount} records)
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-[#14231D]/20 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="p-2 border border-[#E2E5E0] bg-white rounded-md shrink-0">
                    <QRCodeSVG value={verifyUrl} size={76} level="M" />
                  </div>
                  <div className="text-xs text-[#56635C]">
                    <p className="font-semibold text-[#17211C]">Scan to Verify Authenticity</p>
                    <p className="mt-0.5 font-mono text-[11px] break-all">{verifyUrl}</p>
                    <button
                      type="button"
                      onClick={handleVerifyQR}
                      className="no-print mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1F6E4A] hover:underline"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Check QR Registry Record
                    </button>
                    {publicCheck && (
                      <p className="mt-1 text-xs font-medium text-[#1F6E4A]">{publicCheck}</p>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <img
                    src={appAssetUrl('/assets/klba-editor-signature.png')}
                    alt="Official KLBA Signature"
                    className="h-14 w-auto max-w-[190px] ml-auto object-contain object-right -mb-1 select-none pointer-events-none"
                  />
                  <div className="w-48 ml-auto border-b border-[#14231D]/40 mb-1" />
                  <p className="text-xs font-medium text-[#17211C]">Registrar, KLBA</p>
                  <p className="text-[11px] text-[#56635C] whitespace-nowrap">Kenya Livestock Breeders Association</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
