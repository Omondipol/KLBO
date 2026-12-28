import { useCallback, useEffect, useState } from 'react';

const CACHE_PREFIX = 'klba_cache_v1:';
const DATA_SAVER_KEY = 'klba_data_saver_v1';

export interface CachedEntry<T> {
  data: T;
  savedAt: string;
}

export function readCached<T>(key: string): CachedEntry<T> | null {
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (!parsed || !('data' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCached<T>(key: string, data: T): void {
  try {
    const entry: CachedEntry<T> = { data, savedAt: new Date().toISOString() };
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors on small devices
  }
}

export function clearFarmerCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function getDataSaverPref(): boolean {
  try {
    return window.localStorage.getItem(DATA_SAVER_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDataSaverPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(DATA_SAVER_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent('klba-data-saver-changed', { detail: enabled }));
  } catch {
    // ignore
  }
}

export function useDataSaver(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? getDataSaverPref() : false
  );

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setEnabled(Boolean(custom.detail));
    };
    window.addEventListener('klba-data-saver-changed', handler);
    return () => window.removeEventListener('klba-data-saver-changed', handler);
  }, []);

  const update = useCallback((next: boolean) => {
    setEnabled(next);
    setDataSaverPref(next);
  }, []);

  return [enabled, update];
}
