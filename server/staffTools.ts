import type { KlbaDatabase } from './seed';
import { escapeCsvCell } from './authSecurity';
import { isDairyBreed, matchesRegion } from './milkRecording';
import type { Animal, AnimalClass, BreedPurpose, BreedSpecies, Sex, User } from '../src/domain/types';

export const DEFAULT_PAGE_SIZE = 50;

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function paginate<T>(items: T[], rawPage: unknown, rawPageSize?: unknown): PaginatedResult<T> {
  const pageSize = Math.min(100, Math.max(1, Number(rawPageSize) || DEFAULT_PAGE_SIZE));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(rawPage) || 1));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total,
    totalPages,
  };
}

export function formatWaitDuration(createdAtIso: string, nowMs = Date.now()): {
  waitMinutes: number;
  waitLabel: string;
  ageHours: number;
} {
  const createdMs = new Date(createdAtIso).getTime();
  const diffMs = Math.max(0, nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs));
  const waitMinutes = Math.floor(diffMs / 60_000);
  const ageHours = diffMs / 3_600_000;
  if (waitMinutes < 60) {
    return { waitMinutes, waitLabel: `${waitMinutes}m`, ageHours };
  }
  const hours = Math.floor(waitMinutes / 60);
  if (hours < 48) {
    const mins = waitMinutes % 60;
    return { waitMinutes, waitLabel: `${hours}h ${mins}m`, ageHours };
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return { waitMinutes, waitLabel: `${days}d ${remHours}h`, ageHours };
}

export interface AlertCentreItem {
  id: string;
  type: 'farm' | 'farmer' | 'business' | 'animal';
  title: string;
  subtitle: string;
  region: string;
  status: string;
  createdAt: string;
  waitMinutes: number;
  waitLabel: string;
  ageHours: number;
  entityId: string;
  openTarget: { page: 'farm-detail' | 'animal-detail' | 'farm-verifications' | 'animal-verifications'; id: string };
  read: boolean;
}

/**
 * 1. Alert Centre: builds a unified list of every new farm, farmer, business, and animal
 * submission with wait duration, filters (type, region, age), read state, and 50-row pagination.
 */
