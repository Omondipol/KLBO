import type { MilkEntry } from './types';

/**
 * Kenya Livestock Breeders Association (KLBA) / Dairy Recording Service of Kenya (DRSK)
 * Lactation Yield & Compliance Calculation Module.
 *
 * Implements the ICAR Section 2 Test Interval Method (TIM) (Sargent, 1968):
 *   MY = (I_0 × M_1) + Σ [ I_k × (M_k + M_{k+1}) / 2 ] + (I_n × M_n)
 *
 * Key DRSK / ICAR rules applied:
 * - Colostrum phase exclusion: milk recorded on days 1–3 post-calving is excluded
 *   from standard lactation yield calculations.
 * - Standard 305-day lactation: records extending beyond 305 DIM are interpolated
 *   precisely to day 305 for standardized comparison (`std305YieldKg`), while also
 *   retaining actual to-date yield (`actualTotalYieldKg`).
 * - Yield-weighted butterfat & protein: calculated from lab-tested intervals when
 *   laboratory butterfat/protein samples exist.
 * - Recording scheme classification:
 *     A4 = Official supervised monthly recording (DRSK / trained milk recorder)
 *     B4 = Owner-sampled with verified laboratory analysis
 *     C  = Verified owner AM/PM herd recording without lab test days
 */

export const COLOSTRUM_EXCLUSION_DAYS = 3;
export const STANDARD_LACTATION_DAYS = 305;
export const MIN_OFFICIAL_LACTATION_DAYS = 240;
export const MAX_RECOMMENDED_INTERVAL_DAYS = 45;

export type RecordingSchemeCode = 'A4' | 'B4' | 'C';

export interface DailyAggregatedTest {
  date: string;
  dim: number;
  intervalDays: number; // I_0 for first valid day, I_k = dim_k - dim_{k-1} for subsequent
  amKg: number | null;
  pmKg: number | null;
  totalKg: number;
  fatPct: number | null;
  proteinPct: number | null;
  lactosePct: number | null;
  cellCountK: number | null;
  sampleRef: string;
  typeLabel: string;
  hasOfficialLab: boolean;
  isRecorder: boolean;
}

export interface LactationCalculationResult {
  recordingScheme: RecordingSchemeCode;
  recordingSchemeLabel: string;
  calculationMethod: 'ICAR TIM';
  actualDim: number;
  effectiveDimFor305: number;
  actualTotalYieldKg: number;
  std305YieldKg: number;
  weightedAvgDailyKg: number;
  peakDailyYieldKg: number | null;
  weightedFatPct: number | null;
  weightedProteinPct: number | null;
  totalFatKg: number | null;
  totalProteinKg: number | null;
  avgLactosePct: number | null;
  avgCellCountK: number | null;
  colostrumExcludedCount: number;
  labSamplesCount: number;
  verifiedTestCount: number;
  irregularIntervalsCount: number;
  lateFirstTest: boolean;
  isStandard305Complete: boolean;
  isShortLactation: boolean;
  complianceNote: string;
  dailyTests: DailyAggregatedTest[];
}

