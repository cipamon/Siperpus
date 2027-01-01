import React, { useMemo, useState } from 'react';
import {
  MessageCircle,
  Search,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  Users,
  BookOpen,
  Phone,
  Send,
  Coins,
  Filter,
} from 'lucide-react';
import { Anggota, Denda, Peminjaman, Settings } from '../types';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';

interface OverdueWhatsAppCenterProps {
  peminjaman: Peminjaman[];
  anggota: Anggota[];
  denda: Denda[];
  settings: Settings;
}

interface OverdueBookEntry {
  nomorPeminjaman: string;
  judul: string;
  barcode: string;
  tanggalPinjam: string;
  tanggalJatuhTempo: string;
  daysLate: number;
  estimatedFine: number;
}

interface OverdueBorrowerGroup {
  memberId: string;
  nomorAnggota: string;
  nama: string;
  kelas: string;
  noHp: string;
  items: OverdueBookEntry[];
  maxDaysLate: number;
  totalEstimatedFine: number;
  unpaidFineBalance: number;
  grandTotalFine: number;
}

function formatWaPhone(phone: string | undefined): string {
  const raw = (phone || '').replace(/[^0-9]/g, '');
  if (!raw) return '';
  if (raw.startsWith('0')) return `62${raw.slice(1)}`;
  if (raw.startsWith('62')) return raw;
  return `62${raw}`;
}

