/**
 * Service to resolve or generate the first page (Halaman Pertama) of an eBook PDF
 * as a book cover thumbnail — optimized for large PDF files (20MB–200MB+).
 *
 * Key optimizations for large files:
 * 1. Google Drive PDF links: uses instant Google thumbnail CDN (zero PDF download).
 * 2. Direct PDF URLs: probes HTTP Range support via HEAD, then uses PDF.js HTTP Range
 *    streaming (`rangeChunkSize: 65536`, `disableAutoFetch: true`) so ONLY ~150–400KB
 *    is fetched to render Page 1 even for a 100MB PDF!
 * 3. Concurrency queue (max 2 simultaneous PDF Page-1 renders) so catalog browsing
 *    remains snappy without saturating network or CPU.
 * 4. Persistent thumbnail cache in memory + localStorage (up to 120 lightweight JPEG covers).
 */

import { isFlipbookUrl } from '../utils/karyaEmbedHelper';

const CACHE_KEY = 'smasa_pdf_page1_thumbs_v2';
const MAX_MEMORY_THUMBS = 80;
const memoryCache = new Map<string, string>();
const failedCache = new Set<string>();

// Purge legacy bloated base64 thumbnail caches from localStorage so browser storage stays fast
try {
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem('smasa_pdf_page1_thumbs');
  }
} catch {}

function saveToLocalStorage() {
  // Keep thumbnails strictly in fast bounded RAM cache (avoid synchronous multi-MB localStorage serialization)
  if (memoryCache.size > MAX_MEMORY_THUMBS) {
    const excess = memoryCache.size - MAX_MEMORY_THUMBS;
    const keys = memoryCache.keys();
    for (let i = 0; i < excess; i++) {
      const k = keys.next().value;
      if (k !== undefined) memoryCache.delete(k);
    }
  }
}

/**
 * Extracts Google Drive File ID from various URL patterns
 */
