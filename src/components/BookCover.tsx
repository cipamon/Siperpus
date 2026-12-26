import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Atom,
  FlaskConical,
  Dna,
  Calculator,
  Landmark,
  Globe,
  Feather,
  Compass,
  Cpu,
  Scale,
  Palette,
  Languages,
  HeartHandshake,
  Brain,
  Sparkles,
  Trophy,
  ScrollText,
  GraduationCap,
} from 'lucide-react';
import {
  extractGoogleDriveId,
  getGoogleDriveThumbnailUrl,
  getGoogleDriveAlternateThumbnailUrl,
  getPdfFirstPageCover,
} from '../services/pdfThumbnailService';
import { getCuratedNonDriveCover } from '../data/curatedBookCovers';

interface BookCoverProps {
  coverUrl?: string | null;
  isbn?: string;
  title: string;
  author?: string;
  category?: string;
  ddc?: string;
  publisher?: string;
  year?: string | number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  onClick?: () => void;
  forceDummy?: boolean;
  pdfUrl?: string | null;
  onAllImagesFailed?: () => void;
}

interface CoverVisualTheme {
  gradient: string;
  spineColor: string;
  accentText: string;
  borderAccent: string;
  badgeText: string;
  icon: React.FC<{ className?: string }>;
  patternStyle: 'grid' | 'dots' | 'waves' | 'diagonal' | 'classic' | 'orbits';
}

