import { Kategori, Subjek, Buku } from '../types';

export interface CategoryDefinition {
  id: string;
  nama: string;
  kode: string;
  ddcPrefix: string;
  badgeClass: string;
  textClass: string;
  bgLightClass: string;
  borderClass: string;
  description: string;
}

export const STANDARD_KATEGORI: CategoryDefinition[] = [
  {
    id: 'KAT-01',
    nama: 'Kesusastraan & Novel Fiksi',
    kode: 'FIK',
    ddcPrefix: '8',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    textClass: 'text-purple-700',
    bgLightClass: 'bg-purple-50',
    borderClass: 'border-purple-300',
    description: 'Novel, Cerpen, Puisi, Prosa, Roman, Antologi, Sastra Indonesia & Terjemahan',
  },
  {
    id: 'KAT-02',
    nama: 'Sains & Matematika',
    kode: 'SCI',
    ddcPrefix: '5',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    textClass: 'text-teal-700',
    bgLightClass: 'bg-teal-50',
    borderClass: 'border-teal-300',
    description: 'Matematika, Fisika, Kimia, Biologi, Astronomi, dan Sains Murni Terapan',
  },
  {
    id: 'KAT-03',
    nama: 'Ilmu Sosial & PPKn',
    kode: 'SOS',
    ddcPrefix: '3',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    textClass: 'text-amber-700',
    bgLightClass: 'bg-amber-50',
    borderClass: 'border-amber-300',
    description: 'Pancasila & PPKn, Sosiologi, Ekonomi, Akuntansi, Hukum, Politik & Antropologi',
  },
  {
    id: 'KAT-04',
    nama: 'Sejarah & Geografi',
    kode: 'HIS',
    ddcPrefix: '9',
    badgeClass: 'bg-amber-100/70 text-amber-900 border-amber-300',
    textClass: 'text-amber-800',
    bgLightClass: 'bg-amber-100/60',
    borderClass: 'border-amber-400',
    description: 'Sejarah Nasional, Sejarah Peradaban Dunia, Geografi, Atlas & Biografi Tokoh',
  },
  {
    id: 'KAT-05',
    nama: 'Bahasa & Linguistik',
    kode: 'LNG',
    ddcPrefix: '4',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    textClass: 'text-blue-700',
    bgLightClass: 'bg-blue-50',
    borderClass: 'border-blue-300',
    description: 'Bahasa Indonesia, Bahasa Inggris, TOEFL, Bahasa Asing & Daerah, Tatabahasa',
  },
  {
    id: 'KAT-06',
    nama: 'Agama & Budi Pekerti',
    kode: 'AGM',
    ddcPrefix: '2',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    textClass: 'text-emerald-700',
    bgLightClass: 'bg-emerald-50',
    borderClass: 'border-emerald-300',
    description: 'Pendidikan Agama Islam, Kristen, Katolik, Hindu, Buddha, Khonghucu & Akhlak',
  },
  {
    id: 'KAT-07',
    nama: 'Teknologi & Ilmu Terapan',
    kode: 'TEK',
    ddcPrefix: '6',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    textClass: 'text-orange-700',
    bgLightClass: 'bg-orange-50',
    borderClass: 'border-orange-300',
    description: 'Kesehatan, Kedokteran, Pertanian, Peternakan, Kuliner, Tata Boga & Agribisnis',
  },
  {
    id: 'KAT-08',
    nama: 'Karya Umum & Komputer',
    kode: 'KOM',
    ddcPrefix: '0',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    textClass: 'text-sky-700',
    bgLightClass: 'bg-sky-50',
    borderClass: 'border-sky-300',
    description: 'Informatika, Komputer, Pemrograman, Majalah Sekolah, Jurnal & Karya Umum',
  },
  {
    id: 'KAT-09',
    nama: 'Filsafat & Psikologi',
    kode: 'PSI',
    ddcPrefix: '1',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    textClass: 'text-violet-700',
    bgLightClass: 'bg-violet-50',
    borderClass: 'border-violet-300',
    description: 'Filsafat, Logika, Psikologi, Bimbingan Konseling, Motivasi & Pengembangan Diri',
  },
  {
    id: 'KAT-10',
    nama: 'Kesenian & Olahraga',
    kode: 'ART',
    ddcPrefix: '7',
    badgeClass: 'bg-pink-50 text-pink-800 border-pink-200',
    textClass: 'text-pink-700',
    bgLightClass: 'bg-pink-50',
    borderClass: 'border-pink-300',
    description: 'Seni Rupa, Musik, Tari, Desain Kreatif, Permainan Olahraga, Atletik & PJOK',
  },
  {
    id: 'KAT-11',
    nama: 'Referensi & Kamus',
    kode: 'REF',
    ddcPrefix: '030',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    textClass: 'text-indigo-700',
    bgLightClass: 'bg-indigo-50',
    borderClass: 'border-indigo-300',
    description: 'Kamus Besar, Ensiklopedia Tematis, Almanak, Direktori & Buku Panduan Referensi',
  },
  {
    id: 'KAT-12',
    nama: 'Buku Teks Pelajaran',
    kode: 'TEKS',
    ddcPrefix: 'TEKS',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    textClass: 'text-slate-700',
    bgLightClass: 'bg-slate-50',
    borderClass: 'border-slate-300',
    description: 'Buku Teks Kurikulum Merdeka & Kurtilas Siswa/Guru Resmi Kemendikbud',
  },
];

