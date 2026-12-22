import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// In development mode, silently unregister any stale dev Service Workers & caches (no auto-reload loop)
if (import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      if (registrations.length === 0) return;
      await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    })
    .catch(() => {});
}

// Automatically recover once if a stale browser tab requests an outdated Vite chunk hash
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    try {
      const key = 'siperpus_root_chunk_reload_ts';
      const lastTs = Number(sessionStorage.getItem(key) || '0');
      if (!Number.isFinite(lastTs) || Date.now() - lastTs > 10000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    } catch {}
  });
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || String(error || 'Terjadi kesalahan memuat tampilan.'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[SIPERPUS UI ErrorBoundary]', error, info);
    const msg = error?.message || '';
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('ChunkLoadError')
    ) {
      try {
        const key = 'siperpus_root_chunk_reload_ts';
        const lastTs = Number(sessionStorage.getItem(key) || localStorage.getItem(key) || '0');
        if (!Number.isFinite(lastTs) || Date.now() - lastTs > 10000) {
          const nowStr = String(Date.now());
          sessionStorage.setItem(key, nowStr);
          try {
            localStorage.setItem(key, nowStr);
          } catch {}
          void this.handleClearCacheAndReload();
        }
      } catch {}
    }
  }

  handleClearCacheAndReload = async () => {
    try {
      const guardKey = 'siperpus_root_chunk_reload_ts';
      const guardVal = sessionStorage.getItem(guardKey);
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      sessionStorage.clear();
      if (guardVal) {
        sessionStorage.setItem(guardKey, guardVal);
      }
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-6 text-slate-800">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xl font-bold">
              !
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-slate-900">Halaman Perlu Dimuat Ulang</h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Terjadi gangguan sementara saat menampilkan aplikasi. Data perpustakaan Anda tetap aman di server.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Bersihkan Cache & Muat Ulang
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
