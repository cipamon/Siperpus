import React, { useState } from 'react';
import {
  X,
  UploadCloud,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  Sparkles,
  Layers,
  Check,
  Link2,
  Database,
} from 'lucide-react';
import { PRESET_BOOK_COLLECTIONS } from '../data/presetKoleksiBuku';
import { exportToExcel, exportToCSV, parseUploadedFile } from '../utils/exportImport';
import { syncSmasaCatalogFromCsv } from '../services/catalogSyncService';
import { db } from '../services/db';
import { KondisiBuku } from '../types';

interface ImportBukuModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportBukuModal: React.FC<ImportBukuModalProps> = ({ isOpen, onClose, onSuccess }) => {
  if (!isOpen) return null;

  const dbState = db.getState();
  const [activeTab, setActiveTab] = useState<'file' | 'paste_sheet' | 'preset' | 'template'>('file');

  // DEFAULT EXEMPLAR SETTINGS FOR FILE UPLOAD
  const [defaultExemplarQty, setDefaultExemplarQty] = useState<number>(2);
  const [defaultRakName, setDefaultRakName] = useState<string>(
    dbState.rak[0]?.namaRak || 'Rak Koleksi Utama'
  );
  const [defaultSumber, setDefaultSumber] = useState<string>('Dana BOS');

  // FILE UPLOAD STATE
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [selectedFileRowIndices, setSelectedFileRowIndices] = useState<number[]>([]);
  const [parsingError, setParsingError] = useState('');

