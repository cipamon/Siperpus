import React, { useState } from 'react';
import {
  X,
  Download,
  Check,
  Globe,
  ExternalLink,
  BookOpen,
  Sparkles,
  Layers,
  Link as LinkIcon,
  Plus,
  AlertCircle,
  FileText,
  Search,
  CheckCircle2,
  BookmarkPlus,
} from 'lucide-react';
import { CustomEbookRuangBaca } from '../types/index';
import {
  EBOOK_SUNNAH_CATEGORIES,
  PRESET_EBOOK_SUNNAH_ALL,
  EbookSunnahCategoryInfo,
} from '../data/ebookSunnahPresets';

interface EbookSunnahImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCustomBooks: CustomEbookRuangBaca[];
  onImportBatch: (presetName: string, books: CustomEbookRuangBaca[]) => void;
}

export const EbookSunnahImportModal: React.FC<EbookSunnahImportModalProps> = ({
  isOpen,
  onClose,
  existingCustomBooks,
  onImportBatch,
}) => {
  const [activeTab, setActiveTab] = useState<'koleksi-siap-pakai' | 'input-url'>('koleksi-siap-pakai');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [importedCategorySuccess, setImportedCategorySuccess] = useState<string | null>(null);

  // Manual URL importer state
  const [manualUrl, setManualUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualWriter, setManualWriter] = useState('');
  const [manualCategoryName, setManualCategoryName] = useState('Aqidah & Tauhid');
  const [manualPdfUrl, setManualPdfUrl] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualSuccessMsg, setManualSuccessMsg] = useState('');
  const [manualErrorMsg, setManualErrorMsg] = useState('');

  if (!isOpen) return null;

  const existingIds = new Set(existingCustomBooks.map((b) => b.id));
  const existingTitles = new Set(existingCustomBooks.map((b) => b.title.trim().toLowerCase()));

  const filteredPresetBooks = PRESET_EBOOK_SUNNAH_ALL.filter((book) => {
    if (selectedCategorySlug !== 'ALL') {
      const matchCat =
        book.category?.toLowerCase().includes(selectedCategorySlug.toLowerCase()) ||
        (book.sourceUrl && book.sourceUrl.includes(`/${selectedCategorySlug}/`));
      if (!matchCat) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        book.title.toLowerCase().includes(q) ||
        book.writer.toLowerCase().includes(q) ||
        (book.category && book.category.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const totalImportedFromEbookSunnah = PRESET_EBOOK_SUNNAH_ALL.filter(
    (b) => existingIds.has(b.id) || existingTitles.has(b.title.trim().toLowerCase())
  ).length;

  const handleImportAllPreset = () => {
    onImportBatch('Koleksi Lengkap Ebook Sunnah (20 Kategori)', PRESET_EBOOK_SUNNAH_ALL);
    setImportedCategorySuccess('Seluruh 150 e-book dari Ebook Sunnah berhasil ditambahkan ke koleksi Ruang Baca Virtual!');
    setTimeout(() => setImportedCategorySuccess(null), 5000);
  };

  const handleImportCategory = (cat: EbookSunnahCategoryInfo) => {
    const categoryBooks = PRESET_EBOOK_SUNNAH_ALL.filter(
      (b) =>
        b.category?.toLowerCase().includes(cat.slug.toLowerCase()) ||
        (b.sourceUrl && b.sourceUrl.includes(`/${cat.slug}/`))
    );
    if (categoryBooks.length === 0) return;
    onImportBatch(`Ebook Sunnah • ${cat.name}`, categoryBooks);
    setImportedCategorySuccess(`Koleksi kategori "${cat.name}" (${categoryBooks.length} judul) berhasil dimasukkan ke database!`);
    setTimeout(() => setImportedCategorySuccess(null), 4000);
  };

  const handleManualUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualErrorMsg('');
    setManualSuccessMsg('');

    if (!manualUrl.trim()) {
      setManualErrorMsg('URL repositori Ebook Sunnah wajib diisi.');
      return;
    }
    if (!manualTitle.trim()) {
      setManualErrorMsg('Judul buku wajib diisi.');
      return;
    }

    const cleanUrl = manualUrl.trim();
    const newId = `EBS-CUSTOM-${Date.now()}`;
    const newBook: CustomEbookRuangBaca = {
      id: newId,
      title: manualTitle.trim(),
      writer: manualWriter.trim() || 'Ulama Ahlus Sunnah',
      publisher: 'Ebook Sunnah / Pustaka Ahlus Sunnah',
      published_year: new Date().getFullYear().toString(),
      class: 'Umum / Referensi',
      level: 'SMA / Umum',
      category: `Ebook Sunnah • ${manualCategoryName}`,
      book_type: 'umum',
      attachment: manualPdfUrl.trim() || cleanUrl,
      image: '',
      description:
        manualDescription.trim() ||
        `E-Book Islami ditambahkan dari Ebook Sunnah (${cleanUrl}) untuk Ruang Baca Virtual.`,
      sourceUrl: cleanUrl,
      externalWebSource: 'https://ebooksunnah.com/categories',
      isbn: '-',
      sibiUrl: cleanUrl,
    };

    onImportBatch(`Manual Ebook Sunnah - ${newBook.title}`, [newBook]);
    setManualSuccessMsg(`Berhasil menambahkan "${newBook.title}" ke dalam koleksi digital!`);
    setManualUrl('');
    setManualTitle('');
    setManualWriter('');
    setManualPdfUrl('');
    setManualDescription('');
    setTimeout(() => setManualSuccessMsg(''), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-cyan-900 p-5 sm:p-6 text-white shrink-0 relative overflow-hidden">
          <div className="absolute -right-10 -bottom-10 w-44 h-44 rounded-full bg-teal-400/10 blur-2xl pointer-events-none" />
          <div className="flex items-start justify-between gap-4 relative z-10">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/30 text-emerald-200 text-xs font-bold">
                <span>🕌 Integrasi Resmi EbookSunnah.com/categories</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                <span>Impor Koleksi E-Book Ebook Sunnah</span>
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed max-w-3xl">
                Memuat e-book dan kitab Islam digital berformat PDF dari repositori resmi{' '}
                <a
                  href="https://ebooksunnah.com/categories"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-white font-bold"
                >
                  https://ebooksunnah.com/categories
                </a>{' '}
                (20 Kategori: Aqidah, Fiqih, Hadits, Al-Qur'an, Sirah Nabawiyah, Adab, Akhlak, Anak, Tarikh, dll.).
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer shrink-0"
              title="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 mt-4 border-t border-white/15 text-xs">
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-emerald-200 font-bold uppercase">Kategori Resmi</div>
              <div className="text-lg font-black text-white mt-0.5">20 Kategori</div>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-teal-200 font-bold uppercase">Koleksi Siap Pakai</div>
              <div className="text-lg font-black text-teal-300 mt-0.5">150 E-Book</div>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <div className="text-[11px] text-cyan-200 font-bold uppercase">Sudah di Database</div>
              <div className="text-lg font-black text-cyan-300 mt-0.5">
                {totalImportedFromEbookSunnah} / {PRESET_EBOOK_SUNNAH_ALL.length}
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10 flex items-center justify-center">
              <a
                href="https://ebooksunnah.com/categories"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-all shadow-sm"
              >
                <span>Buka Website</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('koleksi-siap-pakai')}
            className={`px-4 py-2.5 text-xs font-black rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'koleksi-siap-pakai'
                ? 'bg-white text-emerald-800 border-emerald-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Katalog Siap Pakai (150 E-Book • 20 Kategori)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('input-url')}
            className={`px-4 py-2.5 text-xs font-black rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'input-url'
                ? 'bg-white text-emerald-800 border-emerald-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            <LinkIcon className="w-4 h-4 text-teal-600" />
            <span>Impor via URL / Tautan Kategori Ebook Sunnah</span>
          </button>
        </div>

        {/* Notification Toast */}
        {importedCategorySuccess && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center gap-2 shrink-0 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{importedCategorySuccess}</span>
          </div>
        )}

        {/* Tab 1 Content: Ready-to-use Preset Catalog */}
        {activeTab === 'koleksi-siap-pakai' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Top Bulk Action Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 rounded-2xl border border-emerald-200">
              <div>
                <h4 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>Koleksi Terverifikasi Ebook Sunnah</span>
                </h4>
                <p className="text-xs text-emerald-800/80 mt-0.5">
                  150 judul e-book kitab & literasi Islam berlisensi bebas dengan cover resmi, nama penulis, dan tautan baca langsung.
                </p>
              </div>

              <button
                type="button"
                onClick={handleImportAllPreset}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>⚡ Masukkan Semua (150 E-Book) Sekaligus</span>
              </button>
            </div>

            {/* Category Selector Pills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Pilih Kategori Ebook Sunnah:</span>
                </span>
                {selectedCategorySlug !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      const cat = EBOOK_SUNNAH_CATEGORIES.find((c) => c.slug === selectedCategorySlug);
                      if (cat) handleImportCategory(cat);
                    }}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Impor Kategori Ini</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 bg-slate-50 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedCategorySlug('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedCategorySlug === 'ALL'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  <span>Semua Kategori</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-white/20">
                    {PRESET_EBOOK_SUNNAH_ALL.length}
                  </span>
                </button>

                {EBOOK_SUNNAH_CATEGORIES.map((cat) => {
                  const countInCat = PRESET_EBOOK_SUNNAH_ALL.filter(
                    (b) =>
                      b.category?.toLowerCase().includes(cat.slug.toLowerCase()) ||
                      (b.sourceUrl && b.sourceUrl.includes(`/${cat.slug}/`))
                  ).length;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategorySlug(cat.slug)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        selectedCategorySlug === cat.slug
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                        selectedCategorySlug === cat.slug ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {countInCat}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul e-book, kitab, atau nama ulama/penulis Ebook Sunnah..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-emerald-600 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Books Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {filteredPresetBooks.map((b) => {
                const isAlreadyImported =
                  existingIds.has(b.id) || existingTitles.has(b.title.trim().toLowerCase());

                return (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                      isAlreadyImported
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-white border-slate-200 hover:border-emerald-300 shadow-2xs hover:shadow-md'
                    }`}
                  >
                    <div className="flex gap-3">
                      {/* Cover Thumbnail */}
                      <div className="w-16 h-22 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center relative">
                        {b.image ? (
                          <img
                            src={b.image}
                            alt={b.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <BookOpen className="w-6 h-6 text-emerald-400" />
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md inline-block truncate max-w-full">
                          {b.category || 'Ebook Sunnah'}
                        </span>
                        <h5 className="text-xs font-black text-slate-900 leading-snug line-clamp-2" title={b.title}>
                          {b.title}
                        </h5>
                        <div className="text-[11px] text-slate-600 truncate" title={b.writer}>
                          {b.writer}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {b.published_year} • {b.publisher}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Status & Action */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      {isAlreadyImported ? (
                        <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Sudah di Koleksi</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onImportBatch(b.title, [b])}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Impor Buku</span>
                        </button>
                      )}

                      <a
                        href={b.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-slate-500 hover:text-emerald-700 font-semibold flex items-center gap-1"
                        title="Buka halaman buku resmi di EbookSunnah.com"
                      >
                        <span>EBS Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 2 Content: Manual URL Scraper / Input Form */}
        {activeTab === 'input-url' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <form onSubmit={handleManualUrlSubmit} className="max-w-2xl mx-auto space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-xs text-emerald-900 space-y-1">
                <div className="font-black text-sm flex items-center gap-1.5 text-emerald-950">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  <span>Impor E-Book dari URL Ebook Sunnah</span>
                </div>
                <p>
                  Masukkan URL halaman buku atau kategori dari{' '}
                  <code className="bg-emerald-100 px-1 py-0.5 rounded text-[11px]">https://ebooksunnah.com/...</code>{' '}
                  untuk didaftarkan secara permanen ke Ruang Baca Virtual.
                </p>
              </div>

              {manualErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{manualErrorMsg}</span>
                </div>
              )}

              {manualSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{manualSuccessMsg}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">URL Halaman Ebook Sunnah *</label>
                <input
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="Contoh: https://ebooksunnah.com/aqidah/as-sunnah atau https://ebooksunnah.com/category/fiqih"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Judul E-Book / Kitab *</label>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Contoh: As-Sunnah Imam Ahmad"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Penulis / Ulama</label>
                  <input
                    type="text"
                    value={manualWriter}
                    onChange={(e) => setManualWriter(e.target.value)}
                    placeholder="Contoh: Abdullah bin Ahmad bin Hanbal"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kategori Ebook Sunnah</label>
                  <select
                    value={manualCategoryName}
                    onChange={(e) => setManualCategoryName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600 bg-white"
                  >
                    {EBOOK_SUNNAH_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Tautan Langsung PDF (Opsional)</label>
                  <input
                    type="url"
                    value={manualPdfUrl}
                    onChange={(e) => setManualPdfUrl(e.target.value)}
                    placeholder="https://... (jika ada file PDF langsung)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Deskripsi / Keterangan Kitab</label>
                <textarea
                  rows={3}
                  value={manualDescription}
                  onChange={(e) => setManualDescription(e.target.value)}
                  placeholder="Ringkasan kandungan kitab atau rujukan ilmu..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-emerald-600 resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambahkan ke Koleksi E-Book Digital</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal Footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div>
            Koleksi bertambah secara otomatis ke database digital Ruang Baca tanpa menimpa data fisik.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition-all cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
