import React, { useState } from 'react';
import {
  BookOpen,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Search,
  Barcode as BarcodeIcon,
  CreditCard,
  User as UserIcon,
  LogOut,
  Sparkles,
  ExternalLink,
  Plus,
  Trash2,
  Calendar,
  Check,
  Printer,
  History,
  Info,
  ShieldCheck,
  Camera,
  Upload,
  UserCheck,
  QrCode as QrCodeIcon,
  Download,
  MessageSquarePlus,
  Send,
  X,
  Menu,
  KeyRound,
  CalendarClock,
  BellRing,
} from 'lucide-react';
import { DatabaseState, db, formatMasaBerlakuDisplay } from '../services/db';
import { User, Anggota, Buku, Eksemplar, Peminjaman, PeminjamanItem, UserRole, Settings } from '../types';
import { BarcodeRenderer } from '../components/BarcodeRenderer';
import { KartuAnggota, KTA_TEMPLATES } from '../components/KartuAnggota';
import { QrMemberModal } from '../components/QrMemberModal';
import { MemberPhotoStudioModal } from '../components/MemberPhotoStudioModal';
import { BuktiPeminjamanSlip } from '../components/CetakBukti';
import { KopSurat } from '../components/KopSurat';
import { BookCover } from '../components/BookCover';
import { BookDetailModal } from '../components/BookDetailModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { RuangBacaVirtualSibi } from '../components/RuangBacaVirtualSibi';
import { FloatingChatButton } from '../components/FloatingChatButton';
import { MemberPhoto } from '../components/MemberPhoto';
import { hasOfficialMemberPhoto } from '../utils/memberPhotoHelper';
import {
  downloadLoanReceiptPng,
  downloadMemberCardPng,
  printMemberCardsIdentical,
  executeReliablePrint,
} from '../utils/printAndDownload';
import { voiceNotifier } from '../utils/voiceNotifier';

export type MandiriTab = 'koleksi' | 'ruangbaca' | 'profil' | 'kartu' | 'pinjam' | 'perpanjang' | 'riwayat' | 'request' | 'reservasi';

interface LayananMandiriViewProps {
  dbState: DatabaseState;
  currentUser: User;
  onLogout: () => void;
  onGoToPublic: () => void;
  onSwitchUser?: (role: UserRole) => void;
}

