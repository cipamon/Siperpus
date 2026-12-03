import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Loader2,
  AlertTriangle,
  Download,
  ExternalLink,
  Sparkles,
  FileText,
} from 'lucide-react';
import { loadPdfJs } from '../services/pdfThumbnailService';

interface ProgressivePdfReaderProps {
  pdfUrl: string;
  title: string;
  downloadUrl?: string;
  originalUrl?: string;
  onSwitchToGview?: () => void;
  onSwitchToNative?: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Progressive HTTP Byte-Range Streaming PDF Reader.
 * Fetches PDFs in 64KB chunks on-demand (disableAutoFetch: true), so even 20MB–200MB PDFs
 * display Page 1 within seconds without waiting for the entire file to download.
 */
export const ProgressivePdfReader: React.FC<ProgressivePdfReaderProps> = ({
  pdfUrl,
  title,
  downloadUrl,
  originalUrl,
  onSwitchToGview,
  onSwitchToNative,
}) => {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1.15);
  const [fitWidth, setFitWidth] = useState(true);

  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [rangeEnabled, setRangeEnabled] = useState<boolean | null>(null);
  const [loadProgressPct, setLoadProgressPct] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const pdfDocRef = useRef<any>(null);

  const proxyUrl = pdfUrl.startsWith('/api/')
    ? pdfUrl
    : `/api/sibi/pdf?url=${encodeURIComponent(pdfUrl)}&mode=inline&title=${encodeURIComponent(title)}`;

