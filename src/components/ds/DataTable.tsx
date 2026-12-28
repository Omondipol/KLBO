import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from 'lucide-react';
import { KNumberTag, StatusChip, type StatusKind } from './Primitives';

export interface StudBookRow {
  id: string;
  kNumber: string;
  animalName: string;
  breed: string;
  animalClass: string;
  herdNumber: string;
  status: StatusKind;
  statusLabel: string;
}

type SortKey = 'kNumber' | 'animalName' | 'breed' | 'animalClass' | 'herdNumber' | 'status';

interface DataTableProps {
  rows: StudBookRow[];
  caption?: string;
}

export function DataTable({ rows, caption = 'Sample Stud Book Records' }: DataTableProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('kNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) =>
          [r.kNumber, r.animalName, r.breed, r.animalClass, r.herdNumber, r.statusLabel]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : rows;
    return [...filtered].sort((a, b) => {
      const cmp = a[sortKey].localeCompare(b[sortKey]);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, query, sortKey, sortDir]);

  const columns: { key: SortKey; label: string }[] = [
    { key: 'kNumber', label: 'K Number' },
    { key: 'animalName', label: 'Animal Name' },
    { key: 'breed', label: 'Breed' },
    { key: 'animalClass', label: 'Class' },
    { key: 'herdNumber', label: 'Herd No.' },
    { key: 'status', label: 'Status' },
  ];

  const getAriaSort = (key: SortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="ds-table-search" className="sr-only">
            Search table records
          </label>
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="ds-table-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search K number, name, breed..."
            className="w-full min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-10 pr-9 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all hover:border-[var(--line-strong)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="text-[13px] font-medium text-[var(--text-muted)] tabular-nums">
          {visibleRows.length} of {rows.length} records
        </p>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
          <table className="w-full border-collapse klba-table-text text-left">
            <caption className="sr-only">{caption}</caption>
            <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
              <tr>
                {columns.map((col) => {
                  const active = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={getAriaSort(col.key)}
                      className="px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-muted)] whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1.5 min-h-[30px] text-left hover:text-[var(--text-primary)] transition-colors"
                      >
                        <span>{col.label}</span>
                        {active ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[var(--text-heading)]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[var(--text-heading)]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 opacity-40" aria-hidden="true" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]"
                  >
                    No matching records found for &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => (
                  <tr
                    key={row.id}
                    className={`border-b border-[var(--line)] last:border-b-0 transition-colors hover:bg-[var(--bg-hover)] ${
                      idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : 'bg-[var(--bg-surface)]'
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <KNumberTag value={row.kNumber} />
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {row.animalName}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-primary)] whitespace-nowrap">
                      {row.breed}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-primary)] whitespace-nowrap">
                      {row.animalClass}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-muted)] font-mono text-[12.5px] tabular-nums whitespace-nowrap">
                      {row.herdNumber}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusChip status={row.status} label={row.statusLabel} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
