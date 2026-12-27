import type { PlatingLevel, VariationKey } from '../types/plan';

export interface VisualAsset {
  imageUrl: string;
  sourceKind: 'generated' | 'web_photo' | 'user_upload';
  credit?: string;
  sourcePageUrl?: string;
  modelUsed?: string;
  updatedAt: number;
}

const DB_NAME = 'tablecraft_visual_assets_v1';
const STORE_NAME = 'visuals';
const memoryMirror = new Map<string, VisualAsset>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydrated = false;

export function dishVisualKey(
  projectId: string,
  dishId: string,
  level: PlatingLevel,
  variant: VariationKey,
): string {
  return `dish|${projectId}|${dishId}|${level}|${variant}`;
}

export function tablescapeVisualKey(projectId: string, variant: VariationKey): string {
  return `table|${projectId}|${variant}`;
}

function openVisualDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function hydrateVisualStore(onHydrated?: () => void): Promise<void> {
  if (hydrated) return;
  const db = await openVisualDb();
  if (!db) {
    hydrated = true;
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.value) {
            memoryMirror.set(cursor.key, cursor.value as VisualAsset);
          }
          cursor.continue();
        } else {
          hydrated = true;
          if (onHydrated) onHydrated();
          resolve();
        }
      };
      req.onerror = () => {
        hydrated = true;
        resolve();
      };
    } catch {
      hydrated = true;
      resolve();
    }
  });
}

export function getVisualAsset(key: string): VisualAsset | undefined {
  return memoryMirror.get(key);
}

export function hasAnyProjectVisuals(projectId: string, dishIds: string[]): boolean {
  for (const id of dishIds) {
    for (const lvl of ['Effortless', 'Elevated', 'Stretch'] as const) {
      for (const v of ['A', 'B', 'C'] as const) {
        if (memoryMirror.has(dishVisualKey(projectId, id, lvl, v))) return true;
      }
    }
  }
  return false;
}

export function setVisualAsset(key: string, asset: VisualAsset): void {
  memoryMirror.set(key, asset);
  void openVisualDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(asset, key);
    } catch {
      // Ignore storage quota errors — memoryMirror keeps current session intact
    }
  });
}

export function deleteVisualAsset(key: string): void {
  memoryMirror.delete(key);
  void openVisualDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
    } catch {
      // Ignore storage errors
    }
  });
}

export function clearVisualMemoryForTests(): void {
  memoryMirror.clear();
}
