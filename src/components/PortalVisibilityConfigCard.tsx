import React from 'react';
import { Eye, EyeOff, Lock, RotateCcw, LayoutGrid, Navigation } from 'lucide-react';
import { PortalHeroCardVisibility, PortalMenuVisibility, Settings } from '../types';

interface PortalVisibilityConfigCardProps {
  formSettings: Partial<Settings>;
  onUpdate: (patch: Partial<Settings>) => void;
}

const MENU_ITEMS: Array<{
  id: keyof PortalMenuVisibility;
  label: string;
  desc: string;
  locked?: boolean;
  masterFlag?: 'ruangBacaAktif' | 'karyaAktif';
}> = [
  { id: 'beranda', label: 'Beranda', desc: 'Halaman utama portal', locked: true },
  { id: 'opac', label: 'Katalog OPAC', desc: 'Pencarian buku fisik' },
  {
    id: 'ruangbaca',
    label: 'Ruang Baca',
    desc: 'Koleksi e-book digital',
    masterFlag: 'ruangBacaAktif',
  },
  {
    id: 'karya',
    label: 'Karya',
    desc: 'Buku & video siswa/guru',
    masterFlag: 'karyaAktif',
  },
  { id: 'bukutamu', label: 'Buku Tamu', desc: 'Presensi kunjungan' },
  { id: 'cekpinjam', label: 'Cek Pinjam', desc: 'Cek status pinjaman' },
  { id: 'requestbuku', label: 'Request Buku', desc: 'Form usulan buku baru' },
  { id: 'kritiksaran', label: 'Kritik & Saran', desc: 'Rating, kritik & saran layanan' },
  { id: 'jejaring', label: 'Jejaring Perpus', desc: 'Perpus nasional & dunia' },
  { id: 'info', label: 'Informasi', desc: 'Jam buka, aturan & kontak' },
];

const HERO_CARDS: Array<{
  id: keyof PortalHeroCardVisibility;
  label: string;
  desc: string;
  accent: string;
  masterFlag?: 'ruangBacaAktif' | 'karyaAktif';
}> = [
  { id: 'opac', label: 'Katalog OPAC', desc: 'Jumlah judul & eksemplar', accent: 'bg-blue-500' },
  {
    id: 'ruangbaca',
    label: 'Ruang Baca Virtual',
    desc: 'Total e-book siap baca',
    accent: 'bg-emerald-500',
    masterFlag: 'ruangBacaAktif',
  },
  { id: 'anggota', label: 'Anggota Aktif', desc: 'Siswa, guru & tendik', accent: 'bg-amber-500' },
  { id: 'bukutamu', label: 'Buku Tamu', desc: 'Total kunjungan tercatat', accent: 'bg-violet-500' },
  { id: 'jejaring', label: 'Jejaring Perpus', desc: 'Portal nasional & jurnal', accent: 'bg-sky-500' },
  {
    id: 'karya',
    label: 'Karya Siswa & Guru',
    desc: 'Buku digital & video',
    accent: 'bg-pink-500',
    masterFlag: 'karyaAktif',
  },
  { id: 'cekpinjam', label: 'Cek Pinjam', desc: 'Cek status pinjaman & jatuh tempo', accent: 'bg-cyan-500' },
  { id: 'requestbuku', label: 'Request Buku', desc: 'Form usulan buku baru', accent: 'bg-orange-500' },
  { id: 'kritiksaran', label: 'Kritik & Saran', desc: 'Rating, kritik & saran layanan', accent: 'bg-yellow-500' },
  { id: 'info', label: 'Informasi', desc: 'Jam buka, aturan & kontak', accent: 'bg-indigo-500' },
];

const OPTIONAL_HERO_CARDS = new Set<keyof PortalHeroCardVisibility>([
  'cekpinjam',
  'requestbuku',
  'info',
]);

