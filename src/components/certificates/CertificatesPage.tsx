import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  Lock,
  Milk,
  Printer,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  StatusChip,
} from '../ds/Primitives';
import {
  foundationApi,
  type ApiError,
} from '../../lib/foundationApi';
import type { BreedPurpose, Certificate, User } from '../../domain/types';
import {
  getAllCertificateThemes,
  getBreedSocietyTheme,
  getSocietyCategoryLabel,
  type BreedSocietyTheme,
  type SocietyCategory,
} from '../../domain/breedSocieties';
import {
  buildSampleTemplateData,
  CertificateTemplateCard,
  certificateToTemplateData,
  type CertificateTemplateData,
} from './CertificateTemplateCard';

type EnrichedCertificate = Certificate & {
  farmerUnlocked: boolean;
  breedPurpose: BreedPurpose | 'dual';
  farmName: string;
  county: string;
  animalStatus: string;
  birthWeightKg?: number | null;
  colourMarkings?: string;
  pedigree?: import('../../domain/breedSocieties').CertPedigreeTree;
  lactationDetails?: import('../../domain/breedSocieties').CertLactationDetails;
};

interface CertificatesPageProps {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenAnimal: (animalId: string) => void;
  onShowToast: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function CertificatesPage({
  currentUser,
  onNavigateHome,
  onOpenAnimal,
  onShowToast,
}: CertificatesPageProps) {
  const isFarmer = currentUser.role === 'farmer';
  const [activeTab, setActiveTab] = useState<'issued' | 'templates'>('issued');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [certificates, setCertificates] = useState<EnrichedCertificate[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    registration: 0,
    lactation: 0,
    unlocked: 0,
    locked: 0,
  });

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'dairy' | 'beef' | 'dual' | 'lactation'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [templateFilter, setTemplateFilter] = useState<'all' | SocietyCategory>('all');

