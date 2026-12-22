export const KTA_TEMPLATES = [
  {
    id: 'klasik',
    label: 'Klasik Resmi SMASA',
    desc: 'Tata letak horizontal resmi dengan header berlogo, pasfoto di kiri, serta barcode & QR Code di bawah.',
  },
  {
    id: 'osis_siswa',
    label: 'Kartu OSIS Siswa (Resmi)',
    desc: 'Kartu Pelajar / OSIS Siswa resmi Pemprov Jateng warna biru muda lengkap dengan Bendera Merah Putih, Barcode NISN, TTD & Stempel Kepala Sekolah.',
  },
  {
    id: 'id_guru_disdikbud',
    label: 'Kartu ID Guru & Karyawan (DINAS PENDIDIKAN)',
    desc: 'Kartu Identitas Pegawai / Guru & Karyawan vertikal resmi Pemerintah Provinsi Jawa Tengah dengan pita hitam-emas DINAS PENDIDIKAN.',
  },
] as const;

export const PERPUS_KTA_TEMPLATES = KTA_TEMPLATES.filter(
  (tpl) => tpl.id !== 'osis_siswa' && tpl.id !== 'id_guru_disdikbud'
);

export const KTA_PRINT_LAYOUTS = [
  {
    id: 'perpus_depan_belakang',
    label: 'Kartu Perpus Depan Belakang',
    desc: 'Kartu Perpustakaan (KTA) sisi depan dan sisi belakang tata tertib berdampingan',
  },
] as const;

export type KtaPrintLayoutId = (typeof KTA_PRINT_LAYOUTS)[number]['id'];

export function normalizeKtaPrintLayout(
  _raw?: string | null,
  _fallback: KtaPrintLayoutId = 'perpus_depan_belakang'
): KtaPrintLayoutId {
  return 'perpus_depan_belakang';
}

export const KTA_CARD_SIZES = [
  {
    id: 'cr80',
    label: 'CR-80 Standar (85.6 × 54 mm)',
    desc: 'Ukuran standar kartu PVC / ATM / KTP internasional',
    scale: 1,
    widthMm: 85.6,
    heightMm: 53.98,
  },
] as const;

export const KTA_COLOR_THEMES = [
  { id: 'blue', label: 'Biru Navy SMASA', color: 'bg-blue-900 border-blue-600' },
  { id: 'emerald', label: 'Hijau Zamrud', color: 'bg-emerald-900 border-emerald-600' },
  { id: 'indigo', label: 'Indigo Modern', color: 'bg-indigo-950 border-indigo-600' },
  { id: 'purple', label: 'Ungu Prestisius', color: 'bg-purple-950 border-purple-600' },
  { id: 'maroon', label: 'Merah Marun', color: 'bg-rose-950 border-rose-600' },
  { id: 'teal', label: 'Toska Sian', color: 'bg-teal-900 border-teal-600' },
  { id: 'gold', label: 'Hitam Emas', color: 'bg-neutral-950 border-amber-500' },
  { id: 'slate', label: 'Abu-Abu Elegan', color: 'bg-slate-900 border-slate-600' },
] as const;
