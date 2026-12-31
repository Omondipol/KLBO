import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Droplets,
  LayoutGrid,
  List,
  Search,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  EmptyState,
  SkeletonCard,
  type ToastItem,
} from '../ds/Primitives';
import { DataSaverToggle } from '../pwa/PWAInstallControls';
import { BreedVisualCard } from './BreedVisualCard';
import { foundationApi } from '../../lib/foundationApi';
import { appAssetUrl } from '../../lib/assets';
import { readCached, useDataSaver, writeCached } from '../../lib/offlineCache';
import {
  BREED_GRADING_SYSTEMS,
  getBreedVisualProfile,
  getGradingSystemForBreed,
  resolveGradingSystemKey,
} from '../../domain/breedGradingSystems';
import type {
  Breed,
  BreedGradingSystem,
  BreedPurpose,
  BreedSpecies,
  GradingSystemKey,
  LearnPage,
} from '../../domain/types';

const OVERVIEW_ID = 'lp-grading-overview';
const CACHE_KEY = 'klba-learn-bundle-v7';

interface LearnBundle {
  pages: LearnPage[];
  breeds: Breed[];
  gradingOverview?: LearnPage;
}

type PurposeFilter = 'all' | 'dairy' | 'both' | 'beef';
type DirectoryView = 'gallery' | 'table';

function getPurposeDisplay(purpose?: BreedPurpose, species?: BreedSpecies): string {
  if (species === 'pig') return 'Pork & Bacon (Non-Dairy)';
  if (species === 'chicken') return 'Meat & Eggs (Non-Dairy)';
  if (species === 'sheep') return 'Meat / Wool / Dual (Non-Dairy)';
  if (purpose === 'dairy') return 'Dairy';
  if (purpose === 'both') return 'Dual-Purpose';
  if (purpose === 'beef') return 'Beef';
  return 'Unclassified';
}

function formatSpecies(species?: BreedSpecies): string {
  if (!species) return 'Livestock';
  return species.charAt(0).toUpperCase() + species.slice(1);
}

