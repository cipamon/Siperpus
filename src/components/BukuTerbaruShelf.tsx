import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Sparkles,
  Play,
  Pause,
  ArrowRight,
  Layers,
  Globe,
  Library,
} from 'lucide-react';
import { Buku, Pengarang, Kategori } from '../types';
import { BookCover, hasRealBookCover } from './BookCover';

export interface VirtualEbookItem {
  id: string;
  title: string;
  writer?: string;
  publisher?: string;
  published_year?: string;
  category?: string;
  subject?: string;
  image?: string;
  attachment?: string;
  description?: string;
  sourceUrl?: string;
  sibiUrl?: string;
  level?: string;
  class?: string;
  isbn?: string;
  curriculum?: string;
  book_type?: string;
  type?: string;
  source?: 'SIBI' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'ROWLAND' | 'SMADA' | 'UIMEDAN' | 'KEMENDIKDASMEN' | 'SEKOLAH' | 'EBOOK_SUNNAH' | 'CBT_UGM';
  ddc?: string;
  isCustom?: boolean;
}

export interface ShelfUnifiedItem {
  id: string;
  isVirtual: boolean;
  title: string;
  author: string;
  category: string;
  coverUrl: string;
  year: string;
  tag: string;
  attachment?: string;
  description?: string;
  raw: Buku | VirtualEbookItem;
  hasRealCover: boolean;
}

interface BukuTerbaruShelfProps {
  buku: Buku[];
  pengarang: Pengarang[];
  kategori: Kategori[];
  virtualEbooks?: VirtualEbookItem[];
  onSelectBook: (book: Buku) => void;
  onSelectVirtualEbook?: (ebook: VirtualEbookItem) => void;
  onViewAll?: () => void;
  title?: string;
  subtitle?: string;
}

