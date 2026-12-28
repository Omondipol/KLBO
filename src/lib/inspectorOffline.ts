import type { AnimalClass, Sex } from '../domain/types';

export interface CapturedInspectorPhoto {
  id: string;
  dataUrl: string;
  capturedAt: string; // preserved original timestamp ISO string
  gps: { lat: number; lng: number } | null; // preserved original GPS
  sizeBytes: number;
  originalSizeBytes: number;
}

export interface QueuedInspectionSubmission {
  vrId: string;
  animalName: string;
  farmName: string;
  queuedAt: string;
  reason: 'offline' | 'data_saver_waiting_wifi' | 'network_error';
  payload: {
    notes: string;
    gps?: { lat: number; lng: number };
    structuredPhotos: {
      dataUrl: string;
      capturedAt: string;
      gps: { lat: number; lng: number } | null;
    }[];
    confirmedBreedId: string;
    confirmedSex: Sex;
    confirmedEarTag: string;
    confirmedClass: AnimalClass;
    requirePhotos: true;
  };
}

const DATA_SAVER_KEY = 'klba-inspector-data-saver-wifi-only';
const FALLBACK_QUEUE_KEY = 'klba-inspector-offline-queue';
const DB_NAME = 'klba-inspector-db';
const STORE_NAME = 'pending-visits';

export function getDataSaverEnabled(): boolean {
  try {
    const val = localStorage.getItem(DATA_SAVER_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setDataSaverEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(DATA_SAVER_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

export function isWifiAvailable(): boolean {
  if (typeof navigator === 'undefined') return true;
  if (!navigator.onLine) return false;
  const conn = (navigator as unknown as { connection?: NetworkInformationLike }).connection;
  if (!conn) return true; // Browser doesn't expose connection type; allow upload when online
  if (conn.saveData) return false;
  if (conn.type === 'cellular' || conn.type === 'none' || conn.type === 'bluetooth') {
    return false;
  }
  return true;
}

export function shouldHoldForDataSaver(): boolean {
  return getDataSaverEnabled() && navigator.onLine && !isWifiAvailable();
}

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'vrId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackQueue(): QueuedInspectionSubmission[] {
  try {
    const raw = localStorage.getItem(FALLBACK_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(items: QueuedInspectionSubmission[]): void {
  try {
    localStorage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export async function listQueuedInspections(): Promise<QueuedInspectionSubmission[]> {
  const db = await openQueueDb();
  if (!db) return readFallbackQueue();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as QueuedInspectionSubmission[]) || []);
      req.onerror = () => resolve(readFallbackQueue());
    } catch {
      resolve(readFallbackQueue());
    }
  });
}

export async function saveQueuedInspection(
  item: QueuedInspectionSubmission
): Promise<void> {
  const db = await openQueueDb();
  if (!db) {
    const current = readFallbackQueue().filter((x) => x.vrId !== item.vrId);
    current.unshift(item);
    writeFallbackQueue(current);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        const current = readFallbackQueue().filter((x) => x.vrId !== item.vrId);
        current.unshift(item);
        writeFallbackQueue(current);
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export async function removeQueuedInspection(vrId: string): Promise<void> {
  const db = await openQueueDb();
  if (!db) {
    writeFallbackQueue(readFallbackQueue().filter((x) => x.vrId !== vrId));
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(vrId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Capture current device GPS coordinates once (with fast timeout so field UX never stalls).
 */
export function captureDeviceGps(
  timeoutMs = 5000
): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 }
    );
  });
}

/**
 * Compress a photo on the phone via HTML5 canvas while preserving the original
 * capture timestamp and GPS coordinates.
 */
export async function compressPhotoKeepMeta(
  file: File,
  originalGps: { lat: number; lng: number } | null,
  originalTimestamp?: string
): Promise<CapturedInspectorPhoto> {
  const capturedAt =
    originalTimestamp ||
    (file.lastModified ? new Date(file.lastModified).toISOString() : new Date().toISOString());

  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image for compression.'));
    el.src = originalDataUrl;
  });

  const MAX_DIM = 1280;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > MAX_DIM || height > MAX_DIM) {
    if (width >= height) {
      height = Math.round((height * MAX_DIM) / width);
      width = MAX_DIM;
    } else {
      width = Math.round((width * MAX_DIM) / height);
      height = MAX_DIM;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not prepare image compressor.');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.72);
  const base64Part = compressedDataUrl.split(',')[1] || '';
  const sizeBytes = Math.ceil((base64Part.length * 3) / 4);

  return {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dataUrl: compressedDataUrl,
    capturedAt,
    gps: originalGps,
    sizeBytes,
    originalSizeBytes: file.size,
  };
}
