/**
 * Shared high-speed client cache for /api/sibi/books (Ruang Baca Virtual).
 * Uses in-memory cache + IndexedDB persistence + in-flight request deduplication
 * so both PortalPublikView and RuangBacaVirtualSibi load 11,700+ ebooks nearly
 * instantaneously without redundant downloads or double JSON parsing.
 */

const IDB_NAME = 'siperpus_sibi_catalog_v1';
const IDB_STORE = 'catalog';
const IDB_KEY = 'latest_v13';
const LEGACY_IDB_KEYS = ['latest_v8', 'latest_v9', 'latest_v10', 'latest_v11', 'latest_v12'];
const MEMORY_TTL_MS = 60 * 1000; // 1 min fresh in RAM before silent ETag check
const IDB_STALE_MS = 15 * 1000;  // 15 sec before silent ETag revalidation
const IDB_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 h max offline fallback

interface CachedPayload {
  books: any[];
  ts: number;
  etag?: string;
}

let memoryCache: CachedPayload | null = null;
let inFlightPromise: Promise<any[]> | null = null;
let backgroundRevalidateInFlight = false;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(): Promise<CachedPayload | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as CachedPayload | undefined;
        if (val && Array.isArray(val.books) && val.books.length > 0 && typeof val.ts === 'number') {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(payload: CachedPayload): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(payload, IDB_KEY);
    for (const oldKey of LEGACY_IDB_KEYS) {
      store.delete(oldKey);
    }
  } catch {
    // Best-effort cache write
  }
}

async function fetchFromServer(forceRefresh: boolean, knownEtag?: string): Promise<any[]> {
  const headers: Record<string, string> = {};
  if (!forceRefresh && knownEtag) {
    headers['If-None-Match'] = knownEtag;
  }
  const url = forceRefresh ? '/api/sibi/books?refresh=true' : '/api/sibi/books?v=13';
  const res = await fetch(url, { headers, cache: 'no-cache' });

  if (res.status === 304 && memoryCache?.books?.length) {
    memoryCache = { ...memoryCache, ts: Date.now() };
    writeToIdb(memoryCache).catch(() => {});
    return memoryCache.books;
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data?.books) || data.books.length === 0) {
    throw new Error(data?.error || 'Data katalog Ruang Baca Virtual kosong.');
  }

  const nextPayload: CachedPayload = {
    books: data.books,
    ts: Date.now(),
    etag: res.headers.get('etag') || undefined,
  };
  memoryCache = nextPayload;
  writeToIdb(nextPayload).catch(() => {});
  return nextPayload.books;
}

/**
 * Returns the cached catalog synchronously if already warm in RAM.
 */
export function getSibiCatalogSnapshot(): any[] | null {
  if (memoryCache && memoryCache.books.length > 0) {
    return memoryCache.books;
  }
  return null;
}

/**
 * Fast cached loader with:
 * - Immediate RAM hit (<1ms)
 * - Fast IndexedDB hit (~15-35ms) across reloads + silent background refresh if stale
 * - Deduplicated network fetch so multiple views share a single request
 */
export async function loadSibiCatalogCached(
  forceRefresh = false,
  onBackgroundUpdate?: (books: any[]) => void
): Promise<any[]> {
  // 1. Fresh RAM hit
  if (
    !forceRefresh &&
    memoryCache &&
    memoryCache.books.length > 0 &&
    Date.now() - memoryCache.ts < MEMORY_TTL_MS
  ) {
    return memoryCache.books;
  }

  // 2. IndexedDB hit across page reloads
  if (!forceRefresh && !inFlightPromise) {
    const idbPayload = await readFromIdb();
    if (
      idbPayload &&
      idbPayload.books.length > 0 &&
      Date.now() - idbPayload.ts < IDB_MAX_AGE_MS
    ) {
      memoryCache = idbPayload;
      if (Date.now() - idbPayload.ts > IDB_STALE_MS && !backgroundRevalidateInFlight) {
        backgroundRevalidateInFlight = true;
        fetchFromServer(false, idbPayload.etag)
          .then((fresh) => {
            if (onBackgroundUpdate && fresh.length > 0) {
              onBackgroundUpdate(fresh);
            }
          })
          .catch(() => {})
          .finally(() => {
            backgroundRevalidateInFlight = false;
          });
      }
      return idbPayload.books;
    }
  }

  // 3. Deduplicated network fetch
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  const req = fetchFromServer(forceRefresh, memoryCache?.etag).finally(() => {
    if (inFlightPromise === req) {
      inFlightPromise = null;
    }
  });
  inFlightPromise = req;
  return req;
}