  // PASTE / GOOGLE SHEETS STATE
  const [csvContent, setCsvContent] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);

  // PRESET TAB STATE
  const [selectedPkgId, setSelectedPkgId] = useState<string>(PRESET_BOOK_COLLECTIONS[0].id);
  const [selectedPresetBookIsbns, setSelectedPresetBookIsbns] = useState<string[]>(
    PRESET_BOOK_COLLECTIONS[0].books.map((b) => b.isbn)
  );

  const currentPkg =
    PRESET_BOOK_COLLECTIONS.find((p) => p.id === selectedPkgId) || PRESET_BOOK_COLLECTIONS[0];

  // Smart row mapper that detects headers or standard positional columns for unified Book + Exemplar upload
  const mapUploadedRows = (headers: string[], rows: string[][]) => {
    const normHeaders = headers.map((h) => (h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));

    const findColIdx = (keywords: string[], fallbackIdx: number): number => {
      const idx = normHeaders.findIndex((h) => keywords.some((kw) => h.includes(kw)));
      return idx !== -1 ? idx : fallbackIdx;
    };

    // Detect if this is Google Form SMASA format (col 0 = timestamp, col 1 = judul buku)
    const isGoogleFormFormat =
      normHeaders[0]?.includes('timestamp') || normHeaders[0]?.includes('waktu');

    const idxJudul = isGoogleFormFormat ? 1 : findColIdx(['judul', 'title', 'namabuku'], 0);
    const idxIsbn = isGoogleFormFormat ? 6 : findColIdx(['isbn'], 1);
    const idxPengarang = isGoogleFormFormat
      ? 2
      : findColIdx(['pengarang', 'penulis', 'author'], 2);
    const idxPenerbit = isGoogleFormFormat
      ? 4
      : findColIdx(['penerbit', 'publisher'], 3);
    const idxDdc = isGoogleFormFormat ? 5 : findColIdx(['ddc', 'klasifikasi', 'kode'], 4);
    const idxKategori = isGoogleFormFormat
      ? 9
      : findColIdx(['kategori', 'jenis', 'category'], 5);
    const idxTahun = isGoogleFormFormat ? 3 : findColIdx(['tahun', 'year'], 6);
    const idxHarga = isGoogleFormFormat ? -1 : findColIdx(['harga', 'price'], 7);
    const idxJumlahEks = isGoogleFormFormat
      ? 7
      : findColIdx(['jumlah', 'eksemplar', 'qty', 'stok', 'copy'], 8);
    const idxRak = isGoogleFormFormat ? 8 : findColIdx(['rak', 'lokasi', 'shelf'], 9);
    const idxSumber = isGoogleFormFormat ? -1 : findColIdx(['sumber', 'dana', 'source'], 10);
    const idxKondisi = isGoogleFormFormat ? -1 : findColIdx(['kondisi', 'condition'], 11);
    const idxBarcode = isGoogleFormFormat ? -1 : findColIdx(['barcode', 'kodeeksemplar', 'noinduk'], 12);
    const idxCover = isGoogleFormFormat ? 10 : findColIdx(['cover', 'foto', 'gambar'], -1);

    return rows
      .filter((cols) => cols.length > 0 && cols.some((c) => c && String(c).trim() !== ''))
      .map((cols, idx) => {
        const getVal = (colIndex: number) =>
          colIndex >= 0 && colIndex < cols.length ? String(cols[colIndex] ?? '').trim() : '';

        const judul = getVal(idxJudul);
        const isbn = getVal(idxIsbn);
        const pengarang = getVal(idxPengarang) || 'Penulis SMASA';
        const penerbit = getVal(idxPenerbit) || 'Penerbit SMASA';
        const ddc = getVal(idxDdc) || '000';
        const kategori = getVal(idxKategori) || 'Buku Teks Pelajaran';
        const tahun = parseInt(getVal(idxTahun), 10) || new Date().getFullYear();
        const harga = parseInt(getVal(idxHarga).replace(/[^0-9]/g, ''), 10) || 65000;

        const rawQty = parseInt(getVal(idxJumlahEks), 10);
        const jumlahEksemplar = !isNaN(rawQty) && rawQty >= 0 ? rawQty : defaultExemplarQty;
        const lokasiRak = getVal(idxRak) || defaultRakName;
        const sumberPengadaan = getVal(idxSumber) || defaultSumber;
        const rawKondisi = getVal(idxKondisi).toUpperCase();
        const kondisi: KondisiBuku =
          rawKondisi === 'RUSAK RINGAN' || rawKondisi === 'RUSAK BERAT'
            ? (rawKondisi as KondisiBuku)
            : 'BAIK';
        const barcode = getVal(idxBarcode);
        const coverUrl = getVal(idxCover);

        const isValid = Boolean(judul && judul.length > 0);
        return {
          rowNum: idx + 2,
          judul,
          isbn,
          pengarang,
          penerbit,
          ddc,
          kategori,
          tahun,
          harga,
          jumlahEksemplar,
          lokasiRak,
          sumberPengadaan,
          kondisi,
          barcode,
          coverUrl,
          isValid,
          reason: isValid ? 'Siap Diimpor (Buku + Eksemplar)' : 'Judul buku kosong',
        };
      });
  };

  // Handle File Upload (.xlsx, .xls, .csv)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setParsingError('');

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0) {
        throw new Error('File tidak memiliki baris data.');
      }

      const mapped = mapUploadedRows(parsed.headers, parsed.rows);
      setParsedRows(mapped);
      const validIndices = mapped.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
      setSelectedFileRowIndices(validIndices);
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses file upload.');
      setParsedRows([]);
    }
  };

  const handleToggleFileRow = (idx: number) => {
    setSelectedFileRowIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllFileRows = () => {
    const validIndices = parsedRows.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
    if (selectedFileRowIndices.length === validIndices.length) {
      setSelectedFileRowIndices([]);
    } else {
      setSelectedFileRowIndices(validIndices);
    }
  };

  const handleUpdateParsedRowQty = (idx: number, newQty: number) => {
    setParsedRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, jumlahEksemplar: Math.max(0, newQty) } : row))
    );
  };

  const handleUpdateParsedRowRak = (idx: number, newRak: string) => {
    setParsedRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, lokasiRak: newRak } : row))
    );
  };

  const handleUpdateParsedRowCover = (idx: number, newCoverUrl: string) => {
    setParsedRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, coverUrl: newCoverUrl } : row))
    );
  };

  const handleExecuteFileImport = () => {
    const validSelected = parsedRows.filter(
      (r, idx) => selectedFileRowIndices.includes(idx) && r.isValid
    );
    if (validSelected.length === 0) {
      setParsingError('Pilih minimal satu baris buku & eksemplar yang valid.');
      return;
    }

    const res = db.importBooksAndExemplars(
      validSelected.map((r) => ({
        judul: r.judul,
        isbn: r.isbn,
        pengarang: r.pengarang,
        penerbit: r.penerbit,
        klasifikasiDdc: r.ddc,
        kategori: r.kategori,
        tahunTerbit: r.tahun,
        harga: r.harga,
        jumlahEksemplar: r.jumlahEksemplar,
        lokasiRak: r.lokasiRak,
        sumberPengadaan: r.sumberPengadaan,
        kondisi: r.kondisi,
        barcode: r.barcode,
        coverUrl: r.coverUrl,
      }))
    );

    onSuccess(
      `Upload Buku & Eksemplar Berhasil! Ditambahkan ${res.booksAdded} judul buku baru (${res.booksMatched} judul digabungkan) serta ${res.exemplarsAdded} eksemplar fisik dari file "${uploadedFileName}".`
    );
    onClose();
  };

  // Handle Paste CSV or Google Sheet Sync
  const handleSyncPasteCsv = () => {
    if (!csvContent.trim()) {
      setParsingError('Teks CSV / Spreadsheet masih kosong.');
      return;
    }
    try {
      const lines = csvContent
        .trim()
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      if (lines.length >= 2 && !lines[0].toLowerCase().includes('timestamp')) {
        const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
        const rawRows = lines
          .slice(1)
          .map((l) => l.split(',').map((v) => v.replace(/^"|"$/g, '').trim()));
        const mapped = mapUploadedRows(headers, rawRows).filter((r) => r.isValid);
        const res = db.importBooksAndExemplars(
          mapped.map((r) => ({
            judul: r.judul,
            isbn: r.isbn,
            pengarang: r.pengarang,
            penerbit: r.penerbit,
            klasifikasiDdc: r.ddc,
            kategori: r.kategori,
            tahunTerbit: r.tahun,
            harga: r.harga,
            jumlahEksemplar: r.jumlahEksemplar,
            lokasiRak: r.lokasiRak,
            sumberPengadaan: r.sumberPengadaan,
            kondisi: r.kondisi,
            barcode: r.barcode,
            coverUrl: r.coverUrl,
          }))
        );
        onSuccess(
          `Upload Teks CSV Berhasil! +${res.booksAdded} judul buku baru dan +${res.exemplarsAdded} eksemplar fisik berhasil disimpan.`
        );
        onClose();
        return;
      }

      const result = syncSmasaCatalogFromCsv(csvContent);
      onSuccess(
        `Upload Katalog & Eksemplar Berhasil! +${result.booksAdded} judul buku baru & +${result.exemplarsAdded} eksemplar fisik ditambahkan.`
      );
      onClose();
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses teks CSV.');
    }
  };

  const handleFetchGoogleSheet = async () => {
    if (!sheetUrl.trim()) {
      setParsingError('Masukkan URL Google Sheets terlebih dahulu.');
      return;
    }
    setIsSyncingSheet(true);
    setParsingError('');
    try {
      let exportUrl = sheetUrl.trim();
      const match = exportUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        exportUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      }
      const res = await fetch(exportUrl);
      if (!res.ok) {
        throw new Error(
          'Tidak dapat mengakses Google Sheet. Pastikan akses berbagi diatur ke "Siapa saja yang memiliki link".'
        );
      }
      const text = await res.text();
      const result = syncSmasaCatalogFromCsv(text);
      onSuccess(
        `Sinkronisasi Google Sheets Berhasil! +${result.booksAdded} buku baru & +${result.exemplarsAdded} eksemplar fisik berhasil dimasukkan.`
      );
      onClose();
    } catch (err: any) {
      setParsingError(err.message || 'Gagal mengambil data dari Google Sheets.');
    } finally {
      setIsSyncingSheet(false);
    }
  };

  // Preset Handlers
  const handleTogglePresetBook = (isbn: string) => {
    setSelectedPresetBookIsbns((prev) =>
      prev.includes(isbn) ? prev.filter((i) => i !== isbn) : [...prev, isbn]
    );
  };

  const handleSelectAllPreset = () => {
    if (selectedPresetBookIsbns.length === currentPkg.books.length) {
      setSelectedPresetBookIsbns([]);
    } else {
      setSelectedPresetBookIsbns(currentPkg.books.map((b) => b.isbn));
    }
  };

  const handleExecutePresetImport = () => {
    const booksToImport = currentPkg.books.filter((b) => selectedPresetBookIsbns.includes(b.isbn));
    if (booksToImport.length === 0) return;

    const res = db.importPresetBooksPackage(booksToImport);
    onSuccess(
      `Sukses mengimpor paket "${currentPkg.categoryName}": +${res.booksAdded} judul buku baru dan +${res.exemplarsAdded} eksemplar fisik!`
    );
    onClose();
  };

  const handleSeedAllSmasaCatalog = async () => {
    const res = await db.seedMasterCatalogAndExemplars();
    onSuccess(
      `Berhasil memuat Katalog Lengkap SMASA: +${res.booksAdded} judul buku dan +${res.exemplarsAdded} eksemplar fisik!`
    );
    onClose();
  };

  // Unified Template Downloads (Book + Exemplar + Cover in 1 File)
  const templateHeaders = [
    'JUDUL_BUKU',
    'ISBN',
    'NAMA_PENGARANG',
    'NAMA_PENERBIT',
    'KLASIFIKASI_DDC',
    'KATEGORI',
    'TAHUN_TERBIT',
    'HARGA',
    'JUMLAH_EKSEMPLAR',
    'LOKASI_RAK',
    'SUMBER_PENGADAAN',
    'KONDISI_FISIK',
    'BARCODE_OPSIONAL',
    'COVER_BUKU_URL',
  ];

  const templateSampleData = [
    [
      'Fisika SMA/MA Kelas XI Kurikulum Merdeka',
      '978-602-244-678-2',
      'Marianna Magdalena',
      'Kemdikbudristek',
      '530',
      'Buku Teks Pelajaran',
      2024,
      75000,
      5,
      'Rak Sains & Matematika',
      'Dana BOS Reguler',
      'BAIK',
      '',
      'https://drive.google.com/thumbnail?id=1UTuHBk7PrGe8IyJjKOHXrfp-tntrQn2H&sz=w500',
    ],
    [
      'Bumi Manusia Roman Sejarah',
      '978-979-973-123-5',
      'Pramoedya Ananta Toer',
      'Lentera Dipantara',
      '813',
      'Fiksi & Sastra',
      2023,
      125000,
      3,
      'Rak Kayu Fiksi',
      'Hibah Alumni',
      'BAIK',
      '',
      'https://covers.openlibrary.org/b/isbn/9789799731235-L.jpg',
    ],
    [
      'Sejarah Masjid Menara Kudus & Kearifan Lokal',
      '978-602-832-771-4',
      'Dr. Nur Said',
      'IAIN Kudus Press',
      '959.8',
      'Sosial & Sejarah',
      2022,
      95000,
      4,
      'Rak Sejarah & Referensi',
      'APBD Provinsi',
      'BAIK',
      '',
      '',
    ],
  ];

  const handleDownloadTemplateExcel = () => {
    exportToExcel('Template_Upload_Buku_dan_Eksemplar_SMASA', [
      { sheetName: 'Buku_dan_Eksemplar', headers: templateHeaders, data: templateSampleData },
    ]);
  };

  const handleDownloadTemplateCSV = () => {
    exportToCSV('Template_Upload_Buku_dan_Eksemplar_SMASA', templateHeaders, templateSampleData);
  };

  const totalExemplarsToCreate = parsedRows
    .filter((r, idx) => selectedFileRowIndices.includes(idx) && r.isValid)
    .reduce((sum, r) => sum + (Number(r.jumlahEksemplar) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-xl">
              <UploadCloud className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">
                Upload & Impor Data Buku + Eksemplar (Satu Pintu)
              </h3>
              <p className="text-[11px] text-blue-200">
                Unggah 1 file Excel (.xlsx) / CSV untuk langsung menyimpan Katalog Judul Buku sekaligus Eksemplar Fisik & Lokasi Rak
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-200 bg-slate-50 text-xs overflow-x-auto">
          <button
            onClick={() => {
              setActiveTab('file');
              setParsingError('');
            }}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'file'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-blue-600" />
            <span>1. Upload File Excel / CSV (Buku + Eksemplar)</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('paste_sheet');
              setParsingError('');
            }}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'paste_sheet'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="w-4 h-4 text-emerald-600" />
            <span>2. Tempel CSV / Link Google Sheets</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('preset');
              setParsingError('');
            }}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'preset'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>3. Katalog Siap Pakai (SMASA & Kemdikbud)</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('template');
              setParsingError('');
            }}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'template'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-4 h-4 text-indigo-600" />
            <span>4. Unduh Template Gabungan</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 text-xs space-y-4">
          {parsingError && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{parsingError}</span>
            </div>
          )}

          {/* TAB 1: UNIFIED FILE UPLOAD (BUKU + EKSEMPLAR) */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              {/* Default Exemplar Generator Settings Bar */}
              <div className="p-4 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-emerald-50/60 border border-blue-200 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-700" />
                    <span className="font-extrabold text-slate-900">
                      Pengaturan Otomatis Eksemplar Fisik Saat Upload Buku
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">
                    Buku + Eksemplar Dijadikan Satu
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Jika file Excel/CSV memiliki kolom <strong>JUMLAH_EKSEMPLAR</strong> & <strong>LOKASI_RAK</strong>, sistem otomatis menggunakannya. Jika kolom tersebut kosong di file Anda, sistem akan menggunakan nilai default di bawah ini:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Default Jumlah Eksemplar / Judul
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={defaultExemplarQty}
                      onChange={(e) => setDefaultExemplarQty(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-blue-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Default Lokasi Rak Buku
                    </label>
                    <input
                      type="text"
                      value={defaultRakName}
                      onChange={(e) => setDefaultRakName(e.target.value)}
                      placeholder="Contoh: Rak Koleksi Utama"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Default Sumber Pengadaan
                    </label>
                    <input
                      type="text"
                      value={defaultSumber}
                      onChange={(e) => setDefaultSumber(e.target.value)}
                      placeholder="Contoh: Dana BOS"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Dropzone */}
              <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/40 rounded-2xl p-6 text-center transition-all cursor-pointer relative">
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <div className="flex flex-col items-center">
                  <div className="p-3 bg-white shadow-xs rounded-2xl border border-slate-200 mb-2">
                    <FileSpreadsheet className="w-8 h-8 text-emerald-600" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-900">
                    {uploadedFileName
                      ? `File Terpilih: ${uploadedFileName}`
                      : 'Klik atau Tarik File Excel (.xlsx, .xls) / CSV Buku & Eksemplar ke Sini'}
                  </h4>
                  <p className="text-slate-500 text-[11px] mt-1 max-w-lg">
                    1 kali upload langsung mendaftarkan <strong>Judul Buku, Pengarang, Penerbit, DDC</strong> sekaligus meng-generate <strong>Eksemplar Fisik, Barcode (EXP-...), Nomor Induk, dan Lokasi Rak</strong>.
                  </p>
                </div>
              </div>

              {/* Preview Table with Editable Exemplar Qty & Rack */}
              {parsedRows.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">
                        Pratinjau Gabungan ({parsedRows.length} Baris)
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">
                        {selectedFileRowIndices.length} Judul Buku Terpilih
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        +{totalExemplarsToCreate} Eksemplar Fisik Akan Dibuat
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSelectAllFileRows}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Pilih / Batal Semua
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 font-bold text-slate-700 text-[10px] uppercase sticky top-0">
                        <tr>
                          <th className="py-2 px-2 text-center w-8">#</th>
                          <th className="py-2 px-2">Judul Buku & ISBN</th>
                          <th className="py-2 px-2">Pengarang & Penerbit</th>
                          <th className="py-2 px-2">DDC</th>
                          <th className="py-2 px-2 w-24 text-center">Jml Eksemplar</th>
                          <th className="py-2 px-2 w-36">Lokasi Rak</th>
                          <th className="py-2 px-2 w-44">Cover Buku (URL)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {parsedRows.slice(0, 150).map((r, idx) => {
                          const isChecked = selectedFileRowIndices.includes(idx);
                          return (
                            <tr key={idx} className={isChecked ? 'bg-blue-50/30' : 'bg-white opacity-60'}>
                              <td className="py-1.5 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={!r.isValid}
                                  onChange={() => handleToggleFileRow(idx)}
                                  className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="font-bold text-slate-900 line-clamp-1">{r.judul}</div>
                                <div className="font-mono text-[10px] text-slate-500">
                                  {r.isbn || 'ISBN Otomatis'} • Thn {r.tahun}
                                </div>
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="font-semibold text-slate-700 line-clamp-1">{r.pengarang}</div>
                                <div className="text-[10px] text-slate-500 line-clamp-1">{r.penerbit}</div>
                              </td>
                              <td className="py-1.5 px-2 font-mono font-bold text-blue-700">{r.ddc}</td>
                              <td className="py-1.5 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={r.jumlahEksemplar}
                                  onChange={(e) => handleUpdateParsedRowQty(idx, Number(e.target.value))}
                                  className="w-16 px-2 py-1 border border-emerald-300 bg-emerald-50/50 rounded text-center font-bold text-emerald-900"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={r.lokasiRak}
                                  onChange={(e) => handleUpdateParsedRowRak(idx, e.target.value)}
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                                />
                              </td>
                              <td className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={r.coverUrl || ''}
                                  onChange={(e) => handleUpdateParsedRowCover(idx, e.target.value)}
                                  placeholder="URL Cover / Otomatis"
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-[10px] font-mono"
                                />
                              </td>
                            </tr>
                          );
                        })}
                        {parsedRows.length > 150 && (
                          <tr>
                            <td colSpan={7} className="py-2.5 px-3 text-center bg-slate-50 text-slate-600 font-semibold text-[11px]">
                              Menampilkan 150 baris pertama dari total <strong>{parsedRows.length}</strong> baris agar browser tetap ringan. Seluruh <strong>{selectedFileRowIndices.length}</strong> baris yang terpilih tetap akan disimpan sekaligus saat klik tombol Simpan.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PASTE CSV OR GOOGLE SHEETS LINK */}
          {activeTab === 'paste_sheet' && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                <label className="block font-extrabold text-emerald-950">
                  Opsi A: Tarik Langsung dari Link Google Sheets (Buku + Eksemplar)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/1xxxx.../edit?usp=sharing"
                    className="flex-1 px-3.5 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={isSyncingSheet}
                    onClick={handleFetchGoogleSheet}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    <span>{isSyncingSheet ? 'Menarik Data...' : 'Tarik & Simpan Buku + Eksemplar'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-extrabold text-slate-800">
                  Opsi B: Tempel (Paste) Baris CSV / Spreadsheet Buku & Eksemplar
                </label>
                <textarea
                  rows={7}
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  placeholder={`JUDUL_BUKU,ISBN,NAMA_PENGARANG,NAMA_PENERBIT,KLASIFIKASI_DDC,KATEGORI,TAHUN_TERBIT,HARGA,JUMLAH_EKSEMPLAR,LOKASI_RAK\n"Fisika SMA Kelas XI","978-602-244-678-2","Marianna","Kemdikbud","530","Buku Teks Pelajaran",2024,75000,4,"Rak Sains"`}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px] focus:bg-white focus:outline-blue-500"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSyncPasteCsv}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    <span>Proses Teks CSV (Buku + Eksemplar)</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PRESET COLLECTIONS */}
          {activeTab === 'preset' && (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-extrabold text-amber-950 text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>Muat Cepat Seluruh Katalog Resmi SMASA Kudus + Eksemplar</span>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Masukkan seluruh daftar katalog buku SMASA beserta eksemplar fisiknya sekaligus dalam 1 klik.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSeedAllSmasaCatalog}
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-extrabold text-xs shrink-0 shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Layers className="w-4 h-4" />
                  <span>Muat Seluruh Buku & Eksemplar SMASA</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {PRESET_BOOK_COLLECTIONS.map((pkg) => {
                  const isSelected = pkg.id === selectedPkgId;
                  return (
                    <button
                      key={pkg.id}
                      onClick={() => {
                        setSelectedPkgId(pkg.id);
                        setSelectedPresetBookIsbns(pkg.books.map((b) => b.isbn));
                      }}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 mb-1.5">
                          {pkg.badge}
                        </span>
                        <div className="font-bold text-slate-900 text-xs line-clamp-1">{pkg.categoryName}</div>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-2">
                        {pkg.books.length} Judul + Eksemplar
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">{currentPkg.categoryName}</h4>
                    <p className="text-[11px] text-slate-500">{currentPkg.description}</p>
                  </div>
                  <button
                    onClick={handleSelectAllPreset}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 shadow-2xs cursor-pointer"
                  >
                    {selectedPresetBookIsbns.length === currentPkg.books.length ? (
                      <>
                        <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                        <span>Batal Pilih Semua</span>
                      </>
                    ) : (
                      <>
                        <Square className="w-3.5 h-3.5 text-slate-400" />
                        <span>Pilih Semua ({currentPkg.books.length})</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {currentPkg.books.map((b) => {
                    const isChecked = selectedPresetBookIsbns.includes(b.isbn);
                    return (
                      <div
                        key={b.isbn}
                        onClick={() => handleTogglePresetBook(b.isbn)}
                        className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-white border-blue-300 shadow-xs'
                            : 'bg-white/60 border-slate-200 opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="w-4 h-4 rounded text-blue-600"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{b.judul}</div>
                            <div className="text-[11px] text-slate-500">
                              {b.pengarang} • {b.penerbit} • DDC {b.klasifikasiDdc}
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold text-[10px] shrink-0">
                          +{b.defaultExemplarQty} Eksemplar
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DOWNLOAD UNIFIED TEMPLATE */}
          {activeTab === 'template' && (
            <div className="space-y-4 max-w-2xl mx-auto py-2">
              <div className="text-center">
                <FileSpreadsheet className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
                <h4 className="font-extrabold text-base text-slate-900">
                  Template Gabungan Upload Buku & Eksemplar Fisik
                </h4>
                <p className="text-slate-600 text-xs mt-1">
                  Satu file template sudah mencakup data <strong>Bibliografi Buku</strong> sekaligus <strong>Jumlah Eksemplar, Lokasi Rak, Sumber Dana, Kondisi, dan Barcode</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleDownloadTemplateExcel}
                  className="p-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs cursor-pointer"
                >
                  <div className="p-2.5 bg-emerald-600 text-white rounded-xl">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-emerald-950 text-xs">
                      Unduh Template Excel (.xlsx)
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      Format Gabungan Buku + Eksemplar
                    </div>
                  </div>
                </button>

                <button
                  onClick={handleDownloadTemplateCSV}
                  className="p-4 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs cursor-pointer"
                >
                  <div className="p-2.5 bg-blue-600 text-white rounded-xl">
                    <Download className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-blue-950 text-xs">
                      Unduh Template CSV (.csv)
                    </div>
                    <div className="text-[11px] text-blue-700 mt-0.5">
                      Format Gabungan Buku + Eksemplar
                    </div>
                  </div>
                </button>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 space-y-1.5">
                <div className="font-bold text-slate-800">
                  Kolom pada Template Gabungan Buku & Eksemplar:
                </div>
                <div className="font-mono text-[10px] text-slate-700 leading-relaxed">
                  JUDUL_BUKU • ISBN • NAMA_PENGARANG • NAMA_PENERBIT • KLASIFIKASI_DDC • KATEGORI • TAHUN_TERBIT • HARGA • <strong className="text-emerald-700">JUMLAH_EKSEMPLAR</strong> • <strong className="text-emerald-700">LOKASI_RAK</strong> • <strong className="text-emerald-700">SUMBER_PENGADAAN</strong> • <strong className="text-emerald-700">KONDISI_FISIK</strong> • <strong className="text-emerald-700">BARCODE_OPSIONAL</strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-600">
            {activeTab === 'file' && (
              <span>
                Terpilih: <strong className="text-slate-900">{selectedFileRowIndices.length}</strong> judul buku &{' '}
                <strong className="text-emerald-700">+{totalExemplarsToCreate} eksemplar fisik</strong>
              </span>
            )}
            {activeTab === 'preset' && (
              <span>
                Terpilih: <strong className="text-slate-900">{selectedPresetBookIsbns.length}</strong> paket buku + eksemplar
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>

            {activeTab === 'file' && (
              <button
                onClick={handleExecuteFileImport}
                disabled={selectedFileRowIndices.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  Simpan {selectedFileRowIndices.length} Buku & {totalExemplarsToCreate} Eksemplar
                </span>
              </button>
            )}

            {activeTab === 'preset' && (
              <button
                onClick={handleExecutePresetImport}
                disabled={selectedPresetBookIsbns.length === 0}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Impor {selectedPresetBookIsbns.length} Paket Buku & Eksemplar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