export const BukuTerbaruShelf: React.FC<BukuTerbaruShelfProps> = ({
  buku,
  pengarang,
  kategori,
  virtualEbooks = [],
  onSelectBook,
  onSelectVirtualEbook,
  onViewAll,
  title = 'Buku Terbaru & Ruang Baca Virtual',
  subtitle = 'Koleksi buku fisik perpustakaan dan buku elektronik resmi siap baca',
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [hoveredBookId, setHoveredBookId] = useState<string | null>(null);
  const [filterSource, setFilterSource] = useState<'all' | 'fisik' | 'virtual'>('all');

  // Unified items list based on active filter
  const itemsList = useMemo<ShelfUnifiedItem[]>(() => {
    // 1. Process physical books
    const fisikItems: ShelfUnifiedItem[] = (Array.isArray(buku) ? buku : [])
      .map((b) => {
        const author = pengarang.find((p) => p.id === b.pengarangId)?.nama || 'Penulis SMASA';
        const cat = kategori.find((k) => k.id === b.kategoriId)?.nama || 'Katalog Perpustakaan';
        const hasCover = hasRealBookCover(b.coverUrl);
        return {
          id: `fisik-${b.id}`,
          isVirtual: false,
          title: b.judul,
          author,
          category: cat,
          coverUrl: b.coverUrl || '',
          year: String(b.tahunTerbit || 'Terbaru'),
          tag: 'BUKU FISIK',
          raw: b,
          hasRealCover: hasCover,
        };
      })
      .sort((a, b) => {
        if (a.hasRealCover !== b.hasRealCover) return b.hasRealCover ? 1 : -1;
        const rawA = a.raw as Buku;
        const rawB = b.raw as Buku;
        const dateA = new Date(rawA.createdAt || 0).getTime();
        const dateB = new Date(rawB.createdAt || 0).getTime();
        return dateB - dateA;
      });

    // 2. Process virtual e-books from Ruang Baca Virtual
    const virtualItems: ShelfUnifiedItem[] = (Array.isArray(virtualEbooks) ? virtualEbooks : [])
      .map((eb) => {
        const hasCover = Boolean(eb.image && eb.image.trim().length > 0 && eb.image.startsWith('http'));
        return {
          id: `virtual-${eb.id}`,
          isVirtual: true,
          title: eb.title,
          author: eb.writer || 'Penulis Literasi',
          category: eb.category || 'Ruang Baca Virtual',
          coverUrl: eb.image || '',
          year: eb.published_year || '2024',
          tag: 'E-BOOK DIGITAL',
          attachment: eb.attachment || eb.sourceUrl || eb.sibiUrl,
          description: eb.description,
          raw: eb,
          hasRealCover: hasCover,
        };
      })
      .sort((a, b) => (a.hasRealCover !== b.hasRealCover ? (b.hasRealCover ? 1 : -1) : 0));

    if (filterSource === 'fisik') {
      return fisikItems.slice(0, 24);
    }
    if (filterSource === 'virtual') {
      return virtualItems.slice(0, 24);
    }

    // 'all': Combine top physical books and virtual e-books with covers
    const topFisik = fisikItems.slice(0, 14);
    const topVirtual = virtualItems.slice(0, 14);

    const merged: ShelfUnifiedItem[] = [];
    const maxLen = Math.max(topFisik.length, topVirtual.length);
    for (let i = 0; i < maxLen; i++) {
      if (topFisik[i]) merged.push(topFisik[i]);
      if (topVirtual[i]) merged.push(topVirtual[i]);
    }

    return merged.slice(0, 24);
  }, [buku, pengarang, kategori, virtualEbooks, filterSource]);

  // Duplicate for seamless infinite loop (two identical halves)
  const displayItems = useMemo(() => {
    if (itemsList.length === 0) return [];
    if (itemsList.length < 8) {
      return [...itemsList, ...itemsList, ...itemsList];
    }
    return [...itemsList, ...itemsList];
  }, [itemsList]);

  // Smooth continuous auto-scrolling with seamless half-loop reset
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isPlaying || isHovered || displayItems.length === 0) return;

    let animationFrameId: number;
    const speed = 0.75; // pixels per frame

    const step = () => {
      const el = scrollContainerRef.current;
      if (!el) return;

      const halfScroll = el.scrollWidth / 2;
      if (halfScroll > 0 && el.scrollLeft >= halfScroll) {
        el.scrollLeft -= halfScroll;
      } else {
        el.scrollLeft += speed;
      }

      animationFrameId = requestAnimationFrame(step);
    };

    animationFrameId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, isHovered, displayItems.length]);

  // Manual Left / Right arrow navigation
  const handleScroll = (direction: 'left' | 'right') => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollAmount = Math.max(container.clientWidth * 0.6, 260);
    container.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });

    setTimeout(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const halfScroll = el.scrollWidth / 2;
      if (halfScroll > 0) {
        if (el.scrollLeft >= halfScroll) {
          el.scrollLeft -= halfScroll;
        } else if (el.scrollLeft <= 0) {
          el.scrollLeft += halfScroll;
        }
      }
    }, 380);
  };

  const handleItemClick = (item: ShelfUnifiedItem) => {
    if (item.isVirtual) {
      if (onSelectVirtualEbook) {
        onSelectVirtualEbook(item.raw as VirtualEbookItem);
      }
    } else {
      onSelectBook(item.raw as Buku);
    }
  };

  if (itemsList.length === 0) {
    return null;
  }

  return (
    <div className="w-full relative select-none">
      {/* Bookshelf Section Header & Filter Tabs (SLiMS OPAC Style) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 sm:px-6 mb-2">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h2 className="text-xs sm:text-sm font-black text-white tracking-wide uppercase drop-shadow-sm">
                {title}
              </h2>

              {/* Source Switcher Pills */}
              <div className="inline-flex items-center bg-slate-900/90 rounded-lg p-0.5 border border-slate-700/80 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setFilterSource('all')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    filterSource === 'all'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Tampilkan Gabungan Buku Fisik & E-Book Virtual"
                >
                  Semua ({buku.length + virtualEbooks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterSource('fisik')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                    filterSource === 'fisik'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Hanya Buku Cetak Fisik Perpustakaan"
                >
                  <Library className="w-2.5 h-2.5" />
                  <span>Buku Fisik</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterSource('virtual')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                    filterSource === 'virtual'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Hanya E-Book Ruang Baca Virtual"
                >
                  <Globe className="w-2.5 h-2.5" />
                  <span>E-Book Digital</span>
                </button>
              </div>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-400 hidden md:block">
              {subtitle} • Klik buku untuk detail atau baca langsung
            </p>
          </div>
        </div>

        {/* Shelf Controls: Play/Pause, Navigation, and View All */}
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer border ${
              isPlaying
                ? 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700'
                : 'bg-amber-600 hover:bg-amber-500 text-white border-amber-500 shadow-xs'
            }`}
            title={isPlaying ? 'Jeda Animasi Geser' : 'Putar Animasi Geser Otomatis'}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3 h-3" />
                <span className="hidden sm:inline">Jeda</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span className="hidden sm:inline">Putar</span>
              </>
            )}
          </button>

          <div className="inline-flex items-center bg-slate-900/80 p-0.5 rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={() => handleScroll('left')}
              className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Geser ke Kiri"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="w-[1px] h-3 bg-slate-700 mx-0.5" />
            <button
              type="button"
              onClick={() => handleScroll('right')}
              className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Geser ke Kanan"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="px-2.5 py-1 bg-blue-600/90 hover:bg-blue-600 text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <span>Katalog</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Realistic 3D Wooden Bookshelf Stage (Authentic SLiMS Akasia Style) */}
      <div
        className="relative w-full overflow-hidden group/stage"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setHoveredBookId(null);
        }}
      >
        {/* Soft Ambient Spotlight Glow */}
        <div
          className="absolute -top-10 inset-x-0 h-24 pointer-events-none z-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 50% at 50% 0%, rgba(254, 243, 199, 0.12) 0%, rgba(30, 58, 138, 0.05) 50%, transparent 100%)',
          }}
        />

        {/* Tall SLiMS-style Semi-Transparent Left Navigation Chevron */}
        <button
          type="button"
          onClick={() => handleScroll('left')}
          className="absolute left-0 top-3 bottom-10 z-30 w-8 sm:w-10 bg-black/45 hover:bg-black/75 text-white/80 hover:text-white backdrop-blur-xs flex items-center justify-center transition-all cursor-pointer opacity-70 group-hover/stage:opacity-100 border-r border-white/10"
          title="Geser Buku Sebelumnya"
        >
          <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
        </button>

        {/* Tall SLiMS-style Semi-Transparent Right Navigation Chevron */}
        <button
          type="button"
          onClick={() => handleScroll('right')}
          className="absolute right-0 top-3 bottom-10 z-30 w-8 sm:w-10 bg-black/45 hover:bg-black/75 text-white/80 hover:text-white backdrop-blur-xs flex items-center justify-center transition-all cursor-pointer opacity-70 group-hover/stage:opacity-100 border-l border-white/10"
          title="Geser Buku Berikutnya"
        >
          <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
        </button>

        {/* Books Track Container */}
        <div
          ref={scrollContainerRef}
          className="flex items-end gap-4 sm:gap-6 px-8 sm:px-14 pt-5 pb-0 overflow-x-auto scrollbar-none relative z-10"
          style={{
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {displayItems.map((item, idx) => {
            const isThisHovered = hoveredBookId === `${item.id}-${idx}`;

            return (
              <div
                key={`${item.id}-${idx}`}
                onMouseEnter={() => setHoveredBookId(`${item.id}-${idx}`)}
                onMouseLeave={() => setHoveredBookId(null)}
                onClick={() => handleItemClick(item)}
                className="flex-shrink-0 group/book cursor-pointer relative transition-all duration-300 pb-0"
                style={{
                  transform: isThisHovered
                    ? 'translateY(-14px) scale(1.05)'
                    : 'translateY(0) scale(1)',
                  zIndex: isThisHovered ? 25 : 10,
                }}
              >
                {/* Floating Tooltip Info when Hovered */}
                {isThisHovered && (
                  <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-40 bg-slate-950/95 text-white text-[11px] px-3 py-1.5 rounded-xl border border-amber-400/60 shadow-2xl backdrop-blur-md whitespace-nowrap pointer-events-none animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider ${
                          item.isVirtual
                            ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {item.tag}
                      </span>
                      <span className="text-[10px] text-slate-300 truncate max-w-[170px]">
                        {item.year}
                      </span>
                    </div>
                    <div className="font-extrabold text-amber-300 truncate max-w-[210px]">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate max-w-[210px] mt-0.5">
                      {item.author}
                    </div>
                    <div className="text-[9px] text-emerald-400 font-semibold mt-0.5">
                      {item.isVirtual
                        ? 'Klik untuk baca langsung / buka e-book'
                        : 'Klik untuk lokasi rak & info eksemplar'}
                    </div>
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-950" />
                  </div>
                )}

                {/* Standing Book with 3D Spine and Drop Shadow */}
                <div className="relative">
                  {/* Category Pill Tag on Book Top */}
                  {item.isVirtual && (
                    <div className="absolute -top-2.5 left-2 z-20">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-teal-600/90 text-white text-[9px] font-black shadow-md border border-teal-400/50">
                        ⚡ E-BOOK
                      </span>
                    </div>
                  )}

                  {/* Book Spine Shadow Left */}
                  <div className="absolute left-0 top-0 bottom-0 w-2 bg-gradient-to-r from-black/55 via-black/20 to-transparent rounded-l z-20 pointer-events-none" />

                  {/* Top Edge Book Thickness */}
                  <div className="absolute -top-1 inset-x-1 h-1 bg-gradient-to-b from-white/20 to-transparent rounded-t z-10 pointer-events-none" />

                  {/* Compact Book Cover Card (fits above the fold) */}
                  <div
                    className={`w-24 sm:w-28 md:w-32 h-34 sm:h-40 md:h-44 rounded-lg overflow-hidden shadow-xl transition-all duration-300 relative border ${
                      isThisHovered
                        ? 'border-amber-400 ring-3 ring-amber-400/40 shadow-amber-500/25'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                    style={{
                      boxShadow: isThisHovered
                        ? '0 20px 28px -5px rgba(0, 0, 0, 0.85), 0 8px 12px -3px rgba(245, 158, 11, 0.3)'
                        : '0 12px 18px -4px rgba(0, 0, 0, 0.75), 0 4px 8px -4px rgba(0, 0, 0, 0.5)',
                    }}
                  >
                    <BookCover
                      coverUrl={item.coverUrl}
                      title={item.title}
                      author={item.author}
                      category={item.category}
                      size="md"
                      className="w-full h-full object-cover"
                    />

                    {/* Glossy Overlay Highlight */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/15 pointer-events-none" />

                    {/* Book Spine Deep Shadow */}
                    <div className="absolute top-0 bottom-0 left-0 w-2.5 bg-gradient-to-r from-black/50 via-black/15 to-transparent pointer-events-none" />
                  </div>

                  {/* Bottom Book Footprint Shadow on Shelf */}
                  <div
                    className="w-full h-2 rounded-full mx-auto -mt-1 pointer-events-none transition-all duration-300"
                    style={{
                      background:
                        'radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.3) 60%, transparent 80%)',
                      filter: 'blur(1.5px)',
                      opacity: isThisHovered ? 0.35 : 0.85,
                      transform: isThisHovered ? 'scale(0.85)' : 'scale(1)',
                    }}
                  />

                  {/* SLiMS Signature Realistic Wooden Shelf Reflection */}
                  <div
                    className="w-24 sm:w-28 md:w-32 h-10 sm:h-12 rounded-b-lg overflow-hidden transition-all duration-300 pointer-events-none opacity-40"
                    style={{
                      transform: 'scaleY(-1)',
                      filter: 'blur(1px)',
                      maskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.2) 40%, transparent 75%)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.2) 40%, transparent 75%)',
                    }}
                  >
                    <BookCover
                      coverUrl={item.coverUrl}
                      title={item.title}
                      author={item.author}
                      category={item.category}
                      size="md"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 3D Dark Wood Plank Shelf Surface (The Wooden Ledge matching SLiMS screenshot) */}
        <div className="relative w-full z-20 pointer-events-none -mt-10 sm:-mt-12">
          {/* Top Wooden Shelf Plank Surface */}
          <div
            className="w-full h-2.5 sm:h-3 border-t border-amber-600/30 relative"
            style={{
              background:
                'linear-gradient(90deg, #140b06 0%, #22130b 20%, #351d11 50%, #22130b 80%, #140b06 100%)',
              boxShadow: 'inset 0 1px 2px rgba(255, 255, 255, 0.2)',
            }}
          >
            {/* Soft sheen line on shelf edge */}
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-300/40 to-transparent" />
          </div>

          {/* Front Shelf Lip (Beveled Edge with Deep Shadow) */}
          <div
            className="w-full h-6 sm:h-7 border-t border-black/90 flex items-center justify-between px-4 sm:px-6 text-[10px] text-amber-200/50 font-mono tracking-wider shadow-2xl"
            style={{
              background:
                'linear-gradient(180deg, #120904 0%, #080402 60%, #000000 100%)',
              boxShadow:
                '0 20px 25px -5px rgba(0, 0, 0, 0.95), 0 8px 10px -6px rgba(0, 0, 0, 0.95)',
            }}
          >
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500/70"></span>
              <span className="font-semibold text-slate-300 hidden sm:inline">
                RAK OPAC SLiMS • KOLEKSI BUKU TERBARU & E-BOOK DIGITAL
              </span>
              <span className="font-semibold text-slate-300 sm:hidden">
                RAK OPAC SLiMS
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-amber-400 font-semibold tracking-normal text-[10px] sm:text-[11px]">
                {filterSource === 'virtual'
                  ? 'Klik e-book untuk baca langsung'
                  : 'Klik buku untuk detail eksemplar & lokasi rak'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
