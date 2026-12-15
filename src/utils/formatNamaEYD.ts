/**
 * Utilitas pemformatan nama & gelar akademik sesuai EYD V / PUEBI:
 * - Gelar depan diikuti tanda titik + spasi (tanpa koma): Prof., Dr., Drs., Dra., Ir., H., Hj., K.H., Rr.
 * - Gelar belakang dipisahkan tanda koma + spasi dari nama dan antargelar:
 *   "Nur Afifuddin, S.Pd., M.Pd." (bukan "S.Pd.,M.Pd." atau "S.Pd, M.Pd")
 * - Setiap singkatan gelar belakang wajib diakhiri tanda titik:
 *   S.Pd., M.Pd., S.Pd.I., M.Pd.K., S.Ag., M.S.I., S.Kom., S.Psi., S.S., S.E., S.I.P., S.Or., M.Or., S.Th., A.Md., dll.
 * - Singkatan inisial nama satu huruf sebelum gelar diberi tanda titik:
 *   "Bagus Pambajeng Noor P., S.Pd.", "Mustafa Hizkia S., S.Th., M.Pd.K."
 * - Nama bergelar yang terlanjur huruf kapital seluruhnya (mis. "MOH. MUCHLAS, S.PD., M.PD")
 *   dinormalkan menjadi Title Case + gelar EYD ("Moh. Muchlas, S.Pd., M.Pd.").
 * - Nama siswa/pengunjung tanpa gelar tetap dipertahankan sebagaimana mestinya.
 */

// Exact dotted variants checked BEFORE dot-stripped lookup (untuk membedakan M.S.I. vs M.Si., S.I.P. vs S.IP., dll.)
const EXACT_DOTTED_DEGREES: Record<string, string> = {
  'm.s.i': 'M.S.I.',
  'm.s.i.': 'M.S.I.',
  'm.si': 'M.Si.',
  'm.si.': 'M.Si.',
  's.i.p': 'S.I.P.',
  's.i.p.': 'S.I.P.',
  's.ip': 'S.IP.',
  's.ip.': 'S.IP.',
  's.i.pust': 'S.I.Pust.',
  's.i.pust.': 'S.I.Pust.',
  's.pust': 'S.Pust.',
  's.pust.': 'S.Pust.',
  's.i.kom': 'S.I.Kom.',
  's.i.kom.': 'S.I.Kom.',
  'm.i.kom': 'M.I.Kom.',
  'm.i.kom.': 'M.I.Kom.',
  's.pd.i': 'S.Pd.I.',
  's.pd.i.': 'S.Pd.I.',
  'm.pd.i': 'M.Pd.I.',
  'm.pd.i.': 'M.Pd.I.',
  's.pd.k': 'S.Pd.K.',
  's.pd.k.': 'S.Pd.K.',
  'm.pd.k': 'M.Pd.K.',
  'm.pd.k.': 'M.Pd.K.',
  's.pd.h': 'S.Pd.H.',
  's.pd.h.': 'S.Pd.H.',
  's.pd.sd': 'S.Pd.SD.',
  's.pd.sd.': 'S.Pd.SD.',
  's.pd.aud': 'S.Pd.AUD.',
  's.pd.aud.': 'S.Pd.AUD.',
  's.h.i': 'S.H.I.',
  's.h.i.': 'S.H.I.',
  'm.h.i': 'M.H.I.',
  'm.h.i.': 'M.H.I.',
  's.th.i': 'S.Th.I.',
  's.th.i.': 'S.Th.I.',
  's.fil.i': 'S.Fil.I.',
  's.fil.i.': 'S.Fil.I.',
  's.k.m': 'S.K.M.',
  's.k.m.': 'S.K.M.',
  'm.k.m': 'M.K.M.',
  'm.k.m.': 'M.K.M.',
  'a.md.kom': 'A.Md.Kom.',
  'a.md.kom.': 'A.Md.Kom.',
  'a.md.pust': 'A.Md.Pust.',
  'a.md.pust.': 'A.Md.Pust.',
  'a.md.kep': 'A.Md.Kep.',
  'a.md.kep.': 'A.Md.Kep.',
  'a.md.keb': 'A.Md.Keb.',
  'a.md.keb.': 'A.Md.Keb.',
  'a.md.ak': 'A.Md.Ak.',
  'a.md.ak.': 'A.Md.Ak.',
  'a.md.a.b': 'A.Md.A.B.',
  'a.md.a.b.': 'A.Md.A.B.',
  'a.ma.pd': 'A.Ma.Pd.',
  'a.ma.pd.': 'A.Ma.Pd.',
  's.tr.kom': 'S.Tr.Kom.',
  's.tr.kom.': 'S.Tr.Kom.',
  's.tr.t': 'S.Tr.T.',
  's.tr.t.': 'S.Tr.T.',
  's.tr.par': 'S.Tr.Par.',
  's.tr.par.': 'S.Tr.Par.',
  's.tr.keb': 'S.Tr.Keb.',
  's.tr.keb.': 'S.Tr.Keb.',
  's.tr.kep': 'S.Tr.Kep.',
  's.tr.kep.': 'S.Tr.Kep.',
  'ph.d': 'Ph.D.',
  'ph.d.': 'Ph.D.',
  'll.m': 'LL.M.',
  'll.m.': 'LL.M.',
  'm.b.a': 'M.B.A.',
  'm.b.a.': 'M.B.A.',
  'm.p.a': 'M.P.A.',
  'm.p.a.': 'M.P.A.',
  'm.ed': 'M.Ed.',
  'm.ed.': 'M.Ed.',
  'm.sc': 'M.Sc.',
  'm.sc.': 'M.Sc.',
  'b.sc': 'B.Sc.',
  'b.sc.': 'B.Sc.',
  'b.a': 'B.A.',
  'b.a.': 'B.A.',
  'm.a': 'M.A.',
  'm.a.': 'M.A.',
};