  // 1. Initialize PDF.js document with HTTP Byte-Range streaming
  useEffect(() => {
    let cancelled = false;
    let loadingTask: any = null;

    const initDocument = async () => {
      setIsLoadingDoc(true);
      setLoadError('');
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setLoadProgressPct(null);
      setFileSizeBytes(0);
      setRangeEnabled(null);

      try {
        // Fast HEAD probe for exact length & Range streaming capability
        let knownLength = 0;
        let supportsRange = false;
        try {
          const headController = new AbortController();
          const headTimer = setTimeout(() => headController.abort(), 7000);
          const headRes = await fetch(proxyUrl, {
            method: 'HEAD',
            signal: headController.signal,
          });
          clearTimeout(headTimer);
          if (headRes.ok) {
            knownLength = Number(headRes.headers.get('content-length') || 0);
            supportsRange = (headRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
            if (!cancelled) {
              setFileSizeBytes(knownLength);
              setRangeEnabled(supportsRange);
            }
          }
        } catch {}

        const pdfjs = await loadPdfJs();
        if (cancelled) return;

        loadingTask = pdfjs.getDocument({
          url: proxyUrl,
          length: knownLength > 0 ? knownLength : undefined,
          rangeChunkSize: 65536, // 64KB progressive chunks
          disableAutoFetch: true, // Do NOT download whole file upfront — stream only needed pages!
          disableStream: false,
          cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/',
          cMapPacked: true,
        });

        loadingTask.onProgress = (progress: { loaded?: number; total?: number }) => {
          if (cancelled) return;
          if (progress && progress.total && progress.total > 0 && progress.loaded !== undefined) {
            setFileSizeBytes((prev) => prev || progress.total || 0);
            setLoadProgressPct(Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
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
        setLoadError(
          err?.message ||
            'Dokumen PDF eksternal memerlukan penampil alternatif atau unduhan langsung.'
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
  }, [proxyUrl]);

  // 2. Render active page + silently warm up next page in background
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      setIsRenderingPage(true);
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1.0 });
        const containerWidth = viewportContainerRef.current?.clientWidth
          ? Math.max(300, viewportContainerRef.current.clientWidth - 40)
          : 820;

        const targetScale = fitWidth
          ? Math.min(2.4, Math.max(0.6, containerWidth / baseViewport.width))
          : zoom;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: targetScale * dpr });
        const cssViewport = page.getViewport({ scale: targetScale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        canvas.width = Math.round(renderViewport.width);
        canvas.height = Math.round(renderViewport.height);
        canvas.style.width = `${Math.round(cssViewport.width)}px`;
        canvas.style.height = `${Math.round(cssViewport.height)}px`;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport: renderViewport });
        renderTaskRef.current = task;
        await task.promise;

        if (!cancelled) {
          setIsRenderingPage(false);
          // Scroll viewer back to top when switching pages
          if (viewportContainerRef.current) {
            viewportContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
          }
          // Silently prefetch next page structure so next page turn feels instant
          if (currentPage < (pdfDoc.numPages || 1)) {
            pdfDoc.getPage(currentPage + 1).catch(() => {});
          }
        }
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException' || cancelled) return;
        setIsRenderingPage(false);
      }
    };

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, zoom, fitWidth]);

  const goToPage = useCallback(
    (target: number) => {
      if (!numPages) return;
      const clamped = Math.max(1, Math.min(numPages, target));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        goToPage(currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage]);

  if (loadError) {
    return (
      <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-6 text-center overflow-y-auto">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div>
            <h4 className="text-white font-black text-base">Streaming Langsung Tidak Tersedia</h4>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Server sumber buku membatasi streaming bertahap. Silakan buka menggunakan penampil alternatif di bawah atau unduh langsung.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            {onSwitchToNative && (
              <button
                type="button"
                onClick={onSwitchToNative}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Buka dengan Viewer Browser (Streaming)</span>
              </button>
            )}
            {onSwitchToGview && (
              <button
                type="button"
                onClick={onSwitchToGview}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Coba Google Viewer</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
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
                  className="py-2.5 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Link Asli</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-slate-900 select-none overflow-hidden">
      {/* Compact Streaming Reader Control Bar */}
      <div className="bg-slate-800/95 border-b border-slate-700 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        {/* Page Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isLoadingDoc || currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white cursor-pointer transition-colors"
            title="Halaman Sebelumnya (←)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(pageInput, 10);
              if (!isNaN(parsed)) goToPage(parsed);
            }}
            className="flex items-center gap-1.5 text-slate-200 font-bold"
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
              className="w-12 text-center py-1 px-1.5 rounded-lg bg-slate-900 border border-slate-600 text-white text-xs font-extrabold tabular-nums focus:outline-none focus:border-blue-400"
              aria-label="Nomor halaman"
            />
            <span className="text-slate-400 tabular-nums">/ {numPages || '...'}</span>
          </form>

          <button
            type="button"
            disabled={isLoadingDoc || currentPage >= numPages}
            onClick={() => goToPage(currentPage + 1)}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white cursor-pointer transition-colors"
            title="Halaman Berikutnya (→)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {fileSizeBytes > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
              <span>{formatBytes(fileSizeBytes)}</span>
              {rangeEnabled && <span>• Streaming Per Halaman</span>}
            </span>
          )}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)));
            }}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white cursor-pointer transition-colors"
            title="Perkecil"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFitWidth((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition-colors ${
              fitWidth
                ? 'bg-blue-600 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
            }`}
            title="Sesuaikan lebar layar"
          >
            {fitWidth ? 'Pas Lebar' : `${Math.round(zoom * 100)}%`}
          </button>
          <button
            type="button"
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)));
            }}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white cursor-pointer transition-colors"
            title="Perbesar"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFitWidth(true);
              setZoom(1.15);
            }}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 cursor-pointer transition-colors hidden sm:inline-flex"
            title="Reset Zoom"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Page Canvas Stage */}
      <div
        ref={viewportContainerRef}
        className="flex-1 overflow-auto bg-slate-950/90 p-3 sm:p-5 flex flex-col items-center relative"
      >
        {isLoadingDoc ? (
          <div className="my-auto flex flex-col items-center justify-center text-center max-w-sm space-y-3 py-12">
            <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-white">
                Memuat Halaman 1 secara Streaming...
              </p>
              <p className="text-xs text-slate-400">
                {fileSizeBytes > 0
                  ? `Ukuran file ${formatBytes(fileSizeBytes)} — hanya bagian halaman aktif yang diunduh agar tetap ringan.`
                  : 'Menghubungkan streaming bertahap tanpa harus mengunduh seluruh file.'}
              </p>
            </div>
            {loadProgressPct !== null && loadProgressPct > 0 && loadProgressPct < 100 && (
              <div className="w-full max-w-[240px] h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-300"
                  style={{ width: `${loadProgressPct}%` }}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="relative inline-block shadow-2xl rounded-sm bg-white my-1">
            <canvas ref={canvasRef} className="block max-w-none" />
            {isRenderingPage && (
              <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center">
                <div className="px-3.5 py-2 rounded-xl bg-slate-900/90 text-white text-xs font-bold flex items-center gap-2 shadow-lg">
                  <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
                  <span>Memuat halaman {currentPage}...</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
