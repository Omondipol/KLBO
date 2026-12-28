import crypto from 'node:crypto';
import type { KlbaDatabase } from './seed';
import { escapeCsvCell } from './authSecurity';
import { appendAudit } from './store';
import { generateAccountsReportPdfBuffer } from './accountsPdf';
import type {
  AnimalClass,
  BreedPurpose,
  ChangeReview,
  NotificationRule,
  User,
  UserRole,
} from '../src/domain/types';

export const DEFAULT_NOTIFICATION_RULES: NotificationRule[] = [
  {
    id: 'nr-role-change',
    eventKey: 'role_change',
    label: 'User role or access changes',
    enabled: true,
    channels: ['in_app', 'email'],
    recipientRoles: ['ceo'],
    highRisk: true,
  },
  {
    id: 'nr-rule-change',
    eventKey: 'class_rule_change',
    label: 'Class grading rule table changes',
    enabled: true,
    channels: ['in_app', 'email'],
    recipientRoles: ['ceo'],
    highRisk: true,
  },
  {
    id: 'nr-price-change',
    eventKey: 'price_change',
    label: 'Price table & fee updates',
    enabled: true,
    channels: ['in_app', 'email'],
    recipientRoles: ['ceo'],
    highRisk: true,
  },
  {
    id: 'nr-accounts-change',
    eventKey: 'accounts_change',
    label: 'Payments, credit notes, reversals & invoices',
    enabled: true,
    channels: ['in_app', 'email'],
    recipientRoles: ['ceo'],
    highRisk: true,
  },
  {
    id: 'nr-milk-entry',
    eventKey: 'milk_entry_recorded',
    label: 'New farmer milk recording submission',
    enabled: true,
    channels: ['in_app'],
    recipientRoles: ['staff'],
    highRisk: false,
  },
  {
    id: 'nr-abnormal-yield',
    eventKey: 'abnormal_milk_yield',
    label: 'Abnormal milk yield (>50% variance)',
    enabled: true,
    channels: ['in_app', 'email'],
    recipientRoles: ['staff', 'ceo'],
    highRisk: false,
  },
  {
    id: 'nr-payment-received',
    eventKey: 'payment_confirmed',
    label: 'Payment confirmed (non-amount notice to staff)',
    enabled: true,
    channels: ['in_app'],
    recipientRoles: ['staff', 'accountant', 'ceo'],
    highRisk: false,
  },
];

export function ensureNotificationRules(draft: KlbaDatabase): NotificationRule[] {
  if (!Array.isArray(draft.settings.notificationRules) || draft.settings.notificationRules.length === 0) {
    draft.settings.notificationRules = DEFAULT_NOTIFICATION_RULES.map((r) => ({
      ...r,
      channels: [...r.channels],
      recipientRoles: [...r.recipientRoles],
    }));
  }
  return draft.settings.notificationRules;
}

export function pushCeoAlert(
  draft: KlbaDatabase,
  title: string,
  message: string,
  entityType: string,
  entityId: string
): void {
  draft.notifications.unshift({
    id: `ceo-alert-${crypto.randomUUID()}`,
    recipientRole: 'ceo',
    title,
    message,
    entityType,
    entityId,
    readBy: [],
    createdAt: new Date().toISOString(),
  });
}

export function recordChangeReview(
  draft: KlbaDatabase,
  actor: Pick<User, 'id' | 'name' | 'role'>,
  entry: {
    entityType: ChangeReview['entityType'];
    entityId: string;
    summary: string;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    riskLevel?: 'normal' | 'high';
  }
): ChangeReview {
  const isHighRisk =
    entry.riskLevel === 'high' ||
    entry.entityType === 'class_rule' ||
    entry.entityType === 'price' ||
    entry.entityType === 'user';

  const review: ChangeReview = {
    id: `rev-${crypto.randomUUID()}`,
    entityType: entry.entityType,
    entityId: entry.entityId,
    summary: entry.summary,
    madeBy: actor.id,
    madeByName: actor.name,
    madeAt: new Date().toISOString(),
    oldValue: entry.oldValue,
    newValue: entry.newValue,
    riskLevel: isHighRisk ? 'high' : 'normal',
    status: actor.role === 'ceo' ? 'approved' : 'pending',
  };
  draft.changeReviews.unshift(review);

  if (isHighRisk && actor.role !== 'ceo') {
    pushCeoAlert(
      draft,
      `High-Risk Change: ${entry.summary}`,
      `${actor.name} (${actor.role.toUpperCase()}) made a high-risk change pending CEO review.`,
      'change_review',
      review.id
    );
  }
  return review;
}

