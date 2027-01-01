import { UserRole } from '../types';

export type SystemPermission =
  | 'book_management'     // Book management: book collection, exemplars, barcode printing, stock opname
  | 'member_management'   // Member management: member directory, add/edit members, ID cards, clearance letters
  | 'circulation'         // Circulation: loan processing, return, renewals, fines, reservation queue management
  | 'reporting'           // Reporting: circulation reports, visitor stats, fine reports, exports
  | 'settings'            // Settings: library configuration, user accounts, system logs, backups
  | 'view_catalog'        // OPAC Catalog: search & view book details
  | 'reserve_books'       // Book reservation: reserve books when all copies are borrowed
  | 'view_own_loans'      // Self-service: view own active loans, loan history, and extensions
  | 'manage_visits'       // Visitor presence: kiosk check-in & daily visitor view
  | 'admin_kunjungan'     // Administrative visit management: edit, delete, bulk delete, import visits (Admin only)
  | 'manage_portal_content'; // Edit & publish Portal Publik / Draft content (Admin or allowlisted editors)

export interface PermissionDefinition {
  id: SystemPermission;
  name: string;
  category: 'Core' | 'Circulation' | 'Administration' | 'Patron';
  description: string;
}

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  {
    id: 'book_management',
    name: 'Manajemen Koleksi Buku',
    category: 'Core',
    description: 'Menambah, mengedit, menghapus buku, nomor barcode eksemplar, dan stock opname fisik.',
  },
  {
    id: 'member_management',
    name: 'Manajemen Data Anggota',
    category: 'Core',
    description: 'Mengelola biodata anggota perpustakaan, pencetakan KTA, dan surat bebas pustaka.',
  },
  {
    id: 'circulation',
    name: 'Sirkulasi Peminjaman & Pengembalian',
    category: 'Circulation',
    description: 'Memproses transaksi pinjam, kembali, perpanjang, denda, dan antrean reservasi buku.',
  },
  {
    id: 'reporting',
    name: 'Pelaporan & Statistik',
    category: 'Circulation',
    description: 'Mengakses rekapitulasi data, grafik statistik, dan ekspor laporan ke Excel/CSV/PDF.',
  },
  {
    id: 'settings',
    name: 'Pengaturan Sistem & Pengguna',
    category: 'Administration',
    description: 'Mengonfigurasi identitas perpus, kop surat, akun pengguna, hak akses, dan log sistem.',
  },
  {
    id: 'view_catalog',
    name: 'Pencarian Katalog OPAC',
    category: 'Patron',
    description: 'Mencari buku, memeriksa ketersediaan eksemplar, dan membaca sinopsis buku.',
  },
  {
    id: 'reserve_books',
    name: 'Reservasi & Pemesanan Buku',
    category: 'Patron',
    description: 'Memesan antrean buku ketika seluruh eksemplar sedang dipinjam pemustaka lain.',
  },
  {
    id: 'view_own_loans',
    name: 'Layanan Mandiri & Riwayat Pribadi',
    category: 'Patron',
    description: 'Melihat status peminjaman pribadi, kartu digital, dan perpanjangan mandiri.',
  },
  {
    id: 'manage_visits',
    name: 'Presensi Kunjungan Pemustaka',
    category: 'Core',
    description: 'Mencatat kehadiran pengunjung dan melihat rekapitulasi kunjungan harian.',
  },
  {
    id: 'admin_kunjungan',
    name: 'Kelola / Edit / Hapus Kunjungan (Khusus Admin)',
    category: 'Administration',
    description: 'Mengedit riwayat, menghapus data kunjungan, bulk delete, dan impor presensi.',
  },
];

/**
 * Role Permissions Matrix
 * - Admin: Full access across book management, member management, circulation, reporting, and settings.
 * - Librarian (Petugas): Book management, member management, circulation, reporting, visits. NO settings/user accounts.
 * - Student (Siswa): Catalog search, book reservation when copies are borrowed, personal loans & history.
 */
export const ROLE_PERMISSIONS: Record<UserRole, SystemPermission[]> = {
  ADMIN: [
    'book_management',
    'member_management',
    'circulation',
    'reporting',
    'settings',
    'view_catalog',
    'reserve_books',
    'view_own_loans',
    'manage_visits',
    'admin_kunjungan',
    'manage_portal_content',
  ],
  PETUGAS: [
    'book_management',
    'member_management',
    'circulation',
    'reporting',
    'view_catalog',
    'reserve_books',
    'manage_visits',
    // Strictly NO 'settings' and NO 'admin_kunjungan'
  ],
  PIMPINAN: [
    'reporting',
    'view_catalog',
    'manage_visits',
  ],
  SISWA: [
    'view_catalog',
    'reserve_books',
    'view_own_loans',
  ],
  GURU: [
    'view_catalog',
    'reserve_books',
    'view_own_loans',
  ],
  TENDIK: [
    'view_catalog',
    'reserve_books',
    'view_own_loans',
  ],
  TAMU: [
    'view_catalog',
    'reserve_books',
    'view_own_loans',
  ],
};

export type AdminNavTabKey =
  | 'dashboard'
  | 'koleksi'
  | 'anggota'
  | 'sirkulasi'
  | 'chat-admin'
  | 'kunjungan'
  | 'ruang-baca'
  | 'karya-siswa-guru'
  | 'request-buku'
  | 'kritik-saran'
  | 'stock-opname'
  | 'bebas-pustaka'
  | 'barcode'
  | 'kartu-anggota'
  | 'laporan'
  | 'import-export'
  | 'pengaturan'
  | 'pengguna'
  | 'logs'
  | 'gas-code';

