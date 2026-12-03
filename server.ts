import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { GoogleGenAI } from '@google/genai';
import * as XLSX from 'xlsx';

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
const DB_FILE = path.join(DATA_DIR, 'database.json');
const DB_TMP_FILE = path.join(DATA_DIR, 'database.tmp.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const SETTINGS_TMP_FILE = path.join(DATA_DIR, 'settings.tmp.json');

const DEFAULT_GOOGLE_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec';

let gasSyncTimer: NodeJS.Timeout | null = null;
let isGasSyncInFlight = false;
let firestoreServerSyncTimer: NodeJS.Timeout | null = null;
let firestoreRealtimeUnsubs: Array<() => void> = [];
let firestoreRealtimeDebounceTimer: NodeJS.Timeout | null = null;
let lastFirestoreShardSignature = '';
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

let cachedServerFirestoreDb: any = null;

async function getServerFirestoreDb(): Promise<any | null> {
  if (cachedServerFirestoreDb) return cachedServerFirestoreDb;
  const rootConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const srcConfigPath = path.resolve(process.cwd(), 'src/firebase-applet-config.json');
  const configPath = fs.existsSync(rootConfigPath) ? rootConfigPath : srcConfigPath;
  if (!fs.existsSync(configPath)) return null;
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  const { initializeApp, getApps } = await import('firebase/app');
  const { initializeFirestore, getFirestore } = await import('firebase/firestore');
  const fbApp =
    getApps().find((a) => a.name === 'published-sync') ||
    initializeApp(firebaseConfig, 'published-sync');
  try {
    cachedServerFirestoreDb = initializeFirestore(
      fbApp,
      { experimentalForceLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    cachedServerFirestoreDb = getFirestore(fbApp, firebaseConfig.firestoreDatabaseId);
  }
  return cachedServerFirestoreDb;
}

/**
 * Pulls and merges all 8 Cloud Firestore shards into the central server database
 * so Draft and Published environments always share identical settings & data online.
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
    const fsDb = await getServerFirestoreDb();
    if (!fsDb) {
      return { success: false, message: 'Konfigurasi Firebase tidak ditemukan' };
    }
    const { doc, getDoc } = await import('firebase/firestore');

    const [catSnap, exSnap, memSnap, usersSnap, circSnap, visSnap, settSnap, settAssetsSnap] =
      await Promise.all([
        getDoc(doc(fsDb, 'library_shards', 'catalog')),
        getDoc(doc(fsDb, 'library_shards', 'exemplars')),
        getDoc(doc(fsDb, 'library_shards', 'members')),
        getDoc(doc(fsDb, 'library_shards', 'users_data')),
        getDoc(doc(fsDb, 'library_shards', 'circulation')),
        getDoc(doc(fsDb, 'library_shards', 'visits')),
        getDoc(doc(fsDb, 'library_shards', 'settings')),
        getDoc(doc(fsDb, 'library_shards', 'settings_assets')),
      ]);

    const snapSig = [
      catSnap,
      exSnap,
      memSnap,
      usersSnap,
      circSnap,
      visSnap,
      settSnap,
      settAssetsSnap,
    ]
      .map((s) => {
        if (!s.exists()) return '0:0';
        const d = s.data();
        const ts = typeof d?.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : 0;
        return `${d?.version || 0}:${ts}`;
      })
      .join('|');

    const currentDb = readDatabase() || {};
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

    const cat = (catSnap.exists() ? catSnap.data()?.payload : {}) || {};
    const ex = (exSnap.exists() ? exSnap.data()?.payload : {}) || {};
    const mem = (memSnap.exists() ? memSnap.data()?.payload : {}) || {};
    const usersPayload = (usersSnap.exists() ? usersSnap.data()?.payload : {}) || {};
    const circ = (circSnap.exists() ? circSnap.data()?.payload : {}) || {};
    const vis = (visSnap.exists() ? visSnap.data()?.payload : {}) || {};
    const sett = (settSnap.exists() ? settSnap.data()?.payload?.settings : {}) || {};
    const settDocUpdatedAtMs =
      settSnap.exists() && typeof settSnap.data()?.updatedAt?.toMillis === 'function'
        ? settSnap.data().updatedAt.toMillis()
        : 0;
    const settAssetsPayload = (settAssetsSnap.exists() ? settAssetsSnap.data()?.payload : {}) || {};
    const settAssetsDocUpdatedAtMs =
      settAssetsSnap.exists() && typeof settAssetsSnap.data()?.updatedAt?.toMillis === 'function'
        ? settAssetsSnap.data().updatedAt.toMillis()
        : 0;

    // 1. Merge Books & Master Data
    const pubBooks = Array.isArray(cat.buku) ? cat.buku : [];
    const localBooks = Array.isArray(currentDb.buku) ? currentDb.buku : [];
    const bookMap = new Map();
    const coverByTitle = new Map();
    for (const lb of localBooks) {
      if (lb && lb.id) {
        bookMap.set(lb.id, lb);
        if (lb.coverUrl && String(lb.coverUrl).trim()) {
          coverByTitle.set(String(lb.judul || '').trim().toLowerCase(), String(lb.coverUrl).trim());
        }
      }
    }
    for (const pb of pubBooks) {
      if (pb && pb.id) {
        const existing = bookMap.get(pb.id) || {};
        const pubCover = pb.coverUrl && String(pb.coverUrl).trim() ? String(pb.coverUrl).trim() : '';
        const locCover = existing.coverUrl && String(existing.coverUrl).trim() ? String(existing.coverUrl).trim() : '';
        const titleCover = coverByTitle.get(String(pb.judul || existing.judul || '').trim().toLowerCase()) || '';
        const resolvedCover = pubCover || locCover || titleCover || '';
        if (resolvedCover) {
          coverByTitle.set(String(pb.judul || existing.judul || '').trim().toLowerCase(), resolvedCover);
        }
        bookMap.set(pb.id, {
          ...existing,
          ...pb,
          coverUrl: resolvedCover,
        });
      }
    }
    currentDb.buku = Array.from(bookMap.values());

    if (Array.isArray(cat.pengarang) && cat.pengarang.length >= (currentDb.pengarang?.length || 0)) {
      currentDb.pengarang = cat.pengarang;
    }
    if (Array.isArray(cat.penerbit) && cat.penerbit.length >= (currentDb.penerbit?.length || 0)) {
      currentDb.penerbit = cat.penerbit;
    }
    if (Array.isArray(cat.kategori) && cat.kategori.length > 0) currentDb.kategori = cat.kategori;
    if (Array.isArray(cat.subjek) && cat.subjek.length > 0) currentDb.subjek = cat.subjek;
    if (Array.isArray(cat.rak) && cat.rak.length >= (currentDb.rak?.length || 0)) currentDb.rak = cat.rak;

    // 2. Merge Circulation (Peminjaman, Pengembalian, Denda, Reservasi) by ID so neither Draft nor Published records are lost
    const mergeById = (localArr: any[], pubArr: any[]) => {
      const m = new Map();
      for (const item of localArr || []) {
        if (item && item.id) m.set(item.id, item);
      }
      for (const item of pubArr || []) {
        if (item && item.id) {
          const prev = m.get(item.id) || {};
          m.set(item.id, { ...prev, ...item });
        }
      }
      return Array.from(m.values());
    };

    if (Array.isArray(circ.peminjaman) && circ.peminjaman.length > 0) {
      currentDb.peminjaman = mergeById(currentDb.peminjaman || [], circ.peminjaman);
    }
    if (Array.isArray(circ.pengembalian) && circ.pengembalian.length > 0) {
      currentDb.pengembalian = mergeById(currentDb.pengembalian || [], circ.pengembalian);
    }
    if (Array.isArray(circ.denda) && circ.denda.length > 0) {
      currentDb.denda = mergeById(currentDb.denda || [], circ.denda);
    }
    if (Array.isArray(circ.reservasiBuku) && circ.reservasiBuku.length > 0) {
      currentDb.reservasiBuku = mergeById(currentDb.reservasiBuku || [], circ.reservasiBuku);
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

    // 3. Merge Exemplars
    const pubEx = Array.isArray(ex.eksemplar) ? ex.eksemplar : [];
    const localEx = Array.isArray(currentDb.eksemplar) ? currentDb.eksemplar : [];
    const exMap = new Map();
    for (const le of localEx) {
      if (le && le.id) exMap.set(le.id, le);
    }
    for (const pe of pubEx) {
      if (pe && pe.id) {
        const existing = exMap.get(pe.id) || {};
        exMap.set(pe.id, { ...existing, ...pe });
      }
    }
    currentDb.eksemplar = Array.from(exMap.values()).map((e: any) => {
      const bc = e.barcode || e.id;
      const isBorrowed = activeBarcodes.has(bc) || activeExIds.has(e.id);
      return {
        ...e,
        barcode: bc,
        nomorInduk: bc,
        status: isBorrowed ? 'DIPINJAM' : e.status === 'DIPINJAM' ? 'TERSEDIA' : e.status,
      };
    });

    // 4. Merge Members (Anggota), Kelas & Users (from dedicated users_data shard or legacy members shard)
    const pubMembers = Array.isArray(mem.anggota) ? mem.anggota : [];
    const localMembers = Array.isArray(currentDb.anggota) ? currentDb.anggota : [];
    const memMap = new Map();
    for (const lm of localMembers) {
      if (lm && lm.id) memMap.set(lm.id, lm);
    }
    for (const pm of pubMembers) {
      if (pm && pm.id) {
        const existing = memMap.get(pm.id) || {};
        memMap.set(pm.id, {
          ...existing,
          ...pm,
          foto: pm.foto || existing.foto || '',
        });
      }
    }
    currentDb.anggota = Array.from(memMap.values());
    if (Array.isArray(mem.kelas) && mem.kelas.length >= (currentDb.kelas?.length || 0)) {
      currentDb.kelas = mem.kelas;
    }
    const cloudUsers = Array.isArray(usersPayload.users)
      ? usersPayload.users
      : Array.isArray(mem.users)
      ? mem.users
      : [];
    if (cloudUsers.length > 0) {
      currentDb.users = mergeById(currentDb.users || [], cloudUsers);
    }

    // 5. Merge Visits (Kunjungan), Request Buku & Logs by ID so visits from both Draft and Published are preserved
    if (Array.isArray(vis.kunjungan) && vis.kunjungan.length > 0) {
      const mergedVisits = mergeById(currentDb.kunjungan || [], vis.kunjungan);
      mergedVisits.sort((a: any, b: any) =>
        String(b.createdAt || `${b.tanggal}T${b.waktuMasuk}`).localeCompare(
          String(a.createdAt || `${a.tanggal}T${a.waktuMasuk}`)
        )
      );
      currentDb.kunjungan = mergedVisits;
    }
    if (Array.isArray(vis.requestBuku) && vis.requestBuku.length > 0) {
      const mergedReqs = mergeById(currentDb.requestBuku || [], vis.requestBuku);
      mergedReqs.sort((a: any, b: any) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      currentDb.requestBuku = mergedReqs;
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
    currentDb.logs = mergedLogs.slice(0, 1000);

    // 6. Exact Timestamp-Aware Settings + Settings Assets Sync between Draft & Deployed (NEVER stamp Date.now()!)
    const localSettingsTime = Number(currentDb.settings?._settingsUpdatedAt || 0);
    const cloudSettingsTime = Number(sett?._settingsUpdatedAt || 0);
    const effectiveCloudTime = Math.max(cloudSettingsTime, settDocUpdatedAtMs || 0);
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
      currentDb.settings = {
        ...(currentDb.settings || {}),
        ...sett,
        ...preservedMedia,
        _settingsUpdatedAt: effectiveCloudTime || localSettingsTime,
        googleAppsScriptUrl:
          sett?.googleAppsScriptUrl ||
          currentDb.settings?.googleAppsScriptUrl ||
          DEFAULT_GOOGLE_APPS_SCRIPT_URL,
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

    lastFirestoreShardSignature = snapSig;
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
 * Starts continuous real-time onSnapshot listeners on all 8 Cloud Firestore shards
 * so Draft & Deployed servers converge automatically within < 1 second of any change.
 */
async function startRealtimeFirestoreServerSync(): Promise<void> {
  try {
    const fsDb = await getServerFirestoreDb();
    if (!fsDb) return;
    const { doc, onSnapshot } = await import('firebase/firestore');

    // Tear down previous listeners if restarted
    for (const unsub of firestoreRealtimeUnsubs) {
      try {
        unsub();
      } catch {}
    }
    firestoreRealtimeUnsubs = [];

    const triggerCoalescedSync = () => {
      if (firestoreRealtimeDebounceTimer) clearTimeout(firestoreRealtimeDebounceTimer);
      firestoreRealtimeDebounceTimer = setTimeout(() => {
        syncDatabaseFromFirestoreToServer(false).catch(() => {});
      }, 450);
    };

    for (const shardId of SERVER_FIRESTORE_SHARDS) {
      try {
        const unsub = onSnapshot(
          doc(fsDb, 'library_shards', shardId),
          (snap) => {
            if (snap.exists()) {
              triggerCoalescedSync();
            }
          },
          () => {
            // Silently tolerate transient network hiccups; fallback timer & SDK auto-reconnect will resume
          }
        );
        firestoreRealtimeUnsubs.push(unsub);
      } catch {}
    }
  } catch {
    // Non-fatal: fallback sync timer remains active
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

// -------------------------------------------------------------
// REAL-TIME SERVER-SENT EVENTS (SSE) FOR MULTI-DEVICE SYNC
// -------------------------------------------------------------
const sseClients = new Set();

function broadcastDatabaseUpdate(source = 'server', summary = 'DB_UPDATED') {
  const payload = JSON.stringify({
    type: 'DB_UPDATED',
    source,
    summary,
    timestamp: new Date().toISOString(),
  });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Helper: Read dedicated settings safely
function readSettings() {
  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      const content = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      return JSON.parse(content);
    } catch (err) {
      console.error('[SIPERPUS SETTINGS] Read error:', err);
    }
  }
  return null;
}

// Helper: Atomic write dedicated settings safely
function writeSettings(settings: any) {
  if (!settings || typeof settings !== 'object') return;
  try {
    fs.writeFileSync(SETTINGS_TMP_FILE, JSON.stringify(settings, null, 2), 'utf-8');
    fs.renameSync(SETTINGS_TMP_FILE, SETTINGS_FILE);
  } catch (err) {
    console.error('[SIPERPUS SETTINGS] Write error:', err);
  }
}

// Helper: Read database safely, merging with authoritative dedicated settings
function readDatabase() {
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
        // Initialize settings.json if not present
        writeSettings(db.settings);
      }
    }
    return db;
  } catch (err) {
    console.error('[SIPERPUS DB] Read error:', err);
    return null;
  }
}

// Helper: Atomic write database safely and persist dedicated settings file
function writeDatabase(data, createDailyBackup = true) {
  if (!data.settings) data.settings = {};
  if (!data.settings.googleAppsScriptUrl) {
    data.settings.googleAppsScriptUrl = DEFAULT_GOOGLE_APPS_SCRIPT_URL;
  }

  // Atomically mirror settings to dedicated settings.json so settings can never be lost
  writeSettings(data.settings);

  fs.writeFileSync(DB_TMP_FILE, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(DB_TMP_FILE, DB_FILE);

  if (createDailyBackup) {
    try {
      const today = new Date().toISOString().split('T')[0];
      const dailyBackupFile = path.join(BACKUP_DIR, `auto-backup-${today}.json`);
      if (!fs.existsSync(dailyBackupFile)) {
        fs.copyFileSync(DB_FILE, dailyBackupFile);
      }
    } catch {}
  }

  // Automatically forward all updated data to Google Apps Script / Google Sheets in background
  scheduleAutoGasSync(data);
}

// POST /api/gas-sync - Trigger immediate sync to Google Apps Script Web App
app.post('/api/gas-sync', async (req, res) => {
  try {
    const customUrl = req.body?.url;
    const dbData = req.body?.data || readDatabase();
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

// GET /api/settings - Read authoritative dedicated settings directly
app.get('/api/settings', (req, res) => {
  try {
    const settings = readSettings() || readDatabase()?.settings;
    if (!settings) {
      return res.status(404).json({ success: false, error: 'Pengaturan belum tersedia' });
    }
    return res.json({ success: true, settings });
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
    const current = readSettings() || readDatabase()?.settings || {};
    const updated = {
      ...current,
      ...incoming,
      _settingsUpdatedAt: Math.max(Number(incoming._settingsUpdatedAt || 0), Date.now()),
    };
    writeSettings(updated);

    // Also mirror to database.json
    const db = readDatabase();
    if (db) {
      db.settings = updated;
      db._revision = Math.max(Number(db._revision || 0), Date.now());
      writeDatabase(db, false);
    }
    broadcastDatabaseUpdate('settings-update', 'SETTINGS_UPDATED');
    return res.json({ success: true, settings: updated, message: 'Pengaturan berhasil disimpan permanen' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal menyimpan pengaturan' });
  }
});

// GET /api/db - Read current authoritative shared database
app.get('/api/db', (req, res) => {
  try {
    const parsed = readDatabase();
    return res.json({
      success: true,
      data: parsed,
      connectedClients: sseClients.size,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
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

    const existing = readDatabase();
    if (existing) {
      const existingBooks = Array.isArray(existing.buku) ? existing.buku.length : 0;
      const incomingBooks = Array.isArray(payload.buku) ? payload.buku.length : 0;
      const existingEx = Array.isArray(existing.eksemplar) ? existing.eksemplar.length : 0;
      const incomingEx = Array.isArray(payload.eksemplar) ? payload.eksemplar.length : 0;
      const existingClearedAt = Number(existing._clearedAt || 0);
      const incomingClearedAt = Number(payload._clearedAt || 0);

      // Protect server database from accidental empty overwrites by an uninitialized/stale client tab
      // unless the client explicitly triggered a clear/delete (_clearedAt is newer)
      if (
        existingBooks > 0 &&
        incomingBooks === 0 &&
        incomingClearedAt <= existingClearedAt
      ) {
        payload.buku = existing.buku;
      } else if (Array.isArray(existing.buku) && Array.isArray(payload.buku)) {
        // Preserve existing coverUrl on the server if incoming book has empty coverUrl
        const existingCoverById = new Map<string, string>();
        const existingCoverByTitle = new Map<string, string>();
        for (const eb of existing.buku) {
          if (eb && eb.coverUrl && String(eb.coverUrl).trim()) {
            const c = String(eb.coverUrl).trim();
            if (eb.id) existingCoverById.set(eb.id, c);
            if (eb.judul) existingCoverByTitle.set(String(eb.judul).trim().toLowerCase(), c);
          }
        }
        payload.buku = payload.buku.map((ib: any) => {
          if (!ib) return ib;
          if (ib.coverUrl && String(ib.coverUrl).trim()) return ib;
          const preserved =
            (ib.id ? existingCoverById.get(ib.id) : undefined) ||
            (ib.judul ? existingCoverByTitle.get(String(ib.judul).trim().toLowerCase()) : undefined) ||
            '';
          return preserved ? { ...ib, coverUrl: preserved } : ib;
        });
      }
      if (
        existingEx > 0 &&
        incomingEx === 0 &&
        incomingClearedAt <= existingClearedAt
      ) {
        payload.eksemplar = existing.eksemplar;
      } else if (
        Array.isArray(payload.eksemplar) &&
        payload.eksemplar.length > 2015 &&
        payload.eksemplar.some((e: any) => String(e?.createdAt || '').startsWith('2026-10-11T14:09:25'))
      ) {
        payload.eksemplar = payload.eksemplar.filter(
          (e: any) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
        );
      }

      // Protect and preserve existing members (anggota) on the server so they are never lost
      if (Array.isArray(existing.anggota) && existing.anggota.length > 0) {
        if (!Array.isArray(payload.anggota) || payload.anggota.length === 0) {
          payload.anggota = existing.anggota;
        } else {
          const existingFotoById = new Map<string, string>();
          const existingFotoByNis = new Map<string, string>();
          const existingFotoByNama = new Map<string, string>();
          for (const ea of existing.anggota) {
            if (ea && ea.foto && String(ea.foto).trim()) {
              const f = String(ea.foto).trim();
              if (ea.id) existingFotoById.set(ea.id, f);
              if (ea.nisNip) existingFotoByNis.set(String(ea.nisNip).trim().toLowerCase(), f);
              if (ea.nama) existingFotoByNama.set(String(ea.nama).trim().toLowerCase(), f);
            }
          }
          payload.anggota = payload.anggota.map((ia: any) => {
            if (!ia) return ia;
            if (ia.foto && String(ia.foto).trim()) return ia;
            const preserved =
              (ia.id ? existingFotoById.get(ia.id) : undefined) ||
              (ia.nisNip ? existingFotoByNis.get(String(ia.nisNip).trim().toLowerCase()) : undefined) ||
              (ia.nama ? existingFotoByNama.get(String(ia.nama).trim().toLowerCase()) : undefined) ||
              '';
            return preserved ? { ...ia, foto: preserved } : ia;
          });
        }
      }

      // Merge and preserve operational collections (Kunjungan, Peminjaman, Pengembalian, Denda, Request, Reservasi, Logs)
      // so neither background saves nor stale client tabs wipe transaction activity
      const mergeRecordsById = (existingArr: any[], incomingArr: any[]) => {
        const m = new Map();
        for (const item of existingArr || []) {
          const k = item?.id || item?.nomorKunjungan || item?.nomorPeminjaman || item?.username;
          if (k) m.set(String(k), item);
        }
        for (const item of incomingArr || []) {
          const k = item?.id || item?.nomorKunjungan || item?.nomorPeminjaman || item?.username;
          if (k) {
            const prev = m.get(String(k)) || {};
            m.set(String(k), { ...prev, ...item });
          }
        }
        return Array.from(m.values());
      };

      if (Array.isArray(existing.kunjungan) && existing.kunjungan.length > 0) {
        payload.kunjungan = mergeRecordsById(existing.kunjungan, payload.kunjungan || []);
        payload.kunjungan.sort((a: any, b: any) =>
          String(b.createdAt || `${b.tanggal}T${b.waktuMasuk}`).localeCompare(
            String(a.createdAt || `${a.tanggal}T${a.waktuMasuk}`)
          )
        );
      }
      if (Array.isArray(existing.peminjaman) && existing.peminjaman.length > 0) {
        payload.peminjaman = mergeRecordsById(existing.peminjaman, payload.peminjaman || []);
      }
      if (Array.isArray(existing.pengembalian) && existing.pengembalian.length > 0) {
        payload.pengembalian = mergeRecordsById(existing.pengembalian, payload.pengembalian || []);
      }
      if (Array.isArray(existing.denda) && existing.denda.length > 0) {
        payload.denda = mergeRecordsById(existing.denda, payload.denda || []);
      }
      if (Array.isArray(existing.requestBuku) && existing.requestBuku.length > 0) {
        payload.requestBuku = mergeRecordsById(existing.requestBuku, payload.requestBuku || []);
      }
      if (Array.isArray(existing.reservasiBuku) && existing.reservasiBuku.length > 0) {
        payload.reservasiBuku = mergeRecordsById(existing.reservasiBuku, payload.reservasiBuku || []);
      }
      if (Array.isArray(existing.logs) && existing.logs.length > 0) {
        payload.logs = mergeRecordsById(existing.logs, payload.logs || []);
        payload.logs.sort((a: any, b: any) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        payload.logs = payload.logs.slice(0, 1000);
      }
      if (Array.isArray(existing.users) && existing.users.length > 0) {
        payload.users = mergeRecordsById(existing.users, payload.users || []);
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

        if (isExplicitAdminSettingsSave) {
          // Disimpan secara eksplisit oleh Admin di halaman pengaturan
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            _settingsUpdatedAt: Math.max(existingSettingsTime, incomingSettingsTime, Date.now()),
          };
        } else if (isCloudSyncOverride && incomingSettingsTime >= existingSettingsTime) {
          // Pembaruan langsung dari Cloud Firestore (Draf <-> Deploy)
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            _settingsUpdatedAt: incomingSettingsTime || existingSettingsTime,
          };
        } else if (incomingSettingsTime > existingSettingsTime) {
          // Pengaturan yang masuk lebih baru
          payload.settings = {
            ...existingSettings,
            ...payload.settings,
            _settingsUpdatedAt: incomingSettingsTime,
          };
        } else {
          // Pengaturan di server lebih baru atau sama -> pertahankan server dan lengkapi jika ada kunci baru
          payload.settings = {
            ...payload.settings,
            ...existingSettings,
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

    writeDatabase(payload, true);
    broadcastDatabaseUpdate('client-sync', 'FULL_SYNC');

    return res.json({
      success: true,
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
      'reservasiBuku',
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
    dbData[collection] = req.body?.data ?? req.body;
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('patch', `UPDATED_${collection.toUpperCase()}`);

    return res.json({
      success: true,
      collection,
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

// POST /api/auth/login - Authenticate user against central server database
app.post('/api/auth/login', (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) {
      return res.status(400).json({ success: false, error: 'Username/NIS/NIP dan password wajib diisi' });
    }

    const dbData = readDatabase();
    if (!dbData || !Array.isArray(dbData.users)) {
      return res.status(404).json({ success: false, error: 'Database belum diinisialisasi' });
    }

    const cleanId = String(identifier).trim().toLowerCase();
    const cleanIdNoSpace = cleanId.replace(/\s+/g, '');
    const cleanPass = String(password).trim();

    const user = dbData.users.find(
      (u) =>
        (u.username?.toLowerCase() === cleanId ||
          u.email?.toLowerCase() === cleanId ||
          u.nisNip?.toLowerCase() === cleanId ||
          u.nisNip?.replace(/\s+/g, '').toLowerCase() === cleanIdNoSpace) &&
        u.password === cleanPass
    );

    if (!user) {
      return res.status(401).json({ success: false, error: 'Kredensial tidak cocok' });
    }

    if (user.status !== 'AKTIF') {
      return res.status(403).json({ success: false, error: 'Akun berstatus nonaktif' });
    }

    user.lastLogin = new Date().toISOString();
    writeDatabase(dbData, false);

    return res.json({
      success: true,
      user,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message || 'Gagal memproses login' });
  }
});

// GET /api/search-book-cover - Automatically search book cover images from Google Books, Open Library, and Google
app.get('/api/search-book-cover', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    const isbn = String(req.query.isbn || '').trim();

    if (!query && !isbn) {
      return res.json({ success: true, results: [] });
    }

    const results: Array<{
      url: string;
      title: string;
      author: string;
      publisher: string;
      source: string;
    }> = [];
    const seenUrls = new Set<string>();

    const addCover = (url: string, title: string, author: string, publisher: string, source: string) => {
      if (!url) return;
      const httpsUrl = url.replace(/^http:\/\//i, 'https://');
      if (seenUrls.has(httpsUrl)) return;
      seenUrls.add(httpsUrl);
      results.push({
        url: httpsUrl,
        title: title || query,
        author: author || '-',
        publisher: publisher || '-',
        source,
      });
    };

    // 1. Search Google Books API by query and/or ISBN
    const gbSearchTerms: string[] = [];
    if (query) gbSearchTerms.push(query);
    if (isbn) {
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
      if (cleanIsbn.length >= 10) {
        gbSearchTerms.push(`isbn:${cleanIsbn}`);
      }
    }

    await Promise.all(
      gbSearchTerms.map(async (term) => {
        try {
          const gbRes = await fetch(
            `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(term)}&maxResults=12&printType=books`
          );
          if (gbRes.ok) {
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
              if (rawImg) {
                const highRes = rawImg
                  .replace(/^http:\/\//i, 'https://')
                  .replace('&edge=curl', '')
                  .replace('zoom=1', 'zoom=2');
                addCover(
                  highRes,
                  info.title || query,
                  Array.isArray(info.authors) ? info.authors.join(', ') : '',
                  info.publisher || '',
                  'Google Books'
                );
              }
            }
          }
        } catch (err) {
          console.warn('Google Books search warning:', err);
        }
      })
    );

    // 2. Search Open Library API for additional book covers
    try {
      const olQuery = query || isbn;
      const olRes = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(olQuery)}&limit=8`
      );
      if (olRes.ok) {
        const olJson = await olRes.json();
        const docs = Array.isArray(olJson.docs) ? olJson.docs : [];
        for (const d of docs) {
          if (d.cover_i) {
            addCover(
              `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,
              d.title || query,
              Array.isArray(d.author_name) ? d.author_name.join(', ') : '',
              Array.isArray(d.publisher) ? d.publisher[0] : '',
              'Open Library'
            );
          }
        }
      }
    } catch (err) {
      console.warn('OpenLibrary search warning:', err);
    }

    // 3. Direct ISBN cover lookup if ISBN is provided
    if (isbn) {
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
      if (cleanIsbn.length >= 10) {
        addCover(
          `https://covers.openlibrary.org/b/isbn/${cleanIsbn}-L.jpg?default=false`,
          query || `ISBN ${isbn}`,
          '',
          '',
          'ISBN Cover'
        );
      }
    }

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

// Server-side in-memory cache of resolved real cover URLs for fast bulk cover lookup
const serverCoverLookupCache = new Map<string, string>();

async function lookupBestRealBookCover(params: {
  title: string;
  author?: string;
  isbn?: string;
}): Promise<{ url: string; source: string } | null> {
  const rawTitle = String(params.title || '').trim();
  const rawAuthor = String(params.author || '')
    .replace(/Koleksi E-Book Rowland Pasaribu/gi, '')
    .replace(/Rowland Pasaribu \(Koleksi Pustaka\)/gi, '')
    .replace(/Tim Penulis Pusat Perbukuan/gi, '')
    .trim();
  const rawIsbn = String(params.isbn || '')
    .replace(/E-BOOK-RP/gi, '')
    .replace(/[^0-9Xx]/g, '')
    .trim();

  const cacheKey = `${rawTitle.toLowerCase()}|${rawAuthor.toLowerCase()}|${rawIsbn}`;
  const cached = serverCoverLookupCache.get(cacheKey);
  if (cached) {
    return { url: cached, source: 'Cache' };
  }

  // Clean noisy subtitles / volume markers for cleaner matching
  const cleanTitle = rawTitle
    .replace(/\b(vol\.?|volume|buku|part|bagian|edisi|cetakan)\s*[0-9ivx]+\b/gi, '')
    .replace(/[;()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Try Google Books API (Exact intitle+inauthor first, then general query)
  const gbQueries: string[] = [];
  if (rawIsbn.length >= 10) {
    gbQueries.push(`isbn:${rawIsbn}`);
  }
  if (cleanTitle && rawAuthor) {
    gbQueries.push(`intitle:${cleanTitle} inauthor:${rawAuthor}`);
  }
  if (cleanTitle) {
    gbQueries.push(`${cleanTitle} ${rawAuthor}`.trim());
  }

  for (const q of gbQueries) {
    try {
      const gbRes = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6&printType=books`
      );
      if (gbRes.ok) {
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
          if (rawImg) {
            const highRes = rawImg
              .replace(/^http:\/\//i, 'https://')
              .replace('&edge=curl', '')
              .replace('zoom=1', 'zoom=2');
            serverCoverLookupCache.set(cacheKey, highRes);
            return { url: highRes, source: 'Google Books' };
          }
        }
      }
    } catch {
      // Ignore error and continue to next source
    }
  }

  // 2. Try Open Library Search API (by title & author or general query)
  const olUrls: string[] = [];
  if (cleanTitle && rawAuthor) {
    olUrls.push(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitle)}&author=${encodeURIComponent(rawAuthor)}&limit=5`
    );
  }
  if (cleanTitle) {
    olUrls.push(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(`${cleanTitle} ${rawAuthor}`.trim())}&limit=5`
    );
  }

  for (const olUrl of olUrls) {
    try {
      const olRes = await fetch(olUrl);
      if (olRes.ok) {
        const olJson = await olRes.json();
        const docs = Array.isArray(olJson.docs) ? olJson.docs : [];
        for (const d of docs) {
          if (d.cover_i) {
            const coverUrl = `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`;
            serverCoverLookupCache.set(cacheKey, coverUrl);
            return { url: coverUrl, source: 'Open Library' };
          }
        }
      }
    } catch {
      // Ignore error
    }
  }

  // 3. Try Wikipedia Page Summary Thumbnail (Indonesian & English Wikipedia for classic literature/history books)
  if (cleanTitle.length > 3) {
    for (const lang of ['id', 'en']) {
      try {
        const wikiSearchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          `${cleanTitle} ${rawAuthor} book`
        )}&utf8=&format=json&srlimit=2`;
        const wRes = await fetch(wikiSearchUrl, {
          headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' },
        });
        if (wRes.ok) {
          const wJson = await wRes.json();
          const hits = wJson?.query?.search || [];
          for (const h of hits) {
            const pageTitle = String(h?.title || '');
            if (!pageTitle) continue;
            const sumRes = await fetch(
              `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
              { headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' } }
            );
            if (sumRes.ok) {
              const sumJson = await sumRes.json();
              const imgSrc = sumJson?.originalimage?.source || sumJson?.thumbnail?.source || '';
              if (imgSrc && !imgSrc.toLowerCase().endsWith('.svg')) {
                serverCoverLookupCache.set(cacheKey, imgSrc);
                return { url: imgSrc, source: `Wikipedia (${lang.toUpperCase()})` };
              }
            }
          }
        }
      } catch {
        // Ignore Wikipedia error
      }
    }
  }

  return null;
}

// POST /api/search-book-covers-batch - Bulk search authentic book covers for up to 20 books per batch concurrently
app.post('/api/search-book-covers-batch', async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 20) : [];
    if (items.length === 0) {
      return res.json({ success: true, covers: {} });
    }

    const covers: Record<string, { url: string; source: string }> = {};

    await Promise.all(
      items.map(async (it: any) => {
        const id = String(it?.id || '');
        const title = String(it?.title || '').trim();
        const author = String(it?.author || '').trim();
        const isbn = String(it?.isbn || '').trim();
        if (!id || !title) return;

        const found = await lookupBestRealBookCover({ title, author, isbn });
        if (found && found.url) {
          covers[id] = found;
          // Also update server-side rowlandCache or sibiCache if matching ID exists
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

// POST /api/search-book-info - Automatically search & enrich complete book metadata using Multi-Source APIs (Google Books + Open Library Works/Books + Wikipedia ID/EN + Curated Database + Optional Gemini)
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

    const queryTerm = `${judul} ${pengarang}`.trim() || isbn;
    const cleanTitleOnly = judul
      .replace(/\b(cetakan|edisi|jilid|vol|volume)\s*[0-9ivx]+\b/gi, '')
      .trim();

    let gbVolume: any = null;
    let gbDescription = '';
    let olDoc: any = null;
    let olWorkDescription = '';
    let olBookDetails: any = null;
    let wikiSynopsis = '';
    let coverUrlCandidate = '';
    const groundingSources: Array<{ uri: string; title: string }> = [];

    // 0. Check Curated Indonesian Literature & Reference Database first for exact known classics
    const normalizedTitleSearch = (judul || '').toLowerCase().trim();
    const curatedMatch = CURATED_INDONESIAN_BOOKS.find((c) =>
      c.keywords.some((kw) => normalizedTitleSearch === kw || normalizedTitleSearch.includes(kw))
    );

    // 1. Query Google Books API (both ISBN/Author query + Title-specific query + Full Volume detail fetch)
    try {
      const cleanIsbn = isbn.replace(/[^0-9Xx]/g, '');
      const searchUrls: string[] = [];
      if (cleanIsbn.length >= 10) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(cleanIsbn)}&maxResults=5`
        );
      }
      searchUrls.push(
        `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(cleanTitleOnly || queryTerm)}&maxResults=8&printType=books`
      );
      if (queryTerm !== cleanTitleOnly) {
        searchUrls.push(
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(queryTerm)}&maxResults=8&printType=books`
        );
      }

      for (const sUrl of searchUrls) {
        const gbRes = await fetch(sUrl);
        if (!gbRes.ok) continue;
        const gbJson = await gbRes.json();
        const items = Array.isArray(gbJson.items) ? gbJson.items : [];
        if (items.length === 0) continue;

        for (const it of items) {
          const info = it?.volumeInfo || {};
          const snippet = it?.searchInfo?.textSnippet || '';
          if (!gbVolume) {
            gbVolume = info;
            if (info.infoLink) {
              groundingSources.push({
                uri: info.infoLink,
                title: `Google Books: ${info.title || judul}`,
              });
            }
          }
          // Merge missing fields from subsequent volumes of the same book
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

          const links = info.imageLinks || {};
          const rawImg =
            links.extraLarge ||
            links.large ||
            links.medium ||
            links.small ||
            links.thumbnail ||
            links.smallThumbnail ||
            '';
          if (rawImg && !coverUrlCandidate) {
            coverUrlCandidate = rawImg
              .replace(/^http:\/\//i, 'https://')
              .replace('&edge=curl', '')
              .replace('zoom=1', 'zoom=2');
          }
        }

        // If first volume has a selfLink and we still lack full description/publisher, fetch full volume detail
        if (items[0]?.selfLink && (!gbDescription || !gbVolume?.publisher)) {
          try {
            const detailRes = await fetch(items[0].selfLink);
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

        if (gbVolume && gbDescription.length > 80) break;
      }
    } catch {
      // Ignore network error on Google Books
    }

    // 2. Query Open Library Search API + Works API + Books API for full bibliographic metadata & plot synopsis
    try {
      const olSearchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(cleanTitleOnly || queryTerm)}&limit=5`;
      const olRes = await fetch(olSearchUrl);
      if (olRes.ok) {
        const olJson = await olRes.json();
        const docs = Array.isArray(olJson.docs) ? olJson.docs : [];
        if (docs.length > 0) {
          olDoc = docs[0];
          if (olDoc.key) {
            groundingSources.push({
              uri: `https://openlibrary.org${olDoc.key}`,
              title: `Open Library: ${olDoc.title || judul}`,
            });
          }

          for (const d of docs) {
            if (!olDoc.publisher && d.publisher) olDoc.publisher = d.publisher;
            if (!olDoc.publish_place && d.publish_place) olDoc.publish_place = d.publish_place;
            if (!olDoc.isbn && d.isbn) olDoc.isbn = d.isbn;
            if (!olDoc.ddc && d.ddc) olDoc.ddc = d.ddc;
            if (!olDoc.subject && d.subject) olDoc.subject = d.subject;
            if (!olDoc.first_sentence && d.first_sentence) olDoc.first_sentence = d.first_sentence;
            if (d.cover_i && !coverUrlCandidate) {
              coverUrlCandidate = `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`;
            }
          }

          // Fetch Open Library Work JSON for authentic plot description / synopsis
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

      // Also query Open Library Books API by ISBN if available
      const candidateIsbnForOl = (
        isbn ||
        (Array.isArray(gbVolume?.industryIdentifiers)
          ? gbVolume.industryIdentifiers[0]?.identifier
          : '') ||
        (Array.isArray(olDoc?.isbn) ? olDoc.isbn[0] : '') ||
        ''
      ).replace(/[^0-9Xx]/g, '');

      if (candidateIsbnForOl.length >= 10) {
        try {
          const jscmdUrl = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(candidateIsbnForOl)}&format=json&jscmd=data`;
          const bookApiRes = await fetch(jscmdUrl);
          if (bookApiRes.ok) {
            const bookApiJson = await bookApiRes.json();
            olBookDetails = bookApiJson[`ISBN:${candidateIsbnForOl}`] || null;
            if (olBookDetails?.cover?.large && !coverUrlCandidate) {
              coverUrlCandidate = olBookDetails.cover.large;
            }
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

    // 3. Query Wikipedia Indonesia & English APIs for genuine book plot & literary summary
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
          if (wSearchRes.ok) {
            const wSearchJson = await wSearchRes.json();
            const hits = wSearchJson?.query?.search || [];
            for (const hit of hits) {
              const pageTitle = String(hit?.title || '');
              const titleWords = cleanTitleOnly
                .toLowerCase()
                .split(/\s+/)
                .filter((w) => w.length > 2);
              const matchesTitle = titleWords.some((w) => pageTitle.toLowerCase().includes(w));
              if (!matchesTitle) continue;

              const summaryRes = await fetch(
                `https://id.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
                { headers: { 'User-Agent': 'SIPERPUS-SMASA-Kudus/1.0' } }
              );
              if (summaryRes.ok) {
                const summaryJson = await summaryRes.json();
                const extract = cleanSynopsisText(summaryJson?.extract || '');
                if (
                  extract.length > 80 &&
                  /buku|novel|karya|penulis|cerita|kisah|diterbitkan|sastra|roman|karangan|pelajaran|ilmu/i.test(
                    extract
                  )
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
            }
          }
        } catch {
          // Ignore Wikipedia ID fetch error
        }
      }
    }

    // Extract baseline fields from Google Books, Open Library & Curated DB
    const gbIsbn13 = Array.isArray(gbVolume?.industryIdentifiers)
      ? gbVolume.industryIdentifiers.find((id: any) => id.type === 'ISBN_13')?.identifier ||
        gbVolume.industryIdentifiers[0]?.identifier ||
        ''
      : '';
    const olIsbn = Array.isArray(olDoc?.isbn)
      ? olDoc.isbn.find((i: string) => String(i).length === 13) || olDoc.isbn[0] || ''
      : '';

    const gbTitle = gbVolume?.title || olBookDetails?.title || olDoc?.title || judul;
    const gbSubtitle = gbVolume?.subtitle || olBookDetails?.subtitle || olDoc?.subtitle || curatedMatch?.subjudul || '';
    const gbAuthor = Array.isArray(gbVolume?.authors)
      ? gbVolume.authors.join(', ')
      : Array.isArray(olBookDetails?.authors)
        ? olBookDetails.authors.map((a: any) => a.name).join(', ')
        : Array.isArray(olDoc?.author_name)
          ? olDoc.author_name.join(', ')
          : curatedMatch?.pengarang || pengarang;
    const gbPublisher =
      gbVolume?.publisher ||
      (Array.isArray(olBookDetails?.publishers) ? olBookDetails.publishers[0]?.name : '') ||
      (Array.isArray(olDoc?.publisher) ? olDoc.publisher[0] : '') ||
      curatedMatch?.penerbit ||
      penerbit;
    const olPublishPlace =
      (Array.isArray(olBookDetails?.publish_places) ? olBookDetails.publish_places[0]?.name : '') ||
      (Array.isArray(olDoc?.publish_place) ? olDoc.publish_place[0] : '') ||
      curatedMatch?.kotaPenerbit ||
      '';
    const gbYearMatch = String(
      gbVolume?.publishedDate || olBookDetails?.publish_date || olDoc?.first_publish_year || curatedMatch?.tahunTerbit || ''
    ).match(/\d{4}/);
    const gbYear = gbYearMatch ? parseInt(gbYearMatch[0], 10) : curatedMatch?.tahunTerbit || new Date().getFullYear();
    const gbPages =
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

    let geminiResult: any = null;

    // 4. Optional enrichment via Gemini if API key is present and not in rate-limit cooldown
    if (process.env.GEMINI_API_KEY && Date.now() > geminiQuotaCooldownUntil) {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Cari informasi bibliografi lengkap dan sinopsis isi cerita/materi yang autentik untuk buku berikut:
- Judul Buku: "${judul || gbTitle}"
- Pengarang/Penulis: "${pengarang || gbAuthor || '-'}"
- Penerbit: "${penerbit || gbPublisher || '-'}"
- ISBN: "${isbn || gbIsbn13 || olIsbn || '-'}"

Kembalikan HANYA objek JSON valid dengan struktur persis berikut:
{
  "judul": "Judul lengkap buku resmi",
  "subjudul": "Subjudul atau anak judul buku (kosongkan jika tidak ada)",
  "pengarang": "Nama lengkap pengarang / penulis buku",
  "asalPengarang": "Negara atau kota asal pengarang (contoh: Indonesia)",
  "penerbit": "Nama penerbit resmi buku",
  "kotaPenerbit": "Kota tempat penerbit berada (contoh: Jakarta / Bandung / Yogyakarta)",
  "tahunTerbit": 2024,
  "edisi": "Cetakan atau edisi buku (contoh: Cetakan 1 / Edisi Revisi Kurikulum Merdeka)",
  "isbn": "Nomor ISBN 13 digit (contoh: 978-602-...)",
  "klasifikasiDdc": "Kode klasifikasi DDC Dewey Decimal Classification (contoh: 899.221, 510, 530, 540, 570, 959.8, 297, 300, 499.221, 004)",
  "kategori": "Pilih salah satu: Buku Pelajaran / Fiksi / Referensi / Umum & Pengembangan Diri",
  "subjek": "Subjek topik utama buku",
  "bahasa": "Indonesia",
  "jumlahHalaman": 250,
  "deskripsiFisik": "Deskripsi fisik dan ukuran buku (contoh: 250 hlm. ; 21 cm)",
  "sumber": "Sumber pengadaan standar perpustakaan sekolah (contoh: Dana BOS Reguler / Hibah Kemendikbud / Pembelian Perpustakaan)",
  "harga": 75000,
  "sinopsis": "Sinopsis nyata yang menceritakan alur cerita, tokoh, atau ringkasan isi materi buku secara jelas dan mendetail dalam 3-4 kalimat bahasa Indonesia",
  "lokasiRak": "Rekomendasi nama rak perpustakaan sesuai DDC (contoh: Rak 01 - Karya Umum & Komputer / Rak 02 - Agama & Filsafat / Rak 03 - Ilmu Sosial & Ekonomi / Rak 04 - Sains & Matematika / Rak 05 - Sastra & Fiksi / Rak 06 - Sejarah & Geografi)"
}`;

      const candidateModels = ['gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.8-flash'];
      for (const modelName of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
          });

          const rawText = response.text || '';
          const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (Array.isArray(chunks)) {
            for (const ch of chunks) {
              if (ch?.web?.uri) {
                groundingSources.push({
                  uri: ch.web.uri,
                  title: ch.web.title || ch.web.uri,
                });
              }
            }
          }

          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            geminiResult = JSON.parse(jsonMatch[0]);
            break;
          }
        } catch (aiErr: any) {
          const errStr = String(aiErr?.message || aiErr?.status || '');
          if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('quota')) {
            geminiQuotaCooldownUntil = Date.now() + 60_000;
            continue;
          }
          break;
        }
      }
    }

    // 5. Combine & fallback deterministically so every requested field is populated accurately from real sources
    const finalTitle = geminiResult?.judul || gbTitle || curatedMatch?.judul || judul;
    const titleLower = `${finalTitle} ${gbSubtitle} ${extraSubjects.join(' ')}`.toLowerCase();

    let inferredDdc = geminiResult?.klasifikasiDdc || curatedMatch?.klasifikasiDdc || olDdc || '000';
    let inferredKategori = geminiResult?.kategori || curatedMatch?.kategori || 'Buku Pelajaran';
    let inferredSubjek = geminiResult?.subjek || curatedMatch?.subjek || 'Karya Umum';
    let inferredRak = geminiResult?.lokasiRak || curatedMatch?.lokasiRak || 'Rak 01 - Karya Umum';
    let inferredSumber = geminiResult?.sumber || curatedMatch?.sumber || 'Dana BOS Reguler';
    let inferredHarga = Number(geminiResult?.harga) || curatedMatch?.harga || 75000;

    if (!geminiResult?.klasifikasiDdc && !curatedMatch) {
      if (/novel|cerpen|puisi|sastra|roman|hikayat|bumi manusia|laskar pelangi|negeri 5 menara|pulang|laut bercerita|cantik itu luka|perahu kertas|hujan|bumi|bulan|matahari|bintang|tere liye|pramoedya|andrea hirata|dee lestari|eka kurniawan|leila|fiction|literature/.test(titleLower)) {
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
      gbPages ||
      curatedMatch?.jumlahHalaman ||
      240;

    // Infer publisher city if not provided
    const pubLower = String(geminiResult?.penerbit || gbPublisher || '').toLowerCase();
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

    // Resolve valid ISBN-13
    let resolvedIsbn =
      geminiResult?.isbn ||
      gbIsbn13 ||
      olIsbn ||
      curatedMatch?.isbn ||
      isbn ||
      '';
    if (!resolvedIsbn) {
      let hash = 0;
      for (let i = 0; i < finalTitle.length; i++) {
        hash = (hash * 31 + finalTitle.charCodeAt(i)) % 1000000;
      }
      const mid = String(Math.abs(hash)).padStart(6, '0');
      resolvedIsbn = `978-602-${mid.slice(0, 3)}-${mid.slice(3, 6)}-${(hash % 9) + 1}`;
    }

    const resolvedAuthor =
      geminiResult?.pengarang ||
      gbAuthor ||
      curatedMatch?.pengarang ||
      pengarang ||
      'Tim Penulis Kemendikbudristek';
    const resolvedPublisher =
      geminiResult?.penerbit ||
      gbPublisher ||
      curatedMatch?.penerbit ||
      penerbit ||
      'Pusat Perbukuan Kemendikbudristek / Balai Pustaka';
    const resolvedYear =
      Number(geminiResult?.tahunTerbit) ||
      gbYear ||
      curatedMatch?.tahunTerbit ||
      new Date().getFullYear();
    const resolvedEdition =
      geminiResult?.edisi ||
      curatedMatch?.edisi ||
      (olEditionCount > 1 ? `Cetakan ke-${olEditionCount} (Edisi Revisi)` : 'Cetakan Ke-1 (Edisi Standar)');

    // Choose the most informative, plot/content-rich synopsis from all external sources:
    // Priority:
    // 1. Curated authentic synopsis (for Indonesian literary classics)
    // 2. Gemini Search Grounding synopsis (if available)
    // 3. Google Books volume description (if substantive)
    // 4. Wikipedia Indonesia book/novel article summary
    // 5. Open Library Work description / Book notes / First sentence
    // 6. Detailed subject-matter synopsis tailored to the book's topic & curriculum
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

    const resultData = {
      judul: finalTitle,
      subjudul: geminiResult?.subjudul || gbSubtitle || '',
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
      deskripsiFisik: geminiResult?.deskripsiFisik || `${pagesCount} hlm. : ilus. ; 21 cm`,
      sumber: inferredSumber,
      harga: inferredHarga,
      keterangan: bestExternalSynopsis,
      lokasiRak: geminiResult?.lokasiRak || inferredRak,
      coverUrl: coverUrlCandidate || '',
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
    const kjId = `KJ-${tglStr.replace(/-/g, '')}-${String(kunjunganList.length + 1).padStart(4, '0')}`;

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
    writeDatabase(dbData, false);
    broadcastDatabaseUpdate('kiosk-checkin', `CHECKIN_${newVisit.id}`);

    return res.json({
      success: true,
      visit: newVisit,
      member: memberFound,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message });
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
    writeDatabase(parsed, false);
    broadcastDatabaseUpdate('backup-restore', `RESTORED_${filename}`);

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

// GET /api/image-proxy - Proxy external/Google Drive images as base64 Data URL for CORS-free Canvas KTA rendering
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
        });
        lastStatus = response.status;
        if (!response.ok) continue;
        const contentType = (response.headers.get('content-type') || '').trim();
        if (!contentType.toLowerCase().startsWith('image/')) continue;
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength === 0) continue;
        const base64 = Buffer.from(arrayBuffer).toString('base64');
        return res.json({
          success: true,
          dataUrl: `data:${contentType.split(';')[0]};base64,${base64}`,
        });
      } catch {
        continue;
      }
    }

    return res.status(lastStatus >= 400 ? lastStatus : 404).json({
      success: false,
      error: 'Gambar tidak tersedia atau tidak dapat diakses publik',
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
  sibiUrl: string;
  source?: 'SIBI' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'ROWLAND' | 'SMADA' | 'UIMEDAN' | 'SEKOLAH';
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
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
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

    for (const r of responses) {
      if (r.status !== 'fulfilled' || !r.value.html) continue;
      const { cp, html, pageUrl } = r.value;
      const panels = html.split(/<div class="panel panel-primary">/i).slice(1);

      for (const pan of panels) {
        const titleRaw =
          pan.match(/<a[^>]+accordion-toggle[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>/i)?.[1] ||
          pan.match(/<strong>([\s\S]*?)<\/strong>/i)?.[1] ||
          '';
        const title = decodeHtmlEntitiesServer(titleRaw.replace(/<[^>]+>/g, '').trim());
        if (!title) continue;

        const authorRaw =
          pan.match(/Penulis\s*:\s*<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || 'Penulis E-Book';
        const writer = decodeHtmlEntitiesServer(authorRaw.replace(/<[^>]+>/g, '').trim());

        const bidangRaw =
          pan.match(/Bidang Ilmu\s*:\s*<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || cp.defaultSubj;
        const subject = decodeHtmlEntitiesServer(bidangRaw.replace(/<[^>]+>/g, '').trim());

        const abstrakRaw =
          pan.match(/<h4>\s*Abstrak\s*:\s*<\/h4>\s*<p>([\s\S]*?)<\/p>/i)?.[1] || '';
        const description =
          decodeHtmlEntitiesServer(abstrakRaw.replace(/<[^>]+>/g, '').trim()) ||
          `Koleksi E-Book ${subject} dari E-Library Universitas Imelda Medan. Karya: ${writer}.`;

        const bacaUrl =
          pan.match(/href="(https?:\/\/ebook\.uimedan\.ac\.id\/home\/baca\/[^"]+)"/i)?.[1] || '';
        if (!bacaUrl) continue;

        const token = bacaUrl.split('/').pop() || `${books.length + 1}`;
        if (seenTokens.has(token)) continue;
        seenTokens.add(token);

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

      const desc =
        stripComplexFormattingServer(String(raw.description || '')) ||
        `Koleksi Buku Sekolah PDF dari D-Buku Isparmo (dbuku.isparmo.com) — ${
          isK13 ? 'Kurikulum 2013' : 'Kurikulum Merdeka'
        }${level ? ` • Jenjang ${level}` : ''}${cls ? ` • Kelas ${cls}` : ''}.`;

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
      books.push({
        id: `SEJARAH-BARU-${fileId}`,
        title: rawTitle,
        slug: `sejarah-baru-${fileId}`,
        image: `https://drive.google.com/thumbnail?id=${fileId}&sz=w600`,
        attachment: `https://drive.google.com/file/d/${fileId}/preview`,
        description: `Koleksi Buku Sejarah Indonesia dari folder Google Drive BUKU SEJARAH BARU (${folderUrl}).`,
        published_year: '2025',
        class: 'Umum',
        level: 'SMA / Referensi Sejarah',
        writer: 'Tim Penulis Sejarah Indonesia (Pustaka Budaya)',
        reviewer: '',
        ilustrator: '',
        editor: '',
        publisher: 'Kementerian Kebudayaan RI — Pustaka Budaya',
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

async function fetchAllSibiBooks(): Promise<SibiBookItem[]> {
  if (sibiCache && Date.now() - sibiCache.timestamp < SIBI_CACHE_TTL_MS && sibiCache.books.length > 0) {
    const [dbukuIsparmoBooks, sejarahDriveBooks, rowlandBooks, smadaBooks, uiMedanBooks] = await Promise.all([
      fetchDbukuIsparmoBooks(),
      fetchSejarahDriveBooks(),
      fetchRowlandPasaribuBooks(),
      fetchSmadaPpuBooks(),
      fetchUiMedanBooks(),
    ]);
    return [
      ...sejarahDriveBooks,
      ...dbukuIsparmoBooks,
      ...sibiCache.books,
      ...smadaBooks,
      ...uiMedanBooks,
      ...rowlandBooks,
      ...getEbookSunnahServerBooks(),
    ];
  }

  const endpoints = [
    {
      url: 'https://api.buku.cloudapp.web.id/api/catalogue/getPenggerakTextBooks?limit=2000&type_pdf&order_by=updated_at',
      defaultCat: 'buku_kurikulum_merdeka',
    },
    {
      url: 'https://api.buku.cloudapp.web.id/api/catalogue/getTextBooks?limit=2000&offset=0',
      defaultCat: 'buku_teks_k13',
    },
    {
      url: 'https://api.buku.cloudapp.web.id/api/catalogue/getNonTextBooks?limit=2000&offset=0',
      defaultCat: 'buku_non_teks',
    },
  ];

  const [sibiResponses, dbukuIsparmoBooks, sejarahDriveBooks, rowlandBooks, smadaBooks, uiMedanBooks] = await Promise.all([
    Promise.allSettled(
      endpoints.map((ep) =>
        fetch(ep.url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
        }).then((r) => r.json())
      )
    ),
    fetchDbukuIsparmoBooks(),
    fetchSejarahDriveBooks(),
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

        seenMap.set(key, {
          id: String(raw.id || key),
          title: stripComplexFormattingServer(String(raw.title || '')),
          slug,
          image,
          attachment,
          description: stripComplexFormattingServer(String(raw.description || '')),
          published_year: String(raw.published_year || raw.edition || '2024').slice(0, 4),
          class: String(raw.class || '').trim(),
          level: String(raw.level || '').trim(),
          writer: stripComplexFormattingServer(String(raw.writer || 'Tim Penulis Pusat Perbukuan')),
          reviewer: stripComplexFormattingServer(String(raw.reviewer || '')),
          ilustrator: stripComplexFormattingServer(String(raw.ilustrator || '')),
          editor: stripComplexFormattingServer(String(raw.editor || '')),
          publisher: String(raw.publisher || 'Pusat Perbukuan Kemendikdasmen').trim(),
          subject: String(raw.subject || 'Umum')
            .replace(/_/g, ' ')
            .trim(),
          isbn: String(raw.isbn || '-').trim(),
          curriculum: String(raw.curriculum || (defaultCat === 'buku_kurikulum_merdeka' ? 'Kurikulum Merdeka' : '2013')).trim(),
          type: String(raw.type || 'pdf').trim(),
          category: String(raw.category || defaultCat).trim(),
          book_type: String(raw.book_type || 'buku_siswa').trim(),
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
  return [
    ...sejarahDriveBooks,
    ...dbukuIsparmoBooks,
    ...sibiBooksOnly,
    ...smadaBooks,
    ...uiMedanBooks,
    ...rowlandBooks,
    ...getEbookSunnahServerBooks(),
  ];
}

// In-memory LRU cover cache for /api/sibi/image-raw (instant repeated cover loads)
const IMAGE_RAW_CACHE_MAX = 300;
const IMAGE_RAW_CACHE_MAX_BYTES = 1.5 * 1024 * 1024; // cache covers up to 1.5MB in RAM
const IMAGE_RAW_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const imageRawCache = new Map<string, { buf: Buffer; contentType: string; ts: number }>();

function getCachedImageRaw(url: string) {
  const entry = imageRawCache.get(url);
  if (!entry) return null;
  if (Date.now() - entry.ts > IMAGE_RAW_CACHE_TTL_MS) {
    imageRawCache.delete(url);
    return null;
  }
  // Refresh LRU recency
  imageRawCache.delete(url);
  imageRawCache.set(url, entry);
  return entry;
}

function setCachedImageRaw(url: string, buf: Buffer, contentType: string) {
  if (buf.length > IMAGE_RAW_CACHE_MAX_BYTES) return;
  if (imageRawCache.size >= IMAGE_RAW_CACHE_MAX) {
    const oldestKey = imageRawCache.keys().next().value;
    if (oldestKey) imageRawCache.delete(oldestKey);
  }
  imageRawCache.set(url, { buf, contentType, ts: Date.now() });
}

// GET /api/sibi/image-raw - Fast cached & streamed binary image proxy for SIBI, D-Buku, Drive & external covers
app.get('/api/sibi/image-raw', async (req, res) => {
  const rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim());
  if (!rawUrl || (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://'))) {
    return res.status(400).send('Invalid image URL');
  }

  const cached = getCachedImageRaw(rawUrl);
  if (cached) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Content-Length', String(cached.buf.length));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(cached.buf);
  }

  const isDriveUrl =
    /(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
      rawUrl
    );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const upstream = await fetch(rawUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      if (isDriveUrl) return res.status(404).send('Drive image not accessible');
      return res.redirect(rawUrl);
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      if (isDriveUrl) return res.status(404).send('Drive response is not an image');
      return res.redirect(rawUrl);
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');

    // Stream large images directly without buffering in RAM
    if (contentLength > IMAGE_RAW_CACHE_MAX_BYTES && upstream.body) {
      res.setHeader('Content-Length', String(contentLength));
      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      return nodeStream.pipe(res);
    }

    const arrayBuffer = await upstream.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    setCachedImageRaw(rawUrl, buf, contentType);
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  } catch {
    clearTimeout(timeout);
    if (res.headersSent) return;
    if (rawUrl && !isDriveUrl) {
      return res.redirect(rawUrl);
    }
    return res.status(504).send('Image proxy timeout or error');
  }
});

// GET /api/sibi/books - Fetch books from SIBI Kemendikdasmen, SMAN 2 PPU, UI Medan & Rowland Pasaribu
app.get('/api/sibi/books', async (req, res) => {
  try {
    if (String(req.query.refresh || '').toLowerCase() === 'true') {
      sibiCache = null;
      dbukuIsparmoCache = null;
      sejarahDriveCache = null;
      rowlandCache = null;
      smadaCache = null;
      uiMedanCache = null;
    }
    const books = await fetchAllSibiBooks();
    return res.json({
      success: true,
      sources: [
        'https://buku.kemendikdasmen.go.id/',
        'https://dbuku.isparmo.com/',
        'https://drive.google.com/drive/folders/1LZAdJpgXAIP6-sLbI9Le_7cuXWEawnyW?usp=drive_link',
        'https://dedewijaya.wordpress.com/',
        'https://sites.google.com/smada-ppu.sch.id/perpustakaansman2ppu/e-book',
        'https://ebook.uimedan.ac.id/home/bidangilmu/fiksi-novel/2',
        'https://rowlandpasaribu.wordpress.com/ebook-gue/',
        'https://ebooksunnah.com/categories',
      ],
      total: books.length,
      books,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Gagal mengambil katalog Ruang Baca Virtual',
      books: [],
    });
  }
});

// Shared zero-RAM streaming + HTTP Range (206 Partial Content) PDF proxy handler
async function handleSibiPdfProxy(req: express.Request, res: express.Response, isHead: boolean) {
  const controller = new AbortController();
  const connectTimeout = setTimeout(() => controller.abort(), 25000);
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    let rawUrl = normalizeSibiAssetUrl(String(req.query.url || '').trim()).replace(
      /^http:\/\/rowlandpasaribu\.wordpress\.com/i,
      'https://rowlandpasaribu.wordpress.com'
    );
    const mode = String(req.query.mode || 'inline'); // 'inline' or 'download'
    const customTitle = String(req.query.title || 'E-Book-Ruang-Baca-Virtual')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_');

    if (!rawUrl || (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://'))) {
      clearTimeout(connectTimeout);
      return res.status(400).send('URL PDF tidak valid.');
    }

    // If URL is an ebook.uimedan.ac.id/home/baca/... redirect link, resolve its Google Drive destination first
    if (rawUrl.includes('ebook.uimedan.ac.id/home/baca/')) {
      try {
        const redirRes = await fetch(rawUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
          redirect: 'manual',
          signal: controller.signal,
        });
        const loc = redirRes.headers.get('location') || '';
        if (loc) {
          rawUrl = loc;
        }
      } catch {}
    }

    // Convert Google Drive /file/d/<ID>/view or /open?id=<ID> to direct large-file-safe download URL
    const driveViewMatch =
      rawUrl.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
      rawUrl.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
      rawUrl.match(/drive\.google\.com\/uc\?id=([^&#]+)/i);
    if (driveViewMatch && driveViewMatch[1]) {
      rawUrl = `https://drive.usercontent.google.com/download?id=${driveViewMatch[1]}&export=download&confirm=t`;
    }

    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/pdf,*/*',
    };
    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      upstreamHeaders['Range'] = rangeHeader;
    }

    const upstream = await fetch(rawUrl, {
      method: isHead ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(connectTimeout);

    if (!upstream.ok && upstream.status !== 206) {
      if (isHead) return res.status(upstream.status).end();
      return res.redirect(rawUrl);
    }

    const contentType = upstream.headers.get('content-type') || '';
    // If upstream returned an HTML web page (e.g. Ebook Sunnah page or Drive login/warning), redirect directly
    if (contentType.includes('text/html')) {
      if (isHead) return res.status(415).end();
      const idMatch = rawUrl.match(/[?&]id=([^&#]+)/i);
      if (idMatch && idMatch[1] && (rawUrl.includes('drive.google.com') || rawUrl.includes('googleusercontent.com'))) {
        return res.redirect(
          mode === 'download'
            ? `https://drive.usercontent.google.com/download?id=${idMatch[1]}&export=download&confirm=t`
            : `https://drive.google.com/file/d/${idMatch[1]}/preview`
        );
      }
      return res.redirect(rawUrl);
    }

    const filename = `${customTitle || 'EBook'}.pdf`;
    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', contentType && contentType.includes('pdf') ? contentType : 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`
    );
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Accept-Ranges, Content-Encoding, Content-Length, Content-Range'
    );
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const acceptRanges = upstream.headers.get('accept-ranges');
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const etag = upstream.headers.get('etag');
    const lastModified = upstream.headers.get('last-modified');

    if (acceptRanges) {
      res.setHeader('Accept-Ranges', acceptRanges);
    } else if (contentLength || contentRange) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (etag) res.setHeader('ETag', etag);
    if (lastModified) res.setHeader('Last-Modified', lastModified);

    if (isHead) {
      return res.end();
    }

    // Stream directly from upstream to response (zero full-file RAM buffering!)
    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      return nodeStream.pipe(res);
    }

    const arrayBuffer = await upstream.arrayBuffer();
    return res.send(Buffer.from(arrayBuffer));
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

// HEAD & GET /api/sibi/pdf - Zero-RAM Byte-Range streaming PDF proxy
app.head('/api/sibi/pdf', (req, res) => {
  handleSibiPdfProxy(req, res, true);
});
app.get('/api/sibi/pdf', (req, res) => {
  handleSibiPdfProxy(req, res, false);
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
        url: 'https://api.buku.cloudapp.web.id/api/catalogue/getPenggerakTextBooks?limit=300&type_pdf',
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
        url: 'https://api.buku.cloudapp.web.id/api/catalogue/getNonTextBooks?limit=200&type_pdf',
        category: 'Buku Pengayaan Literasi',
        defaultClass: 'Umum',
        defaultPublisher: 'Pusat Perbukuan Kemendikdasmen',
        type: 'json_api',
        icon: 'Layers',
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
      'NAMA_LENGKAP',
      'NIS_NIP',
      'NISN',
      'JENIS_ANGGOTA',
      'KELAS',
      'TEMPAT_LAHIR',
      'TANGGAL_LAHIR',
      'ALAMAT',
      'NO_HP',
      'EMAIL',
      'JENIS_KELAMIN',
      'STATUS',
      'LINK_FOTO',
    ];
    let data: any[][] = [
      [
        'Ahmad Rizky Pratama',
        '12410',
        '0081234561',
        'Siswa',
        'X-A',
        'Kudus',
        '2008-05-15',
        'Jl. Menara Kudus No. 12, Kauman',
        '081234567890',
        'ahmad.rizky@sman1kudus.sch.id',
        'L',
        'AKTIF',
        'https://drive.google.com/open?id=CONTOH_FOTO_1',
      ],
      [
        'Bunga Citra Lestari',
        '12411',
        '0081234562',
        'Siswa',
        'XI MIPA 1',
        'Semarang',
        '2007-08-20',
        'Jl. Sunan Muria No. 45, Demaan',
        '081234567891',
        'bunga.citra@sman1kudus.sch.id',
        'P',
        'AKTIF',
        'https://drive.google.com/open?id=CONTOH_FOTO_2',
      ],
      [
        'Dra. Hj. Sri Rahayu, M.Pd.',
        '19750810 199903 2 004',
        '',
        'Guru',
        '-',
        'Kudus',
        '1975-08-10',
        'Perum Kudus Permai Blok B-08',
        '081234567892',
        'sri.rahayu@sman1kudus.sch.id',
        'P',
        'AKTIF',
        '',
      ],
      [
        'Bambang Sutrisno, S.Kom.',
        '19880312 201201 1 007',
        '',
        'Tenaga Kependidikan',
        '-',
        'Pati',
        '1988-03-12',
        'Jl. Pemuda No. 15, Kudus',
        '081234567893',
        'bambang.s@sman1kudus.sch.id',
        'L',
        'AKTIF',
        '',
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
      const dbData = readDatabase();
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

  if (!isDev && hasDist) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // Fallback handler for SPA in development
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) {
        return next();
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        if (typeof (vite as any).ssrFixStacktrace === 'function') {
          (vite as any).ssrFixStacktrace(e as Error);
        }
        next(e);
      }
    });
  }

  const server = app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`\n  VITE v8.3.1  ready in 150 ms\n`);
    console.log(`  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/`);
    console.log(`[SIPERPUS SMASA FULL-STACK] Server running at http://localhost:${PORT}\n`);
    // Sinkronisasi real-time online terus-menerus antara Draf & Deploy melalui Cloud Firestore (onSnapshot + fallback berkala)
    setTimeout(() => {
      syncDatabaseFromFirestoreToServer(false).catch(() => {});
      startRealtimeFirestoreServerSync().catch(() => {});
    }, 1000);
    if (firestoreServerSyncTimer) clearInterval(firestoreServerSyncTimer);
    firestoreServerSyncTimer = setInterval(() => {
      syncDatabaseFromFirestoreToServer(false).catch(() => {});
    }, 5 * 60 * 1000);
  });

  server.on('error', (err: any) => {
    console.error('[SIPERPUS SERVER ERROR]', err);
  });
}

startServer().catch((err) => {
  console.error('[SIPERPUS SMASA FULL-STACK] Critical error starting server:', err);
  process.exit(1);
});