// Dot-stripped degree dictionary
const STRIPPED_DEGREES: Record<string, string> = {
  spd: 'S.Pd.',
  mpd: 'M.Pd.',
  spdi: 'S.Pd.I.',
  mpdi: 'M.Pd.I.',
  spdk: 'S.Pd.K.',
  mpdk: 'M.Pd.K.',
  spdh: 'S.Pd.H.',
  spdsd: 'S.Pd.SD.',
  spdaud: 'S.Pd.AUD.',
  gr: 'Gr.',
  sag: 'S.Ag.',
  mag: 'M.Ag.',
  msi: 'M.Si.',
  shi: 'S.H.I.',
  mhi: 'M.H.I.',
  sfili: 'S.Fil.I.',
  sth: 'S.Th.',
  sthi: 'S.Th.I.',
  mth: 'M.Th.',
  lc: 'Lc.',
  skom: 'S.Kom.',
  mkom: 'M.Kom.',
  spsi: 'S.Psi.',
  mpsi: 'M.Psi.',
  ss: 'S.S.',
  se: 'S.E.',
  me: 'M.E.',
  mm: 'M.M.',
  sak: 'S.Ak.',
  mak: 'M.Ak.',
  sh: 'S.H.',
  mh: 'M.H.',
  st: 'S.T.',
  mt: 'M.T.',
  ssi: 'S.Si.',
  sor: 'S.Or.',
  mor: 'M.Or.',
  ssn: 'S.Sn.',
  msn: 'M.Sn.',
  ssos: 'S.Sos.',
  msos: 'M.Sos.',
  shum: 'S.Hum.',
  mhum: 'M.Hum.',
  sfil: 'S.Fil.',
  mfil: 'M.Fil.',
  sip: 'S.I.P.',
  sipust: 'S.I.Pust.',
  spust: 'S.Pust.',
  sikom: 'S.I.Kom.',
  mikom: 'M.I.Kom.',
  skm: 'S.K.M.',
  mkm: 'M.K.M.',
  skep: 'S.Kep.',
  ns: 'Ns.',
  sgz: 'S.Gz.',
  sfarm: 'S.Farm.',
  apt: 'Apt.',
  sked: 'S.Ked.',
  sp: 'S.P.',
  mp: 'M.P.',
  stp: 'S.T.P.',
  mtp: 'M.T.P.',
  spt: 'S.Pt.',
  spi: 'S.Pi.',
  shut: 'S.Hut.',
  sstat: 'S.Stat.',
  smat: 'S.Mat.',
  sfis: 'S.Fis.',
  skim: 'S.Kim.',
  sbio: 'S.Bio.',
  sgeo: 'S.Geo.',
  sekom: 'S.E.Kom.',
  spog: 'Sp.OG.',
  sppd: 'Sp.PD.',
  spa: 'Sp.A.',
  spb: 'Sp.B.',
  spjp: 'Sp.JP.',
  spm: 'Sp.M.',
  spkk: 'Sp.KK.',
  sptht: 'Sp.THT.',
  spn: 'Sp.N.',
  spkj: 'Sp.KJ.',
  span: 'Sp.An.',
  mars: 'M.A.R.S.',
  mkes: 'M.Kes.',
  mkn: 'M.Kn.',
  amd: 'A.Md.',
  amdkom: 'A.Md.Kom.',
  amdpust: 'A.Md.Pust.',
  amdkep: 'A.Md.Kep.',
  amdkeb: 'A.Md.Keb.',
  amdak: 'A.Md.Ak.',
  amdab: 'A.Md.A.B.',
  ama: 'A.Ma.',
  amapd: 'A.Ma.Pd.',
  strkom: 'S.Tr.Kom.',
  strt: 'S.Tr.T.',
  strpar: 'S.Tr.Par.',
  strkeb: 'S.Tr.Keb.',
  strkep: 'S.Tr.Kep.',
  phd: 'Ph.D.',
  ba: 'B.A.',
  ma: 'M.A.',
  bsc: 'B.Sc.',
  msc: 'M.Sc.',
  mba: 'M.B.A.',
  med: 'M.Ed.',
  llm: 'LL.M.',
  mpa: 'M.P.A.',
};

