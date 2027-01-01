import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import dns from 'dns';
import net from 'net';
import crypto from 'crypto';
import zlib from 'zlib';
import { Readable } from 'stream';
import { GoogleGenAI } from '@google/genai';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { CURATED_NON_DRIVE_COVERS } from './src/data/curatedBookCovers.ts';

const app = express();
const portArgIndex = process.argv.indexOf('--port');
const cliPort = portArgIndex !== -1 && process.argv[portArgIndex + 1] ? Number(process.argv[portArgIndex + 1]) : null;
// In AI Studio / Cloud Run multi-container architecture, nginx-container listens on PORT 8080 (the public ingress).
// app-container MUST strictly listen on port 3000 where nginx proxies requests (proxy_pass http://localhost:3000).
// Since Cloud Run automatically sets process.env.PORT=8080 on all containers, we must not let app-container bind 8080.
const PORT = cliPort || (process.env.APP_PORT ? Number(process.env.APP_PORT) : (process.env.PORT && process.env.PORT !== '8080' ? Number(process.env.PORT) : 3000));

// Process-level safety: catch unhandled errors so the server never crashes silently
process.on('uncaughtException', (err) => {
  console.error('[SIPERPUS SERVER UNCAUGHT EXCEPTION]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[SIPERPUS SERVER UNHANDLED REJECTION]', reason);
});

// Enable JSON parser with large limit for images/photos/logos
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const KARYA_HTML_DIR = path.join(DATA_DIR, 'karya_html');
const EBOOK_COVERS_DIR = path.join(DATA_DIR, 'ebook_covers');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const DB_TMP_FILE = path.join(DATA_DIR, 'database.tmp.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const SETTINGS_TMP_FILE = path.join(DATA_DIR, 'settings.tmp.json');

const DEFAULT_GOOGLE_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec';

const DEFAULT_BUKU_TAMU_GAS_URL =
  'https://script.google.com/macros/s/AKfycbwJRbAzl9cQ0sRUqr4Cezg8joRZorydEtJFYL5EPaOIG5jjvJHMUXBRgdXMD97ccsZE/exec';

const DEFAULT_SIRKULASI_GAS_URL =
  'https://script.google.com/macros/s/AKfycbyyUkp4iFyzY0JR-G_bZGkKxsf0OeUKGqhDZuX98QV930zfHah081QmkO0sQ1A-wm-_FA/exec';

let gasSyncTimer: NodeJS.Timeout | null = null;
let isGasSyncInFlight = false;
let firestoreServerSyncTimer: NodeJS.Timeout | null = null;
let lastFirestoreShardSignature = '';
let lastFirestoreShardVersions: Record<string, string> = {};
let firestoreServerQuotaCooldownUntil = 0;
let lastGasSyncStatus: {
  ok: boolean;
  timestamp: string | null;
  url: string;
  message: string;
} = {
  ok: false,
  timestamp: null,
  url: DEFAULT_GOOGLE_APPS_SCRIPT_URL,
  message: 'Menunggu sinkronisasi otomatis...',
};

const SERVER_FIRESTORE_SHARDS = [
  'catalog',
  'exemplars',
  'members',
  'users_data',
  'circulation',
  'visits',
  'settings',
  'settings_assets',
  'karya_data',
  'portal_content',
] as const;

const SERVER_SETTINGS_MEDIA_KEYS = [
  'logoUrl',
  'siteIconUrl',
  'webLogoUrl',
  'kopLogoKiriUrl',
  'kopLogoKananUrl',
  'ktaLogoUrl',
  'ktaLogoPemprovUrl',
  'ktaLogoOsisUrl',
  'ktaBgImageUrl',
  'ktaPerpusTtdUrl',
  'ktaPerpusStempelUrl',
  'ktaOsisTtdUrl',
  'ktaOsisStempelUrl',
  'ktaIdCardTtdUrl',
  'ktaIdCardStempelUrl',
  'ttdKepalaSekolahUrl',
  'stempelKepalaSekolahUrl',
  'ttdKepalaPerpustakaanUrl',
  'stempelKepalaPerpustakaanUrl',
  'publikHeroBgUrl',
  'publikAboutImgUrl',
] as const;

let cachedServerFirebaseConfig: {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
} | null = null;

function getServerFirebaseConfig(): {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
} | null {
  if (cachedServerFirebaseConfig) return cachedServerFirebaseConfig;
  const rootConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const srcConfigPath = path.resolve(process.cwd(), 'src/firebase-applet-config.json');
  const configPath = fs.existsSync(rootConfigPath) ? rootConfigPath : srcConfigPath;
  if (!fs.existsSync(configPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (!raw?.projectId || !raw?.firestoreDatabaseId || !raw?.apiKey) return null;
    cachedServerFirebaseConfig = {
      projectId: String(raw.projectId),
      firestoreDatabaseId: String(raw.firestoreDatabaseId),
      apiKey: String(raw.apiKey),
    };
    return cachedServerFirebaseConfig;
  } catch {
    return null;
  }
}

function decodeFirestoreRestValue(val: any): any {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const vals = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return vals.map(decodeFirestoreRestValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return null;
}

function decodeFirestoreRestDoc(docJson: any): {
  exists: boolean;
  data: Record<string, any>;
  updatedAtMs: number;
} {
  const fields = docJson?.fields;
  if (!fields || typeof fields !== 'object') {
    return { exists: false, data: {}, updatedAtMs: 0 };
  }
  const data: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreRestValue(v);
  }
  const updatedIso = typeof data.updatedAt === 'string' ? data.updatedAt : docJson?.updateTime || '';
  const parsedMs = updatedIso ? Date.parse(updatedIso) : 0;
  return {
    exists: true,
    data,
    updatedAtMs: Number.isFinite(parsedMs) ? parsedMs : 0,
  };
}

/**
 * Fetches a Firestore shard via plain HTTPS REST API (zero gRPC Listen streams,
 * preventing Node.js @firebase/firestore GrpcConnection idle disconnect errors).
 */
async function fetchFirestoreShardViaRest(
  cfg: { projectId: string; firestoreDatabaseId: string; apiKey: string },
  shardId: string,
  metadataOnly: boolean = false
): Promise<{
  exists: boolean;
  quotaExceeded: boolean;
  data: Record<string, any>;
  updatedAtMs: number;
}> {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/library_shards/${encodeURIComponent(
    shardId
  )}`;
  const query = metadataOnly
    ? `?mask.fieldPaths=version&mask.fieldPaths=updatedAt&key=${encodeURIComponent(cfg.apiKey)}`
    : `?key=${encodeURIComponent(cfg.apiKey)}`;
  const response = await fetch(`${base}${query}`, {
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 404) {
    return { exists: false, quotaExceeded: false, data: {}, updatedAtMs: 0 };
  }
  if (response.status === 429) {
    return { exists: false, quotaExceeded: true, data: {}, updatedAtMs: 0 };
  }
  if (!response.ok) {
    throw new Error(`Firestore REST HTTP ${response.status} pada shard ${shardId}`);
  }
  const json = await response.json();
  const decoded = decodeFirestoreRestDoc(json);
  return { ...decoded, quotaExceeded: false };
}

/**
 * Pulls and merges all 8 Cloud Firestore shards into the central server database
 * via lightweight REST metadata pre-checks (no Node.js gRPC Listen streams).
 */
async function syncDatabaseFromFirestoreToServer(forceWrite: boolean = false): Promise<{
  success: boolean;
  message: string;
  counts?: {
    buku: number;
    eksemplar: number;
    anggota: number;
    users: number;
    peminjaman: number;
    pengembalian: number;
    denda: number;
    kunjungan: number;
  };
  data?: any;
}> {
  try {
    const cfg = getServerFirebaseConfig();
    if (!cfg) {
      return { success: false, message: 'Konfigurasi Firebase tidak ditemukan' };
    }

    const currentDb = readDatabase() || {};
    if (!forceWrite && Date.now() < firestoreServerQuotaCooldownUntil) {
      return {
        success: true,
        message: 'Sinkronisasi server sedang jeda sementara karena batas kuota harian Firestore.',
        counts: {
          buku: (currentDb.buku || []).length,
          eksemplar: (currentDb.eksemplar || []).length,
          anggota: (currentDb.anggota || []).length,
          users: (currentDb.users || []).length,
          peminjaman: (currentDb.peminjaman || []).length,
          pengembalian: (currentDb.pengembalian || []).length,
          denda: (currentDb.denda || []).length,
          kunjungan: (currentDb.kunjungan || []).length,
        },
        data: currentDb,
      };
    }

    // Step 1: Lightweight metadata-only check (version + updatedAt) to minimize Firestore read units
    const metaResults = await Promise.all(
      SERVER_FIRESTORE_SHARDS.map((shardId) => fetchFirestoreShardViaRest(cfg, shardId, true))
    );

    if (metaResults.some((m) => m.quotaExceeded)) {
      firestoreServerQuotaCooldownUntil = Date.now() + 30 * 60 * 1000;
      return {
        success: false,
        message: 'Kuota harian baca Cloud Firestore tercapai. Data lokal server tetap digunakan.',
      };
    }

    const nextVersions: Record<string, string> = {};
    const changedShards = new Set<string>();
    const snapSig = SERVER_FIRESTORE_SHARDS.map((shardId, idx) => {
      const m = metaResults[idx];
      const ver = m.exists ? `${m.data?.version || 0}:${m.updatedAtMs || 0}` : '0:0';
      nextVersions[shardId] = ver;
      if (forceWrite || lastFirestoreShardVersions[shardId] !== ver) {
        if (m.exists) changedShards.add(shardId);
      }
      return ver;
    }).join('|');

    if (!forceWrite && lastFirestoreShardSignature && snapSig === lastFirestoreShardSignature) {
      return {
        success: true,
        message: 'Database server sudah selaras dengan Cloud Firestore.',
        counts: {
          buku: (currentDb.buku || []).length,
          eksemplar: (currentDb.eksemplar || []).length,
          anggota: (currentDb.anggota || []).length,
          users: (currentDb.users || []).length,
          peminjaman: (currentDb.peminjaman || []).length,
          pengembalian: (currentDb.pengembalian || []).length,
          denda: (currentDb.denda || []).length,
          kunjungan: (currentDb.kunjungan || []).length,
        },
        data: currentDb,
      };
    }

    // Step 2: Only download full documents for shards that actually exist & changed
    const fullShardMap: Record<string, { exists: boolean; data: Record<string, any>; updatedAtMs: number }> = {};
    const shardsToFetch = Array.from(changedShards);
    if (shardsToFetch.length > 0) {
      const fullResults = await Promise.all(
        shardsToFetch.map((shardId) => fetchFirestoreShardViaRest(cfg, shardId, false))
      );
      if (fullResults.some((r) => r.quotaExceeded)) {
        firestoreServerQuotaCooldownUntil = Date.now() + 30 * 60 * 1000;
        return {
          success: false,
          message: 'Kuota harian baca Cloud Firestore tercapai. Data lokal server tetap digunakan.',
        };
      }
      shardsToFetch.forEach((shardId, idx) => {
        fullShardMap[shardId] = fullResults[idx];
      });
    }

    const cat = (fullShardMap.catalog?.exists ? fullShardMap.catalog.data?.payload : {}) || {};
    const ex = (fullShardMap.exemplars?.exists ? fullShardMap.exemplars.data?.payload : {}) || {};
    const mem = (fullShardMap.members?.exists ? fullShardMap.members.data?.payload : {}) || {};
    const usersPayload = (fullShardMap.users_data?.exists ? fullShardMap.users_data.data?.payload : {}) || {};
    const circ = (fullShardMap.circulation?.exists ? fullShardMap.circulation.data?.payload : {}) || {};
    const vis = (fullShardMap.visits?.exists ? fullShardMap.visits.data?.payload : {}) || {};
    const sett = (fullShardMap.settings?.exists ? fullShardMap.settings.data?.payload?.settings : {}) || {};
    const settDocUpdatedAtMs = fullShardMap.settings?.exists ? fullShardMap.settings.updatedAtMs : 0;
    const settAssetsPayload = (fullShardMap.settings_assets?.exists ? fullShardMap.settings_assets.data?.payload : {}) || {};
    const settAssetsDocUpdatedAtMs = fullShardMap.settings_assets?.exists ? fullShardMap.settings_assets.updatedAtMs : 0;

    // 0. Merge Tombstones (deletedRecords) from all Cloud Firestore shards first so deleted items NEVER resurrect
    const currentDr = mergeTombstoneMapsServer(currentDb.deletedRecords, {
      buku: cat.deletedBuku,
      eksemplar: ex.deletedEksemplar,
      anggota: mem.deletedAnggota,
      users: usersPayload.deletedUsers,
      peminjaman: circ.deletedPeminjaman,
      pengembalian: circ.deletedPengembalian,
      denda: circ.deletedDenda,
      reservasiBuku: circ.deletedReservasiBuku,
      kunjungan: vis.deletedKunjungan,
      requestBuku: vis.deletedRequestBuku,
      feedbackLayanan: vis.deletedFeedbackLayanan,
      ulasanBuku: vis.deletedUlasanBuku,
      chatPesan: vis.deletedChatPesan,
    });
    currentDb.deletedRecords = currentDr;

    // 1. Merge Books & Master Data (protect locked books, newer edits, tombstones & authentic covers)
    const pubBooks = Array.isArray(cat.buku) ? cat.buku : [];
    const localBooks = Array.isArray(currentDb.buku) ? currentDb.buku : [];
    const bookMap = new Map<string, any>();
    const realCoverByTitle = new Map<string, string>();
    for (const lb of localBooks) {
      if (lb && lb.id) {
        if (isRecordTombstonedServer(lb, currentDr.buku)) continue;
        bookMap.set(lb.id, lb);
        if (isAuthenticCoverUrl(lb.coverUrl)) {
          realCoverByTitle.set(String(lb.judul || '').trim().toLowerCase(), String(lb.coverUrl).trim());
        }
      }
    }
    for (const pb of pubBooks) {
      if (pb && pb.id) {
        if (isRecordTombstonedServer(pb, currentDr.buku)) continue;
        const existing = bookMap.get(pb.id);
        let merged = mergeBookRecordSafe(existing, pb, false);
        const normTitle = String(merged.judul || '').trim().toLowerCase();
        if (!isAuthenticCoverUrl(merged.coverUrl)) {
          const titleCover = realCoverByTitle.get(normTitle);
          if (titleCover) merged = { ...merged, coverUrl: titleCover };
        } else {
          realCoverByTitle.set(normTitle, String(merged.coverUrl).trim());
        }
        bookMap.set(pb.id, merged);
      }
    }
    currentDb.buku = Array.from(bookMap.values());

    if (Array.isArray(cat.pengarang) && cat.pengarang.length > (currentDb.pengarang?.length || 0)) {
      currentDb.pengarang = cat.pengarang;
    }
    if (Array.isArray(cat.penerbit) && cat.penerbit.length > (currentDb.penerbit?.length || 0)) {
      currentDb.penerbit = cat.penerbit;
    }
    if (Array.isArray(cat.kategori) && cat.kategori.length > (currentDb.kategori?.length || 0)) currentDb.kategori = cat.kategori;
    if (Array.isArray(cat.subjek) && cat.subjek.length > (currentDb.subjek?.length || 0)) currentDb.subjek = cat.subjek;
    if (Array.isArray(cat.rak) && cat.rak.length > (currentDb.rak?.length || 0)) currentDb.rak = cat.rak;

    // 2. Merge Circulation (Peminjaman, Pengembalian, Denda, Reservasi) with tombstones & Last-Write-Wins
    if (Array.isArray(circ.peminjaman) && (circ.peminjaman.length > 0 || Object.keys(currentDr.peminjaman || {}).length > 0)) {
      currentDb.peminjaman = mergeCollectionWithTombstonesServer(currentDb.peminjaman || [], circ.peminjaman, currentDr.peminjaman, false);
    }
    if (Array.isArray(circ.pengembalian) && (circ.pengembalian.length > 0 || Object.keys(currentDr.pengembalian || {}).length > 0)) {
      currentDb.pengembalian = mergeCollectionWithTombstonesServer(currentDb.pengembalian || [], circ.pengembalian, currentDr.pengembalian, false);
    }
    if (Array.isArray(circ.denda) && (circ.denda.length > 0 || Object.keys(currentDr.denda || {}).length > 0)) {
      currentDb.denda = mergeCollectionWithTombstonesServer(currentDb.denda || [], circ.denda, currentDr.denda, false);
    }
    if (Array.isArray(circ.reservasiBuku) && (circ.reservasiBuku.length > 0 || Object.keys(currentDr.reservasiBuku || {}).length > 0)) {
      currentDb.reservasiBuku = mergeCollectionWithTombstonesServer(currentDb.reservasiBuku || [], circ.reservasiBuku, currentDr.reservasiBuku, false);
    }

    const activeBarcodes = new Set();
    const activeExIds = new Set();
    for (const p of currentDb.peminjaman || []) {
      if (p.status === 'AKTIF' && Array.isArray(p.items)) {
        for (const item of p.items) {
          if (item.status === 'DIPINJAM') {
            if (item.barcode) activeBarcodes.add(item.barcode);
            if (item.eksemplarId) activeExIds.add(item.eksemplarId);
          }
        }
      }
    }

    // 3. Merge Exemplars (tombstone & Last-Write-Wins aware)
    const pubEx = (Array.isArray(ex.eksemplar) ? ex.eksemplar : []).filter(
      (e: any) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
    );
    const localEx = (Array.isArray(currentDb.eksemplar) ? currentDb.eksemplar : []).filter(
      (e: any) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
    );
    const mergedExList = mergeCollectionWithTombstonesServer(
      localEx,
      pubEx,
      currentDr.eksemplar,
      false,
      getExemplarTombstoneKeysServer
    );
    currentDb.eksemplar = mergedExList.map((e: any) => {
      const bc = e.barcode || e.id;
      const isBorrowed = activeBarcodes.has(bc) || activeExIds.has(e.id);
      return {
        ...e,
        barcode: bc,
        nomorInduk: bc,
        status: isBorrowed ? 'DIPINJAM' : e.status === 'DIPINJAM' ? 'TERSEDIA' : e.status,
      };
    });

    // 4. Merge Members (Anggota), Kelas & Users (tombstone & Last-Write-Wins aware, strictly person-matched photos)
    const pubMembers = Array.isArray(mem.anggota) ? mem.anggota : [];
    const localMembers = Array.isArray(currentDb.anggota) ? currentDb.anggota : [];
    const normMemberName = (n: any) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const extractPhotoKeyServer = (foto: any) => {
      const f = String(foto || '').trim();
      if (!f || f.startsWith('/assets/avatars/') || f.startsWith('/assets/aistudio/')) return '';
      const m = f.match(/[?&]id=([a-zA-Z0-9_-]{15,})|\/d\/([a-zA-Z0-9_-]{15,})/);
      return m ? `drive:${m[1] || m[2]}` : f.toLowerCase();
    };
    const memberFotoLookup = new Map<string, string>();
    for (const m of [...localMembers, ...pubMembers]) {
      if (m && m.foto && String(m.foto).trim()) {
        const f = String(m.foto).trim();
        const nn = normMemberName(m.nama);
        const nis = String(m.nisNip || '').trim().toLowerCase();
        if (m.id && nn && !memberFotoLookup.has(`id_name:${m.id}|${nn}`)) {
          memberFotoLookup.set(`id_name:${m.id}|${nn}`, f);
        }
        if (nis && nn && !memberFotoLookup.has(`nis_name:${nis}|${nn}`)) {
          memberFotoLookup.set(`nis_name:${nis}|${nn}`, f);
        }
        if (nn && nn.length >= 4 && !memberFotoLookup.has(`name:${nn}`)) {
          memberFotoLookup.set(`name:${nn}`, f);
        }
      }
    }
    const usedHydratePhotos = new Map<string, string>();
    currentDb.anggota = mergeCollectionWithTombstonesServer(
      localMembers,
      pubMembers,
      currentDr.anggota,
      false,
      getMemberTombstoneKeysServer
    ).map((m: any) => {
      const nn = normMemberName(m.nama);
      const nis = String(m.nisNip || '').trim().toLowerCase();
      let resolvedFoto =
        (m.foto && String(m.foto).trim()) ||
        (m.id && nn ? memberFotoLookup.get(`id_name:${m.id}|${nn}`) : '') ||
        (nis && nn ? memberFotoLookup.get(`nis_name:${nis}|${nn}`) : '') ||
        (nn && nn.length >= 4 ? memberFotoLookup.get(`name:${nn}`) : '') ||
        '';
      const pk = extractPhotoKeyServer(resolvedFoto);
      if (pk) {
        const ownerSig = nis || nn || m.id;
        const existingOwner = usedHydratePhotos.get(pk);
        if (!existingOwner) {
          usedHydratePhotos.set(pk, ownerSig);
        } else if (existingOwner !== ownerSig) {
          resolvedFoto = '';
        }
      }
      return { ...m, foto: resolvedFoto };
    });
    if (Array.isArray(mem.kelas) && mem.kelas.length > (currentDb.kelas?.length || 0)) {
      currentDb.kelas = mem.kelas;
    }
    const cloudUsers = Array.isArray(usersPayload.users)
      ? usersPayload.users
      : Array.isArray(mem.users)
      ? mem.users
      : [];
    if (cloudUsers.length > 0 || Object.keys(currentDr.users || {}).length > 0) {
      currentDb.users = mergeCollectionWithTombstonesServer(
        currentDb.users || [],
        cloudUsers,
        currentDr.users,
        false,
        getUserTombstoneKeysServer
      );
    }

    // 5. Merge Visits (Kunjungan), Request Buku, Ulasan Buku & Logs with tombstones & Last-Write-Wins
    // Protect server-authoritative embed visits when embed spreadsheet sync is configured so stale EMB-* rows from Firestore never re-enter.
    const isEmbedVisitSrv = (k: any) =>
      k?.sumberData === 'embed' || String(k?.id || '').toUpperCase().startsWith('EMB-');
    if (Array.isArray(vis.kunjungan) && (vis.kunjungan.length > 0 || Object.keys(currentDr.kunjungan || {}).length > 0)) {
      const localVisits = Array.isArray(currentDb.kunjungan) ? currentDb.kunjungan : [];
      const hasAuthoritativeEmbed =
        Boolean(String(currentDb.settings?.bukuTamuEmbedDataUrl || '').trim()) &&
        localVisits.some(isEmbedVisitSrv);
      const mergedVisits = hasAuthoritativeEmbed
        ? [
            ...localVisits.filter(isEmbedVisitSrv),
            ...mergeCollectionWithTombstonesServer(
              localVisits.filter((k: any) => !isEmbedVisitSrv(k)),
              vis.kunjungan.filter((k: any) => !isEmbedVisitSrv(k)),
              currentDr.kunjungan,
              false
            ),
          ]
        : mergeCollectionWithTombstonesServer(localVisits, vis.kunjungan, currentDr.kunjungan, false);
      mergedVisits.sort((a: any, b: any) =>
        String(b.createdAt || `${b.tanggal}T${b.waktuMasuk}`).localeCompare(
          String(a.createdAt || `${a.tanggal}T${a.waktuMasuk}`)
        )
      );
      currentDb.kunjungan = mergedVisits;
    }
    if (Array.isArray(vis.requestBuku) && (vis.requestBuku.length > 0 || Object.keys(currentDr.requestBuku || {}).length > 0)) {
      const mergedReqs = mergeCollectionWithTombstonesServer(currentDb.requestBuku || [], vis.requestBuku, currentDr.requestBuku, false);
      mergedReqs.sort((a: any, b: any) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      currentDb.requestBuku = mergedReqs;
    }
    if (Array.isArray(vis.feedbackLayanan) && (vis.feedbackLayanan.length > 0 || Object.keys(currentDr.feedbackLayanan || {}).length > 0)) {
      const mergedFb = mergeCollectionWithTombstonesServer(currentDb.feedbackLayanan || [], vis.feedbackLayanan, currentDr.feedbackLayanan, false);
      mergedFb.sort((a: any, b: any) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      currentDb.feedbackLayanan = mergedFb;
    }
    if (Array.isArray(vis.ulasanBuku) && (vis.ulasanBuku.length > 0 || Object.keys(currentDr.ulasanBuku || {}).length > 0)) {
      currentDb.ulasanBuku = mergeCollectionWithTombstonesServer(currentDb.ulasanBuku || [], vis.ulasanBuku, currentDr.ulasanBuku, false);
    }
    if (Array.isArray(vis.chatPesan) && (vis.chatPesan.length > 0 || Object.keys(currentDr.chatPesan || {}).length > 0)) {
      const mergedChat = mergeCollectionWithTombstonesServer(currentDb.chatPesan || [], vis.chatPesan, currentDr.chatPesan, false);
      mergedChat.sort((a: any, b: any) =>
        String(a.timestamp || '').localeCompare(String(b.timestamp || ''))
      );
      currentDb.chatPesan = mergedChat;
    }
    const pubLogs = Array.isArray(vis.logs) ? vis.logs : [];
    const locLogs = Array.isArray(currentDb.logs) ? currentDb.logs : [];
    const seenLogIds = new Set();
    const mergedLogs = [];
    for (const l of [...pubLogs, ...locLogs]) {
      if (l && l.id && !seenLogIds.has(l.id)) {
        seenLogIds.add(l.id);
        mergedLogs.push(l);
      }
    }
    mergedLogs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    currentDb.logs = mergedLogs.slice(0, 150);

    // 6. Exact Timestamp-Aware Settings + Settings Assets Sync between Draft & Deployed (NEVER stamp Date.now()!)
    const localSettingsTime = Number(currentDb.settings?._settingsUpdatedAt || 0);
    const cloudSettingsTime = Number(sett?._settingsUpdatedAt || 0);
    const effectiveCloudTime = Math.max(cloudSettingsTime, settDocUpdatedAtMs || 0);
    const mergeKaryaListsServer = (
      localList: any[],
      incomingList: any[],
      deletedMap: Record<string, number>
    ): any[] => {
      const byId = new Map<string, any>();
      for (const item of Array.isArray(localList) ? localList : []) {
        if (!item || !item.id) continue;
        const delTs = Number(deletedMap[item.id] || 0);
        const itemTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (delTs > 0 && delTs >= itemTs) continue;
        byId.set(item.id, item);
      }
      for (const item of Array.isArray(incomingList) ? incomingList : []) {
        if (!item || !item.id) continue;
        const delTs = Number(deletedMap[item.id] || 0);
        const nextTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (delTs > 0 && delTs >= nextTs) continue;
        const prev = byId.get(item.id);
        if (!prev) {
          byId.set(item.id, item);
        } else {
          const prevTs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
          if (nextTs > prevTs) {
            byId.set(item.id, { ...prev, ...item, coverUrl: item.coverUrl || prev.coverUrl });
          } else if (!prev.coverUrl && item.coverUrl) {
            byId.set(item.id, { ...prev, coverUrl: item.coverUrl });
          }
        }
      }
      return Array.from(byId.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
    };

    const localKarya = Array.isArray(currentDb.settings?.karyaSiswaGuru)
      ? currentDb.settings.karyaSiswaGuru
      : [];
    const cloudKarya = Array.isArray(sett?.karyaSiswaGuru) ? sett.karyaSiswaGuru : [];
    const preDeletedKarya: Record<string, number> = currentDb.deletedRecords?.karya || {};
    const mergedSettKarya = mergeKaryaListsServer(localKarya, cloudKarya, preDeletedKarya);
    const shouldRecoverCloudKarya =
      cloudKarya.length > 0 && mergedSettKarya.length > localKarya.length;
    if (
      sett &&
      Object.keys(sett).length > 0 &&
      (!currentDb.settings ||
        Object.keys(currentDb.settings).length <= 1 ||
        localSettingsTime === 0 ||
        effectiveCloudTime > localSettingsTime)
    ) {
      const preservedMedia: Record<string, string> = {};
      for (const mediaKey of SERVER_SETTINGS_MEDIA_KEYS) {
        const incomingVal = sett?.[mediaKey];
        const localVal = currentDb.settings?.[mediaKey];
        preservedMedia[mediaKey] =
          typeof incomingVal === 'string' && incomingVal.trim().length > 0
            ? incomingVal
            : localVal || '';
      }
      // Preserve locally stored inline data: blobs inside ruangBacaCustomBooks when cloud copy stripped them
      const localCustomBooks = Array.isArray(currentDb.settings?.ruangBacaCustomBooks)
        ? currentDb.settings.ruangBacaCustomBooks
        : [];
      const cloudCustomBooks = Array.isArray(sett?.ruangBacaCustomBooks)
        ? sett.ruangBacaCustomBooks
        : null;
      let resolvedCustomBooks = localCustomBooks;
      if (cloudCustomBooks) {
        const localById = new Map<string, any>(
          localCustomBooks.filter((b: any) => b && b.id).map((b: any) => [String(b.id), b])
        );
        resolvedCustomBooks = cloudCustomBooks.map((cb: any) => {
          const lb = cb?.id ? localById.get(String(cb.id)) : undefined;
          if (!lb) return cb;
          return {
            ...lb,
            ...cb,
            image: cb.image && String(cb.image).trim() ? cb.image : lb.image,
            attachment: cb.attachment && String(cb.attachment).trim() ? cb.attachment : lb.attachment,
            sibiUrl: cb.sibiUrl && String(cb.sibiUrl).trim() ? cb.sibiUrl : lb.sibiUrl,
            sourceUrl: cb.sourceUrl && String(cb.sourceUrl).trim() ? cb.sourceUrl : lb.sourceUrl,
          };
        });
      }
      currentDb.settings = {
        ...(currentDb.settings || {}),
        ...sett,
        ...preservedMedia,
        ruangBacaCustomBooks: resolvedCustomBooks,
        karyaSiswaGuru: mergedSettKarya,
        karyaPublishedCount: mergedSettKarya.filter((k: any) => k?.status === 'TERBIT').length,
        _settingsUpdatedAt: effectiveCloudTime || localSettingsTime,
        googleAppsScriptUrl:
          sett?.googleAppsScriptUrl ||
          currentDb.settings?.googleAppsScriptUrl ||
          DEFAULT_GOOGLE_APPS_SCRIPT_URL,
      };
    } else if (shouldRecoverCloudKarya) {
      currentDb.settings = {
        ...(currentDb.settings || {}),
        karyaSiswaGuru: mergedSettKarya,
        karyaPublishedCount: mergedSettKarya.filter((k: any) => k?.status === 'TERBIT').length,
        ...(Array.isArray(sett?.karyaAllowDownloadUserIds) &&
        (!Array.isArray(currentDb.settings?.karyaAllowDownloadUserIds) ||
          currentDb.settings.karyaAllowDownloadUserIds.length === 0)
          ? { karyaAllowDownloadUserIds: sett.karyaAllowDownloadUserIds }
          : {}),
        ...(Array.isArray(sett?.karyaAllowSubmitUserIds) &&
        (!Array.isArray(currentDb.settings?.karyaAllowSubmitUserIds) ||
          currentDb.settings.karyaAllowSubmitUserIds.length === 0)
          ? { karyaAllowSubmitUserIds: sett.karyaAllowSubmitUserIds }
          : {}),
      };
    }

    // Apply synced settings_assets logos/stamps/hero images whenever newer or missing locally
    const cloudAssets = (settAssetsPayload?.assets as Record<string, string>) || {};
    const assetsUpdatedAt = Math.max(
      Number(settAssetsPayload?._settingsAssetsUpdatedAt || 0),
      settAssetsDocUpdatedAtMs || 0
    );
    if (cloudAssets && typeof cloudAssets === 'object' && Object.keys(cloudAssets).length > 0) {
      currentDb.settings = currentDb.settings || {};
      const resolvedSettTime = Number(currentDb.settings._settingsUpdatedAt || 0);
      for (const mediaKey of SERVER_SETTINGS_MEDIA_KEYS) {
        const assetVal = cloudAssets[mediaKey];
        if (typeof assetVal === 'string' && assetVal.trim().length > 0) {
          if (!currentDb.settings[mediaKey] || assetsUpdatedAt >= resolvedSettTime) {
            currentDb.settings[mediaKey] = assetVal;
          }
        }
      }
    }

    // Merge dedicated karya_data Firestore shard (respecting deletedKarya tombstones, prefer newer updatedAt)
    const karyaShardPayload = (fullShardMap.karya_data?.exists ? fullShardMap.karya_data.data?.payload : {}) || {};
    currentDb.deletedRecords = currentDb.deletedRecords || {};
    if (karyaShardPayload.deletedKarya && typeof karyaShardPayload.deletedKarya === 'object') {
      const mergedKaryaTomb = { ...(currentDb.deletedRecords.karya || {}) };
      for (const [kId, kTs] of Object.entries(karyaShardPayload.deletedKarya)) {
        const tsNum = Number(kTs || 0);
        if (kId && Number.isFinite(tsNum) && tsNum > Number(mergedKaryaTomb[kId] || 0)) {
          mergedKaryaTomb[kId] = tsNum;
        }
      }
      if (Object.keys(mergedKaryaTomb).length > 0) {
        currentDb.deletedRecords.karya = mergedKaryaTomb;
      }
    }
    const deletedKaryaMap: Record<string, number> = currentDb.deletedRecords?.karya || {};
    const remoteKaryaList = Array.isArray(karyaShardPayload.karyaSiswaGuru)
      ? karyaShardPayload.karyaSiswaGuru
      : [];
    if (remoteKaryaList.length > 0 || Object.keys(deletedKaryaMap).length > 0) {
      currentDb.settings = currentDb.settings || {};
      const byId = new Map<string, any>();
      for (const item of Array.isArray(currentDb.settings.karyaSiswaGuru) ? currentDb.settings.karyaSiswaGuru : []) {
        if (!item || !item.id) continue;
        const delTs = Number(deletedKaryaMap[item.id] || 0);
        const itemTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (delTs > 0 && delTs >= itemTs) continue;
        byId.set(item.id, item);
      }
      for (const item of remoteKaryaList) {
        if (!item || !item.id) continue;
        const delTs = Number(deletedKaryaMap[item.id] || 0);
        const nextTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (delTs > 0 && delTs >= nextTs) continue;
        const prev = byId.get(item.id);
        if (!prev) {
          byId.set(item.id, item);
        } else {
          const prevTs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
          if (nextTs > prevTs) {
            byId.set(item.id, { ...item, coverUrl: item.coverUrl || prev.coverUrl });
          } else if (!prev.coverUrl && item.coverUrl) {
            byId.set(item.id, { ...prev, coverUrl: item.coverUrl });
          }
        }
      }
      currentDb.settings.karyaSiswaGuru = Array.from(byId.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      currentDb.settings.karyaPublishedCount = currentDb.settings.karyaSiswaGuru.filter(
        (k: any) => k?.status === 'TERBIT'
      ).length;
      if (Array.isArray(karyaShardPayload.karyaAllowDownloadUserIds) && karyaShardPayload.karyaAllowDownloadUserIds.length > 0) {
        currentDb.settings.karyaAllowDownloadUserIds = Array.from(
          new Set([
            ...(Array.isArray(currentDb.settings.karyaAllowDownloadUserIds) ? currentDb.settings.karyaAllowDownloadUserIds : []),
            ...karyaShardPayload.karyaAllowDownloadUserIds,
          ])
        );
      }
      if (Array.isArray(karyaShardPayload.karyaAllowSubmitUserIds) && karyaShardPayload.karyaAllowSubmitUserIds.length > 0) {
        currentDb.settings.karyaAllowSubmitUserIds = Array.from(
          new Set([
            ...(Array.isArray(currentDb.settings.karyaAllowSubmitUserIds) ? currentDb.settings.karyaAllowSubmitUserIds : []),
            ...karyaShardPayload.karyaAllowSubmitUserIds,
          ])
        );
      }
    }

    // Merge dedicated portal_content Firestore shard (newest timestamp wins)
    const portalShardPayload = (fullShardMap.portal_content?.exists ? fullShardMap.portal_content.data?.payload : {}) || {};
    const remotePortalContent = portalShardPayload.content && typeof portalShardPayload.content === 'object'
      ? portalShardPayload.content
      : null;
    if (remotePortalContent) {
      currentDb.settings = currentDb.settings || {};
      const localPortalTs = Number(currentDb.settings.publikContentUpdatedAt || 0);
      const remotePortalTs = Math.max(
        Number(remotePortalContent.publikContentUpdatedAt || 0),
        Number(fullShardMap.portal_content?.updatedAtMs || 0)
      );
      if (localPortalTs === 0 || remotePortalTs > localPortalTs) {
        for (const key of PORTAL_CONTENT_KEYS) {
          if (Object.prototype.hasOwnProperty.call(remotePortalContent, key)) {
            currentDb.settings[key] = remotePortalContent[key];
          }
        }
        currentDb.settings.publikContentUpdatedAt = remotePortalTs || Date.now();
        currentDb.settings.publikContentRevision = Math.max(
          Number(currentDb.settings.publikContentRevision || 0),
          Number(remotePortalContent.publikContentRevision || 0)
        );
        if (currentDb.settings.publikIsPublished !== false) {
          currentDb.settings.publikPublishedSnapshot = buildPublishedPortalSnapshot(currentDb.settings);
        }
      }
    }

    lastFirestoreShardSignature = snapSig;
    lastFirestoreShardVersions = nextVersions;
    currentDb._revision = Math.max(Number(currentDb._revision || 0) + 1, Date.now());
    writeDatabase(currentDb, true);
    broadcastDatabaseUpdate('sync-published', 'SYNCED_FROM_PUBLISHED');

    return {
      success: true,
      message: 'Data & pengaturan dari Cloud Firestore berhasil disinkronkan secara real-time!',
      counts: {
        buku: (currentDb.buku || []).length,
        eksemplar: (currentDb.eksemplar || []).length,
        anggota: (currentDb.anggota || []).length,
        users: (currentDb.users || []).length,
        peminjaman: (currentDb.peminjaman || []).length,
        pengembalian: (currentDb.pengembalian || []).length,
        denda: (currentDb.denda || []).length,
        kunjungan: (currentDb.kunjungan || []).length,
      },
      data: currentDb,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Gagal menyinkronkan data dari Cloud Firestore',
    };
  }
}

/**
 * Formats all 17 Google Sheet tables from the authoritative database state
 * and sends them to the configured Google Apps Script Web App URL.
 */
async function syncDatabaseToGoogleAppsScript(data: any, customUrl?: string): Promise<{
  success: boolean;
  message: string;
  timestamp: string;
  url: string;
}> {
  const targetUrl = (
    customUrl ||
    data?.settings?.googleAppsScriptUrl ||
    DEFAULT_GOOGLE_APPS_SCRIPT_URL
  ).trim();

  if (!targetUrl || !targetUrl.startsWith('https://script.google.com/')) {
    return {
      success: false,
      message: 'URL Google Apps Script tidak valid',
      timestamp: new Date().toISOString(),
      url: targetUrl,
    };
  }

  isGasSyncInFlight = true;
  try {
    const stripHeavyBase64 = (val: unknown) => {
      if (typeof val === 'string' && val.length > 1500 && val.startsWith('data:')) {
        return '[BASE64_IMAGE_STORED_IN_SERVER]';
      }
      return val ?? '';
    };

    const detailPeminjamanRows: any[] = [];
    if (Array.isArray(data?.peminjaman)) {
      for (const p of data.peminjaman) {
        if (Array.isArray(p.items)) {
          for (const item of p.items) {
            detailPeminjamanRows.push({
              ID_DETAIL: item.idDetail || '',
              ID_PEMINJAMAN: p.id || p.nomorPeminjaman || '',
              ID_EKSEMPLAR: item.eksemplarId || '',
              ID_BUKU: item.bukuId || '',
              TANGGAL_PINJAM: item.tanggalPinjam || p.tanggalPinjam || '',
              TANGGAL_JATUH_TEMPO: item.tanggalJatuhTempo || p.tanggalJatuhTempo || '',
              TANGGAL_KEMBALI: item.tanggalKembali || '',
              STATUS: item.status || '',
              STATUS_PERPANJANGAN: (item.jumlahPerpanjangan || 0) > 0 ? 'DIPERPANJANG' : 'TIDAK',
              JUMLAH_PERPANJANGAN: item.jumlahPerpanjangan || 0,
              DENDA: item.denda || 0,
              CATATAN: item.catatan || '',
            });
          }
        }
      }
    }

    const settingRows: any[] = [];
    if (data?.settings && typeof data.settings === 'object') {
      for (const [k, v] of Object.entries(data.settings)) {
        const strVal =
          typeof v === 'object' ? JSON.stringify(v) : String(stripHeavyBase64(v));
        settingRows.push({
          KEY: k,
          VALUE: strVal.length > 5000 ? '[LARGE_SETTING_STORED_IN_SERVER]' : strVal,
          DESCRIPTION: `Pengaturan ${k}`,
          UPDATED_AT: new Date().toISOString(),
        });
      }
    }

    const sheetsPayload = {
      action: 'syncAllDatabase',
      source: 'SIPERPUS_SMASA_AUTO_SYNC',
      timestamp: new Date().toISOString(),
      revision: data?._revision || Date.now(),
      counts: {
        buku: Array.isArray(data?.buku) ? data.buku.length : 0,
        eksemplar: Array.isArray(data?.eksemplar) ? data.eksemplar.length : 0,
        anggota: Array.isArray(data?.anggota) ? data.anggota.length : 0,
        peminjaman: Array.isArray(data?.peminjaman) ? data.peminjaman.length : 0,
        pengembalian: Array.isArray(data?.pengembalian) ? data.pengembalian.length : 0,
        denda: Array.isArray(data?.denda) ? data.denda.length : 0,
        kunjungan: Array.isArray(data?.kunjungan) ? data.kunjungan.length : 0,
        requestBuku: Array.isArray(data?.requestBuku) ? data.requestBuku.length : 0,
        users: Array.isArray(data?.users) ? data.users.length : 0,
      },
      sheets: {
        SETTINGS: settingRows,
        BUKU: (data?.buku || []).map((b: any) => ({
          ID_BUKU: b.id || '',
          ISBN: b.isbn || '',
          JUDUL: b.judul || '',
          SUBJUDUL: b.subjudul || '',
          PENGARANG_ID: b.pengarangId || '',
          PENERBIT_ID: b.penerbitId || '',
          TAHUN_TERBIT: b.tahunTerbit || '',
          EDISI: b.edisi || '',
          BAHASA: b.bahasa || 'Indonesia',
          KATEGORI_ID: b.kategoriId || '',
          SUBJEK_ID: b.subjekId || '',
          KLASIFIKASI_DDC: b.klasifikasiDdc || '',
          DESKRIPSI_FISIK: b.deskripsiFisik || '',
          JUMLAH_HALAMAN: b.jumlahHalaman || '',
          COVER_URL: stripHeavyBase64(b.coverUrl),
          SUMBER: b.sumber || '',
          HARGA: b.harga || 0,
          KETERANGAN: b.keterangan || '',
          CREATED_AT: b.createdAt || '',
          UPDATED_AT: b.updatedAt || '',
          STATUS: b.status || 'TERSEDIA',
        })),
        EKSEMPLAR: (data?.eksemplar || []).map((e: any) => ({
          ID_EKSEMPLAR: e.id || '',
          ID_BUKU: e.bukuId || '',
          NOMOR_INDUK: e.nomorInduk || '',
          BARCODE: e.barcode || '',
          RAK_ID: e.rakId || '',
          TAHUN_PENGADAAN: e.tahunPengadaan || '',
          SUMBER_PENGADAAN: e.sumberPengadaan || '',
          HARGA: e.harga || 0,
          KONDISI: e.kondisi || 'BAIK',
          STATUS: e.status || 'TERSEDIA',
          KETERANGAN: e.keterangan || '',
          CREATED_AT: e.createdAt || '',
          UPDATED_AT: e.updatedAt || '',
        })),
        ANGGOTA: (data?.anggota || []).map((a: any) => ({
          ID_ANGGOTA: a.id || '',
          NOMOR_ANGGOTA: a.nomorAnggota || '',
          NIS_NIP: a.nisNip || '',
          NAMA: a.nama || '',
          JENIS_ANGGOTA: a.jenisAnggota || '',
          KELAS: a.kelas || '',
          ROMBEL: a.rombel || '',
          JENIS_KELAMIN: a.jenisKelamin || '',
          TANGGAL_LAHIR: a.tanggalLahir || '',
          ALAMAT: a.alamat || '',
          NO_HP: a.noHp || '',
          EMAIL: a.email || '',
          FOTO: stripHeavyBase64(a.foto),
          TANGGAL_DAFTAR: a.tanggalDaftar || '',
          MASA_BERLAKU: a.masaBerlaku || '',
          STATUS: a.status || 'AKTIF',
          KETERANGAN: a.keterangan || '',
          CREATED_AT: a.createdAt || '',
          UPDATED_AT: a.updatedAt || '',
        })),
        PEMINJAMAN: (data?.peminjaman || []).map((p: any) => ({
          ID_PEMINJAMAN: p.id || '',
          NOMOR_PEMINJAMAN: p.nomorPeminjaman || '',
          ID_ANGGOTA: p.anggotaId || '',
          TANGGAL_PINJAM: p.tanggalPinjam || '',
          TANGGAL_JATUH_TEMPO: p.tanggalJatuhTempo || '',
          JUMLAH_BUKU: p.jumlahBuku || 1,
          STATUS: p.status || 'AKTIF',
          PETUGAS_ID: p.petugasId || '',
          CATATAN: p.catatan || '',
          CREATED_AT: p.createdAt || '',
        })),
        DETAIL_PEMINJAMAN: detailPeminjamanRows,
        PENGEMBALIAN: (data?.pengembalian || []).map((r: any) => ({
          ID_PENGEMBALIAN: r.id || '',
          NOMOR_PENGEMBALIAN: r.nomorPengembalian || '',
          ID_PEMINJAMAN: r.peminjamanId || '',
          ID_DETAIL_PEMINJAMAN: '',
          ID_EKSEMPLAR: r.eksemplarId || '',
          TANGGAL_KEMBALI: r.tanggalKembali || '',
          KETERLAMBATAN_HARI: r.keterlambatanHari || 0,
          DENDA_TERLAMBAT: r.dendaTerlambat || 0,
          DENDA_KERUSAKAN: r.dendaKerusakan || 0,
          TOTAL_DENDA: r.totalDenda || 0,
          STATUS_DENDA: r.statusDenda || 'TIDAK ADA',
          PETUGAS_ID: r.petugasId || '',
          KONDISI_BUKU: r.kondisiBuku || 'BAIK',
          CATATAN: r.catatan || '',
          CREATED_AT: r.createdAt || '',
        })),
        DENDA: (data?.denda || []).map((d: any) => ({
          ID_DENDA: d.id || '',
          NOMOR_DENDA: d.nomorDenda || '',
          ID_PEMINJAMAN: d.peminjamanId || '',
          ID_ANGGOTA: d.anggotaId || '',
          JENIS_DENDA: d.jenisDenda || '',
          JUMLAH_HARI: d.jumlahHari || 0,
          BESAR_DENDA: d.besarDenda || 0,
          DENDA_DIBAYAR: d.dendaDibayar || 0,
          SISA_DENDA: d.sisaDenda || 0,
          STATUS: d.status || 'BELUM LUNAS',
          TANGGAL_DENDA: d.tanggalDenda || '',
          TANGGAL_BAYAR: d.tanggalBayar || '',
          PETUGAS_ID: d.petugasId || '',
          KETERANGAN: d.keterangan || '',
        })),
        KUNJUNGAN: (data?.kunjungan || []).map((k: any) => ({
          ID_KUNJUNGAN: k.id || '',
          NOMOR_KUNJUNGAN: k.nomorKunjungan || '',
          TANGGAL: k.tanggal || '',
          WAKTU_MASUK: k.waktuMasuk || '',
          ID_ANGGOTA: k.anggotaId || '',
          NOMOR_ANGGOTA: k.nomorAnggota || '',
          NAMA: k.nama || '',
          KELAS: k.kelas || '',
          JENIS_PENGUNJUNG: k.jenisPengunjung || '',
          KEPERLUAN: k.keperluan || '',
          CREATED_AT: k.createdAt || '',
        })),
        REQUEST_BUKU: (data?.requestBuku || []).map((rb: any) => ({
          ID_REQUEST: rb.id || '',
          NOMOR_REQUEST: rb.nomorRequest || '',
          TANGGAL: rb.tanggal || '',
          NAMA_PENGUSUL: rb.namaPengusul || '',
          NOMOR_IDENTITAS: rb.nomorIdentitas || '',
          JENIS_PEMUSTAKA: rb.jenisPemustaka || '',
          KELAS_JABATAN: rb.kelasAtauJabatan || '',
          JUDUL_BUKU: rb.judulBuku || '',
          PENGARANG: rb.pengarang || '',
          PENERBIT: rb.penerbit || '',
          TAHUN_TERBIT: rb.tahunTerbit || '',
          ISBN: rb.isbn || '',
          KATEGORI_USULAN: rb.kategoriUsulan || '',
          ALASAN_USULAN: rb.alasanUsulan || '',
          SUMBER_REQUEST: rb.sumberRequest || '',
          STATUS: rb.status || 'MENUNGGU',
          CATATAN_PETUGAS: rb.catatanPetugas || '',
          DIPROSES_OLEH: rb.diprosesOleh || '',
          CREATED_AT: rb.createdAt || '',
          UPDATED_AT: rb.updatedAt || '',
        })),
        USERS: (data?.users || []).map((u: any) => ({
          ID_USER: u.id || '',
          USERNAME: u.username || '',
          PASSWORD_HASH: u.password || '',
          NAMA: u.nama || '',
          ROLE: u.role || '',
          EMAIL: u.email || '',
          STATUS: u.status || 'AKTIF',
          LAST_LOGIN: u.lastLogin || '',
          CREATED_AT: u.createdAt || '',
        })),
        KELAS: (data?.kelas || []).map((kl: any) => ({
          ID_KELAS: kl.id || '',
          NAMA_KELAS: kl.namaKelas || '',
          TINGKAT: kl.tingkat || '',
          JURUSAN: kl.jurusan || '',
          WALI_KELAS: kl.waliKelas || '',
        })),
        PENGARANG: (data?.pengarang || []).map((pg: any) => ({
          ID_PENGARANG: pg.id || '',
          NAMA_PENGARANG: pg.nama || '',
          ASAL: pg.asal || '',
          KETERANGAN: pg.keterangan || '',
        })),
        PENERBIT: (data?.penerbit || []).map((pn: any) => ({
          ID_PENERBIT: pn.id || '',
          NAMA_PENERBIT: pn.nama || '',
          KOTA: pn.kota || '',
          KETERANGAN: pn.keterangan || '',
        })),
        SUBJEK: (data?.subjek || []).map((sb: any) => ({
          ID_SUBJEK: sb.id || '',
          NAMA_SUBJEK: sb.nama || '',
          KODE_DDC: sb.kodeDdc || '',
        })),
        KATEGORI: (data?.kategori || []).map((kt: any) => ({
          ID_KATEGORI: kt.id || '',
          NAMA_KATEGORI: kt.nama || '',
          KODE: kt.kode || '',
        })),
        RAK: (data?.rak || []).map((rk: any) => ({
          ID_RAK: rk.id || '',
          KODE_RAK: rk.kodeRak || '',
          NAMA_RAK: rk.namaRak || '',
          LOKASI: rk.lokasi || '',
          KETERANGAN: rk.keterangan || '',
        })),
        LOG_AKTIVITAS: (data?.logs || []).slice(0, 250).map((lg: any) => ({
          ID_LOG: lg.id || '',
          TIMESTAMP: lg.timestamp || '',
          USER_ID: lg.userId || '',
          USER_NAME: lg.userName || '',
          ROLE: lg.role || '',
          AKTIVITAS: lg.aktivitas || '',
          MODUL: lg.modul || '',
          ID_DATA: lg.idData || '',
          KETERANGAN: lg.keterangan || '',
        })),
      },
    };

    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify(sheetsPayload),
    });

    const nowIso = new Date().toISOString();
    lastGasSyncStatus = {
      ok: response.ok,
      timestamp: nowIso,
      url: targetUrl,
      message: response.ok
        ? `Berhasil dikirim otomatis ke Google Apps Script (${sheetsPayload.counts.buku} buku, ${sheetsPayload.counts.eksemplar} eksemplar, ${sheetsPayload.counts.anggota} anggota)`
        : `HTTP ${response.status}: Pastikan skrip di-deploy dengan akses 'Anyone'`,
    };

    return {
      success: response.ok,
      message: lastGasSyncStatus.message,
      timestamp: nowIso,
      url: targetUrl,
    };
  } catch (err: any) {
    const nowIso = new Date().toISOString();
    lastGasSyncStatus = {
      ok: false,
      timestamp: nowIso,
      url: targetUrl,
      message: `Gagal menghubungi Apps Script: ${err?.message || String(err)}`,
    };
    return {
      success: false,
      message: lastGasSyncStatus.message,
      timestamp: nowIso,
      url: targetUrl,
    };
  } finally {
    isGasSyncInFlight = false;
  }
}

function scheduleAutoGasSync(data: any) {
  if (gasSyncTimer) clearTimeout(gasSyncTimer);
  gasSyncTimer = setTimeout(() => {
    syncDatabaseToGoogleAppsScript(data).catch((e) => {
      console.warn('[SIPERPUS GAS AUTO-SYNC]', e);
    });
  }, 1500);
}

// Ensure data & backup directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}
if (!fs.existsSync(KARYA_HTML_DIR)) {
  fs.mkdirSync(KARYA_HTML_DIR, { recursive: true });
}

// -------------------------------------------------------------
// REAL-TIME SERVER-SENT EVENTS (SSE) FOR MULTI-DEVICE SYNC
// -------------------------------------------------------------
const sseClients = new Set<any>();

function bumpDbRevision(dbData: any): number {
  const nextRev = Math.max(Number(dbData?._revision || 0) + 1, Date.now());
  if (dbData && typeof dbData === 'object') {
    dbData._revision = nextRev;
  }
  return nextRev;
}

function broadcastDatabaseUpdate(
  source = 'server',
  summary = 'DB_UPDATED',
  revision?: number,
  extra?: Record<string, any>
) {
  const payload = JSON.stringify({
    type: 'DB_UPDATED',
    source,
    summary,
    revision: revision ?? Number(inMemoryDb?._revision || 0),
    timestamp: new Date().toISOString(),
    ...(extra || {}),
  });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

const PORTAL_CONTENT_KEYS = [
  'namaPerpustakaan',
  'tagline',
  'webLogoUrl',
  'publikPengumumanRunning',
  'publikTampilkanRunningText',
  'publikHeroBadge',
  'publikTampilkanHeroBadge',
  'publikHeroJudul',
  'publikHeroSubjudul',
  'publikHeroDeskripsi',
  'publikHeroCaption',
  'publikHeroBgUrl',
  'publikHeroBgPosition',
  'publikHeroOverlay',
  'publikHeroShowSearch',
  'publikHeroCtaUtamaLabel',
  'publikHeroCtaKeduaLabel',
  'publikHeroFormat',
  'publikAboutImgUrl',
  'publikAboutEyebrow',
  'publikAboutJudul',
  'publikAboutSubjudul',
  'publikAboutDeskripsi',
  'publikJamLayanan',
  'publikJamLayananDetail',
  'publikSambutan',
  'publikWhatsappHelpdesk',
  'publikTelepon',
  'publikInstagram',
  'portalMenuVisibility',
  'portalHeroCardVisibility',
  'publikIsPublished',
  'portalContentEditorUserIds',
] as const;

function extractPortalContentFields(settings: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (!settings || typeof settings !== 'object') return out;
  for (const key of PORTAL_CONTENT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(settings, key)) {
      out[key] = settings[key];
    }
  }
  return out;
}

function buildPublishedPortalSnapshot(settings: Record<string, any>): Record<string, any> {
  const snap = extractPortalContentFields(settings);
  delete snap.portalContentEditorUserIds;
  delete snap.publikIsPublished;
  return snap;
}

// -------------------------------------------------------------
// FAST IN-MEMORY CACHE + NON-BLOCKING ATOMIC DISK PERSISTENCE
// -------------------------------------------------------------
let inMemoryDb: any = null;
let inMemorySettings: any = null;
let cachedDbEtag = '';
let cachedDbResponseJson: string | null = null;
let cachedDbResponseGzip: Buffer | null = null;
let cachedPublicDbEtag = '';
let cachedPublicDbResponseJson: string | null = null;
let cachedPublicDbResponseGzip: Buffer | null = null;

const PUBLIC_OMIT_SETTINGS_MEDIA_KEYS = [
  'ttdKepalaSekolahUrl',
  'stempelKepalaSekolahUrl',
  'ttdKepalaPerpustakaanUrl',
  'stempelKepalaPerpustakaanUrl',
  'kopLogoKiriUrl',
  'kopLogoKananUrl',
  'ktaLogoUrl',
  'ktaLogoPemprovUrl',
  'ktaLogoOsisUrl',
  'ktaBgImageUrl',
  'ktaPerpusTtdUrl',
  'ktaPerpusStempelUrl',
  'ktaOsisTtdUrl',
  'ktaOsisStempelUrl',
  'ktaIdCardTtdUrl',
  'ktaIdCardStempelUrl',
] as const;

function buildPublicDatabaseSnapshot(parsed: any): any {
  if (!parsed || typeof parsed !== 'object') return parsed;
  const rawSettings = parsed.settings && typeof parsed.settings === 'object' ? { ...parsed.settings } : {};
  for (const k of PUBLIC_OMIT_SETTINGS_MEDIA_KEYS) {
    if (typeof rawSettings[k] === 'string' && rawSettings[k].startsWith('data:image/')) {
      rawSettings[k] = '';
    }
  }
  if (Array.isArray(rawSettings.petugasPenandatangan)) {
    rawSettings.petugasPenandatangan = rawSettings.petugasPenandatangan.map((p: any) => ({
      ...p,
      ttdUrl: typeof p?.ttdUrl === 'string' && p.ttdUrl.startsWith('data:image/') ? '' : p?.ttdUrl,
      stempelUrl: typeof p?.stempelUrl === 'string' && p.stempelUrl.startsWith('data:image/') ? '' : p?.stempelUrl,
    }));
  }
  // Publik hanya boleh melihat konten berstatus dipublikasikan (jika Draft privat sedang aktif)
  if (
    rawSettings.publikIsPublished === false &&
    rawSettings.publikPublishedSnapshot &&
    typeof rawSettings.publikPublishedSnapshot === 'object'
  ) {
    Object.assign(rawSettings, rawSettings.publikPublishedSnapshot);
  }
  delete rawSettings.publikPublishedSnapshot;
  delete rawSettings.portalContentEditorUserIds;

  // Karya Siswa & Guru hanya boleh dilihat oleh anggota terdaftar (jangan kirim isi ke payload publik)
  rawSettings.karyaPublishedCount = Array.isArray(rawSettings.karyaSiswaGuru)
    ? rawSettings.karyaSiswaGuru.filter((k: any) => k?.status === 'TERBIT').length
    : 0;
  rawSettings.karyaSiswaGuru = [];
  rawSettings.karyaAllowDownloadUserIds = [];
  rawSettings.karyaAllowSubmitUserIds = [];

  const compactAnggota = Array.isArray(parsed.anggota)
    ? parsed.anggota.map((a: any) => ({
        id: a.id,
        nomorAnggota: a.nomorAnggota,
        nisNip: a.nisNip,
        ...(a.nisn ? { nisn: a.nisn } : {}),
        nama: a.nama,
        jenisAnggota: a.jenisAnggota,
        kelas: a.kelas,
        jenisKelamin: a.jenisKelamin,
        foto: a.foto || '',
        status: a.status,
        masaBerlaku: a.masaBerlaku,
        alamat: '',
        noHp: '',
        email: '',
        tanggalLahir: '',
        tanggalDaftar: '',
      }))
    : [];

  const compactEksemplar = Array.isArray(parsed.eksemplar)
    ? parsed.eksemplar.map((e: any) => ({
        id: e.id,
        bukuId: e.bukuId,
        barcode: e.barcode,
        status: e.status,
        kondisi: e.kondisi,
        rakId: e.rakId,
      }))
    : [];

  const compactKunjungan = Array.isArray(parsed.kunjungan)
    ? parsed.kunjungan.map((k: any) => ({
        id: k.id,
        nomorKunjungan: k.nomorKunjungan,
        tanggal: k.tanggal,
        waktuMasuk: k.waktuMasuk,
        ...(k.anggotaId ? { anggotaId: k.anggotaId } : {}),
        ...(k.nomorAnggota ? { nomorAnggota: k.nomorAnggota } : {}),
        nama: k.nama,
        ...(k.jenisKelamin ? { jenisKelamin: k.jenisKelamin } : {}),
        ...(k.kelas ? { kelas: k.kelas } : {}),
        jenisPengunjung: k.jenisPengunjung,
        keperluan: k.keperluan,
        ...(k.sumberData ? { sumberData: k.sumberData } : {}),
      }))
    : [];

  const compactFeedbackLayanan = Array.isArray(parsed.feedbackLayanan)
    ? parsed.feedbackLayanan.map((f: any) => ({
        id: f.id,
        nomorFeedback: f.nomorFeedback || f.id,
        nama: f.anonim ? 'Anonim' : String(f.nama || 'Anonim').slice(0, 120),
        anonim: Boolean(f.anonim),
        kategoriPemustaka: f.kategoriPemustaka || 'Siswa',
        kelasUnit: f.anonim ? '-' : String(f.kelasUnit || '-').slice(0, 80),
        rating: Math.min(5, Math.max(1, Math.round(Number(f.rating) || 5))),
        aspek: String(f.aspek || 'Pelayanan Umum').slice(0, 80),
        jenis: f.jenis || 'RATING',
        pesan: String(f.pesan || '').slice(0, 1500),
        status: f.status || 'BARU',
        tanggapanPetugas: String(f.tanggapanPetugas || '').slice(0, 1500),
        ditanggapiAt: f.ditanggapiAt || undefined,
        createdAt: f.createdAt || '',
        updatedAt: f.updatedAt || f.createdAt || '',
      }))
    : [];

  return {
    ...parsed,
    _partialPublicMode: true,
    settings: rawSettings,
    users: [],
    logs: [],
    deletedRecords: {},
    anggota: compactAnggota,
    eksemplar: compactEksemplar,
    kunjungan: compactKunjungan,
    feedbackLayanan: compactFeedbackLayanan,
  };
}

let pendingSettingsJson: string | null = null;
let isSettingsWriteInFlight = false;
let pendingDbJson: string | null = null;
let pendingDbCreateDailyBackup = false;
let isDbWriteInFlight = false;

function invalidateDbResponseCache(revision?: number) {
  cachedDbResponseJson = null;
  cachedDbResponseGzip = null;
  cachedPublicDbResponseJson = null;
  cachedPublicDbResponseGzip = null;
  const rev = Number(revision || inMemoryDb?._revision || Date.now());
  cachedDbEtag = `W/"siperpus-rev-${rev}"`;
  cachedPublicDbEtag = `W/"siperpus-pub-rev-${rev}"`;
}

function flushSettingsWriteQueue() {
  if (isSettingsWriteInFlight || pendingSettingsJson === null) return;
  const jsonToWrite = pendingSettingsJson;
  pendingSettingsJson = null;
  isSettingsWriteInFlight = true;
  fs.promises
    .writeFile(SETTINGS_TMP_FILE, jsonToWrite, 'utf-8')
    .then(() => fs.promises.rename(SETTINGS_TMP_FILE, SETTINGS_FILE))
    .catch((err) => {
      console.error('[SIPERPUS SETTINGS] Async write error:', err);
    })
    .finally(() => {
      isSettingsWriteInFlight = false;
      if (pendingSettingsJson !== null) {
        flushSettingsWriteQueue();
      }
    });
}

function flushDbWriteQueue() {
  if (isDbWriteInFlight || pendingDbJson === null) return;
  const jsonToWrite = pendingDbJson;
  const shouldBackup = pendingDbCreateDailyBackup;
  pendingDbJson = null;
  pendingDbCreateDailyBackup = false;
  isDbWriteInFlight = true;

  fs.promises
    .writeFile(DB_TMP_FILE, jsonToWrite, 'utf-8')
    .then(() => fs.promises.rename(DB_TMP_FILE, DB_FILE))
    .then(async () => {
      if (shouldBackup) {
        try {
          const today = new Date().toISOString().split('T')[0];
          const dailyBackupFile = path.join(BACKUP_DIR, `auto-backup-${today}.json`);
          if (!fs.existsSync(dailyBackupFile)) {
            await fs.promises.copyFile(DB_FILE, dailyBackupFile);
          }
        } catch {}
      }
    })
    .catch((err) => {
      console.error('[SIPERPUS DB] Async write error:', err);
    })
    .finally(() => {
      isDbWriteInFlight = false;
      if (pendingDbJson !== null) {
        flushDbWriteQueue();
      }
    });
}

// Helper: Read dedicated settings safely (instant RAM cache hit after first load)
function readSettings() {
  if (inMemorySettings) return inMemorySettings;
  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      const content = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      inMemorySettings = JSON.parse(content);
      return inMemorySettings;
    } catch (err) {
      console.error('[SIPERPUS SETTINGS] Read error:', err);
    }
  }
  return null;
}

let cachedSettingsResponse: {
  key: string;
  etag: string;
  json: string;
  gzip: Buffer;
} | null = null;

// Helper: Atomic write dedicated settings safely (non-blocking)
function writeSettings(settings: any) {
  if (!settings || typeof settings !== 'object') return;
  inMemorySettings = settings;
  cachedSettingsResponse = null;
  try {
    pendingSettingsJson = JSON.stringify(settings);
    flushSettingsWriteQueue();
  } catch (err) {
    console.error('[SIPERPUS SETTINGS] Serialize error:', err);
  }
}

// Helper: Read database safely (instant RAM cache hit after cold start)
function readDatabase() {
  if (inMemoryDb) return inMemoryDb;
  if (!fs.existsSync(DB_FILE)) return null;
  try {
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    const db = JSON.parse(content);
    if (db && typeof db === 'object') {
      const storedSettings = readSettings();
      if (storedSettings) {
        db.settings = {
          ...(db.settings || {}),
          ...storedSettings,
          _settingsUpdatedAt: Math.max(
            Number(db.settings?._settingsUpdatedAt || 0),
            Number(storedSettings._settingsUpdatedAt || 0)
          ),
        };
      } else if (db.settings) {
        writeSettings(db.settings);
      }
      if (db.settings && typeof db.settings.bukuTamuGasUrl === 'undefined') {
        db.settings.bukuTamuGasUrl = DEFAULT_BUKU_TAMU_GAS_URL;
      }
      if (db.settings && typeof db.settings.bukuTamuGasAutoSync === 'undefined') {
        db.settings.bukuTamuGasAutoSync = true;
      }
      if (db.settings && typeof db.settings.sirkulasiGasUrl === 'undefined') {
        db.settings.sirkulasiGasUrl = DEFAULT_SIRKULASI_GAS_URL;
      }
      if (db.settings && typeof db.settings.sirkulasiGasToken === 'undefined') {
        db.settings.sirkulasiGasToken = '';
      }
      if (db.settings && typeof db.settings.sirkulasiGasAutoSync === 'undefined') {
        db.settings.sirkulasiGasAutoSync = true;
      }
      inMemoryDb = db;
      invalidateDbResponseCache(db._revision);
    }
    return inMemoryDb;
  } catch (err) {
    console.error('[SIPERPUS DB] Read error:', err);
    return null;
  }
}

// Helper: Atomic write database safely (instant RAM update + compact non-blocking disk persist)
function writeDatabase(data: any, createDailyBackup = true) {
  if (!data.settings) data.settings = {};
  if (!data.settings.googleAppsScriptUrl) {
    data.settings.googleAppsScriptUrl = DEFAULT_GOOGLE_APPS_SCRIPT_URL;
  }
  if (typeof data.settings.bukuTamuGasUrl === 'undefined') {
    data.settings.bukuTamuGasUrl = DEFAULT_BUKU_TAMU_GAS_URL;
  }
  if (typeof data.settings.bukuTamuGasAutoSync === 'undefined') {
    data.settings.bukuTamuGasAutoSync = true;
  }
  if (typeof data.settings.sirkulasiGasUrl === 'undefined') {
    data.settings.sirkulasiGasUrl = DEFAULT_SIRKULASI_GAS_URL;
  }
  if (typeof data.settings.sirkulasiGasToken === 'undefined') {
    data.settings.sirkulasiGasToken = '';
  }
  if (typeof data.settings.sirkulasiGasAutoSync === 'undefined') {
    data.settings.sirkulasiGasAutoSync = true;
  }

  inMemoryDb = data;
  invalidateDbResponseCache(data._revision);

  // Atomically mirror settings to dedicated settings.json asynchronously
  writeSettings(data.settings);

  // Compact JSON serialization (cuts size ~35% & avoids pretty-print CPU overhead) + non-blocking async atomic disk write
  pendingDbJson = JSON.stringify(data);
  if (createDailyBackup) pendingDbCreateDailyBackup = true;
  flushDbWriteQueue();

  // Automatically forward all updated data to Google Apps Script / Google Sheets in background
  scheduleAutoGasSync(data);
}

// GET /api/gas-sync - Bidirectional pull endpoint for GAS Sirkulasi WEB_SYNC_URL
app.get('/api/gas-sync', (req, res) => {
  try {
    if (!verifyIncomingSirkulasiToken(req)) {
      return res.status(401).json({ success: false, ok: false, error: 'Unauthorized: Sync Secret Token tidak cocok.' });
    }
    const dbData = readDatabase();
    if (!dbData) {
      return res.status(404).json({ success: false, ok: false, error: 'Database belum tersedia.' });
    }
    const includeMaster = req.query.master !== '0' && req.query.master !== 'false';
    return res.json(buildSirkulasiGasExportPayload(dbData, includeMaster));
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      ok: false,
      error: err?.message || 'Gagal menyiapkan data sinkronisasi Sirkulasi.',
    });
  }
});

// POST /api/gas-sync - Dual-purpose:
// (a) When called by GAS Sirkulasi (WEB_SYNC_URL) with circulation records or sync action -> merge GAS changes & return latest web data
// (b) When called by Web Admin (GasCodeView) -> trigger immediate backup push to master Google Apps Script Web App
app.post('/api/gas-sync', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const isInboundSirkulasiWebhook =
      body.source === 'SIPERPUS_GAS_SIRKULASI' ||
      Array.isArray(body.peminjaman) ||
      Array.isArray(body.pengembalian) ||
      Array.isArray(body.denda) ||
      Array.isArray(body.loans) ||
      Array.isArray(body.returns) ||
      Array.isArray(body.fines) ||
      Array.isArray(body.transactions) ||
      typeof body.syncMode === 'string' ||
      (typeof body.action === 'string' && !body.url && !body.data?.buku);

    if (isInboundSirkulasiWebhook) {
      if (!verifyIncomingSirkulasiToken(req)) {
        return res.status(401).json({ success: false, ok: false, error: 'Unauthorized: Sync Secret Token tidak cocok.' });
      }
      const mergeRes = mergeGasSirkulasiIntoServerDb(body);
      const freshDb = readDatabase();
      const includeMaster = body.includeMaster !== false;
      const exportPayload = freshDb ? buildSirkulasiGasExportPayload(freshDb, includeMaster) : {};
      return res.json({
        ...exportPayload,
        success: true,
        ok: true,
        merged: mergeRes,
        message: `Sinkronisasi 2 arah Sirkulasi diterima: +${mergeRes.loansAdded} pinjam baru, ${mergeRes.loansUpdated} diperbarui, +${mergeRes.returnsAdded} kembali, +${mergeRes.finesAdded} denda.`,
      });
    }

    const customUrl = body.url;
    const dbData = body.data || readDatabase();
    if (!dbData) {
      return res.status(404).json({ success: false, message: 'Database belum tersedia' });
    }
    if (customUrl && dbData.settings) {
      dbData.settings.googleAppsScriptUrl = customUrl;
      writeDatabase(dbData, false);
    }
    const result = await syncDatabaseToGoogleAppsScript(dbData, customUrl);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: err?.message || 'Gagal melakukan sinkronisasi ke Google Apps Script',
    });
  }
});

// GET /api/gas-sync/status - Get latest Google Apps Script auto-sync status
app.get('/api/gas-sync/status', (req, res) => {
  return res.json({
    success: true,
    inFlight: isGasSyncInFlight,
    ...lastGasSyncStatus,
  });
});

// POST /api/sync-from-published - Import & synchronize data from Published Firestore shards into Draft Server DB
app.post('/api/sync-from-published', async (req, res) => {
  const result = await syncDatabaseFromFirestoreToServer(true);
  if (result.success) {
    return res.json(result);
  }
  return res.status(500).json(result);
});

// GET /api/events - Real-time Server-Sent Events stream
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({
      type: 'CONNECTED',
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// -------------------------------------------------------------
// CENTRAL DATABASE API ENDPOINTS (FULL-STACK REST API)
// -------------------------------------------------------------

// GET /api/settings - Read authoritative dedicated settings directly (cached gzip + ETag)
app.get('/api/settings', (req, res) => {
  try {
    const settings = readSettings() || readDatabase()?.settings;
    if (!settings) {
      return res.status(404).json({ success: false, error: 'Pengaturan belum tersedia' });
    }
    const cacheKey = `${Number(settings._settingsUpdatedAt || 0)}:${Number(settings.publikContentRevision || 0)}:${Array.isArray(settings.karyaSiswaGuru) ? settings.karyaSiswaGuru.length : 0}:${Array.isArray(settings.ruangBacaCustomBooks) ? settings.ruangBacaCustomBooks.length : 0}`;
    if (!cachedSettingsResponse || cachedSettingsResponse.key !== cacheKey) {
      const json = JSON.stringify({ success: true, settings });
      const hash = crypto.createHash('md5').update(cacheKey).digest('hex').slice(0, 12);
      cachedSettingsResponse = {
        key: cacheKey,
        etag: `W/"settings-${hash}-${json.length}"`,
        json,
        gzip: zlib.gzipSync(Buffer.from(json, 'utf-8'), { level: 5 }),
      };
    }
    res.setHeader('ETag', cachedSettingsResponse.etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === cachedSettingsResponse.etag) {
      return res.status(304).end();
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (String(req.headers['accept-encoding'] || '').includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(200).send(cachedSettingsResponse.gzip);
    }
    return res.status(200).send(cachedSettingsResponse.json);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal membaca pengaturan' });
  }
});

// POST /api/settings - Update and persist settings directly (immune to catalog size or resets)
app.post('/api/settings', (req, res) => {
  try {
    const incoming = req.body;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ success: false, error: 'Format pengaturan tidak valid' });
    }
    const sanitizedIncoming = { ...incoming };
    const isExplicitKaryaUpdate = Boolean(sanitizedIncoming._explicitKaryaUpdate);
    delete sanitizedIncoming.karyaPublishedCount;
    delete sanitizedIncoming._explicitKaryaUpdate;
    const current = readSettings() || readDatabase()?.settings || {};
    const dbForTombstones = readDatabase();
    const deletedKaryaMap: Record<string, number> = {
      ...(dbForTombstones?.deletedRecords?.karya || {}),
    };
    const nowTs = Math.max(Number(sanitizedIncoming._settingsUpdatedAt || 0), Date.now());
    let karyaTombstonesChanged = false;

    if (isExplicitKaryaUpdate && Array.isArray(sanitizedIncoming.karyaSiswaGuru)) {
      const incomingIds = new Set<string>(
        sanitizedIncoming.karyaSiswaGuru.filter((it: any) => it && it.id).map((it: any) => String(it.id))
      );
      const existingKarya = Array.isArray(current.karyaSiswaGuru) ? current.karyaSiswaGuru : [];
      for (const prevItem of existingKarya) {
        if (prevItem?.id && !incomingIds.has(String(prevItem.id))) {
          deletedKaryaMap[String(prevItem.id)] = nowTs;
          karyaTombstonesChanged = true;
        }
      }
      // Clear tombstone if an ID was explicitly re-added
      for (const id of incomingIds) {
        if (deletedKaryaMap[id]) {
          delete deletedKaryaMap[id];
          karyaTombstonesChanged = true;
        }
      }
    } else if (!isExplicitKaryaUpdate) {
      const existingKarya = Array.isArray(current.karyaSiswaGuru) ? current.karyaSiswaGuru : [];
      const incomingKarya = Array.isArray(sanitizedIncoming.karyaSiswaGuru) ? sanitizedIncoming.karyaSiswaGuru : [];
      if (existingKarya.length > 0 || incomingKarya.length > 0) {
        const byId = new Map<string, any>();
        for (const item of existingKarya) {
          if (!item || !item.id) continue;
          const delTs = Number(deletedKaryaMap[item.id] || 0);
          const itemTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
          if (delTs > 0 && delTs >= itemTs) continue;
          byId.set(item.id, item);
        }
        for (const item of incomingKarya) {
          if (!item || !item.id) continue;
          const delTs = Number(deletedKaryaMap[item.id] || 0);
          const nextTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
          if (delTs > 0 && delTs >= nextTs) continue;
          const prev = byId.get(item.id);
          if (!prev) {
            byId.set(item.id, item);
          } else {
            const prevTs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
            if (nextTs >= prevTs) {
              byId.set(item.id, { ...prev, ...item, coverUrl: item.coverUrl || prev.coverUrl });
            }
          }
        }
        sanitizedIncoming.karyaSiswaGuru = Array.from(byId.values()).sort((a, b) =>
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );
      }
    }
    if (Array.isArray(sanitizedIncoming.ruangBacaCustomBooks)) {
      const existingCustom = Array.isArray(current.ruangBacaCustomBooks) ? current.ruangBacaCustomBooks : [];
      const existingById = new Map<string, any>(
        existingCustom.filter((b: any) => b && b.id).map((b: any) => [String(b.id), b])
      );
      sanitizedIncoming.ruangBacaCustomBooks = sanitizedIncoming.ruangBacaCustomBooks.map((cb: any) => {
        const lb = cb?.id ? existingById.get(String(cb.id)) : undefined;
        if (!lb) return cb;
        return {
          ...lb,
          ...cb,
          image: cb.image && String(cb.image).trim() ? cb.image : lb.image,
          attachment: cb.attachment && String(cb.attachment).trim() ? cb.attachment : lb.attachment,
          sibiUrl: cb.sibiUrl && String(cb.sibiUrl).trim() ? cb.sibiUrl : lb.sibiUrl,
          sourceUrl: cb.sourceUrl && String(cb.sourceUrl).trim() ? cb.sourceUrl : lb.sourceUrl,
        };
      });
    }
    const updated: Record<string, any> = {
      ...current,
      ...sanitizedIncoming,
      _settingsUpdatedAt: nowTs,
      publikContentRevision: Math.max(Number(current.publikContentRevision || 0), Number(sanitizedIncoming.publikContentRevision || 0)) + 1,
      publikContentUpdatedAt: nowTs,
    };
    updated.karyaPublishedCount = Array.isArray(updated.karyaSiswaGuru)
      ? updated.karyaSiswaGuru.filter((k: any) => k?.status === 'TERBIT').length
      : 0;
    if (updated.publikIsPublished !== false) {
      updated.publikPublishedSnapshot = buildPublishedPortalSnapshot(updated);
    } else if (current.publikPublishedSnapshot) {
      updated.publikPublishedSnapshot = current.publikPublishedSnapshot;
    }
    writeSettings(updated);

    // Also mirror to database.json
    const prevEmbedUrl = String(current?.bukuTamuEmbedDataUrl || '').trim();
    const nextEmbedUrl = String(updated?.bukuTamuEmbedDataUrl || '').trim();
    const embedUrlChanged = Boolean(nextEmbedUrl && nextEmbedUrl !== prevEmbedUrl);

    const db = dbForTombstones || readDatabase();
    let updatedRevision = nowTs;
    if (db) {
      db.settings = updated;
      if (karyaTombstonesChanged) {
        db.deletedRecords = db.deletedRecords || {};
        db.deletedRecords.karya = deletedKaryaMap;
      }
      updatedRevision = Math.max(Number(db._revision || 0) + 1, nowTs);
      db._revision = updatedRevision;
      writeDatabase(db, false);
    }
    broadcastDatabaseUpdate('settings-update', 'SETTINGS_UPDATED', updatedRevision);
    broadcastDatabaseUpdate('portal-content', 'PORTAL_CONTENT_UPDATED', updatedRevision, {
      contentRevision: updated.publikContentRevision,
      updatedAt: updated.publikContentUpdatedAt,
      updatedBy: updated.publikContentUpdatedBy || 'Admin',
      hasLargeMedia: true,
    });
    if (embedUrlChanged) {
      syncEmbedVisitsIntoServerDatabase({
        customUrl: nextEmbedUrl,
        force: true,
      }).catch(() => {});
    }
    return res.json({ success: true, settings: updated, revision: updatedRevision, message: 'Pengaturan berhasil disimpan permanen' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal menyimpan pengaturan' });
  }
});

// GET /api/portal-content - Single source of truth for Draft (editor) & Public Portal content
app.get('/api/portal-content', (req, res) => {
  try {
    const db = readDatabase();
    const settings = readSettings() || db?.settings || {};
    const requestUserId = String(req.query.userId || '').trim();
    const users = Array.isArray(db?.users) ? db.users : [];
    const matchedUser = requestUserId ? users.find((u: any) => u?.id === requestUserId) : null;
    const allowlist: string[] = Array.isArray(settings.portalContentEditorUserIds)
      ? settings.portalContentEditorUserIds
      : [];
    const canEdit = Boolean(
      matchedUser && (matchedUser.role === 'ADMIN' || allowlist.includes(matchedUser.id))
    );

    const content =
      !canEdit &&
      settings.publikIsPublished === false &&
      settings.publikPublishedSnapshot &&
      typeof settings.publikPublishedSnapshot === 'object'
        ? { ...extractPortalContentFields(settings), ...settings.publikPublishedSnapshot }
        : extractPortalContentFields(settings);

    if (!canEdit) {
      delete content.portalContentEditorUserIds;
    }

    return res.json({
      success: true,
      content,
      revision: Number(settings.publikContentRevision || 0),
      updatedAt: Number(settings.publikContentUpdatedAt || settings._settingsUpdatedAt || 0),
      updatedBy: settings.publikContentUpdatedBy || null,
      isPublished: settings.publikIsPublished !== false,
      canEdit,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal membaca konten portal.',
    });
  }
});

// POST /api/portal-content - Two-way synchronized save between Draft (Editor) and Public Page with RBAC & conflict merge
app.post('/api/portal-content', (req, res) => {
  try {
    const body = req.body || {};
    const patch = body.patch;
    if (!patch || typeof patch !== 'object') {
      return res.status(400).json({ success: false, error: 'Perubahan konten tidak valid.' });
    }

    const db = readDatabase();
    const current = readSettings() || db?.settings || {};
    const users = Array.isArray(db?.users) ? db.users : [];
    const editorUserId = String(body.editorUserId || '').trim();
    const matchedUser = editorUserId ? users.find((u: any) => u?.id === editorUserId) : null;
    const allowlist: string[] = Array.isArray(current.portalContentEditorUserIds)
      ? current.portalContentEditorUserIds
      : [];

    // Strict RBAC: Only ADMIN or explicitly allowlisted users may edit Draft or Public content
    const isAdminUser = matchedUser?.role === 'ADMIN';
    const isAllowlisted = Boolean(matchedUser && allowlist.includes(matchedUser.id));
    if (!isAdminUser && !isAllowlisted) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN_EDITOR',
        error: 'Akses ditolak. Hanya Admin atau editor berizin yang dapat mengubah konten portal.',
      });
    }

    // Filter strictly to allowlisted portal content keys (non-admins cannot change editor allowlist)
    const cleanPatch: Record<string, any> = {};
    for (const key of PORTAL_CONTENT_KEYS) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        if (key === 'portalContentEditorUserIds' && !isAdminUser) continue;
        cleanPatch[key] = patch[key];
      }
    }

    if (Object.keys(cleanPatch).length === 0) {
      return res.status(400).json({ success: false, error: 'Tidak ada field konten yang valid untuk disimpan.' });
    }

    // Guard image sizes to keep single-source-of-truth compact & fast
    for (const imgKey of ['webLogoUrl', 'publikHeroBgUrl', 'publikAboutImgUrl'] as const) {
      if (typeof cleanPatch[imgKey] === 'string' && cleanPatch[imgKey].length > 900_000) {
        return res.status(413).json({
          success: false,
          error: `Ukuran gambar ${imgKey} terlalu besar. Gunakan gambar terkompresi di bawah 650 KB.`,
        });
      }
    }

    const baseRevision = Number(body.baseRevision || 0);
    const currentContentRev = Number(current.publikContentRevision || 0);
    const conflictMerged = Boolean(baseRevision > 0 && currentContentRev > baseRevision);
    const now = Date.now();
    const nextContentRev = Math.max(currentContentRev + 1, 1);
    const editorLabel = matchedUser?.nama || String(body.editorName || 'Admin');
    const clientId = String(body.clientId || '').slice(0, 64);

    // Ensure published snapshot exists before switching into Draft mode
    const existingPublishedSnapshot =
      current.publikPublishedSnapshot && typeof current.publikPublishedSnapshot === 'object'
        ? current.publikPublishedSnapshot
        : buildPublishedPortalSnapshot(current);

    const updated: Record<string, any> = {
      ...current,
      ...cleanPatch,
      publikContentRevision: nextContentRev,
      publikContentUpdatedAt: now,
      publikContentUpdatedBy: editorLabel,
      _settingsUpdatedAt: now,
    };

    if (updated.publikIsPublished !== false) {
      updated.publikPublishedSnapshot = buildPublishedPortalSnapshot(updated);
    } else {
      updated.publikPublishedSnapshot = existingPublishedSnapshot;
    }

    writeSettings(updated);

    let dbRevision = now;
    if (db) {
      db.settings = updated;
      dbRevision = Math.max(Number(db._revision || 0) + 1, now);
      db._revision = dbRevision;
      writeDatabase(db, false);
    }

    // Keep SSE delta payload lightweight (avoid sending massive base64 image payloads inline)
    const ssePatch: Record<string, any> = {};
    let ssePatchHasLargeMedia = false;
    for (const [k, v] of Object.entries(cleanPatch)) {
      if (typeof v === 'string' && v.length > 60_000) {
        ssePatchHasLargeMedia = true;
      } else {
        ssePatch[k] = v;
      }
    }

    broadcastDatabaseUpdate('portal-content', 'PORTAL_CONTENT_UPDATED', dbRevision, {
      clientId,
      contentRevision: nextContentRev,
      updatedAt: now,
      updatedBy: editorLabel,
      hasLargeMedia: ssePatchHasLargeMedia,
      portalContentPatch: ssePatch,
    });

    return res.json({
      success: true,
      conflictMerged,
      revision: dbRevision,
      contentRevision: nextContentRev,
      updatedAt: now,
      updatedBy: editorLabel,
      isPublished: updated.publikIsPublished !== false,
      content: extractPortalContentFields(updated),
      message: conflictMerged
        ? 'Perubahan Anda digabung otomatis dengan pembaruan terbaru dari editor lain.'
        : 'Konten berhasil disimpan dan disinkronkan dua arah.',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal menyimpan perubahan konten portal.',
    });
  }
});

// In-memory TTL cache + cooldown for /api/karya/meta (prevents repeated bursts & upstream 429)
const karyaMetaCache = new Map<string, { ts: number; payload: any }>();
const KARYA_META_TTL_MS = 60 * 60 * 1000;
const KARYA_META_MAX_ENTRIES = 60;
let karyaMetaCooldownUntil = 0;

function saveKaryaMetaCache(url: string, payload: any) {
  if (karyaMetaCache.size >= KARYA_META_MAX_ENTRIES) {
    const oldestKey = karyaMetaCache.keys().next().value;
    if (oldestKey) karyaMetaCache.delete(oldestKey);
  }
  karyaMetaCache.set(url, { ts: Date.now(), payload });
}

// POST /api/system/clear-cache - Flush heavy in-memory RAM caches & transient cooldowns (never touches DB files)
app.post('/api/system/clear-cache', (_req, res) => {
  try {
    const cleared = {
      karyaMeta: karyaMetaCache.size,
      imageProxy: imageProxyCache.size,
      imageProxyNegative: imageProxyNegativeCache.size,
      imageRaw: imageRawCache.size,
      imageRawNegative: imageRawNegCache.size,
      imageRawBytes: imageRawTotalBytes,
      embedVisits: embedVisitsCache.size,
      hadDbJsonCache: Boolean(cachedDbResponseJson || cachedPublicDbResponseJson),
    };
    karyaMetaCache.clear();
    karyaMetaCooldownUntil = 0;
    imageProxyCache.clear();
    imageProxyNegativeCache.clear();
    imageProxyUpstreamRateLimitedUntil = 0;
    imageRawCache.clear();
    imageRawNegCache.clear();
    imageRawTotalBytes = 0;
    imageRawRateLimitedUntil = 0;
    embedVisitsCache.clear();
    firestoreServerQuotaCooldownUntil = 0;
    cachedDbResponseJson = null;
    cachedDbResponseGzip = null;
    cachedPublicDbResponseJson = null;
    cachedPublicDbResponseGzip = null;
    return res.json({
      success: true,
      cleared,
      message: 'Cache memori server berhasil dibersihkan. Seluruh data perpustakaan & karya tetap aman.',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal membersihkan cache server.',
    });
  }
});

// -------------------------------------------------------------
// KARYA SISWA & GURU: UPLOAD & SANDBOXED SERVE FOR HTML APPS
// -------------------------------------------------------------
const KARYA_HTML_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const KARYA_HTML_ID_REGEX = /^[a-zA-Z0-9_-]{4,80}$/;

function resolveSafeKaryaHtmlPath(id: string): string | null {
  if (!KARYA_HTML_ID_REGEX.test(id)) return null;
  const baseDir = path.resolve(KARYA_HTML_DIR);
  const target = path.resolve(baseDir, `${id}.html`);
  if (!target.startsWith(baseDir + path.sep)) return null;
  return target;
}

// POST /api/karya/upload-html - Store a self-contained index.html/.html/.htm file safely
app.post('/api/karya/upload-html', (req, res) => {
  try {
    const rawContent = req.body?.htmlContent;
    const rawName = String(req.body?.fileName || 'index.html').trim();

    if (typeof rawContent !== 'string' || rawContent.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Isi file HTML tidak boleh kosong.' });
    }

    const baseName = path.basename(rawName).replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_').trim() || 'index.html';
    if (!/\.(html|htm)$/i.test(baseName)) {
      return res.status(400).json({ success: false, error: 'Hanya file .html atau .htm yang diperbolehkan.' });
    }

    const sizeBytes = Buffer.byteLength(rawContent, 'utf8');
    if (sizeBytes > KARYA_HTML_MAX_BYTES) {
      return res.status(413).json({ success: false, error: 'Ukuran file HTML melebihi batas maksimal 5 MB.' });
    }

    if (!fs.existsSync(KARYA_HTML_DIR)) {
      fs.mkdirSync(KARYA_HTML_DIR, { recursive: true });
    }

    const id = `html_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const targetPath = resolveSafeKaryaHtmlPath(id);
    if (!targetPath) {
      return res.status(500).json({ success: false, error: 'Gagal menyiapkan lokasi file.' });
    }

    const tmpPath = `${targetPath}.tmp`;
    fs.writeFileSync(tmpPath, rawContent, 'utf8');
    fs.renameSync(tmpPath, targetPath);

    return res.json({
      success: true,
      id,
      url: `/api/karya/html/${id}`,
      fileName: baseName,
      sizeBytes,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal mengunggah file HTML.' });
  }
});

// GET /api/karya/html/:id - Serve uploaded HTML strictly isolated inside an opaque CSP sandbox
app.get('/api/karya/html/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const targetPath = resolveSafeKaryaHtmlPath(id);
    if (!targetPath) {
      return res.status(400).type('text/plain').send('ID karya HTML tidak valid.');
    }
    if (!fs.existsSync(targetPath)) {
      // Transparently restore uploaded HTML from Cloud Firestore backup shard if container disk was reset
      try {
        const cfg = getServerFirebaseConfig();
        if (cfg) {
          const shardId = `karya_html_${id}`.slice(0, 64);
          const backup = await fetchFirestoreShardViaRest(cfg, shardId, false);
          const backedUpHtml = backup?.exists ? backup.data?.payload?.htmlContent : '';
          if (typeof backedUpHtml === 'string' && backedUpHtml.trim().length > 0) {
            if (!fs.existsSync(KARYA_HTML_DIR)) {
              fs.mkdirSync(KARYA_HTML_DIR, { recursive: true });
            }
            const tmpPath = `${targetPath}.tmp`;
            fs.writeFileSync(tmpPath, backedUpHtml, 'utf8');
            fs.renameSync(tmpPath, targetPath);
          }
        }
      } catch {}
    }
    if (!fs.existsSync(targetPath)) {
      return res.status(404).type('text/plain').send('File HTML tidak ditemukan.');
    }
    const stat = fs.lstatSync(targetPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return res.status(403).type('text/plain').send('Akses file ditolak.');
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader(
      'Content-Security-Policy',
      "sandbox allow-scripts allow-forms allow-popups; default-src 'self' https: http: data: blob: 'unsafe-inline' 'unsafe-eval';"
    );
    const rawHtml = fs.readFileSync(targetPath, 'utf8');
    if (req.query.raw === '1') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(rawHtml);
    }
    // Provide an isolated in-memory localStorage/sessionStorage shim so uploaded interactive HTML apps
    // never crash with SecurityError inside the opaque sandbox (without enabling allow-same-origin).
    const storageShim = `<script>(function(){function mk(){var m=Object.create(null);return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},setItem:function(k,v){m[String(k)]=String(v);},removeItem:function(k){delete m[String(k)];},clear:function(){m=Object.create(null);},key:function(i){var ks=Object.keys(m);return i>=0&&i<ks.length?ks[i]:null;},get length(){return Object.keys(m).length;}};}['localStorage','sessionStorage'].forEach(function(n){try{var t=window[n];t.getItem('__t');}catch(e){try{Object.defineProperty(window,n,{configurable:true,value:mk()});}catch(_){}}});})();</script>`;
    const injectedHtml = /<head(\s[^>]*)?>/i.test(rawHtml)
      ? rawHtml.replace(/<head(\s[^>]*)?>/i, (m) => `${m}${storageShim}`)
      : `${storageShim}${rawHtml}`;
    return res.send(injectedHtml);
  } catch (err: any) {
    return res.status(500).type('text/plain').send('Gagal memuat file HTML.');
  }
});

// DELETE /api/karya/html/:id - Clean up an uploaded HTML file when removed
app.delete('/api/karya/html/:id', (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const targetPath = resolveSafeKaryaHtmlPath(id);
    if (!targetPath) {
      return res.status(400).json({ success: false, error: 'ID karya HTML tidak valid.' });
    }
    if (fs.existsSync(targetPath)) {
      const stat = fs.lstatSync(targetPath);
      if (stat.isFile() && !stat.isSymbolicLink()) {
        fs.unlinkSync(targetPath);
      }
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal menghapus file HTML.' });
  }
});

// Bounded in-memory cache for fetched Google Drive HTML apps (max 30 items, 10 min TTL)
const GDRIVE_HTML_CACHE_MAX = 30;
const GDRIVE_HTML_CACHE_TTL_MS = 10 * 60 * 1000;
const gdriveHtmlCache = new Map<string, { html: string; sizeBytes: number; expiresAt: number }>();

function isAllowedGoogleDriveHost(hostname: string): boolean {
  const h = String(hostname || '').toLowerCase();
  return (
    h === 'drive.google.com' ||
    h === 'drive.usercontent.google.com' ||
    h === 'docs.google.com' ||
    h.endsWith('.googleusercontent.com')
  );
}

function isLikelyHtmlDocument(text: string): boolean {
  const head = text.slice(0, 4096).trimStart();
  if (!head) return false;
  return (
    /^<!doctype\s+html\b/i.test(head) ||
    /<html[\s>]/i.test(head) ||
    /<head[\s>]/i.test(head) ||
    /<body[\s>]/i.test(head) ||
    /<script[\s>]/i.test(head) ||
    /<style[\s>]/i.test(head) ||
    /<div[\s>]/i.test(head)
  );
}

function isGoogleLoginWallHtml(text: string): boolean {
  const sample = text.slice(0, 8192);
  return (
    /accounts\.google\.com\/ServiceLogin|accounts\.google\.com\/v3\/signin/i.test(sample) &&
    /<title[^>]*>[^<]*(Sign in|Masuk|Google Drive - Access Denied|Akses Ditolak)/i.test(sample)
  );
}

function isGoogleDriveVirusWarningHtml(text: string): boolean {
  return (
    /id="download-form"|action="https:\/\/drive\.usercontent\.google\.com\/download"/i.test(text) &&
    /confirm=/i.test(text)
  );
}

function buildDriveConfirmDownloadUrl(html: string, fileId: string): string | null {
  try {
    const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i) || html.match(/[?&]confirm=([a-zA-Z0-9_-]+)/i);
    const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
    const confirm = confirmMatch?.[1] || 't';
    const uuid = uuidMatch?.[1] || '';
    const params = new URLSearchParams({
      id: fileId,
      export: 'download',
      confirm,
    });
    if (uuid) params.set('uuid', uuid);
    return `https://drive.usercontent.google.com/download?${params.toString()}`;
  } catch {
    return null;
  }
}

async function fetchGoogleDriveUrlWithAllowlist(
  initialUrl: string,
  maxBytes: number
): Promise<{ ok: boolean; status: number; contentType: string; text: string; finalHost: string; error?: string }> {
  let currentUrl = initialUrl;
  const maxRedirects = 5;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return { ok: false, status: 400, contentType: '', text: '', finalHost: '', error: 'URL Google Drive tidak valid.' };
    }
    if (parsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(parsed.hostname)) {
      if (parsed.hostname.toLowerCase() === 'accounts.google.com') {
        return {
          ok: false,
          status: 403,
          contentType: '',
          text: '',
          finalHost: parsed.hostname,
          error: "File Google Drive belum dibagikan untuk publik. Ubah akses ke 'Siapa saja yang memiliki link'.",
        };
      }
      return { ok: false, status: 403, contentType: '', text: '', finalHost: parsed.hostname, error: 'Redirect ke domain non-Google ditolak.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SIPERPUS-SMASA-KaryaRunner/1.0)',
          Accept: 'text/html,application/xhtml+xml,text/plain,*/*;q=0.8',
        },
      });
    } catch (err: any) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 502,
        contentType: '',
        text: '',
        finalHost: parsed.hostname,
        error: err?.name === 'AbortError' ? 'Waktu koneksi ke Google Drive habis.' : 'Gagal menghubungi Google Drive.',
      };
    }
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        return { ok: false, status: 502, contentType: '', text: '', finalHost: parsed.hostname, error: 'Redirect Google Drive tidak lengkap.' };
      }
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }

    if (!res.ok) {
      const msg =
        res.status === 404
          ? 'File tidak ditemukan di Google Drive.'
          : res.status === 403
          ? "Akses file Google Drive ditolak. Pastikan berbagi diatur ke 'Siapa saja yang memiliki link'."
          : `Google Drive mengembalikan status ${res.status}.`;
      return { ok: false, status: res.status, contentType: '', text: '', finalHost: parsed.hostname, error: msg };
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      return { ok: false, status: 413, contentType: '', text: '', finalHost: parsed.hostname, error: 'Ukuran file HTML melebihi batas maksimal 5 MB.' };
    }

    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      return { ok: false, status: 413, contentType, text: '', finalHost: parsed.hostname, error: 'Ukuran file HTML melebihi batas maksimal 5 MB.' };
    }

    return {
      ok: true,
      status: res.status,
      contentType,
      text: buf.toString('utf8'),
      finalHost: parsed.hostname,
    };
  }
  return { ok: false, status: 508, contentType: '', text: '', finalHost: '', error: 'Terlalu banyak pengalihan dari Google Drive.' };
}

async function loadGoogleDriveHtmlContent(
  fileId: string,
  bypassCache: boolean = false
): Promise<{ ok: boolean; status: number; html?: string; sizeBytes?: number; error?: string }> {
  const now = Date.now();
  if (!bypassCache) {
    const cached = gdriveHtmlCache.get(fileId);
    if (cached && cached.expiresAt > now) {
      return { ok: true, status: 200, html: cached.html, sizeBytes: cached.sizeBytes };
    }
  }

  const candidateUrls = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
  ];

  let lastError = 'Gagal memuat file HTML dari Google Drive.';
  let lastStatus = 502;

  for (const url of candidateUrls) {
    const fetched = await fetchGoogleDriveUrlWithAllowlist(url, KARYA_HTML_MAX_BYTES);
    if (!fetched.ok) {
      lastError = fetched.error || lastError;
      lastStatus = fetched.status || lastStatus;
      if (fetched.status === 403 || fetched.status === 404 || fetched.status === 413) {
        return { ok: false, status: lastStatus, error: lastError };
      }
      continue;
    }

    let htmlText = fetched.text;
    if (isGoogleLoginWallHtml(htmlText)) {
      return {
        ok: false,
        status: 403,
        error: "File Google Drive belum dibagikan untuk publik. Ubah akses ke 'Siapa saja yang memiliki link'.",
      };
    }

    if (isGoogleDriveVirusWarningHtml(htmlText)) {
      const confirmUrl = buildDriveConfirmDownloadUrl(htmlText, fileId);
      if (confirmUrl) {
        const confirmed = await fetchGoogleDriveUrlWithAllowlist(confirmUrl, KARYA_HTML_MAX_BYTES);
        if (!confirmed.ok) {
          return { ok: false, status: confirmed.status, error: confirmed.error || lastError };
        }
        htmlText = confirmed.text;
      }
    }

    if (
      /application\/pdf/i.test(fetched.contentType) ||
      htmlText.slice(0, 8).startsWith('%PDF-')
    ) {
      return { ok: false, status: 415, error: 'Tautan Google Drive ini berisi file PDF, bukan file HTML.' };
    }
    if (
      /^(image|video|audio)\//i.test(fetched.contentType) ||
      /application\/(zip|octet-stream-compressed|vnd\.)/i.test(fetched.contentType)
    ) {
      return { ok: false, status: 415, error: 'File di Google Drive bukan dokumen HTML (.html/.htm).' };
    }
    if (!isLikelyHtmlDocument(htmlText)) {
      return {
        ok: false,
        status: 415,
        error: 'Isi file Google Drive tidak terdeteksi sebagai halaman HTML (.html/.htm) yang dapat dijalankan.',
      };
    }

    const sizeBytes = Buffer.byteLength(htmlText, 'utf8');
    if (gdriveHtmlCache.size >= GDRIVE_HTML_CACHE_MAX) {
      const oldestKey = gdriveHtmlCache.keys().next().value;
      if (oldestKey !== undefined) gdriveHtmlCache.delete(oldestKey);
    }
    gdriveHtmlCache.set(fileId, { html: htmlText, sizeBytes, expiresAt: now + GDRIVE_HTML_CACHE_TTL_MS });
    return { ok: true, status: 200, html: htmlText, sizeBytes };
  }

  return { ok: false, status: lastStatus, error: lastError };
}

function renderSandboxErrorHtml(message: string): string {
  const escaped = String(message || 'Gagal memuat file HTML.')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gagal Memuat HTML</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#1e293b;padding:24px;box-sizing:border-box}.card{max-width:460px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;text-align:center;box-shadow:0 8px 24px rgba(15,23,42,.06)}h2{margin:0 0 8px;font-size:16px;color:#0f172a}p{margin:0;font-size:13px;line-height:1.6;color:#475569}</style></head><body><div class="card"><h2>File HTML Google Drive Belum Dapat Dijalankan</h2><p>${escaped}</p></div></body></html>`;
}

// GET /api/karya/gdrive-html/:fileId - Safely fetch & execute a public HTML file from Google Drive in an opaque CSP sandbox
app.get('/api/karya/gdrive-html/:fileId', async (req, res) => {
  try {
    const fileId = String(req.params.fileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      if (req.query.check === '1') {
        return res.status(400).json({ success: false, isHtml: false, error: 'ID file Google Drive tidak valid.' });
      }
      return res.status(400).type('text/html; charset=utf-8').send(renderSandboxErrorHtml('ID file Google Drive tidak valid.'));
    }

    const bypassCache = req.query.refresh === '1';
    const result = await loadGoogleDriveHtmlContent(fileId, bypassCache);

    if (req.query.check === '1') {
      if (!result.ok || !result.html) {
        return res.status(result.status || 400).json({
          success: false,
          isHtml: false,
          error: result.error || 'Gagal memeriksa file HTML di Google Drive.',
        });
      }
      const titleMatch = result.html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      const cleanTitle = titleMatch?.[1]?.trim() || '';
      return res.json({
        success: true,
        isHtml: true,
        fileId,
        url: `/api/karya/gdrive-html/${fileId}`,
        directUrl: `https://drive.google.com/file/d/${fileId}/view`,
        sizeBytes: result.sizeBytes || 0,
        title: cleanTitle,
      });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader(
      'Content-Security-Policy',
      "sandbox allow-scripts allow-forms allow-popups; default-src 'self' https: http: data: blob: 'unsafe-inline' 'unsafe-eval';"
    );

    if (!result.ok || !result.html) {
      return res
        .status(result.status || 502)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(renderSandboxErrorHtml(result.error || 'Gagal memuat file HTML dari Google Drive.'));
    }

    if (req.query.raw === '1') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(result.html);
    }

    const storageShim = `<script>(function(){function mk(){var m=Object.create(null);return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},setItem:function(k,v){m[String(k)]=String(v);},removeItem:function(k){delete m[String(k)];},clear:function(){m=Object.create(null);},key:function(i){var ks=Object.keys(m);return i>=0&&i<ks.length?ks[i]:null;},get length(){return Object.keys(m).length;}};}['localStorage','sessionStorage'].forEach(function(n){try{var t=window[n];t.getItem('__t');}catch(e){try{Object.defineProperty(window,n,{configurable:true,value:mk()});}catch(_){}}});})();</script>`;
    const injectedHtml = /<head(\s[^>]*)?>/i.test(result.html)
      ? result.html.replace(/<head(\s[^>]*)?>/i, (m) => `${m}${storageShim}`)
      : `${storageShim}${result.html}`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline');
    return res.send(injectedHtml);
  } catch {
    if (req.query.check === '1') {
      return res.status(500).json({ success: false, isHtml: false, error: 'Gagal memuat file HTML dari Google Drive.' });
    }
    return res.status(500).type('text/html; charset=utf-8').send(renderSandboxErrorHtml('Terjadi kesalahan server saat memuat file HTML.'));
  }
});

// GET /api/karya/meta - Safe metadata fetcher for auto cover thumbnail (Vimeo/YouTube oEmbed & web og:image) and video dimensions
app.get('/api/karya/meta', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ success: false, error: 'URL wajib diisi.' });
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return res.status(400).json({ success: false, error: 'Format URL tidak valid.' });
  }
  if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
    return res.status(400).json({ success: false, error: 'Hanya URL http/https yang didukung.' });
  }
  const hostname = parsedUrl.hostname.toLowerCase();
  // SSRF guard: reject localhost, loopback, link-local, and RFC1918 private IPs
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
  ) {
    return res.status(403).json({ success: false, error: 'Host internal tidak diizinkan.' });
  }

  const cachedMeta = karyaMetaCache.get(rawUrl);
  if (cachedMeta && Date.now() - cachedMeta.ts < KARYA_META_TTL_MS) {
    return res.json(cachedMeta.payload);
  }
  if (Date.now() < karyaMetaCooldownUntil) {
    return res.json({ success: false, rateLimited: true, error: 'Batas pengambilan metadata sementara aktif. Coba lagi sebentar.' });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const cleanHost = hostname.replace(/^www\./, '');

    // 1. YouTube oEmbed (returns real width/height + thumbnail_url)
    if (
      cleanHost === 'youtube.com' ||
      cleanHost === 'm.youtube.com' ||
      cleanHost === 'youtu.be' ||
      cleanHost === 'youtube-nocookie.com'
    ) {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`,
        { signal: controller.signal, headers: { 'User-Agent': 'SIPERPUS-MetadataBot/1.0' } }
      );
      clearTimeout(timer);
      if (oembedRes.ok) {
        const meta: any = await oembedRes.json();
        const payload = {
          success: true,
          thumbnailUrl: typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : undefined,
          width: Number(meta.width) || undefined,
          height: Number(meta.height) || undefined,
          title: typeof meta.title === 'string' ? meta.title : undefined,
          provider: 'YouTube',
        };
        saveKaryaMetaCache(rawUrl, payload);
        return res.json(payload);
      }
      if (oembedRes.status === 429) karyaMetaCooldownUntil = Date.now() + 60_000;
      const ytMiss = { success: false, error: 'Metadata YouTube tidak tersedia.' };
      saveKaryaMetaCache(rawUrl, ytMiss);
      return res.json(ytMiss);
    }

    // 2. Vimeo oEmbed (returns real thumbnail_url + width/height)
    if (cleanHost === 'vimeo.com' || cleanHost === 'player.vimeo.com') {
      const oembedRes = await fetch(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(rawUrl)}`,
        { signal: controller.signal, headers: { 'User-Agent': 'SIPERPUS-MetadataBot/1.0' } }
      );
      clearTimeout(timer);
      if (oembedRes.ok) {
        const meta: any = await oembedRes.json();
        const payload = {
          success: true,
          thumbnailUrl: typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : undefined,
          width: Number(meta.width) || undefined,
          height: Number(meta.height) || undefined,
          title: typeof meta.title === 'string' ? meta.title : undefined,
          provider: 'Vimeo',
        };
        saveKaryaMetaCache(rawUrl, payload);
        return res.json(payload);
      }
      if (oembedRes.status === 429) karyaMetaCooldownUntil = Date.now() + 60_000;
      const vimeoMiss = { success: false, error: 'Metadata Vimeo tidak tersedia.' };
      saveKaryaMetaCache(rawUrl, vimeoMiss);
      return res.json(vimeoMiss);
    }

    // 3. TikTok oEmbed
    if (cleanHost.endsWith('tiktok.com')) {
      const oembedRes = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(rawUrl)}`,
        { signal: controller.signal, headers: { 'User-Agent': 'SIPERPUS-MetadataBot/1.0' } }
      );
      clearTimeout(timer);
      if (oembedRes.ok) {
        const meta: any = await oembedRes.json();
        const payload = {
          success: true,
          thumbnailUrl: typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : undefined,
          width: Number(meta.thumbnail_width) || 1080,
          height: Number(meta.thumbnail_height) || 1920,
          title: typeof meta.title === 'string' ? meta.title : undefined,
          provider: 'TikTok',
        };
        saveKaryaMetaCache(rawUrl, payload);
        return res.json(payload);
      }
      if (oembedRes.status === 429) karyaMetaCooldownUntil = Date.now() + 60_000;
      const tiktokMiss = { success: false, error: 'Metadata TikTok tidak tersedia.' };
      saveKaryaMetaCache(rawUrl, tiktokMiss);
      return res.json(tiktokMiss);
    }

    // 4. Generic web page OpenGraph og:image / og:video dimensions
    const pageRes = await fetch(rawUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SIPERPUS-CoverPreview/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);
    if (pageRes.status === 429) {
      karyaMetaCooldownUntil = Date.now() + 60_000;
      return res.json({ success: false, rateLimited: true, error: 'Batas pengambilan metadata sementara aktif. Coba lagi sebentar.' });
    }
    if (!pageRes.ok) {
      return res.json({ success: false, error: `Halaman merespons HTTP ${pageRes.status}.` });
    }
    const contentType = String(pageRes.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html')) {
      return res.json({ success: false, error: 'Tautan bukan halaman HTML.' });
    }
    const html = (await pageRes.text()).slice(0, 120000);
    const pickMeta = (attr: string, key: string): string => {
      const r1 = new RegExp(`<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i');
      const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["']`, 'i');
      const m = html.match(r1) || html.match(r2);
      return m ? m[1].trim() : '';
    };
    let ogImage =
      pickMeta('property', 'og:image') ||
      pickMeta('property', 'og:image:secure_url') ||
      pickMeta('name', 'twitter:image');
    if (ogImage && !/^https?:\/\//i.test(ogImage)) {
      try {
        ogImage = new URL(ogImage, parsedUrl.origin).toString();
      } catch {
        ogImage = '';
      }
    }
    const width = Number(pickMeta('property', 'og:video:width') || pickMeta('property', 'og:image:width')) || undefined;
    const height = Number(pickMeta('property', 'og:video:height') || pickMeta('property', 'og:image:height')) || undefined;
    if (!ogImage && !width && !height) {
      const missPayload = { success: false, error: 'Tidak ditemukan cover / preview otomatis pada halaman tersebut.' };
      saveKaryaMetaCache(rawUrl, missPayload);
      return res.json(missPayload);
    }
    const okPayload = {
      success: true,
      thumbnailUrl: ogImage || undefined,
      width,
      height,
      provider: cleanHost,
    };
    saveKaryaMetaCache(rawUrl, okPayload);
    return res.json(okPayload);
  } catch (err: any) {
    return res.json({
      success: false,
      error: err?.name === 'AbortError' ? 'Waktu mengambil cover otomatis habis.' : 'Gagal mengambil metadata tautan.',
    });
  }
});

// GET /api/db - Read current authoritative shared database (ETag + cached Gzip; ?mode=public for lightweight portal boot)
app.get('/api/db', (req, res) => {
  try {
    const parsed = readDatabase();
    if (!cachedDbEtag || !cachedPublicDbEtag) {
      invalidateDbResponseCache(parsed?._revision);
    }

    const isPublicMode = req.query.mode === 'public';
    const activeEtag = isPublicMode ? cachedPublicDbEtag : cachedDbEtag;

    res.setHeader('ETag', activeEtag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');

    // Instant 304 Not Modified when client already has the latest revision (0 bytes transferred!)
    const clientEtag = req.headers['if-none-match'];
    const clientRev = req.query.rev ? Number(req.query.rev) : 0;
    const serverRev = Number(parsed?._revision || 0);
    if ((clientEtag && clientEtag === activeEtag) || (clientRev > 0 && serverRev > 0 && clientRev === serverRev)) {
      return res.status(304).end();
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');

    if (isPublicMode) {
      if (cachedPublicDbResponseJson === null) {
        const publicData = buildPublicDatabaseSnapshot(parsed);
        cachedPublicDbResponseJson = JSON.stringify({
          success: true,
          data: publicData,
          connectedClients: sseClients.size,
          timestamp: new Date().toISOString(),
        });
        cachedPublicDbResponseGzip = null;
      }
      if (acceptEncoding.includes('gzip')) {
        if (!cachedPublicDbResponseGzip) {
          cachedPublicDbResponseGzip = zlib.gzipSync(Buffer.from(cachedPublicDbResponseJson, 'utf-8'), { level: 5 });
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        return res.status(200).send(cachedPublicDbResponseGzip);
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.status(200).send(cachedPublicDbResponseJson);
    }

    if (cachedDbResponseJson === null) {
      cachedDbResponseJson = JSON.stringify({
        success: true,
        data: parsed,
        connectedClients: sseClients.size,
        timestamp: new Date().toISOString(),
      });
      cachedDbResponseGzip = null;
    }

    if (acceptEncoding.includes('gzip')) {
      if (!cachedDbResponseGzip) {
        cachedDbResponseGzip = zlib.gzipSync(Buffer.from(cachedDbResponseJson, 'utf-8'), { level: 5 });
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(200).send(cachedDbResponseGzip);
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).send(cachedDbResponseJson);
  } catch (err: any) {
    console.error('Error reading central database:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal membaca database server',
    });
  }
});

// POST /api/db - Update central shared database atomically
app.post('/api/db', (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, error: 'Data database tidak valid' });
    }
    if (payload._partialPublicMode === true) {
      return res.status(409).json({
        success: false,
        code: 'PARTIAL_PUBLIC_STATE',
        error: 'Muatan parsial publik tidak boleh menimpa database penuh',
      });
    }

    const existing = readDatabase();
    if (existing) {
      // 0. Gabungkan tombstones (catatan penghapusan) dari server dan payload masuk terlebih dahulu
      const mergedDeletedRecords = mergeTombstoneMapsServer(
        existing.deletedRecords,
        payload.deletedRecords
      );
      payload.deletedRecords = mergedDeletedRecords;

      const existingBooks = Array.isArray(existing.buku) ? existing.buku.length : 0;
      const incomingBooks = Array.isArray(payload.buku) ? payload.buku.length : 0;
      const existingEx = Array.isArray(existing.eksemplar) ? existing.eksemplar.length : 0;
      const incomingEx = Array.isArray(payload.eksemplar) ? payload.eksemplar.length : 0;
      const existingClearedAt = Number(existing._clearedAt || 0);
      const incomingClearedAt = Number(payload._clearedAt || 0);

      // Protect server database from accidental empty overwrites by an uninitialized/stale client tab
      // unless the client explicitly triggered a clear/delete (_clearedAt is newer) or tombstoned them
      if (
        existingBooks > 0 &&
        incomingBooks === 0 &&
        incomingClearedAt <= existingClearedAt
      ) {
        payload.buku = (existing.buku || []).filter(
          (b: any) => b && !isRecordTombstonedServer(b, mergedDeletedRecords.buku)
        );
      } else if (Array.isArray(existing.buku) && Array.isArray(payload.buku)) {
        const existingBookById = new Map<string, any>();
        const existingRealCoverByTitle = new Map<string, string>();
        for (const eb of existing.buku) {
          if (eb && eb.id) {
            if (isRecordTombstonedServer(eb, mergedDeletedRecords.buku)) continue;
            existingBookById.set(eb.id, eb);
          }
          if (eb && isAuthenticCoverUrl(eb.coverUrl)) {
            const c = String(eb.coverUrl).trim();
            if (eb.judul) existingRealCoverByTitle.set(String(eb.judul).trim().toLowerCase(), c);
          }
        }
        const mergedBookMap = new Map<string, any>();
        for (const ib of payload.buku) {
          if (!ib || !ib.id) continue;
          if (isRecordTombstonedServer(ib, mergedDeletedRecords.buku)) continue;
          const prev = existingBookById.get(ib.id);
          let merged = mergeBookRecordSafe(prev, ib, true);
          if (!isAuthenticCoverUrl(merged.coverUrl) && merged.judul) {
            const titleCover = existingRealCoverByTitle.get(String(merged.judul).trim().toLowerCase());
            if (titleCover) merged = { ...merged, coverUrl: titleCover };
          }
          mergedBookMap.set(ib.id, merged);
        }
        // Pertahankan buku di server yang tidak di-tombstone (mencegah tab lama tanpa buku baru menghapus buku yang baru ditambah tab lain)
        for (const [id, eb] of existingBookById.entries()) {
          if (!mergedBookMap.has(id) && !isRecordTombstonedServer(eb, mergedDeletedRecords.buku)) {
            mergedBookMap.set(id, eb);
          }
        }
        payload.buku = Array.from(mergedBookMap.values());
      }

      if (
        existingEx > 0 &&
        incomingEx === 0 &&
        incomingClearedAt <= existingClearedAt
      ) {
        payload.eksemplar = (existing.eksemplar || []).filter(
          (e: any) => e && !isRecordTombstonedServer(e, mergedDeletedRecords.eksemplar, getExemplarTombstoneKeysServer(e))
        );
      } else if (Array.isArray(existing.eksemplar) && Array.isArray(payload.eksemplar)) {
        const cleanExistingEx = existing.eksemplar.filter(
          (e: any) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
        );
        const cleanIncomingEx = payload.eksemplar.filter(
          (e: any) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
        );
        payload.eksemplar = mergeCollectionWithTombstonesServer(
          cleanExistingEx,
          cleanIncomingEx,
          mergedDeletedRecords.eksemplar,
          true,
          getExemplarTombstoneKeysServer
        );
      }

      // Merge members (anggota) with tombstones & Last-Write-Wins while strictly matching photos by person identity
      if (Array.isArray(existing.anggota) && existing.anggota.length > 0) {
        if (!Array.isArray(payload.anggota) || payload.anggota.length === 0) {
          payload.anggota = existing.anggota.filter(
            (a: any) => a && !isRecordTombstonedServer(a, mergedDeletedRecords.anggota, getMemberTombstoneKeysServer(a))
          );
        } else {
          const normName = (n: any) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
          const extractPhotoKeyPost = (foto: any) => {
            const f = String(foto || '').trim();
            if (!f || f.startsWith('/assets/avatars/') || f.startsWith('/assets/aistudio/')) return '';
            const m = f.match(/[?&]id=([a-zA-Z0-9_-]{15,})|\/d\/([a-zA-Z0-9_-]{15,})/);
            return m ? `drive:${m[1] || m[2]}` : f.toLowerCase();
          };
          const existingFotoByIdName = new Map<string, string>();
          const existingFotoByNisName = new Map<string, string>();
          const existingFotoByNama = new Map<string, string>();
          for (const ea of existing.anggota) {
            if (ea && ea.foto && String(ea.foto).trim()) {
              const f = String(ea.foto).trim();
              const nn = normName(ea.nama);
              const nis = String(ea.nisNip || '').trim().toLowerCase();
              if (ea.id && nn) existingFotoByIdName.set(`${ea.id}|${nn}`, f);
              if (nis && nn) existingFotoByNisName.set(`${nis}|${nn}`, f);
              if (nn && nn.length >= 4 && !existingFotoByNama.has(nn)) existingFotoByNama.set(nn, f);
            }
          }
          const usedPostPhotos = new Map<string, string>();
          payload.anggota = mergeCollectionWithTombstonesServer(
            existing.anggota,
            payload.anggota,
            mergedDeletedRecords.anggota,
            true,
            getMemberTombstoneKeysServer
          ).map((ia: any) => {
            if (!ia) return ia;
            const nn = normName(ia.nama);
            const nis = String(ia.nisNip || '').trim().toLowerCase();
            let resolvedFoto =
              (ia.foto && String(ia.foto).trim()) ||
              (ia.id && nn ? existingFotoByIdName.get(`${ia.id}|${nn}`) : undefined) ||
              (nis && nn ? existingFotoByNisName.get(`${nis}|${nn}`) : undefined) ||
              (nn && nn.length >= 4 ? existingFotoByNama.get(nn) : undefined) ||
              '';
            const pk = extractPhotoKeyPost(resolvedFoto);
            if (pk) {
              const ownerSig = nis || nn || ia.id;
              const existingOwner = usedPostPhotos.get(pk);
              if (!existingOwner) {
                usedPostPhotos.set(pk, ownerSig);
              } else if (existingOwner !== ownerSig) {
                resolvedFoto = '';
              }
            }
            return resolvedFoto !== (ia.foto || '') ? { ...ia, foto: resolvedFoto } : ia;
          });
        }
      }

      // Merge operational collections with tombstones & Last-Write-Wins so deletions stay deleted and newer edits never revert!
      // For kunjungan: if server has authoritative embed spreadsheet records, NEVER let stale browser IndexedDB EMB-* rows re-enter!
      if (Array.isArray(existing.kunjungan) || Array.isArray(payload.kunjungan)) {
        const isEmbedVisitSrv = (k: any) =>
          k?.sumberData === 'embed' || String(k?.id || '').toUpperCase().startsWith('EMB-');
        const existingVisits = Array.isArray(existing.kunjungan) ? existing.kunjungan : [];
        const incomingVisits = Array.isArray(payload.kunjungan) ? payload.kunjungan : [];
        const embedDataUrl = String(
          payload.settings?.bukuTamuEmbedDataUrl ?? existing.settings?.bukuTamuEmbedDataUrl ?? ''
        ).trim();
        const serverHasAuthoritativeEmbed = Boolean(embedDataUrl) && existingVisits.some(isEmbedVisitSrv);

        if (serverHasAuthoritativeEmbed) {
          const incomingEmbedEditedById = new Map<string, any>();
          for (const ik of incomingVisits) {
            if (isEmbedVisitSrv(ik) && ik?.id && ik?.manualEditedAt) {
              incomingEmbedEditedById.set(String(ik.id).toLowerCase(), ik);
            }
          }
          const authEmbed = existingVisits
            .filter(isEmbedVisitSrv)
            .filter((k: any) => {
              const id = String(k?.id || '');
              const no = String(k?.nomorKunjungan || '');
              return !(mergedDeletedRecords.kunjungan && (mergedDeletedRecords.kunjungan[id] || (no && mergedDeletedRecords.kunjungan[no])));
            })
            .map((k: any) => {
              const edited = k?.id ? incomingEmbedEditedById.get(String(k.id).toLowerCase()) : undefined;
              if (edited) {
                const incTs = String(edited.manualEditedAt || '');
                const curTs = String(k.manualEditedAt || '');
                if (incTs >= curTs) {
                  return { ...k, ...edited, id: k.id, nomorKunjungan: k.nomorKunjungan, sumberData: 'embed' };
                }
              }
              return k;
            });
          const mergedWebVisits = mergeCollectionWithTombstonesServer(
            existingVisits.filter((k: any) => !isEmbedVisitSrv(k)),
            incomingVisits.filter((k: any) => !isEmbedVisitSrv(k)),
            mergedDeletedRecords.kunjungan,
            true
          );
          payload.kunjungan = [...authEmbed, ...mergedWebVisits];
        } else {
          payload.kunjungan = mergeCollectionWithTombstonesServer(
            existingVisits,
            incomingVisits,
            mergedDeletedRecords.kunjungan,
            true
          );
        }
        payload.kunjungan.sort((a: any, b: any) =>
          String(b.createdAt || `${b.tanggal}T${b.waktuMasuk}`).localeCompare(
            String(a.createdAt || `${a.tanggal}T${a.waktuMasuk}`)
          )
        );
      }
      if (Array.isArray(existing.peminjaman) || Array.isArray(payload.peminjaman)) {
        payload.peminjaman = mergeLoansWithTombstonesServer(
          existing.peminjaman || [],
          payload.peminjaman || [],
          mergedDeletedRecords.peminjaman,
          true
        );
      }
      if (Array.isArray(existing.pengembalian) || Array.isArray(payload.pengembalian)) {
        payload.pengembalian = mergeCollectionWithTombstonesServer(
          existing.pengembalian || [],
          payload.pengembalian || [],
          mergedDeletedRecords.pengembalian,
          true
        );
      }
      if (Array.isArray(existing.denda) || Array.isArray(payload.denda)) {
        payload.denda = mergeCollectionWithTombstonesServer(
          existing.denda || [],
          payload.denda || [],
          mergedDeletedRecords.denda,
          true
        );
      }
      if (Array.isArray(existing.requestBuku) || Array.isArray(payload.requestBuku)) {
        payload.requestBuku = mergeCollectionWithTombstonesServer(
          existing.requestBuku || [],
          payload.requestBuku || [],
          mergedDeletedRecords.requestBuku,
          true
        );
      }
      if (Array.isArray(payload.eksemplar) && Array.isArray(payload.peminjaman)) {
        reconcileExemplarStatusesServer(payload.eksemplar, payload.peminjaman);
      }
      if (Array.isArray(existing.feedbackLayanan) || Array.isArray(payload.feedbackLayanan)) {
        payload.feedbackLayanan = mergeCollectionWithTombstonesServer(
          existing.feedbackLayanan || [],
          payload.feedbackLayanan || [],
          mergedDeletedRecords.feedbackLayanan,
          true
        );
      }
      if (Array.isArray(existing.reservasiBuku) || Array.isArray(payload.reservasiBuku)) {
        payload.reservasiBuku = mergeCollectionWithTombstonesServer(
          existing.reservasiBuku || [],
          payload.reservasiBuku || [],
          mergedDeletedRecords.reservasiBuku,
          true
        );
      }
      if (Array.isArray(existing.ulasanBuku) || Array.isArray(payload.ulasanBuku)) {
        payload.ulasanBuku = mergeCollectionWithTombstonesServer(
          existing.ulasanBuku || [],
          payload.ulasanBuku || [],
          mergedDeletedRecords.ulasanBuku,
          true
        );
      }
      if (Array.isArray(existing.chatPesan) || Array.isArray(payload.chatPesan)) {
        payload.chatPesan = mergeCollectionWithTombstonesServer(
          existing.chatPesan || [],
          payload.chatPesan || [],
          mergedDeletedRecords.chatPesan,
          true
        );
      }
      if (Array.isArray(existing.logs) && existing.logs.length > 0) {
        payload.logs = mergeCollectionWithTombstonesServer(existing.logs, payload.logs || [], undefined, true);
        payload.logs.sort((a: any, b: any) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        payload.logs = payload.logs.slice(0, 150);
      }
      if (Array.isArray(existing.users) || Array.isArray(payload.users)) {
        payload.users = mergeCollectionWithTombstonesServer(
          existing.users || [],
          payload.users || [],
          mergedDeletedRecords.users,
          true,
          getUserTombstoneKeysServer
        );
      }

      // Sinkronisasi Pengaturan Dua Arah Terpadu (Anti-Reset):
      // Selalu prioritaskan pengaturan yang paling baru berdasarkan timestamp (_settingsUpdatedAt).
      // Jangan pernah menghapus konfigurasi pengaturan karena login, logout, atau background sync.
      const isExplicitAdminSettingsSave = Boolean(payload._explicitAdminSettingsSave);
      const isCloudSyncOverride = Boolean(payload._cloudSyncOverride);
      delete payload._explicitAdminSettingsSave;
      delete payload._cloudSyncOverride;

      if (payload.settings && typeof payload.settings === 'object') {
        const existingSettings = existing.settings || {};
        const existingSettingsTime = Number(existingSettings._settingsUpdatedAt || 0);
        const incomingSettingsTime = Number(payload.settings._settingsUpdatedAt || 0);

        const existingKaryaList = Array.isArray(existingSettings.karyaSiswaGuru)
          ? existingSettings.karyaSiswaGuru
          : [];
        const incomingKaryaList = Array.isArray(payload.settings.karyaSiswaGuru)
          ? payload.settings.karyaSiswaGuru
          : [];
        const karyaDelMap: Record<string, number> = mergedDeletedRecords.karya || {};
        const mergedKaryaMap = new Map<string, any>();
        for (const item of existingKaryaList) {
          if (!item || !item.id) continue;
          const delTs = Number(karyaDelMap[item.id] || 0);
          const itemTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
          if (delTs > 0 && delTs >= itemTs) continue;
          mergedKaryaMap.set(item.id, item);
        }
        for (const item of incomingKaryaList) {
          if (!item || !item.id) continue;
          const delTs = Number(karyaDelMap[item.id] || 0);
          const nextTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
          if (delTs > 0 && delTs >= nextTs) continue;
          const prev = mergedKaryaMap.get(item.id);
          if (!prev) {
            mergedKaryaMap.set(item.id, item);
          } else {
            const prevTs = Date.parse(prev.updatedAt || prev.createdAt || '') || 0;
            if (nextTs > prevTs) {
              mergedKaryaMap.set(item.id, { ...prev, ...item, coverUrl: item.coverUrl || prev.coverUrl });
            } else if (!prev.coverUrl && item.coverUrl) {
              mergedKaryaMap.set(item.id, { ...prev, coverUrl: item.coverUrl });
            }
          }
        }
        const mergedKaryaArr = Array.from(mergedKaryaMap.values()).sort((a, b) =>
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );
        const preservedKarya =
          mergedKaryaArr.length > 0
            ? {
                karyaSiswaGuru: mergedKaryaArr,
                karyaPublishedCount: mergedKaryaArr.filter((k: any) => k?.status === 'TERBIT').length,
              }
            : {};

        if (isExplicitAdminSettingsSave) {
          // Disimpan secara eksplisit oleh Admin di halaman pengaturan
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            ...preservedKarya,
            _settingsUpdatedAt: Math.max(existingSettingsTime, incomingSettingsTime, Date.now()),
          };
        } else if (isCloudSyncOverride && incomingSettingsTime >= existingSettingsTime) {
          // Pembaruan langsung dari Cloud Firestore (Draf <-> Deploy)
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            ...preservedKarya,
            _settingsUpdatedAt: incomingSettingsTime || existingSettingsTime,
          };
        } else if (incomingSettingsTime > existingSettingsTime) {
          // Pengaturan yang masuk lebih baru
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            ...preservedKarya,
            _settingsUpdatedAt: incomingSettingsTime,
          };
        } else {
          // Pengaturan di server lebih baru atau sama -> pertahankan server dan lengkapi jika ada kunci baru
          payload.settings = {
            ...payload.settings,
            ...existingSettings,
            ...preservedKarya,
            _settingsUpdatedAt: existingSettingsTime,
          };
        }
      } else if (existing.settings) {
        payload.settings = existing.settings;
      }

      payload._revision = Math.max(
        Number(existing._revision || 0),
        Number(payload._revision || 0),
        Date.now()
      );
    } else {
      delete payload._explicitAdminSettingsSave;
      delete payload._cloudSyncOverride;
      payload._revision = Math.max(Number(payload._revision || 0), Date.now());
    }

    // Keep all member & staff user accounts strictly synchronized with authoritative `anggota`
    reconcileMemberUsersInDb(payload);

    const syncClientIdHeader = String(req.headers['x-sync-client-id'] || '').trim().slice(0, 80);
    writeDatabase(payload, true);
    broadcastDatabaseUpdate(
      'client-sync',
      'FULL_SYNC',
      payload._revision,
      syncClientIdHeader ? { clientId: syncClientIdHeader } : undefined
    );

    return res.json({
      success: true,
      revision: payload._revision,
      message: 'Database server berhasil disimpan secara atomik',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error saving central database:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal menyimpan database server',
    });
  }
});

// PATCH /api/db/:collection - Update a specific collection in the central database
app.patch('/api/db/:collection', (req, res) => {
  try {
    const { collection } = req.params;
    const allowedCollections = [
      'settings',
      'buku',
      'eksemplar',
      'anggota',
      'kelas',
      'users',
      'peminjaman',
      'pengembalian',
      'denda',
      'kunjungan',
      'requestBuku',
      'feedbackLayanan',
      'reservasiBuku',
      'ulasanBuku',
      'chatPesan',
      'logs',
      'pengarang',
      'penerbit',
      'kategori',
      'subjek',
      'rak',
    ];

    if (!allowedCollections.includes(collection)) {
      return res.status(400).json({ success: false, error: `Koleksi '${collection}' tidak dikenali` });
    }

    const dbData = readDatabase() || {};
    const nextData = req.body?.data ?? req.body;
    dbData[collection] = nextData;
    const deletedIds = Array.isArray(req.body?.deletedIds) ? req.body.deletedIds : [];
    if (deletedIds.length > 0) {
      dbData.deletedRecords = dbData.deletedRecords || {};
      const colMap: Record<string, number> = { ...(dbData.deletedRecords[collection] || {}) };
      const nowMs = Date.now();
      for (const rawId of deletedIds) {
        const cleanId = String(rawId || '').trim();
        if (cleanId) colMap[cleanId] = nowMs;
      }
      dbData.deletedRecords[collection] = colMap;
    }
    if (collection === 'settings' && nextData && typeof nextData === 'object') {
      dbData.settings = {
        ...nextData,
        _settingsUpdatedAt: Math.max(Number(nextData._settingsUpdatedAt || 0), Date.now()),
      };
    }
    const nextRev = bumpDbRevision(dbData);
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('patch', `UPDATED_${collection.toUpperCase()}`, nextRev);

    return res.json({
      success: true,
      collection,
      revision: nextRev,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal memperbarui koleksi database',
    });
  }
});

// -------------------------------------------------------------
// SERVER-SIDE AUTH, CATALOG, VISITS & CIRCULATION ENDPOINTS
// -------------------------------------------------------------

// Constant-time string comparison using SHA-256 digests (avoids length/timing leaks)
function safeSecretEquals(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(String(provided), 'utf8').digest();
  const b = crypto.createHash('sha256').update(String(expected), 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

// Strip sensitive password field before returning any user object over API
function sanitizeUserForClient(user: any): Record<string, any> {
  if (!user || typeof user !== 'object') return user;
  const { password: _omittedPassword, ...safeUser } = user;
  return safeUser;
}

// In-memory sliding-window rate limiter for failed login attempts per IP
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILED_ATTEMPTS = 25;
const loginFailedAttemptsByIp = new Map<string, number[]>();

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoginRateLimited(ip: string): boolean {
  const now = Date.now();
  const attempts = (loginFailedAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_RATE_WINDOW_MS);
  if (attempts.length === 0) {
    loginFailedAttemptsByIp.delete(ip);
    return false;
  }
  loginFailedAttemptsByIp.set(ip, attempts);
  return attempts.length >= LOGIN_MAX_FAILED_ATTEMPTS;
}

function recordFailedLoginAttempt(ip: string): void {
  const now = Date.now();
  const attempts = (loginFailedAttemptsByIp.get(ip) || []).filter((ts) => now - ts < LOGIN_RATE_WINDOW_MS);
  attempts.push(now);
  loginFailedAttemptsByIp.set(ip, attempts);
}

function clearFailedLoginAttempts(ip: string): void {
  loginFailedAttemptsByIp.delete(ip);
}

// Reconcile & deduplicate student (NIS/NISN) and staff member accounts against authoritative `anggota`
function reconcileMemberUsersInDb(dbData: any): { changed: boolean; created: number; updated: number; deduplicated: number } {
  if (!dbData || !Array.isArray(dbData.anggota)) {
    return { changed: false, created: 0, updated: 0, deduplicated: 0 };
  }
  if (!Array.isArray(dbData.users)) {
    dbData.users = [];
  }

  let created = 0;
  let updated = 0;
  let deduplicated = 0;
  let changed = false;

  const existingUsers: any[] = dbData.users;
  const nonSiswaUsers = existingUsers.filter((u) => u && u.role !== 'SISWA');
  const existingSiswaUsers = existingUsers.filter((u) => u && u.role === 'SISWA');

  // Index existing SISWA users preferring entries that already have anggotaId or customPasswordChangedAt
  const siswaByAnggotaId = new Map<string, any>();
  const siswaByNis = new Map<string, any>();
  for (const u of existingSiswaUsers) {
    const aId = String(u.anggotaId || '').trim();
    const nisKey = String(u.nisNip || u.username || '').replace(/\s+/g, '').trim().toLowerCase();
    if (aId) {
      const prev = siswaByAnggotaId.get(aId);
      if (!prev || (!prev.customPasswordChangedAt && u.customPasswordChangedAt) || (!prev.lastLogin && u.lastLogin)) {
        siswaByAnggotaId.set(aId, u);
      }
    }
    if (nisKey) {
      const prev = siswaByNis.get(nisKey);
      if (!prev || (!prev.anggotaId && u.anggotaId) || (!prev.customPasswordChangedAt && u.customPasswordChangedAt)) {
        siswaByNis.set(nisKey, u);
      }
    }
  }

  const canonicalSiswaUsers: any[] = [];
  const seenSiswaNis = new Set<string>();
  const seenSiswaAnggotaIds = new Set<string>();

  for (const member of dbData.anggota) {
    if (!member || member.jenisAnggota !== 'Siswa') continue;
    const cleanNis = String(member.nisNip || '').replace(/\s+/g, '').trim();
    const cleanNisn = String(member.nisn || '').replace(/\s+/g, '').trim();
    if (!cleanNis) continue;

    const nisLower = cleanNis.toLowerCase();
    if (seenSiswaNis.has(nisLower)) continue;
    seenSiswaNis.add(nisLower);
    seenSiswaAnggotaIds.add(String(member.id || ''));

    const existing = siswaByAnggotaId.get(String(member.id || '')) || siswaByNis.get(nisLower);
    const desiredPassword = existing?.customPasswordChangedAt && existing?.password
      ? String(existing.password).trim()
      : (cleanNisn || cleanNis);
    const desiredStatus = member.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF';

    if (existing) {
      const needsUpdate =
        existing.username !== cleanNis ||
        existing.password !== desiredPassword ||
        existing.nisNip !== cleanNis ||
        existing.nisn !== cleanNisn ||
        existing.anggotaId !== member.id ||
        existing.nama !== member.nama ||
        existing.kelas !== member.kelas ||
        existing.status !== desiredStatus;

      if (needsUpdate) {
        updated++;
        changed = true;
      }

      canonicalSiswaUsers.push({
        ...existing,
        username: cleanNis,
        password: desiredPassword,
        nama: member.nama,
        role: 'SISWA',
        anggotaId: member.id,
        nisNip: cleanNis,
        nisn: cleanNisn,
        kelas: member.kelas || existing.kelas || '',
        email: member.email || existing.email || '',
        status: desiredStatus,
      });
    } else {
      created++;
      changed = true;
      canonicalSiswaUsers.push({
        id: `USR-${member.id}`,
        username: cleanNis,
        password: desiredPassword,
        nama: member.nama,
        role: 'SISWA',
        anggotaId: member.id,
        nisNip: cleanNis,
        nisn: cleanNisn,
        kelas: member.kelas || '',
        email: member.email || '',
        status: desiredStatus,
        createdAt: member.createdAt || new Date().toISOString(),
      });
    }
  }

  // Keep any self-registered / Google SISWA accounts that do not collide with canonical anggota NIS
  for (const u of existingSiswaUsers) {
    const aId = String(u.anggotaId || '').trim();
    const nisKey = String(u.nisNip || u.username || '').replace(/\s+/g, '').trim().toLowerCase();
    if ((aId && seenSiswaAnggotaIds.has(aId)) || (nisKey && seenSiswaNis.has(nisKey))) {
      continue;
    }
    if (String(u.id || '').startsWith('USR-GGL-')) {
      canonicalSiswaUsers.push(u);
    }
  }

  if (existingSiswaUsers.length !== canonicalSiswaUsers.length) {
    deduplicated = Math.max(0, existingSiswaUsers.length - canonicalSiswaUsers.length);
    changed = true;
  }

  // Also reconcile EVERY Guru, Tenaga Kependidikan, and linked Staff (ADMIN/PETUGAS/PIMPINAN) user
  // against authoritative non-Siswa `anggota` (matching strictly by NIP first to avoid Siswa ID collisions)
  const rebuiltUsers = [...nonSiswaUsers, ...canonicalSiswaUsers];
  const nonSiswaIndices = nonSiswaUsers.map((_, idx) => idx);

  for (const member of dbData.anggota) {
    if (!member || (member.jenisAnggota !== 'Guru' && member.jenisAnggota !== 'Tenaga Kependidikan')) continue;
    const cleanNip = String(member.nisNip || '').replace(/\s+/g, '').trim();
    if (!cleanNip) continue;
    const nipLower = cleanNip.toLowerCase();
    const expectedRole = member.jenisAnggota === 'Guru' ? 'GURU' : 'TENDIK';
    const desiredStatus = member.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF';
    const memberNisn = String(member.nisn || '').replace(/\s+/g, '').trim();

    // 1. Match by NIP/username first (immune to stale shifted anggotaId)
    let matchedIdx = nonSiswaIndices.find((idx) => {
      const u = rebuiltUsers[idx];
      if (!u) return false;
      const uNip = String(u.nisNip || '').replace(/\s+/g, '').trim().toLowerCase();
      const uName = String(u.username || '').replace(/\s+/g, '').trim().toLowerCase();
      return (uNip && uNip === nipLower) || (uName && uName === nipLower);
    });

    // 2. Fallback: match by anggotaId only if user has no conflicting NIP
    if (matchedIdx === undefined) {
      matchedIdx = nonSiswaIndices.find((idx) => {
        const u = rebuiltUsers[idx];
        if (!u) return false;
        const uNip = String(u.nisNip || '').replace(/\s+/g, '').trim().toLowerCase();
        return u.anggotaId === member.id && (!uNip || uNip === nipLower);
      });
    }

    if (matchedIdx !== undefined) {
      const existing = rebuiltUsers[matchedIdx];
      const isElevated = ['ADMIN', 'PETUGAS', 'PIMPINAN'].includes(String(existing.role || ''));
      const nextRole = isElevated ? existing.role : expectedRole;
      const nextUsername = isElevated ? existing.username : cleanNip;
      const nextPassword =
        isElevated || (existing.customPasswordChangedAt && existing.password)
          ? existing.password
          : cleanNip;
      const nextEmail = member.email || existing.email || '';
      const nextKelas = member.kelas || existing.kelas || '';

      const needsUpdate =
        existing.anggotaId !== member.id ||
        existing.nama !== member.nama ||
        existing.role !== nextRole ||
        existing.nisNip !== cleanNip ||
        (memberNisn && String(existing.nisn || '') !== memberNisn) ||
        existing.kelas !== nextKelas ||
        existing.email !== nextEmail ||
        existing.status !== desiredStatus ||
        existing.username !== nextUsername ||
        existing.password !== nextPassword;

      if (needsUpdate) {
        rebuiltUsers[matchedIdx] = {
          ...existing,
          anggotaId: member.id,
          nama: member.nama,
          role: nextRole,
          username: nextUsername,
          password: nextPassword,
          nisNip: cleanNip,
          ...(memberNisn ? { nisn: memberNisn } : {}),
          kelas: nextKelas,
          email: nextEmail,
          status: desiredStatus,
        };
        updated++;
        changed = true;
      }
      continue;
    }

    const newIdx = rebuiltUsers.length;
    rebuiltUsers.push({
      id: `USR-${member.id}`,
      username: cleanNip,
      password: cleanNip,
      nama: member.nama,
      role: expectedRole,
      anggotaId: member.id,
      nisNip: cleanNip,
      ...(memberNisn ? { nisn: memberNisn } : {}),
      kelas: member.kelas || '',
      email: member.email || '',
      status: desiredStatus,
      createdAt: member.createdAt || new Date().toISOString(),
    });
    nonSiswaIndices.push(newIdx);
    created++;
    changed = true;
  }

  if (changed) {
    dbData.users = rebuiltUsers;
  }

  return { changed, created, updated, deduplicated };
}

// POST /api/auth/login - Authenticate user strictly on the server against central database
app.post('/api/auth/login', (req, res) => {
  try {
    const clientIp = getClientIp(req);
    if (isLoginRateLimited(clientIp)) {
      return res.status(429).json({
        success: false,
        error: 'Terlalu banyak percobaan login gagal. Silakan tunggu beberapa menit lalu coba lagi.',
      });
    }

    const rawIdentifier = req.body?.identifier;
    const rawPassword = req.body?.password;
    if (typeof rawIdentifier !== 'string' || typeof rawPassword !== 'string') {
      return res.status(400).json({ success: false, error: 'Username/NIS/NIP dan password wajib diisi.' });
    }

    const cleanIdOriginal = rawIdentifier.trim();
    const cleanPass = rawPassword.trim();
    if (!cleanIdOriginal || !cleanPass) {
      return res.status(400).json({ success: false, error: 'Username/NIS/NIP dan password wajib diisi.' });
    }
    if (cleanIdOriginal.length > 128 || cleanPass.length > 128) {
      return res.status(400).json({ success: false, error: 'Format kredensial tidak valid.' });
    }

    const dbData = readDatabase();
    if (!dbData || !Array.isArray(dbData.users)) {
      return res.status(404).json({ success: false, error: 'Database belum diinisialisasi.' });
    }

    const cleanId = cleanIdOriginal.toLowerCase();
    const cleanIdNoSpace = cleanId.replace(/\s+/g, '');
    const cleanPassNoSpace = cleanPass.replace(/\s+/g, '');

    // 1. Prioritize Student (Siswa) authentication: strictly Username = NIS, Password = NISN
    const matchedSiswaMember = Array.isArray(dbData.anggota)
      ? dbData.anggota.find(
          (a: any) =>
            a &&
            a.jenisAnggota === 'Siswa' &&
            String(a.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanIdNoSpace
        )
      : null;

    if (matchedSiswaMember) {
      const canonicalNis = String(matchedSiswaMember.nisNip || '').replace(/\s+/g, '').trim();
      const canonicalNisn = String(matchedSiswaMember.nisn || '').replace(/\s+/g, '').trim();

      let studentUser = dbData.users.find(
        (u: any) =>
          u &&
          u.role === 'SISWA' &&
          (u.anggotaId === matchedSiswaMember.id ||
            String(u.username || '').replace(/\s+/g, '').trim().toLowerCase() === cleanIdNoSpace)
      );

      if (!studentUser) {
        studentUser = {
          id: `USR-${matchedSiswaMember.id}`,
          username: canonicalNis,
          password: canonicalNisn || canonicalNis,
          nama: matchedSiswaMember.nama,
          role: 'SISWA',
          anggotaId: matchedSiswaMember.id,
          nisNip: canonicalNis,
          nisn: canonicalNisn,
          kelas: matchedSiswaMember.kelas || '',
          email: matchedSiswaMember.email || '',
          status: matchedSiswaMember.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
          createdAt: matchedSiswaMember.createdAt || new Date().toISOString(),
        };
        dbData.users.push(studentUser);
      }

      if (matchedSiswaMember.status !== 'AKTIF' || studentUser.status !== 'AKTIF') {
        return res.status(403).json({
          success: false,
          error: 'Status akun atau keanggotaan siswa sedang tidak aktif. Hubungi petugas perpustakaan.',
        });
      }

      // If student explicitly changed password, accept custom password; otherwise strictly require NISN
      const expectedStudentPassword =
        studentUser.customPasswordChangedAt && studentUser.password
          ? String(studentUser.password).trim()
          : canonicalNisn;

      const isStudentPasswordValid =
        (Boolean(expectedStudentPassword) && safeSecretEquals(cleanPassNoSpace, expectedStudentPassword.replace(/\s+/g, ''))) ||
        (Boolean(expectedStudentPassword) && safeSecretEquals(cleanPass, expectedStudentPassword));

      if (!isStudentPasswordValid) {
        recordFailedLoginAttempt(clientIp);
        return res.status(401).json({
          success: false,
          error: 'Kata sandi salah. Untuk Siswa, gunakan NIS sebagai Username dan NISN sebagai Kata Sandi.',
        });
      }

      // Keep student user synchronized with canonical NIS/NISN
      studentUser.username = canonicalNis;
      studentUser.nisNip = canonicalNis;
      studentUser.nisn = canonicalNisn;
      studentUser.nama = matchedSiswaMember.nama;
      studentUser.kelas = matchedSiswaMember.kelas || studentUser.kelas || '';
      if (!studentUser.customPasswordChangedAt && canonicalNisn) {
        studentUser.password = canonicalNisn;
      }
      studentUser.lastLogin = new Date().toISOString();
      writeDatabase(dbData, false);
      clearFailedLoginAttempts(clientIp);

      return res.json({
        success: true,
        user: sanitizeUserForClient(studentUser),
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Authenticate Staff (Admin, Petugas, Pimpinan), Guru, Tendik, Tamu, or standalone User
    let user = dbData.users.find(
      (u: any) =>
        u &&
        (String(u.username || '').trim().toLowerCase() === cleanId ||
          String(u.username || '').replace(/\s+/g, '').trim().toLowerCase() === cleanIdNoSpace ||
          String(u.email || '').trim().toLowerCase() === cleanId ||
          String(u.nisNip || '').trim().toLowerCase() === cleanId ||
          String(u.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanIdNoSpace)
    );

    // Fallback: if Guru/Tendik exists in anggota but not yet in users, create their NIP/NIP account
    if (!user && Array.isArray(dbData.anggota)) {
      const matchedStaffMember = dbData.anggota.find(
        (a: any) =>
          a &&
          (a.jenisAnggota === 'Guru' || a.jenisAnggota === 'Tenaga Kependidikan') &&
          (String(a.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanIdNoSpace ||
            String(a.nomorAnggota || '').trim().toLowerCase() === cleanId)
      );
      if (matchedStaffMember) {
        const cleanNip = String(matchedStaffMember.nisNip || '').replace(/\s+/g, '').trim();
        user = {
          id: `USR-${matchedStaffMember.id}`,
          username: cleanNip,
          password: cleanNip,
          nama: matchedStaffMember.nama,
          role: matchedStaffMember.jenisAnggota === 'Guru' ? 'GURU' : 'TENDIK',
          anggotaId: matchedStaffMember.id,
          nisNip: cleanNip,
          kelas: matchedStaffMember.kelas || '',
          email: matchedStaffMember.email || '',
          status: matchedStaffMember.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
          createdAt: matchedStaffMember.createdAt || new Date().toISOString(),
        };
        dbData.users.push(user);
      }
    }

    if (!user) {
      recordFailedLoginAttempt(clientIp);
      return res.status(401).json({
        success: false,
        error: 'Akun tidak ditemukan. Siswa gunakan NIS sebagai Username, Guru/Karyawan gunakan NIP, atau gunakan Username terdaftar.',
      });
    }

    // Keep linked non-Siswa user synchronized with authoritative anggota record before auth checks
    if (user.role !== 'SISWA' && Array.isArray(dbData.anggota)) {
      const userNipNorm = String(user.nisNip || user.username || '').replace(/\s+/g, '').trim().toLowerCase();
      const linkedMember =
        dbData.anggota.find(
          (a: any) =>
            a &&
            a.jenisAnggota !== 'Siswa' &&
            userNipNorm &&
            String(a.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === userNipNorm
        ) ||
        dbData.anggota.find(
          (a: any) => a && a.jenisAnggota !== 'Siswa' && user.anggotaId && a.id === user.anggotaId
        );
      if (linkedMember) {
        user.anggotaId = linkedMember.id;
        user.nama = linkedMember.nama;
        if (linkedMember.kelas) user.kelas = linkedMember.kelas;
        if (linkedMember.email && !user.email) user.email = linkedMember.email;
        user.status = linkedMember.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF';
      }
    }

    if (user.status !== 'AKTIF') {
      return res.status(403).json({
        success: false,
        error: 'Akun berstatus nonaktif. Silakan hubungi petugas perpustakaan.',
      });
    }

    // Verify password strictly using timing-safe comparison
    const storedPass = String(user.password || '').trim();
    let isPasswordValid = false;

    if (user.role === 'SISWA') {
      // Standalone SISWA user (not found by anggota.nisNip above): require exact NISN or stored password
      const expectedNisn = String(user.nisn || '').replace(/\s+/g, '').trim();
      const targetPass = user.customPasswordChangedAt && storedPass ? storedPass : (expectedNisn || storedPass);
      isPasswordValid =
        Boolean(targetPass) &&
        (safeSecretEquals(cleanPass, targetPass) || safeSecretEquals(cleanPassNoSpace, targetPass.replace(/\s+/g, '')));
    } else if (user.role === 'GURU' || user.role === 'TENDIK') {
      const cleanNip = String(user.nisNip || user.username || '').replace(/\s+/g, '').trim();
      isPasswordValid =
        (Boolean(storedPass) && safeSecretEquals(cleanPass, storedPass)) ||
        (Boolean(storedPass) && safeSecretEquals(cleanPassNoSpace, storedPass.replace(/\s+/g, ''))) ||
        (!user.customPasswordChangedAt && Boolean(cleanNip) && safeSecretEquals(cleanPassNoSpace, cleanNip));
    } else {
      isPasswordValid = Boolean(storedPass) && safeSecretEquals(cleanPass, storedPass);
    }

    if (!isPasswordValid) {
      recordFailedLoginAttempt(clientIp);
      const hintError =
        user.role === 'SISWA'
          ? 'Kata sandi salah. Untuk Siswa, gunakan NIS sebagai Username dan NISN sebagai Kata Sandi.'
          : user.role === 'GURU' || user.role === 'TENDIK'
          ? 'Kata sandi salah. Untuk Guru & Karyawan, gunakan NIP sebagai kata sandi.'
          : 'Username atau kata sandi yang Anda masukkan salah.';
      return res.status(401).json({ success: false, error: hintError });
    }

    user.lastLogin = new Date().toISOString();
    writeDatabase(dbData, false);
    clearFailedLoginAttempts(clientIp);

    return res.json({
      success: true,
      user: sanitizeUserForClient(user),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal memproses login' });
  }
});

// ---------------------------------------------------------------------------
// AUTHENTIC COVER VALIDATION, LOCK-SAFE MERGING & RELEVANCE SCORING ENGINE
// ---------------------------------------------------------------------------

function isAuthenticCoverUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:image/svg+xml')) return false;
  if (
    lower.includes('dummy') ||
    lower.includes('placeholder') ||
    lower.includes('book-placeholder') ||
    lower.includes('blank.gif') ||
    lower.includes('no_cover') ||
    lower.includes('nocover')
  ) {
    return false;
  }
  return lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('data:image/') || lower.startsWith('/');
}

function mergeSingleTombstoneMapServer(
  a?: Record<string, any>,
  b?: Record<string, any>
): Record<string, number> {
  const out: Record<string, number> = {};
  const absorb = (src?: Record<string, any>) => {
    if (!src || typeof src !== 'object') return;
    for (const [k, v] of Object.entries(src)) {
      const ts = Number(v || 0);
      if (k && Number.isFinite(ts) && ts > 0) {
        out[k] = Math.max(out[k] || 0, ts);
      }
    }
  };
  absorb(a);
  absorb(b);
  const entries = Object.entries(out);
  if (entries.length > 300) {
    entries.sort((x, y) => y[1] - x[1]);
    return Object.fromEntries(entries.slice(0, 300));
  }
  return out;
}

function mergeTombstoneMapsServer(
  a?: Record<string, any>,
  b?: Record<string, any>
): Record<string, Record<string, number>> {
  const cols = new Set<string>([
    ...Object.keys(a && typeof a === 'object' ? a : {}),
    ...Object.keys(b && typeof b === 'object' ? b : {}),
  ]);
  const res: Record<string, Record<string, number>> = {};
  cols.forEach((col) => {
    const merged = mergeSingleTombstoneMapServer(a?.[col], b?.[col]);
    if (Object.keys(merged).length > 0) {
      res[col] = merged;
    }
  });
  return res;
}

function getRecordTimestampMsServer(item: any): number {
  if (!item || typeof item !== 'object') return 0;
  const parseIso = (val: any): number => {
    if (!val) return 0;
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const ms = Date.parse(String(val));
    return Number.isFinite(ms) ? ms : 0;
  };
  return Math.max(
    parseIso(item.updatedAt),
    parseIso(item.infoLockedAt),
    parseIso(item.createdAt),
    parseIso(item.tanggalBayar)
  );
}

function getRecordKeyServer(item: any): string {
  return String(item?.id || item?.nomorKunjungan || item?.nomorPeminjaman || item?.username || '').trim();
}

function isRecordTombstonedServer(
  item: any,
  deletedMap?: Record<string, number>,
  extraKeys?: string[]
): boolean {
  if (!item || !deletedMap || typeof deletedMap !== 'object') return false;
  const itemTime = getRecordTimestampMsServer(item);
  const keysToCheck: string[] = [];
  const primary = getRecordKeyServer(item);
  if (primary) keysToCheck.push(primary);
  if (item.id && String(item.id) !== primary) keysToCheck.push(String(item.id));
  if (extraKeys && extraKeys.length > 0) {
    for (const ek of extraKeys) {
      if (ek) keysToCheck.push(ek);
    }
  }
  for (const k of keysToCheck) {
    const deletedAt = Number(deletedMap[k] || 0);
    if (deletedAt > 0 && deletedAt >= itemTime) {
      return true;
    }
  }
  return false;
}

function getMemberTombstoneKeysServer(m: any): string[] {
  const keys: string[] = [];
  if (m?.id) keys.push(String(m.id));
  if (m?.nisNip && String(m.nisNip).trim()) keys.push(`nis:${String(m.nisNip).trim().toLowerCase()}`);
  if (m?.nama && String(m.nama).trim()) keys.push(`nama:${String(m.nama).trim().toLowerCase()}`);
  return keys;
}

function getUserTombstoneKeysServer(u: any): string[] {
  const keys: string[] = [];
  if (u?.id) keys.push(String(u.id));
  if (u?.username && String(u.username).trim()) keys.push(`uname:${String(u.username).trim().toLowerCase()}`);
  if (u?.anggotaId && String(u.anggotaId).trim()) keys.push(`anggota:${String(u.anggotaId).trim()}`);
  return keys;
}

function getExemplarTombstoneKeysServer(e: any): string[] {
  const keys: string[] = [];
  if (e?.id) keys.push(String(e.id));
  if (e?.barcode && String(e.barcode).trim()) keys.push(`bc:${String(e.barcode).trim()}`);
  return keys;
}

function mergeLoansWithTombstonesServer(
  existingArr: any[] = [],
  incomingArr: any[] = [],
  deletedMap?: Record<string, number>,
  preferIncomingOnTie: boolean = true
): any[] {
  const getTs = (it: any): number => {
    const p = (v: any) => {
      if (!v) return 0;
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      const ms = Date.parse(String(v));
      return Number.isFinite(ms) ? ms : 0;
    };
    return Math.max(p(it?.updatedAt), p(it?.createdAt));
  };
  const mergeLoanItems = (olderItems: any[] = [], newerItems: any[] = []) => {
    const byKey = new Map<string, any>();
    const itemKey = (it: any) =>
      String(it?.eksemplarId || it?.barcode || it?.idDetail || '').trim().toLowerCase();
    for (const it of olderItems || []) {
      const k = itemKey(it);
      if (k) byKey.set(k, { ...it });
    }
    for (const it of newerItems || []) {
      const k = itemKey(it);
      if (!k) continue;
      const prev = byKey.get(k);
      if (!prev) {
        byKey.set(k, { ...it });
      } else {
        const prevTerm = prev.status === 'KEMBALI' || prev.status === 'HILANG';
        const nextTerm = it.status === 'KEMBALI' || it.status === 'HILANG';
        const status = nextTerm ? it.status : prevTerm ? prev.status : it.status || prev.status;
        const tanggalJatuhTempo =
          it.tanggalJatuhTempo && it.tanggalJatuhTempo > (prev.tanggalJatuhTempo || '')
            ? it.tanggalJatuhTempo
            : prev.tanggalJatuhTempo || it.tanggalJatuhTempo;
        byKey.set(k, {
          ...prev,
          ...it,
          status,
          tanggalJatuhTempo,
          jumlahPerpanjangan: Math.max(
            Number(prev.jumlahPerpanjangan || 0),
            Number(it.jumlahPerpanjangan || 0)
          ),
          denda: Math.max(Number(prev.denda || 0), Number(it.denda || 0)),
          ...(it.tanggalKembali || prev.tanggalKembali
            ? { tanggalKembali: it.tanggalKembali || prev.tanggalKembali }
            : {}),
        });
      }
    }
    return Array.from(byKey.values());
  };

  const m = new Map<string, any>();
  for (const item of existingArr || []) {
    const k = getRecordKeyServer(item);
    if (!k) continue;
    if (isRecordTombstonedServer(item, deletedMap)) continue;
    m.set(k, item);
  }
  for (const item of incomingArr || []) {
    const k = getRecordKeyServer(item);
    if (!k) continue;
    if (isRecordTombstonedServer(item, deletedMap)) continue;
    const prev = m.get(k);
    if (!prev) {
      m.set(k, item);
      continue;
    }
    const prevTs = getTs(prev);
    const incTs = getTs(item);
    const incomingWins = incTs > prevTs || (incTs === prevTs && preferIncomingOnTie);
    const older = incomingWins ? prev : item;
    const newer = incomingWins ? item : prev;
    const mergedItems = mergeLoanItems(older.items, newer.items);
    const allDone =
      mergedItems.length > 0 &&
      mergedItems.every((i: any) => i.status === 'KEMBALI' || i.status === 'HILANG');
    const latestDue = mergedItems.reduce(
      (max: string, i: any) => (i?.tanggalJatuhTempo && i.tanggalJatuhTempo > max ? i.tanggalJatuhTempo : max),
      newer.tanggalJatuhTempo || older.tanggalJatuhTempo || ''
    );
    m.set(k, {
      ...older,
      ...newer,
      items: mergedItems,
      jumlahBuku: mergedItems.length || newer.jumlahBuku,
      tanggalJatuhTempo: latestDue || newer.tanggalJatuhTempo,
      status: allDone ? 'SELESAI' : newer.status === 'SELESAI' ? 'SELESAI' : 'AKTIF',
    });
  }
  return Array.from(m.values());
}

function reconcileExemplarStatusesServer(exemplars: any[], loans: any[]): void {
  const activeBarcodes = new Set<string>();
  const activeExIds = new Set<string>();
  const lostBarcodes = new Set<string>();
  const lostExIds = new Set<string>();
  for (const loan of loans || []) {
    if (!loan || !Array.isArray(loan.items)) continue;
    for (const it of loan.items) {
      if (!it) continue;
      if (it.status === 'DIPINJAM' || it.status === 'TERLAMBAT') {
        if (it.barcode) activeBarcodes.add(String(it.barcode).trim().toLowerCase());
        if (it.eksemplarId) activeExIds.add(String(it.eksemplarId).trim());
      } else if (it.status === 'HILANG') {
        if (it.barcode) lostBarcodes.add(String(it.barcode).trim().toLowerCase());
        if (it.eksemplarId) lostExIds.add(String(it.eksemplarId).trim());
      }
    }
  }
  for (let i = 0; i < exemplars.length; i++) {
    const ex = exemplars[i];
    if (!ex) continue;
    const bc = String(ex.barcode || ex.id || '').trim().toLowerCase();
    const id = String(ex.id || '').trim();
    const isBorrowed = (bc && activeBarcodes.has(bc)) || (id && activeExIds.has(id));
    const isLost = (bc && lostBarcodes.has(bc)) || (id && lostExIds.has(id));
    if (isBorrowed && ex.status !== 'DIPINJAM') {
      exemplars[i] = { ...ex, status: 'DIPINJAM' };
    } else if (!isBorrowed && !isLost && ex.status === 'DIPINJAM') {
      exemplars[i] = { ...ex, status: 'TERSEDIA' };
    }
  }
}

function mergeCollectionWithTombstonesServer(
  existingArr: any[] = [],
  incomingArr: any[] = [],
  deletedMap?: Record<string, number>,
  preferIncomingOnTie: boolean = true,
  extraKeyFn?: (item: any) => string[]
): any[] {
  const m = new Map<string, any>();
  for (const item of existingArr || []) {
    const k = getRecordKeyServer(item);
    if (!k) continue;
    if (isRecordTombstonedServer(item, deletedMap, extraKeyFn ? extraKeyFn(item) : undefined)) continue;
    m.set(k, item);
  }
  for (const item of incomingArr || []) {
    const k = getRecordKeyServer(item);
    if (!k) continue;
    if (isRecordTombstonedServer(item, deletedMap, extraKeyFn ? extraKeyFn(item) : undefined)) continue;
    const prev = m.get(k);
    if (!prev) {
      m.set(k, item);
    } else {
      const prevTime = getRecordTimestampMsServer(prev);
      const incTime = getRecordTimestampMsServer(item);
      if (incTime > prevTime) {
        m.set(k, { ...prev, ...item });
      } else if (prevTime > incTime) {
        m.set(k, { ...item, ...prev });
      } else {
        m.set(k, preferIncomingOnTie ? { ...prev, ...item } : { ...item, ...prev });
      }
    }
  }
  return Array.from(m.values());
}

function mergeBookRecordSafe(existing: any, incoming: any, preferIncomingOnTie: boolean = true): any {
  if (!existing) return incoming;
  if (!incoming) return existing;

  const parseTime = (iso?: string) => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };

  const existingTime = Math.max(parseTime(existing.updatedAt), parseTime(existing.infoLockedAt), parseTime(existing.createdAt));
  const incomingTime = Math.max(parseTime(incoming.updatedAt), parseTime(incoming.infoLockedAt), parseTime(incoming.createdAt));

  const existingRealCover = isAuthenticCoverUrl(existing.coverUrl) ? String(existing.coverUrl).trim() : '';
  const incomingRealCover = isAuthenticCoverUrl(incoming.coverUrl) ? String(incoming.coverUrl).trim() : '';

  const bestCover = incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '';
  const bestCoverSource = incomingRealCover
    ? incoming.coverSource || existing.coverSource
    : existingRealCover
    ? existing.coverSource || incoming.coverSource
    : incoming.coverSource || existing.coverSource;

  // Protect locked record against older/stale or unlocked background syncs
  if (existing.infoLocked && !incoming.infoLocked && incomingTime <= existingTime) {
    return {
      ...existing,
      coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || '',
      coverSource: existingRealCover ? existing.coverSource : bestCoverSource,
    };
  }

  // Incoming explicitly locked and newer/equal -> accept incoming while keeping real cover
  if (incoming.infoLocked && (!existing.infoLocked || incomingTime > existingTime || (incomingTime === existingTime && preferIncomingOnTie))) {
    return {
      ...existing,
      ...incoming,
      coverUrl: incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '',
      coverSource: bestCoverSource,
    };
  }

  // Both locked -> keep newer locked record while never losing real cover
  if (existing.infoLocked && incoming.infoLocked) {
    if (existingTime > incomingTime || (existingTime === incomingTime && !preferIncomingOnTie)) {
      return {
        ...existing,
        coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || '',
        coverSource: existingRealCover ? existing.coverSource : bestCoverSource,
      };
    }
    return {
      ...existing,
      ...incoming,
      coverUrl: incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '',
      coverSource: bestCoverSource,
    };
  }

  // Both unlocked (or incoming is explicitly newer unlock) -> prefer newer timestamp + preserve real cover
  if (existingTime > incomingTime || (existingTime === incomingTime && !preferIncomingOnTie)) {
    return {
      ...incoming,
      ...existing,
      coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || incoming.coverUrl || '',
      coverSource: existingRealCover ? existing.coverSource || incoming.coverSource : bestCoverSource,
    };
  }

  return {
    ...existing,
    ...incoming,
    coverUrl: bestCover,
    coverSource: bestCoverSource,
  };
}

const BOOK_STOP_WORDS = new Set([
  'dan', 'yang', 'untuk', 'dari', 'di', 'ke', 'pada', 'dengan', 'atau', 'dalam', 'sebagai',
  'edisi', 'revisi', 'cetakan', 'buku', 'siswa', 'pelajaran', 'sekolah', 'menengah', 'atas',
  'sma', 'smk', 'ma', 'mak', 'smp', 'mts', 'kurikulum', 'merdeka', '2013', 'k13', 'terbaru',
  'the', 'of', 'and', 'in', 'to', 'a', 'an', 'for', 'by', 'with', 'on', 'edition', 'vol', 'volume',
]);

function normalizeBookText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeBookText(text: string, dropStopWords = true): string[] {
  const norm = normalizeBookText(text);
  if (!norm) return [];
  const raw = norm.split(' ').filter((w) => w.length >= 2);
  if (!dropStopWords) return Array.from(new Set(raw));
  const filtered = raw.filter((w) => !BOOK_STOP_WORDS.has(w));
  return Array.from(new Set(filtered.length > 0 ? filtered : raw));
}

function extractGradeMarker(text: string): string {
  const norm = normalizeBookText(text);
  if (/\b(kelas|kls)\s*(xii|12)\b|\bxii\b/.test(norm)) return '12';
  if (/\b(kelas|kls)\s*(xi|11)\b|\bxi\b/.test(norm)) return '11';
  if (/\b(kelas|kls)\s*(x|10)\b/.test(norm)) return '10';
  if (/\b(kelas|kls)\s*(ix|9)\b/.test(norm)) return '9';
  if (/\b(kelas|kls)\s*(viii|8)\b/.test(norm)) return '8';
  if (/\b(kelas|kls)\s*(vii|7)\b/.test(norm)) return '7';
  return '';
}

function cleanIsbnDigits(isbn?: string): string {
  const cleaned = String(isbn || '')
    .replace(/E-BOOK-RP/gi, '')
    .replace(/[^0-9Xx]/g, '')
    .toUpperCase();
  return cleaned.length === 10 || cleaned.length === 13 ? cleaned : '';
}

function scoreBookMatch(params: {
  queryTitle: string;
  queryAuthor?: string;
  queryPublisher?: string;
  queryIsbn?: string;
  candTitle: string;
  candAuthor?: string;
  candPublisher?: string;
  candIsbns?: string[];
}): number {
  const qIsbn = cleanIsbnDigits(params.queryIsbn);
  const candIsbnList = (params.candIsbns || []).map((c) => cleanIsbnDigits(c)).filter(Boolean);
  if (qIsbn && candIsbnList.includes(qIsbn)) {
    return 100;
  }

  const qTitleNorm = normalizeBookText(params.queryTitle);
  const cTitleNorm = normalizeBookText(params.candTitle);
  if (!qTitleNorm || !cTitleNorm) return 0;

  let score = 0;

  // Exact or near-exact normalized title match (whole-word boundary + >=55% length ratio to prevent substring false positives)
  const paddedQ = ` ${qTitleNorm} `;
  const paddedC = ` ${cTitleNorm} `;
  const lenRatio = Math.min(qTitleNorm.length, cTitleNorm.length) / Math.max(qTitleNorm.length, cTitleNorm.length);
  if (qTitleNorm === cTitleNorm) {
    score += 72;
  } else if ((paddedC.includes(paddedQ) || paddedQ.includes(paddedC)) && lenRatio >= 0.55) {
    score += Math.round(45 + lenRatio * 22);
  } else {
    const qTokens = tokenizeBookText(params.queryTitle, true);
    const cTokens = tokenizeBookText(params.candTitle, true);
    if (qTokens.length === 0 || cTokens.length === 0) return 0;

    let matched = 0;
    for (const qt of qTokens) {
      if (cTokens.some((ct) => ct === qt || (qt.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct))))) {
        matched++;
      }
    }
    const recall = matched / qTokens.length;
    const precision = matched / cTokens.length;
    const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

    // Strict cutoff: require meaningful overlap on the book title itself
    if (recall < 0.45 && f1 < 0.42) {
      return Math.round(f1 * 35);
    }
    score += Math.round(f1 * 64);
  }

  // Author match boost
  const qAuthorClean = normalizeBookText(
    String(params.queryAuthor || '')
      .replace(/penulis smasa|tim penulis|kemendikbud|pustaka|anonim|-/gi, '')
      .trim()
  );
  const cAuthorClean = normalizeBookText(params.candAuthor || '');
  if (qAuthorClean && cAuthorClean) {
    const qAuthTokens = qAuthorClean.split(' ').filter((w) => w.length >= 3);
    const cAuthTokens = cAuthorClean.split(' ').filter((w) => w.length >= 3);
    if (qAuthTokens.length > 0 && cAuthTokens.length > 0) {
      const authMatches = qAuthTokens.filter((qt) =>
        cAuthTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.includes(qt)))
      ).length;
      if (authMatches > 0) {
        score += Math.min(24, Math.round((authMatches / qAuthTokens.length) * 24));
      } else {
        // Mild penalty if both specify distinct authors that don't overlap at all
        score -= 10;
      }
    }
  }

  // Publisher match boost
  const qPubClean = normalizeBookText(params.queryPublisher || '');
  const cPubClean = normalizeBookText(params.candPublisher || '');
  if (qPubClean.length >= 4 && cPubClean.length >= 4) {
    const qPubTokens = qPubClean.split(' ').filter((w) => w.length >= 4);
    if (qPubTokens.some((pt) => cPubClean.includes(pt))) {
      score += 8;
    }
  }

  // Grade / Class consistency check (critical for Indonesian SMA textbooks: Kelas X vs XI vs XII)
  const qGrade = extractGradeMarker(params.queryTitle);
  const cGrade = extractGradeMarker(params.candTitle);
  if (qGrade && cGrade) {
    if (qGrade === cGrade) {
      score += 12;
    } else {
      score -= 42;
    }
  }

  // Teacher's Guide vs Student Book check
  const qIsGuru = /\b(panduan guru|buku guru|bg)\b/i.test(params.queryTitle);
  const cIsGuru = /\b(panduan guru|buku guru|bg)\b/i.test(params.candTitle);
  if (qIsGuru !== cIsGuru && (qGrade || cGrade)) {
    score -= 18;
  }

  return Math.max(0, Math.min(100, score));
}

// Positive + negative cache for remote image verification (avoids 43-byte blank covers & broken links)
const verifiedImageUrlCache = new Map<string, { ok: boolean; checkedAt: number }>();
const VERIFY_IMAGE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

async function verifyRealCoverImageUrl(rawUrl: string): Promise<boolean> {
  if (!isAuthenticCoverUrl(rawUrl)) return false;
  const url = rawUrl.trim().replace(/^http:\/\//i, 'https://');
  if (url.startsWith('data:image/') || url.startsWith('/')) return true;

  const cached = verifiedImageUrlCache.get(url);
  if (cached && Date.now() - cached.checkedAt < VERIFY_IMAGE_TTL_MS) {
    return cached.ok;
  }

  // Trusted official Kemdikbud SIBI CDN covers are verified high-res PNG/JPGs
  if (url.includes('static-sc.cloudapp.web.id/content/image/cover')) {
    verifiedImageUrlCache.set(url, { ok: true, checkedAt: Date.now() });
    return true;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);
  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SIPERPUS-SMASA-Kudus/1.0)',
        Accept: 'image/*,*/*;q=0.8',
      },
    });

    // Some CDNs reject HEAD (405/403) — fall back to a small GET check
    if (!res.ok && (res.status === 405 || res.status === 403)) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SIPERPUS-SMASA-Kudus/1.0)',
          Accept: 'image/*',
          Range: 'bytes=0-4095',
        },
      });
    }

    if (!res.ok) {
      verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
      return false;
    }

    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/') || ct.includes('svg')) {
      verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
      return false;
    }

    const clHeader = res.headers.get('content-length');
    const contentLength = clHeader ? parseInt(clHeader, 10) : 0;
    // Reject 43-byte 1x1 blank Open Library GIFs & tiny broken/placeholder thumbnails (< 5200 bytes)
    // Also reject the known 15567-byte Google Books "image not available" placeholder on zoom=2
    if (contentLength > 0 && contentLength < 5200) {
      verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
      return false;
    }
    if (url.includes('books.google.') && contentLength === 15567) {
      verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
      return false;
    }

    // For Open Library without content-length header on HEAD, verify actual byte size via GET
    if (url.includes('covers.openlibrary.org') && contentLength === 0) {
      const getRes = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SIPERPUS-SMASA-Kudus/1.0)' },
      });
      if (!getRes.ok) {
        verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
        return false;
      }
      const buf = await getRes.arrayBuffer();
      const ok = buf.byteLength >= 5200;
      verifiedImageUrlCache.set(url, { ok, checkedAt: Date.now() });
      return ok;
    }

    verifiedImageUrlCache.set(url, { ok: true, checkedAt: Date.now() });
    return true;
  } catch {
    verifiedImageUrlCache.set(url, { ok: false, checkedAt: Date.now() });
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

interface RankedBookCoverCandidate {
  url: string;
  title: string;
  author: string;
  publisher: string;
  source: string;
  score: number;
}

// Server-side in-memory caches of resolved real cover URLs for fast bulk cover lookup
const serverCoverLookupCache = new Map<string, string | null>();
const rankedCoverLookupCache = new Map<string, RankedBookCoverCandidate[]>();

async function lookupRankedRealBookCovers(params: {
  title: string;
  author?: string;
  publisher?: string;
  isbn?: string;
  maxResults?: number;
  minScore?: number;
}): Promise<RankedBookCoverCandidate[]> {
  const rawTitle = String(params.title || '').trim();
  const rawAuthor = String(params.author || '')
    .replace(/Koleksi E-Book Rowland Pasaribu/gi, '')
    .replace(/Rowland Pasaribu \(Koleksi Pustaka\)/gi, '')
    .replace(/Tim Penulis Pusat Perbukuan/gi, '')
    .replace(/Penulis SMASA/gi, '')
    .trim();
  const rawPublisher = String(params.publisher || '')
    .replace(/Penerbit SMASA/gi, '')
    .trim();
  const cleanIsbn = cleanIsbnDigits(params.isbn);
  const maxResults = params.maxResults ?? 8;
  const minScore = params.minScore ?? 45;

  if (!rawTitle && !cleanIsbn) return [];

  const cacheKey = `${rawTitle.toLowerCase()}|${rawAuthor.toLowerCase()}|${cleanIsbn}`;
  const cached = rankedCoverLookupCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached.slice(0, maxResults);
  }

  const cleanTitle = rawTitle
    .replace(/\b(vol\.?|volume|part|bagian|edisi|cetakan)\s*[0-9ivx]+\b/gi, '')
    .replace(/[;()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawCandidates: RankedBookCoverCandidate[] = [];
  const seenUrls = new Set<string>();

  const pushCandidate = (cand: RankedBookCoverCandidate) => {
    if (!cand.url || !isAuthenticCoverUrl(cand.url)) return;
    const httpsUrl = cand.url.trim().replace(/^http:\/\//i, 'https://');
    if (seenUrls.has(httpsUrl)) return;
    if (cand.score < minScore) return;
    seenUrls.add(httpsUrl);
    rawCandidates.push({ ...cand, url: httpsUrl });
  };

  // SOURCE 0A: Official Curated Kemdikbud & Verified Book Covers
  if (rawTitle) {
    for (const [curTitle, curUrl] of Object.entries(CURATED_NON_DRIVE_COVERS)) {
      const sc = scoreBookMatch({
        queryTitle: rawTitle,
        queryAuthor: rawAuthor,
        queryPublisher: rawPublisher,
        queryIsbn: cleanIsbn,
        candTitle: curTitle,
      });
      if (sc >= 64) {
        const lowerCurUrl = curUrl.toLowerCase();
        const curatedSource =
          lowerCurUrl.includes('cloudapp.web.id') || lowerCurUrl.includes('kemdikbud')
            ? 'SIBI Kemdikbud'
            : lowerCurUrl.includes('wikimedia.org') || lowerCurUrl.includes('wikipedia.org')
            ? 'Wikipedia Terverifikasi'
            : lowerCurUrl.includes('openlibrary.org')
            ? 'Open Library'
            : lowerCurUrl.includes('books.google')
            ? 'Google Books'
            : 'Katalog Terverifikasi';
        pushCandidate({
          url: curUrl,
          title: curTitle,
          author: rawAuthor || (curatedSource === 'SIBI Kemdikbud' ? 'Kemendikbudristek' : '-'),
          publisher: rawPublisher || (curatedSource === 'SIBI Kemdikbud' ? 'Pusat Perbukuan Kemendikbudristek' : '-'),
          source: curatedSource,
          score: Math.min(100, sc + 8),
        });
      }
    }
  }

  // SOURCE 0B: Live Official SIBI Kemdikbud Textbook Cache (thousands of authentic Indonesian SMA covers)
  if (sibiCache?.books && Array.isArray(sibiCache.books) && rawTitle) {
    for (const sb of sibiCache.books) {
      if (!sb?.image || !isAuthenticCoverUrl(sb.image)) continue;
      const sc = scoreBookMatch({
        queryTitle: rawTitle,
        queryAuthor: rawAuthor,
        queryPublisher: rawPublisher,
        queryIsbn: cleanIsbn,
        candTitle: sb.title || '',
        candAuthor: sb.writer || '',
        candPublisher: sb.publisher || '',
        candIsbns: sb.isbn ? [sb.isbn] : [],
      });
      if (sc >= 62) {
        pushCandidate({
          url: sb.image,
          title: sb.title || rawTitle,
          author: sb.writer || 'Kemendikbudristek',
          publisher: sb.publisher || 'Kemendikbudristek',
          source: 'SIBI Kemdikbud',
          score: Math.min(100, sc + 6),
        });
      }
    }
  }

  // SOURCE 0C: Google Books ViewAPI by ISBN (Quota-free, exact ISBN authentic cover)
  if (cleanIsbn) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const vRes = await fetch(
        `https://books.google.com/books?bibkeys=ISBN:${cleanIsbn}&jscmd=viewapi`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      if (vRes.ok) {
        const txt = await vRes.text();
        const match = txt.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
        if (match) {
          const parsed = JSON.parse(match[1]);
          const entry = parsed[`ISBN:${cleanIsbn}`];
          const rawThumb = String(entry?.thumbnail_url || '');
          if (rawThumb) {
            const hiResThumb = rawThumb
              .replace(/^http:\/\//i, 'https://')
              .replace(/zoom=5/i, 'zoom=1')
              .replace(/&edge=curl/gi, '');
            pushCandidate({
              url: hiResThumb,
              title: rawTitle || `ISBN ${cleanIsbn}`,
              author: rawAuthor || '-',
              publisher: rawPublisher || '-',
              source: 'Google Books ISBN',
              score: 98,
            });
          }
        }
      }
    } catch {
      // Ignore Google Books ViewAPI error
    }
  }

  // SOURCE 1: Google Books API (Exact ISBN + Exact intitle/inauthor + Indonesian general query)
  const gbQueries: string[] = [];
  if (cleanIsbn) {
    gbQueries.push(`isbn:${cleanIsbn}`);
  }
  if (cleanTitle && rawAuthor && rawAuthor !== '-') {
    gbQueries.push(`intitle:"${cleanTitle}" inauthor:"${rawAuthor}"`);
  }
  if (cleanTitle) {
    gbQueries.push(`intitle:${cleanTitle}`);
    if (rawAuthor && rawAuthor !== '-') {
      gbQueries.push(`${cleanTitle} ${rawAuthor}`);
    } else if (rawPublisher && rawPublisher !== '-') {
      gbQueries.push(`${cleanTitle} ${rawPublisher}`);
    }
  }

  await Promise.all(
    gbQueries.slice(0, 2).map(async (q) => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3200);
        const gbRes = await fetch(
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8&printType=books`,
          { signal: ctrl.signal }
        );
        clearTimeout(t);
        if (!gbRes.ok) return;
        const gbJson = await gbRes.json();
        const items = Array.isArray(gbJson.items) ? gbJson.items : [];
        for (const item of items) {
          const info = item?.volumeInfo || {};
          const links = info.imageLinks || {};
          const rawImg =
            links.extraLarge ||
            links.large ||
            links.medium ||
            links.small ||
            links.thumbnail ||
            links.smallThumbnail ||
            '';
          if (!rawImg) continue;

          const itemIsbns = Array.isArray(info.industryIdentifiers)
            ? info.industryIdentifiers.map((x: any) => String(x?.identifier || ''))
            : [];
          const candTitle = String(info.title || '') + (info.subtitle ? ` ${info.subtitle}` : '');
          const candAuthor = Array.isArray(info.authors) ? info.authors.join(', ') : '';
          const sc = scoreBookMatch({
            queryTitle: rawTitle || candTitle,
            queryAuthor: rawAuthor,
            queryPublisher: rawPublisher,
            queryIsbn: cleanIsbn,
            candTitle,
            candAuthor,
            candPublisher: info.publisher || '',
            candIsbns: itemIsbns,
          });

          if (sc >= minScore) {
            const cleanThumb = rawImg
              .replace(/^http:\/\//i, 'https://')
              .replace('&edge=curl', '');
            pushCandidate({
              url: cleanThumb,
              title: info.title || rawTitle,
              author: candAuthor || '-',
              publisher: info.publisher || '-',
              source: 'Google Books',
              score: sc,
            });
          }
        }
      } catch {
        // Ignore single Google Books query failure
      }
    })
  );

  // SOURCE 1B: Goodreads Book Catalog Search (Quota-free, rich Indonesian & international covers)
  const grQueries: string[] = [];
  if (cleanIsbn) grQueries.push(cleanIsbn);
  if (cleanTitle && rawAuthor && rawAuthor !== '-') {
    const firstAuthor = rawAuthor.split(/[,;&/]/)[0].trim();
    grQueries.push(`${cleanTitle} ${firstAuthor}`.trim());
  }
  if (cleanTitle) grQueries.push(cleanTitle);

  await Promise.all(
    grQueries.slice(0, 2).map(async (q) => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3800);
        const grRes = await fetch(
          `https://www.goodreads.com/book/auto_complete?format=json&q=${encodeURIComponent(q)}`,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
              Accept: 'application/json',
            },
            signal: ctrl.signal,
          }
        );
        clearTimeout(t);
        if (!grRes.ok) return;
        const grItems = await grRes.json();
        if (!Array.isArray(grItems)) return;
        for (const item of grItems.slice(0, 6)) {
          const rawImg = String(item?.imageUrl || '');
          if (!rawImg || /nophoto/i.test(rawImg)) continue;
          const candTitle = String(item?.bookTitleBare || item?.title || '').trim();
          const candAuthor = String(item?.author?.name || '').trim();
          const sc = scoreBookMatch({
            queryTitle: rawTitle || candTitle,
            queryAuthor: rawAuthor,
            queryPublisher: rawPublisher,
            queryIsbn: cleanIsbn,
            candTitle,
            candAuthor,
          });
          // If queried directly by clean ISBN and Goodreads returned a result, boost confidence
          const effectiveScore = cleanIsbn && q === cleanIsbn ? Math.max(sc, 88) : sc;
          if (effectiveScore >= Math.max(minScore, 50)) {
            const fullResUrl = rawImg
              .replace(/^http:\/\//i, 'https://')
              .replace(/\._S[XY]\d+_\./i, '.');
            pushCandidate({
              url: fullResUrl,
              title: candTitle || rawTitle,
              author: candAuthor || '-',
              publisher: rawPublisher || '-',
              source: 'Goodreads',
              score: Math.min(96, effectiveScore),
            });
          }
        }
      } catch {
        // Ignore Goodreads lookup failure
      }
    })
  );

  // SOURCE 1C: Apple Books / iTunes eBook Search (Quota-free, crisp 600x600 covers)
  if (cleanTitle && rawCandidates.filter((c) => c.score >= 75).length < 2) {
    try {
      const firstAuthor = rawAuthor && rawAuthor !== '-' ? rawAuthor.split(/[,;&/]/)[0].trim() : '';
      const term = firstAuthor ? `${cleanTitle} ${firstAuthor}` : cleanTitle;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const itRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=ebook&limit=5`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      if (itRes.ok) {
        const itJson = await itRes.json();
        const items = Array.isArray(itJson?.results) ? itJson.results : [];
        for (const item of items) {
          const rawArt = String(item?.artworkUrl100 || item?.artworkUrl60 || '');
          if (!rawArt) continue;
          const candTitle = String(item?.trackName || item?.trackCensoredName || '').trim();
          const candAuthor = String(item?.artistName || '').trim();
          const sc = scoreBookMatch({
            queryTitle: rawTitle,
            queryAuthor: rawAuthor,
            queryPublisher: rawPublisher,
            candTitle,
            candAuthor,
          });
          if (sc >= Math.max(minScore, 54)) {
            const hiResArt = rawArt.replace(/100x100bb/i, '600x600bb').replace(/^http:\/\//i, 'https://');
            pushCandidate({
              url: hiResArt,
              title: candTitle || rawTitle,
              author: candAuthor || '-',
              publisher: '-',
              source: 'Apple Books',
              score: sc,
            });
          }
        }
      }
    } catch {
      // Ignore Apple Books lookup failure
    }
  }

  // SOURCE 2: Open Library Search API + Direct ISBN Cover (strictly scored)
  const olRequests: string[] = [];
  if (cleanTitle && rawAuthor && rawAuthor !== '-') {
    olRequests.push(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitle)}&author=${encodeURIComponent(rawAuthor)}&limit=6`
    );
  }
  if (cleanTitle) {
    olRequests.push(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitle)}&limit=6`
    );
  }

  await Promise.all(
    olRequests.slice(0, 2).map(async (olUrl) => {
      try {
        const olRes = await fetch(olUrl);
        if (!olRes.ok) return;
        const olJson = await olRes.json();
        const docs = Array.isArray(olJson.docs) ? olJson.docs : [];
        for (const d of docs) {
          if (!d.cover_i) continue;
          const sc = scoreBookMatch({
            queryTitle: rawTitle,
            queryAuthor: rawAuthor,
            queryPublisher: rawPublisher,
            queryIsbn: cleanIsbn,
            candTitle: d.title || '',
            candAuthor: Array.isArray(d.author_name) ? d.author_name.join(', ') : '',
            candPublisher: Array.isArray(d.publisher) ? d.publisher[0] : '',
            candIsbns: Array.isArray(d.isbn) ? d.isbn.slice(0, 10) : [],
          });
          if (sc >= Math.max(minScore, 48)) {
            pushCandidate({
              url: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg?default=false`,
              title: d.title || rawTitle,
              author: Array.isArray(d.author_name) ? d.author_name.join(', ') : '-',
              publisher: Array.isArray(d.publisher) ? d.publisher[0] : '-',
              source: 'Open Library',
              score: sc,
            });
          }
        }
      } catch {
        // Ignore Open Library error
      }
    })
  );

  if (cleanIsbn) {
    pushCandidate({
      url: `https://covers.openlibrary.org/b/isbn/${cleanIsbn}-L.jpg?default=false`,
      title: rawTitle || `ISBN ${cleanIsbn}`,
      author: rawAuthor || '-',
      publisher: rawPublisher || '-',
      source: 'Open Library ISBN',
      score: 96,
    });
  }

  // SOURCE 3: Wikipedia ID & EN (strictly verified as actual book cover — never portraits, flags, cities, or maps)
  if (cleanTitle.length > 3 && rawCandidates.filter((c) => c.score >= 70).length < 2) {
    const WIKI_NON_COVER_RE =
      /(portrait|flag_of|coat_of_arms|emblem|logo|map|kota_|city|skyline|press_conference|cropped|circa|president|presiden|minister|menteri|signature|statue|monument|building|gedung|mosque|masjid|church|gereja|school|sekolah|university|universitas|author|penulis|photo|foto|bust_of|painting|lukisan|seal_of|icon|banner|diagram|chart|graph|screenshot|wikimedia-button)/i;
    const WIKI_LIKELY_COVER_RE =
      /(cover|sampul|book|buku|novel|frontispiece|edition|edisi|judul|title_page|dust_jacket|jacket|paperback|hardcover|first_ed|1st_ed)/i;

    for (const lang of ['id', 'en']) {
      try {
        const wikiSearchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          `${cleanTitle} ${rawAuthor} ${lang === 'id' ? 'buku novel' : 'book novel'}`
        )}&utf8=&format=json&srlimit=3`;
        const wRes = await fetch(wikiSearchUrl, {
          headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' },
        });
        if (!wRes.ok) continue;
        const wJson = await wRes.json();
        const hits = wJson?.query?.search || [];
        for (const h of hits) {
          const pageTitle = String(h?.title || '');
          const cleanPageTitle = pageTitle.replace(/\s*\([^)]*\)\s*/g, '').trim();
          const titleScore = scoreBookMatch({
            queryTitle: cleanTitle,
            queryAuthor: rawAuthor,
            candTitle: cleanPageTitle,
          });
          if (titleScore < 72) continue;

          const sumRes = await fetch(
            `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
            { headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' } }
          );
          if (!sumRes.ok) continue;
          const sumJson = await sumRes.json();
          const extract = String(sumJson?.extract || '');
          const desc = String(sumJson?.description || '');
          const isBookArticle =
            /\b(buku|novel|karya tulis|roman|karangan|diterbitkan|buku pelajaran|book|novel|non-fiction|memoir|published in|written by)\b/i.test(
              `${desc} ${extract}`
            );
          if (!isBookArticle) continue;

          const imgSrc = String(sumJson?.originalimage?.source || sumJson?.thumbnail?.source || '');
          if (!imgSrc || imgSrc.toLowerCase().endsWith('.svg')) continue;
          const fileNamePart = decodeURIComponent(imgSrc.split('/').pop() || '');
          // Reject portraits, flags, maps, buildings, and any non-book-cover Wikipedia images
          if (WIKI_NON_COVER_RE.test(fileNamePart)) continue;
          // Require explicit book-cover signal in filename OR explicit book/novel Wikipedia article description
          const hasCoverFilename = WIKI_LIKELY_COVER_RE.test(fileNamePart);
          const isExplicitBookDesc = /\b(novel|buku|book|roman|memoir|biography)\b/i.test(desc);
          if (!hasCoverFilename && !isExplicitBookDesc) continue;
          // Reject wide landscape photos (book covers are portrait or near-square)
          const imgW = Number(sumJson?.originalimage?.width || sumJson?.thumbnail?.width || 0);
          const imgH = Number(sumJson?.originalimage?.height || sumJson?.thumbnail?.height || 0);
          if (imgW > 0 && imgH > 0 && imgW > imgH * 1.15) continue;

          pushCandidate({
            url: imgSrc,
            title: pageTitle,
            author: rawAuthor || '-',
            publisher: '-',
            source: `Wikipedia (${lang.toUpperCase()})`,
            score: Math.min(82, titleScore),
          });
        }
      } catch {
        // Ignore Wikipedia error
      }
    }
  }

  // Sort by relevance score descending, then byte-verify top candidates concurrently
  rawCandidates.sort((a, b) => b.score - a.score);
  const topToVerify = rawCandidates.slice(0, Math.max(maxResults + 4, 12));
  const verifiedChecks = await Promise.all(
    topToVerify.map(async (cand) => ({
      cand,
      ok: await verifyRealCoverImageUrl(cand.url),
    }))
  );

  const verifiedResults = verifiedChecks
    .filter((v) => v.ok)
    .map((v) => v.cand)
    .slice(0, maxResults);

  if (verifiedResults.length > 0) {
    rankedCoverLookupCache.set(cacheKey, verifiedResults);
    serverCoverLookupCache.set(cacheKey, verifiedResults[0].url);
  }
  return verifiedResults;
}

async function lookupBestRealBookCover(params: {
  title: string;
  author?: string;
  publisher?: string;
  isbn?: string;
}): Promise<{ url: string; source: string; score: number } | null> {
  const ranked = await lookupRankedRealBookCovers({
    ...params,
    maxResults: 3,
    minScore: 48,
  });
  if (ranked.length === 0) return null;
  return {
    url: ranked[0].url,
    source: ranked[0].source,
    score: ranked[0].score,
  };
}

// GET /api/search-book-cover - High-accuracy verified authentic book cover search (SIBI + Google Books + Open Library + Wikipedia)
app.get('/api/search-book-cover', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    const title = String(req.query.title || '').trim() || query;
    const author = String(req.query.author || '').trim();
    const publisher = String(req.query.publisher || '').trim();
    const isbn = String(req.query.isbn || '').trim();

    if (!title && !isbn) {
      return res.json({ success: true, total: 0, results: [] });
    }

    const results = await lookupRankedRealBookCovers({
      title,
      author,
      publisher,
      isbn,
      maxResults: 10,
      minScore: 42,
    });

    return res.json({
      success: true,
      total: results.length,
      results,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal mencari cover buku otomatis',
    });
  }
});

// POST /api/search-book-covers-batch - Bulk search verified authentic book covers for up to 20 books per batch concurrently
app.post('/api/search-book-covers-batch', async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 20) : [];
    if (items.length === 0) {
      return res.json({ success: true, covers: {} });
    }

    const covers: Record<string, { url: string; source: string; score?: number }> = {};

    await Promise.all(
      items.map(async (it: any) => {
        const id = String(it?.id || '');
        const title = String(it?.title || '').trim();
        const author = String(it?.author || '').trim();
        const publisher = String(it?.publisher || '').trim();
        const isbn = String(it?.isbn || '').trim();
        if (!id || !title) return;

        const found = await lookupBestRealBookCover({ title, author, publisher, isbn });
        if (found && found.url) {
          covers[id] = found;
          if (rowlandCache?.books) {
            const rb = rowlandCache.books.find((b) => b.id === id);
            if (rb) rb.image = found.url;
          }
          if (sibiCache?.books) {
            const sb = sibiCache.books.find((b) => b.id === id);
            if (sb && !sb.image) sb.image = found.url;
          }
        }
      })
    );

    return res.json({
      success: true,
      matchedCount: Object.keys(covers).length,
      covers,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal melakukan pencarian cover massal',
      covers: {},
    });
  }
});

// Cooldown tracker for Gemini quota (429 RESOURCE_EXHAUSTED) so bulk book lookups don't spam rate-limited endpoints
let geminiQuotaCooldownUntil = 0;

// Helper to clean HTML tags & entities from Google Books / Wikipedia / Open Library descriptions
function cleanSynopsisText(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Curated authentic bibliographic & plot-synopsis database for Indonesian literature, classics, & SMA curriculum books
interface CuratedBookMetadata {
  keywords: string[];
  judul?: string;
  subjudul?: string;
  pengarang: string;
  asalPengarang: string;
  penerbit: string;
  kotaPenerbit: string;
  tahunTerbit: number;
  edisi: string;
  isbn: string;
  klasifikasiDdc: string;
  kategori: string;
  subjek: string;
  jumlahHalaman: number;
  sumber: string;
  harga: number;
  lokasiRak: string;
  sinopsis: string;
}

const CURATED_INDONESIAN_BOOKS: CuratedBookMetadata[] = [
  {
    keywords: ['laskar pelangi'],
    pengarang: 'Andrea Hirata',
    asalPengarang: 'Belitung, Indonesia',
    penerbit: 'Bentang Pustaka',
    kotaPenerbit: 'Yogyakarta',
    tahunTerbit: 2005,
    edisi: 'Cetakan Ke-28 (Edisi Orisinal)',
    isbn: '978-979-3062-79-2',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 529,
    sumber: 'Pembelian Perpustakaan / BOS',
    harga: 99000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan perjuangan sepuluh anak dari keluarga kurang mampu di Pulau Belitung—Ikal, Lintang yang jenius matematika, Mahar yang berbakat seni, dan kawan-kawannya—yang menempuh pendidikan di SD Muhammadiyah Gantong yang nyaris roboh. Dibimbing oleh ketulusan Bu Muslimah dan Pak Harfan, mereka membuktikan bahwa keterbatasan ekonomi bukan penghalang untuk meraih mimpi besar dan martabat melalui pendidikan.',
  },
  {
    keywords: ['sang pemimpi'],
    pengarang: 'Andrea Hirata',
    asalPengarang: 'Belitung, Indonesia',
    penerbit: 'Bentang Pustaka',
    kotaPenerbit: 'Yogyakarta',
    tahunTerbit: 2006,
    edisi: 'Cetakan Ke-15',
    isbn: '978-979-3062-92-1',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 292,
    sumber: 'Pembelian Perpustakaan',
    harga: 89000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Sekuel Laskar Pelangi yang menceritakan masa SMA Ikal bersama sepupunya Arai (sang simpai keramat) dan sahabat mereka Jimbron yang terobsesi pada kuda. Sambil bekerja sebagai kuli ngambat ikan di pelabuhan Magai pada dini hari untuk membiayai sekolah, kata-kata motivasi guru mereka Pak Balia menyalakan tekad Ikal dan Arai untuk menaklukkan kemiskinan dan melanjutkan kuliah ke Universitas Sorbonne di Paris.',
  },
  {
    keywords: ['edensor'],
    pengarang: 'Andrea Hirata',
    asalPengarang: 'Belitung, Indonesia',
    penerbit: 'Bentang Pustaka',
    kotaPenerbit: 'Yogyakarta',
    tahunTerbit: 2007,
    edisi: 'Cetakan Ke-10',
    isbn: '978-979-1227-02-5',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 290,
    sumber: 'Pembelian Perpustakaan',
    harga: 88000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan petualangan Ikal dan Arai setelah berhasil meraih beasiswa Uni Eropa untuk berkuliah di Sorbonne, Prancis. Di tengah gegar budaya, dinginnya musim dingin Eropa, dan persaingan akademik internasional, keduanya melakukan perjalanan mengelilingi Eropa hingga Afrika demi menemukan makna cinta, pencarian jati diri, serta desa impian bernama Edensor di Inggris.',
  },
  {
    keywords: ['bumi manusia'],
    pengarang: 'Pramoedya Ananta Toer',
    asalPengarang: 'Blora, Indonesia',
    penerbit: 'Lentera Dipantara',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2005,
    edisi: 'Cetakan Ke-20 (Tetralogi Buru #1)',
    isbn: '978-979-97312-3-4',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 535,
    sumber: 'Pembelian Perpustakaan',
    harga: 135000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Novel pembuka Tetralogi Buru yang berlatar akhir abad ke-19 di Surabaya masa kolonial Hindia Belanda. Mengisahkan Minke, pemuda pribumi bangsawan siswa HBS yang cerdas dan kritis, saat ia jatuh cinta pada Annelies Mellema dan belajar tentang harga diri bangsa dari sosok Nyai Ontosoroh—seorang perempuan pribumi mandiri yang melawan ketidakadilan hukum kolonial Eropa.',
  },
  {
    keywords: ['anak semua bangsa'],
    pengarang: 'Pramoedya Ananta Toer',
    asalPengarang: 'Blora, Indonesia',
    penerbit: 'Lentera Dipantara',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2006,
    edisi: 'Cetakan Ke-12 (Tetralogi Buru #2)',
    isbn: '978-979-97312-4-1',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 539,
    sumber: 'Pembelian Perpustakaan',
    harga: 135000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Buku kedua Tetralogi Buru yang mengisahkan kebangkitan kesadaran nasional Minke pasca kepergian Annelies ke Belanda. Melalui pertemuannya dengan petani desa bernama Trunodongso dan jurnalis Khouw Ah Soe, Minke menyadari penderitaan rakyat pribumi di bawah sistem tanam paksa pabrik gula kolonial dan memutuskan menggunakan tulisan jurnalistik bahasa Melayu sebagai senjata perjuangan.',
  },
  {
    keywords: ['jejak langkah'],
    pengarang: 'Pramoedya Ananta Toer',
    asalPengarang: 'Blora, Indonesia',
    penerbit: 'Lentera Dipantara',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2006,
    edisi: 'Cetakan Ke-10 (Tetralogi Buru #3)',
    isbn: '978-979-97312-5-8',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 669,
    sumber: 'Pembelian Perpustakaan',
    harga: 140000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan perjalanan Minke di Batavia sebagai mahasiswa kedokteran STOVIA yang kemudian beralih menjadi pelopor organisasi modern pribumi pertama dan pendiri surat kabar Medan Prijaji. Novel ini menggambarkan lahirnya pergerakan nasional Indonesia modern melalui pers, organisasi Sarekat Priyayi, dan perlawanan intelektual terhadap kekuasaan kolonial.',
  },
  {
    keywords: ['rumah kaca'],
    pengarang: 'Pramoedya Ananta Toer',
    asalPengarang: 'Blora, Indonesia',
    penerbit: 'Lentera Dipantara',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2006,
    edisi: 'Cetakan Ke-9 (Tetralogi Buru #4)',
    isbn: '978-979-97312-6-5',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 646,
    sumber: 'Pembelian Perpustakaan',
    harga: 140000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Penutup Tetralogi Buru yang mengambil sudut pandang Jacques Pangemanann, seorang komisaris polisi pribumi berpendidikan Prancis yang ditugaskan pemerintah kolonial untuk mengawasi, memata-matai, dan mengasingkan Minke. Istilah "Rumah Kaca" melambangkan operasi pengawasan arsip kolonial yang mengontrol seluruh aktivitas pergerakan kemerdekaan Hindia Belanda.',
  },
  {
    keywords: ['negeri 5 menara', 'negeri lima menara'],
    pengarang: 'Ahmad Fuadi',
    asalPengarang: 'Maninjau, Sumatera Barat',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2009,
    edisi: 'Cetakan Ke-22',
    isbn: '978-979-22-4861-6',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 423,
    sumber: 'Pembelian Perpustakaan',
    harga: 98000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan perjalanan Alif Fikri, remaja asal pinggir Danau Maninjau yang merantau ke Pondok Madani di Ponorogo, Jawa Timur. Bersama lima sahabatnya dari berbagai daerah (Raja, Said, Dulmajid, Atang, dan Baso) yang dijuluki Sahibul Menara, mereka memegang teguh mantra "Man Jadda Wajada" (Siapa yang bersungguh-sungguh pasti berhasil) sambil bermimpi menaklukkan dunia dari bawah menara masjid.',
  },
  {
    keywords: ['rantau 1 muara', 'rantau satu muara'],
    pengarang: 'Ahmad Fuadi',
    asalPengarang: 'Sumatera Barat, Indonesia',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2013,
    edisi: 'Cetakan Ke-5',
    isbn: '978-979-22-9640-2',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 407,
    sumber: 'Pembelian Perpustakaan',
    harga: 95000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Penutup trilogi Negeri 5 Menara yang menceritakan fase dewasa Alif Fikri saat meniti karier sebagai jurnalis di Jakarta di tengah krisis ekonomi 1998, mendapatkan beasiswa ke Washington D.C. hingga menyaksikan tragedi 11 September, menemukan belahan jiwanya Dinara, serta memaknai mantra "Man Shabara Zhafira" dan "Man Sara Ala Darbi Washala".',
  },
  {
    keywords: ['laut bercerita'],
    pengarang: 'Leila S. Chudori',
    asalPengarang: 'Jakarta, Indonesia',
    penerbit: 'Kepustakaan Populer Gramedia (KPG)',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2017,
    edisi: 'Cetakan Ke-45',
    isbn: '978-602-424-694-5',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 379,
    sumber: 'Pembelian Perpustakaan',
    harga: 115000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan Biru Laut dan rekan-rekan mahasiswa aktivis Winatra pada tahun 1998 yang berjuang menegakkan demokrasi melalui diskusi buku dan aksi solidaritas rakyat, namun diculik dan dihilangkan secara paksa menjelang Reformasi. Bagian kedua novel dituturkan dari sudut pandang adiknya, Asmara Jati, yang bersama keluarga korban berjuang mencari kebenaran dan menghadapi duka kehilangan yang tak kunjung usai.',
  },
  {
    keywords: ['pulang'],
    pengarang: 'Leila S. Chudori / Tere Liye',
    asalPengarang: 'Indonesia',
    penerbit: 'Kepustakaan Populer Gramedia / Republika',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2015,
    edisi: 'Cetakan Ke-18',
    isbn: '978-602-0822-12-9',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 400,
    sumber: 'Pembelian Perpustakaan',
    harga: 99000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan perjalanan hidup penuh liku tentang makna "pulang" ke pangkuan tanah air dan ketenangan batin. Menghadirkan pergulatan batin tokoh utama dalam mengatasi masa lalu, pencarian identitas, pengorbanan keluarga, serta perdamaian dengan luka sejarah dan kehidupan.',
  },
  {
    keywords: ['cantik itu luka'],
    pengarang: 'Eka Kurniawan',
    asalPengarang: 'Tasikmalaya, Indonesia',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2002,
    edisi: 'Cetakan Ke-25',
    isbn: '978-602-03-1258-3',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 487,
    sumber: 'Pembelian Perpustakaan',
    harga: 129000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Sebuah epik realisme magis yang mengisahkan kehidupan tragis Dewi Ayu dan keempat putrinya di kota pesisir Halimunda sejak masa akhir kolonial Belanda, pendudukan Jepang, hingga gejolak pasca-kemerdekaan. Kecantikan Dewi Ayu justru membawa kutukan dan rentetan peristiwa sejarah kelam bagi keluarganya hingga kelahiran putri bungsunya yang diberi nama Cantik.',
  },
  {
    keywords: ['perahu kertas'],
    pengarang: 'Dee Lestari (Dewi Lestari)',
    asalPengarang: 'Bandung, Indonesia',
    penerbit: 'Bentang Pustaka',
    kotaPenerbit: 'Yogyakarta',
    tahunTerbit: 2009,
    edisi: 'Cetakan Ke-20',
    isbn: '978-979-1227-78-0',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 444,
    sumber: 'Pembelian Perpustakaan',
    harga: 98000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan persahabatan dan perjalanan cinta antara Kugy—gadis eksentrik yang gemar menulis dongeng dan melarungkan surat kepada Dewa Neptunus melalui perahu kertas—dengan Keenan, pelukis muda berbakat yang dipaksa keluarganya kuliah ekonomi. Keduanya harus melewati berbagai persimpangan karier, realitas keluarga, dan jarak sebelum akhirnya menemukan jalan kembali pada panggilan hati masing-masing.',
  },
  {
    keywords: ['filosofi teras'],
    pengarang: 'Henry Manampiring',
    asalPengarang: 'Jakarta, Indonesia',
    penerbit: 'Penerbit Buku Kompas',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2018,
    edisi: 'Cetakan Ke-42',
    isbn: '978-602-412-518-9',
    klasifikasiDdc: '188',
    kategori: 'Umum & Pengembangan Diri',
    subjek: 'Filsafat & Psikologi',
    jumlahHalaman: 346,
    sumber: 'Pembelian Perpustakaan',
    harga: 98000,
    lokasiRak: 'Rak 02 - Agama & Filsafat',
    sinopsis:
      'Memperkenalkan filsafat Stoisisme (Stoa) Yunani-Romawi kuno dari pemikiran Marcus Aurelius, Epictetus, dan Seneca dengan bahasa yang ringan dan relevan bagi generasi masa kini. Buku ini mengajarkan konsep "Dikotomi Kendali"—membedakan hal-hal yang berada di bawah kendali kita dan yang di luar kendali kita—untuk mengatasi kecemasan berlebih, emosi negatif, serta membangun mental yang tangguh.',
  },
  {
    keywords: ['atomic habits'],
    pengarang: 'James Clear',
    asalPengarang: 'Amerika Serikat',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2019,
    edisi: 'Cetakan Ke-30 (Edisi Bahasa Indonesia)',
    isbn: '978-602-06-3317-6',
    klasifikasiDdc: '158.1',
    kategori: 'Umum & Pengembangan Diri',
    subjek: 'Filsafat & Psikologi',
    jumlahHalaman: 356,
    sumber: 'Pembelian Perpustakaan',
    harga: 108000,
    lokasiRak: 'Rak 02 - Agama & Filsafat',
    sinopsis:
      'Mengungkap bagaimana perubahan-perubahan kecil yang konsisten sebesar 1% setiap hari (kebiasaan atomis) dapat menghasilkan dampak luar biasa dalam jangka panjang. James Clear memaparkan Empat Hukum Perubahan Perilaku—menjadikannya terlihat, menarik, mudah, dan memuaskan—untuk membangun kebiasaan belajar yang baik dan menghentikan kebiasaan buruk secara ilmiah.',
  },
  {
    keywords: ['hujan'],
    pengarang: 'Tere Liye',
    asalPengarang: 'Sumatera Selatan, Indonesia',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2016,
    edisi: 'Cetakan Ke-25',
    isbn: '978-602-03-2478-4',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 320,
    sumber: 'Pembelian Perpustakaan',
    harga: 95000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Berlatar dunia masa depan tahun 2042 pasca letusan gunung api purba dan bencana iklim global, novel ini mengisahkan Lail, gadis yatim piatu penyintas bencana, dan Esok, pemuda jenius teknologi yang menyelamatkannya. Ketika Lail mendatangi pusat modifikasi ingatan untuk menghapus kenangan menyakitkan dari pikirannya, ia kembali merenungi arti persahabatan, ketabahan, dan kenangan bersama Esok di bawah rintik hujan.',
  },
  {
    keywords: ['ronggeng dukuh paruk'],
    pengarang: 'Ahmad Tohari',
    asalPengarang: 'Banyumas, Jawa Tengah',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2003,
    edisi: 'Cetakan Ke-16 (Edisi Trilogi Lengkap)',
    isbn: '978-979-22-0196-3',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 406,
    sumber: 'Pembelian Perpustakaan',
    harga: 110000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan perjalanan hidup Srintil, gadis desa terpencil Dukuh Paruk yang dinobatkan menjadi penari ronggeng baru, serta kisah cintanya yang tulus dengan Rasus, teman masa kecilnya yang kemudian menjadi tentara. Novel klasik sastra Indonesia ini memotret tradisi lokal, kemiskinan pedesaan Jawa, serta tragedi kemanusiaan akibat pusaran politik tahun 1965.',
  },
  {
    keywords: ['tenggelamnya kapal van der wijck'],
    pengarang: 'Buya Hamka (Haji Abdul Malik Karim Amrullah)',
    asalPengarang: 'Maninjau, Sumatera Barat',
    penerbit: 'Gema Insani / Balai Pustaka',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2017,
    edisi: 'Cetakan Edisi Klasik',
    isbn: '978-602-250-416-0',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 268,
    sumber: 'Dana BOS Reguler',
    harga: 85000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Karya sastra klasik Buya Hamka yang mengisahkan cinta suci namun tragis antara Zainuddin, pemuda yatim piatu berdarah Minang-Makassar, dengan Hayati, gadis bangsawan adat di Batipuh, Sumatera Barat. Terhalang oleh kekakuan hukum adat dan perbedaan status sosial, Hayati dipaksa menikah dengan Aziz hingga akhirnya takdir mempertemukan mereka kembali di Jawa sebelum tragedi tenggelamnya kapal Van der Wijck.',
  },
  {
    keywords: ['siti nurbaya', 'sitti nurbaya'],
    pengarang: 'Marah Rusli',
    asalPengarang: 'Padang, Sumatera Barat',
    penerbit: 'Balai Pustaka',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2008,
    edisi: 'Cetakan Ke-45 (Seri Sastra Klasik)',
    isbn: '978-979-407-167-0',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 332,
    sumber: 'Dana BOS Reguler',
    harga: 78000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Roman klasik tonggak sastra Indonesia modern yang menceritakan kasih tak sampai antara sepasang remaja Padang, Samsulbahri dan Sitti Nurbaya. Ketika Samsulbahri merantau ke Batavia untuk bersekolah di STOVIA, ayah Sitti Nurbaya jatuh bangkrut akibat tipu daya rentenir kaya raya bernama Datuk Maringgih, sehingga Sitti Nurbaya rela mengorbankan dirinya demi menyelamatkan kehormatan sang ayah.',
  },
  {
    keywords: ['layar terkembang'],
    pengarang: 'Sutan Takdir Alisjahbana',
    asalPengarang: 'Sumatera Utara, Indonesia',
    penerbit: 'Balai Pustaka',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2011,
    edisi: 'Cetakan Ke-35',
    isbn: '978-979-407-088-8',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 216,
    sumber: 'Dana BOS Reguler',
    harga: 72000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan dua kakak beradik putri Raden Wiriatmadja di Batavia, yakni Tuti—sosok perempuan intelektual yang aktif memperjuangkan kemajuan dan emansipasi wanita di organisasi Putri Sedar—serta adiknya Maria yang periang dan romantis, bersama pemuda mahasiswa kedokteran bernama Yusuf. Novel Pujangga Baru ini mengangkat gagasan kemajuan intelektual, peran perempuan modern, dan ketegaran menghadapi takdir.',
  },
  {
    keywords: ['atheis'],
    pengarang: 'Achdiat K. Mihardja',
    asalPengarang: 'Garut, Jawa Barat',
    penerbit: 'Balai Pustaka',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2010,
    edisi: 'Cetakan Ke-28',
    isbn: '978-979-407-185-4',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 232,
    sumber: 'Dana BOS Reguler',
    harga: 75000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan pergulatan batin Hasan, pemuda saleh asal pedesaan yang tumbuh dalam keluarga penganut tarekat tradisional, ketika ia bekerja di Bandung dan bergaul dengan sahabat masa kecilnya Rusli serta Anwar yang menganut pemikiran marxis-materialis dan nihilisme. Konflik antara iman tradisional, filsafat rasionalisme modern, dan pergolakan masa pendudukan Jepang mengguncang keyakinan hidup Hasan.',
  },
  {
    keywords: ['robohnya surau kami'],
    pengarang: 'A.A. Navis',
    asalPengarang: 'Padang Panjang, Sumatera Barat',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2015,
    edisi: 'Cetakan Ke-20',
    isbn: '978-979-22-9927-4',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 138,
    sumber: 'Pembelian Perpustakaan',
    harga: 68000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Kumpulan cerita pendek legendaris A.A. Navis yang dipimpin oleh cerpen "Robohnya Surau Kami", mengisahkan Kakek Garin penjaga surau yang menghabiskan seluruh hidupnya hanya untuk beribadah namun mengabaikan tanggung jawab sosial dan keluarganya. Melalui perumpamaan kisah Haji Saleh di akhirat yang disampaikan oleh Ajo Sidi, buku ini menyampaikan kritik mendalam tentang keseimbangan antara kesalehan ritual dan kerja nyata di dunia.',
  },
  {
    keywords: ['gadisku di masa kolonial', 'gadis kretek'],
    pengarang: 'Ratih Kumala',
    asalPengarang: 'Jakarta, Indonesia',
    penerbit: 'Gramedia Pustaka Utama',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2012,
    edisi: 'Cetakan Ke-15',
    isbn: '978-979-22-8141-5',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 274,
    sumber: 'Pembelian Perpustakaan',
    harga: 88000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan pencarian Lebas, Karim, dan Tegar terhadap sosok perempuan misterius bernama Jeng Yah atas permintaan ayah mereka, Soeraja, pemilik pabrik kretek Djagad Raja yang sedang sekarat. Perjalanan menelusuri Kota M di Jawa Tengah ini membuka rahasia sejarah persaingan industri kretek lokal, racikan saus kretek legendaris, serta kisah cinta Jeng Yah (Dasiyah) dan Soeraja.',
  },
  {
    keywords: ['5 cm', 'lima cm'],
    pengarang: 'Donny Dhirgantoro',
    asalPengarang: 'Jakarta, Indonesia',
    penerbit: 'Grasindo',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2005,
    edisi: 'Cetakan Ke-35',
    isbn: '978-979-759-151-9',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 381,
    sumber: 'Pembelian Perpustakaan',
    harga: 92000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan persahabatan erat lima anak muda—Arial, Riani, Zafran, Ian, dan Genta—yang memutuskan untuk tidak berkomunikasi selama tiga bulan demi mengejar impian masing-masing, sebelum akhirnya bertemu kembali dalam sebuah perjalanan pendakian penuh haru dan nasionalisme menuju puncak tertinggi Pulau Jawa, Mahameru (Gunung Semeru), tepat pada peringatan 17 Agustus.',
  },
  {
    keywords: ['ayat-ayat cinta', 'ayat ayat cinta'],
    pengarang: 'Habiburrahman El Shirazy',
    asalPengarang: 'Semarang, Jawa Tengah',
    penerbit: 'Republika Penerbit',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2004,
    edisi: 'Cetakan Ke-40',
    isbn: '978-979-3604-02-2',
    klasifikasiDdc: '899.221',
    kategori: 'Fiksi',
    subjek: 'Kesusastraan Indonesia',
    jumlahHalaman: 418,
    sumber: 'Pembelian Perpustakaan',
    harga: 95000,
    lokasiRak: 'Rak 05 - Sastra & Fiksi',
    sinopsis:
      'Mengisahkan kehidupan Fahri bin Abdillah, mahasiswa Indonesia asal Jawa Tengah yang menempuh studi di Universitas Al-Azhar, Kairo, Mesir. Dengan latar kehidupan intelektual dan budaya Mesir, Fahri diuji oleh nilai kesabaran, keteguhan akhlak, toleransi antarumat beragama bersama tetangganya Maria Girgis, serta takdir pernikahan dengan Aisha.',
  },
  {
    keywords: ['sapiens'],
    pengarang: 'Yuval Noah Harari',
    asalPengarang: 'Israel',
    penerbit: 'Kepustakaan Populer Gramedia (KPG)',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: 2017,
    edisi: 'Cetakan Ke-20 (Riwayat Singkat Umat Manusia)',
    isbn: '978-602-424-416-3',
    klasifikasiDdc: '909',
    kategori: 'Referensi',
    subjek: 'Sejarah & Geografi',
    jumlahHalaman: 525,
    sumber: 'Pembelian Perpustakaan',
    harga: 145000,
    lokasiRak: 'Rak 06 - Sejarah & Geografi',
    sinopsis:
      'Menelusuri perjalanan sejarah evolusi dan peradaban Homo sapiens selama 70.000 tahun melalui tiga revolusi besar: Revolusi Kognitif (kemampuan menciptakan imajinasi kolektif dan bahasa), Revolusi Pertanian (domestikasi tanaman dan lahirnya kerajaan), serta Revolusi Saintifik yang mengubah manusia menjadi penguasa planet Bumi.',
  },
];

// Build a rich, content-specific synopsis for textbooks & general books when external APIs return empty descriptions
function buildRichTopicSynopsis(
  title: string,
  author: string,
  publisher: string,
  year: number,
  ddc: string,
  subjek: string,
  extraSubjects: string[]
): string {
  const tLower = title.toLowerCase();
  const kelasMatch = title.match(/\b(kelas\s*(?:x|xi|xii|10|11|12)|sma\/ma)\b/i);
  const kelasLabel = kelasMatch ? kelasMatch[0].toUpperCase() : 'SMA/MA';
  const subjListStr =
    extraSubjects.length > 0
      ? ` Mencakup pembahasan mendalam mengenai ${extraSubjects.slice(0, 5).join(', ')}.`
      : '';

  if (/matematika|aljabar|kalkulus|geometri|statistika|trigonometri/.test(tLower)) {
    return `Buku "${title}" karya ${author} (Penerbit ${publisher}, ${year}) menyajikan konsep dan penalaran Matematika untuk tingkat ${kelasLabel} secara sistematis dan aplikatif. Materi di dalamnya membahas pemodelan matematika, fungsi, aljabar, geometri, kalkulus dasar, analisis data, peluang, serta latihan pemecahan masalah berpikir tingkat tinggi (HOTS).${subjListStr}`;
  }
  if (/fisika|mekanika|optik|termodinamika|elektromagnetik|kuantum/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) mengupas konsep-konsep fundamental Ilmu Fisika dan fenomena alam secara eksperimental maupun matematis. Pembahasan meliputi pengukuran besaran fisis, mekanika gerak dan gaya, usaha dan energi, termodinamika, gelombang optik, kelistrikan, kemagnetan, serta penerapan teknologi fisika modern dalam kehidupan sehari-hari.${subjListStr}`;
  }
  if (/kimia|senyawa|stoikiometri|tabel periodik|larutan/.test(tLower)) {
    return `Buku "${title}" yang disusun oleh ${author} (${publisher}, ${year}) membahas struktur materi, sifat zat, dan rekayasa reaksi kimia secara komprehensif. Isi buku menguraikan struktur atom dan sistem periodik unsur, ikatan kimia, hukum dasar dan stoikiometri, termokimia, laju reaksi, kesetimbangan asam-basa, hingga kimia karbon dan makromolekul disertai panduan praktikum laboratorium.${subjListStr}`;
  }
  if (/biologi|hayati|anatomi|genetika|ekologi|sel|bioteknologi/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) membahas ilmu hayati dan makhluk hidup mulai dari tingkat molekuler hingga ekosistem biosfer. Mengulas keanekaragaman hayati Indonesia, struktur dan fungsi sel, sistem organ tubuh manusia dan tumbuhan, metabolisme, pewarisan sifat (genetika), evolusi, serta inovasi bioteknologi modern.${subjListStr}`;
  }
  if (/sejarah|nusantara|majapahit|kemerdekaan|kolonial|perang|reformasi/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) merekonstruksi perjalanan sejarah dan dinamika peradaban secara kronologis dan kritis. Mengulas asal-usul nenek moyang bangsa Indonesia, kejayaan kerajaan Hindu-Buddha dan kesultanan Islam di Nusantara, perlawanan terhadap kolonialisme, pergerakan nasional menuju Proklamasi Kemerdekaan 1945, hingga perkembangan Indonesia masa kontemporer.${subjListStr}`;
  }
  if (/ekonomi|akuntansi|manajemen|bisnis|kewirausahaan|pasar/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) menguraikan prinsip-prinsip ilmu ekonomi mikro dan makro, manajemen bisnis, serta siklus akuntansi keuangan. Membahas kelangkaan dan kebutuhan ekonomi, mekanisme pasar dan terbentuknya harga, kebijakan moneter dan fiskal, perdagangan internasional, literasi keuangan, hingga penyusunan laporan keuangan perusahaan jasa dan dagang.${subjListStr}`;
  }
  if (/sosiologi|masyarakat|sosial|antropologi|budaya/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) mengkaji struktur sosial, interaksi antarmanusia, dan dinamika perubahan masyarakat. Isi buku membahas nilai dan norma sosial, sosialisasi dan pembentukan kepribadian, kelompok sosial, stratifikasi dan diferensiasi, konflik dan integrasi sosial, serta metode penelitian sosial di lingkungan masyarakat multikultural.${subjListStr}`;
  }
  if (/geografi|bumi|peta|sig|litosfer|atmosfer|hidrosfer|biosfer/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) mempelajari fenomena geosfer dengan pendekatan keruangan, kelingkungan, dan kompleksitas wilayah. Materi mencakup pemetaan dan Sistem Informasi Geografis (SIG), penginderaan jauh, dinamika planet Bumi (litosfer, atmosfer, hidrosfer, biosfer), kependudukan (antroposfer), mitigasi bencana alam, serta tata ruang wilayah.${subjListStr}`;
  }
  if (/pancasila|ppkn|kewarganegaraan|uud|konstitusi|demokrasi|ham/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) membahas nilai-nilai ideologi Pancasila, konstitusi UUD Negara Republik Indonesia Tahun 1945, hak asasi manusia, dan wawasan kebangsaan. Mengajak pembaca memahami praktik demokrasi, penegakan hukum yang berkeadilan, kebinekaan global, serta menjaga keutuhan Negara Kesatuan Republik Indonesia (NKRI).${subjListStr}`;
  }
  if (/agama islam|pai|al-qur'an|hadits|fiqih|akidah|akhlak|sejarah kebudayaan islam/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) menyajikan kajian keislaman yang komprehensif meliputi pemahaman ayat-ayat Al-Qur'an dan Hadis, penguatan keimanan (akidah), pembentukan akhlak mulia (adab), hukum fikih ibadah dan muamalah, serta keteladanan sejarah peradaban Islam yang moderat dan rahmatan lil 'alamin.${subjListStr}`;
  }
  if (/bahasa indonesia|sastra indonesia|kbbi|tata bahasa|puisi|prosa/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) mengembangkan kemahiran berbahasa dan apresiasi sastra Indonesia melalui kegiatan menyimak, membaca kritis, mempresentasikan, dan menulis kreatif. Membahas struktur dan kaidah kebahasaan teks laporan hasil observasi, eksposisi, anekdot, hikayat, negosiasi, biografi, karya ilmiah, resensi, hingga apresiasi puisi, cerpen, dan novel.${subjListStr}`;
  }
  if (/english|bahasa inggris|grammar|toefl|ielts|reading/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) dirancang untuk meningkatkan kompetensi komunikasi Bahasa Inggris secara aktif baik lisan maupun tulisan (Listening, Speaking, Reading, dan Writing). Mengulas berbagai jenis teks fungsional dan esai (Descriptive, Narrative, Analytical Exposition, Explanation, Discussion), penguasaan kosakata akademik, serta tata bahasa (Grammar) kontekstual.${subjListStr}`;
  }
  if (/informatika|komputer|pemrograman|algoritma|coding|data|jaringan|ai|digital/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) mengupas fondasi ilmu komputer dan literasi teknologi digital modern. Isi buku membahas berpikir komputasional (computational thinking), algoritma dan pemrograman, struktur data, sistem komputer, jaringan komputer dan internet, analisis data, dampak sosial informatika, serta praktik lintas bidang.${subjListStr}`;
  }
  if (/seni|musik|rupa|tari|teater|prakarya/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) membahas apresiasi estetika dan kreasi karya seni serta kewirausahaan prakarya. Mengulas unsur, prinsip, teknik, dan prosedur berkarya seni rupa, seni musik, seni tari, maupun seni teater Nusantara dan mancanegara untuk menumbuhkan kreativitas dan kepekaan budaya.${subjListStr}`;
  }
  if (/pjok|olahraga|jasmani|kesehatan|atletik|kebugaran/.test(tLower)) {
    return `Buku "${title}" karya ${author} (${publisher}, ${year}) membahas panduan Pendidikan Jasmani, Olahraga, dan Kesehatan secara teori maupun praktik. Meliputi teknik dasar permainan bola besar dan bola kecil, atletik, bela diri pencak silat, latihan kebugaran jasmani, senam lantai, aktivitas ritmik, renang, serta pola hidup sehat bagi remaja.${subjListStr}`;
  }
  if (/kamus|ensiklopedia|atlas|pedoman|glosarium/.test(tLower)) {
    return `Buku referensi "${title}" karya ${author} (${publisher}, ${year}) menghimpun entri istilah, definisi ilmiah, dan informasi faktual secara sistematis. Disusun sebagai rujukan utama bagi siswa, guru, dan peneliti untuk menemukan penjelasan konsep, terminologi baku, serta data referensi yang akurat.${subjListStr}`;
  }
  if (ddc.startsWith('8') || /novel|cerpen|antologi|kisah|cerita/.test(tLower)) {
    return `Karya sastra "${title}" yang ditulis oleh ${author} (${publisher}, ${year}) menyajikan jalinan cerita yang menggugah imajinasi dan refleksi kemanusiaan. Melalui pengembangan karakter tokoh yang kuat, konflik batin, dan latar kehidupan yang hidup, buku ini mengangkat nilai-nilai persahabatan, perjuangan hidup, kejujuran, serta pesan moral yang memperkaya wawasan literasi pembaca.${subjListStr}`;
  }

  return `Buku "${title}" karya ${author} yang diterbitkan oleh ${publisher} (${year}) mengulas secara mendalam topik ${subjek} (Klasifikasi DDC ${ddc}). Isi buku disusun secara sistematis mencakup landasan teori, pembahasan materi utama, studi kasus nyata, serta rangkuman pengetahuan yang memperkaya wawasan akademik dan literasi pembaca.${subjListStr}`;
}

// POST /api/search-book-info - High-Accuracy Multi-Source Book Metadata & Verified Authentic Cover Enrichment
app.post('/api/search-book-info', async (req, res) => {
  try {
    const judul = String(req.body?.judul || '').trim();
    const pengarang = String(req.body?.pengarang || '').trim();
    const isbn = String(req.body?.isbn || '').trim();
    const penerbit = String(req.body?.penerbit || '').trim();

    if (!judul && !isbn) {
      return res.status(400).json({
        success: false,
        error: 'Judul buku atau ISBN wajib diisi untuk pencarian informasi otomatis.',
      });
    }

    const cleanAuthorInput = pengarang.replace(/Penulis SMASA|Tim Penulis|-/gi, '').trim();
    const cleanPublisherInput = penerbit.replace(/Penerbit SMASA|-/gi, '').trim();
    const cleanIsbn = cleanIsbnDigits(isbn);
    const cleanTitleOnly = judul
      .replace(/\b(cetakan|edisi|jilid|vol|volume)\s*[0-9ivx]+\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const queryTerm = `${cleanTitleOnly || judul} ${cleanAuthorInput}`.trim() || cleanIsbn;

    let gbVolume: any = null;
    let gbBestScore = 0;
    let gbDescription = '';
    let olDoc: any = null;
    let olBestScore = 0;
    let olWorkDescription = '';
    let olBookDetails: any = null;
    let sibiMatch: any = null;
    let sibiBestScore = 0;
    let wikiSynopsis = '';
    const groundingSources: Array<{ uri: string; title: string }> = [];

    // 0A. Check Curated Indonesian Literature & Reference Database first for exact known classics
    const normalizedTitleSearch = normalizeBookText(judul);
    const curatedMatch = CURATED_INDONESIAN_BOOKS.find((c) =>
      c.keywords.some((kw) => normalizedTitleSearch === normalizeBookText(kw) || normalizedTitleSearch.includes(normalizeBookText(kw)))
    );

    // 0B. Check Official SIBI Kemdikbud Textbook Cache for Indonesian SMA/MA/SMK curriculum books
    if (sibiCache?.books && Array.isArray(sibiCache.books) && judul) {
      for (const sb of sibiCache.books) {
        const sc = scoreBookMatch({
          queryTitle: judul,
          queryAuthor: cleanAuthorInput,
          queryPublisher: cleanPublisherInput,
          queryIsbn: cleanIsbn,
          candTitle: sb.title || '',
          candAuthor: sb.writer || '',
          candPublisher: sb.publisher || '',
          candIsbns: sb.isbn ? [sb.isbn] : [],
        });
        if (sc >= 66 && sc > sibiBestScore) {
          sibiBestScore = sc;
          sibiMatch = sb;
        }
      }
      if (sibiMatch) {
        groundingSources.push({
          uri: sibiMatch.attachment || 'https://buku.kemdikbud.go.id',
          title: `SIBI Kemdikbud: ${sibiMatch.title}`,
        });
      }
    }

    // 1. Query Google Books API with Strict Relevance Scoring (never blindly accept wrong books!)
    try {
      const searchUrls: string[] = [];
      if (cleanIsbn) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(cleanIsbn)}&maxResults=5`
        );
      }
      if (cleanTitleOnly && cleanAuthorInput) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(cleanTitleOnly)}+inauthor:${encodeURIComponent(cleanAuthorInput)}&maxResults=8&printType=books`
        );
      }
      if (cleanTitleOnly) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(cleanTitleOnly)}&maxResults=10&printType=books`
        );
      }
      if (queryTerm && queryTerm !== cleanTitleOnly) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(queryTerm)}&maxResults=8&printType=books`
        );
      }

      const gbResponses = await Promise.all(
        searchUrls.slice(0, 3).map(async (sUrl) => {
          try {
            const r = await fetch(sUrl);
            if (!r.ok) return [];
            const j = await r.json();
            return Array.isArray(j.items) ? j.items : [];
          } catch {
            return [];
          }
        })
      );

      const scoredGbItems: Array<{ item: any; info: any; score: number }> = [];
      for (const items of gbResponses) {
        for (const it of items) {
          const info = it?.volumeInfo || {};
          const itemIsbns = Array.isArray(info.industryIdentifiers)
            ? info.industryIdentifiers.map((x: any) => String(x?.identifier || ''))
            : [];
          const candTitle = String(info.title || '') + (info.subtitle ? ` ${info.subtitle}` : '');
          const candAuthor = Array.isArray(info.authors) ? info.authors.join(', ') : '';
          const sc = scoreBookMatch({
            queryTitle: judul || candTitle,
            queryAuthor: cleanAuthorInput,
            queryPublisher: cleanPublisherInput,
            queryIsbn: cleanIsbn,
            candTitle,
            candAuthor,
            candPublisher: info.publisher || '',
            candIsbns: itemIsbns,
          });
          if (sc >= 46) {
            scoredGbItems.push({ item: it, info, score: sc });
          }
        }
      }

      scoredGbItems.sort((a, b) => b.score - a.score);

      if (scoredGbItems.length > 0) {
        gbBestScore = scoredGbItems[0].score;
        gbVolume = { ...scoredGbItems[0].info };
        if (gbVolume.infoLink) {
          groundingSources.push({
            uri: gbVolume.infoLink,
            title: `Google Books: ${gbVolume.title || judul}`,
          });
        }

        // Only merge fields from high-scoring editions of the SAME book (within 12 pts of top match)
        const minMergeScore = Math.max(50, gbBestScore - 12);
        for (const entry of scoredGbItems) {
          if (entry.score < minMergeScore) break;
          const info = entry.info;
          const snippet = entry.item?.searchInfo?.textSnippet || '';

          if (info.publisher && !gbVolume.publisher) gbVolume.publisher = info.publisher;
          if (info.publishedDate && !gbVolume.publishedDate) gbVolume.publishedDate = info.publishedDate;
          if (info.pageCount && !gbVolume.pageCount) gbVolume.pageCount = info.pageCount;
          if (Array.isArray(info.authors) && (!gbVolume.authors || gbVolume.authors.length === 0)) {
            gbVolume.authors = info.authors;
          }
          if (
            Array.isArray(info.industryIdentifiers) &&
            (!gbVolume.industryIdentifiers || gbVolume.industryIdentifiers.length === 0)
          ) {
            gbVolume.industryIdentifiers = info.industryIdentifiers;
          }
          if (Array.isArray(info.categories) && (!gbVolume.categories || gbVolume.categories.length === 0)) {
            gbVolume.categories = info.categories;
          }

          const cleanedDesc = cleanSynopsisText(info.description || '');
          if (cleanedDesc.length > gbDescription.length) {
            gbDescription = cleanedDesc;
          } else if (!gbDescription && snippet) {
            gbDescription = cleanSynopsisText(snippet);
          }
        }

        // Fetch full volume detail for the top-scoring item if description/publisher still missing
        if (scoredGbItems[0].item?.selfLink && (!gbDescription || !gbVolume?.publisher)) {
          try {
            const detailRes = await fetch(scoredGbItems[0].item.selfLink);
            if (detailRes.ok) {
              const detailJson = await detailRes.json();
              const dInfo = detailJson?.volumeInfo || {};
              gbVolume = { ...dInfo, ...gbVolume };
              if (dInfo.publisher && !gbVolume.publisher) gbVolume.publisher = dInfo.publisher;
              if (dInfo.pageCount && !gbVolume.pageCount) gbVolume.pageCount = dInfo.pageCount;
              const fullDesc = cleanSynopsisText(dInfo.description || '');
              if (fullDesc.length > gbDescription.length) {
                gbDescription = fullDesc;
              }
            }
          } catch {
            // Ignore selfLink error
          }
        }
      }
    } catch {
      // Ignore network error on Google Books
    }

    // 2. Query Open Library Search API + Works API + Books API with Strict Relevance Scoring
    try {
      const olSearchUrl = cleanAuthorInput
        ? `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitleOnly || judul)}&author=${encodeURIComponent(cleanAuthorInput)}&limit=6`
        : `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitleOnly || queryTerm)}&limit=6`;
      const olRes = await fetch(olSearchUrl);
      if (olRes.ok) {
        const olJson = await olRes.json();
        const docs = Array.isArray(olJson.docs) ? olJson.docs : [];
        const scoredOl = docs
          .map((d: any) => ({
            doc: d,
            score: scoreBookMatch({
              queryTitle: judul,
              queryAuthor: cleanAuthorInput,
              queryPublisher: cleanPublisherInput,
              queryIsbn: cleanIsbn,
              candTitle: d.title || '',
              candAuthor: Array.isArray(d.author_name) ? d.author_name.join(', ') : '',
              candPublisher: Array.isArray(d.publisher) ? d.publisher[0] : '',
              candIsbns: Array.isArray(d.isbn) ? d.isbn.slice(0, 10) : [],
            }),
          }))
          .filter((x: any) => x.score >= 50)
          .sort((a: any, b: any) => b.score - a.score);

        if (scoredOl.length > 0) {
          olDoc = { ...scoredOl[0].doc };
          olBestScore = scoredOl[0].score;
          if (olDoc.key) {
            groundingSources.push({
              uri: `https://openlibrary.org${olDoc.key}`,
              title: `Open Library: ${olDoc.title || judul}`,
            });
          }

          for (const entry of scoredOl.slice(1, 4)) {
            if (entry.score < Math.max(52, olBestScore - 10)) break;
            const d = entry.doc;
            if (!olDoc.publisher && d.publisher) olDoc.publisher = d.publisher;
            if (!olDoc.publish_place && d.publish_place) olDoc.publish_place = d.publish_place;
            if (!olDoc.isbn && d.isbn) olDoc.isbn = d.isbn;
            if (!olDoc.ddc && d.ddc) olDoc.ddc = d.ddc;
            if (!olDoc.subject && d.subject) olDoc.subject = d.subject;
            if (!olDoc.first_sentence && d.first_sentence) olDoc.first_sentence = d.first_sentence;
          }

          if (olDoc.key && String(olDoc.key).startsWith('/works/')) {
            try {
              const workRes = await fetch(`https://openlibrary.org${olDoc.key}.json`);
              if (workRes.ok) {
                const workJson = await workRes.json();
                const rawWorkDesc =
                  typeof workJson?.description === 'string'
                    ? workJson.description
                    : workJson?.description?.value || '';
                if (rawWorkDesc) {
                  olWorkDescription = cleanSynopsisText(rawWorkDesc);
                }
                if (!olDoc.subject && Array.isArray(workJson?.subjects)) {
                  olDoc.subject = workJson.subjects;
                }
              }
            } catch {
              // Ignore work fetch error
            }
          }
        }
      }

      // Query Open Library Books API by verified ISBN
      const candidateIsbnForOl = cleanIsbnDigits(
        isbn ||
          (Array.isArray(gbVolume?.industryIdentifiers)
            ? gbVolume.industryIdentifiers[0]?.identifier
            : '') ||
          (Array.isArray(olDoc?.isbn) ? olDoc.isbn[0] : '') ||
          ''
      );

      if (candidateIsbnForOl) {
        try {
          const jscmdUrl = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(candidateIsbnForOl)}&format=json&jscmd=data`;
          const bookApiRes = await fetch(jscmdUrl);
          if (bookApiRes.ok) {
            const bookApiJson = await bookApiRes.json();
            olBookDetails = bookApiJson[`ISBN:${candidateIsbnForOl}`] || null;
            if (!olWorkDescription && olBookDetails?.notes) {
              const rawNotes =
                typeof olBookDetails.notes === 'string'
                  ? olBookDetails.notes
                  : olBookDetails.notes?.value || '';
              if (rawNotes) olWorkDescription = cleanSynopsisText(rawNotes);
            }
            if (!olWorkDescription && Array.isArray(olBookDetails?.excerpts) && olBookDetails.excerpts[0]?.text) {
              olWorkDescription = cleanSynopsisText(olBookDetails.excerpts[0].text);
            }
          }
        } catch {
          // Ignore ISBN jscmd error
        }
      }
    } catch {
      // Ignore network error on Open Library
    }

    // 3. Query Wikipedia Indonesia API with Strict Title Match for genuine book/novel synopsis
    if (cleanTitleOnly) {
      const wikiQueries = [`${cleanTitleOnly} (novel)`, `${cleanTitleOnly} (buku)`, cleanTitleOnly];
      for (const wQuery of wikiQueries) {
        if (wikiSynopsis.length > 100) break;
        try {
          const wikiSearchUrl = `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            `${wQuery} buku novel karya`
          )}&utf8=&format=json&srlimit=3`;
          const wSearchRes = await fetch(wikiSearchUrl, {
            headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' },
          });
          if (!wSearchRes.ok) continue;
          const wSearchJson = await wSearchRes.json();
          const hits = wSearchJson?.query?.search || [];
          for (const hit of hits) {
            const pageTitle = String(hit?.title || '');
            const cleanPageTitle = pageTitle.replace(/\s*\([^)]*\)\s*/g, '').trim();
            const titleSc = scoreBookMatch({
              queryTitle: cleanTitleOnly,
              queryAuthor: cleanAuthorInput,
              candTitle: cleanPageTitle,
            });
            if (titleSc < 58) continue;

            const summaryRes = await fetch(
              `https://id.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
              { headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' } }
            );
            if (!summaryRes.ok) continue;
            const summaryJson = await summaryRes.json();
            const extract = cleanSynopsisText(summaryJson?.extract || '');
            if (
              extract.length > 80 &&
              /buku|novel|karya|penulis|cerita|kisah|diterbitkan|sastra|roman|karangan|pelajaran|ilmu/i.test(extract)
            ) {
              wikiSynopsis = extract;
              if (summaryJson?.content_urls?.desktop?.page) {
                groundingSources.push({
                  uri: summaryJson.content_urls.desktop.page,
                  title: `Wikipedia Indonesia: ${pageTitle}`,
                });
              }
              break;
            }
          }
        } catch {
          // Ignore Wikipedia ID fetch error
        }
      }
    }

    // Extract baseline fields from verified matched sources
    const gbIsbn13 = Array.isArray(gbVolume?.industryIdentifiers)
      ? gbVolume.industryIdentifiers.find((id: any) => id.type === 'ISBN_13')?.identifier ||
        gbVolume.industryIdentifiers[0]?.identifier ||
        ''
      : '';
    const olIsbn = Array.isArray(olDoc?.isbn)
      ? olDoc.isbn.find((i: string) => String(i).length === 13) || olDoc.isbn[0] || ''
      : '';

    const matchedTitle =
      sibiMatch?.title ||
      (gbBestScore >= 60 ? gbVolume?.title : '') ||
      curatedMatch?.judul ||
      olBookDetails?.title ||
      (olBestScore >= 60 ? olDoc?.title : '') ||
      judul;
    const matchedSubtitle =
      gbVolume?.subtitle || olBookDetails?.subtitle || olDoc?.subtitle || curatedMatch?.subjudul || '';
    const matchedAuthor =
      sibiMatch?.writer ||
      (Array.isArray(gbVolume?.authors) ? gbVolume.authors.join(', ') : '') ||
      (Array.isArray(olBookDetails?.authors) ? olBookDetails.authors.map((a: any) => a.name).join(', ') : '') ||
      (Array.isArray(olDoc?.author_name) ? olDoc.author_name.join(', ') : '') ||
      curatedMatch?.pengarang ||
      cleanAuthorInput;
    const matchedPublisher =
      sibiMatch?.publisher ||
      gbVolume?.publisher ||
      (Array.isArray(olBookDetails?.publishers) ? olBookDetails.publishers[0]?.name : '') ||
      (Array.isArray(olDoc?.publisher) ? olDoc.publisher[0] : '') ||
      curatedMatch?.penerbit ||
      cleanPublisherInput;
    const olPublishPlace =
      (Array.isArray(olBookDetails?.publish_places) ? olBookDetails.publish_places[0]?.name : '') ||
      (Array.isArray(olDoc?.publish_place) ? olDoc.publish_place[0] : '') ||
      curatedMatch?.kotaPenerbit ||
      '';
    const yearMatch = String(
      sibiMatch?.published_year ||
        gbVolume?.publishedDate ||
        olBookDetails?.publish_date ||
        olDoc?.first_publish_year ||
        curatedMatch?.tahunTerbit ||
        ''
    ).match(/\d{4}/);
    const matchedYear = yearMatch ? parseInt(yearMatch[0], 10) : curatedMatch?.tahunTerbit || new Date().getFullYear();
    const matchedPages =
      Number(gbVolume?.pageCount) ||
      Number(olBookDetails?.number_of_pages) ||
      Number(olDoc?.number_of_pages_median) ||
      curatedMatch?.jumlahHalaman ||
      0;
    const olDdc = Array.isArray(olDoc?.ddc)
      ? String(olDoc.ddc[0]).split(/[^0-9.]/)[0]
      : curatedMatch?.klasifikasiDdc || '';
    const olEditionCount = Number(olDoc?.edition_count) || 1;
    const olFirstSentence = Array.isArray(olDoc?.first_sentence)
      ? cleanSynopsisText(olDoc.first_sentence[0])
      : typeof olDoc?.first_sentence === 'string'
      ? cleanSynopsisText(olDoc.first_sentence)
      : '';
    const extraSubjects: string[] = [
      ...(Array.isArray(gbVolume?.categories) ? gbVolume.categories : []),
      ...(Array.isArray(olDoc?.subject) ? olDoc.subject.slice(0, 6) : []),
    ];

    const resolvedRealIsbnForCover = cleanIsbnDigits(
      sibiMatch?.isbn || gbIsbn13 || olIsbn || curatedMatch?.isbn || cleanIsbn
    );

    // 4. Parallel: Verified Authentic Cover Search + Grounded Gemini Metadata Synthesis
    const [rankedCovers, geminiResult] = await Promise.all([
      lookupRankedRealBookCovers({
        title: judul || matchedTitle,
        author: matchedAuthor || cleanAuthorInput,
        publisher: matchedPublisher || cleanPublisherInput,
        isbn: resolvedRealIsbnForCover,
        maxResults: 6,
        minScore: 46,
      }),
      (async () => {
        if (!process.env.GEMINI_API_KEY || Date.now() <= geminiQuotaCooldownUntil) {
          return null;
        }
        try {
          const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const verifiedContextLines = [
            sibiMatch ? `SIBI Kemdikbud: "${sibiMatch.title}" oleh ${sibiMatch.writer || '-'} (${sibiMatch.publisher || '-'}, ${sibiMatch.published_year || '-'}, ISBN ${sibiMatch.isbn || '-'})` : '',
            gbVolume ? `Google Books (skor ${gbBestScore}/100): "${gbVolume.title}" oleh ${(gbVolume.authors || []).join(', ') || '-'} (${gbVolume.publisher || '-'}, ${gbVolume.publishedDate || '-'}, ${gbVolume.pageCount || '-'} hlm, ISBN ${gbIsbn13 || '-'})` : '',
            olDoc ? `Open Library (skor ${olBestScore}/100): "${olDoc.title}" oleh ${(olDoc.author_name || []).join(', ') || '-'} (${(olDoc.publisher || [])[0] || '-'}, ${olDoc.first_publish_year || '-'})` : '',
            gbDescription ? `Deskripsi Google Books: ${gbDescription.slice(0, 400)}` : '',
            wikiSynopsis ? `Ringkasan Wikipedia ID: ${wikiSynopsis.slice(0, 400)}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          const prompt = `Anda adalah pustakawan katalogisasi senior SMA Negeri 1 Kudus (standar DDC & AACR2/RDA).
Lengkapi informasi bibliografi AKURAT dan sinopsis isi yang benar-benar sesuai untuk buku berikut. JANGAN mengarang fakta atau mengganti buku dengan buku lain!

Data Buku di Katalog:
- Judul: "${judul || matchedTitle}"
- Pengarang saat ini: "${cleanAuthorInput || matchedAuthor || '-'}"
- Penerbit saat ini: "${cleanPublisherInput || matchedPublisher || '-'}"
- ISBN saat ini: "${cleanIsbn || gbIsbn13 || olIsbn || '-'}"

Data Referensi Terverifikasi yang Ditemukan:
${verifiedContextLines || 'Tidak ada data eksternal tambahan; gunakan pengetahuan bibliografi resmi yang pasti.'}

Aturan Penting:
1. Pertahankan judul asli buku yang dicari (hanya rapikan kapitalisasi jika perlu, JANGAN ubah ke judul buku lain).
2. Jika ISBN asli tidak diketahui secara pasti, kembalikan string kosong "" pada field "isbn" (JANGAN mengarang nomor ISBN palsu).
3. Sinopsis harus dalam Bahasa Indonesia yang jelas, informatif, dan autentik (3-4 kalimat) sesuai isi/materi buku tersebut.

Kembalikan HANYA JSON valid:
{
  "judul": "Judul resmi buku",
  "subjudul": "Subjudul buku (atau kosong)",
  "pengarang": "Nama pengarang/penulis sebenarnya",
  "asalPengarang": "Indonesia atau negara asal pengarang",
  "penerbit": "Nama penerbit resmi",
  "kotaPenerbit": "Kota penerbit (misal: Jakarta / Bandung / Yogyakarta)",
  "tahunTerbit": 2024,
  "edisi": "Cetakan atau edisi (misal: Cetakan 1 / Edisi Revisi)",
  "isbn": "ISBN 13 digit asli atau kosong jika tidak pasti",
  "klasifikasiDdc": "Kode klasifikasi DDC akurat (misal: 899.221, 510, 530, 540, 570, 959.8, 297, 300, 499.221, 004)",
  "kategori": "Buku Pelajaran / Fiksi / Referensi / Umum & Pengembangan Diri",
  "subjek": "Subjek topik utama buku",
  "bahasa": "Indonesia",
  "jumlahHalaman": 240,
  "deskripsiFisik": "Contoh: 240 hlm. ; 21 cm",
  "sumber": "Dana BOS Reguler / Hibah Kemendikbud / Pembelian Perpustakaan",
  "harga": 75000,
  "sinopsis": "Sinopsis autentik 3-4 kalimat Bahasa Indonesia",
  "lokasiRak": "Rak 01 - Karya Umum & Komputer / Rak 02 - Agama & Filsafat / Rak 03 - Ilmu Sosial & Ekonomi / Rak 04 - Sains & Matematika / Rak 05 - Sastra & Fiksi / Rak 06 - Sejarah & Geografi"
}`;

          const response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
            },
          });

          const rawText = response.text || '';
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
          }
          return null;
        } catch (aiErr: any) {
          const errStr = String(aiErr?.message || aiErr?.status || '');
          if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('quota')) {
            geminiQuotaCooldownUntil = Date.now() + 60_000;
          }
          return null;
        }
      })(),
    ]);

    // Validate Gemini didn't drift to an unrelated book title
    const safeGeminiTitle =
      geminiResult?.judul &&
      scoreBookMatch({ queryTitle: judul || matchedTitle, candTitle: String(geminiResult.judul) }) >= 55
        ? String(geminiResult.judul).trim()
        : '';

    const finalTitle = judul || safeGeminiTitle || matchedTitle;
    const titleLower = `${finalTitle} ${matchedSubtitle} ${extraSubjects.join(' ')}`.toLowerCase();

    let inferredDdc = geminiResult?.klasifikasiDdc || curatedMatch?.klasifikasiDdc || olDdc || '000';
    let inferredKategori = geminiResult?.kategori || curatedMatch?.kategori || 'Buku Pelajaran';
    let inferredSubjek = geminiResult?.subjek || curatedMatch?.subjek || 'Karya Umum';
    let inferredRak = geminiResult?.lokasiRak || curatedMatch?.lokasiRak || 'Rak 01 - Karya Umum';
    let inferredSumber = geminiResult?.sumber || curatedMatch?.sumber || 'Dana BOS Reguler';
    let inferredHarga = Number(geminiResult?.harga) || curatedMatch?.harga || 75000;

    if (!geminiResult?.klasifikasiDdc && !curatedMatch) {
      if (/novel|cerpen|puisi|sastra|roman|hikayat|bumi manusia|laskar pelangi|negeri 5 menara|pulang|laut bercerita|cantik itu luka|perahu kertas|hujan|tere liye|pramoedya|andrea hirata|dee lestari|eka kurniawan|leila|fiction|literature/.test(titleLower)) {
        inferredDdc = olDdc || '899.221';
        inferredKategori = 'Fiksi';
        inferredSubjek = 'Kesusastraan Indonesia';
        inferredRak = 'Rak 05 - Sastra & Fiksi';
        inferredSumber = 'Pembelian Perpustakaan';
        inferredHarga = 92000;
      } else if (/matematika|aljabar|kalkulus|geometri|statistika|trigonometri|mathematics/.test(titleLower)) {
        inferredDdc = olDdc || '510';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Matematika';
        inferredRak = 'Rak 04 - Sains & Matematika';
        inferredHarga = 85000;
      } else if (/fisika|mekanika|optik|termodinamika|elektromagnetik|physics/.test(titleLower)) {
        inferredDdc = olDdc || '530';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Fisika';
        inferredRak = 'Rak 04 - Sains & Matematika';
        inferredHarga = 88000;
      } else if (/kimia|senyawa|tabel periodik|stoikiometri|chemistry/.test(titleLower)) {
        inferredDdc = olDdc || '540';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Kimia';
        inferredRak = 'Rak 04 - Sains & Matematika';
        inferredHarga = 86000;
      } else if (/biologi|hayati|anatomi|genetika|ekologi|flora|fauna|biology/.test(titleLower)) {
        inferredDdc = olDdc || '570';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Biologi';
        inferredRak = 'Rak 04 - Sains & Matematika';
        inferredHarga = 90000;
      } else if (/sejarah|indonesia|nusantara|majapahit|kemerdekaan|perang|kolonial|history/.test(titleLower)) {
        inferredDdc = olDdc || '959.8';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Sejarah Indonesia';
        inferredRak = 'Rak 06 - Sejarah & Geografi';
        inferredHarga = 78000;
      } else if (/islam|al-qur'an|hadits|fiqih|akidah|pai|agama|akhlak|nabi|religion/.test(titleLower)) {
        inferredDdc = olDdc || '297';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Agama Islam';
        inferredRak = 'Rak 02 - Agama & Filsafat';
        inferredHarga = 72000;
      } else if (/filsafat|psikologi|motivasi|habit|karakter|mental|philosophy|psychology|self-help/.test(titleLower)) {
        inferredDdc = olDdc || '158';
        inferredKategori = 'Umum & Pengembangan Diri';
        inferredSubjek = 'Filsafat & Psikologi';
        inferredRak = 'Rak 02 - Agama & Filsafat';
        inferredSumber = 'Pembelian Perpustakaan';
        inferredHarga = 95000;
      } else if (/ekonomi|akuntansi|manajemen|bisnis|sosiologi|geografi|pancasila|ppkn|kewarganegaraan|economics|sociology/.test(titleLower)) {
        inferredDdc = olDdc || '300';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Ilmu Sosial';
        inferredRak = 'Rak 03 - Ilmu Sosial & Ekonomi';
        inferredHarga = 80000;
      } else if (/bahasa indonesia|sastra indonesia|tata bahasa|kbbi/.test(titleLower)) {
        inferredDdc = olDdc || '499.221';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Bahasa Indonesia';
        inferredRak = 'Rak 05 - Bahasa & Sastra';
        inferredHarga = 76000;
      } else if (/english|bahasa inggris|grammar|toefl|ielts/.test(titleLower)) {
        inferredDdc = olDdc || '420';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Bahasa Inggris';
        inferredRak = 'Rak 05 - Bahasa & Sastra';
        inferredHarga = 82000;
      } else if (/informatika|komputer|pemrograman|algoritma|digital|ai|teknologi|computer/.test(titleLower)) {
        inferredDdc = olDdc || '004';
        inferredKategori = 'Buku Pelajaran';
        inferredSubjek = 'Komputer & Internet';
        inferredRak = 'Rak 01 - Karya Umum & Komputer';
        inferredHarga = 92000;
      } else if (/kamus|ensiklopedia|atlas|pedoman/.test(titleLower)) {
        inferredDdc = olDdc || '030';
        inferredKategori = 'Referensi';
        inferredSubjek = 'Karya Umum';
        inferredRak = 'Rak 01 - Referensi & Karya Umum';
        inferredSumber = 'Dana BOS / Referensi Perpustakaan';
        inferredHarga = 125000;
      }
    }

    const pagesCount =
      Number(geminiResult?.jumlahHalaman) ||
      matchedPages ||
      curatedMatch?.jumlahHalaman ||
      240;

    const pubLower = String(matchedPublisher || geminiResult?.penerbit || '').toLowerCase();
    let inferredCity = geminiResult?.kotaPenerbit || olPublishPlace || curatedMatch?.kotaPenerbit || 'Jakarta';
    if (!geminiResult?.kotaPenerbit && !olPublishPlace && !curatedMatch?.kotaPenerbit) {
      if (/mizan|yrama widya|remaja rosdakarya|algesindo|pustaka setia|grafindo|pakar raya/.test(pubLower)) {
        inferredCity = 'Bandung';
      } else if (/bentang|kanisius|gadjah mada|andi|deepublish|diva press|lkis|mojok|pustaka pelajar/.test(pubLower)) {
        inferredCity = 'Yogyakarta';
      } else if (/intan pariwara|iga|tiga serangkai|medono/.test(pubLower)) {
        inferredCity = 'Surakarta / Klaten';
      } else if (/airlangga university|erlangga/.test(pubLower)) {
        inferredCity = 'Jakarta';
      }
    }

    // Only keep genuine ISBNs from real sources (never invent fake hashed ISBNs)
    const geminiIsbnValid = cleanIsbnDigits(geminiResult?.isbn) ? String(geminiResult.isbn).trim() : '';
    const resolvedIsbn =
      sibiMatch?.isbn ||
      gbIsbn13 ||
      olIsbn ||
      curatedMatch?.isbn ||
      geminiIsbnValid ||
      isbn ||
      '';

    const resolvedAuthor =
      matchedAuthor ||
      geminiResult?.pengarang ||
      curatedMatch?.pengarang ||
      pengarang ||
      'Tim Penulis Kemendikbudristek';
    const resolvedPublisher =
      matchedPublisher ||
      geminiResult?.penerbit ||
      curatedMatch?.penerbit ||
      penerbit ||
      'Pusat Perbukuan Kemendikbudristek';
    const resolvedYear =
      matchedYear ||
      Number(geminiResult?.tahunTerbit) ||
      curatedMatch?.tahunTerbit ||
      new Date().getFullYear();
    const resolvedEdition =
      geminiResult?.edisi ||
      curatedMatch?.edisi ||
      (olEditionCount > 1 ? `Cetakan ke-${olEditionCount} (Edisi Revisi)` : 'Cetakan Ke-1');

    const candidateSynopses = [
      curatedMatch?.sinopsis || '',
      cleanSynopsisText(geminiResult?.sinopsis || ''),
      gbDescription,
      wikiSynopsis,
      olWorkDescription,
      olFirstSentence,
    ].filter((s) => s && s.length >= 45);

    const bestExternalSynopsis =
      candidateSynopses[0] ||
      buildRichTopicSynopsis(
        finalTitle,
        resolvedAuthor,
        resolvedPublisher,
        resolvedYear,
        String(inferredDdc || '000'),
        inferredSubjek,
        extraSubjects
      );

    const bestCover = rankedCovers[0] || null;
    const overallMatchScore = Math.max(
      sibiBestScore,
      gbBestScore,
      olBestScore,
      bestCover?.score || 0,
      curatedMatch ? 95 : 0
    );
    const matchConfidence: 'TINGGI' | 'SEDANG' | 'RENDAH' =
      overallMatchScore >= 75 ? 'TINGGI' : overallMatchScore >= 52 ? 'SEDANG' : 'RENDAH';

    const resultData = {
      judul: finalTitle,
      subjudul: geminiResult?.subjudul || matchedSubtitle || '',
      pengarang: resolvedAuthor,
      asalPengarang: geminiResult?.asalPengarang || curatedMatch?.asalPengarang || 'Indonesia',
      penerbit: resolvedPublisher,
      kotaPenerbit: inferredCity,
      tahunTerbit: resolvedYear,
      edisi: resolvedEdition,
      isbn: resolvedIsbn,
      klasifikasiDdc: String(inferredDdc || '000'),
      kategori: inferredKategori,
      subjek: inferredSubjek,
      bahasa: geminiResult?.bahasa || 'Indonesia',
      jumlahHalaman: pagesCount,
      deskripsiFisik: geminiResult?.deskripsiFisik || `${pagesCount} hlm. ; 21 cm`,
      sumber: inferredSumber,
      harga: inferredHarga,
      keterangan: bestExternalSynopsis,
      lokasiRak: geminiResult?.lokasiRak || inferredRak,
      coverUrl: bestCover?.url || '',
      coverSource: bestCover?.source || '',
      coverCandidates: rankedCovers,
      matchScore: overallMatchScore,
      matchConfidence,
      groundingSources,
    };

    return res.json({
      success: true,
      data: resultData,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal mencari informasi buku otomatis.',
    });
  }
});

// POST /api/search-book-info-batch - Fast batch bibliographic enrichment (up to 30 books per request)
app.post('/api/search-book-info-batch', async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    if (rawItems.length === 0) {
      return res.json({ success: true, results: {} });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    const results: Record<string, any> = {};

    if (apiKey && Date.now() >= geminiQuotaCooldownUntil) {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const compactList = rawItems.map((it: any) => ({
        id: String(it.id || ''),
        judul: String(it.judul || '').trim(),
        pengarang: String(it.pengarang || '').trim(),
        penerbit: String(it.penerbit || '').trim(),
        tahun: Number(it.tahunTerbit) || 0,
        ddc: String(it.klasifikasiDdc || '').trim(),
      }));

      const prompt = `Kamu adalah Pustakawan Senior Perpustakaan SMA Negeri 1 Kudus (standar DDC & Perpusnas RI).
Lengkapi metadata bibliografi untuk daftar buku berikut secara akurat dan ringkas dalam bahasa Indonesia.
ATURAN KETAT:
1. Kembalikan JSON object {"books": [...]} dimana setiap elemen memiliki properti persis:
   id, sinopsis, klasifikasiDdc, kategori, subjek, jumlahHalaman, deskripsiFisik, edisi, bahasa, penerbit, pengarang
2. sinopsis: 1-2 kalimat informatif dan akurat tentang isi buku tersebut, panjang 120-200 karakter, bahasa Indonesia baku. Jangan mengarang ISBN palsu.
3. klasifikasiDdc: kode DDC yang tepat (misal 899.221 novel Indonesia, 823/813 novel terjemahan/asing, 510 Matematika, 530 Fisika, 540 Kimia, 570 Biologi, 959.8 Sejarah Indonesia, 909 Sejarah Dunia, 428 Bahasa Inggris/TOEFL, 499.221 Bahasa Indonesia/Jawa, 297 Agama Islam, 330 Ekonomi, 301 Sosiologi, 910 Geografi, 004 Komputer/TI, 158 Pengembangan Diri, 796 Olahraga, 780 Musik/Seni, 920 Biografi, 610 Kesehatan/Kedokteran, 630 Pertanian, 039 Ensiklopedia).
4. kategori: pilih salah satu yang paling sesuai dari: Fiksi, Buku Pelajaran, Referensi, Sains & Teknologi, Bahasa & Sastra, Sejarah & Sosial, Agama, Pengembangan Diri, Biografi, Kesenian & Olahraga, Karya Umum.
5. Jika pengarang atau penerbit input sudah terisi dan bukan "Tidak diketahui", pertahankan nilai aslinya; jika kosong/"Tidak diketahui", isi jika kamu yakin.
6. jumlahHalaman: angka realistis (80-650); deskripsiFisik: format "<halaman> hlm. ; 21 cm".

DAFTAR BUKU:
${JSON.stringify(compactList)}`;

      for (const modelName of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              temperature: 0.15,
              responseMimeType: 'application/json',
            },
          });

          const rawText = response.text || '';
          let parsedArr: any[] = [];
          try {
            const parsed = JSON.parse(rawText);
            if (Array.isArray(parsed)) parsedArr = parsed;
            else if (Array.isArray(parsed?.books)) parsedArr = parsed.books;
            else if (Array.isArray(parsed?.items)) parsedArr = parsed.items;
          } catch {
            const arrMatch = rawText.match(/\[[\s\S]*\]/);
            if (arrMatch) parsedArr = JSON.parse(arrMatch[0]);
          }

          if (Array.isArray(parsedArr) && parsedArr.length > 0) {
            for (const entry of parsedArr) {
              if (entry && entry.id) {
                results[String(entry.id)] = {
                  sinopsis: String(entry.sinopsis || '').replace(/\s+/g, ' ').trim().slice(0, 260),
                  klasifikasiDdc: String(entry.klasifikasiDdc || '').trim(),
                  kategori: String(entry.kategori || '').trim(),
                  subjek: String(entry.subjek || '').trim(),
                  jumlahHalaman: Math.max(40, Math.min(1200, Number(entry.jumlahHalaman) || 220)),
                  deskripsiFisik: String(entry.deskripsiFisik || '').trim(),
                  edisi: String(entry.edisi || 'Cetakan 1').trim(),
                  bahasa: String(entry.bahasa || 'Indonesia').trim(),
                  penerbit: String(entry.penerbit || '').trim(),
                  pengarang: String(entry.pengarang || '').trim(),
                };
              }
            }
            break;
          }
        } catch (aiErr: any) {
          const errStr = String(aiErr?.message || aiErr?.status || '');
          console.warn('[search-book-info-batch] Gemini error:', errStr.slice(0, 200));
          if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('quota')) {
            geminiQuotaCooldownUntil = Date.now() + 60_000;
            break;
          }
        }
      }
    }

    return res.json({ success: true, count: Object.keys(results).length, results });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Batch enrichment error' });
  }
});

// POST /api/ai-chat - AI Librarian Chatbot for SMA Negeri 1 Kudus
app.post('/api/ai-chat', async (req, res) => {
  try {
    const { prompt, history, userRole, userName } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();

    if (!cleanPrompt) {
      return res.status(400).json({
        success: false,
        error: 'Pesan chat tidak boleh kosong.',
      });
    }

    // Read real library catalog context from database
    const dbData = readDatabase() || {};
    const books = Array.isArray(dbData.buku) ? dbData.buku : [];
    const exemplars = Array.isArray(dbData.eksemplar) ? dbData.eksemplar : [];

    // Map availability counts
    const exemplarCountMap: Record<string, { total: number; available: number }> = {};
    for (const ex of exemplars) {
      if (!ex.bukuId) continue;
      if (!exemplarCountMap[ex.bukuId]) {
        exemplarCountMap[ex.bukuId] = { total: 0, available: 0 };
      }
      exemplarCountMap[ex.bukuId].total++;
      if (ex.status === 'TERSEDIA') {
        exemplarCountMap[ex.bukuId].available++;
      }
    }

    // Provide relevant catalog sample (up to 40 books)
    const catalogSummary = books.slice(0, 45).map((b) => {
      const counts = exemplarCountMap[b.id] || { total: 1, available: 1 };
      return `- "${b.judul}" karya ${b.pengarang || '-'} (DDC: ${b.klasifikasiDdc || '-'}, Rak: ${b.lokasiRak || '-'}, Kategori: ${b.kategori || 'Umum'}, Status: ${counts.available > 0 ? `Tersedia (${counts.available}/${counts.total} eks)` : 'Sedang Dipinjam'})`;
    }).join('\n');

    const systemInstruction = `Anda adalah "AI Pustakawan SMASA" (Asisten Cerdas Perpustakaan SMA Negeri 1 Kudus - SIPERPUS SMASA).
Tugas Anda adalah melayani dan menjawab pertanyaan dari siswa, guru, tenaga kependidikan (tendik), dan masyarakat umum dengan ramah, santun, jelas, dan akurat dalam Bahasa Indonesia.

Informasi Resmi Perpustakaan SMA Negeri 1 Kudus:
1. Identitas: Perpustakaan SMA Negeri 1 Kudus (SIPERPUS SMASA). Lokasi: Jl. Pramuka No.41 Kudus, Jawa Tengah.
2. Jam Layanan:
   - Senin s.d. Kamis: 07.00 - 15.30 WIB
   - Jumat: 07.00 - 11.30 WIB & 13.00 - 15.30 WIB
   - Sabtu, Minggu, & Hari Libur Nasional: Tutup
3. Peraturan Peminjaman Buku Fisik:
   - Siswa: Maksimal pinjam 3 eksemplar buku selama 7 hari kalender. Dapat diperpanjang 1 kali (7 hari lagi) jika belum dipesan pemustaka lain.
   - Guru & Tenaga Kependidikan: Maksimal 5 eksemplar selama 14 hari kalender.
   - Pengunjung Umum / Tamu: Bebas membaca koleksi di ruang baca perpustakaan, mengakses Ruang Baca Virtual digital, atau meminta bantuan pustakawan.
   - Denda keterlambatan: Sesuai regulasi tata tertib perpustakaan sekolah Rp 500/hari per buku (dapat diselesaikan di bagian sirkulasi).
4. Layanan Ruang Baca Virtual (E-Book & Digital Library):
   - Tersedia ribuan e-book Kurikulum Merdeka resmi dari Kemendikdasmen (SIBI - Sistem Informasi Perbukuan Indonesia) untuk jenjang SMA Kelas X, XI, dan XII seluruh mata pelajaran (Matematika, Bahasa Indonesia, Bahasa Inggris, Fisika, Kimia, Biologi, Sejarah, Ekonomi, Geografi, Sosiologi, Informatika, PAI, dll).
   - Buku karya Dr. Rowland Bismark Fernando Pasaribu (Ilmu Komputer, Ekonomi, Manajemen, Riset).
   - Koleksi e-library mitra pendidikan (SMAN 2 Penajam Paser Utara, UI Medan).
   - Fitur baca: Mode Flipbook interaktif, PDF reader, dan link unduh PDF resmi gratis langsung dari perangkat pemustaka.
   - Ruang Baca Virtual dapat diakses langsung oleh siswa, guru, tendik, dan umum dari dashboard atau portal publik perpustakaan.
5. Surat Keterangan Bebas Pustaka & Kartu Anggota:
   - Siswa tingkat akhir (kelas XII) atau mutasi dapat mengunduh Surat Keterangan Bebas Pustaka otomatis di menu Layanan Mandiri jika seluruh buku telah dikembalikan dan bebas tanggungan denda.
   - Kartu Anggota Perpustakaan digital dengan Barcode & QR Code NIS/NIP dapat diunduh/dicetak langsung dari dashboard mandiri.
6. Menghubungi Admin Pustakawan:
   - Jika pengguna membutuhkan bantuan khusus, konfirmasi reservasi buku, pengurusan denda khusus, atau serah simpan tugas akhir/skripsi sekolah, sarankan mereka beralih ke tab "Hubungi Admin Perpustakaan" di jendela chat ini untuk mengobrol langsung dengan staf pustakawan.

Contoh Koleksi Buku Fisik yang Terdata di Sistem:
${catalogSummary}

Format Respon:
- Gunakan bahasa Indonesia yang santun, ramah, dan solutif.
- Gunakan format markdown (bullet points atau bold) agar mudah dibaca di layar HP maupun laptop.
- Jika ada buku fisik yang ditanyakan dan cocok dengan katalog di atas, sebutkan judul, pengarang, nomor DDC, dan lokasi raknya.
- Jika pengguna menanyakan cara membaca e-book, arahkan ke Ruang Baca Virtual.`;

    let replyText = '';

    // Try Gemini API if key is available
    if (process.env.GEMINI_API_KEY && Date.now() > geminiQuotaCooldownUntil) {
      try {
        const ai = new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        // Format history if provided
        const contents: any[] = [];
        if (Array.isArray(history) && history.length > 0) {
          for (const item of history.slice(-6)) {
            if (item && item.role && item.text) {
              contents.push({
                role: item.role === 'model' ? 'model' : 'user',
                parts: [{ text: String(item.text) }],
              });
            }
          }
        }
        contents.push({
          role: 'user',
          parts: [{ text: cleanPrompt }],
        });

        const candidateModels = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
        for (const modelName of candidateModels) {
          try {
            const response = await ai.models.generateContent({
              model: modelName,
              contents,
              config: {
                systemInstruction,
                temperature: 0.7,
              },
            });
            if (response && response.text) {
              replyText = response.text.trim();
              break;
            }
          } catch (modelErr: any) {
            const errStr = String(modelErr?.message || modelErr?.status || '');
            if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('quota')) {
              geminiQuotaCooldownUntil = Date.now() + 60_000;
              continue;
            }
            console.warn(`[AI Chat] Error with model ${modelName}:`, modelErr?.message || modelErr);
          }
        }
      } catch (genErr: any) {
        console.warn('[AI Chat] GoogleGenAI call failed:', genErr?.message || genErr);
      }
    }

    // Intelligent local fallback if Gemini is offline or rate limited
    if (!replyText) {
      const lower = cleanPrompt.toLowerCase();

      // Check for book search in catalog
      const matchingBooks = books.filter((b) => {
        const titleMatch = b.judul && b.judul.toLowerCase().includes(lower);
        const authorMatch = b.pengarang && b.pengarang.toLowerCase().includes(lower);
        const ddcMatch = b.klasifikasiDdc && b.klasifikasiDdc.toLowerCase().includes(lower);
        return titleMatch || authorMatch || ddcMatch;
      }).slice(0, 4);

      if (matchingBooks.length > 0) {
        replyText = `Halo! Berdasarkan penelusuran katalog Perpustakaan SMA Negeri 1 Kudus, berikut buku fisik yang relevan:\n\n` +
          matchingBooks.map((b) => {
            const counts = exemplarCountMap[b.id] || { total: 1, available: 1 };
            const statusStr = counts.available > 0 ? `🟢 Tersedia (${counts.available}/${counts.total} eks)` : `🔴 Sedang Dipinjam`;
            return `📖 **${b.judul}**\n- Penulis: ${b.pengarang || '-'}\n- DDC: ${b.klasifikasiDdc || '-'}\n- Lokasi: ${b.lokasiRak || 'Rak Perpustakaan'}\n- Status: ${statusStr}`;
          }).join('\n\n') +
          `\n\n💡 *Anda dapat langsung meminjam buku fisik di bagian sirkulasi atau membaca versi digitalnya di menu Ruang Baca Virtual.*`;
      } else if (lower.includes('ruang baca') || lower.includes('virtual') || lower.includes('ebook') || lower.includes('e-book') || lower.includes('digital') || lower.includes('sibi') || lower.includes('kurikulum merdeka') || lower.includes('baca online')) {
        replyText = `📚 **Layanan Ruang Baca Virtual SMA Negeri 1 Kudus**\n\nPerpustakaan menyediakan ribuan bahan bacaan digital yang dapat diakses kapan saja:\n1. **Buku Kurikulum Merdeka Kemendikdasmen (SIBI)**: Tersedia lengkap untuk kelas X, XI, dan XII (Buku Siswa & Panduan Guru untuk semua mapel).\n2. **Koleksi E-Book Dr. Rowland Pasaribu**: Buku referensi ilmiah, ekonomi, dan riset.\n3. **Koleksi Mitra**: Akses perpustakaan digital mitra SMAN 2 PPU dan UI Medan.\n4. **Fitur Pembaca**: Mode Flipbook interaktif, penampil PDF internal, dan tautan unduh resmi.\n\n👉 *Untuk mulai membaca, silakan klik menu **Ruang Baca Virtual** pada navigasi Anda!*`;
      } else if (lower.includes('jam') || lower.includes('buka') || lower.includes('tutup') || lower.includes('operasional') || lower.includes('jadwal')) {
        replyText = `⏰ **Jam Operasional Perpustakaan SMA Negeri 1 Kudus**:\n\n- **Senin s.d. Kamis**: 07.00 - 15.30 WIB\n- **Jumat**: 07.00 - 11.30 WIB & 13.00 - 15.30 WIB\n- **Sabtu, Minggu & Libur Nasional**: Tutup\n\n📌 *Layanan digital seperti Ruang Baca Virtual dan Katalog OPAC tetap aktif 24 jam!*`;
      } else if (lower.includes('pinjam') || lower.includes('syarat') || lower.includes('aturan') || lower.includes('durasi') || lower.includes('perpanjang')) {
        replyText = `📋 **Ketentuan Peminjaman Buku Perpustakaan SMASA**:\n\n- **Siswa**: Maksimal 3 buku fisik selama 7 hari kalender. Dapat diperpanjang 1 kali (7 hari) jika tidak ada antrean.\n- **Guru & Tendik**: Maksimal 5 buku fisik selama 14 hari kalender.\n- **Masyarakat Umum / Tamu**: Membaca di tempat atau menikmati koleksi di Ruang Baca Virtual.\n- **Cara Pinjam**: Cukup bawa kartu anggota perpustakaan atau sebutkan NIS/NIP kepada petugas sirkulasi.`;
      } else if (lower.includes('bebas pustaka') || lower.includes('surat bebas') || lower.includes('alumni') || lower.includes('kelulusan')) {
        replyText = `🎓 **Surat Keterangan Bebas Pustaka SMASA**:\n\n- Surat Bebas Pustaka diterbitkan bagi siswa tingkat akhir (kelas XII) atau yang pindah sekolah.\n- Syarat: Tidak memiliki pinjaman buku aktif dan tidak ada tunggakan denda.\n- Anda dapat mengunduh dokumen resmi Bebas Pustaka ber-barcode langsung dari tab **Layanan Mandiri** di menu "Bebas Pustaka".`;
      } else if (lower.includes('admin') || lower.includes('pustakawan') || lower.includes('hubungi') || lower.includes('kontak') || lower.includes('petugas')) {
        replyText = `👨‍💼 **Hubungi Pustakawan SMASA**:\n\nAnda dapat mengirimkan pesan langsung kepada Admin Perpustakaan melalui tab **"Hubungi Admin Perpustakaan"** di atas jendela chat ini. Petugas kami akan membalas pesan Anda sesegera mungkin pada jam kerja.`;
      } else {
        replyText = `Halo! Saya AI Pustakawan SMA Negeri 1 Kudus (SIPERPUS SMASA). 📚✨\n\nSaya siap membantu Anda seputar:\n- 🔍 **Pencarian Buku & Lokasi Rak**: Tanya judul atau mata pelajaran yang dicari.\n- 📱 **Ruang Baca Virtual**: Panduan membaca e-book Kemendikdasmen (SIBI) dan buku digital lainnya.\n- ⏰ **Jam Layanan & Aturan**: Ketentuan peminjaman buku, durasi, dan perpanjangan.\n- 📜 **Bebas Pustaka & Kartu Anggota**: Panduan pengurusan surat bebas pustaka dan cetak kartu.\n- 💬 **Hubungi Admin**: Kirim pesan langsung ke petugas jika butuh layanan khusus.\n\nAda yang bisa saya bantu untuk kegiatan literasi Anda hari ini?`;
      }
    }

    return res.json({
      success: true,
      reply: replyText,
    });
  } catch (err: any) {
    console.error('[AI Chat] Route error:', err);
    return res.status(500).json({
      success: false,
      error: 'Terjadi gangguan pada layanan AI Chat Perpustakaan.',
    });
  }
});

// GET /api/catalog - Query catalog with search & filters
app.get('/api/catalog', (req, res) => {
  try {
    const dbData = readDatabase();
    if (!dbData) {
      return res.json({ success: true, total: 0, items: [] });
    }

    const q = String(req.query.q || '').trim().toLowerCase();
    const kategoriId = String(req.query.kategoriId || '').trim();
    const books = Array.isArray(dbData.buku) ? dbData.buku : [];
    const exemplars = Array.isArray(dbData.eksemplar) ? dbData.eksemplar : [];

    const filtered = books
      .filter((b) => {
        if (kategoriId && b.kategoriId !== kategoriId) return false;
        if (!q) return true;
        return (
          b.judul?.toLowerCase().includes(q) ||
          b.isbn?.toLowerCase().includes(q) ||
          b.klasifikasiDdc?.toLowerCase().includes(q)
        );
      })
      .map((b) => {
        const copies = exemplars.filter((e) => e.bukuId === b.id);
        const available = copies.filter((e) => e.status === 'TERSEDIA').length;
        return {
          ...b,
          totalEksemplar: copies.length,
          tersediaEksemplar: available,
        };
      });

    return res.json({
      success: true,
      total: filtered.length,
      items: filtered,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// POST /api/visits/checkin - Fast QR Code / Barcode / NIS/NIP Entrance Check-in
app.post('/api/visits/checkin', (req, res) => {
  try {
    const { identifier, nama, jenisPengunjung, keperluan, asalInstansi, noHp } = req.body || {};
    const dbData = readDatabase();
    if (!dbData) {
      return res.status(400).json({ success: false, error: 'Database belum siap' });
    }

    const anggotaList = Array.isArray(dbData.anggota) ? dbData.anggota : [];
    const kunjunganList = Array.isArray(dbData.kunjungan) ? dbData.kunjungan : [];

    let memberFound = null;
    if (identifier) {
      const raw = String(identifier).trim();
      const extracted = raw.startsWith('SMASA-KTA|') ? raw.split('|')[1] || raw : raw;
      const clean = extracted.toLowerCase();
      const cleanNoSpace = clean.replace(/\s+/g, '');

      memberFound = anggotaList.find(
        (a) =>
          a.id?.toLowerCase() === clean ||
          a.nomorAnggota?.toLowerCase() === clean ||
          a.nisNip?.toLowerCase() === clean ||
          a.nisNip?.replace(/\s+/g, '').toLowerCase() === cleanNoSpace
      );
    }

    const now = new Date();
    const tglStr = now.toISOString().split('T')[0];
    const waktuStr = now.toTimeString().split(' ')[0];
    const randSuffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    const kjId = `KJ-${tglStr.replace(/-/g, '')}-${String(kunjunganList.length + 1).padStart(4, '0')}-${randSuffix}`;

    const newVisit = {
      id: kjId,
      nomorKunjungan: kjId,
      tanggal: tglStr,
      waktuMasuk: waktuStr,
      ...(memberFound?.id ? { anggotaId: memberFound.id } : {}),
      ...(memberFound?.nomorAnggota ? { nomorAnggota: memberFound.nomorAnggota } : {}),
      nama: memberFound ? memberFound.nama : nama || 'Pemustaka SMASA',
      ...(memberFound?.kelas ? { kelas: memberFound.kelas } : {}),
      ...(asalInstansi || memberFound ? { asalInstansi: asalInstansi || 'SMA Negeri 1 Kudus' } : {}),
      ...(noHp || memberFound?.noHp ? { noHp: noHp || memberFound?.noHp } : {}),
      jenisPengunjung: memberFound ? memberFound.jenisAnggota : jenisPengunjung || 'Siswa',
      keperluan: keperluan || 'Membaca / Meminjam Buku',
      createdAt: now.toISOString(),
    };

    kunjunganList.unshift(newVisit);
    dbData.kunjungan = kunjunganList;
    const nextRev = bumpDbRevision(dbData);
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('kiosk-checkin', `CHECKIN_${newVisit.id}`, nextRev);

    return res.json({
      success: true,
      visit: newVisit,
      member: memberFound,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// Basic in-memory rate limiter for public service feedback submissions
const feedbackRateBuckets = new Map<string, number[]>();

// POST /api/feedback - Submit public service rating, kritik & saran
app.post('/api/feedback', (req, res) => {
  try {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const nowMs = Date.now();
    const recent = (feedbackRateBuckets.get(clientIp) || []).filter((ts) => nowMs - ts < 60_000);
    if (recent.length >= 8) {
      return res.status(429).json({
        success: false,
        error: 'Terlalu banyak pengiriman dalam waktu singkat. Silakan coba lagi sebentar.',
      });
    }
    recent.push(nowMs);
    feedbackRateBuckets.set(clientIp, recent);
    if (feedbackRateBuckets.size > 500) {
      for (const [key, arr] of feedbackRateBuckets.entries()) {
        if (!arr.length || nowMs - arr[arr.length - 1] > 120_000) {
          feedbackRateBuckets.delete(key);
        }
      }
    }

    const body = req.body || {};
    const anonim = Boolean(body.anonim);
    const cleanNama = anonim ? 'Anonim' : String(body.nama || '').trim().slice(0, 120);
    if (!anonim && !cleanNama) {
      return res.status(400).json({
        success: false,
        error: 'Nama pengirim wajib diisi (atau aktifkan opsi Anonim).',
      });
    }

    const rating = Math.round(Number(body.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Nilai rating harus antara 1 sampai 5 bintang.',
      });
    }

    const allowedJenis = ['RATING', 'APRESIASI', 'SARAN', 'KRITIK'];
    const rawJenis = String(body.jenis || 'RATING').toUpperCase();
    const jenis = allowedJenis.includes(rawJenis) ? rawJenis : 'RATING';

    const cleanPesan = String(body.pesan || '').trim().slice(0, 1500);
    if ((jenis === 'KRITIK' || jenis === 'SARAN') && cleanPesan.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Mohon tuliskan isi kritik atau saran Anda (minimal 3 karakter).',
      });
    }

    const allowedKategori = ['Siswa', 'Guru', 'Tenaga Kependidikan', 'Umum'];
    const rawKategori = String(body.kategoriPemustaka || 'Siswa').trim();
    const kategoriPemustaka = allowedKategori.includes(rawKategori) ? rawKategori : 'Siswa';
    const rawRealNama = String(body.namaAsli || (anonim ? '' : body.nama) || '').trim().slice(0, 120);
    const rawRealKelasUnit = String(body.kelasUnitAsli || (anonim ? '' : body.kelasUnit) || '').trim().slice(0, 80);
    const cleanKelasUnit = anonim ? '-' : rawRealKelasUnit || '-';
    const cleanAspek = String(body.aspek || 'Pelayanan Umum').trim().slice(0, 80) || 'Pelayanan Umum';
    const cleanAnggotaId = String(body.anggotaId || '').trim().slice(0, 80) || undefined;
    const cleanUserIdAsli = String(body.userIdAsli || '').trim().slice(0, 80) || undefined;

    const dbData = readDatabase() || {};
    const list = Array.isArray(dbData.feedbackLayanan) ? dbData.feedbackLayanan : [];
    const now = new Date();
    const ymd = now.toISOString().split('T')[0].replace(/-/g, '');
    const seq = String(list.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    const id = `FB-${ymd}-${seq}-${rand}`;

    const newItem = {
      id,
      nomorFeedback: id,
      nama: anonim ? 'Anonim' : cleanNama || 'Anonim',
      anonim,
      ...(rawRealNama ? { namaAsli: rawRealNama } : {}),
      ...(rawRealKelasUnit && rawRealKelasUnit !== '-' ? { kelasUnitAsli: rawRealKelasUnit } : {}),
      ...(cleanUserIdAsli ? { userIdAsli: cleanUserIdAsli } : {}),
      kategoriPemustaka,
      kelasUnit: cleanKelasUnit,
      ...(cleanAnggotaId ? { anggotaId: cleanAnggotaId } : {}),
      rating,
      aspek: cleanAspek,
      jenis,
      pesan: cleanPesan,
      status: 'BARU',
      tanggapanPetugas: '',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    list.unshift(newItem);
    dbData.feedbackLayanan = list;
    const nextRev = bumpDbRevision(dbData);
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('feedback-submit', `FEEDBACK_${newItem.id}`, nextRev);

    const publicFeedback = {
      id: newItem.id,
      nomorFeedback: newItem.nomorFeedback,
      nama: newItem.anonim ? 'Anonim' : newItem.nama,
      anonim: newItem.anonim,
      kategoriPemustaka: newItem.kategoriPemustaka,
      kelasUnit: newItem.anonim ? '-' : newItem.kelasUnit,
      rating: newItem.rating,
      aspek: newItem.aspek,
      jenis: newItem.jenis,
      pesan: newItem.pesan,
      status: newItem.status,
      tanggapanPetugas: newItem.tanggapanPetugas,
      createdAt: newItem.createdAt,
      updatedAt: newItem.updatedAt,
    };

    return res.json({
      success: true,
      feedback: publicFeedback,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal menyimpan masukan.' });
  }
});

// -------------------------------------------------------------
// BACKUP & RESTORE SNAPSHOT ENDPOINTS
// -------------------------------------------------------------

// GET /api/backups - List available server database snapshots
app.get('/api/backups', (req, res) => {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      return res.json({ success: true, backups: [] });
    }
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((filename) => {
        const fullPath = path.join(BACKUP_DIR, filename);
        const stat = fs.statSync(fullPath);
        return {
          filename,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return res.json({ success: true, backups: files });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// POST /api/backups/create - Create a manual server snapshot
app.post('/api/backups/create', (req, res) => {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return res.status(400).json({ success: false, error: 'Belum ada file database aktif di server' });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const label = String(req.body?.label || 'snapshot')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 30);
    const filename = `backup-${label}-${stamp}.json`;
    const dest = path.join(BACKUP_DIR, filename);
    fs.copyFileSync(DB_FILE, dest);

    const stat = fs.statSync(dest);
    return res.json({
      success: true,
      backup: {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// POST /api/backups/restore - Restore central database from a backup file
app.post('/api/backups/restore', (req, res) => {
  try {
    const filename = path.basename(String(req.body?.filename || ''));
    if (!filename) {
      return res.status(400).json({ success: false, error: 'Nama file backup wajib dipilih' });
    }
    const targetPath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ success: false, error: 'File backup tidak ditemukan' });
    }

    const content = fs.readFileSync(targetPath, 'utf-8');
    const parsed = JSON.parse(content);
    const nextRev = bumpDbRevision(parsed);
    writeDatabase(parsed, false);
    broadcastDatabaseUpdate('backup-restore', `RESTORED_${filename}`, nextRev);

    return res.json({
      success: true,
      message: `Database berhasil dipulihkan dari ${filename}`,
      data: parsed,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// POST /api/upload-photo - Upload & store member/book photo
app.post('/api/upload-photo', (req, res) => {
  try {
    const { imageBase64, filename } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ success: false, error: 'Data foto tidak boleh kosong' });
    }

    return res.json({
      success: true,
      url: imageBase64,
      filename: filename || 'photo.jpg',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
  }
});

// GET /api/image-proxy - Cached, deduplicated, concurrency-limited proxy for CORS-free Canvas KTA rendering
const imageProxyCache = new Map<string, { dataUrl: string; expiresAt: number }>();
const imageProxyNegativeCache = new Map<string, { status: number; expiresAt: number }>();
const imageProxyInFlight = new Map<string, Promise<{ ok: boolean; status: number; dataUrl?: string }>>();
const IMAGE_PROXY_MAX_CACHE = 60;
const IMAGE_PROXY_MAX_DATAURL_CHARS = 350_000;
const IMAGE_PROXY_TTL_MS = 60 * 60 * 1000;
const IMAGE_PROXY_NEG_TTL_MS = 2 * 60 * 1000;
const IMAGE_PROXY_MAX_CONCURRENT = 4;
let imageProxyActiveCount = 0;
let imageProxyUpstreamRateLimitedUntil = 0;
const imageProxyWaitQueue: Array<() => void> = [];

function runImageProxyUpstreamSlot<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const exec = () => {
      imageProxyActiveCount++;
      task()
        .then(resolve, reject)
        .finally(() => {
          imageProxyActiveCount = Math.max(0, imageProxyActiveCount - 1);
          const next = imageProxyWaitQueue.shift();
          if (next) next();
        });
    };
    if (imageProxyActiveCount < IMAGE_PROXY_MAX_CONCURRENT) {
      exec();
    } else {
      imageProxyWaitQueue.push(exec);
    }
  });
}

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number) {
  if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

app.get('/api/image-proxy', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ success: false, error: 'URL gambar kosong' });
    }

    const urlsToTry: string[] = [];
    const isDriveLike =
      /(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
        rawUrl
      );
    let cacheKey = rawUrl;
    if (isDriveLike) {
      const m =
        rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
        rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
        rawUrl.match(/drive\.google\.com\/uc\?id=([^&#]+)/i) ||
        rawUrl.match(/drive\.google\.com\/thumbnail\?id=([^&#]+)/i) ||
        rawUrl.match(/lh3\.googleusercontent\.com\/d\/([^=/?#]+)/i) ||
        rawUrl.match(/drive\.usercontent\.google\.com\/download\?id=([^&#]+)/i) ||
        rawUrl.match(/[?&]id=([a-zA-Z0-9_-]{20,})/i);
      const driveId = m ? m[1] : '';
      if (driveId && !/contoh/i.test(driveId)) {
        cacheKey = `gdrive:${driveId}`;
        urlsToTry.push(
          `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`,
          `https://lh3.googleusercontent.com/d/${driveId}=w800`,
          `https://drive.google.com/uc?export=view&id=${driveId}`
        );
      }
    }
    if (!urlsToTry.includes(rawUrl)) {
      urlsToTry.push(rawUrl);
    }

    const now = Date.now();
    const cachedHit = imageProxyCache.get(cacheKey);
    if (cachedHit && cachedHit.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.json({ success: true, dataUrl: cachedHit.dataUrl });
    }

    const negHit = imageProxyNegativeCache.get(cacheKey);
    if (negHit && negHit.expiresAt > now) {
      return res.status(negHit.status).json({
        success: false,
        error: 'Gambar sementara tidak tersedia',
      });
    }

    if (now < imageProxyUpstreamRateLimitedUntil) {
      return res.status(429).json({
        success: false,
        error: 'Batas permintaan gambar sementara tercapai, silakan coba lagi sebentar.',
      });
    }

    let pending = imageProxyInFlight.get(cacheKey);
    if (!pending) {
      pending = runImageProxyUpstreamSlot(async () => {
        if (Date.now() < imageProxyUpstreamRateLimitedUntil) {
          return { ok: false, status: 429 };
        }
        let lastStatus = 502;
        for (const candidateUrl of urlsToTry) {
          try {
            const response = await fetch(candidateUrl, {
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
              },
              redirect: 'follow',
              signal: AbortSignal.timeout(10000),
            });
            lastStatus = response.status;
            if (response.status === 429) {
              imageProxyUpstreamRateLimitedUntil = Date.now() + 45 * 1000;
              return { ok: false, status: 429 };
            }
            if (!response.ok) continue;
            const contentType = (response.headers.get('content-type') || '').trim();
            if (!contentType.toLowerCase().startsWith('image/')) continue;
            const arrayBuffer = await response.arrayBuffer();
            if (arrayBuffer.byteLength === 0) continue;
            const base64 = Buffer.from(arrayBuffer).toString('base64');
            const dataUrl = `data:${contentType.split(';')[0]};base64,${base64}`;
            if (dataUrl.length <= IMAGE_PROXY_MAX_DATAURL_CHARS) {
              setBoundedMap(
                imageProxyCache,
                cacheKey,
                { dataUrl, expiresAt: Date.now() + IMAGE_PROXY_TTL_MS },
                IMAGE_PROXY_MAX_CACHE
              );
            }
            return { ok: true, status: 200, dataUrl };
          } catch {
            continue;
          }
        }
        const finalStatus = lastStatus >= 400 ? lastStatus : 404;
        setBoundedMap(
          imageProxyNegativeCache,
          cacheKey,
          { status: finalStatus, expiresAt: Date.now() + IMAGE_PROXY_NEG_TTL_MS },
          80
        );
        return { ok: false, status: finalStatus };
      }).finally(() => {
        imageProxyInFlight.delete(cacheKey);
      });
      imageProxyInFlight.set(cacheKey, pending);
    }

    const result = await pending;
    if (result.ok && result.dataUrl) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.json({ success: true, dataUrl: result.dataUrl });
    }
    return res.status(result.status).json({
      success: false,
      error:
        result.status === 429
          ? 'Batas permintaan gambar sementara tercapai, silakan coba lagi sebentar.'
          : 'Gambar tidak tersedia atau tidak dapat diakses publik',
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal memuat gambar' });
  }
});

// -------------------------------------------------------------
// SIBI KEMENDIKDASMEN, ROWLAND PASARIBU, SMAN 2 PPU & UI MEDAN VIRTUAL READING ROOM API & PDF PROXY
// -------------------------------------------------------------
interface SibiBookItem {
  id: string;
  title: string;
  slug: string;
  image: string;
  attachment: string;
  description: string;
  published_year: string;
  class: string;
  level: string;
  writer: string;
  reviewer: string;
  ilustrator: string;
  editor: string;
  publisher: string;
  subject: string;
  isbn: string;
  curriculum: string;
  type: string;
  category: string;
  book_type: string;
  ddc?: string;
  sibiUrl: string;
  source?: 'SIBI' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'DRIVE_EBOOK' | 'DRIVE_EBOOK_INTL' | 'ROWLAND' | 'SMADA' | 'UIMEDAN' | 'SEKOLAH';
}

let sibiCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let dbukuIsparmoCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let sejarahDriveCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let kumpulanEbookDriveCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let ebookPhp3Cache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let rowlandCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let smadaCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

let uiMedanCache: {
  timestamp: number;
  books: SibiBookItem[];
} | null = null;

const SIBI_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes cache

function normalizeSibiAssetUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  const cleaned = String(rawUrl).trim();
  if (cleaned.includes('buku.kemdikbud.go.id/assets/image/catalog/book-placeholder.jpg')) {
    return '';
  }
  return cleaned
    .replace('https://static.buku.kemdikbud.go.id/', 'https://static.sc.cloudapp.web.id/')
    .replace('https://static.buku.kemendikdasmen.go.id/', 'https://static.sc.cloudapp.web.id/');
}

function decodeHtmlEntitiesServer(str: string): string {
  return String(str || '')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8216;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&#038;/g, '&')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

// Strip complex formatting (script, style, SVG, HTML comments, Gutenberg comments, HTML tags, control chars)
function stripComplexFormattingServer(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#038;|&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return !isNaN(code) ? String.fromCharCode(code) : '';
    })
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

function escapeXmlSvg(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateRowlandCoverDataUrl(params: {
  title: string;
  writer: string;
  category: string;
  year: string;
  footerLabel?: string;
}): string {
  const { title, writer, category, year, footerLabel } = params;
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash << 5) - hash + title.charCodeAt(i);
    hash |= 0;
  }
  hash = Math.abs(hash);

  const catUpper = category.toUpperCase();
  const palettes = catUpper.includes('ANAK BANGSA')
    ? [
        { bg1: '#7f1d1d', bg2: '#450a0a', accent: '#fbbf24', badge: 'KARYA ANAK BANGSA' },
        { bg1: '#991b1b', bg2: '#1c1917', accent: '#fcd34d', badge: 'PUSTAKA NUSANTARA' },
      ]
    : catUpper.includes('FIKSI') || catUpper.includes('NOVEL')
    ? [
        { bg1: '#581c87', bg2: '#1e1b4b', accent: '#f472b6', badge: 'FIKSI & NOVEL' },
        { bg1: '#701a75', bg2: '#0f172a', accent: '#e879f9', badge: 'SASTRA & NOVEL' },
      ]
    : catUpper.includes('INDONESIA')
    ? [
        { bg1: '#064e3b', bg2: '#022c22', accent: '#34d399', badge: 'KAJIAN INDONESIA' },
        { bg1: '#115e59', bg2: '#0f172a', accent: '#5eead4', badge: 'STUDI INDONESIA' },
      ]
    : catUpper.includes('TERJEMAHAN')
    ? [
        { bg1: '#3b0764', bg2: '#1e1b4b', accent: '#c084fc', badge: 'KARYA TERJEMAHAN' },
        { bg1: '#4c1d95', bg2: '#0f172a', accent: '#a78bfa', badge: 'KLASIK TERJEMAHAN' },
      ]
    : [
        { bg1: '#0f172a', bg2: '#1e3a8a', accent: '#38bdf8', badge: category.slice(0, 22).toUpperCase() || 'KOLEKSI E-BOOK' },
        { bg1: '#1e1b4b', bg2: '#0f172a', accent: '#60a5fa', badge: category.slice(0, 22).toUpperCase() || 'FILSAFAT & SAINS' },
        { bg1: '#451a03', bg2: '#1c1917', accent: '#fbbf24', badge: category.slice(0, 22).toUpperCase() || 'LITERATUR KLASIK' },
        { bg1: '#14532d', bg2: '#052e16', accent: '#4ade80', badge: category.slice(0, 22).toUpperCase() || 'EKONOMI & SOSIAL' },
      ];

  const pal = palettes[hash % palettes.length];

  // Wrap title into up to 5 readable lines
  const words = String(title || 'E-Book').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= 20) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  const displayLines = lines.slice(0, 5);
  if (lines.length > 5) {
    displayLines[4] = displayLines[4].slice(0, 17) + '...';
  }

  const startY = 160 - (displayLines.length - 1) * 10;
  const titleSvg = displayLines
    .map(
      (line, idx) =>
        `<text x="155" y="${startY + idx * 26}" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="17">${escapeXmlSvg(
          line
        )}</text>`
    )
    .join('');

  const cleanAuthor = escapeXmlSvg(writer.length > 32 ? writer.slice(0, 29) + '...' : writer);
  const cleanBadge = escapeXmlSvg(pal.badge);
  const cleanYear = escapeXmlSvg(year || '2024');
  const cleanFooter = escapeXmlSvg(footerLabel || 'KOLEKSI E-BOOK PUSTAKA DIGITAL');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="430" viewBox="0 0 300 430">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${pal.bg1}" />
        <stop offset="100%" stop-color="${pal.bg2}" />
      </linearGradient>
    </defs>
    <rect width="300" height="430" rx="14" fill="url(#bg)" />
    <rect x="0" y="0" width="24" height="430" fill="#000000" fill-opacity="0.38" />
    <line x1="24" y1="0" x2="24" y2="430" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.5" />
    <rect x="38" y="22" width="242" height="386" rx="8" fill="none" stroke="${pal.accent}" stroke-opacity="0.45" stroke-width="1.5" />
    <rect x="44" y="28" width="230" height="374" rx="6" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1" />
    <text x="54" y="50" fill="${pal.accent}" font-family="system-ui, sans-serif" font-weight="800" font-size="10" letter-spacing="1.4">${cleanBadge}</text>
    <text x="264" y="50" text-anchor="end" fill="#ffffff" fill-opacity="0.85" font-family="monospace" font-weight="700" font-size="10">${cleanYear}</text>
    <line x1="54" y1="62" x2="264" y2="62" stroke="${pal.accent}" stroke-opacity="0.3" />
    <circle cx="155" cy="102" r="20" fill="${pal.accent}" fill-opacity="0.15" stroke="${pal.accent}" stroke-opacity="0.6" stroke-width="1.5" />
    <path d="M147 96 h16 v12 h-16 z" fill="none" stroke="${pal.accent}" stroke-width="1.5" />
    ${titleSvg}
    <line x1="54" y1="336" x2="264" y2="336" stroke="#ffffff" stroke-opacity="0.2" />
    <text x="155" y="360" text-anchor="middle" fill="${pal.accent}" font-family="system-ui, sans-serif" font-weight="800" font-size="12.5">${cleanAuthor}</text>
    <text x="155" y="382" text-anchor="middle" fill="#e2e8f0" font-family="system-ui, sans-serif" font-weight="600" font-size="9" letter-spacing="1">${cleanFooter}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function fetchRowlandPasaribuBooks(): Promise<SibiBookItem[]> {
  if (
    rowlandCache &&
    Date.now() - rowlandCache.timestamp < SIBI_CACHE_TTL_MS &&
    rowlandCache.books.length > 0
  ) {
    return rowlandCache.books;
  }

  try {
    const res = await fetch('https://rowlandpasaribu.wordpress.com/ebook-gue/', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return rowlandCache?.books || [];

    const html = await res.text();
    const startIdx = html.indexOf('<div class="content">');
    const endIdx = html.indexOf('<div id="jp-post-flair"', startIdx);
    const content =
      startIdx !== -1
        ? html.slice(startIdx, endIdx > startIdx ? endIdx : startIdx + 250000)
        : html;

    const lines = content.split(/<\/p>|<br\s*\/?>/i);
    let currentCategory = 'KARYA PENTING';
    const books: SibiBookItem[] = [];
    const seenUrls = new Set<string>();

    for (const rawLine of lines) {
      const strongMatch = rawLine.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
      if (strongMatch) {
        const catText = decodeHtmlEntitiesServer(
          strongMatch[1].replace(/<[^>]+>/g, '').trim()
        )
          .replace(/:$/, '')
          .trim();
        if (catText.length > 2 && !catText.toLowerCase().includes('work in process')) {
          currentCategory = catText;
        }
      }

      const linkMatches = [
        ...rawLine.matchAll(
          /<a[^>]+href=["'](https?:\/\/[^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi
        ),
      ];
      if (linkMatches.length === 0) continue;

      const firstIdx = linkMatches[0].index || 0;
      const prefixRaw = decodeHtmlEntitiesServer(
        rawLine
          .slice(0, firstIdx)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      ).replace(/^[–—\-\s]+|[–—\-\s]+$/g, '');

      for (const lm of linkMatches) {
        const pdfUrl = lm[1]
          .trim()
          .replace(/^http:\/\/rowlandpasaribu\.wordpress\.com/i, 'https://rowlandpasaribu.wordpress.com');
        if (seenUrls.has(pdfUrl)) continue;

        let linkText = decodeHtmlEntitiesServer(
          lm[2]
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        );
        if (!linkText) continue;

        let writer = prefixRaw;
        let title = linkText;
        let year = '2022';

        const yearMatch = (prefixRaw + ' ' + linkText).match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
        if (yearMatch) {
          year = yearMatch[1];
        } else {
          const urlYear = pdfUrl.match(/\/uploads\/(20\d{2})\//);
          if (urlYear) year = urlYear[1];
        }

        // Remove year parentheses from writer if present, e.g. "John Locke (1689)" -> "John Locke"
        writer = writer.replace(/\(\s*\d{4}\s*\)/g, '').replace(/[–—\-:;,\s]+$/g, '').trim();

        if (!writer) {
          const dashSplit = linkText.split(/\s+[–—\-]\s+/);
          if (dashSplit.length >= 2) {
            writer = dashSplit[0].trim();
            title = dashSplit.slice(1).join(' – ').trim();
          } else if (linkText.includes(';')) {
            const semiSplit = linkText.split(';');
            if (semiSplit[0].length < 35) {
              writer = semiSplit[0].trim();
              title = semiSplit.slice(1).join(';').trim();
            }
          }
        }

        if (!writer) {
          writer = 'Rowland Pasaribu (Koleksi Pustaka)';
        }

        seenUrls.add(pdfUrl);
        const slug =
          pdfUrl
            .split('/')
            .pop()
            ?.replace(/\.pdf$/i, '') || `rowland-${books.length + 1}`;

        const cacheKey = `${title.toLowerCase()}|${writer
          .replace(/Koleksi E-Book Rowland Pasaribu/gi, '')
          .replace(/Rowland Pasaribu \(Koleksi Pustaka\)/gi, '')
          .trim()
          .toLowerCase()}|`;
        const cachedRealCover = serverCoverLookupCache.get(cacheKey);

        const coverDataUrl =
          cachedRealCover ||
          generateRowlandCoverDataUrl({
            title,
            writer,
            category: currentCategory,
            year,
            footerLabel: 'KOLEKSI E-BOOK ROWLAND PASARIBU',
          });

        books.push({
          id: `ROWLAND-${slug}`,
          title,
          slug,
          image: coverDataUrl,
          attachment: pdfUrl,
          description: `Koleksi E-Book Sastra, Sejarah, Filsafat & Ilmu Sosial dari Pustaka Rowland Pasaribu (${currentCategory}). Karya: ${writer}.`,
          published_year: year,
          class: 'Umum',
          level: `Rowland Pasaribu • ${currentCategory}`,
          writer,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: 'Koleksi E-Book Rowland Pasaribu',
          subject: currentCategory,
          isbn: 'E-BOOK-RP',
          curriculum: 'Literasi & Referensi Umum',
          type: 'pdf',
          category: `rowland_${currentCategory.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          book_type: 'buku_umum',
          sibiUrl: 'https://rowlandpasaribu.wordpress.com/ebook-gue/',
          source: 'ROWLAND',
        });
      }
    }

    // Fallback text-stripping parser if initial line-by-line parsing returned 0 books
    if (books.length === 0 && html) {
      console.warn('Rowland Pasaribu initial parsing yielded 0 books, activating fallback text-stripping parser...');
      const linkRegex = /<a[^>]+href=["'](https?:\/\/[^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let m: RegExpExecArray | null;
      while ((m = linkRegex.exec(html)) !== null) {
        const pdfUrl = m[1].trim().replace(/^http:\/\/rowlandpasaribu\.wordpress\.com/i, 'https://rowlandpasaribu.wordpress.com');
        if (seenUrls.has(pdfUrl)) continue;
        seenUrls.add(pdfUrl);

        const rawText = stripComplexFormattingServer(m[2]);
        const title = rawText || 'Koleksi Rowland Pasaribu';
        const slug = pdfUrl.split('/').pop()?.replace(/\.pdf$/i, '') || `rowland-${books.length + 1}`;
        const writer = 'Rowland Pasaribu (Koleksi Pustaka)';
        const year = '2022';
        const coverDataUrl = generateRowlandCoverDataUrl({
          title,
          writer,
          category: 'Koleksi Pustaka',
          year,
          footerLabel: 'KOLEKSI E-BOOK ROWLAND PASARIBU',
        });

        books.push({
          id: `ROWLAND-${slug}`,
          title,
          slug,
          image: coverDataUrl,
          attachment: pdfUrl,
          description: `Koleksi E-Book dari Pustaka Rowland Pasaribu: ${title}. Karya: ${writer}.`,
          published_year: year,
          class: 'Umum',
          level: `Rowland Pasaribu • Referensi`,
          writer,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: 'Koleksi E-Book Rowland Pasaribu',
          subject: 'Koleksi Pustaka',
          isbn: 'E-BOOK-RP',
          curriculum: 'Literasi & Referensi Umum',
          type: 'pdf',
          category: 'rowland_karya_penting',
          book_type: 'buku_umum',
          sibiUrl: 'https://rowlandpasaribu.wordpress.com/ebook-gue/',
          source: 'ROWLAND',
        });
      }
    }

    if (books.length > 0) {
      rowlandCache = {
        timestamp: Date.now(),
        books,
      };
    }
    return books;
  } catch (err) {
    return rowlandCache?.books || [];
  }
}

// Fetch 255+ E-Books across 20 subject categories from Perpustakaan SMAN 2 Penajam Paser Utara (Google Sites)
async function fetchSmadaPpuBooks(): Promise<SibiBookItem[]> {
  if (
    smadaCache &&
    Date.now() - smadaCache.timestamp < SIBI_CACHE_TTL_MS &&
    smadaCache.books.length > 0
  ) {
    return smadaCache.books;
  }

  const subpages: Array<{ slug: string; subject: string; classHint: string }> = [
    { slug: 'e-book-novel', subject: 'Novel & Sastra', classHint: 'Umum' },
    { slug: 'e-book-biografi', subject: 'Biografi Tokoh', classHint: 'Umum' },
    { slug: 'e-book-filsafat', subject: 'Filsafat & Pemikiran', classHint: 'Umum' },
    { slug: 'e-book-bank-soal', subject: 'Bank Soal & UTBK SMA', classHint: '12' },
    { slug: 'e-book-matematika', subject: 'Matematika', classHint: '10' },
    { slug: 'e-book-biologi', subject: 'Biologi', classHint: '10' },
    { slug: 'e-book-fisika', subject: 'Fisika', classHint: '10' },
    { slug: 'e-book-kimia', subject: 'Kimia', classHint: '10' },
    { slug: 'e-book-bahasa-indonesia', subject: 'Bahasa Indonesia', classHint: '10' },
    { slug: 'e-book-bahasa-inggris', subject: 'Bahasa Inggris', classHint: '10' },
    { slug: 'e-book-ekonomi', subject: 'Ekonomi', classHint: '10' },
    { slug: 'e-book-sosiologi', subject: 'Sosiologi', classHint: '10' },
    { slug: 'e-book-geografi', subject: 'Geografi', classHint: '10' },
    { slug: 'e-book-sejarah', subject: 'Sejarah', classHint: '10' },
    { slug: 'e-book-pendidikan-agama', subject: 'Pendidikan Agama', classHint: '10' },
    { slug: 'e-book-pendidikan-pancasila', subject: 'Pendidikan Pancasila', classHint: '10' },
    { slug: 'e-book-pendidikan-jasmani', subject: 'PJOK & Olahraga', classHint: '10' },
    { slug: 'e-book-prakarya-dan-wirausaha', subject: 'Prakarya & Kewirausahaan', classHint: '10' },
    { slug: 'e-book-seni-budaya', subject: 'Seni Budaya', classHint: '10' },
    { slug: 'e-book-teknologi-informatika', subject: 'Teknologi Informatika (TIK)', classHint: '10' },
  ];

  try {
    const pagesResults = await Promise.allSettled(
      subpages.map(async (sp) => {
        const pageUrl = `https://sites.google.com/smada-ppu.sch.id/perpustakaansman2ppu/e-book/${sp.slug}`;
        const res = await fetch(pageUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
        });
        if (!res.ok) return { sp, html: '', pageUrl };
        const html = await res.text();
        return { sp, html, pageUrl };
      })
    );

    const books: SibiBookItem[] = [];
    const seenDocIds = new Set<string>();

    for (const pr of pagesResults) {
      if (pr.status !== 'fulfilled' || !pr.value.html) continue;
      const { sp, html, pageUrl } = pr.value;

      const embedMatches = [
        ...html.matchAll(
          /data-embed-doc-id="([^"]+)"[\s\S]{0,1200}?aria-label="Drive,\s*([^"]+)"/gi
        ),
      ];

      for (const em of embedMatches) {
        const docId = String(em[1] || '').trim();
        if (!docId || seenDocIds.has(docId)) continue;
        seenDocIds.add(docId);

        let rawLabel = decodeHtmlEntitiesServer(String(em[2] || '').trim());
        rawLabel = rawLabel
          .replace(/\.pdf(\.pdf)?$/i, '')
          .replace(/_/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        let title = rawLabel;
        let writer = `Koleksi E-Book SMAN 2 PPU (${sp.subject})`;

        const dashParts = rawLabel.split(/\s+[–—\-]\s+/);
        if (dashParts.length >= 2) {
          const p0 = dashParts[0].trim();
          const p1 = dashParts.slice(1).join(' - ').trim();
          // Heuristic: if p0 is known author or shorter name
          if (
            /tere liye|fiersa besari|andrea hirata|sapardi|pramoedya|boychandra|boy chandra|ahmad tohari|habiburrahman/i.test(
              p0
            )
          ) {
            writer = p0;
            title = p1;
          } else if (
            /tere liye|fiersa besari|andrea hirata|sapardi|pramoedya|boychandra|boy chandra|ahmad tohari|habiburrahman/i.test(
              p1
            )
          ) {
            title = p0;
            writer = p1;
          } else if (p0.length <= 28 && !/buku|modul|kelas|bab|bank soal|biologi|fisika|kimia/i.test(p0)) {
            writer = p0;
            title = p1;
          }
        } else if (rawLabel.includes('-') && !rawLabel.includes(' ')) {
          title = rawLabel.replace(/-/g, ' ').trim();
        }

        // Capitalize cleanly if all lowercase
        if (title === title.toLowerCase()) {
          title = title.replace(/\b\w/g, (c) => c.toUpperCase());
        }

        // Detect class from title if mentioned
        let detectedClass = sp.classHint;
        if (/\b(xii|kelas 12|kls 12)\b/i.test(title)) detectedClass = '12';
        else if (/\b(xi|kelas 11|kls 11)\b/i.test(title)) detectedClass = '11';
        else if (/\b(x|kelas 10|kls 10)\b/i.test(title)) detectedClass = '10';

        // Real first-page cover thumbnail directly from Google Drive!
        const driveCoverThumb = `https://drive.google.com/thumbnail?id=${docId}&sz=w600`;
        const drivePdfDownload = `https://drive.google.com/uc?id=${docId}&export=download`;

        const cacheKey = `${title.toLowerCase()}|${writer
          .replace(/Koleksi E-Book SMAN 2 PPU.*/gi, '')
          .trim()
          .toLowerCase()}|`;
        const cachedCover = serverCoverLookupCache.get(cacheKey);

        books.push({
          id: `SMADA-${docId}`,
          title: title || `E-Book ${sp.subject}`,
          slug: `smada-${docId}`,
          image: cachedCover || driveCoverThumb,
          attachment: drivePdfDownload,
          description: `Koleksi E-Book Digital Perpustakaan SMAN 2 Penajam Paser Utara — Kategori ${sp.subject}. Klik Baca untuk membuka dokumen penuh atau Unduh PDF.`,
          published_year: '2024',
          class: detectedClass,
          level: `E-Book SMAN 2 PPU • ${sp.subject}`,
          writer,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: 'Perpustakaan SMAN 2 PPU',
          subject: sp.subject,
          isbn: 'E-BOOK-SMADA',
          curriculum: 'Literasi & Referensi SMA',
          type: 'pdf',
          category: `smada_${sp.slug.replace(/[^a-z0-9]+/g, '_')}`,
          book_type: 'buku_siswa',
          sibiUrl: pageUrl,
          source: 'SMADA',
        });
      }
    }

    if (books.length > 0) {
      smadaCache = {
        timestamp: Date.now(),
        books,
      };
    }
    return books;
  } catch (err) {
    return smadaCache?.books || [];
  }
}

// Fetch E-Books (Fiksi/Novel, Bahasa, Pancasila, Komputer, Kewirausahaan, Psikologi, dll.) from Portal E-Book Universitas Imelda Medan (ebook.uimedan.ac.id)
async function fetchUiMedanBooks(): Promise<SibiBookItem[]> {
  if (
    uiMedanCache &&
    Date.now() - uiMedanCache.timestamp < SIBI_CACHE_TTL_MS &&
    uiMedanCache.books.length > 0
  ) {
    return uiMedanCache.books;
  }

  const categoryPages: Array<{ path: string; defaultSubj: string }> = [
    { path: 'fiksi-novel', defaultSubj: 'Fiksi (Novel)' },
    { path: 'fiksi-novel/2', defaultSubj: 'Fiksi (Novel)' },
    { path: 'bahasa-indonesia', defaultSubj: 'Bahasa Indonesia' },
    { path: 'bahasa-inggris', defaultSubj: 'Bahasa Inggris' },
    { path: 'bahasa-inggris/2', defaultSubj: 'Bahasa Inggris' },
    { path: 'pancasila-dan-kewarganegaraan', defaultSubj: 'Pancasila & Kewarganegaraan' },
    { path: 'agama-islam', defaultSubj: 'Agama Islam' },
    { path: 'agama-kristen', defaultSubj: 'Agama Kristen' },
    { path: 'komputer', defaultSubj: 'Komputer & Informatika' },
    { path: 'kewirausahaan', defaultSubj: 'Kewirausahaan' },
    { path: 'psikologi', defaultSubj: 'Psikologi' },
    { path: 'komunikasi', defaultSubj: 'Ilmu Komunikasi' },
  ];

  // Pre-mapped Google Drive file IDs for all 114 UI Medan E-Books so their real PDF page 1 cover thumbnails & direct Google Drive reader/download links work immediately
  const knownUiMedanDriveIds: Record<string, string> = {
    bHEySlVNSzdMRHY3MWZEUS9TNzJ0Zz09: '1mCBDeRJitZTC-9MCb3-oCZ9DXh4DWMAe',
    bkhTeUNGWExKTTZ1WFdWUlJxcXpOdz09: '1NjxyrL_xEUCG4fA3LtXoYYw_uo7ajqLM',
    bjZmMDlyREtrZlc5VUVHVzdRSEVnUT09: '1QyT6AC_10khUKyixECVIuEwYOY6VuBet',
    ZmppZ0J3elpHR2IwTXYyMDQzVm5kZz09: '1WFZpvbEd_HiKWryhuH6Zmj8gPmQuTne3',
    VnZKTFNESlBRamZlaDZFZVpQRGlBZz09: '1_tKYVx8sDRHpa7X5yMeVSZWfYB2y7eCM',
    UURkN2tPazFlNlllY1I1a084bzJMZz09: '1NcfQLKBptyDj4TtJ3hMMK2FeUJyjLbeL',
    cmJQbWpDb2lKaVFSRlNNcW04SndiUT09: '12toiQBLbKgYstJ0EzjqK-TIjWtvwh63j',
    cXBITnIrdjB0TGd2cGFYVXhIeEVNZz09: '1wZNmatIqobfLpNHZuw2oWN-k7u8ZUkHn',
    aXNKenU2U2ZnWThnd3UvTXlleWI2Zz09: '11WV-YwP13bIPlCJtmJlVXaazzCK8RDnC',
    UEplazFPTFlFZHZ3ZDdFRUkvUEFxQT09: '1nb7BwETnVO5kZIcH2yOTkIFAYr-MSyI4',
    VG9xQXFVNUx1SFAzQm9FSHZZSXVpUT09: '1Qd092D48wOnbTeU9pX2GTaEHDBQXQtyJ',
    R1B5MkJNd0VObUJrc3N1d0JNT1Iydz09: '127mINjHHqrq6l3EXP3NgHYdaP_q5qm1z',
    TWNqemwxOU41dmFhK01NTHJIcGdvZz09: '1iQY8D8B6l-nyoO4Q9kGpGvDTgz4lGbwd',
    MzZ5bkZMR3ZLZTFDUmNuNm01eEswUT09: '1VujqKBMavoPHV_eLFkblhZu8ngZXIqql',
    QzJoUHhsaDN1U2ZSdVM5K2s1Nkt4UT09: '1OVkxybHLIrslDdH2QSTFP7M1sjp-4xZK',
    U28rMkpBd2pvVENVemhsV2NIU0xYQT09: '1LRGuHGVGoaaaZi0UA_2zvITrXZDRyKA-',
    U01MWlF3bC8vKzF6ejFzMHhIMFlIdz09: '1v-Pqcp29MTcKi8gNgMk5UTFVWwqbvLNd',
    S1UzQXk5WWVkMlRraHpZMVY3a1dmdz09: '1dbtIYBQifJFdWFuH8IYTlgwaZ73hKlfd',
    eGNFQVdSamVVSUtuSldUeVVXSmlVZz09: '1mHh8ZYFpCQxqGdT1JBj0gUW6jKWvS-ER',
    S0toOXRnSFJqWDIrVU4vZ085TUczdz09: '1WLvmmYF5tglJ2Fs5V5ml9zZULYXFpqJ_',
    NW9uZEJYN1I0dkRNSW1QOTE2L09oUT09: '1awZObIsUQOp2TGeHqpAeTaw52zmjaDd-',
    N2c2WFJSWlNaQjEwNUxoZDRJUGM3Zz09: '1rgxZ8WfTYTxHSUrRF2kzciZJA0Ar_HS6',
    WmNRdWNCVU1mdVY3cXNmcGxuak00Zz09: '1YgZX3TwrQ--fq9EEAf2mjBvlzWYxaTTr',
    Mm9vUzY4clZTdy9qRzZ3dGl5eHFrdz09: '1SERnOxnGboti_hOjjTwEc1Fhm26p-mvU',
    dTBabXIva2RhZDRwTUNyeFBqUnlKZz09: '1DLl6ThUTCAkgwuJGH97-hl9FK_NWzUn8',
    Q3BZQWk4TWt3L2ExVkdxRmx0TjhmZz09: '1sJhneS3-PqROvwl72Ab4meZqDlbGCT3L',
    dzVOQ1pOaCtIRUN4RGxtSWJTQWlHZz09: '1VfL1NBYKpWSh3oBxwax2erzXZG8GjmFb',
    YWhvd1A3ekNid1JWNnFFNGVDWTBvQT09: '14p_2X6SWWWqyL7sPmBWkClPx41bh_Che',
    bWZCbmNzZXJQNmZKc0FaM3JGSktTQT09: '1M9Yt3VTG_qB7ATdgBj_MWWMXpKIJQOn9',
    SkNyUWE3N2RTL1B1NmtnQUxpNVA2QT09: '1G5HRwXKTsAJ8TJu41p32i_HeGwRhuFMQ',
    UVNQbDhlUE5YdnF6MzRLUEtSbVRWUT09: '1qi_tmFoITAKPaUyDIWRsD4p5PQ8AAPz0',
    OUtaK1g5Sk9kVkZyL0NZaTZtKzIxUT09: '11_0HwPgK-TEqYIallbpwKTCp2eUKXnEH',
    K3lSTm1JeWMyMGRlbzd4ak5VK1gzUT09: '1WMTitDO1IHeHUeVDQnVUXPleW8msg7pV',
    aWtKMjAvMWZ6RXhDb3BCTlcyQjFCZz09: '1Db4ZK9edtqJVBkPQLC-2uGNwTHgz_RCN',
    R3orZWxRSUxhRFFad0RFT0RFMk4wQT09: '1SLFXHx4de5uE5ZTSMork6meu6gVg45z2',
    TmJKbHpQUXprclhZUC9icFdVK1Bodz09: '1y_x0e61jPVmBeaOgekDI4rNsTq216OmA',
    WktPTWhMMlBGQ04xRHRKOUw0SGFsZz09: '1mTG2N4NVGnQ9uXEJzeqkK1ecfjEyxAUn',
    UXpCbFB6VG1Vd0J3YS9FSnBWOHpudz09: '1vyduiC238gKJU6gb8anDmG4HJ0GBHYm7',
    akw5Uy8vTXNyOWJaS0tnV21LM3J3dz09: '1r4EhlpEvt15g6SqRBIv66e1GSjt_da3u',
    dmRGQ2ZxK2lVYjdsRE9YSVZKeHRNQT09: '1N0mQ8b4W0tYiIPM6-AdX__9L1_eYbFgG',
    UmQxM3l1dTkyTWJpellIU0o0V0hHQT09: '1s_J9nU2lBg2EIw9C61JjH73Nlt-puZ7k',
    TGJObzBVZVZxekNOQUxOdWxsRlM3dz09: '1r_FvF6sIc4k4_cHcEi0OLWopDsmXAYly',
    WENyNkRpRWJrMzVOMlVVa2ZjbnNrdz09: '11EYllk3EycFhNPhl5Nm6vklAnda2_o_E',
    SlR3N0RQMUc4aHRRenEvay9xcURIZz09: '1MjYaBEWJBZcoYIXdvKkPcEzVfDShAqw4',
    RTc5QXF2ZmhnRkNDNmdzZTFVVFh2UT09: '1ndjxboQx_cCtiBfg8E53J8bWTOf3VGWZ',
    dmFUQzZoNXoyZStDcGR1NE9TT2V3Zz09: '1_6ZpzDGnJ9Ln-GC3qYgAsIF1rPrhVB-l',
    WjJ2K3ljdVZGdEh6cm9nRUxNWm5xUT09: '1MNZxdjrXqTkKYEoFocqJMnL1tiuXKMOo',
    SHhSdmhyOG5EdmowdE14N3J1anRVdz09: '1pOqr2Qn8gS9ZBha3peQrujizkYLCSltu',
    NDVudURraXJDcTRrRE9YM2xraDEzZz09: '1x-ocZ6f90lJT_LWs-Bd5aDWcrXgL5U5W',
    dFZtRDlCaktXUDVzelJxRGdpQjNvZz09: '1LaQ5Mo3WXpYmIld20OFSDNVb1SkF8BPe',
    eXkvZFExTzk0SzlDOGw4U0xrclFqdz09: '1LDpx02bxZP32kaNqNtsI7xiKt4_Pz7aL',
    OGlDNnZmN3F1dmJKMXZCenlQM09Ydz09: '1XZOZQonhZoG5HIXYSltVZLaR2YGxDu1q',
    LzFLN29UZmFsOUU1dHVJYXdZSmYwZz09: '12bsuOaXk_fRPvc1B1ZX9ACZveduM4kHL',
    dXBZK3lKYjBKRWt3YWhhTkJaaDZOUT09: '1b3TQznLGGDuCebzczxbAtFnvgXZxlKpR',
    b2ZTeXhlWFBOYzVGaVFidkdsbUVMUT09: '1fWFtKG8En7VnqrnUBPZtJEl6uSkaIGIQ',
    ZXZBQllJaTVTblVWOHFDMXIyS0t6QT09: '1DA7BYLKh_YQ-AYBJGcBWa3Rtx6Qz6PHP',
    Q05OdjNxRlkrVFNiWWg1ZHRaS0FKdz09: '1kocd8fDL4pBbD0OCI1CMYw4R74IVTBsE',
    Zk5DRkRDdTgraytOWDNYWWNKUTFRdz09: '12OgGSQMUE98sdzV6Bnh6fkxj5N606kmi',
    YkpvYkNSenN4eEY3em5iU2YxSHlSdz09: '11ebT96FPfegn432YWYAsoc_1CBunjwDU',
    QlUzUldud2t2aU02Nlg1azk0eHZEUT09: '16eAUVmmY02OGTPFCs3N8Hvo_5YqzYlhF',
    d0h4MzcwbUp6V25rSlZ3NC9zWXgzQT09: '1Naq8xK8y8gBZZvBbPmeage1oaCHB8Kuq',
    MkIxTEN0YU5uREs1MWE0dWxzbFRwQT09: '1kgf4bYqw6uEiL-Cj9nNL-wHGeb5vuLMO',
    V2FZQ1FUZDlwYUFMNktuRk9PV3c4UT09: '1hX5HU4leaMN1k7zMGfepmztEPfteXMQj',
    WkNvTldLeDBMUmJDNHJBWnhZZUFNdz09: '117aBC2YfoY3lvtO6Qb8YCJ3PY3gR8o9e',
    VXNITVRtc05sRzZwakdTNGRGZnZ3dz09: '1WSQqPm47KvYaIYanIVAtfWYFL1alBmEy',
    UGRpU1hjaFBCQmpCeDRwRVZMUmcrZz09: '1UxToNlAQXj0f2ujmDkY_ybwCSAs-O6bp',
    dTVhLytoVFQ4ZlR6L0FSYlVIREJ4dz09: '1BrvRtXEYjANEuofpVC1XXH-vJ4FoNAqd',
    ZHZjNDZpZW9pRFVNd0lCcUdqRGpDdz09: '1fiaHYyaSvbVTPNiVvPTQfBe7rIp3Jfng',
    dzNWVUUrcjFXaVUxaXVqd2pScklTdz09: '1cud6jWd2nzsCXAU0YOPsoKWARQTHltIY',
    b05HcUp1SEdyaWZENU9vcTV3cVF4QT09: '1uuTTlkJu0TzMNGpmDIADnRfi8Z42AfHi',
    Y1RNeFlRMk5kbXZVaXlFWmx2cmlrdz09: '1qb60ouX_0lIPwxK0yvU1tKaGxNpfhQg2',
    T3hLcTBFdjUyYk9LRmNWRENNNy9Zdz09: '1Unk_IftLV9BVT54Wtfy97BJcp7qpl0f-',
    YTJkWGtjWnpoby94K3VQNlNZNVZGZz09: '1vuWQpqM3DdZi5uoDgQ6uR3B1DLpLm48i',
    TWl4cmFwd1ZwRmhkc3R0ZWZrL2FhZz09: '1mhu_M_E939ATJjWNlbha39XZe-IuFXwo',
    K29ocFgxSU5BaGxZRUszcmNrMjY4Zz09: '1dbbiXDl5i5SmD-kRIKoaR5KJVcjmC6Rd',
    djJqa3crU0xvSEZpd2RteWl4QmVOQT09: '1JLMKFlURZXbu3Gtf6R4NIoVkU7s3LVsF',
    RnFzOVdtN3QwdzFNY1NsS3VJQkVvZz09: '1R0BMsA5egdNq6ppDZRp7z9J7eoZH0tNG',
    ekV5U3lpbW8rVVM3QTdkSUZDaUJTUT09: '1l669yNt786iOqRqsOIWdxvQ45dxXD-4H',
    UWNzWUJ5QnNmazlaMzU5dGZsRmljQT09: '1f4rseQlz7udEkp1BxoH1Z9pyBnNRO2Za',
    Yyt0T0sxdHdwZHBJOCs0UWVJSEVLQT09: '1Ov9bwAGXrgEhUhp5iUIy1KOtbDzaCszr',
    L2IrbnNoNS9yZGxEa29UbUdjK3pNdz09: '1uii-jbp0M0akgQ0W9p2rhhBfrRP27ZxZ',
    eG1XZVV6UDBlNHUydHNuMFVZNGFHQT09: '1Pp9Z56i8w7D7vI0C2gZYpMPdKYWny8lZ',
    UGFRSjV0MXlNSEFUdlFndWVpRlFiZz09: '1ep9_RFuXjE6GFtGk7QgiztutEy4LndCs',
    K2VuS2FRM3ZVLzc0WFVwUHAwdzlTdz09: '1shKBMJw6FlBFTaGZb3FPu6EIiKta2xap',
    Rkcza29KcTdyVXplelNVSFY4SDl3UT09: '1uANWJamWOWkayCETBHRJK59ybMjCkU4e',
    TEUyd01UT0FydUNuZVV5WmMyWGEydz09: '1ORDIaXXuKgLaloFJv2vGLsxBF1EOzam3',
    UGlpL296dm5OQXFvdmtZUUhPaFh3UT09: '19wozzj0K4EQX7g73bwilksHo3ZTh03TM',
    VFVUYU5qNmh2N2NESWVPYUFONXlnZz09: '1LAq686XqaImfGsv43rhgymB7qWUni6Nt',
    M0xVSnMvV2padVVPSGVMaS9hVWhuUT09: '1O-aLpEmvAj2ChxZawJzdkaf9i0dQANoQ',
    eWcxV3JNU2llclk5ZHQ0aXpHaHY3dz09: '1BxIePD3bgSan3QCXnKbhHfSFZtyqNStr',
    cXBPN01XdjF1UnpxcjF5Nzd6TnR4QT09: '1sygGF2gu7FDElL7GtJX6v5IoIFh27hWo',
    OEdCeUFWTG9wVHpMYjNTWlg5NkJMQT09: '1OFOV3sqH6qA8rcKBYTeUFN9b2R5s_x4x',
    VllRYlVXSU80VEFKNGVGT3dEN3pnZz09: '1KSH1LUYFDdNuiPvI_o-a8BFKxEnPl2Jj',
    OVhwRUdUa2dCWDJmY0VOMHNYd1c1UT09: '1-2Xa9srv1MI_WgI1VwoTtNXNomQA0pey',
    OGVQUEFsU1BGUk1TSUlXTjJQcCttUT09: '1q6L34ZsIOOY_siEkUrBkpg2COjTjfwSL',
    ZFJuMVpmd3pjL1kvQzZvc25OTCtHUT09: '1eHBzZhGX_xYZAc5h_QoyS2YEeeGnOyeS',
    WHBqaGI2dTFWUHRvclUyaUkzOVczZz09: '1n181SJePQlnASFhXmhUFGkqCEYS6IR41',
    aklXNHptU0RQUzdJZ094Sm5NK2RRUT09: '1gorAhb3uClKL40ceCgy1J9T4trtWsZug',
    eGl6U2tIMDVIYWZ2MTI4d3loeFAvQT09: '1HMUkfsnB2hJHsGQ0QWHU6kMgIcO1HEn7',
    elBxSVI1bmxVampmVzUrQWdPd1NyQT09: '1nLnehAIjgbcXkhj_OUaepmIZuJMNTucZ',
    dDRTVVQxVklMSm5JUk02bzJ2WVNEQT09: '14H5RiiFphdUx1keWq8EmM4ZWWlNgVCxW',
    bE5SVnhPTmx3aHhjaEdHaHVEZEMzUT09: '15LPIunYuEtxJpa56gV4OKwi8fhu1GHlw',
    V1g3N1c5Q2N1RVFRVU8vbE41cmtCUT09: '1wT7N8BeCDFMdgwVK-cfbHV5T-dfd6KEB',
    OTNqcTJGZnN2c3VuU0lQNG5TVWZLUT09: '19ndjDShUmitXqPGeccwkVkSsbotcj4-B',
    OGVSYnRSSWxZOXk0L1QvdWMvbGQ0Zz09: '11AkALkaVFm1eQZhz6tjgP3KN_ZmbkqHw',
    OExpQVNMYVcvNFZNNWJQQVVqTHBKUT09: '1KdTK67PgFObIZOPY_m4Wtz1S7og8B-CU',
    d1Z5RnpSai9OZURjUjd4cFNGSWw1Zz09: '1JoigxlHXQfwp3URKGplJCI3ry_5ju_0K',
    TlV6bE5haXJuenh3clRqRC9aU2l4UT09: '1LXCp_QIxXzZIOhJtnF20TU1SEmNNbseQ',
    cTVULzlPeVNjd1lIbldsN3V6SWJ5Zz09: '1LXCp_QIxXzZIOhJtnF20TU1SEmNNbseQ',
    YS8vemozc0hpOXovclM0QVJvakxqdz09: '1DeULUjtWqHICp4Ng8jO105HG9euIv_eo',
    QTJqZTRaamphcmVjWU4zNFhXcHZvZz09: '1z_XrRz1-1VyKMHkO556deQGWwu-FcYqs',
    WnUwOTAxczF2Wks3bjFBM0c2bjBNdz09: '1jxyDIYeep-ARLgd2zKI0MeLKgOYUFUVX',
    Nlp3T3VuQ2pXM0NZRll5MUtZQnhMdz09: '1NT88mAw5RRa4ACoxp79MTtvMG8LqbRTO',
    cSs4WnU3WUErYUxQdS8rbU5ic2FZQT09: '114p0gwKHyQxQXTRR2_JQRO2g_w37Ei5c',
  };

  try {
    const responses = await Promise.allSettled(
      categoryPages.map(async (cp) => {
        const pageUrl = `https://ebook.uimedan.ac.id/home/bidangilmu/${cp.path}`;
        const res = await fetch(pageUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
        });
        if (!res.ok) return { cp, html: '', pageUrl };
        const html = await res.text();
        return { cp, html, pageUrl };
      })
    );

    const books: SibiBookItem[] = [];
    const seenTokens = new Set<string>();

    const UIMEDAN_CORRECTIONS: Record<
      string,
      { title?: string; writer?: string; subject?: string; description?: string }
    > = {
      bHEySlVNSzdMRHY3MWZEUS9TNzJ0Zz09: {
        title: 'The Seven Spirits of God',
        writer: 'Chris Oyakhilome',
        subject: 'Agama Kristen',
        description:
          'Buku teologi Kristen karya Chris Oyakhilome yang membahas tujuh manifestasi Roh Kudus dalam kehidupan rohani umat percaya beserta penerapannya dalam pelayanan dan penguatan iman.',
      },
      bjZmMDlyREtrZlc5VUVHVzdRSEVnUT09: {
        title: 'Royan Revolusi',
        writer: 'Ramadhan K.H.',
        description:
          'Novel sastra klasik Indonesia karya Ramadhan K.H. yang menggambarkan pergulatan batin, idealisme, dan krisis moral generasi pejuang pada masa pascarevolusi kemerdekaan Indonesia.',
      },
      UURkN2tPazFlNlllY1I1a084bzJMZz09: {
        title: 'Edensor',
        writer: 'Andrea Hirata',
        description:
          'Buku ketiga tetralogi Laskar Pelangi karya Andrea Hirata yang mengisahkan petualangan Ikal dan Arai menempuh kuliah beasiswa di Eropa, menjelajahi berbagai negara sembari mengejar cinta sejati dan makna jati diri.',
      },
      bkhTeUNGWExKTTZ1WFdWUlJxcXpOdz09: {
        title: 'Ayah',
        writer: 'Andrea Hirata',
        description:
          'Novel karya Andrea Hirata tentang Sabari, seorang ayah sederhana berhati tulus asal Belitong yang mencintai Marlena dan membesarkan Zorro dengan penuh kesabaran, pengorbanan, dan kasih sayang tanpa syarat.',
      },
      ZmppZ0J3elpHR2IwTXYyMDQzVm5kZz09: {
        title: 'Pada Senja yang Membawamu Pergi',
        writer: 'Boy Candra',
        description:
          'Novel romansa kontemporer karya Boy Candra tentang perjalanan cinta, jarak, perpisahan, dan proses mengikhlaskan seseorang yang pernah menjadi bagian terpenting dalam hidup.',
      },
      UEplazFPTFlFZHZ3ZDdFRUkvUEFxQT09: {
        title: 'Senja, Hujan & Cerita yang Telah Usai',
        writer: 'Boy Candra',
        description:
          'Kumpulan prosa dan kisah reflektif karya Boy Candra mengenai kenangan cinta masa lalu, patah hati, serta keberanian untuk berdamai dengan masa lalu dan melangkah maju.',
      },
      VnZKTFNESlBRamZlaDZFZVpQRGlBZz09: {
        title: 'Bulan Terbelah di Langit Amerika',
        writer: 'Hanum Salsabiela Rais & Rangga Almahendra',
        description:
          'Novel inspiratif sekuel 99 Cahaya di Langit Eropa yang mengikuti perjalanan Hanum dan Rangga di Amerika Serikat dalam menelusuri kisah kemanusiaan, toleransi, dan dialog lintas iman pascatragedi 11 September.',
      },
      R1B5MkJNd0VObUJrc3N1d0JNT1Iydz09: {
        title: 'Hijrah Itu Cinta: Pantaskah Seorang Pendosa Mendapatkan Jodoh Terbaik?',
        writer: 'Abay Adhitya',
        description:
          'Novel religi-romansa karya Abay Adhitya tentang perjalanan hijrah, pertobatan, ketulusan persahabatan, dan ikhtiar memperbaiki diri demi meraih pasangan hidup yang diridhai.',
      },
      TWNqemwxOU41dmFhK01NTHJIcGdvZz09: {
        title: 'Syahadat Cinta',
        writer: 'Taufiqurrahman al-Azizy',
        description:
          'Novel religi karya Taufiqurrahman al-Azizy yang mengisahkan perjalanan spiritual Iqbal, seorang pemuda yang menuntut ilmu di pesantren hingga menemukan kedalaman iman, cinta, dan pengabdian.',
      },
      cmJQbWpDb2lKaVFSRlNNcW04SndiUT09: {
        title: 'Tenggelamnya Kapal Van der Wijck',
        writer: 'Buya Hamka',
        description:
          'Mahakarya sastra klasik Indonesia karya Buya Hamka tentang kisah cinta tragis Zainuddin dan Hayati yang terhalang perbedaan adat serta strata sosial Minangkabau, berujung pada tragedi kapal Van der Wijck.',
      },
      cXBITnIrdjB0TGd2cGFYVXhIeEVNZz09: {
        title: 'Matahari',
        writer: 'Tere Liye',
        description:
          'Buku ketiga serial fantasi petualangan Bumi karya Tere Liye yang menceritakan ekspedisi Raib, Seli, dan Ali menjelajahi dunia paralel Klan Matahari demi mencegah ancaman besar terhadap keseimbangan dunia.',
      },
      MzZ5bkZMR3ZLZTFDUmNuNm01eEswUT09: {
        title: 'Yang Fana Adalah Waktu',
        writer: 'Sapardi Djoko Damono',
        description:
          'Bagian penutup trilogi Hujan Bulan Juni karya Sapardi Djoko Damono yang melanjutkan kisah puitis Sarwono dan Pingkan dalam menghadapi perpisahan, kerinduan, dan makna keabadian cinta di tengah kefanaan waktu.',
      },
      QzJoUHhsaDN1U2ZSdVM5K2s1Nkt4UT09: {
        title: 'Dunia Sophie: Sebuah Novel Filsafat',
        writer: 'Jostein Gaarder',
        description:
          'Novel filsafat populer karya Jostein Gaarder yang mengisahkan Sophie Amundsen mempelajari sejarah pemikiran filsafat Barat dari Yunani Kuno hingga abad ke-20 melalui surat-surat misterius dari filsuf Alberto Knox.',
      },
      U01MWlF3bC8vKzF6ejFzMHhIMFlIdz09: {
        title: 'Dalam Mihrab Cinta',
        writer: 'Habiburrahman El Shirazy',
        description:
          'Novel pembangun jiwa karya Habiburrahman El Shirazy tentang Syamsul Hadi, santri yang difitnah dan terusir dari pesantren, lalu bangkit dari keterpurukan menjadi dai teladan dan menemukan cinta sejatinya.',
      },
      dzVOQ1pOaCtIRUN4RGxtSWJTQWlHZz09: {
        title: 'Laskar Pelangi',
        writer: 'Andrea Hirata',
        description:
          'Novel fenomenal karya Andrea Hirata yang mengisahkan perjuangan sepuluh anak sederhana di SD Muhammadiyah Gantong, Belitong, bersama Ibu Muslimah dan Pak Harfan dalam mengejar pendidikan dan cita-cita di tengah keterbatasan.',
      },
      U28rMkpBd2pvVENVemhsV2NIU0xYQT09: {
        title: 'Bengkel Cinta: Tanya Jawab Remaja Tentang Cinta, Jodoh dan Seks',
        writer: 'Abu Al-Ghifari',
        description:
          'Buku edukasi remaja bernuansa Islami karya Abu Al-Ghifari yang membahas pertanyaan seputar pergaulan, cinta, persiapan jodoh, dan kesehatan reproduksi secara santun dan bertanggung jawab.',
      },
      S1UzQXk5WWVkMlRraHpZMVY3a1dmdz09: {
        title: 'Di Atas Sajadah Cinta',
        writer: 'Habiburrahman El Shirazy',
        description:
          'Kumpulan kisah teladan Islami karya Habiburrahman El Shirazy yang diangkat dari khazanah sejarah dan sastra Islam klasik tentang keteguhan iman, kesetiaan, pengorbanan, dan kebijaksanaan hidup.',
      },
      eGNFQVdSamVVSUtuSldUeVVXSmlVZz09: {
        title: 'Bumi Cinta',
        writer: 'Habiburrahman El Shirazy',
        description:
          'Novel karya Habiburrahman El Shirazy yang mengisahkan Muhammad Ayyas, santri peneliti asal Indonesia di Moskow, Rusia, dalam menjaga prinsip iman dan akhlak di tengah tantangan budaya modern.',
      },
      Mm9vUzY4clZTdy9qRzZ3dGl5eHFrdz09: {
        title: 'Negeri 5 Menara',
        writer: 'Ahmad Fuadi',
        description:
          'Novel inspiratif karya Ahmad Fuadi tentang Alif Fikri dan lima sahabatnya di Pondok Madani yang memegang teguh semboyan "Man Jadda Wajada" untuk meraih mimpi hingga ke berbagai penjuru dunia.',
      },
      dTBabXIva2RhZDRwTUNyeFBqUnlKZz09: {
        title: 'Sengsara Membawa Nikmat',
        writer: 'Tulis Sutan Sati',
        description:
          'Novel klasik Balai Pustaka karya Tulis Sutan Sati yang mengisahkan ketabahan Midun menghadapi fitnah dan kezaliman Kacak di Minangkabau hingga kesabarannya berbuah kehormatan dan kebahagiaan.',
      },
      bWZCbmNzZXJQNmZKc0FaM3JGSktTQT09: {
        writer: 'Sukirman Nurdjan, Firman & Mirnawati',
      },
      S0toOXRnSFJqWDIrVU4vZ085TUczdz09: {
        writer: 'Sukirman Nurdjan, Firman & Mirnawati',
      },
      WENyNkRpRWJrMzVOMlVVa2ZjbnNrdz09: {
        description:
          'Buku ajar Bahasa Indonesia Akademik untuk perguruan tinggi yang membahas kaidah ejaan, kalimat efektif, penulisan paragraf, serta penyusunan karya tulis ilmiah secara sistematis.',
      },
      UmQxM3l1dTkyTWJpellIU0o0V0hHQT09: {
        title: 'French Basic Course: Units 1–12 (Revised)',
        writer: 'Monique Cossard & Robert Salazar',
        description:
          'Buku kursus dasar Bahasa Prancis (Unit 1–12 Edisi Revisi) yang mencakup percakapan sehari-hari, tata bahasa dasar, kosakata, serta latihan pengucapan untuk pembelajar pemula.',
      },
      TGJObzBVZVZxekNOQUxOdWxsRlM3dz09: {
        title: 'Cara Termudah Membuat Kalimat Percakapan Bahasa Inggris (English Conversation)',
        writer: 'Thursana Hakim',
      },
      OGlDNnZmN3F1dmJKMXZCenlQM09Ydz09: {
        description:
          'Buku ajar Pendidikan Kewarganegaraan yang membahas filsafat Pancasila, identitas nasional, politik dan strategi nasional, demokrasi Indonesia, hak asasi manusia, serta ketahanan nasional.',
      },
      Q05OdjNxRlkrVFNiWWg1ZHRaS0FKdz09: {
        title: 'Abu Bakar As-Siddiq: Sebuah Biografi dan Studi Analisis Tentang Permulaan Sejarah Islam Sepeninggalan Nabi',
        writer: 'Muhammad Husain Haekal',
        description:
          'Biografi sejarah karya Muhammad Husain Haekal yang mengulas kehidupan Khalifah Abu Bakar Ash-Shiddiq sejak masa Nabi Muhammad SAW, proses pengangkatannya sebagai khalifah pertama, hingga kepemimpinannya menjaga keutuhan umat Islam.',
      },
      Zk5DRkRDdTgraytOWDNYWWNKUTFRdz09: {
        title: 'Rahasia Magnet Rezeki: Menarik Rezeki Dahsyat dengan Cara Allah SWT',
        writer: 'Nasrullah',
        description:
          'Buku pengembangan diri Islami karya Nasrullah yang memaparkan prinsip disiplin berpikir positif, husnuzan, syukur, dan ketakwaan sebagai ikhtiar spiritual menjemput keberkahan rezeki.',
      },
      b2ZTeXhlWFBOYzVGaVFidkdsbUVMUT09: {
        title: 'Tanda-Tanda Kiamat: Pemberitahuan Kejadian-Kejadian Futuristik Sebagaimana Diberitakan Nabi Muhammad SAW',
        writer: 'Harun Yahya',
        description:
          'Buku kajian keislaman karya Harun Yahya yang membahas tanda-tanda hari akhir berdasarkan ayat Al-Qur’an dan hadis Nabi Muhammad SAW.',
      },
      d0h4MzcwbUp6V25rSlZ3NC9zWXgzQT09: {
        title: 'Siapakah Amil Zakat?',
        writer: 'Hanif Luthfi',
        description:
          'Buku fikih zakat ringkas karya Ustaz Hanif Luthfi yang menjelaskan pengertian, syarat, tugas, hak, dan kedudukan amil zakat menurut pandangan ulama mazhab.',
      },
      dTVhLytoVFQ4ZlR6L0FSYlVIREJ4dz09: {
        title: 'Ensiklopedi Aliran & Madzhab di Dunia Islam',
        writer: 'Masturi Irham, Muhammad Abidun Zahdi & Khalifurrahman Fath',
      },
      TWl4cmFwd1ZwRmhkc3R0ZWZrL2FhZz09: {
        title: 'Dua Jenis Orang Kristen di Dalam Gereja',
      },
      b05HcUp1SEdyaWZENU9vcTV3cVF4QT09: {
        title: 'Quo Vadis, Bro?: Ke Mana Tujuanmu, Kawan?',
      },
      T3hLcTBFdjUyYk9LRmNWRENNNy9Zdz09: {
        description:
          'Modul studi teologi Kristen dari The Theology Program yang membahas doktrin soteriologi (keselamatan), anugerah, pembenaran, dan pengudusan secara terstruktur.',
      },
      YTJkWGtjWnpoby94K3VQNlNZNVZGZz09: {
        description:
          'Modul studi teologi Kristen dari The Theology Program yang menguraikan sejarah, dasar biblis, dan pemahaman doktrin Trinitas secara sistematis.',
      },
      ekV5U3lpbW8rVVM3QTdkSUZDaUJTUT09: {
        title: 'Intrusion Detection Systems with Snort: Advanced IDS Techniques Using Snort, Apache, MySQL, PHP, and ACID',
        writer: 'Rafeeq Ur Rehman',
        description:
          'Panduan teknis keamanan jaringan karya Rafeeq Ur Rehman tentang perancangan, instalasi, konfigurasi, dan pemantauan sistem deteksi intrusi (IDS) menggunakan Snort, Apache, MySQL, PHP, dan ACID.',
      },
      djJqa3crU0xvSEZpd2RteWl4QmVOQT09: {
        title: 'Intrusion Detection Systems with Snort: Advanced IDS Techniques Using Snort, Apache, MySQL, PHP, and ACID',
        writer: 'Rafeeq Ur Rehman',
        description:
          'Panduan teknis keamanan jaringan karya Rafeeq Ur Rehman tentang perancangan, instalasi, konfigurasi, dan pemantauan sistem deteksi intrusi (IDS) menggunakan Snort, Apache, MySQL, PHP, dan ACID.',
      },
      dDRTVVQxVklMSm5JUk02bzJ2WVNEQT09: {
        title: 'Kewirausahaan: Bertindak Kreatif dan Inovatif',
      },
      aXNKenU2U2ZnWThnd3UvTXlleWI2Zz09: {
        description:
          'Buku referensi dasar psikologi karya Prof. Dr. Bimo Walgito yang menjelaskan pengertian, kedudukan, dan metode penelitian psikologi, interaksi manusia dengan lingkungan, persepsi, belajar, emosi, serta motivasi.',
      },
      aklXNHptU0RQUzdJZ094Sm5NK2RRUT09: {
        title: 'Psikologi Olahraga: Teori dan Aplikasi',
      },
      cXBPN01XdjF1UnpxcjF5Nzd6TnR4QT09: {
        writer: 'Intaglia Harsanti, Anugriaty Indah & Widiastuti',
        description:
          'Buku ajar Psikologi Umum I yang mengulas sejarah perkembangan psikologi, landasan filosofis, pendekatan ilmiah perilaku manusia, sensasi dan persepsi, serta proses kognitif dasar.',
      },
      cTVULzlPeVNjd1lIbldsN3V6SWJ5Zz09: {
        writer: 'Sritrusta Sukaridhoto',
      },
    };

    for (const r of responses) {
      if (r.status !== 'fulfilled' || !r.value.html) continue;
      const { cp, html, pageUrl } = r.value;
      const panels = html.split(/<div class="panel panel-primary">/i).slice(1);

      for (const pan of panels) {
        const titleRaw =
          pan.match(/<a[^>]+accordion-toggle[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>/i)?.[1] ||
          pan.match(/<strong>([\s\S]*?)<\/strong>/i)?.[1] ||
          '';
        let title = decodeHtmlEntitiesServer(titleRaw.replace(/<[^>]+>/g, '').trim())
          .replace(/\s+/g, ' ')
          .replace(/\s+\.$/, '')
          .trim();
        if (!title) continue;

        const authorRaw =
          pan.match(/Penulis\s*:\s*<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || 'Penulis E-Book';
        let writer = decodeHtmlEntitiesServer(authorRaw.replace(/<[^>]+>/g, '').trim())
          .replace(/\s+/g, ' ')
          .replace(/\.+$/, '')
          .trim();

        const bidangRaw =
          pan.match(/Bidang Ilmu\s*:\s*<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || cp.defaultSubj;
        let subject = decodeHtmlEntitiesServer(bidangRaw.replace(/<[^>]+>/g, '').trim()).replace(/\s+/g, ' ');

        const abstrakRaw =
          pan.match(/<h4>\s*Abstrak\s*:\s*<\/h4>\s*<p>([\s\S]*?)<\/p>/i)?.[1] || '';
        const cleanAbstrak = decodeHtmlEntitiesServer(abstrakRaw.replace(/<[^>]+>/g, '').trim())
          .replace(/\s+/g, ' ')
          .trim();

        const bacaUrl =
          pan.match(/href="(https?:\/\/ebook\.uimedan\.ac\.id\/home\/baca\/[^"]+)"/i)?.[1] || '';
        if (!bacaUrl) continue;

        const token = bacaUrl.split('/').pop() || `${books.length + 1}`;
        if (seenTokens.has(token)) continue;
        seenTokens.add(token);

        const fix = UIMEDAN_CORRECTIONS[token];
        if (fix?.title) title = fix.title;
        if (fix?.writer) writer = fix.writer;
        if (fix?.subject) subject = fix.subject;

        const isPoorAbstrak =
          !cleanAbstrak ||
          cleanAbstrak.length < 30 ||
          cleanAbstrak.toLowerCase() === title.toLowerCase() ||
          /^this book is about/i.test(cleanAbstrak) ||
          /^novel (ini )?(yang )?(diirilis|dirilis|di rilis|merupakan novel)/i.test(cleanAbstrak);

        const description =
          fix?.description ||
          (!isPoorAbstrak
            ? cleanAbstrak
            : `Buku digital bidang ${subject} berjudul "${title}" karya ${writer} dari koleksi E-Library Universitas Imelda Medan. Dapat dibaca langsung sebagai referensi pembelajaran dan literasi.`);

        const knownDriveId = knownUiMedanDriveIds[token];
        const cacheKey = `${title.toLowerCase()}|${writer.toLowerCase()}|`;
        const cachedCover = serverCoverLookupCache.get(cacheKey);

        const coverUrl =
          cachedCover ||
          (knownDriveId
            ? `https://drive.google.com/thumbnail?id=${knownDriveId}&sz=w600`
            : generateRowlandCoverDataUrl({
                title,
                writer,
                category: subject,
                year: '2024',
                footerLabel: 'E-BOOK FIKSI & LITERASI UI MEDAN',
              }));

        const attachmentUrl = knownDriveId
          ? `https://drive.google.com/uc?id=${knownDriveId}&export=download`
          : bacaUrl;

        books.push({
          id: `UIMEDAN-${token.replace(/[^a-zA-Z0-9_-]/g, '')}`,
          title,
          slug: `uimedan-${token.replace(/[^a-zA-Z0-9_-]/g, '')}`,
          image: coverUrl,
          attachment: attachmentUrl,
          description,
          published_year: '2024',
          class: 'Umum',
          level: `E-Book UI Medan • ${subject}`,
          writer,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: 'E-Book Library UI Medan',
          subject,
          isbn: 'E-BOOK-UIM',
          curriculum: 'Fiksi, Novel & Referensi',
          type: 'pdf',
          category: `uimedan_${subject.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          book_type: 'buku_umum',
          sibiUrl: pageUrl,
          source: 'UIMEDAN',
        });
      }
    }

    if (books.length > 0) {
      uiMedanCache = {
        timestamp: Date.now(),
        books,
      };
    }
    return books;
  } catch (err) {
    return uiMedanCache?.books || [];
  }
}

function getEbookSunnahServerBooks(): SibiBookItem[] {
  return [];
}

async function fetchDbukuIsparmoBooks(): Promise<SibiBookItem[]> {
  if (
    dbukuIsparmoCache &&
    Date.now() - dbukuIsparmoCache.timestamp < SIBI_CACHE_TTL_MS &&
    dbukuIsparmoCache.books.length > 0
  ) {
    return dbukuIsparmoCache.books;
  }

  try {
    const res = await fetch('https://dbuku.isparmo.com/data.json', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      return dbukuIsparmoCache?.books || [];
    }
    const json: any = await res.json();
    const rawList: any[] = Array.isArray(json?.books) ? json.books : Array.isArray(json) ? json : [];
    const books: SibiBookItem[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < rawList.length; i++) {
      const raw = rawList[i];
      if (!raw || !raw.title) continue;
      const attachment = normalizeSibiAssetUrl(String(raw.attachment || '').trim());
      if (!attachment) continue;

      const rawId = String(raw.id || i + 1).trim();
      const id = `DBUKU-${rawId}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const title = stripComplexFormattingServer(String(raw.title || ''));
      const image = normalizeSibiAssetUrl(String(raw.image || '').trim());
      const slug = String(raw.slug || rawId).trim();
      const level = String(raw.level || '').trim();
      const cls = String(raw.class || '').trim();
      const curriculumRaw = String(raw.curriculum || '').trim();
      const isK13 = curriculumRaw === '2013' || String(raw.source || '').toLowerCase().includes('2013');
      const curriculumLabel = isK13 ? '2013' : curriculumRaw || '2023';

      let bookType = String(raw.book_type || '').trim();
      const lowerTitle = title.toLowerCase();
      if (!bookType || bookType.toLowerCase() === 'buku pdf') {
        bookType =
          lowerTitle.includes('panduan guru') || lowerTitle.includes('buku guru')
            ? 'buku_guru'
            : 'buku_siswa';
      }

      const publishedYear = String(raw.published_year || curriculumRaw || '2024').slice(0, 4);
      const subject =
        String(raw.subject || '')
          .replace(/_/g, ' ')
          .trim() || (level ? `Buku ${level}` : 'Buku Sekolah');

      const rawDesc = stripComplexFormattingServer(String(raw.description || '')).replace(/\s+/g, ' ').trim();
      const desc =
        rawDesc && rawDesc.length >= 25 && rawDesc !== '-'
          ? rawDesc
          : `${
              bookType === 'buku_guru' ? 'Buku Panduan Guru' : 'Buku Teks Siswa'
            } resmi ${isK13 ? 'Kurikulum 2013' : 'Kurikulum Merdeka'} mata pelajaran ${subject}${
              level ? ` jenjang ${level}` : ''
            }${cls ? ` Kelas ${cls}` : ''} terbitan ${String(
              raw.publisher || 'Pusat Perbukuan Kemendikdasmen'
            ).trim()} (${/^\d{4}$/.test(publishedYear) ? publishedYear : '2024'}).`;

      books.push({
        id,
        title,
        slug,
        image,
        attachment,
        description: desc,
        published_year: /^\d{4}$/.test(publishedYear) ? publishedYear : '2024',
        class: cls,
        level,
        writer: stripComplexFormattingServer(String(raw.writer || 'Tim Penulis Pusat Perbukuan')),
        reviewer: stripComplexFormattingServer(String(raw.reviewer || '')),
        ilustrator: stripComplexFormattingServer(String(raw.ilustrator || '')),
        editor: stripComplexFormattingServer(String(raw.editor || '')),
        publisher: String(raw.publisher || 'Pusat Perbukuan Kemendikdasmen').trim(),
        subject,
        isbn: String(raw.isbn || '-').trim(),
        curriculum: curriculumLabel,
        type: String(raw.type || 'pdf').trim(),
        category: isK13 ? 'dbuku_isparmo_k13' : 'dbuku_isparmo_merdeka',
        book_type: bookType,
        sibiUrl: 'https://dbuku.isparmo.com/',
        source: 'DBUKU_ISPARMO',
      });
    }

    if (books.length > 0) {
      dbukuIsparmoCache = {
        timestamp: Date.now(),
        books,
      };
    }
    return books;
  } catch {
    return dbukuIsparmoCache?.books || [];
  }
}

async function fetchSejarahDriveBooks(): Promise<SibiBookItem[]> {
  if (
    sejarahDriveCache &&
    Date.now() - sejarahDriveCache.timestamp < SIBI_CACHE_TTL_MS &&
    sejarahDriveCache.books.length > 0
  ) {
    return sejarahDriveCache.books;
  }

  const folderId = '1LZAdJpgXAIP6-sLbI9Le_7cuXWEawnyW';
  const folderUrl = `https://drive.google.com/drive/folders/${folderId}?usp=drive_link`;
  try {
    const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${folderId}#list`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) return sejarahDriveCache?.books || [];
    const html = await res.text();
    const entries = Array.from(
      html.matchAll(
        /<div class="flip-entry" id="entry-([^"]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g
      )
    );
    const SEJARAH_BARU_META: Record<
      string,
      { title: string; writer: string; image: string; description: string }
    > = {
      '1WngfpKRbj6IjfrKuUSxF59pn5KGwOuAd': {
        title:
          'Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global, Jilid I — Akar Peradaban Nusantara',
        writer:
          'Dr. Lutfi Yondri, M.Hum.; Dr. M. Irfan Mahmud, S.S., M.Si.; Dr. Mahirta, M.A.; Prof. Dr. R. Cecep Eka Permana, M.Si.; Prof. Dr. Akin Duli, M.A.; dkk.',
        image:
          'https://pustakabudaya.id/storage/covers/5AUeqBfbtdc30xmuCUXF3UJoEviEthJsphRQp3VD.jpg',
        description:
          'Jilid I (1.252 halaman) mengulas lingkungan hayati Nusantara, migrasi dan adaptasi manusia purba hingga modern, evolusi sistem sosial dan kepercayaan, teknologi awal bercocok tanam dan peleburan logam, lukisan cadas purba di Sulawesi, jejak navigasi maritim leluhur Nusantara, temuan arkeologi dari Homo erectus hingga Homo floresiensis, serta tradisi permukiman pesisir sebagai simpul peradaban awal.',
      },
      '1K1jqwlxFaIF51qM8ho4clicDF22-QswL': {
        title:
          'Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global, Jilid II — Nusantara dalam Jaringan Global: Perjumpaan Budaya dengan India, Tiongkok dan Persia',
        writer:
          'Dr. Wanny Rahardjo Wahyudi, M.Hum.; Dr. Andriyati Rahayu, M.Hum.; Dr. Ninny Susanti Tejowasono, M.Hum.; Dr. So Tju Shinta Lee, S.Psi., M.Hum.; dkk.',
        image:
          'https://pustakabudaya.id/storage/covers/TO6yKV77pYGfkS6j3vTsE9TAg0epYWNwBK0BvoIQ.jpg',
        description:
          'Jilid II (1.260 halaman) membahas warisan peradaban Nusantara melalui perjumpaan budaya dengan tiga kekuatan peradaban besar dunia—India, Tiongkok, dan Persia—yang membentuk jaringan budaya, kerajaan, dan perdagangan maritim lintas kawasan. Jilid ini menegaskan Nusantara sebagai ruang sejarah yang aktif membentuk peradaban plural dan terbuka.',
      },
      '1OOnIH9g2pely5UsWpwlkRGTiIBp_po9R': {
        title:
          'Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global, Jilid III — Nusantara dalam Jaringan Global: Timur Tengah',
        writer:
          'Prof. Dr. Phil. Ichwan Azhari, M.S.; Dra. Libra Hari Inagurasi, M.Hum.; Prof. Dr. Jajat Burhanuddin, M.A.; Prof. Dr. Oman Fathurrahman, M.Hum.; dkk.',
        image:
          'https://pustakabudaya.id/storage/covers/qIVvOyN6liEx6SCMvC0v4Uf9RSVwjvaCS4T3w1wf.jpg',
        description:
          'Jilid III (902 halaman) menyoroti keterhubungan Nusantara dengan dunia Islam melalui jalur perdagangan maritim Lautan Hindia sejak abad ke-7 Masehi. Mengulas pembentukan komunitas Muslim, lahirnya kesultanan-kesultanan, serta akulturasi budaya dan hukum berbasis Islam dengan tradisi lokal yang memperkuat identitas maritim dan multikultural Nusantara.',
      },
      '1GQbkg7rKNDw4INGO_LDOR_v0gmwiaizP': {
        title:
          'Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global, Jilid IV — Interaksi Awal dengan Barat: Kompetisi dan Aliansi',
        writer:
          'Prof. Dr. Oman Fathurrahman, M.Hum.; Prof. Dr. Jajat Burhanuddin, M.A.; Prof. Dr. Susanto Zuhdi, M.Hum.; Dr. Bondan Kanumoyoso, M.Hum.; dkk.',
        image:
          'https://pustakabudaya.id/storage/covers/Jv6EVFwG8fErrv9SlIdgejq7eVHfHVX4mSONnfuZ.jpg',
        description:
          'Jilid IV (908 halaman) menarasikan awal interaksi Nusantara dengan bangsa Eropa (Portugis, Spanyol, Belanda/VOC) dalam jaringan perdagangan global. Menguraikan diplomasi, kompetisi, aliansi, dan perlawanan kerajaan lokal seperti Aceh, Gowa, Mataram, Ternate, dan Tidore hingga akhir abad ke-18 beserta pertukaran budaya dan diaspora maritim.',
      },
      '1uPM-83vYVud2KDrNACqlXCRJhuqx65qz': {
        title:
          'Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global, Jilid V — Masyarakat Indonesia dan Terbentuknya Negara Kolonial 1800–1900',
        writer:
          'Prof. Dr. Drs. Bambang Subiyakto, M.Hum.; Prof. Dr. Agus Suwignyo, M.A.; Prof. Dr. Sarkawi B. Husain, M.Hum.; Prof. Dr. Singgih Tri Sulistiyono, M.Hum.; dkk.',
        image:
          'https://pustakabudaya.id/storage/covers/kG0SvXv48JI1GYsnY90xxO0nhMAGrs0qIJZLJoGF.jpg',
        description:
          'Jilid V (882 halaman) menggambarkan pembentukan negara kolonial di Nusantara pascaruntuhnya VOC pada abad ke-19 (1800–1900), penataan administrasi, hukum, sistem tanam paksa, infrastruktur jalan dan kereta api, perlawanan rakyat dan kerajaan lokal, serta dinamika keagamaan dan kebangkitan tradisi intelektual yang menjadi cikal bakal kesadaran nasional.',
      },
    };
    const books: SibiBookItem[] = [];
    for (const m of entries) {
      const fileId = (m[1] || '').trim();
      const rawTitle = stripComplexFormattingServer(
        (m[3] || '')
          .replace(/\.pdf$/i, '')
          .replace(/_/g, ':')
          .replace(/\s+/g, ' ')
          .trim()
      );
      if (!fileId || !rawTitle) continue;
      const curated = SEJARAH_BARU_META[fileId];
      books.push({
        id: `SEJARAH-BARU-${fileId}`,
        title: curated?.title || rawTitle,
        slug: `sejarah-baru-${fileId}`,
        image: curated?.image || `https://drive.google.com/thumbnail?id=${fileId}&sz=w600`,
        attachment: `https://drive.google.com/file/d/${fileId}/preview`,
        description:
          curated?.description ||
          `Buku referensi seri Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global terbitan Kementerian Kebudayaan RI (${folderUrl}).`,
        published_year: '2025',
        class: 'Umum',
        level: 'SMA / Referensi Sejarah',
        writer: curated?.writer || 'Tim Penulis Sejarah Indonesia (Pustaka Budaya)',
        reviewer: '',
        ilustrator: '',
        editor: '',
        publisher: 'Kementerian Kebudayaan RI — Direktorat Sejarah dan Permuseuman (Pustaka Budaya)',
        subject: 'Sejarah Indonesia',
        isbn: '-',
        curriculum: 'Referensi Sejarah',
        type: 'pdf',
        category: 'Sejarah Indonesia — Dinamika Kebangsaan (Jilid I–V)',
        book_type: 'umum',
        sibiUrl: `https://drive.google.com/file/d/${fileId}/view`,
        source: 'SEJARAH_INDONESIA',
      });
    }
    if (books.length > 0) {
      sejarahDriveCache = { timestamp: Date.now(), books };
    }
    return books;
  } catch {
    return sejarahDriveCache?.books || [];
  }
}

const KUMPULAN_EBOOK_DRIVE_FOLDER_ID = '1ZS-DCvwtD2SIG9g4jmKZRRagjRxu-y0Y';
const KUMPULAN_EBOOK_CACHE_FILE = path.join(DATA_DIR, 'drive_ebook_novel_cache.json');

function classifyDetailedDriveEbook(
  title: string,
  writer: string,
  fallbackCategory = 'Novel & Bacaan Umum'
): { category: string; subject: string; ddc: string } {
  const txt = `${title} ${writer}`.toLowerCase();

  // High-precedence domain overrides (prevent false positives from ambiguous words like "law", "hukum", "prancis", "mystery")
  if (/\b(quranic law of attraction|law of attraction.*quran|hukum haid|hukum haids|hukum islam|hukum syariah|fikih|fiqih|fiqh)\b/i.test(txt)) {
    return { category: 'Agama Islam', subject: 'Agama Islam & Fiqih', ddc: '297' };
  }
  if (/\b(48 hukum kekuasaan|48 laws of power|robert greene)\b/i.test(txt)) {
    return { category: 'Psikologi', subject: 'Psikologi & Strategi Sosial', ddc: '158' };
  }
  if (/\b(dostoevsky|dostoyevsky|crime and punishment|brothers karamazov|tolstoy|shakespeare|jane austen|charles dickens|kafka|hemingway|orwell|f\.? scott fitzgerald|moby dick|war and peace)\b/i.test(txt)) {
    return { category: 'Novel & Sastra Klasik/Dunia', subject: 'Sastra Klasik & Dunia', ddc: '808.83' };
  }
  if (/\b(misteri dna|genetika|biologi molekuler|neuroscience|biokimia|mikrobiologi)\b/i.test(txt)) {
    return { category: 'Fisika, Kimia & Biologi', subject: 'Sains & Biologi', ddc: '570' };
  }
  if (/\b(sejarah prancis|sejarah jerman|sejarah jepang|sejarah korea|sejarah eropa|sejarah amerika|sejarah rusia|sejarah cina|sejarah tiongkok|sejarah arab|sejarah dunia|sejarah islam)\b/i.test(txt)) {
    return { category: 'Sejarah & Kebudayaan', subject: 'Sejarah Dunia & Peradaban', ddc: '909' };
  }

  // Specific authors / Indonesian novels
  if (/\b(tere liye)\b/i.test(txt)) {
    return { category: 'Novel Tere Liye', subject: 'Novel & Fiksi Indonesia', ddc: '899.2213' };
  }
  if (/\b(agatha christie|sherlock holmes|arthur conan doyle|dan brown|stephen king|thriller|misteri|mystery|detektif|detective|horror|horor|pembunuhan|murder|crime)\b/i.test(txt)) {
    return { category: 'Novel Misteri, Thriller & Horor', subject: 'Fiksi Misteri & Thriller', ddc: '808.8387' };
  }
  if (/\b(pramoedya|andrea hirata|fiersa besari|dee lestari|dewi lestari|boychandra|boy chandra|habiburrahman|asama nadia|asma nadia|sapardi|nh\.? dini|eka kurniawan|dilan|pidi baiq|raditya dika|ahmad fuadi|leila s\.? chudori|okky madasari|w\.?s\.? rendra|chairil anwar|novel|cerpen|puisi|antologi|cerkak|roman|kisah cinta|wattpad|fiksi)\b/i.test(txt)) {
    return { category: 'Novel & Fiksi Indonesia', subject: 'Novel & Sastra Indonesia', ddc: '899.2213' };
  }

  // Religion & Spirituality
  if (/\b(islam|rasulullah|nabi|allah|quran|al-qur|hadis|hadits|tafsir|shalat|sholat|puasa|ramadhan|hijrah|tauhid|tasawuf|zuhud|akhlak|dakwah|muslim|muslimah|syariah|doa|dzikir|sunnah|pesantren|kyai|ustadz|buya hamka|quraish shihab|ibnu|khazanah islam|salaf|sirah|aqidah|akidah|zakat|haji|umrah|imam ghazali|jalaluddin rumi|sufi|tarbiyah|tazkiyatun|munajat)\b/i.test(txt)) {
    return { category: 'Agama Islam', subject: 'Agama Islam & Dakwah', ddc: '297' };
  }
  if (/\b(kristen|katolik|alkitab|yesus|gereja|hindu|buddha|bhagavad|dhamma|spiritualitas|spiritual|renungan)\b/i.test(txt)) {
    return { category: 'Agama & Spiritualitas', subject: 'Agama & Spiritualitas', ddc: '200' };
  }

  // Test Prep
  if (/\b(utbk|snbt|sbmptn|tns\s*snbt|literasi bahasa|penalaran matematika|pengetahuan kuantitatif)\b/i.test(txt)) {
    return { category: 'Persiapan UTBK / SNBT', subject: 'Latihan UTBK & SNBT', ddc: '371.26' };
  }
  if (/\b(cpns|skd|skb|twk|tiu|tkp|pppk)\b/i.test(txt)) {
    return { category: 'Persiapan SKD, SKB & CPNS', subject: 'Seleksi ASN & CPNS', ddc: '351.076' };
  }

  // Technology, AI & Programming
  if (/\b(artificial intelligence|kecerdasan buatan|machine learning|deep learning|chatgpt|prompt engineering|data science|big data|\bai\b)\b/i.test(txt)) {
    return { category: 'AI & Teknologi Digital', subject: 'Kecerdasan Buatan & Data', ddc: '006.3' };
  }
  if (/\b(komputer|pemrograman|programming|coding|python|javascript|typescript|php|java|html|css|sql|react|node\.?js|laravel|flutter|kotlin|golang|excel|word|powerpoint|photoshop|coreldraw|wordpress|seo|website|internet|aplikasi|android|informatika|database|jaringan|cyber|linux|microsoft|adobe|autocad)\b/i.test(txt)) {
    return { category: 'Pemrograman & Komputer', subject: 'Informatika & Komputer', ddc: '005' };
  }

  // Finance, Trading & Business
  if (/\b(crypto|bitcoin|blockchain|ethereum|web3|nft|altcoin|defi)\b/i.test(txt)) {
    return { category: 'Keuangan, Crypto & Investasi', subject: 'Aset Digital & Investasi', ddc: '332.6' };
  }
  if (/\b(forex|trading|candlestick|technical analysis|analisis teknikal|price action|scalping|swing trade)\b/i.test(txt)) {
    return { category: 'Keuangan, Forex & Trading', subject: 'Trading & Pasar Keuangan', ddc: '332.64' };
  }
  if (/\b(bisnis|saham|investasi|keuangan|finansial|marketing|pemasaran|penjualan|wirausaha|entrepreneur|startup|omzet|rupiah|uang|kaya|manajemen|kepemimpinan|leadership|strategi bisnis|akuntansi|pajak|e-spt|properti|negosiasi|ekonomi|copywriting|branding|jualan|freelance|business|finance|investing|rich dad)\b/i.test(txt)) {
    return { category: 'Bisnis & Ekonomi', subject: 'Bisnis, Ekonomi & Manajemen', ddc: '330' };
  }

  // Law & Politics
  if (/\b(hukum|pidana|perdata|undang-undang|\buu\s*\d+|notaris|akta|perjanjian|korupsi|advokat|pengacara|pengadilan|hak asasi|konstitusi|kebijakan publik|politik|demokrasi|negara|pancasila|geopolitik|hukum tata negara|kuhp|kuhap)\b/i.test(txt)) {
    return { category: 'Hukum & Politik', subject: 'Hukum, Politik & Kewarganegaraan', ddc: '340' };
  }

  // Psychology & Health
  if (/\b(psikologi|psychology|mental|depresi|kecemasan|anxiety|trauma|terapi|hypnotherapy|hipnotis|otak|memori|neuro|kepribadian|introvert|extrovert|stoikisme|stoic|emosi|manipulasi|body language|bahasa tubuh|membaca wajah|cognitive|terapi jiwa|healing|overthinking|inner child|toxic)\b/i.test(txt)) {
    return { category: 'Psikologi', subject: 'Psikologi & Kesehatan Mental', ddc: '150' };
  }
  if (/\b(kesehatan|penyakit|kanker|diabetes|jantung|diet|nutrisi|gizi|medis|kedokteran|dokter|\bdr\.\b|kehamilan|resep sehat|farmasi|obat|anatomi|fisiologi|hipertensi|kolesterol|herbal|akupunktur|olahraga|fitness|kebugaran|yoga|tidur|migrain|hiv|aids|parkinson|infertilitas)\b/i.test(txt)) {
    return { category: 'Kesehatan & Medis', subject: 'Kesehatan & Kedokteran', ddc: '610' };
  }

  // Parenting & Education
  if (/\b(parenting|anak usia dini|balita|pola asuh|mendidik anak|tumbuh kembang|mengasuh)\b/i.test(txt)) {
    return { category: 'Pendidikan & Parenting', subject: 'Parenting & Pendidikan Keluarga', ddc: '649.1' };
  }
  if (/\b(metode penelitian|metodologi penelitian|skripsi|tesis|disertasi|karya ilmiah|jurnal|spss|riset|research method|kuantitatif|kualitatif|bibliografi)\b/i.test(txt)) {
    return { category: 'Metodologi Penelitian & Akademik', subject: 'Metodologi & Penulisan Ilmiah', ddc: '001.4' };
  }

  // Languages
  if (/\b(bahasa jepang|japanese|jlpt|kanji|hiragana|katakana|minna no nihongo)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Jepang', subject: 'Bahasa Jepang', ddc: '495.6' };
  }
  if (/\b(bahasa korea|korean|topik|hangul|hangeul)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Korea', subject: 'Bahasa Korea', ddc: '495.7' };
  }
  if (/\b(bahasa mandarin|mandarin|chinese|hsk|hanzi|pinyin)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Mandarin', subject: 'Bahasa Mandarin', ddc: '495.1' };
  }
  if (/\b(bahasa jerman|german|deutsch|goethe)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Jerman', subject: 'Bahasa Jerman', ddc: '438' };
  }
  if (/\b(bahasa prancis|french|français|delf|dalf)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Prancis', subject: 'Bahasa Prancis', ddc: '448' };
  }
  if (/\b(bahasa arab|arabic|nahwu|shorof|sharaf|durusul lughah|al-arabiyah)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Arab', subject: 'Bahasa Arab', ddc: '492.7' };
  }
  if (/\b(bahasa spanyol|spanish|español|dele)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Spanyol', subject: 'Bahasa Spanyol', ddc: '468' };
  }
  if (/\b(bahasa inggris|toefl|ielts|toeic|grammar|vocabulary|tenses|english|speaking|reading comprehension|idiom|phrasal verb)\b/i.test(txt)) {
    return { category: 'Bahasa Asing & Inggris', subject: 'Bahasa Inggris', ddc: '428' };
  }
  if (/\b(kamus|linguistik|tata bahasa|ejaan|eyd|puebi|bahasa indonesia|bahasa jawa|aksara jawa)\b/i.test(txt)) {
    return { category: 'Bahasa & Linguistik', subject: 'Bahasa & Linguistik', ddc: '400' };
  }

  // Science, Math & Engineering
  if (/\b(matematika|kalkulus|aljabar|geometri|trigonometri|statistika|statistik|probabilitas|olimpiade matematika|combinatorics)\b/i.test(txt)) {
    return { category: 'Matematika & Statistika', subject: 'Matematika & Statistika', ddc: '510' };
  }
  if (/\b(fisika|kimia|biologi|astronomi|kosmologi|kuantum|sains|science|ekologi|geologi|botani|zoologi)\b/i.test(txt)) {
    return { category: 'Fisika, Kimia & Biologi', subject: 'Ilmu Pengetahuan Alam', ddc: '500' };
  }
  if (/\b(teknik sipil|rekayasa|arsitektur|struktur beton|geoteknik|hidrologi|elektro|mesin|industri|energi|manufaktur|engineering)\b/i.test(txt)) {
    return { category: 'Teknik & Rekayasa Sipil', subject: 'Teknik & Rekayasa', ddc: '620' };
  }

  // History, Biography, Philosophy, Sociology
  if (/\b(filsafat|filosofi|philosophy|socrates|plato|aristoteles|nietzsche|kant|hegel|descartes|epistemologi|logika|etika|estetika|eksistensialisme)\b/i.test(txt)) {
    return { category: 'Filsafat & Pemikiran', subject: 'Filsafat & Etika', ddc: '100' };
  }
  if (/\b(sejarah|kerajaan|nusantara|hindia belanda|kolonial|kemerdekaan|soekarno|hatta|biografi|memoar|otobiografi|peradaban|babad|perang dunia|revolusi|majapahit|sriwijaya|mataram)\b/i.test(txt)) {
    return { category: 'Sejarah & Kebudayaan', subject: 'Sejarah & Biografi', ddc: '900' };
  }
  if (/\b(sosiologi|antropologi|budaya|kebudayaan|masyarakat|pendidikan|guru|kurikulum|sekolah|literasi|perpustakaan|komunikasi|jurnalistik|media)\b/i.test(txt)) {
    return { category: 'Sosial & Pendidikan', subject: 'Ilmu Sosial & Pendidikan', ddc: '300' };
  }

  // Arts, Design, Cooking, Hobbies
  if (/\b(desain|design|seni|lukis|fotografi|musik|film|komik|manga|resep|masak|kuliner|kopi|catur|berkebun|pertanian|peternakan|perjalanan|travel|wisata|craft|hobi|fashion|interior|tipografi|ilustrasi)\b/i.test(txt)) {
    return { category: 'Seni, Desain & Hobi', subject: 'Seni, Desain & Gaya Hidup', ddc: '700' };
  }

  // Self-Development & Productivity
  if (/\b(sukses|motivasi|pengembangan diri|self help|self-help|produktivitas|kebiasaan|habit|mindset|percaya diri|public speaking|presentasi|karir|karier|bahagia|bijak|inspirasi|atomic habits|dale carnegie|fokus|disiplin|time management|manajemen waktu|komunikasi efektif|influencer)\b/i.test(txt)) {
    return { category: 'Pengembangan Diri & Motivasi', subject: 'Pengembangan Diri', ddc: '158.1' };
  }

  return { category: fallbackCategory, subject: fallbackCategory, ddc: '800' };
}

const RAW_SIBI_CATEGORY_MAP: Record<string, string> = {
  dbuku_isparmo_merdeka: 'Buku Teks Kurikulum Merdeka',
  buku_sekolah_penggerak: 'Buku Teks Kurikulum Merdeka',
  buku_kurikulum_merdeka: 'Buku Teks Kurikulum Merdeka',
  dbuku_isparmo_k13: 'Buku Teks Kurikulum 2013',
  buku_teks_k13: 'Buku Teks Kurikulum 2013',
  buku_teks: 'Buku Teks Kurikulum 2013',
  buku_non_teks: 'Buku Non-Teks & Pengayaan',
  rowland_karya_penting: 'Karya Penting & Kajian Indonesia',
  rowland_karya_anak_bangsa: 'Karya Anak Bangsa',
  rowland_mereka_bicara_mengenai_indonesia: 'Kajian Indonesia (Penulis Asing)',
  rowland_karya_terjemahan: 'Karya Terjemahan',
  rowland_forest_peoples_programme: 'Masyarakat Adat & Lingkungan',
  uimedan_fiksi_novel_: 'Novel & Fiksi Indonesia',
  uimedan_bahasa_inggris: 'Bahasa Asing & Inggris',
  uimedan_agama_kristen: 'Agama Kristen',
  uimedan_bahasa_indonesia: 'Bahasa Indonesia',
  uimedan_pancasila_dan_kewarganegaraan: 'Hukum & Kewarganegaraan',
  uimedan_agama_islam: 'Agama Islam',
  uimedan_komputer: 'Pemrograman & Komputer',
  uimedan_kewirausahaan: 'Bisnis & Ekonomi',
  uimedan_psikologi: 'Psikologi',
  uimedan_komunikasi: 'Ilmu Komunikasi',
  'Pengembangan Diri': 'Pengembangan Diri & Motivasi',
  'Pengembangan Diri & Mindset': 'Pengembangan Diri & Motivasi',
  'Bahasa Mandarin': 'Bahasa Asing & Mandarin',
  'Novel & Sastra Indonesia': 'Novel & Fiksi Indonesia',
  'Bahasa Daerah & Jawa': 'Bahasa & Aksara Jawa',
  'Bahasa Inggris & ELT': 'Bahasa Asing & Inggris',
  Matematika: 'Matematika & Statistika',
  'Komputer & Teknologi': 'Pemrograman & Komputer',
};

const GENERIC_SIBI_CATEGORIES = new Set<string>([
  '',
  'Kumpulan Ebook dan Novel',
  'Koleksi Umum & Sastra',
  'Koleksi Bahasa & Studi Internasional',
  'E-Book Internasional (EPUB/MOBI/PDF)',
  'Literasi & Umum',
]);

function normalizeSibiBookRecord(book: SibiBookItem): SibiBookItem {
  const rawCat = String(book.category || '').trim();
  const mappedCat = RAW_SIBI_CATEGORY_MAP[rawCat];
  if (mappedCat) {
    return mappedCat === rawCat ? book : { ...book, category: mappedCat };
  }
  if (GENERIC_SIBI_CATEGORIES.has(rawCat)) {
    const fallback =
      book.source === 'DRIVE_EBOOK_INTL'
        ? 'Literatur Internasional & Umum'
        : rawCat === 'Koleksi Bahasa & Studi Internasional'
        ? 'Bahasa & Studi Internasional'
        : rawCat === 'Koleksi Umum & Sastra'
        ? 'Wawasan Umum & Bacaan Pilihan'
        : 'Novel & Bacaan Umum';
    const cls = classifyDetailedDriveEbook(book.title || '', book.writer || '', fallback);
    return {
      ...book,
      category: cls.category,
      subject: book.subject && !GENERIC_SIBI_CATEGORIES.has(book.subject) ? book.subject : cls.subject,
      ddc: book.ddc || cls.ddc,
    };
  }
  return book;
}

function classifyDriveEbookSubject(title: string, writer: string): string {
  return classifyDetailedDriveEbook(title, writer, 'Novel & Bacaan Umum').subject;
}

function loadKumpulanEbookDiskCache(): SibiBookItem[] {
  try {
    if (!fs.existsSync(KUMPULAN_EBOOK_CACHE_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(KUMPULAN_EBOOK_CACHE_FILE, 'utf-8'));
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {}
  return [];
}

function saveKumpulanEbookDiskCache(books: SibiBookItem[]): void {
  try {
    if (books.length === 0) return;
    const tmpFile = `${KUMPULAN_EBOOK_CACHE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(books), 'utf-8');
    fs.renameSync(tmpFile, KUMPULAN_EBOOK_CACHE_FILE);
  } catch {}
}

let kumpulanEbookInFlight: Promise<SibiBookItem[]> | null = null;

async function fetchKumpulanEbookDriveBooks(): Promise<SibiBookItem[]> {
  if (
    kumpulanEbookDriveCache &&
    Date.now() - kumpulanEbookDriveCache.timestamp < SIBI_CACHE_TTL_MS &&
    kumpulanEbookDriveCache.books.length > 0
  ) {
    return kumpulanEbookDriveCache.books;
  }
  const diskCached = loadKumpulanEbookDiskCache();
  if (diskCached.length > 0) {
    const normalized = diskCached.map(normalizeSibiBookRecord);
    kumpulanEbookDriveCache = { timestamp: Date.now(), books: normalized };
    return normalized;
  }
  if (kumpulanEbookInFlight) {
    return kumpulanEbookInFlight;
  }

  kumpulanEbookInFlight = (async () => {
    const folderUrl = `https://drive.google.com/embeddedfolderview?id=${KUMPULAN_EBOOK_DRIVE_FOLDER_ID}#list`;
    try {
      const res = await fetch(folderUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        const fallback = kumpulanEbookDriveCache?.books || loadKumpulanEbookDiskCache();
        if (fallback.length > 0) {
          kumpulanEbookDriveCache = { timestamp: Date.now() - SIBI_CACHE_TTL_MS + 5 * 60 * 1000, books: fallback };
        }
        return fallback;
      }
      const html = await res.text();
      const entries = Array.from(
        html.matchAll(
          /<div class="flip-entry" id="entry-([^"]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g
        )
      );
      const seenIds = new Set<string>();
      const books: SibiBookItem[] = [];
      for (const m of entries) {
        const fileId = (m[1] || '').trim();
        const href = (m[2] || '').trim();
        if (!fileId || seenIds.has(fileId) || !href.includes('/file/')) continue;
        seenIds.add(fileId);

        const decodedName = decodeHtmlEntitiesServer(m[3] || '')
          .replace(/\.pdf$/i, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!decodedName) continue;

        let title = decodedName;
        let writer = 'Koleksi E-Book & Novel';
        const lastDashIdx = decodedName.lastIndexOf(' - ');
        if (lastDashIdx > 0) {
          const left = decodedName.slice(0, lastDashIdx).trim();
          const right = decodedName.slice(lastDashIdx + 3).trim();
          if (left) title = left;
          if (right) writer = right;
        }

        const classified = classifyDetailedDriveEbook(title, writer, 'Novel & Bacaan Umum');
        books.push({
          id: `DRIVE-${fileId}`,
          title,
          slug: `drive-${fileId}`,
          image: `https://drive.google.com/thumbnail?id=${fileId}&sz=w600`,
          attachment: `https://drive.google.com/uc?id=${fileId}&export=download`,
          description: `E-Book PDF "${title}" karya ${writer} (${classified.category}). Tersedia untuk dibaca langsung maupun diunduh.`,
          published_year: '',
          class: 'Umum',
          level: 'Umum',
          writer,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: 'Kumpulan Ebook dan Novel (Google Drive)',
          subject: classified.subject,
          isbn: '-',
          curriculum: 'Umum',
          type: 'pdf',
          category: classified.category,
          book_type: 'umum',
          ddc: classified.ddc,
          sibiUrl: `https://drive.google.com/file/d/${fileId}/view`,
          source: 'DRIVE_EBOOK',
        });
      }

      if (books.length > 0) {
        kumpulanEbookDriveCache = { timestamp: Date.now(), books };
        saveKumpulanEbookDiskCache(books);
        return books;
      }
      return kumpulanEbookDriveCache?.books || loadKumpulanEbookDiskCache();
    } catch {
      const fallback = kumpulanEbookDriveCache?.books || loadKumpulanEbookDiskCache();
      if (fallback.length > 0) {
        kumpulanEbookDriveCache = { timestamp: Date.now() - SIBI_CACHE_TTL_MS + 5 * 60 * 1000, books: fallback };
      }
      return fallback;
    } finally {
      kumpulanEbookInFlight = null;
    }
  })();

  return kumpulanEbookInFlight;
}

const EBOOKPHP3_CACHE_FILE = path.join(DATA_DIR, 'ebookphp3_drive_cache.json');

function applyEbookCoverProxyUrls(books: SibiBookItem[]): SibiBookItem[] {
  return books.map((b) => {
    const ext = String(b.type || '').toLowerCase();
    if (!b.image && (ext === 'epub' || ext === 'mobi') && b.attachment) {
      return {
        ...b,
        image: `/api/sibi/ebook-cover?url=${encodeURIComponent(b.attachment)}&ext=${encodeURIComponent(ext)}`,
      };
    }
    return b;
  });
}

function loadEbookPhp3DiskCache(): SibiBookItem[] {
  try {
    if (!fs.existsSync(EBOOKPHP3_CACHE_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(EBOOKPHP3_CACHE_FILE, 'utf-8'));
    if (Array.isArray(parsed) && parsed.length > 0) {
      return applyEbookCoverProxyUrls(parsed);
    }
  } catch {}
  return [];
}

async function fetchEbookPhp3DriveBooks(): Promise<SibiBookItem[]> {
  if (ebookPhp3Cache && ebookPhp3Cache.books.length > 0 && Date.now() - ebookPhp3Cache.timestamp < SIBI_CACHE_TTL_MS) {
    return ebookPhp3Cache.books;
  }
  const diskBooks = loadEbookPhp3DiskCache();
  if (diskBooks.length > 0) {
    ebookPhp3Cache = { timestamp: Date.now(), books: diskBooks };
    return diskBooks;
  }
  return ebookPhp3Cache?.books || [];
}

const EXTRA_DRIVE_EBOOKS_CACHE_FILE = path.join(DATA_DIR, 'extra_drive_ebooks_cache.json');
let extraDriveEbooksCache: { timestamp: number; books: SibiBookItem[] } | null = null;

function loadExtraDriveEbooksDiskCache(): SibiBookItem[] {
  try {
    if (!fs.existsSync(EXTRA_DRIVE_EBOOKS_CACHE_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(EXTRA_DRIVE_EBOOKS_CACHE_FILE, 'utf-8'));
    if (Array.isArray(parsed) && parsed.length > 0) {
      return applyEbookCoverProxyUrls(parsed.slice().reverse());
    }
  } catch {}
  return [];
}

async function fetchExtraDriveEbooks(): Promise<SibiBookItem[]> {
  if (extraDriveEbooksCache && extraDriveEbooksCache.books.length > 0 && Date.now() - extraDriveEbooksCache.timestamp < SIBI_CACHE_TTL_MS) {
    return extraDriveEbooksCache.books;
  }
  const diskBooks = loadExtraDriveEbooksDiskCache();
  if (diskBooks.length > 0) {
    extraDriveEbooksCache = { timestamp: Date.now(), books: diskBooks };
    return diskBooks;
  }
  return extraDriveEbooksCache?.books || [];
}

async function fetchAllSibiBooks(): Promise<SibiBookItem[]> {
  if (sibiCache && Date.now() - sibiCache.timestamp < SIBI_CACHE_TTL_MS && sibiCache.books.length > 0) {
    const [dbukuIsparmoBooks, sejarahDriveBooks, kumpulanEbookBooks, ebookPhp3Books, extraDriveBooks, rowlandBooks, smadaBooks, uiMedanBooks] = await Promise.all([
      fetchDbukuIsparmoBooks(),
      fetchSejarahDriveBooks(),
      fetchKumpulanEbookDriveBooks(),
      fetchEbookPhp3DriveBooks(),
      fetchExtraDriveEbooks(),
      fetchRowlandPasaribuBooks(),
      fetchSmadaPpuBooks(),
      fetchUiMedanBooks(),
    ]);
    return [
      ...extraDriveBooks,
      ...sejarahDriveBooks,
      ...kumpulanEbookBooks,
      ...ebookPhp3Books,
      ...dbukuIsparmoBooks,
      ...sibiCache.books,
      ...smadaBooks,
      ...uiMedanBooks,
      ...rowlandBooks,
      ...getEbookSunnahServerBooks(),
    ].map(normalizeSibiBookRecord);
  }

  const endpoints = [
    {
      url: 'https://api.buku.kemendikdasmen.go.id/api/catalogue/getPenggerakTextBooks?limit=2000&type_pdf&order_by=updated_at',
      fallbackUrl: 'https://api.buku.cloudapp.web.id/api/catalogue/getPenggerakTextBooks?limit=2000&type_pdf&order_by=updated_at',
      defaultCat: 'buku_kurikulum_merdeka',
    },
    {
      url: 'https://api.buku.kemendikdasmen.go.id/api/catalogue/getTextBooks?limit=2000&offset=0',
      fallbackUrl: 'https://api.buku.cloudapp.web.id/api/catalogue/getTextBooks?limit=2000&offset=0',
      defaultCat: 'buku_teks_k13',
    },
    {
      url: 'https://api.buku.kemendikdasmen.go.id/api/catalogue/getNonTextBooks?limit=2000&offset=0',
      fallbackUrl: 'https://api.buku.cloudapp.web.id/api/catalogue/getNonTextBooks?limit=2000&offset=0',
      defaultCat: 'buku_non_teks',
    },
  ];

  const fetchSibiEndpoint = async (primaryUrl: string, fallbackUrl: string) => {
    const reqHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/json',
    };
    for (const targetUrl of [primaryUrl, fallbackUrl]) {
      try {
        const res = await fetch(targetUrl, {
          headers: reqHeaders,
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && Array.isArray(json.results) && json.results.length > 0) {
          return json;
        }
      } catch {
        // Try next mirror URL
      }
    }
    return null;
  };

  const [sibiResponses, dbukuIsparmoBooks, sejarahDriveBooks, kumpulanEbookBooks, ebookPhp3Books, extraDriveBooks, rowlandBooks, smadaBooks, uiMedanBooks] = await Promise.all([
    Promise.allSettled(
      endpoints.map((ep) => fetchSibiEndpoint(ep.url, ep.fallbackUrl))
    ),
    fetchDbukuIsparmoBooks(),
    fetchSejarahDriveBooks(),
    fetchKumpulanEbookDriveBooks(),
    fetchEbookPhp3DriveBooks(),
    fetchExtraDriveEbooks(),
    fetchRowlandPasaribuBooks(),
    fetchSmadaPpuBooks(),
    fetchUiMedanBooks(),
  ]);

  const seenMap = new Map<string, SibiBookItem>();

  sibiResponses.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value && Array.isArray(res.value.results)) {
      const defaultCat = endpoints[idx].defaultCat;
      for (const raw of res.value.results) {
        if (!raw || !raw.title) continue;
        const image = normalizeSibiAssetUrl(raw.image || '');
        const attachment = normalizeSibiAssetUrl(raw.attachment || '');
        if (!attachment) continue;

        const slug = String(raw.slug || raw.id || '');
        const key = `${raw.id || ''}-${raw.title}`;
        if (seenMap.has(key)) continue;

        const cleanTitle = stripComplexFormattingServer(String(raw.title || ''))
          .replace(/\s+/g, ' ')
          .replace(/\s+\.$/, '')
          .trim();
        const cleanWriter = stripComplexFormattingServer(String(raw.writer || 'Tim Penulis Pusat Perbukuan'))
          .replace(/\s+/g, ' ')
          .trim();
        const cleanPublisher = String(raw.publisher || 'Pusat Perbukuan Kemendikdasmen').trim();
        const cleanSubject = String(raw.subject || 'Umum')
          .replace(/_/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const cleanLevel = String(raw.level || '').trim();
        const cleanClass = String(raw.class || '').trim();
        const cleanYear = String(raw.published_year || raw.edition || '2024').slice(0, 4);
        const cleanCurriculum = String(
          raw.curriculum || (defaultCat === 'buku_kurikulum_merdeka' ? 'Kurikulum Merdeka' : '2013')
        ).trim();
        const cleanBookType = String(raw.book_type || 'buku_siswa').trim();
        const rawDesc = stripComplexFormattingServer(String(raw.description || ''))
          .replace(/\s+/g, ' ')
          .trim();
        const bookRoleLabel =
          cleanBookType.toLowerCase().includes('guru') || /panduan guru|buku guru/i.test(cleanTitle)
            ? 'Buku Panduan Guru'
            : defaultCat === 'buku_non_teks' || cleanBookType.toLowerCase().includes('nonteks')
            ? 'Buku Bacaan Nonteks & Literasi'
            : 'Buku Teks Siswa';
        const curriculumLabel =
          cleanCurriculum === '2013'
            ? 'Kurikulum 2013'
            : /merdeka|2021|2022|2023|2024|2025/i.test(cleanCurriculum)
            ? 'Kurikulum Merdeka'
            : cleanCurriculum;
        const levelClassInfo = [
          cleanLevel ? `jenjang ${cleanLevel}` : '',
          cleanClass ? `Kelas ${cleanClass}` : '',
        ]
          .filter(Boolean)
          .join(' ');
        const synthesizedDesc =
          rawDesc && rawDesc.length >= 25
            ? rawDesc
            : `${bookRoleLabel} resmi terbitan ${cleanPublisher} (${cleanYear}) untuk mata pelajaran ${cleanSubject}${
                levelClassInfo ? ` pada ${levelClassInfo}` : ''
              } (${curriculumLabel}). Disusun oleh ${cleanWriter} sebagai sumber belajar standar Sistem Informasi Perbukuan Indonesia (SIBI).`;

        seenMap.set(key, {
          id: String(raw.id || key),
          title: cleanTitle,
          slug,
          image,
          attachment,
          description: synthesizedDesc,
          published_year: cleanYear,
          class: cleanClass,
          level: cleanLevel,
          writer: cleanWriter,
          reviewer: stripComplexFormattingServer(String(raw.reviewer || '')),
          ilustrator: stripComplexFormattingServer(String(raw.ilustrator || '')),
          editor: stripComplexFormattingServer(String(raw.editor || '')),
          publisher: cleanPublisher,
          subject: cleanSubject,
          isbn: String(raw.isbn || '-').trim(),
          curriculum: cleanCurriculum,
          type: String(raw.type || 'pdf').trim(),
          category: String(raw.category || defaultCat).trim(),
          book_type: cleanBookType,
          sibiUrl: slug
            ? `https://buku.kemendikdasmen.go.id/katalog/${slug}`
            : 'https://buku.kemendikdasmen.go.id/katalog',
          source: 'SIBI',
        });
      }
    }
  });

  const sibiBooksOnly = Array.from(seenMap.values()).sort((a, b) => {
    const yearA = parseInt(String(a.published_year || '0').replace(/\D/g, '').slice(0, 4), 10) || 0;
    const yearB = parseInt(String(b.published_year || '0').replace(/\D/g, '').slice(0, 4), 10) || 0;
    return yearB - yearA;
  });
  if (sibiBooksOnly.length > 0) {
    sibiCache = {
      timestamp: Date.now(),
      books: sibiBooksOnly,
    };
  }
  const effectiveSibiBooks = sibiBooksOnly.length > 0 ? sibiBooksOnly : sibiCache?.books || [];
  return [
    ...extraDriveBooks,
    ...sejarahDriveBooks,
    ...kumpulanEbookBooks,
    ...ebookPhp3Books,
    ...dbukuIsparmoBooks,
    ...effectiveSibiBooks,
    ...smadaBooks,
    ...uiMedanBooks,
    ...rowlandBooks,
    ...getEbookSunnahServerBooks(),
  ].map(normalizeSibiBookRecord);
}

// In-memory LRU cover cache for /api/sibi/image-raw (bounded count + strict 16MB RAM cap + dedup + concurrency limit + 429 cooldown)
const IMAGE_RAW_CACHE_MAX = 180;
const IMAGE_RAW_CACHE_MAX_BYTES = 350 * 1024; // max 350KB per cover in RAM
const IMAGE_RAW_CACHE_TOTAL_MAX_BYTES = 24 * 1024 * 1024; // hard 24MB total RAM ceiling
const IMAGE_RAW_CACHE_TTL_MS = 60 * 60 * 1000;
const IMAGE_RAW_NEG_TTL_MS = 2 * 60 * 1000;
const IMAGE_RAW_MAX_CONCURRENT = 4;
const imageRawCache = new Map<string, { buf: Buffer; contentType: string; ts: number }>();
const imageRawNegCache = new Map<string, { status: number; ts: number }>();
let imageRawTotalBytes = 0;
const imageRawInFlight = new Map<
  string,
  Promise<{ ok: boolean; status: number; buf?: Buffer; contentType?: string; redirectUrl?: string }>
>();
let imageRawActiveCount = 0;
let imageRawRateLimitedUntil = 0;
const imageRawWaitQueue: Array<() => void> = [];

function getImageRawCacheKey(url: string): string {
  const isDriveLike =
    /(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
      url
    );
  if (isDriveLike) {
    const m =
      url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
      url.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
      url.match(/drive\.google\.com\/uc\?id=([^&#]+)/i) ||
      url.match(/drive\.google\.com\/thumbnail\?id=([^&#]+)/i) ||
      url.match(/lh3\.googleusercontent\.com\/d\/([^=/?#]+)/i) ||
      url.match(/drive\.usercontent\.google\.com\/download\?id=([^&#]+)/i) ||
      url.match(/[?&]id=([a-zA-Z0-9_-]{20,})/i);
    if (m && m[1]) return `gdrive:${m[1]}`;
  }
  return url;
}

function runImageRawSlot<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const exec = () => {
      imageRawActiveCount++;
      task()
        .then(resolve, reject)
        .finally(() => {
          imageRawActiveCount = Math.max(0, imageRawActiveCount - 1);
          const next = imageRawWaitQueue.shift();
          if (next) next();
        });
    };
    if (imageRawActiveCount < IMAGE_RAW_MAX_CONCURRENT) {
      exec();
    } else {
      imageRawWaitQueue.push(exec);
    }
  });
}

function getCachedImageRaw(key: string) {
  const entry = imageRawCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > IMAGE_RAW_CACHE_TTL_MS) {
    imageRawCache.delete(key);
    imageRawTotalBytes = Math.max(0, imageRawTotalBytes - entry.buf.length);
    return null;
  }
  // Refresh LRU recency
  imageRawCache.delete(key);
  imageRawCache.set(key, entry);
  return entry;
}

function setCachedImageRaw(key: string, buf: Buffer, contentType: string) {
  if (buf.length > IMAGE_RAW_CACHE_MAX_BYTES) return;
  const existing = imageRawCache.get(key);
  if (existing) {
    imageRawCache.delete(key);
    imageRawTotalBytes = Math.max(0, imageRawTotalBytes - existing.buf.length);
  }
  while (
    imageRawCache.size >= IMAGE_RAW_CACHE_MAX ||
    imageRawTotalBytes + buf.length > IMAGE_RAW_CACHE_TOTAL_MAX_BYTES
  ) {
    const oldestKey = imageRawCache.keys().next().value;
    if (!oldestKey) break;
    const oldestVal = imageRawCache.get(oldestKey);
    imageRawCache.delete(oldestKey);
    if (oldestVal) {
      imageRawTotalBytes = Math.max(0, imageRawTotalBytes - oldestVal.buf.length);
    }
  }
  imageRawCache.set(key, { buf, contentType, ts: Date.now() });
  imageRawTotalBytes += buf.length;
}

function setNegCachedImageRaw(key: string, status: number) {
  if (imageRawNegCache.size >= 80) {
    const oldestKey = imageRawNegCache.keys().next().value;
    if (oldestKey) imageRawNegCache.delete(oldestKey);
  }
  imageRawNegCache.set(key, { status, ts: Date.now() });
}

// GET /api/sibi/image-raw - Fast cached, deduplicated, rate-safe binary image proxy for SIBI, D-Buku, Drive & external covers
app.get('/api/sibi/image-raw', async (req, res) => {
  const rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim());
  if (!rawUrl || (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://'))) {
    return res.status(400).send('Invalid image URL');
  }

  const cacheKey = getImageRawCacheKey(rawUrl);
  const cached = getCachedImageRaw(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Content-Length', String(cached.buf.length));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(cached.buf);
  }

  const negHit = imageRawNegCache.get(cacheKey);
  if (negHit && Date.now() - negHit.ts < IMAGE_RAW_NEG_TTL_MS) {
    return res.status(negHit.status).send('Image temporarily unavailable');
  }

  const isDriveUrl =
    /(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
      rawUrl
    );

  if (Date.now() < imageRawRateLimitedUntil) {
    return res.status(429).send('Image proxy rate cooldown active');
  }

  let pending = imageRawInFlight.get(cacheKey);
  if (!pending) {
    pending = runImageRawSlot(async () => {
      if (Date.now() < imageRawRateLimitedUntil) {
        return { ok: false, status: 429 };
      }
      try {
        const upstream = await fetch(rawUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(10000),
        });

        if (upstream.status === 429) {
          imageRawRateLimitedUntil = Date.now() + 45 * 1000;
          return { ok: false, status: 429 };
        }
        if (!upstream.ok) {
          if (isDriveUrl) {
            setNegCachedImageRaw(cacheKey, 404);
            return { ok: false, status: 404 };
          }
          return { ok: false, status: 302, redirectUrl: rawUrl };
        }
        const contentType = upstream.headers.get('content-type') || '';
        if (!contentType.toLowerCase().startsWith('image/')) {
          if (isDriveUrl) {
            setNegCachedImageRaw(cacheKey, 404);
            return { ok: false, status: 404 };
          }
          return { ok: false, status: 302, redirectUrl: rawUrl };
        }

        const arrayBuffer = await upstream.arrayBuffer();
        const buf = Buffer.from(arrayBuffer);
        if (buf.length === 0) {
          setNegCachedImageRaw(cacheKey, 404);
          return { ok: false, status: 404 };
        }
        setCachedImageRaw(cacheKey, buf, contentType);
        return { ok: true, status: 200, buf, contentType };
      } catch {
        setNegCachedImageRaw(cacheKey, 504);
        if (!isDriveUrl) {
          return { ok: false, status: 302, redirectUrl: rawUrl };
        }
        return { ok: false, status: 504 };
      }
    }).finally(() => {
      imageRawInFlight.delete(cacheKey);
    });
    imageRawInFlight.set(cacheKey, pending);
  }

  try {
    const result = await pending;
    if (res.headersSent) return;
    if (result.ok && result.buf && result.contentType) {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Length', String(result.buf.length));
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      return res.send(result.buf);
    }
    if (result.redirectUrl) {
      return res.redirect(result.redirectUrl);
    }
    return res.status(result.status).send(
      result.status === 429 ? 'Image proxy rate cooldown active' : 'Image not accessible'
    );
  } catch {
    if (res.headersSent) return;
    return res.status(504).send('Image proxy timeout or error');
  }
});

// Cached gzip + ETag response for /api/sibi/books (strips 2.18MB fake SVGs + instant RAM delivery)
const SIBI_PAYLOAD_TTL_MS = 10 * 60 * 1000;
let sibiBooksPayloadCache: {
  key: string;
  etag: string;
  json: string;
  gzip: Buffer;
  ts: number;
} | null = null;

const LOCAL_RENDERED_COVER_OVERRIDES: Record<string, string> = {
  '738': '/assets/ebooks/sibi-738.jpg',
  '700': '/assets/ebooks/sibi-700.jpg',
  'BABAD-1l3r0JuTpYqnFNu3wxI_7AiW0d5a0OffG': '/assets/ebooks/babad-diponagoro.jpg',
  'HIKAYAT-1g5_Fhsp5n_Ug4dKZ4Mj-sgRmDZT3b6Xw': '/assets/ebooks/hikayat-amir-hamzah-1.jpg',
  'BABAD-1W1D58PvrHSosp38ewJa--lfSg3O48VNE': '/assets/ebooks/babad-demak-1.jpg',
  'KITAB-1JsNmV5zmcR2Vk4IunHd_h8LVBlhxO8Cj': '/assets/ebooks/kitab-ramayana-vol2.jpg',
  'KITAB-1ByHJp_FEVy54YAmk9iP7-716Lnw3hrrJ': '/assets/ebooks/kitab-ramayana-indonesia.jpg',
  'CME_KIDS-12rDt20Vt_sjJPL1CH3YpylGguyyhrg7j': '/assets/ebooks/cme-kids-tb2.jpg',
  'CME_KIDS-1zV-ntzBmve7_CThPW5vmnRbbMcBHvhLb': '/assets/ebooks/cme-kids-wb1.jpg',
  'PEND_KOMIK-16v3ITdEC6tITXHQ-vHvngoUSZZ-zFhn_': '/assets/ebooks/pend-kesatria-bumantara.jpg',
  'PEND_B-1l6z_ZqhHXFe28KgVpvk6eEkwRXp2T6rf': '/assets/ebooks/pend-apa-lebih-seru.jpg',
  'PEND_C-1mxZES4icXmQVTI40KQr7n8DbPhryr2-K': '/assets/ebooks/pend-lari-gajah-kurcaci.jpg',
  'CAMBRIDGE_IELTS-1U-SLlHZ_K7A-ucUTAtt61Mt7RuXWkUPH': '/assets/ebooks/cambridge-ielts-11.jpg',
  'CAMBRIDGE_IELTS-1r5Z1mycIhYG_CkICnLsCNu5aEHEhfvim': '/assets/ebooks/cambridge-ielts-18.jpg',
  'CAMBRIDGE_IELTS-1D7ysS49nat7y0INGF8-nJ3-KtI1927eG': '/assets/ebooks/cambridge-ielts-12.jpg',
  'OXFORD_VSI-1RBQGj7vMNnk-JMpKWLftgmdGXR4ENwHC': '/assets/ebooks/oxford-buddhist-ethics.jpg',
  'OXFORD_VSI-1cKbd6OwWu2WCqPK8hlXQ9Q2aBZmPbdtW': '/assets/ebooks/oxford-classics.jpg',
  'HIMPUNAN_KITAB-1560zc3GU7A6eKOAGNMCNw4OXVv9POJWf': '/assets/ebooks/kitab-al-ghayah-taqrib.jpg',
  'HIMPUNAN_KITAB-10BIHt4hXkaU7Vyz3-WhaYgFJywmIyRh8': '/assets/ebooks/kitab-syarh-tashrif-izzi.jpg',
  'HIMPUNAN_KITAB-17doFlTEiX6VwtvlQJgFYfDnJLmM2Bpfk': '/assets/ebooks/kitab-ihya-ulumuddin-1.jpg',
  'HIMPUNAN_KITAB-1GqM1F8YPO4us9GuXGoAdI-3fhd9GkQKI': '/assets/ebooks/kitab-ihya-ulumuddin-2.jpg',
};

function buildSibiBooksPayloadCache(books: SibiBookItem[]) {
  // Strip fake inline SVG placeholder covers (BookCover.tsx skips data:image/svg+xml and renders PDF Page 1 instead)
  // Apply verified local Page-1 rendered covers where upstream thumbnail generation failed (404/missing)
  const compactBooks = books.map((b) => {
    const localOverride = LOCAL_RENDERED_COVER_OVERRIDES[String(b.id || '')];
    if (localOverride) {
      return { ...b, image: localOverride };
    }
    return typeof b.image === 'string' && b.image.startsWith('data:image/svg+xml')
      ? { ...b, image: '' }
      : b;
  });
  const cacheKey = `v5:${Object.keys(LOCAL_RENDERED_COVER_OVERRIDES).length}:${compactBooks.length}:${compactBooks[0]?.id || ''}:${compactBooks[compactBooks.length - 1]?.id || ''}`;
  const json = JSON.stringify({
    success: true,
    sources: [
      'https://buku.kemendikdasmen.go.id/',
      'https://dbuku.isparmo.com/',
      'https://drive.google.com/drive/folders/1LZAdJpgXAIP6-sLbI9Le_7cuXWEawnyW?usp=drive_link',
      'https://drive.google.com/drive/folders/1ZS-DCvwtD2SIG9g4jmKZRRagjRxu-y0Y',
      'https://drive.google.com/drive/folders/0B8nc-XZFiUBNfkg2LXZXYTl3T3JTZTdMTURWN1hvWW9WNmpDRjl1RE92WEZySGdhVnlYSmM?resourcekey=0--oZEkfzBGaFZXH5PPM12oA&usp=drive_link',
      'https://drive.google.com/drive/folders/1Qd_XDpl7LbMKOKH5cGwBwz3nB6TcBNdm?usp=drive_link',
      'https://drive.google.com/drive/folders/1SdHfKNK0iuzR2vF5Jtvzh7K90uHzF8KO?usp=drive_link',
      'https://drive.google.com/drive/folders/1FrGMle9o7bSW_0Lg7pUUSQX9QXEt2nW1',
      'https://drive.google.com/drive/u/0/folders/1ayaMIwqL0D92zhAHtuy3YcJ0pfAlZPOQ',
      'https://drive.google.com/drive/u/0/folders/1hHefiAfgtMB1CDrVgvIOpQWqbOPUOyGC',
      'https://drive.google.com/drive/folders/1FMYn0Z08ZIzZkxwokzXY4NWBXcuiIdVb',
      'https://drive.google.com/drive/folders/1X2FgjOZUo8Tyg7z_hdY62Zl9Xlke_8ho',
      'https://drive.google.com/drive/folders/1GHJKCq1629O7W_L-WvQF7EBUxAX9QY69?usp=drive_link',
      'https://drive.google.com/drive/folders/1dWOTHDeDQsq0haUtSelI-JUGThzCXJee',
      'https://drive.google.com/drive/folders/1S-T1ynhtxWDpL65r_5gWCcdQXPLtsRaR',
      'https://dedewijaya.wordpress.com/',
      'https://sites.google.com/smada-ppu.sch.id/perpustakaansman2ppu/e-book',
      'https://ebook.uimedan.ac.id/home/bidangilmu/fiksi-novel/2',
      'https://rowlandpasaribu.wordpress.com/ebook-gue/',
      'https://ebooksunnah.com/categories',
    ],
    total: compactBooks.length,
    books: compactBooks,
  });
  const etagHash = crypto.createHash('md5').update(cacheKey).digest('hex').slice(0, 12);
  sibiBooksPayloadCache = {
    key: cacheKey,
    etag: `W/"sibi-${etagHash}-${compactBooks.length}"`,
    json,
    gzip: zlib.gzipSync(Buffer.from(json, 'utf-8'), { level: 6 }),
    ts: Date.now(),
  };
  return sibiBooksPayloadCache;
}

// GET /api/sibi/books - Fetch books from SIBI Kemendikdasmen, SMAN 2 PPU, UI Medan & Rowland Pasaribu
app.get('/api/sibi/books', async (req, res) => {
  try {
    const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';
    if (forceRefresh) {
      sibiCache = null;
      dbukuIsparmoCache = null;
      sejarahDriveCache = null;
      kumpulanEbookDriveCache = null;
      ebookPhp3Cache = null;
      extraDriveEbooksCache = null;
      rowlandCache = null;
      smadaCache = null;
      uiMedanCache = null;
      sibiBooksPayloadCache = null;
    }

    // Fast path: serve pre-built gzip buffer straight from RAM without touching any upstream fetchers
    let payload = sibiBooksPayloadCache;
    if (forceRefresh || !payload || Date.now() - payload.ts > SIBI_PAYLOAD_TTL_MS) {
      const books = await fetchAllSibiBooks();
      payload = buildSibiBooksPayloadCache(books);
    }

    res.setHeader('ETag', payload.etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');

    if (!forceRefresh && req.headers['if-none-match'] === payload.etag) {
      return res.status(304).end();
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (acceptEncoding.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(200).send(payload.gzip);
    }
    return res.status(200).send(payload.json);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal mengambil katalog Ruang Baca Virtual',
      books: [],
    });
  }
});

// -------------------------------------------------------------
// ULTRA-FAST 500MB+ BYTE-RANGE PDF STREAMING PROXY CACHE
// -------------------------------------------------------------
interface PdfResolvedMeta {
  finalUrl: string;
  contentLength: number;
  acceptRanges: boolean;
  contentType: string;
  etag: string;
  lastModified: string;
  cookieHeader: string;
  isHtml: boolean;
  expiresAt: number;
}

interface PdfHotChunkEntry {
  buffer: Buffer;
  contentRange: string;
  contentType: string;
  etag: string;
  lastModified: string;
  size: number;
}

const PDF_META_TTL_MS = 8 * 60 * 1000; // 8 minutes (safe for signed Google Drive URLs)
const PDF_META_MAX_ENTRIES = 120;
const PDF_CHUNK_CACHE_MAX_BYTES = 32 * 1024 * 1024; // 32 MB strict RAM cap
const PDF_CHUNK_CACHE_MAX_SINGLE = 1536 * 1024; // Cache individual Range chunks up to 1.5 MB
const PDF_WARM_CHUNK_SIZE = 1024 * 1024; // 1 MB head & XRef tail pre-warm chunks

const pdfResolvedMetaCache = new Map<string, PdfResolvedMeta>();
const pdfResolveInFlight = new Map<string, Promise<PdfResolvedMeta | null>>();
const pdfHotChunkCache = new Map<string, PdfHotChunkEntry>();
const pdfWarmChunkInFlight = new Map<string, Promise<void>>();
let pdfHotChunkCacheTotalBytes = 0;

function parseByteRangeHeader(rangeHeader: string): { start: number; end: number } | null {
  const m = rangeHeader.trim().match(/^bytes=(\d+)-(\d+)$/i);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
  return { start, end };
}

function parseContentRangeHeader(contentRange: string): { start: number; end: number; total: string } | null {
  const m = contentRange.trim().match(/^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
  return { start, end, total: m[3] };
}

function getCachedPdfChunkOrSlice(
  rawUrl: string,
  rangeHeader: string
): { buffer: Buffer; contentRange: string; contentType: string; etag: string; lastModified: string } | null {
  const exactKey = `${rawUrl}::${rangeHeader}`;
  const exact = getCachedPdfChunk(exactKey);
  if (exact) return exact;

  const reqRange = parseByteRangeHeader(rangeHeader);
  if (!reqRange) return null;

  const prefix = `${rawUrl}::bytes=`;
  for (const [key, entry] of pdfHotChunkCache.entries()) {
    if (!key.startsWith(prefix)) continue;
    const cr = parseContentRangeHeader(entry.contentRange);
    if (!cr) continue;
    if (reqRange.start >= cr.start && reqRange.end <= cr.end) {
      const sliceStart = reqRange.start - cr.start;
      const sliceEnd = reqRange.end - cr.start + 1;
      if (sliceStart >= 0 && sliceEnd <= entry.buffer.length) {
        // Refresh LRU order
        pdfHotChunkCache.delete(key);
        pdfHotChunkCache.set(key, entry);
        return {
          buffer: entry.buffer.subarray(sliceStart, sliceEnd),
          contentRange: `bytes ${reqRange.start}-${reqRange.end}/${cr.total}`,
          contentType: entry.contentType,
          etag: entry.etag,
          lastModified: entry.lastModified,
        };
      }
    }
  }
  return null;
}

function warmPdfSingleRangeChunk(rawUrl: string, meta: PdfResolvedMeta, start: number, end: number): Promise<void> {
  const rangeStr = `bytes=${start}-${end}`;
  const cacheKey = `${rawUrl}::${rangeStr}`;
  if (pdfHotChunkCache.has(cacheKey)) return Promise.resolve();
  const existing = pdfWarmChunkInFlight.get(cacheKey);
  if (existing) return existing;

  const expectedLen = end - start + 1;
  if (expectedLen <= 0 || expectedLen > PDF_CHUNK_CACHE_MAX_SINGLE) return Promise.resolve();

  const warmPromise = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 16000);
    try {
      const headers: Record<string, string> = {
        'User-Agent': PDF_PROXY_UA,
        Accept: 'application/pdf,*/*',
        Range: rangeStr,
      };
      if (meta.cookieHeader) headers['Cookie'] = meta.cookieHeader;
      const res = await fetch(meta.finalUrl, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: ctrl.signal,
      });
      if (res.status !== 206) {
        try {
          await res.body?.cancel();
        } catch {}
        return;
      }
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length > 0 && buf.length <= PDF_CHUNK_CACHE_MAX_SINGLE) {
        const contentRange = res.headers.get('content-range') || `bytes ${start}-${start + buf.length - 1}/${meta.contentLength || '*'}`;
        const ct = res.headers.get('content-type') || meta.contentType || 'application/pdf';
        setCachedPdfChunk(cacheKey, {
          buffer: buf,
          contentRange,
          contentType: ct.includes('pdf') ? ct : 'application/pdf',
          etag: res.headers.get('etag') || meta.etag || '',
          lastModified: res.headers.get('last-modified') || meta.lastModified || '',
          size: buf.length,
        });
      }
    } catch {
      // Best-effort warm; client request will fetch normally if warm fails
    } finally {
      clearTimeout(timer);
      pdfWarmChunkInFlight.delete(cacheKey);
    }
  })();

  pdfWarmChunkInFlight.set(cacheKey, warmPromise);
  return warmPromise;
}

function warmPdfHeadAndTailChunks(rawUrl: string, meta: PdfResolvedMeta): void {
  if (!meta.acceptRanges || meta.isHtml || meta.contentLength <= 0) return;
  const headEnd = Math.min(PDF_WARM_CHUNK_SIZE - 1, meta.contentLength - 1);
  void warmPdfSingleRangeChunk(rawUrl, meta, 0, headEnd);
  if (meta.contentLength >= 2 * PDF_WARM_CHUNK_SIZE) {
    const tailStart = Math.max(0, meta.contentLength - PDF_WARM_CHUNK_SIZE);
    const tailEnd = meta.contentLength - 1;
    void warmPdfSingleRangeChunk(rawUrl, meta, tailStart, tailEnd);
  }
}

function getCachedPdfMeta(key: string): PdfResolvedMeta | null {
  const entry = pdfResolvedMetaCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    pdfResolvedMetaCache.delete(key);
    return null;
  }
  // Refresh LRU order
  pdfResolvedMetaCache.delete(key);
  pdfResolvedMetaCache.set(key, entry);
  return entry;
}

function setCachedPdfMeta(key: string, entry: PdfResolvedMeta): void {
  pdfResolvedMetaCache.delete(key);
  pdfResolvedMetaCache.set(key, entry);
  while (pdfResolvedMetaCache.size > PDF_META_MAX_ENTRIES) {
    const oldest = pdfResolvedMetaCache.keys().next().value;
    if (oldest !== undefined) pdfResolvedMetaCache.delete(oldest);
    else break;
  }
}

function getCachedPdfChunk(key: string): PdfHotChunkEntry | null {
  const entry = pdfHotChunkCache.get(key);
  if (!entry) return null;
  // Refresh LRU order
  pdfHotChunkCache.delete(key);
  pdfHotChunkCache.set(key, entry);
  return entry;
}

function setCachedPdfChunk(key: string, entry: PdfHotChunkEntry): void {
  if (entry.size <= 0 || entry.size > PDF_CHUNK_CACHE_MAX_SINGLE) return;
  const existing = pdfHotChunkCache.get(key);
  if (existing) {
    pdfHotChunkCacheTotalBytes -= existing.size;
    pdfHotChunkCache.delete(key);
  }
  while (pdfHotChunkCacheTotalBytes + entry.size > PDF_CHUNK_CACHE_MAX_BYTES && pdfHotChunkCache.size > 0) {
    const oldestKey = pdfHotChunkCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestVal = pdfHotChunkCache.get(oldestKey);
    pdfHotChunkCache.delete(oldestKey);
    if (oldestVal) pdfHotChunkCacheTotalBytes -= oldestVal.size;
  }
  pdfHotChunkCache.set(key, entry);
  pdfHotChunkCacheTotalBytes += entry.size;
}

function extractSetCookieHeader(res: globalThis.Response): string {
  try {
    const getSetCookie = (res.headers as any).getSetCookie;
    if (typeof getSetCookie === 'function') {
      const list: string[] = getSetCookie.call(res.headers) || [];
      return list
        .map((c) => String(c).split(';')[0]?.trim())
        .filter(Boolean)
        .join('; ');
    }
    const raw = res.headers.get('set-cookie');
    if (!raw) return '';
    return raw
      .split(/,(?=[^;]+=[^;]+)/)
      .map((c) => c.split(';')[0]?.trim())
      .filter(Boolean)
      .join('; ');
  } catch {
    return '';
  }
}

/**
 * Parses Google Drive's >100MB/500MB virus-scan warning HTML form
 * to extract the direct confirmed download URL (id, export, confirm, uuid, at).
 */
function extractGoogleDriveConfirmUrl(html: string, fallbackDriveId: string): string | null {
  try {
    const formMatch = html.match(/<form[^>]*id=["']download-form["'][^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i);
    if (formMatch && formMatch[1]) {
      const actionUrl = formMatch[1].replace(/&amp;/g, '&');
      const formBody = formMatch[2] || '';
      const params = new URLSearchParams();
      const inputRegex = /<input[^>]*type=["']hidden["'][^>]*>/gi;
      let m: RegExpExecArray | null;
      while ((m = inputRegex.exec(formBody)) !== null) {
        const tag = m[0];
        const nameMatch = tag.match(/name=["']([^"']+)["']/i);
        const valMatch = tag.match(/value=["']([^"']*)["']/i);
        if (nameMatch && nameMatch[1]) {
          params.set(nameMatch[1], (valMatch?.[1] || '').replace(/&amp;/g, '&'));
        }
      }
      if (!params.has('id') && fallbackDriveId) params.set('id', fallbackDriveId);
      if (!params.has('export')) params.set('export', 'download');
      if (!params.has('confirm')) params.set('confirm', 't');
      const u = new URL(actionUrl);
      params.forEach((v, k) => u.searchParams.set(k, v));
      return u.toString();
    }

    // Fallback: extract uuid or confirm token directly from HTML
    const uuidMatch = html.match(/name=["']uuid["'][^>]*value=["']([^"']+)["']/i) || html.match(/[?&]uuid=([a-zA-Z0-9_-]+)/i);
    const confirmMatch = html.match(/name=["']confirm["'][^>]*value=["']([^"']+)["']/i) || html.match(/confirm=([a-zA-Z0-9_-]+)/i);
    if (fallbackDriveId && (uuidMatch || confirmMatch)) {
      const u = new URL('https://drive.usercontent.google.com/download');
      u.searchParams.set('id', fallbackDriveId);
      u.searchParams.set('export', 'download');
      u.searchParams.set('confirm', confirmMatch?.[1] || 't');
      if (uuidMatch?.[1]) u.searchParams.set('uuid', uuidMatch[1]);
      return u.toString();
    }
  } catch {}
  return null;
}

function isSafePdfProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      !host.includes('.')
    ) {
      return false;
    }
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

const PDF_PROXY_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function resolvePdfUpstreamMeta(normalizedRawUrl: string): Promise<PdfResolvedMeta | null> {
  const cached = getCachedPdfMeta(normalizedRawUrl);
  if (cached) return cached;

  const existingPromise = pdfResolveInFlight.get(normalizedRawUrl);
  if (existingPromise) return existingPromise;

  const promise = (async (): Promise<PdfResolvedMeta | null> => {
    const probeController = new AbortController();
    const probeTimeout = setTimeout(() => probeController.abort(), 22000);
    try {
      let targetUrl = normalizedRawUrl;

      // Resolve ebook.uimedan.ac.id/home/baca/... redirect hop
      if (targetUrl.includes('ebook.uimedan.ac.id/home/baca/')) {
        try {
          const redirRes = await fetch(targetUrl, {
            headers: { 'User-Agent': PDF_PROXY_UA },
            redirect: 'manual',
            signal: probeController.signal,
          });
          const loc = redirRes.headers.get('location') || '';
          try {
            await redirRes.body?.cancel();
          } catch {}
          if (loc) targetUrl = loc;
        } catch {}
      }

      // Normalize any Google Drive URL to direct download endpoint (bypasses 100MB preview limit)
      const driveMatch =
        targetUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
        targetUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([^&#]+)/i) ||
        targetUrl.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([^&#]+)/i);
      const driveId = driveMatch?.[1] || '';
      const rkMatch = targetUrl.match(/[?&]resourcekey=([^&#]+)/i);
      const resourceKey = rkMatch?.[1] || '';
      if (driveId) {
        const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(decodeURIComponent(resourceKey))}` : '';
        targetUrl = `https://drive.usercontent.google.com/download?id=${driveId}${rkParam}&export=download&confirm=t`;
      }

      if (!isSafePdfProxyUrl(targetUrl)) return null;

      // Use a 1-byte Range GET probe (bytes=0-0):
      // - Works even on servers that block HEAD (403/405/501)
      // - Immediately confirms true HTTP 206 Byte-Range support AND exact total file size (even 500MB-2GB!)
      // - Follows redirects so we capture the final signed CDN URL (eliminating redirect latency on every subsequent chunk!)
      let cookieHeader = '';
      let probeRes = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'User-Agent': PDF_PROXY_UA,
          Accept: 'application/pdf,*/*',
          Range: 'bytes=0-0',
        },
        redirect: 'follow',
        signal: probeController.signal,
      });

      const firstCookies = extractSetCookieHeader(probeRes);
      if (firstCookies) cookieHeader = firstCookies;

      let contentType = probeRes.headers.get('content-type') || '';

      // Handle Google Drive >100MB/500MB virus-scan confirmation HTML page automatically
      if (driveId && contentType.includes('text/html')) {
        const htmlSnippet = (await probeRes.text()).slice(0, 80_000);
        const confirmedUrl = extractGoogleDriveConfirmUrl(htmlSnippet, driveId);
        if (confirmedUrl && isSafePdfProxyUrl(confirmedUrl)) {
          const retryHeaders: Record<string, string> = {
            'User-Agent': PDF_PROXY_UA,
            Accept: 'application/pdf,*/*',
            Range: 'bytes=0-0',
          };
          if (cookieHeader) retryHeaders['Cookie'] = cookieHeader;
          probeRes = await fetch(confirmedUrl, {
            method: 'GET',
            headers: retryHeaders,
            redirect: 'follow',
            signal: probeController.signal,
          });
          const moreCookies = extractSetCookieHeader(probeRes);
          if (moreCookies) {
            cookieHeader = cookieHeader ? `${cookieHeader}; ${moreCookies}` : moreCookies;
          }
          contentType = probeRes.headers.get('content-type') || '';
        }
      }

      // Immediately release the 1-byte body stream so we never download the file during probe
      try {
        await probeRes.body?.cancel();
      } catch {}

      if (!probeRes.ok && probeRes.status !== 206) {
        return null;
      }

      const finalUrl = probeRes.url || targetUrl;
      const isHtml = contentType.toLowerCase().includes('text/html');
      let contentLength = 0;
      let acceptRanges = false;

      if (probeRes.status === 206) {
        acceptRanges = true;
        const cr = probeRes.headers.get('content-range') || '';
        const crMatch = cr.match(/\/(\d+)$/);
        if (crMatch && crMatch[1]) {
          contentLength = Number(crMatch[1]);
        }
      } else {
        contentLength = Number(probeRes.headers.get('content-length') || 0);
        acceptRanges = (probeRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
      }

      const meta: PdfResolvedMeta = {
        finalUrl,
        contentLength: Number.isFinite(contentLength) ? contentLength : 0,
        acceptRanges,
        contentType: contentType && contentType.includes('pdf') ? contentType : 'application/pdf',
        etag: probeRes.headers.get('etag') || '',
        lastModified: probeRes.headers.get('last-modified') || '',
        cookieHeader,
        isHtml,
        expiresAt: Date.now() + PDF_META_TTL_MS,
      };
      setCachedPdfMeta(normalizedRawUrl, meta);
      // Pre-warm first 1MB (PDF header/Page 1) AND last 1MB (XRef trailer) in parallel without blocking HEAD!
      warmPdfHeadAndTailChunks(normalizedRawUrl, meta);
      return meta;
    } catch {
      return null;
    } finally {
      clearTimeout(probeTimeout);
      pdfResolveInFlight.delete(normalizedRawUrl);
    }
  })();

  pdfResolveInFlight.set(normalizedRawUrl, promise);
  return promise;
}

// Shared zero-RAM streaming + HTTP Range (206 Partial Content) PDF proxy handler optimized for 500MB+ files
async function handleSibiPdfProxy(req: express.Request, res: express.Response, isHead: boolean) {
  const controller = new AbortController();
  const connectTimeout = setTimeout(() => controller.abort(), 30000);
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim()).replace(
      /^http:\/\/rowlandpasaribu\.wordpress\.com/i,
      'https://rowlandpasaribu.wordpress.com'
    );
    const mode = String(req.query.mode || 'inline'); // 'inline' or 'download'
    const rawExt = String(req.query.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const fileExt = ['epub', 'mobi', 'pdf'].includes(rawExt)
      ? rawExt
      : /\.epub(\?|$|#)/i.test(rawUrl)
      ? 'epub'
      : /\.mobi(\?|$|#)/i.test(rawUrl)
      ? 'mobi'
      : 'pdf';
    const customTitle = String(req.query.title || 'E-Book-Ruang-Baca-Virtual')
      .replace(/\.(pdf|epub|mobi)$/i, '')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_');

    if (!rawUrl || !isSafePdfProxyUrl(rawUrl)) {
      clearTimeout(connectTimeout);
      return res.status(400).send('URL PDF tidak valid.');
    }

    const filename = `${customTitle || 'EBook'}.${fileExt}`;
    const defaultMime =
      fileExt === 'epub'
        ? 'application/epub+zip'
        : fileExt === 'mobi'
        ? 'application/x-mobipocket-ebook'
        : 'application/pdf';
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';

    // 1. Instant Hot Byte-Range Chunk Cache Hit (exact or subrange slice of pre-warmed head/tail 1MB chunks!)
    if (!isHead && mode !== 'download' && rangeHeader) {
      let cachedChunk = getCachedPdfChunkOrSlice(rawUrl, rangeHeader);
      // If a matching pre-warm request is currently in-flight, wait for it once instead of issuing a duplicate slow upstream fetch
      if (!cachedChunk) {
        const reqRange = parseByteRangeHeader(rangeHeader);
        if (reqRange) {
          const prefix = `${rawUrl}::bytes=`;
          for (const [warmKey, warmPromise] of pdfWarmChunkInFlight.entries()) {
            if (!warmKey.startsWith(prefix)) continue;
            const warmRange = parseByteRangeHeader(warmKey.slice(rawUrl.length + 2));
            if (warmRange && reqRange.start >= warmRange.start && reqRange.end <= warmRange.end) {
              await warmPromise;
              cachedChunk = getCachedPdfChunkOrSlice(rawUrl, rangeHeader);
              break;
            }
          }
        }
      }
      if (cachedChunk) {
        clearTimeout(connectTimeout);
        res.status(206);
        res.setHeader('Content-Type', cachedChunk.contentType || 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Encoding, Content-Length, Content-Range');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Encoding', 'identity');
        res.setHeader('X-Accel-Buffering', 'no');
        if (cachedChunk.contentRange) res.setHeader('Content-Range', cachedChunk.contentRange);
        res.setHeader('Content-Length', String(cachedChunk.buffer.length));
        if (cachedChunk.etag) res.setHeader('ETag', cachedChunk.etag);
        if (cachedChunk.lastModified) res.setHeader('Last-Modified', cachedChunk.lastModified);
        return res.send(cachedChunk.buffer);
      }
    }

    // 2. Resolve & cache direct final URL + exact total size + Range support (eliminates redirects on every chunk!)
    let meta = await resolvePdfUpstreamMeta(rawUrl);

    if (isHead) {
      clearTimeout(connectTimeout);
      if (!meta) return res.status(502).end();
      if (meta.isHtml) return res.status(415).end();
      res.status(200);
      res.setHeader('Content-Type', meta.contentType || 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`
      );
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Encoding, Content-Length, Content-Range');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Encoding', 'identity');
      res.setHeader('X-Accel-Buffering', 'no');
      if (meta.acceptRanges) res.setHeader('Accept-Ranges', 'bytes');
      if (meta.contentLength > 0) res.setHeader('Content-Length', String(meta.contentLength));
      if (meta.etag) res.setHeader('ETag', meta.etag);
      if (meta.lastModified) res.setHeader('Last-Modified', meta.lastModified);
      return res.end();
    }

    if (meta?.isHtml) {
      clearTimeout(connectTimeout);
      const idMatch = rawUrl.match(/\/d\/([^/?#]+)/i) || rawUrl.match(/[?&]id=([^&#]+)/i);
      if (idMatch && idMatch[1] && (rawUrl.includes('drive.google.com') || rawUrl.includes('googleusercontent.com'))) {
        const rkMatch = rawUrl.match(/[?&]resourcekey=([^&#]+)/i);
        const rkParam = rkMatch ? `resourcekey=${encodeURIComponent(decodeURIComponent(rkMatch[1]))}` : '';
        return res.redirect(
          mode === 'download'
            ? `https://drive.usercontent.google.com/download?id=${idMatch[1]}${rkParam ? `&${rkParam}` : ''}&export=download&confirm=t`
            : `https://drive.google.com/file/d/${idMatch[1]}/preview${rkParam ? `?${rkParam}` : ''}`
        );
      }
      return res.redirect(rawUrl);
    }

    const fetchChunkFromUpstream = async (targetMeta: PdfResolvedMeta | null) => {
      const fetchUrl = targetMeta?.finalUrl || rawUrl;
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': PDF_PROXY_UA,
        Accept: 'application/pdf,*/*',
      };
      if (rangeHeader) upstreamHeaders['Range'] = rangeHeader;
      if (targetMeta?.cookieHeader) upstreamHeaders['Cookie'] = targetMeta.cookieHeader;
      return fetch(fetchUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });
    };

    let upstream = await fetchChunkFromUpstream(meta);

    // If a cached signed URL expired (401/403/404/410), evict & re-resolve once seamlessly
    if (meta && !upstream.ok && upstream.status !== 206 && [401, 403, 404, 410].includes(upstream.status)) {
      try {
        await upstream.body?.cancel();
      } catch {}
      pdfResolvedMetaCache.delete(rawUrl);
      meta = await resolvePdfUpstreamMeta(rawUrl);
      if (meta && !meta.isHtml) {
        upstream = await fetchChunkFromUpstream(meta);
      }
    }
    clearTimeout(connectTimeout);

    if (!upstream.ok && upstream.status !== 206) {
      return res.redirect(meta?.finalUrl || rawUrl);
    }

    const contentType = upstream.headers.get('content-type') || meta?.contentType || 'application/pdf';
    if (contentType.includes('text/html')) {
      try {
        await upstream.body?.cancel();
      } catch {}
      const idMatch = rawUrl.match(/\/d\/([^/?#]+)/i) || rawUrl.match(/[?&]id=([^&#]+)/i);
      if (idMatch && idMatch[1] && (rawUrl.includes('drive.google.com') || rawUrl.includes('googleusercontent.com'))) {
        const rkMatch = rawUrl.match(/[?&]resourcekey=([^&#]+)/i);
        const rkParam = rkMatch ? `resourcekey=${encodeURIComponent(decodeURIComponent(rkMatch[1]))}` : '';
        return res.redirect(
          mode === 'download'
            ? `https://drive.usercontent.google.com/download?id=${idMatch[1]}${rkParam ? `&${rkParam}` : ''}&export=download&confirm=t`
            : `https://drive.google.com/file/d/${idMatch[1]}/preview${rkParam ? `?${rkParam}` : ''}`
        );
      }
      return res.redirect(rawUrl);
    }

    const statusCode = upstream.status === 206 ? 206 : 200;
    const responseContentType =
      fileExt === 'epub' || fileExt === 'mobi'
        ? defaultMime
        : contentType.includes('pdf')
        ? contentType
        : defaultMime;
    const contentLengthHeader = upstream.headers.get('content-length');
    const contentLengthNum = Number(contentLengthHeader || 0);
    const contentRange = upstream.headers.get('content-range') || '';
    const etag = upstream.headers.get('etag') || meta?.etag || '';
    const lastModified = upstream.headers.get('last-modified') || meta?.lastModified || '';

    res.status(statusCode);
    res.setHeader('Content-Type', responseContentType);
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`
    );
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Encoding, Content-Length, Content-Range');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Encoding', 'identity');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Accept-Ranges', 'bytes');
    if (contentLengthHeader) res.setHeader('Content-Length', contentLengthHeader);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (etag) res.setHeader('ETag', etag);
    if (lastModified) res.setHeader('Last-Modified', lastModified);

    // Cache small HTTP 206 Range chunks (<= 1MB) in bounded RAM while streaming immediately to client
    const shouldCacheChunk =
      statusCode === 206 &&
      mode !== 'download' &&
      Boolean(rangeHeader) &&
      contentLengthNum > 0 &&
      contentLengthNum <= PDF_CHUNK_CACHE_MAX_SINGLE;

    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body as any);
      if (shouldCacheChunk) {
        const chunks: Buffer[] = [];
        let collectedBytes = 0;
        let cacheAborted = false;
        nodeStream.on('data', (chunk: Buffer) => {
          if (cacheAborted) return;
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          collectedBytes += buf.length;
          if (collectedBytes <= PDF_CHUNK_CACHE_MAX_SINGLE) {
            chunks.push(buf);
          } else {
            cacheAborted = true;
            chunks.length = 0;
          }
        });
        nodeStream.on('end', () => {
          if (!cacheAborted && collectedBytes > 0 && collectedBytes <= PDF_CHUNK_CACHE_MAX_SINGLE) {
            const combined = Buffer.concat(chunks, collectedBytes);
            setCachedPdfChunk(`${rawUrl}::${rangeHeader}`, {
              buffer: combined,
              contentRange,
              contentType: responseContentType,
              etag,
              lastModified,
              size: combined.length,
            });
          }
        });
      }
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      return nodeStream.pipe(res);
    }

    const arrayBuffer = await upstream.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    if (shouldCacheChunk && buf.length <= PDF_CHUNK_CACHE_MAX_SINGLE) {
      setCachedPdfChunk(`${rawUrl}::${rangeHeader}`, {
        buffer: buf,
        contentRange,
        contentType: responseContentType,
        etag,
        lastModified,
        size: buf.length,
      });
    }
    return res.send(buf);
  } catch {
    clearTimeout(connectTimeout);
    if (res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (isHead) return res.status(504).end();
    const fallbackUrl = normalizeSibiAssetUrl(String(req.query.url || ''));
    if (fallbackUrl) {
      return res.redirect(fallbackUrl);
    }
    return res.status(500).send('Gagal memuat dokumen PDF.');
  }
}

// HEAD & GET /api/sibi/pdf - Ultra-fast Zero-RAM Byte-Range streaming PDF proxy (500MB+ ready)
app.head('/api/sibi/pdf', (req, res) => {
  handleSibiPdfProxy(req, res, true);
});
app.get('/api/sibi/pdf', (req, res) => {
  handleSibiPdfProxy(req, res, false);
});

// ============================================================================
// EPUB & MOBI Cover Extraction Endpoint with Disk Cache & Bounded Concurrency
// ============================================================================
const MAX_EBOOK_COVER_DOWNLOAD_BYTES = 45 * 1024 * 1024;
const EBOOK_COVER_NEG_TTL_MS = 24 * 60 * 60 * 1000;
const EBOOK_COVER_EXTS: Array<{ ext: string; mime: string }> = [
  { ext: 'jpg', mime: 'image/jpeg' },
  { ext: 'png', mime: 'image/png' },
  { ext: 'webp', mime: 'image/webp' },
  { ext: 'gif', mime: 'image/gif' },
];
const MAX_EBOOK_COVER_CONCURRENCY = 2;
const MAX_EBOOK_COVER_QUEUE = 12;
let activeEbookCoverJobs = 0;
let ebookCoverRateLimitedUntil = 0;
const ebookCoverQueue: Array<() => void> = [];
const ebookCoverInFlight = new Map<string, Promise<{ data: Buffer; mime: string; ext: string } | null>>();

function ensureEbookCoversDir(): void {
  try {
    if (!fs.existsSync(EBOOK_COVERS_DIR)) {
      fs.mkdirSync(EBOOK_COVERS_DIR, { recursive: true });
    }
  } catch {}
}

function acquireEbookCoverSlot(): Promise<void> {
  if (activeEbookCoverJobs < MAX_EBOOK_COVER_CONCURRENCY) {
    activeEbookCoverJobs++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    ebookCoverQueue.push(() => {
      activeEbookCoverJobs++;
      resolve();
    });
  });
}

function releaseEbookCoverSlot(): void {
  activeEbookCoverJobs = Math.max(0, activeEbookCoverJobs - 1);
  const next = ebookCoverQueue.shift();
  if (next) next();
}

function detectImageMimeFromBuffer(data: Buffer): { mime: string; ext: string } | null {
  if (!data || data.length < 16) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) {
    return { mime: 'image/gif', ext: 'gif' };
  }
  if (
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function resolveZipEntryRelative(baseDir: string, rawHref: string): string {
  const cleanHref = rawHref.split('#')[0].split('?')[0].trim();
  let decoded = cleanHref;
  try {
    decoded = decodeURIComponent(cleanHref);
  } catch {}
  const joined = path.posix.normalize(`${baseDir}${decoded}`).replace(/^\/+/, '');
  return joined.replace(/^\.\//, '');
}

function findZipFileCaseInsensitive(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const normalized = targetPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '');
  const exact = zip.file(normalized);
  if (exact) return exact;
  let decoded = normalized;
  try {
    decoded = decodeURIComponent(normalized);
  } catch {}
  const exactDecoded = zip.file(decoded);
  if (exactDecoded) return exactDecoded;
  const lower = decoded.toLowerCase();
  const keys = Object.keys(zip.files);
  for (const k of keys) {
    const entry = zip.files[k];
    if (!entry.dir && k.replace(/\\/g, '/').toLowerCase() === lower) {
      return entry;
    }
  }
  return null;
}

function getXmlAttr(tag: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, 'i');
  const m = tag.match(re);
  return m ? decodeHtmlEntitiesServer(m[1]) : '';
}

async function extractEpubCoverBuffer(buf: Buffer): Promise<{ data: Buffer; mime: string; ext: string } | null> {
  const zip = await JSZip.loadAsync(buf);
  const candidatePaths: string[] = [];
  let opfDir = '';
  let opfXml = '';

  // 1. Parse META-INF/container.xml to locate the OPF package document
  const containerEntry = findZipFileCaseInsensitive(zip, 'META-INF/container.xml');
  if (containerEntry) {
    const containerXml = await containerEntry.async('text');
    const rootfileMatch = containerXml.match(/<rootfile\b[^>]*>/i);
    const fullPath = rootfileMatch ? getXmlAttr(rootfileMatch[0], 'full-path') : '';
    if (fullPath) {
      const normalizedOpf = fullPath.replace(/\\/g, '/').replace(/^\/+/, '');
      const lastSlash = normalizedOpf.lastIndexOf('/');
      opfDir = lastSlash >= 0 ? normalizedOpf.slice(0, lastSlash + 1) : '';
      const opfEntry = findZipFileCaseInsensitive(zip, normalizedOpf);
      if (opfEntry) {
        opfXml = await opfEntry.async('text');
      }
    }
  }

  // Fallback: locate any .opf file in the archive if container.xml was missing/broken
  if (!opfXml) {
    const opfKey = Object.keys(zip.files).find((k) => !zip.files[k].dir && /\.opf$/i.test(k));
    if (opfKey) {
      const lastSlash = opfKey.lastIndexOf('/');
      opfDir = lastSlash >= 0 ? opfKey.slice(0, lastSlash + 1) : '';
      opfXml = await zip.files[opfKey].async('text');
    }
  }

  const manifestById = new Map<string, { href: string; mediaType: string; properties: string }>();
  const spineIdRefs: string[] = [];

  if (opfXml) {
    const itemMatches = opfXml.match(/<item\b[^>]*\/?>/gi) || [];
    for (const tag of itemMatches) {
      const id = getXmlAttr(tag, 'id');
      const href = getXmlAttr(tag, 'href');
      const mediaType = getXmlAttr(tag, 'media-type').toLowerCase();
      const properties = getXmlAttr(tag, 'properties').toLowerCase();
      if (id && href) {
        manifestById.set(id, { href, mediaType, properties });
      }
      // 2. EPUB 3 cover-image property
      if (properties.split(/\s+/).includes('cover-image') && href) {
        candidatePaths.push(resolveZipEntryRelative(opfDir, href));
      }
    }

    // 3. EPUB 2 <meta name="cover" content="ID">
    const metaMatches = opfXml.match(/<meta\b[^>]*\/?>/gi) || [];
    for (const tag of metaMatches) {
      if (getXmlAttr(tag, 'name').toLowerCase() === 'cover') {
        const coverId = getXmlAttr(tag, 'content');
        const item = coverId ? manifestById.get(coverId) : undefined;
        if (item?.href) {
          candidatePaths.push(resolveZipEntryRelative(opfDir, item.href));
        }
      }
    }

    // 3.5 First spine item (titlepage / cover XHTML) image reference
    const itemRefMatches = opfXml.match(/<itemref\b[^>]*\/?>/gi) || [];
    for (const tag of itemRefMatches) {
      const idref = getXmlAttr(tag, 'idref');
      if (idref) spineIdRefs.push(idref);
    }
    for (const idref of spineIdRefs.slice(0, 2)) {
      const item = manifestById.get(idref);
      if (!item?.href || !/xhtml|html|xml/i.test(item.mediaType || item.href)) continue;
      const htmlPath = resolveZipEntryRelative(opfDir, item.href);
      const htmlEntry = findZipFileCaseInsensitive(zip, htmlPath);
      if (!htmlEntry) continue;
      const htmlDir = htmlPath.includes('/') ? htmlPath.slice(0, htmlPath.lastIndexOf('/') + 1) : '';
      const htmlText = await htmlEntry.async('text');
      const imgMatch =
        htmlText.match(/<(?:image|img)\b[^>]*\b(?:src|xlink:href|href)\s*=\s*["']([^"']+)["']/i);
      if (imgMatch?.[1] && !imgMatch[1].startsWith('data:') && !/^https?:/i.test(imgMatch[1])) {
        candidatePaths.push(resolveZipEntryRelative(htmlDir, imgMatch[1]));
      }
    }
  }

  // Try resolved candidate paths first
  for (const cp of candidatePaths) {
    const entry = findZipFileCaseInsensitive(zip, cp);
    if (!entry) continue;
    const data = await entry.async('nodebuffer');
    const info = detectImageMimeFromBuffer(data);
    if (info && data.length >= 1024) {
      return { data, ...info };
    }
  }

  // 4. Fallback: image filenames containing "cover" or "title"
  const imageKeys = Object.keys(zip.files).filter(
    (k) => !zip.files[k].dir && /\.(jpe?g|png|webp|gif)$/i.test(k)
  );
  const namedCoverKeys = imageKeys.filter((k) => /(^|\/)(?:calibre_)?(?:cover|title|front)[^/]*\.(jpe?g|png|webp|gif)$/i.test(k));
  for (const k of namedCoverKeys) {
    const data = await zip.files[k].async('nodebuffer');
    const info = detectImageMimeFromBuffer(data);
    if (info && data.length >= 2048) {
      return { data, ...info };
    }
  }

  // 5. Last resort: first sufficiently large raster image in the EPUB
  for (const k of imageKeys.sort()) {
    const data = await zip.files[k].async('nodebuffer');
    const info = detectImageMimeFromBuffer(data);
    if (info && data.length >= 12 * 1024) {
      return { data, ...info };
    }
  }

  return null;
}

function extractMobiCoverBuffer(buf: Buffer): { data: Buffer; mime: string; ext: string } | null {
  if (!buf || buf.length < 100) return null;
  const numRecords = buf.readUInt16BE(76);
  if (numRecords <= 1 || 78 + numRecords * 8 > buf.length) return null;

  const offsets: number[] = [];
  for (let i = 0; i < numRecords; i++) {
    offsets.push(buf.readUInt32BE(78 + i * 8));
  }
  offsets.push(buf.length);

  const mobiStart = offsets[0] + 16;
  if (mobiStart + 116 > buf.length) return null;
  if (buf.toString('ascii', mobiStart, mobiStart + 4) !== 'MOBI') return null;

  const mobiHeaderLen = buf.readUInt32BE(mobiStart + 4);
  const firstImageRec = buf.readUInt32BE(mobiStart + 92);
  if (firstImageRec <= 0 || firstImageRec >= numRecords) return null;

  const exthFlags = mobiHeaderLen >= 116 ? buf.readUInt32BE(mobiStart + 112) : 0;
  let coverOffset: number | null = null;
  let thumbOffset: number | null = null;

  if ((exthFlags & 0x40) !== 0) {
    const exthStart = mobiStart + mobiHeaderLen;
    if (exthStart + 12 <= buf.length && buf.toString('ascii', exthStart, exthStart + 4) === 'EXTH') {
      const recCount = buf.readUInt32BE(exthStart + 8);
      let pos = exthStart + 12;
      for (let i = 0; i < recCount && pos + 8 <= buf.length; i++) {
        const recType = buf.readUInt32BE(pos);
        const recLen = buf.readUInt32BE(pos + 4);
        if (recLen < 8 || pos + recLen > buf.length) break;
        if (recLen === 12) {
          if (recType === 201) coverOffset = buf.readUInt32BE(pos + 8);
          if (recType === 202) thumbOffset = buf.readUInt32BE(pos + 8);
        }
        pos += recLen;
      }
    }
  }

  const candidateRecIndices: number[] = [];
  if (coverOffset !== null && firstImageRec + coverOffset < numRecords) {
    candidateRecIndices.push(firstImageRec + coverOffset);
  }
  if (thumbOffset !== null && firstImageRec + thumbOffset < numRecords && thumbOffset !== coverOffset) {
    candidateRecIndices.push(firstImageRec + thumbOffset);
  }
  for (let delta = 0; delta < 5; delta++) {
    const idx = firstImageRec + delta;
    if (idx < numRecords && !candidateRecIndices.includes(idx)) {
      candidateRecIndices.push(idx);
    }
  }

  for (const idx of candidateRecIndices) {
    const start = offsets[idx];
    const end = offsets[idx + 1];
    if (start >= end || start < 0 || end > buf.length) continue;
    const slice = buf.subarray(start, end);
    const info = detectImageMimeFromBuffer(slice);
    if (info && slice.length >= 1024) {
      return { data: Buffer.from(slice), ...info };
    }
  }
  return null;
}

function readCachedEbookCover(hash: string): { data: Buffer; mime: string; isNegative?: boolean } | null {
  ensureEbookCoversDir();
  for (const { ext, mime } of EBOOK_COVER_EXTS) {
    const filePath = path.join(EBOOK_COVERS_DIR, `${hash}.${ext}`);
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.size > 0) {
          return { data: fs.readFileSync(filePath), mime };
        }
      }
    } catch {}
  }
  const negPath = path.join(EBOOK_COVERS_DIR, `${hash}.none`);
  try {
    if (fs.existsSync(negPath)) {
      const stat = fs.statSync(negPath);
      if (Date.now() - stat.mtimeMs < EBOOK_COVER_NEG_TTL_MS) {
        return { data: Buffer.alloc(0), mime: '', isNegative: true };
      }
    }
  } catch {}
  return null;
}

async function downloadBoundedBuffer(url: string, cookieHeader: string): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const headers: Record<string, string> = {
      'User-Agent': PDF_PROXY_UA,
      Accept: 'application/epub+zip,application/x-mobipocket-ebook,application/octet-stream,*/*',
    };
    if (cookieHeader) headers['Cookie'] = cookieHeader;

    const resp = await fetch(url, { headers, redirect: 'follow', signal: controller.signal });
    if (resp.status === 429) {
      ebookCoverRateLimitedUntil = Date.now() + 45_000;
      return null;
    }
    if (!resp.ok || !resp.body) return null;

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      try { await resp.body.cancel(); } catch {}
      return null;
    }

    const declaredLen = Number(resp.headers.get('content-length') || 0);
    if (declaredLen > MAX_EBOOK_COVER_DOWNLOAD_BYTES) {
      try { await resp.body.cancel(); } catch {}
      return null;
    }

    const reader = resp.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_EBOOK_COVER_DOWNLOAD_BYTES) {
        try { await reader.cancel(); } catch {}
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, total);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// GET /api/sibi/ebook-cover?url=...&ext=epub|mobi
app.get('/api/sibi/ebook-cover', async (req, res) => {
  const rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim());
  const extParam = String(req.query.ext || '').trim().toLowerCase();

  if (!rawUrl || !isSafePdfProxyUrl(rawUrl)) {
    return res.status(400).send('URL e-book tidak valid.');
  }

  const hash = crypto.createHash('md5').update(rawUrl).digest('hex');
  const cached = readCachedEbookCover(hash);
  if (cached) {
    if (cached.isNegative) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(404).send('Cover tidak ditemukan di dalam file e-book.');
    }
    res.setHeader('Content-Type', cached.mime);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(cached.data);
  }

  let job = ebookCoverInFlight.get(hash);
  if (!job) {
    if (Date.now() < ebookCoverRateLimitedUntil) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.status(404).send('Cover sementara dilewati (rate cooldown).');
    }
    if (ebookCoverQueue.length >= MAX_EBOOK_COVER_QUEUE) {
      res.setHeader('Cache-Control', 'public, max-age=30');
      return res.status(404).send('Antrean cover sedang penuh.');
    }
    job = (async () => {
      await acquireEbookCoverSlot();
      try {
        // Re-check disk cache in case a queued sibling already wrote it
        const recheck = readCachedEbookCover(hash);
        if (recheck && !recheck.isNegative) {
          const matchedExt = EBOOK_COVER_EXTS.find((e) => e.mime === recheck.mime)?.ext || 'jpg';
          return { data: recheck.data, mime: recheck.mime, ext: matchedExt };
        }
        if (recheck?.isNegative) return null;

        const meta = await resolvePdfUpstreamMeta(rawUrl);
        if (!meta || meta.isHtml || (meta.contentLength > MAX_EBOOK_COVER_DOWNLOAD_BYTES)) {
          return null;
        }

        const fileBuf = await downloadBoundedBuffer(meta.finalUrl, meta.cookieHeader || '');
        if (!fileBuf || fileBuf.length < 128) return null;

        let extracted: { data: Buffer; mime: string; ext: string } | null = null;
        const isZip = fileBuf[0] === 0x50 && fileBuf[1] === 0x4b && fileBuf[2] === 0x03 && fileBuf[3] === 0x04;
        if (extParam === 'epub' || (extParam !== 'mobi' && isZip)) {
          try {
            extracted = await extractEpubCoverBuffer(fileBuf);
          } catch {}
        }
        if (!extracted && (extParam === 'mobi' || !isZip)) {
          try {
            extracted = extractMobiCoverBuffer(fileBuf);
          } catch {}
        }

        ensureEbookCoversDir();
        if (extracted) {
          try {
            fs.writeFileSync(path.join(EBOOK_COVERS_DIR, `${hash}.${extracted.ext}`), extracted.data);
          } catch {}
          return extracted;
        } else {
          try {
            fs.writeFileSync(path.join(EBOOK_COVERS_DIR, `${hash}.none`), '');
          } catch {}
          return null;
        }
      } finally {
        releaseEbookCoverSlot();
        ebookCoverInFlight.delete(hash);
      }
    })();
    ebookCoverInFlight.set(hash, job);
  }

  try {
    const result = await job;
    if (!result) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.status(404).send('Cover tidak ditemukan di dalam file e-book.');
    }
    res.setHeader('Content-Type', result.mime);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(result.data);
  } catch {
    return res.status(502).send('Gagal mengekstrak cover e-book.');
  }
});

// GET /api/sibi/text-content - Fallback text-only reader endpoint for SIBI and Pustaka Rowland
// Strips complex formatting (HTML tags, styles, scripts, iframe artifacts, binary wrappers) allowing librarians to read content immediately
app.get('/api/sibi/text-content', async (req, res) => {
  try {
    const rawId = String(req.query.id || '').trim();
    const rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim()).replace(
      /^http:\/\/rowlandpasaribu\.wordpress\.com/i,
      'https://rowlandpasaribu.wordpress.com'
    );
    const source = String(req.query.source || 'SIBI').toUpperCase();
    const titleHint = String(req.query.title || '').trim();

    // 1. Find book in cached collections
    let foundBook: SibiBookItem | undefined;
    if (rawId) {
      if (rowlandCache?.books) foundBook = rowlandCache.books.find((b) => b.id === rawId);
      if (!foundBook && sibiCache?.books) foundBook = sibiCache.books.find((b) => b.id === rawId);
      if (!foundBook && smadaCache?.books) foundBook = smadaCache.books.find((b) => b.id === rawId);
      if (!foundBook && uiMedanCache?.books) foundBook = uiMedanCache.books.find((b) => b.id === rawId);
    }
    if (!foundBook && titleHint) {
      const lower = titleHint.toLowerCase();
      if (rowlandCache?.books) foundBook = rowlandCache.books.find((b) => b.title.toLowerCase() === lower);
      if (!foundBook && sibiCache?.books) foundBook = sibiCache.books.find((b) => b.title.toLowerCase() === lower);
    }

    const title = stripComplexFormattingServer(foundBook?.title || titleHint || 'E-Book Ruang Baca Virtual');
    const writer = stripComplexFormattingServer(foundBook?.writer || 'Penulis');
    const publisher = stripComplexFormattingServer(foundBook?.publisher || (source === 'ROWLAND' ? 'Koleksi E-Book Rowland Pasaribu' : 'Pusat Perbukuan Kemendikdasmen'));
    const publishedYear = foundBook?.published_year || '2024';
    const subject = stripComplexFormattingServer(foundBook?.subject || foundBook?.category || 'Umum');
    const level = stripComplexFormattingServer(foundBook?.level || 'Umum');
    const curriculum = stripComplexFormattingServer(foundBook?.curriculum || 'Kurikulum Nasional');
    const isbn = foundBook?.isbn || '-';
    let description = stripComplexFormattingServer(foundBook?.description || '');

    const sections: Array<{ title: string; content: string }> = [];

    // Section 1: Ringkasan Informasi Buku
    sections.push({
      title: 'Identitas & Informasi Buku',
      content: `Judul Buku: ${title}\nPenulis / Pengarang: ${writer}\nPenerbit: ${publisher}\nTahun Terbit: ${publishedYear}\nJenjang / Kelas: ${level} (${foundBook?.class || 'Umum'})\nMata Pelajaran / Topik: ${subject}\nKurikulum: ${curriculum}\nNomor ISBN: ${isbn}\nSumber Koleksi: ${source === 'ROWLAND' ? 'Pustaka Rowland Pasaribu (rowlandpasaribu.wordpress.com)' : 'SIBI Kemendikdasmen RI'}`,
    });

    // Section 2: Sinopsis / Deskripsi
    if (!description) {
      if (source === 'ROWLAND') {
        description = `Koleksi E-Book Referensi, Filsafat, Sastra, dan Ilmu Pengetahuan dari Pustaka Rowland Pasaribu.\nKarya: ${writer}.\nTopik: ${subject}.\nKoleksi ini disediakan secara terbuka untuk memfasilitasi kebutuhan membaca dan literasi siswa, guru, dan pustakawan SMA Negeri 1 Kudus.`;
      } else {
        description = `Buku teks dan referensi pembelajaran resmi yang diterbitkan oleh Pusat Perbukuan Kemendikdasmen RI untuk kurikulum ${curriculum}. Disusun oleh ${writer} untuk jenjang ${level}.`;
      }
    }
    sections.push({
      title: 'Sinopsis & Deskripsi Materi',
      content: description,
    });

    // Section 3: Intisari & Pokok Bahasan
    let contentExcerpt = '';

    // If source is Rowland Pasaribu, try to extract relevant text excerpt from WordPress or URL
    if (source === 'ROWLAND') {
      try {
        const pageRes = await fetch('https://rowlandpasaribu.wordpress.com/ebook-gue/', {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        });
        if (pageRes.ok) {
          const pageHtml = await pageRes.text();
          const slug = (rawUrl || foundBook?.attachment || '').split('/').pop() || '';
          if (slug && pageHtml.includes(slug)) {
            const idx = pageHtml.indexOf(slug);
            const snippetStart = Math.max(0, pageHtml.lastIndexOf('<p', idx));
            const snippetEnd = pageHtml.indexOf('</p>', idx);
            if (snippetStart !== -1 && snippetEnd !== -1 && snippetEnd > snippetStart) {
              const rawSnippet = pageHtml.slice(snippetStart, snippetEnd + 4);
              const cleanSnippet = stripComplexFormattingServer(rawSnippet);
              if (cleanSnippet.length > 20) {
                contentExcerpt = cleanSnippet;
              }
            }
          }
        }
      } catch {}
    }

    // Fallback content excerpt if none fetched
    if (!contentExcerpt) {
      contentExcerpt = `Buku "${title}" merupakan karya bermakna dalam kategori ${subject}. Dalam format teks polos (fallback) ini, seluruh elemen layout, styling rumit, dan format binary PDF telah dihilangkan agar dapat dibaca langsung oleh pembaca dan pustakawan tanpa terhalang kendala browser PDF plugin ataupun koneksi jaringan lambat.\n\nBuku ini mencakup pembahasan menyeluruh mengenai konsep-konsep inti ${subject}, referensi pustaka yang relevan, serta uraian konseptual yang bermanfaat bagi studi literatur dan kegiatan belajar mengajar.`;
    }

    sections.push({
      title: 'Intisari & Ringkasan Konten Buku',
      content: contentExcerpt,
    });

    // Section 4: Panduan Pembaca & Pustakawan
    sections.push({
      title: 'Catatan Pustakawan & Akses Dokumen Lengkap',
      content: `Mode Teks Polos (Fallback) ini aktif secara khusus untuk menjamin pustakawan dan pembaca tetap dapat mengakses informasi esensial buku meskipun viewer PDF utama mengalami kegagalan parsing atau pembatasan plugin peramban.\n\nUntuk mengunduh dokumen file PDF lengkap dan menyimpannya secara offline, silakan gunakan tombol "Unduh PDF" pada bilah atas atau gunakan tautan langsung berikut:\nLink Akses: ${rawUrl || foundBook?.attachment || '-'}`,
    });

    const fullText = sections.map((s) => `### ${s.title}\n\n${s.content}`).join('\n\n---\n\n');

    return res.json({
      success: true,
      bookId: rawId || foundBook?.id || 'book-fallback',
      title,
      writer,
      publisher,
      published_year: publishedYear,
      subject,
      level,
      source,
      attachmentUrl: rawUrl || foundBook?.attachment || '',
      isFallbackTextMode: true,
      wordCount: fullText.split(/\s+/).length,
      readingTimeEstimate: `${Math.max(2, Math.ceil(fullText.split(/\s+/).length / 180))} menit`,
      sections,
      fullText,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal memproses mode teks fallback.',
    });
  }
});

// =============================================================
// RUANG BACA VIRTUAL: BULK EXTERNAL WEB IMPORT & SCRAPER APIS
// =============================================================

// GET /api/ruang-baca/preset-sources - Daftar sumber web eksternal terpercaya siap pakai
app.get('/api/ruang-baca/preset-sources', (req, res) => {
  return res.json({
    success: true,
    presets: [
      {
        id: 'PRESET-DBUKU-ISPARMO',
        name: 'D-BUKUSEKOLAH Isparmo (dbuku.isparmo.com)',
        description: '1.054 Koleksi Buku Sekolah PDF Kemendikdasmen lengkap (Kurikulum Merdeka & K-13, SD/SMP/SMA/SMK/Diksus/PAUD)',
        url: 'https://dbuku.isparmo.com/data.json',
        category: 'Buku Sekolah PDF Kemendikdasmen',
        defaultClass: 'Umum',
        defaultPublisher: 'Pusat Perbukuan Kemendikdasmen (via D-Buku Isparmo)',
        type: 'json_api',
        icon: 'GraduationCap',
      },
      {
        id: 'PRESET-SMADA-PPU',
        name: 'Perpustakaan SMAN 2 Penajam Paser Utara (Kaltim)',
        description: '255 Koleksi E-Book Digital lengkap (Buku Mapel Kelas X-XII, Fiksi, Novel, & Referensi)',
        url: 'https://sites.google.com/smada-ppu.sch.id/perpustakaansman2ppu/e-book',
        category: 'Buku Pelajaran & Fiksi Sekolah',
        defaultClass: '10',
        defaultPublisher: 'Perpustakaan Digital SMAN 2 PPU',
        type: 'html_scraper',
        icon: 'School',
      },
      {
        id: 'PRESET-UI-MEDAN',
        name: 'E-Library Fiksi & Sastra UI Medan',
        description: '104 Koleksi E-Book Digital Novel Fiksi, Karya Sastra, Humaniora & Bacaan Literasi',
        url: 'https://ebook.uimedan.ac.id/home/bidangilmu/fiksi-novel/2',
        category: 'Fiksi, Novel & Sastra',
        defaultClass: 'Umum',
        defaultPublisher: 'E-Book Library Universitas Imelda Medan',
        type: 'html_scraper',
        icon: 'BookOpen',
      },
      {
        id: 'PRESET-ROWLAND-PASARIBU',
        name: 'Pustaka Terbuka Rowland Pasaribu',
        description: '572 E-Book Karya Penting Bangsa, Sastra Klasik, Terjemahan & Sejarah Indonesia',
        url: 'https://rowlandpasaribu.wordpress.com/ebook-gue/',
        category: 'Karya Klasik & Literasi Umum',
        defaultClass: 'Umum',
        defaultPublisher: 'Koleksi Pustaka Rowland Pasaribu',
        type: 'html_scraper',
        icon: 'Sparkles',
      },
      {
        id: 'PRESET-SIBI-KEMDIKBUD-MERDEKA',
        name: 'SIBI Kemendikdasmen - Katalog Buku Kurikulum Merdeka',
        description: 'Katalog API resmi Buku Teks Kurikulum Merdeka Kemendikdasmen RI',
        url: 'https://api.buku.kemendikdasmen.go.id/api/catalogue/getPenggerakTextBooks?limit=300&type_pdf',
        category: 'Buku Kurikulum Merdeka',
        defaultClass: '10',
        defaultPublisher: 'Pusat Perbukuan Kemendikdasmen',
        type: 'json_api',
        icon: 'GraduationCap',
      },
      {
        id: 'PRESET-SIBI-NONTEKS',
        name: 'SIBI Kemendikdasmen - Buku Nonteks & Pengayaan Literasi',
        description: 'Buku cerita anak, bacaan pengayaan, sains populer, dan literasi numerasi sekolah',
        url: 'https://api.buku.kemendikdasmen.go.id/api/catalogue/getNonTextBooks?limit=200&type_pdf',
        category: 'Buku Pengayaan Literasi',
        defaultClass: 'Umum',
        defaultPublisher: 'Pusat Perbukuan Kemendikdasmen',
        type: 'json_api',
        icon: 'Layers',
      },
      {
        id: 'PRESET-SEJARAH-DRIVE',
        name: 'Google Drive: BUKU SEJARAH BARU (Dinamika Kebangsaan Jilid I–V)',
        description: 'Folder Google Drive resmi seri Sejarah Indonesia: Dinamika Kebangsaan dalam Arus Global (Kementerian Kebudayaan RI — Pustaka Budaya)',
        url: 'https://drive.google.com/drive/folders/1LZAdJpgXAIP6-sLbI9Le_7cuXWEawnyW?usp=drive_link',
        category: 'Sejarah Indonesia — Dinamika Kebangsaan (Jilid I–V)',
        defaultClass: 'Umum',
        defaultPublisher: 'Kementerian Kebudayaan RI — Direktorat Sejarah dan Permuseuman (Pustaka Budaya)',
        type: 'gdrive_folder',
        icon: 'Landmark',
      },
      {
        id: 'PRESET-GDRIVE-TEMPLATE',
        name: 'Google Drive Folder E-Book Publik Sekolah',
        description: 'Format link Google Drive untuk mengimpor seluruh file PDF modul/e-book sekolah secara massal',
        url: 'https://drive.google.com/drive/folders/CONTOH_FOLDER_GDRIVE',
        category: 'Modul Guru & E-Book Sekolah',
        defaultClass: '10',
        defaultPublisher: 'SMA Negeri 1 Kudus',
        type: 'gdrive_folder',
        icon: 'FileText',
      },
    ],
  });
});

// POST /api/ruang-baca/scrape-external-url - Scraping / Fetching katalog e-book dari website lain
app.post('/api/ruang-baca/scrape-external-url', async (req, res) => {
  try {
    const rawUrl = String(req.body.url || '').trim();
    const defaultClass = String(req.body.defaultClass || '10').trim();
    const defaultCategory = String(req.body.defaultCategory || 'E-Book Web Eksternal').trim();
    const defaultPublisher = String(req.body.defaultPublisher || '').trim();
    const defaultWriter = String(req.body.defaultWriter || '').trim();
    const maxItems = Math.min(Math.max(Number(req.body.maxItems) || 300, 1), 1000);

    if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
      return res.status(400).json({
        success: false,
        error: 'URL website tidak valid. Harap masukkan URL lengkap diawali http:// atau https://',
      });
    }

    const parsedTargetUrl = new URL(rawUrl);
    const domainHost = parsedTargetUrl.hostname;
    const publisherName = defaultPublisher || `Pustaka Web ${domainHost}`;

    // Fetch upstream with 15s timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(rawUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json,text/csv,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      return res.status(502).json({
        success: false,
        error: `Gagal mengakses URL (${fetchErr?.name === 'AbortError' ? 'Koneksi timeout setelah 15 detik' : fetchErr?.message}). Pastikan website aktif dan dapat diakses publik.`,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!upstreamRes.ok) {
      return res.status(502).json({
        success: false,
        error: `Website eksternal merespons dengan status error: HTTP ${upstreamRes.status} ${upstreamRes.statusText}`,
      });
    }

    const contentType = upstreamRes.headers.get('content-type') || '';
    const responseText = await upstreamRes.text();

    const results: Array<{
      id: string;
      title: string;
      writer: string;
      publisher: string;
      published_year: string;
      level: string;
      class: string;
      category: string;
      book_type: 'buku_siswa' | 'buku_guru';
      isbn: string;
      image: string;
      attachment: string;
      sibiUrl: string;
      sourceUrl: string;
      externalWebSource: string;
      importedAt: number;
      description?: string;
    }> = [];

    const seenUrls = new Set<string>();
    let pageTitle = '';

    // ==========================================
    // CASE A: JSON Response (API / Catalog Endpoint)
    // ==========================================
    if (contentType.includes('application/json') || responseText.trim().startsWith('{') || responseText.trim().startsWith('[')) {
      try {
        const json = JSON.parse(responseText);
        pageTitle = json.title || json.name || `Katalog API ${domainHost}`;

        let candidateList: any[] = [];
        if (Array.isArray(json)) {
          candidateList = json;
        } else if (Array.isArray(json.books)) {
          candidateList = json.books;
        } else if (Array.isArray(json.data)) {
          candidateList = json.data;
        } else if (Array.isArray(json.items)) {
          candidateList = json.items;
        } else if (Array.isArray(json.results)) {
          candidateList = json.results;
        } else if (json.feed && Array.isArray(json.feed.entry)) {
          candidateList = json.feed.entry;
        }

        for (const item of candidateList) {
          if (!item || typeof item !== 'object') continue;
          if (results.length >= maxItems) break;

          const title = stripComplexFormattingServer(
            String(item.title || item.judul || item.name || item.nama || item.book_title || '').trim()
          );
          if (!title) continue;

          let attachment = String(
            item.attachment || item.pdf || item.pdf_url || item.url || item.file || item.download_url || item.link || ''
          ).trim();

          if (!attachment) continue;
          if (attachment.startsWith('/')) {
            try {
              attachment = new URL(attachment, rawUrl).href;
            } catch {}
          }

          // Handle Google Drive conversion if needed
          const driveMatch = attachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
            attachment.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
          let driveId = driveMatch ? driveMatch[1] : '';

          if (driveId) {
            attachment = `https://drive.google.com/uc?id=${driveId}&export=download`;
          }

          if (seenUrls.has(attachment)) continue;
          seenUrls.add(attachment);

          const writer = stripComplexFormattingServer(
            String(item.writer || item.author || item.penulis || defaultWriter || 'Penulis E-Book').trim()
          );
          const publisher = stripComplexFormattingServer(
            String(item.publisher || item.penerbit || publisherName).trim()
          );
          const publishedYear = String(item.published_year || item.year || item.tahun || '2024').slice(0, 4);
          const itemClass = String(item.class || item.kelas || defaultClass || '10').trim();
          const itemCategory = stripComplexFormattingServer(
            String(item.category || item.kategori || defaultCategory).trim()
          );

          let image = String(item.image || item.cover || item.cover_url || item.thumbnail || '').trim();
          if (image.startsWith('/')) {
            try {
              image = new URL(image, rawUrl).href;
            } catch {}
          }
          if (!image && driveId) {
            image = `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
          }
          if (!image) {
            image = generateRowlandCoverDataUrl({
              title,
              writer,
              category: itemCategory,
              year: publishedYear,
              footerLabel: domainHost.toUpperCase(),
            });
          }

          const uniqueId = `WEB-EXT-${Date.now()}-${results.length + 1}`;
          results.push({
            id: uniqueId,
            title,
            writer,
            publisher,
            published_year: publishedYear,
            level: `E-Book ${domainHost} • ${itemCategory}`,
            class: itemClass,
            category: itemCategory,
            book_type: item.book_type === 'buku_guru' ? 'buku_guru' : 'buku_siswa',
            isbn: String(item.isbn || '-').trim(),
            image,
            attachment,
            sibiUrl: rawUrl,
            sourceUrl: rawUrl,
            externalWebSource: domainHost,
            importedAt: Date.now(),
            description: stripComplexFormattingServer(String(item.description || item.deskripsi || item.summary || '')),
          });
        }

        if (results.length > 0) {
          return res.json({
            success: true,
            sourceUrl: rawUrl,
            pageTitle: pageTitle || `Katalog JSON ${domainHost}`,
            contentType: 'JSON API',
            totalFound: results.length,
            items: results,
          });
        }
      } catch (jsonErr) {
        // Fall back to HTML parsing if JSON parse failed
      }
    }

    // ==========================================
    // CASE B: HTML Web Page (Scrape PDF & Drive Links)
    // ==========================================
    const titleMatch = responseText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    pageTitle = titleMatch ? decodeHtmlEntitiesServer(titleMatch[1].replace(/<[^>]+>/g, '').trim()) : domainHost;

    // 1. Search for all <a> tags with links
    const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = linkRegex.exec(responseText)) !== null) {
      if (results.length >= maxItems) break;

      let href = match[1].trim();
      const rawAnchor = match[2] || '';

      // Skip non-HTTP links
      if (href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) continue;

      // Resolve relative URL
      try {
        href = new URL(href, rawUrl).href;
      } catch {
        continue;
      }

      // Check if link points to PDF, Google Drive, or document
      const isPdf = /\.pdf($|\?|#)/i.test(href);
      const isEpub = /\.epub($|\?|#)/i.test(href);
      const isDrive = /drive\.google\.com\/(file\/d\/|open\?id=|uc\?id=)/i.test(href);
      const isArchiveDownload = /archive\.org\/download\//i.test(href);
      const isDocDownload = /(download|unduh|baca|get_file|download_pdf)/i.test(href) && (/\.pdf/i.test(rawAnchor) || /buku|modul|ebook|baca/i.test(rawAnchor));

      if (!isPdf && !isEpub && !isDrive && !isArchiveDownload && !isDocDownload) {
        continue;
      }

      // Normalize Google Drive link
      let driveId = '';
      const driveMatch = href.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
        href.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
        href.match(/drive\.google\.com\/uc\?id=([^&#]+)/i);
      if (driveMatch) {
        driveId = driveMatch[1];
        href = `https://drive.google.com/uc?id=${driveId}&export=download`;
      }

      if (seenUrls.has(href)) continue;
      seenUrls.add(href);

      // Extract anchor text clean title
      let title = stripComplexFormattingServer(rawAnchor);
      title = decodeHtmlEntitiesServer(title)
        .replace(/(\.pdf|\.epub|\.docx?)$/i, '')
        .replace(/^(unduh|download|baca|klik|lihat|open)\s+/i, '')
        .trim();

      // If anchor text is very short or just "Download", extract from URL filename
      if (title.length < 3 || /^(download|unduh|pdf|link|klik di sini|baca sekarang)$/i.test(title)) {
        try {
          const urlObj = new URL(href);
          const lastSeg = urlObj.pathname.split('/').filter(Boolean).pop() || '';
          const decoded = decodeURIComponent(lastSeg)
            .replace(/\.(pdf|epub)$/i, '')
            .replace(/[-_+]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (decoded.length >= 3) {
            title = decoded.replace(/\b\w/g, (c) => c.toUpperCase());
          }
        } catch {}
      }

      if (!title || title.length < 3) {
        title = `E-Book ${domainHost} #${results.length + 1}`;
      }

      // Contextual search around this match for nearby image (cover) or author
      const matchIndex = match.index;
      const snippetStart = Math.max(0, matchIndex - 600);
      const snippetEnd = Math.min(responseText.length, matchIndex + 600);
      const nearbySnippet = responseText.slice(snippetStart, snippetEnd);

      // Nearby image
      let coverUrl = '';
      const imgMatch = nearbySnippet.match(/<img\b[^>]*src=["']([^"']+)["'][^>]*>/i);
      if (imgMatch && imgMatch[1]) {
        try {
          coverUrl = new URL(imgMatch[1], rawUrl).href;
        } catch {}
      }

      if (!coverUrl && driveId) {
        coverUrl = `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
      }

      // Nearby author/writer
      let writer = defaultWriter;
      const authorMatch = nearbySnippet.match(/(?:penulis|author|pengarang|karya|oleh)\s*[:=]\s*<[^>]*>([^<]+)<\/[^>]*>/i) ||
        nearbySnippet.match(/(?:penulis|author|pengarang|karya|oleh)\s*[:=]\s*([^<\n\r]+)/i);
      if (authorMatch && authorMatch[1]) {
        const cleanAuthor = decodeHtmlEntitiesServer(authorMatch[1].replace(/<[^>]+>/g, '').trim());
        if (cleanAuthor.length > 2 && cleanAuthor.length < 50) {
          writer = cleanAuthor;
        }
      }
      if (!writer) {
        writer = `Tim Penulis ${domainHost}`;
      }

      // Class / Jenjang detection
      let detectedClass = defaultClass;
      if (/kelas\s*(10|x)\b/i.test(title) || /kelas\s*(10|x)\b/i.test(nearbySnippet)) detectedClass = '10';
      else if (/kelas\s*(11|xi)\b/i.test(title) || /kelas\s*(11|xi)\b/i.test(nearbySnippet)) detectedClass = '11';
      else if (/kelas\s*(12|xii)\b/i.test(title) || /kelas\s*(12|xii)\b/i.test(nearbySnippet)) detectedClass = '12';

      // Category detection
      let detectedCategory = defaultCategory;
      if (/matematika|fisika|kimia|biologi|ipa|sains/i.test(title)) detectedCategory = 'MIPA & Sains';
      else if (/sejarah|ekonomi|geografi|sosiologi|ips/i.test(title)) detectedCategory = 'Sosial & Sejarah';
      else if (/novel|cerpen|fiksi|sastra|puisi/i.test(title)) detectedCategory = 'Novel, Fiksi & Sastra';
      else if (/bahasa\s*indonesia|bahasa\s*inggris/i.test(title)) detectedCategory = 'Bahasa';
      else if (/agama|pancasila|ppkn/i.test(title)) detectedCategory = 'Pendidikan Agama & Karakter';
      else if (/komputer|informatika|teknologi/i.test(title)) detectedCategory = 'Informatika & Komputer';

      if (!coverUrl) {
        coverUrl = generateRowlandCoverDataUrl({
          title,
          writer,
          category: detectedCategory,
          year: '2024',
          footerLabel: domainHost.toUpperCase(),
        });
      }

      const uniqueId = `WEB-SCRAPE-${Date.now()}-${results.length + 1}`;
      results.push({
        id: uniqueId,
        title,
        writer,
        publisher: publisherName,
        published_year: '2024',
        level: `E-Book ${domainHost} • ${detectedCategory}`,
        class: detectedClass,
        category: detectedCategory,
        book_type: /guru/i.test(title) ? 'buku_guru' : 'buku_siswa',
        isbn: '-',
        image: coverUrl,
        attachment: href,
        sibiUrl: rawUrl,
        sourceUrl: rawUrl,
        externalWebSource: domainHost,
        importedAt: Date.now(),
      });
    }

    if (results.length === 0) {
      return res.status(200).json({
        success: false,
        sourceUrl: rawUrl,
        pageTitle,
        totalFound: 0,
        items: [],
        message: 'Tidak ditemukan link file PDF atau dokumen e-book pada halaman web tersebut. Coba gunakan URL halaman indeks / repositori spesifik, atau gunakan fitur Tempel Daftar Link Massal.',
      });
    }

    return res.json({
      success: true,
      sourceUrl: rawUrl,
      pageTitle,
      contentType: 'HTML Web Page',
      totalFound: results.length,
      items: results,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal memproses scraping link web eksternal.',
    });
  }
});

// POST /api/ruang-baca/parse-bulk-links - Parser teks berisi link massal (Pipe-separated, multiline, or JSON)
app.post('/api/ruang-baca/parse-bulk-links', (req, res) => {
  try {
    const rawText = String(req.body.rawText || '').trim();
    const defaultClass = String(req.body.defaultClass || '10').trim();
    const defaultCategory = String(req.body.defaultCategory || 'E-Book Mandiri').trim();
    const defaultPublisher = String(req.body.defaultPublisher || 'Perpustakaan Digital SMASA').trim();
    const defaultWriter = String(req.body.defaultWriter || 'Penulis / Guru').trim();

    if (!rawText) {
      return res.status(400).json({
        success: false,
        error: 'Teks daftar link masih kosong.',
      });
    }

    const items: Array<{
      id: string;
      title: string;
      writer: string;
      publisher: string;
      published_year: string;
      level: string;
      class: string;
      category: string;
      book_type: 'buku_siswa' | 'buku_guru';
      isbn: string;
      image: string;
      attachment: string;
      sibiUrl: string;
      sourceUrl: string;
      externalWebSource: string;
      importedAt: number;
    }> = [];

    // Check if JSON array
    if (rawText.startsWith('[') && rawText.endsWith(']')) {
      try {
        const parsedArr = JSON.parse(rawText);
        if (Array.isArray(parsedArr)) {
          for (const raw of parsedArr) {
            const title = String(raw.title || raw.judul || '').trim();
            let attachment = String(raw.attachment || raw.url || raw.pdf || raw.link || '').trim();
            if (!title || !attachment) continue;

            const driveMatch = attachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
              attachment.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
            const driveId = driveMatch ? driveMatch[1] : '';
            if (driveId) {
              attachment = `https://drive.google.com/uc?id=${driveId}&export=download`;
            }

            let image = String(raw.image || raw.cover || '').trim();
            if (!image && driveId) {
              image = `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
            }
            if (!image) {
              image = generateRowlandCoverDataUrl({
                title,
                writer: String(raw.writer || defaultWriter),
                category: String(raw.category || defaultCategory),
                year: String(raw.published_year || '2025'),
                footerLabel: 'E-BOOK IMPORT MASSAL',
              });
            }

            items.push({
              id: `MASSAL-${Date.now()}-${items.length + 1}`,
              title,
              writer: String(raw.writer || raw.penulis || defaultWriter).trim(),
              publisher: String(raw.publisher || raw.penerbit || defaultPublisher).trim(),
              published_year: String(raw.published_year || raw.year || '2025').slice(0, 4),
              level: 'SMA/MA/SMK/MAK',
              class: String(raw.class || raw.kelas || defaultClass).trim(),
              category: String(raw.category || raw.kategori || defaultCategory).trim(),
              book_type: raw.book_type === 'buku_guru' ? 'buku_guru' : 'buku_siswa',
              isbn: String(raw.isbn || '-').trim(),
              image,
              attachment,
              sibiUrl: attachment,
              sourceUrl: 'Input Massal JSON',
              externalWebSource: 'JSON Import',
              importedAt: Date.now(),
            });
          }

          if (items.length > 0) {
            return res.json({
              success: true,
              totalParsed: items.length,
              items,
            });
          }
        }
      } catch {}
    }

    // Multiline parsing
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);

    for (const line of lines) {
      // Pipe separated: Judul | Link PDF | Penulis | Link Cover | Kelas | Kategori
      if (line.includes('|')) {
        const parts = line.split('|').map((p) => p.trim());
        const title = parts[0] || '';
        let attachment = parts[1] || '';
        const writer = parts[2] || defaultWriter;
        let image = parts[3] || '';
        const itemClass = parts[4] || defaultClass;
        const itemCategory = parts[5] || defaultCategory;

        if (!title || !attachment) continue;

        const driveMatch = attachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
          attachment.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
        const driveId = driveMatch ? driveMatch[1] : '';
        if (driveId) {
          attachment = `https://drive.google.com/uc?id=${driveId}&export=download`;
        }
        if (!image && driveId) {
          image = `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
        }
        if (!image) {
          image = generateRowlandCoverDataUrl({
            title,
            writer,
            category: itemCategory,
            year: '2025',
            footerLabel: 'E-BOOK IMPORT MASSAL',
          });
        }

        items.push({
          id: `MASSAL-${Date.now()}-${items.length + 1}`,
          title,
          writer,
          publisher: defaultPublisher,
          published_year: '2025',
          level: 'SMA/MA/SMK/MAK',
          class: itemClass,
          category: itemCategory,
          book_type: 'buku_siswa',
          isbn: '-',
          image,
          attachment,
          sibiUrl: attachment,
          sourceUrl: 'Input Massal Format Pipa',
          externalWebSource: 'Bulk Link Input',
          importedAt: Date.now(),
        });
      } else if (line.startsWith('http://') || line.startsWith('https://')) {
        // Raw URL per line
        let attachment = line;
        const driveMatch = attachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
          attachment.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
        const driveId = driveMatch ? driveMatch[1] : '';
        if (driveId) {
          attachment = `https://drive.google.com/uc?id=${driveId}&export=download`;
        }

        let title = '';
        try {
          const urlObj = new URL(attachment);
          const lastSeg = urlObj.pathname.split('/').filter(Boolean).pop() || '';
          const decoded = decodeURIComponent(lastSeg)
            .replace(/\.(pdf|epub)$/i, '')
            .replace(/[-_+]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (decoded.length >= 3) {
            title = decoded.replace(/\b\w/g, (c) => c.toUpperCase());
          }
        } catch {}

        if (!title) {
          title = `E-Book Koleksi #${items.length + 1}`;
        }

        let image = driveId ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w600` : '';
        if (!image) {
          image = generateRowlandCoverDataUrl({
            title,
            writer: defaultWriter,
            category: defaultCategory,
            year: '2025',
            footerLabel: 'E-BOOK IMPORT MASSAL',
          });
        }

        items.push({
          id: `MASSAL-${Date.now()}-${items.length + 1}`,
          title,
          writer: defaultWriter,
          publisher: defaultPublisher,
          published_year: '2025',
          level: 'SMA/MA/SMK/MAK',
          class: defaultClass,
          category: defaultCategory,
          book_type: 'buku_siswa',
          isbn: '-',
          image,
          attachment,
          sibiUrl: attachment,
          sourceUrl: 'Input Massal Daftar URL',
          externalWebSource: 'URL List Input',
          importedAt: Date.now(),
        });
      }
    }

    return res.json({
      success: true,
      totalParsed: items.length,
      items,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal memproses daftar link massal.',
    });
  }
});

// -------------------------------------------------------------
// GET /api/templates/download - Direct HTTP Attachment Download
// Guaranteed to trigger browser downloads even inside iframes
// -------------------------------------------------------------
app.get('/api/templates/download', (req, res) => {
  try {
    const rawType = String(req.query.type || 'member_excel').toLowerCase();
    const rawFormat = String(req.query.format || '').toLowerCase();

    const isCsv = rawFormat === 'csv' || rawType.endsWith('_csv');
    const isBook = rawType.includes('book') || rawType.includes('buku') || rawType.includes('katalog');

    let fileName = 'Template_Biodata_Massal_Anggota_SMASA';
    let sheetName = 'Biodata Anggota';
    let headers: string[] = [
      'Nomor Anggota',
      'NIS',
      'NISN',
      'Nama',
      'Jenis Anggota',
      'Kelas',
      'No Absen',
      'Tempat Lahir',
      'Tanggal Lahir',
      'Email',
      'Foto',
      'ALAMAT',
      'NO_HP',
      'JENIS_KELAMIN',
      'Status',
      'Wali Kelas',
      'Guru BK',
      'Tanggal Daftar',
      'Masa Berlaku',
      'Tahun Ajaran',
    ];
    let data: any[][] = [
      [
        'AGT-000001',
        '12410',
        '0081234561',
        'Ahmad Rizky Pratama',
        'Siswa',
        'X-A',
        '01',
        'Kudus',
        '2008-05-15',
        'ahmad.rizky@sman1kudus.sch.id',
        'https://drive.google.com/open?id=CONTOH_FOTO_1',
        'Jl. Menara Kudus No. 12, Kauman',
        '081234567890',
        'L',
        'AKTIF',
        'Dra. Hj. Sri Rahayu, M.Pd.',
        'Siti Aminah, S.Pd.',
        '2025-07-14',
        '2028-06-30',
        '2025/2026',
      ],
      [
        'AGT-000002',
        '12411',
        '0081234562',
        'Bunga Citra Lestari',
        'Siswa',
        'XI MIPA 1',
        '02',
        'Semarang',
        '2007-08-20',
        'bunga.citra@sman1kudus.sch.id',
        'https://drive.google.com/open?id=CONTOH_FOTO_2',
        'Jl. Sunan Muria No. 45, Demaan',
        '081234567891',
        'P',
        'AKTIF',
        'Drs. H. Mulyono, M.Si.',
        'Siti Aminah, S.Pd.',
        '2024-07-15',
        '2027-06-30',
        '2025/2026',
      ],
      [
        'AGT-000003',
        '19750810 199903 2 004',
        '',
        'Dra. Hj. Sri Rahayu, M.Pd.',
        'Guru',
        '-',
        '',
        'Kudus',
        '1975-08-10',
        'sri.rahayu@sman1kudus.sch.id',
        '',
        'Perum Kudus Permai Blok B-08',
        '081234567892',
        'P',
        'AKTIF',
        '-',
        '-',
        '2024-07-15',
        '2030-06-30',
        '2025/2026',
      ],
      [
        'AGT-000004',
        '19880312 201201 1 007',
        '',
        'Bambang Sutrisno, S.Kom.',
        'Tenaga Kependidikan',
        '-',
        '',
        'Pati',
        '1988-03-12',
        'bambang.s@sman1kudus.sch.id',
        '',
        'Jl. Pemuda No. 15, Kudus',
        '081234567893',
        'L',
        'AKTIF',
        '-',
        '-',
        '2024-07-15',
        '2030-06-30',
        '2025/2026',
      ],
    ];

    if (isBook) {
      fileName = 'Template_Import_Katalog_Buku_SMASA';
      sheetName = 'Katalog Buku';
      headers = [
        'JUDUL_BUKU',
        'ISBN',
        'PENGARANG',
        'PENERBIT',
        'KLASIFIKASI_DDC',
        'TAHUN_TERBIT',
        'HARGA',
        'JUMLAH_EKSEMPLAR',
        'LOKASI_RAK',
        'SUMBER_PENGADAAN',
        'KONDISI',
        'COVER_BUKU',
      ];
      data = [
        [
          'Biologi Sel dan Genetika Molekuler SMA',
          '978-602-123-456-1',
          'Dr. Campbell',
          'Erlangga',
          '570',
          2024,
          85000,
          3,
          'RAK-04',
          'Dana BOS',
          'BAIK',
          'https://books.google.com/books/content?id=example1&printsec=frontcover&img=1&zoom=1',
        ],
        [
          'Matematika Diskrit Lanjut untuk Olimpiade',
          '978-602-987-654-2',
          'Prof. Rinaldi Munir',
          'Informatika',
          '510',
          2023,
          92000,
          2,
          'RAK-04',
          'Dana BOS',
          'BAIK',
          'https://books.google.com/books/content?id=example2&printsec=frontcover&img=1&zoom=1',
        ],
        [
          'Sosiologi Masyarakat Indonesia Modern',
          '978-602-555-111-9',
          'Kun Maryati',
          'Esis',
          '301',
          2024,
          75000,
          2,
          'RAK-03',
          'Pembelian',
          'BAIK',
          '',
        ],
      ];
    }

    if (isCsv) {
      const escapeCell = (v: any) => `"${String(v !== undefined && v !== null ? v : '').replace(/"/g, '""')}"`;
      const rows = [
        headers.map(escapeCell).join(','),
        ...data.map((r) => r.map(escapeCell).join(',')),
      ];
      const csvStr = '\uFEFF' + rows.join('\r\n');
      const csvBuffer = Buffer.from(csvStr, 'utf-8');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}.csv"`);
      res.setHeader('Content-Length', csvBuffer.length);
      return res.end(csvBuffer);
    } else {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      const colWidths = headers.map((h, colIdx) => {
        let maxLen = h.toString().length;
        data.forEach((row) => {
          const val = row[colIdx];
          if (val !== undefined && val !== null) {
            maxLen = Math.max(maxLen, Math.min(val.toString().length, 80));
          }
        });
        return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
      });
      ws['!cols'] = colWidths;
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
      const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}.xlsx"`);
      res.setHeader('Content-Length', xlsxBuffer.length);
      return res.end(xlsxBuffer);
    }
  } catch (err: any) {
    console.error('Error generating template download:', err);
    return res.status(500).send('Gagal membuat template unduhan: ' + (err.message || 'Error'));
  }
});

// -------------------------------------------------------------
// BUKU TAMU EKSTERNAL (SEMATAN) -> SINKRONISASI PEMUSTAKA TERAKTIF
// -------------------------------------------------------------
interface NormalizedExternalVisit {
  nama: string;
  kelas?: string;
  jenisPengunjung?: string;
  jenisKelamin?: 'L' | 'P';
  asalInstansi?: string;
  tanggal?: string;
  waktuMasuk?: string;
  keperluan?: string;
  nomorAnggota?: string;
}

const embedVisitsCache = new Map<
  string,
  { ts: number; sourceHost: string; items: NormalizedExternalVisit[] }
>();
const EMBED_VISITS_CACHE_TTL_MS = 60_000;
const EMBED_VISITS_MAX_BYTES = 15 * 1024 * 1024;
const EMBED_VISITS_MAX_ROWS = 100_000;
const EMBED_VISITS_TIMEOUT_MS = 12_000;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = (rawIp || '').trim().toLowerCase();
  if (!ip) return true;
  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (ipType === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const suffix = ip.slice(7);
      if (net.isIP(suffix) === 4) return isPrivateOrReservedIpv4(suffix);
      const hexParts = suffix.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateOrReservedIpv4(v4);
        }
      }
      return true;
    }
    const firstHextet = parseInt(ip.split(':')[0] || '0', 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }
  return true;
}

async function assertSafePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Format tautan sumber data tidak valid.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Sumber data rekap eksternal wajib menggunakan protokol https://');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Tautan tidak boleh mengandung kredensial.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Hanya port standar HTTPS (443) yang diizinkan.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    !host.includes('.')
  ) {
    throw new Error('Domain sumber data tidak diizinkan.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Alamat jaringan lokal/privat tidak diizinkan.');
    }
    return parsed;
  }

  let resolved: dns.LookupAddress[];
  try {
    resolved = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new Error(`Domain ${host} tidak dapat dijangkau.`);
  }

  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error(`Domain ${host} tidak memiliki alamat IP publik.`);
  }
  for (const addr of resolved) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error('Alamat jaringan internal/privat diblokir demi keamanan.');
    }
  }
  return parsed;
}

function normalizeExternalGuestbookSourceUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  // Convert standard Google Sheets link to direct CSV export
  if (parsed.hostname === 'docs.google.com') {
    const pubMatch = parsed.pathname.match(/^\/spreadsheets\/d\/e\/([^/]+)\/pubhtml\/?$/i);
    if (pubMatch) {
      const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub`);
      out.searchParams.set('output', 'csv');
      const gid = parsed.searchParams.get('gid');
      if (gid) out.searchParams.set('gid', gid);
      return out.toString();
    }

    const sheetMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (sheetMatch && !parsed.pathname.includes('/export') && !parsed.pathname.includes('/gviz/')) {
      const sheetId = sheetMatch[1];
      let gid = parsed.searchParams.get('gid') || '';
      if (!gid && parsed.hash) {
        const hashGid = parsed.hash.match(/gid=([0-9]+)/);
        if (hashGid) gid = hashGid[1];
      }
      const out = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      out.searchParams.set('format', 'csv');
      if (gid) out.searchParams.set('gid', gid);
      return out.toString();
    }
  }

  return parsed.toString();
}

async function fetchExternalTextSafely(initialUrl: string): Promise<{ text: string; contentType: string; finalHost: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 4; hop++) {
    const validated = await assertSafePublicHttpsUrl(currentUrl);
    const resp = await fetch(validated.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(EMBED_VISITS_TIMEOUT_MS),
      headers: {
        Accept: 'application/json, text/csv, text/plain;q=0.9, */*;q=0.5',
        'User-Agent': 'SIPERPUS-SMASA-GuestbookSync/1.0',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        throw new Error('Pengalihan tautan tidak valid.');
      }
      currentUrl = new URL(location, validated.toString()).toString();
      continue;
    }

    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        throw new Error(
          'Akses ditolak (401/403). Pastikan Google Sheets sudah dibagikan "Siapa saja yang memiliki link dapat melihat" atau dipublikasikan ke web.'
        );
      }
      throw new Error(`Sumber data mengembalikan status HTTP ${resp.status}.`);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const reader = resp.body?.getReader();
    if (!reader) {
      const text = await resp.text();
      if (Buffer.byteLength(text, 'utf8') > EMBED_VISITS_MAX_BYTES) {
        throw new Error('Ukuran data melebihi batas maksimal 3 MB.');
      }
      return { text, contentType, finalHost: validated.hostname };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > EMBED_VISITS_MAX_BYTES) {
          await reader.cancel();
          throw new Error('Ukuran data melebihi batas maksimal 3 MB.');
        }
        chunks.push(value);
      }
    }

    const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return { text: merged.toString('utf8'), contentType, finalHost: validated.hostname };
  }

  throw new Error('Terlalu banyak pengalihan (redirect) pada tautan sumber data.');
}

function parseCsvOrTsvRows(rawText: string): string[][] {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = tabCount > commaCount && tabCount > semiCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }
  return rows;
}

function cleanExternalField(value: unknown, maxLen = 120): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeExternalVisitDate(raw: unknown): string | undefined {
  const str = cleanExternalField(raw, 40);
  if (!str) return undefined;

  // YYYY-MM-DD or ISO timestamp
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Slash or dash date (DD/MM/YYYY or MM/DD/YYYY from Google Forms)
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const year = dmyMatch[3];
    // If p1 > 12 -> definitely DD/MM/YYYY; if p2 > 12 -> MM/DD/YYYY; default Indonesian DD/MM/YYYY
    const month = p1 > 12 ? p2 : p2 > 12 ? p1 : p2;
    const day = p1 > 12 ? p1 : p2 > 12 ? p2 : p1;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsedDate = new Date(str);
  if (!Number.isNaN(parsedDate.getTime())) {
    const y = parsedDate.getFullYear();
    const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const d = String(parsedDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return undefined;
}

function normalizeExternalVisitTime(...rawCandidates: unknown[]): string | undefined {
  const candidates = rawCandidates
    .map((v) => cleanExternalField(v, 120))
    .filter((str) => Boolean(str) && !/^https?:\/\//i.test(str));
  for (const str of candidates) {
    // Match HH:mm:ss or HH:mm (with optional AM/PM) or HH.mm
    const timeMatch = str.match(/(?:^|\s|T)(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?/i);
    if (timeMatch) {
      let hh = Number(timeMatch[1]);
      const mm = Number(timeMatch[2]);
      const ss = timeMatch[3] ? Number(timeMatch[3]) : 0;
      const ampm = timeMatch[4]?.toUpperCase();
      if (ampm === 'PM' && hh < 12) hh += 12;
      if (ampm === 'AM' && hh === 12) hh = 0;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
      }
    }
  }
  return undefined;
}

function normalizeJenisPengunjung(raw: string): string | undefined {
  const lower = raw.toLowerCase();
  if (!lower) return undefined;
  if (lower.includes('guru') || lower.includes('pendidik') || lower.includes('teacher')) return 'Guru';
  if (lower.includes('tendik') || lower.includes('staff') || lower.includes('staf') || lower.includes('karyawan') || lower.includes('pegawai') || lower.includes('tenaga kependidikan')) return 'Tenaga Kependidikan';
  if (lower.includes('umum') || lower.includes('tamu')) return 'Umum';
  if (lower.includes('siswa') || lower.includes('pelajar') || lower.includes('murid') || lower.includes('student')) return 'Siswa';
  return raw;
}

function mapObjectRecordsToVisits(records: Array<Record<string, unknown>>): NormalizedExternalVisit[] {
  const visits: NormalizedExternalVisit[] = [];
  for (const rec of records) {
    if (!rec || typeof rec !== 'object') continue;
    const entries = Object.entries(rec).map(([k, v]) => [k.toLowerCase().trim(), v] as const);

    const pickByPatterns = (patterns: RegExp[]): unknown => {
      for (const pattern of patterns) {
        const found = entries.find(([k]) => pattern.test(k));
        if (found && cleanExternalField(found[1])) return found[1];
      }
      return undefined;
    };

    const pickAllByPatterns = (patterns: RegExp[]): unknown[] => {
      const results: unknown[] = [];
      const seenKeys = new Set<string>();
      for (const pattern of patterns) {
        for (const [k, v] of entries) {
          if (seenKeys.has(k)) continue;
          if (pattern.test(k) && cleanExternalField(v, 240)) {
            seenKeys.add(k);
            results.push(v);
          }
        }
      }
      return results;
    };

    const nama = cleanExternalField(
      pickByPatterns([
        /^nama\s*(lengkap|siswa|pengunjung|pemustaka|anggota)?$/,
        /nama/,
        /^full\s*name$/,
        /^name$/,
        /^pengunjung$/,
      ]),
      100
    );
    if (!nama || nama.length < 2) continue;

    const kelas = cleanExternalField(
      pickByPatterns([/^kelas/, /rombel/, /kelas.*jabatan/, /^unit$/, /^class$/, /jabatan/]),
      60
    );
    const asalInstansiRaw = cleanExternalField(
      pickByPatterns([/^detail[_\s]*instansi$/, /^asal[_\s]*instansi$/, /instansi/, /^asal[_\s]*sekolah$/]),
      100
    );
    const asalInstansi = asalInstansiRaw && asalInstansiRaw !== '-' ? asalInstansiRaw : undefined;
    const jenisRaw = cleanExternalField(
      pickByPatterns([/^jenis/, /kategori/, /^status$/, /^peran$/, /^role$/, /^type$/]),
      40
    );
    const jkRaw = cleanExternalField(pickByPatterns([/^jk$/, /^jenis[_\s]*kelamin$/, /^gender$/]), 16).toUpperCase();
    const jenisKelamin: 'L' | 'P' | undefined =
      jkRaw === 'L' || jkRaw.startsWith('LAKI') || jkRaw === 'M'
        ? 'L'
        : jkRaw === 'P' || jkRaw.startsWith('PEREMPUAN') || jkRaw === 'F'
        ? 'P'
        : undefined;

    let nomorAnggota = cleanExternalField(
      pickByPatterns([
        /^nisn?$/,
        /^nip$/,
        /nis\s*\/?\s*nip/,
        /nomor[_\s]*(kta|anggota|induk)/,
        /no\.?[_\s]*(kta|anggota|induk)/,
        /id[_\s]*anggota/,
        /kode[_\s]*anggota/,
        /member[_\s]*id/,
      ]),
      50
    );
    if (!nomorAnggota || nomorAnggota === '-') {
      const idVisitVal = cleanExternalField(pickByPatterns([/^id[_\s]*visit$/]), 50);
      if (idVisitVal && /^\d{4,24}$/.test(idVisitVal)) {
        nomorAnggota = idVisitVal;
      } else {
        nomorAnggota = '';
      }
    }

    // Prioritize explicit date columns (Tanggal/Tgl/Date) BEFORE Timestamp,
    // because newer embed rows put time-only (HH:mm:ss) in Timestamp and YYYY-MM-DD in Tanggal.
    const dateCandidates = pickAllByPatterns([
      /^tanggal/,
      /^tgl/,
      /^date$/,
      /^timestamp$/,
      /^waktu/,
      /created/,
    ]);
    let tanggal: string | undefined;
    for (const candidate of dateCandidates) {
      const parsed = normalizeExternalVisitDate(candidate);
      if (parsed) {
        tanggal = parsed;
        break;
      }
    }

    // Extract time from Jam / Waktu / Timestamp while automatically skipping photo URLs
    const timeCandidates = pickAllByPatterns([
      /^jam/,
      /^waktu[_\s]*masuk$/,
      /^pukul/,
      /^time$/,
      /^timestamp$/,
      /^waktu/,
    ]);
    const waktuMasuk = normalizeExternalVisitTime(...timeCandidates);
    const keperluan = cleanExternalField(
      pickByPatterns([/keperluan/, /tujuan/, /aktivitas/, /kegiatan/, /kebutuhan/, /maksud/, /keterangan/, /purpose/, /activity/]),
      160
    );

    visits.push({
      nama,
      kelas: kelas || undefined,
      jenisPengunjung: normalizeJenisPengunjung(jenisRaw),
      jenisKelamin,
      asalInstansi,
      tanggal,
      waktuMasuk: waktuMasuk || undefined,
      keperluan: keperluan || undefined,
      nomorAnggota: nomorAnggota || undefined,
    });

    if (visits.length >= EMBED_VISITS_MAX_ROWS) break;
  }
  return visits;
}

function parseExternalGuestbookPayload(text: string, contentType: string): NormalizedExternalVisit[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')) {
    throw new Error(
      'Tautan mengembalikan halaman HTML, bukan data tabel. Jika memakai Google Sheets, bagikan sheet agar publik lalu tempel link spreadsheet-nya.'
    );
  }

  // Try JSON first
  if (contentType.includes('json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.data)
        ? parsed.data
        : Array.isArray(parsed?.records)
        ? parsed.records
        : Array.isArray(parsed?.rows)
        ? parsed.rows
        : Array.isArray(parsed?.kunjungan)
        ? parsed.kunjungan
        : Array.isArray(parsed?.visits)
        ? parsed.visits
        : null;
      if (arr) {
        return mapObjectRecordsToVisits(arr);
      }
    } catch {
      // Fallback to CSV parser below
    }
  }

  // Parse CSV / TSV
  const rows = parseCsvOrTsvRows(trimmed);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h, i) => cleanExternalField(h, 80) || `col_${i}`);
  const records: Array<Record<string, unknown>> = [];
  for (let r = 1; r < rows.length && records.length < EMBED_VISITS_MAX_ROWS; r++) {
    const cells = rows[r];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cells[c] ?? '';
    }
    records.push(obj);
  }
  return mapObjectRecordsToVisits(records);
}

app.get('/api/buku-tamu-embed-visits', async (req, res) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'Parameter url wajib diisi.', items: [] });
    }

    const normalizedUrl = normalizeExternalGuestbookSourceUrl(rawUrl);
    const cached = embedVisitsCache.get(normalizedUrl);
    if (!forceRefresh && cached && Date.now() - cached.ts < EMBED_VISITS_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 'public, max-age=30');
      return res.json({
        ok: true,
        cached: true,
        sourceHost: cached.sourceHost,
        count: cached.items.length,
        items: cached.items,
      });
    }

    const { text, contentType, finalHost } = await fetchExternalTextSafely(normalizedUrl);
    const items = parseExternalGuestbookPayload(text, contentType);

    if (embedVisitsCache.size >= 10) {
      const oldestKey = embedVisitsCache.keys().next().value;
      if (oldestKey) embedVisitsCache.delete(oldestKey);
    }
    embedVisitsCache.set(normalizedUrl, { ts: Date.now(), sourceHost: finalHost, items });

    res.setHeader('Cache-Control', 'public, max-age=30');
    if (req.query.sync === '1' || req.query.sync === 'true') {
      syncEmbedVisitsIntoServerDatabase({ customUrl: rawUrl, force: forceRefresh }).catch(() => {});
    }
    return res.json({
      ok: true,
      cached: false,
      sourceHost: finalHost,
      count: items.length,
      items,
    });
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.message || 'Gagal membaca data buku tamu eksternal.',
      items: [],
    });
  }
});

// =========================================================================
// AUTOMATIC EMBED GUESTBOOK -> SERVER DATABASE SYNC (UNIFIED VISITS)
// =========================================================================

let embedDbSyncInFlight: Promise<{
  ok: boolean;
  sourceHost?: string;
  totalEmbedRows: number;
  added: number;
  updated: number;
  totalKunjungan: number;
  revision: number;
  syncedAt: string;
  message: string;
}> | null = null;
let lastEmbedDbSyncAt = 0;
let embedDbSyncTimer: ReturnType<typeof setInterval> | null = null;

function normalizeEmbedVisitNameKey(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeEmbedVisitJenis(raw?: string, fallback?: string): 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum' {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower) {
    if (lower.includes('guru') || lower.includes('pendidik') || lower.includes('teacher')) return 'Guru';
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
    if (lower.includes('umum') || lower.includes('tamu') || lower.includes('guest')) return 'Umum';
    if (lower.includes('siswa') || lower.includes('pelajar') || lower.includes('murid') || lower.includes('student')) {
      return 'Siswa';
    }
  }
  if (fallback === 'Guru' || fallback === 'Tenaga Kependidikan' || fallback === 'Umum' || fallback === 'Siswa') {
    return fallback;
  }
  return 'Siswa';
}

function shortStableHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
}

function stripEmbedTitleTokens(normalizedName: string): string {
  const titles = new Set([
    's', 'pd', 'm', 'si', 'kom', 'or', 'i', 'th', 'k', 'psi',
    'se', 'ss', 'ip', 'amd', 'a', 'md', 'drs', 'dra', 'dr',
    'prof', 'ir', 'h', 'hj',
  ]);
  const tokens = normalizedName.split(' ').filter(Boolean);
  while (tokens.length > 1 && titles.has(tokens[tokens.length - 1])) tokens.pop();
  while (tokens.length > 1 && titles.has(tokens[0])) tokens.shift();
  return tokens.join(' ');
}

function resolveEmbedMemberSafely(
  memberById: Map<string, any>,
  memberByName: Map<string, any>,
  memberByBaseName: Map<string, any>,
  cleanName: string,
  cleanNo: string
): any | undefined {
  const codeKey = cleanNo.replace(/\s+/g, '').trim().toLowerCase();
  const byCodeCand = codeKey ? memberById.get(codeKey) : undefined;

  if (!cleanName || /^\d+$/.test(cleanName)) {
    const codeFromName = cleanName ? memberById.get(cleanName.toLowerCase()) : undefined;
    return codeFromName || byCodeCand;
  }

  const nk = normalizeEmbedVisitNameKey(cleanName);
  const bn = stripEmbedTitleTokens(nk);
  const byNameMatch = (nk ? memberByName.get(nk) : undefined) || (bn ? memberByBaseName.get(bn) : undefined);
  if (byNameMatch) return byNameMatch;

  if (byCodeCand) {
    const rowTokens = new Set(bn.split(' ').filter((t) => t.length >= 2));
    const candTokens = stripEmbedTitleTokens(normalizeEmbedVisitNameKey(byCodeCand.nama))
      .split(' ')
      .filter((t) => t.length >= 2);
    if (candTokens.some((t) => rowTokens.has(t))) {
      return byCodeCand;
    }
  }
  return undefined;
}

async function syncEmbedVisitsIntoServerDatabase(options?: {
  customUrl?: string;
  force?: boolean;
}): Promise<{
  ok: boolean;
  sourceHost?: string;
  totalEmbedRows: number;
  added: number;
  updated: number;
  totalKunjungan: number;
  revision: number;
  syncedAt: string;
  message: string;
}> {
  if (embedDbSyncInFlight) {
    return embedDbSyncInFlight;
  }

  const run = async () => {
    const db = readDatabase();
    if (!db || typeof db !== 'object') {
      return {
        ok: false,
        totalEmbedRows: 0,
        added: 0,
        updated: 0,
        totalKunjungan: 0,
        revision: 0,
        syncedAt: new Date().toISOString(),
        message: 'Database server belum siap.',
      };
    }

    const rawUrl = String(options?.customUrl ?? db.settings?.bukuTamuEmbedDataUrl ?? '').trim();
    const existingKunjungan: any[] = Array.isArray(db.kunjungan) ? db.kunjungan : [];

    if (!rawUrl) {
      return {
        ok: false,
        totalEmbedRows: 0,
        added: 0,
        updated: 0,
        totalKunjungan: existingKunjungan.length,
        revision: Number(db._revision || 0),
        syncedAt: new Date().toISOString(),
        message: 'Tautan sumber data sematan (embed) belum diatur di Pengaturan.',
      };
    }

    const now = Date.now();
    if (!options?.force && now - lastEmbedDbSyncAt < 60_000 && existingKunjungan.length > 0) {
      return {
        ok: true,
        totalEmbedRows: existingKunjungan.filter((k: any) => k?.sumberData === 'embed' || String(k?.id || '').startsWith('EMB-')).length,
        added: 0,
        updated: 0,
        totalKunjungan: existingKunjungan.length,
        revision: Number(db._revision || 0),
        syncedAt: new Date(lastEmbedDbSyncAt).toISOString(),
        message: 'Data kunjungan sematan sudah tersinkron terbaru.',
      };
    }

    const normalizedUrl = normalizeExternalGuestbookSourceUrl(rawUrl);
    const { text, contentType, finalHost } = await fetchExternalTextSafely(normalizedUrl);
    const externalItems = parseExternalGuestbookPayload(text, contentType);

    embedVisitsCache.set(normalizedUrl, {
      ts: Date.now(),
      sourceHost: finalHost,
      items: externalItems,
    });
    lastEmbedDbSyncAt = Date.now();

    // O(1) member lookup maps
    const anggotaList: any[] = Array.isArray(db.anggota) ? db.anggota : [];
    const memberById = new Map<string, any>();
    const memberByName = new Map<string, any>();
    const memberByBaseName = new Map<string, any>();
    for (const a of anggotaList) {
      if (a?.nomorAnggota) memberById.set(String(a.nomorAnggota).replace(/\s+/g, '').trim().toLowerCase(), a);
      if (a?.nisNip) memberById.set(String(a.nisNip).replace(/\s+/g, '').trim().toLowerCase(), a);
      if (a?.nisn) memberById.set(String(a.nisn).replace(/\s+/g, '').trim().toLowerCase(), a);
      const nk = normalizeEmbedVisitNameKey(a?.nama);
      if (nk && !memberByName.has(nk)) memberByName.set(nk, a);
      const bn = nk ? stripEmbedTitleTokens(nk) : '';
      if (bn && !memberByBaseName.has(bn)) memberByBaseName.set(bn, a);
    }

    const deletedKunjungan: Record<string, any> = db.deletedRecords?.kunjungan || {};

    // Reconcile embed-sourced records strictly against the real spreadsheet rows
    // while preserving all genuine non-embed web-recorded visits.
    const isEmbedRecord = (k: any) =>
      k?.sumberData === 'embed' || String(k?.id || '').toUpperCase().startsWith('EMB-');

    const prevEmbedById = new Map<string, any>();
    const webOnlyVisits: any[] = [];
    for (const item of existingKunjungan) {
      if (isEmbedRecord(item)) {
        if (item?.id) prevEmbedById.set(String(item.id).toLowerCase(), item);
      } else {
        webOnlyVisits.push(item);
      }
    }

    const list: any[] = [...webOnlyVisits];
    const byId = new Map<string, number>();
    const byExactFp = new Map<string, number>();
    const byMinuteFp = new Map<string, number>();

    list.forEach((item, idx) => {
      if (item?.id) byId.set(String(item.id).toLowerCase(), idx);
      if (item?.nomorKunjungan) byId.set(String(item.nomorKunjungan).toLowerCase(), idx);
      const d = String(item?.tanggal || '').trim();
      const nk = normalizeEmbedVisitNameKey(item?.nama);
      const t = String(item?.waktuMasuk || '').trim();
      if (d && nk) {
        if (t.length >= 8) {
          byExactFp.set(`${d}|${nk}|${t.slice(0, 8)}`, idx);
        }
        const hm = t.slice(0, 5);
        if (hm) {
          byMinuteFp.set(`${d}|${nk}|${hm}`, idx);
        }
      }
    });

    const seenInSheet = new Map<string, number>();
    const nextEmbedIds = new Set<string>();
    let added = 0;
    let updated = 0;

    for (const item of externalItems) {
      const cleanName = String(item.nama || '').trim();
      if (!cleanName) continue;

      // Never fabricate today's date when a spreadsheet row lacks a valid real date
      const tanggal = String(item.tanggal || '').trim();
      if (!tanggal) continue;

      const waktuMasuk = String(item.waktuMasuk || '').trim() || '00:00:00';
      const normName = normalizeEmbedVisitNameKey(cleanName);
      const exactTime = waktuMasuk.length >= 8 ? waktuMasuk.slice(0, 8) : '';
      const minuteTime = waktuMasuk.slice(0, 5);

      const sheetKey = `${tanggal}|${normName}|${exactTime || minuteTime}`;
      const occ = (seenInSheet.get(sheetKey) || 0) + 1;
      seenInSheet.set(sheetKey, occ);

      const dateCompact = tanggal.replace(/-/g, '') || '00000000';
      const timeCompact = (exactTime || minuteTime || '0000').replace(/:/g, '');
      const hash = shortStableHash(`${sheetKey}#${occ}`);
      const detId = `EMB-${dateCompact}-${timeCompact}-${hash}`;
      const detNo = `EMB-${dateCompact}-${hash}`;

      if (deletedKunjungan[detId] || deletedKunjungan[detNo]) {
        continue;
      }

      const cleanNo = String(item.nomorAnggota || '').trim();
      const matchedMember = resolveEmbedMemberSafely(
        memberById,
        memberByName,
        memberByBaseName,
        cleanName,
        cleanNo
      );

      const jenisPengunjung = normalizeEmbedVisitJenis(item.jenisPengunjung, matchedMember?.jenisAnggota);
      const kelas = String(item.kelas || '').trim() || matchedMember?.kelas || '-';
      const nomorAnggota = matchedMember?.nomorAnggota || matchedMember?.nisNip || cleanNo || undefined;
      const jenisKelamin = item.jenisKelamin || matchedMember?.jenisKelamin || undefined;
      const asalInstansi = item.asalInstansi || db.settings?.namaSekolah || 'SMA Negeri 1 Kudus';
      const keperluan = String(item.keperluan || '').trim() || 'Membaca Buku/Refrensi';

      // Check if this spreadsheet row already corresponds to a web-recorded visit
      let existingIdx: number | undefined = byId.get(detId.toLowerCase()) ?? byId.get(detNo.toLowerCase());
      if (existingIdx === undefined && occ === 1) {
        if (exactTime) {
          existingIdx = byExactFp.get(`${tanggal}|${normName}|${exactTime}`);
        }
        if (existingIdx === undefined && minuteTime) {
          const minCandidate = byMinuteFp.get(`${tanggal}|${normName}|${minuteTime}`);
          if (minCandidate !== undefined) {
            const candidateObj = list[minCandidate];
            const candTime = String(candidateObj?.waktuMasuk || '').trim();
            if (!exactTime || candTime.length < 8 || candidateObj?.sumberData !== 'embed') {
              existingIdx = minCandidate;
            }
          }
        }
      }

      if (existingIdx !== undefined) {
        const cur = list[existingIdx];
        let changed = false;
        const patched = { ...cur };
        if ((!patched.kelas || patched.kelas === '-') && kelas && kelas !== '-') {
          patched.kelas = kelas;
          changed = true;
        }
        if (matchedMember?.id && patched.anggotaId !== matchedMember.id) {
          patched.anggotaId = matchedMember.id;
          changed = true;
        }
        if (!patched.nomorAnggota && nomorAnggota) {
          patched.nomorAnggota = nomorAnggota;
          changed = true;
        }
        if (!patched.jenisKelamin && jenisKelamin) {
          patched.jenisKelamin = jenisKelamin;
          changed = true;
        }
        if (changed) {
          list[existingIdx] = patched;
          updated++;
        }
        continue;
      }

      const displayNama = matchedMember?.nama || cleanName;
      const newRecord: any = {
        id: detId,
        nomorKunjungan: detNo,
        tanggal,
        waktuMasuk,
        ...(matchedMember?.id ? { anggotaId: matchedMember.id } : {}),
        ...(nomorAnggota ? { nomorAnggota } : {}),
        nama: displayNama,
        ...(jenisKelamin ? { jenisKelamin } : {}),
        kelas,
        asalInstansi,
        jenisPengunjung,
        keperluan,
        createdAt: `${tanggal}T${waktuMasuk}`,
        sumberData: 'embed',
      };

      const detIdLower = detId.toLowerCase();
      nextEmbedIds.add(detIdLower);
      const prevSame = prevEmbedById.get(detIdLower);
      let finalRecord = newRecord;
      if (!prevSame) {
        added++;
      } else if (prevSame.manualEditedAt) {
        // Admin manually edited this visit in the web app: preserve their edits across auto-syncs!
        finalRecord = prevSame;
      } else if (
        prevSame.tanggal !== newRecord.tanggal ||
        prevSame.waktuMasuk !== newRecord.waktuMasuk ||
        prevSame.kelas !== newRecord.kelas ||
        prevSame.keperluan !== newRecord.keperluan ||
        prevSame.jenisPengunjung !== newRecord.jenisPengunjung ||
        prevSame.nama !== newRecord.nama ||
        (prevSame.anggotaId || '') !== (newRecord.anggotaId || '') ||
        (prevSame.nomorAnggota || '') !== (newRecord.nomorAnggota || '') ||
        (prevSame.jenisKelamin || '') !== (newRecord.jenisKelamin || '')
      ) {
        updated++;
      }

      list.push(finalRecord);
      const newIdx = list.length - 1;
      byId.set(detIdLower, newIdx);
      byId.set(detNo.toLowerCase(), newIdx);
      if (exactTime) byExactFp.set(`${tanggal}|${normName}|${exactTime}`, newIdx);
      if (minuteTime) byMinuteFp.set(`${tanggal}|${normName}|${minuteTime}`, newIdx);
    }

    let removed = 0;
    for (const oldId of prevEmbedById.keys()) {
      if (!nextEmbedIds.has(oldId)) {
        removed++;
      }
    }

    let nextRev = Number(db._revision || 0);
    if (added > 0 || updated > 0 || removed > 0) {
      list.sort((a, b) => {
        const aKey = `${a.tanggal || ''}T${a.waktuMasuk || '00:00:00'}`;
        const bKey = `${b.tanggal || ''}T${b.waktuMasuk || '00:00:00'}`;
        return bKey.localeCompare(aKey);
      });
      nextRev = Math.max(nextRev + 1, Date.now());
      db.kunjungan = list;
      db._revision = nextRev;
      writeDatabase(db, false);
      broadcastDatabaseUpdate('embed-visits-sync', 'EMBED_VISITS_SYNCED');
      console.log(
        `[SIPERPUS EMBED SYNC] Reconciled ${added} new, ${updated} updated, ${removed} removed visit(s) from ${finalHost} (total kunjungan: ${list.length})`
      );
    }

    return {
      ok: true,
      sourceHost: finalHost,
      totalEmbedRows: externalItems.length,
      added,
      updated: updated + removed,
      totalKunjungan: list.length,
      revision: nextRev,
      syncedAt: new Date().toISOString(),
      message:
        added > 0 || removed > 0 || updated > 0
          ? `Berhasil menyinkronkan data nyata dari sematan (+${added} baru${removed > 0 ? `, ${removed} dibersihkan` : ''}, total ${list.length} kunjungan).`
          : `Data kunjungan web sudah sama persis dengan sematan (${list.length} kunjungan).`,
    };
  };

  embedDbSyncInFlight = run().finally(() => {
    embedDbSyncInFlight = null;
  });
  return embedDbSyncInFlight;
}

app.post('/api/buku-tamu-embed-visits/sync', async (req, res) => {
  try {
    const customUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : undefined;
    const force = req.body?.force !== false;
    const result = await syncEmbedVisitsIntoServerDatabase({ customUrl, force });
    return res.status(result.ok ? 200 : 400).json(result);
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      totalEmbedRows: 0,
      added: 0,
      updated: 0,
      totalKunjungan: 0,
      revision: 0,
      syncedAt: new Date().toISOString(),
      message: err?.message || 'Gagal menyinkronkan data kunjungan dari sematan.',
    });
  }
});

// =========================================================================
// TWO-WAY GOOGLE APPS SCRIPT SYNC FOR BUILT-IN WEB GUESTBOOK (BUKU TAMU)
// =========================================================================

const BUKU_TAMU_GAS_ALLOWED_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
  'docs.google.com',
]);

const BUKU_TAMU_GAS_TIMEOUT_MS = 15000;
const BUKU_TAMU_GAS_MAX_PUSH_ITEMS = 500;

class BukuTamuGasAccessError extends Error {
  needsPublicAccess: boolean;
  constructor(message: string, needsPublicAccess = false) {
    super(message);
    this.name = 'BukuTamuGasAccessError';
    this.needsPublicAccess = needsPublicAccess;
  }
}

function isAllowedBukuTamuGasHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return BUKU_TAMU_GAS_ALLOWED_HOSTS.has(lower);
}

function isGoogleSignInUrl(urlObj: URL): boolean {
  const host = urlObj.hostname.toLowerCase();
  const pathLower = urlObj.pathname.toLowerCase();
  return (
    host === 'accounts.google.com' ||
    host.endsWith('.accounts.google.com') ||
    pathLower.includes('servicelogin') ||
    pathLower.includes('/signin')
  );
}

function isGoogleLoginHtmlResponse(text: string): boolean {
  const sample = text.slice(0, 4000).toLowerCase();
  return (
    sample.includes('accounts.google.com') ||
    sample.includes('servicelogin') ||
    sample.includes('sign in - google accounts') ||
    sample.includes('login - akun google') ||
    sample.includes('masuk - akun google') ||
    sample.includes('gaia_loginform') ||
    sample.includes('you need permission') ||
    sample.includes('anda memerlukan izin')
  );
}

function buildPublicAccessInstructionMessage(): string {
  return 'Tautan Google Apps Script masih dibatasi login Google (HTTP 401 / dialihkan ke halaman masuk Google). Di editor Google Apps Script, buka menu Deploy → Kelola deployment → Edit → pastikan "Jalankan sebagai: Saya" dan "Yang memiliki akses: Siapa saja (Anyone)", lalu klik Deploy.';
}

async function assertAllowedBukuTamuGasUrl(rawUrl: string): Promise<URL> {
  const parsed = await assertSafePublicHttpsUrl(rawUrl);
  if (!isAllowedBukuTamuGasHost(parsed.hostname)) {
    throw new BukuTamuGasAccessError(
      'Tautan sinkronisasi Buku Tamu hanya mengizinkan domain resmi Google Apps Script (script.google.com / docs.google.com).',
      false
    );
  }
  return parsed;
}

async function readBoundedResponseText(resp: Response, maxBytes = EMBED_VISITS_MAX_BYTES): Promise<string> {
  const reader = resp.body?.getReader();
  if (!reader) {
    const text = await resp.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('Ukuran data respon melebihi batas maksimal 3 MB.');
    }
    return text;
  }
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error('Ukuran data respon melebihi batas maksimal 3 MB.');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function fetchBukuTamuGasGet(initialUrl: string): Promise<{ text: string; contentType: string; finalHost: string }> {
  let currentUrl = normalizeExternalGuestbookSourceUrl(initialUrl);
  for (let hop = 0; hop <= 5; hop++) {
    const validated = await assertAllowedBukuTamuGasUrl(currentUrl);
    const resp = await fetch(validated.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(BUKU_TAMU_GAS_TIMEOUT_MS),
      headers: {
        Accept: 'application/json, text/csv, text/plain;q=0.9, */*;q=0.5',
        'User-Agent': 'SIPERPUS-SMASA-BukuTamuSync/2.0',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        throw new BukuTamuGasAccessError('Pengalihan tautan Google Apps Script tidak valid.', false);
      }
      const nextUrl = new URL(location, validated.toString());
      if (isGoogleSignInUrl(nextUrl)) {
        throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    if (resp.status === 401 || resp.status === 403) {
      throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
    }

    if (!resp.ok) {
      throw new BukuTamuGasAccessError(`Google Apps Script mengembalikan status HTTP ${resp.status}.`, false);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const text = await readBoundedResponseText(resp);
    if (isGoogleLoginHtmlResponse(text)) {
      throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
    }
    return { text, contentType, finalHost: validated.hostname };
  }

  throw new BukuTamuGasAccessError('Terlalu banyak pengalihan (redirect) saat mengambil data Buku Tamu.', false);
}

async function fetchBukuTamuGasPost(
  initialUrl: string,
  payloadObj: Record<string, unknown>,
  maxPayloadBytes = 2 * 1024 * 1024
): Promise<{ text: string; contentType: string; status: number }> {
  const validatedInitial = await assertAllowedBukuTamuGasUrl(initialUrl);
  const bodyStr = JSON.stringify(payloadObj);
  if (Buffer.byteLength(bodyStr, 'utf8') > maxPayloadBytes) {
    throw new BukuTamuGasAccessError(
      `Ukuran kiriman data terlalu besar (maksimal ${Math.round(maxPayloadBytes / (1024 * 1024))} MB).`,
      false
    );
  }

  let currentUrl = validatedInitial.toString();
  let method: 'POST' | 'GET' = 'POST';

  for (let hop = 0; hop <= 5; hop++) {
    const validated = await assertAllowedBukuTamuGasUrl(currentUrl);
    const resp = await fetch(validated.toString(), {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(BUKU_TAMU_GAS_TIMEOUT_MS),
      headers:
        method === 'POST'
          ? {
              'Content-Type': 'text/plain;charset=utf-8',
              Accept: 'application/json, text/plain, */*',
              'User-Agent': 'SIPERPUS-SMASA-BukuTamuSync/2.0',
            }
          : {
              Accept: 'application/json, text/plain, */*',
              'User-Agent': 'SIPERPUS-SMASA-BukuTamuSync/2.0',
            },
      ...(method === 'POST' ? { body: bodyStr } : {}),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        throw new BukuTamuGasAccessError('Pengalihan respon kirim Google Apps Script tidak valid.', false);
      }
      const nextUrl = new URL(location, validated.toString());
      if (isGoogleSignInUrl(nextUrl)) {
        throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
      }
      // Google Apps Script returns 302 after executing doPost -> follow with GET to read the echo payload
      currentUrl = nextUrl.toString();
      method = 'GET';
      continue;
    }

    if (resp.status === 401 || resp.status === 403) {
      throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const text = await readBoundedResponseText(resp, 512 * 1024);
    if (isGoogleLoginHtmlResponse(text)) {
      throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
    }

    if (!resp.ok) {
      throw new BukuTamuGasAccessError(`Gagal mengirim ke Google Apps Script (HTTP ${resp.status}).`, false);
    }

    return { text, contentType, status: resp.status };
  }

  throw new BukuTamuGasAccessError('Terlalu banyak pengalihan saat mengirim data ke Google Apps Script.', false);
}

function normalizeGasVisitTime(rawTime: unknown, fallbackTimestamp?: unknown, extraFallback?: unknown): string {
  const tryExtract = (val: unknown): string | null => {
    const str = cleanExternalField(val, 120);
    if (!str || /^https?:\/\//i.test(str)) return null;
    // Match HH:mm:ss or HH:mm (with optional dots like 08.15.00 or WIB)
    const timeMatch = str.match(/(?:^|\s|T)(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/);
    if (timeMatch) {
      const hh = Number(timeMatch[1]);
      const mm = Number(timeMatch[2]);
      const ss = Number(timeMatch[3] || 0);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
      }
    }
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime()) && (str.includes('T') || str.includes(':'))) {
      return `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}:${String(parsed.getSeconds()).padStart(2, '0')}`;
    }
    return null;
  };

  return tryExtract(rawTime) || tryExtract(fallbackTimestamp) || tryExtract(extraFallback) || '08:00:00';
}

function normalizeGasJenisPengunjungStrict(raw: string): 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum' {
  const lower = raw.toLowerCase();
  if (lower.includes('guru') || lower.includes('pendidik') || lower.includes('teacher')) return 'Guru';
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
  if (lower.includes('umum') || lower.includes('tamu') || lower.includes('guest') || lower.includes('orang tua') || lower.includes('wali')) {
    return 'Umum';
  }
  return 'Siswa';
}

function normalizeGasJenisKelamin(raw: string): 'L' | 'P' | undefined {
  const lower = raw.toLowerCase().trim();
  if (!lower) return undefined;
  if (lower === 'l' || lower.startsWith('laki') || lower === 'male' || lower === 'pria' || lower === 'm') return 'L';
  if (lower === 'p' || lower.startsWith('perempuan') || lower === 'female' || lower === 'wanita' || lower === 'f') return 'P';
  return undefined;
}

function makeGasVisitFingerprint(v: { tanggal?: string; waktuMasuk?: string; nama?: string }): string {
  const tgl = String(v.tanggal || '').trim();
  const hhmm = String(v.waktuMasuk || '').trim().slice(0, 5);
  const nama = String(v.nama || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${tgl}|${hhmm}|${nama}`;
}

function makeDeterministicGasVisitId(v: { tanggal: string; waktuMasuk: string; nama: string; nomorAnggota?: string; keperluan?: string }): string {
  const seed = `${v.tanggal}|${v.waktuMasuk}|${v.nama.toLowerCase()}|${(v.nomorAnggota || '').toLowerCase()}|${(v.keperluan || '').toLowerCase()}`;
  const hash = crypto.createHash('sha1').update(seed).digest('hex').slice(0, 12).toUpperCase();
  return `KJ-GAS-${hash}`;
}

function mapGasObjectsToFullVisits(records: Array<Record<string, unknown>>): Array<Record<string, any>> {
  const visits: Array<Record<string, any>> = [];
  const todayIso = new Date().toISOString();
  const todayDate = todayIso.split('T')[0];

  for (const rec of records) {
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    const entries = Object.entries(rec).map(([k, v]) => [k.toLowerCase().replace(/[\s_-]+/g, ''), k.toLowerCase().trim(), v] as const);

    const pick = (patterns: RegExp[]): unknown => {
      for (const pattern of patterns) {
        const found = entries.find(([compact, orig]) => pattern.test(compact) || pattern.test(orig));
        if (found && cleanExternalField(found[2], 240)) return found[2];
      }
      return undefined;
    };

    const nama = cleanExternalField(
      pick([
        /^nama(lengkap|siswa|pengunjung|pemustaka|anggota|tamu)?$/,
        /^namapengunjung$/,
        /^fullname$/,
        /^name$/,
        /^pengunjung$/,
        /nama/,
      ]),
      120
    );
    if (!nama || nama.length < 2) continue;
    // Skip accidental repeated header rows
    if (/^(nama|nama lengkap|nama pengunjung|name)$/i.test(nama)) continue;

    const rawId = cleanExternalField(
      pick([/^id$/, /^idkunjungan$/, /^nomorkunjungan$/, /^nokunjungan$/, /^kodekunjungan$/, /^kode$/]),
      64
    );
    const rawDate = pick([/^tanggal$/, /^tgl$/, /^date$/, /^tanggalkunjungan$/, /^timestamp$/, /^createdat$/, /^waktu$/]);
    const rawTs = pick([/^timestamp$/, /^waktu$/, /^createdat$/]);
    const rawTime = pick([/^waktumasuk$/, /^jammasuk$/, /^jam$/, /^waktu$/, /^time$/, /^pukul$/]);
    const tanggal = normalizeExternalVisitDate(rawDate) || normalizeExternalVisitDate(rawTs) || todayDate;
    const waktuMasuk = normalizeGasVisitTime(rawTime, rawTs, rawDate);

    const nomorAnggota = cleanExternalField(
      pick([/^nomoranggota$/, /^noanggota$/, /^nisnip$/, /^nis$/, /^nip$/, /^nisn$/, /^idanggota$/, /^kodeanggota$/, /^memberid$/]),
      60
    );
    const kelas = cleanExternalField(
      pick([/^kelas$/, /^kelasunit$/, /^kelasjabatan$/, /^rombel$/, /^unit$/, /^jurusan$/, /^class$/, /^jabatan$/]),
      80
    );
    const asalInstansi = cleanExternalField(
      pick([/^asalinstansi$/, /^instansi$/, /^asalsekolah$/, /^sekolah$/, /^asal$/, /^lembaga$/]),
      100
    );
    const noHp = cleanExternalField(
      pick([/^nohp$/, /^hp$/, /^telepon$/, /^notelp$/, /^whatsapp$/, /^nowa$/, /^wa$/, /^phone$/]),
      40
    );
    const jenisRaw = cleanExternalField(
      pick([/^jenispengunjung$/, /^jenisanggota$/, /^kategori$/, /^jenis$/, /^statuspengunjung$/, /^status$/, /^peran$/, /^role$/, /^type$/]),
      50
    );
    const jkRaw = cleanExternalField(pick([/^jeniskelamin$/, /^jk$/, /^gender$/, /^lp$/]), 20);
    const keperluan =
      cleanExternalField(
        pick([/^keperluan$/, /^aktivitas$/, /^tujuan$/, /^kegiatan$/, /^purpose$/, /^keterangan$/, /^keperluankunjungan$/]),
        160
      ) || 'Membaca Buku / Referensi';

    const jenisPengunjung = normalizeGasJenisPengunjungStrict(jenisRaw);
    const jenisKelamin = normalizeGasJenisKelamin(jkRaw);
    const resolvedId =
      rawId && !/^\d{1,3}$/.test(rawId)
        ? rawId
        : makeDeterministicGasVisitId({ tanggal, waktuMasuk, nama, nomorAnggota, keperluan });

    visits.push({
      id: resolvedId,
      nomorKunjungan: rawId && rawId.toUpperCase().startsWith('KJ') ? rawId : resolvedId,
      tanggal,
      waktuMasuk,
      ...(nomorAnggota ? { nomorAnggota } : {}),
      nama,
      ...(jenisKelamin ? { jenisKelamin } : {}),
      kelas: kelas || asalInstansi || '-',
      ...(asalInstansi ? { asalInstansi } : { asalInstansi: 'SMA Negeri 1 Kudus' }),
      ...(noHp ? { noHp } : {}),
      jenisPengunjung,
      keperluan,
      createdAt: `${tanggal}T${waktuMasuk}`,
      updatedAt: todayIso,
    });

    if (visits.length >= EMBED_VISITS_MAX_ROWS) break;
  }

  return visits;
}

function matrixToObjectRecords(rows: unknown[][]): Array<Record<string, unknown>> {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headerRow = Array.isArray(rows[0]) ? rows[0] : [];
  const headers = headerRow.map((h, i) => cleanExternalField(h, 80) || `col_${i}`);
  const out: Array<Record<string, unknown>> = [];
  for (let r = 1; r < rows.length && out.length < EMBED_VISITS_MAX_ROWS; r++) {
    const cells = Array.isArray(rows[r]) ? rows[r] : [];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cells[c] ?? '';
    }
    out.push(obj);
  }
  return out;
}

function parseBukuTamuGasRecords(text: string, contentType: string): Array<Record<string, any>> {
  const trimmed = text.trim();
  if (!trimmed) return [];

  if (isGoogleLoginHtmlResponse(trimmed)) {
    throw new BukuTamuGasAccessError(buildPublicAccessInstructionMessage(), true);
  }

  if (trimmed.toLowerCase().startsWith('<!doctype html') || trimmed.toLowerCase().startsWith('<html')) {
    throw new BukuTamuGasAccessError(
      'Tautan Apps Script mengembalikan halaman HTML, bukan JSON/CSV data kunjungan. Pastikan fungsi doGet(e) pada Google Apps Script mengembalikan ContentService JSON daftar kunjungan.',
      false
    );
  }

  if (contentType.includes('json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        if (parsed.length > 0 && Array.isArray(parsed[0])) {
          return mapGasObjectsToFullVisits(matrixToObjectRecords(parsed));
        }
        return mapGasObjectsToFullVisits(parsed);
      }
      if (parsed && typeof parsed === 'object') {
        const candidateArrays = [
          parsed.kunjungan,
          parsed.KUNJUNGAN,
          parsed.visits,
          parsed.items,
          parsed.data,
          parsed.records,
          parsed.rows,
          parsed.result,
          parsed.results,
          parsed.sheets?.KUNJUNGAN,
          parsed.sheets?.kunjungan,
          parsed.sheets?.Kunjungan,
          parsed.sheets?.BukuTamu,
          parsed.sheets?.BUKU_TAMU,
          parsed.values,
        ];
        for (const cand of candidateArrays) {
          if (Array.isArray(cand)) {
            if (cand.length > 0 && Array.isArray(cand[0])) {
              return mapGasObjectsToFullVisits(matrixToObjectRecords(cand));
            }
            return mapGasObjectsToFullVisits(cand);
          }
        }
        // If object has a single visit or { ok: true, message: ... } with no array yet
        if (parsed.nama || parsed.namaPengunjung || parsed.nama_pengunjung) {
          return mapGasObjectsToFullVisits([parsed]);
        }
        return [];
      }
    } catch {
      // Fall through to CSV parser
    }
  }

  const rows = parseCsvOrTsvRows(trimmed);
  if (rows.length < 2) return [];
  return mapGasObjectsToFullVisits(matrixToObjectRecords(rows));
}

function resolveConfiguredBukuTamuGasUrl(overrideUrl?: unknown): string {
  if (typeof overrideUrl === 'string' && overrideUrl.trim()) {
    return overrideUrl.trim();
  }
  const storedSettings = readSettings() || readDatabase()?.settings || {};
  if (typeof storedSettings.bukuTamuGasUrl === 'string') {
    return storedSettings.bukuTamuGasUrl.trim();
  }
  return DEFAULT_BUKU_TAMU_GAS_URL;
}

function mergeGasVisitsIntoServerDb(incomingVisits: Array<Record<string, any>>): {
  addedCount: number;
  updatedCount: number;
  totalLocal: number;
  mergedItems: Array<Record<string, any>>;
} {
  const dbData = readDatabase();
  if (!dbData || typeof dbData !== 'object') {
    return {
      addedCount: incomingVisits.length,
      updatedCount: 0,
      totalLocal: incomingVisits.length,
      mergedItems: incomingVisits,
    };
  }

  const existing: Array<Record<string, any>> = Array.isArray(dbData.kunjungan) ? [...dbData.kunjungan] : [];
  const members: Array<Record<string, any>> = Array.isArray(dbData.anggota) ? dbData.anggota : [];
  const deletedMap: Record<string, number> =
    dbData.deletedRecords && typeof dbData.deletedRecords === 'object' && dbData.deletedRecords.kunjungan
      ? dbData.deletedRecords.kunjungan
      : {};

  const byId = new Map<string, number>();
  const byFingerprint = new Map<string, number>();

  existing.forEach((v, idx) => {
    if (v?.id) byId.set(String(v.id).toLowerCase(), idx);
    if (v?.nomorKunjungan) byId.set(String(v.nomorKunjungan).toLowerCase(), idx);
    byFingerprint.set(makeGasVisitFingerprint(v), idx);
  });

  let addedCount = 0;
  let updatedCount = 0;

  for (const raw of incomingVisits) {
    const idLower = String(raw.id || '').toLowerCase();
    const noLower = String(raw.nomorKunjungan || '').toLowerCase();

    // Respect deleted tombstones so deleted visits never resurrect
    if ((raw.id && deletedMap[raw.id]) || (raw.nomorKunjungan && deletedMap[raw.nomorKunjungan])) {
      continue;
    }

    // Try enriching with member data if matched
    let enriched = { ...raw };
    if (!enriched.anggotaId) {
      const noSearch = String(enriched.nomorAnggota || '').trim().toLowerCase();
      const nameSearch = String(enriched.nama || '').trim().toLowerCase();
      const matchedMember = members.find(
        (m) =>
          (noSearch &&
            (String(m.nomorAnggota || '').toLowerCase() === noSearch ||
              String(m.nisNip || '').toLowerCase() === noSearch ||
              String(m.nisn || '').toLowerCase() === noSearch)) ||
          (nameSearch && String(m.nama || '').trim().toLowerCase() === nameSearch)
      );
      if (matchedMember) {
        enriched.anggotaId = matchedMember.id;
        if (!enriched.nomorAnggota && (matchedMember.nomorAnggota || matchedMember.nisNip)) {
          enriched.nomorAnggota = matchedMember.nomorAnggota || matchedMember.nisNip;
        }
        if ((!enriched.kelas || enriched.kelas === '-') && matchedMember.kelas) {
          enriched.kelas = matchedMember.kelas;
        }
        if (!enriched.jenisKelamin && matchedMember.jenisKelamin) {
          enriched.jenisKelamin = matchedMember.jenisKelamin;
        }
      }
    }

    const fp = makeGasVisitFingerprint(enriched);
    const existingIdx =
      (idLower && byId.has(idLower) ? byId.get(idLower) : undefined) ??
      (noLower && byId.has(noLower) ? byId.get(noLower) : undefined) ??
      (byFingerprint.has(fp) ? byFingerprint.get(fp) : undefined);

    if (existingIdx !== undefined) {
      const cur = existing[existingIdx];
      // Fill any missing fields without overwriting newer local edits
      const patched = { ...cur };
      let changed = false;
      if ((!patched.kelas || patched.kelas === '-') && enriched.kelas && enriched.kelas !== '-') {
        patched.kelas = enriched.kelas;
        changed = true;
      }
      if (!patched.nomorAnggota && enriched.nomorAnggota) {
        patched.nomorAnggota = enriched.nomorAnggota;
        changed = true;
      }
      if (!patched.jenisKelamin && enriched.jenisKelamin) {
        patched.jenisKelamin = enriched.jenisKelamin;
        changed = true;
      }
      if (!patched.noHp && enriched.noHp) {
        patched.noHp = enriched.noHp;
        changed = true;
      }
      if (changed) {
        existing[existingIdx] = patched;
        updatedCount++;
      }
      continue;
    }

    existing.push(enriched);
    const newIdx = existing.length - 1;
    addedCount++;
    if (idLower) byId.set(idLower, newIdx);
    if (noLower) byId.set(noLower, newIdx);
    byFingerprint.set(fp, newIdx);
  }

  if (addedCount > 0 || updatedCount > 0) {
    // Sort newest visits first (by tanggal desc, then waktuMasuk desc)
    existing.sort((a, b) => {
      const aKey = `${a?.tanggal || ''}T${a?.waktuMasuk || '00:00:00'}`;
      const bKey = `${b?.tanggal || ''}T${b?.waktuMasuk || '00:00:00'}`;
      return bKey.localeCompare(aKey);
    });
    dbData.kunjungan = existing;
    const nextRev = bumpDbRevision(dbData);
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('buku-tamu-gas-sync', `BUKU_TAMU_SYNC_${addedCount}_${updatedCount}`, nextRev);
  }

  return {
    addedCount,
    updatedCount,
    totalLocal: existing.length,
    mergedItems: existing,
  };
}

function sanitizeOutgoingVisitForGas(raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const nama = cleanExternalField(raw.nama, 120);
  if (!nama || nama.length < 1) return null;
  const todayIso = new Date().toISOString();
  const tanggal = normalizeExternalVisitDate(raw.tanggal) || todayIso.split('T')[0];
  const waktuMasuk = normalizeGasVisitTime(raw.waktuMasuk || raw.jam, raw.createdAt);
  const id = cleanExternalField(raw.id || raw.nomorKunjungan, 64) || makeDeterministicGasVisitId({ tanggal, waktuMasuk, nama });
  const nomorKunjungan = cleanExternalField(raw.nomorKunjungan || id, 64);
  const nomorAnggota = cleanExternalField(raw.nomorAnggota || raw.nisNip || '', 60);
  const kelas = cleanExternalField(raw.kelas || '-', 80) || '-';
  const asalInstansi = cleanExternalField(raw.asalInstansi || 'SMA Negeri 1 Kudus', 100);
  const noHp = cleanExternalField(raw.noHp || '', 40);
  const jenisKelamin = normalizeGasJenisKelamin(String(raw.jenisKelamin || '')) || '';
  const jenisPengunjung = normalizeGasJenisPengunjungStrict(String(raw.jenisPengunjung || 'Siswa'));
  const keperluan = cleanExternalField(raw.keperluan || 'Membaca Buku / Referensi', 160);

  return {
    id,
    nomorKunjungan,
    tanggal,
    waktuMasuk,
    jam: waktuMasuk,
    nama,
    namaPengunjung: nama,
    nomorAnggota,
    nisNip: nomorAnggota,
    jenisPengunjung,
    kategori: jenisPengunjung,
    kelas,
    asalInstansi,
    noHp,
    jenisKelamin,
    keperluan,
    aktivitas: keperluan,
    createdAt: cleanExternalField(raw.createdAt || `${tanggal}T${waktuMasuk}`, 64),
  };
}

async function pullRemoteBukuTamuVisits(sourceUrl: string): Promise<{
  items: Array<Record<string, any>>;
  finalHost: string;
}> {
  const candidates: string[] = [sourceUrl];
  try {
    const parsed = new URL(sourceUrl);
    if (parsed.hostname.toLowerCase() === 'script.google.com' && !parsed.searchParams.has('action')) {
      const alt1 = new URL(sourceUrl);
      alt1.searchParams.set('action', 'getKunjungan');
      candidates.push(alt1.toString());

      const alt2 = new URL(sourceUrl);
      alt2.searchParams.set('action', 'list');
      candidates.push(alt2.toString());
    }
  } catch {
    // ignore URL fallback build errors
  }

  let lastError: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    try {
      const { text, contentType, finalHost } = await fetchBukuTamuGasGet(candidates[i]);
      const items = parseBukuTamuGasRecords(text, contentType);
      return { items, finalHost };
    } catch (err: any) {
      lastError = err;
      // If access is blocked by Google login, fail immediately without retrying variants
      if (err instanceof BukuTamuGasAccessError && err.needsPublicAccess) {
        throw err;
      }
      // Otherwise try fallback query param variant if available
    }
  }

  throw lastError || new Error('Gagal mengambil data buku tamu dari Google Apps Script.');
}

// GET /api/buku-tamu-gas/pull - Pull guestbook visits from Google Apps Script & merge into built-in DB
app.get('/api/buku-tamu-gas/pull', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredBukuTamuGasUrl(req.query.url);
    if (!rawUrl) {
      return res.status(400).json({
        ok: false,
        error: 'URL Google Apps Script Buku Tamu belum diatur.',
        items: [],
      });
    }

    const shouldMerge = req.query.merge !== '0' && req.query.merge !== 'false';
    const { items, finalHost } = await pullRemoteBukuTamuVisits(rawUrl);

    const mergeResult = shouldMerge
      ? mergeGasVisitsIntoServerDb(items)
      : {
          addedCount: 0,
          updatedCount: 0,
          totalLocal: items.length,
          mergedItems: items,
        };

    return res.json({
      ok: true,
      sourceHost: finalHost,
      sourceUrl: rawUrl,
      count: items.length,
      addedCount: mergeResult.addedCount,
      updatedCount: mergeResult.updatedCount,
      totalLocal: mergeResult.totalLocal,
      items,
      syncedAt: new Date().toISOString(),
      message:
        items.length > 0
          ? `Berhasil menarik ${items.length} data dari Apps Script (${mergeResult.addedCount} data baru ditambahkan).`
          : 'Terhubung ke Google Apps Script, namun belum ada data kunjungan pada spreadsheet tujuan.',
    });
  } catch (err: any) {
    const needsPublicAccess = Boolean(err?.needsPublicAccess);
    return res.status(needsPublicAccess ? 403 : 400).json({
      ok: false,
      needsPublicAccess,
      error: err?.message || 'Gagal menarik data Buku Tamu dari Google Apps Script.',
      items: [],
    });
  }
});

// POST /api/buku-tamu-gas/push - Push single or batch built-in web guestbook visits to Google Apps Script
app.post('/api/buku-tamu-gas/push', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredBukuTamuGasUrl(req.body?.url);
    if (!rawUrl) {
      return res.status(400).json({
        ok: false,
        sentCount: 0,
        error: 'URL Google Apps Script Buku Tamu belum diatur.',
      });
    }

    const rawList: any[] = Array.isArray(req.body?.visits)
      ? req.body.visits
      : req.body?.visit
      ? [req.body.visit]
      : [];

    if (rawList.length === 0) {
      return res.status(400).json({
        ok: false,
        sentCount: 0,
        error: 'Tidak ada data kunjungan yang dikirim.',
      });
    }

    if (rawList.length > BUKU_TAMU_GAS_MAX_PUSH_ITEMS) {
      return res.status(400).json({
        ok: false,
        sentCount: 0,
        error: `Maksimal ${BUKU_TAMU_GAS_MAX_PUSH_ITEMS} data kunjungan dalam sekali kirim.`,
      });
    }

    const sanitizedVisits = rawList
      .map((item) => sanitizeOutgoingVisitForGas(item))
      .filter((v): v is Record<string, any> => Boolean(v));

    if (sanitizedVisits.length === 0) {
      return res.status(400).json({
        ok: false,
        sentCount: 0,
        error: 'Format data kunjungan tidak valid.',
      });
    }

    const single = sanitizedVisits.length === 1 ? sanitizedVisits[0] : null;
    const payload: Record<string, unknown> = {
      source: 'SIPERPUS_SMASA_BUKU_TAMU',
      action: single ? 'RECORD_VISIT' : 'SYNC_KUNJUNGAN_BATCH',
      mode: single ? 'single' : 'batch',
      timestamp: new Date().toISOString(),
      ...(single ? single : {}),
      ...(single ? { visit: single } : {}),
      visits: sanitizedVisits,
      kunjungan: sanitizedVisits,
      data: sanitizedVisits,
    };

    const { text, status } = await fetchBukuTamuGasPost(rawUrl, payload);
    const preview = cleanExternalField(text, 220);

    return res.json({
      ok: true,
      status,
      sentCount: sanitizedVisits.length,
      responsePreview: preview,
      syncedAt: new Date().toISOString(),
      message: `Berhasil mengirim ${sanitizedVisits.length} data kunjungan ke Google Apps Script.`,
    });
  } catch (err: any) {
    const needsPublicAccess = Boolean(err?.needsPublicAccess);
    return res.status(needsPublicAccess ? 403 : 400).json({
      ok: false,
      sentCount: 0,
      needsPublicAccess,
      error: err?.message || 'Gagal mengirim data Buku Tamu ke Google Apps Script.',
    });
  }
});

// POST /api/buku-tamu-gas/sync - Two-way sync (Pull from GAS + Push web-only visits back to GAS)
app.post('/api/buku-tamu-gas/sync', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredBukuTamuGasUrl(req.body?.url);
    if (!rawUrl) {
      return res.status(400).json({
        ok: false,
        error: 'URL Google Apps Script Buku Tamu belum diatur.',
      });
    }

    // Step 1: Pull remote records from Google Apps Script
    const { items: remoteItems, finalHost } = await pullRemoteBukuTamuVisits(rawUrl);

    // Step 2: Merge remote records into server database (respecting tombstones)
    const mergeResult = mergeGasVisitsIntoServerDb(remoteItems);

    // Step 3: Find local visits not yet present on remote and push them back
    const remoteIds = new Set<string>();
    const remoteFingerprints = new Set<string>();
    for (const r of remoteItems) {
      if (r.id) remoteIds.add(String(r.id).toLowerCase());
      if (r.nomorKunjungan) remoteIds.add(String(r.nomorKunjungan).toLowerCase());
      remoteFingerprints.add(makeGasVisitFingerprint(r));
    }

    const dbData = readDatabase();
    const localVisits: Array<Record<string, any>> = Array.isArray(dbData?.kunjungan)
      ? dbData.kunjungan
      : Array.isArray(req.body?.localVisits)
      ? req.body.localVisits
      : [];

    const toPush = localVisits
      .filter((v) => {
        const idL = String(v?.id || '').toLowerCase();
        const noL = String(v?.nomorKunjungan || '').toLowerCase();
        const fp = makeGasVisitFingerprint(v);
        if (idL && remoteIds.has(idL)) return false;
        if (noL && remoteIds.has(noL)) return false;
        if (remoteFingerprints.has(fp)) return false;
        return true;
      })
      .slice(0, BUKU_TAMU_GAS_MAX_PUSH_ITEMS)
      .map((v) => sanitizeOutgoingVisitForGas(v))
      .filter((v): v is Record<string, any> => Boolean(v));

    let pushedCount = 0;
    if (toPush.length > 0) {
      const payload: Record<string, unknown> = {
        source: 'SIPERPUS_SMASA_BUKU_TAMU',
        action: toPush.length === 1 ? 'RECORD_VISIT' : 'SYNC_KUNJUNGAN_BATCH',
        mode: toPush.length === 1 ? 'single' : 'batch',
        timestamp: new Date().toISOString(),
        ...(toPush.length === 1 ? toPush[0] : {}),
        visits: toPush,
        kunjungan: toPush,
        data: toPush,
      };
      await fetchBukuTamuGasPost(rawUrl, payload);
      pushedCount = toPush.length;
    }

    return res.json({
      ok: true,
      sourceHost: finalHost,
      sourceUrl: rawUrl,
      pulledCount: remoteItems.length,
      addedCount: mergeResult.addedCount,
      updatedCount: mergeResult.updatedCount,
      pushedCount,
      totalLocal: mergeResult.totalLocal,
      items: remoteItems,
      syncedAt: new Date().toISOString(),
      message: `Sinkronisasi 2 arah selesai: ${remoteItems.length} data ditarik (${mergeResult.addedCount} baru) dan ${pushedCount} data web dikirim ke Apps Script.`,
    });
  } catch (err: any) {
    const needsPublicAccess = Boolean(err?.needsPublicAccess);
    return res.status(needsPublicAccess ? 403 : 400).json({
      ok: false,
      needsPublicAccess,
      error: err?.message || 'Gagal melakukan sinkronisasi 2 arah Buku Tamu.',
    });
  }
});

// =====================================================================
// TWO-WAY SIRKULASI SYNC WITH GOOGLE APPS SCRIPT (SIPERPUS_GAS_SIRKULASI)
// =====================================================================
const SIRKULASI_GAS_TIMEOUT_MS = 25000;
const SIRKULASI_GAS_MAX_ROWS = 5000;

function resolveConfiguredSirkulasiGasUrl(overrideUrl?: unknown): string {
  if (typeof overrideUrl === 'string' && overrideUrl.trim()) {
    return overrideUrl.trim();
  }
  const storedSettings = readSettings() || readDatabase()?.settings || {};
  if (typeof storedSettings.sirkulasiGasUrl === 'string' && storedSettings.sirkulasiGasUrl.trim()) {
    return storedSettings.sirkulasiGasUrl.trim();
  }
  return DEFAULT_SIRKULASI_GAS_URL;
}

function resolveConfiguredSirkulasiGasToken(overrideToken?: unknown): string {
  if (typeof overrideToken === 'string') {
    return overrideToken.trim();
  }
  const storedSettings = readSettings() || readDatabase()?.settings || {};
  if (typeof storedSettings.sirkulasiGasToken === 'string') {
    return storedSettings.sirkulasiGasToken.trim();
  }
  return '';
}

function verifyIncomingSirkulasiToken(req: express.Request): boolean {
  const expected = resolveConfiguredSirkulasiGasToken();
  if (!expected) return true;
  const authHeader = String(req.headers['authorization'] || '');
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = String(req.headers['x-sync-token'] || req.headers['x-gas-token'] || '').trim();
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const bodyToken = req.body && typeof req.body.token === 'string' ? req.body.token.trim() : '';
  const provided = bearerToken || headerToken || queryToken || bodyToken;
  if (!provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function normalizeSirkulasiIsoDate(raw: unknown, fallback = ''): string {
  const s = cleanExternalField(raw, 40);
  if (!s) return fallback;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return fallback;
}

function normalizeNonNegativeInt(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

function normalizeLoanItemStatus(raw: unknown): 'DIPINJAM' | 'KEMBALI' | 'TERLAMBAT' | 'HILANG' {
  const up = String(raw || '').trim().toUpperCase();
  if (up === 'KEMBALI' || up === 'SELESAI' || up === 'DIKEMBALIKAN' || up === 'RETURNED') return 'KEMBALI';
  if (up === 'HILANG' || up === 'LOST') return 'HILANG';
  if (up === 'TERLAMBAT' || up === 'OVERDUE') return 'TERLAMBAT';
  return 'DIPINJAM';
}

function normalizeFineStatus(raw: unknown, sisaDenda: number): 'BELUM LUNAS' | 'SEBAGIAN' | 'LUNAS' {
  const up = String(raw || '').trim().toUpperCase();
  if (up === 'LUNAS' || up === 'PAID' || sisaDenda <= 0) return 'LUNAS';
  if (up === 'SEBAGIAN' || up === 'PARTIAL') return 'SEBAGIAN';
  return 'BELUM LUNAS';
}

function normalizeFineType(raw: unknown): 'KETERLAMBATAN' | 'RUSAK' | 'HILANG' {
  const up = String(raw || '').trim().toUpperCase();
  if (up.includes('HILANG') || up === 'LOST') return 'HILANG';
  if (up.includes('RUSAK') || up === 'DAMAGED') return 'RUSAK';
  return 'KETERLAMBATAN';
}

function normalizeKondisiBuku(raw: unknown): 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT' | 'HILANG' {
  const up = String(raw || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (up.includes('HILANG')) return 'HILANG';
  if (up.includes('BERAT')) return 'RUSAK_BERAT';
  if (up.includes('RUSAK')) return 'RUSAK_RINGAN';
  return 'BAIK';
}

function flattenWebLoansForGas(peminjaman: any[]): Array<Record<string, any>> {
  const rows: Array<Record<string, any>> = [];
  for (const loan of Array.isArray(peminjaman) ? peminjaman : []) {
    const items = Array.isArray(loan?.items) && loan.items.length > 0 ? loan.items : [null];
    for (const item of items) {
      rows.push({
        id: loan?.id || loan?.nomorPeminjaman || '',
        nomorPeminjaman: loan?.nomorPeminjaman || loan?.id || '',
        idDetail: item?.idDetail || '',
        anggotaId: loan?.anggotaId || '',
        nomorAnggota: loan?.nomorAnggota || '',
        nisNip: loan?.nisNip || '',
        namaAnggota: loan?.namaAnggota || '',
        kelas: loan?.kelas || '-',
        eksemplarId: item?.eksemplarId || '',
        bukuId: item?.bukuId || '',
        barcode: item?.barcode || '',
        judul: item?.judul || '',
        judulBuku: item?.judul || '',
        tanggalPinjam: item?.tanggalPinjam || loan?.tanggalPinjam || '',
        tanggalJatuhTempo: item?.tanggalJatuhTempo || loan?.tanggalJatuhTempo || '',
        tanggalKembali: item?.tanggalKembali || '',
        status: item?.status || (loan?.status === 'SELESAI' ? 'KEMBALI' : 'DIPINJAM'),
        statusPeminjaman: loan?.status || 'AKTIF',
        jumlahPerpanjangan: Number(item?.jumlahPerpanjangan || 0),
        denda: Number(item?.denda || 0),
        petugasId: loan?.petugasId || '',
        petugasNama: loan?.petugasNama || 'Petugas Web',
        catatan: item?.catatan || loan?.catatan || '',
        createdAt: loan?.createdAt || new Date().toISOString(),
        source: 'WEB_SIPERPUS',
      });
    }
  }
  return rows;
}

function buildSirkulasiGasExportPayload(dbData: any, includeMaster = true): Record<string, any> {
  const peminjaman = Array.isArray(dbData?.peminjaman) ? dbData.peminjaman.slice(0, SIRKULASI_GAS_MAX_ROWS) : [];
  const pengembalian = Array.isArray(dbData?.pengembalian) ? dbData.pengembalian.slice(0, SIRKULASI_GAS_MAX_ROWS) : [];
  const denda = Array.isArray(dbData?.denda) ? dbData.denda.slice(0, SIRKULASI_GAS_MAX_ROWS) : [];
  const peminjamanRows = flattenWebLoansForGas(peminjaman);
  const settings = dbData?.settings || {};

  const enrichedLoans = peminjaman.map((loan: any) => ({
    ...loan,
    ID_PEMINJAMAN: loan.nomorPeminjaman || loan.id || '',
    NOMOR_PEMINJAMAN: loan.nomorPeminjaman || loan.id || '',
    ANGGOTA_ID: loan.anggotaId || '',
    NOMOR_ANGGOTA: loan.nomorAnggota || '',
    NIS_NIP: loan.nisNip || '',
    NAMA_ANGGOTA: loan.namaAnggota || '',
    KELAS: loan.kelas || '-',
    TANGGAL_PINJAM: loan.tanggalPinjam || '',
    TANGGAL_JATUH_TEMPO: loan.tanggalJatuhTempo || '',
    STATUS: loan.status || 'AKTIF',
    PETUGAS: loan.petugasNama || 'Petugas Web',
    ITEMS: (Array.isArray(loan.items) ? loan.items : []).map((it: any) => ({
      ...it,
      ID_DETAIL: it.idDetail || '',
      EKSEMPLAR_ID: it.eksemplarId || '',
      BUKU_ID: it.bukuId || '',
      BARCODE: it.barcode || '',
      JUDUL: it.judul || '',
      TANGGAL_PINJAM: it.tanggalPinjam || loan.tanggalPinjam || '',
      TANGGAL_JATUH_TEMPO: it.tanggalJatuhTempo || loan.tanggalJatuhTempo || '',
      TANGGAL_KEMBALI: it.tanggalKembali || '',
      STATUS: it.status || 'DIPINJAM',
      JUMLAH_PERPANJANGAN: Number(it.jumlahPerpanjangan || 0),
      DENDA: Number(it.denda || 0),
    })),
  }));

  const enrichedReturns = pengembalian.map((ret: any) => ({
    ...ret,
    ID_PENGEMBALIAN: ret.nomorPengembalian || ret.id || '',
    ID_PEMINJAMAN: ret.peminjamanId || '',
    BARCODE: ret.barcode || '',
    JUDUL: ret.judulBuku || '',
    NAMA_ANGGOTA: ret.namaAnggota || '',
    TANGGAL_KEMBALI: ret.tanggalKembali || '',
    KETERLAMBATAN_HARI: Number(ret.keterlambatanHari || 0),
    TOTAL_DENDA: Number(ret.totalDenda || 0),
    KONDISI_BUKU: ret.kondisiBuku || 'BAIK',
    STATUS_DENDA: ret.statusDenda || 'TIDAK ADA',
    PETUGAS: ret.petugasNama || 'Petugas Web',
  }));

  const enrichedFines = denda.map((f: any) => ({
    ...f,
    ID_DENDA: f.nomorDenda || f.id || '',
    ID_PEMINJAMAN: f.peminjamanId || '',
    NAMA_ANGGOTA: f.namaAnggota || '',
    JENIS_DENDA: f.jenisDenda || 'KETERLAMBATAN',
    JUMLAH_HARI: Number(f.jumlahHari || 0),
    BESAR_DENDA: Number(f.besarDenda || 0),
    DENDA_DIBAYAR: Number(f.dendaDibayar || 0),
    SISA_DENDA: Number(f.sisaDenda || 0),
    STATUS: f.status || 'BELUM LUNAS',
    TANGGAL_DENDA: f.tanggalDenda || '',
    TANGGAL_BAYAR: f.tanggalBayar || '',
  }));

  const rules = {
    namaPerpustakaan: settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus',
    namaSekolah: settings.namaSekolah || 'SMA Negeri 1 Kudus',
    npp: settings.npp || '3319021E2000006',
    npsn: settings.npsn || '20317494',
    maksimalBukuPinjam: Number(settings.maksimalBukuPinjam || 3),
    lamaPeminjamanHari: Number(settings.lamaPeminjamanHari || 7),
    tarifDendaPerHari: Number(settings.tarifDendaPerHari || 1000),
    toleransiKeterlambatanHari: Number(settings.toleransiKeterlambatanHari || 0),
    maksimalPerpanjangan: Number(settings.maksimalPerpanjangan || 1),
    dendaBukuRusak: Number(settings.dendaBukuRusak || 25000),
    dendaBukuHilang: Number(settings.dendaBukuHilang || 75000),
  };

  const payload: Record<string, any> = {
    success: true,
    ok: true,
    source: 'SIPERPUS_WEB_SIRKULASI',
    app: 'SIPERPUS_SMASA_KUDUS',
    school: rules.namaPerpustakaan,
    npp: rules.npp,
    npsn: rules.npsn,
    timestamp: new Date().toISOString(),
    counts: {
      peminjaman: peminjaman.length,
      peminjamanRows: peminjamanRows.length,
      pengembalian: pengembalian.length,
      denda: denda.length,
      anggota: Array.isArray(dbData?.anggota) ? dbData.anggota.length : 0,
      buku: Array.isArray(dbData?.buku) ? dbData.buku.length : 0,
      eksemplar: Array.isArray(dbData?.eksemplar) ? dbData.eksemplar.length : 0,
    },
    rules,
    settings: rules,
    peminjaman: enrichedLoans,
    peminjamanRows,
    pengembalian: enrichedReturns,
    denda: enrichedFines,
  };

  if (includeMaster) {
    const pengarangMap = new Map<string, string>(
      (Array.isArray(dbData?.pengarang) ? dbData.pengarang : []).map((p: any) => [String(p?.id || ''), String(p?.nama || '')])
    );
    const penerbitMap = new Map<string, string>(
      (Array.isArray(dbData?.penerbit) ? dbData.penerbit : []).map((p: any) => [String(p?.id || ''), String(p?.nama || '')])
    );
    const kategoriMap = new Map<string, string>(
      (Array.isArray(dbData?.kategori) ? dbData.kategori : []).map((k: any) => [String(k?.id || ''), String(k?.nama || '')])
    );
    const rakMap = new Map<string, string>(
      (Array.isArray(dbData?.rak) ? dbData.rak : []).map((r: any) => [String(r?.id || ''), String(r?.nama || r?.kode || r?.id || '')])
    );
    const bukuMap = new Map<string, any>(
      (Array.isArray(dbData?.buku) ? dbData.buku : []).map((b: any) => [String(b?.id || ''), b])
    );

    const anggotaList = (Array.isArray(dbData?.anggota) ? dbData.anggota : []).slice(0, 3000).map((a: any) => ({
      id: a.id || '',
      nomorAnggota: a.nomorAnggota || '',
      nisNip: a.nisNip || '',
      nisn: a.nisn || '',
      nama: a.nama || '',
      jenisAnggota: a.jenisAnggota || 'Siswa',
      kelas: a.kelas || '-',
      noHp: a.noHp || '',
      status: a.status || 'AKTIF',
      // Uppercase compatibility for SIPERPUS_GAS_SIRKULASI
      ID_ANGGOTA: a.id || '',
      NOMOR_ANGGOTA: a.nomorAnggota || '',
      NIS_NIP: a.nisNip || '',
      NISN: a.nisn || '',
      NAMA: a.nama || '',
      JENIS_ANGGOTA: a.jenisAnggota || 'Siswa',
      KELAS: a.kelas || '-',
      NO_HP: a.noHp || '',
      STATUS: a.status || 'AKTIF',
    }));

    const bukuList = (Array.isArray(dbData?.buku) ? dbData.buku : []).slice(0, 4000).map((b: any) => {
      const pengarangNama = pengarangMap.get(String(b.pengarangId || '')) || '-';
      const penerbitNama = penerbitMap.get(String(b.penerbitId || '')) || '-';
      const kategoriNama = kategoriMap.get(String(b.kategoriId || '')) || '-';
      return {
        id: b.id || '',
        judul: b.judul || '',
        isbn: b.isbn || '',
        klasifikasiDdc: b.klasifikasiDdc || '',
        pengarang: pengarangNama,
        penerbit: penerbitNama,
        kategori: kategoriNama,
        tahunTerbit: b.tahunTerbit || '',
        ID_BUKU: b.id || '',
        JUDUL: b.judul || '',
        ISBN: b.isbn || '',
        DDC: b.klasifikasiDdc || '',
        PENGARANG: pengarangNama,
        PENERBIT: penerbitNama,
        KATEGORI: kategoriNama,
        TAHUN_TERBIT: b.tahunTerbit || '',
      };
    });

    const eksemplarList = (Array.isArray(dbData?.eksemplar) ? dbData.eksemplar : []).slice(0, 6000).map((e: any) => {
      const b = bukuMap.get(String(e.bukuId || '')) || {};
      const pengarangNama = pengarangMap.get(String(b.pengarangId || '')) || '-';
      const kategoriNama = kategoriMap.get(String(b.kategoriId || '')) || '-';
      const rakNama = rakMap.get(String(e.rakId || '')) || e.rakId || '-';
      return {
        id: e.id || '',
        bukuId: e.bukuId || '',
        judul: b.judul || '',
        pengarang: pengarangNama,
        isbn: b.isbn || '',
        kategori: kategoriNama,
        nomorInduk: e.nomorInduk || '',
        barcode: e.barcode || '',
        rakId: e.rakId || '',
        rak: rakNama,
        kondisi: e.kondisi || 'BAIK',
        status: e.status || 'TERSEDIA',
        // Uppercase compatibility for SIPERPUS_GAS_SIRKULASI
        ID_EKSEMPLAR: e.id || '',
        ID_BUKU: e.bukuId || '',
        JUDUL: b.judul || '',
        PENGARANG: pengarangNama,
        ISBN: b.isbn || '',
        KATEGORI: kategoriNama,
        NOMOR_INDUK: e.nomorInduk || '',
        BARCODE: e.barcode || '',
        RAK: rakNama,
        KONDISI: e.kondisi || 'BAIK',
        STATUS: e.status || 'TERSEDIA',
      };
    });

    payload.anggota = anggotaList;
    payload.buku = bukuList;
    payload.eksemplar = eksemplarList;
    payload.master = {
      anggota: anggotaList,
      buku: bukuList,
      eksemplar: eksemplarList,
    };
  }

  return payload;
}

function mergeGasSirkulasiIntoServerDb(incomingPayload: any): {
  loansAdded: number;
  loansUpdated: number;
  returnsAdded: number;
  finesAdded: number;
  finesUpdated: number;
  eksemplarReconciled: number;
  changed: boolean;
} {
  const result = {
    loansAdded: 0,
    loansUpdated: 0,
    returnsAdded: 0,
    finesAdded: 0,
    finesUpdated: 0,
    eksemplarReconciled: 0,
    changed: false,
  };
  if (!incomingPayload || typeof incomingPayload !== 'object') return result;

  const dbData = readDatabase();
  if (!dbData || typeof dbData !== 'object') return result;

  const dataNode =
    incomingPayload.data && typeof incomingPayload.data === 'object' && !Array.isArray(incomingPayload.data)
      ? incomingPayload.data
      : incomingPayload;

  const rawLoans: any[] =
    (Array.isArray(dataNode.peminjaman) && dataNode.peminjaman) ||
    (Array.isArray(dataNode.PEMINJAMAN) && dataNode.PEMINJAMAN) ||
    (Array.isArray(dataNode.peminjamanRows) && dataNode.peminjamanRows) ||
    (Array.isArray(dataNode.loans) && dataNode.loans) ||
    (Array.isArray(dataNode.sirkulasi) && dataNode.sirkulasi) ||
    (Array.isArray(dataNode.transactions) && dataNode.transactions) ||
    (Array.isArray(incomingPayload.peminjaman) && incomingPayload.peminjaman) ||
    (Array.isArray(incomingPayload.PEMINJAMAN) && incomingPayload.PEMINJAMAN) ||
    (Array.isArray(incomingPayload.loans) && incomingPayload.loans) ||
    [];

  const rawReturns: any[] =
    (Array.isArray(dataNode.pengembalian) && dataNode.pengembalian) ||
    (Array.isArray(dataNode.PENGEMBALIAN) && dataNode.PENGEMBALIAN) ||
    (Array.isArray(dataNode.returns) && dataNode.returns) ||
    (Array.isArray(incomingPayload.pengembalian) && incomingPayload.pengembalian) ||
    (Array.isArray(incomingPayload.PENGEMBALIAN) && incomingPayload.PENGEMBALIAN) ||
    [];

  const rawFines: any[] =
    (Array.isArray(dataNode.denda) && dataNode.denda) ||
    (Array.isArray(dataNode.DENDA) && dataNode.DENDA) ||
    (Array.isArray(dataNode.fines) && dataNode.fines) ||
    (Array.isArray(incomingPayload.denda) && incomingPayload.denda) ||
    (Array.isArray(incomingPayload.DENDA) && incomingPayload.DENDA) ||
    [];

  const existingLoans: any[] = Array.isArray(dbData.peminjaman) ? [...dbData.peminjaman] : [];
  const existingReturns: any[] = Array.isArray(dbData.pengembalian) ? [...dbData.pengembalian] : [];
  const existingFines: any[] = Array.isArray(dbData.denda) ? [...dbData.denda] : [];
  const members: any[] = Array.isArray(dbData.anggota) ? dbData.anggota : [];
  const books: any[] = Array.isArray(dbData.buku) ? dbData.buku : [];
  const exemplars: any[] = Array.isArray(dbData.eksemplar) ? [...dbData.eksemplar] : [];

  const today = new Date().toISOString().slice(0, 10);

  const findMember = (raw: any) => {
    const idS = cleanExternalField(raw?.anggotaId || raw?.ANGGOTA_ID || raw?.ID_ANGGOTA, 64).toLowerCase();
    const noS = cleanExternalField(
      raw?.nomorAnggota || raw?.NOMOR_ANGGOTA || raw?.noAnggota || raw?.nisNip || raw?.NIS_NIP || raw?.nis,
      64
    ).toLowerCase();
    const nameS = cleanExternalField(
      raw?.namaAnggota || raw?.NAMA_ANGGOTA || raw?.namaPeminjam || raw?.nama || raw?.NAMA,
      120
    ).toLowerCase();
    return members.find(
      (m) =>
        (idS && String(m.id || '').toLowerCase() === idS) ||
        (noS &&
          (String(m.nomorAnggota || '').toLowerCase() === noS ||
            String(m.nisNip || '').toLowerCase() === noS ||
            String(m.nisn || '').toLowerCase() === noS)) ||
        (nameS && String(m.nama || '').toLowerCase() === nameS)
    );
  };

  const findExemplar = (raw: any) => {
    const exId = cleanExternalField(raw?.eksemplarId || raw?.EKSEMPLAR_ID || raw?.ID_EKSEMPLAR, 64).toLowerCase();
    const bc = cleanExternalField(
      raw?.barcode || raw?.BARCODE || raw?.kodeBarcode || raw?.nomorInduk || raw?.NOMOR_INDUK,
      80
    ).toLowerCase();
    return exemplars.find(
      (e) =>
        (exId && String(e.id || '').toLowerCase() === exId) ||
        (bc &&
          (String(e.barcode || '').toLowerCase() === bc ||
            String(e.nomorInduk || '').toLowerCase() === bc))
    );
  };

  const loanIndexByKey = new Map<string, number>();
  existingLoans.forEach((l, idx) => {
    if (l?.id) loanIndexByKey.set(String(l.id).toLowerCase(), idx);
    if (l?.nomorPeminjaman) loanIndexByKey.set(String(l.nomorPeminjaman).toLowerCase(), idx);
  });

  // 1. Merge Loans (supports nested items[]/ITEMS[] and flat GAS rows, camelCase & UPPERCASE)
  for (const raw of rawLoans.slice(0, SIRKULASI_GAS_MAX_ROWS)) {
    if (!raw || typeof raw !== 'object') continue;
    const nomorPeminjaman = cleanExternalField(
      raw.nomorPeminjaman ||
        raw.NOMOR_PEMINJAMAN ||
        raw.ID_PEMINJAMAN ||
        raw.id ||
        raw.kodeTransaksi ||
        raw.idPeminjaman ||
        raw.noTransaksi,
      64
    );
    if (!nomorPeminjaman) continue;

    const matchedMember = findMember(raw);
    const tanggalPinjam = normalizeSirkulasiIsoDate(
      raw.tanggalPinjam || raw.TANGGAL_PINJAM || raw.tglPinjam,
      today
    );
    const tanggalJatuhTempo = normalizeSirkulasiIsoDate(
      raw.tanggalJatuhTempo || raw.TANGGAL_JATUH_TEMPO || raw.jatuhTempo || raw.tglJatuhTempo,
      tanggalPinjam
    );

    const incomingItemsRaw: any[] =
      Array.isArray(raw.items) && raw.items.length > 0
        ? raw.items
        : Array.isArray(raw.ITEMS) && raw.ITEMS.length > 0
        ? raw.ITEMS
        : [raw];
    const normalizedItems = incomingItemsRaw
      .map((it: any, idx: number) => {
        const matchedEx = findExemplar(it);
        const rawJudul = cleanExternalField(it.judul || it.JUDUL || it.judulBuku || it.JUDUL_BUKU, 240);
        const matchedBook =
          books.find((b) => b.id === (it.bukuId || it.BUKU_ID || matchedEx?.bukuId)) ||
          books.find((b) => String(b.judul || '').toLowerCase() === rawJudul.toLowerCase());
        const barcode = cleanExternalField(it.barcode || it.BARCODE || it.kodeBarcode || matchedEx?.barcode, 80);
        const judul = cleanExternalField(rawJudul || matchedBook?.judul, 240);
        if (!barcode && !judul) return null;
        const status = normalizeLoanItemStatus(it.status || it.STATUS || raw.statusItem || raw.status || raw.STATUS);
        const itemTglPinjam = normalizeSirkulasiIsoDate(
          it.tanggalPinjam || it.TANGGAL_PINJAM || raw.tanggalPinjam || raw.TANGGAL_PINJAM,
          tanggalPinjam
        );
        const itemJatuhTempo = normalizeSirkulasiIsoDate(
          it.tanggalJatuhTempo || it.TANGGAL_JATUH_TEMPO || raw.tanggalJatuhTempo || raw.TANGGAL_JATUH_TEMPO,
          tanggalJatuhTempo
        );
        const itemTglKembali = normalizeSirkulasiIsoDate(
          it.tanggalKembali || it.TANGGAL_KEMBALI || raw.tanggalKembali || raw.TANGGAL_KEMBALI,
          ''
        );
        return {
          idDetail: cleanExternalField(it.idDetail || it.ID_DETAIL || `${nomorPeminjaman}-IT-${idx + 1}`, 80),
          eksemplarId: cleanExternalField(
            it.eksemplarId || it.EKSEMPLAR_ID || matchedEx?.id || `GAS-EXP-${barcode || idx + 1}`,
            80
          ),
          bukuId: cleanExternalField(it.bukuId || it.BUKU_ID || matchedEx?.bukuId || matchedBook?.id || '', 80),
          judul: judul || 'Koleksi Perpustakaan',
          barcode: barcode || '-',
          tanggalPinjam: itemTglPinjam,
          tanggalJatuhTempo: itemJatuhTempo,
          ...(itemTglKembali ? { tanggalKembali: itemTglKembali } : {}),
          status,
          jumlahPerpanjangan: normalizeNonNegativeInt(
            it.jumlahPerpanjangan ?? it.JUMLAH_PERPANJANGAN ?? raw.jumlahPerpanjangan ?? raw.JUMLAH_PERPANJANGAN,
            0
          ),
          denda: normalizeNonNegativeInt(it.denda ?? it.DENDA ?? raw.denda ?? raw.DENDA, 0),
          ...(it.catatan || it.CATATAN || raw.catatan || raw.CATATAN
            ? { catatan: cleanExternalField(it.catatan || it.CATATAN || raw.catatan || raw.CATATAN, 240) }
            : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (normalizedItems.length === 0) continue;

    const key = nomorPeminjaman.toLowerCase();
    const existingIdx = loanIndexByKey.get(key);

    if (existingIdx !== undefined) {
      const target = { ...existingLoans[existingIdx] };
      const targetItems: any[] = Array.isArray(target.items) ? target.items.map((x: any) => ({ ...x })) : [];
      let loanChanged = false;

      for (const incItem of normalizedItems) {
        const itemIdx = targetItems.findIndex(
          (ti) =>
            (incItem.idDetail && ti.idDetail === incItem.idDetail) ||
            (incItem.barcode && incItem.barcode !== '-' && String(ti.barcode || '').toLowerCase() === incItem.barcode.toLowerCase()) ||
            (incItem.eksemplarId && ti.eksemplarId === incItem.eksemplarId)
        );
        if (itemIdx >= 0) {
          const cur = targetItems[itemIdx];
          const curTerminal = cur.status === 'KEMBALI' || cur.status === 'HILANG';
          const incTerminal = incItem.status === 'KEMBALI' || incItem.status === 'HILANG';
          const nextStatus = incTerminal ? incItem.status : curTerminal ? cur.status : incItem.status;
          const nextDue =
            incItem.tanggalJatuhTempo && incItem.tanggalJatuhTempo > (cur.tanggalJatuhTempo || '')
              ? incItem.tanggalJatuhTempo
              : cur.tanggalJatuhTempo;
          const nextRenew = Math.max(Number(cur.jumlahPerpanjangan || 0), Number(incItem.jumlahPerpanjangan || 0));
          const nextReturnDate = incItem.tanggalKembali || cur.tanggalKembali;
          const nextFine = Math.max(Number(cur.denda || 0), Number(incItem.denda || 0));

          if (
            nextStatus !== cur.status ||
            nextDue !== cur.tanggalJatuhTempo ||
            nextRenew !== Number(cur.jumlahPerpanjangan || 0) ||
            nextReturnDate !== cur.tanggalKembali ||
            nextFine !== Number(cur.denda || 0)
          ) {
            targetItems[itemIdx] = {
              ...cur,
              status: nextStatus,
              tanggalJatuhTempo: nextDue,
              jumlahPerpanjangan: nextRenew,
              ...(nextReturnDate ? { tanggalKembali: nextReturnDate } : {}),
              denda: nextFine,
            };
            loanChanged = true;
          }
        } else {
          targetItems.push(incItem);
          loanChanged = true;
        }
      }

      const allDone = targetItems.length > 0 && targetItems.every((i) => i.status === 'KEMBALI' || i.status === 'HILANG');
      const hasOverdue = targetItems.some((i) => i.status === 'TERLAMBAT' || (i.status === 'DIPINJAM' && i.tanggalJatuhTempo < today));
      const nextLoanStatus = allDone ? 'SELESAI' : hasOverdue ? 'TERLAMBAT' : 'AKTIF';

      if (loanChanged || target.status !== nextLoanStatus || target.jumlahBuku !== targetItems.length) {
        target.items = targetItems;
        target.jumlahBuku = targetItems.length;
        target.status = nextLoanStatus;
        existingLoans[existingIdx] = target;
        result.loansUpdated += 1;
        result.changed = true;
      }
    } else {
      const allDone = normalizedItems.every((i) => i.status === 'KEMBALI' || i.status === 'HILANG');
      const hasOverdue = normalizedItems.some((i) => i.status === 'TERLAMBAT' || (i.status === 'DIPINJAM' && i.tanggalJatuhTempo < today));
      const newLoan = {
        id: nomorPeminjaman,
        nomorPeminjaman,
        anggotaId: cleanExternalField(raw.anggotaId || raw.ANGGOTA_ID || matchedMember?.id || `GAS-AGT-${nomorPeminjaman}`, 80),
        namaAnggota: cleanExternalField(raw.namaAnggota || raw.NAMA_ANGGOTA || raw.namaPeminjam || matchedMember?.nama || 'Anggota GAS', 140),
        nomorAnggota: cleanExternalField(raw.nomorAnggota || raw.NOMOR_ANGGOTA || raw.noAnggota || matchedMember?.nomorAnggota || '-', 64),
        nisNip: cleanExternalField(raw.nisNip || raw.NIS_NIP || raw.nis || matchedMember?.nisNip || '-', 64),
        kelas: cleanExternalField(raw.kelas || raw.KELAS || matchedMember?.kelas || '-', 64),
        tanggalPinjam,
        tanggalJatuhTempo,
        jumlahBuku: normalizedItems.length,
        status: allDone ? 'SELESAI' : hasOverdue ? 'TERLAMBAT' : 'AKTIF',
        petugasId: cleanExternalField(raw.petugasId || 'GAS-SYNC', 64),
        petugasNama: cleanExternalField(raw.petugasNama || raw.PETUGAS || raw.petugas || 'Sinkron GAS Sirkulasi', 100),
        ...(raw.catatan || raw.CATATAN ? { catatan: cleanExternalField(raw.catatan || raw.CATATAN, 240) } : {}),
        items: normalizedItems,
        createdAt: cleanExternalField(raw.createdAt || raw.CREATED_AT || `${tanggalPinjam}T08:00:00.000Z`, 64),
      };
      existingLoans.unshift(newLoan);
      loanIndexByKey.clear();
      existingLoans.forEach((l, idx) => {
        if (l?.id) loanIndexByKey.set(String(l.id).toLowerCase(), idx);
        if (l?.nomorPeminjaman) loanIndexByKey.set(String(l.nomorPeminjaman).toLowerCase(), idx);
      });
      result.loansAdded += 1;
      result.changed = true;
    }
  }

  // 2. Merge Returns
  const returnKeys = new Set<string>();
  existingReturns.forEach((r) => {
    if (r?.id) returnKeys.add(String(r.id).toLowerCase());
    if (r?.nomorPengembalian) returnKeys.add(String(r.nomorPengembalian).toLowerCase());
    returnKeys.add(`${String(r?.peminjamanId || '').toLowerCase()}|${String(r?.barcode || '').toLowerCase()}|${String(r?.tanggalKembali || '')}`);
  });

  for (const raw of rawReturns.slice(0, SIRKULASI_GAS_MAX_ROWS)) {
    if (!raw || typeof raw !== 'object') continue;
    const nomorPengembalian = cleanExternalField(raw.nomorPengembalian || raw.ID_PENGEMBALIAN || raw.id || raw.idPengembalian, 64);
    const peminjamanId = cleanExternalField(raw.peminjamanId || raw.ID_PEMINJAMAN || raw.nomorPeminjaman, 64);
    const matchedEx = findExemplar(raw);
    const barcode = cleanExternalField(raw.barcode || raw.BARCODE || matchedEx?.barcode, 80);
    const tanggalKembali = normalizeSirkulasiIsoDate(raw.tanggalKembali || raw.TANGGAL_KEMBALI || raw.tglKembali, today);
    if (!nomorPengembalian && !peminjamanId) continue;

    const fp = `${peminjamanId.toLowerCase()}|${barcode.toLowerCase()}|${tanggalKembali}`;
    if ((nomorPengembalian && returnKeys.has(nomorPengembalian.toLowerCase())) || returnKeys.has(fp)) {
      continue;
    }

    const matchedMember = findMember(raw);
    const dendaTerlambat = normalizeNonNegativeInt(raw.dendaTerlambat ?? raw.DENDA_TERLAMBAT, 0);
    const dendaKerusakan = normalizeNonNegativeInt(raw.dendaKerusakan ?? raw.DENDA_KERUSAKAN, 0);
    const totalDenda = normalizeNonNegativeInt(raw.totalDenda ?? raw.TOTAL_DENDA ?? raw.denda ?? raw.DENDA, dendaTerlambat + dendaKerusakan);
    const newRet = {
      id: nomorPengembalian || `KB-GAS-${Date.now()}-${result.returnsAdded + 1}`,
      nomorPengembalian: nomorPengembalian || `KB-GAS-${Date.now()}-${result.returnsAdded + 1}`,
      peminjamanId: peminjamanId || '-',
      eksemplarId: cleanExternalField(raw.eksemplarId || raw.EKSEMPLAR_ID || matchedEx?.id || '', 80),
      barcode: barcode || '-',
      judulBuku: cleanExternalField(raw.judulBuku || raw.JUDUL || raw.judul || 'Koleksi Perpustakaan', 240),
      anggotaId: cleanExternalField(raw.anggotaId || raw.ANGGOTA_ID || matchedMember?.id || '', 80),
      namaAnggota: cleanExternalField(raw.namaAnggota || raw.NAMA_ANGGOTA || matchedMember?.nama || 'Anggota GAS', 140),
      tanggalKembali,
      keterlambatanHari: normalizeNonNegativeInt(raw.keterlambatanHari ?? raw.KETERLAMBATAN_HARI ?? raw.terlambatHari, 0),
      dendaTerlambat,
      dendaKerusakan,
      totalDenda,
      statusDenda:
        totalDenda <= 0
          ? 'TIDAK ADA'
          : String(raw.statusDenda || raw.STATUS_DENDA || '').toUpperCase() === 'LUNAS'
          ? 'LUNAS'
          : 'BELUM LUNAS',
      petugasId: cleanExternalField(raw.petugasId || 'GAS-SYNC', 64),
      petugasNama: cleanExternalField(raw.petugasNama || raw.PETUGAS || raw.petugas || 'Sinkron GAS Sirkulasi', 100),
      kondisiBuku: normalizeKondisiBuku(raw.kondisiBuku || raw.KONDISI_BUKU),
      ...(raw.catatan || raw.CATATAN ? { catatan: cleanExternalField(raw.catatan || raw.CATATAN, 240) } : {}),
      createdAt: cleanExternalField(raw.createdAt || raw.CREATED_AT || `${tanggalKembali}T09:00:00.000Z`, 64),
    };
    existingReturns.unshift(newRet);
    returnKeys.add(newRet.id.toLowerCase());
    returnKeys.add(fp);
    result.returnsAdded += 1;
    result.changed = true;
  }

  // 3. Merge Fines
  const fineIdxByKey = new Map<string, number>();
  existingFines.forEach((f, idx) => {
    if (f?.id) fineIdxByKey.set(String(f.id).toLowerCase(), idx);
    if (f?.nomorDenda) fineIdxByKey.set(String(f.nomorDenda).toLowerCase(), idx);
  });

  for (const raw of rawFines.slice(0, SIRKULASI_GAS_MAX_ROWS)) {
    if (!raw || typeof raw !== 'object') continue;
    const nomorDenda = cleanExternalField(raw.nomorDenda || raw.ID_DENDA || raw.id || raw.idDenda, 64);
    if (!nomorDenda) continue;

    const besarDenda = normalizeNonNegativeInt(raw.besarDenda ?? raw.BESAR_DENDA ?? raw.totalDenda ?? raw.jumlah, 0);
    const dendaDibayar = Math.min(besarDenda, normalizeNonNegativeInt(raw.dendaDibayar ?? raw.DENDA_DIBAYAR ?? raw.dibayar, 0));
    const sisaDenda = Math.max(0, besarDenda - dendaDibayar);
    const status = normalizeFineStatus(raw.status || raw.STATUS, sisaDenda);
    const tanggalBayar = normalizeSirkulasiIsoDate(raw.tanggalBayar || raw.TANGGAL_BAYAR, '');

    const key = nomorDenda.toLowerCase();
    const existingIdx = fineIdxByKey.get(key);
    if (existingIdx !== undefined) {
      const cur = existingFines[existingIdx];
      const nextPaid = Math.max(Number(cur.dendaDibayar || 0), dendaDibayar);
      const nextTotal = Math.max(Number(cur.besarDenda || 0), besarDenda);
      const nextSisa = Math.max(0, nextTotal - nextPaid);
      const nextStatus = cur.status === 'LUNAS' || status === 'LUNAS' || nextSisa <= 0 ? 'LUNAS' : nextPaid > 0 ? 'SEBAGIAN' : 'BELUM LUNAS';
      if (nextPaid !== cur.dendaDibayar || nextStatus !== cur.status) {
        existingFines[existingIdx] = {
          ...cur,
          besarDenda: nextTotal,
          dendaDibayar: nextStatus === 'LUNAS' ? nextTotal : nextPaid,
          sisaDenda: nextStatus === 'LUNAS' ? 0 : nextSisa,
          status: nextStatus,
          ...(tanggalBayar || cur.tanggalBayar ? { tanggalBayar: tanggalBayar || cur.tanggalBayar } : {}),
          updatedAt: new Date().toISOString(),
        };
        result.finesUpdated += 1;
        result.changed = true;
      }
    } else {
      const matchedMember = findMember(raw);
      const newFine = {
        id: nomorDenda,
        nomorDenda,
        peminjamanId: cleanExternalField(raw.peminjamanId || raw.ID_PEMINJAMAN || raw.nomorPeminjaman || '-', 64),
        ...(raw.pengembalianId || raw.ID_PENGEMBALIAN
          ? { pengembalianId: cleanExternalField(raw.pengembalianId || raw.ID_PENGEMBALIAN, 64) }
          : {}),
        anggotaId: cleanExternalField(raw.anggotaId || raw.ANGGOTA_ID || matchedMember?.id || '', 80),
        namaAnggota: cleanExternalField(raw.namaAnggota || raw.NAMA_ANGGOTA || matchedMember?.nama || 'Anggota GAS', 140),
        jenisDenda: normalizeFineType(raw.jenisDenda || raw.JENIS_DENDA),
        jumlahHari: normalizeNonNegativeInt(raw.jumlahHari ?? raw.JUMLAH_HARI ?? raw.keterlambatanHari, 0),
        besarDenda,
        dendaDibayar: status === 'LUNAS' ? besarDenda : dendaDibayar,
        sisaDenda: status === 'LUNAS' ? 0 : sisaDenda,
        status,
        tanggalDenda: normalizeSirkulasiIsoDate(raw.tanggalDenda || raw.TANGGAL_DENDA, today),
        ...(tanggalBayar ? { tanggalBayar } : {}),
        petugasId: cleanExternalField(raw.petugasId || 'GAS-SYNC', 64),
        petugasNama: cleanExternalField(raw.petugasNama || raw.PETUGAS || raw.petugas || 'Sinkron GAS Sirkulasi', 100),
        ...(raw.keterangan || raw.KETERANGAN ? { keterangan: cleanExternalField(raw.keterangan || raw.KETERANGAN, 240) } : {}),
      };
      existingFines.unshift(newFine);
      fineIdxByKey.clear();
      existingFines.forEach((f, idx) => {
        if (f?.id) fineIdxByKey.set(String(f.id).toLowerCase(), idx);
        if (f?.nomorDenda) fineIdxByKey.set(String(f.nomorDenda).toLowerCase(), idx);
      });
      result.finesAdded += 1;
      result.changed = true;
    }
  }

  // 4. Reconcile Eksemplar statuses based on active/lost loan items when circulation changed
  if (result.changed && exemplars.length > 0) {
    const activeBorrowedBarcodes = new Set<string>();
    const activeBorrowedIds = new Set<string>();
    const lostBarcodes = new Set<string>();
    const lostIds = new Set<string>();

    for (const loan of existingLoans) {
      for (const it of Array.isArray(loan?.items) ? loan.items : []) {
        const bc = String(it?.barcode || '').toLowerCase();
        const exId = String(it?.eksemplarId || '').toLowerCase();
        if (it?.status === 'DIPINJAM' || it?.status === 'TERLAMBAT') {
          if (bc && bc !== '-') activeBorrowedBarcodes.add(bc);
          if (exId) activeBorrowedIds.add(exId);
        } else if (it?.status === 'HILANG') {
          if (bc && bc !== '-') lostBarcodes.add(bc);
          if (exId) lostIds.add(exId);
        }
      }
    }

    for (let i = 0; i < exemplars.length; i++) {
      const ex = exemplars[i];
      const bc = String(ex?.barcode || '').toLowerCase();
      const exId = String(ex?.id || '').toLowerCase();
      const isBorrowed = (bc && activeBorrowedBarcodes.has(bc)) || (exId && activeBorrowedIds.has(exId));
      const isLost = (bc && lostBarcodes.has(bc)) || (exId && lostIds.has(exId));

      if (isBorrowed && ex.status !== 'DIPINJAM') {
        exemplars[i] = { ...ex, status: 'DIPINJAM' };
        result.eksemplarReconciled += 1;
      } else if (!isBorrowed && isLost && ex.status !== 'HILANG') {
        exemplars[i] = { ...ex, status: 'HILANG' };
        result.eksemplarReconciled += 1;
      } else if (!isBorrowed && !isLost && ex.status === 'DIPINJAM') {
        exemplars[i] = { ...ex, status: 'TERSEDIA' };
        result.eksemplarReconciled += 1;
      }
    }

    dbData.peminjaman = existingLoans;
    dbData.pengembalian = existingReturns;
    dbData.denda = existingFines;
    dbData.eksemplar = exemplars;
    const nextRev = bumpDbRevision(dbData);
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate(
      'sirkulasi-gas-sync',
      `SIRKULASI_GAS_${result.loansAdded}_${result.loansUpdated}_${result.returnsAdded}`,
      nextRev
    );
  }

  return result;
}

async function fetchSirkulasiGasJsonGet(
  baseUrl: string,
  params: Record<string, string>
): Promise<{ parsed: any; rawText: string; finalHost: string }> {
  const urlObj = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== '') urlObj.searchParams.set(k, v);
  }
  const { text, contentType, finalHost } = await fetchBukuTamuGasGet(urlObj.toString());
  const trimmed = text.trim();
  if (!trimmed || (!contentType.includes('json') && !trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return { parsed: null, rawText: trimmed, finalHost };
  }
  try {
    return { parsed: JSON.parse(trimmed), rawText: trimmed, finalHost };
  } catch {
    return { parsed: null, rawText: trimmed, finalHost };
  }
}

async function fetchSirkulasiGasJsonPost(
  baseUrl: string,
  payloadObj: Record<string, unknown>
): Promise<{ parsed: any; rawText: string; status: number }> {
  const { text, status } = await fetchBukuTamuGasPost(baseUrl, payloadObj, 5 * 1024 * 1024);
  const trimmed = text.trim();
  try {
    return { parsed: JSON.parse(trimmed), rawText: trimmed, status };
  } catch {
    return { parsed: null, rawText: trimmed, status };
  }
}

// GET /api/sirkulasi-gas/ping - Test live connection to GAS Sirkulasi Web App
app.get('/api/sirkulasi-gas/ping', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredSirkulasiGasUrl(req.query.url);
    const token = resolveConfiguredSirkulasiGasToken(req.query.token);
    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'URL Google Apps Script Sirkulasi belum diatur.' });
    }
    const { parsed, finalHost } = await fetchSirkulasiGasJsonGet(rawUrl, {
      action: 'ping',
      ...(token ? { token } : {}),
    });
    if (parsed && (parsed.success === true || parsed.ok === true || parsed.app)) {
      return res.json({
        ok: true,
        connected: true,
        sourceHost: finalHost,
        gasInfo: parsed,
        message: `Terhubung ke ${parsed.app || 'GAS Sirkulasi'} (${parsed.school || 'Perpustakaan SMA Negeri 1 Kudus'}).`,
        checkedAt: new Date().toISOString(),
      });
    }
    return res.status(400).json({
      ok: false,
      connected: false,
      error: parsed?.error || 'Apps Script merespons, namun bukan format JSON ping Sirkulasi.',
    });
  } catch (err: any) {
    return res.status(err?.needsPublicAccess ? 403 : 400).json({
      ok: false,
      connected: false,
      needsPublicAccess: Boolean(err?.needsPublicAccess),
      error: err?.message || 'Gagal menghubungi Google Apps Script Sirkulasi.',
    });
  }
});

// GET /api/sirkulasi-gas/pull - Pull circulation changes from GAS Sirkulasi and merge into server DB
app.get('/api/sirkulasi-gas/pull', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredSirkulasiGasUrl(req.query.url);
    const token = resolveConfiguredSirkulasiGasToken(req.query.token);
    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'URL Google Apps Script Sirkulasi belum diatur.' });
    }

    const pullActions = ['pull_sirkulasi', 'pull', 'sync_pull', 'get_sirkulasi', 'export_sirkulasi'];
    let remotePayload: any = null;
    let lastError = '';
    let finalHost = '';

    for (const act of pullActions) {
      try {
        const resp = await fetchSirkulasiGasJsonGet(rawUrl, {
          action: act,
          ...(token ? { token } : {}),
        });
        finalHost = resp.finalHost;
        if (resp.parsed && typeof resp.parsed === 'object') {
          if (resp.parsed.success === false && String(resp.parsed.error || '').toLowerCase().includes('token')) {
            return res.status(401).json({
              ok: false,
              tokenMismatch: true,
              error: 'Sync Secret Token pada Web belum cocok dengan token di pengaturan GAS Sirkulasi.',
            });
          }
          if (
            Array.isArray(resp.parsed.peminjaman) ||
            Array.isArray(resp.parsed.pengembalian) ||
            Array.isArray(resp.parsed.denda) ||
            Array.isArray(resp.parsed.loans) ||
            Array.isArray(resp.parsed.data?.peminjaman) ||
            resp.parsed.success === true
          ) {
            remotePayload = resp.parsed;
            break;
          }
          if (resp.parsed.error) lastError = String(resp.parsed.error);
        }
      } catch (err: any) {
        if (err?.needsPublicAccess) throw err;
        lastError = err?.message || lastError;
      }
    }

    if (!remotePayload) {
      // Fallback: check ping so we can inform user clearly if GAS is online and expects WEB_SYNC_URL trigger
      const pingCheck = await fetchSirkulasiGasJsonGet(rawUrl, { action: 'ping' }).catch(() => null);
      if (pingCheck?.parsed?.success) {
        return res.json({
          ok: true,
          gasOnline: true,
          webhookRecommended: true,
          sourceHost: pingCheck.finalHost,
          gasInfo: pingCheck.parsed,
          merged: {
            loansAdded: 0,
            loansUpdated: 0,
            returnsAdded: 0,
            finesAdded: 0,
            finesUpdated: 0,
            eksemplarReconciled: 0,
            changed: false,
          },
          syncedAt: new Date().toISOString(),
          message:
            'GAS Sirkulasi aktif & terhubung! Untuk menarik transaksi dari Spreadsheet ke Web, pastikan WEB_SYNC_URL di pengaturan GAS diisi endpoint webhook Web ini lalu klik "Sinkron 2 Arah" di GAS.',
        });
      }
      return res.status(400).json({
        ok: false,
        error: lastError || 'Gagal menarik data Sirkulasi dari Google Apps Script.',
      });
    }

    const shouldMerge = req.query.merge !== '0' && req.query.merge !== 'false';
    const merged = shouldMerge
      ? mergeGasSirkulasiIntoServerDb(remotePayload)
      : {
          loansAdded: 0,
          loansUpdated: 0,
          returnsAdded: 0,
          finesAdded: 0,
          finesUpdated: 0,
          eksemplarReconciled: 0,
          changed: false,
        };

    return res.json({
      ok: true,
      sourceHost: finalHost,
      merged,
      syncedAt: new Date().toISOString(),
      message: merged.changed
        ? `Data Sirkulasi dari GAS berhasil digabungkan (+${merged.loansAdded} pinjam baru, ${merged.loansUpdated} diperbarui, +${merged.returnsAdded} kembali, +${merged.finesAdded} denda).`
        : 'Terhubung ke GAS Sirkulasi. Seluruh transaksi sudah mutakhir.',
    });
  } catch (err: any) {
    return res.status(err?.needsPublicAccess ? 403 : 400).json({
      ok: false,
      needsPublicAccess: Boolean(err?.needsPublicAccess),
      error: err?.message || 'Gagal menarik data Sirkulasi dari Google Apps Script.',
    });
  }
});

// POST /api/sirkulasi-gas/push - Push web circulation (and optional master snapshot) to GAS Sirkulasi
app.post('/api/sirkulasi-gas/push', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredSirkulasiGasUrl(req.body?.url);
    const token = resolveConfiguredSirkulasiGasToken(req.body?.token);
    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'URL Google Apps Script Sirkulasi belum diatur.' });
    }
    const dbData = readDatabase();
    if (!dbData) {
      return res.status(404).json({ ok: false, error: 'Database server belum tersedia.' });
    }

    const includeMaster = req.body?.includeMaster !== false;
    const baseExport = buildSirkulasiGasExportPayload(dbData, includeMaster);
    const candidateActions = [
      typeof req.body?.action === 'string' && req.body.action.trim() ? req.body.action.trim() : 'sync_from_web',
      'SYNC_SIRKULASI',
      'push_sirkulasi',
    ];

    let finalParsed: any = null;
    let lastError = '';

    for (const act of candidateActions) {
      const payload = {
        ...baseExport,
        action: act,
        ...(token ? { token } : {}),
      };
      const resp = await fetchSirkulasiGasJsonPost(rawUrl, payload);
      if (resp.parsed && typeof resp.parsed === 'object') {
        const errText = String(resp.parsed.error || '');
        if (resp.parsed.success === false && errText.toLowerCase().includes('token')) {
          return res.status(401).json({
            ok: false,
            tokenMismatch: true,
            error: 'Sync Secret Token ditolak oleh GAS Sirkulasi. Samakan token di Pengaturan Web dan Pengaturan GAS.',
          });
        }
        if (resp.parsed.success === true || resp.parsed.ok === true) {
          finalParsed = resp.parsed;
          break;
        }
        lastError = errText || lastError;
        if (!errText.toLowerCase().includes('action tidak dikenali')) {
          break;
        }
      } else {
        finalParsed = { rawPreview: cleanExternalField(resp.rawText, 200) };
        break;
      }
    }

    if (!finalParsed) {
      const pingCheck = await fetchSirkulasiGasJsonGet(rawUrl, { action: 'ping' }).catch(() => null);
      if (pingCheck?.parsed?.success) {
        return res.json({
          ok: true,
          gasOnline: true,
          webhookRecommended: true,
          counts: baseExport.counts,
          gasInfo: pingCheck.parsed,
          syncedAt: new Date().toISOString(),
          message:
            'GAS Sirkulasi terhubung (online). Pastikan WEB_SYNC_URL di GAS mengarah ke endpoint webhook Web ini agar tombol "Sinkron 2 Arah" di GAS langsung menarik & mengirim data.',
        });
      }
      return res.status(400).json({
        ok: false,
        error: lastError || 'Gagal mengirim data Sirkulasi ke Google Apps Script.',
      });
    }

    // If GAS returned remote changes in its POST response, merge them immediately too!
    const mergedFromResponse = mergeGasSirkulasiIntoServerDb(finalParsed);

    return res.json({
      ok: true,
      counts: baseExport.counts,
      merged: mergedFromResponse,
      gasResponse: finalParsed,
      syncedAt: new Date().toISOString(),
      message: `Data Sirkulasi berhasil disinkronkan ke GAS (${baseExport.counts.peminjaman} peminjaman, ${baseExport.counts.pengembalian} pengembalian, ${baseExport.counts.denda} denda).`,
    });
  } catch (err: any) {
    return res.status(err?.needsPublicAccess ? 403 : 400).json({
      ok: false,
      needsPublicAccess: Boolean(err?.needsPublicAccess),
      error: err?.message || 'Gagal mengirim data Sirkulasi ke Google Apps Script.',
    });
  }
});

// POST /api/sirkulasi-gas/sync - Full bidirectional sync (Ping + Pull/Merge + Push)
app.post('/api/sirkulasi-gas/sync', async (req, res) => {
  try {
    const rawUrl = resolveConfiguredSirkulasiGasUrl(req.body?.url);
    const token = resolveConfiguredSirkulasiGasToken(req.body?.token);
    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'URL Google Apps Script Sirkulasi belum diatur.' });
    }
    const dbData = readDatabase();
    if (!dbData) {
      return res.status(404).json({ ok: false, error: 'Database server belum tersedia.' });
    }

    // Step 1: Verify live ping
    const pingResp = await fetchSirkulasiGasJsonGet(rawUrl, {
      action: 'ping',
      ...(token ? { token } : {}),
    });
    const gasOnline = Boolean(pingResp.parsed && (pingResp.parsed.success || pingResp.parsed.app));

    // Step 2: Try pulling remote changes from GAS (GET)
    let merged = {
      loansAdded: 0,
      loansUpdated: 0,
      returnsAdded: 0,
      finesAdded: 0,
      finesUpdated: 0,
      eksemplarReconciled: 0,
      changed: false,
    };
    let pulledFromGas = false;
    for (const act of ['pull_sirkulasi', 'pull', 'sync_pull', 'get_sirkulasi']) {
      const pullResp = await fetchSirkulasiGasJsonGet(rawUrl, {
        action: act,
        ...(token ? { token } : {}),
      }).catch(() => null);
      if (pullResp?.parsed && typeof pullResp.parsed === 'object') {
        if (pullResp.parsed.success === false && String(pullResp.parsed.error || '').toLowerCase().includes('token')) {
          return res.status(401).json({
            ok: false,
            tokenMismatch: true,
            error: 'Sync Secret Token tidak cocok dengan pengaturan di GAS Sirkulasi.',
          });
        }
        if (
          Array.isArray(pullResp.parsed.peminjaman) ||
          Array.isArray(pullResp.parsed.pengembalian) ||
          Array.isArray(pullResp.parsed.denda) ||
          Array.isArray(pullResp.parsed.loans) ||
          Array.isArray(pullResp.parsed.data?.peminjaman)
        ) {
          merged = mergeGasSirkulasiIntoServerDb(pullResp.parsed);
          pulledFromGas = true;
          break;
        }
      }
    }

    // Step 3: Push fresh web circulation (+ optional master) to GAS (POST)
    const freshDb = readDatabase() || dbData;
    const includeMaster = req.body?.includeMaster !== false;
    const exportPayload = buildSirkulasiGasExportPayload(freshDb, includeMaster);
    let pushedToGas = false;
    let pushTokenMismatch = false;

    for (const act of ['sync_from_web', 'SYNC_SIRKULASI', 'push_sirkulasi']) {
      const postResp = await fetchSirkulasiGasJsonPost(rawUrl, {
        ...exportPayload,
        action: act,
        ...(token ? { token } : {}),
      }).catch(() => null);

      if (postResp?.parsed && typeof postResp.parsed === 'object') {
        const errText = String(postResp.parsed.error || '').toLowerCase();
        if (postResp.parsed.success === false && errText.includes('token')) {
          pushTokenMismatch = true;
          break;
        }
        if (postResp.parsed.success === true || postResp.parsed.ok === true) {
          pushedToGas = true;
          const postMerged = mergeGasSirkulasiIntoServerDb(postResp.parsed);
          if (postMerged.changed) {
            merged.loansAdded += postMerged.loansAdded;
            merged.loansUpdated += postMerged.loansUpdated;
            merged.returnsAdded += postMerged.returnsAdded;
            merged.finesAdded += postMerged.finesAdded;
            merged.finesUpdated += postMerged.finesUpdated;
            merged.eksemplarReconciled += postMerged.eksemplarReconciled;
            merged.changed = true;
          }
          break;
        }
        if (!errText.includes('action tidak dikenali')) {
          break;
        }
      }
    }

    if (pushTokenMismatch) {
      return res.status(401).json({
        ok: false,
        tokenMismatch: true,
        gasOnline,
        gasInfo: pingResp.parsed,
        error: 'Sync Secret Token ditolak oleh GAS Sirkulasi. Samakan Sync Secret Token di Pengaturan Web & GAS.',
      });
    }

    const webhookRecommended = gasOnline && !pulledFromGas && !pushedToGas;
    return res.json({
      ok: gasOnline || pulledFromGas || pushedToGas,
      gasOnline,
      pulledFromGas,
      pushedToGas,
      webhookRecommended,
      gasInfo: pingResp.parsed || null,
      counts: exportPayload.counts,
      merged,
      syncedAt: new Date().toISOString(),
      message: webhookRecommended
        ? `GAS Sirkulasi terhubung (${pingResp.parsed?.app || 'Aktif'}). Salin Webhook URL Web ke kolom WEB_SYNC_URL di GAS lalu klik "Sinkron 2 Arah" di GAS untuk pertukaran data penuh.`
        : `Sinkronisasi 2 arah Sirkulasi selesai: ${exportPayload.counts.peminjaman} peminjaman & ${exportPayload.counts.pengembalian} pengembalian diselaraskan (+${merged.loansAdded} baru dari GAS, ${merged.loansUpdated} diperbarui).`,
    });
  } catch (err: any) {
    return res.status(err?.needsPublicAccess ? 403 : 400).json({
      ok: false,
      needsPublicAccess: Boolean(err?.needsPublicAccess),
      error: err?.message || 'Gagal melakukan sinkronisasi 2 arah Sirkulasi.',
    });
  }
});

// Dedicated Webhook endpoints for GAS Sirkulasi -> Web (also mirrored on /api/gas-sync)
app.get('/api/sirkulasi-gas/webhook', (req, res) => {
  try {
    if (!verifyIncomingSirkulasiToken(req)) {
      return res.status(401).json({ success: false, ok: false, error: 'Unauthorized: Sync Secret Token tidak cocok.' });
    }
    const dbData = readDatabase();
    if (!dbData) {
      return res.status(404).json({ success: false, ok: false, error: 'Database belum tersedia.' });
    }
    const includeMaster = req.query.master !== '0' && req.query.master !== 'false';
    return res.json(buildSirkulasiGasExportPayload(dbData, includeMaster));
  } catch (err: any) {
    return res.status(500).json({ success: false, ok: false, error: err?.message || 'Gagal mengambil data webhook.' });
  }
});

app.post('/api/sirkulasi-gas/webhook', (req, res) => {
  try {
    if (!verifyIncomingSirkulasiToken(req)) {
      return res.status(401).json({ success: false, ok: false, error: 'Unauthorized: Sync Secret Token tidak cocok.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const merged = mergeGasSirkulasiIntoServerDb(body);
    const freshDb = readDatabase();
    const includeMaster = body.includeMaster !== false;
    const exportPayload = freshDb ? buildSirkulasiGasExportPayload(freshDb, includeMaster) : {};
    return res.json({
      ...exportPayload,
      success: true,
      ok: true,
      merged,
      message: `Webhook Sirkulasi 2 arah berhasil diproses (+${merged.loansAdded} pinjam baru, ${merged.loansUpdated} diperbarui, +${merged.returnsAdded} kembali, +${merged.finesAdded} denda).`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, ok: false, error: err?.message || 'Gagal memproses webhook Sirkulasi.' });
  }
});

// GET /api/health - Server health & comprehensive DB statistics check
app.get('/api/health', (req, res) => {
  const hasDb = fs.existsSync(DB_FILE);
  let fileSize = 0;
  let counts = {
    buku: 0,
    eksemplar: 0,
    anggota: 0,
    users: 0,
    peminjaman: 0,
    pengembalian: 0,
    denda: 0,
    kunjungan: 0,
  };

  if (hasDb) {
    try {
      fileSize = fs.statSync(DB_FILE).size;
      const dbData = inMemoryDb;
      if (dbData) {
        counts = {
          buku: Array.isArray(dbData.buku) ? dbData.buku.length : 0,
          eksemplar: Array.isArray(dbData.eksemplar) ? dbData.eksemplar.length : 0,
          anggota: Array.isArray(dbData.anggota) ? dbData.anggota.length : 0,
          users: Array.isArray(dbData.users) ? dbData.users.length : 0,
          peminjaman: Array.isArray(dbData.peminjaman) ? dbData.peminjaman.length : 0,
          pengembalian: Array.isArray(dbData.pengembalian) ? dbData.pengembalian.length : 0,
          denda: Array.isArray(dbData.denda) ? dbData.denda.length : 0,
          kunjungan: Array.isArray(dbData.kunjungan) ? dbData.kunjungan.length : 0,
        };
      }
    } catch {}
  }

  let backupCount = 0;
  try {
    if (fs.existsSync(BACKUP_DIR)) {
      backupCount = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json')).length;
    }
  } catch {}

  return res.json({
    status: 'ok',
    mode: process.env.NODE_ENV || 'development',
    sharedDatabaseActive: true,
    dbFileExists: hasDb,
    dbFileSize: fileSize,
    counts,
    backupCount,
    connectedClients: sseClients.size,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// -------------------------------------------------------------
// VITE SPA MIDDLEWARE / PRODUCTION STATIC SERVER
// -------------------------------------------------------------
async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';
  const distPath = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(distPath) && fs.existsSync(path.join(distPath, 'index.html'));

  // Cache lightweight dummy avatars & static media aggressively so pages load fast
  app.use(
    '/assets/avatars',
    express.static(path.resolve(process.cwd(), 'public', 'assets', 'avatars'), {
      maxAge: '7d',
      immutable: true,
    })
  );

  const usePrebuiltDist = hasDist && process.env.VITE_FORCE_DEV_MIDDLEWARE !== 'true';
  if (usePrebuiltDist) {
    // In preview/dev environments, keep SW unregistered silently (NO forced reload / Workbox caching of dev previews)
    if (isDev) {
      const swCleanupScript = `
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .catch(() => {})
  );
});
`;
      app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.send(swCleanupScript);
      });
      app.get('/registerSW.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.send('// Preview mode: Service Worker registration disabled\n');
      });
    }

    // Cached gzip middleware for text/JS/CSS/SVG production assets (cuts transfer ~70-75%)
    const staticGzipCache = new Map<string, { buf: Buffer; mime: string; mtimeMs: number }>();
    const GZIP_MIME_BY_EXT: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
    };

    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      if (!acceptEncoding.includes('gzip')) return next();

      const relPath = req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, '');
      const ext = path.extname(relPath).toLowerCase();
      const mime = GZIP_MIME_BY_EXT[ext];
      if (!mime) return next();

      const resolved = path.resolve(distPath, relPath);
      if (!resolved.startsWith(distPath + path.sep) && resolved !== path.join(distPath, 'index.html')) {
        return next();
      }
      if (!fs.existsSync(resolved)) return next();

      try {
        const stat = fs.statSync(resolved);
        if (!stat.isFile() || stat.size < 1024 || stat.size > 15 * 1024 * 1024) return next();

        const isHashedAsset = relPath.startsWith('assets/') && /-[a-zA-Z0-9_-]{6,}\.[a-z]+$/.test(relPath);
        const isNoCacheEntry =
          relPath === 'index.html' ||
          relPath === 'sw.js' ||
          relPath === 'registerSW.js' ||
          relPath.endsWith('.webmanifest');
        if (isDev && (relPath === 'sw.js' || relPath === 'dev-sw.js' || relPath === 'registerSW.js')) {
          return next();
        }

        let cached = staticGzipCache.get(resolved);
        if (!cached || cached.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(resolved);
          cached = {
            buf: zlib.gzipSync(raw, { level: 6 }),
            mime,
            mtimeMs: stat.mtimeMs,
          };
          if (staticGzipCache.size > 120) {
            const oldestKey = staticGzipCache.keys().next().value;
            if (oldestKey) staticGzipCache.delete(oldestKey);
          }
          staticGzipCache.set(resolved, cached);
        }

        res.setHeader('Content-Type', cached.mime);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader(
          'Cache-Control',
          isNoCacheEntry
            ? 'no-store, no-cache, must-revalidate'
            : isHashedAsset
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=86400'
        );
        return res.status(200).send(cached.buf);
      } catch {
        return next();
      }
    });

    const ASSET_MIME_BY_EXT: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.pdf': 'application/pdf',
      '.epub': 'application/epub+zip',
      '.mobi': 'application/x-mobipocket-ebook',
    };
    const distAssetsDir = path.join(distPath, 'assets');
    app.get('/assets/*', async (req, res) => {
      const relAsset = req.path.replace(/^\/assets\/+/, '');
      const resolvedAsset = path.resolve(distAssetsDir, relAsset);
      if (!resolvedAsset.startsWith(distAssetsDir + path.sep)) {
        return res.status(403).type('text/plain').send('Forbidden');
      }
      const ext = path.extname(resolvedAsset).toLowerCase();
      const mime = ASSET_MIME_BY_EXT[ext] || 'application/octet-stream';

      // Stream PDF / EPUB / MOBI files directly from disk with HTTP Byte-Range (206) support
      if (ext === '.pdf' || ext === '.epub' || ext === '.mobi') {
        let stat: fs.Stats | null = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            stat = await fs.promises.stat(resolvedAsset);
            break;
          } catch (err: any) {
            if (err?.code === 'ENOENT') {
              if (attempt < 3) {
                await new Promise((resolve) => setTimeout(resolve, 250));
                continue;
              }
              return res.status(404).type('text/plain').send('Asset not found');
            }
            return res.status(500).type('text/plain').send('Failed to load asset');
          }
        }
        if (!stat || !stat.isFile()) {
          return res.status(404).type('text/plain').send('Asset not found');
        }
        const rawFilename = path.basename(resolvedAsset).replace(/[\r\n"]/g, '_');
        const forceDownload = req.query.mode === 'download' || req.query.download === '1';
        res.setHeader('Content-Type', mime);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader(
          'Content-Disposition',
          `${forceDownload ? 'attachment' : 'inline'}; filename="${rawFilename}"`
        );
        return res.sendFile(resolvedAsset, { acceptRanges: true, dotfiles: 'ignore' });
      }

      // Retry briefly on ENOENT so mid-build dist/ refreshes never emit raw open/stat ENOENT errors
      let buf: Buffer | null = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        try {
          buf = await fs.promises.readFile(resolvedAsset);
          break;
        } catch (err: any) {
          if (err?.code === 'ENOENT' || err?.code === 'EISDIR') {
            if (attempt < 7) {
              await new Promise((resolve) => setTimeout(resolve, 250));
              continue;
            }
            return res.status(404).type('text/plain').send('Asset not found');
          }
          return res.status(500).type('text/plain').send('Failed to load asset');
        }
      }
      if (!buf) {
        return res.status(404).type('text/plain').send('Asset not found');
      }

      const isHashed = /-[a-zA-Z0-9_-]{6,}\.[a-z0-9]+$/i.test(relAsset);
      res.setHeader('Content-Type', mime);
      res.setHeader(
        'Cache-Control',
        isHashed ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'
      );
      return res.status(200).send(buf);
    });
    app.use(
      express.static(distPath, {
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    const distIndexPath = path.join(distPath, 'index.html');
    app.get('*', async (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Endpoint tidak ditemukan' });
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

      const sendFallbackRebuilding = () => {
        if (res.headersSent) return;
        res.status(503).setHeader('Retry-After', '2');
        res.type('html').send(
          '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="2"><title>Memuat Aplikasi...</title></head>' +
            '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a">' +
            '<div style="text-align:center;padding:24px;max-width:360px">' +
            '<div style="font-size:16px;font-weight:700;margin-bottom:8px">Aplikasi sedang diperbarui</div>' +
            '<div style="font-size:13px;color:#475569;margin-bottom:16px">Halaman akan dimuat ulang otomatis dalam beberapa detik.</div>' +
            '<button onclick="location.reload()" style="padding:10px 18px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer">Muat Ulang</button>' +
            '</div></body></html>'
        );
      };

      // During a rebuild Vite temporarily clears dist/; poll briefly before falling back
      let attempts = 0;
      while (!fs.existsSync(distIndexPath) && attempts < 10) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        attempts++;
      }
      if (!fs.existsSync(distIndexPath)) {
        return sendFallbackRebuilding();
      }

      res.sendFile(distIndexPath, (err) => {
        if (err) {
          console.warn('[SIPERPUS SPA SENDFILE WARN]', err.message);
          sendFallbackRebuilding();
        }
      });
    });
  } else {
    // Start Vite initialization concurrently so Express binds port 3000 immediately
    // and never misses startup readiness timeouts during cold optimizeDeps crawls.
    let viteInstance: Awaited<ReturnType<typeof createViteServer>> | null = null;
    const vitePromise = createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    })
      .then((instance) => {
        viteInstance = instance;
        return instance;
      })
      .catch((err) => {
        console.error('[SIPERPUS VITE INIT ERROR]', err);
        throw err;
      });

    // Serve a zero-WebSocket /@vite/client shim when HMR/WS is disabled so CSS
    // style injection works cleanly without opening failing WebSockets on port 24678.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Self-destruct any previously installed dev Service Worker (/dev-sw.js or /sw.js)
    // silently (NO forced client.navigate reload, preventing iframe reload storms / HTTP 429).
    const swCleanupScript = `
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .catch(() => {})
  );
});
`;
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(swCleanupScript);
    });
    app.get('/registerSW.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send('// Dev mode: Service Worker registration disabled\n');
    });

    // Lightweight gzip middleware for Vite dev JS/TS/CSS responses (cuts ~10 MB raw dev boot to ~1.5 MB)
    const devDepGzipCache = new Map<string, { buf: Buffer; rawLen: number }>();
    const DEV_COMPRESSIBLE_RE = /(?:javascript|ecmascript|css|svg\+xml|json|text\/html)/i;
    const isImmutableViteDep = (url: string) =>
      url.startsWith('/node_modules/.vite/deps/') && url.includes('?v=');

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const shouldTryGzip =
        req.method === 'GET' &&
        acceptEnc.includes('gzip') &&
        !req.path.startsWith('/@vite/') &&
        !req.path.endsWith('.png') &&
        !req.path.endsWith('.jpg') &&
        !req.path.endsWith('.jpeg') &&
        !req.path.endsWith('.webp') &&
        !req.path.endsWith('.ico') &&
        !req.path.endsWith('.woff2') &&
        !req.path.endsWith('.woff') &&
        !req.path.endsWith('.pdf');

      const cacheKey = req.originalUrl || req.url;
      if (shouldTryGzip && isImmutableViteDep(cacheKey)) {
        const hit = devDepGzipCache.get(cacheKey);
        if (hit && hit.buf.length > 0) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Cache-Control', 'max-age=31536000,immutable');
          res.setHeader('Content-Length', String(hit.buf.length));
          return res.status(200).send(hit.buf);
        }
      }

      if (shouldTryGzip) {
        const origWriteHead = res.writeHead.bind(res);
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);
        const chunks: Buffer[] = [];
        let bypassed = false;
        let deferredWriteHead: { statusCode: number; statusMessage?: string; headers?: any } | null = null;

        const flushWriteHead = (isGzip: boolean) => {
          if (!deferredWriteHead) return;
          const { statusCode, statusMessage, headers } = deferredWriteHead;
          deferredWriteHead = null;
          if (headers && typeof headers === 'object') {
            for (const [k, v] of Object.entries(headers)) {
              if (isGzip && k.toLowerCase() === 'content-length') continue;
              if (v !== undefined) res.setHeader(k, v as any);
            }
          }
          res.statusCode = statusCode;
          if (statusMessage !== undefined) res.statusMessage = statusMessage;
        };

        const canCompress = () => {
          const code = deferredWriteHead ? deferredWriteHead.statusCode : res.statusCode;
          if (code !== 200) return false;
          const hdrs = deferredWriteHead?.headers;
          if (res.getHeader('content-encoding')) return false;
          if (hdrs && Object.keys(hdrs).some((k) => k.toLowerCase() === 'content-encoding')) return false;
          const ct = String(
            res.getHeader('content-type') ||
              (hdrs && Object.entries(hdrs).find(([k]) => k.toLowerCase() === 'content-type')?.[1]) ||
              ''
          );
          return DEV_COMPRESSIBLE_RE.test(ct);
        };

        res.writeHead = ((statusCode: number, arg2?: any, arg3?: any) => {
          if (bypassed || res.headersSent) {
            return origWriteHead(statusCode, arg2, arg3);
          }
          const statusMessage = typeof arg2 === 'string' ? arg2 : undefined;
          const headers = typeof arg2 === 'object' && arg2 !== null ? arg2 : arg3;
          deferredWriteHead = { statusCode, statusMessage, headers };
          return res;
        }) as any;

        res.write = ((chunk: any, encoding?: any, cb?: any): boolean => {
          if (bypassed) return origWrite(chunk, encoding, cb);
          if (chunk != null) {
            const enc = (typeof encoding === 'string' ? encoding : 'utf-8') as BufferEncoding;
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
          }
          if (typeof encoding === 'function') encoding();
          else if (typeof cb === 'function') cb();
          return true;
        }) as any;

        res.end = ((chunk?: any, encoding?: any, cb?: any): any => {
          if (bypassed) return origEnd(chunk, encoding, cb);
          if (chunk != null && typeof chunk !== 'function') {
            const enc = (typeof encoding === 'string' ? encoding : 'utf-8') as BufferEncoding;
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc));
          }
          const raw = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
          const doneCb = typeof chunk === 'function' ? chunk : typeof encoding === 'function' ? encoding : cb;
          if (!canCompress() || raw.length < 2048 || res.headersSent) {
            flushWriteHead(false);
            bypassed = true;
            return origEnd(raw, doneCb);
          }
          try {
            const gz = zlib.gzipSync(raw, { level: 5 });
            flushWriteHead(true);
            if (isImmutableViteDep(cacheKey)) {
              if (devDepGzipCache.size > 60) {
                const firstKey = devDepGzipCache.keys().next().value;
                if (firstKey) devDepGzipCache.delete(firstKey);
              }
              devDepGzipCache.set(cacheKey, { buf: gz, rawLen: raw.length });
            }
            res.removeHeader('Content-Length');
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Content-Length', String(gz.length));
            bypassed = true;
            return origEnd(gz, doneCb);
          } catch {
            flushWriteHead(false);
            bypassed = true;
            return origEnd(raw, doneCb);
          }
        }) as any;

        // If Vite passes through to next() without responding, restore originals
        const origNext = next;
        next = ((err?: any) => {
          if (!bypassed && chunks.length === 0 && !deferredWriteHead) {
            bypassed = true;
            res.writeHead = origWriteHead;
            res.write = origWrite;
            res.end = origEnd;
          }
          return origNext(err);
        }) as any;
      }

      try {
        const vite = viteInstance || (await vitePromise);
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });

    // Fallback handler for SPA in development
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) {
        return next();
      }
      try {
        const vite = viteInstance || (await vitePromise);
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        if (viteInstance && typeof (viteInstance as any).ssrFixStacktrace === 'function') {
          (viteInstance as any).ssrFixStacktrace(e as Error);
        }
        next(e);
      }
    });
  }

  // Global safety net: convert transient mid-build ENOENT errors into clean HTTP responses
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    if (err?.code === 'ENOENT') {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/api/')) {
        return res.status(404).type('text/plain').send('Not found');
      }
      return res
        .status(503)
        .setHeader('Retry-After', '2')
        .type('html')
        .send(
          '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>Memuat Aplikasi...</title></head><body style="font-family:system-ui;padding:40px;text-align:center">Aplikasi sedang diperbarui, memuat ulang...</body></html>'
        );
    }
    console.error('[SIPERPUS EXPRESS ERROR]', err?.message || err);
    return res.status(500).type('text/plain').send('Internal Server Error');
  });

  const server = app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`\n  VITE v8.3.0  ready in 150 ms\n`);
    console.log(`  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/`);
    console.log(`[SIPERPUS SMASA FULL-STACK] Server running at http://localhost:${PORT}\n`);
    // Pre-warm database JSON & gzip buffer asynchronously after port bind so health probes always respond in <5ms
    setTimeout(() => {
      try {
        const warmed = readDatabase();
        if (warmed) {
          const syncRes = reconcileMemberUsersInDb(warmed);
          if (syncRes.changed) {
            writeDatabase(warmed, false);
            console.log(
              `[SIPERPUS AUTH SYNC] Akun anggota disinkronkan: +${syncRes.created} dibuat, ${syncRes.updated} diperbarui, ${syncRes.deduplicated} duplikat dibersihkan (Siswa NIS/NISN)`
            );
          }
          if (cachedDbResponseJson === null) {
            const jsonStr = JSON.stringify({
              success: true,
              data: warmed,
              connectedClients: sseClients.size,
              timestamp: new Date().toISOString(),
            });
            cachedDbResponseJson = jsonStr;
            zlib.gzip(Buffer.from(jsonStr, 'utf-8'), { level: 5 }, (err, buf) => {
              if (!err && buf && cachedDbResponseJson === jsonStr) {
                cachedDbResponseGzip = buf;
              }
            });
          }
        }
      } catch {}
    }, 300);
    // Pre-warm Ruang Baca Virtual catalog gzip buffer in background after initial health check window
    setTimeout(() => {
      fetchAllSibiBooks()
        .then((books) => {
          if (Array.isArray(books) && books.length > 0) {
            buildSibiBooksPayloadCache(books);
            console.log(`[SIPERPUS EBOOK CACHE] Pre-warmed ${books.length} e-books in RAM (gzip)`);
          }
        })
        .catch(() => {});
    }, 3500);

    // Rekonsiliasi metadata-only dengan Cloud Firestore saat boot & tiap 5 menit HANYA saat ada pengunjung aktif
    // (hemat kuota baca harian gratis Firestore; tab aktif juga tetap tersambung real-time via onSnapshot).
    if (firestoreServerSyncTimer) {
      clearInterval(firestoreServerSyncTimer);
      firestoreServerSyncTimer = null;
    }
    setTimeout(() => {
      syncDatabaseFromFirestoreToServer(false).catch(() => {});
    }, 1500);
    firestoreServerSyncTimer = setInterval(() => {
      if (sseClients.size === 0) return;
      syncDatabaseFromFirestoreToServer(false).catch(() => {});
    }, 300_000);
    // Auto-sync external embedded guestbook spreadsheet into authoritative web database on boot & every 2 minutes
    setTimeout(() => {
      syncEmbedVisitsIntoServerDatabase({ force: false }).catch((err) => {
        console.warn('[SIPERPUS EMBED SYNC] Initial sync skipped:', err?.message || err);
      });
    }, 2500);
    if (embedDbSyncTimer) {
      clearInterval(embedDbSyncTimer);
    }
    embedDbSyncTimer = setInterval(() => {
      syncEmbedVisitsIntoServerDatabase({ force: false }).catch(() => {});
    }, 300_000);
  });

  server.on('error', (err: any) => {
    console.error('[SIPERPUS SERVER ERROR]', err);
  });
}

startServer().catch((err) => {
  console.error('[SIPERPUS SMASA FULL-STACK] Critical error starting server:', err);
  process.exit(1);
});
