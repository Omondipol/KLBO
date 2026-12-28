import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { KNumberTag, StatusChip } from '../ds/Primitives';
import { foundationApi, type ParentSummary } from '../../lib/foundationApi';

interface ParentPickerProps {
  id: string;
  label: string;
  sex: 'female' | 'male';
  value: ParentSummary | null;
  onChange: (parent: ParentSummary | null) => void;
  breedId?: string;
  excludeId?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  placeholder?: string;
  searchFn?: (query: string) => Promise<{ parents: ParentSummary[]; requiresQuery?: boolean }>;
}

const MIN_SEARCH_CHARS = 2;

export function ParentPicker({
  id,
  label,
  sex,
  value,
  onChange,
  breedId,
  excludeId,
  required,
  disabled,
  error,
  placeholder,
  searchFn,
}: ParentPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ParentSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const trimmedQuery = query.trim();
  const hasEnoughQuery = trimmedQuery.length >= MIN_SEARCH_CHARS;

  useEffect(() => {
    if (!open || disabled || !hasEnoughQuery) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = searchFn
          ? await searchFn(trimmedQuery)
          : await foundationApi.searchParents({
              q: trimmedQuery,
              sex,
              breedId: breedId || undefined,
              excludeId,
            });
        if (!cancelled) setResults(res.parents);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmedQuery, hasEnoughQuery, sex, breedId, excludeId, open, disabled, searchFn]);

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      <label htmlFor={id} className="block text-[14px] font-bold text-[var(--text-primary)]">
        {label}
        {required && (
          <span className="ml-1 text-[var(--text-heading)]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {value ? (
        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[48px] rounded-lg border border-[var(--green-700)] bg-[var(--bg-zebra)] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {value.kNumber && <KNumberTag value={value.kNumber} />}
            <span className="font-bold text-[15px] text-[var(--text-primary)] truncate">
              {value.name}
            </span>
            <span className="text-[13px] text-[var(--text-muted)]">
              {value.regNumber ? `${value.regNumber} · ` : ''}
              {value.earTag} · {value.breedName}
            </span>
            <StatusChip status="verified" label={value.animalClass} />
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setQuery('');
                setResults([]);
              }}
              aria-label={`Clear ${label}`}
              className="inline-flex items-center justify-center min-h-[36px] px-2 rounded-lg text-[13px] font-bold text-[var(--maroon)] hover:bg-[var(--status-error-bg)] shrink-0"
            >
              <X className="w-4 h-4 mr-1" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            autoComplete="off"
            disabled={disabled}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={
              placeholder ||
              `Search ${sex === 'female' ? 'dam' : 'sire'} by K No., Reg. No., ear tag, or name`
            }
            className={`w-full min-h-[44px] rounded-lg border pl-9 pr-3 py-2 text-[14.5px] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] ${
              error ? 'border-[var(--maroon)]' : 'border-[var(--line)]'
            }`}
          />

          {open && !disabled && (
            <div
              role="listbox"
              aria-label={`${label} search results`}
              className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-[10px] border border-[var(--line)] bg-[var(--bg-surface)] shadow-xl"
            >
              {!hasEnoughQuery ? (
                <p className="px-3.5 py-3 text-[13px] text-[var(--text-muted)]">
                  Type at least {MIN_SEARCH_CHARS} characters (K No., Reg. No., ear tag, or animal name) to search registered records.
                </p>
              ) : loading ? (
                <p className="px-3.5 py-3 text-[13.5px] text-[var(--text-muted)]">
                  Searching registry&hellip;
                </p>
              ) : results.length === 0 ? (
                <p className="px-3.5 py-3 text-[13.5px] text-[var(--text-muted)]">
                  No matching registered {sex === 'female' ? 'female' : 'male'} animal found for &ldquo;{trimmedQuery}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--line)]">
                  {results.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => {
                          onChange(item);
                          setOpen(false);
                          setQuery('');
                          setResults([]);
                        }}
                        className="w-full text-left px-3 py-2.5 min-h-[44px] flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--bg-zebra)] transition-colors"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {item.kNumber && <KNumberTag value={item.kNumber} />}
                          <span className="font-bold text-[14px] text-[var(--text-primary)]">
                            {item.name}
                          </span>
                          <span className="text-[12.5px] text-[var(--text-muted)] font-mono">
                            {item.regNumber ? `${item.regNumber} · ` : ''}
                            {item.earTag}
                          </span>
                          <span className="text-[12.5px] text-[var(--text-muted)]">
                            · {item.breedName}
                          </span>
                        </div>
                        <StatusChip status="verified" label={item.animalClass} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-[13px] font-bold text-[var(--text-heading)]">
          {error}
        </p>
      )}
    </div>
  );
}
