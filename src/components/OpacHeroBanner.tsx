import React, { useMemo } from 'react';
import { BookOpen, Eye, Trophy, Layers } from 'lucide-react';
import { Buku, Eksemplar, Peminjaman } from '../types';
import { hasRealBookCover } from './BookCover';

const DDC_CLASS_LABELS: Record<string, string> = {
  '0': 'Karya Umum & Komputer',
  '1': 'Filsafat & Psikologi',
  '2': 'Agama & Budi Pekerti',
  '3': 'Ilmu Sosial',
  '4': 'Bahasa & Linguistik',
  '5': 'Sains Murni / IPA',
  '6': 'Teknologi & Terapan',
  '7': 'Kesenian & Olahraga',
  '8': 'Kesusastraan & Novel',
  '9': 'Sejarah & Geografi',
};

interface OpacHeroBannerProps {
  buku: Buku[];
  filteredCount: number;
  eksemplar: Eksemplar[];
  peminjaman?: Peminjaman[];
  schoolName?: string;
  onSelectTopBook?: (book: Buku) => void;
  onSelectTopDdc?: (ddcDigit: string) => void;
  actionBar?: React.ReactNode;
}

export const OpacHeroBanner: React.FC<OpacHeroBannerProps> = ({
  buku,
  filteredCount,
  eksemplar,
  peminjaman = [],
  schoolName = 'Perpustakaan SMA Negeri 1 Kudus',
  onSelectTopBook,
  onSelectTopDdc,
  actionBar,
}) => {
  const stats = useMemo(() => {
    const loanCountsByBook: Record<string, number> = {};
    let totalLoans = 0;

    for (const pj of peminjaman) {
      if (Array.isArray(pj.items) && pj.items.length > 0) {
        for (const item of pj.items) {
          const weight = 1 + (item.jumlahPerpanjangan || 0);
          totalLoans += weight;
          if (item?.bukuId) {
            loanCountsByBook[item.bukuId] = (loanCountsByBook[item.bukuId] || 0) + weight;
          }
        }
      } else if (pj.jumlahBuku > 0) {
        totalLoans += pj.jumlahBuku;
      }
    }

    const copyCountsByBook: Record<string, number> = {};
    let availableCopies = 0;
    for (const ex of eksemplar) {
      if (ex?.bukuId) {
        copyCountsByBook[ex.bukuId] = (copyCountsByBook[ex.bukuId] || 0) + 1;
      }
      if (ex.status === 'TERSEDIA') {
        availableCopies += 1;
      }
    }

    // Buku Terpopuler: prioritaskan buku dengan peminjaman terbanyak, jika belum ada peminjaman pilih foto asli + eksemplar terbanyak
    let topBook: Buku | null = null;
    let topBookLoans = 0;
    let topBookCopies = 0;

    for (const b of buku) {
      const loans = loanCountsByBook[b.id] || 0;
      const copies = copyCountsByBook[b.id] || 0;
      if (!topBook) {
        topBook = b;
        topBookLoans = loans;
        topBookCopies = copies;
        continue;
      }
      if (loans > topBookLoans) {
        topBook = b;
        topBookLoans = loans;
        topBookCopies = copies;
      } else if (loans === topBookLoans) {
        const curCover = hasRealBookCover(b.coverUrl) ? 1 : 0;
        const bestCover = hasRealBookCover(topBook.coverUrl) ? 1 : 0;
        if (curCover > bestCover || (curCover === bestCover && copies > topBookCopies)) {
          topBook = b;
          topBookLoans = loans;
          topBookCopies = copies;
        }
      }
    }

    // DDC Terfavorit: hitung berdasarkan peminjaman per kelas DDC, fallback ke jumlah judul per kelas DDC
    const ddcLoanCounts: Record<string, number> = {};
    const ddcBookCounts: Record<string, number> = {};

    for (const b of buku) {
      const firstDigit = (b.klasifikasiDdc || '').trim().charAt(0);
      if (firstDigit >= '0' && firstDigit <= '9') {
        ddcBookCounts[firstDigit] = (ddcBookCounts[firstDigit] || 0) + 1;
        const loans = loanCountsByBook[b.id] || 0;
        if (loans > 0) {
          ddcLoanCounts[firstDigit] = (ddcLoanCounts[firstDigit] || 0) + loans;
        }
      }
    }

    let topDdcDigit = '0';
    let topDdcCount = 0;
    let topDdcByLoans = false;

    const loanEntries = Object.entries(ddcLoanCounts).sort((a, b) => b[1] - a[1]);
    if (loanEntries.length > 0 && loanEntries[0][1] > 0) {
      topDdcDigit = loanEntries[0][0];
      topDdcCount = loanEntries[0][1];
      topDdcByLoans = true;
    } else {
      const bookEntries = Object.entries(ddcBookCounts).sort((a, b) => b[1] - a[1]);
      if (bookEntries.length > 0) {
        topDdcDigit = bookEntries[0][0];
        topDdcCount = bookEntries[0][1];
      }
    }

    return {
      totalLoans,
      availableCopies,
      topBook,
      topBookLoans,
      topBookCopies,
      topDdc: {
        digit: topDdcDigit,
        name: DDC_CLASS_LABELS[topDdcDigit] || 'Karya Umum & Komputer',
        count: topDdcCount,
        byLoans: topDdcByLoans,
      },
    };
  }, [buku, eksemplar, peminjaman]);

  return (
    <div className="space-y-5">
      {/* 1. SLEEK INSTITUTIONAL ROYAL-BLUE HERO HEADER */}
      <div className="bg-gradient-to-br from-[#092C61] via-[#0E4391] to-[#1458B5] rounded-2xl p-5 sm:p-7 text-white shadow-lg border border-blue-900/20 relative overflow-hidden">
        {/* Subtle Architectural Glows */}
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-sky-300/12 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-16 w-52 h-52 rounded-full bg-blue-300/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-5">
          {/* Full-width Title & Description Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="text-[11px] sm:text-xs font-semibold text-blue-200 tracking-wide">
                OPAC · Online Public Access Catalog · {schoolName}
              </div>
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white leading-tight text-balance">
                Katalog OPAC &amp; Koleksi Buku Perpustakaan
              </h2>
              <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed max-w-2xl">
                Telusuri koleksi buku fisik, buku pelajaran, karya fiksi &amp; sastra, sains, sejarah, serta referensi perpustakaan berdasarkan kategori, klasifikasi DDC, atau ketersediaan rak. Klik pada cover buku untuk melihat detail lengkap &amp; lokasi rak.
              </p>
            </div>

            {/* Clean Quick Summary Indicator on Desktop */}
            <div className="hidden md:flex items-center gap-4 shrink-0 text-right border-l border-white/15 pl-5">
              <div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                  {buku.length.toLocaleString('id-ID')}
                </div>
                <div className="text-[11px] text-blue-200 font-medium mt-1">Total Judul Tersedia</div>
              </div>
            </div>
          </div>

          {actionBar && (
            <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-2">
              {actionBar}
            </div>
          )}
        </div>
      </div>

      {/* 2. CRISP 4-COLUMN INSTITUTIONAL WHITE KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Card 1: Total Koleksi */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Total Koleksi</div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
              {buku.length.toLocaleString('id-ID')}
            </div>
            <div className="text-[11px] text-blue-700 font-medium truncate">
              {filteredCount.toLocaleString('id-ID')} tampil di filter
            </div>
          </div>
        </div>

        {/* Card 2: Total Peminjaman */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Eye className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Total Peminjaman</div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
              {stats.totalLoans.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-semibold text-slate-500">kali</span>
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {stats.availableCopies.toLocaleString('id-ID')} eksemplar tersedia
            </div>
          </div>
        </div>

        {/* Card 3: Buku Terpopuler */}
        <button
          type="button"
          onClick={
            stats.topBook && onSelectTopBook
              ? () => onSelectTopBook(stats.topBook!)
              : undefined
          }
          className={`bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5 text-left transition-all ${
            stats.topBook && onSelectTopBook
              ? 'hover:shadow-md hover:border-emerald-300 cursor-pointer'
              : 'cursor-default'
          }`}
          title={stats.topBook ? stats.topBook.judul : 'Belum ada data'}
        >
          <div className="w-11 h-11 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-slate-500 truncate">Buku Terpopuler</div>
            <div className="text-sm font-extrabold text-slate-900 truncate leading-snug mt-0.5">
              {stats.topBook ? stats.topBook.judul : 'Belum Ada Data'}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium truncate">
              {stats.topBook
                ? stats.topBookLoans > 0
                  ? `${stats.topBookLoans.toLocaleString('id-ID')} kali dipinjam`
                  : `${stats.topBookCopies.toLocaleString('id-ID')} eksemplar koleksi`
                : 'Tersedia di rak'}
            </div>
          </div>
        </button>

        {/* Card 4: DDC Terfavorit */}
        <button
          type="button"
          onClick={
            onSelectTopDdc
              ? () => onSelectTopDdc(stats.topDdc.digit)
              : undefined
          }
          className={`bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3.5 text-left transition-all ${
            onSelectTopDdc
              ? 'hover:shadow-md hover:border-violet-300 cursor-pointer'
              : 'cursor-default'
          }`}
          title={stats.topDdc.name}
        >
          <div className="w-11 h-11 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-slate-500 truncate">DDC Terfavorit</div>
            <div className="text-sm font-extrabold text-slate-900 truncate leading-snug mt-0.5">
              {stats.topDdc.name}
            </div>
            <div className="text-[11px] text-violet-700 font-medium truncate">
              {stats.topDdc.byLoans
                ? `${stats.topDdc.count.toLocaleString('id-ID')} peminjaman aktif`
                : `${stats.topDdc.count.toLocaleString('id-ID')} judul koleksi`}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
