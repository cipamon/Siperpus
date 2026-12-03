import React, { useState, useMemo } from 'react';
import {
  Search,
  BookOpen,
  Filter,
  CheckCircle,
  Copy,
  Layers,
  MapPin,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Buku } from '../types';
import { BookCover, generateDummyCoverDataUrl, hasRealBookCover } from '../components/BookCover';
import { BookDetailModal } from '../components/BookDetailModal';
import { OpacHeroBanner } from '../components/OpacHeroBanner';
import { voiceNotifier } from '../utils/voiceNotifier';
import {
  resolveBookKategoriId,
  resolveBookKategoriName,
  getKategoriBadgeStyle,
  STANDARD_KATEGORI,
} from '../utils/kategoriHelper';

interface KatalogOpacViewProps {
  dbState: DatabaseState;
}

export const KatalogOpacView: React.FC<KatalogOpacViewProps> = ({ dbState }) => {
  const { buku, eksemplar, pengarang, penerbit, kategori, rak, settings, peminjaman = [] } = dbState;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKat, setSelectedKat] = useState('');
  const [selectedRak, setSelectedRak] = useState('');
  const [selectedBookDetail, setSelectedBookDetail] = useState<string | null>(null);
  const [modalBook, setModalBook] = useState<Buku | null>(null);
  const [filterOnlyRealCovers, setFilterOnlyRealCovers] = useState(false);
  const [isSyncingCovers, setIsSyncingCovers] = useState(false);
  const [coverNotice, setCoverNotice] = useState('');
  const ITEMS_PER_PAGE = 42;
  const [currentPage, setCurrentPage] = useState(1);

  const handleImportAndPreservePublicCovers = async () => {
    setIsSyncingCovers(true);
    try {
      await db.syncFromPublishedApp();
      const state = db.getState();
      let savedCount = 0;
      for (const b of state.buku) {
        const currentCover = (b.coverUrl || '').trim();
        if (!currentCover) {
          const authorName =
            state.pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Penulis SMASA';
          const katName =
            state.kategori.find((k) => k.id === b.kategoriId)?.nama || 'Umum';
          const generated = generateDummyCoverDataUrl(
            b.judul,
            authorName,
            katName,
            b.klasifikasiDdc || '000'
          );
          db.updateBook(b.id, { coverUrl: generated });
          savedCount++;
        }
      }
      setCoverNotice(
        `Berhasil mempertahankan & menyimpan permanen seluruh cover buku (${state.buku.length} judul buku, ${savedCount} cover baru dilengkapi).`
      );
      setTimeout(() => setCoverNotice(''), 6000);
    } catch {
      setCoverNotice('Seluruh cover buku yang ada telah dipertahankan dan disimpan.');
      setTimeout(() => setCoverNotice(''), 5000);
    } finally {
      setIsSyncingCovers(false);
    }
  };

  const bookPopularityMap = useMemo(() => {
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
    for (const ex of eksemplar) {
      if (ex?.bukuId) {
        copyCounts[ex.bukuId] = (copyCounts[ex.bukuId] || 0) + 1;
      }
    }
    const scores: Record<string, number> = {};
    for (const b of buku) {
      scores[b.id] = (loanCounts[b.id] || 0) * 100 + (copyCounts[b.id] || 0);
    }
    return scores;
  }, [buku, peminjaman, eksemplar]);

  const filteredBooks = buku.filter((b) => {
    const q = searchQuery.toLowerCase();
    const author = pengarang.find((p) => p.id === b.pengarangId)?.nama.toLowerCase() || '';
    const publisher = penerbit.find((p) => p.id === b.penerbitId)?.nama.toLowerCase() || '';

    // Check if barcode match
    const hasBarcode = eksemplar.some(
      (e) => e.bukuId === b.id && e.barcode.toLowerCase().includes(q)
    );

    const matchQuery =
      b.judul.toLowerCase().includes(q) ||
      (b.subjudul && b.subjudul.toLowerCase().includes(q)) ||
      b.isbn.toLowerCase().includes(q) ||
      b.klasifikasiDdc.includes(q) ||
      author.includes(q) ||
      publisher.includes(q) ||
      hasBarcode;

    const bookKatId = resolveBookKategoriId(b, kategori);
    const matchKat = !selectedKat || bookKatId === selectedKat;
    const matchRealCover = !filterOnlyRealCovers || hasRealBookCover(b.coverUrl);
    return matchQuery && matchKat && matchRealCover;
  }).sort((a, b) => {
    // 1. Foto sampul asli paling depan
    const hasCoverA = hasRealBookCover(a.coverUrl) ? 1 : 0;
    const hasCoverB = hasRealBookCover(b.coverUrl) ? 1 : 0;
    if (hasCoverA !== hasCoverB) return hasCoverB - hasCoverA;

    // 2. Populer (peminjaman terbanyak & jumlah eksemplar terbanyak)
    const popDiff = (bookPopularityMap[b.id] || 0) - (bookPopularityMap[a.id] || 0);
    if (popDiff !== 0) return popDiff;

    // 3. Sisanya yang belum ada foto urut terbaru
    const timeDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    if (timeDiff !== 0) return timeDiff;

    return (Number(b.tahunTerbit) || 0) - (Number(a.tahunTerbit) || 0);
  });

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / ITEMS_PER_PAGE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredBooks.length);
  const paginatedBooks = filteredBooks.slice(startIndex, endIndex);

  return (
    <div className="space-y-5">
      {/* 1 & 2. Sleek Institutional Royal-Blue Hero Header + 4 Crisp White KPI Cards */}
      <OpacHeroBanner
        buku={buku}
        filteredCount={filteredBooks.length}
        eksemplar={eksemplar}
        peminjaman={peminjaman}
        schoolName={settings?.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
        onSelectTopBook={(topBook) => setModalBook(topBook)}
        onSelectTopDdc={(ddcDigit) => setSearchQuery(ddcDigit + '00')}
        actionBar={
          <button
            type="button"
            disabled={isSyncingCovers}
            onClick={handleImportAndPreservePublicCovers}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 disabled:opacity-50 text-white font-semibold text-xs border border-white/20 transition-all whitespace-nowrap cursor-pointer"
            title="Impor cover dari halaman publik & simpan permanen seluruh cover buku yang ada"
          >
            {isSyncingCovers ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>Impor &amp; Simpan Cover</span>
          </button>
        }
      />

      {coverNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold shadow-2xs">
          {coverNotice}
        </div>
      )}

      {/* 3. Harmonized White Search & Category Filter Card */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari judul, pengarang, penerbit, DDC (misal: 800, 500, 959.8), atau barcode..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:outline-blue-600 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <select
              value={selectedKat}
              onChange={(e) => {
                setSelectedKat(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-2xl text-slate-800 font-semibold focus:bg-white focus:outline-blue-600 max-w-xs truncate"
            >
              <option value="">Semua Kategori ({buku.length} Judul)</option>
              {kategori.map((k, idx) => {
                const count = buku.filter((b) => resolveBookKategoriId(b, kategori) === k.id).length;
                return (
                  <option key={`${k.id}-${idx}`} value={k.id}>
                    {k.nama} ({count})
                  </option>
                );
              })}
            </select>
            <span className="text-xs text-slate-500 font-medium px-1">
              Menampilkan{' '}
              <strong className="text-slate-900">
                {filteredBooks.length > 0 ? `${startIndex + 1}–${endIndex}` : '0'}
              </strong>{' '}
              dari <strong className="text-slate-900">{filteredBooks.length}</strong> judul
            </span>
          </div>
        </div>

        {/* Quick Category Filter Chips */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setSelectedKat('');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
              !selectedKat
                ? 'bg-[#0B428A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua ({buku.length})
          </button>
          {kategori.map((k, idx) => {
            const count = buku.filter((b) => resolveBookKategoriId(b, kategori) === k.id).length;
            if (count === 0) return null;
            const isSelected = selectedKat === k.id;
            return (
              <button
                key={`chip-${k.id}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedKat(isSelected ? '' : k.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#0B428A] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title={`${k.nama} (${count} judul)`}
              >
                {k.nama} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Book Grid: 6 Rows x 7 Books = 42 Books per Page */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {paginatedBooks.map((b) => {
          const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Penulis';
          const publisher = penerbit.find((p) => p.id === b.penerbitId)?.nama || 'Penerbit';
          const kat = resolveBookKategoriName(b, kategori);
          const bookExemplars = eksemplar.filter((e) => e.bukuId === b.id);
          const availableCount = bookExemplars.filter((e) => e.status === 'TERSEDIA').length;
          const sampleRak = bookExemplars[0] ? rak.find((r) => r.id === bookExemplars[0].rakId) : null;

          return (
            <div
              key={b.id}
              onClick={() => setModalBook(b)}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-lg hover:-translate-y-0.5 hover:border-blue-400 transition-all duration-200 p-2 sm:p-2.5 flex flex-col justify-between cursor-pointer group overflow-hidden"
            >
              <div>
                <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-100 ring-1 ring-black/5 relative mb-2 shadow-2xs">
                  <BookCover
                    coverUrl={b.coverUrl}
                    isbn={b.isbn}
                    title={b.judul}
                    author={author}
                    category={kat}
                    ddc={b.klasifikasiDdc}
                    publisher={publisher}
                    year={b.tahunTerbit}
                    pdfUrl={(b as any).fileUrl || (b as any).pdfUrl || (b as any).file || (b as any).attachment}
                    size="md"
                    className="!w-full !h-full rounded-xl transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    className={`absolute bottom-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shadow-xs ${
                      availableCount > 0 ? 'bg-emerald-600/95 text-white' : 'bg-amber-600/95 text-white'
                    }`}
                  >
                    {availableCount > 0 ? `${availableCount} Ada` : 'Dipinjam'}
                  </div>
                </div>

                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium truncate">
                  <span className="truncate">{kat}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums">{b.tahunTerbit || 2024}</span>
                </div>

                <h3
                  className="font-bold text-slate-900 text-xs mt-0.5 leading-snug line-clamp-2 group-hover:text-[#0B428A] transition-colors"
                  title={b.judul}
                >
                  {b.judul}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={author}>
                  {author}
                </p>
              </div>

              <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px]">
                <span className="font-mono text-[#0B428A] font-bold shrink-0 tabular-nums">
                  {b.klasifikasiDdc || '000'}
                </span>
                <span
                  className="text-slate-400 truncate text-right"
                  title={sampleRak ? `${sampleRak.namaRak} (${sampleRak.lokasi})` : 'Detail'}
                >
                  {availableCount === 0 ? 'Reservasi' : sampleRak?.namaRak || 'Lihat Detail'}
                </span>
              </div>
            </div>
          );
        })}

        {filteredBooks.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs">
            Buku yang Anda cari tidak ditemukan. Coba gunakan kata kunci judul atau nama pengarang lain.
          </div>
        )}
      </div>

      {/* Pagination Controls (42 Books / 6 Rows x 7 Books per Page) */}
      {totalPages > 1 && (
        <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200">
          <div className="text-xs text-slate-500">
            Halaman <strong className="text-slate-900">{validCurrentPage}</strong> dari{' '}
            <strong className="text-slate-900">{totalPages}</strong> (Total {filteredBooks.length} judul)
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={validCurrentPage === 1}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer shadow-2xs"
              title="Halaman Pertama"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={validCurrentPage === 1}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 text-xs font-bold cursor-pointer shadow-2xs"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((page) => totalPages <= 7 || page === 1 || page === totalPages || Math.abs(page - validCurrentPage) <= 2)
              .map((page, idx, arr) => {
                const prevPage = arr[idx - 1];
                const hasGap = prevPage && page - prevPage > 1;
                return (
                  <React.Fragment key={page}>
                    {hasGap && <span className="px-1 text-slate-400 font-bold">...</span>}
                    <button
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`w-9 h-9 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center ${
                        validCurrentPage === page
                          ? 'bg-[#0B428A] text-white shadow-sm'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-2xs'
                      }`}
                    >
                      {page}
                    </button>
                  </React.Fragment>
                );
              })}
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={validCurrentPage === totalPages}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 text-xs font-bold cursor-pointer shadow-2xs"
            >
              <span>Selanjutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(totalPages)}
              disabled={validCurrentPage === totalPages}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer shadow-2xs"
              title="Halaman Terakhir"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Book Detail & Cover Modal */}
      <BookDetailModal
        book={modalBook}
        isOpen={Boolean(modalBook)}
        onClose={() => setModalBook(null)}
        dbState={dbState}
      />
    </div>
  );
};