// Gelar depan (ditempatkan sebelum nama, diakhiri titik + spasi, tanpa koma)
const LEADING_TITLES: Record<string, string> = {
  prof: 'Prof.',
  dr: 'Dr.',
  drg: 'drg.',
  drs: 'Drs.',
  dra: 'Dra.',
  ir: 'Ir.',
  h: 'H.',
  hj: 'Hj.',
  kh: 'K.H.',
  rr: 'Rr.',
  rm: 'R.M.',
  ra: 'R.A.',
  ray: 'R.Ay.',
};

function normalizeTrailingDegreeToken(rawToken: string): string | null {
  const cleaned = rawToken.trim().replace(/^[,;\s]+|[,;\s]+$/g, '');
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase().replace(/\s+/g, '');
  if (EXACT_DOTTED_DEGREES[lower]) {
    return EXACT_DOTTED_DEGREES[lower];
  }

  const stripped = lower.replace(/\./g, '');
  if (STRIPPED_DEGREES[stripped]) {
    return STRIPPED_DEGREES[stripped];
  }

  return null;
}

function titleCaseWord(word: string): string {
  if (!word) return word;
  // Preserve hyphens (e.g. Al-Farisi) while NOT capitalizing after apostrophe (Syu'aibul, Jami'atun, Nisa')
  return word
    .split('-')
    .map((part) => {
      if (!part) return part;
      const lower = part.toLowerCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('-');
}

function isAllCapsName(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length < 2) return false;
  return letters === letters.toUpperCase();
}

/**
 * Memformat nama beserta gelar akademik depan & belakang sesuai kaidah EYD V.
 */
export function formatNamaGelarEYD(rawName: string): string {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';

  // Pisahkan bagian nama utama dan bagian setelah koma pertama (kandidat gelar belakang)
  const commaIdx = trimmed.indexOf(',');
  let basePart = commaIdx >= 0 ? trimmed.slice(0, commaIdx).trim() : trimmed;
  const trailingRaw = commaIdx >= 0 ? trimmed.slice(commaIdx + 1).trim() : '';

  // Parse kandidat gelar belakang
  const formattedTrailing: string[] = [];
  let hasRecognizedTrailing = false;

  if (trailingRaw) {
    // Split by comma; juga antisipasi dua gelar dipisah spasi tanpa koma (mis. "S.Pd. M.Pd.")
    const commaSegments = trailingRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of commaSegments) {
      const direct = normalizeTrailingDegreeToken(seg);
      if (direct) {
        formattedTrailing.push(direct);
        hasRecognizedTrailing = true;
        continue;
      }

      // Cek apakah segmen berisi 2+ gelar dipisah spasi (mis. "S.Pd. M.Pd")
      const spaceTokens = seg.split(/\s+/).filter(Boolean);
      if (spaceTokens.length > 1 && spaceTokens.every((t) => normalizeTrailingDegreeToken(t) !== null)) {
        for (const t of spaceTokens) {
          formattedTrailing.push(normalizeTrailingDegreeToken(t)!);
        }
        hasRecognizedTrailing = true;
      } else {
        // Fallback: biarkan teks tidak dikenal tetap utuh (rapikan spasi saja)
        formattedTrailing.push(seg);
      }
    }
  }

  // Parse gelar depan pada basePart
  const baseWords = basePart.split(/\s+/).filter(Boolean);
  const leadingFormatted: string[] = [];
  let idx = 0;

  while (idx < baseWords.length - 1) {
    const rawW = baseWords[idx];
    const hasDot = rawW.endsWith('.');
    const stripped = rawW.toLowerCase().replace(/\./g, '');

    // Khusus "dr." (dokter) jika ditulis huruf kecil persis "dr."
    if (rawW === 'dr.') {
      leadingFormatted.push('dr.');
      idx++;
      continue;
    }

    // Gelar depan seperti Drs., Dra., Dr., Prof., Ir., H., Hj., K.H., Rr.
    // Untuk huruf tunggal "H" tanpa titik, hanya anggap gelar depan jika diikuti titik ("H.") atau sudah ada gelar lain
    if (LEADING_TITLES[stripped]) {
      const isSingleLetterNoDot = stripped.length === 1 && !hasDot;
      if (!isSingleLetterNoDot) {
        leadingFormatted.push(LEADING_TITLES[stripped]);
        idx++;
        continue;
      }
    }
    break;
  }

  const hasAcademicTitle = hasRecognizedTrailing || leadingFormatted.length > 0;

  // Jika tidak ada gelar sama sekali (mis. nama siswa murni "MEGA YUSIFA"), kembalikan apa adanya
  if (!hasAcademicTitle) {
    return trimmed;
  }

  // Proses kata-kata nama diri setelah gelar depan
  const remainingWords = baseWords.slice(idx);
  const shouldConvertCaps = isAllCapsName(remainingWords.join(' '));

  const formattedNameWords = remainingWords.map((word, wIdx) => {
    const isLastWord = wIdx === remainingWords.length - 1;

    // Singkatan inisial satu huruf (mis. "M." atau "P" / "S" sebelum koma gelar)
    if (/^[A-Za-z]\.?$/.test(word)) {
      const letter = word.charAt(0).toUpperCase();
      // Tambah titik jika memang sudah bertitik atau merupakan inisial tunggal di akhir sebelum gelar belakang
      if (word.endsWith('.') || (isLastWord && hasRecognizedTrailing)) {
        return `${letter}.`;
      }
      return letter;
    }

    // Singkatan nama umum dengan titik seperti "Moh.", "Moch.", "Muh.", "Abd.", "Ach."
    if (/^[A-Za-z]{2,5}\.$/.test(word)) {
      return titleCaseWord(word.slice(0, -1)) + '.';
    }

    if (shouldConvertCaps) {
      return titleCaseWord(word);
    }
    return word;
  });

  const fullNamePart = [...leadingFormatted, ...formattedNameWords].join(' ').trim();
  if (formattedTrailing.length > 0) {
    return `${fullNamePart}, ${formattedTrailing.join(', ')}`;
  }
  return fullNamePart;
}