/**
 * Safely rolls back a ChangeReview entry to its old value while preserving full history
 * and NEVER altering already-issued records (invoices, receipts, certificates, verified animals).
 */
export function rollbackChangeReview(
  draft: KlbaDatabase,
  ceoUser: Pick<User, 'id' | 'name' | 'role'>,
  reviewId: string,
  reason: string
): { review: ChangeReview; note: string } {
  const rev = draft.changeReviews.find((r) => r.id === reviewId);
  if (!rev) throw new Error('Review entry not found.');
  if (rev.status === 'rolled_back') throw new Error('This change has already been rolled back.');
  const trimmedReason = String(reason || '').trim();
  if (!trimmedReason) throw new Error('A reason is required to remove/roll back a change.');

  const nowIso = new Date().toISOString();
  let note = 'Rolled back to previous value; historical audit trail preserved.';

  if (rev.entityType === 'class_rule' && rev.oldValue) {
    // Version-safe rollback: mark the changed rule inactive and restore a NEW active version
    // with the old resultingClass so already-verified animals/certificates keep their original record.
    const currentRule = draft.classRules.find((r) => r.id === rev.entityId);
    const oldResulting =
      typeof rev.oldValue.resultingClass === 'string'
        ? (rev.oldValue.resultingClass as AnimalClass)
        : null;
    if (currentRule && oldResulting) {
      currentRule.active = false;
      const matching = draft.classRules.filter(
        (r) =>
          r.breedGroup.toUpperCase() === currentRule.breedGroup.toUpperCase() &&
          r.damClass === currentRule.damClass &&
          r.sireClass === currentRule.sireClass
      );
      const nextVersion = Math.max(...matching.map((r) => r.version)) + 1;
      draft.classRules.unshift({
        id: `cr-${crypto.randomUUID()}`,
        breedGroup: currentRule.breedGroup,
        damClass: currentRule.damClass,
        sireClass: currentRule.sireClass,
        resultingClass: oldResulting,
        version: nextVersion,
        active: true,
        updatedAt: nowIso,
        updatedBy: ceoUser.id,
      });
      note =
        'Class rule reverted via a new version row. Already-verified animals and issued certificates remain unchanged.';
    }
  } else if (rev.entityType === 'breed' && rev.oldValue) {
    const breed = draft.breeds.find((b) => b.id === rev.entityId);
    if (breed) {
      if (typeof rev.oldValue.purpose === 'string') {
        breed.purpose = rev.oldValue.purpose as BreedPurpose;
      }
      if (typeof rev.oldValue.gradingGroup === 'string') {
        breed.gradingGroup = rev.oldValue.gradingGroup;
      }
    }
  } else if (rev.entityType === 'learn_page' && rev.oldValue) {
    const page = draft.learnPages.find((p) => p.id === rev.entityId);
    if (page) {
      if (typeof rev.oldValue.title === 'string') page.title = rev.oldValue.title;
      if (typeof rev.oldValue.summary === 'string') page.summary = rev.oldValue.summary;
      if (typeof rev.oldValue.gradingNotes === 'string') page.gradingNotes = rev.oldValue.gradingNotes;
      if (typeof rev.oldValue.upgradePath === 'string') page.upgradePath = rev.oldValue.upgradePath;
      page.updatedAt = nowIso;
      page.updatedBy = ceoUser.id;
    }
  } else if (rev.entityType === 'setting' && rev.oldValue) {
    if (typeof rev.oldValue.minLactationVerifiedRecords === 'number') {
      draft.settings.minLactationVerifiedRecords = rev.oldValue.minLactationVerifiedRecords;
    }
    if (typeof rev.oldValue.syncIntervalSeconds === 'number') {
      draft.settings.syncIntervalSeconds = rev.oldValue.syncIntervalSeconds;
    }
    if (typeof rev.oldValue.dataSaverDefault === 'boolean') {
      draft.settings.dataSaverDefault = rev.oldValue.dataSaverDefault;
    }
    draft.settings.updatedAt = nowIso;
    draft.settings.updatedBy = ceoUser.id;
  } else if (rev.entityType === 'herd_book_template' && rev.oldValue) {
    if (typeof rev.oldValue.kNumberPrefix === 'string') {
      draft.settings.kNumberPrefix = rev.oldValue.kNumberPrefix;
    }
    if (typeof rev.oldValue.kNumberStartOffset === 'number') {
      draft.settings.kNumberStartOffset = rev.oldValue.kNumberStartOffset;
    }
    if (typeof rev.oldValue.herdBookVolume === 'number') {
      draft.settings.herdBookVolume = rev.oldValue.herdBookVolume;
    }
    if (rev.oldValue.herdBookTemplates && typeof rev.oldValue.herdBookTemplates === 'object') {
      draft.settings.herdBookTemplates = {
        ...(draft.settings.herdBookTemplates ?? {
          Pedigree: '',
          Purebred: '',
          Foundation: '',
          Pool: '',
        }),
        ...(rev.oldValue.herdBookTemplates as Record<AnimalClass, string>),
      };
    }
    draft.settings.updatedAt = nowIso;
    draft.settings.updatedBy = ceoUser.id;
    note =
      'Herd book number templates reverted. Numbers already issued to verified animals remain unchanged.';
  } else if (rev.entityType === 'notification_rules' && rev.oldValue) {
    if (Array.isArray(rev.oldValue.rules)) {
      draft.settings.notificationRules = rev.oldValue.rules as NotificationRule[];
    }
    draft.settings.updatedAt = nowIso;
    draft.settings.updatedBy = ceoUser.id;
  } else if (rev.entityType === 'user' && rev.oldValue) {
    const target = draft.users.find((u) => u.id === rev.entityId);
    if (target) {
      if (typeof rev.oldValue.role === 'string') {
        target.role = rev.oldValue.role as UserRole;
      }
      if (typeof rev.oldValue.region === 'string') {
        target.region = rev.oldValue.region;
      }
      if (typeof rev.oldValue.active === 'boolean') {
        target.active = rev.oldValue.active;
        target.blocked = !rev.oldValue.active;
      }
    }
  } else if (rev.entityType === 'price' && rev.oldValue) {
    // Price rollback preserves all already-issued invoices with their original amounts!
    const activeRow = draft.feeSchedule.find((f) => f.id === rev.entityId && f.active !== false);
    const oldAmount =
      typeof rev.oldValue.amountKes === 'number' ? rev.oldValue.amountKes : null;
    if (activeRow && oldAmount !== null) {
      activeRow.validTo = nowIso;
      activeRow.active = false;
      draft.feeSchedule.unshift({
        ...activeRow,
        id: `fee-${crypto.randomUUID()}`,
        amountKes: oldAmount,
        validFrom: nowIso,
        validTo: null,
        active: true,
        updatedBy: ceoUser.id,
        updatedAt: nowIso,
      });
    }
    note =
      'Price reverted for future billing only. All already-issued invoices keep their original prices.';
  }

  rev.status = 'rolled_back';
  rev.reviewedBy = ceoUser.id;
  rev.reviewedAt = nowIso;
  rev.reviewNote = trimmedReason;

  appendAudit(draft, ceoUser, 'CHANGE_ROLLED_BACK', rev.entityType, rev.entityId, rev.newValue, {
    ...rev.oldValue,
    rollbackReason: trimmedReason,
  });

  return { review: rev, note };
}

