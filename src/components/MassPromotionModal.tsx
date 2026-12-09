import React, { useMemo, useState } from 'react';
import {
  X,
  GraduationCap,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Search,
  BookOpen,
  Receipt,
  Sparkles,
  Users,
} from 'lucide-react';
import { Anggota, Denda, Peminjaman } from '../types';
import { db } from '../services/db';
import { voiceNotifier } from '../utils/voiceNotifier';

type PromotionScope = 'ALL' | 'X_TO_XI' | 'XI_TO_XII' | 'XII_TO_ALUMNI';

interface MassPromotionModalProps {
  isOpen: boolean;
  onClose: () => void;
  anggota: Anggota[];
  peminjaman: Peminjaman[];
  denda: Denda[];
  onSuccess: (summaryMessage: string) => void;
}

interface PromotionPreviewRow {
  member: Anggota;
  level: 'X' | 'XI' | 'XII';
  currentKelas: string;
  targetKelas: string;
  targetStatus: string;
  activeLoanCount: number;
  unpaidFineTotal: number;
  isBlocked: boolean;
  blockReason: string;
}

export const MassPromotionModal: React.FC<MassPromotionModalProps> = ({
  isOpen,
  onClose,
  anggota,
  peminjaman,
  denda,
  onSuccess,
}) => {
  const currentYear = new Date().getFullYear();
  const [scope, setScope] = useState<PromotionScope>('ALL');
  const [academicYear, setAcademicYear] = useState(`${currentYear}/${currentYear + 1}`);
  const [blockWithObligations, setBlockWithObligations] = useState(true);
  const [applyBlockToAllLevels, setApplyBlockToAllLevels] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBlockedFilter, setOnlyBlockedFilter] = useState(false);

  const previewRows = useMemo<PromotionPreviewRow[]>(() => {
    const loanCounts = new Map<string, number>();
    peminjaman.forEach((p) => {
      const openCount = (p.items || []).filter(
        (it) => it.status === 'DIPINJAM' || it.status === 'TERLAMBAT'
      ).length;
      if (openCount > 0) {
        if (p.anggotaId) loanCounts.set(p.anggotaId, (loanCounts.get(p.anggotaId) || 0) + openCount);
        if (p.nomorAnggota)
          loanCounts.set(p.nomorAnggota, (loanCounts.get(p.nomorAnggota) || 0) + openCount);
      }
    });

    const unpaidFines = new Map<string, number>();
    denda.forEach((d) => {
      if (d.status !== 'LUNAS' && Number(d.sisaDenda || 0) > 0) {
        unpaidFines.set(d.anggotaId, (unpaidFines.get(d.anggotaId) || 0) + Number(d.sisaDenda || 0));
      }
    });

    const rows: PromotionPreviewRow[] = [];

    anggota.forEach((m) => {
      if (m.jenisAnggota !== 'Siswa') return;
      const rawKelas = (m.kelas || '').trim();
      const upper = rawKelas.toUpperCase();
      if (!rawKelas || upper.startsWith('ALUMNI')) return;

      let level: 'X' | 'XI' | 'XII' | null = null;
      let targetKelas = rawKelas;
      let targetStatus = m.status;

      if (/^XII\b|^12\b/.test(upper)) {
        level = 'XII';
        targetKelas = `ALUMNI (${rawKelas})`;
        targetStatus = 'NONAKTIF';
      } else if (/^XI\b|^11\b/.test(upper)) {
        level = 'XI';
        targetKelas = rawKelas.replace(/^XI\b/i, 'XII').replace(/^11\b/, '12');
      } else if (/^X\b|^10\b/.test(upper)) {
        level = 'X';
        targetKelas = rawKelas.replace(/^X\b/i, 'XI').replace(/^10\b/, '11');
      }

      if (!level) return;
      if (scope === 'X_TO_XI' && level !== 'X') return;
      if (scope === 'XI_TO_XII' && level !== 'XI') return;
      if (scope === 'XII_TO_ALUMNI' && level !== 'XII') return;

      const activeLoanCount = Math.max(
        loanCounts.get(m.id) || 0,
        m.nomorAnggota ? loanCounts.get(m.nomorAnggota) || 0 : 0
      );
      const unpaidFineTotal = unpaidFines.get(m.id) || 0;

      const hasObligation = activeLoanCount > 0 || unpaidFineTotal > 0;
      const shouldBlock =
        blockWithObligations && hasObligation && (level === 'XII' || applyBlockToAllLevels);

      const reasons: string[] = [];
      if (activeLoanCount > 0) reasons.push(`${activeLoanCount} buku belum kembali`);
      if (unpaidFineTotal > 0) reasons.push(`denda Rp${unpaidFineTotal.toLocaleString('id-ID')}`);

      rows.push({
        member: m,
        level,
        currentKelas: rawKelas,
        targetKelas,
        targetStatus,
        activeLoanCount,
        unpaidFineTotal,
        isBlocked: shouldBlock,
        blockReason: reasons.join(' & '),
      });
    });

    return rows.sort((a, b) => {
      if (a.isBlocked !== b.isBlocked) return a.isBlocked ? -1 : 1;
      const order = { XII: 0, XI: 1, X: 2 };
      if (order[a.level] !== order[b.level]) return order[a.level] - order[b.level];
      return a.currentKelas.localeCompare(b.currentKelas) || a.member.nama.localeCompare(b.member.nama);
    });
  }, [anggota, peminjaman, denda, scope, blockWithObligations, applyBlockToAllLevels]);

  const stats = useMemo(() => {
    const eligible = previewRows.filter((r) => !r.isBlocked);
    const blocked = previewRows.filter((r) => r.isBlocked);
    return {
      total: previewRows.length,
      eligibleCount: eligible.length,
      blockedCount: blocked.length,
      xCount: eligible.filter((r) => r.level === 'X').length,
      xiCount: eligible.filter((r) => r.level === 'XI').length,
      xiiCount: eligible.filter((r) => r.level === 'XII').length,
    };
  }, [previewRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return previewRows.filter((r) => {
      if (onlyBlockedFilter && !r.isBlocked) return false;
      if (!q) return true;
      return (
        r.member.nama.toLowerCase().includes(q) ||
        r.member.nomorAnggota.toLowerCase().includes(q) ||
        (r.member.nisNip || '').toLowerCase().includes(q) ||
        r.currentKelas.toLowerCase().includes(q)
      );
    });
  }, [previewRows, searchQuery, onlyBlockedFilter]);

  if (!isOpen) return null;

  const handleExecute = () => {
    if (stats.eligibleCount === 0) return;
    const res = db.promoteAcademicYear({
      scope,
      academicYear,
      blockWithActiveLoans: blockWithObligations,
      blockWithUnpaidFines: blockWithObligations,
      blockAllLevelsWithObligations: applyBlockToAllLevels,
    });

    const totalHeld = res.heldBackLoans + res.heldBackFines;
    const summary = `Kenaikan Kelas & Kelulusan Massal (TA ${academicYear}) berhasil! ${res.promotedXtoXI} siswa X→XI, ${res.promotedXItoXII} siswa XI→XII, ${res.graduatedXII} siswa XII→Alumni.${
      totalHeld > 0
        ? ` ${totalHeld} siswa ditahan otomatis (${res.heldBackLoans} masih meminjam buku, ${res.heldBackFines} masih memiliki denda belum lunas).`
        : ''
    }`;

    voiceNotifier.notify({
      type: 'success',
      title: 'Kenaikan Kelas & Kelulusan Massal Selesai',
      message: summary,
      voiceText: `Kenaikan kelas dan kelulusan massal selesai diproses untuk ${
        res.promotedXtoXI + res.promotedXItoXII + res.graduatedXII
      } siswa.`,
    });

    onSuccess(summary);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                Kenaikan Kelas & Kelulusan Massal Otomatis
              </h3>
              <p className="text-xs text-blue-100 truncate">
                Pindah tingkat serentak X → XI → XII → Alumni dengan deteksi otomatis pinjaman & denda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls & Scope */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-7">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                Pilih Cakupan Tingkat
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'Semua Tingkat' },
                    { id: 'X_TO_XI', label: 'X → XI' },
                    { id: 'XI_TO_XII', label: 'XI → XII' },
                    { id: 'XII_TO_ALUMNI', label: 'XII → Lulus' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScope(tab.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                      scope === tab.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                Label Tahun Ajaran Baru
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="Contoh: 2026/2027"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          {/* Protection Switches */}
          <div className="flex flex-wrap items-center gap-4 bg-white p-3 rounded-xl border border-slate-200">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={blockWithObligations}
                onChange={(e) => setBlockWithObligations(e.target.checked)}
                className="w-4 h-4 rounded accent-blue-600"
              />
              <span>Tahan otomatis siswa yang masih punya pinjaman aktif atau denda belum lunas</span>
            </label>
            {blockWithObligations && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyBlockToAllLevels}
                  onChange={(e) => setApplyBlockToAllLevels(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600"
                />
                <span>Terapkan proteksi ke semua tingkat (X, XI, XII)</span>
              </label>
            )}
          </div>

          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="bg-white p-2.5 rounded-xl border border-slate-200">
              <div className="text-[10px] font-bold text-slate-500 uppercase">X → XI</div>
              <div className="text-lg font-black text-blue-600">{stats.xCount}</div>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200">
              <div className="text-[10px] font-bold text-slate-500 uppercase">XI → XII</div>
              <div className="text-lg font-black text-indigo-600">{stats.xiCount}</div>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200">
              <div className="text-[10px] font-bold text-slate-500 uppercase">XII → Alumni</div>
              <div className="text-lg font-black text-emerald-600">{stats.xiiCount}</div>
            </div>
            <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">Siap Diproses</div>
              <div className="text-lg font-black text-emerald-700">{stats.eligibleCount}</div>
            </div>
            <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-bold text-amber-800 uppercase">Tertahan</div>
              <div className="text-lg font-black text-amber-700">{stats.blockedCount}</div>
            </div>
          </div>
        </div>

        {/* Search & Preview Table */}
        <div className="px-4 sm:px-5 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa, NIS, atau kelas..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyBlockedFilter((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition ${
              onlyBlockedFilter
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Tampilkan Tertahan ({stats.blockedCount})</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-2">
          {filteredRows.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
              Tidak ada siswa yang sesuai dengan filter saat ini.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-bold">Siswa</th>
                  <th className="py-2.5 px-2.5 font-bold">Perubahan Kelas</th>
                  <th className="py-2.5 px-2.5 font-bold">Cek Tanggungan</th>
                  <th className="py-2.5 px-2.5 font-bold text-right">Keputusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.slice(0, 200).map((row) => (
                  <tr
                    key={row.member.id}
                    className={row.isBlocked ? 'bg-amber-50/50' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2.5 px-2.5">
                      <div className="font-bold text-slate-800">{row.member.nama}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {row.member.nomorAnggota} {row.member.nisNip ? `• NIS ${row.member.nisNip}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <div className="inline-flex items-center gap-1.5 font-semibold">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {row.currentKelas}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            row.level === 'XII'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {row.targetKelas}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5">
                      {row.activeLoanCount === 0 && row.unpaidFineTotal === 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Bebas Tanggungan
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {row.activeLoanCount > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
                              <BookOpen className="w-3 h-3" /> {row.activeLoanCount} Pinjaman
                            </span>
                          )}
                          {row.unpaidFineTotal > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <Receipt className="w-3 h-3" /> Rp{row.unpaidFineTotal.toLocaleString('id-ID')}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {row.isBlocked ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                          <AlertTriangle className="w-3 h-3" /> Ditahan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />{' '}
                          {row.level === 'XII' ? 'Lulus / Nonaktif' : 'Naik Kelas'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filteredRows.length > 200 && (
            <p className="text-[11px] text-slate-500 text-center py-2">
              Menampilkan 200 dari {filteredRows.length} siswa. Seluruh {stats.eligibleCount} siswa yang memenuhi syarat tetap akan diproses.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Total <strong className="text-emerald-700">{stats.eligibleCount} siswa</strong> akan diperbarui otomatis
            {stats.blockedCount > 0 && (
              <span>
                {' '}
                • <strong className="text-amber-700">{stats.blockedCount} siswa</strong> ditahan sementara
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={stats.eligibleCount === 0}
              onClick={handleExecute}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>Proses {stats.eligibleCount} Siswa Sekarang</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
