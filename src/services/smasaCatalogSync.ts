export interface RawSmasaBook {
  timestamp: string;
  judul: string;
  pengarang: string;
  tahun: string;
  penerbit: string;
  ddc: string;
  isbn: string;
  jumlah: number;
  rak: string;
  klasifikasi: string;
  coverUrl: string;
}

// Convert raw CSV line into structured item
export function parseRawSmasaLine(line: string): RawSmasaBook | null {
  if (!line || !line.trim()) return null;
  // Parse CSV line handling quotes
  const cols: string[] = [];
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
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += char;
    }
  }
  cols.push(cur.trim());

  if (cols.length < 2 || !cols[1] || cols[1] === 'JUDUL BUKU') return null;

  return {
    timestamp: cols[0] || '',
    judul: cols[1] || 'Buku SMASA',
    pengarang: cols[2] || 'Penulis SMASA',
    tahun: cols[3] || '2020',
    penerbit: cols[4] || 'Penerbit SMASA',
    ddc: cols[5] || '000',
    isbn: cols[6] && cols[6] !== '-' ? cols[6] : `SMASA-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    jumlah: parseInt(cols[7], 10) || 1,
    rak: cols[8] || 'Rak Koleksi',
    klasifikasi: cols[9] || '800 – Kesusastraan / Satra',
    coverUrl: cols[10] || '',
  };
}

// Helper to extract Google Drive direct view / thumbnail URL
export function formatDriveCoverUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  const match =
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1] && trimmed.includes('drive.google.com')) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w500`;
  }
  return trimmed;
}
