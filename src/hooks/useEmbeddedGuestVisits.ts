import { useState, useEffect, useMemo, useCallback } from 'react';
import { Anggota, JenisAnggota, Kunjungan, Settings } from '../types';
import { ExternalGuestVisit, validateExternalDataFeedUrl } from '../utils/embedUrlHelper';

export type VisitSourceMode = 'semua' | 'web' | 'embed';

export interface KunjunganWithSource extends Kunjungan {
  sumberData: 'web' | 'embed';
}

function normalizeToJenisAnggota(raw?: string, fallbackMemberType?: JenisAnggota): JenisAnggota {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower) {
    if (lower.includes('guru') || lower.includes('pendidik') || lower.includes('teacher')) {
      return 'Guru';
    }
    if (
      lower.includes('tendik') ||
      lower.includes('tenaga kependidikan') ||
      lower.includes('staff') ||
      lower.includes('staf') ||
      lower.includes('karyawan') ||
      lower.includes('pegawai') ||
      lower.includes('tu')
    ) {
      return 'Tenaga Kependidikan';
    }
    if (lower.includes('umum') || lower.includes('tamu') || lower.includes('guest')) {
      return 'Umum';
    }
    if (lower.includes('siswa') || lower.includes('pelajar') || lower.includes('murid') || lower.includes('student')) {
      return 'Siswa';
    }
  }
  if (fallbackMemberType) return fallbackMemberType;
  return 'Siswa';
}

