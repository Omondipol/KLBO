import { QRCodeSVG } from 'qrcode.react';
import { appAssetUrl } from '../../lib/assets';
import type { Certificate } from '../../domain/types';
import {
  getBreedEmblemMeta,
  getBreedSocietyTheme,
  getHerdBookSectionCode,
  type BreedSocietyTheme,
  type CertLactationDetails,
  type CertPedigreeTree,
  type PedigreeNodeRef,
} from '../../domain/breedSocieties';

function BreedSocietySeal({
  theme,
  isLactation,
  sectionCode,
  size,
}: {
  theme: BreedSocietyTheme;
  isLactation: boolean;
  sectionCode: string;
  size: 'compact' | 'full';
}) {
  const emblem = getBreedEmblemMeta(theme);
  const isCompact = size === 'compact';
  const boxW = isCompact
    ? 38
    : emblem.shape === 'oval'
      ? 78
      : emblem.shape === 'stamp'
        ? 72
        : 68;
  const boxH = isCompact ? 38 : emblem.shape === 'shield' ? 72 : 68;
  const borderRadius =
    emblem.shape === 'oval'
      ? '48% / 50%'
      : emblem.shape === 'shield'
        ? '10px 10px 34px 34px'
        : emblem.shape === 'stamp'
          ? '10px'
          : '9999px';
  const ribbonText = isLactation ? 'DRSK' : emblem.initials;

  return (
    <div
      className="relative flex shrink-0 flex-col items-center justify-center select-none"
      style={{ width: `${boxW}px`, height: `${boxH + (isCompact ? 4 : 6)}px` }}
      aria-label={`${theme.shortName} society emblem`}
    >
      {/* Outer engraved society medallion */}
      <div
        className="relative flex items-center justify-center overflow-hidden bg-white"
        style={{
          width: `${boxW}px`,
          height: `${boxH}px`,
          borderRadius,
          border: `${isCompact ? '1.25px' : '1.75px'} solid ${theme.primary}`,
          boxShadow: isCompact ? 'none' : '0 1px 2px rgba(0,0,0,0.06)',
        }}
      >
        {emblem.crestKind === 'engraving' && emblem.artUrl ? (
          <img
            src={appAssetUrl(emblem.artUrl)}
            alt={`${theme.breedName} engraved society emblem`}
            referrerPolicy="no-referrer"
            className={
              isCompact
                ? 'h-[82%] w-[82%] object-contain mix-blend-multiply contrast-[1.08]'
                : 'h-[86%] w-[86%] -translate-y-[3px] object-contain mix-blend-multiply contrast-[1.08]'
            }
          />
        ) : (
          <div className="flex flex-col items-center justify-center pb-1 text-center">
            <svg
              viewBox="0 0 40 12"
              className={isCompact ? 'mb-0.5 h-1.5 w-6' : 'mb-1 h-2.5 w-10'}
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2 9 C8 2, 14 2, 20 7 C26 2, 32 2, 38 9"
                stroke={theme.primary}
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <circle cx="20" cy="3.5" r="1.4" fill={theme.accent} />
            </svg>
            <span
              className={
                isCompact
                  ? 'font-serif text-[8px] font-bold leading-none tracking-[0.06em]'
                  : 'font-serif text-[14px] font-bold leading-none tracking-[0.08em]'
              }
              style={{ color: theme.primary }}
            >
              {emblem.initials}
            </span>
            {!isCompact && (
              <span
                className="mt-1 text-[5.5px] font-bold uppercase tracking-[0.14em]"
                style={{ color: theme.accent }}
              >
                {emblem.motifLabel}
              </span>
            )}
          </div>
        )}

        {/* Inner fine hairline ring (classic Stud Book bank-note double border) */}
        <div
          className="pointer-events-none absolute inset-[2px]"
          style={{
            borderRadius,
            border: `${isCompact ? '0.5px' : '0.75px'} solid ${theme.accent}`,
            opacity: 0.72,
          }}
        />
      </div>

      {/* Heritage Society Initials Ribbon along bottom arc */}
      <div
        className="relative z-10 -mt-[10px] flex items-center justify-center px-1.5 text-center text-white"
        style={{
          backgroundColor: theme.primary,
          minWidth: isCompact ? '30px' : '48px',
          height: isCompact ? '10px' : '13px',
          border: '0.75px solid #FEFDFA',
          boxShadow: isCompact ? 'none' : '0 1px 1px rgba(0,0,0,0.12)',
        }}
      >
        <span
          className={
            isCompact
              ? 'whitespace-nowrap font-serif text-[5.5px] font-bold uppercase leading-none tracking-[0.1em]'
              : 'whitespace-nowrap font-serif text-[7.5px] font-bold uppercase leading-none tracking-[0.12em]'
          }
        >
          {ribbonText}
        </span>
      </div>

      {/* Screen-reader / tooltip clarity for section code */}
      <span className="sr-only">
        {isLactation ? 'Official Milk Recording' : `Section ${sectionCode}`}
      </span>
    </div>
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
  birthWeightKg?: number | null;
  colourMarkings?: string;
  issuedAt: string;
  sireName?: string;
  sireKNumber?: string;
  damName?: string;
  damKNumber?: string;
  pedigree?: CertPedigreeTree;
  breederName?: string;
  breederAddress?: string;
  currentOwnerName: string;
  currentOwnerAddress?: string;
  lactationNumber?: number;
  calvingDate?: string;
  daysInMilk?: number;
  totalYield?: number;
  avgDailyYield?: number;
  avgFatPercent?: number | null;
  avgProteinPercent?: number | null;
  verifiedRecordsCount?: number;
  lactationDetails?: CertLactationDetails;
  qrValue?: string;
  isSample?: boolean;
}

export function certificateToTemplateData(
  cert: Certificate & {
    birthWeightKg?: number | null;
    colourMarkings?: string;
    pedigree?: CertPedigreeTree;
    lactationDetails?: CertLactationDetails;
  }
): CertificateTemplateData {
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
    birthDate: cert.snapshotBirthDate || '',
    birthWeightKg: cert.birthWeightKg ?? null,
    colourMarkings: cert.colourMarkings || '',
    issuedAt: cert.issuedAt,
    sireName: cert.snapshotSireName || 'Not recorded',
    sireKNumber: cert.snapshotSireKNumber || '',
    damName: cert.snapshotDamName || 'Not recorded',
    damKNumber: cert.snapshotDamKNumber || '',
    pedigree: cert.pedigree,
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
    lactationDetails: cert.lactationDetails,
    qrValue: `${origin}/#/verify-cert/${encodeURIComponent(cert.certNumber)}?v=${cert.version}`,
  };
}