export function queryAlertCentre(
  db: KlbaDatabase,
  user: Pick<User, 'id'>,
  filters: {
    type?: string;
    region?: string;
    age?: string;
    search?: string;
    page?: unknown;
    pageSize?: unknown;
  } = {}
): PaginatedResult<AlertCentreItem> & { countsByType: Record<string, number>; regions: string[] } {
  const nowMs = Date.now();
  const readSet = new Set(
    db.notifications
      .filter((n) => n.entityType === 'alert_centre_read' && n.readBy.includes(user.id))
      .map((n) => n.entityId)
  );
  const farmById = new Map(db.farms.map((f) => [f.id, f]));
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));

  const all: AlertCentreItem[] = [];

  for (const fm of db.farmers) {
    const itemType = fm.type === 'business' ? 'business' : 'farmer';
    const createdAt = fm.verifiedAt || new Date(nowMs - 2 * 3_600_000).toISOString();
    const wait = formatWaitDuration(createdAt, nowMs);
    const id = `${itemType}:${fm.id}`;
    all.push({
      id,
      type: itemType,
      title: fm.fullName,
      subtitle: `${itemType === 'business' ? 'Business' : 'Individual Farmer'} · ${fm.phone} · ${fm.email}`,
      region: fm.county || 'Unspecified',
      status: fm.verified ? 'verified' : 'awaiting_verification',
      createdAt,
      waitMinutes: wait.waitMinutes,
      waitLabel: wait.waitLabel,
      ageHours: wait.ageHours,
      entityId: fm.id,
      openTarget: { page: 'farm-verifications', id: fm.id },
      read: readSet.has(id),
    });
  }

  for (const f of db.farms) {
    const owner = farmerById.get(f.farmerId);
    const createdAt = f.createdAt || new Date(nowMs).toISOString();
    const wait = formatWaitDuration(createdAt, nowMs);
    const id = `farm:${f.id}`;
    all.push({
      id,
      type: 'farm',
      title: f.name,
      subtitle: `${f.herdNumber || 'Herd No. pending'} · Owner: ${owner?.fullName ?? '—'}`,
      region: f.county || 'Unspecified',
      status: f.status || (f.verified ? 'verified' : 'draft'),
      createdAt,
      waitMinutes: wait.waitMinutes,
      waitLabel: wait.waitLabel,
      ageHours: wait.ageHours,
      entityId: f.id,
      openTarget: { page: 'farm-detail', id: f.id },
      read: readSet.has(id),
    });
  }

  for (const a of db.animals) {
    const farm = farmById.get(a.farmId);
    const breed = breedById.get(a.breedId);
    const createdAt = a.createdAt || new Date(nowMs).toISOString();
    const wait = formatWaitDuration(createdAt, nowMs);
    const id = `animal:${a.id}`;
    all.push({
      id,
      type: 'animal',
      title: `${a.name} (${a.kNumber || a.tempRef || a.earTag})`,
      subtitle: `${breed?.name ?? 'Unknown'} · ${a.animalClass} · Farm: ${farm?.name ?? '—'}`,
      region: farm?.county || 'Unspecified',
      status: a.status,
      createdAt,
      waitMinutes: wait.waitMinutes,
      waitLabel: wait.waitLabel,
      ageHours: wait.ageHours,
      entityId: a.id,
      openTarget: { page: 'animal-detail', id: a.id },
      read: readSet.has(id),
    });
  }

  // Sort oldest pending first so longest-waiting submissions stand out, then newest
  all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const countsByType: Record<string, number> = {
    all: all.length,
    farm: all.filter((i) => i.type === 'farm').length,
    farmer: all.filter((i) => i.type === 'farmer').length,
    business: all.filter((i) => i.type === 'business').length,
    animal: all.filter((i) => i.type === 'animal').length,
  };
  const regions = [...new Set(all.map((i) => i.region).filter(Boolean))].sort();

  const typeFilter = (filters.type || 'all').toLowerCase();
  const regionFilter = (filters.region || '').trim();
  const ageFilter = (filters.age || 'all').toLowerCase();
  const q = (filters.search || '').trim().toLowerCase();

  const filtered = all.filter((item) => {
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;
    if (regionFilter && !matchesRegion(regionFilter, item.region)) return false;
    if (ageFilter === 'today' && item.ageHours > 24) return false;
    if (ageFilter === 'gt24h' && item.ageHours < 24) return false;
    if (ageFilter === 'gt3d' && item.ageHours < 72) return false;
    if (ageFilter === 'gt7d' && item.ageHours < 168) return false;
    if (q) {
      const hay = `${item.title} ${item.subtitle} ${item.region} ${item.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    ...paginate(filtered, filters.page, filters.pageSize ?? DEFAULT_PAGE_SIZE),
    countsByType,
    regions,
  };
}

/**
 * 2. Farm View & Server-side Search (herd number, name, owner, or county).
 */
export function queryFarmsServerSide(
  db: KlbaDatabase,
  filters: { q?: string; county?: string; status?: string; page?: unknown; pageSize?: unknown } = {}
) {
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));
  const animalCountByFarm = new Map<string, number>();
  const verifiedCountByFarm = new Map<string, number>();
  for (const a of db.animals) {
    animalCountByFarm.set(a.farmId, (animalCountByFarm.get(a.farmId) ?? 0) + 1);
    if (a.status === 'verified') {
      verifiedCountByFarm.set(a.farmId, (verifiedCountByFarm.get(a.farmId) ?? 0) + 1);
    }
  }

  const q = (filters.q || '').trim().toLowerCase();
  const county = (filters.county || '').trim().toLowerCase();
  const status = (filters.status || '').trim().toLowerCase();

  const rows = db.farms
    .map((farm) => {
      const owner = farmerById.get(farm.farmerId) ?? null;
      return {
        ...farm,
        ownerName: owner?.fullName ?? '—',
        ownerPhone: owner?.phone ?? '—',
        ownerEmail: owner?.email ?? '—',
        ownerType: owner?.type ?? 'individual',
        animalCount: animalCountByFarm.get(farm.id) ?? 0,
        verifiedAnimalCount: verifiedCountByFarm.get(farm.id) ?? 0,
      };
    })
    .filter((row) => {
      if (county && row.county.toLowerCase() !== county) return false;
      const effectiveStatus = row.status || (row.verified ? 'verified' : 'draft');
      if (status && effectiveStatus.toLowerCase() !== status) return false;
      if (q) {
        const hay = [
          row.herdNumber || '',
          row.name,
          row.ownerName,
          row.county,
          row.subCounty || '',
          row.ownerPhone,
          row.ownerEmail,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return paginate(rows, filters.page, filters.pageSize ?? DEFAULT_PAGE_SIZE);
}

/**
 * 3. Server-side multi-filter Animal Search (50 rows per page).
 */
export interface AnimalSearchFilters {
  q?: string;
  breedId?: string;
  animalClass?: string;
  sex?: string;
  species?: string;
  farmId?: string;
  county?: string;
  status?: string;
  year?: string;
  earTag?: string;
  kNumber?: string;
  regNumber?: string;
  page?: unknown;
  pageSize?: unknown;
}

export function queryAnimalsServerSide(db: KlbaDatabase, filters: AnimalSearchFilters = {}) {
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  const farmById = new Map(db.farms.map((f) => [f.id, f]));
  const farmerById = new Map(db.farmers.map((fm) => [fm.id, fm]));

  const q = (filters.q || '').trim().toLowerCase();
  const breedId = (filters.breedId || '').trim();
  const animalClass = (filters.animalClass || '').trim().toLowerCase();
  const sex = (filters.sex || '').trim().toLowerCase();
  const species = (filters.species || '').trim().toLowerCase();
  const farmId = (filters.farmId || '').trim();
  const county = (filters.county || '').trim().toLowerCase();
  const status = (filters.status || '').trim().toLowerCase();
  const year = (filters.year || '').trim();
  const earTag = (filters.earTag || '').trim().toLowerCase();
  const kNumber = (filters.kNumber || '').trim().toLowerCase();
  const regNumber = (filters.regNumber || '').trim().toLowerCase();

  const rows = db.animals
    .map((a) => {
      const breed = breedById.get(a.breedId);
      const farm = farmById.get(a.farmId);
      const farmer = farm ? farmerById.get(farm.farmerId) : undefined;
      const regYear = (a.verifiedAt || a.createdAt || '').slice(0, 4);
      return {
        ...a,
        breedName: breed?.name ?? 'Unknown',
        breedCode: breed?.code ?? '—',
        species: breed?.species ?? ('cattle' as BreedSpecies),
        breedPurpose: breed?.purpose ?? ('unknown' as BreedPurpose),
        farmName: farm?.name ?? '—',
        herdNumber: farm?.herdNumber ?? '—',
        county: farm?.county ?? '—',
        ownerName: a.currentOwnerName || farmer?.fullName || '—',
        regYear,
      };
    })
    .filter((row) => {
      if (breedId && row.breedId !== breedId) return false;
      if (animalClass && row.animalClass.toLowerCase() !== animalClass) return false;
      if (sex && row.sex.toLowerCase() !== sex) return false;
      if (species && row.species.toLowerCase() !== species) return false;
      if (farmId && row.farmId !== farmId) return false;
      if (county && row.county.toLowerCase() !== county) return false;
      if (status && row.status.toLowerCase() !== status) return false;
      if (year && row.regYear !== year) return false;
      if (earTag && !row.earTag.toLowerCase().includes(earTag)) return false;
      if (kNumber && !(row.kNumber || '').toLowerCase().includes(kNumber)) return false;
      if (regNumber && !(row.regNumber || '').toLowerCase().includes(regNumber)) return false;
      if (q) {
        const hay = [
          row.name,
          row.kNumber || '',
          row.regNumber || '',
          row.earTag,
          row.tempRef,
          row.breedName,
          row.farmName,
          row.herdNumber,
          row.county,
          row.ownerName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const years = [...new Set(db.animals.map((a) => (a.verifiedAt || a.createdAt || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
  const counties = [...new Set(db.farms.map((f) => f.county).filter(Boolean))].sort();

  return {
    ...paginate(rows, filters.page, filters.pageSize ?? DEFAULT_PAGE_SIZE),
    years,
    counties,
  };
}

/**
 * Exports a farm's animal list to Excel-friendly CSV (UTF-8 BOM + formula escaping).
 */
export function buildFarmAnimalsCsv(db: KlbaDatabase, farmId: string): { fileName: string; csv: string } {
  const farm = db.farms.find((f) => f.id === farmId);
  if (!farm) throw new Error('Farm not found.');
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  const animals = db.animals.filter((a) => a.farmId === farm.id);

  const headers = [
    'Herd Number',
    'K Number',
    'Breed Herd Book Number',
    'Animal Name',
    'Ear Tag',
    'Breed',
    'Species',
    'Sex',
    'Date of Birth',
    'Class',
    'Status',
    'Date Registered',
    'Current Owner',
  ];
  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const a of animals) {
    const breed = breedById.get(a.breedId);
    lines.push(
      [
        farm.herdNumber || '',
        a.kNumber || '',
        a.regNumber || '',
        a.name,
        a.earTag,
        breed?.name || '',
        breed?.species || '',
        a.sex,
        a.birthDate,
        a.animalClass,
        a.status,
        a.verifiedAt ? a.verifiedAt.slice(0, 10) : '',
        a.currentOwnerName || '',
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(',')
    );
  }
  const safeName = (farm.herdNumber || farm.name).replace(/[^a-zA-Z0-9_-]/g, '_');
  return { fileName: `Farm-Animals-${safeName}.csv`, csv: `\uFEFF${lines.join('\r\n')}` };
}

/**
 * 4. Breed totals across the whole database with filter for dairy or beef.
 */
export function computeBreedTotals(
  db: KlbaDatabase,
  purposeFilter: 'all' | 'dairy' | 'beef' | 'both' | 'unknown' = 'all'
) {
  const counts = new Map<string, { total: number; verified: number; pending: number }>();
  for (const a of db.animals) {
    const curr = counts.get(a.breedId) ?? { total: 0, verified: 0, pending: 0 };
    curr.total += 1;
    if (a.status === 'verified') curr.verified += 1;
    if (a.status === 'pending_verification') curr.pending += 1;
    counts.set(a.breedId, curr);
  }

  const rows = db.breeds
    .filter((b) => {
      if (purposeFilter === 'all') return true;
      if (purposeFilter === 'dairy') return b.purpose === 'dairy' || b.purpose === 'both';
      if (purposeFilter === 'beef') return b.purpose === 'beef' || b.purpose === 'both';
      return b.purpose === purposeFilter;
    })
    .map((b) => {
      const stat = counts.get(b.id) ?? { total: 0, verified: 0, pending: 0 };
      return {
        breedId: b.id,
        code: b.code,
        name: b.name,
        species: b.species,
        purpose: b.purpose,
        total: stat.total,
        verified: stat.verified,
        pending: stat.pending,
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  return {
    rows,
    totalAnimals: rows.reduce((s, r) => s + r.total, 0),
    totalVerified: rows.reduce((s, r) => s + r.verified, 0),
  };
}

/**
 * 5. Analytics: new farms & new animals per week/month/year with date range picker
 * and comparison with the exact same period last year, plus summary KPI cards.
 */
function bucketKey(dateStr: string, granularity: 'week' | 'month' | 'year'): string {
  const d = new Date(dateStr);
  if (!Number.isFinite(d.getTime())) return 'Unknown';
  const y = d.getUTCFullYear();
  if (granularity === 'year') return String(y);
  if (granularity === 'month') return `${y}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  // ISO week start (Monday)
  const day = d.getUTCDay() || 7;
  const mon = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate() - day + 1));
  return `${mon.getUTCFullYear()}-${String(mon.getUTCMonth() + 1).padStart(2, '0')}-${String(mon.getUTCDate()).padStart(2, '0')}`;
}