export const OverdueWhatsAppCenter: React.FC<OverdueWhatsAppCenterProps> = ({
  peminjaman,
  anggota,
  denda,
  settings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'days' | 'fine' | 'name'>('days');
  const [customFooterNote, setCustomFooterNote] = useState(
    'Mohon segera mengembalikan buku ke ruang perpustakaan pada jam layanan agar denda tidak terus bertambah.'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  const tarifPerHari = Number(settings.tarifDendaPerHari || 1000);
  const todayStr = new Date().toISOString().split('T')[0];

  const overdueGroups = useMemo<OverdueBorrowerGroup[]>(() => {
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    const memberById = new Map<string, Anggota>();
    const memberByNo = new Map<string, Anggota>();
    anggota.forEach((a) => {
      memberById.set(a.id, a);
      if (a.nomorAnggota) memberByNo.set(a.nomorAnggota, a);
    });

    const unpaidFineMap = new Map<string, number>();
    denda.forEach((d) => {
      if (d.status !== 'LUNAS' && Number(d.sisaDenda || 0) > 0) {
        unpaidFineMap.set(d.anggotaId, (unpaidFineMap.get(d.anggotaId) || 0) + Number(d.sisaDenda || 0));
      }
    });

    const groups = new Map<string, OverdueBorrowerGroup>();

    peminjaman.forEach((loan) => {
      (loan.items || []).forEach((item) => {
        if (item.status !== 'DIPINJAM' && item.status !== 'TERLAMBAT') return;
        const dueDate = item.tanggalJatuhTempo || loan.tanggalJatuhTempo;
        if (!dueDate) return;
        const dueMs = new Date(`${dueDate}T00:00:00`).getTime();
        if (Number.isNaN(dueMs) || todayMs <= dueMs) return;

        const daysLate = Math.max(1, Math.floor((todayMs - dueMs) / (1000 * 60 * 60 * 24)));
        const estimatedFine = daysLate * tarifPerHari;

        const memberObj =
          memberById.get(loan.anggotaId) ||
          (loan.nomorAnggota ? memberByNo.get(loan.nomorAnggota) : undefined);

        const groupKey = memberObj?.id || loan.anggotaId || loan.nomorAnggota || loan.namaAnggota;
        const existing = groups.get(groupKey);
        const entry: OverdueBookEntry = {
          nomorPeminjaman: loan.nomorPeminjaman,
          judul: item.judul,
          barcode: item.barcode,
          tanggalPinjam: item.tanggalPinjam || loan.tanggalPinjam,
          tanggalJatuhTempo: dueDate,
          daysLate,
          estimatedFine,
        };

        if (existing) {
          existing.items.push(entry);
          existing.maxDaysLate = Math.max(existing.maxDaysLate, daysLate);
          existing.totalEstimatedFine += estimatedFine;
          existing.grandTotalFine = existing.totalEstimatedFine + existing.unpaidFineBalance;
        } else {
          const unpaidFineBalance = unpaidFineMap.get(memberObj?.id || loan.anggotaId) || 0;
          groups.set(groupKey, {
            memberId: memberObj?.id || loan.anggotaId || groupKey,
            nomorAnggota: memberObj?.nomorAnggota || loan.nomorAnggota || '-',
            nama: memberObj?.nama || loan.namaAnggota,
            kelas: memberObj?.kelas || loan.kelas || '-',
            noHp: memberObj?.noHp || '',
            items: [entry],
            maxDaysLate: daysLate,
            totalEstimatedFine: estimatedFine,
            unpaidFineBalance,
            grandTotalFine: estimatedFine + unpaidFineBalance,
          });
        }
      });
    });

    return Array.from(groups.values());
  }, [peminjaman, anggota, denda, tarifPerHari, todayStr]);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    overdueGroups.forEach((g) => {
      const normalized = normalizeKelasUnitOption(g.kelas);
      if (normalized) set.add(normalized);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' }));
  }, [overdueGroups]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return overdueGroups
      .filter((g) => {
        if (classFilter !== 'ALL' && !matchesKelasUnitOption(classFilter, g.kelas)) return false;
        if (!q) return true;
        return (
          g.nama.toLowerCase().includes(q) ||
          g.nomorAnggota.toLowerCase().includes(q) ||
          g.kelas.toLowerCase().includes(q) ||
          g.items.some(
            (it) => it.judul.toLowerCase().includes(q) || it.barcode.toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => {
        if (sortBy === 'days') return b.maxDaysLate - a.maxDaysLate;
        if (sortBy === 'fine') return b.grandTotalFine - a.grandTotalFine;
        return a.nama.localeCompare(b.nama);
      });
  }, [overdueGroups, searchQuery, classFilter, sortBy]);

  const buildSingleWaMessage = (g: OverdueBorrowerGroup) => {
    const lines: string[] = [
      `Yth. *${g.nama}* (${g.kelas} / ${g.nomorAnggota}),`,
      '',
      `Pengingat keterlambatan pengembalian buku dari *${settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}*:`,
      '',
    ];
    g.items.forEach((it, idx) => {
      lines.push(
        `${idx + 1}. *${it.judul}* (${it.barcode}) — Jatuh tempo: ${it.tanggalJatuhTempo} (*Terlambat ${it.daysLate} hari*, est. denda Rp${it.estimatedFine.toLocaleString('id-ID')})`
      );
    });
    lines.push('');
    lines.push(`• Estimasi Denda Keterlambatan Berjalan: *Rp${g.totalEstimatedFine.toLocaleString('id-ID')}*`);
    if (g.unpaidFineBalance > 0) {
      lines.push(`• Tanggungan Denda Sebelumnya: *Rp${g.unpaidFineBalance.toLocaleString('id-ID')}*`);
      lines.push(`• Total Estimasi Tanggungan: *Rp${g.grandTotalFine.toLocaleString('id-ID')}*`);
    }
    lines.push('');
    lines.push(customFooterNote.trim());
    lines.push(`Terima kasih. — _${settings.namaPerpustakaan || 'Perpustakaan SMASA'}_`);
    return lines.join('\n');
  };

  const buildMassBroadcastSummary = () => {
    const header = [
      `*REKAP PEMINJAM TERLAMBAT — ${(settings.namaPerpustakaan || 'PERPUSTAKAAN SMASA').toUpperCase()}*`,
      `Tanggal: ${new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}`,
      `Total: ${filteredGroups.length} peminjam (${filteredGroups.reduce((s, g) => s + g.items.length, 0)} buku)`,
      '',
    ];
    const body = filteredGroups.map((g, idx) => {
      const titles = g.items.map((it) => `${it.judul} (H+${it.daysLate})`).join('; ');
      return `${idx + 1}. *${g.nama}* [${g.kelas}] — ${titles} | Est. Denda: Rp${g.grandTotalFine.toLocaleString('id-ID')}`;
    });
    return [...header, ...body, '', customFooterNote.trim()].join('\n');
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const totalBooksOverdue = overdueGroups.reduce((sum, g) => sum + g.items.length, 0);
  const totalEstimatedAll = overdueGroups.reduce((sum, g) => sum + g.grandTotalFine, 0);
  const withPhoneCount = overdueGroups.filter((g) => Boolean(formatWaPhone(g.noHp))).length;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white p-5 rounded-2xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold mb-1.5">
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Pusat Pengingat WhatsApp Terlambat</span>
          </div>
          <h3 className="text-lg font-extrabold tracking-tight">
            Daftar Peminjam Melewati Jatuh Tempo &amp; Rincian Denda Berjalan
          </h3>
          <p className="text-xs text-emerald-50/90 mt-0.5">
            Tarif denda aktif: <strong>Rp{tarifPerHari.toLocaleString('id-ID')}/hari/buku</strong>. Kirim pengingat WhatsApp 1 klik atau salin rekap massal untuk wali kelas.
          </p>
        </div>

        <button
          type="button"
          disabled={filteredGroups.length === 0}
          onClick={() => handleCopyText('mass-rekap', buildMassBroadcastSummary())}
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 font-extrabold text-xs inline-flex items-center gap-2 shadow-sm shrink-0 cursor-pointer transition"
        >
          {copiedId === 'mass-rekap' ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span>Rekap Massal Tersalin!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Salin Rekap WA Massal ({filteredGroups.length})</span>
            </>
          )}
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-rose-500" /> Peminjam Terlambat
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">{overdueGroups.length}</div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-amber-500" /> Buku Belum Kembali
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">{totalBooksOverdue}</div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-indigo-500" /> Estimasi Denda Berjalan
          </div>
          <div className="text-xl font-black text-indigo-700 mt-1">
            Rp{totalEstimatedAll.toLocaleString('id-ID')}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-emerald-500" /> Memiliki Nomor WA
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {withPhoneCount} <span className="text-xs font-semibold text-slate-400">/ {overdueGroups.length}</span>
          </div>
        </div>
      </div>

      {/* Filters & Editable Note */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama peminjam, kelas, barcode, atau judul buku..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-emerald-500"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-1.5">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Kelas / Unit ({overdueGroups.length})</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'days' | 'fine' | 'name')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <option value="days">Urutkan: Terlambat Terlama</option>
              <option value="fine">Urutkan: Denda Terbesar</option>
              <option value="name">Urutkan: Nama A–Z</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Catatan Penutup Pesan WhatsApp (Dapat Disesuaikan):
          </label>
          <input
            type="text"
            value={customFooterNote}
            onChange={(e) => setCustomFooterNote(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 focus:bg-white focus:outline-emerald-500"
          />
        </div>
      </div>

      {/* Borrower Cards List */}
      {filteredGroups.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
          <Check className="w-10 h-10 mx-auto text-emerald-500" />
          <h4 className="font-bold text-slate-800 text-sm">
            {overdueGroups.length === 0
              ? 'Tidak Ada Peminjam Terlambat Saat Ini!'
              : 'Tidak ada data yang cocok dengan filter pencarian.'}
          </h4>
          <p className="text-xs text-slate-500">
            Seluruh peminjaman aktif masih berada dalam masa tenggang pengembalian.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((g) => {
            const waPhone = formatWaPhone(g.noHp);
            const waMessage = buildSingleWaMessage(g);
            const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`;
            const isSent = Boolean(sentIds[g.memberId]);

            return (
              <div
                key={g.memberId}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{g.nama}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {g.kelas}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Terlambat s.d. H+{g.maxDaysLate}
                      </span>
                      {isSent && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          Sudah Dibuka di WA
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{g.nomorAnggota}</span>
                      <span>•</span>
                      <span>
                        WA: <strong className={waPhone ? 'text-emerald-700' : 'text-rose-500'}>{g.noHp || 'Belum diisi'}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-right mr-1">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Est. Denda</div>
                      <div className="text-sm font-black text-rose-600">
                        Rp{g.grandTotalFine.toLocaleString('id-ID')}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyText(g.memberId, waMessage)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      title="Salin teks pengingat WhatsApp"
                    >
                      {copiedId === g.memberId ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>

                    {waPhone ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setSentIds((prev) => ({ ...prev, [g.memberId]: true }))}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim WA</span>
                      </a>
                    ) : (
                      <span
                        className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1"
                        title="Lengkapi nomor HP di menu Data Anggota agar bisa kirim WA langsung"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" /> No HP Kosong
                      </span>
                    )}
                  </div>
                </div>

                {/* Itemized Overdue Books */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 divide-y divide-slate-200/70">
                  {g.items.map((it, idx) => (
                    <div
                      key={`${it.nomorPeminjaman}-${it.barcode}-${idx}`}
                      className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800">{it.judul}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">({it.barcode})</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] shrink-0">
                        <span className="text-slate-500">Tempo: {it.tanggalJatuhTempo}</span>
                        <span className="font-bold text-rose-600">H+{it.daysLate}</span>
                        <span className="font-mono font-bold text-amber-700">
                          Rp{it.estimatedFine.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  ))}
                  {g.unpaidFineBalance > 0 && (
                    <div className="px-3 py-1.5 bg-amber-50/70 text-[11px] font-semibold text-amber-800 flex items-center justify-between">
                      <span>Tunggakan denda sebelumnya (belum lunas):</span>
                      <span className="font-mono font-bold">
                        +Rp{g.unpaidFineBalance.toLocaleString('id-ID')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
