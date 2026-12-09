import React, { useState, useEffect } from 'react';
import {
  X,
  BookOpen,
  Edit2,
  Barcode as BarcodeIcon,
  Check,
  AlertCircle,
  ExternalLink,
  Layers,
  MapPin,
  Calendar,
  DollarSign,
  Tag,
  Building,
  User,
  Image as ImageIcon,
  ZoomIn,
  Trash2,
  BookCheck,
  CalendarClock,
  Clock,
  Users,
  Send,
  Sparkles,
  RefreshCw,
  Volume2,
  Lock,
  Unlock,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { Buku, Eksemplar, Pengarang, Penerbit, Kategori, Subjek, Rak, Anggota, ReservasiBuku } from '../types';
import { db, DatabaseState } from '../services/db';
import { BookCover, hasRealBookCover } from './BookCover';
import { ConfirmModal } from './ConfirmModal';
import { voiceNotifier } from '../utils/voiceNotifier';
import { resolveBookKategoriName, getKategoriBadgeStyle } from '../utils/kategoriHelper';

interface BookDetailModalProps {
  book: Buku | null;
  isOpen: boolean;
  onClose: () => void;
  dbState: DatabaseState;
  onEditBook?: (book: Buku) => void;
  onNavigateToBarcode?: (barcode: string) => void;
  isPublicDisplay?: boolean;
  onBorrowBook?: (book: Buku, exemplar?: Eksemplar) => void;
  currentMember?: Anggota | null;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  isOpen,
  onClose,
  dbState,
  onEditBook,
  onNavigateToBarcode,
  isPublicDisplay = false,
  onBorrowBook,
  currentMember,
}) => {
  const [isEditingCover, setIsEditingCover] = useState(false);
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isZoomCover, setIsZoomCover] = useState(false);
  const [exemplarToDelete, setExemplarToDelete] = useState<Eksemplar | null>(null);

  // State untuk Pemesanan / Reservasi Buku OPAC
  const [isReservationFormOpen, setIsReservationFormOpen] = useState(false);
  const [rsvIdentifier, setRsvIdentifier] = useState('');
  const [rsvMatchedMember, setRsvMatchedMember] = useState<Anggota | null>(null);
  const [rsvNoHp, setRsvNoHp] = useState('');
  const [rsvCatatan, setRsvCatatan] = useState('');
  const [isEnrichingBookInfo, setIsEnrichingBookInfo] = useState(false);
  const [isSearchingCovers, setIsSearchingCovers] = useState(false);
  const [isLockingBook, setIsLockingBook] = useState(false);
  const [coverCandidates, setCoverCandidates] = useState<
    Array<{ url: string; title: string; author: string; publisher: string; source: string; score?: number }>
  >([]);

  const isAdmin = dbState.currentUser?.role === 'ADMIN' || dbState.currentUser?.role === 'PETUGAS';

  // Auto-resolve logged-in student/member if available
  const resolvedActiveMember: Anggota | null = React.useMemo(() => {
    if (currentMember) return currentMember;
    const cu = dbState.currentUser;
    if (!cu) return null;
    const found = dbState.anggota.find(
      (a) =>
        (cu.anggotaId && a.id === cu.anggotaId) ||
        (cu.nisNip && a.nisNip.toLowerCase() === cu.nisNip.toLowerCase()) ||
        a.nomorAnggota.toLowerCase() === cu.username.toLowerCase() ||
        a.nama.toLowerCase() === cu.nama.toLowerCase()
    );
    return found || null;
  }, [currentMember, dbState.currentUser, dbState.anggota]);

  useEffect(() => {
    if (resolvedActiveMember) {
      setRsvIdentifier(resolvedActiveMember.nisNip || resolvedActiveMember.nomorAnggota);
      setRsvMatchedMember(resolvedActiveMember);
      setRsvNoHp(resolvedActiveMember.noHp || '');
    } else {
      setRsvIdentifier('');
      setRsvMatchedMember(null);
      setRsvNoHp('');
    }
    setIsReservationFormOpen(false);
    setSaveSuccessMsg('');
    setErrorMessage('');
    setCoverCandidates([]);
    setIsEditingCover(false);
  }, [book?.id, isOpen, resolvedActiveMember]);

  if (!isOpen || !book) return null;

  // Always read latest reactive book record from dbState so enrich/cover/lock updates reflect immediately
  const liveBook = dbState.buku.find((b) => b.id === book.id) || book;
  const isInfoLocked = Boolean(liveBook.infoLocked);

  const { pengarang, penerbit, kategori, subjek, rak, eksemplar, anggota } = dbState;
  const reservasiList: ReservasiBuku[] = dbState.reservasiBuku || [];

  const handleLookupRsvMember = (val: string) => {
    setRsvIdentifier(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setRsvMatchedMember(null);
      return;
    }
    const extracted = trimmed.startsWith('SMASA-KTA|') ? trimmed.split('|')[1] || trimmed : trimmed;
    const clean = extracted.toLowerCase();
    const cleanNoSpace = clean.replace(/\s+/g, '');
    const found = anggota.find(
      (a) =>
        a.id.toLowerCase() === clean ||
        a.nomorAnggota.toLowerCase() === clean ||
        a.nisNip.toLowerCase() === clean ||
        a.nisNip.replace(/\s+/g, '').toLowerCase() === cleanNoSpace ||
        (a.nisn && a.nisn.toLowerCase() === clean) ||
        a.nama.toLowerCase() === clean
    );
    if (found) {
      setRsvMatchedMember(found);
      if (found.noHp && !rsvNoHp) setRsvNoHp(found.noHp);
    } else {
      setRsvMatchedMember(null);
    }
  };

  const handleSubmitReservation = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSaveSuccessMsg('');

    try {
      const targetMember = resolvedActiveMember || rsvMatchedMember;
      const created = db.createBookReservation({
        bukuId: book.id,
        anggotaId: targetMember?.id,
        anggotaIdentifier: rsvIdentifier.trim(),
        noHp: rsvNoHp.trim(),
        catatanPemustaka: rsvCatatan.trim(),
      });

      const msg = `Pemesanan Buku (Reservasi) Berhasil! Nomor Reservasi: ${created.nomorReservasi} (Antrean #${created.urutanAntrean}). Estimasi buku tersedia: ${created.estimasiTersedia || '-'}.`;
      setSaveSuccessMsg(msg);
      setIsReservationFormOpen(false);
      setRsvCatatan('');
      voiceNotifier.notify({
        type: 'success',
        title: 'Reservasi Buku Berhasil',
        message: msg,
        voiceText: `Pemesanan buku ${book.judul} atas nama ${created.namaAnggota} berhasil dicatat pada antrean nomor ${created.urutanAntrean}.`,
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memproses reservasi buku.');
    }
  };

  const handleConfirmDeleteExemplar = () => {
    if (!exemplarToDelete) return;
    try {
      db.deleteExemplar(exemplarToDelete.id);
      setSaveSuccessMsg(`Eksemplar ${exemplarToDelete.barcode} berhasil dihapus.`);
      setTimeout(() => setSaveSuccessMsg(''), 4000);
      setExemplarToDelete(null);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menghapus eksemplar.');
      setTimeout(() => setErrorMessage(''), 5000);
      setExemplarToDelete(null);
    }
  };

  const author = pengarang.find((p: Pengarang) => p.id === liveBook.pengarangId);
  const publisher = penerbit.find((p: Penerbit) => p.id === liveBook.penerbitId);
  const katName = resolveBookKategoriName(liveBook, kategori);
  const kat = kategori.find((k: Kategori) => k.id === liveBook.kategoriId) || { id: liveBook.kategoriId, nama: katName, kode: 'KAT' };
  const sbj = subjek.find((s: Subjek) => s.id === liveBook.subjekId);

  // Filter physical exemplars for this book
  const bookExemplars = eksemplar.filter((e: Eksemplar) => e.bukuId === liveBook.id);
  const availableCount = bookExemplars.filter((e: Eksemplar) => e.status === 'TERSEDIA').length;
  const borrowedCount = bookExemplars.filter((e: Eksemplar) => e.status === 'DIPINJAM').length;
  const damagedCount = bookExemplars.filter((e: Eksemplar) => e.status === 'RUSAK').length;
  const firstAvailableExemplar = bookExemplars.find((e: Eksemplar) => e.status === 'TERSEDIA');

  // Active reservations queue for this book
  const activeBookReservations = reservasiList
    .filter((r) => r.bukuId === liveBook.id && (r.status === 'MENUNGGU' || r.status === 'SIAP_DIAMBIL'))
    .sort((a, b) => a.urutanAntrean - b.urutanAntrean || a.createdAt.localeCompare(b.createdAt));

  const earliestReturnDate = db.getEarliestReturnDateForBook(liveBook.id);

  const handleSaveCover = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      const cleaned = newCoverUrl.trim();
      await db.saveAndLockBook(liveBook.id, {
        coverUrl: cleaned,
        coverSource: cleaned ? 'Manual Admin' : '',
      });
      setSaveSuccessMsg('Cover buku berhasil diperbarui, disimpan permanen, dan dikunci!');
      setIsEditingCover(false);
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan cover buku.');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleApplyCoverCandidate = async (cand: { url: string; source: string }) => {
    setErrorMessage('');
    try {
      await db.saveAndLockBook(liveBook.id, {
        coverUrl: cand.url,
        coverSource: cand.source || 'Terverifikasi',
      });
      setSaveSuccessMsg(`Cover asli (${cand.source}) berhasil dipasang, disimpan permanen, dan dikunci!`);
      setTimeout(() => setSaveSuccessMsg(''), 4500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memasang cover buku.');
    }
  };

  const handleSearchCoversInModal = async () => {
    setIsSearchingCovers(true);
    setErrorMessage('');
    try {
      const params = new URLSearchParams({
        title: liveBook.judul,
        author: author?.nama && author.nama !== '-' ? author.nama : '',
        publisher: publisher?.nama && publisher.nama !== '-' ? publisher.nama : '',
        isbn: liveBook.isbn || '',
      });
      const res = await fetch(`/api/search-book-cover?${params.toString()}`);
      const json = await res.json();
      const items = Array.isArray(json?.results) ? json.results : [];
      setCoverCandidates(items);
      if (items.length === 0) {
        setErrorMessage('Cover asli yang benar-benar sesuai belum ditemukan. Anda bisa menempel URL cover manual.');
      } else if (!hasRealBookCover(liveBook.coverUrl)) {
        await db.saveAndLockBook(liveBook.id, {
          coverUrl: items[0].url,
          coverSource: items[0].source || 'Terverifikasi',
        });
        setSaveSuccessMsg(
          `Ditemukan ${items.length} cover asli terverifikasi. Cover paling sesuai (${items[0].source}) langsung dipasang & dikunci!`
        );
      } else {
        setSaveSuccessMsg(`Ditemukan ${items.length} pilihan cover asli terverifikasi. Klik salah satu untuk mengganti & mengunci.`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mencari cover asli.');
    } finally {
      setIsSearchingCovers(false);
    }
  };

  const handleToggleBookLock = async () => {
    setIsLockingBook(true);
    setErrorMessage('');
    try {
      const nextLocked = !isInfoLocked;
      await db.setBookInfoLocked(liveBook.id, nextLocked);
      setSaveSuccessMsg(
        nextLocked
          ? 'Info buku & cover berhasil disimpan permanen dan DIKUNCI (terlindungi dari penimpaan otomatis & sinkron ke cloud)!'
          : 'Kunci buku dibuka. Anda kini dapat memperbarui info buku atau mencari ulang cover.'
      );
      setTimeout(() => setSaveSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mengubah status kunci buku.');
    } finally {
      setIsLockingBook(false);
    }
  };

  const handleAutoEnrichInModal = async () => {
    setIsEnrichingBookInfo(true);
    setErrorMessage('');
    setSaveSuccessMsg('');
    try {
      const res = await fetch('/api/search-book-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judul: liveBook.judul,
          pengarang: author?.nama && author.nama !== '-' ? author.nama : '',
          penerbit: publisher?.nama && publisher.nama !== '-' ? publisher.nama : '',
          isbn: liveBook.isbn || '',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal mencari informasi buku otomatis.');
      }

      const info = json.data;
      if (Array.isArray(info.coverCandidates) && info.coverCandidates.length > 0) {
        setCoverCandidates(info.coverCandidates);
      }

      const savedAuthor = db.savePengarang(
        info.pengarang || author?.nama || 'Penulis SMASA',
        info.asalPengarang || author?.asal || 'Indonesia'
      );
      const savedPublisher = db.savePenerbit(
        info.penerbit || publisher?.nama || 'Penerbit SMASA',
        info.kotaPenerbit || publisher?.kota || 'Jakarta'
      );
      const matchedKat =
        kategori.find((k) => k.nama.toLowerCase().includes(String(info.kategori || '').toLowerCase())) ||
        kat ||
        kategori[0];
      const matchedSubj =
        subjek.find(
          (s) =>
            s.kodeDdc === info.klasifikasiDdc ||
            s.nama.toLowerCase().includes(String(info.subjek || '').toLowerCase())
        ) ||
        sbj ||
        subjek[0];

      let safeIsbn = liveBook.isbn;
      if (info.isbn && !dbState.buku.some((b) => b.id !== liveBook.id && b.isbn.trim() === String(info.isbn).trim())) {
        safeIsbn = String(info.isbn).trim();
      }

      // Always upgrade dummy/missing cover with verified authentic cover; keep existing authentic cover if already valid
      const resolvedCoverUrl = hasRealBookCover(info.coverUrl)
        ? info.coverUrl
        : hasRealBookCover(liveBook.coverUrl)
        ? liveBook.coverUrl
        : '';
      const resolvedCoverSource = hasRealBookCover(info.coverUrl)
        ? info.coverSource || 'Terverifikasi'
        : liveBook.coverSource || '';

      await db.saveAndLockBook(liveBook.id, {
        judul: info.judul || liveBook.judul,
        subjudul: info.subjudul || liveBook.subjudul || '',
        pengarangId: savedAuthor.id,
        penerbitId: savedPublisher.id,
        tahunTerbit: Number(info.tahunTerbit) || liveBook.tahunTerbit || new Date().getFullYear(),
        edisi: info.edisi || liveBook.edisi || 'Cetakan Ke-1',
        isbn: safeIsbn,
        klasifikasiDdc: info.klasifikasiDdc || liveBook.klasifikasiDdc || '000',
        kategoriId: matchedKat?.id || liveBook.kategoriId,
        subjekId: matchedSubj?.id || liveBook.subjekId,
        bahasa: info.bahasa || liveBook.bahasa || 'Indonesia',
        jumlahHalaman: Number(info.jumlahHalaman) || liveBook.jumlahHalaman || 240,
        deskripsiFisik: info.deskripsiFisik || liveBook.deskripsiFisik || '240 hlm. ; 21 cm',
        sumber: info.sumber || liveBook.sumber || 'Dana BOS Reguler',
        harga: Number(info.harga) || liveBook.harga || 75000,
        keterangan: info.keterangan || liveBook.keterangan || '',
        coverUrl: resolvedCoverUrl,
        coverSource: resolvedCoverSource,
      });

      const coverNote = hasRealBookCover(info.coverUrl)
        ? ` + cover asli terverifikasi (${info.coverSource || 'Sumber Resmi'})`
        : '';
      setSaveSuccessMsg(
        `Info bibliografi${coverNote} berhasil dilengkapi (akurasi ${info.matchConfidence || 'TINGGI'}), disimpan permanen & DIKUNCI ke server dan cloud!`
      );
      setTimeout(() => setSaveSuccessMsg(''), 6500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal melengkapi informasi buku otomatis.');
    } finally {
      setIsEnrichingBookInfo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe animate-in fade-in zoom-in-95 duration-150">
        {/* Header Modal */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-blue-900 to-indigo-950 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-white/10 rounded-xl text-amber-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-500/30 text-blue-200 border border-blue-400/30">
                  {liveBook.id}
                </span>
                <span className="text-[11px] text-blue-200 hidden sm:inline">Katalog Bibliografi Perpustakaan SMASA</span>
                {isInfoLocked && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 text-[10px] font-bold"
                    title={
                      liveBook.infoLockedAt
                        ? `Dikunci permanen oleh ${liveBook.infoLockedBy || 'Admin'} pada ${new Date(liveBook.infoLockedAt).toLocaleString('id-ID')}`
                        : 'Info & cover buku terkunci permanen'
                    }
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Terkunci Permanen</span>
                  </span>
                )}
              </div>
              <h3 className="font-extrabold text-sm sm:text-base leading-snug line-clamp-1">{liveBook.judul}</h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white/80 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Tutup detail buku"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 text-xs space-y-5 sm:space-y-6">
          {saveSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
              <button onClick={() => setSaveSuccessMsg('')} className="text-emerald-700 font-bold">✕</button>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button onClick={() => setErrorMessage('')} className="text-rose-700 font-bold">✕</button>
            </div>
          )}

          {/* Top Section: Cover + Book Info */}
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            {/* Left Column: Book Cover Display */}
            <div className="flex flex-col items-center sm:items-start shrink-0 w-full sm:w-auto">
              <div className="relative group">
                <BookCover
                  coverUrl={liveBook.coverUrl}
                  isbn={liveBook.isbn}
                  title={liveBook.judul}
                  author={author?.nama}
                  category={katName}
                  ddc={liveBook.klasifikasiDdc}
                  publisher={publisher?.nama}
                  year={liveBook.tahunTerbit}
                  pdfUrl={(liveBook as any).fileUrl || (liveBook as any).pdfUrl || (liveBook as any).file || (liveBook as any).attachment}
                  size="lg"
                  className="shadow-xl rounded-xl"
                  onClick={() => setIsZoomCover(true)}
                />
                <button
                  type="button"
                  onClick={() => setIsZoomCover(true)}
                  className="absolute bottom-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-lg text-[10px] flex items-center gap-1 shadow-md transition-all cursor-pointer"
                  title="Klik untuk perbesar cover"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Zoom</span>
                </button>
              </div>

              {/* Cover Status / Action */}
              <div className="mt-3 w-full text-center sm:text-left space-y-1.5">
                {hasRealBookCover(liveBook.coverUrl) ? (
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                    ✓ Cover Asli{liveBook.coverSource ? ` (${liveBook.coverSource})` : ''}
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                    📄 Cover Sementara (Belum Cover Asli)
                  </span>
                )}

                {!isPublicDisplay && isAdmin && (
                  <div className="pt-1 flex flex-col gap-1.5 items-center sm:items-start">
                    <button
                      type="button"
                      disabled={isSearchingCovers}
                      onClick={handleSearchCoversInModal}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {isSearchingCovers ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>{isSearchingCovers ? 'Mencari Cover Asli...' : 'Cari Cover Asli Sesuai Buku'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingCover(!isEditingCover);
                        setNewCoverUrl(liveBook.coverUrl || '');
                      }}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 underline flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{isEditingCover ? 'Tutup Edit Cover' : 'Ubah URL Cover Manual'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Verified Authentic Cover Candidates Picker */}
              {!isPublicDisplay && isAdmin && coverCandidates.length > 0 && (
                <div className="mt-3 p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl w-full max-w-[230px] space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-bold text-emerald-900">
                    <span>Pilihan Cover Asli ({coverCandidates.length})</span>
                    <button
                      type="button"
                      onClick={() => setCoverCandidates([])}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {coverCandidates.slice(0, 6).map((cand, idx) => {
                      const isActive = liveBook.coverUrl === cand.url;
                      return (
                        <button
                          key={`${cand.url}-${idx}`}
                          type="button"
                          onClick={() => handleApplyCoverCandidate(cand)}
                          className={`relative rounded-lg overflow-hidden border-2 bg-white p-0.5 transition-all cursor-pointer ${
                            isActive
                              ? 'border-emerald-600 ring-2 ring-emerald-400/50'
                              : 'border-slate-200 hover:border-blue-500'
                          }`}
                          title={`${cand.title} (${cand.source}${cand.score ? ` • cocok ${cand.score}%` : ''})`}
                        >
                          <img
                            src={cand.url}
                            alt={cand.title}
                            className="w-full h-16 object-cover rounded"
                            referrerPolicy="no-referrer"
                          />
                          {isActive && (
                            <span className="absolute top-0.5 right-0.5 bg-emerald-600 text-white rounded-full p-0.5">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[9px] text-emerald-800 leading-tight">
                    Klik gambar untuk langsung memasang, menyimpan & mengunci cover asli.
                  </p>
                </div>
              )}

              {/* Quick Cover Edit Form */}
              {!isPublicDisplay && isEditingCover && (
                <form
                  onSubmit={handleSaveCover}
                  className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 w-full max-w-[220px]"
                >
                  <label className="block text-[11px] font-bold text-slate-700">URL Gambar Cover:</label>
                  <input
                    type="url"
                    value={newCoverUrl}
                    onChange={(e) => setNewCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    autoFocus
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="submit"
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Simpan & Kunci
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await db.updateBook(liveBook.id, { coverUrl: '', coverSource: '' });
                        setNewCoverUrl('');
                        setSaveSuccessMsg('Cover berhasil direset.');
                        setIsEditingCover(false);
                        setTimeout(() => setSaveSuccessMsg(''), 3500);
                      }}
                      className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Reset Cover
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingCover(false)}
                      className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Right Column: Metadata Details */}
            <div className="flex-1 space-y-4 min-w-0">
              {/* Title & Classification Badges */}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 font-mono font-bold text-[10px] border border-blue-200">
                    DDC {liveBook.klasifikasiDdc || '000'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${getKategoriBadgeStyle(
                      katName
                    )}`}
                  >
                    {katName}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[10px]">
                    Bahasa {liveBook.bahasa || 'Indonesia'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                      availableCount > 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {availableCount} dari {bookExemplars.length} Eksemplar Tersedia
                  </span>
                  {activeBookReservations.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px] border border-amber-300 flex items-center gap-1">
                      <CalendarClock className="w-3 h-3 text-amber-700" />
                      <span>{activeBookReservations.length} Antrean Reservasi</span>
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">{liveBook.judul}</h2>
                {liveBook.subjudul && (
                  <p className="text-xs text-slate-500 italic mt-0.5">{liveBook.subjudul}</p>
                )}
              </div>

              {/* Information Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200/90 text-xs">
                <div className="flex items-start gap-2.5">
                  <User className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Pengarang / Penulis</span>
                    <strong className="text-slate-900">{author?.nama || '-'}</strong>
                    {author?.asal && <span className="text-slate-400 text-[10px] ml-1">({author.asal})</span>}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Building className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Penerbit & Kota</span>
                    <strong className="text-slate-900">{publisher?.nama || '-'}</strong>
                    {publisher?.kota && <span className="text-slate-400 text-[10px] ml-1">({publisher.kota})</span>}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Tahun Terbit & Cetakan/Edisi</span>
                    <span className="font-semibold text-slate-800">
                      Tahun {liveBook.tahunTerbit || '-'} • {liveBook.edisi || 'Cetakan ke-1'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Tag className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Nomor ISBN</span>
                    <span className="font-mono font-bold text-slate-900">{liveBook.isbn || 'Tidak Ada ISBN'}</span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Layers className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Deskripsi Fisik & Halaman</span>
                    <span className="text-slate-800">
                      {liveBook.jumlahHalaman ? `${liveBook.jumlahHalaman} halaman` : '-'} • {liveBook.deskripsiFisik || '21 cm'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <DollarSign className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Sumber & Harga Buku</span>
                    <span className="text-slate-800 font-semibold">
                      {liveBook.sumber || 'Dana BOS Sekolah'} • Rp{(liveBook.harga || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 sm:col-span-2 pt-2 border-t border-slate-200/80">
                  <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-slate-500 text-[11px] block">Lokasi Rak & Penempatan Koleksi</span>
                    <span className="font-bold text-teal-900">
                      {(() => {
                        const firstExp = bookExemplars[0];
                        const matchedRak = firstExp
                          ? rak.find((r: Rak) => r.id === firstExp.rakId)
                          : rak[0];
                        if (matchedRak) {
                          return `${matchedRak.namaRak} (${matchedRak.lokasi})`;
                        }
                        return firstExp?.rakId || 'Ruang Koleksi Utama Perpustakaan SMASA';
                      })()}
                    </span>
                    <span className="text-slate-500 text-[10px] ml-2">
                      • Subjek: <strong>{sbj?.nama || kat?.nama || 'Umum'}</strong> (DDC {liveBook.klasifikasiDdc || '000'})
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-700 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    <span>Sinopsis &amp; Ringkasan Isi Buku:</span>
                  </span>
                  {!isPublicDisplay && isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isEnrichingBookInfo || isInfoLocked}
                        onClick={handleAutoEnrichInModal}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                        title={
                          isInfoLocked
                            ? 'Buku ini terkunci permanen. Buka kunci terlebih dahulu jika ingin memperbarui otomatis.'
                            : 'Cari otomatis data bibliografi, sinopsis & cover asli terverifikasi lalu simpan & kunci permanen'
                        }
                      >
                        {isEnrichingBookInfo ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>
                          {isEnrichingBookInfo
                            ? 'Melengkapi Info & Cover...'
                            : isInfoLocked
                            ? 'Info Terkunci'
                            : 'Lengkapi Info, Cover Asli & Kunci'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isLockingBook}
                        onClick={handleToggleBookLock}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                          isInfoLocked
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                        title={
                          isInfoLocked
                            ? 'Klik untuk membuka kunci jika ingin mengedit atau memperbarui info buku'
                            : 'Simpan permanen ke server & cloud lalu kunci agar info & cover tidak hilang atau tertimpa'
                        }
                      >
                        {isInfoLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        <span>{isInfoLocked ? 'Buka Kunci' : 'Simpan & Kunci'}</span>
                      </button>
                    </div>
                  )}
                </div>
                <p className="leading-relaxed text-slate-600 text-justify">
                  {liveBook.keterangan && liveBook.keterangan.trim()
                    ? liveBook.keterangan
                    : `Buku "${liveBook.judul}" karya ${author?.nama || 'Penulis'} (${
                        publisher?.nama || 'Penerbit'
                      }, ${
                        liveBook.tahunTerbit || '-'
                      }) menyajikan pembahasan lengkap pada bidang ${
                        sbj?.nama || kat?.nama || 'ilmu pengetahuan dan literasi'
                      } (Klasifikasi DDC ${
                        liveBook.klasifikasiDdc || '000'
                      }) yang meliputi konsep utama, uraian materi/cerita secara mendalam, serta pengayaan wawasan bagi pembaca.`}
                </p>
              </div>
            </div>
          </div>

          {/* ================================================================= */}
          {/* SECTION: PEMESANAN BUKU (RESERVASI OPAC) & ANTREAN RESERVASI      */}
          {/* ================================================================= */}
          {(availableCount === 0 || isReservationFormOpen || activeBookReservations.length > 0) && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50/60 to-white border border-amber-200/90 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-xs shrink-0">
                    <CalendarClock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                        Layanan Pemesanan Buku (Reservasi Antrean OPAC)
                      </h4>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                        {activeBookReservations.length} Pemesan Aktif
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {availableCount === 0
                        ? `Seluruh eksemplar buku ini sedang dipinjam (Estimasi kembali terdekat: ${earliestReturnDate}). Siswa dapat memesan (reservasi) buku ini terlebih dahulu agar otomatis masuk antrean prioritas saat buku dikembalikan.`
                        : 'Anda dapat memesan buku ini terlebih dahulu atau melihat daftar antrean reservasi siswa.'}
                    </p>
                  </div>
                </div>

                {!isReservationFormOpen && (
                  <button
                    type="button"
                    onClick={() => setIsReservationFormOpen(true)}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    <CalendarClock className="w-4 h-4" />
                    <span>Pesan Buku Ini (Reservasi)</span>
                  </button>
                )}
              </div>

              {/* Form Input Reservasi Buku */}
              {isReservationFormOpen && (
                <form
                  onSubmit={handleSubmitReservation}
                  className="p-4 bg-white rounded-2xl border border-amber-300 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-extrabold text-amber-950 text-xs flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4 text-amber-600" />
                      <span>Formulir Pemesanan Buku (Reservasi Antrean Siswa)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsReservationFormOpen(false)}
                      className="text-[11px] font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Tutup Form ✕
                    </button>
                  </div>

                  {resolvedActiveMember ? (
                    <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-blue-700 block">
                          Identitas Pemesan (Login Aktif)
                        </span>
                        <strong className="text-slate-900 text-sm">{resolvedActiveMember.nama}</strong>
                        <span className="text-slate-600 ml-2 font-mono text-[11px]">
                          ({resolvedActiveMember.nisNip} • {resolvedActiveMember.kelas || resolvedActiveMember.jenisAnggota})
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-[11px]">
                        Antrean Berikutnya: #{activeBookReservations.length + 1}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                          NIS / Nomor Anggota (AGT-...) / Nama Siswa *
                        </label>
                        <input
                          type="text"
                          required
                          value={rsvIdentifier}
                          onChange={(e) => handleLookupRsvMember(e.target.value)}
                          placeholder="Ketik NIS (misal: 24001) atau No. KTA..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-amber-500"
                        />
                        {rsvMatchedMember ? (
                          <div className="mt-1 text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              Terdeteksi: {rsvMatchedMember.nama} ({rsvMatchedMember.kelas || rsvMatchedMember.jenisAnggota})
                            </span>
                          </div>
                        ) : rsvIdentifier.trim().length > 2 ? (
                          <div className="mt-1 text-[10px] text-amber-700">
                            Pastikan NIS atau Nomor Anggota sesuai data anggota perpustakaan.
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                          No. WhatsApp / Kontak Konfirmasi (Opsional)
                        </label>
                        <input
                          type="text"
                          value={rsvNoHp}
                          onChange={(e) => setRsvNoHp(e.target.value)}
                          placeholder="Contoh: 081234567890"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-amber-500"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {resolvedActiveMember && (
                      <div>
                        <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                          No. WhatsApp / Kontak Pemberitahuan
                        </label>
                        <input
                          type="text"
                          value={rsvNoHp}
                          onChange={(e) => setRsvNoHp(e.target.value)}
                          placeholder="Nomor WA aktif..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-amber-500"
                        />
                      </div>
                    )}
                    <div className={resolvedActiveMember ? '' : 'sm:col-span-2'}>
                      <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                        Catatan Pemesanan / Keperluan Belajar (Opsional)
                      </label>
                      <input
                        type="text"
                        value={rsvCatatan}
                        onChange={(e) => setRsvCatatan(e.target.value)}
                        placeholder="Contoh: Untuk tugas mata pelajaran / persiapan olimpiade..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-amber-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        Estimasi buku tersedia: <strong className="text-slate-800">{earliestReturnDate}</strong> • Urutan Antrean:{' '}
                        <strong className="text-amber-700">#{activeBookReservations.length + 1}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsReservationFormOpen(false)}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Konfirmasi Pesan Buku</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Daftar Antrean Reservasi untuk Buku Ini */}
              {activeBookReservations.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-700" />
                    <span>Daftar Antrean Pemesan Buku Ini ({activeBookReservations.length} Siswa/Anggota):</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeBookReservations.map((rsv, idx) => (
                      <div
                        key={rsv.id}
                        className="p-2.5 rounded-xl bg-white border border-amber-200/90 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[10px]">
                              Antrean #{idx + 1}
                            </span>
                            <strong className="text-slate-900 truncate">{rsv.namaAnggota}</strong>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Kelas: {rsv.kelas || rsv.jenisAnggota} • Tgl Pesan: {rsv.tanggalReservasi}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                            rsv.status === 'SIAP_DIAMBIL'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {rsv.status === 'SIAP_DIAMBIL' ? 'SIAP DIAMBIL' : 'MENUNGGU'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom Section: Physical Exemplars List */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarcodeIcon className="w-4 h-4 text-blue-600" />
                <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                  Daftar Eksemplar Fisik Buku ({bookExemplars.length} Buku)
                </h4>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-emerald-700 font-bold">{availableCount} Tersedia</span>
                <span>•</span>
                <span className="text-blue-700">{borrowedCount} Dipinjam</span>
                {damagedCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-rose-700">{damagedCount} Rusak</span>
                  </>
                )}
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto max-h-48">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Kode Eksemplar (Barcode)</th>
                      <th className="py-2.5 px-3">No. Inventaris</th>
                      <th className="py-2.5 px-3">Lokasi Rak</th>
                      <th className="py-2.5 px-3">Kondisi</th>
                      <th className="py-2.5 px-3">Status</th>
                      {!isPublicDisplay && <th className="py-2.5 px-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                    {bookExemplars.map((ex: Eksemplar) => {
                      const rakItem = rak.find((r: Rak) => r.id === ex.rakId);
                      return (
                        <tr key={ex.id} className="hover:bg-white transition-colors">
                          <td className="py-2 px-3 font-bold text-blue-900">{ex.barcode}</td>
                          <td className="py-2 px-3 font-semibold text-emerald-700">{ex.barcode}</td>
                          <td className="py-2 px-3 font-sans text-slate-800">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-blue-500" />
                              <span>{rakItem?.namaRak || ex.rakId}</span>
                            </span>
                          </td>
                          <td className="py-2 px-3 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                                ex.kondisi === 'BAIK'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {ex.kondisi}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                                ex.status === 'TERSEDIA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : ex.status === 'DIPINJAM'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {ex.status}
                            </span>
                          </td>
                          {!isPublicDisplay && (
                            <td className="py-2 px-3 text-right font-sans">
                              <div className="flex items-center justify-end gap-1.5">
                                {onNavigateToBarcode && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onNavigateToBarcode(ex.barcode);
                                      onClose();
                                    }}
                                    className="text-blue-600 hover:text-blue-800 hover:underline font-bold text-[10px]"
                                  >
                                    Cetak Barcode
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setExemplarToDelete(ex)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                                  title="Hapus Eksemplar Ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {bookExemplars.length === 0 && (
                      <tr>
                        <td colSpan={isPublicDisplay ? 5 : 6} className="py-6 text-center text-slate-400 font-sans text-xs">
                          Belum ada eksemplar fisik terdaftar untuk judul ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            Terdaftar sejak: {new Date(book.createdAt).toLocaleDateString('id-ID')}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tombol Pesan Buku (Reservasi) ketika buku sedang dipinjam orang lain */}
            {availableCount === 0 ? (
              <button
                type="button"
                onClick={() => setIsReservationFormOpen(true)}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Pesan Buku (Reservasi Antrean)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsReservationFormOpen(!isReservationFormOpen)}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
                <span>Reservasi</span>
              </button>
            )}

            {isPublicDisplay && onBorrowBook && availableCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onBorrowBook(book, firstAvailableExemplar);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <BookCheck className="w-4 h-4" />
                <span>Pinjam Buku</span>
              </button>
            )}

            {!isPublicDisplay && isAdmin && (
              <button
                type="button"
                disabled={isLockingBook}
                onClick={handleToggleBookLock}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                  isInfoLocked
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs'
                }`}
              >
                {isInfoLocked ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{isInfoLocked ? 'Terkunci Permanen (Buka)' : 'Simpan & Kunci Permanen'}</span>
              </button>
            )}

            {!isPublicDisplay && onEditBook && (
              <button
                type="button"
                onClick={() => {
                  onEditBook(liveBook);
                  onClose();
                }}
                className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Bibliografi</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Zoom Cover Modal */}
      {isZoomCover && (
        <div
          onClick={() => setIsZoomCover(false)}
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="max-w-md w-full flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <BookCover
              coverUrl={liveBook.coverUrl}
              isbn={liveBook.isbn}
              title={liveBook.judul}
              author={author?.nama}
              category={kat?.nama}
              ddc={liveBook.klasifikasiDdc}
              publisher={publisher?.nama}
              year={liveBook.tahunTerbit}
              pdfUrl={(liveBook as any).fileUrl || (liveBook as any).pdfUrl || (liveBook as any).file || (liveBook as any).attachment}
              size="xl"
              className="shadow-2xl rounded-2xl"
            />
            <button
              onClick={() => setIsZoomCover(false)}
              className="mt-4 px-4 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-full text-xs font-bold"
            >
              Tutup Zoom
            </button>
          </div>
        </div>
      )}
      {/* CONFIRM DELETE SINGLE EXEMPLAR MODAL */}
      {!isPublicDisplay && (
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
                    <span className="text-slate-500">Kode Eksemplar:</span>{' '}
                    <strong className="font-mono text-blue-900">{exemplarToDelete.barcode}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">No. Inventaris:</span>{' '}
                    <span className="font-mono font-semibold text-emerald-700">{exemplarToDelete.barcode}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Judul Buku:</span>{' '}
                    <span className="font-semibold text-slate-800">{book.judul}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Status Saat Ini:</span>{' '}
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
      )}
    </div>
  );
};
