import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Search,
  Barcode as BarcodeIcon,
  CreditCard,
  User as UserIcon,
  LogOut,
  ExternalLink,
  Plus,
  Trash2,
  Calendar,
  Check,
  Printer,
  History,
  Info,
  Camera,
  Upload,
  QrCode as QrCodeIcon,
  Download,
  MessageSquarePlus,
  Send,
  X,
  Menu,
  KeyRound,
  CalendarClock,
  BellRing,
  LayoutDashboard,
  Palette,
  Bell,
  ArrowRight,
  MapPin,
  Phone,
  FileCheck2,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Clapperboard,
  Star,
} from 'lucide-react';
import { DatabaseState, db, formatMasaBerlakuDisplay } from '../services/db';
import { User, Anggota, Buku, Eksemplar, Peminjaman, PeminjamanItem, UserRole, Settings } from '../types';
import { BarcodeRenderer } from '../components/BarcodeRenderer';
import { ExactMemberCardPreview } from '../components/ExactMemberCardPreview';
import { QrMemberModal } from '../components/QrMemberModal';
import { MemberPhotoStudioModal } from '../components/MemberPhotoStudioModal';
import { BuktiPeminjamanSlip } from '../components/CetakBukti';
import { KopSurat, LogoSmasaKudus } from '../components/KopSurat';
import { BookCover } from '../components/BookCover';
import { BookDetailModal } from '../components/BookDetailModal';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { RuangBacaVirtualSibi } from '../components/RuangBacaVirtualSibi';
import { KaryaSiswaGuruGallery } from '../components/KaryaSiswaGuruGallery';
import { RatingKritikSaranSection } from '../components/RatingKritikSaranSection';
import { FloatingChatButton } from '../components/FloatingChatButton';
import { MemberPhoto } from '../components/MemberPhoto';
import {
  BookRequestCoverField,
  REQUEST_BUKU_KATEGORI_OPTIONS,
  REQUEST_BUKU_KATEGORI_LAINNYA,
} from '../components/BookRequestCoverField';
import { hasOfficialMemberPhoto } from '../utils/memberPhotoHelper';
import {
  DASHBOARD_THEMES,
  DashboardThemeId,
  DashboardThemePreset,
} from '../utils/dashboardTheme';
import {
  downloadLoanReceiptPng,
  printLoanReceiptIdentical,
  downloadMemberCardPng,
  printMemberCardsIdentical,
} from '../utils/printAndDownload';
import { voiceNotifier } from '../utils/voiceNotifier';
import { getRoleShortLabel } from '../utils/permissions';

export type MandiriTab =
  | 'dashboard'
  | 'koleksi'
  | 'ruangbaca'
  | 'karya'
  | 'profil'
  | 'kartu'
  | 'pinjam'
  | 'perpanjang'
  | 'riwayat'
  | 'request'
  | 'kritiksaran'
  | 'reservasi';

interface LayananMandiriViewProps {
  dbState: DatabaseState;
  currentUser: User;
  onLogout: () => void;
  onGoToPublic: () => void;
  onSwitchUser?: (role: UserRole) => void;
  theme?: DashboardThemePreset;
  onChangeTheme?: (id: DashboardThemeId) => void;
}

