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

const CACHE_KEY = 'smasa_pdf_page1_thumbs_v2';
const memoryCache = new Map<string, string>();
const failedCache = new Set<string>();

// Initialize memory cache from localStorage
try {
  const stored = localStorage.getItem(CACHE_KEY) || localStorage.getItem('smasa_pdf_page1_thumbs');
  if (stored) {
    const parsed = JSON.parse(stored);
    Object.entries(parsed).forEach(([k, v]) => {
      if (typeof v === 'string' && v.length > 0) memoryCache.set(k, v);
    });
  }
} catch {}

function saveToLocalStorage() {
  try {
    const obj: Record<string, string> = {};
    // Store up to 120 lightweight JPEG thumbnails (~12–25KB each)
    const entries = Array.from(memoryCache.entries()).slice(-120);
    entries.forEach(([k, v]) => {
      if (v.length < 90000) obj[k] = v;
    });
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {}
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

// Strict concurrency limiter (max 2 PDF cover renders at once)
const MAX_CONCURRENT_COVERS = 2;
let runningCovers = 0;
const coverQueue: Array<() => void> = [];

function acquireCoverSlot(): Promise<void> {
  if (runningCovers < MAX_CONCURRENT_COVERS) {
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
  const next = coverQueue.shift();
  if (next) next();
}

const activeTasks = new Map<string, Promise<string | null>>();
const MAX_NON_RANGE_PDF_BYTES = 12 * 1024 * 1024; // 12MB cap only when Range requests are NOT supported

/**
 * Resolve Page 1 cover from PDF URL using HTTP Range streaming (fast even for 100MB+ PDFs)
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

  // Skip HTML pages that are not PDFs
  if (
    cleanUrl.endsWith('.html') ||
    cleanUrl.includes('/view/subjects/') ||
    cleanUrl.includes('ebooksunnah.com')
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
      const proxyFetchUrl = cleanUrl.startsWith('/api/')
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

      // Use URL + HTTP Range streaming (64KB chunks, disableAutoFetch: true)
      // so ONLY the bytes required for Page 1 (~150–400KB) are downloaded even on 100MB PDFs!
      loadingTask = pdfjs.getDocument({
        url: proxyFetchUrl,
        length: contentLength > 0 ? contentLength : undefined,
        rangeChunkSize: 65536,
        disableAutoFetch: true,
        disableStream: false,
        disableFontFace: true,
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
