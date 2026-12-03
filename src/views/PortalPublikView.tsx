import React, { useState, useMemo, useRef, useEffect } from 'react';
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
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Buku, JenisAnggota } from '../types';
import { SyncKatalogModal } from '../components/SyncKatalogModal';
import { BookCover, hasRealBookCover, hasDisplayableBookCover } from '../components/BookCover';
import { BookDetailModal } from '../components/BookDetailModal';
import { LogoJawaTengah, LogoSmasaKudus, LogoKabupatenKudus, LogoPerpustakaanSmasa } from '../components/KopSurat';
import { BukuTamuKiosk } from '../components/BukuTamuKiosk';
import { DaftarMandiriModal } from '../components/DaftarMandiriModal';
import { PWAInstallButton, KioskFullscreenButton } from '../components/PWAInstallButton';
import { RuangBacaVirtualSibi } from '../components/RuangBacaVirtualSibi';
import { OpacHeroBanner } from '../components/OpacHeroBanner';
import { PortalBerandaExtras } from '../components/PortalBerandaExtras';
import { VirtualEbookItem } from '../components/BukuTerbaruShelf';
import { PRESET_SEJARAH_INDONESIA } from '../data/sejarahIndonesiaPresets';
import { FloatingChatButton } from '../components/FloatingChatButton';
import { voiceNotifier } from '../utils/voiceNotifier';
import heroPerpusSmasaImg from '../assets/images/hero_perpus_smasa_1795142537982.jpg';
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
  } = dbState;

  // Active section in public portal
  const [activeSection, setActiveSection] = useState<'beranda' | 'opac' | 'ruangbaca' | 'bukutamu' | 'cekpinjam' | 'requestbuku' | 'info'>('beranda');
  const prevSectionRef = useRef<'beranda' | 'opac' | 'ruangbaca' | 'bukutamu' | 'cekpinjam' | 'requestbuku' | 'info'>('beranda');
  const sectionTransitionClass = useMemo(() => {
    const order = ['beranda', 'opac', 'ruangbaca', 'bukutamu', 'cekpinjam', 'requestbuku', 'info'] as const;
    const prev = prevSectionRef.current;
    if (prev === activeSection) return 'catalog-enter-fade';
    const prevIdx = order.indexOf(prev);
    const nextIdx = order.indexOf(activeSection);
    if (nextIdx > prevIdx) return 'catalog-enter-from-right';
    if (nextIdx < prevIdx) return 'catalog-enter-from-left';
    return 'catalog-enter-fade';
  }, [activeSection]);

  useEffect(() => {
    prevSectionRef.current = activeSection;
  }, [activeSection]);
  const [searchScope, setSearchScope] = useState<'buku' | 'ebook' | 'cekpinjam'>('buku');
  const [ruangBacaInitialSource, setRuangBacaInitialSource] = useState<'ALL' | 'SMA_SMK' | 'NONTEKS'>('ALL');
  const [latestTab, setLatestTab] = useState<'semua' | 'fisik' | 'ebook'>('semua');
  const latestShelfRef = useRef<HTMLDivElement | null>(null);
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
  const [reqAlasan, setReqAlasan] = useState('');
  const [reqNamaPengusul, setReqNamaPengusul] = useState('');
  const [reqIdentitas, setReqIdentitas] = useState('');
  const [reqJenisPengusul, setReqJenisPengusul] = useState<JenisAnggota>('Siswa');
  const [reqKelasJabatan, setReqKelasJabatan] = useState('');
  const [reqNoHp, setReqNoHp] = useState('');
  const [reqSuccessMsg, setReqSuccessMsg] = useState('');
  const [reqErrorMsg, setReqErrorMsg] = useState('');

  const handlePublicLookupIdentity = (val: string) => {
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
      const matchedMember = anggota.find(
        (a) =>
          a.nisNip.toLowerCase() === reqIdentitas.trim().toLowerCase() ||
          a.nomorAnggota.toLowerCase() === reqIdentitas.trim().toLowerCase()
      );
      const created = db.createBookRequest({
        judulBuku: reqJudul,
        pengarang: reqPengarang,
        penerbit: reqPenerbit,
        isbn: reqIsbn,
        kategoriUsulan: reqKategori,
        alasanUsulan: reqAlasan,
        namaPengusul: reqNamaPengusul,
        identitasPengusul: reqIdentitas || '-',
        jenisPengusul: reqJenisPengusul,
        kelasJabatan: reqKelasJabatan,
        noHp: reqNoHp,
        anggotaId: matchedMember?.id,
      });
      setReqJudul('');
      setReqPengarang('');
      setReqPenerbit('');
      setReqIsbn('');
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
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState('');
  const [isImportingPublicCovers, setIsImportingPublicCovers] = useState(false);

  const [remoteLatestEbooks, setRemoteLatestEbooks] = useState<VirtualEbookItem[]>([]);
  const [failedLatestCoverKeys, setFailedLatestCoverKeys] = useState<Record<string, true>>({});

  const markLatestCoverFailed = React.useCallback((itemKey: string) => {
    setFailedLatestCoverKeys((prev) => (prev[itemKey] ? prev : { ...prev, [itemKey]: true }));
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/sibi/books')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.books)) return;
        const mapped: VirtualEbookItem[] = data.books
          .filter((b: any) => b && b.id && b.title)
          .map((b: any) => ({
            id: String(b.id),
            title: String(b.title),
            writer: String(b.writer || 'Penulis Digital'),
            publisher: String(b.publisher || 'Ruang Baca Virtual'),
            published_year: String(b.published_year || '2025'),
            category: String(b.subject || b.category || 'Ruang Baca Virtual'),
            image: String(b.image || ''),
            attachment: String(b.attachment || b.sibiUrl || ''),
            description: String(b.description || ''),
            sourceUrl: String(b.sibiUrl || b.attachment || ''),
          }));
        setRemoteLatestEbooks(mapped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Memoized virtual e-books from Ruang Baca Virtual for the shelf display (newest first)
  const virtualEbooksForShelf = useMemo<VirtualEbookItem[]>(() => {
    const list: VirtualEbookItem[] = [];
    const seenIds = new Set<string>();
    const olderCustomList: VirtualEbookItem[] = [];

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

    // 1. E-book manual/impor baru yang ditambahkan langsung oleh Admin Sekolah (paling depan)
    if (Array.isArray(settings?.ruangBacaCustomBooks)) {
      for (const c of settings.ruangBacaCustomBooks) {
        if (c && c.id && !seenIds.has(c.id) && !isRemovedSourceCustom(c)) {
          seenIds.add(c.id);
          const item: VirtualEbookItem = {
            id: c.id,
            title: c.title,
            writer: c.writer || 'Penulis Mandiri',
            publisher: c.publisher || 'Perpustakaan SMASA',
            published_year: c.published_year || '2025',
            category: c.category || 'Ruang Baca Virtual',
            image: c.image || '',
            attachment: c.attachment || c.sourceUrl || '',
            description: c.description || '',
            sourceUrl: c.sourceUrl || c.attachment,
          };
          if (isOlderPresetCustom(c)) {
            olderCustomList.push(item);
          } else {
            list.push(item);
          }
        }
      }
    }

    // 2. Koleksi Sejarah Indonesia (terbaru ditambahkan: 5 Jilid Dinamika Kebangsaan + 6 Jilid SNI)
    for (const sej of PRESET_SEJARAH_INDONESIA) {
      if (sej && sej.id && !seenIds.has(sej.id)) {
        seenIds.add(sej.id);
        list.push({
          id: sej.id,
          title: sej.title,
          writer: sej.writer,
          publisher: sej.publisher,
          published_year: sej.published_year,
          category: sej.category,
          image: sej.image || '',
          attachment: sej.attachment,
          description: sej.description || '',
          sourceUrl: sej.sourceUrl || sej.sibiUrl || sej.attachment,
        });
      }
    }

    // 3. Koleksi terbaru dari server (/api/sibi/books: D-Buku Isparmo 2026/2025 & SIBI terbaru)
    for (const rem of remoteLatestEbooks) {
      if (rem && rem.id && !seenIds.has(rem.id)) {
        seenIds.add(rem.id);
        list.push(rem);
      }
    }

    // 4. Preset Ebook Sunnah (jika ada)
    for (const oldItem of olderCustomList) {
      list.push(oldItem);
    }

    return list;
  }, [settings?.ruangBacaCustomBooks, remoteLatestEbooks]);

  // Curated latest books for the "Koleksi Terbaru" horizontal showcase:
  // Strictly requires visible real covers (auto-swapping any failed image) and prevents duplicate titles/covers
  const latestShowcaseItems = useMemo(() => {
    const normalizeTitleKey = (raw: string) =>
      (raw || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const normalizeUrlKey = (raw?: string | null) => (raw || '').trim().toLowerCase();

    const sortedPhysical = [...buku].sort((a, b) => {
      const covA = hasDisplayableBookCover(a.coverUrl, a.judul, a.isbn) ? 1 : 0;
      const covB = hasDisplayableBookCover(b.coverUrl, b.judul, b.isbn) ? 1 : 0;
      if (covA !== covB) return covB - covA;
      const timeDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (timeDiff !== 0) return timeDiff;
      return (Number(b.tahunTerbit) || 0) - (Number(a.tahunTerbit) || 0);
    });

    const physicalItems: Array<{
      kind: 'fisik';
      id: string;
      title: string;
      author: string;
      category: string;
      year: string;
      coverUrl: string;
      isbn?: string;
      book: Buku;
    }> = [];
    const seenPhysicalIds = new Set<string>();
    const seenPhysicalTitles = new Set<string>();
    const seenPhysicalCovers = new Set<string>();

    for (const book of sortedPhysical) {
      if (physicalItems.length >= 20) break;
      const itemKey = `fisik-${book.id}`;
      if (failedLatestCoverKeys[itemKey]) continue;
      if (!hasDisplayableBookCover(book.coverUrl, book.judul, book.isbn)) continue;

      const titleKey = normalizeTitleKey(book.judul);
      const coverKey = normalizeUrlKey(book.coverUrl);
      if (seenPhysicalIds.has(book.id)) continue;
      if (titleKey && seenPhysicalTitles.has(titleKey)) continue;
      if (coverKey && seenPhysicalCovers.has(coverKey)) continue;

      seenPhysicalIds.add(book.id);
      if (titleKey) seenPhysicalTitles.add(titleKey);
      if (coverKey) seenPhysicalCovers.add(coverKey);

      physicalItems.push({
        kind: 'fisik',
        id: book.id,
        title: book.judul,
        author: pengarang.find((p) => p.id === book.pengarangId)?.nama || 'Penulis SMASA',
        category: resolveBookKategoriName(book, kategori),
        year: String(book.tahunTerbit || 2024),
        coverUrl: book.coverUrl || '',
        isbn: book.isbn,
        book,
      });
    }

    const ebookItems: Array<{
      kind: 'ebook';
      id: string;
      title: string;
      author: string;
      category: string;
      year: string;
      coverUrl: string;
      ebook: VirtualEbookItem;
    }> = [];
    const seenEbookIds = new Set<string>();
    const seenEbookTitles = new Set<string>();
    const seenEbookCovers = new Set<string>();
    const seenEbookAttachments = new Set<string>();

    for (const ebook of virtualEbooksForShelf) {
      if (ebookItems.length >= 20) break;
      const itemKey = `ebook-${ebook.id}`;
      if (failedLatestCoverKeys[itemKey]) continue;
      if (!hasDisplayableBookCover(ebook.image, ebook.title)) continue;

      const titleKey = normalizeTitleKey(ebook.title);
      const coverKey = normalizeUrlKey(ebook.image);
      const attachKey = normalizeUrlKey(ebook.attachment || ebook.sourceUrl);
      if (seenEbookIds.has(ebook.id)) continue;
      if (titleKey && seenEbookTitles.has(titleKey)) continue;
      if (coverKey && seenEbookCovers.has(coverKey)) continue;
      if (attachKey && seenEbookAttachments.has(attachKey)) continue;

      seenEbookIds.add(ebook.id);
      if (titleKey) seenEbookTitles.add(titleKey);
      if (coverKey) seenEbookCovers.add(coverKey);
      if (attachKey) seenEbookAttachments.add(attachKey);

      ebookItems.push({
        kind: 'ebook',
        id: ebook.id,
        title: ebook.title,
        author: ebook.writer || 'Ruang Baca Virtual',
        category: ebook.category || 'E-Book Digital',
        year: String(ebook.published_year || '2025'),
        coverUrl: ebook.image || '',
        ebook,
      });
    }

    if (latestTab === 'fisik') return physicalItems.slice(0, 18);
    if (latestTab === 'ebook') return ebookItems.slice(0, 18);

    // Interleave digital terbaru & fisik terbaru tanpa duplikasi judul maupun cover di antara keduanya
    const merged: Array<(typeof physicalItems)[number] | (typeof ebookItems)[number]> = [];
    const seenCombinedTitles = new Set<string>();
    const seenCombinedCovers = new Set<string>();

    const tryPushUnique = (item?: (typeof physicalItems)[number] | (typeof ebookItems)[number]) => {
      if (!item || merged.length >= 18) return;
      const titleKey = normalizeTitleKey(item.title);
      const coverKey = normalizeUrlKey(item.coverUrl);
      if (titleKey && seenCombinedTitles.has(titleKey)) return;
      if (coverKey && seenCombinedCovers.has(coverKey)) return;
      if (titleKey) seenCombinedTitles.add(titleKey);
      if (coverKey) seenCombinedCovers.add(coverKey);
      merged.push(item);
    };

    const maxLen = Math.max(physicalItems.length, ebookItems.length);
    for (let i = 0; i < maxLen && merged.length < 18; i++) {
      tryPushUnique(ebookItems[i]);
      tryPushUnique(physicalItems[i]);
    }
    return merged;
  }, [buku, pengarang, kategori, virtualEbooksForShelf, latestTab, failedLatestCoverKeys]);

  // Only enable seamless looped track when there are enough unique books so the same book is never visible twice on screen
  const useSeamlessLatestLoop = latestShowcaseItems.length >= 10;

  const renderedLatestShowcaseItems = useMemo(() => {
    if (!useSeamlessLatestLoop) return latestShowcaseItems;
    return [...latestShowcaseItems, ...latestShowcaseItems];
  }, [latestShowcaseItems, useSeamlessLatestLoop]);

  // Smooth continuous auto-scroll for "Koleksi Terbaru" (pauses on hover, touch, focus, modal, or tab switch)
  useEffect(() => {
    if (
      activeSection !== 'beranda' ||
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

  // Handlers for filters that reset pagination
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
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

  // Filter & Urutkan Katalog OPAC
  const filteredBooks = buku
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

      // 5. Search query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const author = pengarang.find((p) => p.id === b.pengarangId)?.nama.toLowerCase() || '';
      const publisher = penerbit.find((p) => p.id === b.penerbitId)?.nama.toLowerCase() || '';
      return (
        b.judul.toLowerCase().includes(q) ||
        (b.subjudul && b.subjudul.toLowerCase().includes(q)) ||
        b.isbn.toLowerCase().includes(q) ||
        author.includes(q) ||
        publisher.includes(q)
      );
    })
    .sort((a, b) => {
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

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / ITEMS_PER_PAGE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredBooks.length);
  const paginatedBooks = filteredBooks.slice(startIndex, endIndex);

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
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F4F7FB] text-slate-900 flex flex-col font-sans">
      {/* 0. SLIM ANNOUNCEMENT TICKER (Non-sticky to preserve viewport budget) */}
      {settings.publikTampilkanRunningText !== false && settings.publikPengumumanRunning && (
        <div className="bg-[#072B5E] text-blue-100 text-[11px] py-1.5 px-4 flex items-center gap-3 border-b border-white/10 overflow-hidden">
          <span className="font-bold text-amber-300 shrink-0 tracking-wide">Info Layanan:</span>
          <div className="flex-1 overflow-hidden whitespace-nowrap">
            <div className="animate-marquee font-medium text-blue-100/90">
              {settings.publikPengumumanRunning}
            </div>
          </div>
        </div>
      )}

      {/* 1. INSTITUTIONAL ROYAL-BLUE TOP NAVIGATION BAR (Digilib Style — 3-Zone Contract) */}
      <header className="sticky top-0 z-40 bg-[#0B428A] text-white shadow-md border-b border-white/10 w-full">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 h-15 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Brand Identity (Single Clean Institutional Lockup) */}
          <button
            type="button"
            onClick={() => {
              setActiveSection('beranda');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 shrink-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg"
          >
            {settings.webLogoUrl ? (
              <img
                src={settings.webLogoUrl}
                alt="Logo Perpustakaan"
                className="w-9 h-9 object-contain rounded-lg bg-white p-1 shadow-xs shrink-0"
              />
            ) : (
              <LogoPerpustakaanSmasa size="sm" variant="dark" className="shrink-0" />
            )}
            <span className="font-extrabold text-sm sm:text-base tracking-tight text-white whitespace-nowrap shrink-0">
              {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveSection('beranda')}
              className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'beranda'
                  ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchScope('buku');
                setActiveSection('opac');
              }}
              className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'opac'
                  ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              Katalog OPAC
            </button>
            {settings.ruangBacaAktif !== false && (
              <button
                type="button"
                onClick={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                }}
                className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'ruangbaca'
                    ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                    : 'text-blue-100 hover:text-white hover:bg-white/10'
                }`}
              >
                Ruang Baca
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveSection('bukutamu')}
              className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'bukutamu'
                  ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              Buku Tamu
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchScope('cekpinjam');
                setActiveSection('cekpinjam');
              }}
              className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'cekpinjam'
                  ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              Cek Pinjam
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('info')}
              className={`px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'info'
                  ? 'bg-white text-[#0B428A] font-bold shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              Informasi
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {dbState.currentUser ? (
              <>
                <button
                  type="button"
                  onClick={onGoToAdmin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-[#0B428A] hover:bg-blue-50 rounded-lg text-xs font-bold shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  title="Buka Dashboard / Layanan Mandiri"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span className="truncate max-w-[130px]">
                    {['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(dbState.currentUser.role)
                      ? dbState.currentUser.nama.split(' ')[0]
                      : `Dashboard`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => db.logout()}
                  className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Keluar"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onGoToLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/12 hover:bg-white/22 text-white border border-white/25 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer"
                title="Masuk ke Akun Perpustakaan"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. COMPACT INSTITUTIONAL HERO BANNER + OVERLAPPING FLOATING SEARCH CARD */}
      <section className="relative w-full">
        {/* Full-Bleed Architectural Library Backdrop */}
        <div className="relative h-[190px] sm:h-[215px] lg:h-[235px] w-full overflow-hidden bg-[#0B428A]">
          <img
            src={heroPerpusSmasaImg}
            alt="Ruang Perpustakaan SMA Negeri 1 Kudus"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          {/* Measured Royal-Blue Editorial Scrim for crisp WCAG AA contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#082E63]/82 via-[#0F478E]/68 to-[#093268]/86" />

          {/* Centered Institutional Display Lockup (Generous breathing room above search card) */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pt-3 pb-13 sm:pb-14">
            <p className="text-[11px] sm:text-xs font-semibold text-blue-200 tracking-wide mb-1">
              {settings.tagline || 'Bersinergi · Berinovasi · Berprestasi'}
            </p>
            <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-white drop-shadow-sm leading-tight text-balance">
              {settings.ktaInisialLogo ? `ePerpus ${settings.ktaInisialLogo}` : 'ePerpus SMASA'}
            </h1>
            <p className="text-[11px] sm:text-xs text-blue-100/90 mt-1.5 max-w-xl font-medium line-clamp-1">
              {settings.publikHeroDeskripsi && !/cbt\s*ugm/i.test(settings.publikHeroDeskripsi)
                ? settings.publikHeroDeskripsi
                : 'Katalog OPAC Buku Fisik, Ruang Baca Virtual E-Book & Layanan Mandiri Pemustaka'}
            </p>
          </div>
        </div>

        {/* Floating Overlapping Search Card (Centered across hero bottom edge) */}
        <div className="w-full max-w-3xl mx-auto px-4 -mt-11 sm:-mt-12 relative z-20">
          <form
            onSubmit={handleHeroSearchSubmit}
            className="bg-white rounded-2xl shadow-[0_12px_32px_-8px_rgba(11,66,138,0.22)] border border-slate-200/90 overflow-hidden"
          >
            {/* Segmented Mode Tabs inside Search Card */}
            <div className="flex items-center gap-1.5 px-3.5 pt-2.5 pb-2 border-b border-slate-100 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  searchScope === 'buku'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Katalog OPAC</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  searchScope === 'ebook'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>Ruang Baca Virtual</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchScope('cekpinjam');
                  setActiveSection('cekpinjam');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  searchScope === 'cekpinjam'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Cek Peminjaman</span>
              </button>
            </div>

            {/* Clean Search Input Row */}
            <div className="flex items-center px-3.5 py-2 gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={
                  searchScope === 'cekpinjam'
                    ? 'Masukkan Nomor Anggota, NIS / NIP, atau Nama untuk cek peminjaman...'
                    : searchScope === 'ebook'
                    ? 'Masukkan judul e-book, mata pelajaran, atau penulis di Ruang Baca Virtual...'
                    : 'Masukkan kata kunci judul buku, penulis, atau ISBN di Katalog OPAC...'
                }
                className="w-full py-1 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-transparent focus:outline-none font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  title="Hapus kata kunci"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-1.5 bg-[#0B428A] hover:bg-[#093570] text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searchScope === 'cekpinjam' ? 'Cek Status' : 'Cari'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 3. MOBILE SECTION TABS (Only visible on < lg) */}
      <div className="lg:hidden mt-4 px-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-semibold text-slate-600">
          {[
            { id: 'beranda' as const, label: 'Beranda' },
            { id: 'opac' as const, label: 'Katalog OPAC' },
            ...(settings.ruangBacaAktif !== false ? [{ id: 'ruangbaca' as const, label: 'Ruang Baca' }] : []),
            { id: 'bukutamu' as const, label: 'Buku Tamu' },
            { id: 'cekpinjam' as const, label: 'Cek Pinjam' },
            { id: 'requestbuku' as const, label: 'Request Buku' },
            { id: 'info' as const, label: 'Informasi' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-[#0B428A] text-white font-bold shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. MAIN CONTENT AREA */}
      <main id="main-portal-content" className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 pt-6 pb-10 flex-1 min-w-0 overflow-x-clip">
        {/* Smooth Sliding Quick Switcher between Katalog Fisik (OPAC) & Ruang Baca Virtual */}
        {(activeSection === 'opac' || activeSection === 'ruangbaca') && settings.ruangBacaAktif !== false && (
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Beralih antara Katalog Fisik dan Ruang Baca Virtual"
              className="relative inline-grid grid-cols-2 p-1 bg-white border border-slate-200/90 rounded-2xl shadow-xs w-full sm:w-auto sm:min-w-[360px]"
            >
              {/* Smooth sliding indicator */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-[#0B428A] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  activeSection === 'ruangbaca' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'opac'}
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                }}
                className={`relative z-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors duration-200 whitespace-nowrap cursor-pointer ${
                  activeSection === 'opac' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Katalog Fisik (OPAC)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'ruangbaca'}
                onClick={() => {
                  setSearchScope('ebook');
                  setRuangBacaInitialSource('ALL');
                  setActiveSection('ruangbaca');
                }}
                className={`relative z-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors duration-200 whitespace-nowrap cursor-pointer ${
                  activeSection === 'ruangbaca' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5 shrink-0" />
                <span>Ruang Baca Virtual</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('beranda')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B428A] transition-colors self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        )}

        <div key={activeSection} className={sectionTransitionClass}>
        {/* ============================================================ */}
        {/* SECTION: BERANDA (HALAMAN UTAMA)                             */}
        {/* ============================================================ */}
        {activeSection === 'beranda' && (
          <div className="space-y-8">
            {/* A. COMPACT 4-COLUMN INSTITUTIONAL KPI STRIP */}
            <section aria-label="Statistik Perpustakaan" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              <button
                type="button"
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-300 transition-all flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                    {(buku.length + virtualEbooksForShelf.length).toLocaleString('id-ID')}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-0.5 truncate">Judul Koleksi</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSearchScope('buku');
                  setActiveSection('opac');
                  const el = document.getElementById('main-portal-content');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                    {eksemplar.length.toLocaleString('id-ID')}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-0.5 truncate">Eksemplar</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('cekpinjam')}
                className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-300 transition-all flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                    {anggota.length.toLocaleString('id-ID')}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-0.5 truncate">Anggota</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('bukutamu')}
                className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-violet-300 transition-all flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                    {kunjungan.length.toLocaleString('id-ID')}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-0.5 truncate">Pengunjung</div>
                </div>
              </button>
            </section>

            {/* B. KOLEKSI TERBARU (Elevated Above the Fold Right Below KPI Strip) */}
            <section aria-labelledby="koleksi-terbaru-heading" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 id="koleksi-terbaru-heading" className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    Koleksi Terbaru
                  </h2>
                  <div className="w-11 h-1 bg-[#1D5FD6] rounded-full mt-1.5" />
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {/* Interactive Segmented Filter */}
                  <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-2xs">
                    {[
                      { id: 'semua' as const, label: 'Semua' },
                      { id: 'fisik' as const, label: 'Buku Fisik' },
                      { id: 'ebook' as const, label: 'E-Book Virtual' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setLatestTab(t.id)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          latestTab === t.id
                            ? 'bg-[#0B428A] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Horizontal Scroll & Auto-Play Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsLatestAutoPlay((prev) => !prev)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isLatestAutoPlay
                          ? 'bg-white border-slate-200 hover:border-blue-300 hover:text-[#0B428A] text-slate-700'
                          : 'bg-[#0B428A] border-[#0B428A] text-white hover:bg-[#09346E]'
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
                      className="hidden sm:flex w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:text-[#0B428A] text-slate-600 items-center justify-center transition-colors cursor-pointer"
                      aria-label="Geser ke kiri"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScrollLatestShelf('right')}
                      className="hidden sm:flex w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:text-[#0B428A] text-slate-600 items-center justify-center transition-colors cursor-pointer"
                      aria-label="Geser ke kanan"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                key={latestTab}
                ref={latestShelfRef}
                onMouseEnter={() => setIsLatestShelfPaused(true)}
                onMouseLeave={() => setIsLatestShelfPaused(false)}
                onTouchStart={() => setIsLatestShelfPaused(true)}
                onTouchEnd={() => setIsLatestShelfPaused(false)}
                onFocus={() => setIsLatestShelfPaused(true)}
                onBlur={() => setIsLatestShelfPaused(false)}
                className="flex gap-3.5 overflow-x-auto pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden catalog-enter-fade"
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
                    className="w-[152px] sm:w-[166px] shrink-0 bg-white rounded-2xl border border-slate-200/80 p-2.5 shadow-xs hover:shadow-lg hover:-translate-y-1 hover:border-blue-300 transition-all text-left flex flex-col cursor-pointer group"
                  >
                    <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 mb-2.5 shadow-2xs ring-1 ring-black/5">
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
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#0B428A] transition-colors">
                      {item.title}
                    </h3>
                    <div className="mt-auto pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                      <span className="truncate">{item.kind === 'ebook' ? 'E-Book' : item.author}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 tabular-nums">{item.year}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* C. JELAJAH KOLEKSI (Signature Asymmetric Navy Feature Card + 2x3 White Category Grid) */}
            <section aria-labelledby="jelajah-koleksi-heading" className="space-y-4">
              <div>
                <h2 id="jelajah-koleksi-heading" className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                  Jelajah Koleksi
                </h2>
                <div className="w-11 h-1 bg-[#1D5FD6] rounded-full mt-1.5" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                {/* Left Feature Card */}
                <div className="lg:col-span-5 bg-gradient-to-br from-[#0F3F8C] via-[#134BA3] to-[#0B2D66] rounded-2xl p-6 sm:p-7 text-white relative overflow-hidden flex flex-col justify-between shadow-md">
                  <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-white/6 pointer-events-none" />
                  <div className="absolute -bottom-16 -left-10 w-44 h-44 rounded-full bg-blue-400/10 pointer-events-none" />

                  <div className="relative z-10 space-y-3.5">
                    <div className="w-11 h-11 rounded-full bg-white/15 border border-white/15 flex items-center justify-center">
                      <Layers className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                      Jelajahi Koleksi
                    </h3>
                    <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                      {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} menyediakan beragam koleksi dan layanan terpadu — mulai dari Katalog OPAC buku fisik di rak, Ruang Baca Virtual e-book digital, hingga layanan mandiri pemustaka untuk mendukung prestasi akademik Anda.
                    </p>
                  </div>

                  <div className="relative z-10 pt-5 mt-5 border-t border-white/15 flex flex-wrap items-center gap-3">
                    {!dbState.currentUser && (
                      <button
                        type="button"
                        onClick={() => setIsDaftarModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#0B428A] hover:bg-blue-50 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Daftar Mandiri</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRuangBacaInitialSource('ALL');
                        setActiveSection('ruangbaca');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-100 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Buka Ruang Baca Virtual</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Right Balanced 2 + 3 Interactive Collection Grid */}
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-6 gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKategori('ALL');
                      setSearchScope('buku');
                      setActiveSection('opac');
                      const el = document.getElementById('main-portal-content');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="sm:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#2563EB] text-white flex items-center justify-center mb-2.5 shadow-xs group-hover:scale-105 transition-transform">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">Katalog OPAC</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Koleksi buku fisik</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRuangBacaInitialSource('ALL');
                      setActiveSection('ruangbaca');
                    }}
                    className="sm:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:border-emerald-300 hover:-translate-y-0.5 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#16A34A] text-white flex items-center justify-center mb-2.5 shadow-xs group-hover:scale-105 transition-transform">
                      <BookMarked className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">Ruang Baca Virtual</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Koleksi e-book digital</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('bukutamu')}
                    className="sm:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:border-amber-300 hover:-translate-y-0.5 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#F59E0B] text-white flex items-center justify-center mb-2.5 shadow-xs group-hover:scale-105 transition-transform">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">Buku Tamu</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Presensi kunjungan</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('cekpinjam')}
                    className="sm:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:border-rose-300 hover:-translate-y-0.5 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#E11D48] text-white flex items-center justify-center mb-2.5 shadow-xs group-hover:scale-105 transition-transform">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">Cek Pinjaman</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Status sirkulasi</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('requestbuku')}
                    className="col-span-2 sm:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col items-center justify-center text-center shadow-xs hover:shadow-md hover:border-sky-300 hover:-translate-y-0.5 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#0284C7] text-white flex items-center justify-center mb-2.5 shadow-xs group-hover:scale-105 transition-transform">
                      <MessageSquarePlus className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">Request Buku</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Usulan pengadaan</div>
                  </button>
                </div>
              </div>
            </section>

            {/* D & E. BUKU TERPOPULER, PEMUSTAKA TERAKTIF & INFO LAYANAN */}
            <PortalBerandaExtras
              buku={buku}
              eksemplar={eksemplar}
              pengarang={pengarang}
              kategori={kategori}
              peminjaman={peminjaman}
              kunjungan={kunjungan}
              anggota={anggota}
              settings={settings}
              ebookCount={virtualEbooksForShelf.length}
              requestBukuCount={requestBuku.length}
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
            />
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

            {/* Filter Bar: Inline Search, Category Tabs, DDC, Sorting & View Toggle */}
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              {/* Inline OPAC Search Input */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Cari judul buku, penulis, penerbit, ISBN, atau klasifikasi DDC di Katalog OPAC..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:outline-blue-600 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Hapus pencarian"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Category Filter Buttons */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider mr-1">
                  Kategori:
                </span>
                <button
                  onClick={() => handleCategoryChange('ALL')}
                  className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                    selectedKategori === 'ALL'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua ({buku.length})
                </button>
                {kategori.map((k, idx) => {
                  const count = buku.filter((b) => resolveBookKategoriId(b, kategori) === k.id).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={`${k.id}-${idx}`}
                      onClick={() => handleCategoryChange(k.id)}
                      className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                        selectedKategori === k.id
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {k.nama} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Secondary Filter Row: DDC, Available Only, Sorting, and View Toggle */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  {/* DDC Classification Dropdown */}
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium">Klasifikasi DDC:</span>
                    <select
                      value={selectedDdc}
                      onChange={(e) => handleDdcChange(e.target.value)}
                      className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800"
                    >
                      <option value="ALL">Semua Kelas DDC</option>
                      <option value="0">000 - Karya Umum / Komputer</option>
                      <option value="1">100 - Filsafat & Psikologi</option>
                      <option value="2">200 - Agama</option>
                      <option value="3">300 - Ilmu Sosial</option>
                      <option value="4">400 - Bahasa</option>
                      <option value="5">500 - Sains Murni / IPA</option>
                      <option value="6">600 - Teknologi / Terapan</option>
                      <option value="7">700 - Kesenian & Olahraga</option>
                      <option value="8">800 - Kesusastraan / Novel</option>
                      <option value="9">900 - Sejarah & Geografi</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Sorting dropdown */}
                  <div className="flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-500 font-medium">Urutkan:</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800"
                    >
                      <option value="populer">Foto Asli &amp; Populer</option>
                      <option value="terbaru">Terbaru Ditambahkan</option>
                      <option value="judul">Judul (A - Z)</option>
                      <option value="tersedia">Ketersediaan Terbanyak</option>
                    </select>
                  </div>

                  {/* View Mode Toggle: Grid vs List */}
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                    <button
                      onClick={() => setViewMode('grid')}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white text-blue-700 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                      title="Tampilan Grid Kartu"
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setViewMode('list')}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        viewMode === 'list'
                          ? 'bg-white text-blue-700 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                      title="Tampilan List Baris"
                    >
                      <List className="w-4 h-4" />
                    </button>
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


                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedKategori('ALL');
                    setSelectedDdc('ALL');
                    setFilterOnlyAvailable(false);
                    setCurrentPage(1);
                  }}
                  className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Reset Semua Filter
                </button>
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
              <RuangBacaVirtualSibi
                externalSearchQuery={searchQuery}
                initialSourceFilter={ruangBacaInitialSource}
                settings={settings}
                currentUser={dbState.currentUser || undefined}
                userRole={dbState.currentUser?.role}
                isStudent={dbState.currentUser?.role === 'SISWA'}
                hideSourceFilter
              />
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
                    Untuk membaca dan mengunduh koleksi buku elektronik resmi dari{' '}
                    <strong>SIBI Kemendikdasmen (buku.kemendikdasmen.go.id)</strong>, silakan{' '}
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
        {/* SECTION: BUKU TAMU DIGITAL (PRESENSI MANDIRI KIOSK)          */}
        {/* ============================================================ */}
        {activeSection === 'bukutamu' && (
          <div className="w-full space-y-6">
            <BukuTamuKiosk dbState={dbState} isAdmin={false} isAdminOrPetugas={false} />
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
                    <div className="font-bold text-blue-950 text-[11px] uppercase tracking-wider">
                      1. Identitas Pengusul (Siswa / Guru / Tendik / Pengunjung)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          NIS / NIP / No. Anggota (Opsional)
                        </label>
                        <input
                          type="text"
                          value={reqIdentitas}
                          onChange={(e) => handlePublicLookupIdentity(e.target.value)}
                          placeholder="Ketik NIS/NIP untuk isi otomatis..."
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Status Pengusul *
                        </label>
                        <select
                          value={reqJenisPengusul}
                          onChange={(e) => setReqJenisPengusul(e.target.value as JenisAnggota)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-blue-500"
                        >
                          <option value="Siswa">Siswa</option>
                          <option value="Guru">Guru</option>
                          <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                          <option value="Umum">Umum / Tamu</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Nama Lengkap Pengusul *
                        </label>
                        <input
                          type="text"
                          required
                          value={reqNamaPengusul}
                          onChange={(e) => setReqNamaPengusul(e.target.value)}
                          placeholder="Nama lengkap Anda..."
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Kelas / Jabatan / Unit
                        </label>
                        <input
                          type="text"
                          value={reqKelasJabatan}
                          onChange={(e) => setReqKelasJabatan(e.target.value)}
                          placeholder="Contoh: XI MIPA 1 / Guru Biologi"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-blue-500"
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
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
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
        {/* SECTION: INFORMASI LAYANAN PERPUSTAKAAN                      */}
        {/* ============================================================ */}
        {activeSection === 'info' && (
          <div className="w-full max-w-6xl mx-auto space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
              {/* Profile Card Header */}
              <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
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
                <div>
                  <h3 className="font-black text-xl text-slate-950">
                    {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {settings.namaSekolah || 'SMA Negeri 1 Kudus'} • NPSN: {settings.npsn || '20317540'}
                  </p>
                  <p className="text-[11px] text-blue-700 font-bold italic mt-0.5">
                    "{settings.tagline || 'Bersinergi • Berinovasi • Berprestasi'}"
                  </p>
                </div>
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

              {/* Service Specs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">Waktu Layanan</div>
                  <div className="font-extrabold text-slate-900 text-sm mt-1">
                    {settings.publikJamLayanan || 'Senin - Jumat'}
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {settings.publikJamLayananDetail || '07.00 - 16.00 WIB'}
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">Batas Pinjam Koleksi</div>
                  <div className="font-extrabold text-slate-900 text-sm mt-1">
                    {settings.maksimalBukuPinjam || 3} Buku / Anggota
                  </div>
                  <div className="text-slate-600 mt-0.5">Masa pinjam {settings.lamaPeminjamanHari || 7} hari</div>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">Bantuan & Kontak</div>
                  <div className="font-extrabold text-slate-900 text-sm mt-1 flex items-center gap-1.5">
                    {settings.publikWhatsappHelpdesk ? (
                      <a
                        href={`https://wa.me/${settings.publikWhatsappHelpdesk.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-700 hover:underline flex items-center gap-1"
                      >
                        <span>WA: {settings.publikWhatsappHelpdesk}</span>
                      </a>
                    ) : (
                      <span>{settings.telepon}</span>
                    )}
                  </div>
                  <div className="text-slate-600 mt-0.5">{settings.publikInstagram || settings.email}</div>
                </div>
              </div>

              {/* Library Rules */}
              <div className="space-y-3 pt-2">
                <h4 className="font-black text-sm text-slate-900 uppercase tracking-wide">
                  Tata Tertib & Peraturan Perpustakaan {settings.namaSekolah || 'SMASA Kudus'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                  {(settings.publikTataTertib && settings.publikTataTertib.length > 0
                    ? settings.publikTataTertib
                    : [
                        'Semua siswa, guru, dan tenaga kependidikan SMASA Kudus secara otomatis memiliki hak akses peminjaman koleksi.',
                        'Peminjaman mandiri maksimal 3 eksemplar buku selama 7 hari kalender dan dapat diperpanjang 1 kali secara mandiri.',
                        'Wajib menjaga ketertiban, kebersihan, dan kesopanan saat berkunjung ke ruangan perpustakaan.',
                        'Keterlambatan pengembalian buku dikenakan denda sesuai ketentuan sekolah. Buku rusak atau hilang wajib diperbaiki atau diganti judul yang sama.',
                      ]
                  ).map((rule, idx) => (
                    <div key={idx} className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900">{idx + 1}. Ketentuan Layanan</div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {rule}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Leadership info */}
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <div>
                  <strong>Kepala SMA Negeri 1 Kudus:</strong> {settings.kepalaSekolah} (NIP. {settings.nipKepalaSekolah})
                </div>
                <div>
                  <strong>Kepala Perpustakaan:</strong> {settings.kepalaPerpustakaan}
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </main>

      {/* 5. BOOK DETAIL MODAL (TAMPILAN LENGKAP KATALOG PUBLIK) */}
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

      {/* 6. VIRTUAL E-BOOK DETAIL MODAL (RUANG BACA VIRTUAL PREVIEW) */}
      {selectedVirtualEbook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl text-white relative">
            {/* Header with gradient */}
            <div className="bg-gradient-to-r from-teal-900 via-blue-900 to-indigo-900 p-5 sm:p-6 border-b border-white/10 relative">
              <button
                type="button"
                onClick={() => setSelectedVirtualEbook(null)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-black/40 hover:bg-black/60 text-white/80 hover:text-white transition-colors cursor-pointer"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Ruang Baca Virtual • E-Book Digital</span>
                </span>
                <span className="text-xs text-slate-300">
                  {selectedVirtualEbook.published_year || '2024'}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black leading-snug text-white pr-6">
                {selectedVirtualEbook.title}
              </h3>
              <p className="text-xs text-teal-200 mt-1">
                {selectedVirtualEbook.writer || 'Penulis Literasi'} • {selectedVirtualEbook.publisher || 'Perpustakaan'}
              </p>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto">
              <div className="flex gap-4">
                <div className="w-24 sm:w-28 h-34 sm:h-40 rounded-xl overflow-hidden shrink-0 shadow-lg border border-white/15 bg-slate-800">
                  <BookCover
                    coverUrl={selectedVirtualEbook.image}
                    pdfUrl={selectedVirtualEbook.attachment}
                    title={selectedVirtualEbook.title}
                    author={selectedVirtualEbook.writer}
                    category={selectedVirtualEbook.category}
                    size="md"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold block text-[11px]">Kategori / Subjek:</span>
                    <p className="text-slate-200 font-bold">{selectedVirtualEbook.category || 'Literasi Umum'}</p>
                  </div>
                  {selectedVirtualEbook.description && (
                    <div>
                      <span className="text-slate-400 font-semibold block text-[11px]">Ringkasan / Sinopsis:</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed line-clamp-4 mt-0.5">
                        {selectedVirtualEbook.description}
                      </p>
                    </div>
                  )}
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                      <Check className="w-3.5 h-3.5" />
                      <span>E-Book Resmi • Siap Baca & Unduh</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 sm:p-5 bg-slate-950/90 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedVirtualEbook(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-all cursor-pointer"
              >
                Tutup
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedVirtualEbook(null);
                  setActiveSection('ruangbaca');
                  const el = document.getElementById('ruangbaca-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-500 hover:to-blue-500 text-white text-xs font-black shadow-lg shadow-teal-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Buka di Ruang Baca Virtual</span>
              </button>

              {(selectedVirtualEbook.attachment || selectedVirtualEbook.sourceUrl) && (
                <a
                  href={selectedVirtualEbook.attachment || selectedVirtualEbook.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Dokumen PDF</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sync Katalog Modal */}
      {isSyncModalOpen && (
        <SyncKatalogModal
          isOpen={isSyncModalOpen}
          onClose={() => setIsSyncModalOpen(false)}
          onSuccess={(msg) => {
            setSyncSuccessMsg(msg);
            setTimeout(() => setSyncSuccessMsg(''), 6000);
          }}
        />
      )}

      {/* Modal Pendaftaran Akun Mandiri Pemustaka */}
      {isDaftarModalOpen && (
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
      )}

      {/* 6. STRUCTURED 3-COLUMN INSTITUTIONAL PUBLIC FOOTER */}
      <footer className="bg-white border-t border-slate-200 mt-auto text-slate-600 w-full">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-8">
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
            </div>

            {/* Column 2: Quick Links */}
            <div className="md:col-span-4 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-900">Tautan Cepat</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  { id: 'beranda' as const, label: 'Beranda' },
                  { id: 'opac' as const, label: 'Katalog OPAC' },
                  ...(settings.ruangBacaAktif !== false
                    ? [{ id: 'ruangbaca' as const, label: 'Ruang Baca Virtual' }]
                    : []),
                  { id: 'bukutamu' as const, label: 'Buku Tamu' },
                  { id: 'cekpinjam' as const, label: 'Cek Pinjaman' },
                  { id: 'requestbuku' as const, label: 'Request Buku' },
                  { id: 'info' as const, label: 'Informasi Layanan' },
                ].map((link) => (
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

          <div className="mt-7 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              © {new Date().getFullYear()}{' '}
              {settings.namaPerpustakaan || settings.namaSekolah || 'Perpustakaan SMA Negeri 1 Kudus'}
            </span>
            <span>Portal Layanan Perpustakaan Digital</span>
          </div>
        </div>
      </footer>

      <FloatingChatButton currentUser={dbState.currentUser} isPublic={true} />
    </div>
  );
};
