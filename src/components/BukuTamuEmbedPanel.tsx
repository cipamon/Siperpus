import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, AlertCircle, Monitor, Zap } from 'lucide-react';
import {
  clampEmbedHeight,
  ExternalGuestVisit,
  extractAndValidateEmbedUrl,
} from '../utils/embedUrlHelper';

interface BukuTamuEmbedPanelProps {
  embedUrl?: string;
  title?: string;
  description?: string;
  heightPx?: number;
  onFallbackToBuiltIn?: () => void;
  /** Optional callback when a cooperative external embed sends a verified postMessage visit event */
  onExternalVisitRecorded?: (visit: ExternalGuestVisit) => void;
  /** Optional callback whenever the embed reloads or finishes loading so leaderboard can refresh */
  onEmbedActivity?: () => void;
}

export const BukuTamuEmbedPanel: React.FC<BukuTamuEmbedPanelProps> = ({
  embedUrl,
  title,
  description,
  heightPx,
  onFallbackToBuiltIn,
  onExternalVisitRecorded,
  onEmbedActivity,
}) => {
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isLoadingBarVisible, setIsLoadingBarVisible] = useState(true);
  const [hasFinishedFirstLoad, setHasFinishedFirstLoad] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const parsed = useMemo(() => extractAndValidateEmbedUrl(embedUrl), [embedUrl]);
  const safeHeight = clampEmbedHeight(heightPx);

  const resolvedTitle = (title || '').trim() || 'Buku Tamu Digital Perpustakaan';
  const resolvedDesc =
    (description || '').trim() ||
    'Silakan isi formulir presensi kunjungan perpustakaan berikut. Jika formulir tidak tampil penuh, klik tombol Buka di Tab Baru.';

  // Reset non-blocking progress bar when URL or reload nonce changes,
  // and auto-dismiss quickly (2s) so progressive streaming content is never blocked.
  useEffect(() => {
    if (!parsed.valid) return;
    setIsLoadingBarVisible(true);
    const fastClearTimer = window.setTimeout(() => {
      setIsLoadingBarVisible(false);
    }, 2000);
    return () => window.clearTimeout(fastClearTimer);
  }, [parsed.valid, parsed.url, reloadNonce]);

  // Apply fetchPriority="high" directly to iframe DOM element for maximum browser priority
  useEffect(() => {
    const el = iframeRef.current;
    if (el) {
      try {
        el.setAttribute('fetchpriority', 'high');
      } catch {
        // Ignore on browsers that don't support fetchpriority on iframe
      }
    }
  }, [parsed.url, reloadNonce]);

  // Listen for cooperative origin-verified postMessage events from embedded external guestbooks
  useEffect(() => {
    if (!parsed.valid || !parsed.origin || !onExternalVisitRecorded) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== parsed.origin) return;
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type !== 'SIPERPUS_BUKU_TAMU_SUBMIT') return;

      const rawName = typeof payload.nama === 'string' ? payload.nama.trim() : '';
      if (!rawName || rawName.length < 2) return;

      const todayIso = new Date().toISOString().slice(0, 10);
      onExternalVisitRecorded({
        nama: rawName.slice(0, 100),
        kelas: typeof payload.kelas === 'string' ? payload.kelas.trim().slice(0, 60) : undefined,
        jenisPengunjung:
          typeof payload.jenisPengunjung === 'string'
            ? payload.jenisPengunjung.trim().slice(0, 40)
            : 'Siswa',
        nomorAnggota:
          typeof payload.nomorAnggota === 'string'
            ? payload.nomorAnggota.trim().slice(0, 50)
            : undefined,
        tanggal:
          typeof payload.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}/.test(payload.tanggal)
            ? payload.tanggal.slice(0, 10)
            : todayIso,
      });
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [parsed.valid, parsed.origin, onExternalVisitRecorded]);

  if (!parsed.valid) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-8 sm:p-10 text-center space-y-4 max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto ring-1 ring-amber-200/70">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
            Tautan Buku Tamu Eksternal Belum Diatur
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            {parsed.error ||
              'Admin perpustakaan belum memasukkan URL formulir atau halaman buku tamu eksternal pada menu Pengaturan.'}
          </p>
        </div>
        {onFallbackToBuiltIn && (
          <button
            type="button"
            onClick={onFallbackToBuiltIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Monitor className="w-4 h-4" />
            <span>Gunakan Buku Tamu Bawaan Web</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label={resolvedTitle}
      className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_10px_30px_-14px_rgba(14,52,126,0.1)] overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F9FBFF]">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0 ring-1 ring-blue-100">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
              {resolvedTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {resolvedDesc}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <button
            type="button"
            onClick={() => {
              setIsLoadingBarVisible(true);
              setReloadNonce((n) => n + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-[#2563EB] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Muat ulang formulir"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Muat Ulang</span>
          </button>

          <a
            href={parsed.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <span>Buka di Tab Baru</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Sandboxed External Embed Container — Eager Progressive Load with Non-Blocking Slim Progress Bar */}
      <div className="relative bg-white" style={{ height: `${safeHeight}px` }}>
        {isLoadingBarVisible && (
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 z-10 h-1 bg-blue-100 overflow-hidden pointer-events-none"
          >
            <div className="h-full w-1/2 bg-[#2563EB] rounded-full animate-pulse" />
          </div>
        )}
        <iframe
          ref={iframeRef}
          key={`${parsed.url}-${reloadNonce}`}
          src={parsed.url}
          title={resolvedTitle}
          className="w-full h-full border-0 bg-white block"
          loading="eager"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          onLoad={() => {
            setIsLoadingBarVisible(false);
            if (hasFinishedFirstLoad) {
              // Subsequent iframe load (e.g. after submitting a Google Form) triggers leaderboard refresh
              onEmbedActivity?.();
            } else {
              setHasFinishedFirstLoad(true);
            }
          }}
        />
      </div>

      {/* Compact Footer Source Note */}
      <div className="px-5 py-2.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span>
            Sumber sematan: <strong className="text-slate-700">{parsed.hostname}</strong>
          </span>
        </span>
        <span>
          Jika situs sumber membatasi tampilan iframe, gunakan tombol <strong>Buka di Tab Baru</strong> di atas.
        </span>
      </div>
    </section>
  );
};