export function buildSampleTemplateData(theme: BreedSocietyTheme): CertificateTemplateData {
  const isLact = theme.category === 'lactation';
  const nowIso = new Date().toISOString();
  const c = theme.breedCode;
  return {
    certNumber: isLact ? 'LAC-2026-00412' : `REG-2026-${c}01`,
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
    birthWeightKg: isLact ? 36 : 34,
    colourMarkings: theme.breedCode === 'BN' ? 'White / Red points' : 'Typical breed markings',
    issuedAt: nowIso,
    sireName: isLact ? 'HIGHLAND TITAN 40' : `${theme.breedName.toUpperCase()} SOVEREIGN 09`,
    sireKNumber: 'K-2021-00040',
    damName: isLact ? 'KILIFI QUEEN 18' : `${theme.breedName.toUpperCase()} EMPRESS 22`,
    damKNumber: 'K-2020-00118',
    pedigree: {
      sire: {
        name: `${theme.breedName.toUpperCase()} SOVEREIGN 09`,
        kNumber: 'K-2021-00040',
        regNumber: `${c}/PED/2021/0040`,
        grade: 'Pedigree',
      },
      dam: {
        name: `${theme.breedName.toUpperCase()} EMPRESS 22`,
        kNumber: 'K-2020-00118',
        regNumber: `${c}/PED/2020/0118`,
        grade: 'Pedigree',
      },
      ss: { name: 'RIFT VALLEY COMMANDER 12', kNumber: 'K-2018-00012' },
      sd: { name: 'HIGHLAND GRACE 07', kNumber: 'K-2018-00107' },
      ds: { name: 'NAIVASHA MONARCH 03', kNumber: 'K-2017-00003' },
      dd: { name: 'KILIFI DUCHESS 91', kNumber: 'K-2017-00091' },
      sss: { name: 'ELDORET CHIEF 01', kNumber: 'K-2015-00001' },
      ssd: { name: 'MOLO BEAUTY 14', kNumber: 'K-2015-00014' },
      sds: { name: 'KITALE ROYAL 08', kNumber: 'K-2015-00008' },
      sdd: { name: 'NYERI STAR 29', kNumber: 'K-2014-00029' },
      dss: { name: 'TIMAU BARON 05', kNumber: 'K-2014-00005' },
      dsd: { name: 'KERICHO QUEEN 11', kNumber: 'K-2014-00011' },
      dds: { name: 'RUMURUTI DUKE 02', kNumber: 'K-2013-00002' },
      ddd: { name: 'LAIKIPIA PEARL 19', kNumber: 'K-2013-00019' },
    },
    breederName: 'Kipkoech Heritage Ranch Ltd',
    breederAddress: 'P.O. Box 1245 - 20100, Nakuru County, Kenya',
    currentOwnerName: 'Kipkoech Heritage Ranch Ltd',
    currentOwnerAddress: 'P.O. Box 1245 - 20100, Nakuru County, Kenya',
    lactationNumber: 2,
    calvingDate: '2025-11-18',
    daysInMilk: 305,
    totalYield: 8420.5,
    avgDailyYield: 27.61,
    avgFatPercent: 4.18,
    avgProteinPercent: 3.42,
    verifiedRecordsCount: 10,
    lactationDetails: isLact
      ? {
          endDate: '2026-09-19',
          startCode: 'Normal Calving',
          terminationCode: 'Dry Off (305d)',
          ageAtCalvingMonths: 31.2,
          calvingIntervalDays: 392,
          peakDailyYield: 35.4,
          totalFatKg: 352.0,
          totalProteinKg: 288.0,
          avgLactosePercent: 4.78,
          avgCellCountK: 142,
          recordingScheme: 'A4',
          recordingSchemeLabel: 'Official Supervised (A4)',
          calculationMethod: 'ICAR TIM',
          std305YieldKg: 8420.5,
          isStandard305Complete: true,
          colostrumExcludedCount: 0,
          labSamplesCount: 10,
          irregularIntervalsCount: 0,
          complianceNote:
            'Calculated via ICAR Test Interval Method (TIM) · days 1–3 colostrum excluded · standardized to 305 DIM · 10/10 lab component sample(s).',
          totalVerifiedRecords: 10,
          testRowsTruncated: false,
          testRows: [
            { date: '2025-12-08', dim: 20, intervalDays: 17, typeLabel: 'Official', amKg: 17.8, pmKg: 16.4, totalKg: 34.2, fatPct: 4.02, proteinPct: 3.24, lactosePct: 4.82, cellCountK: 118, sampleRef: 'DRSK-251208' },
            { date: '2026-01-07', dim: 50, intervalDays: 30, typeLabel: 'Official', amKg: 18.4, pmKg: 17.0, totalKg: 35.4, fatPct: 3.96, proteinPct: 3.19, lactosePct: 4.85, cellCountK: 105, sampleRef: 'DRSK-260107' },
            { date: '2026-02-06', dim: 80, intervalDays: 30, typeLabel: 'Official', amKg: 17.6, pmKg: 16.1, totalKg: 33.7, fatPct: 4.08, proteinPct: 3.28, lactosePct: 4.81, cellCountK: 124, sampleRef: 'DRSK-260206' },
            { date: '2026-03-08', dim: 110, intervalDays: 30, typeLabel: 'Official', amKg: 16.5, pmKg: 15.2, totalKg: 31.7, fatPct: 4.14, proteinPct: 3.35, lactosePct: 4.79, cellCountK: 132, sampleRef: 'DRSK-260308' },
            { date: '2026-04-07', dim: 140, intervalDays: 30, typeLabel: 'Official', amKg: 15.4, pmKg: 14.3, totalKg: 29.7, fatPct: 4.18, proteinPct: 3.41, lactosePct: 4.78, cellCountK: 140, sampleRef: 'DRSK-260407' },
            { date: '2026-05-07', dim: 170, intervalDays: 30, typeLabel: 'Official', amKg: 14.5, pmKg: 13.4, totalKg: 27.9, fatPct: 4.21, proteinPct: 3.46, lactosePct: 4.77, cellCountK: 148, sampleRef: 'DRSK-260507' },
            { date: '2026-06-06', dim: 200, intervalDays: 30, typeLabel: 'Official', amKg: 13.2, pmKg: 12.1, totalKg: 25.3, fatPct: 4.26, proteinPct: 3.51, lactosePct: 4.75, cellCountK: 156, sampleRef: 'DRSK-260606' },
            { date: '2026-07-06', dim: 230, intervalDays: 30, typeLabel: 'Official', amKg: 11.9, pmKg: 11.0, totalKg: 22.9, fatPct: 4.30, proteinPct: 3.55, lactosePct: 4.74, cellCountK: 162, sampleRef: 'DRSK-260706' },
            { date: '2026-08-05', dim: 260, intervalDays: 30, typeLabel: 'Official', amKg: 10.2, pmKg: 9.4, totalKg: 19.6, fatPct: 4.32, proteinPct: 3.59, lactosePct: 4.73, cellCountK: 165, sampleRef: 'DRSK-260805' },
            { date: '2026-09-04', dim: 290, intervalDays: 30, typeLabel: 'Official', amKg: 8.2, pmKg: 7.5, totalKg: 15.7, fatPct: 4.35, proteinPct: 3.63, lactosePct: 4.71, cellCountK: 170, sampleRef: 'DRSK-260904' },
          ],
          historyRows: [
            { lactationNumber: 2, calvingDate: '2025-11-18', endDate: '2026-09-19', status: 'ended', dim: 305, totalYieldKg: 8420.5, avgDailyKg: 27.61, avgFatPct: 4.18, avgProteinPct: 3.42, verifiedCount: 10, isCurrent: true },
            { lactationNumber: 1, calvingDate: '2024-10-22', endDate: '2025-08-18', status: 'ended', dim: 300, totalYieldKg: 7180.0, avgDailyKg: 23.93, avgFatPct: 4.09, avgProteinPct: 3.34, verifiedCount: 10, isCurrent: false },
          ],
        }
      : undefined,
    qrValue: `https://klba.or.ke/#/verify-cert/${isLact ? 'LAC-2026-00412' : `REG-2026-${c}01`}?v=1`,
    isSample: true,
  };
}

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Sharp SVG orthogonal bracket stem (`──┐`, `──┤`, `──┘`) matching the PDF Logix pedigree tree,
 * aligned mathematically to the exact center of both child cards.
 */
