import { Anggota } from '../types';

const ACADEMIC_TITLE_TOKENS = new Set([
  's',
  'pd',
  'm',
  'si',
  'kom',
  'or',
  'i',
  'th',
  'k',
  'psi',
  'se',
  'ss',
  'ip',
  'amd',
  'a',
  'md',
  'drs',
  'dra',
  'dr',
  'prof',
  'ir',
  'h',
  'hj',
]);

export function normalizeVisitMemberNameKey(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripAcademicTitleTokens(normalizedName: string): string {
  const tokens = normalizedName.split(' ').filter(Boolean);
  while (tokens.length > 1 && ACADEMIC_TITLE_TOKENS.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  while (tokens.length > 1 && ACADEMIC_TITLE_TOKENS.has(tokens[0])) {
    tokens.shift();
  }
  return tokens.join(' ');
}

export interface VisitMemberIndex {
  byId: Map<string, Anggota>;
  byCode: Map<string, Anggota>;
  byName: Map<string, Anggota>;
  byBaseName: Map<string, Anggota>;
}

export function buildVisitMemberIndex(anggota: Anggota[]): VisitMemberIndex {
  const byId = new Map<string, Anggota>();
  const byCode = new Map<string, Anggota>();
  const byName = new Map<string, Anggota>();
  const byBaseName = new Map<string, Anggota>();

  for (const a of anggota) {
    if (!a) continue;
    if (a.id) byId.set(a.id, a);
    if (a.nomorAnggota) {
      byCode.set(a.nomorAnggota.replace(/\s+/g, '').trim().toLowerCase(), a);
    }
    if (a.nisNip) {
      byCode.set(a.nisNip.replace(/\s+/g, '').trim().toLowerCase(), a);
    }
    if (a.nisn) {
      byCode.set(a.nisn.replace(/\s+/g, '').trim().toLowerCase(), a);
    }
    const nk = normalizeVisitMemberNameKey(a.nama);
    if (nk && !byName.has(nk)) byName.set(nk, a);
    const bn = stripAcademicTitleTokens(nk);
    if (bn && !byBaseName.has(bn)) byBaseName.set(bn, a);
  }

  return { byId, byCode, byName, byBaseName };
}

/**
 * Resolves a guestbook visit record to its true Anggota without allowing a mistyped
 * Nomor_Anggota / stale anggotaId to steal visits from another member's real Nama.
 */
export function resolveVisitMemberSafely(
  index: VisitMemberIndex,
  params: { anggotaId?: string; nomorAnggota?: string; nama?: string }
): Anggota | undefined {
  const cleanName = String(params.nama || '').trim();
  const cleanCode = String(params.nomorAnggota || '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
  const byIdCand = params.anggotaId ? index.byId.get(params.anggotaId) : undefined;
  const byCodeCand = cleanCode ? index.byCode.get(cleanCode) : undefined;

  // When the visitor typed their NIS/NISN in the Name field (numeric-only) or left Name empty
  if (!cleanName || /^\d+$/.test(cleanName)) {
    const codeFromName = cleanName ? index.byCode.get(cleanName.toLowerCase()) : undefined;
    return byIdCand || codeFromName || byCodeCand;
  }

  const nk = normalizeVisitMemberNameKey(cleanName);
  const bn = stripAcademicTitleTokens(nk);

  // 1. Always prioritize exact / title-normalized name match first
  const byNameMatch = (nk ? index.byName.get(nk) : undefined) || (bn ? index.byBaseName.get(bn) : undefined);
  if (byNameMatch) {
    return byNameMatch;
  }

  // 2. Fallback to anggotaId / nomorAnggota ONLY if its owner shares at least one name token
  const nameTokens = new Set(bn.split(' ').filter((t) => t.length >= 2));
  const sharesNameToken = (cand?: Anggota): boolean => {
    if (!cand) return false;
    const candTokens = stripAcademicTitleTokens(normalizeVisitMemberNameKey(cand.nama))
      .split(' ')
      .filter((t) => t.length >= 2);
    return candTokens.some((t) => nameTokens.has(t));
  };

  if (sharesNameToken(byIdCand)) return byIdCand;
  if (sharesNameToken(byCodeCand)) return byCodeCand;

  return undefined;
}
