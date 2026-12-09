import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Loader2,
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Sun,
  Moon,
  BookOpen,
  Maximize,
  Columns2,
} from 'lucide-react';
import { loadPdfJs, setThumbnailQueuePaused } from '../services/pdfThumbnailService';

export type ReaderSurfaceTheme = 'dark' | 'sepia' | 'light';
type FitMode = 'width' | 'page' | 'custom';

interface ProgressivePdfReaderProps {
  pdfUrl: string;
  title: string;
  downloadUrl?: string;
  originalUrl?: string;
  isDriveFile?: boolean;
  onSwitchToGview?: () => void;
  onSwitchToNative?: () => void;
  onAutoFallback?: () => void;
}

interface CachedRenderedPage {
  canvas: HTMLCanvasElement;
  cssWidth: number;
  cssHeight: number;
}

const MAX_RENDERED_PAGE_CACHE = 5;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Progressive HTTP Byte-Range Streaming PDF Reader (500MB–2GB+ Ready).
 * Uses pure HTTP 206 Byte-Range requests (disableStream: true + disableAutoFetch: true)
 * with adaptive 512KB chunks, parallel engine startup, offscreen double-buffering,
 * and background next-page pre-rendering so huge PDFs open & turn pages rapidly.
 */
export const ProgressivePdfReader: React.FC<ProgressivePdfReaderProps> = ({
  pdfUrl,
  title,
  downloadUrl,
  originalUrl,
  isDriveFile = false,
  onSwitchToGview,
  onSwitchToNative,
  onAutoFallback,
}) => {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [zoom, setZoom] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [surfaceTheme, setSurfaceTheme] = useState<ReaderSurfaceTheme>(() => {
    try {
      const saved = localStorage.getItem('smasa_reader_surface_theme');
      if (saved === 'dark' || saved === 'sepia' || saved === 'light') return saved;
    } catch {}
    return 'dark';
  });

  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [rangeEnabled, setRangeEnabled] = useState<boolean | null>(null);
  const [loadProgressPct, setLoadProgressPct] = useState<number | null>(null);
  const [stageTick, setStageTick] = useState(0);
  const [retryTick, setRetryTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const prefetchTaskRef = useRef<any>(null);
  const pdfDocRef = useRef<any>(null);
  const fileSizeBytesRef = useRef<number>(0);
  const pageCacheRef = useRef<Map<string, CachedRenderedPage>>(new Map());
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const onAutoFallbackRef = useRef(onAutoFallback);
  onAutoFallbackRef.current = onAutoFallback;

  const proxyUrl = pdfUrl.startsWith('/api/')
    ? pdfUrl
    : `/api/sibi/pdf?url=${encodeURIComponent(pdfUrl)}&mode=inline&title=${encodeURIComponent(title)}`;

  const clearPageCache = useCallback(() => {
    pageCacheRef.current.forEach((entry) => {
      try {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
      } catch {}
    });
    pageCacheRef.current.clear();
  }, []);

  const putCachedPage = useCallback((key: string, entry: CachedRenderedPage) => {
    const cache = pageCacheRef.current;
    const existing = cache.get(key);
    if (existing) {
      try {
        existing.canvas.width = 0;
        existing.canvas.height = 0;
      } catch {}
      cache.delete(key);
    }
    cache.set(key, entry);
    while (cache.size > MAX_RENDERED_PAGE_CACHE) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (oldest) {
        try {
          oldest.canvas.width = 0;
          oldest.canvas.height = 0;
        } catch {}
      }
    }
  }, []);

  const handleThemeChange = (next: ReaderSurfaceTheme) => {
    setSurfaceTheme(next);
    try {
      localStorage.setItem('smasa_reader_surface_theme', next);
    } catch {}
  };

  // Pause background catalog cover thumbnails while reading so 100% bandwidth goes to this book
  useEffect(() => {
    setThumbnailQueuePaused(true);
    return () => {
      setThumbnailQueuePaused(false);
    };
  }, []);

  // Re-fit page smoothly whenever the reading container resizes (window resize / fullscreen toggle)
  useEffect(() => {
    const el = viewportContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setStageTick((t) => t + 1);
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // 1. Initialize PDF.js document with pure HTTP 206 Byte-Range streaming (zero full-file download!)
  useEffect(() => {
    let cancelled = false;
    let loadingTask: any = null;
    clearPageCache();

    const initDocument = async () => {
      setIsLoadingDoc(true);
      setLoadError('');
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setRotation(0);
      setLoadProgressPct(null);
      setFileSizeBytes(0);
      fileSizeBytesRef.current = 0;
      setRangeEnabled(null);

      let knownLength = 0;
      let supportsRange = false;
      let isUnsupportedHtml = false;

      try {
        // Run HEAD metadata probe AND PDF.js script/worker loading IN PARALLEL for fastest startup
        const headProbePromise = (async () => {
          try {
            const headController = new AbortController();
            const headTimer = setTimeout(() => headController.abort(), 14000);
            const headRes = await fetch(proxyUrl, {
              method: 'HEAD',
              signal: headController.signal,
            });
            clearTimeout(headTimer);
            if (headRes.status === 415) {
              isUnsupportedHtml = true;
            } else if (headRes.ok) {
              knownLength = Number(headRes.headers.get('content-length') || 0);
              supportsRange = (headRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
              fileSizeBytesRef.current = knownLength;
              if (!cancelled) {
                setFileSizeBytes(knownLength);
                setRangeEnabled(supportsRange);
              }
            }
          } catch {
            // Proceed optimistically with byte-range streaming
          }
        })();

        const [, pdfjs] = await Promise.all([headProbePromise, loadPdfJs()]);
        if (cancelled) return;

        if (isUnsupportedHtml) {
          if (onAutoFallbackRef.current) {
            onAutoFallbackRef.current();
            return;
          }
          throw new Error('Dokumen tidak tersedia sebagai PDF langsung.');
        }

        // Adaptive Byte-Range chunk size (fewer HTTP requests = faster & rate-limit friendly):
        // - >= 200MB (e.g., 500MB–2GB): 1MB chunks -> 8x fewer HTTP round trips
        // - >= 40MB: 512KB chunks
        // - < 40MB: 256KB chunks
        const chunkSize =
          knownLength >= 200 * 1024 * 1024
            ? 1048576
            : knownLength >= 40 * 1024 * 1024
            ? 524288
            : 262144;

        // CRITICAL FOR 500MB+ PDFs:
        // When HTTP Range is supported (or file is large), set disableStream: true + disableAutoFetch: true
        // so PDF.js NEVER opens a full-file 500MB GET stream and ONLY fetches trailer/XRef + active page chunks!
        const forcePureRange = supportsRange || knownLength >= 20 * 1024 * 1024;

        loadingTask = pdfjs.getDocument({
          url: proxyUrl,
          length: knownLength > 0 ? knownLength : undefined,
          rangeChunkSize: chunkSize,
          disableRange: false,
          disableAutoFetch: true,
          disableStream: forcePureRange,
          isEvalSupported: false,
          useSystemFonts: true,
          cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/',
          cMapPacked: true,
        });

        loadingTask.onProgress = (progress: { loaded?: number; total?: number }) => {
          if (cancelled) return;
          if (progress && progress.total && progress.total > 0 && progress.loaded !== undefined) {
            if (!fileSizeBytesRef.current) {
              fileSizeBytesRef.current = progress.total;
              setFileSizeBytes(progress.total);
            }
            if (!forcePureRange) {
              setLoadProgressPct(Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
            }
          }
        };

        const doc = await loadingTask.promise;
        if (cancelled) {
          try {
            await doc.destroy();
          } catch {}
          return;
        }

        pdfDocRef.current = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages || 1);
        setIsLoadingDoc(false);
      } catch (err: any) {
        if (cancelled) return;
        setIsLoadingDoc(false);
        const resolvedBytes = knownLength || fileSizeBytesRef.current;
        // Never auto-fallback >80MB files to Google Drive Preview (Drive preview rejects files >100MB!)
        if (onAutoFallbackRef.current && (!resolvedBytes || resolvedBytes < 80 * 1024 * 1024)) {
          onAutoFallbackRef.current();
          return;
        }
        setLoadError(
          err?.message ||
            'Dokumen PDF ini memerlukan penampil alternatif atau unduhan langsung.'
        );
      }
    };

    initDocument();

    return () => {
      cancelled = true;
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
      } catch {}
      try {
        if (prefetchTaskRef.current) {
          prefetchTaskRef.current.cancel();
          prefetchTaskRef.current = null;
        }
      } catch {}
      clearPageCache();
      try {
        if (pdfDocRef.current) {
          pdfDocRef.current.destroy();
          pdfDocRef.current = null;
        }
      } catch {}
      try {
        if (loadingTask) {
          loadingTask.destroy();
        }
      } catch {}
    };
  }, [proxyUrl, retryTick, clearPageCache]);

  // Helper to compute crisp yet fast render geometry (smart pixel cap for huge 500MB+ scanned PDFs)
  const computePageGeometry = useCallback(
    (page: any) => {
      const baseViewport = page.getViewport({ scale: 1.0, rotation });
      const stageEl = viewportContainerRef.current;
      const availWidth = stageEl?.clientWidth ? Math.max(280, stageEl.clientWidth - 48) : 840;
      const availHeight = stageEl?.clientHeight ? Math.max(320, stageEl.clientHeight - 40) : 640;

      let targetScale = zoom;
      if (fitMode === 'width') {
        const idealWidth = Math.min(availWidth, 980);
        targetScale = Math.min(2.4, Math.max(0.55, idealWidth / baseViewport.width));
      } else if (fitMode === 'page') {
        const scaleW = availWidth / baseViewport.width;
        const scaleH = availHeight / baseViewport.height;
        targetScale = Math.min(2.2, Math.max(0.45, Math.min(scaleW, scaleH)));
      }

      const isHugePdf = fileSizeBytesRef.current >= 150 * 1024 * 1024;
      const rawDpr = window.devicePixelRatio || 1;
      const dpr = isHugePdf ? Math.min(rawDpr, 1.5) : Math.min(rawDpr, 2);
      const maxEdgePx = isHugePdf ? 2200 : 2800;

      let renderScale = targetScale * dpr;
      const projectedMaxEdge = Math.max(baseViewport.width * renderScale, baseViewport.height * renderScale);
      if (projectedMaxEdge > maxEdgePx) {
        renderScale = renderScale * (maxEdgePx / projectedMaxEdge);
      }

      const renderViewport = page.getViewport({ scale: renderScale, rotation });
      const cssViewport = page.getViewport({ scale: targetScale, rotation });
      const scaleKey = `${Math.round(cssViewport.width)}x${Math.round(cssViewport.height)}@${Math.round(renderViewport.width)}`;

      return { renderViewport, cssViewport, scaleKey };
    },
    [zoom, fitMode, rotation]
  );

  // 2. Render active page (instant cache hit or offscreen double-buffered render) + proactive background pre-render
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

    const blitToVisibleCanvas = (entry: CachedRenderedPage) => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      canvas.width = entry.canvas.width;
      canvas.height = entry.canvas.height;
      canvas.style.width = `${entry.cssWidth}px`;
      canvas.style.height = `${entry.cssHeight}px`;
      ctx.drawImage(entry.canvas, 0, 0);
    };

    const renderPageToOffscreen = async (
      pageNum: number,
      isBackgroundPrefetch: boolean
    ): Promise<CachedRenderedPage | null> => {
      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return null;

      const { renderViewport, cssViewport, scaleKey } = computePageGeometry(page);
      const cacheKey = `${pageNum}:${scaleKey}:${rotation}`;
      const existing = pageCacheRef.current.get(cacheKey);
      if (existing) {
        // Refresh LRU position
        pageCacheRef.current.delete(cacheKey);
        pageCacheRef.current.set(cacheKey, existing);
        return existing;
      }

      const offscreen = document.createElement('canvas');
      offscreen.width = Math.max(1, Math.round(renderViewport.width));
      offscreen.height = Math.max(1, Math.round(renderViewport.height));
      const offCtx = offscreen.getContext('2d', { alpha: false });
      if (!offCtx) return null;

      offCtx.fillStyle = '#ffffff';
      offCtx.fillRect(0, 0, offscreen.width, offscreen.height);

      const task = page.render({ canvasContext: offCtx, viewport: renderViewport });
      if (isBackgroundPrefetch) {
        prefetchTaskRef.current = task;
      } else {
        renderTaskRef.current = task;
      }

      await task.promise;

      if (isBackgroundPrefetch && prefetchTaskRef.current === task) {
        prefetchTaskRef.current = null;
      } else if (!isBackgroundPrefetch && renderTaskRef.current === task) {
        renderTaskRef.current = null;
      }

      if (cancelled) {
        offscreen.width = 0;
        offscreen.height = 0;
        return null;
      }

      const entry: CachedRenderedPage = {
        canvas: offscreen,
        cssWidth: Math.max(1, Math.round(cssViewport.width)),
        cssHeight: Math.max(1, Math.round(cssViewport.height)),
      };
      putCachedPage(cacheKey, entry);

      // Release decoded PDF.js internal operator/image buffers for this page once painted to bitmap
      try {
        page.cleanup();
      } catch {}

      return entry;
    };

    const runRenderPipeline = async () => {
      // Cancel any previous foreground or background render task immediately
      try {
        if (prefetchTaskRef.current) {
          prefetchTaskRef.current.cancel();
          prefetchTaskRef.current = null;
        }
      } catch {}
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
      } catch {}

      // Fast path: check if current page is already pre-rendered at matching geometry
      const pageForKey = await pdfDoc.getPage(currentPage).catch(() => null);
      if (cancelled || !pageForKey) return;
      const { scaleKey } = computePageGeometry(pageForKey);
      const hitKey = `${currentPage}:${scaleKey}:${rotation}`;
      const cachedHit = pageCacheRef.current.get(hitKey);

      if (cachedHit) {
        blitToVisibleCanvas(cachedHit);
        setIsRenderingPage(false);
        if (viewportContainerRef.current) {
          viewportContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
      } else {
        setIsRenderingPage(true);
        try {
          const rendered = await renderPageToOffscreen(currentPage, false);
          if (cancelled || !rendered) return;
          blitToVisibleCanvas(rendered);
          setIsRenderingPage(false);
          if (viewportContainerRef.current) {
            viewportContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
          }
        } catch (err: any) {
          if (err?.name === 'RenderingCancelledException' || cancelled) return;
          setIsRenderingPage(false);
          return;
        }
      }

      // Gently pre-render only the next page (N+1) after 700ms so flipping pages is instant
      // without causing rapid-fire HTTP range request bursts on 500MB+ books.
      const total = pdfDoc.numPages || 1;
      if (currentPage + 1 <= total && !cancelled) {
        prefetchTimer = setTimeout(async () => {
          if (cancelled) return;
          try {
            await renderPageToOffscreen(currentPage + 1, true);
          } catch {
            // Ignore cancelled or failed background prefetch
          }
        }, 700);
      }
    };

    runRenderPipeline();

    return () => {
      cancelled = true;
      if (prefetchTimer) clearTimeout(prefetchTimer);
      try {
        if (prefetchTaskRef.current) {
          prefetchTaskRef.current.cancel();
          prefetchTaskRef.current = null;
        }
      } catch {}
    };
  }, [pdfDoc, currentPage, zoom, fitMode, rotation, stageTick, computePageGeometry, putCachedPage]);

  const goToPage = useCallback(
    (target: number) => {
      if (!numPages) return;
      const clamped = Math.max(1, Math.min(numPages, target));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / PageUp / PageDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage]);

  // Theme tokens for calm, cohesive reading surface
  const themeStyles =
    surfaceTheme === 'sepia'
      ? {
          shell: 'bg-[#ECE3D1] text-[#3B2F23]',
          toolbar: 'bg-[#F5EFE2] border-[#DFD4BE] text-[#3B2F23]',
          btn: 'bg-[#EAE0CC] hover:bg-[#DFD2B8] text-[#3B2F23]',
          btnActive: 'bg-[#5B4636] text-[#FBF7EE]',
          input: 'bg-[#FBF7EE] border-[#D5C6AA] text-[#2C2118]',
          muted: 'text-[#735E49]',
          stage: 'bg-[#E6DCC8]',
          canvasWrap: 'shadow-[0_12px_36px_rgba(59,47,35,0.18)] ring-1 ring-[#D4C5A9]',
          canvasFilter: 'sepia-[0.16] contrast-[0.98] brightness-[0.98]',
          progressTrack: 'bg-[#DFD4BE]',
          progressFill: 'bg-[#8B633A]',
          edgeNav: 'bg-[#F5EFE2]/95 hover:bg-[#FBF7EE] text-[#3B2F23] border-[#D5C6AA]',
        }
      : surfaceTheme === 'light'
      ? {
          shell: 'bg-[#ECEFF4] text-slate-900',
          toolbar: 'bg-white border-slate-200 text-slate-800',
          btn: 'bg-slate-100 hover:bg-slate-200 text-slate-700',
          btnActive: 'bg-blue-600 text-white',
          input: 'bg-slate-50 border-slate-300 text-slate-900',
          muted: 'text-slate-500',
          stage: 'bg-[#E8ECF2]',
          canvasWrap: 'shadow-[0_12px_36px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/70',
          canvasFilter: '',
          progressTrack: 'bg-slate-200',
          progressFill: 'bg-blue-600',
          edgeNav: 'bg-white/95 hover:bg-white text-slate-800 border-slate-200',
        }
      : {
          shell: 'bg-[#12161F] text-slate-100',
          toolbar: 'bg-[#181D29] border-slate-800 text-slate-200',
          btn: 'bg-slate-800 hover:bg-slate-700 text-slate-200',
          btnActive: 'bg-blue-600 text-white',
          input: 'bg-slate-900 border-slate-700 text-white',
          muted: 'text-slate-400',
          stage: 'bg-[#12161F]',
          canvasWrap: 'shadow-[0_16px_48px_rgba(0,0,0,0.55)] ring-1 ring-white/10',
          canvasFilter: '',
          progressTrack: 'bg-slate-800',
          progressFill: 'bg-blue-500',
          edgeNav: 'bg-slate-900/90 hover:bg-slate-800 text-white border-slate-700',
        };

  const progressPct = numPages > 0 ? Math.min(100, Math.round((currentPage / numPages) * 100)) : 0;

  if (loadError) {
    return (
      <div className="w-full h-full bg-[#12161F] flex flex-col items-center justify-center p-6 text-center overflow-y-auto">
        <div className="max-w-md w-full bg-[#181D29] border border-slate-800 rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-white font-bold text-base">Buka dengan Penampil Alternatif</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Server sumber membatasi pembacaan streaming langsung untuk buku ini. Anda dapat langsung membukanya melalui penampil lain atau mengunduh file PDF.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCw className="w-4 h-4" />
              <span>Coba Muat Ulang Streaming</span>
            </button>
            {onSwitchToNative && (
              <button
                type="button"
                onClick={onSwitchToNative}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors border border-slate-700"
              >
                <FileText className="w-4 h-4" />
                <span>Buka dengan Browser PDF</span>
              </button>
            )}
            {onSwitchToGview && (
              <button
                type="button"
                onClick={onSwitchToGview}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors border border-slate-700"
              >
                <BookOpen className="w-4 h-4" />
                <span>{isDriveFile ? 'Buka Google Drive Preview' : 'Buka Google Viewer'}</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </a>
              )}
              {originalUrl && (
                <a
                  href={originalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors border border-slate-700"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Tab Baru</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full h-full flex flex-col select-none overflow-hidden transition-colors duration-200 ${themeStyles.shell}`}>
      {/* Slim, Calm Reading Control Bar */}
      <div className={`border-b px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-xs shrink-0 overflow-x-auto no-scrollbar transition-colors duration-200 ${themeStyles.toolbar}`}>
        {/* Left: Page Navigation + Quiet Unboxed File Metadata */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isLoadingDoc || currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
              className={`hidden sm:flex h-8 w-8 rounded-lg items-center justify-center disabled:opacity-35 cursor-pointer transition-colors ${themeStyles.btn}`}
              title="Halaman Sebelumnya (←)"
              aria-label="Halaman Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(pageInput, 10);
                if (!isNaN(parsed)) goToPage(parsed);
              }}
              className="flex items-center gap-1 font-semibold px-0.5 sm:px-1"
            >
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
                onBlur={() => {
                  const parsed = parseInt(pageInput, 10);
                  if (!isNaN(parsed)) goToPage(parsed);
                  else setPageInput(String(currentPage));
                }}
                className={`w-11 sm:w-12 h-8 text-center rounded-lg border text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${themeStyles.input}`}
                aria-label="Nomor halaman"
              />
              <span className={`tabular-nums text-[11px] sm:text-xs whitespace-nowrap ${themeStyles.muted}`}>
                / {numPages > 0 ? numPages : '—'}
              </span>
            </form>

            <button
              type="button"
              disabled={isLoadingDoc || currentPage >= numPages}
              onClick={() => goToPage(currentPage + 1)}
              className={`hidden sm:flex h-8 w-8 rounded-lg items-center justify-center disabled:opacity-35 cursor-pointer transition-colors ${themeStyles.btn}`}
              title="Halaman Berikutnya (→)"
              aria-label="Halaman Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {fileSizeBytes > 0 && (
            <span className={`hidden lg:inline text-[11px] tabular-nums pl-2 border-l border-current/15 ${themeStyles.muted}`}>
              {formatBytes(fileSizeBytes)}
              {rangeEnabled ? ' · Muat per halaman' : ''}
            </span>
          )}
        </div>

        {/* Right: Zoom, Fit Mode, Rotate & Eye-Care Surface Theme */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Zoom & Fit Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setFitMode('custom');
                setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)));
              }}
              className={`h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${themeStyles.btn}`}
              title="Perkecil"
              aria-label="Perkecil"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setFitMode((prev) => (prev === 'width' ? 'page' : 'width'))}
              className={`h-8 px-2.5 rounded-lg font-semibold text-[11px] cursor-pointer transition-colors inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums ${
                fitMode !== 'custom' ? themeStyles.btnActive : themeStyles.btn
              }`}
              title={fitMode === 'width' ? 'Ganti ke Pas Satu Halaman' : 'Ganti ke Pas Lebar'}
            >
              {fitMode === 'page' ? (
                <>
                  <Maximize className="w-3.5 h-3.5" />
                  <span>Pas Layar</span>
                </>
              ) : fitMode === 'width' ? (
                <>
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Pas Lebar</span>
                </>
              ) : (
                <span>{Math.round(zoom * 100)}%</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setFitMode('custom');
                setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)));
              }}
              className={`h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${themeStyles.btn}`}
              title="Perbesar"
              aria-label="Perbesar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className={`h-8 w-8 rounded-lg hidden sm:flex items-center justify-center cursor-pointer transition-colors ${themeStyles.btn}`}
              title="Putar Halaman 90°"
              aria-label="Putar Halaman 90 derajat"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Eye-Comfort Reading Theme Switcher */}
          <div className={`inline-flex items-center p-0.5 rounded-lg border border-current/10 ${surfaceTheme === 'dark' ? 'bg-slate-900' : surfaceTheme === 'sepia' ? 'bg-[#E4D8C1]' : 'bg-slate-100'}`}>
            <button
              type="button"
              onClick={() => handleThemeChange('dark')}
              className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                surfaceTheme === 'dark' ? 'bg-slate-700 text-white shadow-2xs' : `${themeStyles.muted} hover:opacity-100`
              }`}
              title="Mode Gelap (Nyaman di ruangan redup)"
            >
              <Moon className="w-3 h-3" />
              <span className="hidden sm:inline">Gelap</span>
            </button>
            <button
              type="button"
              onClick={() => handleThemeChange('sepia')}
              className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                surfaceTheme === 'sepia' ? 'bg-[#5B4636] text-[#FBF7EE] shadow-2xs' : `${themeStyles.muted} hover:opacity-100`
              }`}
              title="Mode Sepia (Hangat seperti kertas buku)"
            >
              <BookOpen className="w-3 h-3" />
              <span className="hidden sm:inline">Sepia</span>
            </button>
            <button
              type="button"
              onClick={() => handleThemeChange('light')}
              className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                surfaceTheme === 'light' ? 'bg-white text-slate-900 shadow-2xs' : `${themeStyles.muted} hover:opacity-100`
              }`}
              title="Mode Terang"
            >
              <Sun className="w-3 h-3" />
              <span className="hidden sm:inline">Terang</span>
            </button>
          </div>
        </div>
      </div>

      {/* Subtle 2px Reading Progress Bar */}
      <div className={`w-full h-0.5 shrink-0 ${themeStyles.progressTrack}`}>
        <div
          className={`h-full transition-all duration-300 ${themeStyles.progressFill}`}
          style={{ width: `${numPages > 0 ? progressPct : 0}%` }}
        />
      </div>

      {/* Main Reading Stage with Edge Page-Turn Controls */}
      <div className={`flex-1 relative overflow-hidden ${themeStyles.stage}`}>
        <div
          ref={viewportContainerRef}
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            touchStartRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              time: Date.now(),
            };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start || e.changedTouches.length !== 1 || fitMode === 'custom') return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            const dt = Date.now() - start.time;
            if (dt < 450 && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
              if (dx < 0 && currentPage < numPages) goToPage(currentPage + 1);
              else if (dx > 0 && currentPage > 1) goToPage(currentPage - 1);
            }
          }}
          className="w-full h-full overflow-auto px-2 sm:px-8 py-3 sm:py-6 flex flex-col items-center"
        >
          {isLoadingDoc ? (
            <div className="my-auto flex flex-col items-center justify-center text-center max-w-sm space-y-4 py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/15 flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-bold">Menyiapkan halaman buku…</p>
                <p className={`text-xs leading-relaxed ${themeStyles.muted}`}>
                  {fileSizeBytes > 0
                    ? `Ukuran ${formatBytes(fileSizeBytes)} — memuat halaman pertama secara bertahap agar cepat terbuka.`
                    : 'Menghubungkan ke dokumen dan memuat halaman pertama.'}
                </p>
              </div>
              {loadProgressPct !== null && loadProgressPct > 0 && loadProgressPct < 100 && (
                <div className={`w-full max-w-[220px] h-1.5 rounded-full overflow-hidden ${themeStyles.progressTrack}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${themeStyles.progressFill}`}
                    style={{ width: `${loadProgressPct}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className={`relative inline-block rounded-[4px] bg-white my-auto overflow-hidden transition-shadow ${themeStyles.canvasWrap}`}>
              <canvas
                ref={canvasRef}
                className={`block max-w-none transition-all duration-200 ${themeStyles.canvasFilter}`}
              />
              {isRenderingPage && (
                <div className="absolute inset-0 bg-slate-950/25 backdrop-blur-[1px] flex items-center justify-center">
                  <div className="px-3.5 py-2 rounded-xl bg-slate-900/90 text-white text-xs font-semibold flex items-center gap-2 shadow-lg">
                    <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin" />
                    <span className="tabular-nums">Halaman {currentPage}…</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desktop Floating Left/Right Page Turn Buttons */}
        {!isLoadingDoc && numPages > 1 && (
          <>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
              className={`hidden md:flex items-center justify-center w-11 h-11 rounded-full border shadow-lg absolute left-4 top-1/2 -translate-y-1/2 transition-opacity cursor-pointer disabled:opacity-0 disabled:pointer-events-none opacity-65 hover:opacity-100 ${themeStyles.edgeNav}`}
              title="Halaman Sebelumnya (←)"
              aria-label="Halaman Sebelumnya"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => goToPage(currentPage + 1)}
              className={`hidden md:flex items-center justify-center w-11 h-11 rounded-full border shadow-lg absolute right-4 top-1/2 -translate-y-1/2 transition-opacity cursor-pointer disabled:opacity-0 disabled:pointer-events-none opacity-65 hover:opacity-100 ${themeStyles.edgeNav}`}
              title="Halaman Berikutnya (→)"
              aria-label="Halaman Berikutnya"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Mobile Comfortable Bottom Page Bar */}
      {!isLoadingDoc && numPages > 1 && (
        <div className={`sm:hidden border-t px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] flex items-center justify-between gap-2 shrink-0 ${themeStyles.toolbar}`}>
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35 active:scale-95 transition-transform cursor-pointer ${themeStyles.btn}`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Sebelumnya</span>
          </button>
          <span className={`text-xs font-bold tabular-nums ${themeStyles.muted}`}>
            Hal. {currentPage} / {numPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => goToPage(currentPage + 1)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35 active:scale-95 transition-transform cursor-pointer ${themeStyles.btn}`}
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