function normalizeNameKey(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getVisitSourceLabel(mode: VisitSourceMode): string {
  if (mode === 'embed') return 'Buku Tamu Sematan (Embed)';
  if (mode === 'web') return 'Buku Tamu Web Aplikasi';
  return 'Semua Sumber (Web + Sematan)';
}

export function getDefaultVisitSourceMode(settings: Settings): VisitSourceMode {
  const feed = validateExternalDataFeedUrl(settings.bukuTamuEmbedDataUrl);
  if (!feed.valid) return 'web';
  if (settings.bukuTamuMode === 'embed') return 'embed';
  return 'semua';
}

export function useEmbeddedGuestVisits(settings: Settings, anggota: Anggota[]) {
  const parsedFeed = useMemo(
    () => validateExternalDataFeedUrl(settings.bukuTamuEmbedDataUrl),
    [settings.bukuTamuEmbedDataUrl]
  );

  const [rawItems, setRawItems] = useState<ExternalGuestVisit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceHost, setSourceHost] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const refresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!parsedFeed.valid) {
      setRawItems([]);
      setError(null);
      setSourceHost('');
      setIsLoading(false);
      return;
    }

    const cacheKey = `siperpus_embed_visits_v3:${parsedFeed.url}`;
    if (refreshNonce === 0) {
      try {
        const cachedRaw = sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (Array.isArray(cached?.items)) {
            setRawItems(cached.items);
            if (typeof cached.ts === 'number') setLastSyncedAt(cached.ts);
            if (typeof cached.sourceHost === 'string') setSourceHost(cached.sourceHost);
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    let aborted = false;
    setIsLoading(true);
    setError(null);

    const forceFlag = refreshNonce > 0 ? '&refresh=1' : '';
    fetch(`/api/buku-tamu-embed-visits?url=${encodeURIComponent(parsedFeed.url)}${forceFlag}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'Gagal memuat data kunjungan dari sumber sematan.');
        }
        return data;
      })
      .then((data) => {
        if (aborted) return;
        const items: ExternalGuestVisit[] = Array.isArray(data.items) ? data.items : [];
        const now = Date.now();
        setRawItems(items);
        setSourceHost(data.sourceHost || parsedFeed.hostname || '');
        setLastSyncedAt(now);
        setError(null);
        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({ ts: now, sourceHost: data.sourceHost || parsedFeed.hostname || '', items })
          );
        } catch {
          // Ignore quota errors
        }
      })
      .catch((err: any) => {
        if (aborted) return;
        setError(err?.message || 'Gagal memuat data kunjungan dari tautan sematan.');
      })
      .finally(() => {
        if (!aborted) setIsLoading(false);
      });

    return () => {
      aborted = true;
    };
  }, [parsedFeed.valid, parsedFeed.url, parsedFeed.hostname, refreshNonce]);

  const memberLookup = useMemo(() => {
    const byId = new Map<string, Anggota>();
    const byName = new Map<string, Anggota>();
    for (const a of anggota) {
      if (a.nomorAnggota) byId.set(a.nomorAnggota.trim().toLowerCase(), a);
      if (a.nisNip) byId.set(a.nisNip.trim().toLowerCase(), a);
      if (a.nisn) byId.set(a.nisn.trim().toLowerCase(), a);
      const nk = normalizeNameKey(a.nama);
      if (nk && !byName.has(nk)) byName.set(nk, a);
    }
    return { byId, byName };
  }, [anggota]);

  const embedVisits: KunjunganWithSource[] = useMemo(() => {
    return rawItems.map((item, idx) => {
      const cleanNo = (item.nomorAnggota || '').trim();
      const matchedMember =
        (cleanNo ? memberLookup.byId.get(cleanNo.toLowerCase()) : undefined) ||
        memberLookup.byName.get(normalizeNameKey(item.nama));

      const jenisPengunjung = normalizeToJenisAnggota(item.jenisPengunjung, matchedMember?.jenisAnggota);
      const kelas = (item.kelas || '').trim() || matchedMember?.kelas || undefined;
      const nomorAnggota = cleanNo || matchedMember?.nomorAnggota || matchedMember?.nisNip || undefined;
      const tanggal = (item.tanggal || '').trim();
      const waktuMasuk = (item.waktuMasuk || '').trim() || '-';
      const keperluan = (item.keperluan || '').trim() || 'Kunjungan Perpustakaan (Sematan)';

      return {
        id: `embed-visit-${idx + 1}-${tanggal || 'nodate'}-${normalizeNameKey(item.nama).slice(0, 16)}`,
        nomorKunjungan: `EMB-${String(idx + 1).padStart(4, '0')}`,
        tanggal,
        waktuMasuk,
        anggotaId: matchedMember?.id,
        nomorAnggota,
        nama: item.nama.trim(),
        jenisPengunjung,
        kelas,
        keperluan,
        createdAt: tanggal
          ? `${tanggal}T${waktuMasuk !== '-' ? waktuMasuk : '00:00:00'}`
          : '',
        sumberData: 'embed' as const,
      };
    });
  }, [rawItems, memberLookup]);

  return {
    hasEmbedSource: parsedFeed.valid,
    embedFeedUrl: parsedFeed.url,
    embedSourceHost: sourceHost || parsedFeed.hostname,
    embedVisits,
    isLoading,
    error,
    lastSyncedAt,
    refresh,
  };
}

export function mergeKunjunganBySource(
  webVisits: Kunjungan[],
  embedVisits: KunjunganWithSource[],
  sourceMode: VisitSourceMode
): KunjunganWithSource[] {
  const taggedWeb: KunjunganWithSource[] = webVisits.map((v) => ({
    ...v,
    sumberData: 'web',
  }));

  if (sourceMode === 'web') {
    return taggedWeb;
  }

  if (sourceMode === 'embed') {
    // Sort newest first so latest embedded entries show at the top cleanly
    return [...embedVisits].sort((a, b) => {
      const cmpDate = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (cmpDate !== 0) return cmpDate;
      return (b.waktuMasuk || '').localeCompare(a.waktuMasuk || '');
    });
  }

  // sourceMode === 'semua': combine and deduplicate obvious duplicates (same date + normalized name + HH:mm)
  const seen = new Set<string>();
  const merged: KunjunganWithSource[] = [];

  for (const w of taggedWeb) {
    const key = `${w.tanggal || ''}|${normalizeNameKey(w.nama)}|${(w.waktuMasuk || '').slice(0, 5)}`;
    seen.add(key);
    merged.push(w);
  }

  for (const e of embedVisits) {
    const key = `${e.tanggal || ''}|${normalizeNameKey(e.nama)}|${(e.waktuMasuk || '').slice(0, 5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(e);
  }

  return merged.sort((a, b) => {
    const cmpDate = (b.tanggal || '').localeCompare(a.tanggal || '');
    if (cmpDate !== 0) return cmpDate;
    return (b.waktuMasuk || '').localeCompare(a.waktuMasuk || '');
  });
}
