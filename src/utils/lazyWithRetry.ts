import React, { ComponentType, LazyExoticComponent } from 'react';

const RELOAD_GUARD_KEY = 'siperpus_lazy_chunk_reload_ts';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('error loading dynamically imported module')
  );
}

/**
 * Resilient React.lazy wrapper for named exports.
 * Retries transient network / dev-server hiccups up to 3 times with short backoff,
 * and triggers a single guarded reload if an outdated production chunk hash is missing.
 */
export function lazyNamed<T extends Record<string, any>, K extends keyof T>(
  importer: () => Promise<T>,
  exportName: K
): LazyExoticComponent<T[K] extends ComponentType<any> ? T[K] : ComponentType<any>> {
  return React.lazy(async () => {
    const delays = [300, 800];
    let lastError: unknown;

    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        const mod = await importer();
        if (!mod || typeof mod !== 'object') {
          throw new Error(`ChunkLoadError: Gagal memuat modul "${String(exportName)}"`);
        }
        const Comp = mod[exportName];
        if (!Comp) {
          throw new Error(`Modul tidak mengekspor komponen "${String(exportName)}"`);
        }
        return { default: Comp as any };
      } catch (err) {
        lastError = err;
        if (attempt < delays.length && isChunkLoadError(err)) {
          await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
          continue;
        }
        break;
      }
    }

    if (typeof window !== 'undefined' && isChunkLoadError(lastError)) {
      try {
        const lastReload = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 10000) {
          sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
          window.location.reload();
          return new Promise<never>(() => {});
        }
      } catch {}
    }

    throw lastError;
  }) as any;
}
