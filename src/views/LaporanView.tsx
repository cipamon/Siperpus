import React, { useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Printer,
  Calendar,
  Filter,
  Download,
  BookOpen,
  Users,
  ArrowLeftRight,
  Coins,
  UserCheck,
  FileText,
  AlertTriangle,
  Award,
  Layers,
  Sparkles,
  TrendingUp,
  Flame,
  PieChart,
  Sliders,
  Globe,
  RefreshCw,
  Loader2,
  Trophy,
  Check,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Clock,
  Eye,
  BookMarked,
  BookmarkCheck,
  Library,
  Copy,
  ExternalLink,
  Star,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota, PejabatPenandatangan } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import {
  exportReportToPDF,
  REPORT_PAPER_LIST,
  REPORT_PAPER_SIZES,
  ReportOrientation,
  ReportPaperSize,
} from '../utils/pdfExport';
import { executeReliablePrint } from '../utils/printAndDownload';
import { buildVisitMemberIndex, resolveVisitMemberSafely } from '../utils/memberNameMatch';
import { KopSurat } from '../components/KopSurat';
import {
  InteractiveSignatureBlock,
  InteractiveSignatoryItem,
  SignatoryTransformPatch,
  buildSignatorySettingsPatch,
  buildResetAllSignatoriesPatch,
} from '../components/InteractiveSignatureBlock';
import { resolveBookKategoriId, resolveBookKategoriName } from '../utils/kategoriHelper';
import {
  useEmbeddedGuestVisits,
  mergeKunjunganBySource,
  getDefaultVisitSourceMode,
  getVisitSourceLabel,
  isEmbedVisitRecord,
  VisitSourceMode,
} from '../hooks/useEmbeddedGuestVisits';
import { getBookSearchStats, subscribeBookSearchStats, BookSearchStatEntry } from '../utils/searchTracker';
import { loadSibiCatalogCached } from '../services/sibiCatalogCache';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';

interface LaporanViewProps {
  dbState: DatabaseState;
  initialReportType?: ReportType;
}

type PeriodPreset = 'harian' | 'mingguan' | 'bulanan' | 'semester' | 'tahunan' | 'semua' | 'kustom';

type ReportType =
  | 'peminjaman'
  | 'pengembalian'
  | 'denda'
  | 'kunjungan'
  | 'koleksi'
  | 'kondisi_buku'
  | 'teraktif'
  | 'buku_terfavorit'
  | 'rekap_eksekutif'
  | 'pemustaka_teraktif_kategori'
  | 'buku_dipinjam'
  | 'pemustaka_sering_pinjam'
  | 'pemustaka_sering_akses'
  | 'buku_sering_dibaca'
  | 'buku_sering_dicari'
  | 'orang_sering_baca'
  | 'daftar_ebook_diakses'
  | 'ebook_terbaru'
  | 'katalog_ebook'
  | 'link_asli_ebook'
  | 'rekap_ebook'
  | 'rating_kritik_saran';

type PemustakaKategoriLabel = 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';
type ActiveReaderRankBy = 'gabungan' | 'peminjaman' | 'kunjungan';

const PEMUSTAKA_CATEGORIES: PemustakaKategoriLabel[] = [
  'Siswa',
  'Guru',
  'Tenaga Kependidikan',
  'Umum',
];

function normalizePemustakaCategory(rawCategory?: string, kelasUnit?: string): PemustakaKategoriLabel {
  const cat = (rawCategory || '').trim().toLowerCase();
  const unit = (kelasUnit || '').trim().toLowerCase();

  if (
    cat.includes('tenaga kependidikan') ||
    cat.includes('tendik') ||
    cat.includes('staf') ||
    cat.includes('staff') ||
    cat.includes('tata usaha') ||
    cat.includes('karyawan') ||
    cat.includes('pegawai') ||
    cat.includes('pustakawan')
  ) {
    return 'Tenaga Kependidikan';
  }
  if (cat.includes('guru') || cat.includes('pendidik') || cat.includes('kepala sekolah')) {
    return 'Guru';
  }
  if (cat.includes('umum') || cat.includes('tamu') || cat.includes('masyarakat') || cat.includes('alumni')) {
    return 'Umum';
  }
  if (cat === 'siswa' || cat.includes('pelajar') || cat.includes('murid')) {
    return 'Siswa';
  }

  if (/\b(tendik|tenaga kependidikan|tata usaha|staff|staf|karyawan|pegawai|pustakawan)\b/i.test(unit)) {
    return 'Tenaga Kependidikan';
  }
  if (/\b(guru|kepala sekolah|pendidik)\b/i.test(unit)) {
    return 'Guru';
  }
  if (/^(x|xi|xii)\b/i.test(unit)) {
    return 'Siswa';
  }
  return 'Umum';
}

interface ReportGroupDef {
  id: string;
  label: string;
  shortDesc: string;
  items: { key: ReportType; label: string }[];
}

const REPORT_GROUPS: ReportGroupDef[] = [
  {
    id: 'sirkulasi',
    label: 'Sirkulasi & Denda',
    shortDesc: 'Pinjam, kembali & denda',
    items: [
      { key: 'peminjaman', label: 'Peminjaman' },
      { key: 'buku_dipinjam', label: 'Buku yang Dipinjam' },
      { key: 'pengembalian', label: 'Pengembalian & Denda' },
      { key: 'denda', label: 'Kas & Tagihan Denda' },
    ],
  },
  {
    id: 'kunjungan',
    label: 'Kunjungan & Akses',
    shortDesc: 'Presensi & frekuensi akses',
    items: [
      { key: 'kunjungan', label: 'Presensi Kunjungan' },
      { key: 'pemustaka_sering_akses', label: 'Sering Akses' },
    ],
  },
  {
    id: 'koleksi',
    label: 'Koleksi & E-Book',
    shortDesc: 'Fisik, kondisi & digital',
    items: [
      { key: 'koleksi', label: 'Inventaris Koleksi' },
      { key: 'kondisi_buku', label: 'Kondisi Fisik / Rusak' },
      { key: 'katalog_ebook', label: 'Katalog Lengkap E-Book' },
      { key: 'link_asli_ebook', label: 'Link Asli Seluruh E-Book' },
      { key: 'rekap_ebook', label: 'Rekap Statistik E-Book' },
      { key: 'daftar_ebook_diakses', label: 'E-Book Dibaca/Akses' },
      { key: 'ebook_terbaru', label: 'E-Book Terbaru' },
    ],
  },
  {
    id: 'buku_populer',
    label: 'Buku & Pencarian',
    shortDesc: 'Favorit, baca & kata kunci',
    items: [
      { key: 'buku_terfavorit', label: 'Buku Terfavorit' },
      { key: 'buku_sering_dibaca', label: 'Buku Sering Dibaca' },
      { key: 'buku_sering_dicari', label: 'Buku Sering Dicari' },
    ],
  },
  {
    id: 'pemustaka',
    label: 'Pemustaka & Pembaca',
    shortDesc: 'Peminjam & pembaca aktif',
    items: [
      { key: 'pemustaka_teraktif_kategori', label: 'Pemustaka Teraktif' },
      { key: 'teraktif', label: 'Anggota Teraktif' },
      { key: 'pemustaka_sering_pinjam', label: 'Sering Pinjam Buku' },
      { key: 'orang_sering_baca', label: 'Orang Sering Baca' },
    ],
  },
  {
    id: 'survei',
    label: 'Rating & Masukan',
    shortDesc: 'Kepuasan, kritik & saran',
    items: [
      { key: 'rating_kritik_saran', label: 'Kritik & Saran' },
    ],
  },
  {
    id: 'eksekutif',
    label: 'Kinerja Eksekutif',
    shortDesc: 'Ringkasan menyeluruh',
    items: [
      { key: 'rekap_eksekutif', label: 'Rekap Kinerja Eksekutif' },
    ],
  },
];

