import * as XLSX from 'xlsx';

export interface SheetExportData {
  sheetName: string;
  headers: string[];
  data: (string | number | boolean | null | undefined)[][];
}

/**
 * Export data array to Microsoft Excel (.xlsx) file
 */
export function exportToExcel(
  fileName: string,
  sheets: SheetExportData[]
): void {
  const wb = XLSX.utils.book_new();
  const MAX_EXCEL_CELL_LEN = 32700;

  const sanitizeCell = (val: string | number | boolean | null | undefined): string | number | boolean => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number' || typeof val === 'boolean') return val;
    const str = String(val);
    if (str.length > MAX_EXCEL_CELL_LEN) {
      if (str.startsWith('data:image/')) {
        return `[DATA GAMBAR BASE64 DISIMPAN DI DATABASE (${Math.round(str.length / 1024)} KB) - Gunakan Backup JSON untuk data gambar utuh]`;
      }
      return `${str.slice(0, MAX_EXCEL_CELL_LEN - 60)}... [DIPOTONG KARENA BATAS SEL EXCEL 32.767 KARAKTER]`;
    }
    return str;
  };

  sheets.forEach((sheet) => {
    const sanitizedHeaders = sheet.headers.map((h) => String(sanitizeCell(h)));
    const sanitizedRows = sheet.data.map((row) => row.map(sanitizeCell));

    // Combine headers and rows
    const aoa = [sanitizedHeaders, ...sanitizedRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Auto calculate column widths
    const colWidths = sanitizedHeaders.map((h, colIdx) => {
      let maxLen = h.toString().length;
      sanitizedRows.forEach((row) => {
        const val = row[colIdx];
        if (val !== undefined && val !== null) {
          maxLen = Math.max(maxLen, Math.min(val.toString().length, 80));
        }
      });
      return { wch: Math.min(Math.max(maxLen + 3, 10), 50) };
    });
    ws['!cols'] = colWidths;

    const cleanSheetName = (sheet.sheetName || 'Sheet')
      .replace(/[\\/?*[\]:]/g, '_')
      .slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);
  });

  const fullFileName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;

  // First try XLSX.writeFile which is SheetJS's battle-tested browser download engine
  try {
    XLSX.writeFile(wb, fullFileName, { bookType: 'xlsx' });
    return;
  } catch (err) {
    console.warn('XLSX.writeFile failed, falling back to Blob download:', err);
  }

  try {
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerFileDownload(blob, fullFileName);
  } catch (err) {
    console.error('exportToExcel failed:', err);
  }
}

/**
 * Universal browser-safe file download trigger
 */
export function triggerFileDownload(blob: Blob, fileName: string, fallbackDataUri?: string): void {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = fileName;
    a.setAttribute('download', fileName);
    a.target = '_self';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        if (a.parentNode) document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch {}
    }, 60000); // Keep alive 60s so browser download manager finishes
  } catch (err) {
    if (fallbackDataUri) {
      try {
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = fallbackDataUri;
        a.download = fileName;
        a.setAttribute('download', fileName);
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try {
            if (a.parentNode) document.body.removeChild(a);
          } catch {}
        }, 5000);
      } catch (e) {
        console.error('Download fallback failed:', e);
      }
    }
  }
}

/**
 * Export data to CSV with UTF-8 BOM
 */
export function exportToCSV(
  fileName: string,
  headers: string[],
  data: (string | number | boolean | null | undefined)[][]
): void {
  const escapeCell = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = val.toString().replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvRows = [
    headers.map(escapeCell).join(','),
    ...data.map((row) => row.map(escapeCell).join(',')),
  ];

  const fullFileName = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  const csvContent = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const fallbackUri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);

  triggerFileDownload(blob, fullFileName, fallbackUri);
}

/**
 * Export multiple sheets/tables into a single unified CSV file with UTF-8 BOM
 */
export function exportMultiSheetToCSV(
  fileName: string,
  sheets: SheetExportData[]
): void {
  const escapeCell = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = val.toString().replace(/"/g, '""');
    return `"${str}"`;
  };

  const sections: string[] = [];
  sheets.forEach((sheet) => {
    const headerLine = [escapeCell('TABEL'), ...sheet.headers.map(escapeCell)].join(',');
    const dataLines = sheet.data.map((row) =>
      [escapeCell(sheet.sheetName), ...row.map(escapeCell)].join(',')
    );
    sections.push(headerLine, ...dataLines, '');
  });

  const fullFileName = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  const csvContent = '\uFEFF' + sections.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const fallbackUri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);

  triggerFileDownload(blob, fullFileName, fallbackUri);
}

