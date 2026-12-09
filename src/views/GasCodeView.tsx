import React, { useState, useMemo } from 'react';
import {
  Code2,
  Copy,
  Check,
  FileCode,
  Download,
  ExternalLink,
  Sparkles,
  Database,
  Rocket,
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
import { GAS_FILES, GasFile } from '../services/gasCode';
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
import { exportToExcel, exportToCSV, exportMultiSheetToCSV } from '../utils/exportImport';
import { HorizontalSubmenuBar } from '../components/HorizontalSubmenuBar';

interface GasCodeViewProps {
  dbState?: DatabaseState;
}

type TableKey =
  | 'PENGATURAN_INFO'
  | 'BUKU'
  | 'EKSEMPLAR'
  | 'ANGGOTA'
  | 'PEMINJAMAN'
  | 'PENGEMBALIAN'
  | 'KUNJUNGAN'
  | 'REQUEST_BUKU'
  | 'RESERVASI_BUKU'
  | 'DENDA'
  | 'USERS'
  | 'PENGARANG'
  | 'PENERBIT'
  | 'KATEGORI'
  | 'SUBJEK'
  | 'RAK'
  | 'KELAS'
  | 'LOGS';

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

  const [selectedFile, setSelectedFile] = useState<GasFile>(GAS_FILES[0]);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [activeGuideTab, setActiveGuideTab] = useState<
    'explorer' | 'files' | 'architecture' | 'deployment'
  >('explorer');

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

  // Live Table Explorer State
  const [selectedTable, setSelectedTable] = useState<TableKey>('BUKU');
  const [tableSearch, setTableSearch] = useState('');

  const handleCopyCode = (filename: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedFile(filename);
    setTimeout(() => setCopiedFile(null), 3000);
  };

  const handleDownloadAllFiles = () => {
    const combined = GAS_FILES.map(
      (f) =>
        `// ==========================================\n// FILE: ${f.name}\n// ${f.description}\n// ==========================================\n\n${f.code}\n\n`
    ).join('\n');

    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SIPERPUS_SMASA_APPS_SCRIPT_BUNDLE.txt';
    link.click();
    URL.revokeObjectURL(url);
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

  const handleExportActiveTable = (format: 'xlsx' | 'csv') => {
    try {
      const filename = `TABEL_${selectedTable}_SMASA_${new Date().toISOString().split('T')[0]}`;
      if (format === 'xlsx') {
        exportToExcel(filename, [
          {
            sheetName: selectedTable,
            headers: tableData.headers,
            data: tableData.rows,
          },
        ]);
      } else {
        exportToCSV(filename, tableData.headers, tableData.rows);
      }
      setCloudNotice({
        type: 'success',
        message: `Tabel ${selectedTable} berhasil diunduh dalam format .${format.toUpperCase()}.`,
      });
    } catch (err: any) {
      setCloudNotice({
        type: 'error',
        message: `Gagal mengunduh tabel ${selectedTable}: ${err?.message || 'Kesalahan tidak diketahui'}`,
      });
    }
  };

  // Build rows for the Live Database Table Explorer
  const tableData = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    switch (selectedTable) {
      case 'BUKU': {
        const headers = ['ID Buku', 'Judul Buku', 'Pengarang', 'Kategori', 'ISBN', 'DDC', 'Total / Tersedia'];
        const rows = buku
          .filter(
            (b) =>
              !q ||
              b.judul.toLowerCase().includes(q) ||
              b.isbn.toLowerCase().includes(q) ||
              b.klasifikasiDdc.toLowerCase().includes(q) ||
              b.id.toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((b) => {
            const authName = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
            const catName = kategori.find((k) => k.id === b.kategoriId)?.nama || '-';
            const total = eksemplar.filter((e) => e.bukuId === b.id).length;
            const avail = eksemplar.filter((e) => e.bukuId === b.id && e.status === 'TERSEDIA').length;
            return [b.id, b.judul, authName, catName, b.isbn, b.klasifikasiDdc, `${avail} / ${total} Eks`];
          });
        return { headers, rows, totalCount: buku.length };
      }
      case 'EKSEMPLAR': {
        const headers = ['Barcode', 'No. Induk', 'Judul Buku', 'Lokasi Rak', 'Kondisi', 'Status'];
        const rows = eksemplar
          .filter((e) => {
            const bookTitle = buku.find((b) => b.id === e.bukuId)?.judul || '';
            return (
              !q ||
              e.barcode.toLowerCase().includes(q) ||
              e.nomorInduk.toLowerCase().includes(q) ||
              bookTitle.toLowerCase().includes(q) ||
              e.status.toLowerCase().includes(q)
            );
          })
          .slice(0, 50)
          .map((e) => {
            const bookTitle = buku.find((b) => b.id === e.bukuId)?.judul || '-';
            return [e.barcode, e.nomorInduk, bookTitle, e.rakId, e.kondisi, e.status];
          });
        return { headers, rows, totalCount: eksemplar.length };
      }
      case 'ANGGOTA': {
        const headers = ['No. Anggota', 'NIS / NIP', 'Nama Lengkap', 'Jenis', 'Kelas / Unit', 'Status'];
        const rows = anggota
          .filter(
            (a) =>
              !q ||
              a.nama.toLowerCase().includes(q) ||
              a.nomorAnggota.toLowerCase().includes(q) ||
              (a.nisNip && a.nisNip.toLowerCase().includes(q)) ||
              (a.kelas && a.kelas.toLowerCase().includes(q))
          )
          .slice(0, 50)
          .map((a) => [a.nomorAnggota, a.nisNip || '-', a.nama, a.jenisAnggota, a.kelas || '-', a.status]);
        return { headers, rows, totalCount: anggota.length };
      }
      case 'PEMINJAMAN': {
        const headers = ['No. Peminjaman', 'Peminjam', 'Kelas', 'Tgl Pinjam', 'Jatuh Tempo', 'Daftar Buku', 'Status'];
        const rows = peminjaman
          .filter(
            (p) =>
              !q ||
              p.nomorPeminjaman.toLowerCase().includes(q) ||
              p.namaAnggota.toLowerCase().includes(q) ||
              (p.kelas && p.kelas.toLowerCase().includes(q)) ||
              p.items.some((i) => i.judul.toLowerCase().includes(q) || i.barcode.toLowerCase().includes(q))
          )
          .slice(0, 50)
          .map((p) => [
            p.nomorPeminjaman,
            `${p.namaAnggota} (${p.nomorAnggota})`,
            p.kelas || '-',
            p.tanggalPinjam,
            p.tanggalJatuhTempo,
            p.items.map((i) => `${i.judul} (${i.barcode})`).join(', '),
            p.status,
          ]);
        return { headers, rows, totalCount: peminjaman.length };
      }
      case 'PENGEMBALIAN': {
        const headers = ['No. Kembali', 'Peminjam', 'Judul Buku', 'Barcode', 'Tgl Kembali', 'Terlambat', 'Denda'];
        const rows = pengembalian
          .filter(
            (r) =>
              !q ||
              r.nomorPengembalian.toLowerCase().includes(q) ||
              r.namaAnggota.toLowerCase().includes(q) ||
              r.judulBuku.toLowerCase().includes(q) ||
              r.barcode.toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((r) => [
            r.nomorPengembalian,
            r.namaAnggota,
            r.judulBuku,
            r.barcode,
            r.tanggalKembali,
            `${r.keterlambatanHari ?? (r as any).hariTerlambat ?? 0} hari`,
            `Rp${(r.totalDenda || 0).toLocaleString('id-ID')}`,
          ]);
        return { headers, rows, totalCount: pengembalian.length };
      }
      case 'KUNJUNGAN': {
        const headers = ['Tanggal', 'Waktu Masuk', 'Nama Pemustaka', 'No. Anggota', 'Kelas / Jabatan', 'Keperluan'];
        const rows = kunjungan
          .filter(
            (k) =>
              !q ||
              (k.tanggal && k.tanggal.toLowerCase().includes(q)) ||
              (k.waktuMasuk && k.waktuMasuk.toLowerCase().includes(q)) ||
              k.nama.toLowerCase().includes(q) ||
              (k.nomorAnggota || '').toLowerCase().includes(q) ||
              (k.kelas || '').toLowerCase().includes(q) ||
              k.keperluan.toLowerCase().includes(q)
          )
          .slice(0, 100)
          .map((k) => [k.tanggal || '-', k.waktuMasuk || '--:--', k.nama, k.nomorAnggota || '-', k.kelas || '-', k.keperluan]);
        return { headers, rows, totalCount: kunjungan.length };
      }
      case 'REQUEST_BUKU': {
        const headers = ['No. Request', 'Tanggal', 'Pengusul', 'Jenis / Kelas', 'Judul Buku', 'Pengarang', 'Status'];
        const rows = requestBuku
          .filter(
            (rb) =>
              !q ||
              rb.nomorRequest.toLowerCase().includes(q) ||
              rb.namaPengusul.toLowerCase().includes(q) ||
              rb.judulBuku.toLowerCase().includes(q) ||
              (rb.pengarang || '').toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((rb) => [
            rb.nomorRequest,
            rb.tanggal || (rb.createdAt ? rb.createdAt.split('T')[0] : '-'),
            rb.namaPengusul,
            `${rb.jenisPengusul || rb.jenisPemustaka || '-'} (${rb.kelasJabatan || rb.kelasAtauJabatan || '-'})`,
            rb.judulBuku,
            rb.pengarang || '-',
            rb.status,
          ]);
        return { headers, rows, totalCount: requestBuku.length };
      }
      case 'DENDA': {
        const headers = ['No. Denda', 'Peminjam', 'Jenis Denda', 'Total', 'Dibayar', 'Sisa', 'Status'];
        const rows = denda
          .filter(
            (d) =>
              !q ||
              d.nomorDenda.toLowerCase().includes(q) ||
              d.namaAnggota.toLowerCase().includes(q) ||
              d.keterangan.toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((d) => [
            d.nomorDenda,
            d.namaAnggota,
            d.jenisDenda,
            `Rp${d.besarDenda.toLocaleString('id-ID')}`,
            `Rp${d.dendaDibayar.toLocaleString('id-ID')}`,
            `Rp${d.sisaDenda.toLocaleString('id-ID')}`,
            d.status,
          ]);
        return { headers, rows, totalCount: denda.length };
      }
      case 'USERS': {
        const headers = ['Username', 'Nama Pengguna', 'Role Akses', 'Email', 'Kelas / Unit', 'Status'];
        const rows = users
          .filter(
            (u) =>
              !q ||
              u.username.toLowerCase().includes(q) ||
              u.nama.toLowerCase().includes(q) ||
              u.role.toLowerCase().includes(q) ||
              u.email.toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((u) => [u.username, u.nama, u.role, u.email, u.kelas || '-', u.status]);
        return { headers, rows, totalCount: users.length };
      }
      case 'PENGATURAN_INFO': {
        const headers = ['Parameter Pengaturan', 'Isi / Nilai Pengaturan & Informasi Layanan'];
        const entries = Object.entries(settings || {});
        const rows = entries
          .filter(([k, v]) => !q || k.toLowerCase().includes(q) || String(v ?? '').toLowerCase().includes(q))
          .map(([k, v]) => [
            k,
            Array.isArray(v)
              ? v.join(' | ')
              : typeof v === 'object' && v !== null
              ? JSON.stringify(v)
              : String(v ?? '').length > 180
              ? `${String(v).slice(0, 180)}...`
              : String(v ?? ''),
          ]);
        return { headers, rows, totalCount: entries.length };
      }
      case 'RESERVASI_BUKU': {
        const headers = ['No. Reservasi', 'Tanggal', 'Antrean', 'Pemustaka', 'Kelas', 'Judul Buku', 'Status'];
        const rows = reservasiBuku
          .filter(
            (r) =>
              !q ||
              r.nomorReservasi.toLowerCase().includes(q) ||
              r.namaAnggota.toLowerCase().includes(q) ||
              r.judulBuku.toLowerCase().includes(q)
          )
          .slice(0, 50)
          .map((r) => [r.nomorReservasi, r.tanggalReservasi, `#${r.urutanAntrean}`, r.namaAnggota, r.kelas || '-', r.judulBuku, r.status]);
        return { headers, rows, totalCount: reservasiBuku.length };
      }
      case 'PENGARANG': {
        const headers = ['ID Pengarang', 'Nama Pengarang', 'Keterangan / Asal'];
        const rows = pengarang
          .filter((p) => !q || p.nama.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))
          .slice(0, 50)
          .map((p) => [p.id, p.nama, p.keterangan || '-']);
        return { headers, rows, totalCount: pengarang.length };
      }
      case 'PENERBIT': {
        const headers = ['ID Penerbit', 'Nama Penerbit', 'Kota Terbit', 'Keterangan'];
        const rows = penerbit
          .filter((p) => !q || p.nama.toLowerCase().includes(q) || (p.kota || '').toLowerCase().includes(q))
          .slice(0, 50)
          .map((p) => [p.id, p.nama, p.kota || '-', p.keterangan || '-']);
        return { headers, rows, totalCount: penerbit.length };
      }
      case 'KATEGORI': {
        const headers = ['ID Kategori', 'Nama Kategori', 'Kode / Keterangan'];
        const rows = kategori
          .filter((k) => !q || k.nama.toLowerCase().includes(q))
          .map((k) => [k.id, k.nama, k.kode || (k as any).keterangan || '-']);
        return { headers, rows, totalCount: kategori.length };
      }
      case 'SUBJEK': {
        const headers = ['ID Subjek', 'Nama Subjek', 'Kode DDC', 'Keterangan'];
        const rows = subjek
          .filter((s) => !q || s.nama.toLowerCase().includes(q) || (s.kodeDdc || '').toLowerCase().includes(q))
          .map((s) => [s.id, s.nama, s.kodeDdc || '-', (s as any).keterangan || '-']);
        return { headers, rows, totalCount: subjek.length };
      }
      case 'RAK': {
        const headers = ['ID Rak', 'Kode Rak', 'Nama Rak', 'Lokasi', 'Keterangan'];
        const rows = rak
          .filter((r) => !q || r.namaRak.toLowerCase().includes(q) || r.lokasi.toLowerCase().includes(q))
          .map((r) => [r.id, r.kodeRak, r.namaRak, r.lokasi, r.keterangan || '-']);
        return { headers, rows, totalCount: rak.length };
      }
      case 'KELAS': {
        const headers = ['ID Kelas', 'Nama Kelas', 'Tingkat', 'Jurusan', 'Wali Kelas'];
        const rows = kelas
          .filter((kl) => !q || kl.namaKelas.toLowerCase().includes(q))
          .map((kl) => [kl.id, kl.namaKelas, kl.tingkat, kl.jurusan, kl.waliKelas || '-']);
        return { headers, rows, totalCount: kelas.length };
      }
      case 'LOGS': {
        const headers = ['Waktu', 'Pengguna', 'Role', 'Modul', 'Aksi', 'Deskripsi'];
        const rows = logs
          .filter((l) => {
            const desc = (l.keterangan || (l as any).deskripsi || '').toLowerCase();
            const act = (l.aktivitas || (l as any).aksi || '').toLowerCase();
            const uname = (l.userName || (l as any).namaUser || '').toLowerCase();
            return !q || desc.includes(q) || act.includes(q) || uname.includes(q);
          })
          .slice(0, 50)
          .map((l) => [
            l.timestamp,
            l.userName || (l as any).namaUser || '-',
            l.role,
            l.modul,
            l.aktivitas || (l as any).aksi || '-',
            l.keterangan || (l as any).deskripsi || '-',
          ]);
        return { headers, rows, totalCount: logs.length };
      }
    }
  }, [selectedTable, tableSearch, buku, eksemplar, anggota, peminjaman, pengembalian, kunjungan, requestBuku, reservasiBuku, denda, users, pengarang, penerbit, kategori, subjek, rak, kelas, logs, settings]);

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

        {/* Tab selector */}
        <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveGuideTab('explorer')}
            className={`px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeGuideTab === 'explorer'
                ? 'bg-white text-slate-900 font-bold shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-blue-600" />
            <span>1. Cek Database Google Cloud & Tabel Live</span>
          </button>
              <button
                onClick={() => setActiveGuideTab('files')}
                className={`px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeGuideTab === 'files'
                    ? 'bg-white text-slate-900 font-bold shadow-xs'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-amber-500" />
                <span>2. Kode Apps Script (.gs & .html)</span>
              </button>
          <button
            onClick={() => setActiveGuideTab('architecture')}
            className={`px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeGuideTab === 'architecture'
                ? 'bg-white text-slate-900 font-bold shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Table className="w-3.5 h-3.5 text-emerald-500" />
            <span>3. Struktur 17 Sheet Google</span>
          </button>
          <button
            onClick={() => setActiveGuideTab('deployment')}
            className={`px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeGuideTab === 'deployment'
                ? 'bg-white text-slate-900 font-bold shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Rocket className="w-3.5 h-3.5 text-indigo-500" />
            <span>4. Panduan Deploy Google Sheets</span>
          </button>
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

      {/* TAB 0: GOOGLE CLOUD DATABASE EXPLORER & LIVE CHECKER */}
      {activeGuideTab === 'explorer' && (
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
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-600" />
                  <span>Penjelajah Isi Tabel Database Perpustakaan (Live Data Inspector)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih tabel di bawah ini untuk mengecek isi rekaman database secara langsung atau cari data dengan cepat.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportActiveTable('xlsx')}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title={`Unduh Tabel ${selectedTable} ke Excel (.xlsx)`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportActiveTable('csv')}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title={`Unduh Tabel ${selectedTable} ke CSV (.csv)`}
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>CSV (.csv)</span>
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder={`Cari di tabel ${selectedTable}...`}
                    className="pl-8 pr-4 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-blue-500 w-60"
                  />
                </div>
              </div>
            </div>

            {/* Table Selector Submenu (Horizontal Single-Row) */}
            <div className="px-4 py-2 bg-white border-b border-slate-200 text-xs">
              <HorizontalSubmenuBar ariaLabel="Submenu Tabel Database">
                {(
                  [
                    { key: 'PENGATURAN_INFO', label: 'PENGATURAN & INFO', count: Object.keys(settings || {}).length },
                    { key: 'BUKU', label: 'BUKU', count: buku.length },
                    { key: 'EKSEMPLAR', label: 'EKSEMPLAR', count: eksemplar.length },
                    { key: 'ANGGOTA', label: 'ANGGOTA', count: anggota.length },
                    { key: 'USERS', label: 'USERS', count: users.length },
                    { key: 'PEMINJAMAN', label: 'PEMINJAMAN', count: peminjaman.length },
                    { key: 'PENGEMBALIAN', label: 'PENGEMBALIAN', count: pengembalian.length },
                    { key: 'DENDA', label: 'DENDA', count: denda.length },
                    { key: 'KUNJUNGAN', label: 'KUNJUNGAN', count: kunjungan.length },
                    { key: 'REQUEST_BUKU', label: 'REQUEST BUKU', count: requestBuku.length },
                    { key: 'RESERVASI_BUKU', label: 'RESERVASI OPAC', count: reservasiBuku.length },
                    { key: 'PENGARANG', label: 'PENGARANG', count: pengarang.length },
                    { key: 'PENERBIT', label: 'PENERBIT', count: penerbit.length },
                    { key: 'KATEGORI', label: 'KATEGORI', count: kategori.length },
                    { key: 'SUBJEK', label: 'SUBJEK', count: subjek.length },
                    { key: 'RAK', label: 'RAK', count: rak.length },
                    { key: 'KELAS', label: 'KELAS', count: kelas.length },
                    { key: 'LOGS', label: 'LOG AKTIVITAS', count: logs.length },
                  ] as { key: TableKey; label: string; count: number }[]
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedTable(tab.key)}
                    className={`px-3 py-1.5 rounded-lg font-bold text-[11px] transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedTable === tab.key
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        selectedTable === tab.key
                          ? 'bg-blue-800 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </HorizontalSubmenuBar>
            </div>

            {/* Table Rows */}
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    {tableData.headers.map((h, i) => (
                      <th key={i} className="py-2.5 px-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tableData.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80">
                      <td className="py-2 px-3 text-center font-mono text-[10px] text-slate-400">
                        {idx + 1}
                      </td>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`py-2 px-3 ${
                            cIdx === 0 ? 'font-mono font-bold text-blue-900' : ''
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {tableData.rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={tableData.headers.length + 1}
                        className="py-8 text-center text-slate-400 text-xs"
                      >
                        Tidak ada data pada tabel {selectedTable} yang sesuai pencarian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Menampilkan {tableData.rows.length} dari total <strong>{tableData.totalCount}</strong> baris di tabel{' '}
                <strong>{selectedTable}</strong>
              </span>
              <span className="font-mono text-[10px]">
                Firestore Path: /library_shards/{selectedTable.toLowerCase()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CODE VIEWER */}
      {activeGuideTab === 'files' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={handleDownloadAllFiles}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Bundle Kode Apps Script (.txt)</span>
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* File sidebar list */}
            <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">
                Daftar File Apps Script
              </h3>
              <div className="space-y-1">
                {GAS_FILES.map((file) => {
                  const isActive = selectedFile.name === file.name;
                  return (
                    <button
                      key={file.name}
                      onClick={() => setSelectedFile(file)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-all flex items-start justify-between gap-2 ${
                        isActive
                          ? 'bg-blue-50 text-blue-900 font-bold border border-blue-200'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <FileCode
                          className={`w-4 h-4 ${
                            isActive
                              ? file.type === 'html'
                                ? 'text-emerald-600'
                                : 'text-blue-600'
                              : file.type === 'html'
                              ? 'text-emerald-500'
                              : 'text-slate-400'
                          }`}
                        />
                        <span>{file.name}</span>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                          file.type === 'html'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {file.type === 'html' ? '.html' : '.gs'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Code viewer pane */}
            <div className="lg:col-span-8 bg-slate-950 rounded-xl border border-slate-800 shadow-md overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-amber-300">{selectedFile.name}</span>
                  <span className="text-slate-400 text-[11px] truncate max-w-[280px]">
                    — {selectedFile.description}
                  </span>
                </div>
                <button
                  onClick={() => handleCopyCode(selectedFile.name, selectedFile.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                >
                  {copiedFile === selectedFile.name ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kode</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="p-4 text-slate-300 font-mono text-xs overflow-x-auto leading-relaxed max-h-[500px] overflow-y-auto selection:bg-blue-900 selection:text-white">
                <code>{selectedFile.code}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ARCHITECTURE & SHEETS */}
      {activeGuideTab === 'architecture' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4 text-xs">
          <h3 className="font-bold text-sm text-slate-900">
            Arsitektur Skema Database 17 Sheet Google Spreadsheet
          </h3>
          <p className="text-slate-600 leading-relaxed">
            Aplikasi menggunakan Google Spreadsheet tunggal sebagai backend database relasional. Fungsi{' '}
            <code className="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-blue-700">
              setupDatabase()
            </code>{' '}
            secara otomatis membuat seluruh sheet dengan header dan pewarnaan tabel resmi.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
            {[
              { name: 'SETTINGS', desc: 'Konfigurasi perpustakaan, durasi pinjam, tarif denda, toleransi hari.' },
              { name: 'USERS', desc: 'Akun petugas perpustakaan, administrator, dan pimpinan dengan role permission.' },
              { name: 'ANGGOTA', desc: 'Data siswa, guru, tendik, nomor anggota unik, NIS/NIP, dan masa berlaku KTA.' },
              { name: 'KELAS', desc: 'Daftar kelas X, XI, XII, rombel, dan wali kelas SMASA.' },
              { name: 'BUKU', desc: 'Bibliografi induk: Judul, ISBN, Pengarang, Penerbit, Klasifikasi DDC, Cover.' },
              { name: 'EKSEMPLAR', desc: 'Fisik buku: ID_EKSEMPLAR, Nomor Induk, Barcode, Lokasi Rak, Kondisi, Status.' },
              { name: 'PENGARANG & PENERBIT', desc: 'Master data direktori pengarang buku dan penerbit nasional.' },
              { name: 'KATEGORI & SUBJEK', desc: 'Pengelompokan subjek perpustakaan berdasarkan skema DDC.' },
              { name: 'RAK', desc: 'Lokasi rak penempatan fisik buku di lantai 1 & lantai 2 perpustakaan.' },
              { name: 'PEMINJAMAN', desc: 'Header transaksi peminjaman (No. PJ-YYYYMMDD-XXXX, tanggal tempo).' },
              { name: 'DETAIL_PEMINJAMAN', desc: 'Rincian eksemplar per transaksi pinjam, status perpanjangan.' },
              { name: 'PENGEMBALIAN', desc: 'Histori pengembalian buku, tanggal kembali, hari terlambat, kondisi.' },
              { name: 'DENDA', desc: 'Pencatatan tagihan denda keterlambatan / kerusakan dan bukti pembayaran.' },
              { name: 'KUNJUNGAN', desc: 'Buku tamu digital presensi harian siswa, guru, dan tamu umum.' },
              { name: 'LOG_AKTIVITAS', desc: 'Audit trail seluruh aksi pengguna untuk keamanan data transaksi.' },
            ].map((s) => (
              <div key={s.name} className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="font-mono font-bold text-blue-900">{s.name}</div>
                <div className="text-slate-600 mt-0.5">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DEPLOYMENT GUIDE */}
      {activeGuideTab === 'deployment' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4 text-xs">
          <h3 className="font-bold text-sm text-slate-900">
            Langkah Demi Langkah Deploy ke Google Apps Script Web App
          </h3>

          <ol className="list-decimal list-inside space-y-3 text-slate-700 leading-relaxed">
            <li>
              <strong>Buka Google Drive:</strong> Buat satu Google Spreadsheet baru bernama{' '}
              <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-blue-700 font-bold">
                DATABASE_SIPERPUS_SMASA
              </span>
              .
            </li>
            <li>
              <strong>Buka Apps Script Editor:</strong> Di menu Google Sheets, klik{' '}
              <span className="font-bold">Extensions &rarr; Apps Script</span>.
            </li>
            <li>
              <strong>Salin File Kode Backend (.gs) &amp; Frontend (.html):</strong>
              <ul className="list-disc list-inside ml-4 mt-1 space-y-1 text-slate-600">
                <li>
                  Klik tanda <strong>+ &rarr; Script</strong> untuk membuat file backend:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    Config.gs, Database.gs, Code.gs, Circulation.gs, Returns.gs, Utils.gs
                  </span>
                  .
                </li>
                <li>
                  Klik tanda <strong>+ &rarr; HTML</strong> untuk membuat file frontend:{' '}
                  <span className="font-mono font-semibold text-emerald-700">
                    Index.html, Stylesheet.html, JavaScript.html
                  </span>{' '}
                  (di Apps Script cukup ketik namanya tanpa menulis akhiran <code className="font-mono">.html</code>).
                </li>
              </ul>
            </li>
            <li>
              <strong>Jalankan Setup Database:</strong> Pada toolbar atas Apps Script, pilih fungsi{' '}
              <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded">
                setupDatabase
              </span>{' '}
              lalu klik <strong>Run</strong>. Berikan izin otorisasi spreadsheet saat pertama kali diminta.
            </li>
            <li>
              <strong>Deploy Web App:</strong> Klik tombol biru <strong>Deploy &rarr; New deployment</strong> di pojok kanan atas.
              <ul className="list-disc list-inside ml-4 mt-1 space-y-1 text-slate-600">
                <li>
                  Select type: <strong>Web app</strong>
                </li>
                <li>
                  Execute as: <strong>Me (email Anda)</strong>
                </li>
                <li>
                  Who has access: <strong>Anyone with Google account</strong> atau <strong>Anyone</strong>
                </li>
              </ul>
            </li>
            <li>
              <strong>Selesai!</strong> Anda akan memperoleh URL Web App SIPERPUS SMASA yang dapat langsung diakses oleh pustakawan sekolah dari browser laptop atau smartphone.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
};