export const LayananMandiriView: React.FC<LayananMandiriViewProps> = ({
  dbState,
  currentUser,
  onLogout,
  onGoToPublic,
  theme = DASHBOARD_THEMES[0],
  onChangeTheme,
}) => {
  const { anggota, buku, eksemplar, peminjaman, denda, kunjungan, settings, feedbackLayanan = [] } = dbState;
  const isDark = theme.isDark;
  const ruangBacaAktif = settings?.ruangBacaAktif !== false;
  const isRegisteredMemberForKarya = currentUser.role !== 'TAMU';
  const karyaAktif = settings?.karyaAktif !== false && isRegisteredMemberForKarya;

  // Active tab state - default to themed Dashboard Pemustaka
  const [activeTab, setActiveTab] = useState<MandiriTab>('dashboard');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('siperpus_sidebar_collapsed');
      if (saved !== null) return saved === '1' || saved === 'true';
      return localStorage.getItem('siperpus_member_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  useEffect(() => {
    if (!ruangBacaAktif && activeTab === 'ruangbaca') {
      setActiveTab('dashboard');
    }
    if (!karyaAktif && activeTab === 'karya') {
      setActiveTab('dashboard');
    }
  }, [ruangBacaAktif, karyaAktif, activeTab]);

  useEffect(() => {
    const syncTabs: MandiriTab[] = ['dashboard', 'pinjam', 'perpanjang', 'reservasi', 'profil'];
    if (syncTabs.includes(activeTab)) {
      db.pullFromServer(false).catch(() => {});
      if (settings.sirkulasiGasUrl && settings.sirkulasiGasAutoSync !== false) {
        db.pullSirkulasiFromGas({ force: false }).catch(() => {});
      }
    }
  }, [activeTab, settings.sirkulasiGasUrl, settings.sirkulasiGasAutoSync]);

  const toggleDesktopSidebar = () => {
    setIsDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('siperpus_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleGroupCollapse = (groupName: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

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
  const effectiveCardSettings = useMemo<Settings>(
    () => ({
      ...settings,
      ktaTemplate: 'klasik',
      ktaUkuranKartu: 'cr80',
      ktaSusunanCetak: 'perpus_depan_belakang',
    }),
    [settings]
  );

  // Find linked member record (normalized, excluding '-' placeholders)
  const normKey = (v?: string | null) => String(v || '').trim().toLowerCase();
  const hasRealId = (v?: string | null) => {
    const s = normKey(v);
    return Boolean(s && s !== '-');
  };
  const userNisNipNorm = normKey(currentUser.nisNip);
  const userNisnNorm = normKey(currentUser.nisn);
  const userUsernameNorm = normKey(currentUser.username);
  const userNamaNorm = normKey(currentUser.nama);

  const rawFoundMember = anggota.find(
    (a) =>
      (currentUser.anggotaId && a.id === currentUser.anggotaId) ||
      (hasRealId(userNisNipNorm) && normKey(a.nisNip) === userNisNipNorm) ||
      (hasRealId(userNisnNorm) && normKey(a.nisn) === userNisnNorm) ||
      (hasRealId(userUsernameNorm) && normKey(a.nomorAnggota) === userUsernameNorm) ||
      (Boolean(userNamaNorm) && normKey(a.nama) === userNamaNorm)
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

  // Determine borrowing rules & role-specific messaging synced with db.getMemberLoanLimit
  const role = currentUser.role;
  const roleLimits = db.getMemberLoanLimit(currentMember.jenisAnggota);
  const maxBooks = roleLimits.maxBooks;
  const durationDays = roleLimits.durationDays;

  const roleMeta = useMemo(() => {
    const filterActions = (
      actions: {
        label: string;
        tab: MandiriTab;
        icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
        primary: boolean;
      }[]
    ) => (ruangBacaAktif ? actions : actions.filter((a) => a.tab !== 'ruangbaca'));

    if (role === 'GURU') {
      return {
        label: 'Guru / Tenaga Pendidik',
        shortLabel: getRoleShortLabel(role),
        portalTitle: 'Dashboard Layanan Guru',
        idLabel: 'NIP',
        unitLabel: 'Mata Pelajaran / Unit',
        unitFallback: 'Tenaga Pendidik',
        subtitle:
          `Pantau referensi ajar, pinjaman hingga ${maxBooks} buku selama ${durationDays} hari, Buku Panduan Guru SIBI, dan pengajuan pengadaan koleksi.`,
        entitlementNote:
          `Sebagai Tenaga Pendidik, Anda berhak meminjam hingga ${maxBooks} koleksi sekaligus selama ${durationDays} hari, mengakses Buku Panduan Guru di Ruang Baca Virtual, serta mengajukan prioritas pengadaan buku referensi.`,
        recHeading: 'Rekomendasi Referensi & Bahan Ajar',
        recSub: 'Koleksi terbaru untuk mendukung pembelajaran dan literasi kelas',
        quickActions: filterActions([
          { label: 'Pinjam Mandiri', tab: 'pinjam' as MandiriTab, icon: BarcodeIcon, primary: true },
          { label: 'Ruang Baca Virtual', tab: 'ruangbaca' as MandiriTab, icon: BookOpen, primary: false },
          { label: 'Request / Usulan Buku', tab: 'request' as MandiriTab, icon: MessageSquarePlus, primary: false },
        ]),
      };
    }
    if (role === 'TENDIK') {
      return {
        label: 'Tenaga Kependidikan',
        shortLabel: getRoleShortLabel(role),
        portalTitle: 'Dashboard Layanan Tendik',
        idLabel: 'NIP / ID Pegawai',
        unitLabel: 'Unit / Bagian',
        unitFallback: 'Tata Usaha / Staf Sekolah',
        subtitle:
          `Akses katalog buku kerja & literasi hingga ${maxBooks} buku selama ${durationDays} hari, perpanjangan mandiri, serta layanan kartu digital.`,
        entitlementNote:
          `Sebagai Tenaga Kependidikan, Anda berhak meminjam hingga ${maxBooks} koleksi selama ${durationDays} hari, melakukan perpanjangan mandiri online, serta memanfaatkan koleksi digital Ruang Baca Virtual.`,
        recHeading: 'Rekomendasi Koleksi & Literasi Umum',
        recSub: 'Pilihan buku pengembangan diri, administrasi, dan bacaan populer',
        quickActions: filterActions([
          { label: 'Pinjam Mandiri', tab: 'pinjam' as MandiriTab, icon: BarcodeIcon, primary: true },
          { label: 'Perpanjangan Buku', tab: 'perpanjang' as MandiriTab, icon: RotateCw, primary: false },
          { label: 'Ruang Baca Virtual', tab: 'ruangbaca' as MandiriTab, icon: BookOpen, primary: false },
        ]),
      };
    }
    if (role === 'TAMU') {
      return {
        label: 'Pemustaka Umum / Tamu',
        shortLabel: getRoleShortLabel(role),
        portalTitle: 'Dashboard Pemustaka Umum',
        idLabel: 'NIK / Identitas Tamu',
        unitLabel: 'Instansi / Asal',
        unitFallback: 'Masyarakat Umum / Alumni',
        subtitle:
          'Jelajahi katalog OPAC sekolah, akses ribuan e-book gratis di Ruang Baca Virtual, dan pantau status kunjungan Anda.',
        entitlementNote:
          `Pemustaka Umum / Tamu dapat memanfaatkan layanan baca di tempat, meminjam hingga ${maxBooks} koleksi selama ${durationDays} hari sesuai ketentuan keanggotaan, serta mengakses koleksi digital Ruang Baca Virtual.`,
        recHeading: 'Koleksi Pilihan Perpustakaan',
        recSub: 'Buku populer, sejarah, dan bacaan umum yang tersedia di rak',
        quickActions: filterActions([
          { label: 'Katalog OPAC', tab: 'koleksi' as MandiriTab, icon: Search, primary: true },
          { label: 'Ruang Baca Virtual', tab: 'ruangbaca' as MandiriTab, icon: BookOpen, primary: false },
          { label: 'Cetak Kartu Anggota (KTA)', tab: 'kartu' as MandiriTab, icon: CreditCard, primary: false },
        ]),
      };
    }
    return {
      label: 'Siswa',
      shortLabel: getRoleShortLabel(role),
      portalTitle: 'Dashboard Layanan Siswa',
      idLabel: 'NIS',
      unitLabel: 'Kelas',
      unitFallback: 'Siswa Aktif',
      subtitle:
        'Pantau buku pelajaran & literasi yang dipinjam, sisa waktu pengembalian, status bebas pustaka, serta ribuan e-book gratis.',
      entitlementNote:
        `Sebagai Siswa aktif, Anda berhak meminjam hingga ${maxBooks} buku selama ${durationDays} hari, memperpanjang pinjaman secara mandiri, mengakses Ruang Baca Virtual, dan mencetak Kartu Anggota digital.`,
      recHeading: 'Rekomendasi Buku Pelajaran & Fiksi Populer',
      recSub: 'Pilihan koleksi menarik yang tersedia untuk langsung dipinjam',
      quickActions: filterActions([
        { label: 'Pinjam Mandiri', tab: 'pinjam' as MandiriTab, icon: BarcodeIcon, primary: true },
        { label: 'Ruang Baca Virtual', tab: 'ruangbaca' as MandiriTab, icon: BookOpen, primary: false },
        { label: 'Cetak Kartu Anggota (KTA)', tab: 'kartu' as MandiriTab, icon: CreditCard, primary: false },
      ]),
    };
  }, [role, ruangBacaAktif, maxBooks, durationDays]);

  const roleLabel = roleMeta.label;

  const memberIdStr = String(currentMember.id || '').trim();
  const memberNomorNorm = normKey(currentMember.nomorAnggota);
  const memberNisNipNorm = normKey(currentMember.nisNip);
  const memberNisnNorm = normKey(currentMember.nisn);
  const memberNamaNorm = normKey(currentMember.nama);

  // Active loans for this user (case-insensitive & trimmed matching with fallbacks)
  const userLoans = peminjaman.filter(
    (p) =>
      (Boolean(memberIdStr) && p.anggotaId === memberIdStr) ||
      (hasRealId(memberNomorNorm) && normKey(p.nomorAnggota) === memberNomorNorm) ||
      (hasRealId(memberNisNipNorm) && normKey(p.nisNip) === memberNisNipNorm) ||
      (hasRealId(memberNisnNorm) && normKey((p as any).nisn) === memberNisnNorm) ||
      (Boolean(memberNamaNorm) &&
        normKey(p.namaAnggota) === memberNamaNorm &&
        (!rawFoundMember || !p.anggotaId || String(p.anggotaId).startsWith('AGT-')))
  );
  const userLoanIdSet = new Set(userLoans.map((l) => l.id));

  const activeBorrowedItems: { loan: Peminjaman; item: PeminjamanItem; book?: Buku }[] = [];
  userLoans.forEach((loan) => {
    (loan.items || []).forEach((item) => {
      if (item.status === 'DIPINJAM' || item.status === 'TERLAMBAT') {
        const book = buku.find((b) => b.id === item.bukuId);
        activeBorrowedItems.push({ loan, item, book });
      }
    });
  });

  const todayIso = new Date().toISOString().split('T')[0];
  const overdueBorrowedItems = activeBorrowedItems.filter(
    ({ item }) => todayIso > item.tanggalJatuhTempo
  );
  const totalHistoryBooks = userLoans.reduce((sum, l) => sum + (l.items?.length || l.jumlahBuku || 0), 0);

  const totalBorrowed = activeBorrowedItems.length;
  const remainingQuota = Math.max(0, maxBooks - totalBorrowed);

  // Member visits history
  const myVisits = useMemo(
    () =>
      (kunjungan || []).filter(
        (k) =>
          (k.anggotaId && k.anggotaId === currentMember.id) ||
          (k.nomorAnggota &&
            k.nomorAnggota.toLowerCase() === currentMember.nomorAnggota.toLowerCase()) ||
          k.nama.toLowerCase() === currentMember.nama.toLowerCase()
      ),
    [kunjungan, currentMember.id, currentMember.nomorAnggota, currentMember.nama]
  );

  // Unpaid fines for this member
  const memberFines = denda.filter(
    (d) =>
      d.status !== 'LUNAS' &&
      ((Boolean(memberIdStr) && d.anggotaId === memberIdStr) ||
        (Boolean(d.peminjamanId) && userLoanIdSet.has(d.peminjamanId)) ||
        (hasRealId(memberNomorNorm) && normKey((d as any).nomorAnggota) === memberNomorNorm) ||
        (hasRealId(memberNisNipNorm) && normKey((d as any).nisNip) === memberNisNipNorm) ||
        (Boolean(memberNamaNorm) && normKey(d.namaAnggota) === memberNamaNorm))
  );
  const totalUnpaidFines = memberFines.reduce((sum, d) => sum + d.sisaDenda, 0);
  const isEligibleBebasPustaka = totalBorrowed === 0 && totalUnpaidFines === 0;
  const masaBerlakuFormatted = formatMasaBerlakuDisplay(
    currentMember.masaBerlaku,
    currentMember.kelas,
    currentMember.jenisAnggota,
    currentMember.rombel
  );

  // Active book reservations for this member/student
  const myReservations = (dbState.reservasiBuku || []).filter(
    (r) =>
      (Boolean(memberIdStr) && r.anggotaId === memberIdStr) ||
      (hasRealId(memberNomorNorm) && normKey(r.nomorAnggota) === memberNomorNorm) ||
      (hasRealId(memberNisNipNorm) && normKey(r.nisNip) === memberNisNipNorm) ||
      (Boolean(memberNamaNorm) && normKey(r.namaAnggota) === memberNamaNorm)
  );

  const readyReservations = myReservations.filter((r) => r.status === 'SIAP_DIAMBIL');
  const hasReadyReservation = readyReservations.length > 0;

  // Dynamic greeting & formatted date matching Admin DashboardView
  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat Pagi';
    if (h < 15) return 'Selamat Siang';
    if (h < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }, []);

  const formattedDateDisplay = useMemo(() => {
    return new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  // Role-tailored recommended books (books with verified cover & available copies first)
  const recommendedBooks = useMemo(() => {
    const availByBook = new Map<string, number>();
    for (const e of eksemplar) {
      if (e.status === 'TERSEDIA') {
        availByBook.set(e.bukuId, (availByBook.get(e.bukuId) || 0) + 1);
      }
    }
    const roleMatch = (b: Buku): number => {
      const text = `${b.judul} ${b.subjudul || ''} ${b.klasifikasiDdc || ''}`.toLowerCase();
      if (role === 'GURU') {
        return /\b(kurikulum|panduan|pendidikan|pengajaran|metode|fisika|kimia|biologi|matematika|ekonomi|sejarah|sosiologi|geografi)\b/.test(
          text
        )
          ? 2
          : 0;
      }
      if (role === 'SISWA') {
        return /\b(novel|laskar|bumi|negeri|sma|kelas|matematika|fisika|kimia|biologi|sejarah|bahasa|utbk|olimpiade)\b/.test(
          text
        )
          ? 2
          : 0;
      }
      if (role === 'TENDIK') {
        return /\b(manajemen|administrasi|komputer|perpustakaan|komunikasi|kepemimpinan|psikologi|motivasi|hukum)\b/.test(
          text
        )
          ? 2
          : 0;
      }
      return /\b(sejarah|biografi|budaya|novel|ensiklopedia|indonesia|kudus|filsafat|agama)\b/.test(
        text
      )
        ? 2
        : 0;
    };

    return [...buku]
      .sort((a, b) => {
        const scoreA =
          (a.coverUrl ? 4 : 0) +
          ((availByBook.get(a.id) || 0) > 0 ? 3 : 0) +
          roleMatch(a);
        const scoreB =
          (b.coverUrl ? 4 : 0) +
          ((availByBook.get(b.id) || 0) > 0 ? 3 : 0) +
          roleMatch(b);
        return scoreB - scoreA;
      })
      .slice(0, 6);
  }, [buku, eksemplar, role]);

  const pageTitles: Record<MandiriTab, string> = {
    dashboard: roleMeta.portalTitle,
    koleksi: 'Katalog Koleksi Buku (OPAC)',
    reservasi: 'Reservasi & Antrean Buku Saya',
    ruangbaca: 'Ruang Baca Virtual (E-Book)',
    karya: 'Karya Siswa & Guru',
    pinjam: 'Peminjaman Mandiri Barcode',
    perpanjang: 'Perpanjangan & Pengembalian Mandiri',
    riwayat: 'Riwayat Transaksi Peminjaman',
    request: 'Request / Usulan Pengadaan Buku',
    kritiksaran: 'Kritik & Saran',
    profil: 'Data Diri & Foto Profil Anggota',
    kartu: 'Kartu Anggota Digital (KTA)',
  };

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
  const [userReqKategoriCustom, setUserReqKategoriCustom] = useState('');
  const [userReqCoverUrl, setUserReqCoverUrl] = useState('');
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
      const resolvedKategori =
        userReqKategori === REQUEST_BUKU_KATEGORI_LAINNYA
          ? userReqKategoriCustom.trim() || 'Lainnya'
          : userReqKategori;
      const created = db.createBookRequest({
        judulBuku: userReqJudul,
        pengarang: userReqPengarang,
        penerbit: userReqPenerbit,
        isbn: userReqIsbn,
        kategoriUsulan: resolvedKategori,
        coverUrl: userReqCoverUrl,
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
      setUserReqKategoriCustom('');
      setUserReqCoverUrl('');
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

  const activeMenuStyles: Record<
    MandiriTab,
    { gradient: string; shadow: string; accent: string }
  > = {
    dashboard: {
      gradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 55%, #1D4ED8 100%)',
      shadow: '0 10px 20px -8px rgba(37, 99, 235, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#2563EB',
    },
    koleksi: {
      gradient: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 55%, #4338CA 100%)',
      shadow: '0 10px 20px -8px rgba(79, 70, 229, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#4F46E5',
    },
    ruangbaca: {
      gradient: 'linear-gradient(135deg, #D946EF 0%, #C026D3 55%, #A21CAF 100%)',
      shadow: '0 10px 20px -8px rgba(192, 38, 211, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#C026D3',
    },
    karya: {
      gradient: 'linear-gradient(135deg, #EC4899 0%, #DB2777 55%, #BE185D 100%)',
      shadow: '0 10px 20px -8px rgba(219, 39, 119, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#DB2777',
    },
    pinjam: {
      gradient: 'linear-gradient(135deg, #06B6D4 0%, #0891B2 55%, #0E7490 100%)',
      shadow: '0 10px 20px -8px rgba(8, 145, 178, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0891B2',
    },
    perpanjang: {
      gradient: 'linear-gradient(135deg, #10B981 0%, #059669 55%, #047857 100%)',
      shadow: '0 10px 20px -8px rgba(5, 150, 105, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#059669',
    },
    reservasi: {
      gradient: 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 55%, #6D28D9 100%)',
      shadow: '0 10px 20px -8px rgba(124, 58, 237, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#7C3AED',
    },
    riwayat: {
      gradient: 'linear-gradient(135deg, #0EA5E9 0%, #0284C7 55%, #0369A1 100%)',
      shadow: '0 10px 20px -8px rgba(2, 132, 199, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0284C7',
    },
    request: {
      gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 55%, #B45309 100%)',
      shadow: '0 10px 20px -8px rgba(217, 119, 6, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#D97706',
    },
    kritiksaran: {
      gradient: 'linear-gradient(135deg, #FB923C 0%, #EA580C 55%, #C2410C 100%)',
      shadow: '0 10px 20px -8px rgba(234, 88, 12, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#EA580C',
    },
    profil: {
      gradient: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 55%, #0F766E 100%)',
      shadow: '0 10px 20px -8px rgba(13, 148, 136, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0D9488',
    },
    kartu: {
      gradient: 'linear-gradient(135deg, #A855F7 0%, #9333EA 55%, #7E22CE 100%)',
      shadow: '0 10px 20px -8px rgba(147, 51, 234, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#9333EA',
    },
  };

  const memberNavItems: {
    key: MandiriTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    group?: string;
    badge?: string | number;
    badgeAlert?: boolean;
  }[] = [
    {
      key: 'dashboard',
      label: 'Dashboard Pemustaka',
      shortLabel: 'Dashboard',
      icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
    },
    {
      key: 'koleksi',
      label: 'Katalog OPAC',
      shortLabel: 'Katalog',
      icon: <Search className="w-[18px] h-[18px]" />,
      group: 'Katalog & Layanan',
    },
    ...(ruangBacaAktif
      ? [
          {
            key: 'ruangbaca' as MandiriTab,
            label: 'Ruang Baca Virtual',
            shortLabel: 'E-Book',
            icon: <BookOpen className="w-[18px] h-[18px]" />,
            badge: 'E-BOOK',
          },
        ]
      : []),
    ...(karyaAktif
      ? [
          {
            key: 'karya' as MandiriTab,
            label: 'Karya Siswa & Guru',
            shortLabel: 'Karya',
            icon: <Clapperboard className="w-[18px] h-[18px]" />,
            badge: 'VIDEO',
          },
        ]
      : []),
    {
      key: 'pinjam',
      label: 'Pinjam Mandiri',
      shortLabel: 'Pinjam',
      icon: <BarcodeIcon className="w-[18px] h-[18px]" />,
      badge: cart.length > 0 ? cart.length : undefined,
    },
    {
      key: 'perpanjang',
      label: 'Perpanjangan Mandiri',
      shortLabel: 'Perpanjang',
      icon: <RotateCw className="w-[18px] h-[18px]" />,
      badge: activeBorrowedItems.length > 0 ? activeBorrowedItems.length : undefined,
      badgeAlert: overdueBorrowedItems.length > 0,
    },
    {
      key: 'reservasi',
      label: 'Reservasi Buku Saya',
      shortLabel: 'Reservasi',
      icon: <CalendarClock className="w-[18px] h-[18px]" />,
      badge: myReservations.length > 0 ? myReservations.length : undefined,
      badgeAlert: hasReadyReservation,
    },
    {
      key: 'riwayat',
      label: 'Riwayat Transaksi',
      shortLabel: 'Riwayat',
      icon: <History className="w-[18px] h-[18px]" />,
    },
    {
      key: 'request',
      label: 'Request / Usulan Buku',
      shortLabel: 'Request',
      icon: <MessageSquarePlus className="w-[18px] h-[18px]" />,
      badge: myBookRequests.length > 0 ? myBookRequests.length : undefined,
    },
    {
      key: 'kritiksaran',
      label: 'Kritik & Saran',
      shortLabel: 'Kritik & Saran',
      icon: <Star className="w-[18px] h-[18px]" />,
      badge: feedbackLayanan.length > 0 ? feedbackLayanan.length : undefined,
    },
    {
      key: 'profil',
      label: 'Data Diri & Foto',
      shortLabel: 'Profil',
      icon: <UserIcon className="w-[18px] h-[18px]" />,
      group: 'Profil & Kartu',
    },
    {
      key: 'kartu',
      label: 'Cetak Kartu Anggota (KTA)',
      shortLabel: 'Kartu KTA',
      icon: <CreditCard className="w-[18px] h-[18px]" />,
    },
  ];

  const dashboardKpiCards = [
    {
      label: 'Buku Sedang Dipinjam',
      value: `${totalBorrowed}`,
      subMetric: `/ ${maxBooks} Maks`,
      meta:
        overdueBorrowedItems.length > 0
          ? `${overdueBorrowedItems.length} buku melewati jatuh tempo`
          : `Sisa kuota pinjam ${remainingQuota} buku`,
      accentColor: overdueBorrowedItems.length > 0 ? '#E11D48' : theme.primary,
      icon: BookOpen,
      orb: theme.kpiOrbs[0],
      tab: 'perpanjang' as MandiriTab,
    },
    {
      label: 'Aktivitas Baca & Kunjungan',
      value: `${totalHistoryBooks}`,
      subMetric: `${myVisits.length} Kunj.`,
      meta: `Durasi ${durationDays} hari · ${userLoans.length} transaksi`,
      accentColor: '#10B981',
      icon: History,
      orb: theme.kpiOrbs[1],
      tab: 'riwayat' as MandiriTab,
    },
    {
      label: 'Reservasi & Usulan Buku',
      value: `${myReservations.length}`,
      subMetric: `${myBookRequests.length} Request`,
      meta: hasReadyReservation
        ? `${readyReservations.length} buku siap diambil di meja sirkulasi`
        : 'Antrean pesanan & usulan koleksi',
      accentColor: hasReadyReservation ? '#059669' : '#D97706',
      icon: CalendarClock,
      orb: theme.kpiOrbs[2],
      tab: 'reservasi' as MandiriTab,
    },
    role === 'SISWA'
      ? {
          label: 'Denda & Bebas Pustaka',
          value: totalUnpaidFines > 0 ? `Rp${totalUnpaidFines.toLocaleString('id-ID')}` : 'Rp0',
          subMetric: isEligibleBebasPustaka ? 'Layak' : 'Tertahan',
          meta: isEligibleBebasPustaka
            ? 'Memenuhi syarat Surat Bebas Pustaka'
            : 'Selesaikan pinjaman/denda terlebih dulu',
          accentColor: isEligibleBebasPustaka ? '#059669' : '#E11D48',
          icon: FileCheck2,
          orb: theme.kpiOrbs[3],
          tab: 'perpanjang' as MandiriTab,
        }
      : {
          label: 'Status Denda & Anggota',
          value: totalUnpaidFines > 0 ? `Rp${totalUnpaidFines.toLocaleString('id-ID')}` : 'Bebas',
          subMetric: currentMember.status,
          meta: `Berlaku s.d. ${masaBerlakuFormatted}`,
          accentColor: totalUnpaidFines > 0 ? '#E11D48' : '#059669',
          icon: CheckCircle2,
          orb: theme.kpiOrbs[3],
          tab: 'profil' as MandiriTab,
        },
  ];

  const getDaysDiffFromToday = (dueDate: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate}T00:00:00`);
    return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  return (
    <div
      data-admin-theme={theme.id}
      data-dark={isDark ? 'true' : 'false'}
      style={
        {
          background: theme.canvasStyle,
          '--t3d-card-bg': theme.cardBg,
          '--t3d-card-border': theme.cardBorder,
          '--t3d-card-shadow': theme.cardShadow,
          '--t3d-card-hover-shadow': theme.cardHoverShadow,
          '--t3d-accent': theme.primary,
          '--t3d-accent-soft': theme.primarySoftBg,
        } as React.CSSProperties
      }
      className="min-h-[100dvh] w-full overflow-x-clip flex flex-col font-sans transition-colors duration-300"
    >
      <div className="flex-1 flex">
        {/* Mobile Backdrop */}
        {isMobileNavOpen && (
          <div
            onClick={() => setIsMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          />
        )}

        {/* ======================================================== */}
        {/* SIDEBAR NAVIGASI 3D (DISAMAKAN DENGAN DASHBOARD ADMIN)   */}
        {/* ======================================================== */}
        <aside
          style={{
            background: theme.sidebarBg,
            borderColor: theme.sidebarBorder,
            color: theme.sidebarText,
          }}
          className={`fixed lg:sticky top-0 left-0 z-50 w-[276px] ${
            isDesktopCollapsed ? 'lg:w-[76px]' : 'lg:w-[276px]'
          } h-[100dvh] max-h-[100dvh] self-start shrink-0 overflow-hidden backdrop-blur-xl flex flex-col transition-all duration-300 ease-in-out no-print border-r shadow-xl lg:shadow-none ${
            isMobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Brand Header (Identik dengan Sidebar Admin) */}
          <div
            style={{ borderColor: theme.sidebarBorder }}
            className={`shrink-0 py-3.5 border-b flex items-center ${
              isDesktopCollapsed ? 'px-2.5 lg:flex-col lg:gap-2 lg:justify-center' : 'px-4 justify-between gap-2'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="orb-3d w-10 h-10 rounded-xl flex items-center justify-center shrink-0 p-1"
                style={{
                  background: theme.kpiOrbs[0].bg,
                  boxShadow: theme.kpiOrbs[0].shadow,
                }}
              >
                {settings?.webLogoUrl ? (
                  <img
                    src={settings.webLogoUrl}
                    alt="Logo"
                    className="w-full h-full rounded-lg object-contain bg-white/95 p-0.5"
                  />
                ) : (
                  <LogoSmasaKudus className="w-8 h-8 object-contain" />
                )}
              </div>
              <div className={`min-w-0 ${isDesktopCollapsed ? 'lg:hidden' : ''}`}>
                <h1
                  style={{ color: theme.textPrimary }}
                  className="text-[15px] font-extrabold tracking-tight truncate max-w-[162px]"
                >
                  {settings?.namaPerpustakaan
                    ? settings.namaPerpustakaan.split(' ')[0] +
                      ' ' +
                      (settings.namaPerpustakaan.split(' ')[1] || '')
                    : 'SIPERPUS'}
                </h1>
                <p
                  style={{ color: theme.primary }}
                  className="text-xs font-semibold truncate max-w-[162px]"
                >
                  {settings?.namaSekolah || 'SMA Negeri 1 Kudus'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleDesktopSidebar}
              style={{ color: theme.textMuted }}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg hover:bg-slate-500/15 transition-colors cursor-pointer shrink-0"
              title={isDesktopCollapsed ? 'Perluas Sidebar Menu' : 'Ciutkan Sidebar Menu'}
              aria-label={isDesktopCollapsed ? 'Perluas Sidebar Menu' : 'Ciutkan Sidebar Menu'}
            >
              {isDesktopCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsMobileNavOpen(false)}
              style={{ color: theme.textMuted }}
              className="lg:hidden p-1.5 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Ringkasan Identitas Pemustaka di Sidebar */}
          <div
            style={{ borderColor: theme.sidebarBorder }}
            className={`shrink-0 py-3 border-b ${isDesktopCollapsed ? 'px-2.5 lg:flex lg:justify-center' : 'px-4'}`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border-2 shadow-sm"
                style={{ borderColor: theme.primaryBorder }}
                title={`${currentMember.nama} (${roleMeta.shortLabel})`}
              >
                <MemberPhoto
                  foto={currentMember.foto}
                  jenisAnggota={currentMember.jenisAnggota}
                  jenisKelamin={currentMember.jenisKelamin}
                  alt={currentMember.nama}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className={`min-w-0 flex-1 ${isDesktopCollapsed ? 'lg:hidden' : ''}`}>
                <div
                  style={{ color: theme.textPrimary }}
                  className="text-xs font-extrabold truncate leading-snug"
                >
                  {currentMember.nama}
                </div>
                <div
                  style={{ color: theme.textMuted }}
                  className="text-[11px] truncate font-medium mt-0.5"
                >
                  <span style={{ color: theme.primary }} className="font-bold">
                    {roleMeta.shortLabel}
                  </span>{' '}
                  · <span className="font-mono">{currentMember.nomorAnggota}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Vertical Navigation Menu (Collapsible Submenu Groups + Desktop Rail) */}
          <nav
            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain py-3 space-y-1 text-sm ${
              isDesktopCollapsed ? 'px-2' : 'px-3'
            }`}
          >
            {(() => {
              const grouped: { groupName: string | null; items: typeof memberNavItems }[] = [];
              for (const item of memberNavItems) {
                if (item.group) {
                  grouped.push({ groupName: item.group, items: [item] });
                } else if (grouped.length === 0) {
                  grouped.push({ groupName: null, items: [item] });
                } else {
                  grouped[grouped.length - 1].items.push(item);
                }
              }

              return grouped.map((section, sectionIdx) => {
                const isGroupCollapsed = section.groupName
                  ? !!collapsedGroups[section.groupName]
                  : false;
                const hasActiveChild = section.items.some((it) => it.key === activeTab);

                return (
                  <div key={section.groupName || `member-group-${sectionIdx}`} className="space-y-1">
                    {section.groupName && (
                      <>
                        {isDesktopCollapsed && (
                          <div
                            style={{ borderColor: theme.sidebarBorder }}
                            className="hidden lg:block my-2 mx-2 border-t opacity-70"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => toggleGroupCollapse(section.groupName!)}
                          style={{ color: theme.sidebarMuted }}
                          className={`${
                            isDesktopCollapsed ? 'lg:hidden' : ''
                          } w-full pt-3 pb-1.5 px-3 flex items-center justify-between gap-2 text-[11px] font-extrabold tracking-wider uppercase opacity-85 hover:opacity-100 rounded-lg transition-colors cursor-pointer ${
                            isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-100/80'
                          }`}
                          title={isGroupCollapsed ? `Buka grup ${section.groupName}` : `Ciutkan grup ${section.groupName}`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <span>{section.groupName}</span>
                            {isGroupCollapsed && hasActiveChild && (
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ background: theme.primary }}
                              />
                            )}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-mono opacity-70">
                              {section.items.length}
                            </span>
                            {isGroupCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </button>
                      </>
                    )}

                    {(!isGroupCollapsed || isDesktopCollapsed) &&
                      section.items.map((item) => {
                        const active = activeTab === item.key;
                        const activePalette = activeMenuStyles[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelectTab(item.key)}
                            title={item.label}
                            style={
                              active
                                ? {
                                    background: activePalette.gradient,
                                    color: '#FFFFFF',
                                    boxShadow: activePalette.shadow,
                                  }
                                : undefined
                            }
                            className={`w-full flex items-center ${
                              isDesktopCollapsed
                                ? 'lg:justify-center lg:px-0 px-3.5 gap-3 lg:gap-0'
                                : 'gap-3 px-3.5'
                            } py-2.5 rounded-xl text-[14px] leading-snug transition-all text-left cursor-pointer ${
                              active
                                ? isDesktopCollapsed
                                  ? 'font-bold'
                                  : 'font-bold translate-x-0.5'
                                : isDark
                                ? 'font-medium text-slate-200 hover:bg-slate-800/80 hover:text-white'
                                : 'font-medium text-slate-700 hover:bg-slate-100/90 hover:text-slate-950'
                            }`}
                          >
                            <span
                              style={active ? { color: '#FFFFFF' } : { color: activePalette.accent }}
                              className="shrink-0 transition-transform relative"
                            >
                              {item.icon}
                              {isDesktopCollapsed && item.badge !== undefined && (
                                <span className="hidden lg:block absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                              )}
                            </span>
                            <span className={`truncate flex-1 ${isDesktopCollapsed ? 'lg:hidden' : ''}`}>
                              {item.label}
                            </span>
                            {item.badge !== undefined && (
                              <span
                                className={`${isDesktopCollapsed ? 'lg:hidden' : ''} px-1.5 py-0.5 rounded-full text-[10px] font-extrabold font-mono tabular-nums ${
                                  active
                                    ? 'bg-white/25 text-white'
                                    : item.badgeAlert
                                    ? 'bg-emerald-500 text-white'
                                    : isDark
                                    ? 'bg-slate-800 text-slate-200'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                );
              });
            })()}
          </nav>

          {/* Bottom 3D Gradient Card & Session Controls (Identik dengan Sidebar Admin) */}
          <div
            style={{ borderColor: theme.sidebarBorder }}
            className={`shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] border-t space-y-2 ${
              isDesktopCollapsed ? 'p-2' : 'p-3'
            }`}
          >
            {isDesktopCollapsed ? (
              <div className="hidden lg:flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer border ${
                    isDark
                      ? 'text-rose-300 border-rose-900/60 hover:bg-rose-950/50'
                      : 'text-rose-600 border-rose-200 hover:bg-rose-50'
                  }`}
                  title="Keluar Sesi"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : null}

            <div className={isDesktopCollapsed ? 'lg:hidden space-y-2' : 'space-y-2'}>
              <div className="flex items-center gap-2">
                <div
                  style={{
                    background: theme.surfaceSubtle,
                    borderColor: theme.cardBorder,
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-xs min-w-0"
                >
                  <span style={{ color: theme.textMuted }}>Status</span>
                  <span
                    style={{ color: theme.primary }}
                    className="font-bold uppercase text-[11px] truncate"
                  >
                    {roleMeta.shortLabel}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className={`px-3 py-1.5 rounded-xl transition-colors text-xs font-bold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap ${
                    isDark
                      ? 'text-rose-300 border-rose-900/60 hover:bg-rose-950/50'
                      : 'text-rose-600 border-rose-200 hover:bg-rose-50'
                  }`}
                  title="Keluar Sesi"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* ======================================================== */}
        {/* AREA KANAN: TOPBAR + KONTEN UTAMA                        */}
        {/* ======================================================== */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Frosted-Glass Topbar (Disamakan dengan Topbar Admin) */}
          <header
            style={{
              background: theme.topbarBg,
              borderColor: theme.topbarBorder,
            }}
            className="sticky top-0 z-30 backdrop-blur-xl border-b px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 pt-safe no-print"
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileNavOpen((prev) => !prev)}
                style={{ color: theme.textSecondary }}
                className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-500/10 active:scale-95 transition-all cursor-pointer shrink-0"
                aria-label="Buka menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="min-w-0">
                <h2
                  style={{ color: theme.textPrimary }}
                  className="text-sm sm:text-base font-extrabold leading-tight truncate"
                >
                  {pageTitles[activeTab]}
                </h2>
                <p style={{ color: theme.textMuted }} className="text-[11px] hidden sm:block truncate">
                  {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} ·{' '}
                  <span style={{ color: theme.primary }} className="font-semibold">
                    {roleMeta.label}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Notifikasi Reservasi Siap Diambil */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsNotificationOpen((prev) => !prev);
                  }}
                  style={
                    readyReservations.length === 0
                      ? {
                          background: theme.cardBg,
                          borderColor: theme.cardBorder,
                          color: theme.textSecondary,
                        }
                      : undefined
                  }
                  className={`btn-3d relative min-w-[38px] min-h-[38px] flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer ${
                    readyReservations.length > 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      : 'hover:opacity-90'
                  }`}
                  title="Notifikasi Reservasi & Pengingat"
                >
                  <Bell className="w-4 h-4" />
                  {readyReservations.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow-xs font-mono">
                      {readyReservations.length}
                    </span>
                  )}
                </button>

                {isNotificationOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-slate-900/20 sm:bg-transparent"
                      onClick={() => setIsNotificationOpen(false)}
                    />
                    <div
                      style={{
                        background: theme.cardBg,
                        borderColor: theme.cardBorder,
                        boxShadow: theme.cardHoverShadow,
                        color: theme.textPrimary,
                      }}
                      className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-auto sm:mt-2 w-auto sm:w-80 rounded-2xl border p-3.5 z-50 text-xs space-y-2.5"
                    >
                      <div
                        style={{ borderColor: theme.cardBorder }}
                        className="flex items-center justify-between pb-2 border-b"
                      >
                        <span className="font-extrabold">Notifikasi Pemustaka</span>
                        <span style={{ color: theme.primary }} className="font-bold text-[11px]">
                          {readyReservations.length} Siap Ambil
                        </span>
                      </div>

                      {readyReservations.length === 0 && overdueBorrowedItems.length === 0 ? (
                        <div style={{ color: theme.textMuted }} className="py-4 text-center text-[11px]">
                          Semua aman. Tidak ada reservasi siap ambil atau keterlambatan.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {readyReservations.map((rsv) => (
                            <button
                              key={rsv.id}
                              type="button"
                              onClick={() => {
                                setIsNotificationOpen(false);
                                handleSelectTab('reservasi');
                              }}
                              style={{
                                background: theme.surfaceSubtle,
                                borderColor: theme.cardBorder,
                              }}
                              className="w-full text-left p-2.5 rounded-xl border hover:opacity-95 cursor-pointer"
                            >
                              <div className="text-[10px] font-extrabold uppercase text-emerald-600">
                                Reservasi Siap Diambil
                              </div>
                              <div className="font-bold text-xs truncate mt-0.5">
                                {rsv.judulBuku}
                              </div>
                              <div style={{ color: theme.textMuted }} className="text-[10px] mt-0.5">
                                Ambil sebelum {rsv.batasAmbil || '3 hari ke depan'}
                              </div>
                            </button>
                          ))}
                          {overdueBorrowedItems.map(({ loan, item }) => (
                            <button
                              key={`${loan.id}-${item.barcode}`}
                              type="button"
                              onClick={() => {
                                setIsNotificationOpen(false);
                                handleSelectTab('perpanjang');
                              }}
                              style={{
                                background: theme.surfaceSubtle,
                                borderColor: theme.cardBorder,
                              }}
                              className="w-full text-left p-2.5 rounded-xl border hover:opacity-95 cursor-pointer"
                            >
                              <div className="text-[10px] font-extrabold uppercase text-rose-600">
                                Melewati Jatuh Tempo
                              </div>
                              <div className="font-bold text-xs truncate mt-0.5">{item.judul}</div>
                              <div style={{ color: theme.textMuted }} className="text-[10px] mt-0.5">
                                Jatuh tempo: {item.tanggalJatuhTempo}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Portal Publik */}
              <button
                type="button"
                onClick={onGoToPublic}
                style={{
                  background: theme.cardBg,
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                }}
                className="hidden sm:inline-flex btn-3d items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
                title="Buka Portal Publik Perpustakaan"
              >
                <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                <span className="hidden lg:inline">Portal Publik</span>
              </button>

              {/* Ganti Password */}
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(true)}
                style={{
                  background: theme.cardBg,
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                }}
                className="hidden sm:inline-flex btn-3d items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
                title="Ganti Password Akun"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden lg:inline">Password</span>
              </button>

              {/* User Profile Chip */}
              <button
                type="button"
                onClick={() => handleSelectTab('profil')}
                style={{
                  background: theme.surfaceSubtle,
                  borderColor: theme.cardBorder,
                }}
                className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-xl border cursor-pointer hover:opacity-95"
                title="Buka Profil Pemustaka"
              >
                <div
                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg overflow-hidden shrink-0 border"
                  style={{ borderColor: theme.primaryBorder }}
                >
                  <MemberPhoto
                    foto={currentMember.foto}
                    jenisAnggota={currentMember.jenisAnggota}
                    jenisKelamin={currentMember.jenisKelamin}
                    alt={currentMember.nama}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="hidden sm:block text-left leading-tight max-w-[130px]">
                  <div
                    style={{ color: theme.textPrimary }}
                    className="text-xs font-bold truncate"
                  >
                    {currentMember.nama}
                  </div>
                  <div style={{ color: theme.primary }} className="text-[10px] font-bold uppercase">
                    {roleMeta.shortLabel}
                  </div>
                </div>
              </button>
            </div>
          </header>

          {/* ======================================================== */}
          {/* KONTEN UTAMA                                             */}
          {/* ======================================================== */}
          <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 pb-24 lg:pb-8 space-y-5 sm:space-y-6">
            {/* Compact Tablet Horizontal Nav Strip (phones use fixed thumb-zone bottom bar) */}
            <div className="hidden sm:flex lg:hidden surface-3d rounded-2xl p-1.5 gap-1 overflow-x-auto no-scrollbar no-print">
              {memberNavItems.map((item) => {
                const active = activeTab === item.key;
                const activePalette = activeMenuStyles[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectTab(item.key)}
                    style={
                      active
                        ? {
                            background: activePalette.gradient,
                            color: '#FFFFFF',
                            boxShadow: activePalette.shadow,
                          }
                        : { color: theme.textSecondary }
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      active ? '' : 'hover:bg-slate-500/10'
                    }`}
                  >
                    <span style={active ? { color: '#FFFFFF' } : { color: activePalette.accent }}>
                      {item.icon}
                    </span>
                    <span>{item.shortLabel}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-black font-mono ${
                          active
                            ? 'bg-white/25 text-white'
                            : item.badgeAlert
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-200/80 text-slate-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Member Context Bar (hanya tampil di sub-halaman agar Dashboard utama bersih) */}
            {activeTab !== 'dashboard' && (
              <div className="surface-3d rounded-2xl px-4 py-3.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border-2 shadow-sm"
                    style={{ borderColor: theme.primaryBorder }}
                  >
                    <MemberPhoto
                      foto={currentMember.foto}
                      jenisAnggota={currentMember.jenisAnggota}
                      jenisKelamin={currentMember.jenisKelamin}
                      alt={currentMember.nama}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        style={{ color: theme.textPrimary }}
                        className="text-sm sm:text-base font-extrabold truncate"
                      >
                        {currentMember.nama}
                      </span>
                      <span
                        style={{
                          background: theme.primarySoftBg,
                          color: theme.primarySoftText,
                          borderColor: theme.primaryBorder,
                        }}
                        className="px-2 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase"
                      >
                        {roleMeta.label}
                      </span>
                    </div>
                    <div
                      style={{ color: theme.textMuted }}
                      className="text-xs mt-0.5 flex items-center gap-2 flex-wrap font-medium"
                    >
                      <span className="font-mono">{currentMember.nomorAnggota}</span>
                      <span>·</span>
                      <span>
                        {roleMeta.idLabel}:{' '}
                        <strong style={{ color: theme.textPrimary }} className="font-mono">
                          {currentMember.nisNip || '-'}
                        </strong>
                      </span>
                      {role === 'SISWA' && (
                        <>
                          <span>·</span>
                          <span>
                            NISN:{' '}
                            <strong style={{ color: theme.primary }} className="font-mono">
                              {currentMember.nisn || currentUser.nisn || '-'}
                            </strong>
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>
                        {roleMeta.unitLabel}:{' '}
                        <strong style={{ color: theme.textPrimary }}>
                          {currentMember.kelas || roleMeta.unitFallback}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0 text-xs font-mono tabular-nums">
                  <div
                    style={{
                      background: theme.surfaceSubtle,
                      borderColor: theme.cardBorder,
                    }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <span style={{ color: theme.textMuted }} className="font-sans text-[10px] font-bold uppercase block">
                      Pinjam
                    </span>
                    <span style={{ color: theme.textPrimary }} className="font-black">
                      {totalBorrowed}/{maxBooks}
                    </span>
                  </div>
                  <div
                    style={{
                      background: theme.surfaceSubtle,
                      borderColor: theme.cardBorder,
                    }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <span style={{ color: theme.textMuted }} className="font-sans text-[10px] font-bold uppercase block">
                      Durasi
                    </span>
                    <span style={{ color: theme.textPrimary }} className="font-black">
                      {durationDays} Hr
                    </span>
                  </div>
                  <div
                    style={{
                      background: theme.surfaceSubtle,
                      borderColor: theme.cardBorder,
                    }}
                    className="px-3 py-1.5 rounded-xl border"
                  >
                    <span style={{ color: theme.textMuted }} className="font-sans text-[10px] font-bold uppercase block">
                      Denda
                    </span>
                    <span
                      className={`font-black ${
                        totalUnpaidFines > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {totalUnpaidFines > 0
                        ? `Rp${totalUnpaidFines.toLocaleString('id-ID')}`
                        : 'Bebas'}
                    </span>
                  </div>
                </div>
              </div>
            )}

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
              <div
                style={{
                  background: theme.gradientHero,
                  boxShadow: theme.kpiOrbs[0].shadow,
                }}
                className="text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print"
              >
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 bg-white/20 rounded-xl shrink-0">
                    <BellRing className="w-5 h-5 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                      Buku Reservasi Siap Diambil · {readyReservations.length} Koleksi
                    </div>
                    <h3 className="font-extrabold text-sm sm:text-base mt-0.5">
                      {readyReservations[0].judulBuku}
                    </h3>
                    <p className="text-xs text-white/85 mt-0.5">
                      Disiapkan di meja sirkulasi perpustakaan. Harap ambil sebelum{' '}
                      <strong className="text-amber-200">
                        {readyReservations[0].batasAmbil || '3 hari ke depan'}
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectTab('reservasi')}
                  className="btn-3d px-4 py-2 bg-white text-slate-900 rounded-xl text-xs font-extrabold transition-all shrink-0 cursor-pointer self-start sm:self-center whitespace-nowrap"
                >
                  Lihat Reservasi →
                </button>
              </div>
            )}

            {/* ----------------------------------------------------------------- */}
            {/* TAB 0: DASHBOARD PEMUSTAKA 3D (DISESUAIKAN PER ROLE)              */}
            {/* ----------------------------------------------------------------- */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6 pb-8">
                {/* TOP HEADER: Greeting + Role Identity + Date Capsule + Role Quick Actions */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h1
                      className="text-2xl sm:text-[30px] font-extrabold tracking-tight leading-tight"
                      style={{ color: theme.textPrimary }}
                    >
                      {greetingText}, {currentMember.nama}!
                    </h1>
                    <p
                      className="text-xs sm:text-sm mt-1 max-w-2xl"
                      style={{ color: theme.textSecondary }}
                    >
                      {roleMeta.subtitle}
                    </p>
                    <div
                      style={{ color: theme.textMuted }}
                      className="text-xs mt-2 flex items-center gap-2 flex-wrap font-medium"
                    >
                      <span style={{ color: theme.primary }} className="font-bold">
                        {roleMeta.label}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{currentMember.nomorAnggota}</span>
                      <span>·</span>
                      <span>
                        {roleMeta.idLabel}:{' '}
                        <strong style={{ color: theme.textPrimary }} className="font-mono">
                          {currentMember.nisNip || '-'}
                        </strong>
                      </span>
                      {role === 'SISWA' && (
                        <>
                          <span>·</span>
                          <span>
                            NISN:{' '}
                            <strong style={{ color: theme.primary }} className="font-mono">
                              {currentMember.nisn || currentUser.nisn || '-'}
                            </strong>
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>
                        {roleMeta.unitLabel}:{' '}
                        <strong style={{ color: theme.textPrimary }}>
                          {currentMember.kelas || roleMeta.unitFallback}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {/* 3D Date Capsule */}
                    <div
                      className="surface-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold"
                      style={{ color: theme.textPrimary }}
                    >
                      <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
                      <span className="font-mono tabular-nums">{formattedDateDisplay}</span>
                    </div>

                    {/* Role-Specific Quick Action Buttons */}
                    {roleMeta.quickActions.map((act) => {
                      const Icon = act.icon;
                      if (act.primary) {
                        return (
                          <button
                            key={act.label}
                            type="button"
                            onClick={() => handleSelectTab(act.tab)}
                            className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                            style={{
                              background: theme.gradientHero,
                              boxShadow: `0 10px 20px -8px ${theme.primary}80, inset 0 1px 0 rgba(255,255,255,0.35)`,
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{act.label}</span>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => handleSelectTab(act.tab)}
                          className="surface-3d surface-3d-interactive inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                          style={{ color: theme.textPrimary }}
                        >
                          <Icon className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                          <span>{act.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ROW 1: 4 TACTILE 3D KPI CARDS WITH GLOSSY CIRCULAR ICON ORBS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {dashboardKpiCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.label}
                        type="button"
                        onClick={() => handleSelectTab(card.tab)}
                        className="surface-3d surface-3d-interactive rounded-2xl p-4 sm:p-5 text-left flex items-center gap-4 cursor-pointer group"
                      >
                        <div
                          className="w-14 h-14 rounded-full orb-3d flex items-center justify-center text-white shrink-0 transition-transform duration-200 group-hover:scale-105"
                          style={{
                            background: card.orb.bg,
                            boxShadow: card.orb.shadow,
                          }}
                        >
                          <Icon className="w-6 h-6 drop-shadow-xs" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div
                            className="text-xs font-semibold truncate"
                            style={{ color: theme.textSecondary }}
                          >
                            {card.label}
                          </div>
                          <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                            <span
                              className="text-2xl sm:text-[26px] font-black tracking-tight font-mono tabular-nums leading-none"
                              style={{ color: theme.textPrimary }}
                            >
                              {card.value}
                            </span>
                            <span
                              className="text-xs font-bold font-mono tabular-nums"
                              style={{ color: card.accentColor }}
                            >
                              {card.subMetric}
                            </span>
                          </div>
                          <div
                            className="mt-1 text-[11px] truncate"
                            style={{ color: theme.textMuted }}
                          >
                            {card.meta}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* ROW 2: BENTO GRID (PINJAMAN AKTIF & REKOMENDASI | PROFIL HAK LAYANAN & INFO PERPUS) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* KOLOM KIRI (7 cols) */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Card 1: Pinjaman Aktif & Jatuh Tempo */}
                    <div className="surface-3d rounded-2xl p-5">
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div>
                          <h2
                            className="text-sm sm:text-base font-extrabold tracking-tight"
                            style={{ color: theme.textPrimary }}
                          >
                            Pinjaman Aktif &amp; Jatuh Tempo
                          </h2>
                          <p className="text-[11px]" style={{ color: theme.textMuted }}>
                            Pantau batas pengembalian buku atau perpanjang secara mandiri
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('perpanjang')}
                          style={{ color: theme.primary }}
                          className="inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <span>Kelola</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {activeBorrowedItems.length === 0 ? (
                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="rounded-xl border border-dashed p-6 text-center space-y-3"
                        >
                          <div
                            className="w-11 h-11 rounded-full orb-3d mx-auto flex items-center justify-center text-white"
                            style={{
                              background: theme.kpiOrbs[1].bg,
                              boxShadow: theme.kpiOrbs[1].shadow,
                            }}
                          >
                            <BookOpen className="w-5 h-5" />
                          </div>
                          <div>
                            <div
                              style={{ color: theme.textPrimary }}
                              className="text-sm font-bold"
                            >
                              Tidak Ada Pinjaman Aktif Saat Ini
                            </div>
                            <p style={{ color: theme.textMuted }} className="text-xs mt-0.5">
                              Kuota pinjam Anda masih penuh ({maxBooks} buku untuk durasi {durationDays} hari).
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleSelectTab('koleksi')}
                              className="btn-3d px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                              style={{ background: theme.gradientHero }}
                            >
                              Cari Buku di Katalog
                            </button>
                            {ruangBacaAktif && (
                              <button
                                type="button"
                                onClick={() => handleSelectTab('ruangbaca')}
                                style={{
                                  background: theme.cardBg,
                                  borderColor: theme.cardBorder,
                                  color: theme.textPrimary,
                                }}
                                className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                Buka Ruang Baca Virtual
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {activeBorrowedItems.slice(0, 4).map(({ loan, item, book }) => {
                            const daysLeft = getDaysDiffFromToday(item.tanggalJatuhTempo);
                            const isLate = daysLeft < 0;
                            const isSoon = daysLeft >= 0 && daysLeft <= 2;
                            return (
                              <div
                                key={`${loan.id}-${item.barcode}`}
                                style={{
                                  background: theme.surfaceSubtle,
                                  borderColor: theme.cardBorder,
                                }}
                                className="p-3 rounded-xl border flex items-center gap-3"
                              >
                                <div className="w-11 h-15 shrink-0 rounded-lg overflow-hidden shadow-xs">
                                  <BookCover
                                    coverUrl={book?.coverUrl}
                                    isbn={book?.isbn}
                                    title={item.judul}
                                    ddc={book?.klasifikasiDdc}
                                    year={book?.tahunTerbit}
                                    size="sm"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div
                                    style={{ color: theme.textPrimary }}
                                    className="text-xs sm:text-sm font-bold truncate"
                                  >
                                    {item.judul}
                                  </div>
                                  <div
                                    style={{ color: theme.textMuted }}
                                    className="text-[11px] font-mono tabular-nums mt-0.5 flex items-center gap-2 flex-wrap"
                                  >
                                    <span>{item.barcode}</span>
                                    <span>·</span>
                                    <span>Tempo: {item.tanggalJatuhTempo}</span>
                                  </div>
                                  <div
                                    className={`text-[11px] font-bold mt-1 ${
                                      isLate
                                        ? 'text-rose-600'
                                        : isSoon
                                        ? 'text-amber-600'
                                        : 'text-emerald-600'
                                    }`}
                                  >
                                    {isLate
                                      ? `Terlambat ${Math.abs(daysLeft)} hari — segera kembalikan`
                                      : daysLeft === 0
                                      ? 'Jatuh tempo hari ini'
                                      : `Sisa ${daysLeft} hari lagi`}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSelectTab('perpanjang')}
                                  style={{
                                    background: theme.primarySoftBg,
                                    color: theme.primarySoftText,
                                    borderColor: theme.primaryBorder,
                                  }}
                                  className="px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                  Perpanjang
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Card 2: Rekomendasi Koleksi Sesuai Role */}
                    <div className="surface-3d rounded-2xl p-5">
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div>
                          <h2
                            className="text-sm sm:text-base font-extrabold tracking-tight"
                            style={{ color: theme.textPrimary }}
                          >
                            {roleMeta.recHeading}
                          </h2>
                          <p className="text-[11px]" style={{ color: theme.textMuted }}>
                            {roleMeta.recSub}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('koleksi')}
                          style={{ color: theme.primary }}
                          className="inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <span>Semua Katalog</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {recommendedBooks.map((book) => {
                          const availCount = eksemplar.filter(
                            (e) => e.bukuId === book.id && e.status === 'TERSEDIA'
                          ).length;
                          return (
                            <button
                              key={book.id}
                              type="button"
                              onClick={() => setDetailBook(book)}
                              style={{
                                background: theme.surfaceSubtle,
                                borderColor: theme.cardBorder,
                              }}
                              className="rounded-xl border p-2.5 text-left flex gap-2.5 items-start hover:opacity-95 transition-all cursor-pointer group"
                            >
                              <div className="w-12 shrink-0 rounded-lg overflow-hidden shadow-xs group-hover:scale-[1.03] transition-transform">
                                <BookCover
                                  coverUrl={book.coverUrl}
                                  isbn={book.isbn}
                                  title={book.judul}
                                  ddc={book.klasifikasiDdc}
                                  year={book.tahunTerbit}
                                  size="sm"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div
                                  style={{ color: theme.textPrimary }}
                                  className="text-xs font-bold line-clamp-2 leading-snug"
                                >
                                  {book.judul}
                                </div>
                                <div
                                  style={{ color: theme.textMuted }}
                                  className="text-[10px] truncate mt-1 font-mono"
                                >
                                  DDC {book.klasifikasiDdc || '-'} · {book.tahunTerbit}
                                </div>
                                <div
                                  className={`text-[10px] font-bold mt-1 ${
                                    availCount > 0 ? 'text-emerald-600' : 'text-amber-600'
                                  }`}
                                >
                                  {availCount > 0 ? `${availCount} tersedia` : 'Sedang dipinjam'}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* KOLOM KANAN (5 cols) */}
                  <div className="lg:col-span-5 space-y-5">
                    {/* Card 3: Kartu Identitas & Hak Layanan Role */}
                    <div className="surface-3d rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2
                            className="text-sm sm:text-base font-extrabold tracking-tight"
                            style={{ color: theme.textPrimary }}
                          >
                            Identitas &amp; Hak Layanan
                          </h2>
                          <p className="text-[11px]" style={{ color: theme.textMuted }}>
                            Ketentuan keanggotaan untuk {roleMeta.label}
                          </p>
                        </div>
                        <span
                          style={{
                            background: theme.primarySoftBg,
                            color: theme.primarySoftText,
                            borderColor: theme.primaryBorder,
                          }}
                          className="px-2.5 py-1 rounded-lg border text-[10px] font-extrabold uppercase shrink-0"
                        >
                          {roleMeta.shortLabel}
                        </span>
                      </div>

                      <div
                        style={{
                          background: theme.surfaceSubtle,
                          borderColor: theme.cardBorder,
                        }}
                        className="p-3.5 rounded-xl border flex items-center gap-3"
                      >
                        <div
                          className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 shadow-sm"
                          style={{ borderColor: theme.primaryBorder }}
                        >
                          <MemberPhoto
                            foto={currentMember.foto}
                            jenisAnggota={currentMember.jenisAnggota}
                            jenisKelamin={currentMember.jenisKelamin}
                            alt={currentMember.nama}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            style={{ color: theme.textPrimary }}
                            className="text-sm font-extrabold truncate"
                          >
                            {currentMember.nama}
                          </div>
                          <div
                            style={{ color: theme.textMuted }}
                            className="text-[11px] font-mono mt-0.5 truncate"
                          >
                            {currentMember.nomorAnggota}
                          </div>
                          <div
                            style={{ color: theme.primary }}
                            className="text-[11px] font-semibold truncate mt-0.5"
                          >
                            {currentMember.kelas || roleMeta.unitFallback}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="p-2.5 rounded-xl border"
                        >
                          <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                            {roleMeta.idLabel}
                          </div>
                          <div
                            style={{ color: theme.textPrimary }}
                            className="font-mono font-bold mt-0.5 truncate"
                          >
                            {currentMember.nisNip || '-'}
                          </div>
                        </div>

                        {role === 'SISWA' ? (
                          <div
                            style={{
                              background: theme.surfaceSubtle,
                              borderColor: theme.cardBorder,
                            }}
                            className="p-2.5 rounded-xl border"
                          >
                            <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                              NISN
                            </div>
                            <div
                              style={{ color: theme.primary }}
                              className="font-mono font-bold mt-0.5 truncate"
                            >
                              {currentMember.nisn || currentUser.nisn || '-'}
                            </div>
                          </div>
                        ) : (
                          <div
                            style={{
                              background: theme.surfaceSubtle,
                              borderColor: theme.cardBorder,
                            }}
                            className="p-2.5 rounded-xl border"
                          >
                            <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                              {roleMeta.unitLabel}
                            </div>
                            <div
                              style={{ color: theme.textPrimary }}
                              className="font-bold mt-0.5 truncate"
                            >
                              {currentMember.kelas || roleMeta.unitFallback}
                            </div>
                          </div>
                        )}

                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="p-2.5 rounded-xl border"
                        >
                          <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                            Kuota &amp; Durasi Pinjam
                          </div>
                          <div
                            style={{ color: theme.textPrimary }}
                            className="font-mono font-bold mt-0.5 tabular-nums"
                          >
                            {maxBooks} Buku · {durationDays} Hari
                          </div>
                        </div>

                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="p-2.5 rounded-xl border"
                        >
                          <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                            Masa Berlaku KTA
                          </div>
                          <div
                            style={{ color: theme.textPrimary }}
                            className="font-mono font-bold mt-0.5 truncate"
                          >
                            {masaBerlakuFormatted}
                          </div>
                        </div>

                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="p-2.5 rounded-xl border"
                        >
                          <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                            Maks. Perpanjangan
                          </div>
                          <div
                            style={{ color: theme.textPrimary }}
                            className="font-mono font-bold mt-0.5"
                          >
                            {settings.maksimalPerpanjangan || 1}x per transaksi
                          </div>
                        </div>

                        <div
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                          }}
                          className="p-2.5 rounded-xl border"
                        >
                          <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold">
                            Tarif Denda Keterlambatan
                          </div>
                          <div
                            style={{ color: theme.textPrimary }}
                            className="font-mono font-bold mt-0.5 tabular-nums"
                          >
                            Rp{(settings.tarifDendaPerHari || 1000).toLocaleString('id-ID')}/hari
                          </div>
                        </div>
                      </div>

                      <p
                        style={{ color: theme.textSecondary }}
                        className="text-[11px] leading-relaxed"
                      >
                        {roleMeta.entitlementNote}
                      </p>

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowQrPassModal(true)}
                          className="btn-3d inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                          style={{ background: theme.gradientHero }}
                        >
                          <QrCodeIcon className="w-3.5 h-3.5" />
                          <span>QR Check-In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('kartu')}
                          style={{
                            background: theme.surfaceSubtle,
                            borderColor: theme.cardBorder,
                            color: theme.textPrimary,
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap hover:opacity-90"
                        >
                          <CreditCard className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                          <span>Kartu KTA</span>
                        </button>
                      </div>
                    </div>

                    {/* Card 4: Informasi Jam Layanan, Status Bebas Pustaka (Siswa) & Pengumuman */}
                    <div className="surface-3d rounded-2xl p-5 space-y-3.5">
                      <h2
                        className="text-sm sm:text-base font-extrabold tracking-tight"
                        style={{ color: theme.textPrimary }}
                      >
                        Informasi Layanan Perpustakaan
                      </h2>

                      {role === 'SISWA' && (
                        <div
                          style={{
                            background: isEligibleBebasPustaka
                              ? isDark
                                ? 'rgba(16, 185, 129, 0.14)'
                                : '#ECFDF5'
                              : isDark
                              ? 'rgba(244, 63, 94, 0.14)'
                              : '#FFF1F2',
                            borderColor: isEligibleBebasPustaka
                              ? isDark
                                ? 'rgba(16, 185, 129, 0.35)'
                                : '#A7F3D0'
                              : isDark
                              ? 'rgba(244, 63, 94, 0.35)'
                              : '#FECDD3',
                          }}
                          className="p-3 rounded-xl border flex items-start gap-2.5"
                        >
                          <FileCheck2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isEligibleBebasPustaka ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          />
                          <div className="text-xs">
                            <div
                              className={`font-extrabold ${
                                isEligibleBebasPustaka ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {isEligibleBebasPustaka
                                ? 'Status Bebas Pustaka: Layak'
                                : 'Status Bebas Pustaka: Tertahan'}
                            </div>
                            <p style={{ color: theme.textSecondary }} className="text-[11px] mt-0.5">
                              {isEligibleBebasPustaka
                                ? 'Tidak ada pinjaman aktif maupun tanggungan denda. Anda memenuhi syarat pengajuan Surat Bebas Pustaka di meja petugas.'
                                : `Masih terdapat ${totalBorrowed} pinjaman aktif dan denda Rp${totalUnpaidFines.toLocaleString('id-ID')} yang perlu diselesaikan.`}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-start gap-2.5">
                          <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.primary }} />
                          <div>
                            <div style={{ color: theme.textPrimary }} className="font-bold">
                              {settings.publikJamLayanan || 'Senin - Jumat, 07.00 - 15.30 WIB'}
                            </div>
                            {settings.publikJamLayananDetail && (
                              <div style={{ color: theme.textMuted }} className="text-[11px]">
                                {settings.publikJamLayananDetail}
                              </div>
                            )}
                          </div>
                        </div>

                        {settings.alamat && (
                          <div className="flex items-start gap-2.5">
                            <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.primary }} />
                            <div style={{ color: theme.textSecondary }} className="text-[11px] leading-snug">
                              {settings.alamat}
                            </div>
                          </div>
                        )}

                        {settings.telepon && (
                          <div className="flex items-center gap-2.5">
                            <Phone className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
                            <div style={{ color: theme.textSecondary }} className="text-[11px] font-mono">
                              {settings.telepon}
                            </div>
                          </div>
                        )}
                      </div>

                      {settings.publikPengumumanRunning && (
                        <div
                          style={{
                            background: theme.primarySoftBg,
                            borderColor: theme.primaryBorder,
                          }}
                          className="p-3 rounded-xl border text-[11px] leading-relaxed"
                        >
                          <div
                            style={{ color: theme.primarySoftText }}
                            className="font-extrabold uppercase tracking-wider text-[10px] mb-0.5"
                          >
                            Pengumuman Perpustakaan
                          </div>
                          <div style={{ color: theme.textPrimary }}>
                            {settings.publikPengumumanRunning}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB: RUANG BACA VIRTUAL (SIBI KEMENDIKDASMEN)                     */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'ruangbaca' && ruangBacaAktif && (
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
        {/* TAB: KARYA SISWA & GURU (BUKU/PDF + EMBED VIDEO)                   */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'karya' && karyaAktif && (
          <div key="tab-karya" className="catalog-enter-from-right">
            <KaryaSiswaGuruGallery
              settings={settings}
              mode="member"
              currentUser={currentUser}
              memberDefaultName={currentMember.nama}
              memberDefaultRole={currentUser.role === 'GURU' ? 'GURU' : 'SISWA'}
              memberDefaultDetail={currentMember.kelas || roleLabel}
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
                        onClick={() => printLoanReceiptIdentical(recentSlip, settings)}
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
                                printLoanReceiptIdentical(loan, settings);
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
              <div style={{ color: theme.textMuted }} className="text-xs font-semibold self-start">
                Tersinkronisasi · 1 Database Terpusat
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
                    Nomor Identitas ({roleMeta.idLabel})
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
                    {roleMeta.unitLabel}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={currentMember.kelas || roleMeta.unitFallback}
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
                      {REQUEST_BUKU_KATEGORI_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      <option value={REQUEST_BUKU_KATEGORI_LAINNYA}>
                        Lainnya (ketik sendiri)
                      </option>
                    </select>
                    {userReqKategori === REQUEST_BUKU_KATEGORI_LAINNYA && (
                      <input
                        type="text"
                        required
                        value={userReqKategoriCustom}
                        onChange={(e) => setUserReqKategoriCustom(e.target.value)}
                        placeholder="Ketik kategori buku sendiri..."
                        className="mt-2 w-full px-3.5 py-2 bg-white border border-blue-400 rounded-xl text-slate-900 focus:outline-blue-500"
                      />
                    )}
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

                <BookRequestCoverField
                  value={userReqCoverUrl}
                  onChange={setUserReqCoverUrl}
                />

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
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex items-start gap-3"
                      >
                        {r.coverUrl && (
                          <img
                            src={r.coverUrl}
                            alt={r.judulBuku}
                            className="w-12 h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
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
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TAB: KRITIK & SARAN (RATING PELAYANAN, KRITIK & SARAN)            */}
        {/* ----------------------------------------------------------------- */}
        {activeTab === 'kritiksaran' && (
          <RatingKritikSaranSection
            feedbackList={feedbackLayanan}
            currentUser={currentUser}
            anggotaList={anggota}
            namaPerpustakaan={settings?.namaPerpustakaan}
          />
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
                      effectiveCardSettings,
                      mandiriCardSide !== 'depan_saja',
                      'klasik',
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
                      effectiveCardSettings,
                      mandiriCardSide !== 'depan_saja',
                      `Kartu_Anggota_Perpustakaan_${currentMember.nomorAnggota}_${currentMember.nama}`,
                      'klasik',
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

              <div className="pt-2.5 border-t border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Desain, warna, logo, tata letak QR/biodata, tanda tangan, dan tata tertib mengikuti{' '}
                  <strong className="text-slate-800">format resmi dari Admin Perpustakaan</strong> secara otomatis.
                </span>
                <span className="font-mono font-bold text-blue-700">
                  Klasik · Standar CR-80
                </span>
              </div>
            </div>

            <div id="printable-area" className="flex justify-center py-6 overflow-x-auto print:p-0 print:m-0 print:w-full">
              <ExactMemberCardPreview
                anggota={currentMember}
                settings={effectiveCardSettings}
                showBack={mandiriCardSide !== 'depan_saja'}
                onlyBack={mandiriCardSide === 'belakang_saja'}
                onClickQr={() => setShowQrPassModal(true)}
                onClickPhoto={() => setShowPhotoStudioModal(true)}
              />
            </div>
          </div>
        )}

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
      </div>

      {/* Mobile & Tablet Thumb-Zone Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Navigasi Cepat Pemustaka"
        style={{
          background: theme.topbarBg,
          borderColor: theme.topbarBorder,
        }}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl border-t shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.22)] pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-[58px] px-1">
          {[
            { key: 'dashboard' as MandiriTab, label: 'Beranda', icon: LayoutDashboard },
            { key: 'koleksi' as MandiriTab, label: 'Katalog', icon: Search },
            ruangBacaAktif
              ? { key: 'ruangbaca' as MandiriTab, label: 'E-Book', icon: BookOpen }
              : { key: 'perpanjang' as MandiriTab, label: 'Perpanjang', icon: RotateCw },
            { key: 'pinjam' as MandiriTab, label: 'Pinjam', icon: BarcodeIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  handleSelectTab(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{ color: active ? theme.primary : theme.textMuted }}
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer"
              >
                <span
                  style={
                    active
                      ? { background: theme.primarySoftBg, color: theme.primary }
                      : undefined
                  }
                  className="w-9 h-7 rounded-lg flex items-center justify-center transition-colors"
                >
                  <Icon className="w-[19px] h-[19px]" />
                </span>
                <span className={`text-[10px] leading-none tracking-tight ${active ? 'font-extrabold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(true)}
            style={{ color: isMobileNavOpen ? theme.primary : theme.textMuted }}
            className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer"
          >
            <span
              style={
                isMobileNavOpen
                  ? { background: theme.primarySoftBg, color: theme.primary }
                  : undefined
              }
              className="w-9 h-7 rounded-lg flex items-center justify-center transition-colors"
            >
              <Menu className="w-[19px] h-[19px]" />
            </span>
            <span className={`text-[10px] leading-none tracking-tight ${isMobileNavOpen ? 'font-extrabold' : 'font-semibold'}`}>
              Menu
            </span>
          </button>
        </div>
      </nav>

      <FloatingChatButton currentUser={currentUser} />
    </div>
  );
};
