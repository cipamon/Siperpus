import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowLeftRight,
  BookDown,
  BookUp,
  RotateCw,
  Coins,
  Search,
  Barcode as BarcodeIcon,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Trash2,
  Plus,
  Receipt,
  Clock,
  Check,
  FileSpreadsheet,
  Download,
  X,
  Users,
  BookOpen,
  Tag,
  Filter,
  CalendarClock,
  Ban,
  ShieldCheck,
  Edit3,
  MessageCircle,
  Camera,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota, Buku, Denda, Eksemplar, KondisiBuku, Peminjaman, PeminjamanItem, Pengembalian, ReservasiBuku, StatusReservasiBuku } from '../types';
import { BuktiPeminjamanSlip, BuktiPengembalianSlip, BuktiPembayaranDendaSlip } from '../components/CetakBukti';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import {
  executeReliablePrint,
  downloadLoanReceiptPng,
  downloadReturnReceiptPng,
  downloadFineReceiptPng,
  printLoanReceiptIdentical,
  printReturnReceiptIdentical,
  printFineReceiptIdentical,
} from '../utils/printAndDownload';
import { voiceNotifier } from '../utils/voiceNotifier';
import { MemberPhoto } from '../components/MemberPhoto';
import { CameraBarcodeScannerModal } from '../components/CameraBarcodeScannerModal';
import { OverdueWhatsAppCenter } from '../components/OverdueWhatsAppCenter';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';

interface SirkulasiViewProps {
  dbState: DatabaseState;
}