/**
 * CEO Dashboard: operation-wide KPI cards and chart datasets.
 */
export function computeCeoDashboard(db: KlbaDatabase) {
  const verifiedFarms = db.farms.filter((f) => f.status === 'verified' || f.verified).length;
  const verifiedAnimals = db.animals.filter((a) => a.status === 'verified').length;
  const awaitingAnimals = db.animals.filter((a) => a.status === 'pending_verification').length;
  const draftOrOtherAnimals = Math.max(0, db.animals.length - verifiedAnimals - awaitingAnimals);

  const revenueCollectedKes = db.payments
    .filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + p.amountKes, 0);

  const totalInvoicedActive = db.invoices
    .filter((i) => i.status !== 'cancelled' && i.status !== 'reversed')
    .reduce((sum, i) => sum + i.totalKes, 0);

  const totalCredits = db.creditNotes.reduce((sum, cn) => sum + cn.amountKes, 0);
  const outstandingKes = Math.max(0, totalInvoicedActive - totalCredits - revenueCollectedKes);

  const certificatesIssued = db.certificates.filter((c) => c.status === 'active').length;
  const highRiskPendingReviews = db.changeReviews.filter(
    (r) => r.status === 'pending' && r.riskLevel === 'high'
  ).length;
  const pendingReviewsTotal = db.changeReviews.filter((r) => r.status === 'pending').length;

  // Top regions by farm + animal count
  const regionMap = new Map<string, { region: string; farms: number; animals: number }>();
  const farmCounty = new Map<string, string>();
  for (const f of db.farms) {
    const r = f.county || 'Unspecified';
    farmCounty.set(f.id, r);
    const curr = regionMap.get(r) ?? { region: r, farms: 0, animals: 0 };
    curr.farms += 1;
    regionMap.set(r, curr);
  }
  for (const a of db.animals) {
    const r = farmCounty.get(a.farmId) || 'Unspecified';
    const curr = regionMap.get(r) ?? { region: r, farms: 0, animals: 0 };
    curr.animals += 1;
    regionMap.set(r, curr);
  }
  const topRegions = [...regionMap.values()]
    .sort((a, b) => b.animals + b.farms - (a.animals + a.farms))
    .slice(0, 8);

  // Monthly trend (last 12 months that have activity)
  const monthMap = new Map<
    string,
    { month: string; farms: number; animals: number; revenueKes: number }
  >();
  const bumpMonth = (iso: string | undefined, key: 'farms' | 'animals' | 'revenueKes', delta: number) => {
    if (!iso || iso.length < 7) return;
    const m = iso.slice(0, 7);
    const curr = monthMap.get(m) ?? { month: m, farms: 0, animals: 0, revenueKes: 0 };
    curr[key] += delta;
    monthMap.set(m, curr);
  };
  for (const f of db.farms) bumpMonth(f.createdAt, 'farms', 1);
  for (const a of db.animals) bumpMonth(a.createdAt, 'animals', 1);
  for (const p of db.payments) {
    if (p.status === 'completed') {
      bumpMonth(p.confirmedAt || p.recordedAt, 'revenueKes', p.amountKes);
    }
  }
  const monthlyTrend = [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

  // Worker activity summary (top 6 active non-farmers)
  const workerPerf = computeWorkerPerformance(db, {});
  const workerActivity = workerPerf.workers
    .slice()
    .sort((a, b) => b.totalActionsLogged - a.totalActionsLogged)
    .slice(0, 6);

  return {
    cards: {
      totalFarms: db.farms.length,
      verifiedFarms,
      totalAnimals: db.animals.length,
      verifiedAnimals,
      awaitingAnimals,
      revenueCollectedKes,
      outstandingKes,
      certificatesIssued,
      pendingReviewsTotal,
      highRiskPendingReviews,
    },
    verificationSplit: [
      { name: 'Verified', value: verifiedAnimals },
      { name: 'Waiting', value: awaitingAnimals },
      { name: 'Draft / Other', value: draftOrOtherAnimals },
    ],
    revenueSplit: [
      { name: 'Collected', value: revenueCollectedKes },
      { name: 'Outstanding', value: outstandingKes },
    ],
    topRegions,
    monthlyTrend,
    workerActivity,
  };
}

