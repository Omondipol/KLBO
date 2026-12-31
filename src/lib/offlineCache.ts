import { useCallback, useEffect, useState } from 'react';

const CACHE_PREFIX = 'klba_cache_v1:';
const DATA_SAVER_OVERRIDE_KEY = 'klba_data_saver_override_v2';
const LEGACY_DATA_SAVER_KEY = 'klba_data_saver_v1';
const DATA_SAVER_EVENT = 'klba-data-saver-changed';

export type NetworkKind = 'wifi' | 'metered' | 'unknown';

export interface DataSaverState {
  enabled: boolean;
  /** True when the current state came from automatic network detection rather than a manual click. */
  isAuto: boolean;
  network: NetworkKind;
}

interface DataSaverOverride {
  enabled: boolean;
  /** Network kind at the time the user manually toggled Data Saver. */
  forNetwork: NetworkKind;
}

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
  addEventListener?: (type: 'change', listener: () => void) => void;
  removeEventListener?: (type: 'change', listener: () => void) => void;
}

function getNetworkConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

/**
 * Classifies the active network connection for automatic Data Saver behavior:
 * - 'metered': browser reports Data Saver mode, cellular/wimax/bluetooth link, or slow 2G/3G bundle link
 * - 'wifi': browser reports Wi-Fi or Ethernet without OS Data Saver
 * - 'unknown': browser does not expose connection type (defaults Data Saver OFF unless user turns it on)
 */
export function detectNetworkKind(): NetworkKind {
  const conn = getNetworkConnection();
  if (!conn) return 'unknown';

  if (conn.saveData === true) return 'metered';

  const type = typeof conn.type === 'string' ? conn.type.toLowerCase() : '';
  if (type === 'cellular' || type === 'wimax' || type === 'bluetooth') {
    return 'metered';
  }
  if (type === 'wifi' || type === 'ethernet') {
    return 'wifi';
  }

  // Fallback when conn.type isn't exposed: slow effectiveType indicates constrained/bundled data
  const effective = typeof conn.effectiveType === 'string' ? conn.effectiveType.toLowerCase() : '';
  if (effective === 'slow-2g' || effective === '2g' || effective === '3g') {
    return 'metered';
  }

  return 'unknown';
}

function readOverride(): DataSaverOverride | null {
  try {
    const raw = window.localStorage.getItem(DATA_SAVER_OVERRIDE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DataSaverOverride>;
    if (
      typeof parsed?.enabled === 'boolean' &&
      (parsed.forNetwork === 'wifi' || parsed.forNetwork === 'metered' || parsed.forNetwork === 'unknown')
    ) {
      return { enabled: parsed.enabled, forNetwork: parsed.forNetwork };
    }
    return null;
  } catch {
    return null;
  }
}

function writeOverride(override: DataSaverOverride | null): void {
  try {
    if (override === null) {
      window.localStorage.removeItem(DATA_SAVER_OVERRIDE_KEY);
    } else {
      window.localStorage.setItem(DATA_SAVER_OVERRIDE_KEY, JSON.stringify(override));
    }
    // Keep legacy key mirrored for any external readers
    const state = getDataSaverState();
    window.localStorage.setItem(LEGACY_DATA_SAVER_KEY, state.enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * Resolves effective Data Saver state:
 * - If the user manually toggled it for the current network type, respect their choice.
 * - Otherwise (or after switching between Wi-Fi and metered data), turn ON automatically
 *   for metered/mobile bundles and stay OFF for Wi-Fi / unknown connections.
 */
export function getDataSaverState(): DataSaverState {
  const network = detectNetworkKind();
  const override = typeof window !== 'undefined' ? readOverride() : null;

  if (override) {
    // Clear override when moving across known networks (Wi-Fi <-> metered) so auto-detection resumes naturally
    const switchedNetwork =
      (override.forNetwork === 'wifi' && network === 'metered') ||
      (override.forNetwork === 'metered' && network === 'wifi');
    if (!switchedNetwork) {
      return { enabled: override.enabled, isAuto: false, network };
    }
  }

  return {
    enabled: network === 'metered',
    isAuto: true,
    network,
  };
}

function emitDataSaverChanged(): void {
  if (typeof window === 'undefined') return;
  const state = getDataSaverState();
  window.dispatchEvent(new CustomEvent<DataSaverState>(DATA_SAVER_EVENT, { detail: state }));
}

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
  return getDataSaverState().enabled;
}

export function setDataSaverPref(enabled: boolean): void {
  try {
    const network = detectNetworkKind();
    writeOverride({ enabled, forNetwork: network });
    emitDataSaverChanged();
  } catch {
    // ignore
  }
}

export function resetDataSaverToAuto(): void {
  try {
    writeOverride(null);
    emitDataSaverChanged();
  } catch {
    // ignore
  }
}

export function useDataSaverState(): DataSaverState & {
  setEnabled: (enabled: boolean) => void;
  resetAuto: () => void;
} {
  const [state, setState] = useState<DataSaverState>(() =>
    typeof window !== 'undefined'
      ? getDataSaverState()
      : { enabled: false, isAuto: true, network: 'unknown' }
  );

  useEffect(() => {
    const syncState = () => {
      const next = getDataSaverState();
      // If a network switch invalidated the old manual override, persist clearing it
      const override = readOverride();
      if (override && next.isAuto) {
        writeOverride(null);
      }
      setState(next);
    };

    const handleCustom = () => syncState();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === DATA_SAVER_OVERRIDE_KEY || e.key === LEGACY_DATA_SAVER_KEY) {
        syncState();
      }
    };

    window.addEventListener(DATA_SAVER_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('online', syncState);
    window.addEventListener('offline', syncState);

    const conn = getNetworkConnection();
    conn?.addEventListener?.('change', syncState);

    // Run once on mount in case network state settled after SSR/hydration
    syncState();

    return () => {
      window.removeEventListener(DATA_SAVER_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('online', syncState);
      window.removeEventListener('offline', syncState);
      conn?.removeEventListener?.('change', syncState);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setDataSaverPref(next);
    setState(getDataSaverState());
  }, []);

  const resetAuto = useCallback(() => {
    resetDataSaverToAuto();
    setState(getDataSaverState());
  }, []);

  return { ...state, setEnabled, resetAuto };
}

export function useDataSaver(): [boolean, (enabled: boolean) => void] {
  const { enabled, setEnabled } = useDataSaverState();
  return [enabled, setEnabled];
}