function toUtcMidnightMs(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function diffDaysUtc(startIso: string, endIso: string): number | null {
  const s = toUtcMidnightMs(startIso);
  const e = toUtcMidnightMs(endIso);
  if (s == null || e == null) return null;
  return Math.round((e - s) / 86_400_000);
}

function mean(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function round(n: number, dec = 2): number {
  const f = 10 ** dec;
  return Math.round(n * f) / f;
}

export function computeLactationMetrics(input: {
  calvingDate: string;
  endDate?: string | null;
  referenceDate?: string;
  status: 'active' | 'ended';
  entries: ReadonlyArray<MilkEntry>;
}): LactationCalculationResult {
  const calving = input.calvingDate.slice(0, 10);
  const refIso = (input.endDate || input.referenceDate || new Date().toISOString()).slice(0, 10);

  const verified = input.entries
    .filter((e) => e.verified && !e.flagged && Number.isFinite(e.totalYield) && e.totalYield > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Separate colostrum phase (DIM 1..3) from standard lactation window
  let colostrumExcludedCount = 0;
  const byDate = new Map<string, MilkEntry[]>();
  for (const e of verified) {
    const dim = diffDaysUtc(calving, e.date);
    if (dim != null && dim < 0) continue; // ignore pre-calving date typo
    if (dim != null && dim <= COLOSTRUM_EXCLUSION_DAYS) {
      colostrumExcludedCount += 1;
      continue;
    }
    const dayKey = e.date.slice(0, 10);
    const list = byDate.get(dayKey) || [];
    list.push(e);
    byDate.set(dayKey, list);
  }

  // Fallback: if ALL verified entries happened during days 1–3, keep them so empty edge tests don't divide by 0
  if (byDate.size === 0 && verified.length > 0) {
    colostrumExcludedCount = 0;
    for (const e of verified) {
      const dayKey = e.date.slice(0, 10);
      const list = byDate.get(dayKey) || [];
      list.push(e);
      byDate.set(dayKey, list);
    }
  }

  const sortedDates = [...byDate.keys()].sort((a, b) => a.localeCompare(b));
  const dailyTests: DailyAggregatedTest[] = [];
  let prevDim = 0;

  let officialLabCount = 0;
  let ownerLabCount = 0;
  let recorderCount = 0;

  for (let i = 0; i < sortedDates.length; i++) {
    const dateKey = sortedDates[i];
    const group = byDate.get(dateKey)!;
    const rawDim = diffDaysUtc(calving, dateKey);
    const dim = rawDim != null ? Math.max(1, rawDim) : i + 1;
    // I_0 runs from end of colostrum (day 3) if dim > 3, else from day 0
    const intervalDays =
      i === 0
        ? Math.max(1, dim > COLOSTRUM_EXCLUSION_DAYS ? dim - COLOSTRUM_EXCLUSION_DAYS : dim)
        : Math.max(1, dim - prevDim);
    prevDim = dim;

    const amVals = group.map((g) => g.morningYield).filter((v) => Number.isFinite(v));
    const pmVals = group.map((g) => g.eveningYield).filter((v) => Number.isFinite(v));
    const totAvg = mean(group.map((g) => Number(g.totalYield))) ?? 0;

    const labGroup = group.filter((g) => g.labResult);
    const firstLab = labGroup[0]?.labResult;
    const hasOfficialLab = labGroup.some(
      (g) => g.labResult?.testDayType === 'official' || g.labResult?.testDayType === 'check'
    );
    const isRecorder = group.some((g) => g.source === 'milk_recorder');

    if (hasOfficialLab) officialLabCount += 1;
    else if (labGroup.length > 0) ownerLabCount += 1;
    if (isRecorder) recorderCount += 1;

    const fatAvg = mean(
      labGroup.map((g) => g.labResult!.fatPercent).filter((v) => Number.isFinite(v) && v > 0)
    );
    const protAvg = mean(
      labGroup.map((g) => g.labResult!.proteinPercent).filter((v) => Number.isFinite(v) && v > 0)
    );
    const lactAvg = mean(
      labGroup.map((g) => g.labResult!.lactose).filter((v) => Number.isFinite(v) && v > 0)
    );
    const sccAvg = mean(
      labGroup.map((g) => g.labResult!.cellCount).filter((v) => Number.isFinite(v) && v >= 0)
    );

    const typeLabel = hasOfficialLab
      ? 'Official'
      : firstLab
        ? firstLab.testDayType === 'owner_sampler'
          ? 'Owner Lab'
          : 'Lab'
        : isRecorder
          ? 'Recorder'
          : 'Verified';

    dailyTests.push({
      date: dateKey,
      dim,
      intervalDays,
      amKg: amVals.length > 0 ? round(mean(amVals)!) : null,
      pmKg: pmVals.length > 0 ? round(mean(pmVals)!) : null,
      totalKg: round(totAvg),
      fatPct: fatAvg != null ? round(fatAvg) : null,
      proteinPct: protAvg != null ? round(protAvg) : null,
      lactosePct: lactAvg != null ? round(lactAvg) : null,
      cellCountK: sccAvg != null ? Math.round(sccAvg / 1000) : null,
      sampleRef: firstLab?.sampleNumber || 'Verified',
      typeLabel,
      hasOfficialLab,
      isRecorder,
    });
  }

  // Determine actual DIM from calving date to endDate/referenceDate (or last test day if later)
  const rawRefDim = diffDaysUtc(calving, refIso);
  const lastTestDim = dailyTests.length > 0 ? dailyTests[dailyTests.length - 1].dim : 0;
  const actualDim =
    dailyTests.length === 0
      ? Math.max(0, rawRefDim ?? 0)
      : Math.max(lastTestDim, rawRefDim ?? lastTestDim);

  // ICAR Test Interval Method (TIM) integration up to targetDim
  const integrateTimTo = (targetDim: number): number => {
    if (dailyTests.length === 0 || targetDim <= 0) return 0;
    const startDim = dailyTests[0].dim > COLOSTRUM_EXCLUSION_DAYS ? COLOSTRUM_EXCLUSION_DAYS : 0;
    let total = 0;

    // First interval I_0: startDim → min(firstTest.dim, targetDim)
    const firstEnd = Math.min(dailyTests[0].dim, targetDim);
    const i0 = Math.max(0, firstEnd - startDim);
    total += i0 * dailyTests[0].totalKg;
    if (targetDim <= dailyTests[0].dim) return total;

    // Middle intervals I_k: test_{k-1} → test_k (truncated/interpolated if targetDim splits interval)
    for (let k = 1; k < dailyTests.length; k++) {
      const prev = dailyTests[k - 1];
      const curr = dailyTests[k];
      if (prev.dim >= targetDim) break;
      if (curr.dim <= targetDim) {
        const ik = Math.max(0, curr.dim - prev.dim);
        total += ik * ((prev.totalKg + curr.totalKg) / 2);
      } else {
        // Linear interpolation at targetDim (e.g., exact day 305)
        const span = Math.max(1, curr.dim - prev.dim);
        const frac = (targetDim - prev.dim) / span;
        const yieldAtTarget = prev.totalKg + frac * (curr.totalKg - prev.totalKg);
        total += (targetDim - prev.dim) * ((prev.totalKg + yieldAtTarget) / 2);
        return total;
      }
    }

    // Final interval I_n: lastTest.dim → targetDim (if targetDim > lastTest.dim)
    const last = dailyTests[dailyTests.length - 1];
    if (targetDim > last.dim) {
      total += (targetDim - last.dim) * last.totalKg;
    }
    return total;
  };

  const actualTotalYieldKg = round(integrateTimTo(actualDim));
  const effectiveDimFor305 = Math.min(STANDARD_LACTATION_DAYS, actualDim);
  const std305YieldKg = round(integrateTimTo(effectiveDimFor305));
  const denomDays = Math.max(
    1,
    actualDim > COLOSTRUM_EXCLUSION_DAYS ? actualDim - COLOSTRUM_EXCLUSION_DAYS : actualDim
  );
  const weightedAvgDailyKg = dailyTests.length > 0 ? round(actualTotalYieldKg / denomDays) : 0;

  // Peak daily test yield
  const peakDailyYieldKg =
    dailyTests.length > 0 ? round(Math.max(...dailyTests.map((t) => t.totalKg))) : null;

  // Yield-weighted butterfat %, protein %, lactose %, SCC
  const fatTests = dailyTests.filter((t) => t.fatPct != null);
  const protTests = dailyTests.filter((t) => t.proteinPct != null);
  const lactTests = dailyTests.filter((t) => t.lactosePct != null);
  const sccTests = dailyTests.filter((t) => t.cellCountK != null);

  const fatYieldWeight = fatTests.reduce((s, t) => s + t.totalKg, 0);
  const protYieldWeight = protTests.reduce((s, t) => s + t.totalKg, 0);

  const weightedFatPct =
    fatTests.length > 0 && fatYieldWeight > 0
      ? round(fatTests.reduce((s, t) => s + t.fatPct! * t.totalKg, 0) / fatYieldWeight)
      : null;
  const weightedProteinPct =
    protTests.length > 0 && protYieldWeight > 0
      ? round(protTests.reduce((s, t) => s + t.proteinPct! * t.totalKg, 0) / protYieldWeight)
      : null;

  const totalFatKg =
    weightedFatPct != null && std305YieldKg > 0
      ? round(std305YieldKg * (weightedFatPct / 100), 1)
      : null;
  const totalProteinKg =
    weightedProteinPct != null && std305YieldKg > 0
      ? round(std305YieldKg * (weightedProteinPct / 100), 1)
      : null;

  const avgLactosePct = mean(lactTests.map((t) => t.lactosePct!));
  const avgCellCountK = mean(sccTests.map((t) => t.cellCountK!));

  // Interval compliance audit (DRSK / ICAR recommended <= 45 days between tests)
  const irregularIntervalsCount = dailyTests
    .slice(1)
    .filter((t) => t.intervalDays > MAX_RECOMMENDED_INTERVAL_DAYS).length;
  const lateFirstTest =
    dailyTests.length > 0 && dailyTests[0].dim > MAX_RECOMMENDED_INTERVAL_DAYS;

  // Scheme classification (A4 official supervised / B4 owner-lab / C owner-recorded)
  const totalTests = dailyTests.length;
  const supervisedCount = officialLabCount + recorderCount;
  const labSamplesCount = officialLabCount + ownerLabCount;
  let recordingScheme: RecordingSchemeCode = 'C';
  let recordingSchemeLabel = 'Owner-Recorded (C)';
  if (totalTests > 0 && (officialLabCount > 0 || supervisedCount / totalTests >= 0.5)) {
    recordingScheme = 'A4';
    recordingSchemeLabel = 'Official Supervised (A4)';
  } else if (labSamplesCount > 0) {
    recordingScheme = 'B4';
    recordingSchemeLabel = 'Owner-Sampled Lab (B4)';
  }

  const isStandard305Complete = actualDim >= STANDARD_LACTATION_DAYS;
  const isShortLactation =
    input.status === 'ended' && actualDim > 0 && actualDim < MIN_OFFICIAL_LACTATION_DAYS;

  // Honest, concise DRSK / ICAR compliance note
  const notes: string[] = [];
  notes.push('Calculated via ICAR Test Interval Method (TIM)');
  if (colostrumExcludedCount > 0) {
    notes.push(`${colostrumExcludedCount} colostrum record(s) (days 1–3) excluded`);
  } else {
    notes.push('days 1–3 colostrum excluded');
  }
  if (isStandard305Complete) {
    notes.push('standardized to 305 DIM');
  } else if (isShortLactation) {
    notes.push(`short lactation (<${MIN_OFFICIAL_LACTATION_DAYS}d ended)`);
  } else {
    notes.push(`in-progress lactation (${actualDim}d of 305d std.)`);
  }
  if (irregularIntervalsCount > 0 || lateFirstTest) {
    notes.push(
      `interval advisory: ${irregularIntervalsCount > 0 ? `${irregularIntervalsCount} gap(s) >${MAX_RECOMMENDED_INTERVAL_DAYS}d` : `first test at day ${dailyTests[0].dim}`}`
    );
  }
  notes.push(`${labSamplesCount}/${totalTests} lab component sample(s)`);

  return {
    recordingScheme,
    recordingSchemeLabel,
    calculationMethod: 'ICAR TIM',
    actualDim,
    effectiveDimFor305,
    actualTotalYieldKg,
    std305YieldKg,
    weightedAvgDailyKg,
    peakDailyYieldKg,
    weightedFatPct,
    weightedProteinPct,
    totalFatKg,
    totalProteinKg,
    avgLactosePct: avgLactosePct != null ? round(avgLactosePct) : null,
    avgCellCountK: avgCellCountK != null ? Math.round(avgCellCountK) : null,
    colostrumExcludedCount,
    labSamplesCount,
    verifiedTestCount: totalTests,
    irregularIntervalsCount,
    lateFirstTest,
    isStandard305Complete,
    isShortLactation,
    complianceNote: `${notes.join(' · ')}.`,
    dailyTests,
  };
}