/**
 * Memformat label kategori pengunjung secara ringkas (mengikuti tampilan presensi & riwayat).
 */
export function formatKategoriRingkas(jenis?: string): string {
  const j = (jenis || '').trim();
  if (!j) return 'Siswa';
  if (j === 'Tenaga Kependidikan' || j === 'Tendik') return 'Staff';
  return j;
}

/**
 * Memformat tanggal & waktu menjadi format ringkas untuk pill riwayat: "DD-MM-YYYY • HH:mm"
 */
export function formatTanggalJamRiwayat(tanggal?: string, waktuMasuk?: string): string {
  const timeStr = waktuMasuk ? waktuMasuk.slice(0, 5) : '--:--';
  if (!tanggal) return `-- • ${timeStr}`;
  const parts = tanggal.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]} • ${timeStr}`;
  }
  return `${tanggal} • ${timeStr}`;
}

const EYD_LOWERCASE_PARTICLES = new Set([
  'di', 'ke', 'dari', 'dan', 'atau', 'yang', 'pada', 'untuk', 'karena', 'dengan', 'dalam', 'bin', 'binti',
]);

const EYD_ACRONYMS: Record<string, string> = {
  rt: 'RT',
  rw: 'RW',
  nik: 'NIK',
  kk: 'KK',
  kps: 'KPS',
  kip: 'KIP',
  kks: 'KKS',
  pip: 'PIP',
  pkh: 'PKH',
  pns: 'PNS',
  tni: 'TNI',
  polri: 'Polri',
  bumn: 'BUMN',
  bumd: 'BUMD',
  asn: 'ASN',
  bri: 'BRI',
  bni: 'BNI',
  bca: 'BCA',
  bsi: 'BSI',
  btn: 'BTN',
  paud: 'PAUD',
  tk: 'TK',
  sd: 'SD',
  sdn: 'SDN',
  mi: 'MI',
  min: 'MIN',
  smp: 'SMP',
  smpn: 'SMPN',
  smpit: 'SMPIT',
  mts: 'MTs',
  mtsn: 'MTsN',
  mtss: 'MTsS',
  sma: 'SMA',
  sman: 'SMAN',
  smas: 'SMAS',
  smk: 'SMK',
  smkn: 'SMKN',
  ma: 'MA',
  man: 'MAN',
  mas: 'MAS',
  pkbm: 'PKBM',
  uptd: 'UPTD',
  nu: 'NU',
  it: 'IT',
  islam: 'Islam',
  kh: 'K.H.',
  hos: 'H.O.S.',
  akbp: 'AKBP',
  km: 'km',
  d1: 'D1',
  d2: 'D2',
  d3: 'D3',
  d4: 'D4',
  s1: 'S1',
  s2: 'S2',
  s3: 'S3',
  i: 'I',
  ii: 'II',
  iii: 'III',
  iv: 'IV',
  v: 'V',
  vi: 'VI',
  vii: 'VII',
  viii: 'VIII',
  ix: 'IX',
  x: 'X',
  xi: 'XI',
  xii: 'XII',
};

const EYD_ADDRESS_ABBR: Record<string, string> = {
  jl: 'Jl.',
  jln: 'Jl.',
  gg: 'Gg.',
  no: 'No.',
  dk: 'Dk.',
  ds: 'Ds.',
  kel: 'Kel.',
  kec: 'Kec.',
  kab: 'Kab.',
  prov: 'Prov.',
  perum: 'Perum.',
  kav: 'Kav.',
  kp: 'Kp.',
  kmp: 'Kp.',
  dsk: 'Ds.',
};

function formatSingleWordEYD(word: string, isFirstWord: boolean, isAddress: boolean): string {
  if (!word) return word;

  // Handle slash-separated tokens (e.g., PNS/TNI/Polri, Mobil/Bus, SMA/Sederajat, RT/RW)
  if (word.includes('/')) {
    return word
      .split('/')
      .map((seg, i) => formatSingleWordEYD(seg, isFirstWord && i === 0, isAddress))
      .join('/');
  }

  // Separate leading/trailing punctuation
  const match = word.match(/^([("']*)(.*?)([.,;:!?"')]*)$/);
  if (!match) return titleCaseWord(word);
  const [, lead, core, trail] = match;
  if (!core) return word;

  const lower = core.toLowerCase();

  if (isAddress && EYD_ADDRESS_ABBR[lower]) {
    return `${lead}${EYD_ADDRESS_ABBR[lower]}${trail.replace(/^\.+/, '')}`;
  }

  if (EYD_ACRONYMS[lower]) {
    const mapped = EYD_ACRONYMS[lower];
    const cleanTrail = mapped.endsWith('.') ? trail.replace(/^\.+/, '') : trail;
    return `${lead}${mapped}${cleanTrail}`;
  }

  if (!isFirstWord && EYD_LOWERCASE_PARTICLES.has(lower)) {
    return `${lead}${lower}${trail}`;
  }

  // Handle hyphenated words (e.g. Al-Islam, Pete-Pete)
  const formattedCore = core
    .split('-')
    .map((part) => {
      if (!part) return part;
      const pLow = part.toLowerCase();
      if (EYD_ACRONYMS[pLow]) return EYD_ACRONYMS[pLow];
      return pLow.charAt(0).toUpperCase() + pLow.slice(1);
    })
    .join('-');

  return `${lead}${formattedCore}${trail}`;
}

/**
 * Memformat nama siswa / orang sesuai kaidah EYD V (EYD depan / Title Case).
 * Mendukung gelar akademik depan/belakang, tanda hubung, dan tanda petik (Syu'aibul, Al-Farisi).
 */
export function formatNamaSiswaEYD(rawName: string): string {
  if (!rawName || typeof rawName !== 'string') return '';
  let cleaned = rawName.trim().replace(/`/g, "'").replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '-') return '';
  cleaned = cleaned.replace(/,{2,}/g, ',').replace(/\.{2,}/g, '.');

  // Jika mengandung gelar akademik, delegasikan ke formatNamaGelarEYD lalu pastikan Title Case
  if (/[,]|(?:^|\s)(?:dr|drg|drs|dra|prof|ir|h|hj|kh|rr)\./i.test(cleaned)) {
    const withTitle = formatNamaGelarEYD(cleaned);
    // Pastikan bagian nama sebelum koma juga Title Case bila terlanjur huruf kecil semua
    const commaIdx = withTitle.indexOf(',');
    const namePart = commaIdx >= 0 ? withTitle.slice(0, commaIdx) : withTitle;
    const titlePart = commaIdx >= 0 ? withTitle.slice(commaIdx) : '';
    const words = namePart.split(/\s+/).map((w, idx) => {
      if (/^(?:dr|drg|Dr|Drs|Dra|Prof|Ir|H|Hj|K\.H|Rr|R\.M|R\.A|R\.Ay)\.$/.test(w)) return w;
      if (idx > 0 && (w.toLowerCase() === 'bin' || w.toLowerCase() === 'binti')) return w.toLowerCase();
      if (/^[A-Za-z]\.$/.test(w)) return w.toUpperCase();
      return titleCaseWord(w);
    });
    return `${words.join(' ')}${titlePart}`.trim();
  }

  return cleaned
    .split(/\s+/)
    .map((w, idx) => {
      const low = w.toLowerCase();
      if (idx > 0 && (low === 'bin' || low === 'binti')) return low;
      if (/^[A-Za-z]\.$/.test(w)) return w.toUpperCase();
      if (/^(?:moh|moch|muh|abd|ach|m)\.?$/i.test(w) && w.endsWith('.')) {
        return titleCaseWord(w.slice(0, -1)) + '.';
      }
      return titleCaseWord(w);
    })
    .join(' ');
}