  // Viewer Modal state
  const [viewerCert, setViewerCert] = useState<EnrichedCertificate | null>(null);
  const [viewerData, setViewerData] = useState<CertificateTemplateData | null>(null);
  const [viewerTheme, setViewerTheme] = useState<BreedSocietyTheme | undefined>(undefined);
  const [viewerZoom, setViewerZoom] = useState<number>(1);
  const [pdfBusyKey, setPdfBusyKey] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const scrollCanvasRef = useRef<HTMLDivElement | null>(null);

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await foundationApi.listCertificates({
        q: search.trim() || undefined,
        purpose: categoryFilter,
        status: statusFilter,
      });
      setCertificates(res.certificates);
      setSummary(res.summary);
    } catch (err) {
      const e = err as ApiError;
      setError(e.message || 'Could not load certificates.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCertificates();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadCertificates]);

  const allThemes = useMemo(() => getAllCertificateThemes(), []);
  const filteredThemes = useMemo(() => {
    if (templateFilter === 'all') return allThemes;
    return allThemes.filter((t) => t.category === templateFilter);
  }, [allThemes, templateFilter]);

  const unlockedCerts = useMemo(
    () => (isFarmer ? certificates.filter((c) => c.farmerUnlocked) : certificates),
    [certificates, isFarmer]
  );

  const handleOpenCertViewer = (cert: EnrichedCertificate) => {
    if (isFarmer && !cert.farmerUnlocked) {
      onShowToast(
        'info',
        'This animal is verified. Complete registration payment to unlock viewing, printing, and download.'
      );
      return;
    }
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setViewerCert(cert);
    setViewerData(certificateToTemplateData(cert));
    setViewerTheme(getBreedSocietyTheme(cert.snapshotBreedName, cert.type));
    setViewerZoom(1);
  };

  const handleOpenTemplatePreview = (theme: BreedSocietyTheme) => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setViewerCert(null);
    setViewerData(buildSampleTemplateData(theme));
    setViewerTheme(theme);
    setViewerZoom(1);
  };

  const handleCloseViewer = useCallback(() => {
    setViewerCert(null);
    setViewerData(null);
    setViewerTheme(undefined);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener) {
      window.requestAnimationFrame(() => opener.focus());
    }
  }, []);

  const currentViewerIndex = useMemo(() => {
    if (!viewerData) return -1;
    if (viewerCert) {
      return unlockedCerts.findIndex((c) => c.id === viewerCert.id);
    }
    if (viewerTheme) {
      return filteredThemes.findIndex((t) => t.id === viewerTheme.id);
    }
    return -1;
  }, [viewerData, viewerCert, viewerTheme, unlockedCerts, filteredThemes]);

  const viewerListCount = viewerCert ? unlockedCerts.length : viewerTheme ? filteredThemes.length : 0;

  const handleStepViewer = useCallback(
    (delta: -1 | 1) => {
      if (currentViewerIndex < 0 || viewerListCount < 2) return;
      const nextIdx = (currentViewerIndex + delta + viewerListCount) % viewerListCount;
      if (viewerCert) {
        const nextCert = unlockedCerts[nextIdx];
        if (!nextCert) return;
        setViewerCert(nextCert);
        setViewerData(certificateToTemplateData(nextCert));
        setViewerTheme(getBreedSocietyTheme(nextCert.snapshotBreedName, nextCert.type));
      } else {
        const nextTheme = filteredThemes[nextIdx];
        if (!nextTheme) return;
        setViewerData(buildSampleTemplateData(nextTheme));
        setViewerTheme(nextTheme);
      }
      if (scrollCanvasRef.current) {
        scrollCanvasRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [currentViewerIndex, viewerListCount, viewerCert, unlockedCerts, filteredThemes]
  );

  useEffect(() => {
    if (!viewerData) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(() => closeBtnRef.current?.focus());

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseViewer();
      } else if (e.key === 'ArrowLeft') {
        handleStepViewer(-1);
      } else if (e.key === 'ArrowRight') {
        handleStepViewer(1);
      } else if (e.key === '+' || e.key === '=') {
        setViewerZoom((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        setViewerZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        setViewerZoom(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [viewerData, handleCloseViewer, handleStepViewer]);

  const handlePdfAction = async (cert: EnrichedCertificate, mode: 'download' | 'print') => {
    if (isFarmer && !cert.farmerUnlocked) {
      onShowToast('info', 'Verified, awaiting payment. Pay the registration invoice to unlock this PDF.');
      return;
    }
    const key = `${cert.id}:${mode}`;
    setPdfBusyKey(key);
    try {
      await foundationApi.downloadCertificatePdf(
        cert.id,
        `${cert.certNumber}-v${cert.version}.pdf`,
        mode
      );
      onShowToast(
        'success',
        mode === 'print'
          ? `Prepared ${cert.certNumber} for printing.`
          : `Downloaded ${cert.certNumber}-v${cert.version}.pdf.`
      );
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Certificate PDF failed.');
    } finally {
      setPdfBusyKey(null);
    }
  };

  const handleBrowserPrintPreview = () => {
    document.body.classList.add('klba-cert-print-active');
    const cleanup = () => {
      document.body.classList.remove('klba-cert-print-active');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Certificates' },
          ]}
        />
        <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="klba-page-title">Certificates &amp; Society Templates</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
              {isFarmer
                ? 'View, print, and download official registration and DRSK lactation certificates for your verified animals, styled for each Kenyan breeding society.'
                : 'Access, inspect, print, and download official Kenyan breeding society registration certificates and DRSK lactation certificates for all verified animals.'}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('issued')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'issued'
                  ? 'bg-[#3E7D1F] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              Issued Certificates ({summary.active})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'templates'
                  ? 'bg-[#3E7D1F] text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Society Templates ({allThemes.length})
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="no-print grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Active Certificates</span>
            <CheckCircle2 className="h-4 w-4 text-[#3E7D1F]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {summary.active}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Registration Certs</span>
            <Award className="h-4 w-4 text-[#7B1113]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {summary.registration}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">DRSK Lactation</span>
            <Milk className="h-4 w-4 text-[#0F3A68]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {summary.lactation}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {isFarmer ? 'Awaiting Payment' : 'Society Templates'}
            </span>
            {isFarmer ? (
              <Lock className="h-4 w-4 text-[#945600]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#C49A3A]" />
            )}
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {isFarmer ? summary.locked : allThemes.length}
          </p>
        </Card>
      </div>

      {/* TAB 1: ISSUED CERTIFICATES */}
      {activeTab === 'issued' && (
        <div className="no-print space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by animal name, K No., Reg No., ear tag, breed, or cert no..."
                  className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#3E7D1F] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', 'All'],
                    ['dairy', 'Dairy'],
                    ['beef', 'Beef'],
                    ['dual', 'Dual-Purpose'],
                    ['lactation', 'Lactation'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategoryFilter(key)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      categoryFilter === key
                        ? 'border-[#3E7D1F] bg-[#3E7D1F] text-white'
                        : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[#3E7D1F]/50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))}
                  className="rounded-md border border-[var(--line)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {statusFilter === 'active' ? 'Showing Active' : 'Showing All Versions'}
                </button>
              </div>
            </div>
          </Card>

          {error && (
            <Card className="border-[#E5B2B3] bg-[#FBEAEA] p-4 text-sm text-[#7B1113]">
              {error}
            </Card>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="klba-skeleton h-52 rounded-xl" />
              ))}
            </div>
          ) : certificates.length === 0 ? (
            <Card className="p-10 text-center">
              <Award className="mx-auto h-10 w-10 text-[var(--text-muted)] opacity-60" />
              <p className="mt-3 text-base font-bold text-[var(--text-primary)]">
                No certificates match your current filter
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {isFarmer
                  ? 'Certificates are generated automatically once KLBA verifies your animals. Browse the Society Templates tab to preview every Kenyan breed design.'
                  : 'Try clearing the search or filter, or verify pending animals to generate their society-branded certificates.'}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  Reset filters
                </Button>
                <Button variant="primary" onClick={() => setActiveTab('templates')}>
                  Explore society templates
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {certificates.map((cert) => {
                const theme = getBreedSocietyTheme(cert.snapshotBreedName, cert.type);
                const locked = isFarmer && !cert.farmerUnlocked;
                const previewData = certificateToTemplateData(cert);

                return (
                  <Card
                    key={cert.id}
                    className="flex flex-col justify-between gap-3 p-4 transition-shadow hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                            {cert.certNumber}
                          </span>
                          <p className="truncate text-[11px] text-[var(--text-muted)]">
                            {cert.type === 'lactation'
                              ? 'DRSK Official Lactation Certificate'
                              : theme.societyName}
                          </p>
                        </div>
                        {locked ? (
                          <StatusChip status="pending" label="Awaiting payment" />
                        ) : (
                          <StatusChip
                            status={cert.status === 'active' ? 'verified' : 'locked'}
                            label={`${cert.status === 'active' ? 'Active' : 'Superseded'} · v${cert.version}`}
                          />
                        )}
                      </div>

                      <div
                        className={
                          locked
                            ? 'opacity-65 grayscale-[30%] rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7D1F] focus-visible:ring-offset-2'
                            : 'cursor-pointer rounded-xs transition-transform duration-150 hover:-translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7D1F] focus-visible:ring-offset-2'
                        }
                        onClick={() => handleOpenCertViewer(cert)}
                        role="button"
                        tabIndex={0}
                        aria-label={
                          locked
                            ? `${cert.snapshotAnimalName} certificate awaiting payment`
                            : `Preview certificate ${cert.certNumber} for ${cert.snapshotAnimalName}`
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenCertViewer(cert);
                          }
                        }}
                      >
                        <CertificateTemplateCard data={previewData} themeOverride={theme} compact />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span className="truncate">
                          <strong className="text-[var(--text-primary)]">{cert.snapshotBreedName}</strong>
                          {cert.farmName ? ` · ${cert.farmName}` : ''}
                        </span>
                        <span className="shrink-0 font-mono text-[11px]">
                          {new Date(cert.issuedAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                      {locked ? (
                        <div className="flex w-full items-center justify-between gap-2 text-xs text-[#945600]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Lock className="h-3.5 w-3.5" />
                            Pay invoice to unlock certificate
                          </span>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onOpenAnimal(cert.animalId)}
                          >
                            View animal
                          </Button>
                        </div>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleOpenCertViewer(cert)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={pdfBusyKey === `${cert.id}:print`}
                            onClick={() => void handlePdfAction(cert, 'print')}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            {pdfBusyKey === `${cert.id}:print` ? 'Preparing...' : 'Print'}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={pdfBusyKey === `${cert.id}:download`}
                            onClick={() => void handlePdfAction(cert, 'download')}
                          >
                            <Download className="h-3.5 w-3.5" />
                            {pdfBusyKey === `${cert.id}:download` ? 'Saving...' : 'PDF'}
                          </Button>
                          <button
                            type="button"
                            onClick={() => onOpenAnimal(cert.animalId)}
                            className="ml-auto text-xs font-semibold text-[var(--text-link)] hover:underline"
                          >
                            Animal
                          </button>
                        </>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALL KENYAN BREEDING SOCIETY TEMPLATES */}
      {activeTab === 'templates' && (
        <div className="no-print space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <p className="max-w-2xl text-sm text-[var(--text-muted)]">
                Formatted to the official <strong className="text-[var(--text-primary)]">Kenya Stud Book (KLBA)</strong> A4 landscape layout with herd-book section codes, a 3-generation pedigree tree, DRSK lactation summaries, and QR verification. Boran certificates carry the official <strong className="text-[var(--text-primary)]">BCBS</strong> logo; other societies carry the official KLBA emblem and their registered section code.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'All Templates'],
                    ['lactation', 'Lactation (DRSK)'],
                    ['dairy', 'Dairy'],
                    ['beef', 'Beef'],
                    ['dual', 'Dual-Purpose'],
                    ['other', 'Goats / Sheep / Pigs / Poultry'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTemplateFilter(key)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      templateFilter === key
                        ? 'border-[#3E7D1F] bg-[#3E7D1F] text-white'
                        : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[#3E7D1F]/50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredThemes.map((theme) => {
              const sample = buildSampleTemplateData(theme);
              return (
                <Card
                  key={theme.id}
                  className="flex flex-col justify-between gap-3 p-4 transition-shadow hover:shadow-md"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded-xs px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white"
                            style={{ backgroundColor: theme.primary }}
                          >
                            {theme.breedCode}
                          </span>
                          <span className="truncate text-[11px] font-semibold text-[var(--text-muted)]">
                            {getSocietyCategoryLabel(theme.category)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold leading-snug text-[var(--text-primary)]">
                          {theme.societyName}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          {theme.contactEmail}
                          {theme.website ? ` · ${theme.website}` : ''}
                        </p>
                      </div>
                    </div>

                    <div
                      onClick={() => handleOpenTemplatePreview(theme)}
                      className="cursor-pointer rounded-xs transition-transform duration-150 hover:-translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7D1F] focus-visible:ring-offset-2"
                      role="button"
                      tabIndex={0}
                      aria-label={`Preview ${theme.societyName} specimen certificate`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenTemplatePreview(theme);
                        }
                      }}
                    >
                      <CertificateTemplateCard data={sample} themeOverride={theme} compact />
                    </div>

                    <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                      {theme.logoVerifiedNote}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {theme.category === 'lactation' ? 'Form DRSK/LAC-01' : `Form KSB/REG/${theme.breedCode}`}
                      {' · '}
                      {theme.officialLogoUrl ? 'Official logo' : 'KLBA letterhead'}
                    </span>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleOpenTemplatePreview(theme)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview sheet
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* FULL-SCREEN INTERACTIVE CERTIFICATE VIEWER MODAL */}
      {viewerData &&
        createPortal(
          <div
            className="klba-backdrop-enter fixed inset-0 z-[100] flex flex-col bg-[#0F1411]/82 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Certificate Preview"
          >
            {/* Modal Action Toolbar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2.5 border-b border-white/15 bg-[#121914] px-3 py-2.5 text-white sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                {viewerListCount > 1 && (
                  <div className="inline-flex shrink-0 items-center overflow-hidden rounded-lg border border-white/20 bg-white/5">
                    <button
                      type="button"
                      onClick={() => handleStepViewer(-1)}
                      aria-label="Previous certificate (Left arrow)"
                      title="Previous (←)"
                      className="inline-flex h-8 w-8 items-center justify-center text-white/90 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="border-x border-white/15 px-2 font-mono text-[11px] tabular-nums text-white/80">
                      {currentViewerIndex + 1}/{viewerListCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStepViewer(1)}
                      aria-label="Next certificate (Right arrow)"
                      title="Next (→)"
                      className="inline-flex h-8 w-8 items-center justify-center text-white/90 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold leading-tight">
                    {viewerData.isSample
                      ? `${viewerTheme?.societyName} — Specimen`
                      : `${viewerData.certNumber} · ${viewerData.animalName}`}
                  </p>
                  <p className="truncate text-[11px] text-white/70">
                    {viewerData.type === 'lactation'
                      ? 'DRSK Official Lactation Certificate · A4 Landscape'
                      : `${viewerTheme?.societyName || 'Kenya Stud Book'} · A4 Landscape`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Zoom Controls */}
                <div className="hidden items-center overflow-hidden rounded-lg border border-white/20 bg-white/5 sm:inline-flex">
                  <button
                    type="button"
                    onClick={() => setViewerZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                    disabled={viewerZoom <= 0.75}
                    aria-label="Zoom out (-)"
                    title="Zoom out (-)"
                    className="inline-flex h-8 w-8 items-center justify-center text-white/90 transition-colors hover:bg-white/15 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerZoom(1)}
                    title="Reset zoom (0)"
                    aria-label={`Current zoom ${Math.round(viewerZoom * 100)} percent. Click to reset`}
                    className="border-x border-white/15 px-2 font-mono text-[11px] font-semibold tabular-nums text-white/90 hover:bg-white/10"
                  >
                    {viewerZoom === 1 ? 'Fit' : `${Math.round(viewerZoom * 100)}%`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerZoom((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))))}
                    disabled={viewerZoom >= 1.5}
                    aria-label="Zoom in (+)"
                    title="Zoom in (+)"
                    className="inline-flex h-8 w-8 items-center justify-center text-white/90 transition-colors hover:bg-white/15 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

                {viewerCert ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pdfBusyKey === `${viewerCert.id}:print`}
                      onClick={() => void handlePdfAction(viewerCert, 'print')}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {pdfBusyKey === `${viewerCert.id}:print` ? 'Preparing...' : 'Print PDF'}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={pdfBusyKey === `${viewerCert.id}:download`}
                      onClick={() => void handlePdfAction(viewerCert, 'download')}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {pdfBusyKey === `${viewerCert.id}:download` ? 'Downloading...' : 'Download PDF'}
                    </Button>
                    <a
                      href={`#/verify-cert/${encodeURIComponent(viewerCert.certNumber)}?v=${viewerCert.version}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Verify
                    </a>
                  </>
                ) : (
                  <Button size="sm" variant="primary" onClick={handleBrowserPrintPreview}>
                    <Printer className="h-3.5 w-3.5" />
                    Print Specimen
                  </Button>
                )}
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={handleCloseViewer}
                  aria-label="Close certificate preview (Escape)"
                  title="Close (Esc)"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B0E888]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Certificate Canvas */}
            <div
              ref={scrollCanvasRef}
              className="flex-1 overflow-auto p-4 sm:p-7"
              onClick={(e) => {
                if (e.target === e.currentTarget) handleCloseViewer();
              }}
            >
              <div
                key={viewerCert?.id ?? viewerTheme?.id}
                className="klba-cert-sheet-enter mx-auto transition-[max-width] duration-200"
                style={{
                  maxWidth: `${Math.round(1080 * viewerZoom)}px`,
                  width: viewerZoom > 1 ? `${Math.round(1080 * viewerZoom)}px` : '100%',
                }}
              >
                <CertificateTemplateCard data={viewerData} themeOverride={viewerTheme} />
              </div>
              <p className="no-print mt-3 text-center text-[11px] text-white/55">
                {viewerListCount > 1
                  ? 'Tip: Use Left / Right arrow keys to browse · + / − to zoom · Esc to close'
                  : 'Tip: Use + / − to zoom · Esc or click outside the sheet to close'}
              </p>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
