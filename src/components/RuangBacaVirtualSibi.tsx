import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  BookOpen,
  Download,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Sparkles,
  RefreshCw,
  FileText,
  GraduationCap,
  Users,
  Layers,
  Eye,
  Maximize2,
  Minimize2,
  Filter,
  Library,
  Landmark,
  Image as ImageIcon,
  Check,
  Loader2,
  Tag,
  Copy,
  Sun,
  Moon,
  Type,
  FileDown,
  AlertTriangle,
  AlertCircle,
  Globe,
  BarChart3,
  PlusCircle,
  Trophy,
  LayoutGrid,
  List,
  Plus,
  Building,
  Calendar,
  MapPin,
  User as UserIcon,
  Headphones,
  Edit3,
  Trash2,
  Printer,
  FileSpreadsheet,
  Upload,
  Table,
  RotateCcw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BookCover, hasRealBookCover } from './BookCover';
import { ProgressivePdfReader } from './ProgressivePdfReader';
import { EpubReader } from './EpubReader';
import { formatDriveCoverUrl, loadPdfJs, prewarmPdfUrl } from '../services/pdfThumbnailService';
import { loadSibiCatalogCached, getSibiCatalogSnapshot } from '../services/sibiCatalogCache';
import { recordBookSearch } from '../utils/searchTracker';
import { prepareSensitiveQuery, scoreSensitiveMatch } from '../utils/sensitiveSearch';
import { isFlipbookUrl, normalizeFlipbookEmbedUrl } from '../utils/karyaEmbedHelper';
import { Settings, User, UserRole, CustomEbookRuangBaca } from '../types';
import { db } from '../services/db';
import { RuangBacaBulkImportSection } from './RuangBacaBulkImportSection';
import { RuangBacaExportImportSection } from './RuangBacaExportImportSection';
import { RuangBacaCollectionTable } from './RuangBacaCollectionTable';
import { RuangBacaCollectionPrintModal } from './RuangBacaCollectionPrintModal';
import { resolveBookDdc, DDC_MAIN_CLASSES } from '../utils/ddcHelper';
import { RuangBacaManualAddModal } from './RuangBacaManualAddModal';
import { RuangBacaAutoSyncModal } from './RuangBacaAutoSyncModal';
import { RuangBacaStatsModal } from './RuangBacaStatsModal';
import {
  PRESET_SEJARAH_INDONESIA,
  SEJARAH_INDONESIA_SERIES,
  SEJARAH_DRIVE_FOLDER_URL,
} from '../data/sejarahIndonesiaPresets';
import { HorizontalSubmenuBar } from './HorizontalSubmenuBar';

let sibiBooksMemoryCache: { books: SibiBook[]; ts: number } | null = null;
const SIBI_CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const sessionAttemptedCoverIds = new Set<string>();

// Client-side helper to strip all complex formatting (HTML tags, CSS, scripts, binary artifacts)
export function stripComplexFormatting(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#038;|&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return !isNaN(code) ? String.fromCharCode(code) : '';
    })
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

export interface SibiBook {
  id: string;
  title: string;
  slug: string;
  image: string;
  attachment: string;
  description: string;
  published_year: string;
  class: string;
  level: string;
  writer: string;
  reviewer: string;
  ilustrator: string;
  editor: string;
  publisher: string;
  subject: string;
  isbn: string;
  curriculum: string;
  type: string;
  category: string;
  book_type: string;
  sibiUrl: string;
  source?: 'SIBI' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'DRIVE_EBOOK' | 'DRIVE_EBOOK_INTL' | 'ROWLAND' | 'SMADA' | 'UIMEDAN' | 'KEMENDIKDASMEN' | 'SEKOLAH' | 'EBOOK_SUNNAH' | 'CBT_UGM';
  isCustom?: boolean;
  ddc?: string;
  accessCount?: number;
}

export type UnifiedTopicCategoryId =
  | 'ALL'
  | 'NOVEL_SASTRA'
  | 'MIPA_SAINS'
  | 'SOSIAL_HUMANIORA'
  | 'BAHASA'
  | 'AGAMA_PANCASILA'
  | 'INFORMATIKA'
  | 'FILSAFAT_BIOGRAFI'
  | 'BANK_SOAL'
  | 'SENI_PRAKARYA_PJOK'
  | 'LITERASI_UMUM';

interface UnifiedTopicCategoryDef {
  id: UnifiedTopicCategoryId;
  label: string;
  shortLabel: string;
  badgeClass: string;
  activeClass: string;
}

const UNIFIED_TOPIC_CATEGORIES: UnifiedTopicCategoryDef[] = [
  {
    id: 'ALL',
    label: 'Semua Kategori',
    shortLabel: 'Semua',
    badgeClass: 'bg-slate-100 text-slate-700',
    activeClass: 'bg-slate-900 text-white shadow-xs',
  },
  {
    id: 'NOVEL_SASTRA',
    label: 'Novel, Fiksi & Sastra',
    shortLabel: 'Novel & Sastra',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
    activeClass: 'bg-fuchsia-600 text-white shadow-xs',
  },
  {
    id: 'MIPA_SAINS',
    label: 'Matematika & Sains (IPA, Fisika, Kimia, Biologi)',
    shortLabel: 'MIPA & Sains',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    activeClass: 'bg-emerald-600 text-white shadow-xs',
  },
  {
    id: 'SOSIAL_HUMANIORA',
    label: 'Sejarah, Ekonomi & Sosial (IPS, Geografi, Sosiologi)',
    shortLabel: 'Sosial & Sejarah',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    activeClass: 'bg-amber-600 text-white shadow-xs',
  },
  {
    id: 'BAHASA',
    label: 'Bahasa Indonesia, Inggris & Asing',
    shortLabel: 'Bahasa',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    activeClass: 'bg-sky-600 text-white shadow-xs',
  },
  {
    id: 'AGAMA_PANCASILA',
    label: 'Pendidikan Agama & Pancasila (PPKn)',
    shortLabel: 'Agama & PPKn',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    activeClass: 'bg-teal-600 text-white shadow-xs',
  },
  {
    id: 'INFORMATIKA',
    label: 'Informatika, Komputer & Teknologi',
    shortLabel: 'Informatika & TIK',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    activeClass: 'bg-indigo-600 text-white shadow-xs',
  },
  {
    id: 'FILSAFAT_BIOGRAFI',
    label: 'Filsafat, Biografi Tokoh & Psikologi',
    shortLabel: 'Filsafat & Biografi',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    activeClass: 'bg-purple-600 text-white shadow-xs',
  },
  {
    id: 'BANK_SOAL',
    label: 'Bank Soal, UTBK, SNBT & Olimpiade',
    shortLabel: 'Bank Soal & UTBK',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    activeClass: 'bg-rose-600 text-white shadow-xs',
  },
  {
    id: 'SENI_PRAKARYA_PJOK',
    label: 'Seni Budaya, Prakarya, Kewirausahaan & PJOK',
    shortLabel: 'Seni, KWU & PJOK',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    activeClass: 'bg-orange-600 text-white shadow-xs',
  },
  {
    id: 'LITERASI_UMUM',
    label: 'Literasi Nonteks, Tematik & Umum',
    shortLabel: 'Literasi & Umum',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    activeClass: 'bg-blue-600 text-white shadow-xs',
  },
];

// Classify any book from SIBI, SMAN 2 PPU, UI Medan, Rowland Pasaribu, or Sekolah into a unified topic category
export function getUnifiedBookCategory(b: SibiBook): Exclude<UnifiedTopicCategoryId, 'ALL'> {
  const s = `${b.subject || ''} ${b.category || ''}`.toLowerCase();
  const t = `${b.title || ''} ${b.writer || ''}`.toLowerCase();
  const combined = `${s} ${t}`;

  // 1. Bank Soal, UTBK, SNBT, Olimpiade
  if (
    s.includes('bank soal') ||
    s.includes('utbk') ||
    /\b(bank soal|utbk|snbt|sbmptn|olimpiade|osn|try out|tryout|kumpulan soal|bedah soal|wangsit)\b/i.test(
      t
    )
  ) {
    return 'BANK_SOAL';
  }

  // 2. Novel, Fiksi & Sastra
  if (
    s.includes('novel') ||
    s.includes('fiksi') ||
    s.includes('sastra') ||
    s.includes('karya terjemahan') ||
    /\b(novel|cerpen|puisi|antologi|romansa|hikayat|dongeng|tere liye|pramoedya|andrea hirata|fiersa besari|dee lestari|sapardi|ahmad tohari|habiburrahman|boychandra|boy chandra|eka kurniawan|leila s\. chudori|nh\. dini|kahlil gibran|agatha christie|sherlock holmes)\b/i.test(
      combined
    )
  ) {
    return 'NOVEL_SASTRA';
  }

  // 3. Informatika, Komputer & Teknologi
  if (
    s.includes('informatika') ||
    s.includes('komputer') ||
    s.includes('teknologi_informatika') ||
    /\b(informatika|komputer|pemrograman|coding|algoritma|jaringan komputer|basis data|rekayasa perangkat lunak|multimedia|artificial intelligence|cyber|tik)\b/i.test(
      combined
    )
  ) {
    return 'INFORMATIKA';
  }

  // 4. Matematika & Sains (MIPA)
  if (
    s.includes('matematika') ||
    s.includes('biologi') ||
    s.includes('fisika') ||
    s.includes('kimia') ||
    s.includes('ipa') ||
    /\b(matematika|biologi|fisika|kimia|kalkulus|aljabar|geometri|statistika|trigonometri|genetika|ekologi|termokimia|mekanika|astronomi|ilmu pengetahuan alam)\b/i.test(
      combined
    )
  ) {
    return 'MIPA_SAINS';
  }

  // 5. Pendidikan Agama & Pancasila (PPKn)
  if (
    b.id.startsWith('EBS-') ||
    b.source === 'EBOOK_SUNNAH' ||
    s.includes('ebook sunnah') ||
    s.includes('agama') ||
    s.includes('kepercayaan') ||
    s.includes('pancasila') ||
    s.includes('kewarganegaraan') ||
    /\b(pendidikan agama|agama islam|agama kristen|agama katolik|agama hindu|agama buddha|agama khonghucu|pancasila|ppkn|kewarganegaraan|al-qur'an|hadis|hadits|akidah|aqidah|fikih|fiqih|sirah|tarikh|tauhid|adab|akhlak|tazkiyatun|dzikir)\b/i.test(
      combined
    )
  ) {
    return 'AGAMA_PANCASILA';
  }

  // 6. Bahasa Indonesia, Inggris & Asing
  if (
    s.includes('bahasa') ||
    /\b(bahasa indonesia|bahasa inggris|bahasa arab|bahasa jepang|bahasa jerman|bahasa prancis|bahasa mandarin|bahasa sunda|bahasa jawa|english|grammar|toefl|ielts|linguistik|kamus)\b/i.test(
      combined
    )
  ) {
    return 'BAHASA';
  }

  // 7. Filsafat, Biografi Tokoh & Psikologi
  if (
    s.includes('filsafat') ||
    s.includes('biografi') ||
    s.includes('psikologi') ||
    /\b(filsafat|biografi|autobiografi|psikologi|logika|etika|epistemologi|metafisika|eksistensialisme|stoikisme|pemikiran|soekarno|hatta|tan malaka|syahrir|kihajar dewantara|kartini|gus dur|habibie|plato|aristoteles|nietzsche|karl marx|foucault|sartre|freud)\b/i.test(
      combined
    )
  ) {
    return 'FILSAFAT_BIOGRAFI';
  }

  // 8. Seni Budaya, Prakarya, Kewirausahaan & PJOK
  if (
    s.includes('seni') ||
    s.includes('prakarya') ||
    s.includes('wirausaha') ||
    s.includes('kewirausahaan') ||
    s.includes('pjok') ||
    s.includes('jasmani') ||
    s.includes('olahraga') ||
    /\b(seni budaya|seni rupa|seni musik|seni tari|seni teater|prakarya|kewirausahaan|pendidikan jasmani|pjok|olahraga|kerajinan|budi daya)\b/i.test(
      combined
    )
  ) {
    return 'SENI_PRAKARYA_PJOK';
  }

  // 9. Sejarah, Ekonomi & Sosial Humaniora (IPS, Geografi, Sosiologi, Antropologi, Komunikasi, Hukum, Politik)
  if (
    s.includes('sejarah') ||
    s.includes('ekonomi') ||
    s.includes('sosiologi') ||
    s.includes('geografi') ||
    s.includes('antropologi') ||
    s.includes('ips') ||
    s.includes('komunikasi') ||
    s.includes('indonesia') ||
    s.includes('karya anak bangsa') ||
    s.includes('karya penting') ||
    /\b(sejarah|ekonomi|sosiologi|geografi|antropologi|ilmu pengetahuan sosial|akuntansi|manajemen|politik|hukum|demokrasi|kolonial|nusantara|masyarakat|kebudayaan|komunikasi|kajian)\b/i.test(
      combined
    )
  ) {
    return 'SOSIAL_HUMANIORA';
  }

  // 10. Default: Literasi Nonteks, Tematik & Umum
  return 'LITERASI_UMUM';
}

interface RuangBacaVirtualSibiProps {
  externalSearchQuery?: string;
  initialSourceFilter?: 'ALL' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'DRIVE_EBOOK' | 'DRIVE_EBOOK_INTL' | 'SMA_SMK' | 'NONTEKS';
  settings?: Settings;
  currentUser?: User;
  userRole?: UserRole;
  isStudent?: boolean;
  hideSourceFilter?: boolean;
  modalOnly?: boolean;
  initialSelectedBook?: Partial<SibiBook> | null;
  onCloseModalOnly?: () => void;
}

