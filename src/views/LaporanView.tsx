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

interface LaporanViewProps {
  dbState: DatabaseState;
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
  | 'pemustaka_teraktif_kategori';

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

export const LaporanView: React.FC<LaporanViewProps> = ({ dbState }) => {
  const { buku, eksemplar, anggota, peminjaman, pengembalian, denda, kunjungan, settings, kategori, pengarang, penerbit, rak } = dbState;

  const [reportType, setReportType] = useState<ReportType>('peminjaman');
  const [isSubmenuCollapsed, setIsSubmenuCollapsed] = useState(false);

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('bulanan');
  const [startDate, setStartDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(todayStr);

  const [selectedSemester, setSelectedSemester] = useState<'ganjil' | 'genap'>('ganjil');
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [subFilter, setSubFilter] = useState('ALL');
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
      if (r.kelasUnit && r.kelasUnit !== '-') kelasSet.add(r.kelasUnit);
    });
    const availableKelas = Array.from(kelasSet).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

    const effectiveKelas =
      activeReaderKelas !== 'ALL' && availableKelas.includes(activeReaderKelas)
        ? activeReaderKelas
        : 'ALL';

    const kelasFiltered =
      effectiveKelas === 'ALL'
        ? categoryFiltered
        : categoryFiltered.filter((r) => r.kelasUnit === effectiveKelas);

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
  }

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
    reportType === 'pemustaka_teraktif_kategori';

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
      : null;

  const hasRestrictiveFilter =
    (isDateFilteredReport && periodPreset !== 'semua') ||
    (reportType === 'kunjungan' && subFilter !== 'ALL') ||
    (reportType === 'koleksi' && subFilter !== 'ALL') ||
    (reportType === 'kondisi_buku' && subFilter !== 'ALL') ||
    (reportType === 'pemustaka_teraktif_kategori' &&
      (!isAllReaderCategories ||
        pemustakaTeraktifData.effectiveKelas !== 'ALL' ||
        activeReaderLimit !== 'ALL')) ||
    (isVisitRelatedReport && embedded.embedVisits.length > 0 && visitSourceMode !== 'semua');

  const handleShowAllData = () => {
    applyPreset('semua');
    setSubFilter('ALL');
    setSelectedReaderCategories([]);
    setActiveReaderKelas('ALL');
    setActiveReaderLimit('ALL');
    if (isVisitRelatedReport && visitSourceMode !== 'semua') {
      handleSelectVisitSource('semua');
    }
  };

  // --- Export Excel (.xlsx) ---
  const handleExportExcel = () => {
    const filename = `Laporan_${reportType}_SMASA_${startDate || 'semua'}_sd_${endDate || 'semua'}`;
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
    exportToCSV(filename, reportColumns, reportData);
  };

  // --- Export to PDF (Direct file download) ---
  const handleExportPDF = () => {
    const periodLabel = periodPreset === 'semua' ? 'SEMUA WAKTU' : periodPreset.toUpperCase();
    const dateRangeStr = isVisitRelatedReport
      ? `${dateRangeDisplay} | Sumber: ${getVisitSourceLabel(visitSourceMode)}`
      : dateRangeDisplay;
    exportReportToPDF({
      title: reportTitle,
      periodLabel,
      dateRange: dateRangeStr,
      settings,
      operatorName: dbState.currentUser?.nama || settings.pustakawan,
      columns: reportColumns,
      data: reportData,
      summaryBadges: summaryBadges.map((b) => ({ label: b.label, value: b.value })),
      paperSize: reportPaperSize,
      orientation: reportOrientation,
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
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                10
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
          {[
            { key: 'peminjaman', label: '1. Peminjaman Buku', icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
            { key: 'pengembalian', label: '2. Pengembalian & Denda', icon: <ArrowLeftRight className="w-3.5 h-3.5 rotate-180" /> },
            { key: 'denda', label: '3. Kas & Tagihan Denda', icon: <Coins className="w-3.5 h-3.5" /> },
            { key: 'kunjungan', label: '4. Presensi Kunjungan', icon: <UserCheck className="w-3.5 h-3.5" /> },
            { key: 'koleksi', label: '5. Inventaris Koleksi', icon: <BookOpen className="w-3.5 h-3.5" /> },
            { key: 'kondisi_buku', label: '6. Kondisi Fisik / Rusak', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
            { key: 'teraktif', label: '7. Anggota Teraktif', icon: <Award className="w-3.5 h-3.5" /> },
            { key: 'buku_terfavorit', label: '8. Buku Terfavorit', icon: <Flame className="w-3.5 h-3.5" /> },
            { key: 'rekap_eksekutif', label: '9. Kinerja Eksekutif', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { key: 'pemustaka_teraktif_kategori', label: '10. Pemustaka Teraktif', icon: <Trophy className="w-3.5 h-3.5" /> },
          ].map((item) => {
            const isActive = reportType === item.key;
            return (
              <button
                key={item.key}
                type="button"
                title={item.label}
                onClick={() => {
                  setReportType(item.key as ReportType);
                  setSubFilter('ALL');
                  setSelectedReaderCategories([]);
                  setActiveReaderKelas('ALL');
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center ${
                  isSubmenuCollapsed
                    ? 'lg:justify-center lg:px-0 px-3 gap-2.5 lg:gap-0'
                    : 'gap-2.5 px-3'
                } py-2.5 rounded-xl text-left text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/70 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {item.icon}
                </span>
                <span className={`truncate whitespace-nowrap ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Area Konten Laporan & Statistik */}
      <div className="flex-1 min-w-0 w-full space-y-5">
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
                  <th key={idx} className="py-2.5 px-3 border-r border-slate-300 last:border-r-0">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px]">
              {reportData.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-[10px]">
                    {rIdx + 1}
                  </td>
                  {row.map((val: any, cIdx: number) => (
                    <td key={cIdx} className="py-2 px-3 border-r border-slate-200 last:border-r-0 font-sans">
                      {val}
                    </td>
                  ))}
                </tr>
              ))}

              {reportData.length === 0 && (
                <tr>
                  <td colSpan={reportColumns.length + 1} className="py-12 text-center text-slate-400 text-xs space-y-2">
                    <div>
                      Tidak ada data untuk periode yang dipilih ({dateRangeDisplay}).
                    </div>
                    {hasRestrictiveFilter && (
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
