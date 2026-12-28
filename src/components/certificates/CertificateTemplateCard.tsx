import { QRCodeSVG } from 'qrcode.react';
import type { Certificate } from '../../domain/types';
import {
  getBreedSocietyTheme,
  type BreedSocietyTheme,
} from '../../domain/breedSocieties';

export function SocietyCrest({
  theme,
  size = 76,
  className = '',
}: {
  theme: BreedSocietyTheme;
  size?: number;
  className?: string;
}) {
  if (theme.crestImage) {
    return (
      <div
        className={`shrink-0 overflow-hidden rounded-full bg-white ${className}`}
        style={{
          width: size,
          height: size,
          border: `2px solid ${theme.accent}`,
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <img
          src={theme.crestImage}
          alt={`${theme.societyName} crest emblem`}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  // Bespoke engraved-style SVG heraldic seal for societies without raster crest artwork
  const fontSize = theme.emblemInitials.length > 3 ? 21 : 25;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-label={`${theme.societyName} seal`}
      className={`shrink-0 ${className}`}
    >
      <circle cx="50" cy="50" r="48" fill="#FFFFFF" stroke={theme.primary} strokeWidth="3.5" />
      <circle cx="50" cy="50" r="42" fill="none" stroke={theme.accent} strokeWidth="1.8" strokeDasharray="3 2" />
      <circle cx="50" cy="50" r="36" fill={theme.primary} />
      <circle cx="50" cy="50" r="32" fill="none" stroke={theme.accent} strokeWidth="1.2" />
      {/* Top & bottom heraldic diamonds */}
      <polygon points="50,15 53,19 50,23 47,19" fill={theme.accent} />
      <polygon points="50,77 53,81 50,85 47,81" fill={theme.accent} />
      <text
        x="50"
        y="53"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={fontSize}
        fontWeight="700"
        fontFamily="Georgia, 'Times New Roman', serif"
        letterSpacing="1"
      >
        {theme.emblemInitials}
      </text>
      <text
        x="50"
        y="66"
        textAnchor="middle"
        fill={theme.accent}
        fontSize="8.5"
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
        letterSpacing="2"
      >
        KENYA
      </text>
    </svg>
  );
}

function CornerOrnament({
  theme,
  position,
}: {
  theme: BreedSocietyTheme;
  position: 'tl' | 'tr' | 'bl' | 'br';
}) {
  const rotateMap = { tl: 0, tr: 90, br: 180, bl: 270 };
  const posClass = {
    tl: 'top-[6px] left-[6px]',
    tr: 'top-[6px] right-[6px]',
    bl: 'bottom-[6px] left-[6px]',
    br: 'bottom-[6px] right-[6px]',
  }[position];

  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      className={`pointer-events-none absolute ${posClass}`}
      style={{ transform: `rotate(${rotateMap[position]}deg)` }}
      aria-hidden="true"
    >
      {theme.borderStyle === 'diamond_ranch' ? (
        <>
          <polygon points="10,2 18,10 10,18 2,10" fill={theme.primary} />
          <polygon points="10,6 14,10 10,14 6,10" fill={theme.accent} />
          <line x1="20" y1="6" x2="34" y2="6" stroke={theme.primary} strokeWidth="2" />
          <line x1="6" y1="20" x2="6" y2="34" stroke={theme.primary} strokeWidth="2" />
        </>
      ) : theme.borderStyle === 'wave_dairy' ? (
        <>
          <path d="M 4 30 A 26 26 0 0 1 30 4" fill="none" stroke={theme.secondary} strokeWidth="2.4" />
          <path d="M 4 22 A 18 18 0 0 1 22 4" fill="none" stroke={theme.accent} strokeWidth="1.5" />
          <circle cx="9" cy="9" r="3.5" fill={theme.primary} />
        </>
      ) : theme.borderStyle === 'laurel_gold' ? (
        <>
          <circle cx="12" cy="12" r="9" fill={theme.accent} />
          <circle cx="12" cy="12" r="6.5" fill={theme.primary} />
          <circle cx="12" cy="12" r="2.5" fill="#FFFFFF" />
          <path d="M 22 6 L 34 6 M 6 22 L 6 34" stroke={theme.primary} strokeWidth="1.6" />
        </>
      ) : theme.borderStyle === 'modern_imperial' ? (
        <>
          <rect x="2" y="2" width="18" height="18" fill="none" stroke={theme.primary} strokeWidth="2" />
          <rect x="7" y="7" width="8" height="8" fill={theme.accent} />
        </>
      ) : (
        <>
          <path d="M 2 32 L 2 2 L 32 2" fill="none" stroke={theme.primary} strokeWidth="2.8" />
          <path d="M 7 24 L 7 7 L 24 7" fill="none" stroke={theme.accent} strokeWidth="1.2" />
          <circle cx="12" cy="12" r="4" fill={theme.accent} />
          <circle cx="12" cy="12" r="1.8" fill={theme.primary} />
        </>
      )}
    </svg>
  );
}

export interface CertificateTemplateData {
  certNumber: string;
  version: number;
  status: 'active' | 'superseded' | 'revoked';
  type: 'registration' | 'lactation';
  herdNumber: string;
  kNumber: string;
  animalName: string;
  earTag: string;
  sex: 'female' | 'male';
  breedName: string;
  regNumber: string;
  grade: string;
  birthDate: string;
  issuedAt: string;
  sireName?: string;
  sireKNumber?: string;
  damName?: string;
  damKNumber?: string;
  breederName?: string;
  breederAddress?: string;
  currentOwnerName: string;
  currentOwnerAddress?: string;
  // Lactation-specific
  lactationNumber?: number;
  calvingDate?: string;
  daysInMilk?: number;
  totalYield?: number;
  avgDailyYield?: number;
  avgFatPercent?: number | null;
  avgProteinPercent?: number | null;
  verifiedRecordsCount?: number;
  qrValue?: string;
  isSample?: boolean;
}

export function certificateToTemplateData(cert: Certificate): CertificateTemplateData {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://klba.or.ke';
  return {
    certNumber: cert.certNumber,
    version: cert.version,
    status: cert.status,
    type: cert.type,
    herdNumber: cert.snapshotHerdNumber || '—',
    kNumber: cert.snapshotKNumber || '—',
    animalName: cert.snapshotAnimalName || '—',
    earTag: cert.snapshotEarTag || '—',
    sex: cert.snapshotSex || 'female',
    breedName: cert.snapshotBreedName || '—',
    regNumber: cert.snapshotRegNumber || '—',
    grade: cert.snapshotClass || 'Foundation',
    birthDate: cert.snapshotBirthDate || 'Not recorded',
    issuedAt: cert.issuedAt,
    sireName: cert.snapshotSireName || 'Not recorded',
    sireKNumber: cert.snapshotSireKNumber || '',
    damName: cert.snapshotDamName || 'Not recorded',
    damKNumber: cert.snapshotDamKNumber || '',
    breederName: cert.snapshotBreederName || cert.snapshotOwnerName || '—',
    breederAddress: cert.snapshotBreederAddress || cert.snapshotOwnerAddress || '',
    currentOwnerName: cert.snapshotOwnerName || '—',
    currentOwnerAddress: cert.snapshotOwnerAddress || '',
    lactationNumber: cert.lactationNumber ?? 1,
    calvingDate: cert.calvingDate ?? cert.issuedAt.slice(0, 10),
    daysInMilk: cert.daysInMilk ?? 0,
    totalYield: cert.totalYield ?? 0,
    avgDailyYield: cert.avgDailyYield ?? 0,
    avgFatPercent: cert.avgFatPercent ?? null,
    avgProteinPercent: cert.avgProteinPercent ?? null,
    verifiedRecordsCount: cert.verifiedRecordsCount ?? 0,
    qrValue: `${origin}/#/verify-cert/${encodeURIComponent(cert.certNumber)}?v=${cert.version}`,
  };
}

export function buildSampleTemplateData(theme: BreedSocietyTheme): CertificateTemplateData {
  const isLact = theme.category === 'lactation';
  const nowIso = new Date().toISOString();
  return {
    certNumber: isLact ? 'LAC-2026-00412' : `REG-2026-${theme.breedCode}01`,
    version: 1,
    status: 'active',
    type: isLact ? 'lactation' : 'registration',
    herdNumber: 'HRD-NK-0148',
    kNumber: theme.sampleKNumber,
    animalName: theme.sampleAnimalName,
    earTag: theme.sampleEarTag,
    sex: isLact || theme.category === 'dairy' ? 'female' : 'male',
    breedName: isLact ? 'Friesian' : theme.breedName,
    regNumber: theme.sampleRegNumber,
    grade: 'Pedigree',
    birthDate: '2023-04-12',
    issuedAt: nowIso,
    sireName: isLact ? 'HIGHLAND TITAN 40' : `${theme.breedName.toUpperCase()} SOVEREIGN 09`,
    sireKNumber: 'K-2021-00040',
    damName: isLact ? 'KILIFI QUEEN 18' : `${theme.breedName.toUpperCase()} EMPRESS 22`,
    damKNumber: 'K-2020-00118',
    breederName: 'Kipkoech Heritage Ranch Ltd',
    breederAddress: 'P.O. Box 1245 – 20100, Nakuru County, Kenya',
    currentOwnerName: 'Kipkoech Heritage Ranch Ltd',
    currentOwnerAddress: 'P.O. Box 1245 – 20100, Nakuru County, Kenya',
    lactationNumber: 2,
    calvingDate: '2025-11-18',
    daysInMilk: 305,
    totalYield: 8420.5,
    avgDailyYield: 27.61,
    avgFatPercent: 4.18,
    avgProteinPercent: 3.42,
    verifiedRecordsCount: 11,
    qrValue: `https://klba.or.ke/#/verify-cert/${isLact ? 'LAC-2026-00412' : `REG-2026-${theme.breedCode}01`}?v=1`,
    isSample: true,
  };
}

/**
 * Full-resolution interactive A4-Landscape Certificate Sheet rendered in pure HTML/SVG
 * with dual crests (KLBA + Kenyan Breed Society), unique border geometry, pedigree or
 * DRSK lactation KPI tiles, official seal rosette, scannable QR code, and signature block.
 */
export function CertificateTemplateCard({
  data,
  themeOverride,
  compact = false,
}: {
  data: CertificateTemplateData;
  themeOverride?: BreedSocietyTheme;
  compact?: boolean;
}) {
  const theme = themeOverride ?? getBreedSocietyTheme(data.breedName, data.type);
  const isLactation = data.type === 'lactation';
  const issuedDate = (() => {
    try {
      return new Date(data.issuedAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return data.issuedAt.slice(0, 10);
    }
  })();

  if (compact) {
    // Rich mini preview card for grid listings
    return (
      <div
        className="relative overflow-hidden rounded-lg p-3 transition-transform"
        style={{
          backgroundColor: '#FFFEFA',
          border: `2px solid ${theme.primary}`,
          boxShadow: `inset 0 0 0 2px #FFFFFF, inset 0 0 0 3px ${theme.accent}`,
        }}
      >
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ background: `linear-gradient(90deg, ${theme.primary}, ${theme.accent}, ${theme.secondary})` }}
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/aistudio/image_a2245cda.png"
              alt="KLBA"
              className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5"
              style={{ border: `1px solid ${theme.accent}` }}
            />
            <div className="min-w-0">
              <p
                className="truncate text-[9px] font-bold uppercase tracking-[0.12em]"
                style={{ color: theme.secondary }}
              >
                {isLactation ? 'DRSK · Lactation' : theme.shortName}
              </p>
              <p
                className="truncate text-sm font-bold text-[#141914]"
                style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
              >
                {data.animalName}
              </p>
            </div>
          </div>
          <SocietyCrest theme={theme} size={40} />
        </div>
        <div
          className="mt-2.5 flex items-center justify-between gap-2 rounded px-2 py-1.5 text-[10px]"
          style={{ backgroundColor: theme.tintBg, border: `1px solid ${theme.borderTint}` }}
        >
          <span className="font-mono font-semibold" style={{ color: theme.primary }}>
            {data.kNumber}
          </span>
          <span className="truncate font-medium text-[#4B534A]">{data.regNumber}</span>
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-white"
            style={{ backgroundColor: theme.primary }}
          >
            {data.grade}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="klba-cert-print-sheet klba-cert-landscape-page relative mx-auto w-full max-w-[1040px] overflow-hidden rounded-sm text-[#141414] shadow-xl"
      style={{
        backgroundColor: '#FFFEFA',
        border: `4px solid ${theme.primary}`,
        padding: '8px',
        aspectRatio: '297 / 210',
        minHeight: '560px',
      }}
    >
      {/* Inner double metallic accent border */}
      <div
        className="relative flex h-full flex-col justify-between overflow-hidden"
        style={{
          border: `1.5px solid ${theme.accent}`,
          boxShadow: `inset 0 0 0 4px #FFFFFF, inset 0 0 0 5px ${theme.secondary}`,
        }}
      >
        {/* Top institutional color stripe */}
        <div
          className="h-2.5 w-full shrink-0"
          style={{
            background: `linear-gradient(90deg, ${theme.primary} 0%, ${theme.primary} 72%, ${theme.accent} 72%, ${theme.accent} 86%, ${theme.secondary} 86%)`,
          }}
        />

        {/* Corner heraldic ornaments */}
        <CornerOrnament theme={theme} position="tl" />
        <CornerOrnament theme={theme} position="tr" />
        <CornerOrnament theme={theme} position="bl" />
        <CornerOrnament theme={theme} position="br" />

        {/* Subtle diagonal watermark */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
          aria-hidden="true"
        >
          <span
            className="rotate-[-22deg] whitespace-nowrap text-[64px] font-extrabold uppercase tracking-[0.18em]"
            style={{ color: theme.primary, opacity: 0.04 }}
          >
            {theme.watermarkText}
          </span>
        </div>

        {/* Superseded or Specimen watermark */}
        {data.status === 'superseded' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="rotate-[-24deg] rounded border-4 border-[#7B1113] px-6 py-2 text-5xl font-black uppercase tracking-[0.2em] text-[#7B1113]/25">
              Superseded
            </span>
          </div>
        )}
        {data.isSample && (
          <div className="pointer-events-none absolute top-4 right-14 z-20 rounded px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white opacity-80" style={{ backgroundColor: theme.secondary }}>
            Specimen Preview
          </div>
        )}

        {/* ── HEADER: DUAL CRESTS + KENYAN SOCIETY TITLE ── */}
        <div
          className="relative z-10 flex items-center justify-between gap-4 px-8 py-4 sm:px-10"
          style={{
            backgroundColor: theme.tintBg,
            borderBottom: `2px solid ${theme.primary}`,
            boxShadow: `0 2px 0 0 ${theme.accent}`,
          }}
        >
          {/* Official KLBA Crest (Left) */}
          <div
            className="shrink-0 overflow-hidden rounded-full bg-white p-1"
            style={{
              width: 82,
              height: 82,
              border: `2px solid ${theme.accent}`,
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            }}
          >
            <img
              src="/assets/aistudio/image_a2245cda.png"
              alt="Kenya Livestock Breeders Association logo"
              className="h-full w-full object-contain"
            />
          </div>

          {/* Center Title Hierarchy */}
          <div className="min-w-0 flex-1 text-center">
            <p
              className="text-[10px] font-bold uppercase tracking-[0.16em]"
              style={{ color: theme.secondary }}
            >
              Kenya Livestock Breeders Association &nbsp;•&nbsp; Kenya Stud Book
            </p>
            <h2
              className="mt-1 text-lg font-bold uppercase leading-tight tracking-wide sm:text-2xl"
              style={{ color: theme.primary, fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {theme.societyName}
            </h2>
            <p
              className="mt-0.5 text-xs italic text-[#4A4A4A]"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {theme.tagline}
            </p>
            <div className="mx-auto my-2 flex max-w-md items-center gap-2">
              <div className="h-px flex-1" style={{ backgroundColor: theme.accent }} />
              <div className="h-1.5 w-1.5 rotate-45" style={{ backgroundColor: theme.primary }} />
              <div className="h-px flex-1" style={{ backgroundColor: theme.accent }} />
            </div>
            <h1
              className="text-base font-bold uppercase tracking-[0.14em] sm:text-xl"
              style={{ color: theme.primary, fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {isLactation ? 'Official Lactation Certificate' : 'Certificate of Registration'}
            </h1>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#3B3B3B]">
              Cert No: <span className="font-mono">{data.certNumber}</span> &nbsp;•&nbsp; Version {data.version} &nbsp;•&nbsp;{' '}
              <span style={{ color: data.status === 'active' ? '#265E10' : '#7B1113' }}>
                {data.status}
              </span>
            </p>
          </div>

          {/* Kenyan Breed Society Crest (Right) */}
          <SocietyCrest theme={theme} size={82} />
        </div>

        {/* ── BODY CONTENT ── */}
        <div className="relative z-10 flex flex-1 flex-col justify-between gap-3 px-8 py-4 sm:px-10">
          {/* Hero Animal Identity Strip */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-md px-4 py-2.5"
            style={{
              backgroundColor: theme.tintBg,
              border: `1px solid ${theme.borderTint}`,
              borderLeft: `5px solid ${theme.primary}`,
            }}
          >
            <div className="min-w-0">
              <p
                className="text-[9px] font-bold uppercase tracking-[0.12em]"
                style={{ color: theme.secondary }}
              >
                {isLactation ? 'Recorded Dairy Animal' : 'Registered Animal Name'}
              </p>
              <p
                className="truncate text-xl font-bold leading-tight text-[#141414] sm:text-2xl"
                style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
              >
                {data.animalName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="rounded px-3 py-1.5 text-center text-white"
                style={{ backgroundColor: theme.primary }}
              >
                <p className="text-[8px] font-bold uppercase tracking-widest" style={{ color: '#E9D396' }}>
                  K Number
                </p>
                <p className="font-mono text-xs font-bold">{data.kNumber}</p>
              </div>
              <div
                className="rounded bg-white px-3 py-1.5 text-center"
                style={{ border: `1px solid ${theme.accent}` }}
              >
                <p className="text-[8px] font-bold uppercase tracking-widest text-[#666]">
                  Herd Book No.
                </p>
                <p className="font-mono text-xs font-bold" style={{ color: theme.primary }}>
                  {data.regNumber}
                </p>
              </div>
              <div
                className="rounded bg-white px-3 py-1.5 text-center"
                style={{ border: `1px solid ${theme.accent}` }}
              >
                <p className="text-[8px] font-bold uppercase tracking-widest text-[#666]">
                  Grade
                </p>
                <p className="text-xs font-bold" style={{ color: theme.primary }}>
                  {data.grade}
                </p>
              </div>
            </div>
          </div>

          {isLactation ? (
            <>
              {/* Secondary Identity Row */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                {[
                  ['Owner / Farmer', data.currentOwnerName],
                  ['Herd Number', data.herdNumber],
                  ['Breed & Ear Tag', `${data.breedName} • ${data.earTag}`],
                  ['Date Issued', issuedDate],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="pb-1"
                    style={{ borderBottom: `1px solid ${theme.borderTint}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.1em] text-[#666]">
                      {label}
                    </p>
                    <p className="truncate text-xs font-bold text-[#141414]">{val}</p>
                  </div>
                ))}
              </div>

              {/* DRSK Official Performance Summary Tiles */}
              <div>
                <p
                  className="mb-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: theme.primary }}
                >
                  Certified Lactation Performance Summary
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div
                    className="rounded-md p-2.5 text-white"
                    style={{ backgroundColor: theme.primary }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#B6E6CE]">
                      Total Lactation Yield
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                      {Number(data.totalYield || 0).toLocaleString('en-KE', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}{' '}
                      kg
                    </p>
                    <p className="text-[9px] text-[#DCE9F5]">Cumulative verified milk output</p>
                  </div>
                  <div
                    className="rounded-md bg-white p-2.5"
                    style={{ border: `1px solid ${theme.borderTint}`, borderLeft: `4px solid ${theme.secondary}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider" style={{ color: theme.secondary }}>
                      Average Daily Yield
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#141414]">
                      {Number(data.avgDailyYield || 0).toFixed(2)} kg/day
                    </p>
                    <p className="text-[9px] text-[#666]">Across {data.daysInMilk || 0} days in milk</p>
                  </div>
                  <div
                    className="rounded-md bg-white p-2.5"
                    style={{ border: `1px solid ${theme.borderTint}`, borderLeft: `4px solid ${theme.secondary}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider" style={{ color: theme.secondary }}>
                      Avg Butterfat / Protein
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#141414]">
                      {data.avgFatPercent != null ? `${data.avgFatPercent.toFixed(2)}%` : '—'} /{' '}
                      {data.avgProteinPercent != null ? `${data.avgProteinPercent.toFixed(2)}%` : '—'}
                    </p>
                    <p className="text-[9px] text-[#666]">Laboratory composition averages</p>
                  </div>
                  <div
                    className="rounded-md bg-white p-2.5"
                    style={{ border: `1px solid ${theme.borderTint}`, borderLeft: `4px solid ${theme.accent}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#666]">
                      Lactation Number
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#141414]">
                      Lactation #{data.lactationNumber || 1}
                    </p>
                    <p className="text-[9px] text-[#666]">Official parity cycle</p>
                  </div>
                  <div
                    className="rounded-md bg-white p-2.5"
                    style={{ border: `1px solid ${theme.borderTint}`, borderLeft: `4px solid ${theme.accent}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#666]">
                      Calving Date
                    </p>
                    <p className="mt-0.5 font-mono text-base font-bold text-[#141414]">
                      {data.calvingDate || '—'}
                    </p>
                    <p className="text-[9px] text-[#666]">Start of recorded cycle</p>
                  </div>
                  <div
                    className="rounded-md bg-white p-2.5"
                    style={{ border: `1px solid ${theme.borderTint}`, borderLeft: `4px solid ${theme.accent}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-wider text-[#666]">
                      Days in Milk (DIM)
                    </p>
                    <p className="mt-0.5 font-mono text-base font-bold text-[#141414]">
                      {data.daysInMilk || 0} days
                    </p>
                    <p className="text-[9px] text-[#666]">
                      {data.verifiedRecordsCount || 0} verified DRSK entries
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Registration 4-Column Registry Grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-4">
                {[
                  ['Breed / Species', data.breedName],
                  ['Ear Tag Number', data.earTag],
                  ['Sex', data.sex === 'female' ? 'Female' : 'Male'],
                  ['Date of Birth', data.birthDate || 'Not recorded'],
                  ['Herd Number', data.herdNumber],
                  ['Date Issued', issuedDate],
                  ['Society Code', theme.breedCode],
                  ['Registry Class', data.grade],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="pb-1"
                    style={{ borderBottom: `1px solid ${theme.borderTint}` }}
                  >
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.1em] text-[#666]">
                      {label}
                    </p>
                    <p className="truncate text-xs font-bold text-[#141414]">{val}</p>
                  </div>
                ))}
              </div>

              {/* Pedigree Lineage Cards (Sire & Dam) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { role: 'Sire (Father)', name: data.sireName, kNo: data.sireKNumber },
                  { role: 'Dam (Mother)', name: data.damName, kNo: data.damKNumber },
                ].map((parent) => (
                  <div
                    key={parent.role}
                    className="flex items-center justify-between gap-2 rounded-md bg-white px-3.5 py-2"
                    style={{
                      border: `1px solid ${theme.borderTint}`,
                      borderLeft: `4px solid ${theme.accent}`,
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className="text-[8.5px] font-bold uppercase tracking-[0.12em]"
                        style={{ color: theme.secondary }}
                      >
                        {parent.role}
                      </p>
                      <p
                        className="truncate text-sm font-bold text-[#141414]"
                        style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                      >
                        {parent.name || 'Not recorded'}
                      </p>
                      <p className="text-[9.5px] text-[#666]">
                        {parent.kNo ? 'Registered pedigree parent' : 'Unrecorded / Foundation lineage'}
                      </p>
                    </div>
                    {parent.kNo && (
                      <span
                        className="shrink-0 rounded px-2 py-1 font-mono text-[10px] font-bold"
                        style={{ backgroundColor: theme.tintBg, color: theme.primary }}
                      >
                        {parent.kNo}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Ownership Strip */}
              <div
                className="grid grid-cols-1 gap-3 rounded-md px-4 py-2 sm:grid-cols-2 sm:divide-x"
                style={{
                  backgroundColor: theme.tintBg,
                  border: `1px solid ${theme.borderTint}`,
                }}
              >
                <div className="min-w-0">
                  <p
                    className="text-[8.5px] font-bold uppercase tracking-[0.12em]"
                    style={{ color: theme.primary }}
                  >
                    Breeder / First Registered Owner
                  </p>
                  <p className="truncate text-xs font-bold text-[#141414]">
                    {data.breederName || data.currentOwnerName}
                  </p>
                  <p className="truncate text-[9.5px] text-[#555]">
                    {data.breederAddress || 'Address on file with Kenya Stud Book'}
                  </p>
                </div>
                <div className="min-w-0 sm:pl-4" style={{ borderColor: theme.borderTint }}>
                  <p
                    className="text-[8.5px] font-bold uppercase tracking-[0.12em]"
                    style={{ color: theme.primary }}
                  >
                    Current Registered Owner
                  </p>
                  <p className="truncate text-xs font-bold text-[#141414]">
                    {data.currentOwnerName}
                  </p>
                  <p className="truncate text-[9.5px] text-[#555]">
                    {data.currentOwnerAddress || 'Address on file with Kenya Stud Book'}
                  </p>
                </div>
              </div>
            </>
          )}

          {/* ── CERTIFICATION FOOTER: QR CODE | ROSETTE SEAL | SIGNATURE ── */}
          <div className="flex items-end justify-between gap-4 pt-1">
            <div className="flex items-center gap-2.5">
              <div
                className="shrink-0 rounded bg-white p-1"
                style={{ border: `1px solid ${theme.borderTint}` }}
              >
                <QRCodeSVG
                  value={data.qrValue || `https://klba.or.ke/#/verify-cert/${data.certNumber}`}
                  size={56}
                  level="M"
                />
              </div>
              <div className="max-w-[165px]">
                <p
                  className="text-[8.5px] font-bold uppercase tracking-[0.1em]"
                  style={{ color: theme.primary }}
                >
                  Scan to Verify
                </p>
                <p className="text-[9px] leading-snug text-[#666]">
                  Confirm live registry authenticity and active certificate version via KLBA.
                </p>
              </div>
            </div>

            {/* Official Seal Rosette */}
            <div className="hidden flex-col items-center sm:flex">
              <svg width="72" height="72" viewBox="0 0 80 80" aria-hidden="true">
                <polygon points="30,52 18,78 28,72 34,79 38,54" fill={theme.secondary} />
                <polygon points="50,52 62,78 52,72 46,79 42,54" fill={theme.primary} />
                <circle cx="40" cy="34" r="28" fill={theme.accent} />
                <circle cx="40" cy="34" r="24" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
                <circle cx="40" cy="34" r="21" fill={theme.primary} />
                <circle cx="40" cy="34" r="18" fill="none" stroke={theme.accent} strokeWidth="0.9" />
                <text x="40" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="700" letterSpacing="0.8">
                  OFFICIAL
                </text>
                <text x="40" y="37" textAnchor="middle" fill={theme.accent} fontSize="10" fontWeight="700" fontFamily="Georgia, serif">
                  {isLactation ? 'DRSK' : theme.breedCode}
                </text>
                <text x="40" y="46" textAnchor="middle" fill="#FFFFFF" fontSize="5.5" fontWeight="700" letterSpacing="0.7">
                  VERIFIED
                </text>
              </svg>
            </div>

            {/* Signature Line */}
            <div className="w-[210px] text-center">
              <div className="mb-1 h-7" />
              <div className="border-t pt-1" style={{ borderColor: theme.primary }}>
                <p
                  className="text-xs font-bold"
                  style={{ color: theme.primary, fontFamily: "Georgia, 'Times New Roman', serif" }}
                >
                  {isLactation ? 'Chief Milk Recorder / Editor' : 'Editor & Registrar'}
                </p>
                <p className="text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#555]">
                  {isLactation ? 'DRSK • Kenya Stud Book (KLBA)' : 'Kenya Stud Book • KLBA Nakuru'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom archival strip */}
        <div
          className="relative z-10 px-6 py-1.5 text-center text-[8.5px] text-[#555]"
          style={{ borderTop: `1px solid ${theme.borderTint}`, backgroundColor: '#FAF9F4' }}
        >
          Kenya Livestock Breeders Association &nbsp;•&nbsp; P.O. Box 478 – 20100, Nakuru, Kenya &nbsp;•&nbsp; Tel: +254 768 279 529 &nbsp;•&nbsp; info@klba.or.ke &nbsp;•&nbsp;{' '}
          <span className="font-bold" style={{ color: theme.primary }}>
            {theme.shortName}
          </span>
        </div>
      </div>
    </div>
  );
}
