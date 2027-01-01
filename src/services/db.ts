import {
  Anggota,
  JenisAnggota,
  Buku,
  Denda,
  Eksemplar,
  Kategori,
  Kelas,
  KondisiBuku,
  Kunjungan,
  LogAktivitas,
  Peminjaman,
  PeminjamanItem,
  Penerbit,
  Pengarang,
  Pengembalian,
  Rak,
  RequestBuku,
  FeedbackLayanan,
  JenisFeedbackLayanan,
  StatusFeedbackLayanan,
  ReservasiBuku,
  Settings,
  StatusAnggota,
  StatusEksemplar,
  StatusRequestBuku,
  StatusReservasiBuku,
  Subjek,
  UlasanBuku,
  User,
  UserRole,
  RuangBacaReadLog,
  RuangBacaBookStat,
  CustomEbookRuangBaca,
  ChatPesan,
  ChatSession,
  KaryaSiswaGuru,
} from '../types';
import type { LibraryShardId } from './firebaseClient';
import { voiceNotifier } from '../utils/voiceNotifier';
import { parseRawSmasaLine, formatDriveCoverUrl } from './smasaCatalogSync';
import { generateDummyCoverDataUrl, hasRealBookCover } from '../components/BookCover';
import { getCuratedNonDriveCover } from '../data/curatedBookCovers';
import { formatNamaGelarEYD, formatNamaSiswaEYD } from '../utils/formatNamaEYD';
import { buildVisitMemberIndex, resolveVisitMemberSafely } from '../utils/memberNameMatch';
import {
  GURU_STAFF_PHOTO_SYNC_VERSION,
  SHARED_OFFICIAL_GURU_STAFF_PHOTO_IDS,
  getOfficialGuruStaffPhoto,
} from '../data/guruStaffPhotos';
import {
  STANDARD_KATEGORI,
  STANDARD_SUBJEK,
  classifyBookDetails,
  resolveBookKategoriId,
  resolveBookKategoriName,
} from '../utils/kategoriHelper';

const STORAGE_KEY = 'siperpus_smasa_db_v1';
const SETTINGS_KEY = 'siperpus_smasa_settings_v1';
const META_KEY = 'siperpus_smasa_meta_v1';

/**
 * Determine standard membership expiry date (YYYY-MM-DD) based on Jenis Anggota & Kelas:
 * - Kelas X   : 2029-06-30 (displayed as 30/06/2029)
 * - Kelas XI  : 2028-06-30 (displayed as 30/06/2028)
 * - Kelas XII : 2027-06-30 (displayed as 30/06/2027)
 */
export function getStudentExpiryByKelas(
  kelas?: string,
  jenisAnggota?: string,
  rombel?: string
): string {
  const raw = `${kelas || ''} ${rombel || ''}`.trim().toUpperCase();
  if (/\bXII\b|^XII[-.\s]|^12\b|^12[-.\s]/.test(raw)) {
    return '2027-06-30';
  }
  if (/\bXI\b|^XI[-.\s]|^11\b|^11[-.\s]/.test(raw)) {
    return '2028-06-30';
  }
  if (/\bX\b|^X[-.\s]|^10\b|^10[-.\s]/.test(raw)) {
    return '2029-06-30';
  }
  if (!jenisAnggota || jenisAnggota === 'Siswa') {
    return '2029-06-30';
  }
  if (jenisAnggota === 'Guru' || jenisAnggota === 'Tenaga Kependidikan') {
    return '2030-12-31';
  }
  return '2027-12-31';
}

/**
 * Format masaBerlaku date based on membership role and class grade:
 * - Kelas X   : 30 Juni 2029
 * - Kelas XI  : 30 Juni 2028
 * - Kelas XII : 30 Juni 2027
 * - Guru & Tendik : Sampai Purna Tugas
 * - Umum      : Ditentukan Admin (atau tanggal khusus dari admin)
 */
export function formatMasaBerlakuDisplay(
  masaBerlaku?: string,
  kelas?: string,
  jenisAnggota?: string,
  rombel?: string
): string {
  const normJenis = (jenisAnggota || '').trim().toLowerCase();
  const isTeacherOrStaff =
    normJenis === 'guru' ||
    normJenis === 'tenaga kependidikan' ||
    normJenis === 'tendik';
  const isUmum = normJenis === 'umum' || normJenis === 'tamu';

  if (isTeacherOrStaff) {
    return 'Sampai Purna Tugas';
  }

  if (isUmum) {
    const mb = (masaBerlaku || '').trim();
    if (
      mb &&
      !mb.startsWith('2027-12-31') &&
      !mb.startsWith('2030-12-31') &&
      !mb.startsWith('2028-12-31') &&
      !mb.startsWith('2029-06-30')
    ) {
      const isoMatch = mb.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) {
        const months = [
          'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
          'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
        ];
        const mIdx = parseInt(isoMatch[2], 10) - 1;
        return `${parseInt(isoMatch[3], 10)} ${months[mIdx] || isoMatch[2]} ${isoMatch[1]}`;
      }
      return mb;
    }
    return 'Ditentukan Admin';
  }

  // Siswa: Kelas X, XI, XII
  const rawKls = `${kelas || ''} ${rombel || ''}`.trim().toUpperCase();
  if (/\bXII\b|^XII[-.\s]|^12\b|^12[-.\s]/.test(rawKls)) {
    return '30 Juni 2027';
  }
  if (/\bXI\b|^XI[-.\s]|^11\b|^11[-.\s]/.test(rawKls)) {
    return '30 Juni 2028';
  }
  if (/\bX\b|^X[-.\s]|^10\b|^10[-.\s]/.test(rawKls)) {
    return '30 Juni 2029';
  }

  return '30 Juni 2029';
}

/**
 * Format tanggal persetujuan / titimangsa kartu anggota perpustakaan sesuai jenjang/role:
 * - Kelas X   : 13 Juli 2026 (Kudus, 13 Juli 2026)
 * - Kelas XI  : 14 Juli 2025 (Kudus, 14 Juli 2025)
 * - Kelas XII : 15 Juli 2024 (Kudus, 15 Juli 2024)
 * - Guru & Tendik : Sampai Purna Tugas
 * - Umum      : Ditentukan Admin
 */
export function getTanggalPersetujuanKartu(
  kelas?: string,
  jenisAnggota?: string,
  rombel?: string,
  kota: string = 'Kudus'
): { tanggalText: string; fullTitimangsa: string } {
  const normJenis = (jenisAnggota || '').trim().toLowerCase();
  const isTeacherOrStaff =
    normJenis === 'guru' ||
    normJenis === 'tenaga kependidikan' ||
    normJenis === 'tendik';
  const isUmum = normJenis === 'umum' || normJenis === 'tamu';

  if (isTeacherOrStaff) {
    return {
      tanggalText: '13 Juli 2026',
      fullTitimangsa: `${kota}, 13 Juli 2026`,
    };
  }

  if (isUmum) {
    return {
      tanggalText: 'Ditentukan Admin',
      fullTitimangsa: `${kota}, Ditentukan Admin`,
    };
  }

  // Siswa
  const rawKls = `${kelas || ''} ${rombel || ''}`.trim().toUpperCase();
  if (/\bXII\b|^XII[-.\s]|^12\b|^12[-.\s]/.test(rawKls)) {
    return {
      tanggalText: '15 Juli 2024',
      fullTitimangsa: `${kota}, 15 Juli 2024`,
    };
  }
  if (/\bXI\b|^XI[-.\s]|^11\b|^11[-.\s]/.test(rawKls)) {
    return {
      tanggalText: '14 Juli 2025',
      fullTitimangsa: `${kota}, 14 Juli 2025`,
    };
  }
  // Default Kelas X
  return {
    tanggalText: '13 Juli 2026',
    fullTitimangsa: `${kota}, 13 Juli 2026`,
  };
}

/**
 * Helper to determine identity label and display value based on member role:
 * - Siswa: NIS / NISN
 * - Guru & Tendik: NIP
 * - Umum: Identitas / No. Identitas
 */
export function getMemberCardIdentityInfo(anggota: Anggota): {
  idLabel: string;
  idValue: string;
} {
  const normJenis = (anggota.jenisAnggota || '').trim().toLowerCase();
  let rawNis =
    anggota.nisNip && anggota.nisNip.trim() !== '-' ? anggota.nisNip.trim() : '';
  let rawNisn =
    anggota.nisn && anggota.nisn.trim() !== '-' ? anggota.nisn.trim() : '';
  const rawNo =
    anggota.nomorAnggota && anggota.nomorAnggota.trim() !== '-'
      ? anggota.nomorAnggota.trim()
      : '';

  if (
    normJenis === 'guru' ||
    normJenis === 'tenaga kependidikan' ||
    normJenis === 'tendik'
  ) {
    return {
      idLabel: 'NIP',
      idValue: rawNis || rawNo || '-',
    };
  }

  if (normJenis === 'umum' || normJenis === 'tamu') {
    return {
      idLabel: 'Identitas',
      idValue: rawNis || rawNisn || rawNo || '-',
    };
  }

  // Siswa: Format lengkap NIS / NISN (Contoh: 21805 / 0061234567)
  let effNis = rawNis;
  let effNisn = rawNisn;

  // Jika rawNis sudah berisi "21805 / 0061234567"
  if (effNis.includes('/')) {
    const parts = effNis.split('/').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      effNis = parts[0];
      if (!effNisn) effNisn = parts[1];
    }
  }

  // Lookup ke data akun pengguna bila NISN di data anggota belum lengkap
  if (!effNisn && typeof db !== 'undefined') {
    try {
      const users = (db as any).state?.users || db.getState?.()?.users;
      if (Array.isArray(users)) {
        const matched = users.find(
          (u: any) =>
            (u.anggotaId && u.anggotaId === anggota.id) ||
            (u.nisNip && (u.nisNip === effNis || u.nisNip === anggota.nisNip)) ||
            (u.username && (u.username === effNis || u.username === anggota.nomorAnggota)) ||
            (u.nama && u.nama.toLowerCase() === (anggota.nama || '').toLowerCase())
        );
        if (matched?.nisn) effNisn = matched.nisn.trim();
        if (!effNis && matched?.nisNip) effNis = matched.nisNip.trim();
      }
    } catch {}
  }

  const finalNis = effNis || rawNo || '-';
  const finalNisn = effNisn || '';

  return {
    idLabel: finalNisn ? 'NIS / NISN' : 'NIS',
    idValue: finalNisn ? `${finalNis} / ${finalNisn}` : finalNis,
  };
}

/**
 * Standardize dates in DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD into YYYY-MM-DD for form inputs and consistency.
 */
export function normalizeDateInput(val: string | undefined | null): string {
  if (!val) return '';
  const trimmed = String(val).trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }
  const ymdMatch = trimmed.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}

export interface DatabaseState {
  users: User[];
  currentUser: User | null;
  settings: Settings;
  anggota: Anggota[];
  kelas: Kelas[];
  buku: Buku[];
  eksemplar: Eksemplar[];
  pengarang: Pengarang[];
  penerbit: Penerbit[];
  kategori: Kategori[];
  subjek: Subjek[];
  rak: Rak[];
  peminjaman: Peminjaman[];
  pengembalian: Pengembalian[];
  denda: Denda[];
  kunjungan: Kunjungan[];
  requestBuku: RequestBuku[];
  feedbackLayanan?: FeedbackLayanan[];
  reservasiBuku: ReservasiBuku[];
  ulasanBuku: UlasanBuku[];
  chatPesan?: ChatPesan[];
  logs: LogAktivitas[];
  deletedRecords?: Record<string, Record<string, number>>;
  isDemoData: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  namaSekolah: 'SMA Negeri 1 Kudus',
  namaPerpustakaan: 'Perpustakaan SMA Negeri 1 Kudus',
  tagline: 'Bersinergi • Berinovasi • Berprestasi',
  npsn: '20317540',
  npp: '3319021E2000006',
  alamat: 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah, Kode Pos 59319',
  telepon: '0291-431368',
  email: 'perpustakaan@sma1kudus.sch.id',
  website: 'https://perpussmasaku.sch.id/',
  logoUrl: '',
  siteIconUrl: '/assets/aistudio/image_0dc2c5e9.png',
  kepalaSekolah: 'Nur Afifuddin, S.Pd., M.Pd.',
  nipKepalaSekolah: '19691119 199512 1 003',
  jabatanKepalaSekolah: 'Kepala SMA Negeri 1 Kudus',
  ttdKepalaSekolahUrl: '',
  stempelKepalaSekolahUrl: '',
  kepsekAktifDiSurat: false,
  kepsekTampilkanTtd: true,
  kepsekTampilkanStempel: true,
  kepsekTtdUkuran: 64,
  kepsekTtdOffsetX: 0,
  kepsekTtdOffsetY: 0,
  kepsekStempelUkuran: 72,
  kepsekStempelOffsetX: -28,
  kepsekStempelOffsetY: 0,
  kepalaPerpustakaan: 'Drs. Eko Nur Budi, M.Pd.',
  nipKepalaPerpustakaan: '19690921 199802 1 001',
  jabatanKepalaPerpustakaan: 'Kepala Perpustakaan',
  ttdKepalaPerpustakaanUrl: '',
  stempelKepalaPerpustakaanUrl: '',
  kepalaPerpusAktifDiSurat: true,
  kepalaPerpusTampilkanTtd: true,
  kepalaPerpusTampilkanStempel: true,
  kepalaPerpusTtdUkuran: 64,
  kepalaPerpusTtdOffsetX: 0,
  kepalaPerpusTtdOffsetY: 0,
  kepalaPerpusStempelUkuran: 72,
  kepalaPerpusStempelOffsetX: -28,
  kepalaPerpusStempelOffsetY: 0,
  pustakawan: 'Moch. Solikhin, A.Md.',
  nipPustakawan: '19800525 202521 1 065',
  petugasPenandatangan: [
    {
      id: 'petugas_1',
      jabatan: 'Pustakawan',
      nama: 'Moch. Solikhin, A.Md.',
      nip: '19800525 202521 1 065',
      ttdUrl: '',
      stempelUrl: '',
      aktifDiSurat: false,
      tampilkanTtd: true,
      tampilkanStempel: false,
      ttdUkuran: 64,
      ttdOffsetX: 0,
      ttdOffsetY: 0,
      stempelUkuran: 72,
      stempelOffsetX: -28,
      stempelOffsetY: 0,
    },
    {
      id: 'petugas_2',
      jabatan: 'Petugas',
      nama: 'Saiful Amri',
      nip: '19840824 202521 1 067',
      ttdUrl: '',
      stempelUrl: '',
      aktifDiSurat: false,
      tampilkanTtd: true,
      tampilkanStempel: false,
      ttdUkuran: 64,
      ttdOffsetX: 0,
      ttdOffsetY: 0,
      stempelUkuran: 72,
      stempelOffsetX: -28,
      stempelOffsetY: 0,
    },
    {
      id: 'petugas_3',
      jabatan: 'Petugas',
      nama: 'Rifa Irwan Sani, S.Pd.',
      nip: '19890210 202221 1 009',
      ttdUrl: '',
      stempelUrl: '',
      aktifDiSurat: false,
      tampilkanTtd: true,
      tampilkanStempel: false,
      ttdUkuran: 64,
      ttdOffsetX: 0,
      ttdOffsetY: 0,
      stempelUkuran: 72,
      stempelOffsetX: -28,
      stempelOffsetY: 0,
    },
  ],
  suratTampilkanTtdDigital: true,
  suratTampilkanStempelDigital: true,
  lamaPeminjamanHari: 7,
  maksimalBukuPinjam: 3,
  tarifDendaPerHari: 1000,
  toleransiKeterlambatanHari: 0,
  maksimalPerpanjangan: 1,
  dendaBukuRusak: 25000,
  dendaBukuHilang: 75000,
  formatNomorAnggota: 'AGT-{NUM}',
  formatNomorTransaksi: 'PJ-{YMD}-{NUM}',
  formatBarcode: 'EXP-{NUM}',
  googleSheetsUrl: '',
  googleAppsScriptUrl:
    'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec',
  kopInstansiAtas: 'PEMERINTAH PROVINSI JAWA TENGAH',
  kopDinas: 'DINAS PENDIDIKAN',
  kopNamaSekolah: 'SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS',
  kopSubUnit: 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR',
  kopAlamat: 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah,',
  kopKontak: 'Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368,',
  kopWebsite: 'http://sma1kudus.sch.id',
  kopEmail: 'sma1kds@yahoo.co.id',
  kopLogoKiriUrl: '',
  kopLogoKananUrl: '',
  kopTampilkanLogoKiri: true,
  kopTampilkanLogoKanan: true,
  kopTampilkanSubUnit: true,
  // Kustomisasi Kartu Tanda Anggota (KTA) Standar
  ktaHeaderSekolah: 'SMA NEGERI 1 KUDUS',
  ktaHeaderPerpus: 'PERPUSTAKAAN SEKOLAH',
  ktaTagline: 'Bersinergi • Berinovasi • Berprestasi',
  ktaInisialLogo: 'SMASA',
  ktaKotaTitimangsa: 'Kudus',
  ktaJabatanPenandatangan: 'Kepala Perpustakaan,',
  ktaNamaPenandatangan: 'Drs. Eko Nur Budi, M.Pd.',
  ktaNipPenandatangan: '19690921 199802 1 001',
  ktaJudulTataTertib: 'TATA TERTIB ANGGOTA PERPUSTAKAAN',
  ktaTataTertib: [
    'Kartu ini adalah bukti sah keanggotaan Perpustakaan SMA Negeri 1 Kudus dan wajib dibawa serta ditunjukkan saat berkunjung, membaca di tempat, maupun melakukan transaksi sirkulasi bahan pustaka.',
    'Kartu tanda anggota bersifat pribadi, tidak dapat dipinjamkan, dialihkan, atau dipindahtangankan kepada pihak lain dalam bentuk apapun demi keamanan data transaksi pemustaka.',
    'Peminjaman koleksi maksimal 3 eksemplar buku selama 7 hari kalender dan dapat diperpanjang secara mandiri melalui aplikasi atau konfirmasi langsung kepada petugas sirkulasi.',
    'Keterlambatan pengembalian buku pinjaman dikenakan sanksi denda administrasi sesuai peraturan tata tertib yang berlaku di lingkungan perpustakaan sekolah.',
    'Peminjam berkewajiban merawat keutuhan bahan pustaka; buku rusak, robek, tercoret, atau hilang wajib diganti dengan judul dan edisi yang sama atau senilai.',
    'Seluruh pemustaka wajib memelihara ketertiban, ketenangan, kebersihan, serta kesopanan di seluruh area perpustakaan fisik maupun akses layanan ruang baca digital.',
    'Apabila kartu anggota hilang atau mengalami kerusakan fisik, pemustaka wajib segera melapor ke bagian layanan sirkulasi untuk penonaktifan dan penerbitan kartu pengganti.',
  ],
  ktaTeksFooter: 'KARTU ANGGOTA PERPUSTAKAAN',
  ktaWarnaTema: 'blue',
  ktaTemplate: 'klasik',
  ktaSumberBarcode: 'nisNip',
  ktaModeKode: 'barcode_dan_qr',
  ktaTampilkanQrCode: true,
  ktaBgImageUrl: '',
  ktaTampilkanFoto: true,
  ktaTampilkanNomorAnggota: true,
  ktaTampilkanMasaBerlaku: true,
  ktaTampilkanWatermark: true,
  // Kustomisasi Logo Web & Informasi Display Publik
  webLogoUrl: '',
  publikPengumumanRunning: 'Selamat Datang di Perpustakaan SMA Negeri 1 Kudus • Layanan Sirkulasi & Presensi Mandiri Tersedia • Harap Membawa Kartu Tanda Anggota (KTA) • Akses Koleksi Buku Pelajaran & Referensi Lengkap',
  publikTampilkanRunningText: true,
  publikHeroBadge: '',
  publikTampilkanHeroBadge: true,
  publikHeroJudul: 'Literasi Unggul',
  publikHeroSubjudul: 'untuk Masa Depan Cerah',
  publikHeroDeskripsi: 'Temukan ribuan koleksi buku pelajaran, ensiklopedia referensi, karya sastra, serta layanan mandiri peminjaman dan perpanjangan bagi seluruh warga sekolah.',
  publikHeroCaption: 'Langkah Kecil, Wawasan Luas',
  publikHeroBgUrl: '',
  publikHeroBgPosition: 'kanan',
  publikHeroOverlay: 'sedang',
  publikHeroShowSearch: true,
  publikHeroCtaUtamaLabel: 'Jelajahi Katalog OPAC',
  publikHeroCtaKeduaLabel: 'Ruang Baca Virtual',
  publikAboutImgUrl: '',
  publikJamLayanan: 'Senin - Kamis (07.00 - 15.30 WIB),\nJumat (07.00 - 14.00 WIB)',
  publikJamLayananDetail: 'Sabtu, Minggu & Hari Libur Nasional: Tutup',
  publikSambutan: 'Perpustakaan SMA Negeri 1 Kudus hadir sebagai pusat literasi dan inovasi pembelajaran digital bagi civitas akademika SMASA Kudus yang unggul dan berprestasi.',
  publikWhatsappHelpdesk: '081234567890',
  publikInstagram: '@perpus_smasakudus',
  publikTataTertib: [
    'Semua siswa, guru, dan tenaga kependidikan SMASA Kudus secara otomatis memiliki hak akses peminjaman koleksi.',
    'Peminjaman mandiri maksimal 3 eksemplar buku selama 7 hari kalender dan dapat diperpanjang 1 kali secara mandiri.',
    'Wajib menjaga ketertiban, kebersihan, dan kesopanan saat berkunjung ke ruangan perpustakaan.',
    'Keterlambatan pengembalian buku dikenakan denda sesuai ketentuan sekolah. Buku rusak atau hilang wajib diperbaiki atau diganti judul yang sama.',
  ],
  // Pengaturan Ruang Baca Virtual (Semua Fitur Aktif)
  ruangBacaAktif: true,
  ruangBacaWajibLogin: false,
  ruangBacaJudul: 'Ruang Baca Virtual & Perpustakaan E-Book Digital',
  ruangBacaSubjudul:
    'Koleksi buku elektronik terpadu dari SIBI Kemendikdasmen, Perpustakaan SMAN 2 PPU, E-Book Fiksi & Literasi UI Medan, serta Pustaka Rowland Pasaribu. Klik pada cover buku untuk langsung Membaca E-Book secara online atau Mengunduh PDF melalui link asli.',
  ruangBacaSumberUrl: 'https://buku.kemendikdasmen.go.id/',
  ruangBacaJenjangDefault: 'ALL',
  ruangBacaIzinkanBaca: true,
  ruangBacaIzinkanUnduh: true,
  ruangBacaTampilkanLinkSibi: true,
  ruangBacaDefaultViewer: 'gview',
  ruangBacaCustomBooks: [],
  ruangBacaExternalSources: [],
  // Pengaturan Tampilan Buku Tamu Publik (Bawaan Web vs Sematan Eksternal)
  bukuTamuMode: 'bawaan',
  bukuTamuEmbedUrl: '',
  bukuTamuEmbedDataUrl: '',
  bukuTamuEmbedJudul: 'Buku Tamu Digital Perpustakaan',
  bukuTamuEmbedDeskripsi:
    'Silakan isi formulir buku tamu perpustakaan di bawah ini untuk mencatat kehadiran Anda.',
  bukuTamuEmbedTinggi: 780,
  // Sinkronisasi 2 Arah Buku Tamu Bawaan Web (Tarik & Kirim ke Google Apps Script)
  bukuTamuGasUrl:
    'https://script.google.com/macros/s/AKfycbwJRbAzl9cQ0sRUqr4Cezg8joRZorydEtJFYL5EPaOIG5jjvJHMUXBRgdXMD97ccsZE/exec',
  bukuTamuGasAutoSync: true,
  // Sinkronisasi 2 Arah Sirkulasi (Peminjaman, Pengembalian, Denda) dengan Google Apps Script
  sirkulasiGasUrl:
    'https://script.google.com/macros/s/AKfycbyyUkp4iFyzY0JR-G_bZGkKxsf0OeUKGqhDZuX98QV930zfHah081QmkO0sQ1A-wm-_FA/exec',
  sirkulasiGasToken: '',
  sirkulasiGasAutoSync: true,
  // Integrasi Penyimpanan & Pencadangan Otomatis Google Drive
  googleDriveFolderId: '1nTBUeScfV969tCkI_nb8Aru4lviVKDxL',
  googleDriveFolderUrl: 'https://drive.google.com/drive/folders/1nTBUeScfV969tCkI_nb8Aru4lviVKDxL?usp=sharing',
  googleDriveAutoBackup: true,
  googleDriveAutoOrganize: true,
};

export const DEFAULT_BUKU_TAMU_GAS_URL =
  'https://script.google.com/macros/s/AKfycbwJRbAzl9cQ0sRUqr4Cezg8joRZorydEtJFYL5EPaOIG5jjvJHMUXBRgdXMD97ccsZE/exec';

export const DEFAULT_SIRKULASI_GAS_URL =
  'https://script.google.com/macros/s/AKfycbyyUkp4iFyzY0JR-G_bZGkKxsf0OeUKGqhDZuX98QV930zfHah081QmkO0sQ1A-wm-_FA/exec';

const INITIAL_USERS: User[] = [
  {
    id: 'USR-001',
    username: 'admin',
    password: 'admin123',
    nama: 'Administrator SMASA',
    role: 'ADMIN',
    email: 'admin.perpus@sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-01T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-002',
    username: 'pustakawan',
    password: 'pustakawan123',
    nama: 'Moch. Solikhin, A.Md',
    role: 'PETUGAS',
    email: 'solikhin.perpus@sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-02T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-003',
    username: 'kepsek',
    password: 'kepsek123',
    nama: 'Nur Afifuddin, S.Pd.,M.Pd.',
    role: 'PIMPINAN',
    email: 'kepala.sekolah@sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-02T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-004',
    username: '21805',
    password: '0061234567',
    nama: 'Muhammad Arya Pratama',
    role: 'SISWA',
    anggotaId: 'AGT-000001',
    nisNip: '21805',
    nisn: '0061234567',
    kelas: 'XII IPS 1',
    email: 'arya.pratama@siswa.sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-03T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-005',
    username: '197503122001121002',
    password: '197503122001121002',
    nama: 'Budi Santoso, S.Pd.',
    role: 'GURU',
    anggotaId: 'AGT-000003',
    nisNip: '19750312 200112 1 002',
    kelas: 'Guru Fisika',
    email: 'budi.santoso@guru.sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-03T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-006',
    username: '198204152008012007',
    password: '198204152008012007',
    nama: 'Siti Rohmah, A.Md.',
    role: 'TENDIK',
    anggotaId: 'AGT-000005',
    nisNip: '19820415 200801 2 007',
    kelas: 'Tata Usaha',
    email: 'siti.rohmah@tendik.sman1kudus.sch.id',
    status: 'AKTIF',
    createdAt: '2026-01-03T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
  {
    id: 'USR-007',
    username: 'tamu',
    password: 'tamu123',
    nama: 'Hendro Wicaksono (Umum)',
    role: 'TAMU',
    anggotaId: 'AGT-000006',
    nisNip: 'TMU-001',
    kelas: 'Pemustaka Umum',
    email: 'hendro.wicaksono@alumni.id',
    status: 'AKTIF',
    createdAt: '2026-01-03T08:00:00Z',
    lastLogin: new Date().toISOString(),
  },
];

const INITIAL_KELAS: Kelas[] = [
  { id: 'KLS-01', namaKelas: 'X-A', tingkat: 'X', jurusan: 'MIPA', waliKelas: 'Budi Santoso, S.Pd.' },
  { id: 'KLS-02', namaKelas: 'X-B', tingkat: 'X', jurusan: 'MIPA', waliKelas: 'Ratna Dewi, M.Pd.' },
  { id: 'KLS-04', namaKelas: 'XI IPS 1', tingkat: 'XI', jurusan: 'IPS', waliKelas: 'Sri Wahyuni, S.Pd.' },
  { id: 'KLS-06', namaKelas: 'XII IPS 1', tingkat: 'XII', jurusan: 'IPS', waliKelas: 'Sutrisno, M.Si.' },
];

const INITIAL_KATEGORI: Kategori[] = STANDARD_KATEGORI.map((k) => ({
  id: k.id,
  nama: k.nama,
  kode: k.kode,
}));

const INITIAL_SUBJEK: Subjek[] = STANDARD_SUBJEK.map((s) => ({
  id: s.id,
  nama: s.nama,
  kodeDdc: s.kodeDdc,
}));

const INITIAL_RAK: Rak[] = [
  { id: 'RAK-01', kodeRak: 'R-01', namaRak: 'Rak Koleksi 000-200', lokasi: 'Lantai 1 Sayap Barat', keterangan: 'Komputer, Agama, Psikologi' },
  { id: 'RAK-02', kodeRak: 'R-02', namaRak: 'Rak Koleksi 300-400', lokasi: 'Lantai 1 Sayap Tengah', keterangan: 'Ilmu Sosial & Bahasa' },
  { id: 'RAK-03', kodeRak: 'R-03', namaRak: 'Rak Koleksi 500-600', lokasi: 'Lantai 1 Sayap Timur', keterangan: 'MIPA, Fisika, Biologi, Kedokteran' },
  { id: 'RAK-04', kodeRak: 'R-04', namaRak: 'Rak Koleksi 700-800', lokasi: 'Lantai 2 Sayap Barat', keterangan: 'Seni, Novel, Puisi, Fiksi' },
  { id: 'RAK-05', kodeRak: 'R-05', namaRak: 'Rak Koleksi 900', lokasi: 'Lantai 2 Sayap Timur', keterangan: 'Sejarah Indonesia & Dunia' },
  { id: 'RAK-06', kodeRak: 'R-REF', namaRak: 'Rak Referensi', lokasi: 'Lantai 1 Meja Sirkulasi', keterangan: 'Kamus, Ensiklopedia (Hanya baca di tempat)' },
];

const INITIAL_PENGARANG: Pengarang[] = [
  { id: 'PNG-01', nama: 'Prof. Dr. Sartono Kartodirdjo', asal: 'Indonesia', keterangan: 'Sejarawan terkemuka Indonesia' },
  { id: 'PNG-02', nama: 'Pramoedya Ananta Toer', asal: 'Indonesia', keterangan: 'Sastrawan legendaris' },
  { id: 'PNG-03', nama: 'Halliday & Resnick', asal: 'Amerika Serikat', keterangan: 'Fisikawan dasar' },
  { id: 'PNG-04', nama: 'Andrea Hirata', asal: 'Indonesia', keterangan: 'Penulis Laskar Pelangi' },
  { id: 'PNG-05', nama: 'Dra. Sri Lestari, M.Pd.', asal: 'Indonesia', keterangan: 'Pendidik Kimia SMA' },
];

const INITIAL_PENERBIT: Penerbit[] = [
  { id: 'PNB-01', nama: 'Pusat Kurikulum dan Perbukuan Kemendikbud', kota: 'Jakarta' },
  { id: 'PNB-02', nama: 'Gramedia Pustaka Utama', kota: 'Jakarta' },
  { id: 'PNB-03', nama: 'Erlangga', kota: 'Jakarta' },
  { id: 'PNB-04', nama: 'Bentang Pustaka', kota: 'Yogyakarta' },
  { id: 'PNB-05', nama: 'Penerbit ITB Press', kota: 'Bandung' },
];

const INITIAL_BUKU: Buku[] = [
  {
    id: 'BK-000001',
    isbn: '978-602-244-325-4',
    judul: 'Sejarah Indonesia untuk SMA/MA Kelas XI',
    subjudul: 'Kurikulum Merdeka Edisi Revisi',
    pengarangId: 'PNG-01',
    penerbitId: 'PNB-01',
    tahunTerbit: 2023,
    edisi: 'Cetakan ke-2',
    bahasa: 'Indonesia',
    kategoriId: 'KAT-01',
    subjekId: 'SBJ-10',
    klasifikasiDdc: '959.8',
    deskripsiFisik: 'xx, 280 hlm. : ilus. ; 25 cm',
    jumlahHalaman: 280,
    coverUrl: 'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Sejarah-BS-KLS-X-Cover.png',
    sumber: 'BOS Kinerja 2023',
    harga: 65000,
    keterangan: 'Buku teks wajib sejarah kelas XI SMASA',
    status: 'TERSEDIA',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'BK-000002',
    isbn: '978-602-298-500-1',
    judul: 'Fisika Dasar Prinsip dan Aplikasi Jilid 1',
    subjudul: 'Edisi Ketujuh',
    pengarangId: 'PNG-03',
    penerbitId: 'PNB-03',
    tahunTerbit: 2022,
    edisi: 'Edisi 7',
    bahasa: 'Indonesia',
    kategoriId: 'KAT-04',
    subjekId: 'SBJ-06',
    klasifikasiDdc: '530',
    deskripsiFisik: 'xviii, 460 hlm. : tab., graf. ; 28 cm',
    jumlahHalaman: 460,
    coverUrl: 'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Fisika-BS-KLS-XI-Cover.png',
    sumber: 'Pengadaan APBD Sekolah',
    harga: 185000,
    keterangan: 'Buku pengayaan dan olimpiade fisika',
    status: 'TERSEDIA',
    createdAt: '2026-01-11T10:00:00Z',
    updatedAt: '2026-01-11T10:00:00Z',
  },
  {
    id: 'BK-000003',
    isbn: '978-979-1227-01-8',
    judul: 'Bumi Manusia (Tetralogi Buru 1)',
    subjudul: 'Sebuah Roman Pergerakan Nasional',
    pengarangId: 'PNG-02',
    penerbitId: 'PNB-02',
    tahunTerbit: 2021,
    edisi: 'Cetakan 38',
    bahasa: 'Indonesia',
    kategoriId: 'KAT-03',
    subjekId: 'SBJ-09',
    klasifikasiDdc: '813',
    deskripsiFisik: 'vi, 535 hlm. ; 20 cm',
    jumlahHalaman: 535,
    coverUrl: 'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Indonesia_BS_KLS_XII_Rev_Cover.PNG',
    sumber: 'Hibah Alumni SMASA Angkatan 95',
    harga: 120000,
    keterangan: 'Koleksi sastra kanon nasional',
    status: 'TERSEDIA',
    createdAt: '2026-01-12T11:00:00Z',
    updatedAt: '2026-01-12T11:00:00Z',
  },
  {
    id: 'BK-000004',
    isbn: '978-602-03-2478-4',
    judul: 'Laskar Pelangi',
    subjudul: 'Kisah 10 Laskar Masa Kecil Belitong',
    pengarangId: 'PNG-04',
    penerbitId: 'PNB-04',
    tahunTerbit: 2020,
    edisi: 'Cetakan 24',
    bahasa: 'Indonesia',
    kategoriId: 'KAT-03',
    subjekId: 'SBJ-09',
    klasifikasiDdc: '813',
    deskripsiFisik: 'xii, 529 hlm. ; 21 cm',
    jumlahHalaman: 529,
    coverUrl: 'https://upload.wikimedia.org/wikipedia/id/8/8e/Laskar_pelangi_sampul.jpg',
    sumber: 'BOS Reguler',
    harga: 89000,
    keterangan: 'Fiksi motivasi siswa',
    status: 'TERSEDIA',
    createdAt: '2026-01-12T13:00:00Z',
    updatedAt: '2026-01-12T13:00:00Z',
  },
  {
    id: 'BK-000005',
    isbn: '978-602-434-118-2',
    judul: 'Kimia untuk SMA/MA Kelas XII',
    subjudul: 'Kelompok Peminatan Matematika dan Ilmu Alam',
    pengarangId: 'PNG-05',
    penerbitId: 'PNB-03',
    tahunTerbit: 2023,
    edisi: 'Edisi Revisi 2020',
    bahasa: 'Indonesia',
    kategoriId: 'KAT-01',
    subjekId: 'SBJ-06',
    klasifikasiDdc: '540',
    deskripsiFisik: 'xii, 324 hlm. : ilus. ; 25 cm',
    jumlahHalaman: 324,
    coverUrl: 'https://static-sc.cloudapp.web.id/content/image/coverteks/coverkurikulum21/Kimia-BS-KLS-XI-Cover.png',
    sumber: 'BOS Reguler',
    harga: 95000,
    keterangan: 'Buku teks kimia lengkap latihan soal UTBK',
    status: 'TERSEDIA',
    createdAt: '2026-01-14T09:00:00Z',
    updatedAt: '2026-01-14T09:00:00Z',
  },
];

const INITIAL_EKSEMPLAR: Eksemplar[] = [
  {
    id: 'EXP-000001',
    bukuId: 'BK-000001',
    nomorInduk: 'EXP-000001',
    barcode: 'EXP-000001',
    rakId: 'RAK-05',
    tahunPengadaan: 2024,
    sumberPengadaan: 'BOS',
    harga: 65000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 1',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'EXP-000002',
    bukuId: 'BK-000001',
    nomorInduk: 'EXP-000002',
    barcode: 'EXP-000002',
    rakId: 'RAK-05',
    tahunPengadaan: 2024,
    sumberPengadaan: 'BOS',
    harga: 65000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 2',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'EXP-000003',
    bukuId: 'BK-000001',
    nomorInduk: 'EXP-000003',
    barcode: 'EXP-000003',
    rakId: 'RAK-05',
    tahunPengadaan: 2024,
    sumberPengadaan: 'BOS',
    harga: 65000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 3',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'EXP-000004',
    bukuId: 'BK-000002',
    nomorInduk: 'EXP-000004',
    barcode: 'EXP-000004',
    rakId: 'RAK-03',
    tahunPengadaan: 2023,
    sumberPengadaan: 'APBD',
    harga: 185000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 1',
    createdAt: '2026-01-11T10:00:00Z',
    updatedAt: '2026-01-11T10:00:00Z',
  },
  {
    id: 'EXP-000005',
    bukuId: 'BK-000002',
    nomorInduk: 'EXP-000005',
    barcode: 'EXP-000005',
    rakId: 'RAK-03',
    tahunPengadaan: 2023,
    sumberPengadaan: 'APBD',
    harga: 185000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 2',
    createdAt: '2026-01-11T10:00:00Z',
    updatedAt: '2026-01-11T10:00:00Z',
  },
  {
    id: 'EXP-000006',
    bukuId: 'BK-000003',
    nomorInduk: 'EXP-000006',
    barcode: 'EXP-000006',
    rakId: 'RAK-04',
    tahunPengadaan: 2023,
    sumberPengadaan: 'Hibah Alumni',
    harga: 120000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 1',
    createdAt: '2026-01-12T11:00:00Z',
    updatedAt: '2026-01-12T11:00:00Z',
  },
  {
    id: 'EXP-000007',
    bukuId: 'BK-000004',
    nomorInduk: 'EXP-000007',
    barcode: 'EXP-000007',
    rakId: 'RAK-04',
    tahunPengadaan: 2023,
    sumberPengadaan: 'BOS',
    harga: 89000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 1',
    createdAt: '2026-01-12T13:00:00Z',
    updatedAt: '2026-01-12T13:00:00Z',
  },
  {
    id: 'EXP-000008',
    bukuId: 'BK-000005',
    nomorInduk: 'EXP-000008',
    barcode: 'EXP-000008',
    rakId: 'RAK-03',
    tahunPengadaan: 2024,
    sumberPengadaan: 'BOS',
    harga: 95000,
    kondisi: 'BAIK',
    status: 'TERSEDIA',
    keterangan: 'Eksemplar 1',
    createdAt: '2026-01-14T09:00:00Z',
    updatedAt: '2026-01-14T09:00:00Z',
  },
];

const INITIAL_ANGGOTA: Anggota[] = [
  {
    id: 'AGT-000001',
    nomorAnggota: 'AGT-000001',
    nisNip: '21805',
    nisn: '0061234567',
    nama: 'Muhammad Arya Pratama',
    jenisAnggota: 'Siswa',
    kelas: 'XII IPS 1',
    rombel: 'XII IPS 1',
    jenisKelamin: 'L',
    tanggalLahir: '2008-05-14',
    alamat: 'Jl. Sunan Muria No. 12, Demaan, Kudus',
    noHp: '081234567890',
    email: 'arya.pratama@siswa.sman1kudus.sch.id',
    foto: '',
    tanggalDaftar: '2024-07-15',
    masaBerlaku: '2027-06-30',
    status: 'AKTIF',
    keterangan: 'Ketua OSIS SMA 1 Kudus',
    createdAt: '2024-07-15T08:00:00Z',
    updatedAt: '2024-07-15T08:00:00Z',
  },
  {
    id: 'AGT-000002',
    nomorAnggota: 'AGT-000002',
    nisNip: '21806',
    nisn: '0071234568',
    nama: 'Aisyah Putri Rahmadani',
    jenisAnggota: 'Siswa',
    kelas: 'XI IPS 1',
    rombel: 'XI IPS 1',
    jenisKelamin: 'P',
    tanggalLahir: '2009-02-21',
    alamat: 'Perumahan Graha Kudus Asri Blok C-4, Bae, Kudus',
    noHp: '081398765432',
    email: 'aisyah.putri@siswa.sman1kudus.sch.id',
    foto: '',
    tanggalDaftar: '2025-07-14',
    masaBerlaku: '2028-06-30',
    status: 'AKTIF',
    keterangan: 'Anggota KIR SMASA',
    createdAt: '2025-07-14T08:00:00Z',
    updatedAt: '2025-07-14T08:00:00Z',
  },
  {
    id: 'AGT-000003',
    nomorAnggota: 'AGT-000003',
    nisNip: '19750312 200112 1 002',
    nama: 'Budi Santoso, S.Pd.',
    jenisAnggota: 'Guru',
    kelas: '-',
    rombel: '-',
    jenisKelamin: 'L',
    tanggalLahir: '1975-03-12',
    alamat: 'Jl. Jepara No. 88, Purwosari, Kudus',
    noHp: '082155667788',
    email: 'budi.santoso@guru.sman1kudus.sch.id',
    foto: '',
    tanggalDaftar: '2020-01-05',
    masaBerlaku: '2030-12-31',
    status: 'AKTIF',
    keterangan: 'Guru Fisika & Wali Kelas X-A',
    createdAt: '2020-01-05T08:00:00Z',
    updatedAt: '2020-01-05T08:00:00Z',
  },
  {
    id: 'AGT-000004',
    nomorAnggota: 'AGT-000004',
    nisNip: '21807',
    nisn: '0081234569',
    nama: 'Bintang Ramadhan',
    jenisAnggota: 'Siswa',
    kelas: 'X-A',
    rombel: 'X-A',
    jenisKelamin: 'L',
    tanggalLahir: '2010-09-10',
    alamat: 'Jl. Kudus-Pati KM 4, Jekulo, Kudus',
    noHp: '085600112233',
    email: 'bintang.r@siswa.sman1kudus.sch.id',
    foto: '',
    tanggalDaftar: '2026-07-10',
    masaBerlaku: '2029-06-30',
    status: 'AKTIF',
    keterangan: 'Siswa baru kelas X',
    createdAt: '2026-07-10T08:00:00Z',
    updatedAt: '2026-07-10T08:00:00Z',
  },
  {
    id: 'AGT-000005',
    nomorAnggota: 'AGT-000005',
    nisNip: '19820415 200801 2 007',
    nama: 'Siti Rohmah, A.Md.',
    jenisAnggota: 'Tenaga Kependidikan',
    kelas: 'Tata Usaha',
    rombel: 'Tendik',
    jenisKelamin: 'P',
    tanggalLahir: '1982-04-15',
    alamat: 'Jl. Pemuda No. 15, Magersari, Kudus',
    noHp: '081299887766',
    email: 'siti.rohmah@tendik.sman1kudus.sch.id',
    foto: '',
    tanggalDaftar: '2021-03-01',
    masaBerlaku: '2031-12-31',
    status: 'AKTIF',
    keterangan: 'Staf Administrasi & Kepegawaian (Tendik)',
    createdAt: '2021-03-01T08:00:00Z',
    updatedAt: '2021-03-01T08:00:00Z',
  },
  {
    id: 'AGT-000006',
    nomorAnggota: 'AGT-000006',
    nisNip: 'TMU-001',
    nama: 'Hendro Wicaksono (Umum)',
    jenisAnggota: 'Umum',
    kelas: 'Pemustaka Tamu',
    rombel: 'Umum',
    jenisKelamin: 'L',
    tanggalLahir: '1995-11-20',
    alamat: 'Jl. Kyai Telingsing No. 4, Sunggingan, Kudus',
    noHp: '087811223344',
    email: 'hendro.wicaksono@alumni.id',
    foto: '',
    tanggalDaftar: '2026-01-15',
    masaBerlaku: '2027-01-15',
    status: 'AKTIF',
    keterangan: 'Pemustaka Tamu / Alumni Peneliti',
    createdAt: '2026-01-15T08:00:00Z',
    updatedAt: '2026-01-15T08:00:00Z',
  },
];

const INITIAL_ULASAN: UlasanBuku[] = [
  {
    id: 'REV-20261010-0001',
    bukuId: 'BK-000001',
    anggotaId: 'AGT-000001',
    nomorAnggota: 'AGT-000001',
    namaAnggota: 'Muhammad Arya Pratama',
    kelas: 'XII IPS 1',
    rating: 5,
    komentar: 'Buku ini sangat membantu memahami konsep pelajaran dengan bahasa yang lugas dan contoh soal aplikatif!',
    tanggal: '2026-10-10',
    createdAt: '2026-10-10T09:15:00Z',
  },
  {
    id: 'REV-20261011-0002',
    bukuId: 'BK-000001',
    anggotaId: 'AGT-000002',
    nomorAnggota: 'AGT-000002',
    namaAnggota: 'Siti Nurhaliza',
    kelas: 'XI MIPA 2',
    rating: 5,
    komentar: 'Sangat recommended untuk referensi tugas kelompok dan persiapan ujian sekolah. Kondisi buku fisik juga rapi.',
    tanggal: '2026-10-11',
    createdAt: '2026-10-11T13:40:00Z',
  },
  {
    id: 'REV-20261012-0003',
    bukuId: 'BK-000002',
    anggotaId: 'AGT-000004',
    nomorAnggota: 'AGT-000004',
    namaAnggota: 'Bintang Ramadhan',
    kelas: 'X-A',
    rating: 4,
    komentar: 'Kisah novelnya sangat inspiratif dan menyentuh hati. Sangat cocok dibaca santai di perpustakaan SMASA!',
    tanggal: '2026-10-12',
    createdAt: '2026-10-12T10:20:00Z',
  },
  {
    id: 'REV-20261013-0004',
    bukuId: 'BK-000003',
    anggotaId: 'AGT-000001',
    nomorAnggota: 'AGT-000001',
    namaAnggota: 'Muhammad Arya Pratama',
    kelas: 'XII IPS 1',
    rating: 5,
    komentar: 'Penyusunan materi runtut dan mudah dipahami untuk latihan mandiri. Nilai tugas saya meningkat berkat buku ini.',
    tanggal: '2026-10-13',
    createdAt: '2026-10-13T14:10:00Z',
  },
];

class DatabaseService {
  private state: DatabaseState;
  private listeners: (() => void)[] = [];
  private isLocked: boolean = false;
  private syncTimeout: any = null;
  private settingsSyncTimer: any = null;
  private lastAutoSettingsPushMs: number = 0;
  private firestoreTimeout: any = null;
  public isServerConnected: boolean = false;
  public lastServerSync: string | null = null;
  public isFirestoreConnected: boolean = false;
  public lastFirestoreSync: string | null = null;
  public firebaseAuthUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
  } | null = null;
  public isFirestoreSyncing: boolean = false;
  public lastFirestoreSyncError: string | null = null;
  private hasPendingPush: boolean = false;
  private lastLocalMutationTime: number = 0;
  private stateRevision: number = 0;
  private isSendingToServer: boolean = false;
  private isFullDatabaseLoaded: boolean = false;
  private hasAuthoritativeServerEmbedVisits: boolean = false;
  private fullDatabaseLoadPromise: Promise<boolean> | null = null;
  private pendingRemotePull: boolean = false;
  private pendingRemotePullTimer: any = null;
  private syncChannel: BroadcastChannel | null = null;
  private readonly syncClientId: string = `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  private isApplyingRemotePortalSync: boolean = false;
  private portalSyncTimer: any = null;
  private pendingPortalPatch: Partial<Settings> = {};
  private isPortalCommitInFlight: boolean = false;
  private realtimeShardUnsubs: Partial<Record<LibraryShardId, () => void>> = {};
  private hasAutoBackfilledCloudShards: boolean = false;
  private hasAutoBackfilledKaryaHtml: boolean = false;
  private portalSyncStatus: {
    state: 'idle' | 'saving' | 'saved' | 'synced' | 'conflict' | 'error';
    message: string;
    revision: number;
    updatedAt: number | null;
    updatedBy: string | null;
    cloudSynced: boolean;
  } = {
    state: 'idle',
    message: 'Siap disinkronkan',
    revision: 0,
    updatedAt: null,
    updatedBy: null,
    cloudSynced: false,
  };
  private firebaseClientMod: typeof import('./firebaseClient') | null = null;
  private firebaseClientPromise: Promise<typeof import('./firebaseClient')> | null = null;

  private async loadFirebaseClient(): Promise<typeof import('./firebaseClient')> {
    if (this.firebaseClientMod) return this.firebaseClientMod;
    if (!this.firebaseClientPromise) {
      this.firebaseClientPromise = import('./firebaseClient').then((mod) => {
        this.firebaseClientMod = mod;
        return mod;
      });
    }
    return this.firebaseClientPromise;
  }

  constructor() {
    this.state = this.loadFromStorage();
    if (typeof window !== 'undefined') {
      // Restore saved ETag & revision metadata for instant 304 Not Modified revalidation
      try {
        const metaRaw = localStorage.getItem(META_KEY);
        if (metaRaw) {
          const meta = JSON.parse(metaRaw);
          if (typeof meta?.etag === 'string' && meta.etag) {
            this.lastServerEtag = meta.etag;
          }
        }
      } catch {}

      this.initBroadcastChannel();

      // Defer 523KB Firebase SDK load until after First Paint so initial UI opens immediately
      const scheduleFirebaseInit = () => {
        this.initFirebaseSync().catch(() => {});
      };
      if (typeof (window as any).requestIdleCallback === 'function') {
        (window as any).requestIdleCallback(scheduleFirebaseInit, { timeout: 1500 });
      } else {
        setTimeout(scheduleFirebaseInit, 500);
      }

      // Hydrate from local IndexedDB first (~10-20ms) with a 250ms ceiling,
      // then revalidate with /api/db?rev=... (or lightweight ?mode=public for new public visitors!)
      Promise.race([
        this.initIndexedDbBackup().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 250)),
      ]).finally(() => {
        this.initServerSync();
      });

      // Guarantee pending uploads & Firestore mutations are flushed immediately when user closes or switches tab
      const flushAllPending = () => {
        this.flushPendingPortalPatchBeacon();
        if (this.hasPendingPush && this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
          try {
            const payload = JSON.stringify({
              ...this.state,
              currentUser: null,
              _revision: this.stateRevision,
            });
            if (navigator.sendBeacon) {
              const blob = new Blob([payload], { type: 'application/json' });
              navigator.sendBeacon('/api/db', blob);
            }
          } catch {}
        }
        this.flushPushToFirestore();
      };

      window.addEventListener('beforeunload', flushAllPending);
      let lastFocusPullTs = 0;
      const triggerServerPullOnActive = () => {
        const now = Date.now();
        if (now - lastFocusPullTs < 2500) return;
        lastFocusPullTs = now;
        if (navigator.onLine === false) return;
        this.pullFromServer().catch(() => {});
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushAllPending();
        } else if (document.visibilityState === 'visible') {
          triggerServerPullOnActive();
        }
      });
      window.addEventListener('focus', triggerServerPullOnActive);
      window.addEventListener('online', triggerServerPullOnActive);
    }
  }

  private idbPromise: Promise<IDBDatabase> | null = null;
  private idbSaveTimeout: any = null;
  private remotePersistTimeout: any = null;
  private lastServerEtag: string = '';
  private lastServerPublicEtag: string = '';
  private pendingServerPushAgain: boolean = false;

  // --- UNLIMITED BROWSER INDEXED-DB BACKUP (Single cached connection + debounced writes) ---
  private openIndexedDb(): Promise<IDBDatabase> {
    if (this.idbPromise) return this.idbPromise;
    this.idbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        this.idbPromise = null;
        return reject(new Error('IndexedDB not supported'));
      }
      const req = window.indexedDB.open('SIPERPUS_SMASA_PERSISTENT_DB', 1);
      req.onupgradeneeded = () => {
        const dbInstance = req.result;
        if (!dbInstance.objectStoreNames.contains('state_store')) {
          dbInstance.createObjectStore('state_store');
        }
      };
      req.onsuccess = () => {
        const dbInstance = req.result;
        dbInstance.onclose = () => {
          this.idbPromise = null;
        };
        resolve(dbInstance);
      };
      req.onerror = () => {
        this.idbPromise = null;
        reject(req.error);
      };
    });
    return this.idbPromise;
  }

  private scheduleIndexedDbSave(stateData: DatabaseState, revision: number): void {
    if (this.idbSaveTimeout) clearTimeout(this.idbSaveTimeout);
    this.idbSaveTimeout = setTimeout(() => {
      this.idbSaveTimeout = null;
      this.saveToIndexedDb(stateData, revision);
    }, 180);
  }

  private async saveToIndexedDb(stateData: DatabaseState, revision: number): Promise<void> {
    try {
      const idb = await this.openIndexedDb();
      await new Promise<void>((resolve, reject) => {
        const tx = idb.transaction('state_store', 'readwrite');
        const store = tx.objectStore('state_store');
        store.put({ state: { ...stateData, currentUser: null }, revision, savedAt: Date.now() }, 'authoritative_state');
        tx.oncomplete = () => {
          resolve();
          if (this.syncChannel && this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
            try {
              this.syncChannel.postMessage({
                type: 'DB_MUTATED',
                clientId: this.syncClientId,
                timestamp: Date.now(),
                revision,
              });
            } catch {}
          }
        };
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
  }

  private async loadFromIndexedDb(): Promise<{ state: DatabaseState; revision: number } | null> {
    try {
      const idb = await this.openIndexedDb();
      return await new Promise((resolve) => {
        const tx = idb.transaction('state_store', 'readonly');
        const store = tx.objectStore('state_store');
        const req = store.get('authoritative_state');
        req.onsuccess = () => {
          if (req.result && req.result.state) {
            resolve({ state: req.result.state, revision: Number(req.result.revision || 0) });
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  // Safely persist only compact settings & metadata to localStorage (never freeze main thread with 7MB STORAGE_KEY)
  private saveLightweightLocalMeta(): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        META_KEY,
        JSON.stringify({
          revision: this.stateRevision,
          etag: this.lastServerEtag || '',
          updatedAt: Date.now(),
        })
      );
      if (this.state.settings) {
        const settingsJson = JSON.stringify(this.state.settings);
        if (settingsJson.length < 1_500_000) {
          localStorage.setItem(SETTINGS_KEY, settingsJson);
        }
      }
      // Purge obsolete bloated STORAGE_KEY cache from localStorage so browser storage stays clean & fast
      if (localStorage.getItem(STORAGE_KEY)) {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {}
  }

  // Ultra-fast O(1) structural signature instead of 14MB JSON.stringify deep equality
  private computeQuickStateSignature(st: DatabaseState): string {
    const rev = Number((st as any)?._revision || 0);
    const settTs = Number(st.settings?._settingsUpdatedAt || 0);
    const lastBook = st.buku?.[0]?.updatedAt || st.buku?.[st.buku.length - 1]?.updatedAt || '';
    const lastMember = st.anggota?.[0]?.updatedAt || st.anggota?.[st.anggota.length - 1]?.updatedAt || '';
    const lastLoan = st.peminjaman?.[0]?.createdAt || st.peminjaman?.[0]?.id || '';
    let maxLoanUpdated = '';
    let activeLoanItems = 0;
    for (const p of st.peminjaman || []) {
      const lu = String((p as any)?.updatedAt || '');
      if (lu > maxLoanUpdated) maxLoanUpdated = lu;
      if (Array.isArray(p?.items)) {
        for (const it of p.items) {
          if (it?.status === 'DIPINJAM' || it?.status === 'TERLAMBAT') activeLoanItems++;
        }
      }
    }
    const lastReturn = `${st.pengembalian?.[0]?.id || ''}:${st.pengembalian?.[0]?.updatedAt || st.pengembalian?.[0]?.createdAt || ''}`;
    let unpaidFines = 0;
    let maxFineUpdated = '';
    for (const d of st.denda || []) {
      if (d?.status !== 'LUNAS') unpaidFines++;
      const fu = String(d?.updatedAt || d?.tanggalBayar || d?.createdAt || '');
      if (fu > maxFineUpdated) maxFineUpdated = fu;
    }
    let activeReservations = 0;
    let maxResUpdated = '';
    for (const r of st.reservasiBuku || []) {
      if (r?.status === 'MENUNGGU' || r?.status === 'SIAP_DIAMBIL') activeReservations++;
      const ru = String((r as any)?.updatedAt || r?.createdAt || '');
      if (ru > maxResUpdated) maxResUpdated = ru;
    }
    let borrowedExemplars = 0;
    for (const e of st.eksemplar || []) {
      if (e?.status === 'DIPINJAM') borrowedExemplars++;
    }
    const lastVisit = `${st.kunjungan?.[0]?.tanggal || ''}:${st.kunjungan?.[0]?.id || ''}`;
    const lastLog = st.logs?.[0]?.id || '';
    return [
      rev,
      settTs,
      st.buku?.length || 0,
      st.eksemplar?.length || 0,
      borrowedExemplars,
      st.anggota?.length || 0,
      st.users?.length || 0,
      st.peminjaman?.length || 0,
      activeLoanItems,
      maxLoanUpdated,
      st.pengembalian?.length || 0,
      lastReturn,
      st.denda?.length || 0,
      unpaidFines,
      maxFineUpdated,
      st.kunjungan?.length || 0,
      st.requestBuku?.length || 0,
      st.feedbackLayanan?.length || 0,
      st.reservasiBuku?.length || 0,
      activeReservations,
      maxResUpdated,
      st.ulasanBuku?.length || 0,
      lastBook,
      lastMember,
      lastLoan,
      lastVisit,
      lastLog,
    ].join('|');
  }

  private ensureDeletedRecords(targetState?: DatabaseState): Record<string, Record<string, number>> {
    const st = targetState || this.state;
    if (!st.deletedRecords || typeof st.deletedRecords !== 'object') {
      st.deletedRecords = {};
    }
    return st.deletedRecords;
  }

  private mergeSingleTombstoneMap(
    a?: Record<string, number>,
    b?: Record<string, number>
  ): Record<string, number> {
    const out: Record<string, number> = {};
    if (a && typeof a === 'object') {
      for (const [k, v] of Object.entries(a)) {
        const ts = Number(v || 0);
        if (k && Number.isFinite(ts) && ts > 0) {
          out[k] = Math.max(out[k] || 0, ts);
        }
      }
    }
    if (b && typeof b === 'object') {
      for (const [k, v] of Object.entries(b)) {
        const ts = Number(v || 0);
        if (k && Number.isFinite(ts) && ts > 0) {
          out[k] = Math.max(out[k] || 0, ts);
        }
      }
    }
    // Cap at 300 most recent tombstones per collection to keep database lightweight & fast
    const entries = Object.entries(out);
    if (entries.length > 300) {
      entries.sort((x, y) => y[1] - x[1]);
      return Object.fromEntries(entries.slice(0, 300));
    }
    return out;
  }

  private mergeTombstoneMaps(
    a?: Record<string, Record<string, number>>,
    b?: Record<string, Record<string, number>>
  ): Record<string, Record<string, number>> {
    const collections = new Set<string>([
      ...Object.keys(a && typeof a === 'object' ? a : {}),
      ...Object.keys(b && typeof b === 'object' ? b : {}),
    ]);
    const result: Record<string, Record<string, number>> = {};
    collections.forEach((col) => {
      const merged = this.mergeSingleTombstoneMap(a?.[col], b?.[col]);
      if (Object.keys(merged).length > 0) {
        result[col] = merged;
      }
    });
    return result;
  }

  private markRecordDeleted(collection: string, keys: string | string[], deletedAtMs: number = Date.now()): void {
    const dr = this.ensureDeletedRecords();
    if (!dr[collection] || typeof dr[collection] !== 'object') {
      dr[collection] = {};
    }
    const list = Array.isArray(keys) ? keys : [keys];
    for (const rawKey of list) {
      const key = String(rawKey || '').trim();
      if (key) {
        dr[collection][key] = Math.max(dr[collection][key] || 0, deletedAtMs);
      }
    }
    const entries = Object.entries(dr[collection]);
    if (entries.length > 300) {
      entries.sort((x, y) => y[1] - x[1]);
      dr[collection] = Object.fromEntries(entries.slice(0, 300));
    }
  }

  private getRecordTimestampMs(item: any): number {
    if (!item || typeof item !== 'object') return 0;
    const parseIso = (val: any): number => {
      if (!val) return 0;
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      const ms = Date.parse(String(val));
      return Number.isFinite(ms) ? ms : 0;
    };
    return Math.max(
      parseIso(item.updatedAt),
      parseIso(item.infoLockedAt),
      parseIso(item.createdAt),
      parseIso(item.tanggalBayar)
    );
  }

  private getRecordKey(item: any): string {
    return String(item?.id || item?.nomorKunjungan || item?.nomorPeminjaman || item?.username || '').trim();
  }

  private isRecordTombstoned(
    item: any,
    deletedMap?: Record<string, number>,
    extraKeys?: string[]
  ): boolean {
    if (!item || !deletedMap || typeof deletedMap !== 'object') return false;
    const itemTime = this.getRecordTimestampMs(item);
    const keysToCheck: string[] = [];
    const primary = this.getRecordKey(item);
    if (primary) keysToCheck.push(primary);
    if (item.id && String(item.id) !== primary) keysToCheck.push(String(item.id));
    if (extraKeys && extraKeys.length > 0) {
      for (const ek of extraKeys) {
        if (ek) keysToCheck.push(ek);
      }
    }
    for (const k of keysToCheck) {
      const deletedAt = Number(deletedMap[k] || 0);
      if (deletedAt > 0 && deletedAt >= itemTime) {
        return true;
      }
    }
    return false;
  }

  private getMemberTombstoneKeys(m: Partial<Anggota>): string[] {
    const keys: string[] = [];
    if (m.id) keys.push(String(m.id));
    if (m.nisNip && m.nisNip.trim()) keys.push(`nis:${m.nisNip.trim().toLowerCase()}`);
    if (m.nama && m.nama.trim()) keys.push(`nama:${m.nama.trim().toLowerCase()}`);
    return keys;
  }

  private getUserTombstoneKeys(u: Partial<User>): string[] {
    const keys: string[] = [];
    if (u.id) keys.push(String(u.id));
    if (u.username && u.username.trim()) keys.push(`uname:${u.username.trim().toLowerCase()}`);
    if (u.anggotaId && u.anggotaId.trim()) keys.push(`anggota:${u.anggotaId.trim()}`);
    return keys;
  }

  private getExemplarTombstoneKeys(e: Partial<Eksemplar>): string[] {
    const keys: string[] = [];
    if (e.id) keys.push(String(e.id));
    if (e.barcode && e.barcode.trim()) keys.push(`bc:${e.barcode.trim()}`);
    return keys;
  }

  public mergeCollectionsById<T extends { id?: string; nomorKunjungan?: string; nomorPeminjaman?: string; username?: string }>(
    localList: T[] = [],
    incomingList: T[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true,
    extraKeyFn?: (item: T) => string[]
  ): T[] {
    const map = new Map<string, T>();
    for (const item of localList || []) {
      const key = this.getRecordKey(item);
      if (!key) continue;
      if (this.isRecordTombstoned(item, deletedMap, extraKeyFn ? extraKeyFn(item) : undefined)) continue;
      map.set(key, item);
    }
    for (const item of incomingList || []) {
      const key = this.getRecordKey(item);
      if (!key) continue;
      if (this.isRecordTombstoned(item, deletedMap, extraKeyFn ? extraKeyFn(item) : undefined)) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, item);
      } else {
        const existingTime = this.getRecordTimestampMs(existing);
        const incomingTime = this.getRecordTimestampMs(item);
        if (incomingTime > existingTime) {
          map.set(key, { ...existing, ...item });
        } else if (existingTime > incomingTime) {
          map.set(key, { ...item, ...existing });
        } else {
          map.set(key, preferIncomingOnTie ? { ...existing, ...item } : { ...item, ...existing });
        }
      }
    }
    return Array.from(map.values());
  }

  private getLoanItemKey(item: Partial<PeminjamanItem> | any): string {
    return String(item?.eksemplarId || item?.barcode || item?.idDetail || '').trim();
  }

  private mergeLoansCollection(
    localList: Peminjaman[] = [],
    incomingList: Peminjaman[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true
  ): Peminjaman[] {
    const map = new Map<string, Peminjaman>();
    const isTerminal = (st?: string) => st === 'KEMBALI' || st === 'HILANG';

    const mergeLoanPair = (existing: Peminjaman, incoming: Peminjaman): Peminjaman => {
      const existingTime = this.getRecordTimestampMs(existing);
      const incomingTime = this.getRecordTimestampMs(incoming);
      const incomingWins =
        incomingTime > existingTime
          ? true
          : existingTime > incomingTime
          ? false
          : preferIncomingOnTie;
      const base = incomingWins ? { ...existing, ...incoming } : { ...incoming, ...existing };
      const newer = incomingWins ? incoming : existing;
      const older = incomingWins ? existing : incoming;
      const strictlyNewer = Math.abs(incomingTime - existingTime) > 0;

      const olderMap = new Map<string, PeminjamanItem>();
      const newerMap = new Map<string, PeminjamanItem>();
      (Array.isArray(older.items) ? older.items : []).forEach((it) => {
        const k = this.getLoanItemKey(it);
        if (k) olderMap.set(k, it);
      });
      (Array.isArray(newer.items) ? newer.items : []).forEach((it) => {
        const k = this.getLoanItemKey(it);
        if (k) newerMap.set(k, it);
      });

      const allKeys = new Set<string>([...newerMap.keys(), ...olderMap.keys()]);
      const mergedItems: PeminjamanItem[] = [];
      allKeys.forEach((k) => {
        const nIt = newerMap.get(k);
        const oIt = olderMap.get(k);
        if (nIt && !oIt) {
          mergedItems.push(nIt);
        } else if (oIt && !nIt) {
          if (!strictlyNewer || isTerminal(oIt.status)) {
            mergedItems.push(oIt);
          }
        } else if (nIt && oIt) {
          const nTerm = isTerminal(nIt.status);
          const oTerm = isTerminal(oIt.status);
          const mergedStatus: PeminjamanItem['status'] =
            nTerm ? nIt.status : oTerm ? oIt.status : nIt.status || oIt.status;
          const nExt = Number(nIt.jumlahPerpanjangan || 0);
          const oExt = Number(oIt.jumlahPerpanjangan || 0);
          const nDue = String(nIt.tanggalJatuhTempo || '');
          const oDue = String(oIt.tanggalJatuhTempo || '');
          const nFine = Number(nIt.denda || 0);
          const oFine = Number(oIt.denda || 0);
          mergedItems.push({
            ...oIt,
            ...nIt,
            status: mergedStatus,
            jumlahPerpanjangan: Math.max(nExt, oExt),
            tanggalJatuhTempo:
              nExt > oExt
                ? nDue
                : oExt > nExt
                ? oDue
                : strictlyNewer
                ? nDue || oDue
                : nDue >= oDue
                ? nDue || oDue
                : oDue,
            tanggalKembali: nIt.tanggalKembali || oIt.tanggalKembali,
            denda: Math.max(nFine, oFine),
          });
        }
      });

      const hasActive = mergedItems.some((it) => it.status === 'DIPINJAM' || it.status === 'TERLAMBAT');
      const nextStatus: Peminjaman['status'] =
        mergedItems.length > 0
          ? hasActive
            ? base.status === 'TERLAMBAT'
              ? 'TERLAMBAT'
              : 'AKTIF'
            : 'SELESAI'
          : base.status;
      const latestDue = mergedItems.reduce(
        (max, curr) => (String(curr.tanggalJatuhTempo || '') > max ? String(curr.tanggalJatuhTempo) : max),
        String(base.tanggalPinjam || '')
      );
      const maxUpdatedAtMs = Math.max(existingTime, incomingTime);

      return {
        ...base,
        items: mergedItems,
        jumlahBuku: mergedItems.length,
        status: nextStatus,
        tanggalJatuhTempo: latestDue || base.tanggalJatuhTempo,
        ...(maxUpdatedAtMs > 0 ? { updatedAt: new Date(maxUpdatedAtMs).toISOString() } : {}),
      };
    };

    for (const loan of localList || []) {
      const key = this.getRecordKey(loan);
      if (!key) continue;
      if (this.isRecordTombstoned(loan, deletedMap)) continue;
      map.set(key, loan);
    }
    for (const loan of incomingList || []) {
      const key = this.getRecordKey(loan);
      if (!key) continue;
      if (this.isRecordTombstoned(loan, deletedMap)) continue;
      const existing = map.get(key);
      map.set(key, existing ? mergeLoanPair(existing, loan) : loan);
    }
    return Array.from(map.values());
  }

  private reconcileExemplarStatuses(exemplars: Eksemplar[] = [], loans: Peminjaman[] = []): Eksemplar[] {
    const activeBarcodes = new Set<string>();
    const activeExIds = new Set<string>();
    for (const p of loans || []) {
      if (!p || p.status === 'SELESAI' || !Array.isArray(p.items)) continue;
      for (const item of p.items) {
        if (item && (item.status === 'DIPINJAM' || item.status === 'TERLAMBAT')) {
          if (item.barcode) activeBarcodes.add(item.barcode);
          if (item.eksemplarId) activeExIds.add(item.eksemplarId);
        }
      }
    }
    return (exemplars || []).map((e) => {
      const bc = e.barcode || e.id;
      const isBorrowed = activeBarcodes.has(bc) || activeExIds.has(e.id);
      const nextStatus: StatusEksemplar = isBorrowed
        ? 'DIPINJAM'
        : e.status === 'DIPINJAM'
        ? 'TERSEDIA'
        : e.status;
      if (e.barcode === bc && e.nomorInduk === bc && e.status === nextStatus) {
        return e;
      }
      return {
        ...e,
        barcode: bc,
        nomorInduk: bc,
        status: nextStatus,
      };
    });
  }

  private mergeBooksCollection(
    localList: Buku[] = [],
    incomingList: Buku[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true
  ): Buku[] {
    const bookMap = new Map<string, Buku>();
    const realCoverByTitle = new Map<string, string>();
    for (const b of localList || []) {
      if (!b || !b.id) continue;
      if (this.isRecordTombstoned(b, deletedMap)) continue;
      bookMap.set(b.id, b);
      if (hasRealBookCover(b.coverUrl)) {
        realCoverByTitle.set((b.judul || '').trim().toLowerCase(), (b.coverUrl || '').trim());
      }
    }
    for (const pb of incomingList || []) {
      if (!pb || !pb.id) continue;
      if (this.isRecordTombstoned(pb, deletedMap)) continue;
      if (hasRealBookCover(pb.coverUrl)) {
        const titleKey = (pb.judul || '').trim().toLowerCase();
        if (!realCoverByTitle.has(titleKey)) {
          realCoverByTitle.set(titleKey, (pb.coverUrl || '').trim());
        }
      }
      const existing = bookMap.get(pb.id);
      let merged = this.mergeSingleBookRecord(existing, pb, preferIncomingOnTie);
      if (!hasRealBookCover(merged.coverUrl)) {
        const titleCover = realCoverByTitle.get((merged.judul || '').trim().toLowerCase());
        if (titleCover) merged = { ...merged, coverUrl: titleCover };
      }
      bookMap.set(pb.id, merged);
    }
    return Array.from(bookMap.values());
  }

  private normalizeMemberIdentityName(name?: string | null): string {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  private extractMemberPhotoKey(foto?: string | null): string {
    const f = String(foto || '').trim();
    if (!f) return '';
    // Ignore local dummy portraits when checking cross-member duplicate photos
    if (f.startsWith('/assets/avatars/') || f.startsWith('/assets/aistudio/')) return '';
    const m = f.match(/[?&]id=([a-zA-Z0-9_-]{15,})|\/d\/([a-zA-Z0-9_-]{15,})/);
    if (m) {
      const driveId = m[1] || m[2];
      if (SHARED_OFFICIAL_GURU_STAFF_PHOTO_IDS.has(driveId)) return '';
      return `drive:${driveId}`;
    }
    return f.toLowerCase();
  }

  /**
   * Ensures no two DIFFERENT members share the same official photo URL/Drive ID.
   * When a duplicate occurs (e.g. from historical ID shift), keeps it on the first
   * owner and clears the duplicate so the member without a photo cleanly uses a dummy avatar.
   */
  private deduplicateCrossMemberPhotos(members: Anggota[]): Anggota[] {
    const usedPhotoOwners = new Map<string, string>();
    return members.map((m) => {
      const photoKey = this.extractMemberPhotoKey(m.foto);
      if (!photoKey) return m;
      const personSig =
        (m.nisNip && m.nisNip.trim().toLowerCase()) ||
        this.normalizeMemberIdentityName(m.nama) ||
        m.id;
      const existingOwner = usedPhotoOwners.get(photoKey);
      if (!existingOwner) {
        usedPhotoOwners.set(photoKey, personSig);
        return m;
      }
      if (existingOwner === personSig) {
        return m;
      }
      // Different person carrying another member's photo -> clear so dummy portrait is used
      return { ...m, foto: '' };
    });
  }

  private mergeMembersCollection(
    localList: Anggota[] = [],
    incomingList: Anggota[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true
  ): Anggota[] {
    // Only preserve a photo when the EXACT SAME person (verified by normalized name or NIS+name)
    // has a photo in one side and is missing it in the other — NEVER match by raw sequential ID alone!
    const fotoByPersonKey = new Map<string, string>();
    const collectFoto = (a: Anggota) => {
      if (!a || !a.foto || !a.foto.trim()) return;
      const f = a.foto.trim();
      const normName = this.normalizeMemberIdentityName(a.nama);
      const normNis = String(a.nisNip || '').trim().toLowerCase();
      if (a.id && normName) {
        fotoByPersonKey.set(`id_name:${a.id}|${normName}`, f);
      }
      if (normNis && normName) {
        fotoByPersonKey.set(`nis_name:${normNis}|${normName}`, f);
      }
      if (normName && normName.length >= 4) {
        if (!fotoByPersonKey.has(`name:${normName}`)) {
          fotoByPersonKey.set(`name:${normName}`, f);
        }
      }
    };
    (localList || []).forEach(collectFoto);
    (incomingList || []).forEach(collectFoto);

    const merged = this.mergeCollectionsById<Anggota>(
      localList,
      incomingList,
      deletedMap,
      preferIncomingOnTie,
      (m) => this.getMemberTombstoneKeys(m)
    );

    const restored = merged.map((a) => {
      const ownFoto = a.foto && a.foto.trim();
      if (ownFoto) return { ...a, foto: ownFoto };
      const normName = this.normalizeMemberIdentityName(a.nama);
      const normNis = String(a.nisNip || '').trim().toLowerCase();
      const safeMatch =
        (a.id && normName ? fotoByPersonKey.get(`id_name:${a.id}|${normName}`) : '') ||
        (normNis && normName ? fotoByPersonKey.get(`nis_name:${normNis}|${normName}`) : '') ||
        (normName && normName.length >= 4 ? fotoByPersonKey.get(`name:${normName}`) : '') ||
        '';
      return {
        ...a,
        foto: safeMatch || '',
      };
    });

    return this.deduplicateCrossMemberPhotos(restored);
  }

  private mergeExemplarsCollection(
    localList: Eksemplar[] = [],
    incomingList: Eksemplar[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true
  ): Eksemplar[] {
    const cleanIncoming = (incomingList || []).filter(
      (e) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
    );
    const cleanLocal = (localList || []).filter(
      (e) => !String(e?.createdAt || '').startsWith('2026-10-11T14:09:25')
    );
    return this.mergeCollectionsById<Eksemplar>(
      cleanLocal,
      cleanIncoming,
      deletedMap,
      preferIncomingOnTie,
      (e) => this.getExemplarTombstoneKeys(e)
    );
  }

  private isEmbedVisitRecord(k: any): boolean {
    if (!k) return false;
    return (
      k.sumberData === 'embed' ||
      String(k.id || '').toUpperCase().startsWith('EMB-') ||
      String(k.nomorKunjungan || '').toUpperCase().startsWith('EMB-')
    );
  }

  /**
   * Reconciles kunjungan so embed-sourced records (EMB-*) strictly mirror the authoritative
   * server spreadsheet sync (purging stale/misdated EMB-* rows from browser IndexedDB/Firestore),
   * while preserving all genuine non-embed web-recorded visits via standard tombstone merge.
   */
  private mergeKunjunganCollection(
    localList: Kunjungan[] = [],
    incomingList: Kunjungan[] = [],
    deletedMap?: Record<string, number>,
    preferIncomingOnTie: boolean = true,
    mode: 'incoming_authoritative_embed' | 'local_authoritative_embed' | 'union' = 'union'
  ): Kunjungan[] {
    const safeLocal = Array.isArray(localList) ? localList : [];
    const safeIncoming = Array.isArray(incomingList) ? incomingList : [];

    let merged: Kunjungan[];
    if (mode === 'incoming_authoritative_embed') {
      const incomingEmbed = safeIncoming.filter((k) => this.isEmbedVisitRecord(k));
      const localHasEmbed = safeLocal.some((k) => this.isEmbedVisitRecord(k));
      const embedConfigured = Boolean(this.state?.settings?.bukuTamuEmbedDataUrl?.trim());
      if (incomingEmbed.length > 0 || (embedConfigured && localHasEmbed)) {
        this.hasAuthoritativeServerEmbedVisits = true;
        const localEditedEmbedById = new Map<string, Kunjungan>();
        for (const lk of safeLocal) {
          if (this.isEmbedVisitRecord(lk) && (lk as any).manualEditedAt && lk.id) {
            localEditedEmbedById.set(String(lk.id).toLowerCase(), lk);
          }
        }
        const cleanAuthEmbed = incomingEmbed
          .filter((k) => {
            if (!deletedMap) return true;
            const id = String(k.id || '');
            const no = String(k.nomorKunjungan || '');
            return !(deletedMap[id] || (no && deletedMap[no]));
          })
          .map((k) => {
            const localEdited = k.id ? localEditedEmbedById.get(String(k.id).toLowerCase()) : undefined;
            if (localEdited) {
              const localTs = String((localEdited as any).manualEditedAt || '');
              const remoteTs = String((k as any).manualEditedAt || '');
              if (localTs > remoteTs) return localEdited;
            }
            return k;
          });
        const mergedWeb = this.mergeCollectionsById(
          safeLocal.filter((k) => !this.isEmbedVisitRecord(k)),
          safeIncoming.filter((k) => !this.isEmbedVisitRecord(k)),
          deletedMap,
          preferIncomingOnTie
        );
        merged = [...cleanAuthEmbed, ...mergedWeb];
      } else {
        merged = this.mergeCollectionsById(safeLocal, safeIncoming, deletedMap, preferIncomingOnTie);
      }
    } else if (mode === 'local_authoritative_embed' && this.hasAuthoritativeServerEmbedVisits) {
      const localEmbed = safeLocal.filter((k) => this.isEmbedVisitRecord(k));
      const mergedWeb = this.mergeCollectionsById(
        safeLocal.filter((k) => !this.isEmbedVisitRecord(k)),
        safeIncoming.filter((k) => !this.isEmbedVisitRecord(k)),
        deletedMap,
        preferIncomingOnTie
      );
      merged = [...localEmbed, ...mergedWeb];
    } else {
      merged = this.mergeCollectionsById(safeLocal, safeIncoming, deletedMap, preferIncomingOnTie);
    }

    return merged.sort((a, b) =>
      String(b.createdAt || `${b.tanggal}T${b.waktuMasuk}`).localeCompare(
        String(a.createdAt || `${a.tanggal}T${a.waktuMasuk}`)
      )
    );
  }

  private async initIndexedDbBackup() {
    const idbSaved = await this.loadFromIndexedDb();
    if (idbSaved && idbSaved.state) {
      const idbRevision = Number(idbSaved.revision || 0);
      const isIdbNewer = idbRevision > this.stateRevision;

      const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
      const idbSettingsTime = Number(idbSaved.state.settings?._settingsUpdatedAt || 0);

      // Gabungkan tombstones (catatan penghapusan) dari LocalStorage dan IndexedDB terlebih dahulu
      const mergedDeletedRecords = this.mergeTombstoneMaps(
        this.state.deletedRecords,
        idbSaved.state.deletedRecords
      );

      // Selalu prioritaskan pengaturan yang paling mutakhir
      const resolvedSettings: Settings = {
        ...DEFAULT_SETTINGS,
        ...(idbSettingsTime >= localSettingsTime ? (idbSaved.state.settings || {}) : (this.state.settings || {})),
        _settingsUpdatedAt: Math.max(localSettingsTime, idbSettingsTime),
      };

      const mergedBuku = this.mergeBooksCollection(
        this.state.buku,
        idbSaved.state.buku || [],
        mergedDeletedRecords.buku,
        isIdbNewer
      );
      const mergedEksemplar = this.mergeExemplarsCollection(
        this.state.eksemplar,
        idbSaved.state.eksemplar || [],
        mergedDeletedRecords.eksemplar,
        isIdbNewer
      );
      const mergedAnggota = this.mergeMembersCollection(
        this.state.anggota,
        idbSaved.state.anggota || [],
        mergedDeletedRecords.anggota,
        isIdbNewer
      );
      const mergedUsers = this.mergeCollectionsById(
        this.state.users,
        idbSaved.state.users || [],
        mergedDeletedRecords.users,
        isIdbNewer,
        (u) => this.getUserTombstoneKeys(u)
      );
      const mergedKunjungan = this.mergeKunjunganCollection(
        this.state.kunjungan,
        idbSaved.state.kunjungan || [],
        mergedDeletedRecords.kunjungan,
        isIdbNewer,
        this.hasAuthoritativeServerEmbedVisits ? 'local_authoritative_embed' : 'union'
      );
      const mergedPeminjaman = this.mergeLoansCollection(
        this.state.peminjaman,
        idbSaved.state.peminjaman || [],
        mergedDeletedRecords.peminjaman,
        isIdbNewer
      );
      const mergedPengembalian = this.mergeCollectionsById(
        this.state.pengembalian,
        idbSaved.state.pengembalian || [],
        mergedDeletedRecords.pengembalian,
        isIdbNewer
      );
      const mergedDenda = this.mergeCollectionsById(
        this.state.denda,
        idbSaved.state.denda || [],
        mergedDeletedRecords.denda,
        isIdbNewer
      );
      const mergedRequestBuku = this.mergeCollectionsById(
        this.state.requestBuku || [],
        idbSaved.state.requestBuku || [],
        mergedDeletedRecords.requestBuku,
        isIdbNewer
      );
      const mergedFeedbackLayanan = this.mergeCollectionsById(
        this.state.feedbackLayanan || [],
        idbSaved.state.feedbackLayanan || [],
        mergedDeletedRecords.feedbackLayanan,
        isIdbNewer
      );
      const mergedReservasiBuku = this.mergeCollectionsById(
        this.state.reservasiBuku || [],
        idbSaved.state.reservasiBuku || [],
        mergedDeletedRecords.reservasiBuku,
        isIdbNewer
      );
      const mergedUlasanBuku = this.mergeCollectionsById(
        this.state.ulasanBuku || [],
        idbSaved.state.ulasanBuku || [],
        mergedDeletedRecords.ulasanBuku,
        isIdbNewer
      );

      const currentLoggedIn = this.state.currentUser;
      const nextCandidate = {
        ...this.state,
        ...(isIdbNewer ? idbSaved.state : {}),
        deletedRecords: mergedDeletedRecords,
        settings: resolvedSettings,
        buku: mergedBuku,
        eksemplar: this.reconcileExemplarStatuses(mergedEksemplar, mergedPeminjaman),
        anggota: mergedAnggota,
        users: mergedUsers,
        kunjungan: mergedKunjungan,
        peminjaman: mergedPeminjaman,
        pengembalian: mergedPengembalian,
        denda: mergedDenda,
        requestBuku: mergedRequestBuku,
        feedbackLayanan: mergedFeedbackLayanan,
        reservasiBuku: mergedReservasiBuku,
        ulasanBuku: mergedUlasanBuku,
        logs: this.mergeCollectionsById(this.state.logs, idbSaved.state.logs || [], undefined, isIdbNewer),
        currentUser: currentLoggedIn,
      };

      const prevSig = this.computeQuickStateSignature(this.state);
      const nextSanitized = this.sanitizeState(nextCandidate);
      const nextSig = this.computeQuickStateSignature(nextSanitized);

      if (isIdbNewer || nextSig !== prevSig) {
        this.stateRevision = Math.max(this.stateRevision, idbRevision);
        this.state = nextSanitized;
        if (!(idbSaved.state as any)._partialPublicMode && Array.isArray(idbSaved.state.users) && idbSaved.state.users.length > 5) {
          this.isFullDatabaseLoaded = true;
        }
        this.saveLightweightLocalMeta();
        this.notifyListeners();
      }
    }
  }

  private firestoreSubscriptions: (() => void)[] = [];
  private isApplyingRemoteFirestoreUpdate = false;
  private lastSyncedShardFingerprints: Record<string, string> = {};
  private deferredFirestorePullTimer: any = null;
  private lastVisibilitySyncTime = 0;
  private hasPendingCloudPush = false;
  private compressedAssetCache = new Map<string, string>();
  private static readonly SETTINGS_MEDIA_KEYS: Array<keyof Settings> = [
    'logoUrl',
    'siteIconUrl',
    'webLogoUrl',
    'kopLogoKiriUrl',
    'kopLogoKananUrl',
    'ktaLogoUrl',
    'ktaLogoPemprovUrl',
    'ktaLogoOsisUrl',
    'ktaBgImageUrl',
    'ktaPerpusTtdUrl',
    'ktaPerpusStempelUrl',
    'ktaOsisTtdUrl',
    'ktaOsisStempelUrl',
    'ktaIdCardTtdUrl',
    'ktaIdCardStempelUrl',
    'ttdKepalaSekolahUrl',
    'stempelKepalaSekolahUrl',
    'ttdKepalaPerpustakaanUrl',
    'stempelKepalaPerpustakaanUrl',
    'publikHeroBgUrl',
    'publikAboutImgUrl',
  ];

  private computeShardFingerprint(obj: unknown): string {
    try {
      const str = JSON.stringify(obj);
      let hash = 2166136261;
      for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return `${str.length}:${(hash >>> 0).toString(36)}`;
    } catch {
      return `${Date.now()}`;
    }
  }

  private async compressDataUrlForCloud(dataUrl: string, maxChars: number = 85000): Promise<string> {
    if (!dataUrl || typeof dataUrl !== 'string') return '';
    if (!dataUrl.startsWith('data:image/')) {
      return dataUrl.length <= maxChars ? dataUrl : '';
    }
    if (dataUrl.length <= maxChars) return dataUrl;
    const cacheKey = `${dataUrl.length}:${dataUrl.slice(0, 48)}:${dataUrl.slice(-24)}`;
    const cached = this.compressedAssetCache.get(cacheKey);
    if (cached) return cached;
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return '';
    }
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = dataUrl;
      });
      const hasAlphaHint = dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
      const attempts = [
        { maxDim: 520, mime: 'image/webp', quality: 0.82 },
        { maxDim: 400, mime: 'image/webp', quality: 0.72 },
        { maxDim: 320, mime: 'image/webp', quality: 0.65 },
        { maxDim: 280, mime: hasAlphaHint ? 'image/png' : 'image/jpeg', quality: 0.72 },
        { maxDim: 220, mime: 'image/jpeg', quality: 0.68 },
      ];
      for (const cfg of attempts) {
        const scale = Math.min(1, cfg.maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        if (cfg.mime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL(cfg.mime, cfg.quality);
        if (out && out.length <= maxChars) {
          this.compressedAssetCache.set(cacheKey, out);
          return out;
        }
      }
      return '';
    } catch {
      return '';
    }
  }

  private schedulePersistRemoteStateLocally(): void {
    if (this.remotePersistTimeout) clearTimeout(this.remotePersistTimeout);
    this.remotePersistTimeout = setTimeout(() => {
      this.remotePersistTimeout = null;
      this.persistRemoteStateLocally();
    }, 120);
  }

  private persistRemoteStateLocally(): void {
    this.isApplyingRemoteFirestoreUpdate = true;
    try {
      this.state = this.sanitizeState(this.state);
      this.stateRevision = Math.max(this.stateRevision + 1, Date.now());
      (this.state as any)._revision = this.stateRevision;
      this.scheduleIndexedDbSave(this.state, this.stateRevision);
      this.saveLightweightLocalMeta();
      this.notifyListeners();
      // Keep the local Express server DB in sync with authoritative Cloud state without triggering another Firestore push.
      // Only push when full database is loaded so unauthenticated guest tabs never overwrite server DB.
      if (this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
        if (this.syncTimeout) clearTimeout(this.syncTimeout);
        this.syncTimeout = setTimeout(() => {
          this.pushToServer(false, true).catch(() => {});
        }, 450);
      }
    } finally {
      this.isApplyingRemoteFirestoreUpdate = false;
    }
  }

  private mergeRemoteShardPayload(
    shardId: LibraryShardId,
    payload: Record<string, unknown>,
    remoteUpdatedAtMs: number = 0
  ): boolean {
    if (!payload || typeof payload !== 'object') return false;
    const fp = this.computeShardFingerprint(payload);
    if (this.lastSyncedShardFingerprints[shardId] === fp) {
      return false;
    }

    let changed = false;
    const dr = this.ensureDeletedRecords();

    const absorbTombstones = (col: string, incoming?: unknown) => {
      if (incoming && typeof incoming === 'object') {
        const before = JSON.stringify(dr[col] || {});
        const merged = this.mergeSingleTombstoneMap(dr[col], incoming as Record<string, number>);
        if (Object.keys(merged).length > 0) {
          dr[col] = merged;
        }
        if (JSON.stringify(dr[col] || {}) !== before) {
          changed = true;
        }
      }
    };

    if (shardId === 'catalog') {
      absorbTombstones('buku', payload.deletedBuku);
      if (Array.isArray(payload.buku) && (payload.buku.length > 0 || Object.keys(dr.buku || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.buku);
        const mergedBooks = this.mergeBooksCollection(
          this.state.buku,
          payload.buku as Buku[],
          dr.buku,
          false // Jangan timpa editan lokal saat timestamp sama
        );
        if (this.computeShardFingerprint(mergedBooks) !== prevFp) {
          this.state.buku = mergedBooks;
          changed = true;
        }
      }
      const localCatalogSettTs = Number(this.state.settings?._settingsUpdatedAt || 0);
      const isRemoteNewerMaster = remoteUpdatedAtMs > 0 && remoteUpdatedAtMs >= localCatalogSettTs;
      const syncMasterArray = <T extends { id: string }>(
        localArr: T[],
        incomingArr: unknown
      ): T[] | null => {
        if (!Array.isArray(incomingArr)) return null;
        if (incomingArr.length === 0 && localArr.length > 0 && !isRemoteNewerMaster) return null;
        const incoming = incomingArr as T[];
        const prevFp = this.computeShardFingerprint(localArr);
        const nextFp = this.computeShardFingerprint(incoming);
        if (prevFp === nextFp) return null;
        if (isRemoteNewerMaster || localArr.length === 0 || incoming.length > localArr.length) {
          return incoming;
        }
        return null;
      };
      const nextPengarang = syncMasterArray(this.state.pengarang, payload.pengarang);
      if (nextPengarang) { this.state.pengarang = nextPengarang; changed = true; }
      const nextPenerbit = syncMasterArray(this.state.penerbit, payload.penerbit);
      if (nextPenerbit) { this.state.penerbit = nextPenerbit; changed = true; }
      const nextKategori = syncMasterArray(this.state.kategori, payload.kategori);
      if (nextKategori && nextKategori.length > 0) { this.state.kategori = nextKategori; changed = true; }
      const nextSubjek = syncMasterArray(this.state.subjek, payload.subjek);
      if (nextSubjek && nextSubjek.length > 0) { this.state.subjek = nextSubjek; changed = true; }
      const nextRak = syncMasterArray(this.state.rak, payload.rak);
      if (nextRak) { this.state.rak = nextRak; changed = true; }
    } else if (shardId === 'circulation') {
      absorbTombstones('peminjaman', payload.deletedPeminjaman);
      absorbTombstones('pengembalian', payload.deletedPengembalian);
      absorbTombstones('denda', payload.deletedDenda);
      absorbTombstones('reservasiBuku', payload.deletedReservasiBuku);

      if (Array.isArray(payload.peminjaman) && (payload.peminjaman.length > 0 || Object.keys(dr.peminjaman || {}).length > 0)) {
        const mergedLoans = this.mergeLoansCollection(
          this.state.peminjaman,
          payload.peminjaman as Peminjaman[],
          dr.peminjaman,
          false
        );
        if (JSON.stringify(mergedLoans) !== JSON.stringify(this.state.peminjaman)) {
          this.state.peminjaman = mergedLoans;
          changed = true;
        }
        const reconciledEx = this.reconcileExemplarStatuses(this.state.eksemplar, this.state.peminjaman);
        if (reconciledEx.some((ex, idx) => ex !== this.state.eksemplar[idx])) {
          this.state.eksemplar = reconciledEx;
          changed = true;
        }
      }
      if (Array.isArray(payload.pengembalian) && (payload.pengembalian.length > 0 || Object.keys(dr.pengembalian || {}).length > 0)) {
        const mergedRet = this.mergeCollectionsById(
          this.state.pengembalian,
          payload.pengembalian as Pengembalian[],
          dr.pengembalian,
          false
        );
        if (JSON.stringify(mergedRet) !== JSON.stringify(this.state.pengembalian)) {
          this.state.pengembalian = mergedRet;
          changed = true;
        }
      }
      if (Array.isArray(payload.denda) && (payload.denda.length > 0 || Object.keys(dr.denda || {}).length > 0)) {
        const mergedDenda = this.mergeCollectionsById(
          this.state.denda,
          payload.denda as Denda[],
          dr.denda,
          false
        );
        if (JSON.stringify(mergedDenda) !== JSON.stringify(this.state.denda)) {
          this.state.denda = mergedDenda;
          changed = true;
        }
      }
      if (Array.isArray(payload.reservasiBuku) && (payload.reservasiBuku.length > 0 || Object.keys(dr.reservasiBuku || {}).length > 0)) {
        const mergedRes = this.mergeCollectionsById(
          this.state.reservasiBuku || [],
          payload.reservasiBuku as ReservasiBuku[],
          dr.reservasiBuku,
          false
        );
        if (JSON.stringify(mergedRes) !== JSON.stringify(this.state.reservasiBuku || [])) {
          this.state.reservasiBuku = mergedRes;
          changed = true;
        }
      }
    } else if (shardId === 'exemplars') {
      absorbTombstones('eksemplar', payload.deletedEksemplar);
      if (Array.isArray(payload.eksemplar) && (payload.eksemplar.length > 0 || Object.keys(dr.eksemplar || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.eksemplar);
        const mergedRawEx = this.mergeExemplarsCollection(
          this.state.eksemplar,
          payload.eksemplar as Eksemplar[],
          dr.eksemplar,
          false
        );
        const normalizedEx = this.reconcileExemplarStatuses(mergedRawEx, this.state.peminjaman);
        if (this.computeShardFingerprint(normalizedEx) !== prevFp) {
          this.state.eksemplar = normalizedEx;
          changed = true;
        }
      }
    } else if (shardId === 'members') {
      absorbTombstones('anggota', payload.deletedAnggota);
      if (Array.isArray(payload.anggota) && (payload.anggota.length > 0 || Object.keys(dr.anggota || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.anggota);
        const mergedMembers = this.mergeMembersCollection(
          this.state.anggota,
          payload.anggota as Anggota[],
          dr.anggota,
          false
        );
        if (this.computeShardFingerprint(mergedMembers) !== prevFp) {
          this.state.anggota = mergedMembers;
          changed = true;
        }
      }
      if (Array.isArray(payload.kelas)) {
        const localSettTs = Number(this.state.settings?._settingsUpdatedAt || 0);
        const isRemoteNewerKelas = remoteUpdatedAtMs > 0 && remoteUpdatedAtMs >= localSettTs;
        const prevFp = this.computeShardFingerprint(this.state.kelas);
        const nextFp = this.computeShardFingerprint(payload.kelas);
        if (prevFp !== nextFp && (isRemoteNewerKelas || this.state.kelas.length === 0 || payload.kelas.length > this.state.kelas.length)) {
          this.state.kelas = payload.kelas as Kelas[];
          changed = true;
        }
      }
      // Backwards compatibility for legacy members shard that still embeds users
      if (Array.isArray(payload.users) && payload.users.length > 0) {
        const mergedUsers = this.mergeCollectionsById(
          this.state.users,
          payload.users as User[],
          dr.users,
          false,
          (u) => this.getUserTombstoneKeys(u)
        );
        if (JSON.stringify(mergedUsers) !== JSON.stringify(this.state.users)) {
          this.state.users = mergedUsers;
          changed = true;
        }
      }
    } else if (shardId === 'users_data') {
      absorbTombstones('users', payload.deletedUsers);
      if (Array.isArray(payload.users) && (payload.users.length > 0 || Object.keys(dr.users || {}).length > 0)) {
        const mergedUsers = this.mergeCollectionsById(
          this.state.users,
          payload.users as User[],
          dr.users,
          false,
          (u) => this.getUserTombstoneKeys(u)
        );
        if (JSON.stringify(mergedUsers) !== JSON.stringify(this.state.users)) {
          this.state.users = mergedUsers;
          changed = true;
        }
      }
    } else if (shardId === 'visits') {
      absorbTombstones('kunjungan', payload.deletedKunjungan);
      absorbTombstones('requestBuku', payload.deletedRequestBuku);
      absorbTombstones('feedbackLayanan', payload.deletedFeedbackLayanan);
      absorbTombstones('ulasanBuku', payload.deletedUlasanBuku);
      absorbTombstones('chatPesan', payload.deletedChatPesan);

      if (Array.isArray(payload.kunjungan) && (payload.kunjungan.length > 0 || Object.keys(dr.kunjungan || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.kunjungan);
        const mergedVisits = this.mergeKunjunganCollection(
          this.state.kunjungan,
          payload.kunjungan as Kunjungan[],
          dr.kunjungan,
          false,
          this.hasAuthoritativeServerEmbedVisits || Boolean(this.state.settings?.bukuTamuEmbedDataUrl?.trim())
            ? 'local_authoritative_embed'
            : 'union'
        );
        if (this.computeShardFingerprint(mergedVisits) !== prevFp) {
          this.state.kunjungan = mergedVisits;
          changed = true;
        }
      }
      if (Array.isArray(payload.requestBuku) && (payload.requestBuku.length > 0 || Object.keys(dr.requestBuku || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.requestBuku || []);
        const mergedReqs = this.mergeCollectionsById(
          this.state.requestBuku || [],
          payload.requestBuku as RequestBuku[],
          dr.requestBuku,
          false
        ).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (this.computeShardFingerprint(mergedReqs) !== prevFp) {
          this.state.requestBuku = mergedReqs;
          changed = true;
        }
      }
      if (Array.isArray(payload.feedbackLayanan) && (payload.feedbackLayanan.length > 0 || Object.keys(dr.feedbackLayanan || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.feedbackLayanan || []);
        const mergedFb = this.mergeCollectionsById(
          this.state.feedbackLayanan || [],
          payload.feedbackLayanan as FeedbackLayanan[],
          dr.feedbackLayanan,
          false
        ).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (this.computeShardFingerprint(mergedFb) !== prevFp) {
          this.state.feedbackLayanan = mergedFb;
          changed = true;
        }
      }
      if (Array.isArray(payload.ulasanBuku) && (payload.ulasanBuku.length > 0 || Object.keys(dr.ulasanBuku || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.ulasanBuku || []);
        const mergedRev = this.mergeCollectionsById(
          this.state.ulasanBuku || [],
          payload.ulasanBuku as UlasanBuku[],
          dr.ulasanBuku,
          false
        );
        if (this.computeShardFingerprint(mergedRev) !== prevFp) {
          this.state.ulasanBuku = mergedRev;
          changed = true;
        }
      }
      if (Array.isArray(payload.chatPesan) && (payload.chatPesan.length > 0 || Object.keys(dr.chatPesan || {}).length > 0)) {
        const prevFp = this.computeShardFingerprint(this.state.chatPesan || []);
        const mergedChat = this.mergeCollectionsById(
          this.state.chatPesan || [],
          payload.chatPesan as ChatPesan[],
          dr.chatPesan,
          false
        ).sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || '')));
        if (this.computeShardFingerprint(mergedChat) !== prevFp) {
          this.state.chatPesan = mergedChat;
          changed = true;
        }
      }
      if (Array.isArray(payload.logs) && payload.logs.length > 0) {
        const pubLogs = payload.logs as LogAktivitas[];
        const seenIds = new Set<string>();
        const merged: LogAktivitas[] = [];
        for (const l of [...pubLogs, ...this.state.logs]) {
          if (l && l.id && !seenIds.has(l.id)) {
            seenIds.add(l.id);
            merged.push(l);
          }
        }
        merged.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        if (merged.length !== this.state.logs.length || this.state.logs.length > 150) {
          this.state.logs = merged.slice(0, 150);
          changed = true;
        }
      }
    } else if (shardId === 'settings') {
      if (payload.settings && typeof payload.settings === 'object') {
        const incomingSettings = payload.settings as Partial<Settings>;
        const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
        const cloudSettingsTime = Number(incomingSettings._settingsUpdatedAt || 0);
        const effectiveCloudTime = Math.max(cloudSettingsTime, remoteUpdatedAtMs || 0);

        const localKarya = Array.isArray(this.state.settings?.karyaSiswaGuru)
          ? this.state.settings.karyaSiswaGuru
          : [];
        const cloudKarya = Array.isArray(incomingSettings.karyaSiswaGuru)
          ? incomingSettings.karyaSiswaGuru
          : [];
        const shouldRecoverCloudKarya = localKarya.length === 0 && cloudKarya.length > 0;

        // Apply Cloud settings whenever local has no timestamp yet, Cloud is strictly newer,
        // or Cloud holds karyaSiswaGuru items that are currently missing locally (never stamp Date.now()!)
        if (localSettingsTime === 0 || effectiveCloudTime > localSettingsTime) {
          const preservedMedia: Partial<Settings> = {};
          for (const key of DatabaseService.SETTINGS_MEDIA_KEYS) {
            const incomingVal = (incomingSettings as any)[key];
            const localVal = (this.state.settings as any)?.[key];
            // If cloud omitted a large base64 data URL (stored in settings_assets), keep local image until settings_assets arrives
            (preservedMedia as any)[key] =
              typeof incomingVal === 'string' && incomingVal.trim().length > 0
                ? incomingVal
                : localVal || '';
          }

          // Preserve locally uploaded inline data: PDF/cover blobs inside ruangBacaCustomBooks when cloud copy stripped them
          const localCustomBooks = Array.isArray(this.state.settings?.ruangBacaCustomBooks)
            ? this.state.settings.ruangBacaCustomBooks
            : [];
          const cloudCustomBooks = Array.isArray(incomingSettings.ruangBacaCustomBooks)
            ? incomingSettings.ruangBacaCustomBooks
            : null;
          let resolvedCustomBooks = localCustomBooks;
          if (cloudCustomBooks) {
            const localById = new Map(localCustomBooks.filter((b) => b && b.id).map((b) => [b.id, b]));
            resolvedCustomBooks = cloudCustomBooks.map((cb) => {
              const lb = cb?.id ? localById.get(cb.id) : undefined;
              if (!lb) return cb;
              return {
                ...lb,
                ...cb,
                image: cb.image && String(cb.image).trim() ? cb.image : lb.image,
                attachment: cb.attachment && String(cb.attachment).trim() ? cb.attachment : lb.attachment,
                sibiUrl: cb.sibiUrl && String(cb.sibiUrl).trim() ? cb.sibiUrl : lb.sibiUrl,
                sourceUrl: cb.sourceUrl && String(cb.sourceUrl).trim() ? cb.sourceUrl : lb.sourceUrl,
              };
            });
          }

          this.state.settings = {
            ...DEFAULT_SETTINGS,
            ...this.state.settings,
            ...incomingSettings,
            ...preservedMedia,
            ruangBacaCustomBooks: resolvedCustomBooks,
            ...(cloudKarya.length === 0 && localKarya.length > 0
              ? { karyaSiswaGuru: localKarya }
              : {}),
            _settingsUpdatedAt: effectiveCloudTime || localSettingsTime,
            googleAppsScriptUrl:
              incomingSettings.googleAppsScriptUrl ||
              this.state.settings.googleAppsScriptUrl ||
              DEFAULT_SETTINGS.googleAppsScriptUrl,
            sirkulasiGasUrl:
              incomingSettings.sirkulasiGasUrl ||
              this.state.settings.sirkulasiGasUrl ||
              DEFAULT_SETTINGS.sirkulasiGasUrl,
          };
          changed = true;
        } else if (shouldRecoverCloudKarya) {
          this.state.settings = {
            ...DEFAULT_SETTINGS,
            ...this.state.settings,
            karyaSiswaGuru: cloudKarya,
            ...(Array.isArray(incomingSettings.karyaAllowDownloadUserIds) &&
            (!Array.isArray(this.state.settings?.karyaAllowDownloadUserIds) ||
              this.state.settings.karyaAllowDownloadUserIds.length === 0)
              ? { karyaAllowDownloadUserIds: incomingSettings.karyaAllowDownloadUserIds }
              : {}),
            ...(Array.isArray(incomingSettings.karyaAllowSubmitUserIds) &&
            (!Array.isArray(this.state.settings?.karyaAllowSubmitUserIds) ||
              this.state.settings.karyaAllowSubmitUserIds.length === 0)
              ? { karyaAllowSubmitUserIds: incomingSettings.karyaAllowSubmitUserIds }
              : {}),
          };
          changed = true;
        }
      }
    } else if (shardId === 'settings_assets') {
      const assets = (payload.assets as Record<string, string>) || {};
      const assetsUpdatedAt = Math.max(Number(payload._settingsAssetsUpdatedAt || 0), remoteUpdatedAtMs || 0);
      const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
      if (assets && typeof assets === 'object') {
        const nextSettings: Record<string, any> = { ...this.state.settings };
        let mediaChanged = false;
        for (const key of DatabaseService.SETTINGS_MEDIA_KEYS) {
          const cloudAsset = assets[String(key)];
          const localAsset = String(nextSettings[String(key)] || '');
          if (typeof cloudAsset === 'string' && cloudAsset.trim().length > 0) {
            if (!localAsset || assetsUpdatedAt >= localSettingsTime) {
              if (localAsset !== cloudAsset) {
                nextSettings[String(key)] = cloudAsset;
                mediaChanged = true;
              }
            }
          }
        }
        if (mediaChanged) {
          this.state.settings = nextSettings as Settings;
          changed = true;
        }
      }
    } else if (shardId === 'karya_data') {
      absorbTombstones('karya', payload.deletedKarya);
      const deletedKarya = dr.karya || {};
      const incomingKarya = Array.isArray(payload.karyaSiswaGuru)
        ? (payload.karyaSiswaGuru as KaryaSiswaGuru[])
        : [];
      const localKarya = Array.isArray(this.state.settings?.karyaSiswaGuru)
        ? this.state.settings.karyaSiswaGuru
        : [];
      if (incomingKarya.length > 0 || Object.keys(deletedKarya).length > 0) {
        const mergedKarya = this.mergeKaryaItems(localKarya, incomingKarya, deletedKarya);
        const karyaChanged = this.computeShardFingerprint(mergedKarya) !== this.computeShardFingerprint(localKarya);
        const nextAllowDl =
          Array.isArray(payload.karyaAllowDownloadUserIds) &&
          payload.karyaAllowDownloadUserIds.length > 0
            ? Array.from(
                new Set([
                  ...(Array.isArray(this.state.settings?.karyaAllowDownloadUserIds)
                    ? this.state.settings.karyaAllowDownloadUserIds
                    : []),
                  ...(payload.karyaAllowDownloadUserIds as string[]),
                ])
              )
            : this.state.settings?.karyaAllowDownloadUserIds;
        const nextAllowSub =
          Array.isArray(payload.karyaAllowSubmitUserIds) &&
          payload.karyaAllowSubmitUserIds.length > 0
            ? Array.from(
                new Set([
                  ...(Array.isArray(this.state.settings?.karyaAllowSubmitUserIds)
                    ? this.state.settings.karyaAllowSubmitUserIds
                    : []),
                  ...(payload.karyaAllowSubmitUserIds as string[]),
                ])
              )
            : this.state.settings?.karyaAllowSubmitUserIds;
        if (karyaChanged || nextAllowDl !== this.state.settings?.karyaAllowDownloadUserIds || nextAllowSub !== this.state.settings?.karyaAllowSubmitUserIds) {
          this.state.settings = {
            ...DEFAULT_SETTINGS,
            ...this.state.settings,
            karyaSiswaGuru: mergedKarya,
            karyaPublishedCount: mergedKarya.filter((k) => k?.status === 'TERBIT').length,
            ...(nextAllowDl ? { karyaAllowDownloadUserIds: nextAllowDl } : {}),
            ...(nextAllowSub ? { karyaAllowSubmitUserIds: nextAllowSub } : {}),
          };
          changed = true;
        }
      }
    } else if (shardId === 'portal_content') {
      const content = payload.content as Record<string, any> | undefined;
      if (content && typeof content === 'object') {
        const localPortalTs = Number(this.state.settings?.publikContentUpdatedAt || 0);
        const remotePortalTs = Math.max(
          Number(content.publikContentUpdatedAt || 0),
          remoteUpdatedAtMs || 0
        );
        if (localPortalTs === 0 || remotePortalTs > localPortalTs) {
          this.isApplyingRemotePortalSync = true;
          try {
            this.state.settings = {
              ...DEFAULT_SETTINGS,
              ...this.state.settings,
              ...content,
              publikContentUpdatedAt: remotePortalTs || Date.now(),
              publikContentRevision: Math.max(
                Number(this.state.settings?.publikContentRevision || 0),
                Number(content.publikContentRevision || 0)
              ),
            };
            this.portalSyncStatus = {
              state: 'synced',
              message: 'Berhasil disinkronkan',
              revision: Number(this.state.settings.publikContentRevision || 0),
              updatedAt: this.state.settings.publikContentUpdatedAt || null,
              updatedBy: this.state.settings.publikContentUpdatedBy || null,
              cloudSynced: true,
            };
            changed = true;
          } finally {
            this.isApplyingRemotePortalSync = false;
          }
        }
      }
    }

    this.lastSyncedShardFingerprints[shardId] = fp;
    return changed;
  }

  private mergeKaryaItems(
    localItems: KaryaSiswaGuru[],
    incomingItems: KaryaSiswaGuru[],
    deletedMap?: Record<string, number>
  ): KaryaSiswaGuru[] {
    const del = deletedMap || this.ensureDeletedRecords().karya || {};
    const byId = new Map<string, KaryaSiswaGuru>();
    for (const item of localItems || []) {
      if (!item || !item.id) continue;
      const delTs = Number(del[item.id] || 0);
      const localTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
      if (delTs > 0 && delTs >= localTs) continue;
      byId.set(item.id, item);
    }
    for (const item of incomingItems || []) {
      if (!item || !item.id) continue;
      const delTs = Number(del[item.id] || 0);
      const remoteTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
      if (delTs > 0 && delTs >= remoteTs) continue;
      const existing = byId.get(item.id);
      if (!existing) {
        byId.set(item.id, item);
      } else {
        const localTs = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
        if (remoteTs > localTs) {
          byId.set(item.id, {
            ...item,
            coverUrl: item.coverUrl || existing.coverUrl,
          });
        } else if (!existing.coverUrl && item.coverUrl) {
          byId.set(item.id, { ...existing, coverUrl: item.coverUrl });
        }
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }

  private scheduleDeferredFirestorePull() {
    // Intentionally disabled: local server SSE + manual sync handle reconciliation without burning Firestore read units
    if (this.deferredFirestorePullTimer) {
      clearTimeout(this.deferredFirestorePullTimer);
      this.deferredFirestorePullTimer = null;
    }
  }

  private async initFirebaseSync() {
    const fb = await this.loadFirebaseClient();
    if (typeof window !== 'undefined') {
      // Automatic online & tab-focus reconciliation: push pending cloud mutations + ETag-checked server pull (0 Firestore reads)
      const triggerOnlineReconcile = () => {
        const now = Date.now();
        if (now - this.lastVisibilitySyncTime < 25000) return;
        this.lastVisibilitySyncTime = now;
        if (navigator.onLine === false) return;
        this.pullFromServer(false).catch(() => {});
        if (!fb.isFirestoreQuotaExhausted && this.hasPendingCloudPush && fb.auth.currentUser?.emailVerified) {
          this.pushToFirestore().catch(() => {});
        }
      };

      window.addEventListener('online', triggerOnlineReconcile);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerOnlineReconcile();
        }
      });
    }

    // Real-time Firestore listeners for ALL 10 single-document shards (Draft <-> Deploy auto-sync in both directions)
    const attachRealtimeAllShardListeners = () => {
      if (fb.isFirestoreQuotaExhausted) return;
      for (const shardId of fb.ALL_LIBRARY_SHARD_IDS) {
        if (this.realtimeShardUnsubs[shardId]) continue;
        const unsub = fb.subscribeLibraryShard(shardId, (snap) => {
          if (snap.fromCache) return;
          if (
            shardId === 'portal_content' &&
            (Object.keys(this.pendingPortalPatch).length > 0 || this.isPortalCommitInFlight)
          ) {
            return;
          }
          let changed = false;
          this.isApplyingRemoteFirestoreUpdate = true;
          try {
            changed = this.mergeRemoteShardPayload(shardId, snap.payload, snap.updatedAtMs);
          } finally {
            this.isApplyingRemoteFirestoreUpdate = false;
          }
          if (!changed) return;
          if (
            shardId === 'portal_content' ||
            shardId === 'karya_data' ||
            shardId === 'settings' ||
            shardId === 'settings_assets'
          ) {
            try {
              if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
                localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
              }
            } catch {}
          }
          this.schedulePersistRemoteStateLocally();
        });
        if (unsub) {
          this.realtimeShardUnsubs[shardId] = unsub;
        }
      }
    };
    attachRealtimeAllShardListeners();

    // When Google Auth connects: push pending changes immediately, ensure shared shards exist, and backfill HTML backups
    fb.subscribeFirebaseAuth((fbUser) => {
      if (fbUser) {
        this.firebaseAuthUser = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          photoURL: fbUser.photoURL,
        };
        this.isFirestoreConnected = !fb.isFirestoreQuotaExhausted;
        attachRealtimeAllShardListeners();
        this.notifyListeners();
        if (!fb.isFirestoreQuotaExhausted) {
          if (this.hasPendingCloudPush) {
            this.pushToFirestore().catch(() => {});
          } else if (!this.hasAutoBackfilledCloudShards && this.isFullDatabaseLoaded) {
            this.hasAutoBackfilledCloudShards = true;
            this.pushToFirestore(false, ['portal_content', 'karya_data']).catch(() => {});
          }
          if (!this.hasAutoBackfilledKaryaHtml) {
            this.hasAutoBackfilledKaryaHtml = true;
            setTimeout(() => {
              this.backfillMissingKaryaHtmlBackups().catch(() => {});
            }, 3000);
          }
        }
      } else {
        this.firebaseAuthUser = null;
        this.notifyListeners();
      }
    });
  }

  private async backfillMissingKaryaHtmlBackups(): Promise<void> {
    const fb = await this.loadFirebaseClient();
    if (!fb.auth.currentUser?.emailVerified || fb.isFirestoreQuotaExhausted) return;
    const list = Array.isArray(this.state.settings?.karyaSiswaGuru)
      ? this.state.settings.karyaSiswaGuru
      : [];
    for (const item of list) {
      const url = String(item?.mediaUrl || '').trim();
      const match = url.match(/^\/api\/karya\/html\/(html_[a-zA-Z0-9_]+)/);
      if (!match?.[1]) continue;
      const htmlId = match[1];
      const exists = await fb.doesKaryaHtmlBackupExist(htmlId);
      if (exists) continue;
      try {
        const res = await fetch(`/api/karya/html/${encodeURIComponent(htmlId)}?raw=1`);
        if (!res.ok) continue;
        const htmlContent = await res.text();
        if (!htmlContent.trim()) continue;
        const byteSize = new Blob([htmlContent]).size;
        if (byteSize > 700_000) continue;
        await fb.saveKaryaHtmlBackupToFirestore(
          htmlId,
          String(item?.judul || `${htmlId}.html`),
          htmlContent
        );
      } catch {
        // Non-blocking best-effort cloud backup
      }
    }
  }

  public async pushToFirestore(
    forceAll: boolean = false,
    onlyShards?: LibraryShardId[]
  ): Promise<boolean> {
    const fb = await this.loadFirebaseClient();
    if (fb.isFirestoreQuotaExhausted) {
      this.hasPendingCloudPush = true;
      return false;
    }
    if (!fb.auth.currentUser || !fb.auth.currentUser.emailVerified) {
      this.hasPendingCloudPush = true;
      return false;
    }
    this.isFirestoreSyncing = true;
    this.lastFirestoreSyncError = null;
    this.notifyListeners();

    try {
      const stripLargeCovers = (books: Buku[]) =>
        (books || []).map((b) => ({
          ...b,
          coverUrl: b.coverUrl && b.coverUrl.length > 2000 ? '' : b.coverUrl,
        }));
      const stripMemberPhotos = (members: Anggota[]) =>
        (members || []).map((m) => ({
          ...m,
          foto: m.foto && m.foto.length > 2000 ? '' : m.foto,
        }));

      // Build compact settings payload (<150 KB) + dedicated compressed settings_assets shard (<750 KB)
      // so Settings NEVER hit Firestore's 1MB document limit even when high-res logos/stamps are uploaded!
      const rawSettings: Record<string, any> = { ...this.state.settings };
      const compactSettings: Record<string, any> = { ...rawSettings };
      const cloudSettingsAssets: Record<string, string> = {};

      let totalAssetsBytes = 0;
      const MAX_TOTAL_ASSETS_BYTES = 720000;
      for (const key of DatabaseService.SETTINGS_MEDIA_KEYS) {
        const val = rawSettings[String(key)];
        if (typeof val === 'string' && val.startsWith('data:image/')) {
          if (val.length > 2000) {
            // Move base64 image out of settings into compressed settings_assets shard
            compactSettings[String(key)] = '';
            const remainingBudget = Math.max(0, MAX_TOTAL_ASSETS_BYTES - totalAssetsBytes);
            if (remainingBudget >= 20000) {
              const targetMaxChars = Math.min(72000, remainingBudget);
              const compressed = await this.compressDataUrlForCloud(val, targetMaxChars);
              if (compressed && compressed.length <= remainingBudget) {
                cloudSettingsAssets[String(key)] = compressed;
                totalAssetsBytes += compressed.length;
              }
            }
          }
        }
      }

      // Guard any other unexpectedly large base64 data URLs inside settings (e.g., petugasPenandatangan TTD/stempel)
      if (Array.isArray(compactSettings.petugasPenandatangan)) {
        compactSettings.petugasPenandatangan = compactSettings.petugasPenandatangan.map((p: any) => ({
          ...p,
          ttdUrl: typeof p?.ttdUrl === 'string' && p.ttdUrl.length > 8000 ? '' : p?.ttdUrl,
          stempelUrl: typeof p?.stempelUrl === 'string' && p.stempelUrl.length > 8000 ? '' : p?.stempelUrl,
        }));
      }

      // Guard any other unexpectedly huge base64 values inside settings (e.g., custom book covers / local PDF uploads)
      if (Array.isArray(compactSettings.ruangBacaReadLogs) && compactSettings.ruangBacaReadLogs.length > 100) {
        compactSettings.ruangBacaReadLogs = compactSettings.ruangBacaReadLogs.slice(0, 100);
      }
      if (Array.isArray(compactSettings.ruangBacaCustomBooks)) {
        compactSettings.ruangBacaCustomBooks = compactSettings.ruangBacaCustomBooks.map((cb: any) => {
          if (!cb || typeof cb !== 'object') return cb;
          const stripLargeDataUrl = (val: any) =>
            typeof val === 'string' && val.startsWith('data:') && val.length > 2000 ? '' : val;
          return {
            ...cb,
            image: stripLargeDataUrl(cb.image),
            attachment: stripLargeDataUrl(cb.attachment),
            sibiUrl: stripLargeDataUrl(cb.sibiUrl),
            sourceUrl: stripLargeDataUrl(cb.sourceUrl),
          };
        });
      }
      if (compactSettings.ruangBacaCoverOverrides && typeof compactSettings.ruangBacaCoverOverrides === 'object') {
        const safeOverrides: Record<string, string> = {};
        for (const [k, v] of Object.entries(compactSettings.ruangBacaCoverOverrides as Record<string, string>)) {
          if (typeof v === 'string' && v.length <= 2000) {
            safeOverrides[k] = v;
          }
        }
        compactSettings.ruangBacaCoverOverrides = safeOverrides;
      }

      // Keep karyaSiswaGuru in settings shard ultra-compact (strip huge base64 covers > 2KB)
      // while storing the full list (with covers up to 750KB budget) in the dedicated karya_data shard!
      const rawKaryaList: KaryaSiswaGuru[] = Array.isArray(rawSettings.karyaSiswaGuru)
        ? rawSettings.karyaSiswaGuru
        : [];
      if (Array.isArray(compactSettings.karyaSiswaGuru)) {
        compactSettings.karyaSiswaGuru = rawKaryaList.map((k) => ({
          ...k,
          coverUrl:
            typeof k?.coverUrl === 'string' &&
            k.coverUrl.startsWith('data:image/') &&
            k.coverUrl.length > 2000
              ? ''
              : k?.coverUrl,
        }));
      }
      const compactKaryaShardList: KaryaSiswaGuru[] = [];
      let karyaShardBytes = 64;
      const MAX_KARYA_SHARD_BYTES = 750_000;
      for (const k of rawKaryaList) {
        if (!k || !k.id) continue;
        let entry: KaryaSiswaGuru = { ...k };
        let entrySize = JSON.stringify(entry).length + 2;
        if (
          karyaShardBytes + entrySize > MAX_KARYA_SHARD_BYTES &&
          typeof entry.coverUrl === 'string' &&
          entry.coverUrl.startsWith('data:image/')
        ) {
          entry = { ...entry, coverUrl: '' };
          entrySize = JSON.stringify(entry).length + 2;
        }
        if (karyaShardBytes + entrySize <= MAX_KARYA_SHARD_BYTES) {
          compactKaryaShardList.push(entry);
          karyaShardBytes += entrySize;
        }
      }

      const dr = this.ensureDeletedRecords();
      const shardPayloads: Array<{
        id: LibraryShardId;
        count: number;
        payload: Record<string, unknown>;
      }> = [
        {
          id: 'catalog',
          count: this.state.buku.length,
          payload: {
            buku: stripLargeCovers(this.state.buku),
            pengarang: this.state.pengarang,
            penerbit: this.state.penerbit,
            kategori: this.state.kategori,
            subjek: this.state.subjek,
            rak: this.state.rak,
            deletedBuku: dr.buku || {},
          },
        },
        {
          id: 'exemplars',
          count: this.state.eksemplar.length,
          payload: {
            eksemplar: this.state.eksemplar,
            deletedEksemplar: dr.eksemplar || {},
          },
        },
        {
          id: 'members',
          count: this.state.anggota.length,
          payload: {
            anggota: stripMemberPhotos(this.state.anggota),
            kelas: this.state.kelas,
            deletedAnggota: dr.anggota || {},
          },
        },
        {
          id: 'users_data',
          count: this.state.users.length,
          payload: {
            users: this.state.users,
            deletedUsers: dr.users || {},
          },
        },
        {
          id: 'circulation',
          count: this.state.peminjaman.length + (this.state.reservasiBuku?.length || 0),
          payload: {
            peminjaman: this.state.peminjaman,
            pengembalian: this.state.pengembalian,
            denda: this.state.denda,
            reservasiBuku: this.state.reservasiBuku || [],
            deletedPeminjaman: dr.peminjaman || {},
            deletedPengembalian: dr.pengembalian || {},
            deletedDenda: dr.denda || {},
            deletedReservasiBuku: dr.reservasiBuku || {},
          },
        },
        {
          id: 'visits',
          count: this.state.kunjungan.length,
          payload: (() => {
            const reqList = this.state.requestBuku || [];
            const fbList = this.state.feedbackLayanan || [];
            const revList = this.state.ulasanBuku || [];
            const delKunjungan = dr.kunjungan || {};
            const delRequest = dr.requestBuku || {};
            const delFeedback = dr.feedbackLayanan || {};
            const delUlasan = dr.ulasanBuku || {};
            const delChat = dr.chatPesan || {};

            // Keep most recent chat messages within a 120KB budget
            const rawChats = [...(this.state.chatPesan || [])].sort((a, b) =>
              String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
            );
            const compactChats: ChatPesan[] = [];
            let chatBytes = 16;
            for (const msg of rawChats) {
              if (compactChats.length >= 250) break;
              const sz = JSON.stringify(msg).length + 2;
              if (chatBytes + sz > 120_000) break;
              compactChats.push(msg);
              chatBytes += sz;
            }
            compactChats.reverse();

            // Keep most recent logs within a 60KB budget
            const compactLogs: LogAktivitas[] = [];
            let logBytes = 16;
            for (const lg of (this.state.logs || []).slice(0, 120)) {
              const sz = JSON.stringify(lg).length + 2;
              if (logBytes + sz > 60_000) break;
              compactLogs.push(lg);
              logBytes += sz;
            }

            const basePayload = {
              requestBuku: reqList,
              feedbackLayanan: fbList,
              ulasanBuku: revList,
              chatPesan: compactChats,
              logs: compactLogs,
              deletedKunjungan: delKunjungan,
              deletedRequestBuku: delRequest,
              deletedFeedbackLayanan: delFeedback,
              deletedUlasanBuku: delUlasan,
              deletedChatPesan: delChat,
            };
            const baseBytes = JSON.stringify(basePayload).length;
            // Dynamically reserve exact remaining budget so visits shard NEVER exceeds Firestore's 920KB limit
            const maxKunjunganBytes = Math.max(40_000, 820_000 - baseBytes);
            const compactKunjungan: Kunjungan[] = [];
            let approxBytes = 64;
            for (const k of this.state.kunjungan) {
              const entry: Kunjungan = {
                id: k.id,
                nomorKunjungan: k.nomorKunjungan,
                tanggal: k.tanggal,
                waktuMasuk: k.waktuMasuk,
                ...(k.anggotaId ? { anggotaId: k.anggotaId } : {}),
                ...(k.nomorAnggota ? { nomorAnggota: k.nomorAnggota } : {}),
                nama: k.nama,
                ...(k.jenisKelamin ? { jenisKelamin: k.jenisKelamin } : {}),
                ...(k.kelas && k.kelas !== '-' ? { kelas: k.kelas } : {}),
                jenisPengunjung: k.jenisPengunjung,
                keperluan: k.keperluan,
                createdAt: '',
                ...(k.sumberData ? { sumberData: k.sumberData } : {}),
              };
              const entrySize = JSON.stringify(entry).length + 2;
              if (approxBytes + entrySize > maxKunjunganBytes) break;
              compactKunjungan.push(entry);
              approxBytes += entrySize;
            }
            return {
              kunjungan: compactKunjungan,
              ...basePayload,
            };
          })(),
        },
        {
          id: 'settings',
          count: 1,
          payload: {
            settings: compactSettings,
          },
        },
        {
          id: 'settings_assets',
          count: Object.keys(cloudSettingsAssets).length,
          payload: {
            assets: cloudSettingsAssets,
            _settingsAssetsUpdatedAt: Number(this.state.settings?._settingsUpdatedAt || Date.now()),
          },
        },
        {
          id: 'karya_data',
          count: compactKaryaShardList.length,
          payload: {
            karyaSiswaGuru: compactKaryaShardList,
            deletedKarya: dr.karya || {},
            karyaAllowDownloadUserIds: Array.isArray(rawSettings.karyaAllowDownloadUserIds)
              ? rawSettings.karyaAllowDownloadUserIds
              : [],
            karyaAllowSubmitUserIds: Array.isArray(rawSettings.karyaAllowSubmitUserIds)
              ? rawSettings.karyaAllowSubmitUserIds
              : [],
          },
        },
        {
          id: 'portal_content',
          count: 1,
          payload: {
            content: this.buildPortalContentCloudPayload(rawSettings),
          },
        },
      ];

      // Only write shards whose payload fingerprint actually changed (cuts Firestore quota usage drastically!)
      const shardFilter = onlyShards && onlyShards.length > 0 ? new Set(onlyShards) : null;
      const shardsToWrite = shardPayloads.filter((s) => {
        if (shardFilter && !shardFilter.has(s.id)) return false;
        if (s.id === 'settings_assets' && Object.keys(cloudSettingsAssets).length === 0 && !forceAll) {
          return false;
        }
        if (
          s.id === 'karya_data' &&
          compactKaryaShardList.length === 0 &&
          Object.keys(dr.karya || {}).length === 0 &&
          !forceAll
        ) {
          return false;
        }
        if (forceAll) return true;
        const fp = this.computeShardFingerprint(s.payload);
        return this.lastSyncedShardFingerprints[s.id] !== fp;
      });

      if (shardsToWrite.length === 0) {
        this.isFirestoreConnected = true;
        this.hasPendingCloudPush = false;
        this.lastFirestoreSync = new Date().toISOString();
        this.lastFirestoreSyncError = null;
        return true;
      }

      const results = await Promise.all(
        shardsToWrite.map(async (s) => {
          const res = await fb.saveLibraryShardToFirestore(s.id, s.count, s.payload);
          if (res.success) {
            this.lastSyncedShardFingerprints[s.id] = this.computeShardFingerprint(s.payload);
          }
          return res;
        })
      );

      const allSuccess = results.every((r) => r && r.success !== false);
      if (allSuccess) {
        this.isFirestoreConnected = true;
        this.hasPendingCloudPush = false;
        this.lastFirestoreSync = new Date().toISOString();
        this.lastFirestoreSyncError = null;
      } else {
        const firstErr = results.find((r) => r && r.error)?.error || 'Beberapa shard gagal disimpan';
        this.lastFirestoreSyncError = firstErr;
      }
      return allSuccess;
    } catch (err: any) {
      console.warn('Firestore autosave push error:', err);
      this.lastFirestoreSyncError = err?.message || 'Gagal autosave ke Firestore';
      return false;
    } finally {
      this.isFirestoreSyncing = false;
      this.notifyListeners();
    }
  }

  public flushPushToFirestore(): void {
    if (this.firestoreTimeout) {
      clearTimeout(this.firestoreTimeout);
      this.firestoreTimeout = null;
    }
    const fb = this.firebaseClientMod;
    if (fb?.auth?.currentUser && fb.auth.currentUser.emailVerified && !fb.isFirestoreQuotaExhausted) {
      this.pushToFirestore().catch(() => {});
    }
  }

  public getFirestoreSyncStatus(): {
    isConnected: boolean;
    isSyncing: boolean;
    lastSyncTime: string | null;
    error: string | null;
    authUser: { uid: string; email: string | null; displayName: string | null } | null;
  } {
    const currentFbUser = this.firebaseClientMod?.auth?.currentUser || null;
    return {
      isConnected: Boolean(currentFbUser?.emailVerified),
      isSyncing: this.isFirestoreSyncing,
      lastSyncTime: this.lastFirestoreSync,
      error: this.lastFirestoreSyncError,
      authUser: currentFbUser
        ? {
            uid: currentFbUser.uid,
            email: currentFbUser.email,
            displayName: currentFbUser.displayName,
          }
        : null,
    };
  }

  public async triggerManualFirestoreAutosave(): Promise<{ success: boolean; message: string; timestamp: string }> {
    const fb = await this.loadFirebaseClient();
    // Selalu tarik & gabungkan data terbaru dari Cloud (Draft <-> Deploy) terlebih dahulu
    await this.pullFromFirestore().catch(() => false);

    if (!fb.auth.currentUser || !fb.auth.currentUser.emailVerified) {
      return {
        success: true,
        message: `Data terbaru dari Cloud berhasil dimuat (${this.state.buku.length} buku, ${this.state.anggota.length} anggota). Hubungkan akun Google untuk mengirim perubahan lokal ke Cloud.`,
        timestamp: new Date().toISOString(),
      };
    }
    const ok = await this.pushToFirestore(true);
    return {
      success: ok,
      message: ok
        ? `Sinkronisasi 2 arah Draf & Deploy berhasil! (${this.state.buku.length} buku, ${this.state.eksemplar.length} eksemplar, ${this.state.anggota.length} anggota).`
        : `Gagal menyimpan ke Firestore: ${this.lastFirestoreSyncError || 'Periksa koneksi'}`,
      timestamp: new Date().toISOString(),
    };
  }

  public async pullFromFirestore(): Promise<boolean> {
    const fb = await this.loadFirebaseClient();
    if (fb.isFirestoreQuotaExhausted) {
      return false;
    }
    try {
      const [
        catalog,
        exemplars,
        members,
        usersData,
        circulation,
        visits,
        settingsShard,
        settingsAssetsShard,
        karyaDataShard,
        portalContentShard,
      ] = await Promise.all([
        fb.loadLibraryShardFromFirestore('catalog'),
        fb.loadLibraryShardFromFirestore('exemplars'),
        fb.loadLibraryShardFromFirestore('members'),
        fb.loadLibraryShardFromFirestore('users_data'),
        fb.loadLibraryShardFromFirestore('circulation'),
        fb.loadLibraryShardFromFirestore('visits'),
        fb.loadLibraryShardFromFirestore('settings'),
        fb.loadLibraryShardFromFirestore('settings_assets'),
        fb.loadLibraryShardFromFirestore('karya_data'),
        fb.loadLibraryShardFromFirestore('portal_content'),
      ]);

      let updated = false;
      if (catalog?.payload) updated = this.mergeRemoteShardPayload('catalog', catalog.payload, catalog.updatedAtMs) || updated;
      if (circulation?.payload) updated = this.mergeRemoteShardPayload('circulation', circulation.payload, circulation.updatedAtMs) || updated;
      if (exemplars?.payload) updated = this.mergeRemoteShardPayload('exemplars', exemplars.payload, exemplars.updatedAtMs) || updated;
      if (members?.payload) updated = this.mergeRemoteShardPayload('members', members.payload, members.updatedAtMs) || updated;
      if (usersData?.payload) updated = this.mergeRemoteShardPayload('users_data', usersData.payload, usersData.updatedAtMs) || updated;
      if (visits?.payload) updated = this.mergeRemoteShardPayload('visits', visits.payload, visits.updatedAtMs) || updated;
      if (settingsShard?.payload) updated = this.mergeRemoteShardPayload('settings', settingsShard.payload, settingsShard.updatedAtMs) || updated;
      if (settingsAssetsShard?.payload) updated = this.mergeRemoteShardPayload('settings_assets', settingsAssetsShard.payload, settingsAssetsShard.updatedAtMs) || updated;
      if (karyaDataShard?.payload) updated = this.mergeRemoteShardPayload('karya_data', karyaDataShard.payload, karyaDataShard.updatedAtMs) || updated;
      if (portalContentShard?.payload) updated = this.mergeRemoteShardPayload('portal_content', portalContentShard.payload, portalContentShard.updatedAtMs) || updated;

      if (updated) {
        this.persistRemoteStateLocally();
      }
      this.isFirestoreConnected = true;
      this.lastFirestoreSync = new Date().toISOString();
      this.notifyListeners();
      return updated;
    } catch (err) {
      console.warn('Firestore pull error:', err);
      return false;
    }
  }

  public async syncFromPublishedApp(): Promise<{
    success: boolean;
    message: string;
    counts?: {
      buku: number;
      eksemplar: number;
      anggota: number;
      users: number;
      peminjaman: number;
      pengembalian: number;
      denda: number;
      kunjungan: number;
    };
  }> {
    try {
      // 1. Pull & merge Cloud Firestore shards directly on client first
      await this.pullFromFirestore().catch(() => false);

      // 2. Also ask server to pull & merge from Cloud Firestore
      const res = await fetch('/api/sync-from-published', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      let serverCounts: any = undefined;
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          serverCounts = json.counts;
          const currentLoggedIn = this.state.currentUser;
          const mergedDeleted = this.mergeTombstoneMaps(this.state.deletedRecords, json.data.deletedRecords);
          const localSett = this.state.settings || DEFAULT_SETTINGS;
          const srvSett = (json.data.settings || {}) as Partial<Settings>;
          const localSettTime = Number(localSett._settingsUpdatedAt || 0);
          const srvSettTime = Number(srvSett._settingsUpdatedAt || 0);
          const localKarya = Array.isArray(localSett.karyaSiswaGuru) ? localSett.karyaSiswaGuru : [];
          const srvKarya = Array.isArray(srvSett.karyaSiswaGuru) ? srvSett.karyaSiswaGuru : [];
          const localCustom = Array.isArray(localSett.ruangBacaCustomBooks) ? localSett.ruangBacaCustomBooks : [];
          const srvCustom = Array.isArray(srvSett.ruangBacaCustomBooks) ? srvSett.ruangBacaCustomBooks : null;
          let resolvedSyncCustom = localCustom;
          if (srvCustom && (srvSettTime > localSettTime || localCustom.length === 0)) {
            const localById = new Map(localCustom.filter((b) => b && b.id).map((b) => [b.id, b]));
            resolvedSyncCustom = srvCustom.map((cb) => {
              const lb = cb?.id ? localById.get(cb.id) : undefined;
              if (!lb) return cb;
              return {
                ...lb,
                ...cb,
                image: cb.image && String(cb.image).trim() ? cb.image : lb.image,
                attachment: cb.attachment && String(cb.attachment).trim() ? cb.attachment : lb.attachment,
                sibiUrl: cb.sibiUrl && String(cb.sibiUrl).trim() ? cb.sibiUrl : lb.sibiUrl,
                sourceUrl: cb.sourceUrl && String(cb.sourceUrl).trim() ? cb.sourceUrl : lb.sourceUrl,
              };
            });
          } else if (srvCustom && localCustom.length > 0) {
            const srvById = new Map(srvCustom.filter((b) => b && b.id).map((b) => [b.id, b]));
            resolvedSyncCustom = localCustom.map((lb) => {
              const cb = lb?.id ? srvById.get(lb.id) : undefined;
              if (!cb) return lb;
              return {
                ...cb,
                ...lb,
                image: lb.image && String(lb.image).trim() ? lb.image : cb.image,
                attachment: lb.attachment && String(lb.attachment).trim() ? lb.attachment : cb.attachment,
                sibiUrl: lb.sibiUrl && String(lb.sibiUrl).trim() ? lb.sibiUrl : cb.sibiUrl,
                sourceUrl: lb.sourceUrl && String(lb.sourceUrl).trim() ? lb.sourceUrl : cb.sourceUrl,
              };
            });
          }
          const mergedSyncKarya = this.mergeKaryaItems(localKarya, srvKarya, mergedDeleted.karya);
          const mergedSettings: Settings = {
            ...DEFAULT_SETTINGS,
            ...(localSettTime >= srvSettTime ? { ...srvSett, ...localSett } : { ...localSett, ...srvSett }),
            ruangBacaCustomBooks: resolvedSyncCustom,
            ...(mergedSyncKarya.length > 0
              ? {
                  karyaSiswaGuru: mergedSyncKarya,
                  karyaPublishedCount: mergedSyncKarya.filter((k) => k?.status === 'TERBIT').length,
                }
              : {}),
            ...(Array.isArray(localSett.karyaAllowDownloadUserIds) &&
            localSett.karyaAllowDownloadUserIds.length > 0 &&
            (!Array.isArray(srvSett.karyaAllowDownloadUserIds) ||
              srvSett.karyaAllowDownloadUserIds.length === 0)
              ? { karyaAllowDownloadUserIds: localSett.karyaAllowDownloadUserIds }
              : {}),
            ...(Array.isArray(localSett.karyaAllowSubmitUserIds) &&
            localSett.karyaAllowSubmitUserIds.length > 0 &&
            (!Array.isArray(srvSett.karyaAllowSubmitUserIds) ||
              srvSett.karyaAllowSubmitUserIds.length === 0)
              ? { karyaAllowSubmitUserIds: localSett.karyaAllowSubmitUserIds }
              : {}),
            _settingsUpdatedAt: Math.max(localSettTime, srvSettTime),
          };
          const mergedManualLoans = this.mergeLoansCollection(this.state.peminjaman, json.data.peminjaman || [], mergedDeleted.peminjaman, false);
          this.state = this.sanitizeState({
            ...json.data,
            settings: mergedSettings,
            deletedRecords: mergedDeleted,
            buku: this.mergeBooksCollection(this.state.buku, json.data.buku || [], mergedDeleted.buku, false),
            eksemplar: this.reconcileExemplarStatuses(
              this.mergeExemplarsCollection(this.state.eksemplar, json.data.eksemplar || [], mergedDeleted.eksemplar, false),
              mergedManualLoans
            ),
            anggota: this.mergeMembersCollection(this.state.anggota, json.data.anggota || [], mergedDeleted.anggota, false),
            users: this.mergeCollectionsById(this.state.users, json.data.users || [], mergedDeleted.users, false, (u) => this.getUserTombstoneKeys(u)),
            kunjungan: this.mergeKunjunganCollection(this.state.kunjungan, json.data.kunjungan || [], mergedDeleted.kunjungan, false, 'incoming_authoritative_embed'),
            peminjaman: mergedManualLoans,
            pengembalian: this.mergeCollectionsById(this.state.pengembalian, json.data.pengembalian || [], mergedDeleted.pengembalian, false),
            denda: this.mergeCollectionsById(this.state.denda, json.data.denda || [], mergedDeleted.denda, false),
            requestBuku: this.mergeCollectionsById(this.state.requestBuku || [], json.data.requestBuku || [], mergedDeleted.requestBuku, false),
            feedbackLayanan: this.mergeCollectionsById(this.state.feedbackLayanan || [], json.data.feedbackLayanan || [], mergedDeleted.feedbackLayanan, false),
            reservasiBuku: this.mergeCollectionsById(this.state.reservasiBuku || [], json.data.reservasiBuku || [], mergedDeleted.reservasiBuku, false),
            ulasanBuku: this.mergeCollectionsById(this.state.ulasanBuku || [], json.data.ulasanBuku || [], mergedDeleted.ulasanBuku, false),
            chatPesan: this.mergeCollectionsById(this.state.chatPesan || [], json.data.chatPesan || [], mergedDeleted.chatPesan, false).sort((a, b) =>
              String(a.timestamp || '').localeCompare(String(b.timestamp || ''))
            ),
            currentUser: currentLoggedIn,
          });
          this.persistRemoteStateLocally();
        }
      }

      // 3. If authenticated with Google, push merged state back so both Draft & Deployed stay identical!
      const fb = this.firebaseClientMod;
      if (fb?.auth?.currentUser && fb.auth.currentUser.emailVerified && !fb.isFirestoreQuotaExhausted) {
        await this.pushToFirestore().catch(() => false);
      }

      return {
        success: true,
        message: 'Sinkronisasi dua arah antara Draf dan Deploy berhasil disamakan!',
        counts: serverCounts || {
          buku: this.state.buku.length,
          eksemplar: this.state.eksemplar.length,
          anggota: this.state.anggota.length,
          users: this.state.users.length,
          peminjaman: this.state.peminjaman.length,
          pengembalian: this.state.pengembalian.length,
          denda: this.state.denda.length,
          kunjungan: this.state.kunjungan.length,
        },
      };
    } catch (err: any) {
      const pulled = await this.pullFromFirestore();
      return {
        success: pulled,
        message: pulled
          ? 'Data dari Cloud Firestore (Draf & Deploy) berhasil disinkronkan!'
          : err?.message || 'Gagal menyinkronkan data antara Draf dan Deploy.',
      };
    }
  }

  public async pushAllShardsToFirestore(): Promise<boolean> {
    return this.pushToFirestore();
  }

  public async pullAllShardsFromFirestore(): Promise<boolean> {
    return this.pullFromFirestore();
  }

  public async pushToGoogleAppsScript(customUrl?: string): Promise<{
    success: boolean;
    message: string;
    timestamp?: string;
    url?: string;
  }> {
    try {
      const targetUrl =
        (customUrl || this.state.settings.googleAppsScriptUrl || '').trim() ||
        'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec';

      if (customUrl && customUrl.trim() !== this.state.settings.googleAppsScriptUrl) {
        this.state.settings.googleAppsScriptUrl = customUrl.trim();
        this.saveToStorage();
      }

      const res = await fetch('/api/gas-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          data: { ...this.state, currentUser: null, _revision: this.stateRevision },
        }),
      });
      const json = await res.json();
      return {
        success: Boolean(json.success),
        message: json.message || 'Sinkronisasi ke Google Apps Script selesai.',
        timestamp: json.timestamp,
        url: json.url || targetUrl,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Gagal menghubungi server sinkronisasi Google Apps Script.',
      };
    }
  }

  public getCurrentUser(): User | null {
    return this.state.currentUser;
  }

  private initBroadcastChannel() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.syncChannel = new BroadcastChannel('siperpus_realtime_sync_channel');
        this.syncChannel.onmessage = async (event) => {
          if (event.data?.clientId && event.data.clientId === this.syncClientId) return;
          if (event.data?.type === 'PORTAL_CONTENT_UPDATED') {
            const contentRev = Number(event.data?.contentRevision || 0);
            const localRev = Number(this.state.settings?.publikContentRevision || 0);
            if (contentRev > 0 && contentRev <= localRev) return;
            if (event.data?.patch && !event.data?.hasLargeMedia) {
              this.applyIncomingPortalContentPatch(event.data.patch, {
                revision: Number(event.data.revision || 0),
                contentRevision: contentRev,
                updatedAt: Number(event.data.updatedAt || Date.now()),
                updatedBy: event.data.updatedBy || null,
              });
            } else {
              await this.pullPortalContentFromServer();
            }
            return;
          }
          if (event.data?.type === 'DB_MUTATED') {
            const incomingRevision = Number(event.data?.revision || 0);
            if (incomingRevision > this.stateRevision) {
              const idbSaved = await this.loadFromIndexedDb();
              if (idbSaved && idbSaved.state && Number(idbSaved.revision || 0) >= incomingRevision) {
                const currentLoggedIn = this.state.currentUser;
                this.stateRevision = Number(idbSaved.revision || incomingRevision);
                this.state = this.sanitizeState({
                  ...idbSaved.state,
                  currentUser: currentLoggedIn,
                });
                this.notifyListeners();
              } else {
                this.pullFromServer();
              }
            }
          }
        };
      } catch (err) {
        console.warn('BroadcastChannel sync init:', err);
      }
    }
  }

  /**
   * Ensure the complete authoritative database (users, full members, print settings, logs)
   * is loaded from /api/db. Called automatically on Login, Admin access, or before any server push.
   */
  public async ensureFullDatabaseLoaded(): Promise<boolean> {
    if (this.isFullDatabaseLoaded) return true;
    if (this.fullDatabaseLoadPromise) return this.fullDatabaseLoadPromise;

    this.fullDatabaseLoadPromise = (async () => {
      try {
        const res = await fetch('/api/db');
        if (!res.ok) return false;
        const json = await res.json();
        if (!json?.success || !json?.data) return false;

        const serverRevision = Number(json.data._revision || 0);
        const currentLoggedIn = this.state.currentUser;
        const wasPartialPublic = Boolean((this.state as any)._partialPublicMode);
        const mergedDeletedRecords = this.mergeTombstoneMaps(
          wasPartialPublic ? undefined : this.state.deletedRecords,
          json.data.deletedRecords
        );

        // Preserve any new records created during lightweight public mode (e.g. Buku Tamu, Request Buku, Ulasan, Daftar Mandiri)
        const preferServerOnTie = true;
        const mergedBuku = this.mergeBooksCollection(
          this.state.buku,
          Array.isArray(json.data.buku) ? json.data.buku : [],
          mergedDeletedRecords.buku,
          preferServerOnTie
        );
        const mergedEksemplar = this.mergeExemplarsCollection(
          wasPartialPublic ? [] : this.state.eksemplar,
          Array.isArray(json.data.eksemplar) ? json.data.eksemplar : [],
          mergedDeletedRecords.eksemplar,
          preferServerOnTie
        );
        const serverMemberIds = new Set(
          (Array.isArray(json.data.anggota) ? json.data.anggota : []).map((a: any) => String(a?.id || ''))
        );
        const newlyRegisteredPublicMembers = wasPartialPublic
          ? (this.state.anggota || []).filter((a) => a?.id && !serverMemberIds.has(String(a.id)))
          : this.state.anggota;
        const mergedAnggota = this.mergeMembersCollection(
          newlyRegisteredPublicMembers,
          Array.isArray(json.data.anggota) ? json.data.anggota : [],
          mergedDeletedRecords.anggota,
          preferServerOnTie
        );

        const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
        const serverSettingsTime = Number(json.data.settings?._settingsUpdatedAt || 0);
        const localKarya = Array.isArray(this.state.settings?.karyaSiswaGuru)
          ? this.state.settings.karyaSiswaGuru
          : [];
        const serverKarya = Array.isArray(json.data.settings?.karyaSiswaGuru)
          ? json.data.settings.karyaSiswaGuru
          : [];
        const mergedHydratedKarya = this.mergeKaryaItems(
          localKarya,
          serverKarya,
          mergedDeletedRecords.karya
        );
        const mergedKaryaFallback =
          mergedHydratedKarya.length > 0
            ? {
                karyaSiswaGuru: mergedHydratedKarya,
                karyaPublishedCount: mergedHydratedKarya.filter((k) => k?.status === 'TERBIT').length,
              }
            : {};
        const localAllowDl = Array.isArray(this.state.settings?.karyaAllowDownloadUserIds)
          ? this.state.settings.karyaAllowDownloadUserIds
          : [];
        const serverAllowDl = Array.isArray(json.data.settings?.karyaAllowDownloadUserIds)
          ? json.data.settings.karyaAllowDownloadUserIds
          : [];
        const localAllowSub = Array.isArray(this.state.settings?.karyaAllowSubmitUserIds)
          ? this.state.settings.karyaAllowSubmitUserIds
          : [];
        const serverAllowSub = Array.isArray(json.data.settings?.karyaAllowSubmitUserIds)
          ? json.data.settings.karyaAllowSubmitUserIds
          : [];

        const resolvedSettings: Settings = {
          ...DEFAULT_SETTINGS,
          ...(localSettingsTime > serverSettingsTime
            ? { ...(json.data.settings || {}), ...(this.state.settings || {}) }
            : { ...(this.state.settings || {}), ...(json.data.settings || {}) }),
          ...mergedKaryaFallback,
          ...(localAllowDl.length > 0 && serverAllowDl.length === 0
            ? { karyaAllowDownloadUserIds: localAllowDl }
            : {}),
          ...(localAllowSub.length > 0 && serverAllowSub.length === 0
            ? { karyaAllowSubmitUserIds: localAllowSub }
            : {}),
          ...(wasPartialPublic && this.state.settings?.ruangBacaReadStats
            ? {
                ruangBacaReadStats: {
                  ...(json.data.settings?.ruangBacaReadStats || {}),
                  ...(this.state.settings.ruangBacaReadStats || {}),
                },
              }
            : {}),
          ...(wasPartialPublic && Array.isArray(this.state.settings?.ruangBacaReadLogs) && this.state.settings.ruangBacaReadLogs.length > 0
            ? {
                ruangBacaReadLogs: this.mergeCollectionsById(
                  this.state.settings.ruangBacaReadLogs as any[],
                  (json.data.settings?.ruangBacaReadLogs || []) as any[],
                  undefined,
                  false
                ).slice(0, 150),
              }
            : {}),
          _settingsUpdatedAt: Math.max(localSettingsTime, serverSettingsTime),
        };

        const mergedFullLoans = this.mergeLoansCollection(this.state.peminjaman, json.data.peminjaman || [], mergedDeletedRecords.peminjaman, preferServerOnTie);
        const fullCandidate: any = {
          ...json.data,
          deletedRecords: mergedDeletedRecords,
          buku: mergedBuku,
          eksemplar: this.reconcileExemplarStatuses(mergedEksemplar, mergedFullLoans),
          anggota: mergedAnggota,
          settings: resolvedSettings,
          kunjungan: this.mergeKunjunganCollection(this.state.kunjungan, json.data.kunjungan || [], mergedDeletedRecords.kunjungan, preferServerOnTie, 'incoming_authoritative_embed'),
          peminjaman: mergedFullLoans,
          pengembalian: this.mergeCollectionsById(this.state.pengembalian, json.data.pengembalian || [], mergedDeletedRecords.pengembalian, preferServerOnTie),
          denda: this.mergeCollectionsById(this.state.denda, json.data.denda || [], mergedDeletedRecords.denda, preferServerOnTie),
          requestBuku: this.mergeCollectionsById(this.state.requestBuku || [], json.data.requestBuku || [], mergedDeletedRecords.requestBuku, preferServerOnTie),
          feedbackLayanan: this.mergeCollectionsById(this.state.feedbackLayanan || [], json.data.feedbackLayanan || [], mergedDeletedRecords.feedbackLayanan, preferServerOnTie),
          reservasiBuku: this.mergeCollectionsById(this.state.reservasiBuku || [], json.data.reservasiBuku || [], mergedDeletedRecords.reservasiBuku, preferServerOnTie),
          ulasanBuku: this.mergeCollectionsById(this.state.ulasanBuku || [], json.data.ulasanBuku || [], mergedDeletedRecords.ulasanBuku, preferServerOnTie),
          chatPesan: this.mergeCollectionsById(this.state.chatPesan || [], json.data.chatPesan || [], mergedDeletedRecords.chatPesan, preferServerOnTie),
          logs: this.mergeCollectionsById(this.state.logs, json.data.logs || [], undefined, preferServerOnTie),
          users: this.mergeCollectionsById(
            wasPartialPublic ? (this.state.users || []).filter((u) => !['USR-001', 'USR-002', 'USR-003'].includes(u.id)) : this.state.users,
            json.data.users || [],
            mergedDeletedRecords.users,
            preferServerOnTie,
            (u) => this.getUserTombstoneKeys(u)
          ),
          currentUser: currentLoggedIn || null,
        };
        delete fullCandidate._partialPublicMode;

        this.state = this.sanitizeState(fullCandidate);
        this.isFullDatabaseLoaded = true;
        this.stateRevision = Math.max(this.stateRevision, serverRevision);
        (this.state as any)._revision = this.stateRevision;
        const etag = res.headers.get('ETag');
        if (etag) this.lastServerEtag = etag;
        this.scheduleIndexedDbSave(this.state, this.stateRevision);
        this.saveLightweightLocalMeta();
        this.isServerConnected = true;
        this.lastServerSync = new Date().toISOString();
        this.notifyListeners();
        return true;
      } catch (err) {
        console.warn('Full database hydration warning:', err);
        return false;
      } finally {
        this.fullDatabaseLoadPromise = null;
      }
    })();

    return this.fullDatabaseLoadPromise;
  }

  private async initServerSync() {
    try {
      const hasCachedFullState =
        this.isFullDatabaseLoaded &&
        Array.isArray(this.state.buku) &&
        this.state.buku.length > 0 &&
        this.stateRevision > 0;

      // For first-time public visitors without an active login session, fetch the lightweight
      // ?mode=public payload (~65% smaller: skips 1,310 user accounts, 1,000 logs, tombstones, and print TTD/stempel)
      const useLightweightPublicBoot = !this.state.currentUser && !hasCachedFullState;

      const syncUrl = useLightweightPublicBoot
        ? '/api/db?mode=public'
        : hasCachedFullState
        ? `/api/db?rev=${encodeURIComponent(String(this.stateRevision))}`
        : '/api/db';
      const reqHeaders: HeadersInit =
        !useLightweightPublicBoot && hasCachedFullState && this.lastServerEtag
          ? { 'If-None-Match': this.lastServerEtag }
          : {};
      const res = await fetch(syncUrl, { headers: reqHeaders });
      if (res.status === 304) {
        this.isServerConnected = true;
        this.lastServerSync = new Date().toISOString();
      } else if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          if (useLightweightPublicBoot && json.data._partialPublicMode) {
            const serverRevision = Number(json.data._revision || 0);
            const currentLoggedIn = this.state.currentUser;
            const resolvedPublicSettings: Settings = {
              ...DEFAULT_SETTINGS,
              ...this.state.settings,
              ...(json.data.settings || {}),
              // Never let redacted public placeholders wipe cached local karya data before login
              ...(Array.isArray(this.state.settings?.karyaSiswaGuru) &&
              this.state.settings.karyaSiswaGuru.length > 0
                ? { karyaSiswaGuru: this.state.settings.karyaSiswaGuru }
                : {}),
              ...(Array.isArray(this.state.settings?.karyaAllowDownloadUserIds) &&
              this.state.settings.karyaAllowDownloadUserIds.length > 0
                ? { karyaAllowDownloadUserIds: this.state.settings.karyaAllowDownloadUserIds }
                : {}),
              ...(Array.isArray(this.state.settings?.karyaAllowSubmitUserIds) &&
              this.state.settings.karyaAllowSubmitUserIds.length > 0
                ? { karyaAllowSubmitUserIds: this.state.settings.karyaAllowSubmitUserIds }
                : {}),
            };
            const partialState: any = this.sanitizeState({
              ...this.state,
              ...json.data,
              settings: resolvedPublicSettings,
              users: this.state.users,
              currentUser: currentLoggedIn || null,
            });
            partialState._partialPublicMode = true;
            this.state = partialState;
            this.stateRevision = Math.max(this.stateRevision, serverRevision);
            (this.state as any)._revision = this.stateRevision;
            this.isFullDatabaseLoaded = false;
            this.isServerConnected = true;
            this.lastServerSync = new Date().toISOString();
            this.notifyListeners();
          } else {
            // If user already started uploading/editing before initial GET completed, push local state!
            const serverRevision = Number(json.data._revision || 0);
            if (this.hasPendingPush && (Date.now() - this.lastLocalMutationTime < 5000)) {
              this.isFullDatabaseLoaded = true;
              await this.pushToServer();
              return;
            }

            const currentLoggedIn = this.state.currentUser;
            const serverBooks = Array.isArray(json.data.buku) ? json.data.buku : [];
            const serverEx = Array.isArray(json.data.eksemplar) ? json.data.eksemplar : [];
            const serverMembers = Array.isArray(json.data.anggota) ? json.data.anggota : [];
            const serverExplicitlyClearedAt = Number(json.data._clearedAt || 0);
            const localClearedAt = Number((this.state as any)._clearedAt || 0);
            const preferServerOnTie = serverRevision >= this.stateRevision;

            const mergedDeletedRecords = this.mergeTombstoneMaps(
              this.state.deletedRecords,
              json.data.deletedRecords
            );

            const mergedBuku =
              serverExplicitlyClearedAt > localClearedAt && serverBooks.length === 0
                ? []
                : localClearedAt > serverExplicitlyClearedAt && this.state.buku.length === 0
                ? []
                : this.mergeBooksCollection(this.state.buku, serverBooks, mergedDeletedRecords.buku, preferServerOnTie);

            const mergedEksemplar =
              serverExplicitlyClearedAt > localClearedAt && serverEx.length === 0
                ? []
                : localClearedAt > serverExplicitlyClearedAt && this.state.eksemplar.length === 0
                ? []
                : this.mergeExemplarsCollection(this.state.eksemplar, serverEx, mergedDeletedRecords.eksemplar, preferServerOnTie);

            const mergedAnggota = this.mergeMembersCollection(
              this.state.anggota,
              serverMembers,
              mergedDeletedRecords.anggota,
              preferServerOnTie
            );

            const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
            const serverSettingsTime = Number(json.data.settings?._settingsUpdatedAt || 0);
            const localKaryaInit = Array.isArray(this.state.settings?.karyaSiswaGuru)
              ? this.state.settings.karyaSiswaGuru
              : [];
            const serverKaryaInit = Array.isArray(json.data.settings?.karyaSiswaGuru)
              ? json.data.settings.karyaSiswaGuru
              : [];
            const safeMergedKaryaInit = this.mergeKaryaItems(localKaryaInit, serverKaryaInit);
            let needPushBackToServer = false;

            // Sinkronisasi Pengaturan Dua Arah: Selalu ambil yang paling mutakhir + lindungi karyaSiswaGuru
            let resolvedInitSettings: Settings;
            if (localSettingsTime > serverSettingsTime && this.state.settings) {
              resolvedInitSettings = {
                ...DEFAULT_SETTINGS,
                ...(json.data.settings || {}),
                ...this.state.settings,
                ...(safeMergedKaryaInit.length > 0
                  ? {
                      karyaSiswaGuru: safeMergedKaryaInit,
                      karyaPublishedCount: safeMergedKaryaInit.filter((k) => k?.status === 'TERBIT').length,
                    }
                  : {}),
                _settingsUpdatedAt: localSettingsTime,
              };
              needPushBackToServer = true;
            } else {
              resolvedInitSettings = {
                ...DEFAULT_SETTINGS,
                ...this.state.settings,
                ...(json.data.settings || {}),
                ...(safeMergedKaryaInit.length > 0
                  ? {
                      karyaSiswaGuru: safeMergedKaryaInit,
                      karyaPublishedCount: safeMergedKaryaInit.filter((k) => k?.status === 'TERBIT').length,
                    }
                  : {}),
                _settingsUpdatedAt: Math.max(localSettingsTime, serverSettingsTime),
              };
            }

            // Jika lokal punya catatan penghapusan (tombstone) yang belum ada di server, dorong balik ke server
            if (
              JSON.stringify(mergedDeletedRecords) !==
              JSON.stringify(this.mergeTombstoneMaps(json.data.deletedRecords, undefined))
            ) {
              needPushBackToServer = true;
            }

            const mergedInitLoans = this.mergeLoansCollection(this.state.peminjaman, json.data.peminjaman || [], mergedDeletedRecords.peminjaman, preferServerOnTie);
            this.state = this.sanitizeState({
              ...json.data,
              deletedRecords: mergedDeletedRecords,
              buku: mergedBuku,
              eksemplar: this.reconcileExemplarStatuses(mergedEksemplar, mergedInitLoans),
              anggota: mergedAnggota,
              pengarang:
                this.state.pengarang.length > (json.data.pengarang?.length || 0)
                  ? this.state.pengarang
                  : json.data.pengarang || INITIAL_PENGARANG,
              penerbit:
                this.state.penerbit.length > (json.data.penerbit?.length || 0)
                  ? this.state.penerbit
                  : json.data.penerbit || INITIAL_PENERBIT,
              rak:
                this.state.rak.length > (json.data.rak?.length || 0)
                  ? this.state.rak
                  : json.data.rak || INITIAL_RAK,
              settings: resolvedInitSettings,
              kunjungan: this.mergeKunjunganCollection(this.state.kunjungan, json.data.kunjungan || [], mergedDeletedRecords.kunjungan, preferServerOnTie, 'incoming_authoritative_embed'),
              peminjaman: mergedInitLoans,
              pengembalian: this.mergeCollectionsById(this.state.pengembalian, json.data.pengembalian || [], mergedDeletedRecords.pengembalian, preferServerOnTie),
              denda: this.mergeCollectionsById(this.state.denda, json.data.denda || [], mergedDeletedRecords.denda, preferServerOnTie),
              requestBuku: this.mergeCollectionsById(this.state.requestBuku || [], json.data.requestBuku || [], mergedDeletedRecords.requestBuku, preferServerOnTie),
              feedbackLayanan: this.mergeCollectionsById(this.state.feedbackLayanan || [], json.data.feedbackLayanan || [], mergedDeletedRecords.feedbackLayanan, preferServerOnTie),
              reservasiBuku: this.mergeCollectionsById(this.state.reservasiBuku || [], json.data.reservasiBuku || [], mergedDeletedRecords.reservasiBuku, preferServerOnTie),
              ulasanBuku: this.mergeCollectionsById(this.state.ulasanBuku || [], json.data.ulasanBuku || [], mergedDeletedRecords.ulasanBuku, preferServerOnTie),
              chatPesan: this.mergeCollectionsById(this.state.chatPesan || [], json.data.chatPesan || [], mergedDeletedRecords.chatPesan, preferServerOnTie),
              logs: this.mergeCollectionsById(this.state.logs, json.data.logs || [], undefined, preferServerOnTie),
              users: this.mergeCollectionsById(this.state.users, json.data.users || [], mergedDeletedRecords.users, preferServerOnTie, (u) => this.getUserTombstoneKeys(u)),
              currentUser: currentLoggedIn || null,
            });
            delete (this.state as any)._partialPublicMode;
            this.isFullDatabaseLoaded = true;

            if (needPushBackToServer) {
              setTimeout(() => {
                this.pushToServer(true).catch(() => {});
              }, 300);
            }

            this.stateRevision = Math.max(this.stateRevision, serverRevision);
            (this.state as any)._revision = this.stateRevision;
            this.hasPendingPush = false;
            const etag = res.headers.get('ETag');
            if (etag) this.lastServerEtag = etag;

            this.scheduleIndexedDbSave(this.state, this.stateRevision);
            this.saveLightweightLocalMeta();
            this.isServerConnected = true;
            this.lastServerSync = new Date().toISOString();
            this.notifyListeners();
          }
        } else {
          this.isFullDatabaseLoaded = true;
          await this.pushToServer();
          this.isServerConnected = true;
          this.lastServerSync = new Date().toISOString();
        }
      }
    } catch (e) {
      console.warn('Initial server sync warning (using local database)', e);
    }

    if (typeof window !== 'undefined') {
      // Real-time Server-Sent Events (SSE) subscription with auto-reconnect for instant Admin <-> All Users sync
      if ('EventSource' in window) {
        let sseReconnectAttempts = 0;
        let sseSource: EventSource | null = null;
        let sseReconnectTimer: any = null;

        const connectSse = () => {
          try {
            if (sseSource) {
              try {
                sseSource.close();
              } catch {}
            }
            sseSource = new EventSource('/api/events');
            sseSource.onopen = () => {
              const wasReconnect = sseReconnectAttempts > 0;
              sseReconnectAttempts = 0;
              if (wasReconnect) {
                this.pullFromServer().catch(() => {});
              }
            };
            sseSource.onmessage = (event) => {
              try {
                const payload = JSON.parse(event.data);
                if (payload?.type === 'DB_UPDATED') {
                  // Ignore self-echo SSE events to prevent sync loops
                  if (payload?.clientId && payload.clientId === this.syncClientId) return;
                  if (payload?.source === 'portal-content') {
                    const incomingContentRev = Number(payload?.contentRevision || 0);
                    const localContentRev = Number(this.state.settings?.publikContentRevision || 0);
                    if (incomingContentRev > 0 && incomingContentRev <= localContentRev) return;
                    if (payload?.portalContentPatch && !payload?.hasLargeMedia) {
                      this.applyIncomingPortalContentPatch(payload.portalContentPatch, {
                        revision: Number(payload?.revision || 0),
                        contentRevision: incomingContentRev,
                        updatedAt: Number(payload?.updatedAt || Date.now()),
                        updatedBy: payload?.updatedBy || null,
                      });
                    } else {
                      this.pullPortalContentFromServer().catch(() => {});
                    }
                    return;
                  }
                  const incomingRev = Number(payload?.revision || 0);
                  const isServerOriginatedMutation = [
                    'feedback-submit',
                    'kiosk-checkin',
                    'patch',
                    'backup-restore',
                    'embed-visits-sync',
                    'buku-tamu-gas-sync',
                    'sirkulasi-gas-sync',
                    'sync-published',
                    'settings-update',
                  ].includes(String(payload?.source || ''));
                  // Skip self-echo SSE events when our client already has this revision
                  if (!isServerOriginatedMutation && incomingRev > 0 && incomingRev <= this.stateRevision) return;
                  this.pullFromServer(false);
                }
              } catch {}
            };
            sseSource.onerror = () => {
              if (sseSource && sseSource.readyState === EventSource.CLOSED) {
                sseReconnectAttempts = Math.min(sseReconnectAttempts + 1, 5);
                const delayMs = Math.min(30000, 2000 * sseReconnectAttempts);
                if (sseReconnectTimer) clearTimeout(sseReconnectTimer);
                sseReconnectTimer = setTimeout(connectSse, delayMs);
              }
            };
          } catch {}
        };
        connectSse();
      }

      // Lightweight ETag-backed periodic sync (304 Not Modified = 0 bytes when unchanged); catches any silent SSE drops fast
      setInterval(() => {
        if (document.visibilityState === 'visible' && navigator.onLine !== false) {
          this.pullFromServer().catch(() => {});
        }
      }, 25000);
    }
  }

  public async getServerHealth(): Promise<any | null> {
    try {
      const res = await fetch('/api/health');
      if (res.ok) return await res.json();
      return null;
    } catch {
      return null;
    }
  }

  public async getServerBackups(): Promise<{ filename: string; sizeBytes: number; createdAt: string }[]> {
    try {
      const res = await fetch('/api/backups');
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.backups) ? json.backups : [];
      }
      return [];
    } catch {
      return [];
    }
  }

  public async createServerBackup(label: string = 'manual'): Promise<boolean> {
    try {
      await this.pushToServer();
      const res = await fetch('/api/backups/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async restoreServerBackup(filename: string): Promise<boolean> {
    try {
      const res = await fetch('/api/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const currentLoggedIn = this.state.currentUser;
          this.state = this.sanitizeState({
            ...json.data,
            currentUser: currentLoggedIn,
          });
          this.saveToStorage();
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  private scheduleDeferredServerPull(delayMs: number = 1200): void {
    this.pendingRemotePull = true;
    if (this.pendingRemotePullTimer) return;
    this.pendingRemotePullTimer = setTimeout(() => {
      this.pendingRemotePullTimer = null;
      if (!this.pendingRemotePull) return;
      this.pendingRemotePull = false;
      this.pullFromServer(false).catch(() => {});
    }, delayMs);
  }

  public async pullFromServer(forceBypassEtag: boolean = false) {
    // GUARD: Defer rather than drop remote updates if local push is active or just mutated
    if (
      this.isSendingToServer ||
      (!forceBypassEtag && (this.hasPendingPush || Date.now() - this.lastLocalMutationTime < 2500))
    ) {
      const waitMs = Math.max(800, 2600 - (Date.now() - this.lastLocalMutationTime));
      this.scheduleDeferredServerPull(Math.min(waitMs, 2600));
      return;
    }

    try {
      const stayLightweightPublic = !this.isFullDatabaseLoaded && !this.state.currentUser;
      const headers: Record<string, string> = {};
      if (!forceBypassEtag) {
        const activeEtag = stayLightweightPublic ? this.lastServerPublicEtag : this.lastServerEtag;
        if (activeEtag) headers['If-None-Match'] = activeEtag;
      }
      const pullUrl = stayLightweightPublic
        ? `/api/db?mode=public&rev=${forceBypassEtag ? 0 : this.stateRevision}`
        : `/api/db?rev=${forceBypassEtag ? 0 : this.stateRevision}`;
      const res = await fetch(pullUrl, { headers });
      if (res.status === 304) {
        this.isServerConnected = true;
        return;
      }
      if (res.ok) {
        const etag = res.headers.get('ETag');
        if (etag) {
          if (stayLightweightPublic) this.lastServerPublicEtag = etag;
          else this.lastServerEtag = etag;
        }
        const json = await res.json();
        if (json.success && json.data) {
          if (stayLightweightPublic && json.data._partialPublicMode) {
            const serverRevision = Number(json.data._revision || 0);
            const partialState: any = this.sanitizeState({
              ...this.state,
              ...json.data,
              settings: {
                ...DEFAULT_SETTINGS,
                ...this.state.settings,
                ...(json.data.settings || {}),
                ...(Array.isArray(this.state.settings?.karyaSiswaGuru) &&
                this.state.settings.karyaSiswaGuru.length > 0
                  ? { karyaSiswaGuru: this.state.settings.karyaSiswaGuru }
                  : {}),
                ...(Array.isArray(this.state.settings?.karyaAllowDownloadUserIds) &&
                this.state.settings.karyaAllowDownloadUserIds.length > 0
                  ? { karyaAllowDownloadUserIds: this.state.settings.karyaAllowDownloadUserIds }
                  : {}),
                ...(Array.isArray(this.state.settings?.karyaAllowSubmitUserIds) &&
                this.state.settings.karyaAllowSubmitUserIds.length > 0
                  ? { karyaAllowSubmitUserIds: this.state.settings.karyaAllowSubmitUserIds }
                  : {}),
              },
              users: this.state.users,
              currentUser: this.state.currentUser,
            });
            partialState._partialPublicMode = true;
            this.state = partialState;
            this.stateRevision = Math.max(this.stateRevision, serverRevision);
            (this.state as any)._revision = this.stateRevision;
            this.isServerConnected = true;
            this.lastServerSync = new Date().toISOString();
            this.notifyListeners();
            return;
          }
          // Double check guard after async fetch (respect forceBypassEtag so post-login pulls are never dropped)
          if (
            this.isSendingToServer ||
            (!forceBypassEtag && (this.hasPendingPush || Date.now() - this.lastLocalMutationTime < 2500))
          ) {
            this.scheduleDeferredServerPull(1500);
            return;
          }

          const serverRevision = Number(json.data._revision || 0);
          // If local state has a newer revision and has pending changes, keep local authoritative and push to server
          if (this.hasPendingPush && this.stateRevision > serverRevision) {
            this.pushToServer().catch(() => {});
            return;
          }

          const currentLoggedIn = this.state.currentUser;
          const localSettingsTime = Number(this.state.settings?._settingsUpdatedAt || 0);
          const serverSettingsTime = Number(json.data.settings?._settingsUpdatedAt || 0);

          let mergedServerSettings: Settings;
          if (serverSettingsTime > localSettingsTime && json.data.settings) {
            // Server punya pembaruan pengaturan yang lebih baru
            mergedServerSettings = {
              ...DEFAULT_SETTINGS,
              ...this.state.settings,
              ...json.data.settings,
              _settingsUpdatedAt: serverSettingsTime,
            };
          } else if (localSettingsTime > serverSettingsTime && this.state.settings) {
            // Pengaturan lokal lebih baru -> pertahankan lokal dan perbarui server (dengan cooldown anti-loop)
            mergedServerSettings = {
              ...DEFAULT_SETTINGS,
              ...(json.data.settings || {}),
              ...this.state.settings,
              _settingsUpdatedAt: localSettingsTime,
            };
            if (Date.now() - this.lastAutoSettingsPushMs > 30000) {
              this.lastAutoSettingsPushMs = Date.now();
              this.pushToServer(true).catch(() => {});
            }
          } else {
            // Waktu sama atau seimbang
            mergedServerSettings = {
              ...DEFAULT_SETTINGS,
              ...this.state.settings,
              ...(json.data.settings || {}),
              _settingsUpdatedAt: Math.max(localSettingsTime, serverSettingsTime),
            };
          }

          const mergedDeletedRecords = this.mergeTombstoneMaps(
            this.state.deletedRecords,
            json.data.deletedRecords
          );
          const preferServerOnTie = serverRevision >= this.stateRevision;

          const mergedBooksFromServer = this.mergeBooksCollection(
            this.state.buku,
            Array.isArray(json.data.buku) ? json.data.buku : [],
            mergedDeletedRecords.buku,
            preferServerOnTie
          );
          const mergedExFromServer = this.mergeExemplarsCollection(
            this.state.eksemplar,
            Array.isArray(json.data.eksemplar) ? json.data.eksemplar : [],
            mergedDeletedRecords.eksemplar,
            preferServerOnTie
          );
          const mergedMembersFromServer = this.mergeMembersCollection(
            this.state.anggota,
            Array.isArray(json.data.anggota) ? json.data.anggota : [],
            mergedDeletedRecords.anggota,
            preferServerOnTie
          );

          const mergedLoansFromServer = this.mergeLoansCollection(this.state.peminjaman, json.data.peminjaman || [], mergedDeletedRecords.peminjaman, preferServerOnTie);
          const serverState = {
            ...json.data,
            deletedRecords: mergedDeletedRecords,
            buku: mergedBooksFromServer,
            eksemplar: this.reconcileExemplarStatuses(mergedExFromServer, mergedLoansFromServer),
            anggota: mergedMembersFromServer,
            settings: mergedServerSettings,
            kunjungan: this.mergeKunjunganCollection(this.state.kunjungan, json.data.kunjungan || [], mergedDeletedRecords.kunjungan, preferServerOnTie, 'incoming_authoritative_embed'),
            peminjaman: mergedLoansFromServer,
            pengembalian: this.mergeCollectionsById(this.state.pengembalian, json.data.pengembalian || [], mergedDeletedRecords.pengembalian, preferServerOnTie),
            denda: this.mergeCollectionsById(this.state.denda, json.data.denda || [], mergedDeletedRecords.denda, preferServerOnTie),
            requestBuku: this.mergeCollectionsById(this.state.requestBuku || [], json.data.requestBuku || [], mergedDeletedRecords.requestBuku, preferServerOnTie),
            feedbackLayanan: this.mergeCollectionsById(this.state.feedbackLayanan || [], json.data.feedbackLayanan || [], mergedDeletedRecords.feedbackLayanan, preferServerOnTie),
            reservasiBuku: this.mergeCollectionsById(this.state.reservasiBuku || [], json.data.reservasiBuku || [], mergedDeletedRecords.reservasiBuku, preferServerOnTie),
            ulasanBuku: this.mergeCollectionsById(this.state.ulasanBuku || [], json.data.ulasanBuku || [], mergedDeletedRecords.ulasanBuku, preferServerOnTie),
            chatPesan: this.mergeCollectionsById(this.state.chatPesan || [], json.data.chatPesan || [], mergedDeletedRecords.chatPesan, preferServerOnTie),
            logs: this.mergeCollectionsById(this.state.logs, json.data.logs || [], undefined, preferServerOnTie),
            users: this.mergeCollectionsById(this.state.users, json.data.users || [], mergedDeletedRecords.users, preferServerOnTie, (u) => this.getUserTombstoneKeys(u)),
          };

          const serverSig = this.computeQuickStateSignature(serverState);
          const localSig = this.computeQuickStateSignature(this.state);
          if (forceBypassEtag || serverRevision > this.stateRevision || serverSig !== localSig) {
            if (serverRevision > this.stateRevision) {
              this.stateRevision = serverRevision;
            }
            this.state = this.sanitizeState({
              ...serverState,
              currentUser: currentLoggedIn,
            });
            this.scheduleIndexedDbSave(this.state, this.stateRevision);
            this.saveLightweightLocalMeta();
            this.isServerConnected = true;
            this.lastServerSync = new Date().toISOString();
            this.notifyListeners();
          } else {
            this.isServerConnected = true;
          }
        }
      }
    } catch {
      this.isServerConnected = false;
    }
  }

  public async pushToServer(
    explicitAdminSettingsSave: boolean = false,
    isCloudSyncOverride: boolean = false
  ): Promise<boolean> {
    if (this.isSendingToServer) {
      this.pendingServerPushAgain = true;
      return true;
    }
    // SAFETY: Never push a lightweight partial public state to overwrite full server DB.
    // First hydrate full DB & merge any new public mutations (Buku Tamu / Request / Ulasan / Daftar Mandiri).
    if (!this.isFullDatabaseLoaded || (this.state as any)._partialPublicMode) {
      const hydrated = await this.ensureFullDatabaseLoaded();
      if (!hydrated) return false;
    }
    this.isSendingToServer = true;
    const pushedRevision = this.stateRevision;
    try {
      const payload: any = {
        ...this.state,
        currentUser: null,
        _revision: pushedRevision,
        ...(explicitAdminSettingsSave ? { _explicitAdminSettingsSave: true } : {}),
        ...(isCloudSyncOverride ? { _cloudSyncOverride: true } : {}),
      };
      delete payload._partialPublicMode;
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Client-Id': this.syncClientId,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        try {
          const json = await res.json();
          if (json?.revision && Number(json.revision) >= this.stateRevision) {
            this.stateRevision = Number(json.revision);
            this.lastServerEtag = `W/"siperpus-rev-${this.stateRevision}"`;
          }
        } catch {}
        this.isServerConnected = true;
        this.lastServerSync = new Date().toISOString();
        // Only clear hasPendingPush if no newer local mutation happened while POST was in flight
        if (this.stateRevision <= pushedRevision) {
          this.hasPendingPush = false;
        }
        return true;
      }
      return false;
    } catch (err) {
      this.isServerConnected = false;
      console.warn('Failed to push database to server', err);
      return false;
    } finally {
      this.isSendingToServer = false;
      if (this.pendingServerPushAgain) {
        this.pendingServerPushAgain = false;
        this.pushToServer().catch(() => {});
      } else if (this.pendingRemotePull) {
        this.pendingRemotePull = false;
        if (this.pendingRemotePullTimer) {
          clearTimeout(this.pendingRemotePullTimer);
          this.pendingRemotePullTimer = null;
        }
        this.pullFromServer(false).catch(() => {});
      }
    }
  }

  public flushPushToServer(): void {
    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
      this.syncTimeout = null;
    }
    this.pushToServer().catch(() => {});
  }

  private sanitizeState(raw: DatabaseState): DatabaseState {
    if (!raw) return raw;
    if (!raw.deletedRecords || typeof raw.deletedRecords !== 'object') {
      raw.deletedRecords = {};
    }
    const deletedAnggotaMap = raw.deletedRecords.anggota || {};
    const deletedUsersMap = raw.deletedRecords.users || {};

    // Deduplicate pengarang by id
    if (Array.isArray(raw.pengarang)) {
      const seenIds = new Set<string>();
      let maxNum = 0;
      raw.pengarang.forEach((p) => {
        const match = p.id?.match(/PNG-(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });

      raw.pengarang = raw.pengarang.map((p) => {
        if (!p || !p.id) return p;
        if (seenIds.has(p.id)) {
          maxNum++;
          const newId = `PNG-${String(maxNum).padStart(2, '0')}`;
          seenIds.add(newId);
          return { ...p, id: newId };
        }
        seenIds.add(p.id);
        return p;
      });
    }

    // Deduplicate penerbit by id
    if (Array.isArray(raw.penerbit)) {
      const seenIds = new Set<string>();
      let maxNum = 0;
      raw.penerbit.forEach((p) => {
        const match = p.id?.match(/PNB-(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });

      raw.penerbit = raw.penerbit.map((p) => {
        if (!p || !p.id) return p;
        if (seenIds.has(p.id)) {
          maxNum++;
          const newId = `PNB-${String(maxNum).padStart(2, '0')}`;
          seenIds.add(newId);
          return { ...p, id: newId };
        }
        seenIds.add(p.id);
        return p;
      });
    }

    // Deduplicate anggota by id & nomorAnggota (prevent duplicate React keys like AGT-001204)
    if (Array.isArray(raw.anggota)) {
      const seenIds = new Set<string>();
      const seenNisNama = new Set<string>();
      let maxNum = 0;
      raw.anggota.forEach((a) => {
        const matchId = a?.id?.match(/AGT-(\d+)/);
        if (matchId) {
          const num = parseInt(matchId[1], 10);
          if (num > maxNum) maxNum = num;
        }
        const matchNo = a?.nomorAnggota?.match(/AGT-(\d+)/);
        if (matchNo) {
          const num = parseInt(matchNo[1], 10);
          if (num > maxNum) maxNum = num;
        }
      });

      const uniqueAnggota: Anggota[] = [];
      for (const a of raw.anggota) {
        if (!a) continue;
        const nisKey = `${(a.nisNip || '').trim().toLowerCase()}|${(a.nama || '').trim().toLowerCase()}`;
        if (a.nisNip && seenNisNama.has(nisKey) && seenIds.has(a.id)) {
          continue;
        }
        if (a.nisNip) {
          seenNisNama.add(nisKey);
        }

        let currentId = a.id;
        let currentNo = a.nomorAnggota || a.id;
        if (!currentId || seenIds.has(currentId)) {
          maxNum++;
          currentId = `AGT-${String(maxNum).padStart(6, '0')}`;
          if (!a.nomorAnggota || a.nomorAnggota === a.id || seenIds.has(a.nomorAnggota)) {
            currentNo = currentId;
          }
        }
        seenIds.add(currentId);
        let resolvedMasaBerlaku = a.masaBerlaku;
        if (a.jenisAnggota === 'Siswa' || !a.jenisAnggota) {
          const rawKls = `${a.kelas || ''} ${a.rombel || ''}`.trim().toUpperCase();
          if (/\bXII\b|^XII[-.\s]|^12\b|^12[-.\s]/.test(rawKls)) {
            resolvedMasaBerlaku = '2027-06-30';
          } else if (/\bXI\b|^XI[-.\s]|^11\b|^11[-.\s]/.test(rawKls)) {
            resolvedMasaBerlaku = '2028-06-30';
          } else if (/\bX\b|^X[-.\s]|^10\b|^10[-.\s]/.test(rawKls)) {
            resolvedMasaBerlaku = '2029-06-30';
          } else if (!resolvedMasaBerlaku) {
            resolvedMasaBerlaku = getStudentExpiryByKelas(a.kelas, a.jenisAnggota, a.rombel);
          }
        } else if (!resolvedMasaBerlaku) {
          resolvedMasaBerlaku = getStudentExpiryByKelas(a.kelas, a.jenisAnggota, a.rombel);
        }
        // Normalize DD/MM/YYYY to YYYY-MM-DD in storage if needed
        const dmyMatch = String(resolvedMasaBerlaku || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (dmyMatch) {
          resolvedMasaBerlaku = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
        }

        uniqueAnggota.push({
          ...a,
          id: currentId,
          nomorAnggota: currentNo,
          masaBerlaku: resolvedMasaBerlaku,
        });
      }
      raw.anggota = this.deduplicateCrossMemberPhotos(uniqueAnggota);
    }

    // Ensure the 92 official Guru & Tenaga Kependidikan SMASA Kudus members and user accounts are always registered
    const OFFICIAL_GURU_TENDIK_SMASA: Array<{
      nama: string;
      nisNip: string;
      jenisAnggota: 'Guru' | 'Tenaga Kependidikan';
      kelas: string;
      jenisKelamin: 'L' | 'P';
      noHp: string;
      status: 'AKTIF';
    }> = [
      { nama: 'Nur Afifuddin, S.Pd.,M.Pd.', nisNip: '196911191995121003', jenisAnggota: 'Guru', kelas: 'Kepala Sekolah', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Drs. Eko Nur Budi, M.Pd', nisNip: '196909211998021001', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indonesia / Kepala Perpustakaan', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Triastuti Evawani, S.Pd., M.Pd', nisNip: '197003151997022002', jenisAnggota: 'Guru', kelas: 'Guru Biologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Drs. Hasan Mahmud, M.Pd', nisNip: '196610151998021002', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Muh Prayetno, S.Ag., M.S.I', nisNip: '197411011998021001', jenisAnggota: 'Guru', kelas: 'Guru PAI', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Rr. Mustika Sri Rejeki, S.Pd', nisNip: '196703171990022002', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Indriati Sukorini, S.Pd., M.Pd', nisNip: '196704211990012001', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Yasir, S.Pd., M.Pd', nisNip: '196707251994031004', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indonesia', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Dra. Ida Sulistyani', nisNip: '196810011995122002', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Noor Rina Kastatria, S.Pd, M.Pd.', nisNip: '197304011997022002', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indonesia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Metri Junaedi, S.Pd., M.Pd', nisNip: '196903301992011001', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Shofyatul Ulya Dwiyana, S.Pd.', nisNip: '197106101995122005', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Akhirul Riyad, M.Pd', nisNip: '197112011995011001', jenisAnggota: 'Guru', kelas: 'Guru PJOK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Teguh Prasojo, S.Pd., M.Pd', nisNip: '197607052000121003', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Abdul Azis, S.Pd', nisNip: '197507202005011008', jenisAnggota: 'Guru', kelas: 'Guru Kimia', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Retno Ulliyah, S.Pd', nisNip: '197607312003122005', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ratri Kusumarini, S.Pd., M.Pd', nisNip: '197607192007012007', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indonesia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Puji Astuti, S.Pd', nisNip: '197306052007012020', jenisAnggota: 'Guru', kelas: 'Guru Biologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Noor Taufiq, S.Pd', nisNip: '196904182003121008', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sulistyani, S.Pd., M.Pd', nisNip: '197608072008012015', jenisAnggota: 'Guru', kelas: 'Guru Ekonomi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Moh. Muchlas, S.Pd., M.Pd', nisNip: '196809162006041002', jenisAnggota: 'Guru', kelas: 'Guru Seni Rupa', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sri Rejeki, S.Pd', nisNip: '196612282007012006', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Endarta, S.Pd., M.Or', nisNip: '196804012005011007', jenisAnggota: 'Guru', kelas: 'Guru PJOK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Mustafa Hizkia S, S.Th., M.Pd.K', nisNip: '197508032009031004', jenisAnggota: 'Guru', kelas: 'Guru PA Kristen', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Siti Rokhanah, S.Pd', nisNip: '197604142006042024', jenisAnggota: 'Guru', kelas: 'Guru Fisika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Noor Hidayati, S.Pd., M.Pd', nisNip: '197705202005012016', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Kasiati, S.Pd', nisNip: '197905302008012011', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Reko Prasojo, SS', nisNip: '197910172009031003', jenisAnggota: 'Guru', kelas: 'Guru PA Katolik', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Daviq Prasetian, S.Pd', nisNip: '198203172010011020', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Hanum Salimah, S.Pd', nisNip: '198210312009032006', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ari Wijaya, S.Kom', nisNip: '198411222009031004', jenisAnggota: 'Guru', kelas: 'Guru Infromatika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Eni Susianti, S.Pd.', nisNip: '197709052014062001', jenisAnggota: 'Guru', kelas: 'Guru Kimia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Raden Heriyanto Irawan, S.Pd', nisNip: '197607282008011004', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Farida, S.Pd.', nisNip: '197612122008012005', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sri Kanti, SS', nisNip: '197810092009032002', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Jawa', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Norariska Nalurita, S.Pd', nisNip: '198503172009032011', jenisAnggota: 'Guru', kelas: 'Guru Sosiologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Lutfi Ari Sandi, S.Kom', nisNip: '198108282010011018', jenisAnggota: 'Guru', kelas: 'Guru Informatika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Bagus Pambajeng Noor P, S.Pd', nisNip: '198802042020121003', jenisAnggota: 'Guru', kelas: 'Guru Sejarah', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Wiwik Qomariyah, S.Pd.I.', nisNip: '198901182019022003', jenisAnggota: 'Guru', kelas: 'Guru PAI', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sulfia Indriastuti, S.Kom', nisNip: '197707212022212008', jenisAnggota: 'Guru', kelas: 'Guru Informatika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Palupi Etikawati, S.Pd', nisNip: '198105012022212022', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Yunita Anggraini, S.Psi', nisNip: '198406262022212021', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Lukman Darul Fuadi, S.Pd', nisNip: '198905032022211004', jenisAnggota: 'Guru', kelas: 'Guru Geografi', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Hafidh Syifaunnur, S.Pd', nisNip: '199405162022211005', jenisAnggota: 'Guru', kelas: 'Guru Kmia, PKWU', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Dartik, S.Pd', nisNip: '197106082022212003', jenisAnggota: 'Guru', kelas: 'Guru Pkn', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Heru Irawan, S.Kom', nisNip: '198712112022211009', jenisAnggota: 'Guru', kelas: 'Guru Informatika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Pramita Apriliyana, S.Pd', nisNip: '199204132022212011', jenisAnggota: 'Guru', kelas: 'Guru Seni Budaya', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Hery Supriyadi, S.Pd', nisNip: '199410112022211001', jenisAnggota: 'Guru', kelas: 'Guru PJOK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Mei Wulan Sari, S.Pd', nisNip: '198805112023212011', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indoensia / Bahasa Jawa', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Titi Aditiasari Dewi, S.Pd., M.Pd', nisNip: '199207282023212010', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ayu Candra Permana Sari, S.Pd', nisNip: '198711132023212020', jenisAnggota: 'Guru', kelas: 'Guru Pkn', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Galuh Winda Olief, S.Pd', nisNip: '199708262023212008', jenisAnggota: 'Guru', kelas: 'Guru Seni Tari', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Eko Sarwono, S.Pd.', nisNip: '198010152023211003', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sri Mulyani, S.Pd.', nisNip: '198608302023212012', jenisAnggota: 'Guru', kelas: 'Guru Matematika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Fauzul Muna, S.Pd.', nisNip: '198801132023212012', jenisAnggota: 'Guru', kelas: 'Guru Ekonomi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Lita Hanna Failasufa, S.Pd.', nisNip: '199305082023212018', jenisAnggota: 'Guru', kelas: 'Guru Sosiologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Yosy Setyaji, S.Pd.', nisNip: '199312152023211014', jenisAnggota: 'Guru', kelas: 'Guru Pkn', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Dra. Munawwaroh', nisNip: '196805052024212003', jenisAnggota: 'Guru', kelas: 'Guru Fisika', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Solikan, S.Pd', nisNip: '198106092024211003', jenisAnggota: 'Guru', kelas: 'Guru Fisika', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ery Purnamawati, S.Pd.', nisNip: '198107082022212019', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indoensia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Mochammad Galih Sulistyo, S.Pd.', nisNip: '198402082024211008', jenisAnggota: 'Guru', kelas: 'Guru Sejarah', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Indria Prastiwi Sari, S.Pd.', nisNip: '198411212022212013', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Indonesia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Andi Pujianto, S.Pd.', nisNip: '198804222024211009', jenisAnggota: 'Guru', kelas: 'Guru Ekonomi', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Muhamad Wahono, S.Pd.I., M.Pd', nisNip: '198501182025211018', jenisAnggota: 'Guru', kelas: 'Guru PAI', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Siti Mudrikah, S.Pd', nisNip: '198504212025212016', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Jawa', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Harjito Tri Khamdhani, S.Pd.', nisNip: '198711142025211020', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Rifa Irwan Sani, S.Pd.', nisNip: '198902102022211009', jenisAnggota: 'Guru', kelas: 'Guru Sejarah', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: "Zahratun Nisa', S.Pd.", nisNip: '198906062025212043', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Perancis', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ahmad Fathul Hakim, S.Pd.I, M.Pd', nisNip: '199007262025211023', jenisAnggota: 'Guru', kelas: 'Guru PAI', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Aditya Dwi Prasetya, S.Pd.', nisNip: '199105102025211035', jenisAnggota: 'Guru', kelas: 'Guru BK', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Didik Ardiato, S.Pd.', nisNip: '199107072025211018', jenisAnggota: 'Guru', kelas: 'Guru Geografi', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Hesti Galang Purnama Siwi, S.Pd.', nisNip: '198609172025212016', jenisAnggota: 'Guru', kelas: 'Guru Sejarah', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'M. Utomo Aji Putro, S.Pd.', nisNip: '199302092025211075', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sri Ismawati, S.Pd.', nisNip: '19930920202522147', jenisAnggota: 'Guru', kelas: 'Guru Kimia', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Dony Sasongko, S.Pd.', nisNip: '198511302025211102', jenisAnggota: 'Guru', kelas: 'Guru Bahasa Inggris', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: "Syu'aibul Huda, S.Pd.", nisNip: '199904302025211050', jenisAnggota: 'Guru', kelas: 'Guru Sosiologi', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ainunnisa Nalini Wulandari, S.Pd.', nisNip: 'Ainunnisa', jenisAnggota: 'Guru', kelas: 'Guru Biologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Tiara Dwi Syania, S.Pd.', nisNip: 'Tiara', jenisAnggota: 'Guru', kelas: 'Guru Sosiologi', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: "Jami'atun, S.I.P", nisNip: '196912312007012075', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Toufiq', nisNip: '197903132006041014', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Istiyanah', nisNip: '197309142008012004', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'P', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Solichin', nisNip: '197511082009011002', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Sukarno', nisNip: '196912232007011005', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Moch. Solikhin, A.Md', nisNip: '198005252025211065', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Pustakawan', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Agus Sudirno, S.E', nisNip: '198108022025211065', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Aris Rahmawan, A.Md', nisNip: '198205012025211056', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Agus Setyawan', nisNip: '198301272025211039', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Imam Sadikin', nisNip: '198404172025211118', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Saiful Amri', nisNip: '198408242025211067', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Pustakawan', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Ari Purnomo', nisNip: '198605142025211067', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Wahyu Prasetyo', nisNip: '199003172025211064', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Bayu Faizal Supriyadi', nisNip: '199001212025211054', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Jauhar Fahdida, S.Kom', nisNip: '199102152025211066', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
      { nama: 'Rifki Dwi Aryanto', nisNip: '199104272025211069', jenisAnggota: 'Tenaga Kependidikan', kelas: 'Staff / Tata Usaha', jenisKelamin: 'L', noHp: '08568789456823', status: 'AKTIF' },
    ];

    if (Array.isArray(raw.anggota)) {
      let maxAgtId = 0;
      raw.anggota.forEach((a) => {
        const m = a?.id?.match(/AGT-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxAgtId) maxAgtId = n;
        }
      });

      let maxUsrId = 0;
      if (Array.isArray(raw.users)) {
        raw.users.forEach((u) => {
          const m = u?.id?.match(/USR-(\d+)/);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxUsrId) maxUsrId = n;
          }
        });
      } else {
        raw.users = [];
      }

      const nowIso = '2026-01-05T08:00:00Z';
      for (const gt of OFFICIAL_GURU_TENDIK_SMASA) {
        const gtNisKey = `nis:${gt.nisNip.trim().toLowerCase()}`;
        const gtNamaKey = `nama:${gt.nama.trim().toLowerCase()}`;
        if (deletedAnggotaMap[gtNisKey] || deletedAnggotaMap[gtNamaKey]) {
          continue;
        }
        const existingIdx = raw.anggota.findIndex(
          (a) =>
            (a?.nisNip && a.nisNip.trim().toLowerCase() === gt.nisNip.trim().toLowerCase()) ||
            (a?.nama && a.nama.trim().toLowerCase() === gt.nama.trim().toLowerCase())
        );

        let tglLahir = '1980-01-01';
        if (/^\d{8}/.test(gt.nisNip)) {
          const y = gt.nisNip.slice(0, 4);
          const m = gt.nisNip.slice(4, 6);
          const d = gt.nisNip.slice(6, 8);
          if (Number(y) >= 1950 && Number(y) <= 2010 && Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
            tglLahir = `${y}-${m}-${d}`;
          }
        }

        let memberId = '';
        if (existingIdx !== -1) {
          const existingMember = raw.anggota[existingIdx];
          memberId = existingMember.id;
          const shouldUpgradeToTendik =
            gt.jenisAnggota === 'Tenaga Kependidikan' &&
            (!existingMember.jenisAnggota || existingMember.jenisAnggota === 'Guru');
          raw.anggota[existingIdx] = {
            ...existingMember,
            nama: existingMember.nama || gt.nama,
            nisNip: existingMember.nisNip || gt.nisNip,
            jenisAnggota: shouldUpgradeToTendik
              ? 'Tenaga Kependidikan'
              : existingMember.jenisAnggota || gt.jenisAnggota,
            kelas: existingMember.kelas || gt.kelas,
            rombel: shouldUpgradeToTendik
              ? 'TENDIK'
              : existingMember.rombel || (gt.jenisAnggota === 'Guru' ? 'GURU' : 'TENDIK'),
            jenisKelamin: existingMember.jenisKelamin || gt.jenisKelamin,
            tanggalLahir: existingMember.tanggalLahir || tglLahir,
            noHp: existingMember.noHp || gt.noHp,
            status: existingMember.status || gt.status,
            keterangan: existingMember.keterangan || gt.kelas,
            ...(shouldUpgradeToTendik ? { updatedAt: new Date().toISOString() } : {}),
          };
        } else {
          maxAgtId++;
          memberId = `AGT-${String(maxAgtId).padStart(6, '0')}`;
          raw.anggota.push({
            id: memberId,
            nomorAnggota: memberId,
            nisNip: gt.nisNip,
            nama: gt.nama,
            jenisAnggota: gt.jenisAnggota,
            kelas: gt.kelas,
            rombel: gt.jenisAnggota === 'Guru' ? 'GURU' : 'TENDIK',
            jenisKelamin: gt.jenisKelamin,
            tanggalLahir: tglLahir,
            alamat: 'SMA Negeri 1 Kudus',
            noHp: gt.noHp,
            email: `${gt.nisNip.toLowerCase().replace(/\s+/g, '')}@sman1kudus.sch.id`,
            foto: getOfficialGuruStaffPhoto(gt.nisNip, gt.nama) || '',
            tanggalDaftar: '2026-01-05',
            masaBerlaku: '2030-12-31',
            status: gt.status,
            keterangan: gt.kelas,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }

        // Ensure corresponding user account exists unless explicitly deleted
        const cleanUname = gt.nisNip.replace(/\s+/g, '');
        if (
          deletedUsersMap[`uname:${cleanUname.toLowerCase()}`] ||
          deletedUsersMap[`anggota:${memberId}`]
        ) {
          continue;
        }
        const existingUsrIdx = raw.users.findIndex(
          (u) =>
            (u?.username && u.username.toLowerCase() === cleanUname.toLowerCase()) ||
            (u?.nisNip && u.nisNip.trim().toLowerCase() === gt.nisNip.trim().toLowerCase())
        );
        if (existingUsrIdx === -1) {
          maxUsrId++;
          raw.users.push({
            id: `USR-${String(maxUsrId).padStart(3, '0')}`,
            username: cleanUname,
            password: cleanUname,
            nama: gt.nama,
            role: gt.jenisAnggota === 'Guru' ? 'GURU' : 'TENDIK',
            email: `${cleanUname.toLowerCase()}@sman1kudus.sch.id`,
            status: 'AKTIF',
            anggotaId: memberId,
            nisNip: gt.nisNip,
            kelas: gt.kelas,
            createdAt: nowIso,
          });
        } else if (
          gt.jenisAnggota === 'Tenaga Kependidikan' &&
          raw.users[existingUsrIdx]?.role === 'GURU'
        ) {
          raw.users[existingUsrIdx] = {
            ...raw.users[existingUsrIdx],
            role: 'TENDIK',
          };
        }
      }
    }

    // Deduplicate users by id & username and ensure core staff accounts (admin, pustakawan, kepsek) are always present
    if (!Array.isArray(raw.users)) {
      raw.users = [...INITIAL_USERS];
    }
    const coreStaffAccounts: User[] = [
      {
        id: 'USR-ADMIN',
        username: 'admin',
        password: 'admin123',
        nama: 'Administrator SMASA',
        role: 'ADMIN',
        email: 'admin.perpus@sman1kudus.sch.id',
        status: 'AKTIF',
        createdAt: '2026-01-01T08:00:00Z',
        lastLogin: new Date().toISOString(),
      },
      {
        id: 'USR-PUSTAKAWAN',
        username: 'pustakawan',
        password: 'pustakawan123',
        nama: 'Moch. Solikhin, A.Md.',
        role: 'PETUGAS',
        email: 'solikhin.perpus@sman1kudus.sch.id',
        status: 'AKTIF',
        createdAt: '2026-01-02T08:00:00Z',
        lastLogin: new Date().toISOString(),
      },
      {
        id: 'USR-KEPSEK',
        username: 'kepsek',
        password: 'kepsek123',
        nama: 'Nur Afifuddin, S.Pd., M.Pd.',
        role: 'PIMPINAN',
        email: 'kepala.sekolah@sman1kudus.sch.id',
        status: 'AKTIF',
        createdAt: '2026-01-02T08:00:00Z',
        lastLogin: new Date().toISOString(),
      },
    ];
    for (const staff of coreStaffAccounts) {
      const isDeletedStaff =
        staff.role !== 'ADMIN' &&
        (Boolean(deletedUsersMap[staff.id]) || Boolean(deletedUsersMap[`uname:${staff.username.toLowerCase()}`]));
      if (isDeletedStaff) continue;
      const existingStaff = raw.users.find(
        (u) => u && (u.username || '').trim().toLowerCase() === staff.username.toLowerCase()
      );
      if (!existingStaff) {
        if (staff.role === 'ADMIN' || !raw.users.some((u) => u.id === staff.id)) {
          raw.users.unshift(staff);
        }
      } else {
        if (!existingStaff.password) existingStaff.password = staff.password;
      }
    }

    if (Array.isArray(raw.users)) {
      const seenUserIds = new Set<string>();
      const seenUsernames = new Set<string>();
      let maxUsr = 0;
      raw.users.forEach((u) => {
        const m = u?.id?.match(/USR-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxUsr) maxUsr = n;
        }
      });

      const uniqueUsers: User[] = [];
      for (const u of raw.users) {
        if (!u) continue;
        const unameKey = (u.username || '').trim().toLowerCase();
        if (unameKey && seenUsernames.has(unameKey)) {
          continue;
        }
        if (unameKey) seenUsernames.add(unameKey);

        let uid = u.id;
        if (!uid || seenUserIds.has(uid)) {
          maxUsr++;
          uid = `USR-${String(maxUsr).padStart(3, '0')}`;
        }
        seenUserIds.add(uid);
        uniqueUsers.push({ ...u, id: uid });
      }
      raw.users = uniqueUsers;
    }

    // Deduplicate buku and eksemplar by id
    if (Array.isArray(raw.buku)) {
      const seenBookIds = new Set<string>();
      let maxBk = 0;
      raw.buku.forEach((b) => {
        const m = b?.id?.match(/BK-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxBk) maxBk = n;
        }
      });
      raw.buku = raw.buku.filter(Boolean).map((b) => {
        if (!b.id || seenBookIds.has(b.id)) {
          maxBk++;
          const newId = `BK-${String(maxBk).padStart(6, '0')}`;
          seenBookIds.add(newId);
          return { ...b, id: newId };
        }
        seenBookIds.add(b.id);
        return b;
      });
    }

    if (Array.isArray(raw.eksemplar)) {
      const seenExpIds = new Set<string>();
      let maxExp = 0;
      raw.eksemplar.forEach((e) => {
        const m = e?.id?.match(/EXP-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxExp) maxExp = n;
        }
      });
      raw.eksemplar = raw.eksemplar.filter(Boolean).map((e) => {
        if (!e.id || seenExpIds.has(e.id)) {
          maxExp++;
          const newId = `EXP-${String(maxExp).padStart(6, '0')}`;
          seenExpIds.add(newId);
          const bc = e.barcode === e.id || !e.barcode ? newId : e.barcode;
          return { ...e, id: newId, barcode: bc, nomorInduk: bc };
        }
        seenExpIds.add(e.id);
        const bc = e.barcode || e.id;
        return { ...e, barcode: bc, nomorInduk: bc };
      });
      // Remove the accidental duplicate import batch from 2026-10-11T14:09:25 so eksemplar returns to 2015
      if (
        raw.eksemplar.length > 2015 &&
        raw.eksemplar[2015]?.createdAt?.startsWith('2026-10-11T14:09:25')
      ) {
        raw.eksemplar = raw.eksemplar.filter(
          (e) => !e?.createdAt?.startsWith('2026-10-11T14:09:25')
        );
      }
    }

      // 3. Normalize Kategori, Subjek, and Rak schemas and ensure standard master data exists
      if (!Array.isArray(raw.kategori) || raw.kategori.length < STANDARD_KATEGORI.length) {
        raw.kategori = [...INITIAL_KATEGORI];
      } else {
        INITIAL_KATEGORI.forEach((ik) => {
          if (!raw.kategori.some((k) => k.id === ik.id || k.nama.toLowerCase() === ik.nama.toLowerCase())) {
            raw.kategori.push(ik);
          }
        });
      }

      if (!Array.isArray(raw.subjek) || raw.subjek.length < STANDARD_SUBJEK.length) {
        raw.subjek = [...INITIAL_SUBJEK];
      } else {
        INITIAL_SUBJEK.forEach((isbj) => {
          if (!raw.subjek.some((s) => s.id === isbj.id || s.kodeDdc === isbj.kodeDdc)) {
            raw.subjek.push(isbj);
          }
        });
      }

      if (!Array.isArray(raw.rak) || raw.rak.length === 0) {
        raw.rak = [...INITIAL_RAK];
      } else {
        INITIAL_RAK.forEach((ir) => {
          if (!raw.rak.some((r) => r.id === ir.id || r.kodeRak === ir.kodeRak)) {
            raw.rak.push(ir);
          }
        });
      }

      // 4. Ensure every Anggota has a synchronized User account in users table & valid student NIS / NISN
      if (Array.isArray(raw.anggota)) {
        raw.anggota.forEach((m) => {
          if (!m || !m.id) return;
          if (m.jenisAnggota === 'Siswa') {
            if (m.id === 'AGT-000001' && (m.nisNip === '12345' || !m.nisn)) {
              m.nisNip = '21805';
              m.nisn = '0061234567';
            } else if (m.id === 'AGT-000002' && !m.nisn) {
              m.nisNip = m.nisNip === '12346' ? '21806' : m.nisNip;
              m.nisn = '0071234568';
            } else if (m.id === 'AGT-000004' && !m.nisn) {
              m.nisNip = m.nisNip === '12350' ? '21807' : m.nisNip;
              m.nisn = '0081234569';
            } else if (!m.nisn) {
              const u = Array.isArray(raw.users)
                ? raw.users.find((user) => (user.anggotaId && user.anggotaId === m.id) || user.nisNip === m.nisNip)
                : undefined;
              if (u?.nisn) {
                m.nisn = u.nisn;
              } else {
                const birthYear = (m.tanggalLahir || '2008').slice(2, 4);
                const digits = (m.nisNip || '21805').replace(/\D/g, '').slice(-6).padStart(6, '0');
                m.nisn = `00${birthYear}${digits}`.slice(0, 10);
              }
            }
          }
        });
      }

      if (Array.isArray(raw.users)) {
        raw.users.forEach((u) => {
          if (u.id === 'USR-004' && (u.username === '12345' || u.nisNip === '12345' || !u.nisn)) {
            u.username = '21805';
            u.nisNip = '21805';
            u.nisn = '0061234567';
          }
        });
      }

      if (Array.isArray(raw.anggota) && Array.isArray(raw.users)) {
        raw.anggota.forEach((m) => {
          if (!m || !m.id) return;
          const cleanNip = (m.nisNip || '').replace(/\s+/g, '').trim();
          const cleanNis = (m.nisNip || '').trim();
          const cleanNisn = (m.nisn || '').trim() || cleanNis;

          let role: UserRole = 'SISWA';
          let username = cleanNis || m.nomorAnggota.toLowerCase();
          let password = cleanNisn || cleanNis || '123456';

          if (m.jenisAnggota === 'Guru') {
            role = 'GURU';
            username = cleanNip || m.nomorAnggota.toLowerCase();
            password = cleanNip || 'guru123';
          } else if (m.jenisAnggota === 'Tenaga Kependidikan') {
            role = 'TENDIK';
            username = cleanNip || m.nomorAnggota.toLowerCase();
            password = cleanNip || 'tendik123';
          } else if (m.jenisAnggota === 'Umum') {
            role = 'TAMU';
            username = (m.nomorAnggota || m.id).toLowerCase();
            password = `${username}123`;
          }

          if (!username) return;
          if (
            deletedUsersMap[`uname:${username.toLowerCase()}`] ||
            deletedUsersMap[`anggota:${m.id}`]
          ) {
            return;
          }
          const exists = raw.users.some(
            (u) =>
              (u.anggotaId && u.anggotaId === m.id) ||
              (u.username && u.username.toLowerCase() === username.toLowerCase()) ||
              (u.nisNip && cleanNis && u.nisNip.replace(/\s+/g, '') === cleanNip)
          );
          if (!exists) {
            const maxUsrNum = raw.users.reduce((max, u) => {
              const mId = u?.id?.match(/USR-(\d+)/);
              return mId ? Math.max(max, parseInt(mId[1], 10)) : max;
            }, raw.users.length);
            raw.users.push({
              id: `USR-${String(maxUsrNum + 1).padStart(3, '0')}`,
              username,
              password,
              nama: m.nama,
              role,
              anggotaId: m.id,
              nisNip: m.nisNip,
              nisn: m.nisn,
              kelas: m.kelas,
              email: m.email || '',
              status: m.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
              createdAt: m.createdAt || new Date().toISOString(),
            });
          }
        });
      }

      // 5. Ensure buku and eksemplar arrays are valid and preserve/restore existing book covers
      if (!Array.isArray(raw.buku)) {
        raw.buku = [];
      } else {
        raw.buku = raw.buku.map((b) => {
          if (!b) return b;
          const currentCover = (b.coverUrl || '').trim();

          const effectiveKatId = b.infoLocked || b.updatedAt ? (b.kategoriId || resolveBookKategoriId(b, raw.kategori)) : resolveBookKategoriId(b, raw.kategori);
          const autoSubj = classifyBookDetails(b).subjekId;
          const effectiveSubjId =
            b.infoLocked || b.updatedAt
              ? b.subjekId || autoSubj
              : b.subjekId && b.subjekId !== 'SBJ-01' && b.subjekId !== 'SBJ-10'
              ? b.subjekId
              : autoSubj;

          // 1. Jika buku sudah dikunci atau sudah memiliki sampul asli pilihan admin, JANGAN timpa lagi!
          if (currentCover && hasRealBookCover(currentCover)) {
            return { ...b, coverUrl: formatDriveCoverUrl(currentCover), kategoriId: effectiveKatId, subjekId: effectiveSubjId };
          }

          // 2. Fallback: Check curated authentic non-Drive cover (SIBI Kemdikbud / verified CDN)
          const curatedCover = getCuratedNonDriveCover(b.judul, b.isbn);
          if (curatedCover) {
            return { ...b, coverUrl: curatedCover, kategoriId: effectiveKatId, subjekId: effectiveSubjId };
          }

          // 3. Leave coverUrl empty when no real photo exists so BookCover renders its fast native themed cover
          return { ...b, coverUrl: '', kategoriId: effectiveKatId, subjekId: effectiveSubjId };
        });
      }
      if (Array.isArray(raw.logs) && raw.logs.length > 150) {
        raw.logs = raw.logs.slice(0, 150);
      }
      if (!Array.isArray(raw.eksemplar)) {
        raw.eksemplar = [];
      }
      if (!Array.isArray(raw.requestBuku)) {
        raw.requestBuku = [];
      }
      if (!Array.isArray(raw.feedbackLayanan)) {
        raw.feedbackLayanan = [];
      }
      if (!Array.isArray(raw.reservasiBuku)) {
        raw.reservasiBuku = [];
      }
      if (!Array.isArray(raw.ulasanBuku) || raw.ulasanBuku.length === 0) {
        raw.ulasanBuku = raw.ulasanBuku && raw.ulasanBuku.length > 0 ? raw.ulasanBuku : [...INITIAL_ULASAN];
      }
      if (!Array.isArray(raw.chatPesan)) {
        raw.chatPesan = [];
      }

      // Sanitize classes: completely purge X-1, XI MIPA 1, and XII MIPA 1 from rombel / kelas
      if (Array.isArray(raw.kelas)) {
        raw.kelas = raw.kelas.filter(
          (k) =>
            k &&
            k.namaKelas !== 'X-1' &&
            k.namaKelas !== 'XI MIPA 1' &&
            k.namaKelas !== 'XII MIPA 1'
        );
      }
      if (Array.isArray(raw.anggota)) {
        raw.anggota.forEach((a) => {
          if (a) {
            if (a.kelas === 'X-1') a.kelas = 'X-A';
            if (a.kelas === 'XI MIPA 1') a.kelas = 'XI IPS 1';
            if (a.kelas === 'XII MIPA 1') a.kelas = 'XII IPS 1';
            if (a.rombel === 'X-1') a.rombel = 'X-A';
            if (a.rombel === 'XI-1' || a.rombel === 'XI MIPA 1') a.rombel = 'XI IPS 1';
            if (a.rombel === 'XII-1' || a.rombel === 'XII MIPA 1') a.rombel = 'XII IPS 1';
          }
        });
      }
      if (Array.isArray(raw.users)) {
        raw.users.forEach((u) => {
          if (u) {
            if (u.kelas === 'X-1') u.kelas = 'X-A';
            if (u.kelas === 'XI MIPA 1') u.kelas = 'XI IPS 1';
            if (u.kelas === 'XII MIPA 1') u.kelas = 'XII IPS 1';
          }
        });
      }
      if (Array.isArray(raw.kunjungan)) {
        raw.kunjungan.forEach((k) => {
          if (k) {
            if (k.kelas === 'X-1') k.kelas = 'X-A';
            if (k.kelas === 'XI MIPA 1') k.kelas = 'XI IPS 1';
            if (k.kelas === 'XII MIPA 1') k.kelas = 'XII IPS 1';
          }
        });
      }

      if (raw.settings) {
        if (!raw.settings.namaPerpustakaan || raw.settings.namaPerpustakaan.trim() === '') {
          raw.settings.namaPerpustakaan = 'Perpustakaan SMA Negeri 1 Kudus';
        }
        if (
          !raw.settings.namaSekolah ||
          raw.settings.namaSekolah.trim() === '' ||
          raw.settings.namaSekolah.toUpperCase() === 'PERPUSTAKAAN SMA NEGERI 1 KUDUS' ||
          raw.settings.namaSekolah.toUpperCase() === 'PERPUSTAKAAN SMASA KUDUS'
        ) {
          raw.settings.namaSekolah = 'SMA Negeri 1 Kudus';
        }

        const isRemovedEbookSource = (b: any): boolean => {
          if (!b) return true;
          const id = String(b.id || '');
          const title = String(b.title || '').toLowerCase();
          const pub = String(b.publisher || '').toLowerCase();
          const ext = String(b.externalWebSource || '').toLowerCase();
          const cat = String(b.category || '').toLowerCase();
          const src = String(b.sourceUrl || '').toLowerCase();
          const att = String(b.attachment || '').toLowerCase();
          const sibi = String(b.sibiUrl || '').toLowerCase();
          return (
            id.startsWith('PED') ||
            id.startsWith('CBT-UGM-') ||
            ext.includes('kemendikdasmen') ||
            cat.includes('kemendikdasmen') ||
            src.includes('repositori.kemendikdasmen.go.id') ||
            att.includes('repositori.kemendikdasmen.go.id') ||
            sibi.includes('repositori.kemendikdasmen.go.id') ||
            title.includes('cbt ugm') ||
            pub.includes('cbt ugm') ||
            pub.includes('ks inovatif') ||
            ext.includes('cbt ugm') ||
            ext.includes('ks inovatif') ||
            cat.includes('cbt ugm')
          );
        };

        if (!Array.isArray(raw.settings.ruangBacaCustomBooks)) {
          raw.settings.ruangBacaCustomBooks = [];
        } else {
          raw.settings.ruangBacaCustomBooks = raw.settings.ruangBacaCustomBooks.filter(
            (b: any) => !isRemovedEbookSource(b)
          );
        }
        if (
          (raw.settings.ruangBacaJenjangDefault as string) === 'CBT_UGM' ||
          (raw.settings.ruangBacaJenjangDefault as string) === 'KEMENDIKDASMEN'
        ) {
          raw.settings.ruangBacaJenjangDefault = 'ALL';
        }
        if (!Array.isArray(raw.settings.ruangBacaExternalSources)) {
          raw.settings.ruangBacaExternalSources = [];
        }
        // Normalisasi penulisan gelar akademik sesuai EYD V pada data penandatangan
        if (raw.settings.kepalaSekolah) {
          raw.settings.kepalaSekolah = formatNamaGelarEYD(raw.settings.kepalaSekolah);
        }
        if (raw.settings.kepalaPerpustakaan) {
          raw.settings.kepalaPerpustakaan = formatNamaGelarEYD(raw.settings.kepalaPerpustakaan);
        }
        if (raw.settings.pustakawan) {
          raw.settings.pustakawan = formatNamaGelarEYD(raw.settings.pustakawan);
        }
        if (raw.settings.ktaNamaPenandatangan) {
          raw.settings.ktaNamaPenandatangan = formatNamaGelarEYD(raw.settings.ktaNamaPenandatangan);
        }
        if (Array.isArray(raw.settings.petugasPenandatangan)) {
          raw.settings.petugasPenandatangan = raw.settings.petugasPenandatangan.map((p) =>
            p && p.nama ? { ...p, nama: formatNamaGelarEYD(p.nama) } : p
          );
        }
      }

      // Normalisasi penulisan gelar akademik sesuai EYD V & sinkronisasi foto resmi Guru/Tendik
      const needsGuruStaffPhotoSync =
        (raw.settings?._guruStaffPhotoSyncVersion || 0) < GURU_STAFF_PHOTO_SYNC_VERSION;
      if (Array.isArray(raw.anggota)) {
        for (let i = 0; i < raw.anggota.length; i++) {
          let item = raw.anggota[i];
          if (!item) continue;
          let changed = false;
          if (typeof item.nama === 'string' && /[,]|(?:^|\s)(?:dr|drs|dra|prof|ir|h|hj|kh|rr)\.?/i.test(item.nama)) {
            const nextName = formatNamaGelarEYD(item.nama);
            if (nextName !== item.nama) {
              item = { ...item, nama: nextName };
              changed = true;
            }
          } else if (
            item.jenisAnggota === 'Siswa' &&
            typeof item.nama === 'string' &&
            item.nama.length >= 3 &&
            item.nama === item.nama.toUpperCase() &&
            /[A-Z]{2,}/.test(item.nama)
          ) {
            const nextName = formatNamaSiswaEYD(item.nama);
            if (nextName && nextName !== item.nama) {
              item = { ...item, nama: nextName };
              changed = true;
            }
          }
          if (
            item.jenisAnggota === 'Guru' ||
            item.jenisAnggota === 'Tenaga Kependidikan'
          ) {
            const officialPhoto = getOfficialGuruStaffPhoto(item.nisNip, item.nama);
            if (officialPhoto && (needsGuruStaffPhotoSync || !item.foto || !item.foto.trim())) {
              if (item.foto !== officialPhoto) {
                item = { ...item, foto: officialPhoto };
                changed = true;
              }
            }
          }
          if (changed) {
            raw.anggota[i] = item;
          }
        }
      }
      if (needsGuruStaffPhotoSync && raw.settings) {
        raw.settings._guruStaffPhotoSyncVersion = GURU_STAFF_PHOTO_SYNC_VERSION;
      }
      if (Array.isArray(raw.kunjungan)) {
        for (let i = 0; i < raw.kunjungan.length; i++) {
          const item = raw.kunjungan[i];
          if (item && typeof item.nama === 'string' && /[,]|(?:^|\s)(?:dr|drs|dra|prof|ir|h|hj|kh|rr)\.?/i.test(item.nama)) {
            const nextName = formatNamaGelarEYD(item.nama);
            if (nextName !== item.nama) {
              raw.kunjungan[i] = { ...item, nama: nextName };
            }
          }
        }
      }
      if (Array.isArray(raw.users)) {
        // Reconcile non-Siswa staff/Guru/Tendik users against authoritative non-Siswa anggota by NIP
        // so stale browser caches can never keep shifted student anggotaId/nama values
        const staffAnggotaByNip = new Map<string, Anggota>();
        if (Array.isArray(raw.anggota)) {
          for (const m of raw.anggota) {
            if (!m || m.jenisAnggota === 'Siswa') continue;
            const nipKey = String(m.nisNip || '').replace(/\s+/g, '').trim().toLowerCase();
            if (nipKey) staffAnggotaByNip.set(nipKey, m);
          }
        }
        for (let i = 0; i < raw.users.length; i++) {
          let item = raw.users[i];
          if (!item) continue;
          if (item.role !== 'SISWA') {
            const nipKey = String(item.nisNip || item.username || '').replace(/\s+/g, '').trim().toLowerCase();
            const matchedStaff = nipKey ? staffAnggotaByNip.get(nipKey) : undefined;
            if (matchedStaff) {
              const desiredStatus: 'AKTIF' | 'NONAKTIF' = matchedStaff.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF';
              if (
                item.anggotaId !== matchedStaff.id ||
                item.nama !== matchedStaff.nama ||
                (matchedStaff.kelas && item.kelas !== matchedStaff.kelas) ||
                item.status !== desiredStatus
              ) {
                item = {
                  ...item,
                  anggotaId: matchedStaff.id,
                  nama: matchedStaff.nama,
                  kelas: matchedStaff.kelas || item.kelas,
                  nisNip: matchedStaff.nisNip || item.nisNip,
                  ...(matchedStaff.nisn ? { nisn: matchedStaff.nisn } : {}),
                  email: matchedStaff.email || item.email,
                  status: desiredStatus,
                };
                raw.users[i] = item;
              }
            }
          }
          if (typeof item.nama === 'string' && /[,]|(?:^|\s)(?:dr|drs|dra|prof|ir|h|hj|kh|rr)\.?/i.test(item.nama)) {
            const nextName = formatNamaGelarEYD(item.nama);
            if (nextName !== item.nama) {
              raw.users[i] = { ...item, nama: nextName };
            }
          }
        }
      }

      // Keep active logged-in currentUser strictly synchronized with Admin's latest users table
      if (raw.currentUser && !(raw as any)._partialPublicMode && Array.isArray(raw.users) && raw.users.length > 0) {
        const cu = raw.currentUser;
        const cuUname = String(cu.username || '').trim().toLowerCase();
        const matchedAuthoritative =
          raw.users.find((u) => u && u.id === cu.id) ||
          (cuUname ? raw.users.find((u) => u && String(u.username || '').trim().toLowerCase() === cuUname) : undefined) ||
          (cu.anggotaId ? raw.users.find((u) => u && u.anggotaId === cu.anggotaId && u.role === cu.role) : undefined);

        if (matchedAuthoritative) {
          if (matchedAuthoritative.status === 'NONAKTIF') {
            // Admin deactivated this user -> immediately end session
            raw.currentUser = null;
            try {
              if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
                sessionStorage.removeItem('siperpus_active_session_user_v1');
              }
            } catch {}
          } else {
            const { password: _omitted, ...safeFreshUser } = matchedAuthoritative;
            raw.currentUser = safeFreshUser as User;
            try {
              if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
                sessionStorage.setItem('siperpus_active_session_user_v1', JSON.stringify(safeFreshUser));
              }
            } catch {}
          }
        } else if (
          deletedUsersMap[cu.id] ||
          (cuUname && deletedUsersMap[`uname:${cuUname}`])
        ) {
          // Admin deleted this user account -> immediately end session
          raw.currentUser = null;
          try {
            if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
              sessionStorage.removeItem('siperpus_active_session_user_v1');
            }
          } catch {}
        }
      }

      return raw;
    }

  public async populateMasterBooksAndExemplarsIntoState(target: DatabaseState): Promise<{ booksAdded: number; exemplarsAdded: number }> {
    const [{ RAW_SMASA_BOOKS_CSV }, { PRESET_BOOK_COLLECTIONS }] = await Promise.all([
      import('../data/smasaBooksData'),
      import('../data/presetKoleksiBuku'),
    ]);
    if (!Array.isArray(target.buku)) target.buku = [];
    if (!Array.isArray(target.eksemplar)) target.eksemplar = [];
    if (!Array.isArray(target.pengarang)) target.pengarang = [...INITIAL_PENGARANG];
    if (!Array.isArray(target.penerbit)) target.penerbit = [...INITIAL_PENERBIT];
    if (!Array.isArray(target.kategori)) target.kategori = [...INITIAL_KATEGORI];
    if (!Array.isArray(target.subjek)) target.subjek = [...INITIAL_SUBJEK];
    if (!Array.isArray(target.rak)) target.rak = [...INITIAL_RAK];

    let booksAdded = 0;
    let exemplarsAdded = 0;
    const now = new Date().toISOString();

    const findOrCreateAuthor = (nama: string): Pengarang => {
      const clean = (nama || 'Penulis SMASA').trim();
      let found = target.pengarang.find((p) => p.nama.toLowerCase() === clean.toLowerCase());
      if (!found) {
        const id = `PNG-${String(target.pengarang.length + 1).padStart(2, '0')}`;
        found = { id, nama: clean, asal: 'Indonesia' };
        target.pengarang.push(found);
      }
      return found;
    };

    const findOrCreatePublisher = (nama: string): Penerbit => {
      const clean = (nama || 'Penerbit SMASA').trim();
      let found = target.penerbit.find((p) => p.nama.toLowerCase() === clean.toLowerCase());
      if (!found) {
        const id = `PNB-${String(target.penerbit.length + 1).padStart(2, '0')}`;
        found = { id, nama: clean, kota: 'Indonesia' };
        target.penerbit.push(found);
      }
      return found;
    };

    const findOrCreateRack = (namaRak: string): Rak => {
      const clean = (namaRak || 'Rak Koleksi Utama').trim();
      let found = target.rak.find(
        (r) => r.namaRak.toLowerCase() === clean.toLowerCase() || r.id.toLowerCase() === clean.toLowerCase()
      );
      if (!found) {
        const id = `RAK-${String(target.rak.length + 1).padStart(2, '0')}`;
        found = {
          id,
          kodeRak: `R-${String(target.rak.length + 1).padStart(2, '0')}`,
          namaRak: clean,
          lokasi: 'Ruang Koleksi Perpustakaan SMASA',
        };
        target.rak.push(found);
      }
      return found;
    };

    const appendExemplars = (
      bukuId: string,
      qty: number,
      rakId: string,
      tahun: number,
      sumber: string,
      harga: number
    ) => {
      const existingForBook = target.eksemplar.filter((e) => e.bukuId === bukuId).length;
      const toCreate = Math.max(0, qty - existingForBook);
      for (let i = 1; i <= toCreate; i++) {
        const nextIdx = target.eksemplar.length + 1;
        const expId = `EXP-${String(nextIdx).padStart(6, '0')}`;
        const nomorInduk = expId;
        target.eksemplar.push({
          id: expId,
          bukuId,
          nomorInduk,
          barcode: expId,
          rakId,
          tahunPengadaan: tahun,
          sumberPengadaan: sumber,
          harga,
          kondisi: 'BAIK',
          status: 'TERSEDIA',
          keterangan: `Eksemplar ke-${existingForBook + i}`,
          createdAt: now,
          updatedAt: now,
        });
        exemplarsAdded++;
      }
    };

    // A. Seed INITIAL_BUKU & INITIAL_EKSEMPLAR
    INITIAL_BUKU.forEach((ib) => {
      let existing = target.buku.find(
        (b) => b.id === ib.id || b.judul.trim().toLowerCase() === ib.judul.trim().toLowerCase()
      );
      if (!existing) {
        const newId = `BK-${String(target.buku.length + 1).padStart(6, '0')}`;
        existing = { ...ib, id: newId };
        target.buku.push(existing);
        booksAdded++;
      }
      const initExCount = INITIAL_EKSEMPLAR.filter((e) => e.bukuId === ib.id).length || 3;
      const initRak = INITIAL_EKSEMPLAR.find((e) => e.bukuId === ib.id)?.rakId || 'RAK-03';
      appendExemplars(existing.id, initExCount, initRak, ib.tahunTerbit || 2024, ib.sumber || 'BOS Reguler', ib.harga || 75000);
    });

    // B. Seed PRESET_BOOK_COLLECTIONS (Kurikulum Merdeka, Sastra, Kearifan Lokal Kudus, SNBT & Olimpiade)
    PRESET_BOOK_COLLECTIONS.forEach((pkg) => {
      pkg.books.forEach((pb) => {
        let existing = target.buku.find(
          (b) =>
            b.judul.trim().toLowerCase() === pb.judul.trim().toLowerCase() ||
            (pb.isbn && b.isbn.trim() === pb.isbn.trim())
        );
        const author = findOrCreateAuthor(pb.pengarang);
        const pub = findOrCreatePublisher(pb.penerbit);
        const rakId =
          pb.klasifikasiDdc.startsWith('8')
            ? 'RAK-04'
            : pb.klasifikasiDdc.startsWith('9')
            ? 'RAK-05'
            : pb.klasifikasiDdc.startsWith('5') || pb.klasifikasiDdc.startsWith('6')
            ? 'RAK-03'
            : 'RAK-02';

        if (!existing) {
          const newId = `BK-${String(target.buku.length + 1).padStart(6, '0')}`;
          existing = {
            id: newId,
            isbn: pb.isbn,
            judul: pb.judul,
            subjudul: pb.subjudul || '',
            pengarangId: author.id,
            penerbitId: pub.id,
            tahunTerbit: pb.tahunTerbit || 2024,
            edisi: pb.edisi || 'Cetakan 1',
            bahasa: pb.bahasa || 'Indonesia',
            kategoriId: pb.kategoriId || 'KAT-01',
            subjekId: pb.subjekId || 'SBJ-06',
            klasifikasiDdc: pb.klasifikasiDdc || '500',
            deskripsiFisik: pb.deskripsiFisik || '280 hlm. ; 25 cm',
            jumlahHalaman: pb.jumlahHalaman || 280,
            coverUrl: pb.coverUrl || '',
            sumber: pb.sumber || 'Dana BOS Sekolah',
            harga: pb.harga || 75000,
            keterangan: pb.keterangan || pkg.categoryName,
            status: 'TERSEDIA',
            createdAt: now,
            updatedAt: now,
          };
          target.buku.push(existing);
          booksAdded++;
        }
        appendExemplars(
          existing.id,
          pb.defaultExemplarQty || 4,
          rakId,
          pb.tahunTerbit || 2024,
          pb.sumber || 'Dana BOS',
          pb.harga || 75000
        );
      });
    });

    // C. Seed RAW_SMASA_BOOKS_CSV (103+ real books from SMAN 1 Kudus Catalog)
    const lines = RAW_SMASA_BOOKS_CSV.split(/\r?\n/).filter((l) => l.trim().length > 0);
    lines.forEach((line) => {
      const parsed = parseRawSmasaLine(line);
      if (!parsed) return;

      const cleanTitle = parsed.judul.trim().toLowerCase();
      const cleanIsbn = parsed.isbn.trim();
      let existing = target.buku.find(
        (b) =>
          b.judul.trim().toLowerCase() === cleanTitle ||
          (cleanIsbn && cleanIsbn.length > 6 && !cleanIsbn.startsWith('SMASA-') && b.isbn.trim() === cleanIsbn)
      );

      const author = findOrCreateAuthor(parsed.pengarang);
      const publisher = findOrCreatePublisher(parsed.penerbit);
      const rack = findOrCreateRack(parsed.rak);

      let ddcCode = parsed.ddc;
      const ddcMatch = parsed.klasifikasi.match(/^(\d{3})/);
      if (ddcMatch) {
        ddcCode = ddcMatch[1];
      } else if (!ddcCode || ddcCode === '-' || ddcCode === '.' || ddcCode.toLowerCase().startsWith('c.')) {
        ddcCode = '813';
      }

      let categoryId = 'KAT-03';
      let subjekId = 'SBJ-09';
      const klLower = parsed.klasifikasi.toLowerCase();
      if (klLower.includes('teks')) {
        categoryId = 'KAT-01';
      } else if (klLower.includes('ensiklopedi') || klLower.includes('referensi')) {
        categoryId = 'KAT-02';
      } else if (klLower.includes('sosial') || klLower.includes('300')) {
        categoryId = 'KAT-05';
        subjekId = 'SBJ-04';
      } else if (klLower.includes('sejarah') || klLower.includes('biografi') || klLower.includes('900')) {
        categoryId = 'KAT-05';
        subjekId = 'SBJ-10';
      } else if (klLower.includes('sains') || klLower.includes('murni') || klLower.includes('500')) {
        categoryId = 'KAT-04';
        subjekId = 'SBJ-06';
      } else if (klLower.includes('terapan') || klLower.includes('600')) {
        categoryId = 'KAT-04';
        subjekId = 'SBJ-07';
      } else if (klLower.includes('agama') || klLower.includes('200') || klLower.includes('filsafat') || klLower.includes('100')) {
        categoryId = 'KAT-06';
        subjekId = klLower.includes('100') ? 'SBJ-02' : 'SBJ-03';
      } else if (klLower.includes('bahasa') || klLower.includes('400')) {
        categoryId = 'KAT-02';
        subjekId = 'SBJ-05';
      } else if (klLower.includes('700') || klLower.includes('olahraga')) {
        categoryId = 'KAT-04';
        subjekId = 'SBJ-08';
      }

      const yearNum = parseInt(parsed.tahun, 10) || 2021;
      const nonDriveCurated = getCuratedNonDriveCover(parsed.judul, parsed.isbn);
      let nonDriveCover = nonDriveCurated || '';
      if (!nonDriveCover && parsed.coverUrl && hasRealBookCover(parsed.coverUrl)) {
        nonDriveCover = parsed.coverUrl.trim();
      }

      if (!existing) {
        const newId = `BK-${String(target.buku.length + 1).padStart(6, '0')}`;
        existing = {
          id: newId,
          isbn: parsed.isbn,
          judul: parsed.judul.trim(),
          subjudul: '',
          pengarangId: author.id,
          penerbitId: publisher.id,
          tahunTerbit: yearNum,
          edisi: 'Cetakan 1',
          bahasa: 'Indonesia',
          kategoriId: categoryId,
          subjekId,
          klasifikasiDdc: ddcCode,
          deskripsiFisik: '240 hlm. ; 21 cm',
          jumlahHalaman: 240,
          coverUrl: nonDriveCover,
          sumber: 'Koleksi Perpustakaan SMASA Kudus',
          harga: 65000,
          keterangan: `Lokasi Rak: ${parsed.rak} (${parsed.klasifikasi})`,
          status: 'TERSEDIA',
          createdAt: now,
          updatedAt: now,
        };
        target.buku.push(existing);
        booksAdded++;
      } else if (!existing.coverUrl && nonDriveCover) {
        existing.coverUrl = nonDriveCover;
      }

      const count = Math.min(Math.max(parsed.jumlah || 1, 1), 20);
      appendExemplars(existing.id, count, rack.id, yearNum, 'Inventaris Perpustakaan SMASA', 65000);
    });

    return { booksAdded, exemplarsAdded };
  }

  public async seedMasterCatalogAndExemplars(): Promise<{ booksAdded: number; exemplarsAdded: number }> {
    const res = await this.populateMasterBooksAndExemplarsIntoState(this.state);
    this.log(
      'ISI_DAFTAR_BUKU_EKSEMPLAR',
      'KOLEKSI',
      `Memasukkan daftar buku & eksemplar lengkap: +${res.booksAdded} judul buku dan +${res.exemplarsAdded} eksemplar fisik.`
    );
    this.saveToStorage();
    return res;
  }

  public clearAllCatalogAndExemplars(): { booksDeleted: number; exemplarsDeleted: number } {
    const nowMs = Date.now();
    const booksDeleted = this.state.buku.length;
    const exemplarsDeleted = this.state.eksemplar.length;
    this.state.buku.forEach((b) => {
      if (b?.id) this.markRecordDeleted('buku', b.id, nowMs);
    });
    this.state.eksemplar.forEach((e) => {
      if (e) this.markRecordDeleted('eksemplar', this.getExemplarTombstoneKeys(e), nowMs);
    });
    this.state.buku = [];
    this.state.eksemplar = [];
    (this.state as any)._clearedAt = nowMs;
    this.log(
      'HAPUS_SELURUH_KATALOG_EKSEMPLAR',
      'KOLEKSI',
      `Menghapus seluruh data katalog (${booksDeleted} judul buku) dan eksemplar (${exemplarsDeleted} item fisik).`
    );
    this.saveToStorage();
    return { booksDeleted, exemplarsDeleted };
  }

  private loadFromStorage(): DatabaseState {
    let activeSessionUser: User | null = null;
    try {
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        const sessionSaved = sessionStorage.getItem('siperpus_active_session_user_v1');
        if (sessionSaved) {
          activeSessionUser = JSON.parse(sessionSaved);
        }
      }
    } catch {}

    let persistedSettings = DEFAULT_SETTINGS;
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const savedSettings = localStorage.getItem(SETTINGS_KEY);
        if (savedSettings) {
          const parsedSett = JSON.parse(savedSettings);
          if (parsedSett && typeof parsedSett === 'object') {
            persistedSettings = {
              ...DEFAULT_SETTINGS,
              ...parsedSett,
            };
          }
        }
      }
    } catch {}

    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.kelas)) {
            parsed.kelas = parsed.kelas.filter(
              (k: any) =>
                k.namaKelas !== 'X-1' &&
                k.namaKelas !== 'XI MIPA 1' &&
                k.namaKelas !== 'XII MIPA 1'
            );
          }
          return this.sanitizeState({
            ...parsed,
            settings: {
              ...persistedSettings,
              ...(parsed.settings || {}),
            },
            currentUser: activeSessionUser,
          });
        }
      }
    } catch (e) {
      console.error('Failed to load database from localStorage', e);
    }

    return this.sanitizeState({
      users: INITIAL_USERS,
      currentUser: activeSessionUser,
      settings: persistedSettings,
      anggota: INITIAL_ANGGOTA,
      kelas: INITIAL_KELAS,
      buku: [],
      eksemplar: [],
      pengarang: INITIAL_PENGARANG,
      penerbit: INITIAL_PENERBIT,
      kategori: INITIAL_KATEGORI,
      subjek: INITIAL_SUBJEK,
      rak: INITIAL_RAK,
      peminjaman: [],
      pengembalian: [],
      denda: [],
      kunjungan: [],
      requestBuku: [],
      feedbackLayanan: [],
      reservasiBuku: [],
      ulasanBuku: [...INITIAL_ULASAN],
      logs: [
        {
          id: 'LOG-0001',
          timestamp: new Date().toISOString(),
          userId: 'USR-001',
          userName: 'Administrator SMASA',
          role: 'ADMIN',
          aktivitas: 'SETUP_DATABASE',
          modul: 'SYSTEM',
          keterangan: 'Inisialisasi sistem database SIPERPUS SMA Negeri 1 Kudus sukses.',
        },
      ],
      isDemoData: false,
    });
  }

  private uiDebounceTimeout: any = null;

  private saveToStorage(skipServerPush: boolean = false): void {
    const nowMs = Date.now();
    this.lastLocalMutationTime = nowMs;
    this.stateRevision = Math.max(this.stateRevision + 1, nowMs);
    (this.state as any)._revision = this.stateRevision;
    if (!skipServerPush) {
      this.hasPendingPush = true;
    }

    // 1. Debounced async persist to unlimited IndexedDB (only persist full authoritative state)
    if (this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
      this.scheduleIndexedDbSave(this.state, this.stateRevision);
    }

    // 2. Instant coalesced UI re-render + lightweight localStorage meta (never freezes tab with 7MB JSON.stringify!)
    //    (BroadcastChannel DB_MUTATED is dispatched after IndexedDB commit in saveToIndexedDb to avoid stale reads)
    if (this.uiDebounceTimeout) clearTimeout(this.uiDebounceTimeout);
    this.uiDebounceTimeout = setTimeout(() => {
      this.notifyListeners();

      if (this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
        this.saveLightweightLocalMeta();
      }
    }, 25);

    // 3. Coalesced asynchronous write to central server database (250ms debounce, single-flight queued)
    if (!skipServerPush) {
      if (this.syncTimeout) clearTimeout(this.syncTimeout);
      this.syncTimeout = setTimeout(() => {
        this.pushToServer();
      }, 250);
    }

    // 4. Debounced autosave to Google Cloud Firestore (1200ms debounce to coalesce bursts & optimize quota)
    if (!this.isApplyingRemoteFirestoreUpdate) {
      this.hasPendingCloudPush = true;
      if (this.firestoreTimeout) clearTimeout(this.firestoreTimeout);
      const fb = this.firebaseClientMod;
      if (fb?.auth?.currentUser && fb.auth.currentUser.emailVerified && !fb.isFirestoreQuotaExhausted) {
        this.isFirestoreSyncing = true;
      }
      this.firestoreTimeout = setTimeout(() => {
        const fbNow = this.firebaseClientMod;
        if (fbNow?.auth?.currentUser && fbNow.auth.currentUser.emailVerified && !fbNow.isFirestoreQuotaExhausted) {
          this.pushToFirestore().catch(() => {});
        }
      }, 1200);
    }

    // 5. Non-blocking debounced Auto-Backup to Google Drive Backup/ subfolder when Drive session is active
    if (
      !this.isApplyingRemoteFirestoreUpdate &&
      this.isFullDatabaseLoaded &&
      !(this.state as any)._partialPublicMode &&
      this.state.settings?.googleDriveAutoBackup !== false &&
      this.firebaseClientMod?.hasGoogleDriveAccessToken?.()
    ) {
      import('./googleDriveStorage')
        .then(({ scheduleDriveDatabaseAutoBackup }) => {
          scheduleDriveDatabaseAutoBackup(
            () =>
              JSON.stringify({
                app: 'SIPERPUS SMA Negeri 1 Kudus',
                exportedAt: new Date().toISOString(),
                data: this.state,
              }),
            {
              enabled: this.state.settings?.googleDriveAutoBackup !== false,
              rootFolderId:
                this.state.settings?.googleDriveFolderId ||
                this.state.settings?.googleDriveFolderUrl ||
                '1nTBUeScfV969tCkI_nb8Aru4lviVKDxL',
              onSuccess: (uploaded) => {
                // Update metadata quietly without re-triggering auto-backup recursion
                this.state.settings = {
                  ...this.state.settings,
                  googleDriveLastSyncAt: new Date().toISOString(),
                  googleDriveLastBackupFile: uploaded.name,
                  googleDriveLastBackupFileId: uploaded.id,
                };
                this.saveLightweightLocalMeta();
                this.notifyListeners();
              },
            }
          );
        })
        .catch(() => {});
    }
  }

  public uploadMemberPhoto(id: string, base64Photo: string): Anggota {
    const member = this.updateMember(id, { foto: base64Photo });
    this.log('UPDATE_FOTO_PROFIL', 'ANGGOTA', `Anggota ${member.nama} memperbarui foto profil`, id);
    return member;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((fn) => fn());
  }

  public getState(): DatabaseState {
    return this.state;
  }

  // --- LockService Simulation ---
  public acquireLock(): boolean {
    if (this.isLocked) return false;
    this.isLocked = true;
    return true;
  }

  public releaseLock(): void {
    this.isLocked = false;
  }

  // --- Activity Logger ---
  public log(aktivitas: string, modul: string, keterangan: string, idData?: string): void {
    const user = this.state.currentUser || this.state.users[0];
    const newLog: LogAktivitas = {
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      userId: user.id,
      userName: user.nama,
      role: user.role,
      aktivitas,
      modul,
      ...(idData ? { idData } : {}),
      keterangan,
    };
    this.state.logs = [newLog, ...this.state.logs.slice(0, 149)];
    this.saveToStorage();

    // Trigger written & voice notification for saves, self-service activities, and visitor check-ins
    if (typeof window !== 'undefined') {
      const actUpper = aktivitas.toUpperCase();
      if (actUpper === 'PINJAM_MANDIRI') {
        voiceNotifier.notify({
          type: 'success',
          title: 'Peminjaman Mandiri Selesai',
          message: `${keterangan}. Terima kasih telah meminjam buku di Perpustakaan SMA Negeri 1 Kudus, selamat membaca!`,
          voiceText: `Peminjaman mandiri berhasil disimpan. ${keterangan}. Terima kasih telah menggunakan layanan mandiri Perpustakaan SMA Negeri 1 Kudus, selamat membaca dan harap mengembalikan buku tepat waktu.`,
        });
      } else if (actUpper === 'KEMBALI_BUKU' && keterangan.toLowerCase().includes('mandiri')) {
        voiceNotifier.notify({
          type: 'success',
          title: 'Pengembalian Mandiri Selesai',
          message: `${keterangan}. Terima kasih telah mengembalikan koleksi buku dengan tertib!`,
          voiceText: `Pengembalian mandiri berhasil disimpan. ${keterangan}. Terima kasih telah mengembalikan buku di Perpustakaan SMA Negeri 1 Kudus, sampai jumpa kembali.`,
        });
      } else if (actUpper === 'PERPANJANG_MANDIRI') {
        voiceNotifier.notify({
          type: 'success',
          title: 'Perpanjangan Mandiri Berhasil',
          message: keterangan,
          voiceText: `Perpanjangan masa pinjam mandiri berhasil disimpan. ${keterangan}.`,
        });
      } else if (actUpper === 'PRESENSI_KUNJUNGAN') {
        voiceNotifier.notify({
          type: 'welcome',
          title: 'Selamat Datang di Perpustakaan SMASA Kudus!',
          message: keterangan,
          voiceText: `Selamat datang di Perpustakaan SMA Negeri 1 Kudus. ${keterangan}. Selamat membaca dan belajar.`,
        });
      } else if (
        actUpper.includes('TAMBAH') ||
        actUpper.includes('UPDATE') ||
        actUpper.includes('SIMPAN') ||
        actUpper.includes('IMPORT') ||
        actUpper.includes('PINJAM') ||
        actUpper.includes('KEMBALI') ||
        actUpper.includes('PERPANJANG') ||
        actUpper.includes('BAYAR')
      ) {
        voiceNotifier.notify({
          type: 'success',
          title: 'Penyimpanan Data Berhasil',
          message: keterangan,
          voiceText: `Penyimpanan berhasil. ${keterangan}`,
        });
      } else if (actUpper.includes('HAPUS') || actUpper.includes('BATAL') || actUpper.includes('CLEAR')) {
        voiceNotifier.notify({
          type: 'warning',
          title: 'Perhatian Sistem',
          message: keterangan,
          voiceText: `Perhatian. ${keterangan}`,
        });
      }
    }
  }

  // --- Reset & Database Setup ---
  public setupDatabase(): void {
    const fresh = this.loadFromStorage();
    this.state = fresh;
    this.saveToStorage();
    this.log('SETUP_DATABASE', 'DATABASE', 'Setup & validasi struktur seluruh tabel Google Sheets berhasil');
  }

  public resetToDemo(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.state = this.loadFromStorage();
    this.state.isDemoData = true;
    this.saveToStorage();
    this.log('RESET_DEMO', 'DATABASE', 'Database direset kembali ke data bawaan SMA Negeri 1 Kudus');
  }

  public clearAllDemoData(): void {
    this.state.buku = [];
    this.state.eksemplar = [];
    this.state.anggota = [];
    this.state.peminjaman = [];
    this.state.pengembalian = [];
    this.state.denda = [];
    this.state.kunjungan = [];
    this.state.isDemoData = false;
    (this.state as any)._clearedAt = Date.now();
    this.saveToStorage();
    this.log('CLEAR_DEMO', 'DATABASE', 'Seluruh data contoh berhasil dihapus. Database siap untuk data riil.');
  }

  // --- ID Generator (Strictly collision-free even after deletions) ---
  public getNextId(prefix: string, listLength: number = 0): string {
    let collection: { id?: string; nomorAnggota?: string }[] = [];
    let padDigits = 6;

    if (prefix === 'AGT') {
      collection = this.state?.anggota || [];
    } else if (prefix === 'BK') {
      collection = this.state?.buku || [];
    } else if (prefix === 'EXP') {
      collection = this.state?.eksemplar || [];
    } else if (prefix === 'USR') {
      collection = this.state?.users || [];
      padDigits = 3;
    }

    const regex = new RegExp(`^${prefix}-(\\d+)$`);
    let maxNum = Math.max(listLength, collection.length);

    collection.forEach((item) => {
      if (item?.id) {
        const m = item.id.match(regex);
        if (m) {
          const val = parseInt(m[1], 10);
          if (val > maxNum) maxNum = val;
        }
      }
      if (item?.nomorAnggota) {
        const m2 = item.nomorAnggota.match(regex);
        if (m2) {
          const val2 = parseInt(m2[1], 10);
          if (val2 > maxNum) maxNum = val2;
        }
      }
    });

    let nextNum = maxNum + 1;
    let candidate = `${prefix}-${String(nextNum).padStart(padDigits, '0')}`;
    while (collection.some((item) => item?.id === candidate || item?.nomorAnggota === candidate)) {
      nextNum++;
      candidate = `${prefix}-${String(nextNum).padStart(padDigits, '0')}`;
    }
    return candidate;
  }

  public getNextTransactionId(prefix: string, existingList: { id: string }[]): string {
    const today = new Date();
    const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const todayPrefix = `${prefix}-${ymd}-`;
    let maxCount = existingList.filter((item) => item.id.startsWith(todayPrefix)).length;
    existingList.forEach((item) => {
      if (item.id.startsWith(todayPrefix)) {
        const tail = parseInt(item.id.slice(todayPrefix.length), 10);
        if (!isNaN(tail) && tail > maxCount) maxCount = tail;
      }
    });
    let nextCount = maxCount + 1;
    const makeRand = () => Math.random().toString(36).slice(2, 5).toUpperCase().padEnd(3, '0');
    let candidate = `${todayPrefix}${String(nextCount).padStart(4, '0')}-${makeRand()}`;
    while (existingList.some((item) => item.id === candidate)) {
      nextCount++;
      candidate = `${todayPrefix}${String(nextCount).padStart(4, '0')}-${makeRand()}`;
    }
    return candidate;
  }

  // --- AUTH ---
  public setCurrentUser(user: User): void {
    const { password: _omitted, ...safeUser } = user;
    this.state.currentUser = safeUser as User;
    try {
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('siperpus_active_session_user_v1', JSON.stringify(safeUser));
      }
    } catch {}
    this.log('LOGIN', 'AUTH', `Pengguna ${safeUser.nama} (${safeUser.role}) berhasil masuk`);
    this.notifyListeners();
    // Always ensure the newly logged-in user (any role) syncs the complete authoritative Admin database
    this.ensureFullDatabaseLoaded()
      .then(() => this.pullFromServer(true))
      .catch(() => {});
  }

  public async loginWithGoogle(): Promise<User> {
    const fb = await this.loadFirebaseClient();
    const fbUser = await fb.signInWithGoogle();
    // Hydrate authoritative server DB FIRST so a fresh tab never pushes stale/empty state on Google login
    await this.ensureFullDatabaseLoaded().catch(() => false);
    const email = (fbUser.email || '').trim().toLowerCase();
    const displayName = fbUser.displayName || email.split('@')[0] || 'Pemustaka Google';
    const isBootstrappedAdmin = email === 'cipamon@gmail.com';

    let existingUser = this.state.users.find(
      (u) => (u.email && u.email.toLowerCase() === email) || u.username.toLowerCase() === email
    );

    let matchedMember = this.state.anggota.find(
      (a) => a.email && a.email.toLowerCase() === email
    );

    if (!matchedMember && !isBootstrappedAdmin) {
      const nextNum = this.state.anggota.length + 1;
      const nomorAnggota = `AGT-${String(nextNum).padStart(6, '0')}`;
      const now = new Date().toISOString();
      const todayStr = now.split('T')[0];
      const expYear = new Date().getFullYear() + 3;
      matchedMember = {
        id: nomorAnggota,
        nomorAnggota,
        nisNip: `GGL-${fbUser.uid.slice(0, 8).toUpperCase()}`,
        nama: displayName,
        jenisAnggota: 'Siswa',
        kelas: 'Anggota Digital',
        jenisKelamin: 'L',
        tanggalLahir: '2008-01-01',
        alamat: 'SMA Negeri 1 Kudus',
        noHp: fbUser.phoneNumber || '-',
        email: fbUser.email || '',
        foto: fbUser.photoURL || '',
        tanggalDaftar: todayStr,
        masaBerlaku: `${expYear}-06-30`,
        status: 'AKTIF',
        keterangan: 'Terdaftar via Google Sign-In Firebase Auth',
        createdAt: now,
        updatedAt: now,
      };
      this.state.anggota.unshift(matchedMember);
    }

    if (!existingUser) {
      const role: UserRole = isBootstrappedAdmin ? 'ADMIN' : 'SISWA';
      existingUser = {
        id: `USR-GGL-${fbUser.uid.slice(0, 8)}`,
        username: email || fbUser.uid.slice(0, 12),
        nama: isBootstrappedAdmin ? `${displayName} (Admin Utama)` : displayName,
        role,
        email: fbUser.email || '',
        status: 'AKTIF',
        anggotaId: matchedMember?.id,
        nisNip: matchedMember?.nisNip,
        kelas: matchedMember?.kelas || (isBootstrappedAdmin ? 'Kepala / Admin Perpustakaan' : 'Anggota Digital'),
        lastLogin: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      this.state.users.push(existingUser);
    } else {
      existingUser.lastLogin = new Date().toISOString();
      if (isBootstrappedAdmin) {
        existingUser.role = 'ADMIN';
      }
    }

    await fb.syncUserProfileToFirestore({
      firebaseUser: fbUser,
      role: existingUser.role,
      nomorAnggota: matchedMember?.nomorAnggota || existingUser.id,
      kelas: existingUser.kelas || 'SMASA',
      nisNip: matchedMember?.nisNip || existingUser.nisNip,
      telepon: (matchedMember as any)?.noHp || (matchedMember as any)?.telepon,
      alamat: matchedMember?.alamat,
    });

    this.setCurrentUser(existingUser);
    await this.pushToFirestore();
    return existingUser;
  }

  public logout(): void {
    if (this.state.currentUser) {
      this.log('LOGOUT', 'AUTH', `Pengguna ${this.state.currentUser.nama} keluar`);
    }
    this.state.currentUser = null;
    try {
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('siperpus_active_session_user_v1');
      }
    } catch {}
    this.firebaseClientMod?.signOutGoogle().catch(() => {});
    this.notifyListeners();
  }

  // --- BUKU & EKSEMPLAR ---
  public saveBook(bookData: Omit<Buku, 'id' | 'createdAt' | 'updatedAt' | 'status'>): Buku {
    // Check ISBN duplicate
    if (bookData.isbn && this.state.buku.some((b) => b.isbn.trim() === bookData.isbn.trim())) {
      throw new Error(`ISBN ${bookData.isbn} sudah terdaftar untuk judul lain.`);
    }

    const newId = this.getNextId('BK', this.state.buku.length);
    const now = new Date().toISOString();
    const newBook: Buku = {
      ...bookData,
      coverUrl: bookData.coverUrl ? formatDriveCoverUrl(bookData.coverUrl) : '',
      id: newId,
      status: 'TERSEDIA',
      createdAt: now,
      updatedAt: now,
    };

    this.state.buku.push(newBook);
    this.log('TAMBAH_BUKU', 'KOLEKSI', `Menambahkan buku baru: "${newBook.judul}" (${newBook.id})`, newBook.id);
    this.saveToStorage();
    return newBook;
  }

  private mergeSingleBookRecord(
    existing: Buku | undefined,
    incoming: Buku,
    preferIncomingOnTie: boolean = true
  ): Buku {
    if (!existing) return incoming;

    const parseTime = (iso?: string) => {
      if (!iso) return 0;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : 0;
    };

    const existingTime = Math.max(parseTime(existing.updatedAt), parseTime(existing.infoLockedAt), parseTime(existing.createdAt));
    const incomingTime = Math.max(parseTime(incoming.updatedAt), parseTime(incoming.infoLockedAt), parseTime(incoming.createdAt));

    const existingRealCover = hasRealBookCover(existing.coverUrl) ? (existing.coverUrl || '').trim() : '';
    const incomingRealCover = hasRealBookCover(incoming.coverUrl) ? (incoming.coverUrl || '').trim() : '';

    // Pick best cover without ever downgrading a real photographic cover to dummy SVG or empty
    let bestCover = incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '';
    let bestCoverSource = incomingRealCover
      ? incoming.coverSource || existing.coverSource
      : existingRealCover
      ? existing.coverSource || incoming.coverSource
      : incoming.coverSource || existing.coverSource;

    // If existing is locked and incoming is older/stale OR unlocked without a newer timestamp, protect existing!
    if (existing.infoLocked && !incoming.infoLocked && incomingTime <= existingTime) {
      return {
        ...existing,
        coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || '',
        coverSource: existingRealCover ? existing.coverSource : bestCoverSource,
      };
    }

    // If incoming is locked and existing is unlocked (or incoming is newer/equal), prefer incoming
    if (incoming.infoLocked && (!existing.infoLocked || incomingTime > existingTime || (incomingTime === existingTime && preferIncomingOnTie))) {
      bestCover = incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '';
      return {
        ...existing,
        ...incoming,
        coverUrl: bestCover,
        coverSource: bestCoverSource,
      };
    }

    // If both are locked, keep whichever has the newer lock/update timestamp
    if (existing.infoLocked && incoming.infoLocked) {
      if (existingTime > incomingTime || (existingTime === incomingTime && !preferIncomingOnTie)) {
        return {
          ...existing,
          coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || '',
          coverSource: existingRealCover ? existing.coverSource : bestCoverSource,
        };
      }
      return {
        ...existing,
        ...incoming,
        coverUrl: incomingRealCover || existingRealCover || incoming.coverUrl || existing.coverUrl || '',
        coverSource: bestCoverSource,
      };
    }

    // Both unlocked (or incoming is explicitly newer unlock): keep newer record while preserving real cover
    if (existingTime > incomingTime || (existingTime === incomingTime && !preferIncomingOnTie)) {
      return {
        ...incoming,
        ...existing,
        coverUrl: existingRealCover || incomingRealCover || existing.coverUrl || incoming.coverUrl || '',
        coverSource: existingRealCover ? existing.coverSource || incoming.coverSource : bestCoverSource,
      };
    }

    return {
      ...existing,
      ...incoming,
      coverUrl: bestCover,
      coverSource: bestCoverSource,
    };
  }

  public updateBook(id: string, updateData: Partial<Buku>): Buku {
    const index = this.state.buku.findIndex((b) => b.id === id);
    if (index === -1) throw new Error(`Buku dengan ID ${id} tidak ditemukan.`);

    // Check ISBN uniqueness if changed
    if (updateData.isbn && updateData.isbn.trim()) {
      const existing = this.state.buku.find((b) => b.id !== id && b.isbn.trim() === updateData.isbn?.trim());
      if (existing) {
        throw new Error(`ISBN ${updateData.isbn} sudah digunakan oleh buku lain.`);
      }
    }

    const sanitizedUpdate = { ...updateData };
    if (sanitizedUpdate.coverUrl) {
      sanitizedUpdate.coverUrl = formatDriveCoverUrl(sanitizedUpdate.coverUrl);
    }

    this.state.buku[index] = {
      ...this.state.buku[index],
      ...sanitizedUpdate,
      updatedAt: new Date().toISOString(),
    };

    this.log('UPDATE_BUKU', 'KOLEKSI', `Memperbarui data buku: "${this.state.buku[index].judul}"`, id);
    this.saveToStorage();
    return this.state.buku[index];
  }

  /**
   * Save enriched book metadata + authentic cover, LOCK it permanently, and flush immediately
   * to both the central server database and Cloud Firestore so it is never overwritten or lost.
   */
  public async saveAndLockBook(id: string, updateData: Partial<Buku>): Promise<Buku> {
    const nowIso = new Date().toISOString();
    const lockerName = this.state.currentUser?.nama || 'Admin Perpustakaan';
    const updated = this.updateBook(id, {
      ...updateData,
      infoLocked: true,
      infoLockedAt: nowIso,
      infoLockedBy: lockerName,
    });
    this.log(
      'KUNCI_INFO_BUKU',
      'KOLEKSI',
      `Menyimpan permanen & mengunci info + cover buku: "${updated.judul}"`,
      id
    );
    await Promise.allSettled([
      this.pushToServer(true),
      this.pushToFirestore(false),
    ]);
    return updated;
  }

  /**
   * Toggle permanent lock state on a book and sync immediately to server & Firestore.
   */
  public async setBookInfoLocked(id: string, locked: boolean): Promise<Buku> {
    const nowIso = new Date().toISOString();
    const lockerName = this.state.currentUser?.nama || 'Admin Perpustakaan';
    const updated = this.updateBook(id, {
      infoLocked: locked,
      infoLockedAt: locked ? nowIso : undefined,
      infoLockedBy: locked ? lockerName : undefined,
    });
    this.log(
      locked ? 'KUNCI_INFO_BUKU' : 'BUKA_KUNCI_BUKU',
      'KOLEKSI',
      `${locked ? 'Mengunci permanen' : 'Membuka kunci'} info & cover buku: "${updated.judul}"`,
      id
    );
    await Promise.allSettled([
      this.pushToServer(true),
      this.pushToFirestore(false),
    ]);
    return updated;
  }

  public deleteBook(id: string): void {
    const book = this.state.buku.find((b) => b.id === id);
    if (!book) throw new Error(`Buku dengan ID ${id} tidak ditemukan.`);

    // Check if any exemplar is currently borrowed
    const hasBorrowed = this.state.eksemplar.some((e) => e.bukuId === id && e.status === 'DIPINJAM');
    if (hasBorrowed) {
      throw new Error(`Tidak dapat menghapus buku "${book.judul}" karena masih ada eksemplar yang sedang DIPINJAM.`);
    }

    // Remove book and exemplars + catat tombstone permanen agar tidak muncul kembali saat sinkronisasi
    const nowMs = Date.now();
    this.markRecordDeleted('buku', id, nowMs);
    this.state.eksemplar
      .filter((e) => e.bukuId === id)
      .forEach((e) => this.markRecordDeleted('eksemplar', this.getExemplarTombstoneKeys(e), nowMs));
    this.state.buku = this.state.buku.filter((b) => b.id !== id);
    this.state.eksemplar = this.state.eksemplar.filter((e) => e.bukuId !== id);

    this.log('HAPUS_BUKU', 'KOLEKSI', `Menghapus bibliografi dan eksemplar buku: "${book.judul}"`, id);
    this.saveToStorage();
  }

  public addExemplarsBatch(
    bukuId: string,
    quantity: number,
    rakId: string,
    tahunPengadaan: number,
    sumberPengadaan: string,
    harga: number,
    kondisi: KondisiBuku = 'BAIK'
  ): Eksemplar[] {
    const book = this.state.buku.find((b) => b.id === bukuId);
    if (!book) throw new Error(`Buku dengan ID ${bukuId} tidak ditemukan.`);

    const created: Eksemplar[] = [];
    const now = new Date().toISOString();
    let currentTotal = this.state.eksemplar.length;

    for (let i = 1; i <= quantity; i++) {
      const id = this.getNextId('EXP', this.state.eksemplar.length);
      const barcode = id;
      const nomorInduk = barcode;

      const newEksemplar: Eksemplar = {
        id,
        bukuId,
        nomorInduk,
        barcode,
        rakId,
        tahunPengadaan,
        sumberPengadaan,
        harga,
        kondisi,
        status: 'TERSEDIA',
        keterangan: `Eksemplar ke-${i} dari batch ${quantity}`,
        createdAt: now,
        updatedAt: now,
      };

      this.state.eksemplar.push(newEksemplar);
      created.push(newEksemplar);
    }

    // Ensure book status is TERSEDIA
    book.status = 'TERSEDIA';
    book.updatedAt = now;

    this.log(
      'TAMBAH_EKSEMPLAR',
      'KOLEKSI',
      `Menambahkan ${quantity} eksemplar untuk buku "${book.judul}" (${created[0].barcode} s.d ${created[created.length - 1].barcode})`,
      bukuId
    );
    this.saveToStorage();
    return created;
  }

  public updateExemplar(id: string, updateData: Partial<Eksemplar>): Eksemplar {
    const idx = this.state.eksemplar.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error(`Eksemplar ID ${id} tidak ditemukan.`);

    // Barcode uniqueness check
    if (updateData.barcode) {
      const duplicate = this.state.eksemplar.find((e) => e.id !== id && e.barcode === updateData.barcode);
      if (duplicate) throw new Error(`Barcode ${updateData.barcode} sudah terdaftar.`);
    }

    const syncedBarcode = updateData.barcode || updateData.nomorInduk || this.state.eksemplar[idx].barcode || this.state.eksemplar[idx].id;

    this.state.eksemplar[idx] = {
      ...this.state.eksemplar[idx],
      ...updateData,
      barcode: syncedBarcode,
      nomorInduk: syncedBarcode,
      updatedAt: new Date().toISOString(),
    };

    this.log('UPDATE_EKSEMPLAR', 'KOLEKSI', `Memperbarui eksemplar: ${this.state.eksemplar[idx].barcode}`, id);
    this.saveToStorage();
    return this.state.eksemplar[idx];
  }

  public deleteExemplar(id: string): void {
    const item = this.state.eksemplar.find((e) => e.id === id);
    if (!item) throw new Error(`Eksemplar ID ${id} tidak ditemukan.`);
    if (item.status === 'DIPINJAM') {
      throw new Error(`Eksemplar ${item.barcode} tidak dapat dihapus karena berstatus DIPINJAM.`);
    }

    this.markRecordDeleted('eksemplar', this.getExemplarTombstoneKeys(item));
    this.state.eksemplar = this.state.eksemplar.filter((e) => e.id !== id);
    this.log('HAPUS_EKSEMPLAR', 'KOLEKSI', `Menghapus eksemplar ${item.barcode}`, id);
    this.saveToStorage();
  }

  // --- ANGGOTA ---
  public saveMember(
    memberData: Omit<Anggota, 'id' | 'createdAt' | 'updatedAt'>,
    createAccount: boolean = false,
    defaultPassword?: string
  ): Anggota & { userCreated?: User } {
    // Check duplicate NIS/NIP
    if (memberData.nisNip && this.state.anggota.some((a) => a.nisNip.trim() === memberData.nisNip.trim())) {
      throw new Error(`NIS/NIP ${memberData.nisNip} sudah terdaftar atas nama anggota lain.`);
    }

    const newId = this.getNextId('AGT', this.state.anggota.length);
    const now = new Date().toISOString();
    const resolvedExpiry =
      memberData.jenisAnggota === 'Siswa'
        ? getStudentExpiryByKelas(memberData.kelas, memberData.jenisAnggota, memberData.rombel)
        : memberData.masaBerlaku || getStudentExpiryByKelas(memberData.kelas, memberData.jenisAnggota, memberData.rombel);
    const newMember: Anggota = {
      ...memberData,
      id: newId,
      nomorAnggota: memberData.nomorAnggota || newId,
      masaBerlaku: resolvedExpiry,
      createdAt: now,
      updatedAt: now,
    };

    this.state.anggota.push(newMember);

    let userCreated: User | undefined;
    if (createAccount) {
      const cleanUsername = (newMember.nisNip ? newMember.nisNip.replace(/\s+/g, '') : newMember.nomorAnggota.toLowerCase().replace(/[^a-z0-9]/g, '')) || `user_${Date.now()}`;
      const existingUser = this.state.users.find(
        (u) => u.username.toLowerCase() === cleanUsername.toLowerCase() || (u.nisNip && u.nisNip.trim() === newMember.nisNip.trim())
      );

      if (!existingUser) {
        let role: UserRole = 'SISWA';
        if (newMember.jenisAnggota === 'Guru') role = 'GURU';
        else if (newMember.jenisAnggota === 'Tenaga Kependidikan') role = 'TENDIK';
        else if (newMember.jenisAnggota === 'Umum') role = 'TAMU';

        const pwd = defaultPassword || newMember.nisn || cleanUsername || '123456';
        userCreated = {
          id: this.getNextId('USR', this.state.users.length),
          username: cleanUsername,
          password: pwd,
          nama: newMember.nama,
          role,
          email: newMember.email || `${cleanUsername}@sman1kudus.sch.id`,
          status: 'AKTIF',
          anggotaId: newMember.id,
          nisNip: newMember.nisNip,
          nisn: newMember.nisn,
          kelas: newMember.kelas,
          createdAt: now,
        };
        this.state.users.push(userCreated);
      }
    }

    this.log(
      'TAMBAH_ANGGOTA',
      'ANGGOTA',
      `Mendaftarkan anggota baru: ${newMember.nama} (${newMember.nomorAnggota})${userCreated ? ` + akun ${userCreated.username}` : ''}`,
      newMember.id
    );
    this.saveToStorage();
    return Object.assign(newMember, { userCreated });
  }

  // --- PENDAFTARAN AKUN MANDIRI OLEH PEMUSTAKA (SISWA, GURU, TENDIK, TAMU) ---
  public registerSelfMember(data: {
    nama: string;
    jenisAnggota: 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';
    nisNip?: string;
    nisn?: string;
    kelas?: string;
    rombel?: string;
    jenisKelamin: 'L' | 'P';
    tanggalLahir?: string;
    alamat?: string;
    noHp?: string;
    email?: string;
    username: string;
    password: string;
  }): { member: Anggota; user: User; isExistingMemberLinked: boolean } {
    const cleanUsername = (data.username || '').trim();
    if (!cleanUsername) throw new Error('Username wajib diisi.');
    if (this.state.users.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
      throw new Error(`Username "${cleanUsername}" sudah digunakan. Silakan tentukan username lain.`);
    }

    const cleanNisNip = (data.nisNip || '').trim();
    let existingMember: Anggota | undefined;

    if (cleanNisNip) {
      existingMember = this.state.anggota.find(
        (a) => a.nisNip && a.nisNip.trim().toLowerCase() === cleanNisNip.toLowerCase()
      );
      if (existingMember) {
        // Cek apakah anggota ini sudah memiliki akun aktif
        const existingUser = this.state.users.find(
          (u) => (existingMember && u.anggotaId === existingMember.id) || (u.nisNip && u.nisNip.trim() === cleanNisNip)
        );
        if (existingUser) {
          throw new Error(
            `Pemustaka dengan NIS/NIP "${cleanNisNip}" (${existingMember.nama}) sudah memiliki akun terdaftar dengan username "${existingUser.username}". Silakan langsung masuk ke sistem.`
          );
        }
      }
    }

    // Role mapping
    let role: UserRole = 'SISWA';
    if (data.jenisAnggota === 'Guru') role = 'GURU';
    else if (data.jenisAnggota === 'Tenaga Kependidikan') role = 'TENDIK';
    else if (data.jenisAnggota === 'Umum') role = 'TAMU';

    let member: Anggota;
    let isExistingMemberLinked = false;

    if (existingMember) {
      // Hubungkan ke anggota yang sudah ada dan perbarui kontak
      member = this.updateMember(existingMember.id, {
        noHp: data.noHp || existingMember.noHp,
        email: data.email || existingMember.email,
        alamat: data.alamat || existingMember.alamat,
        status: 'AKTIF',
      });
      isExistingMemberLinked = true;
    } else {
      // Generate nomor anggota baru
      const maxNum = this.state.anggota.reduce((max, a) => {
        const match = a.nomorAnggota.match(/AGT-(\d+)/);
        if (match) {
          const val = parseInt(match[1], 10);
          return val > max ? val : max;
        }
        return max;
      }, 0);
      const newNum = String(maxNum + 1).padStart(6, '0');
      const nomorAnggota = `AGT-${newNum}`;

      const now = new Date();
      const computedMasaBerlaku = getStudentExpiryByKelas(
        data.kelas,
        data.jenisAnggota,
        data.rombel
      );

      const newMember: Anggota = {
        id: nomorAnggota,
        nomorAnggota,
        nisNip: cleanNisNip || `MND-${newNum}`,
        nisn: data.nisn || undefined,
        nama: data.nama.trim(),
        jenisAnggota: data.jenisAnggota,
        kelas: data.kelas || '-',
        rombel: data.rombel || '-',
        jenisKelamin: data.jenisKelamin,
        tanggalLahir: data.tanggalLahir || '',
        alamat: data.alamat || '',
        noHp: data.noHp || '',
        email: data.email || '',
        foto: '',
        tanggalDaftar: now.toISOString().split('T')[0],
        masaBerlaku: computedMasaBerlaku,
        status: 'AKTIF',
        keterangan: 'Pendaftaran Mandiri Pemustaka Online',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      this.state.anggota.push(newMember);
      member = newMember;
    }

    // Buat User login akun
    const newUser: User = {
      id: `USR-${String(this.state.users.length + 1).padStart(3, '0')}`,
      username: cleanUsername,
      password: data.password.trim(),
      nama: member.nama,
      role,
      anggotaId: member.id,
      nisNip: member.nisNip,
      nisn: data.nisn || member.nisn || '',
      kelas: member.kelas,
      email: member.email,
      status: 'AKTIF',
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
    };

    this.state.users.push(newUser);
    this.log(
      'PENDAFTARAN_MANDIRI',
      'USER',
      `Pendaftaran akun mandiri sukses: ${member.nama} (${member.nomorAnggota}) role ${role} username ${cleanUsername}`,
      newUser.id
    );
    this.saveToStorage();

    return { member, user: newUser, isExistingMemberLinked };
  }

  public updateMember(id: string, updateData: Partial<Anggota>): Anggota {
    const idx = this.state.anggota.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error(`Anggota ID ${id} tidak ditemukan.`);

    if (updateData.nisNip) {
      const dup = this.state.anggota.find((a) => a.id !== id && a.nisNip.trim() === updateData.nisNip?.trim());
      if (dup) throw new Error(`NIS/NIP ${updateData.nisNip} sudah digunakan oleh anggota lain.`);
    }

    const current = this.state.anggota[idx];
    const nextJenis = updateData.jenisAnggota ?? current.jenisAnggota;
    const nextKelas = updateData.kelas ?? current.kelas;
    const nextRombel = updateData.rombel ?? current.rombel;
    let nextMasaBerlaku = updateData.masaBerlaku ?? current.masaBerlaku;
    if (nextJenis === 'Siswa' && (updateData.kelas !== undefined || !nextMasaBerlaku)) {
      nextMasaBerlaku = getStudentExpiryByKelas(nextKelas, nextJenis, nextRombel);
    }

    this.state.anggota[idx] = {
      ...current,
      ...updateData,
      masaBerlaku: nextMasaBerlaku,
      updatedAt: new Date().toISOString(),
    };

    // Synchronize linked User account safely (never cross-match Siswa with Staff/Guru/Tendik)
    const updatedMember = this.state.anggota[idx];
    const cleanMemberNis = (updatedMember.nisNip || '').replace(/\s+/g, '').trim().toLowerCase();
    const isSiswaMember = updatedMember.jenisAnggota === 'Siswa';
    const linkedUserIdx = isSiswaMember
      ? this.state.users.findIndex(
          (u) =>
            u.role === 'SISWA' &&
            (u.anggotaId === id ||
              (cleanMemberNis && (u.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanMemberNis))
        )
      : this.state.users.findIndex(
          (u) =>
            u.role !== 'SISWA' &&
            ((cleanMemberNis && (u.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanMemberNis) ||
              u.anggotaId === id)
        );
    if (linkedUserIdx !== -1) {
      let role: UserRole = this.state.users[linkedUserIdx].role;
      if (updatedMember.jenisAnggota === 'Guru') role = 'GURU';
      else if (updatedMember.jenisAnggota === 'Tenaga Kependidikan') role = 'TENDIK';
      else if (updatedMember.jenisAnggota === 'Siswa') role = 'SISWA';
      else if (updatedMember.jenisAnggota === 'Umum') role = 'TAMU';

      const isElevated = ['ADMIN', 'PETUGAS', 'PIMPINAN'].includes(this.state.users[linkedUserIdx].role);
      this.state.users[linkedUserIdx] = {
        ...this.state.users[linkedUserIdx],
        anggotaId: updatedMember.id,
        nama: updatedMember.nama,
        role: isElevated ? this.state.users[linkedUserIdx].role : role,
        nisNip: updatedMember.nisNip,
        nisn: updatedMember.nisn || this.state.users[linkedUserIdx].nisn,
        kelas: updatedMember.kelas,
        email: updatedMember.email || this.state.users[linkedUserIdx].email,
        status: updatedMember.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
        ...( { updatedAt: new Date().toISOString() } as any ),
      };
    }

    this.log('UPDATE_ANGGOTA', 'ANGGOTA', `Memperbarui profil anggota: ${this.state.anggota[idx].nama}`, id);
    this.saveToStorage();
    return this.state.anggota[idx];
  }

  public deleteMember(id: string): void {
    const member = this.state.anggota.find((a) => a.id === id);
    if (!member) throw new Error(`Anggota ID ${id} tidak ditemukan.`);

    // Check active loans
    const hasActiveLoans = this.state.peminjaman.some((p) => p.anggotaId === id && p.status === 'AKTIF');
    if (hasActiveLoans) {
      throw new Error(`Anggota ${member.nama} masih memiliki transaksi peminjaman aktif yang belum dikembalikan!`);
    }

    const nowMs = Date.now();
    this.markRecordDeleted('anggota', this.getMemberTombstoneKeys(member), nowMs);
    this.state.anggota = this.state.anggota.filter((a) => a.id !== id);
    // Remove non-admin linked user account so accounts stay in sync + catat tombstone
    const linkedUsersToDelete = this.state.users.filter(
      (u) => u.anggotaId === id && !['ADMIN', 'PETUGAS', 'PIMPINAN'].includes(u.role)
    );
    linkedUsersToDelete.forEach((u) => {
      this.markRecordDeleted('users', this.getUserTombstoneKeys(u), nowMs);
    });
    this.state.users = this.state.users.filter(
      (u) => !(u.anggotaId === id && !['ADMIN', 'PETUGAS', 'PIMPINAN'].includes(u.role))
    );
    this.log('HAPUS_ANGGOTA', 'ANGGOTA', `Menghapus anggota: ${member.nama}`, id);
    this.saveToStorage();
  }

  public getMemberLoanLimit(jenisAnggota: string): { maxBooks: number; durationDays: number } {
    switch (jenisAnggota) {
      case 'Guru':
        return { maxBooks: 5, durationDays: 14 };
      case 'Tenaga Kependidikan':
        return { maxBooks: 4, durationDays: 10 };
      case 'Siswa':
        return { maxBooks: 3, durationDays: 7 };
      case 'Umum':
      default:
        return { maxBooks: 2, durationDays: 7 };
    }
  }

  // --- SIRKULASI: PEMINJAMAN ---
  public createLoan(
    anggotaId: string,
    barcodes: string[],
    customDurasiHari?: number,
    catatan?: string
  ): Peminjaman {
    if (!this.acquireLock()) {
      throw new Error('Sistem sedang memproses transaksi lain (LockService aktif). Silakan coba 1 detik lagi.');
    }

    try {
      const rawClean = anggotaId.trim();
      const extractedId = rawClean.startsWith('SMASA-KTA|')
        ? rawClean.split('|')[1] || rawClean
        : rawClean;
      const cleanId = extractedId.toLowerCase();
      const cleanIdNoSpace = cleanId.replace(/\s+/g, '');
      const member = this.state.anggota.find(
        (a) =>
          a.id.toLowerCase() === cleanId ||
          a.nomorAnggota.toLowerCase() === cleanId ||
          a.nisNip.toLowerCase() === cleanId ||
          a.nisNip.replace(/\s+/g, '').toLowerCase() === cleanIdNoSpace
      );
      if (!member) throw new Error(`Anggota tidak ditemukan.`);

      if (member.status !== 'AKTIF') {
        throw new Error(`Anggota "${member.nama}" berstatus ${member.status}. Tidak diizinkan melakukan peminjaman.`);
      }

      if (barcodes.length === 0) {
        throw new Error(`Pilih minimal satu buku untuk dipinjam.`);
      }

      // Check max borrow limit adapted for role / jenisAnggota
      const roleLimit = this.getMemberLoanLimit(member.jenisAnggota);
      const currentActiveLoans = this.state.peminjaman
        .filter((p) => p.anggotaId === member.id && p.status === 'AKTIF')
        .reduce((sum, p) => sum + p.items.filter((i) => i.status === 'DIPINJAM').length, 0);

      const maxLimit = roleLimit.maxBooks;
      if (currentActiveLoans + barcodes.length > maxLimit) {
        throw new Error(
          `Batas maksimal pinjam untuk ${member.jenisAnggota} adalah ${maxLimit} buku. Saat ini sedang meminjam ${currentActiveLoans} buku, mencoba menambah ${barcodes.length} buku lagi.`
        );
      }

      // Check unpaid fines
      const unpaidFines = this.state.denda.filter((d) => d.anggotaId === member.id && d.status !== 'LUNAS');
      if (unpaidFines.length > 0) {
        const totalFine = unpaidFines.reduce((sum, d) => sum + d.sisaDenda, 0);
        throw new Error(`Anggota masih memiliki tanggungan denda sebesar Rp${totalFine.toLocaleString('id-ID')}. Selesaikan denda terlebih dahulu.`);
      }

      const durasiHari = customDurasiHari || roleLimit.durationDays || this.state.settings.lamaPeminjamanHari || 7;
      const today = new Date();
      const jatuhTempo = new Date();
      jatuhTempo.setDate(today.getDate() + durasiHari);

      const tglPinjamStr = today.toISOString().split('T')[0];
      const tglJatuhTempoStr = jatuhTempo.toISOString().split('T')[0];

      const items: PeminjamanItem[] = [];

      for (const barcode of barcodes) {
        const exemplar = this.state.eksemplar.find((e) => e.barcode === barcode.trim() || e.id === barcode.trim());
        if (!exemplar) {
          throw new Error(`Eksemplar dengan barcode "${barcode}" tidak ditemukan.`);
        }

        if (exemplar.status !== 'TERSEDIA') {
          throw new Error(`Eksemplar "${exemplar.barcode}" sedang berstatus ${exemplar.status} (tidak dapat dipinjam).`);
        }

        const book = this.state.buku.find((b) => b.id === exemplar.bukuId);
        const judul = book ? book.judul : 'Judul Tidak Diketahui';

        // Update exemplar status
        exemplar.status = 'DIPINJAM';
        exemplar.updatedAt = new Date().toISOString();

        items.push({
          idDetail: `DET-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          eksemplarId: exemplar.id,
          bukuId: exemplar.bukuId,
          judul,
          barcode: exemplar.barcode,
          tanggalPinjam: tglPinjamStr,
          tanggalJatuhTempo: tglJatuhTempoStr,
          status: 'DIPINJAM',
          jumlahPerpanjangan: 0,
          denda: 0,
          catatan: '',
        });
      }

      const pId = this.getNextTransactionId('PJ', this.state.peminjaman);
      const currentUser = this.state.currentUser || this.state.users[0];

      const newLoan: Peminjaman = {
        id: pId,
        nomorPeminjaman: pId,
        anggotaId: member.id,
        namaAnggota: member.nama,
        nomorAnggota: member.nomorAnggota,
        nisNip: member.nisNip,
        kelas: member.kelas,
        tanggalPinjam: tglPinjamStr,
        tanggalJatuhTempo: tglJatuhTempoStr,
        jumlahBuku: items.length,
        status: 'AKTIF',
        petugasId: currentUser.id,
        petugasNama: currentUser.nama,
        catatan: catatan || '',
        items,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      this.state.peminjaman.unshift(newLoan);

      // Otomatis perbarui status reservasi aktif (MENUNGGU / SIAP_DIAMBIL) milik anggota ini untuk buku yang dipinjam menjadi DIPINJAM
      if (Array.isArray(this.state.reservasiBuku)) {
        const borrowedBookIds = new Set(items.map((it) => it.bukuId));
        this.state.reservasiBuku.forEach((rsv) => {
          if (
            (rsv.anggotaId === member.id ||
              rsv.nomorAnggota.toLowerCase() === member.nomorAnggota.toLowerCase() ||
              rsv.nisNip.toLowerCase() === member.nisNip.toLowerCase()) &&
            borrowedBookIds.has(rsv.bukuId) &&
            (rsv.status === 'MENUNGGU' || rsv.status === 'SIAP_DIAMBIL')
          ) {
            const matchedIt = items.find((it) => it.bukuId === rsv.bukuId);
            rsv.status = 'DIPINJAM';
            if (matchedIt) {
              rsv.eksemplarId = matchedIt.eksemplarId;
              rsv.barcode = matchedIt.barcode;
            }
            rsv.updatedAt = new Date().toISOString();
          }
        });
      }

      this.log('PINJAM_BUKU', 'SIRKULASI', `Transaksi peminjaman ${newLoan.nomorPeminjaman} (${items.length} buku) untuk ${member.nama}`, newLoan.id);
      this.saveToStorage();
      this.scheduleSirkulasiGasAutoSync();
      return newLoan;
    } finally {
      this.releaseLock();
    }
  }

  // --- SIRKULASI: PENGEMBALIAN ---
  public returnBook(
    barcode: string,
    kondisiBuku: KondisiBuku = 'BAIK',
    customDendaKerusakan: number = 0,
    catatan?: string
  ): { pengembalian: Pengembalian; dendaCreated?: Denda } {
    if (!this.acquireLock()) {
      throw new Error('Sistem sedang memproses transaksi lain (LockService aktif).');
    }

    try {
      const exemplar = this.state.eksemplar.find((e) => e.barcode === barcode.trim() || e.id === barcode.trim());
      if (!exemplar) throw new Error(`Eksemplar dengan barcode "${barcode}" tidak ditemukan.`);

      // Find active loan containing this exemplar
      let targetLoan: Peminjaman | null = null;
      let targetItem: PeminjamanItem | null = null;

      for (const loan of this.state.peminjaman) {
        if (loan.status === 'AKTIF') {
          const item = loan.items.find((i) => i.eksemplarId === exemplar.id && i.status === 'DIPINJAM');
          if (item) {
            targetLoan = loan;
            targetItem = item;
            break;
          }
        }
      }

      if (!targetLoan || !targetItem) {
        throw new Error(`Tidak ditemukan catatan peminjaman aktif untuk eksemplar "${barcode}". Status buku saat ini: ${exemplar.status}.`);
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const dueDate = new Date(targetItem.tanggalJatuhTempo);
      const returnDate = new Date(todayStr);

      const diffTime = returnDate.getTime() - dueDate.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const keterlambatanHari = diffDays > 0 ? diffDays : 0;

      const tarifPerHari = this.state.settings.tarifDendaPerHari || 1000;
      const dendaTerlambat = keterlambatanHari * tarifPerHari;
      const totalDenda = dendaTerlambat + customDendaKerusakan;

      // Update item
      targetItem.status = 'KEMBALI';
      targetItem.tanggalKembali = todayStr;
      targetItem.denda = totalDenda;

      // Update exemplar
      exemplar.kondisi = kondisiBuku;
      if (kondisiBuku === 'HILANG') {
        exemplar.status = 'HILANG';
      } else if (kondisiBuku === 'RUSAK BERAT') {
        exemplar.status = 'RUSAK';
      } else {
        exemplar.status = 'TERSEDIA';
      }
      exemplar.updatedAt = new Date().toISOString();

      // Check if all items in loan are returned
      const allReturned = targetLoan.items.every((i) => i.status !== 'DIPINJAM');
      if (allReturned) {
        targetLoan.status = 'SELESAI';
      }
      (targetLoan as any).updatedAt = new Date().toISOString();

      const currentUser = this.state.currentUser || this.state.users[0];
      const kbId = this.getNextTransactionId('KB', this.state.pengembalian);

      let dendaCreated: Denda | undefined;
      let statusDenda: 'LUNAS' | 'BELUM LUNAS' | 'TIDAK ADA' = 'TIDAK ADA';

      if (totalDenda > 0) {
        statusDenda = 'BELUM LUNAS';
        const dndId = this.getNextTransactionId('DND', this.state.denda);
        dendaCreated = {
          id: dndId,
          nomorDenda: dndId,
          peminjamanId: targetLoan.id,
          pengembalianId: kbId,
          anggotaId: targetLoan.anggotaId,
          namaAnggota: targetLoan.namaAnggota,
          jenisDenda: customDendaKerusakan > 0 ? (kondisiBuku === 'HILANG' ? 'HILANG' : 'RUSAK') : 'KETERLAMBATAN',
          jumlahHari: keterlambatanHari,
          besarDenda: totalDenda,
          dendaDibayar: 0,
          sisaDenda: totalDenda,
          status: 'BELUM LUNAS',
          tanggalDenda: todayStr,
          petugasId: currentUser.id,
          petugasNama: currentUser.nama,
          keterangan: `Denda ${keterlambatanHari > 0 ? `terlambat ${keterlambatanHari} hari (Rp${dendaTerlambat.toLocaleString('id-ID')})` : ''} ${customDendaKerusakan > 0 ? `kondisi ${kondisiBuku} (Rp${customDendaKerusakan.toLocaleString('id-ID')})` : ''}`.trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        this.state.denda.unshift(dendaCreated);
      }

      const returnRecord: Pengembalian = {
        id: kbId,
        nomorPengembalian: kbId,
        peminjamanId: targetLoan.id,
        eksemplarId: exemplar.id,
        barcode: exemplar.barcode,
        judulBuku: targetItem.judul,
        anggotaId: targetLoan.anggotaId,
        namaAnggota: targetLoan.namaAnggota,
        tanggalKembali: todayStr,
        keterlambatanHari,
        dendaTerlambat,
        dendaKerusakan: customDendaKerusakan,
        totalDenda,
        statusDenda,
        petugasId: currentUser.id,
        petugasNama: currentUser.nama,
        kondisiBuku,
        catatan: catatan || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      this.state.pengembalian.unshift(returnRecord);

      // Cek apakah ada antrean reservasi buku yang sedang MENUNGGU untuk judul buku ini
      if (exemplar.status === 'TERSEDIA' && Array.isArray(this.state.reservasiBuku)) {
        const waitingQueue = this.state.reservasiBuku
          .filter((r) => r.bukuId === exemplar.bukuId && r.status === 'MENUNGGU')
          .sort((a, b) => a.urutanAntrean - b.urutanAntrean || a.createdAt.localeCompare(b.createdAt));

        if (waitingQueue.length > 0) {
          const nextReservation = waitingQueue[0];
          const holdUntil = new Date();
          holdUntil.setDate(holdUntil.getDate() + 3); // Batas ambil 3 hari sejak buku tersedia
          nextReservation.status = 'SIAP_DIAMBIL';
          nextReservation.eksemplarId = exemplar.id;
          nextReservation.barcode = exemplar.barcode;
          nextReservation.estimasiTersedia = todayStr;
          nextReservation.batasAmbil = holdUntil.toISOString().split('T')[0];
          nextReservation.catatanPetugas = `Eksemplar ${exemplar.barcode} telah dikembalikan pada ${todayStr} dan siap diambil oleh pemesan hingga ${nextReservation.batasAmbil}.`;
          nextReservation.updatedAt = new Date().toISOString();

          // Notifikasi suara & alert visual: Buku reservasi kini tersedia untuk dipinjam
          voiceNotifier.notify({
            type: 'info',
            title: 'Buku Reservasi Siap Diambil!',
            message: `Buku "${targetItem.judul}" yang dipesan oleh ${nextReservation.namaAnggota} (${nextReservation.nomorAnggota}) kini telah dikembalikan dan SIAP DIAMBIL di meja sirkulasi hingga ${nextReservation.batasAmbil}.`,
            voiceText: `Perhatian pemustaka: buku reservasi ${targetItem.judul} atas nama ${nextReservation.namaAnggota} kini telah tersedia di perpustakaan dan siap diambil.`,
          });
        }
      }

      this.log('KEMBALIKAN_BUKU', 'SIRKULASI', `Pengembalian buku "${targetItem.judul}" (${exemplar.barcode}) oleh ${targetLoan.namaAnggota}. Denda: Rp${totalDenda.toLocaleString('id-ID')}`, returnRecord.id);
      this.saveToStorage();
      this.scheduleSirkulasiGasAutoSync();

      return { pengembalian: returnRecord, dendaCreated };
    } finally {
      this.releaseLock();
    }
  }

  // --- PERPANJANGAN ---
  public renewLoan(peminjamanId: string, eksemplarId: string, durasiTambahanHari?: number): PeminjamanItem {
    const loan = this.state.peminjaman.find((p) => p.id === peminjamanId);
    if (!loan) throw new Error(`Data transaksi peminjaman ${peminjamanId} tidak ditemukan.`);

    const item = loan.items.find((i) => i.eksemplarId === eksemplarId);
    if (!item) throw new Error(`Eksemplar tidak ditemukan pada transaksi ${peminjamanId}.`);

    if (item.status !== 'DIPINJAM') {
      throw new Error(`Buku ini sudah dikembalikan atau tidak dalam status pinjam.`);
    }

    const maxRenew = this.state.settings.maksimalPerpanjangan || 1;
    if (item.jumlahPerpanjangan >= maxRenew) {
      throw new Error(`Buku ini telah mencapai batas maksimal perpanjangan (${maxRenew}x).`);
    }

    // Check if already overdue
    const today = new Date().toISOString().split('T')[0];
    if (today > item.tanggalJatuhTempo) {
      throw new Error(`Buku yang sudah terlambat tidak dapat diperpanjang. Silakan lakukan pengembalian terlebih dahulu.`);
    }

    const durasi = durasiTambahanHari || this.state.settings.lamaPeminjamanHari || 7;
    const currentDue = new Date(item.tanggalJatuhTempo);
    currentDue.setDate(currentDue.getDate() + durasi);

    item.tanggalJatuhTempo = currentDue.toISOString().split('T')[0];
    item.jumlahPerpanjangan += 1;

    // Update parent loan due date if this item has the latest
    if (item.tanggalJatuhTempo > loan.tanggalJatuhTempo) {
      loan.tanggalJatuhTempo = item.tanggalJatuhTempo;
    }
    (loan as any).updatedAt = new Date().toISOString();

    this.log('PERPANJANG_PINJAMAN', 'SIRKULASI', `Perpanjangan buku "${item.judul}" (${item.barcode}) sampai ${item.tanggalJatuhTempo} (${item.jumlahPerpanjangan}x)`, loan.id);
    this.saveToStorage();
    this.scheduleSirkulasiGasAutoSync();
    return item;
  }

  private assertAdminOrPetugas(): void {
    const role = this.state.currentUser?.role;
    if (role && role !== 'ADMIN' && role !== 'PETUGAS') {
      throw new Error('Akses ditolak: Fitur ini hanya dapat dijalankan oleh akun ADMIN atau PETUGAS perpustakaan.');
    }
  }

  // --- PEMBATALAN PINJAMAN (KHUSUS ADMIN & PETUGAS) ---
  public cancelLoan(peminjamanId: string, alasan?: string): void {
    this.assertAdminOrPetugas();

    const loanIdx = this.state.peminjaman.findIndex((p) => p.id === peminjamanId);
    if (loanIdx === -1) {
      throw new Error(`Transaksi peminjaman ${peminjamanId} tidak ditemukan.`);
    }

    const loan = this.state.peminjaman[loanIdx];

    // Kembalikan status seluruh eksemplar yang masih berstatus DIPINJAM menjadi TERSEDIA
    loan.items.forEach((item) => {
      if (item.status === 'DIPINJAM') {
        const ex = this.state.eksemplar.find(
          (e) => e.id === item.eksemplarId || e.barcode === item.barcode
        );
        if (ex) {
          ex.status = 'TERSEDIA';
          ex.updatedAt = new Date().toISOString();
        }
      }
    });

    // Hapus denda dan pengembalian terkait transaksi yang dibatalkan jika ada + catat tombstone
    const nowMs = Date.now();
    this.state.denda
      .filter((d) => d.peminjamanId === loan.id)
      .forEach((d) => this.markRecordDeleted('denda', d.id, nowMs));
    this.state.pengembalian
      .filter((r) => r.peminjamanId === loan.id)
      .forEach((r) => this.markRecordDeleted('pengembalian', r.id, nowMs));
    this.markRecordDeleted('peminjaman', [loan.id, loan.nomorPeminjaman].filter(Boolean) as string[], nowMs);

    this.state.denda = this.state.denda.filter((d) => d.peminjamanId !== loan.id);
    this.state.pengembalian = this.state.pengembalian.filter((r) => r.peminjamanId !== loan.id);

    // Hapus transaksi peminjaman dari daftar
    this.state.peminjaman.splice(loanIdx, 1);

    this.log(
      'BATALKAN_PINJAMAN',
      'SIRKULASI',
      `Membatalkan transaksi peminjaman ${loan.nomorPeminjaman} atas nama ${loan.namaAnggota} (${loan.items.length} buku dikembalikan ke status TERSEDIA).${
        alasan ? ` Alasan: ${alasan}` : ''
      }`,
      loan.id
    );
    this.saveToStorage();
    this.scheduleSirkulasiGasAutoSync();
  }

  public cancelLoanItem(peminjamanId: string, eksemplarId: string, alasan?: string): Peminjaman | null {
    this.assertAdminOrPetugas();

    const loanIdx = this.state.peminjaman.findIndex((p) => p.id === peminjamanId);
    if (loanIdx === -1) {
      throw new Error(`Transaksi peminjaman ${peminjamanId} tidak ditemukan.`);
    }

    const loan = this.state.peminjaman[loanIdx];
    const itemIdx = loan.items.findIndex((i) => i.eksemplarId === eksemplarId || i.barcode === eksemplarId);
    if (itemIdx === -1) {
      throw new Error(`Buku tidak ditemukan dalam transaksi ${loan.nomorPeminjaman}.`);
    }

    const item = loan.items[itemIdx];
    const ex = this.state.eksemplar.find(
      (e) => e.id === item.eksemplarId || e.barcode === item.barcode
    );
    if (ex && item.status === 'DIPINJAM') {
      ex.status = 'TERSEDIA';
      ex.updatedAt = new Date().toISOString();
    }

    loan.items.splice(itemIdx, 1);
    loan.jumlahBuku = loan.items.length;

    if (loan.items.length === 0) {
      this.markRecordDeleted('peminjaman', [loan.id, loan.nomorPeminjaman].filter(Boolean) as string[]);
      this.state.peminjaman.splice(loanIdx, 1);
      this.log(
        'BATALKAN_PINJAMAN',
        'SIRKULASI',
        `Membatalkan item terakhir "${item.judul}" (${item.barcode}) sehingga transaksi ${loan.nomorPeminjaman} (${loan.namaAnggota}) dihapus.${
          alasan ? ` Alasan: ${alasan}` : ''
        }`,
        loan.id
      );
      this.saveToStorage();
      this.scheduleSirkulasiGasAutoSync();
      return null;
    }

    const allReturned = loan.items.every((i) => i.status !== 'DIPINJAM');
    if (allReturned) {
      loan.status = 'SELESAI';
    }
    (loan as any).updatedAt = new Date().toISOString();

    this.log(
      'BATALKAN_ITEM_PINJAMAN',
      'SIRKULASI',
      `Membatalkan pinjaman buku "${item.judul}" (${item.barcode}) dari transaksi ${loan.nomorPeminjaman} (${loan.namaAnggota}).${
        alasan ? ` Alasan: ${alasan}` : ''
      }`,
      loan.id
    );
    this.saveToStorage();
    this.scheduleSirkulasiGasAutoSync();
    return loan;
  }

  // --- EDIT WAKTU PERPANJANGAN / JATUH TEMPO (KHUSUS ADMIN & PETUGAS) ---
  public updateLoanExtensionTime(params: {
    peminjamanId: string;
    eksemplarId: string;
    tanggalJatuhTempoBaru: string;
    tanggalPinjamBaru?: string;
    jumlahPerpanjanganBaru?: number;
    catatan?: string;
  }): PeminjamanItem {
    this.assertAdminOrPetugas();

    const loan = this.state.peminjaman.find((p) => p.id === params.peminjamanId);
    if (!loan) {
      throw new Error(`Transaksi peminjaman ${params.peminjamanId} tidak ditemukan.`);
    }

    const item = loan.items.find(
      (i) => i.eksemplarId === params.eksemplarId || i.barcode === params.eksemplarId
    );
    if (!item) {
      throw new Error(`Buku tidak ditemukan dalam transaksi ${loan.nomorPeminjaman}.`);
    }

    if (!params.tanggalJatuhTempoBaru) {
      throw new Error('Tanggal jatuh tempo / waktu perpanjangan baru wajib diisi.');
    }

    const oldDue = item.tanggalJatuhTempo;
    item.tanggalJatuhTempo = params.tanggalJatuhTempoBaru;

    if (params.tanggalPinjamBaru) {
      item.tanggalPinjam = params.tanggalPinjamBaru;
    }

    if (typeof params.jumlahPerpanjanganBaru === 'number' && params.jumlahPerpanjanganBaru >= 0) {
      item.jumlahPerpanjangan = params.jumlahPerpanjanganBaru;
    }

    if (params.catatan !== undefined) {
      item.catatan = params.catatan;
    }

    // Sinkronkan tanggal jatuh tempo induk transaksi dengan tanggal terbaru dari item aktif
    const latestDue = loan.items.reduce(
      (max, curr) => (curr.tanggalJatuhTempo > max ? curr.tanggalJatuhTempo : max),
      loan.tanggalPinjam
    );
    loan.tanggalJatuhTempo = latestDue;
    (loan as any).updatedAt = new Date().toISOString();

    this.log(
      'EDIT_WAKTU_PERPANJANGAN',
      'SIRKULASI',
      `Mengubah waktu perpanjangan/jatuh tempo buku "${item.judul}" (${item.barcode}) milik ${loan.namaAnggota} dari ${oldDue} menjadi ${item.tanggalJatuhTempo} (Perpanjangan ke-${item.jumlahPerpanjangan}).`,
      loan.id
    );
    this.saveToStorage();
    this.scheduleSirkulasiGasAutoSync();
    return item;
  }

  // --- LAYANAN MANDIRI (SELF SERVICE) PEMUSTAKA ---
  public selfServiceBorrow(
    anggotaId: string,
    barcodes: string[],
    role: string = 'SISWA'
  ): Peminjaman {
    const limits = this.getMemberLoanLimit(
      role === 'GURU' ? 'Guru' : role === 'TENDIK' ? 'Tenaga Kependidikan' : role === 'TAMU' ? 'Umum' : 'Siswa'
    );
    return this.createLoan(
      anggotaId,
      barcodes,
      limits.durationDays,
      `Peminjaman Mandiri oleh ${role}`
    );
  }

  public selfServiceRenew(
    peminjamanId: string,
    eksemplarId: string,
    role: string = 'SISWA'
  ): PeminjamanItem {
    const limits = this.getMemberLoanLimit(
      role === 'GURU' ? 'Guru' : role === 'TENDIK' ? 'Tenaga Kependidikan' : role === 'TAMU' ? 'Umum' : 'Siswa'
    );
    return this.renewLoan(peminjamanId, eksemplarId, limits.durationDays);
  }

  // --- DENDA & PEMBAYARAN ---
  public payFine(dendaId: string, jumlahBayar: number): Denda {
    const fine = this.state.denda.find((d) => d.id === dendaId);
    if (!fine) throw new Error(`Data denda ${dendaId} tidak ditemukan.`);

    if (fine.status === 'LUNAS') {
      throw new Error(`Denda ini sudah lunas.`);
    }

    if (jumlahBayar <= 0) {
      throw new Error(`Nominal pembayaran harus lebih besar dari 0.`);
    }

    const bayarSekarang = Math.min(jumlahBayar, fine.sisaDenda);
    fine.dendaDibayar += bayarSekarang;
    fine.sisaDenda = fine.besarDenda - fine.dendaDibayar;

    if (fine.sisaDenda <= 0) {
      fine.status = 'LUNAS';
      fine.sisaDenda = 0;
    } else {
      fine.status = 'SEBAGIAN';
    }

    fine.tanggalBayar = new Date().toISOString().split('T')[0];

    const currentUser = this.state.currentUser || this.state.users[0];
    fine.petugasId = currentUser.id;
    fine.petugasNama = currentUser.nama;
    (fine as any).updatedAt = new Date().toISOString();

    this.log('BAYAR_DENDA', 'DENDA', `Pembayaran denda ${fine.nomorDenda} oleh ${fine.namaAnggota} sebesar Rp${bayarSekarang.toLocaleString('id-ID')}. Status: ${fine.status}`, fine.id);
    this.saveToStorage();
    this.scheduleSirkulasiGasAutoSync();
    return fine;
  }

  // --- KUNJUNGAN ---
  public recordVisit(
    nama: string,
    jenisPengunjung: 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum',
    keperluan: string,
    anggotaIdentifier?: string,
    asalInstansi?: string,
    noHp?: string,
    customKelasJabatan?: string,
    jenisKelamin?: 'L' | 'P'
  ): Kunjungan {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const tglStr = `${year}-${month}-${day}`;
    const waktuStr = today.toTimeString().split(' ')[0];

    let memberFound: Anggota | undefined;
    if (anggotaIdentifier) {
      const rawIdentifier = anggotaIdentifier.trim();
      const extractedIdentifier = rawIdentifier.startsWith('SMASA-KTA|')
        ? rawIdentifier.split('|')[1] || rawIdentifier
        : rawIdentifier;
      const cleanIdentifier = extractedIdentifier.toLowerCase();
      const cleanIdentifierNoSpace = cleanIdentifier.replace(/\s+/g, '');
      memberFound = this.state.anggota.find(
        (a) =>
          a.nomorAnggota.toLowerCase() === cleanIdentifier ||
          a.nisNip.toLowerCase() === cleanIdentifier ||
          a.nisNip.replace(/\s+/g, '').toLowerCase() === cleanIdentifierNoSpace ||
          (a.nisn && a.nisn.toLowerCase() === cleanIdentifier) ||
          a.id.toLowerCase() === cleanIdentifier ||
          a.nama.toLowerCase() === cleanIdentifier
      );
    }

    const kjId = this.getNextTransactionId('KJ', this.state.kunjungan);
    const resolvedKelas = customKelasJabatan?.trim() || memberFound?.kelas || asalInstansi || '-';

    const visit: Kunjungan = {
      id: kjId,
      nomorKunjungan: kjId,
      tanggal: tglStr,
      waktuMasuk: waktuStr,
      ...(memberFound?.id ? { anggotaId: memberFound.id } : {}),
      ...(memberFound?.nomorAnggota
        ? { nomorAnggota: memberFound.nomorAnggota }
        : anggotaIdentifier?.trim()
        ? { nomorAnggota: anggotaIdentifier.trim() }
        : {}),
      nama: formatNamaGelarEYD(nama?.trim() ? nama.trim() : memberFound ? memberFound.nama : 'Pengunjung'),
      ...(jenisKelamin || memberFound?.jenisKelamin
        ? { jenisKelamin: jenisKelamin || memberFound?.jenisKelamin }
        : {}),
      kelas: resolvedKelas,
      ...(asalInstansi || memberFound ? { asalInstansi: asalInstansi || 'SMA Negeri 1 Kudus' } : {}),
      ...(noHp || memberFound?.noHp ? { noHp: noHp || memberFound?.noHp } : {}),
      jenisPengunjung: jenisPengunjung || (memberFound ? memberFound.jenisAnggota : 'Siswa'),
      keperluan: keperluan || 'Membaca Buku / Referensi',
      createdAt: today.toISOString(),
    };

    this.state.kunjungan.unshift(visit);
    this.log('PRESENSI_KUNJUNGAN', 'KUNJUNGAN', `Presensi kunjungan perpustakaan: ${visit.nama} (${visit.jenisPengunjung} - ${visit.kelas})`, visit.id);

    // Optional background sync to general Google Apps Script if configured
    if (this.state.settings.googleAppsScriptUrl) {
      try {
        fetch(this.state.settings.googleAppsScriptUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'RECORD_VISIT', ...visit }),
        }).catch(() => {});
      } catch (e) {}
    }

    // Two-way Buku Tamu Apps Script auto-push (server-proxied)
    if (this.state.settings.bukuTamuGasUrl && this.state.settings.bukuTamuGasAutoSync !== false) {
      void this.pushVisitsToBukuTamuGas([visit]).catch(() => {});
    }

    this.saveToStorage();
    return visit;
  }

  public recordVisitsRombelBatch(
    memberIds: string[],
    kelasName: string,
    keperluan: string
  ): Kunjungan[] {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const tglStr = `${year}-${month}-${day}`;
    const waktuStr = today.toTimeString().split(' ')[0];
    const createdVisits: Kunjungan[] = [];

    memberIds.forEach((mId) => {
      const member = this.state.anggota.find((a) => a.id === mId);
      if (!member) return;

      const kjId = this.getNextTransactionId('KJ', this.state.kunjungan);
      const visit: Kunjungan = {
        id: kjId,
        nomorKunjungan: kjId,
        tanggal: tglStr,
        waktuMasuk: waktuStr,
        anggotaId: member.id,
        nomorAnggota: member.nomorAnggota || member.nisNip,
        nama: member.nama,
        jenisKelamin: member.jenisKelamin,
        kelas: member.kelas || kelasName,
        asalInstansi: 'SMA Negeri 1 Kudus',
        ...(member.noHp ? { noHp: member.noHp } : {}),
        jenisPengunjung: member.jenisAnggota || 'Siswa',
        keperluan: keperluan || 'Membaca Buku / Referensi',
        createdAt: today.toISOString(),
      };
      this.state.kunjungan.unshift(visit);
      createdVisits.push(visit);
    });

    if (createdVisits.length > 0) {
      this.log(
        'PRESENSI_KUNJUNGAN',
        'KUNJUNGAN',
        `Presensi Rombel Kelas ${kelasName} berhasil dicatat (${createdVisits.length} siswa) untuk aktivitas: ${keperluan}.`
      );
      if (this.state.settings.bukuTamuGasUrl && this.state.settings.bukuTamuGasAutoSync !== false) {
        void this.pushVisitsToBukuTamuGas(createdVisits).catch(() => {});
      }
      this.saveToStorage();
    }

    return createdVisits;
  }

  public updateVisit(id: string, updateData: Partial<Kunjungan>): Kunjungan {
    const idx = this.state.kunjungan.findIndex((k) => k.id === id);
    if (idx === -1) throw new Error(`Data kunjungan ID ${id} tidak ditemukan.`);
    const nowIso = new Date().toISOString();
    const normalizedUpdate =
      typeof updateData.nama === 'string' && updateData.nama.trim()
        ? { ...updateData, nama: formatNamaGelarEYD(updateData.nama) }
        : updateData;
    this.state.kunjungan[idx] = {
      ...this.state.kunjungan[idx],
      ...normalizedUpdate,
      ...( { updatedAt: nowIso, manualEditedAt: nowIso } as any ),
    };
    this.log('UPDATE_KUNJUNGAN', 'KUNJUNGAN', `Memperbarui rekaman kunjungan: ${this.state.kunjungan[idx].nama}`, id);
    if (this.state.settings.bukuTamuGasUrl && this.state.settings.bukuTamuGasAutoSync !== false) {
      void this.pushVisitsToBukuTamuGas([this.state.kunjungan[idx]]).catch(() => {});
    }
    this.saveToStorage();
    return this.state.kunjungan[idx];
  }

  public deleteVisit(id: string): void {
    const item = this.state.kunjungan.find((k) => k.id === id);
    if (!item) throw new Error(`Data kunjungan ID ${id} tidak ditemukan.`);
    this.markRecordDeleted('kunjungan', [item.id, item.nomorKunjungan].filter(Boolean) as string[]);
    this.state.kunjungan = this.state.kunjungan.filter((k) => k.id !== id);
    this.log('HAPUS_KUNJUNGAN', 'KUNJUNGAN', `Menghapus rekaman kunjungan: ${item.nama}`, id);
    this.saveToStorage();
  }

  public deleteVisitsBatch(ids: string[]): { deleted: number } {
    const countBefore = this.state.kunjungan.length;
    const nowMs = Date.now();
    this.state.kunjungan
      .filter((k) => ids.includes(k.id))
      .forEach((k) => this.markRecordDeleted('kunjungan', [k.id, k.nomorKunjungan].filter(Boolean) as string[], nowMs));
    this.state.kunjungan = this.state.kunjungan.filter((k) => !ids.includes(k.id));
    const deleted = countBefore - this.state.kunjungan.length;
    this.log('BATCH_HAPUS_KUNJUNGAN', 'KUNJUNGAN', `Hapus massal kunjungan: ${deleted} rekaman.`);
    this.saveToStorage();
    return { deleted };
  }

  // --- SINKRONISASI 2 ARAH BUKU TAMU BAWAAN WEB <-> GOOGLE APPS SCRIPT ---
  private lastBukuTamuGasPullAt = 0;

  private getVisitSyncFingerprint(v: Partial<Kunjungan>): string {
    const tgl = String(v.tanggal || '').trim();
    const hhmm = String(v.waktuMasuk || '').trim().slice(0, 5);
    const nama = String(v.nama || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return `${tgl}|${hhmm}|${nama}`;
  }

  public mergeExternalGasVisitsIntoState(incomingVisits: Partial<Kunjungan>[]): {
    added: number;
    updated: number;
    total: number;
  } {
    if (!Array.isArray(incomingVisits) || incomingVisits.length === 0) {
      return { added: 0, updated: 0, total: this.state.kunjungan.length };
    }

    const deletedMap = this.state.deletedRecords?.kunjungan || {};
    const memberIndex = buildVisitMemberIndex(this.state.anggota);
    const list = [...this.state.kunjungan];
    const byId = new Map<string, number>();
    const byFingerprint = new Map<string, number>();

    list.forEach((item, idx) => {
      if (item.id) byId.set(item.id.toLowerCase(), idx);
      if (item.nomorKunjungan) byId.set(item.nomorKunjungan.toLowerCase(), idx);
      byFingerprint.set(this.getVisitSyncFingerprint(item), idx);
    });

    let added = 0;
    let updated = 0;

    for (const raw of incomingVisits) {
      const nama = String(raw.nama || '').trim();
      if (!nama) continue;

      const rawId = String(raw.id || raw.nomorKunjungan || '').trim();
      const rawNo = String(raw.nomorKunjungan || rawId).trim();

      if ((rawId && deletedMap[rawId]) || (rawNo && deletedMap[rawNo])) {
        continue;
      }

      const tanggal = String(raw.tanggal || new Date().toISOString().split('T')[0]).trim();
      const waktuMasuk = String(raw.waktuMasuk || '08:00:00').trim();

      const matchedMember = resolveVisitMemberSafely(memberIndex, {
        anggotaId: raw.anggotaId,
        nomorAnggota: raw.nomorAnggota,
        nama,
      });

      const normalized: Kunjungan = {
        id: rawId || `KJ-GAS-${tanggal.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        nomorKunjungan: rawNo || rawId || `KJ-GAS-${tanggal.replace(/-/g, '')}`,
        tanggal,
        waktuMasuk,
        ...(matchedMember?.id || raw.anggotaId ? { anggotaId: matchedMember?.id || raw.anggotaId } : {}),
        ...(matchedMember?.nomorAnggota || raw.nomorAnggota
          ? { nomorAnggota: matchedMember?.nomorAnggota || raw.nomorAnggota }
          : {}),
        nama: matchedMember?.nama || nama,
        ...(raw.jenisKelamin || matchedMember?.jenisKelamin
          ? { jenisKelamin: raw.jenisKelamin || matchedMember?.jenisKelamin }
          : {}),
        kelas:
          (raw.kelas && raw.kelas !== '-' ? raw.kelas : matchedMember?.kelas || raw.asalInstansi || '-') || '-',
        asalInstansi: raw.asalInstansi || 'SMA Negeri 1 Kudus',
        ...(raw.noHp || matchedMember?.noHp ? { noHp: raw.noHp || matchedMember?.noHp } : {}),
        jenisPengunjung:
          raw.jenisPengunjung === 'Guru' ||
          raw.jenisPengunjung === 'Tenaga Kependidikan' ||
          raw.jenisPengunjung === 'Umum' ||
          raw.jenisPengunjung === 'Siswa'
            ? raw.jenisPengunjung
            : matchedMember?.jenisAnggota || 'Siswa',
        keperluan: String(raw.keperluan || 'Membaca Buku / Referensi').trim(),
        createdAt: raw.createdAt || `${tanggal}T${waktuMasuk}`,
      };

      const idLower = normalized.id.toLowerCase();
      const noLower = normalized.nomorKunjungan.toLowerCase();
      const fp = this.getVisitSyncFingerprint(normalized);

      const existingIdx =
        (byId.has(idLower) ? byId.get(idLower) : undefined) ??
        (byId.has(noLower) ? byId.get(noLower) : undefined) ??
        (byFingerprint.has(fp) ? byFingerprint.get(fp) : undefined);

      if (existingIdx !== undefined) {
        const cur = list[existingIdx];
        const patched = { ...cur };
        let changed = false;
        if ((!patched.kelas || patched.kelas === '-') && normalized.kelas && normalized.kelas !== '-') {
          patched.kelas = normalized.kelas;
          changed = true;
        }
        if (!patched.nomorAnggota && normalized.nomorAnggota) {
          patched.nomorAnggota = normalized.nomorAnggota;
          changed = true;
        }
        if (!patched.jenisKelamin && normalized.jenisKelamin) {
          patched.jenisKelamin = normalized.jenisKelamin;
          changed = true;
        }
        if (!patched.noHp && normalized.noHp) {
          patched.noHp = normalized.noHp;
          changed = true;
        }
        if (changed) {
          list[existingIdx] = patched;
          updated++;
        }
        continue;
      }

      list.push(normalized);
      const newIdx = list.length - 1;
      byId.set(idLower, newIdx);
      byId.set(noLower, newIdx);
      byFingerprint.set(fp, newIdx);
      added++;
    }

    if (added > 0 || updated > 0) {
      list.sort((a, b) => {
        const aKey = `${a.tanggal || ''}T${a.waktuMasuk || '00:00:00'}`;
        const bKey = `${b.tanggal || ''}T${b.waktuMasuk || '00:00:00'}`;
        return bKey.localeCompare(aKey);
      });
      this.state.kunjungan = list;
      this.saveToStorage();
    }

    return { added, updated, total: this.state.kunjungan.length };
  }

  public async pullVisitsFromBukuTamuGas(options?: {
    customUrl?: string;
    force?: boolean;
  }): Promise<{
    ok: boolean;
    count: number;
    added: number;
    updated: number;
    needsPublicAccess?: boolean;
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.bukuTamuGasUrl ?? '').trim();
    if (!targetUrl) {
      return {
        ok: false,
        count: 0,
        added: 0,
        updated: 0,
        message: 'URL Google Apps Script Buku Tamu belum diatur.',
      };
    }

    const now = Date.now();
    if (!options?.force && now - this.lastBukuTamuGasPullAt < 45000) {
      return {
        ok: true,
        count: this.state.kunjungan.length,
        added: 0,
        updated: 0,
        message: 'Data buku tamu sudah tersinkron baru-baru ini.',
      };
    }
    this.lastBukuTamuGasPullAt = now;

    try {
      const resp = await fetch(
        `/api/buku-tamu-gas/pull?url=${encodeURIComponent(targetUrl)}&merge=1`,
        { cache: 'no-store' }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        if (this.state.settings.bukuTamuEmbedDataUrl?.trim()) {
          const embedRes = await this.syncEmbedVisitsToWeb({ force: options?.force });
          if (embedRes.ok) {
            return {
              ok: true,
              count: embedRes.totalEmbedRows,
              added: embedRes.added,
              updated: embedRes.updated,
              syncedAt: embedRes.syncedAt,
              message: embedRes.message,
            };
          }
        }
        return {
          ok: false,
          count: 0,
          added: 0,
          updated: 0,
          needsPublicAccess: Boolean(data?.needsPublicAccess),
          message: data?.error || 'Gagal menarik data Buku Tamu dari Google Apps Script.',
        };
      }

      const incoming = Array.isArray(data.items) ? data.items : [];
      const merged = this.mergeExternalGasVisitsIntoState(incoming);
      if (this.state.settings.bukuTamuEmbedDataUrl?.trim()) {
        const embedRes = await this.syncEmbedVisitsToWeb({ force: options?.force });
        if (embedRes.ok) {
          return {
            ok: true,
            count: Math.max(incoming.length, embedRes.totalEmbedRows),
            added: merged.added + embedRes.added,
            updated: merged.updated + embedRes.updated,
            syncedAt: embedRes.syncedAt || data.syncedAt || new Date().toISOString(),
            message: embedRes.message,
          };
        }
      }
      return {
        ok: true,
        count: incoming.length,
        added: merged.added,
        updated: merged.updated,
        syncedAt: data.syncedAt || new Date().toISOString(),
        message:
          incoming.length > 0
            ? `Berhasil menarik ${incoming.length} data dari Apps Script (${merged.added} data baru digabungkan).`
            : data.message || 'Terhubung ke Apps Script, belum ada data kunjungan.',
      };
    } catch {
      if (this.state.settings.bukuTamuEmbedDataUrl?.trim()) {
        const embedRes = await this.syncEmbedVisitsToWeb({ force: options?.force });
        if (embedRes.ok) {
          return {
            ok: true,
            count: embedRes.totalEmbedRows,
            added: embedRes.added,
            updated: embedRes.updated,
            syncedAt: embedRes.syncedAt,
            message: embedRes.message,
          };
        }
      }
      return {
        ok: false,
        count: 0,
        added: 0,
        updated: 0,
        message: 'Koneksi ke layanan sinkronisasi Buku Tamu gagal.',
      };
    }
  }

  public async pushVisitsToBukuTamuGas(
    visits?: Kunjungan[],
    customUrl?: string
  ): Promise<{
    ok: boolean;
    sentCount: number;
    needsPublicAccess?: boolean;
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (customUrl ?? this.state.settings.bukuTamuGasUrl ?? '').trim();
    if (!targetUrl) {
      return {
        ok: false,
        sentCount: 0,
        message: 'URL Google Apps Script Buku Tamu belum diatur.',
      };
    }

    const listToSend = Array.isArray(visits) ? visits : this.state.kunjungan.slice(0, 500);
    if (listToSend.length === 0) {
      return {
        ok: true,
        sentCount: 0,
        message: 'Belum ada data kunjungan untuk dikirim.',
      };
    }

    try {
      const resp = await fetch('/api/buku-tamu-gas/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          visits: listToSend,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          sentCount: 0,
          needsPublicAccess: Boolean(data?.needsPublicAccess),
          message: data?.error || 'Gagal mengirim data Buku Tamu ke Google Apps Script.',
        };
      }
      return {
        ok: true,
        sentCount: Number(data.sentCount || listToSend.length),
        syncedAt: data.syncedAt || new Date().toISOString(),
        message: data.message || `Berhasil mengirim ${listToSend.length} data kunjungan.`,
      };
    } catch {
      return {
        ok: false,
        sentCount: 0,
        message: 'Koneksi ke layanan kirim Buku Tamu gagal.',
      };
    }
  }

  public async syncBukuTamuGasBidirectional(customUrl?: string): Promise<{
    ok: boolean;
    pulled: number;
    added: number;
    pushed: number;
    needsPublicAccess?: boolean;
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (customUrl ?? this.state.settings.bukuTamuGasUrl ?? '').trim();
    if (!targetUrl) {
      return {
        ok: false,
        pulled: 0,
        added: 0,
        pushed: 0,
        message: 'URL Google Apps Script Buku Tamu belum diatur.',
      };
    }

    try {
      const resp = await fetch('/api/buku-tamu-gas/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          localVisits: this.state.kunjungan.slice(0, 500),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          pulled: 0,
          added: 0,
          pushed: 0,
          needsPublicAccess: Boolean(data?.needsPublicAccess),
          message: data?.error || 'Gagal sinkronisasi 2 arah Buku Tamu.',
        };
      }

      const incoming = Array.isArray(data.items) ? data.items : [];
      const merged = this.mergeExternalGasVisitsIntoState(incoming);
      this.lastBukuTamuGasPullAt = Date.now();

      return {
        ok: true,
        pulled: Number(data.pulledCount ?? incoming.length),
        added: Math.max(Number(data.addedCount || 0), merged.added),
        pushed: Number(data.pushedCount || 0),
        syncedAt: data.syncedAt || new Date().toISOString(),
        message:
          data.message ||
          `Sinkronisasi 2 arah berhasil: ${incoming.length} data ditarik dan ${Number(data.pushedCount || 0)} data dikirim.`,
      };
    } catch {
      if (this.state.settings.bukuTamuEmbedDataUrl?.trim()) {
        const embedRes = await this.syncEmbedVisitsToWeb({ force: true });
        if (embedRes.ok) {
          return {
            ok: true,
            pulled: embedRes.totalEmbedRows,
            added: embedRes.added,
            pushed: 0,
            syncedAt: embedRes.syncedAt,
            message: embedRes.message,
          };
        }
      }
      return {
        ok: false,
        pulled: 0,
        added: 0,
        pushed: 0,
        message: 'Koneksi ke server sinkronisasi 2 arah Buku Tamu gagal.',
      };
    }
  }

  // =========================================================================
  // SINKRONISASI 2 ARAH SIRKULASI <-> GOOGLE APPS SCRIPT (SIPERPUS_GAS_SIRKULASI)
  // =========================================================================
  private sirkulasiGasAutoSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSirkulasiGasPullAt = 0;

  public scheduleSirkulasiGasAutoSync(): void {
    const targetUrl = (this.state.settings.sirkulasiGasUrl ?? '').trim();
    if (!targetUrl || this.state.settings.sirkulasiGasAutoSync === false) return;
    if (this.sirkulasiGasAutoSyncTimer) {
      clearTimeout(this.sirkulasiGasAutoSyncTimer);
    }
    this.sirkulasiGasAutoSyncTimer = setTimeout(() => {
      this.sirkulasiGasAutoSyncTimer = null;
      this.pushToServer()
        .catch(() => false)
        .finally(() => {
          this.pushSirkulasiToGas({ includeMaster: false }).catch(() => {});
        });
    }, 2500);
  }

  public async pingSirkulasiGas(options?: {
    customUrl?: string;
    customToken?: string;
  }): Promise<{
    ok: boolean;
    connected: boolean;
    gasInfo?: Record<string, any>;
    message: string;
    checkedAt?: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.sirkulasiGasUrl ?? '').trim();
    const token = (options?.customToken ?? this.state.settings.sirkulasiGasToken ?? '').trim();
    if (!targetUrl) {
      return {
        ok: false,
        connected: false,
        message: 'URL Google Apps Script Sirkulasi belum diatur.',
      };
    }
    try {
      const qs = new URLSearchParams({ url: targetUrl });
      if (token) qs.set('token', token);
      const resp = await fetch(`/api/sirkulasi-gas/ping?${qs.toString()}`, { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          connected: false,
          message: data?.error || 'Gagal terhubung ke Google Apps Script Sirkulasi.',
        };
      }
      return {
        ok: true,
        connected: true,
        gasInfo: data.gasInfo,
        checkedAt: data.checkedAt || new Date().toISOString(),
        message: data.message || 'Terhubung ke Google Apps Script Sirkulasi.',
      };
    } catch {
      return {
        ok: false,
        connected: false,
        message: 'Koneksi ke endpoint uji GAS Sirkulasi gagal.',
      };
    }
  }

  public async pullSirkulasiFromGas(options?: {
    customUrl?: string;
    customToken?: string;
    force?: boolean;
  }): Promise<{
    ok: boolean;
    gasOnline?: boolean;
    webhookRecommended?: boolean;
    tokenMismatch?: boolean;
    merged?: {
      loansAdded: number;
      loansUpdated: number;
      returnsAdded: number;
      finesAdded: number;
      finesUpdated: number;
      eksemplarReconciled: number;
      changed: boolean;
    };
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.sirkulasiGasUrl ?? '').trim();
    const token = (options?.customToken ?? this.state.settings.sirkulasiGasToken ?? '').trim();
    if (!targetUrl) {
      return { ok: false, message: 'URL Google Apps Script Sirkulasi belum diatur.' };
    }
    const now = Date.now();
    if (!options?.force && now - this.lastSirkulasiGasPullAt < 45000) {
      return { ok: true, message: 'Data sirkulasi baru saja disinkronkan.' };
    }
    this.lastSirkulasiGasPullAt = now;

    try {
      const qs = new URLSearchParams({ url: targetUrl, merge: '1' });
      if (token) qs.set('token', token);
      const resp = await fetch(`/api/sirkulasi-gas/pull?${qs.toString()}`, { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          tokenMismatch: Boolean(data?.tokenMismatch),
          message: data?.error || 'Gagal menarik data Sirkulasi dari Google Apps Script.',
        };
      }
      if (data?.merged?.changed) {
        await this.pullFromServer().catch(() => false);
      }
      return {
        ok: true,
        gasOnline: Boolean(data?.gasOnline ?? true),
        webhookRecommended: Boolean(data?.webhookRecommended),
        merged: data.merged,
        syncedAt: data.syncedAt || new Date().toISOString(),
        message: data.message || 'Sinkronisasi tarik data Sirkulasi selesai.',
      };
    } catch {
      return { ok: false, message: 'Koneksi ke server sinkronisasi Sirkulasi gagal.' };
    }
  }

  public async pushSirkulasiToGas(options?: {
    customUrl?: string;
    customToken?: string;
    includeMaster?: boolean;
  }): Promise<{
    ok: boolean;
    gasOnline?: boolean;
    webhookRecommended?: boolean;
    tokenMismatch?: boolean;
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.sirkulasiGasUrl ?? '').trim();
    const token = (options?.customToken ?? this.state.settings.sirkulasiGasToken ?? '').trim();
    if (!targetUrl) {
      return { ok: false, message: 'URL Google Apps Script Sirkulasi belum diatur.' };
    }
    try {
      await this.pushToServer().catch(() => false);
      const resp = await fetch('/api/sirkulasi-gas/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          token,
          includeMaster: options?.includeMaster !== false,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          tokenMismatch: Boolean(data?.tokenMismatch),
          message: data?.error || 'Gagal mengirim data Sirkulasi ke Google Apps Script.',
        };
      }
      if (data?.merged?.changed) {
        await this.pullFromServer().catch(() => false);
      }
      return {
        ok: true,
        gasOnline: Boolean(data?.gasOnline ?? true),
        webhookRecommended: Boolean(data?.webhookRecommended),
        syncedAt: data.syncedAt || new Date().toISOString(),
        message: data.message || 'Data Sirkulasi berhasil dikirim ke Google Apps Script.',
      };
    } catch {
      return { ok: false, message: 'Koneksi ke server kirim Sirkulasi gagal.' };
    }
  }

  public async syncSirkulasiGasBidirectional(options?: {
    customUrl?: string;
    customToken?: string;
    includeMaster?: boolean;
  }): Promise<{
    ok: boolean;
    gasOnline?: boolean;
    pulledFromGas?: boolean;
    pushedToGas?: boolean;
    webhookRecommended?: boolean;
    tokenMismatch?: boolean;
    gasInfo?: Record<string, any>;
    merged?: {
      loansAdded: number;
      loansUpdated: number;
      returnsAdded: number;
      finesAdded: number;
      finesUpdated: number;
      eksemplarReconciled: number;
      changed: boolean;
    };
    message: string;
    syncedAt?: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.sirkulasiGasUrl ?? '').trim();
    const token = (options?.customToken ?? this.state.settings.sirkulasiGasToken ?? '').trim();
    if (!targetUrl) {
      return { ok: false, message: 'URL Google Apps Script Sirkulasi belum diatur.' };
    }
    try {
      await this.pushToServer().catch(() => false);
      const resp = await fetch('/api/sirkulasi-gas/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          token,
          includeMaster: options?.includeMaster !== false,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          gasOnline: Boolean(data?.gasOnline),
          tokenMismatch: Boolean(data?.tokenMismatch),
          gasInfo: data?.gasInfo,
          message: data?.error || 'Gagal melakukan sinkronisasi 2 arah Sirkulasi.',
        };
      }
      if (data?.merged?.changed) {
        await this.pullFromServer().catch(() => false);
      }
      this.lastSirkulasiGasPullAt = Date.now();
      return {
        ok: true,
        gasOnline: Boolean(data?.gasOnline),
        pulledFromGas: Boolean(data?.pulledFromGas),
        pushedToGas: Boolean(data?.pushedToGas),
        webhookRecommended: Boolean(data?.webhookRecommended),
        gasInfo: data?.gasInfo,
        merged: data?.merged,
        syncedAt: data.syncedAt || new Date().toISOString(),
        message: data.message || 'Sinkronisasi 2 arah Sirkulasi selesai.',
      };
    } catch {
      return { ok: false, message: 'Koneksi ke server sinkronisasi 2 arah Sirkulasi gagal.' };
    }
  }

  /**
   * Synchronize external embedded guestbook spreadsheet records directly into the
   * authoritative server & web database so Dashboard, Laporan, Kunjungan, and Portal Publik
   * always display identical visit counts and history.
   */
  public async syncEmbedVisitsToWeb(options?: {
    customUrl?: string;
    force?: boolean;
  }): Promise<{
    ok: boolean;
    sourceHost?: string;
    totalEmbedRows: number;
    added: number;
    updated: number;
    totalKunjungan: number;
    revision: number;
    syncedAt?: string;
    message: string;
  }> {
    const targetUrl = (options?.customUrl ?? this.state.settings.bukuTamuEmbedDataUrl ?? '').trim();
    if (!targetUrl) {
      return {
        ok: false,
        totalEmbedRows: 0,
        added: 0,
        updated: 0,
        totalKunjungan: this.state.kunjungan.length,
        revision: this.stateRevision,
        message: 'Tautan sumber data sematan (embed) belum diatur.',
      };
    }

    try {
      const resp = await fetch('/api/buku-tamu-embed-visits/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          force: options?.force !== false,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return {
          ok: false,
          totalEmbedRows: 0,
          added: 0,
          updated: 0,
          totalKunjungan: this.state.kunjungan.length,
          revision: this.stateRevision,
          message: data?.message || data?.error || 'Gagal menyinkronkan data kunjungan dari sematan.',
        };
      }

      const serverRev = Number(data.revision || 0);
      const localEmbedCount = this.state.kunjungan.filter((k) => this.isEmbedVisitRecord(k)).length;
      const needsPull =
        options?.force === true ||
        !this.hasAuthoritativeServerEmbedVisits ||
        data.added > 0 ||
        data.updated > 0 ||
        (serverRev > 0 && serverRev > this.stateRevision) ||
        localEmbedCount !== Number(data.totalEmbedRows || 0) ||
        this.state.kunjungan.length !== Number(data.totalKunjungan || 0);
      if (needsPull) {
        await this.pullFromServer(true);
      }

      return {
        ok: true,
        sourceHost: data.sourceHost,
        totalEmbedRows: Number(data.totalEmbedRows || 0),
        added: Number(data.added || 0),
        updated: Number(data.updated || 0),
        totalKunjungan: Number(data.totalKunjungan || this.state.kunjungan.length),
        revision: serverRev || this.stateRevision,
        syncedAt: data.syncedAt || new Date().toISOString(),
        message: data.message || 'Data kunjungan sematan berhasil disinkronkan ke web.',
      };
    } catch {
      return {
        ok: false,
        totalEmbedRows: 0,
        added: 0,
        updated: 0,
        totalKunjungan: this.state.kunjungan.length,
        revision: this.stateRevision,
        message: 'Gagal menghubungi server untuk sinkronisasi kunjungan sematan.',
      };
    }
  }

  /**
   * Immediately persist a live postMessage visit received from an embedded guestbook iframe
   * into the web database so it shows up across all pages right away without duplicates.
   */
  public recordExternalEmbedVisit(visit: {
    nama: string;
    kelas?: string;
    jenisPengunjung?: string;
    nomorAnggota?: string;
    tanggal?: string;
    waktuMasuk?: string;
    keperluan?: string;
  }): void {
    const cleanName = String(visit.nama || '').trim();
    if (!cleanName) return;
    const now = new Date();
    const tanggal = visit.tanggal || now.toISOString().slice(0, 10);
    const waktuMasuk =
      visit.waktuMasuk ||
      now.toTimeString().slice(0, 8);
    const res = this.mergeExternalGasVisitsIntoState([
      {
        nama: cleanName,
        kelas: visit.kelas,
        jenisPengunjung: visit.jenisPengunjung as any,
        nomorAnggota: visit.nomorAnggota,
        tanggal,
        waktuMasuk,
        keperluan: visit.keperluan || 'Membaca Buku / Referensi',
        sumberData: 'embed',
      },
    ]);
    if (res.added > 0) {
      // Tag newly added entry as embed source
      const latest = this.state.kunjungan.find(
        (k) => k.tanggal === tanggal && k.nama.toLowerCase() === cleanName.toLowerCase() && !k.sumberData
      );
      if (latest) {
        latest.sumberData = 'embed';
      }
      this.notifyListeners();
    }
  }

  public importVisits(visits: Omit<Kunjungan, 'id' | 'createdAt'>[]): { success: number } {
    let success = 0;
    visits.forEach((v) => {
      const kjId = this.getNextTransactionId('KJ', this.state.kunjungan);
      this.state.kunjungan.unshift({
        ...v,
        id: kjId,
        nomorKunjungan: kjId,
        createdAt: new Date().toISOString(),
      });
      success++;
    });
    this.log('IMPORT_KUNJUNGAN', 'IMPORT', `Mengimpor ${success} data riwayat kunjungan perpustakaan`);
    this.saveToStorage();
    return { success };
  }

  public clearAllVisits(): void {
    const nowMs = Date.now();
    this.state.kunjungan.forEach((k) => {
      this.markRecordDeleted('kunjungan', [k.id, k.nomorKunjungan].filter(Boolean) as string[], nowMs);
    });
    this.state.kunjungan = [];
    this.log('RESET_KUNJUNGAN', 'KUNJUNGAN', 'Seluruh data presensi kunjungan perpustakaan telah dikosongkan.');
    this.saveToStorage();
  }

  public resetVisitsToFreshSample(): Kunjungan[] {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;

    const d1 = new Date(today);
    d1.setDate(d1.getDate() - 1);
    const y1 = d1.getFullYear();
    const m1 = String(d1.getMonth() + 1).padStart(2, '0');
    const day1 = String(d1.getDate()).padStart(2, '0');
    const yesterdayStr = `${y1}-${m1}-${day1}`;

    const d2 = new Date(today);
    d2.setDate(d2.getDate() - 2);
    const y2 = d2.getFullYear();
    const m2 = String(d2.getMonth() + 1).padStart(2, '0');
    const day2 = String(d2.getDate()).padStart(2, '0');
    const twoDaysAgoStr = `${y2}-${m2}-${day2}`;

    const members = this.state.anggota || [];
    const s1 = members.find((m) => m.jenisAnggota === 'Siswa') || {
      id: 'AGT-000001',
      nama: 'Muhammad Arya Pratama',
      nomorAnggota: 'AGT-000001',
      kelas: 'XII IPS 1',
      jenisAnggota: 'Siswa' as const,
      jenisKelamin: 'L' as const,
    };
    const s2 = members.filter((m) => m.jenisAnggota === 'Siswa')[1] || {
      id: 'AGT-000002',
      nama: 'Aisyah Putri Rahmadani',
      nomorAnggota: 'AGT-000002',
      kelas: 'XI IPS 1',
      jenisAnggota: 'Siswa' as const,
      jenisKelamin: 'P' as const,
    };
    const s3 = members.filter((m) => m.jenisAnggota === 'Siswa')[2] || {
      id: 'AGT-000003',
      nama: 'Bintang Aditya Nugraha',
      nomorAnggota: 'AGT-000003',
      kelas: 'X-A',
      jenisAnggota: 'Siswa' as const,
      jenisKelamin: 'L' as const,
    };
    const s4 = members.filter((m) => m.jenisAnggota === 'Siswa')[3] || {
      id: 'AGT-000004',
      nama: 'Nadia Safitri Az-Zahra',
      nomorAnggota: 'AGT-000004',
      kelas: 'X-B',
      jenisAnggota: 'Siswa' as const,
      jenisKelamin: 'P' as const,
    };
    const s5 = members.filter((m) => m.jenisAnggota === 'Siswa')[4] || {
      id: 'AGT-000005',
      nama: 'Rafi Ahmad Fauzan',
      nomorAnggota: 'AGT-000005',
      kelas: 'XII IPS 1',
      jenisAnggota: 'Siswa' as const,
      jenisKelamin: 'L' as const,
    };

    const g1 = members.find((m) => m.jenisAnggota === 'Guru') || {
      id: 'AGT-000010',
      nama: 'Dra. Hj. Sri Wahyuni, M.Pd.',
      nomorAnggota: 'AGT-000010',
      kelas: 'Guru Bahasa Indonesia',
      jenisAnggota: 'Guru' as const,
      jenisKelamin: 'P' as const,
    };
    const g2 = members.filter((m) => m.jenisAnggota === 'Guru')[1] || {
      id: 'AGT-000011',
      nama: 'Bambang Supriyanto, S.Pd., M.Si.',
      nomorAnggota: 'AGT-000011',
      kelas: 'Guru Matematika',
      jenisAnggota: 'Guru' as const,
      jenisKelamin: 'L' as const,
    };

    const t1 = members.find((m) => m.jenisAnggota === 'Tenaga Kependidikan') || {
      id: 'AGT-000020',
      nama: 'H. Suwarno, S.AP.',
      nomorAnggota: 'AGT-000020',
      kelas: 'Tata Usaha',
      jenisAnggota: 'Tenaga Kependidikan' as const,
      jenisKelamin: 'L' as const,
    };

    const sampleVisits: Kunjungan[] = [
      {
        id: 'KJ-20261018-0001',
        nomorKunjungan: 'KJ-20261018-0001',
        tanggal: todayStr,
        waktuMasuk: '07:15:20',
        anggotaId: s1.id,
        nomorAnggota: s1.nomorAnggota || s1.id,
        nama: s1.nama,
        kelas: s1.kelas || 'XII IPS 1',
        jenisPengunjung: 'Siswa',
        keperluan: 'Membaca Buku / Referensi',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T07:15:20Z`,
      },
      {
        id: 'KJ-20261018-0002',
        nomorKunjungan: 'KJ-20261018-0002',
        tanggal: todayStr,
        waktuMasuk: '08:05:45',
        anggotaId: s2.id,
        nomorAnggota: s2.nomorAnggota || s2.id,
        nama: s2.nama,
        kelas: s2.kelas || 'XI IPS 1',
        jenisPengunjung: 'Siswa',
        keperluan: 'Peminjaman dan pengembalian buku',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T08:05:45Z`,
      },
      {
        id: 'KJ-20261018-0003',
        nomorKunjungan: 'KJ-20261018-0003',
        tanggal: todayStr,
        waktuMasuk: '09:20:10',
        anggotaId: g1.id,
        nomorAnggota: g1.nomorAnggota || g1.id,
        nama: g1.nama,
        kelas: g1.kelas || 'Guru Bahasa Indonesia',
        jenisPengunjung: 'Guru',
        keperluan: 'Konsultasi literatur dan bahan ajar',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T09:20:10Z`,
      },
      {
        id: 'KJ-20261018-0004',
        nomorKunjungan: 'KJ-20261018-0004',
        tanggal: todayStr,
        waktuMasuk: '10:00:15',
        anggotaId: s3.id,
        nomorAnggota: s3.nomorAnggota || s3.id,
        nama: s3.nama,
        kelas: s3.kelas || 'X-A',
        jenisPengunjung: 'Siswa',
        keperluan: 'Mengerjakan tugas kelompok belajar',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T10:00:15Z`,
      },
      {
        id: 'KJ-20261018-0005',
        nomorKunjungan: 'KJ-20261018-0005',
        tanggal: todayStr,
        waktuMasuk: '11:15:00',
        nama: 'Dr. H. Agus Suryanto, M.Pd.',
        kelas: 'Dinas Pendidikan',
        jenisPengunjung: 'Umum',
        keperluan: 'Kunjungan umum / studi banding',
        asalInstansi: 'Dinas Pendidikan Jawa Tengah',
        noHp: '081234567890',
        jenisKelamin: 'L',
        createdAt: `${todayStr}T11:15:00Z`,
      },
      {
        id: 'KJ-20261018-0006',
        nomorKunjungan: 'KJ-20261018-0006',
        tanggal: todayStr,
        waktuMasuk: '11:45:30',
        anggotaId: t1.id,
        nomorAnggota: t1.nomorAnggota || t1.id,
        nama: t1.nama,
        kelas: t1.kelas || 'Tata Usaha',
        jenisPengunjung: 'Tenaga Kependidikan',
        keperluan: 'Membaca surat kabar dan majalah',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T11:45:30Z`,
      },
      {
        id: 'KJ-20261018-0007',
        nomorKunjungan: 'KJ-20261018-0007',
        tanggal: todayStr,
        waktuMasuk: '13:10:00',
        anggotaId: s4.id,
        nomorAnggota: s4.nomorAnggota || s4.id,
        nama: s4.nama,
        kelas: s4.kelas || 'X-B',
        jenisPengunjung: 'Siswa',
        keperluan: 'Riset literatur tugas akhir / KIR',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${todayStr}T13:10:00Z`,
      },
      {
        id: 'KJ-20261017-0001',
        nomorKunjungan: 'KJ-20261017-0001',
        tanggal: yesterdayStr,
        waktuMasuk: '08:30:15',
        anggotaId: s5.id,
        nomorAnggota: s5.nomorAnggota || s5.id,
        nama: s5.nama,
        kelas: s5.kelas || 'XII IPS 1',
        jenisPengunjung: 'Siswa',
        keperluan: 'Riset literatur tugas akhir / KIR',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${yesterdayStr}T08:30:15Z`,
      },
      {
        id: 'KJ-20261017-0002',
        nomorKunjungan: 'KJ-20261017-0002',
        tanggal: yesterdayStr,
        waktuMasuk: '10:15:00',
        anggotaId: g2.id,
        nomorAnggota: g2.nomorAnggota || g2.id,
        nama: g2.nama,
        kelas: g2.kelas || 'Guru Matematika',
        jenisPengunjung: 'Guru',
        keperluan: 'Peminjaman dan pengembalian buku',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${yesterdayStr}T10:15:00Z`,
      },
      {
        id: 'KJ-20261017-0003',
        nomorKunjungan: 'KJ-20261017-0003',
        tanggal: yesterdayStr,
        waktuMasuk: '13:45:20',
        nama: 'Kusuma Wardani, S.Sos.',
        kelas: 'Alumni SMASA',
        jenisPengunjung: 'Umum',
        keperluan: 'Kunjungan umum / studi banding',
        asalInstansi: 'Komunitas Literasi Kudus',
        createdAt: `${yesterdayStr}T13:45:20Z`,
      },
      {
        id: 'KJ-20261016-0001',
        nomorKunjungan: 'KJ-20261016-0001',
        tanggal: twoDaysAgoStr,
        waktuMasuk: '08:45:10',
        anggotaId: s1.id,
        nomorAnggota: s1.nomorAnggota || s1.id,
        nama: s1.nama,
        kelas: s1.kelas || 'XII IPS 1',
        jenisPengunjung: 'Siswa',
        keperluan: 'Membaca buku dan mengerjakan tugas',
        asalInstansi: 'SMA Negeri 1 Kudus',
        createdAt: `${twoDaysAgoStr}T08:45:10Z`,
      },
    ];

    this.state.kunjungan = sampleVisits;
    this.log(
      'RESET_KUNJUNGAN_SAMPLE',
      'KUNJUNGAN',
      `Berhasil memuat ${sampleVisits.length} data contoh presensi kunjungan aktif SMASA.`
    );
    this.saveToStorage();
    return sampleVisits;
  }

  public importPresetBooksPackage(books: any[]): { booksAdded: number; exemplarsAdded: number } {
    let booksAdded = 0;
    let exemplarsAdded = 0;

    books.forEach((item) => {
      // Find or create author
      let author = this.state.pengarang.find((p) => p.nama.toLowerCase() === item.pengarang.toLowerCase());
      if (!author) {
        author = this.savePengarang(item.pengarang, 'Indonesia');
      }

      // Find or create publisher
      let publisher = this.state.penerbit.find((p) => p.nama.toLowerCase() === item.penerbit.toLowerCase());
      if (!publisher) {
        publisher = this.savePenerbit(item.penerbit, 'Indonesia');
      }

      // Check if book already exists by ISBN
      let existingBook = this.state.buku.find((b) => b.isbn.trim() === item.isbn.trim());
      if (!existingBook) {
        existingBook = this.saveBook({
          isbn: item.isbn,
          judul: item.judul,
          subjudul: item.subjudul || '',
          pengarangId: author.id,
          penerbitId: publisher.id,
          tahunTerbit: item.tahunTerbit || 2024,
          edisi: item.edisi || 'Cetakan 1',
          bahasa: item.bahasa || 'Indonesia',
          kategoriId: item.kategoriId || this.state.kategori[0]?.id || 'KAT-01',
          subjekId: item.subjekId || this.state.subjek[0]?.id || 'SBJ-01',
          klasifikasiDdc: item.klasifikasiDdc || '000',
          deskripsiFisik: item.deskripsiFisik || '300 hlm. ; 21 cm',
          jumlahHalaman: item.jumlahHalaman || 300,
          coverUrl: item.coverUrl || '',
          sumber: item.sumber || 'Pengadaan Sekolah',
          harga: item.harga || 75000,
          keterangan: item.keterangan || '',
        });
        booksAdded++;
      }

      // Add exemplars for this book if requested
      const qty = item.defaultExemplarQty || 3;
      if (qty > 0 && existingBook) {
        const rakId = this.state.rak[0]?.id || 'RAK-01';
        this.addExemplarsBatch(
          existingBook.id,
          qty,
          rakId,
          item.tahunTerbit || new Date().getFullYear(),
          item.sumber || 'Pengadaan',
          item.harga || 75000,
          'BAIK'
        );
        exemplarsAdded += qty;
      }
    });

    this.log('IMPORT_PRESET_BUKU', 'IMPORT', `Impor katalog siap pakai: ${booksAdded} judul baru, ${exemplarsAdded} eksemplar ditambahkan.`);
    return { booksAdded, exemplarsAdded };
  }

  // --- SETTINGS (Hanya berubah saat diubah dan disimpan oleh Admin) ---
  private scheduleSettingsPersist(): void {
    if (this.settingsSyncTimer) {
      clearTimeout(this.settingsSyncTimer);
    }
    this.settingsSyncTimer = setTimeout(() => {
      this.settingsSyncTimer = null;
      this.lastAutoSettingsPushMs = Date.now();
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.state.settings),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const json = await res.json().catch(() => null);
          if (json?.revision && Number(json.revision) >= this.stateRevision) {
            this.stateRevision = Number(json.revision);
            this.lastServerEtag = `W/"siperpus-rev-${this.stateRevision}"`;
          }
          this.isServerConnected = true;
          this.lastServerSync = new Date().toISOString();
          this.hasPendingPush = false;
        })
        .catch(() => {});
    }, 500);
  }

  public updateSettingsDraft(newSettings: Partial<Settings>): Settings {
    const now = Date.now();
    this.state.settings = {
      ...DEFAULT_SETTINGS,
      ...this.state.settings,
      ...newSettings,
      _settingsUpdatedAt: now,
    };
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
      }
    } catch {}
    this.saveToStorage(true);
    this.scheduleSettingsPersist();
    return this.state.settings;
  }

  public async updateSettings(
    newSettings: Partial<Settings>,
    options?: { explicitKaryaUpdate?: boolean }
  ): Promise<Settings> {
    if (this.settingsSyncTimer) {
      clearTimeout(this.settingsSyncTimer);
      this.settingsSyncTimer = null;
    }
    const now = Date.now();
    const existingKarya = Array.isArray(this.state.settings?.karyaSiswaGuru)
      ? this.state.settings.karyaSiswaGuru
      : [];
    const incomingKarya = Array.isArray(newSettings.karyaSiswaGuru)
      ? newSettings.karyaSiswaGuru
      : undefined;
    const dr = this.ensureDeletedRecords();
    if (options?.explicitKaryaUpdate && incomingKarya) {
      dr.karya = dr.karya || {};
      const nextIds = new Set(incomingKarya.filter((it) => it && it.id).map((it) => String(it.id)));
      for (const prev of existingKarya) {
        if (prev?.id && !nextIds.has(String(prev.id))) {
          dr.karya[String(prev.id)] = now;
        }
      }
      for (const id of nextIds) {
        if (dr.karya[id]) delete dr.karya[id];
      }
    }
    const safeKarya =
      options?.explicitKaryaUpdate && incomingKarya
        ? incomingKarya
        : incomingKarya
        ? this.mergeKaryaItems(existingKarya, incomingKarya, dr.karya)
        : existingKarya;

    this.state.settings = {
      ...DEFAULT_SETTINGS,
      ...this.state.settings,
      ...newSettings,
      ...(safeKarya.length > 0 || options?.explicitKaryaUpdate
        ? {
            karyaSiswaGuru: safeKarya,
            karyaPublishedCount: safeKarya.filter((k) => k?.status === 'TERBIT').length,
          }
        : {}),
      _settingsUpdatedAt: now,
    };
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
      }
    } catch {}
    this.log('UPDATE_PENGATURAN', 'PENGATURAN', 'Memperbarui profil dan konfigurasi perpustakaan oleh Admin');
    this.saveToStorage(true);
    // Cancel redundant queued full DB & Firestore pushes — updateSettings sends targeted /api/settings + targeted Firestore shards directly
    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
      this.syncTimeout = null;
    }
    if (this.firestoreTimeout) {
      clearTimeout(this.firestoreTimeout);
      this.firestoreTimeout = null;
    }
    this.lastAutoSettingsPushMs = Date.now();
    try {
      const payload = options?.explicitKaryaUpdate
        ? { ...this.state.settings, _explicitKaryaUpdate: true }
        : this.state.settings;
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.revision && Number(json.revision) >= this.stateRevision) {
          this.stateRevision = Number(json.revision);
          this.lastServerEtag = `W/"siperpus-rev-${this.stateRevision}"`;
          this.lastServerPublicEtag = `W/"siperpus-pub-rev-${this.stateRevision}"`;
        }
        this.isServerConnected = true;
        this.lastServerSync = new Date().toISOString();
        this.hasPendingPush = false;
      }
    } catch {}
    const fb = await this.loadFirebaseClient().catch(() => null);
    if (fb?.auth?.currentUser && fb.auth.currentUser.emailVerified && !fb.isFirestoreQuotaExhausted) {
      const targetShards: LibraryShardId[] = options?.explicitKaryaUpdate
        ? ['karya_data', 'settings']
        : ['settings', 'settings_assets', 'portal_content'];
      await this.pushToFirestore(Boolean(options?.explicitKaryaUpdate), targetShards);
    }
    return this.state.settings;
  }

  // --- TWO-WAY SYNCHRONIZATION ENGINE: DRAFT (EDITOR) <-> PUBLIC PORTAL ---
  private buildPortalContentCloudPayload(rawSettings: Record<string, any>): Record<string, any> {
    const keys = [
      'namaPerpustakaan',
      'tagline',
      'webLogoUrl',
      'publikPengumumanRunning',
      'publikTampilkanRunningText',
      'publikHeroBadge',
      'publikTampilkanHeroBadge',
      'publikHeroJudul',
      'publikHeroSubjudul',
      'publikHeroDeskripsi',
      'publikHeroCaption',
      'publikHeroBgUrl',
      'publikHeroBgPosition',
      'publikHeroOverlay',
      'publikHeroShowSearch',
      'publikHeroCtaUtamaLabel',
      'publikHeroCtaKeduaLabel',
      'publikHeroFormat',
      'publikAboutImgUrl',
      'publikAboutEyebrow',
      'publikAboutJudul',
      'publikAboutSubjudul',
      'publikAboutDeskripsi',
      'publikJamLayanan',
      'publikJamLayananDetail',
      'publikSambutan',
      'publikWhatsappHelpdesk',
      'publikTelepon',
      'publikInstagram',
      'portalMenuVisibility',
      'portalHeroCardVisibility',
      'publikIsPublished',
      'publikContentRevision',
      'publikContentUpdatedAt',
      'publikContentUpdatedBy',
      'portalContentEditorUserIds',
    ];
    const out: Record<string, any> = {};
    for (const k of keys) {
      const v = rawSettings[k];
      if (v === undefined) continue;
      // Keep portal_content Firestore shard safely compact under 750KB
      if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 220_000) {
        continue;
      }
      out[k] = v;
    }
    return out;
  }

  public getPortalSyncStatus() {
    return {
      ...this.portalSyncStatus,
      revision: Math.max(
        this.portalSyncStatus.revision,
        Number(this.state.settings?.publikContentRevision || 0)
      ),
      updatedAt:
        this.portalSyncStatus.updatedAt ??
        (Number(this.state.settings?.publikContentUpdatedAt || 0) || null),
      updatedBy:
        this.portalSyncStatus.updatedBy ??
        (this.state.settings?.publikContentUpdatedBy || null),
    };
  }

  public applyIncomingPortalContentPatch(
    patch: Partial<Settings>,
    meta?: {
      revision?: number;
      contentRevision?: number;
      updatedAt?: number;
      updatedBy?: string | null;
    }
  ): void {
    if (!patch || typeof patch !== 'object') return;
    this.isApplyingRemotePortalSync = true;
    try {
      const nextContentRev = Math.max(
        Number(this.state.settings?.publikContentRevision || 0),
        Number(meta?.contentRevision || 0)
      );
      const nextUpdatedAt = Math.max(
        Number(this.state.settings?.publikContentUpdatedAt || 0),
        Number(meta?.updatedAt || Date.now())
      );
      this.state.settings = {
        ...DEFAULT_SETTINGS,
        ...this.state.settings,
        ...patch,
        publikContentRevision: nextContentRev,
        publikContentUpdatedAt: nextUpdatedAt,
        publikContentUpdatedBy: meta?.updatedBy || this.state.settings.publikContentUpdatedBy,
        _settingsUpdatedAt: Math.max(Number(this.state.settings?._settingsUpdatedAt || 0), nextUpdatedAt),
      };
      if (meta?.revision && meta.revision > this.stateRevision) {
        this.stateRevision = meta.revision;
        (this.state as any)._revision = meta.revision;
      }
      try {
        if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
        }
      } catch {}
      this.portalSyncStatus = {
        state: 'synced',
        message: 'Berhasil disinkronkan',
        revision: nextContentRev,
        updatedAt: nextUpdatedAt,
        updatedBy: meta?.updatedBy || this.state.settings.publikContentUpdatedBy || null,
        cloudSynced: Boolean(this.isFirestoreConnected),
      };
      this.notifyListeners();
    } finally {
      this.isApplyingRemotePortalSync = false;
    }
  }

  public async pullPortalContentFromServer(): Promise<boolean> {
    try {
      const uid = this.state.currentUser?.id ? `?userId=${encodeURIComponent(this.state.currentUser.id)}` : '';
      const res = await fetch(`/api/portal-content${uid}`);
      if (!res.ok) return false;
      const json = await res.json();
      if (!json?.success || !json?.content) return false;
      this.applyIncomingPortalContentPatch(json.content, {
        contentRevision: Number(json.revision || 0),
        updatedAt: Number(json.updatedAt || Date.now()),
        updatedBy: json.updatedBy || null,
      });
      return true;
    } catch {
      return false;
    }
  }

  public flushPendingPortalPatchBeacon(): void {
    const queued = this.pendingPortalPatch;
    if (!queued || Object.keys(queued).length === 0) return;
    if (typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    const user = this.state.currentUser;
    if (!user?.id) return;
    try {
      const payload = JSON.stringify({
        patch: queued,
        baseRevision: Number(this.state.settings?.publikContentRevision || 0),
        clientId: this.syncClientId,
        editorUserId: user.id,
        editorName: user.nama || 'Admin',
      });
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/portal-content', blob);
    } catch {}
  }

  public async savePortalContentPatch(
    patch: Partial<Settings>,
    options?: { immediate?: boolean }
  ): Promise<{ success: boolean; message: string; conflictMerged?: boolean }> {
    if (this.isApplyingRemotePortalSync) {
      return { success: true, message: 'Pembaruan jarak jauh diterapkan.' };
    }
    if (!patch || typeof patch !== 'object' || Object.keys(patch).length === 0) {
      return { success: true, message: 'Tidak ada perubahan.' };
    }

    const user = this.state.currentUser;
    const now = Date.now();
    const prevSettings = { ...this.state.settings };

    // 1. Accumulate EVERY edit into pendingPortalPatch so rapid typing/switches NEVER drop earlier fields
    this.pendingPortalPatch = {
      ...this.pendingPortalPatch,
      ...patch,
      ...(patch.publikHeroFormat
        ? {
            publikHeroFormat: {
              ...(this.state.settings?.publikHeroFormat || {}),
              ...(this.pendingPortalPatch.publikHeroFormat || {}),
              ...patch.publikHeroFormat,
            },
          }
        : {}),
      ...(patch.portalMenuVisibility
        ? {
            portalMenuVisibility: {
              ...(this.state.settings?.portalMenuVisibility || {}),
              ...(this.pendingPortalPatch.portalMenuVisibility || {}),
              ...patch.portalMenuVisibility,
            },
          }
        : {}),
      ...(patch.portalHeroCardVisibility
        ? {
            portalHeroCardVisibility: {
              ...(this.state.settings?.portalHeroCardVisibility || {}),
              ...(this.pendingPortalPatch.portalHeroCardVisibility || {}),
              ...patch.portalHeroCardVisibility,
            },
          }
        : {}),
    };

    // 2. Optimistic local update + immediate localStorage persistence (survives refresh / browser close)
    this.state.settings = {
      ...DEFAULT_SETTINGS,
      ...this.state.settings,
      ...patch,
      ...(this.pendingPortalPatch.publikHeroFormat
        ? { publikHeroFormat: this.pendingPortalPatch.publikHeroFormat }
        : {}),
      _settingsUpdatedAt: now,
    };
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
      }
    } catch {}
    if (this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
      this.scheduleIndexedDbSave(this.state, this.stateRevision);
    }
    this.portalSyncStatus = {
      state: 'saving',
      message: 'Sedang menyimpan...',
      revision: Number(this.state.settings?.publikContentRevision || 0),
      updatedAt: now,
      updatedBy: user?.nama || null,
      cloudSynced: false,
    };
    this.notifyListeners();

    const drainCommit = async (): Promise<{ success: boolean; message: string; conflictMerged?: boolean }> => {
      if (this.isPortalCommitInFlight) {
        // Re-schedule immediately after current request finishes so queued edits are never dropped
        if (!this.portalSyncTimer) {
          this.portalSyncTimer = setTimeout(() => {
            this.portalSyncTimer = null;
            void drainCommit();
          }, 120);
        }
        return { success: true, message: 'Menunggu sinkronisasi berikutnya...' };
      }

      const patchToSend: Partial<Settings> = { ...this.pendingPortalPatch };
      if (Object.keys(patchToSend).length === 0) {
        return { success: true, message: 'Berhasil disinkronkan.' };
      }
      this.pendingPortalPatch = {};
      this.isPortalCommitInFlight = true;
      const baseRevision = Number(this.state.settings?.publikContentRevision || 0);

      try {
        const res = await fetch('/api/portal-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patch: patchToSend,
            baseRevision,
            clientId: this.syncClientId,
            editorUserId: user?.id || '',
            editorName: user?.nama || 'Admin',
          }),
        });

        const json = await res.json().catch(() => null);
        if (res.status === 403) {
          this.pendingPortalPatch = {};
          this.state.settings = prevSettings;
          this.portalSyncStatus = {
            state: 'error',
            message: json?.error || 'Tidak memiliki izin mengedit.',
            revision: baseRevision,
            updatedAt: Date.now(),
            updatedBy: null,
            cloudSynced: false,
          };
          this.notifyListeners();
          return { success: false, message: this.portalSyncStatus.message };
        }
        if (!res.ok || !json?.success) {
          // Put unsent patch back so user edits are NEVER lost
          this.pendingPortalPatch = { ...patchToSend, ...this.pendingPortalPatch };
          this.portalSyncStatus = {
            state: 'error',
            message: json?.error || 'Gagal menyimpan ke server.',
            revision: baseRevision,
            updatedAt: Date.now(),
            updatedBy: user?.nama || null,
            cloudSynced: false,
          };
          this.notifyListeners();
          return { success: false, message: this.portalSyncStatus.message };
        }

        const serverRevision = Number(json.revision || this.stateRevision);
        const contentRevision = Number(json.contentRevision || baseRevision + 1);
        const updatedAt = Number(json.updatedAt || Date.now());
        const updatedBy = json.updatedBy || user?.nama || 'Admin';

        // Apply server snapshot FIRST, then re-overlay any newer keystrokes typed while request was in flight!
        this.isApplyingRemotePortalSync = true;
        try {
          this.state.settings = {
            ...DEFAULT_SETTINGS,
            ...this.state.settings,
            ...(json.content || {}),
            ...this.pendingPortalPatch,
            publikContentRevision: contentRevision,
            publikContentUpdatedAt: updatedAt,
            publikContentUpdatedBy: updatedBy,
            _settingsUpdatedAt: Math.max(updatedAt, Number(this.state.settings?._settingsUpdatedAt || 0)),
          };
          if (serverRevision > this.stateRevision) {
            this.stateRevision = serverRevision;
            (this.state as any)._revision = serverRevision;
            this.lastServerEtag = `W/"siperpus-rev-${this.stateRevision}"`;
            this.lastServerPublicEtag = `W/"siperpus-pub-rev-${this.stateRevision}"`;
          }
          try {
            if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
              localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
            }
          } catch {}
        } finally {
          this.isApplyingRemotePortalSync = false;
        }

        // State 2: Tersimpan di server lokal & browser
        this.portalSyncStatus = {
          state: json.conflictMerged ? 'conflict' : 'saved',
          message: json.conflictMerged ? 'Konflik digabung otomatis' : 'Tersimpan',
          revision: contentRevision,
          updatedAt,
          updatedBy,
          cloudSynced: false,
        };
        this.isServerConnected = true;
        this.lastServerSync = new Date().toISOString();
        this.hasPendingPush = false;
        this.notifyListeners();

        // Broadcast instantly to all other open tabs in the same browser
        if (this.syncChannel) {
          try {
            const hasLargeMedia = Object.values(patchToSend).some(
              (v) => typeof v === 'string' && v.length > 60_000
            );
            this.syncChannel.postMessage({
              type: 'PORTAL_CONTENT_UPDATED',
              clientId: this.syncClientId,
              revision: serverRevision,
              contentRevision,
              updatedAt,
              updatedBy,
              hasLargeMedia,
              patch: hasLargeMedia ? undefined : patchToSend,
            });
          } catch {}
        }

        // Targeted Cloud Firestore sync (only writes the tiny portal_content shard!)
        let cloudOk = false;
        const fb = await this.loadFirebaseClient().catch(() => null);
        if (fb?.auth?.currentUser && fb.auth.currentUser.emailVerified && !fb.isFirestoreQuotaExhausted) {
          cloudOk = await this.pushToFirestore(false, ['portal_content']).catch(() => false);
        }

        // State 3: Berhasil disinkronkan
        this.portalSyncStatus = {
          state: json.conflictMerged ? 'conflict' : 'synced',
          message: json.conflictMerged
            ? 'Konflik digabung & disinkronkan'
            : cloudOk
            ? 'Berhasil disinkronkan (Server & Cloud)'
            : 'Berhasil disinkronkan',
          revision: contentRevision,
          updatedAt,
          updatedBy,
          cloudSynced: cloudOk,
        };
        this.notifyListeners();
        return {
          success: true,
          conflictMerged: Boolean(json.conflictMerged),
          message: json.message || 'Berhasil disinkronkan.',
        };
      } catch (err: any) {
        // Re-queue unsent edits so nothing is ever lost on transient network blips
        this.pendingPortalPatch = { ...patchToSend, ...this.pendingPortalPatch };
        this.portalSyncStatus = {
          state: 'error',
          message: err?.message || 'Koneksi terputus · tersimpan di browser.',
          revision: baseRevision,
          updatedAt: Date.now(),
          updatedBy: user?.nama || null,
          cloudSynced: false,
        };
        this.notifyListeners();
        return { success: false, message: this.portalSyncStatus.message };
      } finally {
        this.isPortalCommitInFlight = false;
        if (Object.keys(this.pendingPortalPatch).length > 0 && !this.portalSyncTimer) {
          this.portalSyncTimer = setTimeout(() => {
            this.portalSyncTimer = null;
            void drainCommit();
          }, 100);
        }
      }
    };

    if (this.portalSyncTimer) {
      clearTimeout(this.portalSyncTimer);
      this.portalSyncTimer = null;
    }

    if (options?.immediate) {
      return drainCommit();
    }

    // Fast 150ms debounce so edits feel immediately automatic without spamming requests
    return new Promise((resolve) => {
      this.portalSyncTimer = setTimeout(async () => {
        this.portalSyncTimer = null;
        const result = await drainCommit();
        resolve(result);
      }, 150);
    });
  }

  // --- RUANG BACA VIRTUAL ACCESS & READING STATS ---
  public recordRuangBacaAccess(
    book: { id: string; title: string; category?: string; ddc?: string; image?: string },
    readerName?: string,
    readerRole?: string
  ): void {
    const now = new Date().toISOString();
    const currentStats: Record<string, RuangBacaBookStat> = {
      ...(this.state.settings.ruangBacaReadStats || {}),
    };
    const prev = currentStats[book.id] || {
      bookId: book.id,
      bookTitle: book.title,
      readCount: 0,
      lastReadAt: now,
      ddc: book.ddc,
      category: book.category,
      coverImage: book.image,
    };

    currentStats[book.id] = {
      bookId: book.id,
      bookTitle: book.title || prev.bookTitle,
      readCount: (prev.readCount || 0) + 1,
      lastReadAt: now,
      ddc: book.ddc || prev.ddc,
      category: book.category || prev.category,
      coverImage: book.image || prev.coverImage,
    };

    const newLog: RuangBacaReadLog = {
      id: `READ-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      bookId: book.id,
      bookTitle: book.title,
      category: book.category,
      ddc: book.ddc,
      accessedAt: now,
      readerName: readerName || 'Pemustaka / Siswa',
      readerRole: readerRole || 'UMUM',
    };

    const currentLogs = Array.isArray(this.state.settings.ruangBacaReadLogs)
      ? [newLog, ...this.state.settings.ruangBacaReadLogs.slice(0, 199)]
      : [newLog];

    // If it's a custom book, update its accessCount and lastReadAt
    let updatedCustomBooks = this.state.settings.ruangBacaCustomBooks;
    if (Array.isArray(updatedCustomBooks)) {
      const idx = updatedCustomBooks.findIndex((cb) => cb.id === book.id);
      if (idx !== -1) {
        const item = updatedCustomBooks[idx];
        updatedCustomBooks = [
          ...updatedCustomBooks.slice(0, idx),
          { ...item, accessCount: (item.accessCount || 0) + 1, lastReadAt: now },
          ...updatedCustomBooks.slice(idx + 1),
        ];
      }
    }

    this.state.settings = {
      ...this.state.settings,
      ruangBacaReadStats: currentStats,
      ruangBacaReadLogs: currentLogs,
      ruangBacaCustomBooks: updatedCustomBooks,
      _settingsUpdatedAt: Date.now(),
    };

    this.saveToStorage();
    this.notifyListeners();
    this.pushToServer(false).catch(() => {});
  }

  public resetRuangBacaStats(): void {
    this.state.settings = {
      ...this.state.settings,
      ruangBacaReadStats: {},
      ruangBacaReadLogs: [],
      _settingsUpdatedAt: Date.now(),
    };
    this.saveToStorage();
    this.notifyListeners();
    this.pushToServer(true).catch(() => {});
  }

  // --- USERS ---
  public saveUser(userData: Omit<User, 'id' | 'createdAt'>): User {
    if (this.state.users.some((u) => u.username.toLowerCase() === userData.username.toLowerCase())) {
      throw new Error(`Username "${userData.username}" sudah digunakan.`);
    }

    let linkedAnggotaId = userData.anggotaId;
    // Automatically link or create corresponding Anggota record for SISWA, GURU, TENDIK, TAMU so they can borrow books immediately
    if (['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(userData.role)) {
      const existingMember = this.state.anggota.find(
        (a) =>
          (userData.anggotaId && a.id === userData.anggotaId) ||
          (userData.nisNip && a.nisNip.trim().toLowerCase() === userData.nisNip.trim().toLowerCase()) ||
          a.nama.trim().toLowerCase() === userData.nama.trim().toLowerCase()
      );
      if (existingMember) {
        linkedAnggotaId = existingMember.id;
      } else {
        const jenisAnggota: JenisAnggota =
          userData.role === 'GURU'
            ? 'Guru'
            : userData.role === 'TENDIK'
            ? 'Tenaga Kependidikan'
            : userData.role === 'TAMU'
            ? 'Umum'
            : 'Siswa';
        const newId = this.getNextId('AGT', this.state.anggota.length);
        const now = new Date().toISOString();
        const newMember: Anggota = {
          id: newId,
          nomorAnggota: newId,
          nisNip: userData.nisNip || userData.username,
          nisn: userData.nisn,
          nama: userData.nama,
          jenisAnggota,
          kelas: userData.kelas || (jenisAnggota === 'Guru' ? 'Guru Mapel' : jenisAnggota === 'Tenaga Kependidikan' ? 'Tendik' : 'X MIPA 1'),
          rombel: '1',
          jenisKelamin: 'L',
          tanggalLahir: '2008-01-01',
          alamat: 'Kudus',
          noHp: '-',
          email: userData.email || '',
          foto: '',
          tanggalDaftar: now.split('T')[0],
          masaBerlaku: '2028-06-30',
          status: userData.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
          keterangan: 'Dibuat otomatis dari Manajemen Akun Pengguna',
          createdAt: now,
          updatedAt: now,
        };
        this.state.anggota.push(newMember);
        linkedAnggotaId = newMember.id;
      }
    }

    const newUser: User = {
      ...userData,
      anggotaId: linkedAnggotaId,
      id: this.getNextId('USR', this.state.users.length),
      createdAt: new Date().toISOString(),
    };

    this.state.users.push(newUser);
    this.log('TAMBAH_PENGGUNA', 'PENGGUNA', `Menambahkan pengguna baru: ${newUser.nama} (${newUser.role})`, newUser.id);
    this.saveToStorage();
    return newUser;
  }

  public updateUser(id: string, updateData: Partial<User>): User {
    const idx = this.state.users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error(`Pengguna ID ${id} tidak ditemukan.`);

    const existingUser = this.state.users[idx];
    const nextRole = updateData.role || existingUser.role;
    const nextNisn = (updateData.nisn ?? existingUser.nisn ?? '').replace(/\s+/g, '').trim();
    const nextNip = (updateData.nisNip ?? existingUser.nisNip ?? '').replace(/\s+/g, '').trim();
    let customPasswordChangedAt = existingUser.customPasswordChangedAt;

    if (typeof updateData.password === 'string' && updateData.password.trim()) {
      const nextPass = updateData.password.trim();
      const defaultPass =
        nextRole === 'SISWA'
          ? nextNisn
          : nextRole === 'GURU' || nextRole === 'TENDIK'
          ? nextNip
          : '';
      if (defaultPass && nextPass.replace(/\s+/g, '') === defaultPass) {
        customPasswordChangedAt = undefined;
      } else if (nextPass !== existingUser.password) {
        customPasswordChangedAt = new Date().toISOString();
      }
    }

    this.state.users[idx] = {
      ...existingUser,
      ...updateData,
      customPasswordChangedAt,
      ...( { updatedAt: new Date().toISOString() } as any ),
    };

    const updatedUser = this.state.users[idx];
    // Synchronize back to Anggota record safely (match by role/type & NIP first to avoid Siswa/Staff collisions)
    const cleanUserNip = (updatedUser.nisNip || '').replace(/\s+/g, '').trim().toLowerCase();
    const isSiswaUser = updatedUser.role === 'SISWA';
    const memberIdx = isSiswaUser
      ? this.state.anggota.findIndex(
          (a) =>
            a.jenisAnggota === 'Siswa' &&
            ((updatedUser.anggotaId && a.id === updatedUser.anggotaId) ||
              (cleanUserNip && (a.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanUserNip))
        )
      : this.state.anggota.findIndex(
          (a) =>
            a.jenisAnggota !== 'Siswa' &&
            ((cleanUserNip && (a.nisNip || '').replace(/\s+/g, '').trim().toLowerCase() === cleanUserNip) ||
              (updatedUser.anggotaId && a.id === updatedUser.anggotaId))
        );
    if (memberIdx !== -1) {
      this.state.users[idx].anggotaId = this.state.anggota[memberIdx].id;
      this.state.anggota[memberIdx] = {
        ...this.state.anggota[memberIdx],
        nama: updatedUser.nama,
        nisNip: updatedUser.nisNip || this.state.anggota[memberIdx].nisNip,
        nisn: updatedUser.nisn || this.state.anggota[memberIdx].nisn,
        kelas: updatedUser.kelas || this.state.anggota[memberIdx].kelas,
        email: updatedUser.email || this.state.anggota[memberIdx].email,
        status: updatedUser.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
        updatedAt: new Date().toISOString(),
      };
    }

    if (this.state.currentUser?.id === id) {
      const { password: _omitted, ...safeUser } = this.state.users[idx];
      this.state.currentUser = safeUser as User;
    }

    this.log('UPDATE_PENGGUNA', 'PENGGUNA', `Memperbarui akun pengguna: ${this.state.users[idx].nama}`, id);
    this.saveToStorage();
    return this.state.users[idx];
  }

  public deleteUser(id: string): void {
    const user = this.state.users.find((u) => u.id === id);
    if (!user) throw new Error(`Pengguna ID ${id} tidak ditemukan.`);

    if (this.state.currentUser?.id === id) {
      throw new Error(`Tidak dapat menghapus akun Anda sendiri (${user.nama}) yang sedang aktif digunakan.`);
    }

    const adminCount = this.state.users.filter((u) => u.role === 'ADMIN').length;
    if (user.role === 'ADMIN' && adminCount <= 1) {
      throw new Error('Tidak dapat menghapus administrator terakhir. Sistem membutuhkan minimal 1 akun ADMIN.');
    }

    this.markRecordDeleted('users', this.getUserTombstoneKeys(user));
    this.state.users = this.state.users.filter((u) => u.id !== id);
    this.log('HAPUS_PENGGUNA', 'PENGGUNA', `Menghapus akun pengguna: ${user.nama} (@${user.username})`, id);
    this.saveToStorage();
  }

  public deleteUsersBatch(ids: string[]): { deletedCount: number } {
    let deletedCount = 0;
    const currentUserId = this.state.currentUser?.id;
    const adminCount = this.state.users.filter((u) => u.role === 'ADMIN').length;
    const adminIdsToDelete = ids.filter((id) => this.state.users.find((u) => u.id === id)?.role === 'ADMIN');

    if (adminIdsToDelete.length >= adminCount) {
      throw new Error('Tidak dapat menghapus seluruh akun ADMIN. Sistem memerlukan minimal 1 akun ADMIN aktif.');
    }

    const nowMs = Date.now();
    ids.forEach((id) => {
      if (id === currentUserId) return;
      const user = this.state.users.find((u) => u.id === id);
      if (user) {
        this.markRecordDeleted('users', this.getUserTombstoneKeys(user), nowMs);
        this.state.users = this.state.users.filter((u) => u.id !== id);
        deletedCount++;
      }
    });

    this.log('HAPUS_PENGGUNA_MASAL', 'PENGGUNA', `Menghapus ${deletedCount} akun pengguna secara masal`);
    this.saveToStorage();
    return { deletedCount };
  }

  public importUsersBatch(
    newUsers: Array<Omit<User, 'id' | 'createdAt'>>
  ): { success: number; skipped: number } {
    let success = 0;
    let skipped = 0;

    newUsers.forEach((u) => {
      const uname = (u.username || '').trim().toLowerCase();
      if (!uname || this.state.users.some((existing) => existing.username.toLowerCase() === uname)) {
        skipped++;
        return;
      }

      const nextNum = this.state.users.length + 1;
      const newUser: User = {
        ...u,
        id: `USR-${String(nextNum).padStart(3, '0')}`,
        createdAt: new Date().toISOString(),
      };
      this.state.users.push(newUser);
      success++;
    });

    this.log('IMPORT_PENGGUNA', 'IMPORT', `Mengimpor ${success} akun pengguna (${skipped} dilewati/duplikat)`);
    this.saveToStorage();
    return { success, skipped };
  }

  public syncUsersFromAnggota(): { created: number; updated: number } {
    let created = 0;
    let updated = 0;

    // Deduplicate existing SISWA rows before syncing so stale NIS/NISN duplicates cannot override canonical accounts
    const nonSiswaUsers = this.state.users.filter((u) => u.role !== 'SISWA');
    const existingSiswaUsers = this.state.users.filter((u) => u.role === 'SISWA');
    const siswaByAnggotaId = new Map<string, User>();
    const siswaByNis = new Map<string, User>();
    for (const u of existingSiswaUsers) {
      const aId = (u.anggotaId || '').trim();
      const nisKey = (u.nisNip || u.username || '').replace(/\s+/g, '').trim().toLowerCase();
      if (aId && (!siswaByAnggotaId.has(aId) || u.customPasswordChangedAt)) {
        siswaByAnggotaId.set(aId, u);
      }
      if (nisKey && (!siswaByNis.has(nisKey) || u.customPasswordChangedAt)) {
        siswaByNis.set(nisKey, u);
      }
    }

    const syncedUsers: User[] = [...nonSiswaUsers];
    const seenSiswaNis = new Set<string>();
    const seenSiswaAnggotaIds = new Set<string>();

    this.state.anggota.forEach((m) => {
      const cleanNip = (m.nisNip || '').replace(/\s+/g, '').trim();
      const cleanNis = (m.nisNip || '').replace(/\s+/g, '').trim();
      const cleanNisn = (m.nisn || '').replace(/\s+/g, '').trim();

      if (m.jenisAnggota === 'Siswa') {
        if (!cleanNis) return;
        const nisLower = cleanNis.toLowerCase();
        if (seenSiswaNis.has(nisLower)) return;
        seenSiswaNis.add(nisLower);
        seenSiswaAnggotaIds.add(m.id);

        const existing = siswaByAnggotaId.get(m.id) || siswaByNis.get(nisLower);
        const password =
          existing?.customPasswordChangedAt && existing.password
            ? existing.password
            : cleanNisn || cleanNis;

        if (existing) {
          syncedUsers.push({
            ...existing,
            nama: m.nama,
            role: 'SISWA',
            anggotaId: m.id,
            email: m.email || existing.email,
            nisNip: cleanNis,
            nisn: cleanNisn,
            kelas: m.kelas,
            username: cleanNis,
            password,
            status: m.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
          });
          updated++;
        } else {
          syncedUsers.push({
            id: `USR-${m.id}`,
            username: cleanNis,
            password,
            nama: m.nama,
            role: 'SISWA',
            anggotaId: m.id,
            nisNip: cleanNis,
            nisn: cleanNisn,
            kelas: m.kelas,
            email: m.email || '',
            status: m.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
            createdAt: new Date().toISOString(),
          });
          created++;
        }
        return;
      }

      let role: UserRole = 'TAMU';
      let username = '';
      let password = '';

      if (m.jenisAnggota === 'Guru') {
        role = 'GURU';
        username = cleanNip;
        password = cleanNip; // Guru: User & Password menggunakan NIP
      } else if (m.jenisAnggota === 'Tenaga Kependidikan') {
        role = 'TENDIK';
        username = cleanNip;
        password = cleanNip; // Karyawan/Tendik: User & Password menggunakan NIP
      } else {
        role = 'TAMU';
        username = (m.nomorAnggota || m.id).toLowerCase();
        password = `${username}123`; // Tamu/Umum: Dibuatkan admin
      }

      if (!username) return;

      const existingIndex = syncedUsers.findIndex(
        (u) =>
          u.role !== 'SISWA' &&
          ((u.nisNip && cleanNip && u.nisNip.replace(/\s+/g, '').toLowerCase() === cleanNip.toLowerCase()) ||
            u.username.toLowerCase() === username.toLowerCase() ||
            (u.anggotaId && u.anggotaId === m.id))
      );

      if (existingIndex !== -1) {
        // Preserve elevated staff roles (ADMIN / PETUGAS / PIMPINAN) if mapped to same NIP
        const preservedRole =
          syncedUsers[existingIndex].role === 'ADMIN' ||
          syncedUsers[existingIndex].role === 'PETUGAS' ||
          syncedUsers[existingIndex].role === 'PIMPINAN'
            ? syncedUsers[existingIndex].role
            : role;
        syncedUsers[existingIndex] = {
          ...syncedUsers[existingIndex],
          anggotaId: m.id,
          nama: m.nama,
          role: preservedRole,
          email: m.email || syncedUsers[existingIndex].email,
          nisNip: m.nisNip,
          ...(m.nisn ? { nisn: m.nisn } : {}),
          kelas: m.kelas,
          username: preservedRole === role ? username : syncedUsers[existingIndex].username,
          password: syncedUsers[existingIndex].customPasswordChangedAt
            ? syncedUsers[existingIndex].password
            : password || syncedUsers[existingIndex].password,
          status: m.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
        };
        updated++;
      } else {
        const newId = `USR-${m.id}`;
        syncedUsers.push({
          id: newId,
          username,
          password,
          nama: m.nama,
          role,
          anggotaId: m.id,
          nisNip: m.nisNip,
          kelas: m.kelas,
          email: m.email || '',
          status: m.status === 'AKTIF' ? 'AKTIF' : 'NONAKTIF',
          createdAt: new Date().toISOString(),
        });
        created++;
      }
    });

    // Retain any Google-only student accounts not colliding with canonical NIS
    for (const u of existingSiswaUsers) {
      const aId = (u.anggotaId || '').trim();
      const nisKey = (u.nisNip || u.username || '').replace(/\s+/g, '').trim().toLowerCase();
      if ((aId && seenSiswaAnggotaIds.has(aId)) || (nisKey && seenSiswaNis.has(nisKey))) {
        continue;
      }
      if (u.id.startsWith('USR-GGL-')) {
        syncedUsers.push(u);
      }
    }

    this.state.users = syncedUsers;

    this.log(
      'SINKRON_AKUN_ANGGOTA',
      'PENGGUNA',
      `Sinkronisasi akun otomatis dari data anggota: ${created} dibuat, ${updated} diperbarui (Guru/Karyawan NIP, Siswa NIS/NISN)`
    );
    this.saveToStorage();
    return { created, updated };
  }

  // --- MASTER DATA: Pengarang, Penerbit, Kategori, Subjek, Rak, Kelas ---
  public savePengarang(nama: string, asal?: string, keterangan?: string): Pengarang {
    const cleanNama = nama.trim();
    const existing = this.state.pengarang.find((p) => p.nama.trim().toLowerCase() === cleanNama.toLowerCase());
    if (existing) {
      let changed = false;
      if (asal && asal.trim() && existing.asal !== asal.trim()) {
        existing.asal = asal.trim();
        changed = true;
      }
      if (keterangan && keterangan.trim() && existing.keterangan !== keterangan.trim()) {
        existing.keterangan = keterangan.trim();
        changed = true;
      }
      if (changed) this.saveToStorage();
      return existing;
    }

    const maxNum = this.state.pengarang.reduce((max, p) => {
      const match = p.id.match(/PNG-(\d+)/);
      if (match) {
        const val = parseInt(match[1], 10);
        return val > max ? val : max;
      }
      return max;
    }, 0);
    const id = `PNG-${String(maxNum + 1).padStart(2, '0')}`;
    const item: Pengarang = { id, nama: cleanNama, ...(asal ? { asal: asal.trim() } : {}), ...(keterangan ? { keterangan: keterangan.trim() } : {}) };
    this.state.pengarang.push(item);
    this.saveToStorage();
    return item;
  }

  public savePenerbit(nama: string, kota?: string, keterangan?: string): Penerbit {
    const cleanNama = nama.trim();
    const existing = this.state.penerbit.find((p) => p.nama.trim().toLowerCase() === cleanNama.toLowerCase());
    if (existing) {
      let changed = false;
      if (kota && kota.trim() && existing.kota !== kota.trim()) {
        existing.kota = kota.trim();
        changed = true;
      }
      if (keterangan && keterangan.trim() && existing.keterangan !== keterangan.trim()) {
        existing.keterangan = keterangan.trim();
        changed = true;
      }
      if (changed) this.saveToStorage();
      return existing;
    }

    const maxNum = this.state.penerbit.reduce((max, p) => {
      const match = p.id.match(/PNB-(\d+)/);
      if (match) {
        const val = parseInt(match[1], 10);
        return val > max ? val : max;
      }
      return max;
    }, 0);
    const id = `PNB-${String(maxNum + 1).padStart(2, '0')}`;
    const item: Penerbit = { id, nama: cleanNama, ...(kota ? { kota: kota.trim() } : {}), ...(keterangan ? { keterangan: keterangan.trim() } : {}) };
    this.state.penerbit.push(item);
    this.saveToStorage();
    return item;
  }

  public saveKategori(nama: string, kode: string): Kategori {
    const cleanNama = nama.trim();
    const existing = this.state.kategori.find((k) => k.nama.trim().toLowerCase() === cleanNama.toLowerCase());
    if (existing) return existing;

    const maxNum = this.state.kategori.reduce((max, k) => {
      const match = k.id.match(/KAT-(\d+)/);
      if (match) {
        const val = parseInt(match[1], 10);
        return val > max ? val : max;
      }
      return max;
    }, 0);
    const id = `KAT-${String(maxNum + 1).padStart(2, '0')}`;
    const item: Kategori = { id, nama: cleanNama, kode };
    this.state.kategori.push(item);
    this.saveToStorage();
    return item;
  }

  public saveSubjek(nama: string, kodeDdc: string): Subjek {
    const cleanNama = nama.trim();
    const existing = this.state.subjek.find(
      (s) => s.kodeDdc === kodeDdc || s.nama.trim().toLowerCase() === cleanNama.toLowerCase()
    );
    if (existing) return existing;

    const maxNum = this.state.subjek.reduce((max, s) => {
      const match = s.id.match(/SBJ-(\d+)/);
      if (match) {
        const val = parseInt(match[1], 10);
        return val > max ? val : max;
      }
      return max;
    }, 0);
    const id = `SBJ-${String(maxNum + 1).padStart(2, '0')}`;
    const item: Subjek = { id, nama: cleanNama, kodeDdc };
    this.state.subjek.push(item);
    this.saveToStorage();
    return item;
  }

  public saveRak(namaRak: string, kodeRak: string, lokasi: string, keterangan?: string): Rak {
    const existing = this.state.rak.find((r) => r.kodeRak === kodeRak);
    if (existing) return existing;

    const maxNum = this.state.rak.reduce((max, r) => {
      const match = r.id.match(/RAK-(\d+)/);
      if (match) {
        const val = parseInt(match[1], 10);
        return val > max ? val : max;
      }
      return max;
    }, 0);
    const id = `RAK-${String(maxNum + 1).padStart(2, '0')}`;
    const item: Rak = { id, namaRak, kodeRak, lokasi, keterangan };
    this.state.rak.push(item);
    this.saveToStorage();
    return item;
  }

  public deleteBooksBatch(ids: string[]): { deleted: number; failed: number } {
    let deleted = 0;
    let failed = 0;
    ids.forEach((id) => {
      try {
        this.deleteBook(id);
        deleted++;
      } catch (e) {
        failed++;
      }
    });
    this.log('BATCH_HAPUS_BUKU', 'KOLEKSI', `Hapus massal buku: ${deleted} sukses, ${failed} gagal.`);
    return { deleted, failed };
  }

  public deleteExemplarsBatch(ids: string[]): { deleted: number; failed: number } {
    let deleted = 0;
    let failed = 0;
    ids.forEach((id) => {
      try {
        this.deleteExemplar(id);
        deleted++;
      } catch (e) {
        failed++;
      }
    });
    this.log('BATCH_HAPUS_EKSEMPLAR', 'KOLEKSI', `Hapus massal eksemplar: ${deleted} sukses, ${failed} gagal.`);
    return { deleted, failed };
  }

  public updateExemplarsStatusBatch(ids: string[], status: StatusEksemplar): number {
    let updated = 0;
    ids.forEach((id) => {
      const idx = this.state.eksemplar.findIndex((e) => e.id === id);
      if (idx !== -1) {
        this.state.eksemplar[idx].status = status;
        this.state.eksemplar[idx].updatedAt = new Date().toISOString();
        updated++;
      }
    });
    this.log('BATCH_STATUS_EKSEMPLAR', 'KOLEKSI', `Memperbarui status ${updated} eksemplar menjadi ${status}`);
    this.saveToStorage();
    return updated;
  }

  public deleteMembersBatch(ids: string[]): { deleted: number; failed: number } {
    let deleted = 0;
    let failed = 0;
    ids.forEach((id) => {
      try {
        this.deleteMember(id);
        deleted++;
      } catch (e) {
        failed++;
      }
    });
    this.log('BATCH_HAPUS_ANGGOTA', 'ANGGOTA', `Hapus massal anggota: ${deleted} sukses, ${failed} gagal.`);
    return { deleted, failed };
  }

  public updateMembersStatusBatch(ids: string[], status: StatusAnggota): number {
    let updated = 0;
    ids.forEach((id) => {
      const idx = this.state.anggota.findIndex((a) => a.id === id);
      if (idx !== -1) {
        this.state.anggota[idx].status = status;
        this.state.anggota[idx].updatedAt = new Date().toISOString();
        updated++;
      }
    });
    this.log('BATCH_STATUS_ANGGOTA', 'ANGGOTA', `Memperbarui status ${updated} anggota menjadi ${status}`);
    this.saveToStorage();
    return updated;
  }

  public promoteAcademicYear(
    options: {
      blockWithActiveLoans?: boolean;
      blockWithUnpaidFines?: boolean;
      blockAllLevelsWithObligations?: boolean;
      scope?: 'ALL' | 'X_TO_XI' | 'XI_TO_XII' | 'XII_TO_ALUMNI';
      memberIds?: string[];
      academicYear?: string;
    } = { blockWithActiveLoans: true, blockWithUnpaidFines: true, scope: 'ALL' }
  ): {
    promotedXtoXI: number;
    promotedXItoXII: number;
    graduatedXII: number;
    heldBackLoans: number;
    heldBackFines: number;
  } {
    let promotedXtoXI = 0;
    let promotedXItoXII = 0;
    let graduatedXII = 0;
    let heldBackLoans = 0;
    let heldBackFines = 0;
    const now = new Date().toISOString();
    const scope = options.scope || 'ALL';
    const blockLoans = options.blockWithActiveLoans !== false;
    const blockFines = options.blockWithUnpaidFines !== false;
    const blockAllLevels = options.blockAllLevelsWithObligations === true;
    const allowedIds = options.memberIds ? new Set(options.memberIds) : null;
    const yearLabel = (options.academicYear || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`).trim();

    const activeLoanMembers = new Set<string>();
    this.state.peminjaman.forEach((p) => {
      const hasOpenItem = (p.items || []).some((it) => it.status === 'DIPINJAM' || it.status === 'TERLAMBAT');
      if (hasOpenItem) {
        if (p.anggotaId) activeLoanMembers.add(p.anggotaId);
        if (p.nomorAnggota) activeLoanMembers.add(p.nomorAnggota);
      }
    });

    const unpaidFineMembers = new Set<string>();
    this.state.denda.forEach((d) => {
      if (d.status !== 'LUNAS' && Number(d.sisaDenda || 0) > 0) {
        if (d.anggotaId) unpaidFineMembers.add(d.anggotaId);
      }
    });

    this.state.anggota = this.state.anggota.map((m) => {
      if (m.jenisAnggota !== 'Siswa') return m;
      if (allowedIds && !allowedIds.has(m.id)) return m;
      const rawKelas = (m.kelas || '').trim();
      const upper = rawKelas.toUpperCase();
      if (!rawKelas || upper.startsWith('ALUMNI')) return m;

      const hasLoan = activeLoanMembers.has(m.id) || (!!m.nomorAnggota && activeLoanMembers.has(m.nomorAnggota));
      const hasFine = unpaidFineMembers.has(m.id);

      // Check Kelas XII -> Alumni / Lulus
      if (/^XII\b|^12\b/.test(upper)) {
        if (scope !== 'ALL' && scope !== 'XII_TO_ALUMNI') return m;
        if (hasLoan && blockLoans) {
          heldBackLoans++;
          return m;
        }
        if (hasFine && blockFines) {
          heldBackFines++;
          return m;
        }
        graduatedXII++;
        return {
          ...m,
          kelas: `ALUMNI (${rawKelas})`,
          status: 'NONAKTIF' as StatusAnggota,
          keterangan: `Lulus TA ${yearLabel}`,
          updatedAt: now,
        };
      }

      // Check Kelas XI -> Kelas XII
      if (/^XI\b|^11\b/.test(upper)) {
        if (scope !== 'ALL' && scope !== 'XI_TO_XII') return m;
        if (blockAllLevels && hasLoan && blockLoans) {
          heldBackLoans++;
          return m;
        }
        if (blockAllLevels && hasFine && blockFines) {
          heldBackFines++;
          return m;
        }
        const nextKelas = rawKelas.replace(/^XI\b/i, 'XII').replace(/^11\b/, '12');
        const nextRombel = (m.rombel || '').replace(/^XI\b/i, 'XII').replace(/^11\b/, '12');
        promotedXItoXII++;
        return {
          ...m,
          kelas: nextKelas,
          rombel: nextRombel || m.rombel,
          masaBerlaku: getStudentExpiryByKelas(nextKelas, 'Siswa', nextRombel),
          updatedAt: now,
        };
      }

      // Check Kelas X -> Kelas XI
      if (/^X\b|^10\b/.test(upper)) {
        if (scope !== 'ALL' && scope !== 'X_TO_XI') return m;
        if (blockAllLevels && hasLoan && blockLoans) {
          heldBackLoans++;
          return m;
        }
        if (blockAllLevels && hasFine && blockFines) {
          heldBackFines++;
          return m;
        }
        const nextKelas = rawKelas.replace(/^X\b/i, 'XI').replace(/^10\b/, '11');
        const nextRombel = (m.rombel || '').replace(/^X\b/i, 'XI').replace(/^10\b/, '11');
        promotedXtoXI++;
        return {
          ...m,
          kelas: nextKelas,
          rombel: nextRombel || m.rombel,
          masaBerlaku: getStudentExpiryByKelas(nextKelas, 'Siswa', nextRombel),
          updatedAt: now,
        };
      }

      return m;
    });

    this.log(
      'PROMOSI_TAHUN_AJARAN',
      'ANGGOTA',
      `Promosi Kenaikan Kelas & Kelulusan Massal (TA ${yearLabel}, Scope ${scope}): ${promotedXtoXI} Siswa X->XI, ${promotedXItoXII} Siswa XI->XII, ${graduatedXII} Siswa XII->Alumni (${heldBackLoans} ditahan pinjaman aktif, ${heldBackFines} ditahan denda belum lunas).`
    );
    this.saveToStorage();
    return { promotedXtoXI, promotedXItoXII, graduatedXII, heldBackLoans, heldBackFines };
  }

  public changeUserPassword(userId: string, newPasswordOrOld: string, maybeNewPassword?: string): void {
    const idx = this.state.users.findIndex((u) => u.id === userId);
    if (idx === -1) {
      throw new Error('Data akun pengguna tidak ditemukan.');
    }
    const user = this.state.users[idx];
    let newPass = newPasswordOrOld;
    if (maybeNewPassword !== undefined) {
      // Called with (userId, oldPassword, newPassword)
      const oldPass = newPasswordOrOld;
      newPass = maybeNewPassword;
      if (user.password && user.password !== oldPass) {
        throw new Error('Password saat ini (lama) yang Anda masukkan salah.');
      }
    }
    const clean = (newPass || '').trim();
    if (clean.length < 4) {
      throw new Error('Kata sandi baru minimal harus terdiri dari 4 karakter.');
    }
    this.state.users[idx].password = clean;
    if (this.state.currentUser && this.state.currentUser.id === userId) {
      this.state.currentUser = { ...this.state.users[idx] };
      try {
        if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('siperpus_active_session_user_v1', JSON.stringify(this.state.currentUser));
        }
      } catch {}
    }
    this.log('UBAH_PASSWORD', 'AUTH', `Pengguna ${this.state.users[idx].nama} memperbarui kata sandi akun.`, userId);
    this.saveToStorage();
  }

  // --- IMPORT & RESTORE (UNIFIED BUKU & EKSEMPLAR - O(N) HIGH-PERFORMANCE BATCH) ---
  public importBooksAndExemplars(
    rows: Array<{
      judul: string;
      subjudul?: string;
      isbn?: string;
      pengarang?: string;
      pengarangId?: string;
      penerbit?: string;
      penerbitId?: string;
      klasifikasiDdc?: string;
      kategori?: string;
      kategoriId?: string;
      subjekId?: string;
      tahunTerbit?: number;
      edisi?: string;
      bahasa?: string;
      deskripsiFisik?: string;
      jumlahHalaman?: number;
      coverUrl?: string;
      sumber?: string;
      sumberPengadaan?: string;
      harga?: number;
      keterangan?: string;
      jumlahEksemplar?: number;
      lokasiRak?: string;
      rakId?: string;
      kondisi?: KondisiBuku;
      barcode?: string;
      nomorInduk?: string;
      conflictAction?: 'OVERWRITE_DB' | 'KEEP_DB';
    }>,
    options: { conflictResolution?: 'OVERWRITE_DB' | 'KEEP_DB' } = { conflictResolution: 'OVERWRITE_DB' }
  ): { booksAdded: number; booksMatched: number; exemplarsAdded: number; skipped: number } {
    let booksAdded = 0;
    let booksMatched = 0;
    let exemplarsAdded = 0;
    let skipped = 0;
    const now = new Date().toISOString();
    const defaultResolution = options.conflictResolution || 'OVERWRITE_DB';

    // Pre-build O(1) lookup maps & counters so importing thousands of rows is instantaneous
    const authorById = new Map<string, Pengarang>();
    const authorByName = new Map<string, Pengarang>();
    let maxPngNum = 0;
    this.state.pengarang.forEach((p) => {
      authorById.set(p.id, p);
      authorByName.set(p.nama.trim().toLowerCase(), p);
      const m = p.id.match(/PNG-(\d+)/);
      if (m) maxPngNum = Math.max(maxPngNum, parseInt(m[1], 10));
    });

    const pubById = new Map<string, Penerbit>();
    const pubByName = new Map<string, Penerbit>();
    let maxPnbNum = 0;
    this.state.penerbit.forEach((p) => {
      pubById.set(p.id, p);
      pubByName.set(p.nama.trim().toLowerCase(), p);
      const m = p.id.match(/PNB-(\d+)/);
      if (m) maxPnbNum = Math.max(maxPnbNum, parseInt(m[1], 10));
    });

    const rakByKey = new Map<string, Rak>();
    let maxRakNum = 0;
    this.state.rak.forEach((rk) => {
      rakByKey.set(rk.id.toLowerCase(), rk);
      rakByKey.set(rk.kodeRak.toLowerCase(), rk);
      rakByKey.set(rk.namaRak.trim().toLowerCase(), rk);
      const m = rk.id.match(/RAK-(\d+)/);
      if (m) maxRakNum = Math.max(maxRakNum, parseInt(m[1], 10));
    });

    const bookByIsbn = new Map<string, Buku>();
    const bookByTitle = new Map<string, Buku>();
    let maxBookNum = this.state.buku.length;
    this.state.buku.forEach((b) => {
      if (b.isbn) bookByIsbn.set(b.isbn.trim().toLowerCase(), b);
      bookByTitle.set(b.judul.trim().toLowerCase(), b);
      const m = b.id.match(/BK-(\d+)/);
      if (m) maxBookNum = Math.max(maxBookNum, parseInt(m[1], 10));
    });

    const existingBarcodes = new Set<string>();
    let maxExpNum = this.state.eksemplar.length;
    this.state.eksemplar.forEach((e) => {
      if (e.barcode) existingBarcodes.add(e.barcode.trim().toLowerCase());
      const m = e.id.match(/EXP-(\d+)/);
      if (m) maxExpNum = Math.max(maxExpNum, parseInt(m[1], 10));
    });

    for (const r of rows) {
      const cleanJudul = String(r.judul || '').trim();
      if (!cleanJudul) {
        skipped++;
        continue;
      }

      const cleanIsbn = String(r.isbn || '').trim();

      // 1. Resolve Pengarang in-memory (no saveToStorage inside loop!)
      let pengarangId = r.pengarangId || '';
      if (!pengarangId || !authorById.has(pengarangId)) {
        const authorName = String(r.pengarang || r.pengarangId || 'Penulis SMASA').trim();
        let author = authorByName.get(authorName.toLowerCase());
        if (!author) {
          maxPngNum++;
          author = {
            id: `PNG-${String(maxPngNum).padStart(2, '0')}`,
            nama: authorName,
            asal: 'Indonesia',
          };
          this.state.pengarang.push(author);
          authorById.set(author.id, author);
          authorByName.set(authorName.toLowerCase(), author);
        }
        pengarangId = author.id;
      }

      // 2. Resolve Penerbit in-memory
      let penerbitId = r.penerbitId || '';
      if (!penerbitId || !pubById.has(penerbitId)) {
        const pubName = String(r.penerbit || r.penerbitId || 'Penerbit SMASA').trim();
        let pub = pubByName.get(pubName.toLowerCase());
        if (!pub) {
          maxPnbNum++;
          pub = {
            id: `PNB-${String(maxPnbNum).padStart(2, '0')}`,
            nama: pubName,
            kota: 'Indonesia',
          };
          this.state.penerbit.push(pub);
          pubById.set(pub.id, pub);
          pubByName.set(pubName.toLowerCase(), pub);
        }
        penerbitId = pub.id;
      }

      // 3. Resolve Kategori
      let kategoriId = r.kategoriId || '';
      if (!kategoriId || !this.state.kategori.some((k) => k.id === kategoriId)) {
        const katName = String(r.kategori || r.kategoriId || '').trim().toLowerCase();
        const foundKat = this.state.kategori.find(
          (k) =>
            k.nama.toLowerCase() === katName ||
            k.kode.toLowerCase() === katName ||
            (katName && k.nama.toLowerCase().includes(katName))
        );
        kategoriId = foundKat ? foundKat.id : this.state.kategori[0]?.id || 'KAT-01';
      }

      // 4. Resolve Rak in-memory
      let rakId = '';
      const rakInput = String(r.lokasiRak || r.rakId || '').trim();
      if (rakInput) {
        let foundRak = rakByKey.get(rakInput.toLowerCase());
        if (!foundRak) {
          maxRakNum++;
          foundRak = {
            id: `RAK-${String(maxRakNum).padStart(2, '0')}`,
            kodeRak: `R-${String(maxRakNum).padStart(2, '0')}`,
            namaRak: rakInput,
            lokasi: 'Ruang Koleksi Perpustakaan SMASA',
          };
          this.state.rak.push(foundRak);
          rakByKey.set(foundRak.id.toLowerCase(), foundRak);
          rakByKey.set(foundRak.kodeRak.toLowerCase(), foundRak);
          rakByKey.set(rakInput.toLowerCase(), foundRak);
        }
        rakId = foundRak.id;
      }
      if (!rakId) {
        rakId = this.state.rak[0]?.id || 'RAK-01';
      }

      // 5. Find existing book by ISBN or exact Judul, or create new Book
      let targetBook =
        (cleanIsbn ? bookByIsbn.get(cleanIsbn.toLowerCase()) : undefined) ||
        bookByTitle.get(cleanJudul.toLowerCase());

      if (!targetBook) {
        maxBookNum++;
        const newBookId = `BK-${String(maxBookNum).padStart(6, '0')}`;
        targetBook = {
          id: newBookId,
          isbn: cleanIsbn || `SMASA-${newBookId}`,
          judul: cleanJudul,
          subjudul: r.subjudul || '',
          pengarangId,
          penerbitId,
          tahunTerbit: Number(r.tahunTerbit) || new Date().getFullYear(),
          edisi: r.edisi || 'Cetakan 1',
          bahasa: r.bahasa || 'Indonesia',
          kategoriId,
          subjekId: r.subjekId || this.state.subjek[0]?.id || 'SBJ-01',
          klasifikasiDdc: String(r.klasifikasiDdc || '000').trim(),
          deskripsiFisik: r.deskripsiFisik || '250 hlm. ; 21 cm',
          jumlahHalaman: Number(r.jumlahHalaman) || 250,
          coverUrl:
            r.coverUrl && r.coverUrl.trim()
              ? formatDriveCoverUrl(r.coverUrl.trim())
              : getCuratedNonDriveCover(cleanJudul, cleanIsbn) || '',
          sumber: r.sumber || r.sumberPengadaan || 'Dana BOS',
          harga: Number(r.harga) || 65000,
          keterangan: r.keterangan || (rakInput ? `Lokasi Rak: ${rakInput}` : ''),
          status: 'TERSEDIA',
          createdAt: now,
          updatedAt: now,
        };
        this.state.buku.push(targetBook);
        if (cleanIsbn) bookByIsbn.set(cleanIsbn.toLowerCase(), targetBook);
        bookByTitle.set(cleanJudul.toLowerCase(), targetBook);
        booksAdded++;
      } else {
        const rowResolution = r.conflictAction || defaultResolution;
        if (rowResolution === 'OVERWRITE_DB') {
          targetBook.judul = cleanJudul || targetBook.judul;
          if (cleanIsbn) targetBook.isbn = cleanIsbn;
          if (pengarangId) targetBook.pengarangId = pengarangId;
          if (penerbitId) targetBook.penerbitId = penerbitId;
          if (r.tahunTerbit) targetBook.tahunTerbit = Number(r.tahunTerbit);
          if (r.harga) targetBook.harga = Number(r.harga);
          if (r.klasifikasiDdc) targetBook.klasifikasiDdc = String(r.klasifikasiDdc).trim();
          if (r.subjudul) targetBook.subjudul = r.subjudul;
          if (r.coverUrl && r.coverUrl.trim()) {
            targetBook.coverUrl = formatDriveCoverUrl(r.coverUrl.trim());
          }
          targetBook.updatedAt = now;
        } else {
          // KEEP_DB: Only fill empty fields in existing DB book
          if (!targetBook.coverUrl && r.coverUrl && r.coverUrl.trim()) {
            targetBook.coverUrl = formatDriveCoverUrl(r.coverUrl.trim());
          }
          if (r.subjudul && !targetBook.subjudul) {
            targetBook.subjudul = r.subjudul;
          }
          if (r.klasifikasiDdc && (!targetBook.klasifikasiDdc || targetBook.klasifikasiDdc === '000')) {
            targetBook.klasifikasiDdc = String(r.klasifikasiDdc).trim();
          }
        }
        booksMatched++;
      }

      // 6. Create Exemplars for this Book (capped at 50 per row to prevent accidental memory explosion)
      const rawQty = Number(r.jumlahEksemplar ?? 1);
      const qty = Math.min(Math.max(0, isNaN(rawQty) ? 1 : rawQty), 50);
      const tahunPengadaan = Number(r.tahunTerbit) || new Date().getFullYear();
      const sumberPengadaan = r.sumberPengadaan || r.sumber || targetBook.sumber || 'Dana BOS';
      const hargaEks = Number(r.harga) || targetBook.harga || 65000;
      const kondisiEks: KondisiBuku = r.kondisi || 'BAIK';

      for (let i = 1; i <= qty; i++) {
        const customBc = i === 1 && (r.barcode || r.nomorInduk) ? String(r.barcode || r.nomorInduk).trim() : '';
        if (customBc && existingBarcodes.has(customBc.toLowerCase())) {
          continue;
        }
        maxExpNum++;
        const expId =
          customBc && customBc.startsWith('EXP-')
            ? customBc
            : `EXP-${String(maxExpNum).padStart(6, '0')}`;
        const finalBarcode = customBc || expId;
        existingBarcodes.add(finalBarcode.toLowerCase());

        // Nomor Inventaris (nomorInduk) dibuat sama persis dengan Kode Eksemplar / Barcode
        const finalInduk = finalBarcode;

        this.state.eksemplar.push({
          id: expId,
          bukuId: targetBook.id,
          nomorInduk: finalInduk,
          barcode: finalBarcode,
          rakId,
          tahunPengadaan,
          sumberPengadaan,
          harga: hargaEks,
          kondisi: kondisiEks,
          status: 'TERSEDIA',
          keterangan: `Eksemplar ke-${i}`,
          createdAt: now,
          updatedAt: now,
        });
        exemplarsAdded++;
      }
    }

    // Single atomic log + storage save after the entire batch finishes
    this.log(
      'IMPORT_BUKU_DAN_EKSEMPLAR',
      'IMPORT',
      `Upload gabungan Buku & Eksemplar: +${booksAdded} judul baru (${booksMatched} judul diperbarui), +${exemplarsAdded} eksemplar fisik ditambahkan.`
    );
    return { booksAdded, booksMatched, exemplarsAdded, skipped };
  }

  public importBooks(
    books: Array<Omit<Buku, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { jumlahEksemplar?: number; lokasiRak?: string; rakId?: string; barcode?: string; nomorInduk?: string; kondisi?: KondisiBuku }>
  ): { success: number; exemplarsAdded: number; skipped: number } {
    const res = this.importBooksAndExemplars(books);
    return {
      success: res.booksAdded + res.booksMatched,
      exemplarsAdded: res.exemplarsAdded,
      skipped: res.skipped,
    };
  }

  public batchUpdateMemberPhotosByNameAndNis(
    rows: Array<{
      nama?: string;
      nisNip?: string;
      nomorAnggota?: string;
      kelas?: string;
      foto: string;
    }>
  ): {
    matchedCount: number;
    unmatchedCount: number;
    matchedDetails: Array<{ id: string; nama: string; kelas: string; nisNip: string; foto: string }>;
    unmatchedNames: string[];
  } {
    const normalizeName = (s: string) =>
      String(s || '')
        .toUpperCase()
        .replace(/\.(JPG|JPEG|PNG|WEBP|GIF|BMP|HEIC)$/i, '')
        .replace(/^\d+[\s._-]*/, '')
        .replace(/[`'’‘"]/g, '')
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const byNis = new Map<string, Anggota>();
    const byNoAgt = new Map<string, Anggota>();
    const byExactNormName = new Map<string, Anggota[]>();

    this.state.anggota.forEach((a) => {
      if (a.nisNip) byNis.set(a.nisNip.trim().toLowerCase(), a);
      if (a.nomorAnggota) byNoAgt.set(a.nomorAnggota.trim().toLowerCase(), a);
      const nn = normalizeName(a.nama);
      if (nn) {
        const list = byExactNormName.get(nn) || [];
        list.push(a);
        byExactNormName.set(nn, list);
      }
    });

    let matchedCount = 0;
    let unmatchedCount = 0;
    const matchedDetails: Array<{ id: string; nama: string; kelas: string; nisNip: string; foto: string }> = [];
    const unmatchedNames: string[] = [];
    const now = new Date().toISOString();

    const assignedPhotoToMemberId = new Map<string, string>();
    this.state.anggota.forEach((a) => {
      const pk = this.extractMemberPhotoKey(a.foto);
      if (pk && !assignedPhotoToMemberId.has(pk)) {
        assignedPhotoToMemberId.set(pk, a.id);
      }
    });

    for (const row of rows) {
      const rawFoto = String(row.foto || '').trim();
      if (!rawFoto) continue;
      const formattedFoto = formatDriveCoverUrl(rawFoto);
      const photoKey = this.extractMemberPhotoKey(formattedFoto);

      const cleanNis = String(row.nisNip || '').trim().toLowerCase();
      const cleanNoAgt = String(row.nomorAnggota || '').trim().toLowerCase();
      const rawName = String(row.nama || '').trim();
      const normRowName = normalizeName(rawName);
      const cleanKelas = String(row.kelas || '').trim().toUpperCase();

      let target: Anggota | undefined =
        (cleanNis ? byNis.get(cleanNis) : undefined) ||
        (cleanNoAgt ? byNoAgt.get(cleanNoAgt) : undefined);

      if (!target && normRowName) {
        const exactCandidates = byExactNormName.get(normRowName);
        if (exactCandidates && exactCandidates.length === 1) {
          target = exactCandidates[0];
        } else if (exactCandidates && exactCandidates.length > 1) {
          target =
            exactCandidates.find((c) => cleanKelas && (c.kelas || '').toUpperCase() === cleanKelas) ||
            exactCandidates[0];
        }
      }

      // Fuzzy fallback if still not found by exact normalized name
      if (!target && normRowName && normRowName.length >= 4) {
        const rowTokens = normRowName.split(' ').filter((t) => t.length >= 2);
        let bestCandidate: Anggota | undefined;
        let bestScore = 0;

        for (const a of this.state.anggota) {
          const candNorm = normalizeName(a.nama);
          if (!candNorm) continue;
          if (candNorm === normRowName || candNorm.includes(normRowName) || normRowName.includes(candNorm)) {
            const kelasBonus = cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.2 : 0;
            const score = 0.9 + kelasBonus;
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = a;
            }
            continue;
          }
          const candTokens = candNorm.split(' ').filter((t) => t.length >= 2);
          if (rowTokens.length > 0 && candTokens.length > 0) {
            const matchedTokens = rowTokens.filter((rt) => candTokens.includes(rt)).length;
            const ratio = matchedTokens / Math.max(rowTokens.length, candTokens.length);
            const firstMatch = rowTokens[0] === candTokens[0];
            if (ratio >= 0.75 || (firstMatch && matchedTokens >= 2 && ratio >= 0.6)) {
              const kelasBonus = cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.15 : 0;
              const score = ratio + kelasBonus;
              if (score > bestScore) {
                bestScore = score;
                bestCandidate = a;
              }
            }
          }
        }
        if (bestCandidate && bestScore >= 0.75) {
          target = bestCandidate;
        }
      }

      // Never assign a photo that already belongs to a different member
      if (target && photoKey) {
        const existingOwnerId = assignedPhotoToMemberId.get(photoKey);
        if (existingOwnerId && existingOwnerId !== target.id) {
          target = undefined;
        }
      }

      if (target) {
        target.foto = formattedFoto;
        target.updatedAt = now;
        if (photoKey) assignedPhotoToMemberId.set(photoKey, target.id);
        matchedCount++;
        matchedDetails.push({
          id: target.id,
          nama: target.nama,
          kelas: target.kelas || '-',
          nisNip: target.nisNip || '-',
          foto: formattedFoto,
        });
      } else {
        unmatchedCount++;
        if (rawName || cleanNis) {
          unmatchedNames.push(rawName || cleanNis);
        }
      }
    }

    if (matchedCount > 0) {
      this.log(
        'UPDATE_FOTO_ANGGOTA_MASSAL',
        'ANGGOTA',
        `Memasukkan foto anggota otomatis sesuai nama/NIS: ${matchedCount} anggota berhasil diperbarui${
          unmatchedCount > 0 ? `, ${unmatchedCount} tidak ditemukan` : ''
        }`
      );
      this.saveToStorage();
      this.pushToServer(false).catch(() => {});
      this.pushToFirestore().catch(() => {});
    }

    return { matchedCount, unmatchedCount, matchedDetails, unmatchedNames };
  }

  public batchUpdateMemberBiodata(
    rows: Array<{
      id?: string;
      nomorAnggota?: string;
      nisNip?: string;
      nisn?: string;
      nama?: string;
      jenisAnggota?: Anggota['jenisAnggota'];
      kelas?: string;
      noAbsen?: string;
      alamat?: string;
      tempatLahir?: string;
      tanggalLahir?: string;
      noHp?: string;
      email?: string;
      foto?: string;
      agama?: string;
      jenisKelamin?: 'L' | 'P';
      status?: Anggota['status'];
      waliKelas?: string;
      guruBk?: string;
      tanggalDaftar?: string;
      masaBerlaku?: string;
      tahunAjaran?: string;
    }>
  ): {
    matchedCount: number;
    unmatchedCount: number;
    updatedFieldsCount: number;
    matchedDetails: Array<{
      id: string;
      nama: string;
      nisNip: string;
      nisn?: string;
      tempatLahir?: string;
      tanggalLahir?: string;
      alamat?: string;
      noHp?: string;
      email?: string;
      kelas?: string;
    }>;
    unmatchedList: string[];
  } {
    const normalizeName = (s: string) =>
      String(s || '')
        .toUpperCase()
        .replace(/[`'’‘"]/g, '')
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const byId = new Map<string, Anggota>();
    const byNis = new Map<string, Anggota>();
    const byNisn = new Map<string, Anggota>();
    const byNoAgt = new Map<string, Anggota>();
    const byNormName = new Map<string, Anggota[]>();

    this.state.anggota.forEach((a) => {
      if (a.id) byId.set(a.id.trim().toLowerCase(), a);
      if (a.nisNip) byNis.set(a.nisNip.trim().toLowerCase(), a);
      if (a.nisn) byNisn.set(a.nisn.trim().toLowerCase(), a);
      if (a.nomorAnggota) byNoAgt.set(a.nomorAnggota.trim().toLowerCase(), a);
      const nn = normalizeName(a.nama);
      if (nn) {
        const list = byNormName.get(nn) || [];
        list.push(a);
        byNormName.set(nn, list);
      }
    });

    let matchedCount = 0;
    let unmatchedCount = 0;
    let updatedFieldsCount = 0;
    const matchedDetails: Array<{
      id: string;
      nama: string;
      nisNip: string;
      nisn?: string;
      tempatLahir?: string;
      tanggalLahir?: string;
      alamat?: string;
      noHp?: string;
      email?: string;
      kelas?: string;
    }> = [];
    const unmatchedList: string[] = [];
    const now = new Date().toISOString();

    for (const row of rows) {
      const cleanId = String(row.id || '').trim().toLowerCase();
      const cleanNis = String(row.nisNip || '').trim().toLowerCase();
      const cleanNisn = String(row.nisn || '').trim().toLowerCase();
      const cleanNoAgt = String(row.nomorAnggota || '').trim().toLowerCase();
      const rawName = String(row.nama || '').trim();
      const normName = normalizeName(rawName);
      const cleanKelas = String(row.kelas || '').trim().toUpperCase();

      let target: Anggota | undefined =
        (cleanId ? byId.get(cleanId) : undefined) ||
        (cleanNis ? byNis.get(cleanNis) : undefined) ||
        (cleanNisn ? byNisn.get(cleanNisn) : undefined) ||
        (cleanNoAgt ? byNoAgt.get(cleanNoAgt) : undefined);

      if (!target && normName) {
        const candidates = byNormName.get(normName);
        if (candidates && candidates.length === 1) {
          target = candidates[0];
        } else if (candidates && candidates.length > 1) {
          target =
            candidates.find((c) => cleanKelas && (c.kelas || '').toUpperCase() === cleanKelas) ||
            candidates[0];
        } else {
          // Token fuzzy match
          const rowTokens = normName.split(' ').filter((t) => t.length >= 2);
          let bestScore = 0;
          let bestCandidate: Anggota | undefined = undefined;
          for (const a of this.state.anggota) {
            const candNorm = normalizeName(a.nama);
            if (!candNorm) continue;
            if (candNorm === normName || candNorm.includes(normName) || normName.includes(candNorm)) {
              const score = 0.9 + (cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.2 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestCandidate = a;
              }
              continue;
            }
            const candTokens = candNorm.split(' ').filter((t) => t.length >= 2);
            if (rowTokens.length > 0 && candTokens.length > 0) {
              const matchedTokens = rowTokens.filter((rt) => candTokens.includes(rt)).length;
              const ratio = matchedTokens / Math.max(rowTokens.length, candTokens.length);
              if (ratio >= 0.75) {
                const score = ratio + (cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.15 : 0);
                if (score > bestScore) {
                  bestScore = score;
                  bestCandidate = a;
                }
              }
            }
          }
          if (bestCandidate && bestScore >= 0.75) {
            target = bestCandidate;
          }
        }
      }

      if (target) {
        let fieldsChanged = 0;

        if (row.nomorAnggota !== undefined && row.nomorAnggota.trim() !== '') {
          target.nomorAnggota = row.nomorAnggota.trim();
          fieldsChanged++;
        }
        if (row.nisNip !== undefined && row.nisNip.trim() !== '') {
          target.nisNip = row.nisNip.trim();
          fieldsChanged++;
        }
        if (row.nama !== undefined && row.nama.trim() !== '') {
          target.nama = row.nama.trim();
          fieldsChanged++;
        }
        if (row.jenisAnggota) {
          target.jenisAnggota = row.jenisAnggota;
          fieldsChanged++;
        }
        if (row.alamat !== undefined && row.alamat.trim() !== '') {
          target.alamat = row.alamat.trim();
          fieldsChanged++;
        }
        if (row.nisn !== undefined && row.nisn.trim() !== '') {
          target.nisn = row.nisn.trim();
          fieldsChanged++;
        }
        if (row.noAbsen !== undefined && row.noAbsen.trim() !== '') {
          target.noAbsen = row.noAbsen.trim();
          fieldsChanged++;
        }
        if (row.tempatLahir !== undefined && row.tempatLahir.trim() !== '') {
          target.tempatLahir = row.tempatLahir.trim();
          fieldsChanged++;
        }
        if (row.tanggalLahir !== undefined && row.tanggalLahir.trim() !== '') {
          target.tanggalLahir = normalizeDateInput(row.tanggalLahir.trim());
          fieldsChanged++;
        }
        if (row.noHp !== undefined && row.noHp.trim() !== '') {
          target.noHp = row.noHp.trim();
          fieldsChanged++;
        }
        if (row.email !== undefined && row.email.trim() !== '') {
          target.email = row.email.trim();
          fieldsChanged++;
        }
        if (row.foto !== undefined && row.foto.trim() !== '') {
          target.foto = formatDriveCoverUrl(row.foto.trim());
          fieldsChanged++;
        }
        if (row.agama !== undefined && row.agama.trim() !== '') {
          target.agama = row.agama.trim();
          fieldsChanged++;
        }
        if (row.jenisKelamin) {
          target.jenisKelamin = row.jenisKelamin;
          fieldsChanged++;
        }
        if (row.kelas !== undefined && row.kelas.trim() !== '' && row.kelas !== '-') {
          target.kelas = row.kelas.trim();
          fieldsChanged++;
        }
        if (row.status) {
          target.status = row.status;
          fieldsChanged++;
        }
        if (row.waliKelas !== undefined && row.waliKelas.trim() !== '') {
          target.waliKelas = row.waliKelas.trim();
          fieldsChanged++;
        }
        if (row.guruBk !== undefined && row.guruBk.trim() !== '') {
          target.guruBk = row.guruBk.trim();
          fieldsChanged++;
        }
        if (row.tanggalDaftar !== undefined && row.tanggalDaftar.trim() !== '') {
          target.tanggalDaftar = normalizeDateInput(row.tanggalDaftar.trim());
          fieldsChanged++;
        }
        if (row.masaBerlaku !== undefined && row.masaBerlaku.trim() !== '') {
          target.masaBerlaku = normalizeDateInput(row.masaBerlaku.trim());
          fieldsChanged++;
        }
        if (row.tahunAjaran !== undefined && row.tahunAjaran.trim() !== '') {
          target.tahunAjaran = row.tahunAjaran.trim();
          fieldsChanged++;
        }

        if (fieldsChanged > 0) {
          target.updatedAt = now;
          updatedFieldsCount += fieldsChanged;
        }

        // Sync corresponding user account if exists
        const user = this.state.users.find(
          (u) =>
            u.anggotaId === target!.id ||
            (target!.nisNip && u.username.toLowerCase() === target!.nisNip.toLowerCase())
        );
        if (user) {
          if (target.email) user.email = target.email;
          if (target.nisn) user.nisn = target.nisn;
        }

        matchedCount++;
        matchedDetails.push({
          id: target.id,
          nama: target.nama,
          nisNip: target.nisNip,
          nisn: target.nisn,
          tempatLahir: target.tempatLahir,
          tanggalLahir: target.tanggalLahir,
          alamat: target.alamat,
          noHp: target.noHp,
          email: target.email,
          kelas: target.kelas,
        });
      } else {
        unmatchedCount++;
        unmatchedList.push(rawName || row.nisNip || row.nisn || `Baris`);
      }
    }

    if (matchedCount > 0) {
      this.log(
        'UPDATE_BIODATA_ANGGOTA_MASSAL',
        'ANGGOTA',
        `Pembaruan biodata massal (alamat, NISN, tempat/tanggal lahir, no HP, email): ${matchedCount} anggota diperbarui (${updatedFieldsCount} nilai field)${
          unmatchedCount > 0 ? `, ${unmatchedCount} tidak ditemukan` : ''
        }`
      );
      this.saveToStorage();
      this.pushToServer(false).catch(() => {});
      this.pushToFirestore().catch(() => {});
    }

    return {
      matchedCount,
      unmatchedCount,
      updatedFieldsCount,
      matchedDetails,
      unmatchedList,
    };
  }

  public importMembers(
    members: Array<Omit<Anggota, 'id' | 'createdAt' | 'updatedAt'> & { conflictAction?: 'OVERWRITE_DB' | 'KEEP_DB' }>,
    options: { createAccounts?: boolean; defaultPassword?: string; conflictResolution?: 'OVERWRITE_DB' | 'KEEP_DB' } = {
      createAccounts: true,
      conflictResolution: 'OVERWRITE_DB',
    }
  ): { success: number; updated: number; skipped: number; accountsCreated: number } {
    let success = 0;
    let updated = 0;
    let skipped = 0;
    let accountsCreated = 0;
    const now = new Date().toISOString();

    const shouldCreateAccounts = options.createAccounts !== false;
    const defaultResolution = options.conflictResolution || 'OVERWRITE_DB';

    const normalizeNameKey = (s: string) =>
      String(s || '')
        .toUpperCase()
        .replace(/[`'’‘"]/g, '')
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Pre-build O(1) maps & counters so importing ratusan/ribuan anggota tidak memicu saveToStorage berulang-ulang
    const existingByNis = new Map<string, Anggota>();
    const existingByNisn = new Map<string, Anggota>();
    const existingByNoAgt = new Map<string, Anggota>();
    const existingByName = new Map<string, Anggota>();
    let maxAgtNum = this.state.anggota.length;
    this.state.anggota.forEach((a) => {
      if (a.nisNip) existingByNis.set(a.nisNip.trim().toLowerCase(), a);
      if (a.nisn) existingByNisn.set(a.nisn.trim().toLowerCase(), a);
      if (a.nomorAnggota) existingByNoAgt.set(a.nomorAnggota.trim().toLowerCase(), a);
      const nk = normalizeNameKey(a.nama);
      if (nk) existingByName.set(nk, a);
      const m = a.id.match(/AGT-(\d+)/);
      if (m) maxAgtNum = Math.max(maxAgtNum, parseInt(m[1], 10));
    });

    const existingUsernames = new Set<string>();
    let maxUsrNum = this.state.users.length;
    this.state.users.forEach((u) => {
      if (u.username) existingUsernames.add(u.username.trim().toLowerCase());
      const m = u.id.match(/USR-(\d+)/);
      if (m) maxUsrNum = Math.max(maxUsrNum, parseInt(m[1], 10));
    });

    for (const m of members) {
      const cleanNis = String(m.nisNip || '').trim();
      const cleanNisn = String(m.nisn || '').trim();
      const cleanNoAgt = String(m.nomorAnggota || '').trim();
      const cleanNameKey = normalizeNameKey(m.nama || '');
      const formattedFoto = m.foto ? formatDriveCoverUrl(String(m.foto).trim()) : '';

      const existingMember =
        (cleanNis ? existingByNis.get(cleanNis.toLowerCase()) : undefined) ||
        (cleanNisn ? existingByNisn.get(cleanNisn.toLowerCase()) : undefined) ||
        (cleanNoAgt ? existingByNoAgt.get(cleanNoAgt.toLowerCase()) : undefined) ||
        (cleanNameKey ? existingByName.get(cleanNameKey) : undefined);

      if (existingMember) {
        const rowResolution = m.conflictAction || defaultResolution;
        if (rowResolution === 'OVERWRITE_DB') {
          existingMember.nama = m.nama || existingMember.nama;
          if (cleanNoAgt) existingMember.nomorAnggota = cleanNoAgt;
          if (cleanNis) existingMember.nisNip = cleanNis;
          if (cleanNisn) existingMember.nisn = cleanNisn;
          if (m.jenisAnggota) existingMember.jenisAnggota = m.jenisAnggota;
          if (m.kelas && m.kelas.trim() && m.kelas !== '-') existingMember.kelas = m.kelas.trim();
          if (m.noAbsen && m.noAbsen.trim()) existingMember.noAbsen = m.noAbsen.trim();
          if (m.rombel && m.rombel !== '-') existingMember.rombel = m.rombel;
          if (m.jenisKelamin) existingMember.jenisKelamin = m.jenisKelamin;
          if (m.tempatLahir && m.tempatLahir.trim()) existingMember.tempatLahir = m.tempatLahir.trim();
          if (m.tanggalLahir && m.tanggalLahir.trim()) existingMember.tanggalLahir = normalizeDateInput(m.tanggalLahir.trim());
          if (m.alamat && m.alamat.trim()) existingMember.alamat = m.alamat.trim();
          if (m.noHp && m.noHp.trim()) existingMember.noHp = m.noHp.trim();
          if (m.email && m.email.trim()) existingMember.email = m.email.trim();
          if (m.agama && m.agama.trim()) existingMember.agama = m.agama.trim();
          if (m.waliKelas && m.waliKelas.trim()) existingMember.waliKelas = m.waliKelas.trim();
          if (m.guruBk && m.guruBk.trim()) existingMember.guruBk = m.guruBk.trim();
          if (m.tanggalDaftar && m.tanggalDaftar.trim()) existingMember.tanggalDaftar = normalizeDateInput(m.tanggalDaftar.trim());
          if (m.masaBerlaku && m.masaBerlaku.trim()) existingMember.masaBerlaku = normalizeDateInput(m.masaBerlaku.trim());
          if (m.tahunAjaran && m.tahunAjaran.trim()) existingMember.tahunAjaran = m.tahunAjaran.trim();
          if (m.status) existingMember.status = m.status;
          if (formattedFoto) existingMember.foto = formattedFoto;
          existingMember.updatedAt = now;
          updated++;
        } else {
          if (formattedFoto && !existingMember.foto) {
            existingMember.foto = formattedFoto;
            existingMember.updatedAt = now;
            updated++;
          } else {
            skipped++;
          }
        }
        continue;
      }

      maxAgtNum++;
      const newId = `AGT-${String(maxAgtNum).padStart(6, '0')}`;
      const resolvedMasaBerlaku =
        m.masaBerlaku && m.masaBerlaku.trim()
          ? normalizeDateInput(m.masaBerlaku.trim())
          : getStudentExpiryByKelas(m.kelas, m.jenisAnggota, m.rombel);
      const resolvedTanggalDaftar =
        m.tanggalDaftar && m.tanggalDaftar.trim()
          ? normalizeDateInput(m.tanggalDaftar.trim())
          : new Date().toISOString().split('T')[0];
      const newMember: Anggota = {
        ...m,
        id: newId,
        nomorAnggota: cleanNoAgt || newId,
        nisn: cleanNisn || m.nisn || '',
        noAbsen: m.noAbsen?.trim() || '',
        tempatLahir: m.tempatLahir?.trim() || 'Kudus',
        tanggalLahir: normalizeDateInput(m.tanggalLahir?.trim()) || '2008-01-01',
        alamat: m.alamat?.trim() || 'Kudus',
        noHp: m.noHp?.trim() || '',
        email: m.email?.trim() || '',
        foto: formattedFoto || m.foto || '',
        waliKelas: m.waliKelas?.trim() || '',
        guruBk: m.guruBk?.trim() || '',
        tanggalDaftar: resolvedTanggalDaftar,
        masaBerlaku: resolvedMasaBerlaku,
        tahunAjaran: m.tahunAjaran?.trim() || '',
        createdAt: now,
        updatedAt: now,
      };
      this.state.anggota.push(newMember);
      if (cleanNis) existingByNis.set(cleanNis.toLowerCase(), newMember);
      if (cleanNisn) existingByNisn.set(cleanNisn.toLowerCase(), newMember);
      if (newMember.nomorAnggota) existingByNoAgt.set(newMember.nomorAnggota.toLowerCase(), newMember);
      if (cleanNameKey) existingByName.set(cleanNameKey, newMember);
      success++;

      if (shouldCreateAccounts) {
        const cleanUsername =
          (cleanNis
            ? cleanNis.replace(/\s+/g, '')
            : newMember.nomorAnggota.toLowerCase().replace(/[^a-z0-9]/g, '')) ||
          `user_${maxAgtNum}`;

        if (!existingUsernames.has(cleanUsername.toLowerCase())) {
          existingUsernames.add(cleanUsername.toLowerCase());
          maxUsrNum++;
          let role: UserRole = 'SISWA';
          if (newMember.jenisAnggota === 'Guru') role = 'GURU';
          else if (newMember.jenisAnggota === 'Tenaga Kependidikan') role = 'TENDIK';
          else if (newMember.jenisAnggota === 'Umum') role = 'TAMU';

          const pwd = options.defaultPassword || newMember.nisn || cleanUsername || '123456';
          this.state.users.push({
            id: `USR-${String(maxUsrNum).padStart(3, '0')}`,
            username: cleanUsername,
            password: pwd,
            nama: newMember.nama,
            role,
            email: newMember.email || `${cleanUsername.toLowerCase()}@sman1kudus.sch.id`,
            status: 'AKTIF',
            anggotaId: newMember.id,
            nisNip: newMember.nisNip,
            nisn: newMember.nisn,
            kelas: newMember.kelas,
            createdAt: now,
          });
          accountsCreated++;
        }
      }
    }

    // Single atomic saveToStorage via log() after all rows are processed
    this.log(
      'IMPORT_ANGGOTA',
      'IMPORT',
      `Mengimpor data anggota: ${success} baru, ${updated} diperbarui${accountsCreated > 0 ? `, ${accountsCreated} akun pengguna dibuat` : ''}, ${skipped} dilewati`
    );
    return { success, updated, skipped, accountsCreated };
  }

  public restoreFullDatabase(jsonString: string): void {
    const rawParsed = JSON.parse(jsonString);
    const parsed = rawParsed?.databaseState && rawParsed.databaseState.buku ? rawParsed.databaseState : rawParsed;
    if (!parsed.buku || !parsed.anggota || !parsed.settings) {
      throw new Error('Format file backup tidak valid untuk SIPERPUS SMASA Kudus.');
    }

    // Preserve any existing book covers so restoring a backup never wipes out saved covers if missing in backup
    const existingCovers = new Map<string, string>();
    this.state.buku.forEach((b) => {
      if (b && b.coverUrl && b.coverUrl.trim()) {
        existingCovers.set(b.id, b.coverUrl.trim());
        existingCovers.set((b.judul || '').trim().toLowerCase(), b.coverUrl.trim());
      }
    });

    if (Array.isArray(parsed.buku)) {
      parsed.buku = parsed.buku.map((b: Buku) => ({
        ...b,
        coverUrl:
          (b.coverUrl && b.coverUrl.trim()) ||
          existingCovers.get(b.id) ||
          existingCovers.get((b.judul || '').trim().toLowerCase()) ||
          '',
      }));
    }

    // Ensure settings from backup have a fresh timestamp so they are accepted by server & all clients
    const restoredSettings: Settings = {
      ...DEFAULT_SETTINGS,
      ...this.state.settings,
      ...(parsed.settings || {}),
      _settingsUpdatedAt: Date.now(),
    };

    // If backup also included Stock Opname session data, restore it to localStorage
    if (Array.isArray(rawParsed?.stockOpnameSession) && typeof window !== 'undefined') {
      try {
        localStorage.setItem('siperpus_stock_opname_session_v1', JSON.stringify(rawParsed.stockOpnameSession));
      } catch {}
    }

    this.state = this.sanitizeState({
      ...this.state,
      ...parsed,
      settings: restoredSettings,
      currentUser: this.state.currentUser,
    });
    this.saveToStorage();
    this.pushToServer(true).catch(() => {});
    this.pushToFirestore().catch(() => {});
    this.log(
      'RESTORE_DATABASE',
      'DATABASE',
      'Restore seluruh database, informasi layanan, dan pengaturan perpustakaan dari file backup berhasil'
    );
  }

  // --- REQUEST / USULAN BUKU BARU ---
  public createBookRequest(data: {
    judulBuku: string;
    pengarang?: string;
    penerbit?: string;
    isbn?: string;
    kategoriUsulan?: string;
    coverUrl?: string;
    alasanUsulan: string;
    namaPengusul: string;
    identitasPengusul: string;
    jenisPengusul: 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';
    kelasJabatan?: string;
    noHp?: string;
    anggotaId?: string;
  }): RequestBuku {
    const cleanJudul = (data.judulBuku || '').trim();
    const cleanNama = (data.namaPengusul || '').trim();
    if (!cleanJudul) {
      throw new Error('Judul buku yang diusulkan wajib diisi.');
    }
    if (!cleanNama) {
      throw new Error('Nama pengusul wajib diisi.');
    }

    if (!Array.isArray(this.state.requestBuku)) {
      this.state.requestBuku = [];
    }

    const now = new Date();
    const ymd = now.toISOString().split('T')[0].replace(/-/g, '');
    const seq = String(this.state.requestBuku.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    const id = `REQ-${ymd}-${seq}-${rand}`;

    const newReq: RequestBuku = {
      id,
      nomorRequest: id,
      judulBuku: cleanJudul,
      pengarang: (data.pengarang || '').trim() || '-',
      penerbit: (data.penerbit || '').trim() || '-',
      isbn: (data.isbn || '').trim() || '-',
      kategoriUsulan: (data.kategoriUsulan || '').trim() || 'Buku Pelajaran / Umum',
      coverUrl: (data.coverUrl || '').trim() || undefined,
      alasanUsulan: (data.alasanUsulan || '').trim() || 'Kebutuhan referensi belajar di perpustakaan',
      namaPengusul: cleanNama,
      identitasPengusul: (data.identitasPengusul || '').trim() || '-',
      jenisPengusul: data.jenisPengusul || 'Siswa',
      kelasJabatan: (data.kelasJabatan || '').trim() || '-',
      noHp: (data.noHp || '').trim() || '-',
      anggotaId: data.anggotaId,
      status: 'MENUNGGU',
      catatanPetugas: '',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.state.requestBuku = [newReq, ...this.state.requestBuku];
    this.log(
      'TAMBAH_REQUEST_BUKU',
      'KOLEKSI',
      `Usulan buku baru "${newReq.judulBuku}" diajukan oleh ${newReq.namaPengusul} (${newReq.jenisPengusul})`,
      newReq.id
    );
    this.saveToStorage();
    return newReq;
  }

  public updateBookRequestStatus(
    id: string,
    status: StatusRequestBuku,
    catatanPetugas?: string
  ): RequestBuku {
    if (!Array.isArray(this.state.requestBuku)) {
      this.state.requestBuku = [];
    }
    const idx = this.state.requestBuku.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data usulan/request buku tidak ditemukan.');
    }

    const officerName = this.state.currentUser?.nama || 'Petugas Perpustakaan';
    const updated: RequestBuku = {
      ...this.state.requestBuku[idx],
      status,
      catatanPetugas:
        catatanPetugas !== undefined
          ? catatanPetugas.trim()
          : this.state.requestBuku[idx].catatanPetugas,
      ditindaklanjutiOleh: officerName,
      updatedAt: new Date().toISOString(),
    };

    this.state.requestBuku[idx] = updated;
    this.log(
      'UPDATE_REQUEST_BUKU',
      'KOLEKSI',
      `Status request buku "${updated.judulBuku}" (${updated.nomorRequest}) diubah menjadi ${status} oleh ${officerName}`,
      id
    );
    this.saveToStorage();
    return updated;
  }

  public deleteBookRequest(id: string): void {
    if (!Array.isArray(this.state.requestBuku)) return;
    const target = this.state.requestBuku.find((r) => r.id === id);
    if (!target) return;
    this.markRecordDeleted('requestBuku', id);
    this.state.requestBuku = this.state.requestBuku.filter((r) => r.id !== id);
    this.log(
      'HAPUS_REQUEST_BUKU',
      'KOLEKSI',
      `Menghapus usulan buku "${target.judulBuku}" (${target.nomorRequest}) dari ${target.namaPengusul}`,
      id
    );
    this.saveToStorage();
  }

  // --- RATING PELAYANAN, KRITIK & SARAN ---
  public applyFeedbackLayananFromServer(item: FeedbackLayanan): void {
    if (!item || !item.id) return;
    if (!Array.isArray(this.state.feedbackLayanan)) {
      this.state.feedbackLayanan = [];
    }
    const existingIdx = this.state.feedbackLayanan.findIndex((f) => f.id === item.id);
    if (existingIdx >= 0) {
      this.state.feedbackLayanan[existingIdx] = item;
    } else {
      this.state.feedbackLayanan = [item, ...this.state.feedbackLayanan];
    }
    if (this.isFullDatabaseLoaded && !(this.state as any)._partialPublicMode) {
      this.scheduleIndexedDbSave(this.state, this.stateRevision);
    }
    this.notifyListeners();
  }

  public createFeedbackLayanan(data: {
    nama?: string;
    anonim?: boolean;
    namaAsli?: string;
    kelasUnitAsli?: string;
    userIdAsli?: string;
    kategoriPemustaka?: 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';
    kelasUnit?: string;
    anggotaId?: string;
    rating: number;
    aspek?: string;
    jenis?: JenisFeedbackLayanan;
    pesan?: string;
  }): FeedbackLayanan {
    const anonim = Boolean(data.anonim);
    const rawRealNama = (data.namaAsli || data.nama || this.state.currentUser?.nama || '').trim().slice(0, 120);
    const cleanNama = anonim ? 'Anonim' : rawRealNama;
    if (!anonim && !cleanNama) {
      throw new Error('Nama pengirim wajib diisi (atau aktifkan opsi Anonim).');
    }
    const numericRating = Math.round(Number(data.rating));
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      throw new Error('Penilaian bintang harus antara 1 sampai 5.');
    }
    const jenis: JenisFeedbackLayanan =
      data.jenis && ['RATING', 'APRESIASI', 'SARAN', 'KRITIK'].includes(data.jenis)
        ? data.jenis
        : 'RATING';
    const cleanPesan = (data.pesan || '').trim().slice(0, 1500);
    if ((jenis === 'KRITIK' || jenis === 'SARAN') && cleanPesan.length < 3) {
      throw new Error('Mohon tuliskan isi kritik atau saran Anda (minimal 3 karakter).');
    }

    if (!Array.isArray(this.state.feedbackLayanan)) {
      this.state.feedbackLayanan = [];
    }

    const now = new Date();
    const ymd = now.toISOString().split('T')[0].replace(/-/g, '');
    const seq = String(this.state.feedbackLayanan.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    const id = `FB-${ymd}-${seq}-${rand}`;
    const realKelasUnit = (data.kelasUnitAsli || data.kelasUnit || '').trim().slice(0, 80) || '-';
    const realUserId = (data.userIdAsli || this.state.currentUser?.id || '').trim().slice(0, 80) || undefined;

    const newItem: FeedbackLayanan = {
      id,
      nomorFeedback: id,
      nama: cleanNama || 'Anonim',
      anonim,
      namaAsli: rawRealNama || undefined,
      kelasUnitAsli: realKelasUnit !== '-' ? realKelasUnit : undefined,
      userIdAsli: realUserId,
      kategoriPemustaka: data.kategoriPemustaka || 'Siswa',
      kelasUnit: anonim ? '-' : realKelasUnit,
      anggotaId: data.anggotaId,
      rating: numericRating,
      aspek: (data.aspek || 'Pelayanan Umum').trim().slice(0, 80) || 'Pelayanan Umum',
      jenis,
      pesan: cleanPesan,
      status: 'BARU',
      tanggapanPetugas: '',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.state.feedbackLayanan = [newItem, ...this.state.feedbackLayanan];
    this.log(
      'TAMBAH_FEEDBACK_LAYANAN',
      'SYSTEM',
      `Masukan ${newItem.jenis} (${newItem.rating}★) diterima dari ${newItem.nama}`,
      newItem.id
    );
    this.saveToStorage();
    return newItem;
  }

  public updateFeedbackLayananStatus(
    id: string,
    status: StatusFeedbackLayanan,
    tanggapanPetugas?: string
  ): FeedbackLayanan {
    if (!Array.isArray(this.state.feedbackLayanan)) {
      this.state.feedbackLayanan = [];
    }
    const idx = this.state.feedbackLayanan.findIndex((f) => f.id === id);
    if (idx === -1) {
      throw new Error('Data rating / kritik & saran tidak ditemukan.');
    }
    const officerName = this.state.currentUser?.nama || 'Petugas Perpustakaan';
    const nextTanggapan =
      tanggapanPetugas !== undefined
        ? tanggapanPetugas.trim().slice(0, 1500)
        : this.state.feedbackLayanan[idx].tanggapanPetugas;
    const updated: FeedbackLayanan = {
      ...this.state.feedbackLayanan[idx],
      status,
      tanggapanPetugas: nextTanggapan,
      ditanggapiOleh: officerName,
      ditanggapiAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.state.feedbackLayanan[idx] = updated;
    this.log(
      'UPDATE_FEEDBACK_LAYANAN',
      'SYSTEM',
      `Status masukan (${updated.nomorFeedback}) diperbarui menjadi ${status} oleh ${officerName}`,
      id
    );
    this.saveToStorage();
    return updated;
  }

  public deleteFeedbackLayanan(id: string): void {
    if (!Array.isArray(this.state.feedbackLayanan)) return;
    const target = this.state.feedbackLayanan.find((f) => f.id === id);
    if (!target) return;
    this.markRecordDeleted('feedbackLayanan', id);
    this.state.feedbackLayanan = this.state.feedbackLayanan.filter((f) => f.id !== id);
    this.log(
      'HAPUS_FEEDBACK_LAYANAN',
      'SYSTEM',
      `Menghapus masukan ${target.jenis} (${target.nomorFeedback}) dari ${target.nama}`,
      id
    );
    this.saveToStorage();
  }

  // --- RESERVASI / PEMESANAN BUKU (KATALOG OPAC) ---
  public getEarliestReturnDateForBook(bukuId: string): string {
    const activeDueDates: string[] = [];
    this.state.peminjaman.forEach((loan) => {
      if (loan.status === 'AKTIF') {
        loan.items.forEach((item) => {
          if (item.bukuId === bukuId && item.status === 'DIPINJAM' && item.tanggalJatuhTempo) {
            activeDueDates.push(item.tanggalJatuhTempo);
          }
        });
      }
    });
    if (activeDueDates.length > 0) {
      activeDueDates.sort();
      return activeDueDates[0];
    }
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + (this.state.settings.lamaPeminjamanHari || 7));
    return fallback.toISOString().split('T')[0];
  }

  public createBookReservation(data: {
    bukuId: string;
    anggotaIdentifier?: string;
    anggotaId?: string;
    namaManual?: string;
    kelasManual?: string;
    noHp?: string;
    catatanPemustaka?: string;
    forceReservation?: boolean;
  }): ReservasiBuku {
    const book = this.state.buku.find((b) => b.id === data.bukuId);
    if (!book) {
      throw new Error('Buku yang ingin dipesan tidak ditemukan di katalog.');
    }

    if (!Array.isArray(this.state.reservasiBuku)) {
      this.state.reservasiBuku = [];
    }

    // Aturan Sistem: Pengguna dapat melakukan reservasi buku jika seluruh eksemplarnya sedang dipinjam
    const bookExemplars = this.state.eksemplar.filter((e) => e.bukuId === book.id);
    const availableExemplar = bookExemplars.find((e) => e.status === 'TERSEDIA');
    if (availableExemplar && bookExemplars.length > 0 && !data.forceReservation) {
      throw new Error(
        `Buku "${book.judul}" masih memiliki eksemplar TERSEDIA di rak. Anda dapat langsung meminjam buku ini tanpa reservasi. Reservasi hanya untuk buku yang seluruh eksemplarnya sedang dipinjam.`
      );
    }

    // Resolve Anggota from anggotaId or anggotaIdentifier (NIS / NIP / Nomor Anggota / Nama)
    let member: Anggota | undefined;
    if (data.anggotaId) {
      member = this.state.anggota.find((a) => a.id === data.anggotaId);
    }
    if (!member && data.anggotaIdentifier) {
      const raw = data.anggotaIdentifier.trim();
      const extracted = raw.startsWith('SMASA-KTA|') ? raw.split('|')[1] || raw : raw;
      const clean = extracted.toLowerCase();
      const cleanNoSpace = clean.replace(/\s+/g, '');
      member = this.state.anggota.find(
        (a) =>
          a.id.toLowerCase() === clean ||
          a.nomorAnggota.toLowerCase() === clean ||
          a.nisNip.toLowerCase() === clean ||
          a.nisNip.replace(/\s+/g, '').toLowerCase() === cleanNoSpace ||
          (a.nisn && a.nisn.toLowerCase() === clean) ||
          a.nama.toLowerCase() === clean
      );
    }

    if (!member && !data.namaManual?.trim()) {
      throw new Error(
        'Identitas siswa / anggota tidak ditemukan. Masukkan NIS, Nomor Anggota (AGT-...), atau Nama Siswa yang terdaftar.'
      );
    }

    if (member && member.status !== 'AKTIF') {
      throw new Error(`Status keanggotaan ${member.nama} adalah ${member.status}. Tidak dapat melakukan reservasi buku.`);
    }

    const resolvedAnggotaId = member?.id || `AGT-RSV-${Date.now()}`;
    const resolvedNomorAnggota = member?.nomorAnggota || data.anggotaIdentifier?.trim() || resolvedAnggotaId;
    const resolvedNisNip = member?.nisNip || data.anggotaIdentifier?.trim() || '-';
    const resolvedNama = member?.nama || data.namaManual?.trim() || 'Siswa Pemustaka';
    const resolvedJenis = member?.jenisAnggota || 'Siswa';
    const resolvedKelas = member?.kelas || data.kelasManual?.trim() || '-';
    const resolvedNoHp = data.noHp?.trim() || member?.noHp || '';

    // Cek apakah siswa ini sedang meminjam buku yang sama
    const alreadyBorrowingSameBook = this.state.peminjaman.some(
      (loan) =>
        loan.status === 'AKTIF' &&
        (loan.anggotaId === resolvedAnggotaId ||
          loan.nomorAnggota.toLowerCase() === resolvedNomorAnggota.toLowerCase() ||
          (resolvedNisNip !== '-' && loan.nisNip.toLowerCase() === resolvedNisNip.toLowerCase())) &&
        loan.items.some((it) => it.bukuId === book.id && it.status === 'DIPINJAM')
    );
    if (alreadyBorrowingSameBook) {
      throw new Error(`Anda saat ini sedang meminjam buku "${book.judul}". Tidak perlu melakukan reservasi ulang.`);
    }

    // Cek apakah siswa sudah memiliki reservasi aktif untuk buku yang sama
    const existingActiveReservation = this.state.reservasiBuku.find(
      (r) =>
        r.bukuId === book.id &&
        (r.status === 'MENUNGGU' || r.status === 'SIAP_DIAMBIL') &&
        (r.anggotaId === resolvedAnggotaId ||
          r.nomorAnggota.toLowerCase() === resolvedNomorAnggota.toLowerCase() ||
          (resolvedNisNip !== '-' && r.nisNip.toLowerCase() === resolvedNisNip.toLowerCase()))
    );
    if (existingActiveReservation) {
      throw new Error(
        `Anda sudah memesan buku "${book.judul}" dengan Nomor Reservasi ${existingActiveReservation.nomorReservasi} (Antrean #${existingActiveReservation.urutanAntrean}).`
      );
    }

    // Cek batas maksimal reservasi aktif per siswa (maks 3 reservasi aktif)
    const activeMemberReservations = this.state.reservasiBuku.filter(
      (r) =>
        (r.status === 'MENUNGGU' || r.status === 'SIAP_DIAMBIL') &&
        (r.anggotaId === resolvedAnggotaId ||
          r.nomorAnggota.toLowerCase() === resolvedNomorAnggota.toLowerCase())
    );
    if (activeMemberReservations.length >= 3) {
      throw new Error(
        'Batas maksimal pemesanan buku (reservasi) aktif adalah 3 judul buku per siswa. Batalkan salah satu reservasi sebelumnya jika ingin mengganti buku.'
      );
    }

    // Hitung nomor urut antrean untuk buku ini
    const bookQueue = this.state.reservasiBuku.filter(
      (r) => r.bukuId === book.id && (r.status === 'MENUNGGU' || r.status === 'SIAP_DIAMBIL')
    );
    const urutanAntrean = bookQueue.length + 1;

    // Cek apakah ada eksemplar tersedia saat ini (jika forceReservation aktif)
    // availableExemplar sudah dicari di atas dari bookExemplars

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const ymd = todayStr.replace(/-/g, '');
    const seq = String(this.state.reservasiBuku.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    const id = `RSV-${ymd}-${seq}-${rand}`;

    const earliestReturn = availableExemplar ? todayStr : this.getEarliestReturnDateForBook(book.id);
    const holdUntil = new Date();
    holdUntil.setDate(holdUntil.getDate() + 2);

    const newReservation: ReservasiBuku = {
      id,
      nomorReservasi: id,
      bukuId: book.id,
      judulBuku: book.judul,
      isbn: book.isbn,
      coverUrl: book.coverUrl || '',
      ...(availableExemplar ? { eksemplarId: availableExemplar.id, barcode: availableExemplar.barcode } : {}),
      anggotaId: resolvedAnggotaId,
      nomorAnggota: resolvedNomorAnggota,
      nisNip: resolvedNisNip,
      namaAnggota: resolvedNama,
      jenisAnggota: resolvedJenis,
      kelas: resolvedKelas,
      noHp: resolvedNoHp,
      tanggalReservasi: todayStr,
      estimasiTersedia: earliestReturn,
      ...(availableExemplar ? { batasAmbil: holdUntil.toISOString().split('T')[0] } : {}),
      urutanAntrean,
      status: availableExemplar ? 'SIAP_DIAMBIL' : 'MENUNGGU',
      catatanPemustaka: (data.catatanPemustaka || '').trim(),
      catatanPetugas: availableExemplar
        ? `Eksemplar ${availableExemplar.barcode} tersedia dan disiapkan untuk diambil hingga ${holdUntil.toISOString().split('T')[0]}.`
        : `Masuk antrean reservasi #${urutanAntrean}. Estimasi buku dikembalikan peminjam sebelumnya: ${earliestReturn}.`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.state.reservasiBuku = [newReservation, ...this.state.reservasiBuku];
    this.log(
      'RESERVASI_BUKU',
      'SIRKULASI',
      `Reservasi buku "${book.judul}" (${newReservation.nomorReservasi}, Antrean #${urutanAntrean}) oleh ${resolvedNama} (${resolvedKelas})`,
      newReservation.id
    );
    this.saveToStorage();
    return newReservation;
  }

  public updateBookReservationStatus(
    id: string,
    status: StatusReservasiBuku,
    catatanPetugas?: string
  ): ReservasiBuku {
    if (!Array.isArray(this.state.reservasiBuku)) {
      this.state.reservasiBuku = [];
    }
    const idx = this.state.reservasiBuku.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data reservasi buku tidak ditemukan.');
    }

    const current = this.state.reservasiBuku[idx];
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    let batasAmbil = current.batasAmbil;
    let eksemplarId = current.eksemplarId;
    let barcode = current.barcode;

    if (status === 'SIAP_DIAMBIL') {
      const holdUntil = new Date();
      holdUntil.setDate(holdUntil.getDate() + 3);
      batasAmbil = holdUntil.toISOString().split('T')[0];
      if (!eksemplarId) {
        const avail = this.state.eksemplar.find(
          (e) => e.bukuId === current.bukuId && e.status === 'TERSEDIA'
        );
        if (avail) {
          eksemplarId = avail.id;
          barcode = avail.barcode;
        }
      }
    }

    const updated: ReservasiBuku = {
      ...current,
      status,
      ...(batasAmbil ? { batasAmbil } : {}),
      ...(eksemplarId ? { eksemplarId } : {}),
      ...(barcode ? { barcode } : {}),
      catatanPetugas:
        catatanPetugas !== undefined ? catatanPetugas.trim() : current.catatanPetugas,
      updatedAt: now.toISOString(),
    };

    this.state.reservasiBuku[idx] = updated;

    // Rekalkulasi urutan antrean untuk buku yang sama jika ada yang dibatalkan/selesai
    const activeForBook = this.state.reservasiBuku
      .filter((r) => r.bukuId === current.bukuId && (r.status === 'MENUNGGU' || r.status === 'SIAP_DIAMBIL'))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    activeForBook.forEach((r, i) => {
      r.urutanAntrean = i + 1;
    });

    if (status === 'SIAP_DIAMBIL') {
      voiceNotifier.notify({
        type: 'success',
        title: 'Buku Reservasi Siap Diambil!',
        message: `Buku "${updated.judulBuku}" untuk ${updated.namaAnggota} (${updated.nomorAnggota}) kini SIAP DIAMBIL di perpustakaan hingga ${updated.batasAmbil || '3 hari ke depan'}.`,
        voiceText: `Pemberitahuan: Buku pesanan ${updated.judulBuku} untuk ${updated.namaAnggota} sudah siap diambil di perpustakaan.`,
      });
    }

    this.log(
      'UPDATE_RESERVASI_BUKU',
      'SIRKULASI',
      `Status reservasi buku "${updated.judulBuku}" (${updated.nomorReservasi}) untuk ${updated.namaAnggota} diubah menjadi ${status} pada ${todayStr}`,
      id
    );
    this.saveToStorage();
    return updated;
  }

  public cancelBookReservation(id: string, alasan?: string): ReservasiBuku {
    return this.updateBookReservationStatus(
      id,
      'BATAL',
      alasan ? `Dibatalkan: ${alasan}` : 'Reservasi dibatalkan oleh pemustaka/petugas.'
    );
  }

  public fulfillBookReservationToLoan(reservasiId: string): Peminjaman {
    if (!Array.isArray(this.state.reservasiBuku)) {
      throw new Error('Data reservasi buku kosong.');
    }
    const rsv = this.state.reservasiBuku.find((r) => r.id === reservasiId);
    if (!rsv) {
      throw new Error('Data reservasi tidak ditemukan.');
    }

    // Cari eksemplar yang tersedia untuk buku ini
    const targetExemplar =
      (rsv.eksemplarId
        ? this.state.eksemplar.find((e) => e.id === rsv.eksemplarId && e.status === 'TERSEDIA')
        : undefined) ||
      this.state.eksemplar.find((e) => e.bukuId === rsv.bukuId && e.status === 'TERSEDIA');

    if (!targetExemplar) {
      throw new Error(
        `Belum ada eksemplar fisik buku "${rsv.judulBuku}" yang berstatus TERSEDIA saat ini. Proses pengembalian buku terlebih dahulu.`
      );
    }

    const loan = this.createLoan(
      rsv.anggotaId || rsv.nomorAnggota || rsv.nisNip,
      [targetExemplar.barcode],
      undefined,
      `Pemenuhan Reservasi OPAC ${rsv.nomorReservasi}`
    );

    rsv.status = 'DIPINJAM';
    rsv.eksemplarId = targetExemplar.id;
    rsv.barcode = targetExemplar.barcode;
    rsv.catatanPetugas = `Telah dipinjam melalui transaksi ${loan.nomorPeminjaman} (${targetExemplar.barcode}).`;
    rsv.updatedAt = new Date().toISOString();
    this.saveToStorage();

    return loan;
  }

  public deleteBookReservation(id: string): void {
    if (!Array.isArray(this.state.reservasiBuku)) return;
    const target = this.state.reservasiBuku.find((r) => r.id === id);
    if (!target) return;
    this.markRecordDeleted('reservasiBuku', id);
    this.state.reservasiBuku = this.state.reservasiBuku.filter((r) => r.id !== id);
    this.log(
      'HAPUS_RESERVASI_BUKU',
      'SIRKULASI',
      `Menghapus data reservasi buku "${target.judulBuku}" (${target.nomorReservasi}) atas nama ${target.namaAnggota}`,
      id
    );
    this.saveToStorage();
  }

  // --- BOOK REVIEW & RATING SYSTEM ---
  public addBookReview(data: {
    bukuId: string;
    anggotaId?: string;
    nomorAnggota?: string;
    namaAnggota: string;
    kelas?: string;
    rating: number;
    komentar: string;
  }): UlasanBuku {
    if (!data.bukuId) throw new Error('ID buku wajib diisi.');
    if (!data.komentar.trim()) throw new Error('Komentar ulasan tidak boleh kosong.');
    const ratingNum = Math.min(Math.max(Math.round(data.rating), 1), 5);

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const seq = String((this.state.ulasanBuku?.length || 0) + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    const id = `REV-${todayStr.replace(/-/g, '')}-${seq}-${rand}`;

    const newReview: UlasanBuku = {
      id,
      bukuId: data.bukuId,
      anggotaId: data.anggotaId || 'AGT-UMUM',
      nomorAnggota: data.nomorAnggota || data.anggotaId || '-',
      namaAnggota: data.namaAnggota.trim() || 'Pemustaka SMASA',
      kelas: data.kelas || 'Siswa',
      rating: ratingNum,
      komentar: data.komentar.trim(),
      tanggal: todayStr,
      createdAt: now.toISOString(),
    };

    if (!Array.isArray(this.state.ulasanBuku)) {
      this.state.ulasanBuku = [];
    }

    this.state.ulasanBuku.unshift(newReview);
    this.saveToStorage();
    this.pushToServer(true).catch(() => {});
    this.pushToFirestore().catch(() => {});

    this.log(
      'TAMBAH_ULASAN_BUKU',
      'KOLEKSI',
      `Pemustaka ${data.namaAnggota} memberikan rating ${ratingNum} bintang untuk buku ${data.bukuId}: "${data.komentar.slice(0, 45)}..."`
    );

    voiceNotifier.notify({
      type: 'welcome',
      title: 'Ulasan & Rating Berhasil Dikirim!',
      message: `Terima kasih! Ulasan bintang ${ratingNum} Anda untuk buku ini telah berhasil diterbitkan.`,
      voiceText: `Ulasan dan rating bintang ${ratingNum} Anda berhasil disimpan.`,
    });

    return newReview;
  }

  public deleteBookReview(id: string): void {
    if (!Array.isArray(this.state.ulasanBuku)) return;
    this.markRecordDeleted('ulasanBuku', id);
    this.state.ulasanBuku = this.state.ulasanBuku.filter((r) => r.id !== id);
    this.saveToStorage();
    this.pushToServer(true).catch(() => {});
    this.pushToFirestore().catch(() => {});
  }

  public getBookReviews(bukuId: string): UlasanBuku[] {
    if (!Array.isArray(this.state.ulasanBuku)) return [];
    return this.state.ulasanBuku.filter((r) => r.bukuId === bukuId);
  }

  public getAverageBookRating(bukuId: string): {
    average: number;
    count: number;
    breakdown: Record<number, number>;
  } {
    const reviews = this.getBookReviews(bukuId);
    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (reviews.length === 0) {
      return { average: 0, count: 0, breakdown };
    }
    let totalScore = 0;
    reviews.forEach((r) => {
      const star = Math.min(Math.max(r.rating, 1), 5);
      breakdown[star] = (breakdown[star] || 0) + 1;
      totalScore += star;
    });
    const average = parseFloat((totalScore / reviews.length).toFixed(1));
    return { average, count: reviews.length, breakdown };
  }

  public hasMemberBorrowedBook(anggotaIdOrNo: string, bukuId: string): boolean {
    if (!anggotaIdOrNo || !bukuId) return false;
    const cleanId = anggotaIdOrNo.toLowerCase().trim();

    // Check active loans
    const hasInActiveLoans = (this.state.peminjaman || []).some((p) => {
      const matchMember =
        (p.anggotaId && p.anggotaId.toLowerCase() === cleanId) ||
        (p.nomorAnggota && p.nomorAnggota.toLowerCase() === cleanId) ||
        (p.nisNip && p.nisNip.toLowerCase() === cleanId);
      return matchMember && (p.items || []).some((it) => it.bukuId === bukuId);
    });
    if (hasInActiveLoans) return true;

    // Check returned loans
    const hasInReturns = (this.state.pengembalian || []).some((r) => {
      const matchMember =
        (r.anggotaId && r.anggotaId.toLowerCase() === cleanId) ||
        ((r as any).nomorAnggota && String((r as any).nomorAnggota).toLowerCase() === cleanId);
      const ex = this.state.eksemplar.find((e) => e.id === r.eksemplarId);
      return matchMember && (ex?.bukuId === bukuId || (r as any).bukuId === bukuId);
    });
    return hasInReturns;
  }

  // --- CHAT SYSTEM (HUBUNGI ADMIN & AI PUSTAKAWAN) ---
  public sendChatMessage(data: {
    sessionId: string;
    senderId: string;
    senderName: string;
    senderRole: any;
    senderIdentity?: string;
    text: string;
    recipient: 'ADMIN' | 'AI' | 'USER';
  }): ChatPesan {
    if (!Array.isArray(this.state.chatPesan)) {
      this.state.chatPesan = [];
    }
    const cleanText = (data.text || '').trim();
    if (!cleanText) {
      throw new Error('Pesan tidak boleh kosong.');
    }

    const now = new Date();
    const ymd = now.toISOString().split('T')[0].replace(/-/g, '');
    const seq = String(this.state.chatPesan.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const id = `MSG-${ymd}-${seq}-${rand}`;

    const newMsg: ChatPesan = {
      id,
      sessionId: data.sessionId,
      senderId: data.senderId,
      senderName: data.senderName,
      senderRole: data.senderRole,
      senderIdentity: data.senderIdentity,
      text: cleanText,
      recipient: data.recipient,
      timestamp: now.toISOString(),
      isReadByAdmin: data.recipient === 'ADMIN' ? false : true,
      isReadByUser: true,
    };

    this.state.chatPesan.push(newMsg);
    this.saveToStorage();
    this.notifyListeners();
    return newMsg;
  }

  public replyChatAsAdmin(
    sessionId: string,
    text: string,
    adminUser?: User | null,
    isAiGenerated: boolean = false,
    aiModel: string = 'gemini-3.8-flash'
  ): ChatPesan {
    if (!Array.isArray(this.state.chatPesan)) {
      this.state.chatPesan = [];
    }
    const cleanText = (text || '').trim();
    if (!cleanText) {
      throw new Error('Balasan admin tidak boleh kosong.');
    }

    const now = new Date();
    const ymd = now.toISOString().split('T')[0].replace(/-/g, '');
    const seq = String(this.state.chatPesan.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const id = `MSG-${ymd}-${seq}-${rand}`;

    const newMsg: ChatPesan = {
      id,
      sessionId,
      senderId: isAiGenerated ? 'ai-gemini' : adminUser?.id || 'admin-smasa',
      senderName: isAiGenerated
        ? 'AI Pustakawan SMASA (Auto-Reply)'
        : adminUser?.nama || 'Petugas Perpustakaan SMASA',
      senderRole: 'ADMIN',
      senderIdentity: isAiGenerated ? 'Gemini AI Assistant' : adminUser?.username || 'Admin SMASA',
      text: cleanText,
      recipient: 'USER',
      timestamp: now.toISOString(),
      isReadByAdmin: true,
      isReadByUser: false,
      isAiGenerated,
      aiModel: isAiGenerated ? aiModel : undefined,
    };

    this.state.chatPesan.push(newMsg);
    this.saveToStorage();
    this.notifyListeners();
    return newMsg;
  }

  public markChatAsRead(sessionId: string, byAdminOrRole: boolean | 'ADMIN' | 'USER'): void {
    if (!Array.isArray(this.state.chatPesan)) return;
    const isByAdmin = byAdminOrRole === true || byAdminOrRole === 'ADMIN';
    let modified = false;
    const nowIso = new Date().toISOString();
    this.state.chatPesan.forEach((m) => {
      if (m.sessionId === sessionId) {
        if (isByAdmin && !m.isReadByAdmin) {
          m.isReadByAdmin = true;
          (m as any).updatedAt = nowIso;
          modified = true;
        } else if (!isByAdmin && !m.isReadByUser) {
          m.isReadByUser = true;
          (m as any).updatedAt = nowIso;
          modified = true;
        }
      }
    });
    if (modified) {
      this.saveToStorage();
      this.notifyListeners();
    }
  }

  public getChatMessages(sessionId: string): ChatPesan[] {
    if (!Array.isArray(this.state.chatPesan)) return [];
    return this.state.chatPesan
      .filter((m) => m.sessionId === sessionId)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  public getChatSessions(): ChatSession[] {
    if (!Array.isArray(this.state.chatPesan)) return [];

    const usersById = new Map<string, User>();
    const anggotaById = new Map<string, Anggota>();
    if (Array.isArray(this.state.users)) {
      for (const u of this.state.users) {
        if (u?.id) usersById.set(u.id, u);
      }
    }
    if (Array.isArray(this.state.anggota)) {
      for (const a of this.state.anggota) {
        if (a?.id) anggotaById.set(a.id, a);
      }
    }

    const resolveMemberMetaFromSessionId = (sessionId: string) => {
      let matchedUser: User | undefined;
      let matchedAnggota: Anggota | undefined;
      if (sessionId.startsWith('USER-')) {
        const uid = sessionId.slice(5);
        matchedUser = usersById.get(uid);
        if (matchedUser?.anggotaId) matchedAnggota = anggotaById.get(matchedUser.anggotaId);
      } else if (sessionId.startsWith('MEMBER-')) {
        const aid = sessionId.slice(7);
        matchedAnggota = anggotaById.get(aid);
      }
      if (!matchedAnggota && matchedUser?.nisNip) {
        const targetNis = matchedUser.nisNip.trim().toLowerCase();
        matchedAnggota = (this.state.anggota || []).find(
          (a) => a?.nisNip && a.nisNip.trim().toLowerCase() === targetNis
        );
      }
      const roleFromJenis = (jenis?: string) => {
        if (jenis === 'Siswa') return 'SISWA';
        if (jenis === 'Guru') return 'GURU';
        if (jenis === 'Tenaga Kependidikan') return 'TENDIK';
        return 'UMUM';
      };
      if (matchedAnggota) {
        const idParts = [matchedAnggota.kelas, matchedAnggota.nisNip || matchedAnggota.nomorAnggota]
          .filter(Boolean)
          .join(' • ');
        return {
          senderId: matchedUser?.id || matchedAnggota.id,
          senderName: matchedAnggota.nama,
          senderRole: roleFromJenis(matchedAnggota.jenisAnggota),
          senderIdentity: idParts || matchedAnggota.nomorAnggota,
        };
      }
      if (matchedUser) {
        return {
          senderId: matchedUser.id,
          senderName: matchedUser.nama,
          senderRole: matchedUser.role || 'UMUM',
          senderIdentity: [matchedUser.kelas, matchedUser.nisNip || matchedUser.username]
            .filter(Boolean)
            .join(' • '),
        };
      }
      return null;
    };

    const sessionMap = new Map<string, {
      senderId: string;
      senderName: string;
      senderRole: any;
      senderIdentity?: string;
      lastMessage: string;
      lastMessageAt: string;
      unreadAdminCount: number;
    }>();

    this.state.chatPesan.forEach((m) => {
      const existing = sessionMap.get(m.sessionId);
      const isFromUser = m.recipient === 'ADMIN' || m.senderRole !== 'ADMIN';
      const unread = (m.recipient === 'ADMIN' && !m.isReadByAdmin) ? 1 : 0;

      if (!existing) {
        const resolved = !isFromUser ? resolveMemberMetaFromSessionId(m.sessionId) : null;
        sessionMap.set(m.sessionId, {
          senderId: isFromUser ? m.senderId : resolved?.senderId || 'guest',
          senderName: isFromUser ? m.senderName : resolved?.senderName || 'Pengguna Perpustakaan',
          senderRole: isFromUser ? m.senderRole : resolved?.senderRole || 'UMUM',
          senderIdentity: isFromUser ? m.senderIdentity : resolved?.senderIdentity || m.senderIdentity,
          lastMessage: m.text,
          lastMessageAt: m.timestamp,
          unreadAdminCount: unread,
        });
      } else {
        if (isFromUser) {
          existing.senderName = m.senderName;
          existing.senderRole = m.senderRole;
          if (m.senderIdentity) existing.senderIdentity = m.senderIdentity;
        }
        if (m.timestamp > existing.lastMessageAt) {
          existing.lastMessage = m.text;
          existing.lastMessageAt = m.timestamp;
        }
        existing.unreadAdminCount += unread;
      }
    });

    return Array.from(sessionMap.entries())
      .map(([sessionId, val]) => ({
        sessionId,
        senderId: val.senderId,
        senderName: val.senderName,
        senderRole: val.senderRole,
        senderIdentity: val.senderIdentity,
        lastMessage: val.lastMessage,
        lastMessageAt: val.lastMessageAt,
        unreadAdminCount: val.unreadAdminCount,
        status: 'OPEN' as const,
      }))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  }

  public getUnreadChatCountForAdmin(): number {
    if (!Array.isArray(this.state.chatPesan)) return 0;
    return this.state.chatPesan.filter((m) => m.recipient === 'ADMIN' && !m.isReadByAdmin).length;
  }

  public getUnreadChatCountForSession(sessionId: string): number {
    if (!Array.isArray(this.state.chatPesan)) return 0;
    return this.state.chatPesan.filter(
      (m) => m.sessionId === sessionId && m.recipient === 'USER' && !m.isReadByUser
    ).length;
  }

  public getServerRevision(): number {
    return this.stateRevision;
  }

  public async inspectorUpdateRecord(
    collectionKey: string,
    recordId: string,
    updatedRecord: Record<string, any>
  ): Promise<{ success: boolean; synced: boolean; error?: string }> {
    try {
      const nowIso = new Date().toISOString();
      const actor = this.state.currentUser;

      if (collectionKey === 'settings') {
        const nextVal = updatedRecord?.value;
        await this.updateSettings({ [recordId]: nextVal } as Partial<Settings>);
        return { success: true, synced: this.isServerConnected };
      }

      if (collectionKey === 'karyaSiswaGuru') {
        const list = Array.isArray(this.state.settings?.karyaSiswaGuru)
          ? [...this.state.settings.karyaSiswaGuru]
          : [];
        const idx = list.findIndex((item: any) => item?.id === recordId);
        if (idx === -1) return { success: false, synced: false, error: 'Data karya tidak ditemukan.' };
        list[idx] = { ...list[idx], ...updatedRecord, id: recordId, updatedAt: nowIso };
        await this.updateSettings({ karyaSiswaGuru: list }, { explicitKaryaUpdate: true });
        return { success: true, synced: this.isServerConnected };
      }

      if (collectionKey === 'ruangBacaCustomBooks') {
        const list = Array.isArray(this.state.settings?.ruangBacaCustomBooks)
          ? [...this.state.settings.ruangBacaCustomBooks]
          : [];
        const idx = list.findIndex((item: any) => item?.id === recordId);
        if (idx === -1) return { success: false, synced: false, error: 'Data e-book kustom tidak ditemukan.' };
        list[idx] = { ...list[idx], ...updatedRecord, id: recordId };
        await this.updateSettings({ ruangBacaCustomBooks: list });
        return { success: true, synced: this.isServerConnected };
      }

      const currentArr = (this.state as any)[collectionKey];
      if (!Array.isArray(currentArr)) {
        return { success: false, synced: false, error: `Tabel '${collectionKey}' tidak dikenali.` };
      }
      const idx = currentArr.findIndex((item: any) => String(item?.id) === String(recordId));
      if (idx === -1) {
        return { success: false, synced: false, error: `Rekaman '${recordId}' tidak ditemukan.` };
      }

      const nextArr = [...currentArr];
      nextArr[idx] = {
        ...nextArr[idx],
        ...updatedRecord,
        id: nextArr[idx].id,
        updatedAt: nowIso,
      };
      (this.state as any)[collectionKey] = nextArr;

      if (collectionKey !== 'logs') {
        const nextLogs = Array.isArray(this.state.logs) ? [...this.state.logs] : [];
        nextLogs.unshift({
          id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          timestamp: nowIso,
          userId: actor?.id || 'SYS',
          userName: actor?.nama || 'Admin',
          role: actor?.role || 'ADMIN',
          modul: 'INSPECTOR',
          aktivitas: 'EDIT_DATA',
          keterangan: `Edit rekaman ${recordId} pada tabel ${collectionKey} via Live Data Inspector`,
        });
        this.state.logs = nextLogs.slice(0, 500);
      }

      this.stateRevision += 1;
      this.lastLocalMutationTime = Date.now();
      this.saveToStorage(true);
      this.notifyListeners();

      let synced = false;
      try {
        const res = await fetch(`/api/db/${encodeURIComponent(collectionKey)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: nextArr }),
        });
        synced = res.ok;
      } catch {
        synced = false;
      }
      if (!synced) {
        synced = await this.pushToServer(false, false);
      } else {
        this.isServerConnected = true;
        this.lastServerSync = nowIso;
        void this.pushToServer(false, false);
      }
      return { success: true, synced };
    } catch (err: any) {
      return { success: false, synced: false, error: err?.message || 'Gagal memperbarui rekaman.' };
    }
  }

  public async inspectorDeleteRecords(
    collectionKey: string,
    recordIds: string[]
  ): Promise<{ success: boolean; deletedCount: number; synced: boolean; error?: string }> {
    try {
      const idSet = new Set(recordIds.map((id) => String(id)));
      if (idSet.size === 0) return { success: true, deletedCount: 0, synced: true };

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const actor = this.state.currentUser;

      if (collectionKey === 'settings') {
        return {
          success: false,
          deletedCount: 0,
          synced: false,
          error: 'Parameter pengaturan inti tidak dapat dihapus, silakan gunakan tombol Edit.',
        };
      }

      if (collectionKey === 'karyaSiswaGuru') {
        const prev = Array.isArray(this.state.settings?.karyaSiswaGuru)
          ? this.state.settings.karyaSiswaGuru
          : [];
        const next = prev.filter((item: any) => !idSet.has(String(item?.id)));
        const deletedCount = prev.length - next.length;
        if (deletedCount > 0) {
          const dr = { ...(this.state.deletedRecords || {}) };
          const karyaMap = { ...(dr.karya || {}) };
          idSet.forEach((id) => {
            karyaMap[id] = nowMs;
          });
          dr.karya = karyaMap;
          this.state.deletedRecords = dr;
          await this.updateSettings({ karyaSiswaGuru: next }, { explicitKaryaUpdate: true });
        }
        return { success: true, deletedCount, synced: this.isServerConnected };
      }

      if (collectionKey === 'ruangBacaCustomBooks') {
        const prev = Array.isArray(this.state.settings?.ruangBacaCustomBooks)
          ? this.state.settings.ruangBacaCustomBooks
          : [];
        const next = prev.filter((item: any) => !idSet.has(String(item?.id)));
        const deletedCount = prev.length - next.length;
        if (deletedCount > 0) {
          await this.updateSettings({ ruangBacaCustomBooks: next });
        }
        return { success: true, deletedCount, synced: this.isServerConnected };
      }

      const currentArr = (this.state as any)[collectionKey];
      if (!Array.isArray(currentArr)) {
        return {
          success: false,
          deletedCount: 0,
          synced: false,
          error: `Tabel '${collectionKey}' tidak dikenali.`,
        };
      }

      const nextArr = currentArr.filter((item: any) => !idSet.has(String(item?.id)));
      const deletedCount = currentArr.length - nextArr.length;
      if (deletedCount === 0) return { success: true, deletedCount: 0, synced: true };

      (this.state as any)[collectionKey] = nextArr;

      // Record tombstones so deleted items do not resurrect during SSE/Cloud merges
      const dr = { ...(this.state.deletedRecords || {}) };
      const colMap = { ...(dr[collectionKey] || {}) };
      idSet.forEach((id) => {
        colMap[id] = nowMs;
      });
      dr[collectionKey] = colMap;
      this.state.deletedRecords = dr;

      if (collectionKey !== 'logs') {
        const nextLogs = Array.isArray(this.state.logs) ? [...this.state.logs] : [];
        nextLogs.unshift({
          id: `LOG-${nowMs}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          timestamp: nowIso,
          userId: actor?.id || 'SYS',
          userName: actor?.nama || 'Admin',
          role: actor?.role || 'ADMIN',
          modul: 'INSPECTOR',
          aktivitas: 'HAPUS_DATA',
          keterangan: `Hapus ${deletedCount} rekaman dari tabel ${collectionKey} via Live Data Inspector`,
        });
        this.state.logs = nextLogs.slice(0, 500);
      }

      this.stateRevision += 1;
      this.lastLocalMutationTime = nowMs;
      this.saveToStorage(true);
      this.notifyListeners();

      let synced = false;
      try {
        const res = await fetch(`/api/db/${encodeURIComponent(collectionKey)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: nextArr }),
        });
        synced = res.ok;
      } catch {
        synced = false;
      }
      if (synced) {
        this.isServerConnected = true;
        this.lastServerSync = nowIso;
        void this.pushToServer(false, true);
      } else {
        synced = await this.pushToServer(false, true);
      }
      return { success: true, deletedCount, synced };
    } catch (err: any) {
      return {
        success: false,
        deletedCount: 0,
        synced: false,
        error: err?.message || 'Gagal menghapus rekaman.',
      };
    }
  }
}

export const db = new DatabaseService();