export interface EnrichedWorkerMetric {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  specializations: string[];
  region: string;
  blocked: boolean;
  visitsCompleted: number;
  animalsVerified: number;
  approvals: number;
  rejections: number;
  approvalRatePct: number;
  qualityScorePct: number;
  avgActionHours: number;
  backlogCount: number;
  correctionsNeeded: number;
  milkEntriesVerified: number;
  labTestsEntered: number;
  totalActionsLogged: number;
}

/**
 * Worker Performance (IT Admin & CEO only): volume + quality metrics filtered by role, region, and date.
 */
export function computeWorkerPerformance(
  db: KlbaDatabase,
  filters: {
    role?: string;
    region?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}
): { workers: EnrichedWorkerMetric[]; regions: string[]; roles: string[] } {
  const fromMs = filters.dateFrom ? Date.parse(`${filters.dateFrom}T00:00:00.000Z`) : null;
  const toMs = filters.dateTo ? Date.parse(`${filters.dateTo}T23:59:59.999Z`) : null;
  const inDate = (iso: string | undefined) => {
    if (!fromMs && !toMs) return true;
    if (!iso) return false;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return false;
    if (fromMs && ms < fromMs) return false;
    if (toMs && ms > toMs) return false;
    return true;
  };

  const allNonFarmers = db.users.filter((u) => u.role !== 'farmer');
  const regions = [...new Set(allNonFarmers.map((u) => u.region).filter(Boolean))].sort();
  const roles = [...new Set(allNonFarmers.map((u) => u.role))].sort();

  const roleFilter = (filters.role || '').trim().toLowerCase();
  const regionFilter = (filters.region || '').trim().toLowerCase();

  const filteredUsers = allNonFarmers.filter((u) => {
    if (roleFilter && roleFilter !== 'all' && u.role.toLowerCase() !== roleFilter) return false;
    if (regionFilter && regionFilter !== 'all' && (u.region || '').toLowerCase() !== regionFilter) {
      return false;
    }
    return true;
  });

  const workers: EnrichedWorkerMetric[] = filteredUsers.map((w) => {
    const vrsByWorker = db.verificationRequests.filter(
      (v) => v.completedBy === w.id && inDate(v.completedAt || v.requestedAt)
    );
    const visitsCompleted = vrsByWorker.filter(
      (v) => v.route === 'inspector' && (v.status === 'approved' || v.status === 'rejected')
    ).length;
    const animalsVerified = vrsByWorker.filter((v) => v.status === 'approved').length;
    const approvals = animalsVerified;
    const rejections = vrsByWorker.filter((v) => v.status === 'rejected').length;
    const totalDecisions = approvals + rejections;
    const approvalRatePct =
      totalDecisions > 0 ? Math.round((approvals / totalDecisions) * 100) : 100;

    const avgActionHours =
      vrsByWorker.filter((v) => v.completedAt).length > 0
        ? Math.round(
            (vrsByWorker
              .filter((v) => v.completedAt)
              .reduce(
                (s, v) =>
                  s +
                  Math.max(
                    0,
                    (Date.parse(v.completedAt!) - Date.parse(v.requestedAt)) / 3_600_000
                  ),
                0
              ) /
              vrsByWorker.filter((v) => v.completedAt).length) *
              10
          ) / 10
        : 0;

    const backlogCount = db.verificationRequests.filter(
      (v) =>
        (v.status === 'pending' || v.status === 'needs_information') &&
        v.assignedStaffId === w.id
    ).length;

    const correctionsNeeded =
      db.milkEntries.filter((m) => m.flagged && m.createdBy === w.id && inDate(m.date)).length +
      db.correctionRequests.filter(
        (c) => c.requestedBy === w.id && inDate(c.requestedAt)
      ).length;

    const milkEntriesVerified = db.milkEntries.filter(
      (m) => m.verifiedBy === w.id && inDate(m.verifiedAt || m.date)
    ).length;
    const labTestsEntered = db.milkEntries.filter(
      (m) => m.labResult?.recordedBy === w.id && inDate(m.labResult?.recordedAt || m.date)
    ).length;
    const totalActionsLogged = db.auditLog.filter(
      (a) => a.actorId === w.id && inDate(a.timestamp)
    ).length;

    // Quality score penalizes flagged errors/corrections and slow turnaround slightly
    const volumeBase = totalDecisions + milkEntriesVerified + labTestsEntered + totalActionsLogged;
    const penalty = Math.min(45, correctionsNeeded * 8 + (avgActionHours > 72 ? 10 : avgActionHours > 48 ? 5 : 0));
    const qualityScorePct = volumeBase === 0 ? 100 : Math.max(0, 100 - penalty);

    return {
      userId: w.id,
      name: w.name,
      email: w.email,
      role: w.role,
      specializations:
        w.specializations && w.specializations.length > 0
          ? w.specializations
          : w.specialization
          ? [w.specialization]
          : [],
      region: w.region || 'Head Office',
      blocked: Boolean(w.blocked),
      visitsCompleted,
      animalsVerified,
      approvals,
      rejections,
      approvalRatePct,
      qualityScorePct,
      avgActionHours,
      backlogCount,
      correctionsNeeded,
      milkEntriesVerified,
      labTestsEntered,
      totalActionsLogged,
    };
  });

  return { workers, regions, roles };
}

