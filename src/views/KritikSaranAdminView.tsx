import React, { useMemo, useState } from 'react';
import {
  Star,
  Search,
  Printer,
  Trash2,
  MessageSquareHeart,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lightbulb,
  X,
  RotateCcw,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import {
  FeedbackLayanan,
  JenisFeedbackLayanan,
  StatusFeedbackLayanan,
} from '../types';

interface KritikSaranAdminViewProps {
  dbState: DatabaseState;
  onNavigateToLaporan?: () => void;
}

const JENIS_META: Record<JenisFeedbackLayanan, { label: string; cls: string }> = {
  RATING: { label: 'Rating', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  APRESIASI: { label: 'Apresiasi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  SARAN: { label: 'Saran', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  KRITIK: { label: 'Kritik', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const STATUS_META: Record<StatusFeedbackLayanan, { label: string; cls: string }> = {
  BARU: { label: 'Baru', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  DITINDAKLANJUTI: {
    label: 'Ditindaklanjuti',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  SELESAI: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const KritikSaranAdminView: React.FC<KritikSaranAdminViewProps> = ({
  dbState,
  onNavigateToLaporan,
}) => {
  const feedbackList: FeedbackLayanan[] = Array.isArray(dbState.feedbackLayanan)
    ? dbState.feedbackLayanan
    : [];

  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState<'ALL' | JenisFeedbackLayanan>('ALL');
  const [filterRating, setFilterRating] = useState<'ALL' | '5' | '4' | '3' | '2' | '1'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StatusFeedbackLayanan>('ALL');

  const [editingItem, setEditingItem] = useState<FeedbackLayanan | null>(null);
  const [editStatus, setEditStatus] = useState<StatusFeedbackLayanan>('DITINDAKLANJUTI');
  const [editTanggapan, setEditTanggapan] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<FeedbackLayanan | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const stats = useMemo(() => {
    const total = feedbackList.length;
    const sum = feedbackList.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    const avg = total > 0 ? sum / total : 0;
    const kritik = feedbackList.filter((f) => f.jenis === 'KRITIK').length;
    const saran = feedbackList.filter((f) => f.jenis === 'SARAN').length;
    const baru = feedbackList.filter((f) => f.status === 'BARU').length;
    const satisfied = feedbackList.filter((f) => Number(f.rating) >= 4).length;
    const pct = total > 0 ? Math.round((satisfied / total) * 100) : 0;
    const distribution = [5, 4, 3, 2, 1].map((star) => {
      const count = feedbackList.filter((f) => Math.round(Number(f.rating)) === star).length;
      return { star, count, pct: total > 0 ? Math.round((count / total) * 100) : 0 };
    });
    return { total, avg, kritik, saran, baru, pct, distribution };
  }, [feedbackList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...feedbackList]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .filter((item) => {
        if (filterJenis !== 'ALL' && item.jenis !== filterJenis) return false;
        if (filterRating !== 'ALL' && Math.round(Number(item.rating)) !== Number(filterRating))
          return false;
        if (filterStatus !== 'ALL' && item.status !== filterStatus) return false;
        if (q) {
          const hay = [
            item.nomorFeedback,
            item.nama,
            item.kelasUnit,
            item.kategoriPemustaka,
            item.aspek,
            item.pesan,
            item.tanggapanPetugas,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [feedbackList, search, filterJenis, filterRating, filterStatus]);

  const hasFilter =
    Boolean(search.trim()) ||
    filterJenis !== 'ALL' ||
    filterRating !== 'ALL' ||
    filterStatus !== 'ALL';

  const handleOpenEdit = (item: FeedbackLayanan) => {
    setEditingItem(item);
    setEditStatus(item.status === 'BARU' ? 'DITINDAKLANJUTI' : item.status);
    setEditTanggapan(item.tanggapanPetugas || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    db.updateFeedbackLayananStatus(editingItem.id, editStatus, editTanggapan);
    setEditingItem(null);
    showToast(`Tanggapan & status (${editingItem.nomorFeedback}) berhasil diperbarui.`);
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    db.deleteFeedbackLayanan(confirmDelete.id);
    showToast(`Data masukan (${confirmDelete.nomorFeedback}) berhasil dihapus.`);
    setConfirmDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shrink-0">
            <MessageSquareHeart className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              Rating Pelayanan, Kritik &amp; Saran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau indeks kepuasan pemustaka, tindak lanjuti kritik &amp; saran, serta cetak rekap melalui Laporan &amp; Statistik.
            </p>
          </div>
        </div>
        {onNavigateToLaporan && (
          <button
            type="button"
            onClick={onNavigateToLaporan}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-sm cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak di Laporan &amp; Statistik</span>
          </button>
        )}
      </div>

      {toastMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-amber-700">Rata-rata Rating</div>
          <div className="flex items-center gap-1.5 text-2xl font-black text-slate-900 mt-1 tabular-nums">
            <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
            {stats.total > 0 ? stats.avg.toFixed(2) : '0.00'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Kepuasan {stats.pct}% (4–5★)</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Responden</div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {stats.total.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Seluruh masukan masuk</div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Kritik
          </div>
          <div className="text-2xl font-black text-rose-700 mt-1 tabular-nums">{stats.kritik}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Perlu evaluasi layanan</div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200/80 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-blue-700 flex items-center gap-1">
            <Lightbulb className="w-3.5 h-3.5" /> Saran
          </div>
          <div className="text-2xl font-black text-blue-700 mt-1 tabular-nums">{stats.saran}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Usulan pengembangan</div>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-indigo-700 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Status Baru
          </div>
          <div className="text-2xl font-black text-indigo-700 mt-1 tabular-nums">{stats.baru}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Menunggu tanggapan</div>
        </div>
      </div>

      {/* Distribution Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
        <div className="text-xs font-extrabold text-slate-800 mb-3">
          Distribusi Penilaian Bintang (1–5★)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {stats.distribution.map((row) => (
            <div key={row.star} className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                <span>{row.star} Bintang</span>
                <span className="tabular-nums text-amber-700">{row.count}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">{row.pct}% dari total</div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, aspek, isi kritik/saran..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value as 'ALL' | JenisFeedbackLayanan)}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="RATING">Rating</option>
              <option value="APRESIASI">Apresiasi</option>
              <option value="SARAN">Saran</option>
              <option value="KRITIK">Kritik</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              value={filterRating}
              onChange={(e) => setFilterRating(e.target.value as any)}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Bintang</option>
              <option value="5">5 Bintang</option>
              <option value="4">4 Bintang</option>
              <option value="3">3 Bintang</option>
              <option value="2">2 Bintang</option>
              <option value="1">1 Bintang</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | StatusFeedbackLayanan)}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="BARU">Baru</option>
              <option value="DITINDAKLANJUTI">Ditindaklanjuti</option>
              <option value="SELESAI">Selesai</option>
            </select>
          </div>
          <div className="lg:col-span-2 flex items-center">
            <button
              type="button"
              disabled={!hasFilter}
              onClick={() => {
                setSearch('');
                setFilterJenis('ALL');
                setFilterRating('ALL');
                setFilterStatus('ALL');
              }}
              className="w-full h-10 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-extrabold">
              <tr>
                <th className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                <th className="py-3 px-3">Pengirim</th>
                <th className="py-3 px-3">Aspek</th>
                <th className="py-3 px-3">Jenis</th>
                <th className="py-3 px-3 whitespace-nowrap">Rating</th>
                <th className="py-3 px-3 min-w-[240px]">Kritik / Saran / Komentar</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada data rating, kritik, atau saran yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const jMeta = JENIS_META[item.jenis] || JENIS_META.RATING;
                  const sMeta = STATUS_META[item.status] || STATUS_META.BARU;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 tabular-nums">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '-'}
                      </td>
                      <td className="py-3 px-3">
                        {(() => {
                          const realNama =
                            item.namaAsli ||
                            (item.anonim && item.anggotaId
                              ? dbState.anggota.find((a) => a.id === item.anggotaId)?.nama
                              : undefined) ||
                            (item.anonim && item.userIdAsli
                              ? dbState.users.find((u) => u.id === item.userIdAsli)?.nama
                              : undefined) ||
                            (item.anonim ? 'Anonim' : item.nama);
                          const realUnit =
                            item.kelasUnitAsli ||
                            (item.anonim && item.anggotaId
                              ? dbState.anggota.find((a) => a.id === item.anggotaId)?.kelas
                              : undefined) ||
                            item.kelasUnit;
                          return (
                            <>
                              <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                <span>{realNama}</span>
                                {item.anonim && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                                    Anonim di Publik
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {item.kategoriPemustaka}
                                {realUnit && realUnit !== '-' ? ` • ${realUnit}` : ''}
                              </div>
                            </>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-slate-700">{item.aspek}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${jMeta.cls}`}>
                          {jMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 font-bold text-amber-700">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>{item.rating}/5</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 space-y-1.5">
                        <p className="whitespace-pre-line">{item.pesan || '-'}</p>
                        {item.tanggapanPetugas && (
                          <div className="rounded-lg bg-blue-50 border border-blue-100 px-2.5 py-1.5 text-[11px] text-blue-900">
                            <strong>Tanggapan:</strong> {item.tanggapanPetugas}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sMeta.cls}`}>
                          {sMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
                          >
                            Tanggapi
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(item)}
                            title="Hapus"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tanggapi / Update Status */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Tanggapi Masukan Pemustaka</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingItem.nomorFeedback} •{' '}
                  {editingItem.namaAsli || (editingItem.anonim ? 'Anonim' : editingItem.nama)}
                  {editingItem.anonim ? ' (Anonim di Publik)' : ''} ({editingItem.rating}★)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingItem.pesan && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                {editingItem.pesan}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status Tindak Lanjut</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as StatusFeedbackLayanan)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                >
                  <option value="BARU">Baru</option>
                  <option value="DITINDAKLANJUTI">Ditindaklanjuti</option>
                  <option value="SELESAI">Selesai</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggapan Resmi Petugas
                </label>
                <textarea
                  rows={4}
                  value={editTanggapan}
                  onChange={(e) => setEditTanggapan(e.target.value)}
                  maxLength={1500}
                  placeholder="Tuliskan tanggapan atau tindak lanjut yang telah dilakukan..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Simpan Tanggapan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900">Hapus Data Masukan?</h3>
            <p className="text-xs text-slate-600">
              Masukan <strong>{confirmDelete.nomorFeedback}</strong> dari{' '}
              <strong>
                {confirmDelete.namaAsli || (confirmDelete.anonim ? 'Anonim' : confirmDelete.nama)}
                {confirmDelete.anonim ? ' (Anonim di Publik)' : ''}
              </strong>{' '}
              akan dihapus permanen.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
