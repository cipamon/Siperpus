import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  Layers,
  Edit2,
  Trash2,
  Barcode as BarcodeIcon,
  Copy,
  Check,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  Printer,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  MoreHorizontal,
  UploadCloud,
  RefreshCw,
  Sparkles,
  MapPin,
  X,
  Lock,
  Unlock,
  ShieldCheck,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Buku, Eksemplar, KondisiBuku, StatusEksemplar } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import { ImportBukuModal } from '../components/ImportBukuModal';
import { SyncKatalogModal } from '../components/SyncKatalogModal';
import { BookCover, generateDummyCoverDataUrl, hasRealBookCover } from '../components/BookCover';
import { formatDriveCoverUrl } from '../services/pdfThumbnailService';
import { BookDetailModal } from '../components/BookDetailModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { resolveBookKategoriId, resolveBookKategoriName } from '../utils/kategoriHelper';
import { HorizontalSubmenuBar } from '../components/HorizontalSubmenuBar';
import { recordBookSearch } from '../utils/searchTracker';
import { prepareSensitiveQuery, scoreSensitiveMatch } from '../utils/sensitiveSearch';

interface KoleksiViewProps {
  dbState: DatabaseState;
  onNavigateToBarcode?: (barcode: string) => void;
}

export const KoleksiView: React.FC<KoleksiViewProps> = ({ dbState, onNavigateToBarcode }) => {
  const { buku, eksemplar, pengarang, penerbit, kategori, subjek, rak } = dbState;
  const isAdminUser = !dbState.currentUser || dbState.currentUser.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'buku' | 'eksemplar' | 'cover_search'>('buku');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState('');
  const [selectedBukuId, setSelectedBukuId] = useState<string | null>(null);
  const [viewingDetailBook, setViewingDetailBook] = useState<Buku | null>(null);

  // Dedicated Cover Search Menu States
  const [coverMenuBookId, setCoverMenuBookId] = useState<string>(buku[0]?.id || '');
  const [coverMenuFilter, setCoverMenuFilter] = useState<'all' | 'no_cover'>('all');
  const [isBulkFetchingCovers, setIsBulkFetchingCovers] = useState(false);
  const [bulkCoverProgress, setBulkCoverProgress] = useState({ current: 0, total: 0, updated: 0 });

  // Automatic Book Information Search (Admin - Gemini Google Search Grounding + Google Books)
  const [searchingInfoBookId, setSearchingInfoBookId] = useState<string | null>(null);
  const [isSearchingFormInfo, setIsSearchingFormInfo] = useState(false);
  const [isBulkSearchingInfo, setIsBulkSearchingInfo] = useState(false);
  const [bulkInfoProgress, setBulkInfoProgress] = useState({ current: 0, total: 0, updated: 0 });
  const [formGroundingSources, setFormGroundingSources] = useState<Array<{ uri: string; title: string }>>([]);

  // Multi-selection states
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [selectedExemplarIds, setSelectedExemplarIds] = useState<string[]>([]);

  // Delete Confirmation Modal States
  const [bookToDelete, setBookToDelete] = useState<Buku | null>(null);
  const [exemplarToDelete, setExemplarToDelete] = useState<Eksemplar | null>(null);
  const [isBulkDeleteBooksModalOpen, setIsBulkDeleteBooksModalOpen] = useState(false);
  const [isBulkDeleteExemplarsModalOpen, setIsBulkDeleteExemplarsModalOpen] = useState(false);

  // Modal states
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Buku | null>(null);

  const [isBatchExemplarOpen, setIsBatchExemplarOpen] = useState(false);
  const [batchTargetBuku, setBatchTargetBuku] = useState<Buku | null>(null);
  const [batchQty, setBatchQty] = useState(5);
  const [batchRakId, setBatchRakId] = useState(rak[0]?.id || 'RAK-01');
  const [batchTahun, setBatchTahun] = useState(new Date().getFullYear());
  const [batchSumber, setBatchSumber] = useState('Dana BOS');
  const [batchHarga, setBatchHarga] = useState(50000);
  const [batchKondisi, setBatchKondisi] = useState<KondisiBuku>('BAIK');

  // Book form state
  const [formBook, setFormBook] = useState({
    isbn: '',
    judul: '',
    subjudul: '',
    pengarangId: pengarang[0]?.id || '',
    pengarangManual: pengarang[0]?.nama || '',
    asalPengarang: 'Indonesia',
    penerbitId: penerbit[0]?.id || '',
    penerbitManual: penerbit[0]?.nama || '',
    kotaPenerbit: 'Jakarta',
    tahunTerbit: new Date().getFullYear(),
    edisi: 'Cetakan 1',
    bahasa: 'Indonesia',
    kategoriId: kategori[0]?.id || '',
    kategoriManual: kategori[0]?.nama || '',
    subjekId: subjek[0]?.id || '',
    subjekManual: subjek[0]?.nama || '',
    klasifikasiDdc: '000',
    deskripsiFisik: '300 hlm. ; 21 cm',
    jumlahHalaman: 300,
    coverUrl: '',
    coverSource: '',
    infoLocked: true,
    sumber: 'BOS Reguler',
    harga: 65000,
    keterangan: '',
    rakId: rak[0]?.id || 'RAK-01',
    lokasiRakManual: rak[0]?.namaRak || 'Rak 01 - Karya Umum',
  });

  const [isSavingBook, setIsSavingBook] = useState(false);
  const [lockingBookId, setLockingBookId] = useState<string | null>(null);

  // Google Cover Auto-Search states
  const [isSearchingCover, setIsSearchingCover] = useState(false);
  const [coverSearchResults, setCoverSearchResults] = useState<
    Array<{ url: string; title: string; author: string; publisher: string; source: string; score?: number }>
  >([]);
  const [coverSearchQuery, setCoverSearchQuery] = useState('');
  const [hasSearchedCover, setHasSearchedCover] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  React.useEffect(() => {
    if (errorMessage) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Koleksi & Eksemplar',
        message: errorMessage,
      });
    }
  }, [errorMessage]);

  const [bookPage, setBookPage] = useState(1);
  const [exemplarPage, setExemplarPage] = useState(1);
  const KOLEKSI_PAGE_SIZE = 50;

  // Pre-indexed O(1) lookup maps so rendering never does O(N*M) scans across 895 books / 2,015 exemplars
  const pengarangMap = useMemo(() => new Map(pengarang.map((p) => [p.id, p.nama])), [pengarang]);
  const penerbitMap = useMemo(() => new Map(penerbit.map((p) => [p.id, p.nama])), [penerbit]);
  const rakMap = useMemo(() => new Map(rak.map((r) => [r.id, r])), [rak]);
  const bukuMap = useMemo(() => new Map(buku.map((b) => [b.id, b])), [buku]);
  const eksemplarByBukuMap = useMemo(() => {
    const m = new Map<string, Eksemplar[]>();
    for (const ex of eksemplar) {
      const list = m.get(ex.bukuId);
      if (list) list.push(ex);
      else m.set(ex.bukuId, [ex]);
    }
    return m;
  }, [eksemplar]);

  const selectedBookIdSet = useMemo(() => new Set(selectedBookIds), [selectedBookIds]);
  const selectedExemplarIdSet = useMemo(() => new Set(selectedExemplarIds), [selectedExemplarIds]);

  // Filtering Books (Sensitive & Multi-field)
  const filteredBuku = useMemo(() => {
    const prepared = prepareSensitiveQuery(searchQuery);
    const authorMap = new Map(pengarang.map((p) => [p.id, p.nama]));
    const pubMap = new Map(penerbit.map((p) => [p.id, p.nama]));
    const scores = new Map<string, number>();

    const list = buku.filter((b) => {
      const matchKat = !filterKategori || resolveBookKategoriId(b, kategori) === filterKategori;
      if (!matchKat) return false;
      if (!prepared) return true;
      const author = authorMap.get(b.pengarangId) || '';
      const pub = pubMap.get(b.penerbitId) || '';
      const katName = resolveBookKategoriName(b, kategori);
      const score = scoreSensitiveMatch(
        prepared,
        `${b.judul || ''} ${b.subjudul || ''}`,
        `${author} ${pub} ${b.isbn || ''} ${b.klasifikasiDdc || ''} ${katName} ${b.tahunTerbit || ''}`,
        true
      );
      if (score > 0) {
        scores.set(b.id, score);
        return true;
      }
      return false;
    });
    if (prepared) {
      list.sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0));
    }
    return list;
  }, [buku, searchQuery, filterKategori, kategori, pengarang, penerbit]);

  // Filtering Exemplars (Sensitive)
  const filteredEksemplar = useMemo(() => {
    const prepared = prepareSensitiveQuery(searchQuery);
    return eksemplar.filter((e) => {
      const matchSelectedBuku = !selectedBukuId || e.bukuId === selectedBukuId;
      if (!matchSelectedBuku) return false;
      if (!prepared) return true;
      const book = bukuMap.get(e.bukuId);
      const score = scoreSensitiveMatch(
        prepared,
        `${e.barcode || ''} ${e.nomorInduk || ''} ${book?.judul || ''}`,
        `${book?.isbn || ''} ${book?.klasifikasiDdc || ''}`,
        true
      );
      return score > 0;
    });
  }, [eksemplar, bukuMap, searchQuery, selectedBukuId]);

  useEffect(() => {
    setBookPage(1);
    setExemplarPage(1);
  }, [searchQuery, filterKategori, selectedBukuId]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) return;
    const t = setTimeout(() => {
      recordBookSearch({
        query: q,
        source: 'KOLEKSI',
        resultCount: filteredBuku.length,
        readerName: dbState.currentUser?.nama,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [searchQuery, filteredBuku.length, dbState.currentUser?.nama]);

  const totalBookPages = Math.max(1, Math.ceil(filteredBuku.length / KOLEKSI_PAGE_SIZE));
  const safeBookPage = Math.min(bookPage, totalBookPages);
  const paginatedBuku = useMemo(() => {
    const start = (safeBookPage - 1) * KOLEKSI_PAGE_SIZE;
    return filteredBuku.slice(start, start + KOLEKSI_PAGE_SIZE);
  }, [filteredBuku, safeBookPage]);

  const totalExemplarPages = Math.max(1, Math.ceil(filteredEksemplar.length / KOLEKSI_PAGE_SIZE));
  const safeExemplarPage = Math.min(exemplarPage, totalExemplarPages);
  const paginatedEksemplar = useMemo(() => {
    const start = (safeExemplarPage - 1) * KOLEKSI_PAGE_SIZE;
    return filteredEksemplar.slice(start, start + KOLEKSI_PAGE_SIZE);
  }, [filteredEksemplar, safeExemplarPage]);

  // --- Checkbox Helpers ---
  const handleToggleSelectBook = (id: string) => {
    setSelectedBookIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAllBooks = () => {
    if (selectedBookIds.length === filteredBuku.length) {
      setSelectedBookIds([]);
    } else {
      setSelectedBookIds(filteredBuku.map((b) => b.id));
    }
  };

  const handleToggleSelectExemplar = (id: string) => {
    setSelectedExemplarIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAllExemplars = () => {
    if (selectedExemplarIds.length === filteredEksemplar.length) {
      setSelectedExemplarIds([]);
    } else {
      setSelectedExemplarIds(filteredEksemplar.map((e) => e.id));
    }
  };

  // --- Bulk Action Handlers ---
  const handleConfirmBulkDeleteBooks = () => {
    if (selectedBookIds.length === 0) return;
    const res = db.deleteBooksBatch(selectedBookIds);
    setSelectedBookIds([]);
    setIsBulkDeleteBooksModalOpen(false);
    if (res.failed > 0) {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} buku. (${res.failed} tidak dapat dihapus karena eksemplar sedang dipinjam)`);
    } else {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} buku.`);
    }
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleConfirmBulkDeleteExemplars = () => {
    if (selectedExemplarIds.length === 0) return;
    const res = db.deleteExemplarsBatch(selectedExemplarIds);
    setSelectedExemplarIds([]);
    setIsBulkDeleteExemplarsModalOpen(false);
    if (res.failed > 0) {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} eksemplar. (${res.failed} gagal karena sedang dipinjam)`);
    } else {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} eksemplar.`);
    }
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleBulkUpdateExemplarsStatus = (status: StatusEksemplar) => {
    if (selectedExemplarIds.length === 0) return;
    const count = db.updateExemplarsStatusBatch(selectedExemplarIds, status);
    setSuccessMessage(`Status ${count} eksemplar terpilih berhasil diubah menjadi ${status}.`);
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  // --- Export Excel & CSV Handlers ---
  const handleExportBooks = (type: 'xlsx' | 'csv', onlySelected: boolean) => {
    const targetList = onlySelected
      ? buku.filter((b) => selectedBookIds.includes(b.id))
      : filteredBuku;

    if (targetList.length === 0) {
      setErrorMessage('Tidak ada data buku untuk diexport.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    const headers = [
      'ID Buku',
      'ISBN',
      'Judul Buku',
      'Subjudul',
      'Pengarang',
      'Penerbit',
      'Tahun',
      'DDC',
      'Kategori',
      'Harga',
      'Jumlah Eksemplar',
      'Lokasi Rak',
      'Cover Buku (URL)',
      'Status',
    ];
    const data = targetList.map((b) => {
      const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
      const pub = penerbit.find((p) => p.id === b.penerbitId)?.nama || '-';
      const kat = resolveBookKategoriName(b, kategori);
      const bookEx = eksemplar.filter((e) => e.bukuId === b.id);
      const firstRak = bookEx[0] ? rak.find((r) => r.id === bookEx[0].rakId)?.namaRak || bookEx[0].rakId : '-';
      return [
        b.id,
        b.isbn,
        b.judul,
        b.subjudul || '',
        author,
        pub,
        b.tahunTerbit,
        b.klasifikasiDdc,
        kat,
        b.harga,
        bookEx.length,
        firstRak,
        b.coverUrl || '',
        b.status,
      ];
    });

    const filename = `Data_Buku_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Data Buku', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleExportExemplars = (type: 'xlsx' | 'csv', onlySelected: boolean) => {
    const targetList = onlySelected
      ? eksemplar.filter((e) => selectedExemplarIds.includes(e.id))
      : filteredEksemplar;

    if (targetList.length === 0) {
      setErrorMessage('Tidak ada data eksemplar untuk diexport.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    const headers = ['ID Eksemplar', 'Kode Eksemplar (Barcode)', 'Nomor Inventaris', 'Judul Buku', 'Rak', 'Tahun Pengadaan', 'Sumber Dana', 'Kondisi', 'Status Pinjam'];
    const data = targetList.map((e) => {
      const b = buku.find((item) => item.id === e.bukuId);
      const r = rak.find((item) => item.id === e.rakId);
      const invCode = e.barcode || e.id;
      return [e.id, invCode, invCode, b?.judul || '-', r?.namaRak || '-', e.tahunPengadaan, e.sumberPengadaan, e.kondisi, e.status];
    });

    const filename = `Data_Eksemplar_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Eksemplar Buku', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleOpenAddBook = () => {
    setEditingBook(null);
    setFormBook({
      isbn: '',
      judul: '',
      subjudul: '',
      pengarangId: pengarang[0]?.id || '',
      pengarangManual: '',
      asalPengarang: 'Indonesia',
      penerbitId: penerbit[0]?.id || '',
      penerbitManual: '',
      kotaPenerbit: 'Jakarta',
      tahunTerbit: new Date().getFullYear(),
      edisi: 'Cetakan 1',
      bahasa: 'Indonesia',
      kategoriId: kategori[0]?.id || '',
      kategoriManual: kategori[0]?.nama || '',
      subjekId: subjek[0]?.id || '',
      subjekManual: subjek[0]?.nama || '',
      klasifikasiDdc: '000',
      deskripsiFisik: '250 hlm. ; 21 cm',
      jumlahHalaman: 250,
      coverUrl: '',
      coverSource: '',
      infoLocked: true,
      sumber: 'BOS Reguler',
      harga: 60000,
      keterangan: '',
      rakId: rak[0]?.id || 'RAK-01',
      lokasiRakManual: rak[0]?.namaRak || 'Rak 01 - Karya Umum',
    });
    setFormGroundingSources([]);
    setCoverSearchResults([]);
    setCoverSearchQuery('');
    setHasSearchedCover(false);
    setErrorMessage('');
    setIsBookModalOpen(true);
  };

  const handleOpenEditBook = (b: Buku) => {
    setEditingBook(b);
    const existingAuthorObj = pengarang.find((p) => p.id === b.pengarangId);
    const existingPublisherObj = penerbit.find((p) => p.id === b.penerbitId);
    const existingAuthor = existingAuthorObj?.nama || b.pengarangId || '';
    const existingPublisher = existingPublisherObj?.nama || b.penerbitId || '';
    const existingKategori = kategori.find((k) => k.id === b.kategoriId)?.nama || b.kategoriId || '';
    const existingSubjek = subjek.find((s) => s.id === b.subjekId)?.nama || b.subjekId || '';
    const bookEx = eksemplar.filter((e) => e.bukuId === b.id);
    const currentRakId = bookEx[0]?.rakId || rak[0]?.id || 'RAK-01';
    const currentRakObj = rak.find((r) => r.id === currentRakId);

    setFormBook({
      isbn: b.isbn,
      judul: b.judul,
      subjudul: b.subjudul || '',
      pengarangId: b.pengarangId,
      pengarangManual: existingAuthor,
      asalPengarang: existingAuthorObj?.asal || 'Indonesia',
      penerbitId: b.penerbitId,
      penerbitManual: existingPublisher,
      kotaPenerbit: existingPublisherObj?.kota || 'Jakarta',
      tahunTerbit: b.tahunTerbit,
      edisi: b.edisi || 'Cetakan 1',
      bahasa: b.bahasa,
      kategoriId: b.kategoriId,
      kategoriManual: existingKategori,
      subjekId: b.subjekId,
      subjekManual: existingSubjek,
      klasifikasiDdc: b.klasifikasiDdc,
      deskripsiFisik: b.deskripsiFisik || '',
      jumlahHalaman: b.jumlahHalaman || 0,
      coverUrl: b.coverUrl || '',
      coverSource: b.coverSource || '',
      infoLocked: b.infoLocked !== false ? true : false,
      sumber: b.sumber,
      harga: b.harga,
      keterangan: b.keterangan || '',
      rakId: currentRakId,
      lokasiRakManual: currentRakObj?.namaRak || 'Rak 01 - Karya Umum',
    });
    setFormGroundingSources([]);
    setCoverSearchResults([]);
    setCoverSearchQuery(`${b.judul} ${existingAuthor}`.trim());
    setHasSearchedCover(false);
    setErrorMessage('');
    setIsBookModalOpen(true);
  };

  // Helper to resolve or create Rak from string name
  const resolveRakByNameOrDdc = (lokasiRakStr: string, ddcStr: string, fallbackRakId?: string): string => {
    const cleanName = (lokasiRakStr || '').trim();
    if (cleanName) {
      const matched = rak.find(
        (r) =>
          r.namaRak.toLowerCase() === cleanName.toLowerCase() ||
          cleanName.toLowerCase().includes(r.namaRak.toLowerCase()) ||
          r.namaRak.toLowerCase().includes(cleanName.toLowerCase())
      );
      if (matched) return matched.id;
    }
    const firstDigit = (ddcStr || '0').trim().charAt(0);
    const ddcRakMap: Record<string, string> = {
      '0': 'RAK-01',
      '1': 'RAK-02',
      '2': 'RAK-02',
      '3': 'RAK-03',
      '4': 'RAK-03',
      '5': 'RAK-04',
      '6': 'RAK-04',
      '7': 'RAK-05',
      '8': 'RAK-05',
      '9': 'RAK-06',
    };
    const candidateId = ddcRakMap[firstDigit];
    if (candidateId && rak.some((r) => r.id === candidateId)) {
      return candidateId;
    }
    return fallbackRakId || rak[0]?.id || 'RAK-01';
  };

  // Automatic search for form modal (Tambah/Edit Buku)
  const handleAutoSearchFormBookInfo = async () => {
    if (!formBook.judul.trim() && !formBook.isbn.trim()) {
      setErrorMessage('Ketik Judul Buku atau Nomor ISBN terlebih dahulu untuk mencari informasi lengkap secara otomatis.');
      return;
    }

    setIsSearchingFormInfo(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/search-book-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judul: formBook.judul.trim(),
          pengarang: formBook.pengarangManual.trim(),
          penerbit: formBook.penerbitManual.trim(),
          isbn: formBook.isbn.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal mencari informasi buku otomatis.');
      }

      const info = json.data;
      const matchedKat =
        kategori.find((k) => k.nama.toLowerCase().includes(String(info.kategori || '').toLowerCase())) ||
        kategori[0];
      const matchedSubj =
        subjek.find(
          (s) =>
            s.kodeDdc === info.klasifikasiDdc ||
            s.nama.toLowerCase().includes(String(info.subjek || '').toLowerCase())
        ) || subjek[0];
      const resolvedRakId = resolveRakByNameOrDdc(info.lokasiRak, info.klasifikasiDdc, formBook.rakId);
      const resolvedRakObj = rak.find((r) => r.id === resolvedRakId);

      const hasVerifiedIncomingCover = hasRealBookCover(info.coverUrl);
      setFormBook((prev) => ({
        ...prev,
        judul: info.judul || prev.judul,
        subjudul: info.subjudul || prev.subjudul,
        pengarangManual: info.pengarang || prev.pengarangManual,
        asalPengarang: info.asalPengarang || prev.asalPengarang || 'Indonesia',
        penerbitManual: info.penerbit || prev.penerbitManual,
        kotaPenerbit: info.kotaPenerbit || prev.kotaPenerbit || 'Jakarta',
        tahunTerbit: Number(info.tahunTerbit) || prev.tahunTerbit,
        edisi: info.edisi || prev.edisi || 'Cetakan 1',
        isbn: info.isbn || prev.isbn,
        klasifikasiDdc: info.klasifikasiDdc || prev.klasifikasiDdc,
        kategoriId: matchedKat?.id || prev.kategoriId,
        kategoriManual: info.kategori || matchedKat?.nama || prev.kategoriManual,
        subjekId: matchedSubj?.id || prev.subjekId,
        subjekManual: info.subjek || matchedSubj?.nama || prev.subjekManual,
        bahasa: info.bahasa || prev.bahasa || 'Indonesia',
        jumlahHalaman: Number(info.jumlahHalaman) || prev.jumlahHalaman || 240,
        deskripsiFisik: info.deskripsiFisik || prev.deskripsiFisik,
        sumber: info.sumber || prev.sumber || 'Dana BOS Reguler',
        harga: Number(info.harga) || prev.harga || 75000,
        keterangan: info.keterangan || prev.keterangan,
        coverUrl: hasVerifiedIncomingCover
          ? info.coverUrl
          : hasRealBookCover(prev.coverUrl)
          ? prev.coverUrl
          : '',
        coverSource: hasVerifiedIncomingCover ? String(info.coverSource || 'Terverifikasi') : prev.coverSource,
        infoLocked: true,
        rakId: resolvedRakId,
        lokasiRakManual: resolvedRakObj?.namaRak || info.lokasiRak || prev.lokasiRakManual,
      }));

      if (Array.isArray(info.coverCandidates) && info.coverCandidates.length > 0) {
        setCoverSearchResults(info.coverCandidates);
        setHasSearchedCover(true);
      }

      if (Array.isArray(info.groundingSources)) {
        setFormGroundingSources(info.groundingSources);
      }

      const coverNote = hasVerifiedIncomingCover
        ? ` + Cover Asli (${info.coverSource || 'Terverifikasi'})`
        : ' (Cover asli belum ditemukan, Anda bisa pilih manual)';
      const confNote = info.matchConfidence ? ` [Kecocokan: ${info.matchConfidence}]` : '';
      setSuccessMessage(
        `Info lengkap buku "${info.judul}"${coverNote}${confNote} berhasil dilengkapi! Klik "Simpan & Kunci Buku" untuk menyimpan permanen.`
      );
      setTimeout(() => setSuccessMessage(''), 6000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mencari informasi buku otomatis.');
    } finally {
      setIsSearchingFormInfo(false);
    }
  };

  // Automatic search & immediate save+lock for a single book row (Admin button)
  const handleAutoSearchSingleBookInfo = async (
    targetBook: Buku,
    silent = false,
    skipIfLocked = false
  ): Promise<boolean> => {
    const latestBook = db.getState().buku.find((b) => b.id === targetBook.id) || targetBook;
    if (latestBook.infoLocked) {
      if (skipIfLocked) return false;
      if (!silent) {
        setErrorMessage(
          `Buku "${latestBook.judul}" sudah Terkunci Permanen agar info & covernya tidak hilang/berubah. Buka kunci terlebih dahulu jika ingin memperbarui ulang.`
        );
        setTimeout(() => setErrorMessage(''), 5000);
      }
      return false;
    }

    setSearchingInfoBookId(latestBook.id);
    if (!silent) setErrorMessage('');
    try {
      const currentAuthor = pengarang.find((p) => p.id === latestBook.pengarangId)?.nama || '';
      const currentPublisher = penerbit.find((p) => p.id === latestBook.penerbitId)?.nama || '';

      const res = await fetch('/api/search-book-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judul: latestBook.judul,
          pengarang: currentAuthor !== '-' ? currentAuthor : '',
          penerbit: currentPublisher !== '-' ? currentPublisher : '',
          isbn: latestBook.isbn || '',
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        if (!silent) {
          setErrorMessage(json.error || `Gagal melengkapi informasi buku "${latestBook.judul}".`);
        }
        return false;
      }

      const info = json.data;
      const savedAuthor = db.savePengarang(
        info.pengarang || currentAuthor || 'Penulis SMASA',
        info.asalPengarang || 'Indonesia'
      );
      const savedPublisher = db.savePenerbit(
        info.penerbit || currentPublisher || 'Penerbit SMASA',
        info.kotaPenerbit || 'Jakarta'
      );

      const matchedKat =
        kategori.find((k) => k.nama.toLowerCase().includes(String(info.kategori || '').toLowerCase())) ||
        kategori.find((k) => k.id === latestBook.kategoriId) ||
        kategori[0];
      const matchedSubj =
        subjek.find(
          (s) =>
            s.kodeDdc === info.klasifikasiDdc ||
            s.nama.toLowerCase().includes(String(info.subjek || '').toLowerCase())
        ) ||
        subjek.find((s) => s.id === latestBook.subjekId) ||
        subjek[0];

      // Avoid duplicate ISBN conflict if another book already has that ISBN
      let safeIsbn = latestBook.isbn;
      const candidateIsbn = String(info.isbn || '').trim();
      if (
        candidateIsbn &&
        !db.getState().buku.some((b) => b.id !== latestBook.id && b.isbn.trim() === candidateIsbn)
      ) {
        safeIsbn = candidateIsbn;
      }

      const hasVerifiedIncomingCover = hasRealBookCover(info.coverUrl);
      const nextCoverUrl = hasVerifiedIncomingCover
        ? info.coverUrl
        : hasRealBookCover(latestBook.coverUrl)
        ? latestBook.coverUrl
        : '';
      const nextCoverSource = hasVerifiedIncomingCover
        ? String(info.coverSource || 'Terverifikasi')
        : latestBook.coverSource;

      const updatePayload: Partial<Buku> = {
        judul: info.judul || latestBook.judul,
        subjudul: info.subjudul || latestBook.subjudul || '',
        pengarangId: savedAuthor.id,
        penerbitId: savedPublisher.id,
        tahunTerbit: Number(info.tahunTerbit) || latestBook.tahunTerbit || new Date().getFullYear(),
        edisi: info.edisi || latestBook.edisi || 'Cetakan 1',
        isbn: safeIsbn,
        klasifikasiDdc: info.klasifikasiDdc || latestBook.klasifikasiDdc || '000',
        kategoriId: matchedKat?.id || latestBook.kategoriId,
        subjekId: matchedSubj?.id || latestBook.subjekId,
        bahasa: info.bahasa || latestBook.bahasa || 'Indonesia',
        jumlahHalaman: Number(info.jumlahHalaman) || latestBook.jumlahHalaman || 240,
        deskripsiFisik: info.deskripsiFisik || latestBook.deskripsiFisik || '240 hlm. ; 21 cm',
        sumber: info.sumber || latestBook.sumber || 'Dana BOS Reguler',
        harga: Number(info.harga) || latestBook.harga || 75000,
        keterangan: info.keterangan || latestBook.keterangan || '',
        coverUrl: nextCoverUrl,
        ...(nextCoverSource ? { coverSource: nextCoverSource } : {}),
      };

      const actorName = db.getState().currentUser?.nama || 'Admin Perpustakaan';
      const updatedBook = silent
        ? db.updateBook(latestBook.id, {
            ...updatePayload,
            infoLocked: true,
            infoLockedAt: new Date().toISOString(),
            infoLockedBy: actorName,
          })
        : await db.saveAndLockBook(latestBook.id, updatePayload);

      // Update or create physical exemplar location so rack location is always displayed in catalog
      const resolvedRakId = resolveRakByNameOrDdc(info.lokasiRak, updatedBook.klasifikasiDdc);
      const existingCopies = db.getState().eksemplar.filter((e) => e.bukuId === latestBook.id);
      if (existingCopies.length > 0) {
        existingCopies.forEach((ex) => {
          db.updateExemplar(ex.id, {
            rakId: resolvedRakId,
            tahunPengadaan: updatedBook.tahunTerbit || ex.tahunPengadaan,
            sumberPengadaan: updatedBook.sumber || ex.sumberPengadaan,
            harga: updatedBook.harga || ex.harga,
          });
        });
      } else {
        db.addExemplarsBatch(
          latestBook.id,
          2,
          resolvedRakId,
          updatedBook.tahunTerbit || new Date().getFullYear(),
          updatedBook.sumber || 'Dana BOS Reguler',
          updatedBook.harga || 75000,
          'BAIK'
        );
      }

      if (!silent) {
        await db.pushToServer(true).catch(() => {});
        await db.pushToFirestore(false).catch(() => {});
      }

      if (viewingDetailBook && viewingDetailBook.id === latestBook.id) {
        setViewingDetailBook(db.getState().buku.find((b) => b.id === latestBook.id) || updatedBook);
      }

      if (!silent) {
        const coverInfoText = hasVerifiedIncomingCover
          ? ` & cover asli (${nextCoverSource})`
          : hasRealBookCover(updatedBook.coverUrl)
          ? ' (cover asli dipertahankan)'
          : '';
        setSuccessMessage(
          `Info lengkap buku "${updatedBook.judul}"${coverInfoText} berhasil disimpan & DIKUNCI PERMANEN ke server & cloud!`
        );
        setTimeout(() => setSuccessMessage(''), 6000);
      }
      return true;
    } catch (err: any) {
      if (!silent) {
        setErrorMessage(err.message || 'Gagal mencari informasi buku otomatis.');
      }
      return false;
    } finally {
      setSearchingInfoBookId(null);
    }
  };

  const handleToggleBookLock = async (b: Buku) => {
    setLockingBookId(b.id);
    setErrorMessage('');
    try {
      const nextLocked = !b.infoLocked;
      await db.setBookInfoLocked(b.id, nextLocked);
      setSuccessMessage(
        nextLocked
          ? `Buku "${b.judul}" berhasil DIKUNCI PERMANEN dan disinkronkan ke server & cloud.`
          : `Kunci buku "${b.judul}" dibuka. Data & cover kini dapat diperbarui ulang.`
      );
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mengubah status kunci buku.');
    } finally {
      setLockingBookId(null);
    }
  };

  const handleBulkLockSelectedBooks = async () => {
    if (selectedBookIds.length === 0) return;
    const actorName = db.getState().currentUser?.nama || 'Admin Perpustakaan';
    const now = new Date().toISOString();
    let lockedCount = 0;
    selectedBookIds.forEach((id) => {
      const target = db.getState().buku.find((b) => b.id === id);
      if (target) {
        db.updateBook(id, {
          infoLocked: true,
          infoLockedAt: now,
          infoLockedBy: actorName,
        });
        lockedCount++;
      }
    });
    await db.pushToServer(true).catch(() => {});
    await db.pushToFirestore(false).catch(() => {});
    setSuccessMessage(
      `${lockedCount} buku terpilih berhasil DIKUNCI PERMANEN & disinkronkan online agar info dan cover tidak hilang/tertimpa.`
    );
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  // Bulk automatic book metadata search for selected or all books (Admin)
  const handleBulkAutoSearchBookInfo = async (onlySelected: boolean) => {
    const rawTargets = onlySelected
      ? buku.filter((b) => selectedBookIds.includes(b.id))
      : filteredBuku;

    if (rawTargets.length === 0) {
      setErrorMessage('Tidak ada buku yang dipilih untuk dilengkapi informasinya.');
      return;
    }

    const targets = rawTargets.filter((b) => !b.infoLocked);
    const skippedLocked = rawTargets.length - targets.length;
    if (targets.length === 0) {
      setSuccessMessage(
        `Seluruh ${rawTargets.length} buku sudah Terkunci Permanen & terlindungi dari penimpaan otomatis.`
      );
      setTimeout(() => setSuccessMessage(''), 5000);
      return;
    }

    setIsBulkSearchingInfo(true);
    setBulkInfoProgress({ current: 0, total: targets.length, updated: 0 });
    let updatedCount = 0;

    for (let i = 0; i < targets.length; i++) {
      setBulkInfoProgress({ current: i + 1, total: targets.length, updated: updatedCount });
      const ok = await handleAutoSearchSingleBookInfo(targets[i], true, true);
      if (ok) {
        updatedCount++;
        setBulkInfoProgress({ current: i + 1, total: targets.length, updated: updatedCount });
      }
      // Periodic cloud & server checkpoint every 5 books so progress is never lost
      if ((i + 1) % 5 === 0) {
        await db.pushToServer(true).catch(() => {});
        await db.pushToFirestore(false).catch(() => {});
      }
    }

    await db.pushToServer(true).catch(() => {});
    await db.pushToFirestore(false).catch(() => {});
    setIsBulkSearchingInfo(false);
    const lockedNote = skippedLocked > 0 ? ` (${skippedLocked} buku terkunci dilewati agar aman)` : '';
    setSuccessMessage(
      `Pencarian Info & Cover Asli Selesai! ${updatedCount} dari ${targets.length} buku berhasil dilengkapi, disimpan & DIKUNCI PERMANEN ke cloud${lockedNote}.`
    );
    setTimeout(() => setSuccessMessage(''), 6500);
  };

  const handleSearchGoogleCover = async (
    customQuery?: string,
    bookContext?: { title?: string; author?: string; publisher?: string; isbn?: string; applyToForm?: boolean }
  ) => {
    const titleParam = (bookContext?.title ?? formBook.judul ?? '').trim();
    const authorParam = (bookContext?.author ?? formBook.pengarangManual ?? '').trim();
    const publisherParam = (bookContext?.publisher ?? formBook.penerbitManual ?? '').trim();
    const isbnParam = (bookContext?.isbn ?? formBook.isbn ?? '').trim();
    const queryToUse =
      (customQuery !== undefined ? customQuery : coverSearchQuery).trim() ||
      `${titleParam} ${authorParam}`.trim();

    if (!queryToUse && !isbnParam && !titleParam) {
      setErrorMessage('Masukkan Judul Buku, Pengarang, atau ISBN terlebih dahulu untuk mencari cover asli.');
      return;
    }

    setIsSearchingCover(true);
    setHasSearchedCover(true);
    setErrorMessage('');
    try {
      const params = new URLSearchParams();
      if (queryToUse) params.set('q', queryToUse);
      if (titleParam) params.set('title', titleParam);
      if (authorParam && authorParam !== '-') params.set('author', authorParam);
      if (publisherParam && publisherParam !== '-') params.set('publisher', publisherParam);
      if (isbnParam) params.set('isbn', isbnParam);

      const res = await fetch(`/api/search-book-cover?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json.results) ? json.results : [];
        setCoverSearchResults(items);
        const shouldApplyToForm = bookContext?.applyToForm !== false;
        if (shouldApplyToForm && items.length > 0 && !hasRealBookCover(formBook.coverUrl)) {
          setFormBook((prev) => ({
            ...prev,
            coverUrl: items[0].url,
            coverSource: items[0].source || 'Terverifikasi',
            infoLocked: true,
          }));
        }
      }
    } catch (err) {
      console.error('Failed to search authentic book cover:', err);
    } finally {
      setIsSearchingCover(false);
    }
  };

  const handleAutoFetchCoverForBook = async (b: Buku) => {
    const authorName = pengarang.find((p) => p.id === b.pengarangId)?.nama || '';
    const publisherName = penerbit.find((p) => p.id === b.penerbitId)?.nama || '';
    const q = `${b.judul} ${authorName !== '-' ? authorName : ''}`.trim();
    setIsSearchingCover(true);
    setErrorMessage('');
    try {
      const params = new URLSearchParams({
        q,
        title: b.judul,
        ...(authorName && authorName !== '-' ? { author: authorName } : {}),
        ...(publisherName && publisherName !== '-' ? { publisher: publisherName } : {}),
        ...(b.isbn ? { isbn: b.isbn } : {}),
      });
      const res = await fetch(`/api/search-book-cover?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json.results) ? json.results : [];
        if (items.length > 0) {
          await db.saveAndLockBook(b.id, {
            coverUrl: items[0].url,
            coverSource: items[0].source || 'Terverifikasi',
          });
          setSuccessMessage(
            `Cover asli (${items[0].source || 'Terverifikasi'}) berhasil dipasang & DIKUNCI PERMANEN untuk buku "${b.judul}"!`
          );
          setTimeout(() => setSuccessMessage(''), 5000);
          return items;
        } else {
          setErrorMessage(
            `Cover asli yang benar-benar sesuai untuk "${b.judul}" belum ditemukan di SIBI / Google Books / Open Library / Wikipedia.`
          );
          setTimeout(() => setErrorMessage(''), 4500);
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mencari cover asli.');
    } finally {
      setIsSearchingCover(false);
    }
    return [];
  };

  const handleBulkAutoFetchCovers = async (onlyMissing: boolean, onlySelected = false) => {
    const rawTargets = onlySelected
      ? buku.filter((b) => selectedBookIds.includes(b.id))
      : onlyMissing
      ? buku.filter((b) => !hasRealBookCover(b.coverUrl))
      : buku;

    // Never overwrite books that are already locked AND have a real verified cover
    const targets = rawTargets.filter((b) => !(b.infoLocked && hasRealBookCover(b.coverUrl)));
    const skippedLocked = rawTargets.length - targets.length;

    if (targets.length === 0) {
      setSuccessMessage(
        skippedLocked > 0
          ? `Seluruh ${skippedLocked} buku sudah memiliki cover asli dan Terkunci Permanen.`
          : 'Seluruh buku sudah memiliki cover asli.'
      );
      setTimeout(() => setSuccessMessage(''), 4500);
      return;
    }

    setIsBulkFetchingCovers(true);
    setBulkCoverProgress({ current: 0, total: targets.length, updated: 0 });
    let updatedCount = 0;
    const BATCH_SIZE = 10;
    const actorName = db.getState().currentUser?.nama || 'Admin Perpustakaan';

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const chunk = targets.slice(i, i + BATCH_SIZE);
      setBulkCoverProgress({
        current: Math.min(i + chunk.length, targets.length),
        total: targets.length,
        updated: updatedCount,
      });

      try {
        const res = await fetch('/api/search-book-covers-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: chunk.map((targetBook) => ({
              id: targetBook.id,
              title: targetBook.judul,
              author: pengarang.find((p) => p.id === targetBook.pengarangId)?.nama || '',
              publisher: penerbit.find((p) => p.id === targetBook.penerbitId)?.nama || '',
              isbn: targetBook.isbn || '',
            })),
          }),
        });
        if (res.ok) {
          const json = await res.json();
          const coversMap = json?.covers || {};
          const now = new Date().toISOString();
          for (const targetBook of chunk) {
            const matched = coversMap[targetBook.id];
            if (matched?.url && hasRealBookCover(matched.url)) {
              db.updateBook(targetBook.id, {
                coverUrl: matched.url,
                coverSource: matched.source || 'Terverifikasi',
                infoLocked: true,
                infoLockedAt: now,
                infoLockedBy: actorName,
              });
              updatedCount++;
            }
          }
          setBulkCoverProgress({
            current: Math.min(i + chunk.length, targets.length),
            total: targets.length,
            updated: updatedCount,
          });
        }
      } catch {}

      if (((i / BATCH_SIZE) + 1) % 2 === 0) {
        await db.pushToServer(true).catch(() => {});
        await db.pushToFirestore(false).catch(() => {});
      }
    }

    await db.pushToServer(true).catch(() => {});
    await db.pushToFirestore(false).catch(() => {});
    setIsBulkFetchingCovers(false);
    const lockedNote = skippedLocked > 0 ? ` (${skippedLocked} buku terkunci dilewati agar tetap aman)` : '';
    setSuccessMessage(
      `Pencarian Cover Asli Massal Selesai! Berhasil memasang & MENGUNCI PERMANEN cover asli untuk ${updatedCount} dari ${targets.length} judul buku${lockedNote}.`
    );
    setTimeout(() => setSuccessMessage(''), 6500);
  };

  const handleImportCoversFromPublicPage = async () => {
    setIsBulkFetchingCovers(true);
    setErrorMessage('');
    try {
      const syncRes = await db.syncFromPublishedApp();
      const currentBooks = db.getState().buku;
      const withCover = currentBooks.filter((b) => hasRealBookCover(b.coverUrl)).length;
      setSuccessMessage(
        `Impor Cover dari Halaman Publik berhasil! ${withCover} dari ${currentBooks.length} judul buku telah memiliki cover asli tersimpan (${syncRes.message}).`
      );
      setTimeout(() => setSuccessMessage(''), 6000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mengimpor cover dari halaman publik.');
    } finally {
      setIsBulkFetchingCovers(false);
    }
  };

  const handleSavePermanentCoversForAllBooks = async () => {
    let savedCount = 0;
    buku.forEach((b) => {
      if (b.infoLocked || hasRealBookCover(b.coverUrl)) return;
      if (!b.coverUrl || !b.coverUrl.trim()) {
        const authorName = pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Perpustakaan SMASA';
        const katName = kategori.find((k) => k.id === b.kategoriId)?.nama || 'Koleksi Buku';
        const svgDataUrl = generateDummyCoverDataUrl({
          title: b.judul,
          author: authorName,
          category: katName,
          ddc: b.klasifikasiDdc,
          year: b.tahunTerbit,
        });
        db.updateBook(b.id, { coverUrl: svgDataUrl });
        savedCount++;
      }
    });
    await db.pushToServer(true).catch(() => {});
    await db.pushToFirestore(false).catch(() => {});
    const totalWithReal = db.getState().buku.filter((b) => hasRealBookCover(b.coverUrl)).length;
    setSuccessMessage(
      `Berhasil menyimpan permanen cover buku! (${savedCount} fallback dibuat untuk buku tanpa cover; ${totalWithReal} buku dengan cover asli tetap terlindungi).`
    );
    setTimeout(() => setSuccessMessage(''), 6000);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formBook.judul.trim()) {
      setErrorMessage('Judul buku tidak boleh kosong.');
      return;
    }

    setIsSavingBook(true);
    try {
      const resolvedPengarang = formBook.pengarangManual.trim()
        ? db.savePengarang(formBook.pengarangManual.trim(), formBook.asalPengarang || 'Indonesia')
        : pengarang.find((p) => p.id === formBook.pengarangId) || db.savePengarang('Penulis SMASA', 'Indonesia');

      const resolvedPenerbit = formBook.penerbitManual.trim()
        ? db.savePenerbit(formBook.penerbitManual.trim(), formBook.kotaPenerbit || 'Jakarta')
        : penerbit.find((p) => p.id === formBook.penerbitId) || db.savePenerbit('Penerbit SMASA', 'Jakarta');

      const actorName = db.getState().currentUser?.nama || 'Admin Perpustakaan';
      const now = new Date().toISOString();
      const payloadToSave = {
        isbn: formBook.isbn,
        judul: formBook.judul,
        subjudul: formBook.subjudul,
        pengarangId: resolvedPengarang.id,
        penerbitId: resolvedPenerbit.id,
        tahunTerbit: formBook.tahunTerbit,
        edisi: formBook.edisi || 'Cetakan 1',
        bahasa: formBook.bahasa,
        kategoriId: formBook.kategoriId || kategori[0]?.id || 'KAT-01',
        subjekId: formBook.subjekId || subjek[0]?.id || 'SBJ-01',
        klasifikasiDdc: formBook.klasifikasiDdc,
        deskripsiFisik: formBook.deskripsiFisik,
        jumlahHalaman: formBook.jumlahHalaman,
        coverUrl: formBook.coverUrl,
        ...(formBook.coverSource ? { coverSource: formBook.coverSource } : {}),
        infoLocked: formBook.infoLocked,
        infoLockedAt: formBook.infoLocked ? now : undefined,
        infoLockedBy: formBook.infoLocked ? actorName : undefined,
        sumber: formBook.sumber,
        harga: formBook.harga,
        keterangan: formBook.keterangan,
      };

      const targetRakId = resolveRakByNameOrDdc(formBook.lokasiRakManual, formBook.klasifikasiDdc, formBook.rakId);

      if (editingBook) {
        db.updateBook(editingBook.id, payloadToSave);
        const existingCopies = db.getState().eksemplar.filter((ex) => ex.bukuId === editingBook.id);
        if (existingCopies.length > 0) {
          existingCopies.forEach((ex) => {
            db.updateExemplar(ex.id, {
              rakId: targetRakId,
              tahunPengadaan: formBook.tahunTerbit || ex.tahunPengadaan,
              sumberPengadaan: formBook.sumber || ex.sumberPengadaan,
              harga: formBook.harga || ex.harga,
            });
          });
        } else {
          db.addExemplarsBatch(
            editingBook.id,
            2,
            targetRakId,
            formBook.tahunTerbit || new Date().getFullYear(),
            formBook.sumber || 'Dana BOS Sekolah',
            formBook.harga || 75000,
            'BAIK'
          );
        }
        await db.pushToServer(true).catch(() => {});
        await db.pushToFirestore(false).catch(() => {});
        setSuccessMessage(
          formBook.infoLocked
            ? `Buku "${formBook.judul}" berhasil disimpan, DIKUNCI PERMANEN & disinkronkan ke server & cloud!`
            : `Buku "${formBook.judul}" beserta informasi & lokasi raknya berhasil diperbarui.`
        );
      } else {
        const created = db.saveBook(payloadToSave);
        db.addExemplarsBatch(
          created.id,
          2,
          targetRakId,
          formBook.tahunTerbit || new Date().getFullYear(),
          formBook.sumber || 'Dana BOS Sekolah',
          formBook.harga || 75000,
          'BAIK'
        );
        await db.pushToServer(true).catch(() => {});
        await db.pushToFirestore(false).catch(() => {});
        setSuccessMessage(
          formBook.infoLocked
            ? `Buku "${created.judul}" berhasil disimpan, DIKUNCI PERMANEN & disinkronkan ke server & cloud!`
            : `Buku "${created.judul}" berhasil disimpan beserta eksemplar & lokasi raknya.`
        );
      }
      setIsBookModalOpen(false);
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan buku.');
    } finally {
      setIsSavingBook(false);
    }
  };

  const handleRequestDeleteBook = (b: Buku) => {
    setBookToDelete(b);
  };

  const handleConfirmDeleteBook = () => {
    if (!bookToDelete) return;
    try {
      db.deleteBook(bookToDelete.id);
      setSelectedBookIds((prev) => prev.filter((id) => id !== bookToDelete.id));
      setSuccessMessage(`Buku "${bookToDelete.judul}" dan seluruh eksemplarnya berhasil dihapus.`);
      setBookToDelete(null);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menghapus buku.');
      setBookToDelete(null);
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleRequestDeleteExemplar = (e: Eksemplar) => {
    setExemplarToDelete(e);
  };

  const handleConfirmDeleteExemplar = () => {
    if (!exemplarToDelete) return;
    try {
      db.deleteExemplar(exemplarToDelete.id);
      setSelectedExemplarIds((prev) => prev.filter((id) => id !== exemplarToDelete.id));
      setSuccessMessage(`Eksemplar ${exemplarToDelete.barcode} berhasil dihapus.`);
      setExemplarToDelete(null);
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menghapus eksemplar.');
      setExemplarToDelete(null);
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleOpenBatchExemplar = (b: Buku) => {
    setBatchTargetBuku(b);
    setBatchQty(5);
    setBatchRakId(rak[0]?.id || 'RAK-01');
    setBatchTahun(new Date().getFullYear());
    setBatchSumber('Dana BOS Sekolah');
    setBatchHarga(b.harga || 50000);
    setBatchKondisi('BAIK');
    setIsBatchExemplarOpen(true);
  };

  const handleSaveBatchExemplar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchTargetBuku) return;

    try {
      const created = db.addExemplarsBatch(
        batchTargetBuku.id,
        Number(batchQty),
        batchRakId,
        Number(batchTahun),
        batchSumber,
        Number(batchHarga),
        batchKondisi
      );
      setSuccessMessage(`Berhasil menambahkan ${created.length} eksemplar untuk buku "${batchTargetBuku.judul}".`);
      setIsBatchExemplarOpen(false);
      setActiveTab('eksemplar');
      setSelectedBukuId(batchTargetBuku.id);
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal membuat eksemplar.');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleUpdateExemplarStatus = (id: string, status: StatusEksemplar) => {
    try {
      db.updateExemplar(id, { status });
      setSuccessMessage(`Status eksemplar diperbarui menjadi ${status}.`);
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memperbarui status.');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Notification */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-600 hover:text-emerald-800 font-bold text-xs cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-rose-600 hover:text-rose-800 font-bold text-xs cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Tabs Switcher & Global Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs min-w-0">
          <HorizontalSubmenuBar ariaLabel="Submenu Koleksi & Eksemplar">
            <button
              type="button"
              onClick={() => setActiveTab('buku')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'buku'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Katalog Bibliografi ({buku.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('eksemplar');
                setSelectedBukuId(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'eksemplar'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Copy className="w-4 h-4 shrink-0" />
              <span>Eksemplar Fisik ({eksemplar.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('cover_search');
                if (!coverMenuBookId && buku.length > 0) {
                  setCoverMenuBookId(buku[0].id);
                }
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'cover_search'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>Pencarian Cover Otomatis</span>
            </button>
          </HorizontalSubmenuBar>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tombol Khusus Admin: Pencarian Otomatis Informasi Buku */}
          {buku.length > 0 && (
            <button
              type="button"
              disabled={isBulkSearchingInfo}
              onClick={() => handleBulkAutoSearchBookInfo(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:from-slate-400 disabled:to-slate-500 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
              title="Khusus Admin: Cari & lengkapi otomatis informasi buku (Judul, Pengarang, Penerbit, Tahun Terbit, Cetakan, ISBN, Sumber, Harga, Sinopsis, Lokasi Rak & DDC) agar tampil lengkap saat diklik di katalog"
            >
              <Sparkles className={`w-4 h-4 ${isBulkSearchingInfo ? 'animate-spin' : ''}`} />
              <span>
                {isBulkSearchingInfo
                  ? `Melengkapi Info Buku (${bulkInfoProgress.current}/${bulkInfoProgress.total})...`
                  : 'Lengkapi Info Buku Otomatis'}
              </span>
            </button>
          )}

          {/* Export Dropdown Button */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs">
            <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
              <Download className="w-3.5 h-3.5" />
              <span>Export:</span>
            </span>
            <button
              onClick={() => (activeTab === 'buku' ? handleExportBooks('xlsx', false) : handleExportExemplars('xlsx', false))}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh format Excel .xlsx"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={() => (activeTab === 'buku' ? handleExportBooks('csv', false) : handleExportExemplars('csv', false))}
              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh format CSV"
            >
              <span>CSV</span>
            </button>
          </div>

          {(buku.length > 0 || eksemplar.length > 0) && (
            <button
              onClick={() => {
                const res = db.clearAllCatalogAndExemplars();
                setSelectedBookIds([]);
                setSelectedExemplarIds([]);
                setSelectedBukuId(null);
                setSuccessMessage(
                  `Seluruh data katalog (${res.booksDeleted} judul buku) dan eksemplar (${res.exemplarsDeleted} item fisik) telah berhasil dihapus.`
                );
                setTimeout(() => setSuccessMessage(''), 5000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
              title="Kosongkan seluruh data katalog buku dan eksemplar fisik"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>Kosongkan Katalog & Eksemplar</span>
            </button>
          )}

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Upload / Impor data buku dan eksemplar sekaligus dalam satu pintu (Excel, CSV, Paket Katalog, atau Google Sheets)"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Buku & Eksemplar</span>
          </button>

          <button
            onClick={handleOpenAddBook}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Judul Buku</span>
          </button>
        </div>
      </div>

      {/* Progress Bar Pencarian Informasi Buku Otomatis */}
      {isBulkSearchingInfo && (
        <div className="bg-violet-50 border border-violet-200 p-4 rounded-xl space-y-2 text-xs shadow-xs">
          <div className="flex justify-between font-bold text-violet-900">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600 animate-spin" />
              <span>
                Mencari & Melengkapi Informasi Buku Otomatis (Judul, Pengarang, Penerbit, Tahun, Cetakan, ISBN, Sumber, Harga, Sinopsis & Lokasi Rak)...
              </span>
            </span>
            <span>
              {bulkInfoProgress.current} / {bulkInfoProgress.total} Buku ({bulkInfoProgress.updated} Berhasil Dilengkapi)
            </span>
          </div>
          <div className="w-full h-2.5 bg-violet-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-violet-600 transition-all duration-300"
              style={{
                width: `${
                  bulkInfoProgress.total > 0
                    ? Math.round((bulkInfoProgress.current / bulkInfoProgress.total) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Multi-Select Floating Action Bar (Shown when items are selected) */}
      {activeTab === 'buku' && selectedBookIds.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-blue-900 bg-blue-200/80 px-2 py-0.5 rounded-full text-[11px]">
              {selectedBookIds.length} Buku Dipilih
            </span>
            <span className="text-slate-600 text-[11px]">Aksi massal untuk baris yang dicentang:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBulkSearchingInfo}
              onClick={() => handleBulkAutoSearchBookInfo(true)}
              className="px-2.5 py-1.5 bg-violet-600 hover:bg-violet-700 disabled:bg-slate-400 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
              title="Cari otomatis informasi lengkap (Pengarang, Penerbit, Tahun, Cetakan, ISBN, Sumber, Harga, Sinopsis & Lokasi) untuk buku yang dicentang"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Cari Info Otomatis ({selectedBookIds.length} Buku)</span>
            </button>
            <button
              type="button"
              disabled={isBulkFetchingCovers}
              onClick={() => handleBulkAutoFetchCovers(false, true)}
              className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-400 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
              title="Cari dan pasang cover buku asli secara massal untuk buku yang dicentang"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Cari Cover Asli Massal ({selectedBookIds.length} Buku)</span>
            </button>
            <button
              type="button"
              onClick={handleBulkLockSelectedBooks}
              className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
              title="Kunci permanen info & cover buku terpilih agar tidak hilang atau tertimpa sinkronisasi"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci Permanen ({selectedBookIds.length})</span>
            </button>
            <button
              onClick={() => handleExportBooks('xlsx', true)}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Terpilih (Excel)</span>
            </button>
            <button
              onClick={() => handleExportBooks('csv', true)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-lg flex items-center gap-1"
            >
              <span>Export Terpilih (CSV)</span>
            </button>
            <button
              onClick={() => setIsBulkDeleteBooksModalOpen(true)}
              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus {selectedBookIds.length} Buku</span>
            </button>
            <button
              onClick={() => setSelectedBookIds([])}
              className="text-slate-500 hover:text-slate-800 text-[11px] underline px-1"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {activeTab === 'eksemplar' && selectedExemplarIds.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-emerald-900 bg-emerald-200/80 px-2 py-0.5 rounded-full text-[11px]">
              {selectedExemplarIds.length} Eksemplar Dipilih
            </span>
            <span className="text-slate-600 text-[11px]">Ubah status atau hapus massal:</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkUpdateExemplarsStatus(e.target.value as StatusEksemplar);
                  e.target.value = '';
                }
              }}
              defaultValue=""
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 text-xs font-semibold"
            >
              <option value="" disabled>
                Ubah Status Terpilih...
              </option>
              <option value="TERSEDIA">Set ke: TERSEDIA</option>
              <option value="DIPINJAM">Set ke: DIPINJAM</option>
              <option value="RUSAK">Set ke: RUSAK</option>
              <option value="HILANG">Set ke: HILANG</option>
              <option value="DIPERBAIKI">Set ke: DIPERBAIKI</option>
            </select>

            <button
              onClick={() => handleExportExemplars('xlsx', true)}
              className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            <button
              onClick={() => handleExportExemplars('csv', true)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-lg flex items-center gap-1"
            >
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => setIsBulkDeleteExemplarsModalOpen(true)}
              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus {selectedExemplarIds.length} Eksemplar</span>
            </button>
            <button
              onClick={() => setSelectedExemplarIds([])}
              className="text-slate-500 hover:text-slate-800 text-[11px] underline px-1"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'buku'
                ? 'Cari judul buku, ISBN, atau kode DDC...'
                : 'Cari barcode, nomor induk, atau judul...'
            }
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-blue-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Hapus pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {activeTab === 'buku' && (
          <select
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500"
          >
            <option value="">Semua Kategori</option>
            {kategori.map((k, idx) => (
              <option key={`${k.id}-${idx}`} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        )}

        {activeTab === 'eksemplar' && selectedBukuId && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
            <span>Filter judul aktif</span>
            <button
              onClick={() => setSelectedBukuId(null)}
              className="text-blue-600 hover:text-blue-900 font-bold ml-1"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: DATA BUKU (BIBLIOGRAFI) */}
      {activeTab === 'buku' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-3 w-8 text-center">
                    <input
                      type="checkbox"
                      checked={selectedBookIds.length > 0 && selectedBookIds.length === filteredBuku.length}
                      onChange={handleSelectAllBooks}
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title="Pilih Semua Buku"
                    />
                  </th>
                  <th className="py-3 px-3">Buku & Cover</th>
                  <th className="py-3 px-3">Pengarang & Penerbit</th>
                  <th className="py-3 px-3">Klasifikasi DDC</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Eksemplar</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedBuku.map((b) => {
                  const author = pengarangMap.get(b.pengarangId) || '-';
                  const publisher = penerbitMap.get(b.penerbitId) || '-';
                  const kat = resolveBookKategoriName(b, kategori);
                  const bookExemplars = eksemplarByBukuMap.get(b.id) || [];
                  const availableCount = bookExemplars.filter((e) => e.status === 'TERSEDIA').length;
                  const isChecked = selectedBookIdSet.has(b.id);
                  const isSearchingRowInfo = searchingInfoBookId === b.id;

                  return (
                    <tr key={b.id} className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-blue-50/40' : ''}`}>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelectBook(b.id)}
                          className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <BookCover
                            coverUrl={b.coverUrl}
                            isbn={b.isbn}
                            title={b.judul}
                            author={author}
                            category={kat}
                            ddc={b.klasifikasiDdc}
                            publisher={publisher}
                            year={b.tahunTerbit}
                            size="sm"
                            className="cursor-pointer shadow-xs hover:shadow-md transition-shadow shrink-0"
                            onClick={() => setViewingDetailBook(b)}
                          />
                          <div>
                            <div
                              onClick={() => setViewingDetailBook(b)}
                              className="font-bold text-slate-900 text-xs hover:text-blue-600 cursor-pointer hover:underline"
                              title="Klik untuk melihat cover dan rincian lengkap buku"
                            >
                              {b.judul}
                            </div>
                            {b.subjudul && <div className="text-[11px] text-slate-500 italic">{b.subjudul}</div>}
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>ID: {b.id}</span>
                              <span>•</span>
                              <span>ISBN: {b.isbn || '-'}</span>
                              {b.infoLocked && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-sans font-bold text-[9px] border border-emerald-200"
                                  title={`Terkunci Permanen${b.infoLockedBy ? ` oleh ${b.infoLockedBy}` : ''} — terlindungi dari penimpaan otomatis`}
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Terkunci</span>
                                </span>
                              )}
                              {hasRealBookCover(b.coverUrl) && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-sans font-bold text-[9px] border border-blue-200"
                                  title={b.coverSource ? `Sumber cover asli: ${b.coverSource}` : 'Cover Asli Terverifikasi'}
                                >
                                  <ShieldCheck className="w-2.5 h-2.5" />
                                  <span>Cover Asli</span>
                                </span>
                              )}
                              <span>•</span>
                              <button
                                type="button"
                                onClick={() => setViewingDetailBook(b)}
                                className="text-blue-600 hover:text-blue-800 font-sans font-bold underline cursor-pointer"
                              >
                                Lihat Cover & Detail
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{author}</div>
                        <div className="text-[11px] text-slate-500">
                          {publisher} ({b.tahunTerbit}) {b.edisi ? `• ${b.edisi}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-mono font-bold text-[11px] border border-blue-200">
                          {b.klasifikasiDdc || '000'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {kat}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{bookExemplars.length} total</span>
                          <span className="text-[11px] text-emerald-600 font-semibold">({availableCount} ada)</span>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedBukuId(b.id);
                            setActiveTab('eksemplar');
                          }}
                          className="text-[11px] text-blue-600 hover:underline mt-0.5 flex items-center gap-1"
                        >
                          Lihat eksemplar &rarr;
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isSearchingRowInfo || isBulkSearchingInfo || Boolean(b.infoLocked)}
                            onClick={() => handleAutoSearchSingleBookInfo(b)}
                            className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 transition-colors border ${
                              b.infoLocked
                                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                : 'bg-violet-50 hover:bg-violet-100 disabled:opacity-50 text-violet-700 border-violet-200 cursor-pointer'
                            }`}
                            title={
                              b.infoLocked
                                ? 'Buku sudah Terkunci Permanen. Klik ikon kunci untuk membuka jika ingin mencari ulang.'
                                : 'Cari & lengkapi otomatis info lengkap + cover asli, lalu langsung simpan & kunci permanen'
                            }
                          >
                            <Sparkles className={`w-3 h-3 ${isSearchingRowInfo ? 'animate-spin' : ''}`} />
                            <span>{isSearchingRowInfo ? 'Mencari...' : b.infoLocked ? 'Terkunci' : 'Cari Info'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={lockingBookId === b.id}
                            onClick={() => handleToggleBookLock(b)}
                            className={`p-1.5 rounded cursor-pointer transition-colors ${
                              b.infoLocked
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                                : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title={
                              b.infoLocked
                                ? 'Terkunci Permanen (Klik untuk membuka kunci)'
                                : 'Kunci Permanen data & cover buku ini agar tidak hilang'
                            }
                          >
                            {b.infoLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => setViewingDetailBook(b)}
                            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                            title="Lihat cover & detail lengkap buku"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenBatchExemplar(b)}
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold flex items-center gap-1"
                            title="Tambah batch eksemplar fisik"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+ Eksemplar</span>
                          </button>
                          <button
                            onClick={() => handleOpenEditBook(b)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded"
                            title="Edit data buku"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleRequestDeleteBook(b)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                            title="Hapus buku beserta seluruh eksemplarnya"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredBuku.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      Tidak ada buku yang sesuai dengan pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredBuku.length > KOLEKSI_PAGE_SIZE && (
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Menampilkan{' '}
                <strong className="text-slate-900">
                  {(safeBookPage - 1) * KOLEKSI_PAGE_SIZE + 1}–{Math.min(safeBookPage * KOLEKSI_PAGE_SIZE, filteredBuku.length)}
                </strong>{' '}
                dari <strong className="text-slate-900">{filteredBuku.length}</strong> judul buku
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeBookPage <= 1}
                  onClick={() => setBookPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <span className="px-2.5 py-1 font-mono font-bold text-slate-800">
                  Hal {safeBookPage} / {totalBookPages}
                </span>
                <button
                  type="button"
                  disabled={safeBookPage >= totalBookPages}
                  onClick={() => setBookPage((p) => Math.min(totalBookPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DATA EKSEMPLAR FISIK */}
      {activeTab === 'eksemplar' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-3 w-8 text-center">
                    <input
                      type="checkbox"
                      checked={selectedExemplarIds.length > 0 && selectedExemplarIds.length === filteredEksemplar.length}
                      onChange={handleSelectAllExemplars}
                      className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title="Pilih Semua Eksemplar"
                    />
                  </th>
                  <th className="py-3 px-3">Kode Eksemplar & Nomor Inventaris</th>
                  <th className="py-3 px-3">Judul Buku</th>
                  <th className="py-3 px-3">Lokasi Rak</th>
                  <th className="py-3 px-3">Kondisi</th>
                  <th className="py-3 px-3">Status Pinjam</th>
                  <th className="py-3 px-3 text-right">Aksi & Ubah Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEksemplar.map((e) => {
                  const book = bukuMap.get(e.bukuId);
                  const rakItem = rakMap.get(e.rakId);
                  const isChecked = selectedExemplarIdSet.has(e.id);

                  const statusColor =
                    e.status === 'TERSEDIA'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : e.status === 'DIPINJAM'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <tr key={e.id} className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-emerald-50/40' : ''}`}>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelectExemplar(e.id)}
                          className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div>
                            <div className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1.5">
                              <BarcodeIcon className="w-3.5 h-3.5 text-blue-600" />
                              <span>{e.barcode}</span>
                            </div>
                            <div className="text-[10px] font-mono text-emerald-700 font-semibold">
                              No. Inventaris: {e.barcode}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 line-clamp-1">
                          {book ? book.judul : 'Judul tidak terdaftar'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Pengadaan: {e.tahunPengadaan} • {e.sumberPengadaan}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-800">
                          {rakItem ? rakItem.namaRak : e.rakId}
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {rakItem ? rakItem.lokasi : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {e.kondisi}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusColor}`}>
                          {e.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <select
                            value={e.status}
                            onChange={(ev) => handleUpdateExemplarStatus(e.id, ev.target.value as StatusEksemplar)}
                            className="text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700"
                          >
                            <option value="TERSEDIA">TERSEDIA</option>
                            <option value="DIPINJAM">DIPINJAM</option>
                            <option value="RUSAK">RUSAK</option>
                            <option value="HILANG">HILANG</option>
                            <option value="DIPERBAIKI">DIPERBAIKI</option>
                            <option value="DIKELUARKAN">DIKELUARKAN</option>
                          </select>
                          <button
                            onClick={() => handleRequestDeleteExemplar(e)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                            title="Hapus Eksemplar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredEksemplar.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      Tidak ada eksemplar yang ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredEksemplar.length > KOLEKSI_PAGE_SIZE && (
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Menampilkan{' '}
                <strong className="text-slate-900">
                  {(safeExemplarPage - 1) * KOLEKSI_PAGE_SIZE + 1}–{Math.min(safeExemplarPage * KOLEKSI_PAGE_SIZE, filteredEksemplar.length)}
                </strong>{' '}
                dari <strong className="text-slate-900">{filteredEksemplar.length}</strong> eksemplar
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeExemplarPage <= 1}
                  onClick={() => setExemplarPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <span className="px-2.5 py-1 font-mono font-bold text-slate-800">
                  Hal {safeExemplarPage} / {totalExemplarPages}
                </span>
                <button
                  type="button"
                  disabled={safeExemplarPage >= totalExemplarPages}
                  onClick={() => setExemplarPage((p) => Math.min(totalExemplarPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MENU PENCARIAN COVER OTOMATIS */}
      {activeTab === 'cover_search' && (
        <div className="space-y-4">
          {/* Header & Bulk Auto-Cover Action Card */}
          <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-5 rounded-2xl shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                <Search className="w-3 h-3" />
                <span>Menu Pencarian Cover Buku Otomatis (Google Books & Open Library)</span>
              </div>
              <h3 className="text-base font-extrabold">
                Sinkronisasi & Pencarian Sampul Buku Otomatis dari Google
              </h3>
              <p className="text-xs text-emerald-100/90 max-w-2xl">
                Cari sampul buku secara otomatis berdasarkan Judul, Pengarang, atau ISBN untuk satu buku maupun sekaligus untuk seluruh katalog buku perpustakaan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBulkFetchingCovers}
                onClick={handleImportCoversFromPublicPage}
                className="px-3.5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-600 text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Impor Cover dari Halaman Publik</span>
              </button>
              <button
                type="button"
                disabled={isBulkFetchingCovers}
                onClick={() => handleBulkAutoFetchCovers(true)}
                className="px-3.5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-600 text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
              >
                <RefreshCw className={`w-4 h-4 ${isBulkFetchingCovers ? 'animate-spin' : ''}`} />
                <span>
                  {isBulkFetchingCovers
                    ? `Mencari Cover (${bulkCoverProgress.current}/${bulkCoverProgress.total})...`
                    : `Cari Cover Asli Massal (${buku.filter((b) => !hasRealBookCover(b.coverUrl)).length})`}
                </span>
              </button>
              <button
                type="button"
                disabled={isBulkFetchingCovers}
                onClick={handleSavePermanentCoversForAllBooks}
                className="px-3.5 py-2.5 bg-blue-500 hover:bg-blue-400 disabled:bg-slate-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                title="Simpan cover yang sudah ada secara permanen ke dalam database agar ikut terunduh saat Export/Import"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Permanen Semua Cover ({buku.length})</span>
              </button>
              <button
                type="button"
                disabled={isBulkFetchingCovers}
                onClick={() => handleBulkAutoFetchCovers(false)}
                className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 disabled:bg-slate-700 text-white border border-white/20 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Perbarui Semua Cover Asli</span>
              </button>
            </div>
          </div>

          {isBulkFetchingCovers && (
            <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between font-bold text-emerald-900">
                <span>Memproses Pencarian Cover Buku Asli Secara Massal (Google Books, Open Library & Wikipedia)...</span>
                <span>
                  {bulkCoverProgress.current} / {bulkCoverProgress.total} Buku ({bulkCoverProgress.updated} Cover Asli Ditemukan)
                </span>
              </div>
              <div className="w-full h-2.5 bg-emerald-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${
                      bulkCoverProgress.total > 0
                        ? Math.round((bulkCoverProgress.current / bulkCoverProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Filter & Interactive Cover Picker per Book */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Book List for Cover Management */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col max-h-[620px]">
              <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-slate-800">
                  Pilih Buku Katalog ({filteredBuku.filter((b) => coverMenuFilter === 'all' || !hasRealBookCover(b.coverUrl)).length})
                </span>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setCoverMenuFilter('all')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      coverMenuFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Semua ({buku.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverMenuFilter('no_cover')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      coverMenuFilter === 'no_cover' ? 'bg-amber-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Belum Cover Asli ({buku.filter((b) => !hasRealBookCover(b.coverUrl)).length})
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
                {filteredBuku
                  .filter((b) => (coverMenuFilter === 'no_cover' ? !hasRealBookCover(b.coverUrl) : true))
                  .map((b) => {
                    const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
                    const kat = resolveBookKategoriName(b, kategori);
                    const isSelected = coverMenuBookId === b.id;

                    return (
                      <div
                        key={b.id}
                        onClick={() => {
                          setCoverMenuBookId(b.id);
                          const q = `${b.judul} ${author !== '-' ? author : ''}`.trim();
                          setCoverSearchQuery(q);
                          setCoverSearchResults([]);
                          setHasSearchedCover(false);
                        }}
                        className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/80 border-l-4 border-l-emerald-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <BookCover
                            coverUrl={b.coverUrl}
                            isbn={b.isbn}
                            title={b.judul}
                            author={author}
                            category={kat}
                            ddc={b.klasifikasiDdc}
                            size="sm"
                            className="shrink-0 rounded shadow-2xs"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 truncate">{b.judul}</div>
                            <div className="text-[11px] text-slate-500 truncate">{author}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {hasRealBookCover(b.coverUrl) ? (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-bold">
                                  Cover Asli{b.coverSource ? ` • ${b.coverSource}` : ''}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[9px] font-bold">
                                  Belum Cover Asli
                                </span>
                              )}
                              {b.infoLocked && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-[9px] font-bold">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Terkunci</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setCoverMenuBookId(b.id);
                            const q = `${b.judul} ${author !== '-' ? author : ''}`.trim();
                            setCoverSearchQuery(q);
                            handleAutoFetchCoverForBook(b).then((items) => {
                              if (items && items.length > 0) {
                                setCoverSearchResults(items);
                                setHasSearchedCover(true);
                              }
                            });
                          }}
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold shrink-0 flex items-center gap-1 cursor-pointer shadow-2xs"
                          title="Langsung cari & pasang cover otomatis dari Google"
                        >
                          <Search className="w-3 h-3" />
                          <span>Cari Otomatis</span>
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Right: Google Cover Search Studio for Selected Book */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              {(() => {
                const activeBook = buku.find((b) => b.id === coverMenuBookId) || buku[0];
                if (!activeBook) {
                  return (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      Pilih salah satu buku di sebelah kiri untuk mencari cover otomatis dari Google.
                    </div>
                  );
                }
                const activeAuthor = pengarang.find((p) => p.id === activeBook.pengarangId)?.nama || '-';
                const activePublisher = penerbit.find((p) => p.id === activeBook.penerbitId)?.nama || '-';
                const activeKat = resolveBookKategoriName(activeBook, kategori);

                return (
                  <>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Pencarian Cover Asli Terverifikasi
                          </span>
                          {activeBook.infoLocked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Terkunci Permanen</span>
                            </span>
                          )}
                        </div>
                        <h4 className="font-extrabold text-sm text-slate-900">{activeBook.judul}</h4>
                        <p className="text-xs text-slate-500">
                          Pengarang: <strong>{activeAuthor}</strong> • Penerbit: <strong>{activePublisher}</strong> • ISBN: {activeBook.isbn || '-'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={lockingBookId === activeBook.id}
                          onClick={() => handleToggleBookLock(activeBook)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                            activeBook.infoLocked
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-300'
                          }`}
                        >
                          {activeBook.infoLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          <span>{activeBook.infoLocked ? 'Terkunci' : 'Kunci'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditBook(activeBook)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit Data Buku</span>
                        </button>
                      </div>
                    </div>

                    {/* Current Cover Preview & Direct URL */}
                    <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <BookCover
                        coverUrl={activeBook.coverUrl}
                        isbn={activeBook.isbn}
                        title={activeBook.judul}
                        author={activeAuthor}
                        category={activeKat}
                        ddc={activeBook.klasifikasiDdc}
                        size="lg"
                        className="shrink-0 rounded-xl shadow-md"
                      />
                      <div className="flex-1 w-full space-y-2.5 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            URL Gambar Cover Saat Ini:
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={activeBook.coverUrl || ''}
                              onChange={(e) => {
                                const url = formatDriveCoverUrl(e.target.value);
                                db.updateBook(activeBook.id, {
                                  coverUrl: url,
                                  ...(hasRealBookCover(url) ? { coverSource: 'Manual Admin' } : {}),
                                });
                              }}
                              placeholder="Kosong (Cover Otomatis) — Tempel URL gambar / Link Google Drive atau Cari Cover Asli"
                              className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                            />
                            {activeBook.coverUrl && (
                              <button
                                type="button"
                                onClick={async () => {
                                  db.updateBook(activeBook.id, { coverUrl: '', coverSource: '' });
                                  await db.pushToServer(true).catch(() => {});
                                  await db.pushToFirestore(false).catch(() => {});
                                  setSuccessMessage(`Cover buku "${activeBook.judul}" direset ke Cover Dummy Otomatis.`);
                                  setTimeout(() => setSuccessMessage(''), 3000);
                                }}
                                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-bold text-[11px] shrink-0 cursor-pointer"
                              >
                                Reset Dummy
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Search Bar for Verified Authentic Cover */}
                        <div className="pt-1">
                          <label className="block font-bold text-blue-900 mb-1">
                            Kata Kunci Pencarian Cover Asli (SIBI Kemdikbud, Google Books, Open Library & Wikipedia):
                          </label>
                          <div className="flex flex-wrap sm:flex-nowrap gap-2">
                            <input
                              type="text"
                              value={
                                coverSearchQuery ||
                                `${activeBook.judul} ${activeAuthor !== '-' ? activeAuthor : ''}`.trim()
                              }
                              onChange={(e) => setCoverSearchQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSearchGoogleCover(
                                    coverSearchQuery ||
                                      `${activeBook.judul} ${activeAuthor !== '-' ? activeAuthor : ''}`.trim(),
                                    {
                                      title: activeBook.judul,
                                      author: activeAuthor !== '-' ? activeAuthor : '',
                                      publisher: activePublisher !== '-' ? activePublisher : '',
                                      isbn: activeBook.isbn || '',
                                      applyToForm: false,
                                    }
                                  );
                                }
                              }}
                              placeholder="Ketik judul buku / pengarang / ISBN..."
                              className="flex-1 px-3 py-2 bg-white border border-blue-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                            />
                            <button
                              type="button"
                              disabled={isSearchingCover}
                              onClick={() =>
                                handleSearchGoogleCover(
                                  coverSearchQuery ||
                                    `${activeBook.judul} ${activeAuthor !== '-' ? activeAuthor : ''}`.trim(),
                                  {
                                    title: activeBook.judul,
                                    author: activeAuthor !== '-' ? activeAuthor : '',
                                    publisher: activePublisher !== '-' ? activePublisher : '',
                                    isbn: activeBook.isbn || '',
                                    applyToForm: false,
                                  }
                                )
                              }
                              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                            >
                              <Search className="w-3.5 h-3.5" />
                              <span>{isSearchingCover ? 'Memverifikasi...' : 'Cari Cover Asli'}</span>
                            </button>
                            <a
                              href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                                `cover buku ${activeBook.judul} ${activeAuthor !== '-' ? activeAuthor : ''}`.trim()
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                              <span>Google Images</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Search Results Grid */}
                    {coverSearchResults.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span>
                            Kandidat Cover Asli Terverifikasi ({coverSearchResults.length} ditemukan) — Klik gambar untuk memasang & mengunci permanen:
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-72 overflow-y-auto p-1">
                          {coverSearchResults.map((item, idx) => {
                            const isCurrent = activeBook.coverUrl === item.url;
                            return (
                              <button
                                key={`${item.url}-${idx}`}
                                type="button"
                                onClick={async () => {
                                  await db.saveAndLockBook(activeBook.id, {
                                    coverUrl: item.url,
                                    coverSource: item.source || 'Terverifikasi',
                                  });
                                  setSuccessMessage(
                                    `Cover asli (${item.source || 'Terverifikasi'}) untuk "${activeBook.judul}" berhasil dipasang & DIKUNCI PERMANEN!`
                                  );
                                  setTimeout(() => setSuccessMessage(''), 4500);
                                }}
                                className={`group relative rounded-xl overflow-hidden border-2 p-2 bg-white flex flex-col items-center text-left transition-all cursor-pointer ${
                                  isCurrent
                                    ? 'border-emerald-600 ring-2 ring-emerald-400/50 shadow-md'
                                    : 'border-slate-200 hover:border-blue-500 shadow-2xs'
                                }`}
                              >
                                <img
                                  src={item.url}
                                  alt={item.title}
                                  className="w-full h-36 object-cover rounded-lg"
                                  referrerPolicy="no-referrer"
                                />
                                {typeof item.score === 'number' && (
                                  <span className="absolute top-2 left-2 bg-slate-900/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                                    Cocok {item.score}%
                                  </span>
                                )}
                                <div className="w-full mt-1.5 text-[11px] font-bold text-slate-800 truncate">
                                  {item.title}
                                </div>
                                <div className="w-full text-[10px] text-slate-500 truncate">
                                  {item.author} • {item.source}
                                </div>
                                {isCurrent && (
                                  <span className="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow flex items-center gap-1">
                                    <Check className="w-3 h-3" /> Terkunci
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FORM INPUT BUKU */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">
                  {editingBook ? 'Edit Data Judul Buku' : 'Tambah Bibliografi Buku Baru'}
                </h3>
                <p className="text-[11px] text-blue-300">Perpustakaan SMA Negeri 1 Kudus</p>
              </div>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveBook} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {errorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* FITUR KHUSUS ADMIN: PENCARIAN OTOMATIS INFORMASI BUKU LENGKAP */}
              <div className="p-3.5 bg-gradient-to-r from-violet-900 via-indigo-900 to-blue-900 text-white rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-300/30 text-violet-200 text-[10px] font-bold uppercase tracking-wider">
                    <Sparkles className="w-3 h-3" />
                    <span>Khusus Admin • Pencarian Informasi Buku Otomatis</span>
                  </div>
                  <p className="text-[11px] text-indigo-100 leading-relaxed">
                    Ketik <strong>Judul Buku</strong> atau <strong>Nomor ISBN</strong> di bawah, lalu klik tombol di samping untuk mengisi otomatis Pengarang, Penerbit, Tahun Terbit, Cetakan, ISBN, Sumber, Harga, Sinopsis, DDC & Lokasi Rak.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSearchingFormInfo}
                  onClick={handleAutoSearchFormBookInfo}
                  className="px-3.5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-600 text-slate-950 font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-all"
                >
                  <Sparkles className={`w-4 h-4 ${isSearchingFormInfo ? 'animate-spin' : ''}`} />
                  <span>
                    {isSearchingFormInfo ? 'Mencari Informasi Buku...' : 'Cari Otomatis Informasi Buku'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Judul Buku *</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={formBook.judul}
                      onChange={(e) => setFormBook({ ...formBook, judul: e.target.value })}
                      placeholder="Contoh: Laskar Pelangi / Bumi Manusia / Biologi SMA Kelas XI"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      disabled={isSearchingFormInfo}
                      onClick={handleAutoSearchFormBookInfo}
                      className="px-3 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      title="Cari otomatis informasi lengkap buku dari Judul / ISBN"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isSearchingFormInfo ? 'animate-spin' : ''}`} />
                      <span>{isSearchingFormInfo ? 'Mencari...' : 'Lengkapi Otomatis'}</span>
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Subjudul / Anak Judul</label>
                  <input
                    type="text"
                    value={formBook.subjudul}
                    onChange={(e) => setFormBook({ ...formBook, subjudul: e.target.value })}
                    placeholder="Contoh: Kurikulum Merdeka Revisi"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor ISBN</label>
                  <input
                    type="text"
                    value={formBook.isbn}
                    onChange={(e) => setFormBook({ ...formBook, isbn: e.target.value })}
                    placeholder="978-602-xxx-xxx-x"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Klasifikasi DDC *</label>
                  <div className="flex gap-1.5">
                    <select
                      value={
                        subjek.some((s) => s.kodeDdc === formBook.klasifikasiDdc)
                          ? formBook.klasifikasiDdc
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) {
                          const matchedSubj = subjek.find((s) => s.kodeDdc === e.target.value);
                          setFormBook({
                            ...formBook,
                            klasifikasiDdc: e.target.value,
                            ...(matchedSubj ? { subjekId: matchedSubj.id } : {}),
                          });
                        }
                      }}
                      className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg text-xs bg-slate-50"
                      title="Pilih Kode Klasifikasi DDC"
                    >
                      <option value="">-- Pilih DDC --</option>
                      {subjek.map((s, idx) => (
                        <option key={`${s.id}-${idx}`} value={s.kodeDdc}>
                          {s.kodeDdc} - {s.nama}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={formBook.klasifikasiDdc}
                      onChange={(e) => setFormBook({ ...formBook, klasifikasiDdc: e.target.value })}
                      placeholder="Contoh: 899.221"
                      className="w-1/2 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pengarang <span className="text-[10px] font-normal text-blue-600">(Otomatis / Manual)</span>
                  </label>
                  <input
                    type="text"
                    list="datalist-pengarang-smasa"
                    value={formBook.pengarangManual}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = pengarang.find((p) => p.nama.toLowerCase() === val.trim().toLowerCase());
                      setFormBook({
                        ...formBook,
                        pengarangManual: val,
                        ...(matched ? { pengarangId: matched.id, asalPengarang: matched.asal || formBook.asalPengarang } : {}),
                      });
                    }}
                    placeholder="Nama pengarang buku..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                  />
                  <datalist id="datalist-pengarang-smasa">
                    {pengarang.map((p, idx) => (
                      <option key={`${p.id}-${idx}`} value={p.nama} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Penerbit & Kota Terbit <span className="text-[10px] font-normal text-blue-600">(Otomatis / Manual)</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      list="datalist-penerbit-smasa"
                      value={formBook.penerbitManual}
                      onChange={(e) => {
                        const val = e.target.value;
                        const matched = penerbit.find((p) => p.nama.toLowerCase() === val.trim().toLowerCase());
                        setFormBook({
                          ...formBook,
                          penerbitManual: val,
                          ...(matched ? { penerbitId: matched.id, kotaPenerbit: matched.kota || formBook.kotaPenerbit } : {}),
                        });
                      }}
                      placeholder="Nama penerbit..."
                      className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                    />
                    <input
                      type="text"
                      value={formBook.kotaPenerbit}
                      onChange={(e) => setFormBook({ ...formBook, kotaPenerbit: e.target.value })}
                      placeholder="Kota..."
                      title="Kota Penerbit"
                      className="col-span-1 px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <datalist id="datalist-penerbit-smasa">
                    {penerbit.map((p, idx) => (
                      <option key={`${p.id}-${idx}`} value={p.nama} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Terbit</label>
                  <input
                    type="number"
                    value={formBook.tahunTerbit}
                    onChange={(e) => setFormBook({ ...formBook, tahunTerbit: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cetakan / Edisi</label>
                  <input
                    type="text"
                    value={formBook.edisi}
                    onChange={(e) => setFormBook({ ...formBook, edisi: e.target.value })}
                    placeholder="Contoh: Cetakan ke-1, Edisi Revisi"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kategori Koleksi</label>
                  <select
                    value={formBook.kategoriId}
                    onChange={(e) => setFormBook({ ...formBook, kategoriId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {kategori.map((k, idx) => (
                      <option key={`${k.id}-${idx}`} value={k.id}>
                        {k.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subjek Pustaka</label>
                  <select
                    value={formBook.subjekId}
                    onChange={(e) => {
                      const chosen = subjek.find((s) => s.id === e.target.value);
                      setFormBook({
                        ...formBook,
                        subjekId: e.target.value,
                        ...(chosen ? { klasifikasiDdc: chosen.kodeDdc } : {}),
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {subjek.map((s, idx) => (
                      <option key={`${s.id}-${idx}`} value={s.id}>
                        {s.nama} ({s.kodeDdc})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sumber Perolehan Buku</label>
                  <input
                    type="text"
                    value={formBook.sumber}
                    onChange={(e) => setFormBook({ ...formBook, sumber: e.target.value })}
                    placeholder="Contoh: Dana BOS Sekolah / Hibah Kemdikbud"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Harga Buku / Estimasi (Rp)</label>
                  <input
                    type="number"
                    value={formBook.harga}
                    onChange={(e) => setFormBook({ ...formBook, harga: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-emerald-800"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Deskripsi Fisik & Halaman</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={formBook.deskripsiFisik}
                      onChange={(e) => setFormBook({ ...formBook, deskripsiFisik: e.target.value })}
                      placeholder="xii, 320 hlm. ; 21 cm"
                      className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                    <input
                      type="number"
                      value={formBook.jumlahHalaman}
                      onChange={(e) => setFormBook({ ...formBook, jumlahHalaman: Number(e.target.value) })}
                      placeholder="Hlm"
                      title="Jumlah Halaman"
                      className="col-span-1 px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bahasa</label>
                  <input
                    type="text"
                    value={formBook.bahasa}
                    onChange={(e) => setFormBook({ ...formBook, bahasa: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                {/* Lokasi Rak Buku */}
                <div className="sm:col-span-2 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Lokasi Penempatan Rak Buku (Ditampilkan di Katalog OPAC)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={formBook.rakId}
                      onChange={(e) => {
                        const r = rak.find((item) => item.id === e.target.value);
                        setFormBook({
                          ...formBook,
                          rakId: e.target.value,
                          ...(r ? { lokasiRakManual: r.namaRak } : {}),
                        });
                      }}
                      className="px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-slate-800"
                    >
                      {rak.map((r, idx) => (
                        <option key={`${r.id}-${idx}`} value={r.id}>
                          {r.namaRak} ({r.lokasi})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={formBook.lokasiRakManual || ''}
                      onChange={(e) => setFormBook({ ...formBook, lokasiRakManual: e.target.value })}
                      placeholder="Atau ketik Nama Rak (misal: Rak 05 - Sastra)..."
                      className="px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                {/* Sinopsis / Ringkasan Isi Buku */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sinopsis / Ringkasan Isi Buku & Catatan Bibliografi
                  </label>
                  <textarea
                    rows={3}
                    value={formBook.keterangan}
                    onChange={(e) => setFormBook({ ...formBook, keterangan: e.target.value })}
                    placeholder="Sinopsis atau ringkasan isi buku yang akan ditampilkan ketika buku diklik pada Katalog OPAC..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs leading-relaxed focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block font-semibold text-slate-700">
                      Cover Buku (Pencarian Otomatis Google & Manual)
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isSearchingCover}
                        onClick={() =>
                          handleSearchGoogleCover(
                            `${formBook.judul} ${formBook.pengarangManual}`.trim()
                          )
                        }
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1 shadow-2xs"
                      >
                        <Search className="w-3 h-3" />
                        <span>
                          {isSearchingCover ? 'Mencari di Google...' : 'Cari Cover Otomatis dari Google'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormBook({ ...formBook, coverUrl: '' })}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        ★ Cover Dummy Sesuai Judul
                      </button>
                    </div>
                  </div>

                  {/* Pencarian Cover Google Interaktif */}
                  <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={
                            coverSearchQuery ||
                            `${formBook.judul} ${formBook.pengarangManual}`.trim()
                          }
                          onChange={(e) => setCoverSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSearchGoogleCover(coverSearchQuery);
                            }
                          }}
                          placeholder="Kata kunci pencarian cover Google (Judul / Pengarang / ISBN)..."
                          className="w-full pl-3 pr-8 py-1.5 bg-white border border-blue-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                        />
                        {(coverSearchQuery || formBook.judul || formBook.pengarangManual) && (
                          <button
                            type="button"
                            onClick={() => setCoverSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            title="Hapus kata kunci"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isSearchingCover}
                        onClick={() => handleSearchGoogleCover(coverSearchQuery)}
                        className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSearchingCover ? 'animate-spin' : ''}`} />
                        <span>Cari Cover</span>
                      </button>
                      <a
                        href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                          `cover buku ${formBook.judul} ${formBook.pengarangManual}`.trim()
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shrink-0"
                        title="Buka pencarian Google Images di tab baru"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                        <span>Google Images</span>
                      </a>
                    </div>

                    {coverSearchResults.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-blue-900 font-semibold">
                          <span>
                            Ditemukan {coverSearchResults.length} Cover dari Google — Klik salah satu untuk memilih:
                          </span>
                          <button
                            type="button"
                            onClick={() => setCoverSearchResults([])}
                            className="text-slate-500 hover:text-slate-800 text-[10px] underline cursor-pointer"
                          >
                            Tutup hasil
                          </button>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto p-1">
                          {coverSearchResults.map((item, idx) => {
                            const isSelected = formBook.coverUrl === item.url;
                            return (
                                <button
                                  key={`${item.url}-${idx}`}
                                  type="button"
                                  onClick={() =>
                                    setFormBook({
                                      ...formBook,
                                      coverUrl: item.url,
                                      coverSource: item.source || 'Terverifikasi',
                                      infoLocked: true,
                                    })
                                  }
                                  className={`group relative rounded-lg overflow-hidden border-2 transition-all bg-white flex flex-col items-center p-1 text-left cursor-pointer ${
                                    isSelected
                                      ? 'border-blue-600 ring-2 ring-blue-400/50 shadow-sm'
                                      : 'border-slate-200 hover:border-blue-400'
                                  }`}
                                  title={`${item.title} (${item.author}) - ${item.source}${
                                    typeof item.score === 'number' ? ` • Cocok ${item.score}%` : ''
                                  }`}
                                >
                                  <img
                                    src={item.url}
                                    alt={item.title}
                                    className="w-full h-24 object-cover rounded"
                                    referrerPolicy="no-referrer"
                                    onError={(ev) => {
                                      (ev.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                  {typeof item.score === 'number' && (
                                    <span className="absolute top-1 left-1 bg-slate-900/80 text-white text-[8px] font-bold px-1 py-0.5 rounded">
                                      {item.score}%
                                    </span>
                                  )}
                                  <div className="w-full mt-1 text-[9px] font-semibold text-slate-700 truncate">
                                    {item.title}
                                  </div>
                                  <div className="w-full text-[8px] text-slate-400 truncate">
                                    {item.source}
                                  </div>
                                  {isSelected && (
                                    <span className="absolute top-1 right-1 bg-blue-600 text-white rounded-full p-0.5 shadow">
                                      <Check className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {hasSearchedCover && !isSearchingCover && coverSearchResults.length === 0 && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        Cover asli yang sesuai belum ditemukan otomatis untuk kata kunci tersebut. Anda dapat mencoba kata kunci lain, klik tombol <strong>Google Images</strong> di samping untuk menyalin alamat gambar, atau gunakan Cover Dummy Otomatis.
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <BookCover
                      coverUrl={formBook.coverUrl}
                      title={formBook.judul || 'Pratinjau Judul Buku'}
                      author={
                        formBook.pengarangManual.trim() ||
                        pengarang.find((p) => p.id === formBook.pengarangId)?.nama ||
                        'Nama Pengarang'
                      }
                      category={
                        formBook.kategoriManual.trim() ||
                        kategori.find((k) => k.id === formBook.kategoriId)?.nama ||
                        'Kategori'
                      }
                      ddc={formBook.klasifikasiDdc}
                      size="md"
                      className="shrink-0 rounded-lg shadow-md"
                    />
                    <div className="flex-1 w-full space-y-1.5">
                      <p className="text-[11px] text-slate-600 font-medium">
                        Klik tombol <strong>Cari Cover Otomatis dari Google</strong> di atas untuk mencari sampul buku asli terverifikasi, atau tempelkan URL gambar cover secara manual di bawah ini:
                      </p>
                      <input
                        type="text"
                        value={formBook.coverUrl}
                        onChange={(e) => {
                          const url = formatDriveCoverUrl(e.target.value);
                          setFormBook({
                            ...formBook,
                            coverUrl: url,
                            ...(hasRealBookCover(url) ? { coverSource: 'Manual Admin' } : { coverSource: '' }),
                          });
                        }}
                        placeholder="Tempel URL gambar / Link Google Drive (https://drive.google.com/...) atau Cari Otomatis"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Kunci Permanen Info & Cover */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formBook.infoLocked}
                  onChange={(e) => setFormBook({ ...formBook, infoLocked: e.target.checked })}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <div className="space-y-0.5">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Simpan & Kunci Permanen (Lindungi Info & Cover Asli agar Tidak Hilang)</span>
                  </div>
                  <p className="text-[11px] text-emerald-800/90 leading-relaxed">
                    Data bibliografi dan cover asli buku ini akan langsung disinkronkan ke server & cloud serta dikunci agar tidak tertimpa pencarian massal maupun sinkronisasi ulang.
                  </p>
                </div>
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingBook}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {formBook.infoLocked && <Lock className="w-3.5 h-3.5" />}
                  <span>
                    {isSavingBook
                      ? 'Menyimpan & Sinkronisasi...'
                      : formBook.infoLocked
                      ? 'Simpan & Kunci Permanen'
                      : 'Simpan Buku'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BATCH EKSEMPLAR GENERATOR */}
      {isBatchExemplarOpen && batchTargetBuku && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-emerald-800 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">Tambah Eksemplar Fisik Sekaligus</h3>
                <p className="text-[11px] text-emerald-200 truncate max-w-[320px]">
                  {batchTargetBuku.judul}
                </p>
              </div>
              <button
                onClick={() => setIsBatchExemplarOpen(false)}
                className="text-emerald-200 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveBatchExemplar} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Eksemplar yang Dibuat (Batch) *
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={batchQty}
                  onChange={(e) => setBatchQty(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-emerald-800 focus:ring-1 focus:ring-emerald-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Sistem akan mengenerate Kode Eksemplar (Barcode) & Nomor Inventaris yang sama secara otomatis dan berurutan.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lokasi Rak Penempatan</label>
                  <select
                    value={batchRakId}
                    onChange={(e) => setBatchRakId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    {rak.map((r, idx) => (
                      <option key={`${r.id}-${idx}`} value={r.id}>
                        {r.namaRak} ({r.lokasi})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Pengadaan</label>
                  <input
                    type="number"
                    value={batchTahun}
                    onChange={(e) => setBatchTahun(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sumber Pengadaan</label>
                  <input
                    type="text"
                    value={batchSumber}
                    onChange={(e) => setBatchSumber(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kondisi Fisik</label>
                  <select
                    value={batchKondisi}
                    onChange={(e) => setBatchKondisi(e.target.value as KondisiBuku)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    <option value="BAIK">BAIK</option>
                    <option value="RUSAK RINGAN">RUSAK RINGAN</option>
                    <option value="RUSAK BERAT">RUSAK BERAT</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-[11px] text-emerald-900 leading-relaxed">
                <strong>Simulasi Generator:</strong> Sistem akan membuat {batchQty} eksemplar baru dengan status{' '}
                <span className="font-bold text-emerald-700">TERSEDIA</span> dan siap dicetak label & barcodenya.
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBatchExemplarOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs"
                >
                  Generate {batchQty} Eksemplar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Buku Modal */}
      {isImportModalOpen && (
        <ImportBukuModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* Sync Katalog Modal */}
      {isSyncModalOpen && (
        <SyncKatalogModal
          isOpen={isSyncModalOpen}
          onClose={() => setIsSyncModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 6000);
          }}
        />
      )}

      {/* Book Detail & Cover Modal */}
      <BookDetailModal
        book={viewingDetailBook}
        isOpen={Boolean(viewingDetailBook)}
        onClose={() => setViewingDetailBook(null)}
        dbState={dbState}
        onEditBook={(bookToEdit) => handleOpenEditBook(bookToEdit)}
        onNavigateToBarcode={(barcode) => {
          if (onNavigateToBarcode) onNavigateToBarcode(barcode);
        }}
      />

      {/* CONFIRM DELETE SINGLE BOOK MODAL */}
      <ConfirmModal
        isOpen={Boolean(bookToDelete)}
        title="Konfirmasi Hapus Buku"
        isDanger={true}
        confirmText="Ya, Hapus Buku Ini"
        onClose={() => setBookToDelete(null)}
        onConfirm={handleConfirmDeleteBook}
        message={
          bookToDelete ? (
            <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
              <p className="font-semibold text-slate-800 text-xs">
                {bookToDelete.judul}
              </p>
              <div className="text-[11px] text-slate-600 space-y-1">
                <div>ISBN: {bookToDelete.isbn || '-'}</div>
                <div>
                  Jumlah Eksemplar Terdaftar:{' '}
                  <strong className="text-rose-600">
                    {eksemplar.filter((e) => e.bukuId === bookToDelete.id).length} eksemplar
                  </strong>{' '}
                  (seluruh eksemplar fisik buku ini akan otomatis ikut terhapus).
                </div>
                <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] mt-1 border border-amber-200">
                  ⚠️ Catatan: Buku tidak dapat dihapus jika terdapat eksemplar yang berstatus <strong>DIPINJAM</strong>.
                </div>
              </div>
            </div>
          ) : ''
        }
      />

      {/* CONFIRM BULK DELETE BOOKS MODAL */}
      <ConfirmModal
        isOpen={isBulkDeleteBooksModalOpen}
        title="Hapus Massal Judul Buku"
        isDanger={true}
        confirmText={`Hapus ${selectedBookIds.length} Buku`}
        onClose={() => setIsBulkDeleteBooksModalOpen(false)}
        onConfirm={handleConfirmBulkDeleteBooks}
        message={
          <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-700">
              Apakah Anda yakin ingin menghapus <strong>{selectedBookIds.length}</strong> judul buku terpilih beserta seluruh eksemplar fisiknya?
            </p>
            <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
              ℹ️ Catatan: Buku yang masih memiliki eksemplar sedang <strong>DIPINJAM</strong> tidak akan dihapus demi menjaga keutuhan riwayat transaksi.
            </div>
          </div>
        }
      />

      {/* CONFIRM DELETE SINGLE EXEMPLAR MODAL */}
      <ConfirmModal
        isOpen={Boolean(exemplarToDelete)}
        title="Konfirmasi Hapus Eksemplar"
        isDanger={true}
        confirmText="Ya, Hapus Eksemplar"
        onClose={() => setExemplarToDelete(null)}
        onConfirm={handleConfirmDeleteExemplar}
        message={
          exemplarToDelete ? (
            <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Barcode:</span>{' '}
                  <strong className="font-mono text-blue-900">{exemplarToDelete.barcode}</strong>
                </div>
                <div>
                  <span className="text-slate-500">No. Induk:</span>{' '}
                  <span className="font-mono font-semibold">{exemplarToDelete.nomorInduk}</span>
                </div>
                <div>
                  <span className="text-slate-500">Judul Buku:</span>{' '}
                  <span className="font-semibold text-slate-800">
                    {buku.find((b) => b.id === exemplarToDelete.bukuId)?.judul || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Status:</span>{' '}
                  <span className="font-bold text-slate-800">{exemplarToDelete.status}</span>
                </div>
              </div>
              {exemplarToDelete.status === 'DIPINJAM' && (
                <div className="text-rose-700 bg-rose-50 p-1.5 rounded text-[10px] border border-rose-200 font-semibold">
                  ⛔ Eksemplar ini sedang berstatus DIPINJAM dan tidak dapat dihapus sebelum dikembalikan.
                </div>
              )}
            </div>
          ) : ''
        }
      />

      {/* CONFIRM BULK DELETE EXEMPLARS MODAL */}
      <ConfirmModal
        isOpen={isBulkDeleteExemplarsModalOpen}
        title="Hapus Massal Eksemplar Fisik"
        isDanger={true}
        confirmText={`Hapus ${selectedExemplarIds.length} Eksemplar`}
        onClose={() => setIsBulkDeleteExemplarsModalOpen(false)}
        onConfirm={handleConfirmBulkDeleteExemplars}
        message={
          <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-700">
              Apakah Anda yakin ingin menghapus <strong>{selectedExemplarIds.length}</strong> eksemplar fisik yang telah dipilih?
            </p>
            <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
              ℹ️ Catatan: Eksemplar yang berstatus <strong>DIPINJAM</strong> tidak akan dihapus.
            </div>
          </div>
        }
      />
    </div>
  );
};