/**
 * Standard 20-Column Member / Student Upload Headers & Sample Data
 */
export const MEMBER_TEMPLATE_HEADERS = [
  'Nomor Anggota',
  'NIS',
  'NISN',
  'Nama',
  'Jenis Anggota',
  'Kelas',
  'No Absen',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Email',
  'Foto',
  'ALAMAT',
  'NO_HP',
  'JENIS_KELAMIN',
  'Status',
  'Wali Kelas',
  'Guru BK',
  'Tanggal Daftar',
  'Masa Berlaku',
  'Tahun Ajaran',
];

export const MEMBER_TEMPLATE_SAMPLES: (string | number)[][] = [
  [
    'AGT-000001',
    '12410',
    '0081234561',
    'Ahmad Rizky Pratama',
    'Siswa',
    'X-A',
    '01',
    'Kudus',
    '2008-05-15',
    'ahmad.rizky@sman1kudus.sch.id',
    'https://drive.google.com/open?id=CONTOH_FOTO_1',
    'Jl. Menara Kudus No. 12, Kauman',
    '081234567890',
    'L',
    'AKTIF',
    'Dra. Hj. Sri Rahayu, M.Pd.',
    'Siti Aminah, S.Pd.',
    '2025-07-14',
    '2028-06-30',
    '2025/2026',
  ],
  [
    'AGT-000002',
    '12411',
    '0081234562',
    'Bunga Citra Lestari',
    'Siswa',
    'XI MIPA 1',
    '02',
    'Semarang',
    '2007-08-20',
    'bunga.citra@sman1kudus.sch.id',
    'https://drive.google.com/open?id=CONTOH_FOTO_2',
    'Jl. Sunan Muria No. 45, Demaan',
    '081234567891',
    'P',
    'AKTIF',
    'Drs. H. Mulyono, M.Si.',
    'Siti Aminah, S.Pd.',
    '2024-07-15',
    '2027-06-30',
    '2025/2026',
  ],
  [
    'AGT-000003',
    '19750810 199903 2 004',
    '',
    'Dra. Hj. Sri Rahayu, M.Pd.',
    'Guru',
    '-',
    '',
    'Kudus',
    '1975-08-10',
    'sri.rahayu@sman1kudus.sch.id',
    '',
    'Perum Kudus Permai Blok B-08',
    '081234567892',
    'P',
    'AKTIF',
    '-',
    '-',
    '2024-07-15',
    '2030-06-30',
    '2025/2026',
  ],
  [
    'AGT-000004',
    '19880312 201201 1 007',
    '',
    'Bambang Sutrisno, S.Kom.',
    'Tenaga Kependidikan',
    '-',
    '',
    'Pati',
    '1988-03-12',
    'bambang.s@sman1kudus.sch.id',
    '',
    'Jl. Pemuda No. 15, Kudus',
    '081234567893',
    'L',
    'AKTIF',
    '-',
    '-',
    '2024-07-15',
    '2030-06-30',
    '2025/2026',
  ],
];

export interface MemberColumnIndexes {
  nomorAnggotaCol: number;
  nisCol: number;
  nisnCol: number;
  namaCol: number;
  jenisCol: number;
  kelasCol: number;
  noAbsenCol: number;
  tempatLahirCol: number;
  tanggalLahirCol: number;
  emailCol: number;
  fotoCol: number;
  alamatCol: number;
  noHpCol: number;
  jkCol: number;
  statusCol: number;
  waliKelasCol: number;
  guruBkCol: number;
  tanggalDaftarCol: number;
  masaBerlakuCol: number;
  tahunAjaranCol: number;
  hasAnyBiodataCol: boolean;
}

/**
 * Collision-free column matcher for member Excel/CSV uploads.
 * Trims leading/trailing spaces (e.g. " ALAMAT") and checks exact normalized headers first
 * so NIS never collides with NISN, Nama never collides with Nomor Anggota, and Kelas never collides with Wali Kelas.
 */