/**
 * Memformat frasa umum (pekerjaan, transportasi, jenis tinggal, dll.) sesuai kaidah EYD V (huruf kapital di awal kata).
 */
export function formatTeksEYD(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return '';
  const cleaned = rawText
    .trim()
    .replace(/`/g, "'")
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '-' || cleaned === '(tidak diisi)') return '';

  return cleaned
    .split(/\s+/)
    .map((w, idx) => formatSingleWordEYD(w, idx === 0, false))
    .join(' ');
}

/**
 * Memformat alamat, dusun, kelurahan, kecamatan sesuai EYD V.
 */
export function formatAlamatEYD(rawAddress: string): string {
  if (!rawAddress || typeof rawAddress !== 'string') return '';
  let cleaned = rawAddress
    .trim()
    .replace(/`/g, "'")
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '-') return '';

  // Rapikan pola "NO.19" -> "No. 19", "JL.RAYA" -> "Jl. Raya", "RT.02/RW.03" -> "RT 02/RW 03"
  cleaned = cleaned
    .replace(/\b(JL|JLN|GG|NO|DK|DS|KEL|KEC|KAB|PROV|PERUM|KAV)\.(\S)/gi, '$1. $2')
    .replace(/\bRT\.?\s*(\d+)\s*[/,]\s*RW\.?\s*(\d+)\b/gi, (_, rt, rw) => `RT ${rt.padStart(2, '0')}/RW ${rw.padStart(2, '0')}`)
    .replace(/\bRT\.?\s*(\d+)\b/gi, (_, rt) => `RT ${rt.padStart(2, '0')}`)
    .replace(/\bRW\.?\s*(\d+)\b/gi, (_, rw) => `RW ${rw.padStart(2, '0')}`);

  return cleaned
    .split(/\s+/)
    .map((w, idx) => formatSingleWordEYD(w, idx === 0, true))
    .join(' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*/g, ', ');
}