function PedigreeBracket({
  height,
  topPct = 25,
  botPct = 75,
}: {
  height: number;
  topPct?: number;
  botPct?: number;
}) {
  const midPct = (topPct + botPct) / 2;
  return (
    <svg
      width="18"
      height={height}
      viewBox="0 0 18 100"
      preserveAspectRatio="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        d={`M0 ${midPct} H9 M9 ${topPct} V${botPct} M9 ${topPct} H18 M9 ${botPct} H18`}
        fill="none"
        stroke="#626A72"
        strokeWidth="1.15"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Gen3Leaf({
  tag,
  node,
  mono,
}: {
  tag: string;
  node?: PedigreeNodeRef | null;
  mono: string;
}) {
  const has = Boolean(node?.name);
  return (
    <div
      className="flex h-[26px] items-center gap-1.5 border px-1.5"
      style={{
        borderColor: has ? '#3E4348' : '#C2C7CC',
        backgroundColor: has ? '#FFFFFF' : '#F8F9FA',
      }}
    >
      <span
        className="w-[22px] shrink-0 text-[7.5px] font-bold text-[#525860]"
        style={{ fontFamily: mono }}
      >
        {tag}
      </span>
      {has && node ? (
        <div className="min-w-0 leading-[1.1]">
          <p className="truncate text-[8.8px] font-bold text-[#141414]">{node.name}</p>
          <p className="truncate text-[7.2px] text-[#4A5056]" style={{ fontFamily: mono }}>
            {node.kNumber || node.regNumber || '—'}
          </p>
        </div>
      ) : (
        <span className="text-[8.5px] text-[#7A828A]">—</span>
      )}
    </div>
  );
}

function Gen2Card({
  tag,
  label,
  node,
  primary,
  mono,
}: {
  tag: string;
  label: string;
  node?: PedigreeNodeRef | null;
  primary: string;
  mono: string;
}) {
  const has = Boolean(node?.name);
  return (
    <div
      className="relative flex h-[50px] flex-col justify-center overflow-hidden border pl-2.5 pr-1.5"
      style={{
        borderColor: has ? '#333333' : '#B8BEC4',
        backgroundColor: has ? '#FFFFFF' : '#F8F9FA',
      }}
    >
      <span
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ backgroundColor: has ? primary : '#CBD0D6' }}
      />
      <p className="truncate text-[7px] font-bold uppercase text-[#525860]">
        {tag} • {label}
      </p>
      {has && node ? (
        <>
          <p className="truncate text-[10.5px] font-bold leading-tight text-[#111111]">
            {node.name}
          </p>
          <p className="truncate text-[7.8px] text-[#454B52]" style={{ fontFamily: mono }}>
            {[node.kNumber, node.regNumber].filter(Boolean).join(' | ') || '—'}
          </p>
        </>
      ) : (
        <p className="text-[9.5px] text-[#7A828A]">—</p>
      )}
    </div>
  );
}

