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
} from 'lucide-react';
import { CustomEbookRuangBaca } from '../types';
import {
  KEMENDIKDASMEN_SUBJECTS,
  PRESET_KEMENDIKDASMEN_ALL,
  KemendikdasmenSubjectInfo,
} from '../data/kemendikdasmenPresets';

interface KemendikdasmenImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCustomBooks: CustomEbookRuangBaca[];
  onImportBatch: (presetName: string, books: CustomEbookRuangBaca[]) => void;
}

export const KemendikdasmenImportModal: React.FC<KemendikdasmenImportModalProps> = ({
  isOpen,
  onClose,
  existingCustomBooks,
  onImportBatch,
}) => {
  const [activeTab, setActiveTab] = useState<'koleksi-siap-pakai' | 'input-url'>('koleksi-siap-pakai');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [importedSubjectSuccess, setImportedSubjectSuccess] = useState<string | null>(null);

  // Manual URL scraper / parser state
  const [manualUrl, setManualUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualWriter, setManualWriter] = useState('');
  const [manualSubjectCode, setManualSubjectCode] = useState('PED009');
  const [manualPdfUrl, setManualPdfUrl] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualSuccessMsg, setManualSuccessMsg] = useState('');
  const [manualErrorMsg, setManualErrorMsg] = useState('');

  if (!isOpen) return null;

  const existingIds = new Set(existingCustomBooks.map((b) => b.id));
  const existingTitles = new Set(existingCustomBooks.map((b) => b.title.trim().toLowerCase()));

  const filteredPresetBooks = PRESET_KEMENDIKDASMEN_ALL.filter((book) => {
    if (selectedSubject !== 'ALL') {
      const matchSubj =
        book.id.startsWith(selectedSubject) ||
        (book.category && book.category.includes(selectedSubject)) ||
        (book.externalWebSource && book.externalWebSource.includes(selectedSubject));
      if (!matchSubj) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        book.title.toLowerCase().includes(q) ||
        book.writer.toLowerCase().includes(q) ||
        book.description?.toLowerCase().includes(q) ||
        book.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const getAlreadyImportedCount = (books: CustomEbookRuangBaca[]) => {
    return books.filter((b) => existingIds.has(b.id) || existingTitles.has(b.title.trim().toLowerCase())).length;
  };

  const handleImportAll = () => {
    onImportBatch('Seluruh Koleksi Repositori Kemendikdasmen (5 Subjek)', PRESET_KEMENDIKDASMEN_ALL);
    setImportedSubjectSuccess('ALL');
    setTimeout(() => setImportedSubjectSuccess(null), 3500);
  };

  const handleImportBySubject = (subj: KemendikdasmenSubjectInfo) => {
    const targetBooks = PRESET_KEMENDIKDASMEN_ALL.filter(
      (b) =>
        b.id.startsWith(subj.code) ||
        (b.category && b.category.includes(subj.code)) ||
        (b.externalWebSource && b.externalWebSource.includes(subj.code))
    );
    onImportBatch(`Repositori Kemendikdasmen: ${subj.name} (${subj.code})`, targetBooks);
    setImportedSubjectSuccess(subj.code);
    setTimeout(() => setImportedSubjectSuccess(null), 3500);
  };

  const handleManualImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualErrorMsg('');
    setManualSuccessMsg('');

    if (!manualTitle.trim()) {
      setManualErrorMsg('Judul buku dari repositori wajib diisi.');
      return;
    }
    if (!manualPdfUrl.trim() && !manualUrl.trim()) {
      setManualErrorMsg('Harap masukkan Tautan File PDF atau URL Repositori.');
      return;
    }

    const resolvedSubj = KEMENDIKDASMEN_SUBJECTS.find((s) => s.code === manualSubjectCode);
    const newBook: CustomEbookRuangBaca = {
      id: `${manualSubjectCode}-${Date.now()}`,
      title: manualTitle.trim(),
      writer: manualWriter.trim() || 'Kemendikdasmen RI',
      publisher: 'Kementerian Pendidikan Dasar dan Menengah RI',
      published_year: new Date().getFullYear().toString(),
      level: 'SMA / Umum',
      class: 'Umum',
      category: resolvedSubj?.categoryName || 'Repositori Kemendikdasmen',
      book_type: 'buku_siswa',
      isbn: '-',
      image: '',
      attachment: manualPdfUrl.trim() || manualUrl.trim(),
      sibiUrl: manualUrl.trim() || resolvedSubj?.officialUrl || 'https://repositori.kemendikdasmen.go.id',
      description: manualDescription.trim() || `Koleksi resmi dari Repositori Kemendikdasmen RI kategori ${resolvedSubj?.name || manualSubjectCode}.`,
      externalWebSource: `Repositori Kemendikdasmen RI (${manualSubjectCode})`,
      sourceUrl: manualUrl.trim() || resolvedSubj?.officialUrl,
    };

    onImportBatch(`Buku Repositori Kemendikdasmen: ${newBook.title}`, [newBook]);
    setManualSuccessMsg(`E-Book "${newBook.title}" berhasil diimpor ke koleksi Ruang Baca Virtual!`);
    setManualTitle('');
    setManualWriter('');
    setManualPdfUrl('');
    setManualUrl('');
    setManualDescription('');
    setTimeout(() => setManualSuccessMsg(''), 4000);
  };

  const totalAllImported = getAlreadyImportedCount(PRESET_KEMENDIKDASMEN_ALL);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-amber-700 via-amber-800 to-indigo-900 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-xs shrink-0">
              <span className="text-2xl">🏛️</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-500/30 text-amber-200 text-[10px] font-black uppercase tracking-wider border border-amber-400/30">
                  Integrasi EPrints RI
                </span>
                <span className="text-xs text-amber-200 font-semibold hidden sm:inline">
                  repositori.kemendikdasmen.go.id
                </span>
              </div>
              <h3 className="font-extrabold text-base sm:text-lg leading-snug mt-0.5 text-white">
                Impor Koleksi E-Book Repositori Kemendikdasmen RI
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('koleksi-siap-pakai')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 ${
              activeTab === 'koleksi-siap-pakai'
                ? 'border-amber-600 text-amber-900 bg-white rounded-t-xl shadow-2xs font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4 text-amber-600" />
            <span>Katalog Siap Pakai 5 Subjek ({PRESET_KEMENDIKDASMEN_ALL.length} E-Book)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('input-url')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer transition-all flex items-center gap-2 ${
              activeTab === 'input-url'
                ? 'border-amber-600 text-amber-900 bg-white rounded-t-xl shadow-2xs font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <LinkIcon className="w-4 h-4 text-amber-600" />
            <span>Impor via URL / Tautan Repositori</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {activeTab === 'koleksi-siap-pakai' && (
            <div className="space-y-5">
              {/* Top Banner with 1-Click Master Import */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50 to-indigo-50 border border-amber-300 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider">
                      Paket Terintegrasi
                    </span>
                    <span className="text-[11px] font-bold text-amber-900">
                      5 Klasifikasi Subjek Kemendikdasmen
                    </span>
                  </div>
                  <h4 className="font-black text-sm text-slate-900">
                    Muat Seluruh {PRESET_KEMENDIKDASMEN_ALL.length} Koleksi E-Book Digital ke Database
                  </h4>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Menambahkan e-book terverifikasi dari modul IPS, Cerita Rakyat, Kesusastraan, Seri GLN, dan Tata Bahasa PUEBI ke koleksi Ruang Baca Virtual tanpa mengurangi buku yang sudah ada.
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImportAll}
                    className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-700 hover:to-indigo-700 text-white rounded-xl font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                  >
                    {importedSubjectSuccess === 'ALL' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        <span>Koleksi Berhasil Diimpor!</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>
                          {totalAllImported === PRESET_KEMENDIKDASMEN_ALL.length
                            ? 'Sinkronkan Ulang Seluruh Buku'
                            : `Impor Seluruh Koleksi (${PRESET_KEMENDIKDASMEN_ALL.length} Buku)`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* 5 Subjects Cards Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h5 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-amber-600" />
                    <span>Daftar 5 Subjek Repositori Kemendikdasmen:</span>
                  </h5>
                  <span className="text-[11px] text-slate-500 font-semibold">
                    {totalAllImported} dari {PRESET_KEMENDIKDASMEN_ALL.length} buku aktif di database
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {KEMENDIKDASMEN_SUBJECTS.map((subj) => {
                    const subjBooks = PRESET_KEMENDIKDASMEN_ALL.filter((b) => b.id.startsWith(subj.code));
                    const importedCount = getAlreadyImportedCount(subjBooks);
                    const isAllImported = importedCount === subjBooks.length && subjBooks.length > 0;
                    const isJustImported = importedSubjectSuccess === subj.code;

                    return (
                      <div
                        key={subj.code}
                        className="p-3.5 bg-white border border-slate-200 hover:border-amber-300 rounded-2xl shadow-xs transition-all flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                              <span className="text-base">{subj.icon}</span>
                              <span className="truncate">{subj.name}</span>
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${subj.badgeClass}`}>
                              {subj.code}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                            {subj.description}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-extrabold text-slate-500">
                              {importedCount}/{subjBooks.length} Terpasang
                            </span>
                            <a
                              href={subj.officialUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-amber-700 hover:text-amber-900 text-[10px] font-bold flex items-center gap-0.5"
                              title="Buka Repositori Asli Kemendikdasmen di Tab Baru"
                            >
                              <span>Buka Web</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleImportBySubject(subj)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                              isJustImported
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : isAllImported
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                            }`}
                          >
                            {isJustImported ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Tersimpan!</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>{isAllImported ? 'Perbarui Subjek' : `Impor (${subjBooks.length})`}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Book Preview Table / List */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs text-slate-800">
                      Pratinjau Koleksi E-Book ({filteredPresetBooks.length} judul):
                    </span>
                    <select
                      value={selectedSubject}
                      onChange={(e) => setSelectedSubject(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="ALL">Semua 5 Subjek</option>
                      <option value="PED009">PED009 • IPS & Sejarah</option>
                      <option value="PED007.2">PED007.2 • Cerita Rakyat</option>
                      <option value="PED007.3">PED007.3 • Sastra & Puisi</option>
                      <option value="PED007.14">PED007.14 • Gerakan Literasi (GLN)</option>
                      <option value="PED007.5">PED007.5 • Tata Bahasa & PUEBI</option>
                    </select>
                  </div>

                  <div className="relative w-full sm:w-56">
                    <input
                      type="text"
                      placeholder="Cari judul / penulis..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
                  {filteredPresetBooks.map((b) => {
                    const isImported = existingIds.has(b.id) || existingTitles.has(b.title.trim().toLowerCase());
                    return (
                      <div key={b.id} className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-mono text-[9px] font-black">
                              {b.id}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">• {b.published_year}</span>
                            <span className="text-[10px] text-slate-500 font-medium truncate">{b.writer}</span>
                          </div>
                          <p className="font-extrabold text-xs text-slate-900 truncate">
                            {b.title}
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          {isImported ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Di Database</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onImportBatch(`Buku ${b.title}`, [b])}
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              + Tambah
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'input-url' && (
            <form onSubmit={handleManualImportSubmit} className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <h5 className="font-black text-xs flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-amber-700" />
                  <span>Impor Tautan E-Book Repositori Kemendikdasmen:</span>
                </h5>
                <p className="text-[11px] leading-relaxed text-amber-800">
                  Masukkan judul dan URL berkas PDF atau tautan halaman EPrints repositori Kemendikdasmen (<span className="font-mono">https://repositori.kemendikdasmen.go.id/...</span>) untuk ditambahkan secara instan ke dalam database koleksi digital sekolah.
                </p>
              </div>

              {manualSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-bold">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{manualSuccessMsg}</span>
                </div>
              )}

              {manualErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{manualErrorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-extrabold text-xs text-slate-700">Subjek Repositori Kemendikdasmen:</label>
                  <select
                    value={manualSubjectCode}
                    onChange={(e) => setManualSubjectCode(e.target.value)}
                    className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-amber-500"
                  >
                    {KEMENDIKDASMEN_SUBJECTS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} • {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-extrabold text-xs text-slate-700">Penulis / Tim Peneliti:</label>
                  <input
                    type="text"
                    placeholder="Contoh: Balai Bahasa Jawa Tengah / Tim Kemendikdasmen"
                    value={manualWriter}
                    onChange={(e) => setManualWriter(e.target.value)}
                    className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-extrabold text-xs text-slate-700">
                  Judul E-Book / Publikasi Repositori <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Kajian Nilai Budaya dalam Cerita Rakyat Kudus"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-extrabold text-xs text-slate-700">
                  Tautan File PDF E-Book (Attachment PDF) <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://repositori.kemendikdasmen.go.id/.../...pdf"
                  value={manualPdfUrl}
                  onChange={(e) => setManualPdfUrl(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-extrabold text-xs text-slate-700">
                  Tautan Halaman Web Repositori Kemendikdasmen (Opsional):
                </label>
                <input
                  type="url"
                  placeholder="https://repositori.kemendikdasmen.go.id/view/subjects/PED009.html"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-extrabold text-xs text-slate-700">Sinopsis / Ringkasan Buku:</label>
                <textarea
                  rows={2}
                  placeholder="Keterangan isi publikasi atau cakupan topik buku..."
                  value={manualDescription}
                  onChange={(e) => setManualDescription(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambahkan E-Book ke Database</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Setiap buku yang diimpor akan menambah total e-book di Ruang Baca Virtual.</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