export const PortalVisibilityConfigCard: React.FC<PortalVisibilityConfigCardProps> = ({
  formSettings,
  onUpdate,
}) => {
  const menuVis: PortalMenuVisibility = formSettings.portalMenuVisibility || {};
  const heroVis: PortalHeroCardVisibility = formSettings.portalHeroCardVisibility || {};

  const isMasterEnabled = (flag?: 'ruangBacaAktif' | 'karyaAktif') => {
    if (!flag) return true;
    return formSettings[flag] !== false;
  };

  const isMenuChecked = (id: keyof PortalMenuVisibility, locked?: boolean) =>
    locked ? true : menuVis[id] !== false;

  const isHeroChecked = (id: keyof PortalHeroCardVisibility) =>
    OPTIONAL_HERO_CARDS.has(id) ? heroVis[id] === true : heroVis[id] !== false;

  const toggleMenu = (id: keyof PortalMenuVisibility, nextVal: boolean) => {
    if (id === 'beranda') return;
    onUpdate({
      portalMenuVisibility: {
        ...menuVis,
        [id]: nextVal,
      },
    });
  };

  const toggleHeroCard = (id: keyof PortalHeroCardVisibility, nextVal: boolean) => {
    onUpdate({
      portalHeroCardVisibility: {
        ...heroVis,
        [id]: nextVal,
      },
    });
  };

  const setAllMenusVisible = () => {
    onUpdate({
      portalMenuVisibility: {
        beranda: true,
        opac: true,
        ruangbaca: true,
        karya: true,
        bukutamu: true,
        cekpinjam: true,
        requestbuku: true,
        kritiksaran: true,
        jejaring: true,
        info: true,
      },
    });
  };

  const setAllHeroCards = (visible: boolean) => {
    onUpdate({
      portalHeroCardVisibility: {
        opac: visible,
        ruangbaca: visible,
        anggota: visible,
        bukutamu: visible,
        jejaring: visible,
        karya: visible,
        cekpinjam: visible,
        requestbuku: visible,
        kritiksaran: visible,
        info: visible,
      },
    });
  };

  const visibleMenuCount = MENU_ITEMS.filter(
    (item) => isMasterEnabled(item.masterFlag) && isMenuChecked(item.id, item.locked)
  ).length;
  const visibleHeroCount = HERO_CARDS.filter(
    (card) => isMasterEnabled(card.masterFlag) && isHeroChecked(card.id)
  ).length;

  return (
    <div className="p-5 bg-indigo-50/55 border border-indigo-200/90 rounded-2xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-indigo-200/80">
        <div>
          <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wide">
            Tampilan Menu &amp; Kartu Beranda
          </span>
          <h4 className="font-bold text-sm text-slate-900 mt-1.5">
            Atur Tayang / Sembunyi Menu Navigasi &amp; Kartu Layanan Portal Publik
          </h4>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Pilih menu navigasi atas dan kartu layanan utama beranda mana saja yang ingin ditayangkan atau disembunyikan. Klik{' '}
            <span className="font-bold text-slate-800">&quot;Simpan Perubahan&quot;</span> untuk menerapkan ke Portal Publik.
          </p>
        </div>
      </div>

      {/* SECTION A: MENU NAVIGASI ATAS (NAVBAR) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <Navigation className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                1. Menu Navigasi Atas (Navbar Portal Publik)
              </div>
              <div className="text-[10px] text-slate-500">
                Berlaku serentak di menu atas desktop, tab tablet, menu HP &amp; tautan cepat footer •{' '}
                <span className="font-bold text-blue-700">
                  {visibleMenuCount}/{MENU_ITEMS.length} tayang
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={setAllMenusVisible}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Tampilkan Semua</span>
          </button>
        </div>

        {/* Live mini preview navbar */}
        <div className="p-2.5 bg-gradient-to-r from-[#0B2D6B] via-[#124292] to-[#0B2D6B] rounded-xl overflow-x-auto">
          <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-full bg-white/10 border border-white/15 min-w-max">
            {MENU_ITEMS.filter(
              (item) => isMasterEnabled(item.masterFlag) && isMenuChecked(item.id, item.locked)
            ).map((item, idx) => (
              <span
                key={item.id}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                  idx === 0
                    ? 'bg-[#2563EB] text-white font-bold shadow-xs'
                    : 'text-blue-50/90'
                }`}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {MENU_ITEMS.map((item) => {
            const masterOn = isMasterEnabled(item.masterFlag);
            const checked = isMenuChecked(item.id, item.locked);
            const effectiveOn = masterOn && checked;
            return (
              <label
                key={item.id}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-all ${
                  item.locked
                    ? 'bg-slate-100/90 border-slate-200 cursor-not-allowed'
                    : effectiveOn
                    ? 'bg-white border-emerald-200 shadow-2xs cursor-pointer hover:border-emerald-300'
                    : 'bg-slate-50/90 border-slate-200 cursor-pointer hover:border-slate-300 opacity-85'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      item.locked
                        ? 'bg-slate-200 text-slate-600'
                        : effectiveOn
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {item.locked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : effectiveOn ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{item.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {!masterOn
                        ? 'Fitur induk sedang nonaktif'
                        : item.locked
                        ? 'Menu utama (selalu tayang)'
                        : item.desc}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      effectiveOn
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {effectiveOn ? 'Tayang' : 'Sembunyi'}
                  </span>
                  {!item.locked && (
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!masterOn}
                      onChange={(e) => toggleMenu(item.id, e.target.checked)}
                      className="w-4 h-4 rounded accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                    />
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* SECTION B: KARTU LAYANAN UTAMA BERANDA (HERO CARDS) */}
      <div className="pt-4 border-t border-indigo-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-violet-600 text-white flex items-center justify-center">
              <LayoutGrid className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                2. Kartu Layanan Utama Beranda (Baris Kartu Hero)
              </div>
              <div className="text-[10px] text-slate-500">
                Lebar kolom otomatis menyesuaikan jumlah kartu yang tayang •{' '}
                <span className="font-bold text-violet-700">
                  {visibleHeroCount}/{HERO_CARDS.length} tayang
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAllHeroCards(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-emerald-50 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
            >
              <Eye className="w-3 h-3" />
              <span>Tayangkan Semua</span>
            </button>
            <button
              type="button"
              onClick={() => setAllHeroCards(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-600 cursor-pointer transition-colors"
            >
              <EyeOff className="w-3 h-3" />
              <span>Sembunyikan Semua</span>
            </button>
          </div>
        </div>

        {/* Live mini preview hero cards */}
        <div className="p-2.5 bg-gradient-to-b from-slate-200/80 to-blue-50/80 border border-slate-200/80 rounded-xl">
          {visibleHeroCount === 0 ? (
            <div className="py-3 text-center text-[11px] font-semibold text-slate-500">
              Semua kartu layanan beranda disembunyikan (baris kartu tidak ditampilkan di Portal Publik).
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {HERO_CARDS.filter(
                (card) => isMasterEnabled(card.masterFlag) && isHeroChecked(card.id)
              ).map((card) => (
                <div
                  key={card.id}
                  className="flex-1 min-w-[115px] bg-white rounded-xl px-2.5 py-2 border border-white shadow-xs flex items-center gap-2"
                >
                  <span className={`w-5 h-5 rounded-md shrink-0 ${card.accent}`} />
                  <span className="text-[11px] font-bold text-slate-800 truncate">{card.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {HERO_CARDS.map((card) => {
            const masterOn = isMasterEnabled(card.masterFlag);
            const checked = isHeroChecked(card.id);
            const effectiveOn = masterOn && checked;
            return (
              <label
                key={card.id}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                  effectiveOn
                    ? 'bg-white border-emerald-200 shadow-2xs hover:border-emerald-300'
                    : 'bg-slate-50/90 border-slate-200 hover:border-slate-300 opacity-85'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${effectiveOn ? card.accent : 'bg-slate-300'}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{card.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {!masterOn ? 'Fitur induk sedang nonaktif' : card.desc}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      effectiveOn
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {effectiveOn ? 'Tayang' : 'Sembunyi'}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!masterOn}
                    onChange={(e) => toggleHeroCard(card.id, e.target.checked)}
                    className="w-4 h-4 rounded accent-violet-600 cursor-pointer disabled:cursor-not-allowed"
                  />
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
};
