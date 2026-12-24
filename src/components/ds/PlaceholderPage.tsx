import { Breadcrumbs, Card, EmptyState, SkeletonCard } from './Primitives';

interface PlaceholderPageProps {
  title: string;
  description: string;
  onNavigateHome: () => void;
  onOpenStyleGuide: () => void;
  isHome?: boolean;
}

export function PlaceholderPage({
  title,
  description,
  onNavigateHome,
  onOpenStyleGuide,
  isHome = false,
}: PlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={
            isHome
              ? [{ label: 'Dashboard' }]
              : [
                  { label: 'Dashboard', onClick: onNavigateHome },
                  { label: title },
                ]
          }
        />
        <h1 className="klba-page-title">{title}</h1>
        <p className="klba-body mt-2 text-[var(--text-muted)] max-w-2xl">{description}</p>
      </div>

      <EmptyState
        message={`${title} module is ready as a placeholder page in the app shell. Features will be connected in the next phase.`}
        actionLabel="View Style Guide"
        onAction={onOpenStyleGuide}
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="space-y-2">
          <h2 className="klba-section-heading">Shell Region 1</h2>
          <p className="text-[14px] text-[var(--text-muted)]">
            Reserved layout card using 1px <span className="font-bold">--line</span> border and 12px radius.
          </p>
        </Card>
        <Card className="space-y-2">
          <h2 className="klba-section-heading">Shell Region 2</h2>
          <p className="text-[14px] text-[var(--text-muted)]">
            Supports light and dark modes while preserving all KLBA brand colours.
          </p>
        </Card>
        <SkeletonCard />
      </div>
    </div>
  );
}