export function extractGoogleDriveId(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  const m =
    trimmed.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
    trimmed.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
    trimmed.match(/drive\.google\.com\/uc\?id=([^&#]+)/i) ||
    trimmed.match(/drive\.google\.com\/thumbnail\?id=([^&#]+)/i) ||
    trimmed.match(/lh3\.googleusercontent\.com\/d\/([^=/?#]+)/i) ||
    trimmed.match(/drive\.usercontent\.google\.com\/download\?id=([^&#]+)/i) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{20,})/i);
  return m ? m[1] : '';
}

export function getGoogleDriveThumbnailUrl(driveId: string): string {
  return `https://lh3.googleusercontent.com/d/${driveId}=w600`;
}

export function getGoogleDriveAlternateThumbnailUrl(driveId: string): string {
  return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
}

/**
 * Normalizes any Google Drive link (preview, view, edit, uc?id, thumbnail)
 * into a direct high-res thumbnail URL: https://drive.google.com/thumbnail?id=...&sz=w600
 */
export function formatDriveCoverUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  const driveId = extractGoogleDriveId(trimmed);
  if (driveId && (trimmed.includes('drive.google.com') || trimmed.includes('googleusercontent.com'))) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
  }
  return trimmed;
}

let pdfJsLoadingPromise: Promise<any> | null = null;

export function loadPdfJs(): Promise<any> {
  if (typeof window !== 'undefined' && (window as any).pdfjsLib) {
    return Promise.resolve((window as any).pdfjsLib);
  }
  if (pdfJsLoadingPromise) return pdfJsLoadingPromise;

  pdfJsLoadingPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.async = true;
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(lib);
      } else {
        pdfJsLoadingPromise = null;
        reject(new Error('pdfjsLib not defined on window'));
      }
    };
    script.onerror = (err) => {
      pdfJsLoadingPromise = null;
      reject(err);
    };
    document.head.appendChild(script);
  });

  return pdfJsLoadingPromise;
}

// Strict concurrency limiter (max 2 PDF cover renders at once) with reader-priority pause
const MAX_CONCURRENT_COVERS = 2;
let runningCovers = 0;
let thumbnailQueuePaused = false;
const coverQueue: Array<() => void> = [];

function drainCoverQueue() {
  while (!thumbnailQueuePaused && runningCovers < MAX_CONCURRENT_COVERS && coverQueue.length > 0) {
    const next = coverQueue.shift();
    if (next) next();
  }
}

/**
 * Pauses background catalog PDF thumbnail extraction while the user is actively
 * reading a book so 100% of network bandwidth & PDF.js worker capacity goes to the reader.
 */
export function setThumbnailQueuePaused(paused: boolean): void {
  thumbnailQueuePaused = paused;
  if (!paused) {
    drainCoverQueue();
  }
}

function acquireCoverSlot(): Promise<void> {
  if (!thumbnailQueuePaused && runningCovers < MAX_CONCURRENT_COVERS) {
    runningCovers++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    coverQueue.push(() => {
      runningCovers++;
      resolve();
    });
  });
}

function releaseCoverSlot() {
  runningCovers = Math.max(0, runningCovers - 1);
  drainCoverQueue();
}

const prewarmedPdfUrls = new Map<string, number>();

/**
 * Quietly pre-warms the server's resolved URL + byte-range metadata cache (0 body bytes)
 * so clicking "Baca" opens even 500MB+ Google Drive or institutional PDFs much faster.
 */
export function prewarmPdfUrl(pdfUrl?: string | null, title = 'EBook'): void {
  if (typeof window === 'undefined' || !pdfUrl || !pdfUrl.trim()) return;
  const cleanUrl = pdfUrl.trim();
  if (
    cleanUrl.endsWith('.html') ||
    cleanUrl.endsWith('.epub') ||
    cleanUrl.endsWith('.mobi') ||
    cleanUrl.includes('/view/subjects/') ||
    cleanUrl.includes('ebooksunnah.com') ||
    isFlipbookUrl(cleanUrl)
  ) {
    return;
  }
  const lastWarmed = prewarmedPdfUrls.get(cleanUrl) || 0;
  if (Date.now() - lastWarmed < 5 * 60 * 1000) return;
  prewarmedPdfUrls.set(cleanUrl, Date.now());

  const proxyUrl = cleanUrl.startsWith('/') && !cleanUrl.startsWith('//')
    ? cleanUrl
    : `/api/sibi/pdf?url=${encodeURIComponent(cleanUrl)}&mode=inline&title=${encodeURIComponent(title)}`;
  fetch(proxyUrl, { method: 'HEAD' }).catch(() => {});
}

const activeTasks = new Map<string, Promise<string | null>>();
const MAX_NON_RANGE_PDF_BYTES = 12 * 1024 * 1024; // 12MB cap only when Range requests are NOT supported

/**
 * Resolve Page 1 cover from PDF URL using HTTP Range streaming (fast even for 500MB+ PDFs)
 */
export async function getPdfFirstPageCover(pdfUrl?: string | null): Promise<string | null> {
  if (!pdfUrl || !pdfUrl.trim()) return null;
  const cleanUrl = pdfUrl.trim();

  // 1. Check in-memory cache
  if (memoryCache.has(cleanUrl)) {
    return memoryCache.get(cleanUrl)!;
  }

  // Avoid retrying known-failed URLs repeatedly during scrolling
  if (failedCache.has(cleanUrl)) {
    return null;
  }

  // 2. Check Google Drive ID (instant Google thumbnail CDN, zero PDF bytes downloaded)
  const driveId = extractGoogleDriveId(cleanUrl);
  if (driveId) {
    const thumbUrl = getGoogleDriveThumbnailUrl(driveId);
    memoryCache.set(cleanUrl, thumbUrl);
    return thumbUrl;
  }

  // Skip HTML pages, external flipbooks & non-PDF ebook formats
  if (
    cleanUrl.endsWith('.html') ||
    cleanUrl.endsWith('.epub') ||
    cleanUrl.endsWith('.mobi') ||
    cleanUrl.includes('/view/subjects/') ||
    cleanUrl.includes('ebooksunnah.com') ||
    isFlipbookUrl(cleanUrl)
  ) {
    failedCache.add(cleanUrl);
    return null;
  }

  // 3. Deduplicate active render tasks
  if (activeTasks.has(cleanUrl)) {
    return activeTasks.get(cleanUrl)!;
  }

  const task = (async () => {
    await acquireCoverSlot();
    let loadingTask: any = null;
    let pdfDoc: any = null;
    try {
      const proxyFetchUrl = cleanUrl.startsWith('/') && !cleanUrl.startsWith('//')
        ? cleanUrl
        : `/api/sibi/pdf?url=${encodeURIComponent(cleanUrl)}`;

      // Fast HEAD probe to check size & Range support (0 bytes body)
      let supportsRange = false;
      let contentLength = 0;
      try {
        const headController = new AbortController();
        const headTimer = setTimeout(() => headController.abort(), 6000);
        const headRes = await fetch(proxyFetchUrl, {
          method: 'HEAD',
          signal: headController.signal,
        });
        clearTimeout(headTimer);
        if (!headRes.ok) {
          failedCache.add(cleanUrl);
          return null;
        }
        const acceptRanges = (headRes.headers.get('accept-ranges') || '').toLowerCase();
        contentLength = Number(headRes.headers.get('content-length') || 0);
        supportsRange = acceptRanges.includes('bytes');
      } catch {
        // Proceed optimistically with range streaming enabled
        supportsRange = true;
      }

      // If server doesn't support Range AND file is > 12MB, don't choke user's bandwidth for a thumbnail
      if (!supportsRange && contentLength > MAX_NON_RANGE_PDF_BYTES) {
        failedCache.add(cleanUrl);
        return null;
      }

      const pdfjs = await loadPdfJs();

      // Use pure HTTP 206 Byte-Range streaming (disableStream: true when Range is supported, disableAutoFetch: true)
      // so ONLY the bytes required for Page 1 (~150-400KB) are downloaded even on 500MB+ PDFs!
      loadingTask = pdfjs.getDocument({
        url: proxyFetchUrl,
        length: contentLength > 0 ? contentLength : undefined,
        rangeChunkSize: contentLength > 50 * 1024 * 1024 ? 131072 : 65536,
        disableRange: false,
        disableAutoFetch: true,
        disableStream: supportsRange,
        disableFontFace: true,
        isEvalSupported: false,
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('PDF cover timeout')), 15000)
      );

      pdfDoc = await Promise.race([loadingTask.promise, timeoutPromise]);
      const page = await pdfDoc.getPage(1);

      // Render crisp, lightweight cover (~260px wide -> ~15–25KB JPEG)
      const unscaledViewport = page.getViewport({ scale: 1.0 });
      const scale = Math.min(1.6, Math.max(0.45, 260 / unscaledViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return null;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await Promise.race([
        page.render({ canvasContext: ctx, viewport }).promise,
        timeoutPromise,
      ]);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      // Free canvas memory immediately
      canvas.width = 0;
      canvas.height = 0;

      memoryCache.set(cleanUrl, dataUrl);
      saveToLocalStorage();
      return dataUrl;
    } catch {
      failedCache.add(cleanUrl);
      return null;
    } finally {
      try {
        if (pdfDoc && typeof pdfDoc.destroy === 'function') await pdfDoc.destroy();
      } catch {}
      try {
        if (loadingTask && typeof loadingTask.destroy === 'function') await loadingTask.destroy();
      } catch {}
      releaseCoverSlot();
      activeTasks.delete(cleanUrl);
    }
  })();

  activeTasks.set(cleanUrl, task);
  return task;
}
