import { useState, useEffect, useMemo, useCallback } from 'react';
import { Anggota, JenisAnggota, Kunjungan, Settings } from '../types';
import { ExternalGuestVisit, validateExternalDataFeedUrl } from '../utils/embedUrlHelper';
import { db } from '../services/db';

export type VisitSourceMode = 'semua' | 'web' | 'embed';

export interface KunjunganWithSource extends Kunjungan {
  sumberData: 'web' | 'embed';
}

export function isEmbedVisitRecord(v: Partial<Kunjungan>): boolean {
  if (v.sumberData === 'embed') return true;
  const id = String(v.id || '').toUpperCase();
  const no = String(v.nomorKunjungan || '').toUpperCase();
  return id.startsWith('EMB-') || id.startsWith('EMBED-VISIT-') || no.startsWith('EMB-');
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
      lower === 'tu'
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

    let aborted = false;
    setIsLoading(true);
    setError(null);

    // Sync directly into the authoritative server & web database so all views share identical visit records
    db.syncEmbedVisitsToWeb({
      customUrl: parsedFeed.url,
      force: refreshNonce > 0,
    })
      .then((res) => {
        if (aborted) return;
        if (!res.ok) {
          throw new Error(res.message || 'Gagal menyinkronkan data kunjungan dari sumber sematan.');
        }
        setRawItems([]);
        setSourceHost(res.sourceHost || parsedFeed.hostname || '');
        setLastSyncedAt(res.syncedAt ? new Date(res.syncedAt).getTime() : Date.now());
        setError(null);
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

  // Reflect persisted embed visits from db.kunjungan (plus any unmerged fallback rawItems)
  const dbEmbedVisits: KunjunganWithSource[] = useMemo(() => {
    const allDb = db.getState().kunjungan || [];
    return allDb
      .filter((k) => isEmbedVisitRecord(k))
      .map((k) => ({ ...k, sumberData: 'embed' as const }));
  }, [lastSyncedAt, rawItems.length, db.getState().kunjungan.length]);

  const fallbackRawVisits: KunjunganWithSource[] = useMemo(() => {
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

  const embedVisits = dbEmbedVisits.length > 0 ? dbEmbedVisits : fallbackRawVisits;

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
  const taggedDb: KunjunganWithSource[] = webVisits.map((v) => ({
    ...v,
    sumberData: isEmbedVisitRecord(v) ? 'embed' : 'web',
  }));

  if (sourceMode === 'web') {
    return taggedDb.filter((v) => v.sumberData === 'web');
  }

  const makeKey = (v: Kunjungan) => {
    const t = String(v.waktuMasuk || '').trim();
    const timeKey = t.length >= 8 ? t.slice(0, 8) : t.slice(0, 5);
    return `${v.tanggal || ''}|${normalizeNameKey(v.nama)}|${timeKey}`;
  };

  if (sourceMode === 'embed') {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const result: KunjunganWithSource[] = [];

    for (const v of taggedDb) {
      if (v.sumberData !== 'embed') continue;
      seenIds.add(v.id);
      seenKeys.add(makeKey(v));
      result.push(v);
    }
    for (const e of embedVisits) {
      if (seenIds.has(e.id) || seenKeys.has(makeKey(e))) continue;
      seenIds.add(e.id);
      seenKeys.add(makeKey(e));
      result.push(e);
    }

    return result.sort((a, b) => {
      const cmpDate = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (cmpDate !== 0) return cmpDate;
      return (b.waktuMasuk || '').localeCompare(a.waktuMasuk || '');
    });
  }

  // sourceMode === 'semua': combine db records (web + persisted embed) with any live embed rows, zero duplicates
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const merged: KunjunganWithSource[] = [];

  for (const w of taggedDb) {
    seenIds.add(w.id);
    seenKeys.add(makeKey(w));
    merged.push(w);
  }

  for (const e of embedVisits) {
    if (seenIds.has(e.id) || seenKeys.has(makeKey(e))) continue;
    seenIds.add(e.id);
    seenKeys.add(makeKey(e));
    merged.push(e);
  }

  return merged.sort((a, b) => {
    const cmpDate = (b.tanggal || '').localeCompare(a.tanggal || '');
    if (cmpDate !== 0) return cmpDate;
    return (b.waktuMasuk || '').localeCompare(a.waktuMasuk || '');
  });
}
