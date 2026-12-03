import { db } from './db';
import { parseRawSmasaLine, formatDriveCoverUrl, RawSmasaBook } from './smasaCatalogSync';

/**
 * Synchronize books from raw CSV text into database
 */
export function syncSmasaCatalogFromCsv(csvText: string): {
  booksAdded: number;
  exemplarsAdded: number;
  skipped: number;
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const batchRows: Array<{
    judul: string;
    isbn?: string;
    pengarang?: string;
    penerbit?: string;
    klasifikasiDdc?: string;
    kategori?: string;
    tahunTerbit?: number;
    coverUrl?: string;
    sumber?: string;
    harga?: number;
    keterangan?: string;
    jumlahEksemplar?: number;
    lokasiRak?: string;
  }> = [];

  for (const line of lines) {
    const parsed = parseRawSmasaLine(line);
    if (!parsed) continue;

    let ddcCode = parsed.ddc;
    const ddcMatch = parsed.klasifikasi.match(/^(\d{3})/);
    if (ddcMatch) {
      ddcCode = ddcMatch[1];
    } else if (!ddcCode || ddcCode === '-' || ddcCode.startsWith('C.')) {
      ddcCode = '800';
    }

    let kategoriName = 'Buku Teks Pelajaran';
    if (parsed.klasifikasi.includes('Sastra') || parsed.klasifikasi.includes('Fiksi')) {
      kategoriName = 'Fiksi';
    } else if (parsed.klasifikasi.includes('Sosial')) {
      kategoriName = 'Sosial';
    } else if (parsed.klasifikasi.includes('Murni') || parsed.klasifikasi.includes('Sains') || parsed.klasifikasi.includes('Terapan')) {
      kategoriName = 'Sains';
    } else if (parsed.klasifikasi.includes('Agama')) {
      kategoriName = 'Agama';
    }

    const yearNum = parseInt(parsed.tahun, 10) || 2020;
    const count = Math.min(Math.max(parsed.jumlah || 1, 1), 20);

    batchRows.push({
      judul: parsed.judul.trim(),
      isbn: parsed.isbn.trim(),
      pengarang: parsed.pengarang.trim(),
      penerbit: parsed.penerbit.trim(),
      klasifikasiDdc: ddcCode,
      kategori: kategoriName,
      tahunTerbit: yearNum,
      coverUrl: parsed.coverUrl,
      sumber: 'Katalog SMASA Kudus',
      harga: 65000,
      keterangan: `Lokasi: ${parsed.rak}. Timestamp: ${parsed.timestamp}`,
      jumlahEksemplar: count,
      lokasiRak: parsed.rak.trim() || 'Rak Koleksi Utama',
    });
  }

  const res = db.importBooksAndExemplars(batchRows);
  return {
    booksAdded: res.booksAdded,
    exemplarsAdded: res.exemplarsAdded,
    skipped: res.skipped,
  };
}
