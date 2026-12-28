import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Building2, CornerDownLeft, PawPrint, Search, X } from 'lucide-react';
import { foundationApi } from '../../lib/foundationApi';
import type { Animal, Farm } from '../../domain/types';

export interface PaletteNavItem {
  id: string;
  label: string;
  section: string;
  icon: typeof Search;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: PaletteNavItem[];
  onOpenFarm: (farmId: string) => void;
  onOpenAnimal: (animalId: string) => void;
}

interface PaletteResult {
  key: string;
  title: string;
  subtitle: string;
  group: 'Pages' | 'Farms' | 'Animals';
  icon: typeof Search;
  badge?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  onOpenFarm,
  onOpenAnimal,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [loaded, setLoaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const focusId = window.setTimeout(() => inputRef.current?.focus(), 20);
    if (!loaded) {
      Promise.all([
        foundationApi.listFarms().catch(() => ({ farms: [] as Farm[] })),
        foundationApi.listAnimals().catch(() => ({ animals: [] as Animal[] })),
      ]).then(([fRes, aRes]) => {
        setFarms(fRes.farms || []);
        setAnimals(aRes.animals || []);
        setLoaded(true);
      });
    }
    return () => window.clearTimeout(focusId);
  }, [open, loaded]);

  const results = useMemo<PaletteResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteResult[] = [];

    const matchedNav = navItems.filter(
      (n) => !q || n.label.toLowerCase().includes(q) || n.section.toLowerCase().includes(q)
    );
    for (const n of matchedNav.slice(0, q ? 6 : 8)) {
      list.push({
        key: `nav-${n.id}`,
        title: n.label,
        subtitle: n.section,
        group: 'Pages',
        icon: n.icon,
        onSelect: () => {
          n.onSelect();
          onClose();
        },
      });
    }

    if (q.length >= 1) {
      const matchedFarms = farms
        .filter((f) =>
          [f.name, f.herdNumber || '', f.county || '', f.subCounty || '']
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 5);
      for (const f of matchedFarms) {
        list.push({
          key: `farm-${f.id}`,
          title: f.name,
          subtitle: `${f.county || 'Kenya'}${f.subCounty ? `, ${f.subCounty}` : ''}`,
          group: 'Farms',
          icon: Building2,
          badge: f.herdNumber || undefined,
          onSelect: () => {
            onOpenFarm(f.id);
            onClose();
          },
        });
      }

      const matchedAnimals = animals
        .filter((a) =>
          [a.name, a.kNumber || '', a.earTag || '', a.tempRef || '', a.regNumber || '']
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 6);
      for (const a of matchedAnimals) {
        list.push({
          key: `animal-${a.id}`,
          title: a.name,
          subtitle: `Ear tag ${a.earTag} · ${a.animalClass}`,
          group: 'Animals',
          icon: PawPrint,
          badge: a.kNumber || a.tempRef || undefined,
          onSelect: () => {
            onOpenAnimal(a.id);
            onClose();
          },
        });
      }
    }

    return list;
  }, [query, navItems, farms, animals, onClose, onOpenFarm, onOpenAnimal]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, activeIndex, onClose]);

  if (!open) return null;

  const grouped: Array<{ group: PaletteResult['group']; items: Array<PaletteResult & { idx: number }> }> = [];
  results.forEach((item, idx) => {
    let bucket = grouped.find((g) => g.group === item.group);
    if (!bucket) {
      bucket = { group: item.group, items: [] };
      grouped.push(bucket);
    }
    bucket.items.push({ ...item, idx });
  });

  return (
    <div
      className="no-print fixed inset-0 z-[80] flex items-start justify-center pt-[10vh] px-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div
        className="klba-pop-enter w-full max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 border-b border-[var(--line)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, farm, herd number, or animal K number..."
            className="w-full py-3.5 text-[14.5px] bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="klba-kbd shrink-0">ESC</kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2 space-y-3">
          {results.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[var(--text-muted)]">
              No matching pages, farms, or animals for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            grouped.map(({ group, items }) => (
              <div key={group}>
                <p className="px-2.5 pb-1 text-[11.5px] font-semibold text-[var(--text-muted)]">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = item.idx === activeIndex;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onMouseEnter={() => setActiveIndex(item.idx)}
                        onClick={item.onSelect}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          active
                            ? 'bg-[#B0E888]/35 text-[var(--text-primary)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)] flex items-center justify-center shrink-0 text-[var(--text-muted)]">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold truncate">{item.title}</p>
                            <p className="text-[12px] text-[var(--text-muted)] truncate">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.badge && (
                            <span className="font-mono text-[11.5px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)] border border-[var(--line)] text-[var(--text-primary)] tabular-nums">
                              {item.badge}
                            </span>
                          )}
                          <ArrowRight
                            className={`w-3.5 h-3.5 transition-opacity ${
                              active ? 'opacity-80' : 'opacity-0'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-[var(--line)] bg-[var(--bg-surface-muted)]/60 text-[12px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="klba-kbd">↑</kbd>
              <kbd className="klba-kbd">↓</kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="klba-kbd">
                <CornerDownLeft className="w-3 h-3 inline" />
              </kbd>
              <span>Open</span>
            </span>
          </div>
          <span>Search farms, K numbers &amp; pages</span>
        </div>
      </div>
    </div>
  );
}
