import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  Database,
  Cloud,
  RefreshCw,
  UploadCloud,
  Search,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Table,
  ShieldCheck,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import {
  FIREBASE_PROJECT_INFO,
  GOOGLE_FIRESTORE_CONSOLE_URL,
  GOOGLE_FIREBASE_AUTH_CONSOLE_URL,
  GOOGLE_SHEETS_NEW_URL,
  signInWithGoogle,
  signOutGoogle,
  syncUserProfileToFirestore,
  inspectFirestoreShards,
  FirestoreShardInspection,
} from '../services/firebaseClient';
import { exportToExcel, exportMultiSheetToCSV } from '../utils/exportImport';
import { LiveDataInspector } from '../components/LiveDataInspector';

interface GasCodeViewProps {
  dbState?: DatabaseState;
}

export const GasCodeView: React.FC<GasCodeViewProps> = ({ dbState }) => {
  const state = dbState || db.getState();
  const {
    buku,
    eksemplar,
    anggota,
    peminjaman,
    pengembalian,
    kunjungan,
    requestBuku = [],
    reservasiBuku = [],
    denda,
    users,
    pengarang = [],
    penerbit = [],
    kategori = [],
    subjek = [],
    rak = [],
    kelas = [],
    logs = [],
    settings,
  } = state;

  // Cloud Firestore & Shard Inspection State
  const [isSyncing, setIsSyncing] = useState(false);
  const [isGasSyncing, setIsGasSyncing] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(
    state.settings.googleAppsScriptUrl ||
      'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec'
  );
  const [shardReport, setShardReport] = useState<FirestoreShardInspection[] | null>(null);
  const [cloudNotice, setCloudNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const handleSyncToAppsScriptNow = async () => {
    setIsGasSyncing(true);
    setCloudNotice(null);
    try {
      const [, res, cloudOk] = await Promise.all([
        db.pushToServer(),
        db.pushToGoogleAppsScript(gasUrlInput),
        db.pushToFirestore(),
      ]);
      setCloudNotice({
        type: res.success ? 'success' : 'error',
        message: `${res.message}${cloudOk ? ' • Database Cloud Firestore juga tersinkron!' : ''}`,
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: err?.message || 'Gagal mengirim data ke Google Apps Script.',
      });
    } finally {
      setIsGasSyncing(false);
    }
  };


  const handleConnectGoogle = async () => {
    setIsSyncing(true);
    setCloudNotice(null);
    try {
      const fbUser = await signInWithGoogle();
      const curUser = db.getCurrentUser();
      await syncUserProfileToFirestore({
        firebaseUser: fbUser,
        role: curUser?.role || 'ADMIN',
        nomorAnggota: curUser?.username || 'ADM-001',
        kelas: curUser?.kelas || 'Pustakawan',
        nisNip: curUser?.nisNip || '-',
      });
      await db.pushAllShardsToFirestore();
      const report = await inspectFirestoreShards();
      setShardReport(report);
      setCloudNotice({
        type: 'success',
        message: `Terhubung sebagai ${fbUser.email}! Seluruh 6 shard database perpustakaan berhasil disinkronkan ke Google Cloud Firestore.`,
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: err?.message || 'Gagal menghubungkan akun Google Cloud Firestore.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushToGoogleCloud = async () => {
    setIsSyncing(true);
    setCloudNotice(null);
    try {
      await db.pushAllShardsToFirestore();
      const report = await inspectFirestoreShards();
      setShardReport(report);
      setCloudNotice({
        type: 'success',
        message: 'Seluruh tabel database berhasil disimpan ke Google Cloud Firestore!',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: err?.message || 'Gagal menyimpan database ke Google Cloud Firestore.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromGoogleCloud = async () => {
    setIsSyncing(true);
    setCloudNotice(null);
    try {
      await db.pullAllShardsFromFirestore();
      const report = await inspectFirestoreShards();
      setShardReport(report);
      setCloudNotice({
        type: 'success',
        message: 'Data terbaru berhasil dimuat dari Google Cloud Firestore!',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: err?.message || 'Gagal memuat database dari Google Cloud Firestore.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleInspectShards = async () => {
    setIsSyncing(true);
    setCloudNotice(null);
    try {
      const report = await inspectFirestoreShards();
      setShardReport(report);
      setCloudNotice({
        type: 'success',
        message: 'Status dokumen shard Google Cloud Firestore berhasil diperiksa secara real-time.',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: err?.message || 'Gagal memeriksa shard di Google Cloud Firestore.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const buildAllDatabaseSheetsForExport = () => [
    {
      sheetName: 'PENGATURAN_INFO',
      headers: ['PARAMETER_PENGATURAN', 'NILAI_PENGATURAN_DAN_INFORMASI'],
      data: Object.entries(settings || {}).map(([key, val]) => [
        key,
        Array.isArray(val)
          ? val.join(' | ')
          : typeof val === 'object' && val !== null
          ? JSON.stringify(val)
          : String(val ?? ''),
      ]),
    },
    {
      sheetName: 'BUKU',
      headers: ['ID', 'JUDUL', 'SUBJUDUL', 'PENGARANG', 'PENERBIT', 'KATEGORI', 'SUBJEK', 'ISBN', 'DDC', 'TAHUN', 'HARGA', 'SUMBER', 'STOK_TOTAL', 'TERSEDIA', 'SINOPSIS', 'COVER_URL'],
      data: buku.map((b) => [
        b.id,
        b.judul,
        b.subjudul || '',
        pengarang.find((p) => p.id === b.pengarangId)?.nama || '-',
        penerbit.find((p) => p.id === b.penerbitId)?.nama || '-',
        kategori.find((k) => k.id === b.kategoriId)?.nama || '-',
        subjek.find((s) => s.id === b.subjekId)?.nama || '-',
        b.isbn,
        b.klasifikasiDdc,
        b.tahunTerbit,
        b.harga || 0,
        b.sumber || '',
        eksemplar.filter((e) => e.bukuId === b.id).length,
        eksemplar.filter((e) => e.bukuId === b.id && e.status === 'TERSEDIA').length,
        b.keterangan || '',
        b.coverUrl || '',
      ]),
    },
    {
      sheetName: 'EKSEMPLAR',
      headers: ['ID_EKSEMPLAR', 'ID_BUKU', 'JUDUL_BUKU', 'NO_INDUK', 'BARCODE', 'RAK_ID', 'TAHUN_PENGADAAN', 'SUMBER', 'HARGA', 'KONDISI', 'STATUS'],
      data: eksemplar.map((e) => [
        e.id,
        e.bukuId,
        buku.find((b) => b.id === e.bukuId)?.judul || '-',
        e.nomorInduk,
        e.barcode,
        e.rakId,
        e.tahunPengadaan,
        e.sumberPengadaan || '-',
        e.harga || 0,
        e.kondisi,
        e.status,
      ]),
    },
    {
      sheetName: 'ANGGOTA',
      headers: ['ID_ANGGOTA', 'NO_ANGGOTA', 'NIS_NIP', 'NISN', 'NAMA', 'JENIS', 'KELAS', 'NO_HP', 'EMAIL', 'ALAMAT', 'MASA_BERLAKU', 'STATUS'],
      data: anggota.map((a) => [
        a.id,
        a.nomorAnggota,
        a.nisNip,
        a.nisn || '-',
        a.nama,
        a.jenisAnggota,
        a.kelas,
        a.noHp || '-',
        a.email || '-',
        a.alamat || '-',
        a.masaBerlaku,
        a.status,
      ]),
    },
    {
      sheetName: 'PENGGUNA',
      headers: ['ID_USER', 'USERNAME', 'PASSWORD', 'NAMA', 'ROLE', 'NIS_NIP', 'NISN', 'KELAS', 'EMAIL', 'STATUS'],
      data: users.map((u) => [
        u.id,
        u.username,
        u.password || '-',
        u.nama,
        u.role,
        u.nisNip || '-',
        u.nisn || '-',
        u.kelas || '-',
        u.email || '-',
        u.status,
      ]),
    },
    {
      sheetName: 'PEMINJAMAN',
      headers: ['NO_PINJAM', 'PEMINJAM', 'NO_ANGGOTA', 'KELAS', 'TGL_PINJAM', 'JATUH_TEMPO', 'JML_BUKU', 'RINCIAN_BUKU', 'STATUS'],
      data: peminjaman.map((p) => [
        p.nomorPeminjaman,
        p.namaAnggota,
        p.nomorAnggota,
        p.kelas,
        p.tanggalPinjam,
        p.tanggalJatuhTempo,
        p.jumlahBuku,
        (p.items || []).map((i) => `${i.judul} (${i.barcode})`).join('; '),
        p.status,
      ]),
    },
    {
      sheetName: 'PENGEMBALIAN',
      headers: ['NO_KEMBALI', 'TGL_KEMBALI', 'NO_PINJAM', 'PEMINJAM', 'JUDUL_BUKU', 'BARCODE', 'KONDISI', 'TERLAMBAT_HARI', 'TOTAL_DENDA'],
      data: pengembalian.map((r) => [
        r.nomorPengembalian,
        r.tanggalKembali,
        r.peminjamanId,
        r.namaAnggota,
        r.judulBuku,
        r.barcode,
        r.kondisiBuku,
        r.keterlambatanHari ?? (r as any).hariTerlambat ?? 0,
        r.totalDenda || 0,
      ]),
    },
    {
      sheetName: 'DENDA',
      headers: ['NO_DENDA', 'TGL_DENDA', 'PEMINJAM', 'JENIS', 'TOTAL', 'DIBAYAR', 'SISA', 'STATUS', 'KETERANGAN'],
      data: denda.map((d) => [
        d.nomorDenda,
        d.tanggalDenda,
        d.namaAnggota,
        d.jenisDenda,
        d.besarDenda,
        d.dendaDibayar,
        d.sisaDenda,
        d.status,
        d.keterangan || '',
      ]),
    },
    {
      sheetName: 'KUNJUNGAN',
      headers: ['TANGGAL', 'WAKTU', 'NO_ANGGOTA', 'NAMA', 'JENIS', 'KELAS_JABATAN', 'KEPERLUAN'],
      data: kunjungan.map((k) => [
        k.tanggal,
        k.waktuMasuk,
        k.nomorAnggota || '-',
        k.nama,
        k.jenisPengunjung || (k as any).jenisAnggota || '-',
        k.kelas || '-',
        k.keperluan,
      ]),
    },
    {
      sheetName: 'REQUEST_BUKU',
      headers: ['NO_REQUEST', 'TANGGAL', 'PENGUSUL', 'IDENTITAS', 'JENIS', 'KELAS_JABATAN', 'JUDUL_BUKU', 'PENGARANG', 'PENERBIT', 'STATUS', 'CATATAN_PETUGAS'],
      data: requestBuku.map((rb) => [
        rb.nomorRequest,
        rb.createdAt ? rb.createdAt.split('T')[0] : '-',
        rb.namaPengusul,
        rb.identitasPengusul || '-',
        rb.jenisPengusul,
        rb.kelasJabatan || '-',
        rb.judulBuku,
        rb.pengarang || '-',
        rb.penerbit || '-',
        rb.status,
        rb.catatanPetugas || '-',
      ]),
    },
    {
      sheetName: 'RESERVASI_BUKU',
      headers: ['NO_RESERVASI', 'TANGGAL', 'ANTREAN', 'PEMUSTAKA', 'KELAS', 'JUDUL_BUKU', 'BARCODE', 'ESTIMASI_TERSEDIA', 'STATUS'],
      data: reservasiBuku.map((rv) => [
        rv.nomorReservasi,
        rv.tanggalReservasi,
        rv.urutanAntrean,
        rv.namaAnggota,
        rv.kelas || '-',
        rv.judulBuku,
        rv.barcode || '-',
        rv.estimasiTersedia || '-',
        rv.status,
      ]),
    },
    {
      sheetName: 'PENGARANG',
      headers: ['ID', 'NAMA_PENGARANG', 'KETERANGAN'],
      data: pengarang.map((p) => [p.id, p.nama, p.keterangan || '']),
    },
    {
      sheetName: 'PENERBIT',
      headers: ['ID', 'NAMA_PENERBIT', 'KOTA', 'KETERANGAN'],
      data: penerbit.map((p) => [p.id, p.nama, p.kota || '-', p.keterangan || '']),
    },
    {
      sheetName: 'KATEGORI',
      headers: ['ID', 'NAMA_KATEGORI', 'KODE_KETERANGAN'],
      data: kategori.map((k) => [k.id, k.nama, k.kode || (k as any).keterangan || '-']),
    },
    {
      sheetName: 'SUBJEK',
      headers: ['ID', 'NAMA_SUBJEK', 'KODE_DDC', 'KETERANGAN'],
      data: subjek.map((s) => [s.id, s.nama, s.kodeDdc || '-', (s as any).keterangan || '-']),
    },
    {
      sheetName: 'RAK_LOKASI',
      headers: ['ID', 'KODE_RAK', 'NAMA_RAK', 'LOKASI', 'KETERANGAN'],
      data: rak.map((r) => [r.id, r.kodeRak, r.namaRak, r.lokasi, r.keterangan || '']),
    },
    {
      sheetName: 'KELAS_ROMBEL',
      headers: ['ID', 'NAMA_KELAS', 'TINGKAT', 'JURUSAN', 'WALI_KELAS'],
      data: kelas.map((kl) => [kl.id, kl.namaKelas, kl.tingkat, kl.jurusan, kl.waliKelas || '-']),
    },
    {
      sheetName: 'LOG_AKTIVITAS',
      headers: ['ID', 'WAKTU', 'USER', 'ROLE', 'MODUL', 'AKSI', 'DESKRIPSI'],
      data: logs.map((l) => [
        l.id,
        l.timestamp,
        l.userName || (l as any).namaUser || '-',
        l.role,
        l.modul,
        l.aktivitas || (l as any).aksi || '-',
        l.keterangan || (l as any).deskripsi || '-',
      ]),
    },
  ];

  const handleExportToGoogleSheets = () => {
    try {
      const filename = `DATABASE_LENGKAP_SIPERPUS_SMASA_${new Date().toISOString().split('T')[0]}`;
      exportToExcel(filename, buildAllDatabaseSheetsForExport());
      setCloudNotice({
        type: 'success',
        message: 'File Excel Lengkap (.xlsx - 18 Sheet: Data, Master, Informasi & Pengaturan) berhasil diunduh.',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: `Gagal mengunduh file Excel: ${err?.message || 'Kesalahan tidak diketahui'}`,
      });
    }
  };

  const handleDownloadJsonBackup = () => {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `BACKUP_LENGKAP_SIPERPUS_SMASA_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setCloudNotice({
        type: 'success',
        message: 'Backup Database Lengkap (.json - termasuk seluruh gambar logo, sampul buku & pengaturan) berhasil diunduh.',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: `Gagal mengunduh Backup JSON: ${err?.message || 'Kesalahan tidak diketahui'}`,
      });
    }
  };

  const handleExportFullDatabaseCSV = () => {
    try {
      const filename = `DATABASE_SIPERPUS_SMASA_${new Date().toISOString().split('T')[0]}`;
      exportMultiSheetToCSV(filename, buildAllDatabaseSheetsForExport());
      setCloudNotice({
        type: 'success',
        message: 'File CSV Gabungan (.csv - 18 Tabel) berhasil diunduh.',
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: `Gagal mengunduh CSV: ${err?.message || 'Kesalahan tidak diketahui'}`,
      });
    }
  };


  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-6 rounded-2xl border border-blue-800 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold mb-2">
              <Cloud className="w-3.5 h-3.5" />
              <span>Google Cloud Firestore & Google Sheets Database Integration</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black">
              Pusat Cek Database Google Cloud & Penjelajah Tabel Live
            </h2>
            <p className="mt-1 text-xs text-blue-100/80 leading-relaxed max-w-2xl">
              Periksa &amp; unduh seluruh data, informasi layanan, dan pengaturan perpustakaan lewat Google Firebase Console, Excel (.xlsx), CSV (.csv), maupun Backup JSON.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={GOOGLE_FIRESTORE_CONSOLE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Google Console</span>
            </a>
            <button
              onClick={handleExportToGoogleSheets}
              className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh Excel Lengkap (.xlsx)</span>
            </button>
            <button
              onClick={handleExportFullDatabaseCSV}
              className="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Unduh CSV (.csv)</span>
            </button>
            <button
              onClick={handleDownloadJsonBackup}
              className="px-3.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>Backup JSON (.json)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Notification Banner */}
      {cloudNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between shadow-xs ${
            cloudNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {cloudNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{cloudNotice.message}</span>
          </div>
          <button
            onClick={() => setCloudNotice(null)}
            className="text-slate-400 hover:text-slate-700 font-bold px-2"
          >
            ×
          </button>
        </div>
      )}

      {/* GOOGLE CLOUD DATABASE EXPLORER & LIVE CHECKER */}
      <div className="space-y-6">
          {/* Automatic Google Apps Script / Google Sheets Webhook Sync Banner */}
          <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-5 rounded-2xl border border-emerald-700/60 shadow-sm space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-white">
                      Sinkronisasi Otomatis ke Google Sheets &amp; Apps Script (AKTIF)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/30 text-emerald-200 border border-emerald-400/40">
                      AUTO-SYNC ON
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100/80">
                    Setiap perubahan data Buku, Eksemplar, Anggota, Sirkulasi, dan Kunjungan otomatis dikirim ke URL Google Apps Script Anda di latar belakang.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isGasSyncing}
                onClick={handleSyncToAppsScriptNow}
                className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-600 text-slate-950 font-extrabold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGasSyncing ? 'animate-spin' : ''}`} />
                <span>{isGasSyncing ? 'Mengirim ke Google Sheets...' : 'Kirim Semua Data ke Apps Script Sekarang'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 shrink-0">
                Endpoint Web App:
              </span>
              <input
                type="url"
                value={gasUrlInput}
                onChange={(e) => setGasUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 px-3 py-1.5 bg-slate-950/70 border border-emerald-600/40 rounded-lg text-emerald-200 font-mono text-[11px] focus:outline-emerald-400"
              />
            </div>
          </div>

          {/* Top Cards: Google Cloud Firestore Connection & Direct Links */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-blue-600" />
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Koneksi Google Cloud Firestore (Real-Time Database)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Database Anda dapat dicek langsung di konsol resmi Google Cloud / Firebase
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 ${
                    db.firebaseAuthUser
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      db.firebaseAuthUser ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  <span>
                    {db.firebaseAuthUser
                      ? `Terhubung (${db.firebaseAuthUser.email})`
                      : 'Siap Dihubungkan ke Akun Google'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 font-mono text-[11px]">
                <div>
                  <div className="text-slate-400 text-[10px] font-sans uppercase font-bold">
                    Google Cloud Project ID
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5">{FIREBASE_PROJECT_INFO.projectId}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px] font-sans uppercase font-bold">
                    Google Auth Domain
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5 truncate">
                    {FIREBASE_PROJECT_INFO.authDomain}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-slate-400 text-[10px] font-sans uppercase font-bold">
                    Firestore Database Instance ID
                  </div>
                  <div className="font-bold text-blue-900 mt-0.5 break-all">
                    {FIREBASE_PROJECT_INFO.databaseId}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={GOOGLE_FIRESTORE_CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Cek Data di Google Firebase Console</span>
                </a>

                <a
                  href={GOOGLE_FIREBASE_AUTH_CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>Cek Google Authentication</span>
                </a>

                <a
                  href={GOOGLE_SHEETS_NEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Buka Google Sheets Baru</span>
                </a>
              </div>
            </div>

            {/* Right Card: Actions to Sync & Inspect Shards */}
            <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 text-xs">
              <div className="space-y-3">
                <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2.5">
                  Sinkronisasi & Verifikasi Dokumen Google Cloud
                </h3>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Klik tombol di bawah ini untuk menghubungkan akun Google, mengirim data terbaru ke koleksi{' '}
                  <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-blue-700">
                    /library_shards
                  </code>{' '}
                  di Google Cloud Firestore, atau memeriksa status 6 shard secara langsung.
                </p>

                {db.firebaseAuthUser ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={handlePushToGoogleCloud}
                      className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>Simpan ke Google Cloud</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={handlePullFromGoogleCloud}
                      className="py-2.5 px-3 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>Muat dari Google Cloud</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={handleInspectShards}
                      className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Cek Status 6 Shard Cloud</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => signOutGoogle()}
                      className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Putuskan Akun Google</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleConnectGoogle}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>
                      {isSyncing
                        ? 'Menghubungkan ke Google...'
                        : 'Login Google & Sinkronkan Database ke Cloud'}
                    </span>
                  </button>
                )}
              </div>

              {/* Shard Report Preview */}
              {shardReport && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 font-bold text-[10px] text-slate-700 uppercase">
                    Hasil Cek Koleksi /library_shards di Google Firestore
                  </div>
                  <div className="divide-y divide-slate-200/70 max-h-40 overflow-y-auto text-[11px]">
                    {shardReport.map((sh) => (
                      <div key={sh.shardId} className="px-3 py-1.5 flex items-center justify-between bg-white">
                        <div>
                          <span className="font-mono font-bold text-blue-900">{sh.shardId}</span>
                          <span className="text-slate-500 text-[10px] ml-1.5">({sh.recordCount} item)</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            sh.exists
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {sh.exists ? `AKTIF (v${sh.version})` : sh.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Database Table Explorer */}
          <LiveDataInspector state={state} onNotice={setCloudNotice} />
        </div>
    </div>
  );
};
