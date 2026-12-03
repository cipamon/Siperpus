import React, { useState, useMemo } from 'react';
import {
  X,
  BarChart3,
  Trophy,
  History,
  Download,
  BookOpen,
  Calendar,
  Layers,
  Sparkles,
  Users,
  Eye,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { RuangBacaBookStat, RuangBacaReadLog, Settings } from '../types';
import { DDC_MAIN_CLASSES } from '../utils/ddcHelper';

interface RuangBacaStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings?: Settings;
  totalCatalogBooks: number;
  onOpenBookReader?: (bookId: string) => void;
  onResetStats?: () => void;
  isAdmin?: boolean;
}

export const RuangBacaStatsModal: React.FC<RuangBacaStatsModalProps> = ({
  isOpen,
  onClose,
  settings,
  totalCatalogBooks,
  onOpenBookReader,
  onResetStats,
  isAdmin = false,
}) => {
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'logs' | 'ddc'>('leaderboard');
  const [confirmReset, setConfirmReset] = useState(false);

  const readStatsMap: Record<string, RuangBacaBookStat> = settings?.ruangBacaReadStats || {};
  const readLogs: RuangBacaReadLog[] = Array.isArray(settings?.ruangBacaReadLogs)
    ? settings.ruangBacaReadLogs
    : [];

  const statList: RuangBacaBookStat[] = Object.values(readStatsMap);
  const totalReads = statList.reduce((acc, curr) => acc + (curr.readCount || 0), 0);

  // Sorted leaderboard of books
  const sortedLeaderboard = [...statList].sort((a, b) => (b.readCount || 0) - (a.readCount || 0));

  // Max reads for progress bar calculation
  const maxReadCount = sortedLeaderboard.length > 0 ? sortedLeaderboard[0].readCount : 1;

  // Compute DDC distribution
  const ddcDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    DDC_MAIN_CLASSES.forEach((c) => {
      counts[c.code] = 0;
    });

    statList.forEach((st) => {
      const code = String(st.ddc || '000').trim();
      const firstDigit = code.charAt(0);
      const mainClass = `${firstDigit}00`;
      if (counts[mainClass] !== undefined) {
        counts[mainClass] += st.readCount || 0;
      } else {
        counts['000'] += st.readCount || 0;
      }
    });

    return DDC_MAIN_CLASSES.map((c) => ({
      ...c,
      count: counts[c.code] || 0,
      percentage: totalReads > 0 ? Math.round(((counts[c.code] || 0) / totalReads) * 100) : 0,
    })).sort((a, b) => b.count - a.count);
  }, [statList, totalReads]);

  if (!isOpen) return null;

  // Export to Excel
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Leaderboard
    const leaderboardRows = sortedLeaderboard.map((item, idx) => ({
      Peringkat: idx + 1,
      'Judul Buku Digital': item.bookTitle,
      'Klasifikasi DDC': item.ddc || '-',
      Kategori: item.category || '-',
      'Jumlah Akses / Dibaca': item.readCount,
      'Akses Terakhir': item.lastReadAt ? new Date(item.lastReadAt).toLocaleString('id-ID') : '-',
    }));
    const ws1 = XLSX.utils.json_to_sheet(leaderboardRows);
    XLSX.utils.book_append_sheet(wb, ws1, 'Peringkat E-Book Terpopuler');

    // Sheet 2: Read Activity Logs
    const logRows = readLogs.map((log, idx) => ({
      No: idx + 1,
      'Waktu Akses': new Date(log.accessedAt).toLocaleString('id-ID'),
      'Nama Pemustaka': log.readerName || '-',
      Role: log.readerRole || '-',
      'Judul E-Book': log.bookTitle,
      'Klasifikasi DDC': log.ddc || '-',
      Kategori: log.category || '-',
    }));
    const ws2 = XLSX.utils.json_to_sheet(logRows);
    XLSX.utils.book_append_sheet(wb, ws2, 'Riwayat Pembacaan');

    // Sheet 3: DDC Distribution
    const ddcRows = ddcDistribution.map((d) => ({
      'Kode DDC': d.code,
      'Bidang Ilmu': d.name,
      'Deskripsi Cakupan': d.description,
      'Total Akses / Pembacaan': d.count,
      'Persentase Minat': `${d.percentage}%`,
    }));
    const ws3 = XLSX.utils.json_to_sheet(ddcRows);
    XLSX.utils.book_append_sheet(wb, ws3, 'Distribusi DDC');

    const fileName = `Laporan_Statistik_Akses_Ruang_Baca_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header Modal */}
        <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shadow-xs">
              <BarChart3 className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-900/80 text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Statistik &amp; Analitik Literasi Digital</span>
              </div>
              <h3 className="font-black text-sm sm:text-base text-white">
                Statistik Akses &amp; Pembacaan Ruang Baca Virtual
              </h3>
              <p className="text-[11px] text-slate-300">
                Data real-time buku yang paling sering diakses, dibaca, dan riwayat aktivitas pemustaka
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Unduh laporan statistik pembacaan dalam format Excel"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Ekspor Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 4 Quick Stat Summary Cards */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Total Pembacaan
            </span>
            <div className="text-xl sm:text-2xl font-black text-blue-600 mt-0.5">
              {totalReads.toLocaleString('id-ID')}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">Kali dibuka &amp; dibaca</span>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Judul Pernah Dibaca
            </span>
            <div className="text-xl sm:text-2xl font-black text-indigo-600 mt-0.5">
              {statList.length.toLocaleString('id-ID')}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">
              Dari {totalCatalogBooks} judul koleksi
            </span>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Buku Peringkat #1
            </span>
            <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5 truncate">
              {sortedLeaderboard[0]?.bookTitle || '-'}
            </div>
            <span className="text-[10px] text-emerald-600 font-bold">
              {sortedLeaderboard[0] ? `${sortedLeaderboard[0].readCount}x dibaca` : 'Belum ada data'}
            </span>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              DDC Terfavorit
            </span>
            <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5 truncate">
              {ddcDistribution[0]?.name || '-'}
            </div>
            <span className="text-[10px] text-purple-600 font-bold">
              {ddcDistribution[0]?.count || 0}x pembacaan ({ddcDistribution[0]?.percentage || 0}%)
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 pt-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={`px-3.5 py-2 font-bold text-xs rounded-t-xl border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'leaderboard'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>E-Book Terpopuler ({sortedLeaderboard.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3.5 py-2 font-bold text-xs rounded-t-xl border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'logs'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4 text-indigo-500" />
              <span>Riwayat Aktivitas Baca ({readLogs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('ddc')}
              className={`px-3.5 py-2 font-bold text-xs rounded-t-xl border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'ddc'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-4 h-4 text-purple-500" />
              <span>Distribusi DDC (000-900)</span>
            </button>
          </div>

          {isAdmin && onResetStats && (
            <div className="pb-2">
              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-rose-600 font-bold">Yakin reset?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetStats();
                      setConfirmReset(false);
                    }}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold"
                  >
                    Ya, Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-500 hover:text-rose-600 text-[11px] font-semibold transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Statistik</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tab 1: Leaderboard Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {activeTab === 'leaderboard' && (
            <div className="space-y-3">
              {sortedLeaderboard.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500 space-y-2">
                  <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="font-bold text-xs text-slate-700">Belum ada aktivitas pembacaan tercatat</p>
                  <p className="text-[11px]">
                    Saat pemustaka mengklik tombol "Baca Online" pada salah satu buku, sistem otomatis mencatat statistik akses di sini.
                  </p>
                </div>
              ) : (
                sortedLeaderboard.map((book, idx) => {
                  const rank = idx + 1;
                  const percent = Math.round((book.readCount / maxReadCount) * 100);
                  const isTop3 = rank <= 3;
                  const rankBadgeBg =
                    rank === 1
                      ? 'bg-amber-400 text-amber-950 font-black ring-2 ring-amber-300'
                      : rank === 2
                      ? 'bg-slate-300 text-slate-900 font-black ring-2 ring-slate-200'
                      : rank === 3
                      ? 'bg-amber-700 text-white font-black ring-2 ring-amber-600'
                      : 'bg-slate-100 text-slate-700 font-bold';

                  return (
                    <div
                      key={book.bookId}
                      className="p-3.5 bg-white border border-slate-200 hover:border-blue-400 rounded-2xl shadow-2xs hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs shrink-0 shadow-xs ${rankBadgeBg}`}
                        >
                          #{rank}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                            {book.bookTitle}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                            {book.ddc && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-mono font-bold text-[10px]">
                                DDC {book.ddc}
                              </span>
                            )}
                            {book.category && (
                              <span className="text-slate-600 truncate">{book.category}</span>
                            )}
                            <span className="text-slate-400">•</span>
                            <span>
                              Terakhir dibaca:{' '}
                              {book.lastReadAt
                                ? new Date(book.lastReadAt).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '-'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                        <div className="text-right min-w-[90px]">
                          <div className="text-sm font-black text-blue-700 flex items-center justify-end gap-1">
                            <Eye className="w-3.5 h-3.5" />
                            <span>{book.readCount}x</span>
                          </div>
                          <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1 ml-auto">
                            <div
                              className={`h-full rounded-full ${
                                isTop3 ? 'bg-amber-500' : 'bg-blue-600'
                              }`}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>

                        {onOpenBookReader && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenBookReader(book.bookId);
                            }}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 transition-colors cursor-pointer"
                            title="Buka dan baca buku ini sekarang"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 2: Activity Logs */}
          {activeTab === 'logs' && (
            <div className="space-y-2">
              {readLogs.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500">
                  <p className="font-bold text-xs text-slate-700">Belum ada riwayat aktivitas baca tercatat</p>
                </div>
              ) : (
                readLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 bg-white border border-slate-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                        <BookOpen className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{log.bookTitle}</p>
                        <p className="text-[10px] text-slate-500">
                          Oleh: <strong>{log.readerName}</strong> ({log.readerRole}) •{' '}
                          {log.ddc ? `DDC ${log.ddc}` : 'Koleksi Digital'}
                        </p>
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono shrink-0 self-end sm:self-center">
                      {new Date(log.accessedAt).toLocaleString('id-ID')}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 3: DDC Distribution */}
          {activeTab === 'ddc' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 font-medium">
                Distribusi minat baca pemustaka berdasarkan 10 Klasifikasi Utama Dewey Decimal Classification (DDC):
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {ddcDistribution.map((d) => (
                  <div
                    key={d.code}
                    className="p-3.5 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-lg text-[10px] font-black text-white"
                          style={{ backgroundColor: d.color }}
                        >
                          DDC {d.code}
                        </span>
                        <span className="font-black text-slate-900">{d.name}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-blue-700">{d.count}x dibaca</span>
                        <span className="text-slate-400 text-[11px] ml-1">({d.percentage}%)</span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${d.percentage}%`, backgroundColor: d.color }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">{d.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Total {statList.length} e-book aktif pernah dibaca pemustaka
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
