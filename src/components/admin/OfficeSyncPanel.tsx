import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Database, Download, RefreshCw } from 'lucide-react';
import { Button, Card, StatusChip, type ToastItem } from '../ds/Primitives';
import { foundationApi } from '../../lib/foundationApi';
import type { OfficeSyncRunEntry, OfficeSyncSummary } from '../../domain/types';

interface OfficeSyncStatusData {
  configured: boolean;
  endpointUrl: string;
  healthUrl: string;
  lastSyncAt: string | null;
  lastSource: string | null;
  lastSummary: OfficeSyncSummary | null;
  syncedCounts: {
    farmers: number;
    farms: number;
    animals: number;
    milkEntries: number;
  };
  history: OfficeSyncRunEntry[];
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never synced yet';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function OfficeSyncPanel({
  onShowToast,
}: {
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [status, setStatus] = useState<OfficeSyncStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<'script' | 'env' | null>(null);
  const [copiedField, setCopiedField] = useState<'endpoint' | 'health' | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await foundationApi.getOfficeSyncStatus();
      setStatus(data);
    } catch (err) {
      onShowToast(
        'error',
        err instanceof Error ? err.message : 'Could not load Office MySQL sync status.'
      );
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleCopy = async (field: 'endpoint' | 'health', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onShowToast('success', 'URL copied to clipboard.');
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      onShowToast('error', 'Could not copy automatically. Please select and copy the URL.');
    }
  };

  const handleDownload = async (file: 'script' | 'env') => {
    setDownloading(file);
    try {
      await foundationApi.downloadOfficeSyncFile(file);
      onShowToast(
        'success',
        file === 'script'
          ? 'Downloaded klba-mysql-sync.mjs for your office server.'
          : 'Downloaded .env.mysql.example template.'
      );
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-[var(--klba-maroon)]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="klba-section-heading">Office MySQL Automatic Sync</h2>
              {status && (
                <StatusChip
                  status={status.configured ? 'verified' : 'pending'}
                  label={status.configured ? 'Sync key configured' : 'Needs OFFICE_SYNC_API_KEY'}
                />
              )}
            </div>
            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
              Push farmers, farms, animals, pedigrees, and milk records from your office MySQL
              server over HTTPS without opening your database port to the internet.
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void loadStatus()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {status && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 px-3.5 py-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Synced Farmers
              </div>
              <div className="text-[20px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {status.syncedCounts.farmers}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 px-3.5 py-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Synced Farms
              </div>
              <div className="text-[20px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {status.syncedCounts.farms}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 px-3.5 py-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Synced Animals
              </div>
              <div className="text-[20px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {status.syncedCounts.animals}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 px-3.5 py-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Milk Records
              </div>
              <div className="text-[20px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {status.syncedCounts.milkEntries}
              </div>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/50 px-3.5 py-2.5">
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Last Sync
              </div>
              <div className="text-[13px] font-semibold text-[var(--text-primary)] mt-1 leading-snug">
                {formatSyncTime(status.lastSyncAt)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-3 space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--text-muted)]">
                Sync Endpoint (POST)
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-[var(--bg-surface-muted)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--text-primary)]">
                  {status.endpointUrl}
                </code>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy('endpoint', status.endpointUrl)}
                >
                  {copiedField === 'endpoint' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Copy
                </Button>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] p-3 space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--text-muted)]">
                Health Check Endpoint (GET)
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-[var(--bg-surface-muted)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--text-primary)]">
                  {status.healthUrl}
                </code>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy('health', status.healthUrl)}
                >
                  {copiedField === 'health' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Copy
                </Button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13.5px] font-bold text-[var(--text-primary)]">
                  Office Server Setup Files
                </div>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Download both files into a folder on your office server, fill in your MySQL
                  credentials and matching sync key, and schedule it every 10 minutes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={downloading !== null}
                  onClick={() => void handleDownload('script')}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {downloading === 'script' ? 'Downloading...' : 'Download sync script'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={downloading !== null}
                  onClick={() => void handleDownload('env')}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {downloading === 'env' ? 'Downloading...' : 'Download .env template'}
                </Button>
              </div>
            </div>
            <ol className="text-[12.5px] text-[var(--text-secondary)] space-y-1 list-decimal list-inside">
              <li>
                Add a random secret (at least 16 characters) named{' '}
                <code className="font-mono text-[12px]">OFFICE_SYNC_API_KEY</code> in this
                app&apos;s Settings → Secrets.
              </li>
              <li>
                On your office server, run{' '}
                <code className="font-mono text-[12px]">npm install mysql2 dotenv</code> and save
                the same key plus your read-only MySQL credentials inside{' '}
                <code className="font-mono text-[12px]">.env</code>.
              </li>
              <li>
                Match the table/column aliases inside{' '}
                <code className="font-mono text-[12px]">klba-mysql-sync.mjs</code>, test with{' '}
                <code className="font-mono text-[12px]">--health</code> and{' '}
                <code className="font-mono text-[12px]">--full --dry-run</code>, then schedule via
                Windows Task Scheduler or cron.
              </li>
            </ol>
          </div>

          {status.history.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-[var(--line)]">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Time</th>
                    <th className="px-3 py-2 font-semibold">Source</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Farmers</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Farms</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Animals</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Milk</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Certs</th>
                    <th className="px-3 py-2 font-semibold tabular-nums">Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {status.history.map((run) => (
                    <tr key={run.id} className="hover:bg-[var(--bg-zebra)]">
                      <td className="px-3 py-2 whitespace-nowrap">{formatSyncTime(run.receivedAt)}</td>
                      <td className="px-3 py-2 font-mono text-[12px]">{run.source}</td>
                      <td className="px-3 py-2 tabular-nums">
                        +{run.summary.farmers.created} / ~{run.summary.farmers.updated}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        +{run.summary.farms.created} / ~{run.summary.farms.updated}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        +{run.summary.animals.created} / ~{run.summary.animals.updated}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        +{run.summary.milkEntries.created} / ~{run.summary.milkEntries.updated}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {run.summary.certificatesIssued + run.summary.certificatesSynced}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {run.errorCount > 0 ? (
                          <span className="text-[var(--danger)] font-semibold" title={run.sampleErrors.join('\n')}>
                            {run.errorCount}
                          </span>
                        ) : (
                          '0'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
