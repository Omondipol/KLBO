import { useEffect, useState } from 'react';
import { BookOpen, Download, WifiOff } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SkeletonCard,
  type ToastItem,
} from '../ds/Primitives';
import { DataSaverToggle } from '../pwa/PWAInstallControls';
import { foundationApi } from '../../lib/foundationApi';
import { readCached, useDataSaver, writeCached } from '../../lib/offlineCache';
import type { LearnPage } from '../../domain/types';

export function LearnPagesView({
  onNavigateHome,
  onShowToast,
}: {
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const cacheKey = 'klba-learn-pages';
  const [pages, setPages] = useState<LearnPage[]>(() => readCached<LearnPage[]>(cacheKey)?.data ?? []);
  const [loading, setLoading] = useState(() => !readCached<LearnPage[]>(cacheKey));
  const [selectedId, setSelectedId] = useState<string>('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [dataSaver] = useDataSaver();

  useEffect(() => {
    let active = true;
    foundationApi
      .getLearnPages()
      .then((res) => {
        if (!active) return;
        setPages(res.pages);
        writeCached(cacheKey, res.pages);
        if (res.pages.length > 0) {
          setSelectedId((prev) =>
            prev && res.pages.some((p) => p.id === prev) ? prev : res.pages[0].id
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        if (!readCached(cacheKey)) {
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

  useEffect(() => {
    if (!selectedId && pages.length > 0) {
      setSelectedId(pages[0].id);
    }
  }, [pages, selectedId]);

  const activePage = pages.find((p) => p.id === selectedId) ?? pages[0] ?? null;

  const handleDownloadPdf = async (page: LearnPage) => {
    setDownloadingId(page.id);
    try {
      await foundationApi.downloadLearnPdf(page.id, page.breedName);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading && pages.length === 0) return <SkeletonCard />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Home', onClick: onNavigateHome },
              { label: 'Learn' },
            ]}
          />
          <h1 className="klba-page-title">Learn — Breed &amp; Verification Guides</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            How animals are rated, how each class is reached, what happens at verification, and what
            inspectors look at during a farm visit.
          </p>
        </div>
        <DataSaverToggle />
      </div>

      {pages.length === 0 ? (
        <EmptyState
          message="No breed learning guides are available yet."
          actionLabel="Back home"
          onAction={onNavigateHome}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
          {/* Breed Group Navigation */}
          <Card className="p-3 space-y-1.5 h-fit">
            <p className="px-2 pt-1 pb-1.5 text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Breed Groups
            </p>
            {pages.map((p) => {
              const active = activePage?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] rounded-lg text-[14px] text-left transition-colors ${
                    active
                      ? 'bg-[#B0E888] text-[#7B1113] font-bold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{p.breedName}</span>
                </button>
              );
            })}
          </Card>

          {/* Selected Breed Guide */}
          {activePage && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
                <div className="space-y-1">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    {activePage.breedName} Guide
                  </p>
                  <h2 className="text-[22px] font-bold leading-snug text-[var(--text-primary)]">
                    {activePage.title}
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Last updated {activePage.updatedAt.slice(0, 10)}
                  </p>
                </div>
                <Button
                  variant="primary"
                  disabled={downloadingId === activePage.id}
                  onClick={() => void handleDownloadPdf(activePage)}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {downloadingId === activePage.id ? 'Preparing PDF...' : 'Download PDF guide'}
                </Button>
              </div>

              {activePage.imageUrl && !dataSaver && (
                <div className="overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--bg-zebra)]">
                  <img
                    src={activePage.imageUrl}
                    alt={`${activePage.breedName} reference photo`}
                    loading="lazy"
                    className="w-full max-h-[300px] object-cover"
                  />
                </div>
              )}

              {activePage.imageUrl && dataSaver && (
                <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] px-4 py-3 text-[13px] text-[var(--text-muted)] flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Photo hidden because Data Saver is on. Turn off Data Saver above to load breed photos.
                </div>
              )}

              <p className="text-[15px] leading-relaxed text-[var(--text-primary)]">
                {activePage.summary}
              </p>

              <div className="space-y-4">
                {(activePage.sections && activePage.sections.length > 0
                  ? activePage.sections
                  : [
                      {
                        heading: 'How animals are rated and classes reached',
                        body: activePage.gradingNotes,
                      },
                      {
                        heading: 'What happens at verification',
                        body: activePage.verificationSteps || '',
                      },
                      {
                        heading: 'What inspectors look at',
                        body: activePage.inspectorChecklist || '',
                      },
                      {
                        heading: 'Moving to a higher class',
                        body: activePage.upgradePath,
                      },
                    ]
                )
                  .filter((s) => s.body && s.body.trim().length > 0)
                  .map((sec) => (
                    <section
                      key={sec.heading}
                      className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-2"
                    >
                      <h3 className="text-[16px] font-bold text-[#7B1113]">{sec.heading}</h3>
                      <div className="text-[14px] leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
                        {sec.body}
                      </div>
                    </section>
                  ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