export function findMemberColumnIndexes(headers: string[]): MemberColumnIndexes {
  const normHeaders = headers.map((h) =>
    String(h || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
  );

  const findCol = (
    exactMatches: string[],
    partialMatches: string[] = [],
    excludeSubstrings: string[] = []
  ): number => {
    const exactIdx = normHeaders.findIndex((h) => exactMatches.includes(h));
    if (exactIdx !== -1) return exactIdx;
    if (partialMatches.length === 0) return -1;
    return normHeaders.findIndex(
      (h) =>
        h.length > 0 &&
        !excludeSubstrings.some((ex) => h.includes(ex)) &&
        partialMatches.some((p) => h.includes(p))
    );
  };

  const nomorAnggotaCol = findCol(
    ['NOMOR_ANGGOTA', 'NO_ANGGOTA', 'ID_ANGGOTA', 'KODE_ANGGOTA'],
    ['NOMOR_ANGGOTA', 'NO_ANGGOTA']
  );
  const nisCol = findCol(
    ['NIS', 'NIP', 'NIS_NIP', 'NOMOR_INDUK', 'NO_INDUK'],
    ['NIS_NIP', 'NOMOR_INDUK', 'NO_INDUK', 'NIP'],
    ['NISN']
  );
  const nisnCol = findCol(
    ['NISN', 'NO_NISN', 'NOMOR_INDUK_SISWA_NASIONAL'],
    ['NISN']
  );
  const namaCol = findCol(
    ['NAMA', 'NAMA_LENGKAP', 'NAMA_ANGGOTA', 'NAMA_SISWA', 'NAMA_PESERTA_DIDIK'],
    ['NAMA'],
    ['WALI', 'GURU', 'AYAH', 'IBU', 'ORANG_TUA']
  );
  const jenisCol = findCol(
    ['JENIS_ANGGOTA', 'KATEGORI', 'KATEGORI_ANGGOTA', 'TIPE', 'TIPE_ANGGOTA'],
    ['JENIS_ANGGOTA', 'KATEGORI', 'TIPE'],
    ['KELAMIN']
  );
  const kelasCol = findCol(
    ['KELAS', 'KELAS_UNIT', 'ROMBEL', 'UNIT', 'TINGKAT'],
    ['KELAS', 'ROMBEL', 'TINGKAT', 'UNIT'],
    ['WALI']
  );
  const noAbsenCol = findCol(
    ['NO_ABSEN', 'NOMOR_ABSEN', 'ABSEN', 'NO_URUT'],
    ['ABSEN']
  );
  const tempatLahirCol = findCol(
    ['TEMPAT_LAHIR', 'TMP_LAHIR', 'KOTA_LAHIR', 'TMPAT_LAHIR'],
    ['TEMPAT_LAHIR', 'TMP_LAHIR', 'KOTA_LAHIR', 'TEMPAT'],
    ['TINGGAL']
  );
  const tanggalLahirCol = findCol(
    ['TANGGAL_LAHIR', 'TGL_LAHIR', 'TGL_LHR', 'DOB', 'TANGGAL_LHR'],
    ['TANGGAL_LAHIR', 'TGL_LAHIR', 'TGL_LHR', 'DOB']
  );
  const emailCol = findCol(
    ['EMAIL', 'E_MAIL', 'SUREL', 'MAIL'],
    ['EMAIL', 'SUREL', 'MAIL']
  );
  const fotoCol = findCol(
    ['FOTO', 'LINK_FOTO', 'URL_FOTO', 'PASFOTO', 'PHOTO', 'IMAGE', 'GAMBAR'],
    ['FOTO', 'PHOTO', 'GAMBAR', 'IMAGE', 'LINK', 'URL', 'DRIVE']
  );
  const alamatCol = findCol(
    ['ALAMAT', 'ALAMAT_LENGKAP', 'ALAMAT_TINGGAL', 'DOMISILI'],
    ['ALAMAT', 'DOMISILI', 'TEMPAT_TINGGAL', 'JALAN']
  );
  const noHpCol = findCol(
    ['NO_HP', 'NO_WA', 'HP', 'WA', 'TELEPON', 'TELP', 'WHATSAPP', 'NO_TELP', 'NO_TELEPON', 'NO_HP_WA'],
    ['NO_HP', 'NO_WA', 'WHATSAPP', 'TELEPON', 'TELP', 'HP']
  );
  const jkCol = findCol(
    ['JENIS_KELAMIN', 'KELAMIN', 'JK', 'L_P', 'GENDER'],
    ['KELAMIN', 'GENDER', 'L_P']
  );
  const statusCol = findCol(
    ['STATUS', 'STATUS_ANGGOTA', 'STATUS_KEANGGOTAAN'],
    ['STATUS']
  );
  const waliKelasCol = findCol(
    ['WALI_KELAS', 'WALAS', 'NAMA_WALI_KELAS'],
    ['WALI_KELAS', 'WALAS']
  );
  const guruBkCol = findCol(
    ['GURU_BK', 'BK', 'KONSELOR', 'NAMA_GURU_BK'],
    ['GURU_BK', 'KONSELOR']
  );
  const tanggalDaftarCol = findCol(
    ['TANGGAL_DAFTAR', 'TGL_DAFTAR', 'TANGGAL_BERGABUNG', 'TGL_BERGABUNG'],
    ['TANGGAL_DAFTAR', 'TGL_DAFTAR', 'DAFTAR']
  );
  const masaBerlakuCol = findCol(
    ['MASA_BERLAKU', 'BERLAKU_HINGGA', 'TGL_BERLAKU', 'EXPIRED', 'EXPIRY'],
    ['MASA_BERLAKU', 'BERLAKU', 'EXPIRED']
  );
  const tahunAjaranCol = findCol(
    ['TAHUN_AJARAN', 'THN_AJARAN', 'TAPEL', 'TAHUN_PELAJARAN'],
    ['TAHUN_AJARAN', 'THN_AJARAN', 'TAPEL', 'TAHUN_PELAJARAN']
  );

  const hasAnyBiodataCol = [
    nomorAnggotaCol,
    nisnCol,
    jenisCol,
    noAbsenCol,
    tempatLahirCol,
    tanggalLahirCol,
    emailCol,
    alamatCol,
    noHpCol,
    jkCol,
    statusCol,
    waliKelasCol,
    guruBkCol,
    tanggalDaftarCol,
    masaBerlakuCol,
    tahunAjaranCol,
  ].some((idx) => idx !== -1);

  return {
    nomorAnggotaCol,
    nisCol,
    nisnCol,
    namaCol,
    jenisCol,
    kelasCol,
    noAbsenCol,
    tempatLahirCol,
    tanggalLahirCol,
    emailCol,
    fotoCol,
    alamatCol,
    noHpCol,
    jkCol,
    statusCol,
    waliKelasCol,
    guruBkCol,
    tanggalDaftarCol,
    masaBerlakuCol,
    tahunAjaranCol,
    hasAnyBiodataCol,
  };
}

export function normalizeJenisAnggota(raw?: string): 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum' {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s.includes('siswa') || s.includes('peserta') || s.includes('murid') || s.includes('pelajar')) {
    return 'Siswa';
  }
  if (s.includes('guru') || s.includes('pendidik')) return 'Guru';
  if (s.includes('tendik') || s.includes('kependidikan') || s.includes('pegawai') || s.includes('karyawan') || s.includes('staf')) {
    return 'Tenaga Kependidikan';
  }
  if (s.includes('umum') || s.includes('tamu')) return 'Umum';
  return 'Siswa';
}

