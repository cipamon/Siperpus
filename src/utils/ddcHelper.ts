/**
 * DDC (Dewey Decimal Classification) Helper
 * Standardized classification system for Indonesian School Libraries & SIBI E-Books
 */

export interface DdcClassInfo {
  code: string; // e.g. "500", "510", "800"
  mainClass: string; // "000", "100", ..., "900"
  name: string; // e.g. "Matematika", "Kesusastraan & Sastra"
  mainClassName: string; // e.g. "Sains Murni & Matematika"
  badgeColor: string; // Tailwind color classes
  icon?: string;
}

export const DDC_MAIN_CLASSES: Array<{
  code: string;
  name: string;
  description: string;
  color: string;
  borderClass: string;
  bgLightClass: string;
  textColor: string;
}> = [
  {
    code: '000',
    name: 'Karya Umum & Komputer',
    description: 'Ilmu Komputer, Informatika, Sistem Informasi, Ensiklopedia & Bibliografi',
    color: '#0284c7', // Sky
    borderClass: 'border-sky-300',
    bgLightClass: 'bg-sky-50 text-sky-800',
    textColor: 'text-sky-700',
  },
  {
    code: '100',
    name: 'Filsafat & Psikologi',
    description: 'Filsafat, Logika, Etika, Psikologi Perkembangan & Bimbingan Konseling',
    color: '#7c3aed', // Violet
    borderClass: 'border-violet-300',
    bgLightClass: 'bg-violet-50 text-violet-800',
    textColor: 'text-violet-700',
  },
  {
    code: '200',
    name: 'Agama & Budi Pekerti',
    description: 'Pendidikan Agama Islam, Kristen, Katolik, Hindu, Buddha, Khonghucu & Teologi',
    color: '#059669', // Emerald
    borderClass: 'border-emerald-300',
    bgLightClass: 'bg-emerald-50 text-emerald-800',
    textColor: 'text-emerald-700',
  },
  {
    code: '300',
    name: 'Ilmu Sosial & PPKn',
    description: 'Pendidikan Pancasila & Kewarganegaraan, Sosiologi, Ekonomi, Antropologi, Politik & Hukum',
    color: '#d97706', // Amber
    borderClass: 'border-amber-300',
    bgLightClass: 'bg-amber-50 text-amber-800',
    textColor: 'text-amber-700',
  },
  {
    code: '400',
    name: 'Bahasa & Linguistik',
    description: 'Bahasa Indonesia, Bahasa Inggris, Bahasa Daerah, Tatabahasa & Linguistik',
    color: '#2563eb', // Blue
    borderClass: 'border-blue-300',
    bgLightClass: 'bg-blue-50 text-blue-800',
    textColor: 'text-blue-700',
  },
  {
    code: '500',
    name: 'Sains & Matematika',
    description: 'Matematika, Fisika, Kimia, Biologi, Astronomi & Sains Murni Terapan',
    color: '#0d9488', // Teal
    borderClass: 'border-teal-300',
    bgLightClass: 'bg-teal-50 text-teal-800',
    textColor: 'text-teal-700',
  },
  {
    code: '600',
    name: 'Teknologi & Terapan',
    description: 'Prakarya & Kewirausahaan, Kedokteran, Kesehatan, Rekayasa, Teknologi & Agribisnis',
    color: '#ea580c', // Orange
    borderClass: 'border-orange-300',
    bgLightClass: 'bg-orange-50 text-orange-800',
    textColor: 'text-orange-700',
  },
  {
    code: '700',
    name: 'Kesenian & Olahraga',
    description: 'Seni Budaya, Seni Rupa, Musik, Tari, Teater, Desain & PJOK (Pendidikan Jasmani)',
    color: '#db2777', // Pink
    borderClass: 'border-pink-300',
    bgLightClass: 'bg-pink-50 text-pink-800',
    textColor: 'text-pink-700',
  },
  {
    code: '800',
    name: 'Kesusastraan & Novel',
    description: 'Novel, Cerpen, Puisi, Prosa, Antologi, Sastra Indonesia & Sastra Dunia',
    color: '#9333ea', // Purple
    borderClass: 'border-purple-300',
    bgLightClass: 'bg-purple-50 text-purple-800',
    textColor: 'text-purple-700',
  },
  {
    code: '900',
    name: 'Sejarah & Geografi',
    description: 'Sejarah Indonesia, Sejarah Dunia, Geografi, Atlas & Biografi Tokoh Bangsa',
    color: '#b45309', // Brown / Yellow
    borderClass: 'border-amber-400',
    bgLightClass: 'bg-amber-100/70 text-amber-900',
    textColor: 'text-amber-800',
  },
];