export const ADMIN_TAB_TITLES: Record<AdminNavTabKey, string> = {
  dashboard: 'Dashboard Statistik Perpustakaan',
  koleksi: 'Koleksi Buku & Eksemplar Fisik',
  anggota: 'Data Anggota Perpustakaan',
  sirkulasi: 'Sirkulasi (Peminjaman & Pengembalian)',
  'chat-admin': 'Chat & Bantuan Pemustaka',
  kunjungan: 'Presensi Kunjungan Pemustaka',
  'ruang-baca': 'Ruang Baca Virtual',
  'karya-siswa-guru': 'Karya Siswa & Guru',
  'request-buku': 'Request / Usulan Buku Pemustaka',
  'kritik-saran': 'Rating Pelayanan, Kritik & Saran',
  'stock-opname': 'Stock Opname Barcode Koleksi',
  'bebas-pustaka': 'Surat Keterangan Bebas Pustaka',
  barcode: 'Barcode & Label Buku',
  'kartu-anggota': 'Cetak Kartu Anggota (KTA)',
  laporan: 'Laporan Sirkulasi & Statistik',
  'import-export': 'Import & Backup Data',
  pengaturan: 'Pengaturan Perpustakaan',
  pengguna: 'Kelola Pengguna & Hak Akses',
  logs: 'Log Aktivitas Sistem',
  'gas-code': 'Cek Database Google & Cloud',
};

export function canAccessAdminTab(
  role: UserRole | undefined,
  tab: AdminNavTabKey,
  options?: { ruangBacaAktif?: boolean }
): boolean {
  if (!role) return false;
  switch (tab) {
    case 'dashboard':
      return role === 'ADMIN' || role === 'PETUGAS' || role === 'PIMPINAN';
    case 'koleksi':
    case 'stock-opname':
    case 'barcode':
      return hasPermission(role, 'book_management');
    case 'anggota':
    case 'kartu-anggota':
    case 'bebas-pustaka':
      return hasPermission(role, 'member_management');
    case 'sirkulasi':
    case 'chat-admin':
      return hasPermission(role, 'circulation');
    case 'laporan':
      return hasPermission(role, 'reporting');
    case 'pengaturan':
    case 'pengguna':
    case 'logs':
    case 'import-export':
    case 'gas-code':
      return hasPermission(role, 'settings');
    case 'kunjungan':
      return hasPermission(role, 'manage_visits');
    case 'ruang-baca':
      // Admin & Petugas always retain access so Ruang Baca can be managed/re-enabled; Pimpinan follows visibility toggle.
      if (role === 'PIMPINAN' && options?.ruangBacaAktif === false) return false;
      return hasPermission(role, 'view_catalog');
    case 'karya-siswa-guru':
      return hasPermission(role, 'view_catalog');
    case 'request-buku':
    case 'kritik-saran':
      return hasPermission(role, 'view_catalog');
    default:
      return false;
  }
}

export function hasPermission(role: UserRole | undefined, permission: SystemPermission): boolean {
  if (!role) return false;
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

/**
 * Checks whether a user is authorized to edit Draft & Public Portal content.
 * Strictly allows ADMIN or user IDs explicitly granted by Admin in settings.portalContentEditorUserIds.
 */
export function canEditPortalContent(
  user: { id?: string; role?: UserRole } | null | undefined,
  allowlistUserIds?: string[]
): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN' || hasPermission(user.role, 'manage_portal_content')) {
    return true;
  }
  if (user.id && Array.isArray(allowlistUserIds) && allowlistUserIds.includes(user.id)) {
    return true;
  }
  return false;
}

export function getRoleShortLabel(role: UserRole | undefined): string {
  switch (role) {
    case 'ADMIN':
      return 'Admin';
    case 'PETUGAS':
      return 'Petugas';
    case 'PIMPINAN':
      return 'Kepala Sekolah';
    case 'SISWA':
      return 'Siswa';
    case 'GURU':
      return 'Guru';
    case 'TENDIK':
      return 'Tendik';
    case 'TAMU':
      return 'Umum';
    default:
      return role || 'Pemustaka';
  }
}

export function getRoleDisplayName(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'Administrator (Admin)';
    case 'PETUGAS':
      return 'Librarian (Pustakawan / Petugas)';
    case 'SISWA':
      return 'Student (Siswa / Siswi)';
    case 'GURU':
      return 'Guru (Pendidik)';
    case 'TENDIK':
      return 'Tenaga Kependidikan';
    case 'PIMPINAN':
      return 'Kepala Sekolah (Pimpinan)';
    case 'TAMU':
      return 'Tamu / Umum';
    default:
      return role;
  }
}

export function getRoleBadgeColor(role: UserRole): { bg: string; text: string; border: string } {
  switch (role) {
    case 'ADMIN':
      return { bg: 'bg-rose-50 text-rose-700', text: 'text-rose-700', border: 'border-rose-200' };
    case 'PETUGAS':
      return { bg: 'bg-indigo-50 text-indigo-700', text: 'text-indigo-700', border: 'border-indigo-200' };
    case 'SISWA':
      return { bg: 'bg-emerald-50 text-emerald-700', text: 'text-emerald-700', border: 'border-emerald-200' };
    case 'GURU':
      return { bg: 'bg-teal-50 text-teal-700', text: 'text-teal-700', border: 'border-teal-200' };
    case 'PIMPINAN':
      return { bg: 'bg-amber-50 text-amber-700', text: 'text-amber-700', border: 'border-amber-200' };
    default:
      return { bg: 'bg-slate-100 text-slate-700', text: 'text-slate-700', border: 'border-slate-200' };
  }
}
