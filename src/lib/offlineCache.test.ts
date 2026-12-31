import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectNetworkKind,
  getDataSaverState,
  resetDataSaverToAuto,
  setDataSaverPref,
} from './offlineCache';

function installMockBrowser(connection?: {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}) {
  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, v);
    },
    removeItem: (k: string) => {
      storage.delete(k);
    },
    clear: () => storage.clear(),
    key: (i: number) => Array.from(storage.keys())[i] ?? null,
    get length() {
      return storage.size;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: mockLocalStorage,
      dispatchEvent: () => true,
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      onLine: true,
      connection,
    },
  });
  return {
    setConnection(next?: { type?: string; effectiveType?: string; saveData?: boolean }) {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          connection: next,
        },
      });
    },
  };
}

test('detectNetworkKind identifies metered/bundles vs Wi-Fi vs unknown', () => {
  const env = installMockBrowser({ type: 'cellular', effectiveType: '4g', saveData: false });
  assert.equal(detectNetworkKind(), 'metered');

  env.setConnection({ type: 'wifi', effectiveType: '4g', saveData: false });
  assert.equal(detectNetworkKind(), 'wifi');

  env.setConnection({ type: 'wifi', effectiveType: '4g', saveData: true });
  assert.equal(detectNetworkKind(), 'metered');

  env.setConnection({ type: 'ethernet', effectiveType: '4g' });
  assert.equal(detectNetworkKind(), 'wifi');

  env.setConnection({ effectiveType: '3g' });
  assert.equal(detectNetworkKind(), 'metered');

  env.setConnection({ effectiveType: '2g' });
  assert.equal(detectNetworkKind(), 'metered');

  env.setConnection({ effectiveType: '4g' });
  assert.equal(detectNetworkKind(), 'unknown');

  env.setConnection(undefined);
  assert.equal(detectNetworkKind(), 'unknown');
});

test('Data Saver turns ON automatically on metered data, stays OFF on Wi-Fi, respects manual toggle, and resets on network switch', () => {
  const env = installMockBrowser({ type: 'wifi', effectiveType: '4g', saveData: false });
  resetDataSaverToAuto();

  // Wi-Fi default: OFF (Auto)
  assert.deepEqual(getDataSaverState(), { enabled: false, isAuto: true, network: 'wifi' });

  // Switch to cellular/bundles: ON automatically
  env.setConnection({ type: 'cellular', effectiveType: '4g', saveData: false });
  assert.deepEqual(getDataSaverState(), { enabled: true, isAuto: true, network: 'metered' });

  // User manually turns OFF while on mobile bundles: respects choice
  setDataSaverPref(false);
  assert.deepEqual(getDataSaverState(), { enabled: false, isAuto: false, network: 'metered' });

  // Switch back to Wi-Fi: clears old cellular override and resumes auto (OFF)
  env.setConnection({ type: 'wifi', effectiveType: '4g', saveData: false });
  assert.deepEqual(getDataSaverState(), { enabled: false, isAuto: true, network: 'wifi' });

  // User manually turns ON while on Wi-Fi: respects choice
  setDataSaverPref(true);
  assert.deepEqual(getDataSaverState(), { enabled: true, isAuto: false, network: 'wifi' });

  // Switch to metered again: auto ON
  env.setConnection({ type: 'cellular', effectiveType: '3g', saveData: false });
  assert.deepEqual(getDataSaverState(), { enabled: true, isAuto: true, network: 'metered' });
});