function Gen1Card({
  role,
  node,
  primary,
  mono,
}: {
  role: string;
  node?: PedigreeNodeRef | null;
  primary: string;
  mono: string;
}) {
  const has = Boolean(node?.name);
  return (
    <div
      className="relative flex h-[88px] flex-col justify-center overflow-hidden border pl-3 pr-2"
      style={{
        borderColor: has ? '#262626' : '#B8BEC4',
        backgroundColor: has ? '#FFFFFF' : '#F8F9FA',
      }}
    >
      <span
        className="absolute inset-y-0 left-0 w-[4px]"
        style={{ backgroundColor: has ? primary : '#C2C7CC' }}
      />
      <p className="text-[8px] font-bold uppercase tracking-[0.06em]" style={{ color: primary }}>
        {role}
      </p>
      {has && node ? (
        <>
          <p className="mt-0.5 truncate text-[13px] font-bold leading-tight text-[#111111]">
            {node.name}
          </p>
          <p className="mt-1 truncate text-[8.8px] font-bold text-[#353A40]" style={{ fontFamily: mono }}>
            {node.kNumber ? `K No.: ${node.kNumber}` : 'K No.: —'}
          </p>
          <p className="truncate text-[8px] text-[#4F555B]">
            {[
              node.regNumber ? `HB: ${node.regNumber}` : null,
              node.grade ? `Class: ${node.grade}` : null,
            ]
              .filter(Boolean)
              .join(' • ') || 'Recorded parent'}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[10px] text-[#6E757C]">Not recorded</p>
      )}
    </div>
  );
}

/**
 * SA Stud Book / Logix-inspired A4 Landscape Kenya Stud Book Certificate Sheet.
 * Mirrors server/certificatesPdf.ts 1:1 with vertical left identity spine,
 * SP/PUR/FND/APP section code tile, dominant Subject Identity Bar,
 * orthogonal 3-generation pedigree tree, and DRSK Logix Milk KPI layout.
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
  const section = getHerdBookSectionCode(data.grade);
  const issuedShort = formatDateShort(data.issuedAt);
  const formRef = isLactation ? 'DRSK/LAC-01' : `KSB/REG/${theme.breedCode}`;
  const sans = "Arial, Helvetica, 'Liberation Sans', sans-serif";
  const mono = "'Courier New', Courier, ui-monospace, monospace";
  const ped = data.pedigree || {};

  const sireNode: PedigreeNodeRef | null =
    ped.sire ??
    (data.sireName && data.sireName !== 'Not recorded'
      ? { name: data.sireName, kNumber: data.sireKNumber }
      : null);
  const damNode: PedigreeNodeRef | null =
    ped.dam ??
    (data.damName && data.damName !== 'Not recorded'
      ? { name: data.damName, kNumber: data.damKNumber }
      : null);

  if (compact) {
    return (
      <div
        className="flex overflow-hidden border border-[#2A2D30] bg-[#FEFDFA] text-[#111111] transition-all duration-150 hover:border-[#111111] hover:shadow-sm"
        style={{ fontFamily: sans }}
      >
        {/* Mini SA Stud Book spine */}
        <div
          className="flex w-[10px] shrink-0 items-center justify-center"
          style={{ backgroundColor: theme.primary }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#D2D6DB] pb-2">
            <div className="flex min-w-0 items-center gap-2">
              <img
                src={appAssetUrl('/assets/aistudio/image_a2245cda.png')}
                alt="KLBA"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="truncate text-[9px] font-bold uppercase text-[#4A5056]">
                  {formRef} • {isLactation ? 'DRSK' : section.code}
                </p>
                <p className="truncate text-[13px] font-bold leading-tight text-[#111111]">
                  {data.animalName}
                </p>
              </div>
            </div>
            {theme.officialLogoUrl ? (
              <img
                src={appAssetUrl(theme.officialLogoUrl)}
                alt={theme.shortName}
                referrerPolicy="no-referrer"
                className="h-7 w-auto max-w-[78px] shrink-0 object-contain"
              />
            ) : (
              <BreedSocietySeal
                theme={theme}
                isLactation={isLactation}
                sectionCode={section.code}
                size="compact"
              />
            )}
          </div>

          <div className="mt-2 grid grid-cols-3 border-t border-l border-[#C2C7CC] text-[9.5px]">
            <div className="min-w-0 border-r border-b border-[#C2C7CC] bg-white px-1.5 py-1">
              <p className="text-[7.5px] font-bold uppercase text-[#525860]">K No.</p>
              <p className="truncate font-bold" style={{ fontFamily: mono }}>
                {data.kNumber}
              </p>
            </div>
            <div className="min-w-0 border-r border-b border-[#C2C7CC] bg-white px-1.5 py-1">
              <p className="text-[7.5px] font-bold uppercase text-[#525860]">Herd Book</p>
              <p className="truncate" style={{ fontFamily: mono }}>
                {data.regNumber}
              </p>
            </div>
            <div className="min-w-0 border-r border-b border-[#C2C7CC] bg-white px-1.5 py-1">
              <p className="text-[7.5px] font-bold uppercase text-[#525860]">Section</p>
              <p className="truncate font-bold" style={{ color: theme.primary }}>
                {isLactation ? 'Milk' : `${section.code} · ${data.grade}`}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const parentageLabel =
    sireNode && damNode
      ? 'Sire & Dam Recorded'
      : sireNode
        ? 'Sire Only'
        : damNode
          ? 'Dam Only'
          : 'Foundation Entry';

  const statusText = data.status.charAt(0).toUpperCase() + data.status.slice(1);

  return (
    <div
      role="document"
      aria-label={`${isLactation ? 'DRSK Official Lactation Certificate' : 'Kenya Stud Book Registration Certificate'} for ${data.animalName}`}
      className="klba-cert-print-sheet klba-cert-landscape-page relative mx-auto w-full max-w-[1080px] bg-[#FEFDFA] p-4 text-[#111111] shadow-[0_24px_60px_rgba(0,0,0,0.42),0_2px_8px_rgba(0,0,0,0.18)] print:bg-white print:shadow-none sm:p-5"
      style={{
        aspectRatio: '297 / 210',
        minHeight: '615px',
        fontFamily: sans,
      }}
    >
      <div className="relative flex h-full overflow-hidden border border-[#1E1E1E]">
        {/* SIGNATURE SA STUD BOOK LEFT VERTICAL SPINE */}
        <div
          className="relative flex w-[22px] shrink-0 items-center justify-center overflow-hidden"
          style={{ backgroundColor: theme.primary }}
          aria-hidden="true"
        >
          <span
            className="whitespace-nowrap text-[8px] font-bold uppercase tracking-[0.18em] text-white"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            {isLactation
              ? 'DRSK • OFFICIAL MILK RECORDING • KENYA STUD BOOK (KLBA)'
              : `KENYA STUD BOOK • ${theme.breedCode} • ${section.code} (${data.grade.toUpperCase()})`}
          </span>
        </div>

        {/* MAIN CONTENT SHEET */}
        <div className="relative flex min-w-0 flex-1 flex-col justify-between px-5 py-3.5 sm:px-6">
          {data.status === 'superseded' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <span className="rotate-[-18deg] border-2 border-[#7B1113] px-5 py-1 text-5xl font-bold uppercase text-[#7B1113]/20">
                Superseded
              </span>
            </div>
          )}

          {/* ── 1. HEADER BAND ── */}
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <img
                  src={appAssetUrl('/assets/aistudio/image_a2245cda.png')}
                  alt="Kenya Livestock Breeders Association"
                  className="h-[68px] w-[68px] shrink-0 object-contain"
                />
                <div className="min-w-0 leading-tight">
                  <p className="text-[13px] font-bold uppercase text-[#111111]">
                    Kenya Livestock Breeders Association
                  </p>
                  <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.04em] text-[#333333]">
                    {isLactation
                      ? 'Kenya Stud Book • Milk Recording Division'
                      : 'Kenya Stud Book • National Livestock Registry'}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-bold" style={{ color: theme.primary }}>
                    {theme.societyName}
                  </p>
                  <p className="mt-1 text-[8.5px] text-[#4A4A4A]">
                    Showground Road, P.O. Box 478 - 20100, Nakuru, Kenya | Tel: +254 768 279 529 / 051 2216996
                  </p>
                  <p className="text-[8.5px] text-[#4A4A4A]">
                    Email: {theme.contactEmail}
                    {theme.website ? ` | www.${theme.website}` : ''}
                  </p>
                </div>
              </div>

              {/* Right zone: Official BCBS logo OR SA Stud Book Section Code Tile + Metadata Stack */}
              {theme.officialLogoUrl ? (
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <img
                    src={appAssetUrl(theme.officialLogoUrl)}
                    alt={`${theme.societyName} official logo`}
                    className="h-[38px] w-auto max-w-[130px] object-contain"
                  />
                  <table className="w-[210px] border-collapse text-[8.5px]">
                    <tbody>
                      <tr>
                        <td className="w-[62px] border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Cert. No.
                        </td>
                        <td className="border border-[#3A3A3A] px-1.5 py-0.5 font-bold" style={{ fontFamily: mono }}>
                          {data.certNumber}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Issued
                        </td>
                        <td className="border border-[#3A3A3A] px-1.5 py-0.5" style={{ fontFamily: mono }}>
                          {issuedShort} · v{data.version}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-2.5">
                  <BreedSocietySeal
                    theme={theme}
                    isLactation={isLactation}
                    sectionCode={section.code}
                    size="full"
                  />
                  <table className="w-[168px] border-collapse text-[8px]">
                    <tbody>
                      <tr>
                        <td className="w-[50px] border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Form
                        </td>
                        <td className="border border-[#3A3A3A] px-1.5 py-0.5 font-bold" style={{ fontFamily: mono }}>
                          {formRef}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Cert. No.
                        </td>
                        <td className="border border-[#3A3A3A] px-1.5 py-0.5 font-bold" style={{ fontFamily: mono }}>
                          {data.certNumber}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Section
                        </td>
                        <td
                          className="border border-[#3A3A3A] px-1.5 py-0.5 font-bold"
                          style={{ color: theme.primary, fontFamily: mono }}
                        >
                          {isLactation ? 'DRSK · MILK' : `${section.code} · ${data.grade}`}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-[#3A3A3A] bg-[#F1F2F4] px-1.5 py-0.5 font-bold uppercase text-[#333]">
                          Issued
                        </td>
                        <td className="border border-[#3A3A3A] px-1.5 py-0.5" style={{ fontFamily: mono }}>
                          {issuedShort} · v{data.version}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-2 h-[2px] w-full bg-[#111111]" />
            <div className="mt-[2px] h-[1px] w-full" style={{ backgroundColor: theme.primary }} />
          </div>

          {/* ── 2. SUBJECT IDENTITY BAR (registration only; lactation combines Cow + 2-gen Pedigree) ── */}
          {!isLactation && (
            <div className="mt-2 grid grid-cols-12 border border-[#2A2A2A] bg-[#F4F5F7]">
              <div className="col-span-4 px-2.5 py-1.5">
                <p className="text-[7px] font-bold uppercase tracking-[0.06em]" style={{ color: theme.primary }}>
                  Certificate of Registration • Animal Name
                  {data.isSample ? ' (Specimen)' : ''}
                </p>
                <p className="truncate text-[16px] font-bold leading-tight text-[#111111]">
                  {data.animalName}
                </p>
              </div>
              <div className="col-span-2 border-l border-[#C2C7CC] px-2 py-1.5">
                <p className="text-[7px] font-bold uppercase text-[#4F555B]">K Number</p>
                <p className="mt-0.5 truncate text-[10px] font-bold text-[#111111]" style={{ fontFamily: mono }}>
                  {data.kNumber}
                </p>
              </div>
              <div className="col-span-2 border-l border-[#C2C7CC] px-2 py-1.5">
                <p className="text-[7px] font-bold uppercase text-[#4F555B]">Herd Book No.</p>
                <p className="mt-0.5 truncate text-[9.5px] font-bold text-[#111111]" style={{ fontFamily: mono }}>
                  {data.regNumber}
                </p>
              </div>
              <div className="col-span-2 border-l border-[#C2C7CC] px-2 py-1.5">
                <p className="text-[7px] font-bold uppercase text-[#4F555B]">Ear Tag / ID</p>
                <p className="mt-0.5 truncate text-[9.5px] font-bold text-[#111111]" style={{ fontFamily: mono }}>
                  {data.earTag}
                </p>
              </div>
              <div className="col-span-2 flex border-l border-[#C2C7CC]">
                <div className="w-[34px] shrink-0 border-r border-[#C2C7CC] px-1.5 py-1.5 text-center">
                  <p className="text-[6.5px] font-bold uppercase text-[#4F555B]">Sex</p>
                  <p className="mt-0.5 text-[10px] font-bold text-[#111111]">
                    {data.sex === 'female' ? 'F' : 'M'}
                  </p>
                </div>
                <div className="min-w-0 flex-1 px-2 py-1.5">
                  <p className="text-[6.8px] font-bold uppercase text-[#4F555B]">Section</p>
                  <p className="mt-0.5 truncate text-[10px] font-bold" style={{ color: theme.primary }}>
                    {section.code} · {data.grade}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── 2 & 3. BODY: AUTHENTIC SA STUD BOOK / LOGIX MILK LACTATION vs REGISTRATION PEDIGREE ── */}
          {isLactation ? (() => {
            const det = data.lactationDetails;
            const totalVerified = det?.totalVerifiedRecords ?? data.verifiedRecordsCount ?? 0;
            const testRows = det?.testRows ?? [];
            const fmtNum = (n: number | null | undefined, dec = 2) =>
              n != null && Number.isFinite(n)
                ? n.toLocaleString('en-KE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
                : '—';
            const amRows = testRows.filter((r) => r.amKg != null);
            const pmRows = testRows.filter((r) => r.pmKg != null);
            const intRows = testRows.filter((r) => r.intervalDays != null);
            const avgAm = amRows.length > 0 ? amRows.reduce((s, r) => s + (r.amKg || 0), 0) / amRows.length : null;
            const avgPm = pmRows.length > 0 ? pmRows.reduce((s, r) => s + (r.pmKg || 0), 0) / pmRows.length : null;
            const avgIntLabel =
              intRows.length > 0
                ? `${Math.round(intRows.reduce((s, r) => s + (r.intervalDays || 0), 0) / intRows.length)}d`
                : '—';
            const primaryYieldVal =
              det?.std305YieldKg != null && det?.isStandard305Complete
                ? det.std305YieldKg
                : data.totalYield;
            const schemeVal = det?.recordingScheme
              ? `${det.recordingSchemeLabel || det.recordingScheme} · ${det.calculationMethod || 'ICAR TIM'}`
              : 'DRSK · ICAR TIM';
            const historyRows =
              det?.historyRows && det.historyRows.length > 0
                ? det.historyRows
                : [
                    {
                      lactationNumber: data.lactationNumber || 1,
                      calvingDate: data.calvingDate || '—',
                      endDate: null,
                      status: 'active' as const,
                      dim: data.daysInMilk || 0,
                      totalYieldKg: data.totalYield || 0,
                      avgDailyKg: data.avgDailyYield || 0,
                      avgFatPct: data.avgFatPercent ?? null,
                      avgProteinPct: data.avgProteinPercent ?? null,
                      verifiedCount: data.verifiedRecordsCount || 0,
                      isCurrent: true,
                    },
                  ];
            const dobDisplay = data.birthDate
              ? `${data.birthDate.slice(0, 10)}${det?.ageAtCalvingMonths != null ? ` (${det.ageAtCalvingMonths}m)` : ''}`
              : 'Not recorded';

            return (
              <div className="mt-1.5 mb-1 flex flex-1 flex-col justify-between gap-1.5">
                {/* 1. Cow Identity & Compact 2-Generation Pedigree Band */}
                <div className="grid grid-cols-12 gap-1.5">
                  <div className="relative col-span-7 overflow-hidden border border-[#2A2A2A] bg-[#F3F6F8] pl-1">
                    <span
                      className="absolute inset-y-0 left-0 w-[3.5px]"
                      style={{ backgroundColor: theme.primary }}
                    />
                    <div className="flex items-start justify-between gap-2 px-2 py-1">
                      <div className="min-w-0">
                        <p className="text-[6.5px] font-bold uppercase tracking-[0.05em]" style={{ color: theme.primary }}>
                          Official Lactation Certificate • Cow Particulars{data.isSample ? ' (Specimen)' : ''}
                        </p>
                        <p className="truncate text-[15px] font-bold leading-tight text-[#111111]">
                          {data.animalName}
                        </p>
                      </div>
                      <div className="max-w-[44%] shrink-0 text-right leading-tight">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">Owner / Breed / Herd</p>
                        <p className="truncate text-[8.5px] font-bold text-[#111111]">{data.currentOwnerName}</p>
                        <p className="truncate text-[7.2px] text-[#4A5056]">
                          {data.breedName} • {data.herdNumber}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 border-t border-[#C2C7CC] bg-white/80 text-[8px]">
                      <div className="min-w-0 border-r border-[#C8CDD2] px-1.5 py-0.5">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">K Number</p>
                        <p className="truncate font-bold" style={{ fontFamily: mono }}>{data.kNumber}</p>
                      </div>
                      <div className="min-w-0 border-r border-[#C8CDD2] px-1.5 py-0.5">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">Herd Book No.</p>
                        <p className="truncate font-bold" style={{ fontFamily: mono }}>{data.regNumber}</p>
                      </div>
                      <div className="min-w-0 border-r border-[#C8CDD2] px-1.5 py-0.5">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">Ear Tag</p>
                        <p className="truncate font-bold" style={{ fontFamily: mono }}>{data.earTag}</p>
                      </div>
                      <div className="min-w-0 border-r border-[#C8CDD2] px-1.5 py-0.5">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">Section</p>
                        <p className="truncate font-bold" style={{ color: theme.primary }}>
                          {section.code} · {data.grade}
                        </p>
                      </div>
                      <div className="min-w-0 px-1.5 py-0.5">
                        <p className="text-[6px] font-bold uppercase text-[#4F555B]">DOB / Calv. Age</p>
                        <p className="truncate font-bold">{dobDisplay}</p>
                      </div>
                    </div>
                  </div>

                  {/* Right: Compact 2-Generation Pedigree Grid */}
                  <div className="col-span-5 flex flex-col border border-[#2A2A2A] bg-white text-[7.5px]">
                    {[
                      { role: 'SIRE', parent: sireNode, topTag: 'SS', top: ped.ss, botTag: 'SD', bot: ped.sd },
                      { role: 'DAM', parent: damNode, topTag: 'DS', top: ped.ds, botTag: 'DD', bot: ped.dd },
                    ].map((row, idx) => (
                      <div
                        key={row.role}
                        className={`flex flex-1 ${idx === 1 ? 'border-t border-[#9AA1A8]' : ''}`}
                      >
                        <div className="relative flex w-[49%] min-w-0 flex-col justify-center overflow-hidden pl-2 pr-1.5 py-0.5">
                          <span
                            className="absolute inset-y-0 left-0 w-[3px]"
                            style={{ backgroundColor: row.parent ? theme.primary : '#CBD0D6' }}
                          />
                          <span className="text-[6px] font-bold uppercase" style={{ color: theme.primary }}>
                            {row.role}
                          </span>
                          <span className={`truncate text-[8.5px] leading-tight ${row.parent ? 'font-bold text-[#111111]' : 'text-[#6E757C]'}`}>
                            {row.parent?.name || 'Not recorded'}
                          </span>
                          {(row.parent?.kNumber || row.parent?.regNumber) && (
                            <span className="truncate text-[6.5px] text-[#4F555B]" style={{ fontFamily: mono }}>
                              {[row.parent.kNumber, row.parent.regNumber].filter(Boolean).join(' | ')}
                            </span>
                          )}
                        </div>
                        <div className="flex w-[51%] min-w-0 flex-col border-l border-[#C2C7CC]">
                          {[
                            { tag: row.topTag, node: row.top },
                            { tag: row.botTag, node: row.bot },
                          ].map((gp, gi) => (
                            <div
                              key={gp.tag}
                              className={`flex flex-1 items-center gap-1 px-1.5 py-0.5 min-w-0 ${gi === 1 ? 'border-t border-[#D2D6DB]' : ''}`}
                            >
                              <span className="w-[15px] shrink-0 text-[6px] font-bold text-[#525860]" style={{ fontFamily: mono }}>
                                {gp.tag}
                              </span>
                              <span className={`truncate text-[7px] ${gp.node?.name ? 'font-bold text-[#1A1E22]' : 'text-[#7A828A]'}`}>
                                {gp.node?.name ? `${gp.node.name}${gp.node.kNumber ? ` (${gp.node.kNumber})` : ''}` : '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Lactation Parameters Bar + 7-Cell Logix Milk KPI Strip */}
                <div>
                  <div className="flex border border-[#B8BEC4] bg-[#EEF1F4] text-[7.5px]">
                    {[
                      { lbl: 'Lact. No.', val: `#${data.lactationNumber || 1}`, w: 'w-[8.5%]' },
                      { lbl: 'Calving', val: data.calvingDate || '—', w: 'w-[14.5%]' },
                      { lbl: 'End / Status', val: det?.endDate || 'In Progress', w: 'w-[15.5%]' },
                      { lbl: 'Term. Code', val: det?.terminationCode || 'Active', w: 'w-[16.5%]' },
                      { lbl: 'Calv. Int.', val: det?.calvingIntervalDays != null ? `${det.calvingIntervalDays} d` : '—', w: 'w-[12.5%]' },
                      { lbl: 'Method', val: schemeVal, w: 'w-[32.5%]', accent: true },
                    ].map((pi, i) => (
                      <div
                        key={pi.lbl}
                        className={`${pi.w} flex min-w-0 items-center justify-between gap-1 px-2 py-0.5 ${i > 0 ? 'border-l border-[#B8BEC4]' : ''}`}
                      >
                        <span className="shrink-0 text-[5.8px] font-bold uppercase text-[#4F555B]">{pi.lbl}</span>
                        <span
                          className="truncate font-bold"
                          style={{ fontFamily: mono, color: pi.accent ? theme.primary : '#111111' }}
                        >
                          {pi.val}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex border-x border-b border-[#B8BEC4]">
                    <div
                      className="relative w-[22%] shrink-0 bg-[#F0F4F8] px-2.5 py-1.5"
                      style={{ borderRight: `1px solid ${theme.primary}` }}
                    >
                      <span
                        className="absolute inset-y-0 left-0 w-[4px]"
                        style={{ backgroundColor: theme.primary }}
                      />
                      <p className="text-[6.5px] font-bold uppercase text-[#4F555B]">
                        {det?.isStandard305Complete ? '305-Day Std. Yield' : 'To-Date TIM Yield'}
                      </p>
                      <p className="mt-0.5 text-[21px] font-bold leading-none" style={{ color: theme.primary, fontFamily: mono }}>
                        {fmtNum(primaryYieldVal, 2)}
                      </p>
                      <p className="mt-1 text-[7px] text-[#4A5056]">
                        {det?.isStandard305Complete ? 'kg (ICAR TIM · 305d)' : 'kg (ICAR TIM to date)'}
                      </p>
                    </div>
                    {[
                      ['Days in Milk', String(data.daysInMilk || 0), 'days', 'w-[11%]'],
                      ['Avg Daily Yield', fmtNum(data.avgDailyYield, 2), 'kg / day', 'w-[13%]'],
                      ['Peak Test Yield', det?.peakDailyYield != null ? fmtNum(det.peakDailyYield, 2) : '—', 'kg / day max', 'w-[13%]'],
                      ['Avg Butterfat', data.avgFatPercent != null ? `${data.avgFatPercent.toFixed(2)}%` : '—', det?.totalFatKg != null ? `${det.totalFatKg.toFixed(1)} kg fat` : 'lab average', 'w-[14%]'],
                      ['Avg Protein', data.avgProteinPercent != null ? `${data.avgProteinPercent.toFixed(2)}%` : '—', det?.totalProteinKg != null ? `${det.totalProteinKg.toFixed(1)} kg protein` : 'lab average', 'w-[14%]'],
                      ['Lactose / SCC', det?.avgLactosePercent != null ? `${det.avgLactosePercent.toFixed(2)}%` : '—', det?.avgCellCountK != null ? `SCC: ${det.avgCellCountK}k /ml` : 'No lab SCC', 'w-[13%]'],
                    ].map(([lbl, val, sub, widthClass]) => (
                      <div key={lbl} className={`${widthClass} shrink-0 border-r border-[#B8BEC4] bg-white px-2 py-1.5 last:border-r-0`}>
                        <p className="truncate text-[6.5px] font-bold uppercase text-[#4F555B]">{lbl}</p>
                        <p className="mt-1 text-[16px] font-bold leading-none text-[#111111]" style={{ fontFamily: mono }}>
                          {val}
                        </p>
                        <p className="mt-1 truncate text-[6.8px] text-[#4A5056]">{sub}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Official Test-Day & Milk Recording Log Table */}
                <div>
                  <div className="mb-0.5 flex items-baseline justify-between gap-2">
                    <p className="text-[7.5px] font-bold uppercase tracking-[0.05em]" style={{ color: theme.primary }}>
                      Official Test-Day &amp; Milk Recording Log
                    </p>
                    <p className="text-[6.8px] text-[#4A5056]">
                      {det?.testRowsTruncated
                        ? `Showing ${testRows.length} of ${totalVerified} verified entries (official lab test days prioritized) · ${det?.recordingScheme ? `${det.recordingScheme} / ` : ''}ICAR TIM`
                        : `${totalVerified} verified ${totalVerified === 1 ? 'entry' : 'entries'} · KLBA / DRSK (${det?.recordingScheme || 'C'} · ${det?.calculationMethod || 'ICAR TIM'})`}
                    </p>
                  </div>
                  <table className="w-full table-fixed border-collapse text-[8px]">
                    <thead>
                      <tr className="bg-[#E8EDF2] text-[#22262A]">
                        <th className="w-[9.8%] border border-[#3A3A3A] px-1 py-0.5 text-left text-[6.2px] font-bold uppercase">Date</th>
                        <th className="w-[4.8%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">DIM</th>
                        <th className="w-[4.8%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">Int. (d)</th>
                        <th className="w-[9.2%] border border-[#3A3A3A] px-1 py-0.5 text-left text-[6.2px] font-bold uppercase">Type</th>
                        <th className="w-[7.5%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">AM (kg)</th>
                        <th className="w-[7.5%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">PM (kg)</th>
                        <th className="w-[8.8%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">Total (kg)</th>
                        <th className="w-[7.2%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">Fat %</th>
                        <th className="w-[7.2%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">Prot %</th>
                        <th className="w-[7.2%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">Lact %</th>
                        <th className="w-[9.5%] border border-[#3A3A3A] px-1 py-0.5 text-right text-[6.2px] font-bold uppercase">SCC (×1000)</th>
                        <th className="w-[16.5%] border border-[#3A3A3A] px-1 py-0.5 text-left text-[6.2px] font-bold uppercase">Sample / Ref</th>
                      </tr>
                    </thead>
                    <tbody>
                      {testRows.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="border border-[#B8BEC4] bg-[#FAFAFB] px-2 py-2.5 text-center text-[8px] text-[#555B62]">
                            No individual verified test-day records on file for this lactation.
                          </td>
                        </tr>
                      ) : (
                        testRows.map((tr, rIdx) => (
                          <tr key={`${tr.date}-${rIdx}`} className={rIdx % 2 === 1 ? 'bg-[#F7F9FB]' : 'bg-white'}>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px]" style={{ fontFamily: mono }}>{tr.date.slice(0, 10)}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.dim != null ? tr.dim : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.intervalDays != null ? tr.intervalDays : '—'}</td>
                            <td className="truncate border border-[#C8CDD2] px-1 py-[2.5px]">{tr.typeLabel}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.amKg != null ? tr.amKg.toFixed(2) : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.pmKg != null ? tr.pmKg.toFixed(2) : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right font-bold" style={{ fontFamily: mono, color: theme.primary }}>{tr.totalKg.toFixed(2)}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.fatPct != null ? tr.fatPct.toFixed(2) : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.proteinPct != null ? tr.proteinPct.toFixed(2) : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.lactosePct != null ? tr.lactosePct.toFixed(2) : '—'}</td>
                            <td className="border border-[#C8CDD2] px-1 py-[2.5px] text-right" style={{ fontFamily: mono }}>{tr.cellCountK != null ? tr.cellCountK : '—'}</td>
                            <td className="truncate border border-[#C8CDD2] px-1 py-[2.5px]">{tr.sampleRef}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#EEF1F4] font-bold text-[#111111]">
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-[6.2px] uppercase">Avg / Total</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{data.daysInMilk || 0}d</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{avgIntLabel}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5">{totalVerified} tests</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{avgAm != null ? avgAm.toFixed(2) : '—'}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{avgPm != null ? avgPm.toFixed(2) : '—'}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{fmtNum(data.avgDailyYield, 2)}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{data.avgFatPercent != null ? data.avgFatPercent.toFixed(2) : '—'}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{data.avgProteinPercent != null ? data.avgProteinPercent.toFixed(2) : '—'}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{det?.avgLactosePercent != null ? det.avgLactosePercent.toFixed(2) : '—'}</td>
                        <td className="border border-[#3A3A3A] px-1 py-0.5 text-right" style={{ fontFamily: mono }}>{det?.avgCellCountK != null ? det.avgCellCountK : '—'}</td>
                        <td className="truncate border border-[#3A3A3A] px-1 py-0.5">Total: {fmtNum(primaryYieldVal, 2)} kg</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* 4. Lifetime / Previous Lactations History Strip */}
                <div>
                  <div className="mb-0.5 flex items-baseline justify-between gap-2">
                    <p className="text-[7.5px] font-bold uppercase tracking-[0.05em]" style={{ color: theme.primary }}>
                      Lactation History (Previous &amp; Current Cycles)
                    </p>
                    <p className="text-[6.8px] text-[#4A5056]">
                      File ref: <span style={{ fontFamily: mono }}>{data.certNumber}-v{data.version}</span> • DRSK / KLBA Nakuru
                    </p>
                  </div>
                  <table className="w-full table-fixed border-collapse text-[8px]">
                    <thead>
                      <tr className="bg-[#E8EDF2] text-[#22262A]">
                        <th className="w-[8%] border border-[#3A3A3A] px-1.5 py-0.5 text-center text-[6.5px] font-bold uppercase">Lact. #</th>
                        <th className="w-[13%] border border-[#3A3A3A] px-1.5 py-0.5 text-center text-[6.5px] font-bold uppercase">Calving Date</th>
                        <th className="w-[14%] border border-[#3A3A3A] px-1.5 py-0.5 text-center text-[6.5px] font-bold uppercase">End / Status</th>
                        <th className="w-[8%] border border-[#3A3A3A] px-1.5 py-0.5 text-right text-[6.5px] font-bold uppercase">DIM</th>
                        <th className="w-[15%] border border-[#3A3A3A] px-1.5 py-0.5 text-right text-[6.5px] font-bold uppercase">Total Milk (kg)</th>
                        <th className="w-[13%] border border-[#3A3A3A] px-1.5 py-0.5 text-right text-[6.5px] font-bold uppercase">Avg / Day (kg)</th>
                        <th className="w-[9%] border border-[#3A3A3A] px-1.5 py-0.5 text-right text-[6.5px] font-bold uppercase">Fat (%)</th>
                        <th className="w-[9%] border border-[#3A3A3A] px-1.5 py-0.5 text-right text-[6.5px] font-bold uppercase">Prot (%)</th>
                        <th className="w-[11%] border border-[#3A3A3A] px-1.5 py-0.5 text-center text-[6.5px] font-bold uppercase">Tests</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyRows.slice(0, 4).map((hr) => (
                        <tr key={hr.lactationNumber} className={hr.isCurrent ? 'bg-[#EDF2F7] font-bold' : 'bg-white'}>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-center" style={{ fontFamily: mono, color: hr.isCurrent ? theme.primary : '#1A1E22' }}>
                            #{hr.lactationNumber}{hr.isCurrent ? ' *' : ''}
                          </td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-center" style={{ fontFamily: mono }}>{hr.calvingDate.slice(0, 10)}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-center" style={{ fontFamily: mono }}>{hr.endDate ? hr.endDate.slice(0, 10) : 'Active'}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-right" style={{ fontFamily: mono }}>{hr.dim} d</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-right" style={{ fontFamily: mono }}>{fmtNum(hr.totalYieldKg, 2)}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-right" style={{ fontFamily: mono }}>{fmtNum(hr.avgDailyKg, 2)}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-right" style={{ fontFamily: mono }}>{hr.avgFatPct != null ? hr.avgFatPct.toFixed(2) : '—'}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-right" style={{ fontFamily: mono }}>{hr.avgProteinPct != null ? hr.avgProteinPct.toFixed(2) : '—'}</td>
                          <td className="border border-[#B8BEC4] px-1.5 py-[2.5px] text-center" style={{ fontFamily: mono }}>{hr.verifiedCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-0.5 text-[6.3px] leading-snug text-[#4F555B]">
                    * Certified lactation cycle.{' '}
                    {det?.complianceNote ||
                      'Calculated under KLBA / DRSK rules aligned with ICAR Section 2 (Test Interval Method).'}{' '}
                    Any unauthorized alteration renders this certificate void.
                  </p>
                </div>
              </div>
            );
          })() : (
            <div className="my-2 flex flex-1 flex-col justify-between gap-2">
              {/* Dual-Split Particulars & Ownership Band */}
              <div className="grid grid-cols-12 gap-1.5">
                <div className="col-span-6">
                  <table className="w-full table-fixed border-collapse text-[8.5px]">
                    <thead>
                      <tr className="bg-[#F1F2F4]">
                        <th className="w-[23%] border border-[#B8BEC4] px-1.5 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Breed
                        </th>
                        <th className="w-[21%] border border-[#B8BEC4] px-1.5 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Date of Birth
                        </th>
                        <th className="w-[14%] border border-[#B8BEC4] px-1.5 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Birth Wt
                        </th>
                        <th className="w-[24%] border border-[#B8BEC4] px-1.5 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Colour / Markings
                        </th>
                        <th className="w-[18%] border border-[#B8BEC4] px-1.5 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Herd No.
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-[#B8BEC4] px-1.5 py-1.5 font-bold">{data.breedName}</td>
                        <td className="border border-[#B8BEC4] px-1.5 py-1.5 font-bold" style={{ fontFamily: mono }}>
                          {data.birthDate || '—'}
                        </td>
                        <td className="border border-[#B8BEC4] px-1.5 py-1.5 font-bold" style={{ fontFamily: mono }}>
                          {data.birthWeightKg ? `${data.birthWeightKg} kg` : '—'}
                        </td>
                        <td className="truncate border border-[#B8BEC4] px-1.5 py-1.5">
                          {data.colourMarkings || 'Not recorded'}
                        </td>
                        <td className="border border-[#B8BEC4] px-1.5 py-1.5 font-bold" style={{ fontFamily: mono }}>
                          {data.herdNumber}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="col-span-6">
                  <table className="w-full table-fixed border-collapse text-[8.5px]">
                    <thead>
                      <tr className="bg-[#F1F2F4]">
                        <th className="w-1/2 border border-[#B8BEC4] px-2 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Breeder (1st Registered Owner)
                        </th>
                        <th className="w-1/2 border border-[#B8BEC4] px-2 py-0.5 text-left text-[6.5px] font-bold uppercase text-[#4F555B]">
                          Current Registered Owner
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-[#B8BEC4] px-2 py-1 leading-tight">
                          <span className="block truncate font-bold">{data.breederName || data.currentOwnerName}</span>
                          <span className="block truncate text-[7px] text-[#555555]">
                            {data.breederAddress || 'Address on file'}
                          </span>
                        </td>
                        <td className="border border-[#B8BEC4] px-2 py-1 leading-tight">
                          <span className="block truncate font-bold">{data.currentOwnerName}</span>
                          <span className="block truncate text-[7px] text-[#555555]">
                            {data.currentOwnerAddress || 'Address on file'}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── 3-GENERATION HORIZONTAL PEDIGREE TREE (SA Stud Book / Logix Style) ── */}
              <div>
                <div className="mb-1 flex gap-0 text-[7px] font-bold uppercase text-[#2B2B2B]">
                  <div className="w-[31%] border border-[#B8BEC4] bg-[#F1F2F4] px-2 py-0.5">
                    Gen 1 • Parents (Sire / Dam)
                  </div>
                  <div className="w-[18px] shrink-0" />
                  <div className="w-[30%] border border-[#B8BEC4] bg-[#F1F2F4] px-2 py-0.5">
                    Gen 2 • Grandparents
                  </div>
                  <div className="w-[18px] shrink-0" />
                  <div className="min-w-0 flex-1 border border-[#B8BEC4] bg-[#F1F2F4] px-2 py-0.5">
                    Gen 3 • Great-Grandparents
                  </div>
                </div>

                {/* Sire + Dam branches built with exact orthogonal SVG connector brackets */}
                <div className="flex flex-col gap-1.5">
                  {[
                    {
                      role: 'Sire (Father)',
                      node: sireNode,
                      gps: [
                        { tag: 'SS', label: 'Paternal Grandsire', node: ped.ss, g3: [{ tag: 'SSS', node: ped.sss }, { tag: 'SSD', node: ped.ssd }] },
                        { tag: 'SD', label: 'Paternal Granddam', node: ped.sd, g3: [{ tag: 'SDS', node: ped.sds }, { tag: 'SDD', node: ped.sdd }] },
                      ],
                    },
                    {
                      role: 'Dam (Mother)',
                      node: damNode,
                      gps: [
                        { tag: 'DS', label: 'Maternal Grandsire', node: ped.ds, g3: [{ tag: 'DSS', node: ped.dss }, { tag: 'DSD', node: ped.dsd }] },
                        { tag: 'DD', label: 'Maternal Granddam', node: ped.dd, g3: [{ tag: 'DDS', node: ped.dds }, { tag: 'DDD', node: ped.ddd }] },
                      ],
                    },
                  ].map((branch) => (
                    <div key={branch.role} className="flex items-center">
                      <div className="w-[31%] shrink-0">
                        <Gen1Card role={branch.role} node={branch.node} primary={theme.primary} mono={mono} />
                      </div>
                      <PedigreeBracket height={118} topPct={23.7} botPct={76.3} />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        {branch.gps.map((gp) => (
                          <div key={gp.tag} className="flex items-center">
                            <div className="w-[45%] shrink-0">
                              <Gen2Card tag={gp.tag} label={gp.label} node={gp.node} primary={theme.primary} mono={mono} />
                            </div>
                            <PedigreeBracket height={56} topPct={23.2} botPct={76.8} />
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              {gp.g3.map((leaf) => (
                                <Gen3Leaf key={leaf.tag} tag={leaf.tag} node={leaf.node} mono={mono} />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Status & Ownership Endorsement Bar */}
              <div className="grid grid-cols-12 gap-1.5 text-[8px]">
                <div className="col-span-5 border border-[#B8BEC4] bg-white">
                  <p className="border-b border-[#B8BEC4] bg-[#F1F2F4] px-2 py-0.5 text-[6.8px] font-bold uppercase text-[#2E3338]">
                    Registration &amp; Parentage Status
                  </p>
                  <div className="px-2 py-1.5 leading-snug">
                    <p className="font-bold text-[#141414]">
                      {section.label} ({section.code}) • {parentageLabel}
                    </p>
                    <p className="text-[7.2px] text-[#4A5056]">
                      {statusText} · Issue v{data.version} · Entered in Kenya Stud Book
                    </p>
                  </div>
                </div>
                <div className="col-span-7 border border-[#B8BEC4] bg-white">
                  <p className="border-b border-[#B8BEC4] bg-[#F1F2F4] px-2 py-0.5 text-[6.8px] font-bold uppercase text-[#2E3338]">
                    Endorsement of Ownership Transfer (Office Use Only)
                  </p>
                  <div className="flex items-end gap-2.5 px-2.5 pb-2 pt-3 text-[7.5px] font-bold text-[#4A5056]">
                    <div className="flex w-[22%] items-end gap-1">
                      <span className="shrink-0">Date:</span>
                      <span className="h-[1px] flex-1 border-b border-[#767C82]" />
                    </div>
                    <div className="flex flex-1 items-end gap-1">
                      <span className="shrink-0">New Owner &amp; Address:</span>
                      <span className="h-[1px] flex-1 border-b border-[#767C82]" />
                    </div>
                    <div className="flex w-[19%] items-end gap-1">
                      <span className="shrink-0">KSB Init.:</span>
                      <span className="h-[1px] flex-1 border-b border-[#767C82]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── 4. AUTHENTICATION FOOTER ── */}
          <div>
            <div className="flex items-end justify-between gap-4 pt-1">
              <div className="flex items-center gap-2.5">
                <div className="shrink-0 border border-[#2B2B2B] bg-white p-0.5">
                  <QRCodeSVG
                    value={
                      data.qrValue ||
                      `${typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://klba.or.ke'}/#/verify-cert/${encodeURIComponent(data.certNumber)}?v=${data.version}`
                    }
                    size={44}
                    level="M"
                  />
                </div>
                <div className="leading-tight">
                  <p className="text-[7.2px] font-bold uppercase tracking-[0.05em]" style={{ color: theme.primary }}>
                    Verify Record Online
                  </p>
                  <p className="mt-0.5 text-[8.8px] font-bold text-[#111111]" style={{ fontFamily: mono }}>
                    {data.certNumber} (v{data.version})
                  </p>
                  <p className="text-[7.5px] text-[#4A5056]">Scan QR to confirm current registry status</p>
                </div>
              </div>

              <div className="hidden h-[46px] w-[170px] flex-col items-center justify-end border border-dashed border-[#6D7379] pb-1 sm:flex">
                <span className="text-[7px] font-bold uppercase tracking-[0.05em] text-[#525860]">
                  Official Stamp / Date
                </span>
              </div>

              <div className="w-[195px]">
                <div className="h-10 flex items-end justify-start overflow-visible">
                  <img
                    src={appAssetUrl('/assets/klba-editor-signature.png')}
                    alt="Official KLBA Signature"
                    className="h-11 w-auto max-w-[185px] object-contain object-left -mb-0.5 ml-1 select-none pointer-events-none"
                  />
                </div>
                <div className="border-t border-[#111111] pt-1 text-[8.5px] leading-tight">
                  <p className="font-bold text-[#111111]">
                    {isLactation ? 'Chief Milk Recorder / Editor' : 'Editor / Registrar'}
                  </p>
                  <p className="text-[7.2px] text-[#4D5359]">
                    {isLactation ? 'DRSK — Kenya Stud Book (KLBA)' : 'Kenya Stud Book — KLBA Nakuru'}
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-2 border-t border-[#B0B6BC] pt-1 text-center text-[7px] text-[#555555]">
              Please quote your Herd Number and Certificate Number in all correspondence. Kenya Stud Book / KLBA, Showground Road, P.O. Box 478 - 20100, Nakuru, Kenya. info@klba.or.ke | www.klba.or.ke
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
