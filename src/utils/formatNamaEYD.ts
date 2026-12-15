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
