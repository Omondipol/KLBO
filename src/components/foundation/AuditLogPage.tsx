import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Lock, Search, X } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import { ApiError, foundationApi, formatRoleLabel } from '../../lib/foundationApi';
import type { AuditLogEntry } from '../../domain/types';

interface AuditLogPageProps {
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

function summarizeObj(val: Record<string, unknown> | null): string {
  if (!val) return '—';
  const entries = Object.entries(val);
  if (entries.length === 0) return '—';
  return entries
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(', ');
}

export function AuditLogPage({ onNavigateHome, onShowToast }: AuditLogPageProps) {
  const [rows, setRows] = useState<AuditLogEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [facets, setFacets] = useState<{ users: string[]; tables: string[]; actions: string[] }>({
    users: [],
    tables: [],
    actions: [],
  });
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [userFilter, setUserFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  // Inspector drawer
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      const res = await foundationApi.getAuditLog({
        user: userFilter || undefined,
        table: tableFilter || undefined,
        action: actionFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search || undefined,
      });
      setRows(res.rows);
      setTotalCount(res.totalCount);
      setFacets(res.facets);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setAccessError(err.message);
      } else {
        setAccessError(err instanceof Error ? err.message : 'Failed to load audit log.');
      }
    } finally {
      setLoading(false);
    }
  }, [userFilter, tableFilter, actionFilter, dateFrom, dateTo, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await foundationApi.downloadAuditCsv({
        user: userFilter || undefined,
        table: tableFilter || undefined,
        action: actionFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search || undefined,
      });
      onShowToast('success', 'Audit log exported to CSV.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setUserFilter('');
    setTableFilter('');
    setActionFilter('');
    setDateFrom('');
    setDateTo('');
    setSearch('');
  };

  if (accessError) {
    return (
      <div className="space-y-6">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Audit Log' },
            ]}
          />
          <h1 className="klba-page-title">Audit Log</h1>
        </div>
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] space-y-2">
          <h2 className="klba-section-heading text-[var(--status-error-fg)]">Access Denied</h2>
          <p className="text-[15px] text-[var(--status-error-fg)]">{accessError}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'Audit Log' },
            ]}
          />
          <h1 className="klba-page-title">Audit Log</h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Read-only record of system activity.
          </p>
        </div>

        <Button variant="primary" onClick={handleExport} disabled={exporting || loading}>
          <Download className="w-4 h-4" aria-hidden="true" />
          {exporting ? 'Exporting...' : 'Export CSV'}
        </Button>
      </div>

      {/* Filters */}
      <Card className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <SelectField
            id="audit-user"
            label="User"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
          >
            <option value="">All users</option>
            {facets.users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="audit-table"
            label="Table"
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
          >
            <option value="">All tables</option>
            {facets.tables.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="audit-action"
            label="Action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          >
            <option value="">All actions</option>
            {facets.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </SelectField>

          <TextField
            id="audit-from"
            label="Date from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />

          <TextField
            id="audit-to"
            label="Date to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />

          <div className="space-y-1.5">
            <label htmlFor="audit-search" className="block text-[14px] font-bold">
              Search
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="audit-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Record ID, IP, device, value..."
                className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
          <p className="text-[14px] text-[var(--text-muted)] tabular-nums">
            Showing {rows.length} of {totalCount} entries
          </p>
          <Button variant="secondary" onClick={resetFilters} className="min-h-[36px] text-[13px]">
            Clear filters
          </Button>
        </div>
      </Card>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full border-collapse klba-table-text text-left">
              <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Time</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">User / Role</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Action</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Table / Record</th>
                  <th className="px-2.5 py-2.5 font-bold">Old → New</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">IP / Device</th>
                  <th className="px-2.5 py-2.5 font-bold whitespace-nowrap text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No audit records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const isBlocked =
                      row.action.includes('BLOCKED') || row.action.includes('LOCKED') || row.action.includes('FAILED');
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : 'bg-[var(--bg-surface)]'
                        }`}
                      >
                        <td className="px-2.5 py-2.5 whitespace-nowrap tabular-nums text-[12px]">
                          <p>{new Date(row.time ?? row.timestamp).toLocaleDateString()}</p>
                          <p className="text-[var(--text-muted)]">
                            {new Date(row.time ?? row.timestamp).toLocaleTimeString()}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <p className="font-bold text-[13px]">{row.user ?? row.actorName}</p>
                          <p className="text-[12px] text-[var(--text-muted)]">
                            {formatRoleLabel(row.role ?? row.actorRole)}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <StatusChip
                            status={isBlocked ? 'error' : 'verified'}
                            label={row.action}
                          />
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-[12px]">
                          <p className="font-bold text-[var(--text-primary)]">{row.table ?? row.entityType}</p>
                          <p className="text-[var(--text-muted)] max-w-[115px] truncate">
                            {row.recordId ?? row.entityId}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 text-[12px] max-w-[170px]">
                          <p className="text-[var(--text-muted)] truncate">
                            <strong>Old:</strong> {summarizeObj(row.oldValue)}
                          </p>
                          <p className="truncate">
                            <strong>New:</strong> {summarizeObj(row.newValue)}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap text-[12px]">
                          <p className="font-mono">{row.ipAddress ?? '—'}</p>
                          <p className="text-[var(--text-muted)]">{row.device ?? '—'}</p>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap text-right">
                          <Button
                            variant="secondary"
                            onClick={() => setSelected(row)}
                            className="text-[12px] px-2.5 min-h-[34px]"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Read-only Detail Modal (no edit or delete buttons) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Audit entry details"
        >
          <Card className="w-full max-w-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h2 className="klba-section-heading">{selected.action}</h2>
                <p className="text-[12px] text-[var(--text-muted)] font-mono">{selected.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close audit detail"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-[14px]">
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">Time</dt>
                <dd>{new Date(selected.time ?? selected.timestamp).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">User &amp; Role</dt>
                <dd>
                  {selected.user ?? selected.actorName} ({formatRoleLabel(selected.role ?? selected.actorRole)})
                </dd>
              </div>
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">Table</dt>
                <dd className="font-mono">{selected.table ?? selected.entityType}</dd>
              </div>
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">Record ID</dt>
                <dd className="font-mono">{selected.recordId ?? selected.entityId}</dd>
              </div>
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">IP Address</dt>
                <dd className="font-mono">{selected.ipAddress ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[12px] font-bold text-[var(--text-muted)]">Device</dt>
                <dd>{selected.device ?? '—'}</dd>
              </div>
            </dl>

            <div className="space-y-3">
              <div>
                <p className="text-[12px] font-bold text-[var(--text-muted)] mb-1">Old Value</p>
                <pre className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3 text-[12px] overflow-x-auto">
                  {JSON.stringify(selected.oldValue, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-[12px] font-bold text-[var(--text-muted)] mb-1">New Value</p>
                <pre className="rounded-lg border border-[var(--line)] bg-[var(--bg-zebra)] p-3 text-[12px] overflow-x-auto">
                  {JSON.stringify(selected.newValue, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--line)]">
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