export function computeAnalytics(
  db: KlbaDatabase,
  options: {
    granularity?: 'week' | 'month' | 'year';
    dateFrom?: string;
    dateTo?: string;
  } = {}
) {
  const granularity = options.granularity ?? 'month';
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const defaultFrom = yearAgo.toISOString().slice(0, 10);

  const dateFrom = options.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(options.dateFrom) ? options.dateFrom : defaultFrom;
  const dateTo = options.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(options.dateTo) ? options.dateTo : defaultTo;

  const fromDate = new Date(`${dateFrom}T00:00:00.000Z`);
  const toDate = new Date(`${dateTo}T23:59:59.999Z`);
  const prevFrom = new Date(fromDate);
  prevFrom.setUTCFullYear(prevFrom.getUTCFullYear() - 1);
  const prevTo = new Date(toDate);
  prevTo.setUTCFullYear(prevTo.getUTCFullYear() - 1);

  const inRange = (iso: string | undefined, start: Date, end: Date) => {
    if (!iso) return false;
    const ms = new Date(iso).getTime();
    return Number.isFinite(ms) && ms >= start.getTime() && ms <= end.getTime();
  };

  // Current vs same period last year counts
  const currentFarms = db.farms.filter((f) => inRange(f.createdAt, fromDate, toDate));
  const prevFarms = db.farms.filter((f) => inRange(f.createdAt, prevFrom, prevTo));
  const currentAnimals = db.animals.filter((a) => inRange(a.createdAt, fromDate, toDate));
  const prevAnimals = db.animals.filter((a) => inRange(a.createdAt, prevFrom, prevTo));

  // Bucket series for current period (plus matched prior-year bucket)
  const farmBuckets = new Map<string, number>();
  const animalBuckets = new Map<string, number>();
  const prevFarmBuckets = new Map<string, number>();
  const prevAnimalBuckets = new Map<string, number>();

  for (const f of currentFarms) {
    const k = bucketKey(f.createdAt, granularity);
    farmBuckets.set(k, (farmBuckets.get(k) ?? 0) + 1);
  }
  for (const a of currentAnimals) {
    const k = bucketKey(a.createdAt, granularity);
    animalBuckets.set(k, (animalBuckets.get(k) ?? 0) + 1);
  }
  for (const f of prevFarms) {
    const shifted = new Date(f.createdAt);
    shifted.setUTCFullYear(shifted.getUTCFullYear() + 1);
    const k = bucketKey(shifted.toISOString(), granularity);
    prevFarmBuckets.set(k, (prevFarmBuckets.get(k) ?? 0) + 1);
  }
  for (const a of prevAnimals) {
    const shifted = new Date(a.createdAt);
    shifted.setUTCFullYear(shifted.getUTCFullYear() + 1);
    const k = bucketKey(shifted.toISOString(), granularity);
    prevAnimalBuckets.set(k, (prevAnimalBuckets.get(k) ?? 0) + 1);
  }

  const allKeys = [
    ...new Set([
      ...farmBuckets.keys(),
      ...animalBuckets.keys(),
      ...prevFarmBuckets.keys(),
      ...prevAnimalBuckets.keys(),
    ]),
  ].sort();

  const series = allKeys.map((period) => ({
    period,
    newFarms: farmBuckets.get(period) ?? 0,
    prevYearFarms: prevFarmBuckets.get(period) ?? 0,
    newAnimals: animalBuckets.get(period) ?? 0,
    prevYearAnimals: prevAnimalBuckets.get(period) ?? 0,
  }));

  // Average days to verify (across verified animals with createdAt + verifiedAt)
  const verifyDurationsDays: number[] = [];
  for (const a of db.animals) {
    if (a.status === 'verified' && a.verifiedAt && a.createdAt) {
      const diff = (new Date(a.verifiedAt).getTime() - new Date(a.createdAt).getTime()) / 86_400_000;
      if (Number.isFinite(diff) && diff >= 0) verifyDurationsDays.push(diff);
    }
  }
  const avgDaysToVerify =
    verifyDurationsDays.length > 0
      ? Math.round((verifyDurationsDays.reduce((s, d) => s + d, 0) / verifyDurationsDays.length) * 10) / 10
      : 0;

  return {
    granularity,
    dateFrom,
    dateTo,
    prevDateFrom: prevFrom.toISOString().slice(0, 10),
    prevDateTo: prevTo.toISOString().slice(0, 10),
    cards: {
      totalFarms: db.farms.length,
      totalAnimals: db.animals.length,
      awaitingVerification: db.animals.filter((a) => a.status === 'pending_verification').length,
      avgDaysToVerify,
    },
    comparison: {
      currentPeriodFarms: currentFarms.length,
      prevYearFarms: prevFarms.length,
      currentPeriodAnimals: currentAnimals.length,
      prevYearAnimals: prevAnimals.length,
    },
    series,
  };
}

