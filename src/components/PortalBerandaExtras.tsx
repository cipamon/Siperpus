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
  ExternalLink,
} from 'lucide-react';
import { Anggota, Buku, Eksemplar, Kategori, Kunjungan, Peminjaman, Pengarang, Settings } from '../types';
import { BookCover, hasRealBookCover } from './BookCover';
import { MemberPhoto } from './MemberPhoto';
import { resolveBookKategoriName } from '../utils/kategoriHelper';
import {
  ExternalPortalItem,
  ExternalPortalMode,
  INDONESIAN_LIBRARY_PORTALS,
  JOURNAL_PORTALS,
  WORLD_REPOSITORY_PORTALS,
} from '../data/externalLibraries';
import { Portal3DLogo } from './JejaringPerpustakaanView';
import { FasilitasLayananSection } from './FasilitasLayananSection';
import { KontakMedsosDisplay } from './KontakMedsosLinks';
import { ExternalGuestVisit } from '../utils/embedUrlHelper';
import { buildVisitMemberIndex, resolveVisitMemberSafely } from '../utils/memberNameMatch';
import pixarJamOperasional from '../assets/images/pixar_jam_operasional_1796398476532.jpg';
import pixarKetentuanSirkulasi from '../assets/images/pixar_ketentuan_sirkulasi_1796398478119.jpg';
import pixarHelpdeskKontak from '../assets/images/pixar_helpdesk_kontak_1796398477373.jpg';

const ALL_VERIFIED_PORTALS: ExternalPortalItem[] = [
  ...INDONESIAN_LIBRARY_PORTALS,
  ...WORLD_REPOSITORY_PORTALS,
  ...JOURNAL_PORTALS,
];

const pickVerifiedPortals = (ids: string[]): ExternalPortalItem[] =>
  ids
    .map((id) => ALL_VERIFIED_PORTALS.find((p) => p.id === id))
    .filter((p): p is ExternalPortalItem => Boolean(p));

const FEATURED_EXTERNAL_LIBRARIES: ExternalPortalItem[] = pickVerifiedPortals([
  'perpusnas',
  'perpusda-jateng',
  'perpusda-kudus',
  'ipusnas',
  'bintangpusnas',
  'sibi',
]);

const ADDITIONAL_EXTERNAL_LIBRARIES: ExternalPortalItem[] = pickVerifiedPortals([
  'opac-jateng',
  'kbbi-daring',
  'google-books',
  'openlibrary',
  'internet-archive',
  'wikisource-id',
]);

const FEATURED_JOURNAL_PORTALS: ExternalPortalItem[] = pickVerifiedPortals([
  'j-garuda',
  'j-sinta',
  'j-brin',
  'j-nature-comms',
  'j-plos-one',
  'j-doaj-dir',
]);

