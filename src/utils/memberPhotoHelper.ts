import { extractGoogleDriveId } from '../services/pdfThumbnailService';

/**
 * Local dummy portrait assets uploaded for members who do not yet have an official photo.
 */
export const DUMMY_MEMBER_PHOTOS = {
  siswaPutra: '/assets/avatars/siswa_putra.jpg',
  siswiPutri: '/assets/avatars/siswi_putri.jpg',
  guruPutra: '/assets/avatars/guru_putra.jpg',
  guruPutri: '/assets/avatars/guru_putri.jpg',
  tuPutra: '/assets/avatars/tu_putra.jpg',
  tuPutri: '/assets/avatars/tu_putri.jpg',
} as const;

const LEGACY_DUMMY_MEMBER_PHOTOS = [
  '/assets/aistudio/Siswa_Putra_dd500b95.jpg',
  '/assets/aistudio/Siswi_Putri_972800f4.jpg',
  '/assets/aistudio/Guru_Putra_75beabf3.png',
  '/assets/aistudio/Guru_Putri_05c5b30c.png',
  '/assets/aistudio/TU_Purtra_a36e2763.png',
  '/assets/aistudio/TU_Purtri_05f16c00.png',
];

const DUMMY_PHOTO_SET = new Set<string>([
  ...Object.values(DUMMY_MEMBER_PHOTOS),
  ...LEGACY_DUMMY_MEMBER_PHOTOS,
]);

/**
 * Determines whether a member should use the female (Putri) dummy portrait.
 */
export function isFemaleMember(
  jenisKelamin?: string | null,
  jenisAnggota?: string | null
): boolean {
  const jk = String(jenisKelamin || '')
    .trim()
    .toLowerCase();
  if (
    jk === 'p' ||
    jk === 'pr' ||
    jk === 'f' ||
    jk === 'w' ||
    jk.includes('perempuan') ||
    jk.includes('putri') ||
    jk.includes('wanita') ||
    jk.includes('female')
  ) {
    return true;
  }
  if (
    jk === 'l' ||
    jk === 'lk' ||
    jk === 'm' ||
    jk.includes('laki') ||
    jk.includes('putra') ||
    jk.includes('pria') ||
    jk.includes('male')
  ) {
    return false;
  }

  const role = String(jenisAnggota || '')
    .trim()
    .toLowerCase();
  return role.includes('siswi') || role.includes('putri');
}

/**
 * Resolves the appropriate role- and gender-matched dummy portrait path.
 * - Siswa / Siswi -> Siswa_Putra / Siswi_Putri
 * - Guru -> Guru_Putra / Guru_Putri
 * - Tenaga Kependidikan / TU / Staf / Karyawan / Umum -> TU_Purtra / TU_Purtri
 */
export function getDummyMemberPhoto(
  jenisAnggota?: string | null,
  jenisKelamin?: string | null
): string {
  const role = String(jenisAnggota || '')
    .trim()
    .toLowerCase();
  const female = isFemaleMember(jenisKelamin, jenisAnggota);

  // Check TU / Tenaga Kependidikan first so "Tenaga Kependidikan" isn't confused with "Pendidik"
  const isTuOrStaff =
    role.includes('kependidikan') ||
    role.includes('tendik') ||
    role.includes('tata usaha') ||
    /(^|[\s/(-])tu([\s/)-]|$)/i.test(role) ||
    role.includes('karyawan') ||
    role.includes('pegawai') ||
    role.includes('staf') ||
    role.includes('staff') ||
    role.includes('pustakawan') ||
    role.includes('admin') ||
    role.includes('umum');

  if (isTuOrStaff) {
    return female ? DUMMY_MEMBER_PHOTOS.tuPutri : DUMMY_MEMBER_PHOTOS.tuPutra;
  }

  const isGuru =
    role.includes('guru') ||
    role.includes('pendidik') ||
    role.includes('pengajar') ||
    role.includes('teacher') ||
    role.includes('dosen');

  if (isGuru) {
    return female ? DUMMY_MEMBER_PHOTOS.guruPutri : DUMMY_MEMBER_PHOTOS.guruPutra;
  }

  return female ? DUMMY_MEMBER_PHOTOS.siswiPutri : DUMMY_MEMBER_PHOTOS.siswaPutra;
}

/**
 * Checks whether a stored `foto` field represents a genuine official photo
 * (as opposed to empty string, placeholder template link, or dummy portrait).
 */
export function hasOfficialMemberPhoto(foto?: string | null): boolean {
  if (!foto) return false;
  const trimmed = String(foto).trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower === '-' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'none' ||
    lower === 'kosong' ||
    lower.includes('contoh_foto') ||
    lower.includes('contoh_id_foto')
  ) {
    return false;
  }

  if (DUMMY_PHOTO_SET.has(trimmed)) {
    return false;
  }

  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

/**
 * Extracts Google Drive file ID only when the input is a Google Drive / Googleusercontent URL.
 */
export function extractMemberDrivePhotoId(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    !/(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
      trimmed
    )
  ) {
    return '';
  }
  const id = extractGoogleDriveId(trimmed);
  if (!id || /contoh/i.test(id)) return '';
  return id;
}

/**
 * Normalizes a pasted/saved member photo URL (converting raw Google Drive share links
 * such as /file/d/.../view or /open?id=... into a direct high-res thumbnail URL).
 */
export function normalizeMemberPhotoUrl(foto?: string | null): string {
  if (!hasOfficialMemberPhoto(foto)) return '';
  const trimmed = String(foto).trim();
  const driveId = extractMemberDrivePhotoId(trimmed);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`;
  }
  return trimmed;
}

/**
 * Builds an ordered fallback chain of image URLs to try for a member:
 * 1. Official Google Drive photo (thumbnail -> lh3 -> server proxy thumbnail -> server proxy uc)
 *    OR direct uploaded/external official photo
 * 2. Matching role & gender dummy portrait (always last as guaranteed local fallback)
 */
export function getMemberPhotoCandidates(
  foto?: string | null,
  jenisAnggota?: string | null,
  jenisKelamin?: string | null
): string[] {
  const dummyUrl = getDummyMemberPhoto(jenisAnggota, jenisKelamin);

  if (!hasOfficialMemberPhoto(foto)) {
    return [dummyUrl];
  }

  const trimmed = String(foto).trim();
  const driveId = extractMemberDrivePhotoId(trimmed);
  const candidates: string[] = [];

  if (driveId) {
    candidates.push(
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`,
      `https://lh3.googleusercontent.com/d/${driveId}=w600`,
      `/api/sibi/image-raw?url=${encodeURIComponent(
        `https://drive.google.com/thumbnail?id=${driveId}&sz=w600`
      )}`,
      `/api/sibi/image-raw?url=${encodeURIComponent(
        `https://drive.google.com/uc?export=view&id=${driveId}`
      )}`
    );
  } else if (/^https?:\/\//i.test(trimmed)) {
    candidates.push(
      trimmed,
      `/api/sibi/image-raw?url=${encodeURIComponent(trimmed)}`
    );
  } else {
    candidates.push(trimmed);
  }

  candidates.push(dummyUrl);

  // Deduplicate while preserving order
  return Array.from(new Set(candidates));
}

/**
 * Returns the primary display URL for a member photo (official photo if present,
 * otherwise the role- and gender-matched dummy portrait).
 */
export function resolveMemberPhotoUrl(
  foto?: string | null,
  jenisAnggota?: string | null,
  jenisKelamin?: string | null
): string {
  return getMemberPhotoCandidates(foto, jenisAnggota, jenisKelamin)[0];
}
