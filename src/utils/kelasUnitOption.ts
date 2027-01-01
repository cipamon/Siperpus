/**
 * Normalizes a member or visitor's Kelas / Unit string for use in Kelas / Unit
 * dropdown filter options:
 * - Guru (including Kepala Sekolah & subject teachers) -> "Guru"
 * - Staff / Tenaga Kependidikan / Tata Usaha / Pustakawan -> "Staff"
 * - Students and other units keep their trimmed class/unit name.
 */
export function normalizeKelasUnitOption(
  kelas?: string | null,
  jenis?: string | null
): string {
  const k = (kelas || '').trim();
  const kl = k.toLowerCase();
  const j = (jenis || '').trim().toLowerCase();

  const looksLikeStaffText =
    kl.startsWith('staff') ||
    kl.startsWith('staf') ||
    kl.includes('staff /') ||
    kl.includes('tata usaha') ||
    kl.includes('tenaga kependidikan') ||
    kl.includes('tendik') ||
    kl.includes('pustakawan');

  const looksLikeGuruText =
    kl === 'guru' ||
    kl.startsWith('guru ') ||
    kl.startsWith('guru/') ||
    kl.includes('kepala sekolah') ||
    kl.includes('tenaga pendidik');

  // If unit text explicitly says Staff (even if historical jenis was mis-tagged), prefer Staff
  if (looksLikeStaffText) {
    return 'Staff';
  }

  if (
    j.includes('tenaga kependidikan') ||
    j.includes('tendik') ||
    j === 'staff' ||
    j === 'staf' ||
    j.includes('tata usaha') ||
    j.includes('karyawan') ||
    j.includes('pegawai') ||
    j.includes('pustakawan')
  ) {
    return 'Staff';
  }

  if (
    j === 'guru' ||
    j.includes('guru') ||
    j.includes('pendidik') ||
    j.includes('kepala sekolah') ||
    looksLikeGuruText
  ) {
    return 'Guru';
  }

  if (!k || k === '-') return '';
  return k;
}

export function matchesKelasUnitOption(
  selectedOption: string,
  kelas?: string | null,
  jenis?: string | null,
  extraFields?: Array<string | null | undefined>
): boolean {
  const target = selectedOption.trim().toLowerCase();
  if (!target || target === 'all') return true;

  if (target === 'guru' || target === 'staff') {
    return normalizeKelasUnitOption(kelas, jenis).toLowerCase() === target;
  }

  const candidates = [kelas, ...(extraFields || [])]
    .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== '-'))
    .map((v) => v.trim().toLowerCase());
  return candidates.includes(target);
}