/**
 * Automatically determine accurate DDC code and class from book attributes
 */
export function resolveBookDdc(book: {
  title?: string;
  subject?: string;
  category?: string;
  description?: string;
  writer?: string;
  ddc?: string;
  class?: string;
  source?: string;
}): DdcClassInfo {
  // If book has an explicit valid DDC
  if (book.ddc && book.ddc.trim() && book.ddc.trim() !== '-' && book.ddc.trim() !== 'SIBI') {
    const raw = book.ddc.trim();
    const firstDigit = raw.charAt(0);
    const mainClass = `${firstDigit}00`;
    const foundMain = DDC_MAIN_CLASSES.find((c) => c.code === mainClass);
    return {
      code: raw,
      mainClass: foundMain ? mainClass : '000',
      name: foundMain ? foundMain.name : 'Karya Umum',
      mainClassName: foundMain ? foundMain.name : 'Karya Umum & Komputer',
      badgeColor: foundMain ? foundMain.bgLightClass : 'bg-slate-100 text-slate-800',
    };
  }

  const combined = `${book.title || ''} ${book.subject || ''} ${book.category || ''} ${
    book.description || ''
  } ${book.writer || ''}`.toLowerCase();

  // 1. INFORMATIKA & KOMPUTER (DDC 004 / 000)
  if (
    combined.includes('informatika') ||
    combined.includes('ilmu komputer') ||
    combined.includes('pemrograman') ||
    combined.includes('algoritma') ||
    combined.includes('rekayasa perangkat lunak') ||
    combined.includes('coding') ||
    combined.includes('jaringan komputer')
  ) {
    return {
      code: '004',
      mainClass: '000',
      name: 'Informatika & Komputer',
      mainClassName: 'Karya Umum & Komputer',
      badgeColor: 'bg-sky-50 text-sky-800 border-sky-300',
    };
  }

  // 2. AGAMA (DDC 200)
  if (
    combined.includes('agama islam') ||
    combined.includes('ebook sunnah') ||
    combined.includes('sunnah') ||
    combined.includes('fikih') ||
    combined.includes('fiqih') ||
    combined.includes('akidah') ||
    combined.includes('aqidah') ||
    combined.includes('qur') ||
    combined.includes('hadis') ||
    combined.includes('hadits') ||
    combined.includes('sirah') ||
    combined.includes('tazkiyatun') ||
    combined.includes('dzikir') ||
    combined.includes('manhaj') ||
    combined.includes('fatwa') ||
    combined.includes('khutbah') ||
    combined.includes('tholabul') ||
    combined.includes('pai')
  ) {
    return {
      code: '297',
      mainClass: '200',
      name: 'Pendidikan Agama Islam & Ebook Sunnah',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }
  if (combined.includes('agama kristen')) {
    return {
      code: '230',
      mainClass: '200',
      name: 'Pendidikan Agama Kristen',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }
  if (combined.includes('agama katolik')) {
    return {
      code: '282',
      mainClass: '200',
      name: 'Pendidikan Agama Katolik',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }
  if (combined.includes('agama hindu')) {
    return {
      code: '294.5',
      mainClass: '200',
      name: 'Pendidikan Agama Hindu',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }
  if (combined.includes('agama buddha')) {
    return {
      code: '294.3',
      mainClass: '200',
      name: 'Pendidikan Agama Buddha',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }
  if (combined.includes('agama') || combined.includes('kepercayaan')) {
    return {
      code: '200',
      mainClass: '200',
      name: 'Agama & Kepercayaan',
      mainClassName: 'Agama & Budi Pekerti',
      badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    };
  }

  // 3. SAINS & MATEMATIKA (DDC 500)
  if (
    combined.includes('matematika') ||
    combined.includes('kalkulus') ||
    combined.includes('aljabar') ||
    combined.includes('trigonometri') ||
    combined.includes('geometri') ||
    combined.includes('statistika')
  ) {
    return {
      code: '510',
      mainClass: '500',
      name: 'Matematika',
      mainClassName: 'Sains & Matematika',
      badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    };
  }
  if (
    combined.includes('fisika') ||
    combined.includes('mekanika') ||
    combined.includes('termodinamika') ||
    combined.includes('optik') ||
    combined.includes('gelombang')
  ) {
    return {
      code: '530',
      mainClass: '500',
      name: 'Fisika',
      mainClassName: 'Sains & Matematika',
      badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    };
  }
  if (
    combined.includes('kimia') ||
    combined.includes('larutan') ||
    combined.includes('stoikiometri') ||
    combined.includes('ikatan kimia')
  ) {
    return {
      code: '540',
      mainClass: '500',
      name: 'Kimia',
      mainClassName: 'Sains & Matematika',
      badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    };
  }
  if (
    combined.includes('biologi') ||
    combined.includes('ekosistem') ||
    combined.includes('sel dan genetika') ||
    combined.includes('keanekaragaman hayati') ||
    combined.includes('anatomi')
  ) {
    return {
      code: '570',
      mainClass: '500',
      name: 'Biologi',
      mainClassName: 'Sains & Matematika',
      badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    };
  }
  if (combined.includes('ipa') || combined.includes('sains')) {
    return {
      code: '500',
      mainClass: '500',
      name: 'Ilmu Pengetahuan Alam',
      mainClassName: 'Sains & Matematika',
      badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    };
  }

  // 4. BAHASA & LINGUISTIK (DDC 400)
  if (
    combined.includes('bahasa indonesia') ||
    combined.includes('tata bahasa indonesia') ||
    combined.includes('literasi bahasa indonesia')
  ) {
    return {
      code: '410',
      mainClass: '400',
      name: 'Bahasa Indonesia',
      mainClassName: 'Bahasa & Linguistik',
      badgeColor: 'bg-blue-50 text-blue-800 border-blue-300',
    };
  }
  if (
    combined.includes('bahasa inggris') ||
    combined.includes('english') ||
    combined.includes('work in progress') ||
    combined.includes('pathway to english')
  ) {
    return {
      code: '420',
      mainClass: '400',
      name: 'Bahasa Inggris',
      mainClassName: 'Bahasa & Linguistik',
      badgeColor: 'bg-blue-50 text-blue-800 border-blue-300',
    };
  }
  if (
    combined.includes('bahasa jepang') ||
    combined.includes('bahasa jerman') ||
    combined.includes('bahasa perancis') ||
    combined.includes('bahasa arab') ||
    combined.includes('bahasa mandarin') ||
    combined.includes('bahasa jawa')
  ) {
    return {
      code: '490',
      mainClass: '400',
      name: 'Bahasa Asing & Daerah',
      mainClassName: 'Bahasa & Linguistik',
      badgeColor: 'bg-blue-50 text-blue-800 border-blue-300',
    };
  }

  // 5. ILMU SOSIAL, PPKN, EKONOMI, SOSIOLOGI (DDC 300)
  if (
    combined.includes('pancasila') ||
    combined.includes('kewarganegaraan') ||
    combined.includes('ppkn') ||
    combined.includes('hukum')
  ) {
    return {
      code: '323.6',
      mainClass: '300',
      name: 'Pancasila & Kewarganegaraan',
      mainClassName: 'Ilmu Sosial & PPKn',
      badgeColor: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  if (
    combined.includes('sosiologi') ||
    combined.includes('masyarakat') ||
    combined.includes('interaksi sosial')
  ) {
    return {
      code: '301',
      mainClass: '300',
      name: 'Sosiologi',
      mainClassName: 'Ilmu Sosial & PPKn',
      badgeColor: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  if (
    combined.includes('ekonomi') ||
    combined.includes('akuntansi') ||
    combined.includes('manajemen') ||
    combined.includes('keuangan') ||
    combined.includes('perbankan')
  ) {
    return {
      code: '330',
      mainClass: '300',
      name: 'Ekonomi & Bisnis',
      mainClassName: 'Ilmu Sosial & PPKn',
      badgeColor: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  if (combined.includes('ips') || combined.includes('sosial')) {
    return {
      code: '300',
      mainClass: '300',
      name: 'Ilmu-Ilmu Sosial',
      mainClassName: 'Ilmu Sosial & PPKn',
      badgeColor: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }

  // 6. KESUSASTRAAN, NOVEL, FIKSI (DDC 800)
  if (
    combined.includes('novel') ||
    combined.includes('cerpen') ||
    combined.includes('puisi') ||
    combined.includes('antologi') ||
    combined.includes('sastra') ||
    combined.includes('prosa') ||
    combined.includes('drama') ||
    combined.includes('fiksi') ||
    combined.includes('dongeng') ||
    combined.includes('roman')
  ) {
    return {
      code: '899',
      mainClass: '800',
      name: 'Kesusastraan & Novel Fiksi',
      mainClassName: 'Kesusastraan & Novel',
      badgeColor: 'bg-purple-50 text-purple-800 border-purple-300',
    };
  }

  // 7. SEJARAH & GEOGRAFI (DDC 900)
  if (
    combined.includes('sejarah') ||
    combined.includes('perang') ||
    combined.includes('kemerdekaan') ||
    combined.includes('kolonial') ||
    combined.includes('biografi')
  ) {
    return {
      code: '959.8',
      mainClass: '900',
      name: 'Sejarah Indonesia & Dunia',
      mainClassName: 'Sejarah & Geografi',
      badgeColor: 'bg-yellow-50 text-yellow-800 border-yellow-300',
    };
  }
  if (
    combined.includes('geografi') ||
    combined.includes('atmosfer') ||
    combined.includes('litosfer') ||
    combined.includes('peta') ||
    combined.includes('bumi dan antariksa')
  ) {
    return {
      code: '910',
      mainClass: '900',
      name: 'Geografi',
      mainClassName: 'Sejarah & Geografi',
      badgeColor: 'bg-yellow-50 text-yellow-800 border-yellow-300',
    };
  }

  // 8. KESENIAN, OLAHRAGA, PJOK (DDC 700)
  if (
    combined.includes('pjok') ||
    combined.includes('jasmani') ||
    combined.includes('olahraga') ||
    combined.includes('atletik') ||
    combined.includes('kebugaran')
  ) {
    return {
      code: '796',
      mainClass: '700',
      name: 'Pendidikan Jasmani (PJOK)',
      mainClassName: 'Kesenian & Olahraga',
      badgeColor: 'bg-pink-50 text-pink-800 border-pink-300',
    };
  }
  if (
    combined.includes('seni rupa') ||
    combined.includes('seni budaya') ||
    combined.includes('seni musik') ||
    combined.includes('seni tari') ||
    combined.includes('seni teater') ||
    combined.includes('desain')
  ) {
    return {
      code: '700',
      mainClass: '700',
      name: 'Seni Budaya & Desain',
      mainClassName: 'Kesenian & Olahraga',
      badgeColor: 'bg-pink-50 text-pink-800 border-pink-300',
    };
  }

  // 9. TEKNOLOGI & TERAPAN (DDC 600)
  if (
    combined.includes('prakarya') ||
    combined.includes('kewirausahaan') ||
    combined.includes('teknik') ||
    combined.includes('agribisnis') ||
    combined.includes('kesehatan') ||
    combined.includes('pertanian')
  ) {
    return {
      code: '600',
      mainClass: '600',
      name: 'Prakarya & Kewirausahaan',
      mainClassName: 'Teknologi & Terapan',
      badgeColor: 'bg-orange-50 text-orange-800 border-orange-300',
    };
  }

  // 10. FILSAFAT & PSIKOLOGI (DDC 100)
  if (
    combined.includes('filsafat') ||
    combined.includes('psikologi') ||
    combined.includes('konseling') ||
    combined.includes('bimbingan') ||
    combined.includes('karakter')
  ) {
    return {
      code: '150',
      mainClass: '100',
      name: 'Psikologi & Bimbingan Konseling',
      mainClassName: 'Filsafat & Psikologi',
      badgeColor: 'bg-violet-50 text-violet-800 border-violet-300',
    };
  }

  // Default Fallback
  return {
    code: '000',
    mainClass: '000',
    name: 'Koleksi Digital Terpadu',
    mainClassName: 'Karya Umum & Komputer',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
  };
}
