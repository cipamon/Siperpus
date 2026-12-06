/**
 * Safely extracts and validates an external embed URL from either a direct URL
 * or a pasted <iframe> HTML snippet without using DOM HTML parsing.
 * Strictly blocks dangerous schemes (javascript:, data:, vbscript:, blob:, file:).
 */
export interface ParsedEmbedUrlResult {
  valid: boolean;
  url: string;
  origin: string;
  hostname: string;
  error?: string;
}

export interface ExternalGuestVisit {
  nama: string;
  kelas?: string;
  jenisPengunjung?: string;
  tanggal?: string;
  waktuMasuk?: string;
  keperluan?: string;
  nomorAnggota?: string;
}

export function extractAndValidateEmbedUrl(rawInput?: string): ParsedEmbedUrlResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, url: '', origin: '', hostname: '' };
  }

  let candidate = trimmed;

  // If admin pasted an <iframe ... src="..."> embed snippet, safely extract only the src attribute
  if (candidate.toLowerCase().includes('<iframe')) {
    const srcMatch = candidate.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (!srcMatch) {
      return {
        valid: false,
        url: '',
        origin: '',
        hostname: '',
        error: 'Kode iframe tidak memiliki atribut src yang valid.',
      };
    }
    candidate = (srcMatch[1] || srcMatch[2] || srcMatch[3] || '').trim();
  }

  // Decode minimal HTML entities that often appear in copied iframe attributes
  candidate = candidate.replace(/&amp;/gi, '&');

  // Auto-prepend https:// if user typed a bare domain like docs.google.com/...
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Format tautan tidak valid. Masukkan URL lengkap berawalan https://',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Hanya tautan berprotokol https:// atau http:// yang diizinkan.',
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Nama domain tautan tidak valid.',
    };
  }

  // Auto-enhance Google Forms viewform URLs with embedded=true for clean framing
  if (
    parsed.hostname === 'docs.google.com' &&
    /\/forms\/d\/.+\/viewform/i.test(parsed.pathname) &&
    !parsed.searchParams.has('embedded')
  ) {
    parsed.searchParams.set('embedded', 'true');
  }

  return {
    valid: true,
    url: parsed.toString(),
    origin: parsed.origin,
    hostname: parsed.hostname,
  };
}

/**
 * Validates an external HTTPS data feed URL (Google Sheets link, published CSV, or JSON API)
 * used by the server proxy to sync embedded guestbook entries into Pemustaka Teraktif.
 */
export function validateExternalDataFeedUrl(rawInput?: string): ParsedEmbedUrlResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, url: '', origin: '', hostname: '' };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Format tautan sumber data tidak valid. Gunakan URL Google Sheets, CSV, atau JSON berawalan https://',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Sumber data rekap eksternal wajib menggunakan protokol aman https://',
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return {
      valid: false,
      url: '',
      origin: '',
      hostname: '',
      error: 'Nama domain sumber data tidak valid.',
    };
  }

  return {
    valid: true,
    url: parsed.toString(),
    origin: parsed.origin,
    hostname: parsed.hostname,
  };
}

export function clampEmbedHeight(value?: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 780;
  return Math.min(1600, Math.max(420, Math.round(num)));
}