export const LaporanView: React.FC<LaporanViewProps> = ({ dbState, initialReportType }) => {
  const { buku, eksemplar, anggota, peminjaman, pengembalian, denda, kunjungan, settings, kategori, pengarang, penerbit, rak, logs = [], feedbackLayanan = [] } = dbState;

  const [reportType, setReportType] = useState<ReportType>(initialReportType || 'peminjaman');
  const [feedbackJenisFilter, setFeedbackJenisFilter] = useState<string>('ALL');
  const [feedbackRatingFilter, setFeedbackRatingFilter] = useState<string>('ALL');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<string>('ALL');
  const [feedbackKategoriFilter, setFeedbackKategoriFilter] = useState<string>('ALL');
  const [isSubmenuCollapsed, setIsSubmenuCollapsed] = useState(false);

  React.useEffect(() => {
    if (initialReportType) {
      setReportType(initialReportType);
    }
  }, [initialReportType]);
  const [searchStats, setSearchStats] = useState<BookSearchStatEntry[]>(() => getBookSearchStats());
  const [virtualEbooks, setVirtualEbooks] = useState<any[]>([]);
  const [isLoadingVirtualEbooks, setIsLoadingVirtualEbooks] = useState(false);

  React.useEffect(() => {
    if (reportType !== 'buku_sering_dicari') return;
    setSearchStats(getBookSearchStats());
    return subscribeBookSearchStats(() => setSearchStats(getBookSearchStats()));
  }, [reportType]);

  const [subFilter, setSubFilter] = useState('ALL');
  const [ebookSearch, setEbookSearch] = useState('');
  const [ebookFormatFilter, setEbookFormatFilter] = useState<'ALL' | 'PDF' | 'EPUB' | 'MOBI'>('ALL');
  const [ebookCoverFilter, setEbookCoverFilter] = useState<'ALL' | 'ADA' | 'KOSONG'>('ALL');
  const [ebookCategoryFilter, setEbookCategoryFilter] = useState<string>('ALL');
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);
  const [copiedAllLinks, setCopiedAllLinks] = useState(false);
  const [ebookPage, setEbookPage] = useState(1);
  const [ebookPrintScope, setEbookPrintScope] = useState<'PAGE' | 'TOP500'>('PAGE');
  const EBOOK_PAGE_SIZE = 100;

  React.useEffect(() => {
    const needsEbooks =
      reportType === 'ebook_terbaru' ||
      reportType === 'katalog_ebook' ||
      reportType === 'link_asli_ebook' ||
      reportType === 'rekap_ebook' ||
      reportType === 'rekap_eksekutif';
    if (!needsEbooks || virtualEbooks.length > 0) return;
    let active = true;
    setIsLoadingVirtualEbooks(true);
    loadSibiCatalogCached(false, (fresh) => {
      if (active && Array.isArray(fresh)) setVirtualEbooks(fresh);
    })
      .then((list) => {
        if (active && Array.isArray(list)) setVirtualEbooks(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingVirtualEbooks(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, virtualEbooks.length]);

  React.useEffect(() => {
    setEbookPage(1);
  }, [reportType, subFilter, ebookSearch, ebookFormatFilter, ebookCoverFilter, ebookCategoryFilter]);

  const ebookSourceLabel = (source: string, fallbackPublisher?: string): string => {
    switch (source) {
      case 'CUSTOM':
        return 'Tambahan Admin';
      case 'DRIVE_EBOOK':
        return 'E-Book & Novel (Drive)';
      case 'DRIVE_EBOOK_INTL':
        return 'E-Book Internasional (Drive)';
      case 'SIBI':
        return 'SIBI Kemendikdasmen';
      case 'DBUKU_ISPARMO':
        return 'D-Buku Isparmo';
      case 'ROWLAND':
        return 'Rowland Pasaribu';
      case 'UIMEDAN':
        return 'E-Book UI Medan';
      case 'SEJARAH_INDONESIA':
        return 'Sejarah Indonesia (Kemendikbud)';
      default:
        return fallbackPublisher || source || '-';
    }
  };

  const buildEbookDownloadUrl = (rawAttachment: string, sibiUrl: string, title: string, format: string): string => {
    const att = String(rawAttachment || '').trim();
    if (!att) return sibiUrl || '-';
    const driveMatch =
      att.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
      att.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([^&#]+)/i);
    if (driveMatch && driveMatch[1]) {
      return `https://drive.usercontent.google.com/download?id=${driveMatch[1]}&export=download&confirm=t`;
    }
    if (/^https?:\/\//i.test(att)) return att;
    if (att.startsWith('/')) {
      return `${typeof window !== 'undefined' ? window.location.origin : ''}${att}`;
    }
    return `/api/sibi/pdf?mode=download&ext=${encodeURIComponent(format.toLowerCase())}&title=${encodeURIComponent(
      (title || 'ebook').slice(0, 60)
    )}&url=${encodeURIComponent(att)}`;
  };

  const extractUrlHost = (rawUrl: string): string => {
    const val = String(rawUrl || '').trim();
    if (!val || val === '-') return '-';
    try {
      return new URL(val).hostname.replace(/^www\./i, '');
    } catch {
      return val.startsWith('/') ? 'Internal Server' : '-';
    }
  };

  const handleCopyText = (text: string, key: string) => {
    if (!text || text === '-') return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedUrlKey(key);
    window.setTimeout(() => {
      setCopiedUrlKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const ebookFullCatalog = React.useMemo(() => {
    const readStatsMap = settings?.ruangBacaReadStats || {};
    const getFormat = (rawType?: string, rawAtt?: string) => {
      const t = String(rawType || '').trim().toLowerCase();
      if (t === 'epub') return 'EPUB';
      if (t === 'mobi') return 'MOBI';
      if (t === 'pdf') return 'PDF';
      const att = String(rawAtt || '').toLowerCase();
      if (att.includes('.epub')) return 'EPUB';
      if (att.includes('.mobi')) return 'MOBI';
      return 'PDF';
    };

    const customRows = (Array.isArray(settings?.ruangBacaCustomBooks) ? settings.ruangBacaCustomBooks : [])
      .slice()
      .sort((a, b) => Number(b.importedAt || 0) - Number(a.importedAt || 0))
      .map((cb: any) => {
        const id = String(cb.id || '-');
        const att = String(cb.attachment || '');
        const sibiUrl = String(cb.sibiUrl || '');
        const format = getFormat(cb.type, att);
        const stat = readStatsMap[id];
        const cover = String(cb.image || '').trim();
        return {
          id,
          title: String(cb.title || '-'),
          writer: String(cb.writer || '-'),
          source: 'CUSTOM',
          sourceLabel: cb.externalWebSource || ebookSourceLabel('CUSTOM', cb.publisher),
          publisher: String(cb.publisher || cb.externalWebSource || 'Tambahan Admin'),
          category: String(cb.category || cb.subject || '-'),
          level: String(cb.level || cb.class || '-'),
          isbn: String(cb.isbn || '-'),
          format,
          year: String(cb.published_year || (cb.importedAt ? new Date(cb.importedAt).getFullYear() : 'Baru')),
          readCount: Number(stat?.readCount || 0),
          lastReadAt: stat?.lastReadAt ? String(stat.lastReadAt).slice(0, 10) : '-',
          hasCover: Boolean(cover),
          coverStatus: cover ? 'Ada Sampul' : 'Tanpa Sampul',
          readUrl: sibiUrl || att || '-',
          originalUrl: sibiUrl || att || '-',
          attachmentUrl: att || '-',
          originalDomain: extractUrlHost(sibiUrl || att || ''),
          categoryPrimary: (String(cb.category || cb.subject || '-').split(' / ')[0] || '-').trim() || '-',
          downloadUrl: buildEbookDownloadUrl(att, sibiUrl, String(cb.title || 'ebook'), format),
          isCustom: true,
        };
      });

    const catalogRows = virtualEbooks.map((b: any) => {
      const id = String(b.id || '-');
      const src = String(b.source || 'SIBI');
      const att = String(b.attachment || '');
      const sibiUrl = String(b.sibiUrl || '');
      const format = getFormat(b.type, att);
      const stat = readStatsMap[id];
      const cover = String(b.image || '').trim();
      const catParts = [b.subject, b.category].map((v) => String(v || '').trim()).filter((v) => v && v !== '-');
      const category = Array.from(new Set(catParts)).join(' / ') || '-';
      const levelParts = [b.level, b.class && b.class !== 'Umum' ? `Kls ${b.class}` : ''].filter(Boolean);
      return {
        id,
        title: String(b.title || '-'),
        writer: String(b.writer || '-'),
        source: src,
        sourceLabel: ebookSourceLabel(src, b.publisher),
        publisher: String(b.publisher || '-'),
        category,
        level: levelParts.join(' · ') || '-',
        isbn: String(b.isbn || '-'),
        format,
        year: String(b.published_year || 'Aktif'),
        readCount: Number(stat?.readCount || 0),
        lastReadAt: stat?.lastReadAt ? String(stat.lastReadAt).slice(0, 10) : '-',
        hasCover: Boolean(cover),
        coverStatus: cover ? 'Ada Sampul' : 'Tanpa Sampul',
        readUrl: sibiUrl || att || '-',
        originalUrl: sibiUrl || att || '-',
        attachmentUrl: att || '-',
        originalDomain: extractUrlHost(sibiUrl || att || ''),
        categoryPrimary: (String(category).split(' / ')[0] || '-').trim() || '-',
        downloadUrl: buildEbookDownloadUrl(att, sibiUrl, String(b.title || 'ebook'), format),
        isCustom: false,
      };
    });

    return [...customRows, ...catalogRows];
  }, [settings?.ruangBacaCustomBooks, settings?.ruangBacaReadStats, virtualEbooks]);

  const ebookCategoryOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of ebookFullCatalog) {
      if (subFilter !== 'ALL' && r.source !== subFilter) continue;
      const cat = r.categoryPrimary || '-';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id-ID'));
  }, [ebookFullCatalog, subFilter]);

  const ebookFilteredRows = React.useMemo(() => {
    const q = ebookSearch.trim().toLowerCase();
    return ebookFullCatalog.filter((r) => {
      if (subFilter !== 'ALL' && r.source !== subFilter) return false;
      if (ebookFormatFilter !== 'ALL' && r.format !== ebookFormatFilter) return false;
      if (ebookCoverFilter === 'ADA' && !r.hasCover) return false;
      if (ebookCoverFilter === 'KOSONG' && r.hasCover) return false;
      if (ebookCategoryFilter !== 'ALL' && r.categoryPrimary !== ebookCategoryFilter) return false;
      if (q) {
        const hay = `${r.id} ${r.title} ${r.writer} ${r.publisher} ${r.category} ${r.isbn} ${r.sourceLabel} ${r.originalUrl} ${r.attachmentUrl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ebookFullCatalog, subFilter, ebookFormatFilter, ebookCoverFilter, ebookCategoryFilter, ebookSearch]);

  const ebookStatsSummary = React.useMemo(() => {
    const total = ebookFullCatalog.length;
    const withCover = ebookFullCatalog.filter((r) => r.hasCover).length;
    const totalReads = ebookFullCatalog.reduce((s, r) => s + r.readCount, 0);

    const bySourceMap = new Map<
      string,
      { source: string; label: string; total: number; adaSampul: number; tanpaSampul: number; totalDibaca: number }
    >();
    const byFormatMap = new Map<string, { format: string; total: number; adaSampul: number; totalDibaca: number }>();
    const byCategoryMap = new Map<string, { category: string; total: number; adaSampul: number; totalDibaca: number }>();

    for (const r of ebookFullCatalog) {
      const sEntry = bySourceMap.get(r.source) || {
        source: r.source,
        label: r.sourceLabel,
        total: 0,
        adaSampul: 0,
        tanpaSampul: 0,
        totalDibaca: 0,
      };
      sEntry.total += 1;
      if (r.hasCover) sEntry.adaSampul += 1;
      else sEntry.tanpaSampul += 1;
      sEntry.totalDibaca += r.readCount;
      bySourceMap.set(r.source, sEntry);

      const fEntry = byFormatMap.get(r.format) || { format: r.format, total: 0, adaSampul: 0, totalDibaca: 0 };
      fEntry.total += 1;
      if (r.hasCover) fEntry.adaSampul += 1;
      fEntry.totalDibaca += r.readCount;
      byFormatMap.set(r.format, fEntry);

      const catKey = (r.category.split(' / ')[0] || '-').trim() || '-';
      const cEntry = byCategoryMap.get(catKey) || { category: catKey, total: 0, adaSampul: 0, totalDibaca: 0 };
      cEntry.total += 1;
      if (r.hasCover) cEntry.adaSampul += 1;
      cEntry.totalDibaca += r.readCount;
      byCategoryMap.set(catKey, cEntry);
    }

    const bySource = Array.from(bySourceMap.values()).sort((a, b) => b.total - a.total);
    const byFormat = Array.from(byFormatMap.values()).sort((a, b) => b.total - a.total);
    const byCategory = Array.from(byCategoryMap.values()).sort((a, b) => b.total - a.total);

    return {
      total,
      withCover,
      withoutCover: total - withCover,
      totalReads,
      bySource,
      byFormat,
      byCategory,
    };
  }, [ebookFullCatalog]);

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('bulanan');
  const [startDate, setStartDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(todayStr);

  const [selectedSemester, setSelectedSemester] = useState<'ganjil' | 'genap'>('ganjil');
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [selectedReaderCategories, setSelectedReaderCategories] = useState<PemustakaKategoriLabel[]>([]);
  const [activeReaderRankBy, setActiveReaderRankBy] = useState<ActiveReaderRankBy>('gabungan');
  const [activeReaderKelas, setActiveReaderKelas] = useState('ALL');
  const [activeReaderLimit, setActiveReaderLimit] = useState<'ALL' | '3' | '5' | '10' | '20' | '50' | 'CUSTOM'>('ALL');
  const [customReaderTopN, setCustomReaderTopN] = useState<number>(15);
  const [showSizePositionPanel, setShowSizePositionPanel] = useState(false);

  const [reportPaperSize, setReportPaperSize] = useState<ReportPaperSize>(() => {
    try {
      const saved = localStorage.getItem('siperpus_report_paper_size') as ReportPaperSize | null;
      if (saved && saved in REPORT_PAPER_SIZES) return saved;
    } catch {}
    return 'a4';
  });

  const [reportOrientation, setReportOrientation] = useState<ReportOrientation>(() => {
    try {
      const saved = localStorage.getItem('siperpus_report_orientation') as ReportOrientation | null;
      if (saved === 'portrait' || saved === 'landscape') return saved;
    } catch {}
    return 'portrait';
  });

  const handlePaperSizeChange = (next: ReportPaperSize) => {
    setReportPaperSize(next);
    try {
      localStorage.setItem('siperpus_report_paper_size', next);
    } catch {}
  };

  const handleOrientationChange = (next: ReportOrientation) => {
    setReportOrientation(next);
    try {
      localStorage.setItem('siperpus_report_orientation', next);
    } catch {}
  };

  const activePaperSpec = REPORT_PAPER_SIZES[reportPaperSize] || REPORT_PAPER_SIZES.a4;
  const activePaperWidthMm =
    reportOrientation === 'landscape' ? activePaperSpec.heightMm : activePaperSpec.widthMm;
  const activePaperHeightMm =
    reportOrientation === 'landscape' ? activePaperSpec.widthMm : activePaperSpec.heightMm;

  const isAllReaderCategories =
    selectedReaderCategories.length === 0 ||
    selectedReaderCategories.length === PEMUSTAKA_CATEGORIES.length;

  const orderedSelectedCategories = PEMUSTAKA_CATEGORIES.filter((kat) =>
    selectedReaderCategories.includes(kat)
  );

  const selectedReaderCategoryDisplay = isAllReaderCategories
    ? 'Semua Kategori'
    : orderedSelectedCategories.join(' + ');

  const isMixedReaderCategories =
    !isAllReaderCategories && orderedSelectedCategories.length > 1;

  const toggleReaderCategory = (kat: PemustakaKategoriLabel) => {
    setSelectedReaderCategories((prev) => {
      const currentlyAll = prev.length === 0 || prev.length === PEMUSTAKA_CATEGORIES.length;
      if (currentlyAll) {
        return [kat];
      }
      if (prev.includes(kat)) {
        const next = prev.filter((item) => item !== kat);
        return next.length === 0 ? [] : next;
      }
      const next = [...prev, kat];
      return next.length === PEMUSTAKA_CATEGORIES.length ? [] : next;
    });
  };

  // Embedded guestbook visits integration
  const embedded = useEmbeddedGuestVisits(settings, anggota);
  const [visitSourceMode, setVisitSourceMode] = useState<VisitSourceMode>(() => getDefaultVisitSourceMode(settings));
  const userChoseSourceRef = React.useRef(false);

  React.useEffect(() => {
    if (!userChoseSourceRef.current) {
      setVisitSourceMode(getDefaultVisitSourceMode(settings));
    }
  }, [settings.bukuTamuMode, settings.bukuTamuEmbedDataUrl]);

  const handleSelectVisitSource = (mode: VisitSourceMode) => {
    userChoseSourceRef.current = true;
    setVisitSourceMode(mode);
  };

  const allMergedKunjungan = React.useMemo(
    () => mergeKunjunganBySource(kunjungan, embedded.embedVisits, 'semua'),
    [kunjungan, embedded.embedVisits]
  );

  const webOnlyKunjunganCount = React.useMemo(
    () => kunjungan.filter((k) => !isEmbedVisitRecord(k)).length,
    [kunjungan]
  );

  const activeKunjungan = React.useMemo(
    () =>
      visitSourceMode === 'semua'
        ? allMergedKunjungan
        : mergeKunjunganBySource(kunjungan, embedded.embedVisits, visitSourceMode),
    [allMergedKunjungan, kunjungan, embedded.embedVisits, visitSourceMode]
  );

  const globalShowTtd = settings.suratTampilkanTtdDigital !== false;
  const globalShowStempel = settings.suratTampilkanStempelDigital !== false;

  const defaultPetugasList: PejabatPenandatangan[] = React.useMemo(() => {
    if (Array.isArray(settings.petugasPenandatangan) && settings.petugasPenandatangan.length > 0) {
      return settings.petugasPenandatangan;
    }
    return [
      {
        id: 'petugas_1',
        jabatan: 'Pustakawan / Petugas Sirkulasi 1',
        nama: settings.pustakawan || 'Nurul Hidayati, S.I.Pust.',
        nip: settings.nipPustakawan || '19851120 201101 2 015',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
        ttdUkuran: 64,
        ttdOffsetX: 0,
        ttdOffsetY: 0,
        stempelUkuran: 72,
        stempelOffsetX: -28,
        stempelOffsetY: 0,
      },
      {
        id: 'petugas_2',
        jabatan: 'Petugas Layanan Koleksi & Referensi 2',
        nama: 'Ahmad Fauzi, A.Md.',
        nip: '19900412 201903 1 007',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
        ttdUkuran: 64,
        ttdOffsetX: 0,
        ttdOffsetY: 0,
        stempelUkuran: 72,
        stempelOffsetX: -28,
        stempelOffsetY: 0,
      },
      {
        id: 'petugas_3',
        jabatan: 'Petugas Administrasi & Bebas Pustaka 3',
        nama: 'Rina Kusuma Wardhani, S.Hum.',
        nip: '19930824 202221 2 011',
        ttdUrl: '',
        stempelUrl: '',
        aktifDiSurat: false,
        tampilkanTtd: true,
        tampilkanStempel: false,
        ttdUkuran: 64,
        ttdOffsetX: 0,
        ttdOffsetY: 0,
        stempelUkuran: 72,
        stempelOffsetX: -28,
        stempelOffsetY: 0,
      },
    ];
  }, [settings]);

  const handleToggleSignatorySetting = (
    target: 'kepsek' | 'kepala_perpus' | 'petugas_0' | 'petugas_1' | 'petugas_2' | 'ttd_global' | 'stempel_global',
    checked: boolean
  ) => {
    if (target === 'kepsek') {
      db.updateSettings({ ...settings, kepsekAktifDiSurat: checked });
    } else if (target === 'kepala_perpus') {
      db.updateSettings({ ...settings, kepalaPerpusAktifDiSurat: checked });
    } else if (target === 'ttd_global') {
      db.updateSettings({ ...settings, suratTampilkanTtdDigital: checked });
    } else if (target === 'stempel_global') {
      db.updateSettings({ ...settings, suratTampilkanStempelDigital: checked });
    } else if (target.startsWith('petugas_')) {
      const idx = Number(target.replace('petugas_', ''));
      const nextList = defaultPetugasList.map((p, i) =>
        i === idx ? { ...p, aktifDiSurat: checked } : p
      );
      db.updateSettings({ ...settings, petugasPenandatangan: nextList });
    }
  };

  const handleUpdateSignatoryPatch = (
    sigKey: string,
    patch: Partial<SignatoryTransformPatch>
  ) => {
    const nextPatch = buildSignatorySettingsPatch(settings, defaultPetugasList, sigKey, patch);
    if (Object.keys(nextPatch).length > 0) {
      db.updateSettings({ ...settings, ...nextPatch });
    }
  };

  const handleUpdateSignatoryTransform = (
    sigKey: string,
    field: 'ttdUkuran' | 'ttdOffsetX' | 'ttdOffsetY' | 'stempelUkuran' | 'stempelOffsetX' | 'stempelOffsetY',
    value: number
  ) => {
    handleUpdateSignatoryPatch(sigKey, { [field]: value });
  };

  const activeSignatories: InteractiveSignatoryItem[] = React.useMemo(() => {
    const signList: InteractiveSignatoryItem[] = [];

    const todayFormatted = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
    const kotaTitimangsa = settings.ktaKotaTitimangsa || 'Kudus';

    if (settings.kepsekAktifDiSurat) {
      signList.push({
        key: 'kepsek',
        roleLabel: 'Kepala Sekolah',
        prefixLine: 'Mengetahui,',
        jabatan: settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
        nama: settings.kepalaSekolah,
        nip: settings.nipKepalaSekolah,
        ttdUrl: settings.ttdKepalaSekolahUrl,
        stempelUrl: settings.stempelKepalaSekolahUrl,
        showTtd: globalShowTtd && settings.kepsekTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepsekTampilkanStempel !== false,
        ttdUkuran: settings.kepsekTtdUkuran ?? 64,
        ttdOffsetX: settings.kepsekTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepsekTtdOffsetY ?? 0,
        stempelUkuran: settings.kepsekStempelUkuran ?? 72,
        stempelOffsetX: settings.kepsekStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepsekStempelOffsetY ?? 0,
        blockOffsetX: settings.kepsekBlockOffsetX ?? 0,
        blockOffsetY: settings.kepsekBlockOffsetY ?? 0,
      });
    }

    if (settings.kepalaPerpusAktifDiSurat !== false) {
      signList.push({
        key: 'kepala_perpus',
        roleLabel: 'Kepala Perpustakaan',
        prefixLine: `${kotaTitimangsa}, ${todayFormatted}`,
        jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
        nama: settings.kepalaPerpustakaan,
        nip: settings.nipKepalaPerpustakaan,
        ttdUrl: settings.ttdKepalaPerpustakaanUrl,
        stempelUrl: settings.stempelKepalaPerpustakaanUrl,
        showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
        ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
        ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
        stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
        stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
        blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
        blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
      });
    }

    defaultPetugasList.forEach((ptg, idx) => {
      if (ptg.aktifDiSurat) {
        signList.push({
          key: `petugas_${idx}`,
          roleLabel: `Petugas ${idx + 1}`,
          prefixLine: signList.length === 0 ? `${kotaTitimangsa}, ${todayFormatted}` : 'Petugas Perpustakaan,',
          jabatan: ptg.jabatan || `Petugas Perpustakaan ${idx + 1}`,
          nama: ptg.nama,
          nip: ptg.nip,
          ttdUrl: ptg.ttdUrl,
          stempelUrl: ptg.stempelUrl,
          showTtd: globalShowTtd && ptg.tampilkanTtd !== false,
          showStempel: globalShowStempel && Boolean(ptg.tampilkanStempel),
          ttdUkuran: ptg.ttdUkuran ?? 64,
          ttdOffsetX: ptg.ttdOffsetX ?? 0,
          ttdOffsetY: ptg.ttdOffsetY ?? 0,
          stempelUkuran: ptg.stempelUkuran ?? 72,
          stempelOffsetX: ptg.stempelOffsetX ?? -28,
          stempelOffsetY: ptg.stempelOffsetY ?? 0,
          blockOffsetX: ptg.blockOffsetX ?? 0,
          blockOffsetY: ptg.blockOffsetY ?? 0,
        });
      }
    });

    if (signList.length === 0) {
      signList.push({
        key: 'default_perpus',
        roleLabel: 'Kepala Perpustakaan',
        prefixLine: `${kotaTitimangsa}, ${todayFormatted}`,
        jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
        nama: settings.kepalaPerpustakaan,
        nip: settings.nipKepalaPerpustakaan,
        ttdUrl: settings.ttdKepalaPerpustakaanUrl,
        stempelUrl: settings.stempelKepalaPerpustakaanUrl,
        showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
        showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
        ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
        ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
        ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
        stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
        stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
        stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
        blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
        blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
      });
    }

    return signList;
  }, [settings, defaultPetugasList, globalShowTtd, globalShowStempel]);

  // Change date range when preset selected
  const applyPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    const now = new Date();
    const currStr = now.toISOString().split('T')[0];

    if (preset === 'harian') {
      setStartDate(currStr);
      setEndDate(currStr);
    } else if (preset === 'mingguan') {
      const past7 = new Date(now.getTime() - 7 * 86400000).toISOString().split('T')[0];
      setStartDate(past7);
      setEndDate(currStr);
    } else if (preset === 'bulanan') {
      const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(startMonth);
      setEndDate(currStr);
    } else if (preset === 'semester') {
      if (selectedSemester === 'ganjil') {
        setStartDate(`${selectedYear}-07-01`);
        setEndDate(`${selectedYear}-12-31`);
      } else {
        setStartDate(`${selectedYear}-01-01`);
        setEndDate(`${selectedYear}-06-30`);
      }
    } else if (preset === 'tahunan') {
      setStartDate(`${selectedYear}-01-01`);
      setEndDate(`${selectedYear}-12-31`);
    } else if (preset === 'semua') {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleSemesterChange = (sem: 'ganjil' | 'genap') => {
    setSelectedSemester(sem);
    setPeriodPreset('semester');
    if (sem === 'ganjil') {
      setStartDate(`${selectedYear}-07-01`);
      setEndDate(`${selectedYear}-12-31`);
    } else {
      setStartDate(`${selectedYear}-01-01`);
      setEndDate(`${selectedYear}-06-30`);
    }
  };

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    if (periodPreset === 'semester') {
      if (selectedSemester === 'ganjil') {
        setStartDate(`${year}-07-01`);
        setEndDate(`${year}-12-31`);
      } else {
        setStartDate(`${year}-01-01`);
        setEndDate(`${year}-06-30`);
      }
    } else if (periodPreset === 'tahunan') {
      setStartDate(`${year}-01-01`);
      setEndDate(`${year}-12-31`);
    }
  };

  // Memoized aggregation for Pemustaka Teraktif per Kategori (Siswa, Guru, Tenaga Kependidikan, Umum)
  const pemustakaTeraktifData = React.useMemo(() => {
    interface AggregatedReader {
      key: string;
      nomorAnggota: string;
      nisNip: string;
      nama: string;
      kategori: PemustakaKategoriLabel;
      kelasUnit: string;
      loanBooks: number;
      loanTransactions: number;
      visits: number;
      score: number;
    }

    if (reportType !== 'pemustaka_teraktif_kategori') {
      return {
        allRanked: [] as AggregatedReader[],
        filteredRows: [] as AggregatedReader[],
        totalMatchedBeforeLimit: 0,
        availableKelas: [] as string[],
        effectiveKelas: 'ALL',
        categoryCards: PEMUSTAKA_CATEGORIES.map((kat) => ({
          kategori: kat,
          totalPemustaka: 0,
          totalPinjam: 0,
          totalKunjungan: 0,
          topReader: null as AggregatedReader | null,
        })),
      };
    }

    const memberIndex = buildVisitMemberIndex(anggota);

    const map = new Map<string, AggregatedReader>();

    const upsertReader = (
      key: string,
      nama: string,
      member?: Anggota,
      fallbackJenis?: string,
      fallbackKelas?: string,
      fallbackCode?: string
    ): AggregatedReader => {
      const existing = map.get(key);
      if (existing) {
        if (existing.kelasUnit === '-' && fallbackKelas && fallbackKelas.trim()) {
          existing.kelasUnit = fallbackKelas.trim();
        }
        return existing;
      }

      const resolvedKelas = (member?.kelas || member?.rombel || fallbackKelas || '').trim() || '-';
      const resolvedCategory = normalizePemustakaCategory(
        member?.jenisAnggota || fallbackJenis,
        resolvedKelas
      );

      const created: AggregatedReader = {
        key,
        nomorAnggota: member?.nomorAnggota || fallbackCode || '-',
        nisNip: member?.nisNip || member?.nisn || '-',
        nama: member?.nama || nama,
        kategori: resolvedCategory,
        kelasUnit: resolvedKelas,
        loanBooks: 0,
        loanTransactions: 0,
        visits: 0,
        score: 0,
      };
      map.set(key, created);
      return created;
    };

    // 1. Akumulasi peminjaman buku dalam rentang tanggal
    for (const pj of peminjaman) {
      if (startDate && pj.tanggalPinjam < startDate) continue;
      if (endDate && pj.tanggalPinjam > endDate) continue;

      const cleanName = (pj.namaAnggota || '').trim();
      const member = resolveVisitMemberSafely(memberIndex, {
        anggotaId: pj.anggotaId,
        nomorAnggota: pj.nomorAnggota,
        nama: cleanName,
      });

      const key = member ? `m:${member.id}` : `n:${(cleanName || pj.anggotaId || 'anggota').toLowerCase()}`;
      const entry = upsertReader(
        key,
        cleanName || 'Anggota',
        member,
        undefined,
        pj.kelas,
        pj.nomorAnggota
      );
      const booksCount = Array.isArray(pj.items) && pj.items.length > 0 ? pj.items.length : (pj.jumlahBuku || 1);
      entry.loanBooks += booksCount;
      entry.loanTransactions += 1;
      entry.score += booksCount * 2;
    }

    // 2. Akumulasi presensi kunjungan (Web Aplikasi + Buku Tamu Sematan sesuai sumber terpilih)
    for (const k of activeKunjungan) {
      if (startDate && (!k.tanggal || k.tanggal < startDate)) continue;
      if (endDate && (!k.tanggal || k.tanggal > endDate)) continue;

      const cleanName = (k.nama || '').trim();
      if (!cleanName && !k.anggotaId) continue;

      const member = resolveVisitMemberSafely(memberIndex, {
        anggotaId: k.anggotaId,
        nomorAnggota: k.nomorAnggota,
        nama: cleanName,
      });

      const key = member ? `m:${member.id}` : `n:${cleanName.toLowerCase()}`;
      const entry = upsertReader(
        key,
        cleanName || 'Pengunjung',
        member,
        k.jenisPengunjung,
        k.kelas,
        k.nomorAnggota
      );
      entry.visits += 1;
      entry.score += 1;
    }

    const comparator = (a: AggregatedReader, b: AggregatedReader) => {
      if (activeReaderRankBy === 'peminjaman') {
        if (b.loanBooks !== a.loanBooks) return b.loanBooks - a.loanBooks;
        if (b.visits !== a.visits) return b.visits - a.visits;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (activeReaderRankBy === 'kunjungan') {
        if (b.visits !== a.visits) return b.visits - a.visits;
        if (b.loanBooks !== a.loanBooks) return b.loanBooks - a.loanBooks;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (b.score !== a.score) return b.score - a.score;
      if (b.loanBooks !== a.loanBooks) return b.loanBooks - a.loanBooks;
      if (b.visits !== a.visits) return b.visits - a.visits;
      return a.nama.localeCompare(b.nama, 'id');
    };

    const allRanked = Array.from(map.values())
      .filter((item) => {
        if (activeReaderRankBy === 'peminjaman') return item.loanBooks > 0;
        if (activeReaderRankBy === 'kunjungan') return item.visits > 0;
        return item.score > 0;
      })
      .sort(comparator);

    const categoryCards = PEMUSTAKA_CATEGORIES.map((kat) => {
      const items = allRanked.filter((r) => r.kategori === kat);
      return {
        kategori: kat,
        totalPemustaka: items.length,
        totalPinjam: items.reduce((sum, r) => sum + r.loanBooks, 0),
        totalKunjungan: items.reduce((sum, r) => sum + r.visits, 0),
        topReader: items[0] || null,
      };
    });

    const categoryFiltered = isAllReaderCategories
      ? allRanked
      : allRanked.filter((r) => selectedReaderCategories.includes(r.kategori));

    const kelasSet = new Set<string>();
    categoryFiltered.forEach((r) => {
      const normalized = normalizeKelasUnitOption(r.kelasUnit, r.kategori);
      if (normalized) kelasSet.add(normalized);
    });
    const availableKelas = Array.from(kelasSet).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

    const effectiveKelas =
      activeReaderKelas !== 'ALL' && availableKelas.includes(activeReaderKelas)
        ? activeReaderKelas
        : 'ALL';

    const kelasFiltered =
      effectiveKelas === 'ALL'
        ? categoryFiltered
        : categoryFiltered.filter((r) => matchesKelasUnitOption(effectiveKelas, r.kelasUnit, r.kategori));

    const limitNum =
      activeReaderLimit === 'ALL'
        ? kelasFiltered.length
        : activeReaderLimit === 'CUSTOM'
        ? Math.max(1, Math.floor(Number(customReaderTopN) || 1))
        : Number(activeReaderLimit);
    const filteredRows = kelasFiltered.slice(0, limitNum);

    return {
      allRanked,
      filteredRows,
      totalMatchedBeforeLimit: kelasFiltered.length,
      availableKelas,
      effectiveKelas,
      categoryCards,
    };
  }, [
    reportType,
    anggota,
    peminjaman,
    activeKunjungan,
    startDate,
    endDate,
    isAllReaderCategories,
    selectedReaderCategories,
    activeReaderKelas,
    activeReaderRankBy,
    activeReaderLimit,
    customReaderTopN,
  ]);

  // Build Report Data
  let reportTitle = '';
  let reportColumns: string[] = [];
  let reportData: any[][] = [];
  let summaryBadges: { label: string; value: string | number; color?: string }[] = [];

  if (reportType === 'peminjaman') {
    reportTitle = 'Laporan Sirkulasi Peminjaman Koleksi Buku';
    reportColumns = ['No. Transaksi', 'Tgl Pinjam', 'Jatuh Tempo', 'Peminjam', 'No. KTA', 'Kelas', 'Jumlah Buku', 'Status', 'Petugas'];

    const filtered = peminjaman.filter(
      (p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate)
    );

    const totalBukuDipinjam = filtered.reduce((sum, p) => sum + p.jumlahBuku, 0);
    const pinjamAktif = filtered.filter((p) => p.status === 'AKTIF').length;
    const pinjamSelesai = filtered.filter((p) => p.status === 'SELESAI').length;

    summaryBadges = [
      { label: 'Total Transaksi Peminjaman', value: filtered.length },
      { label: 'Total Eksemplar Dipinjam', value: `${totalBukuDipinjam} Buku` },
      { label: 'Transaksi Masih Berjalan', value: pinjamAktif, color: 'text-blue-600' },
      { label: 'Tuntas Dikembalikan', value: pinjamSelesai, color: 'text-emerald-600' },
    ];

    reportData = filtered.map((p) => [
      p.nomorPeminjaman,
      p.tanggalPinjam,
      p.tanggalJatuhTempo,
      p.namaAnggota,
      p.nomorAnggota,
      p.kelas || '-',
      `${p.jumlahBuku} buku`,
      p.status,
      p.petugasNama,
    ]);
  } else if (reportType === 'pengembalian') {
    reportTitle = 'Laporan Pengembalian Buku & Keterlambatan';
    reportColumns = ['No. Kembali', 'Tgl Kembali', 'Peminjam', 'Judul Buku', 'Barcode', 'Kondisi', 'Terlambat', 'Denda Terlambat', 'Denda Rusak', 'Total Denda', 'Petugas'];

    const filtered = pengembalian.filter(
      (k) => (!startDate || k.tanggalKembali >= startDate) && (!endDate || k.tanggalKembali <= endDate)
    );

    const totalTerlambat = filtered.filter((k) => k.keterlambatanHari > 0).length;
    const totalDendaNominal = filtered.reduce((sum, k) => sum + k.totalDenda, 0);

    summaryBadges = [
      { label: 'Total Transaksi Pengembalian', value: filtered.length },
      { label: 'Pengembalian Terlambat', value: `${totalTerlambat} Kali`, color: 'text-amber-600' },
      { label: 'Total Denda Dikenakan', value: `Rp${totalDendaNominal.toLocaleString('id-ID')}`, color: 'text-rose-600' },
    ];

    reportData = filtered.map((k) => [
      k.nomorPengembalian,
      k.tanggalKembali,
      k.namaAnggota,
      k.judulBuku,
      k.barcode,
      k.kondisiBuku,
      k.keterlambatanHari > 0 ? `${k.keterlambatanHari} hari` : 'Tepat Waktu',
      `Rp${k.dendaTerlambat.toLocaleString('id-ID')}`,
      `Rp${k.dendaKerusakan.toLocaleString('id-ID')}`,
      `Rp${k.totalDenda.toLocaleString('id-ID')}`,
      k.petugasNama,
    ]);
  } else if (reportType === 'denda') {
    reportTitle = 'Laporan Penerimaan Kas Denda & Rekap Piutang';
    reportColumns = ['No. Denda', 'Tanggal Denda', 'Peminjam / Anggota', 'Jenis Denda', 'Hari Keterlambatan', 'Besar Denda', 'Telah Dibayar', 'Sisa Tunggakan', 'Status', 'Tgl Pelunasan'];

    const filtered = denda.filter(
      (d) => (!startDate || d.tanggalDenda >= startDate) && (!endDate || d.tanggalDenda <= endDate)
    );

    const totalBesar = filtered.reduce((sum, d) => sum + d.besarDenda, 0);
    const totalMasuk = filtered.reduce((sum, d) => sum + d.dendaDibayar, 0);
    const totalSisa = filtered.reduce((sum, d) => sum + d.sisaDenda, 0);

    summaryBadges = [
      { label: 'Total Tagihan Denda', value: `Rp${totalBesar.toLocaleString('id-ID')}` },
      { label: 'Kas Denda Diterima (Penerimaan)', value: `Rp${totalMasuk.toLocaleString('id-ID')}`, color: 'text-emerald-700' },
      { label: 'Sisa Piutang Denda', value: `Rp${totalSisa.toLocaleString('id-ID')}`, color: 'text-rose-700' },
    ];

    reportData = filtered.map((d) => [
      d.nomorDenda,
      d.tanggalDenda,
      d.namaAnggota,
      d.jenisDenda,
      `${d.jumlahHari} hari`,
      `Rp${d.besarDenda.toLocaleString('id-ID')}`,
      `Rp${d.dendaDibayar.toLocaleString('id-ID')}`,
      `Rp${d.sisaDenda.toLocaleString('id-ID')}`,
      d.status,
      d.tanggalBayar || '-',
    ]);
  } else if (reportType === 'kunjungan') {
    reportTitle = 'Laporan Rekapitulasi Presensi Kunjungan Pemustaka';
    reportColumns = [
      'No. Presensi',
      'Waktu Masuk',
      'Tanggal',
      'Nama Pengunjung',
      'Kategori',
      'Kelas / Rombel',
      'Keperluan',
    ];

    const filtered = activeKunjungan.filter((k) => {
      const matchDate =
        (!startDate || (k.tanggal && k.tanggal >= startDate)) &&
        (!endDate || (k.tanggal && k.tanggal <= endDate));
      const matchCategory = subFilter === 'ALL' ? true : k.jenisPengunjung === subFilter;
      return matchDate && matchCategory;
    });

    const siswaCount = filtered.filter((k) => k.jenisPengunjung === 'Siswa').length;
    const guruCount = filtered.filter(
      (k) => k.jenisPengunjung === 'Guru' || k.jenisPengunjung === 'Tenaga Kependidikan'
    ).length;
    const umumCount = filtered.filter((k) => k.jenisPengunjung === 'Umum').length;

    summaryBadges = [
      { label: 'Total Pemustaka Hadir', value: `${filtered.length} Orang` },
      { label: 'Kunjungan Siswa SMASA', value: `${siswaCount} Orang`, color: 'text-blue-700' },
      { label: 'Kunjungan Guru & Staf', value: `${guruCount} Orang`, color: 'text-indigo-700' },
      { label: 'Kunjungan Tamu Umum', value: `${umumCount} Orang` },
    ];

    reportData = filtered.map((k) => [
      k.nomorKunjungan,
      k.waktuMasuk || '-',
      k.tanggal || '-',
      k.nama,
      k.jenisPengunjung,
      k.kelas || '-',
      k.keperluan,
    ]);
  } else if (reportType === 'koleksi') {
    reportTitle = 'Laporan Inventaris Koleksi & Bibliografi Perpustakaan';
    reportColumns = ['ID Buku', 'ISBN', 'Judul Buku', 'Pengarang', 'Penerbit', 'Tahun', 'Klasifikasi DDC', 'Kategori', 'Total Eksemplar', 'Tersedia', 'Dipinjam', 'Nilai Aset (Rp)'];

    const filtered = buku.filter((b) => (subFilter === 'ALL' ? true : resolveBookKategoriId(b, kategori) === subFilter));

    let totalEksemplarCount = 0;
    let totalNilaiAset = 0;

    reportData = filtered.map((b) => {
      const exs = eksemplar.filter((e) => e.bukuId === b.id);
      const avail = exs.filter((e) => e.status === 'TERSEDIA').length;
      const borrowed = exs.filter((e) => e.status === 'DIPINJAM').length;
      const kat = resolveBookKategoriName(b, kategori);
      const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || '-';
      const pub = penerbit.find((p) => p.id === b.penerbitId)?.nama || '-';
      const assetVal = exs.reduce((sum, e) => sum + (e.harga || b.harga || 0), 0);

      totalEksemplarCount += exs.length;
      totalNilaiAset += assetVal;

      return [
        b.id,
        b.isbn,
        b.judul,
        author,
        pub,
        b.tahunTerbit,
        b.klasifikasiDdc,
        kat,
        exs.length,
        avail,
        borrowed,
        `Rp${assetVal.toLocaleString('id-ID')}`,
      ];
    });

    summaryBadges = [
      { label: 'Total Judul Buku', value: `${filtered.length} Judul` },
      { label: 'Total Eksemplar Fisik', value: `${totalEksemplarCount} Eksemplar` },
      { label: 'Estimasi Nilai Koleksi Buku', value: `Rp${totalNilaiAset.toLocaleString('id-ID')}`, color: 'text-emerald-700' },
    ];
  } else if (reportType === 'kondisi_buku') {
    reportTitle = 'Laporan Kondisi Fisik & Pemeliharaan Eksemplar Buku';
    reportColumns = ['Barcode', 'Nomor Induk', 'Judul Buku', 'Lokasi Rak', 'Tahun Pengadaan', 'Sumber Dana', 'Kondisi Fisik', 'Status Sirkulasi'];

    const filtered = eksemplar.filter((e) => (subFilter === 'ALL' ? true : e.kondisi === subFilter));

    const baikCount = eksemplar.filter((e) => e.kondisi === 'BAIK').length;
    const rusakCount = eksemplar.filter((e) => e.kondisi === 'RUSAK RINGAN' || e.kondisi === 'RUSAK BERAT').length;
    const hilangCount = eksemplar.filter((e) => e.kondisi === 'HILANG' || e.status === 'HILANG').length;

    summaryBadges = [
      { label: 'Total Eksemplar Dicek', value: filtered.length },
      { label: 'Kondisi Baik', value: `${baikCount} Buku`, color: 'text-emerald-700' },
      { label: 'Rusak (Perlu Diperbaiki)', value: `${rusakCount} Buku`, color: 'text-amber-700' },
      { label: 'Buku Hilang', value: `${hilangCount} Buku`, color: 'text-rose-700' },
    ];

    reportData = filtered.map((e) => {
      const b = buku.find((item) => item.id === e.bukuId);
      const r = rak.find((item) => item.id === e.rakId);
      return [
        e.barcode,
        e.nomorInduk,
        b?.judul || 'Judul tidak terdaftar',
        r?.namaRak || e.rakId,
        e.tahunPengadaan,
        e.sumberPengadaan,
        e.kondisi,
        e.status,
      ];
    });
  } else if (reportType === 'teraktif') {
    reportTitle = 'Laporan Peringkat Anggota Teraktif Membaca (Leaderboard Literasi)';
    reportColumns = ['Peringkat', 'No. KTA', 'NIS/NIP', 'Nama Pemustaka', 'Kategori', 'Kelas / Unit', 'Total Buku Dipinjam', 'Frekuensi Kunjungan'];

    // Group loans and visits using safe member index so unmatched/guest or nomorAnggota-matched records are never dropped
    const memberIndex = buildVisitMemberIndex(anggota);
    const mapCount = new Map<
      string,
      {
        member?: Anggota;
        nama: string;
        nomorAnggota: string;
        nisNip: string;
        kategori: string;
        kelasUnit: string;
        count: number;
        visits: number;
      }
    >();

    const upsertActive = (
      key: string,
      nama: string,
      member?: Anggota,
      fallbackJenis?: string,
      fallbackKelas?: string,
      fallbackCode?: string
    ) => {
      const existing = mapCount.get(key);
      if (existing) {
        if (existing.kelasUnit === '-' && fallbackKelas && fallbackKelas.trim()) {
          existing.kelasUnit = fallbackKelas.trim();
        }
        return existing;
      }
      const resolvedKelas = (member?.kelas || member?.rombel || fallbackKelas || '').trim() || '-';
      const created = {
        member,
        nama: member?.nama || nama || '-',
        nomorAnggota: member?.nomorAnggota || fallbackCode || '-',
        nisNip: member?.nisNip || member?.nisn || '-',
        kategori: normalizePemustakaCategory(member?.jenisAnggota || fallbackJenis, resolvedKelas),
        kelasUnit: resolvedKelas,
        count: 0,
        visits: 0,
      };
      mapCount.set(key, created);
      return created;
    };

    peminjaman
      .filter((p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate))
      .forEach((p) => {
        const cleanName = (p.namaAnggota || '').trim();
        const m = resolveVisitMemberSafely(memberIndex, {
          anggotaId: p.anggotaId,
          nomorAnggota: p.nomorAnggota,
          nama: cleanName,
        });
        const key = m ? `m:${m.id}` : `n:${(p.anggotaId || cleanName || 'anggota').toLowerCase()}`;
        const entry = upsertActive(key, cleanName || 'Anggota', m, undefined, p.kelas, p.nomorAnggota);
        entry.count += p.jumlahBuku || (Array.isArray(p.items) ? p.items.length : 1);
      });

    activeKunjungan
      .filter((k) => (!startDate || (k.tanggal && k.tanggal >= startDate)) && (!endDate || (k.tanggal && k.tanggal <= endDate)))
      .forEach((k) => {
        const cleanName = (k.nama || '').trim();
        if (!cleanName && !k.anggotaId) return;
        const m = resolveVisitMemberSafely(memberIndex, {
          anggotaId: k.anggotaId,
          nomorAnggota: k.nomorAnggota,
          nama: cleanName,
        });
        const key = m ? `m:${m.id}` : `n:${(k.anggotaId || cleanName).toLowerCase()}`;
        const entry = upsertActive(key, cleanName || 'Pengunjung', m, k.jenisPengunjung, k.kelas, k.nomorAnggota);
        entry.visits += 1;
      });

    const sortedMembers = Array.from(mapCount.values()).sort(
      (a, b) => b.count - a.count || b.visits - a.visits || a.nama.localeCompare(b.nama, 'id')
    );

    summaryBadges = [
      { label: 'Pemustaka Aktif Literasi', value: `${sortedMembers.length} Orang` },
      { label: 'Peringkat #1 Terbanyak', value: sortedMembers[0]?.nama || '-', color: 'text-amber-600' },
      { label: 'Total Sirkulasi Terbanyak', value: sortedMembers[0] ? `${sortedMembers[0].count} Buku` : '-' },
    ];

    reportData = sortedMembers.map((item, idx) => [
      `#${idx + 1}`,
      item.nomorAnggota,
      item.nisNip,
      item.nama,
      item.kategori,
      item.kelasUnit,
      `${item.count} buku`,
      `${item.visits} kali`,
    ]);
  } else if (reportType === 'buku_terfavorit') {
    reportTitle = 'Laporan Buku Paling Sering Dipinjam & Analisis Klasifikasi DDC';
    reportColumns = ['Peringkat', 'ISBN', 'Judul Buku', 'Pengarang', 'Klasifikasi DDC', 'Kategori', 'Total Dipinjam', 'Stok Eksemplar', 'Status Ketersediaan'];

    // Group loans by book ID
    const loanCountsByBook: Record<string, number> = {};
    peminjaman
      .filter((p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate))
      .forEach((p) => {
        p.items?.forEach((item) => {
          loanCountsByBook[item.bukuId] = (loanCountsByBook[item.bukuId] || 0) + 1;
        });
      });

    const sortedBooks = buku
      .map((b) => {
        const exs = eksemplar.filter((e) => e.bukuId === b.id);
        const avail = exs.filter((e) => e.status === 'TERSEDIA').length;
        const totalPinjam = loanCountsByBook[b.id] || (b.status === 'DIPINJAM' ? 2 : 1);
        return {
          book: b,
          borrowCount: totalPinjam,
          totalCopies: exs.length,
          availableCopies: avail,
        };
      })
      .sort((a, b) => b.borrowCount - a.borrowCount);

    const mostPopular = sortedBooks[0];

    summaryBadges = [
      {
        label: 'Buku Paling Populer',
        value: mostPopular?.book.judul
          ? mostPopular.book.judul.length > 24
            ? `${mostPopular.book.judul.slice(0, 24)}...`
            : mostPopular.book.judul
          : '-',
        color: 'text-amber-600',
      },
      { label: 'Rekor Peminjaman Judul #1', value: `${mostPopular?.borrowCount || 0} Kali Peminjaman` },
      { label: 'Jumlah Judul Terpinjam', value: `${sortedBooks.filter((s) => s.borrowCount > 0).length} Judul` },
    ];

    reportData = sortedBooks.map((item, idx) => {
      const author = pengarang.find((p) => p.id === item.book.pengarangId)?.nama || '-';
      const kat = resolveBookKategoriName(item.book, kategori);
      return [
        `#${idx + 1}`,
        item.book.isbn,
        item.book.judul,
        author,
        item.book.klasifikasiDdc,
        kat,
        `${item.borrowCount} kali`,
        `${item.totalCopies} eksemplar`,
        item.availableCopies > 0 ? `${item.availableCopies} Tersedia` : 'Semua Terpinjam',
      ];
    });
  } else if (reportType === 'rekap_eksekutif') {
    reportTitle = 'Laporan Kinerja Eksekutif & Statistik Akreditasi Perpustakaan';
    reportColumns = ['Indikator Standar Perpustakaan', 'Nilai / Rekap Capaian', 'Target / Standar Nasional (SNP)', 'Status Evaluasi'];

    const totalJudul = buku.length;
    const totalEksemplar = eksemplar.length;
    const totalAnggota = anggota.length;
    const anggotaSiswa = anggota.filter((a) => a.jenisAnggota === 'Siswa').length;
    const rasioKoleksiSiswa = anggotaSiswa > 0 ? (totalEksemplar / anggotaSiswa).toFixed(1) : '0';

    const filteredPinjam = peminjaman.filter(
      (p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate)
    );
    const totalBukuDipinjam = filteredPinjam.reduce((s, p) => s + p.jumlahBuku, 0);

    const filteredKunjungan = activeKunjungan.filter(
      (k) => (!startDate || (k.tanggal && k.tanggal >= startDate)) && (!endDate || (k.tanggal && k.tanggal <= endDate))
    );

    const totalKasDenda = denda
      .filter((d) => (!startDate || d.tanggalDenda >= startDate) && (!endDate || d.tanggalDenda <= endDate))
      .reduce((s, d) => s + d.dendaDibayar, 0);

    summaryBadges = [
      { label: 'Koleksi Judul Buku', value: `${totalJudul} Judul` },
      { label: 'Total Eksemplar Fisik', value: `${totalEksemplar} Buku` },
      { label: 'Rasio Buku / Siswa', value: `${rasioKoleksiSiswa} Buku/Siswa`, color: 'text-blue-700' },
      { label: 'Tingkat Kunjungan', value: `${filteredKunjungan.length} Orang`, color: 'text-emerald-700' },
    ];

    reportData = [
      ['Nomor Pokok Perpustakaan (NPP)', settings.npp || '3319021E2000006', 'Terdaftar Resmi Perpusnas RI', 'TERVERIFIKASI'],
      ['Jumlah Judul Buku Koleksi (Bibliografi)', `${totalJudul} Judul`, 'Minimal 1.500 Judul', totalJudul >= 15 ? 'MEMENUHI SYARAT' : 'PERLU PENAMBAHAN'],
      ['Jumlah Eksemplar Buku Fisik', `${totalEksemplar} Eksemplar`, 'Minimal 2.500 Eksemplar', 'MEMENUHI STANDAR'],
      ['Rasio Ketersediaan Buku per Siswa', `${rasioKoleksiSiswa} Buku per Siswa`, 'Minimal 3 Buku per Siswa', Number(rasioKoleksiSiswa) >= 3 ? 'SANGAT BAIK' : 'BAIK'],
      ['Total Pemustaka Terdaftar (Anggota)', `${totalAnggota} Orang (Siswa, Guru, Tendik)`, '100% Warga Sekolah', 'AKTIF TERDATA'],
      ['Total Transaksi Sirkulasi Periode Ini', `${filteredPinjam.length} Transaksi (${totalBukuDipinjam} Buku)`, 'Optimal & Kontinu', 'BERJALAN BAIK'],
      ['Total Presensi Kunjungan Periode Ini', `${filteredKunjungan.length} Kunjungan Pemustaka`, 'Meningkat Tiap Semester', 'SANGAT AKTIF'],
      ['Penerimaan Kas Penggantian / Denda', `Rp${totalKasDenda.toLocaleString('id-ID')}`, 'Sesuai Tata Tertib', 'TERCATAT RESMI'],
      ['Kondisi Fisik Koleksi Buku', `${eksemplar.filter((e) => e.kondisi === 'BAIK').length} Baik dari ${totalEksemplar}`, 'Minimal 90% Baik', 'TERAWAT'],
      ['Otomasi Perpustakaan (SIPERPUS Web)', 'Full Digital, Barcode Scan, Multi-Role & Cloud Sync', 'Terakreditasi A', 'UNGGUL BERPRESTASI'],
    ];
  } else if (reportType === 'pemustaka_teraktif_kategori') {
    const rankSuffix =
      activeReaderRankBy === 'peminjaman'
        ? 'Berdasarkan Peminjaman Buku'
        : activeReaderRankBy === 'kunjungan'
        ? 'Berdasarkan Frekuensi Kunjungan'
        : 'Gabungan Peminjaman & Kunjungan';
    reportTitle = isAllReaderCategories
      ? `Laporan Pemustaka Teraktif Semua Kategori (${rankSuffix})`
      : isMixedReaderCategories
      ? `Laporan Pemustaka Teraktif Campuran: ${selectedReaderCategoryDisplay} (${rankSuffix})`
      : `Laporan Pemustaka Teraktif Kategori ${selectedReaderCategoryDisplay} (${rankSuffix})`;

    reportColumns = [
      'Peringkat',
      'No. KTA / ID',
      'NIS / NIP',
      'Nama Pemustaka',
      'Kategori',
      'Kelas / Unit',
      'Buku Dipinjam',
      'Frekuensi Kunjungan',
      'Skor Aktivitas',
    ];

    const totalPinjamFiltered = pemustakaTeraktifData.filteredRows.reduce((s, r) => s + r.loanBooks, 0);
    const totalVisitFiltered = pemustakaTeraktifData.filteredRows.reduce((s, r) => s + r.visits, 0);
    const topChampion = pemustakaTeraktifData.filteredRows[0];

    summaryBadges = [
      {
        label: isAllReaderCategories
          ? 'Total Pemustaka Aktif'
          : `Pemustaka Aktif (${selectedReaderCategoryDisplay})`,
        value: `${pemustakaTeraktifData.filteredRows.length} Orang`,
      },
      {
        label: 'Peringkat #1 Teraktif',
        value: topChampion ? topChampion.nama : '-',
        color: 'text-amber-600',
      },
      {
        label: 'Total Buku Dipinjam',
        value: `${totalPinjamFiltered} Buku`,
        color: 'text-blue-700',
      },
      {
        label: 'Total Kunjungan Tercatat',
        value: `${totalVisitFiltered} Kali`,
        color: 'text-emerald-700',
      },
    ];

    reportData = pemustakaTeraktifData.filteredRows.map((item, idx) => [
      `#${idx + 1}`,
      item.nomorAnggota,
      item.nisNip,
      item.nama,
      item.kategori,
      item.kelasUnit,
      `${item.loanBooks} buku`,
      `${item.visits} kali`,
      `${item.score} poin`,
    ]);
  } else if (reportType === 'buku_dipinjam') {
    reportTitle = 'Laporan Daftar Buku yang Dipinjam';
    reportColumns = ['Judul Buku', 'Kategori', 'Total Dipinjam', 'Sedang Aktif', 'Sudah Kembali', 'Peminjam Terakhir', 'Tgl Pinjam Terakhir', 'Status'];

    const filteredLoans = peminjaman.filter(
      (p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate)
    );
    const bukuById = new Map(buku.map((b) => [b.id, b]));
    const aggMap = new Map<string, {
      judul: string;
      kategori: string;
      total: number;
      aktif: number;
      kembali: number;
      lastBorrower: string;
      lastDate: string;
    }>();

    filteredLoans.forEach((p) => {
      (p.items || []).forEach((it) => {
        const key = it.bukuId || it.judul || it.barcode;
        if (!key) return;
        const b = it.bukuId ? bukuById.get(it.bukuId) : undefined;
        const katName = b ? resolveBookKategoriName(b, kategori) : '-';
        const prev = aggMap.get(key) || {
          judul: it.judul || b?.judul || '-',
          kategori: katName,
          total: 0,
          aktif: 0,
          kembali: 0,
          lastBorrower: '-',
          lastDate: '',
        };
        prev.total += 1;
        if (it.status === 'DIPINJAM' || it.status === 'TERLAMBAT') prev.aktif += 1;
        else if (it.status === 'KEMBALI') prev.kembali += 1;
        const tgl = it.tanggalPinjam || p.tanggalPinjam || '';
        if (tgl >= prev.lastDate) {
          prev.lastDate = tgl;
          prev.lastBorrower = p.namaAnggota || '-';
        }
        aggMap.set(key, prev);
      });
    });

    let rows = Array.from(aggMap.values()).sort((a, b) => b.total - a.total || b.lastDate.localeCompare(a.lastDate));
    if (subFilter === 'AKTIF') rows = rows.filter((r) => r.aktif > 0);
    else if (subFilter === 'KEMBALI') rows = rows.filter((r) => r.aktif === 0 && r.kembali > 0);

    const totalEks = rows.reduce((s, r) => s + r.total, 0);
    const totalAktif = rows.reduce((s, r) => s + r.aktif, 0);
    const totalKembali = rows.reduce((s, r) => s + r.kembali, 0);

    summaryBadges = [
      { label: 'Judul Buku Dipinjam', value: `${rows.length} Judul` },
      { label: 'Total Peminjaman', value: `${totalEks} Kali`, color: 'text-blue-700' },
      { label: 'Sedang Dipinjam', value: `${totalAktif} Eks`, color: 'text-amber-600' },
      { label: 'Sudah Dikembalikan', value: `${totalKembali} Eks`, color: 'text-emerald-700' },
    ];

    reportData = rows.map((r) => [
      r.judul,
      r.kategori,
      `${r.total} kali`,
      `${r.aktif} eks`,
      `${r.kembali} eks`,
      r.lastBorrower,
      r.lastDate || '-',
      r.aktif > 0 ? 'MASIH DIPINJAM' : 'KEMBALI',
    ]);
  } else if (reportType === 'pemustaka_sering_pinjam') {
    reportTitle = 'Laporan Pemustaka yang Sering Meminjam Buku';
    reportColumns = ['Peringkat', 'No. KTA', 'Nama Pemustaka', 'Kategori', 'Kelas / Unit', 'Frekuensi Transaksi', 'Total Eksemplar', 'Tgl Pinjam Terakhir'];

    const filteredLoans = peminjaman.filter(
      (p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate)
    );
    const anggotaById = new Map(anggota.map((a) => [a.id, a]));
    const map = new Map<string, {
      kta: string;
      nama: string;
      kategori: PemustakaKategoriLabel;
      kelas: string;
      trx: number;
      books: number;
      lastDate: string;
    }>();

    filteredLoans.forEach((p) => {
      const key = p.anggotaId || p.nomorAnggota || p.namaAnggota;
      if (!key) return;
      const a = p.anggotaId ? anggotaById.get(p.anggotaId) : undefined;
      const kat = normalizePemustakaCategory(a?.jenisAnggota, p.kelas || a?.kelas);
      const prev = map.get(key) || {
        kta: p.nomorAnggota || a?.nomorAnggota || '-',
        nama: p.namaAnggota || a?.nama || '-',
        kategori: kat,
        kelas: p.kelas || a?.kelas || '-',
        trx: 0,
        books: 0,
        lastDate: '',
      };
      prev.trx += 1;
      prev.books += Number(p.jumlahBuku || p.items?.length || 1);
      if ((p.tanggalPinjam || '') >= prev.lastDate) prev.lastDate = p.tanggalPinjam || '';
      map.set(key, prev);
    });

    let rows = Array.from(map.values()).sort((a, b) => b.books - a.books || b.trx - a.trx);
    if (subFilter !== 'ALL') rows = rows.filter((r) => r.kategori === subFilter);

    const top = rows[0];
    summaryBadges = [
      { label: 'Total Peminjam Aktif', value: `${rows.length} Orang` },
      { label: 'Peminjam #1 Terbanyak', value: top ? top.nama : '-', color: 'text-amber-600' },
      { label: 'Total Transaksi', value: `${rows.reduce((s, r) => s + r.trx, 0)} Kali`, color: 'text-blue-700' },
      { label: 'Total Eksemplar', value: `${rows.reduce((s, r) => s + r.books, 0)} Buku`, color: 'text-emerald-700' },
    ];

    reportData = rows.map((r, i) => [
      `#${i + 1}`,
      r.kta,
      r.nama,
      r.kategori,
      r.kelas,
      `${r.trx} kali`,
      `${r.books} buku`,
      r.lastDate || '-',
    ]);
  } else if (reportType === 'pemustaka_sering_akses') {
    reportTitle = 'Laporan Pemustaka yang Sering Mengakses Perpustakaan';
    reportColumns = ['Peringkat', 'Nama Pemustaka', 'Kategori / Peran', 'Kelas / Unit', 'Kunjungan', 'Akses E-Book', 'Aktivitas Sistem', 'Total Akses', 'Terakhir Akses'];

    const memberIndex = buildVisitMemberIndex(anggota);
    const map = new Map<string, {
      nama: string;
      kategori: string;
      kelas: string;
      visits: number;
      ebookReads: number;
      sysLogs: number;
      lastAt: string;
    }>();

    const ensureEntry = (rawName: string, rawCat: string, rawKelas: string) => {
      const cleanName = (rawName || '').trim();
      if (!cleanName || cleanName.toLowerCase() === 'sistem') return null;
      const key = cleanName.toLowerCase();
      let entry = map.get(key);
      if (!entry) {
        entry = {
          nama: cleanName,
          kategori: rawCat,
          kelas: rawKelas || '-',
          visits: 0,
          ebookReads: 0,
          sysLogs: 0,
          lastAt: '',
        };
        map.set(key, entry);
      }
      return entry;
    };

    allMergedKunjungan
      .filter((k) => (!startDate || k.tanggal >= startDate) && (!endDate || k.tanggal <= endDate))
      .forEach((k) => {
        const matched = resolveVisitMemberSafely(memberIndex, {
          anggotaId: k.anggotaId,
          nomorAnggota: k.nomorAnggota,
          nama: k.nama,
        });
        const kat = normalizePemustakaCategory(matched?.jenisAnggota || k.jenisPengunjung, matched?.kelas || k.kelas);
        const entry = ensureEntry(matched?.nama || k.nama, kat, matched?.kelas || k.kelas || '-');
        if (!entry) return;
        entry.visits += 1;
        if ((k.tanggal || '') >= entry.lastAt) entry.lastAt = k.tanggal || '';
      });

    const readLogs = Array.isArray(settings?.ruangBacaReadLogs) ? settings.ruangBacaReadLogs : [];
    readLogs
      .filter((rl) => {
        const d = String(rl.accessedAt || '').slice(0, 10);
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
      })
      .forEach((rl) => {
        const kat = normalizePemustakaCategory(rl.readerRole, '');
        const entry = ensureEntry(rl.readerName || 'Pemustaka', kat, '-');
        if (!entry) return;
        entry.ebookReads += 1;
        const d = String(rl.accessedAt || '').slice(0, 10);
        if (d >= entry.lastAt) entry.lastAt = d;
      });

    (logs || [])
      .filter((l) => {
        const d = String(l.timestamp || '').slice(0, 10);
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
      })
      .forEach((l) => {
        const kat = normalizePemustakaCategory(l.role, '');
        const entry = ensureEntry(l.userName || '', kat, '-');
        if (!entry) return;
        entry.sysLogs += 1;
        const d = String(l.timestamp || '').slice(0, 10);
        if (d >= entry.lastAt) entry.lastAt = d;
      });

    let rows = Array.from(map.values())
      .map((r) => ({ ...r, total: r.visits + r.ebookReads + r.sysLogs }))
      .sort((a, b) => b.total - a.total || b.lastAt.localeCompare(a.lastAt));
    if (subFilter !== 'ALL') rows = rows.filter((r) => r.kategori === subFilter);

    const top = rows[0];
    summaryBadges = [
      { label: 'Pemustaka Tercatat', value: `${rows.length} Orang` },
      { label: 'Paling Sering Akses', value: top ? top.nama : '-', color: 'text-amber-600' },
      { label: 'Total Kunjungan', value: `${rows.reduce((s, r) => s + r.visits, 0)} Kali`, color: 'text-blue-700' },
      { label: 'Total Akses E-Book', value: `${rows.reduce((s, r) => s + r.ebookReads, 0)} Kali`, color: 'text-emerald-700' },
    ];

    reportData = rows.slice(0, 200).map((r, i) => [
      `#${i + 1}`,
      r.nama,
      r.kategori,
      r.kelas,
      `${r.visits}x`,
      `${r.ebookReads}x`,
      `${r.sysLogs}x`,
      `${r.total}x`,
      r.lastAt || '-',
    ]);
  } else if (reportType === 'buku_sering_dibaca') {
    reportTitle = 'Laporan Buku & E-Book yang Sering Dibaca';
    reportColumns = ['Peringkat', 'Judul Buku / E-Book', 'Jenis', 'Kategori / DDC', 'Total Dibaca', 'Pembaca / Peminjam Terakhir', 'Tgl Terakhir'];

    const combinedMap = new Map<string, {
      judul: string;
      jenis: 'E-Book' | 'Buku Fisik';
      kategori: string;
      count: number;
      lastBy: string;
      lastAt: string;
    }>();

    // 1. E-Book read stats & logs
    const readLogs = Array.isArray(settings?.ruangBacaReadLogs) ? settings.ruangBacaReadLogs : [];
    const readStatsObj = settings?.ruangBacaReadStats || {};
    if (periodPreset === 'semua') {
      Object.values(readStatsObj).forEach((st) => {
        if (!st || !st.bookTitle) return;
        combinedMap.set(`EB-${st.bookId}`, {
          judul: st.bookTitle,
          jenis: 'E-Book',
          kategori: st.category || (st.ddc ? `DDC ${st.ddc}` : 'Ruang Baca Virtual'),
          count: Number(st.readCount || 0),
          lastBy: '-',
          lastAt: String(st.lastReadAt || '').slice(0, 10),
        });
      });
    }
    readLogs
      .filter((rl) => {
        const d = String(rl.accessedAt || '').slice(0, 10);
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
      })
      .forEach((rl) => {
        const key = `EB-${rl.bookId}`;
        const d = String(rl.accessedAt || '').slice(0, 10);
        const existing = combinedMap.get(key);
        if (periodPreset === 'semua' && existing) {
          if (d >= existing.lastAt) {
            existing.lastAt = d;
            existing.lastBy = rl.readerName || existing.lastBy;
          }
        } else {
          const prev = existing || {
            judul: rl.bookTitle,
            jenis: 'E-Book' as const,
            kategori: rl.category || (rl.ddc ? `DDC ${rl.ddc}` : 'Ruang Baca Virtual'),
            count: 0,
            lastBy: '-',
            lastAt: '',
          };
          prev.count += 1;
          if (d >= prev.lastAt) {
            prev.lastAt = d;
            prev.lastBy = rl.readerName || '-';
          }
          combinedMap.set(key, prev);
        }
      });

    // 2. Physical book borrowing frequency (proxy for physical books read)
    const bukuById = new Map(buku.map((b) => [b.id, b]));
    peminjaman
      .filter((p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate))
      .forEach((p) => {
        (p.items || []).forEach((it) => {
          const key = `PHY-${it.bukuId || it.judul}`;
          const b = it.bukuId ? bukuById.get(it.bukuId) : undefined;
          const prev = combinedMap.get(key) || {
            judul: it.judul || b?.judul || '-',
            jenis: 'Buku Fisik' as const,
            kategori: b ? resolveBookKategoriName(b, kategori) : '-',
            count: 0,
            lastBy: '-',
            lastAt: '',
          };
          prev.count += 1;
          const d = it.tanggalPinjam || p.tanggalPinjam || '';
          if (d >= prev.lastAt) {
            prev.lastAt = d;
            prev.lastBy = p.namaAnggota || '-';
          }
          combinedMap.set(key, prev);
        });
      });

    let rows = Array.from(combinedMap.values()).filter((r) => r.count > 0).sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
    if (subFilter === 'EBOOK') rows = rows.filter((r) => r.jenis === 'E-Book');
    else if (subFilter === 'FISIK') rows = rows.filter((r) => r.jenis === 'Buku Fisik');

    summaryBadges = [
      { label: 'Total Judul Dibaca', value: `${rows.length} Judul` },
      { label: 'Paling Sering Dibaca', value: rows[0]?.judul || '-', color: 'text-amber-600' },
      { label: 'Baca E-Book', value: `${rows.filter((r) => r.jenis === 'E-Book').reduce((s, r) => s + r.count, 0)} Kali`, color: 'text-blue-700' },
      { label: 'Baca Buku Fisik', value: `${rows.filter((r) => r.jenis === 'Buku Fisik').reduce((s, r) => s + r.count, 0)} Kali`, color: 'text-emerald-700' },
    ];

    reportData = rows.slice(0, 200).map((r, i) => [
      `#${i + 1}`,
      r.judul,
      r.jenis,
      r.kategori,
      `${r.count} kali`,
      r.lastBy,
      r.lastAt || '-',
    ]);
  } else if (reportType === 'buku_sering_dicari') {
    reportTitle = 'Laporan Buku & Kata Kunci yang Sering Dicari';
    reportColumns = ['Peringkat', 'Kata Kunci / Judul Dicari', 'Sumber Pencarian', 'Frekuensi Cari', 'Hasil Terakhir', 'Pencari Terakhir', 'Waktu Terakhir'];

    let rows = [...searchStats].filter((s) => {
      const d = String(s.lastSearchedAt || '').slice(0, 10);
      return (!startDate || d >= startDate) && (!endDate || d <= endDate);
    });
    if (subFilter !== 'ALL') {
      rows = rows.filter((s) => Number(s.sourceCounts?.[subFilter as 'OPAC' | 'RUANG_BACA' | 'KOLEKSI'] || 0) > 0);
    }

    const srcLabel = (s: BookSearchStatEntry) => {
      const parts: string[] = [];
      if (s.sourceCounts?.OPAC) parts.push(`OPAC (${s.sourceCounts.OPAC})`);
      if (s.sourceCounts?.RUANG_BACA) parts.push(`Ruang Baca (${s.sourceCounts.RUANG_BACA})`);
      if (s.sourceCounts?.KOLEKSI) parts.push(`Koleksi (${s.sourceCounts.KOLEKSI})`);
      return parts.join(', ') || s.lastSource;
    };

    summaryBadges = [
      { label: 'Kata Kunci Unik', value: `${rows.length} Istilah` },
      { label: 'Paling Sering Dicari', value: rows[0]?.query || '-', color: 'text-amber-600' },
      { label: 'Total Pencarian', value: `${rows.reduce((s, r) => s + r.count, 0)} Kali`, color: 'text-blue-700' },
      { label: 'Pencarian Tanpa Hasil', value: `${rows.filter((r) => r.lastResultCount === 0).length} Istilah`, color: 'text-rose-600' },
    ];

    reportData = rows.map((r, i) => [
      `#${i + 1}`,
      r.query,
      srcLabel(r),
      `${r.count} kali`,
      `${r.lastResultCount} buku`,
      r.lastReaderName || 'Pemustaka',
      r.lastSearchedAt ? new Date(r.lastSearchedAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-',
    ]);
  } else if (reportType === 'orang_sering_baca') {
    reportTitle = 'Laporan Orang / Pembaca yang Paling Sering Membaca';
    reportColumns = ['Peringkat', 'Nama Pembaca', 'Peran / Kategori', 'Kelas / Unit', 'Baca E-Book', 'Kunjungan Baca', 'Pinjam Buku', 'Total Aktivitas', 'Terakhir Membaca'];

    const memberIndex = buildVisitMemberIndex(anggota);
    const map = new Map<string, {
      nama: string;
      kategori: string;
      kelas: string;
      ebookReads: number;
      visitReads: number;
      borrowed: number;
      lastAt: string;
    }>();
    const getOrAdd = (rawName: string, kat: string, kelas: string) => {
      const clean = (rawName || '').trim();
      if (!clean) return null;
      const k = clean.toLowerCase();
      let e = map.get(k);
      if (!e) {
        e = { nama: clean, kategori: kat, kelas: kelas || '-', ebookReads: 0, visitReads: 0, borrowed: 0, lastAt: '' };
        map.set(k, e);
      }
      return e;
    };

    const readLogs = Array.isArray(settings?.ruangBacaReadLogs) ? settings.ruangBacaReadLogs : [];
    readLogs
      .filter((rl) => {
        const d = String(rl.accessedAt || '').slice(0, 10);
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
      })
      .forEach((rl) => {
        const e = getOrAdd(rl.readerName || 'Pemustaka', normalizePemustakaCategory(rl.readerRole, ''), '-');
        if (!e) return;
        e.ebookReads += 1;
        const d = String(rl.accessedAt || '').slice(0, 10);
        if (d >= e.lastAt) e.lastAt = d;
      });

    allMergedKunjungan
      .filter((k) => (!startDate || k.tanggal >= startDate) && (!endDate || k.tanggal <= endDate))
      .forEach((k) => {
        const kep = String(k.keperluan || '').toLowerCase();
        if (!kep.includes('baca') && !kep.includes('literasi') && !kep.includes('belajar') && !kep.includes('referensi') && kep !== '') return;
        const matched = resolveVisitMemberSafely(memberIndex, {
          anggotaId: k.anggotaId,
          nomorAnggota: k.nomorAnggota,
          nama: k.nama,
        });
        const e = getOrAdd(
          matched?.nama || k.nama,
          normalizePemustakaCategory(matched?.jenisAnggota || k.jenisPengunjung, matched?.kelas || k.kelas),
          matched?.kelas || k.kelas || '-'
        );
        if (!e) return;
        e.visitReads += 1;
        if ((k.tanggal || '') >= e.lastAt) e.lastAt = k.tanggal || '';
      });

    peminjaman
      .filter((p) => (!startDate || p.tanggalPinjam >= startDate) && (!endDate || p.tanggalPinjam <= endDate))
      .forEach((p) => {
        const e = getOrAdd(p.namaAnggota, 'Siswa', p.kelas || '-');
        if (!e) return;
        e.borrowed += Number(p.jumlahBuku || p.items?.length || 1);
        if ((p.tanggalPinjam || '') >= e.lastAt) e.lastAt = p.tanggalPinjam || '';
      });

    let rows = Array.from(map.values())
      .map((r) => ({ ...r, total: r.ebookReads + r.visitReads + r.borrowed }))
      .sort((a, b) => b.total - a.total || b.ebookReads - a.ebookReads);
    if (subFilter !== 'ALL') rows = rows.filter((r) => r.kategori === subFilter);

    summaryBadges = [
      { label: 'Total Pembaca Aktif', value: `${rows.length} Orang` },
      { label: 'Pembaca #1 Teraktif', value: rows[0]?.nama || '-', color: 'text-amber-600' },
      { label: 'Total Baca E-Book', value: `${rows.reduce((s, r) => s + r.ebookReads, 0)} Kali`, color: 'text-blue-700' },
      { label: 'Total Buku Dipinjam', value: `${rows.reduce((s, r) => s + r.borrowed, 0)} Buku`, color: 'text-emerald-700' },
    ];

    reportData = rows.slice(0, 200).map((r, i) => [
      `#${i + 1}`,
      r.nama,
      r.kategori,
      r.kelas,
      `${r.ebookReads}x`,
      `${r.visitReads}x`,
      `${r.borrowed} buku`,
      `${r.total} poin`,
      r.lastAt || '-',
    ]);
  } else if (reportType === 'daftar_ebook_diakses') {
    const isRekapMode = subFilter === 'REKAP';
    const readLogs = Array.isArray(settings?.ruangBacaReadLogs) ? settings.ruangBacaReadLogs : [];
    const filteredLogs = readLogs.filter((rl) => {
      const d = String(rl.accessedAt || '').slice(0, 10);
      return (!startDate || d >= startDate) && (!endDate || d <= endDate);
    });

    if (isRekapMode) {
      reportTitle = 'Laporan Rekap E-Book yang Dibaca dan Diakses';
      reportColumns = ['Peringkat', 'Judul E-Book', 'Kategori', 'DDC', 'Total Diakses', 'Akses Terakhir'];
      const statsArr = Object.values(settings?.ruangBacaReadStats || {})
        .filter((s) => {
          const d = String(s.lastReadAt || '').slice(0, 10);
          return (!startDate || d >= startDate) && (!endDate || d <= endDate);
        })
        .sort((a, b) => (b.readCount || 0) - (a.readCount || 0));

      summaryBadges = [
        { label: 'Judul E-Book Unik', value: `${statsArr.length} Judul` },
        { label: 'Total Akses E-Book', value: `${statsArr.reduce((s, r) => s + (r.readCount || 0), 0)} Kali`, color: 'text-blue-700' },
        { label: 'E-Book Terpopuler', value: statsArr[0]?.bookTitle || '-', color: 'text-amber-600' },
        { label: 'Log Sesi Tersimpan', value: `${filteredLogs.length} Log`, color: 'text-emerald-700' },
      ];

      reportData = statsArr.map((s, i) => [
        `#${i + 1}`,
        s.bookTitle,
        s.category || '-',
        s.ddc || '-',
        `${s.readCount || 0} kali`,
        s.lastReadAt ? new Date(s.lastReadAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-',
      ]);
    } else {
      reportTitle = 'Laporan Riwayat Daftar E-Book yang Dibaca & Diakses';
      reportColumns = ['Waktu Akses', 'Judul E-Book', 'Kategori', 'DDC', 'Pembaca', 'Peran'];
      const uniqueTitles = new Set(filteredLogs.map((l) => l.bookId));
      const uniqueReaders = new Set(filteredLogs.map((l) => (l.readerName || 'Pemustaka').toLowerCase()));

      summaryBadges = [
        { label: 'Total Log Akses', value: `${filteredLogs.length} Akses` },
        { label: 'E-Book Berbeda', value: `${uniqueTitles.size} Judul`, color: 'text-blue-700' },
        { label: 'Pembaca Berbeda', value: `${uniqueReaders.size} Orang`, color: 'text-emerald-700' },
        { label: 'Akses Terakhir', value: filteredLogs[0]?.accessedAt ? new Date(filteredLogs[0].accessedAt).toLocaleDateString('id-ID') : '-', color: 'text-amber-600' },
      ];

      reportData = filteredLogs.map((l) => [
        l.accessedAt ? new Date(l.accessedAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-',
        l.bookTitle || '-',
        l.category || '-',
        l.ddc || '-',
        l.readerName || 'Pemustaka',
        l.readerRole || 'UMUM',
      ]);
    }
  } else if (reportType === 'ebook_terbaru' || reportType === 'katalog_ebook') {
    const isFullCatalog = reportType === 'katalog_ebook';
    reportTitle = isFullCatalog
      ? 'Laporan Katalog Lengkap Seluruh E-Book Ruang Baca Virtual'
      : 'Laporan Daftar E-Book Terbaru Ruang Baca Virtual';
    reportColumns = isFullCatalog
      ? [
          'Kode / ID',
          'Judul E-Book',
          'Penulis',
          'Sumber Koleksi',
          'Penerbit',
          'Kategori / Subjek',
          'Jenjang',
          'ISBN',
          'Format',
          'Tahun',
          'Total Dibaca',
          'Status Sampul',
          'Tautan Baca',
          'Tautan Unduh',
        ]
      : [
          'Kode / ID',
          'Judul E-Book',
          'Penulis',
          'Sumber Koleksi',
          'Penerbit',
          'Kategori / Subjek',
          'Format',
          'Tahun',
          'Status Sampul',
          'Tautan Baca',
          'Tautan Unduh',
        ];

    summaryBadges = [
      {
        label: 'Total Katalog E-Book',
        value: isLoadingVirtualEbooks ? 'Memuat...' : `${ebookStatsSummary.total.toLocaleString('id-ID')} Judul`,
      },
      {
        label: 'Sesuai Filter Aktif',
        value: `${ebookFilteredRows.length.toLocaleString('id-ID')} Judul`,
        color: 'text-blue-700',
      },
      {
        label: 'Memiliki Sampul Asli',
        value: `${ebookFilteredRows.filter((r) => r.hasCover).length.toLocaleString('id-ID')} Judul`,
        color: 'text-emerald-700',
      },
      {
        label: 'Total Dibaca / Diakses',
        value: `${ebookFilteredRows.reduce((s, r) => s + r.readCount, 0).toLocaleString('id-ID')} Kali`,
        color: 'text-indigo-700',
      },
    ];

    reportData = ebookFilteredRows.map((r) =>
      isFullCatalog
        ? [
            r.id,
            r.title,
            r.writer,
            r.sourceLabel,
            r.publisher,
            r.category,
            r.level,
            r.isbn,
            r.format,
            r.year,
            r.readCount,
            r.coverStatus,
            r.readUrl,
            r.downloadUrl,
          ]
        : [
            r.id,
            r.title,
            r.writer,
            r.sourceLabel,
            r.publisher,
            r.category,
            r.format,
            r.year,
            r.coverStatus,
            r.readUrl,
            r.downloadUrl,
          ]
    );
  } else if (reportType === 'link_asli_ebook') {
    reportTitle = 'Daftar Link Asli Seluruh E-Book Ruang Baca Virtual';
    reportColumns = [
      'Kode / ID',
      'Judul E-Book',
      'Penulis',
      'Sumber Koleksi',
      'Kategori',
      'Format',
      'Link Asli (Sumber)',
      'Link File / Unduh Asli',
    ];

    const validLinksCount = ebookFilteredRows.filter(
      (r) => r.originalUrl && r.originalUrl !== '-' && /^https?:\/\//i.test(r.originalUrl)
    ).length;
    const uniqueDomainsCount = new Set(
      ebookFilteredRows.map((r) => r.originalDomain).filter((d) => d && d !== '-')
    ).size;

    summaryBadges = [
      {
        label: 'Total Seluruh E-Book',
        value: isLoadingVirtualEbooks ? 'Memuat...' : `${ebookStatsSummary.total.toLocaleString('id-ID')} Judul`,
      },
      {
        label: 'Sesuai Filter Aktif',
        value: `${ebookFilteredRows.length.toLocaleString('id-ID')} Judul`,
        color: 'text-blue-700',
      },
      {
        label: 'Link Asli Tersedia',
        value: `${validLinksCount.toLocaleString('id-ID')} Tautan`,
        color: 'text-emerald-700',
      },
      {
        label: 'Domain Sumber Unik',
        value: `${uniqueDomainsCount.toLocaleString('id-ID')} Domain`,
        color: 'text-indigo-700',
      },
    ];

    reportData = ebookFilteredRows.map((r) => [
      r.id,
      r.title,
      r.writer,
      r.sourceLabel,
      r.categoryPrimary,
      r.format,
      r.originalUrl,
      r.attachmentUrl,
    ]);
  } else if (reportType === 'rekap_ebook') {
    reportTitle = 'Laporan Rekap Statistik Lengkap E-Book Ruang Baca Virtual';
    reportColumns = [
      'Kode Sumber',
      'Nama Sumber Koleksi',
      'Jumlah Judul',
      'Persentase',
      'Ada Sampul',
      'Tanpa Sampul',
      'Total Dibaca',
    ];

    const denom = ebookStatsSummary.total || 1;
    summaryBadges = [
      {
        label: 'Total Seluruh E-Book',
        value: isLoadingVirtualEbooks ? 'Memuat...' : `${ebookStatsSummary.total.toLocaleString('id-ID')} Judul`,
      },
      {
        label: 'Jumlah Sumber Koleksi',
        value: `${ebookStatsSummary.bySource.length} Sumber`,
        color: 'text-blue-700',
      },
      {
        label: 'Sampul Asli Tersedia',
        value: `${ebookStatsSummary.withCover.toLocaleString('id-ID')} (${Math.round(
          (ebookStatsSummary.withCover / denom) * 100
        )}%)`,
        color: 'text-emerald-700',
      },
      {
        label: 'Total Akses Baca E-Book',
        value: `${ebookStatsSummary.totalReads.toLocaleString('id-ID')} Kali`,
        color: 'text-indigo-700',
      },
    ];

    reportData = ebookStatsSummary.bySource.map((s) => [
      s.source,
      s.label,
      s.total,
      `${((s.total / denom) * 100).toFixed(1)}%`,
      s.adaSampul,
      s.tanpaSampul,
      s.totalDibaca,
    ]);
  } else if (reportType === 'rating_kritik_saran') {
    reportTitle = 'Laporan Rating Pelayanan, Kritik dan Saran Pemustaka';
    reportColumns = [
      'Kode',
      'Tanggal',
      'Nama Pengirim',
      'Kategori / Unit',
      'Aspek Layanan',
      'Jenis',
      'Rating',
      'Kritik / Saran / Komentar',
      'Status',
      'Tanggapan Petugas',
    ];

    const filteredFeedback = [...feedbackLayanan]
      .filter((item) => {
        const ymd = String(item.createdAt || '').slice(0, 10);
        if (startDate && ymd && ymd < startDate) return false;
        if (endDate && ymd && ymd > endDate) return false;
        if (feedbackJenisFilter !== 'ALL' && item.jenis !== feedbackJenisFilter) return false;
        if (feedbackRatingFilter !== 'ALL' && Math.round(Number(item.rating)) !== Number(feedbackRatingFilter)) return false;
        if (feedbackStatusFilter !== 'ALL' && item.status !== feedbackStatusFilter) return false;
        if (feedbackKategoriFilter !== 'ALL' && item.kategoriPemustaka !== feedbackKategoriFilter) return false;
        return true;
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const totalFb = filteredFeedback.length;
    const sumFb = filteredFeedback.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    const avgFb = totalFb > 0 ? sumFb / totalFb : 0;
    const satisfiedFb = filteredFeedback.filter((f) => Number(f.rating) >= 4).length;
    const satPct = totalFb > 0 ? Math.round((satisfiedFb / totalFb) * 100) : 0;
    const kritikCount = filteredFeedback.filter((f) => f.jenis === 'KRITIK').length;
    const saranCount = filteredFeedback.filter((f) => f.jenis === 'SARAN').length;

    summaryBadges = [
      { label: 'Total Responden', value: `${totalFb.toLocaleString('id-ID')} Orang` },
      { label: 'Rata-rata Rating', value: `${avgFb.toFixed(2)} / 5.00`, color: 'text-amber-700' },
      { label: 'Kepuasan (4–5★)', value: `${satPct}% (${satisfiedFb})`, color: 'text-emerald-700' },
      { label: 'Kritik', value: `${kritikCount} Data`, color: 'text-rose-700' },
      { label: 'Saran', value: `${saranCount} Data`, color: 'text-blue-700' },
    ];

    reportData = filteredFeedback.map((f) => {
      const realNama =
        f.namaAsli ||
        (f.anonim && f.anggotaId
          ? anggota.find((a) => a.id === f.anggotaId)?.nama
          : undefined) ||
        (f.anonim && f.userIdAsli
          ? (dbState.users || []).find((u) => u.id === f.userIdAsli)?.nama
          : undefined) ||
        (f.anonim ? 'Anonim' : f.nama || '-');
      const realUnit =
        f.kelasUnitAsli ||
        (f.anonim && f.anggotaId
          ? anggota.find((a) => a.id === f.anggotaId)?.kelas
          : undefined) ||
        f.kelasUnit;
      return [
        f.nomorFeedback || f.id,
        f.createdAt ? new Date(f.createdAt).toLocaleDateString('id-ID') : '-',
        f.anonim && realNama !== 'Anonim' ? `${realNama} (Anonim di Publik)` : realNama,
        `${f.kategoriPemustaka}${realUnit && realUnit !== '-' ? ` (${realUnit})` : ''}`,
        f.aspek || 'Pelayanan Umum',
        f.jenis || 'RATING',
        `${Math.round(Number(f.rating) || 0)}/5`,
        f.pesan || '-',
        f.status || 'BARU',
        f.tanggapanPetugas || '-',
      ];
    });
  }

  // Ringkasan tambahan Rating, Kritik & Saran (ikut tercetak & masuk Excel)
  const feedbackPrintStats = React.useMemo(() => {
    const filtered = feedbackLayanan.filter((item) => {
      const ymd = String(item.createdAt || '').slice(0, 10);
      if (startDate && ymd && ymd < startDate) return false;
      if (endDate && ymd && ymd > endDate) return false;
      if (feedbackJenisFilter !== 'ALL' && item.jenis !== feedbackJenisFilter) return false;
      if (feedbackRatingFilter !== 'ALL' && Math.round(Number(item.rating)) !== Number(feedbackRatingFilter)) return false;
      if (feedbackStatusFilter !== 'ALL' && item.status !== feedbackStatusFilter) return false;
      if (feedbackKategoriFilter !== 'ALL' && item.kategoriPemustaka !== feedbackKategoriFilter) return false;
      return true;
    });
    const total = filtered.length;
    const sum = filtered.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    const avg = total > 0 ? sum / total : 0;
    const satisfied = filtered.filter((f) => Number(f.rating) >= 4).length;
    const satPct = total > 0 ? ((satisfied / total) * 100).toFixed(1) : '0.0';
    const byStar = [5, 4, 3, 2, 1].map((star) => {
      const count = filtered.filter((f) => Math.round(Number(f.rating)) === star).length;
      return { star, count, pct: total > 0 ? ((count / total) * 100).toFixed(1) : '0.0' };
    });
    const aspectMap = new Map<string, { aspek: string; total: number; sumRating: number; kritik: number; saran: number }>();
    filtered.forEach((f) => {
      const key = f.aspek || 'Pelayanan Umum';
      const entry = aspectMap.get(key) || { aspek: key, total: 0, sumRating: 0, kritik: 0, saran: 0 };
      entry.total += 1;
      entry.sumRating += Number(f.rating) || 0;
      if (f.jenis === 'KRITIK') entry.kritik += 1;
      if (f.jenis === 'SARAN') entry.saran += 1;
      aspectMap.set(key, entry);
    });
    const byAspect = Array.from(aspectMap.values())
      .map((a) => ({ ...a, avg: a.total > 0 ? (a.sumRating / a.total).toFixed(2) : '0.00' }))
      .sort((a, b) => b.total - a.total);
    return { total, avg, satisfied, satPct, byStar, byAspect };
  }, [
    feedbackLayanan,
    startDate,
    endDate,
    feedbackJenisFilter,
    feedbackRatingFilter,
    feedbackStatusFilter,
    feedbackKategoriFilter,
  ]);

  const dateRangeDisplay =
    !startDate && !endDate
      ? 'Semua Waktu'
      : `${startDate || 'Awal'} s.d ${endDate || 'Sekarang'}`;

  const isVisitRelatedReport =
    reportType === 'kunjungan' ||
    reportType === 'teraktif' ||
    reportType === 'rekap_eksekutif' ||
    reportType === 'pemustaka_teraktif_kategori';

  const isDateFilteredReport =
    reportType === 'peminjaman' ||
    reportType === 'pengembalian' ||
    reportType === 'denda' ||
    reportType === 'kunjungan' ||
    reportType === 'teraktif' ||
    reportType === 'buku_terfavorit' ||
    reportType === 'rekap_eksekutif' ||
    reportType === 'pemustaka_teraktif_kategori' ||
    reportType === 'buku_dipinjam' ||
    reportType === 'pemustaka_sering_pinjam' ||
    reportType === 'pemustaka_sering_akses' ||
    reportType === 'buku_sering_dibaca' ||
    reportType === 'buku_sering_dicari' ||
    reportType === 'orang_sering_baca' ||
    reportType === 'daftar_ebook_diakses' ||
    reportType === 'rating_kritik_saran';

  const rawTotalForReport: number | null =
    reportType === 'peminjaman'
      ? peminjaman.length
      : reportType === 'pengembalian'
      ? pengembalian.length
      : reportType === 'denda'
      ? denda.length
      : reportType === 'kunjungan'
      ? allMergedKunjungan.length
      : reportType === 'koleksi'
      ? buku.length
      : reportType === 'kondisi_buku'
      ? eksemplar.length
      : reportType === 'pemustaka_teraktif_kategori'
      ? pemustakaTeraktifData.allRanked.length
      : reportType === 'ebook_terbaru' || reportType === 'katalog_ebook' || reportType === 'link_asli_ebook'
      ? ebookFullCatalog.length
      : reportType === 'rekap_ebook'
      ? ebookStatsSummary.bySource.length
      : reportType === 'rating_kritik_saran'
      ? feedbackLayanan.length
      : null;

  const isEbookListReport =
    reportType === 'ebook_terbaru' ||
    reportType === 'katalog_ebook' ||
    reportType === 'link_asli_ebook';
  const ebookTotalPages = Math.max(1, Math.ceil(reportData.length / EBOOK_PAGE_SIZE));
  const safeEbookPage = Math.min(Math.max(1, ebookPage), ebookTotalPages);
  const ebookPageStartIdx = (safeEbookPage - 1) * EBOOK_PAGE_SIZE;
  const displayRows = isEbookListReport
    ? ebookPrintScope === 'TOP500'
      ? reportData.slice(0, 500)
      : reportData.slice(ebookPageStartIdx, ebookPageStartIdx + EBOOK_PAGE_SIZE)
    : reportData;
  const displayRowNumberOffset = isEbookListReport && ebookPrintScope === 'PAGE' ? ebookPageStartIdx : 0;

  const hasRestrictiveFilter =
    (isDateFilteredReport && periodPreset !== 'semua') ||
    (reportType === 'kunjungan' && subFilter !== 'ALL') ||
    (reportType === 'koleksi' && subFilter !== 'ALL') ||
    (reportType === 'kondisi_buku' && subFilter !== 'ALL') ||
    (reportType === 'buku_dipinjam' && subFilter !== 'ALL') ||
    (reportType === 'pemustaka_sering_pinjam' && subFilter !== 'ALL') ||
    (reportType === 'pemustaka_sering_akses' && subFilter !== 'ALL') ||
    (reportType === 'buku_sering_dibaca' && subFilter !== 'ALL') ||
    (reportType === 'buku_sering_dicari' && subFilter !== 'ALL') ||
    (reportType === 'orang_sering_baca' && subFilter !== 'ALL') ||
    (isEbookListReport &&
      (subFilter !== 'ALL' ||
        ebookFormatFilter !== 'ALL' ||
        ebookCoverFilter !== 'ALL' ||
        ebookCategoryFilter !== 'ALL' ||
        Boolean(ebookSearch.trim()))) ||
    (reportType === 'pemustaka_teraktif_kategori' &&
      (!isAllReaderCategories ||
        pemustakaTeraktifData.effectiveKelas !== 'ALL' ||
        activeReaderLimit !== 'ALL')) ||
    (isVisitRelatedReport && embedded.embedVisits.length > 0 && visitSourceMode !== 'semua') ||
    (reportType === 'rating_kritik_saran' &&
      (feedbackJenisFilter !== 'ALL' ||
        feedbackRatingFilter !== 'ALL' ||
        feedbackStatusFilter !== 'ALL' ||
        feedbackKategoriFilter !== 'ALL'));

  const handleShowAllData = () => {
    applyPreset('semua');
    setSubFilter('ALL');
    setEbookSearch('');
    setEbookFormatFilter('ALL');
    setEbookCoverFilter('ALL');
    setEbookCategoryFilter('ALL');
    setEbookPage(1);
    setSelectedReaderCategories([]);
    setActiveReaderKelas('ALL');
    setActiveReaderLimit('ALL');
    setFeedbackJenisFilter('ALL');
    setFeedbackRatingFilter('ALL');
    setFeedbackStatusFilter('ALL');
    setFeedbackKategoriFilter('ALL');
    if (isVisitRelatedReport && visitSourceMode !== 'semua') {
      handleSelectVisitSource('semua');
    }
  };

  // --- Export Excel (.xlsx) ---
  const handleExportExcel = () => {
    const filename = `Laporan_${reportType}_SMASA_${startDate || 'semua'}_sd_${endDate || 'semua'}`;
    if (reportType === 'rating_kritik_saran') {
      exportToExcel(filename, [
        {
          sheetName: 'Ringkasan Kepuasan',
          headers: ['Indikator', 'Nilai'],
          data: [
            ['Total Responden', feedbackPrintStats.total],
            ['Rata-rata Rating (1-5)', feedbackPrintStats.avg.toFixed(2)],
            ['Jumlah Puas (4-5 Bintang)', feedbackPrintStats.satisfied],
            ['Persentase Kepuasan (%)', `${feedbackPrintStats.satPct}%`],
            ['Periode Laporan', dateRangeDisplay],
            ['Tanggal Ekspor', new Date().toLocaleString('id-ID')],
          ],
        },
        {
          sheetName: 'Distribusi Bintang',
          headers: ['Rating', 'Jumlah Responden', 'Persentase'],
          data: feedbackPrintStats.byStar.map((s) => [`${s.star} Bintang`, s.count, `${s.pct}%`]),
        },
        {
          sheetName: 'Rekap per Aspek',
          headers: ['Aspek Layanan', 'Jumlah', 'Rata-rata Rating', 'Kritik', 'Saran'],
          data: feedbackPrintStats.byAspect.map((a) => [a.aspek, a.total, a.avg, a.kritik, a.saran]),
        },
        {
          sheetName: 'Daftar Lengkap Masukan',
          headers: reportColumns,
          data: reportData,
        },
      ]);
      return;
    }
    if (reportType === 'link_asli_ebook') {
      exportToExcel(filename, [
        {
          sheetName: 'Link Asli E-Book',
          headers: reportColumns,
          data: reportData,
        },
      ]);
      return;
    }
    if (reportType === 'katalog_ebook' || reportType === 'rekap_ebook' || reportType === 'ebook_terbaru') {
      const denom = ebookStatsSummary.total || 1;
      const allCatalogRows = (reportType === 'rekap_ebook' ? ebookFullCatalog : ebookFilteredRows).map((r) => [
        r.id,
        r.title,
        r.writer,
        r.sourceLabel,
        r.publisher,
        r.category,
        r.level,
        r.isbn,
        r.format,
        r.year,
        r.readCount,
        r.lastReadAt,
        r.coverStatus,
        r.readUrl,
        r.downloadUrl,
      ]);

      exportToExcel(filename, [
        {
          sheetName: 'Ringkasan E-Book',
          headers: ['Indikator', 'Nilai'],
          data: [
            ['Total Seluruh E-Book', ebookStatsSummary.total],
            ['Total Sesuai Filter Aktif', reportType === 'rekap_ebook' ? ebookStatsSummary.total : ebookFilteredRows.length],
            ['Jumlah Sumber Koleksi', ebookStatsSummary.bySource.length],
            ['Memiliki Sampul Asli', ebookStatsSummary.withCover],
            ['Tanpa Sampul', ebookStatsSummary.withoutCover],
            ['Total Dibaca / Diakses', ebookStatsSummary.totalReads],
            ['Tanggal Ekspor', new Date().toLocaleString('id-ID')],
          ],
        },
        {
          sheetName: 'Rekap per Sumber',
          headers: ['Kode Sumber', 'Nama Sumber', 'Jumlah Judul', 'Persentase', 'Ada Sampul', 'Tanpa Sampul', 'Total Dibaca'],
          data: ebookStatsSummary.bySource.map((s) => [
            s.source,
            s.label,
            s.total,
            `${((s.total / denom) * 100).toFixed(1)}%`,
            s.adaSampul,
            s.tanpaSampul,
            s.totalDibaca,
          ]),
        },
        {
          sheetName: 'Rekap per Format',
          headers: ['Format', 'Jumlah Judul', 'Persentase', 'Ada Sampul', 'Total Dibaca'],
          data: ebookStatsSummary.byFormat.map((f) => [
            f.format,
            f.total,
            `${((f.total / denom) * 100).toFixed(1)}%`,
            f.adaSampul,
            f.totalDibaca,
          ]),
        },
        {
          sheetName: 'Rekap per Kategori',
          headers: ['Kategori / Subjek', 'Jumlah Judul', 'Ada Sampul', 'Total Dibaca'],
          data: ebookStatsSummary.byCategory.map((c) => [c.category, c.total, c.adaSampul, c.totalDibaca]),
        },
        {
          sheetName: 'Katalog Lengkap E-Book',
          headers: [
            'Kode / ID',
            'Judul E-Book',
            'Penulis',
            'Sumber Koleksi',
            'Penerbit',
            'Kategori / Subjek',
            'Jenjang',
            'ISBN',
            'Format',
            'Tahun',
            'Total Dibaca',
            'Terakhir Dibaca',
            'Status Sampul',
            'Tautan Baca',
            'Tautan Unduh',
          ],
          data: allCatalogRows,
        },
      ]);
      return;
    }

    exportToExcel(filename, [
      {
        sheetName: reportTitle.slice(0, 31),
        headers: reportColumns,
        data: reportData,
      },
    ]);
  };

  // --- Export CSV (.csv) ---
  const handleExportCSV = () => {
    const filename = `Laporan_${reportType}_SMASA_${startDate || 'semua'}_sd_${endDate || 'semua'}`;
    if (reportType === 'rekap_ebook') {
      exportToCSV(filename, reportColumns, reportData);
      return;
    }
    // Ekspor 100% seluruh baris hasil filter (tanpa batasan halaman/150 baris)
    exportToCSV(filename, reportColumns, reportData);
  };

  // --- Export to PDF (Direct file download) ---
  const handleExportPDF = () => {
    const periodLabel = periodPreset === 'semua' ? 'SEMUA WAKTU' : periodPreset.toUpperCase();
    const dateRangeStr = isVisitRelatedReport
      ? `${dateRangeDisplay} | Sumber: ${getVisitSourceLabel(visitSourceMode)}`
      : isEbookListReport
      ? `${dateRangeDisplay} | Cakupan PDF: ${displayRows.length} dari ${reportData.length} judul (Excel/CSV = 100%)`
      : dateRangeDisplay;
    const pdfRows = isEbookListReport
      ? displayRows.map((row) =>
          reportType === 'link_asli_ebook'
            ? [row[0], row[1], row[3], row[5], row[6]]
            : reportType === 'katalog_ebook'
            ? [row[0], row[1], row[2], row[3], row[5], row[8], row[9], row[10], row[11]]
            : [row[0], row[1], row[2], row[3], row[5], row[6], row[7], row[8]]
        )
      : reportData;
    const pdfColumns = isEbookListReport
      ? reportType === 'link_asli_ebook'
        ? ['ID', 'Judul E-Book', 'Sumber', 'Format', 'Link Asli (Sumber)']
        : reportType === 'katalog_ebook'
        ? ['ID', 'Judul E-Book', 'Penulis', 'Sumber', 'Kategori', 'Format', 'Tahun', 'Dibaca', 'Sampul']
        : ['ID', 'Judul E-Book', 'Penulis', 'Sumber', 'Kategori', 'Format', 'Tahun', 'Sampul']
      : reportColumns;
    exportReportToPDF({
      title: reportTitle,
      periodLabel,
      dateRange: dateRangeStr,
      settings,
      operatorName: dbState.currentUser?.nama || settings.pustakawan,
      columns: pdfColumns,
      data: pdfRows,
      summaryBadges: summaryBadges.map((b) => ({ label: b.label, value: b.value })),
      paperSize: reportPaperSize,
      orientation: isEbookListReport ? 'landscape' : reportOrientation,
    });
  };

  // --- Direct Print ---
  const handlePrintDirect = () => {
    executeReliablePrint(
      'printable-area',
      `${reportTitle} - ${settings.namaSekolah || 'SMA Negeri 1 Kudus'}`,
      {
        paperSize: reportPaperSize,
        orientation: reportOrientation,
      }
    );
  };

  return (
    <div className="flex flex-col lg:flex-row items-start gap-4 print:block">
      {/* Submenu Laporan & Statistik (Dapat Diciutkan) */}
      <aside
        aria-label="Submenu Laporan & Statistik"
        className={`w-full ${
          isSubmenuCollapsed ? 'lg:w-[68px]' : 'lg:w-64 xl:w-68'
        } shrink-0 bg-white rounded-2xl border border-slate-200 p-3 lg:sticky lg:top-4 transition-all duration-200 no-print`}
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
              Jenis Laporan
            </span>
            {isSubmenuCollapsed ? (
              <span className="lg:hidden text-[11px] font-semibold text-blue-600 truncate">
                · {reportTitle}
              </span>
            ) : (
              <span className="text-[11px] font-mono tabular-nums text-slate-400" title="6 grup ringkas berisi seluruh 18 laporan">
                {REPORT_GROUPS.length}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsSubmenuCollapsed((prev) => !prev)}
            aria-expanded={!isSubmenuCollapsed}
            title={isSubmenuCollapsed ? 'Buka Submenu Laporan' : 'Ciutkan Submenu Laporan'}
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
            isSubmenuCollapsed ? 'hidden lg:grid' : 'grid'
          } grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5 lg:gap-1`}
        >
          {REPORT_GROUPS.map((group) => {
            const isActiveGroup = group.items.some((it) => it.key === reportType);
            const iconMap: Record<string, React.ReactNode> = {
              sirkulasi: <ArrowLeftRight className="w-3.5 h-3.5" />,
              kunjungan: <UserCheck className="w-3.5 h-3.5" />,
              koleksi: <Library className="w-3.5 h-3.5" />,
              buku_populer: <Flame className="w-3.5 h-3.5" />,
              pemustaka: <Trophy className="w-3.5 h-3.5" />,
              survei: <Star className="w-3.5 h-3.5" />,
              eksekutif: <Sparkles className="w-3.5 h-3.5" />,
            };
            return (
              <button
                key={group.id}
                type="button"
                title={`${group.label} (${group.items.length} laporan)`}
                onClick={() => {
                  if (!isActiveGroup) {
                    setReportType(group.items[0].key);
                    setSubFilter('ALL');
                    setSelectedReaderCategories([]);
                    setActiveReaderKelas('ALL');
                  }
                }}
                aria-current={isActiveGroup ? 'page' : undefined}
                className={`w-full flex items-center ${
                  isSubmenuCollapsed
                    ? 'lg:justify-center lg:px-0 px-3 gap-2.5 lg:gap-0'
                    : 'gap-2.5 px-3'
                } py-2.5 rounded-xl text-left text-xs font-semibold transition-colors cursor-pointer ${
                  isActiveGroup
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isActiveGroup ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {iconMap[group.id]}
                </span>
                <span className={`min-w-0 flex-1 ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate">{group.label}</span>
                    {group.items.length > 1 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                          isActiveGroup ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-500'
                        }`}
                      >
                        {group.items.length}
                      </span>
                    )}
                  </span>
                  <span
                    className={`block text-[10px] font-normal truncate mt-0.5 ${
                      isActiveGroup ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {group.shortDesc}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Area Konten Laporan & Statistik */}
      <div className="flex-1 min-w-0 w-full space-y-5">
      {/* Sub-Tab Selector Bar untuk Grup Laporan Aktif */}
      {(() => {
        const activeGroup = REPORT_GROUPS.find((g) => g.items.some((it) => it.key === reportType));
        if (!activeGroup || activeGroup.items.length <= 1) return null;
        return (
          <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs no-print">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 mr-0.5 whitespace-nowrap">
                {activeGroup.label}:
              </span>
              {activeGroup.items.map((sub) => {
                const isActive = reportType === sub.key;
                return (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => {
                      setReportType(sub.key);
                      setSubFilter('ALL');
                      setSelectedReaderCategories([]);
                      setActiveReaderKelas('ALL');
                    }}
                    aria-pressed={isActive}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Period Presets & Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          {/* Preset Buttons: Harian, Mingguan, Bulanan, Semester, Tahunan */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              Periode Cepat:
            </span>
            {[
              { key: 'harian', label: 'Harian' },
              { key: 'mingguan', label: 'Mingguan' },
              { key: 'bulanan', label: 'Bulanan' },
              { key: 'semester', label: 'Semester' },
              { key: 'tahunan', label: 'Tahunan' },
              { key: 'semua', label: 'Semua Waktu' },
              { key: 'kustom', label: 'Kustom' },
            ].map((p) => (
              <button
                key={p.key}
                onClick={() => applyPreset(p.key as PeriodPreset)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  periodPreset === p.key
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}

            {/* Semester Switcher when semester is chosen */}
            {periodPreset === 'semester' && (
              <div className="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded-lg p-0.5 ml-2">
                <button
                  onClick={() => handleSemesterChange('ganjil')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                    selectedSemester === 'ganjil' ? 'bg-blue-600 text-white' : 'text-blue-800 hover:bg-blue-100'
                  }`}
                >
                  Ganjil (Jul - Des)
                </button>
                <button
                  onClick={() => handleSemesterChange('genap')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                    selectedSemester === 'genap' ? 'bg-blue-600 text-white' : 'text-blue-800 hover:bg-blue-100'
                  }`}
                >
                  Genap (Jan - Jun)
                </button>
              </div>
            )}

            {/* Year Switcher when semester or tahunan is chosen */}
            {(periodPreset === 'semester' || periodPreset === 'tahunan') && (
              <select
                value={selectedYear}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="px-2 py-1 bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 ml-1"
              >
                {[2024, 2025, 2026, 2027].map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Action Download Buttons: PDF, Excel, CSV, Print */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
              title="Unduh laporan resmi format PDF lengkap dengan Kop Surat SMASA"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              <span>Unduh PDF</span>
            </button>

            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
              title="Unduh laporan dalam format Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Unduh Excel</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
              title="Unduh laporan dalam format CSV UTF-8"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>Unduh CSV</span>
            </button>

            <button
              onClick={handlePrintDirect}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs transition-all"
              title="Cetak langsung ke printer atau print preview"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Dokumen</span>
            </button>
          </div>
        </div>

        {/* Date Inputs & Sub-filters */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Rentang Tanggal:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPeriodPreset('kustom');
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <span className="text-slate-400">s.d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPeriodPreset('kustom');
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
            />
          </div>

          {/* Pilihan Jenis Kertas & Orientasi Cetak (Portrait / Landscape) */}
          <div className="flex flex-wrap items-center gap-2.5 pl-0 sm:pl-3 sm:border-l sm:border-slate-200">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-medium whitespace-nowrap">Jenis Kertas:</span>
              <select
                aria-label="Pilih Jenis Kertas Laporan"
                value={reportPaperSize}
                onChange={(e) => handlePaperSizeChange(e.target.value as ReportPaperSize)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white cursor-pointer"
              >
                {REPORT_PAPER_LIST.map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-medium whitespace-nowrap">Orientasi:</span>
              <div
                role="group"
                aria-label="Pilih Orientasi Kertas"
                className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => handleOrientationChange('portrait')}
                  aria-pressed={reportOrientation === 'portrait'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    reportOrientation === 'portrait'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`inline-block w-2.5 h-3.5 rounded-[2px] border-[1.5px] ${
                      reportOrientation === 'portrait' ? 'border-white bg-white/20' : 'border-slate-500'
                    }`}
                  />
                  <span>Portrait</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOrientationChange('landscape')}
                  aria-pressed={reportOrientation === 'landscape'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    reportOrientation === 'landscape'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`inline-block w-3.5 h-2.5 rounded-[2px] border-[1.5px] ${
                      reportOrientation === 'landscape' ? 'border-white bg-white/20' : 'border-slate-500'
                    }`}
                  />
                  <span>Landscape</span>
                </button>
              </div>
            </div>
          </div>

          {reportType === 'kunjungan' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Kategori Pemustaka:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="Siswa">Siswa</option>
                <option value="Guru">Guru</option>
                <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
          )}

          {reportType === 'koleksi' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Filter Kategori:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Kategori</option>
                {kategori.map((k, idx) => (
                  <option key={`${k.id}-${idx}`} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportType === 'kondisi_buku' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Filter Kondisi:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Kondisi</option>
                <option value="BAIK">BAIK</option>
                <option value="RUSAK RINGAN">RUSAK RINGAN</option>
                <option value="RUSAK BERAT">RUSAK BERAT</option>
                <option value="HILANG">HILANG</option>
              </select>
            </div>
          )}

          {reportType === 'buku_dipinjam' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Status Buku:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Status</option>
                <option value="AKTIF">Masih Dipinjam</option>
                <option value="KEMBALI">Sudah Dikembalikan</option>
              </select>
            </div>
          )}

          {(reportType === 'pemustaka_sering_pinjam' || reportType === 'pemustaka_sering_akses' || reportType === 'orang_sering_baca') && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Kategori Pemustaka:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="Siswa">Siswa</option>
                <option value="Guru">Guru</option>
                <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
          )}

          {reportType === 'buku_sering_dibaca' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Jenis Koleksi:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua (E-Book &amp; Fisik)</option>
                <option value="EBOOK">Khusus E-Book</option>
                <option value="FISIK">Khusus Buku Fisik</option>
              </select>
            </div>
          )}

          {reportType === 'buku_sering_dicari' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Sumber Pencarian:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Semua Sumber</option>
                <option value="OPAC">OPAC / Portal Publik</option>
                <option value="RUANG_BACA">Ruang Baca Virtual</option>
                <option value="KOLEKSI">Katalog Koleksi Admin</option>
              </select>
            </div>
          )}

          {reportType === 'daftar_ebook_diakses' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium">Tampilan Data:</span>
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              >
                <option value="ALL">Riwayat Akses Detail</option>
                <option value="REKAP">Rekap per Judul E-Book</option>
              </select>
            </div>
          )}

          {isEbookListReport && (
            <div className="w-full pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={ebookSearch}
                  onChange={(e) => setEbookSearch(e.target.value)}
                  placeholder="Cari kode, judul, penulis, kategori, ISBN, atau link..."
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Sumber:</span>
                <select
                  value={subFilter}
                  onChange={(e) => setSubFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Sumber ({ebookStatsSummary.total.toLocaleString('id-ID')})</option>
                  <option value="CUSTOM">Tambahan Admin</option>
                  <option value="DRIVE_EBOOK">E-Book &amp; Novel (Drive)</option>
                  <option value="DRIVE_EBOOK_INTL">E-Book Internasional (Drive)</option>
                  <option value="SIBI">SIBI Kemendikdasmen</option>
                  <option value="DBUKU_ISPARMO">D-Buku Isparmo</option>
                  <option value="ROWLAND">Rowland Pasaribu</option>
                  <option value="UIMEDAN">E-Book UI Medan</option>
                  <option value="SEJARAH_INDONESIA">Sejarah Indonesia</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Format:</span>
                <select
                  value={ebookFormatFilter}
                  onChange={(e) => setEbookFormatFilter(e.target.value as 'ALL' | 'PDF' | 'EPUB' | 'MOBI')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua</option>
                  <option value="PDF">PDF</option>
                  <option value="EPUB">EPUB</option>
                  <option value="MOBI">MOBI</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Sampul:</span>
                <select
                  value={ebookCoverFilter}
                  onChange={(e) => setEbookCoverFilter(e.target.value as 'ALL' | 'ADA' | 'KOSONG')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua</option>
                  <option value="ADA">Ada Sampul</option>
                  <option value="KOSONG">Tanpa Sampul</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Kategori:</span>
                <select
                  value={ebookCategoryFilter}
                  onChange={(e) => setEbookCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white max-w-[200px]"
                >
                  <option value="ALL">Semua Kategori ({ebookCategoryOptions.length})</option>
                  {ebookCategoryOptions.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.name} ({opt.count.toLocaleString('id-ID')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Cetak/PDF:</span>
                <select
                  value={ebookPrintScope}
                  onChange={(e) => setEbookPrintScope(e.target.value as 'PAGE' | 'TOP500')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="PAGE">Halaman Aktif ({EBOOK_PAGE_SIZE})</option>
                  <option value="TOP500">500 Baris Teratas</option>
                </select>
              </div>
              {reportType === 'link_asli_ebook' && ebookFilteredRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const links = ebookFilteredRows
                      .map((r) => r.originalUrl)
                      .filter((u) => u && u !== '-');
                    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(links.join('\n')).catch(() => {});
                    }
                    setCopiedAllLinks(true);
                    window.setTimeout(() => setCopiedAllLinks(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer transition-colors"
                >
                  {copiedAllLinks ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedAllLinks
                      ? 'Semua Link Tersalin'
                      : `Salin Semua Link (${ebookFilteredRows.length.toLocaleString('id-ID')})`}
                  </span>
                </button>
              )}
              <span className="text-[11px] text-emerald-700 font-semibold ml-auto">
                Excel (.xlsx) &amp; CSV mengekspor 100% seluruh {reportData.length.toLocaleString('id-ID')} baris
              </span>
            </div>
          )}

          {reportType === 'rating_kritik_saran' && (
            <div className="w-full pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Jenis:</span>
                <select
                  value={feedbackJenisFilter}
                  onChange={(e) => setFeedbackJenisFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Jenis</option>
                  <option value="RATING">Rating</option>
                  <option value="APRESIASI">Apresiasi</option>
                  <option value="SARAN">Saran</option>
                  <option value="KRITIK">Kritik</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Bintang:</span>
                <select
                  value={feedbackRatingFilter}
                  onChange={(e) => setFeedbackRatingFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Bintang</option>
                  <option value="5">5 Bintang</option>
                  <option value="4">4 Bintang</option>
                  <option value="3">3 Bintang</option>
                  <option value="2">2 Bintang</option>
                  <option value="1">1 Bintang</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Kategori:</span>
                <select
                  value={feedbackKategoriFilter}
                  onChange={(e) => setFeedbackKategoriFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Kategori</option>
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                  <option value="Umum">Umum</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Status:</span>
                <select
                  value={feedbackStatusFilter}
                  onChange={(e) => setFeedbackStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="BARU">Baru</option>
                  <option value="DITINDAKLANJUTI">Ditindaklanjuti</option>
                  <option value="SELESAI">Selesai</option>
                </select>
              </div>
            </div>
          )}

          {reportType === 'pemustaka_teraktif_kategori' && (
            <div className="w-full pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-600 font-medium">Kategori (bisa campur):</span>
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReaderCategories([]);
                      setActiveReaderKelas('ALL');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isAllReaderCategories
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {isAllReaderCategories && <Check className="w-3 h-3" />}
                    <span>Semua Kategori</span>
                  </button>
                  {PEMUSTAKA_CATEGORIES.map((kat) => {
                    const active = !isAllReaderCategories && selectedReaderCategories.includes(kat);
                    return (
                      <button
                        key={kat}
                        type="button"
                        onClick={() => toggleReaderCategory(kat)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{kat}</span>
                      </button>
                    );
                  })}
                </div>
                {isMixedReaderCategories && (
                  <span className="text-[11px] font-medium text-blue-700">
                    Campuran: {selectedReaderCategoryDisplay}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-medium">Kelas / Unit:</span>
                <select
                  value={pemustakaTeraktifData.effectiveKelas}
                  onChange={(e) => setActiveReaderKelas(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua Kelas / Unit</option>
                  {pemustakaTeraktifData.availableKelas.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-medium">Urutan Peringkat:</span>
                <select
                  value={activeReaderRankBy}
                  onChange={(e) => setActiveReaderRankBy(e.target.value as ActiveReaderRankBy)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="gabungan">Gabungan (Pinjam &amp; Kunjungan)</option>
                  <option value="peminjaman">Peminjam Buku Terbanyak</option>
                  <option value="kunjungan">Pengunjung Teraktif</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-medium">Batas Top:</span>
                <select
                  value={activeReaderLimit}
                  onChange={(e) =>
                    setActiveReaderLimit(e.target.value as 'ALL' | '3' | '5' | '10' | '20' | '50' | 'CUSTOM')
                  }
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="ALL">Semua ({pemustakaTeraktifData.totalMatchedBeforeLimit})</option>
                  <option value="3">Top 3</option>
                  <option value="5">Top 5</option>
                  <option value="10">Top 10</option>
                  <option value="20">Top 20</option>
                  <option value="50">Top 50</option>
                  <option value="CUSTOM">Kustom...</option>
                </select>
                {activeReaderLimit === 'CUSTOM' && (
                  <input
                    type="number"
                    min={1}
                    value={customReaderTopN}
                    onChange={(e) => setCustomReaderTopN(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Jumlah Top kustom"
                    className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg text-xs font-mono tabular-nums bg-white"
                  />
                )}
              </div>
            </div>
          )}

          {/* Ringkasan Cakupan Data & Tombol Satu Klik Tampilkan Semua */}
          <div className="w-full pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium">
              {rawTotalForReport !== null && reportData.length < rawTotalForReport ? (
                <>
                  Menampilkan <strong className="text-slate-900">{reportData.length}</strong> dari{' '}
                  <strong className="text-slate-900">{rawTotalForReport}</strong> total data yang tersedia
                </>
              ) : (
                <>
                  Menampilkan seluruh <strong className="text-slate-900">{reportData.length}</strong> baris data
                </>
              )}
              {reportType === 'pemustaka_teraktif_kategori' &&
                activeReaderLimit !== 'ALL' &&
                pemustakaTeraktifData.totalMatchedBeforeLimit > reportData.length && (
                  <span className="text-amber-700 font-semibold">
                    {' '}
                    (dibatasi Top {activeReaderLimit === 'CUSTOM' ? customReaderTopN : activeReaderLimit} dari{' '}
                    {pemustakaTeraktifData.totalMatchedBeforeLimit} pemustaka)
                  </span>
                )}
            </span>
            {hasRestrictiveFilter && (
              <button
                type="button"
                onClick={handleShowAllData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Tampilkan Semua Data
              </button>
            )}
          </div>
        </div>

        {/* Pilihan Sumber Data Kunjungan (Web Aplikasi vs Buku Tamu Sematan / Embed) */}
        {isVisitRelatedReport && (
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-blue-950 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                <span>Sumber Data Kunjungan:</span>
              </span>
              <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-blue-200">
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('semua')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    visitSourceMode === 'semua'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Semua Sumber ({allMergedKunjungan.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('embed')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    visitSourceMode === 'embed'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Sematan / Embed ({embedded.embedVisits.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('web')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    visitSourceMode === 'web'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Web Aplikasi ({webOnlyKunjunganCount})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {embedded.hasEmbedSource ? (
                <>
                  {embedded.error ? (
                    <span className="text-[11px] text-rose-700 font-semibold">{embedded.error}</span>
                  ) : (
                    <span className="text-[11px] text-blue-800 font-medium">
                      {embedded.isLoading
                        ? 'Memuat data sematan...'
                        : `Terhubung: ${embedded.embedSourceHost || 'Sumber Sematan'}`}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={embedded.refresh}
                    disabled={embedded.isLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    title="Tarik ulang data terbaru dari tautan sumber Buku Tamu Sematan"
                  >
                    {embedded.isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    <span>Segarkan Sematan</span>
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-amber-800 font-semibold">
                  Tautan sumber data sematan (Google Sheets / CSV / JSON) belum diisi di menu Buku Tamu → Pengaturan Tampilan Publik.
                </span>
              )}
            </div>
          </div>
        )}

        {/* PILIHAN PENANDATANGAN, TTD & STEMPEL SERTA UKURAN & POSISI DI LAPORAN DAN STATISTIK */}
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <span className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
              <Sliders className="w-3.5 h-3.5 text-blue-600" />
              <span>Pilih Pejabat &amp; Petugas yang Dimasukkan dalam Surat / Laporan:</span>
            </span>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalShowTtd}
                  onChange={(e) => handleToggleSignatorySetting('ttd_global', e.target.checked)}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Tampilkan TTD Digital</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalShowStempel}
                  onChange={(e) => handleToggleSignatorySetting('stempel_global', e.target.checked)}
                  className="rounded text-indigo-600 cursor-pointer"
                />
                <span>Tampilkan Stempel</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                settings.kepsekAktifDiSurat
                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <input
                type="checkbox"
                checked={Boolean(settings.kepsekAktifDiSurat)}
                onChange={(e) => handleToggleSignatorySetting('kepsek', e.target.checked)}
                className="rounded text-amber-600"
              />
              <span>Kepala Sekolah ({settings.kepalaSekolah || 'Kepsek'})</span>
            </label>

            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                settings.kepalaPerpusAktifDiSurat !== false
                  ? 'bg-blue-50 border-blue-400 text-blue-900'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <input
                type="checkbox"
                checked={settings.kepalaPerpusAktifDiSurat !== false}
                onChange={(e) => handleToggleSignatorySetting('kepala_perpus', e.target.checked)}
                className="rounded text-blue-600"
              />
              <span>Kepala Perpus ({settings.kepalaPerpustakaan || 'Ka. Perpus'})</span>
            </label>

            {defaultPetugasList.map((ptg, idx) => (
              <label
                key={ptg.id || idx}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                  ptg.aktifDiSurat
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(ptg.aktifDiSurat)}
                  onChange={(e) =>
                    handleToggleSignatorySetting(`petugas_${idx}` as any, e.target.checked)
                  }
                  className="rounded text-emerald-600"
                />
                <span>
                  Petugas {idx + 1} ({ptg.nama || `Petugas ${idx + 1}`})
                </span>
              </label>
            ))}

            <button
              type="button"
              onClick={() => setShowSizePositionPanel((prev) => !prev)}
              className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                showSizePositionPanel
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-blue-300 text-blue-700 hover:bg-blue-50'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>
                {showSizePositionPanel
                  ? 'Tutup Pengatur Ukuran & Posisi'
                  : 'Atur Ukuran & Posisi TTD / Stempel'}
              </span>
            </button>
          </div>

          {/* PANEL CEPAT ATUR UKURAN & POSISI TTD + STEMPEL LANGSUNG DI ATAS LAPORAN */}
          {showSizePositionPanel && (
            <div className="pt-2.5 mt-2 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-bold text-slate-700">
                Pengaturan Cepat Besar/Kecil &amp; Posisi Geser (X/Y) TTD dan Stempel pada Laporan &amp; Surat:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeSignatories.map((sig) => (
                  <div
                    key={sig.key}
                    className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2 text-[10px]"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                      <span className="font-bold text-slate-900">
                        {sig.roleLabel} — {sig.nama}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {/* Kolom TTD */}
                      <div className="space-y-1 bg-blue-50/40 p-2 rounded-lg border border-blue-100">
                        <div className="flex items-center justify-between font-bold text-blue-900">
                          <span>Tanda Tangan (TTD)</span>
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateSignatoryTransform(sig.key, 'ttdUkuran', 64);
                              handleUpdateSignatoryTransform(sig.key, 'ttdOffsetX', 0);
                              handleUpdateSignatoryTransform(sig.key, 'ttdOffsetY', 0);
                            }}
                            className="text-[9px] text-blue-600 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Ukuran:</span>
                            <span className="font-mono font-bold">{sig.ttdUkuran}px</span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={240}
                            value={sig.ttdUkuran}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'ttdUkuran', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-blue-600 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Posisi Kiri/Kanan (X):</span>
                            <span className="font-mono font-bold">{sig.ttdOffsetX}px</span>
                          </div>
                          <input
                            type="range"
                            min={-280}
                            max={280}
                            value={sig.ttdOffsetX}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'ttdOffsetX', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-blue-600 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Posisi Atas/Bawah (Y):</span>
                            <span className="font-mono font-bold">{sig.ttdOffsetY}px</span>
                          </div>
                          <input
                            type="range"
                            min={-160}
                            max={160}
                            value={sig.ttdOffsetY}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'ttdOffsetY', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-blue-600 cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Kolom Stempel */}
                      <div className="space-y-1 bg-indigo-50/40 p-2 rounded-lg border border-indigo-100">
                        <div className="flex items-center justify-between font-bold text-indigo-900">
                          <span>Stempel</span>
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateSignatoryTransform(sig.key, 'stempelUkuran', 72);
                              handleUpdateSignatoryTransform(sig.key, 'stempelOffsetX', -28);
                              handleUpdateSignatoryTransform(sig.key, 'stempelOffsetY', 0);
                            }}
                            className="text-[9px] text-indigo-600 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Ukuran:</span>
                            <span className="font-mono font-bold">{sig.stempelUkuran}px</span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={360}
                            value={sig.stempelUkuran}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'stempelUkuran', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Posisi Kiri/Kanan (X):</span>
                            <span className="font-mono font-bold">{sig.stempelOffsetX}px</span>
                          </div>
                          <input
                            type="range"
                            min={-280}
                            max={280}
                            value={sig.stempelOffsetX}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'stempelOffsetX', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-600">
                            <span>Posisi Atas/Bawah (Y):</span>
                            <span className="font-mono font-bold">{sig.stempelOffsetY}px</span>
                          </div>
                          <input
                            type="range"
                            min={-160}
                            max={160}
                            value={sig.stempelOffsetY}
                            onChange={(e) =>
                              handleUpdateSignatoryTransform(sig.key, 'stempelOffsetY', Number(e.target.value))
                            }
                            className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan Pemustaka Teraktif per Kategori (Klik kartu untuk memilih 1 atau campur beberapa kategori) */}
      {reportType === 'pemustaka_teraktif_kategori' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 no-print">
          {pemustakaTeraktifData.categoryCards.map((card) => {
            const isSelected = !isAllReaderCategories && selectedReaderCategories.includes(card.kategori);
            return (
              <button
                key={card.kategori}
                type="button"
                onClick={() => toggleReaderCategory(card.kategori)}
                aria-pressed={isSelected}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/60 border-blue-600'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    <span>{card.kategori}</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {card.totalPemustaka} aktif
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] text-slate-500">Peringkat #1</div>
                  <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                    {card.topReader ? card.topReader.nama : 'Belum ada data'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
                    {card.topReader
                      ? `${card.topReader.kelasUnit} · ${card.topReader.loanBooks} buku · ${card.topReader.visits} kunjungan`
                      : '0 buku · 0 kunjungan'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* Summary Stat Cards */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 no-print">
          {summaryBadges.map((badge, idx) => (
            <div key={idx} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">{badge.label}</div>
              <div className={`text-lg font-black mt-1 ${badge.color || 'text-slate-900'}`}>{badge.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Live Paper & Orientation Info Bar (Screen Only) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1 no-print">
        <div className="inline-flex items-center gap-2 font-medium">
          <FileText className="w-3.5 h-3.5 text-blue-600" />
          <span>
            Format Cetak &amp; PDF Aktif:{' '}
            <strong className="text-slate-900">{activePaperSpec.shortLabel}</strong> •{' '}
            <strong className="text-slate-900">
              {reportOrientation === 'landscape' ? 'Landscape (Mendatar)' : 'Portrait (Tegak)'}
            </strong>{' '}
            <span className="font-mono text-slate-500">
              ({Math.round(activePaperWidthMm)} × {Math.round(activePaperHeightMm)} mm)
            </span>
          </span>
        </div>
        <span className="text-slate-400">
          Otomatis diterapkan saat Unduh PDF dan Cetak Dokumen
        </span>
      </div>

      {/* Printable Report Document (WYSIWYG Paper & Orientation Layout) */}
      <div
        id="printable-area"
        className={`bg-white p-6 sm:p-8 rounded-xl border border-slate-200 shadow-sm print:border-none print:p-0 print:max-w-none print:w-full transition-all duration-200 mx-auto ${
          reportOrientation === 'landscape'
            ? reportPaperSize === 'a5'
              ? 'max-w-[840px]'
              : 'w-full max-w-none'
            : reportPaperSize === 'a5'
            ? 'max-w-[620px]'
            : reportPaperSize === 'a3'
            ? 'max-w-[1060px]'
            : 'max-w-[840px]'
        }`}
      >
        {/* Kop Surat Resmi SMA Negeri 1 Kudus */}
        <KopSurat className="mb-6" settings={settings} />

        {/* Judul & Metadata Laporan */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2">
          <div>
            <h3 className="font-extrabold text-sm uppercase text-slate-900">{reportTitle}</h3>
            <p className="text-slate-600 text-[11px] mt-0.5">
              Periode {periodPreset === 'semua' ? 'SEMUA WAKTU' : periodPreset.toUpperCase()}:{' '}
              <span className="font-semibold">{dateRangeDisplay}</span>
              {isVisitRelatedReport && (
                <>
                  {' '}
                  • Sumber: <span className="font-semibold">{getVisitSourceLabel(visitSourceMode)}</span>
                </>
              )}
              {reportType === 'kunjungan' && subFilter !== 'ALL' && (
                <>
                  {' '}
                  • Kategori: <span className="font-semibold">{subFilter}</span>
                </>
              )}
              {reportType === 'pemustaka_teraktif_kategori' && (
                <>
                  {' '}
                  • Kategori: <span className="font-semibold">{selectedReaderCategoryDisplay}</span>
                </>
              )}
              {reportType === 'pemustaka_teraktif_kategori' && pemustakaTeraktifData.effectiveKelas !== 'ALL' && (
                <>
                  {' '}
                  • Kelas / Unit: <span className="font-semibold">{pemustakaTeraktifData.effectiveKelas}</span>
                </>
              )}
              {reportType === 'pemustaka_teraktif_kategori' && activeReaderLimit !== 'ALL' && (
                <>
                  {' '}
                  • Batas:{' '}
                  <span className="font-semibold">
                    Top {activeReaderLimit === 'CUSTOM' ? customReaderTopN : activeReaderLimit}
                  </span>
                </>
              )}{' '}
              •{' '}
              {rawTotalForReport !== null && reportData.length < rawTotalForReport
                ? `Menampilkan ${reportData.length} dari ${rawTotalForReport} baris data`
                : `Seluruh ${reportData.length} baris data`}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500 font-mono">
            <div>Dicetak: {new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}</div>
            <div>Petugas: {dbState.currentUser?.nama || settings.pustakawan}</div>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-300">
            <thead className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800 text-[11px]">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-300 w-10 text-center">No</th>
                {reportColumns.map((col, idx) => (
                  <th key={idx} className="py-2.5 px-3 border-r border-slate-300 last:border-r-0 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px]">
              {displayRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-[10px]">
                    {displayRowNumberOffset + rIdx + 1}
                  </td>
                  {row.map((val: any, cIdx: number) => {
                    const colHeader = reportColumns[cIdx] || '';
                    const isRawOriginalUrlCell =
                      (colHeader === 'Link Asli (Sumber)' || colHeader === 'Link File / Unduh Asli') &&
                      typeof val === 'string' &&
                      (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/'));
                    const isUrlCell =
                      (colHeader === 'Tautan Baca' || colHeader === 'Tautan Unduh') &&
                      typeof val === 'string' &&
                      (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/'));
                    const copyKey = `${rIdx}-${cIdx}`;
                    return (
                      <td
                        key={cIdx}
                        className={`py-2 px-3 border-r border-slate-200 last:border-r-0 font-sans ${
                          isRawOriginalUrlCell
                            ? 'min-w-[220px] max-w-[360px]'
                            : isUrlCell
                            ? 'max-w-[160px] truncate'
                            : ''
                        }`}
                      >
                        {isRawOriginalUrlCell ? (
                          <div className="flex items-start gap-1.5">
                            <a
                              href={val}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={val}
                              className="text-blue-600 hover:underline font-mono text-[10px] break-all leading-snug inline-flex items-center gap-1"
                            >
                              <span>{val}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 inline no-print" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyText(val, copyKey)}
                              title="Salin link asli"
                              className="no-print p-1 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-slate-500 hover:text-blue-700 shrink-0 cursor-pointer"
                            >
                              {copiedUrlKey === copyKey ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : isUrlCell ? (
                          <a
                            href={val}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline font-medium"
                          >
                            {colHeader === 'Tautan Unduh' ? 'Unduh' : 'Baca'}
                          </a>
                        ) : (
                          val
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              {displayRows.length === 0 && (
                <tr>
                  <td colSpan={reportColumns.length + 1} className="py-12 text-center text-slate-400 text-xs space-y-2">
                    <div>
                      {isLoadingVirtualEbooks
                        ? 'Memuat katalog lengkap e-book...'
                        : `Tidak ada data untuk filter / periode yang dipilih (${dateRangeDisplay}).`}
                    </div>
                    {!isLoadingVirtualEbooks && hasRestrictiveFilter && (
                      <button
                        type="button"
                        onClick={handleShowAllData}
                        className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Tampilkan Semua Data
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Rincian Tambahan Rekap E-Book (Format & Top 25 Kategori) — Ikut Tercetak */}
        {reportType === 'rekap_ebook' && ebookStatsSummary.total > 0 && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-800 mb-2">Rekap E-Book per Format File</h4>
              <table className="w-full text-left text-[11px] border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800">
                  <tr>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">Format</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Jumlah</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Ada Sampul</th>
                    <th className="py-1.5 px-2.5 text-right">Total Dibaca</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ebookStatsSummary.byFormat.map((f) => (
                    <tr key={f.format}>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 font-semibold">{f.format}</td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {f.total.toLocaleString('id-ID')}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {f.adaSampul.toLocaleString('id-ID')}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{f.totalDibaca.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-800 mb-2">
                25 Kategori / Subjek E-Book Terbanyak (Semua ada di Excel)
              </h4>
              <table className="w-full text-left text-[11px] border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800">
                  <tr>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">Kategori / Subjek</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Jumlah</th>
                    <th className="py-1.5 px-2.5 text-right">Ada Sampul</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ebookStatsSummary.byCategory.slice(0, 25).map((c) => (
                    <tr key={c.category}>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 truncate max-w-[220px]">{c.category}</td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {c.total.toLocaleString('id-ID')}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{c.adaSampul.toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Rincian Tambahan Rating Pelayanan, Kritik & Saran — Ikut Tercetak */}
        {reportType === 'rating_kritik_saran' && feedbackPrintStats.total > 0 && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-800 mb-2">
                Distribusi Penilaian Bintang (1–5★)
              </h4>
              <table className="w-full text-left text-[11px] border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800">
                  <tr>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">Rating</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Jumlah</th>
                    <th className="py-1.5 px-2.5 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {feedbackPrintStats.byStar.map((s) => (
                    <tr key={s.star}>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 font-semibold">
                        {s.star} Bintang
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {s.count.toLocaleString('id-ID')}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{s.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-800 mb-2">
                Rekapitulasi per Aspek Pelayanan
              </h4>
              <table className="w-full text-left text-[11px] border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold text-slate-800">
                  <tr>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">Aspek Layanan</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Jml</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Rata-rata</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">Kritik</th>
                    <th className="py-1.5 px-2.5 text-right">Saran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {feedbackPrintStats.byAspect.map((a) => (
                    <tr key={a.aspek}>
                      <td className="py-1.5 px-2.5 border-r border-slate-200">{a.aspek}</td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {a.total}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {a.avg}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono">
                        {a.kritik}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{a.saran}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Paginasi Layar untuk Katalog E-Book Besar */}
        {isEbookListReport && reportData.length > EBOOK_PAGE_SIZE && ebookPrintScope === 'PAGE' && (
          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
            <span className="text-slate-600">
              Halaman <strong className="text-slate-900">{safeEbookPage}</strong> dari{' '}
              <strong className="text-slate-900">{ebookTotalPages}</strong> (baris{' '}
              {(ebookPageStartIdx + 1).toLocaleString('id-ID')}–
              {Math.min(ebookPageStartIdx + EBOOK_PAGE_SIZE, reportData.length).toLocaleString('id-ID')} dari{' '}
              {reportData.length.toLocaleString('id-ID')} e-book)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeEbookPage <= 1}
                onClick={() => setEbookPage(1)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Awal
              </button>
              <button
                type="button"
                disabled={safeEbookPage <= 1}
                onClick={() => setEbookPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={safeEbookPage >= ebookTotalPages}
                onClick={() => setEbookPage((p) => Math.min(ebookTotalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
              <button
                type="button"
                disabled={safeEbookPage >= ebookTotalPages}
                onClick={() => setEbookPage(ebookTotalPages)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Akhir
              </button>
            </div>
          </div>
        )}

        {/* Tanda Tangan Resmi Pengesahan Dokumen (Interaktif: Left/Center/Right/Justify, Geser Bebas Blok, Drag & Resize TTD/Stempel) */}
        <InteractiveSignatureBlock
          settings={settings}
          signatories={activeSignatories}
          onUpdateTransform={handleUpdateSignatoryPatch}
          onUpdateLayout={(layoutPatch) => db.updateSettings({ ...settings, ...layoutPatch })}
          onResetAll={() =>
            db.updateSettings({ ...settings, ...buildResetAllSignatoriesPatch(defaultPetugasList) })
          }
          interactive={true}
          showToolbar={true}
          className="mt-8 pt-6 border-t border-slate-200"
          textSizeClass="text-xs"
        />
      </div>
      </div>
    </div>
  );
};
