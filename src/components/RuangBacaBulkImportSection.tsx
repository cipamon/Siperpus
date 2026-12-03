import React, { useState, useEffect } from 'react';
import {
  Globe,
  Link as LinkIcon,
  Download,
  FileText,
  Upload,
  Check,
  AlertCircle,
  Loader2,
  Trash2,
  ExternalLink,
  Plus,
  Sparkles,
  BookOpen,
  School,
  GraduationCap,
  Layers,
  Copy,
  RefreshCw,
  FolderPlus,
  Edit2,
  CheckSquare,
  Square,
  Search,
  Filter,
  Save,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CustomEbookRuangBaca, Settings } from '../types';
import { db } from '../services/db';
import { BookCover } from './BookCover';

interface PresetSource {
  id: string;
  name: string;
  description: string;
  url: string;
  category: string;
  defaultClass: string;
  defaultPublisher: string;
  type: string;
  icon?: string;
}

interface RuangBacaBulkImportSectionProps {
  settings: Settings;
  customBooks: CustomEbookRuangBaca[];
  onUpdateCustomBooks: (newBooks: CustomEbookRuangBaca[]) => void;
  onNavigateToPreview?: () => void;
}

export const RuangBacaBulkImportSection: React.FC<RuangBacaBulkImportSectionProps> = ({
  settings,
  customBooks,
  onUpdateCustomBooks,
  onNavigateToPreview,
}) => {
  // Sub-modes of bulk import
  const [importMode, setImportMode] = useState<'scraper' | 'bulk_text' | 'file_upload' | 'saved_sources'>('scraper');

  // Mode 1: Scraper State
  const [targetUrl, setTargetUrl] = useState('');
  const [scraperClass, setScraperClass] = useState('10');
  const [scraperCategory, setScraperCategory] = useState('MIPA & Sains');
  const [scraperPublisher, setScraperPublisher] = useState(settings.namaSekolah || 'SMA Negeri 1 Kudus');
  const [scraperWriter, setScraperWriter] = useState('');
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState('');
  const [scrapeMessage, setScrapeMessage] = useState('');

  // Mode 2: Bulk Text State
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkClass, setBulkClass] = useState('10');
  const [bulkCategory, setBulkCategory] = useState('Modul & E-Book Sekolah');
  const [bulkPublisher, setBulkPublisher] = useState(settings.namaSekolah || 'SMA Negeri 1 Kudus');
  const [bulkWriter, setBulkWriter] = useState('Tim Guru SMASA');
  const [isParsingText, setIsParsingText] = useState(false);

  // Mode 3: File Upload State
  const [uploadFileName, setUploadFileName] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  // Extracted Queue & Selection
  const [stagedBooks, setStagedBooks] = useState<CustomEbookRuangBaca[]>([]);
  const [selectedBookIds, setSelectedBookIds] = useState<Set<string>>(new Set());
  const [filterStagedQuery, setFilterStagedQuery] = useState('');

  // Batch edit helpers for staged items
  const [batchClassValue, setBatchClassValue] = useState('10');
  const [batchCategoryValue, setBatchCategoryValue] = useState('MIPA & Sains');

  // Saving state
  const [isSavingStaged, setIsSavingStaged] = useState(false);
  const [successNotice, setSuccessNotice] = useState('');

  // Presets
  const [presets, setPresets] = useState<PresetSource[]>([]);
  const [isLoadingPresets, setIsLoadingPresets] = useState(false);

  // Load Presets
  useEffect(() => {
    const fetchPresets = async () => {
      setIsLoadingPresets(true);
      try {
        const res = await fetch('/api/ruang-baca/preset-sources');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.presets)) {
            setPresets(data.presets);
          }
        }
      } catch {
        // Fallback preset
        setPresets([
          {
            id: 'PRESET-SMADA',
            name: 'Perpustakaan SMAN 2 Penajam Paser Utara',
            description: '255 Koleksi E-Book Mapel X-XII, Fiksi & Novel Digital',
            url: 'https://sites.google.com/smada-ppu.sch.id/perpustakaansman2ppu/e-book',
            category: 'Buku Pelajaran & Fiksi',
            defaultClass: '10',
            defaultPublisher: 'SMAN 2 PPU',
            type: 'html_scraper',
          },
          {
            id: 'PRESET-UIMEDAN',
            name: 'E-Library UI Medan Fiksi & Sastra',
            description: '104 Novel Fiksi & Karya Sastra Digital',
            url: 'https://ebook.uimedan.ac.id/home/bidangilmu/fiksi-novel/2',
            category: 'Fiksi, Novel & Sastra',
            defaultClass: 'Umum',
            defaultPublisher: 'UI Medan',
            type: 'html_scraper',
          },
          {
            id: 'PRESET-ROWLAND',
            name: 'Pustaka Terbuka Rowland Pasaribu',
            description: '572 E-Book Karya Penting Bangsa & Sastra Klasik',
            url: 'https://rowlandpasaribu.wordpress.com/ebook-gue/',
            category: 'Karya Klasik & Literasi',
            defaultClass: 'Umum',
            defaultPublisher: 'Pustaka Rowland Pasaribu',
            type: 'html_scraper',
          },
        ]);
      } finally {
        setIsLoadingPresets(false);
      }
    };
    fetchPresets();
  }, []);

  // Sync selection when stagedBooks changes
  useEffect(() => {
    setSelectedBookIds(new Set(stagedBooks.map((b) => b.id)));
  }, [stagedBooks]);

  // Handle Scrape URL from Web
  const handleScrapeUrl = async (e?: React.FormEvent, customUrl?: string) => {
    if (e) e.preventDefault();
    const target = (customUrl || targetUrl).trim();
    if (!target) {
      setScrapeError('Silakan masukkan link URL website yang ingin diambil datanya.');
      return;
    }

    setIsScraping(true);
    setScrapeError('');
    setScrapeMessage('');

    try {
      const res = await fetch('/api/ruang-baca/scrape-external-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: target,
          defaultClass: scraperClass,
          defaultCategory: scraperCategory,
          defaultPublisher: scraperPublisher,
          defaultWriter: scraperWriter,
          maxItems: 500,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Gagal mengekstrak data dari web.');
      }

      if (Array.isArray(data.items) && data.items.length > 0) {
        setStagedBooks((prev) => {
          // Merge avoiding duplicate attachment URLs
          const existingUrls = new Set(prev.map((b) => b.attachment));
          const newItems = data.items.filter((b: CustomEbookRuangBaca) => !existingUrls.has(b.attachment));
          return [...prev, ...newItems];
        });
        setScrapeMessage(
          `Berhasil mengekstrak ${data.totalFound} e-book dari halaman "${data.pageTitle || target}". Silakan periksa daftar antrean di bawah.`
        );
      } else {
        setScrapeError(
          data.message || 'Tidak ditemukan link e-book/PDF pada halaman web tersebut. Coba periksa URL atau gunakan format Tempel Link.'
        );
      }
    } catch (err: any) {
      setScrapeError(err?.message || 'Terjadi kesalahan saat menghubungkan ke web eksternal.');
    } finally {
      setIsScraping(false);
    }
  };

  // Handle Parse Bulk Text
  const handleParseBulkText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkRawText.trim()) {
      setScrapeError('Silakan tempel daftar link atau teks terlebih dahulu.');
      return;
    }

    setIsParsingText(true);
    setScrapeError('');
    setScrapeMessage('');

    try {
      const res = await fetch('/api/ruang-baca/parse-bulk-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: bulkRawText,
          defaultClass: bulkClass,
          defaultCategory: bulkCategory,
          defaultPublisher: bulkPublisher,
          defaultWriter: bulkWriter,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal memproses daftar link teks.');
      }

      if (Array.isArray(data.items) && data.items.length > 0) {
        setStagedBooks((prev) => {
          const existingUrls = new Set(prev.map((b) => b.attachment));
          const newItems = data.items.filter((b: CustomEbookRuangBaca) => !existingUrls.has(b.attachment));
          return [...prev, ...newItems];
        });
        setScrapeMessage(`Berhasil menganalisis ${data.totalParsed} link e-book dari teks yang Anda tempel.`);
        setBulkRawText('');
      } else {
        setScrapeError('Tidak ada link atau format yang cocok dalam teks yang ditempel.');
      }
    } catch (err: any) {
      setScrapeError(err?.message || 'Terjadi kesalahan saat memproses teks.');
    } finally {
      setIsParsingText(false);
    }
  };

  // Handle File Upload (.xlsx, .xls, .csv, .txt)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFileName(file.name);
    setIsUploadingFile(true);
    setScrapeError('');
    setScrapeMessage('');

    try {
      const ext = file.name.split('.').pop()?.toLowerCase();

      if (ext === 'txt') {
        const text = await file.text();
        const res = await fetch('/api/ruang-baca/parse-bulk-links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: text,
            defaultClass: scraperClass,
            defaultCategory: scraperCategory,
            defaultPublisher: scraperPublisher,
          }),
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.items)) {
          setStagedBooks((prev) => [...prev, ...data.items]);
          setScrapeMessage(`Berhasil memuat ${data.totalParsed} link e-book dari file ${file.name}.`);
        } else {
          throw new Error(data.error || 'Gagal membaca format file TXT.');
        }
      } else {
        // Excel or CSV file
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rawRows: any[] = XLSX.utils.sheet_to_json(sheet);

        if (!rawRows || rawRows.length === 0) {
          throw new Error('File tidak memiliki data atau baris kosong.');
        }

        const items: CustomEbookRuangBaca[] = [];
        for (let i = 0; i < rawRows.length; i++) {
          const r = rawRows[i];
          const title = String(r.JUDUL || r.Judul || r.judul || r.title || r.Title || r.Nama || '').trim();
          let attachment = String(
            r.URL || r.url || r.LINK || r.link || r.PDF || r.pdf || r.Attachment || r.attachment || r.FILE || ''
          ).trim();

          if (!title || !attachment) continue;

          // Convert Google Drive
          const driveMatch =
            attachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
            attachment.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
          const driveId = driveMatch ? driveMatch[1] : '';
          if (driveId) {
            attachment = `https://drive.google.com/uc?id=${driveId}&export=download`;
          }

          let image = String(r.COVER || r.cover || r.Cover || r.IMAGE || r.image || '').trim();
          if (!image && driveId) {
            image = `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
          }

          items.push({
            id: `UPLOAD-${Date.now()}-${i + 1}`,
            title,
            writer: String(r.PENULIS || r.penulis || r.Author || r.author || scraperWriter || 'Penulis').trim(),
            publisher: String(r.PENERBIT || r.penerbit || r.Publisher || scraperPublisher).trim(),
            published_year: String(r.TAHUN || r.tahun || r.Year || '2025').slice(0, 4),
            level: 'SMA/MA/SMK/MAK',
            class: String(r.KELAS || r.kelas || r.Class || scraperClass).trim(),
            category: String(r.KATEGORI || r.kategori || r.Category || scraperCategory).trim(),
            book_type: 'buku_siswa',
            isbn: String(r.ISBN || r.isbn || '-').trim(),
            image,
            attachment,
            sibiUrl: attachment,
            sourceUrl: `Upload File: ${file.name}`,
            externalWebSource: 'File Upload',
            importedAt: Date.now(),
          });
        }

        if (items.length > 0) {
          setStagedBooks((prev) => [...prev, ...items]);
          setScrapeMessage(`Berhasil memuat ${items.length} data link e-book dari berkas ${file.name}.`);
        } else {
          throw new Error('Tidak ditemukan kolom "JUDUL" dan "LINK / URL" yang valid dalam berkas.');
        }
      }
    } catch (err: any) {
      setScrapeError(err?.message || 'Gagal memproses berkas unggahan.');
    } finally {
      setIsUploadingFile(false);
      // Reset input
      e.target.value = '';
    }
  };

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedBookIds.size === stagedBooks.length) {
      setSelectedBookIds(new Set());
    } else {
      setSelectedBookIds(new Set(stagedBooks.map((b) => b.id)));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedBookIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Batch actions on staged books
  const handleApplyBatchClass = () => {
    setStagedBooks((prev) =>
      prev.map((b) => (selectedBookIds.has(b.id) ? { ...b, class: batchClassValue } : b))
    );
  };

  const handleApplyBatchCategory = () => {
    setStagedBooks((prev) =>
      prev.map((b) => (selectedBookIds.has(b.id) ? { ...b, category: batchCategoryValue } : b))
    );
  };

  const handleDeleteSelectedStaged = () => {
    setStagedBooks((prev) => prev.filter((b) => !selectedBookIds.has(b.id)));
  };

  const handleClearAllStaged = () => {
    if (window.confirm('Bersihkan seluruh antrean e-book yang belum disimpan?')) {
      setStagedBooks([]);
      setSelectedBookIds(new Set());
    }
  };

  // Commit selected staged books to settings.ruangBacaCustomBooks
  const handleCommitToRuangBaca = async () => {
    const selectedList = stagedBooks.filter((b) => selectedBookIds.has(b.id));
    if (selectedList.length === 0) {
      setScrapeError('Pilih minimal 1 e-book untuk dimasukkan ke Ruang Baca Virtual.');
      return;
    }

    setIsSavingStaged(true);
    setScrapeError('');
    setSuccessNotice('');

    try {
      // Merge into customBooks avoiding duplicates
      const existingIds = new Set(customBooks.map((b) => b.attachment));
      const filteredNew = selectedList.filter((b) => !existingIds.has(b.attachment));

      const updatedCustomBooks: CustomEbookRuangBaca[] = [...filteredNew, ...customBooks];

      // Update in settings and push to database
      const updatedSettings: Settings = {
        ...settings,
        ruangBacaCustomBooks: updatedCustomBooks,
        _settingsUpdatedAt: Date.now(),
      };

      db.updateSettings(updatedSettings);
      await db.pushToServer(true);
      onUpdateCustomBooks(updatedCustomBooks);

      // Remove imported from staged
      const importedIds = new Set(selectedList.map((b) => b.id));
      setStagedBooks((prev) => prev.filter((b) => !importedIds.has(b.id)));

      setSuccessNotice(
        `Alhamdulillah! Sebanyak ${selectedList.length} E-Book dari link eksternal berhasil dimasukkan ke Ruang Baca Virtual dan tersimpan permanen di database!`
      );
    } catch (err: any) {
      setScrapeError(err?.message || 'Gagal menyimpan e-book ke database.');
    } finally {
      setIsSavingStaged(false);
    }
  };

  // Filter staged books by query
  const filteredStagedBooks = stagedBooks.filter((b) => {
    if (!filterStagedQuery.trim()) return true;
    const q = filterStagedQuery.toLowerCase();
    return (
      b.title.toLowerCase().includes(q) ||
      b.writer.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      b.class.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="bg-gradient-to-r from-teal-900 via-blue-900 to-indigo-950 p-6 rounded-3xl text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
          <Globe className="w-64 h-64 text-white" />
        </div>
        <div className="relative z-10 max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30 text-[11px] font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Fitur Baru: Integrasi E-Book Massal Eksternal</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Import Massal E-Book dari Link Web Lain
          </h2>
          <p className="text-xs sm:text-sm text-teal-100/90 leading-relaxed font-medium">
            Masukkan link website lain, katalog online, Google Drive publik, atau daftar URL file PDF. Sistem secara otomatis mengekstrak judul, penulis, kelas, cover, dan link unduh/baca secara massal agar langsung tampil di <strong>Ruang Baca Virtual</strong> siswa dan publik.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
            <span className="px-3 py-1 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 font-bold flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-teal-300" />
              <span>{customBooks.length} E-Book Sekolah Aktif</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/30 font-bold flex items-center gap-1.5 text-emerald-300">
              <Check className="w-4 h-4" />
              <span>Bypass CORS & Anti-Blokir Otomatis</span>
            </span>
          </div>
        </div>
      </div>

      {/* Success / Error Notifications */}
      {successNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-2xl text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successNotice}</span>
          </div>
          {onNavigateToPreview && (
            <button
              type="button"
              onClick={onNavigateToPreview}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-xs transition-all"
            >
              Buka Katalog Ruang Baca
            </button>
          )}
        </div>
      )}

      {scrapeError && (
        <div className="p-4 bg-rose-50 border border-rose-300 text-rose-950 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{scrapeError}</span>
        </div>
      )}

      {scrapeMessage && (
        <div className="p-4 bg-blue-50 border border-blue-300 text-blue-950 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
          <Sparkles className="w-5 h-5 text-blue-600 shrink-0" />
          <span>{scrapeMessage}</span>
        </div>
      )}

      {/* Mode Navigation Tabs */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          onClick={() => setImportMode('scraper')}
          className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
            importMode === 'scraper'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>1. Tarik dari URL Website (Scraper)</span>
        </button>

        <button
          type="button"
          onClick={() => setImportMode('bulk_text')}
          className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
            importMode === 'bulk_text'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <LinkIcon className="w-4 h-4" />
          <span>2. Tempel Banyak Link (Format Pipa / List)</span>
        </button>

        <button
          type="button"
          onClick={() => setImportMode('file_upload')}
          className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
            importMode === 'file_upload'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>3. Unggah Berkas Link (Excel / CSV / TXT)</span>
        </button>
      </div>

      {/* Tab 1: Web Scraper */}
      {importMode === 'scraper' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-600" />
                <span>Ekstrak Otomatis dari URL Website / Repositori Online</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Masukkan URL web lain yang berisi daftar buku/PDF, repositori sekolah, link Google Drive, atau endpoint API.
              </p>
            </div>
          </div>

          {/* Preset Buttons */}
          <div>
            <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Pilihan Sumber Web Populer & Terpercaya (1-Klik Isi URL):</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setTargetUrl(preset.url);
                    setScraperCategory(preset.category);
                    setScraperClass(preset.defaultClass);
                    setScraperPublisher(preset.defaultPublisher);
                  }}
                  className="p-3 text-left rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/70 hover:border-blue-300 transition-all cursor-pointer group flex flex-col justify-between"
                >
                  <div>
                    <div className="font-bold text-xs text-slate-900 group-hover:text-blue-700 flex items-center justify-between">
                      <span className="truncate">{preset.name}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-blue-600 shrink-0 ml-1" />
                    </div>
                    <p className="text-[10px] text-slate-500 line-clamp-2 mt-1">
                      {preset.description}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-[9px] font-extrabold text-teal-800">
                    <span className="px-1.5 py-0.5 rounded bg-teal-100">{preset.category}</span>
                    <span className="text-blue-600 font-mono underline truncate">Gunakan Link</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Scraper Input Form */}
          <form onSubmit={handleScrapeUrl} className="space-y-4">
            <div>
              <label className="block font-bold text-xs text-slate-800 mb-1.5">
                URL / Link Halaman Website Sumber *
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Globe className="w-4 h-4" />
                </div>
                <input
                  type="url"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://contoh.sch.id/katalog-ebook atau https://drive.google.com/drive/folders/..."
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-blue-600 shadow-2xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kelas Default</label>
                <select
                  value={scraperClass}
                  onChange={(e) => setScraperClass(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="10">Kelas X (10)</option>
                  <option value="11">Kelas XI (11)</option>
                  <option value="12">Kelas XII (12)</option>
                  <option value="Umum">Umum / Semua Kelas</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategori / Mapel Default</label>
                <select
                  value={scraperCategory}
                  onChange={(e) => setScraperCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="MIPA & Sains">MIPA &amp; Sains</option>
                  <option value="Sosial & Sejarah">Sosial &amp; Sejarah</option>
                  <option value="Novel, Fiksi & Sastra">Novel, Fiksi &amp; Sastra</option>
                  <option value="Bahasa">Bahasa Indonesia &amp; Asing</option>
                  <option value="Pendidikan Agama & Karakter">Pendidikan Agama &amp; Karakter</option>
                  <option value="Informatika & Komputer">Informatika &amp; Komputer</option>
                  <option value="Modul & E-Book Sekolah">Modul &amp; E-Book Sekolah</option>
                  <option value="Literasi Umum">Literasi Umum</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Penerbit Default</label>
                <input
                  type="text"
                  value={scraperPublisher}
                  onChange={(e) => setScraperPublisher(e.target.value)}
                  placeholder="Penerbit e-book..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Penulis Default (Opsional)</label>
                <input
                  type="text"
                  value={scraperWriter}
                  onChange={(e) => setScraperWriter(e.target.value)}
                  placeholder="Contoh: Tim Guru Sekolah"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isScraping || !targetUrl.trim()}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-2xl font-black text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all"
              >
                {isScraping ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengekstrak E-Book dari Web...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-4 h-4" />
                    <span>Tarik & Ekstrak Data E-Book dari Web</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 2: Bulk Text Paste */}
      {importMode === 'bulk_text' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-teal-600" />
                <span>Tempel Daftar Link Massal (Banyak Link Sekaligus)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mendukung 3 format: <strong>Daftar Link per baris</strong>, <strong>Format Pipa (|)</strong>, atau <strong>JSON Array</strong>.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setBulkRawText(
                  `Fisika Kuantum & Relativitas SMA | https://drive.google.com/file/d/1exampleFisika/view | Prof. Budi Hartono | | 12 | MIPA & Sains\nBiologi Sel & Rekayasa Genetika | https://drive.google.com/file/d/1exampleBiologi/view | Dra. Sri Wahyuni | | 11 | MIPA & Sains\nSejarah Pergerakan Nasional Kudus | https://drive.google.com/file/d/1exampleSejarah/view | Tim Sejarah SMASA | | 10 | Sosial & Sejarah\nAntologi Cerpen & Puisi Pelajar | https://drive.google.com/file/d/1exampleCerpen/view | Siswa SMASA | | Umum | Novel, Fiksi & Sastra`
                );
              }}
              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold border border-teal-200 cursor-pointer transition-all"
            >
              Sisipkan Contoh Format
            </button>
          </div>

          <form onSubmit={handleParseBulkText} className="space-y-4">
            <div>
              <label className="block font-bold text-xs text-slate-800 mb-1">
                Tempel Teks Link Massal di Sini:
              </label>
              <textarea
                rows={7}
                value={bulkRawText}
                onChange={(e) => setBulkRawText(e.target.value)}
                placeholder={`Contoh 1 (Format Pipa):
Judul Buku | Link PDF / Google Drive | Penulis | Link Cover (opsional) | Kelas (10/11/12) | Kategori

Contoh 2 (Daftar Link URL per baris):
https://domainsekolah.sch.id/ebook/modul_fisika_x.pdf
https://domainsekolah.sch.id/ebook/modul_kimia_xi.pdf
https://drive.google.com/file/d/1aBcDeFgHiJkLmNoP/view`}
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-300 rounded-2xl font-mono text-xs text-slate-900 focus:bg-white focus:outline-teal-600 resize-none shadow-2xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kelas Default</label>
                <select
                  value={bulkClass}
                  onChange={(e) => setBulkClass(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="10">Kelas X (10)</option>
                  <option value="11">Kelas XI (11)</option>
                  <option value="12">Kelas XII (12)</option>
                  <option value="Umum">Umum / Semua Kelas</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategori Default</label>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="MIPA & Sains">MIPA &amp; Sains</option>
                  <option value="Sosial & Sejarah">Sosial &amp; Sejarah</option>
                  <option value="Novel, Fiksi & Sastra">Novel, Fiksi &amp; Sastra</option>
                  <option value="Bahasa">Bahasa Indonesia &amp; Asing</option>
                  <option value="Pendidikan Agama & Karakter">Pendidikan Agama &amp; Karakter</option>
                  <option value="Informatika & Komputer">Informatika &amp; Komputer</option>
                  <option value="Modul & E-Book Sekolah">Modul &amp; E-Book Sekolah</option>
                  <option value="Literasi Umum">Literasi Umum</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Penerbit Default</label>
                <input
                  type="text"
                  value={bulkPublisher}
                  onChange={(e) => setBulkPublisher(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Penulis Default</label>
                <input
                  type="text"
                  value={bulkWriter}
                  onChange={(e) => setBulkWriter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isParsingText || !bulkRawText.trim()}
                className="px-6 py-3 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-300 text-white rounded-2xl font-black text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all"
              >
                {isParsingText ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses Daftar Link...</span>
                  </>
                ) : (
                  <>
                    <LinkIcon className="w-4 h-4" />
                    <span>Muat & Analisis Daftar Link Massal</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 3: File Upload (.xlsx, .csv, .txt) */}
      {importMode === 'file_upload' && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>Unggah Berkas Berisi Link E-Book (.xlsx, .csv, .txt)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Unggah spreadsheet Excel atau CSV yang berisi kolom judul, URL link e-book/PDF, penulis, dan cover.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const sampleRows = [
                  {
                    JUDUL: 'Modul Fisika Terapan Kelas 10',
                    URL: 'https://domainsekolah.sch.id/ebook/fisika10.pdf',
                    PENULIS: 'Drs. Subagyo',
                    PENERBIT: settings.namaSekolah || 'SMA Negeri 1 Kudus',
                    KELAS: '10',
                    KATEGORI: 'MIPA & Sains',
                    COVER: '',
                  },
                  {
                    JUDUL: 'Kimia Larutan & Termokimia Kelas 11',
                    URL: 'https://domainsekolah.sch.id/ebook/kimia11.pdf',
                    PENULIS: 'Hj. Nurul Hidayah, M.Pd.',
                    PENERBIT: settings.namaSekolah || 'SMA Negeri 1 Kudus',
                    KELAS: '11',
                    KATEGORI: 'MIPA & Sains',
                    COVER: '',
                  },
                ];
                const wb = XLSX.utils.book_new();
                const ws = XLSX.utils.json_to_sheet(sampleRows);
                XLSX.utils.book_append_sheet(wb, ws, 'Template E-Book');
                XLSX.writeFile(wb, 'Template_Import_Massal_Link_EBook.xlsx');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold border border-indigo-200 flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Contoh Template Excel</span>
            </button>
          </div>

          <div className="border-2 border-dashed border-indigo-200 rounded-3xl p-8 text-center bg-indigo-50/30 hover:bg-indigo-50/60 transition-all flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Upload className="w-7 h-7" />
            </div>
            <div>
              <div className="font-extrabold text-sm text-slate-900">
                Pilih atau Tarik Berkas Excel (.xlsx, .xls), CSV (.csv), atau TXT
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Format kolom yang didukung: JUDUL (Title), URL (Link File PDF/Google Drive), PENULIS, PENERBIT, KELAS, KATEGORI
              </p>
            </div>

            <label className="mt-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs cursor-pointer shadow-sm transition-all flex items-center gap-2">
              <FileText className="w-4 h-4" />
              <span>Pilih Berkas dari Komputer</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.txt"
                onChange={handleFileUpload}
                disabled={isUploadingFile}
                className="hidden"
              />
            </label>

            {uploadFileName && (
              <div className="text-xs font-mono text-indigo-900 bg-white px-3 py-1 rounded-xl border border-indigo-200">
                Berkas terpilih: {uploadFileName}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAGED QUEUE & PREVIEW TABLE */}
      {stagedBooks.length > 0 && (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm text-slate-900">
                  Antrean E-Book Hasil Ekstraksi Link
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 font-extrabold text-[11px]">
                  {stagedBooks.length} E-Book Ditemukan
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">
                  {selectedBookIds.size} Dipilih
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Periksa dan sesuaikan data buku sebelum disimpan permanen ke dalam katalog Ruang Baca Virtual.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {selectedBookIds.size === stagedBooks.length ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Batal Pilih Semua</span>
                  </>
                ) : (
                  <>
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Pilih Semua</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDeleteSelectedStaged}
                disabled={selectedBookIds.size === 0}
                className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedBookIds.size})</span>
              </button>

              <button
                type="button"
                onClick={handleClearAllStaged}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-800 font-bold text-xs cursor-pointer"
              >
                Bersihkan Antrean
              </button>
            </div>
          </div>

          {/* Quick Mass Batch Editors */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-700 shrink-0">Aksi Massal Cepat:</span>
            <div className="flex items-center gap-1.5">
              <select
                value={batchClassValue}
                onChange={(e) => setBatchClassValue(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800"
              >
                <option value="10">Kelas X</option>
                <option value="11">Kelas XI</option>
                <option value="12">Kelas XII</option>
                <option value="Umum">Semua Kelas / Umum</option>
              </select>
              <button
                type="button"
                onClick={handleApplyBatchClass}
                className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl font-bold text-slate-700 cursor-pointer"
              >
                Terapkan Kelas
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={batchCategoryValue}
                onChange={(e) => setBatchCategoryValue(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800"
              >
                <option value="MIPA & Sains">MIPA &amp; Sains</option>
                <option value="Sosial & Sejarah">Sosial &amp; Sejarah</option>
                <option value="Novel, Fiksi & Sastra">Novel, Fiksi &amp; Sastra</option>
                <option value="Bahasa">Bahasa Indonesia &amp; Asing</option>
                <option value="Pendidikan Agama & Karakter">Pendidikan Agama &amp; Karakter</option>
                <option value="Informatika & Komputer">Informatika &amp; Komputer</option>
                <option value="Modul & E-Book Sekolah">Modul &amp; E-Book Sekolah</option>
                <option value="Literasi Umum">Literasi Umum</option>
              </select>
              <button
                type="button"
                onClick={handleApplyBatchCategory}
                className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl font-bold text-slate-700 cursor-pointer"
              >
                Terapkan Kategori
              </button>
            </div>

            <div className="ml-auto w-full sm:w-auto relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={filterStagedQuery}
                onChange={(e) => setFilterStagedQuery(e.target.value)}
                placeholder="Cari antrean..."
                className="w-full sm:w-48 pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>
          </div>

          {/* Interactive Staged Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-extrabold sticky top-0 z-10 border-b border-slate-200">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedBookIds.size === stagedBooks.length && stagedBooks.length > 0}
                      onChange={handleToggleSelectAll}
                      className="rounded text-blue-600 cursor-pointer"
                    />
                  </th>
                  <th className="p-3 w-14">Cover</th>
                  <th className="p-3">Judul E-Book</th>
                  <th className="p-3 w-40">Penulis / Guru</th>
                  <th className="p-3 w-28">Kelas</th>
                  <th className="p-3 w-36">Kategori</th>
                  <th className="p-3 w-32">Link PDF</th>
                  <th className="p-3 w-12 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStagedBooks.map((book) => {
                  const isChecked = selectedBookIds.has(book.id);
                  return (
                    <tr
                      key={book.id}
                      className={`transition-colors ${isChecked ? 'bg-blue-50/40' : 'hover:bg-slate-50'}`}
                    >
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelectOne(book.id)}
                          className="rounded text-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="p-2">
                        <div className="w-9 h-12 rounded bg-slate-200 overflow-hidden shadow-2xs border border-slate-300 flex items-center justify-center">
                          {book.image ? (
                            <img
                              src={book.image}
                              alt={book.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as any).style.display = 'none';
                              }}
                            />
                          ) : (
                            <BookOpen className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          value={book.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedBooks((prev) =>
                              prev.map((b) => (b.id === book.id ? { ...b, title: val } : b))
                            );
                          }}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-blue-500 rounded font-bold text-slate-900"
                        />
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {book.sourceUrl || book.externalWebSource || 'Web Import'}
                        </div>
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          value={book.writer}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedBooks((prev) =>
                              prev.map((b) => (b.id === book.id ? { ...b, writer: val } : b))
                            );
                          }}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-300 focus:border-blue-500 rounded text-slate-700"
                        />
                      </td>
                      <td className="p-3">
                        <select
                          value={book.class}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedBooks((prev) =>
                              prev.map((b) => (b.id === book.id ? { ...b, class: val } : b))
                            );
                          }}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white border border-transparent hover:border-slate-300 rounded font-semibold text-slate-800"
                        >
                          <option value="10">Kelas 10</option>
                          <option value="11">Kelas 11</option>
                          <option value="12">Kelas 12</option>
                          <option value="Umum">Umum</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <select
                          value={book.category}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStagedBooks((prev) =>
                              prev.map((b) => (b.id === book.id ? { ...b, category: val } : b))
                            );
                          }}
                          className="w-full px-2 py-1 bg-transparent hover:bg-white border border-transparent hover:border-slate-300 rounded text-slate-800 text-[11px]"
                        >
                          <option value="MIPA & Sains">MIPA &amp; Sains</option>
                          <option value="Sosial & Sejarah">Sosial &amp; Sejarah</option>
                          <option value="Novel, Fiksi & Sastra">Novel &amp; Fiksi</option>
                          <option value="Bahasa">Bahasa</option>
                          <option value="Pendidikan Agama & Karakter">Agama &amp; Karakter</option>
                          <option value="Informatika & Komputer">Informatika</option>
                          <option value="Modul & E-Book Sekolah">Modul Sekolah</option>
                          <option value="Literasi Umum">Literasi</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <a
                          href={book.attachment}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 underline truncate max-w-[120px]"
                          title={book.attachment}
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">Tes Link PDF</span>
                        </a>
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setStagedBooks((prev) => prev.filter((b) => b.id !== book.id));
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-all"
                          title="Hapus dari antrean"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Big Commit Button */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs text-slate-600 font-semibold">
              Total <strong>{selectedBookIds.size} e-book</strong> siap dimasukkan ke database Ruang Baca Virtual.
            </div>

            <button
              type="button"
              onClick={handleCommitToRuangBaca}
              disabled={isSavingStaged || selectedBookIds.size === 0}
              className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:from-slate-400 disabled:to-slate-400 text-white rounded-2xl font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSavingStaged ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan ke Ruang Baca...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Masukkan ke Ruang Baca Virtual ({selectedBookIds.size} E-Book)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
