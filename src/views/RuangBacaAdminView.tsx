import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Settings as SettingsIcon,
  Save,
  Check,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ExternalLink,
  Eye,
  Download,
  Sparkles,
  FileText,
  GraduationCap,
  Loader2,
  AlertCircle,
  Globe,
  Link as LinkIcon,
  Search,
  Filter,
  CheckSquare,
  Square,
  CheckCircle2,
  FileSpreadsheet,
  Edit3,
  Printer,
  Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { DatabaseState, db } from '../services/db';
import { Settings, CustomEbookRuangBaca } from '../types';
import { PRESET_EBOOK_SUNNAH_ALL } from '../data/ebookSunnahPresets';
import { RuangBacaVirtualSibi } from '../components/RuangBacaVirtualSibi';
import { RuangBacaBulkImportSection } from '../components/RuangBacaBulkImportSection';
import { RuangBacaExportImportSection } from '../components/RuangBacaExportImportSection';
import { RuangBacaManualAddModal } from '../components/RuangBacaManualAddModal';
import { RuangBacaCollectionPrintModal } from '../components/RuangBacaCollectionPrintModal';
import { HorizontalSubmenuBar } from '../components/HorizontalSubmenuBar';

interface RuangBacaAdminViewProps {
  dbState: DatabaseState;
}

