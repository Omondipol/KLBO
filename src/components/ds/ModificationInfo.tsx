import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Clock, History, User as UserIcon } from 'lucide-react';
import { Card } from './Primitives';
import { formatRoleLabel } from '../../lib/foundationApi';
import type { RecordModificationEntry, UserRole } from '../../domain/types';

export function formatModificationTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function roleBadgeClasses(role?: UserRole): string {
  switch (role) {
    case 'ceo':
      return 'bg-[#FBEAEA] text-[#7B1113] border-[#E5B2B3] dark:bg-[#7B1113]/30 dark:text-[#F7B4B5] dark:border-[#F7B4B5]/30';
    case 'it_admin':
      return 'bg-[#EDF2FA] text-[#34508F] border-[#C6D4ED] dark:bg-[#4F6FB3]/25 dark:text-[#9BB8F0] dark:border-[#9BB8F0]/30';
    case 'staff':
      return 'bg-[#E5F5D7] text-[#265E10] border-[#A8D685] dark:bg-[#3E7D1F]/26 dark:text-[#B0E888] dark:border-[#B0E888]/30';
    case 'accountant':
      return 'bg-[#FEF3DB] text-[#945600] border-[#E5B968] dark:bg-[#B26A00]/22 dark:text-[#FFD27D] dark:border-[#FFD27D]/30';
    default:
      return 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)] border-[var(--line)]';
  }
}

export function LastModifiedBadge({
  modifiedAt,
  modifiedByName,
  modifiedByRole,
  reason,
  onViewHistory,
}: {
  modifiedAt?: string;
  modifiedByName?: string;
  modifiedByRole?: UserRole;
  reason?: string;
  onViewHistory?: () => void;
}) {
  if (!modifiedAt) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-[12.5px] text-[var(--text-muted)]">
      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
        <Clock className="w-3.5 h-3.5 text-[var(--green-700)] shrink-0" aria-hidden="true" />
        <span>Last modified</span>
        <span className="font-semibold tabular-nums">
          {formatModificationTimestamp(modifiedAt)}
        </span>
      </span>
      {modifiedByName && (
        <span className="inline-flex items-center gap-1.5">
          <span>by</span>
          <strong className="text-[var(--text-primary)] font-semibold">{modifiedByName}</strong>
          {modifiedByRole && (
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide leading-none ${roleBadgeClasses(modifiedByRole)}`}
            >
              {formatRoleLabel(modifiedByRole)}
            </span>
          )}
        </span>
      )}
      {reason && (
        <span
          className="text-[12px] italic text-[var(--text-muted)] truncate max-w-[320px]"
          title={reason}
        >
          &ldquo;{reason}&rdquo;
        </span>
      )}
      {onViewHistory && (
        <button
          type="button"
          onClick={onViewHistory}
          className="inline-flex items-center gap-1 text-[12px] font-bold text-[var(--text-link)] hover:underline ml-0.5"
        >
          <History className="w-3 h-3" aria-hidden="true" />
          History
        </button>
      )}
    </div>
  );
}

export function ModificationHistoryCard({
  id,
  title = 'Modification History',
  subtitle = 'Permanent audit trail showing every recorded change, date modified, and who made it.',
  entries,
  showEntityBadge = false,
}: {
  id?: string;
  title?: string;
  subtitle?: string;
  entries: RecordModificationEntry[];
  showEntityBadge?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  if (!entries || entries.length === 0) return null;

  const visibleEntries = expanded ? entries : entries.slice(0, 5);
  const hiddenCount = Math.max(0, entries.length - 5);

  return (
    <div id={id} className="scroll-mt-20">
      <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--line)] pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[var(--green-700)] shrink-0" aria-hidden="true" />
            <h2 className="klba-section-heading">
              {title} ({entries.length})
            </h2>
          </div>
          <p className="text-[13px] text-[var(--text-muted)]">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-3">
        {visibleEntries.map((entry) => {
          const scopeLabel =
            entry.entityType === 'farmer'
              ? 'Owner Record'
              : entry.entityType === 'farm'
              ? 'Farm Record'
              : 'Animal Record';
          return (
            <div
              key={entry.id}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-table-head)] px-3.5 py-2.5 border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  <UserIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  <span className="font-bold text-[var(--text-primary)]">
                    {entry.modifiedByName}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide leading-none ${roleBadgeClasses(entry.modifiedByRole)}`}
                  >
                    {formatRoleLabel(entry.modifiedByRole)}
                  </span>
                  {showEntityBadge && (
                    <span className="inline-flex items-center rounded-md border border-[var(--line-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)] leading-none">
                      {scopeLabel}
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-muted)] tabular-nums">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {formatModificationTimestamp(entry.modifiedAt)}
                </div>
              </div>

              <div className="p-3.5 space-y-2.5">
                {entry.reason && (
                  <p className="text-[13px] text-[var(--text-primary)] bg-[var(--bg-zebra)] border-l-3 border-[var(--green-700)] px-3 py-1.5 rounded-r-md">
                    <span className="font-bold text-[var(--text-muted)] mr-1.5">Reason:</span>
                    {entry.reason}
                  </p>
                )}

                {entry.changes.length > 0 && (
                  <div className="overflow-x-auto rounded-md border border-[var(--line)]">
                    <table className="w-full border-collapse text-[13px] text-left">
                      <thead className="bg-[var(--bg-surface-muted)] border-b border-[var(--line)] text-[11.5px] uppercase tracking-wide text-[var(--text-muted)]">
                        <tr>
                          <th className="px-3 py-1.5 font-bold w-[28%]">Field</th>
                          <th className="px-3 py-1.5 font-bold w-[34%]">Previous value</th>
                          <th className="px-2 py-1.5 w-6" aria-hidden="true" />
                          <th className="px-3 py-1.5 font-bold w-[34%]">Updated value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {entry.changes.map((ch, idx) => (
                          <tr
                            key={`${entry.id}-${ch.field}-${idx}`}
                            className="border-b border-[var(--line)] last:border-b-0"
                          >
                            <td className="px-3 py-1.5 font-semibold text-[var(--text-primary)]">
                              {ch.label}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--text-muted)] break-words">
                              {ch.oldValue}
                            </td>
                            <td className="px-2 py-1.5 text-[var(--text-muted)]">
                              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </td>
                            <td className="px-3 py-1.5 font-semibold text-[var(--status-verified-fg)] break-words">
                              {ch.newValue}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-link)] hover:underline"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
              Show fewer modifications
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
              Show {hiddenCount} earlier modification{hiddenCount === 1 ? '' : 's'}
            </>
          )}
        </button>
      )}
      </Card>
    </div>
  );
}
