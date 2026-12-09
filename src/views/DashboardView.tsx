import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Copy,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  UserCheck,
  ArrowLeftRight,
  TrendingUp,
  Search,
  Printer,
  BookMarked,
  Award,
  MessageSquarePlus,
  Check,
  X,
  BarChart3,
  Calendar,
  MessageCircle,
  ArrowRight,
  Layers,
  Palette,
  Kanban,
  BookmarkCheck,
  Settings as SettingsIcon,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  ComposedChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { DatabaseState, db } from '../services/db';
import { NavItemKey } from '../components/Sidebar';
import { StatusRequestBuku } from '../types';
import { voiceNotifier } from '../utils/voiceNotifier';
import { resolveBookKategoriName } from '../utils/kategoriHelper';
import {
  DASHBOARD_THEMES,
  DashboardThemeId,
  DashboardThemePreset,
} from '../utils/dashboardTheme';

interface DashboardViewProps {
  dbState: DatabaseState;
  onNavigate: (tab: NavItemKey) => void;
  theme?: DashboardThemePreset;
  onChangeTheme?: (id: DashboardThemeId) => void;
}

const INDONESIAN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const INDONESIAN_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  dbState,
  onNavigate,
  theme = DASHBOARD_THEMES[0],
  onChangeTheme,
}) => {
  const {
    buku,
    eksemplar,
    anggota,
    peminjaman,
    pengembalian,
    denda,
    kunjungan,
    requestBuku = [],
    reservasiBuku = [],
    settings,
    kategori,
  } = dbState;

  const role = dbState.currentUser?.role || 'PETUGAS';
  const currentUser = dbState.currentUser;
  const isDark = theme.isDark;

  const pendingRequests = useMemo(
    () => requestBuku.filter((r) => r.status === 'MENUNGGU'),
    [requestBuku]
  );

  const approvedRequests = useMemo(
    () =>
      requestBuku.filter(
        (r) => r.status === 'DISETUJUI' || r.status === 'DALAM_PENGADAAN'
      ),
    [requestBuku]
  );

  const activeReservations = useMemo(
    () =>
      reservasiBuku.filter(
        (r) =>
          r.status === 'MENUNGGU' ||
          r.status === 'MENUNGGU_ANTREAN' ||
          r.status === 'SIAP_DIAMBIL'
      ),
    [reservasiBuku]
  );

  const handleQuickStatusRequest = (
    id: string,
    judul: string,
    pengusul: string,
    status: StatusRequestBuku
  ) => {
    const defaultNote =
      status === 'DISETUJUI'
        ? 'Usulan buku disetujui untuk pengadaan koleksi perpustakaan.'
        : status === 'TERSEDIA'
        ? 'Buku telah tersedia di rak perpustakaan dan siap dipinjam.'
        : 'Usulan belum dapat dipenuhi pada periode pengadaan saat ini.';
    db.updateBookRequestStatus(id, status, defaultNote);
    voiceNotifier.notify({
      type: 'success',
      title: `Request Buku ${status}`,
      message: `Usulan "${judul}" dari ${pengusul} diperbarui menjadi ${status}.`,
      voiceText: `Status usulan buku ${judul} diperbarui menjadi ${status.toLowerCase()}.`,
    });
  };

  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  const greetingText = useMemo(() => {
    const hour = now.getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }, [todayStr]);

  const displayName = useMemo(() => {
    if (role === 'PIMPINAN') return settings.kepalaSekolah || currentUser?.nama || 'Kepala Sekolah';
    if (role === 'PETUGAS') return settings.pustakawan || currentUser?.nama || 'Pustakawan';
    return currentUser?.nama || 'Administrator';
  }, [role, settings.kepalaSekolah, settings.pustakawan, currentUser?.nama]);

  const formattedDateRange = useMemo(() => {
    const d = new Date();
    const day = d.getDate();
    const month = INDONESIAN_MONTHS[d.getMonth()];
    const year = d.getFullYear();
    const dayName = INDONESIAN_DAYS_SHORT[d.getDay()];
    return `${dayName}, ${day} ${month} ${year}`;
  }, [todayStr]);

  const formatWaNumber = (rawPhone?: string): string => {
    const digits = (rawPhone || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.slice(1);
    if (digits.startsWith('8')) return '62' + digits;
    return digits;
  };

  const getDaysUntilDue = (dueDateStr: string): number => {
    const todayMidnight = new Date(`${todayStr}T00:00:00`);
    const dueMidnight = new Date(`${dueDateStr}T00:00:00`);
    const diffMs = dueMidnight.getTime() - todayMidnight.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  };

  // Core statistics
  const totalJudul = buku.length;
  const totalEksemplar = eksemplar.length;
  const bukuTersedia = eksemplar.filter((e) => e.status === 'TERSEDIA').length;
  const bukuDipinjam = eksemplar.filter((e) => e.status === 'DIPINJAM').length;
  const bukuRusakHilang = eksemplar.filter(
    (e) =>
      e.status === 'RUSAK' ||
      e.status === 'HILANG' ||
      e.status === 'DIPERBAIKI' ||
      e.status === 'DIKELUARKAN'
  ).length;

  interface DueSoonMemberAlert {
    anggotaId: string;
    nomorAnggota: string;
    nisNip: string;
    namaAnggota: string;
    kelas: string;
    noHp: string;
    foto?: string;
    minDaysRemaining: number;
    items: Array<{
      loanId: string;
      nomorPeminjaman: string;
      bukuId: string;
      judul: string;
      barcode: string;
      tanggalPinjam: string;
      tanggalJatuhTempo: string;
      daysRemaining: number;
    }>;
  }

  const { dueSoonMembersList, bukuTerlambat, bukuHampirJatuhTempo } = useMemo(() => {
    const mapByMember = new Map<string, DueSoonMemberAlert>();
    let terlambatCount = 0;
    let hampirCount = 0;

    peminjaman.forEach((p) => {
      if (p.status !== 'AKTIF') return;
      p.items.forEach((item) => {
        if (item.status !== 'DIPINJAM') return;
        const dueStr = item.tanggalJatuhTempo || p.tanggalJatuhTempo;
        if (!dueStr) return;

        if (dueStr < todayStr) {
          terlambatCount++;
          return;
        }

        const daysLeft = getDaysUntilDue(dueStr);
        if (daysLeft >= 0 && daysLeft <= 3) {
          hampirCount++;
          const memberObj = anggota.find(
            (a) =>
              a.id === p.anggotaId ||
              a.nomorAnggota === p.nomorAnggota ||
              (p.nisNip && a.nisNip === p.nisNip)
          );
          const key = p.anggotaId || p.nomorAnggota || p.namaAnggota;
          const existing = mapByMember.get(key);
          const alertItem = {
            loanId: p.id,
            nomorPeminjaman: p.nomorPeminjaman,
            bukuId: item.bukuId,
            judul: item.judul,
            barcode: item.barcode,
            tanggalPinjam: item.tanggalPinjam || p.tanggalPinjam,
            tanggalJatuhTempo: dueStr,
            daysRemaining: daysLeft,
          };

          if (!existing) {
            mapByMember.set(key, {
              anggotaId: p.anggotaId,
              nomorAnggota: p.nomorAnggota || memberObj?.nomorAnggota || '-',
              nisNip: p.nisNip || memberObj?.nisNip || '-',
              namaAnggota: p.namaAnggota || memberObj?.nama || 'Anggota',
              kelas: p.kelas || memberObj?.kelas || '-',
              noHp: memberObj?.noHp || '',
              foto: memberObj?.foto,
              minDaysRemaining: daysLeft,
              items: [alertItem],
            });
          } else {
            existing.items.push(alertItem);
            existing.minDaysRemaining = Math.min(existing.minDaysRemaining, daysLeft);
          }
        }
      });
    });

    return {
      dueSoonMembersList: Array.from(mapByMember.values()).sort(
        (a, b) => a.minDaysRemaining - b.minDaysRemaining
      ),
      bukuTerlambat: terlambatCount,
      bukuHampirJatuhTempo: hampirCount,
    };
  }, [peminjaman, anggota, todayStr]);

  const dueSoonMemberIds = useMemo(() => {
    const s = new Set<string>();
    dueSoonMembersList.forEach((m) => {
      if (m.anggotaId) s.add(m.anggotaId);
      if (m.namaAnggota) s.add(m.namaAnggota.toLowerCase());
    });
    return s;
  }, [dueSoonMembersList]);

  const [dueSoonSearch, setDueSoonSearch] = useState('');
  const [dueSoonDayFilter, setDueSoonDayFilter] = useState<'ALL' | 0 | 1 | 2 | 3>('ALL');
  const hasNotifiedDueSoonRef = React.useRef(false);

  React.useEffect(() => {
    if (dueSoonMembersList.length > 0 && !hasNotifiedDueSoonRef.current) {
      hasNotifiedDueSoonRef.current = true;
      const totalBooksDueSoon = dueSoonMembersList.reduce((acc, m) => acc + m.items.length, 0);
      voiceNotifier.notify({
        type: 'warning',
        title: `Peringatan Jatuh Tempo (${dueSoonMembersList.length} Anggota)`,
        message: `Terdapat ${dueSoonMembersList.length} anggota (${totalBooksDueSoon} eksemplar buku) yang hampir jatuh tempo dalam 3 hari ke depan.`,
        voiceText: `Perhatian petugas sirkulasi, terdapat ${dueSoonMembersList.length} anggota yang masa pinjaman bukunya hampir jatuh tempo dalam tiga hari ke depan.`,
      });
    }
  }, [dueSoonMembersList]);

  const filteredDueSoonMembers = useMemo(() => {
    const q = dueSoonSearch.trim().toLowerCase();
    return dueSoonMembersList.filter((m) => {
      if (
        dueSoonDayFilter !== 'ALL' &&
        !m.items.some((i) => i.daysRemaining === dueSoonDayFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.namaAnggota.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        m.nisNip.toLowerCase().includes(q) ||
        m.kelas.toLowerCase().includes(q) ||
        m.items.some(
          (it) =>
            it.judul.toLowerCase().includes(q) ||
            it.barcode.toLowerCase().includes(q)
        )
      );
    });
  }, [dueSoonMembersList, dueSoonSearch, dueSoonDayFilter]);

  const totalAnggota = anggota.length;
  const anggotaAktif = anggota.filter((a) => a.status === 'AKTIF').length;
  const kunjunganHariIni = kunjungan.filter((k) => k.tanggal === todayStr).length;
  const transaksiHariIni =
    peminjaman.filter((p) => p.tanggalPinjam === todayStr).length +
    pengembalian.filter((k) => k.tanggalKembali === todayStr).length;
  const totalDendaBelumLunas = denda
    .filter((d) => d.status !== 'LUNAS')
    .reduce((sum, d) => sum + d.sisaDenda, 0);

  // Category distribution (FlowTask "Project Progress" style)
  const topCategories = useMemo(() => {
    const map: Record<string, number> = {};
    buku.forEach((b) => {
      const kat = resolveBookKategoriName(b, kategori);
      map[kat] = (map[kat] || 0) + 1;
    });
    const total = Math.max(1, buku.length);
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => ({
        name,
        count,
        percent: Math.round((count / total) * 100),
        color: theme.chartPalette[idx % theme.chartPalette.length],
      }));
  }, [buku, kategori, theme.chartPalette]);

  // Donut Overview data (FlowTask "Tasks Overview")
  const donutData = useMemo(() => {
    const raw = [
      { name: 'Tersedia di Rak', value: bukuTersedia, color: theme.chartPalette[0] },
      { name: 'Sedang Dipinjam', value: bukuDipinjam, color: theme.chartPalette[1] },
      {
        name: 'Terlambat / H-3',
        value: bukuTerlambat + bukuHampirJatuhTempo,
        color: theme.chartPalette[3],
      },
      { name: 'Rusak / Perbaikan', value: bukuRusakHilang, color: theme.chartPalette[5] },
    ];
    const hasValues = raw.some((d) => d.value > 0);
    return hasValues ? raw : [{ name: 'Belum Ada Koleksi', value: 1, color: theme.gridStroke }];
  }, [
    bukuTersedia,
    bukuDipinjam,
    bukuTerlambat,
    bukuHampirJatuhTempo,
    bukuRusakHilang,
    theme.chartPalette,
    theme.gridStroke,
  ]);

  // Current week 7-day calendar strip (FlowTask "This Week")
  const currentWeekDays = useMemo(() => {
    const curr = new Date(`${todayStr}T00:00:00`);
    const dayOfWeek = curr.getDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(curr);
    monday.setDate(curr.getDate() + diffToMon);

    const dueDateCountMap: Record<string, number> = {};
    peminjaman.forEach((p) => {
      if (p.status !== 'AKTIF') return;
      p.items.forEach((it) => {
        if (it.status !== 'DIPINJAM') return;
        const due = it.tanggalJatuhTempo || p.tanggalJatuhTempo;
        if (due) dueDateCountMap[due] = (dueDateCountMap[due] || 0) + 1;
      });
    });

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = d.toISOString().split('T')[0];
      days.push({
        iso,
        shortName: INDONESIAN_DAYS_SHORT[d.getDay()],
        dayNum: d.getDate(),
        isToday: iso === todayStr,
        dueCount: dueDateCountMap[iso] || 0,
      });
    }
    return days;
  }, [todayStr, peminjaman]);

  // Top active readers (FlowTask "Team Members")
  const topMembers = useMemo(() => {
    const memberBorrowCount: Record<
      string,
      {
        anggotaId: string;
        nama: string;
        kelas: string;
        jenisAnggota: string;
        foto?: string;
        count: number;
      }
    > = {};

    peminjaman.forEach((p) => {
      const key = p.anggotaId || p.nomorAnggota || p.namaAnggota;
      if (!memberBorrowCount[key]) {
        const matched = anggota.find(
          (a) => a.id === p.anggotaId || a.nomorAnggota === p.nomorAnggota
        );
        memberBorrowCount[key] = {
          anggotaId: p.anggotaId,
          nama: p.namaAnggota || matched?.nama || 'Pemustaka',
          kelas: p.kelas || matched?.kelas || matched?.jenisAnggota || 'Umum',
          jenisAnggota: matched?.jenisAnggota || 'Anggota',
          foto: matched?.foto,
          count: 0,
        };
      }
      memberBorrowCount[key].count += p.items.length;
    });

    return Object.values(memberBorrowCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [peminjaman, anggota]);

  // Activity Chart mode selector
  const [activityMode, setActivityMode] = useState<'7d' | '6m' | '12m' | 'popular'>('7d');
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>('ALL');

  // Last 7 days stacked bar dataset (matches FlowTask "Tasks Activity")
  const last7DaysData = useMemo(() => {
    const list = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(`${todayStr}T00:00:00`);
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      const dayLabel = INDONESIAN_DAYS_SHORT[d.getDay()];

      let pinjam = 0;
      peminjaman.forEach((loan) => {
        loan.items.forEach((it) => {
          if ((it.tanggalPinjam || loan.tanggalPinjam) === iso) pinjam++;
        });
      });
      const kembali = pengembalian.filter((r) => r.tanggalKembali === iso).length;
      const hadir = kunjungan.filter((k) => k.tanggal === iso).length;

      list.push({
        iso,
        label: dayLabel,
        fullDate: `${dayLabel}, ${d.getDate()} ${INDONESIAN_MONTHS[d.getMonth()]}`,
        pinjam,
        kembali,
        hadir,
      });
    }
    return list;
  }, [todayStr, peminjaman, pengembalian, kunjungan]);

  // Monthly loan trend dataset (6 or 12 months)
  const monthlyLoanTrendData = useMemo(() => {
    const rangeMonths = activityMode === '12m' ? 12 : 6;
    let latestDate = new Date();
    peminjaman.forEach((p) => {
      const d = new Date(p.tanggalPinjam);
      if (!isNaN(d.getTime()) && d > latestDate) latestDate = d;
    });

    const monthsList = [];
    for (let i = rangeMonths - 1; i >= 0; i--) {
      const d = new Date(latestDate.getFullYear(), latestDate.getMonth() - i, 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const monthKey = `${yyyy}-${mm}`;
      const label = `${INDONESIAN_MONTHS[d.getMonth()]} '${String(yyyy).slice(-2)}`;
      const fullLabel = `${INDONESIAN_MONTHS[d.getMonth()]} ${yyyy}`;

      let totalBukuDipinjam = 0;
      let totalTransaksi = 0;
      peminjaman.forEach((loan) => {
        if ((loan.tanggalPinjam || '').startsWith(monthKey)) totalTransaksi += 1;
        loan.items.forEach((item) => {
          const itemDate = item.tanggalPinjam || loan.tanggalPinjam || '';
          if (itemDate.startsWith(monthKey)) totalBukuDipinjam += 1;
        });
      });

      const totalPengembalian = pengembalian.filter((ret) =>
        (ret.tanggalKembali || '').startsWith(monthKey)
      ).length;

      monthsList.push({
        monthKey,
        label,
        fullLabel,
        totalBukuDipinjam,
        totalTransaksi,
        totalPengembalian,
      });
    }
    return monthsList;
  }, [peminjaman, pengembalian, activityMode]);

  // Top borrowed books (overall & chart)
  const popularBooksChartData = useMemo(() => {
    const counts: Record<
      string,
      { judul: string; dipinjam: number; kategoriNama: string; kodeDdc: string }
    > = {};

    peminjaman.forEach((loan) => {
      loan.items.forEach((item) => {
        const itemDate = item.tanggalPinjam || loan.tanggalPinjam || '';
        if (selectedMonthFilter !== 'ALL' && !itemDate.startsWith(selectedMonthFilter)) {
          return;
        }
        const key = item.judul;
        if (!counts[key]) {
          const matchedBook = buku.find(
            (b) => b.id === item.bukuId || b.judul.toLowerCase() === item.judul.toLowerCase()
          );
          counts[key] = {
            judul: item.judul,
            dipinjam: 0,
            kategoriNama: matchedBook
              ? resolveBookKategoriName(matchedBook, kategori)
              : 'Koleksi Pustaka',
            kodeDdc: matchedBook?.klasifikasiDdc || '000',
          };
        }
        counts[key].dipinjam += 1;
      });
    });

    return Object.values(counts)
      .sort((a, b) => b.dipinjam - a.dipinjam)
      .slice(0, 6)
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
        shortTitle: entry.judul.length > 26 ? `${entry.judul.slice(0, 24)}…` : entry.judul,
      }));
  }, [peminjaman, buku, kategori, selectedMonthFilter]);

  // Role-specific quick actions
  const quickActions = useMemo(() => {
    if (role === 'PIMPINAN') {
      return [
        { label: 'Laporan Resmi', tab: 'laporan' as NavItemKey, icon: BookMarked, primary: true },
        { label: 'Katalog OPAC', tab: 'katalog' as NavItemKey, icon: Search },
        { label: 'Ruang Baca Virtual', tab: 'ruang-baca' as NavItemKey, icon: BookOpen },
        { label: 'Audit Aktivitas', tab: 'logs' as NavItemKey, icon: Clock },
      ];
    }
    if (role === 'PETUGAS') {
      return [
        { label: 'Transaksi Sirkulasi', tab: 'sirkulasi' as NavItemKey, icon: ArrowLeftRight, primary: true },
        { label: 'Buku Tamu', tab: 'kunjungan' as NavItemKey, icon: UserCheck },
        { label: 'Barcode & Label', tab: 'barcode' as NavItemKey, icon: Printer },
        { label: 'Cetak KTA', tab: 'kartu-anggota' as NavItemKey, icon: Award },
        { label: `Request (${pendingRequests.length})`, tab: 'request-buku' as NavItemKey, icon: MessageSquarePlus },
      ];
    }
    return [
      { label: 'Transaksi Sirkulasi', tab: 'sirkulasi' as NavItemKey, icon: ArrowLeftRight, primary: true },
      { label: 'Koleksi Buku', tab: 'koleksi' as NavItemKey, icon: BookOpen },
      { label: 'Buku Tamu', tab: 'kunjungan' as NavItemKey, icon: UserCheck },
      { label: `Request (${pendingRequests.length})`, tab: 'request-buku' as NavItemKey, icon: MessageSquarePlus },
      { label: 'Pengaturan', tab: 'pengaturan' as NavItemKey, icon: SettingsIcon },
    ];
  }, [role, pendingRequests.length]);

  const roleSubtitle =
    role === 'PIMPINAN'
      ? 'Ringkasan eksekutif literasi, sirkulasi, dan kesiapan koleksi perpustakaan hari ini.'
      : role === 'PETUGAS'
      ? 'Pantau meja layanan sirkulasi, presensi kunjungan, dan pengembalian buku hari ini.'
      : 'Kendali penuh koleksi, sirkulasi, pemustaka, dan layanan perpustakaan hari ini.';

  const kpiCards = [
    {
      label: 'Koleksi Buku',
      value: totalJudul.toLocaleString('id-ID'),
      subMetric: `${totalEksemplar.toLocaleString('id-ID')} eksemplar`,
      meta: `${bukuTersedia.toLocaleString('id-ID')} tersedia di rak`,
      icon: BookOpen,
      orb: theme.kpiOrbs[0],
      tab: 'koleksi' as NavItemKey,
      accentColor: theme.chartPalette[0],
    },
    {
      label: 'Sirkulasi Aktif',
      value: bukuDipinjam.toLocaleString('id-ID'),
      subMetric: `+${transaksiHariIni} hari ini`,
      meta: 'Eksemplar sedang dipinjam',
      icon: ArrowLeftRight,
      orb: theme.kpiOrbs[1],
      tab: 'sirkulasi' as NavItemKey,
      accentColor: '#10B981',
    },
    {
      label: 'Jatuh Tempo & Denda',
      value: bukuTerlambat.toLocaleString('id-ID'),
      subMetric: bukuHampirJatuhTempo > 0 ? `+${bukuHampirJatuhTempo} H-3` : 'Aman H-3',
      meta:
        totalDendaBelumLunas > 0
          ? `Denda: Rp${totalDendaBelumLunas.toLocaleString('id-ID')}`
          : 'Tidak ada tunggakan denda',
      icon: AlertTriangle,
      orb: theme.kpiOrbs[2],
      tab: 'sirkulasi' as NavItemKey,
      accentColor: bukuTerlambat > 0 || bukuHampirJatuhTempo > 0 ? '#F59E0B' : '#10B981',
    },
    {
      label: 'Pemustaka & Hadir',
      value: totalAnggota.toLocaleString('id-ID'),
      subMetric: `${kunjunganHariIni} hadir`,
      meta: `${anggotaAktif.toLocaleString('id-ID')} anggota berstatus aktif`,
      icon: Users,
      orb: theme.kpiOrbs[3],
      tab: 'anggota' as NavItemKey,
      accentColor: theme.chartPalette[4],
    },
  ];

  const getInitials = (name: string) => {
    const parts = (name || 'P').trim().split(/\s+/);
    return (parts[0]?.[0] || 'P').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
  };

  return (
    <div className="space-y-6 pb-8">
      {/* TOP GREETING & DATE / QUICK-ACTION BAR (FlowTask Header) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            style={{ color: theme.textPrimary }}
          >
            {greetingText}, {displayName}!
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: theme.textSecondary }}>
            {roleSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Elevated 3D Date Capsule */}
          <div
            className="surface-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold"
            style={{ color: theme.textPrimary }}
          >
            <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
            <span className="font-mono tabular-nums">{formattedDateRange}</span>
          </div>

          {/* Role Quick Action Buttons */}
          {quickActions.map((act) => {
            const Icon = act.icon;
            if (act.primary) {
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => onNavigate(act.tab)}
                  className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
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
                onClick={() => onNavigate(act.tab)}
                className="surface-3d surface-3d-interactive inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ color: theme.textPrimary }}
              >
                <Icon className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                <span>{act.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* INLINE 6-THEME MODERN 3D PALETTE STRIP */}
      {onChangeTheme && (
        <div className="surface-3d rounded-2xl p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="w-8 h-8 rounded-xl orb-3d flex items-center justify-center text-white shrink-0"
              style={{
                background: theme.gradientHero,
                boxShadow: theme.kpiOrbs[0].shadow,
              }}
            >
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <div
                className="text-xs font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                Palet Tema Warna 3D Modern
              </div>
              <div className="text-[11px]" style={{ color: theme.textMuted }}>
                Pilih suasana warna favorit Anda secara instan
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {DASHBOARD_THEMES.map((preset) => {
              const selected = preset.id === theme.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeTheme(preset.id)}
                  className="btn-3d inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border"
                  style={{
                    background: selected ? theme.primarySoftBg : theme.surfaceSubtle,
                    borderColor: selected ? theme.primary : theme.cardBorder,
                    color: selected ? theme.primarySoftText : theme.textSecondary,
                    boxShadow: selected
                      ? `0 6px 14px -6px ${preset.primary}55, inset 0 1px 0 rgba(255,255,255,0.4)`
                      : 'none',
                  }}
                >
                  <span className="flex items-center -space-x-1">
                    {preset.swatches.slice(0, 3).map((hex, i) => (
                      <span
                        key={i}
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, #ffffff99, ${hex} 65%)`,
                          borderColor: isDark ? '#0F172A' : '#FFFFFF',
                        }}
                      />
                    ))}
                  </span>
                  <span>{preset.name.replace(' 3D', '')}</span>
                  {selected && (
                    <Check className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ROW 1: 4 TACTILE 3D KPI CARDS WITH GLOSSY CIRCULAR ICON ORBS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.tab)}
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
                    className="text-2xl sm:text-[28px] font-black tracking-tight font-mono tabular-nums leading-none"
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

      {/* ROW 2: 3-COLUMN BENTO GRID (Project Progress / Tasks Overview / This Week) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* COL 1–4: Distribusi Kategori Koleksi */}
        <div className="lg:col-span-4 surface-3d rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2
                className="text-sm sm:text-base font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                Distribusi Koleksi
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('koleksi')}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: theme.primary }}
              >
                <span>Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {topCategories.length === 0 ? (
              <div
                className="py-10 text-center text-xs rounded-xl"
                style={{ backgroundColor: theme.surfaceSubtle, color: theme.textMuted }}
              >
                Belum ada data koleksi buku.
              </div>
            ) : (
              <div className="space-y-4">
                {topCategories.map((cat, idx) => (
                  <div key={cat.name} className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl orb-3d flex items-center justify-center text-white shrink-0"
                      style={{
                        background: `linear-gradient(145deg, ${cat.color}DD, ${cat.color})`,
                        boxShadow: `0 8px 16px -6px ${cat.color}88`,
                      }}
                    >
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className="text-xs font-bold truncate"
                          style={{ color: theme.textPrimary }}
                          title={cat.name}
                        >
                          {cat.name}
                        </span>
                        <span
                          className="text-xs font-extrabold font-mono tabular-nums shrink-0"
                          style={{ color: theme.textPrimary }}
                        >
                          {cat.percent}%
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full rounded-full overflow-hidden p-[1px]"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(148, 163, 184, 0.16)'
                            : '#EAF0FA',
                          boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.08)',
                        }}
                      >
                        <div
                          className="h-full rounded-full bar-3d-fill transition-all duration-500"
                          style={{
                            width: `${Math.max(8, cat.percent)}%`,
                            background: `linear-gradient(90deg, ${cat.color}CC, ${cat.color})`,
                          }}
                        />
                      </div>
                      <div
                        className="mt-1 text-[10px] font-medium font-mono tabular-nums"
                        style={{ color: theme.textMuted }}
                      >
                        {cat.count.toLocaleString('id-ID')} judul terdaftar · Peringkat #{idx + 1}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* COL 5–8: Ringkasan Status Eksemplar (Donut Ring) */}
        <div className="lg:col-span-4 surface-3d rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2
              className="text-sm sm:text-base font-extrabold tracking-tight"
              style={{ color: theme.textPrimary }}
            >
              Ringkasan Eksemplar
            </h2>
            <span
              className="text-[11px] font-bold font-mono tabular-nums px-2 py-0.5 rounded-lg"
              style={{
                backgroundColor: theme.primarySoftBg,
                color: theme.primarySoftText,
              }}
            >
              {totalJudul} Judul
            </span>
          </div>

          <div className="relative h-48 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={78}
                  paddingAngle={3}
                  cornerRadius={7}
                  stroke="none"
                >
                  {donutData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme.cardBg,
                    borderColor: theme.cardBorder,
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: theme.textPrimary,
                    boxShadow: theme.cardShadow,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span
                className="text-2xl font-black font-mono tabular-nums leading-none"
                style={{ color: theme.textPrimary }}
              >
                {totalEksemplar.toLocaleString('id-ID')}
              </span>
              <span
                className="text-[11px] font-semibold mt-1"
                style={{ color: theme.textMuted }}
              >
                Total Eksemplar
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: theme.cardBorder }}>
            {[
              { label: 'Tersedia di Rak', value: bukuTersedia, color: theme.chartPalette[0] },
              { label: 'Sedang Dipinjam', value: bukuDipinjam, color: theme.chartPalette[1] },
              {
                label: 'Terlambat & H-3',
                value: bukuTerlambat + bukuHampirJatuhTempo,
                color: theme.chartPalette[3],
              },
              { label: 'Rusak / Hilang', value: bukuRusakHilang, color: theme.chartPalette[5] },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="font-medium" style={{ color: theme.textSecondary }}>
                    {row.label}
                  </span>
                </div>
                <span
                  className="font-extrabold font-mono tabular-nums"
                  style={{ color: theme.textPrimary }}
                >
                  {row.value.toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* COL 9–12: Agenda & Pemantauan Minggu Ini (FlowTask "This Week") */}
        <div className="lg:col-span-4 surface-3d rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2
                className="text-sm sm:text-base font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                Minggu Ini
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('sirkulasi')}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: theme.primary }}
              >
                <span>Buka Sirkulasi</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 7-Day Calendar Strip */}
            <div
              className="grid grid-cols-7 gap-1 p-2 rounded-2xl mb-4"
              style={{
                backgroundColor: theme.surfaceSubtle,
                border: `1px solid ${theme.cardBorder}`,
              }}
            >
              {currentWeekDays.map((day) => (
                <div
                  key={day.iso}
                  className="flex flex-col items-center justify-center py-2 rounded-xl transition-all"
                  style={
                    day.isToday
                      ? {
                          background: theme.gradientHero,
                          color: '#FFFFFF',
                          boxShadow: theme.kpiOrbs[0].shadow,
                        }
                      : { color: theme.textSecondary }
                  }
                >
                  <span
                    className="text-[10px] font-semibold"
                    style={{ opacity: day.isToday ? 0.9 : 0.7 }}
                  >
                    {day.shortName}
                  </span>
                  <span className="text-xs font-extrabold font-mono tabular-nums mt-0.5">
                    {day.dayNum}
                  </span>
                  <span
                    className="w-1.5 h-1.5 rounded-full mt-1"
                    style={{
                      backgroundColor:
                        day.dueCount > 0
                          ? day.isToday
                            ? '#FDE047'
                            : theme.primary
                          : 'transparent',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* 3 Live Agenda Items */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('sirkulasi')}
                className="w-full p-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer border"
                style={{
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.cardBorder,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        dueSoonMembersList.length > 0 ? '#F59E0B' : '#10B981',
                    }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-bold truncate"
                      style={{ color: theme.textPrimary }}
                    >
                      Jatuh Tempo H-0 s.d. H-3
                    </div>
                    <div className="text-[11px] truncate" style={{ color: theme.textMuted }}>
                      {dueSoonMembersList.length > 0
                        ? `${dueSoonMembersList.length} anggota perlu diingatkan`
                        : 'Semua jadwal pengembalian aman'}
                    </div>
                  </div>
                </div>
                <span
                  className="text-xs font-black font-mono tabular-nums px-2 py-0.5 rounded-lg shrink-0"
                  style={{
                    backgroundColor: theme.primarySoftBg,
                    color: theme.primarySoftText,
                  }}
                >
                  {bukuHampirJatuhTempo}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('request-buku')}
                className="w-full p-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer border"
                style={{
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.cardBorder,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: theme.chartPalette[0] }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-bold truncate"
                      style={{ color: theme.textPrimary }}
                    >
                      Usulan Pengadaan Buku
                    </div>
                    <div className="text-[11px] truncate" style={{ color: theme.textMuted }}>
                      {pendingRequests.length > 0
                        ? `${pendingRequests.length} menunggu peninjauan`
                        : 'Belum ada usulan baru'}
                    </div>
                  </div>
                </div>
                <span
                  className="text-xs font-black font-mono tabular-nums px-2 py-0.5 rounded-lg shrink-0"
                  style={{
                    backgroundColor: theme.primarySoftBg,
                    color: theme.primarySoftText,
                  }}
                >
                  {pendingRequests.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('sirkulasi')}
                className="w-full p-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer border"
                style={{
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.cardBorder,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: theme.chartPalette[4] }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-bold truncate"
                      style={{ color: theme.textPrimary }}
                    >
                      Antrean Reservasi OPAC
                    </div>
                    <div className="text-[11px] truncate" style={{ color: theme.textMuted }}>
                      {activeReservations.length > 0
                        ? `${activeReservations.length} pemesanan aktif`
                        : 'Tidak ada antrean reservasi'}
                    </div>
                  </div>
                </div>
                <span
                  className="text-xs font-black font-mono tabular-nums px-2 py-0.5 rounded-lg shrink-0"
                  style={{
                    backgroundColor: theme.primarySoftBg,
                    color: theme.primarySoftText,
                  }}
                >
                  {activeReservations.length}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: 2-COLUMN SPLIT (Top Active Readers + Interactive Activity / Trends Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* COL 1–5: Pemustaka Teraktif (FlowTask "Team Members") */}
        <div className="lg:col-span-5 surface-3d rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2
                className="text-sm sm:text-base font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                Pemustaka Teraktif
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: theme.primary }}
              >
                <span>Lihat Peringkat</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {topMembers.length === 0 ? (
              <div
                className="py-12 text-center text-xs rounded-xl"
                style={{ backgroundColor: theme.surfaceSubtle, color: theme.textMuted }}
              >
                Belum ada riwayat peminjaman pemustaka.
              </div>
            ) : (
              <div className="space-y-3">
                {topMembers.map((member, idx) => {
                  const hasDueSoon =
                    dueSoonMemberIds.has(member.anggotaId) ||
                    dueSoonMemberIds.has(member.nama.toLowerCase());
                  const orb = theme.kpiOrbs[idx % theme.kpiOrbs.length];
                  return (
                    <div
                      key={`${member.anggotaId}-${idx}`}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors"
                      style={{
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: hasDueSoon ? '#F59E0B' : theme.cardBorder,
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {member.foto ? (
                          <img
                            src={member.foto}
                            alt={member.nama}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover shrink-0 border-2"
                            style={{ borderColor: theme.cardBg }}
                          />
                        ) : (
                          <div
                            className="w-10 h-10 rounded-full orb-3d flex items-center justify-center text-white text-xs font-black shrink-0"
                            style={{
                              background: orb.bg,
                              boxShadow: orb.shadow,
                            }}
                          >
                            {getInitials(member.nama)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div
                            className="text-xs font-extrabold truncate"
                            style={{ color: theme.textPrimary }}
                          >
                            {member.nama}
                          </div>
                          <div
                            className="text-[11px] truncate"
                            style={{ color: theme.textMuted }}
                          >
                            {member.kelas} · {member.jenisAnggota}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasDueSoon && (
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-bold"
                            style={{
                              backgroundColor: isDark
                                ? 'rgba(245, 158, 11, 0.2)'
                                : '#FEF3C7',
                              color: isDark ? '#FCD34D' : '#92400E',
                            }}
                          >
                            H-3
                          </span>
                        )}
                        <span
                          className="px-2.5 py-1 rounded-lg text-xs font-extrabold font-mono tabular-nums"
                          style={{
                            backgroundColor: isDark
                              ? 'rgba(16, 185, 129, 0.18)'
                              : '#ECFDF5',
                            color: isDark ? '#34D399' : '#047857',
                          }}
                        >
                          {member.count} buku
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* COL 6–12: Aktivitas Sirkulasi & Tren Peminjaman (FlowTask "Tasks Activity") */}
        <div className="lg:col-span-7 surface-3d rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2
                className="text-sm sm:text-base font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                {activityMode === '7d'
                  ? 'Aktivitas Layanan 7 Hari Terakhir'
                  : activityMode === 'popular'
                  ? 'Buku Paling Banyak Dipinjam'
                  : `Tren Peminjaman (${activityMode === '12m' ? '12' : '6'} Bulan)`}
              </h2>
              <p className="text-[11px] mt-0.5" style={{ color: theme.textMuted }}>
                {activityMode === '7d'
                  ? 'Komposisi harian peminjaman, pengembalian, dan presensi kunjungan'
                  : activityMode === 'popular'
                  ? selectedMonthFilter === 'ALL'
                    ? 'Peringkat judul terpopuler sepanjang waktu'
                    : `Terfilter pada bulan ${selectedMonthFilter}`
                  : 'Klik batang bulan untuk menyaring grafik buku terpopuler'}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border self-start sm:self-auto"
              style={{
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.cardBorder,
              }}
            >
              {[
                { id: '7d' as const, label: '7 Hari' },
                { id: '6m' as const, label: '6 Bln' },
                { id: '12m' as const, label: '12 Bln' },
                { id: 'popular' as const, label: 'Populer' },
              ].map((tab) => {
                const active = activityMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivityMode(tab.id)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    style={
                      active
                        ? {
                            background: theme.gradientHero,
                            color: '#FFFFFF',
                            boxShadow: `0 6px 12px -4px ${theme.primary}70`,
                          }
                        : { color: theme.textSecondary }
                    }
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-64 w-full">
            {activityMode === '7d' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={last7DaysData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  barSize={26}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={theme.gridStroke}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: theme.textMuted, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: theme.textMuted }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(37,99,235,0.05)',
                    }}
                    contentStyle={{
                      backgroundColor: theme.cardBg,
                      borderColor: theme.cardBorder,
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: theme.textPrimary,
                      boxShadow: theme.cardShadow,
                    }}
                  />
                  <Bar
                    dataKey="pinjam"
                    name="Peminjaman"
                    stackId="a"
                    fill={theme.chartPalette[0]}
                    radius={[0, 0, 6, 6]}
                  />
                  <Bar
                    dataKey="kembali"
                    name="Pengembalian"
                    stackId="a"
                    fill={theme.chartPalette[1]}
                  />
                  <Bar
                    dataKey="hadir"
                    name="Kunjungan"
                    stackId="a"
                    fill={theme.chartPalette[2]}
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : activityMode === 'popular' ? (
              popularBooksChartData.length === 0 ? (
                <div
                  className="h-full flex flex-col items-center justify-center rounded-xl text-xs gap-2"
                  style={{ backgroundColor: theme.surfaceSubtle, color: theme.textMuted }}
                >
                  <BarChart3 className="w-7 h-7 opacity-50" />
                  <span>Belum ada data buku terpopuler pada periode ini.</span>
                  {selectedMonthFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonthFilter('ALL')}
                      className="text-xs font-bold underline cursor-pointer"
                      style={{ color: theme.primary }}
                    >
                      Tampilkan Semua Periode
                    </button>
                  )}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={popularBooksChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                    barSize={18}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke={theme.gridStroke}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: theme.textMuted }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortTitle"
                      width={140}
                      tick={{ fontSize: 11, fill: theme.textSecondary, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.cardBorder,
                        borderRadius: '14px',
                        fontSize: '12px',
                        color: theme.textPrimary,
                        boxShadow: theme.cardShadow,
                      }}
                    />
                    <Bar dataKey="dipinjam" name="Kali Dipinjam" radius={[0, 8, 8, 0]}>
                      {popularBooksChartData.map((_, i) => (
                        <Cell
                          key={`pop-${i}`}
                          fill={theme.chartPalette[i % theme.chartPalette.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={monthlyLoanTrendData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  onClick={(state: any) => {
                    const key = state?.activePayload?.[0]?.payload?.monthKey;
                    if (key) {
                      setSelectedMonthFilter((prev) => (prev === key ? 'ALL' : key));
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="dash3dAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={theme.primary} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={theme.primary} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={theme.gridStroke}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: theme.textMuted, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: theme.textMuted }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme.cardBg,
                      borderColor: theme.cardBorder,
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: theme.textPrimary,
                      boxShadow: theme.cardShadow,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalBukuDipinjam"
                    name="Eksemplar Dipinjam"
                    stroke={theme.primary}
                    strokeWidth={2.5}
                    fill="url(#dash3dAreaGrad)"
                  />
                  <Bar
                    dataKey="totalPengembalian"
                    name="Pengembalian"
                    fill={theme.chartPalette[2]}
                    radius={[6, 6, 0, 0]}
                    barSize={16}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Crisp Legend Footer */}
          <div
            className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: theme.cardBorder, color: theme.textSecondary }}
          >
            {activityMode === '7d' ? (
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: theme.chartPalette[0] }}
                  />
                  Peminjaman
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: theme.chartPalette[1] }}
                  />
                  Pengembalian
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: theme.chartPalette[2] }}
                  />
                  Kunjungan
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <TrendingUp className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                <span>
                  {selectedMonthFilter === 'ALL'
                    ? 'Menampilkan rekap periode penuh'
                    : `Filter bulan aktif: ${selectedMonthFilter}`}
                </span>
                {selectedMonthFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonthFilter('ALL')}
                    className="font-bold underline cursor-pointer"
                    style={{ color: theme.primary }}
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="font-bold inline-flex items-center gap-1 cursor-pointer hover:underline"
              style={{ color: theme.primary }}
            >
              <span>Laporan Lengkap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ROW 4: PAPAN ALUR LAYANAN PERPUSTAKAAN (FlowTask 4-Column Pastel-Tinted 3D Kanban Board) */}
      <div className="surface-3d rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl orb-3d flex items-center justify-center text-white shrink-0"
              style={{
                background: theme.gradientHero,
                boxShadow: theme.kpiOrbs[0].shadow,
              }}
            >
              <Kanban className="w-4 h-4" />
            </div>
            <div>
              <h2
                className="text-sm sm:text-base font-extrabold tracking-tight"
                style={{ color: theme.textPrimary }}
              >
                Papan Alur Layanan Perpustakaan
              </h2>
              <p className="text-[11px]" style={{ color: theme.textMuted }}>
                Pantau usulan buku, pengingat jatuh tempo H-3, reservasi OPAC, dan buku terpopuler
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('sirkulasi')}
            className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline self-start sm:self-auto"
            style={{ color: theme.primary }}
          >
            <span>Buka Semua Layanan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* KOLOM 1: USULAN BUKU MENUNGGU */}
          <div
            className="rounded-2xl p-3.5 flex flex-col justify-between gap-3 border"
            style={{
              backgroundColor: theme.kanbanTints[0],
              borderColor: theme.cardBorder,
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span
                  className="text-xs font-extrabold tracking-tight"
                  style={{ color: theme.textPrimary }}
                >
                  Usulan Menunggu
                </span>
                <span
                  className="px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.cardBg,
                    color: theme.textPrimary,
                  }}
                >
                  {pendingRequests.length}
                </span>
              </div>

              {pendingRequests.length === 0 ? (
                <div
                  className="surface-3d rounded-xl p-4 text-center text-xs"
                  style={{ color: theme.textMuted }}
                >
                  Tidak ada usulan buku baru yang menunggu persetujuan.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {pendingRequests.slice(0, 4).map((req) => (
                    <div key={req.id} className="surface-3d rounded-xl p-3 space-y-2">
                      <div
                        className="text-xs font-extrabold line-clamp-2"
                        style={{ color: theme.textPrimary }}
                      >
                        {req.judulBuku}
                      </div>
                      <div
                        className="flex items-center justify-between gap-2 text-[11px]"
                        style={{ color: theme.textMuted }}
                      >
                        <span className="truncate">{req.namaPengusul}</span>
                        <span className="font-mono shrink-0">{req.kelasJabatan || req.jenisPengusul}</span>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatusRequest(
                              req.id,
                              req.judulBuku,
                              req.namaPengusul,
                              'DISETUJUI'
                            )
                          }
                          className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                          style={{ backgroundColor: '#10B981' }}
                        >
                          <Check className="w-3 h-3" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatusRequest(
                              req.id,
                              req.judulBuku,
                              req.namaPengusul,
                              'DITOLAK'
                            )
                          }
                          className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center cursor-pointer"
                          style={{
                            backgroundColor: isDark
                              ? 'rgba(244, 63, 94, 0.2)'
                              : '#FFE4E6',
                            color: isDark ? '#FDA4AF' : '#BE123C',
                          }}
                          title="Tolak Usulan"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('request-buku')}
              className="w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: theme.cardBg,
                color: theme.primary,
                border: `1px solid ${theme.cardBorder}`,
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Kelola Request Buku</span>
            </button>
          </div>

          {/* KOLOM 2: JATUH TEMPO H-0 s.d. H-3 (DENGAN PENGINGAT WA) */}
          <div
            className="rounded-2xl p-3.5 flex flex-col justify-between gap-3 border"
            style={{
              backgroundColor: theme.kanbanTints[1],
              borderColor: theme.cardBorder,
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span
                  className="text-xs font-extrabold tracking-tight"
                  style={{ color: theme.textPrimary }}
                >
                  Hampir Jatuh Tempo
                </span>
                <span
                  className="px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.cardBg,
                    color: dueSoonMembersList.length > 0 ? '#D97706' : theme.textPrimary,
                  }}
                >
                  {dueSoonMembersList.length}
                </span>
              </div>

              {dueSoonMembersList.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 flex-wrap">
                    {[
                      { id: 'ALL' as const, label: 'Semua' },
                      { id: 0 as const, label: 'H-0' },
                      { id: 1 as const, label: 'H-1' },
                      { id: 2 as const, label: 'H-2' },
                      { id: 3 as const, label: 'H-3' },
                    ].map((f) => {
                      const active = dueSoonDayFilter === f.id;
                      return (
                        <button
                          key={String(f.id)}
                          type="button"
                          onClick={() => setDueSoonDayFilter(f.id)}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                          style={
                            active
                              ? { backgroundColor: theme.primary, color: '#FFFFFF' }
                              : {
                                  backgroundColor: theme.cardBg,
                                  color: theme.textSecondary,
                                }
                          }
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                      style={{ color: theme.textMuted }}
                    />
                    <input
                      type="text"
                      value={dueSoonSearch}
                      onChange={(e) => setDueSoonSearch(e.target.value)}
                      placeholder="Cari anggota / judul..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl text-[11px] border focus:outline-none"
                      style={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.cardBorder,
                        color: theme.textPrimary,
                      }}
                    />
                  </div>
                </div>
              )}

              {filteredDueSoonMembers.length === 0 ? (
                <div
                  className="surface-3d rounded-xl p-4 text-center text-xs space-y-1"
                  style={{ color: theme.textMuted }}
                >
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <div className="font-bold" style={{ color: theme.textPrimary }}>
                    Jadwal Pengembalian Aman
                  </div>
                  <div className="text-[11px]">
                    {dueSoonMembersList.length === 0
                      ? 'Tidak ada pinjaman jatuh tempo dalam 3 hari.'
                      : 'Tidak ada data yang cocok dengan filter.'}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {filteredDueSoonMembers.map((member) => {
                    const waNum = formatWaNumber(member.noHp);
                    const booksSummary = member.items
                      .map(
                        (it) =>
                          `- *${it.judul}* (${it.barcode}) — Tempo: ${it.tanggalJatuhTempo} (${
                            it.daysRemaining === 0
                              ? 'HARI INI'
                              : `${it.daysRemaining} hari lagi`
                          })`
                      )
                      .join('\n');
                    const waMessage = `Halo *${member.namaAnggota}* (${member.kelas}),\nKami dari *${
                      settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'
                    }* mengingatkan bahwa pinjaman buku berikut hampir jatuh tempo:\n\n${booksSummary}\n\nMohon segera dikembalikan atau diperpanjang sebelum terlambat. Terima kasih.`;
                    const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(
                      waMessage
                    )}`;

                    const isUrgent = member.minDaysRemaining <= 1;

                    return (
                      <div
                        key={`${member.anggotaId}-${member.nomorAnggota}`}
                        className="surface-3d rounded-xl p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="text-xs font-extrabold truncate"
                              style={{ color: theme.textPrimary }}
                            >
                              {member.namaAnggota}
                            </div>
                            <div
                              className="text-[10px] font-medium truncate"
                              style={{ color: theme.textMuted }}
                            >
                              {member.kelas} · {member.items.length} buku
                            </div>
                          </div>
                          <span
                            className="px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0"
                            style={{
                              backgroundColor: isUrgent
                                ? isDark
                                  ? 'rgba(244, 63, 94, 0.25)'
                                  : '#FFE4E6'
                                : isDark
                                ? 'rgba(245, 158, 11, 0.22)'
                                : '#FEF3C7',
                              color: isUrgent
                                ? isDark
                                  ? '#FDA4AF'
                                  : '#BE123C'
                                : isDark
                                ? '#FCD34D'
                                : '#92400E',
                            }}
                          >
                            {member.minDaysRemaining === 0
                              ? 'Hari Ini'
                              : `H-${member.minDaysRemaining}`}
                          </span>
                        </div>

                        <div
                          className="text-[11px] line-clamp-2 p-2 rounded-lg"
                          style={{
                            backgroundColor: theme.surfaceSubtle,
                            color: theme.textSecondary,
                          }}
                        >
                          {member.items.map((it) => it.judul).join(', ')}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Ingatkan WA</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => onNavigate('sirkulasi')}
                            className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer"
                            style={{
                              backgroundColor: theme.primarySoftBg,
                              color: theme.primarySoftText,
                            }}
                          >
                            Proses
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('sirkulasi')}
              className="w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: theme.cardBg,
                color: theme.primary,
                border: `1px solid ${theme.cardBorder}`,
              }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Buka Meja Sirkulasi</span>
            </button>
          </div>

          {/* KOLOM 3: PENGADAAN DISETUJUI & RESERVASI OPAC */}
          <div
            className="rounded-2xl p-3.5 flex flex-col justify-between gap-3 border"
            style={{
              backgroundColor: theme.kanbanTints[2],
              borderColor: theme.cardBorder,
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span
                  className="text-xs font-extrabold tracking-tight"
                  style={{ color: theme.textPrimary }}
                >
                  Pengadaan & Reservasi
                </span>
                <span
                  className="px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.cardBg,
                    color: theme.textPrimary,
                  }}
                >
                  {approvedRequests.length + activeReservations.length}
                </span>
              </div>

              {approvedRequests.length === 0 && activeReservations.length === 0 ? (
                <div
                  className="surface-3d rounded-xl p-4 text-center text-xs"
                  style={{ color: theme.textMuted }}
                >
                  Belum ada proses pengadaan atau antrean reservasi OPAC yang aktif.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {activeReservations.slice(0, 3).map((res) => (
                    <div key={res.id} className="surface-3d rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[10px] font-extrabold px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor:
                              res.status === 'SIAP_DIAMBIL'
                                ? isDark
                                  ? 'rgba(16, 185, 129, 0.22)'
                                  : '#DCFCE7'
                                : theme.primarySoftBg,
                            color:
                              res.status === 'SIAP_DIAMBIL'
                                ? isDark
                                  ? '#34D399'
                                  : '#15803D'
                                : theme.primarySoftText,
                          }}
                        >
                          {res.status === 'SIAP_DIAMBIL' ? 'Siap Diambil' : `Antrean #${res.urutanAntrean}`}
                        </span>
                        <span
                          className="text-[10px] font-mono"
                          style={{ color: theme.textMuted }}
                        >
                          {res.tanggalReservasi}
                        </span>
                      </div>
                      <div
                        className="text-xs font-extrabold line-clamp-1"
                        style={{ color: theme.textPrimary }}
                      >
                        {res.judulBuku}
                      </div>
                      <div className="text-[11px]" style={{ color: theme.textMuted }}>
                        {res.namaAnggota} · {res.kelas || res.jenisAnggota}
                      </div>
                    </div>
                  ))}

                  {approvedRequests.slice(0, 3).map((req) => (
                    <div key={req.id} className="surface-3d rounded-xl p-3 space-y-2">
                      <div
                        className="text-xs font-extrabold line-clamp-1"
                        style={{ color: theme.textPrimary }}
                      >
                        {req.judulBuku}
                      </div>
                      <div className="text-[11px]" style={{ color: theme.textMuted }}>
                        Pengusul: {req.namaPengusul}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleQuickStatusRequest(
                            req.id,
                            req.judulBuku,
                            req.namaPengusul,
                            'TERSEDIA'
                          )
                        }
                        className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: theme.primarySoftBg,
                          color: theme.primarySoftText,
                        }}
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        <span>Tandai Sudah Tersedia</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('sirkulasi')}
              className="w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: theme.cardBg,
                color: theme.primary,
                border: `1px solid ${theme.cardBorder}`,
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Kelola Reservasi OPAC</span>
            </button>
          </div>

          {/* KOLOM 4: KOLEKSI TERPOPULER (FlowTask "Done" Column with 3D Emerald Orbs) */}
          <div
            className="rounded-2xl p-3.5 flex flex-col justify-between gap-3 border"
            style={{
              backgroundColor: theme.kanbanTints[3],
              borderColor: theme.cardBorder,
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span
                  className="text-xs font-extrabold tracking-tight"
                  style={{ color: theme.textPrimary }}
                >
                  Buku Terpopuler
                </span>
                <span
                  className="px-2 py-0.5 rounded-lg text-[11px] font-black font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.cardBg,
                    color: '#059669',
                  }}
                >
                  {popularBooksChartData.length}
                </span>
              </div>

              {popularBooksChartData.length === 0 ? (
                <div
                  className="surface-3d rounded-xl p-4 text-center text-xs"
                  style={{ color: theme.textMuted }}
                >
                  Data peminjaman terpopuler akan tampil otomatis di sini.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {popularBooksChartData.slice(0, 4).map((item) => (
                    <div
                      key={item.judul}
                      className="surface-3d rounded-xl p-3 flex items-center gap-3"
                    >
                      <div
                        className="w-9 h-9 rounded-full orb-3d flex items-center justify-center text-white shrink-0"
                        style={{
                          background:
                            'linear-gradient(145deg, #34D399 0%, #10B981 58%, #059669 100%)',
                          boxShadow: '0 8px 16px -6px rgba(16, 185, 129, 0.55)',
                        }}
                      >
                        <Check className="w-4 h-4 stroke-[2.8]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-extrabold line-clamp-1"
                          style={{ color: theme.textPrimary }}
                          title={item.judul}
                        >
                          {item.judul}
                        </div>
                        <div
                          className="text-[11px] font-mono tabular-nums mt-0.5"
                          style={{ color: theme.textMuted }}
                        >
                          {item.dipinjam}x dipinjam · DDC {item.kodeDdc}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: theme.cardBg,
                color: '#059669',
                border: `1px solid ${theme.cardBorder}`,
              }}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Laporan & Statistik</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