/**
 * 6. 4-Generation Pedigree Tree + Offspring list + Dairy Performance chart data.
 */
export interface PedigreeNode {
  id: string;
  name: string;
  kNumber: string | null;
  regNumber: string | null;
  earTag: string;
  breedName: string;
  animalClass: AnimalClass;
  sex: Sex;
  status: string;
  generation: number; // 0 = subject, 1 = parents, 2 = grandparents, 3 = great-grandparents
  sire: PedigreeNode | null;
  dam: PedigreeNode | null;
}

export function buildPedigreeAndPerformance(db: KlbaDatabase, animalId: string) {
  const animalById = new Map(db.animals.map((a) => [a.id, a]));
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));

  const buildNode = (id: string | null, depth: number, visited: Set<string>): PedigreeNode | null => {
    if (!id || depth > 3 || visited.has(id)) return null;
    const a = animalById.get(id);
    if (!a) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(id);
    return {
      id: a.id,
      name: a.name,
      kNumber: a.kNumber,
      regNumber: a.regNumber,
      earTag: a.earTag,
      breedName: breedById.get(a.breedId)?.name ?? 'Unknown',
      animalClass: a.animalClass,
      sex: a.sex,
      status: a.status,
      generation: depth,
      sire: depth < 3 ? buildNode(a.sireId, depth + 1, nextVisited) : null,
      dam: depth < 3 ? buildNode(a.damId, depth + 1, nextVisited) : null,
    };
  };

  const subject = animalById.get(animalId);
  if (!subject) return null;

  const pedigree = buildNode(subject.id, 0, new Set());
  const offspring = db.animals
    .filter((a) => a.damId === subject.id || a.sireId === subject.id)
    .map((o) => ({
      id: o.id,
      name: o.name,
      kNumber: o.kNumber,
      earTag: o.earTag,
      sex: o.sex,
      birthDate: o.birthDate,
      animalClass: o.animalClass,
      status: o.status,
      breedName: breedById.get(o.breedId)?.name ?? 'Unknown',
    }));

  const isDairy = isDairyBreed(breedById.get(subject.breedId));
  const performanceSeries = isDairy
    ? db.milkEntries
        .filter((m) => m.animalId === subject.id)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({
          date: m.date,
          totalYield: m.totalYield,
          morningYield: m.morningYield,
          eveningYield: m.eveningYield,
          fatPercent: m.labResult?.fatPercent ?? null,
          proteinPercent: m.labResult?.proteinPercent ?? null,
          cellCount: m.labResult?.cellCount ?? null,
          verified: m.verified,
        }))
    : [];

  return {
    pedigree,
    offspring,
    isDairy,
    performanceSeries,
  };
}
