import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  ExternalLink,
  RefreshCw,
  Plus,
  BookOpen,
  Layers,
  ArrowRight,
  Info,
  CheckSquare,
  Square,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { db } from '../services/db';
import { Settings, CustomEbookRuangBaca } from '../types';

interface RuangBacaExportImportSectionProps {
  settings: Settings;
  customBooks: CustomEbookRuangBaca[];
  onUpdateCustomBooks: (newBooks: CustomEbookRuangBaca[]) => void;
  onNavigateToPreview?: () => void;
  onNavigateToCollection?: () => void;
}

interface ParsedImportRow {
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
  description?: string;
  isValid: boolean;
  validationError?: string;
}

export const RuangBacaExportImportSection: React.FC<RuangBacaExportImportSectionProps> = ({
  settings,
  customBooks,
  onUpdateCustomBooks,
  onNavigateToPreview,
  onNavigateToCollection,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [activePreviewTab, setActivePreviewTab] = useState<'all' | 'valid' | 'invalid'>('all');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ==============================================================
  // 1. TEMPLATE GENERATION (EXCEL & CSV)
  // ==============================================================
  const TEMPLATE_HEADERS = [
    'No',
    'Judul E-Book',
    'Penulis / Pengarang',
    'Penerbit',
    'Tahun Terbit',
    'Kelas',
    'Kategori / Mata Pelajaran',
    'Tipe Buku (buku_siswa / buku_guru)',
    'ISBN',
    'Link PDF / E-Book (Wajib)',
    'Link Cover Buku (Opsional)',
    'Deskripsi / Sinopsis (Opsional)',
  ];

  const SAMPLE_DATA = [
    {
      'No': 1,
      'Judul E-Book': 'Buku Siswa Matematika Tingkat Lanjut SMA Kelas 11',
      'Penulis / Pengarang': 'Al Azhary Masta, Zetra Hainul Putra',
      'Penerbit': 'Pusat Perbukuan Kemendikdasmen',
      'Tahun Terbit': '2024',
      'Kelas': '11',
      'Kategori / Mata Pelajaran': 'Matematika',
      'Tipe Buku (buku_siswa / buku_guru)': 'buku_siswa',
      'ISBN': '978-623-194-432-1',
      'Link PDF / E-Book (Wajib)': 'https://buku.kemendikdasmen.go.id/katalog/buku-siswa-matematika-tingkat-lanjut-kelas-xi.pdf',
      'Link Cover Buku (Opsional)': 'https://buku.kemendikdasmen.go.id/storage/covers/matematika_xi_cover.jpg',
      'Deskripsi / Sinopsis (Opsional)': 'Buku teks utama mata pelajaran Matematika Tingkat Lanjut fase F kurikulum merdeka.',
    },
    {
      'No': 2,
      'Judul E-Book': 'Modul Ajar Fisika Gelombang Elektromagnetik & Termodinamika',
      'Penulis / Pengarang': 'Tim MGMP Fisika SMAN 1 Kudus',
      'Penerbit': 'SMA Negeri 1 Kudus',
      'Tahun Terbit': '2025',
      'Kelas': '12',
      'Kategori / Mata Pelajaran': 'Fisika',
      'Tipe Buku (buku_siswa / buku_guru)': 'buku_guru',
      'ISBN': '-',
      'Link PDF / E-Book (Wajib)': 'https://drive.google.com/uc?export=download&id=1A2B3C4D5E6F7G8H9I0J_MODUL_FISIKA',
      'Link Cover Buku (Opsional)': 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?w=400',
      'Deskripsi / Sinopsis (Opsional)': 'Bahan ajar dan rangkuman intisari praktikum fisika sekolah.',
    },
    {
      'No': 3,
      'Judul E-Book': 'Laskar Pelangi (Edisi Khusus Literasi)',
      'Penulis / Pengarang': 'Andrea Hirata',
      'Penerbit': 'Bentang Pustaka',
      'Tahun Terbit': '2023',
      'Kelas': 'Umum',
      'Kategori / Mata Pelajaran': 'Novel, Fiksi & Sastra',
      'Tipe Buku (buku_siswa / buku_guru)': 'buku_siswa',
      'ISBN': '978-979-1227-02-5',
      'Link PDF / E-Book (Wajib)': 'https://perpustakaan.kemdikbud.go.id/koleksi/laskar-pelangi.pdf',
      'Link Cover Buku (Opsional)': 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400',
      'Deskripsi / Sinopsis (Opsional)': 'Kisah inspiratif tentang perjuangan anak-anak Belitong dalam menuntut ilmu.',
    },
  ];

  const handleDownloadExcelTemplate = () => {
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(SAMPLE_DATA, { header: TEMPLATE_HEADERS });

      // Auto-fit column widths
      ws['!cols'] = [
        { wch: 6 },  // No
        { wch: 45 }, // Judul
        { wch: 28 }, // Penulis
        { wch: 28 }, // Penerbit
        { wch: 14 }, // Tahun
        { wch: 12 }, // Kelas
        { wch: 25 }, // Kategori
        { wch: 22 }, // Tipe Buku
        { wch: 18 }, // ISBN
        { wch: 45 }, // Link PDF
        { wch: 35 }, // Link Cover
        { wch: 40 }, // Deskripsi
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Template E-Book');
      XLSX.writeFile(wb, 'Template_Import_Ebook_Ruang_Baca.xlsx');
    } catch (err: any) {
      alert('Gagal mengunduh template Excel: ' + (err?.message || 'Error'));
    }
  };

  const handleDownloadCsvTemplate = () => {
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(SAMPLE_DATA, { header: TEMPLATE_HEADERS });
      XLSX.utils.book_append_sheet(wb, ws, 'Template');
      const csvString = XLSX.utils.sheet_to_csv(ws);

      const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Template_Import_Ebook_Ruang_Baca.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert('Gagal mengunduh template CSV: ' + (err?.message || 'Error'));
    }
  };

  // ==============================================================
  // 2. EXPORT DATA (EXCEL & CSV)
  // ==============================================================
  const generateExportRows = () => {
    return customBooks.map((b, idx) => ({
      'No': idx + 1,
      'Judul E-Book': b.title || '-',
      'Penulis / Pengarang': b.writer || '-',
      'Penerbit': b.publisher || settings.namaSekolah || '-',
      'Tahun Terbit': b.published_year || '-',
      'Kelas': b.class || 'Umum',
      'Kategori / Mata Pelajaran': b.category || 'E-Book Sekolah',
      'Tipe Buku (buku_siswa / buku_guru)': b.book_type || 'buku_siswa',
      'ISBN': b.isbn || '-',
      'Link PDF / E-Book (Wajib)': b.attachment || b.sibiUrl || '-',
      'Link Cover Buku (Opsional)': b.image || '-',
      'Deskripsi / Sinopsis (Opsional)': b.description || '-',
      'Sumber Asal': b.externalWebSource || b.sourceUrl || 'Input Manual',
    }));
  };

  const handleExportExcel = () => {
    if (customBooks.length === 0) {
      alert('Belum ada data koleksi e-book tambahan untuk diekspor.');
      return;
    }
    try {
      const rows = generateExportRows();
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);

      ws['!cols'] = [
        { wch: 6 },
        { wch: 45 },
        { wch: 28 },
        { wch: 28 },
        { wch: 14 },
        { wch: 12 },
        { wch: 25 },
        { wch: 22 },
        { wch: 18 },
        { wch: 45 },
        { wch: 35 },
        { wch: 40 },
        { wch: 20 },
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Koleksi E-Book');
      const filename = `Koleksi_EBook_Ruang_Baca_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (err: any) {
      alert('Gagal mengekspor Excel: ' + (err?.message || 'Error'));
    }
  };

  const handleExportCsv = () => {
    if (customBooks.length === 0) {
      alert('Belum ada data koleksi e-book tambahan untuk diekspor.');
      return;
    }
    try {
      const rows = generateExportRows();
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Koleksi');
      const csvString = XLSX.utils.sheet_to_csv(ws);

      const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const filename = `Koleksi_EBook_Ruang_Baca_${new Date().toISOString().slice(0, 10)}.csv`;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert('Gagal mengekspor CSV: ' + (err?.message || 'Error'));
    }
  };

  // ==============================================================
  // 3. FILE PARSING & IMPORT PROCESSING
  // ==============================================================
  const normalizeKey = (key: string): string => {
    return key
      .toLowerCase()
      .trim()
      .replace(/[_\-\/\.\s\(\)]+/g, ' ');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      processFile(selectedFile);
    }
  };

  const processFile = async (uploadedFile: File) => {
    setFile(uploadedFile);
    setIsParsing(true);
    setParseError('');
    setSuccessMsg('');
    setParsedRows([]);
    setSelectedRowIds(new Set());

    try {
      const data = await uploadedFile.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        throw new Error('File tidak memiliki sheet yang valid.');
      }

      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

      if (!rawJson || rawJson.length === 0) {
        throw new Error('File kosong atau tidak memiliki baris data.');
      }

      const parsedList: ParsedImportRow[] = rawJson.map((row, idx) => {
        // Map fields intelligently across possible key names
        let title = '';
        let writer = '';
        let publisher = settings.namaSekolah || 'SMA Negeri 1 Kudus';
        let year = '2025';
        let bookClass = 'Umum';
        let category = 'E-Book Sekolah';
        let bookType: 'buku_siswa' | 'buku_guru' = 'buku_siswa';
        let isbn = '-';
        let attachment = '';
        let image = '';
        let description = '';

        for (const [rawKey, val] of Object.entries(row)) {
          const k = normalizeKey(rawKey);
          const v = String(val ?? '').trim();

          if (k.includes('judul') || k.includes('title') || k === 'nama' || k.includes('nama buku')) {
            title = v;
          } else if (k.includes('penulis') || k.includes('pengarang') || k.includes('writer') || k.includes('author')) {
            writer = v;
          } else if (k.includes('penerbit') || k.includes('publisher')) {
            if (v) publisher = v;
          } else if (k.includes('tahun') || k.includes('year')) {
            if (v) year = v;
          } else if (k.includes('kelas') || k.includes('class') || k.includes('tingkat')) {
            if (v) bookClass = v;
          } else if (k.includes('kategori') || k.includes('category') || k.includes('mapel') || k.includes('genre')) {
            if (v) category = v;
          } else if (k.includes('tipe') || k.includes('type') || k.includes('jenis')) {
            if (v.toLowerCase().includes('guru')) {
              bookType = 'buku_guru';
            } else {
              bookType = 'buku_siswa';
            }
          } else if (k.includes('isbn')) {
            if (v) isbn = v;
          } else if (
            k.includes('pdf') ||
            k.includes('attachment') ||
            k.includes('link e book') ||
            k.includes('link buku') ||
            k.includes('url pdf') ||
            k.includes('tautan') ||
            (k === 'link' && !k.includes('cover')) ||
            (k === 'url' && !k.includes('cover'))
          ) {
            attachment = v;
          } else if (k.includes('cover') || k.includes('image') || k.includes('gambar') || k.includes('sampul')) {
            image = v;
          } else if (k.includes('deskripsi') || k.includes('description') || k.includes('sinopsis') || k.includes('ringkasan')) {
            description = v;
          }
        }

        // Clean & validate
        const cleanTitle = title.trim();
        const cleanAttachment = attachment.trim();
        let isValid = true;
        let validationError = '';

        if (!cleanTitle) {
          isValid = false;
          validationError = 'Judul buku wajib diisi.';
        } else if (!cleanAttachment) {
          isValid = false;
          validationError = 'Link PDF/E-Book wajib diisi.';
        }

        const generatedId = `EBOOK-IMP-${Date.now().toString(36)}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`;

        return {
          id: generatedId,
          title: cleanTitle || `E-Book Baris ${idx + 1}`,
          writer: writer || 'Penulis / Pengarang',
          publisher,
          published_year: year,
          level: `Kelas ${bookClass}`,
          class: bookClass,
          category: category || 'E-Book Sekolah',
          book_type: bookType,
          isbn: isbn || '-',
          image: image || '',
          attachment: cleanAttachment,
          description,
          isValid,
          validationError,
        };
      });

      setParsedRows(parsedList);

      // Select valid rows by default
      const validIds = new Set(parsedList.filter((r) => r.isValid).map((r) => r.id));
      setSelectedRowIds(validIds);

      if (validIds.size === 0) {
        setParseError('Tidak ditemukan baris yang memenuhi syarat (wajib memiliki kolom Judul dan Link PDF).');
      }
    } catch (err: any) {
      setParseError(err?.message || 'Gagal membaca isi file. Pastikan format file sesuai.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleToggleSelectRow = (id: string) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllValid = () => {
    const validIds = new Set(parsedRows.filter((r) => r.isValid).map((r) => r.id));
    setSelectedRowIds(validIds);
  };

  const handleDeselectAll = () => {
    setSelectedRowIds(new Set());
  };

  const handleExecuteImport = async () => {
    const selectedRows = parsedRows.filter((r) => selectedRowIds.has(r.id) && r.isValid);
    if (selectedRows.length === 0) {
      alert('Pilih minimal 1 baris e-book valid untuk diimpor.');
      return;
    }

    setIsSubmitting(true);
    setParseError('');

    try {
      const formattedNewBooks: CustomEbookRuangBaca[] = selectedRows.map((r) => ({
        id: r.id,
        title: r.title,
        writer: r.writer,
        publisher: r.publisher,
        published_year: r.published_year,
        level: r.level,
        class: r.class,
        category: r.category,
        book_type: r.book_type,
        isbn: r.isbn,
        image: r.image,
        attachment: r.attachment,
        sibiUrl: r.attachment,
        externalWebSource: file?.name ? `Import File: ${file.name}` : 'Import File Spreadsheet',
        importedAt: Date.now(),
        description: r.description,
      }));

      let finalCustomBooks: CustomEbookRuangBaca[] = [];
      if (importMode === 'replace') {
        finalCustomBooks = formattedNewBooks;
      } else {
        // Append mode with duplicate protection by title + attachment
        const existingMap = new Set(customBooks.map((b) => `${b.title.toLowerCase()}|${b.attachment}`));
        const filteredNew = formattedNewBooks.filter(
          (b) => !existingMap.has(`${b.title.toLowerCase()}|${b.attachment}`)
        );
        finalCustomBooks = [...filteredNew, ...customBooks];
      }

      // Update state and persistence
      onUpdateCustomBooks(finalCustomBooks);

      const updatedSettings: Settings = {
        ...settings,
        ruangBacaCustomBooks: finalCustomBooks,
        _settingsUpdatedAt: Date.now(),
      };

      db.updateSettings(updatedSettings);
      await db.pushToServer(true);

      setSuccessMsg(
        `Alhamdulillah! Sebanyak ${selectedRows.length} E-Book berhasil diimpor dan disimpan permanen ke dalam database Ruang Baca Virtual!`
      );
      setParsedRows([]);
      setSelectedRowIds(new Set());
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setParseError(err?.message || 'Gagal menyimpan data e-book ke server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.filter((r) => !r.isValid).length;

  const displayedRows = parsedRows.filter((r) => {
    if (activePreviewTab === 'valid') return r.isValid;
    if (activePreviewTab === 'invalid') return !r.isValid;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* ============================================================ */}
      {/* HERO BANNER: EXPORT & IMPORT RUANG BACA                      */}
      {/* ============================================================ */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-lg border border-emerald-700/40 relative overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold">
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
            <span>Manajemen Data Spreadsheet • Microsoft Excel (.xlsx) &amp; CSV (.csv)</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Export &amp; Import Koleksi E-Book Ruang Baca
          </h2>

          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
            Kelola puluhan hingga ribuan e-book, modul ajar, atau e-journal sekolah melalui spreadsheet. 
            Unduh template berstandar, isi link PDF dan data buku, lalu unggah kembali untuk dimasukkan secara instan ke katalog Ruang Baca Virtual.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-emerald-200 font-bold">
              📚 Koleksi E-Book Saat Ini: <strong>{customBooks.length} Buku</strong>
            </span>
            {onNavigateToCollection && (
              <button
                type="button"
                onClick={onNavigateToCollection}
                className="px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/30 text-teal-200 font-semibold cursor-pointer transition-all"
              >
                Lihat Daftar Koleksi →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Messages */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl flex items-center justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="font-bold text-xs sm:text-sm">{successMsg}</div>
          </div>
          {onNavigateToPreview && (
            <button
              type="button"
              onClick={onNavigateToPreview}
              className="px-3 py-1.5 bg-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer hover:bg-emerald-800 transition-all shrink-0"
            >
              Lihat di Ruang Baca →
            </button>
          )}
        </div>
      )}

      {parseError && (
        <div className="p-4 bg-rose-50 border border-rose-300 text-rose-800 rounded-2xl flex items-center gap-3 text-xs font-semibold shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>{parseError}</div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2-COLUMN SECTION: TEMPLATE DOWNLOAD & EXPORT DATA            */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        {/* CARD 1: UNDUH TEMPLATE */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Download className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900">1. Unduh Template Import</h3>
                <p className="text-[11px] text-slate-500">
                  Gunakan format kolom resmi agar data terpetakan secara sempurna.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 text-[11px] text-slate-600">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Format Kolom yang Didukung:</span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-600 text-[10.5px]">
                <li><strong>Judul E-Book (Wajib)</strong>: Nama atau judul lengkap buku.</li>
                <li><strong>Link PDF / E-Book (Wajib)</strong>: URL langsung file PDF (Google Drive publik, website sekolah, repositori).</li>
                <li><strong>Penulis, Penerbit, Tahun</strong>: Identitas bibliografi buku.</li>
                <li><strong>Kelas &amp; Kategori</strong>: Memudahkan siswa memfilter bahan ajar.</li>
                <li><strong>Link Cover (Opsional)</strong>: URL foto sampul depan (JPG/PNG).</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleDownloadExcelTemplate}
              className="flex-1 min-w-[150px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Template Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="flex-1 min-w-[140px] px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>Download Template CSV (.csv)</span>
            </button>
          </div>
        </div>

        {/* CARD 2: EXPORT KOLEKSI */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900">2. Export Koleksi E-Book Terdaftar</h3>
                <p className="text-[11px] text-slate-500">
                  Unduh seluruh daftar e-book Ruang Baca untuk arsip, backup, atau audit data.
                </p>
              </div>
            </div>

            <div className="bg-blue-50/70 p-3.5 rounded-2xl border border-blue-100 space-y-1.5 text-[11px] text-blue-900">
              <div className="font-extrabold flex items-center justify-between">
                <span>Total E-Book Siap Ekspor:</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white font-mono text-[10px]">
                  {customBooks.length} E-Book
                </span>
              </div>
              <p className="text-[10.5px] text-blue-700 leading-relaxed">
                File ekspor mencakup judul, penulis, penerbit, jenjang, kategori, tautan file PDF, serta tautan sampul buku.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={customBooks.length === 0}
              className="flex-1 min-w-[150px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export ke Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={customBooks.length === 0}
              className="flex-1 min-w-[140px] px-4 py-2.5 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <FileText className="w-4 h-4 text-sky-400" />
              <span>Export ke CSV (.csv)</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. UPLOAD AREA (DRAG & DROP / FILE INPUT)                    */}
      {/* ============================================================ */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5 text-xs">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>3. Unggah File E-Book (Excel / CSV)</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Pilih file spreadsheet (.xlsx, .xls, .csv) yang telah diisi sesuai template.
            </p>
          </div>

          {parsedRows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setParsedRows([]);
                setSelectedRowIds(new Set());
                setFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="px-3 py-1.5 text-slate-500 hover:text-rose-600 font-bold hover:bg-rose-50 rounded-xl transition-all cursor-pointer flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset &amp; Batalkan</span>
            </button>
          )}
        </div>

        {/* Upload Drop Zone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all ${
            file
              ? 'border-emerald-400 bg-emerald-50/40 hover:bg-emerald-50/60'
              : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx, .xls, .csv, text/csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="max-w-md mx-auto space-y-3">
            <div className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-md ${
              file ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
            }`}>
              {isParsing ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : file ? (
                <FileSpreadsheet className="w-7 h-7" />
              ) : (
                <Upload className="w-7 h-7" />
              )}
            </div>

            <div>
              {file ? (
                <>
                  <div className="font-extrabold text-sm text-slate-900">
                    {file.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Ukuran: {(file.size / 1024).toFixed(1)} KB • Klik untuk mengganti file
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bold text-sm text-slate-800">
                    Klik atau Seret File Excel / CSV ke sini
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Mendukung format <strong>.XLSX</strong>, <strong>.XLS</strong>, dan <strong>.CSV</strong>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* PARSED DATA PREVIEW & VALIDATION TABLE                       */}
        {/* ============================================================ */}
        {parsedRows.length > 0 && (
          <div className="space-y-4 pt-2">
            {/* Mode & Action Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-bold text-slate-700">Mode Import:</span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-xl cursor-pointer font-semibold shadow-2xs">
                  <input
                    type="radio"
                    name="importMode"
                    value="append"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                    className="text-blue-600 cursor-pointer"
                  />
                  <span>Tambahkan ke Koleksi yang Ada (Append)</span>
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-rose-300 rounded-xl cursor-pointer font-semibold text-rose-800 shadow-2xs">
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="text-rose-600 cursor-pointer"
                  />
                  <span>Gantikan Seluruh Koleksi (Replace)</span>
                </label>
              </div>

              {/* Selection Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllValid}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl font-bold text-slate-700 cursor-pointer transition-all"
                >
                  Pilih Semua Valid ({validCount})
                </button>
                <button
                  type="button"
                  onClick={handleDeselectAll}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl font-bold text-slate-700 cursor-pointer transition-all"
                >
                  Batal Pilih
                </button>
              </div>
            </div>

            {/* Filter Tabs (All / Valid / Invalid) */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setActivePreviewTab('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    activePreviewTab === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({parsedRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivePreviewTab('valid')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activePreviewTab === 'valid'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-emerald-700 hover:text-emerald-900'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  <span>Siap Impor ({validCount})</span>
                </button>
                {invalidCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActivePreviewTab('invalid')}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activePreviewTab === 'invalid'
                        ? 'bg-white text-rose-800 shadow-xs'
                        : 'text-rose-700 hover:text-rose-900'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                    <span>Bermasalah ({invalidCount})</span>
                  </button>
                )}
              </div>

              <div className="text-slate-500 text-[11px]">
                Terpilih untuk diimpor: <strong className="text-emerald-700 font-mono text-xs">{selectedRowIds.size}</strong> dari {parsedRows.length} buku
              </div>
            </div>

            {/* Preview Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="max-h-[380px] overflow-y-auto overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-extrabold text-[11px] sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-10 text-center">Pilih</th>
                      <th className="p-3">Cover</th>
                      <th className="p-3">Judul E-Book</th>
                      <th className="p-3">Penulis &amp; Penerbit</th>
                      <th className="p-3">Kelas &amp; Kategori</th>
                      <th className="p-3">Tipe</th>
                      <th className="p-3">Link PDF / E-Book</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedRows.map((r, idx) => {
                      const isSelected = selectedRowIds.has(r.id);
                      return (
                        <tr
                          key={r.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            !r.isValid
                              ? 'bg-rose-50/40 text-slate-600'
                              : isSelected
                              ? 'bg-emerald-50/30'
                              : ''
                          }`}
                        >
                          <td className="p-3 text-center">
                            {r.isValid ? (
                              <button
                                type="button"
                                onClick={() => handleToggleSelectRow(r.id)}
                                className="cursor-pointer text-slate-400 hover:text-emerald-600"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-300" />
                                )}
                              </button>
                            ) : (
                              <span className="text-rose-400 font-bold" title={r.validationError}>
                                ✕
                              </span>
                            )}
                          </td>

                          <td className="p-3">
                            {r.image ? (
                              <img
                                src={r.image}
                                alt="Cover"
                                className="w-8 h-11 object-cover rounded shadow-2xs border border-slate-200"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="w-8 h-11 bg-slate-200 rounded flex items-center justify-center text-[9px] text-slate-500 font-bold">
                                PDF
                              </div>
                            )}
                          </td>

                          <td className="p-3 max-w-[240px]">
                            <div className="font-extrabold text-slate-900 leading-snug truncate" title={r.title}>
                              {r.title}
                            </div>
                            {r.description && (
                              <div className="text-[10px] text-slate-500 truncate" title={r.description}>
                                {r.description}
                              </div>
                            )}
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <div className="font-medium text-slate-800">{r.writer}</div>
                            <div className="text-[10px] text-slate-500">{r.publisher} ({r.published_year})</div>
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700 text-[10px] mr-1">
                              Kls {r.class}
                            </span>
                            <span className="text-[10px] text-slate-600 font-medium">
                              {r.category}
                            </span>
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.book_type === 'buku_guru'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-blue-100 text-blue-900'
                            }`}>
                              {r.book_type === 'buku_guru' ? 'Guru' : 'Siswa'}
                            </span>
                          </td>

                          <td className="p-3 max-w-[180px]">
                            {r.attachment ? (
                              <a
                                href={r.attachment}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-600 hover:underline flex items-center gap-1 font-mono text-[10px] truncate"
                                title={r.attachment}
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="truncate">{r.attachment}</span>
                              </a>
                            ) : (
                              <span className="text-rose-500 font-bold text-[10px]">Tautan Kosong</span>
                            )}
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            {r.isValid ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                <CheckCircle2 className="w-3 h-3" /> Siap
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold" title={r.validationError}>
                                <AlertCircle className="w-3 h-3" /> {r.validationError || 'Bermasalah'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Execute Import Button Footer */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 rounded-2xl border border-emerald-200">
              <div className="text-emerald-900 text-xs">
                Total <strong>{selectedRowIds.size} e-book valid</strong> akan dimasukkan ke katalog Ruang Baca Virtual.
              </div>

              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={isSubmitting || selectedRowIds.size === 0}
                className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black shadow-md shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyimpan ke Ruang Baca...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Masukkan ke Ruang Baca ({selectedRowIds.size} E-Book)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