export const STANDARD_SUBJEK: Subjek[] = [
  { id: 'SBJ-01', nama: 'Karya Umum & Komputer', kodeDdc: '000' },
  { id: 'SBJ-02', nama: 'Filsafat & Psikologi', kodeDdc: '100' },
  { id: 'SBJ-03', nama: 'Agama & Kepercayaan', kodeDdc: '200' },
  { id: 'SBJ-04', nama: 'Ilmu Sosial & PPKn', kodeDdc: '300' },
  { id: 'SBJ-05', nama: 'Bahasa & Linguistik', kodeDdc: '400' },
  { id: 'SBJ-06', nama: 'Sains & Matematika', kodeDdc: '500' },
  { id: 'SBJ-07', nama: 'Teknologi & Terapan', kodeDdc: '600' },
  { id: 'SBJ-08', nama: 'Kesenian & Olahraga', kodeDdc: '700' },
  { id: 'SBJ-09', nama: 'Kesusastraan & Novel', kodeDdc: '800' },
  { id: 'SBJ-10', nama: 'Sejarah & Geografi', kodeDdc: '900' },
];

/**
 * Intelligently classify any book by DDC, Title keywords, and content
 */
export function classifyBookDetails(book: {
  judul?: string;
  subjudul?: string;
  klasifikasiDdc?: string;
  isbn?: string;
  pengarang?: string;
  kategoriId?: string;
}): {
  kategoriId: string;
  kategoriNama: string;
  subjekId: string;
  subjekNama: string;
  badgeClass: string;
} {
  const ddc = String(book.klasifikasiDdc || '').trim();
  const title = (book.judul || '').toLowerCase();
  const subjudul = (book.subjudul || '').toLowerCase();
  const text = `${title} ${subjudul}`;

  // 1. Fiction / Novel / Sastra check (never let ambiguous words like 'misteri'/'cinta'/'kisah' override valid non-fiction DDC classes)
  const hasExplicitNonFictionDdc = /^[12345679]/.test(ddc);
  const isStrictLiteraryFormat =
    /\b(novel|cerpen|antologi puisi|kumpulan puisi|kumpulan cerpen|sajak|prosa|dongeng|roman)\b/.test(text);
  const isKnownNovelTitle =
    title.includes('laskar pelangi') ||
    title.includes('tenggelamnya kapal van der') ||
    title.includes('hafalan shalat delisa') ||
    title.includes('marmut merah jambu') ||
    title.includes('manusia setengah salmon') ||
    title.includes('air mata ayah') ||
    title.includes('fountains of silence') ||
    title.includes('pelarian romantis') ||
    title.includes('yang menari dalam bayangan') ||
    title.includes('sepasang sepatu') ||
    title.includes('misteri sebutir safir') ||
    title.includes('janji langit') ||
    title.includes('kereta lemar lembu');
  const isLooseFictionKeywords =
    /\b(detektif|misteri|kisah kasih|cinta)\b/.test(text);

  if (
    ddc.startsWith('8') ||
    ((isStrictLiteraryFormat || isKnownNovelTitle || (!hasExplicitNonFictionDdc && isLooseFictionKeywords)) &&
      !text.includes('bahasa') &&
      !text.includes('pelajaran') &&
      !text.includes('kurikulum') &&
      !text.includes('shalat') &&
      !text.includes('fiqih') &&
      !text.includes('islam') &&
      !text.includes('quran') &&
      !text.includes('snbt') &&
      !text.includes('utbk') &&
      !text.includes('biografi'))
  ) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-01')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-09',
      subjekNama: 'Kesusastraan & Novel',
      badgeClass: def.badgeClass,
    };
  }

  // 2. Kamus & Ensiklopedia / Referensi
  if (
    ddc.startsWith('030') ||
    text.includes('kamus') ||
    text.includes('ensiklopedi') ||
    text.includes('dictionary') ||
    text.includes('atlas')
  ) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-11')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-01',
      subjekNama: 'Karya Umum & Komputer',
      badgeClass: def.badgeClass,
    };
  }

  // 3. Official Textbook (Buku Siswa / Guru Kurikulum Merdeka/Kurtilas)
  if (
    text.includes('buku siswa') ||
    text.includes('buku guru') ||
    text.includes('kurikulum 2013') ||
    text.includes('kurikulum merdeka') ||
    text.includes('penuntun pelajaran')
  ) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-12')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: ddc.startsWith('5')
        ? 'SBJ-06'
        : ddc.startsWith('9')
        ? 'SBJ-10'
        : ddc.startsWith('3')
        ? 'SBJ-04'
        : 'SBJ-01',
      subjekNama: 'Buku Teks Pelajaran',
      badgeClass: def.badgeClass,
    };
  }

  // 4. By DDC Primary digit
  if (ddc.startsWith('5')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-02')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-06',
      subjekNama: 'Sains & Matematika',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('3')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-03')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-04',
      subjekNama: 'Ilmu Sosial & PPKn',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('9')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-04')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-10',
      subjekNama: 'Sejarah & Geografi',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('4')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-05')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-05',
      subjekNama: 'Bahasa & Linguistik',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('2')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-06')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-03',
      subjekNama: 'Agama & Kepercayaan',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('6')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-07')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-07',
      subjekNama: 'Teknologi & Terapan',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('1')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-09')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-02',
      subjekNama: 'Filsafat & Psikologi',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('7')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-10')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-08',
      subjekNama: 'Kesenian & Olahraga',
      badgeClass: def.badgeClass,
    };
  }

  if (ddc.startsWith('0')) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-08')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-01',
      subjekNama: 'Karya Umum & Komputer',
      badgeClass: def.badgeClass,
    };
  }

  // Title fallback if DDC is empty
  if (/\b(matematika|fisika|kimia|biologi|ipa)\b/.test(text)) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-02')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-06',
      subjekNama: 'Sains & Matematika',
      badgeClass: def.badgeClass,
    };
  }
  if (/\b(sejarah|geografi)\b/.test(text)) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-04')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-10',
      subjekNama: 'Sejarah & Geografi',
      badgeClass: def.badgeClass,
    };
  }
  if (/\b(inggris|bahasa|toefl|grammar)\b/.test(text)) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-05')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-05',
      subjekNama: 'Bahasa & Linguistik',
      badgeClass: def.badgeClass,
    };
  }
  if (/\b(islam|quran|shalat|tasawuf|agama|kristen|katolik|hindu|buddha)\b/.test(text)) {
    const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-06')!;
    return {
      kategoriId: def.id,
      kategoriNama: def.nama,
      subjekId: 'SBJ-03',
      subjekNama: 'Agama & Kepercayaan',
      badgeClass: def.badgeClass,
    };
  }

  const def = STANDARD_KATEGORI.find((k) => k.id === 'KAT-08')!;
  return {
    kategoriId: def.id,
    kategoriNama: def.nama,
    subjekId: 'SBJ-01',
    subjekNama: 'Karya Umum & Komputer',
    badgeClass: def.badgeClass,
  };
}