export function buildWorkerProfile(
  db: KlbaDatabase,
  userId: string,
  filters: { dateFrom?: string; dateTo?: string } = {}
) {
  const perf = computeWorkerPerformance(db, filters);
  const metric = perf.workers.find((w) => w.userId === userId);
  if (!metric) return null;

  const fromMs = filters.dateFrom ? Date.parse(`${filters.dateFrom}T00:00:00.000Z`) : null;
  const toMs = filters.dateTo ? Date.parse(`${filters.dateTo}T23:59:59.999Z`) : null;
  const timeline = db.auditLog
    .filter((a) => {
      if (a.actorId !== userId) return false;
      const ms = Date.parse(a.timestamp);
      if (fromMs && Number.isFinite(ms) && ms < fromMs) return false;
      if (toMs && Number.isFinite(ms) && ms > toMs) return false;
      return true;
    })
    .slice(0, 150);

  return { metric, timeline };
}

export type PrebuiltReportKey =
  | 'registrations'
  | 'revenue'
  | 'unpaid-invoices'
  | 'milk-by-farm'
  | 'staff-performance'
  | 'audit-trail';

export interface BuiltReport {
  key: PrebuiltReportKey;
  title: string;
  subtitle: string;
  summaryLine: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileNameBase: string;
}

