import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  ExternalLink,
  Globe,
  Search,
  X,
} from 'lucide-react';
import {
  ExternalPortalItem,
  ExternalPortalMode,
  INDONESIAN_LIBRARY_PORTALS,
  INDONESIAN_SUBCATEGORIES,
  JOURNAL_PORTALS,
  JOURNAL_SUBCATEGORIES,
  WORLD_REPOSITORY_PORTALS,
  WORLD_SUBCATEGORIES,
} from '../data/externalLibraries';

interface JejaringPerpustakaanViewProps {
  initialMode?: ExternalPortalMode;
  onBackToBeranda?: () => void;
}

export const Portal3DLogo: React.FC<{
  item: ExternalPortalItem;
  size?: 'md' | 'lg';
}> = ({ item, size = 'md' }) => {
  const faviconDomain = item.logoDomain || item.domain;
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
    faviconDomain
  )}&sz=128`;

  const candidates = useMemo(() => {
    const list: string[] = [];
    if (item.logoUrl) list.push(item.logoUrl);
    list.push(faviconUrl);
    return list;
  }, [item.logoUrl, faviconUrl]);

  const [sourceIdx, setSourceIdx] = useState(0);
  const currentSrc = sourceIdx < candidates.length ? candidates[sourceIdx] : null;
  const isFallback = !currentSrc;

  useEffect(() => {
    setSourceIdx(0);
  }, [item.id]);

  const boxClass = size === 'lg' ? 'w-16 h-16 rounded-2xl' : 'w-14 h-14 rounded-2xl';
  const imgClass = size === 'lg' ? 'w-11 h-11' : 'w-10 h-10';

  const advanceFallback = () => {
    setSourceIdx((prev) => prev + 1);
  };

  return (
    <div
      className={`relative ${boxClass} shrink-0 flex items-center justify-center overflow-hidden transition-transform duration-200 group-hover:scale-105 ${
        isFallback
          ? `bg-gradient-to-br ${item.accentGradient} shadow-[0_8px_18px_-5px_rgba(15,23,42,0.3),inset_0_2px_3px_rgba(255,255,255,0.45),inset_0_-3px_5px_rgba(0,0,0,0.24)]`
          : `bg-gradient-to-b from-white via-white to-slate-100/95 ring-1 ring-slate-200/90 shadow-[0_8px_18px_-6px_rgba(15,23,42,0.18),inset_0_2px_2px_rgba(255,255,255,0.95),inset_0_-3px_4px_rgba(15,23,42,0.08)]`
      }`}
    >
      {/* Subtle 3D specular highlight */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-1.5 top-0.5 h-3.5 rounded-full blur-[1px] ${
          isFallback ? 'bg-white/25' : 'bg-white/80'
        }`}
      />

      {currentSrc ? (
        <img
          src={currentSrc}
          alt={`Logo asli ${item.name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`relative z-10 ${imgClass} object-contain rounded-lg drop-shadow-[0_3px_5px_rgba(15,23,42,0.2)]`}
          onLoad={(e) => {
            const isFaviconStep = currentSrc === faviconUrl;
            if (
              isFaviconStep &&
              e.currentTarget.naturalWidth <= 16 &&
              e.currentTarget.naturalHeight <= 16
            ) {
              advanceFallback();
            }
          }}
          onError={advanceFallback}
        />
      ) : (
        <span className="relative z-10 text-base font-black tracking-tight text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.28)] select-none">
          {item.monogram}
        </span>
      )}
    </div>
  );
};

export const JejaringPerpustakaanView: React.FC<JejaringPerpustakaanViewProps> = ({
  initialMode = 'nasional',
  onBackToBeranda,
}) => {
  const [activeMode, setActiveMode] = useState<ExternalPortalMode>(initialMode);
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    setActiveMode(initialMode);
    setSelectedSubCategory('Semua');
    setSearchQuery('');
  }, [initialMode]);

  const activeItems = useMemo(() => {
    if (activeMode === 'nasional') return INDONESIAN_LIBRARY_PORTALS;
    if (activeMode === 'dunia') return WORLD_REPOSITORY_PORTALS;
    return JOURNAL_PORTALS;
  }, [activeMode]);

  const subCategories = useMemo(() => {
    if (activeMode === 'nasional') return INDONESIAN_SUBCATEGORIES;
    if (activeMode === 'dunia') return WORLD_SUBCATEGORIES;
    return JOURNAL_SUBCATEGORIES;
  }, [activeMode]);

  const subCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: activeItems.length };
    for (const item of activeItems) {
      counts[item.subCategory] = (counts[item.subCategory] || 0) + 1;
    }
    return counts;
  }, [activeItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (selectedSubCategory !== 'Semua' && item.subCategory !== selectedSubCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.institution.toLowerCase().includes(q) ||
        item.scope.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q)
      );
    });
  }, [activeItems, selectedSubCategory, searchQuery]);

  const handleModeChange = (mode: ExternalPortalMode) => {
    setActiveMode(mode);
    setSelectedSubCategory('Semua');
    setSearchQuery('');
  };

  const totalAllPortals =
    INDONESIAN_LIBRARY_PORTALS.length +
    WORLD_REPOSITORY_PORTALS.length +
    JOURNAL_PORTALS.length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="bg-white rounded-3xl border border-slate-200/75 shadow-[0_10px_30px_-14px_rgba(14,52,126,0.1)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            {onBackToBeranda && (
              <button
                type="button"
                onClick={onBackToBeranda}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer mb-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Beranda</span>
              </button>
            )}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Jejaring Perpustakaan, Repositori &amp;{' '}
              <span className="text-[#2563EB]">Jurnal Ilmiah</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Pilih direktori perpustakaan resmi Indonesia, repositori digital dunia, atau portal jurnal ilmiah nasional &amp; internasional di bawah ini untuk langsung mengakses koleksi buku, e-book, dan artikel penelitian di tab baru.
            </p>
          </div>

          <div className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 tabular-nums sm:text-right">
            <div className="text-slate-900 font-extrabold text-sm">
              {totalAllPortals} Portal Terverifikasi
            </div>
            <div>
              {INDONESIAN_LIBRARY_PORTALS.length} Indonesia · {WORLD_REPOSITORY_PORTALS.length} Dunia · {JOURNAL_PORTALS.length} Jurnal
            </div>
          </div>
        </div>

        {/* Three Primary Mode Choices */}
        <div
          role="tablist"
          aria-label="Pilih Kategori Direktori Perpustakaan dan Jurnal"
          className="grid grid-cols-1 lg:grid-cols-3 gap-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'nasional'}
            onClick={() => handleModeChange('nasional')}
            className={`group text-left p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-start gap-3.5 ${
              activeMode === 'nasional'
                ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-[0_12px_28px_-10px_rgba(37,99,235,0.45)]'
                : 'bg-[#F8FAFC] border-slate-200/90 text-slate-800 hover:bg-white hover:border-blue-300'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                activeMode === 'nasional'
                  ? 'bg-white/18 text-white'
                  : 'bg-blue-50 text-[#2563EB]'
              }`}
            >
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold leading-snug">
                  Perpustakaan Nasional &amp; Daerah
                </span>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    activeMode === 'nasional' ? 'text-blue-100' : 'text-[#2563EB]'
                  }`}
                >
                  {INDONESIAN_LIBRARY_PORTALS.length} portal
                </span>
              </div>
              <p
                className={`mt-1 text-xs leading-relaxed ${
                  activeMode === 'nasional' ? 'text-blue-100/95' : 'text-slate-500'
                }`}
              >
                Perpusnas RI, Perpusda Jateng &amp; Kudus, Perpusda Provinsi, Perpustakaan PTN, KBBI &amp; SIBI.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'dunia'}
            onClick={() => handleModeChange('dunia')}
            className={`group text-left p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-start gap-3.5 ${
              activeMode === 'dunia'
                ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-[0_12px_28px_-10px_rgba(37,99,235,0.45)]'
                : 'bg-[#F8FAFC] border-slate-200/90 text-slate-800 hover:bg-white hover:border-blue-300'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                activeMode === 'dunia'
                  ? 'bg-white/18 text-white'
                  : 'bg-blue-50 text-[#2563EB]'
              }`}
            >
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold leading-snug">
                  Perpustakaan &amp; Repositori Dunia
                </span>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    activeMode === 'dunia' ? 'text-blue-100' : 'text-[#2563EB]'
                  }`}
                >
                  {WORLD_REPOSITORY_PORTALS.length} portal
                </span>
              </div>
              <p
                className={`mt-1 text-xs leading-relaxed ${
                  activeMode === 'dunia' ? 'text-blue-100/95' : 'text-slate-500'
                }`}
              >
                Open Library, Internet Archive, DOAB, OpenStax, MIT OCW, arXiv, CERN Zenodo, hingga UNESCO.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'jurnal'}
            onClick={() => handleModeChange('jurnal')}
            className={`group text-left p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-start gap-3.5 ${
              activeMode === 'jurnal'
                ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-[0_12px_28px_-10px_rgba(37,99,235,0.45)]'
                : 'bg-[#F8FAFC] border-slate-200/90 text-slate-800 hover:bg-white hover:border-blue-300'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                activeMode === 'jurnal'
                  ? 'bg-white/18 text-white'
                  : 'bg-blue-50 text-[#2563EB]'
              }`}
            >
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold leading-snug">
                  Jurnal Ilmiah Nasional &amp; Global
                </span>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    activeMode === 'jurnal' ? 'text-blue-100' : 'text-[#2563EB]'
                  }`}
                >
                  {JOURNAL_PORTALS.length} jurnal
                </span>
              </div>
              <p
                className={`mt-1 text-xs leading-relaxed ${
                  activeMode === 'jurnal' ? 'text-blue-100/95' : 'text-slate-500'
                }`}
              >
                Garuda, SINTA, BRIN, Jurnal UI/UGM/ITB/UNDIP/UNNES, Nature OA, PLOS, Frontiers, IEEE, hingga PubMed.
              </p>
            </div>
          </button>
        </div>

        {/* Search & Sub-category Filter Bar */}
        <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Sub-category interactive tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(['Semua', ...subCategories] as const).map((cat) => {
              const isSelected = selectedSubCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedSubCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-[#2563EB]'
                  }`}
                >
                  {cat}{' '}
                  <span
                    className={`ml-1 tabular-nums ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ({subCategoryCounts[cat] || 0})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search input */}
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeMode === 'nasional'
                  ? 'Cari perpustakaan, daerah, atau kampus...'
                  : activeMode === 'dunia'
                  ? 'Cari repositori atau e-book dunia...'
                  : 'Cari jurnal, bidang ilmu, atau penerbit...'
              }
              aria-label="Cari portal perpustakaan dan jurnal"
              className="w-full pl-9 pr-9 py-2 rounded-full bg-[#F8FAFC] border border-slate-200 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Mode Heading & Result Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
            {activeMode === 'nasional'
              ? 'Akses Perpustakaan Nasional, Daerah & Digital'
              : activeMode === 'dunia'
              ? 'Perpustakaan Digital & Repositori Dunia Pilihan'
              : 'Direktori Jurnal Ilmiah Nasional & Internasional'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Menampilkan{' '}
            <span className="font-bold text-slate-800 tabular-nums">
              {filteredItems.length}
            </span>{' '}
            dari{' '}
            <span className="font-bold text-slate-800 tabular-nums">
              {activeItems.length}
            </span>{' '}
            {activeMode === 'jurnal' ? 'tautan jurnal terverifikasi' : 'portal resmi'} · Klik kartu mana saja untuk membuka situs resmi di tab baru
          </p>
        </div>

        {selectedSubCategory !== 'Semua' || searchQuery ? (
          <button
            type="button"
            onClick={() => {
              setSelectedSubCategory('Semua');
              setSearchQuery('');
            }}
            className="text-xs font-bold text-[#2563EB] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Reset Filter
          </button>
        ) : null}
      </div>

      {/* Portal Grid */}
      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-3.5 p-4 rounded-3xl bg-white border border-slate-200/80 shadow-[0_8px_24px_-14px_rgba(14,52,126,0.09)] hover:border-blue-300 hover:shadow-[0_14px_30px_-14px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Portal3DLogo item={item} size="md" />

              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                      {item.name}
                    </h3>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-colors" />
                  </div>

                  <div className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                    <span className="truncate">{item.institution}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0 font-semibold text-slate-700">
                      {item.scope}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {item.description}
                  </p>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#2563EB] truncate">
                    {item.domain}
                  </span>
                  <span className="text-slate-400 font-medium shrink-0">
                    {item.subCategory}
                  </span>
                </div>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2.5">
          <div className="text-sm font-extrabold text-slate-800">
            Tautan tidak ditemukan untuk kata kunci &ldquo;{searchQuery}&rdquo;
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Coba gunakan kata kunci lain seperti nama jurnal, bidang ilmu (fisika, biologi, pendidikan), nama kampus, atau ganti tab kategori di atas.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSubCategory('Semua');
              setSearchQuery('');
            }}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-bold hover:bg-[#1D4ED8] transition-colors cursor-pointer"
          >
            Tampilkan Semua Daftar
          </button>
        </div>
      )}
    </div>
  );
};