function BreedSpecificLadder({
  system,
  breedName,
}: {
  system: BreedGradingSystem;
  breedName?: string;
}) {
  const stageCols =
    system.stages.length >= 5
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] pb-3">
        <div>
          <h3 className="text-[19px] font-bold text-[var(--text-primary)] tracking-tight">
            {breedName ? `${breedName} — ${system.name}` : system.name}
          </h3>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{system.registryBody}</p>
        </div>
        <span className="text-[12px] font-medium text-[#7B1113] tabular-nums">
          {system.stages.length} progression stages
        </span>
      </div>

      {/* Horizontal progression stages */}
      <div className={`grid ${stageCols} gap-3`}>
        {system.stages.map((stage, idx) => {
          const isTop = idx === system.stages.length - 1;
          return (
            <div
              key={stage.tier}
              className={`relative rounded-[10px] border p-3.5 flex flex-col gap-1.5 ${
                isTop
                  ? 'border-[#7B1113]/40 bg-[#FBF4F4]'
                  : 'border-[var(--line)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                <span>Stage {idx + 1}</span>
                <span className={isTop ? 'font-bold text-[#7B1113]' : 'font-semibold text-[var(--text-primary)]'}>
                  {stage.bloodFraction}
                </span>
              </div>
              <p className="text-[15px] font-bold text-[var(--text-primary)] leading-snug">
                {stage.tier}
              </p>
              <p className="text-[12px] font-semibold text-[#7B1113]">{stage.label}</p>
              <p className="text-[12.5px] leading-snug text-[var(--text-primary)] mt-1">
                {stage.rule}
              </p>
              <p className="text-[11.5px] text-[var(--text-muted)] mt-auto pt-2 border-t border-[var(--line)]">
                Gate: {stage.gate}
              </p>
            </div>
          );
        })}
      </div>

      {/* Notification Window + Traits + Disqualifiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
        <div className="space-y-1.5">
          <h4 className="text-[13px] font-bold text-[var(--text-primary)]">Notification &amp; Timing</h4>
          <p className="text-[13px] leading-relaxed text-[var(--text-muted)]">
            {system.notificationWindow}
          </p>
          <p className="text-[12.5px] leading-relaxed text-[var(--text-primary)] pt-1">
            {system.milkRecordingNote}
          </p>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-[13px] font-bold text-[var(--text-primary)]">What Inspectors Evaluate</h4>
          <ul className="space-y-1 text-[13px] text-[var(--text-muted)] leading-snug">
            {system.keyTraits.map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-[13px] font-bold text-[#7B1113]">Disqualifiers &amp; Watch-outs</h4>
          <ul className="space-y-1 text-[13px] text-[var(--text-muted)] leading-snug">
            {system.disqualifiers.map((d) => (
              <li key={d} className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Crossing rules matrix */}
      <div className="overflow-x-auto rounded-[10px] border border-[var(--line)]">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead>
            <tr className="bg-[var(--bg-zebra)] text-[var(--text-muted)] border-b border-[var(--line)]">
              <th className="py-2.5 px-3.5 font-semibold">Dam / Female Line</th>
              <th className="py-2.5 px-3.5 font-semibold">Sire / Male Line</th>
              <th className="py-2.5 px-3.5 font-semibold">Resulting Grade</th>
              <th className="py-2.5 px-3.5 font-semibold">Requirement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)] bg-[var(--bg-surface)]">
            {system.crossingRules.map((row) => (
              <tr key={`${row.dam}-${row.sire}`}>
                <td className="py-2.5 px-3.5 text-[var(--text-primary)] font-medium">{row.dam}</td>
                <td className="py-2.5 px-3.5 text-[var(--text-primary)] font-medium">{row.sire}</td>
                <td className="py-2.5 px-3.5 font-semibold text-[#7B1113]">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {row.result}
                  </span>
                </td>
                <td className="py-2.5 px-3.5 text-[var(--text-muted)]">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LearnPagesView({
  onNavigateHome,
  onShowToast,
}: {
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const initialCache = readCached<LearnBundle>(CACHE_KEY)?.data;
  const [pages, setPages] = useState<LearnPage[]>(() => initialCache?.pages ?? []);
  const [breeds, setBreeds] = useState<Breed[]>(() => initialCache?.breeds ?? []);
  const [gradingOverview, setGradingOverview] = useState<LearnPage | null>(
    () => initialCache?.gradingOverview ?? null
  );
  const [loading, setLoading] = useState(() => !initialCache);
  const [selectedId, setSelectedId] = useState<string>(OVERVIEW_ID);
  const [searchQuery, setSearchQuery] = useState('');
  const [purposeFilter, setPurposeFilter] = useState<PurposeFilter>('all');
  const [activeTrackKey, setActiveTrackKey] = useState<GradingSystemKey>('dairy_blood_fraction');
  const [directoryView, setDirectoryView] = useState<DirectoryView>('gallery');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [dataSaver] = useDataSaver();
  const gradingSystemsRef = useRef<HTMLElement | null>(null);
  const atlasRef = useRef<HTMLElement | null>(null);

  const scrollToSection = (ref: { current: HTMLElement | null }) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    let active = true;
    foundationApi
      .getLearnPages()
      .then((res) => {
        if (!active) return;
        const bundle: LearnBundle = {
          pages: res.pages ?? [],
          breeds: res.breeds ?? [],
          gradingOverview: res.gradingOverview,
        };
        setPages(bundle.pages);
        setBreeds(bundle.breeds);
        setGradingOverview(bundle.gradingOverview ?? null);
        writeCached(CACHE_KEY, bundle);

        setSelectedId((prev) => {
          if (prev === OVERVIEW_ID) return OVERVIEW_ID;
          if (prev && bundle.pages.some((p) => p.id === prev)) return prev;
          return OVERVIEW_ID;
        });
      })
      .catch((err) => {
        if (!active) return;
        if (!readCached(CACHE_KEY)) {
          onShowToast('error', err instanceof Error ? err.message : 'Could not load Learn pages.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onShowToast]);

  const enrichedBreeds = useMemo(() => {
    const source: Breed[] =
      breeds.length > 0
        ? breeds
        : pages.map((p) => ({
            id: p.breedId,
            code: p.breedCode ?? '—',
            name: p.breedName,
            species: p.species ?? 'cattle',
            purpose: p.purpose ?? 'unknown',
            gradingGroup: p.breedName.toUpperCase(),
            description: p.summary,
          }));

    return source.map((b) => {
      const page = pages.find(
        (p) => p.breedId === b.id || p.breedName.toLowerCase() === b.name.toLowerCase()
      );
      const systemKey = page?.gradingSystemKey ?? resolveGradingSystemKey(b);
      const system = page?.gradingSystem ?? getGradingSystemForBreed(b);
      const visual = page?.visualProfile ?? getBreedVisualProfile(b);
      const milkEligible = Boolean(page?.milkEligible ?? (b.purpose === 'dairy' || b.purpose === 'both'));
      return {
        breed: b,
        page,
        systemKey,
        system,
        visual,
        milkEligible,
      };
    });
  }, [breeds, pages]);

  const purposeCounts = useMemo(
    () => ({
      all: enrichedBreeds.length,
      dairy: enrichedBreeds.filter((x) => x.breed.purpose === 'dairy').length,
      both: enrichedBreeds.filter((x) => x.breed.purpose === 'both').length,
      beef: enrichedBreeds.filter((x) => x.breed.purpose === 'beef').length,
    }),
    [enrichedBreeds]
  );

  const photoCount = useMemo(
    () => enrichedBreeds.filter((x) => Boolean(x.visual.photoUrl || x.page?.imageUrl)).length,
    [enrichedBreeds]
  );

  const systemList = useMemo(() => Object.values(BREED_GRADING_SYSTEMS), []);

  const breedsByTrack = useMemo(() => {
    const map = new Map<GradingSystemKey, typeof enrichedBreeds>();
    for (const item of enrichedBreeds) {
      const list = map.get(item.systemKey) ?? [];
      list.push(item);
      map.set(item.systemKey, list);
    }
    return map;
  }, [enrichedBreeds]);

  const filteredBreeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedBreeds.filter((item) => {
      if (purposeFilter !== 'all' && item.breed.purpose !== purposeFilter) return false;
      if (!q) return true;
      return (
        item.breed.name.toLowerCase().includes(q) ||
        item.breed.code.toLowerCase().includes(q) ||
        item.breed.species.toLowerCase().includes(q) ||
        item.system.name.toLowerCase().includes(q) ||
        item.system.shortLabel.toLowerCase().includes(q) ||
        getPurposeDisplay(item.breed.purpose, item.breed.species).toLowerCase().includes(q) ||
        item.visual.origin.toLowerCase().includes(q)
      );
    });
  }, [enrichedBreeds, purposeFilter, searchQuery]);

  const selectedBreedEntry = useMemo(
    () => (selectedId === OVERVIEW_ID ? null : enrichedBreeds.find((x) => x.page?.id === selectedId) ?? null),
    [selectedId, enrichedBreeds]
  );

  const activeSystem = BREED_GRADING_SYSTEMS[activeTrackKey];
  const activeSystemBreeds = breedsByTrack.get(activeTrackKey) ?? [];

  const handleDownloadPdf = async (page: LearnPage) => {
    setDownloadingId(page.id);
    try {
      const label = page.id === OVERVIEW_ID ? 'Official-Grading-and-Breeds' : page.breedName;
      await foundationApi.downloadLearnPdf(page.id, label);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading && enrichedBreeds.length === 0) return <SkeletonCard />;

  if (!gradingOverview && enrichedBreeds.length === 0) {
    return (
      <EmptyState
        message="No breed learning guides are available yet."
        actionLabel="Back home"
        onAction={onNavigateHome}
      />
    );
  }

  /* ────────────────────────────────────────────────────────────────────────── */
  /* INDIVIDUAL BREED DETAIL VIEW                                               */
  /* ────────────────────────────────────────────────────────────────────────── */
  if (selectedBreedEntry && selectedBreedEntry.page) {
    const { breed, page, system, visual, milkEligible } = selectedBreedEntry;
    const purposeLabel = getPurposeDisplay(breed.purpose, breed.species);

    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: 'Home', onClick: onNavigateHome },
                { label: 'Learn Atlas', onClick: () => setSelectedId(OVERVIEW_ID) },
                { label: breed.name },
              ]}
            />
            <button
              type="button"
              onClick={() => setSelectedId(OVERVIEW_ID)}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7B1113] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to all {purposeCounts.all} breeds &amp; grading systems
            </button>
          </div>
          <div className="flex items-center gap-3">
            <DataSaverToggle />
            <Button
              variant="primary"
              disabled={downloadingId === page.id}
              onClick={() => void handleDownloadPdf(page)}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {downloadingId === page.id ? 'Preparing PDF...' : 'Download PDF guide'}
            </Button>
          </div>
        </div>

        {/* 2-Column Editorial Breed Spotlight */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 items-stretch pb-6 border-b border-[var(--line)]">
          <BreedVisualCard
            breedName={breed.name}
            breedCode={breed.code}
            photoUrl={page.imageUrl}
            visualProfile={visual}
            dataSaver={dataSaver}
            size="hero"
          />

          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--text-muted)]">
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {breed.code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatSpecies(breed.species)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[var(--text-primary)]">{purposeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className={milkEligible ? 'text-sky-800 font-semibold' : ''}>
                  {milkEligible ? 'Milk recording eligible' : 'Non-dairy (excluded from milk recording)'}
                </span>
              </div>

              <h1 className="text-[30px] sm:text-[34px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
                {breed.name}
              </h1>

              <p className="text-[15px] leading-relaxed text-[var(--text-primary)] max-w-[65ch]">
                {page.summary}
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-[var(--line)] text-[13px]">
              <div>
                <dt className="text-[var(--text-muted)]">Origin &amp; Lineage</dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-0.5">{visual.origin}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Official Grading Track</dt>
                <dd className="font-semibold text-[#7B1113] mt-0.5">{system.name}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-muted)]">Key Field Identification Markings</dt>
                <dd className="text-[var(--text-primary)] mt-0.5 flex items-center gap-2">
                  <span className="inline-flex items-center shrink-0" aria-hidden="true">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-black/15"
                      style={{ backgroundColor: visual.coatPrimary }}
                    />
                    {visual.coatSecondary && (
                      <span
                        className="w-3.5 h-3.5 -ml-1 rounded-sm border border-black/15"
                        style={{ backgroundColor: visual.coatSecondary }}
                      />
                    )}
                  </span>
                  <span>{visual.keyMarkings}</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Breed-Specific Grading Ladder */}
        <section className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <BreedSpecificLadder system={system} breedName={breed.name} />
        </section>

        {/* Verification Steps & Inspector Checklist */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-2">
          <div className="space-y-2.5 border-t border-[var(--line)] pt-5">
            <h3 className="text-[18px] font-bold text-[#7B1113]">What Happens at Verification</h3>
            <div className="text-[14px] leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
              {page.verificationSteps}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--line)] pt-5">
            <h3 className="text-[18px] font-bold text-[#7B1113]">What Inspectors Look At</h3>
            <div className="text-[14px] leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
              {page.inspectorChecklist}
            </div>
          </div>
        </section>

        {/* Related breeds under the same grading system */}
        {(breedsByTrack.get(system.key)?.length ?? 0) > 1 && (
          <section className="space-y-4 border-t border-[var(--line)] pt-6">
            <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
              Other Breeds Using {system.shortLabel}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(breedsByTrack.get(system.key) ?? [])
                .filter((x) => x.breed.id !== breed.id)
                .map((item) => (
                  <button
                    key={item.breed.id}
                    type="button"
                    onClick={() => item.page && setSelectedId(item.page.id)}
                    className="group text-left rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] p-3 hover:border-[#7B1113] transition-colors flex flex-col gap-2.5"
                  >
                    <BreedVisualCard
                      breedName={item.breed.name}
                      breedCode={item.breed.code}
                      photoUrl={item.page?.imageUrl}
                      visualProfile={item.visual}
                      dataSaver={dataSaver}
                    />
                    <div>
                      <p className="font-bold text-[15px] text-[var(--text-primary)] group-hover:text-[#7B1113] transition-colors">
                        {item.breed.name}
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        {getPurposeDisplay(item.breed.purpose, item.breed.species)} · {item.visual.origin}
                      </p>
                    </div>
                  </button>
                ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  /* ────────────────────────────────────────────────────────────────────────── */
  /* FLAGSHIP LEARN OVERVIEW — BREED ATLAS & 11 GRADING SYSTEMS                 */
  /* ────────────────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-10">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs
          items={[
            { label: 'Home', onClick: onNavigateHome },
            { label: 'Learn' },
          ]}
        />
        <div className="flex items-center gap-3">
          <DataSaverToggle />
          {gradingOverview && (
            <Button
              variant="secondary"
              disabled={downloadingId === gradingOverview.id}
              onClick={() => void handleDownloadPdf(gradingOverview)}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {downloadingId === gradingOverview.id ? 'Preparing PDF...' : 'Download overview PDF'}
            </Button>
          )}
        </div>
      </div>

      {/* Editorial Hero Split + Authentic 3-Photo Field Mosaic */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 items-stretch">
        <div className="flex flex-col justify-center gap-4">
          <p className="text-[12.5px] font-semibold text-[#7B1113] tracking-wide">
            Kenya Stud Book · KLBA · KAGRC · KALRO Standards
          </p>
          <h1 className="text-[32px] sm:text-[40px] font-bold leading-[1.12] tracking-tight text-[var(--text-primary)] max-w-[18ch]">
            Official Livestock Breeds &amp; Grading Atlas
          </h1>
          <p className="text-[15.5px] leading-relaxed text-[var(--text-muted)] max-w-[58ch]">
            Every breed type follows its own official registration track — from dairy blood-fraction
            recording and Boran 30-day birth deadlines to composite 3/8 : 5/8 ratios, goat flock
            registers, swine litter ear-notching, and poultry strain certification.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => scrollToSection(atlasRef)}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-5 min-h-[44px] text-[14px] font-bold bg-[var(--green-700)] text-white hover:bg-[var(--green-700-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse all {purposeCounts.all} breeds
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(gradingSystemsRef)}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-5 min-h-[44px] text-[14px] font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--line)] hover:border-[#7B1113] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compare {systemList.length} grading systems
            </button>
          </div>
        </div>

        {/* 3-Photo Editorial Livestock Showcase */}
        <div className="grid grid-cols-2 grid-rows-2 gap-3 min-h-[260px]">
          <div className="col-span-1 row-span-2 relative rounded-[12px] overflow-hidden bg-[var(--bg-zebra)]">
            {!dataSaver ? (
              <img
                src={appAssetUrl('/assets/learn/ayrshire.jpg')}
                alt="Purebred Ayrshire dairy cow on Kenyan highland pasture near Mount Kenya"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-4 text-center text-[13px] text-[var(--text-muted)]">
                Ayrshire · Dairy
              </div>
            )}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute bottom-2.5 left-3 text-[12px] font-semibold text-white">
              Dairy · Highland Pasture
            </span>
          </div>
          <div className="relative rounded-[12px] overflow-hidden bg-[var(--bg-zebra)]">
            {!dataSaver ? (
              <img
                src={appAssetUrl('/assets/learn/sahiwal.jpg')}
                alt="Purebred Kenyan Sahiwal dual-purpose cow on savanna pasture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-3 text-[12px] text-[var(--text-muted)]">
                Sahiwal · Dual
              </div>
            )}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute bottom-2 left-3 text-[12px] font-semibold text-white">
              Sahiwal · Dual-Purpose
            </span>
          </div>
          <div className="relative rounded-[12px] overflow-hidden bg-[var(--bg-zebra)]">
            {!dataSaver ? (
              <img
                src={appAssetUrl('/assets/learn/angus.jpg')}
                alt="Purebred Black Aberdeen Angus beef bull"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-3 text-[12px] text-[var(--text-muted)]">
                Angus · Beef
              </div>
            )}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute bottom-2 left-3 text-[12px] font-semibold text-white">
              Angus · Beef Sire
            </span>
          </div>
        </div>
      </section>

      {/* Quiet Quantitative Strip (Full-Width Row Below Hero) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-5 border-y border-[var(--line)]">
        <div>
          <p className="text-[28px] font-bold text-[var(--text-primary)] tabular-nums leading-none">
            {purposeCounts.all}
          </p>
          <p className="text-[13px] text-[var(--text-muted)] mt-1.5">Officially classified breeds</p>
        </div>
        <div>
          <p className="text-[28px] font-bold text-[#7B1113] tabular-nums leading-none">
            {systemList.length}
          </p>
          <p className="text-[13px] text-[var(--text-muted)] mt-1.5">Breed-specific grading systems</p>
        </div>
        <div>
          <p className="text-[28px] font-bold text-[var(--text-primary)] tabular-nums leading-none">
            {photoCount} / {purposeCounts.all}
          </p>
          <p className="text-[13px] text-[var(--text-muted)] mt-1.5">Real breed photographs</p>
        </div>
        <div>
          <p className="text-[28px] font-bold text-[var(--text-primary)] tabular-nums leading-none">
            {purposeCounts.dairy + purposeCounts.both}
          </p>
          <p className="text-[13px] text-[var(--text-muted)] mt-1.5">Milk-recording eligible breeds</p>
        </div>
      </section>

      {/* Interactive Breed-Specific Grading Systems Comparator */}
      <section ref={gradingSystemsRef} className="space-y-5 scroll-mt-6">
        <div className="space-y-1">
          <h2 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Compare Grading Systems by Breed Type
          </h2>
          <p className="text-[14px] text-[var(--text-muted)] max-w-[70ch]">
            Different species and breed societies apply distinct blood-fraction ladders, notification
            deadlines, disqualifiers, and milk/carcass rules. Select a track below to inspect it.
          </p>
        </div>

        {/* Clean scrollable track selector */}
        <div
          className="flex flex-wrap gap-1.5 p-1.5 rounded-[12px] bg-[var(--bg-zebra)] border border-[var(--line)]"
          role="tablist"
          aria-label="Grading system tracks"
        >
          {systemList.map((sys) => {
            const active = sys.key === activeTrackKey;
            const count = breedsByTrack.get(sys.key)?.length ?? 0;
            return (
              <button
                key={sys.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTrackKey(sys.key)}
                className={`px-3 min-h-[38px] rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[#7B1113] shadow-sm border border-[#7B1113]/25'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sys.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
          <BreedSpecificLadder system={activeSystem} />

          {activeSystemBreeds.length > 0 && (
            <div className="pt-4 border-t border-[var(--line)] space-y-2.5">
              <p className="text-[12.5px] font-semibold text-[var(--text-muted)]">
                Breeds governed by this grading system — tap any breed to open its full guide:
              </p>
              <div className="flex flex-wrap gap-2">
                {activeSystemBreeds.map((item) => (
                  <button
                    key={item.breed.id}
                    type="button"
                    onClick={() => item.page && setSelectedId(item.page.id)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] text-[13px] font-semibold text-[var(--text-primary)] hover:border-[#7B1113] hover:text-[#7B1113] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {item.breed.code}
                    </span>
                    <span>{item.breed.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Visual Breed Identification Atlas (All 26 Breeds) */}
      <section ref={atlasRef} className="space-y-5 scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="space-y-1">
            <h2 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
              Visual Breed Identification Atlas ({filteredBreeds.length})
            </h2>
            <p className="text-[14px] text-[var(--text-muted)]">
              Every breed features its own real field photograph for instant farmer identification.
              Click any breed to open its grading rules, verification flow, and inspector checklist.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-zebra)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setDirectoryView('gallery')}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-md text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                directoryView === 'gallery'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              Gallery
            </button>
            <button
              type="button"
              onClick={() => setDirectoryView('table')}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-md text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                directoryView === 'table'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              Table
            </button>
          </div>
        </div>

        {/* Search + Purpose Segmented Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[320px]">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search breed, code, species, or grading rule..."
              aria-label="Search breeds"
              className="w-full min-h-[42px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-9 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--green-700)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-zebra)] border border-[var(--line)]"
            role="group"
            aria-label="Filter breeds by purpose"
          >
            {(
              [
                { key: 'all', label: `All (${purposeCounts.all})` },
                { key: 'dairy', label: `Dairy (${purposeCounts.dairy})` },
                { key: 'both', label: `Dual-Purpose (${purposeCounts.both})` },
                { key: 'beef', label: `Beef & Non-Dairy (${purposeCounts.beef})` },
              ] as Array<{ key: PurposeFilter; label: string }>
            ).map((tab) => {
              const active = purposeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setPurposeFilter(tab.key)}
                  className={`px-3 min-h-[36px] rounded-md text-[12.5px] font-semibold whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[#7B1113] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredBreeds.length === 0 ? (
          <EmptyState
            message={`No breeds match "${searchQuery}".`}
            actionLabel="Clear filters"
            onAction={() => {
              setSearchQuery('');
              setPurposeFilter('all');
            }}
          />
        ) : directoryView === 'gallery' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredBreeds.map(({ breed, page, system, visual, milkEligible }) => (
              <button
                key={breed.id}
                type="button"
                onClick={() => page && setSelectedId(page.id)}
                className="group text-left rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] p-3.5 hover:border-[#7B1113] transition-colors flex flex-col gap-3 h-full"
              >
                <BreedVisualCard
                  breedName={breed.name}
                  breedCode={breed.code}
                  photoUrl={page?.imageUrl}
                  visualProfile={visual}
                  dataSaver={dataSaver}
                />

                <div className="flex flex-col flex-1 gap-1.5 px-0.5">
                  <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {getPurposeDisplay(breed.purpose, breed.species)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSpecies(breed.species)}</span>
                    {milkEligible && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-sky-800 font-medium">
                          <Droplets className="w-3 h-3" aria-hidden="true" />
                          Milk
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="text-[18px] font-bold text-[var(--text-primary)] group-hover:text-[#7B1113] transition-colors leading-snug">
                    {breed.name}
                  </h3>

                  <p className="text-[13px] text-[var(--text-muted)] leading-snug line-clamp-2">
                    {visual.keyMarkings}
                  </p>

                  <div className="mt-auto pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-[#7B1113] truncate">{system.shortLabel}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] shrink-0">
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      Guide
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)]">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="bg-[var(--bg-zebra)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <th className="py-2.5 px-3.5 font-semibold">Code</th>
                  <th className="py-2.5 px-3.5 font-semibold">Breed</th>
                  <th className="py-2.5 px-3.5 font-semibold">Species</th>
                  <th className="py-2.5 px-3.5 font-semibold">Official Purpose</th>
                  <th className="py-2.5 px-3.5 font-semibold">Grading System</th>
                  <th className="py-2.5 px-3.5 font-semibold">Milk Recording</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredBreeds.map(({ breed, page, system, visual, milkEligible }) => (
                  <tr
                    key={breed.id}
                    onClick={() => page && setSelectedId(page.id)}
                    className="cursor-pointer hover:bg-[var(--bg-zebra)] transition-colors"
                  >
                    <td className="py-2.5 px-3.5 font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                      {breed.code}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-sm border border-black/15 shrink-0"
                          style={{
                            background: visual.coatSecondary
                              ? `linear-gradient(135deg, ${visual.coatPrimary} 55%, ${visual.coatSecondary} 55%)`
                              : visual.coatPrimary,
                          }}
                        />
                        <span className="font-bold text-[#7B1113]">{breed.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 text-[var(--text-primary)]">
                      {formatSpecies(breed.species)}
                    </td>
                    <td className="py-2.5 px-3.5 text-[var(--text-primary)]">
                      {getPurposeDisplay(breed.purpose, breed.species)}
                    </td>
                    <td className="py-2.5 px-3.5 text-[var(--text-muted)]">{system.name}</td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {milkEligible ? (
                        <span className="inline-flex items-center gap-1 text-sky-800 font-semibold">
                          <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                          Eligible
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">Not eligible</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
