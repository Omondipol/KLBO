import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  Wifi,
  WifiOff,
  ChevronRight,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SkeletonTable,
  StatusChip,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type VerificationQueueItem,
} from '../../lib/foundationApi';
import {
  getDataSaverEnabled,
  isWifiAvailable,
  listQueuedInspections,
  removeQueuedInspection,
  type QueuedInspectionSubmission,
} from '../../lib/inspectorOffline';
import { useDataSaverState } from '../../lib/offlineCache';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
} from '../../lib/mapLinks';
import type { User } from '../../domain/types';

const buildMapLink = buildGoogleMapsPinUrl;

export function InspectorVisitsPage({
  currentUser,
  onNavigateHome,
  onOpenVisit,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenVisit: (vrId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [items, setItems] = useState<VerificationQueueItem[]>([]);
  const [queued, setQueued] = useState<QueuedInspectionSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const {
    enabled: dataSaver,
    isAuto: dataSaverAuto,
    setEnabled: setDataSaverEnabled,
  } = useDataSaverState();
  const [scope, setScope] = useState<'today' | 'all'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [queueData, res] = await Promise.all([
        listQueuedInspections(),
        foundationApi.listVerifications({
          route: 'inspector',
          status: 'pending',
          mine: false,
        }),
      ]);
      setQueued(queueData);
      setItems(res.items);
    } catch {
      const queueData = await listQueuedInspections();
      setQueued(queueData);
      onShowToast('warning', 'Showing offline queue — no connection right now.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  const flushQueue = useCallback(
    async (forceEvenOnCellular = false) => {
      if (!navigator.onLine) return;
      if (!forceEvenOnCellular && getDataSaverEnabled() && !isWifiAvailable()) {
        return;
      }
      const pending = await listQueuedInspections();
      if (pending.length === 0) return;

      setSyncing(true);
      let sent = 0;
      for (const item of pending) {
        try {
          const res = await foundationApi.approveVerification(item.vrId, item.payload);
          await removeQueuedInspection(item.vrId);
          sent += 1;
          onShowToast(
            'success',
            `Synced ${item.animalName} → ${res.animal.kNumber}`
          );
        } catch {
          // keep in queue if network dropped again
        }
      }
      setSyncing(false);
      if (sent > 0) await load();
      else setQueued(await listQueuedInspections());
    },
    [load, onShowToast]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flushQueue(false);
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  // Auto-flush waiting photos whenever Data Saver is off (including auto-off on switching to Wi-Fi)
  useEffect(() => {
    if (online && !dataSaver) {
      void flushQueue(false);
    }
  }, [online, dataSaver, flushQueue]);

  const toggleDataSaver = () => {
    const next = !dataSaver;
    setDataSaverEnabled(next);
    onShowToast(
      'info',
      next
        ? 'Data saver ON: photos send only on Wi-Fi.'
        : 'Data saver OFF: photos send on mobile data or Wi-Fi.'
    );
    if (!next && online) {
      void flushQueue(true);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const queuedIds = new Set(queued.map((q) => q.vrId));
  const displayed =
    scope === 'today'
      ? items.filter(
          (i) =>
            !i.verificationRequest.visitDate ||
            i.verificationRequest.visitDate <= todayIso
        )
      : items;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'My Visits' },
          ]}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="klba-page-title">My Visits</h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${
              online
                ? 'bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
                : 'bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]'
            }`}
          >
            {online ? (
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {online ? 'Online' : 'Offline mode'}
          </span>
        </div>
      </div>

      {/* Data Saver & Sync Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
          <input
            type="checkbox"
            checked={dataSaver}
            onChange={toggleDataSaver}
            className="h-5 w-5 rounded border-[var(--line)] accent-[#3E7D1F]"
          />
          <span className="text-[14px] leading-snug">
            <strong>Data saver</strong>
            {dataSaver && dataSaverAuto ? ' (Auto on metered data)' : ''} — send photos only on Wi-Fi
          </span>
        </label>

        {queued.length > 0 && (
          <Button
            variant="secondary"
            disabled={syncing || !online}
            onClick={() => void flushQueue(true)}
            className="min-h-[42px] text-[13px]"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {syncing ? 'Sending...' : `Send ${queued.length} waiting`}
          </Button>
        )}
      </Card>

      {/* Queued Offline Banner */}
      {queued.length > 0 && (
        <div className="rounded-[12px] border border-[var(--status-pending-fg)] bg-[var(--status-pending-bg)] p-3.5 text-[14px] text-[var(--status-pending-fg)] space-y-1">
          <p className="font-bold flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            {queued.length} inspection{queued.length === 1 ? '' : 's'} waiting to send
          </p>
          <p className="text-[13px]">
            Saved on this phone with original photo timestamps and GPS. They will send automatically when signal/Wi-Fi is ready.
          </p>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setScope('today')}
          className={`min-h-[46px] rounded-[10px] font-bold text-[15px] border ${
            scope === 'today'
              ? 'bg-[#3E7D1F] border-[#3E7D1F] text-white'
              : 'bg-[var(--bg-surface)] border-[var(--line)]'
          }`}
        >
          Today ({items.filter((i) => !i.verificationRequest.visitDate || i.verificationRequest.visitDate <= todayIso).length})
        </button>
        <button
          type="button"
          onClick={() => setScope('all')}
          className={`min-h-[46px] rounded-[10px] font-bold text-[15px] border ${
            scope === 'all'
              ? 'bg-[#3E7D1F] border-[#3E7D1F] text-white'
              : 'bg-[var(--bg-surface)] border-[var(--line)]'
          }`}
        >
          All Scheduled ({items.length})
        </button>
      </div>

      {loading ? (
        <SkeletonTable rows={3} />
      ) : displayed.length === 0 ? (
        <EmptyState
          message="No field visits scheduled right now. Visits routed to you for new farms or office escalations will appear here."
          actionLabel="Refresh visits"
          onAction={() => void load()}
        />
      ) : (
        <div className="space-y-3">
          {displayed.map((item) => {
            const vr = item.verificationRequest;
            const farm = item.farm;
            const isWaiting = queuedIds.has(vr.id);
            const addressLine = [
              farm?.physicalLocation,
              farm?.subCounty,
              farm?.county ? `${farm.county} County` : '',
            ]
              .filter(Boolean)
              .join(', ');

            return (
              <Card key={vr.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <h2 className="text-[17px] font-bold text-[var(--text-primary)]">
                      {farm?.name ?? 'Farm'}
                    </h2>
                    <p className="text-[14px] text-[var(--text-muted)]">
                      {addressLine || 'Address not specified'}
                    </p>
                  </div>
                  {isWaiting ? (
                    <StatusChip status="pending" label="Waiting to send" />
                  ) : item.isNewFarm ? (
                    <StatusChip status="pending" label="New farm" />
                  ) : (
                    <StatusChip status="locked" label="Escalated" />
                  )}
                </div>

                <div className="text-[14px] flex flex-wrap gap-x-4 gap-y-1 text-[var(--text-primary)]">
                  <span>
                    <strong>Animal:</strong> {item.animal?.name ?? '—'}
                  </span>
                  <span>
                    <strong>Tag:</strong>{' '}
                    <span className="font-mono">{item.animal?.earTag ?? '—'}</span>
                  </span>
                  <span>
                    <strong>Class:</strong> {item.animal?.animalClass ?? '—'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={buildMapLink(farm)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-[8px] border border-[var(--line)] bg-[var(--bg-zebra)] text-[14px] font-bold text-[var(--text-link)] hover:underline"
                  >
                    <MapPin className="w-4 h-4 text-[#7B1113]" aria-hidden="true" />
                    Google Maps Pin
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={buildGoogleMapsDirectionsUrl(farm)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-[8px] border border-[var(--green-700)] bg-[var(--green-50)] text-[14px] font-bold text-[#111111] hover:opacity-90"
                  >
                    <Navigation className="w-4 h-4 text-[#3E7D1F]" aria-hidden="true" />
                    Directions
                  </a>
                  <Button
                    variant="primary"
                    onClick={() => onOpenVisit(vr.id)}
                    className="flex-1 min-h-[46px] justify-center"
                  >
                    {isWaiting ? 'Update queued visit' : 'Open visit'}
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
