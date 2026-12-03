import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Clock,
  BookOpen,
  Phone,
  Megaphone,
  Trophy,
} from 'lucide-react';
import { Anggota, Buku, Eksemplar, Kategori, Kunjungan, Peminjaman, Pengarang, Settings } from '../types';
import { BookCover, hasRealBookCover } from './BookCover';
import { MemberPhoto } from './MemberPhoto';
import { resolveBookKategoriName } from '../utils/kategoriHelper';

interface PortalBerandaExtrasProps {
  buku: Buku[];
  eksemplar: Eksemplar[];
  pengarang: Pengarang[];
  kategori: Kategori[];
  peminjaman: Peminjaman[];
  kunjungan: Kunjungan[];
  anggota: Anggota[];
  settings: Settings;
  ebookCount: number;
  requestBukuCount: number;
  onSelectBook: (book: Buku) => void;
  onGoToOpac: () => void;
  onGoToRuangBaca: () => void;
  onGoToBukuTamu: () => void;
  onGoToRequestBuku: () => void;
  onGoToInfo: () => void;
}

interface ReaderRankItem {
  key: string;
  nama: string;
  jenisAnggota: string;
  kelas?: string;
  foto?: string;
  jenisKelamin?: string;
  visitCount: number;
  loanCount: number;
  totalScore: number;
}

