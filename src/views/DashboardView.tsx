import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Copy,
  CheckCircle,
  Clock,
  AlertTriangle,
  Users,
  UserCheck,
  ArrowLeftRight,
  Coins,
  TrendingUp,
  PlusCircle,
  LogIn,
  Search,
  Printer,
  Sparkles,
  BookMarked,
  Award,
  MessageSquarePlus,
  Check,
  X,
  BarChart3,
  Calendar,
  BellRing,
  MessageCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import { DatabaseState, db } from '../services/db';
import { NavItemKey } from '../components/Sidebar';
import { StatusRequestBuku } from '../types';
import { voiceNotifier } from '../utils/voiceNotifier';
import { resolveBookKategoriName } from '../utils/kategoriHelper';

interface DashboardViewProps {
  dbState: DatabaseState;
  onNavigate: (tab: NavItemKey) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ dbState, onNavigate }) => {
  const { buku, eksemplar, anggota, peminjaman, pengembalian, denda, kunjungan, requestBuku = [], settings, kategori } = dbState;
  const pendingRequests = requestBuku.filter((r) => r.status === 'MENUNGGU');

  const handleQuickStatusRequest = (id: string, judul: string, pengusul: string, status: StatusRequestBuku) => {
    const defaultNote =
      status === 'DISETUJUI'
        ? 'Usulan buku disetujui untuk pengadaan koleksi perpustakaan.'
        : status === 'TERSEDIA'
        ? 'Buku telah tersedia di rak perpustakaan dan siap dipinjam.'
        : 'Usulan belum dapat dipenuhi pada periode pengadaan saat ini.';
    db.updateBookRequestStatus(id, status, defaultNote);
    voiceNotifier.notify({
      type: 'Save',
      title: `Request Buku ${status}`,
      message: `Usulan "${judul}" dari ${pengusul} diperbarui menjadi ${status}.`,
      voiceText: `Status usulan buku ${judul} diperbarui menjadi ${status.toLowerCase()}.`,
    });
  };

  const todayStr = new Date().toISOString().split('T')[0];

  // Helper format nomor WhatsApp Indonesia (08xx -> 628xx)
  const formatWaNumber = (rawPhone?: string): string => {
    const digits = (rawPhone || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.slice(1);
    if (digits.startsWith('8')) return '62' + digits;
    return digits;
  };

  // Hitung selisih hari dari hari ini ke tanggal jatuh tempo
  const getDaysUntilDue = (dueDateStr: string): number => {
    const todayMidnight = new Date(`${todayStr}T00:00:00`);
    const dueMidnight = new Date(`${dueDateStr}T00:00:00`);
    const diffMs = dueMidnight.getTime() - todayMidnight.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  };

  // Statistics calculation
  const totalJudul = buku.length;
  const totalEksemplar = eksemplar.length;
  const bukuTersedia = eksemplar.filter((e) => e.status === 'TERSEDIA').length;
  const bukuDipinjam = eksemplar.filter((e) => e.status === 'DIPINJAM').length;

  // Overdue count & Due Soon (within 0 to 3 days) calculation
  let bukuTerlambat = 0;
  let bukuHampirJatuhTempo = 0;

  interface DueSoonMemberAlert {
    anggotaId: string;
    nomorAnggota: string;
    nisNip: string;
    namaAnggota: string;
    kelas: string;
    noHp: string;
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

  const dueSoonMembersList: DueSoonMemberAlert[] = useMemo(() => {
    const mapByMember = new Map<string, DueSoonMemberAlert>();

    peminjaman.forEach((p) => {
      if (p.status !== 'AKTIF') return;
      p.items.forEach((item) => {
        if (item.status !== 'DIPINJAM') return;
        const dueStr = item.tanggalJatuhTempo || p.tanggalJatuhTempo;
        if (!dueStr) return;
        const daysLeft = getDaysUntilDue(dueStr);
        // Hampir jatuh tempo dalam 3 hari ke depan (0 = hari ini, 1 = H-1, 2 = H-2, 3 = H-3)
        if (daysLeft >= 0 && daysLeft <= 3) {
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

    return Array.from(mapByMember.values()).sort((a, b) => a.minDaysRemaining - b.minDaysRemaining);
  }, [peminjaman, anggota, todayStr]);

  const dueSoonMemberIds = useMemo(() => {
    const s = new Set<string>();
    dueSoonMembersList.forEach((m) => {
      if (m.anggotaId) s.add(m.anggotaId);
      if (m.namaAnggota) s.add(m.namaAnggota.toLowerCase());
    });
    return s;
  }, [dueSoonMembersList]);

  peminjaman.forEach((p) => {
    if (p.status === 'AKTIF') {
      p.items.forEach((item) => {
        if (item.status === 'DIPINJAM') {
          const dueStr = item.tanggalJatuhTempo || p.tanggalJatuhTempo;
          if (dueStr < todayStr) {
            bukuTerlambat++;
          } else {
            const daysLeft = getDaysUntilDue(dueStr);
            if (daysLeft >= 0 && daysLeft <= 3) {
              bukuHampirJatuhTempo++;
            }
          }
        }
      });
    }
  });

  const [dueSoonSearch, setDueSoonSearch] = useState('');
  const [dueSoonDayFilter, setDueSoonDayFilter] = useState<'ALL' | 0 | 1 | 2 | 3>('ALL');
  const hasNotifiedDueSoonRef = React.useRef(false);

  // Notifikasi otomatis saat DashboardView dibuka apabila ada anggota dengan pinjaman hampir jatuh tempo (<= 3 hari)
  React.useEffect(() => {
    if (dueSoonMembersList.length > 0 && !hasNotifiedDueSoonRef.current) {
      hasNotifiedDueSoonRef.current = true;
      const totalBooksDueSoon = dueSoonMembersList.reduce((acc, m) => acc + m.items.length, 0);
      voiceNotifier.notify({
        type: 'Edit',
        title: `Peringatan Jatuh Tempo (${dueSoonMembersList.length} Anggota)`,
        message: `Terdapat ${dueSoonMembersList.length} anggota (${totalBooksDueSoon} eksemplar buku) yang hampir jatuh tempo dalam 3 hari ke depan.`,
        voiceText: `Perhatian petugas sirkulasi, terdapat ${dueSoonMembersList.length} anggota yang masa pinjaman bukunya hampir jatuh tempo dalam tiga hari ke depan.`,
      });
    }
  }, [dueSoonMembersList]);

  const filteredDueSoonMembers = useMemo(() => {
    const q = dueSoonSearch.trim().toLowerCase();
    return dueSoonMembersList.filter((m) => {
      if (dueSoonDayFilter !== 'ALL' && !m.items.some((i) => i.daysRemaining === dueSoonDayFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        m.namaAnggota.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        m.nisNip.toLowerCase().includes(q) ||
        m.kelas.toLowerCase().includes(q) ||
        m.items.some((it) => it.judul.toLowerCase().includes(q) || it.barcode.toLowerCase().includes(q))
      );
    });
  }, [dueSoonMembersList, dueSoonSearch, dueSoonDayFilter]);

  const totalAnggota = anggota.length;
  const anggotaAktif = anggota.filter((a) => a.status === 'AKTIF').length;
  const kunjunganHariIni = kunjungan.filter((k) => k.tanggal === todayStr).length;
  const transaksiHariIni = peminjaman.filter((p) => p.tanggalPinjam === todayStr).length +
    pengembalian.filter((k) => k.tanggalKembali === todayStr).length;

  const totalDendaBelumLunas = denda
    .filter((d) => d.status !== 'LUNAS')
    .reduce((sum, d) => sum + d.sisaDenda, 0);

  // Category distribution
  const kategoriMap: Record<string, number> = {};
  buku.forEach((b) => {
    const kat = resolveBookKategoriName(b, kategori);
    kategoriMap[kat] = (kategoriMap[kat] || 0) + 1;
  });

  // Top borrowed books (overall)
  const bukuBorrowCount: Record<string, number> = {};
  peminjaman.forEach((p) => {
    p.items.forEach((item) => {
      bukuBorrowCount[item.judul] = (bukuBorrowCount[item.judul] || 0) + 1;
    });
  });
  const topBuku = Object.entries(bukuBorrowCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Interactive filter state for Monthly Loan Trend & Popular Books Recharts
  const [trendRangeMonths, setTrendRangeMonths] = useState<6 | 12>(6);
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>('ALL');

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

  // Build monthly loan trend dataset for Recharts
  const monthlyLoanTrendData = useMemo(() => {
    // Determine reference date from latest loan or current date
    let latestDate = new Date();
    peminjaman.forEach((p) => {
      const d = new Date(p.tanggalPinjam);
      if (!isNaN(d.getTime()) && d > latestDate) {
        latestDate = d;
      }
    });

    const monthsList: Array<{
      monthKey: string;
      label: string;
      fullLabel: string;
      totalBukuDipinjam: number;
      totalTransaksi: number;
      totalPengembalian: number;
      topBookTitle: string;
      topBookCount: number;
    }> = [];

    for (let i = trendRangeMonths - 1; i >= 0; i--) {
      const d = new Date(latestDate.getFullYear(), latestDate.getMonth() - i, 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const monthKey = `${yyyy}-${mm}`;
      const label = `${INDONESIAN_MONTHS[d.getMonth()]} '${String(yyyy).slice(-2)}`;
      const fullLabel = `${INDONESIAN_MONTHS[d.getMonth()]} ${yyyy}`;

      const bookCountsInMonth: Record<string, number> = {};
      let totalBukuDipinjam = 0;
      let totalTransaksi = 0;

      peminjaman.forEach((loan) => {
        if ((loan.tanggalPinjam || '').startsWith(monthKey)) {
          totalTransaksi += 1;
        }
        loan.items.forEach((item) => {
          const itemDate = item.tanggalPinjam || loan.tanggalPinjam || '';
          if (itemDate.startsWith(monthKey)) {
            totalBukuDipinjam += 1;
            bookCountsInMonth[item.judul] = (bookCountsInMonth[item.judul] || 0) + 1;
          }
        });
      });

      const totalPengembalian = pengembalian.filter((ret) =>
        (ret.tanggalKembali || '').startsWith(monthKey)
      ).length;

      const sortedMonthBooks = Object.entries(bookCountsInMonth).sort((a, b) => b[1] - a[1]);
      const topBookTitle = sortedMonthBooks[0]?.[0] || 'Belum ada peminjaman';
      const topBookCount = sortedMonthBooks[0]?.[1] || 0;

      monthsList.push({
        monthKey,
        label,
        fullLabel,
        totalBukuDipinjam,
        totalTransaksi,
        totalPengembalian,
        topBookTitle,
        topBookCount,
      });
    }

    return monthsList;
  }, [peminjaman, pengembalian, trendRangeMonths]);

  // Build Popular Books dataset for Recharts (filtered by selected month or all time)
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
          const katNama = matchedBook
            ? resolveBookKategoriName(matchedBook, kategori)
            : 'Koleksi Pustaka';
          counts[key] = {
            judul: item.judul,
            dipinjam: 0,
            kategoriNama: katNama,
            kodeDdc: matchedBook?.klasifikasiDdc || '000',
          };
        }
        counts[key].dipinjam += 1;
      });
    });

    // If no loan records match or database has books with 0 loans, supplement with catalog books so chart is always informative
    const sorted = Object.values(counts)
      .sort((a, b) => b.dipinjam - a.dipinjam)
      .slice(0, 7)
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
        shortTitle:
          entry.judul.length > 26 ? `${entry.judul.slice(0, 24)}…` : entry.judul,
      }));

    return sorted;
  }, [peminjaman, buku, kategori, selectedMonthFilter]);

  const POPULAR_BAR_COLORS = [
    '#2563eb',
    '#4f46e5',
    '#0d9488',
    '#d97706',
    '#7c3aed',
    '#0284c7',
    '#64748b',
  ];

  // Top active members
  const memberBorrowCount: Record<string, { anggotaId: string; nama: string; kelas?: string; count: number }> = {};
  peminjaman.forEach((p) => {
    if (!memberBorrowCount[p.anggotaId]) {
      memberBorrowCount[p.anggotaId] = { anggotaId: p.anggotaId, nama: p.namaAnggota, kelas: p.kelas, count: 0 };
    }
    memberBorrowCount[p.anggotaId].count += p.items.length;
  });
  const topMembers = Object.values(memberBorrowCount)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const role = dbState.currentUser?.role || 'PETUGAS';
  const currentUser = dbState.currentUser;

  return (
    <div className="space-y-6">
      {/* Role-Specific Hero Welcome Banner */}
      {role === 'PIMPINAN' ? (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 text-white p-6 sm:p-7 shadow-lg border border-purple-800/40">
          <div className="relative z-10 max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-semibold">
              <Award className="w-3.5 h-3.5 text-amber-300" />
              <span>Portal Eksekutif Kepala Sekolah • Pengawasan & Akreditasi Mutu</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Dashboard Monitoring Kepala Sekolah
            </h1>
            <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed">
              Selamat datang, <strong>{settings.kepalaSekolah}</strong>. Pantau kinerja operasional, indikator literasi pemustaka, rasio ketercukupan koleksi, dan validasi lembar pengesahan laporan resmi perpustakaan.
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                onClick={() => onNavigate('laporan')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                <BookMarked className="w-4 h-4" />
                <span>Pengesahan & Cetak Laporan Resmi</span>
              </button>
              <button
                onClick={() => onNavigate('katalog')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Search className="w-4 h-4 text-purple-300" />
                <span>Inspeksi Katalog Koleksi (OPAC)</span>
              </button>
              <button
                onClick={() => onNavigate('ruang-baca')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 text-xs font-bold rounded-xl border border-teal-400/40 transition-all cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-teal-300" />
                <span>Ruang Baca Virtual</span>
              </button>
              <button
                onClick={() => onNavigate('logs')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Clock className="w-4 h-4 text-emerald-300" />
                <span>Audit Log Aktivitas Petugas</span>
              </button>
            </div>
          </div>
        </div>
      ) : role === 'PETUGAS' ? (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 text-white p-6 sm:p-7 shadow-lg border border-emerald-800/40">
          <div className="relative z-10 max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Meja Layanan Sirkulasi • Petugas: {settings.pustakawan || currentUser?.nama}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Meja Layanan Sirkulasi & Presensi Kunjungan
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              Fokus operasional harian: Transaksi peminjaman cepat menggunakan barcode scanner, pengembalian, perpanjangan, serta presensi pemustaka di meja depan.
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                onClick={() => onNavigate('sirkulasi')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Transaksi Pinjam / Kembali Cepat</span>
              </button>
              <button
                onClick={() => onNavigate('kunjungan')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-amber-300" />
                <span>Buka Buku Tamu Kiosk</span>
              </button>
              <button
                onClick={() => onNavigate('barcode')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 text-blue-300" />
                <span>Cetak Barcode & Label Buku</span>
              </button>
              <button
                onClick={() => onNavigate('kartu-anggota')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Award className="w-4 h-4 text-teal-300" />
                <span>Cetak Kartu Tanda Anggota (KTA)</span>
              </button>
              <button
                onClick={() => onNavigate('ruang-baca')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-400/20 hover:bg-teal-400/30 text-teal-200 text-xs font-bold rounded-xl border border-teal-400/40 transition-all cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-teal-300" />
                <span>Pengaturan Ruang Baca Virtual</span>
              </button>
              <button
                onClick={() => onNavigate('request-buku')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-xs font-bold rounded-xl border border-amber-400/40 transition-all cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4 text-amber-300" />
                <span>Request Buku ({pendingRequests.length} Baru)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ADMIN Master Hero */
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-900 text-white p-6 sm:p-7 shadow-lg border border-blue-800/40">
          <div className="relative z-10 max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/30 border border-blue-400/40 text-blue-200 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Pusat Kendali Master Sistem • Administrator SMASA</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Pusat Kendali Administrator Master (Full RBAC)
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              Kelola master data buku, otomasi akun Guru/Tendik (NIP) dan Siswa (NIS/NISN), ekspor-impor data, konfigurasi kop surat, dan audit operasional perpustakaan.
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                onClick={() => onNavigate('pengguna')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Kelola Akun & Hak Akses (RBAC)</span>
              </button>
              <button
                onClick={() => onNavigate('ruang-baca')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black rounded-xl shadow-md transition-all cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Pengaturan Ruang Baca Virtual</span>
              </button>
              <button
                onClick={() => onNavigate('request-buku')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>Usulan / Request Buku ({requestBuku.length})</span>
              </button>
              <button
                onClick={() => onNavigate('sirkulasi')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4 text-emerald-300" />
                <span>Sirkulasi Perpustakaan</span>
              </button>
              <button
                onClick={() => onNavigate('pengaturan')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Pengaturan Sistem & Kop Surat</span>
              </button>
              <button
                onClick={() => onNavigate('import-export')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
              >
                <Copy className="w-4 h-4 text-indigo-300" />
                <span>Backup & Import Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Total Judul */}
        <div
          onClick={() => onNavigate('koleksi')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs hover:border-blue-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Judul</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{totalJudul}</div>
          <p className="mt-1 text-[11px] text-slate-500">Koleksi bibliografi terdaftar</p>
        </div>

        {/* Total Eksemplar */}
        <div
          onClick={() => onNavigate('koleksi')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Eksemplar</span>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <Copy className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{totalEksemplar}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className="text-emerald-600 font-bold">{bukuTersedia} ada</span>
            <span>•</span>
            <span className="text-blue-600 font-bold">{bukuDipinjam} dipinjam</span>
          </div>
        </div>

        {/* Buku Terlambat & Hampir Jatuh Tempo */}
        <div
          onClick={() => onNavigate('sirkulasi')}
          className={`bg-white p-4 rounded-xl border shadow-xs transition-all cursor-pointer group ${
            bukuHampirJatuhTempo > 0
              ? 'border-amber-400 ring-2 ring-amber-400/20 hover:border-amber-500'
              : 'border-slate-200/80 hover:border-rose-300'
          } hover:shadow-md`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Jatuh Tempo</span>
            <div className="p-2 rounded-lg bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600">{bukuTerlambat}</span>
            {bukuHampirJatuhTempo > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold animate-pulse">
                +{bukuHampirJatuhTempo} H-3
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-rose-600 font-medium">
            {bukuHampirJatuhTempo > 0
              ? `${dueSoonMembersList.length} anggota hampir jatuh tempo (≤3 hari)`
              : bukuTerlambat > 0
              ? 'Perlu tindakan pengembalian'
              : 'Tidak ada pinjaman terlambat'}
          </p>
        </div>

        {/* Anggota Aktif */}
        <div
          onClick={() => onNavigate('anggota')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Anggota</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{totalAnggota}</div>
          <p className="mt-1 text-[11px] text-slate-500">
            <span className="text-emerald-700 font-bold">{anggotaAktif}</span> aktif terdaftar
          </p>
        </div>

        {/* Kunjungan & Denda */}
        <div
          onClick={() => onNavigate('kunjungan')}
          className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs hover:border-amber-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Kunjungan Hari Ini</span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900">{kunjunganHariIni}</div>
          <p className="mt-1 text-[11px] text-slate-500">
            Denda gantung: <span className="font-bold text-rose-600">Rp{totalDendaBelumLunas.toLocaleString('id-ID')}</span>
          </p>
        </div>
      </div>

      {/* PANEL NOTIFIKASI OTOMATIS: DAFTAR ANGGOTA DENGAN BUKU PINJAMAN HAMPIR JATUH TEMPO (<= 3 HARI KE DEPAN) */}
      <div
        className={`rounded-2xl border p-5 shadow-sm transition-all space-y-4 ${
          dueSoonMembersList.length > 0
            ? 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-amber-300 ring-2 ring-amber-400/25'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-amber-200/70">
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`p-2.5 rounded-2xl shrink-0 ${
                dueSoonMembersList.length > 0
                  ? 'bg-amber-500 text-slate-950 shadow-sm animate-bounce'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  Notifikasi Otomatis: Anggota dengan Pinjaman Hampir Jatuh Tempo (≤ 3 Hari ke Depan)
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide ${
                    dueSoonMembersList.length > 0
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {dueSoonMembersList.length} Anggota • {bukuHampirJatuhTempo} Buku
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Sistem memantau otomatis seluruh transaksi aktif dan memberikan <strong>highlight visual</strong> pada anggota yang batas pengembaliannya jatuh pada <strong>Hari Ini (H-0)</strong> hingga <strong>3 Hari ke Depan (H-3)</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center bg-white/90 p-1 rounded-xl border border-amber-200 text-[11px] font-bold">
              {[
                { id: 'ALL', label: 'Semua (≤3 Hari)' },
                { id: 0, label: 'Hari Ini' },
                { id: 1, label: 'H-1 (Besok)' },
                { id: 2, label: 'H-2' },
                { id: 3, label: 'H-3' },
              ].map((btn) => (
                <button
                  key={String(btn.id)}
                  type="button"
                  onClick={() => setDueSoonDayFilter(btn.id as any)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    dueSoonDayFilter === btn.id
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('sirkulasi')}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-amber-400" />
              <span>Proses Perpanjangan / Kembali</span>
            </button>
          </div>
        </div>

        {dueSoonMembersList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dueSoonSearch}
                onChange={(e) => setDueSoonSearch(e.target.value)}
                placeholder="Cari nama anggota, NIS/NIP, kelas, atau judul buku hampir jatuh tempo..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs focus:outline-amber-500"
              />
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold border border-rose-200">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" /> Hari Ini / Besok (Sangat Mendesak)
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold border border-amber-300">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> 2–3 Hari Lagi (Peringatan Dini)
              </span>
            </div>
          </div>
        )}

        {filteredDueSoonMembers.length === 0 ? (
          <div className="p-6 rounded-xl bg-emerald-50/60 border border-emerald-200 text-center space-y-1">
            <CheckCircle className="w-7 h-7 text-emerald-600 mx-auto" />
            <div className="text-xs font-bold text-emerald-900">
              {dueSoonMembersList.length === 0
                ? 'Tidak ada anggota dengan pinjaman yang hampir jatuh tempo dalam 3 hari ke depan.'
                : 'Tidak ada anggota yang cocok dengan filter pencarian di atas.'}
            </div>
            <p className="text-[11px] text-emerald-700">
              Seluruh jadwal pengembalian buku terpantau aman.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-96 overflow-y-auto pr-1">
            {filteredDueSoonMembers.map((member) => {
              const isUrgent = member.minDaysRemaining <= 1;
              const waNum = formatWaNumber(member.noHp);
              const booksSummary = member.items
                .map(
                  (it) =>
                    `- *${it.judul}* (${it.barcode}) — Jatuh Tempo: ${it.tanggalJatuhTempo} (${
                      it.daysRemaining === 0 ? 'HARI INI' : `${it.daysRemaining} hari lagi`
                    })`
                )
                .join('\n');
              const waMessage = `Halo *${member.namaAnggota}* (${member.kelas}),\nKami dari *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}* mengingatkan bahwa pinjaman buku berikut hampir jatuh tempo:\n\n${booksSummary}\n\nMohon segera dikembalikan atau diperpanjang melalui Layanan Mandiri sebelum terlambat. Terima kasih.`;
              const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(waMessage)}`;

              return (
                <div
                  key={`${member.anggotaId}-${member.nomorAnggota}`}
                  className={`p-4 rounded-2xl border-2 transition-all flex flex-col justify-between gap-3 shadow-xs ${
                    isUrgent
                      ? 'bg-gradient-to-br from-rose-50 via-amber-50/80 to-white border-rose-400 ring-2 ring-rose-400/20'
                      : 'bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 border-amber-400 ring-1 ring-amber-400/20'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* Member Header with Visual Highlight Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              isUrgent ? 'bg-rose-600 animate-ping' : 'bg-amber-500 animate-pulse'
                            }`}
                          />
                          <h4 className="text-xs font-black text-slate-900 truncate" title={member.namaAnggota}>
                            {member.namaAnggota}
                          </h4>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                          {member.kelas} • <span className="font-mono">{member.nisNip !== '-' ? member.nisNip : member.nomorAnggota}</span>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider shrink-0 border shadow-2xs ${
                          member.minDaysRemaining === 0
                            ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
                            : member.minDaysRemaining === 1
                            ? 'bg-orange-500 text-white border-orange-600'
                            : 'bg-amber-400 text-slate-950 border-amber-500'
                        }`}
                      >
                        {member.minDaysRemaining === 0
                          ? 'Jatuh Tempo Hari Ini!'
                          : `H-${member.minDaysRemaining} (${member.minDaysRemaining} Hari Lagi)`}
                      </span>
                    </div>

                    {/* Borrowed Books List for this Member */}
                    <div className="space-y-1.5 pt-2 border-t border-amber-200/80">
                      {member.items.map((item, idx) => (
                        <div
                          key={`${item.loanId}-${item.barcode}-${idx}`}
                          className="p-2 rounded-xl bg-white/90 border border-amber-200/90 text-[11px] space-y-0.5"
                        >
                          <div className="font-bold text-slate-900 line-clamp-1" title={item.judul}>
                            {item.judul}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-600 font-mono">
                            <span>Barcode: {item.barcode}</span>
                            <span
                              className={`font-bold ${
                                item.daysRemaining <= 1 ? 'text-rose-700' : 'text-amber-800'
                              }`}
                            >
                              Tempo: {item.tanggalJatuhTempo}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions per Highlighted Member */}
                  <div className="pt-2 border-t border-amber-200/70 flex items-center justify-between gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                      title="Kirim Pengingat Jatuh Tempo via WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Ingatkan WA</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onNavigate('sirkulasi')}
                      className="py-1.5 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Buka Sirkulasi
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recharts Section: Monthly Loan Trend & Most Popular Books */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Grafik Tren Peminjaman Buku Bulanan */}
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  <span>Grafik Tren Peminjaman Buku Bulanan</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Perbandingan jumlah eksemplar dipinjam, transaksi sirkulasi, dan buku terpopuler tiap bulan (Klik titik bulan untuk filter buku populer)
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setTrendRangeMonths(6)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    trendRangeMonths === 6
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  6 Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setTrendRangeMonths(12)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    trendRangeMonths === 12
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  12 Bulan
                </button>
              </div>
            </div>

            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={monthlyLoanTrendData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  onClick={(state: any) => {
                    if (state && state.activePayload && state.activePayload[0]?.payload?.monthKey) {
                      const clickedMonth = state.activePayload[0].payload.monthKey;
                      setSelectedMonthFilter((prev) => (prev === clickedMonth ? 'ALL' : clickedMonth));
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="colorBukuDipinjam" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const data = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1.5 max-w-xs">
                          <div className="font-bold text-blue-300 border-b border-slate-700 pb-1 flex items-center justify-between gap-3">
                            <span>Periode {data.fullLabel}</span>
                            <span className="font-mono text-[10px] text-slate-400">{data.monthKey}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Buku Dipinjam:</span>
                            <span className="font-bold text-white">{data.totalBukuDipinjam} Eksemplar</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Transaksi Pinjam:</span>
                            <span className="font-bold text-indigo-300">{data.totalTransaksi} Transaksi</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-300">Buku Dikembalikan:</span>
                            <span className="font-bold text-emerald-300">{data.totalPengembalian} Eksemplar</span>
                          </div>
                          <div className="pt-1 border-t border-slate-700/80 text-[11px]">
                            <span className="text-amber-300 font-semibold block">Buku Terpopuler Bulan Ini:</span>
                            <span className="text-slate-100 line-clamp-1">
                              {data.topBookTitle} {data.topBookCount > 0 ? `(${data.topBookCount}x dipinjam)` : ''}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    iconType="circle"
                  />
                  <Area
                    type="monotone"
                    dataKey="totalBukuDipinjam"
                    name="Total Buku Dipinjam"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorBukuDipinjam)"
                    activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff', fill: '#1d4ed8' }}
                  />
                  <Bar
                    dataKey="totalPengembalian"
                    name="Buku Dikembalikan"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    barSize={18}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>
                Total Sirkulasi ({trendRangeMonths} Bulan):{' '}
                <strong className="text-slate-900">
                  {monthlyLoanTrendData.reduce((acc, m) => acc + m.totalBukuDipinjam, 0)} Eksemplar
                </strong>
              </span>
            </div>
            {selectedMonthFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMonthFilter('ALL')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
              >
                Reset Filter Bulan ({selectedMonthFilter})
              </button>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Grafik Peringkat Buku Paling Populer (Recharts Horizontal Bar) */}
        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-500" />
                  <span>Grafik Buku Paling Populer</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Frekuensi peminjaman tertinggi berdasarkan judul koleksi
                </p>
              </div>

              <select
                value={selectedMonthFilter}
                onChange={(e) => setSelectedMonthFilter(e.target.value)}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-blue-500 self-start sm:self-auto"
              >
                <option value="ALL">Semua Periode</option>
                {monthlyLoanTrendData.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    Bulan {m.fullLabel}
                  </option>
                ))}
              </select>
            </div>

            {popularBooksChartData.length > 0 ? (
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={popularBooksChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortTitle"
                      width={135}
                      tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const item = payload[0].payload;
                        return (
                          <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1 max-w-xs">
                            <div className="text-[10px] font-mono text-amber-300">
                              Peringkat #{item.rank} · DDC {item.kodeDdc}
                            </div>
                            <div className="font-bold text-white leading-snug">{item.judul}</div>
                            <div className="text-slate-300 text-[11px]">Kategori: {item.kategoriNama}</div>
                            <div className="pt-1 border-t border-slate-700 flex justify-between items-center">
                              <span className="text-slate-300">Total Dipinjam:</span>
                              <span className="font-extrabold text-emerald-300">{item.dipinjam} Kali</span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="dipinjam" name="Frekuensi Pinjam" radius={[0, 6, 6, 0]} barSize={18}>
                      {popularBooksChartData.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={POPULAR_BAR_COLORS[index % POPULAR_BAR_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-72 flex flex-col items-center justify-center text-center text-slate-400 text-xs space-y-2">
                <BookOpen className="w-8 h-8 text-slate-300" />
                <p>Belum ada transaksi peminjaman pada periode bulan yang dipilih.</p>
                {selectedMonthFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonthFilter('ALL')}
                    className="px-3 py-1.5 bg-blue-50 text-blue-700 font-semibold rounded-lg hover:bg-blue-100 cursor-pointer"
                  >
                    Tampilkan Semua Periode
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 truncate pr-2">
              Terpopuler #1:{' '}
              <strong className="text-slate-800">
                {popularBooksChartData[0]?.judul || '-'}
              </strong>
            </span>
            <button
              onClick={() => onNavigate('laporan')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 shrink-0 cursor-pointer"
            >
              Detail Laporan &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Charts & Analytical Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Kategori Buku Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-blue-600" />
                <span>Distribusi Judul per Kategori</span>
              </h3>
              <span className="text-[11px] text-slate-500">{Object.keys(kategoriMap).length} Kategori</span>
            </div>
            <div className="mt-4 space-y-3">
              {Object.entries(kategoriMap).map(([kat, count]) => {
                const percent = Math.round((count / (totalJudul || 1)) * 100);
                return (
                  <div key={kat} className="text-xs">
                    <div className="flex justify-between font-medium text-slate-700 mb-1">
                      <span className="truncate pr-2">{kat}</span>
                      <span className="font-bold text-slate-900">{count} ({percent}%)</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="pt-4 border-t border-slate-100 mt-4 text-right">
            <button
              onClick={() => onNavigate('koleksi')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Lihat Seluruh Koleksi &rarr;
            </button>
          </div>
        </div>

        {/* Buku Terpopuler */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>Buku Paling Sering Dipinjam</span>
              </h3>
              <span className="text-[11px] text-slate-500">Top 5</span>
            </div>
            <div className="mt-4 space-y-3">
              {topBuku.length > 0 ? (
                topBuku.map(([judul, count], idx) => (
                  <div key={judul} className="flex items-center justify-between gap-3 text-xs p-2 rounded-lg bg-slate-50">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[10px] shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-slate-800 truncate" title={judul}>
                        {judul}
                      </span>
                    </div>
                    <span className="font-bold text-blue-700 shrink-0">{count}x pinjam</span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Belum ada riwayat transaksi peminjaman.
                </div>
              )}
            </div>
          </div>
          <div className="pt-4 border-t border-slate-100 mt-4 text-right">
            <button
              onClick={() => onNavigate('sirkulasi')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Buka Sirkulasi Peminjaman &rarr;
            </button>
          </div>
        </div>

        {/* Anggota Paling Aktif */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>Anggota Paling Aktif Membaca</span>
              </h3>
              <span className="text-[11px] text-slate-500">Peringkat Siswa</span>
            </div>
            <div className="mt-4 space-y-3">
              {topMembers.length > 0 ? (
                topMembers.map((m, idx) => {
                  const isDueSoon =
                    dueSoonMemberIds.has(m.anggotaId) ||
                    dueSoonMemberIds.has(m.nama.toLowerCase());
                  const memberDueAlert = dueSoonMembersList.find(
                    (d) =>
                      d.anggotaId === m.anggotaId ||
                      d.namaAnggota.toLowerCase() === m.nama.toLowerCase()
                  );
                  return (
                    <div
                      key={`${m.anggotaId}-${m.nama}`}
                      className={`flex items-center justify-between gap-3 text-xs p-2.5 rounded-xl border transition-all ${
                        isDueSoon
                          ? 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-400/40 shadow-2xs'
                          : 'bg-slate-50 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full font-bold flex items-center justify-center text-[10px] shrink-0 ${
                            isDueSoon
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-800 truncate">{m.nama}</span>
                            {isDueSoon && memberDueAlert && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-200 text-amber-950 border border-amber-400 text-[9px] font-black uppercase shrink-0">
                                {memberDueAlert.minDaysRemaining === 0
                                  ? 'Tempo Hari Ini'
                                  : `H-${memberDueAlert.minDaysRemaining} Tempo`}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">{m.kelas || 'Guru / Tendik'}</div>
                        </div>
                      </div>
                      <span className="font-bold text-emerald-700 shrink-0">{m.count} buku</span>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Belum ada data peminjaman anggota.
                </div>
              )}
            </div>
          </div>
          <div className="pt-4 border-t border-slate-100 mt-4 text-right">
            <button
              onClick={() => onNavigate('anggota')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Kelola Anggota &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Live Panel: Hasil Request / Usulan Buku dari Display Publik & Dashboard User */}
      <div className="bg-white p-5 rounded-2xl border border-indigo-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900">
                  Daftar Request / Usulan Buku Pemustaka (Display Publik & Dashboard User)
                </h3>
                {pendingRequests.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                    {pendingRequests.length} Menunggu Verifikasi
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Menampilkan usulan buku terbaru yang dikirimkan siswa, guru, atau pengunjung perpustakaan secara real-time.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('request-buku')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Kelola Semua Request ({requestBuku.length})</span>
          </button>
        </div>

        {requestBuku.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Belum ada data usulan buku dari pemustaka.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {requestBuku.slice(0, 6).map((req) => (
              <div
                key={req.id}
                className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-white hover:border-indigo-300 transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                      {req.nomorRequest}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        req.status === 'MENUNGGU'
                          ? 'bg-amber-100 text-amber-800'
                          : req.status === 'DISETUJUI'
                          ? 'bg-blue-100 text-blue-800'
                          : req.status === 'TERSEDIA'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <h4 className="text-xs font-black text-slate-900 line-clamp-1" title={req.judulBuku}>
                    {req.judulBuku}
                  </h4>
                  <p className="text-[11px] text-slate-600 truncate">
                    {req.pengarang || 'Penulis tidak dicantumkan'} • {req.kategoriUsulan || 'Umum'}
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60 flex items-center justify-between">
                    <span className="truncate">
                      Oleh: <strong className="text-slate-700">{req.namaPengusul}</strong> ({req.jenisPemustaka})
                    </span>
                    <span className="text-[10px] text-indigo-600 font-semibold shrink-0 ml-1">
                      {req.sumberRequest === 'PORTAL_PUBLIK' ? 'Display Publik' : 'Dashboard User'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200/60">
                  <span className="text-[10px] text-slate-400">{req.tanggal}</span>
                  <div className="flex items-center gap-1">
                    {req.status === 'MENUNGGU' && (
                      <>
                        <button
                          onClick={() =>
                            handleQuickStatusRequest(req.id, req.judulBuku, req.namaPengusul, 'DISETUJUI')
                          }
                          title="Setujui Usulan"
                          className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Setujui</span>
                        </button>
                        <button
                          onClick={() =>
                            handleQuickStatusRequest(req.id, req.judulBuku, req.namaPengusul, 'DITOLAK')
                          }
                          title="Tolak Usulan"
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    {req.status === 'DISETUJUI' && (
                      <button
                        onClick={() =>
                          handleQuickStatusRequest(req.id, req.judulBuku, req.namaPengusul, 'TERSEDIA')
                        }
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle className="w-3 h-3" />
                        <span>Tandai Tersedia</span>
                      </button>
                    )}
                    <button
                      onClick={() => onNavigate('request-buku')}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                    >
                      Detail
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Action Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Aksi Cepat Pustakawan</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <button
            onClick={() => onNavigate('koleksi')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-center gap-1.5"
          >
            <PlusCircle className="w-5 h-5 text-blue-600" />
            <span className="text-xs font-bold text-slate-800">Tambah Buku</span>
          </button>
          <button
            onClick={() => onNavigate('barcode')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 transition-all text-center gap-1.5"
          >
            <Printer className="w-5 h-5 text-indigo-600" />
            <span className="text-xs font-bold text-slate-800">Cetak Label DDC</span>
          </button>
          <button
            onClick={() => onNavigate('kartu-anggota')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-all text-center gap-1.5"
          >
            <Users className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-bold text-slate-800">Cetak KTA</span>
          </button>
          <button
            onClick={() => onNavigate('sirkulasi')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 transition-all text-center gap-1.5"
          >
            <ArrowLeftRight className="w-5 h-5 text-amber-600" />
            <span className="text-xs font-bold text-slate-800">Kembalikan Buku</span>
          </button>
          <button
            onClick={() => onNavigate('laporan')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 hover:border-purple-400 hover:bg-purple-50/50 transition-all text-center gap-1.5"
          >
            <BookOpen className="w-5 h-5 text-purple-600" />
            <span className="text-xs font-bold text-slate-800">Laporan Bulanan</span>
          </button>
          <button
            onClick={() => onNavigate('test-runner')}
            className="flex flex-col items-center justify-center p-3 rounded-xl border border-emerald-300 bg-emerald-50/30 hover:bg-emerald-100/50 transition-all text-center gap-1.5"
          >
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-bold text-emerald-800">Uji 20 Skenario</span>
          </button>
        </div>
      </div>
    </div>
  );
};
