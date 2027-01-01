import React, { useState, useMemo, useRef, useEffect, Suspense } from 'react';
import {
  Search,
  BookOpen,
  Filter,
  CheckCircle,
  Copy,
  Layers,
  MapPin,
  ExternalLink,
  UserCheck,
  Users,
  GraduationCap,
  Clock,
  Calendar,
  Sparkles,
  Barcode as BarcodeIcon,
  LogIn,
  Award,
  BookMarked,
  Info,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  TrendingUp,
  X,
  Check,
  AlertCircle,
  Library,
  RefreshCw,
  LayoutGrid,
  List,
  ArrowUpDown,
  BookCheck,
  Settings as SettingsIcon,
  UserPlus,
  MessageSquarePlus,
  Send,
  Lock,
  LogOut,
  ArrowRight,
  Play,
  Pause,
  Megaphone,
  Edit3,
  Home,
  Menu,
  Clapperboard,
  Star,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Buku, JenisAnggota } from '../types';
import { BookCover, hasRealBookCover, hasDisplayableBookCover } from '../components/BookCover';
import { LogoJawaTengah, LogoSmasaKudus, LogoKabupatenKudus, LogoPerpustakaanSmasa } from '../components/KopSurat';
import {
  BookRequestCoverField,
  REQUEST_BUKU_KATEGORI_OPTIONS,
  REQUEST_BUKU_KATEGORI_LAINNYA,
} from '../components/BookRequestCoverField';
import {
  ExternalGuestVisit,
  extractAndValidateEmbedUrl,
  validateExternalDataFeedUrl,
} from '../utils/embedUrlHelper';
import { PWAInstallButton, KioskFullscreenButton } from '../components/PWAInstallButton';
import { OpacHeroBanner } from '../components/OpacHeroBanner';
import {
  KontakMedsosDisplay,
  resolveTataTertibItems,
} from '../components/KontakMedsosLinks';
import type { ExternalPortalMode } from '../data/externalLibraries';
import { VirtualEbookItem } from '../components/BukuTerbaruShelf';
import { PRESET_SEJARAH_INDONESIA } from '../data/sejarahIndonesiaPresets';
import { voiceNotifier } from '../utils/voiceNotifier';
import { lazyNamed } from '../utils/lazyWithRetry';
import { canEditPortalContent } from '../utils/permissions';
import { loadSibiCatalogCached } from '../services/sibiCatalogCache';
import { recordBookSearch } from '../utils/searchTracker';
import { prepareSensitiveQuery, scoreSensitiveMatch } from '../utils/sensitiveSearch';
import { resolveLoggedInIdentity } from '../utils/loggedInIdentity';

// Total portal jejaring perpustakaan nasional (134) + dunia (134) + jurnal (72) tanpa memuat 153KB array saat halaman pertama dibuka
const TOTAL_EXTERNAL_LIBRARY_PORTALS = 340;

const PortalBerandaExtras = lazyNamed(() => import('../components/PortalBerandaExtras'), 'PortalBerandaExtras');
const FasilitasLayananSection = lazyNamed(() => import('../components/FasilitasLayananSection'), 'FasilitasLayananSection');
const BookDetailModal = lazyNamed(() => import('../components/BookDetailModal'), 'BookDetailModal');
const BukuTamuKiosk = lazyNamed(() => import('../components/BukuTamuKiosk'), 'BukuTamuKiosk');
const BukuTamuEmbedPanel = lazyNamed(() => import('../components/BukuTamuEmbedPanel'), 'BukuTamuEmbedPanel');
const DaftarMandiriModal = lazyNamed(() => import('../components/DaftarMandiriModal'), 'DaftarMandiriModal');
const RuangBacaVirtualSibi = lazyNamed(() => import('../components/RuangBacaVirtualSibi'), 'RuangBacaVirtualSibi');
const KaryaSiswaGuruGallery = lazyNamed(() => import('../components/KaryaSiswaGuruGallery'), 'KaryaSiswaGuruGallery');
const JejaringPerpustakaanView = lazyNamed(() => import('../components/JejaringPerpustakaanView'), 'JejaringPerpustakaanView');
const InformasiKontakEditorModal = lazyNamed(() => import('../components/KontakMedsosLinks'), 'InformasiKontakEditorModal');
const FloatingChatButton = lazyNamed(() => import('../components/FloatingChatButton'), 'FloatingChatButton');
const RatingKritikSaranSection = lazyNamed(() => import('../components/RatingKritikSaranSection'), 'RatingKritikSaranSection');

const SectionLoadingFallback: React.FC = () => (
  <div className="w-full py-16 flex flex-col items-center justify-center gap-3">
    <div className="w-9 h-9 rounded-full border-[3px] border-blue-200 border-t-blue-600 animate-spin" />
    <p className="text-xs font-semibold text-slate-500">Memuat layanan...</p>
  </div>
);
import heroPerpusSmasaImg from '../assets/images/hero_perpus_smasa_1795142537982.jpg';
import heroStudentsSmasaImg from '../assets/images/hero_students_smasa_1796262562417.jpg';
import pixarOpacIcon from '../assets/images/pixar_opac_books_1796269593902.jpg';
import pixarRuangBacaIcon from '../assets/images/pixar_ruang_baca_1796269595512.jpg';
import pixarBukuTamuIcon from '../assets/images/pixar_buku_tamu_1796269595357.jpg';
import pixarCekPinjamIcon from '../assets/images/pixar_cek_pinjam_1796269598425.jpg';
import pixarRequestBukuIcon from '../assets/images/pixar_request_buku_1796269598752.jpg';
import pixarInfoAturanIcon from '../assets/images/pixar_info_aturan_1796269599131.jpg';
import pixarAnggotaAktifIcon from '../assets/images/pixar_anggota_aktif_1796299911071.jpg';
import pixarLayananDigitalIcon from '../assets/images/pixar_layanan_digital_1796301481717.jpg';
import pixarJejaringPerpusIcon from '../assets/images/pixar_jejaring_perpus_1796403419174.jpg';
import pixarKaryaIcon from '../assets/images/pixar_karya_siswa_guru_1798150862870.jpg';
import pixarKritikSaranIcon from '../assets/images/pixar_kritik_saran_1798642548952.jpg';
import {
  resolveBookKategoriId,
  resolveBookKategoriName,
  getKategoriBadgeStyle,
} from '../utils/kategoriHelper';

interface PortalPublikViewProps {
  dbState: DatabaseState;
  onGoToLogin: () => void;
  onGoToAdmin?: () => void;
  onGoToPengaturan?: () => void;
}

