export type UserRole = 'ADMIN' | 'PETUGAS' | 'PIMPINAN' | 'SISWA' | 'GURU' | 'TENDIK' | 'TAMU';

export interface User {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  email: string;
  status: 'AKTIF' | 'NONAKTIF';
  anggotaId?: string;
  nisNip?: string;
  nip?: string;
  nisn?: string;
  kelas?: string;
  password?: string;
  customPasswordChangedAt?: string;
  lastLogin?: string;
  createdAt: string;
}

export type JenisAnggota = 'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum';
export type StatusAnggota = 'AKTIF' | 'NONAKTIF' | 'BLOKIR';

export interface DataOrangTuaWali {
  nama?: string;
  tahunLahir?: string;
  jenjangPendidikan?: string;
  pekerjaan?: string;
  penghasilan?: string;
  nik?: string;
}

export interface Anggota {
  id: string; // AGT-000001
  nomorAnggota: string;
  nisNip: string;
  nisn?: string;
  nama: string;
  jenisAnggota: JenisAnggota;
  kelas?: string;
  noAbsen?: string;
  rombel?: string;
  jenisKelamin: 'L' | 'P';
  tempatLahir?: string;
  tanggalLahir: string;
  agama?: string;
  alamat: string;
  noHp: string;
  email: string;
  foto?: string;
  waliKelas?: string;
  guruBk?: string;
  tanggalDaftar: string;
  masaBerlaku: string;
  tahunAjaran?: string;
  status: StatusAnggota;
  keterangan?: string;
  // Data Lengkap Siswa (Dapodik Kolom H - BN)
  nik?: string;
  rt?: string;
  rw?: string;
  dusun?: string;
  kelurahan?: string;
  kecamatan?: string;
  kodePos?: string;
  jenisTinggal?: string;
  alatTransportasi?: string;
  telepon?: string;
  emailPribadi?: string;
  skhun?: string;
  penerimaKps?: string;
  noKps?: string;
  dataAyah?: DataOrangTuaWali;
  dataIbu?: DataOrangTuaWali;
  dataWali?: DataOrangTuaWali;
  rombelSaatIni?: string;
  noPesertaUn?: string;
  noSeriIjazah?: string;
  penerimaKip?: string;
  nomorKip?: string;
  namaDiKip?: string;
  nomorKks?: string;
  noRegistrasiAktaLahir?: string;
  bank?: string;
  nomorRekeningBank?: string;
  rekeningAtasNama?: string;
  layakPip?: string;
  alasanLayakPip?: string;
  kebutuhanKhusus?: string;
  sekolahAsal?: string;
  anakKe?: string;
  lintang?: string;
  bujur?: string;
  noKk?: string;
  beratBadan?: string;
  tinggiBadan?: string;
  lingkarKepala?: string;
  jumlahSaudaraKandung?: string;
  jarakRumahKm?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Pengarang {
  id: string;
  nama: string;
  asal?: string;
  keterangan?: string;
}

export interface Penerbit {
  id: string;
  nama: string;
  kota?: string;
  keterangan?: string;
}

export interface Kategori {
  id: string;
  nama: string;
  kode: string;
}

export interface Subjek {
  id: string;
  nama: string;
  kodeDdc: string;
}

export interface Rak {
  id: string;
  kodeRak: string;
  namaRak: string;
  lokasi: string;
  keterangan?: string;
}

export interface Kelas {
  id: string;
  namaKelas: string;
  tingkat: string;
  jurusan: string;
  waliKelas?: string;
}

export interface Buku {
  id: string; // BK-000001
  isbn: string;
  judul: string;
  subjudul?: string;
  pengarangId: string;
  penerbitId: string;
  tahunTerbit: number;
  edisi?: string;
  bahasa: string;
  kategoriId: string;
  subjekId: string;
  klasifikasiDdc: string;
  deskripsiFisik?: string;
  jumlahHalaman?: number;
  coverUrl?: string;
  coverSource?: string;
  infoLocked?: boolean;
  infoLockedAt?: string;
  infoLockedBy?: string;
  sumber: string;
  harga: number;
  keterangan?: string;
  status: 'TERSEDIA' | 'DIPINJAM' | 'HABIS';
  createdAt: string;
  updatedAt: string;
}

export type StatusEksemplar = 'TERSEDIA' | 'DIPINJAM' | 'HILANG' | 'RUSAK' | 'DIPERBAIKI' | 'DIKELUARKAN';
export type KondisiBuku = 'BAIK' | 'RUSAK RINGAN' | 'RUSAK BERAT' | 'HILANG';

export interface Eksemplar {
  id: string; // EXP-000001
  bukuId: string;
  nomorInduk: string;
  barcode: string;
  rakId: string;
  tahunPengadaan: number;
  sumberPengadaan: string;
  harga: number;
  kondisi: KondisiBuku;
  status: StatusEksemplar;
  keterangan?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PeminjamanItem {
  idDetail: string;
  eksemplarId: string;
  bukuId: string;
  judul: string;
  barcode: string;
  tanggalPinjam: string;
  tanggalJatuhTempo: string;
  tanggalKembali?: string;
  status: 'DIPINJAM' | 'KEMBALI' | 'TERLAMBAT' | 'HILANG';
  jumlahPerpanjangan: number;
  denda: number;
  catatan?: string;
}

export interface Peminjaman {
  id: string; // PJ-20260925-0001
  nomorPeminjaman: string;
  anggotaId: string;
  namaAnggota: string;
  nomorAnggota: string;
  nisNip: string;
  kelas?: string;
  tanggalPinjam: string;
  tanggalJatuhTempo: string;
  jumlahBuku: number;
  status: 'AKTIF' | 'SELESAI' | 'TERLAMBAT';
  petugasId: string;
  petugasNama: string;
  catatan?: string;
  items: PeminjamanItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface Pengembalian {
  id: string; // KB-20260925-0001
  nomorPengembalian: string;
  peminjamanId: string;
  eksemplarId: string;
  barcode: string;
  judulBuku: string;
  anggotaId: string;
  namaAnggota: string;
  tanggalKembali: string;
  keterlambatanHari: number;
  dendaTerlambat: number;
  dendaKerusakan: number;
  totalDenda: number;
  statusDenda: 'LUNAS' | 'BELUM LUNAS' | 'TIDAK ADA';
  petugasId: string;
  petugasNama: string;
  kondisiBuku: KondisiBuku;
  catatan?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Denda {
  id: string; // DND-20260925-0001
  nomorDenda: string;
  peminjamanId: string;
  pengembalianId?: string;
  anggotaId: string;
  namaAnggota: string;
  jenisDenda: 'KETERLAMBATAN' | 'RUSAK' | 'HILANG';
  jumlahHari: number;
  besarDenda: number;
  dendaDibayar: number;
  sisaDenda: number;
  status: 'BELUM LUNAS' | 'SEBAGIAN' | 'LUNAS';
  tanggalDenda: string;
  tanggalBayar?: string;
  petugasId: string;
  petugasNama: string;
  keterangan?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Kunjungan {
  id: string; // KJ-20260925-0001
  nomorKunjungan: string;
  tanggal: string; // YYYY-MM-DD
  waktuMasuk: string; // HH:mm:ss
  anggotaId?: string;
  nomorAnggota?: string;
  nama: string;
  jenisKelamin?: 'L' | 'P';
  kelas?: string;
  asalInstansi?: string;
  noHp?: string;
  jenisPengunjung: JenisAnggota;
  keperluan: string;
  createdAt: string;
  sumberData?: 'web' | 'embed';
}

export interface LogAktivitas {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: UserRole;
  aktivitas: string;
  modul: string;
  idData?: string;
  keterangan: string;
}

export type StatusRequestBuku = 'MENUNGGU' | 'DISETUJUI' | 'DALAM_PENGADAAN' | 'TERSEDIA' | 'DITOLAK';

export interface RequestBuku {
  id: string; // REQ-20261008-0001
  nomorRequest: string;
  judulBuku: string;
  pengarang?: string;
  penerbit?: string;
  isbn?: string;
  kategoriUsulan?: string;
  coverUrl?: string;
  alasanUsulan: string;
  namaPengusul: string;
  identitasPengusul: string; // NIS / NIP / No. Anggota / Umum
  jenisPengusul: JenisAnggota;
  kelasJabatan?: string;
  kelasAtauJabatan?: string;
  nomorIdentitas?: string;
  jenisPemustaka?: string;
  sumberRequest?: string;
  tanggal?: string;
  waktu?: string;
  tahunTerbit?: string;
  diprosesOleh?: string;
  tanggalDiproses?: string;
  noHp?: string;
  anggotaId?: string;
  status: StatusRequestBuku;
  catatanPetugas?: string;
  ditindaklanjutiOleh?: string;
  createdAt: string;
  updatedAt: string;
}

export type JenisFeedbackLayanan = 'RATING' | 'APRESIASI' | 'SARAN' | 'KRITIK';
export type StatusFeedbackLayanan = 'BARU' | 'DITINDAKLANJUTI' | 'SELESAI';

export interface FeedbackLayanan {
  id: string; // FB-20261230-0001
  nomorFeedback: string;
  nama: string;
  anonim?: boolean;
  namaAsli?: string;
  kelasUnitAsli?: string;
  userIdAsli?: string;
  kategoriPemustaka: JenisAnggota;
  kelasUnit?: string;
  anggotaId?: string;
  rating: number; // 1..5
  aspek: string;
  jenis: JenisFeedbackLayanan;
  pesan: string;
  status: StatusFeedbackLayanan;
  tanggapanPetugas?: string;
  ditanggapiOleh?: string;
  ditanggapiAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type StatusReservasiBuku =
  | 'MENUNGGU'
  | 'SIAP_DIAMBIL'
  | 'DIPINJAM'
  | 'BATAL'
  | 'KADALUARSA'
  | 'MENUNGGU_ANTREAN'
  | 'SELESAI_DIPINJAM';

export interface ReservasiBuku {
  id: string; // RSV-20261009-0001
  nomorReservasi: string;
  kodeAntrean?: string;
  bukuId: string;
  judulBuku: string;
  pengarang?: string;
  klasifikasiDdc?: string;
  isbn?: string;
  coverUrl?: string;
  eksemplarId?: string;
  barcode?: string;
  barcodeSiapDiambil?: string;
  anggotaId: string;
  nomorAnggota: string;
  nisNip: string;
  namaAnggota: string;
  jenisAnggota: JenisAnggota;
  kelas?: string;
  kelasJabatan?: string;
  noHp?: string;
  tanggalReservasi: string; // YYYY-MM-DD
  estimasiTersedia?: string; // YYYY-MM-DD (tanggal jatuh tempo terdekat dari peminjam saat ini)
  batasAmbil?: string; // YYYY-MM-DD (batas waktu pengambilan setelah buku tersedia)
  urutanAntrean: number;
  status: StatusReservasiBuku;
  catatanPemustaka?: string;
  catatanPetugas?: string;
  createdAt: string;
  updatedAt: string;
}

export type SignatureAlignMode = 'left' | 'center' | 'right' | 'justify' | 'around';
export type SignatureTextAlign = 'left' | 'center' | 'right';

export interface PejabatPenandatangan {
  id: string; // 'petugas_1' | 'petugas_2' | 'petugas_3'
  jabatan: string;
  nama: string;
  nip: string;
  ttdUrl?: string;
  stempelUrl?: string;
  aktifDiSurat?: boolean;
  tampilkanTtd?: boolean;
  tampilkanStempel?: boolean;
  ttdUkuran?: number; // px height default 64 (range 24 - 240)
  ttdOffsetX?: number; // px horizontal offset default 0
  ttdOffsetY?: number; // px vertical offset default 0
  stempelUkuran?: number; // px height default 72 (range 24 - 360)
  stempelOffsetX?: number; // px horizontal offset default -28
  stempelOffsetY?: number; // px vertical offset default 0
  blockOffsetX?: number; // px free drag X for entire signature block
  blockOffsetY?: number; // px free drag Y for entire signature block
}

export type SocialMediaPlatform =
  | 'whatsapp'
  | 'telepon'
  | 'instagram'
  | 'facebook'
  | 'youtube'
  | 'tiktok'
  | 'twitter'
  | 'telegram'
  | 'threads'
  | 'website'
  | 'email';

export interface PublikSocialMediaItem {
  id: string;
  platform: SocialMediaPlatform;
  label: string;
  url?: string;
}

export interface PublikInfoItem {
  id: string;
  judul: string;
  isi: string;
}

export interface Settings {
  namaSekolah: string;
  namaPerpustakaan: string;
  tagline: string;
  npsn?: string;
  npp?: string;
  alamat: string;
  telepon: string;
  email: string;
  website: string;
  logoUrl: string;
  siteIconUrl?: string; // URL atau base64 icon website (Favicon & Browser Tab Icon)
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  jabatanKepalaSekolah?: string;
  ttdKepalaSekolahUrl?: string;
  stempelKepalaSekolahUrl?: string;
  kepsekAktifDiSurat?: boolean;
  kepsekTampilkanTtd?: boolean;
  kepsekTampilkanStempel?: boolean;
  kepsekTtdUkuran?: number;
  kepsekTtdOffsetX?: number;
  kepsekTtdOffsetY?: number;
  kepsekStempelUkuran?: number;
  kepsekStempelOffsetX?: number;
  kepsekStempelOffsetY?: number;
  kepsekBlockOffsetX?: number;
  kepsekBlockOffsetY?: number;
  kepalaPerpustakaan: string;
  nipKepalaPerpustakaan: string;
  jabatanKepalaPerpustakaan?: string;
  ttdKepalaPerpustakaanUrl?: string;
  stempelKepalaPerpustakaanUrl?: string;
  kepalaPerpusAktifDiSurat?: boolean;
  kepalaPerpusTampilkanTtd?: boolean;
  kepalaPerpusTampilkanStempel?: boolean;
  kepalaPerpusTtdUkuran?: number;
  kepalaPerpusTtdOffsetX?: number;
  kepalaPerpusTtdOffsetY?: number;
  kepalaPerpusStempelUkuran?: number;
  kepalaPerpusStempelOffsetX?: number;
  kepalaPerpusStempelOffsetY?: number;
  kepalaPerpusBlockOffsetX?: number;
  kepalaPerpusBlockOffsetY?: number;
  pustakawan: string;
  nipPustakawan: string;
  petugasPenandatangan?: PejabatPenandatangan[];
  suratTampilkanTtdDigital?: boolean;
  suratTampilkanStempelDigital?: boolean;
  suratTtdAlign?: SignatureAlignMode;
  suratTtdTextAlign?: SignatureTextAlign;
  lamaPeminjamanHari: number;
  maksimalBukuPinjam: number;
  tarifDendaPerHari: number;
  toleransiKeterlambatanHari: number;
  maksimalPerpanjangan: number;
  dendaBukuRusak: number;
  dendaBukuHilang: number;
  formatNomorAnggota: string;
  formatNomorTransaksi: string;
  formatBarcode: string;
  googleSheetsUrl?: string;
  googleAppsScriptUrl?: string;
  // Kustomisasi Kop Surat Resmi & Logo
  kopInstansiAtas?: string;
  kopDinas?: string;
  kopNamaSekolah?: string;
  kopSubUnit?: string;
  kopAlamat?: string;
  kopKontak?: string;
  kopWebsite?: string;
  kopEmail?: string;
  kopLogoKiriUrl?: string;
  kopLogoKananUrl?: string;
  kopTampilkanLogoKiri?: boolean;
  kopTampilkanLogoKanan?: boolean;
  kopTampilkanSubUnit?: boolean;
  // Kustomisasi Informasi & Desain Kartu Tanda Anggota (KTA)
  ktaHeaderSekolah?: string;
  ktaHeaderPerpus?: string;
  ktaTagline?: string;
  ktaInisialLogo?: string;
  ktaLogoUrl?: string;
  ktaLogoPemprovUrl?: string;
  ktaLogoOsisUrl?: string;
  ktaGunakanLogoWeb?: boolean;
  ktaKotaTitimangsa?: string;
  ktaJabatanPenandatangan?: string;
  ktaNamaPenandatangan?: string;
  ktaNipPenandatangan?: string;
  // Pengaturan TTD & Stempel Kartu Perpustakaan (KTA)
  ktaPerpusTtdUrl?: string;
  ktaPerpusStempelUrl?: string;
  ktaPerpusTampilkanTtd?: boolean;
  ktaPerpusTampilkanStempel?: boolean;
  ktaPerpusTtdUkuran?: number;
  ktaPerpusTtdOffsetX?: number;
  ktaPerpusTtdOffsetY?: number;
  ktaPerpusTtdAlign?: 'left' | 'center';
  ktaPerpusBioOffsetX?: number;
  ktaPerpusBioOffsetY?: number;
  ktaPerpusQrOffsetX?: number;
  ktaPerpusQrOffsetY?: number;
  ktaPerpusStempelUkuran?: number;
  ktaPerpusStempelOffsetX?: number;
  ktaPerpusStempelOffsetY?: number;
  // Pengaturan TTD & Stempel Kartu OSIS Siswa
  ktaOsisJabatanPenandatangan?: string;
  ktaOsisNamaPenandatangan?: string;
  ktaOsisNipPenandatangan?: string;
  ktaOsisTtdUrl?: string;
  ktaOsisStempelUrl?: string;
  ktaOsisTampilkanTtd?: boolean;
  ktaOsisTampilkanStempel?: boolean;
  ktaOsisTtdUkuran?: number;
  ktaOsisTtdOffsetX?: number;
  ktaOsisTtdOffsetY?: number;
  ktaOsisStempelUkuran?: number;
  ktaOsisStempelOffsetX?: number;
  ktaOsisStempelOffsetY?: number;
  // Pengaturan TTD & Stempel Kartu ID Card (Guru / Karyawan)
  ktaIdCardJabatanPenandatangan?: string;
  ktaIdCardNamaPenandatangan?: string;
  ktaIdCardNipPenandatangan?: string;
  ktaIdCardTtdUrl?: string;
  ktaIdCardStempelUrl?: string;
  ktaIdCardTampilkanTtd?: boolean;
  ktaIdCardTampilkanStempel?: boolean;
  ktaIdCardTampilkanTtdDepan?: boolean;
  ktaIdCardTtdUkuran?: number;
  ktaIdCardTtdOffsetX?: number;
  ktaIdCardTtdOffsetY?: number;
  ktaIdCardStempelUkuran?: number;
  ktaIdCardStempelOffsetX?: number;
  ktaIdCardStempelOffsetY?: number;
  // Pengaturan Isian Teks & Ukuran Elemen Kartu (Kartu Perpus, Kartu OSIS, Kartu ID)
  ktaOsisInstansiAtas?: string;
  ktaOsisDinas?: string;
  ktaOsisAlamatSekolah?: string;
  ktaOsisKontakSekolah?: string;
  ktaOsisTeksBerlaku?: string;
  ktaOsisUkuranTeksHeader?: number;
  ktaOsisUkuranTeksBiodata?: number;
  ktaOsisUkuranFoto?: number;
  ktaIdCardInstansiBaris1?: string;
  ktaIdCardInstansiBaris2?: string;
  ktaIdCardPitaTeks?: string;
  ktaIdCardUkuranTeksHeader?: number;
  ktaIdCardUkuranTeksPita?: number;
  ktaIdCardUkuranTeksNama?: number;
  ktaIdCardUkuranFoto?: number;
  ktaPerpusUkuranTeksHeader?: number;
  ktaPerpusUkuranTeksBiodata?: number;
  ktaPerpusUkuranFoto?: number;
  ktaJudulTataTertib?: string;
  ktaTataTertib?: string[];
  ktaTeksFooter?: string;
  ktaWarnaTema?: string;
  ktaTemplate?: 'klasik' | 'modern' | 'minimalis' | 'emas' | 'vertikal' | 'osis_siswa' | 'id_guru_disdikbud';
  ktaUkuranKartu?: 'cr80' | 'id2' | 'b4_badge';
  ktaSusunanCetak?: 'perpus_depan_belakang' | 'atas_bawah' | 'depan_saja';
  ktaSumberBarcode?: 'nisNip' | 'nomorAnggota' | 'nisn';
  ktaModeKode?: 'barcode_dan_qr' | 'qr_saja' | 'barcode_saja';
  ktaTampilkanQrCode?: boolean;
  ktaBgImageUrl?: string;
  ktaTampilkanFoto?: boolean;
  ktaTampilkanNomorAnggota?: boolean;
  ktaTampilkanMasaBerlaku?: boolean;
  ktaTampilkanWatermark?: boolean;
  // Kustomisasi Logo Web & Informasi Display Publik
  webLogoUrl?: string;
  publikPengumumanRunning?: string;
  publikTampilkanRunningText?: boolean;
  publikHeroBadge?: string;
  publikTampilkanHeroBadge?: boolean;
  publikHeroJudul?: string;
  publikHeroSubjudul?: string;
  publikHeroDeskripsi?: string;
  publikHeroCaption?: string;
  publikHeroBgUrl?: string;
  publikHeroBgPosition?: 'kanan' | 'tengah' | 'atas';
  publikHeroOverlay?: 'terang' | 'sedang' | 'gelap';
  publikHeroShowSearch?: boolean;
  publikHeroCtaUtamaLabel?: string;
  publikHeroCtaKeduaLabel?: string;
  publikAboutImgUrl?: string;
  publikJamLayanan?: string;
  publikJamLayananDetail?: string;
  publikSambutan?: string;
  publikWhatsappHelpdesk?: string;
  publikTelepon?: string;
  publikInstagram?: string;
  publikFacebook?: string;
  publikYoutube?: string;
  publikTiktok?: string;
  publikTwitter?: string;
  publikTelegram?: string;
  publikMedsosList?: PublikSocialMediaItem[];
  publikTataTertib?: string[];
  publikTataTertibItems?: PublikInfoItem[];
  publikInformasiTambahan?: PublikInfoItem[];
  // Pengaturan Ruang Baca Virtual (SIBI Kemendikdasmen, SMAN 2 PPU, UI Medan, Rowland Pasaribu & E-Book Sekolah)
  ruangBacaAktif?: boolean;
  ruangBacaWajibLogin?: boolean;
  ruangBacaJudul?: string;
  ruangBacaSubjudul?: string;
  ruangBacaSumberUrl?: string;
  ruangBacaJenjangDefault?: 'SMA_SMK' | 'DBUKU_ISPARMO' | 'SEJARAH_INDONESIA' | 'EBOOK_SUNNAH' | 'SMADA' | 'UIMEDAN' | 'ROWLAND' | 'NONTEKS' | 'SMP' | 'SD' | 'ALL';
  ruangBacaIzinkanBaca?: boolean;
  ruangBacaIzinkanUnduh?: boolean;
  ruangBacaTampilkanLinkSibi?: boolean;
  ruangBacaDefaultViewer?: 'gview' | 'native' | 'pdfjs' | 'proxy' | 'text';
  ruangBacaCustomBooks?: CustomEbookRuangBaca[];
  ruangBacaBookOverrides?: Record<string, Partial<CustomEbookRuangBaca>>;
  ruangBacaHiddenBookIds?: string[];
  ruangBacaCoverOverrides?: Record<string, string>;
  ruangBacaExternalSources?: Array<{
    id: string;
    name: string;
    url: string;
    totalBooks?: number;
    lastSync?: number;
    category?: string;
    autoSync?: boolean;
    notes?: string;
  }>;
  ruangBacaReadStats?: Record<string, RuangBacaBookStat>;
  ruangBacaReadLogs?: RuangBacaReadLog[];
  // Pengaturan Voice Over Buku Tamu & Presensi Kunjungan
  bukuTamuVoiceConfig?: BukuTamuVoiceConfig;
  // Pengaturan Tampilan Buku Tamu Publik (Bawaan Web vs Sematan Eksternal)
  bukuTamuMode?: 'bawaan' | 'embed' | 'keduanya';
  bukuTamuEmbedUrl?: string;
  bukuTamuEmbedDataUrl?: string;
  bukuTamuEmbedJudul?: string;
  bukuTamuEmbedDeskripsi?: string;
  bukuTamuEmbedTinggi?: number;
  // Sinkronisasi 2 Arah Buku Tamu Bawaan Web (Tarik & Kirim ke Google Apps Script)
  bukuTamuGasUrl?: string;
  bukuTamuGasAutoSync?: boolean;
  // Sinkronisasi 2 Arah Sirkulasi (Peminjaman, Pengembalian, Denda) dengan Google Apps Script
  sirkulasiGasUrl?: string;
  sirkulasiGasToken?: string;
  sirkulasiGasAutoSync?: boolean;
  // Integrasi Penyimpanan & Pencadangan Otomatis (Auto-Backup) Google Drive
  googleDriveFolderId?: string;
  googleDriveFolderUrl?: string;
  googleDriveAutoBackup?: boolean;
  googleDriveAutoOrganize?: boolean;
  googleDriveLastSyncAt?: string;
  googleDriveLastBackupFile?: string;
  googleDriveLastBackupFileId?: string;
  // Pengaturan Galeri Karya Siswa & Guru (Buku/PDF + Embed Video)
  karyaAktif?: boolean;
  karyaJudul?: string;
  karyaSubjudul?: string;
  karyaAutoPublish?: boolean;
  karyaAllowAllSubmit?: boolean;
  karyaAllowSubmitUserIds?: string[];
  karyaAllowDownloadUserIds?: string[];
  karyaSiswaGuru?: KaryaSiswaGuru[];
  karyaPublishedCount?: number;
  // Visibilitas Menu Navigasi Atas & Kartu Layanan Beranda di Portal Publik (default: semua tayang)
  portalMenuVisibility?: PortalMenuVisibility;
  portalHeroCardVisibility?: PortalHeroCardVisibility;
  // Sinkronisasi Dua Arah Draft (Editor) <-> Public (Single Source of Truth)
  publikHeroFormat?: PortalTextFormat;
  publikAboutEyebrow?: string;
  publikAboutJudul?: string;
  publikAboutSubjudul?: string;
  publikAboutDeskripsi?: string;
  publikIsPublished?: boolean;
  publikContentRevision?: number;
  publikContentUpdatedAt?: number;
  publikContentUpdatedBy?: string;
  portalContentEditorUserIds?: string[];
  publikPublishedSnapshot?: Record<string, any>;
  _settingsUpdatedAt?: number;
  _guruStaffPhotoSyncVersion?: number;
  _siswaDapodikSyncVersion?: number;
}

export interface PortalTextFormat {
  align?: 'left' | 'center' | 'right';
  heroTitleSize?: 'normal' | 'large' | 'xlarge';
  heroTitleBold?: boolean;
  heroTitleItalic?: boolean;
  aboutAlign?: 'left' | 'center';
  announcementTheme?: 'blue' | 'amber' | 'emerald' | 'rose';
}

export type PortalContentSyncState =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'synced'
  | 'conflict'
  | 'error';

export interface PortalContentSyncStatus {
  state: PortalContentSyncState;
  message: string;
  revision: number;
  updatedAt: number | null;
  updatedBy: string | null;
  cloudSynced: boolean;
}

export interface PortalMenuVisibility {
  beranda?: boolean;
  opac?: boolean;
  ruangbaca?: boolean;
  karya?: boolean;
  bukutamu?: boolean;
  cekpinjam?: boolean;
  requestbuku?: boolean;
  kritiksaran?: boolean;
  jejaring?: boolean;
  info?: boolean;
}

export interface PortalHeroCardVisibility {
  opac?: boolean;
  ruangbaca?: boolean;
  anggota?: boolean;
  bukutamu?: boolean;
  jejaring?: boolean;
  karya?: boolean;
  cekpinjam?: boolean;
  requestbuku?: boolean;
  kritiksaran?: boolean;
  info?: boolean;
}

export type KaryaMediaType = 'BUKU_PDF' | 'VIDEO_EMBED' | 'TAUTAN_KARYA';
export type KaryaCreatorRole = 'SISWA' | 'GURU' | 'PPL_MAGANG' | 'LAINNYA';

export interface KaryaSiswaGuru {
  id: string;
  judul: string;
  penulis: string;
  peranPenulis: KaryaCreatorRole;
  peranPenulisLabel?: string;
  kelasAtauMapel?: string;
  kelas?: string;
  mataPelajaran?: string;
  instansi?: string;
  namaPembimbing?: string;
  tipeMedia: KaryaMediaType;
  kategori: string;
  mediaUrl: string;
  coverUrl?: string;
  aspectRatio?: string;
  videoWidth?: number;
  videoHeight?: number;
  deskripsi?: string;
  tahun?: string;
  status: 'TERBIT' | 'MENUNGGU';
  featured?: boolean;
  views?: number;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
  createdByUserId?: string;
}

export type VoicePersonaPreset =
  | 'wanita_ramah'
  | 'pria_wibawa'
  | 'ceria_enerjik'
  | 'formal_pustakawan'
  | 'robot_futuristik'
  | 'custom';

export type GreetingTemplateKey =
  | 'standar'
  | 'hangat'
  | 'motivasi'
  | 'singkat'
  | 'custom';

export type ChimeSoundKey =
  | 'modern'
  | 'klasik'
  | 'digital'
  | 'soft'
  | 'none';

export interface BukuTamuVoiceConfig {
  enabled: boolean;
  persona: VoicePersonaPreset;
  voiceURI?: string;
  rate: number;
  pitch: number;
  volume: number;
  templateKey: GreetingTemplateKey;
  customTemplate?: string;
  chimeSound: ChimeSoundKey;
}

export interface RuangBacaReadLog {
  id: string;
  bookId: string;
  bookTitle: string;
  category?: string;
  ddc?: string;
  accessedAt: string;
  readerName?: string;
  readerRole?: string;
}

export interface RuangBacaBookStat {
  bookId: string;
  bookTitle: string;
  readCount: number;
  lastReadAt: string;
  ddc?: string;
  category?: string;
  coverImage?: string;
}

export interface CustomEbookRuangBaca {
  id: string;
  title: string;
  writer: string;
  publisher: string;
  published_year: string;
  level: string;
  class: string;
  category: string;
  book_type: 'buku_siswa' | 'buku_guru' | 'umum';
  isbn: string;
  image: string;
  attachment: string;
  sibiUrl?: string;
  sourceUrl?: string;
  externalWebSource?: string;
  importedAt?: number;
  description?: string;
  ddc?: string;
  accessCount?: number;
  lastReadAt?: string;
}

export interface UlasanBuku {
  id: string;
  bukuId: string;
  anggotaId: string;
  nomorAnggota: string;
  namaAnggota: string;
  kelas?: string;
  rating: number; // 1 - 5
  komentar: string;
  tanggal: string; // YYYY-MM-DD
  createdAt: string;
}

export interface ChatPesan {
  id: string; // MSG-20261024-0001
  sessionId: string; // Identifier per percakapan (userId atau guestId)
  senderId: string;
  senderName: string;
  senderRole: UserRole | 'UMUM';
  senderIdentity?: string; // NIS / NIP / No. Anggota / HP
  text: string;
  recipient: 'ADMIN' | 'AI' | 'USER';
  timestamp: string; // ISO 8601 string
  isReadByAdmin?: boolean;
  isReadByUser?: boolean;
  isAiGenerated?: boolean;
  aiModel?: string;
}

export interface ChatSession {
  sessionId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole | 'UMUM';
  senderIdentity?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadAdminCount: number;
  status: 'OPEN' | 'RESOLVED';
}