export function normalizeStatusAnggota(raw?: string): 'AKTIF' | 'NONAKTIF' | 'BLOKIR' {
  const s = String(raw || '').trim().toUpperCase();
  if (s.includes('BLOKIR') || s.includes('SUSPEND')) return 'BLOKIR';
  if (s.includes('NONAKTIF') || s.includes('NON AKTIF') || s.includes('TIDAK AKTIF') || s.includes('ALUMNI') || s.includes('LULUS')) {
    return 'NONAKTIF';
  }
  return 'AKTIF';
}

export function normalizeJenisKelamin(raw?: string): 'L' | 'P' {
  const s = String(raw || '').trim().toUpperCase();
  if (s.startsWith('P') || s.startsWith('W') || s === 'FEMALE' || s === 'F') return 'P';
  return 'L';
}

/**
 * Robust universal file download trigger:
 * 1. Hidden iframe navigation (preserves page, triggers browser download directly even in sandboxed iframes)
 * 2. Anchor click pointing to server attachment endpoint
 * 3. Client-side fallback via Blob
 */
export function triggerUniversalDownload(serverUrl: string, fileName: string, clientFallback: () => void): void {
  // Method 1: Hidden iframe navigation (best for attachments inside iframe sandbox)
  try {
    let iframe = document.getElementById('smasa_download_frame') as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'smasa_download_frame';
      iframe.style.position = 'fixed';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);
    }
    iframe.src = serverUrl;
  } catch (err) {
    console.warn('Iframe download error:', err);
  }

  // Method 2: Direct anchor tag click with target="_blank"
  try {
    const a = document.createElement('a');
    a.href = serverUrl;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        if (a.parentNode) document.body.removeChild(a);
      } catch {}
    }, 1500);
  } catch (err) {}

  // Method 3: Client-side blob generator fallback
  try {
    clientFallback();
  } catch (err) {}
}