export function buildPrebuiltReport(
  db: KlbaDatabase,
  key: PrebuiltReportKey,
  options: { dateFrom?: string; dateTo?: string } = {}
): BuiltReport {
  const fromStr = options.dateFrom || '';
  const toStr = options.dateTo || '';
  const fromMs = fromStr ? Date.parse(`${fromStr}T00:00:00.000Z`) : null;
  const toMs = toStr ? Date.parse(`${toStr}T23:59:59.999Z`) : null;
  const inDate = (iso: string | undefined) => {
    if (!fromMs && !toMs) return true;
    if (!iso) return false;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return false;
    if (fromMs && ms < fromMs) return false;
    if (toMs && ms > toMs) return false;
    return true;
  };
  const rangeLabel = fromStr || toStr ? `${fromStr || 'Beginning'} to ${toStr || 'Today'}` : 'All recorded dates';

  if (key === 'registrations') {
    const farmById = new Map(db.farms.map((f) => [f.id, f]));
    const breedById = new Map(db.breeds.map((b) => [b.id, b]));
    const items = db.animals.filter((a) => inDate(a.createdAt));
    const verified = items.filter((a) => a.status === 'verified').length;
    return {
      key,
      title: 'Registrations by Period Report',
      subtitle: `Period: ${rangeLabel}`,
      summaryLine: `Total animals: ${items.length} · Verified: ${verified} · Pending/Other: ${items.length - verified}`,
      headers: ['Date', 'K Number', 'Name', 'Breed', 'Class', 'Farm', 'County', 'Status'],
      rows: items.map((a) => {
        const f = farmById.get(a.farmId);
        return [
          a.createdAt.slice(0, 10),
          a.kNumber || a.tempRef || '—',
          a.name,
          breedById.get(a.breedId)?.name || 'Unknown',
          a.animalClass,
          f?.name || '—',
          f?.county || '—',
          a.status,
        ];
      }),
      fileNameBase: 'KLBA-Registrations-Report',
    };
  }

  if (key === 'revenue') {
    const farmById = new Map(db.farms.map((f) => [f.id, f]));
    const pays = db.payments.filter(
      (p) => p.status === 'completed' && inDate(p.confirmedAt || p.recordedAt)
    );
    const totalKes = pays.reduce((s, p) => s + p.amountKes, 0);
    return {
      key,
      title: 'Revenue by Period Report',
      subtitle: `Period: ${rangeLabel}`,
      summaryLine: `Completed payments: ${pays.length} · Total collected: KES ${totalKes.toLocaleString()}`,
      headers: ['Date', 'Method', 'Reference', 'Farm', 'Amount (KES)', 'Status'],
      rows: pays.map((p) => [
        (p.confirmedAt || p.recordedAt).slice(0, 10),
        p.method.toUpperCase(),
        p.reference || '—',
        farmById.get(p.farmId)?.name || '—',
        p.amountKes,
        p.status,
      ]),
      fileNameBase: 'KLBA-Revenue-Report',
    };
  }

  if (key === 'unpaid-invoices') {
    const farmById = new Map(db.farms.map((f) => [f.id, f]));
    const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));
    const unpaid = db.invoices.filter(
      (i) =>
        (i.status === 'issued' || i.status === 'part_paid' || i.status === 'unpaid') &&
        inDate(i.issuedAt)
    );
    const totalBalance = unpaid.reduce((s, i) => {
      const paid = db.payments
        .filter((p) => p.invoiceId === i.id && p.status === 'completed')
        .reduce((ps, p) => ps + p.amountKes, 0);
      const credited = db.creditNotes
        .filter((c) => c.invoiceId === i.id)
        .reduce((cs, c) => cs + c.amountKes, 0);
      return s + Math.max(0, i.totalKes - paid - credited);
    }, 0);
    return {
      key,
      title: 'Unpaid Invoices Report',
      subtitle: `Period: ${rangeLabel}`,
      summaryLine: `Open invoices: ${unpaid.length} · Total balance due: KES ${totalBalance.toLocaleString()}`,
      headers: ['Invoice No.', 'Issued', 'Due Date', 'Farm', 'Farmer', 'Total (KES)', 'Balance (KES)', 'Status'],
      rows: unpaid.map((i) => {
        const paid = db.payments
          .filter((p) => p.invoiceId === i.id && p.status === 'completed')
          .reduce((ps, p) => ps + p.amountKes, 0);
        const credited = db.creditNotes
          .filter((c) => c.invoiceId === i.id)
          .reduce((cs, c) => cs + c.amountKes, 0);
        const bal = Math.max(0, i.totalKes - paid - credited);
        const farm = farmById.get(i.farmId);
        const farmer = farmerById.get(i.farmerId);
        return [
          i.invoiceNumber,
          i.issuedAt.slice(0, 10),
          i.dueDate ? i.dueDate.slice(0, 10) : '—',
          farm?.name || '—',
          farmer?.fullName || '—',
          i.totalKes,
          bal,
          i.status,
        ];
      }),
      fileNameBase: 'KLBA-Unpaid-Invoices-Report',
    };
  }

  if (key === 'milk-by-farm') {
    const farmById = new Map(db.farms.map((f) => [f.id, f]));
    const stats = new Map<
      string,
      { farmName: string; herdNumber: string; county: string; entries: number; verified: number; totalLitres: number }
    >();
    for (const m of db.milkEntries) {
      if (!inDate(m.date)) continue;
      const farm = farmById.get(m.farmId);
      const curr = stats.get(m.farmId) ?? {
        farmName: farm?.name || 'Unknown Farm',
        herdNumber: farm?.herdNumber || '—',
        county: farm?.county || '—',
        entries: 0,
        verified: 0,
        totalLitres: 0,
      };
      curr.entries += 1;
      if (m.verified) curr.verified += 1;
      curr.totalLitres += m.totalYield;
      stats.set(m.farmId, curr);
    }
    const rowsList = [...stats.values()].sort((a, b) => b.totalLitres - a.totalLitres);
    const grandLitres = Math.round(rowsList.reduce((s, r) => s + r.totalLitres, 0) * 10) / 10;
    return {
      key,
      title: 'Milk Records by Farm Report',
      subtitle: `Period: ${rangeLabel}`,
      summaryLine: `Farms reporting: ${rowsList.length} · Total recorded yield: ${grandLitres.toLocaleString()} L`,
      headers: ['Herd No.', 'Farm', 'County', 'Records', 'Verified', 'Total Yield (L)', 'Avg/Record (L)'],
      rows: rowsList.map((r) => [
        r.herdNumber,
        r.farmName,
        r.county,
        r.entries,
        r.verified,
        Math.round(r.totalLitres * 10) / 10,
        r.entries > 0 ? Math.round((r.totalLitres / r.entries) * 10) / 10 : 0,
      ]),
      fileNameBase: 'KLBA-Milk-By-Farm-Report',
    };
  }

  if (key === 'staff-performance') {
    const perf = computeWorkerPerformance(db, { dateFrom: fromStr || undefined, dateTo: toStr || undefined });
    return {
      key,
      title: 'Staff Performance Report',
      subtitle: `Period: ${rangeLabel}`,
      summaryLine: `Staff members evaluated: ${perf.workers.length}`,
      headers: [
        'Name',
        'Role',
        'Region',
        'Visits',
        'Approvals',
        'Rejections',
        'Avg Hrs',
        'Backlog',
        'Corrections',
        'Quality %',
      ],
      rows: perf.workers.map((w) => [
        w.name,
        w.role,
        w.region,
        w.visitsCompleted,
        w.approvals,
        w.rejections,
        w.avgActionHours,
        w.backlogCount,
        w.correctionsNeeded,
        w.qualityScorePct,
      ]),
      fileNameBase: 'KLBA-Staff-Performance-Report',
    };
  }

  // audit-trail
  const logs = db.auditLog.filter((a) => inDate(a.timestamp)).slice(0, 500);
  return {
    key: 'audit-trail',
    title: 'Audit Trail Report',
    subtitle: `Period: ${rangeLabel} (latest 500 entries)`,
    summaryLine: `Entries included: ${logs.length}`,
    headers: ['Timestamp', 'Actor', 'Role', 'Action', 'Entity', 'Record ID'],
    rows: logs.map((a) => [
      a.timestamp.replace('T', ' ').slice(0, 19),
      a.actorName,
      a.actorRole,
      a.action,
      a.entityType,
      a.entityId,
    ]),
    fileNameBase: 'KLBA-Audit-Trail-Report',
  };
}

export function reportToCsv(report: BuiltReport): string {
  const lines = [report.headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of report.rows) {
    lines.push(row.map((cell) => escapeCsvCell(String(cell ?? ''))).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function reportToPdfBuffer(report: BuiltReport): Promise<Buffer> {
  return generateAccountsReportPdfBuffer({
    title: report.title,
    subtitle: report.subtitle,
    summaryLine: report.summaryLine,
    headers: report.headers,
    rows: report.rows.map((r) => r.map((c) => String(c ?? ''))),
    generatedAt: new Date().toISOString(),
  });
}