export const SirkulasiView: React.FC<SirkulasiViewProps> = ({ dbState }) => {
  const { peminjaman, pengembalian, denda, anggota, buku, eksemplar, pengarang, kategori, rak, settings, currentUser } = dbState;
  const reservasiBuku: ReservasiBuku[] = dbState.reservasiBuku || [];
  const isAdminOrPetugas = currentUser?.role === 'ADMIN' || currentUser?.role === 'PETUGAS';

  const [activeTab, setActiveTab] = useState<'pinjam' | 'kembali' | 'perpanjang' | 'denda' | 'reservasi' | 'pengingat_wa' | 'kelola_koreksi'>('pinjam');
  const [isSubmenuCollapsed, setIsSubmenuCollapsed] = useState(false);
  const [cameraScanTarget, setCameraScanTarget] = useState<null | 'member' | 'book_loan' | 'book_return'>(null);
  const [reservasiSearch, setReservasiSearch] = useState('');
  const [reservasiStatusFilter, setReservasiStatusFilter] = useState<'ALL' | StatusReservasiBuku>('ALL');

  const overdueBorrowerCount = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const ids = new Set<string>();
    peminjaman.forEach((p) => {
      const hasOverdue = (p.items || []).some(
        (it) =>
          (it.status === 'DIPINJAM' || it.status === 'TERLAMBAT') &&
          (it.tanggalJatuhTempo || p.tanggalJatuhTempo) < todayStr
      );
      if (hasOverdue) ids.add(p.anggotaId || p.nomorAnggota || p.namaAnggota);
    });
    return ids.size;
  }, [peminjaman]);

  const buildWhatsAppUrl = (phone: string | undefined, message: string): string => {
    const raw = (phone || '').replace(/[^0-9]/g, '');
    const formatted = raw.startsWith('0')
      ? `62${raw.slice(1)}`
      : raw.startsWith('62')
      ? raw
      : raw
      ? `62${raw}`
      : '';
    return `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`;
  };

  // Notification states
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Two-Way GAS Sirkulasi Sync states
  const [isGasSyncing, setIsGasSyncing] = useState(false);
  const [gasSyncNotice, setGasSyncNotice] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
    time?: string;
  } | null>(null);

  useEffect(() => {
    db.pullFromServer(false).catch(() => {});
    if (settings.sirkulasiGasUrl && settings.sirkulasiGasAutoSync !== false) {
      db.pullSirkulasiFromGas({ force: false }).catch(() => {});
    }
  }, [activeTab, settings.sirkulasiGasUrl, settings.sirkulasiGasAutoSync]);

  const handleBidirectionalGasSync = async () => {
    setIsGasSyncing(true);
    setGasSyncNotice(null);
    try {
      const res = await db.syncSirkulasiGasBidirectional({ includeMaster: true });
      setGasSyncNotice({
        type: !res.ok ? 'error' : res.webhookRecommended ? 'info' : 'success',
        message: res.message,
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      });
    } finally {
      setIsGasSyncing(false);
    }
  };

  const handlePullGasOnly = async () => {
    setIsGasSyncing(true);
    setGasSyncNotice(null);
    try {
      const res = await db.pullSirkulasiFromGas({ force: true });
      setGasSyncNotice({
        type: !res.ok ? 'error' : res.webhookRecommended ? 'info' : 'success',
        message: res.message,
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      });
    } finally {
      setIsGasSyncing(false);
    }
  };

  useEffect(() => {
    if (errorMsg) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Sirkulasi',
        message: errorMsg,
      });
    }
  }, [errorMsg]);

  // Print slip states
  const [printedLoan, setPrintedLoan] = useState<Peminjaman | null>(null);
  const [printedReturn, setPrintedReturn] = useState<Pengembalian | null>(null);
  const [printedFine, setPrintedFine] = useState<Denda | null>(null);

  // Export handlers
  const handleExportLoans = (type: 'xlsx' | 'csv') => {
    const headers = ['No. Peminjaman', 'Tgl Pinjam', 'Jatuh Tempo', 'Peminjam', 'Kelas', 'Barcode', 'Judul Buku', 'Perpanjangan', 'Status'];
    const data: any[][] = [];
    peminjaman.forEach((loan) => {
      loan.items.forEach((item) => {
        data.push([
          loan.nomorPeminjaman,
          item.tanggalPinjam,
          item.tanggalJatuhTempo,
          loan.namaAnggota,
          loan.kelas || '-',
          item.barcode,
          item.judul,
          `${item.jumlahPerpanjangan}x`,
          item.status,
        ]);
      });
    });

    const filename = `Data_Sirkulasi_Pinjam_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Peminjaman', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleExportReturns = (type: 'xlsx' | 'csv') => {
    const headers = ['No. Pengembalian', 'Tgl Kembali', 'No. Peminjaman', 'Peminjam', 'Barcode', 'Judul Buku', 'Kondisi Buku', 'Terlambat (Hari)', 'Total Denda', 'Petugas'];
    const data = pengembalian.map((ret) => [
      ret.nomorPengembalian,
      ret.tanggalKembali,
      ret.peminjamanId,
      ret.namaAnggota,
      ret.barcode,
      ret.judulBuku,
      ret.kondisiBuku,
      ret.keterlambatanHari,
      ret.totalDenda,
      ret.petugasNama,
    ]);

    const filename = `Data_Sirkulasi_Pengembalian_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Pengembalian', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleExportFines = (type: 'xlsx' | 'csv') => {
    const headers = ['No. Denda', 'Tgl Denda', 'Peminjam', 'Jenis Denda', 'Hari Terlambat', 'Besar Denda', 'Dibayar', 'Sisa Denda', 'Status', 'Tgl Bayar'];
    const data = denda.map((d) => [
      d.nomorDenda,
      d.tanggalDenda,
      d.namaAnggota,
      d.jenisDenda,
      d.jumlahHari,
      d.besarDenda,
      d.dendaDibayar,
      d.sisaDenda,
      d.status,
      d.tanggalBayar || '-',
    ]);

    const filename = `Data_Denda_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Denda', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  // -------------------------------------------------------------
  // TAB 1: PEMINJAMAN STATE
  // -------------------------------------------------------------
  const [memberInput, setMemberInput] = useState('');
  const [memberClassFilter, setMemberClassFilter] = useState<string>('ALL');
  const [showMemberDropdown, setShowMemberDropdown] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Anggota | null>(null);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [bookCategoryFilter, setBookCategoryFilter] = useState<string>('ALL');
  const [showBookDropdown, setShowBookDropdown] = useState(false);

  const [loanCart, setLoanCart] = useState<Eksemplar[]>([]);
  const [loanDurationDays, setLoanDurationDays] = useState(settings.lamaPeminjamanHari || 7);
  const [loanNote, setLoanNote] = useState('');

  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  // Unique classes for quick filter
  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    anggota.forEach((a) => {
      const normalized = normalizeKelasUnitOption(a.kelas, a.jenisAnggota);
      if (normalized) set.add(normalized);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' }));
  }, [anggota]);

  // Filtered member suggestions for instant fast search
  const filteredMembers = useMemo(() => {
    const q = memberInput.trim().toLowerCase();
    const qCompact = q.replace(/[\s\-_./]+/g, '');
    let hasClassMatch = memberClassFilter !== 'ALL';
    const matched = anggota.filter((a) => {
      const classFields = [a.kelas, a.rombel, a.rombelSaatIni]
        .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== '-'))
        .map((v) => v.trim().toLowerCase());
      if (memberClassFilter !== 'ALL') {
        if (memberClassFilter === 'GURU_TENDIK') {
          if (a.jenisAnggota !== 'Guru' && a.jenisAnggota !== 'Tenaga Kependidikan') return false;
        } else {
          if (!matchesKelasUnitOption(memberClassFilter, a.kelas, a.jenisAnggota, [a.rombel, a.rombelSaatIni])) {
            return false;
          }
        }
      }
      if (!q) return true;
      const byClass = classFields.some(
        (c) => c.includes(q) || (qCompact.length >= 2 && c.replace(/[\s\-_./]+/g, '').includes(qCompact))
      );
      if (byClass) hasClassMatch = true;
      return (
        a.nama.toLowerCase().includes(q) ||
        a.nomorAnggota.toLowerCase().includes(q) ||
        (a.nisNip && a.nisNip.toLowerCase().includes(q)) ||
        (a.nisn && a.nisn.toLowerCase().includes(q)) ||
        byClass
      );
    });
    return hasClassMatch ? matched : matched.slice(0, 12);
  }, [anggota, memberInput, memberClassFilter]);

  const handleSelectMemberDirect = (m: Anggota) => {
    setSelectedMember(m);
    setMemberInput(`${m.nomorAnggota} - ${m.nama}`);
    setShowMemberDropdown(false);
    setErrorMsg('');
    setTimeout(() => barcodeInputRef.current?.focus(), 100);
  };

  // Auto search member when typing/scanning barcode
  const handleLookupMember = (val: string) => {
    setMemberInput(val);
    setShowMemberDropdown(true);
    const trimmed = val.trim();
    if (!trimmed) {
      setSelectedMember(null);
      return;
    }
    // Exact QR Code / barcode / ID / NIS / NIP match immediately selects member
    const extracted = trimmed.startsWith('SMASA-KTA|')
      ? trimmed.split('|')[1] || trimmed
      : trimmed;
    const cleanTrimmed = extracted.toLowerCase();
    const cleanNoSpace = cleanTrimmed.replace(/\s+/g, '');
    const exactMatch = anggota.find(
      (a) =>
        a.nomorAnggota.toLowerCase() === cleanTrimmed ||
        a.nisNip.toLowerCase() === cleanTrimmed ||
        (a.nisNip && a.nisNip.replace(/\s+/g, '').toLowerCase() === cleanNoSpace) ||
        (a.nisn && a.nisn.toLowerCase() === cleanTrimmed) ||
        a.id.toLowerCase() === cleanTrimmed
    );
    if (exactMatch) {
      setSelectedMember(exactMatch);
      setShowMemberDropdown(false);
      setErrorMsg('');
      setTimeout(() => barcodeInputRef.current?.focus(), 120);
    }
  };

  // Helper to add a specific exemplar directly to cart
  const addExemplarToCartDirect = (ex: Eksemplar) => {
    setErrorMsg('');

    if (!selectedMember) {
      setErrorMsg('Pilih / cari anggota peminjam terlebih dahulu pada Langkah 1 sebelum memilih buku.');
      return;
    }

    if (selectedMember.status !== 'AKTIF') {
      setErrorMsg(`Anggota ${selectedMember.nama} berstatus ${selectedMember.status}. Tidak dapat meminjam buku.`);
      return;
    }

    if (loanCart.some((item) => item.id === ex.id || item.barcode === ex.barcode)) {
      setErrorMsg(`Eksemplar ${ex.barcode} sudah ada di keranjang pinjam.`);
      return;
    }

    if (ex.status !== 'TERSEDIA') {
      setErrorMsg(`Buku "${ex.barcode}" sedang tidak tersedia (status: ${ex.status}).`);
      return;
    }

    const currentActiveLoans = peminjaman
      .filter((p) => p.anggotaId === selectedMember.id && p.status === 'AKTIF')
      .reduce((sum, p) => sum + p.items.filter((i) => i.status === 'DIPINJAM').length, 0);

    const maxLimit = settings.maksimalBukuPinjam || 3;
    if (currentActiveLoans + loanCart.length + 1 > maxLimit) {
      setErrorMsg(
        `Batas maksimal pinjam adalah ${maxLimit} buku. Anggota sudah memiliki ${currentActiveLoans} buku aktif dan ${loanCart.length} di keranjang.`
      );
      return;
    }

    setLoanCart((prev) => [...prev, ex]);
    setBarcodeInput('');
    setBookSearchQuery('');
    setShowBookDropdown(false);
  };

  // Add exemplar to cart via barcode form or search query
  const handleAddBarcodeToCart = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    const code = barcodeInput.trim();
    if (!code) return;

    const exExact = eksemplar.find(
      (item) =>
        item.barcode.toLowerCase() === code.toLowerCase() ||
        item.id.toLowerCase() === code.toLowerCase() ||
        item.nomorInduk.toLowerCase() === code.toLowerCase()
    );

    if (exExact) {
      addExemplarToCartDirect(exExact);
      return;
    }

    // If user typed a book title or ISBN in the barcode box, find first available exemplar of matching book
    const matchedBook = buku.find(
      (b) =>
        b.isbn.toLowerCase() === code.toLowerCase() ||
        b.judul.toLowerCase().includes(code.toLowerCase())
    );
    if (matchedBook) {
      const availEx = eksemplar.find(
        (item) =>
          item.bukuId === matchedBook.id &&
          item.status === 'TERSEDIA' &&
          !loanCart.some((c) => c.id === item.id)
      );
      if (availEx) {
        addExemplarToCartDirect(availEx);
        return;
      } else {
        setErrorMsg(`Buku "${matchedBook.judul}" ditemukan, namun seluruh eksemplarnya sedang dipinjam/tidak tersedia.`);
        return;
      }
    }

    setErrorMsg(`Eksemplar atau buku dengan kode/judul "${code}" tidak ditemukan.`);
  };

  // Filtered books & exemplars for instant interactive search
  const searchableBookCatalog = useMemo(() => {
    const q = (bookSearchQuery || barcodeInput).trim().toLowerCase();
    return buku
      .filter((b) => {
        if (bookCategoryFilter !== 'ALL' && b.kategoriId !== bookCategoryFilter) return false;
        if (!q) return true;
        const author = pengarang.find((p) => p.id === b.pengarangId)?.nama.toLowerCase() || '';
        const bookExemplars = eksemplar.filter((e) => e.bukuId === b.id);
        const hasBarcodeMatch = bookExemplars.some(
          (e) => e.barcode.toLowerCase().includes(q) || e.nomorInduk.toLowerCase().includes(q)
        );
        return (
          b.judul.toLowerCase().includes(q) ||
          (b.subjudul && b.subjudul.toLowerCase().includes(q)) ||
          b.isbn.toLowerCase().includes(q) ||
          b.klasifikasiDdc.toLowerCase().includes(q) ||
          author.includes(q) ||
          hasBarcodeMatch
        );
      })
      .slice(0, 12)
      .map((b) => {
        const authorName = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
        const catName = kategori.find((k) => k.id === b.kategoriId)?.nama || '-';
        const allCopies = eksemplar.filter((e) => e.bukuId === b.id);
        const availableCopies = allCopies.filter(
          (e) => e.status === 'TERSEDIA' && !loanCart.some((c) => c.id === e.id)
        );
        return {
          book: b,
          authorName,
          catName,
          allCopies,
          availableCopies,
        };
      });
  }, [buku, eksemplar, pengarang, kategori, bookSearchQuery, barcodeInput, bookCategoryFilter, loanCart]);

  const handleRemoveFromCart = (barcode: string) => {
    setLoanCart(loanCart.filter((item) => item.barcode !== barcode));
  };

  const handleProcessLoan = () => {
    if (!selectedMember) return;
    if (loanCart.length === 0) {
      setErrorMsg('Keranjang buku masih kosong.');
      return;
    }

    try {
      const barcodes = loanCart.map((item) => item.barcode);
      const newLoan = db.createLoan(selectedMember.id, barcodes, loanDurationDays, loanNote);
      setSuccessMsg(`Transaksi peminjaman ${newLoan.nomorPeminjaman} berhasil disimpan.`);
      setPrintedLoan(newLoan);

      // Reset form
      setLoanCart([]);
      setBarcodeInput('');
      setBookSearchQuery('');
      setLoanNote('');
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memproses peminjaman.');
    }
  };

  // -------------------------------------------------------------
  // TAB 2: PENGEMBALIAN STATE
  // -------------------------------------------------------------
  const [returnBarcode, setReturnBarcode] = useState('');
  const [returnSearchQuery, setReturnSearchQuery] = useState('');
  const [returnClassFilter, setReturnClassFilter] = useState<string>('ALL');
  const [returnStatusFilter, setReturnStatusFilter] = useState<'ALL' | 'OVERDUE' | 'ONTIME'>('ALL');
  const [returnCondition, setReturnCondition] = useState<KondisiBuku>('BAIK');
  const [customDamageFine, setCustomDamageFine] = useState(0);
  const [returnNote, setReturnNote] = useState('');
  const [activeLoanInfo, setActiveLoanInfo] = useState<{
    loan: Peminjaman;
    item: PeminjamanItem;
    overdueDays: number;
    estimatedFine: number;
  } | null>(null);

  // Flatten all currently borrowed items for fast search in Pengembalian
  const allBorrowedItems = useMemo(() => {
    const list: {
      loan: Peminjaman;
      item: PeminjamanItem;
      overdueDays: number;
      estimatedFine: number;
    }[] = [];
    const today = new Date().toISOString().split('T')[0];
    const ret = new Date(today);

    peminjaman.forEach((p) => {
      if (p.status === 'AKTIF') {
        p.items.forEach((item) => {
          if (item.status === 'DIPINJAM') {
            const due = new Date(item.tanggalJatuhTempo);
            const diffDays = Math.ceil((ret.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
            const overdueDays = diffDays > 0 ? diffDays : 0;
            const estimatedFine = overdueDays * (settings.tarifDendaPerHari || 1000);
            list.push({ loan: p, item, overdueDays, estimatedFine });
          }
        });
      }
    });
    return list;
  }, [peminjaman, settings.tarifDendaPerHari]);

  const filteredReturnItems = useMemo(() => {
    const q = (returnSearchQuery || returnBarcode).trim().toLowerCase();
    const qCompact = q.replace(/[\s\-_./]+/g, '');
    let hasClassMatch = returnClassFilter !== 'ALL';
    const matched = allBorrowedItems.filter(({ loan, item, overdueDays }) => {
      const loanClass = (loan.kelas || '').trim().toLowerCase();
      if (returnClassFilter !== 'ALL') {
        if (returnClassFilter === 'GURU_TENDIK') {
          if (loanClass && loanClass !== '-' && !loanClass.includes('guru') && !loanClass.includes('tata')) {
            return false;
          }
        } else if (!matchesKelasUnitOption(returnClassFilter, loan.kelas)) {
          return false;
        }
      }
      if (returnStatusFilter === 'OVERDUE' && overdueDays <= 0) return false;
      if (returnStatusFilter === 'ONTIME' && overdueDays > 0) return false;

      if (!q) return true;
      // Don't filter out the list if returnBarcode is an exact selected barcode and returnSearchQuery is empty
      if (!returnSearchQuery && activeLoanInfo?.item.barcode.toLowerCase() === q) return true;

      const byClass =
        Boolean(loanClass && loanClass !== '-') &&
        (loanClass.includes(q) || (qCompact.length >= 2 && loanClass.replace(/[\s\-_./]+/g, '').includes(qCompact)));
      if (byClass) hasClassMatch = true;

      return (
        item.barcode.toLowerCase().includes(q) ||
        item.judul.toLowerCase().includes(q) ||
        loan.namaAnggota.toLowerCase().includes(q) ||
        loan.nomorAnggota.toLowerCase().includes(q) ||
        (loan.nisNip && loan.nisNip.toLowerCase().includes(q)) ||
        loan.nomorPeminjaman.toLowerCase().includes(q) ||
        byClass
      );
    });
    return hasClassMatch ? matched : matched.slice(0, 20);
  }, [allBorrowedItems, returnSearchQuery, returnBarcode, returnClassFilter, returnStatusFilter, activeLoanInfo]);

  const handleSelectReturnItemDirect = (entry: {
    loan: Peminjaman;
    item: PeminjamanItem;
    overdueDays: number;
    estimatedFine: number;
  }) => {
    setReturnBarcode(entry.item.barcode);
    setActiveLoanInfo(entry);
    setErrorMsg('');
  };

  const handleLookupReturnBarcode = (code: string) => {
    setReturnBarcode(code);
    const trimmed = code.trim();
    if (!trimmed) {
      setActiveLoanInfo(null);
      return;
    }

    // 1. Exact barcode or exemplar ID match
    const exactFound = allBorrowedItems.find(
      (entry) =>
        entry.item.barcode.toLowerCase() === trimmed.toLowerCase() ||
        entry.item.eksemplarId.toLowerCase() === trimmed.toLowerCase() ||
        entry.loan.nomorPeminjaman.toLowerCase() === trimmed.toLowerCase()
    );

    if (exactFound) {
      setActiveLoanInfo(exactFound);
      setErrorMsg('');
      return;
    }

    // 2. Partial match by member name, NIS/NIP, No Anggota, or Book Title
    const partialMatches = allBorrowedItems.filter(
      ({ loan, item }) =>
        item.judul.toLowerCase().includes(trimmed.toLowerCase()) ||
        loan.namaAnggota.toLowerCase().includes(trimmed.toLowerCase()) ||
        loan.nomorAnggota.toLowerCase().includes(trimmed.toLowerCase()) ||
        (loan.nisNip && loan.nisNip.toLowerCase().includes(trimmed.toLowerCase()))
    );

    if (partialMatches.length === 1) {
      setActiveLoanInfo(partialMatches[0]);
      setErrorMsg('');
    } else {
      setActiveLoanInfo(null);
    }
  };

  const handleProcessReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const targetBarcode = activeLoanInfo?.item.barcode || returnBarcode.trim();
    if (!targetBarcode) return;

    try {
      const res: any = db.returnBook(targetBarcode, returnCondition, Number(customDamageFine), returnNote);
      const rsvNotice = res.promotedReservation
        ? ` • PERHATIAN RESERVASI: Buku ini telah dipesan oleh ${res.promotedReservation.namaAnggota} (${res.promotedReservation.kelasJabatan || '-'}) [${res.promotedReservation.nomorReservasi}] dan kini berstatus SIAP DIAMBIL!`
        : '';
      setSuccessMsg(
        `Buku "${res.pengembalian.judulBuku}" (${targetBarcode}) dari ${res.pengembalian.namaAnggota} berhasil dikembalikan.${rsvNotice}`
      );
      setPrintedReturn(res.pengembalian);
      if (res.dendaCreated) {
        setPrintedFine(res.dendaCreated);
      }

      setReturnBarcode('');
      setReturnSearchQuery('');
      setActiveLoanInfo(null);
      setCustomDamageFine(0);
      setReturnNote('');
      setTimeout(() => setSuccessMsg(''), 9000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memproses pengembalian.');
    }
  };

  // -------------------------------------------------------------
  // TAB 3: PERPANJANGAN
  // -------------------------------------------------------------
  const [renewSearchQuery, setRenewSearchQuery] = useState('');
  const [renewClassFilter, setRenewClassFilter] = useState<string>('ALL');
  const [renewEligibilityFilter, setRenewEligibilityFilter] = useState<'ALL' | 'ELIGIBLE' | 'OVERDUE' | 'MAXED'>('ALL');
  const [quickRenewInput, setQuickRenewInput] = useState('');
  const [selectedRenewEntry, setSelectedRenewEntry] = useState<{
    loan: Peminjaman;
    item: PeminjamanItem;
  } | null>(null);

  const handleRenew = (loanId: string, exemplarId: string, judul: string) => {
    try {
      const updated = db.renewLoan(loanId, exemplarId);
      setSuccessMsg(`Perpanjangan berhasil! Jatuh tempo baru untuk "${judul}" adalah ${updated.tanggalJatuhTempo}.`);
      setErrorMsg('');
      setQuickRenewInput('');
      setSelectedRenewEntry(null);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memperpanjang pinjaman.');
      setTimeout(() => setErrorMsg(''), 5000);
    }
  };

  const handleQuickLookupRenew = (val: string) => {
    setQuickRenewInput(val);
    setRenewSearchQuery(val);
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) {
      setSelectedRenewEntry(null);
      return;
    }

    const found = allBorrowedItems.find(
      ({ loan, item }) =>
        item.barcode.toLowerCase() === trimmed ||
        item.eksemplarId.toLowerCase() === trimmed ||
        loan.nomorPeminjaman.toLowerCase() === trimmed ||
        loan.nomorAnggota.toLowerCase() === trimmed ||
        (loan.nisNip && loan.nisNip.toLowerCase() === trimmed)
    );

    if (found) {
      setSelectedRenewEntry({ loan: found.loan, item: found.item });
    } else {
      setSelectedRenewEntry(null);
    }
  };

  // -------------------------------------------------------------
  // TAB 4: DENDA & PEMBAYARAN
  // -------------------------------------------------------------
  const [fineSearchQuery, setFineSearchQuery] = useState('');
  const [fineStatusFilter, setFineStatusFilter] = useState<'ALL' | 'BELUM_LUNAS' | 'LUNAS'>('ALL');
  const [selectedFineToPay, setSelectedFineToPay] = useState<Denda | null>(null);
  const [payAmount, setPayAmount] = useState(0);

  // -------------------------------------------------------------
  // TAB 5 & MODAL: PEMBATALAN PINJAMAN & EDIT WAKTU PERPANJANGAN
  // (KHUSUS ADMIN & PETUGAS)
  // -------------------------------------------------------------
  const [manageLoanSearch, setManageLoanSearch] = useState('');
  const [manageStatusFilter, setManageStatusFilter] = useState<'ALL' | 'AKTIF' | 'SELESAI'>('AKTIF');

  // Modal Pembatalan Pinjaman
  const [cancelModalLoan, setCancelModalLoan] = useState<Peminjaman | null>(null);
  const [cancelScope, setCancelScope] = useState<'ALL' | 'ITEM'>('ALL');
  const [cancelExemplarId, setCancelExemplarId] = useState<string>('');
  const [cancelReason, setCancelReason] = useState<string>('');

  // Modal Edit Waktu Perpanjangan / Jatuh Tempo
  const [editExtensionTarget, setEditExtensionTarget] = useState<{
    loan: Peminjaman;
    item: PeminjamanItem;
  } | null>(null);
  const [editPinjamDate, setEditPinjamDate] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editRenewCount, setEditRenewCount] = useState(0);
  const [editExtensionNote, setEditExtensionNote] = useState('');

  const handleOpenCancelModal = (loan: Peminjaman, preselectedItem?: PeminjamanItem) => {
    if (!isAdminOrPetugas) {
      setErrorMsg('Akses ditolak: Menu Pembatalan Pinjaman hanya untuk Admin dan Petugas.');
      return;
    }
    setCancelModalLoan(loan);
    if (preselectedItem && loan.items.length > 1) {
      setCancelScope('ITEM');
      setCancelExemplarId(preselectedItem.eksemplarId);
    } else {
      setCancelScope('ALL');
      setCancelExemplarId(loan.items[0]?.eksemplarId || '');
    }
    setCancelReason('');
  };

  const handleExecuteCancelLoan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalLoan || !isAdminOrPetugas) return;

    try {
      if (cancelScope === 'ALL' || cancelModalLoan.items.length <= 1) {
        db.cancelLoan(cancelModalLoan.id, cancelReason.trim() || 'Pembatalan oleh petugas');
        setSuccessMsg(
          `Transaksi peminjaman ${cancelModalLoan.nomorPeminjaman} (${cancelModalLoan.namaAnggota}) berhasil dibatalkan dan status buku kembali TERSEDIA.`
        );
      } else {
        const targetItem = cancelModalLoan.items.find((i) => i.eksemplarId === cancelExemplarId);
        db.cancelLoanItem(cancelModalLoan.id, cancelExemplarId, cancelReason.trim() || 'Pembatalan item oleh petugas');
        setSuccessMsg(
          `Pinjaman buku "${targetItem?.judul || cancelExemplarId}" pada transaksi ${cancelModalLoan.nomorPeminjaman} berhasil dibatalkan.`
        );
      }
      setErrorMsg('');
      setCancelModalLoan(null);
      setSelectedRenewEntry(null);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal membatalkan pinjaman.');
      setTimeout(() => setErrorMsg(''), 5000);
    }
  };

  const handleOpenEditExtension = (loan: Peminjaman, item: PeminjamanItem) => {
    if (!isAdminOrPetugas) {
      setErrorMsg('Akses ditolak: Menu Edit Waktu Perpanjangan hanya untuk Admin dan Petugas.');
      return;
    }
    setEditExtensionTarget({ loan, item });
    setEditPinjamDate(item.tanggalPinjam);
    setEditDueDate(item.tanggalJatuhTempo);
    setEditRenewCount(item.jumlahPerpanjangan || 0);
    setEditExtensionNote(item.catatan || '');
  };

  const handleApplyExtensionOffsetDays = (daysToAdd: number, baseFromToday: boolean = false) => {
    const baseStr = baseFromToday
      ? new Date().toISOString().split('T')[0]
      : editDueDate || new Date().toISOString().split('T')[0];
    const d = new Date(baseStr);
    d.setDate(d.getDate() + daysToAdd);
    setEditDueDate(d.toISOString().split('T')[0]);
  };

  const handleExecuteEditExtension = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExtensionTarget || !isAdminOrPetugas) return;

    try {
      const updatedItem = db.updateLoanExtensionTime({
        peminjamanId: editExtensionTarget.loan.id,
        eksemplarId: editExtensionTarget.item.eksemplarId,
        tanggalPinjamBaru: editPinjamDate,
        tanggalJatuhTempoBaru: editDueDate,
        jumlahPerpanjanganBaru: Number(editRenewCount),
        catatan: editExtensionNote.trim(),
      });
      setSuccessMsg(
        `Waktu perpanjangan / jatuh tempo buku "${updatedItem.judul}" (${updatedItem.barcode}) berhasil diperbarui ke ${updatedItem.tanggalJatuhTempo} (Perpanjangan: ${updatedItem.jumlahPerpanjangan}x).`
      );
      setErrorMsg('');
      setEditExtensionTarget(null);
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal mengubah waktu perpanjangan.');
      setTimeout(() => setErrorMsg(''), 5000);
    }
  };

  const handleOpenPayFine = (fine: Denda) => {
    setSelectedFineToPay(fine);
    setPayAmount(fine.sisaDenda);
  };

  const handleExecutePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFineToPay) return;

    try {
      const updated = db.payFine(selectedFineToPay.id, Number(payAmount));
      setSuccessMsg(`Pembayaran denda ${updated.nomorDenda} sebesar Rp${payAmount.toLocaleString('id-ID')} berhasil dicatat.`);
      setErrorMsg('');
      setPrintedFine(updated);
      setSelectedFineToPay(null);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memproses pembayaran denda.');
      setTimeout(() => setErrorMsg(''), 5000);
    }
  };

  const activeLoansList = peminjaman.filter((p) => p.status === 'AKTIF');

  const filteredRenewItems = useMemo(() => {
    const q = (renewSearchQuery || quickRenewInput).trim().toLowerCase();
    const today = new Date().toISOString().split('T')[0];
    const maxRenew = settings.maksimalPerpanjangan || 1;
    const rows: {
      loan: Peminjaman;
      item: PeminjamanItem;
      isOverdue: boolean;
      maxRenewReached: boolean;
    }[] = [];

    activeLoansList.forEach((loan) => {
      if (renewClassFilter !== 'ALL') {
        if (renewClassFilter === 'GURU_TENDIK') {
          if (
            loan.kelas &&
            loan.kelas !== '-' &&
            !loan.kelas.toLowerCase().includes('guru') &&
            !loan.kelas.toLowerCase().includes('tata')
          ) {
            return;
          }
        } else if (!matchesKelasUnitOption(renewClassFilter, loan.kelas)) {
          return;
        }
      }

      loan.items
        .filter((item) => item.status === 'DIPINJAM')
        .forEach((item) => {
          const isOverdue = today > item.tanggalJatuhTempo;
          const maxRenewReached = item.jumlahPerpanjangan >= maxRenew;

          if (renewEligibilityFilter === 'ELIGIBLE' && (isOverdue || maxRenewReached)) return;
          if (renewEligibilityFilter === 'OVERDUE' && !isOverdue) return;
          if (renewEligibilityFilter === 'MAXED' && !maxRenewReached) return;

          if (
            !q ||
            loan.namaAnggota.toLowerCase().includes(q) ||
            loan.nomorAnggota.toLowerCase().includes(q) ||
            (loan.nisNip && loan.nisNip.toLowerCase().includes(q)) ||
            loan.nomorPeminjaman.toLowerCase().includes(q) ||
            (loan.kelas && loan.kelas.toLowerCase().includes(q)) ||
            item.judul.toLowerCase().includes(q) ||
            item.barcode.toLowerCase().includes(q) ||
            item.eksemplarId.toLowerCase().includes(q)
          ) {
            rows.push({ loan, item, isOverdue, maxRenewReached });
          }
        });
    });
    return rows;
  }, [
    activeLoansList,
    renewSearchQuery,
    quickRenewInput,
    renewClassFilter,
    renewEligibilityFilter,
    settings.maksimalPerpanjangan,
  ]);

  const filteredFines = useMemo(() => {
    const q = fineSearchQuery.trim().toLowerCase();
    return denda.filter((d) => {
      if (fineStatusFilter === 'BELUM_LUNAS' && d.status === 'LUNAS') return false;
      if (fineStatusFilter === 'LUNAS' && d.status !== 'LUNAS') return false;
      if (!q) return true;
      return (
        d.namaAnggota.toLowerCase().includes(q) ||
        d.nomorDenda.toLowerCase().includes(q) ||
        (d.keterangan && d.keterangan.toLowerCase().includes(q)) ||
        d.jenisDenda.toLowerCase().includes(q)
      );
    });
  }, [denda, fineSearchQuery, fineStatusFilter]);

  return (
    <div className="space-y-5">
      {/* Notifications */}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            {(printedLoan || printedReturn || printedFine) && (
              <button
                onClick={() => {
                  if (printedLoan) downloadLoanReceiptPng(printedLoan, settings);
                  else if (printedReturn) downloadReturnReceiptPng(printedReturn, settings);
                  else if (printedFine) downloadFineReceiptPng(printedFine, settings);
                }}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-bold flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Bukti (PNG)</span>
              </button>
            )}
            <button
              onClick={() => {
                if (printedLoan) printLoanReceiptIdentical(printedLoan, settings);
                else if (printedReturn) printReturnReceiptIdentical(printedReturn, settings);
                else if (printedFine) printFineReceiptIdentical(printedFine, settings);
                else executeReliablePrint('printable-area', 'Bukti Transaksi Sirkulasi SMASA');
              }}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Struk Sekarang</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center gap-2 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      {/* Bar Sinkronisasi 2 Arah Sirkulasi <-> Google Apps Script */}
      {settings.sirkulasiGasUrl && (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                <span>Sinkron 2 Arah GAS Sirkulasi</span>
                {gasSyncNotice?.time && (
                  <span className="text-[10px] font-mono text-slate-400 font-normal">
                    ({gasSyncNotice.time})
                  </span>
                )}
              </div>
              <p
                className={`text-[11px] truncate ${
                  gasSyncNotice?.type === 'error'
                    ? 'text-rose-600'
                    : gasSyncNotice?.type === 'success'
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
                title={gasSyncNotice?.message || 'Terhubung ke Google Apps Script Sirkulasi'}
              >
                {gasSyncNotice?.message ||
                  'Peminjaman, pengembalian, perpanjangan & denda diselaraskan 2 arah dengan Google Apps Script.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handlePullGasOnly}
              disabled={isGasSyncing}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGasSyncing ? 'animate-spin' : ''}`} />
              <span>Tarik GAS</span>
            </button>
            <button
              type="button"
              onClick={handleBidirectionalGasSync}
              disabled={isGasSyncing}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isGasSyncing ? 'Menyinkronkan...' : 'Sinkron 2 Arah'}</span>
            </button>
            {settings.sirkulasiGasUrl.startsWith('https://') && (
              <a
                href={settings.sirkulasiGasUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
                title="Buka Web App GAS Sirkulasi"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Buka GAS</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Layout Utama Sirkulasi: Submenu Vertikal di Kiri + Konten di Kanan */}
      <div className="flex flex-col lg:flex-row items-start gap-4 print:block">
        <aside
          aria-label="Submenu Sirkulasi"
          className={`w-full ${
            isSubmenuCollapsed ? 'lg:w-[68px]' : 'lg:w-64 xl:w-72'
          } shrink-0 bg-white rounded-2xl border border-slate-200 p-2.5 lg:p-3 lg:sticky lg:top-4 transition-all duration-200 no-print`}
        >
          <div
            className={`flex items-center justify-between gap-2 ${
              isSubmenuCollapsed
                ? 'px-1 lg:justify-center lg:pb-2 lg:mb-2 lg:border-b lg:border-slate-100'
                : 'px-2 pb-2 mb-2 border-b border-slate-100'
            }`}
          >
            <div className={`min-w-0 flex items-center gap-2 ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                Menu Sirkulasi
              </span>
              {isSubmenuCollapsed ? (
                <span className="lg:hidden text-[11px] font-semibold text-blue-600 truncate">
                  ·{' '}
                  {activeTab === 'pinjam'
                    ? '1. Peminjaman'
                    : activeTab === 'kembali'
                    ? '2. Pengembalian'
                    : activeTab === 'perpanjang'
                    ? '3. Perpanjangan'
                    : activeTab === 'denda'
                    ? '4. Denda'
                    : activeTab === 'reservasi'
                    ? '5. Reservasi'
                    : activeTab === 'pengingat_wa'
                    ? '6. Pengingat WA'
                    : '7. Batal & Edit Tempo'}
                </span>
              ) : (
                <span className="hidden lg:inline text-[11px] font-mono tabular-nums text-slate-400">
                  {isAdminOrPetugas ? '7 Menu' : '6 Menu'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsSubmenuCollapsed((prev) => !prev)}
              aria-expanded={!isSubmenuCollapsed}
              title={isSubmenuCollapsed ? 'Buka Submenu Sirkulasi' : 'Ciutkan Submenu Sirkulasi'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              <span className="hidden lg:inline-flex items-center gap-1">
                {isSubmenuCollapsed ? (
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                ) : (
                  <>
                    <PanelLeftClose className="w-3.5 h-3.5" />
                    <span>Ciutkan</span>
                  </>
                )}
              </span>
              <span className="inline-flex lg:hidden items-center gap-1">
                {isSubmenuCollapsed ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Ciutkan</span>
                  </>
                )}
              </span>
            </button>
          </div>

          <nav
            className={`${
              isSubmenuCollapsed ? 'hidden lg:flex' : 'flex'
            } flex-nowrap lg:flex-col overflow-x-auto no-scrollbar touch-scroll-x gap-1.5 lg:gap-1 pb-0.5 lg:pb-0`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('pinjam')}
              aria-current={activeTab === 'pinjam' ? 'page' : undefined}
              title="1. Peminjaman"
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'pinjam'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'pinjam' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <BookDown className="w-3.5 h-3.5" />
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                1. Peminjaman
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('kembali')}
              aria-current={activeTab === 'kembali' ? 'page' : undefined}
              title="2. Pengembalian"
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'kembali'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'kembali' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <BookUp className="w-3.5 h-3.5" />
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                2. Pengembalian
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('perpanjang')}
              aria-current={activeTab === 'perpanjang' ? 'page' : undefined}
              title={`3. Perpanjangan (${activeLoansList.length})`}
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'perpanjang'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'perpanjang' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                3. Perpanjangan
              </span>
              <span
                className={`${isSubmenuCollapsed ? 'lg:hidden' : ''} text-[11px] font-mono tabular-nums shrink-0 ${
                  activeTab === 'perpanjang' ? 'text-white/90' : 'text-slate-400'
                }`}
              >
                {activeLoansList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('denda')}
              aria-current={activeTab === 'denda' ? 'page' : undefined}
              title={`4. Denda (${denda.filter((d) => d.status !== 'LUNAS').length})`}
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'denda'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'denda' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                4. Denda
              </span>
              <span
                className={`${isSubmenuCollapsed ? 'lg:hidden' : ''} text-[11px] font-mono tabular-nums shrink-0 ${
                  activeTab === 'denda' ? 'text-white/90' : 'text-slate-400'
                }`}
              >
                {denda.filter((d) => d.status !== 'LUNAS').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reservasi')}
              aria-current={activeTab === 'reservasi' ? 'page' : undefined}
              title="5. Reservasi"
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'reservasi'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  activeTab === 'reservasi' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                5. Reservasi
              </span>
              <span
                className={`${isSubmenuCollapsed ? 'lg:hidden' : ''} text-[11px] font-mono tabular-nums shrink-0 ${
                  activeTab === 'reservasi' ? 'text-white/90' : 'text-slate-400'
                }`}
              >
                {
                  reservasiBuku.filter(
                    (r) => r.status === 'MENUNGGU_ANTREAN' || r.status === 'SIAP_DIAMBIL'
                  ).length
                }
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pengingat_wa')}
              aria-current={activeTab === 'pengingat_wa' ? 'page' : undefined}
              title={`6. Pengingat WA (${overdueBorrowerCount})`}
              className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                isSubmenuCollapsed ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0' : 'gap-2 lg:gap-2.5 px-3'
              } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                activeTab === 'pengingat_wa'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 bg-emerald-50/40 lg:bg-transparent border border-emerald-200/70 lg:border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 relative ${
                  activeTab === 'pengingat_wa' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {isSubmenuCollapsed && overdueBorrowerCount > 0 && (
                  <span className="hidden lg:block absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </span>
              <span className={`lg:flex-1 min-w-0 truncate ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                6. Pengingat WA
              </span>
              <span
                className={`${isSubmenuCollapsed ? 'lg:hidden' : ''} text-[11px] font-mono tabular-nums shrink-0 px-1.5 py-0.5 rounded-full ${
                  activeTab === 'pengingat_wa'
                    ? 'bg-white/20 text-white'
                    : overdueBorrowerCount > 0
                    ? 'bg-rose-100 text-rose-700 font-bold'
                    : 'text-slate-400'
                }`}
              >
                {overdueBorrowerCount}
              </span>
            </button>

            {isAdminOrPetugas && (
              <button
                type="button"
                onClick={() => setActiveTab('kelola_koreksi')}
                aria-current={activeTab === 'kelola_koreksi' ? 'page' : undefined}
                title="7. Batal & Edit Tempo (Admin / Petugas)"
                className={`shrink-0 lg:w-full min-h-[42px] flex items-center ${
                  isSubmenuCollapsed
                    ? 'lg:justify-center lg:px-0 px-3 gap-2 lg:gap-0'
                    : 'lg:items-start gap-2 lg:gap-2.5 px-3'
                } py-2 lg:py-2.5 rounded-xl text-left text-xs font-semibold whitespace-nowrap lg:whitespace-normal transition-colors cursor-pointer ${
                  activeTab === 'kelola_koreksi'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50/70 text-rose-800 hover:bg-rose-100 border border-rose-200/80'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    isSubmenuCollapsed ? '' : 'lg:mt-0.5'
                  } ${
                    activeTab === 'kelola_koreksi'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                </span>
                <span className={`lg:flex-1 min-w-0 leading-snug ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                  <span className="block">7. Batal &amp; Edit Tempo</span>
                  <span
                    className={`hidden lg:block text-[10px] font-medium mt-0.5 ${
                      activeTab === 'kelola_koreksi' ? 'text-rose-100' : 'text-rose-600'
                    }`}
                  >
                    Admin / Petugas
                  </span>
                </span>
              </button>
            )}
          </nav>
        </aside>

        {/* Konten Tab Sirkulasi */}
        <div className="flex-1 min-w-0 w-full space-y-5">

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: PEMINJAMAN                                             */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'pinjam' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Member Lookup & Book Scanner */}
          <div className="lg:col-span-7 space-y-4">
            {/* Step 1: Member Card */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-blue-100 text-blue-700 rounded-md uppercase tracking-wider">
                    LANGKAH 1
                  </span>
                  <h3 className="font-bold text-sm text-slate-800">Pilih / Cari Anggota Peminjam</h3>
                </div>
                <span className="text-[11px] text-slate-400">Scan KTA atau ketik Nama / NIS / NIP / Kelas</span>
              </div>

              {/* Filter Kelas / Kategori Anggota & Search Input */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberInput}
                    onFocus={() => setShowMemberDropdown(true)}
                    onChange={(e) => handleLookupMember(e.target.value)}
                    placeholder="Ketik Nama Siswa/Guru, NIS/NIP, Nomor Anggota (AGT-...), atau Kelas..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium focus:bg-white focus:outline-blue-500"
                  />
                  {memberInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberInput('');
                        setSelectedMember(null);
                        setShowMemberDropdown(true);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title="Bersihkan pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCameraScanTarget('member')}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
                  title="Scan QR/Barcode Kartu Anggota via Kamera"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Scan KTA</span>
                </button>

                <select
                  value={memberClassFilter}
                  onChange={(e) => {
                    setMemberClassFilter(e.target.value);
                    setShowMemberDropdown(true);
                  }}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:bg-white focus:outline-blue-500 sm:w-44"
                >
                  <option value="ALL">Semua Kelas ({anggota.length})</option>
                  <option value="GURU_TENDIK">Guru & Tendik</option>
                  {uniqueClasses.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls === 'Guru' || kls === 'Staff' ? kls : `Kelas: ${kls}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selected Member Card */}
              {selectedMember && (
                <div className="mt-3 p-3 bg-blue-50/80 border border-blue-200 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-14 bg-slate-200 rounded border border-blue-300 overflow-hidden shrink-0">
                      <MemberPhoto
                        foto={selectedMember.foto}
                        jenisAnggota={selectedMember.jenisAnggota}
                        jenisKelamin={selectedMember.jenisKelamin}
                        alt={selectedMember.nama}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 text-xs">
                      <div className="font-extrabold text-blue-950 text-sm truncate">{selectedMember.nama}</div>
                      <div className="text-slate-600 font-mono text-[11px] mt-0.5">
                        No: <strong>{selectedMember.nomorAnggota}</strong> • NIS/NIP: {selectedMember.nisNip || '-'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded bg-blue-200 text-blue-800 font-bold text-[10px]">
                          {selectedMember.jenisAnggota} {selectedMember.kelas ? `(${selectedMember.kelas})` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            selectedMember.status === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {selectedMember.status}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMember(null);
                      setMemberInput('');
                      setShowMemberDropdown(true);
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 rounded-lg text-[11px] font-semibold shrink-0 transition-colors"
                  >
                    Ganti Anggota
                  </button>
                </div>
              )}

              {/* Fast Interactive Member Directory List */}
              {(!selectedMember || showMemberDropdown) && (
                <div className="mt-3 border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                  <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        Daftar Cepat Anggota ({filteredMembers.length} ditampilkan — Klik untuk langsung memilih)
                      </span>
                    </span>
                    {selectedMember && (
                      <button
                        type="button"
                        onClick={() => setShowMemberDropdown(false)}
                        className="text-blue-600 hover:underline text-[10px]"
                      >
                        Tutup Daftar
                      </button>
                    )}
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/70 bg-white">
                    {filteredMembers.map((m) => {
                      const isSelected = selectedMember?.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectMemberDirect(m)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-blue-50/70 transition-colors text-xs ${
                            isSelected ? 'bg-blue-50 font-semibold' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate flex items-center gap-2">
                              <span>{m.nama}</span>
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px]">
                                {m.nomorAnggota}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              NIS/NIP: {m.nisNip || '-'} • {m.jenisAnggota} {m.kelas && m.kelas !== '-' ? `• Kelas ${m.kelas}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                m.status === 'AKTIF' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {m.status}
                            </span>
                            <span className="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-bold">
                              Pilih
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {filteredMembers.length === 0 && (
                      <div className="py-6 text-center text-slate-400 text-xs">
                        Anggota dengan kata kunci "{memberInput}" tidak ditemukan.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Book Barcode Scanner & Fast Catalog Search */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-md uppercase tracking-wider">
                    LANGKAH 2
                  </span>
                  <h3 className="font-bold text-sm text-slate-800">Scan Barcode atau Cari Cepat Buku & Eksemplar</h3>
                </div>
                <span className="text-[11px] text-slate-400">Scanner USB atau Cari Judul / Pengarang / ISBN / DDC</span>
              </div>

              {/* Barcode Input Form */}
              <form onSubmit={handleAddBarcodeToCart} className="flex gap-2">
                <div className="relative flex-1">
                  <BarcodeIcon className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => {
                      setBarcodeInput(e.target.value);
                      setShowBookDropdown(true);
                    }}
                    placeholder="Scan barcode eksemplar (EXP-...) atau ketik judul/ISBN lalu Enter..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-emerald-500"
                  />
                  {barcodeInput && (
                    <button
                      type="button"
                      onClick={() => setBarcodeInput('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCameraScanTarget('book_loan')}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                  title="Scan Barcode Buku via Kamera HP/Laptop"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Kamera</span>
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </form>

              {/* Fast Search by Book Title, Author, Category, Shelf */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bookSearchQuery}
                      onFocus={() => setShowBookDropdown(true)}
                      onChange={(e) => {
                        setBookSearchQuery(e.target.value);
                        setShowBookDropdown(true);
                      }}
                      placeholder="Cari cepat Judul Buku, Pengarang, ISBN, Nomor Induk, atau Kode DDC..."
                      className="w-full pl-8 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-blue-500"
                    />
                    {bookSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setBookSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={bookCategoryFilter}
                    onChange={(e) => setBookCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 sm:w-44"
                  >
                    <option value="ALL">Semua Kategori Buku</option>
                    {kategori.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Interactive Book & Exemplar Picker Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Katalog Cepat Buku & Eksemplar Tersedia (Klik untuk masukkan ke keranjang)</span>
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {eksemplar.filter((e) => e.status === 'TERSEDIA').length} Eksemplar Tersedia
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {searchableBookCatalog.map(({ book, authorName, catName, allCopies, availableCopies }) => (
                      <div key={book.id} className="p-2.5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 truncate">{book.judul}</div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                            <span>Pengarang: <strong>{authorName}</strong></span>
                            <span>• ISBN: <span className="font-mono">{book.isbn || '-'}</span></span>
                            <span>• DDC: <span className="font-mono">{book.klasifikasiDdc}</span></span>
                            <span className="px-1.5 py-0.2 bg-slate-100 rounded text-[10px]">{catName}</span>
                          </div>
                          {/* Individual available exemplar barcode chips */}
                          {availableCopies.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              <span className="text-[10px] text-slate-400">Pilih Barcode:</span>
                              {availableCopies.slice(0, 4).map((copy) => (
                                <button
                                  key={copy.id}
                                  type="button"
                                  onClick={() => addExemplarToCartDirect(copy)}
                                  className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-300 rounded font-mono text-[10px] font-bold transition-colors flex items-center gap-1"
                                  title={`Klik untuk meminjam eksemplar ${copy.barcode} (No Induk: ${copy.nomorInduk})`}
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>{copy.barcode}</span>
                                </button>
                              ))}
                              {availableCopies.length > 4 && (
                                <span className="text-[10px] text-slate-400">+{availableCopies.length - 4} lainnya</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              availableCopies.length > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {availableCopies.length} / {allCopies.length} Tersedia
                          </span>
                          <button
                            type="button"
                            disabled={availableCopies.length === 0}
                            onClick={() => availableCopies[0] && addExemplarToCartDirect(availableCopies[0])}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-colors flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Pinjam</span>
                          </button>
                        </div>
                      </div>
                    ))}

                    {searchableBookCatalog.length === 0 && (
                      <div className="py-6 text-center text-slate-400 text-xs">
                        Tidak ditemukan buku atau eksemplar yang cocok dengan pencarian.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Cart & Summary Checkout */}
          <div className="lg:col-span-5">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between h-full space-y-4">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <h3 className="font-extrabold text-sm text-slate-900">Keranjang Peminjaman</h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-xs">
                    {loanCart.length} / {settings.maksimalBukuPinjam || 3} Buku
                  </span>
                </div>

                {/* Cart list */}
                <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1">
                  {loanCart.map((item) => {
                    const book = buku.find((b) => b.id === item.bukuId);
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-slate-900 truncate">{book?.judul || 'Buku'}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            Barcode: {item.barcode} • No. Induk: {item.nomorInduk}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveFromCart(item.barcode)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          title="Hapus dari keranjang"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}

                  {loanCart.length === 0 && (
                    <div className="py-8 text-center text-slate-400 text-xs">
                      Keranjang masih kosong. Scan barcode atau klik tombol <strong>+ Pinjam</strong> pada daftar buku di sebelah kiri.
                    </div>
                  )}
                </div>

                {/* Duration & Due Date preview */}
                <div className="mt-4 pt-3 border-t border-slate-200 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-medium">Lama Pinjam:</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={loanDurationDays}
                        onChange={(e) => setLoanDurationDays(Number(e.target.value))}
                        className="w-16 px-2 py-1 border border-slate-300 rounded text-center font-bold text-xs"
                      />
                      <span className="text-slate-500 text-[11px]">Hari</span>
                    </div>
                  </div>

                  <div className="flex justify-between items-center bg-blue-50/70 p-2.5 rounded-lg text-blue-950 font-medium">
                    <span>Estimasi Jatuh Tempo:</span>
                    <span className="font-mono font-bold text-blue-900">
                      {new Date(Date.now() + loanDurationDays * 86400000).toLocaleDateString('id-ID', {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Catatan Transaksi</label>
                    <input
                      type="text"
                      value={loanNote}
                      onChange={(e) => setLoanNote(e.target.value)}
                      placeholder="Opsional (misal: tugas sejarah)"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Checkout button */}
              <button
                disabled={!selectedMember || loanCart.length === 0}
                onClick={handleProcessLoan}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Transaksi, Cetak & Unduh Bukti</span>
              </button>
            </div>
          </div>

          {/* Bottom Full-Width Table: Riwayat Peminjaman dengan Tombol Cetak & Unduh Struk */}
          <div className="lg:col-span-12 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h3 className="font-extrabold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-blue-600" />
                  <span>Daftar & Riwayat Transaksi Peminjaman ({peminjaman.length} Transaksi)</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Klik tombol <strong>Cetak</strong> atau <strong>Unduh PNG</strong> pada setiap transaksi peminjaman untuk mencetak atau mengunduh ulang bukti peminjaman.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs">
                <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Rekap Peminjaman:</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleExportLoans('xlsx')}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportLoans('csv')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">No. Transaksi</th>
                    <th className="py-2.5 px-3">Peminjam & Kelas</th>
                    <th className="py-2.5 px-3">Daftar Buku Dipinjam</th>
                    <th className="py-2.5 px-3">Tgl Pinjam & Tempo</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Menu Cetak & Unduh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {peminjaman.map((loan) => (
                    <tr key={loan.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono font-bold text-blue-900">{loan.nomorPeminjaman}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{loan.namaAnggota}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {loan.nomorAnggota} • {loan.kelas || 'Guru/Tendik'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="space-y-0.5">
                          {loan.items.map((it, idx) => (
                            <div key={it.idDetail || idx} className="text-[11px] text-slate-800">
                              <span className="font-semibold">{it.judul}</span>{' '}
                              <span className="font-mono text-[10px] text-blue-700">({it.barcode})</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        <div>Pinjam: {loan.tanggalPinjam}</div>
                        <div className="font-bold text-rose-700">Tempo: {loan.tanggalJatuhTempo}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            loan.status === 'AKTIF'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {loan.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintedReturn(null);
                              setPrintedFine(null);
                              setPrintedLoan(loan);
                            }}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                            title="Buka & Cetak Struk Bukti Peminjaman"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Cetak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadLoanReceiptPng(loan, settings)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Unduh Struk Peminjaman sebagai Gambar PNG"
                          >
                            <Download className="w-3 h-3" />
                            <span>Unduh PNG</span>
                          </button>
                          {isAdminOrPetugas && loan.items[0] && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditExtension(loan, loan.items[0])}
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="Edit Waktu Perpanjangan / Tanggal Jatuh Tempo (Khusus Admin & Petugas)"
                            >
                              <CalendarClock className="w-3 h-3" />
                              <span>Edit Tempo</span>
                            </button>
                          )}
                          {isAdminOrPetugas && (
                            <button
                              type="button"
                              onClick={() => handleOpenCancelModal(loan)}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="Batalkan Transaksi Peminjaman (Khusus Admin & Petugas)"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Batalkan</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {peminjaman.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 text-xs">
                        Belum ada riwayat transaksi peminjaman. Silakan pilih anggota dan buku di atas untuk membuat transaksi.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: PENGEMBALIAN                                           */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'kembali' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div>
                <h3 className="font-bold text-sm text-slate-800 mb-1">Pengembalian Koleksi Perpustakaan</h3>
                <p className="text-xs text-slate-500">
                  Scan barcode eksemplar buku atau cari berdasarkan <strong>Nama Peminjam / Judul Buku / Kelas</strong> di bawah ini.
                </p>
              </div>

              <form onSubmit={handleProcessReturn} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Scan Barcode atau Cari Buku / Peminjam yang Mengembalikan *
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <BarcodeIcon className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={returnBarcode}
                        onChange={(e) => handleLookupReturnBarcode(e.target.value)}
                        placeholder="Scan barcode (EXP-...) atau ketik Nama Peminjam / Judul Buku..."
                        className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:bg-white focus:outline-emerald-500"
                      />
                      {returnBarcode && (
                        <button
                          type="button"
                          onClick={() => {
                            setReturnBarcode('');
                            setActiveLoanInfo(null);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCameraScanTarget('book_return')}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
                      title="Scan Barcode Buku Kembali via Kamera"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Scan Kamera</span>
                    </button>
                  </div>
                </div>

                {/* Fast Picker of Currently Borrowed Books */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          Pencarian Cepat Buku & Peminjam Aktif ({filteredReturnItems.length} dari {allBorrowedItems.length} Dipinjam)
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={returnClassFilter}
                          onChange={(e) => setReturnClassFilter(e.target.value)}
                          className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-medium text-slate-700"
                        >
                          <option value="ALL">Semua Kelas</option>
                          <option value="GURU_TENDIK">Guru & Tendik</option>
                          {uniqueClasses.map((kls) => (
                            <option key={kls} value={kls}>
                              {kls === 'Guru' || kls === 'Staff' ? kls : `Kelas ${kls}`}
                            </option>
                          ))}
                        </select>
                        <select
                          value={returnStatusFilter}
                          onChange={(e) => setReturnStatusFilter(e.target.value as 'ALL' | 'OVERDUE' | 'ONTIME')}
                          className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-medium text-slate-700"
                        >
                          <option value="ALL">Semua Tempo</option>
                          <option value="ONTIME">Tepat Waktu</option>
                          <option value="OVERDUE">Terlambat</option>
                        </select>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={returnSearchQuery}
                        onChange={(e) => setReturnSearchQuery(e.target.value)}
                        placeholder="Ketik cepat Nama Siswa/Guru, NIS/NIP, No. Anggota, Kelas, Judul Buku, atau Barcode..."
                        className="w-full pl-8 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:outline-emerald-500"
                      />
                      {returnSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setReturnSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredReturnItems.map((entry) => {
                      const isSelected = activeLoanInfo?.item.idDetail === entry.item.idDetail;
                      return (
                        <div
                          key={entry.item.idDetail}
                          onClick={() => handleSelectReturnItemDirect(entry)}
                          className={`w-full px-3 py-2.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-emerald-50/70 transition-colors cursor-pointer ${
                            isSelected ? 'bg-emerald-50 border-l-4 border-emerald-600' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate flex flex-wrap items-center gap-1.5">
                              <span>{entry.item.judul}</span>
                              <span className="px-1.5 py-0.2 bg-slate-100 border border-slate-200 rounded font-mono text-[10px] text-emerald-800">
                                {entry.item.barcode}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span>
                                Peminjam: <strong className="text-slate-900">{entry.loan.namaAnggota}</strong> ({entry.loan.nomorAnggota})
                              </span>
                              <span>• {entry.loan.kelas || 'Guru/Tendik'}</span>
                              <span>• Tempo: <strong>{entry.item.tanggalJatuhTempo}</strong></span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                            {entry.overdueDays > 0 ? (
                              <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded text-[10px] font-bold">
                                Terlambat {entry.overdueDays} hr
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px] font-bold">
                                Tepat Waktu
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectReturnItemDirect(entry);
                              }}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold"
                            >
                              {isSelected ? 'Terpilih' : 'Pilih'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {filteredReturnItems.length === 0 && (
                      <div className="py-6 text-center text-slate-400 text-xs">
                        {allBorrowedItems.length === 0
                          ? 'Tidak ada buku yang sedang dipinjam saat ini.'
                          : 'Tidak ditemukan pinjaman aktif yang sesuai kata kunci atau filter.'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kondisi Fisik Buku Saat Kembali</label>
                    <select
                      value={returnCondition}
                      onChange={(e) => setReturnCondition(e.target.value as KondisiBuku)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                    >
                      <option value="BAIK">BAIK (Normal)</option>
                      <option value="RUSAK RINGAN">RUSAK RINGAN</option>
                      <option value="RUSAK BERAT">RUSAK BERAT</option>
                      <option value="HILANG">HILANG</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Denda Kerusakan / Hilang (Rp)</label>
                    <input
                      type="number"
                      value={customDamageFine}
                      onChange={(e) => setCustomDamageFine(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Catatan Pengembalian</label>
                  <input
                    type="text"
                    value={returnNote}
                    onChange={(e) => setReturnNote(e.target.value)}
                    placeholder="Opsional (misal: halaman 45 terlipat)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!activeLoanInfo}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Proses Pengembalian, Cetak & Unduh Bukti</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Active Loan details preview */}
          <div className="lg:col-span-5">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs h-full flex flex-col justify-between">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 pb-3 border-b border-slate-200">
                  Informasi Peminjaman Terkait
                </h3>

                {activeLoanInfo ? (
                  <div className="mt-4 space-y-3 text-xs">
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[10px] font-mono text-slate-500">No. Peminjaman</div>
                      <div className="font-bold text-slate-900">{activeLoanInfo.loan.nomorPeminjaman}</div>

                      <div className="mt-2 text-[10px] font-mono text-slate-500">Peminjam</div>
                      <div className="font-bold text-blue-900">{activeLoanInfo.loan.namaAnggota} ({activeLoanInfo.loan.nomorAnggota})</div>
                      <div className="text-[11px] text-slate-500">{activeLoanInfo.loan.kelas || 'Guru / Tendik'}</div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="text-[10px] font-mono text-slate-500">Judul Buku</div>
                      <div className="font-bold text-slate-900">{activeLoanInfo.item.judul}</div>
                      <div className="font-mono text-[11px] text-slate-600 mt-0.5">Barcode: {activeLoanInfo.item.barcode}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="p-2.5 bg-slate-100 rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500">Tgl Pinjam</div>
                        <div className="font-bold text-slate-800">{activeLoanInfo.item.tanggalPinjam}</div>
                      </div>
                      <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200">
                        <div className="text-[10px] text-rose-600">Jatuh Tempo</div>
                        <div className="font-bold text-rose-800">{activeLoanInfo.item.tanggalJatuhTempo}</div>
                      </div>
                    </div>

                    <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                      <div className="flex justify-between items-center font-bold">
                        <span className="text-amber-900">Keterlambatan:</span>
                        <span className={activeLoanInfo.overdueDays > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                          {activeLoanInfo.overdueDays} Hari
                        </span>
                      </div>
                      <div className="flex justify-between items-center mt-1 text-xs">
                        <span className="text-slate-600">Denda Terlambat:</span>
                        <span className="font-bold text-rose-700">Rp{activeLoanInfo.estimatedFine.toLocaleString('id-ID')}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    Scan barcode atau klik salah satu daftar buku dipinjam di sebelah kiri untuk melihat rincian.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Full-Width Table: Riwayat Pengembalian dengan Tombol Cetak & Unduh Struk */}
          <div className="lg:col-span-12 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h3 className="font-extrabold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  <span>Daftar & Riwayat Pengembalian Buku ({pengembalian.length} Pengembalian)</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Klik tombol <strong>Cetak</strong> atau <strong>Unduh PNG</strong> untuk mencetak atau mengunduh bukti pengembalian buku.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs">
                <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Rekap Pengembalian:</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleExportReturns('xlsx')}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReturns('csv')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">No. Pengembalian</th>
                    <th className="py-2.5 px-3">Peminjam</th>
                    <th className="py-2.5 px-3">Buku & Barcode</th>
                    <th className="py-2.5 px-3">Tgl Kembali & Kondisi</th>
                    <th className="py-2.5 px-3">Denda</th>
                    <th className="py-2.5 px-4 text-right">Menu Cetak & Unduh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pengembalian.map((ret) => (
                    <tr key={ret.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono font-bold text-emerald-900">{ret.nomorPengembalian}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{ret.namaAnggota}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{ret.judulBuku}</div>
                        <div className="font-mono text-[10px] text-emerald-700">{ret.barcode}</div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        <div>{ret.tanggalKembali}</div>
                        <span className="px-1.5 py-0.2 bg-slate-100 rounded text-[10px] font-bold">{ret.kondisiBuku}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold">
                        {ret.totalDenda > 0 ? (
                          <span className="text-rose-700">Rp{ret.totalDenda.toLocaleString('id-ID')}</span>
                        ) : (
                          <span className="text-emerald-700">Rp0 (Tepat)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintedLoan(null);
                              setPrintedFine(null);
                              setPrintedReturn(ret);
                            }}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                            title="Buka & Cetak Struk Bukti Pengembalian"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Cetak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadReturnReceiptPng(ret, settings)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Unduh Struk Pengembalian sebagai Gambar PNG"
                          >
                            <Download className="w-3 h-3" />
                            <span>Unduh PNG</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pengembalian.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 text-xs">
                        Belum ada riwayat transaksi pengembalian buku.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: PERPANJANGAN                                           */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'perpanjang' && (
        <div className="space-y-4">
          {/* Fast Barcode & Instant Search Card for Renewal */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-md uppercase tracking-wider">
                    PENCARIAN CEPAT PERPANJANGAN
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Scan Barcode atau Cari Cepat Buku & Anggota untuk Diperpanjang
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ketik <strong>Nama Peminjam, NIS/NIP, Nomor Anggota, Kelas, Judul Buku, atau Scan Barcode Eksemplar</strong> untuk memperpanjang masa pinjam (+{settings.lamaPeminjamanHari || 7} hari).
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1 text-xs self-start">
                <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export:</span>
                </span>
                <button
                  onClick={() => handleExportLoans('xlsx')}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1"
                  title="Unduh data peminjaman format Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={() => handleExportLoans('csv')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1"
                  title="Unduh data peminjaman format CSV"
                >
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Search & Filter Controls */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              <div className="md:col-span-6 relative">
                <BarcodeIcon className="w-4 h-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={renewSearchQuery}
                  onChange={(e) => handleQuickLookupRenew(e.target.value)}
                  placeholder="Scan barcode (EXP-...) atau ketik Nama Siswa/Guru, NIS, Kelas, Judul Buku..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-indigo-500"
                />
                {renewSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenewSearchQuery('');
                      setQuickRenewInput('');
                      setSelectedRenewEntry(null);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3">
                <select
                  value={renewClassFilter}
                  onChange={(e) => setRenewClassFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Kelas / Jabatan</option>
                  <option value="GURU_TENDIK">Guru & Tenaga Kependidikan</option>
                  {uniqueClasses.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls === 'Guru' || kls === 'Staff' ? kls : `Kelas ${kls}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={renewEligibilityFilter}
                  onChange={(e) =>
                    setRenewEligibilityFilter(e.target.value as 'ALL' | 'ELIGIBLE' | 'OVERDUE' | 'MAXED')
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status Pinjaman</option>
                  <option value="ELIGIBLE">Dapat Diperpanjang</option>
                  <option value="OVERDUE">Terlambat (Tidak Bisa)</option>
                  <option value="MAXED">Kuota Perpanjangan Habis</option>
                </select>
              </div>
            </div>

            {/* Selected / Quick Match Card for 1-Click Renewal */}
            {selectedRenewEntry && (
              <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-bold">
                      TERPILIH UNTUK PERPANJANGAN
                    </span>
                    <span className="font-mono font-bold text-indigo-950">
                      {selectedRenewEntry.loan.nomorPeminjaman}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 text-sm">
                    {selectedRenewEntry.item.judul}{' '}
                    <span className="font-mono text-xs text-indigo-700">({selectedRenewEntry.item.barcode})</span>
                  </div>
                  <div className="text-slate-600">
                    Peminjam: <strong>{selectedRenewEntry.loan.namaAnggota}</strong> ({selectedRenewEntry.loan.nomorAnggota}) •{' '}
                    {selectedRenewEntry.loan.kelas || 'Guru/Tendik'} • Jatuh Tempo Saat Ini:{' '}
                    <strong className="text-rose-700">{selectedRenewEntry.item.tanggalJatuhTempo}</strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedRenewEntry(null)}
                    className="px-3 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl font-semibold hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  {isAdminOrPetugas && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenEditExtension(selectedRenewEntry.loan, selectedRenewEntry.item)
                        }
                        className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Edit Waktu Perpanjangan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenCancelModal(selectedRenewEntry.loan, selectedRenewEntry.item)
                        }
                        className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Batalkan Pinjaman</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={
                      new Date().toISOString().split('T')[0] > selectedRenewEntry.item.tanggalJatuhTempo ||
                      selectedRenewEntry.item.jumlahPerpanjangan >= (settings.maksimalPerpanjangan || 1)
                    }
                    onClick={() =>
                      handleRenew(
                        selectedRenewEntry.loan.id,
                        selectedRenewEntry.item.eksemplarId,
                        selectedRenewEntry.item.judul
                      )
                    }
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Konfirmasi Perpanjang (+{settings.lamaPeminjamanHari || 7} Hari)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Table of Active Borrowed Books for Renewal */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">
                Daftar Pinjaman Aktif ({filteredRenewItems.length} Eksemplar Ditampilkan)
              </span>
              <span className="text-[11px] text-slate-500">
                Maksimal perpanjangan: <strong>{settings.maksimalPerpanjangan || 1}x</strong> • Klik baris atau tombol Perpanjang
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">No. Transaksi</th>
                    <th className="py-3 px-3">Peminjam & Kelas</th>
                    <th className="py-3 px-3">Judul Buku & Barcode</th>
                    <th className="py-3 px-3">Tgl Pinjam & Jatuh Tempo</th>
                    <th className="py-3 px-3 text-center">Perpanjangan</th>
                    <th className="py-3 px-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRenewItems.map(({ loan, item, isOverdue, maxRenewReached }) => {
                    const isSelected = selectedRenewEntry?.item.idDetail === item.idDetail;

                    return (
                      <tr
                        key={item.idDetail}
                        onClick={() => setSelectedRenewEntry({ loan, item })}
                        className={`hover:bg-indigo-50/50 transition-colors cursor-pointer ${
                          isSelected ? 'bg-indigo-50/80' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-blue-900">{loan.nomorPeminjaman}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{loan.namaAnggota}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {loan.nomorAnggota} {loan.nisNip ? `• NIS/NIP: ${loan.nisNip}` : ''} •{' '}
                            <span className="font-sans font-semibold text-slate-700">
                              {loan.kelas || 'Guru / Tendik'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800 line-clamp-1">{item.judul}</div>
                          <div className="font-mono text-[10px] text-indigo-700 font-bold">{item.barcode}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-[11px] text-slate-500">Pinjam: {item.tanggalPinjam}</div>
                          <div className={`font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-900'}`}>
                            Tempo: {item.tanggalJatuhTempo} {isOverdue && '(Terlambat)'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              maxRenewReached
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.jumlahPerpanjangan} / {settings.maksimalPerpanjangan || 1}x
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={isOverdue || maxRenewReached}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRenew(loan.id, item.eksemplarId, item.judul);
                              }}
                              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-white border border-indigo-600 rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs transition-colors"
                              title={
                                isOverdue
                                  ? 'Tidak dapat diperpanjang otomatis karena terlambat (Gunakan Edit Waktu untuk koreksi Admin/Petugas)'
                                  : maxRenewReached
                                  ? 'Batas maksimal perpanjangan tercapai (Gunakan Edit Waktu untuk koreksi Admin/Petugas)'
                                  : 'Perpanjang masa pinjam sekarang'
                              }
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>
                                {isOverdue
                                  ? 'Terlambat'
                                  : maxRenewReached
                                  ? 'Kuota Habis'
                                  : `+${settings.lamaPeminjamanHari || 7} Hr`}
                              </span>
                            </button>

                            {isAdminOrPetugas && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditExtension(loan, item);
                                  }}
                                  className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Edit Waktu Perpanjangan / Tanggal Jatuh Tempo (Khusus Admin & Petugas)"
                                >
                                  <CalendarClock className="w-3 h-3" />
                                  <span>Edit Waktu</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenCancelModal(loan, item);
                                  }}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Batalkan Pinjaman Ini (Khusus Admin & Petugas)"
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>Batalkan</span>
                                </button>
                                {(() => {
                                  const memberObj = anggota.find((a) => a.id === loan.anggotaId);
                                  const waMessage = isOverdue
                                    ? `Halo *${loan.namaAnggota}* (${loan.kelas || 'Anggota Perpustakaan'}), kami dari *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}* mengingatkan bahwa peminjaman buku *"${item.judul}"* (Barcode: ${item.barcode}) telah melewati jatuh tempo pada *${item.tanggalJatuhTempo}*. Mohon segera dikembalikan ke perpustakaan. Terima kasih.`
                                    : `Halo *${loan.namaAnggota}* (${loan.kelas || 'Anggota Perpustakaan'}), pengingat dari *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}*: buku *"${item.judul}"* (${item.barcode}) memiliki jatuh tempo pengembalian pada *${item.tanggalJatuhTempo}*. Terima kasih.`;
                                  return (
                                    <a
                                      href={buildWhatsAppUrl(memberObj?.noHp, waMessage)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
                                      title="Kirim Pengingat Jatuh Tempo / Keterlambatan via WhatsApp"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span>WA</span>
                                    </a>
                                  );
                                })()}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredRenewItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        {activeLoansList.length === 0
                          ? 'Tidak ada peminjaman aktif saat ini.'
                          : 'Tidak ada data peminjaman yang cocok dengan kata kunci atau filter pencarian.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 4: DENDA & PEMBAYARAN                                     */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'denda' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Manajemen Denda Perpustakaan</h3>
              <p className="text-xs text-slate-500">
                Tarif denda keterlambatan: Rp{settings.tarifDendaPerHari.toLocaleString('id-ID')} / hari
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fineSearchQuery}
                  onChange={(e) => setFineSearchQuery(e.target.value)}
                  placeholder="Cari peminjam, nomor denda..."
                  className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-amber-500 w-52"
                />
                {fineSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setFineSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={fineStatusFilter}
                onChange={(e) => setFineStatusFilter(e.target.value as 'ALL' | 'BELUM_LUNAS' | 'LUNAS')}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Status</option>
                <option value="BELUM_LUNAS">Belum Lunas</option>
                <option value="LUNAS">Lunas</option>
              </select>
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1 text-xs">
                <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export:</span>
                </span>
                <button
                  onClick={() => handleExportFines('xlsx')}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1"
                  title="Unduh data denda format Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={() => handleExportFines('csv')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1"
                  title="Unduh data denda format CSV"
                >
                  <span>CSV</span>
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">No. Denda & Tgl</th>
                  <th className="py-3 px-3">Peminjam</th>
                  <th className="py-3 px-3">Jenis & Keterangan</th>
                  <th className="py-3 px-3">Total Denda</th>
                  <th className="py-3 px-3">Dibayar</th>
                  <th className="py-3 px-3">Sisa Denda</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFines.map((d) => {
                  const statusColor =
                    d.status === 'LUNAS'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : d.status === 'SEBAGIAN'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-slate-900">{d.nomorDenda}</div>
                        <div className="text-[10px] text-slate-500">{d.tanggalDenda}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{d.namaAnggota}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800">{d.jenisDenda}</span>
                        <div className="text-[10px] text-slate-500 line-clamp-1">{d.keterangan}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        Rp{d.besarDenda.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 font-mono text-emerald-700">
                        Rp{d.dendaDibayar.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-rose-700">
                        Rp{d.sisaDenda.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusColor}`}>
                          {d.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {d.status !== 'LUNAS' && (
                            <>
                              <button
                                onClick={() => handleOpenPayFine(d)}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold shadow-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Coins className="w-3 h-3" />
                                <span>Bayar</span>
                              </button>
                              {(() => {
                                const memberObj = anggota.find((a) => a.id === d.anggotaId);
                                const waMsg = `Halo *${d.namaAnggota}*, informasi dari *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}*: terdapat tagihan denda perpustakaan (${d.nomorDenda} - ${d.jenisDenda}) sebesar *Rp${d.sisaDenda.toLocaleString('id-ID')}* (${d.keterangan}). Mohon diselesaikan di ruang perpustakaan. Terima kasih.`;
                                return (
                                  <a
                                    href={buildWhatsAppUrl(memberObj?.noHp, waMsg)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 rounded text-[11px] font-bold flex items-center gap-1"
                                    title="Kirim Pengingat Denda via WhatsApp"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>WA</span>
                                  </a>
                                );
                              })()}
                            </>
                          )}
                          <button
                            onClick={() => setPrintedFine(d)}
                            className="p-1 text-slate-500 hover:text-blue-600 rounded"
                            title="Cetak Bukti Kuitansi Denda"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredFines.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                      Tidak ada catatan denda yang ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 5: PEMBATALAN PINJAMAN & EDIT WAKTU PERPANJANGAN          */}
      {/* (KHUSUS ADMIN & PETUGAS)                                      */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'kelola_koreksi' && isAdminOrPetugas && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-rose-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded-md text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>OTORITAS KHUSUS ADMIN & PETUGAS</span>
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Pembatalan Pinjaman & Edit Waktu Perpanjangan
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Kelola pembatalan transaksi peminjaman (salah scan / batal pinjam) serta atur ulang tanggal jatuh tempo dan durasi waktu perpanjangan secara fleksibel.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manageLoanSearch}
                    onChange={(e) => setManageLoanSearch(e.target.value)}
                    placeholder="Cari No. Pinjam, Nama, NIS/NIP, Judul, Barcode..."
                    className="pl-8 pr-7 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:bg-white focus:outline-rose-500 w-64"
                  />
                  {manageLoanSearch && (
                    <button
                      type="button"
                      onClick={() => setManageLoanSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={manageStatusFilter}
                  onChange={(e) => setManageStatusFilter(e.target.value as 'ALL' | 'AKTIF' | 'SELESAI')}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="AKTIF">Pinjaman Aktif</option>
                  <option value="ALL">Semua Transaksi</option>
                  <option value="SELESAI">Sudah Selesai</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">No. Pinjam & Status</th>
                    <th className="py-3 px-3">Peminjam</th>
                    <th className="py-3 px-3">Buku & Barcode</th>
                    <th className="py-3 px-3">Tgl Pinjam & Jatuh Tempo</th>
                    <th className="py-3 px-3 text-center">Perpanjangan</th>
                    <th className="py-3 px-4 text-right">Menu Koreksi (Admin/Petugas)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {peminjaman
                    .filter((loan) => {
                      if (manageStatusFilter !== 'ALL' && loan.status !== manageStatusFilter) return false;
                      const q = manageLoanSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        loan.nomorPeminjaman.toLowerCase().includes(q) ||
                        loan.namaAnggota.toLowerCase().includes(q) ||
                        loan.nomorAnggota.toLowerCase().includes(q) ||
                        (loan.nisNip && loan.nisNip.toLowerCase().includes(q)) ||
                        (loan.kelas && loan.kelas.toLowerCase().includes(q)) ||
                        loan.items.some(
                          (i) =>
                            i.judul.toLowerCase().includes(q) ||
                            i.barcode.toLowerCase().includes(q)
                        )
                      );
                    })
                    .flatMap((loan) =>
                      loan.items.map((item) => ({ loan, item }))
                    )
                    .map(({ loan, item }) => {
                      const today = new Date().toISOString().split('T')[0];
                      const isOverdue = item.status === 'DIPINJAM' && today > item.tanggalJatuhTempo;

                      return (
                        <tr key={item.idDetail} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-blue-900">{loan.nomorPeminjaman}</div>
                            <span
                              className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                item.status === 'DIPINJAM'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900">{loan.namaAnggota}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {loan.nomorAnggota} {loan.nisNip ? `• ${loan.nisNip}` : ''} • {loan.kelas || 'Guru/Tendik'}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{item.judul}</div>
                            <div className="font-mono text-[10px] text-indigo-700 font-bold">{item.barcode}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-[11px] text-slate-500">Pinjam: {item.tanggalPinjam}</div>
                            <div className={`font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-900'}`}>
                              Tempo: {item.tanggalJatuhTempo} {isOverdue ? '(Terlambat)' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-full text-[10px] font-bold">
                              {item.jumlahPerpanjangan}x Diperpanjang
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleOpenEditExtension(loan, item)}
                                className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                                title="Edit Waktu Perpanjangan / Ubah Tanggal Jatuh Tempo"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                <span>Edit Waktu Perpanjangan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenCancelModal(loan, item)}
                                className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                                title="Batalkan Pinjaman Ini & Kembalikan Status Buku ke Tersedia"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Batalkan Pinjaman</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                  {peminjaman.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        Belum ada data transaksi peminjaman untuk dikelola.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 5: ANTREAN PEMESANAN / RESERVASI BUKU OPAC                 */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'reservasi' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-violet-50/80 via-white to-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-violet-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                  RESERVASI OPAC
                </span>
                <h3 className="font-extrabold text-sm text-slate-900">
                  Daftar Antrean Pemesanan Buku (Reservasi Katalog OPAC)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Buku yang sedang dipinjam orang lain dan telah dipesan siswa/pemustaka otomatis masuk antrean prioritas saat dikembalikan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reservasiSearch}
                  onChange={(e) => setReservasiSearch(e.target.value)}
                  placeholder="Cari nama siswa, NIS, judul buku..."
                  className="pl-8 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-xs w-56 focus:outline-violet-500"
                />
                {reservasiSearch && (
                  <button
                    type="button"
                    onClick={() => setReservasiSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Hapus pencarian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={reservasiStatusFilter}
                onChange={(e) => setReservasiStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="ALL">Semua Status ({reservasiBuku.length})</option>
                <option value="MENUNGGU_ANTREAN">Menunggu Antrean</option>
                <option value="SIAP_DIAMBIL">Siap Diambil</option>
                <option value="SELESAI_DIPINJAM">Selesai Dipinjam</option>
                <option value="DIBATALKAN">Dibatalkan</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-extrabold tracking-wider">
                  <th className="py-3 px-4">No. Reservasi & Antrean</th>
                  <th className="py-3 px-4">Pemustaka / Siswa</th>
                  <th className="py-3 px-4">Judul Buku & Lokasi</th>
                  <th className="py-3 px-4">Tgl Pesan & Estimasi</th>
                  <th className="py-3 px-4 text-center">Status Reservasi</th>
                  <th className="py-3 px-4 text-right">Tindak Lanjut Sirkulasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reservasiBuku
                  .filter((r) => {
                    if (reservasiStatusFilter !== 'ALL' && r.status !== reservasiStatusFilter) return false;
                    const q = reservasiSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      r.nomorReservasi.toLowerCase().includes(q) ||
                      r.namaAnggota.toLowerCase().includes(q) ||
                      r.nomorAnggota.toLowerCase().includes(q) ||
                      r.nisNip.toLowerCase().includes(q) ||
                      r.judulBuku.toLowerCase().includes(q) ||
                      (r.kelasJabatan && r.kelasJabatan.toLowerCase().includes(q))
                    );
                  })
                  .map((rsv) => {
                    const bookExemplars = eksemplar.filter((e) => e.bukuId === rsv.bukuId);
                    const availEx = bookExemplars.find((e) => e.status === 'TERSEDIA');
                    const memberObj = anggota.find((a) => a.id === rsv.anggotaId);

                    return (
                      <tr key={rsv.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-violet-900">{rsv.nomorReservasi}</div>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-violet-100 text-violet-800 font-extrabold text-[10px]">
                            Antrean #{rsv.urutanAntrean}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{rsv.namaAnggota}</div>
                          <div className="text-[11px] text-slate-500">
                            {rsv.jenisAnggota} • Kelas/Jabatan: <strong>{rsv.kelasJabatan || '-'}</strong>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {rsv.nomorAnggota} / NIS: {rsv.nisNip}
                            {rsv.noHp ? ` • WA: ${rsv.noHp}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 line-clamp-1">{rsv.judulBuku}</div>
                          <div className="text-[11px] text-slate-500">
                            Pengarang: {rsv.pengarang || '-'} • DDC: {rsv.klasifikasiDdc || '-'}
                          </div>
                          {rsv.barcodeSiapDiambil && (
                            <div className="mt-0.5 text-[10px] font-mono font-bold text-emerald-700">
                              Eksemplar Siap: {rsv.barcodeSiapDiambil}
                            </div>
                          )}
                          {rsv.catatanPemustaka && (
                            <div className="mt-1 text-[10px] italic text-slate-500">
                              Catatan: "{rsv.catatanPemustaka}"
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px]">
                          <div>
                            Dipesan: <strong>{rsv.tanggalReservasi}</strong>
                          </div>
                          <div className="text-slate-500">
                            Estimasi Tersedia: <strong>{rsv.estimasiTersedia || '-'}</strong>
                          </div>
                          {rsv.batasAmbil && rsv.status === 'SIAP_DIAMBIL' && (
                            <div className="text-emerald-700 font-bold">
                              Batas Ambil: {rsv.batasAmbil}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                              rsv.status === 'SIAP_DIAMBIL'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : rsv.status === 'MENUNGGU_ANTREAN'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : rsv.status === 'SELESAI_DIPINJAM'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {rsv.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {(rsv.status === 'SIAP_DIAMBIL' || rsv.status === 'MENUNGGU_ANTREAN') &&
                              availEx &&
                              memberObj && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMember(memberObj);
                                    setMemberInput(`${memberObj.nomorAnggota} - ${memberObj.nama}`);
                                    setLoanCart([availEx]);
                                    setLoanNote(`Pemenuhan Reservasi OPAC ${rsv.nomorReservasi}`);
                                    setActiveTab('pinjam');
                                    setSuccessMsg(
                                      `Data anggota ${memberObj.nama} dan eksemplar ${availEx.barcode} (${rsv.judulBuku}) telah dimasukkan ke Keranjang Pinjam. Klik Proses Peminjaman untuk menyelesaikan.`
                                    );
                                  }}
                                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                                  title="Proses langsung ke Keranjang Peminjaman"
                                >
                                  <BookDown className="w-3.5 h-3.5" />
                                  <span>Proses Pinjam</span>
                                </button>
                              )}

                            {rsv.status === 'MENUNGGU_ANTREAN' && availEx && (
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    db.updateBookReservationStatus(
                                      rsv.id,
                                      'SIAP_DIAMBIL',
                                      `Eksemplar ${availEx.barcode} siap diambil`
                                    );
                                    setSuccessMsg(
                                      `Status reservasi ${rsv.nomorReservasi} (${rsv.namaAnggota}) diubah menjadi SIAP DIAMBIL.`
                                    );
                                  } catch (err: any) {
                                    setErrorMsg(err.message);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Tandai Siap Ambil
                              </button>
                            )}

                            {(rsv.status === 'MENUNGGU_ANTREAN' || rsv.status === 'SIAP_DIAMBIL') && (
                              <>
                                <a
                                  href={buildWhatsAppUrl(
                                    rsv.noHp || memberObj?.noHp,
                                    rsv.status === 'SIAP_DIAMBIL'
                                      ? `Halo *${rsv.namaAnggota}* (${rsv.kelasJabatan || 'Anggota'}), buku pesanan OPAC Anda *"${rsv.judulBuku}"* (No. Reservasi: *${rsv.nomorReservasi}*) kini *SIAP DIAMBIL* di *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}*${rsv.batasAmbil ? ` sebelum tanggal *${rsv.batasAmbil}*` : ''}. Silakan datang ke meja sirkulasi. Terima kasih!`
                                      : `Halo *${rsv.namaAnggota}*, pesanan reservasi buku *"${rsv.judulBuku}"* (${rsv.nomorReservasi}) sedang dalam antrean #${rsv.urutanAntrean}. Kami akan menghubungi Anda segera setelah buku tersedia.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                  title="Hubungi Pemustaka via WhatsApp"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>Hubungi WA</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      db.cancelBookReservation(rsv.id, 'Dibatalkan melalui menu Sirkulasi');
                                      setSuccessMsg(`Reservasi ${rsv.nomorReservasi} berhasil dibatalkan.`);
                                    } catch (err: any) {
                                      setErrorMsg(err.message);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Batalkan
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                {reservasiBuku.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                      Belum ada antrean pemesanan (reservasi) buku dari katalog OPAC.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: PENGINGAT WHATSAPP TERLAMBAT */}
      {activeTab === 'pengingat_wa' && (
        <OverdueWhatsAppCenter
          peminjaman={peminjaman}
          anggota={anggota}
          denda={denda}
          settings={settings}
        />
      )}
        </div>
      </div>

      {/* MODAL: PEMBATALAN PINJAMAN (KHUSUS ADMIN & PETUGAS) */}
      {cancelModalLoan && isAdminOrPetugas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-rose-700 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-200" />
                <div>
                  <h3 className="font-bold text-sm">Pembatalan Transaksi Pinjaman</h3>
                  <p className="text-[11px] text-rose-200">
                    {cancelModalLoan.nomorPeminjaman} • Otoritas Admin & Petugas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalLoan(null)}
                className="text-rose-200 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecuteCancelLoan} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Peminjam:</span>
                  <span className="font-bold text-slate-900">
                    {cancelModalLoan.namaAnggota} ({cancelModalLoan.nomorAnggota})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tanggal Pinjam:</span>
                  <span className="font-semibold">{cancelModalLoan.tanggalPinjam}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jumlah Buku:</span>
                  <span className="font-bold text-rose-800">{cancelModalLoan.items.length} Eksemplar</span>
                </div>
              </div>

              {cancelModalLoan.items.length > 1 && (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700">Pilih Cakupan Pembatalan</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCancelScope('ALL')}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        cancelScope === 'ALL'
                          ? 'bg-rose-50 border-rose-500 text-rose-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <div>Seluruh Transaksi</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        Batalkan semua ({cancelModalLoan.items.length} buku)
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancelScope('ITEM')}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        cancelScope === 'ITEM'
                          ? 'bg-rose-50 border-rose-500 text-rose-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <div>Satu Buku Saja</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        Pilih 1 eksemplar tertentu
                      </div>
                    </button>
                  </div>

                  {cancelScope === 'ITEM' && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pilih Buku yang Dibatalkan
                      </label>
                      <select
                        value={cancelExemplarId}
                        onChange={(e) => setCancelExemplarId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                      >
                        {cancelModalLoan.items.map((it) => (
                          <option key={it.idDetail} value={it.eksemplarId}>
                            {it.judul} ({it.barcode})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Alasan Pembatalan Pinjaman (Dicatat di Audit Log)
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Misal: Salah scan buku / Siswa batal meminjam"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-rose-500"
                />
              </div>

              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                Status eksemplar buku akan langsung dikembalikan menjadi <strong>TERSEDIA</strong> di rak tanpa denda.
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModalLoan(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Konfirmasi Batalkan Pinjaman</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT WAKTU PERPANJANGAN / TANGGAL JATUH TEMPO (KHUSUS ADMIN & PETUGAS) */}
      {editExtensionTarget && isAdminOrPetugas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-amber-600 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-100" />
                <div>
                  <h3 className="font-bold text-sm">Edit Waktu Perpanjangan & Jatuh Tempo</h3>
                  <p className="text-[11px] text-amber-100">
                    {editExtensionTarget.loan.nomorPeminjaman} • Otoritas Admin & Petugas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditExtensionTarget(null)}
                className="text-amber-100 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecuteEditExtension} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Peminjam:</span>
                  <span className="font-bold text-slate-900">
                    {editExtensionTarget.loan.namaAnggota} ({editExtensionTarget.loan.nomorAnggota})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Buku & Barcode:</span>
                  <span className="font-bold text-indigo-900">
                    {editExtensionTarget.item.judul} ({editExtensionTarget.item.barcode})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jatuh Tempo Sebelumnya:</span>
                  <span className="font-mono font-bold text-rose-700">
                    {editExtensionTarget.item.tanggalJatuhTempo}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Pilih Cepat Durasi Waktu Perpanjangan:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[3, 5, 7, 14, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        handleApplyExtensionOffsetDays(days, false);
                        setEditRenewCount((prev) => Math.max(1, prev));
                      }}
                      className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      +{days} Hari dari Tempo
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      handleApplyExtensionOffsetDays(settings.lamaPeminjamanHari || 7, true);
                      setEditRenewCount((prev) => prev + 1);
                    }}
                    className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    +{settings.lamaPeminjamanHari || 7} Hari dari Hari Ini
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Pinjam</label>
                  <input
                    type="date"
                    value={editPinjamDate}
                    onChange={(e) => setEditPinjamDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-amber-900 mb-1">
                    Tgl Jatuh Tempo Baru *
                  </label>
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 border-2 border-amber-400 bg-amber-50/40 rounded-lg text-xs font-bold text-slate-900 focus:outline-amber-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Hitungan Perpanjangan (x)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={editRenewCount}
                    onChange={(e) => setEditRenewCount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Perpanjangan / Koreksi Waktu
                </label>
                <input
                  type="text"
                  value={editExtensionNote}
                  onChange={(e) => setEditExtensionNote(e.target.value)}
                  placeholder="Opsional (misal: Perpanjangan khusus persiapan olimpiade / dispensasi guru)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditExtensionTarget(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan Waktu Perpanjangan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BAYAR DENDA */}
      {selectedFineToPay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-emerald-800 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">Pembayaran Denda Perpustakaan</h3>
                <p className="text-[11px] text-emerald-200">{selectedFineToPay.nomorDenda}</p>
              </div>
              <button
                onClick={() => setSelectedFineToPay(null)}
                className="text-emerald-200 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleExecutePayment} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Peminjam:</span>
                  <span className="font-bold text-slate-900">{selectedFineToPay.namaAnggota}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Tagihan:</span>
                  <span className="font-mono font-bold">Rp{selectedFineToPay.besarDenda.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Sisa Tanggungan:</span>
                  <span className="font-mono font-bold text-rose-600">Rp{selectedFineToPay.sisaDenda.toLocaleString('id-ID')}</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nominal Pembayaran Sekarang (Rp) *</label>
                <input
                  type="number"
                  min="1000"
                  max={selectedFineToPay.sisaDenda}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-emerald-800 focus:outline-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedFineToPay(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs"
                >
                  Proses Pembayaran & Cetak Kuitansi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINT PREVIEW MODAL / DIALOG */}
      {(printedLoan || printedReturn || printedFine) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 max-w-md w-full overflow-hidden p-5 my-6">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-800">Preview Cetak Dokumen Transaksi</h3>
              <button
                onClick={() => {
                  setPrintedLoan(null);
                  setPrintedReturn(null);
                  setPrintedFine(null);
                }}
                className="text-slate-400 hover:text-slate-800 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="bg-slate-100 p-4 rounded-xl max-h-[60vh] overflow-y-auto flex justify-center">
              {printedLoan && <BuktiPeminjamanSlip peminjaman={printedLoan} settings={settings} />}
              {printedReturn && <BuktiPengembalianSlip pengembalian={printedReturn} settings={settings} />}
              {printedFine && <BuktiPembayaranDendaSlip denda={printedFine} settings={settings} />}
            </div>

            <div className="mt-4 flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => {
                  setPrintedLoan(null);
                  setPrintedReturn(null);
                  setPrintedFine(null);
                }}
                className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (printedLoan) downloadLoanReceiptPng(printedLoan, settings);
                    else if (printedReturn) downloadReturnReceiptPng(printedReturn, settings);
                    else if (printedFine) downloadFineReceiptPng(printedFine, settings);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Bukti (PNG)</span>
                </button>
                <button
                  onClick={() => {
                    if (printedLoan) printLoanReceiptIdentical(printedLoan, settings);
                    else if (printedReturn) printReturnReceiptIdentical(printedReturn, settings);
                    else if (printedFine) printFineReceiptIdentical(printedFine, settings);
                    else executeReliablePrint('printable-area', 'Bukti Transaksi Sirkulasi SMASA');
                  }}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak (Print)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CAMERA BARCODE & QR SCANNER MODAL */}
      <CameraBarcodeScannerModal
        isOpen={cameraScanTarget !== null}
        onClose={() => setCameraScanTarget(null)}
        onScanSuccess={(decodedCode) => {
          const clean = decodedCode.trim();
          if (cameraScanTarget === 'member') {
            handleLookupMember(clean);
          } else if (cameraScanTarget === 'book_loan') {
            const matchedEx = eksemplar.find(
              (item) =>
                item.barcode.toLowerCase() === clean.toLowerCase() ||
                item.nomorInduk.toLowerCase() === clean.toLowerCase() ||
                item.id.toLowerCase() === clean.toLowerCase()
            );
            if (matchedEx) {
              addExemplarToCartDirect(matchedEx);
            } else {
              setBarcodeInput(clean);
              setErrorMsg(`Barcode "${clean}" tidak ditemukan di daftar eksemplar.`);
            }
          } else if (cameraScanTarget === 'book_return') {
            handleLookupReturnBarcode(clean);
          }
        }}
        title={
          cameraScanTarget === 'member'
            ? 'Scan Kamera — Kartu Anggota (KTA)'
            : cameraScanTarget === 'book_return'
            ? 'Scan Kamera — Pengembalian Buku'
            : 'Scan Kamera — Barcode Buku Pinjaman'
        }
        subtitle={
          cameraScanTarget === 'member'
            ? 'Arahkan kamera ke QR Code atau Barcode Kartu Anggota'
            : 'Arahkan kamera ke label Barcode Eksemplar Buku (EXP-...)'
        }
        continuous={cameraScanTarget === 'book_loan'}
      />

      {/* INVISIBLE PRINT CONTAINER FOR PRINTING ON PRINTER */}
      <div id="printable-area" className="print-only">
        {printedLoan && <BuktiPeminjamanSlip peminjaman={printedLoan} settings={settings} />}
        {printedReturn && <BuktiPengembalianSlip pengembalian={printedReturn} settings={settings} />}
        {printedFine && <BuktiPembayaranDendaSlip denda={printedFine} settings={settings} />}
      </div>
    </div>
  );
};