/**
 * Returns the effective category ID for filtering and state resolution
 */
export function resolveBookKategoriId(
  book: Partial<Buku>,
  kategoriList?: Kategori[]
): string {
  if (!book) return 'KAT-01';

  // If book has a valid kategoriId that points to one of our standard categories,
  // verify it does not contradict obvious DDC/content
  const targetId = book.kategoriId;
  const currentKat = (kategoriList || STANDARD_KATEGORI).find((k) => k.id === targetId);

  // If the category matches a specific standard category (other than generic 'KAT-01' when misclassified),
  // check if it's already accurate
  if (currentKat && currentKat.nama && targetId) {
    // Selalu hormati kategori yang sudah dikunci atau dipilih secara eksplisit oleh pustakawan
    if (book.infoLocked || book.updatedAt) {
      return targetId;
    }
    const ddc = String(book.klasifikasiDdc || '').trim();
    // Hanya reklasifikasi otomatis jika masih data awal tanpa updatedAt dan DDC bertentangan
    if (
      currentKat.nama.toLowerCase().includes('teks') &&
      (ddc.startsWith('8') || ddc.startsWith('5') || ddc.startsWith('9') || ddc.startsWith('3') || ddc.startsWith('2') || ddc.startsWith('4') || ddc.startsWith('6') || ddc.startsWith('7'))
    ) {
      return classifyBookDetails(book).kategoriId;
    }
    return targetId;
  }

  return classifyBookDetails(book).kategoriId;
}

/**
 * Returns the clean, accurate category name for display on cards, covers, and badges
 */
export function resolveBookKategoriName(
  book: Partial<Buku>,
  kategoriList?: Kategori[]
): string {
  const catId = resolveBookKategoriId(book, kategoriList);
  const found = (kategoriList || STANDARD_KATEGORI).find((k) => k.id === catId);
  if (found && found.nama) {
    return found.nama;
  }
  const std = STANDARD_KATEGORI.find((k) => k.id === catId);
  return std ? std.nama : 'Umum';
}

/**
 * Returns badge styling for any category
 */
export function getKategoriBadgeStyle(kategoriIdOrNama: string): string {
  const norm = (kategoriIdOrNama || '').toLowerCase();
  const matched = STANDARD_KATEGORI.find(
    (k) =>
      k.id.toLowerCase() === norm ||
      k.nama.toLowerCase() === norm ||
      k.nama.toLowerCase().includes(norm)
  );
  if (matched) return matched.badgeClass;
  return 'bg-slate-100 text-slate-800 border-slate-200';
}
