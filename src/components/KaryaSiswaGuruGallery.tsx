import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Video,
  Link2,
  Plus,
  Search,
  Play,
  Eye,
  ExternalLink,
  X,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  Star,
  GraduationCap,
  Users,
  Clapperboard,
  FileText,
  Download,
  AlertCircle,
  Sparkles,
  Lock,
  Camera,
  Loader2,
  Maximize2,
  Briefcase,
  UserCircle2,
  Info,
  UserCheck,
  Calendar,
  Building2,
  BookMarked,
  Check,
  ChevronDown,
  Upload,
  FileCode,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import {
  KaryaCreatorRole,
  KaryaMediaType,
  KaryaSiswaGuru,
  Settings,
  User,
} from '../types';
import { db } from '../services/db';
import {
  captureVideoFrameAndDims,
  extractDriveFileId,
  formatAspectRatioFromDims,
  parseRatioNumber,
  resolveKaryaMedia,
  ResolvedKaryaMedia,
} from '../utils/karyaEmbedHelper';
import { getPdfFirstPageCover } from '../services/pdfThumbnailService';
import { BookRequestCoverField } from './BookRequestCoverField';

const KARYA_KATEGORI_OPTIONS = [
  'Cerpen & Novel',
  'Puisi & Antologi',
  'Karya Tulis Ilmiah (KTI)',
  'Majalah / Buletin Sekolah',
  'Modul & Bahan Ajar Guru',
  'Video Pembelajaran',
  'Film Pendek & Dokumenter',
  'Praktik Baik & Inovasi',
  'Seni & Kreativitas',
] as const;

const KATEGORI_LAINNYA = '__LAINNYA__';
const TAHUN_LAINNYA = '__TAHUN_LAINNYA__';
const PILIHAN_LAINNYA = '__PILIHAN_LAINNYA__';

const FALLBACK_KELAS_OPTIONS = [
  'X E 1', 'X E 2', 'X E 3', 'X E 4', 'X E 5', 'X E 6', 'X E 7', 'X E 8', 'X E 9', 'X E 10', 'X E 11', 'X E 12',
  'XI F 1', 'XI F 2', 'XI F 3', 'XI F 4', 'XI F 5', 'XI F 6', 'XI F 7', 'XI F 8', 'XI F 9', 'XI F 10', 'XI F 11',
  'XII F 1', 'XII F 2', 'XII F 3', 'XII F 4', 'XII F 5', 'XII F 6', 'XII F 7', 'XII F 8', 'XII F 9', 'XII F 10', 'XII F 11',
] as const;

const MATA_PELAJARAN_OPTIONS = [
  'Pendidikan Agama & Budi Pekerti',
  'Pendidikan Pancasila',
  'Bahasa Indonesia',
  'Matematika',
  'Matematika Tingkat Lanjut',
  'Bahasa Inggris',
  'Bahasa Inggris Tingkat Lanjut',
  'Fisika',
  'Kimia',
  'Biologi',
  'Informatika',
  'Sejarah',
  'Geografi',
  'Ekonomi',
  'Sosiologi',
  'Antropologi',
  'Bahasa Jawa',
  'Bahasa Arab',
  'Bahasa Jepang',
  'Bahasa Jerman',
  'Bahasa Prancis',
  'Bahasa Mandarin',
  'Seni Budaya / Musik / Rupa / Tari',
  'Prakarya & Kewirausahaan (PKWU)',
  'PJOK',
  'Bimbingan & Konseling (BK)',
  'Lintas Mapel / P5',
  'Literasi & Perpustakaan',
] as const;

const INSTANSI_BASE_OPTIONS = [
  'SMA Negeri 1 Kudus',
  'Perpustakaan SMA Negeri 1 Kudus',
  'Universitas Negeri Semarang (UNNES)',
  'Universitas Muria Kudus (UMK)',
  'IAIN Kudus',
  'Universitas Diponegoro (UNDIP)',
  'Universitas Gadjah Mada (UGM)',
  'Universitas Sebelas Maret (UNS)',
  'Universitas Negeri Yogyakarta (UNY)',
  'Universitas Negeri Malang (UM)',
  'PPG Prajabatan / Daljab',
  'Alumni SMA Negeri 1 Kudus',
  'Komite Sekolah / Orang Tua',
] as const;

const KARYA_TAHUN_OPTIONS = [
  '2020',
  '2021',
  '2022',
  '2023',
  '2024',
  '2025',
  '2026',
  '2027',
  '2028',
  '2029',
  '2030',
] as const;

const VIDEO_ASPECT_OPTIONS = [
  { value: 'auto', label: 'Otomatis (sesuai video)' },
  { value: '16/9', label: 'Lanskap 16:9 (Standar / YouTube)' },
  { value: '9/16', label: 'Vertikal 9:16 (Shorts / Reels / TikTok)' },
  { value: '4/3', label: 'Klasik 4:3' },
  { value: '3/4', label: 'Potret 3:4' },
  { value: '1/1', label: 'Persegi 1:1' },
  { value: '21/9', label: 'Sinema 21:9' },
] as const;

function getCreatorRoleDisplay(item: Pick<KaryaSiswaGuru, 'peranPenulis' | 'peranPenulisLabel'>): {
  label: string;
  badgeClass: string;
  icon: 'guru' | 'siswa' | 'ppl' | 'lainnya';
} {
  if (item.peranPenulis === 'GURU') {
    return {
      label: 'Guru',
      badgeClass: 'bg-indigo-100 text-indigo-800',
      icon: 'guru',
    };
  }
  if (item.peranPenulis === 'PPL_MAGANG') {
    return {
      label: 'PPL / Magang',
      badgeClass: 'bg-amber-100 text-amber-800',
      icon: 'ppl',
    };
  }
  if (item.peranPenulis === 'LAINNYA') {
    return {
      label: item.peranPenulisLabel?.trim() || 'Lainnya',
      badgeClass: 'bg-purple-100 text-purple-800',
      icon: 'lainnya',
    };
  }
  return {
    label: 'Siswa',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    icon: 'siswa',
  };
}

/**
 * Lazy cover renderer for gallery cards: falls back to auto-capturing PDF Page 1
 * or remote metadata thumbnail when an item has no saved coverUrl yet.
 */
const karyaMetaClientCache = new Map<string, string | null>();
const karyaMetaClientInflight = new Map<string, Promise<string | null>>();

function fetchKaryaMetaThumbCached(url: string): Promise<string | null> {
  if (karyaMetaClientCache.has(url)) {
    return Promise.resolve(karyaMetaClientCache.get(url) ?? null);
  }
  const pending = karyaMetaClientInflight.get(url);
  if (pending) return pending;

  const task = fetch(`/api/karya/meta?url=${encodeURIComponent(url)}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const json = await res.json();
      const thumb = json?.success && typeof json.thumbnailUrl === 'string' ? json.thumbnailUrl : null;
      karyaMetaClientCache.set(url, thumb);
      return thumb;
    })
    .catch(() => null)
    .finally(() => {
      karyaMetaClientInflight.delete(url);
    });

  karyaMetaClientInflight.set(url, task);
  return task;
}

const KaryaAutoCover: React.FC<{
  item: KaryaSiswaGuru;
  mediaInfo: ResolvedKaryaMedia;
  isVerticalVideo: boolean;
}> = ({ item, mediaInfo, isVerticalVideo }) => {
  const initialSrc = item.coverUrl || mediaInfo.thumbnailUrl || '';
  const [autoSrc, setAutoSrc] = useState<string>('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [initialSrc, autoSrc]);

  useEffect(() => {
    if (initialSrc) return;
    let cancelled = false;

    const tryAutoResolve = async () => {
      try {
        if (mediaInfo.kind === 'pdf' && mediaInfo.directUrl) {
          const thumb = await getPdfFirstPageCover(mediaInfo.directUrl);
          if (!cancelled && thumb) setAutoSrc(thumb);
          return;
        }
        if (
          (mediaInfo.kind === 'vimeo' ||
            mediaInfo.kind === 'iframe' ||
            mediaInfo.kind === 'external') &&
          mediaInfo.directUrl
        ) {
          const thumb = await fetchKaryaMetaThumbCached(mediaInfo.directUrl);
          if (!cancelled && thumb) setAutoSrc(thumb);
        }
      } catch {
        // Leave styled fallback card silently if auto-capture fails
      }
    };

    tryAutoResolve();
    return () => {
      cancelled = true;
    };
  }, [initialSrc, mediaInfo.kind, mediaInfo.directUrl]);

  const effectiveSrc = !imgFailed ? initialSrc || autoSrc : '';
  const isVideo = item.tipeMedia === 'VIDEO_EMBED' || mediaInfo.kind === 'video_file';

  if (effectiveSrc) {
    return (
      <>
        {isVerticalVideo && (
          <img
            src={effectiveSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover blur-xl opacity-45 scale-110 pointer-events-none"
          />
        )}
        <img
          src={effectiveSrc}
          alt={item.judul}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`relative z-[1] w-full h-full ${
            isVerticalVideo ? 'object-contain' : 'object-cover'
          } group-hover:scale-[1.03] transition-transform duration-300`}
        />
      </>
    );
  }

  return (
    <div
      className={`w-full h-full p-4 flex flex-col justify-between text-white ${
        isVideo
          ? 'bg-gradient-to-br from-slate-800 via-[#0F2A56] to-blue-800'
          : item.tipeMedia === 'BUKU_PDF'
          ? 'bg-gradient-to-br from-[#0F2A56] via-blue-800 to-slate-900'
          : 'bg-gradient-to-br from-slate-700 via-teal-800 to-slate-900'
      }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold opacity-85 uppercase">
        <span className="truncate pr-2">{item.kategori}</span>
        {item.tahun && <span className="shrink-0">{item.tahun}</span>}
      </div>
      <div>
        <h4 className="font-black text-sm leading-snug line-clamp-2">{item.judul}</h4>
        <p className="text-[11px] opacity-85 mt-1 truncate">{item.penulis}</p>
      </div>
    </div>
  );
};

function formatPembimbingDisplay(raw?: string): string {
  if (!raw) return '';
  return raw
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' • ');
}

interface MultiSelectChipFieldProps {
  label: React.ReactNode;
  options: readonly string[];
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  chipClassName?: string;
  emptyOptionText?: string;
  helperText?: string;
}