export const RuangBacaAdminView: React.FC<RuangBacaAdminViewProps> = ({ dbState }) => {
  const { settings } = dbState;

  const [activeSubTab, setActiveSubTab] = useState<
    'pengaturan' | 'import-massal' | 'export-import' | 'koleksi-tambahan' | 'pratinjau'
  >('pengaturan');
  const [isSaving, setIsSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Search & Filter for Custom Collection Management
  const [collectionSearch, setCollectionSearch] = useState('');
  const [collectionClassFilter, setCollectionClassFilter] = useState('ALL');
  const [collectionCategoryFilter, setCollectionCategoryFilter] = useState('ALL');
  const [selectedCustomBookIds, setSelectedCustomBookIds] = useState<Set<string>>(new Set());
  const [editingCustomBook, setEditingCustomBook] = useState<CustomEbookRuangBaca | null>(null);
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [showPrintCollectionModal, setShowPrintCollectionModal] = useState(false);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);

  // Form State synced with settings
  const [ruangBacaAktif, setRuangBacaAktif] = useState<boolean>(settings.ruangBacaAktif !== false);
  const [ruangBacaWajibLogin, setRuangBacaWajibLogin] = useState<boolean>(
    settings.ruangBacaWajibLogin === true
  );
  const [ruangBacaJudul, setRuangBacaJudul] = useState<string>(
    settings.ruangBacaJudul || 'Ruang Baca Virtual (E-Book SIBI Kemendikdasmen)'
  );
  const [ruangBacaSubjudul, setRuangBacaSubjudul] = useState<string>(
    settings.ruangBacaSubjudul ||
      'Koleksi buku elektronik resmi dari Sistem Informasi Perbukuan Indonesia (SIBI) — Pusat Perbukuan Kemendikdasmen. Klik pada cover buku untuk memunculkan pilihan Baca E-Book secara langsung atau Unduh PDF gratis.'
  );
  const [ruangBacaSumberUrl, setRuangBacaSumberUrl] = useState<string>(
    settings.ruangBacaSumberUrl || 'https://buku.kemendikdasmen.go.id/'
  );
  const [ruangBacaJenjangDefault, setRuangBacaJenjangDefault] = useState<
    'SMA_SMK' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'SMADA' | 'UIMEDAN' | 'ROWLAND' | 'NONTEKS' | 'SMP' | 'SD' | 'ALL'
  >(settings.ruangBacaJenjangDefault || 'ALL');
  const [ruangBacaIzinkanBaca, setRuangBacaIzinkanBaca] = useState<boolean>(
    settings.ruangBacaIzinkanBaca !== false
  );
  const [ruangBacaIzinkanUnduh, setRuangBacaIzinkanUnduh] = useState<boolean>(
    settings.ruangBacaIzinkanUnduh !== false
  );
  const [ruangBacaTampilkanLinkSibi, setRuangBacaTampilkanLinkSibi] = useState<boolean>(
    settings.ruangBacaTampilkanLinkSibi !== false
  );
  const [ruangBacaDefaultViewer, setRuangBacaDefaultViewer] = useState<
    'gview' | 'native' | 'pdfjs' | 'proxy' | 'text'
  >(settings.ruangBacaDefaultViewer || 'gview');
  const [customBooks, setCustomBooks] = useState<CustomEbookRuangBaca[]>(() => {
    const hiddenSet = new Set<string>(
      Array.isArray(settings.ruangBacaHiddenBookIds) ? settings.ruangBacaHiddenBookIds : []
    );
    const list = Array.isArray(settings.ruangBacaCustomBooks)
      ? settings.ruangBacaCustomBooks.filter((b) => !hiddenSet.has(b.id))
      : [];
    const seen = new Set(list.map((b) => b.id));
    for (const b of PRESET_EBOOK_SUNNAH_ALL) {
      if (!seen.has(b.id) && !hiddenSet.has(b.id)) {
        list.push(b);
        seen.add(b.id);
      }
    }
    return list;
  });

  // Add Custom E-Book Form State
  const [newTitle, setNewTitle] = useState('');
  const [newWriter, setNewWriter] = useState('');
  const [newPublisher, setNewPublisher] = useState(settings.namaSekolah || 'SMA Negeri 1 Kudus');
  const [newYear, setNewYear] = useState('2025');
  const [newClass, setNewClass] = useState('10');
  const [newBookType, setNewBookType] = useState<'buku_siswa' | 'buku_guru'>('buku_siswa');
  const [newIsbn, setNewIsbn] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [newPdfUrl, setNewPdfUrl] = useState('');

  useEffect(() => {
    setRuangBacaAktif(settings.ruangBacaAktif !== false);
    setRuangBacaWajibLogin(settings.ruangBacaWajibLogin === true);
    setRuangBacaJudul(
      settings.ruangBacaJudul || 'Ruang Baca Virtual (E-Book SIBI Kemendikdasmen)'
    );
    setRuangBacaSubjudul(
      settings.ruangBacaSubjudul ||
        'Koleksi buku elektronik resmi dari Sistem Informasi Perbukuan Indonesia (SIBI) — Pusat Perbukuan Kemendikdasmen. Klik pada cover buku untuk memunculkan pilihan Baca E-Book secara langsung atau Unduh PDF gratis.'
    );
    setRuangBacaSumberUrl(settings.ruangBacaSumberUrl || 'https://buku.kemendikdasmen.go.id/');
    setRuangBacaJenjangDefault(settings.ruangBacaJenjangDefault || 'ALL');
    setRuangBacaIzinkanBaca(settings.ruangBacaIzinkanBaca !== false);
    setRuangBacaIzinkanUnduh(settings.ruangBacaIzinkanUnduh !== false);
    setRuangBacaTampilkanLinkSibi(settings.ruangBacaTampilkanLinkSibi !== false);
    setRuangBacaDefaultViewer(settings.ruangBacaDefaultViewer || 'gview');
    const hiddenSet = new Set<string>(
      Array.isArray(settings.ruangBacaHiddenBookIds) ? settings.ruangBacaHiddenBookIds : []
    );
    const list = Array.isArray(settings.ruangBacaCustomBooks)
      ? settings.ruangBacaCustomBooks.filter((b) => !hiddenSet.has(b.id))
      : [];
    const seen = new Set(list.map((b) => b.id));
    for (const b of PRESET_EBOOK_SUNNAH_ALL) {
      if (!seen.has(b.id) && !hiddenSet.has(b.id)) {
        list.push(b);
        seen.add(b.id);
      }
    }
    setCustomBooks(list);
  }, [settings._settingsUpdatedAt]);

  const previewSettings: Settings = {
    ...settings,
    ruangBacaAktif,
    ruangBacaWajibLogin,
    ruangBacaJudul,
    ruangBacaSubjudul,
    ruangBacaSumberUrl,
    ruangBacaJenjangDefault,
    ruangBacaIzinkanBaca,
    ruangBacaIzinkanUnduh,
    ruangBacaTampilkanLinkSibi,
    ruangBacaDefaultViewer,
    ruangBacaCustomBooks: customBooks,
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSavedMsg('');
    setErrorMsg('');
    try {
      const updated = {
        ...settings,
        ruangBacaAktif,
        ruangBacaWajibLogin,
        ruangBacaJudul: ruangBacaJudul.trim() || 'Ruang Baca Virtual (E-Book SIBI Kemendikdasmen)',
        ruangBacaSubjudul: ruangBacaSubjudul.trim(),
        ruangBacaSumberUrl: ruangBacaSumberUrl.trim() || 'https://buku.kemendikdasmen.go.id/',
        ruangBacaJenjangDefault,
        ruangBacaIzinkanBaca,
        ruangBacaIzinkanUnduh,
        ruangBacaTampilkanLinkSibi,
        ruangBacaDefaultViewer,
        ruangBacaCustomBooks: customBooks,
        _settingsUpdatedAt: Date.now(),
      };
      db.updateSettings(updated);
      await db.pushToServer(true);
      setSavedMsg(
        'Pengaturan Ruang Baca Virtual (SIBI & E-Book Sekolah) berhasil disimpan ke database terpusat!'
      );
      setTimeout(() => setSavedMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan pengaturan Ruang Baca Virtual.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCustomBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newPdfUrl.trim()) {
      setErrorMsg('Judul E-Book dan Link File PDF wajib diisi.');
      return;
    }
    const created: CustomEbookRuangBaca = {
      id: `EBOOK-SEKOLAH-${Date.now()}`,
      title: newTitle.trim(),
      writer: newWriter.trim() || 'Tim Guru / Penulis Sekolah',
      publisher: newPublisher.trim() || settings.namaSekolah,
      published_year: newYear.trim() || '2025',
      level: 'SMA/MA/SMK/MAK',
      class: newClass,
      category: 'E-Book Sekolah',
      book_type: newBookType,
      isbn: newIsbn.trim() || '-',
      image: newCoverUrl.trim(),
      attachment: newPdfUrl.trim(),
      sibiUrl: newPdfUrl.trim(),
    };
    const nextList = [created, ...customBooks];
    setCustomBooks(nextList);
    setNewTitle('');
    setNewWriter('');
    setNewIsbn('');
    setNewCoverUrl('');
    setNewPdfUrl('');
    setErrorMsg('');
    setSavedMsg('E-Book tambahan berhasil dimasukkan ke daftar! Klik "Simpan Pengaturan" untuk menyimpan permanen.');
  };

  const getFilteredCustomBooks = () =>
    customBooks.filter((b) => {
      if (collectionClassFilter !== 'ALL' && b.class !== collectionClassFilter) return false;
      if (collectionCategoryFilter !== 'ALL' && b.category !== collectionCategoryFilter) return false;
      if (collectionSearch.trim()) {
        const q = collectionSearch.toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          b.writer.toLowerCase().includes(q) ||
          b.publisher.toLowerCase().includes(q) ||
          (b.externalWebSource && b.externalWebSource.toLowerCase().includes(q))
        );
      }
      return true;
    });

  const getSelectedOrFilteredCustomBooks = () => {
    if (selectedCustomBookIds.size > 0) {
      return customBooks.filter((b) => selectedCustomBookIds.has(b.id));
    }
    return getFilteredCustomBooks();
  };

  const handleSaveEditedOrNewCustomBook = async (saved: CustomEbookRuangBaca, isEdit?: boolean) => {
    const nextList = isEdit
      ? customBooks.map((b) => (b.id === saved.id ? { ...b, ...saved } : b))
      : [saved, ...customBooks];
    setCustomBooks(nextList);
    setEditingCustomBook(null);
    setShowAddCustomModal(false);
    const updated = {
      ...settings,
      ruangBacaCustomBooks: nextList,
      _settingsUpdatedAt: Date.now(),
    };
    db.updateSettings(updated);
    await db.pushToServer(true).catch(() => {});
    setSavedMsg(
      isEdit
        ? `Perubahan e-book "${saved.title}" berhasil disimpan ke database.`
        : `E-book "${saved.title}" berhasil ditambahkan ke database.`
    );
    setTimeout(() => setSavedMsg(''), 4000);
  };

  const handleDeleteCustomBook = (id: string) => {
    setPendingDeleteIds([id]);
  };

  const handleConfirmDeletePending = async () => {
    if (pendingDeleteIds.length === 0) return;
    const idSet = new Set(pendingDeleteIds);
    const count = idSet.size;
    const remaining = customBooks.filter((b) => !idSet.has(b.id));
    const existingHidden = Array.isArray(settings.ruangBacaHiddenBookIds)
      ? settings.ruangBacaHiddenBookIds
      : [];
    const nextHidden = Array.from(new Set([...existingHidden, ...pendingDeleteIds]));

    setCustomBooks(remaining);
    setSelectedCustomBookIds((prev) => {
      const next = new Set(prev);
      pendingDeleteIds.forEach((id) => next.delete(id));
      return next;
    });
    setPendingDeleteIds([]);

    const updated = {
      ...settings,
      ruangBacaCustomBooks: remaining,
      ruangBacaHiddenBookIds: nextHidden,
      _settingsUpdatedAt: Date.now(),
    };
    db.updateSettings(updated);
    await db.pushToServer(true).catch(() => {});
    setSavedMsg(`${count} e-book berhasil dihapus dari database.`);
    setTimeout(() => setSavedMsg(''), 4000);
  };

  const handleExportCustomBooks = () => {
    const list = getSelectedOrFilteredCustomBooks();
    if (list.length === 0) return;
    const exportData = list.map((b, idx) => ({
      No: idx + 1,
      'Judul E-Book': b.title,
      'Penulis / Pengarang': b.writer,
      Penerbit: b.publisher,
      'Tahun Terbit': b.published_year,
      Kelas: b.class || 'Umum',
      'Kategori / Mata Pelajaran': b.category,
      'Tipe Buku (buku_siswa / buku_guru)': b.book_type || 'buku_siswa',
      ISBN: b.isbn || '-',
      'Link PDF / E-Book (Wajib)': b.attachment,
      'Link Cover Buku (Opsional)': b.image || '-',
      'Deskripsi / Sinopsis (Opsional)': b.description || '-',
      'Sumber Asal': b.externalWebSource || b.sourceUrl || 'Manual',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);
    XLSX.utils.book_append_sheet(wb, ws, 'E-Book Tambahan');
    const tag = selectedCustomBookIds.size > 0 ? `Terpilih_${list.length}` : `Koleksi_${list.length}`;
    XLSX.writeFile(wb, `Koleksi_EBook_${tag}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    setSavedMsg(`${list.length} e-book berhasil diekspor ke Excel (.xlsx).`);
    setTimeout(() => setSavedMsg(''), 4000);
  };

  const handleDeleteSelectedCustomBooks = () => {
    if (selectedCustomBookIds.size === 0) return;
    setPendingDeleteIds(Array.from(selectedCustomBookIds));
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-600 via-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/15">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Manajemen Ruang Baca Virtual
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  ruangBacaAktif
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {ruangBacaAktif ? '● Menu Aktif' : '○ Nonaktif'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase flex items-center gap-1 ${
                  ruangBacaWajibLogin
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                }`}
              >
                {ruangBacaWajibLogin ? (
                  <>
                    <Lock className="w-3 h-3 text-amber-600" /> Wajib Login
                  </>
                ) : (
                  <>
                    <Unlock className="w-3 h-3 text-blue-600" /> Terbuka Umum
                  </>
                )}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-extrabold">
                {customBooks.length} E-Book Sekolah
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Konfigurasi hak akses, integrasi katalog resmi SIBI Kemendikdasmen, serta kelola koleksi modul e-book internal sekolah.
            </p>
          </div>
        </div>

        {/* Header Right Context Actions */}
        <div className="flex items-center gap-2 self-start lg:self-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab(activeSubTab === 'pratinjau' ? 'pengaturan' : 'pratinjau')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
              activeSubTab === 'pratinjau'
                ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-2xs'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="Buka Pratinjau Tampilan Pemustaka"
          >
            <Eye className="w-4 h-4 text-blue-600" />
            <span>{activeSubTab === 'pratinjau' ? 'Tutup Pratinjau' : 'Pratinjau Katalog'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveSettings()}
            disabled={isSaving}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-black shadow-md shadow-blue-600/20 transition-all flex items-center gap-2 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Pengaturan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Dedicated Tab Navigation Bar (Horizontal Single-Row) */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <HorizontalSubmenuBar ariaLabel="Submenu Ruang Baca Virtual" className="flex-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('pengaturan')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'pengaturan'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>Pengaturan Menu</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('koleksi-tambahan')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'koleksi-tambahan'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Koleksi E-Book Sekolah</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeSubTab === 'koleksi-tambahan'
                  ? 'bg-white/25 text-white'
                  : 'bg-indigo-100 text-indigo-900'
              }`}
            >
              {customBooks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('export-import')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'export-import'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export &amp; Import Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('import-massal')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'import-massal'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Import Web Eksternal</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                activeSubTab === 'import-massal'
                  ? 'bg-white/25 text-white'
                  : 'bg-teal-100 text-teal-800'
              }`}
            >
              WEB
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('pratinjau')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'pratinjau'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Katalog Publik</span>
          </button>
        </HorizontalSubmenuBar>

        {/* Info label on right side */}
        <div className="hidden lg:flex items-center gap-2 text-[11px] font-medium text-slate-500 pr-3">
          {activeSubTab === 'pengaturan' && (
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
              Konfigurasi umum &amp; hak akses pemustaka
            </span>
          )}
          {activeSubTab === 'koleksi-tambahan' && (
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              {customBooks.length} modul &amp; e-book lokal terdaftar
            </span>
          )}
          {activeSubTab === 'export-import' && (
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Template unduhan &amp; migrasi Excel / CSV
            </span>
          )}
          {activeSubTab === 'import-massal' && (
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
              Ambil &amp; parsing e-book dari tautan web lain
            </span>
          )}
          {activeSubTab === 'pratinjau' && (
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
              Tampilan langsung ruang baca bagi pemustaka
            </span>
          )}
        </div>
      </div>

      {savedMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
          <Check className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {activeSubTab === 'pengaturan' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Left Column: Pengaturan Akses, Tampilan, dan Fitur Baca/Unduh */}
          <form onSubmit={handleSaveSettings} className="lg:col-span-7 space-y-6">
            {/* 1. Pengaturan Status & Hak Akses Login */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-600" />
                <h3 className="font-black text-sm text-slate-900">
                  1. Status Menu & Pengaturan Hak Akses Login
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-all flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruangBacaAktif}
                    onChange={(e) => setRuangBacaAktif(e.target.checked)}
                    className="mt-0.5 rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Tampilkan Menu Ruang Baca Virtual
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Aktifkan tab <strong>Ruang Baca Virtual</strong> di samping Katalog OPAC pada Display Publik dan Layanan Mandiri.
                    </p>
                  </div>
                </label>

                <label className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 transition-all flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruangBacaWajibLogin}
                    onChange={(e) => setRuangBacaWajibLogin(e.target.checked)}
                    className="mt-0.5 rounded text-amber-600 focus:ring-0 cursor-pointer"
                  />
                  <div>
                    <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                      <span>Wajib Login untuk Mengakses</span>
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                    </div>
                    <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed">
                      Jika dicentang, pengunjung Display Publik harus <strong>Login</strong> terlebih dahulu sebelum bisa membuka Ruang Baca Virtual.
                    </p>
                  </div>
                </label>
              </div>

              {/* Pengaturan Tombol Saat Cover Diklik */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="font-bold text-slate-800">
                  Pilihan Aksi Saat Cover Buku Diklik Pemustaka:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={ruangBacaIzinkanBaca}
                      onChange={(e) => setRuangBacaIzinkanBaca(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <Eye className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Tombol Baca E-Book</span>
                  </label>

                  <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={ruangBacaIzinkanUnduh}
                      onChange={(e) => setRuangBacaIzinkanUnduh(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <Download className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Tombol Unduh PDF</span>
                  </label>

                  <label className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={ruangBacaTampilkanLinkSibi}
                      onChange={(e) => setRuangBacaTampilkanLinkSibi(e.target.checked)}
                      className="rounded text-teal-600"
                    />
                    <ExternalLink className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>Tautan Portal SIBI</span>
                  </label>
                </div>
              </div>
            </div>

            {/* 2. Kustomisasi Judul, Subjudul, dan Filter Default SIBI */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-teal-600" />
                <h3 className="font-black text-sm text-slate-900">
                  2. Kustomisasi Tampilan Header & Filter Default SIBI Kemendikdasmen
                </h3>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Judul Banner Ruang Baca Virtual
                  </label>
                  <input
                    type="text"
                    value={ruangBacaJudul}
                    onChange={(e) => setRuangBacaJudul(e.target.value)}
                    placeholder="Ruang Baca Virtual (E-Book SIBI Kemendikdasmen)"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Deskripsi / Subjudul Ruang Baca Virtual
                  </label>
                  <textarea
                    rows={3}
                    value={ruangBacaSubjudul}
                    onChange={(e) => setRuangBacaSubjudul(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:bg-white focus:outline-blue-600 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Kategori / Sumber Katalog Default Saat Dibuka
                    </label>
                    <select
                      value={ruangBacaJenjangDefault}
                      onChange={(e) => setRuangBacaJenjangDefault(e.target.value as any)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900"
                    >
                      <option value="ALL">Semua Koleksi (SIBI + D-Buku Isparmo + Sejarah Indonesia + SMAN 2 PPU + UI Medan + Rowland Pasaribu)</option>
                      <option value="DBUKU_ISPARMO">Koleksi D-BUKUSEKOLAH Isparmo (1.054 Buku PDF Kemendikdasmen)</option>
                      <option value="SEJARAH_INDONESIA">Koleksi Sejarah Indonesia (Dinamika Kebangsaan Jilid I–V &amp; SNI Jilid I–VI)</option>
                      <option value="SMA_SMK">SIBI SMA / MA / SMK (Kelas X, XI, XII)</option>
                      <option value="SMADA">Koleksi E-Book SMAN 2 PPU (255 Buku Mapel & Novel)</option>
                      <option value="UIMEDAN">Koleksi E-Book Fiksi & Literasi UI Medan (104 Buku)</option>
                      <option value="ROWLAND">Koleksi E-Book Rowland Pasaribu (572 Buku)</option>
                      <option value="NONTEKS">SIBI Buku Nonteks & Literasi Umum</option>
                      <option value="SMP">SIBI SMP / MTs</option>
                      <option value="SD">SIBI SD / MI</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      URL Sumber Portal SIBI
                    </label>
                    <input
                      type="url"
                      value={ruangBacaSumberUrl}
                      onChange={(e) => setRuangBacaSumberUrl(e.target.value)}
                      placeholder="https://buku.kemendikdasmen.go.id/"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Penampil E-Book / PDF Default (Reader Engine)</span>
                    <span className="text-[11px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                      Rekomendasi: Google Viewer ⚡
                    </span>
                  </label>
                  <select
                    value={ruangBacaDefaultViewer}
                    onChange={(e) => setRuangBacaDefaultViewer(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-600"
                  >
                    <option value="gview">Google Docs Viewer (Default &amp; Sangat Ringan - Tanpa Beban Browser)</option>
                    <option value="native">Viewer Dokumen Asli (Native Browser Stream)</option>
                    <option value="pdfjs">Mozilla PDF.js Engine</option>
                    <option value="proxy">Stream PDF Server / Inline</option>
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Google Viewer membuka dokumen digital langsung dengan mulus di komputer, laptop, tablet, dan ponsel tanpa hambatan memori atau batas CORS.
                  </p>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Pengaturan Ruang Baca</span>
                </button>
              </div>
            </div>
          </form>

          {/* Right Column: Tambah Koleksi E-Book PDF Internal Sekolah ke Ruang Baca Virtual */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-black text-sm text-slate-900">
                    3. Tambah E-Book / Modul PDF Sekolah
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('import-massal')}
                    className="px-2.5 py-1 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 font-extrabold text-[11px] border border-teal-200 flex items-center gap-1 cursor-pointer transition-all"
                  >
                    <Globe className="w-3.5 h-3.5 text-teal-600" />
                    <span>Import Massal dari Web</span>
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-extrabold text-[10px]">
                    {customBooks.length} E-Book
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Selain katalog otomatis dari <strong>SIBI Kemendikdasmen</strong>, Admin juga dapat menambahkan link PDF e-book, modul ajar guru, atau karya tulis sekolah agar tampil di Ruang Baca Virtual.
              </p>

              <form onSubmit={handleAddCustomBook} className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Judul E-Book / Modul *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Contoh: Modul Olimpiade Sains Fisika SMA Negeri 1 Kudus"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Penulis / Guru</label>
                    <input
                      type="text"
                      value={newWriter}
                      onChange={(e) => setNewWriter(e.target.value)}
                      placeholder="Nama penulis..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kelas</label>
                    <select
                      value={newClass}
                      onChange={(e) => setNewClass(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                    >
                      <option value="10">Kelas X (10)</option>
                      <option value="11">Kelas XI (11)</option>
                      <option value="12">Kelas XII (12)</option>
                      <option value="">Umum / Semua Kelas</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Peruntukan</label>
                    <select
                      value={newBookType}
                      onChange={(e) => setNewBookType(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                    >
                      <option value="buku_siswa">Buku Siswa / Umum</option>
                      <option value="buku_guru">Panduan Guru</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tahun / ISBN</label>
                    <input
                      type="text"
                      value={newIsbn}
                      onChange={(e) => setNewIsbn(e.target.value)}
                      placeholder="ISBN (opsional)..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    URL Gambar Cover (Opsional)
                  </label>
                  <input
                    type="url"
                    value={newCoverUrl}
                    onChange={(e) => setNewCoverUrl(e.target.value)}
                    placeholder="https://... (Kosongkan untuk cover otomatis)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    URL File PDF E-Book *
                  </label>
                  <input
                    type="url"
                    required
                    value={newPdfUrl}
                    onChange={(e) => setNewPdfUrl(e.target.value)}
                    placeholder="https://.../nama_buku.pdf"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambahkan ke Daftar E-Book Ruang Baca</span>
                </button>
              </form>

              {/* Daftar E-Book Tambahan */}
              {customBooks.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2 max-h-64 overflow-y-auto">
                  <div className="font-bold text-slate-700 text-[11px] uppercase">
                    Daftar E-Book Tambahan Sekolah:
                  </div>
                  {customBooks.map((cb) => (
                    <div
                      key={cb.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{cb.title}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {cb.writer} • Kelas {cb.class || 'Umum'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomBook(cb.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                        title="Hapus E-Book"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeSubTab === 'import-massal' ? (
        <RuangBacaBulkImportSection
          settings={previewSettings}
          customBooks={customBooks}
          onUpdateCustomBooks={(newBooks) => {
            setCustomBooks(newBooks);
            setSavedMsg('Katalog e-book dari web eksternal berhasil disimpan ke database terpusat!');
            setTimeout(() => setSavedMsg(''), 5000);
          }}
          onNavigateToPreview={() => setActiveSubTab('pratinjau')}
        />
      ) : activeSubTab === 'export-import' ? (
        <RuangBacaExportImportSection
          settings={previewSettings}
          customBooks={customBooks}
          onUpdateCustomBooks={(newBooks) => {
            setCustomBooks(newBooks);
            setSavedMsg('Data koleksi e-book berhasil diperbarui dari file Excel/CSV!');
            setTimeout(() => setSavedMsg(''), 5000);
          }}
          onNavigateToPreview={() => setActiveSubTab('pratinjau')}
          onNavigateToCollection={() => setActiveSubTab('koleksi-tambahan')}
        />
      ) : activeSubTab === 'koleksi-tambahan' ? (
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5 text-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-sm text-slate-900">
                  Daftar Koleksi E-Book Tambahan &amp; Hasil Import Web
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 font-extrabold text-[11px]">
                  {customBooks.length} E-Book Tersimpan
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Seluruh e-book ini otomatis digabungkan dengan katalog SIBI Kemendikdasmen dan tampil di tab Ruang Baca Virtual.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingCustomBook(null);
                  setShowAddCustomModal(true);
                }}
                className="px-3.5 py-2 bg-[#0B428A] hover:bg-[#093570] text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('export-import')}
                className="px-3.5 py-2 bg-white hover:bg-blue-50 text-[#0B428A] border border-blue-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Impor Excel / CSV</span>
              </button>

              <button
                type="button"
                onClick={handleExportCustomBooks}
                disabled={customBooks.length === 0}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                title="Unduh daftar e-book terpilih atau terfilter ke Excel (.xlsx)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  Ekspor Excel{selectedCustomBookIds.size > 0 ? ` (${selectedCustomBookIds.size})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowPrintCollectionModal(true)}
                disabled={customBooks.length === 0}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                title="Cetak daftar e-book atau unduh PDF resmi"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  Cetak / PDF{selectedCustomBookIds.size > 0 ? ` (${selectedCustomBookIds.size})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('import-massal')}
                className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Import Web</span>
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={collectionSearch}
                onChange={(e) => setCollectionSearch(e.target.value)}
                placeholder="Cari judul, penulis, web..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-indigo-600"
              />
            </div>

            <div>
              <select
                value={collectionClassFilter}
                onChange={(e) => setCollectionClassFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
              >
                <option value="ALL">Semua Kelas / Jenjang</option>
                <option value="10">Kelas X (10)</option>
                <option value="11">Kelas XI (11)</option>
                <option value="12">Kelas XII (12)</option>
                <option value="Umum">Umum</option>
              </select>
            </div>

            <div>
              <select
                value={collectionCategoryFilter}
                onChange={(e) => setCollectionCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
              >
                <option value="ALL">Semua Kategori</option>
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

            <div className="flex items-center gap-2 justify-end">
              {selectedCustomBookIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedCustomBooks}
                  className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Hapus Terpilih ({selectedCustomBookIds.size})</span>
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          {customBooks.length === 0 ? (
            <div className="py-16 text-center border-2 border-dashed border-slate-200 rounded-3xl space-y-3 bg-slate-50/50">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="font-bold text-sm text-slate-700">
                Belum ada e-book tambahan sekolah atau hasil import link web.
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Gunakan menu <strong>Import Massal Link / Web Lain</strong> untuk mengambil puluhan e-book dari web secara instan atau gunakan form <strong>Tambah Manual</strong>.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('import-massal')}
                  className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                >
                  <Globe className="w-4 h-4" />
                  <span>Buka Menu Import Massal</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="max-h-[500px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-extrabold sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={
                            selectedCustomBookIds.size === customBooks.length &&
                            customBooks.length > 0
                          }
                          onChange={() => {
                            if (selectedCustomBookIds.size === customBooks.length) {
                              setSelectedCustomBookIds(new Set());
                            } else {
                              setSelectedCustomBookIds(new Set(customBooks.map((b) => b.id)));
                            }
                          }}
                          className="rounded text-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="p-3 w-14">Cover</th>
                      <th className="p-3">Judul E-Book</th>
                      <th className="p-3 w-36">Penulis</th>
                      <th className="p-3 w-28">Kelas</th>
                      <th className="p-3 w-36">Kategori</th>
                      <th className="p-3 w-32">Sumber / Web Asal</th>
                      <th className="p-3 w-28 text-center">Link PDF</th>
                      <th className="p-3 w-12 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customBooks
                      .filter((b) => {
                        if (collectionClassFilter !== 'ALL' && b.class !== collectionClassFilter)
                          return false;
                        if (
                          collectionCategoryFilter !== 'ALL' &&
                          b.category !== collectionCategoryFilter
                        )
                          return false;
                        if (collectionSearch.trim()) {
                          const q = collectionSearch.toLowerCase();
                          return (
                            b.title.toLowerCase().includes(q) ||
                            b.writer.toLowerCase().includes(q) ||
                            b.publisher.toLowerCase().includes(q) ||
                            (b.externalWebSource &&
                              b.externalWebSource.toLowerCase().includes(q))
                          );
                        }
                        return true;
                      })
                      .map((cb) => {
                        const isChecked = selectedCustomBookIds.has(cb.id);
                        return (
                          <tr
                            key={cb.id}
                            className={`transition-colors ${
                              isChecked ? 'bg-indigo-50/40' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-3 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  setSelectedCustomBookIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(cb.id)) next.delete(cb.id);
                                    else next.add(cb.id);
                                    return next;
                                  });
                                }}
                                className="rounded text-blue-600 cursor-pointer"
                              />
                            </td>
                            <td className="p-2">
                              <div className="w-9 h-12 rounded bg-slate-200 overflow-hidden shadow-2xs border border-slate-300 flex items-center justify-center">
                                {cb.image ? (
                                  <img
                                    src={cb.image}
                                    alt={cb.title}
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
                              <div className="font-bold text-slate-900 line-clamp-2">
                                {cb.title}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {cb.publisher} • {cb.published_year}
                              </div>
                            </td>
                            <td className="p-3 font-medium text-slate-700 truncate max-w-[140px]">
                              {cb.writer}
                            </td>
                            <td className="p-3 font-semibold text-slate-800">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px]">
                                {cb.class ? `Kelas ${cb.class}` : 'Umum'}
                              </span>
                            </td>
                            <td className="p-3 text-[11px] text-slate-700 font-medium truncate max-w-[140px]">
                              {cb.category}
                            </td>
                            <td className="p-3 text-[10px] text-slate-500 font-mono truncate max-w-[130px]">
                              {cb.externalWebSource || cb.sourceUrl || 'Input Manual'}
                            </td>
                            <td className="p-3 text-center">
                              <a
                                href={cb.attachment}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 font-bold"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Buka</span>
                              </a>
                            </td>
                            <td className="p-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCustomBook(cb);
                                    setShowAddCustomModal(true);
                                  }}
                                  className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer transition-all"
                                  title="Edit E-Book"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomBook(cb.id)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-all"
                                  title="Hapus E-Book"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <RuangBacaVirtualSibi settings={previewSettings} userRole="ADMIN" />
      )}

      {/* Modal Tambah / Edit E-Book */}
      {(showAddCustomModal || editingCustomBook !== null) && (
        <RuangBacaManualAddModal
          isOpen={showAddCustomModal || editingCustomBook !== null}
          onClose={() => {
            setShowAddCustomModal(false);
            setEditingCustomBook(null);
          }}
          onSave={handleSaveEditedOrNewCustomBook}
          schoolName={settings.namaSekolah}
          initialBook={editingCustomBook}
        />
      )}

      {/* Modal Cetak & PDF Daftar E-Book */}
      {showPrintCollectionModal && (
        <RuangBacaCollectionPrintModal
          isOpen={showPrintCollectionModal}
          onClose={() => setShowPrintCollectionModal(false)}
          settings={previewSettings}
          subtitle={
            selectedCustomBookIds.size > 0
              ? `Koleksi E-Book Sekolah Terpilih (${selectedCustomBookIds.size} judul)`
              : `Koleksi E-Book Tambahan & Import (${getFilteredCustomBooks().length} judul)`
          }
          books={getSelectedOrFilteredCustomBooks().map((b) => ({
            id: b.id,
            title: b.title,
            writer: b.writer,
            publisher: b.publisher,
            published_year: b.published_year,
            class: b.class || 'Umum',
            category: b.category || 'E-Book Sekolah',
            book_type: b.book_type,
            isbn: b.isbn,
            attachment: b.attachment,
            image: b.image,
            sourceLabel: b.externalWebSource || 'E-Book Sekolah',
            ddc: b.ddc,
          }))}
        />
      )}

      {/* Modal Konfirmasi Hapus E-Book (In-App) */}
      {pendingDeleteIds.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingDeleteIds([])}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm text-slate-900">
                  Hapus {pendingDeleteIds.length} E-Book Terpilih?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Data e-book yang dihapus akan dikeluarkan dari koleksi Ruang Baca Virtual dan disinkronkan ke database.
                </p>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteIds([])}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePending}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors"
              >
                Ya, Hapus Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