export const LayananMandiriView: React.FC<LayananMandiriViewProps> = ({
  dbState,
  currentUser,
  onLogout,
  onGoToPublic,
  onSwitchUser,
}) => {
  const { anggota, buku, eksemplar, peminjaman, denda, settings } = dbState;

  // Active tab state - default to koleksi as requested
  const [activeTab, setActiveTab] = useState<MandiriTab>('koleksi');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const handleSelectTab = (tab: MandiriTab) => {
    setActiveTab(tab);
    setIsMobileNavOpen(false);
  };

  const [showQrPassModal, setShowQrPassModal] = useState(false);
  const [showPhotoStudioModal, setShowPhotoStudioModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [mandiriCardSide, setMandiriCardSide] = useState<
    'depan_dan_belakang' | 'depan_saja' | 'belakang_saja'
  >('depan_dan_belakang');
  const [mandiriCardTemplate, setMandiriCardTemplate] = useState<Settings['ktaTemplate']>(() => {
    const libraryTemplates: Settings['ktaTemplate'][] = ['klasik', 'modern', 'minimalis', 'emas', 'vertikal'];
    if (settings.ktaTemplate && libraryTemplates.includes(settings.ktaTemplate)) {
      return settings.ktaTemplate;
    }
    return 'klasik';
  });

  // Find linked member record
  const rawFoundMember = anggota.find(
    (a) =>
      (currentUser.anggotaId && a.id === currentUser.anggotaId) ||
      (currentUser.nisNip && a.nisNip === currentUser.nisNip) ||
      a.nomorAnggota.toLowerCase() === currentUser.username.toLowerCase() ||
      a.nama.toLowerCase() === currentUser.nama.toLowerCase()
  );

  const currentMember: Anggota = rawFoundMember
    ? {
        ...rawFoundMember,
        nisNip:
          rawFoundMember.nisNip && rawFoundMember.nisNip !== '-'
            ? rawFoundMember.nisNip
            : currentUser.nisNip || (rawFoundMember.jenisAnggota === 'Siswa' ? '21805' : '-'),
        nisn:
          rawFoundMember.nisn && rawFoundMember.nisn !== '-'
            ? rawFoundMember.nisn
            : currentUser.nisn || (rawFoundMember.jenisAnggota === 'Siswa' ? '0061234567' : undefined),
      }
    : {
        id: currentUser.anggotaId || `AGT-${currentUser.id}`,
        nomorAnggota: currentUser.username.toUpperCase(),
        nisNip: currentUser.nisNip || (currentUser.role === 'SISWA' ? '21805' : '-'),
        nisn: currentUser.nisn || (currentUser.role === 'SISWA' ? '0061234567' : undefined),
        nama: currentUser.nama,
        jenisAnggota:
          currentUser.role === 'GURU'
            ? 'Guru'
            : currentUser.role === 'TENDIK'
            ? 'Tenaga Kependidikan'
            : currentUser.role === 'TAMU'
            ? 'Umum'
            : 'Siswa',
        kelas: currentUser.kelas || '-',
        jenisKelamin: 'L',
        tanggalLahir: '2008-01-01',
        alamat: settings.alamat,
        noHp: settings.telepon,
        email: currentUser.email,
        tanggalDaftar: currentUser.createdAt.split('T')[0],
        masaBerlaku: '2028-12-31',
        status: 'AKTIF',
        createdAt: currentUser.createdAt,
        updatedAt: currentUser.createdAt,
      };

  // Determine borrowing rules based on role
  const role = currentUser.role;
  let maxBooks = 3;
  let durationDays = 7;
  let roleLabel = 'Siswa';
  let badgeColor = 'bg-blue-600 text-white';

  if (role === 'GURU') {
    maxBooks = 5;
    durationDays = 14;
    roleLabel = 'Guru / Tenaga Pengajar';
    badgeColor = 'bg-emerald-600 text-white';
  } else if (role === 'TENDIK') {
    maxBooks = 4;
    durationDays = 10;
    roleLabel = 'Tenaga Kependidikan (Tendik)';
    badgeColor = 'bg-indigo-600 text-white';
  } else if (role === 'TAMU') {
    maxBooks = 2;
    durationDays = 7;
    roleLabel = 'Pemustaka Tamu / Umum';
    badgeColor = 'bg-amber-600 text-white';
  }

  // Active loans for this user
  const userLoans = peminjaman.filter(
    (p) =>
      p.anggotaId === currentMember.id ||
      p.nomorAnggota === currentMember.nomorAnggota ||
      p.nisNip === currentMember.nisNip
  );

  const activeBorrowedItems: { loan: Peminjaman; item: PeminjamanItem; book?: Buku }[] = [];
  userLoans.forEach((loan) => {
    loan.items.forEach((item) => {
      if (item.status === 'DIPINJAM') {
        const book = buku.find((b) => b.id === item.bukuId);
        activeBorrowedItems.push({ loan, item, book });
      }
    });
  });

  const totalBorrowed = activeBorrowedItems.length;
  const remainingQuota = Math.max(0, maxBooks - totalBorrowed);

  // Unpaid fines for this member
  const memberFines = denda.filter(
    (d) =>
      (d.anggotaId === currentMember.id || d.namaAnggota === currentMember.nama) &&
      d.status !== 'LUNAS'
  );
  const totalUnpaidFines = memberFines.reduce((sum, d) => sum + d.sisaDenda, 0);

  // Active book reservations for this member/student
  const myReservations = (dbState.reservasiBuku || []).filter(
    (r) =>
      r.anggotaId === currentMember.id ||
      r.nomorAnggota.toLowerCase() === currentMember.nomorAnggota.toLowerCase() ||
      (currentMember.nisNip && currentMember.nisNip !== '-' && r.nisNip.toLowerCase() === currentMember.nisNip.toLowerCase()) ||
      r.namaAnggota.toLowerCase() === currentMember.nama.toLowerCase()
  );

  const readyReservations = myReservations.filter((r) => r.status === 'SIAP_DIAMBIL');
  const hasReadyReservation = readyReservations.length > 0;

  const handleCancelReservation = (rsvId: string) => {
    if (window.confirm('Apakah Anda yakin ingin membatalkan antrean pemesanan (reservasi) buku ini?')) {
      try {
        db.cancelBookReservation(rsvId, 'Dibatalkan oleh pemustaka via Layanan Mandiri');
        setSuccessMsg('Antrean reservasi buku berhasil dibatalkan.');
        setTimeout(() => setSuccessMsg(''), 4000);
      } catch (err: any) {
        setErrorMsg(err.message || 'Gagal membatalkan reservasi.');
        setTimeout(() => setErrorMsg(''), 4000);
      }
    }
  };

  // Notifications
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // --------------------------------------------------------------------------
  // TAB: DATA DIRI & FOTO PROFIL STATE & HANDLERS
  // --------------------------------------------------------------------------
  const [profileForm, setProfileForm] = useState({
    nama: currentMember.nama,
    noHp: currentMember.noHp || '',
    email: currentMember.email || '',
    alamat: currentMember.alamat || '',
    foto: currentMember.foto || '',
  });

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran file foto maksimal 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setProfileForm((prev) => ({ ...prev, foto: base64 }));
      setSuccessMsg('Foto profil dipilih! Klik "Simpan Perubahan Data Diri & Foto" untuk menyimpan.');
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file foto yang dipilih.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    try {
      db.updateMember(currentMember.id, {
        noHp: profileForm.noHp.trim(),
        email: profileForm.email.trim(),
        alamat: profileForm.alamat.trim(),
        foto: profileForm.foto,
      });
      setSuccessMsg('Data diri dan foto profil berhasil disimpan ke database terpusat!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyimpan data diri.');
    }
  };

  // --------------------------------------------------------------------------
  // TAB 1: PEMINJAMAN MANDIRI STATE & HANDLERS
  // --------------------------------------------------------------------------
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [cart, setCart] = useState<Eksemplar[]>([]);
  const [recentSlip, setRecentSlip] = useState<Peminjaman | null>(null);

  const handleAddBarcodeToCart = (bc: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    const code = bc.trim().toUpperCase();
    if (!code) return;

    if (cart.some((c) => c.barcode.toUpperCase() === code || c.id.toUpperCase() === code)) {
      setErrorMsg(`Buku dengan barcode ${code} sudah ada di keranjang peminjaman Anda.`);
      return;
    }

    if (totalBorrowed + cart.length >= maxBooks) {
      setErrorMsg(
        `Batas maksimal peminjaman Anda sebagai ${roleLabel} adalah ${maxBooks} buku. Anda sedang meminjam ${totalBorrowed} buku dan keranjang berisi ${cart.length} buku.`
      );
      return;
    }

    const foundExp = eksemplar.find(
      (e) => e.barcode.toUpperCase() === code || e.id.toUpperCase() === code
    );

    if (!foundExp) {
      // Check if user typed a book title or ISBN
      const matchedBook = buku.find(
        (b) =>
          b.judul.toLowerCase().includes(bc.trim().toLowerCase()) ||
          b.isbn.toLowerCase() === bc.trim().toLowerCase()
      );
      if (matchedBook) {
        const availCopy = eksemplar.find(
          (e) =>
            e.bukuId === matchedBook.id &&
            e.status === 'TERSEDIA' &&
            !cart.some((c) => c.id === e.id)
        );
        if (availCopy) {
          setCart([...cart, availCopy]);
          setBarcodeQuery('');
          setSuccessMsg(
            `Buku "${matchedBook.judul}" (${availCopy.barcode}) berhasil ditambahkan ke keranjang pinjam.`
          );
          return;
        }
      }
      setErrorMsg(`Eksemplar atau judul buku "${bc}" tidak ditemukan / sedang tidak tersedia.`);
      return;
    }

    if (foundExp.status !== 'TERSEDIA') {
      setErrorMsg(`Buku "${foundExp.barcode}" sedang ${foundExp.status}, tidak dapat dipinjam.`);
      return;
    }

    setCart([...cart, foundExp]);
    setBarcodeQuery('');
    setSuccessMsg(`Buku "${foundExp.barcode}" berhasil ditambahkan ke keranjang pinjam.`);
  };

  const handleRemoveFromCart = (expId: string) => {
    setCart(cart.filter((c) => c.id !== expId));
  };

  const handleConfirmBorrow = () => {
    setErrorMsg('');
    setSuccessMsg('');

    if (cart.length === 0) {
      const msg = 'Perhatian! Pilih minimal satu buku untuk melakukan peminjaman mandiri.';
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Peminjaman Mandiri',
        message: msg,
      });
      return;
    }

    if (totalUnpaidFines > 0) {
      const msg = `Anda masih memiliki denda tertunggak sebesar Rp${totalUnpaidFines.toLocaleString('id-ID')}. Harap selesaikan denda terlebih dahulu di petugas perpustakaan.`;
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Denda Tertunggak',
        message: msg,
      });
      return;
    }

    try {
      const barcodes = cart.map((c) => c.barcode);
      const newLoan = db.selfServiceBorrow(currentMember.id, barcodes, role);
      setCart([]);
      setRecentSlip(newLoan);
      setSuccessMsg(
        `Selamat! Peminjaman Mandiri ${newLoan.nomorPeminjaman} (${newLoan.jumlahBuku} buku) berhasil diproses. Jatuh tempo: ${newLoan.tanggalJatuhTempo}. Terima kasih dan selamat membaca!`
      );
    } catch (err: any) {
      const msg = err.message || 'Gagal memproses peminjaman mandiri.';
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'error',
        title: 'Perhatian Peminjaman Mandiri',
        message: msg,
      });
    }
  };

  // --------------------------------------------------------------------------
  // TAB 2: PERPANJANGAN & PENGEMBALIAN MANDIRI HANDLERS
  // --------------------------------------------------------------------------
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [mandiriLoanSearch, setMandiriLoanSearch] = useState('');

  const filteredActiveBorrowedItems = activeBorrowedItems.filter(({ loan, item }) => {
    const q = mandiriLoanSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.judul.toLowerCase().includes(q) ||
      item.barcode.toLowerCase().includes(q) ||
      loan.nomorPeminjaman.toLowerCase().includes(q)
    );
  });

  const handleRenewItem = (loanId: string, eksemplarId: string, itemTitle: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setRenewingId(eksemplarId);

    try {
      const updatedItem = db.selfServiceRenew(loanId, eksemplarId, role);
      setSuccessMsg(
        `Perpanjangan Berhasil! Buku "${itemTitle}" telah diperpanjang hingga tanggal ${updatedItem.tanggalJatuhTempo} (Perpanjangan ke-${updatedItem.jumlahPerpanjangan}).`
      );
    } catch (err: any) {
      const msg = err.message || 'Gagal memperpanjang masa pinjam.';
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Perpanjangan Mandiri',
        message: msg,
      });
    } finally {
      setRenewingId(null);
    }
  };

  const handleSelfReturnItem = (barcode: string, itemTitle: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = db.returnBook(barcode, 'BAIK', 0, 'Pengembalian Layanan Mandiri');
      setSuccessMsg(
        `Pengembalian Mandiri Selesai! Buku "${itemTitle}" (${barcode}) telah tercatat dikembalikan pada ${res.pengembalian.tanggalKembali}. Terima kasih telah mengembalikan buku tepat waktu!`
      );
    } catch (err: any) {
      const msg = err.message || 'Gagal memproses pengembalian mandiri.';
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'error',
        title: 'Perhatian Pengembalian Mandiri',
        message: msg,
      });
    }
  };

  // --------------------------------------------------------------------------
  // TAB 3: KATALOG OPAC FILTER & REQUEST BUKU PEMUSTAKA
  // --------------------------------------------------------------------------
  const [searchKatalog, setSearchKatalog] = useState('');
  const [detailBook, setDetailBook] = useState<Buku | null>(null);
  const [userReqJudul, setUserReqJudul] = useState('');
  const [userReqPengarang, setUserReqPengarang] = useState('');
  const [userReqPenerbit, setUserReqPenerbit] = useState('');
  const [userReqIsbn, setUserReqIsbn] = useState('');
  const [userReqKategori, setUserReqKategori] = useState('Buku Pelajaran / Kurikulum');
  const [userReqAlasan, setUserReqAlasan] = useState('');

  const allBookRequests = dbState.requestBuku || [];
  const myBookRequests = allBookRequests.filter(
    (r) =>
      r.anggotaId === currentMember.id ||
      r.identitasPengusul.toLowerCase() === currentMember.nisNip.toLowerCase() ||
      r.identitasPengusul.toLowerCase() === currentMember.nomorAnggota.toLowerCase() ||
      r.namaPengusul.toLowerCase() === currentMember.nama.toLowerCase()
  );

  const handleSubmitUserRequestBuku = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const created = db.createBookRequest({
        judulBuku: userReqJudul,
        pengarang: userReqPengarang,
        penerbit: userReqPenerbit,
        isbn: userReqIsbn,
        kategoriUsulan: userReqKategori,
        alasanUsulan: userReqAlasan,
        namaPengusul: currentMember.nama,
        identitasPengusul: currentMember.nisNip || currentMember.nomorAnggota,
        jenisPengusul: currentMember.jenisAnggota,
        kelasJabatan: currentMember.kelas || roleLabel,
        noHp: currentMember.noHp || '',
        anggotaId: currentMember.id,
      });
      setUserReqJudul('');
      setUserReqPengarang('');
      setUserReqPenerbit('');
      setUserReqIsbn('');
      setUserReqAlasan('');
      const msg = `Request Buku Berhasil! Usulan buku "${created.judulBuku}" (${created.nomorRequest}) telah dikirim dan langsung tampil di Dashboard Admin & Petugas Perpustakaan.`;
      setSuccessMsg(msg);
      voiceNotifier.notify({
        type: 'success',
        title: 'Request Buku Terkirim',
        message: msg,
        voiceText: `Terima kasih ${currentMember.nama}. Usulan buku ${created.judulBuku} berhasil dikirim ke dashboard admin dan petugas perpustakaan.`,
      });
    } catch (err: any) {
      const msg = err.message || 'Gagal mengirim usulan buku.';
      setErrorMsg(msg);
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Request Buku',
        message: msg,
      });
    }
  };

  const filteredKatalog = buku.filter((b) => {
    if (!searchKatalog.trim()) return true;
    const q = searchKatalog.toLowerCase();
    return (
      b.judul.toLowerCase().includes(q) ||
      b.isbn.toLowerCase().includes(q) ||
      (b.subjudul && b.subjudul.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Top Bar Navigation */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md no-print">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
              className="lg:hidden p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white border border-slate-700 cursor-pointer transition-colors"
              title="Menu Navigasi Pemustaka"
            >
              {isMobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-sm sm:text-base tracking-tight text-white">
                  LAYANAN MANDIRI PEMUSTAKA
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${badgeColor}`}>
                  {role}
                </span>
              </div>
              <p className="text-[11px] text-blue-300">
                {settings.namaPerpustakaan && settings.namaSekolah && !settings.namaPerpustakaan.toLowerCase().includes(settings.namaSekolah.toLowerCase()) && !settings.namaSekolah.toLowerCase().includes(settings.namaPerpustakaan.toLowerCase())
                  ? `${settings.namaPerpustakaan} • ${settings.namaSekolah}`
                  : (settings.namaPerpustakaan || settings.namaSekolah || 'Perpustakaan SMA Negeri 1 Kudus')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowChangePasswordModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-400/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
              title="Ganti Password Akun"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ganti Password</span>
            </button>

            <button
              onClick={onGoToPublic}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-200 border border-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Portal Publik</span>
            </button>

            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Layout Container: Dashboard Navigasi di Sisi Kiri & Konten di Sisi Kanan */}
      <div className="flex-1 flex flex-col lg:flex-row w-full min-h-0">
        {/* Mobile Backdrop */}
        {isMobileNavOpen && (
          <div
            onClick={() => setIsMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          />
        )}

        {/* ======================================================== */}
        {/* DASHBOARD NAVIGASI SISI KIRI (USER / PEMUSTAKA)          */}
        {/* ======================================================== */}
        <aside
          className={`${
            isMobileNavOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
          } lg:flex w-72 shrink-0 bg-white border-r border-slate-200/90 lg:sticky lg:top-[61px] lg:h-[calc(100vh-61px)] flex-col shadow-2xl lg:shadow-xs no-print`}
        >
          {/* User Mini Profile Header */}
          <div className="p-4 border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white">
            <div className="flex items-center gap-3">
              <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white flex items-center justify-center font-black shadow-md border-2 border-white shrink-0 overflow-hidden">
                <MemberPhoto
                  foto={currentMember.foto}
                  jenisAnggota={currentMember.jenisAnggota}
                  jenisKelamin={currentMember.jenisKelamin}
                  alt={currentMember.nama}
                  className="w-full h-full object-cover object-top"
                />
                <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"></span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-extrabold text-slate-900 truncate leading-snug">
                  {currentMember.nama}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`px-2 py-0.2 rounded-full text-[10px] font-black uppercase shadow-2xs ${badgeColor}`}>
                    {roleLabel}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 truncate">
                    {currentMember.nomorAnggota}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Stats Pill */}
            <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100">
              <div className="p-2 bg-blue-50/70 rounded-xl border border-blue-100 text-center">
                <span className="text-[9px] font-bold text-blue-700 uppercase block">Dipinjam</span>
                <span className="text-sm font-black text-blue-900">
                  {totalBorrowed} <span className="text-[10px] font-normal text-blue-600">/ {maxBooks}</span>
                </span>
              </div>
              <div className="p-2 bg-emerald-50/70 rounded-xl border border-emerald-100 text-center">
                <span className="text-[9px] font-bold text-emerald-700 uppercase block">Sisa Kuota</span>
                <span className="text-sm font-black text-emerald-800">
                  {remainingQuota} <span className="text-[10px] font-normal text-emerald-600">Buku</span>
                </span>
              </div>
            </div>
          </div>

          {/* Vertical Dashboard Nav Menu */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Navigasi Layanan Pemustaka
            </div>

            <button
              type="button"
              onClick={() => handleSelectTab('koleksi')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'koleksi'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Search className="w-4 h-4 shrink-0" />
                <span>Koleksi Buku (Katalog)</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('reservasi')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'reservasi'
                  ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
                  : 'text-violet-800 hover:bg-violet-50/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span>Reservasi Buku Saya</span>
              </div>
              {myReservations.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    hasReadyReservation
                      ? 'bg-emerald-400 text-slate-950 animate-pulse'
                      : activeTab === 'reservasi'
                      ? 'bg-white/25 text-white'
                      : 'bg-violet-200 text-violet-900'
                  }`}
                >
                  {myReservations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('ruangbaca')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'ruangbaca'
                  ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                  : 'text-teal-800 hover:bg-teal-50/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Ruang Baca Virtual</span>
              </div>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9px] font-extrabold ${
                  activeTab === 'ruangbaca' ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800'
                }`}
              >
                E-BOOK
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('pinjam')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'pinjam'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BarcodeIcon className="w-4 h-4 shrink-0" />
                <span>Pinjam Mandiri</span>
              </div>
              {cart.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    activeTab === 'pinjam' ? 'bg-white text-blue-600' : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {cart.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('perpanjang')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'perpanjang'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <RotateCw className="w-4 h-4 shrink-0" />
                <span>Perpanjangan Mandiri</span>
              </div>
              {activeBorrowedItems.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    activeTab === 'perpanjang' ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {activeBorrowedItems.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('riwayat')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${
                activeTab === 'riwayat'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>Riwayat Transaksi</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('request')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                activeTab === 'request'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-amber-800 hover:bg-amber-50/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>Request Buku Baru</span>
              </div>
              {myBookRequests.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    activeTab === 'request' ? 'bg-slate-950 text-amber-300' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {myBookRequests.length}
                </span>
              )}
            </button>

            <div className="pt-3 pb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Profil & Kartu
            </div>

            <button
              type="button"
              onClick={() => handleSelectTab('profil')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${
                activeTab === 'profil'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <UserIcon className="w-4 h-4 shrink-0" />
              <span>Data Diri & Input Foto</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('kartu')}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${
                activeTab === 'kartu'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Cetak Kartu Mandiri</span>
            </button>
          </nav>

          {/* Sidebar Footer Actions */}
          <div className="p-3 border-t border-slate-100 bg-slate-50/60 space-y-1">
            <button
              type="button"
              onClick={() => setShowChangePasswordModal(true)}
              className="w-full px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
              <span>Ganti Password Akun</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full px-3 py-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </aside>

        {/* ======================================================== */}
        {/* KONTEN UTAMA (SISI KANAN)                                */}
        {/* ======================================================== */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* User Profile Card & Quota Bar */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm relative overflow-hidden no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white flex items-center justify-center text-xl font-black shadow-md border-2 border-white shrink-0 overflow-hidden">
                <MemberPhoto
                  foto={currentMember.foto}
                  jenisAnggota={currentMember.jenisAnggota}
                  jenisKelamin={currentMember.jenisKelamin}
                  alt={currentMember.nama}
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900">
                    {currentMember.nama}
                  </h1>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase shadow-xs ${badgeColor}`}>
                    {roleLabel}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap font-medium">
                  <span>No. Anggota: <strong className="font-mono text-slate-800">{currentMember.nomorAnggota}</strong></span>
                  <span>•</span>
                  {role === 'SISWA' ? (
                    <>
                      <span>NIS: <strong className="font-mono text-slate-800">{currentMember.nisNip}</strong></span>
                      <span>•</span>
                      <span>NISN: <strong className="font-mono text-blue-700">{currentMember.nisn || currentUser.nisn || '0061234567'}</strong></span>
                      <span>•</span>
                      <span>Kelas: <strong className="text-slate-800">{currentMember.kelas || '-'}</strong></span>
                    </>
                  ) : role === 'GURU' || role === 'TENDIK' ? (
                    <>
                      <span>NIP: <strong className="font-mono text-emerald-800">{currentMember.nisNip}</strong></span>
                      <span>•</span>
                      <span>Unit / Bidang: <strong className="text-slate-800">{currentMember.kelas || (role === 'GURU' ? 'Tenaga Pendidik' : 'Tata Usaha')}</strong></span>
                    </>
                  ) : (
                    <>
                      <span>Identitas Tamu: <strong className="font-mono text-slate-800">{currentMember.nisNip || 'Umum'}</strong></span>
                      <span>•</span>
                      <span>Instansi: <strong className="text-slate-800">{currentMember.kelas || 'Tamu Luar / Alumni'}</strong></span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Quota and Fine Status Badges */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="px-4 py-2 bg-blue-50 border border-blue-200 rounded-2xl text-center">
                <span className="text-[10px] font-bold text-blue-700 uppercase block">Sedang Dipinjam</span>
                <span className="text-lg font-black text-blue-900">
                  {totalBorrowed} <span className="text-xs font-normal text-blue-600">/ {maxBooks} Buku</span>
                </span>
              </div>

              <div className="px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-2xl text-center">
                <span className="text-[10px] font-bold text-emerald-700 uppercase block">Sisa Kuota Pinjam</span>
                <span className="text-lg font-black text-emerald-800">
                  {remainingQuota} <span className="text-xs font-normal text-emerald-600">Buku</span>
                </span>
              </div>

              <div className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                <span className="text-[10px] font-bold text-slate-600 uppercase block">Durasi Pinjam</span>
                <span className="text-lg font-black text-slate-900">
                  {durationDays} <span className="text-xs font-normal text-slate-500">Hari</span>
                </span>
              </div>

              {totalUnpaidFines > 0 ? (
                <div className="px-4 py-2 bg-rose-50 border border-rose-200 rounded-2xl text-center">
                  <span className="text-[10px] font-bold text-rose-700 uppercase block">Tanggungan Denda</span>
                  <span className="text-base font-black text-rose-700">
                    Rp{totalUnpaidFines.toLocaleString('id-ID')}
                  </span>
                </div>
              ) : (
                <div className="px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-2xl text-center">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">Status Denda</span>
                  <span className="text-xs font-extrabold text-emerald-800 flex items-center justify-center gap-1 mt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Bebas Denda
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Global Feedback Messages */}
        {errorMsg && (
          <div className="p-4 bg-rose-50 border border-rose-300 text-rose-800 rounded-2xl text-xs flex items-center gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div className="font-medium">{errorMsg}</div>
          </div>
        )}

        {successMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl text-xs flex items-center gap-3 shadow-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="font-semibold">{successMsg}</div>
          </div>
        )}

        {/* Banner Notifikasi: Buku Reservasi Siap Diambil */}
        {hasReadyReservation && (
          <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white rounded-3xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-300">
            <div className="flex items-start gap-3.5">
              <div className="p-3 bg-white/20 rounded-2xl shrink-0">
                <BellRing className="w-6 h-6 text-amber-300 animate-bounce" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                    Buku Reservasi Siap Diambil
                  </span>
                  <span className="text-emerald-100 text-xs font-semibold">
                    {readyReservations.length} Buku Tersedia
                  </span>
                </div>
                <h3 className="font-extrabold text-base mt-1">
                  {readyReservations[0].judulBuku}
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  Buku pesanan Anda telah dikembalikan peminjam sebelumnya dan disiapkan di meja sirkulasi perpustakaan. Harap ambil sebelum{' '}
                  <strong className="text-amber-300">{readyReservations[0].batasAmbil || '3 hari ke depan'}</strong>.
                </p>
              </div>
            </div>

            <button
              onClick={() => handleSelectTab('reservasi')}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black shadow-md transition-all shrink-0 cursor-pointer self-start sm:self-center"
            >
              Lihat Detail Reservasi Saya →
            </button>
          </div>
        )}

        {/* Tab Selection Navigation (Hanya tampil di layar ponsel/tablet kecil) */}
        <div className="lg:hidden flex border-b border-slate-200 bg-white rounded-2xl p-1.5 shadow-xs gap-1 overflow-x-auto no-print">
          <button
            onClick={() => handleSelectTab('koleksi')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'koleksi'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Koleksi Buku (Katalog)</span>
          </button>

          <button
            onClick={() => handleSelectTab('reservasi')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'reservasi'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-violet-800 bg-violet-50/70 hover:bg-violet-100'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            <span>Reservasi Buku Saya</span>
            {myReservations.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  hasReadyReservation
                    ? 'bg-emerald-500 text-white animate-pulse'
                    : 'bg-violet-200 text-violet-900'
                }`}
              >
                {myReservations.length}
              </span>
            )}
          </button>

          <button
            onClick={() => handleSelectTab('ruangbaca')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'ruangbaca'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-teal-800 bg-teal-50/70 hover:bg-teal-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Ruang Baca Virtual</span>
          </button>

          <button
            onClick={() => handleSelectTab('profil')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'profil'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <UserIcon className="w-4 h-4" />
            <span>Data Diri & Input Foto</span>
          </button>

          <button
            onClick={() => handleSelectTab('kartu')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'kartu'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Cetak Kartu Mandiri</span>
          </button>

          <button
            onClick={() => handleSelectTab('pinjam')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'pinjam'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Pinjam Mandiri</span>
            {cart.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white text-blue-600 text-[10px] font-black">
                {cart.length}
              </span>
            )}
          </button>

          <button
            onClick={() => handleSelectTab('perpanjang')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'perpanjang'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <RotateCw className="w-4 h-4" />
            <span>Perpanjangan Mandiri</span>
            {activeBorrowedItems.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-black">
                {activeBorrowedItems.length}
              </span>
            )}
          </button>

          <button
            onClick={() => handleSelectTab('riwayat')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'riwayat'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Riwayat Transaksi</span>
          </button>

          <button
            onClick={() => handleSelectTab('request')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'request'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-amber-700 bg-amber-50/70 hover:bg-amber-100'
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Request Buku Baru</span>
            {myBookRequests.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white text-amber-800 text-[10px] font-black">
                {myBookRequests.length}
              </span>
            )}
          </button>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* TAB: RUANG BACA VIRTUAL (SIBI KEMENDIKDASMEN)                     */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'ruangbaca' && (
          <div key="tab-ruangbaca" className="catalog-enter-from-right">
            <RuangBacaVirtualSibi
              settings={settings}
              currentUser={currentUser}
              userRole={currentUser.role}
              isStudent={currentUser.role === 'SISWA'}
            />
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 1: PEMINJAMAN MANDIRI                                         */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'pinjam' && (
          <div key="tab-pinjam" className="grid grid-cols-1 lg:grid-cols-3 gap-6 catalog-enter-from-left">
            {/* Input Barcode & Quick Selection */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <BarcodeIcon className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Input atau Scan Barcode Buku
                  </h2>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={barcodeQuery}
                      onChange={(e) => setBarcodeQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddBarcodeToCart(barcodeQuery);
                      }}
                      placeholder="Ketik atau scan barcode eksemplar (misal: EXP-000001)..."
                      className="w-full pl-4 pr-9 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-mono font-bold focus:bg-white focus:outline-blue-500 shadow-2xs"
                    />
                    {barcodeQuery && (
                      <button
                        type="button"
                        onClick={() => setBarcodeQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        title="Hapus pencarian"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => handleAddBarcodeToCart(barcodeQuery)}
                    className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold transition-all cursor-pointer shadow-sm flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah</span>
                  </button>
                </div>

                {/* Quick available books selection with live search */}
                <div className="pt-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Hasil Pencarian Cepat Eksemplar Tersedia (Klik untuk Tambah ke Keranjang):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                    {eksemplar
                      .filter((e) => {
                        if (e.status !== 'TERSEDIA') return false;
                        const q = barcodeQuery.trim().toLowerCase();
                        if (!q) return true;
                        const book = buku.find((b) => b.id === e.bukuId);
                        return (
                          e.barcode.toLowerCase().includes(q) ||
                          e.nomorInduk.toLowerCase().includes(q) ||
                          (book &&
                            (book.judul.toLowerCase().includes(q) ||
                              book.isbn.toLowerCase().includes(q) ||
                              book.klasifikasiDdc.toLowerCase().includes(q)))
                        );
                      })
                      .slice(0, 12)
                      .map((exp) => {
                        const book = buku.find((b) => b.id === exp.bukuId);
                        if (!book) return null;
                        const inCart = cart.some((c) => c.id === exp.id);
                        return (
                          <div
                            key={exp.id}
                            onClick={() => !inCart && handleAddBarcodeToCart(exp.barcode)}
                            className={`p-3 rounded-2xl border transition-all text-xs flex items-center justify-between cursor-pointer ${
                              inCart
                                ? 'bg-blue-50 border-blue-300 opacity-60'
                                : 'bg-slate-50 hover:bg-white border-slate-200 hover:border-blue-400 hover:shadow-sm'
                            }`}
                          >
                            <div className="pr-2 min-w-0">
                              <div className="font-bold text-slate-900 truncate">{book.judul}</div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                {exp.barcode} • Rak: {exp.rakId}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                inCart ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {inCart ? 'Dipilih' : '+ Pinjam'}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Keranjang Peminjaman Mandiri */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-blue-600" />
                    <h3 className="text-base font-bold text-slate-900">
                      Keranjang Peminjaman ({cart.length} Buku Dipilih)
                    </h3>
                  </div>
                  {cart.length > 0 && (
                    <button
                      onClick={() => setCart([])}
                      className="text-xs text-rose-600 hover:underline font-bold"
                    >
                      Kosongkan Keranjang
                    </button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 space-y-2">
                    <BarcodeIcon className="w-10 h-10 mx-auto text-slate-300" />
                    <p className="text-xs font-medium">Keranjang peminjaman masih kosong.</p>
                    <p className="text-[11px] text-slate-400">
                      Silakan ketik nomor barcode atau pilih salah satu buku di atas.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cart.map((exp, idx) => {
                      const book = buku.find((b) => b.id === exp.bukuId);
                      return (
                        <div
                          key={exp.id}
                          className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-black flex items-center justify-center text-[10px] shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900 truncate">
                                {book?.judul || 'Buku SMASA'}
                              </h4>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                Barcode: {exp.barcode} • No. Induk: {exp.nomorInduk}
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={() => handleRemoveFromCart(exp.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                            title="Hapus dari keranjang"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Summary & Checkout Action */}
            <div className="space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
                <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3">
                  Ringkasan Peminjaman Mandiri
                </h3>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Role Peminjam</span>
                    <span className="font-bold text-slate-900">{roleLabel}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Lama Peminjaman</span>
                    <span className="font-bold text-blue-700">{durationDays} Hari</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Buku Dipilih</span>
                    <span className="font-bold text-slate-900">{cart.length} Buku</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Buku Saat Ini Sedang Dipinjam</span>
                    <span className="font-bold text-slate-900">{totalBorrowed} Buku</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Batas Maksimal Kuota</span>
                    <span className="font-bold text-slate-900">{maxBooks} Buku</span>
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex justify-between items-center text-sm font-black text-slate-900">
                      <span>Estimasi Jatuh Tempo:</span>
                      <span className="text-blue-600">
                        {new Date(Date.now() + durationDays * 86400000).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleConfirmBorrow}
                  disabled={cart.length === 0 || remainingQuota === 0}
                  className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-2xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer mt-4"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Konfirmasi Peminjaman Mandiri</span>
                </button>
              </div>

              {/* Recent Slip Receipt */}
              {recentSlip && (
                <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3 print:border-none print:shadow-none print:p-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800 no-print">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <Check className="w-4 h-4" /> Struk Transaksi Terakhir
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => downloadLoanReceiptPng(recentSlip, settings)}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh PNG
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          executeReliablePrint(
                            'mandiri-recent-slip-print',
                            `Bukti_Peminjaman_${recentSlip.nomorPeminjaman}`
                          )
                        }
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Cetak Struk
                      </button>
                    </div>
                  </div>
                  <div id="mandiri-recent-slip-print" className="flex justify-center print:w-full">
                    <BuktiPeminjamanSlip peminjaman={recentSlip} settings={settings} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 2: PERPANJANGAN & PENGEMBALIAN MANDIRI                        */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'perpanjang' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Perpanjangan & Pengembalian Mandiri Buku Pinjaman Anda
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cari cepat berdasarkan judul atau barcode untuk memperpanjang masa pinjam (+{durationDays} Hari) atau mengembalikan buku.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={mandiriLoanSearch}
                    onChange={(e) => setMandiriLoanSearch(e.target.value)}
                    placeholder="Cari cepat judul, barcode, no pinjam..."
                    className="pl-8 pr-8 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-blue-500 w-60"
                  />
                  {mandiriLoanSearch && (
                    <button
                      type="button"
                      onClick={() => setMandiriLoanSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                  Aturan Perpanjangan: <strong className="text-blue-700">+{durationDays} Hari</strong> (Maks {settings.maksimalPerpanjangan || 1}x)
                </div>
              </div>
            </div>

            {filteredActiveBorrowedItems.length === 0 ? (
              <div className="py-16 text-center text-slate-400 space-y-2">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
                <h3 className="font-bold text-slate-800 text-sm">
                  {activeBorrowedItems.length === 0
                    ? 'Tidak Ada Buku yang Sedang Dipinjam'
                    : 'Tidak Ditemukan Buku yang Sesuai Pencarian'}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeBorrowedItems.length === 0
                    ? 'Semua buku yang Anda pinjam telah dikembalikan. Anda dapat meminjam buku baru melalui menu Peminjaman Mandiri.'
                    : 'Coba gunakan kata kunci pencarian judul atau barcode yang lain.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredActiveBorrowedItems.map(({ loan, item, book }, idx) => {
                  const todayStr = new Date().toISOString().split('T')[0];
                  const isOverdue = todayStr > item.tanggalJatuhTempo;
                  const isMaxRenewReached = item.jumlahPerpanjangan >= (settings.maksimalPerpanjangan || 1);
                  const canRenew = !isOverdue && !isMaxRenewReached;

                  // Days remaining calculation
                  const diffTime = new Date(item.tanggalJatuhTempo).getTime() - new Date(todayStr).getTime();
                  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                  return (
                    <div
                      key={item.idDetail || idx}
                      className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-white transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4">
                        <BookCover
                          coverUrl={book?.coverUrl}
                          isbn={book?.isbn}
                          title={item.judul}
                          size="sm"
                          className="shrink-0 rounded-lg shadow-xs"
                        />

                        <div className="space-y-1">
                          <h4 className="font-bold text-slate-900 text-sm leading-snug">
                            {item.judul}
                          </h4>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Barcode: {item.barcode} • No. Pinjam: {loan.nomorPeminjaman}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-600 mt-2 flex-wrap">
                            <span>Tgl Pinjam: <strong>{item.tanggalPinjam}</strong></span>
                            <span>•</span>
                            <span>
                              Jatuh Tempo:{' '}
                              <strong className={isOverdue ? 'text-rose-600' : 'text-blue-700'}>
                                {item.tanggalJatuhTempo}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>
                              Status:{' '}
                              {isOverdue ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
                                  Terlambat {Math.abs(diffDays)} Hari
                                </span>
                              ) : diffDays <= 2 ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                  Jatuh Tempo dalam {diffDays} Hari
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                  Sisa {diffDays} Hari
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center sm:flex-col sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-[11px] text-slate-500">
                          Perpanjangan: <strong>{item.jumlahPerpanjangan} / {settings.maksimalPerpanjangan || 1}x</strong>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleSelfReturnItem(item.barcode, item.judul)}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Kembalikan</span>
                          </button>

                          <button
                            onClick={() => handleRenewItem(loan.id, item.eksemplarId, item.judul)}
                            disabled={!canRenew || renewingId === item.eksemplarId}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                              canRenew
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <RotateCw
                              className={`w-3.5 h-3.5 ${
                                renewingId === item.eksemplarId ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {renewingId === item.eksemplarId
                                ? 'Memproses...'
                                : isOverdue
                                ? 'Sudah Terlambat'
                                : isMaxRenewReached
                                ? 'Batas Maksimal'
                                : `Perpanjang (+${durationDays} Hari)`}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB: KOLEKSI BUKU (KATALOG OPAC)                                  */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'koleksi' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Search className="w-5 h-5 text-blue-600" />
                  <span>Koleksi & Katalog Buku SMASA</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Telusuri koleksi buku pelajaran, fiksi, dan referensi dengan ketersediaan eksemplar real-time dari satu database sekolah.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchKatalog}
                  onChange={(e) => setSearchKatalog(e.target.value)}
                  placeholder="Cari judul buku, ISBN, atau topik..."
                  className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-blue-500"
                />
                {searchKatalog && (
                  <button
                    type="button"
                    onClick={() => setSearchKatalog('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Hapus pencarian"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredKatalog.map((book) => {
                const bookExemplars = eksemplar.filter((e) => e.bukuId === book.id);
                const availableExp = bookExemplars.find((e) => e.status === 'TERSEDIA');
                const availableCount = bookExemplars.filter((e) => e.status === 'TERSEDIA').length;

                return (
                  <div
                    key={book.id}
                    onClick={() => setDetailBook(book)}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-blue-400 transition-all space-y-3 flex flex-col justify-between cursor-pointer group"
                  >
                    <div className="flex gap-3">
                      <BookCover
                        coverUrl={book.coverUrl}
                        isbn={book.isbn}
                        title={book.judul}
                        size="md"
                        className="shrink-0 rounded-lg shadow-xs"
                      />

                      <div className="space-y-1 min-w-0">
                        <h4 className="font-bold text-slate-900 text-xs line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors">
                          {book.judul}
                        </h4>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          ISBN: {book.isbn}
                        </p>
                        <div className="text-[10px] font-bold text-slate-600 mt-1">
                          Tersedia:{' '}
                          <span
                            className={availableCount > 0 ? 'text-emerald-700 font-extrabold' : 'text-rose-600 font-extrabold'}
                          >
                            {availableCount} dari {bookExemplars.length} Eksemplar
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-[10px] font-mono text-slate-500">
                        Klasifikasi: {book.klasifikasiDdc}
                      </span>
                      {availableExp ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('pinjam');
                            handleAddBarcodeToCart(availableExp.barcode);
                          }}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Pinjam Mandiri</span>
                        </button>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailBook(book);
                          }}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <span>Pesan Buku (Reservasi)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <BookDetailModal
              book={detailBook}
              isOpen={Boolean(detailBook)}
              onClose={() => setDetailBook(null)}
              dbState={dbState}
              isPublicDisplay={true}
              currentMember={currentMember}
              onBorrowBook={(bookToBorrow, exemplarToBorrow) => {
                setDetailBook(null);
                setActiveTab('pinjam');
                if (exemplarToBorrow) {
                  handleAddBarcodeToCart(exemplarToBorrow.barcode);
                } else {
                  const avail = eksemplar.find((e) => e.bukuId === bookToBorrow.id && e.status === 'TERSEDIA');
                  if (avail) handleAddBarcodeToCart(avail.barcode);
                }
              }}
            />
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 4: RIWAYAT TRANSAKSI                                          */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'riwayat' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
              Riwayat Peminjaman & Pengembalian Anda
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4 rounded-l-xl">No. Transaksi</th>
                    <th className="py-3 px-4">Tanggal Pinjam</th>
                    <th className="py-3 px-4">Jatuh Tempo</th>
                    <th className="py-3 px-4">Daftar Buku</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 rounded-r-xl text-center">Cetak / Unduh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {userLoans.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Belum ada riwayat transaksi peminjaman.
                      </td>
                    </tr>
                  ) : (
                    userLoans.map((loan) => (
                      <tr key={loan.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-900">
                          {loan.nomorPeminjaman}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{loan.tanggalPinjam}</td>
                        <td className="py-3.5 px-4 text-slate-600">{loan.tanggalJatuhTempo}</td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            {loan.items.map((i, idx) => (
                              <div key={idx} className="text-slate-800">
                                • {i.judul} ({i.barcode}) - <span className="text-[10px] text-slate-500 font-medium">{i.status}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              loan.status === 'SELESAI'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {loan.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => downloadLoanReceiptPng(loan, settings)}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Unduh Struk Peminjaman PNG"
                            >
                              <Download className="w-3 h-3" />
                              <span>Unduh</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRecentSlip(loan);
                                setActiveTab('pinjam');
                                setTimeout(() => {
                                  executeReliablePrint(
                                    'mandiri-recent-slip-print',
                                    `Bukti_Peminjaman_${loan.nomorPeminjaman}`
                                  );
                                }, 150);
                              }}
                              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Cetak Struk Peminjaman"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Cetak</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB: DATA DIRI & INPUT FOTO PROFIL                                */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'profil' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserIcon className="w-5 h-5 text-blue-600" />
                  <span>Data Diri & Input Foto Profil Anggota</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi data diri dan perbarui foto profil Anda. Foto otomatis tercetak pada Kartu Tanda Anggota (KTA) digital.
                </p>
              </div>
              <div className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-semibold flex items-center gap-1.5 self-start">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>1 Database Terpusat</span>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* Photo Upload Section */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row items-center gap-6">
                <div className="relative group shrink-0">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border-2 border-slate-300 overflow-hidden shadow-md flex items-center justify-center relative">
                    <MemberPhoto
                      foto={profileForm.foto}
                      jenisAnggota={currentMember.jenisAnggota}
                      jenisKelamin={currentMember.jenisKelamin}
                      alt="Foto Profil"
                      className="w-full h-full object-cover object-top"
                    />
                    {!hasOfficialMemberPhoto(profileForm.foto) && (
                      <span className="absolute bottom-0 inset-x-0 bg-slate-900/70 text-white text-[9px] font-bold text-center py-0.5">
                        Foto Dummy
                      </span>
                    )}
                  </div>
                  {hasOfficialMemberPhoto(profileForm.foto) && (
                    <button
                      type="button"
                      onClick={() => setProfileForm((prev) => ({ ...prev, foto: '' }))}
                      className="absolute -top-2 -right-2 p-1.5 bg-rose-600 text-white rounded-full text-xs shadow-md hover:bg-rose-700 cursor-pointer"
                      title="Hapus foto profil resmi (kembali ke foto dummy)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-2 flex-1 text-center sm:text-left">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Foto Profil Anggota Perpustakaan
                  </h3>
                  <p className="text-[11px] text-slate-500 max-w-md">
                    Format file JPG, PNG, atau WEBP (maksimal 5MB). Jika belum ada foto resmi, sistem otomatis menampilkan foto dummy sesuai status &amp; jenis kelamin.
                  </p>

                  <div className="pt-2 flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{hasOfficialMemberPhoto(profileForm.foto) ? 'Ganti File Foto' : 'Pilih & Upload Foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoFileChange}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setActiveTab('kartu')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      <span>Lihat Hasil di KTA</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Form Input Data Diri */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama Lengkap Pemustaka
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={currentMember.nama}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-300 rounded-xl text-slate-600 font-bold cursor-not-allowed"
                    title="Nama resmi disesuaikan oleh administrator/dapodik"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Nama resmi terdaftar di database perpustakaan
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nomor Identitas ({role === 'GURU' || role === 'TENDIK' ? 'NIP' : 'NIS'})
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={currentMember.nisNip}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-300 rounded-xl text-slate-600 font-mono font-bold cursor-not-allowed"
                  />
                </div>

                {role === 'SISWA' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      NISN (Nomor Induk Siswa Nasional)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={currentMember.nisn || currentUser.nisn || '0061234567'}
                      className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-300 rounded-xl text-slate-600 font-mono font-bold cursor-not-allowed"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Kelas / Unit / Bidang
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={currentMember.kelas || '-'}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-300 rounded-xl text-slate-600 font-medium cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Masa Berlaku Keanggotaan
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={formatMasaBerlakuDisplay(
                      currentMember.masaBerlaku,
                      currentMember.kelas,
                      currentMember.jenisAnggota,
                      currentMember.rombel
                    )}
                    className="w-full px-3.5 py-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-800 font-mono font-bold cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nomor WhatsApp / HP Aktif *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.noHp}
                    onChange={(e) => setProfileForm({ ...profileForm, noHp: e.target.value })}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-bold focus:outline-blue-500 shadow-2xs"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Digunakan untuk pengingat jatuh tempo & informasi buku
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Alamat Email Aktif *
                  </label>
                  <input
                    type="email"
                    required
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    placeholder="email@sekolah.sch.id"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-blue-500 shadow-2xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Alamat Tempat Tinggal *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={profileForm.alamat}
                    onChange={(e) => setProfileForm({ ...profileForm, alamat: e.target.value })}
                    placeholder="Alamat domisili lengkap..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-blue-500 shadow-2xs resize-none"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 italic">
                  * Data tersimpan aman dan terintegrasi dalam database tunggal perpustakaan sekolah.
                </span>

                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan Data & Foto</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 6: REQUEST / USULAN BUKU BARU (DASHBOARD USER)                */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'request' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold mb-2">
                  <MessageSquarePlus className="w-3.5 h-3.5 text-amber-600" />
                  <span>Usulan Pengadaan Buku Perpustakaan</span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  Ajukan Request Buku Baru ke Perpustakaan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Usulan buku yang Anda kirim otomatis tercatat atas nama <strong>{currentMember.nama}</strong> ({currentMember.kelas || roleLabel}) dan langsung ditampilkan di <strong>Dashboard Admin &amp; Petugas Perpustakaan</strong>.
                </p>
              </div>

              <form onSubmit={handleSubmitUserRequestBuku} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Nama Pengusul</span>
                    <span className="font-bold text-slate-900">{currentMember.nama}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Identitas / Kelas</span>
                    <span className="font-mono font-bold text-blue-800">
                      {currentMember.nisNip || currentMember.nomorAnggota} • {currentMember.kelas || roleLabel}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Judul Buku yang Diusulkan *
                  </label>
                  <input
                    type="text"
                    required
                    value={userReqJudul}
                    onChange={(e) => setUserReqJudul(e.target.value)}
                    placeholder="Contoh: Fisika Dasar Halliday Resnick Edisi 10 / Novel Laut Bercerita..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-blue-500 shadow-2xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nama Pengarang / Penulis
                    </label>
                    <input
                      type="text"
                      value={userReqPengarang}
                      onChange={(e) => setUserReqPengarang(e.target.value)}
                      placeholder="Nama penulis buku (opsional)..."
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Penerbit / Tahun Terbit
                    </label>
                    <input
                      type="text"
                      value={userReqPenerbit}
                      onChange={(e) => setUserReqPenerbit(e.target.value)}
                      placeholder="Contoh: Erlangga / Gramedia..."
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Kategori Koleksi
                    </label>
                    <select
                      value={userReqKategori}
                      onChange={(e) => setUserReqKategori(e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-blue-500"
                    >
                      <option value="Buku Pelajaran / Kurikulum">Buku Pelajaran / Kurikulum</option>
                      <option value="Persiapan Olimpiade / SNBT">Persiapan Olimpiade / SNBT</option>
                      <option value="Fiksi / Novel & Sastra">Fiksi / Novel & Sastra</option>
                      <option value="Sains & Teknologi Terapan">Sains & Teknologi Terapan</option>
                      <option value="Referensi / Ensiklopedia">Referensi / Ensiklopedia</option>
                      <option value="Pengembangan Diri & Motivasi">Pengembangan Diri & Motivasi</option>
                      <option value="Sejarah, Budaya & Agama">Sejarah, Budaya & Agama</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ISBN (Opsional)
                    </label>
                    <input
                      type="text"
                      value={userReqIsbn}
                      onChange={(e) => setUserReqIsbn(e.target.value)}
                      placeholder="Contoh: 978-602-..."
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Alasan Usulan / Manfaat Buku *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={userReqAlasan}
                    onChange={(e) => setUserReqAlasan(e.target.value)}
                    placeholder="Jelaskan kebutuhan buku ini untuk kegiatan belajar mengajar, persiapan lomba/olimpiade, atau literasi..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-blue-500 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Kirim Request Buku ke Admin &amp; Petugas</span>
                </button>
              </form>
            </div>

            {/* Riwayat Request Buku Saya & Semua Pemustaka */}
            <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Status Request Buku Anda ({myBookRequests.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Pantau progres persetujuan dan pengadaan dari petugas perpustakaan
                  </p>
                </div>
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {myBookRequests.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 text-xs space-y-2">
                    <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                    <p>Anda belum pernah mengajukan request buku. Gunakan formulir di samping untuk mengusulkan buku baru.</p>
                  </div>
                ) : (
                  myBookRequests.map((r) => {
                    const badgeStyle =
                      r.status === 'TERSEDIA'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : r.status === 'DISETUJUI' || r.status === 'DALAM_PENGADAAN'
                        ? 'bg-blue-100 text-blue-800 border-blue-300'
                        : r.status === 'DITOLAK'
                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300';

                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[10px] text-slate-400 font-bold">
                              {r.nomorRequest} • {r.createdAt.split('T')[0]}
                            </span>
                            <h4 className="font-extrabold text-slate-900 text-sm leading-snug">
                              {r.judulBuku}
                            </h4>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${badgeStyle}`}
                          >
                            {r.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Pengarang: <strong>{r.pengarang || '-'}</strong> • Penerbit: <strong>{r.penerbit || '-'}</strong>
                        </div>
                        <div className="text-[11px] text-slate-600 italic">
                          "{r.alasanUsulan}"
                        </div>
                        {r.catatanPetugas && (
                          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                            <strong>Tanggapan Admin / Petugas ({r.ditindaklanjutiOleh || 'Petugas'}):</strong>{' '}
                            {r.catatanPetugas}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB: RESERVASI BUKU SAYA (ANTREAN & NOTIFIKASI KETERSEDIAAN)      */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'reservasi' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold mb-2">
                  <CalendarClock className="w-3.5 h-3.5 text-violet-600" />
                  <span>Layanan Pemesanan Buku (Reservasi Antrean)</span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  Daftar Antrean &amp; Status Reservasi Buku Anda
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau posisi antrean buku yang sedang Anda pesan. Sistem otomatis mengabari Anda begitu buku dikembalikan ke perpustakaan.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('koleksi')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>Pesan Buku Lain dari OPAC</span>
              </button>
            </div>

            {/* Aturan & Cara Kerja Reservasi */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-violet-50/80 via-indigo-50/50 to-blue-50/80 border border-violet-200 text-xs text-violet-950 space-y-2">
              <div className="font-extrabold flex items-center gap-2 text-violet-900">
                <Info className="w-4 h-4 text-violet-700 shrink-0" />
                <span>Ketentuan Pemesanan (Reservasi) Buku:</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-700 leading-relaxed pl-1">
                <li>
                  <strong>Kapan Reservasi Dibuka:</strong> Pemesanan hanya dapat dilakukan untuk judul buku yang <strong>seluruh eksemplarnya sedang dipinjam</strong> oleh pemustaka lain.
                </li>
                <li>
                  <strong>Notifikasi Otomatis:</strong> Saat buku tersebut dikembalikan di meja sirkulasi, sistem otomatis mengirimkan <strong>pemberitahuan suara &amp; pesan alert</strong> bahwa buku Anda siap diambil.
                </li>
                <li>
                  <strong>Masa Simpan (Batas Ambil):</strong> Buku yang berstatus <span className="font-bold text-emerald-700">SIAP DIAMBIL</span> akan disisihkan untuk Anda selama <strong>3 hari</strong> di meja sirkulasi sebelum dialihkan ke pemesan berikutnya.
                </li>
              </ul>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Total Reservasi Saya</span>
                <span className="text-xl font-black text-slate-900">{myReservations.length}</span>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <span className="text-[10px] font-bold text-emerald-700 uppercase block">Siap Diambil di Perpus</span>
                <span className="text-xl font-black text-emerald-800">
                  {readyReservations.length}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                <span className="text-[10px] font-bold text-amber-700 uppercase block">Menunggu Antrean</span>
                <span className="text-xl font-black text-amber-800">
                  {myReservations.filter((r) => r.status === 'MENUNGGU').length}
                </span>
              </div>
            </div>

            {/* List of Reservations */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Daftar Reservasi ({myReservations.length})
              </h3>

              {myReservations.length === 0 ? (
                <div className="py-14 text-center border-2 border-dashed border-slate-200 rounded-3xl p-8 space-y-3">
                  <div className="w-14 h-14 bg-violet-50 text-violet-600 rounded-2xl flex items-center justify-center mx-auto">
                    <CalendarClock className="w-7 h-7" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-800">Belum Ada Reservasi Buku</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Anda belum memesan antrean buku. Jika buku yang Anda inginkan sedang dipinjam orang lain, buka katalog dan klik tombol <strong>"Pesan Buku (Reservasi Antrean)"</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('koleksi')}
                    className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                    <span>Jelajahi Katalog Buku OPAC</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {myReservations.map((rsv) => {
                    const linkedBook = buku.find((b) => b.id === rsv.bukuId);
                    const isReady = rsv.status === 'SIAP_DIAMBIL';
                    const isWaiting = rsv.status === 'MENUNGGU';

                    return (
                      <div
                        key={rsv.id}
                        className={`p-5 rounded-3xl border transition-all space-y-4 ${
                          isReady
                            ? 'bg-gradient-to-r from-emerald-50 via-teal-50/50 to-white border-emerald-300 shadow-md ring-2 ring-emerald-400/40'
                            : 'bg-white border-slate-200 shadow-2xs hover:shadow-xs'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5">
                            <div className="w-16 h-22 rounded-xl overflow-hidden bg-slate-100 shadow-xs shrink-0 border border-slate-200">
                              <BookCover
                                coverUrl={rsv.coverUrl || linkedBook?.coverUrl}
                                title={rsv.judulBuku}
                                category={linkedBook ? linkedBook.klasifikasiDdc : 'Buku'}
                                className="w-full h-full object-cover"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                  {rsv.nomorReservasi}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  Tanggal Pesan: {rsv.tanggalReservasi}
                                </span>
                              </div>

                              <h4 className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">
                                {rsv.judulBuku}
                              </h4>
                              <p className="text-xs text-slate-600">
                                Pengarang: <strong>{rsv.pengarang || linkedBook?.pengarangId || '-'}</strong>
                              </p>

                              {rsv.catatanPemustaka && (
                                <p className="text-[11px] text-slate-500 italic">
                                  Catatan Anda: "{rsv.catatanPemustaka}"
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-2 shrink-0">
                            {isReady ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white font-black text-xs shadow-xs animate-pulse">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>SIAP DIAMBIL</span>
                                </span>
                                {rsv.batasAmbil && (
                                  <span className="text-[10px] text-emerald-800 font-bold">
                                    Batas Ambil: {rsv.batasAmbil}
                                  </span>
                                )}
                              </div>
                            ) : isWaiting ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-xs">
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Antrean #{rsv.urutanAntrean}</span>
                                </span>
                                {rsv.estimasiTersedia && (
                                  <span className="text-[10px] text-slate-500">
                                    Estimasi: {rsv.estimasiTersedia}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-bold text-xs">
                                {rsv.status}
                              </span>
                            )}

                            {(isWaiting || isReady) && (
                              <button
                                type="button"
                                onClick={() => handleCancelReservation(rsv.id)}
                                className="px-3 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                              >
                                Batalkan Antrean
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Petunjuk Pengambilan jika SIAP_DIAMBIL */}
                        {isReady && (
                          <div className="p-3 bg-emerald-100/70 border border-emerald-300 rounded-2xl flex items-center justify-between gap-3 text-xs text-emerald-950">
                            <div className="flex items-center gap-2">
                              <BellRing className="w-4 h-4 text-emerald-700 shrink-0" />
                              <span>
                                Buku fisik (Barcode:{' '}
                                <strong className="font-mono text-emerald-900">
                                  {rsv.barcode || 'Tersedia'}
                                </strong>
                                ) telah disiapkan untuk Anda. Tunjukkan nomor{' '}
                                <strong className="font-mono">{rsv.nomorReservasi}</strong> atau Kartu Anggota Anda ke petugas sirkulasi.
                              </span>
                            </div>
                          </div>
                        )}

                        {rsv.catatanPetugas && !isReady && (
                          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700">
                            <strong>Catatan Petugas:</strong> {rsv.catatanPetugas}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB 5: KARTU ANGGOTA DIGITAL                                      */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'kartu' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6 print:border-none print:shadow-none print:p-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 no-print">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-blue-600" />
                  <span>Kartu Anggota Perpustakaan Resmi SMASA Kudus</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tampilkan, unduh, atau cetak Kartu Anggota Perpustakaan Anda (tampak depan maupun tampak belakang) untuk akses layanan sirkulasi, peminjaman mandiri, dan QR Check-In pintu masuk perpustakaan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPhotoStudioModal(true)}
                  className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-600" />
                  <span>{hasOfficialMemberPhoto(currentMember.foto) ? 'Ganti Foto Diri' : 'Masukkan Foto Diri'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowQrPassModal(true)}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCodeIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span>QR Check-In</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadMemberCardPng(
                      currentMember,
                      {
                        ...settings,
                        ktaTemplate: mandiriCardTemplate,
                        ktaSusunanCetak: mandiriCardSide === 'depan_dan_belakang' ? 'perpus_depan_belakang' : 'depan_saja',
                      },
                      mandiriCardSide !== 'depan_saja',
                      mandiriCardTemplate,
                      { onlyBack: mandiriCardSide === 'belakang_saja' }
                    )
                  }
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Kartu (PNG)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    printMemberCardsIdentical(
                      [currentMember],
                      {
                        ...settings,
                        ktaTemplate: mandiriCardTemplate,
                        ktaSusunanCetak: mandiriCardSide === 'depan_dan_belakang' ? 'perpus_depan_belakang' : 'depan_saja',
                      },
                      mandiriCardSide !== 'depan_saja',
                      `Kartu_Anggota_Perpustakaan_${currentMember.nomorAnggota}_${currentMember.nama}`,
                      mandiriCardTemplate,
                      { onlyBack: mandiriCardSide === 'belakang_saja' }
                    )
                  }
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kartu</span>
                </button>
              </div>
            </div>

            {/* Pilihan Tampilan Sisi Kartu Perpustakaan (Depan / Belakang) */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 no-print">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span>Pilih Sisi Kartu Anggota Perpustakaan yang Ditampilkan / Dicetak:</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {mandiriCardSide === 'depan_dan_belakang'
                    ? 'Menampilkan tampak Depan & Belakang'
                    : mandiriCardSide === 'depan_saja'
                    ? 'Hanya tampak Depan'
                    : 'Hanya tampak Belakang (Tata Tertib & TTD Perpustakaan)'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMandiriCardSide('depan_dan_belakang')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    mandiriCardSide === 'depan_dan_belakang'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  <span>🎴 Depan &amp; Belakang (Lengkap)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMandiriCardSide('depan_saja')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    mandiriCardSide === 'depan_saja'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  <span>🖼️ Tampak Depan Saja</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMandiriCardSide('belakang_saja')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    mandiriCardSide === 'belakang_saja'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  <span>📜 Tampak Belakang Saja</span>
                </button>
              </div>

              {/* Pilihan Desain Kartu Perpustakaan (Hanya Desain Perpustakaan Resmi) */}
              <div className="pt-3 border-t border-slate-200">
                <div className="text-[11px] font-bold text-slate-600 mb-2">
                  Pilih Desain / Tema Kartu Anggota Perpustakaan:
                </div>
                <div className="flex flex-wrap gap-2">
                  {KTA_TEMPLATES.filter((tpl) =>
                    ['klasik', 'modern', 'minimalis', 'emas', 'vertikal'].includes(tpl.id)
                  ).map((tpl) => {
                    const active = mandiriCardTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setMandiriCardTemplate(tpl.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                        title={tpl.desc}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div id="printable-area" className="flex justify-center py-6 print:p-0 print:m-0 print:w-full">
              <KartuAnggota
                anggota={currentMember}
                settings={{
                  ...settings,
                  ktaTemplate: mandiriCardTemplate,
                  ktaSusunanCetak: mandiriCardSide === 'depan_dan_belakang' ? 'perpus_depan_belakang' : 'depan_saja',
                }}
                showFront={mandiriCardSide !== 'belakang_saja'}
                showBack={mandiriCardSide !== 'depan_saja'}
                onClickQr={() => setShowQrPassModal(true)}
                onClickPhoto={() => setShowPhotoStudioModal(true)}
              />
            </div>
          </div>
        )}

        <QrMemberModal
          anggota={showQrPassModal ? currentMember : null}
          settings={settings}
          onClose={() => setShowQrPassModal(false)}
        />

        <MemberPhotoStudioModal
          anggota={showPhotoStudioModal ? currentMember : null}
          settings={settings}
          onClose={() => setShowPhotoStudioModal(false)}
        />

        <ChangePasswordModal
          isOpen={showChangePasswordModal}
          onClose={() => setShowChangePasswordModal(false)}
          user={currentUser}
        />
      </main>
      </div>

      <FloatingChatButton currentUser={currentUser} />
    </div>
  );
};