export const PortalBerandaExtras: React.FC<PortalBerandaExtrasProps> = ({
  buku,
  eksemplar,
  pengarang,
  kategori,
  peminjaman,
  kunjungan,
  anggota,
  settings,
  ebookCount,
  requestBukuCount,
  onSelectBook,
  onGoToOpac,
  onGoToRuangBaca,
  onGoToBukuTamu,
  onGoToRequestBuku,
  onGoToInfo,
}) => {
  const popularShelfRef = useRef<HTMLDivElement | null>(null);
  const [leaderboardTab, setLeaderboardTab] = useState<'semua' | 'peminjam' | 'pengunjung'>('semua');

  // 1. Etalase Buku Terpopuler (prioritas: peminjaman terbanyak -> foto sampul asli -> eksemplar terbanyak)
  const popularBooks = useMemo(() => {
    const loanCounts: Record<string, number> = {};
    for (const pj of peminjaman) {
      if (Array.isArray(pj.items)) {
        for (const item of pj.items) {
          if (item?.bukuId) {
            loanCounts[item.bukuId] = (loanCounts[item.bukuId] || 0) + 1 + (item.jumlahPerpanjangan || 0);
          }
        }
      }
    }

    const copyCounts: Record<string, number> = {};
    const availCounts: Record<string, number> = {};
    for (const ex of eksemplar) {
      if (!ex?.bukuId) continue;
      copyCounts[ex.bukuId] = (copyCounts[ex.bukuId] || 0) + 1;
      if (ex.status === 'TERSEDIA') {
        availCounts[ex.bukuId] = (availCounts[ex.bukuId] || 0) + 1;
      }
    }

    const sorted = [...buku].sort((a, b) => {
      const loansA = loanCounts[a.id] || 0;
      const loansB = loanCounts[b.id] || 0;
      if (loansA !== loansB) return loansB - loansA;

      const covA = hasRealBookCover(a.coverUrl) ? 1 : 0;
      const covB = hasRealBookCover(b.coverUrl) ? 1 : 0;
      if (covA !== covB) return covB - covA;

      const copiesA = copyCounts[a.id] || 0;
      const copiesB = copyCounts[b.id] || 0;
      if (copiesA !== copiesB) return copiesB - copiesA;

      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const uniquePopular: Buku[] = [];
    const seenTitles = new Set<string>();
    const seenCovers = new Set<string>();
    for (const book of sorted) {
      if (uniquePopular.length >= 12) break;
      const titleKey = (book.judul || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const coverKey = (book.coverUrl || '').trim().toLowerCase();
      if (titleKey && seenTitles.has(titleKey)) continue;
      if (coverKey && seenCovers.has(coverKey)) continue;
      if (titleKey) seenTitles.add(titleKey);
      if (coverKey) seenCovers.add(coverKey);
      uniquePopular.push(book);
    }

    return uniquePopular.map((book) => ({
      book,
      author: pengarang.find((p) => p.id === book.pengarangId)?.nama || 'Penulis SMASA',
      category: resolveBookKategoriName(book, kategori),
      loanCount: loanCounts[book.id] || 0,
      copyCount: copyCounts[book.id] || 0,
      availableCount: availCounts[book.id] || 0,
    }));
  }, [buku, peminjaman, eksemplar, pengarang, kategori]);

  // 2. Papan Pemustaka Teraktif (Duta Literasi: bulan ini, fallback ke rekap keseluruhan jika bulan ini < 3)
  const { activeReaders, periodLabel } = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const memberById = new Map<string, Anggota>();
    const memberByName = new Map<string, Anggota>();

    for (const a of anggota) {
      memberById.set(a.id, a);
      memberByName.set(a.nama.trim().toLowerCase(), a);
    }

    const buildLeaderboard = (onlyCurrentMonth: boolean): ReaderRankItem[] => {
      const map = new Map<string, ReaderRankItem>();

      const upsert = (
        key: string,
        nama: string,
        member?: Anggota,
        fallbackJenis?: string,
        fallbackKelas?: string,
        fallbackJk?: string
      ): ReaderRankItem => {
        const existing = map.get(key);
        if (existing) return existing;
        const created: ReaderRankItem = {
          key,
          nama: member?.nama || nama,
          jenisAnggota: member?.jenisAnggota || fallbackJenis || 'Siswa',
          kelas: member?.kelas || fallbackKelas,
          foto: member?.foto,
          jenisKelamin: member?.jenisKelamin || fallbackJk,
          visitCount: 0,
          loanCount: 0,
          totalScore: 0,
        };
        map.set(key, created);
        return created;
      };

      for (const k of kunjungan) {
        if (onlyCurrentMonth && !(k.tanggal || '').startsWith(currentMonthPrefix)) continue;
        const member =
          (k.anggotaId ? memberById.get(k.anggotaId) : undefined) ||
          memberByName.get((k.nama || '').trim().toLowerCase());
        const key = member ? `m:${member.id}` : `n:${(k.nama || 'pengunjung').trim().toLowerCase()}`;
        const entry = upsert(
          key,
          k.nama || 'Pengunjung',
          member,
          k.jenisPengunjung,
          k.kelas,
          k.jenisKelamin
        );
        entry.visitCount += 1;
        entry.totalScore += 1;
      }

      for (const pj of peminjaman) {
        if (onlyCurrentMonth && !(pj.tanggalPinjam || '').startsWith(currentMonthPrefix)) continue;
        const member =
          (pj.anggotaId ? memberById.get(pj.anggotaId) : undefined) ||
          memberByName.get((pj.namaAnggota || '').trim().toLowerCase());
        const key = member ? `m:${member.id}` : `n:${(pj.namaAnggota || 'anggota').trim().toLowerCase()}`;
        const entry = upsert(key, pj.namaAnggota || 'Anggota', member, 'Siswa', pj.kelas);
        const booksCount = Array.isArray(pj.items) && pj.items.length > 0 ? pj.items.length : (pj.jumlahBuku || 1);
        entry.loanCount += booksCount;
        entry.totalScore += booksCount * 2;
      }

      return Array.from(map.values());
    };

    const monthly = buildLeaderboard(true);
    const useMonthly = monthly.length >= 3;
    const base = useMonthly ? monthly : buildLeaderboard(false);

    const filtered = base.filter((item) => {
      if (leaderboardTab === 'peminjam') return item.loanCount > 0;
      if (leaderboardTab === 'pengunjung') return item.visitCount > 0;
      return item.totalScore > 0;
    });

    const sorted = filtered.sort((a, b) => {
      if (leaderboardTab === 'peminjam') {
        if (b.loanCount !== a.loanCount) return b.loanCount - a.loanCount;
        return b.visitCount - a.visitCount;
      }
      if (leaderboardTab === 'pengunjung') {
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return b.loanCount - a.loanCount;
      }
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return b.loanCount - a.loanCount;
    });

    return {
      activeReaders: sorted.slice(0, 5),
      periodLabel: useMonthly ? 'Bulan Ini' : 'Rekap Terkini',
    };
  }, [kunjungan, peminjaman, anggota, leaderboardTab]);

  // 3. Pengumuman & Info Layanan Terkini
  const notices = useMemo(() => {
    const items: Array<{
      id: string;
      kicker: string;
      title: string;
      detail: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];

    if (settings.publikPengumumanRunning && settings.publikPengumumanRunning.trim()) {
      items.push({
        id: 'running-info',
        kicker: 'Pengumuman Layanan',
        title: 'Informasi Terkini Perpustakaan',
        detail: settings.publikPengumumanRunning.trim(),
        actionLabel: 'Lihat Informasi',
        onAction: onGoToInfo,
      });
    } else {
      items.push({
        id: 'default-info',
        kicker: 'Layanan Mandiri',
        title: 'Peminjaman, Perpanjangan & Bebas Pustaka',
        detail: `Anggota aktif dapat meminjam hingga ${settings.maksimalBukuPinjam || 3} judul buku selama ${settings.lamaPeminjamanHari || 7} hari kalender serta memantau status sirkulasi secara mandiri.`,
        actionLabel: 'Lihat Tata Tertib',
        onAction: onGoToInfo,
      });
    }

    items.push({
      id: 'collection-update',
      kicker: 'Pembaruan Koleksi',
      title: 'Katalog Fisik & Ruang Baca Virtual Terintegrasi',
      detail: `${buku.length.toLocaleString('id-ID')} judul buku fisik di Katalog OPAC dan ${ebookCount.toLocaleString('id-ID')} e-book digital di Ruang Baca Virtual siap diakses seluruh warga sekolah.`,
      actionLabel: 'Buka Ruang Baca',
      onAction: onGoToRuangBaca,
    });

    items.push({
      id: 'request-buku',
      kicker: 'Usulan Pengadaan',
      title: 'Butuh Buku Referensi yang Belum Tersedia?',
      detail:
        requestBukuCount > 0
          ? `Sudah ada ${requestBukuCount.toLocaleString('id-ID')} usulan buku dari pemustaka. Ajukan judul buku pelajaran, riset, atau fiksi yang Anda butuhkan langsung ke petugas.`
          : 'Ajukan usulan judul buku pelajaran, referensi OSN/UTBK, atau fiksi literasi agar dapat dipertimbangkan pada pengadaan berikutnya.',
      actionLabel: 'Ajukan Request Buku',
      onAction: onGoToRequestBuku,
    });

    return items;
  }, [
    settings.publikPengumumanRunning,
    settings.maksimalBukuPinjam,
    settings.lamaPeminjamanHari,
    buku.length,
    ebookCount,
    requestBukuCount,
    onGoToInfo,
    onGoToRuangBaca,
    onGoToRequestBuku,
  ]);

  const cleanWaDigits = (settings.publikWhatsappHelpdesk || '').replace(/[^0-9]/g, '');

  return (
    <div className="space-y-8">
      {/* D. BUKU TERPOPULER (Horizontal Showcase matching Koleksi Terbaru) */}
      {popularBooks.length > 0 && (
        <section aria-labelledby="buku-terpopuler-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2
                id="buku-terpopuler-heading"
                className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight"
              >
                Buku Terpopuler
              </h2>
              <div className="w-11 h-1 bg-[#1D5FD6] rounded-full mt-1.5" />
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onGoToOpac}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B428A] hover:text-[#1D5FD6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Lihat Semua di Katalog OPAC</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => popularShelfRef.current?.scrollBy({ left: -420, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:text-[#0B428A] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Geser buku terpopuler ke kiri"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => popularShelfRef.current?.scrollBy({ left: 420, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:text-[#0B428A] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Geser buku terpopuler ke kanan"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={popularShelfRef}
            className="flex gap-3.5 overflow-x-auto pb-2.5 scroll-smooth"
          >
            {popularBooks.map((item, idx) => (
              <button
                key={item.book.id}
                type="button"
                onClick={() => onSelectBook(item.book)}
                className="w-[152px] sm:w-[166px] shrink-0 bg-white rounded-2xl border border-slate-200/80 p-2.5 shadow-xs hover:shadow-lg hover:-translate-y-1 hover:border-blue-300 transition-all text-left flex flex-col cursor-pointer group"
              >
                <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 mb-2.5 shadow-2xs ring-1 ring-black/5 relative">
                  <BookCover
                    coverUrl={item.book.coverUrl}
                    isbn={item.book.isbn}
                    title={item.book.judul}
                    author={item.author}
                    category={item.category}
                    ddc={item.book.klasifikasiDdc}
                    year={item.book.tahunTerbit}
                    size="md"
                    className="!w-full !h-full rounded-xl group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute top-2 left-2 z-10 w-6 h-6 rounded-lg bg-[#092C61]/90 text-white text-[11px] font-extrabold font-mono tabular-nums flex items-center justify-center shadow-xs">
                    {String(idx + 1).padStart(2, '0')}
                  </div>
                </div>

                <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#0B428A] transition-colors">
                  {item.book.judul}
                </h3>

                <div className="mt-auto pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                  <span className="truncate">{item.author}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums font-semibold text-[#0B428A]">
                    {item.loanCount > 0
                      ? `${item.loanCount}x pinjam`
                      : `${item.copyCount} eks`}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* E. DUA KOLOM: PEMUSTAKA TERAKTIF (DUTA LITERASI) & INFO LAYANAN + PENGUMUMAN */}
      <section aria-label="Duta Literasi dan Informasi Layanan" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Papan Pemustaka Teraktif */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#0B428A] shrink-0" />
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                    Pemustaka Teraktif
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Duta Literasi Perpustakaan · {periodLabel}
                </p>
              </div>

              {/* Functional Segmented Filter */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
                {[
                  { id: 'semua' as const, label: 'Semua' },
                  { id: 'peminjam' as const, label: 'Peminjam' },
                  { id: 'pengunjung' as const, label: 'Pengunjung' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLeaderboardTab(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      leaderboardTab === tab.id
                        ? 'bg-white text-[#0B428A] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Leaderboard List */}
            {activeReaders.length > 0 ? (
              <ol className="divide-y divide-slate-100 mt-1">
                {activeReaders.map((reader, idx) => (
                  <li
                    key={reader.key}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 text-center font-mono text-xs font-extrabold tabular-nums shrink-0 ${
                          idx === 0
                            ? 'text-amber-600'
                            : idx === 1
                            ? 'text-slate-500'
                            : idx === 2
                            ? 'text-amber-800'
                            : 'text-slate-400'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0">
                        <MemberPhoto
                          foto={reader.foto}
                          jenisAnggota={reader.jenisAnggota}
                          jenisKelamin={reader.jenisKelamin}
                          alt={reader.nama}
                          className="w-full h-full object-cover object-top"
                          loading="lazy"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {reader.nama}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                          <span>{reader.jenisAnggota}</span>
                          {reader.kelas && reader.kelas !== '-' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{reader.kelas}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#0B428A] tabular-nums">
                        {leaderboardTab === 'peminjam'
                          ? `${reader.loanCount} buku`
                          : leaderboardTab === 'pengunjung'
                          ? `${reader.visitCount} kunjung`
                          : reader.loanCount > 0 && reader.visitCount > 0
                          ? `${reader.loanCount} pinjam`
                          : reader.loanCount > 0
                          ? `${reader.loanCount} buku`
                          : `${reader.visitCount} kunjung`}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {leaderboardTab === 'semua' && reader.loanCount > 0 && reader.visitCount > 0
                          ? `${reader.visitCount} kunjungan`
                          : reader.loanCount > 0
                          ? 'Aktif meminjam'
                          : 'Aktif berkunjung'}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  Belum ada catatan aktivitas pada kategori ini.
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Kunjungi perpustakaan dan isi presensi Buku Tamu atau pinjam buku untuk masuk daftar Duta Literasi.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Otomatis tercatat dari Buku Tamu &amp; Sirkulasi
            </span>
            <button
              type="button"
              onClick={onGoToBukuTamu}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0B428A] hover:text-[#1D5FD6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Isi Buku Tamu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Column: Info Layanan, Jam Operasional & Pengumuman Terkini */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col justify-between">
          <div className="space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#0B428A] shrink-0" />
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                    Info Layanan &amp; Pengumuman
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jadwal buka, ketentuan peminjaman, dan kabar perpustakaan
                </p>
              </div>
            </div>

            {/* Operational Utility Strip (3 hairline-divided cells, zero nested cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 bg-[#F8FAFC] rounded-xl border border-slate-200/70">
              <div className="p-3.5 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-[#0B428A] shrink-0" />
                  <span>Jam Layanan</span>
                </div>
                <div className="text-xs font-extrabold text-slate-900">
                  {settings.publikJamLayanan || 'Senin - Jumat'}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {settings.publikJamLayananDetail || '07.00 - 16.00 WIB'}
                </div>
              </div>

              <div className="p-3.5 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <BookOpen className="w-3.5 h-3.5 text-[#0B428A] shrink-0" />
                  <span>Batas Pinjam</span>
                </div>
                <div className="text-xs font-extrabold text-slate-900 tabular-nums">
                  Maks. {settings.maksimalBukuPinjam || 3} Buku
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Masa pinjam {settings.lamaPeminjamanHari || 7} hari
                </div>
              </div>

              <div className="p-3.5 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Phone className="w-3.5 h-3.5 text-[#0B428A] shrink-0" />
                  <span>Kontak Layanan</span>
                </div>
                <div className="text-xs font-extrabold text-slate-900 truncate">
                  {cleanWaDigits ? (
                    <a
                      href={`https://wa.me/${cleanWaDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0B428A] hover:underline"
                    >
                      {settings.publikWhatsappHelpdesk}
                    </a>
                  ) : (
                    settings.telepon || '-'
                  )}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {settings.publikInstagram || settings.email || 'Helpdesk Perpustakaan'}
                </div>
              </div>
            </div>

            {/* Editorial Announcements List */}
            <div className="divide-y divide-slate-100">
              {notices.map((notice) => (
                <div key={notice.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#0B428A]">
                      {notice.kicker}
                    </span>
                    <button
                      type="button"
                      onClick={notice.onAction}
                      className="text-[11px] font-semibold text-slate-500 hover:text-[#0B428A] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {notice.actionLabel} →
                    </button>
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                    {notice.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {notice.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 truncate">
              {settings.alamat || 'SMA Negeri 1 Kudus'}
            </span>
            <button
              type="button"
              onClick={onGoToInfo}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0B428A] hover:text-[#1D5FD6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Tata Tertib &amp; Profil</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
