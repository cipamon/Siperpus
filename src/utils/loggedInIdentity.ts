import { Anggota, JenisAnggota, User } from '../types';

export interface ResolvedLoggedInIdentity {
  nama: string;
  identitas: string;
  jenisAnggota: JenisAnggota;
  kelasUnit: string;
  noHp: string;
  jenisKelamin: '' | 'L' | 'P';
  anggotaId?: string;
  userId: string;
  matchedMember: Anggota | null;
}

export function inferJenisAnggotaFromRole(role?: User['role']): JenisAnggota {
  if (role === 'GURU') return 'Guru';
  if (role === 'TENDIK' || role === 'ADMIN' || role === 'PETUGAS' || role === 'PIMPINAN') {
    return 'Tenaga Kependidikan';
  }
  if (role === 'TAMU') return 'Umum';
  return 'Siswa';
}

export function findMemberForLoggedInUser(
  user: User | null | undefined,
  anggotaList: Anggota[] = []
): Anggota | null {
  if (!user || !Array.isArray(anggotaList) || anggotaList.length === 0) return null;

  const userAnggotaId = String(user.anggotaId || '').trim().toLowerCase();
  const userNisNip = String(user.nisNip || user.nip || '').trim().toLowerCase();
  const userNisNipNoSpace = userNisNip.replace(/\s+/g, '');
  const userNisn = String(user.nisn || '').trim().toLowerCase();
  const userUsername = String(user.username || '').trim().toLowerCase();
  const userNama = String(user.nama || '').trim().toLowerCase();

  return (
    anggotaList.find((a) => {
      if (!a) return false;
      const aId = String(a.id || '').trim().toLowerCase();
      const aNo = String(a.nomorAnggota || '').trim().toLowerCase();
      const aNis = String(a.nisNip || '').trim().toLowerCase();
      const aNisNoSpace = aNis.replace(/\s+/g, '');
      const aNisn = String(a.nisn || '').trim().toLowerCase();

      if (userAnggotaId && (aId === userAnggotaId || aNo === userAnggotaId)) return true;
      if (userNisNip && (aNis === userNisNip || aNisNoSpace === userNisNipNoSpace)) return true;
      if (userNisn && aNisn && aNisn === userNisn) return true;
      if (userUsername && (aNo === userUsername || aNis === userUsername || aNisNoSpace === userUsername)) {
        return true;
      }
      return false;
    }) ||
    (userNama
      ? anggotaList.find((a) => String(a?.nama || '').trim().toLowerCase() === userNama) || null
      : null)
  );
}

export function resolveLoggedInIdentity(
  user: User | null | undefined,
  anggotaList: Anggota[] = []
): ResolvedLoggedInIdentity | null {
  if (!user) return null;
  const matched = findMemberForLoggedInUser(user, anggotaList);
  const jenisAnggota: JenisAnggota =
    matched?.jenisAnggota || inferJenisAnggotaFromRole(user.role);

  let kelasUnit = (matched?.kelas || user.kelas || '').trim();
  if (!kelasUnit || kelasUnit === '-') {
    if (jenisAnggota === 'Guru') kelasUnit = 'Guru';
    else if (jenisAnggota === 'Tenaga Kependidikan') kelasUnit = 'Staff';
    else if (jenisAnggota === 'Umum') kelasUnit = 'Umum';
    else kelasUnit = '-';
  }

  const identitas =
    matched?.nisNip ||
    matched?.nomorAnggota ||
    user.nisNip ||
    user.nip ||
    user.nisn ||
    user.username ||
    user.id;

  return {
    nama: (matched?.nama || user.nama || user.username || '').trim(),
    identitas: String(identitas || '').trim(),
    jenisAnggota,
    kelasUnit,
    noHp: String(matched?.noHp || '').trim(),
    jenisKelamin: matched?.jenisKelamin || '',
    anggotaId: matched?.id || user.anggotaId || undefined,
    userId: user.id,
    matchedMember: matched,
  };
}