export function downloadMemberTemplateExcel(): void {
  triggerUniversalDownload(
    '/api/templates/download?type=member_excel&format=xlsx',
    'Template_Biodata_Massal_Anggota_SMASA.xlsx',
    () => {
      exportToExcel('Template_Biodata_Massal_Anggota_SMASA', [
        { sheetName: 'Biodata Anggota', headers: MEMBER_TEMPLATE_HEADERS, data: MEMBER_TEMPLATE_SAMPLES },
      ]);
    }
  );
}

export function downloadMemberTemplateCSV(): void {
  triggerUniversalDownload(
    '/api/templates/download?type=member_csv&format=csv',
    'Template_Biodata_Massal_Anggota_SMASA.csv',
    () => {
      exportToCSV('Template_Biodata_Massal_Anggota_SMASA', MEMBER_TEMPLATE_HEADERS, MEMBER_TEMPLATE_SAMPLES);
    }
  );
}

/**
 * Standard Book / Catalog Template
 */
export const BOOK_TEMPLATE_HEADERS = [
  'JUDUL_BUKU',
  'ISBN',
  'PENGARANG',
  'PENERBIT',
  'KLASIFIKASI_DDC',
  'TAHUN_TERBIT',
  'HARGA',
  'JUMLAH_EKSEMPLAR',
  'LOKASI_RAK',
  'SUMBER_PENGADAAN',
  'KONDISI',
  'COVER_BUKU',
];

export const BOOK_TEMPLATE_SAMPLES: (string | number)[][] = [
  [
    'Biologi Sel dan Genetika Molekuler SMA',
    '978-602-123-456-1',
    'Dr. Campbell',
    'Erlangga',
    '570',
    2024,
    85000,
    3,
    'RAK-04',
    'Dana BOS',
    'BAIK',
    'https://books.google.com/books/content?id=example1&printsec=frontcover&img=1&zoom=1',
  ],
  [
    'Matematika Diskrit Lanjut untuk Olimpiade',
    '978-602-987-654-2',
    'Prof. Rinaldi Munir',
    'Informatika',
    '510',
    2023,
    92000,
    2,
    'RAK-04',
    'Dana BOS',
    'BAIK',
    'https://books.google.com/books/content?id=example2&printsec=frontcover&img=1&zoom=1',
  ],
  [
    'Sosiologi Masyarakat Indonesia Modern',
    '978-602-555-111-9',
    'Kun Maryati',
    'Esis',
    '301',
    2024,
    75000,
    2,
    'RAK-03',
    'Pembelian',
    'BAIK',
    '',
  ],
];

export function downloadBookTemplateExcel(): void {
  triggerUniversalDownload(
    '/api/templates/download?type=book_excel&format=xlsx',
    'Template_Import_Katalog_Buku_SMASA.xlsx',
    () => {
      exportToExcel('Template_Import_Katalog_Buku_SMASA', [
        { sheetName: 'Katalog Buku', headers: BOOK_TEMPLATE_HEADERS, data: BOOK_TEMPLATE_SAMPLES },
      ]);
    }
  );
}

export function downloadBookTemplateCSV(): void {
  triggerUniversalDownload(
    '/api/templates/download?type=book_csv&format=csv',
    'Template_Import_Katalog_Buku_SMASA.csv',
    () => {
      exportToCSV('Template_Import_Katalog_Buku_SMASA', BOOK_TEMPLATE_HEADERS, BOOK_TEMPLATE_SAMPLES);
    }
  );
}

/**
 * Parse an uploaded file that could be .xlsx, .xls, or .csv
 */
export async function parseUploadedFile(
  file: File
): Promise<{ headers: string[]; rows: string[][]; totalRows: number }> {
  const isCsv = file.name.toLowerCase().endsWith('.csv');

  if (isCsv) {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 1) {
      throw new Error('File CSV kosong.');
    }

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += char;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const headers = parseLine(lines[0]);
    const rows = lines.slice(1).map(parseLine);
    return { headers, rows, totalRows: rows.length };
  } else {
    // Excel file
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Tidak ada sheet di dalam file Excel.');
    }
    const ws = wb.Sheets[firstSheetName];
    const aoa = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 });

    if (aoa.length === 0) {
      throw new Error('Sheet Excel kosong.');
    }

    const headers = (aoa[0] || []).map((h) => (h ? h.toString().trim() : ''));
    const rows = aoa.slice(1).map((row) => (row || []).map((cell) => (cell !== undefined && cell !== null ? cell.toString().trim() : '')));

    return { headers, rows, totalRows: rows.length };
  }
}