interface PortalBerandaExtrasProps {
  buku: Buku[];
  eksemplar: Eksemplar[];
  pengarang: Pengarang[];
  kategori: Kategori[];
  peminjaman: Peminjaman[];
  kunjungan: Kunjungan[];
  externalVisits?: ExternalGuestVisit[];
  hasExternalGuestbookSource?: boolean;
  anggota: Anggota[];
  settings: Settings;
  ebookCount: number;
  requestBukuCount: number;
  hideNoticePanel?: boolean;
  onSelectBook: (book: Buku) => void;
  onGoToOpac: () => void;
  onGoToRuangBaca: () => void;
  onGoToBukuTamu: () => void;
  onGoToRequestBuku: () => void;
  onGoToInfo: () => void;
  onGoToJejaring?: (mode: ExternalPortalMode) => void;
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
  externalVisits = [],
  hasExternalGuestbookSource = false,
  anggota,
  settings,
  ebookCount,
  requestBukuCount,
  hideNoticePanel = false,
  onSelectBook,
  onGoToOpac,
  onGoToRuangBaca,
  onGoToBukuTamu,
  onGoToRequestBuku,
  onGoToInfo,
  onGoToJejaring,
}) => {
  const popularShelfRef = useRef<HTMLDivElement | null>(null);
  const [leaderboardTab, setLeaderboardTab] = useState<'semua' | 'peminjam' | 'pengunjung'>('semua');
  const [leaderboardCategory, setLeaderboardCategory] = useState<'siswa' | 'semua' | 'guru'>('siswa');
  const [failedCoverIds, setFailedCoverIds] = useState<Record<string, boolean>>({});

  // 1. Etalase Buku Terpopuler (khusus buku yang memiliki cover asli & berhasil dimuat; urut peminjaman terbanyak -> eksemplar terbanyak)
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

    const booksWithRealCover = buku.filter(
      (b) => hasRealBookCover(b.coverUrl) && !failedCoverIds[b.id]
    );

    const sorted = [...booksWithRealCover].sort((a, b) => {
      const loansA = loanCounts[a.id] || 0;
      const loansB = loanCounts[b.id] || 0;
      if (loansA !== loansB) return loansB - loansA;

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
  }, [buku, peminjaman, eksemplar, pengarang, kategori, failedCoverIds]);

  // 2. Papan Pemustaka Teraktif (Duta Literasi: gabungan Buku Tamu Web + Sematan Eksternal + Sirkulasi)
  const { activeReaders, periodLabel } = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const memberIndex = buildVisitMemberIndex(anggota);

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
        if (existing) {
          if (!existing.kelas && fallbackKelas) existing.kelas = fallbackKelas;
          return existing;
        }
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

      const seenVisitKeys = new Set<string>();
      const makeVisitFp = (tanggal?: string, nama?: string, waktu?: string) => {
        const normName = String(nama || '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const t = String(waktu || '').trim();
        const timePart = t.length >= 8 ? t.slice(0, 8) : t.slice(0, 5);
        return `${String(tanggal || '').trim()}|${normName}|${timePart}`;
      };

      // A. Kunjungan tersimpan di Database Web (sudah mencakup bawaan web + hasil sinkron sematan/embed)
      for (const k of kunjungan) {
        if (onlyCurrentMonth && !(k.tanggal || '').startsWith(currentMonthPrefix)) continue;
        const member = resolveVisitMemberSafely(memberIndex, {
          anggotaId: k.anggotaId,
          nomorAnggota: k.nomorAnggota,
          nama: k.nama,
        });
        seenVisitKeys.add(makeVisitFp(k.tanggal, k.nama, k.waktuMasuk));
        if (member?.nama) {
          seenVisitKeys.add(makeVisitFp(k.tanggal, member.nama, k.waktuMasuk));
        }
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

      // B. Kunjungan live tambahan dari postMessage/feed yang belum masuk ke db.kunjungan (dideduplikasi)
      for (const ev of externalVisits) {
        const cleanName = (ev.nama || '').trim();
        if (!cleanName) continue;
        if (onlyCurrentMonth) {
          if (!ev.tanggal || !ev.tanggal.startsWith(currentMonthPrefix)) continue;
        }
        const member = resolveVisitMemberSafely(memberIndex, {
          nomorAnggota: ev.nomorAnggota,
          nama: cleanName,
        });
        const fp = makeVisitFp(ev.tanggal, cleanName, ev.waktuMasuk);
        const fpMember = member?.nama ? makeVisitFp(ev.tanggal, member.nama, ev.waktuMasuk) : '';
        if (seenVisitKeys.has(fp) || (fpMember && seenVisitKeys.has(fpMember))) continue;
        seenVisitKeys.add(fp);
        if (fpMember) seenVisitKeys.add(fpMember);
        const key = member ? `m:${member.id}` : `n:${cleanName.toLowerCase()}`;
        const entry = upsert(
          key,
          cleanName,
          member,
          ev.jenisPengunjung || 'Siswa',
          ev.kelas
        );
        entry.visitCount += 1;
        entry.totalScore += 1;
      }

      // C. Transaksi Peminjaman Sirkulasi
      for (const pj of peminjaman) {
        if (onlyCurrentMonth && !(pj.tanggalPinjam || '').startsWith(currentMonthPrefix)) continue;
        const member = resolveVisitMemberSafely(memberIndex, {
          anggotaId: pj.anggotaId,
          nomorAnggota: pj.nomorAnggota,
          nama: pj.namaAnggota,
        });
        const key = member ? `m:${member.id}` : `n:${(pj.namaAnggota || 'anggota').trim().toLowerCase()}`;
        const entry = upsert(key, pj.namaAnggota || 'Anggota', member, 'Siswa', pj.kelas);
        const booksCount = Array.isArray(pj.items) && pj.items.length > 0 ? pj.items.length : (pj.jumlahBuku || 1);
        entry.loanCount += booksCount;
        entry.totalScore += booksCount * 2;
      }

      return Array.from(map.values());
    };

    const base = buildLeaderboard(false).filter((item) => {
      if (leaderboardCategory === 'semua') return true;
      const jenisLower = (item.jenisAnggota || '').trim().toLowerCase();
      const kelasLower = (item.kelas || '').trim().toLowerCase();
      const isGuruTendik =
        jenisLower.includes('guru') ||
        jenisLower.includes('tendik') ||
        jenisLower.includes('tenaga kependidikan') ||
        jenisLower.includes('staff') ||
        jenisLower.includes('staf') ||
        /\b(guru|tendik|tenaga kependidikan|staff|staf|karyawan|pegawai|tata usaha|kepala sekolah|pustakawan)\b/i.test(kelasLower);

      if (leaderboardCategory === 'guru') {
        return isGuruTendik;
      }
      if (jenisLower !== 'siswa' && jenisLower !== 'pelajar' && jenisLower !== 'murid') {
        return false;
      }
      if (isGuruTendik || /\bumum\b/i.test(kelasLower)) {
        return false;
      }
      return true;
    });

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
      periodLabel: 'Akumulasi All-Time',
    };
  }, [kunjungan, externalVisits, peminjaman, anggota, leaderboardTab, leaderboardCategory]);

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

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* D. BUKU TERPOPULER (Horizontal Showcase matching Koleksi Terbaru) */}
      {popularBooks.length > 0 && (
        <section
          aria-labelledby="buku-terpopuler-heading"
          className="bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
                Favorit Pemustaka
              </div>
              <h2
                id="buku-terpopuler-heading"
                className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5"
              >
                Buku <span className="text-[#2563EB]">Terpopuler</span>
              </h2>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onGoToOpac}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Lihat Semua di Katalog OPAC</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => popularShelfRef.current?.scrollBy({ left: -420, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Geser buku terpopuler ke kiri"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => popularShelfRef.current?.scrollBy({ left: 420, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Geser buku terpopuler ke kanan"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={popularShelfRef}
            className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-2 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {popularBooks.map((item, idx) => (
              <button
                key={item.book.id}
                type="button"
                onClick={() => onSelectBook(item.book)}
                className="w-[146px] sm:w-[162px] lg:w-[172px] shrink-0 bg-[#F9FBFF] hover:bg-white rounded-2xl border border-slate-200/75 p-2.5 shadow-2xs hover:shadow-lg hover:-translate-y-1 hover:border-blue-300 transition-all text-left flex flex-col cursor-pointer group"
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
                    onAllImagesFailed={() => {
                      setFailedCoverIds((prev) =>
                        prev[item.book.id] ? prev : { ...prev, [item.book.id]: true }
                      );
                    }}
                  />
                  <div className="absolute top-2 left-2 z-10 w-6 h-6 rounded-full bg-[#2563EB]/92 text-white text-[11px] font-extrabold font-mono tabular-nums flex items-center justify-center shadow-xs">
                    {String(idx + 1).padStart(2, '0')}
                  </div>
                </div>

                <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#2563EB] transition-colors">
                  {item.book.judul}
                </h3>

                <div className="mt-auto pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                  <span className="truncate">{item.author}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums font-semibold text-[#2563EB]">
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

      {/* E. DUA KOLOM: PEMUSTAKA TERAKTIF (DUTA LITERASI) & INFO LAYANAN / KONTAK */}
      <section aria-label="Duta Literasi dan Informasi Layanan" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Papan Pemustaka Teraktif */}
        <div
          className={`${
            hideNoticePanel ? 'lg:col-span-7' : 'lg:col-span-6'
          } bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 flex flex-col justify-between`}
        >
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                    Pemustaka <span className="text-[#2563EB]">Teraktif</span>
                  </h2>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Filter kategori pemustaka"
                    value={leaderboardCategory}
                    onChange={(e) => setLeaderboardCategory(e.target.value as 'siswa' | 'semua' | 'guru')}
                    className="bg-transparent text-xs font-semibold text-slate-600 hover:text-slate-900 focus:outline-none cursor-pointer pr-0.5"
                  >
                    <option value="siswa">Duta Literasi Siswa</option>
                    <option value="semua">Semua Kategori (Siswa &amp; Guru)</option>
                    <option value="guru">Guru &amp; Staf Tendik</option>
                  </select>
                  <span aria-hidden="true">·</span>
                  <span>{periodLabel}</span>
                </div>
              </div>

              {/* Functional Segmented Filter */}
              <div className="inline-flex items-center gap-1 p-1 bg-[#F1F6FF] border border-blue-100 rounded-full self-start sm:self-auto">
                {[
                  { id: 'semua' as const, label: 'Semua' },
                  { id: 'peminjam' as const, label: 'Peminjam' },
                  { id: 'pengunjung' as const, label: 'Pengunjung' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLeaderboardTab(tab.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      leaderboardTab === tab.id
                        ? 'bg-[#2563EB] text-white shadow-2xs'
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

                      <div className="w-10 aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 border border-slate-200/90 shadow-2xs shrink-0">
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
                      <div className="text-xs sm:text-sm font-extrabold text-[#2563EB] tabular-nums">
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
              {hasExternalGuestbookSource || externalVisits.length > 0
                ? 'Otomatis tercatat dari Buku Tamu Web, Sematan & Sirkulasi'
                : 'Otomatis tercatat dari Buku Tamu & Sirkulasi'}
            </span>
            <button
              type="button"
              onClick={onGoToBukuTamu}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Isi Buku Tamu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Column: Operational Info & Helpdesk (Compact when notices already shown above) */}
        <div
          className={`${
            hideNoticePanel ? 'lg:col-span-5' : 'lg:col-span-6'
          } bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 flex flex-col justify-between`}
        >
          <div className="space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                    {hideNoticePanel ? (
                      <>
                        Jadwal &amp; <span className="text-[#2563EB]">Kontak Layanan</span>
                      </>
                    ) : (
                      'Info Layanan & Pengumuman'
                    )}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jam operasional, ketentuan sirkulasi, dan layanan bantuan pemustaka
                </p>
              </div>
            </div>

            {/* Operational Utility Cards (Clean soft pastel rows with Pixar 3D icons) */}
            <div className={hideNoticePanel ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 bg-[#F8FAFC] rounded-2xl border border-slate-200/70'}>
              <div className={hideNoticePanel ? 'group p-4 rounded-2xl bg-[#EEF5FF] border border-blue-100 flex items-center gap-3.5 hover:border-blue-200 transition-colors' : 'p-3.5 space-y-0.5'}>
                {hideNoticePanel ? (
                  <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 ring-1 ring-blue-200/70 shadow-[0_8px_18px_-6px_rgba(37,99,235,0.25)] bg-[#EEF5FF]">
                    <img
                      src={pixarJamOperasional}
                      alt="Ikon 3D Jam Operasional"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>Jam Layanan</span>
                  </div>
                )}
                <div className="min-w-0">
                  {hideNoticePanel && <div className="text-[11px] font-bold text-[#2563EB]">Jam Operasional</div>}
                  <div className="text-sm font-extrabold text-slate-900 leading-snug whitespace-pre-line">
                    {(settings.publikJamLayanan || 'Senin - Kamis (07.00 - 15.30 WIB),\nJumat (07.00 - 14.00 WIB)').replace(
                      /\),\s+(?=(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu)\b)/gi,
                      '),\n'
                    )}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums whitespace-pre-line">
                    {settings.publikJamLayananDetail || 'Sabtu, Minggu & Hari Libur Nasional: Tutup'}
                  </div>
                </div>
              </div>

              <div className={hideNoticePanel ? 'group p-4 rounded-2xl bg-[#ECFDF5] border border-emerald-100 flex items-center gap-3.5 hover:border-emerald-200 transition-colors' : 'p-3.5 space-y-0.5'}>
                {hideNoticePanel ? (
                  <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 ring-1 ring-emerald-200/70 shadow-[0_8px_18px_-6px_rgba(5,150,105,0.22)] bg-[#ECFDF5]">
                    <img
                      src={pixarKetentuanSirkulasi}
                      alt="Ikon 3D Ketentuan Sirkulasi"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <BookOpen className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>Batas Pinjam</span>
                  </div>
                )}
                <div className="min-w-0">
                  {hideNoticePanel && <div className="text-[11px] font-bold text-[#059669]">Ketentuan Sirkulasi</div>}
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                    Maks. {settings.maksimalBukuPinjam || 3} Buku / Anggota
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    Masa pinjam {settings.lamaPeminjamanHari || 7} hari kalender
                  </div>
                </div>
              </div>

              <div className={hideNoticePanel ? 'group p-4 rounded-2xl bg-[#F5F3FF] border border-violet-100 flex items-start gap-3.5 hover:border-violet-200 transition-colors' : 'p-3.5 space-y-1'}>
                {hideNoticePanel ? (
                  <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 ring-1 ring-violet-200/70 shadow-[0_8px_18px_-6px_rgba(124,58,237,0.22)] bg-[#F5F3FF]">
                    <img
                      src={pixarHelpdeskKontak}
                      alt="Ikon 3D Helpdesk dan Kontak"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <Phone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>Kontak &amp; Media Sosial</span>
                  </div>
                )}
                <KontakMedsosDisplay settings={settings} variant={hideNoticePanel ? 'beranda' : 'profil'} />
              </div>
            </div>

            {/* Editorial Announcements List (Only when hideNoticePanel is false) */}
            {!hideNoticePanel && (
              <div className="divide-y divide-slate-100">
                {notices.map((notice) => (
                  <div key={notice.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#2563EB] flex items-center gap-1">
                        <Megaphone className="w-3 h-3" />
                        {notice.kicker}
                      </span>
                      <button
                        type="button"
                        onClick={notice.onAction}
                        className="text-[11px] font-semibold text-slate-500 hover:text-[#2563EB] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 truncate">
              {settings.alamat || 'SMA Negeri 1 Kudus'}
            </span>
            <button
              type="button"
              onClick={onGoToInfo}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Tata Tertib &amp; Profil</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* F. FASILITAS, LAYANAN UNGGULAN & SARANA PENUNJANG PERPUSTAKAAN        */}
      {/* ===================================================================== */}
      <FasilitasLayananSection
        schoolName={settings.namaSekolah || 'SMA Negeri 1 Kudus'}
        maxLoanBooks={settings.maksimalBukuPinjam || 3}
        loanDays={settings.lamaPeminjamanHari || 7}
        variant="tabbed"
        onGoToOpac={onGoToOpac}
        onGoToRuangBaca={onGoToRuangBaca}
        onGoToBukuTamu={onGoToBukuTamu}
        onGoToRequestBuku={onGoToRequestBuku}
        onGoToJejaring={onGoToJejaring ? () => onGoToJejaring('nasional') : undefined}
        onGoToInfo={onGoToInfo}
      />

      {/* ===================================================================== */}
      {/* G. JEJARING PERPUSTAKAAN MITRA (LOGO ASLI RESMI DALAM BINGKAI 3D)     */}
      {/* ===================================================================== */}
      <section aria-label="Jejaring Perpustakaan Mitra" className="pt-2 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#2563EB]">
              Jejaring Perpustakaan &amp; Literasi Terbuka
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Akses Perpustakaan <span className="text-[#2563EB]">Nasional, Daerah &amp; Digital</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Perluas referensi belajar langsung ke portal resmi Perpusnas RI, Perpusda Jawa Tengah, Perpusda Kabupaten Kudus, dan jaringan perpustakaan digital Indonesia.
            </p>
          </div>
          {onGoToJejaring ? (
            <button
              type="button"
              onClick={() => onGoToJejaring('nasional')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <span>Lihat Semua {INDONESIAN_LIBRARY_PORTALS.length} Perpustakaan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
              {INDONESIAN_LIBRARY_PORTALS.length + WORLD_REPOSITORY_PORTALS.length} portal resmi dapat diakses
            </div>
          )}
        </div>

        {/* 6 Featured Partner Library Cards with Authentic Official Logos in 3D Medallions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURED_EXTERNAL_LIBRARIES.map((lib) => (
            <a
              key={lib.id}
              href={lib.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-3.5 p-4 rounded-3xl bg-white border border-slate-200/75 shadow-[0_8px_24px_-12px_rgba(14,52,126,0.08)] hover:border-blue-300 hover:shadow-[0_14px_30px_-14px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Portal3DLogo item={lib} size="lg" />

              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                      {lib.name}
                    </h3>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-colors" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                    <span className="truncate">{lib.institution}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 font-semibold text-slate-600">{lib.scope}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {lib.description}
                  </p>
                </div>
                <div className="mt-2 text-[11px] font-bold text-[#2563EB] truncate">
                  {lib.domain}
                </div>
              </div>
            </a>
          ))}
        </div>

        {/* Secondary Curated Indonesian & Global Digital Libraries with Authentic Official Logos */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-700 tracking-tight">
              Perpustakaan Digital &amp; Repositori Dunia Pilihan
            </h3>
            {onGoToJejaring ? (
              <button
                type="button"
                onClick={() => onGoToJejaring('dunia')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <span>Lihat Semua {WORLD_REPOSITORY_PORTALS.length} Repositori Dunia</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                Klik untuk membuka portal resmi di tab baru
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ADDITIONAL_EXTERNAL_LIBRARIES.map((extra) => (
              <a
                key={extra.id}
                href={extra.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/95 border border-slate-200/75 hover:bg-white hover:border-blue-300 hover:shadow-[0_10px_24px_-14px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <Portal3DLogo item={extra} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                      {extra.name}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-colors" />
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                    <span className="shrink-0 font-semibold text-slate-600">{extra.scope}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{extra.description}</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Curated National & International Open-Access Journals Preview */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-700 tracking-tight">
              Akses Jurnal Ilmiah Nasional &amp; Internasional Pilihan
            </h3>
            {onGoToJejaring ? (
              <button
                type="button"
                onClick={() => onGoToJejaring('jurnal')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <span>Lihat Semua {JOURNAL_PORTALS.length} Jurnal Ilmiah</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                {JOURNAL_PORTALS.length} portal jurnal ilmiah dapat diakses
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FEATURED_JOURNAL_PORTALS.map((journal) => (
              <a
                key={journal.id}
                href={journal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/95 border border-slate-200/75 hover:bg-white hover:border-blue-300 hover:shadow-[0_10px_24px_-14px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <Portal3DLogo item={journal} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                      {journal.name}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-colors" />
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                    <span className="shrink-0 font-semibold text-slate-600">{journal.scope}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{journal.description}</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