const MultiSelectChipField: React.FC<MultiSelectChipFieldProps> = ({
  label,
  options,
  values,
  onChange,
  placeholder,
  chipClassName = 'bg-blue-50 border-blue-200 text-blue-800',
  emptyOptionText = 'Tidak ada pilihan cocok — tekan Enter atau klik Tambah.',
  helperText,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  const selectedSet = useMemo(
    () => new Set(values.map((v) => v.toLowerCase())),
    [values]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  const toggleValue = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (selectedSet.has(clean.toLowerCase())) {
      onChange(values.filter((v) => v.toLowerCase() !== clean.toLowerCase()));
    } else {
      onChange([...values, clean]);
    }
  };

  const addCustomValue = () => {
    const clean = query.trim();
    if (!clean) return;
    if (!selectedSet.has(clean.toLowerCase())) {
      onChange([...values, clean]);
    }
    setQuery('');
  };

  const removeValue = (val: string) => {
    onChange(values.filter((v) => v !== val));
  };

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      selectedSet.has(q) || options.some((opt) => opt.toLowerCase() === q)
    );
  }, [query, options, selectedSet]);

  return (
    <div ref={containerRef} className="relative space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="font-bold text-slate-700 flex items-center gap-1.5">
          {label}
        </label>
        {values.length > 0 && (
          <span className="text-[10px] font-bold text-slate-500">
            {values.length} dipilih
          </span>
        )}
      </div>

      {/* Selected Chips */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          {values.map((val) => (
            <span
              key={val}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${chipClassName}`}
            >
              <span className="max-w-[200px] truncate" title={val}>
                {val}
              </span>
              <button
                type="button"
                onClick={() => removeValue(val)}
                aria-label={`Hapus ${val}`}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search / Custom Entry Input + Dropdown Toggle */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomValue();
              } else if (e.key === 'Escape') {
                setIsOpen(false);
              }
            }}
            placeholder={placeholder}
            className="w-full pl-3 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-xs focus:bg-white focus:outline-blue-600"
          />
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Tampilkan daftar pilihan"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
        {query.trim() && (
          <button
            type="button"
            onClick={addCustomValue}
            className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            + Tambah
          </button>
        )}
      </div>

      {/* Scrollable Multi-Select Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 z-30 mt-1 bg-white border border-slate-300 rounded-xl shadow-xl overflow-hidden">
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
            {query.trim() && !exactMatchExists && (
              <button
                type="button"
                onClick={addCustomValue}
                className="w-full px-3 py-2 text-left text-xs font-bold text-blue-700 bg-blue-50/70 hover:bg-blue-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tambah &ldquo;{query.trim()}&rdquo;</span>
              </button>
            )}
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-[11px] text-slate-500 text-center">
                {emptyOptionText}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.toLowerCase());
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleValue(opt)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-blue-50/80 text-blue-900 font-bold'
                        : 'hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {checked && <Check className="w-2.5 h-2.5" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
            <span>Klik item untuk memilih / melepas</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="font-bold text-slate-700 hover:text-blue-700 cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {helperText && (
        <p className="text-[10px] text-slate-400 leading-tight">{helperText}</p>
      )}
    </div>
  );
};

interface KaryaSiswaGuruGalleryProps {
  settings: Settings;
  mode: 'public' | 'member' | 'admin';
  currentUser?: User;
  memberDefaultName?: string;
  memberDefaultRole?: KaryaCreatorRole;
  memberDefaultDetail?: string;
  onAfterSave?: (msg: string) => void;
}

export const KaryaSiswaGuruGallery: React.FC<KaryaSiswaGuruGalleryProps> = ({
  settings,
  mode,
  currentUser,
  memberDefaultName = '',
  memberDefaultRole = 'SISWA',
  memberDefaultDetail = '',
  onAfterSave,
}) => {
  const isAdminRole = currentUser?.role === 'ADMIN';
  const isAdmin = mode === 'admin' && isAdminRole;
  const isRegisteredMember = Boolean(currentUser && currentUser.role !== 'TAMU');

  const allowDownloadSet = useMemo(
    () =>
      new Set(
        Array.isArray(settings?.karyaAllowDownloadUserIds)
          ? settings.karyaAllowDownloadUserIds
          : []
      ),
    [settings?.karyaAllowDownloadUserIds]
  );

  const allowSubmitSet = useMemo(
    () =>
      new Set(
        Array.isArray(settings?.karyaAllowSubmitUserIds)
          ? settings.karyaAllowSubmitUserIds
          : []
      ),
    [settings?.karyaAllowSubmitUserIds]
  );

  const canDownloadAndViewSource =
    isAdminRole || Boolean(isRegisteredMember && currentUser?.id && allowDownloadSet.has(currentUser.id));

  const canSubmit =
    isAdminRole ||
    Boolean(
      isRegisteredMember &&
        (settings?.karyaAllowAllSubmit === true ||
          (currentUser?.id && allowSubmitSet.has(currentUser.id)))
    );

  const allItems: KaryaSiswaGuru[] = useMemo(
    () => (Array.isArray(settings?.karyaSiswaGuru) ? settings.karyaSiswaGuru : []),
    [settings?.karyaSiswaGuru]
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | KaryaCreatorRole>('ALL');
  const [mediaFilter, setMediaFilter] = useState<'ALL' | KaryaMediaType>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'TERBIT' | 'MENUNGGU'>('ALL');

  // Viewer Modal & Info Detail Modal
  const [activeItem, setActiveItem] = useState<KaryaSiswaGuru | null>(null);
  const [infoItem, setInfoItem] = useState<KaryaSiswaGuru | null>(null);
  const [pdfViewerMode, setPdfViewerMode] = useState<'gview' | 'native'>('gview');
  const [viewerAspectOverride, setViewerAspectOverride] = useState<string>('auto');
  const [isHtmlFullscreen, setIsHtmlFullscreen] = useState(true);

  // Form Modal (Create / Edit)
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formJudul, setFormJudul] = useState('');
  const [formPenulis, setFormPenulis] = useState('');
  const [formPeran, setFormPeran] = useState<KaryaCreatorRole>('SISWA');
  const [formPeranCustom, setFormPeranCustom] = useState('');
  const [formPembimbingList, setFormPembimbingList] = useState<string[]>([]);
  const [formKelasList, setFormKelasList] = useState<string[]>([]);
  const [formMapel, setFormMapel] = useState('');
  const [formMapelCustom, setFormMapelCustom] = useState('');
  const [formInstansi, setFormInstansi] = useState('');
  const [formInstansiCustom, setFormInstansiCustom] = useState('');
  const [formTipeMedia, setFormTipeMedia] = useState<KaryaMediaType>('BUKU_PDF');
  const [formKategori, setFormKategori] = useState<string>(KARYA_KATEGORI_OPTIONS[0]);
  const [formKategoriCustom, setFormKategoriCustom] = useState('');
  const [formMediaUrl, setFormMediaUrl] = useState('');
  const [formCoverUrl, setFormCoverUrl] = useState('');
  const [formAspectRatio, setFormAspectRatio] = useState<string>('auto');
  const [formVideoWidth, setFormVideoWidth] = useState<number | undefined>(undefined);
  const [formVideoHeight, setFormVideoHeight] = useState<number | undefined>(undefined);
  const [formTahun, setFormTahun] = useState<string>('2026');
  const [formTahunCustom, setFormTahunCustom] = useState('');
  const [formDeskripsi, setFormDeskripsi] = useState('');
  const [formFeatured, setFormFeatured] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  const formDraftKey = `siperpus_karya_form_draft_v1_${currentUser?.id || 'guest'}`;
  const hasRestoredFormDraftRef = useRef(false);

  const clearFormDraft = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(formDraftKey);
      }
    } catch {}
  };

  const closeFormModal = () => {
    clearFormDraft();
    setShowFormModal(false);
    setEditingId(null);
    setFormError('');
    setCaptureNotice(null);
    setHtmlUploadNotice(null);
    setIsSubmittingForm(false);
  };

  // Auto-capture cover state
  const [isCapturingCover, setIsCapturingCover] = useState(false);
  const [captureNotice, setCaptureNotice] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Local HTML (index.html) upload state for TAUTAN_KARYA
  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingHtml, setIsUploadingHtml] = useState(false);
  const [isCheckingGdriveHtml, setIsCheckingGdriveHtml] = useState(false);
  const [htmlUploadedFileName, setHtmlUploadedFileName] = useState('');
  const [htmlUploadedSizeKb, setHtmlUploadedSizeKb] = useState<number | null>(null);
  const [htmlUploadNotice, setHtmlUploadNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Restore saved Karya form draft automatically if user did not close or save it
  useEffect(() => {
    if (hasRestoredFormDraftRef.current) return;
    if (!canSubmit && !isAdmin) return;
    hasRestoredFormDraftRef.current = true;
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(formDraftKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || draft.isOpen !== true) return;
      if (draft.editingId && !isAdmin) return;
      if (typeof draft.editingId === 'string' || draft.editingId === null) {
        setEditingId(draft.editingId);
      }
      if (typeof draft.formJudul === 'string') setFormJudul(draft.formJudul);
      if (typeof draft.formPenulis === 'string') setFormPenulis(draft.formPenulis);
      if (typeof draft.formPeran === 'string') setFormPeran(draft.formPeran as KaryaCreatorRole);
      if (typeof draft.formPeranCustom === 'string') setFormPeranCustom(draft.formPeranCustom);
      if (Array.isArray(draft.formPembimbingList)) setFormPembimbingList(draft.formPembimbingList);
      if (Array.isArray(draft.formKelasList)) setFormKelasList(draft.formKelasList);
      if (typeof draft.formMapel === 'string') setFormMapel(draft.formMapel);
      if (typeof draft.formMapelCustom === 'string') setFormMapelCustom(draft.formMapelCustom);
      if (typeof draft.formInstansi === 'string') setFormInstansi(draft.formInstansi);
      if (typeof draft.formInstansiCustom === 'string') setFormInstansiCustom(draft.formInstansiCustom);
      if (typeof draft.formTipeMedia === 'string') setFormTipeMedia(draft.formTipeMedia as KaryaMediaType);
      if (typeof draft.formKategori === 'string') setFormKategori(draft.formKategori);
      if (typeof draft.formKategoriCustom === 'string') setFormKategoriCustom(draft.formKategoriCustom);
      if (typeof draft.formMediaUrl === 'string') setFormMediaUrl(draft.formMediaUrl);
      if (typeof draft.formCoverUrl === 'string') setFormCoverUrl(draft.formCoverUrl);
      if (typeof draft.formAspectRatio === 'string') setFormAspectRatio(draft.formAspectRatio);
      if (typeof draft.formVideoWidth === 'number') setFormVideoWidth(draft.formVideoWidth);
      if (typeof draft.formVideoHeight === 'number') setFormVideoHeight(draft.formVideoHeight);
      if (typeof draft.formTahun === 'string') setFormTahun(draft.formTahun);
      if (typeof draft.formTahunCustom === 'string') setFormTahunCustom(draft.formTahunCustom);
      if (typeof draft.formDeskripsi === 'string') setFormDeskripsi(draft.formDeskripsi);
      if (typeof draft.formFeatured === 'boolean') setFormFeatured(draft.formFeatured);
      if (typeof draft.htmlUploadedFileName === 'string') setHtmlUploadedFileName(draft.htmlUploadedFileName);
      if (typeof draft.htmlUploadedSizeKb === 'number') setHtmlUploadedSizeKb(draft.htmlUploadedSizeKb);
      setShowFormModal(true);
    } catch {}
  }, [canSubmit, isAdmin, formDraftKey]);

  // Auto-save Karya form state whenever modal is open so reload/tab-switch never loses input
  useEffect(() => {
    if (!showFormModal) return;
    if (!hasRestoredFormDraftRef.current) return;
    const draftPayload = {
      isOpen: true,
      editingId,
      formJudul,
      formPenulis,
      formPeran,
      formPeranCustom,
      formPembimbingList,
      formKelasList,
      formMapel,
      formMapelCustom,
      formInstansi,
      formInstansiCustom,
      formTipeMedia,
      formKategori,
      formKategoriCustom,
      formMediaUrl,
      formCoverUrl,
      formAspectRatio,
      formVideoWidth,
      formVideoHeight,
      formTahun,
      formTahunCustom,
      formDeskripsi,
      formFeatured,
      htmlUploadedFileName,
      htmlUploadedSizeKb,
      savedAt: Date.now(),
    };
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(formDraftKey, JSON.stringify(draftPayload));
      }
    } catch {
      // Fallback: save draft without oversized base64 cover image so text fields never get lost
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(
            formDraftKey,
            JSON.stringify({
              ...draftPayload,
              formCoverUrl:
                typeof draftPayload.formCoverUrl === 'string' && draftPayload.formCoverUrl.startsWith('data:')
                  ? ''
                  : draftPayload.formCoverUrl,
            })
          );
        }
      } catch {}
    }
  }, [
    showFormModal,
    editingId,
    formJudul,
    formPenulis,
    formPeran,
    formPeranCustom,
    formPembimbingList,
    formKelasList,
    formMapel,
    formMapelCustom,
    formInstansi,
    formInstansiCustom,
    formTipeMedia,
    formKategori,
    formKategoriCustom,
    formMediaUrl,
    formCoverUrl,
    formAspectRatio,
    formVideoWidth,
    formVideoHeight,
    formTahun,
    formTahunCustom,
    formDeskripsi,
    formFeatured,
    htmlUploadedFileName,
    htmlUploadedSizeKb,
    formDraftKey,
  ]);

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<KaryaSiswaGuru | null>(null);

  // Inline feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isRecoveringCloud, setIsRecoveringCloud] = useState(false);

  const handleRecoverFromCloud = async () => {
    setIsRecoveringCloud(true);
    setFeedback(null);
    try {
      const result = await db.syncFromPublishedApp();
      const recovered = Array.isArray(db.getState().settings?.karyaSiswaGuru)
        ? db.getState().settings.karyaSiswaGuru!.length
        : 0;
      if (recovered > 0) {
        await db.updateSettings(
          { karyaSiswaGuru: db.getState().settings.karyaSiswaGuru },
          { explicitKaryaUpdate: true }
        );
        setFeedback({
          type: 'success',
          text: `Berhasil memulihkan ${recovered} karya dari Cloud Firestore dan menyimpannya kembali ke server.`,
        });
      } else {
        setFeedback({
          type: result.success ? 'error' : 'error',
          text:
            result.success
              ? 'Tidak ditemukan cadangan karya di Cloud Firestore saat ini. Jika karya pernah dibuat di perangkat/browser lain, buka dari perangkat tersebut agar otomatis tersinkron kembali.'
              : result.message || 'Gagal memeriksa cadangan Cloud Firestore.',
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal memulihkan data karya dari Cloud.',
      });
    } finally {
      setIsRecoveringCloud(false);
    }
  };

  const kelasOptions = useMemo(() => {
    const classSet = new Set<string>();
    try {
      const members = db.getState().anggota || [];
      for (const m of members) {
        if (/siswa/i.test(String(m?.jenisAnggota || '')) && m?.kelas?.trim()) {
          classSet.add(m.kelas.trim());
        }
      }
    } catch {}
    if (classSet.size === 0) {
      FALLBACK_KELAS_OPTIONS.forEach((c) => classSet.add(c));
    }
    return Array.from(classSet).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [showFormModal]);

  const instansiOptions = useMemo(() => {
    const list = new Set<string>();
    if (settings?.namaSekolah?.trim()) list.add(settings.namaSekolah.trim());
    if (settings?.namaPerpustakaan?.trim()) list.add(settings.namaPerpustakaan.trim());
    INSTANSI_BASE_OPTIONS.forEach((i) => list.add(i));
    return Array.from(list);
  }, [settings?.namaSekolah, settings?.namaPerpustakaan]);

  const pembimbingSuggestions = useMemo(() => {
    const names = new Set<string>();
    try {
      const members = db.getState().anggota || [];
      for (const m of members) {
        if (/guru/i.test(String(m?.jenisAnggota || '')) && m?.nama?.trim()) {
          names.add(m.nama.trim());
        }
      }
    } catch {}
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [showFormModal]);

  const visibleBase = useMemo(() => {
    if (isAdmin) return allItems;
    return allItems.filter(
      (item) =>
        item.status === 'TERBIT' ||
        Boolean(currentUser?.id && item.createdByUserId === currentUser.id)
    );
  }, [allItems, isAdmin, currentUser?.id]);

  const kategoriList = useMemo(() => {
    const set = new Set<string>(KARYA_KATEGORI_OPTIONS);
    for (const item of visibleBase) {
      if (item.kategori?.trim()) set.add(item.kategori.trim());
    }
    return Array.from(set);
  }, [visibleBase]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleBase
      .filter((item) => {
        if (roleFilter !== 'ALL' && item.peranPenulis !== roleFilter) return false;
        if (mediaFilter !== 'ALL' && item.tipeMedia !== mediaFilter) return false;
        if (kategoriFilter !== 'ALL' && item.kategori !== kategoriFilter) return false;
        if (isAdmin && statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.judul.toLowerCase().includes(q) ||
          item.penulis.toLowerCase().includes(q) ||
          (item.namaPembimbing || '').toLowerCase().includes(q) ||
          (item.peranPenulisLabel || '').toLowerCase().includes(q) ||
          (item.kelas || '').toLowerCase().includes(q) ||
          (item.mataPelajaran || '').toLowerCase().includes(q) ||
          (item.instansi || '').toLowerCase().includes(q) ||
          (item.kelasAtauMapel || '').toLowerCase().includes(q) ||
          (item.kategori || '').toLowerCase().includes(q) ||
          (item.deskripsi || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
  }, [visibleBase, roleFilter, mediaFilter, kategoriFilter, statusFilter, searchQuery, isAdmin]);

  const stats = useMemo(() => {
    const published = allItems.filter((x) => x.status === 'TERBIT');
    return {
      total: published.length,
      buku: published.filter((x) => x.tipeMedia === 'BUKU_PDF').length,
      video: published.filter((x) => x.tipeMedia === 'VIDEO_EMBED').length,
      pending: allItems.filter((x) => x.status === 'MENUNGGU').length,
    };
  }, [allItems]);

  const persistList = async (nextList: KaryaSiswaGuru[], message: string) => {
    setIsSaving(true);
    try {
      await db.updateSettings(
        {
          karyaSiswaGuru: nextList,
          _settingsUpdatedAt: Date.now(),
        },
        { explicitKaryaUpdate: true }
      );
      await db.pushToServer(true).catch(() => {});
      const cloudStatus = db.getFirestoreSyncStatus();
      const cloudNote = cloudStatus.isConnected && !cloudStatus.error
        ? ' (Tersimpan di Server & Cloud Firestore)'
        : ' (Tersimpan di Server lokal — hubungkan akun Google di pojok atas agar ikut dicadangkan ke Cloud)';
      const finalMsg = `${message}${cloudNote}`;
      setFeedback({ type: 'success', text: finalMsg });
      onAfterSave?.(finalMsg);
      setTimeout(() => setFeedback(null), 6500);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyimpan data karya ke server.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const applySelectValue = (
    raw: string | undefined,
    presets: readonly string[],
    setSelect: (v: string) => void,
    setCustom: (v: string) => void
  ) => {
    const clean = (raw || '').trim();
    if (!clean) {
      setSelect('');
      setCustom('');
      return;
    }
    if (presets.includes(clean)) {
      setSelect(clean);
      setCustom('');
    } else {
      setSelect(PILIHAN_LAINNYA);
      setCustom(clean);
    }
  };

  const openCreateModal = () => {
    if (!canSubmit) return;
    setEditingId(null);
    setFormJudul('');
    setFormPenulis(memberDefaultName || currentUser?.nama || '');
    setFormPeran(memberDefaultRole);
    setFormPeranCustom('');
    setFormPembimbingList([]);
    setFormKelasList([]);
    setFormMapel('');
    setFormMapelCustom('');
    applySelectValue(
      settings?.namaSekolah || 'SMA Negeri 1 Kudus',
      instansiOptions,
      setFormInstansi,
      setFormInstansiCustom
    );
    if (memberDefaultDetail?.trim()) {
      if (memberDefaultRole === 'GURU') {
        applySelectValue(memberDefaultDetail, MATA_PELAJARAN_OPTIONS, setFormMapel, setFormMapelCustom);
      } else if (memberDefaultRole === 'SISWA') {
        setFormKelasList(
          memberDefaultDetail
            .split(/\s*,\s*/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }
    }
    setFormTipeMedia('BUKU_PDF');
    setFormKategori(KARYA_KATEGORI_OPTIONS[0]);
    setFormKategoriCustom('');
    setFormMediaUrl('');
    setFormCoverUrl('');
    setFormAspectRatio('auto');
    setFormVideoWidth(undefined);
    setFormVideoHeight(undefined);
    const defaultYear = String(new Date().getFullYear());
    const yearInPreset = (KARYA_TAHUN_OPTIONS as readonly string[]).includes(defaultYear);
    setFormTahun(yearInPreset ? defaultYear : TAHUN_LAINNYA);
    setFormTahunCustom(yearInPreset ? '' : defaultYear);
    setFormDeskripsi('');
    setFormFeatured(false);
    setFormError('');
    setCaptureNotice(null);
    setHtmlUploadedFileName('');
    setHtmlUploadedSizeKb(null);
    setHtmlUploadNotice(null);
    setShowFormModal(true);
  };

  const openEditModal = (item: KaryaSiswaGuru) => {
    if (!isAdmin) return;
    setEditingId(item.id);
    setFormJudul(item.judul);
    setFormPenulis(item.penulis);
    setFormPeran(item.peranPenulis);
    setFormPeranCustom(item.peranPenulis === 'LAINNYA' ? item.peranPenulisLabel || '' : '');
    setFormPembimbingList(
      (item.namaPembimbing || '')
        .split(/\s*;\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
    );

    // Populate separated fields (with smart fallback for legacy items that only stored kelasAtauMapel)
    const hasSplitFields = Boolean(item.kelas || item.mataPelajaran || item.instansi);
    const legacyDetail = !hasSplitFields ? item.kelasAtauMapel || '' : '';
    const initialKelasRaw = item.kelas || (item.peranPenulis === 'SISWA' ? legacyDetail : '');
    setFormKelasList(
      initialKelasRaw
        .split(/\s*,\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
    applySelectValue(
      item.mataPelajaran || (item.peranPenulis === 'GURU' ? legacyDetail : ''),
      MATA_PELAJARAN_OPTIONS,
      setFormMapel,
      setFormMapelCustom
    );
    applySelectValue(
      item.instansi ||
        (item.peranPenulis === 'PPL_MAGANG' || item.peranPenulis === 'LAINNYA' ? legacyDetail : ''),
      instansiOptions,
      setFormInstansi,
      setFormInstansiCustom
    );

    setFormTipeMedia(item.tipeMedia);
    const isPresetCat = (KARYA_KATEGORI_OPTIONS as readonly string[]).includes(item.kategori);
    setFormKategori(isPresetCat ? item.kategori : KATEGORI_LAINNYA);
    setFormKategoriCustom(isPresetCat ? '' : item.kategori || '');
    setFormMediaUrl(item.mediaUrl);
    setFormCoverUrl(item.coverUrl || '');
    setFormAspectRatio(item.aspectRatio || 'auto');
    setFormVideoWidth(item.videoWidth);
    setFormVideoHeight(item.videoHeight);
    const itemYear = String(item.tahun || '2026').trim();
    const isPresetYear = (KARYA_TAHUN_OPTIONS as readonly string[]).includes(itemYear);
    setFormTahun(isPresetYear ? itemYear : TAHUN_LAINNYA);
    setFormTahunCustom(isPresetYear ? '' : itemYear);
    setFormDeskripsi(item.deskripsi || '');
    setFormFeatured(Boolean(item.featured));
    setFormError('');
    setCaptureNotice(null);
    if (/^\/api\/karya\/html\/[a-zA-Z0-9_-]{4,80}$/.test((item.mediaUrl || '').trim())) {
      setHtmlUploadedFileName('File HTML tersimpan (index.html)');
    } else if (/^\/api\/karya\/gdrive-html\/[a-zA-Z0-9_-]{10,120}$/.test((item.mediaUrl || '').trim())) {
      setHtmlUploadedFileName('HTML Google Drive');
    } else {
      setHtmlUploadedFileName('');
    }
    setHtmlUploadedSizeKb(null);
    setHtmlUploadNotice(null);
    setShowFormModal(true);
  };

  const previewResolvedMedia = useMemo(
    () => (formMediaUrl.trim() ? resolveKaryaMedia(formMediaUrl, formTipeMedia) : null),
    [formMediaUrl, formTipeMedia]
  );

  // Auto-apply iframe dimensions if pasted directly into formMediaUrl
  useEffect(() => {
    if (!previewResolvedMedia) return;
    if (previewResolvedMedia.detectedWidth && previewResolvedMedia.detectedHeight && !formVideoWidth && !formVideoHeight) {
      setFormVideoWidth(previewResolvedMedia.detectedWidth);
      setFormVideoHeight(previewResolvedMedia.detectedHeight);
    }
    if (previewResolvedMedia.detectedAspectRatio && formAspectRatio === 'auto' && previewResolvedMedia.isVertical) {
      setFormAspectRatio(previewResolvedMedia.detectedAspectRatio);
    }
  }, [previewResolvedMedia?.embedUrl]);

  const handleAutoCaptureCover = async () => {
    if (!formMediaUrl.trim()) {
      setCaptureNotice({
        type: 'error',
        text: 'Masukkan link buku / PDF / video terlebih dahulu sebelum mengambil cover otomatis.',
      });
      return;
    }

    const resolved = resolveKaryaMedia(formMediaUrl, formTipeMedia);
    if (resolved.kind === 'invalid') {
      setCaptureNotice({
        type: 'error',
        text: resolved.error || 'Tautan tidak valid.',
      });
      return;
    }

    if (resolved.kind === 'html_app') {
      setCaptureNotice({
        type: 'info',
        text: 'File HTML interaktif tidak memiliki thumbnail otomatis. Silakan unggah gambar cover secara manual (opsional).',
      });
      return;
    }

    setIsCapturingCover(true);
    setCaptureNotice(null);

    try {
      // 1. Direct PDF -> render Page 1 via PDF.js Byte-Range streaming
      if (resolved.kind === 'pdf') {
        const page1 = await getPdfFirstPageCover(resolved.directUrl);
        if (page1) {
          setFormCoverUrl(page1);
          setCaptureNotice({
            type: 'success',
            text: 'Berhasil mengambil cover otomatis dari halaman pertama (Hal. 1) PDF.',
          });
        } else {
          setCaptureNotice({
            type: 'error',
            text: 'Halaman pertama PDF tidak dapat diambil (link mungkin diblokir server/private). Silakan unggah gambar cover secara manual.',
          });
        }
        return;
      }

      // 2. Direct Video File (.mp4/.webm/.mov) -> capture video frame + real dimensions
      if (resolved.kind === 'video_file') {
        const captured = await captureVideoFrameAndDims(resolved.directUrl);
        if (captured.width && captured.height) {
          setFormVideoWidth(captured.width);
          setFormVideoHeight(captured.height);
          const ratio = formatAspectRatioFromDims(captured.width, captured.height);
          if (ratio) setFormAspectRatio(ratio);
        }
        if (captured.thumbnailDataUrl) {
          setFormCoverUrl(captured.thumbnailDataUrl);
          setCaptureNotice({
            type: 'success',
            text: `Berhasil capture frame video${
              captured.width && captured.height ? ` (${captured.width}×${captured.height}px)` : ''
            }.`,
          });
        } else {
          setCaptureNotice({
            type: captured.width ? 'info' : 'error',
            text: captured.error || 'Frame video tidak dapat di-capture otomatis.',
          });
        }
        return;
      }

      // 3. Google Drive -> instant Page-1 / video thumbnail CDN
      if (resolved.kind === 'gdrive' && resolved.thumbnailUrl) {
        setFormCoverUrl(resolved.thumbnailUrl);
        setCaptureNotice({
          type: 'success',
          text: 'Cover otomatis diambil dari preview Google Drive (pastikan akses file "Siapa saja yang memiliki link").',
        });
        return;
      }

      // 4. YouTube / Vimeo / TikTok / generic web pages -> safe backend oEmbed + og:image & dims
      const metaRes = await fetch(
        `/api/karya/meta?url=${encodeURIComponent(resolved.directUrl)}`
      );
      const meta = metaRes.ok ? await metaRes.json() : null;

      if (meta?.success) {
        if (meta.width && meta.height) {
          setFormVideoWidth(Number(meta.width));
          setFormVideoHeight(Number(meta.height));
          if (!resolved.isVertical) {
            const ratio = formatAspectRatioFromDims(Number(meta.width), Number(meta.height));
            if (ratio) setFormAspectRatio(ratio);
          }
        }
        const bestThumb = meta.thumbnailUrl || resolved.thumbnailUrl;
        if (bestThumb) {
          setFormCoverUrl(bestThumb);
          const dimText =
            meta.width && meta.height ? ` • ukuran terdeteksi ${meta.width}×${meta.height}px` : '';
          setCaptureNotice({
            type: 'success',
            text: `Berhasil mengambil thumbnail otomatis dari ${meta.provider || resolved.providerLabel}${dimText}.`,
          });
          return;
        }
      }

      // Fallback to static thumbnailUrl (e.g. YouTube hqdefault)
      if (resolved.thumbnailUrl) {
        setFormCoverUrl(resolved.thumbnailUrl);
        setCaptureNotice({
          type: 'success',
          text: `Thumbnail otomatis diambil dari ${resolved.providerLabel}.`,
        });
        return;
      }

      setCaptureNotice({
        type: 'error',
        text:
          meta?.error ||
          'Cover otomatis tidak tersedia untuk tautan ini. Silakan unggah gambar cover atau tempel link gambar.',
      });
    } catch {
      if (resolved.thumbnailUrl) {
        setFormCoverUrl(resolved.thumbnailUrl);
        setCaptureNotice({
          type: 'success',
          text: `Thumbnail otomatis diambil dari ${resolved.providerLabel}.`,
        });
      } else {
        setCaptureNotice({
          type: 'error',
          text: 'Gagal mengambil cover otomatis. Periksa koneksi atau unggah gambar manual.',
        });
      }
    } finally {
      setIsCapturingCover(false);
    }
  };

  const handleUploadHtmlFile = async (file: File | null | undefined) => {
    if (!file) return;
    setHtmlUploadNotice(null);

    if (!/\.(html|htm)$/i.test(file.name)) {
      setHtmlUploadNotice({
        type: 'error',
        text: 'Hanya file berekstensi .html atau .htm (contoh: index.html) yang dapat diunggah.',
      });
      return;
    }

    const MAX_BYTES = 5 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      setHtmlUploadNotice({
        type: 'error',
        text: 'Ukuran file maksimal 5 MB. Perkecil aset gambar/script di dalam file HTML lalu coba lagi.',
      });
      return;
    }

    setIsUploadingHtml(true);
    try {
      const htmlContent = await file.text();
      if (!htmlContent.trim()) {
        setHtmlUploadNotice({
          type: 'error',
          text: 'Isi file HTML kosong.',
        });
        return;
      }

      // Prefer direct Google Drive upload (HTML/ subfolder) when Drive is connected to offload web storage
      try {
        const { tryAutoUploadToDrive } = await import('../services/googleDriveStorage');
        const driveUploaded = await tryAutoUploadToDrive({
          file,
          fileName: file.name,
          mimeType: 'text/html',
          category: 'HTML',
          rootFolderId: settings?.googleDriveFolderId || settings?.googleDriveFolderUrl,
          autoOrganize: settings?.googleDriveAutoOrganize !== false,
          makePublicReadable: true,
        });
        if (driveUploaded?.htmlRunnerUrl) {
          setFormMediaUrl(driveUploaded.htmlRunnerUrl);
          setHtmlUploadedFileName(driveUploaded.name || file.name);
          setHtmlUploadedSizeKb(Math.max(1, Math.round((driveUploaded.size || file.size) / 1024)));
          setHtmlUploadNotice({
            type: 'success',
            text: `File "${driveUploaded.name}" otomatis disimpan ke Google Drive (subfolder HTML/) & siap dijalankan di Draf maupun Deploy.`,
          });
          if (!formJudul.trim()) {
            const titleMatch = htmlContent.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
            if (titleMatch?.[1]?.trim()) {
              setFormJudul(titleMatch[1].trim());
            } else {
              setFormJudul(file.name.replace(/\.(html|htm)$/i, '').replace(/[_-]+/g, ' ').trim());
            }
          }
          return;
        }
      } catch {}

      const res = await fetch('/api/karya/upload-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, htmlContent }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.url) {
        setHtmlUploadNotice({
          type: 'error',
          text: json?.error || 'Gagal mengunggah file HTML ke server.',
        });
        return;
      }

      setFormMediaUrl(json.url);
      setHtmlUploadedFileName(json.fileName || file.name);
      setHtmlUploadedSizeKb(Math.max(1, Math.round((json.sizeBytes || file.size) / 1024)));
      let cloudBackedUp = false;
      if (json.id && (json.sizeBytes || file.size) <= 700_000) {
        try {
          const fb = await import('../services/firebaseClient');
          if (fb.auth.currentUser && fb.auth.currentUser.emailVerified) {
            const backupRes = await fb.saveKaryaHtmlBackupToFirestore(
              String(json.id),
              json.fileName || file.name,
              htmlContent
            );
            cloudBackedUp = backupRes.success;
          }
        } catch {}
      }
      setHtmlUploadNotice({
        type: 'success',
        text: cloudBackedUp
          ? `File "${json.fileName || file.name}" berhasil diunggah & dicadangkan ke Cloud Firestore.`
          : `File "${json.fileName || file.name}" berhasil diunggah dan siap dijalankan.`,
      });

      // Auto-fill title from <title> tag if empty
      if (!formJudul.trim()) {
        const titleMatch = htmlContent.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
        if (titleMatch?.[1]?.trim()) {
          setFormJudul(titleMatch[1].trim());
        } else {
          setFormJudul(file.name.replace(/\.(html|htm)$/i, '').replace(/[_-]+/g, ' ').trim());
        }
      }
    } catch {
      setHtmlUploadNotice({
        type: 'error',
        text: 'Terjadi kesalahan jaringan saat mengunggah file HTML.',
      });
    } finally {
      setIsUploadingHtml(false);
      if (htmlFileInputRef.current) {
        htmlFileInputRef.current.value = '';
      }
    }
  };

  const handleConvertGdriveToHtml = async () => {
    const raw = formMediaUrl.trim();
    const driveId =
      extractDriveFileId(raw) ||
      raw.match(/^\/api\/karya\/gdrive-html\/([a-zA-Z0-9_-]{10,120})$/)?.[1] ||
      null;
    if (!driveId) {
      setHtmlUploadNotice({
        type: 'error',
        text: 'Tautan Google Drive tidak valid. Pastikan memakai link berbagi file Google Drive.',
      });
      return;
    }

    setIsCheckingGdriveHtml(true);
    setHtmlUploadNotice(null);
    try {
      const res = await fetch(`/api/karya/gdrive-html/${encodeURIComponent(driveId)}?check=1&refresh=1`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.isHtml) {
        setHtmlUploadNotice({
          type: 'error',
          text:
            json?.error ||
            "File Google Drive belum dapat dijalankan sebagai HTML. Pastikan format .html/.htm dan akses 'Siapa saja yang memiliki link'.",
        });
        return;
      }

      setFormMediaUrl(json.url || `/api/karya/gdrive-html/${driveId}`);
      setHtmlUploadedFileName('HTML Google Drive');
      setHtmlUploadedSizeKb(Math.max(1, Math.round((json.sizeBytes || 0) / 1024)));
      setHtmlUploadNotice({
        type: 'success',
        text: 'File HTML Google Drive terverifikasi & siap dijalankan langsung di sini (dan sinkron di Draf maupun Deploy).',
      });
      if (!formJudul.trim() && json.title) {
        setFormJudul(String(json.title).trim());
      }
    } catch {
      setHtmlUploadNotice({
        type: 'error',
        text: 'Gagal memeriksa file HTML di Google Drive. Periksa koneksi jaringan.',
      });
    } finally {
      setIsCheckingGdriveHtml(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId ? !isAdmin : !canSubmit) return;
    setFormError('');

    if (!formJudul.trim()) {
      setFormError('Judul karya wajib diisi.');
      return;
    }
    if (!formPenulis.trim()) {
      setFormError('Nama penulis / pembuat karya wajib diisi.');
      return;
    }
    if (formPeran === 'LAINNYA' && !formPeranCustom.trim()) {
      setFormError('Sebutkan peran pembuat karya pada kolom "Lainnya".');
      return;
    }
    if (formTahun === TAHUN_LAINNYA && !formTahunCustom.trim()) {
      setFormError('Ketik tahun karya pada kolom "Lainnya".');
      return;
    }
    const resolved = resolveKaryaMedia(formMediaUrl, formTipeMedia);
    if (resolved.kind === 'invalid') {
      setFormError(resolved.error || 'Tautan buku/video tidak valid.');
      return;
    }

    const kategoriFinal =
      formKategori === KATEGORI_LAINNYA
        ? formKategoriCustom.trim() || 'Lainnya'
        : formKategori;
    const tahunFinal =
      formTahun === TAHUN_LAINNYA
        ? formTahunCustom.trim()
        : formTahun;
    const peranLabelFinal =
      formPeran === 'LAINNYA' ? formPeranCustom.trim() : undefined;
    const kelasFinal =
      formKelasList.map((k) => k.trim()).filter(Boolean).join(', ') || undefined;
    const pembimbingFinal =
      formPembimbingList.map((p) => p.trim()).filter(Boolean).join('; ') || undefined;
    const mapelFinal =
      (formMapel === PILIHAN_LAINNYA ? formMapelCustom.trim() : formMapel.trim()) || undefined;
    const instansiFinal =
      (formInstansi === PILIHAN_LAINNYA ? formInstansiCustom.trim() : formInstansi.trim()) || undefined;
    const combinedDetail = [kelasFinal, mapelFinal, instansiFinal].filter(Boolean).join(' • ');

    setIsSubmittingForm(true);
    try {
      // Best-effort silent auto-capture when admin leaves cover empty (capped at 2.5s so modal never hangs)
      let coverFinal = formCoverUrl.trim();
      if (!coverFinal) {
        if (resolved.thumbnailUrl) {
          coverFinal = resolved.thumbnailUrl;
        } else if (resolved.kind === 'pdf') {
          coverFinal =
            (await Promise.race<string | null>([
              getPdfFirstPageCover(resolved.directUrl).catch(() => null),
              new Promise<null>((r) => setTimeout(() => r(null), 2500)),
            ])) || '';
        }
      }
      // Compress large base64 covers so localStorage, server, and Cloud Firestore never hit size limits (with timeout guard)
      if (coverFinal.startsWith('data:image/') && coverFinal.length > 45_000) {
        try {
          coverFinal = await Promise.race<string>([
            new Promise<string>((resolve) => {
              const img = new Image();
              img.onload = () => {
                try {
                  const maxW = 540;
                  const scale = img.width > maxW ? maxW / img.width : 1;
                  const canvas = document.createElement('canvas');
                  canvas.width = Math.max(1, Math.round(img.width * scale));
                  canvas.height = Math.max(1, Math.round(img.height * scale));
                  const ctx = canvas.getContext('2d');
                  if (!ctx) return resolve(coverFinal);
                  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                  resolve(canvas.toDataURL('image/jpeg', 0.72));
                } catch {
                  resolve(coverFinal);
                }
              };
              img.onerror = () => resolve(coverFinal);
              img.src = coverFinal;
            }),
            new Promise<string>((resolve) => setTimeout(() => resolve(coverFinal), 2000)),
          ]);
        } catch {}
      }

      const finalAspect =
        formAspectRatio && formAspectRatio !== 'auto'
          ? formAspectRatio
          : resolved.detectedAspectRatio || undefined;
      const finalWidth = formVideoWidth || resolved.detectedWidth;
      const finalHeight = formVideoHeight || resolved.detectedHeight;

      const now = new Date().toISOString();

      if (editingId) {
        const targetId = editingId;
        const savedJudul = formJudul.trim();
        const updatedFields: Partial<KaryaSiswaGuru> = {
          judul: savedJudul,
          penulis: formPenulis.trim(),
          peranPenulis: formPeran,
          peranPenulisLabel: peranLabelFinal,
          kelas: kelasFinal,
          mataPelajaran: mapelFinal,
          instansi: instansiFinal,
          namaPembimbing: pembimbingFinal,
          kelasAtauMapel: combinedDetail,
          tipeMedia: formTipeMedia,
          kategori: kategoriFinal,
          mediaUrl: formMediaUrl.trim(),
          coverUrl: coverFinal || undefined,
          aspectRatio: finalAspect,
          videoWidth: finalWidth,
          videoHeight: finalHeight,
          tahun: tahunFinal,
          deskripsi: formDeskripsi.trim(),
          featured: formFeatured,
          updatedAt: now,
        };
        const nextList = allItems.map((it) =>
          it.id === targetId ? { ...it, ...updatedFields } : it
        );
        if (activeItem?.id === targetId) {
          setActiveItem((prev) => (prev ? { ...prev, ...updatedFields } : prev));
        }
        if (infoItem?.id === targetId) {
          setInfoItem((prev) => (prev ? { ...prev, ...updatedFields } : prev));
        }
        closeFormModal();
        await persistList(nextList, `Karya "${savedJudul}" berhasil diperbarui.`);
        return;
      }

      const shouldAutoPublish = isAdminRole || settings?.karyaAutoPublish === true;
      const newItem: KaryaSiswaGuru = {
        id: `KARYA-${Date.now()}`,
        judul: formJudul.trim(),
        penulis: formPenulis.trim(),
        peranPenulis: formPeran,
        peranPenulisLabel: peranLabelFinal,
        kelas: kelasFinal,
        mataPelajaran: mapelFinal,
        instansi: instansiFinal,
        namaPembimbing: pembimbingFinal,
        kelasAtauMapel: combinedDetail,
        tipeMedia: formTipeMedia,
        kategori: kategoriFinal,
        mediaUrl: formMediaUrl.trim(),
        coverUrl: coverFinal || undefined,
        aspectRatio: finalAspect,
        videoWidth: finalWidth,
        videoHeight: finalHeight,
        tahun: tahunFinal,
        deskripsi: formDeskripsi.trim(),
        status: shouldAutoPublish ? 'TERBIT' : 'MENUNGGU',
        featured: isAdminRole ? formFeatured : false,
        views: 0,
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser?.nama || formPenulis.trim(),
        createdByUserId: currentUser?.id,
      };

      const nextList = [newItem, ...allItems];
      closeFormModal();
      await persistList(
        nextList,
        shouldAutoPublish
          ? `Karya "${newItem.judul}" berhasil diterbitkan di Galeri Karya Siswa & Guru.`
          : `Karya "${newItem.judul}" berhasil dikirim dan menunggu persetujuan Admin sebelum tayang.`
      );
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan karya. Silakan periksa data lalu coba lagi.');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleOpenItem = (item: KaryaSiswaGuru) => {
    setActiveItem(item);
    setPdfViewerMode('gview');
    setViewerAspectOverride(item.aspectRatio || 'auto');
    setIsHtmlFullscreen(resolveKaryaMedia(item.mediaUrl, item.tipeMedia).kind === 'html_app');
    if (isAdmin) {
      const nextList = allItems.map((it) =>
        it.id === item.id ? { ...it, views: (it.views || 0) + 1 } : it
      );
      try {
        db.updateSettings({
          karyaSiswaGuru: nextList,
        });
      } catch {}
    }
  };

  useEffect(() => {
    if (!activeItem && !infoItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Keep Tambah/Edit Karya form open until user explicitly clicks X, Batal, or Simpan
      if (showFormModal) return;
      if (activeItem) {
        setActiveItem(null);
      } else if (infoItem) {
        setInfoItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeItem, showFormModal, infoItem]);

  const handleToggleStatus = async (item: KaryaSiswaGuru) => {
    if (!isAdmin) return;
    const nextStatus: 'TERBIT' | 'MENUNGGU' = item.status === 'TERBIT' ? 'MENUNGGU' : 'TERBIT';
    const nextList = allItems.map((it) =>
      it.id === item.id ? { ...it, status: nextStatus, updatedAt: new Date().toISOString() } : it
    );
    await persistList(
      nextList,
      nextStatus === 'TERBIT'
        ? `Karya "${item.judul}" resmi diterbitkan.`
        : `Karya "${item.judul}" dipindahkan ke status menunggu tinjauan.`
    );
  };

  const handleToggleFeatured = async (item: KaryaSiswaGuru) => {
    if (!isAdmin) return;
    const nextList = allItems.map((it) =>
      it.id === item.id ? { ...it, featured: !it.featured, updatedAt: new Date().toISOString() } : it
    );
    await persistList(
      nextList,
      !item.featured
        ? `Karya "${item.judul}" ditandai sebagai karya unggulan.`
        : `Status unggulan dihapus dari "${item.judul}".`
    );
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin || !pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    const nextList = allItems.filter((it) => it.id !== target.id);
    if (activeItem?.id === target.id) setActiveItem(null);
    if (infoItem?.id === target.id) setInfoItem(null);
    if (/^\/api\/karya\/html\/[a-zA-Z0-9_-]{4,80}$/.test((target.mediaUrl || '').trim())) {
      fetch(target.mediaUrl.trim(), { method: 'DELETE' }).catch(() => {});
    }
    await persistList(nextList, `Karya "${target.judul}" berhasil dihapus.`);
  };

  const activeMedia = activeItem
    ? resolveKaryaMedia(activeItem.mediaUrl, activeItem.tipeMedia)
    : null;

  const effectiveViewerAspect = useMemo(() => {
    if (!activeItem || !activeMedia) return '16 / 9';
    if (viewerAspectOverride && viewerAspectOverride !== 'auto') {
      return viewerAspectOverride.replace('/', ' / ');
    }
    if (activeItem.aspectRatio && activeItem.aspectRatio !== 'auto') {
      return activeItem.aspectRatio.replace('/', ' / ');
    }
    if (activeItem.videoWidth && activeItem.videoHeight && activeItem.videoWidth > 0 && activeItem.videoHeight > 0) {
      return `${activeItem.videoWidth} / ${activeItem.videoHeight}`;
    }
    if (activeMedia.detectedAspectRatio) {
      return activeMedia.detectedAspectRatio.replace('/', ' / ');
    }
    return '16 / 9';
  }, [activeItem, activeMedia, viewerAspectOverride]);

  const effectiveViewerRatioNumber = useMemo(
    () => parseRatioNumber(effectiveViewerAspect.replace(/\s+/g, '')) ?? 16 / 9,
    [effectiveViewerAspect]
  );

  const isVideoActive = Boolean(
    activeItem &&
      activeMedia &&
      (activeItem.tipeMedia === 'VIDEO_EMBED' ||
        activeMedia.kind === 'youtube' ||
        activeMedia.kind === 'vimeo' ||
        activeMedia.kind === 'video_file')
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-[#0F2A56] to-[#1E3A8A] border border-white/10 text-white p-6 sm:p-7 shadow-lg">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-56 h-56 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold tracking-wide uppercase text-sky-100">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" />
              <span>Etalase Literasi Digital Sekolah</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              {settings?.karyaJudul || 'Karya Siswa & Guru'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {settings?.karyaSubjudul ||
                'Ruang publikasi buku digital, karya tulis, antologi, modul ajar, serta video pembelajaran dan film pendek karya siswa dan guru.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 text-white">
                {stats.total} Karya Terbit
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 flex items-center gap-1 text-slate-100">
                <BookOpen className="w-3.5 h-3.5 text-sky-300" />
                {stats.buku} Buku / PDF
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 flex items-center gap-1 text-slate-100">
                <Video className="w-3.5 h-3.5 text-sky-300" />
                {stats.video} Video
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 flex items-center gap-1 text-slate-100">
                <Lock className="w-3.5 h-3.5 text-amber-300" />
                Khusus Anggota Terdaftar
              </span>
              {isAdmin && stats.pending > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-amber-950 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {stats.pending} Menunggu Tinjauan
                </span>
              )}
            </div>
          </div>

          {canSubmit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="self-start lg:self-center px-5 py-3 rounded-2xl bg-white text-slate-900 hover:bg-sky-50 font-black text-xs sm:text-sm shadow-md flex items-center gap-2 transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 text-blue-700" />
              <span>Tambah Karya Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul karya, nama pembuat, kelas, atau mapel..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-blue-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
            >
              <option value="ALL">Semua Kategori</option>
              {kategoriList.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={mediaFilter}
              onChange={(e) => setMediaFilter(e.target.value as any)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
            >
              <option value="ALL">Semua Media</option>
              <option value="BUKU_PDF">Buku / PDF</option>
              <option value="VIDEO_EMBED">Video Embed</option>
              <option value="TAUTAN_KARYA">Tautan Web</option>
            </select>
          </div>

          <div className="md:col-span-2">
            {isAdmin ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
              >
                <option value="ALL">Semua Status</option>
                <option value="TERBIT">Terbit</option>
                <option value="MENUNGGU">Menunggu ({stats.pending})</option>
              </select>
            ) : (
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
              >
                <option value="ALL">Semua Peran</option>
                <option value="SISWA">Siswa</option>
                <option value="GURU">Guru</option>
                <option value="PPL_MAGANG">PPL / Magang</option>
                <option value="LAINNYA">Lainnya</option>
              </select>
            )}
          </div>
        </div>

        {/* Clean Role Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Semua Karya' },
                { id: 'SISWA', label: 'Siswa' },
                { id: 'GURU', label: 'Guru' },
                { id: 'PPL_MAGANG', label: 'PPL / Magang' },
                { id: 'LAINNYA', label: 'Lainnya' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  roleFilter === tab.id
                    ? 'bg-[#0F2A56] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Menampilkan {filteredItems.length} karya
          </span>
        </div>
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <Clapperboard className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-black text-slate-900">Belum Ada Karya yang Ditampilkan</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {allItems.length === 0
              ? isAdmin
                ? 'Galeri ini dapat menampung buku digital (PDF / Google Drive / Flipbook) maupun video pembelajaran & film pendek (YouTube / Vimeo / Drive / MP4) karya siswa, guru, PPL/magang, maupun lainnya.'
                : 'Belum ada karya yang dipublikasikan oleh Admin perpustakaan saat ini.'
              : 'Tidak ada karya yang cocok dengan pencarian atau filter Anda saat ini.'}
          </p>
          {(canSubmit || (isAdmin && allItems.length === 0)) && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {canSubmit && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2A56] hover:bg-blue-800 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambahkan Karya Pertama</span>
                </button>
              )}
              {isAdmin && allItems.length === 0 && (
                <button
                  type="button"
                  onClick={handleRecoverFromCloud}
                  disabled={isRecoveringCloud}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold cursor-pointer shadow-xs disabled:opacity-60"
                >
                  {isRecoveringCloud ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>{isRecoveringCloud ? 'Memeriksa Cloud...' : 'Pulihkan dari Cloud'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Responsive Card Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const mediaInfo = resolveKaryaMedia(item.mediaUrl, item.tipeMedia);
            const isVideo = item.tipeMedia === 'VIDEO_EMBED' || mediaInfo.kind === 'video_file';
            const roleMeta = getCreatorRoleDisplay(item);
            const itemRatioNum =
              parseRatioNumber(item.aspectRatio) ??
              (item.videoWidth && item.videoHeight ? item.videoWidth / item.videoHeight : null) ??
              parseRatioNumber(mediaInfo.detectedAspectRatio);
            const isVerticalVideo = Boolean(
              isVideo && ((itemRatioNum !== null && itemRatioNum < 0.95) || mediaInfo.isVertical)
            );
            const cardAspectLabel =
              isVideo && item.aspectRatio && item.aspectRatio !== 'auto'
                ? item.aspectRatio.replace('/', ':')
                : isVideo && mediaInfo.detectedAspectRatio
                ? mediaInfo.detectedAspectRatio.replace('/', ':')
                : '';

            const infoDimLabel =
              item.videoWidth && item.videoHeight
                ? `${item.videoWidth}×${item.videoHeight} px`
                : cardAspectLabel || '';
            const detailLineSummary =
              [item.kelas, item.mataPelajaran, item.instansi].filter(Boolean).join(' • ') ||
              item.kelasAtauMapel ||
              '';

            return (
              <div
                key={item.id}
                className="group bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs hover:shadow-md hover:border-blue-300 transition-all flex flex-col"
              >
                {/* Thumbnail / Cover Area */}
                <button
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  title={`Klik untuk ${isVideo ? 'menonton video' : 'membaca / membuka karya'}: ${item.judul}`}
                  className={`relative w-full aspect-video text-left overflow-hidden cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    isVideo ? 'bg-slate-950' : 'bg-slate-100'
                  }`}
                >
                  <KaryaAutoCover
                    item={item}
                    mediaInfo={mediaInfo}
                    isVerticalVideo={isVerticalVideo}
                  />

                  {/* Center Play Overlay for Video (hidden smoothly when hover info panel appears) */}
                  {isVideo && (
                    <div className="absolute inset-0 z-[2] flex items-center justify-center bg-black/25 group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200">
                      <div className="w-12 h-12 rounded-full bg-white/95 text-[#0F2A56] shadow-lg flex items-center justify-center">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  {/* Top Badges */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 z-[3] flex items-center justify-between gap-1.5 group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200">
                    <div className="flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase flex items-center gap-1 shadow-xs ${
                          isVideo
                            ? 'bg-slate-900/90 text-white'
                            : item.tipeMedia === 'BUKU_PDF'
                            ? 'bg-blue-600 text-white'
                            : 'bg-teal-600 text-white'
                        }`}
                      >
                        {isVideo ? (
                          <Video className="w-3 h-3" />
                        ) : item.tipeMedia === 'BUKU_PDF' ? (
                          <BookOpen className="w-3 h-3" />
                        ) : mediaInfo.kind === 'html_app' ? (
                          <FileCode className="w-3 h-3" />
                        ) : (
                          <Link2 className="w-3 h-3" />
                        )}
                        <span>
                          {isVideo
                            ? 'Video'
                            : item.tipeMedia === 'BUKU_PDF'
                            ? 'Buku / PDF'
                            : mediaInfo.kind === 'html_app'
                            ? 'HTML'
                            : 'Tautan'}
                        </span>
                      </span>
                      {cardAspectLabel && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[9px] font-bold">
                          {cardAspectLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {item.featured && (
                        <span className="p-1 rounded-md bg-amber-400 text-amber-950 shadow-xs" title="Karya Unggulan">
                          <Star className="w-3 h-3 fill-current" />
                        </span>
                      )}
                      {(isAdmin || (currentUser?.id && item.createdByUserId === currentUser.id)) &&
                        item.status === 'MENUNGGU' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black shadow-xs">
                            Menunggu
                          </span>
                        )}
                    </div>
                  </div>

                  {/* Quick Hover / Focus Information Overlay */}
                  <div className="absolute inset-0 z-[4] p-3 flex flex-col justify-between bg-slate-950/88 text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 pointer-events-none">
                    <div className="space-y-1.5 overflow-hidden">
                      <div className="flex items-center justify-between gap-1.5 text-[9px] font-bold text-sky-200">
                        <span className="truncate uppercase tracking-wide">
                          {roleMeta.label} • {item.kategori}
                        </span>
                        {item.tahun && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-white/15 text-white">
                            {item.tahun}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-extrabold leading-snug line-clamp-2 text-white">
                        {item.judul}
                      </p>
                      <div className="space-y-0.5 text-[10px] text-slate-200 leading-tight">
                        <p className="truncate">
                          <span className="text-slate-400">Pembuat:</span> {item.penulis}
                        </p>
                        {item.namaPembimbing && (
                          <p className="truncate">
                            <span className="text-slate-400">Pembimbing:</span>{' '}
                            {formatPembimbingDisplay(item.namaPembimbing)}
                          </p>
                        )}
                        {detailLineSummary && (
                          <p className="truncate">
                            <span className="text-slate-400">Asal/Mapel:</span> {detailLineSummary}
                          </p>
                        )}
                      </div>
                      {item.deskripsi && (
                        <p className="text-[10px] text-slate-300 line-clamp-2 leading-relaxed pt-0.5 border-t border-white/15">
                          {item.deskripsi}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[9px] font-semibold text-sky-200 border-t border-white/15">
                      <span className="truncate">
                        {canDownloadAndViewSource
                          ? mediaInfo.providerLabel
                          : isVideo
                          ? 'Video Digital'
                          : item.tipeMedia === 'BUKU_PDF'
                          ? 'Buku / PDF Digital'
                          : mediaInfo.kind === 'html_app'
                          ? 'HTML Interaktif'
                          : 'Media Digital'}
                        {infoDimLabel ? ` • ${infoDimLabel}` : ''}
                      </span>
                      <span className="shrink-0 text-white font-bold">
                        {isVideo ? 'Klik untuk tonton' : 'Klik untuk buka'}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Card Body */}
                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded shrink-0 ${roleMeta.badgeClass}`}
                          title={`Peran: ${roleMeta.label}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500 truncate" title={item.kategori}>
                          {item.kategori}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInfoItem(item)}
                        title="Lihat informasi lengkap karya"
                        aria-label={`Lihat informasi lengkap ${item.judul}`}
                        className="p-1 rounded-md text-slate-400 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Clickable text block -> opens full Detail Informasi Karya modal */}
                    <button
                      type="button"
                      onClick={() => setInfoItem(item)}
                      title="Klik untuk melihat informasi lengkap karya"
                      className="w-full text-left space-y-1 cursor-pointer group/info focus:outline-none rounded-lg"
                    >
                      <h3
                        className="font-extrabold text-sm text-slate-900 leading-snug line-clamp-2 group-hover/info:text-blue-700 transition-colors"
                        title={item.judul}
                      >
                        {item.judul}
                      </h3>
                      <div
                        className="text-[11px] text-slate-600 flex items-center gap-1 truncate"
                        title={`${item.penulis}${detailLineSummary ? ` (${detailLineSummary})` : ''}`}
                      >
                        {roleMeta.icon === 'guru' ? (
                          <GraduationCap className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        ) : roleMeta.icon === 'ppl' ? (
                          <Briefcase className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        ) : roleMeta.icon === 'lainnya' ? (
                          <UserCircle2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                        ) : (
                          <Users className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        )}
                        <span className="font-semibold truncate">{item.penulis}</span>
                        {detailLineSummary && (
                          <span className="text-slate-400 truncate">({detailLineSummary})</span>
                        )}
                      </div>
                      {item.namaPembimbing && (
                        <div
                          className="text-[11px] text-slate-500 flex items-center gap-1 truncate"
                          title={`Pembimbing: ${formatPembimbingDisplay(item.namaPembimbing)}`}
                        >
                          <UserCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span className="truncate">
                            <span className="font-semibold text-slate-600">Pembimbing:</span>{' '}
                            {formatPembimbingDisplay(item.namaPembimbing)}
                          </span>
                        </div>
                      )}
                      {item.deskripsi && (
                        <p
                          className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed pt-0.5"
                          title={item.deskripsi}
                        >
                          {item.deskripsi}
                        </p>
                      )}
                    </button>
                  </div>

                  {/* Footer Actions */}
                  <div className="mt-auto pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isVideo ? (
                        <Play className="w-3 h-3 fill-current shrink-0" />
                      ) : (
                        <Eye className="w-3 h-3 shrink-0" />
                      )}
                      <span>{isVideo ? 'Tonton Video' : 'Baca / Buka'}</span>
                    </button>

                    {isAdmin ? (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          disabled={isSaving}
                          title={item.status === 'TERBIT' ? 'Sembunyikan' : 'Terbitkan'}
                          className={`p-1 rounded-lg cursor-pointer transition-colors ${
                            item.status === 'TERBIT'
                              ? 'text-emerald-600 hover:bg-emerald-50'
                              : 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                          }`}
                        >
                          {item.status === 'TERBIT' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(item)}
                          disabled={isSaving}
                          title={item.featured ? 'Hapus Unggulan' : 'Tandai Unggulan'}
                          className={`p-1 rounded-lg cursor-pointer transition-colors ${
                            item.featured
                              ? 'text-amber-500 bg-amber-50'
                              : 'text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${item.featured ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit Karya"
                          className="p-1 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          title="Hapus Karya"
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                          {item.tahun || ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEWER / THEATER MODAL (Fullsize Web by default for uploaded HTML karya) */}
      {activeItem && activeMedia && (() => {
        const isHtmlFull = activeMedia.kind === 'html_app' && isHtmlFullscreen;
        if (isHtmlFull) {
          return (
            <div className="fixed inset-0 z-[90] w-screen h-[100dvh] bg-white flex flex-col overflow-hidden pb-safe">
              {/* Slim Fullsize Web Header Bar */}
              <div className="pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] bg-slate-900 text-white border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-black uppercase shrink-0">
                    <FileCode className="w-3 h-3" />
                    <span>HTML</span>
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold truncate">{activeItem.judul}</h3>
                  <span className="hidden md:inline text-[11px] text-slate-400 truncate">
                    • {activeItem.penulis}
                  </span>
                  {!canDownloadAndViewSource && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold shrink-0">
                      <Lock className="w-2.5 h-2.5" />
                      <span>Lihat Saja</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsHtmlFullscreen(false)}
                    title="Tampilkan dalam jendela modal beserta info & deskripsi"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Mode Jendela</span>
                  </button>
                  {canDownloadAndViewSource && (
                    <a
                      href={activeMedia.directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Tab Baru</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveItem(null)}
                    aria-label="Tutup tampilan web penuh"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Tutup</span>
                  </button>
                </div>
              </div>

              {/* Full-Viewport Sandboxed HTML Runner */}
              <div
                className="flex-1 w-full h-full min-h-0 bg-white overflow-hidden"
                onContextMenu={(e) => {
                  if (!canDownloadAndViewSource) e.preventDefault();
                }}
              >
                <iframe
                  src={activeMedia.embedUrl}
                  title={activeItem.judul}
                  sandbox="allow-scripts allow-forms allow-popups"
                  referrerPolicy="no-referrer"
                  className="block w-full h-full border-0 bg-white"
                  allowFullScreen
                />
              </div>
            </div>
          );
        }

        return (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="bg-white w-full max-w-5xl max-h-[94dvh] rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
              <div className="min-w-0 space-y-1">
                {(() => {
                  const roleMeta = getCreatorRoleDisplay(activeItem);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className={`px-2 py-0.5 rounded uppercase ${roleMeta.badgeClass}`}>
                        Karya {roleMeta.label}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                        {activeItem.kategori}
                      </span>
                      <span className="text-slate-500">
                        •{' '}
                        {canDownloadAndViewSource
                          ? activeMedia.providerLabel
                          : isVideoActive
                          ? 'Video Digital'
                          : activeItem.tipeMedia === 'BUKU_PDF'
                          ? 'Buku / PDF Digital'
                          : activeMedia.kind === 'html_app'
                          ? 'HTML Interaktif'
                          : 'Media Digital'}
                      </span>
                      {!canDownloadAndViewSource && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Lihat Saja</span>
                        </span>
                      )}
                    </div>
                  );
                })()}
                <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                  {activeItem.judul}
                </h3>
                <p className="text-xs text-slate-600">
                  Oleh <strong>{activeItem.penulis}</strong>
                  {activeItem.namaPembimbing ? (
                    <>
                      {' '}• Pembimbing:{' '}
                      <strong>{formatPembimbingDisplay(activeItem.namaPembimbing)}</strong>
                    </>
                  ) : null}
                  {activeItem.kelasAtauMapel ? ` • ${activeItem.kelasAtauMapel}` : ''}
                  {activeItem.tahun ? ` • ${activeItem.tahun}` : ''}
                </p>
                {(activeItem.kelas ||
                  activeItem.mataPelajaran ||
                  activeItem.instansi ||
                  (activeItem.videoWidth && activeItem.videoHeight)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-semibold text-slate-600">
                    {activeItem.kelas && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                        Kelas: {activeItem.kelas}
                      </span>
                    )}
                    {activeItem.mataPelajaran && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800">
                        Mapel: {activeItem.mataPelajaran}
                      </span>
                    )}
                    {activeItem.instansi && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700">
                        {activeItem.instansi}
                      </span>
                    )}
                    {activeItem.videoWidth && activeItem.videoHeight && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800">
                        {activeItem.videoWidth}×{activeItem.videoHeight} px
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeMedia.kind === 'html_app' && (
                  <button
                    type="button"
                    onClick={() => setIsHtmlFullscreen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Layar Penuh</span>
                  </button>
                )}
                {canDownloadAndViewSource ? (
                  <a
                    href={activeMedia.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    {activeItem.tipeMedia === 'BUKU_PDF' ? (
                      <Download className="w-3.5 h-3.5" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {activeItem.tipeMedia === 'BUKU_PDF' ? 'Unduh / Buka' : 'Buka Tab Baru'}
                    </span>
                  </a>
                ) : (
                  <span
                    className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-200/80 text-slate-600 text-[11px] font-bold"
                    title="Tautan sumber asli dan unduhan dibatasi hanya untuk Admin atau user yang diizinkan."
                  >
                    <Lock className="w-3 h-3" />
                    <span>Unduh &amp; Link Dibatasi</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer"
                  aria-label="Tutup tampilan karya"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Viewer Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-100">
              {activeMedia.kind === 'invalid' ? (
                <div className="p-8 bg-white rounded-2xl text-center text-rose-700 text-sm font-semibold">
                  {activeMedia.error || 'Tautan karya tidak dapat ditampilkan.'}
                </div>
              ) : isVideoActive ? (
                <div className="space-y-2.5">
                  {/* Live Video Dimension / Aspect Switcher */}
                  {activeMedia.kind !== 'video_file' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs">
                      <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                        <Maximize2 className="w-3.5 h-3.5 text-blue-700" />
                        Rasio Tampilan Video:
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {(['auto', '16/9', '9/16', '4/3', '1/1', '21/9'] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setViewerAspectOverride(r)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              viewerAspectOverride === r
                                ? 'bg-[#0F2A56] text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {r === 'auto' ? 'Auto' : r.replace('/', ':')}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeMedia.kind === 'video_file' ? (
                    <div
                      className="w-full rounded-2xl overflow-hidden bg-black shadow-lg flex items-center justify-center"
                      onContextMenu={(e) => {
                        if (!canDownloadAndViewSource) e.preventDefault();
                      }}
                    >
                      <video
                        src={activeMedia.directUrl}
                        controls
                        controlsList={canDownloadAndViewSource ? undefined : 'nodownload noplaybackrate'}
                        disablePictureInPicture={!canDownloadAndViewSource}
                        playsInline
                        preload="metadata"
                        poster={activeItem.coverUrl || undefined}
                        className="block max-w-full max-h-[74vh] w-auto h-auto mx-auto"
                      />
                    </div>
                  ) : (
                    <div
                      className="w-full flex items-center justify-center"
                      onContextMenu={(e) => {
                        if (!canDownloadAndViewSource) e.preventDefault();
                      }}
                    >
                      <div
                        className="relative rounded-2xl overflow-hidden bg-black shadow-lg w-full"
                        style={{
                          aspectRatio: effectiveViewerAspect,
                          maxHeight: '74vh',
                          maxWidth:
                            effectiveViewerRatioNumber < 1
                              ? `calc(74vh * ${effectiveViewerRatioNumber})`
                              : '100%',
                        }}
                      >
                        <iframe
                          src={activeMedia.embedUrl}
                          title={activeItem.judul}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                        {!canDownloadAndViewSource && activeMedia.kind === 'gdrive' && (
                          <div
                            title="Tautan sumber asli dan unduhan dibatasi oleh Admin"
                            className="absolute top-0 right-0 w-16 h-14 z-10 bg-slate-900/10 cursor-not-allowed"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeMedia.kind === 'pdf' && canDownloadAndViewSource && (
                    <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs">
                      <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        Mode Pembaca Dokumen:
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPdfViewerMode('gview')}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            pdfViewerMode === 'gview'
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Google Viewer
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfViewerMode('native')}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            pdfViewerMode === 'native'
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          PDF Langsung
                        </button>
                      </div>
                    </div>
                  )}
                  <div
                    className={`relative w-full ${
                      activeMedia.kind === 'html_app'
                        ? 'h-[72vh] min-h-[420px]'
                        : 'h-[65vh] min-h-[380px]'
                    } rounded-2xl overflow-hidden bg-white border border-slate-300 shadow-sm`}
                    onContextMenu={(e) => {
                      if (!canDownloadAndViewSource) e.preventDefault();
                    }}
                  >
                    {activeMedia.kind === 'html_app' ? (
                      <iframe
                        src={activeMedia.embedUrl}
                        title={activeItem.judul}
                        sandbox="allow-scripts allow-forms allow-popups"
                        referrerPolicy="no-referrer"
                        className="w-full h-full border-0 bg-white"
                        allowFullScreen
                      />
                    ) : (
                      <iframe
                        src={
                          canDownloadAndViewSource &&
                          activeMedia.kind === 'pdf' &&
                          pdfViewerMode === 'native'
                            ? activeMedia.directUrl
                            : activeMedia.embedUrl
                        }
                        title={activeItem.judul}
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    )}
                    {/* Cover pop-out / open-original corner for restricted users on Drive & Docs Viewer */}
                    {!canDownloadAndViewSource &&
                      (activeMedia.kind === 'pdf' || activeMedia.kind === 'gdrive') && (
                        <div
                          title="Tautan sumber asli dan unduhan dibatasi oleh Admin"
                          className="absolute top-0 right-0 w-16 h-14 z-10 bg-slate-100/80 backdrop-blur-[1px] border-l border-b border-slate-200 flex items-center justify-center text-slate-400 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                      )}
                  </div>
                </div>
              )}

              {activeItem.deskripsi && (
                <div className="bg-white rounded-2xl p-4 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <div className="font-black text-slate-900 mb-1">Deskripsi Karya</div>
                  <p className="whitespace-pre-line">{activeItem.deskripsi}</p>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* DETAIL INFORMASI KARYA MODAL (CLICK TO INSPECT) */}
      {infoItem && (() => {
        const mediaMeta = resolveKaryaMedia(infoItem.mediaUrl, infoItem.tipeMedia);
        const roleMeta = getCreatorRoleDisplay(infoItem);
        const isVid = infoItem.tipeMedia === 'VIDEO_EMBED' || mediaMeta.kind === 'video_file';
        const infoRatioNum =
          parseRatioNumber(infoItem.aspectRatio) ??
          (infoItem.videoWidth && infoItem.videoHeight
            ? infoItem.videoWidth / infoItem.videoHeight
            : null) ??
          parseRatioNumber(mediaMeta.detectedAspectRatio);
        const isVert = Boolean(
          isVid && ((infoRatioNum !== null && infoRatioNum < 0.95) || mediaMeta.isVertical)
        );
        const dimSummary =
          infoItem.videoWidth && infoItem.videoHeight
            ? `${infoItem.videoWidth} × ${infoItem.videoHeight} px${
                infoItem.aspectRatio && infoItem.aspectRatio !== 'auto'
                  ? ` (${infoItem.aspectRatio.replace('/', ':')})`
                  : ''
              }`
            : infoItem.aspectRatio && infoItem.aspectRatio !== 'auto'
            ? infoItem.aspectRatio.replace('/', ':')
            : mediaMeta.detectedAspectRatio
            ? mediaMeta.detectedAspectRatio.replace('/', ':')
            : '';

        return (
          <div
            className="fixed inset-0 z-[92] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            onClick={() => setInfoItem(null)}
          >
            <div
              className="bg-white w-full max-w-2xl max-h-[92dvh] rounded-3xl shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Preview Cover Header */}
              <div
                className={`relative w-full overflow-hidden shrink-0 ${
                  isVid ? 'aspect-video max-h-64 bg-slate-950' : 'aspect-[16/9] max-h-56 bg-slate-100'
                }`}
              >
                <KaryaAutoCover item={infoItem} mediaInfo={mediaMeta} isVerticalVideo={isVert} />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent z-[2]" />

                <button
                  type="button"
                  onClick={() => setInfoItem(null)}
                  className="absolute top-3 right-3 z-[4] p-2 rounded-full bg-black/55 hover:bg-black/80 text-white cursor-pointer transition-colors"
                  aria-label="Tutup informasi karya"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="absolute top-3 left-3 z-[3] flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase flex items-center gap-1 shadow-xs ${
                      isVid
                        ? 'bg-slate-900 text-white'
                        : infoItem.tipeMedia === 'BUKU_PDF'
                        ? 'bg-blue-600 text-white'
                        : 'bg-teal-600 text-white'
                    }`}
                  >
                    {isVid ? (
                      <Video className="w-3 h-3" />
                    ) : infoItem.tipeMedia === 'BUKU_PDF' ? (
                      <BookOpen className="w-3 h-3" />
                    ) : (
                      <Link2 className="w-3 h-3" />
                    )}
                    <span>
                      {isVid ? 'Video' : infoItem.tipeMedia === 'BUKU_PDF' ? 'Buku / PDF' : 'Tautan'}
                    </span>
                  </span>
                  {infoItem.featured && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center gap-1 shadow-xs">
                      <Star className="w-3 h-3 fill-current" />
                      Unggulan
                    </span>
                  )}
                  {isAdmin && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shadow-xs ${
                        infoItem.status === 'TERBIT'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-500 text-white'
                      }`}
                    >
                      {infoItem.status === 'TERBIT' ? 'Terbit' : 'Menunggu Tinjauan'}
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4 z-[3] text-white space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className={`px-2 py-0.5 rounded ${roleMeta.badgeClass}`}>
                      Karya {roleMeta.label}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/20 text-white">
                      {infoItem.kategori}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black leading-snug drop-shadow-sm">
                    {infoItem.judul}
                  </h3>
                </div>
              </div>

              {/* Detail Metadata Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                      <Users className="w-3 h-3 text-emerald-600" />
                      Penulis / Pembuat ({roleMeta.label})
                    </div>
                    <div className="font-bold text-slate-900">{infoItem.penulis}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-sky-600 flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      Nama Pembimbing
                    </div>
                    <div className="font-bold text-slate-900">
                      {formatPembimbingDisplay(infoItem.namaPembimbing) || (
                        <span className="text-slate-400 font-medium italic">Belum dicantumkan</span>
                      )}
                    </div>
                  </div>

                  {infoItem.kelas && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <GraduationCap className="w-3 h-3 text-indigo-500" />
                        Kelas
                      </div>
                      <div className="font-bold text-slate-900">{infoItem.kelas}</div>
                    </div>
                  )}

                  {infoItem.mataPelajaran && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <BookMarked className="w-3 h-3 text-blue-600" />
                        Mata Pelajaran
                      </div>
                      <div className="font-bold text-slate-900">{infoItem.mataPelajaran}</div>
                    </div>
                  )}

                  {infoItem.instansi && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-amber-600" />
                        Instansi / Asal
                      </div>
                      <div className="font-bold text-slate-900">{infoItem.instansi}</div>
                    </div>
                  )}

                  {!infoItem.kelas &&
                    !infoItem.mataPelajaran &&
                    !infoItem.instansi &&
                    infoItem.kelasAtauMapel && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Kelas / Mapel / Instansi
                        </div>
                        <div className="font-bold text-slate-900">{infoItem.kelasAtauMapel}</div>
                      </div>
                    )}

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      {canDownloadAndViewSource ? 'Tahun & Sumber Media' : 'Tahun & Jenis Media'}
                    </div>
                    <div className="font-bold text-slate-900">
                      {infoItem.tahun || '—'} •{' '}
                      {canDownloadAndViewSource
                        ? mediaMeta.providerLabel
                        : isVid
                        ? 'Video Digital'
                        : infoItem.tipeMedia === 'BUKU_PDF'
                        ? 'Buku / PDF Digital'
                        : mediaMeta.kind === 'html_app'
                        ? 'HTML Interaktif'
                        : 'Media Digital'}
                      {dimSummary ? ` • ${dimSummary}` : ''}
                    </div>
                  </div>
                </div>

                {!canDownloadAndViewSource && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Akses link sumber asli dan unduhan dibatasi hanya untuk Admin atau user yang diizinkan oleh Admin.
                    </span>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                  <div className="font-black text-slate-900 text-xs">Deskripsi / Sinopsis Lengkap</div>
                  {infoItem.deskripsi ? (
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                      {infoItem.deskripsi}
                    </p>
                  ) : (
                    <p className="text-slate-400 italic">Belum ada deskripsi untuk karya ini.</p>
                  )}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = infoItem;
                      setInfoItem(null);
                      handleOpenItem(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2A56] hover:bg-blue-800 text-white text-xs font-black shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    {isVid ? <Play className="w-3.5 h-3.5 fill-current" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{isVid ? 'Tonton Video' : 'Baca / Buka Karya'}</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = infoItem;
                        setInfoItem(null);
                        openEditModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Karya</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setInfoItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ADD / EDIT KARYA MODAL (ADMIN & PERMITTED USERS FOR CREATE) */}
      {(editingId ? isAdmin : canSubmit) && showFormModal && (
        <div className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white w-full max-w-2xl max-h-[92dvh] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingId ? 'Edit Karya Siswa / Guru' : 'Tambah Karya Siswa / Guru'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mendukung buku bacaan (PDF, Google Drive, Flipbook) maupun video (YouTube, Shorts, Vimeo, TikTok, Drive, MP4).
                </p>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                aria-label="Tutup"
                title="Tutup"
                className="p-2 rounded-xl hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Media Type Selector */}
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">Jenis Media Karya *</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'BUKU_PDF',
                        label: 'Buku / PDF',
                        icon: BookOpen,
                        activeClass:
                          'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-600/25',
                        idleClass:
                          'bg-slate-50 border-slate-200 text-slate-600 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700',
                      },
                      {
                        id: 'VIDEO_EMBED',
                        label: 'Embed Video',
                        icon: Video,
                        activeClass:
                          'bg-rose-700 border-rose-700 text-white shadow-md shadow-rose-700/25',
                        idleClass:
                          'bg-slate-50 border-slate-200 text-slate-600 hover:bg-rose-50 hover:border-rose-400 hover:text-rose-700',
                      },
                      {
                        id: 'TAUTAN_KARYA',
                        label: 'Tautan / Flipbook',
                        icon: Link2,
                        activeClass:
                          'bg-teal-600 border-teal-600 text-white shadow-md shadow-teal-600/25',
                        idleClass:
                          'bg-slate-50 border-slate-200 text-slate-600 hover:bg-teal-50 hover:border-teal-400 hover:text-teal-700',
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = formTipeMedia === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormTipeMedia(opt.id)}
                        className={`p-3 rounded-xl border font-bold flex flex-col items-center gap-1.5 transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                          active ? opt.activeClass : opt.idleClass
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Karya *</label>
                <input
                  type="text"
                  required
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  placeholder="Contoh: Antologi Puisi Senja / Video Praktikum Kimia Asam Basa"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nama Penulis / Pembuat *</label>
                  <input
                    type="text"
                    required
                    value={formPenulis}
                    onChange={(e) => setFormPenulis(e.target.value)}
                    placeholder="Nama lengkap pembuat karya..."
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Peran Pembuat *</label>
                  <select
                    value={formPeran}
                    onChange={(e) => setFormPeran(e.target.value as KaryaCreatorRole)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800"
                  >
                    <option value="SISWA">Siswa</option>
                    <option value="GURU">Guru</option>
                    <option value="PPL_MAGANG">PPL / Magang</option>
                    <option value="LAINNYA">Lainnya (ketik sendiri)</option>
                  </select>
                </div>
              </div>

              {formPeran === 'LAINNYA' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ketik Peran Pembuat Sendiri *</label>
                  <input
                    type="text"
                    required
                    value={formPeranCustom}
                    onChange={(e) => setFormPeranCustom(e.target.value)}
                    placeholder="Contoh: Tendik, Alumni, Mahasiswa KKN, Komite Sekolah..."
                    className="w-full px-3.5 py-2 bg-white border border-blue-500 rounded-xl text-slate-900 focus:outline-blue-600"
                  />
                </div>
              )}

              {/* Multi-Select: Kelas & Nama Pembimbing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MultiSelectChipField
                  label={
                    <>
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Kelas (bisa pilih lebih dari satu)</span>
                    </>
                  }
                  options={kelasOptions}
                  values={formKelasList}
                  onChange={setFormKelasList}
                  placeholder="Cari / pilih kelas atau ketik sendiri..."
                  chipClassName="bg-emerald-50 border-emerald-200 text-emerald-800"
                  helperText="Bisa centang beberapa kelas atau ketik manual lalu tekan Enter."
                />

                <MultiSelectChipField
                  label={
                    <>
                      <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                      <span>Nama Pembimbing (bisa multi pilih)</span>
                    </>
                  }
                  options={pembimbingSuggestions}
                  values={formPembimbingList}
                  onChange={setFormPembimbingList}
                  placeholder="Pilih dari daftar guru atau ketik nama..."
                  chipClassName="bg-sky-50 border-sky-200 text-sky-800"
                  helperText="Bisa centang beberapa guru pembimbing atau ketik nama lain lalu tekan Enter."
                />
              </div>

              {/* Separated: Mata Pelajaran and Instansi / Asal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mata Pelajaran</label>
                  <select
                    value={formMapel}
                    onChange={(e) => setFormMapel(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    <option value="">— Tidak diisi —</option>
                    {MATA_PELAJARAN_OPTIONS.map((mp) => (
                      <option key={mp} value={mp}>
                        {mp}
                      </option>
                    ))}
                    <option value={PILIHAN_LAINNYA}>Lainnya (ketik sendiri)</option>
                  </select>
                  {formMapel === PILIHAN_LAINNYA && (
                    <input
                      type="text"
                      value={formMapelCustom}
                      onChange={(e) => setFormMapelCustom(e.target.value)}
                      placeholder="Ketik nama mata pelajaran..."
                      className="mt-1.5 w-full px-3 py-2 bg-white border border-blue-500 rounded-xl text-slate-900 focus:outline-blue-600"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Instansi / Asal</label>
                  <select
                    value={formInstansi}
                    onChange={(e) => setFormInstansi(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    <option value="">— Tidak diisi —</option>
                    {instansiOptions.map((ins) => (
                      <option key={ins} value={ins}>
                        {ins}
                      </option>
                    ))}
                    <option value={PILIHAN_LAINNYA}>Lainnya (ketik sendiri)</option>
                  </select>
                  {formInstansi === PILIHAN_LAINNYA && (
                    <input
                      type="text"
                      value={formInstansiCustom}
                      onChange={(e) => setFormInstansiCustom(e.target.value)}
                      placeholder="Contoh: Universitas / Lembaga..."
                      className="mt-1.5 w-full px-3 py-2 bg-white border border-blue-500 rounded-xl text-slate-900 focus:outline-blue-600"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori Karya</label>
                  <select
                    value={formKategori}
                    onChange={(e) => setFormKategori(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    {KARYA_KATEGORI_OPTIONS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                    <option value={KATEGORI_LAINNYA}>Lainnya (ketik sendiri)</option>
                  </select>
                  {formKategori === KATEGORI_LAINNYA && (
                    <input
                      type="text"
                      required
                      value={formKategoriCustom}
                      onChange={(e) => setFormKategoriCustom(e.target.value)}
                      placeholder="Contoh: Komik Edukasi, Jurnal Guru..."
                      className="mt-1.5 w-full px-3 py-2 bg-white border border-blue-500 rounded-xl text-slate-900 focus:outline-blue-600"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tahun</label>
                  <select
                    value={formTahun}
                    onChange={(e) => setFormTahun(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    {KARYA_TAHUN_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                    <option value={TAHUN_LAINNYA}>Lainnya (ketik sendiri)</option>
                  </select>
                  {formTahun === TAHUN_LAINNYA && (
                    <input
                      type="text"
                      required
                      value={formTahunCustom}
                      onChange={(e) => setFormTahunCustom(e.target.value)}
                      placeholder="Contoh: 2018 atau 2025/2026"
                      className="mt-1.5 w-full px-3 py-2 bg-white border border-blue-500 rounded-xl text-slate-900 focus:outline-blue-600"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                {formTipeMedia === 'TAUTAN_KARYA' && (
                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-dashed border-teal-300 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                          <FileCode className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-teal-950">
                            Unggah File HTML (index.html)
                          </div>
                          <div className="text-[10px] text-teal-800/80">
                            Opsional — unggah file .html/.htm mandiri (maks. 5 MB) untuk langsung dijalankan di sini.
                          </div>
                        </div>
                      </div>
                      <input
                        ref={htmlFileInputRef}
                        type="file"
                        accept=".html,.htm,text/html"
                        className="hidden"
                        onChange={(e) => handleUploadHtmlFile(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        disabled={isUploadingHtml}
                        onClick={() => htmlFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer transition-colors shrink-0"
                      >
                        {isUploadingHtml ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isUploadingHtml
                            ? 'Mengunggah...'
                            : htmlUploadedFileName
                            ? 'Ganti File HTML'
                            : 'Pilih index.html'}
                        </span>
                      </button>
                    </div>

                    {previewResolvedMedia?.kind === 'html_app' && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-teal-200 text-[11px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                          <span className="font-bold text-slate-800 truncate">
                            {htmlUploadedFileName ||
                              (formMediaUrl.trim().startsWith('/api/karya/gdrive-html/')
                                ? 'HTML Google Drive'
                                : 'File HTML tersimpan')}
                          </span>
                          {htmlUploadedSizeKb !== null && (
                            <span className="text-[10px] text-slate-500 shrink-0">
                              ({htmlUploadedSizeKb} KB)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {formMediaUrl.trim().startsWith('/api/karya/gdrive-html/') && (
                            <button
                              type="button"
                              onClick={() => {
                                const id = formMediaUrl.trim().replace('/api/karya/gdrive-html/', '');
                                setFormMediaUrl(`https://drive.google.com/file/d/${id}/view`);
                                setHtmlUploadedFileName('');
                                setHtmlUploadedSizeKb(null);
                                setHtmlUploadNotice(null);
                              }}
                              className="text-blue-700 hover:text-blue-800 font-bold text-[10px] cursor-pointer"
                            >
                              Preview Drive
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setFormMediaUrl('');
                              setHtmlUploadedFileName('');
                              setHtmlUploadedSizeKb(null);
                              setHtmlUploadNotice(null);
                            }}
                            className="text-rose-600 hover:text-rose-700 font-bold text-[10px] cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}

                    {htmlUploadNotice && (
                      <p
                        className={`text-[11px] font-semibold flex items-center gap-1.5 ${
                          htmlUploadNotice.type === 'success' ? 'text-teal-800' : 'text-rose-600'
                        }`}
                      >
                        {htmlUploadNotice.type === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{htmlUploadNotice.text}</span>
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {formTipeMedia === 'VIDEO_EMBED'
                      ? 'Link Video (.mp4 / YouTube / Shorts / Vimeo / TikTok / Drive) atau Kode <iframe> *'
                      : formTipeMedia === 'BUKU_PDF'
                      ? 'Link File PDF / Google Drive E-Book *'
                      : 'Atau Tempel Link Google Drive (.html) / Web / Canva / Flipbook / Embed <iframe> *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formMediaUrl}
                    onChange={(e) => {
                      setFormMediaUrl(e.target.value);
                      const v = e.target.value.trim();
                      if (!/^\/api\/karya\/(?:html|gdrive-html)\//.test(v)) {
                        setHtmlUploadedFileName('');
                        setHtmlUploadedSizeKb(null);
                      }
                    }}
                    placeholder={
                      formTipeMedia === 'VIDEO_EMBED'
                        ? 'https://www.youtube.com/watch?v=... atau /shorts/... atau https://.../video.mp4'
                        : formTipeMedia === 'TAUTAN_KARYA'
                        ? 'https://drive.google.com/file/d/... (HTML) atau https://heyzine.com/...'
                        : 'https://drive.google.com/file/d/... atau https://.../karya.pdf'
                    }
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px] text-slate-900 focus:bg-white focus:outline-blue-600"
                  />
                  {formTipeMedia === 'TAUTAN_KARYA' && previewResolvedMedia?.kind === 'gdrive' && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-[11px]">
                      <span className="text-teal-900 font-medium">
                        Jika file Google Drive ini berformat <strong>.html/.htm</strong> (akses publik), klik tombol di samping agar langsung dijalankan.
                      </span>
                      <button
                        type="button"
                        disabled={isCheckingGdriveHtml}
                        onClick={handleConvertGdriveToHtml}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer transition-colors shrink-0"
                      >
                        {isCheckingGdriveHtml ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>{isCheckingGdriveHtml ? 'Memeriksa...' : 'Jalankan sebagai HTML'}</span>
                      </button>
                    </div>
                  )}
                  {previewResolvedMedia && (
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        previewResolvedMedia.kind === 'invalid' ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {previewResolvedMedia.kind === 'invalid'
                        ? previewResolvedMedia.error
                        : `Terdeteksi: ${previewResolvedMedia.providerLabel}${
                            previewResolvedMedia.detectedAspectRatio
                              ? ` • rasio ${previewResolvedMedia.detectedAspectRatio.replace('/', ':')}`
                              : ''
                          }${
                            previewResolvedMedia.thumbnailUrl && !formCoverUrl
                              ? ' • thumbnail otomatis siap digunakan'
                              : ''
                          }`}
                    </p>
                  )}
                </div>
              </div>

              {/* Adaptive Video Ratio Selector (shown for video embeds or direct video links) */}
              {(formTipeMedia === 'VIDEO_EMBED' || previewResolvedMedia?.kind === 'video_file') && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-blue-700" />
                    <span>Ukuran / Rasio Dimensi Video</span>
                  </label>
                  <select
                    value={formAspectRatio}
                    onChange={(e) => setFormAspectRatio(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    {VIDEO_ASPECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {formVideoWidth && formVideoHeight && (
                    <p className="text-[10px] text-slate-500">
                      Dimensi asli terdeteksi: <strong>{formVideoWidth} × {formVideoHeight} px</strong>
                    </p>
                  )}
                </div>
              )}

              {/* Cover / Thumbnail + Auto-Capture from Page 1 / Video Frame */}
              <div className="space-y-2">
                <BookRequestCoverField
                  value={formCoverUrl}
                  onChange={setFormCoverUrl}
                  label="Cover / Thumbnail Karya (Opsional — unggah, tempel link, atau capture otomatis)"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoCaptureCover}
                    disabled={isCapturingCover || !formMediaUrl.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    {isCapturingCover ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isCapturingCover
                        ? 'Mengambil Cover Otomatis...'
                        : formTipeMedia === 'BUKU_PDF'
                        ? 'Ambil dari Halaman 1 PDF / Drive'
                        : formTipeMedia === 'VIDEO_EMBED'
                        ? 'Capture Thumbnail & Ukuran Video Otomatis'
                        : 'Ambil Cover / Preview Otomatis'}
                    </span>
                  </button>
                  <span className="text-[10px] text-slate-500">
                    Jika dikosongkan, sistem otomatis mencoba mengambil halaman awal / thumbnail saat diterbitkan.
                  </span>
                </div>
                {captureNotice && (
                  <p
                    className={`text-[11px] font-semibold px-3 py-2 rounded-xl border ${
                      captureNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : captureNotice.type === 'info'
                        ? 'bg-blue-50 border-blue-200 text-blue-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {captureNotice.text}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deskripsi / Sinopsis Singkat</label>
                <textarea
                  rows={3}
                  value={formDeskripsi}
                  onChange={(e) => setFormDeskripsi(e.target.value)}
                  placeholder="Ceritakan singkat isi buku, tujuan karya, atau ringkasan video..."
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-600 resize-none"
                />
              </div>

              {isAdminRole && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer font-bold text-amber-900">
                  <input
                    type="checkbox"
                    checked={formFeatured}
                    onChange={(e) => setFormFeatured(e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <Star className="w-4 h-4 text-amber-500" />
                  <span>Tampilkan sebagai Karya Unggulan (selalu berada di paling atas)</span>
                </label>
              )}

              {!isAdminRole && settings?.karyaAutoPublish !== true && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    Karya yang Anda kirim akan masuk status <strong>Menunggu Tinjauan Admin</strong> sebelum ditampilkan untuk anggota lain.
                  </span>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isSubmittingForm}
                  className="px-5 py-2.5 rounded-xl bg-[#0F2A56] hover:bg-blue-800 disabled:bg-slate-400 text-white font-black shadow-sm cursor-pointer"
                >
                  {isSaving || isSubmittingForm
                    ? 'Menyimpan...'
                    : editingId
                    ? 'Simpan Perubahan'
                    : isAdminRole || settings?.karyaAutoPublish === true
                    ? 'Terbitkan Karya'
                    : 'Kirim Karya untuk Tinjauan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL (ADMIN ONLY) */}
      {isAdmin && pendingDelete && (
        <div
          className="fixed inset-0 z-[96] bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-black text-slate-900">Hapus Karya?</h4>
              <p className="text-xs text-slate-600">
                Karya <strong>"{pendingDelete.judul}"</strong> akan dihapus dari galeri secara permanen.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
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