/**
 * Memformat nama sekolah asal sesuai EYD V (SMP, SMPN, SMPIT, MTsN, NU, Al-Islam, dll.).
 */
export function formatSekolahEYD(rawSchool: string): string {
  if (!rawSchool || typeof rawSchool !== 'string') return '';
  const cleaned = rawSchool
    .trim()
    .replace(/`/g, "'")
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '-') return '';

  return cleaned
    .split(/\s+/)
    .map((w, idx) => formatSingleWordEYD(w, idx === 0, false))
    .join(' ');
}

/**
 * Memformat rentang penghasilan Rupiah sesuai kaidah EYD V (tanpa titik/spasi setelah Rp, tanda pisah –).
 */
export function formatPenghasilanEYD(rawIncome: string): string {
  if (!rawIncome || typeof rawIncome !== 'string') return '';
  let s = rawIncome.trim().replace(/â€“|â€”|–|—/g, '–').replace(/\s+/g, ' ');
  if (!s || s === '-') return '';

  const low = s.toLowerCase();
  if (low.includes('tidak berpenghasilan')) return 'Tidak Berpenghasilan';
  if (low.includes('10.0000.000') || low.includes('10.000.000')) {
    if (s.startsWith('>')) return '> Rp10.000.000';
  }

  // Normalisasi angka dengan pemisah koma ribuan (1,000,000 -> 1.000.000) dan "Rp." / "Rp " -> "Rp"
  s = s.replace(/(\d),(\d{3})/g, '$1.$2').replace(/(\d),(\d{3})/g, '$1.$2');
  s = s.replace(/\bRp\.?\s*(\d)/gi, 'Rp$1');
  s = s.replace(/\s*[-–]\s*/g, ' – ');
  s = s.replace(/^<\s*Rp/i, '< Rp').replace(/^>\s*Rp/i, '> Rp');
  return s;
}

/**
 * Memformat nama agama sesuai EYD V (mis. "Katholik" -> "Katolik").
 */
export function formatAgamaEYD(rawAgama: string): string {
  if (!rawAgama || typeof rawAgama !== 'string') return '';
  const low = rawAgama.trim().toLowerCase();
  if (!low || low === '-') return '';
  if (low === 'islam') return 'Islam';
  if (low === 'kristen' || low === 'kristen protestan' || low === 'protestan') return 'Kristen';
  if (low === 'katolik' || low === 'katholik') return 'Katolik';
  if (low === 'hindu') return 'Hindu';
  if (low === 'buddha' || low === 'budha') return 'Buddha';
  if (low === 'konghucu' || low === 'khonghucu') return 'Khonghucu';
  return formatTeksEYD(rawAgama);
}