export const PortalPublikView: React.FC<PortalPublikViewProps> = ({
  dbState,
  onGoToLogin,
  onGoToAdmin,
  onGoToPengaturan,
}) => {
  const {
    buku,
    eksemplar,
    pengarang,
    penerbit,
    kategori,
    subjek,
    rak,
    settings,
    kunjungan,
    peminjaman,
    anggota,
    requestBuku = [],
    feedbackLayanan = [],
  } = dbState;

  // Active section in public portal
  const [activeSection, setActiveSection] = useState<'beranda' | 'opac' | 'ruangbaca' | 'karya' | 'bukutamu' | 'cekpinjam' | 'requestbuku' | 'kritiksaran' | 'jejaring' | 'info'>('beranda');
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const prevSectionRef = useRef<'beranda' | 'opac' | 'ruangbaca' | 'karya' | 'bukutamu' | 'cekpinjam' | 'requestbuku' | 'kritiksaran' | 'jejaring' | 'info'>('beranda');

  const canEditPortal = canEditPortalContent(
    dbState.currentUser,
    settings.portalContentEditorUserIds
  );
  const heroFormat = settings.publikHeroFormat || {};
  const menuVis = settings.portalMenuVisibility || {};
  const heroCardVis = settings.portalHeroCardVisibility || {};

  const isPortalMenuVisible = (
    id: 'beranda' | 'opac' | 'ruangbaca' | 'karya' | 'bukutamu' | 'cekpinjam' | 'requestbuku' | 'kritiksaran' | 'jejaring' | 'info'
  ) => {
    if (id === 'beranda') return true;
    if (id === 'ruangbaca' && settings.ruangBacaAktif === false) return false;
    if (id === 'karya' && settings.karyaAktif === false) return false;
    return menuVis[id] !== false;
  };

  const isHeroCardVisible = (
    id: 'opac' | 'ruangbaca' | 'anggota' | 'bukutamu' | 'jejaring' | 'karya' | 'cekpinjam' | 'requestbuku' | 'kritiksaran' | 'info'
  ) => {
    if (id === 'ruangbaca' && settings.ruangBacaAktif === false) return false;
    if (id === 'karya' && settings.karyaAktif === false) return false;
    if (id === 'cekpinjam' || id === 'requestbuku' || id === 'info') {
      return heroCardVis[id] === true;
    }
    return heroCardVis[id] !== false;
  };

  const visibleHeroCardIds = (
    ['opac', 'ruangbaca', 'anggota', 'bukutamu', 'jejaring', 'karya', 'cekpinjam', 'requestbuku', 'kritiksaran', 'info'] as const
  ).filter((id) => isHeroCardVisible(id));

  const heroGridColsMap: Record<number, string> = {
    1: 'grid-cols-1 max-w-md mx-auto',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-2 md:grid-cols-3',
    4: 'grid-cols-2 md:grid-cols-4',
    5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
    6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
    7: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4',
    8: 'grid-cols-2 md:grid-cols-4',
    9: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
    10: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
  };
  const heroGridColsClass = heroGridColsMap[visibleHeroCardIds.length] || 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6';

  useEffect(() => {
    if (activeSection === 'beranda') return;
    const masterDisabled =
      (activeSection === 'ruangbaca' && settings.ruangBacaAktif === false) ||
      (activeSection === 'karya' && settings.karyaAktif === false);
    if (masterDisabled) {
      setActiveSection('beranda');
      return;
    }
    const menuVisible = isPortalMenuVisible(activeSection);
    const matchingHeroVisible =
      (activeSection === 'opac' && isHeroCardVisible('opac')) ||
      (activeSection === 'ruangbaca' && isHeroCardVisible('ruangbaca')) ||
      (activeSection === 'bukutamu' && isHeroCardVisible('bukutamu')) ||
      (activeSection === 'cekpinjam' && (isHeroCardVisible('anggota') || isHeroCardVisible('cekpinjam'))) ||
      (activeSection === 'requestbuku' && isHeroCardVisible('requestbuku')) ||
      (activeSection === 'kritiksaran' && isHeroCardVisible('kritiksaran')) ||
      (activeSection === 'info' && isHeroCardVisible('info')) ||
      (activeSection === 'jejaring' && isHeroCardVisible('jejaring')) ||
      (activeSection === 'karya' && isHeroCardVisible('karya'));
    if (!menuVisible && !matchingHeroVisible) {
      setActiveSection('beranda');
    }
  }, [
    activeSection,
    settings.ruangBacaAktif,
    settings.karyaAktif,
    settings.portalMenuVisibility,
    settings.portalHeroCardVisibility,
  ]);
  const [jejaringInitialMode, setJejaringInitialMode] = useState<ExternalPortalMode>('nasional');
  const [publicBukuTamuTab, setPublicBukuTamuTab] = useState<'bawaan' | 'embed'>('bawaan');
  const [isEmbedWarmed, setIsEmbedWarmed] = useState(false);
  const [externalFeedVisits, setExternalFeedVisits] = useState<ExternalGuestVisit[]>([]);
  const [livePostMessageVisits, setLivePostMessageVisits] = useState<ExternalGuestVisit[]>([]);
  const [externalFeedRefreshNonce, setExternalFeedRefreshNonce] = useState(0);

  const isEmbedModeConfigured =
    settings.bukuTamuMode === 'embed' || settings.bukuTamuMode === 'keduanya';
  const parsedBukuTamuEmbed = useMemo(
    () => extractAndValidateEmbedUrl(settings.bukuTamuEmbedUrl),
    [settings.bukuTamuEmbedUrl]
  );
  const parsedBukuTamuDataFeed = useMemo(
    () => validateExternalDataFeedUrl(settings.bukuTamuEmbedDataUrl),
    [settings.bukuTamuEmbedDataUrl]
  );

  // 1. Early DNS-Prefetch & Preconnect so TLS handshake to embedded Buku Tamu finishes before user clicks tab
  useEffect(() => {
    if (!isEmbedModeConfigured || !parsedBukuTamuEmbed.valid || !parsedBukuTamuEmbed.origin) return;
    const origins = new Set<string>([parsedBukuTamuEmbed.origin]);
    if (
      parsedBukuTamuEmbed.hostname.includes('google.com') ||
      parsedBukuTamuEmbed.hostname === 'forms.gle'
    ) {
      origins.add('https://docs.google.com');
      origins.add('https://www.gstatic.com');
      origins.add('https://fonts.gstatic.com');
    }

    const injectedLinks: HTMLLinkElement[] = [];
    origins.forEach((origin) => {
      const dnsLink = document.createElement('link');
      dnsLink.rel = 'dns-prefetch';
      dnsLink.href = origin;
      dnsLink.dataset.siperpusEmbedHint = '1';
      document.head.appendChild(dnsLink);
      injectedLinks.push(dnsLink);

      const preconnectLink = document.createElement('link');
      preconnectLink.rel = 'preconnect';
      preconnectLink.href = origin;
      preconnectLink.crossOrigin = 'anonymous';
      preconnectLink.dataset.siperpusEmbedHint = '1';
      document.head.appendChild(preconnectLink);
      injectedLinks.push(preconnectLink);
    });

    return () => {
      injectedLinks.forEach((link) => link.remove());
    };
  }, [isEmbedModeConfigured, parsedBukuTamuEmbed.valid, parsedBukuTamuEmbed.origin, parsedBukuTamuEmbed.hostname]);

  // 2. Background Idle Pre-Warm so opening Buku Tamu embed feels instantaneous (0ms)
  useEffect(() => {
    if (!isEmbedModeConfigured || !parsedBukuTamuEmbed.valid) {
      setIsEmbedWarmed(false);
      return;
    }
    if (activeSection === 'bukutamu') {
      setIsEmbedWarmed(true);
      return;
    }
    let cancelled = false;
    const warmNow = () => {
      if (!cancelled) setIsEmbedWarmed(true);
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(warmNow, { timeout: 650 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(warmNow, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isEmbedModeConfigured, parsedBukuTamuEmbed.valid, activeSection]);

  // 3. Synchronize external embedded guestbook spreadsheet into the authoritative web database
  useEffect(() => {
    if (!parsedBukuTamuDataFeed.valid) {
      setExternalFeedVisits([]);
      return;
    }

    let aborted = false;
    db.syncEmbedVisitsToWeb({
      customUrl: parsedBukuTamuDataFeed.url,
      force: externalFeedRefreshNonce > 0,
    })
      .then(() => {
        if (!aborted) {
          setExternalFeedVisits([]);
        }
      })
      .catch(() => {
        // Silent fallback: existing visits remain fully functional
      });

    return () => {
      aborted = true;
    };
  }, [parsedBukuTamuDataFeed.valid, parsedBukuTamuDataFeed.url, externalFeedRefreshNonce]);

  const combinedExternalVisits = useMemo(
    () => [...externalFeedVisits, ...livePostMessageVisits],
    [externalFeedVisits, livePostMessageVisits]
  );

  const sectionTransitionClass = useMemo(() => {
    const order = ['beranda', 'opac', 'ruangbaca', 'karya', 'bukutamu', 'cekpinjam', 'requestbuku', 'kritiksaran', 'jejaring', 'info'] as const;
    const prev = prevSectionRef.current;
    if (prev === activeSection) return 'catalog-enter-fade';
    const prevIdx = order.indexOf(prev);
    const nextIdx = order.indexOf(activeSection);
    if (nextIdx > prevIdx) return 'catalog-enter-from-right';
    if (nextIdx < prevIdx) return 'catalog-enter-from-left';
    return 'catalog-enter-fade';
  }, [activeSection]);

  useEffect(() => {
    // When returning from Buku Tamu to Beranda, refresh external visits in background so leaderboard stays current
    if (
      prevSectionRef.current === 'bukutamu' &&
      activeSection === 'beranda' &&
      parsedBukuTamuDataFeed.valid
    ) {
      setExternalFeedRefreshNonce((n) => n + 1);
    }
    prevSectionRef.current = activeSection;
  }, [activeSection, parsedBukuTamuDataFeed.valid]);
  const [searchScope, setSearchScope] = useState<'buku' | 'ebook' | 'cekpinjam'>('buku');
  const [ruangBacaInitialSource, setRuangBacaInitialSource] = useState<'ALL' | 'SMA_SMK' | 'NONTEKS'>('ALL');
  const [latestTab, setLatestTab] = useState<'semua' | 'fisik' | 'ebook'>('semua');
  const [latestShowAll, setLatestShowAll] = useState(false);
  const [latestSearch, setLatestSearch] = useState('');
  const [latestCategory, setLatestCategory] = useState<string>('ALL');
  const [latestFormat, setLatestFormat] = useState<'ALL' | 'FISIK' | 'PDF' | 'EPUB' | 'MOBI'>('ALL');
  const [latestSort, setLatestSort] = useState<'TERBARU' | 'JUDUL_ASC' | 'TAHUN_DESC'>('TERBARU');
  const [latestPage, setLatestPage] = useState(1);
  const LATEST_GRID_PAGE_SIZE = 48;
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [quickSearchTab, setQuickSearchTab] = useState<'all' | 'opac' | 'ebook'>('all');
  const [quickSearchCategory, setQuickSearchCategory] = useState<string>('ALL');
  const latestShelfRef = useRef<HTMLDivElement | null>(null);
  const heroSearchInputRef = useRef<HTMLInputElement | null>(null);
  const heroSearchBoxRef = useRef<HTMLDivElement | null>(null);
  const opacSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [isLatestAutoPlay, setIsLatestAutoPlay] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });
  const [isLatestShelfPaused, setIsLatestShelfPaused] = useState(false);
  const latestManualScrollUntilRef = useRef<number>(0);
  const [isDaftarModalOpen, setIsDaftarModalOpen] = useState(false);

  // Request Buku Form State (Public Display)
  const [reqJudul, setReqJudul] = useState('');
  const [reqPengarang, setReqPengarang] = useState('');
  const [reqPenerbit, setReqPenerbit] = useState('');
  const [reqIsbn, setReqIsbn] = useState('');
  const [reqKategori, setReqKategori] = useState('Buku Pelajaran / Kurikulum');
  const [reqKategoriCustom, setReqKategoriCustom] = useState('');
  const [reqCoverUrl, setReqCoverUrl] = useState('');
  const [reqAlasan, setReqAlasan] = useState('');
  const [reqNamaPengusul, setReqNamaPengusul] = useState('');
  const [reqIdentitas, setReqIdentitas] = useState('');
  const [reqJenisPengusul, setReqJenisPengusul] = useState<JenisAnggota>('Siswa');
  const [reqKelasJabatan, setReqKelasJabatan] = useState('');
  const [reqNoHp, setReqNoHp] = useState('');
  const [reqSuccessMsg, setReqSuccessMsg] = useState('');
  const [reqErrorMsg, setReqErrorMsg] = useState('');

  const loggedInIdentity = useMemo(
    () => resolveLoggedInIdentity(dbState.currentUser, anggota),
    [dbState.currentUser, anggota]
  );
  const isReqIdentityLocked = Boolean(loggedInIdentity);

  useEffect(() => {
    if (!loggedInIdentity) return;
    setReqIdentitas(loggedInIdentity.identitas);
    setReqNamaPengusul(loggedInIdentity.nama);
    setReqJenisPengusul(loggedInIdentity.jenisAnggota);
    setReqKelasJabatan(loggedInIdentity.kelasUnit === '-' ? '' : loggedInIdentity.kelasUnit);
    if (loggedInIdentity.noHp) setReqNoHp(loggedInIdentity.noHp);
  }, [loggedInIdentity]);

  const handlePublicLookupIdentity = (val: string) => {
    if (isReqIdentityLocked) return;
    setReqIdentitas(val);
    const q = val.trim().toLowerCase();
    if (!q) return;
    const found = anggota.find(
      (a) =>
        a.nisNip.toLowerCase() === q ||
        (a.nisn && a.nisn.toLowerCase() === q) ||
        a.nomorAnggota.toLowerCase() === q
    );
    if (found) {
      setReqNamaPengusul(found.nama);
      setReqJenisPengusul(found.jenisAnggota);
      setReqKelasJabatan(found.kelas || '');
      if (found.noHp) setReqNoHp(found.noHp);
    }
  };

  const handleSubmitPublicRequestBuku = (e: React.FormEvent) => {
    e.preventDefault();
    setReqErrorMsg('');
    setReqSuccessMsg('');
    try {
      const effectiveIdentitas = loggedInIdentity?.identitas || reqIdentitas || '-';
      const effectiveNama = loggedInIdentity?.nama || reqNamaPengusul;
      const effectiveJenis = loggedInIdentity?.jenisAnggota || reqJenisPengusul;
      const effectiveKelas = loggedInIdentity
        ? loggedInIdentity.kelasUnit === '-'
          ? ''
          : loggedInIdentity.kelasUnit
        : reqKelasJabatan;
      const effectiveNoHp = loggedInIdentity?.noHp || reqNoHp;

      const matchedMember =
        loggedInIdentity?.matchedMember ||
        anggota.find(
          (a) =>
            a.nisNip.toLowerCase() === effectiveIdentitas.trim().toLowerCase() ||
            a.nomorAnggota.toLowerCase() === effectiveIdentitas.trim().toLowerCase()
        );
      const resolvedKategori =
        reqKategori === REQUEST_BUKU_KATEGORI_LAINNYA
          ? reqKategoriCustom.trim() || 'Lainnya'
          : reqKategori;
      const created = db.createBookRequest({
        judulBuku: reqJudul,
        pengarang: reqPengarang,
        penerbit: reqPenerbit,
        isbn: reqIsbn,
        kategoriUsulan: resolvedKategori,
        coverUrl: reqCoverUrl,
        alasanUsulan: reqAlasan,
        namaPengusul: effectiveNama,
        identitasPengusul: effectiveIdentitas,
        jenisPengusul: effectiveJenis,
        kelasJabatan: effectiveKelas,
        noHp: effectiveNoHp,
        anggotaId: matchedMember?.id || loggedInIdentity?.anggotaId,
      });
      setReqJudul('');
      setReqPengarang('');
      setReqPenerbit('');
      setReqIsbn('');
      setReqKategoriCustom('');
      setReqCoverUrl('');
      setReqAlasan('');
      const msg = `Usulan buku "${created.judulBuku}" (${created.nomorRequest}) berhasil dikirim ke Dashboard Admin & Petugas Perpustakaan!`;
      setReqSuccessMsg(msg);
      voiceNotifier.notify({
        type: 'success',
        title: 'Request Buku Berhasil Dikirim',
        message: msg,
        voiceText: `Terima kasih ${created.namaPengusul}. Usulan buku ${created.judulBuku} telah berhasil dikirim ke dashboard petugas perpustakaan SMA Negeri 1 Kudus.`,
      });
      setTimeout(() => setReqSuccessMsg(''), 7000);
    } catch (err: any) {
      const msg = err.message || 'Gagal mengirim usulan buku.';
      setReqErrorMsg(msg);
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Request Buku',
        message: msg,
      });
    }
  };

  // Search & Filters for OPAC
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('ALL');
  const [selectedDdc, setSelectedDdc] = useState('ALL');
  const [filterOnlyAvailable, setFilterOnlyAvailable] = useState(false);
  const [filterOnlyRealCovers, setFilterOnlyRealCovers] = useState(false);
  const [sortBy, setSortBy] = useState<'populer' | 'terbaru' | 'judul' | 'tersedia'>('populer');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Pagination state: 6 rows x 7 books = 42 items per page
  const ITEMS_PER_PAGE = 42;
  const [currentPage, setCurrentPage] = useState(1);

  const [detailBuku, setDetailBuku] = useState<Buku | null>(null);
  const [selectedVirtualEbook, setSelectedVirtualEbook] = useState<VirtualEbookItem | null>(null);
  const canReadVirtualEbook = Boolean(dbState.currentUser) || settings.ruangBacaWajibLogin !== true;
  const [isInfoEditorOpen, setIsInfoEditorOpen] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState('');
  const [isImportingPublicCovers, setIsImportingPublicCovers] = useState(false);

  const [remoteLatestEbooks, setRemoteLatestEbooks] = useState<VirtualEbookItem[]>([]);
  const [failedLatestCoverKeys, setFailedLatestCoverKeys] = useState<Record<string, true>>({});

  const markLatestCoverFailed = React.useCallback((itemKey: string) => {
    setFailedLatestCoverKeys((prev) => {
      if (prev[itemKey] || Object.keys(prev).length >= 8) return prev;
      return { ...prev, [itemKey]: true };
    });
  }, []);

  // Reset failed-cover cache whenever catalog or e-book settings change (so edited/added covers show immediately)
  useEffect(() => {
    setFailedLatestCoverKeys({});
  }, [
    buku,
    settings?.ruangBacaCustomBooks,
    settings?.ruangBacaHiddenBookIds,
    settings?.ruangBacaBookOverrides,
    settings?.ruangBacaCoverOverrides,
    settings?._settingsUpdatedAt,
  ]);

  // Fetch & re-sync remote e-books whenever Ruang Baca settings or external sources change
  const externalSourcesSignature = useMemo(
    () =>
      JSON.stringify(
        (settings?.ruangBacaExternalSources || []).map((s) => `${s.id}:${s.url}:${s.lastSync || 0}`)
      ),
    [settings?.ruangBacaExternalSources]
  );

  useEffect(() => {
    let active = true;
    const mapBooks = (rawBooks: any[]) => {
      if (!active || !Array.isArray(rawBooks)) return;
      const mapped: VirtualEbookItem[] = rawBooks
        .filter((b: any) => b && b.id && b.title)
        .map((b: any) => ({
          id: String(b.id),
          title: String(b.title),
          writer: String(b.writer || '-'),
          publisher: String(b.publisher || '-'),
          published_year: String(b.published_year || '2025'),
          category: String(b.category || b.subject || 'Ruang Baca Virtual'),
          subject: String(b.subject || b.category || 'Ruang Baca Virtual'),
          image: String(b.image || ''),
          attachment: String(b.attachment || b.sibiUrl || ''),
          description: String(b.description || ''),
          sourceUrl: String(b.sibiUrl || b.attachment || ''),
          sibiUrl: String(b.sibiUrl || b.attachment || ''),
          level: b.level ? String(b.level) : undefined,
          class: b.class ? String(b.class) : undefined,
          isbn: b.isbn ? String(b.isbn) : undefined,
          curriculum: b.curriculum ? String(b.curriculum) : undefined,
          book_type: b.book_type ? String(b.book_type) : undefined,
          source: b.source,
          ddc: b.ddc ? String(b.ddc) : undefined,
          type: b.type ? String(b.type) : undefined,
        }));
      setRemoteLatestEbooks(mapped);
    };
    loadSibiCatalogCached(false, mapBooks).then(mapBooks).catch(() => {});
    return () => {
      active = false;
    };
  }, [externalSourcesSignature]);

  // Memoized virtual e-books from Ruang Baca Virtual for the shelf display (live-synced with additions, edits, cover overrides & deletions)
  const virtualEbooksForShelf = useMemo<VirtualEbookItem[]>(() => {
    const list: VirtualEbookItem[] = [];
    const seenIds = new Set<string>();
    const olderCustomList: VirtualEbookItem[] = [];

    const hiddenSet = new Set<string>(
      Array.isArray(settings?.ruangBacaHiddenBookIds) ? settings.ruangBacaHiddenBookIds : []
    );
    const bookOverrides = settings?.ruangBacaBookOverrides || {};
    const coverOverrides = settings?.ruangBacaCoverOverrides || {};

    const applyEbookOverrides = (base: VirtualEbookItem): VirtualEbookItem => {
      const ov = bookOverrides[base.id];
      const resolvedImage =
        (coverOverrides[base.id] && coverOverrides[base.id].trim()) ||
        (ov?.image && ov.image.trim()) ||
        base.image ||
        '';
      return {
        ...base,
        title: (ov?.title && ov.title.trim()) || base.title,
        writer: (ov?.writer && ov.writer.trim()) || base.writer,
        publisher: (ov?.publisher && ov.publisher.trim()) || base.publisher,
        published_year: (ov?.published_year && String(ov.published_year).trim()) || base.published_year,
        category: (ov?.category && ov.category.trim()) || base.category,
        subject: (ov?.category && ov.category.trim()) || base.subject || base.category,
        description: ov?.description !== undefined ? ov.description : base.description,
        attachment: (ov?.attachment && ov.attachment.trim()) || base.attachment,
        sourceUrl: (ov?.sourceUrl && ov.sourceUrl.trim()) || base.sourceUrl,
        sibiUrl: (ov?.sourceUrl && ov.sourceUrl.trim()) || base.sibiUrl || base.sourceUrl,
        isbn: (ov?.isbn && ov.isbn.trim()) || base.isbn,
        class: ov?.class !== undefined ? ov.class : base.class,
        level: (ov?.level && ov.level.trim()) || base.level,
        image: resolvedImage,
      };
    };

    const isRemovedSourceCustom = (c: any) => {
      const id = String(c?.id || '');
      const title = String(c?.title || '').toLowerCase();
      const pub = String(c?.publisher || '').toLowerCase();
      const ext = String(c?.externalWebSource || '').toLowerCase();
      const cat = String(c?.category || '').toLowerCase();
      const src = String(c?.sourceUrl || '').toLowerCase();
      const att = String(c?.attachment || '').toLowerCase();
      return (
        id.startsWith('PED') ||
        id.startsWith('CBT-UGM-') ||
        ext.includes('kemendikdasmen') ||
        cat.includes('kemendikdasmen') ||
        src.includes('repositori.kemendikdasmen.go.id') ||
        att.includes('repositori.kemendikdasmen.go.id') ||
        title.includes('cbt ugm') ||
        pub.includes('cbt ugm') ||
        pub.includes('ks inovatif') ||
        ext.includes('cbt ugm') ||
        ext.includes('ks inovatif') ||
        cat.includes('cbt ugm')
      );
    };

    const isOlderPresetCustom = (c: any) =>
      c?.id?.startsWith('EBS-') ||
      String(c?.externalWebSource || '').toLowerCase().includes('ebooksunnah') ||
      String(c?.sourceUrl || '').includes('ebooksunnah.com');

    // 1. E-book manual/impor baru yang ditambahkan langsung oleh Admin Sekolah (terbaru di paling depan)
    if (Array.isArray(settings?.ruangBacaCustomBooks)) {
      const customSorted = [...settings.ruangBacaCustomBooks].sort((a: any, b: any) => {
        const ta = new Date(a?.updatedAt || a?.createdAt || 0).getTime();
        const tb = new Date(b?.updatedAt || b?.createdAt || 0).getTime();
        return tb - ta;
      });
      for (const c of customSorted) {
        if (c && c.id && !hiddenSet.has(c.id) && !seenIds.has(c.id) && !isRemovedSourceCustom(c)) {
          seenIds.add(c.id);
          const item = applyEbookOverrides({
            id: c.id,
            title: c.title,
            writer: c.writer || '-',
            publisher: c.publisher || '-',
            published_year: c.published_year || '2025',
            category: c.category || 'Ruang Baca Virtual',
            subject: c.category || 'Ruang Baca Virtual',
            image: c.image || '',
            attachment: c.attachment || c.sourceUrl || '',
            description: c.description || '',
            sourceUrl: c.sourceUrl || c.attachment,
            sibiUrl: c.sourceUrl || c.attachment || c.sibiUrl,
            level: c.level,
            class: c.class,
            isbn: c.isbn,
            book_type: c.book_type,
            isCustom: true,
          });
          if (isOlderPresetCustom(c)) {
            olderCustomList.push(item);
          } else {
            list.push(item);
          }
        }
      }
    }

    // 2. Koleksi terbaru dari server (/api/sibi/books: termasuk unggahan & folder Drive terbaru, hanya yang tidak dihapus/disembunyikan)
    for (const rem of remoteLatestEbooks) {
      if (rem && rem.id && !hiddenSet.has(rem.id) && !seenIds.has(rem.id)) {
        seenIds.add(rem.id);
        list.push(applyEbookOverrides(rem));
      }
    }

    // 3. Preset Koleksi Sejarah Indonesia (jika belum ada di daftar server & tidak disembunyikan)
    for (const sej of PRESET_SEJARAH_INDONESIA) {
      if (sej && sej.id && !hiddenSet.has(sej.id) && !seenIds.has(sej.id)) {
        seenIds.add(sej.id);
        list.push(
          applyEbookOverrides({
            id: sej.id,
            title: sej.title,
            writer: sej.writer,
            publisher: sej.publisher,
            published_year: sej.published_year,
            category: sej.category,
            subject: 'Sejarah Indonesia',
            image: sej.image || '',
            attachment: sej.attachment,
            description: sej.description || '',
            sourceUrl: sej.sourceUrl || sej.sibiUrl || sej.attachment,
            sibiUrl: sej.sibiUrl || sej.sourceUrl || sej.attachment,
            level: sej.level,
            class: sej.class,
            isbn: sej.isbn,
            curriculum: 'Referensi Sejarah',
            source: 'SEJARAH_INDONESIA',
            ddc: sej.ddc || '959.8',
          })
        );
      }
    }

    // 4. Preset Ebook Sunnah (jika masih aktif & tidak disembunyikan)
    for (const oldItem of olderCustomList) {
      list.push(oldItem);
    }

    return list;
  }, [
    settings?.ruangBacaCustomBooks,
    settings?.ruangBacaHiddenBookIds,
    settings?.ruangBacaBookOverrides,
    settings?.ruangBacaCoverOverrides,
    remoteLatestEbooks,
  ]);

  // Reset pagination when user changes tab, search, or dropdown filters inside "Koleksi Terbaru"
  useEffect(() => {
    setLatestPage(1);
  }, [latestTab, latestSearch, latestCategory, latestFormat, latestSort]);

  // Complete latest collections + curated carousel pool for "Sorotan Pustaka - Koleksi Terbaru":
  // Always synced with live additions, edits, cover updates, and deletions across physical & virtual catalogs
  const { latestShowcaseItems, allLatestFisik, allLatestEbook, allLatestMerged } = useMemo(() => {
    const normalizeTitleKey = (raw: string) =>
      (raw || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const normalizeUrlKey = (raw?: string | null) => (raw || '').trim().toLowerCase();

    // Sort newest created physical books first; break ties by displayable cover, publication year, then updatedAt
    const sortedPhysical = [...buku].sort((a, b) => {
      const createdDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (Math.abs(createdDiff) > 60_000) return createdDiff;
      const covA = hasDisplayableBookCover(a.coverUrl, a.judul, a.isbn) ? 1 : 0;
      const covB = hasDisplayableBookCover(b.coverUrl, b.judul, b.isbn) ? 1 : 0;
      if (covA !== covB) return covB - covA;
      const yearDiff = (Number(b.tahunTerbit) || 0) - (Number(a.tahunTerbit) || 0);
      if (yearDiff !== 0) return yearDiff;
      const updatedDiff = new Date((b as any).updatedAt || 0).getTime() - new Date((a as any).updatedAt || 0).getTime();
      if (updatedDiff !== 0) return updatedDiff;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });

    const newestCreatedAtMs = sortedPhysical.reduce(
      (max, b) => Math.max(max, new Date(b.createdAt || 0).getTime()),
      0
    );

    type LatestPhysicalEntry = {
      kind: 'fisik';
      id: string;
      title: string;
      author: string;
      category: string;
      year: string;
      coverUrl: string;
      isbn?: string;
      book: Buku;
    };
    type LatestEbookEntry = {
      kind: 'ebook';
      id: string;
      title: string;
      author: string;
      category: string;
      year: string;
      coverUrl: string;
      ebook: VirtualEbookItem;
    };
    type LatestEntry = LatestPhysicalEntry | LatestEbookEntry;

    const pengarangMap = new Map<string, string>();
    for (const p of pengarang) {
      if (p?.id) pengarangMap.set(p.id, p.nama);
    }

    const fullFisik: LatestPhysicalEntry[] = [];
    const carouselPhysical: LatestPhysicalEntry[] = [];
    const seenCarouselPhysTitles = new Set<string>();
    const seenCarouselPhysCovers = new Set<string>();

    const SHOWCASE_LIMIT = 24;

    for (const book of sortedPhysical) {
      const entry: LatestPhysicalEntry = {
        kind: 'fisik',
        id: book.id,
        title: book.judul,
        author: pengarangMap.get(book.pengarangId) || 'Penulis SMASA',
        category: resolveBookKategoriName(book, kategori),
        year: String(book.tahunTerbit || 2024),
        coverUrl: book.coverUrl || '',
        isbn: book.isbn,
        book,
      };
      fullFisik.push(entry);

      if (carouselPhysical.length < SHOWCASE_LIMIT) {
        const itemKey = `fisik-${book.id}`;
        if (!failedLatestCoverKeys[itemKey]) {
          const bookCreatedMs = new Date(book.createdAt || 0).getTime();
          const isFreshAddition = newestCreatedAtMs > 0 && newestCreatedAtMs - bookCreatedMs < 86_400_000;
          const hasCover = hasDisplayableBookCover(book.coverUrl, book.judul, book.isbn);
          if (hasCover || isFreshAddition) {
            const titleKey = normalizeTitleKey(book.judul);
            const coverKey = normalizeUrlKey(book.coverUrl);
            if ((!titleKey || !seenCarouselPhysTitles.has(titleKey)) && (!coverKey || !seenCarouselPhysCovers.has(coverKey))) {
              if (titleKey) seenCarouselPhysTitles.add(titleKey);
              if (coverKey) seenCarouselPhysCovers.add(coverKey);
              carouselPhysical.push(entry);
            }
          }
        }
      }
    }

    const fullEbook: LatestEbookEntry[] = [];
    const carouselEbooks: LatestEbookEntry[] = [];
    const seenCarouselEbTitles = new Set<string>();
    const seenCarouselEbCovers = new Set<string>();
    const seenCarouselEbAttachments = new Set<string>();

    for (const ebook of virtualEbooksForShelf) {
      const entry: LatestEbookEntry = {
        kind: 'ebook',
        id: ebook.id,
        title: ebook.title,
        author: ebook.writer || 'Ruang Baca Virtual',
        category: ebook.category || 'E-Book Digital',
        year: String(ebook.published_year || '2025'),
        coverUrl: ebook.image || '',
        ebook,
      };
      fullEbook.push(entry);

      if (carouselEbooks.length < SHOWCASE_LIMIT) {
        const itemKey = `ebook-${ebook.id}`;
        if (!failedLatestCoverKeys[itemKey] && hasDisplayableBookCover(ebook.image, ebook.title)) {
          const titleKey = normalizeTitleKey(ebook.title);
          const coverKey = normalizeUrlKey(ebook.image);
          const attachKey = normalizeUrlKey(ebook.attachment || ebook.sourceUrl);
          if (
            (!titleKey || !seenCarouselEbTitles.has(titleKey)) &&
            (!coverKey || !seenCarouselEbCovers.has(coverKey)) &&
            (!attachKey || !seenCarouselEbAttachments.has(attachKey))
          ) {
            if (titleKey) seenCarouselEbTitles.add(titleKey);
            if (coverKey) seenCarouselEbCovers.add(coverKey);
            if (attachKey) seenCarouselEbAttachments.add(attachKey);
            carouselEbooks.push(entry);
          }
        }
      }
    }

    // Interleave all physical & digital entries so "Semua" starts with the newest mix from both catalogs
    const fullMerged: LatestEntry[] = [];
    const firstPhys = fullFisik.slice(0, 60);
    const firstEb = fullEbook.slice(0, 60);
    const mixMax = Math.max(firstPhys.length, firstEb.length);
    for (let i = 0; i < mixMax; i++) {
      if (firstEb[i]) fullMerged.push(firstEb[i]);
      if (firstPhys[i]) fullMerged.push(firstPhys[i]);
    }
    for (let i = 60; i < fullFisik.length; i++) fullMerged.push(fullFisik[i]);
    for (let i = 60; i < fullEbook.length; i++) fullMerged.push(fullEbook[i]);

    let showcase: LatestEntry[];
    if (latestTab === 'fisik') {
      showcase = carouselPhysical;
    } else if (latestTab === 'ebook') {
      showcase = carouselEbooks;
    } else {
      const merged: LatestEntry[] = [];
      const seenCombinedTitles = new Set<string>();
      const seenCombinedCovers = new Set<string>();
      const tryPushUnique = (item?: LatestEntry) => {
        if (!item || merged.length >= SHOWCASE_LIMIT) return;
        const titleKey = normalizeTitleKey(item.title);
        const coverKey = normalizeUrlKey(item.coverUrl);
        if (titleKey && seenCombinedTitles.has(titleKey)) return;
        if (coverKey && seenCombinedCovers.has(coverKey)) return;
        if (titleKey) seenCombinedTitles.add(titleKey);
        if (coverKey) seenCombinedCovers.add(coverKey);
        merged.push(item);
      };
      const maxLen = Math.max(carouselPhysical.length, carouselEbooks.length);
      for (let i = 0; i < maxLen && merged.length < SHOWCASE_LIMIT; i++) {
        tryPushUnique(carouselEbooks[i]);
        tryPushUnique(carouselPhysical[i]);
      }
      showcase = merged;
    }

    return {
      latestShowcaseItems: showcase,
      allLatestFisik: fullFisik,
      allLatestEbook: fullEbook,
      allLatestMerged: fullMerged,
    };
  }, [buku, pengarang, kategori, virtualEbooksForShelf, latestTab, failedLatestCoverKeys]);

  const activeAllLatestList = useMemo(() => {
    if (latestTab === 'fisik') return allLatestFisik;
    if (latestTab === 'ebook') return allLatestEbook;
    return allLatestMerged;
  }, [latestTab, allLatestFisik, allLatestEbook, allLatestMerged]);

  const latestCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of activeAllLatestList) {
      const cat = (item.category || '').trim() || 'Umum';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id-ID'));
  }, [activeAllLatestList]);

  useEffect(() => {
    if (latestCategory !== 'ALL' && !latestCategoryOptions.some((o) => o.name === latestCategory)) {
      setLatestCategory('ALL');
    }
  }, [latestCategory, latestCategoryOptions]);

  const latestGridFilteredItems = useMemo(() => {
    if (!latestShowAll) return [];
    const prepared = prepareSensitiveQuery(latestSearch);
    const hasQ = Boolean(prepared && prepared.tokens.length > 0);
    const allowFuzzy = Boolean(prepared && prepared.tokens.some((t) => t.length >= 4));

    const matched: { item: (typeof activeAllLatestList)[number]; score: number }[] = [];
    for (let i = 0; i < activeAllLatestList.length; i++) {
      const item = activeAllLatestList[i];
      if (latestCategory !== 'ALL' && (item.category || '').trim() !== latestCategory) continue;
      if (latestFormat !== 'ALL') {
        if (latestFormat === 'FISIK') {
          if (item.kind !== 'fisik') continue;
        } else {
          if (item.kind !== 'ebook') continue;
          const ebType = String(item.ebook.type || 'pdf').toUpperCase();
          if (ebType !== latestFormat) continue;
        }
      }
      if (!hasQ || !prepared) {
        matched.push({ item, score: 0 });
        continue;
      }
      const isbnStr = item.kind === 'fisik' ? item.isbn || '' : item.ebook.isbn || '';
      const ddcStr = item.kind === 'fisik' ? item.book.klasifikasiDdc || '' : item.ebook.ddc || '';
      const subjStr = item.kind === 'ebook' ? item.ebook.subject || '' : '';
      const pubStr = item.kind === 'ebook' ? item.ebook.publisher || '' : '';
      const secondary = `${item.author} ${item.category} ${subjStr} ${pubStr} ${item.year} ${isbnStr} ${ddcStr}`;
      const score = scoreSensitiveMatch(prepared, item.title, secondary, allowFuzzy);
      if (score > 0) matched.push({ item, score });
    }

    if (hasQ) {
      matched.sort((a, b) => b.score - a.score);
    } else if (latestSort === 'JUDUL_ASC') {
      matched.sort((a, b) => a.item.title.localeCompare(b.item.title, 'id-ID'));
    } else if (latestSort === 'TAHUN_DESC') {
      matched.sort((a, b) => (Number(b.item.year) || 0) - (Number(a.item.year) || 0));
    }

    return matched.map((m) => m.item);
  }, [latestShowAll, latestSearch, latestCategory, latestFormat, latestSort, activeAllLatestList]);

  const hasActiveLatestFilters =
    latestSearch.trim().length > 0 ||
    latestCategory !== 'ALL' ||
    latestFormat !== 'ALL' ||
    latestSort !== 'TERBARU';

  const latestGridTotalPages = Math.max(1, Math.ceil(latestGridFilteredItems.length / LATEST_GRID_PAGE_SIZE));
  const safeLatestPage = Math.min(Math.max(1, latestPage), latestGridTotalPages);
  const latestGridStartIdx = (safeLatestPage - 1) * LATEST_GRID_PAGE_SIZE;
  const latestGridPageItems = latestGridFilteredItems.slice(
    latestGridStartIdx,
    latestGridStartIdx + LATEST_GRID_PAGE_SIZE
  );

  // Clamp/reset horizontal scroll offset when items are added or removed so the showcase never drifts
  useEffect(() => {
    const el = latestShelfRef.current;
    if (!el) return;
    if (el.scrollLeft > Math.max(0, el.scrollWidth - el.clientWidth)) {
      el.scrollLeft = 0;
    }
  }, [latestShowcaseItems]);

  // Only enable seamless looped track when there are enough unique books so the same book is never visible twice on screen
  const useSeamlessLatestLoop = latestShowcaseItems.length >= 10;

  const renderedLatestShowcaseItems = useMemo(() => {
    if (!useSeamlessLatestLoop) return latestShowcaseItems;
    return [...latestShowcaseItems, ...latestShowcaseItems];
  }, [latestShowcaseItems, useSeamlessLatestLoop]);

  // Smooth continuous auto-scroll for "Koleksi Terbaru" (pauses on hover, touch, focus, modal, grid mode, or tab switch)
  useEffect(() => {
    if (
      activeSection !== 'beranda' ||
      latestShowAll ||
      !isLatestAutoPlay ||
      isLatestShelfPaused ||
      Boolean(detailBuku) ||
      Boolean(selectedVirtualEbook) ||
      latestShowcaseItems.length <= 1
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;
    const speedPxPerSec = 42;

    const tick = (now: number) => {
      const el = latestShelfRef.current;
      const dt = Math.min(now - lastTime, 50);
      lastTime = now;

      if (el && now >= latestManualScrollUntilRef.current) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll > 2) {
          carry += (speedPxPerSec * dt) / 1000;
          if (carry >= 1) {
            const step = Math.floor(carry);
            carry -= step;
            if (useSeamlessLatestLoop) {
              const halfWidth = el.scrollWidth / 2;
              if (el.scrollLeft + step >= halfWidth) {
                el.scrollLeft = el.scrollLeft + step - halfWidth;
              } else {
                el.scrollLeft += step;
              }
            } else {
              if (el.scrollLeft + step >= maxScroll - 1) {
                el.scrollLeft = 0;
              } else {
                el.scrollLeft += step;
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeSection,
    latestShowAll,
    isLatestAutoPlay,
    isLatestShelfPaused,
    detailBuku,
    selectedVirtualEbook,
    latestShowcaseItems.length,
    useSeamlessLatestLoop,
    latestTab,
  ]);

  const handleScrollLatestShelf = (direction: 'left' | 'right') => {
    const el = latestShelfRef.current;
    if (!el) return;
    latestManualScrollUntilRef.current = performance.now() + 500;
    const delta = direction === 'left' ? -420 : 420;
    if (useSeamlessLatestLoop) {
      const halfWidth = el.scrollWidth / 2;
      if (direction === 'left' && el.scrollLeft <= 10 && halfWidth > 0) {
        el.scrollLeft += halfWidth;
      } else if (direction === 'right' && el.scrollLeft >= halfWidth && halfWidth > 0) {
        el.scrollLeft -= halfWidth;
      }
    }
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleHeroSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchScope === 'ebook') {
      setRuangBacaInitialSource('ALL');
      setActiveSection('ruangbaca');
      const el = document.getElementById('main-portal-content');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else if (searchScope === 'cekpinjam') {
      const q = searchQuery.trim();
      setActiveSection('cekpinjam');
      if (q) {
        setInquiryMemberId(q);
        setInquirySearched(true);
        const member = anggota.find(
          (a) =>
            a.nomorAnggota.toLowerCase() === q.toLowerCase() ||
            a.nisNip === q ||
            a.id.toLowerCase() === q.toLowerCase() ||
            a.nama.toLowerCase().includes(q.toLowerCase())
        );
        if (!member) {
          setInquiryResult(null);
        } else {
          const activeLoans = peminjaman.filter((p) => p.anggotaId === member.id && p.status === 'AKTIF');
          const totalBorrowed = activeLoans.reduce((sum, p) => sum + p.jumlahBuku, 0);
          const hasOverdue = activeLoans.some((p) => todayStr > p.tanggalJatuhTempo);
          setInquiryResult({
            member,
            activeLoans,
            totalBorrowed,
            hasOverdue,
          });
        }
      }
      const el = document.getElementById('main-portal-content');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else {
      setActiveSection('opac');
      const el = document.getElementById('main-portal-content');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleImportCoversFromPublic = async () => {
    setIsImportingPublicCovers(true);
    try {
      // 1. Pull & sync any covers from published Cloud / Server
      await db.syncFromPublishedApp();

      // 2. Also restore/import official SMASA catalog covers for books matching title/ISBN
      const currentState = db.getState();
      const missingBooks = currentState.buku.filter((b) => !b.coverUrl || !b.coverUrl.trim());
      let fetchedFromGoogle = 0;

      // Fetch covers automatically for up to 25 visible books missing covers on the current page
      const currentTargets = paginatedBooks.filter((b) => !b.coverUrl || !b.coverUrl.trim());
      for (const b of currentTargets) {
        const authorName = pengarang.find((p) => p.id === b.pengarangId)?.nama || '';
        const q = `${b.judul} ${authorName}`.trim();
        try {
          const res = await fetch(
            `/api/search-book-cover?q=${encodeURIComponent(q)}&isbn=${encodeURIComponent(b.isbn || '')}`
          );
          if (res.ok) {
            const json = await res.json();
            const items = Array.isArray(json.results) ? json.results : [];
            if (items.length > 0 && items[0].url) {
              db.updateBook(b.id, { coverUrl: items[0].url });
              fetchedFromGoogle++;
            }
          }
        } catch {}
      }

      const totalWithCover = db.getState().buku.filter((b) => b.coverUrl && b.coverUrl.trim()).length;
      setSyncSuccessMsg(
        `Impor & Sinkronisasi Cover Buku Berhasil! ${totalWithCover} judul buku kini memiliki cover tersimpan${
          fetchedFromGoogle > 0 ? ` (+${fetchedFromGoogle} cover baru ditemukan otomatis)` : ''
        }.`
      );
      setTimeout(() => setSyncSuccessMsg(''), 6000);
    } catch (err: any) {
      setSyncSuccessMsg(err.message || 'Sinkronisasi cover buku selesai.');
      setTimeout(() => setSyncSuccessMsg(''), 5000);
    } finally {
      setIsImportingPublicCovers(false);
    }
  };

  // Self-Service Visitor Check-in (Buku Tamu Mandiri)
  const [guestScanOrNis, setGuestScanOrNis] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestType, setGuestType] = useState<JenisAnggota>('Siswa');
  const [guestPurpose, setGuestPurpose] = useState('Membaca buku dan belajar mandiri');
  const [visitSuccessMsg, setVisitSuccessMsg] = useState('');

  // Self-Service Member Loan Inquiry
  const [inquiryMemberId, setInquiryMemberId] = useState('');
  const [inquiryResult, setInquiryResult] = useState<any | null>(null);
  const [inquirySearched, setInquirySearched] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const visitorsToday = kunjungan.filter((k) => k.tanggal === todayStr).length;

  // Close hero quick search dropdown on outside click / Escape
  useEffect(() => {
    if (!isQuickSearchOpen) return;
    const onMouseDown = (ev: MouseEvent) => {
      if (heroSearchBoxRef.current && !heroSearchBoxRef.current.contains(ev.target as Node)) {
        setIsQuickSearchOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsQuickSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isQuickSearchOpen]);

  // Handlers for filters that reset pagination
  const handleSearchChange = (val: string, fromHero = false) => {
    setSearchQuery(val);
    setCurrentPage(1);
    if (fromHero) {
      if (searchScope !== 'cekpinjam') {
        setIsQuickSearchOpen(val.trim().length > 0);
      } else {
        setIsQuickSearchOpen(false);
      }
      return;
    }
    if (searchScope === 'buku' && val.trim()) {
      setActiveSection('opac');
    } else if (activeSection !== 'opac' && activeSection !== 'ruangbaca' && activeSection !== 'beranda') {
      setActiveSection('opac');
    }
  };

  const handleCategoryChange = (katId: string) => {
    setSelectedKategori(katId);
    setCurrentPage(1);
  };

  const handleDdcChange = (ddc: string) => {
    setSelectedDdc(ddc);
    setCurrentPage(1);
  };

  const handleToggleAvailableOnly = () => {
    setFilterOnlyAvailable((prev) => !prev);
    setCurrentPage(1);
  };

  const hasActiveOpacFilters =
    searchQuery.trim() !== '' ||
    selectedKategori !== 'ALL' ||
    selectedDdc !== 'ALL' ||
    filterOnlyAvailable ||
    filterOnlyRealCovers ||
    sortBy !== 'populer';

  const resetAllOpacFilters = () => {
    setSearchQuery('');
    setSelectedKategori('ALL');
    setSelectedDdc('ALL');
    setFilterOnlyAvailable(false);
    setFilterOnlyRealCovers(false);
    setSortBy('populer');
    setCurrentPage(1);
  };

  const opacCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (let i = 0; i < buku.length; i++) {
      const catId = resolveBookKategoriId(buku[i], kategori);
      counts.set(catId, (counts.get(catId) || 0) + 1);
    }
    const seen = new Set<string>();
    const options: Array<{ id: string; nama: string; count: number }> = [];
    for (const k of kategori) {
      if (seen.has(k.id)) continue;
      seen.add(k.id);
      const count = counts.get(k.id) || 0;
      if (count > 0) {
        options.push({ id: k.id, nama: k.nama, count });
      }
    }
    return options;
  }, [buku, kategori]);

  // Hitung skor popularitas buku (berdasarkan jumlah peminjaman + jumlah eksemplar koleksi)
  const bookPopularityMap = useMemo(() => {
    const loanCounts: Record<string, number> = {};
    for (const pj of peminjaman) {
      if (Array.isArray(pj.items)) {
        for (const item of pj.items) {
          if (item?.bukuId) {
            loanCounts[item.bukuId] = (loanCounts[item.bukuId] || 0) + 1 + (item.jumlahPerpanjangan || 0);
          }
        }
      }
    }
    const copyCounts: Record<string, number> = {};
    for (const ex of eksemplar) {
      if (ex?.bukuId) {
        copyCounts[ex.bukuId] = (copyCounts[ex.bukuId] || 0) + 1;
      }
    }
    const scores: Record<string, number> = {};
    for (const b of buku) {
      const loans = loanCounts[b.id] || 0;
      const copies = copyCounts[b.id] || 0;
      scores[b.id] = loans * 100 + copies;
    }
    return scores;
  }, [buku, peminjaman, eksemplar]);

  // Lookup maps for fast sensitive search
  const pengarangNameMap = useMemo(() => {
    const m = new Map<string, string>();
    pengarang.forEach((p) => m.set(p.id, p.nama));
    return m;
  }, [pengarang]);

  const penerbitNameMap = useMemo(() => {
    const m = new Map<string, string>();
    penerbit.forEach((p) => m.set(p.id, p.nama));
    return m;
  }, [penerbit]);

  const preparedSearchQuery = useMemo(() => prepareSensitiveQuery(searchQuery), [searchQuery]);

  // Filter & Urutkan Katalog OPAC (Sensitive & Relevance-Scored)
  const { filteredBooks, opacSearchScores } = useMemo(() => {
    const scores = new Map<string, number>();
    const list = buku
      .filter((b) => {
        // 1. Kategori filter
        const bookKatId = resolveBookKategoriId(b, kategori);
        if (selectedKategori !== 'ALL' && bookKatId !== selectedKategori) return false;

        // 2. DDC filter
        if (selectedDdc !== 'ALL') {
          const firstDigit = (b.klasifikasiDdc || '').charAt(0);
          if (firstDigit !== selectedDdc) return false;
        }

        // 3. Availability filter
        if (filterOnlyAvailable) {
          const availCount = eksemplar.filter((e) => e.bukuId === b.id && e.status === 'TERSEDIA').length;
          if (availCount === 0) return false;
        }

        // 4. Real cover only filter (non-drive, non-dummy)
        if (filterOnlyRealCovers && !hasRealBookCover(b.coverUrl)) {
          return false;
        }

        // 5. Sensitive search query (multi-word, order-independent, Roman/digit, typo-tolerant)
        if (!preparedSearchQuery) return true;
        const author = pengarangNameMap.get(b.pengarangId) || '';
        const publisher = penerbitNameMap.get(b.penerbitId) || '';
        const katName = resolveBookKategoriName(b, kategori);
        const primary = `${b.judul || ''} ${b.subjudul || ''}`;
        const secondary = `${author} ${publisher} ${b.isbn || ''} ${b.klasifikasiDdc || ''} ${katName} ${b.tahunTerbit || ''} ${b.bahasa || ''}`;
        const s = scoreSensitiveMatch(preparedSearchQuery, primary, secondary, true);
        if (s > 0) {
          scores.set(b.id, s);
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        if (preparedSearchQuery) {
          const sDiff = (scores.get(b.id) || 0) - (scores.get(a.id) || 0);
          if (sDiff !== 0) return sDiff;
        }

        if (sortBy === 'judul') {
          return a.judul.localeCompare(b.judul);
        }

        // Prioritas 1: Buku yang memiliki foto sampul asli selalu tampil paling depan
        const hasCoverA = hasRealBookCover(a.coverUrl) ? 1 : 0;
        const hasCoverB = hasRealBookCover(b.coverUrl) ? 1 : 0;
        if (hasCoverA !== hasCoverB) {
          return hasCoverB - hasCoverA;
        }

        if (sortBy === 'tersedia') {
          const availA = eksemplar.filter((e) => e.bukuId === a.id && e.status === 'TERSEDIA').length;
          const availB = eksemplar.filter((e) => e.bukuId === b.id && e.status === 'TERSEDIA').length;
          if (availA !== availB) return availB - availA;
        }

        if (sortBy === 'terbaru') {
          const timeDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
          if (timeDiff !== 0) return timeDiff;
          const yearDiff = (Number(b.tahunTerbit) || 0) - (Number(a.tahunTerbit) || 0);
          if (yearDiff !== 0) return yearDiff;
        }

        // Prioritas 2: Buku populer (sering dipinjam / koleksi eksemplar terbanyak) di atas yang biasa / tanpa foto
        const popDiff = (bookPopularityMap[b.id] || 0) - (bookPopularityMap[a.id] || 0);
        if (popDiff !== 0) return popDiff;

        // Prioritas 3: Terbaru ditambahkan & tahun terbit terbaru
        const timeDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        if (timeDiff !== 0) return timeDiff;

        return (Number(b.tahunTerbit) || 0) - (Number(a.tahunTerbit) || 0);
      });
    return { filteredBooks: list, opacSearchScores: scores };
  }, [buku, kategori, selectedKategori, selectedDdc, filterOnlyAvailable, filterOnlyRealCovers, eksemplar, preparedSearchQuery, pengarangNameMap, penerbitNameMap, sortBy, bookPopularityMap]);

  // Unified Instant Sensitive Search across BOTH OPAC Physical Books & Virtual Reading Room E-Books
  const quickSearchCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (let i = 0; i < buku.length; i++) {
      const k = resolveBookKategoriName(buku[i], kategori).trim() || 'Umum';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (let i = 0; i < virtualEbooksForShelf.length; i++) {
      const k = (virtualEbooksForShelf[i].category || '').trim() || 'Umum';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id-ID'));
  }, [buku, kategori, virtualEbooksForShelf]);

  const quickSearchResults = useMemo(() => {
    const qTrim = searchQuery.trim();
    const hasCat = quickSearchCategory !== 'ALL';
    if ((!preparedSearchQuery || qTrim.length < 2) && !hasCat) {
      return { opac: [] as Buku[], opacTotal: 0, ebooks: [] as VirtualEbookItem[], ebookTotal: 0 };
    }
    if (searchScope === 'cekpinjam') {
      return { opac: [] as Buku[], opacTotal: 0, ebooks: [] as VirtualEbookItem[], ebookTotal: 0 };
    }
    const useQuery = Boolean(preparedSearchQuery && qTrim.length >= 2);
    const allowFuzzy = useQuery && preparedSearchQuery!.tokens.some((t) => t.length >= 4);

    // 1. OPAC physical books
    const opacScored: { item: Buku; score: number }[] = [];
    for (let i = 0; i < buku.length; i++) {
      const b = buku[i];
      const katName = resolveBookKategoriName(b, kategori);
      if (hasCat && katName.trim() !== quickSearchCategory) continue;
      if (!useQuery || !preparedSearchQuery) {
        opacScored.push({ item: b, score: 1 });
        continue;
      }
      let s = opacSearchScores.get(b.id) || 0;
      if (s === 0 && (selectedKategori !== 'ALL' || selectedDdc !== 'ALL' || filterOnlyAvailable || filterOnlyRealCovers || hasCat)) {
        const author = pengarangNameMap.get(b.pengarangId) || '';
        const publisher = penerbitNameMap.get(b.penerbitId) || '';
        s = scoreSensitiveMatch(
          preparedSearchQuery,
          `${b.judul || ''} ${b.subjudul || ''}`,
          `${author} ${publisher} ${b.isbn || ''} ${b.klasifikasiDdc || ''} ${katName} ${b.tahunTerbit || ''}`,
          allowFuzzy
        );
      }
      if (s > 0) opacScored.push({ item: b, score: s });
    }
    opacScored.sort((a, b) => b.score - a.score);

    // 2. Virtual Reading Room E-Books
    const ebookScored: { item: VirtualEbookItem; score: number }[] = [];
    for (let i = 0; i < virtualEbooksForShelf.length; i++) {
      const eb = virtualEbooksForShelf[i];
      if (hasCat && (eb.category || '').trim() !== quickSearchCategory) continue;
      if (!useQuery || !preparedSearchQuery) {
        ebookScored.push({ item: eb, score: 1 });
        continue;
      }
      const secondary = `${eb.writer || ''} ${eb.publisher || ''} ${eb.category || ''} ${eb.subject || ''} ${eb.isbn || ''} ${eb.ddc || ''} ${eb.class || ''} ${eb.level || ''} ${eb.published_year || ''}`;
      const s = scoreSensitiveMatch(preparedSearchQuery, eb.title || '', secondary, allowFuzzy);
      if (s > 0) ebookScored.push({ item: eb, score: s });
    }
    ebookScored.sort((a, b) => b.score - a.score);

    return {
      opac: opacScored.slice(0, 6).map((x) => x.item),
      opacTotal: opacScored.length,
      ebooks: ebookScored.slice(0, 6).map((x) => x.item),
      ebookTotal: ebookScored.length,
    };
  }, [preparedSearchQuery, searchQuery, searchScope, quickSearchCategory, buku, opacSearchScores, selectedKategori, selectedDdc, filterOnlyAvailable, filterOnlyRealCovers, pengarangNameMap, penerbitNameMap, kategori, virtualEbooksForShelf]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / ITEMS_PER_PAGE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredBooks.length);
  const paginatedBooks = filteredBooks.slice(startIndex, endIndex);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) return;
    const t = setTimeout(() => {
      recordBookSearch({
        query: q,
        source: 'OPAC',
        resultCount: filteredBooks.length,
        readerName: dbState.currentUser?.nama,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [searchQuery, filteredBooks.length, dbState.currentUser?.nama]);

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    const catalogElem = document.getElementById('katalog-section');
    if (catalogElem) {
      catalogElem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Handle self-service visitor check-in
  const handleVisitorCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() && !guestScanOrNis.trim()) {
      alert('Silakan masukkan nama lengkap atau scan barcode KTA.');
      return;
    }

    try {
      const rec = db.recordVisit(
        guestName.trim() || 'Siswa SMASA',
        guestType,
        guestPurpose,
        guestScanOrNis.trim() || undefined
      );
      setVisitSuccessMsg(`Selamat datang di Perpustakaan SMASA Kudus, ${rec.nama}! Presensi Anda telah tercatat.`);
      try {
        const namaSekolahAtauPerpus = dbState.settings?.namaSekolah || 'SMA Negeri 1 Kudus';
        voiceNotifier.welcomeVisitor(rec.nama, namaSekolahAtauPerpus);
      } catch {}
      setGuestScanOrNis('');
      setGuestName('');
      setTimeout(() => setVisitSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(err.message || 'Gagal melakukan presensi.');
    }
  };

  // Handle member loan lookup
  const handleCheckMemberLoans = (e: React.FormEvent) => {
    e.preventDefault();
    const query = inquiryMemberId.trim();
    if (!query) return;

    setInquirySearched(true);
    const member = anggota.find(
      (a) =>
        a.nomorAnggota.toLowerCase() === query.toLowerCase() ||
        a.nisNip === query ||
        a.id.toLowerCase() === query.toLowerCase()
    );

    if (!member) {
      setInquiryResult(null);
      return;
    }

    const activeLoans = peminjaman.filter((p) => p.anggotaId === member.id && p.status === 'AKTIF');
    const totalBorrowed = activeLoans.reduce((sum, p) => sum + p.jumlahBuku, 0);
    const hasOverdue = activeLoans.some((p) => todayStr > p.tanggalJatuhTempo);

    setInquiryResult({
      member,
      activeLoans,
      totalBorrowed,
      hasOverdue,
    });
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F5F9FF] text-slate-900 flex flex-col font-sans">
      {/* 1. ROYAL-BLUE FROSTED FLOATING TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 w-full bg-[#09327D]/92 backdrop-blur-xl text-white border-b border-white/15 shadow-[0_6px_24px_-10px_rgba(7,35,95,0.45)] pt-safe">
        <div className="portal-header-bar w-full max-w-[1600px] mx-auto pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:px-8 h-[54px] sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-5">
          {/* Zone 1: Circular School Crest + Brand Title */}
          <button
            type="button"
            onClick={() => {
              setActiveSection('beranda');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 sm:gap-3 min-w-0 shrink cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full pr-1"
          >
            {settings.webLogoUrl ? (
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white p-1 shadow-md ring-2 ring-white/25 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={settings.webLogoUrl}
                  alt="Logo Perpustakaan"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white p-1 shadow-md ring-2 ring-white/25 flex items-center justify-center shrink-0 overflow-hidden">
                <LogoPerpustakaanSmasa size="sm" variant="light" className="shrink-0" />
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <span className="block font-extrabold text-[13px] sm:text-[15px] tracking-tight text-white truncate max-w-[125px] min-[400px]:max-w-[175px] sm:max-w-[260px] lg:max-w-[230px] xl:max-w-none">
                {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-blue-200/90 whitespace-nowrap truncate max-w-[260px] lg:max-w-[230px] xl:max-w-none">
                {settings.tagline || 'Bersinergi · Berinovasi · Berprestasi'}
              </span>
            </div>
          </button>

          {/* Zone 2: Translucent Frosted Pill Navigation */}
          <nav
            aria-label="Navigasi Utama Portal"
            className="hidden lg:flex items-center gap-0.5 p-1 rounded-full bg-white/12 backdrop-blur-md border border-white/20 shadow-inner min-w-0 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              onClick={() => {
                setActiveSection('beranda');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'beranda'
                  ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                  : 'text-blue-50/90 hover:text-white hover:bg-white/12'
              }`}
            >
              Beranda
            </button>
            {isPortalMenuVisible('opac') && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'opac'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Katalog OPAC
              </button>
            )}
            {isPortalMenuVisible('ruangbaca') && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'ruangbaca'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Ruang Baca
              </button>
            )}
            {isPortalMenuVisible('karya') && (
              <button
                type="button"
                onClick={() => setActiveSection('karya')}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'karya'
                    ? 'bg-[#DB2777] text-white font-bold shadow-sm shadow-pink-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Karya
              </button>
            )}
            {isPortalMenuVisible('bukutamu') && (
              <button
                type="button"
                onClick={() => setActiveSection('bukutamu')}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'bukutamu'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Buku Tamu
              </button>
            )}
            {isPortalMenuVisible('cekpinjam') && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('cekpinjam');
                  setActiveSection('cekpinjam');
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'cekpinjam'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Cek Pinjam
              </button>
            )}
            {isPortalMenuVisible('requestbuku') && (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('requestbuku');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'requestbuku'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Request Buku
              </button>
            )}
            {isPortalMenuVisible('kritiksaran') && (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('kritiksaran');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'kritiksaran'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Kritik &amp; Saran
              </button>
            )}
            {isPortalMenuVisible('jejaring') && (
              <button
                type="button"
                onClick={() => {
                  setJejaringInitialMode('nasional');
                  setActiveSection('jejaring');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'jejaring'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Jejaring Perpus
              </button>
            )}
            {isPortalMenuVisible('info') && (
              <button
                type="button"
                onClick={() => setActiveSection('info')}
                className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'info'
                    ? 'bg-[#2563EB] text-white font-bold shadow-sm shadow-blue-950/30'
                    : 'text-blue-50/90 hover:text-white hover:bg-white/12'
                }`}
              >
                Informasi
              </button>
            )}
          </nav>

          {/* Zone 3: Vibrant Royal Blue Pill CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

            {dbState.currentUser ? (
              <>
                <button
                  type="button"
                  onClick={onGoToAdmin}
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#3B82F6] hover:to-[#2563EB] text-white rounded-full text-[11px] sm:text-xs font-bold shadow-md shadow-blue-950/30 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  title="Buka Dashboard / Layanan Mandiri"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[78px] sm:max-w-[115px]">
                    {['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(dbState.currentUser.role)
                      ? dbState.currentUser.nama.split(' ')[0]
                      : 'Dashboard'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => db.logout()}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-blue-100 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Keluar"
                  aria-label="Keluar"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onGoToLogin}
                className="inline-flex items-center gap-1.5 px-3 sm:px-5 py-2 bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#3B82F6] hover:to-[#2563EB] text-white rounded-full text-xs font-bold shadow-md shadow-blue-950/30 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                title="Masuk ke Akun Perpustakaan"
              >
                <span>Masuk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Draft Mode Ribbon (Only visible to authorized editors when unpublished) */}
        {canEditPortal && settings.publikIsPublished === false && (
          <div className="bg-amber-500 text-amber-950 text-[11px] font-bold px-3 py-1.5 flex items-center justify-center gap-2 border-t border-amber-400/80">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Mode Draft Privat — Perubahan belum ditampilkan ke pengunjung umum
            </span>
          </div>
        )}
      </header>

      {/* Themed Announcement Strip synced from Draft / Public Editor */}
      {settings.publikTampilkanRunningText !== false &&
        Boolean((settings.publikPengumumanRunning || '').trim()) &&
        (() => {
          const themeId = heroFormat.announcementTheme || 'blue';
          const stripClass =
            themeId === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : themeId === 'emerald'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : themeId === 'rose'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-[#0B3584] border-white/10 text-blue-50';
          const iconClass =
            themeId === 'amber'
              ? 'text-amber-600'
              : themeId === 'emerald'
              ? 'text-emerald-600'
              : themeId === 'rose'
              ? 'text-rose-600'
              : 'text-[#93C5FD]';
          const runningText = (settings.publikPengumumanRunning || '').trim();
          return (
            <div className={`w-full border-b px-3 sm:px-6 py-1.5 text-[11px] sm:text-xs font-medium overflow-hidden group/ticker ${stripClass}`}>
              <div className="max-w-[1600px] mx-auto flex items-center gap-2.5 min-w-0">
                <Megaphone className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
                <div
                  className="flex-1 overflow-hidden min-w-0"
                  aria-label={runningText}
                >
                  <div className="animate-marquee-seamless items-center">
                    <span className="inline-flex items-center pr-12 sm:pr-16">
                      <span>{runningText}</span>
                      <span className="ml-12 sm:ml-16 opacity-60" aria-hidden="true">•</span>
                    </span>
                    <span className="inline-flex items-center pr-12 sm:pr-16" aria-hidden="true">
                      <span>{runningText}</span>
                      <span className="ml-12 sm:ml-16 opacity-60">•</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* 2. SPLIT ROYAL-BLUE HERO (Displayed on Beranda only) */}
      {activeSection === 'beranda' && (
        <section className="relative w-full">
          {/* Full-Bleed Split Hero Backdrop */}
          {(() => {
            const rawHeroBg = (settings.publikHeroBgUrl ?? '').trim();
            const isHeroBgHidden = rawHeroBg === 'none';
            const normalizeBgUrl = (url: string) => {
              if (!url) return '';
              const driveMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([a-zA-Z0-9_-]+)/i);
              if (driveMatch?.[1]) {
                return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w1600`;
              }
              return url;
            };
            const resolvedHeroBgSrc = isHeroBgHidden
              ? ''
              : rawHeroBg === 'preset:gedung'
              ? heroPerpusSmasaImg
              : rawHeroBg
              ? normalizeBgUrl(rawHeroBg)
              : heroStudentsSmasaImg;
            const isExternalHeroBg = /^https?:\/\//i.test(resolvedHeroBgSrc);
            const heroBgPositionClass =
              settings.publikHeroBgPosition === 'tengah'
                ? 'object-center'
                : settings.publikHeroBgPosition === 'atas'
                ? 'object-top'
                : 'object-[76%_18%] sm:object-[78%_18%] lg:object-[86%_18%]';
            const heroOverlayClass =
              settings.publikHeroOverlay === 'terang'
                ? 'bg-gradient-to-r from-[#072463]/95 via-[#0D3E99]/68 to-transparent'
                : settings.publikHeroOverlay === 'gelap'
                ? 'bg-gradient-to-r from-[#072463] via-[#0A307B]/94 to-[#0D3E99]/45'
                : 'bg-gradient-to-r from-[#072463] via-[#0D3E99]/86 to-transparent';

            const heroBadgeText =
              (settings.publikHeroBadge || '').trim() ||
              `Selamat Datang di ${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}`;
            const rawHeroJudul = (settings.publikHeroJudul || '').trim();
            const isLegacyDefaultTitle =
              rawHeroJudul === 'Katalog & Layanan Perpustakaan Digital' &&
              settings.publikHeroSubjudul === undefined;
            const heroTitleLine1 = isLegacyDefaultTitle
              ? 'Literasi Unggul'
              : rawHeroJudul || 'Literasi Unggul';
            const heroSubjudulText =
              settings.publikHeroSubjudul !== undefined
                ? settings.publikHeroSubjudul.trim()
                : isLegacyDefaultTitle || !rawHeroJudul || rawHeroJudul === 'Literasi Unggul'
                ? 'untuk Masa Depan Cerah'
                : '';
            const subjudulHasUntukPrefix = /^untuk\s+/i.test(heroSubjudulText);
            const subjudulPrefix = subjudulHasUntukPrefix ? heroSubjudulText.slice(0, 6) : '';
            const subjudulHighlight = subjudulHasUntukPrefix
              ? heroSubjudulText.slice(6)
              : heroSubjudulText;

            const rawCaption =
              settings.publikHeroCaption !== undefined
                ? settings.publikHeroCaption.trim()
                : 'Langkah Kecil, Wawasan Luas';
            const captionParts = rawCaption
              ? rawCaption.includes('\n')
                ? rawCaption.split('\n').map((s) => s.trim()).filter(Boolean)
                : rawCaption.includes(',')
                ? [
                    `${rawCaption.slice(0, rawCaption.indexOf(',') + 1).trim()}`,
                    rawCaption.slice(rawCaption.indexOf(',') + 1).trim(),
                  ].filter(Boolean)
                : [rawCaption]
              : [];

            return (
          <div className="relative w-full min-h-[clamp(260px,50dvh,455px)] bg-[#092C74]">
            <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
            {/* Right-anchored Customizable Hero Photography */}
            {resolvedHeroBgSrc && (
              <img
                src={resolvedHeroBgSrc}
                alt={settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                referrerPolicy={isExternalHeroBg ? 'no-referrer' : undefined}
                className={`absolute inset-0 w-full h-full object-cover ${heroBgPositionClass}`}
              />
            )}

            {/* Measured Royal-Blue Left-to-Right Editorial Scrim for crisp WCAG AA contrast */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 ${heroOverlayClass}`}
            />
            {/* Mobile dark-blue safeguard overlay */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[#082B70]/55 lg:bg-transparent"
            />
            {/* Soft Sky-Blue Ambient Glow Accents */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -left-16 w-72 h-72 rounded-full bg-[#3B82F6]/30 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/3 left-[36%] w-40 h-40 rounded-full bg-[#60A5FA]/20 blur-2xl"
            />
            {/* Seamless Bottom Cloud Fade into #F5F9FF Page Canvas */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 sm:h-28 bg-gradient-to-t from-[#F5F9FF] via-[#F5F9FF]/50 to-transparent"
            />
            </div>

            {/* Hero Foreground Container */}
            <div className="portal-hero-inner relative z-30 w-full max-w-[1600px] mx-auto pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:px-8 pt-6 sm:pt-8 lg:pt-10 pb-20 sm:pb-24">
              <div
                className={`max-w-xl lg:max-w-[560px] space-y-3.5 sm:space-y-4 ${
                  heroFormat.align === 'center'
                    ? 'mx-auto text-center'
                    : heroFormat.align === 'right'
                    ? 'ml-auto text-right'
                    : 'text-left'
                }`}
              >
                {/* Frosted Welcome Pill */}
                {settings.publikTampilkanHeroBadge !== false && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 backdrop-blur-md border border-white/20 text-[11px] sm:text-xs font-semibold text-blue-50 shadow-xs max-w-full">
                    <GraduationCap className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
                    <span className="truncate">{heroBadgeText}</span>
                  </div>
                )}

                {/* Bold Display Headline */}
                <h1
                  className={`${
                    heroFormat.heroTitleSize === 'xlarge'
                      ? 'text-[clamp(2.1rem,4.4vw,3.5rem)]'
                      : heroFormat.heroTitleSize === 'large'
                      ? 'text-[clamp(1.95rem,3.9vw,3.15rem)]'
                      : 'text-[clamp(1.75rem,3.4vw,2.75rem)]'
                  } ${heroFormat.heroTitleBold === false ? 'font-semibold' : 'font-extrabold'} ${
                    heroFormat.heroTitleItalic ? 'italic' : ''
                  } tracking-tight text-white leading-[1.12] text-balance drop-shadow-xs`}
                >
                  {heroTitleLine1}
                  {heroSubjudulText && (
                    <>
                      <br />
                      {subjudulPrefix && <span className="text-white">{subjudulPrefix}</span>}
                      <span className="text-[#93C5FD]">{subjudulHighlight}</span>
                    </>
                  )}
                </h1>

                {/* Concise Institutional Description */}
                <p
                  className={`text-[13px] sm:text-sm text-blue-100/95 leading-relaxed max-w-lg font-medium ${
                    heroFormat.align === 'center'
                      ? 'mx-auto'
                      : heroFormat.align === 'right'
                      ? 'ml-auto'
                      : ''
                  }`}
                >
                  {settings.publikHeroDeskripsi && !/cbt\s*ugm/i.test(settings.publikHeroDeskripsi)
                    ? settings.publikHeroDeskripsi
                    : 'Di Perpustakaan SMA Negeri 1 Kudus, kami menghadirkan koleksi buku cetak, ruang baca virtual e-book, dan layanan literasi modern untuk mendukung prestasi akademik setiap siswa.'}
                </p>

                {/* Primary & Secondary Pill CTAs */}
                <div
                  className={`flex flex-wrap items-center gap-3 pt-1 ${
                    heroFormat.align === 'center'
                      ? 'justify-center'
                      : heroFormat.align === 'right'
                      ? 'justify-end'
                      : 'justify-start'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearchScope('buku');
                      setActiveSection('opac');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold shadow-lg shadow-blue-950/35 transition-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>{(settings.publikHeroCtaUtamaLabel || '').trim() || 'Jelajahi Katalog OPAC'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {settings.ruangBacaAktif !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchScope('ebook');
                        setRuangBacaInitialSource('ALL');
                        setActiveSection('ruangbaca');
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/35 text-white text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer"
                    >
                      <BookMarked className="w-4 h-4 text-[#93C5FD]" />
                      <span>{(settings.publikHeroCtaKeduaLabel || '').trim() || 'Ruang Baca Virtual'}</span>
                    </button>
                  )}
                </div>

                {/* Integrated Compact Quick-Search Bar with Instant Sensitive OPAC + E-Book Results */}
                {settings.publikHeroShowSearch !== false && (
                <div ref={heroSearchBoxRef} className="relative mt-2">
                <form
                  onSubmit={(e) => {
                    setIsQuickSearchOpen(false);
                    handleHeroSearchSubmit(e);
                  }}
                  className="bg-white/95 backdrop-blur-md rounded-2xl p-1.5 shadow-[0_12px_28px_-10px_rgba(7,35,95,0.4)] border border-white flex flex-col sm:flex-row sm:items-center gap-1.5"
                >
                  <div className="flex items-center gap-1 px-1 shrink-0">
                    {[
                      { id: 'buku' as const, label: 'OPAC' },
                      { id: 'ebook' as const, label: 'E-Book' },
                      { id: 'cekpinjam' as const, label: 'Cek Pinjam' },
                    ].map((scope) => (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => {
                          setSearchScope(scope.id);
                          setQuickSearchTab(scope.id === 'ebook' ? 'ebook' : scope.id === 'buku' ? 'all' : 'all');
                          if (scope.id === 'cekpinjam') setIsQuickSearchOpen(false);
                          else if (searchQuery.trim().length >= 2 || quickSearchCategory !== 'ALL') setIsQuickSearchOpen(true);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                          searchScope === scope.id
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {scope.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 flex-1 px-2 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      ref={heroSearchInputRef}
                      type="text"
                      value={searchQuery}
                      onFocus={() => {
                        if (searchScope !== 'cekpinjam' && (searchQuery.trim().length >= 2 || quickSearchCategory !== 'ALL')) {
                          setIsQuickSearchOpen(true);
                        }
                      }}
                      onChange={(e) => handleSearchChange(e.target.value, true)}
                      placeholder={
                        searchScope === 'cekpinjam'
                          ? 'Masukkan NIS, NIP, atau Nama anggota...'
                          : searchScope === 'ebook'
                          ? 'Cari sensitif e-book, penulis, mapel, tahun...'
                          : 'Cari cepat katalog OPAC & e-book sekaligus...'
                      }
                      className="w-full py-1 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-transparent focus:outline-none font-medium"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          handleSearchChange('', true);
                          if (quickSearchCategory === 'ALL') setIsQuickSearchOpen(false);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                        title="Hapus kata kunci"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {searchScope !== 'cekpinjam' && (
                      <select
                        aria-label="Pilih kategori buku untuk pencarian cepat"
                        value={quickSearchCategory}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuickSearchCategory(val);
                          if (val !== 'ALL' || searchQuery.trim().length >= 2) {
                            setIsQuickSearchOpen(true);
                          } else {
                            setIsQuickSearchOpen(false);
                          }
                        }}
                        className="hidden md:block px-2 py-1.5 bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200/80 rounded-xl text-[11px] font-semibold text-slate-700 max-w-[165px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 shrink-0 cursor-pointer"
                      >
                        <option value="ALL">Semua Kategori</option>
                        {quickSearchCategoryOptions.map((opt) => (
                          <option key={opt.name} value={opt.name}>
                            {opt.name} ({opt.count.toLocaleString('id-ID')})
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl bg-[#0B3584] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {searchScope === 'cekpinjam' ? 'Cek' : 'Cari'}
                    </button>
                  </div>
                </form>

                {/* Instant Floating Sensitive Search Dropdown (OPAC + E-Book) */}
                {isQuickSearchOpen && searchScope !== 'cekpinjam' && (searchQuery.trim().length >= 2 || quickSearchCategory !== 'ALL') && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-left">
                    {/* Filter Header */}
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {[
                          { id: 'all' as const, label: `Semua (${(quickSearchResults.opacTotal + quickSearchResults.ebookTotal).toLocaleString('id-ID')})` },
                          { id: 'opac' as const, label: `OPAC (${quickSearchResults.opacTotal.toLocaleString('id-ID')})` },
                          { id: 'ebook' as const, label: `E-Book (${quickSearchResults.ebookTotal.toLocaleString('id-ID')})` },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setQuickSearchTab(tab.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                              quickSearchTab === tab.id
                                ? 'bg-[#0B3584] text-white'
                                : 'text-slate-600 hover:bg-slate-200/70'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <select
                        aria-label="Filter kategori pada pencarian cepat"
                        value={quickSearchCategory}
                        onChange={(e) => setQuickSearchCategory(e.target.value)}
                        className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 max-w-[220px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                      >
                        <option value="ALL">Semua Kategori</option>
                        {quickSearchCategoryOptions.map((opt) => (
                          <option key={opt.name} value={opt.name}>
                            {opt.name} ({opt.count.toLocaleString('id-ID')})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Results List */}
                    <div className="max-h-[56vh] overflow-y-auto divide-y divide-slate-100">
                      {quickSearchResults.opacTotal === 0 && quickSearchResults.ebookTotal === 0 ? (
                        <div className="p-5 text-center text-xs text-slate-500">
                          {searchQuery.trim()
                            ? <>Tidak ada hasil untuk "<strong className="text-slate-700">{searchQuery}</strong>"{quickSearchCategory !== 'ALL' ? <> pada kategori <strong className="text-slate-700">{quickSearchCategory}</strong></> : ''} di Katalog OPAC maupun E-Book.</>
                            : <>Tidak ada koleksi pada kategori <strong className="text-slate-700">{quickSearchCategory}</strong>.</>}
                        </div>
                      ) : (
                        <>
                          {(quickSearchTab === 'all' || quickSearchTab === 'opac') && quickSearchResults.opac.length > 0 && (
                            <div className="p-2">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-blue-700 flex items-center justify-between">
                                <span>Katalog OPAC (Buku Fisik)</span>
                                <span className="font-mono">{quickSearchResults.opacTotal}</span>
                              </div>
                              <div className="space-y-0.5">
                                {quickSearchResults.opac.map((b) => {
                                  const author = pengarangNameMap.get(b.pengarangId) || 'Penulis';
                                  const avail = eksemplar.filter((e) => e.bukuId === b.id && e.status === 'TERSEDIA').length;
                                  return (
                                    <button
                                      key={b.id}
                                      type="button"
                                      onClick={() => {
                                        setIsQuickSearchOpen(false);
                                        setDetailBuku(b);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-blue-50 text-left transition-colors cursor-pointer"
                                    >
                                      <div className="w-8 h-10 rounded-md overflow-hidden bg-slate-100 shrink-0 ring-1 ring-slate-200">
                                        <BookCover
                                          coverUrl={b.coverUrl}
                                          isbn={b.isbn}
                                          title={b.judul}
                                          author={author}
                                          category={resolveBookKategoriName(b, kategori)}
                                          size="sm"
                                          className="!w-full !h-full"
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-bold text-slate-900 truncate">{b.judul}</div>
                                        <div className="text-[11px] text-slate-500 truncate">
                                          {author} · DDC {b.klasifikasiDdc || '-'} · {b.tahunTerbit || '-'}
                                        </div>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                          avail > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                                        }`}
                                      >
                                        {avail > 0 ? `${avail} Ada` : 'Dipinjam'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {(quickSearchTab === 'all' || quickSearchTab === 'ebook') && quickSearchResults.ebooks.length > 0 && (
                            <div className="p-2">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
                                <span>E-Book Ruang Baca Virtual</span>
                                <span className="font-mono">{quickSearchResults.ebookTotal.toLocaleString('id-ID')}</span>
                              </div>
                              <div className="space-y-0.5">
                                {quickSearchResults.ebooks.map((eb) => (
                                  <button
                                    key={eb.id}
                                    type="button"
                                    onClick={() => {
                                      setIsQuickSearchOpen(false);
                                      setSelectedVirtualEbook(eb);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-emerald-50 text-left transition-colors cursor-pointer"
                                  >
                                    <div className="w-8 h-10 rounded-md overflow-hidden bg-slate-100 shrink-0 ring-1 ring-slate-200 flex items-center justify-center">
                                      <BookCover
                                        coverUrl={eb.image}
                                        title={eb.title}
                                        author={eb.writer}
                                        category={eb.category || eb.subject}
                                        size="sm"
                                        className="!w-full !h-full"
                                      />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-bold text-slate-900 truncate">{eb.title}</div>
                                      <div className="text-[11px] text-slate-500 truncate">
                                        {eb.writer || '-'} · {eb.category || eb.subject || 'E-Book'}
                                      </div>
                                    </div>
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                        canReadVirtualEbook
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}
                                    >
                                      {!canReadVirtualEbook && <Lock className="w-2.5 h-2.5" />}
                                      <span>{canReadVirtualEbook ? 'Baca' : 'Login'}</span>
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Footer Quick Jump Buttons */}
                    <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setIsQuickSearchOpen(false);
                          setSearchScope('buku');
                          setActiveSection('opac');
                          document.getElementById('main-portal-content')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1.5 font-bold text-[#0B3584] hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Semua di OPAC ({quickSearchResults.opacTotal.toLocaleString('id-ID')})</span>
                      </button>
                      {settings.ruangBacaAktif !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsQuickSearchOpen(false);
                            setSearchScope('ebook');
                            setRuangBacaInitialSource('ALL');
                            setActiveSection('ruangbaca');
                            document.getElementById('main-portal-content')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <BookMarked className="w-3.5 h-3.5" />
                          <span>Semua di Ruang Baca E-Book ({quickSearchResults.ebookTotal.toLocaleString('id-ID')})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
                </div>
                )}
              </div>
            </div>

            {/* Right-Side Editorial Accent Caption (Desktop XL) */}
            {captionParts.length > 0 && (
              <div
                aria-hidden="true"
                className="hidden xl:flex flex-col items-end absolute right-8 bottom-24 z-10 pointer-events-none select-none text-white drop-shadow-[0_2px_10px_rgba(7,35,95,0.65)]"
              >
                {captionParts.map((line, i) => (
                  <span
                    key={i}
                    className={
                      i === 0
                        ? 'text-lg font-bold italic tracking-wide leading-snug'
                        : 'text-xl font-extrabold italic tracking-wide leading-snug'
                    }
                  >
                    {line}
                  </span>
                ))}
                <svg className="w-28 h-3 mt-0.5 text-white/90" viewBox="0 0 120 12" fill="none">
                  <path
                    d="M4 9C36 2 84 2 116 7"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            )}
          </div>
            );
          })()}

          {/* OVERLAPPING FROSTED-GLASS FEATURE CARDS */}
          {visibleHeroCardIds.length > 0 && (
          <div className="w-full max-w-[1600px] mx-auto px-3.5 sm:px-6 lg:px-8 -mt-11 sm:-mt-14 relative z-20">
            <div
              aria-label="Ringkasan Layanan dan Statistik Perpustakaan"
              className={`grid ${heroGridColsClass} gap-2.5 sm:gap-3.5`}
            >
              {/* Card 1: Katalog OPAC */}
              {isHeroCardVisible('opac') && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                }}
                className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(37,99,235,0.26)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#EEF5FF] ring-2 ring-white shadow-md shadow-blue-600/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                  <img
                    src={pixarOpacIcon}
                    alt="Ikon 3D Katalog OPAC"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 pr-4">
                  <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#1D4ED8] transition-colors leading-snug">
                    Katalog OPAC
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                    {(buku.length + virtualEbooksForShelf.length).toLocaleString('id-ID')} judul &amp; {eksemplar.length.toLocaleString('id-ID')} eksemplar koleksi.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2563EB] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
              </button>
              )}

              {/* Card 2: Ruang Baca Virtual */}
              {isHeroCardVisible('ruangbaca') && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                }}
                className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(16,185,129,0.24)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#ECFDF5] ring-2 ring-white shadow-md shadow-emerald-600/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                  <img
                    src={pixarRuangBacaIcon}
                    alt="Ikon 3D Ruang Baca Virtual"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 pr-4">
                  <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#047857] transition-colors leading-snug">
                    Ruang Baca Virtual
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                    {virtualEbooksForShelf.length.toLocaleString('id-ID')} e-book digital resmi siap baca online.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#059669] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
              </button>
              )}

              {/* Card 3: Anggota & Sirkulasi */}
              {isHeroCardVisible('anggota') && (
              <button
                type="button"
                onClick={() => setActiveSection('cekpinjam')}
                className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(245,158,11,0.24)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#FFF6E0] ring-2 ring-white shadow-md shadow-amber-500/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                  <img
                    src={pixarAnggotaAktifIcon}
                    alt="Ikon 3D Anggota Aktif"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 pr-4">
                  <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#B45309] transition-colors leading-snug">
                    Anggota Aktif
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                    {anggota.length.toLocaleString('id-ID')} siswa, guru &amp; tendik terlayani mandiri.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D97706] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
              </button>
              )}

              {/* Card 4: Buku Tamu */}
              {isHeroCardVisible('bukutamu') && (
              <button
                type="button"
                onClick={() => setActiveSection('bukutamu')}
                className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(124,58,237,0.24)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#EDE9FE] ring-2 ring-white shadow-md shadow-violet-600/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                  <img
                    src={pixarBukuTamuIcon}
                    alt="Ikon 3D Buku Tamu"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 pr-4">
                  <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#6D28D9] transition-colors leading-snug">
                    Buku Tamu
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                    {kunjungan.length.toLocaleString('id-ID')} kunjungan tercatat di ekosistem literasi.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7C3AED] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
              </button>
              )}

              {/* Card 5: Jejaring Perpus */}
              {isHeroCardVisible('jejaring') && (
              <button
                type="button"
                onClick={() => {
                  setJejaringInitialMode('nasional');
                  setActiveSection('jejaring');
                }}
                className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(2,132,199,0.26)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#E0F2FE] ring-2 ring-white shadow-md shadow-sky-500/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                  <img
                    src={pixarJejaringPerpusIcon}
                    alt="Ikon 3D Jejaring Perpustakaan Nasional, Dunia, dan Jurnal"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 pr-4">
                  <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#0369A1] transition-colors leading-snug">
                    Jejaring Perpus
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                    {TOTAL_EXTERNAL_LIBRARY_PORTALS.toLocaleString('id-ID')}{' '}
                    portal perpus nasional, dunia &amp; jurnal ilmiah.
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0284C7] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
              </button>
              )}

              {/* Card 6: Karya Siswa & Guru */}
              {isHeroCardVisible('karya') && (() => {
                const isRegisteredForKarya = Boolean(
                  dbState.currentUser && dbState.currentUser.role !== 'TAMU'
                );
                const loadedKaryaList = Array.isArray(settings.karyaSiswaGuru)
                  ? settings.karyaSiswaGuru
                  : [];
                const livePublishedKaryaCount = loadedKaryaList.filter(
                  (item) => item.status === 'TERBIT'
                ).length;
                const publishedKaryaCount =
                  loadedKaryaList.length > 0
                    ? livePublishedKaryaCount
                    : typeof settings.karyaPublishedCount === 'number'
                    ? settings.karyaPublishedCount
                    : 0;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('karya');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(15,42,86,0.28)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
                  >
                    <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#DFF2FE] ring-2 ring-white shadow-md shadow-blue-900/15 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                      <img
                        src={pixarKaryaIcon}
                        alt="Karya Siswa & Guru"
                        className="w-full h-full object-cover"
                      />
                      {!isRegisteredForKarya && (
                        <span
                          className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-slate-950/75 text-white flex items-center justify-center"
                          title="Khusus anggota terdaftar"
                        >
                          <Lock className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 pr-4">
                      <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#0F2A56] transition-colors leading-snug">
                        Karya Siswa &amp; Guru
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                        {publishedKaryaCount > 0
                          ? `${publishedKaryaCount.toLocaleString('id-ID')} karya · khusus anggota terdaftar.`
                          : 'Khusus anggota terdaftar · buku & video.'}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-700 absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                  </button>
                );
              })()}

              {/* Card 7: Cek Pinjam */}
              {isHeroCardVisible('cekpinjam') && (() => {
                const activeLoansCount = peminjaman.filter((p) => p.status === 'AKTIF').length;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchScope('cekpinjam');
                      setActiveSection('cekpinjam');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(6,182,212,0.26)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
                  >
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#ECFEFF] ring-2 ring-white shadow-md shadow-cyan-500/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                      <img
                        src={pixarCekPinjamIcon}
                        alt="Ikon 3D Cek Pinjam"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 pr-4">
                      <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#0E7490] transition-colors leading-snug">
                        Cek Pinjam
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                        {activeLoansCount > 0
                          ? `${activeLoansCount.toLocaleString('id-ID')} pinjaman aktif · cek jatuh tempo.`
                          : 'Cek status pinjaman & jatuh tempo.'}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0891B2] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                  </button>
                );
              })()}

              {/* Card 8: Request Buku */}
              {isHeroCardVisible('requestbuku') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('requestbuku');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(249,115,22,0.26)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#FFF7ED] ring-2 ring-white shadow-md shadow-orange-500/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                    <img
                      src={pixarRequestBukuIcon}
                      alt="Ikon 3D Request Buku"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 pr-4">
                    <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#C2410C] transition-colors leading-snug">
                      Request Buku
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                      {requestBuku.length > 0
                        ? `${requestBuku.length.toLocaleString('id-ID')} usulan buku baru tercatat.`
                        : 'Usulkan judul buku baru.'}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EA580C] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                </button>
              )}

              {/* Card: Rating, Kritik & Saran */}
              {isHeroCardVisible('kritiksaran') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('kritiksaran');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(245,158,11,0.28)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#FFF8EB] ring-2 ring-white shadow-md shadow-amber-500/20 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                    <img
                      src={pixarKritikSaranIcon}
                      alt="Ikon 3D Kritik dan Saran"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 pr-4">
                    <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-amber-700 transition-colors leading-snug">
                      Kritik &amp; Saran
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug tabular-nums">
                      {feedbackLayanan.length > 0
                        ? `★ ${(
                            feedbackLayanan.reduce((acc, f) => acc + (Number(f.rating) || 0), 0) /
                            feedbackLayanan.length
                          ).toFixed(1)} dari ${feedbackLayanan.length.toLocaleString('id-ID')} ulasan.`
                        : 'Beri rating, kritik & saran.'}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                </button>
              )}

              {/* Card 9: Informasi */}
              {isHeroCardVisible('info') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('info');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_14px_34px_-12px_rgba(14,52,126,0.18)] hover:shadow-[0_18px_36px_-10px_rgba(99,102,241,0.26)] hover:-translate-y-1 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-3.5 text-left relative cursor-pointer group"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-[#EEF2FF] ring-2 ring-white shadow-md shadow-indigo-500/15 shrink-0 group-hover:scale-105 group-hover:shadow-lg transition-transform duration-200">
                    <img
                      src={pixarInfoAturanIcon}
                      alt="Ikon 3D Informasi dan Tata Tertib"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 pr-4">
                    <div className="text-[13px] sm:text-sm font-extrabold text-slate-900 group-hover:text-[#4338CA] transition-colors leading-snug">
                      Informasi
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug line-clamp-2">
                      {settings.publikJamLayanan || 'Jam buka, aturan & kontak.'}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#4F46E5] absolute bottom-3 right-3 sm:bottom-3.5 sm:right-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                </button>
              )}
            </div>
          </div>
          )}
        </section>
      )}

      {/* 3. TABLET SECTION TABS (Phones use thumb-zone bottom bar + sheet for cleaner screen) */}
      <div className="hidden sm:block xl:hidden mt-3.5 pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 snap-x overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-xs font-semibold text-slate-600">
          {([
            { id: 'beranda' as const, label: 'Beranda' },
            { id: 'opac' as const, label: 'Katalog OPAC' },
            { id: 'ruangbaca' as const, label: 'Ruang Baca' },
            { id: 'karya' as const, label: 'Karya Siswa & Guru' },
            { id: 'bukutamu' as const, label: 'Buku Tamu' },
            { id: 'cekpinjam' as const, label: 'Cek Pinjam' },
            { id: 'requestbuku' as const, label: 'Request Buku' },
            { id: 'kritiksaran' as const, label: 'Kritik & Saran' },
            { id: 'jejaring' as const, label: 'Jejaring Perpus' },
            { id: 'info' as const, label: 'Informasi' },
          ] as const).filter((tab) => isPortalMenuVisible(tab.id)).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`min-h-[38px] px-3.5 py-2 rounded-full whitespace-nowrap shrink-0 snap-start transition-all cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-[#2563EB] text-white font-bold shadow-xs'
                  : 'bg-white border border-slate-200/90 text-slate-600 hover:bg-blue-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. MAIN CONTENT AREA */}
      <main id="main-portal-content" className="mobile-nav-bottom-pad w-full max-w-[1600px] mx-auto pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:px-8 pt-4 sm:pt-7 pb-24 xl:pb-12 flex-1 min-w-0 overflow-x-clip">
        <div key={activeSection} className={sectionTransitionClass}>
        {/* ============================================================ */}
        {/* SECTION: BERANDA (HALAMAN UTAMA)                             */}
        {/* ============================================================ */}
        {activeSection === 'beranda' && (
          <div className="space-y-6 sm:space-y-7">
            {/* A. TENTANG PERPUSTAKAAN (3-Column Split: Photo + Editorial About + 4 Stat Rows) */}
            <section
              aria-labelledby="tentang-perpustakaan-heading"
              className="bg-white/85 backdrop-blur-sm rounded-3xl border border-white shadow-[0_10px_32px_-14px_rgba(14,52,126,0.12)] p-5 sm:p-7 lg:p-8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                {/* Left: Rounded Architectural Library Photo with Location Overlay */}
                <div className="lg:col-span-4">
                  <div className="relative rounded-2xl overflow-hidden shadow-md aspect-[16/10] lg:aspect-[4/3] w-full bg-slate-200">
                    <img
                      src={(settings.publikAboutImgUrl || '').trim() || heroPerpusSmasaImg}
                      alt="Gedung dan Ruang Baca Perpustakaan SMA Negeri 1 Kudus"
                      referrerPolicy={/^https?:\/\//i.test((settings.publikAboutImgUrl || '').trim()) ? 'no-referrer' : undefined}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-md text-white text-xs font-semibold shadow-sm">
                      <MapPin className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
                      <span>Kudus, Jawa Tengah</span>
                    </div>
                  </div>
                </div>

                {/* Center: Eyebrow, Bold 2-Line Heading, Description & Blue Pill CTA */}
                <div
                  className={`lg:col-span-5 space-y-3.5 ${
                    heroFormat.aboutAlign === 'center' ? 'text-center flex flex-col items-center' : ''
                  }`}
                >
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
                    {(settings.publikAboutEyebrow || '').trim() || 'Tentang Perpustakaan'}
                  </div>
                  <h2
                    id="tentang-perpustakaan-heading"
                    className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-[1.18] text-balance"
                  >
                    {(settings.publikAboutJudul || '').trim() || 'Membangun Karakter'}
                    <br />
                    <span className="text-[#2563EB]">
                      {(settings.publikAboutSubjudul || '').trim() || 'Melalui Literasi'}
                    </span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {(settings.publikAboutDeskripsi || '').trim() ||
                      `${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} berkomitmen menyediakan akses pengetahuan berkualitas dengan fokus pada prestasi akademik, pembentukan karakter, dan budaya literasi digital bagi seluruh siswa, guru, serta tenaga kependidikan.`}
                  </p>
                  <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2 rounded-xl bg-emerald-50/90 border border-emerald-200/80 text-[11px] sm:text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Nomor Pokok Perpustakaan (NPP):</span>
                    </span>
                    <span className="font-mono font-extrabold tracking-wide text-emerald-800">
                      {settings.npp || '3319021E2000006'}
                    </span>
                    <span className="text-slate-300 hidden sm:inline">|</span>
                    <span className="text-slate-600 font-medium">
                      NPSN: <span className="font-mono font-bold text-slate-800">{settings.npsn || '20317540'}</span>
                    </span>
                  </div>
                  <div
                    className={`flex flex-wrap items-center gap-3 pt-1 ${
                      heroFormat.aboutAlign === 'center' ? 'justify-center' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveSection('info')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-md shadow-blue-600/25 transition-all hover:-translate-y-0.5 cursor-pointer"
                    >
                      <span>Selengkapnya</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {!dbState.currentUser && (
                      <button
                        type="button"
                        onClick={() => setIsDaftarModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EEF5FF] hover:bg-[#E0ECFF] text-[#1D4ED8] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Daftar Mandiri</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Right: 5 Vertical Metric Rows with Pixar 3D Icon Tiles */}
                <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-3 sm:gap-3.5">
                  <div className="flex items-center gap-3.5 group">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-[#EEF5FF] ring-2 ring-white shadow-sm shadow-blue-500/15 shrink-0 group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={pixarOpacIcon}
                        alt="Ikon 3D Judul Buku Cetak"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                        {buku.length.toLocaleString('id-ID')}+
                      </div>
                      <div className="text-xs text-slate-500 font-medium truncate">Judul Buku Cetak</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 group">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-[#ECFDF5] ring-2 ring-white shadow-sm shadow-emerald-500/15 shrink-0 group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={pixarRuangBacaIcon}
                        alt="Ikon 3D E-Book Digital"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                        {virtualEbooksForShelf.length.toLocaleString('id-ID')}+
                      </div>
                      <div className="text-xs text-slate-500 font-medium truncate">E-Book Digital</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 group">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-[#FFF6E0] ring-2 ring-white shadow-sm shadow-amber-500/15 shrink-0 group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={pixarAnggotaAktifIcon}
                        alt="Ikon 3D Anggota Terdaftar"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                        {anggota.length.toLocaleString('id-ID')}+
                      </div>
                      <div className="text-xs text-slate-500 font-medium truncate">Anggota Terdaftar</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setJejaringInitialMode('nasional');
                      setActiveSection('jejaring');
                    }}
                    className="flex items-center gap-3.5 text-left group cursor-pointer rounded-xl transition-colors"
                  >
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-[#E0F2FE] ring-2 ring-white shadow-sm shadow-sky-500/15 shrink-0 group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={pixarJejaringPerpusIcon}
                        alt="Ikon 3D Jejaring Perpustakaan dan Jurnal"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-extrabold text-slate-900 group-hover:text-[#0369A1] transition-colors tabular-nums leading-tight">
                        {TOTAL_EXTERNAL_LIBRARY_PORTALS.toLocaleString('id-ID')}+
                      </div>
                      <div className="text-xs text-slate-500 font-medium truncate">
                        Jejaring Perpus &amp; Jurnal
                      </div>
                    </div>
                  </button>

                  <div className="col-span-2 lg:col-span-1 flex items-center gap-3.5 group">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl overflow-hidden bg-[#F5F3FF] ring-2 ring-white shadow-sm shadow-violet-500/15 shrink-0 group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={pixarLayananDigitalIcon}
                        alt="Ikon 3D Layanan Gratis dan Digital"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                        100%
                      </div>
                      <div className="text-xs text-slate-500 font-medium truncate">Layanan Gratis &amp; Digital</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* B. TWO-COLUMN SPLIT: JELAJAHI LAYANAN & KOLEKSI (LEFT) + PENGUMUMAN TERBARU (RIGHT) */}
            <section aria-label="Program Literasi dan Pengumuman Terbaru" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 7 Cols: Explore Our Programs / Layanan & Koleksi (Balanced Pixar 3D Icon Tiles) */}
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
                      Layanan &amp; Program Literasi
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                      Jelajahi <span className="text-[#2563EB]">Koleksi &amp; Layanan</span>
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKategori('ALL');
                      setSearchScope('buku');
                      setActiveSection('opac');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Lihat Semua Katalog</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKategori('ALL');
                      setSearchScope('buku');
                      setActiveSection('opac');
                    }}
                    className="bg-[#EEF5FF] hover:bg-[#E2EEFF] border border-blue-200/70 hover:border-blue-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarOpacIcon}
                        alt="Ikon 3D Katalog OPAC"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#1D4ED8] transition-colors leading-tight">
                        Katalog OPAC
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        Koleksi buku fisik
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchScope('ebook');
                      setRuangBacaInitialSource('ALL');
                      setActiveSection('ruangbaca');
                    }}
                    className="bg-[#ECFDF5] hover:bg-[#DCFCE7] border border-emerald-200/70 hover:border-emerald-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarRuangBacaIcon}
                        alt="Ikon 3D Ruang Baca Virtual"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#047857] transition-colors leading-tight">
                        Ruang Baca
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        E-book virtual resmi
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('bukutamu')}
                    className="bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-violet-200/70 hover:border-violet-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarBukuTamuIcon}
                        alt="Ikon 3D Buku Tamu"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#6D28D9] transition-colors leading-tight">
                        Buku Tamu
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        Presensi kunjungan
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('cekpinjam')}
                    className="bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-amber-200/70 hover:border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarCekPinjamIcon}
                        alt="Ikon 3D Cek Pinjaman"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#B45309] transition-colors leading-tight">
                        Cek Pinjaman
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        Status sirkulasi aktif
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('requestbuku')}
                    className="bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-rose-200/70 hover:border-rose-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarRequestBukuIcon}
                        alt="Ikon 3D Request Buku"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#BE123C] transition-colors leading-tight">
                        Request Buku
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        Usulan pengadaan
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('info')}
                    className="bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-sky-200/70 hover:border-sky-300 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 min-h-[148px] sm:min-h-[164px] shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer group"
                  >
                    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                      <img
                        src={pixarInfoAturanIcon}
                        alt="Ikon 3D Info & Aturan"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#0369A1] transition-colors leading-tight">
                        Info &amp; Aturan
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                        Jadwal &amp; tata tertib
                      </div>
                    </div>
                  </button>

                  {(isPortalMenuVisible('kritiksaran') || isHeroCardVisible('kritiksaran')) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('kritiksaran');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="col-span-2 sm:col-span-3 bg-[#FFF8EB] hover:bg-[#FEF0D2] border border-amber-200/80 hover:border-amber-300 rounded-2xl p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-4 text-left shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-white shadow-sm ring-2 ring-white/95 shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all duration-300">
                          <img
                            src={pixarKritikSaranIcon}
                            alt="Ikon 3D Kritik & Saran"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-amber-700 transition-colors leading-tight">
                            Kritik &amp; Saran
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-600 leading-snug">
                            {feedbackLayanan.length > 0
                              ? `★ ${(
                                  feedbackLayanan.reduce((acc, f) => acc + (Number(f.rating) || 0), 0) /
                                  feedbackLayanan.length
                                ).toFixed(1)} dari ${feedbackLayanan.length.toLocaleString('id-ID')} ulasan pemustaka • Beri rating & masukan layanan`
                              : 'Beri rating pelayanan, kritik & saran untuk peningkatan perpustakaan'}
                          </div>
                        </div>
                      </div>
                      <div className="w-9 h-9 rounded-full bg-white/90 group-hover:bg-amber-500 text-amber-600 group-hover:text-white border border-amber-200/80 group-hover:border-amber-500 flex items-center justify-center shrink-0 transition-all duration-200 shadow-2xs">
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {/* Right 5 Cols: Latest Notice / Pengumuman Terbaru */}
              <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Megaphone className="w-5 h-5 text-[#2563EB] shrink-0" />
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                        Pengumuman Terbaru
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection('info')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Lihat Semua</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Notice Cards */}
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveSection('info')}
                      className="w-full text-left bg-[#F6FAFF] hover:bg-[#EDF5FF] border border-blue-100/90 rounded-2xl p-3.5 transition-colors relative cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold text-[#2563EB]">Info Layanan</span>
                        <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                          {settings.publikJamLayanan || 'Senin - Jumat'}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 pr-6 leading-snug group-hover:text-[#1D4ED8] transition-colors">
                        Layanan Sirkulasi &amp; Perpustakaan Digital Aktif
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 pr-6">
                        {settings.publikPengumumanRunning ||
                          `Buka ${settings.publikJamLayananDetail || '07.00 - 16.00 WIB'}. Maksimal peminjaman ${settings.maksimalBukuPinjam || 3} buku selama ${settings.lamaPeminjamanHari || 7} hari.`}
                      </p>
                      <ArrowRight className="w-4 h-4 text-[#2563EB] absolute bottom-3.5 right-3.5 opacity-75 group-hover:translate-x-0.5 transition-transform" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSearchScope('ebook');
                        setRuangBacaInitialSource('ALL');
                        setActiveSection('ruangbaca');
                      }}
                      className="w-full text-left bg-[#F8FAFC] hover:bg-[#EEF5FF] border border-slate-200/75 rounded-2xl p-3.5 transition-colors relative cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold text-[#059669]">Koleksi Digital</span>
                        <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                          {virtualEbooksForShelf.length.toLocaleString('id-ID')} E-Book
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 pr-6 leading-snug group-hover:text-[#1D4ED8] transition-colors">
                        Ruang Baca Virtual E-Book Resmi Kemendikbud
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-1 pr-6">
                        Akses buku pelajaran SMA &amp; bacaan literasi secara gratis langsung dari perangkat Anda.
                      </p>
                      <ArrowRight className="w-4 h-4 text-[#2563EB] absolute bottom-3.5 right-3.5 opacity-75 group-hover:translate-x-0.5 transition-transform" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSection('requestbuku')}
                      className="w-full text-left bg-[#F8FAFC] hover:bg-[#EEF5FF] border border-slate-200/75 rounded-2xl p-3.5 transition-colors relative cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold text-[#D97706]">Pengadaan</span>
                        <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                          {requestBuku.length > 0 ? `${requestBuku.length} Usulan` : 'Terbuka'}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 pr-6 leading-snug group-hover:text-[#1D4ED8] transition-colors">
                        Usulkan Judul Buku Referensi Baru
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-1 pr-6">
                        Kirim rekomendasi buku pelajaran, OSN/UTBK, atau fiksi untuk koleksi perpustakaan.
                      </p>
                      <ArrowRight className="w-4 h-4 text-[#2563EB] absolute bottom-3.5 right-3.5 opacity-75 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* C. KOLEKSI TERBARU (Sorotan Pustaka — Karusel 60 Terbaru + Grid Semua Koleksi) */}
            <section
              aria-labelledby="koleksi-terbaru-heading"
              className="bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
                    Sorotan Pustaka
                  </div>
                  <h2 id="koleksi-terbaru-heading" className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>Koleksi <span className="text-[#2563EB]">Terbaru</span></span>
                    <span className="text-xs font-bold text-[#2563EB] bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-full tabular-nums">
                      {activeAllLatestList.length.toLocaleString('id-ID')} judul
                    </span>
                  </h2>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {/* Interactive Segmented Filter */}
                  <div className="inline-flex items-center gap-1 p-1 bg-[#F1F6FF] border border-blue-100 rounded-full">
                    {[
                      { id: 'semua' as const, label: 'Semua' },
                      { id: 'fisik' as const, label: 'Buku Fisik' },
                      { id: 'ebook' as const, label: 'E-Book Virtual' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setLatestTab(t.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          latestTab === t.id
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Dropdown Cepat Pilih Kategori (otomatis membuka tampilan grid saat dipilih) */}
                  <select
                    aria-label="Pilih kategori Koleksi Terbaru"
                    value={latestCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLatestCategory(val);
                      if (val !== 'ALL' && !latestShowAll) setLatestShowAll(true);
                      setLatestPage(1);
                    }}
                    className="h-8 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 max-w-[220px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                  >
                    <option value="ALL">Semua Kategori ({latestCategoryOptions.length})</option>
                    {latestCategoryOptions.map((opt) => (
                      <option key={opt.name} value={opt.name}>
                        {opt.name} ({opt.count.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>

                  {/* Toggle Semua Koleksi (Grid Lengkap) / Mode Karusel */}
                  <button
                    type="button"
                    onClick={() => {
                      setLatestShowAll((prev) => !prev);
                      setLatestPage(1);
                    }}
                    className={`h-8 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      latestShowAll
                        ? 'bg-[#2563EB] border-[#2563EB] text-white hover:bg-[#1D4ED8]'
                        : 'bg-blue-50 border-blue-200 text-[#1D4ED8] hover:bg-blue-100'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>{latestShowAll ? 'Tutup Semua (Karusel)' : `Lihat Semua (${activeAllLatestList.length.toLocaleString('id-ID')})`}</span>
                  </button>

                  {/* Horizontal Scroll & Auto-Play Controls (hanya tampil saat mode karusel) */}
                  {!latestShowAll && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsLatestAutoPlay((prev) => !prev)}
                        className={`h-8 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isLatestAutoPlay
                            ? 'bg-white border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-700'
                            : 'bg-[#2563EB] border-[#2563EB] text-white hover:bg-[#1D4ED8]'
                        }`}
                        aria-label={isLatestAutoPlay ? 'Jeda geser otomatis' : 'Putar geser otomatis'}
                        title={isLatestAutoPlay ? 'Jeda geser otomatis' : 'Jalankan geser otomatis'}
                      >
                        {isLatestAutoPlay ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Putar</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleScrollLatestShelf('left')}
                        className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-600 items-center justify-center transition-colors cursor-pointer"
                        aria-label="Geser ke kiri"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleScrollLatestShelf('right')}
                        className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-600 items-center justify-center transition-colors cursor-pointer"
                        aria-label="Geser ke kanan"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {!latestShowAll ? (
                <div
                  key={latestTab}
                  ref={latestShelfRef}
                  onMouseEnter={() => setIsLatestShelfPaused(true)}
                  onMouseLeave={() => setIsLatestShelfPaused(false)}
                  onTouchStart={() => setIsLatestShelfPaused(true)}
                  onTouchEnd={() => setIsLatestShelfPaused(false)}
                  onFocus={() => setIsLatestShelfPaused(true)}
                  onBlur={() => setIsLatestShelfPaused(false)}
                  className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden catalog-enter-fade"
                >
                  {renderedLatestShowcaseItems.map((item, idx) => (
                    <button
                      key={`${item.kind}-${item.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (item.kind === 'fisik') {
                          setDetailBuku(item.book);
                        } else {
                          setSelectedVirtualEbook(item.ebook);
                        }
                      }}
                      className="w-[146px] sm:w-[162px] lg:w-[172px] shrink-0 bg-[#F9FBFF] hover:bg-white rounded-2xl border border-slate-200/75 p-2.5 shadow-2xs hover:shadow-lg hover:-translate-y-1 hover:border-blue-300 transition-all text-left flex flex-col cursor-pointer group"
                    >
                      <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 mb-2.5 shadow-2xs ring-1 ring-black/5">
                        <BookCover
                          coverUrl={item.coverUrl}
                          isbn={item.kind === 'fisik' ? item.isbn : undefined}
                          pdfUrl={item.kind === 'ebook' ? item.ebook.attachment : undefined}
                          title={item.title}
                          author={item.author}
                          category={item.category}
                          size="md"
                          className="!w-full !h-full rounded-xl group-hover:scale-[1.03] transition-transform duration-300"
                          onAllImagesFailed={() => markLatestCoverFailed(`${item.kind}-${item.id}`)}
                        />
                        {item.kind === 'ebook' && !canReadVirtualEbook && (
                          <span
                            title="Perlu login untuk membaca e-book"
                            className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/75 backdrop-blur-xs text-white text-[10px] font-bold shadow-xs"
                          >
                            <Lock className="w-2.5 h-2.5" />
                            <span>Login</span>
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#2563EB] transition-colors">
                        {item.title}
                      </h3>
                      <div className="mt-auto pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                        <span className={`shrink-0 font-semibold ${item.kind === 'ebook' ? 'text-emerald-700' : 'truncate'}`}>
                          {item.kind === 'ebook' ? 'E-Book' : item.author}
                        </span>
                        <span aria-hidden="true" className="shrink-0">·</span>
                        <span className="shrink-0 tabular-nums">{item.year}</span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-4 catalog-enter-fade">
                  {/* Search & Dropdown Filter Bar inside Expanded Full Grid */}
                  <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-2xl p-3 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                      <div className="relative lg:col-span-5">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={latestSearch}
                          onChange={(e) => setLatestSearch(e.target.value)}
                          placeholder="Cari judul, penulis, kategori, DDC, tahun, atau ISBN..."
                          className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
                        />
                        {latestSearch && (
                          <button
                            type="button"
                            onClick={() => setLatestSearch('')}
                            aria-label="Hapus pencarian"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <select
                        aria-label="Filter kategori koleksi"
                        value={latestCategory}
                        onChange={(e) => setLatestCategory(e.target.value)}
                        className="lg:col-span-3 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                      >
                        <option value="ALL">Semua Kategori ({latestCategoryOptions.length})</option>
                        {latestCategoryOptions.map((opt) => (
                          <option key={opt.name} value={opt.name}>
                            {opt.name} ({opt.count.toLocaleString('id-ID')})
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Filter format koleksi"
                        value={latestFormat}
                        onChange={(e) => setLatestFormat(e.target.value as 'ALL' | 'FISIK' | 'PDF' | 'EPUB' | 'MOBI')}
                        className="lg:col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                      >
                        <option value="ALL">Semua Format</option>
                        <option value="FISIK">Buku Fisik</option>
                        <option value="PDF">E-Book PDF</option>
                        <option value="EPUB">E-Book EPUB</option>
                        <option value="MOBI">E-Book MOBI</option>
                      </select>

                      <select
                        aria-label="Urutkan koleksi"
                        value={latestSort}
                        onChange={(e) => setLatestSort(e.target.value as 'TERBARU' | 'JUDUL_ASC' | 'TAHUN_DESC')}
                        className="lg:col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                      >
                        <option value="TERBARU">Terbaru</option>
                        <option value="JUDUL_ASC">Judul A–Z</option>
                        <option value="TAHUN_DESC">Tahun Terbaru</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-medium">
                      <span className="tabular-nums">
                        Menampilkan{' '}
                        <strong className="text-slate-900">
                          {latestGridFilteredItems.length === 0
                            ? 0
                            : `${(latestGridStartIdx + 1).toLocaleString('id-ID')}–${Math.min(
                                latestGridStartIdx + LATEST_GRID_PAGE_SIZE,
                                latestGridFilteredItems.length
                              ).toLocaleString('id-ID')}`}
                        </strong>{' '}
                        dari{' '}
                        <strong className="text-slate-900">
                          {latestGridFilteredItems.length.toLocaleString('id-ID')}
                        </strong>{' '}
                        koleksi terbaru
                      </span>
                      {hasActiveLatestFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setLatestSearch('');
                            setLatestCategory('ALL');
                            setLatestFormat('ALL');
                            setLatestSort('TERBARU');
                          }}
                          className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Responsive Full Grid */}
                  {latestGridPageItems.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                      {latestGridPageItems.map((item) => (
                        <button
                          key={`grid-${item.kind}-${item.id}`}
                          type="button"
                          onClick={() => {
                            if (item.kind === 'fisik') {
                              setDetailBuku(item.book);
                            } else {
                              setSelectedVirtualEbook(item.ebook);
                            }
                          }}
                          className="bg-[#F9FBFF] hover:bg-white rounded-2xl border border-slate-200/75 p-2.5 shadow-2xs hover:shadow-lg hover:-translate-y-0.5 hover:border-blue-300 transition-all text-left flex flex-col cursor-pointer group"
                        >
                          <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 mb-2.5 shadow-2xs ring-1 ring-black/5">
                            <BookCover
                              coverUrl={item.coverUrl}
                              isbn={item.kind === 'fisik' ? item.isbn : undefined}
                              pdfUrl={item.kind === 'ebook' ? item.ebook.attachment : undefined}
                              title={item.title}
                              author={item.author}
                              category={item.category}
                              size="md"
                              className="!w-full !h-full rounded-xl group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            {item.kind === 'ebook' && !canReadVirtualEbook && (
                              <span
                                title="Perlu login untuk membaca e-book"
                                className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/75 backdrop-blur-xs text-white text-[10px] font-bold shadow-xs"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                <span>Login</span>
                              </span>
                            )}
                          </div>
                          <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#2563EB] transition-colors">
                            {item.title}
                          </h3>
                          <div className="mt-auto pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                            <span className={`shrink-0 font-semibold ${item.kind === 'ebook' ? 'text-emerald-700' : 'text-blue-700'}`}>
                              {item.kind === 'ebook' ? 'E-Book' : 'Fisik'}
                            </span>
                            <span aria-hidden="true" className="shrink-0">·</span>
                            <span className="truncate flex-1 min-w-0">{item.author}</span>
                            <span aria-hidden="true" className="shrink-0">·</span>
                            <span className="shrink-0 tabular-nums">{item.year}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-slate-500 text-xs bg-[#F8FAFC] rounded-2xl border border-dashed border-slate-200">
                      Tidak ada koleksi yang cocok dengan pencarian &ldquo;{latestSearch}&rdquo;.
                    </div>
                  )}

                  {/* Pagination Controls */}
                  {latestGridTotalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <span className="text-slate-600 tabular-nums">
                        Halaman <strong className="text-slate-900">{safeLatestPage}</strong> dari{' '}
                        <strong className="text-slate-900">{latestGridTotalPages}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeLatestPage <= 1}
                          onClick={() => setLatestPage(1)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                          aria-label="Halaman pertama"
                        >
                          <ChevronsLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={safeLatestPage <= 1}
                          onClick={() => setLatestPage((p) => Math.max(1, p - 1))}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Sebelumnya</span>
                        </button>
                        <button
                          type="button"
                          disabled={safeLatestPage >= latestGridTotalPages}
                          onClick={() => setLatestPage((p) => Math.min(latestGridTotalPages, p + 1))}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <span>Berikutnya</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={safeLatestPage >= latestGridTotalPages}
                          onClick={() => setLatestPage(latestGridTotalPages)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                          aria-label="Halaman terakhir"
                        >
                          <ChevronsRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* D & E. BUKU TERPOPULER & PEMUSTAKA TERAKTIF (DUTA LITERASI) */}
            <Suspense fallback={<SectionLoadingFallback />}>
              <PortalBerandaExtras
                buku={buku}
                eksemplar={eksemplar}
                pengarang={pengarang}
                kategori={kategori}
                peminjaman={peminjaman}
                kunjungan={kunjungan}
                externalVisits={combinedExternalVisits}
                hasExternalGuestbookSource={parsedBukuTamuDataFeed.valid || isEmbedModeConfigured}
                anggota={anggota}
                settings={settings}
                ebookCount={virtualEbooksForShelf.length}
                requestBukuCount={requestBuku.length}
                hideNoticePanel={true}
                onSelectBook={(book) => setDetailBuku(book)}
                onGoToOpac={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToRuangBaca={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToBukuTamu={() => {
                  setActiveSection('bukutamu');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToRequestBuku={() => {
                  setActiveSection('requestbuku');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToInfo={() => {
                  setActiveSection('info');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToJejaring={(mode) => {
                  setJejaringInitialMode(mode);
                  setActiveSection('jejaring');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </Suspense>
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION: HALAMAN KHUSUS KATALOG OPAC                         */}
        {/* ============================================================ */}
        {activeSection === 'opac' && (
          <div id="katalog-section" className="space-y-5">
            <OpacHeroBanner
              buku={buku}
              filteredCount={filteredBooks.length}
              eksemplar={eksemplar}
              peminjaman={peminjaman}
              schoolName={settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
              onSelectTopBook={(topBook) => setDetailBuku(topBook)}
              onSelectTopDdc={(ddcDigit) => handleDdcChange(ddcDigit)}
            />
            {syncSuccessMsg && (
              <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs flex items-center gap-2.5 font-bold shadow-2xs">
                <Check className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{syncSuccessMsg}</span>
              </div>
            )}

            {/* Filter Bar: Inline Search + Category Dropdown, All-Collection Dropdowns (Kategori, DDC, Urutkan, Reset Filter) & View Toggle */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3.5">
              {/* Inline OPAC Search Bar with Category Dropdown */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50 border border-slate-300 rounded-2xl p-1.5 focus-within:bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
                <div className="relative flex-1 min-w-0 flex items-center">
                  <Search className="w-4 h-4 text-slate-400 ml-2.5 shrink-0" />
                  <input
                    ref={opacSearchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Cari judul buku, penulis, penerbit, ISBN, atau klasifikasi DDC di Katalog OPAC..."
                    className="w-full pl-2.5 pr-8 py-2 bg-transparent text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hapus pencarian"
                      aria-label="Hapus pencarian"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="hidden sm:block w-px h-7 bg-slate-200 shrink-0" aria-hidden="true" />

                <select
                  aria-label="Filter kategori langsung di bilah pencarian Katalog OPAC"
                  value={selectedKategori}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="sm:w-56 md:w-64 min-h-[38px] px-3 py-1.5 bg-white hover:bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer shrink-0"
                >
                  <option value="ALL">Semua Kategori ({buku.length.toLocaleString('id-ID')})</option>
                  {opacCategoryOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.nama} ({opt.count.toLocaleString('id-ID')})
                    </option>
                  ))}
                </select>
              </div>

              {/* All-Collection Dropdown Filters (Kategori, DDC, Urutkan + Reset Filter + View Toggle) */}
              <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                  <select
                    aria-label="Filter kategori semua koleksi Katalog OPAC"
                    value={selectedKategori}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="lg:col-span-4 min-h-[40px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                  >
                    <option value="ALL">
                      Semua Kategori ({opacCategoryOptions.length})
                    </option>
                    {opacCategoryOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.nama} ({opt.count.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter kelas DDC Katalog OPAC"
                    value={selectedDdc}
                    onChange={(e) => handleDdcChange(e.target.value)}
                    className="lg:col-span-3 min-h-[40px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                  >
                    <option value="ALL">Semua Kelas DDC</option>
                    <option value="0">000 - Karya Umum &amp; Komputer</option>
                    <option value="1">100 - Filsafat &amp; Psikologi</option>
                    <option value="2">200 - Agama &amp; Budi Pekerti</option>
                    <option value="3">300 - Ilmu Sosial &amp; PPKn</option>
                    <option value="4">400 - Bahasa &amp; Linguistik</option>
                    <option value="5">500 - Sains &amp; Matematika</option>
                    <option value="6">600 - Teknologi &amp; Terapan</option>
                    <option value="7">700 - Kesenian &amp; Olahraga</option>
                    <option value="8">800 - Kesusastraan &amp; Novel</option>
                    <option value="9">900 - Sejarah &amp; Geografi</option>
                  </select>

                  <select
                    aria-label="Urutkan koleksi Katalog OPAC"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as 'populer' | 'terbaru' | 'judul' | 'tersedia');
                      setCurrentPage(1);
                    }}
                    className="lg:col-span-2 min-h-[40px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                  >
                    <option value="populer">Foto Asli &amp; Populer</option>
                    <option value="terbaru">Terbaru Ditambahkan</option>
                    <option value="judul">Judul (A - Z)</option>
                    <option value="tersedia">Ketersediaan Terbanyak</option>
                  </select>

                  <div className="lg:col-span-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!hasActiveOpacFilters}
                      onClick={resetAllOpacFilters}
                      className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                        hasActiveOpacFilters
                          ? 'bg-white border-blue-200 text-[#2563EB] hover:bg-blue-50 hover:text-[#1D4ED8] cursor-pointer'
                          : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      Reset Filter
                    </button>

                    {/* View Mode Toggle: Grid vs List */}
                    <div className="flex items-center bg-white p-0.5 rounded-xl border border-slate-200 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          viewMode === 'grid'
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                        title="Tampilan Grid Kartu"
                        aria-label="Tampilan Grid Kartu"
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          viewMode === 'list'
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                        title="Tampilan List Baris"
                        aria-label="Tampilan List Baris"
                      >
                        <List className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>


            {/* Results Header Info: "Menampilkan 1-20 dari X buku" */}
            <div className="flex items-center justify-between text-xs text-slate-600 px-1">
              <div>
                {filteredBooks.length > 0 ? (
                  <span>
                    Menampilkan <strong className="text-slate-900">{startIndex + 1} - {endIndex}</strong> dari{' '}
                    <strong className="text-slate-900">{filteredBooks.length}</strong> buku
                    {searchQuery && (
                      <span> untuk pencarian "<strong className="text-blue-700">{searchQuery}</strong>"</span>
                    )}
                  </span>
                ) : (
                  <span>Tidak ada buku yang sesuai.</span>
                )}
              </div>

              {totalPages > 1 && (
                <div className="text-[11px] text-slate-500">
                  Halaman <strong className="text-slate-900">{validCurrentPage}</strong> dari{' '}
                  <strong className="text-slate-900">{totalPages}</strong>
                </div>
              )}
            </div>

            {/* Book Cards Display: 6 Rows x 7 Books = 42 Books (Grid Mode) */}
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
                {paginatedBooks.map((b) => {
                  const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Penulis SMASA';
                  const pub = penerbit.find((p) => p.id === b.penerbitId)?.nama || 'Penerbit';
                  const kat = resolveBookKategoriName(b, kategori);
                  const exemplars = eksemplar.filter((e) => e.bukuId === b.id);
                  const available = exemplars.filter((e) => e.status === 'TERSEDIA').length;
                  const primaryRakId = exemplars[0]?.rakId;
                  const primaryRak = rak.find((r) => r.id === primaryRakId)?.namaRak || 'Rak Perpustakaan';

                  return (
                    <div
                      key={b.id}
                      onClick={() => setDetailBuku(b)}
                      className="bg-white rounded-2xl border border-slate-200/90 hover:border-blue-400 p-2 sm:p-2.5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between cursor-pointer group relative overflow-hidden"
                    >
                      <div>
                        {/* Full-Bleed Proportional Book Cover (2:3) */}
                        <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 ring-1 ring-black/5 relative mb-2 shadow-2xs">
                          <BookCover
                            coverUrl={b.coverUrl}
                            isbn={b.isbn}
                            title={b.judul}
                            author={author}
                            category={kat}
                            ddc={b.klasifikasiDdc}
                            publisher={pub}
                            year={b.tahunTerbit}
                            pdfUrl={(b as any).fileUrl || (b as any).pdfUrl || (b as any).file || (b as any).attachment}
                            size="md"
                            className="!w-full !h-full rounded-xl transition-transform duration-300 group-hover:scale-[1.03]"
                          />

                          {/* Compact Availability Corner Indicator */}
                          <div
                            className={`absolute bottom-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shadow-xs ${
                              available > 0
                                ? 'bg-emerald-600/95 text-white'
                                : 'bg-amber-600/95 text-white'
                            }`}
                          >
                            {available > 0 ? `${available} Ada` : 'Dipinjam'}
                          </div>
                        </div>

                        {/* Compact Unboxed Metadata */}
                        <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium truncate">
                          <span className="truncate">{kat}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 tabular-nums">{b.tahunTerbit || 2024}</span>
                        </div>

                        {/* Book Title */}
                        <h3
                          className="font-bold text-xs text-slate-900 line-clamp-2 mt-0.5 group-hover:text-[#0B428A] transition-colors leading-snug"
                          title={b.judul}
                        >
                          {b.judul}
                        </h3>

                        <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={author}>
                          {author}
                        </p>
                      </div>

                      {/* Compact Footer Info */}
                      <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px]">
                        <span className="font-mono text-[#0B428A] font-bold shrink-0 tabular-nums">
                          {b.klasifikasiDdc || '000'}
                        </span>
                        <span
                          className="text-slate-400 truncate text-right"
                          title={available === 0 ? 'Pesan / Reservasi' : primaryRak}
                        >
                          {available === 0 ? 'Reservasi' : primaryRak}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List Mode: Dense detailed rows */
              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
                {paginatedBooks.map((b) => {
                  const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Penulis SMASA';
                  const pub = penerbit.find((p) => p.id === b.penerbitId)?.nama || 'Penerbit';
                  const kat = resolveBookKategoriName(b, kategori);
                  const exemplars = eksemplar.filter((e) => e.bukuId === b.id);
                  const available = exemplars.filter((e) => e.status === 'TERSEDIA').length;
                  const primaryRakId = exemplars[0]?.rakId;
                  const primaryRak = rak.find((r) => r.id === primaryRakId)?.namaRak || 'Rak Perpustakaan';

                  return (
                    <div
                      key={b.id}
                      onClick={() => setDetailBuku(b)}
                      className="p-4 sm:p-5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group"
                    >
                      <div className="flex items-start gap-4">
                        <BookCover
                          coverUrl={b.coverUrl}
                          isbn={b.isbn}
                          title={b.judul}
                          author={author}
                          category={kat}
                          ddc={b.klasifikasiDdc}
                          publisher={pub}
                          year={b.tahunTerbit}
                          pdfUrl={(b as any).fileUrl || (b as any).pdfUrl || (b as any).file || (b as any).attachment}
                          size="md"
                          className="shrink-0 rounded-xl"
                        />

                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                            <span>{kat}</span>
                            <span aria-hidden="true">·</span>
                            <span>Tahun {b.tahunTerbit || 2024}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">ISBN: {b.isbn}</span>
                          </div>

                          <h3 className="font-extrabold text-sm text-slate-900 group-hover:text-blue-600 transition-colors">
                            {b.judul}
                          </h3>
                          {b.subjudul && (
                            <p className="text-xs text-slate-500 line-clamp-1">{b.subjudul}</p>
                          )}

                          <div className="text-xs text-slate-600">
                            Penulis: <strong>{author}</strong> • Penerbit: <span>{pub}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center sm:flex-col sm:items-end justify-between gap-2 shrink-0">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${
                            available > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {available > 0 ? `${available} dari ${exemplars.length} Tersedia` : 'Semua Dipinjam • Pesan Buku'}
                        </span>

                        <div className="text-xs text-slate-500 flex items-center gap-1 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{primaryRak}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty State when no results found */}
            {filteredBooks.length === 0 && (
              <div className="py-16 text-center bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
                <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h4 className="font-extrabold text-base text-slate-900">Buku Fisik Tidak Ditemukan di Katalog</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                  Koleksi yang Anda cari dengan kata kunci "{searchQuery}" belum ada di rak perpustakaan fisik.
                </p>


                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {settings.ruangBacaAktif !== false && searchQuery.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchScope('ebook');
                        setRuangBacaInitialSource('ALL');
                        setActiveSection('ruangbaca');
                        document.getElementById('main-portal-content')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <BookMarked className="w-3.5 h-3.5" />
                      <span>
                        Cari di E-Book Ruang Baca Virtual
                        {quickSearchResults.ebookTotal > 0 ? ` (${quickSearchResults.ebookTotal.toLocaleString('id-ID')} ketemu)` : ''}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetAllOpacFilters}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* MODERN PAGINATION CONTROLS (20 BOOKS PER PAGE)            */}
            {/* ========================================================= */}
            {totalPages > 1 && (
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200">
                <div className="text-xs text-slate-500">
                  Menampilkan halaman <strong className="text-slate-900">{validCurrentPage}</strong> dari{' '}
                  <strong className="text-slate-900">{totalPages}</strong> (Total {filteredBooks.length} buku)
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* First page button */}
                  <button
                    onClick={() => handlePageChange(1)}
                    disabled={validCurrentPage === 1}
                    className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
                    title="Halaman Pertama"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>

                  {/* Previous button */}
                  <button
                    onClick={() => handlePageChange(validCurrentPage - 1)}
                    disabled={validCurrentPage === 1}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Sebelumnya</span>
                  </button>

                  {/* Page numbers (up to 5 surrounding pages) */}
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((page) => {
                      if (totalPages <= 7) return true;
                      if (page === 1 || page === totalPages) return true;
                      return Math.abs(page - validCurrentPage) <= 2;
                    })
                    .map((page, idx, arr) => {
                      const prevPage = arr[idx - 1];
                      const hasGap = prevPage && page - prevPage > 1;

                      return (
                        <React.Fragment key={page}>
                          {hasGap && <span className="px-1 text-slate-400 font-bold">...</span>}
                          <button
                            onClick={() => handlePageChange(page)}
                            className={`w-9 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                              validCurrentPage === page
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-2xs'
                            }`}
                          >
                            {page}
                          </button>
                        </React.Fragment>
                      );
                    })}

                  {/* Next button */}
                  <button
                    onClick={() => handlePageChange(validCurrentPage + 1)}
                    disabled={validCurrentPage === totalPages}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  >
                    <span>Selanjutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Last page button */}
                  <button
                    onClick={() => handlePageChange(totalPages)}
                    disabled={validCurrentPage === totalPages}
                    className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
                    title="Halaman Terakhir"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION: RUANG BACA VIRTUAL (SIBI, KEMENDIKDASMEN & CBT UGM) */}
        {/* ============================================================ */}
        {activeSection === 'ruangbaca' &&
          (dbState.currentUser || settings.ruangBacaWajibLogin !== true ? (
            <div id="ruangbaca-section">
              <Suspense fallback={<SectionLoadingFallback />}>
                <RuangBacaVirtualSibi
                  externalSearchQuery={searchQuery}
                  initialSourceFilter={ruangBacaInitialSource}
                  settings={settings}
                  currentUser={dbState.currentUser || undefined}
                  userRole={dbState.currentUser?.role}
                  isStudent={dbState.currentUser?.role === 'SISWA'}
                  hideSourceFilter
                />
              </Suspense>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto py-8">
              <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-lg text-center space-y-6 relative overflow-hidden">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-teal-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-600/25">
                  <Lock className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>Akses Khusus Anggota & Pengguna Terdaftar</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    Ruang Baca Virtual
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                    Untuk membaca dan mengunduh koleksi buku elektronik, silakan{' '}
                    <strong>Masuk (Login)</strong> terlebih dahulu menggunakan akun Anggota Perpustakaan (Siswa, Guru, Karyawan, atau Tamu).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    onClick={onGoToLogin}
                    className="w-full sm:w-auto px-7 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs sm:text-sm font-black shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Masuk (Login) untuk Membuka Ruang Baca</span>
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {/* ============================================================ */}
        {/* SECTION: KARYA SISWA & GURU (BUKU/PDF + EMBED VIDEO)         */}
        {/* ============================================================ */}
        {activeSection === 'karya' && settings.karyaAktif !== false && (
          dbState.currentUser && dbState.currentUser.role !== 'TAMU' ? (
            <div id="karya-section">
              <Suspense fallback={<SectionLoadingFallback />}>
                <KaryaSiswaGuruGallery
                  settings={settings}
                  mode="member"
                  currentUser={dbState.currentUser}
                  memberDefaultName={dbState.currentUser.nama || ''}
                  memberDefaultRole={dbState.currentUser.role === 'GURU' ? 'GURU' : 'SISWA'}
                />
              </Suspense>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto py-8">
              <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-lg text-center space-y-6 relative overflow-hidden">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-slate-900 via-[#0F2A56] to-blue-700 text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-900/25">
                  <Lock className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-extrabold uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                    <span>Khusus Anggota Terdaftar</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {settings.karyaJudul || 'Karya Siswa & Guru'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                    {dbState.currentUser?.role === 'TAMU'
                      ? 'Akun Tamu tidak memiliki akses ke isi Karya Siswa & Guru. Galeri ini hanya dapat dibuka oleh Anggota Perpustakaan terdaftar (Siswa, Guru, Tenaga Kependidikan, atau Admin).'
                      : (
                        <>
                          Isi galeri buku digital dan video karya siswa &amp; guru hanya dapat dilihat oleh{' '}
                          <strong>Anggota Perpustakaan terdaftar</strong>. Silakan masuk terlebih dahulu menggunakan akun Anda (input karya dikelola oleh Admin).
                        </>
                      )}
                  </p>
                </div>

                {!dbState.currentUser && (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onGoToLogin}
                      className="w-full sm:w-auto px-7 py-3.5 bg-gradient-to-r from-[#0F2A56] to-blue-700 hover:from-slate-900 hover:to-blue-800 text-white rounded-2xl text-xs sm:text-sm font-black shadow-lg shadow-blue-900/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Masuk (Login) Anggota</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDaftarModalOpen(true)}
                      className="w-full sm:w-auto px-6 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-2xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Daftar Anggota</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        )}

        {/* ============================================================ */}
        {/* SECTION: BUKU TAMU DIGITAL (BAWAAN WEB / SEMATAN EKSTERNAL)  */}
        {/* ============================================================ */}
        {activeSection === 'bukutamu' && settings.bukuTamuMode === 'keduanya' && (
          <div className="w-full mb-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-2xs">
              <div className="text-xs text-slate-600 font-medium px-1">
                Pilih formulir Buku Tamu yang ingin digunakan:
              </div>
              <div
                role="tablist"
                aria-label="Pilihan Mode Buku Tamu"
                className="inline-flex items-center gap-1 p-1 bg-[#F1F6FF] border border-blue-100 rounded-full self-start sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={publicBukuTamuTab === 'bawaan'}
                  onClick={() => setPublicBukuTamuTab('bawaan')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    publicBukuTamuTab === 'bawaan'
                      ? 'bg-[#2563EB] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Buku Tamu Bawaan Web
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={publicBukuTamuTab === 'embed'}
                  onClick={() => setPublicBukuTamuTab('embed')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    publicBukuTamuTab === 'embed'
                      ? 'bg-[#2563EB] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {settings.bukuTamuEmbedJudul?.trim() || 'Buku Tamu Eksternal'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Persistent Pre-Warmed Embedded Guestbook Panel (instant 0ms open & no reload when switching tabs) */}
        {isEmbedModeConfigured &&
          (isEmbedWarmed || activeSection === 'bukutamu') && (
            <div
              className={
                activeSection === 'bukutamu' &&
                (settings.bukuTamuMode === 'embed' ||
                  (settings.bukuTamuMode === 'keduanya' && publicBukuTamuTab === 'embed'))
                  ? 'w-full'
                  : 'hidden'
              }
            >
              <Suspense fallback={<SectionLoadingFallback />}>
                <BukuTamuEmbedPanel
                  embedUrl={settings.bukuTamuEmbedUrl}
                  title={settings.bukuTamuEmbedJudul}
                  description={settings.bukuTamuEmbedDeskripsi}
                  heightPx={settings.bukuTamuEmbedTinggi}
                  onFallbackToBuiltIn={
                    settings.bukuTamuMode === 'keduanya'
                      ? () => setPublicBukuTamuTab('bawaan')
                      : undefined
                  }
                  onExternalVisitRecorded={(visit) => {
                    db.recordExternalEmbedVisit(visit);
                    setLivePostMessageVisits((prev) => [...prev, visit]);
                    if (parsedBukuTamuDataFeed.valid) {
                      window.setTimeout(() => {
                        setExternalFeedRefreshNonce((n) => n + 1);
                      }, 1800);
                    }
                  }}
                  onEmbedActivity={() => {
                    if (parsedBukuTamuDataFeed.valid) {
                      window.setTimeout(() => {
                        setExternalFeedRefreshNonce((n) => n + 1);
                      }, 1800);
                    }
                  }}
                />
              </Suspense>
            </div>
          )}

        {activeSection === 'bukutamu' &&
          (settings.bukuTamuMode === 'bawaan' ||
            !settings.bukuTamuMode ||
            (settings.bukuTamuMode === 'keduanya' && publicBukuTamuTab === 'bawaan')) && (
            <div className="w-full">
              <Suspense fallback={<SectionLoadingFallback />}>
                <BukuTamuKiosk dbState={dbState} isAdmin={false} isAdminOrPetugas={false} />
              </Suspense>
            </div>
          )}

        {/* ============================================================ */}
        {/* SECTION: CEK STATUS PEMINJAMAN MANDIRI                       */}
        {/* ============================================================ */}
        {activeSection === 'cekpinjam' && (
          <div className="w-full max-w-5xl mx-auto space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
              <div className="text-center max-w-md mx-auto space-y-2 mb-6">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
                  <BookMarked className="w-6 h-6" />
                </div>
                <h3 className="font-black text-xl text-slate-950">Cek Status Pinjaman Siswa</h3>
                <p className="text-xs text-slate-500">
                  Ketikkan Nomor Anggota (misal: AGT-000001) atau NIS siswa Anda untuk melihat buku yang sedang dipinjam dan batas waktu pengembalian.
                </p>
              </div>

              <form onSubmit={handleCheckMemberLoans} className="flex gap-2 max-w-md mx-auto">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={inquiryMemberId}
                    onChange={(e) => setInquiryMemberId(e.target.value)}
                    placeholder="Ketik No. KTA (AGT-...) atau NIS..."
                    className="w-full pl-3.5 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:bg-white focus:outline-blue-500 shadow-2xs"
                  />
                  {inquiryMemberId && (
                    <button
                      type="button"
                      onClick={() => {
                        setInquiryMemberId('');
                        setInquirySearched(false);
                        setInquiryResult(null);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hapus pencarian"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                >
                  Periksa
                </button>
              </form>
            </div>

            {/* Results display */}
            {inquirySearched && (
              <div>
                {inquiryResult ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                      <div>
                        <div className="font-black text-base text-slate-900">{inquiryResult.member.nama}</div>
                        <div className="text-xs text-slate-500 flex gap-2 mt-0.5">
                          <span>NIS/NIP: <strong className="font-mono">{inquiryResult.member.nisNip}</strong></span>
                          <span>• No. KTA: <strong className="font-mono">{inquiryResult.member.nomorAnggota}</strong></span>
                          <span>• Status: <strong className="text-emerald-700">{inquiryResult.member.status}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-xl bg-blue-100 text-blue-900 font-extrabold text-xs">
                          {inquiryResult.totalBorrowed} Buku Sedang Dipinjam
                        </span>
                      </div>
                    </div>

                    {inquiryResult.hasOverdue && (
                      <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>
                          <strong>Perhatian:</strong> Terdapat buku yang telah melewati batas tanggal jatuh tempo! Harap segera dikembalikan ke meja sirkulasi.
                        </span>
                      </div>
                    )}

                    <div className="space-y-3">
                      {inquiryResult.activeLoans.map((loan: any) => (
                        <div key={loan.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="font-mono font-bold text-blue-900">{loan.nomorPeminjaman}</span>
                            <span className="text-slate-500">Tgl Pinjam: {loan.tanggalPinjam}</span>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            {loan.items.map((it: any) => {
                              const isOverdue = todayStr > it.tanggalJatuhTempo;
                              return (
                                <div key={it.idDetail} className="flex justify-between items-center py-1 border-b border-slate-200/50 last:border-b-0">
                                  <div>
                                    <div className="font-semibold text-slate-800">{it.judul}</div>
                                    <div className="text-[10px] text-slate-500 font-mono">Barcode: {it.barcode}</div>
                                  </div>
                                  <div className="text-right">
                                    <div className={`font-bold ${isOverdue ? 'text-rose-600' : 'text-blue-700'}`}>
                                      Jatuh Tempo: {it.tanggalJatuhTempo}
                                    </div>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                        isOverdue ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      {isOverdue ? 'TERLAMBAT' : 'DIPINJAM'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {inquiryResult.activeLoans.length === 0 && (
                        <div className="py-6 text-center text-slate-400 text-xs">
                          Anggota ini tidak memiliki tanggungan buku yang sedang dipinjam.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
                    Anggota dengan identitas "{inquiryMemberId}" tidak ditemukan. Pastikan nomor anggota atau NIS sudah benar.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION: REQUEST / USULAN BUKU BARU (DISPLAY PUBLIK)          */}
        {/* ============================================================ */}
        {activeSection === 'requestbuku' && (
          <div className="w-full space-y-6">
            <div className="bg-gradient-to-r from-amber-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-lg border border-amber-700/40">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-xs font-bold">
                    <MessageSquarePlus className="w-3.5 h-3.5 text-amber-300" />
                    <span>Layanan Usulan Pengadaan Koleksi Perpustakaan</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                    Form Request / Usulan Buku Baru
                  </h2>
                  <p className="text-xs sm:text-sm text-amber-100/85 leading-relaxed">
                    Buku yang Anda cari belum tersedia di katalog Perpustakaan {settings.namaSekolah}? Ajukan usulan judul buku di sini—usulan Anda akan langsung tampil di <strong>Dashboard Admin &amp; Petugas Perpustakaan</strong> untuk ditindaklanjuti.
                  </p>
                </div>
                <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/15 text-center shrink-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    Total Usulan Masuk
                  </div>
                  <div className="text-2xl font-black text-white mt-0.5">{requestBuku.length}</div>
                  <div className="text-[10px] text-emerald-300 font-semibold">
                    {requestBuku.filter((r) => r.status === 'DISETUJUI' || r.status === 'TERSEDIA').length} Disetujui / Tersedia
                  </div>
                </div>
              </div>
            </div>

            {reqSuccessMsg && (
              <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{reqSuccessMsg}</span>
              </div>
            )}

            {reqErrorMsg && (
              <div className="p-4 bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl text-xs font-bold flex items-center gap-2.5 shadow-xs">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{reqErrorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form Pengajuan Request Buku */}
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm">
                <h3 className="font-black text-base text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
                  <MessageSquarePlus className="w-5 h-5 text-blue-600" />
                  <span>Isi Data Usulan Buku</span>
                </h3>

                <form onSubmit={handleSubmitPublicRequestBuku} className="mt-4 space-y-4 text-xs">
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-bold text-blue-950 text-[11px] uppercase tracking-wider">
                        1. Identitas Pengusul (Siswa / Guru / Tendik / Pengunjung)
                      </div>
                      {isReqIdentityLocked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 text-[10px] font-bold">
                          <Lock className="w-3 h-3" />
                          <span>Terkunci ke Akun Login</span>
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                          <span>NIS / NIP / No. Anggota {isReqIdentityLocked ? '' : '(Opsional)'}</span>
                          {isReqIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                        </label>
                        <input
                          type="text"
                          value={isReqIdentityLocked ? loggedInIdentity!.identitas : reqIdentitas}
                          readOnly={isReqIdentityLocked}
                          onChange={(e) => handlePublicLookupIdentity(e.target.value)}
                          placeholder="Ketik NIS/NIP untuk isi otomatis..."
                          className={`w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold focus:outline-blue-500 ${
                            isReqIdentityLocked
                              ? 'bg-slate-100 text-slate-700 cursor-not-allowed'
                              : 'bg-white text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                          <span>Status Pengusul *</span>
                          {isReqIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                        </label>
                        <select
                          value={isReqIdentityLocked ? loggedInIdentity!.jenisAnggota : reqJenisPengusul}
                          disabled={isReqIdentityLocked}
                          onChange={(e) => {
                            if (isReqIdentityLocked) return;
                            setReqJenisPengusul(e.target.value as JenisAnggota);
                          }}
                          className={`w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold focus:outline-blue-500 ${
                            isReqIdentityLocked
                              ? 'bg-slate-100 text-slate-700 cursor-not-allowed disabled:opacity-100'
                              : 'bg-white text-slate-900'
                          }`}
                        >
                          <option value="Siswa">Siswa</option>
                          <option value="Guru">Guru</option>
                          <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                          <option value="Umum">Umum / Tamu</option>
                        </select>
                      </div>
                      <div>
                        <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                          <span>Nama Lengkap Pengusul *</span>
                          {isReqIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                        </label>
                        <input
                          type="text"
                          required
                          value={isReqIdentityLocked ? loggedInIdentity!.nama : reqNamaPengusul}
                          readOnly={isReqIdentityLocked}
                          onChange={(e) => {
                            if (isReqIdentityLocked) return;
                            setReqNamaPengusul(e.target.value);
                          }}
                          placeholder="Nama lengkap Anda..."
                          className={`w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold focus:outline-blue-500 ${
                            isReqIdentityLocked
                              ? 'bg-slate-100 text-slate-700 cursor-not-allowed'
                              : 'bg-white text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                          <span>Kelas / Jabatan / Unit</span>
                          {isReqIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                        </label>
                        <input
                          type="text"
                          value={
                            isReqIdentityLocked
                              ? loggedInIdentity!.kelasUnit === '-'
                                ? ''
                                : loggedInIdentity!.kelasUnit
                              : reqKelasJabatan
                          }
                          readOnly={isReqIdentityLocked}
                          onChange={(e) => {
                            if (isReqIdentityLocked) return;
                            setReqKelasJabatan(e.target.value);
                          }}
                          placeholder="Contoh: XI MIPA 1 / Guru Biologi"
                          className={`w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-blue-500 ${
                            isReqIdentityLocked
                              ? 'bg-slate-100 font-semibold text-slate-700 cursor-not-allowed'
                              : 'bg-white text-slate-900'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                      2. Rincian Buku yang Diusulkan
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Judul Buku yang Diusulkan *
                      </label>
                      <input
                        type="text"
                        required
                        value={reqJudul}
                        onChange={(e) => setReqJudul(e.target.value)}
                        placeholder="Masukkan judul buku secara jelas..."
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-blue-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Penulis / Pengarang
                        </label>
                        <input
                          type="text"
                          value={reqPengarang}
                          onChange={(e) => setReqPengarang(e.target.value)}
                          placeholder="Nama penulis (jika tahu)..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Penerbit / Tahun
                        </label>
                        <input
                          type="text"
                          value={reqPenerbit}
                          onChange={(e) => setReqPenerbit(e.target.value)}
                          placeholder="Nama penerbit (opsional)..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Kategori Koleksi
                        </label>
                        <select
                          value={reqKategori}
                          onChange={(e) => setReqKategori(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:bg-white focus:outline-blue-500"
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
                        {reqKategori === REQUEST_BUKU_KATEGORI_LAINNYA && (
                          <input
                            type="text"
                            required
                            value={reqKategoriCustom}
                            onChange={(e) => setReqKategoriCustom(e.target.value)}
                            placeholder="Ketik kategori buku sendiri..."
                            className="mt-2 w-full px-3 py-2 bg-white border border-blue-400 rounded-xl text-slate-900 focus:outline-blue-500"
                          />
                        )}
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ISBN / No. WhatsApp Kontak
                        </label>
                        <input
                          type="text"
                          value={reqNoHp}
                          onChange={(e) => setReqNoHp(e.target.value)}
                          placeholder="No. WA untuk konfirmasi ketersediaan..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-500"
                        />
                      </div>
                    </div>

                    <BookRequestCoverField
                      value={reqCoverUrl}
                      onChange={setReqCoverUrl}
                    />

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Alasan Usulan / Kebutuhan Pembelajaran *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={reqAlasan}
                        onChange={(e) => setReqAlasan(e.target.value)}
                        placeholder="Tuliskan alasan mengapa buku ini dibutuhkan (misal: referensi OSN Fisika, tugas riset sejarah, novel literasi pagi)..."
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-500 resize-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Kirim Request Buku ke Dashboard Admin / Petugas</span>
                  </button>
                </form>
              </div>

              {/* Daftar Status Request Buku Terkini */}
              <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="font-black text-sm text-slate-900">
                        Daftar Usulan Buku Pemustaka
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Pantau status tindak lanjut usulan buku dari Admin/Petugas
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 font-bold text-xs">
                      {requestBuku.length} Usulan
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                    {requestBuku.length === 0 ? (
                      <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                        <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                        <p>Belum ada usulan buku baru. Jadilah yang pertama mengusulkan koleksi buku!</p>
                      </div>
                    ) : (
                      requestBuku.slice(0, 25).map((r) => {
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
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 text-xs flex items-start gap-3"
                          >
                            {r.coverUrl && (
                              <img
                                src={r.coverUrl}
                                alt={r.judulBuku}
                                className="w-12 h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="font-mono text-[10px] text-slate-400 font-bold">
                                    {r.nomorRequest} • {r.createdAt.split('T')[0]}
                                  </span>
                                  <h4 className="font-extrabold text-slate-900 text-xs leading-snug">
                                    {r.judulBuku}
                                  </h4>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${badgeStyle}`}
                                >
                                  {r.status.replace('_', ' ')}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600">
                                Pengarang: <strong>{r.pengarang || '-'}</strong> • Kategori: {r.kategoriUsulan}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Diusulkan oleh: <strong className="text-slate-700">{r.namaPengusul}</strong> ({r.jenisPengusul}
                                {r.kelasJabatan && r.kelasJabatan !== '-' ? ` - ${r.kelasJabatan}` : ''})
                              </div>
                              {r.catatanPetugas && (
                                <div className="mt-1.5 p-2 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                                  <strong>Tanggapan Petugas:</strong> {r.catatanPetugas}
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
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION: RATING PELAYANAN, KRITIK & SARAN                    */}
        {/* ============================================================ */}
        {activeSection === 'kritiksaran' && (
          <Suspense fallback={<SectionLoadingFallback />}>
            <RatingKritikSaranSection
              feedbackList={feedbackLayanan}
              currentUser={dbState.currentUser}
              anggotaList={anggota}
              namaPerpustakaan={settings.namaPerpustakaan}
            />
          </Suspense>
        )}

        {/* ============================================================ */}
        {/* SECTION: INFORMASI LAYANAN PERPUSTAKAAN                      */}
        {/* ============================================================ */}
        {activeSection === 'info' && (
          <div className="w-full max-w-6xl mx-auto space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
              {/* Profile Card Header */}
              <div className="flex items-center justify-between flex-wrap gap-4 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-4 min-w-0">
                  {settings.webLogoUrl ? (
                    <img
                      src={settings.webLogoUrl}
                      alt="Logo Sekolah"
                      className="w-16 h-16 object-contain rounded-2xl bg-white p-1 border border-slate-200 shadow-md shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md">
                      <Library className="w-7 h-7" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-black text-xl text-slate-950">
                      {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{settings.namaSekolah || 'SMA Negeri 1 Kudus'}</span>
                      <span>•</span>
                      <span>
                        NPSN: <strong className="font-mono text-slate-800">{settings.npsn || '20317540'}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        NPP: <strong className="font-mono text-emerald-800">{settings.npp || '3319021E2000006'}</strong>
                      </span>
                    </p>
                    <p className="text-[11px] text-blue-700 font-bold italic mt-0.5">
                      "{settings.tagline || 'Bersinergi • Berinovasi • Berprestasi'}"
                    </p>
                  </div>
                </div>

                {(dbState.currentUser?.role === 'ADMIN' || dbState.currentUser?.role === 'PETUGAS') && (
                  <button
                    type="button"
                    onClick={() => setIsInfoEditorOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Kelola Informasi &amp; Kontak</span>
                  </button>
                )}
              </div>

              {/* Sambutan Kepala Perpustakaan */}
              {settings.publikSambutan && (
                <div className="p-5 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 rounded-2xl border border-blue-100 text-xs space-y-2">
                  <div className="flex items-center gap-2 text-blue-900 font-bold uppercase tracking-wider text-[10px]">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Sambutan Kepala Perpustakaan</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed italic">
                    "{settings.publikSambutan}"
                  </p>
                  <div className="text-[11px] text-slate-500 font-semibold pt-1">
                    — {settings.kepalaPerpustakaan || 'Kepala Perpustakaan'}
                  </div>
                </div>
              )}

              {/* Service Specs Grid — Simple & Balanced */}
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200/80">
                    <div className="font-bold text-emerald-700 uppercase text-[10px] tracking-wide">
                      Nomor Pokok Perpustakaan (NPP)
                    </div>
                    <div className="font-mono font-black text-emerald-950 text-sm sm:text-[15px] tracking-wide mt-1">
                      {settings.npp || '3319021E2000006'}
                    </div>
                    <div className="text-[11px] text-emerald-800/80 mt-0.5">
                      Perpusnas RI • NPSN {settings.npsn || '20317540'}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wide">
                      Waktu Layanan
                    </div>
                    <div className="font-extrabold text-slate-900 text-xs sm:text-[13px] leading-snug mt-1 whitespace-pre-line">
                      {(settings.publikJamLayanan || 'Senin - Kamis (07.00 - 15.30 WIB),\nJumat (07.00 - 14.00 WIB)').replace(
                        /\),\s+(?=(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu)\b)/gi,
                        '),\n'
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 whitespace-pre-line">
                      {settings.publikJamLayananDetail || 'Sabtu, Minggu & Hari Libur Nasional: Tutup'}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wide">
                      Batas Pinjam Koleksi
                    </div>
                    <div className="font-extrabold text-slate-900 text-sm mt-1">
                      {settings.maksimalBukuPinjam || 3} Buku / Anggota
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Masa pinjam {settings.lamaPeminjamanHari || 7} hari
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="font-bold text-slate-500 uppercase text-[10px] tracking-wide">
                    Kontak &amp; Media Sosial
                  </div>
                  <KontakMedsosDisplay settings={settings} variant="profil-bar" />
                </div>
              </div>

              {/* Library Rules (Dynamic — Can Add, Edit, Reorder, or Remove) */}
              {(() => {
                const tataTertibList = resolveTataTertibItems(settings);
                const isStaff = dbState.currentUser?.role === 'ADMIN' || dbState.currentUser?.role === 'PETUGAS';
                if (tataTertibList.length === 0 && !isStaff) return null;
                return (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                        Tata Tertib &amp; Peraturan Perpustakaan {settings.namaSekolah || 'SMASA Kudus'}
                      </h4>
                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => setIsInfoEditorOpen(true)}
                          className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                        >
                          + Tambah / Kurangi Poin
                        </button>
                      )}
                    </div>
                    {tataTertibList.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                        {tataTertibList.map((rule, idx) => (
                          <div
                            key={rule.id || idx}
                            className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1"
                          >
                            <div className="font-bold text-slate-900">
                              {idx + 1}. {rule.judul || 'Ketentuan Layanan'}
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line">
                              {rule.isi}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 text-xs text-slate-500 text-center">
                        Semua poin tata tertib telah dihapus. Klik &ldquo;Kelola Informasi &amp; Kontak&rdquo; untuk menambah kembali.
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Informasi Tambahan (Dynamic Cards Added by Admin/Petugas) */}
              {Array.isArray(settings.publikInformasiTambahan) && settings.publikInformasiTambahan.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                      Informasi Tambahan &amp; Layanan Lainnya
                    </h4>
                    {(dbState.currentUser?.role === 'ADMIN' || dbState.currentUser?.role === 'PETUGAS') && (
                      <button
                        type="button"
                        onClick={() => setIsInfoEditorOpen(true)}
                        className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        Ubah / Kurangi Informasi
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                    {settings.publikInformasiTambahan.map((info, idx) => (
                      <div
                        key={info.id || idx}
                        className="p-4 bg-blue-50/40 rounded-xl border border-blue-100 space-y-1"
                      >
                        <div className="font-bold text-slate-900">{info.judul || `Informasi ${idx + 1}`}</div>
                        <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line">
                          {info.isi}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

            {/* Fasilitas & Layanan Unggulan, Sarana Penunjang, dan Program Literasi Lengkap */}
            <Suspense fallback={<SectionLoadingFallback />}>
              <FasilitasLayananSection
                schoolName={settings.namaSekolah || 'SMA Negeri 1 Kudus'}
                maxLoanBooks={settings.maksimalBukuPinjam || 3}
                loanDays={settings.lamaPeminjamanHari || 7}
                variant="full"
                onGoToOpac={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToRuangBaca={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToBukuTamu={() => {
                  setActiveSection('bukutamu');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToRequestBuku={() => {
                  setActiveSection('requestbuku');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToJejaring={() => {
                  setJejaringInitialMode('nasional');
                  setActiveSection('jejaring');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </Suspense>
          </div>
        )}

        {/* ============================================================ */}
        {/* SECTION: HALAMAN JEJARING PERPUSTAKAAN & REPOSITORI DUNIA    */}
        {/* ============================================================ */}
        {activeSection === 'jejaring' && (
          <Suspense fallback={<SectionLoadingFallback />}>
            <JejaringPerpustakaanView
              initialMode={jejaringInitialMode}
              onBackToBeranda={() => {
                setActiveSection('beranda');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </Suspense>
        )}
        </div>
      </main>

      {/* 5. BOOK DETAIL MODAL (TAMPILAN LENGKAP KATALOG PUBLIK) */}
      {detailBuku && (
        <Suspense fallback={null}>
          <BookDetailModal
            book={detailBuku}
            isOpen={Boolean(detailBuku)}
            onClose={() => setDetailBuku(null)}
            dbState={dbState}
            isPublicDisplay={true}
            onBorrowBook={() => {
              setDetailBuku(null);
              onGoToLogin();
            }}
          />
        </Suspense>
      )}

      {/* MODAL KELOLA INFORMASI, TELEPON & MEDIA SOSIAL (ADMIN/PETUGAS) */}
      {isInfoEditorOpen && (
        <Suspense fallback={null}>
          <InformasiKontakEditorModal
            isOpen={isInfoEditorOpen}
            onClose={() => setIsInfoEditorOpen(false)}
            settings={settings}
          />
        </Suspense>
      )}

      {/* 6. VIRTUAL E-BOOK DETAIL MODAL (IDENTIK DENGAN KATALOG RUANG BACA VIRTUAL) */}
      {selectedVirtualEbook &&
        (canReadVirtualEbook ? (
          <Suspense fallback={null}>
            <RuangBacaVirtualSibi
              settings={settings}
              currentUser={dbState.currentUser || undefined}
              userRole={dbState.currentUser?.role}
              isStudent={dbState.currentUser?.role === 'SISWA'}
              modalOnly
              initialSelectedBook={{
                id: selectedVirtualEbook.id,
                title: selectedVirtualEbook.title,
                writer: selectedVirtualEbook.writer || '-',
                publisher: selectedVirtualEbook.publisher || '-',
                published_year: selectedVirtualEbook.published_year || '2025',
                category: selectedVirtualEbook.category || 'Umum',
                subject: selectedVirtualEbook.subject || selectedVirtualEbook.category || 'Umum',
                level: selectedVirtualEbook.level || 'SMA / Umum',
                class: selectedVirtualEbook.class || '',
                isbn: selectedVirtualEbook.isbn || '-',
                curriculum: selectedVirtualEbook.curriculum || 'Kurikulum Merdeka',
                book_type: selectedVirtualEbook.book_type || 'umum',
                source: selectedVirtualEbook.source,
                ddc: selectedVirtualEbook.ddc,
                isCustom: selectedVirtualEbook.isCustom,
                image: selectedVirtualEbook.image || '',
                attachment: selectedVirtualEbook.attachment || selectedVirtualEbook.sourceUrl || '',
                sibiUrl: selectedVirtualEbook.sibiUrl || selectedVirtualEbook.sourceUrl || selectedVirtualEbook.attachment || '',
                description: selectedVirtualEbook.description || '',
              }}
              onCloseModalOnly={() => setSelectedVirtualEbook(null)}
            />
          </Suspense>
        ) : (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedVirtualEbook(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ebook-login-required-title"
          >
            <div
              className="relative bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-8 shadow-2xl text-center space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedVirtualEbook(null)}
                aria-label="Tutup"
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-24 aspect-[2/3] mx-auto rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200 shadow-md relative">
                <BookCover
                  coverUrl={selectedVirtualEbook.image}
                  pdfUrl={selectedVirtualEbook.attachment}
                  title={selectedVirtualEbook.title}
                  author={selectedVirtualEbook.writer}
                  category={selectedVirtualEbook.category || selectedVirtualEbook.subject}
                  size="md"
                  className="!w-full !h-full"
                />
                <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-white/95 text-blue-700 flex items-center justify-center shadow-lg">
                    <Lock className="w-5 h-5" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                  <span>Wajib Login untuk Membaca E-Book</span>
                </div>
                <h3
                  id="ebook-login-required-title"
                  className="text-base sm:text-lg font-black text-slate-900 leading-snug line-clamp-2"
                >
                  {selectedVirtualEbook.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Untuk membaca dan mengunduh e-book ini, silakan{' '}
                  <strong>Masuk (Login)</strong> terlebih dahulu menggunakan akun Anggota Perpustakaan (Siswa, Guru, Staff, atau Tamu).
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVirtualEbook(null);
                    onGoToLogin();
                  }}
                  className="w-full sm:flex-1 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs sm:text-sm font-black shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk (Login)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedVirtualEbook(null)}
                  className="w-full sm:w-auto px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        ))}

      {/* Modal Pendaftaran Akun Mandiri Pemustaka */}
      {isDaftarModalOpen && (
        <Suspense fallback={null}>
          <DaftarMandiriModal
            isOpen={isDaftarModalOpen}
            onClose={() => setIsDaftarModalOpen(false)}
            dbState={dbState}
            onRegisteredSuccess={(newUser) => {
              setIsDaftarModalOpen(false);
              db.setCurrentUser(newUser);
              if (['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(newUser.role)) {
                // Automatically handled
              } else if (onGoToAdmin) {
                onGoToAdmin();
              }
            }}
          />
        </Suspense>
      )}

      {/* 6. STRUCTURED 3-COLUMN INSTITUTIONAL PUBLIC FOOTER */}
      <footer className="bg-white border-t border-slate-200 mt-auto text-slate-600 w-full">
        <div className="w-full max-w-[1600px] mx-auto px-3.5 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            {/* Column 1: Brand & Address */}
            <div className="md:col-span-5 space-y-2.5">
              <div className="flex items-center gap-3">
                {settings.webLogoUrl ? (
                  <img
                    src={settings.webLogoUrl}
                    alt="Logo Perpustakaan"
                    className="w-9 h-9 object-contain rounded-lg bg-slate-50 border border-slate-200 p-1 shrink-0"
                  />
                ) : (
                  <LogoPerpustakaanSmasa size="sm" className="shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-slate-900 truncate">
                    {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {settings.tagline || 'Bersinergi · Berinovasi · Berprestasi'}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
                {settings.alamat || 'Jl. Pramuka No. 41, Kudus, Jawa Tengah'}
              </p>
              <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-emerald-800">
                  NPP: <span className="font-mono font-bold">{settings.npp || '3319021E2000006'}</span>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  NPSN: <span className="font-mono font-semibold text-slate-700">{settings.npsn || '20317540'}</span>
                </span>
              </div>
            </div>

            {/* Column 2: Quick Links */}
            <div className="md:col-span-4 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-900">Tautan Cepat</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {([
                  { id: 'beranda' as const, label: 'Beranda' },
                  { id: 'opac' as const, label: 'Katalog OPAC' },
                  { id: 'ruangbaca' as const, label: 'Ruang Baca Virtual' },
                  { id: 'karya' as const, label: 'Karya Siswa & Guru' },
                  { id: 'bukutamu' as const, label: 'Buku Tamu' },
                  { id: 'cekpinjam' as const, label: 'Cek Pinjaman' },
                  { id: 'requestbuku' as const, label: 'Request Buku' },
                  { id: 'kritiksaran' as const, label: 'Kritik & Saran' },
                  { id: 'jejaring' as const, label: 'Jejaring Perpus' },
                  { id: 'info' as const, label: 'Informasi Layanan' },
                ] as const).filter((link) => isPortalMenuVisible(link.id)).map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      if (link.id === 'opac') setSearchScope('buku');
                      if (link.id === 'ruangbaca') {
                        setSearchScope('ebook');
                        setRuangBacaInitialSource('ALL');
                      }
                      if (link.id === 'cekpinjam') setSearchScope('cekpinjam');
                      setActiveSection(link.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-left text-slate-600 hover:text-[#0B428A] hover:underline transition-colors whitespace-nowrap truncate cursor-pointer"
                  >
                    {link.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Column 3: Jam Layanan & Kontak */}
            <div className="md:col-span-3 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-900">Jam Layanan &amp; Kontak</div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">
                    {settings.publikJamLayanan || 'Senin - Jumat'}
                  </span>
                  <span className="text-slate-400"> · </span>
                  <span className="tabular-nums">
                    {settings.publikJamLayananDetail || '07.00 - 16.00 WIB'}
                  </span>
                </div>
                {settings.publikWhatsappHelpdesk ? (
                  <div>
                    WhatsApp:{' '}
                    <a
                      href={`https://wa.me/${settings.publikWhatsappHelpdesk.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#0B428A] hover:underline"
                    >
                      {settings.publikWhatsappHelpdesk}
                    </a>
                  </div>
                ) : (
                  settings.telepon && <div>Telp: {settings.telepon}</div>
                )}
                {settings.email && (
                  <div className="truncate">Email: {settings.email}</div>
                )}
                {settings.publikInstagram && (
                  <div className="truncate">Instagram: {settings.publikInstagram}</div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-7 pt-4 pb-16 lg:pb-0 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              © {new Date().getFullYear()}{' '}
              {settings.namaPerpustakaan || settings.namaSekolah || 'Perpustakaan SMA Negeri 1 Kudus'}
            </span>
            <span>
              NPP: {settings.npp || '3319021E2000006'} • Portal Layanan Perpustakaan Digital
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Sheet Menu ("Lainnya") for Secondary Portal Services */}
      {isMobileMoreOpen && (
        <div className="xl:hidden fixed inset-0 z-50 flex items-end justify-center no-print">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setIsMobileMoreOpen(false)}
          />
          <div className="relative z-10 w-full max-w-3xl mx-auto max-h-[85dvh] overflow-y-auto bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-3 animate-in fade-in duration-150">
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto" />
            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Menu Layanan Portal</h3>
                <p className="text-[11px] text-slate-500">Semua layanan perpustakaan dalam satu tempat</p>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMoreOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'beranda' as const,
                  label: 'Beranda',
                  desc: 'Halaman utama portal',
                  icon: Home,
                  tone: 'bg-blue-50 text-blue-700 border-blue-200',
                  onClick: () => setActiveSection('beranda'),
                },
                ...(isPortalMenuVisible('opac')
                  ? [
                      {
                        id: 'opac' as const,
                        label: 'Katalog OPAC',
                        desc: 'Cari buku & rak cetak',
                        icon: Search,
                        tone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                        onClick: () => {
                          setSearchScope('buku');
                          setActiveSection('opac');
                        },
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('ruangbaca')
                  ? [
                      {
                        id: 'ruangbaca' as const,
                        label: 'Ruang Baca',
                        desc: 'Koleksi e-book digital',
                        icon: BookOpen,
                        tone: 'bg-teal-50 text-teal-700 border-teal-200',
                        onClick: () => {
                          setSearchScope('ebook');
                          setRuangBacaInitialSource('ALL');
                          setActiveSection('ruangbaca');
                        },
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('karya')
                  ? [
                      {
                        id: 'karya' as const,
                        label: 'Karya Siswa & Guru',
                        desc: 'Buku digital, video & HTML',
                        icon: Clapperboard,
                        tone: 'bg-slate-100 text-[#0F2A56] border-slate-300',
                        onClick: () => setActiveSection('karya'),
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('bukutamu')
                  ? [
                      {
                        id: 'bukutamu' as const,
                        label: 'Buku Tamu',
                        desc: 'Presensi kunjungan',
                        icon: UserCheck,
                        tone: 'bg-violet-50 text-violet-700 border-violet-200',
                        onClick: () => setActiveSection('bukutamu'),
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('cekpinjam')
                  ? [
                      {
                        id: 'cekpinjam' as const,
                        label: 'Cek Pinjam',
                        desc: 'Status pinjam & tempo',
                        icon: BookCheck,
                        tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        onClick: () => {
                          setSearchScope('cekpinjam');
                          setActiveSection('cekpinjam');
                        },
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('requestbuku')
                  ? [
                      {
                        id: 'requestbuku' as const,
                        label: 'Request Buku',
                        desc: 'Usulkan pengadaan buku',
                        icon: MessageSquarePlus,
                        tone: 'bg-rose-50 text-rose-700 border-rose-200',
                        onClick: () => setActiveSection('requestbuku'),
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('kritiksaran')
                  ? [
                      {
                        id: 'kritiksaran' as const,
                        label: 'Kritik & Saran',
                        desc: 'Nilai layanan, kritik & saran',
                        icon: Star,
                        tone: 'bg-amber-50 text-amber-700 border-amber-200',
                        onClick: () => setActiveSection('kritiksaran'),
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('jejaring')
                  ? [
                      {
                        id: 'jejaring' as const,
                        label: 'Jejaring Perpus',
                        desc: 'Perpusnas & jurnal dunia',
                        icon: Library,
                        tone: 'bg-sky-50 text-sky-700 border-sky-200',
                        onClick: () => {
                          setJejaringInitialMode('nasional');
                          setActiveSection('jejaring');
                        },
                      },
                    ]
                  : []),
                ...(isPortalMenuVisible('info')
                  ? [
                      {
                        id: 'info' as const,
                        label: 'Informasi & Kontak',
                        desc: 'Jam buka & tata tertib',
                        icon: Info,
                        tone: 'bg-amber-50 text-amber-800 border-amber-200',
                        onClick: () => setActiveSection('info'),
                      },
                    ]
                  : []),
              ].map((entry) => {
                const EntryIcon = entry.icon;
                const isActive = activeSection === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      entry.onClick();
                      setIsMobileMoreOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`min-h-[64px] p-3 rounded-2xl border text-left flex items-start gap-2.5 active:scale-[0.98] transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/90 border-blue-400 ring-1 ring-blue-300 shadow-xs'
                        : 'bg-slate-50 hover:bg-blue-50/70 border-slate-200/80'
                    }`}
                  >
                    <span className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${entry.tone}`}>
                      <EntryIcon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className={`text-xs font-extrabold leading-snug ${isActive ? 'text-blue-900' : 'text-slate-900'}`}>
                        {entry.label}
                      </div>
                      <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{entry.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {!dbState.currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    setIsDaftarModalOpen(true);
                  }}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Daftar Mandiri</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  if (dbState.currentUser && onGoToAdmin) {
                    onGoToAdmin();
                  } else {
                    onGoToLogin();
                  }
                }}
                className={`${!dbState.currentUser ? '' : 'col-span-2'} min-h-[44px] px-3 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer`}
              >
                {dbState.currentUser ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Buka Dashboard Saya</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Masuk Akun</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Thumb-Zone Bottom Navigation Bar (< xl) */}
      <nav
        aria-label="Navigasi Cepat Portal Publik"
        className="xl:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.16)] pb-safe px-safe no-print"
      >
        {(() => {
          const mobileNavItems = [
            {
              id: 'beranda' as const,
              label: 'Beranda',
              icon: Home,
              onClick: () => {
                setActiveSection('beranda');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            ...(isPortalMenuVisible('opac')
              ? [
                  {
                    id: 'opac' as const,
                    label: 'OPAC',
                    icon: Search,
                    onClick: () => {
                      setSearchScope('buku');
                      setActiveSection('opac');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                ]
              : []),
            ...(isPortalMenuVisible('ruangbaca')
              ? [
                  {
                    id: 'ruangbaca' as const,
                    label: 'E-Book',
                    icon: BookOpen,
                    onClick: () => {
                      setSearchScope('ebook');
                      setRuangBacaInitialSource('ALL');
                      setActiveSection('ruangbaca');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                ]
              : isPortalMenuVisible('cekpinjam')
              ? [
                  {
                    id: 'cekpinjam' as const,
                    label: 'Pinjam',
                    icon: BookCheck,
                    onClick: () => {
                      setSearchScope('cekpinjam');
                      setActiveSection('cekpinjam');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                ]
              : []),
            ...(isPortalMenuVisible('bukutamu')
              ? [
                  {
                    id: 'bukutamu' as const,
                    label: 'Tamu',
                    icon: UserCheck,
                    onClick: () => {
                      setActiveSection('bukutamu');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    },
                  },
                ]
              : []),
          ];
          const mobileGridColsMap: Record<number, string> = {
            2: 'grid-cols-2',
            3: 'grid-cols-3',
            4: 'grid-cols-4',
            5: 'grid-cols-5',
          };
          const mobileGridClass = mobileGridColsMap[mobileNavItems.length + 1] || 'grid-cols-5';
          return (
        <div className={`mobile-bottom-nav-inner grid ${mobileGridClass} items-center h-[58px] px-1 max-w-2xl mx-auto`}>
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  item.onClick();
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer ${
                  active ? 'text-[#2563EB]' : 'text-slate-500'
                }`}
              >
                <span
                  className={`w-9 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    active ? 'bg-blue-50 text-[#2563EB]' : ''
                  }`}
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
            onClick={() => setIsMobileMoreOpen((prev) => !prev)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer ${
              isMobileMoreOpen || ['karya', 'cekpinjam', 'requestbuku', 'kritiksaran', 'jejaring', 'info'].includes(activeSection)
                ? 'text-[#2563EB]'
                : 'text-slate-500'
            }`}
          >
            <span
              className={`w-9 h-7 rounded-lg flex items-center justify-center transition-colors ${
                isMobileMoreOpen || ['karya', 'cekpinjam', 'requestbuku', 'kritiksaran', 'jejaring', 'info'].includes(activeSection)
                  ? 'bg-blue-50 text-[#2563EB]'
                  : ''
              }`}
            >
              <Menu className="w-[19px] h-[19px]" />
            </span>
            <span className="text-[10px] leading-none tracking-tight font-semibold">Lainnya</span>
          </button>
        </div>
          );
        })()}
      </nav>

      <Suspense fallback={null}>
        <FloatingChatButton currentUser={dbState.currentUser} isPublic={true} />
      </Suspense>
    </div>
  );
};
