/**
 * Lightweight, quota-safe search query tracker for OPAC, Ruang Baca Virtual, and Koleksi.
 * Stores aggregated search stats in localStorage (zero Firestore writes on keystrokes)
 * so "Laporan Buku yang Sering Dicari" always reflects real user searches.
 */

export type SearchLogSource = 'OPAC' | 'RUANG_BACA' | 'KOLEKSI';

export interface BookSearchStatEntry {
  normalized: string;
  query: string;
  count: number;
  sourceCounts: Partial<Record<SearchLogSource, number>>;
  lastSource: SearchLogSource;
  lastResultCount: number;
  lastSearchedAt: string;
  lastReaderName?: string;
}

const STORAGE_KEY = 'siperpus_book_search_stats_v1';
const MAX_ENTRIES = 300;
const EVENT_NAME = 'siperpus:search-stats-updated';

function readMap(): Record<string, BookSearchStatEntry> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, BookSearchStatEntry>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const entries = Object.values(map);
    if (entries.length > MAX_ENTRIES) {
      entries.sort((a, b) => b.count - a.count || b.lastSearchedAt.localeCompare(a.lastSearchedAt));
      const trimmed: Record<string, BookSearchStatEntry> = {};
      for (const e of entries.slice(0, MAX_ENTRIES)) {
        trimmed[e.normalized] = e;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EVENT_NAME));
    }
  } catch {
    // Best-effort local tracking
  }
}

export function recordBookSearch(params: {
  query: string;
  source: SearchLogSource;
  resultCount?: number;
  readerName?: string;
}): void {
  const clean = String(params.query || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 3) return;
  // Ignore pure punctuation/numbers
  if (!/[a-zA-Z\u00C0-\u024F\u0600-\u06FF]{2,}/.test(clean)) return;
  const normalized = clean.toLowerCase().slice(0, 80);

  const map = readMap();
  const prev = map[normalized];
  const now = new Date().toISOString();
  const sourceCounts: Partial<Record<SearchLogSource, number>> = {
    ...(prev?.sourceCounts || {}),
    [params.source]: Number(prev?.sourceCounts?.[params.source] || 0) + 1,
  };

  map[normalized] = {
    normalized,
    query: clean.slice(0, 80),
    count: (prev?.count || 0) + 1,
    sourceCounts,
    lastSource: params.source,
    lastResultCount: typeof params.resultCount === 'number' ? params.resultCount : prev?.lastResultCount ?? 0,
    lastSearchedAt: now,
    lastReaderName: params.readerName || prev?.lastReaderName || undefined,
  };
  writeMap(map);
}

export function getBookSearchStats(): BookSearchStatEntry[] {
  return Object.values(readMap()).sort(
    (a, b) => b.count - a.count || b.lastSearchedAt.localeCompare(a.lastSearchedAt)
  );
}

export function subscribeBookSearchStats(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}