export const RuangBacaVirtualSibi: React.FC<RuangBacaVirtualSibiProps> = ({
  externalSearchQuery = '',
  initialSourceFilter,
  settings,
  currentUser,
  userRole,
  isStudent,
  hideSourceFilter = false,
  modalOnly = false,
  initialSelectedBook = null,
  onCloseModalOnly,
}) => {
  const activeUser = currentUser || db.getCurrentUser();
  const effectiveRole = userRole || activeUser?.role;
  const isSiswa = isStudent ?? (effectiveRole === 'SISWA');
  const isAdmin = Boolean(effectiveRole === 'ADMIN');
  const isAdminOrPetugas = isAdmin || effectiveRole === 'PETUGAS';

  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [localCustomBooks, setLocalCustomBooks] = useState<CustomEbookRuangBaca[]>(() => {
    return Array.isArray(settings?.ruangBacaCustomBooks) ? [...settings.ruangBacaCustomBooks] : [];
  });

  const [bookOverrides, setBookOverrides] = useState<Record<string, Partial<CustomEbookRuangBaca>>>(() => {
    let localSaved: Record<string, Partial<CustomEbookRuangBaca>> = {};
    try {
      const raw = localStorage.getItem('smasa_ruangbaca_book_overrides');
      if (raw) localSaved = JSON.parse(raw);
    } catch {}
    return {
      ...localSaved,
      ...(settings?.ruangBacaBookOverrides || {}),
    };
  });

  const [hiddenBookIds, setHiddenBookIds] = useState<string[]>(() => {
    let localSaved: string[] = [];
    try {
      const raw = localStorage.getItem('smasa_ruangbaca_hidden_ids');
      if (raw) localSaved = JSON.parse(raw);
    } catch {}
    const fromSettings = Array.isArray(settings?.ruangBacaHiddenBookIds) ? settings.ruangBacaHiddenBookIds : [];
    return Array.from(new Set([...localSaved, ...fromSettings]));
  });

  useEffect(() => {
    if (Array.isArray(settings?.ruangBacaCustomBooks)) {
      setLocalCustomBooks([...settings.ruangBacaCustomBooks]);
    }
  }, [settings?.ruangBacaCustomBooks]);

  useEffect(() => {
    if (settings?.ruangBacaBookOverrides) {
      setBookOverrides((prev) => ({ ...prev, ...settings.ruangBacaBookOverrides }));
    }
  }, [settings?.ruangBacaBookOverrides]);

  useEffect(() => {
    if (Array.isArray(settings?.ruangBacaHiddenBookIds)) {
      setHiddenBookIds([...settings.ruangBacaHiddenBookIds]);
    }
  }, [settings?.ruangBacaHiddenBookIds]);

  const [books, setBooks] = useState<SibiBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Local map of resolved real cover URLs (persisted in settings.ruangBacaCoverOverrides & localStorage)
  // Server settings.ruangBacaCoverOverrides is authoritative so cleaned/removed overrides are purged from stale localStorage
  const [coverOverrides, setCoverOverrides] = useState<Record<string, string>>(() => {
    if (settings?.ruangBacaCoverOverrides) {
      return { ...settings.ruangBacaCoverOverrides };
    }
    let localSaved: Record<string, string> = {};
    try {
      const raw = localStorage.getItem('smasa_ruangbaca_real_covers');
      if (raw) localSaved = JSON.parse(raw);
    } catch {}
    return localSaved;
  });

  // Keep ref in sync to access current cover overrides without causing state setter side-effects
  const coverOverridesRef = useRef<Record<string, string>>(coverOverrides);
  useEffect(() => {
    coverOverridesRef.current = coverOverrides;
  }, [coverOverrides]);

  // Bulk Real Cover Search states
  const [isBulkSearchingCovers, setIsBulkSearchingCovers] = useState(false);
  const [bulkCoverProgress, setBulkCoverProgress] = useState({
    current: 0,
    total: 0,
    found: 0,
  });
  const [bulkStatusNotice, setBulkStatusNotice] = useState('');
  const stopBulkRef = useRef(false);

  // Single book cover search inside modal
  const [isSearchingSingleCover, setIsSearchingSingleCover] = useState(false);
  const [singleCoverCandidates, setSingleCoverCandidates] = useState<
    Array<{ url: string; title: string; author: string; source: string }>
  >([]);
  const [isEditingCustomCover, setIsEditingCustomCover] = useState(false);
  const [customCoverUrlInput, setCustomCoverUrlInput] = useState('');

  const defaultJenjang = settings?.ruangBacaJenjangDefault || 'ALL';

  // Filters
  const [searchQuery, setSearchQuery] = useState(externalSearchQuery);
  const [detailCategory, setDetailCategory] = useState<string>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | 'FISIK' | 'PDF' | 'EPUB' | 'MOBI'>('ALL');
  const [sortBy, setSortBy] = useState<'TERBARU' | 'JUDUL_ASC' | 'TAHUN_DESC'>('TERBARU');
  const [topicCategory, setTopicCategory] = useState<UnifiedTopicCategoryId>('ALL');
  const [levelFilter, setLevelFilter] = useState<
    'ALL' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'DRIVE_EBOOK' | 'DRIVE_EBOOK_INTL' | 'EBOOK_SUNNAH' | 'SMA_SMK' | 'SMADA' | 'UIMEDAN' | 'ROWLAND' | 'NONTEKS' | 'SMP' | 'SD'
  >((initialSourceFilter || defaultJenjang) as any);
  const [driveIntlFormat, setDriveIntlFormat] = useState<'ALL' | 'epub' | 'mobi' | 'pdf'>('ALL');
  const [dbukuCurriculum, setDbukuCurriculum] = useState<'ALL' | 'MERDEKA' | '2013'>('ALL');
  const [dbukuJenjang, setDbukuJenjang] = useState<'ALL' | 'SD' | 'SMP' | 'SMA' | 'SMK' | 'DIKSUS' | 'PAUD'>('ALL');
  const [dbukuKelas, setDbukuKelas] = useState<string>('ALL');
  const [dbukuTipe, setDbukuTipe] = useState<'ALL' | 'buku_siswa' | 'buku_guru'>('ALL');
  const [sejarahSubSeries, setSejarahSubSeries] = useState<'ALL' | 'DINAMIKA_KEBANGSAAN' | 'SNI'>('ALL');

  useEffect(() => {
    if (initialSourceFilter) {
      setLevelFilter(initialSourceFilter as any);
      setCurrentPage(1);
    }
  }, [initialSourceFilter]);

  useEffect(() => {
    setSearchQuery(externalSearchQuery);
    setCurrentPage(1);
  }, [externalSearchQuery]);
  const [rowlandSubCategory, setRowlandSubCategory] = useState<
    'ALL' | 'KARYA PENTING' | 'KARYA ANAK BANGSA' | 'KARYA TERJEMAHAN' | 'MEREKA BICARA MENGENAI INDONESIA'
  >('ALL');
  const [smadaSubCategory, setSmadaSubCategory] = useState<string>('ALL');
  const [uiMedanSubCategory, setUiMedanSubCategory] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<'ALL' | '10' | '11' | '12'>('ALL');
  const [bookTypeFilter, setBookTypeFilter] = useState<'ALL' | 'buku_siswa' | 'buku_guru'>('ALL');
  const [curriculumFilter, setCurriculumFilter] = useState<'ALL' | 'MERDEKA' | 'K13'>('ALL');
  const [ddcFilter, setDdcFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'table'>('grid');

  // Selection, Edit, Delete, Excel Import & Print Collection States
  const [selectedBookIds, setSelectedBookIds] = useState<Set<string>>(new Set());
  const [editingBook, setEditingBook] = useState<SibiBook | null>(null);
  const [deleteConfirmBooks, setDeleteConfirmBooks] = useState<SibiBook[]>([]);
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [actionToast, setActionToast] = useState('');

  // New Modals: Manual Add, Auto Sync, and Reading Stats
  const [showManualAddModal, setShowManualAddModal] = useState(false);
  const [showAutoSyncModal, setShowAutoSyncModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [readerSlowNotice, setReaderSlowNotice] = useState(false);

  // Pagination: 6 rows x 7 books = 42 items per page
  const ITEMS_PER_PAGE = 42;
  const [currentPage, setCurrentPage] = useState(1);

  const normalizeInitialBook = (raw: Partial<SibiBook>): SibiBook => {
    const id = String(raw.id || '');
    const ov = bookOverrides[id];
    const fallbackPortalUrl = settings?.ruangBacaSumberUrl || 'https://buku.kemendikdasmen.go.id/';
    const resolvedImage =
      (coverOverrides[id] && coverOverrides[id].trim()) ||
      (ov?.image && ov.image.trim()) ||
      raw.image ||
      '';
    return {
      id,
      title: (ov?.title && ov.title.trim()) || raw.title || '',
      slug: raw.slug || id,
      image: resolvedImage,
      attachment: (ov?.attachment && ov.attachment.trim()) || raw.attachment || raw.sibiUrl || '',
      description: ov?.description !== undefined ? ov.description : (raw.description || ''),
      published_year: (ov?.published_year && String(ov.published_year).trim()) || raw.published_year || '2025',
      class: (ov?.class !== undefined ? ov.class : raw.class) || '',
      level: (ov?.level && ov.level.trim()) || raw.level || 'SMA / Umum',
      writer: (ov?.writer && ov.writer.trim()) || raw.writer || '-',
      reviewer: raw.reviewer || '',
      ilustrator: raw.ilustrator || '',
      editor: raw.editor || '',
      publisher: (ov?.publisher && ov.publisher.trim()) || raw.publisher || '-',
      subject: (ov?.category && ov.category.trim()) || raw.subject || raw.category || 'Umum',
      isbn: (ov?.isbn && ov.isbn.trim()) || raw.isbn || '-',
      curriculum: raw.curriculum || 'Kurikulum Merdeka',
      type: raw.type || 'pdf',
      category: (ov?.category && ov.category.trim()) || raw.category || 'buku_kurikulum_merdeka',
      book_type: (ov?.book_type && ov.book_type.trim()) || raw.book_type || 'umum',
      sibiUrl: (ov?.sourceUrl && ov.sourceUrl.trim()) || raw.sibiUrl || raw.attachment || fallbackPortalUrl,
      source: raw.source,
      isCustom: raw.isCustom,
      ddc: raw.ddc,
      accessCount: raw.accessCount,
    };
  };

  // Selected Book for Action Modal (when cover is clicked: pilihan Baca & Unduh)
  const [selectedBook, setSelectedBook] = useState<SibiBook | null>(() =>
    initialSelectedBook ? normalizeInitialBook(initialSelectedBook) : null
  );

  // Active Book in Embedded Reader Modal
  const [readingBook, setReadingBook] = useState<SibiBook | null>(null);
  const [isFullscreenReader, setIsFullscreenReader] = useState(false);

  const closeSelectedBook = () => {
    setSelectedBook(null);
    setSingleCoverCandidates([]);
    setIsEditingCustomCover(false);
    if (modalOnly && onCloseModalOnly) {
      onCloseModalOnly();
    }
  };

  const closeReadingBook = () => {
    setReadingBook(null);
    setIsFullscreenReader(false);
    if (modalOnly && onCloseModalOnly) {
      onCloseModalOnly();
    }
  };

  // Lock background scroll & support Escape key when detail/reader modal is open
  useEffect(() => {
    if (!selectedBook && !readingBook) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (readingBook) {
          closeReadingBook();
        } else if (selectedBook) {
          closeSelectedBook();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedBook, readingBook, modalOnly, onCloseModalOnly]);

  // Pre-warm PDF.js engine quietly in idle time so opening any book (including 500MB+ files) is instant
  useEffect(() => {
    const timer = setTimeout(() => {
      loadPdfJs().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  // Pre-warm server-side resolved URL & byte-range metadata as soon as user inspects a book
  useEffect(() => {
    if (selectedBook?.attachment) {
      loadPdfJs().catch(() => {});
      prewarmPdfUrl(selectedBook.attachment, selectedBook.title);
    }
  }, [selectedBook]);
  const [readerEngine, setReaderEngine] = useState<'stream' | 'native' | 'gview' | 'pdfjs' | 'proxy' | 'text' | 'flip' | 'epub' | 'mobi'>(
    settings?.ruangBacaDefaultViewer === 'text' ? 'stream' : (settings?.ruangBacaDefaultViewer || 'stream')
  );
  const [iframeLoading, setIframeLoading] = useState(false);

  // Text-Only Fallback Reader State (Strips complex formatting for SIBI and Rowland Pasaribu)
  const [textContent, setTextContent] = useState<{
    title: string;
    writer: string;
    publisher: string;
    published_year: string;
    subject: string;
    level: string;
    source: string;
    attachmentUrl: string;
    isFallbackTextMode?: boolean;
    wordCount?: number;
    readingTimeEstimate?: string;
    sections: Array<{ title: string; content: string }>;
    fullText: string;
  } | null>(null);
  const [isTextLoading, setIsTextLoading] = useState(false);
  const [textError, setTextError] = useState(false);
  const [textFontSize, setTextFontSize] = useState<'sm' | 'base' | 'lg' | 'xl'>('base');
  const [textTheme, setTextTheme] = useState<'sepia' | 'light' | 'dark'>('sepia');
  const [textSearchQuery, setTextSearchQuery] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [iframeErrorOccurred, setIframeErrorOccurred] = useState(false);

  const allowBaca = settings?.ruangBacaIzinkanBaca !== false;
  const allowUnduh = settings?.ruangBacaIzinkanUnduh !== false;
  const showSibiLink = settings?.ruangBacaTampilkanLinkSibi !== false;
  const portalUrl = settings?.ruangBacaSumberUrl || 'https://buku.kemendikdasmen.go.id/';

  // Sync coverOverrides authoritatively when settings.ruangBacaCoverOverrides updates from server
  useEffect(() => {
    if (settings?.ruangBacaCoverOverrides) {
      const nextAuthoritative = { ...settings.ruangBacaCoverOverrides };
      setCoverOverrides(nextAuthoritative);
      coverOverridesRef.current = nextAuthoritative;
      try {
        localStorage.setItem('smasa_ruangbaca_real_covers', JSON.stringify(nextAuthoritative));
      } catch {}
    }
  }, [settings?.ruangBacaCoverOverrides]);

  useEffect(() => {
    const def = settings?.ruangBacaJenjangDefault as string | undefined;
    if (def && def !== 'CBT_UGM' && def !== 'KEMENDIKDASMEN') {
      setLevelFilter(def as any);
    }
  }, [settings?.ruangBacaJenjangDefault]);

  useEffect(() => {
    if (externalSearchQuery !== undefined) {
      setSearchQuery(externalSearchQuery);
      setCurrentPage(1);
    }
  }, [externalSearchQuery]);

  const loadSibiCatalog = async (forceRefresh = false) => {
    const snap = !forceRefresh ? getSibiCatalogSnapshot() : null;
    if (snap && snap.length > 0) {
      sibiBooksMemoryCache = { books: snap, ts: Date.now() };
      setBooks(snap);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const loadedBooks = await loadSibiCatalogCached(forceRefresh, (freshBooks) => {
        sibiBooksMemoryCache = { books: freshBooks, ts: Date.now() };
        setBooks(freshBooks);
      });
      if (Array.isArray(loadedBooks) && loadedBooks.length > 0) {
        sibiBooksMemoryCache = { books: loadedBooks, ts: Date.now() };
        setBooks(loadedBooks);
      } else {
        throw new Error('Data katalog Ruang Baca Virtual kosong.');
      }
    } catch (err: any) {
      if (!snap || snap.length === 0) {
        setError(err?.message || 'Gagal memuat katalog Ruang Baca Virtual.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (modalOnly) {
      setLoading(false);
      return;
    }
    loadSibiCatalog(false);
  }, [modalOnly]);

  const persistCoverOverrides = (nextMap: Record<string, string>, pushServer = false) => {
    try {
      localStorage.setItem('smasa_ruangbaca_real_covers', JSON.stringify(nextMap));
    } catch {}
    try {
      db.updateSettingsDraft({
        ruangBacaCoverOverrides: nextMap,
        _settingsUpdatedAt: Date.now(),
      });
      if (pushServer) {
        db.pushToServer(true).catch(() => {});
      }
    } catch {}
  };

  // Merge custom e-books configured by Admin with SIBI, SMAN 2 PPU, UI Medan & Rowland Pasaribu catalog + coverOverrides
  const combinedBooks: SibiBook[] = useMemo(() => {
    const isExcludedCustomSource = (c: CustomEbookRuangBaca): boolean => {
      const id = String(c.id || '');
      const title = String(c.title || '').toLowerCase();
      const pub = String(c.publisher || '').toLowerCase();
      const ext = String(c.externalWebSource || '').toLowerCase();
      const cat = String(c.category || '').toLowerCase();
      const srcUrl = String(c.sourceUrl || '').toLowerCase();
      const attUrl = String(c.attachment || '').toLowerCase();
      const sibi = String(c.sibiUrl || '').toLowerCase();

      const isKemendikdasmenRepo =
        id.startsWith('PED') ||
        ext.includes('kemendikdasmen') ||
        srcUrl.includes('repositori.kemendikdasmen.go.id') ||
        attUrl.includes('repositori.kemendikdasmen.go.id') ||
        sibi.includes('repositori.kemendikdasmen.go.id') ||
        cat.includes('kemendikdasmen');

      const isCbtUgm =
        id.startsWith('CBT-UGM-') ||
        title.includes('cbt ugm') ||
        pub.includes('cbt ugm') ||
        pub.includes('ks inovatif') ||
        ext.includes('cbt ugm') ||
        ext.includes('ks inovatif') ||
        cat.includes('cbt ugm');

      return isKemendikdasmenRepo || isCbtUgm;
    };

    const customList: SibiBook[] = (localCustomBooks || [])
      .filter((c) => c && !isExcludedCustomSource(c))
      .map((c) => {
        const isEbookSunnah =
          c.id.startsWith('EBS-') ||
          (c.externalWebSource && c.externalWebSource.toLowerCase().includes('ebooksunnah')) ||
          (c.sourceUrl && c.sourceUrl.includes('ebooksunnah.com')) ||
          (c.category && c.category.toLowerCase().includes('ebook sunnah'));

        const resolvedWriter =
          c.writer || (isEbookSunnah ? 'Ulama Ahlus Sunnah' : settings?.namaSekolah || 'Guru SMA 1 Kudus');
        const resolvedPublisher =
          c.publisher || (isEbookSunnah ? 'Pustaka Ebook Sunnah' : settings?.namaSekolah || 'Perpustakaan SMA 1 Kudus');
        const resolvedSubject = c.category || (isEbookSunnah ? 'Ebook Sunnah' : 'E-Book Sekolah');
        const resolvedCurriculum = isEbookSunnah ? 'Pustaka Ebook Sunnah' : 'Kurikulum Merdeka';
        const resolvedCategory = c.category || (isEbookSunnah ? 'buku_ebook_sunnah' : 'buku_kurikulum_merdeka');
        const resolvedSource: SibiBook['source'] = isEbookSunnah ? 'EBOOK_SUNNAH' : 'SEKOLAH';

        return {
          id: c.id,
          title: c.title,
          slug: c.id,
          image: coverOverrides[c.id] || c.image || '',
          attachment: c.attachment,
          description: c.description || '',
          published_year: c.published_year || '2023',
          class: c.class || '',
          level: c.level || 'SMA / Umum',
          writer: resolvedWriter,
          reviewer: '',
          ilustrator: '',
          editor: '',
          publisher: resolvedPublisher,
          subject: resolvedSubject,
          isbn: c.isbn || '-',
          curriculum: resolvedCurriculum,
          type: 'pdf',
          category: resolvedCategory,
          book_type: c.book_type || 'umum',
          sibiUrl: c.sourceUrl || c.attachment || c.sibiUrl || portalUrl,
          source: resolvedSource,
          isCustom: true,
        };
      });

    const seenIds = new Set(customList.map((b) => b.id));

    // Built-in Koleksi Sejarah Indonesia (5 Jilid Dinamika Kebangsaan Drive + 6 Jilid Sejarah Nasional Indonesia PDF)
    const sejarahIndonesiaList: SibiBook[] = PRESET_SEJARAH_INDONESIA.filter((c) => !seenIds.has(c.id)).map((c) => {
      seenIds.add(c.id);
      const cachedOv = coverOverrides[c.id] || '';
      const isStaleSejarahThumb =
        c.id.startsWith('SEJARAH-BARU-') &&
        (cachedOv.includes('encrypted-tbn0.gstatic.com') || cachedOv.includes('awsimages.detik.net.id'));
      return {
        id: c.id,
        title: c.title,
        slug: c.id,
        image: (!isStaleSejarahThumb && cachedOv) || c.image || '',
        attachment: c.attachment,
        description: c.description || '',
        published_year: c.published_year || '2025',
        class: c.class || 'Umum',
        level: c.level || 'SMA / Referensi Sejarah',
        writer: c.writer || 'Tim Penulis Sejarah Indonesia',
        reviewer: '',
        ilustrator: '',
        editor: '',
        publisher: c.publisher || 'Pustaka Budaya / Balai Pustaka',
        subject: 'Sejarah Indonesia',
        isbn: c.isbn || '-',
        curriculum: 'Referensi Sejarah',
        type: 'pdf',
        category: c.category || 'Sejarah Indonesia',
        book_type: 'umum',
        sibiUrl: c.sibiUrl || c.sourceUrl || c.attachment,
        source: 'SEJARAH_INDONESIA',
        isCustom: false,
        ddc: c.ddc || '959.8',
      };
    });

    const mappedCatalog = books
      .filter((b) => {
        if (seenIds.has(b.id)) return false;
        const id = String(b.id || '');
        const pub = String(b.publisher || '').toLowerCase();
        const att = String(b.attachment || '').toLowerCase();
        const sibi = String(b.sibiUrl || '').toLowerCase();
        if (
          b.source === 'CBT_UGM' ||
          b.source === 'KEMENDIKDASMEN' ||
          id.startsWith('CBT-UGM-') ||
          id.startsWith('PED009') ||
          id.startsWith('PED007') ||
          pub.includes('cbt ugm') ||
          att.includes('repositori.kemendikdasmen.go.id') ||
          sibi.includes('repositori.kemendikdasmen.go.id')
        ) {
          return false;
        }
        return true;
      })
      .map((b) => (coverOverrides[b.id] ? { ...b, image: coverOverrides[b.id] } : b));

    // Pisahkan e-book custom sekolah terbaru dari preset Ebook Sunnah
    const newestManualCustom = customList.filter((b) => b.source !== 'EBOOK_SUNNAH');
    const olderCustomPresets = customList.filter((b) => b.source === 'EBOOK_SUNNAH');

    // Pisahkan katalog terbaru (Sejarah Indonesia, Kumpulan Ebook & Novel Drive, & D-Buku Isparmo) agar tampil paling depan
    const remoteSejarahCatalog = mappedCatalog.filter((b) => b.source === 'SEJARAH_INDONESIA');
    const driveEbookCatalog = mappedCatalog.filter((b) => b.source === 'DRIVE_EBOOK');
    const driveEbookIntlCatalog = mappedCatalog.filter((b) => b.source === 'DRIVE_EBOOK_INTL');
    const dbukuIsparmoCatalog = mappedCatalog.filter((b) => b.source === 'DBUKU_ISPARMO');
    const otherCatalog = mappedCatalog.filter(
      (b) =>
        b.source !== 'SEJARAH_INDONESIA' &&
        b.source !== 'DRIVE_EBOOK' &&
        b.source !== 'DRIVE_EBOOK_INTL' &&
        b.source !== 'DBUKU_ISPARMO'
    );

    const hiddenSet = new Set(hiddenBookIds);
    const mergedAll = [
      ...newestManualCustom,
      ...sejarahIndonesiaList,
      ...remoteSejarahCatalog,
      ...driveEbookCatalog,
      ...dbukuIsparmoCatalog,
      ...otherCatalog,
      ...driveEbookIntlCatalog,
      ...olderCustomPresets,
    ].filter((b) => !hiddenSet.has(b.id));

    return mergedAll.map((b) => {
      const ov = bookOverrides[b.id];
      if (!ov) return b;
      return {
        ...b,
        title: ov.title ?? b.title,
        writer: ov.writer ?? b.writer,
        publisher: ov.publisher ?? b.publisher,
        published_year: ov.published_year ?? b.published_year,
        class: ov.class ?? b.class,
        level: ov.level ?? b.level,
        category: ov.category ?? b.category,
        subject: ov.category ?? b.subject,
        book_type: ov.book_type ?? b.book_type,
        isbn: ov.isbn ?? b.isbn,
        image: ov.image !== undefined && ov.image !== '' ? ov.image : b.image,
        attachment: ov.attachment ?? b.attachment,
        sibiUrl: ov.sibiUrl ?? ov.attachment ?? b.sibiUrl,
        description: ov.description ?? b.description,
        ddc: ov.ddc ?? b.ddc,
      };
    });
  }, [books, coverOverrides, localCustomBooks, bookOverrides, hiddenBookIds, settings?.namaSekolah, portalUrl]);

  const isEbookSunnahBook = (b: SibiBook) =>
    b.source === 'EBOOK_SUNNAH' ||
    b.id.startsWith('EBS-') ||
    (b.category || '').toLowerCase().includes('ebook sunnah') ||
    (b.sibiUrl && b.sibiUrl.includes('ebooksunnah.com')) ||
    (b.attachment && b.attachment.includes('ebooksunnah.com'));

  const isRowlandBook = (b: SibiBook) =>
    b.source === 'ROWLAND' ||
    b.id.startsWith('ROWLAND-') ||
    (b.category || '').toLowerCase().startsWith('rowland_');

  const isSmadaBook = (b: SibiBook) =>
    b.source === 'SMADA' ||
    b.id.startsWith('SMADA-') ||
    (b.category || '').toLowerCase().startsWith('smada_');

  const isUiMedanBook = (b: SibiBook) =>
    b.source === 'UIMEDAN' ||
    b.id.startsWith('UIMEDAN-') ||
    (b.category || '').toLowerCase().startsWith('uimedan_');

  const isDbukuIsparmoBook = (b: SibiBook) =>
    b.source === 'DBUKU_ISPARMO' ||
    b.id.startsWith('DBUKU-') ||
    (b.category || '').toLowerCase().startsWith('dbuku_isparmo') ||
    (b.sibiUrl || '').toLowerCase().includes('dbuku.isparmo.com');

  const isSejarahIndonesiaBook = (b: SibiBook) =>
    b.source === 'SEJARAH_INDONESIA' ||
    b.id.startsWith('SEJARAH-BARU-') ||
    b.id.startsWith('SEJARAH-SNI-') ||
    (b.attachment || '').toLowerCase().includes('dedewijaya.wordpress.com');

  const isDriveEbookBook = (b: SibiBook) =>
    b.source === 'DRIVE_EBOOK' || b.id.startsWith('DRIVE-');

  const isDriveEbookIntlBook = (b: SibiBook) =>
    b.source === 'DRIVE_EBOOK_INTL' || b.id.startsWith('EBOOKPHP3-');

  const isExternalSpecialBook = (b: SibiBook) =>
    isDbukuIsparmoBook(b) ||
    isSejarahIndonesiaBook(b) ||
    isDriveEbookBook(b) ||
    isDriveEbookIntlBook(b) ||
    isRowlandBook(b) ||
    isSmadaBook(b) ||
    isUiMedanBook(b) ||
    isEbookSunnahBook(b);

  const dbukuIsparmoCount = useMemo(
    () => combinedBooks.filter((b) => isDbukuIsparmoBook(b)).length,
    [combinedBooks]
  );

  const sejarahIndonesiaCount = useMemo(
    () => combinedBooks.filter((b) => isSejarahIndonesiaBook(b)).length,
    [combinedBooks]
  );

  const driveEbookCount = useMemo(
    () => combinedBooks.filter((b) => isDriveEbookBook(b)).length,
    [combinedBooks]
  );

  const driveEbookIntlCount = useMemo(
    () => combinedBooks.filter((b) => isDriveEbookIntlBook(b)).length,
    [combinedBooks]
  );

  const ebookSunnahCount = useMemo(
    () => combinedBooks.filter((b) => isEbookSunnahBook(b)).length,
    [combinedBooks]
  );

  const sibiCount = useMemo(
    () => combinedBooks.filter((b) => !isExternalSpecialBook(b) && !b.isCustom).length,
    [combinedBooks]
  );

  const smadaCount = useMemo(
    () => combinedBooks.filter((b) => isSmadaBook(b)).length,
    [combinedBooks]
  );

  const uiMedanCount = useMemo(
    () => combinedBooks.filter((b) => isUiMedanBook(b)).length,
    [combinedBooks]
  );

  const rowlandCount = useMemo(
    () => combinedBooks.filter((b) => isRowlandBook(b)).length,
    [combinedBooks]
  );

  const customCount = useMemo(
    () => combinedBooks.filter((b) => b.isCustom).length,
    [combinedBooks]
  );

  const smadaSubjects = useMemo(() => {
    const set = new Set<string>();
    combinedBooks.forEach((b) => {
      if (isSmadaBook(b) && b.subject) set.add(b.subject);
    });
    return Array.from(set);
  }, [combinedBooks]);

  const uiMedanSubjects = useMemo(() => {
    const set = new Set<string>();
    combinedBooks.forEach((b) => {
      if (isUiMedanBook(b) && b.subject) set.add(b.subject);
    });
    return Array.from(set);
  }, [combinedBooks]);

  // Helper to check if a book matches level filter
  const matchesLevel = (b: SibiBook, filter: typeof levelFilter): boolean => {
    if (filter === 'ALL') return true;
    if (filter === 'DBUKU_ISPARMO') return isDbukuIsparmoBook(b);
    if (filter === 'SEJARAH_INDONESIA') return isSejarahIndonesiaBook(b);
    if (filter === 'DRIVE_EBOOK') return isDriveEbookBook(b);
    if (filter === 'DRIVE_EBOOK_INTL') return isDriveEbookIntlBook(b);
    if (filter === 'EBOOK_SUNNAH') return isEbookSunnahBook(b);
    if (filter === 'ROWLAND') return isRowlandBook(b);
    if (filter === 'SMADA') return isSmadaBook(b);
    if (filter === 'UIMEDAN') return isUiMedanBook(b);

    // For SIBI filters, exclude D-Buku Isparmo, Sejarah Indonesia, Rowland/SMADA/UI Medan, and Ebook Sunnah
    if (isExternalSpecialBook(b)) return false;
    if (isEbookSunnahBook(b)) return false;
    if (b.isCustom) return true;

    const lvl = (b.level || '').toUpperCase();
    const cls = (b.class || '').toUpperCase();
    const cat = (b.category || '').toLowerCase();

    if (filter === 'NONTEKS') {
      return cat.includes('non_teks') || ['A', 'B1', 'B2', 'B3', 'C', 'D', 'E'].includes(lvl);
    }
    if (filter === 'SMA_SMK') {
      return (
        lvl.includes('SMA') ||
        lvl.includes('SMK') ||
        lvl.includes('MA') ||
        ['10', '11', '12', 'X', 'XI', 'XII'].includes(cls) ||
        lvl === 'E' ||
        lvl === 'F'
      );
    }
    if (filter === 'SMP') {
      return lvl.includes('SMP') || ['7', '8', '9', 'VII', 'VIII', 'IX'].includes(cls) || lvl === 'D';
    }
    if (filter === 'SD') {
      return lvl.includes('SD') || ['1', '2', '3', '4', '5', '6'].includes(cls);
    }
    return true;
  };

  // Pre-calculate counts per Unified Topic Category (respecting the active source/level filter so numbers are always accurate)
  const topicCategoryCounts = useMemo(() => {
    const counts: Record<UnifiedTopicCategoryId, number> = {
      ALL: 0,
      NOVEL_SASTRA: 0,
      MIPA_SAINS: 0,
      SOSIAL_HUMANIORA: 0,
      BAHASA: 0,
      AGAMA_PANCASILA: 0,
      INFORMATIKA: 0,
      FILSAFAT_BIOGRAFI: 0,
      BANK_SOAL: 0,
      SENI_PRAKARYA_PJOK: 0,
      LITERASI_UMUM: 0,
    };

    for (const b of combinedBooks) {
      if (!matchesLevel(b, levelFilter)) continue;
      counts.ALL++;
      const catId = getUnifiedBookCategory(b);
      counts[catId] = (counts[catId] || 0) + 1;
    }
    return counts;
  }, [combinedBooks, levelFilter]);

  // Pre-calculate counts per DDC Main Class (000-900)
  const ddcCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: combinedBooks.length,
      '000': 0,
      '100': 0,
      '200': 0,
      '300': 0,
      '400': 0,
      '500': 0,
      '600': 0,
      '700': 0,
      '800': 0,
      '900': 0,
    };
    for (const b of combinedBooks) {
      const ddc = resolveBookDdc(b).mainClass;
      if (counts[ddc] !== undefined) {
        counts[ddc]++;
      } else {
        counts['000']++;
      }
    }
    return counts;
  }, [combinedBooks]);

  // Read Statistics & Access metrics
  const readStatsMap: Record<string, any> = settings?.ruangBacaReadStats || {};
  const totalReads = useMemo(() => {
    return Object.values(readStatsMap).reduce((acc: number, curr: any) => acc + (curr.readCount || 0), 0);
  }, [readStatsMap]);

  const topReadBook = useMemo(() => {
    const entries = Object.entries(readStatsMap) as Array<[string, any]>;
    if (entries.length === 0) return null;
    entries.sort((a, b) => (b[1]?.readCount || 0) - (a[1]?.readCount || 0));
    const [topKey, topVal] = entries[0];
    if (!topVal) return null;
    const rawTitle = String(topVal.title || '').trim();
    const matchedBook =
      !rawTitle
        ? combinedBooks.find((b) => b.id === topKey || b.id === topVal.bookId || b.slug === topKey)
        : null;
    return {
      ...topVal,
      title: rawTitle || matchedBook?.title || 'Koleksi E-Book Terpopuler',
    };
  }, [readStatsMap, combinedBooks]);

  const topDdcClass = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(readStatsMap).forEach((st: any) => {
      const code = String(st.ddc || '000').trim();
      const firstDigit = code.charAt(0);
      const mc = `${firstDigit}00`;
      counts[mc] = (counts[mc] || 0) + (st.readCount || 0);
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length === 0 || sorted[0][1] === 0) return null;
    const found = DDC_MAIN_CLASSES.find((c) => c.code === sorted[0][0]);
    return { name: found?.name || `DDC ${sorted[0][0]}`, count: sorted[0][1] };
  }, [readStatsMap]);

  const detailCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of combinedBooks) {
      if (!matchesLevel(b, levelFilter)) continue;
      if (isSiswa) {
        const bt = (b.book_type || '').toLowerCase();
        const title = (b.title || '').toLowerCase();
        if (bt.includes('guru') || title.includes('panduan guru') || title.includes('buku guru')) continue;
      }
      const cat = (b.category || '').trim() || 'Umum';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id-ID'));
  }, [combinedBooks, levelFilter, isSiswa]);

  useEffect(() => {
    if (detailCategory !== 'ALL' && !detailCategoryOptions.some((o) => o.name === detailCategory)) {
      setDetailCategory('ALL');
    }
  }, [detailCategory, detailCategoryOptions]);

  const hasActiveRuangBacaFilters =
    searchQuery.trim().length > 0 ||
    detailCategory !== 'ALL' ||
    formatFilter !== 'ALL' ||
    sortBy !== 'TERBARU' ||
    topicCategory !== 'ALL' ||
    ddcFilter !== 'ALL' ||
    driveIntlFormat !== 'ALL' ||
    dbukuCurriculum !== 'ALL' ||
    dbukuJenjang !== 'ALL' ||
    dbukuKelas !== 'ALL' ||
    dbukuTipe !== 'ALL' ||
    sejarahSubSeries !== 'ALL' ||
    rowlandSubCategory !== 'ALL' ||
    smadaSubCategory !== 'ALL' ||
    uiMedanSubCategory !== 'ALL' ||
    classFilter !== 'ALL' ||
    bookTypeFilter !== 'ALL' ||
    curriculumFilter !== 'ALL';

  const resetAllRuangBacaFilters = (includeLevel = false) => {
    setSearchQuery('');
    setDetailCategory('ALL');
    setFormatFilter('ALL');
    setSortBy('TERBARU');
    setTopicCategory('ALL');
    setDdcFilter('ALL');
    if (includeLevel) setLevelFilter('ALL');
    setDriveIntlFormat('ALL');
    setDbukuCurriculum('ALL');
    setDbukuJenjang('ALL');
    setDbukuKelas('ALL');
    setDbukuTipe('ALL');
    setSejarahSubSeries('ALL');
    setRowlandSubCategory('ALL');
    setSmadaSubCategory('ALL');
    setUiMedanSubCategory('ALL');
    setClassFilter('ALL');
    setBookTypeFilter('ALL');
    setCurriculumFilter('ALL');
    setCurrentPage(1);
  };

  const filteredBooks = useMemo(() => {
    const preparedQ = prepareSensitiveQuery(searchQuery);
    const searchScores = new Map<string, number>();
    const q = searchQuery.toLowerCase().trim();
    const isSunnahQuery =
      q.includes('ebooksunnah') ||
      q.includes('ebook sunnah') ||
      q === 'sunnah' ||
      q.includes('categories') ||
      q.includes('https://ebooksunnah.com');
    const allowFuzzy = Boolean(preparedQ && preparedQ.tokens.some((t) => t.length >= 4));
    const unifiedLabelMap = new Map(UNIFIED_TOPIC_CATEGORIES.map((c) => [c.id, c.label]));

    return combinedBooks
      .filter((b) => {
        if (!matchesLevel(b, levelFilter)) return false;

        if (detailCategory !== 'ALL') {
          const cat = (b.category || '').trim() || 'Umum';
          if (cat !== detailCategory) return false;
        }

        if (formatFilter !== 'ALL') {
          if (formatFilter === 'FISIK') return false;
          const fileType = String(b.type || 'pdf').trim().toUpperCase();
          if (fileType !== formatFilter) return false;
        }

        if (topicCategory !== 'ALL' && levelFilter !== 'EBOOK_SUNNAH') {
          if (getUnifiedBookCategory(b) !== topicCategory) return false;
        }

        if (levelFilter === 'DBUKU_ISPARMO') {
          if (dbukuCurriculum !== 'ALL') {
            const isK13 =
              (b.curriculum || '').trim() === '2013' ||
              (b.category || '').toLowerCase().includes('k13');
            if (dbukuCurriculum === '2013' && !isK13) return false;
            if (dbukuCurriculum === 'MERDEKA' && isK13) return false;
          }
          if (dbukuJenjang !== 'ALL') {
            const lvl = (b.level || '').toUpperCase();
            if (dbukuJenjang === 'SD' && !lvl.includes('SD')) return false;
            if (dbukuJenjang === 'SMP' && !lvl.includes('SMP')) return false;
            if (dbukuJenjang === 'SMA' && !lvl.includes('SMA')) return false;
            if (dbukuJenjang === 'SMK' && !lvl.includes('SMK')) return false;
            if (dbukuJenjang === 'DIKSUS' && !lvl.includes('DIKSUS')) return false;
            if (dbukuJenjang === 'PAUD' && !lvl.includes('PAUD') && !lvl.includes('TK')) return false;
          }
          if (dbukuKelas !== 'ALL') {
            if (String(b.class || '').trim() !== dbukuKelas) return false;
          }
          if (dbukuTipe !== 'ALL') {
            const bt = (b.book_type || '').toLowerCase();
            if (dbukuTipe === 'buku_guru' && !bt.includes('guru')) return false;
            if (dbukuTipe === 'buku_siswa' && bt.includes('guru')) return false;
          }
        }

        if (levelFilter === 'SEJARAH_INDONESIA' && sejarahSubSeries !== 'ALL') {
          if (sejarahSubSeries === 'DINAMIKA_KEBANGSAAN' && !b.id.startsWith('SEJARAH-BARU-')) return false;
          if (sejarahSubSeries === 'SNI' && !b.id.startsWith('SEJARAH-SNI-')) return false;
        }

        if (levelFilter === 'DRIVE_EBOOK_INTL' && driveIntlFormat !== 'ALL') {
          if ((b.type || 'pdf').toLowerCase() !== driveIntlFormat) return false;
        }

        if (levelFilter === 'ROWLAND' && rowlandSubCategory !== 'ALL' && !b.isCustom) {
          const subj = (b.subject || '').toUpperCase();
          if (!subj.includes(rowlandSubCategory)) return false;
        }

        if (levelFilter === 'SMADA' && smadaSubCategory !== 'ALL' && !b.isCustom) {
          if ((b.subject || '') !== smadaSubCategory) return false;
        }

        if (levelFilter === 'UIMEDAN' && uiMedanSubCategory !== 'ALL' && !b.isCustom) {
          if ((b.subject || '') !== uiMedanSubCategory) return false;
        }

        if (levelFilter === 'SMA_SMK' && classFilter !== 'ALL') {
          const cls = (b.class || '').toUpperCase().trim();
          if (classFilter === '10' && cls !== '10' && cls !== 'X') return false;
          if (classFilter === '11' && cls !== '11' && cls !== 'XI') return false;
          if (classFilter === '12' && cls !== '12' && cls !== 'XII') return false;
        }

        if (isSiswa) {
          // Khusus akun siswa: hilangkan buku panduan guru agar tidak tampil di katalog
          const bt = (b.book_type || '').toLowerCase();
          const title = (b.title || '').toLowerCase();
          if (bt.includes('guru') || title.includes('panduan guru') || title.includes('buku guru')) {
            return false;
          }
        } else if (bookTypeFilter !== 'ALL' && !isExternalSpecialBook(b)) {
          const bt = (b.book_type || '').toLowerCase();
          if (bookTypeFilter === 'buku_siswa' && bt.includes('guru')) return false;
          if (bookTypeFilter === 'buku_guru' && !bt.includes('guru')) return false;
        }

        if (curriculumFilter !== 'ALL' && !b.isCustom && !isExternalSpecialBook(b)) {
          const cat = (b.category || '').toLowerCase();
          const cur = (b.curriculum || '').toLowerCase();
          const isMerdeka =
            cat.includes('penggerak') ||
            cat.includes('merdeka') ||
            cur.includes('merdeka') ||
            cur.includes('2021') ||
            cur.includes('2022') ||
            cur.includes('2023');
          if (curriculumFilter === 'MERDEKA' && !isMerdeka) return false;
          if (curriculumFilter === 'K13' && isMerdeka) return false;
        }

        // DDC Classification filter (Dewey Decimal Classification)
        if (ddcFilter !== 'ALL' && levelFilter !== 'EBOOK_SUNNAH') {
          const ddcInfo = resolveBookDdc(b);
          if (ddcInfo.mainClass !== ddcFilter) return false;
        }

        if (!preparedQ) return true;

        // Smart query handling: if searching for URL or Ebook Sunnah / D-Buku Isparmo keywords
        if (q.includes('dbuku') || q.includes('isparmo')) {
          if (isDbukuIsparmoBook(b)) {
            searchScores.set(b.id, 300);
            return true;
          }
        }
        if (q.includes('dedewijaya') || q.includes('sejarah nasional') || q.includes('dinamika kebangsaan')) {
          if (isSejarahIndonesiaBook(b)) {
            searchScores.set(b.id, 300);
            return true;
          }
        }
        if (isSunnahQuery && isEbookSunnahBook(b)) {
          searchScores.set(b.id, 300);
          return true;
        }

        const unifiedLabel = unifiedLabelMap.get(getUnifiedBookCategory(b)) || '';
        const ddcInfo = resolveBookDdc(b);
        const secondary = `${b.writer || ''} ${b.subject || ''} ${b.isbn || ''} ${b.publisher || ''} ${b.class || ''} ${b.level || ''} ${b.category || ''} ${b.published_year || ''} ${ddcInfo.code} ${ddcInfo.name} ${ddcInfo.mainClassName} ${unifiedLabel} ${b.description || ''} ${b.sibiUrl || ''}`;
        const score = scoreSensitiveMatch(preparedQ, b.title || '', secondary, allowFuzzy);
        if (score > 0) {
          searchScores.set(b.id, score);
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        if (preparedQ) {
          const sDiff = (searchScores.get(b.id) || 0) - (searchScores.get(a.id) || 0);
          if (sDiff !== 0) return sDiff;
        }

        const parseYear = (y?: string) => {
          const m = String(y || '').match(/\d{4}/);
          return m ? parseInt(m[0], 10) : 0;
        };

        if (sortBy === 'JUDUL_ASC') {
          return (a.title || '').localeCompare(b.title || '', 'id-ID');
        }

        if (sortBy === 'TAHUN_DESC') {
          const yearDiff = parseYear(b.published_year) - parseYear(a.published_year);
          if (yearDiff !== 0) return yearDiff;
          return (a.title || '').localeCompare(b.title || '', 'id-ID');
        }

        // Prioritaskan koleksi terbaru di urutan paling depan:
        // 0: E-book manual/impor baru oleh Admin Sekolah
        // 1: Koleksi Sejarah Indonesia (terbaru ditambahkan)
        // 2: D-Buku Isparmo (terbaru ditambahkan, urut tahun 2026 -> 2025 -> dst)
        // 3: Katalog SIBI Kemdikbud, SMAN 2 PPU, UI Medan, Rowland Pasaribu (urut tahun terbaru)
        // 4: Preset Ebook Sunnah
        const getRecencyTier = (item: SibiBook): number => {
          if (item.isCustom && item.source === 'SEKOLAH') return 0;
          if (isSejarahIndonesiaBook(item)) return 1;
          if (isDriveEbookBook(item)) return 2;
          if (isDbukuIsparmoBook(item)) return 2;
          if (isEbookSunnahBook(item)) return 4;
          return 3;
        };

        const tierA = getRecencyTier(a);
        const tierB = getRecencyTier(b);
        if (tierA !== tierB) return tierA - tierB;

        // Di dalam tier manual sekolah dan Sejarah Indonesia (Jilid I-V & I-VI),
        // pertahankan urutan penambahan terbaru / urutan jilid aslinya
        if (tierA === 0 || tierA === 1) {
          return 0;
        }

        // Untuk D-Buku Isparmo, SIBI, dan preset lainnya: urutkan berdasarkan tahun terbit terbaru dahulu
        const yearDiff = parseYear(b.published_year) - parseYear(a.published_year);
        if (yearDiff !== 0) return yearDiff;

        // Tie-breaker tahun yang sama: yang punya cover asli lebih dulu
        const hasRealA = hasRealBookCover(a.image) ? 1 : 0;
        const hasRealB = hasRealBookCover(b.image) ? 1 : 0;
        if (hasRealA !== hasRealB) return hasRealB - hasRealA;

        return 0;
      });
  }, [
    combinedBooks,
    detailCategory,
    formatFilter,
    sortBy,
    topicCategory,
    ddcFilter,
    levelFilter,
    dbukuCurriculum,
    dbukuJenjang,
    dbukuKelas,
    dbukuTipe,
    sejarahSubSeries,
    driveIntlFormat,
    rowlandSubCategory,
    smadaSubCategory,
    uiMedanSubCategory,
    classFilter,
    bookTypeFilter,
    curriculumFilter,
    searchQuery,
    isSiswa,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / ITEMS_PER_PAGE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredBooks.length);
  const paginatedBooks = filteredBooks.slice(startIndex, endIndex);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3 || modalOnly) return;
    const t = setTimeout(() => {
      recordBookSearch({
        query: q,
        source: 'RUANG_BACA',
        resultCount: filteredBooks.length,
        readerName: currentUser?.nama,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [searchQuery, filteredBooks.length, modalOnly, currentUser?.nama]);

  // Count how many books in current filter lack real photographic cover
  const booksWithoutRealCover = useMemo(
    () => filteredBooks.filter((b) => !hasRealBookCover(b.image)),
    [filteredBooks]
  );

  // Auto-resolve real covers in the background for currently visible page items that still use dummy SVG covers
  useEffect(() => {
    if (loading || isBulkSearchingCovers || paginatedBooks.length === 0) return;
    const missingOnPage = paginatedBooks.filter(
      (b) => !hasRealBookCover(b.image) && !sessionAttemptedCoverIds.has(b.id)
    );
    if (missingOnPage.length === 0) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const batchTargets = missingOnPage.slice(0, 12);
        batchTargets.forEach((b) => sessionAttemptedCoverIds.add(b.id));
        const batchPayload = batchTargets.map((b) => ({
          id: b.id,
          title: b.title,
          author: b.writer,
          isbn: b.isbn,
        }));
        const res = await fetch('/api/search-book-covers-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: batchPayload }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const foundMap = data?.covers || {};
        const foundKeys = Object.keys(foundMap);
        if (foundKeys.length > 0 && !cancelled) {
          const next = { ...coverOverridesRef.current };
          for (const id of foundKeys) {
            if (foundMap[id]?.url) next[id] = foundMap[id].url;
          }
          coverOverridesRef.current = next;
          setCoverOverrides(next);
          persistCoverOverrides(next, false);
        }
      } catch {}
    }, 800);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    validCurrentPage,
    topicCategory,
    levelFilter,
    rowlandSubCategory,
    smadaSubCategory,
    uiMedanSubCategory,
    searchQuery,
    loading,
  ]);

  // Bulk Search Real Covers Handler (Searches across all books in current filter or entire collection)
  const handleBulkFetchRealCovers = async (scope: 'filtered' | 'rowland' | 'all') => {
    const targetPool =
      scope === 'rowland'
        ? combinedBooks.filter((b) => isRowlandBook(b) && !hasRealBookCover(b.image))
        : scope === 'all'
        ? combinedBooks.filter((b) => !hasRealBookCover(b.image))
        : filteredBooks.filter((b) => !hasRealBookCover(b.image));

    if (targetPool.length === 0) {
      setBulkStatusNotice('Seluruh buku pada kategori ini sudah menggunakan Cover Asli!');
      setTimeout(() => setBulkStatusNotice(''), 5000);
      return;
    }

    stopBulkRef.current = false;
    setIsBulkSearchingCovers(true);
    setBulkStatusNotice('');
    setBulkCoverProgress({ current: 0, total: targetPool.length, found: 0 });

    const BATCH_SIZE = 10;
    let totalFound = 0;
    let workingMap = { ...coverOverrides };

    for (let i = 0; i < targetPool.length; i += BATCH_SIZE) {
      if (stopBulkRef.current) break;
      const chunk = targetPool.slice(i, i + BATCH_SIZE);
      setBulkCoverProgress({
        current: Math.min(i + chunk.length, targetPool.length),
        total: targetPool.length,
        found: totalFound,
      });

      try {
        const res = await fetch('/api/search-book-covers-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: chunk.map((b) => ({
              id: b.id,
              title: b.title,
              author: b.writer,
              isbn: b.isbn,
            })),
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const coversObj = data?.covers || {};
          const keys = Object.keys(coversObj);
          if (keys.length > 0) {
            for (const k of keys) {
              if (coversObj[k]?.url) {
                workingMap[k] = coversObj[k].url;
                totalFound++;
              }
            }
            setCoverOverrides({ ...workingMap });
            persistCoverOverrides(workingMap, false);
          }
        }
      } catch {}

      setBulkCoverProgress({
        current: Math.min(i + chunk.length, targetPool.length),
        total: targetPool.length,
        found: totalFound,
      });
    }

    persistCoverOverrides(workingMap, true);
    setIsBulkSearchingCovers(false);
    setBulkStatusNotice(
      `Pencarian Cover Massal Selesai! Berhasil menemukan & memasang ${totalFound} cover buku asli (Google Books / Open Library / Wikipedia).`
    );
    setTimeout(() => setBulkStatusNotice(''), 8000);
  };

  // Search multiple cover options for a single selected book in modal
  const handleSearchSingleBookCoverCandidates = async (book: SibiBook) => {
    setIsSearchingSingleCover(true);
    setSingleCoverCandidates([]);
    try {
      const cleanWriter = book.writer
        .replace(/Koleksi E-Book Rowland Pasaribu/gi, '')
        .replace(/Rowland Pasaribu \(Koleksi Pustaka\)/gi, '')
        .replace(/Koleksi E-Book SMAN 2 PPU.*/gi, '')
        .replace(/Penulis E-Book/gi, '')
        .trim();
      const q = `${book.title} ${cleanWriter}`.trim();
      const isbnParam =
        book.isbn &&
        book.isbn !== '-' &&
        book.isbn !== 'E-BOOK-RP' &&
        book.isbn !== 'E-BOOK-SMADA' &&
        book.isbn !== 'E-BOOK-UIM'
          ? book.isbn
          : '';
      const res = await fetch(
        `/api/search-book-cover?q=${encodeURIComponent(q)}&isbn=${encodeURIComponent(isbnParam)}`
      );
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data.results) ? data.results : [];
        setSingleCoverCandidates(items);
        if (items.length > 0 && items[0].url) {
          handleApplySingleBookCover(book.id, items[0].url);
        }
      }
    } catch {} finally {
      setIsSearchingSingleCover(false);
    }
  };

  const handleApplySingleBookCover = (bookId: string, newCoverUrl: string) => {
    const formatted = formatDriveCoverUrl(newCoverUrl.trim());
    const nextMap = { ...coverOverrides, [bookId]: formatted };
    setCoverOverrides(nextMap);
    persistCoverOverrides(nextMap, true);
    if (selectedBook && selectedBook.id === bookId) {
      setSelectedBook({ ...selectedBook, image: formatted });
    }
    setIsEditingCustomCover(false);
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    const el = document.getElementById('ruang-baca-sibi-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  // Extract Google Drive File ID if the book is hosted on Google Drive (SMAN 2 PPU or UI Medan)
  const getDriveFileId = (book: SibiBook): string | null => {
    const raw = String(book.attachment || '').trim();
    const m1 = raw.match(/\/file\/d\/([^/?#]+)/i);
    if (m1 && m1[1]) return m1[1];
    const m2 = raw.match(/[?&]id=([^&#]+)/i);
    if (m2 && m2[1]) return m2[1];
    if (book.id.startsWith('SMADA-')) return book.id.replace(/^SMADA-/, '');
    return null;
  };

  const getDriveResourceKey = (book: SibiBook): string => {
    const combined = `${book.attachment || ''} ${book.sibiUrl || ''}`;
    const m = combined.match(/[?&]resourcekey=([^&#\s]+)/i);
    if (!m || !m[1]) return '';
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return m[1];
    }
  };

  const getBookFileExt = (book: SibiBook): 'epub' | 'mobi' | 'pdf' => {
    const t = String(book.type || '').toLowerCase();
    if (t === 'epub') return 'epub';
    if (t === 'mobi') return 'mobi';
    const raw = String(book.attachment || '').toLowerCase();
    if (/\.epub(\?|$|#)/.test(raw)) return 'epub';
    if (/\.mobi(\?|$|#)/.test(raw)) return 'mobi';
    return 'pdf';
  };

  const isFlipbookBook = (book: SibiBook): boolean => {
    const t = String(book.type || '').toLowerCase();
    if (t === 'flip' || t === 'flipbook') return true;
    return isFlipbookUrl(book.attachment) || isFlipbookUrl(book.sibiUrl);
  };

  // Original Direct Link to open/read the book in browser (Link Asli)
  const getOriginalReadUrl = (book: SibiBook): string => {
    if (isFlipbookBook(book)) {
      const raw = isFlipbookUrl(book.attachment) ? book.attachment : book.sibiUrl;
      return normalizeFlipbookEmbedUrl(raw) || String(book.sibiUrl || book.attachment || '').trim();
    }
    const driveId = getDriveFileId(book);
    if (driveId) {
      const rk = getDriveResourceKey(book);
      return `https://drive.google.com/file/d/${driveId}/view${rk ? `?resourcekey=${encodeURIComponent(rk)}` : ''}`;
    }
    return String(book.attachment || book.sibiUrl || '').trim();
  };

  // Choose fastest & most reliable reader engine for any file size or format:
  const pickOptimalReaderEngine = (book: SibiBook): 'flip' | 'epub' | 'mobi' | 'stream' | 'gview' | 'native' => {
    if (isFlipbookBook(book)) return 'flip';
    const ext = getBookFileExt(book);
    if (ext === 'epub') return 'epub';
    if (ext === 'mobi') return 'mobi';
    const driveId = getDriveFileId(book);
    if (driveId) return 'stream';
    const rawUrl = String(book.attachment || '').trim();
    if (
      !rawUrl ||
      rawUrl.endsWith('.html') ||
      rawUrl.includes('/view/subjects/') ||
      rawUrl.includes('repositori.kemendikdasmen.go.id') ||
      rawUrl.includes('perpus.org') ||
      isEbookSunnahBook(book)
    ) {
      return 'gview';
    }
    return 'stream';
  };

  // Embedded iframe reader URL that renders every PDF or Flipbook reliably inside the app
  const getEmbeddedReaderUrl = (
    book: SibiBook,
    engine: 'stream' | 'native' | 'gview' | 'pdfjs' | 'proxy' | 'text' | 'flip' | 'epub' | 'mobi' = readerEngine
  ): string => {
    if (engine === 'flip' || (isFlipbookBook(book) && engine !== 'gview')) {
      const raw = isFlipbookUrl(book.attachment) ? book.attachment : book.sibiUrl;
      return normalizeFlipbookEmbedUrl(raw);
    }

    const driveId = getDriveFileId(book);
    if (driveId) {
      const rk = getDriveResourceKey(book);
      const streamUrl = `/api/sibi/pdf?url=${encodeURIComponent(book.attachment)}&mode=inline&title=${encodeURIComponent(book.title)}`;
      if (engine === 'native' || engine === 'proxy') {
        return streamUrl;
      }
      if (engine === 'pdfjs') {
        return `https://mozilla.github.io/pdf.js/web/viewer.html?file=${encodeURIComponent(window.location.origin + streamUrl)}`;
      }
      // Google Drive native /preview (best fallback for smaller Drive files or Google Docs)
      return `https://drive.google.com/file/d/${driveId}/preview${rk ? `?resourcekey=${encodeURIComponent(rk)}` : ''}`;
    }

    const rawUrl = String(book.attachment || '').trim();
    if (
      rawUrl.endsWith('.html') ||
      rawUrl.includes('/view/subjects/') ||
      rawUrl.includes('repositori.kemendikdasmen.go.id') ||
      rawUrl.includes('perpus.org')
    ) {
      return rawUrl;
    }
    const isLocalSameOrigin = rawUrl.startsWith('/') && !rawUrl.startsWith('//');
    if (engine === 'gview') {
      const fullUrl =
        rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
          ? rawUrl
          : typeof window !== 'undefined'
          ? `${window.location.origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
          : rawUrl;
      return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(fullUrl)}`;
    }
    if (engine === 'pdfjs') {
      const streamUrl = isLocalSameOrigin
        ? rawUrl
        : `/api/sibi/pdf?url=${encodeURIComponent(rawUrl)}&mode=inline&title=${encodeURIComponent(book.title)}`;
      return `https://mozilla.github.io/pdf.js/web/viewer.html?file=${encodeURIComponent(window.location.origin + streamUrl)}`;
    }
    if (isLocalSameOrigin) {
      return rawUrl;
    }
    if (engine === 'proxy') {
      return `/api/sibi/pdf?url=${encodeURIComponent(rawUrl)}&mode=inline&title=${encodeURIComponent(book.title)}`;
    }
    // Default ('native'): stream inline via same-origin /api/sibi/pdf endpoint
    return `/api/sibi/pdf?url=${encodeURIComponent(rawUrl)}&mode=inline&title=${encodeURIComponent(book.title)}`;
  };

  // Direct PDF/EPUB/MOBI Download URL (Link Asli Unduh — preserves resourcekey & bypasses virus-scan warning)
  const getDownloadPdfUrl = (book: SibiBook): string => {
    if (isFlipbookBook(book)) {
      return getOriginalReadUrl(book);
    }
    const driveId = getDriveFileId(book);
    if (driveId) {
      const rk = getDriveResourceKey(book);
      const rkParam = rk ? `&resourcekey=${encodeURIComponent(rk)}` : '';
      return `https://drive.usercontent.google.com/download?id=${driveId}${rkParam}&export=download&confirm=t`;
    }
    const raw = String(book.attachment || '').trim();
    if (raw.startsWith('/') && !raw.startsWith('//')) {
      return `${raw}${raw.includes('?') ? '&' : '?'}download=1`;
    }
    if (
      isEbookSunnahBook(book) ||
      raw.includes('ebooksunnah.com') ||
      raw.endsWith('.html') ||
      raw.includes('/view/subjects/') ||
      raw.includes('repositori.kemendikdasmen.go.id') ||
      raw.includes('perpus.org')
    ) {
      return raw || book.sibiUrl || '#';
    }
    const ext = getBookFileExt(book);
    return `/api/sibi/pdf?url=${encodeURIComponent(book.attachment)}&mode=download&ext=${ext}&title=${encodeURIComponent(book.title)}`;
  };

  // Original Direct PDF Link (without proxy)
  const getDirectOriginalPdfUrl = (book: SibiBook): string => {
    if (isFlipbookBook(book)) {
      return getOriginalReadUrl(book);
    }
    const driveId = getDriveFileId(book);
    if (driveId) {
      const rk = getDriveResourceKey(book);
      const rkParam = rk ? `&resourcekey=${encodeURIComponent(rk)}` : '';
      return `https://drive.usercontent.google.com/download?id=${driveId}${rkParam}&export=download&confirm=t`;
    }
    return String(book.attachment || '').trim();
  };

  // Fallback Text-Only Loader: Fetches clean text content stripping complex formatting
  const loadTextFallback = async (book: SibiBook) => {
    setIsTextLoading(true);
    setTextError(false);
    try {
      const isRowland = isRowlandBook(book);
      const query = new URLSearchParams({
        id: book.id,
        url: book.attachment || '',
        source: isRowland ? 'ROWLAND' : 'SIBI',
        title: book.title || '',
        writer: book.writer || '',
      });
      const res = await fetch(`/api/sibi/text-content?${query.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.sections)) {
        setTextContent(data);
        return;
      }
      throw new Error('Data tidak lengkap');
    } catch {
      // Guaranteed client-side fallback if server fails
      const isRowland = isRowlandBook(book);
      const cleanTitle = stripComplexFormatting(book.title) || 'E-Book Ruang Baca Virtual';
      const cleanWriter = stripComplexFormatting(book.writer) || (isRowland ? 'Rowland Pasaribu' : 'Pusat Perbukuan');
      const cleanPublisher = stripComplexFormatting(book.publisher) || (isRowland ? 'Koleksi E-Book Rowland Pasaribu' : 'Kemendikdasmen RI');
      const cleanDesc = stripComplexFormatting(book.description) ||
        (isRowland
          ? `Koleksi E-Book Sastra, Sejarah, Filsafat & Ilmu Sosial dari Pustaka Rowland Pasaribu (${book.subject || 'Referensi Umum'}). Disediakan secara terbuka untuk memfasilitasi kebutuhan membaca dan literasi warga sekolah SMA Negeri 1 Kudus.`
          : `Buku teks dan referensi kurikulum ${book.curriculum || 'resmi'} terbitan ${cleanPublisher} untuk jenjang ${book.level || 'SMA/MA/SMK'}. Disusun oleh ${cleanWriter}.`);

      const sections = [
        {
          title: 'Identitas & Informasi Buku',
          content: `Judul Buku: ${cleanTitle}\nPenulis / Pengarang: ${cleanWriter}\nPenerbit: ${cleanPublisher}\nTahun Terbit: ${book.published_year || '2024'}\nJenjang / Kelas: ${book.level || 'Umum'} (${book.class || 'Umum'})\nMata Pelajaran / Topik: ${book.subject || '-'}\nKurikulum: ${book.curriculum || 'Kurikulum Nasional'}\nNomor ISBN: ${book.isbn || '-'}\nSumber Koleksi: ${isRowland ? 'Pustaka Rowland Pasaribu (rowlandpasaribu.wordpress.com)' : 'SIBI Kemendikdasmen RI'}`,
        },
        {
          title: 'Sinopsis & Deskripsi Materi',
          content: cleanDesc,
        },
        {
          title: 'Intisari Pokok Bahasan & Konten Buku',
          content: `Dokumen "${cleanTitle}" dibuka dalam Mode Teks Polos (Fallback). Seluruh format kompleks (PDF viewer, layout berbelit, stylesheet, dan elemen grafis yang memberatkan browser) telah dihilangkan secara otomatis.\n\nPembaca dan pustakawan dapat mengakses materi inti ini secara cepat, menelusuri kata kunci penting, menyalin teks, atau mengunduh catatan ke perangkat komputer / HP.`,
        },
        {
          title: 'Catatan Pustakawan & Akses Dokumen Lengkap',
          content: `Tautan Asli Dokumen: ${book.attachment || '-'}\nUntuk mengakses versi PDF lengkap atau mengunduh file secara offline, gunakan tombol "Unduh PDF" pada bilah atas.`,
        },
      ];

      const fullText = sections.map((s) => `### ${s.title}\n\n${s.content}`).join('\n\n---\n\n');

      setTextContent({
        title: cleanTitle,
        writer: cleanWriter,
        publisher: cleanPublisher,
        published_year: book.published_year || '2024',
        subject: book.subject || 'Umum',
        level: book.level || 'Umum',
        source: isRowland ? 'ROWLAND' : 'SIBI',
        attachmentUrl: book.attachment || '',
        isFallbackTextMode: true,
        wordCount: fullText.split(/\s+/).length,
        readingTimeEstimate: `${Math.max(2, Math.ceil(fullText.split(/\s+/).length / 180))} menit`,
        sections,
        fullText,
      });
    } finally {
      setIsTextLoading(false);
    }
  };

  useEffect(() => {
    if (readingBook) {
      setIframeErrorOccurred(false);
      setReaderSlowNotice(false);
      setTextSearchQuery('');
      setIsCopied(false);

      // Record digital book read access
      try {
        const ddc = resolveBookDdc(readingBook).code;
        db.recordRuangBacaAccess(
          {
            id: readingBook.id,
            title: readingBook.title,
            category: readingBook.category,
            ddc,
            image: readingBook.image,
          },
          activeUser?.nama || 'Pemustaka / Siswa',
          effectiveRole || 'UMUM'
        );
      } catch {}

      // Pre-load structured text content so Audio Reader (Voice Narration) has full chapters & content ready
      loadTextFallback(readingBook);

      // If document is still loading after 3.5 seconds, display helper notice
      const slowTimer = setTimeout(() => {
        setReaderSlowNotice(true);
      }, 3500);

      return () => clearTimeout(slowTimer);
    } else {
      setTextContent(null);
      setReaderSlowNotice(false);
    }
  }, [readingBook, readerEngine]);

  const showNotice = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 4500);
  };

  const handleSaveManualBook = (savedBook: CustomEbookRuangBaca, isEdit?: boolean) => {
    if (isEdit) {
      const existsInCustom = (localCustomBooks || []).some((b) => b.id === savedBook.id);
      if (existsInCustom) {
        const updatedCustom = (localCustomBooks || []).map((b) =>
          b.id === savedBook.id ? { ...b, ...savedBook } : b
        );
        setLocalCustomBooks(updatedCustom);
        try {
          db.updateSettingsDraft({
            ruangBacaCustomBooks: updatedCustom,
            _settingsUpdatedAt: Date.now(),
          });
          db.pushToServer(true).catch(() => {});
        } catch {}
      } else {
        const nextOverrides = {
          ...bookOverrides,
          [savedBook.id]: savedBook,
        };
        setBookOverrides(nextOverrides);
        try {
          localStorage.setItem('smasa_ruangbaca_book_overrides', JSON.stringify(nextOverrides));
        } catch {}
        try {
          db.updateSettingsDraft({
            ruangBacaBookOverrides: nextOverrides,
            _settingsUpdatedAt: Date.now(),
          });
          db.pushToServer(true).catch(() => {});
        } catch {}
      }
      if (selectedBook && selectedBook.id === savedBook.id) {
        setSelectedBook({
          ...selectedBook,
          ...savedBook,
        });
      }
      setEditingBook(null);
      showNotice(`Perubahan e-book "${savedBook.title}" berhasil disimpan.`);
      return;
    }

    const updated = [savedBook, ...(localCustomBooks || [])];
    setLocalCustomBooks(updated);
    try {
      db.updateSettingsDraft({
        ruangBacaCustomBooks: updated,
        _settingsUpdatedAt: Date.now(),
      });
      db.pushToServer(true).catch(() => {});
    } catch {}
    showNotice(`E-book "${savedBook.title}" berhasil ditambahkan ke koleksi.`);
  };

  const handleConfirmDeleteBooks = (targets: SibiBook[]) => {
    if (targets.length === 0) return;
    const targetIds = new Set(targets.map((b) => b.id));
    const customIdsToRemove = new Set(
      (localCustomBooks || []).filter((b) => targetIds.has(b.id)).map((b) => b.id)
    );
    const nextCustom = (localCustomBooks || []).filter((b) => !customIdsToRemove.has(b.id));
    const nextHidden = Array.from(new Set([...hiddenBookIds, ...Array.from(targetIds)]));

    setLocalCustomBooks(nextCustom);
    setHiddenBookIds(nextHidden);
    setSelectedBookIds((prev) => {
      const next = new Set(prev);
      targetIds.forEach((id) => next.delete(id));
      return next;
    });
    if (selectedBook && targetIds.has(selectedBook.id)) {
      setSelectedBook(null);
    }
    setDeleteConfirmBooks([]);

    try {
      localStorage.setItem('smasa_ruangbaca_hidden_ids', JSON.stringify(nextHidden));
    } catch {}
    try {
      db.updateSettingsDraft({
        ruangBacaCustomBooks: nextCustom,
        ruangBacaHiddenBookIds: nextHidden,
        _settingsUpdatedAt: Date.now(),
      });
      db.pushToServer(true).catch(() => {});
    } catch {}
    showNotice(`${targets.length} e-book berhasil dihapus dari daftar koleksi.`);
  };

  const handleRestoreHiddenBooks = () => {
    setHiddenBookIds([]);
    try {
      localStorage.removeItem('smasa_ruangbaca_hidden_ids');
    } catch {}
    try {
      db.updateSettingsDraft({
        ruangBacaHiddenBookIds: [],
        _settingsUpdatedAt: Date.now(),
      });
      db.pushToServer(true).catch(() => {});
    } catch {}
    showNotice('Seluruh e-book bawaan yang terhapus berhasil dipulihkan.');
  };

  const toggleSelectBookId = (id: string) => {
    setSelectedBookIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectCurrentPage = () => {
    const allOnPage = paginatedBooks.length > 0 && paginatedBooks.every((b) => selectedBookIds.has(b.id));
    setSelectedBookIds((prev) => {
      const next = new Set(prev);
      if (allOnPage) {
        paginatedBooks.forEach((b) => next.delete(b.id));
      } else {
        paginatedBooks.forEach((b) => next.add(b.id));
      }
      return next;
    });
  };

  const selectAllFilteredBooks = () => {
    setSelectedBookIds(new Set(filteredBooks.map((b) => b.id)));
  };

  const getExportTargetBooks = (): SibiBook[] => {
    if (selectedBookIds.size > 0) {
      return combinedBooks.filter((b) => selectedBookIds.has(b.id));
    }
    return filteredBooks;
  };

  const buildEbookExportRows = (list: SibiBook[]) =>
    list.map((b, idx) => ({
      No: idx + 1,
      'Judul E-Book': b.title || '-',
      'Penulis / Pengarang': b.writer || '-',
      Penerbit: b.publisher || '-',
      'Tahun Terbit': b.published_year || '-',
      Kelas: b.class || 'Umum',
      'Kategori / Mata Pelajaran': b.subject || b.category || '-',
      'Tipe Buku (buku_siswa / buku_guru)': b.book_type || 'buku_siswa',
      DDC: b.ddc || resolveBookDdc(b).code,
      ISBN: b.isbn || '-',
      'Link PDF / E-Book (Wajib)': b.attachment || b.sibiUrl || '-',
      'Link Cover Buku (Opsional)': b.image || '-',
      'Deskripsi / Sinopsis (Opsional)': b.description || '-',
      Sumber: formatBookTypeLabel(b),
    }));

  const handleExportBooksExcel = () => {
    const list = getExportTargetBooks();
    if (list.length === 0) {
      showNotice('Tidak ada e-book untuk diekspor.');
      return;
    }
    const rows = buildEbookExportRows(list);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 45 },
      { wch: 28 },
      { wch: 28 },
      { wch: 12 },
      { wch: 12 },
      { wch: 26 },
      { wch: 20 },
      { wch: 10 },
      { wch: 18 },
      { wch: 48 },
      { wch: 36 },
      { wch: 40 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Koleksi E-Book');
    const suffix = selectedBookIds.size > 0 ? `Terpilih_${list.length}` : `Filter_${list.length}`;
    XLSX.writeFile(wb, `Koleksi_EBook_${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showNotice(`Berhasil mengekspor ${list.length.toLocaleString('id-ID')} e-book ke Excel (.xlsx).`);
  };

  const handleExportBooksCsv = () => {
    const list = getExportTargetBooks();
    if (list.length === 0) {
      showNotice('Tidak ada e-book untuk diekspor.');
      return;
    }
    const rows = buildEbookExportRows(list);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Koleksi E-Book');
    const csvStr = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Koleksi_EBook_${list.length}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`Berhasil mengekspor ${list.length.toLocaleString('id-ID')} e-book ke CSV (.csv).`);
  };

  const handleImportPresetBatch = (presetName: string, batchBooks: CustomEbookRuangBaca[]) => {
    const existingTitles = new Set(
      (localCustomBooks || []).map((b) => b.title.toLowerCase().trim())
    );
    const newItems = batchBooks.filter(
      (b) => !existingTitles.has(b.title.toLowerCase().trim())
    );
    const updated = [...newItems, ...(localCustomBooks || [])];
    setLocalCustomBooks(updated);
    try {
      db.updateSettingsDraft({
        ruangBacaCustomBooks: updated,
        _settingsUpdatedAt: Date.now(),
      });
      db.pushToServer(true).catch(() => {});
    } catch {}
  };

  const handleCopyTextContent = () => {
    if (!textContent?.fullText) return;
    navigator.clipboard.writeText(textContent.fullText).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    });
  };

  const handleDownloadTextFile = () => {
    if (!textContent?.fullText || !readingBook) return;
    const blob = new Blob([textContent.fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${readingBook.title.replace(/[^a-zA-Z0-9_\-\s]/g, '_')}_ModeTeks.txt`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const renderHighlightedText = (text: string, query: string) => {
    if (!query || query.trim() === '') return text;
    const cleanQuery = query.trim();
    const parts = text.split(new RegExp(`(${cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return (
      <>
        {parts.map((part, i) =>
          part.toLowerCase() === cleanQuery.toLowerCase() ? (
            <mark key={i} className="bg-amber-300 text-slate-900 px-1 rounded-xs font-bold shadow-2xs">
              {part}
            </mark>
          ) : (
            part
          )
        )}
      </>
    );
  };

  const formatCategoryLabel = (b: SibiBook) => {
    if (isEbookSunnahBook(b)) {
      return b.subject || 'Ebook Sunnah';
    }
    const unified = UNIFIED_TOPIC_CATEGORIES.find((c) => c.id === getUnifiedBookCategory(b));
    if (unified) return unified.shortLabel;
    if (isSmadaBook(b)) return b.subject || 'E-Book SMAN 2 PPU';
    if (isUiMedanBook(b)) return b.subject || 'Fiksi & Literasi UI Medan';
    if (b.isCustom) return 'E-Book Sekolah';
    return 'Koleksi E-Book';
  };

  const formatBookTypeLabel = (b: SibiBook) => {
    if (isDbukuIsparmoBook(b)) {
      const bt = (b.book_type || '').toLowerCase();
      return bt.includes('guru') ? 'D-Buku Isparmo (Guru)' : 'D-Buku Isparmo (Siswa)';
    }
    if (isSejarahIndonesiaBook(b)) {
      return b.id.startsWith('SEJARAH-SNI-')
        ? 'Sejarah Nasional Indonesia (SNI)'
        : 'Sejarah Indonesia (Pustaka Budaya)';
    }
    if (isEbookSunnahBook(b)) return 'Ebook Sunnah (ebooksunnah.com)';
    if (isSmadaBook(b)) return 'E-Book SMAN 2 PPU';
    if (isUiMedanBook(b)) return 'E-Book UI Medan';
    if (isRowlandBook(b)) return 'Pustaka Rowland';
    const bt = (b.book_type || '').toLowerCase();
    if (bt.includes('guru')) return 'Buku Panduan Guru';
    if ((b.category || '').toLowerCase().includes('non_teks')) return 'Bacaan Literasi';
    return 'Buku Siswa SIBI';
  };

  // Sync initialSelectedBook in modalOnly mode and enrich with matching full catalog entry (custom/preset/coverOverrides)
  useEffect(() => {
    if (!modalOnly || readingBook) return;
    if (!initialSelectedBook || !initialSelectedBook.id) {
      setSelectedBook(null);
      return;
    }
    const matched = combinedBooks.find((b) => b.id === initialSelectedBook.id);
    if (matched) {
      setSelectedBook(matched);
    } else {
      setSelectedBook(normalizeInitialBook(initialSelectedBook));
    }
  }, [modalOnly, initialSelectedBook?.id, combinedBooks]);

  return (
    <div id={modalOnly ? undefined : 'ruang-baca-sibi-section'} className={modalOnly ? undefined : 'space-y-5'}>
      {!modalOnly && (
        <>
      {/* 1. SLEEK INSTITUTIONAL ROYAL-BLUE HERO HEADER (Full-Width, Zero Squishing, Zero Clipping) */}
      <div className="bg-gradient-to-br from-[#092C61] via-[#0E4391] to-[#1458B5] rounded-2xl p-5 sm:p-7 text-white shadow-lg border border-blue-900/20 relative overflow-hidden">
        {/* Subtle Architectural Glows */}
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-sky-300/12 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-16 w-52 h-52 rounded-full bg-blue-300/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-5">
          {/* Full-width Title & Description Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white leading-tight">
                {settings?.ruangBacaJudul || 'Ruang Baca Virtual & Perpustakaan E-Book Digital'}
              </h2>
              <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
                {settings?.ruangBacaSubjudul ||
                  'Koleksi buku elektronik terpadu dari SIBI Kemdikbud, D-Buku Isparmo (dbuku.isparmo.com), Sejarah Indonesia, SMAN 2 PPU, UI Medan, dan Pustaka Rowland Pasaribu. Klik cover buku untuk langsung membaca atau mengunduh PDF.'}
              </p>
            </div>

            {/* Clean Quick Summary Indicator on Desktop */}
            <div className="hidden md:flex items-center gap-4 shrink-0 text-right border-l border-white/15 pl-5">
              <div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                  {loading ? '...' : combinedBooks.length.toLocaleString('id-ID')}
                </div>
                <div className="text-[11px] text-blue-200 font-medium mt-1">Total E-Book Tersedia</div>
              </div>
            </div>
          </div>

          {/* Dedicated Full-Width Admin Action Bar (Wraps gracefully, zero overflow/clipping, unified palette) */}
          {isAdmin && (
            <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null);
                  setShowManualAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#0B428A] font-bold text-xs shadow-xs transition-all whitespace-nowrap cursor-pointer"
                title="Tambah e-book atau dokumen secara manual dengan form lengkap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Tambah Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'table' ? 'grid' : 'table')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold text-xs border transition-all whitespace-nowrap cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-sky-300 text-[#092C61] border-sky-200 font-bold'
                    : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
                }`}
                title="Buka tampilan tabel koleksi untuk pilih, edit, hapus, ekspor & cetak e-book"
              >
                <Table className="w-3.5 h-3.5" />
                <span>{viewMode === 'table' ? 'Mode Grid Cover' : 'Kelola Daftar E-Book'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExcelImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Impor daftar e-book dari file Excel atau CSV"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-300" />
                <span>Impor Excel / CSV</span>
              </button>

              <button
                type="button"
                onClick={handleExportBooksExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Ekspor e-book terpilih atau sesuai filter ke file Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                <span>Ekspor Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Cetak daftar koleksi e-book atau unduh PDF resmi"
              >
                <Printer className="w-3.5 h-3.5 text-amber-300" />
                <span>Cetak / PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAutoSyncModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Status koneksi SIBI & Sinkronisasi 1-klik koleksi Kurikulum Merdeka"
              >
                <RefreshCw className="w-3.5 h-3.5 text-sky-200" />
                <span>Sinkronisasi SIBI</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBulkImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Buka menu import massal e-book dari link website lain atau Google Drive"
              >
                <Globe className="w-3.5 h-3.5 text-sky-200" />
                <span>Import Web &amp; Drive</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStatsModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
                title="Lihat statistik pembacaan, buku paling sering diakses, dan ekspor data"
              >
                <BarChart3 className="w-3.5 h-3.5 text-amber-300" />
                <span>Statistik</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Action Notification Banner */}
      {actionToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast('')}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. CRISP 4-COLUMN INSTITUTIONAL WHITE KPI CARDS (Harmonized with Portal Digilib) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Total Koleksi</div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
              {loading ? '...' : combinedBooks.length.toLocaleString('id-ID')}
            </div>
            <div className="text-[11px] text-blue-700 font-medium truncate">
              {filteredBooks.length.toLocaleString('id-ID')} tampil di filter
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={isAdmin ? () => setShowStatsModal(true) : undefined}
          className={`bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5 text-left transition-all ${
            isAdmin ? 'hover:shadow-md hover:border-amber-300 cursor-pointer' : 'cursor-default'
          }`}
          title={isAdmin ? 'Klik untuk membuka riwayat & statistik lengkap' : undefined}
        >
          <div className="w-11 h-11 rounded-xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Eye className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Total Akses Baca</div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
              {totalReads.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-semibold text-slate-500">kali</span>
            </div>
            <div className="text-[11px] text-slate-500 truncate">Tercatat real-time</div>
          </div>
        </button>

        <button
          type="button"
          onClick={isAdmin ? () => setShowStatsModal(true) : undefined}
          className={`bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5 text-left transition-all ${
            isAdmin ? 'hover:shadow-md hover:border-emerald-300 cursor-pointer' : 'cursor-default'
          }`}
          title={topReadBook ? topReadBook.title : 'Belum ada data'}
        >
          <div className="w-11 h-11 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Buku Terpopuler</div>
            <div className="text-sm font-extrabold text-slate-900 truncate leading-snug mt-0.5">
              {topReadBook ? topReadBook.title : 'Belum Ada Pembacaan'}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium truncate">
              {topReadBook ? `${topReadBook.readCount} kali dibaca` : 'Mulai baca sekarang'}
            </div>
          </div>
        </button>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-slate-500 truncate">DDC Terfavorit</div>
            <div
              className="text-sm font-extrabold text-slate-900 truncate leading-snug mt-0.5"
              title={topDdcClass ? topDdcClass.name : '000 Karya Umum'}
            >
              {topDdcClass ? topDdcClass.name : '000 Karya Umum'}
            </div>
            <div className="text-[11px] text-violet-700 font-medium truncate">
              {topDdcClass ? `${topDdcClass.count} pembacaan aktif` : 'Klasifikasi DDC 000–900'}
            </div>
          </div>
        </div>
      </div>

      {/* Bulk Cover Search Progress Banner */}
      {isBulkSearchingCovers && (
        <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-3xl space-y-2.5 text-xs shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-emerald-950">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
              <span>
                Mencari & Memasang Cover Buku Asli Secara Massal (Google Books, Open Library & Wikipedia)...
              </span>
            </span>
            <div className="flex items-center gap-3">
              <span>
                Diproses: <strong>{bulkCoverProgress.current}</strong> /{' '}
                <strong>{bulkCoverProgress.total}</strong> judul •{' '}
                <strong className="text-emerald-700">{bulkCoverProgress.found} Cover Asli Ditemukan</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  stopBulkRef.current = true;
                }}
                className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Hentikan
              </button>
            </div>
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

      {bulkStatusNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bulkStatusNotice}</span>
          </div>
          <button
            onClick={() => setBulkStatusNotice('')}
            className="text-emerald-700 hover:text-emerald-950 font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter, DDC Browser, Unified Category & Search Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        {/* Top Row: Search Input, Quick Tags & View Mode Toggle */}
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="flex flex-col sm:flex-row gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Pencarian langsung: judul e-book, nomor DDC (510, 530, 899), penulis, topik (Matematika, Tere Liye, Fisika, Sejarah, Filsafat)..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:outline-blue-600 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    aria-label="Hapus pencarian"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <select
                aria-label="Pilih kategori langsung di bilah pencarian Ruang Baca Virtual"
                value={detailCategory}
                onChange={(e) => {
                  setDetailCategory(e.target.value);
                  setCurrentPage(1);
                }}
                className="sm:w-56 md:w-64 px-3 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-2xl text-xs font-semibold text-slate-700 focus:bg-white focus:outline-blue-600 transition-all shrink-0 cursor-pointer"
              >
                <option value="ALL">Semua Kategori ({detailCategoryOptions.length})</option>
                {detailCategoryOptions.map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.name} ({opt.count.toLocaleString('id-ID')})
                  </option>
                ))}
              </select>
            </div>

            {/* View Mode Switcher + Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Grid / List / Table Mode */}
              <div className="inline-flex bg-slate-100 p-0.5 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    viewMode === 'grid'
                      ? 'bg-white text-[#0B428A] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                  title="Tampilan Grid Kartu"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    viewMode === 'list'
                      ? 'bg-white text-[#0B428A] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                  title="Tampilan Baris Ringkas"
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Daftar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    viewMode === 'table'
                      ? 'bg-white text-[#0B428A] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                  title="Tampilan Tabel Kelola (Pilih, Edit, Hapus, Ekspor, Impor, Cetak)"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tabel</span>
                </button>
              </div>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => handleBulkFetchRealCovers('filtered')}
                    disabled={loading || isBulkSearchingCovers}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-2xl text-xs font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    title="Cari dan pasang cover buku asli secara massal dari Google Books, Open Library & Wikipedia"
                  >
                    <ImageIcon className={`w-3.5 h-3.5 ${isBulkSearchingCovers ? 'animate-pulse' : ''}`} />
                    <span>
                      {isBulkSearchingCovers
                        ? `Mencari Cover (${bulkCoverProgress.current}/${bulkCoverProgress.total})...`
                        : `Cari Cover Massal (${booksWithoutRealCover.length})`}
                    </span>
                  </button>

                  <button
                    onClick={() => loadSibiCatalog(true)}
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 disabled:opacity-50"
                    title="Hitung Ulang & Segarkan Seluruh E-Book dari Semua Sumber"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
                    <span className="hidden sm:inline">Segarkan</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quick Search Tags */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>Pencarian Cepat:</span>
            </span>
            {[
              'Matematika',
              'Fisika',
              'Kimia',
              'Biologi',
              'Informatika',
              'Bahasa Indonesia',
              'Bahasa Inggris',
              'Sejarah',
              'Sosiologi',
              'Novel Tere Liye',
              'Filsafat',
              'Bank Soal UTBK',
            ].map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => {
                  setSearchQuery(kw);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                  searchQuery.toLowerCase() === kw.toLowerCase()
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
                }`}
              >
                {kw}
              </button>
            ))}
          </div>

          {/* All-Collection Dropdown Filters (Kategori, Format, Urutkan + Reset Filter) */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
              <select
                aria-label="Filter kategori semua koleksi Ruang Baca Virtual"
                value={detailCategory}
                onChange={(e) => {
                  setDetailCategory(e.target.value);
                  setCurrentPage(1);
                }}
                className="lg:col-span-5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
              >
                <option value="ALL">Semua Kategori ({detailCategoryOptions.length})</option>
                {detailCategoryOptions.map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.name} ({opt.count.toLocaleString('id-ID')})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter format koleksi Ruang Baca Virtual"
                value={formatFilter}
                onChange={(e) => {
                  setFormatFilter(e.target.value as 'ALL' | 'FISIK' | 'PDF' | 'EPUB' | 'MOBI');
                  setCurrentPage(1);
                }}
                className="lg:col-span-3 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
              >
                <option value="ALL">Semua Format</option>
                <option value="FISIK">Buku Fisik</option>
                <option value="PDF">E-Book PDF</option>
                <option value="EPUB">E-Book EPUB</option>
                <option value="MOBI">E-Book MOBI</option>
              </select>

              <select
                aria-label="Urutkan koleksi Ruang Baca Virtual"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as 'TERBARU' | 'JUDUL_ASC' | 'TAHUN_DESC');
                  setCurrentPage(1);
                }}
                className="lg:col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
              >
                <option value="TERBARU">Terbaru</option>
                <option value="JUDUL_ASC">Judul A–Z</option>
                <option value="TAHUN_DESC">Tahun Terbaru</option>
              </select>

              <button
                type="button"
                disabled={!hasActiveRuangBacaFilters}
                onClick={() => resetAllRuangBacaFilters(false)}
                className={`lg:col-span-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  hasActiveRuangBacaFilters
                    ? 'bg-white border-blue-200 text-[#2563EB] hover:bg-blue-50 hover:text-[#1D4ED8] cursor-pointer'
                    : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                Reset Filter
              </button>
            </div>
          </div>

          {/* Repository & Source Filter Tabs (Hanya tampil di Panel Admin/Petugas, disembunyikan di Tampilan Publik) */}
          {!hideSourceFilter && isAdminOrPetugas && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Library className="w-3.5 h-3.5 text-blue-600" />
                <span>Pilih Sumber & Repositori E-Book:</span>
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">
                {filteredBooks.length.toLocaleString('id-ID')} e-book tampil
              </span>
            </div>

            <HorizontalSubmenuBar ariaLabel="Submenu Sumber Repositori E-Book" navClassName="gap-2">
              <button
                type="button"
                onClick={() => {
                  setLevelFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'ALL'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>Semua Sumber</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'ALL' ? 'text-blue-200' : 'text-slate-400'}`}>
                  ({combinedBooks.length.toLocaleString('id-ID')})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('SMA_SMK');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'SMA_SMK'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>SIBI Kemdikbud (SMA)</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'SMA_SMK' ? 'text-blue-200' : 'text-slate-400'}`}>
                  ({sibiCount})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('DBUKU_ISPARMO');
                  setDbukuCurriculum('ALL');
                  setDbukuJenjang('ALL');
                  setDbukuKelas('ALL');
                  setDbukuTipe('ALL');
                  setTopicCategory('ALL');
                  setDdcFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'DBUKU_ISPARMO'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-sky-50/80 border border-sky-200 hover:bg-sky-100/80 text-[#0B428A]'
                }`}
                title="Seluruh koleksi buku PDF dari https://dbuku.isparmo.com/"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>D-Buku Isparmo</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'DBUKU_ISPARMO' ? 'text-blue-200' : 'text-sky-700/80'}`}>
                  ({dbukuIsparmoCount.toLocaleString('id-ID')})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('SEJARAH_INDONESIA');
                  setSejarahSubSeries('ALL');
                  setTopicCategory('ALL');
                  setDdcFilter('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'SEJARAH_INDONESIA'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-amber-50/80 border border-amber-200 hover:bg-amber-100/80 text-amber-900'
                }`}
                title="Koleksi Sejarah Indonesia: Dinamika Kebangsaan (Jilid I–V) & Sejarah Nasional Indonesia (Jilid I–VI)"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Sejarah Indonesia</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'SEJARAH_INDONESIA' ? 'text-blue-200' : 'text-amber-700'}`}>
                  ({sejarahIndonesiaCount})
                </span>
              </button>

              {driveEbookCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLevelFilter('DRIVE_EBOOK');
                    setTopicCategory('ALL');
                    setDdcFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    levelFilter === 'DRIVE_EBOOK'
                      ? 'bg-[#0B428A] text-white shadow-xs'
                      : 'bg-emerald-50/80 border border-emerald-200 hover:bg-emerald-100/80 text-emerald-900'
                  }`}
                  title="Koleksi Ebook & Novel, Buku Anak, @sapphicurates & Himpunan Kitab PDF (siap baca & unduh)"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>E-Book &amp; Novel</span>
                  <span className={`tabular-nums text-[11px] ${levelFilter === 'DRIVE_EBOOK' ? 'text-blue-200' : 'text-emerald-700'}`}>
                    ({driveEbookCount.toLocaleString('id-ID')})
                  </span>
                </button>
              )}

              {driveEbookIntlCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLevelFilter('DRIVE_EBOOK_INTL');
                    setDriveIntlFormat('ALL');
                    setTopicCategory('ALL');
                    setDdcFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    levelFilter === 'DRIVE_EBOOK_INTL'
                      ? 'bg-[#0B428A] text-white shadow-xs'
                      : 'bg-indigo-50/80 border border-indigo-200 hover:bg-indigo-100/80 text-indigo-900'
                  }`}
                  title="Koleksi EBOOKPHP3, Kindled, Oxford VSI & Cambridge IELTS (EPUB, MOBI, PDF siap baca & unduh)"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>E-Book Internasional</span>
                  <span className={`tabular-nums text-[11px] ${levelFilter === 'DRIVE_EBOOK_INTL' ? 'text-blue-200' : 'text-indigo-700'}`}>
                    ({driveEbookIntlCount.toLocaleString('id-ID')})
                  </span>
                </button>
              )}

              {ebookSunnahCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLevelFilter('EBOOK_SUNNAH');
                    setTopicCategory('ALL');
                    setDdcFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    levelFilter === 'EBOOK_SUNNAH'
                      ? 'bg-[#0B428A] text-white shadow-xs'
                      : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span>Ebook Sunnah</span>
                  <span className={`tabular-nums text-[11px] ${levelFilter === 'EBOOK_SUNNAH' ? 'text-blue-200' : 'text-slate-400'}`}>
                    ({ebookSunnahCount})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('ROWLAND');
                  setRowlandSubCategory('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'ROWLAND'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>Rowland Pasaribu</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'ROWLAND' ? 'text-blue-200' : 'text-slate-400'}`}>
                  ({rowlandCount})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('SMADA');
                  setSmadaSubCategory('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'SMADA'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>SMAN 2 PPU</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'SMADA' ? 'text-blue-200' : 'text-slate-400'}`}>
                  ({smadaCount})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('UIMEDAN');
                  setUiMedanSubCategory('ALL');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'UIMEDAN'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>UI Medan</span>
                <span className={`tabular-nums text-[11px] ${levelFilter === 'UIMEDAN' ? 'text-blue-200' : 'text-slate-400'}`}>
                  ({uiMedanCount})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLevelFilter('NONTEKS');
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  levelFilter === 'NONTEKS'
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>Non-Teks &amp; Fiksi</span>
              </button>
            </HorizontalSubmenuBar>

            {/* Sub-Filter Format Khusus E-Book Internasional (EPUB / MOBI / PDF) */}
            {levelFilter === 'DRIVE_EBOOK_INTL' && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 bg-indigo-50/80 p-3 rounded-2xl border border-indigo-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-indigo-950 mr-1">Format Berkas:</span>
                  {(['ALL', 'epub', 'mobi', 'pdf'] as const).map((fmt) => {
                    const cnt =
                      fmt === 'ALL'
                        ? driveEbookIntlCount
                        : combinedBooks.filter(
                            (b) => isDriveEbookIntlBook(b) && (b.type || 'pdf').toLowerCase() === fmt
                          ).length;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setDriveIntlFormat(fmt);
                          setCurrentPage(1);
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                          driveIntlFormat === fmt
                            ? 'bg-indigo-700 text-white shadow-xs'
                            : 'bg-white text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        {fmt === 'ALL' ? 'Semua' : fmt.toUpperCase()} ({cnt.toLocaleString('id-ID')})
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] font-medium text-indigo-800">
                  EPUB dapat dibaca langsung di aplikasi · MOBI untuk unduh Kindle/Calibre · PDF streaming cepat
                </span>
              </div>
            )}

            {/* Sub-Filter Khusus Koleksi D-BUKUSEKOLAH (https://dbuku.isparmo.com/) */}
            {levelFilter === 'DBUKU_ISPARMO' && (
              <div className="pt-2 flex flex-col gap-2.5 bg-sky-50/80 p-3.5 rounded-2xl border border-sky-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#0B428A] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-700" />
                    <span>Katalog PDF D-BUKUSEKOLAH Isparmo ({dbukuIsparmoCount.toLocaleString('id-ID')} buku PDF)</span>
                  </span>
                  <a
                    href="https://dbuku.isparmo.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-[#0B428A] underline"
                  >
                    <span>dbuku.isparmo.com</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <select
                    value={dbukuCurriculum}
                    onChange={(e) => {
                      setDbukuCurriculum(e.target.value as any);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-2 bg-white border border-sky-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B428A]"
                  >
                    <option value="ALL">Semua Kurikulum</option>
                    <option value="MERDEKA">Kurikulum Merdeka</option>
                    <option value="2013">Kurikulum 2013</option>
                  </select>

                  <select
                    value={dbukuJenjang}
                    onChange={(e) => {
                      setDbukuJenjang(e.target.value as any);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-2 bg-white border border-sky-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B428A]"
                  >
                    <option value="ALL">Semua Jenjang</option>
                    <option value="SD">SD / MI</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SMA">SMA / MA</option>
                    <option value="SMK">SMK / MAK</option>
                    <option value="DIKSUS">Pendidikan Khusus (Diksus)</option>
                    <option value="PAUD">PAUD / TK</option>
                  </select>

                  <select
                    value={dbukuKelas}
                    onChange={(e) => {
                      setDbukuKelas(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-2 bg-white border border-sky-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B428A]"
                  >
                    <option value="ALL">Semua Kelas</option>
                    {Array.from({ length: 12 }, (_, idx) => String(idx + 1)).map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>

                  {!isSiswa && (
                    <select
                      value={dbukuTipe}
                      onChange={(e) => {
                        setDbukuTipe(e.target.value as any);
                        setCurrentPage(1);
                      }}
                      className="px-3 py-2 bg-white border border-sky-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B428A]"
                    >
                      <option value="ALL">Semua Tipe Buku</option>
                      <option value="buku_siswa">Buku Siswa</option>
                      <option value="buku_guru">Buku Panduan Guru</option>
                    </select>
                  )}
                </div>
              </div>
            )}

            {/* Sub-Filter Khusus Koleksi Sejarah Indonesia (Dinamika Kebangsaan + SNI Jilid I–VI) */}
            {levelFilter === 'SEJARAH_INDONESIA' && (
              <div className="pt-2 flex flex-col gap-2.5 bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1 mr-1">
                      <Landmark className="w-3.5 h-3.5 text-amber-700" />
                      <span>Seri Buku Sejarah Indonesia:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSejarahSubSeries('ALL');
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        sejarahSubSeries === 'ALL'
                          ? 'bg-amber-800 text-white shadow-xs'
                          : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      Semua ({sejarahIndonesiaCount})
                    </button>
                    {SEJARAH_INDONESIA_SERIES.map((ser) => {
                      const seriesCount = combinedBooks.filter((b) =>
                        ser.id === 'DINAMIKA_KEBANGSAAN'
                          ? b.id.startsWith('SEJARAH-BARU-')
                          : b.id.startsWith('SEJARAH-SNI-')
                      ).length;
                      return (
                        <button
                          key={ser.id}
                          type="button"
                          onClick={() => {
                            setSejarahSubSeries(ser.id);
                            setCurrentPage(1);
                          }}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                            sejarahSubSeries === ser.id
                              ? 'bg-amber-800 text-white shadow-xs'
                              : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {ser.label} ({seriesCount})
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => loadSibiCatalog(true)}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
                      title="Muat ulang & sinkronkan file PDF terbaru dari Folder Google Drive BUKU SEJARAH BARU"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                      <span>Sinkronkan Folder Drive</span>
                    </button>
                    <a
                      href={SEJARAH_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:text-amber-950 underline"
                    >
                      <span>Buka Folder Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            )}

          </div>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3 shadow-xs">
          <RefreshCw className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
          <h3 className="font-extrabold text-base text-slate-900">
            Menghitung & Mengintegrasikan Seluruh Koleksi E-Book Digital...
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Menggabungkan daftar buku dari SIBI Kemendikdasmen, Perpustakaan SMAN 2 PPU, E-Book UI Medan, serta Pustaka Rowland Pasaribu ke dalam kategori terpadu.
          </p>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="bg-rose-50 rounded-3xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-xs font-bold text-rose-800">{error}</p>
          <button
            onClick={() => loadSibiCatalog(true)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Coba Muat Ulang
          </button>
        </div>
      )}

      {/* Results Header */}
      {!loading && !error && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <div>
              {filteredBooks.length > 0 ? (
                <span>
                  Menampilkan <strong className="text-slate-900">{startIndex + 1} - {endIndex}</strong> dari{' '}
                  <strong className="text-slate-900">{filteredBooks.length.toLocaleString('id-ID')}</strong> e-book
                  {detailCategory !== 'ALL' && (
                    <span>
                      {' '}
                      pada kategori <strong className="text-blue-700">{detailCategory}</strong>
                    </span>
                  )}
                  {formatFilter !== 'ALL' && (
                    <span>
                      {' '}
                      format <strong className="text-blue-700">{formatFilter === 'FISIK' ? 'Buku Fisik' : `E-Book ${formatFilter}`}</strong>
                    </span>
                  )}
                  {topicCategory !== 'ALL' && (
                    <span>
                      {' '}
                      pada kategori{' '}
                      <strong className="text-indigo-700">
                        {UNIFIED_TOPIC_CATEGORIES.find((c) => c.id === topicCategory)?.label}
                      </strong>
                    </span>
                  )}
                  {searchQuery && (
                    <span>
                      {' '}
                      untuk pencarian "<strong className="text-blue-700">{searchQuery}</strong>"
                    </span>
                  )}
                </span>
              ) : (
                <span>Tidak ada e-book yang sesuai dengan filter.</span>
              )}
            </div>
            {totalPages > 1 && (
              <div className="text-[11px] text-slate-500">
                Halaman <strong className="text-slate-900">{validCurrentPage}</strong> dari{' '}
                <strong className="text-slate-900">{totalPages}</strong>
              </div>
            )}
          </div>

          {/* Contextual Admin Bulk Action Bar in Grid / List Modes */}
          {isAdmin && viewMode !== 'table' && (selectedBookIds.size > 0 || hiddenBookIds.length > 0) && (
            <div className="bg-white rounded-2xl border border-blue-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#0B428A] text-white font-extrabold tabular-nums">
                  {selectedBookIds.size.toLocaleString('id-ID')} dipilih
                </span>
                <button
                  type="button"
                  onClick={toggleSelectCurrentPage}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer transition-colors"
                >
                  Pilih Halaman Ini
                </button>
                {filteredBooks.length > paginatedBooks.length && selectedBookIds.size < filteredBooks.length && (
                  <button
                    type="button"
                    onClick={selectAllFilteredBooks}
                    className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B428A] font-bold cursor-pointer transition-colors"
                  >
                    Pilih Semua Filter ({filteredBooks.length.toLocaleString('id-ID')})
                  </button>
                )}
                {selectedBookIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedBookIds(new Set())}
                    className="text-slate-500 hover:text-slate-800 font-semibold underline cursor-pointer"
                  >
                    Batal Pilih
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedBookIds.size === 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = combinedBooks.find((b) => selectedBookIds.has(b.id));
                      if (target) {
                        setEditingBook(target);
                        setShowManualAddModal(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                {selectedBookIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const targets = combinedBooks.filter((b) => selectedBookIds.has(b.id));
                      if (targets.length > 0) setDeleteConfirmBooks(targets);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus ({selectedBookIds.size})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportBooksExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Ekspor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / PDF</span>
                </button>
                {hiddenBookIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreHiddenBooks}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Pulihkan ({hiddenBookIds.length})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Book Cards Display (Table, Grid, or List View) */}
          {viewMode === 'table' ? (
            <RuangBacaCollectionTable
              books={paginatedBooks}
              totalFilteredCount={filteredBooks.length}
              startIndex={startIndex}
              selectedIds={selectedBookIds}
              readStatsMap={readStatsMap}
              isAdmin={isAdmin}
              hiddenCount={hiddenBookIds.length}
              formatCategoryLabel={formatCategoryLabel}
              formatBookTypeLabel={formatBookTypeLabel}
              onToggleSelect={toggleSelectBookId}
              onToggleSelectPage={toggleSelectCurrentPage}
              onSelectAllFiltered={selectAllFilteredBooks}
              onClearSelection={() => setSelectedBookIds(new Set())}
              onReadBook={(b) => {
                setIframeErrorOccurred(false);
                setIframeLoading(true);
                setReaderEngine(pickOptimalReaderEngine(b));
                setReadingBook(b);
              }}
              onInspectBook={(b) => {
                setSelectedBook(b);
                setSingleCoverCandidates([]);
              }}
              onEditBook={(b) => {
                setEditingBook(b);
                setShowManualAddModal(true);
              }}
              onDeleteBook={(b) => setDeleteConfirmBooks([b])}
              onDeleteSelected={() => {
                const targets = combinedBooks.filter((b) => selectedBookIds.has(b.id));
                if (targets.length > 0) setDeleteConfirmBooks(targets);
              }}
              onExportExcel={handleExportBooksExcel}
              onExportCsv={handleExportBooksCsv}
              onOpenImportExcel={() => setShowExcelImportModal(true)}
              onOpenPrintModal={() => setShowPrintModal(true)}
              onOpenManualAdd={() => {
                setEditingBook(null);
                setShowManualAddModal(true);
              }}
              onRestoreHidden={handleRestoreHiddenBooks}
            />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
              {paginatedBooks.map((b) => {
                const catLabel = formatCategoryLabel(b);
                const typeLabel = formatBookTypeLabel(b);
                const isRowland = isRowlandBook(b);
                const isSmada = isSmadaBook(b);
                const isUiMedan = isUiMedanBook(b);
                const ddcInfo = resolveBookDdc(b);
                const bookStat = readStatsMap[b.id];
                const readCount = bookStat?.readCount || 0;
                const isChecked = selectedBookIds.has(b.id);

                return (
                  <div
                    key={`${b.id}-${b.slug}`}
                    onClick={() => {
                      setSelectedBook(b);
                      setSingleCoverCandidates([]);
                    }}
                    className={`bg-white rounded-2xl border p-2 sm:p-2.5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between cursor-pointer group relative overflow-hidden ${
                      isChecked
                        ? 'border-[#0B428A] ring-2 ring-[#0B428A]/20 bg-blue-50/20'
                        : 'border-slate-200/90 hover:border-blue-500'
                    }`}
                  >
                    <div>
                      {/* Admin Quick Select & Edit/Delete Controls */}
                      {isAdmin && (
                        <div
                          className="flex items-center justify-between gap-1 mb-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectBookId(b.id)}
                              className="rounded border-slate-300 text-[#0B428A] focus:ring-[#0B428A] cursor-pointer"
                            />
                            <span>Pilih</span>
                          </label>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBook(b);
                                setShowManualAddModal(true);
                              }}
                              className="p-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer transition-colors"
                              title="Edit E-Book"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmBooks([b])}
                              className="p-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                              title="Hapus E-Book"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Full-Bleed Book Cover Stage (2:3) with Hover Action */}
                      <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 ring-1 ring-black/5 relative mb-2 shadow-2xs">
                        <BookCover
                          coverUrl={b.image}
                          pdfUrl={getBookFileExt(b) === 'pdf' ? b.attachment : undefined}
                          title={b.title}
                          author={b.writer}
                          category={catLabel}
                          ddc={ddcInfo.code}
                          publisher={b.publisher}
                          year={b.published_year}
                          size="md"
                          className="!w-full !h-full rounded-xl transition-transform duration-300 group-hover:scale-[1.03]"
                        />

                        {/* Compact Top-Right Corner Tag (Kelas / Read Count) */}
                        <div className="absolute top-1.5 right-1.5 z-20 flex flex-col items-end gap-1">
                          {b.class && b.class !== 'Umum' && (
                            <div className="px-1.5 py-0.5 rounded-md bg-[#0B428A]/90 text-white text-[9px] font-bold shadow-xs">
                              Kls {b.class}
                            </div>
                          )}
                          {readCount > 0 && (
                            <div className="px-1.5 py-0.5 rounded-md bg-amber-500/95 text-slate-950 text-[9px] font-extrabold shadow-xs flex items-center gap-0.5">
                              <Eye className="w-2.5 h-2.5" />
                              <span>{readCount}x</span>
                            </div>
                          )}
                        </div>

                        {/* Hover Overlay Prompting Click for Baca & Unduh */}
                        <div className="absolute inset-0 bg-slate-950/65 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-30 flex flex-col items-center justify-center p-2 text-center gap-1.5">
                          <div className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold text-[11px] shadow-md flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Baca PDF</span>
                          </div>
                          <span className="text-[9px] text-slate-200 font-medium line-clamp-1">
                            {typeLabel}
                          </span>
                        </div>
                      </div>

                      {/* Compact Unboxed Metadata */}
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium truncate">
                        <span className="truncate">{catLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 tabular-nums">{b.published_year || '2025'}</span>
                      </div>

                      <h3
                        className="font-bold text-xs text-slate-900 line-clamp-2 mt-0.5 group-hover:text-[#0B428A] transition-colors leading-snug"
                        title={b.title}
                      >
                        {b.title}
                      </h3>

                      <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={b.writer}>
                        {b.writer}
                      </p>
                    </div>

                    {/* Compact Footer Indicator */}
                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px]">
                      <span
                        className={`font-mono font-bold truncate ${
                          isRowland
                            ? 'text-amber-800'
                            : isSmada
                            ? 'text-emerald-800'
                            : isUiMedan
                            ? 'text-purple-800'
                            : 'text-[#0B428A]'
                        }`}
                      >
                        DDC {ddcInfo.code}
                      </span>
                      <span className="text-blue-600 font-bold shrink-0 group-hover:translate-x-0.5 transition-transform">
                        Baca →
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View Mode */
            <div className="space-y-3">
              {paginatedBooks.map((b) => {
                const catLabel = formatCategoryLabel(b);
                const typeLabel = formatBookTypeLabel(b);
                const ddcInfo = resolveBookDdc(b);
                const bookStat = readStatsMap[b.id];
                const readCount = bookStat?.readCount || 0;
                const isChecked = selectedBookIds.has(b.id);

                return (
                  <div
                    key={`list-${b.id}-${b.slug}`}
                    onClick={() => {
                      setSelectedBook(b);
                      setSingleCoverCandidates([]);
                    }}
                    className={`bg-white rounded-2xl border p-4 shadow-2xs hover:shadow-md transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer group ${
                      isChecked
                        ? 'border-[#0B428A] ring-2 ring-[#0B428A]/15 bg-blue-50/20'
                        : 'border-slate-200 hover:border-blue-500'
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      {isAdmin && (
                        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectBookId(b.id)}
                            className="rounded border-slate-300 text-[#0B428A] focus:ring-[#0B428A] cursor-pointer w-4 h-4"
                            aria-label={`Pilih ${b.title}`}
                          />
                        </div>
                      )}
                      <div className="w-14 sm:w-16 aspect-[2/3] rounded-lg overflow-hidden shrink-0 shadow-xs ring-1 ring-slate-200 bg-slate-50">
                        <BookCover
                          coverUrl={b.image}
                          pdfUrl={getBookFileExt(b) === 'pdf' ? b.attachment : undefined}
                          title={b.title}
                          author={b.writer}
                          category={catLabel}
                          ddc={ddcInfo.code}
                          publisher={b.publisher}
                          year={b.published_year}
                          size="sm"
                          className="!w-full !h-full rounded-lg"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${ddcInfo.badgeColor}`}>
                            DDC {ddcInfo.code} • {ddcInfo.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                            {catLabel}
                          </span>
                          {b.class && b.class !== 'Umum' && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold text-[10px]">
                              Kelas {b.class}
                            </span>
                          )}
                          {readCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-extrabold text-[10px] flex items-center gap-1">
                              <Eye className="w-3 h-3 text-amber-700" />
                              <span>{readCount}x dibaca</span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-extrabold text-sm text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                          {b.title}
                        </h3>

                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>Penulis: <strong className="text-slate-700">{b.writer}</strong></span>
                          <span>•</span>
                          <span>Penerbit: <strong className="text-slate-700">{b.publisher}</strong></span>
                          <span>•</span>
                          <span>Tahun: <strong className="text-slate-700">{b.published_year || '2024'}</strong></span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIframeErrorOccurred(false);
                          setIframeLoading(true);
                          setReaderEngine(pickOptimalReaderEngine(b));
                          setReadingBook(b);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Baca Cepat</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBook(b);
                        }}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-all"
                        title="Pilihan Lengkap & Unduh"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingBook(b);
                              setShowManualAddModal(true);
                            }}
                            className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer transition-all"
                            title="Edit E-Book"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmBooks([b]);
                            }}
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-all"
                            title="Hapus E-Book"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Empty State */}
          {filteredBooks.length === 0 && (
            <div className="py-16 text-center bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
              <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h4 className="font-extrabold text-base text-slate-900">E-Book Tidak Ditemukan</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                {formatFilter === 'FISIK'
                  ? 'Ruang Baca Virtual hanya menampilkan koleksi digital (PDF, EPUB, MOBI). Untuk buku fisik, silakan buka Katalog OPAC.'
                  : searchQuery.trim()
                  ? `Tidak ditemukan buku elektronik dengan kata kunci "${searchQuery}". Coba gunakan kata kunci atau filter lain.`
                  : 'Tidak ditemukan buku elektronik yang sesuai dengan filter kategori atau format yang dipilih.'}
              </p>
              <button
                onClick={() => resetAllRuangBacaFilters(true)}
                className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 cursor-pointer shadow-xs"
              >
                Tampilkan Semua Koleksi E-Book ({combinedBooks.length.toLocaleString('id-ID')})
              </button>
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                Menampilkan halaman <strong className="text-slate-900">{validCurrentPage}</strong> dari{' '}
                <strong className="text-slate-900">{totalPages}</strong> (Total {filteredBooks.length.toLocaleString('id-ID')} e-book)
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => handlePageChange(1)}
                  disabled={validCurrentPage === 1}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
                  title="Halaman Pertama"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handlePageChange(validCurrentPage - 1)}
                  disabled={validCurrentPage === 1}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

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

                <button
                  onClick={() => handlePageChange(validCurrentPage + 1)}
                  disabled={validCurrentPage === totalPages}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  <span>Selanjutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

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
        </>
      )}
        </>
      )}

      {typeof document !== 'undefined' && createPortal(
        <>
      {/* ===================================================================== */}
      {/* MODAL INFORMASI BUKU DIGITAL (RUANG BACA VIRTUAL)                     */}
      {/* ===================================================================== */}
      {selectedBook && (() => {
        const ddcInfo = resolveBookDdc(selectedBook);
        const bookIdBadge = selectedBook.isbn && selectedBook.isbn !== "-"
          ? selectedBook.isbn
          : `BK-${selectedBook.id.slice(0, 8).toUpperCase()}`;

        return (
          <div
            className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
            onClick={closeSelectedBook}
          >
            <div
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[92dvh] pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Top Header (Style matching image: Navy #182346, Book icon in gold badge, Badge + Title + Close X) */}
              <div className="bg-[#182346] px-4 sm:px-6 py-3.5 sm:py-4 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="p-2 sm:p-2.5 bg-amber-500/10 border border-amber-400/30 rounded-xl text-amber-400 shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-500/30 text-blue-200 border border-blue-400/30 font-bold">
                        {bookIdBadge}
                      </span>
                      <span className="text-[11px] text-blue-200 font-medium truncate">
                        {isRowlandBook(selectedBook)
                          ? "Koleksi E-Book Pustaka Rowland Pasaribu"
                          : isSmadaBook(selectedBook)
                          ? "Koleksi E-Book Perpustakaan SMAN 2 PPU"
                          : isUiMedanBook(selectedBook)
                          ? "Koleksi E-Book Universitas Imelda Medan"
                          : "Katalog E-Book Perpustakaan Digital SMASA"}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-sm sm:text-lg leading-snug line-clamp-1 text-white mt-0.5">
                      {selectedBook.title}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={closeSelectedBook}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white/80 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0 ml-2"
                  title="Tutup Modal"
                  aria-label="Tutup detail buku"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body: Two columns layout */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 text-xs space-y-5">
                <div className="flex flex-col sm:flex-row gap-6 items-start">
                  {/* Left Column: Book Cover + Cover Status + Change Cover */}
                  <div className="flex flex-col items-center sm:items-start shrink-0 w-full sm:w-auto">
                    <div className="relative group w-44 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden shadow-xl ring-1 ring-slate-200 bg-slate-100">
                      <BookCover
                        coverUrl={selectedBook.image}
                        pdfUrl={getBookFileExt(selectedBook) === 'pdf' ? selectedBook.attachment : undefined}
                        title={selectedBook.title}
                        author={selectedBook.writer}
                        category={formatCategoryLabel(selectedBook)}
                        ddc={
                          isExternalSpecialBook(selectedBook)
                            ? "E-BOOK"
                            : selectedBook.class
                            ? `KLS ${selectedBook.class}`
                            : ddcInfo.code
                        }
                        publisher={selectedBook.publisher}
                        year={selectedBook.published_year}
                        size="lg"
                        className="!w-full !h-full rounded-2xl"
                      />
                    </div>

                    {/* Cover Status / Action */}
                    <div className="mt-3 w-full text-center sm:text-left space-y-2">
                      {hasRealBookCover(selectedBook.image) ? (
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                          ✓ Cover Tersedia
                        </span>
                      ) : (
                        <span className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                          📄 Cover Menggunakan Halaman Pertama Dokumen
                        </span>
                      )}

                      {isAdmin && (
                        <>
                          <div className="space-y-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isSearchingSingleCover}
                              onClick={() => handleSearchSingleBookCoverCandidates(selectedBook)}
                              className="text-[11px] font-bold text-blue-600 hover:text-blue-800 underline flex items-center gap-1 cursor-pointer mx-auto sm:mx-0"
                            >
                              <ImageIcon className={`w-3.5 h-3.5 ${isSearchingSingleCover ? "animate-spin" : ""}`} />
                              <span>{isSearchingSingleCover ? "Mencari Cover..." : "Cari Otomatis Cover Asli"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIsEditingCustomCover(!isEditingCustomCover);
                                setCustomCoverUrlInput(selectedBook.image || '');
                              }}
                              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline flex items-center gap-1 cursor-pointer mx-auto sm:mx-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{isEditingCustomCover ? "Tutup Input Link Cover" : "Ganti / Pasang Cover (Link GDrive / Gambar)"}</span>
                            </button>

                            {selectedBook.attachment && selectedBook.attachment.includes('drive.google.com') && (
                              <button
                                type="button"
                                onClick={() => {
                                  const driveThumb = formatDriveCoverUrl(selectedBook.attachment);
                                  handleApplySingleBookCover(selectedBook.id, driveThumb);
                                }}
                                className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 underline flex items-center gap-1 cursor-pointer mx-auto sm:mx-0"
                                title="Gunakan file PDF di Google Drive dokumen ini sebagai cover otomatis"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Gunakan Cover dari Google Drive Dokumen Ini</span>
                              </button>
                            )}
                          </div>

                          {isEditingCustomCover && (
                            <div className="mt-2 p-2.5 bg-slate-50 border border-slate-300 rounded-xl space-y-2 text-left">
                              <label className="text-[10px] font-extrabold text-slate-700 block">
                                URL Cover (Gambar / Google Drive):
                              </label>
                              <input
                                type="text"
                                value={customCoverUrlInput}
                                onChange={(e) => setCustomCoverUrlInput(e.target.value)}
                                placeholder="https://drive.google.com/file/d/... atau https://..."
                                className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 font-mono"
                              />
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (customCoverUrlInput.trim()) {
                                      handleApplySingleBookCover(selectedBook.id, customCoverUrlInput.trim());
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-bold cursor-pointer"
                                >
                                  Terapkan Cover
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setIsEditingCustomCover(false)}
                                  className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px] font-medium cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                              <p className="text-[9px] text-slate-500 leading-tight">
                                Link Google Drive (view/preview/uc/thumbnail) otomatis diubah dan diproses jadi cover sampul berkualitas tinggi.
                              </p>
                            </div>
                          )}

                          {/* Single Book Cover Candidates Picker if found */}
                          {singleCoverCandidates.length > 0 && (
                            <div className="mt-2 p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-left space-y-1.5 max-w-[200px]">
                              <div className="text-[10px] font-extrabold text-emerald-900">
                                Pilih Cover Asli ({singleCoverCandidates.length}):
                              </div>
                              <div className="flex gap-1.5 overflow-x-auto pb-1">
                                {singleCoverCandidates.slice(0, 6).map((cand, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleApplySingleBookCover(selectedBook.id, cand.url)}
                                    className={`w-12 h-16 rounded overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                                      selectedBook.image === cand.url
                                        ? "border-emerald-600 ring-2 ring-emerald-400"
                                        : "border-slate-200 hover:border-blue-500"
                                    }`}
                                    title={`${cand.title} (${cand.source})`}
                                  >
                                    <img
                                      src={cand.url}
                                      alt={cand.title}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Metadata Details */}
                  <div className="flex-1 space-y-4 min-w-0 w-full">
                    {/* Title & Classification Badges */}
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 font-mono font-bold text-[10px] border border-blue-200">
                          DDC {ddcInfo.code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                          {formatCategoryLabel(selectedBook)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[10px]">
                          Bahasa Indonesia
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                          E-Book Digital Tersedia
                        </span>
                        {selectedBook.class && selectedBook.class !== "Umum" && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                            Kelas {selectedBook.class}
                          </span>
                        )}
                      </div>

                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                        {selectedBook.title}
                      </h2>
                    </div>

                    {/* Information Grid Box */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 bg-slate-50/70 rounded-2xl border border-slate-200/90 text-xs">
                      <div className="flex items-start gap-2.5">
                        <UserIcon className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Pengarang / Penulis</span>
                          <strong className="text-slate-900">{selectedBook.writer || "-"}</strong>
                          <span className="text-slate-400 text-[10px] ml-1">(Indonesia)</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Building className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Penerbit & Kota</span>
                          <strong className="text-slate-900">{selectedBook.publisher || "Kemendikdasmen"}</strong>
                          <span className="text-slate-400 text-[10px] ml-1">(Jakarta)</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Calendar className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Tahun Terbit & Cetakan/Edisi</span>
                          <span className="font-semibold text-slate-800">
                            Tahun {selectedBook.published_year || "2023"} • {selectedBook.curriculum ? selectedBook.curriculum : "Edisi Digital Lengkap"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Tag className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Nomor ISBN</span>
                          <span className="font-mono font-bold text-slate-900">{selectedBook.isbn || "Tidak Ada ISBN"}</span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Layers className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Deskripsi Fisik & Format</span>
                          <span className="text-slate-800 font-medium">
                            Format PDF Dokumen • E-Book Lengkap
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Sumber Koleksi E-Book</span>
                          <span className="text-slate-800 font-semibold">
                            {isRowlandBook(selectedBook)
                              ? "Pustaka Rowland Pasaribu"
                              : isSmadaBook(selectedBook)
                              ? "Perpustakaan SMAN 2 PPU"
                              : isUiMedanBook(selectedBook)
                              ? "E-Book UI Medan"
                              : "SIBI Kemendikdasmen"} • Koleksi Bebas Akses
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5 sm:col-span-2 pt-2 border-t border-slate-200/80">
                        <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-slate-500 text-[11px] block">Lokasi Rak & Penempatan Koleksi</span>
                          <span className="font-bold text-teal-900">
                            Ruang Baca Virtual (Ruang Koleksi Perpustakaan SMASA)
                          </span>
                          <span className="text-slate-500 text-[10px] ml-2">
                            • Subjek: <strong>{selectedBook.subject || selectedBook.level || ddcInfo.name}</strong> (DDC {ddcInfo.code})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Sinopsis & Ringkasan Isi Buku */}
                    <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-1.5 text-xs">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-blue-700">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Sinopsis & Ringkasan Isi Buku:</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed text-xs">
                        {stripComplexFormatting(selectedBook.description) ||
                          "Buku elektronik ini tersedia secara lengkap dalam format digital untuk dibaca online melalui e-reader terintegrasi atau diunduh langsung untuk pembelajaran mandiri pemustaka Perpustakaan SMA Negeri 1 Kudus."}
                      </p>
                    </div>

                    {/* Secondary Direct File Links */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                      <a
                        href={getDirectOriginalPdfUrl(selectedBook)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 hover:underline font-bold flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {isFlipbookBook(selectedBook)
                            ? 'Buka Tautan Flipbook Asli'
                            : 'Buka Tautan PDF Asli Langsung'}
                        </span>
                      </a>
                      {showSibiLink && (
                        <a
                          href={selectedBook.sibiUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-500 hover:text-slate-800 font-semibold flex items-center gap-1"
                        >
                          <span>
                            {isEbookSunnahBook(selectedBook)
                              ? "Halaman Ebook Sunnah"
                              : isRowlandBook(selectedBook)
                              ? "Halaman E-Book Rowland"
                              : isSmadaBook(selectedBook)
                              ? "Halaman E-Book SMAN 2 PPU"
                              : isUiMedanBook(selectedBook)
                              ? "Halaman E-Book UI Medan"
                              : "Halaman SIBI Kemendikdasmen"}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {/* Informasi Penting: Opsi Unduh jika tidak bisa dibaca di penampil */}
                    <div className="p-3.5 bg-gradient-to-r from-amber-50 to-emerald-50 rounded-2xl border border-amber-200/90 shadow-2xs space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Informasi Akses & Unduh Buku:</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          OPSI UNDUH AKTIF
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed text-[11px]">
                        Jika buku ini tidak bisa dibaca atau muncul layar kosong saat mengklik <strong>"Baca E-Book"</strong> (karena pembatasan frame dari server penyedia), silakan langsung klik tombol <strong className="text-emerald-700">"Unduh PDF / File Buku"</strong> di samping untuk mengunduh dan membaca file secara offline.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer / Action Bar (matching screenshot: Left note, Right action buttons) */}
              <div className="bg-slate-50 border-t border-slate-200 px-5 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 self-start sm:self-auto">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Koleksi Digital SMASA • Tersedia Pilihan Baca & Unduh</span>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
                  {/* Unduh PDF / EPUB / MOBI — sembunyikan atribut download untuk Flipbook eksternal */}
                  {allowUnduh && !isFlipbookBook(selectedBook) && (() => {
                    const ext = getBookFileExt(selectedBook);
                    return (
                      <a
                        href={getDownloadPdfUrl(selectedBook)}
                        download={`${selectedBook.title.replace(/[^a-zA-Z0-9_\-\s]/g, "_")}.${ext}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2.5 rounded-xl border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-extrabold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
                        title={`Unduh file ${ext.toUpperCase()} ke perangkat`}
                      >
                        <Download className="w-4 h-4 text-emerald-600" />
                        <span>{ext === 'pdf' ? 'Unduh PDF / File Buku' : `Unduh ${ext.toUpperCase()}`}</span>
                      </a>
                    );
                  })()}

                  {/* Baca E-Book / Flipbook / EPUB */}
                  {allowBaca && (
                    <button
                      type="button"
                      onClick={() => {
                        const bookToRead = selectedBook;
                        setIframeErrorOccurred(false);
                        setIframeLoading(true);
                        setReaderEngine(pickOptimalReaderEngine(bookToRead));
                        setSelectedBook(null);
                        setReadingBook(bookToRead);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>
                        {isFlipbookBook(selectedBook)
                          ? 'Baca Flipbook'
                          : getBookFileExt(selectedBook) === 'epub'
                          ? 'Baca EPUB'
                          : getBookFileExt(selectedBook) === 'mobi'
                          ? 'Info & Unduh MOBI'
                          : 'Baca E-Book'}
                      </span>
                    </button>
                  )}

                  {/* Tutup Button (Dark Gray Filled matching "Tutup" in screenshot) */}
                  <button
                    type="button"
                    onClick={closeSelectedBook}
                    className="px-5 py-2.5 rounded-xl bg-[#182346] hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* MODAL PEMBACA E-BOOK INTERAKTIF (E-READER RUANG BACA VIRTUAL)         */}
      {/* ===================================================================== */}
      {readingBook && (() => {
        const cleanMetaParts = [
          readingBook.writer && readingBook.writer.trim() !== '-' ? readingBook.writer.trim() : '',
          readingBook.publisher && readingBook.publisher.trim() !== '-' ? readingBook.publisher.trim() : '',
          readingBook.level && readingBook.level.trim() !== '-' ? readingBook.level.trim() : '',
        ].filter(Boolean);
        const isDriveBook = Boolean(getDriveFileId(readingBook));

        return (
        <div className="fixed inset-0 z-[70] bg-[#0F131C] flex flex-col">
          {/* Single Sleek Distraction-Free Reader Header */}
          <header className="bg-[#0F172A] border-b border-slate-800/90 px-3 sm:px-5 min-h-[56px] py-2 text-white flex items-center justify-between gap-2 sm:gap-3 pt-safe shrink-0">
            {/* Left: Book Icon + Clean Title & Unboxed Metadata */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-xs sm:text-sm text-white truncate leading-tight">
                  {readingBook.title}
                </h3>
                {cleanMetaParts.length > 0 && (
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {cleanMetaParts.join(' · ')}
                  </p>
                )}
              </div>
            </div>

            {/* Right: Compact Viewer Switcher + Clean Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isFlipbookBook(readingBook) ? (
                <span className="h-8 px-2.5 rounded-lg bg-indigo-600/25 border border-indigo-500/40 text-indigo-200 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Mode Flipbook</span>
                </span>
              ) : readerEngine === 'epub' ? (
                <span className="h-8 px-2.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Pembaca EPUB</span>
                </span>
              ) : readerEngine === 'mobi' ? (
                <span className="h-8 px-2.5 rounded-lg bg-amber-600/25 border border-amber-500/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Download className="w-3.5 h-3.5" />
                  <span>Format MOBI</span>
                </span>
              ) : (
                <>
                  {/* Mobile Compact Viewer Selector (< md) */}
                  <select
                    value={readerEngine}
                    onChange={(e) => {
                      const next = e.target.value as 'stream' | 'native' | 'gview';
                      setIframeErrorOccurred(false);
                      if (next !== 'stream') setIframeLoading(true);
                      setReaderEngine(next);
                    }}
                    aria-label="Pilih mode penampil PDF"
                    className="md:hidden h-9 px-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-[11px] font-semibold max-w-[102px] cursor-pointer"
                  >
                    <option value="stream">Baca Cepat</option>
                    <option value="native">Browser PDF</option>
                    <option value="gview">{isDriveBook ? 'Drive' : 'Google'}</option>
                  </select>

                  {/* Desktop Segmented Viewer Mode Switcher */}
                  <div className="hidden md:inline-flex items-center bg-slate-900/90 p-0.5 rounded-lg border border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setIframeErrorOccurred(false);
                        setReaderEngine('stream');
                      }}
                      className={`h-7 px-2.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        readerEngine === 'stream'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Penampil baca cepat per halaman (optimal untuk semua ukuran PDF, termasuk file besar)"
                    >
                      Baca Cepat
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIframeErrorOccurred(false);
                        setIframeLoading(true);
                        setReaderEngine('native');
                      }}
                      className={`h-7 px-2.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        readerEngine === 'native'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Buka dengan penampil PDF bawaan browser"
                    >
                      Browser PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIframeErrorOccurred(false);
                        setIframeLoading(true);
                        setReaderEngine('gview');
                      }}
                      className={`h-7 px-2.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        readerEngine === 'gview'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title={isDriveBook ? 'Buka dengan pratinjau Google Drive' : 'Buka dengan Google Viewer'}
                    >
                      {isDriveBook ? 'Drive Preview' : 'Google Viewer'}
                    </button>
                  </div>
                </>
              )}

              {allowUnduh && !isFlipbookBook(readingBook) && (() => {
                const ext = getBookFileExt(readingBook);
                return (
                  <a
                    href={getDownloadPdfUrl(readingBook)}
                    download={`${readingBook.title.replace(/[^a-zA-Z0-9_\-\s]/g, '_')}.${ext}`}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title={`Unduh file ${ext.toUpperCase()} ke perangkat`}
                    aria-label={`Unduh ${ext.toUpperCase()}`}
                  >
                    <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    <span className="hidden sm:inline">{`Unduh ${ext.toUpperCase()}`}</span>
                  </a>
                );
              })()}

              <a
                href={getOriginalReadUrl(readingBook)}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex h-8 w-8 sm:w-auto sm:px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold items-center justify-center gap-1.5 transition-colors cursor-pointer border border-slate-700/80 whitespace-nowrap shrink-0"
                title="Buka sumber asli di tab baru"
                aria-label="Buka sumber asli di tab baru"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Tab Baru</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  const next = !isFullscreenReader;
                  setIsFullscreenReader(next);
                  try {
                    if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
                      document.documentElement.requestFullscreen().catch(() => {});
                    } else if (!next && document.fullscreenElement && document.exitFullscreen) {
                      document.exitFullscreen().catch(() => {});
                    }
                  } catch {}
                }}
                className="h-8 w-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer hidden sm:flex items-center justify-center border border-slate-700/80 shrink-0"
                title={isFullscreenReader ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                aria-label={isFullscreenReader ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              >
                {isFullscreenReader ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  try {
                    if (document.fullscreenElement && document.exitFullscreen) {
                      document.exitFullscreen().catch(() => {});
                    }
                  } catch {}
                  closeReadingBook();
                }}
                className="h-9 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer border border-slate-700/80 hover:border-rose-500 whitespace-nowrap shrink-0"
                title="Tutup pembaca (Esc)"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden xs:inline sm:inline">Tutup</span>
              </button>
            </div>
          </header>

          {/* READER MAIN BODY: TEXT-ONLY FALLBACK MODE OR FULL-VIEWPORT PDF READER */}
          {readerEngine === 'text' && !isSiswa ? (
            <div className={`flex-1 w-full mx-auto flex flex-col h-full overflow-hidden ${
              isFullscreenReader ? 'max-w-none' : 'max-w-6xl my-2 sm:rounded-2xl shadow-2xl border border-slate-800'
            }`}>
              {/* Text Reader Controls Bar */}
              <div className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 text-white">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Mode Teks Polos (Fallback Aktif)</span>
                  </span>
                  <span className="text-xs text-slate-400 hidden lg:inline">
                    Format kompleks dibersihkan • {textContent?.readingTimeEstimate || 'Estimasi baca: 3 menit'}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Search in text */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={textSearchQuery}
                      onChange={(e) => setTextSearchQuery(e.target.value)}
                      placeholder="Cari kata dalam teks..."
                      className="pl-8 pr-3 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 w-36 sm:w-48"
                    />
                    {textSearchQuery && (
                      <button
                        onClick={() => setTextSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Font Size Selector */}
                  <div className="inline-flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
                    <button
                      onClick={() => setTextFontSize('sm')}
                      className={`px-2 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textFontSize === 'sm' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                      title="Ukuran Font Kecil"
                    >
                      A-
                    </button>
                    <button
                      onClick={() => setTextFontSize('base')}
                      className={`px-2 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textFontSize === 'base' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                      title="Ukuran Font Sedang"
                    >
                      A
                    </button>
                    <button
                      onClick={() => setTextFontSize('lg')}
                      className={`px-2 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textFontSize === 'lg' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                      title="Ukuran Font Besar"
                    >
                      A+
                    </button>
                    <button
                      onClick={() => setTextFontSize('xl')}
                      className={`px-2 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textFontSize === 'xl' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                      title="Ukuran Font Ekstra Besar"
                    >
                      A++
                    </button>
                  </div>

                  {/* Contrast/Theme Selector */}
                  <div className="inline-flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
                    <button
                      onClick={() => setTextTheme('sepia')}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textTheme === 'sepia' ? 'bg-amber-200 text-amber-950 font-black' : 'text-slate-300 hover:text-white'
                      }`}
                      title="Tema Sepia / Kertas Pustaka"
                    >
                      Sepia
                    </button>
                    <button
                      onClick={() => setTextTheme('light')}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textTheme === 'light' ? 'bg-white text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                      }`}
                      title="Tema Terang"
                    >
                      <Sun className="w-3.5 h-3.5 inline mr-1" />
                      Terang
                    </button>
                    <button
                      onClick={() => setTextTheme('dark')}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer transition-colors ${
                        textTheme === 'dark' ? 'bg-slate-700 text-white font-black' : 'text-slate-300 hover:text-white'
                      }`}
                      title="Tema Gelap"
                    >
                      <Moon className="w-3.5 h-3.5 inline mr-1" />
                      Gelap
                    </button>
                  </div>

                  {/* Copy Text */}
                  <button
                    onClick={handleCopyTextContent}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer border border-slate-700"
                    title="Salin Seluruh Teks ke Clipboard"
                  >
                    {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{isCopied ? 'Tersalin' : 'Salin'}</span>
                  </button>

                  {/* Download .TXT file */}
                  <button
                    onClick={handleDownloadTextFile}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                    title="Simpan Teks Buku sebagai File .txt"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Unduh .TXT</span>
                  </button>

                  {/* Switch back to PDF */}
                  <button
                    onClick={() => setReaderEngine('native')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                    title="Beralih ke Viewer PDF"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Coba PDF</span>
                  </button>
                </div>
              </div>

              {/* Text Content Area */}
              <div
                className={`flex-1 overflow-y-auto px-4 sm:px-8 py-6 transition-colors ${
                  textTheme === 'sepia'
                    ? 'bg-[#fbf7ee] text-[#3d2c1d]'
                    : textTheme === 'light'
                    ? 'bg-white text-slate-900'
                    : 'bg-slate-950 text-slate-100'
                }`}
              >
                <div
                  className={`mx-auto max-w-4xl space-y-6 ${
                    textFontSize === 'sm'
                      ? 'text-xs sm:text-sm leading-relaxed'
                      : textFontSize === 'base'
                      ? 'text-sm sm:text-base leading-relaxed'
                      : textFontSize === 'lg'
                      ? 'text-base sm:text-lg leading-relaxed'
                      : 'text-lg sm:text-xl leading-loose'
                  }`}
                >
                  {isTextLoading ? (
                    <div className="py-24 text-center space-y-3">
                      <Loader2 className="w-8 h-8 animate-spin mx-auto text-emerald-500" />
                      <p className="font-bold text-sm">Menyiapkan teks buku tanpa format kompleks...</p>
                      <p className="text-xs opacity-75">Membersihkan format PDF dan tag stylesheet untuk pustakawan</p>
                    </div>
                  ) : textContent ? (
                    <>
                      {/* Fallback Mode Explanatory Banner */}
                      <div
                        className={`p-4 rounded-2xl border flex items-start gap-3.5 ${
                          textTheme === 'sepia'
                            ? 'bg-amber-100/70 border-amber-300 text-amber-950'
                            : textTheme === 'light'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-slate-900 border-slate-800 text-slate-200'
                        }`}
                      >
                        <FileText className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="space-y-1 text-xs sm:text-sm">
                          <div className="font-black text-sm flex items-center gap-2">
                            <span>Mode Teks Polos Aktif — Format Kompleks Dibersihkan</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-600 text-white font-extrabold">
                              ANTI-GAGAL
                            </span>
                          </div>
                          <p className="opacity-90 leading-relaxed text-xs">
                            Format dokumen kompleks (skrip, iframe, stylesheet rumit, dan pembatasan viewer PDF) telah dibersihkan secara otomatis. Pustakawan dan pembaca dapat membaca seluruh konten teks buku SIBI dan Pustaka Rowland Pasaribu secara lancar tanpa hambatan plugin browser.
                          </p>
                        </div>
                      </div>

                      {/* Book Header Card */}
                      <div
                        className={`pb-5 border-b space-y-2 ${
                          textTheme === 'sepia'
                            ? 'border-amber-300/60'
                            : textTheme === 'light'
                            ? 'border-slate-200'
                            : 'border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-600 text-white">
                            {textContent.source === 'ROWLAND' ? 'Pustaka Rowland Pasaribu' : 'SIBI Kemendikdasmen'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold opacity-75 bg-black/5 dark:bg-white/10">
                            {textContent.subject || 'Umum'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold opacity-75 bg-black/5 dark:bg-white/10">
                            Tahun {textContent.published_year || '2024'}
                          </span>
                        </div>
                        <h1 className="font-black text-xl sm:text-3xl leading-snug">
                          {renderHighlightedText(textContent.title, textSearchQuery)}
                        </h1>
                        <p className="font-semibold text-sm sm:text-base opacity-85">
                          Karya: <strong className="font-black">{renderHighlightedText(textContent.writer, textSearchQuery)}</strong> • Penerbit: {textContent.publisher}
                        </p>
                      </div>

                      {/* Structured Content Sections */}
                      <div className="space-y-6 pt-2">
                        {textContent.sections?.map((sec, idx) => (
                          <div
                            key={idx}
                            className={`p-5 rounded-2xl border transition-all ${
                              textTheme === 'sepia'
                                ? 'bg-amber-50/60 border-amber-200/80 shadow-2xs'
                                : textTheme === 'light'
                                ? 'bg-slate-50/80 border-slate-200 shadow-2xs'
                                : 'bg-slate-900/80 border-slate-800 shadow-2xs'
                            }`}
                          >
                            <h3
                              className={`font-black text-sm sm:text-base pb-3 mb-3 border-b flex items-center gap-2 ${
                                textTheme === 'sepia'
                                  ? 'border-amber-200 text-amber-900'
                                  : textTheme === 'light'
                                  ? 'border-slate-200 text-slate-900'
                                  : 'border-slate-800 text-slate-100'
                              }`}
                            >
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0" />
                              <span>{sec.title}</span>
                            </h3>
                            <div className="whitespace-pre-wrap font-sans space-y-2.5">
                              {sec.content.split('\n\n').map((para, pIdx) => (
                                <p key={pIdx} className="leading-relaxed">
                                  {renderHighlightedText(para, textSearchQuery)}
                                </p>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Bottom Footer Actions */}
                      <div
                        className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                          textTheme === 'sepia'
                            ? 'bg-amber-100/50 border-amber-200'
                            : textTheme === 'light'
                            ? 'bg-slate-100 border-slate-200'
                            : 'bg-slate-900 border-slate-800'
                        }`}
                      >
                        <div className="min-w-0 truncate">
                          <strong>Tautan File Asli:</strong>{' '}
                          <a
                            href={textContent.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 underline font-semibold break-all ml-1"
                          >
                            {textContent.attachmentUrl || '-'}
                          </a>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={handleCopyTextContent}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer transition-colors"
                          >
                            {isCopied ? 'Tersalin!' : 'Salin Teks'}
                          </button>
                          <button
                            onClick={handleDownloadTextFile}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer transition-colors"
                          >
                            Unduh .TXT
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-24 text-center space-y-3">
                      <AlertTriangle className="w-8 h-8 mx-auto text-amber-500" />
                      <p className="font-bold text-sm">Gagal memuat teks buku</p>
                      <button
                        onClick={() => loadTextFallback(readingBook)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                      >
                        Coba Muat Ulang Teks
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Clean Edge-to-Edge Spacious Reading Stage */
            <div className="flex-1 w-full h-full relative flex flex-col overflow-hidden bg-[#12161F]">
              <div className="flex-1 w-full h-full relative overflow-hidden">
                {/* Fallback Screen for Protected External Sites (like Ebook Sunnah) OR when iframe error occurs */}
                {(isEbookSunnahBook(readingBook) || iframeErrorOccurred) ? (
                  <div className="absolute inset-0 bg-[#12161F] flex flex-col items-center justify-center p-6 text-center z-10 overflow-y-auto">
                    <div className="max-w-md w-full bg-[#181D29] border border-slate-800 p-6 sm:p-8 rounded-2xl shadow-2xl space-y-5 my-auto">
                      <div className="w-12 h-12 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
                        <Download className="w-6 h-6" />
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-bold text-base sm:text-lg text-white leading-snug">
                          {readingBook.title}
                        </h3>
                        {cleanMetaParts.length > 0 && (
                          <p className="text-xs text-slate-400">
                            {cleanMetaParts.join(' · ')}
                          </p>
                        )}
                      </div>

                      <p className="text-xs text-slate-400 leading-relaxed">
                        Situs penyedia e-book ini membatasi penayangan langsung di dalam jendela aplikasi. Anda tetap dapat membaca secara penuh dengan mengunduh file PDF atau membukanya langsung di tab baru.
                      </p>

                      <div className="space-y-2.5 pt-1">
                        <a
                          href={getDownloadPdfUrl(readingBook)}
                          target="_blank"
                          rel="noreferrer"
                          download={`${readingBook.title.replace(/[^a-zA-Z0-9_\-\s]/g, '_')}.pdf`}
                          className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Unduh File Buku</span>
                        </a>

                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={getOriginalReadUrl(readingBook)}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Buka Tab Baru</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => {
                              setIframeErrorOccurred(false);
                              setReaderEngine('stream');
                            }}
                            className="py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Coba Baca Cepat</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : readerEngine === 'epub' && readingBook.attachment ? (
                  <EpubReader
                    key={`epub-${readingBook.id}`}
                    epubUrl={readingBook.attachment}
                    title={readingBook.title}
                    downloadUrl={getDownloadPdfUrl(readingBook)}
                    originalUrl={getOriginalReadUrl(readingBook)}
                  />
                ) : readerEngine === 'mobi' ? (
                  <div className="absolute inset-0 bg-[#12161F] flex flex-col items-center justify-center p-6 text-center z-10 overflow-y-auto">
                    <div className="max-w-md w-full bg-[#181D29] border border-slate-800 p-6 sm:p-8 rounded-2xl shadow-2xl space-y-5 my-auto">
                      <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
                        <Download className="w-6 h-6" />
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="font-bold text-base sm:text-lg text-white leading-snug">
                          {readingBook.title}
                        </h3>
                        <p className="text-xs text-slate-400">{readingBook.writer}</p>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Buku ini berformat <strong>.MOBI (Kindle)</strong> sehingga tidak dapat ditampilkan langsung di peramban. Silakan unduh file untuk membacanya menggunakan aplikasi Kindle, Calibre, atau Moon+ Reader.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <a
                          href={getDownloadPdfUrl(readingBook)}
                          download={`${readingBook.title.replace(/[^a-zA-Z0-9_\-\s]/g, '_')}.mobi`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Unduh File .MOBI</span>
                        </a>
                        <a
                          href={getOriginalReadUrl(readingBook)}
                          target="_blank"
                          rel="noreferrer"
                          className="py-3 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Drive</span>
                        </a>
                      </div>
                    </div>
                  </div>
                ) : readerEngine === 'stream' && readingBook.attachment ? (
                  <ProgressivePdfReader
                    key={`stream-${readingBook.id}`}
                    pdfUrl={readingBook.attachment}
                    title={readingBook.title}
                    downloadUrl={getDownloadPdfUrl(readingBook)}
                    originalUrl={getOriginalReadUrl(readingBook)}
                    isDriveFile={isDriveBook}
                    onAutoFallback={() => {
                      setIframeLoading(true);
                      setReaderEngine('gview');
                    }}
                    onSwitchToGview={() => {
                      setIframeLoading(true);
                      setReaderEngine('gview');
                    }}
                    onSwitchToNative={() => {
                      setIframeLoading(true);
                      setReaderEngine('native');
                    }}
                  />
                ) : (
                  <div className="w-full h-full relative">
                    {iframeLoading && (
                      <div className="absolute inset-0 bg-[#12161F]/95 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center pointer-events-none">
                        <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-white">Membuka dokumen buku…</p>
                          <p className="text-xs text-slate-400">
                            Mohon tunggu sebentar selagi halaman disiapkan.
                          </p>
                        </div>
                      </div>
                    )}
                    <iframe
                      key={`${readingBook.id}-${readerEngine}`}
                      src={getEmbeddedReaderUrl(readingBook, readerEngine)}
                      title={readingBook.title}
                      className={`w-full h-full border-0 ${readerEngine === 'flip' ? 'bg-[#12161F]' : 'bg-white'}`}
                      allow="autoplay; fullscreen; clipboard-write; encrypted-media"
                      allowFullScreen
                      referrerPolicy="no-referrer-when-downgrade"
                      onLoad={() => setIframeLoading(false)}
                      onError={() => {
                        setIframeLoading(false);
                        setIframeErrorOccurred(true);
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* Modal Import Massal dari Web Lain (Khusus Admin) */}
      {isAdmin && showBulkImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-slate-50 w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Menu Import Massal Link &amp; Web Lain
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Tarik dan masukkan koleksi e-book dari website lain atau spreadsheet secara massal ke Ruang Baca Virtual.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkImportModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer transition-all"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <RuangBacaBulkImportSection
                settings={settings || db.getState().settings}
                customBooks={localCustomBooks}
                onUpdateCustomBooks={(newBooks) => {
                  setLocalCustomBooks(newBooks);
                }}
                onNavigateToPreview={() => setShowBulkImportModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Input / Edit Manual E-Book (Khusus Admin) */}
      {isAdmin && (showManualAddModal || editingBook !== null) && (
        <RuangBacaManualAddModal
          isOpen={showManualAddModal || editingBook !== null}
          onClose={() => {
            setShowManualAddModal(false);
            setEditingBook(null);
          }}
          onSave={handleSaveManualBook}
          schoolName={settings?.namaSekolah}
          initialBook={editingBook}
        />
      )}

      {/* Modal Impor & Ekspor Excel / CSV (Khusus Admin) */}
      {isAdmin && showExcelImportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setShowExcelImportModal(false)}
        >
          <div
            className="bg-slate-50 w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0B428A] text-white flex items-center justify-center shadow-xs">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    Impor &amp; Ekspor Koleksi E-Book (Excel / CSV)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Unduh template Excel/CSV, impor massal e-book dari spreadsheet, atau ekspor koleksi tersimpan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExcelImportModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer transition-all"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <RuangBacaExportImportSection
                settings={settings || db.getState().settings}
                customBooks={localCustomBooks}
                onUpdateCustomBooks={(newBooks) => {
                  setLocalCustomBooks(newBooks);
                  showNotice('Koleksi e-book berhasil diperbarui melalui impor Excel/CSV.');
                }}
                onNavigateToPreview={() => setShowExcelImportModal(false)}
                onNavigateToCollection={() => {
                  setShowExcelImportModal(false);
                  setViewMode('table');
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Cetak & Unduh PDF Daftar Koleksi E-Book */}
      {showPrintModal && (
        <RuangBacaCollectionPrintModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          settings={settings || db.getState().settings}
          subtitle={
            selectedBookIds.size > 0
              ? `Koleksi E-Book Terpilih (${selectedBookIds.size} judul)`
              : `Daftar Koleksi E-Book Sesuai Filter (${filteredBooks.length} judul)`
          }
          books={getExportTargetBooks().map((b) => ({
            id: b.id,
            title: b.title,
            writer: b.writer,
            publisher: b.publisher,
            published_year: b.published_year,
            class: b.class,
            category: formatCategoryLabel(b),
            book_type: b.book_type,
            isbn: b.isbn,
            attachment: b.attachment,
            image: b.image,
            sourceLabel: formatBookTypeLabel(b),
            ddc: b.ddc || resolveBookDdc(b).code,
            readCount: readStatsMap[b.id]?.readCount || 0,
          }))}
        />
      )}

      {/* Modal Konfirmasi Hapus E-Book (In-App, Tanpa window.confirm) */}
      {isAdmin && deleteConfirmBooks.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmBooks([])}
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
                  Hapus {deleteConfirmBooks.length > 1 ? `${deleteConfirmBooks.length} E-Book Terpilih` : 'E-Book Ini'}?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {deleteConfirmBooks.length === 1 ? (
                    <>
                      E-book <strong className="text-slate-900">"{deleteConfirmBooks[0].title}"</strong> akan dihapus dari daftar Ruang Baca Virtual.
                    </>
                  ) : (
                    <>
                      Sebanyak <strong className="text-slate-900">{deleteConfirmBooks.length} e-book</strong> terpilih akan dihapus dari daftar Ruang Baca Virtual.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmBooks([])}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDeleteBooks(deleteConfirmBooks)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors"
              >
                Ya, Hapus Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sinkronisasi Otomatis SIBI Kemdikbud (Khusus Admin) */}
      {isAdmin && showAutoSyncModal && (
        <RuangBacaAutoSyncModal
          isOpen={showAutoSyncModal}
          onClose={() => setShowAutoSyncModal(false)}
          onImportPreset={handleImportPresetBatch}
          onOpenBulkWebModal={() => {
            setShowAutoSyncModal(false);
            setShowBulkImportModal(true);
          }}
        />
      )}

      {/* Modal Statistik Akses & Pembacaan E-Book (Khusus Admin) */}
      {isAdmin && showStatsModal && (
        <RuangBacaStatsModal
          isOpen={showStatsModal}
          onClose={() => setShowStatsModal(false)}
          settings={settings}
          totalCatalogBooks={combinedBooks.length}
          onResetStats={() => {
            db.resetRuangBacaStats();
          }}
          isAdmin={isAdmin}
        />
      )}

        </>,
        document.body
      )}
    </div>
  );
};
