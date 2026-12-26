import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  RefreshCw,
  Save,
  Type,
  Megaphone,
  LayoutGrid,
  ShieldCheck,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Upload,
  RotateCcw,
  Globe,
  Lock,
  Search,
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ExternalLink,
} from 'lucide-react';
import type { PortalTextFormat, Settings, User } from '../types';
import { db } from '../services/db';
import { SyncStatusBadge } from './SyncStatusBadge';
import { PortalVisibilityConfigCard } from './PortalVisibilityConfigCard';

interface PortalContentEditorPanelProps {
  mode: 'draft' | 'public';
  settings: Settings;
  currentUser: User | null;
  users?: User[];
  onClose?: () => void;
  onOpenSettings?: () => void;
  onOpenPublic?: () => void;
}

type EditorTab = 'hero' | 'info' | 'layout' | 'publish';

const ANNOUNCEMENT_THEMES: Array<{
  id: NonNullable<PortalTextFormat['announcementTheme']>;
  label: string;
  swatch: string;
}> = [
  { id: 'blue', label: 'Biru', swatch: 'bg-blue-600' },
  { id: 'amber', label: 'Kuning', swatch: 'bg-amber-500' },
  { id: 'emerald', label: 'Hijau', swatch: 'bg-emerald-600' },
  { id: 'rose', label: 'Merah', swatch: 'bg-rose-600' },
];

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxBytes: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * ratio));
        const targetH = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const mime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
        let quality = 0.84;
        let out = canvas.toDataURL(mime, quality);
        while (out.length > maxBytes * 1.37 && quality > 0.42) {
          quality -= 0.1;
          out = canvas.toDataURL(mime, quality);
        }
        if (out.length > maxBytes * 1.37) {
          const smallCanvas = document.createElement('canvas');
          const shrink = 0.72;
          smallCanvas.width = Math.max(1, Math.round(targetW * shrink));
          smallCanvas.height = Math.max(1, Math.round(targetH * shrink));
          const sctx = smallCanvas.getContext('2d');
          if (sctx) {
            sctx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            out = smallCanvas.toDataURL('image/jpeg', 0.7);
          }
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function formatDateTime(ts: number | undefined): string {
  if (!ts) return '-';
  try {
    return new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export const PortalContentEditorPanel: React.FC<PortalContentEditorPanelProps> = ({
  mode,
  settings,
  currentUser,
  users = [],
  onClose,
  onOpenSettings,
  onOpenPublic,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('hero');
  const [isPulling, setIsPulling] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [editorSearch, setEditorSearch] = useState('');
  const pendingPatchRef = useRef<Partial<Settings>>({});
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const heroBgInputRef = useRef<HTMLInputElement | null>(null);
  const aboutImgInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = currentUser?.role === 'ADMIN';
  const heroFormat: PortalTextFormat = settings.publikHeroFormat || {};
  const allowlist = Array.isArray(settings.portalContentEditorUserIds)
    ? settings.portalContentEditorUserIds
    : [];
  const isPublished = settings.publikIsPublished !== false;

  const handlePatch = (patch: Partial<Settings>, immediate = false) => {
    setUploadError(null);
    pendingPatchRef.current = {
      ...pendingPatchRef.current,
      ...patch,
    };
    void db.savePortalContentPatch(patch, immediate ? { immediate: true } : undefined);
  };

  const handleFormatPatch = (formatPatch: Partial<PortalTextFormat>) => {
    handlePatch({
      publikHeroFormat: {
        ...heroFormat,
        ...formatPatch,
      },
    });
  };

  const handlePullLatest = async () => {
    setIsPulling(true);
    try {
      await db.pullPortalContentFromServer();
    } finally {
      setIsPulling(false);
    }
  };

  const handleSaveNow = async () => {
    setIsFlushing(true);
    try {
      const payload =
        Object.keys(pendingPatchRef.current).length > 0
          ? { ...pendingPatchRef.current }
          : {
              publikHeroJudul: settings.publikHeroJudul,
              publikHeroSubjudul: settings.publikHeroSubjudul,
              publikIsPublished: isPublished,
            };
      pendingPatchRef.current = {};
      await db.savePortalContentPatch(payload, { immediate: true });
    } finally {
      setIsFlushing(false);
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'webLogoUrl' | 'publikHeroBgUrl' | 'publikAboutImgUrl',
    maxWidth: number,
    maxBytes: number
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, maxWidth, maxBytes);
      if (dataUrl.length > 850_000) {
        setUploadError('Ukuran gambar masih terlalu besar setelah kompresi. Gunakan gambar lebih kecil.');
        return;
      }
      handlePatch({ [field]: dataUrl } as Partial<Settings>, true);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal memproses gambar.');
    }
  };

  const candidateUsers = useMemo(() => {
    const q = editorSearch.trim().toLowerCase();
    return users
      .filter((u) => u && u.id && u.role !== 'ADMIN')
      .filter((u) => {
        if (!q) return true;
        return (
          (u.nama || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.role || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSelected = allowlist.includes(a.id) ? 0 : 1;
        const bSelected = allowlist.includes(b.id) ? 0 : 1;
        if (aSelected !== bSelected) return aSelected - bSelected;
        return (a.nama || '').localeCompare(b.nama || '');
      });
  }, [users, editorSearch, allowlist]);

  const toggleEditorUser = (userId: string) => {
    if (!isAdmin) return;
    const next = allowlist.includes(userId)
      ? allowlist.filter((id) => id !== userId)
      : [...allowlist, userId];
    handlePatch({ portalContentEditorUserIds: next }, true);
  };

  const tabs: Array<{ id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'hero', label: 'Hero & Identitas', icon: Type },
    { id: 'info', label: 'Pengumuman & Info', icon: Megaphone },
    { id: 'layout', label: 'Menu & Tata Letak', icon: LayoutGrid },
    { id: 'publish', label: 'Publikasi & Izin', icon: ShieldCheck },
  ];

  const isPublicDrawer = mode === 'public';

  return (
    <div
      className={`flex flex-col bg-white text-slate-900 ${
        isPublicDrawer
          ? 'h-full w-full'
          : 'rounded-2xl border border-blue-200/90 shadow-xs overflow-hidden'
      }`}
    >
      {/* Sticky Header */}
      <div className="sticky top-0 z-20 bg-gradient-to-r from-[#0B2D6B] via-[#124292] to-[#0B2D6B] text-white px-4 py-3.5 border-b border-white/15 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-sm leading-tight truncate">
                {isPublicDrawer
                  ? 'Editor Konten Halaman Publik'
                  : 'Mode Draft & Sinkronisasi Publik'}
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  isPublished
                    ? 'bg-emerald-400/20 text-emerald-50 border-emerald-300/40'
                    : 'bg-amber-400/25 text-amber-50 border-amber-300/45'
                }`}
              >
                {isPublished ? 'Publik Aktif' : 'Draft Privat'}
              </span>
            </div>
            <p className="text-[11px] text-blue-100/90 mt-0.5">
              Satu sumber data utama · perubahan tersinkron dua arah secara otomatis tanpa muat ulang.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center text-white shrink-0 cursor-pointer transition-colors"
              aria-label="Tutup editor konten"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <SyncStatusBadge onDark compact={isPublicDrawer} />
          <div className="flex items-center gap-1.5 flex-wrap">
            {onOpenPublic && !isPublicDrawer && (
              <button
                type="button"
                onClick={onOpenPublic}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/22 border border-white/20 text-[11px] font-semibold text-white cursor-pointer transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Lihat Publik</span>
              </button>
            )}
            {onOpenSettings && isPublicDrawer && isAdmin && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/22 border border-white/20 text-[11px] font-semibold text-white cursor-pointer transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Mode Draft</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePullLatest}
              disabled={isPulling}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/22 border border-white/20 text-[11px] font-semibold text-white cursor-pointer transition-colors disabled:opacity-60"
              title="Tarik versi terbaru dari server"
            >
              <RefreshCw className={`w-3 h-3 ${isPulling ? 'animate-spin' : ''}`} />
              <span>Tarik Terbaru</span>
            </button>
            <button
              type="button"
              onClick={handleSaveNow}
              disabled={isFlushing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-[11px] font-bold text-white shadow-xs cursor-pointer transition-colors disabled:opacity-60"
            >
              <Save className="w-3 h-3" />
              <span>{isFlushing ? 'Menyimpan...' : 'Simpan Sekarang'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {uploadError && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between gap-2">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="p-0.5 hover:bg-rose-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Body */}
      <div className={`p-4 space-y-4 ${isPublicDrawer ? 'flex-1 overflow-y-auto' : ''}`}>
        {/* TAB 1: HERO & IDENTITAS */}
        {activeTab === 'hero' && (
          <div className="space-y-4">
            {/* Identitas & Logo */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-extrabold text-slate-800">Identitas &amp; Logo Portal</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Nama Perpustakaan</span>
                  <input
                    type="text"
                    value={settings.namaPerpustakaan || ''}
                    onChange={(e) => handlePatch({ namaPerpustakaan: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none"
                    placeholder="Perpustakaan SMA Negeri 1 Kudus"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Tagline</span>
                  <input
                    type="text"
                    value={settings.tagline || ''}
                    onChange={(e) => handlePatch({ tagline: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none"
                    placeholder="Bersinergi · Berinovasi · Berprestasi"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="w-12 h-12 rounded-xl border border-slate-300 bg-white flex items-center justify-center overflow-hidden p-1 shrink-0">
                  {settings.webLogoUrl ? (
                    <img src={settings.webLogoUrl} alt="Logo" className="w-full h-full object-contain" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'webLogoUrl', 360, 170_000)}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Logo</span>
                  </button>
                  {settings.webLogoUrl && (
                    <button
                      type="button"
                      onClick={() => handlePatch({ webLogoUrl: '' }, true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Logo</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Format Teks Toolbar */}
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <div className="text-xs font-extrabold text-blue-950">Format Teks &amp; Perataan Hero</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFormatPatch({ heroTitleBold: heroFormat.heroTitleBold === false ? true : false })}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    heroFormat.heroTitleBold !== false
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                  title="Tebal (Bold)"
                >
                  <Bold className="w-3.5 h-3.5" />
                  <span>Tebal</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFormatPatch({ heroTitleItalic: !heroFormat.heroTitleItalic })}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    heroFormat.heroTitleItalic
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                  title="Miring (Italic)"
                >
                  <Italic className="w-3.5 h-3.5" />
                  <span>Miring</span>
                </button>

                <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                  {([
                    { id: 'left', icon: AlignLeft, label: 'Kiri' },
                    { id: 'center', icon: AlignCenter, label: 'Tengah' },
                    { id: 'right', icon: AlignRight, label: 'Kanan' },
                  ] as const).map((a) => {
                    const AIcon = a.icon;
                    const active = (heroFormat.align || 'left') === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => handleFormatPatch({ align: a.id })}
                        title={`Rata ${a.label}`}
                        className={`px-2 py-1.5 cursor-pointer transition-colors ${
                          active ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <AIcon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>

                <select
                  value={heroFormat.heroTitleSize || 'normal'}
                  onChange={(e) =>
                    handleFormatPatch({
                      heroTitleSize: e.target.value as PortalTextFormat['heroTitleSize'],
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/30"
                  aria-label="Ukuran judul hero"
                >
                  <option value="normal">Judul: Normal</option>
                  <option value="large">Judul: Besar</option>
                  <option value="xlarge">Judul: Ekstra Besar</option>
                </select>
              </div>
            </div>

            {/* Konten Hero */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-extrabold text-slate-800">Teks Utama Banner Beranda (Hero)</div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-600">
                    Label Sambutan (Badge Atas)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.publikTampilkanHeroBadge !== false}
                      onChange={(e) => handlePatch({ publikTampilkanHeroBadge: e.target.checked }, true)}
                      className="w-3.5 h-3.5 accent-blue-600 rounded"
                    />
                    <span>{settings.publikTampilkanHeroBadge !== false ? 'Tampilkan' : 'Disembunyikan'}</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={settings.publikHeroBadge || ''}
                  disabled={settings.publikTampilkanHeroBadge === false}
                  onChange={(e) => handlePatch({ publikHeroBadge: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                  placeholder="Selamat Datang di Perpustakaan SMA Negeri 1 Kudus"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Judul Baris 1</span>
                  <input
                    type="text"
                    value={settings.publikHeroJudul || ''}
                    onChange={(e) => handlePatch({ publikHeroJudul: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Literasi Unggul"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Subjudul Baris 2</span>
                  <input
                    type="text"
                    value={settings.publikHeroSubjudul || ''}
                    onChange={(e) => handlePatch({ publikHeroSubjudul: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="untuk Masa Depan Cerah"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Deskripsi Singkat Hero</span>
                <textarea
                  rows={3}
                  value={settings.publikHeroDeskripsi || ''}
                  onChange={(e) => handlePatch({ publikHeroDeskripsi: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Tombol Utama</span>
                  <input
                    type="text"
                    value={settings.publikHeroCtaUtamaLabel || ''}
                    onChange={(e) => handlePatch({ publikHeroCtaUtamaLabel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Jelajahi Katalog OPAC"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Tombol Kedua</span>
                  <input
                    type="text"
                    value={settings.publikHeroCtaKeduaLabel || ''}
                    onChange={(e) => handlePatch({ publikHeroCtaKeduaLabel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Ruang Baca Virtual"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Caption Foto Hero</span>
                  <input
                    type="text"
                    value={settings.publikHeroCaption || ''}
                    onChange={(e) => handlePatch({ publikHeroCaption: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Langkah Kecil, Wawasan Luas"
                  />
                </label>
                <label className="flex items-center gap-2 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.publikHeroShowSearch !== false}
                    onChange={(e) => handlePatch({ publikHeroShowSearch: e.target.checked }, true)}
                    className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-700">Tampilkan Pencarian di Hero</span>
                </label>
              </div>
            </div>

            {/* Gambar Latar Hero */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-extrabold text-slate-800">Gambar Latar Hero</div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={heroBgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageUpload(e, 'publikHeroBgUrl', 1400, 340_000)}
                />
                <button
                  type="button"
                  onClick={() => heroBgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePatch({ publikHeroBgUrl: '' }, true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Default Siswa
                </button>
                <button
                  type="button"
                  onClick={() => handlePatch({ publikHeroBgUrl: 'preset:gedung' }, true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Preset Gedung
                </button>
                <button
                  type="button"
                  onClick={() => handlePatch({ publikHeroBgUrl: 'none' }, true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Sembunyikan
                </button>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Atau Tempel URL Gambar / Google Drive</span>
                <input
                  type="text"
                  value={settings.publikHeroBgUrl || ''}
                  onChange={(e) => handlePatch({ publikHeroBgUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  placeholder="https://..."
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Posisi Foto</span>
                  <select
                    value={settings.publikHeroBgPosition || 'kanan'}
                    onChange={(e) =>
                      handlePatch({
                        publikHeroBgPosition: e.target.value as Settings['publikHeroBgPosition'],
                      }, true)
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                  >
                    <option value="kanan">Fokus Kanan</option>
                    <option value="tengah">Tengah</option>
                    <option value="atas">Fokus Atas</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Kecerahan Lapisan</span>
                  <select
                    value={settings.publikHeroOverlay || 'sedang'}
                    onChange={(e) =>
                      handlePatch({
                        publikHeroOverlay: e.target.value as Settings['publikHeroOverlay'],
                      }, true)
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                  >
                    <option value="terang">Terang</option>
                    <option value="sedang">Sedang</option>
                    <option value="gelap">Gelap (Kontras Tinggi)</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PENGUMUMAN & INFO */}
        {activeTab === 'info' && (
          <div className="space-y-4">
            {/* Running Text / Pengumuman */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-800">Pita Pengumuman Berjalan</div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.publikTampilkanRunningText !== false}
                    onChange={(e) => handlePatch({ publikTampilkanRunningText: e.target.checked }, true)}
                    className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="text-[11px] font-bold text-slate-700">Tampilkan</span>
                </label>
              </div>
              <textarea
                rows={2}
                value={settings.publikPengumumanRunning || ''}
                onChange={(e) => handlePatch({ publikPengumumanRunning: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                placeholder="Tulis pengumuman penting perpustakaan..."
              />
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-slate-600">Tema Pita:</span>
                {ANNOUNCEMENT_THEMES.map((t) => {
                  const active = (heroFormat.announcementTheme || 'blue') === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleFormatPatch({ announcementTheme: t.id })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${t.swatch}`} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tentang Perpustakaan */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-extrabold text-slate-800">Bagian Tentang Perpustakaan</div>
                <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleFormatPatch({ aboutAlign: 'left' })}
                    className={`px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      (heroFormat.aboutAlign || 'left') === 'left'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <AlignLeft className="w-3 h-3" /> Kiri
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFormatPatch({ aboutAlign: 'center' })}
                    className={`px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      heroFormat.aboutAlign === 'center'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <AlignCenter className="w-3 h-3" /> Tengah
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Label Atas (Eyebrow)</span>
                <input
                  type="text"
                  value={settings.publikAboutEyebrow || ''}
                  onChange={(e) => handlePatch({ publikAboutEyebrow: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  placeholder="Tentang Perpustakaan"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Judul Baris 1</span>
                  <input
                    type="text"
                    value={settings.publikAboutJudul || ''}
                    onChange={(e) => handlePatch({ publikAboutJudul: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Membangun Karakter"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Judul Baris 2 (Sorotan)</span>
                  <input
                    type="text"
                    value={settings.publikAboutSubjudul || ''}
                    onChange={(e) => handlePatch({ publikAboutSubjudul: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Melalui Literasi"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Deskripsi Tentang Perpustakaan</span>
                <textarea
                  rows={3}
                  value={settings.publikAboutDeskripsi || ''}
                  onChange={(e) => handlePatch({ publikAboutDeskripsi: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                  placeholder="Komitmen perpustakaan dalam mendukung literasi dan prestasi akademik..."
                />
              </label>

              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-600 block">Foto Gedung / Ruang Baca</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={aboutImgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'publikAboutImgUrl', 1200, 300_000)}
                  />
                  <button
                    type="button"
                    onClick={() => aboutImgInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Foto</span>
                  </button>
                  {settings.publikAboutImgUrl && (
                    <button
                      type="button"
                      onClick={() => handlePatch({ publikAboutImgUrl: '' }, true)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={settings.publikAboutImgUrl || ''}
                  onChange={(e) => handlePatch({ publikAboutImgUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  placeholder="Atau tempel URL foto..."
                />
              </div>
            </div>

            {/* Jam Layanan & Kontak */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-extrabold text-slate-800">Jam Layanan, Sambutan &amp; Kontak</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Jam Layanan</span>
                  <input
                    type="text"
                    value={settings.publikJamLayanan || ''}
                    onChange={(e) => handlePatch({ publikJamLayanan: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Senin - Jumat (07.00 - 16.00 WIB)"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Detail Jadwal</span>
                  <input
                    type="text"
                    value={settings.publikJamLayananDetail || ''}
                    onChange={(e) => handlePatch({ publikJamLayananDetail: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    placeholder="Sabtu, Minggu & Libur Nasional: Tutup"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Pesan Sambutan</span>
                <textarea
                  rows={2}
                  value={settings.publikSambutan || ''}
                  onChange={(e) => handlePatch({ publikSambutan: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">WhatsApp Helpdesk</span>
                  <input
                    type="text"
                    value={settings.publikWhatsappHelpdesk || ''}
                    onChange={(e) => handlePatch({ publikWhatsappHelpdesk: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                    placeholder="081234567890"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Telepon</span>
                  <input
                    type="text"
                    value={settings.publikTelepon || ''}
                    onChange={(e) => handlePatch({ publikTelepon: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Instagram</span>
                  <input
                    type="text"
                    value={settings.publikInstagram || ''}
                    onChange={(e) => handlePatch({ publikInstagram: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                    placeholder="@perpus_smasakudus"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MENU & TATA LETAK */}
        {activeTab === 'layout' && (
          <PortalVisibilityConfigCard
            formSettings={settings}
            onUpdate={(partial) => handlePatch(partial, true)}
          />
        )}

        {/* TAB 4: PUBLIKASI & IZIN */}
        {activeTab === 'publish' && (
          <div className="space-y-4">
            {/* Status Publikasi */}
            <div
              className={`p-4 rounded-xl border space-y-3 ${
                isPublished
                  ? 'bg-emerald-50/75 border-emerald-200'
                  : 'bg-amber-50/85 border-amber-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    {isPublished ? (
                      <Globe className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-600" />
                    )}
                    <span>
                      {isPublished
                        ? 'Dipublikasikan ke Pengunjung Umum'
                        : 'Mode Draft Privat Aktif'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 max-w-md leading-relaxed">
                    {isPublished
                      ? 'Setiap perubahan yang Anda buat langsung ditampilkan pada halaman Publik untuk seluruh pengunjung.'
                      : 'Pengunjung umum tetap melihat versi publik terakhir. Hanya Admin dan editor berizin yang dapat melihat serta mengedit perubahan Draft ini.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handlePatch({ publikIsPublished: !isPublished }, true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-colors ${
                    isPublished
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {isPublished ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ubah ke Draft Privat</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Publikasikan Sekarang</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-black/10 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Revisi Konten</span>
                  <strong className="font-mono text-slate-900">
                    #{Number(settings.publikContentRevision || 0)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Terakhir Diperbarui</span>
                  <strong className="text-slate-900">
                    {formatDateTime(settings.publikContentUpdatedAt)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Editor Terakhir</span>
                  <strong className="text-slate-900 truncate block">
                    {settings.publikContentUpdatedBy || currentUser?.nama || '-'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Allowlist Editor (Admin Only) */}
            {isAdmin ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <div className="text-xs font-extrabold text-slate-900">
                    Daftar Pengguna Berizin Mengedit Konten
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Administrator selalu memiliki akses penuh. Pilih petugas atau guru tambahan yang diizinkan mengedit Draft &amp; Halaman Publik.
                  </p>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={editorSearch}
                    onChange={(e) => setEditorSearch(e.target.value)}
                    placeholder="Cari nama, username, atau peran..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {candidateUsers.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-500">
                      Tidak ada pengguna lain yang cocok.
                    </div>
                  ) : (
                    candidateUsers.map((u) => {
                      const granted = allowlist.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggleEditorUser(u.id)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                            granted
                              ? 'bg-blue-50 border-blue-300 text-blue-950'
                              : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{u.nama}</div>
                            <div className="text-[10px] text-slate-500 truncate">
                              @{u.username} · {u.role}
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              granted
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {granted && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                Anda masuk sebagai editor berizin. Pengelolaan daftar izin editor hanya dapat diubah oleh Administrator.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
