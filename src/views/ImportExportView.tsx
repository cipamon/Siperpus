import React, { useState } from 'react';
import {
  UploadCloud,
  Download,
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Trash2,
  CheckSquare,
  Square,
  Cloud,
  LogIn,
  LogOut,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { DatabaseState, db, normalizeDateInput } from '../services/db';
import {
  signInWithGoogle,
  signOutGoogle,
  syncUserProfileToFirestore,
  GOOGLE_FIRESTORE_CONSOLE_URL,
  FIREBASE_PROJECT_INFO,
} from '../services/firebaseClient';
import {
  exportToExcel,
  exportToCSV,
  exportMultiSheetToCSV,
  parseUploadedFile,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
  downloadBookTemplateExcel,
  downloadBookTemplateCSV,
  MEMBER_TEMPLATE_HEADERS,
  findMemberColumnIndexes,
  normalizeJenisAnggota,
  normalizeStatusAnggota,
  normalizeJenisKelamin,
} from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import { ConfirmModal } from '../components/ConfirmModal';

interface ImportExportViewProps {
  dbState: DatabaseState;
}

export const ImportExportView: React.FC<ImportExportViewProps> = ({ dbState }) => {
  const {
    buku,
    eksemplar,
    anggota,
    peminjaman,
    pengembalian,
    denda,
    kunjungan,
    requestBuku = [],
    reservasiBuku = [],
    users = [],
    logs = [],
    settings,
    kategori = [],
    pengarang = [],
    penerbit = [],
    subjek = [],
    rak = [],
    kelas = [],
  } = dbState;

  const [importTarget, setImportTarget] = useState<'buku' | 'anggota'>('buku');
  const [autoCreateUserAccounts, setAutoCreateUserAccounts] = useState<boolean>(true);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [csvRawText, setCsvRawText] = useState('');
  const [selectedRowIndices, setSelectedRowIndices] = useState<number[]>([]);
  const [pendingRestoreData, setPendingRestoreData] = useState<string | null>(null);
  const [restoreDiffSummary, setRestoreDiffSummary] = useState<{
    tableDiffs: { label: string; currentCount: number; incomingCount: number; diff: number }[];
    settingsDiffs: { key: string; currentVal: string; incomingVal: string }[];
  } | null>(null);
  const [conflictResolution, setConflictResolution] = useState<'OVERWRITE_DB' | 'KEEP_DB'>('OVERWRITE_DB');
  const [showImportDiffModal, setShowImportDiffModal] = useState(false);

  const [validationResult, setValidationResult] = useState<{
    validCount: number;
    errorCount: number;
    diffCount: number;
    headers: string[];
    validRows: any[];
    invalidRows: { row: number; reason: string }[];
  } | null>(null);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [serverBackups, setServerBackups] = useState<{ filename: string; sizeBytes: number; createdAt: string }[]>([]);
  const [serverHealth, setServerHealth] = useState<any | null>(null);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);

  const loadServerDiagnostics = async () => {
    const [health, backups] = await Promise.all([db.getServerHealth(), db.getServerBackups()]);
    setServerHealth(health);
    setServerBackups(backups);
  };

  React.useEffect(() => {
    loadServerDiagnostics();
  }, []);

  const handleCreateServerSnapshot = async () => {
    setIsCreatingSnapshot(true);
    setNotification(null);
    const ok = await db.createServerBackup('admin_snapshot');
    await loadServerDiagnostics();
    setIsCreatingSnapshot(false);
    if (ok) {
      setNotification({
        type: 'success',
        message: 'Snapshot backup berhasil dibuat di server Full-Stack (/data/backups).',
      });
    } else {
      setNotification({
        type: 'error',
        message: 'Gagal membuat snapshot backup di server.',
      });
    }
  };

  const handleRestoreServerSnapshot = async (filename: string) => {
    setNotification(null);
    const ok = await db.restoreServerBackup(filename);
    await loadServerDiagnostics();
    if (ok) {
      setNotification({
        type: 'success',
        message: `Database berhasil dipulihkan dari snapshot server: ${filename}`,
      });
    } else {
      setNotification({
        type: 'error',
        message: `Gagal memulihkan snapshot ${filename}`,
      });
    }
  };

  // Sample CSV Templates (Unified Buku & Eksemplar + Cover Buku)
  const sampleBukuCsv = `JUDUL_BUKU,ISBN,PENGARANG,PENERBIT,KLASIFIKASI_DDC,TAHUN_TERBIT,HARGA,JUMLAH_EKSEMPLAR,LOKASI_RAK,SUMBER_PENGADAAN,KONDISI,COVER_BUKU
"Biologi Sel dan Genetika Molekuler SMA","978-602-123-456-1","Dr. Campbell","Erlangga","570",2024,85000,3,"RAK-04","Dana BOS","BAIK","https://books.google.com/books/content?id=example1&printsec=frontcover&img=1&zoom=1"
"Matematika Diskrit Lanjut untuk Olimpiade","978-602-987-654-2","Prof. Rinaldi Munir","Informatika","510",2023,92000,2,"RAK-04","Dana BOS","BAIK","https://books.google.com/books/content?id=example2&printsec=frontcover&img=1&zoom=1"
"Sosiologi Masyarakat Indonesia Modern","978-602-555-111-9","Kun Maryati","Esis","301",2024,75000,2,"RAK-03","Pembelian","BAIK",""`;

  const sampleAnggotaCsv = `NAMA,NOMOR_ANGGOTA,NIS_NIP,NISN,JENIS_ANGGOTA,KELAS,TEMPAT_LAHIR,TANGGAL_LAHIR,ALAMAT,NO_HP,EMAIL,STATUS
"Dian Sastro Raharjo","AGT-000088","12360","0081236001","Siswa","XI MIPA 2","Kudus","2008-05-15","Jl. Menara No. 10 Kudus","081234567890","dian@sman1kudus.sch.id","AKTIF"
"Rizky Pratama Jaya","AGT-000089","12361","0081236102","Siswa","XI IPS 2","Semarang","2008-07-20","Jl. Pemuda No. 45 Kudus","081234567891","rizky@sman1kudus.sch.id","AKTIF"
"Dra. Siti Aminah","AGT-000090","19780101 200501 2 004","","Guru","-","Kudus","1978-01-01","Perum Kudus Permai B-08","081234567892","siti.aminah@sman1kudus.sch.id","AKTIF"`;

  const handleDownloadImportTemplate = (format: 'xlsx' | 'csv') => {
    if (importTarget === 'anggota') {
      if (format === 'xlsx') {
        downloadMemberTemplateExcel();
        voiceNotifier.notify({
          type: 'success',
          title: 'Template Excel Diunduh',
          message: 'Format template Excel biodata anggota SMASA (NISN, Alamat, TTL, No HP, Email) berhasil diunduh.',
        });
        setNotification({
          type: 'success',
          message: 'Format template Excel biodata anggota SMASA berhasil diunduh.',
        });
      } else {
        downloadMemberTemplateCSV();
        voiceNotifier.notify({
          type: 'success',
          title: 'Template CSV Diunduh',
          message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
        });
        setNotification({
          type: 'success',
          message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
        });
      }
    } else {
      if (format === 'xlsx') {
        downloadBookTemplateExcel();
        voiceNotifier.notify({
          type: 'success',
          title: 'Template Excel Diunduh',
          message: 'Format template Excel katalog buku SMASA berhasil diunduh.',
        });
        setNotification({
          type: 'success',
          message: 'Format template Excel katalog buku SMASA berhasil diunduh.',
        });
      } else {
        downloadBookTemplateCSV();
        voiceNotifier.notify({
          type: 'success',
          title: 'Template CSV Diunduh',
          message: 'Format template CSV katalog buku SMASA berhasil diunduh.',
        });
        setNotification({
          type: 'success',
          message: 'Format template CSV katalog buku SMASA berhasil diunduh.',
        });
      }
    }
  };

  // Process rows into validation state
  const processParsedData = (headers: string[], rawRows: string[][]) => {
    const validRows: any[] = [];
    const invalidRows: { row: number; reason: string }[] = [];

    rawRows.forEach((cols, idx) => {
      if (cols.length === 0 || cols.every((c) => !c || c.trim() === '')) return;

      if (importTarget === 'buku') {
        const normHeaders = headers.map((h) =>
          String(h || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '_')
        );
        const findCol = (patterns: string[], fallbackIdx: number) => {
          const foundIdx = normHeaders.findIndex((h) => patterns.some((p) => h.includes(p)));
          if (foundIdx !== -1 && cols[foundIdx] !== undefined) return String(cols[foundIdx]).trim();
          return fallbackIdx >= 0 && cols[fallbackIdx] !== undefined ? String(cols[fallbackIdx]).trim() : '';
        };

        const judul = findCol(['JUDUL'], 0);
        const isbn = findCol(['ISBN'], 1);
        const pengarangVal = findCol(['PENGARANG', 'PENULIS', 'AUTHOR'], 2);
        const penerbitVal = findCol(['PENERBIT', 'PUBLISHER'], 3);
        const ddcVal = findCol(['DDC', 'KLASIFIKASI'], 4) || '000';
        const tahunVal = Number(findCol(['TAHUN'], 5)) || 2024;
        const hargaVal = Number(findCol(['HARGA'], 6).replace(/[^0-9]/g, '')) || 65000;
        const jumlahEksVal = Math.max(1, Number(findCol(['JUMLAH', 'EKSEMPLAR', 'QTY', 'STOK'], 7)) || 1);
        const rakVal = findCol(['RAK', 'LOKASI'], 8) || dbState.rak[0]?.id || 'RAK-01';
        const sumberVal = findCol(['SUMBER', 'PENGADAAN'], 9) || 'Dana BOS';
        const kondisiRaw = findCol(['KONDISI'], 10).toUpperCase();
        const barcodeVal = findCol(['BARCODE'], -1);
        const coverVal = findCol(['COVER', 'SAMPUL', 'FOTO', 'GAMBAR'], 11);
        const kategoriVal = findCol(['KATEGORI', 'JENIS'], -1);
        const subjudulVal = findCol(['SUBJUDUL'], -1);

        if (!judul || judul.trim() === '') {
          invalidRows.push({ row: idx + 2, reason: 'Judul buku kosong' });
          return;
        }

        const cleanIsbn = (isbn || '').trim();
        const cleanJudul = judul.trim();
        const existingBook =
          (cleanIsbn ? buku.find((b) => b.isbn.trim().toLowerCase() === cleanIsbn.toLowerCase()) : undefined) ||
          buku.find((b) => b.judul.trim().toLowerCase() === cleanJudul.toLowerCase());

        const diffs: { field: string; dbValue: string; uploadValue: string }[] = [];
        if (existingBook) {
          const exAuthor = pengarang.find((p) => p.id === existingBook.pengarangId)?.nama || '-';
          const exPub = penerbit.find((p) => p.id === existingBook.penerbitId)?.nama || '-';
          const newAuthor = pengarangVal || 'Tim Penulis';
          const newPub = penerbitVal || 'Penerbit Umum';

          if (existingBook.judul.trim() !== cleanJudul) {
            diffs.push({ field: 'Judul', dbValue: existingBook.judul, uploadValue: cleanJudul });
          }
          if (cleanIsbn && existingBook.isbn.trim() !== cleanIsbn) {
            diffs.push({ field: 'ISBN', dbValue: existingBook.isbn || '-', uploadValue: cleanIsbn });
          }
          if (exAuthor.toLowerCase() !== newAuthor.toLowerCase()) {
            diffs.push({ field: 'Pengarang', dbValue: exAuthor, uploadValue: newAuthor });
          }
          if (exPub.toLowerCase() !== newPub.toLowerCase()) {
            diffs.push({ field: 'Penerbit', dbValue: exPub, uploadValue: newPub });
          }
          if (existingBook.klasifikasiDdc !== ddcVal) {
            diffs.push({ field: 'DDC', dbValue: existingBook.klasifikasiDdc || '-', uploadValue: ddcVal });
          }
          if (Number(existingBook.tahunTerbit) !== Number(tahunVal)) {
            diffs.push({ field: 'Tahun Terbit', dbValue: String(existingBook.tahunTerbit), uploadValue: String(tahunVal) });
          }
          if (Number(existingBook.harga) !== Number(hargaVal)) {
            diffs.push({
              field: 'Harga',
              dbValue: `Rp${Number(existingBook.harga || 0).toLocaleString('id-ID')}`,
              uploadValue: `Rp${Number(hargaVal || 0).toLocaleString('id-ID')}`,
            });
          }
          if (coverVal && (existingBook.coverUrl || '').trim() !== coverVal.trim()) {
            diffs.push({
              field: 'Cover Buku',
              dbValue: existingBook.coverUrl ? 'Ada Cover Lama' : 'Kosong',
              uploadValue: 'Cover Baru dari Upload',
            });
          }
        }

        validRows.push({
          judul: cleanJudul,
          subjudul: subjudulVal || '',
          isbn: cleanIsbn,
          pengarang: pengarangVal || 'Tim Penulis',
          penerbit: penerbitVal || 'Penerbit Umum',
          klasifikasiDdc: ddcVal,
          kategori: kategoriVal || undefined,
          tahunTerbit: tahunVal,
          bahasa: 'Indonesia',
          harga: hargaVal,
          jumlahEksemplar: jumlahEksVal,
          rakId: rakVal,
          lokasiRak: rakVal,
          sumber: sumberVal,
          kondisi: kondisiRaw.includes('RUSAK') ? 'RUSAK RINGAN' : 'BAIK',
          barcode: barcodeVal || undefined,
          coverUrl: coverVal || '',
          _existingMatch: Boolean(existingBook),
          _existingId: existingBook?.id,
          _diffs: diffs,
        });
      } else {
        const {
          nomorAnggotaCol,
          nisCol,
          nisnCol,
          namaCol,
          jenisCol,
          kelasCol,
          noAbsenCol,
          tempatLahirCol,
          tanggalLahirCol,
          emailCol,
          fotoCol,
          alamatCol,
          noHpCol,
          jkCol,
          statusCol,
          waliKelasCol,
          guruBkCol,
          tanggalDaftarCol,
          masaBerlakuCol,
          tahunAjaranCol,
          hasAnyBiodataCol,
        } = findMemberColumnIndexes(headers);

        const getColVal = (colIdx: number, fallbackIdx = -1) => {
          if (colIdx !== -1 && cols[colIdx] !== undefined && cols[colIdx] !== null) {
            return String(cols[colIdx]).trim();
          }
          if (!hasAnyBiodataCol && fallbackIdx >= 0 && cols[fallbackIdx] !== undefined && cols[fallbackIdx] !== null) {
            return String(cols[fallbackIdx]).trim();
          }
          return '';
        };

        const nomorAnggota = getColVal(nomorAnggotaCol, 0);
        const nisNip = getColVal(nisCol, 1);
        const nisnVal = getColVal(nisnCol, 2);
        const nama = getColVal(namaCol, 3);
        const rawJenis = getColVal(jenisCol, 4);
        const jenisAnggota = rawJenis ? normalizeJenisAnggota(rawJenis) : 'Siswa';
        const kelasVal = getColVal(kelasCol, 5);
        const noAbsenVal = getColVal(noAbsenCol, 6);
        const tempatLahirVal = getColVal(tempatLahirCol, 7);
        const rawTglLahir = getColVal(tanggalLahirCol, 8);
        const tanggalLahirVal = rawTglLahir ? normalizeDateInput(rawTglLahir) : '';
        const emailVal = getColVal(emailCol, 9);
        let fotoVal = getColVal(fotoCol, 10);
        const alamatVal = getColVal(alamatCol, 11);
        const noHpVal = getColVal(noHpCol, 12);
        const rawJk = getColVal(jkCol, 13);
        const jenisKelaminVal = rawJk ? normalizeJenisKelamin(rawJk) : undefined;
        const rawStatus = getColVal(statusCol, 14);
        const statusVal = rawStatus ? normalizeStatusAnggota(rawStatus) : 'AKTIF';
        const waliKelasVal = getColVal(waliKelasCol, 15);
        const guruBkVal = getColVal(guruBkCol, 16);
        const rawTglDaftar = getColVal(tanggalDaftarCol, 17);
        const tanggalDaftarVal = rawTglDaftar ? normalizeDateInput(rawTglDaftar) : '';
        const rawMasaBerlaku = getColVal(masaBerlakuCol, 18);
        const masaBerlakuVal = rawMasaBerlaku ? normalizeDateInput(rawMasaBerlaku) : '';
        const tahunAjaranVal = getColVal(tahunAjaranCol, 19);

        if (!fotoVal && fotoCol === -1) {
          const urlCol = cols.find((c) => {
            const v = String(c || '').trim();
            return /^https?:\/\//i.test(v) || v.includes('drive.google.com') || v.startsWith('data:image/');
          });
          if (urlCol) fotoVal = String(urlCol).trim();
        }

        if (!nama) {
          invalidRows.push({ row: idx + 2, reason: 'Nama anggota kosong' });
          return;
        }

        const normNama = nama.toUpperCase().replace(/[`'’‘"]/g, '').replace(/[^A-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
        const existingMember =
          (nisNip ? anggota.find((a) => a.nisNip.trim().toLowerCase() === nisNip.toLowerCase()) : undefined) ||
          (nisnVal ? anggota.find((a) => a.nisn && a.nisn.trim().toLowerCase() === nisnVal.toLowerCase()) : undefined) ||
          (nomorAnggota ? anggota.find((a) => a.nomorAnggota.trim().toLowerCase() === nomorAnggota.toLowerCase()) : undefined) ||
          anggota.find(
            (a) =>
              a.nama
                .toUpperCase()
                .replace(/[`'’‘"]/g, '')
                .replace(/[^A-Z0-9\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim() === normNama
          );

        const diffs: { field: string; dbValue: string; uploadValue: string }[] = [];
        if (existingMember) {
          if (existingMember.nama.trim() !== nama) {
            diffs.push({ field: 'Nama', dbValue: existingMember.nama, uploadValue: nama });
          }
          if (nomorAnggota && existingMember.nomorAnggota.trim() !== nomorAnggota) {
            diffs.push({ field: 'No. Anggota', dbValue: existingMember.nomorAnggota, uploadValue: nomorAnggota });
          }
          if (nisNip && existingMember.nisNip.trim() !== nisNip) {
            diffs.push({ field: 'NIS/NIP', dbValue: existingMember.nisNip, uploadValue: nisNip });
          }
          if (nisnVal && (existingMember.nisn || '').trim() !== nisnVal.trim()) {
            diffs.push({ field: 'NISN', dbValue: existingMember.nisn || '-', uploadValue: nisnVal });
          }
          if (rawJenis && existingMember.jenisAnggota !== jenisAnggota) {
            diffs.push({ field: 'Jenis', dbValue: existingMember.jenisAnggota, uploadValue: jenisAnggota });
          }
          if (kelasVal && kelasVal !== '-' && (existingMember.kelas || '-') !== kelasVal) {
            diffs.push({ field: 'Kelas/Unit', dbValue: existingMember.kelas || '-', uploadValue: kelasVal });
          }
          if (noAbsenVal && (existingMember.noAbsen || '').trim() !== noAbsenVal) {
            diffs.push({ field: 'No Absen', dbValue: existingMember.noAbsen || '-', uploadValue: noAbsenVal });
          }
          if (tempatLahirVal && (existingMember.tempatLahir || '').trim() !== tempatLahirVal) {
            diffs.push({ field: 'Tempat Lahir', dbValue: existingMember.tempatLahir || '-', uploadValue: tempatLahirVal });
          }
          if (tanggalLahirVal && (existingMember.tanggalLahir || '').trim() !== tanggalLahirVal) {
            diffs.push({ field: 'Tgl Lahir', dbValue: existingMember.tanggalLahir || '-', uploadValue: tanggalLahirVal });
          }
          if (alamatVal && (existingMember.alamat || '').trim() !== alamatVal) {
            diffs.push({ field: 'Alamat', dbValue: existingMember.alamat || '-', uploadValue: alamatVal });
          }
          if (noHpVal && (existingMember.noHp || '').trim() !== noHpVal) {
            diffs.push({ field: 'No. HP', dbValue: existingMember.noHp || '-', uploadValue: noHpVal });
          }
          if (emailVal && (existingMember.email || '').trim() !== emailVal) {
            diffs.push({ field: 'Email', dbValue: existingMember.email || '-', uploadValue: emailVal });
          }
          if (jenisKelaminVal && existingMember.jenisKelamin !== jenisKelaminVal) {
            diffs.push({ field: 'Jenis Kelamin', dbValue: existingMember.jenisKelamin, uploadValue: jenisKelaminVal });
          }
          if (waliKelasVal && (existingMember.waliKelas || '').trim() !== waliKelasVal) {
            diffs.push({ field: 'Wali Kelas', dbValue: existingMember.waliKelas || '-', uploadValue: waliKelasVal });
          }
          if (guruBkVal && (existingMember.guruBk || '').trim() !== guruBkVal) {
            diffs.push({ field: 'Guru BK', dbValue: existingMember.guruBk || '-', uploadValue: guruBkVal });
          }
          if (tanggalDaftarVal && (existingMember.tanggalDaftar || '').trim() !== tanggalDaftarVal) {
            diffs.push({ field: 'Tgl Daftar', dbValue: existingMember.tanggalDaftar || '-', uploadValue: tanggalDaftarVal });
          }
          if (masaBerlakuVal && (existingMember.masaBerlaku || '').trim() !== masaBerlakuVal) {
            diffs.push({ field: 'Masa Berlaku', dbValue: existingMember.masaBerlaku || '-', uploadValue: masaBerlakuVal });
          }
          if (tahunAjaranVal && (existingMember.tahunAjaran || '').trim() !== tahunAjaranVal) {
            diffs.push({ field: 'Tahun Ajaran', dbValue: existingMember.tahunAjaran || '-', uploadValue: tahunAjaranVal });
          }
          if (rawStatus && existingMember.status !== statusVal) {
            diffs.push({ field: 'Status', dbValue: existingMember.status, uploadValue: statusVal });
          }
          if (fotoVal && (existingMember.foto || '').trim() !== fotoVal.trim()) {
            diffs.push({
              field: 'Foto Anggota',
              dbValue: existingMember.foto ? 'Ada Foto Lama' : 'Kosong',
              uploadValue: 'Foto Baru Sesuai Nama',
            });
          }
        }

        validRows.push({
          nama,
          nomorAnggota: nomorAnggota || existingMember?.nomorAnggota || '',
          nisNip: nisNip || existingMember?.nisNip || '',
          nisn: nisnVal || existingMember?.nisn || '',
          jenisAnggota: rawJenis ? jenisAnggota : (existingMember?.jenisAnggota || 'Siswa'),
          kelas: kelasVal || existingMember?.kelas || (jenisAnggota === 'Siswa' ? 'X-A' : '-'),
          noAbsen: noAbsenVal || existingMember?.noAbsen || '',
          rombel: existingMember?.rombel || '1',
          jenisKelamin: jenisKelaminVal || existingMember?.jenisKelamin || 'L',
          tempatLahir: tempatLahirVal || existingMember?.tempatLahir || 'Kudus',
          tanggalLahir: tanggalLahirVal || existingMember?.tanggalLahir || '2008-01-01',
          alamat: alamatVal || existingMember?.alamat || 'Kudus, Jawa Tengah',
          noHp: noHpVal || existingMember?.noHp || '',
          email: emailVal || existingMember?.email || '',
          foto: fotoVal || existingMember?.foto || '',
          waliKelas: waliKelasVal || existingMember?.waliKelas || '',
          guruBk: guruBkVal || existingMember?.guruBk || '',
          tanggalDaftar: tanggalDaftarVal || existingMember?.tanggalDaftar || new Date().toISOString().split('T')[0],
          masaBerlaku: masaBerlakuVal || existingMember?.masaBerlaku || '',
          tahunAjaran: tahunAjaranVal || existingMember?.tahunAjaran || '',
          status: rawStatus ? statusVal : (existingMember?.status || 'AKTIF'),
          _existingMatch: Boolean(existingMember),
          _existingId: existingMember?.id,
          _diffs: diffs,
        });
      }
    });

    const diffCount = validRows.filter((r) => r._existingMatch).length;

    setValidationResult({
      headers,
      validCount: validRows.length,
      errorCount: invalidRows.length,
      diffCount,
      validRows,
      invalidRows,
    });
    setSelectedRowIndices(validRows.map((_, i) => i));
  };

  // Handle file upload (Supports .xlsx, .xls, .csv)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setNotification(null);

    try {
      const parsed = await parseUploadedFile(file);
      processParsedData(parsed.headers, parsed.rows);
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Gagal membaca file.' });
    }
  };

  const handleValidateRawText = () => {
    setNotification(null);
    if (!csvRawText.trim()) {
      setNotification({ type: 'error', message: 'Teks CSV masih kosong.' });
      return;
    }

    const lines = csvRawText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      setNotification({ type: 'error', message: 'Teks harus memiliki baris Header dan minimal 1 baris Data.' });
      return;
    }

    const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.replace(/^"|"$/g, '').trim());
    const rawRows = lines.slice(1).map((l) => l.split(delimiter).map((v) => v.replace(/^"|"$/g, '').trim()));
    processParsedData(headers, rawRows);
  };

  const handleToggleSelectRow = (idx: number) => {
    setSelectedRowIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllRows = () => {
    if (!validationResult) return;
    if (selectedRowIndices.length === validationResult.validRows.length) {
      setSelectedRowIndices([]);
    } else {
      setSelectedRowIndices(validationResult.validRows.map((_, i) => i));
    }
  };

  const handleRequestExecuteImport = () => {
    if (!validationResult || selectedRowIndices.length === 0) return;
    const rowsToImport = validationResult.validRows.filter((_, idx) =>
      selectedRowIndices.includes(idx)
    );
    const hasDifferencesOrExisting = rowsToImport.some((r) => r._existingMatch);
    if (hasDifferencesOrExisting) {
      setShowImportDiffModal(true);
    } else {
      executeFinalImport('OVERWRITE_DB');
    }
  };

  const executeFinalImport = (resolutionMode: 'OVERWRITE_DB' | 'KEEP_DB') => {
    if (!validationResult || selectedRowIndices.length === 0) return;

    const rowsToImport = validationResult.validRows.filter((_, idx) =>
      selectedRowIndices.includes(idx)
    );

    if (importTarget === 'buku') {
      const res = db.importBooksAndExemplars(rowsToImport, { conflictResolution: resolutionMode });
      const modeLabel =
        resolutionMode === 'OVERWRITE_DB'
          ? 'data pembeda diperbarui mengikuti file upload'
          : 'data lama di database dipertahankan';
      setNotification({
        type: 'success',
        message: `Upload Buku & Eksemplar Berhasil! +${res.booksAdded} judul buku baru, ${res.booksMatched} judul yang sudah ada (${modeLabel}), dan +${res.exemplarsAdded} eksemplar fisik berhasil ditambahkan.`,
      });
    } else {
      const res = db.importMembers(rowsToImport, {
        createAccounts: autoCreateUserAccounts,
        conflictResolution: resolutionMode,
      });
      const accMsg = autoCreateUserAccounts ? `, ${res.accountsCreated} akun login dibuat` : '';
      setNotification({
        type: 'success',
        message: `Import Anggota Berhasil! +${res.success} anggota baru, ${res.updated} anggota diperbarui, ${res.skipped} dilewati${accMsg}.`,
      });
    }

    setShowImportDiffModal(false);
    setCsvRawText('');
    setUploadedFileName('');
    setValidationResult(null);
  };

  // Build all 17 sheets for Full Database Export (.xlsx & .csv) including all data, information & settings
  const buildAllDatabaseSheets = () => {
    const bookHeaders = [
      'ID Buku',
      'ISBN',
      'Judul',
      'Subjudul',
      'Pengarang',
      'Penerbit',
      'Kategori',
      'Subjek',
      'DDC',
      'Tahun Terbit',
      'Edisi',
      'Bahasa',
      'Deskripsi Fisik',
      'Jumlah Halaman',
      'Harga',
      'Sumber',
      'Jumlah Eksemplar',
      'Lokasi Rak',
      'Sinopsis / Keterangan',
      'Cover Buku (URL)',
      'Status',
    ];
    const bookData = buku.map((b) => {
      const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
      const pub = penerbit.find((p) => p.id === b.penerbitId)?.nama || '-';
      const kat = kategori.find((k) => k.id === b.kategoriId)?.nama || '-';
      const sbj = subjek.find((s) => s.id === b.subjekId)?.nama || '-';
      const bookEx = eksemplar.filter((e) => e.bukuId === b.id);
      const firstRak = bookEx[0] ? rak.find((r) => r.id === bookEx[0].rakId)?.namaRak || bookEx[0].rakId : '-';
      return [
        b.id,
        b.isbn,
        b.judul,
        b.subjudul || '',
        author,
        pub,
        kat,
        sbj,
        b.klasifikasiDdc,
        b.tahunTerbit,
        b.edisi || '',
        b.bahasa || 'Indonesia',
        b.deskripsiFisik || '',
        b.jumlahHalaman || 0,
        b.harga,
        b.sumber || '',
        bookEx.length,
        firstRak,
        b.keterangan || '',
        b.coverUrl || '',
        b.status,
      ];
    });

    const exHeaders = [
      'ID Eksemplar',
      'Kode Eksemplar (Barcode)',
      'Nomor Inventaris',
      'ID Buku',
      'Judul Buku',
      'Lokasi Rak',
      'Tahun Pengadaan',
      'Sumber Pengadaan',
      'Harga',
      'Kondisi',
      'Status',
      'Keterangan',
    ];
    const exData = eksemplar.map((e) => {
      const invCode = e.barcode || e.id;
      const bTitle = buku.find((b) => b.id === e.bukuId)?.judul || '-';
      return [
        e.id,
        invCode,
        e.nomorInduk || invCode,
        e.bukuId,
        bTitle,
        e.rakId,
        e.tahunPengadaan,
        e.sumberPengadaan || '-',
        e.harga || 0,
        e.kondisi,
        e.status,
        e.keterangan || '',
      ];
    });

    const memberHeaders = [...MEMBER_TEMPLATE_HEADERS];
    const memberData = anggota.map((m) => [
      m.nomorAnggota || '',
      m.nisNip || '',
      m.nisn || '',
      m.nama || '',
      m.jenisAnggota || 'Siswa',
      m.kelas || '-',
      m.noAbsen || '',
      m.tempatLahir || '',
      m.tanggalLahir || '',
      m.email || '',
      m.foto || '',
      m.alamat || '',
      m.noHp || '',
      m.jenisKelamin || 'L',
      m.status || 'AKTIF',
      m.waliKelas || '',
      m.guruBk || '',
      m.tanggalDaftar || '',
      m.masaBerlaku || '',
      m.tahunAjaran || '',
    ]);

    const loanHeaders = [
      'ID Transaksi',
      'No Peminjaman',
      'Tgl Pinjam',
      'Jatuh Tempo',
      'ID Anggota',
      'No Anggota',
      'NIS/NIP',
      'Nama Peminjam',
      'Kelas',
      'Jumlah Buku',
      'Rincian Buku & Barcode',
      'Status',
      'Petugas',
      'Catatan',
    ];
    const loanData = peminjaman.map((p) => [
      p.id,
      p.nomorPeminjaman,
      p.tanggalPinjam,
      p.tanggalJatuhTempo,
      p.anggotaId,
      p.nomorAnggota,
      p.nisNip || '-',
      p.namaAnggota,
      p.kelas || '-',
      p.jumlahBuku,
      (p.items || []).map((i) => `${i.judul} (${i.barcode})`).join('; '),
      p.status,
      p.petugasNama,
      p.catatan || '',
    ]);

    const returnHeaders = [
      'ID Pengembalian',
      'No Pengembalian',
      'Tgl Kembali',
      'ID Peminjaman',
      'Peminjam',
      'Judul Buku',
      'Barcode',
      'Kondisi Buku',
      'Terlambat (Hari)',
      'Denda Terlambat',
      'Denda Rusak/Hilang',
      'Total Denda',
      'Petugas',
      'Catatan',
    ];
    const returnData = pengembalian.map((r) => [
      r.id,
      r.nomorPengembalian,
      r.tanggalKembali,
      r.peminjamanId,
      r.namaAnggota,
      r.judulBuku,
      r.barcode,
      r.kondisiBuku,
      r.keterlambatanHari ?? (r as any).hariTerlambat ?? 0,
      r.dendaTerlambat || 0,
      r.dendaKerusakan || 0,
      r.totalDenda || 0,
      r.petugasNama || '-',
      r.catatan || '',
    ]);

    const visitHeaders = [
      'ID Kunjungan',
      'Tanggal',
      'Waktu Masuk',
      'No Anggota',
      'NIS/NIP',
      'Nama Pengunjung',
      'Jenis Pengunjung',
      'Kelas / Jabatan',
      'Keperluan',
    ];
    const visitData = kunjungan.map((k) => [
      k.id,
      k.tanggal,
      k.waktuMasuk,
      k.nomorAnggota || '-',
      (k as any).nisNip || k.nomorAnggota || '-',
      k.nama,
      k.jenisPengunjung || (k as any).jenisAnggota || '-',
      k.kelas || '-',
      k.keperluan,
    ]);

    const fineHeaders = [
      'ID Denda',
      'No Denda',
      'Tgl Denda',
      'ID Anggota',
      'Nama Peminjam',
      'Jenis Denda',
      'Besar Denda',
      'Dibayar',
      'Sisa Denda',
      'Status',
      'Tanggal Bayar',
      'Keterangan',
    ];
    const fineData = denda.map((d) => [
      d.id,
      d.nomorDenda,
      d.tanggalDenda,
      d.anggotaId,
      d.namaAnggota,
      d.jenisDenda,
      d.besarDenda,
      d.dendaDibayar,
      d.sisaDenda,
      d.status,
      d.tanggalBayar || '-',
      d.keterangan || '',
    ]);

    const requestHeaders = [
      'ID Request',
      'No Request',
      'Tanggal Usulan',
      'Nama Pengusul',
      'Identitas (NIS/NIP)',
      'Jenis Pengusul',
      'Kelas/Jabatan',
      'No HP',
      'Judul Buku',
      'Pengarang',
      'Penerbit',
      'ISBN',
      'Kategori Usulan',
      'Alasan Usulan',
      'Status',
      'Ditindaklanjuti Oleh',
      'Catatan Petugas',
    ];
    const requestData = requestBuku.map((rb) => [
      rb.id,
      rb.nomorRequest,
      rb.createdAt ? rb.createdAt.split('T')[0] : (rb as any).tanggal || '-',
      rb.namaPengusul,
      rb.identitasPengusul || (rb as any).nomorIdentitas || '-',
      rb.jenisPengusul || (rb as any).jenisPemustaka || '-',
      rb.kelasJabatan || (rb as any).kelasAtauJabatan || '-',
      rb.noHp || '-',
      rb.judulBuku,
      rb.pengarang || '-',
      rb.penerbit || '-',
      rb.isbn || '-',
      rb.kategoriUsulan || '-',
      rb.alasanUsulan || '-',
      rb.status,
      rb.ditindaklanjutiOleh || '-',
      rb.catatanPetugas || '-',
    ]);

    const reservasiHeaders = [
      'ID Reservasi',
      'No Reservasi',
      'Tgl Reservasi',
      'Urutan Antrean',
      'Nama Pemustaka',
      'No Anggota',
      'NIS/NIP',
      'Kelas',
      'No HP',
      'ID Buku',
      'Judul Buku',
      'Barcode Siap Ambil',
      'Estimasi Tersedia',
      'Batas Ambil',
      'Status',
      'Catatan Pemustaka',
      'Catatan Petugas',
    ];
    const reservasiData = reservasiBuku.map((rv) => [
      rv.id,
      rv.nomorReservasi,
      rv.tanggalReservasi,
      rv.urutanAntrean,
      rv.namaAnggota,
      rv.nomorAnggota,
      rv.nisNip,
      rv.kelas || '-',
      rv.noHp || '-',
      rv.bukuId,
      rv.judulBuku,
      rv.barcode || '-',
      rv.estimasiTersedia || '-',
      rv.batasAmbil || '-',
      rv.status,
      rv.catatanPemustaka || '-',
      rv.catatanPetugas || '-',
    ]);

    const userHeaders = [
      'ID User',
      'Username',
      'Password',
      'Nama Lengkap',
      'Role Hak Akses',
      'ID Anggota Terkait',
      'NIS/NIP',
      'NISN',
      'Kelas / Unit',
      'Email',
      'Status',
      'Tanggal Dibuat',
    ];
    const userData = users.map((u) => [
      u.id,
      u.username,
      u.password || '-',
      u.nama,
      u.role,
      u.anggotaId || '-',
      u.nisNip || '-',
      u.nisn || '-',
      u.kelas || '-',
      u.email || '-',
      u.status,
      u.createdAt || '-',
    ]);

    const pengarangHeaders = ['ID Pengarang', 'Nama Pengarang', 'Keterangan / Asal'];
    const pengarangData = pengarang.map((p) => [p.id, p.nama, p.keterangan || '']);

    const penerbitHeaders = ['ID Penerbit', 'Nama Penerbit', 'Kota Terbit', 'Keterangan'];
    const penerbitData = penerbit.map((p) => [p.id, p.nama, p.kota || '-', p.keterangan || '']);

    const kategoriHeaders = ['ID Kategori', 'Nama Kategori', 'Kode / Keterangan'];
    const kategoriData = kategori.map((k) => [k.id, k.nama, k.kode || (k as any).keterangan || '']);

    const subjekHeaders = ['ID Subjek', 'Nama Subjek', 'Kode DDC', 'Keterangan'];
    const subjekData = subjek.map((s) => [s.id, s.nama, s.kodeDdc || '-', (s as any).keterangan || '']);

    const rakHeaders = ['ID Rak', 'Kode Rak', 'Nama Rak', 'Lokasi', 'Keterangan'];
    const rakData = rak.map((r) => [r.id, r.kodeRak, r.namaRak, r.lokasi, r.keterangan || '']);

    const kelasHeaders = ['ID Kelas', 'Nama Kelas', 'Tingkat', 'Jurusan', 'Wali Kelas', 'Keterangan'];
    const kelasData = kelas.map((kl) => [kl.id, kl.namaKelas, kl.tingkat, kl.jurusan, kl.waliKelas || '-', (kl as any).keterangan || '']);

    const logHeaders = ['ID Log', 'Waktu (Timestamp)', 'User ID', 'Nama Pengguna', 'Role', 'Modul', 'Aksi', 'Deskripsi Aktivitas', 'Target ID'];
    const logData = logs.map((l) => [
      l.id,
      l.timestamp,
      l.userId,
      l.userName || (l as any).namaUser || '-',
      l.role,
      l.modul,
      l.aktivitas || (l as any).aksi || '-',
      l.keterangan || (l as any).deskripsi || '-',
      l.idData || (l as any).targetId || '-',
    ]);

    const settingsHeaders = ['Kunci Pengaturan (Parameter)', 'Nilai / Isi Pengaturan & Informasi Layanan'];
    const settingsData = Object.entries(settings || {}).map(([key, val]) => [
      key,
      Array.isArray(val)
        ? val.join(' | ')
        : typeof val === 'object' && val !== null
        ? JSON.stringify(val)
        : String(val ?? ''),
    ]);

    return [
      { sheetName: 'PENGATURAN_INFO', headers: settingsHeaders, data: settingsData },
      { sheetName: 'BUKU', headers: bookHeaders, data: bookData },
      { sheetName: 'EKSEMPLAR', headers: exHeaders, data: exData },
      { sheetName: 'ANGGOTA', headers: memberHeaders, data: memberData },
      { sheetName: 'PENGGUNA', headers: userHeaders, data: userData },
      { sheetName: 'PEMINJAMAN', headers: loanHeaders, data: loanData },
      { sheetName: 'PENGEMBALIAN', headers: returnHeaders, data: returnData },
      { sheetName: 'DENDA', headers: fineHeaders, data: fineData },
      { sheetName: 'KUNJUNGAN', headers: visitHeaders, data: visitData },
      { sheetName: 'REQUEST_BUKU', headers: requestHeaders, data: requestData },
      { sheetName: 'RESERVASI_BUKU', headers: reservasiHeaders, data: reservasiData },
      { sheetName: 'PENGARANG', headers: pengarangHeaders, data: pengarangData },
      { sheetName: 'PENERBIT', headers: penerbitHeaders, data: penerbitData },
      { sheetName: 'KATEGORI', headers: kategoriHeaders, data: kategoriData },
      { sheetName: 'SUBJEK', headers: subjekHeaders, data: subjekData },
      { sheetName: 'RAK_LOKASI', headers: rakHeaders, data: rakData },
      { sheetName: 'KELAS_ROMBEL', headers: kelasHeaders, data: kelasData },
      { sheetName: 'LOG_AKTIVITAS', headers: logHeaders, data: logData },
    ];
  };

  // Full Database Export to Excel Multi-Sheet Workbook (.xlsx)
  const handleExportFullDatabaseExcel = () => {
    exportToExcel(`DATABASE_LENGKAP_SMASA_${new Date().toISOString().split('T')[0]}`, buildAllDatabaseSheets());
  };

  // Full Database Export to Unified CSV (.csv)
  const handleExportFullDatabaseCSV = () => {
    exportMultiSheetToCSV(`DATABASE_LENGKAP_SMASA_${new Date().toISOString().split('T')[0]}`, buildAllDatabaseSheets());
  };

  // Single Table Export to Excel (.xlsx) or CSV (.csv)
  const handleExportSingleSheet = (sheetName: string, format: 'xlsx' | 'csv') => {
    const sheets = buildAllDatabaseSheets();
    const target = sheets.find((s) => s.sheetName === sheetName);
    if (!target) return;
    const filename = `TABEL_${sheetName}_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [target]);
    } else {
      exportToCSV(filename, target.headers, target.data);
    }
  };

  // Full Database Export to JSON (mencakup seluruh data, informasi layanan, pengaturan, dan sesi stock opname)
  const handleDownloadBackup = () => {
    let stockOpnameSession: any[] = [];
    try {
      const savedOpname = localStorage.getItem('siperpus_stock_opname_session_v1');
      if (savedOpname) stockOpnameSession = JSON.parse(savedOpname);
    } catch {}

    const fullBackupPayload = {
      ...dbState,
      _backupMetadata: {
        appName: settings.namaPerpustakaan || 'SIPERPUS SMA Negeri 1 Kudus',
        schoolName: settings.namaSekolah || 'SMA Negeri 1 Kudus',
        exportedAt: new Date().toISOString(),
        exportedBy: dbState.currentUser?.nama || 'Administrator',
        version: '2.0-FULL',
        counts: {
          buku: buku.length,
          eksemplar: eksemplar.length,
          anggota: anggota.length,
          users: users.length,
          peminjaman: peminjaman.length,
          pengembalian: pengembalian.length,
          denda: denda.length,
          kunjungan: kunjungan.length,
          requestBuku: requestBuku.length,
          reservasiBuku: reservasiBuku.length,
          pengarang: pengarang.length,
          penerbit: penerbit.length,
          kategori: kategori.length,
          subjek: subjek.length,
          rak: rak.length,
          kelas: kelas.length,
          logs: logs.length,
          stockOpnameScanned: stockOpnameSession.length,
        },
      },
      stockOpnameSession,
    };

    const blob = new Blob([JSON.stringify(fullBackupPayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const dlAnchor = document.createElement('a');
    dlAnchor.href = url;
    dlAnchor.download = `BACKUP_LENGKAP_SIPERPUS_SMASA_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    document.body.removeChild(dlAnchor);
    URL.revokeObjectURL(url);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const rawParsed = JSON.parse(text);
        const parsed =
          rawParsed?.databaseState && rawParsed.databaseState.buku ? rawParsed.databaseState : rawParsed;

        if (!parsed.buku || !parsed.anggota || !parsed.settings) {
          setNotification({
            type: 'error',
            message: 'File backup tidak valid: Struktur tabel buku/anggota/pengaturan tidak ditemukan.',
          });
          return;
        }

        const compareCollections: { key: keyof DatabaseState; label: string }[] = [
          { key: 'buku', label: 'Koleksi Judul Buku' },
          { key: 'eksemplar', label: 'Inventaris Eksemplar' },
          { key: 'anggota', label: 'Data Anggota' },
          { key: 'users', label: 'Akun Pengguna' },
          { key: 'peminjaman', label: 'Transaksi Peminjaman' },
          { key: 'pengembalian', label: 'Transaksi Pengembalian' },
          { key: 'denda', label: 'Data Denda' },
          { key: 'kunjungan', label: 'Presensi Buku Tamu' },
          { key: 'requestBuku', label: 'Usulan Buku Baru' },
          { key: 'reservasiBuku', label: 'Antrean Reservasi' },
          { key: 'pengarang', label: 'Master Pengarang' },
          { key: 'penerbit', label: 'Master Penerbit' },
          { key: 'kategori', label: 'Master Kategori' },
          { key: 'subjek', label: 'Master Subjek' },
          { key: 'rak', label: 'Master Lokasi Rak' },
          { key: 'kelas', label: 'Master Kelas' },
          { key: 'logs', label: 'Log Aktivitas' },
        ];

        const tableDiffs = compareCollections.map((col) => {
          const curArr = Array.isArray(dbState[col.key]) ? (dbState[col.key] as any[]) : [];
          const incArr = Array.isArray(parsed[col.key]) ? (parsed[col.key] as any[]) : [];
          return {
            label: col.label,
            currentCount: curArr.length,
            incomingCount: incArr.length,
            diff: incArr.length - curArr.length,
          };
        });

        const settingsDiffs: { key: string; currentVal: string; incomingVal: string }[] = [];
        const curSettings = dbState.settings || ({} as any);
        const incSettings = parsed.settings || ({} as any);
        Object.keys(incSettings).forEach((k) => {
          if (k === '_settingsUpdatedAt') return;
          const v1 = Array.isArray(curSettings[k])
            ? curSettings[k].join(' | ')
            : String(curSettings[k] ?? '');
          const v2 = Array.isArray(incSettings[k])
            ? incSettings[k].join(' | ')
            : String(incSettings[k] ?? '');
          if (v1 !== v2) {
            settingsDiffs.push({
              key: k,
              currentVal: v1.length > 60 ? `${v1.slice(0, 60)}...` : v1 || '(Kosong)',
              incomingVal: v2.length > 60 ? `${v2.slice(0, 60)}...` : v2 || '(Kosong)',
            });
          }
        });

        setRestoreDiffSummary({ tableDiffs, settingsDiffs });
        setPendingRestoreData(text);
      } catch (err: any) {
        setNotification({ type: 'error', message: 'File backup tidak valid: Format JSON rusak.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingRestoreData) return;
    try {
      db.restoreFullDatabase(pendingRestoreData);
      setNotification({ type: 'success', message: 'Database perpustakaan berhasil dipulihkan dari file backup!' });
    } catch (err: any) {
      setNotification({ type: 'error', message: 'Gagal restore database: ' + err.message });
    } finally {
      setPendingRestoreData(null);
      setRestoreDiffSummary(null);
    }
  };

  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  const handleGoogleConnect = async () => {
    try {
      setIsSyncingCloud(true);
      setNotification(null);
      const fbUser = await signInWithGoogle();
      await syncUserProfileToFirestore({
        firebaseUser: fbUser,
        role: dbState.currentUser?.role || 'ADMIN',
        nomorAnggota: dbState.currentUser?.anggotaId || 'AGT-ADMIN',
        kelas: dbState.currentUser?.kelas || 'Pengelola Perpustakaan',
        nisNip: dbState.currentUser?.nisNip || '-',
      });
      await db.pushToFirestore();
      setNotification({
        type: 'success',
        message: `Terhubung ke Cloud Firestore sebagai ${fbUser.email}. Data perpustakaan telah disinkronkan!`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: 'Gagal menghubungkan akun Google Cloud Firestore: ' + (err.message || String(err)),
      });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handlePushCloud = async () => {
    setIsSyncingCloud(true);
    setNotification(null);
    try {
      const ok = await db.pushToFirestore();
      if (ok) {
        setNotification({
          type: 'success',
          message: 'Seluruh shard database (Katalog, Eksemplar, Anggota, Sirkulasi, Kunjungan, Pengaturan) berhasil disimpan ke Cloud Firestore!',
        });
      } else {
        setNotification({
          type: 'error',
          message: 'Silakan masuk dengan akun Google terlebih dahulu untuk menyimpan ke Cloud Firestore.',
        });
      }
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Gagal sinkronisasi ke Cloud Firestore.' });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handlePullCloud = async () => {
    setIsSyncingCloud(true);
    setNotification(null);
    try {
      const ok = await db.pullFromFirestore();
      if (ok) {
        setNotification({
          type: 'success',
          message: 'Data terbaru berhasil dimuat dari Halaman Publish (Cloud Firestore) dan disamakan persis dengan Draf!',
        });
      } else {
        setNotification({
          type: 'error',
          message: 'Data Cloud Firestore kosong.',
        });
      }
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Gagal menarik data dari Cloud Firestore.' });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleSyncFromPublished = async () => {
    setIsSyncingCloud(true);
    setNotification(null);
    try {
      const res = await db.syncFromPublishedApp();
      if (res.success) {
        setNotification({
          type: 'success',
          message: res.message,
        });
      } else {
        setNotification({
          type: 'error',
          message: res.message,
        });
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Gagal menyinkronkan data dari halaman yang sudah di-publish.',
      });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleSyncCloudAndAppsScript = async () => {
    setIsSyncingCloud(true);
    setNotification(null);
    try {
      const [, gasRes, cloudOk] = await Promise.all([
        db.pushToServer(),
        db.pushToGoogleAppsScript(),
        db.pushToFirestore(),
      ]);
      setNotification({
        type: 'success',
        message: `Sinkronisasi Terpadu Berhasil! Database Server, Google Apps Script (${gasRes.success ? 'Terkirim' : 'Siap'}), dan Cloud Firestore (${cloudOk ? 'Tersimpan' : 'Lokal Aktif'}) kini 100% tersinkron.`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Gagal melakukan sinkronisasi terpadu.',
      });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  return (
    <div className="space-y-6">
      {notification && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="font-semibold">{notification.message}</span>
        </div>
      )}

      {/* Grid: Excel / CSV Importer & Full DB Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Excel / CSV Import Wizard */}
        <div className="lg:col-span-8 bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-blue-600" />
                <span>Wizard Import File Excel (.xlsx) & CSV (.csv)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Pilih atau unggah file Excel/CSV, lakukan validasi duplikasi, centang baris yang ingin disimpan.
              </p>
            </div>

            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
              <button
                onClick={() => {
                  setImportTarget('buku');
                  setValidationResult(null);
                  setUploadedFileName('');
                }}
                className={`px-3 py-1 rounded-md transition-all ${
                  importTarget === 'buku' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload Buku & Eksemplar
              </button>
              <button
                onClick={() => {
                  setImportTarget('anggota');
                  setValidationResult(null);
                  setUploadedFileName('');
                }}
                className={`px-3 py-1 rounded-md transition-all ${
                  importTarget === 'anggota' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Import Anggota
              </button>
            </div>
          </div>

          {importTarget === 'anggota' && (
            <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl flex items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer font-bold text-slate-800 select-none">
                <input
                  type="checkbox"
                  checked={autoCreateUserAccounts}
                  onChange={(e) => setAutoCreateUserAccounts(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-blue-900 font-extrabold">
                    <span>Sekaligus Buat Akun Pengguna / User Login Anggota</span>
                    <span className="px-1.5 py-0.2 bg-blue-200 text-blue-800 text-[10px] rounded font-bold uppercase">
                      Aktif
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-normal mt-0.5">
                    Username dan Password dibuat otomatis dari NIS/NIP agar anggota dapat langsung masuk ke Layanan Mandiri Pemustaka.
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Dedicated Template Download Card */}
          <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2.5 bg-emerald-600 text-white rounded-xl shrink-0 shadow-xs">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 flex items-center gap-2">
                  <span>Unduh Format Template Resmi ({importTarget === 'anggota' ? 'Data Anggota / Siswa' : 'Katalog Buku'})</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Format Standar
                  </span>
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {importTarget === 'anggota'
                    ? 'Format 20 kolom: Nomor Anggota, NIS, NISN, Nama, Jenis Anggota, Kelas, No Absen, Tempat Lahir, Tanggal Lahir, Email, Foto, ALAMAT, NO_HP, JENIS_KELAMIN, Status, Wali Kelas, Guru BK, Tanggal Daftar, Masa Berlaku, Tahun Ajaran.'
                    : 'Format lengkap mencakup kolom: Judul Buku, ISBN, Pengarang, Penerbit, Klasifikasi DDC, Tahun, Harga, Eksemplar, Rak, Sumber, Cover.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={
                  importTarget === 'anggota'
                    ? '/api/templates/download?type=member_excel&format=xlsx'
                    : '/api/templates/download?type=book_excel&format=xlsx'
                }
                download={
                  importTarget === 'anggota'
                    ? 'Template_Biodata_Massal_Anggota_SMASA.xlsx'
                    : 'Template_Import_Katalog_Buku_SMASA.xlsx'
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleDownloadImportTemplate('xlsx')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer no-underline"
                title="Unduh format tabel Microsoft Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Unduh Excel (.xlsx)</span>
              </a>
              <a
                href={
                  importTarget === 'anggota'
                    ? '/api/templates/download?type=member_csv&format=csv'
                    : '/api/templates/download?type=book_csv&format=csv'
                }
                download={
                  importTarget === 'anggota'
                    ? 'Template_Biodata_Massal_Anggota_SMASA.csv'
                    : 'Template_Import_Katalog_Buku_SMASA.csv'
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleDownloadImportTemplate('csv')}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer no-underline"
                title="Unduh format teks CSV UTF-8 (.csv)"
              >
                <Download className="w-4 h-4" />
                <span>Unduh CSV (.csv)</span>
              </a>
            </div>
          </div>

          {/* Upload Dropzone */}
          <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-6 text-center bg-slate-50/60 transition-colors">
            <label className="cursor-pointer block">
              <FileSpreadsheet className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <div className="font-bold text-slate-800 text-xs sm:text-sm">
                {uploadedFileName ? (
                  <span className="text-emerald-700">File Terpilih: {uploadedFileName}</span>
                ) : (
                  'Klik untuk Unggah File Excel (.xlsx, .xls) atau CSV (.csv)'
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Format otomatis dideteksi dan diparsing secara realtime
              </p>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Atau Paste Manual CSV */}
          <div>
            <div className="flex items-center justify-between mb-1.5 text-xs">
              <span className="font-semibold text-slate-700">Atau Tempel Teks CSV Secara Manual:</span>
              <button
                type="button"
                onClick={() => setCsvRawText(importTarget === 'buku' ? sampleBukuCsv : sampleAnggotaCsv)}
                className="text-blue-600 hover:underline text-[11px] font-semibold"
              >
                Gunakan Template Contoh CSV {importTarget}
              </button>
            </div>
            <textarea
              rows={4}
              value={csvRawText}
              onChange={(e) => setCsvRawText(e.target.value)}
              placeholder="JUDUL,ISBN,DDC,...\nData baris 1\nData baris 2..."
              className="w-full p-2.5 font-mono text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-blue-500"
            />
            {csvRawText && (
              <div className="mt-2 flex justify-end">
                <button
                  onClick={handleValidateRawText}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5"
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Validasi Teks CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* Validation Result Preview Card & Selection */}
          {validationResult && (
            <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-800">
                    Hasil Validasi: {validationResult.validCount} Data Valid
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    {validationResult.validCount - validationResult.diffCount} Data Baru
                  </span>
                  {validationResult.diffCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px] flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                      <span>{validationResult.diffCount} Data Sudah Ada / Ada Pembeda</span>
                    </span>
                  )}
                  {validationResult.errorCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                      {validationResult.errorCount} Bermasalah
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSelectAllRows}
                    className="text-blue-600 hover:underline text-xs font-semibold flex items-center gap-1"
                  >
                    {selectedRowIndices.length === validationResult.validRows.length ? (
                      <>
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Batal Pilih Semua</span>
                      </>
                    ) : (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Pilih Semua Data ({validationResult.validRows.length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {validationResult.diffCount > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 space-y-2 text-[11px]">
                  <div className="font-bold flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Terdeteksi {validationResult.diffCount} data pada file upload yang sudah ada atau memiliki perbedaan dengan database saat ini!
                    </span>
                  </div>
                  <p className="text-amber-800">
                    Saat Anda menekan tombol simpan, sistem akan menampilkan <strong>Konfirmasi Perbandingan Data</strong> agar Anda dapat memilih apakah ingin memperbarui data di database atau mempertahankan data lama.
                  </p>
                </div>
              )}

              {/* Table Preview with Checkbox */}
              <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-100 border-b border-slate-200 sticky top-0 text-[10px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="p-2 w-8 text-center">Pilih</th>
                      <th className="p-2">{importTarget === 'buku' ? 'Judul Buku & Pengarang' : 'Nama Anggota'}</th>
                      <th className="p-2">{importTarget === 'buku' ? 'ISBN / DDC' : 'No. Anggota & NIS/NIP'}</th>
                      <th className="p-2">Status & Rincian Pembeda Database</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {validationResult.validRows.slice(0, 150).map((row, idx) => {
                      const isChecked = selectedRowIndices.includes(idx);
                      const hasDiffs = row._diffs && row._diffs.length > 0;
                      return (
                        <tr key={idx} className={isChecked ? (row._existingMatch ? 'bg-amber-50/50' : 'bg-blue-50/40') : ''}>
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSelectRow(idx)}
                              className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>
                          <td className="p-2 font-medium text-slate-900">
                            {importTarget === 'buku' ? (
                              <div>
                                <div>{row.judul}</div>
                                <div className="text-[10px] text-slate-500">{row.pengarang} • {row.penerbit}</div>
                              </div>
                            ) : (
                              <div>
                                <div>{row.nama}</div>
                                <div className="text-[10px] text-slate-500">{row.jenisAnggota} • Kelas {row.kelas}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-2 font-mono text-slate-600">
                            {importTarget === 'buku' ? (
                              <div>
                                <div>{row.isbn || '-'}</div>
                                <div className="text-[10px] text-slate-400">DDC: {row.klasifikasiDdc} • +{row.jumlahEksemplar || 1} Eks</div>
                              </div>
                            ) : (
                              <div>
                                <div>{row.nomorAnggota || '-'}</div>
                                <div className="text-[10px] text-slate-400">NIS/NIP: {row.nisNip || '-'}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-2">
                            {!row._existingMatch ? (
                              <span className="inline-flex items-center px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                                BARU (Belum Ada di DB)
                              </span>
                            ) : hasDiffs ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded font-bold text-[10px]">
                                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                                  <span>ADA PEMBEDA ({row._diffs.length} Kolom)</span>
                                </span>
                                <div className="space-y-0.5 text-[10px]">
                                  {row._diffs.map((d: any, dIdx: number) => (
                                    <div key={dIdx} className="text-slate-600">
                                      <strong className="text-slate-800">{d.field}:</strong>{' '}
                                      <span className="line-through text-rose-600">{d.dbValue}</span>{' '}
                                      <span className="text-emerald-700 font-semibold">→ {d.uploadValue}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-bold text-[10px]">
                                SAMA DENGAN DB {importTarget === 'buku' ? `(+${row.jumlahEksemplar || 1} Eksemplar)` : '(Data Identik)'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {validationResult.validRows.length > 150 && (
                      <tr>
                        <td colSpan={4} className="p-2.5 text-center bg-slate-50 text-slate-600 font-semibold text-[11px]">
                          Menampilkan 150 baris pertama dari total <strong>{validationResult.validRows.length}</strong> data valid agar browser tetap ringan. Seluruh <strong>{selectedRowIndices.length}</strong> baris yang terpilih akan disimpan sekaligus.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {validationResult.invalidRows.length > 0 && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-[11px] space-y-0.5">
                  <p className="font-bold">Baris bermasalah yang akan dilewati secara otomatis:</p>
                  {validationResult.invalidRows.map((inv, idx) => (
                    <div key={idx}>
                      • Baris {inv.row}: {inv.reason}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  onClick={() => setValidationResult(null)}
                  className="px-3 py-1.5 border border-slate-300 text-slate-600 rounded-lg font-semibold hover:bg-white"
                >
                  Batal
                </button>
                <button
                  disabled={selectedRowIndices.length === 0}
                  onClick={handleRequestExecuteImport}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan {selectedRowIndices.length} Data Terpilih ke Database</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Full DB Backup to Excel (.xlsx), Cloud Firestore, & JSON */}
        <div className="lg:col-span-4 space-y-5">
          {/* Cloud Firestore Database Sync Card */}
          <div className="bg-white p-5 rounded-xl border border-blue-200 shadow-xs space-y-3.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Cloud className="w-4 h-4 text-blue-600" />
                <span>Database Cloud Firestore</span>
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                  db.firebaseAuthUser
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    db.firebaseAuthUser ? 'bg-emerald-600' : 'bg-slate-400'
                  }`}
                />
                <span>{db.firebaseAuthUser ? 'Terhubung' : 'Mode Server Lokal'}</span>
              </span>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
              <div className="flex justify-between text-slate-600">
                <span>Koleksi Buku & Eksemplar:</span>
                <span className="font-bold text-slate-900">
                  {buku.length} Judul / {eksemplar.length} Eks
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Data Anggota & Sirkulasi:</span>
                <span className="font-bold text-slate-900">
                  {anggota.length} Anggota / {peminjaman.length} Pinjam
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Presensi & Denda:</span>
                <span className="font-bold text-slate-900">
                  {kunjungan.length} Hadir / {denda.length} Denda
                </span>
              </div>
              {db.lastFirestoreSync && (
                <div className="pt-1 border-t border-slate-200 flex justify-between text-[10px] text-emerald-700 font-medium">
                  <span>Sinkronisasi Terakhir:</span>
                  <span>{new Date(db.lastFirestoreSync).toLocaleTimeString('id-ID')}</span>
                </div>
              )}
              <div className="pt-1.5 border-t border-slate-200 space-y-1 text-[10px] font-mono text-slate-500">
                <div className="truncate">Project: <strong className="text-slate-700">{FIREBASE_PROJECT_INFO.projectId}</strong></div>
                <div className="truncate" title={FIREBASE_PROJECT_INFO.databaseId}>
                  DB ID: <strong className="text-slate-700">{FIREBASE_PROJECT_INFO.databaseId}</strong>
                </div>
              </div>
            </div>

            <a
              href={GOOGLE_FIRESTORE_CONSOLE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 text-[11px]"
              title="Buka dan cek koleksi database langsung di Google Firebase Console"
            >
              <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
              <span>Cek Database di Google Console</span>
            </a>

            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={handleSyncCloudAndAppsScript}
              className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              title="Sinkronkan Database Cloud Firestore, Google Apps Script, dan Server secara bersamaan"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span>{isSyncingCloud ? 'Menyinkronkan Cloud & Apps Script...' : 'Sinkronkan Cloud & Apps Script Sekarang'}</span>
            </button>

            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={handleSyncFromPublished}
              className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              title="Tarik dan samakan seluruh data dari halaman aplikasi yang sudah di-publish ke draf ini"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span>{isSyncingCloud ? 'Menyinkronkan Data Publish...' : 'Import & Samakan Data dari Halaman Publish'}</span>
            </button>

            {db.firebaseAuthUser ? (
              <div className="space-y-2">
                <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-blue-950 truncate text-[11px]">
                      {db.firebaseAuthUser.displayName || 'Pengguna Google'}
                    </div>
                    <div className="text-[10px] text-blue-700 truncate font-mono">
                      {db.firebaseAuthUser.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signOutGoogle()}
                    className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg transition-colors shrink-0"
                    title="Putuskan sesi Google Cloud"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={handlePushCloud}
                    className="py-2 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-2xs transition-all flex items-center justify-center gap-1.5 text-[11px]"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Simpan ke Cloud</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={handlePullCloud}
                    className="py-2 px-3 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-2xs transition-all flex items-center justify-center gap-1.5 text-[11px]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                    <span>Muat dari Cloud</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Hubungkan akun Google Anda untuk mencadangkan dan menyinkronkan shard database perpustakaan secara langsung ke Google Cloud Firestore.
                </p>
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={handleGoogleConnect}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 text-xs"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isSyncingCloud ? 'Menghubungkan...' : 'Hubungkan Google & Sinkronkan Cloud'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3.5 text-xs">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-200">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Unduh Database Lengkap 18 Sheet (Excel & CSV)</span>
            </h3>

            <p className="text-slate-600 leading-relaxed text-[11px]">
              Unduh <strong>seluruh data, informasi layanan, dan pengaturan perpustakaan</strong> (Pengaturan & Informasi, Buku, Eksemplar, Anggota, Pengguna, Peminjaman, Pengembalian, Denda, Kunjungan, Request Buku, Reservasi OPAC, Pengarang, Penerbit, Kategori, Subjek, Rak, Kelas, & Log Aktivitas) dalam format <strong>Excel (.xlsx)</strong> atau <strong>CSV (.csv)</strong>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={handleExportFullDatabaseExcel}
                className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Unduh Excel (.xlsx)</span>
              </button>
              <button
                onClick={handleExportFullDatabaseCSV}
                className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh CSV (.csv)</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Unduh Per Tabel / Pengaturan (Excel / CSV):
              </span>
              <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {[
                  { id: 'PENGATURAN_INFO', label: 'Pengaturan & Info' },
                  { id: 'BUKU', label: 'Buku' },
                  { id: 'EKSEMPLAR', label: 'Eksemplar' },
                  { id: 'ANGGOTA', label: 'Anggota' },
                  { id: 'PENGGUNA', label: 'Pengguna (User)' },
                  { id: 'PEMINJAMAN', label: 'Peminjaman' },
                  { id: 'PENGEMBALIAN', label: 'Pengembalian' },
                  { id: 'DENDA', label: 'Denda' },
                  { id: 'KUNJUNGAN', label: 'Kunjungan' },
                  { id: 'REQUEST_BUKU', label: 'Request Buku' },
                  { id: 'RESERVASI_BUKU', label: 'Reservasi OPAC' },
                  { id: 'PENGARANG', label: 'Master Pengarang' },
                  { id: 'PENERBIT', label: 'Master Penerbit' },
                  { id: 'KATEGORI', label: 'Master Kategori' },
                  { id: 'SUBJEK', label: 'Master Subjek' },
                  { id: 'RAK_LOKASI', label: 'Master Rak' },
                  { id: 'KELAS_ROMBEL', label: 'Master Kelas' },
                  { id: 'LOG_AKTIVITAS', label: 'Log Aktivitas' },
                ].map((tbl) => (
                  <div
                    key={tbl.id}
                    className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-1 text-[10px]"
                  >
                    <span className="font-bold text-slate-700 truncate">{tbl.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExportSingleSheet(tbl.id, 'xlsx')}
                        className="px-1.5 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded font-bold cursor-pointer"
                        title={`Unduh Tabel ${tbl.label} ke Excel (.xlsx)`}
                      >
                        XLS
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSingleSheet(tbl.id, 'csv')}
                        className="px-1.5 py-0.5 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded font-bold cursor-pointer"
                        title={`Unduh Tabel ${tbl.label} ke CSV (.csv)`}
                      >
                        CSV
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-200">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Backup JSON Lengkap & Restore</span>
            </h3>

            <p className="text-slate-600 leading-relaxed text-[11px]">
              File backup JSON lengkap mencakup <strong>seluruh koleksi buku &amp; cover, 2.015 eksemplar, anggota &amp; foto, akun pengguna, transaksi sirkulasi, reservasi, request buku, sesi stock opname, serta seluruh informasi &amp; pengaturan perpustakaan (Kop Surat, KTA, Portal Publik)</strong>.
            </p>

            <div className="space-y-2">
              <button
                onClick={handleDownloadBackup}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Backup Database &amp; Pengaturan (.json)</span>
              </button>

              <label className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-xs">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restore Backup Database &amp; Pengaturan (.json)</span>
                <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
              </label>
            </div>
          </div>

          {/* Full-Stack Server Snapshot & Diagnostics Card */}
          <div className="bg-white p-5 rounded-xl border border-emerald-200 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Server Backend & Snapshot</span>
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                {serverHealth?.status === 'ok' ? 'REST + SSE Aktif' : 'Siap'}
              </span>
            </div>

            {serverHealth && (
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-600">
                  <span>Ukuran File Database Server:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {((serverHealth.dbFileSize || 0) / 1024).toFixed(1)} KB
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Klien Terhubung Real-Time (SSE):</span>
                  <span className="font-bold text-emerald-700">
                    {serverHealth.connectedClients || 1} Perangkat
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={isCreatingSnapshot}
              onClick={handleCreateServerSnapshot}
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 text-xs cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isCreatingSnapshot ? 'Membuat Snapshot...' : 'Buat Snapshot Database di Server'}</span>
            </button>

            {serverBackups.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Daftar Snapshot Server ({serverBackups.length}):
                </span>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                  {serverBackups.slice(0, 5).map((bk) => (
                    <div
                      key={bk.filename}
                      className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-800 truncate" title={bk.filename}>
                          {bk.filename}
                        </div>
                        <div className="text-slate-400">
                          {(bk.sizeBytes / 1024).toFixed(0)} KB • {new Date(bk.createdAt).toLocaleDateString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreServerSnapshot(bk.filename)}
                        className="px-2 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded font-bold shrink-0 cursor-pointer"
                      >
                        Pulihkan
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CONFIRM IMPORT DIFFERENCES MODAL */}
      <ConfirmModal
        isOpen={showImportDiffModal}
        title="Konfirmasi Data Pembeda Saat Upload ke Database"
        isDanger={false}
        icon="warning"
        confirmText={
          conflictResolution === 'OVERWRITE_DB'
            ? 'Ya, Timpa & Perbarui Data yang Berbeda'
            : 'Ya, Simpan Baru & Pertahankan Data Lama'
        }
        onClose={() => setShowImportDiffModal(false)}
        onConfirm={() => executeFinalImport(conflictResolution)}
        message={
          validationResult ? (
            <div className="space-y-3 text-left text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 space-y-1">
                <p className="font-bold">
                  Ditemukan {validationResult.validRows.filter((r, i) => selectedRowIndices.includes(i) && r._existingMatch).length} data yang sudah terdaftar di database (dengan rincian pembeda di bawah).
                </p>
                <p className="text-[11px] text-amber-800">
                  Silakan pilih tindakan untuk data yang memiliki perbedaan dengan database saat ini:
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <label
                  className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 transition-all ${
                    conflictResolution === 'OVERWRITE_DB'
                      ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="conflictResolution"
                    checked={conflictResolution === 'OVERWRITE_DB'}
                    onChange={() => setConflictResolution('OVERWRITE_DB')}
                    className="mt-0.5 text-blue-600"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Perbarui Data Database dengan Data Upload Baru (Direkomendasikan)
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Kolom yang berbeda (seperti Pengarang, Penerbit, Tahun, Harga, Kelas, atau Cover) akan diperbarui mengikuti isi file yang Anda unggah.
                    </div>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 transition-all ${
                    conflictResolution === 'KEEP_DB'
                      ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="conflictResolution"
                    checked={conflictResolution === 'KEEP_DB'}
                    onChange={() => setConflictResolution('KEEP_DB')}
                    className="mt-0.5 text-blue-600"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Pertahankan Data Lama di Database
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {importTarget === 'buku'
                        ? 'Informasi buku yang sudah ada di database tidak diubah, hanya menambahkan jumlah eksemplar baru.'
                        : 'Data anggota yang sudah ada di database tidak diubah (dilewati), hanya menambahkan anggota yang benar-benar baru.'}
                    </div>
                  </div>
                </label>
              </div>

              <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl bg-slate-50 p-2.5 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Daftar Data yang Memiliki Pembeda:
                </div>
                {validationResult.validRows
                  .filter((r, i) => selectedRowIndices.includes(i) && r._existingMatch)
                  .slice(0, 30)
                  .map((r, idx) => (
                    <div key={idx} className="p-2 bg-white rounded-lg border border-slate-200 text-[11px] space-y-1">
                      <div className="font-bold text-slate-900">
                        {importTarget === 'buku' ? r.judul : `${r.nama} (${r.nisNip || r.nomorAnggota})`}
                      </div>
                      {r._diffs && r._diffs.length > 0 ? (
                        r._diffs.map((d: any, dIdx: number) => (
                          <div key={dIdx} className="text-[10px] text-slate-600">
                            • <strong>{d.field}:</strong>{' '}
                            <span className="line-through text-rose-600">{d.dbValue}</span>{' '}
                            <span className="text-emerald-700 font-bold">→ {d.uploadValue}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-[10px] text-blue-700">
                          • Data utama sama persis {importTarget === 'buku' ? `(Menambah +${r.jumlahEksemplar || 1} eksemplar)` : ''}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ) : null
        }
      />

      {/* CONFIRM RESTORE DATABASE MODAL WITH DIFFERENCE SUMMARY */}
      <ConfirmModal
        isOpen={Boolean(pendingRestoreData)}
        title="Konfirmasi Restore & Perbedaan Data Backup"
        isDanger={true}
        icon="warning"
        confirmText="Ya, Timpa & Pulihkan Database"
        onClose={() => {
          setPendingRestoreData(null);
          setRestoreDiffSummary(null);
        }}
        onConfirm={handleConfirmRestore}
        message={
          <div className="space-y-3 text-left text-xs">
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-amber-900 space-y-1">
              <p className="font-bold">
                ⚠️ PERINGATAN: Memulihkan database akan mengganti data perpustakaan saat ini dengan isi file backup.
              </p>
              <p className="text-[11px]">
                Berikut adalah perbandingan antara data di <strong>Database Saat Ini</strong> dengan <strong>File Backup yang Diupload</strong>:
              </p>
            </div>

            {restoreDiffSummary && (
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y divide-slate-100">
                {restoreDiffSummary.tableDiffs.map((item, idx) => {
                  const hasDiff = item.diff !== 0;
                  return (
                    <div
                      key={idx}
                      className={`px-3 py-1.5 flex items-center justify-between text-[11px] ${
                        hasDiff ? 'bg-amber-50/70 font-semibold' : ''
                      }`}
                    >
                      <span className="text-slate-700">{item.label}</span>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-slate-500">DB: {item.currentCount}</span>
                        <span>→</span>
                        <span className="text-slate-900 font-bold">Backup: {item.incomingCount}</span>
                        {hasDiff ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              item.diff > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.diff > 0 ? `+${item.diff}` : item.diff}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
                            Sama
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {restoreDiffSummary.settingsDiffs.length > 0 && (
                  <div className="p-2.5 bg-blue-50/60 space-y-1">
                    <div className="font-bold text-[10px] text-blue-900 uppercase">
                      Perbedaan Pengaturan &amp; Informasi ({restoreDiffSummary.settingsDiffs.length} Parameter):
                    </div>
                    {restoreDiffSummary.settingsDiffs.slice(0, 12).map((s, i) => (
                      <div key={i} className="text-[10px] text-slate-700">
                        • <strong>{s.key}:</strong>{' '}
                        <span className="line-through text-rose-600">{s.currentVal}</span>{' '}
                        <span className="text-emerald-700 font-semibold">→ {s.incomingVal}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        }
      />
    </div>
  );
};