// Deterministic hash from book title so every distinct book title gets a tailored look
function hashTitle(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

// Generate rich subject/title-aware theme based on the book title, category, and DDC
export function getBookCoverTheme(
  title: string = '',
  category: string = '',
  ddc: string = ''
): CoverVisualTheme {
  const t = title.toLowerCase();
  const c = category.toLowerCase();
  const combined = `${t} ${c} ${ddc}`.toLowerCase();
  const titleHash = hashTitle(title || 'BUKU SMASA');

  // 1. FISIKA / ASTRONOMI / LISTRIK / MAGNET / ENERGI
  if (
    t.includes('fisika') ||
    t.includes('listrik') ||
    t.includes('magnet') ||
    t.includes('mekanika') ||
    t.includes('optik') ||
    t.includes('astronomi') ||
    t.includes('kuantum') ||
    ddc.startsWith('53')
  ) {
    return {
      gradient: 'from-blue-950 via-indigo-900 to-cyan-950',
      spineColor: 'from-cyan-950/90 to-blue-950/80',
      accentText: 'text-cyan-300',
      borderAccent: 'border-cyan-400/35',
      badgeText: 'SAINS FISIKA',
      icon: Atom,
      patternStyle: 'orbits',
    };
  }

  // 2. KIMIA / LABORATORIUM / SENYAWA / UNSUR
  if (
    t.includes('kimia') ||
    t.includes('molekul') ||
    t.includes('senyawa') ||
    t.includes('atom') ||
    t.includes('reaksi') ||
    t.includes('farmasi') ||
    ddc.startsWith('54')
  ) {
    return {
      gradient: 'from-teal-950 via-emerald-900 to-cyan-950',
      spineColor: 'from-teal-950/90 to-emerald-950/80',
      accentText: 'text-teal-300',
      borderAccent: 'border-teal-400/35',
      badgeText: 'KIMIA & SAINS',
      icon: FlaskConical,
      patternStyle: 'grid',
    };
  }

  // 3. BIOLOGI / ALAM / TANAMAN / HEWAN / LINGKUNGAN / KEDOKTERAN / BUDI DAYA
  if (
    t.includes('biologi') ||
    t.includes('budi daya') ||
    t.includes('budidaya') ||
    t.includes('tanaman') ||
    t.includes('bawang') ||
    t.includes('alam') ||
    t.includes('genetika') ||
    t.includes('ekologi') ||
    t.includes('kesehatan') ||
    t.includes('water') ||
    t.includes('air') ||
    ddc.startsWith('57') ||
    ddc.startsWith('58') ||
    ddc.startsWith('59') ||
    ddc.startsWith('61') ||
    ddc.startsWith('63')
  ) {
    return {
      gradient: 'from-emerald-950 via-green-900 to-teal-950',
      spineColor: 'from-emerald-950/90 to-green-950/80',
      accentText: 'text-emerald-300',
      borderAccent: 'border-emerald-400/35',
      badgeText: 'BIOLOGI & HAYATI',
      icon: Dna,
      patternStyle: 'waves',
    };
  }

  // 4. MATEMATIKA / STATISTIKA / ALJABAR / GEOMETRI / KALKULUS / SNBT / UTBK
  if (
    t.includes('matematika') ||
    t.includes('kalkulus') ||
    t.includes('aljabar') ||
    t.includes('geometri') ||
    t.includes('statistik') ||
    t.includes('snbt') ||
    t.includes('utbk') ||
    t.includes('olimpiade') ||
    t.includes('wangsit') ||
    ddc.startsWith('51')
  ) {
    return {
      gradient: 'from-indigo-950 via-blue-900 to-violet-950',
      spineColor: 'from-indigo-950/90 to-violet-950/80',
      accentText: 'text-indigo-200',
      borderAccent: 'border-indigo-400/35',
      badgeText: 'MATEMATIKA & PENALARAN',
      icon: Calculator,
      patternStyle: 'grid',
    };
  }

  // 5. SEJARAH / PERJUANGAN / BANGSA / INDONESIA / NUSANTARA / BUNG KARNO / ORDE
  if (
    t.includes('sejarah') ||
    t.includes('bangsa') ||
    t.includes('perjuangan') ||
    t.includes('yogyakarta') ||
    t.includes('indonesia') ||
    t.includes('supersemar') ||
    t.includes('supriyadi') ||
    t.includes('orde') ||
    t.includes('nusantara') ||
    t.includes('pahlawan') ||
    t.includes('kemerdekaan') ||
    ddc.startsWith('9')
  ) {
    return {
      gradient: 'from-amber-950 via-orange-950 to-stone-950',
      spineColor: 'from-stone-950/90 to-amber-950/80',
      accentText: 'text-amber-300',
      borderAccent: 'border-amber-400/40',
      badgeText: 'SEJARAH & KEBANGSAAN',
      icon: Landmark,
      patternStyle: 'classic',
    };
  }

  // 6. AGAMA / ISLAM / FIQIH / SHALAT / AL-QURAN / AKHLAK / HATI / ESQ
  if (
    t.includes('agama') ||
    t.includes('islam') ||
    t.includes('fiqih') ||
    t.includes('fikih') ||
    t.includes('shalat') ||
    t.includes('salat') ||
    t.includes('quran') ||
    t.includes('esq') ||
    t.includes('ihsan') ||
    t.includes('dakwah') ||
    t.includes('hikmah') ||
    combined.includes('agama') ||
    ddc.startsWith('2')
  ) {
    return {
      gradient: 'from-emerald-950 via-teal-950 to-slate-950',
      spineColor: 'from-emerald-950/90 to-slate-950/80',
      accentText: 'text-amber-300',
      borderAccent: 'border-amber-400/35',
      badgeText: 'RELIGI & SPIRITUAL',
      icon: HeartHandshake,
      patternStyle: 'classic',
    };
  }

  // 7. MISTERI / DETEKTIF / PEMBUNUH / KRIMINAL / AGATHA CHRISTIE
  if (
    t.includes('misteri') ||
    t.includes('detektif') ||
    t.includes('pembunuh') ||
    t.includes('kematian') ||
    t.includes('muslihat') ||
    t.includes('rahasia') ||
    t.includes('bayangan') ||
    t.includes('predator') ||
    t.includes('silence')
  ) {
    return {
      gradient: 'from-slate-950 via-zinc-900 to-rose-950',
      spineColor: 'from-black/90 to-zinc-950/80',
      accentText: 'text-rose-300',
      borderAccent: 'border-rose-500/35',
      badgeText: 'MISTERI & DETEKTIF',
      icon: Compass,
      patternStyle: 'diagonal',
    };
  }

  // 8. BAHASA / ENGLISH / GRAMMAR / TOEFL / SASTRA BAHASA / KAMUS
  if (
    t.includes('bahasa') ||
    t.includes('english') ||
    t.includes('grammar') ||
    t.includes('toefl') ||
    t.includes('kamus') ||
    t.includes('linguistik') ||
    t.includes('parama') ||
    ddc.startsWith('4')
  ) {
    return {
      gradient: 'from-sky-950 via-blue-900 to-indigo-950',
      spineColor: 'from-sky-950/90 to-blue-950/80',
      accentText: 'text-sky-300',
      borderAccent: 'border-sky-400/35',
      badgeText: 'BAHASA & LINGUISTIK',
      icon: Languages,
      patternStyle: 'dots',
    };
  }

  // 9. SOSIOLOGI / EKONOMI / HUKUM / POLITIK / KEPEMIMPINAN / POWER / TEAM
  if (
    t.includes('sosiologi') ||
    t.includes('sociology') ||
    t.includes('sosial') ||
    t.includes('ekonomi') ||
    t.includes('hukum') ||
    t.includes('politik') ||
    t.includes('power') ||
    t.includes('team') ||
    t.includes('beasiswa') ||
    t.includes('generasi') ||
    ddc.startsWith('3')
  ) {
    return {
      gradient: 'from-purple-950 via-indigo-950 to-slate-950',
      spineColor: 'from-purple-950/90 to-slate-950/80',
      accentText: 'text-purple-300',
      borderAccent: 'border-purple-400/35',
      badgeText: 'SOSIAL & HUMANIORA',
      icon: Scale,
      patternStyle: 'diagonal',
    };
  }

  // 10. PSIKOLOGI / FILSAFAT / MOTIVASI / BELAJAR / HATI NURANI
  if (
    t.includes('filsafat') ||
    t.includes('psikologi') ||
    t.includes('tunjukkan dirimu') ||
    t.includes('curhat') ||
    t.includes('nurani') ||
    t.includes('motivasi') ||
    t.includes('lecture') ||
    ddc.startsWith('1')
  ) {
    return {
      gradient: 'from-violet-950 via-fuchsia-950 to-slate-950',
      spineColor: 'from-violet-950/90 to-slate-950/80',
      accentText: 'text-fuchsia-300',
      borderAccent: 'border-fuchsia-400/35',
      badgeText: 'PSIKOLOGI & MOTIVASI',
      icon: Brain,
      patternStyle: 'orbits',
    };
  }

  // 11. SENI / OLAHRAGA / MUSIK / SINEMA / SEPEDA
  if (
    t.includes('seni') ||
    t.includes('sinema') ||
    t.includes('sepeda') ||
    t.includes('olahraga') ||
    t.includes('musik') ||
    t.includes('lukis') ||
    ddc.startsWith('7')
  ) {
    return {
      gradient: 'from-orange-950 via-red-900 to-amber-950',
      spineColor: 'from-orange-950/90 to-red-950/80',
      accentText: 'text-orange-300',
      borderAccent: 'border-orange-400/35',
      badgeText: 'SENI & OLAHRAGA',
      icon: Trophy,
      patternStyle: 'waves',
    };
  }

  // 12. TEKNOLOGI / KOMPUTER / INFORMATIKA / MAJALAH / KARYA UMUM
  if (
    t.includes('komputer') ||
    t.includes('teknologi') ||
    t.includes('informatika') ||
    t.includes('digital') ||
    t.includes('majalah') ||
    t.includes('karmuka') ||
    t.includes('ensiklopedi') ||
    ddc.startsWith('0') ||
    ddc.startsWith('6')
  ) {
    return {
      gradient: 'from-slate-950 via-blue-950 to-cyan-950',
      spineColor: 'from-slate-950/90 to-cyan-950/80',
      accentText: 'text-cyan-300',
      borderAccent: 'border-cyan-400/35',
      badgeText: 'ENSIKLOPEDIA & KARYA',
      icon: Cpu,
      patternStyle: 'grid',
    };
  }

  // 13. NOVEL / SASTRA / ROMAN / PUISI / FIKSI (With deterministic color palettes by title hash)
  const literaryPalettes: CoverVisualTheme[] = [
    {
      gradient: 'from-rose-950 via-red-900 to-stone-950',
      spineColor: 'from-rose-950/90 to-stone-950/80',
      accentText: 'text-rose-200',
      borderAccent: 'border-rose-400/35',
      badgeText: 'NOVEL & SASTRA',
      icon: Feather,
      patternStyle: 'classic',
    },
    {
      gradient: 'from-indigo-950 via-purple-900 to-slate-950',
      spineColor: 'from-indigo-950/90 to-slate-950/80',
      accentText: 'text-amber-300',
      borderAccent: 'border-amber-400/35',
      badgeText: 'KARYA SASTRA',
      icon: ScrollText,
      patternStyle: 'dots',
    },
    {
      gradient: 'from-teal-950 via-cyan-900 to-slate-950',
      spineColor: 'from-teal-950/90 to-slate-950/80',
      accentText: 'text-amber-200',
      borderAccent: 'border-teal-400/35',
      badgeText: 'FIKSI & LITERASI',
      icon: BookOpen,
      patternStyle: 'waves',
    },
    {
      gradient: 'from-amber-950 via-red-950 to-zinc-950',
      spineColor: 'from-amber-950/90 to-zinc-950/80',
      accentText: 'text-amber-300',
      borderAccent: 'border-amber-400/35',
      badgeText: 'ROMAN & KISAH',
      icon: Sparkles,
      patternStyle: 'classic',
    },
    {
      gradient: 'from-blue-950 via-slate-900 to-indigo-950',
      spineColor: 'from-blue-950/90 to-slate-950/80',
      accentText: 'text-sky-200',
      borderAccent: 'border-sky-400/35',
      badgeText: 'PUSTAKA PILIHAN',
      icon: GraduationCap,
      patternStyle: 'orbits',
    },
  ];

  return literaryPalettes[titleHash % literaryPalettes.length];
}

/**
 * Generates an SVG Data URL Book Cover customized to the book's exact title, author, category, and DDC.
 * Useful when saving or exporting a permanent dummy cover URL for a book.
 * Supports both object params and positional arguments.
 */
export function generateDummyCoverDataUrl(
  titleOrParams:
    | string
    | {
        title: string;
        author?: string;
        category?: string;
        ddc?: string;
        year?: number | string;
        publisher?: string;
      },
  authorParam?: string,
  categoryParam?: string,
  ddcParam?: string,
  yearParam?: number | string,
  publisherParam?: string
): string {
  let title = '';
  let author = 'Perpustakaan SMASA';
  let category = 'Koleksi Pustaka';
  let ddc = '000';
  let year: number | string = '';
  let publisher = 'SMA Negeri 1 Kudus';

  if (typeof titleOrParams === 'object' && titleOrParams !== null) {
    title = titleOrParams.title || '';
    author = titleOrParams.author || 'Perpustakaan SMASA';
    category = titleOrParams.category || 'Koleksi Pustaka';
    ddc = titleOrParams.ddc || '000';
    year = titleOrParams.year || '';
    publisher = titleOrParams.publisher || 'SMA Negeri 1 Kudus';
  } else {
    title = String(titleOrParams || '');
    author = authorParam || 'Perpustakaan SMASA';
    category = categoryParam || 'Koleksi Pustaka';
    ddc = ddcParam || '000';
    year = yearParam || '';
    publisher = publisherParam || 'SMA Negeri 1 Kudus';
  }

  const cleanTitle = (title || 'Judul Buku').replace(/[&<>'"]/g, '');
  const cleanAuthor = (author || 'Penulis SMASA').replace(/[&<>'"]/g, '');
  const cleanCat = (category || 'Koleksi Perpustakaan').replace(/[&<>'"]/g, '').toUpperCase();
  const cleanDdc = (ddc || '000').replace(/[&<>'"]/g, '');
  const cleanPublisher = (publisher || 'Perpustakaan SMA 1 Kudus').replace(/[&<>'"]/g, '');
  const cleanYear = String(year || '').replace(/[&<>'"]/g, '');

  // Split title into up to 4 lines of ~18 chars
  const words = cleanTitle.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= 18) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  const displayLines = lines.slice(0, 4);
  if (lines.length > 4) {
    displayLines[3] = displayLines[3].slice(0, 15) + '...';
  }

  const titleSvg = displayLines
    .map(
      (line, idx) =>
        `<text x="155" y="${175 + idx * 26}" text-anchor="middle" fill="#1c1917" font-family="Georgia, serif" font-weight="bold" font-size="19">${line}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
    <defs>
      <linearGradient id="paperGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FCFAF2" />
        <stop offset="50%" stop-color="#FAF6EC" />
        <stop offset="100%" stop-color="#F1EAD9" />
      </linearGradient>
      <linearGradient id="creaseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.18" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0.0" />
      </linearGradient>
    </defs>
    <!-- Paper background -->
    <rect width="300" height="420" rx="8" fill="url(#paperGrad)" stroke="#d6cfbe" stroke-width="1.5" />
    <!-- Binding crease -->
    <rect x="0" y="0" width="22" height="420" fill="url(#creaseGrad)" />
    <line x1="22" y1="0" x2="22" y2="420" stroke="#b8b09f" stroke-opacity="0.4" stroke-width="1" />
    <!-- Classic Double Frame Border -->
    <rect x="34" y="18" width="250" height="384" rx="4" fill="none" stroke="#292524" stroke-opacity="0.38" stroke-width="1.5" />
    <rect x="38" y="22" width="242" height="376" rx="2" fill="none" stroke="#292524" stroke-opacity="0.18" stroke-width="0.8" />
    <!-- Top Header -->
    <text x="155" y="44" text-anchor="middle" fill="#44403c" font-family="Georgia, serif" font-weight="bold" font-size="10" letter-spacing="1.5">PERPUSTAKAAN SMA NEGERI 1 KUDUS</text>
    <text x="155" y="58" text-anchor="middle" fill="#78716c" font-family="system-ui, sans-serif" font-weight="700" font-size="7.5" letter-spacing="2">HALAMAN PERTAMA BUKU</text>
    <line x1="55" y1="68" x2="255" y2="68" stroke="#78716c" stroke-opacity="0.25" />
    <!-- Classification -->
    <rect x="125" y="78" width="60" height="18" rx="3" fill="#e7e5e4" stroke="#d6d3d1" />
    <text x="155" y="91" text-anchor="middle" fill="#1c1917" font-family="monospace" font-weight="bold" font-size="9.5">DDC ${cleanDdc}</text>
    <!-- Title & Author -->
    ${titleSvg}
    <text x="155" y="${175 + displayLines.length * 26 + 12}" text-anchor="middle" fill="#78716c" font-family="Georgia, serif" font-size="12">— ❖ —</text>
    <text x="155" y="${175 + displayLines.length * 26 + 32}" text-anchor="middle" fill="#44403c" font-family="Georgia, serif" font-style="italic" font-weight="bold" font-size="12.5">Oleh: ${cleanAuthor.slice(0, 32)}</text>
    <text x="155" y="${175 + displayLines.length * 26 + 50}" text-anchor="middle" fill="#78716c" font-family="system-ui, sans-serif" font-weight="600" font-size="8.5" letter-spacing="1">${cleanCat.slice(0, 28)}</text>
    <!-- Footer: Publisher & Stamp -->
    <line x1="55" y1="360" x2="255" y2="360" stroke="#78716c" stroke-opacity="0.25" />
    <text x="155" y="374" text-anchor="middle" fill="#57534e" font-family="Georgia, serif" font-size="8.5">${cleanPublisher.slice(0, 32)}${cleanYear ? ' • ' + cleanYear : ''}</text>
    <!-- Red Library Stamp -->
    <g transform="translate(48, 381) rotate(-3)">
      <rect x="0" y="0" width="86" height="15" rx="2" fill="#fef2f2" stroke="#b91c1c" stroke-width="1" />
      <text x="43" y="11" text-anchor="middle" fill="#b91c1c" font-family="system-ui, sans-serif" font-weight="bold" font-size="6.5" letter-spacing="0.5">PERPUS SMASA</text>
    </g>
    <!-- Page 1 -->
    <text x="260" y="393" text-anchor="end" fill="#57534e" font-family="Georgia, serif" font-weight="bold" font-size="10">— 1 —</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Checks whether a coverUrl is a genuine authentic book cover image
 * (strictly excluding empty, generated SVG dummy covers, and unverified 43-byte blank Open Library links).
 */
export function hasRealBookCover(coverUrl?: string | null): boolean {
  if (!coverUrl || !coverUrl.trim()) return false;
  const trimmed = coverUrl.trim();
  if (trimmed.startsWith('data:image/svg+xml')) return false;
  if (trimmed.toLowerCase().includes('dummy')) return false;
  if (trimmed.toLowerCase().includes('placeholder')) return false;
  if (trimmed.includes('covers.openlibrary.org/b/isbn/') && !trimmed.includes('default=false')) return false;
  if (trimmed.includes('blank.gif')) return false;
  return true;
}

export function hasDisplayableBookCover(
  coverUrl?: string | null,
  title: string = '',
  isbn?: string
): boolean {
  if (hasRealBookCover(coverUrl)) return true;
  if (title && getCuratedNonDriveCover(title, isbn)) return true;
  return false;
}

export const BookCover: React.FC<BookCoverProps> = ({
  coverUrl,
  isbn,
  title,
  author = '',
  category = '',
  ddc = '',
  publisher = '',
  year = '',
  size = 'md',
  className = '',
  onClick,
  forceDummy = false,
  pdfUrl,
  onAllImagesFailed,
}) => {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [renderedPdfCover, setRenderedPdfCover] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const failedNotifiedRef = React.useRef<string | null>(null);

  // Clear previously rendered PDF Page-1 cover when the component receives a different book PDF
  useEffect(() => {
    setRenderedPdfCover(null);
  }, [pdfUrl]);

  // Observe visibility so heavy PDF cover extraction only triggers for cards near/in viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute candidate cover URLs in priority order:
  // 1. Direct explicit link or Google Drive direct endpoint
  // 2. Alternate Google Drive thumbnail endpoint
  // 3. Curated authentic non-drive covers (Kemdikbud SIBI CDN / Wikimedia)
  // 4. PDF first page cover (either from Google Drive or range-streamed PDF.js canvas)
  const candidateUrls = React.useMemo(() => {
    const list: string[] = [];
    const trimmed = (coverUrl || '').trim();

    // Check if trimmed is a real URL (not SVG data dummy or unverified blank OpenLibrary ISBN link)
    const isUnverifiedOpenLibIsbn =
      trimmed.includes('covers.openlibrary.org/b/isbn/') && !trimmed.includes('default=false');
    if (trimmed && !trimmed.startsWith('data:image/svg+xml') && !isUnverifiedOpenLibIsbn) {
      if (trimmed.startsWith('/api/sibi/')) {
        list.push(trimmed);
      } else {
        const driveId = extractGoogleDriveId(trimmed);
        if (driveId) {
          list.push(getGoogleDriveThumbnailUrl(driveId));
          list.push(getGoogleDriveAlternateThumbnailUrl(driveId));
        } else if (trimmed.includes('books.google.com/books/content')) {
        const cleanHttps = trimmed.replace(/^http:\/\//i, 'https://').replace(/&edge=curl/gi, '');
        if (/&zoom=1(\b|&|$)/i.test(cleanHttps)) {
          list.push(cleanHttps.replace(/&zoom=1/i, '&zoom=2'));
        }
        list.push(cleanHttps);
      } else if (trimmed.includes('upload.wikimedia.org/')) {
        list.push(trimmed);
        list.push(`/api/sibi/image-raw?url=${encodeURIComponent(trimmed)}`);
      } else if (
        trimmed.includes('static.sc.cloudapp.web.id/') ||
        trimmed.includes('static-sc.cloudapp.web.id/') ||
        trimmed.includes('static.buku.kemdikbud.go.id/') ||
        trimmed.includes('static.buku.kemendikdasmen.go.id/') ||
        trimmed.includes('files.cloudapp.web.id/')
      ) {
        list.push(`/api/sibi/image-raw?url=${encodeURIComponent(trimmed)}`);
        list.push(trimmed);
      } else {
        list.push(trimmed);
      }
      }
    }

    // Curated authentic textbook or literature cover by title / ISBN
    const curated = getCuratedNonDriveCover(title, isbn);
    if (curated && !list.includes(curated)) {
      list.push(curated);
    }

    // PDF / eBook file cover
    if (pdfUrl && pdfUrl.trim()) {
      const pdfTrimmed = pdfUrl.trim();
      const pdfDriveId = extractGoogleDriveId(pdfTrimmed);
      if (pdfDriveId) {
        const driveThumb = getGoogleDriveThumbnailUrl(pdfDriveId);
        if (!list.includes(driveThumb)) list.push(driveThumb);
        const driveAlt = getGoogleDriveAlternateThumbnailUrl(pdfDriveId);
        if (!list.includes(driveAlt)) list.push(driveAlt);
      }
    }

    // If dynamically rendered from PDF.js, prioritize it ahead of any fake SVG placeholder
    if (renderedPdfCover && !list.includes(renderedPdfCover)) {
      list.unshift(renderedPdfCover);
    }

    // If explicit cover was an SVG data URL and nothing else was found
    if (list.length === 0 && trimmed.startsWith('data:image/svg+xml')) {
      list.push(trimmed);
    }

    return list;
  }, [coverUrl, title, isbn, pdfUrl, renderedPdfCover]);

  const candidateKey = candidateUrls.join('|');

  // Reset candidate index & loaded state only when actual candidate URLs change
  useEffect(() => {
    setCandidateIndex(0);
    setImgLoaded(false);
    failedNotifiedRef.current = null;
  }, [candidateKey]);

  const activeCoverUrl = candidateUrls[candidateIndex] || '';
  const hasValidUrl = Boolean(!forceDummy && activeCoverUrl);
  const isSvgDataUrl = activeCoverUrl.startsWith('data:image/svg+xml');

  // Reject Google Books zoom=2 horizontal strip scans (e.g. 300x48) and the 300x391 "image not available" placeholder
  const isUnusableCoverImage = (url: string, width: number, height: number): boolean => {
    if (width <= 1 || height <= 1) return true;
    if (url.includes('books.google.com/books/content')) {
      const ratio = width / height;
      if (height < 90 || ratio > 1.35 || ratio < 0.35) return true;
      if (url.includes('zoom=2') && width === 300 && height === 391) return true;
    }
    return false;
  };

  // Ensure cached browser images are marked loaded immediately so they never stay hidden at opacity-0
  useEffect(() => {
    if (!hasValidUrl || isSvgDataUrl) return;
    const img = imgRef.current;
    if (img && img.complete) {
      if (!isUnusableCoverImage(activeCoverUrl, img.naturalWidth, img.naturalHeight)) {
        setImgLoaded(true);
      } else {
        setImgLoaded(false);
        if (candidateIndex < candidateUrls.length - 1) {
          setCandidateIndex((prev) => prev + 1);
        } else {
          setCandidateIndex(candidateUrls.length);
        }
      }
    }
  }, [activeCoverUrl, hasValidUrl, isSvgDataUrl, candidateIndex, candidateUrls.length]);

  // Dynamically load & render first page of PDF via HTTP Range streaming only when card enters viewport
  const willAttemptPdfRender = Boolean(
    pdfUrl && !pdfUrl.includes('drive.google.com') && !renderedPdfCover
  );

  useEffect(() => {
    let isMounted = true;
    const onlySvgLeft =
      candidateUrls.length > 0 &&
      candidateUrls.slice(candidateIndex).every((u) => u.startsWith('data:image/svg+xml'));
    const needsPdfFallback =
      candidateUrls.length === 0 || candidateIndex >= candidateUrls.length || onlySvgLeft;
    if (isNearViewport && willAttemptPdfRender && needsPdfFallback && pdfUrl) {
      getPdfFirstPageCover(pdfUrl).then((page1DataUrl) => {
        if (isMounted && page1DataUrl) {
          setRenderedPdfCover(page1DataUrl);
        } else if (isMounted && onAllImagesFailed && failedNotifiedRef.current !== candidateKey) {
          failedNotifiedRef.current = candidateKey;
          onAllImagesFailed();
        }
      });
    }
    return () => {
      isMounted = false;
    };
  }, [isNearViewport, pdfUrl, willAttemptPdfRender, candidateUrls.length, candidateIndex, candidateKey, onAllImagesFailed]);

  // Notify caller when all candidate image URLs fail (and no PDF extraction is pending)
  useEffect(() => {
    if (
      onAllImagesFailed &&
      !forceDummy &&
      !willAttemptPdfRender &&
      (candidateUrls.length === 0 || candidateIndex >= candidateUrls.length) &&
      failedNotifiedRef.current !== candidateKey
    ) {
      failedNotifiedRef.current = candidateKey;
      onAllImagesFailed();
    }
  }, [onAllImagesFailed, forceDummy, willAttemptPdfRender, candidateUrls.length, candidateIndex, candidateKey]);

  // Size dimensions map (standard 2:3 / 3:4 book ratio)
  const sizeClasses = {
    xs: 'w-8 h-12 text-[8px]',
    sm: 'w-12 h-17 text-[9px]',
    md: 'w-16 h-24 text-[10px]',
    lg: 'w-36 h-52 text-xs',
    xl: 'w-48 h-72 text-sm',
  };

  const handleImageError = () => {
    setImgLoaded(false);
    if (candidateIndex < candidateUrls.length - 1) {
      setCandidateIndex((prev) => prev + 1);
    } else {
      setCandidateIndex(candidateUrls.length);
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`relative select-none shrink-0 rounded-md overflow-hidden shadow-md border border-stone-300 bg-stone-100 group transition-transform ${
        onClick ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]' : ''
      } ${sizeClasses[size]} ${className}`}
    >
      {hasValidUrl ? (
        <div className="w-full h-full relative flex items-center justify-center bg-slate-900 overflow-hidden">
          {!imgLoaded && !isSvgDataUrl && (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 animate-pulse z-20" />
          )}
          {!isSvgDataUrl && imgLoaded && (
            <img
              src={activeCoverUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover blur-md scale-110 opacity-45 pointer-events-none"
            />
          )}
          <img
            ref={imgRef}
            src={activeCoverUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              if (
                !isSvgDataUrl &&
                isUnusableCoverImage(activeCoverUrl, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
              ) {
                handleImageError();
              } else {
                setImgLoaded(true);
              }
            }}
            onError={handleImageError}
            className={`relative z-10 w-full h-full ${
              isSvgDataUrl ? 'object-cover' : 'object-contain'
            } drop-shadow-md transition-all duration-300 group-hover:scale-[1.02] ${
              imgLoaded || isSvgDataUrl ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      ) : (
        /* HALAMAN PERTAMA BUKU (FRONTISPIECE / TITLE PAGE AS COVER) */
        <div
          className="w-full h-full text-stone-900 flex flex-col justify-between relative overflow-hidden select-none border border-stone-300 shadow-inner bg-[#FAF7EE]"
          style={{
            backgroundImage:
              'radial-gradient(#e5dfd3 0.75px, transparent 0.75px), linear-gradient(to bottom, #FAF7EE 0%, #FAF5EA 60%, #F1EBDC 100%)',
            backgroundSize: '12px 12px, 100% 100%',
          }}
        >
          {/* Inner Book Binding Spine / Gutter Crease Shadow (Left Edge) */}
          <div className="absolute top-0 bottom-0 left-0 w-2.5 sm:w-3.5 bg-gradient-to-r from-stone-400/35 via-stone-300/15 to-transparent pointer-events-none z-20" />
          <div className="absolute top-0 bottom-0 left-2.5 sm:left-3.5 w-[1px] bg-stone-400/25 pointer-events-none z-20" />

          {/* Classic Publisher Border Frame */}
          <div className="absolute inset-1 sm:inset-1.5 md:inset-2 border border-stone-800/35 rounded-xs pointer-events-none z-10">
            {/* Inner fine double line border for lg/xl */}
            {(size === 'lg' || size === 'xl') && (
              <div className="absolute inset-1 border border-stone-700/20 rounded-xs pointer-events-none" />
            )}
          </div>

          {/* Top Section: School & First Page Label */}
          <div className="relative z-10 pl-3.5 sm:pl-4 pr-1.5 pt-1.5 sm:pt-2">
            <div className="flex items-center justify-between gap-1">
              <span className="font-serif text-[6px] sm:text-[7.5px] font-bold text-stone-700 tracking-wider uppercase truncate">
                {size === 'xs' || size === 'sm' ? 'SMASA' : 'PERPUS SMA 1 KUDUS'}
              </span>
              {ddc && ddc !== '-' ? (
                <span className="font-mono text-[5.5px] sm:text-[7px] px-1 py-0.2 rounded bg-stone-200/80 text-stone-800 font-bold shrink-0 border border-stone-300">
                  {ddc}
                </span>
              ) : (
                <span className="text-[5px] sm:text-[6.5px] font-mono text-stone-500 uppercase tracking-tighter">
                  HAL. 1
                </span>
              )}
            </div>
            {size !== 'xs' && (
              <div className="flex items-center justify-center gap-1 mt-0.5">
                <div className="h-[0.5px] flex-1 bg-stone-400/40" />
                <span className="text-[5px] sm:text-[6px] uppercase font-bold tracking-widest text-amber-900/70 shrink-0">
                  {size === 'sm' || size === 'md' ? 'HALAMAN 1' : 'HALAMAN PERTAMA BUKU'}
                </span>
                <div className="h-[0.5px] flex-1 bg-stone-400/40" />
              </div>
            )}
          </div>

          {/* Middle Section: Book Title, Ornament & Author */}
          <div className="relative z-10 px-2 sm:px-3 my-auto text-center flex flex-col items-center justify-center">
            {/* Classic ornamental book icon or mark for lg/xl */}
            {(size === 'lg' || size === 'xl') && (
              <div className="mb-2 text-stone-500/70 flex items-center justify-center gap-1.5">
                <div className="w-4 h-[1px] bg-stone-400" />
                <BookOpen className="w-4 h-4 text-stone-600" />
                <div className="w-4 h-[1px] bg-stone-400" />
              </div>
            )}

            <h4
              className={`font-serif font-black tracking-tight text-stone-900 leading-snug line-clamp-4 drop-shadow-2xs ${
                size === 'xs'
                  ? 'text-[7px] line-clamp-3'
                  : size === 'sm'
                  ? 'text-[8.5px] line-clamp-3'
                  : size === 'md'
                  ? 'text-[10px] line-clamp-3'
                  : size === 'lg'
                  ? 'text-[13px] sm:text-sm font-bold'
                  : 'text-base sm:text-lg font-bold'
              }`}
              title={title}
            >
              {title || 'Judul Buku Perpustakaan'}
            </h4>

            {/* Classical Flourish Divider */}
            {size !== 'xs' && (
              <div className="text-[7px] sm:text-[8px] text-stone-500 my-0.5 tracking-widest">
                — ❖ —
              </div>
            )}

            {author && (
              <p
                className={`font-serif italic text-stone-700 font-medium line-clamp-2 ${
                  size === 'xs'
                    ? 'text-[6px]'
                    : size === 'sm'
                    ? 'text-[7px]'
                    : size === 'md'
                    ? 'text-[8px]'
                    : 'text-[10.5px] sm:text-xs'
                }`}
              >
                {size === 'xs' || size === 'sm' ? author.split(',')[0] : `Oleh: ${author}`}
              </p>
            )}

            {category && (size === 'lg' || size === 'xl') && (
              <span className="mt-1 px-2 py-0.5 rounded-full bg-stone-200/70 text-stone-600 text-[9px] font-sans font-semibold uppercase tracking-wider">
                {category}
              </span>
            )}
          </div>

          {/* Bottom Section: Publisher, Official Stamp, and Page 1 */}
          <div className="relative z-10 pl-3.5 sm:pl-4 pr-1.5 pb-1 sm:pb-1.5">
            {/* Publisher & Year for lg/xl */}
            {(size === 'lg' || size === 'xl') && (
              <div className="text-center text-[9px] text-stone-600 mb-1 font-serif">
                {publisher && <span>{publisher}</span>}
                {publisher && year && <span> • </span>}
                {year && <span>{year}</span>}
              </div>
            )}

            <div className="flex items-end justify-between gap-1 pt-0.5 border-t border-stone-300/70">
              {/* Library Stamp */}
              <div className="rotate-[-3deg] origin-bottom-left">
                <div className="border border-red-700/70 bg-red-50/70 text-red-700 px-1 py-0.2 rounded-xs text-[5.5px] sm:text-[6.5px] font-mono font-black uppercase tracking-wider leading-none shadow-2xs">
                  {size === 'xs' || size === 'sm' ? 'PERPUS SMASA' : '★ PERPUSTAKAAN SMASA ★'}
                </div>
              </div>

              {/* Page Number 1 */}
              <div className="font-serif text-stone-600 text-[6.5px] sm:text-[7.5px] font-bold tracking-widest shrink-0">
                — 1 —
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle overlay on hover if interactive */}
      {onClick && (
        <div className="absolute inset-0 bg-blue-600/0 group-hover:bg-blue-600/10 transition-colors pointer-events-none" />
      )}
    </div>
  );
};
