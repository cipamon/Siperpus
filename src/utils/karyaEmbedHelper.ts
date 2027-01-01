import { extractAndValidateEmbedUrl } from './embedUrlHelper';

export interface ResolvedKaryaMedia {
  kind: 'youtube' | 'vimeo' | 'gdrive' | 'pdf' | 'video_file' | 'html_app' | 'iframe' | 'external' | 'invalid';
  embedUrl: string;
  directUrl: string;
  thumbnailUrl?: string;
  providerLabel: string;
  detectedWidth?: number;
  detectedHeight?: number;
  detectedAspectRatio?: string; // e.g. '16/9', '9/16', '4/3', '1/1'
  isVertical?: boolean;
  error?: string;
}

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => ['embed', 'shorts', 'live', 'v'].includes(p));
      if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function isYouTubeShortsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return /\/shorts\//i.test(parsed.pathname);
  } catch {
    return /youtube\.com\/shorts\//i.test(rawUrl);
  }
}

export function extractVimeoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'vimeo.com') {
      const match = parsed.pathname.match(/\/(\d{5,15})/);
      return match ? match[1] : null;
    }
    if (host === 'player.vimeo.com') {
      const match = parsed.pathname.match(/\/video\/(\d{5,15})/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com') return null;
    const dMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (dMatch) return dMatch[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;
  } catch {
    return null;
  }
  return null;
}

export function parseIframeDimensions(rawInput: string | undefined): { width?: number; height?: number } {
  if (!rawInput || !/<iframe/i.test(rawInput)) return {};
  const wMatch = rawInput.match(/\bwidth\s*=\s*["']?(\d{2,5})(?:px)?["']?/i);
  const hMatch = rawInput.match(/\bheight\s*=\s*["']?(\d{2,5})(?:px)?["']?/i);
  const width = wMatch ? Number(wMatch[1]) : undefined;
  const height = hMatch ? Number(hMatch[1]) : undefined;
  if (width && height && width > 50 && height > 50) {
    return { width, height };
  }
  return {};
}

export function formatAspectRatioFromDims(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.12) return '16/9';
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9/16';
  if (Math.abs(ratio - 4 / 3) < 0.12) return '4/3';
  if (Math.abs(ratio - 3 / 4) < 0.08) return '3/4';
  if (Math.abs(ratio - 1) < 0.08) return '1/1';
  if (Math.abs(ratio - 21 / 9) < 0.18) return '21/9';
  return `${Math.round(width)}/${Math.round(height)}`;
}

export function parseRatioNumber(aspectRatio?: string): number | null {
  if (!aspectRatio || aspectRatio === 'auto') return null;
  const m = String(aspectRatio).match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!w || !h || w <= 0 || h <= 0) return null;
  return w / h;
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogv|ogg)(\?.*|#.*)?$/i.test(url);
}

/**
 * Captures a single preview frame and natural dimensions from a direct video URL (.mp4/.webm/.mov).
 * Gracefully falls back when remote CORS headers prevent canvas export.
 */
export async function captureVideoFrameAndDims(
  videoUrl: string
): Promise<{ thumbnailDataUrl?: string; width?: number; height?: number; error?: string }> {
  if (typeof document === 'undefined' || !videoUrl.trim()) {
    return { error: 'URL video kosong.' };
  }

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const cleanup = () => {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {}
    };
    const finish = (result: { thumbnailDataUrl?: string; width?: number; height?: number; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ error: 'Waktu capture frame video habis (link lambat atau diblokir CORS).' });
    }, 10000);

    video.onloadedmetadata = () => {
      const targetTime = video.duration && isFinite(video.duration) && video.duration > 1.2
        ? Math.min(1.5, video.duration * 0.15)
        : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        finish({
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          error: 'Dimensi terbaca, tetapi frame video tidak dapat diakses.',
        });
      }
    };

    video.onseeked = () => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) {
        finish({ error: 'Video tidak memiliki dimensi valid.' });
        return;
      }
      try {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ width: w, height: h, error: 'Canvas tidak tersedia.' });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.width = 0;
        canvas.height = 0;
        finish({ thumbnailDataUrl: dataUrl, width: w, height: h });
      } catch {
        finish({
          width: w,
          height: h,
          error: 'Dimensi video berhasil dibaca, tetapi capture frame diblokir izin CORS server video.',
        });
      }
    };

    video.onerror = () => {
      finish({ error: 'Gagal memuat file video untuk capture otomatis (periksa tautan atau izin CORS).' });
    };

    video.src = videoUrl;
  });
}

/**
 * Safely parses a video URL, PDF link, Google Drive link, direct video file, or pasted <iframe> snippet
 * into a validated embed URL and dimension metadata for displaying student & teacher works.
 */
export function resolveKaryaMedia(
  rawInput: string | undefined,
  mediaType: 'BUKU_PDF' | 'VIDEO_EMBED' | 'TAUTAN_KARYA'
): ResolvedKaryaMedia {
  const trimmedRaw = String(rawInput || '').trim();
  const localHtmlMatch = trimmedRaw.match(/^\/api\/karya\/html\/([a-zA-Z0-9_-]{4,80})$/);
  if (localHtmlMatch) {
    const safePath = `/api/karya/html/${localHtmlMatch[1]}`;
    return {
      kind: 'html_app',
      embedUrl: safePath,
      directUrl: safePath,
      providerLabel: 'Aplikasi HTML Interaktif',
    };
  }

  const gdriveHtmlMatch = trimmedRaw.match(/^\/api\/karya\/gdrive-html\/([a-zA-Z0-9_-]{10,120})$/);
  if (gdriveHtmlMatch) {
    const fileId = gdriveHtmlMatch[1];
    return {
      kind: 'html_app',
      embedUrl: `/api/karya/gdrive-html/${fileId}`,
      directUrl: `https://drive.google.com/file/d/${fileId}/view`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`,
      providerLabel: 'HTML Google Drive',
    };
  }

  const iframeDims = parseIframeDimensions(rawInput);
  const checked = extractAndValidateEmbedUrl(rawInput);
  if (!checked.valid) {
    return {
      kind: 'invalid',
      embedUrl: '',
      directUrl: '',
      providerLabel: 'Tautan Tidak Valid',
      error: checked.error || 'Masukkan tautan https:// atau kode iframe yang valid.',
    };
  }

  const url = checked.url;
  const host = checked.hostname.replace(/^www\./i, '').toLowerCase();
  const iframeRatio = formatAspectRatioFromDims(iframeDims.width, iframeDims.height);

  // 1. Direct HTML5 Video File (.mp4, .webm, .mov, etc.)
  if (isDirectVideoUrl(url)) {
    return {
      kind: 'video_file',
      embedUrl: url,
      directUrl: url,
      providerLabel: 'File Video Langsung',
      detectedWidth: iframeDims.width,
      detectedHeight: iframeDims.height,
      detectedAspectRatio: iframeRatio,
    };
  }

  // 2. YouTube (detects Shorts as 9:16 vertical!)
  const ytId = extractYouTubeId(url);
  if (ytId) {
    const isShort = isYouTubeShortsUrl(url);
    const ratio = isShort ? '9/16' : iframeRatio || '16/9';
    const isVertical = isShort || Boolean(iframeDims.height && iframeDims.width && iframeDims.height > iframeDims.width);
    return {
      kind: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
      directUrl: isShort
        ? `https://www.youtube.com/shorts/${ytId}`
        : `https://www.youtube.com/watch?v=${ytId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      providerLabel: isShort ? 'YouTube Shorts' : 'YouTube',
      detectedWidth: iframeDims.width || (isShort ? 1080 : 1280),
      detectedHeight: iframeDims.height || (isShort ? 1920 : 720),
      detectedAspectRatio: ratio,
      isVertical,
    };
  }

  // 3. Vimeo
  const vimeoId = extractVimeoId(url);
  if (vimeoId) {
    return {
      kind: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      directUrl: `https://vimeo.com/${vimeoId}`,
      providerLabel: 'Vimeo',
      detectedWidth: iframeDims.width,
      detectedHeight: iframeDims.height,
      detectedAspectRatio: iframeRatio || '16/9',
      isVertical: Boolean(iframeDims.height && iframeDims.width && iframeDims.height > iframeDims.width),
    };
  }

  // 4. TikTok / Instagram Reels (typically vertical 9:16)
  if (host.includes('tiktok.com') || (host.includes('instagram.com') && /\/reel/i.test(url))) {
    const isTikTok = host.includes('tiktok.com');
    let embedUrl = url;
    if (isTikTok) {
      const m = url.match(/\/video\/(\d+)/);
      if (m) embedUrl = `https://www.tiktok.com/embed/v2/${m[1]}`;
    } else if (host.includes('instagram.com')) {
      const clean = url.split('?')[0].replace(/\/$/, '');
      embedUrl = `${clean}/embed`;
    }
    return {
      kind: 'iframe',
      embedUrl,
      directUrl: url,
      providerLabel: isTikTok ? 'TikTok' : 'Instagram Reels',
      detectedAspectRatio: iframeRatio || '9/16',
      detectedWidth: iframeDims.width || 1080,
      detectedHeight: iframeDims.height || 1920,
      isVertical: true,
    };
  }

  // 5. Google Drive (supports HTML runner when tagged with #html / ?html=1, plus video & PDF/document preview)
  const driveId = extractDriveFileId(url);
  if (driveId) {
    const isTaggedHtml =
      mediaType === 'TAUTAN_KARYA' &&
      /(?:[?&]html=(?:1|true)|#html\b|\.html?(?:$|[?#]))/i.test(trimmedRaw);
    if (isTaggedHtml) {
      return {
        kind: 'html_app',
        embedUrl: `/api/karya/gdrive-html/${driveId}`,
        directUrl: `https://drive.google.com/file/d/${driveId}/view`,
        thumbnailUrl: `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`,
        providerLabel: 'HTML Google Drive',
      };
    }
    return {
      kind: 'gdrive',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      directUrl: `https://drive.google.com/file/d/${driveId}/view`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`,
      providerLabel: 'Google Drive',
      detectedWidth: iframeDims.width,
      detectedHeight: iframeDims.height,
      detectedAspectRatio: iframeRatio,
      isVertical: Boolean(iframeDims.height && iframeDims.width && iframeDims.height > iframeDims.width),
    };
  }

  // 6. Google Docs / Slides / Sheets embed-ready URLs
  if (host === 'docs.google.com') {
    const cleanUrl = url.replace(/\/edit(\?.*)?$/i, '/preview');
    return {
      kind: 'iframe',
      embedUrl: cleanUrl,
      directUrl: url,
      providerLabel: 'Google Docs/Slides',
      detectedWidth: iframeDims.width,
      detectedHeight: iframeDims.height,
      detectedAspectRatio: iframeRatio,
    };
  }

  // 7. Direct PDF file
  if (/\.pdf(\?.*|#.*)?$/i.test(url) || mediaType === 'BUKU_PDF') {
    return {
      kind: 'pdf',
      embedUrl: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`,
      directUrl: url,
      providerLabel: 'Dokumen PDF',
    };
  }

  // 8. Canva / FlipHTML5 / AnyFlip / Heyzine / PubHTML5 / Flipsnack / Issuu / Calaméo / Yumpu / Other iframe-friendly embed URLs
  if (
    host.includes('canva.com') ||
    host.includes('fliphtml5.com') ||
    host.includes('heyzine.com') ||
    host.includes('issuu.com') ||
    host.includes('anyflip.com') ||
    host.includes('pubhtml5.com') ||
    host.includes('flipsnack.com') ||
    host.includes('calameo.com') ||
    host.includes('yumpu.com') ||
    host.includes('flipbuilder.com') ||
    host.includes('flippingbook.com') ||
    host.includes('bookcreator.com') ||
    host.includes('padlet.com') ||
    host.includes('scribd.com') ||
    mediaType === 'VIDEO_EMBED'
  ) {
    return {
      kind: 'iframe',
      embedUrl: isFlipbookUrl(url) ? normalizeFlipbookEmbedUrl(url) : url,
      directUrl: url,
      providerLabel: host,
      detectedWidth: iframeDims.width,
      detectedHeight: iframeDims.height,
      detectedAspectRatio: iframeRatio,
      isVertical: Boolean(iframeDims.height && iframeDims.width && iframeDims.height > iframeDims.width),
    };
  }

  return {
    kind: 'external',
    embedUrl: url,
    directUrl: url,
    providerLabel: host,
    detectedWidth: iframeDims.width,
    detectedHeight: iframeDims.height,
    detectedAspectRatio: iframeRatio,
  };
}

const FLIPBOOK_HOST_PATTERNS = [
  'fliphtml5.com',
  'anyflip.com',
  'heyzine.com',
  'pubhtml5.com',
  'flipsnack.com',
  'issuu.com',
  'calameo.com',
  'yumpu.com',
  'flipbuilder.com',
  'flippingbook.com',
  'bookcreator.com',
  'canva.com',
  'padlet.com',
  'scribd.com',
];

export function isFlipbookUrl(rawInput?: string | null): boolean {
  if (!rawInput || !String(rawInput).trim()) return false;
  const trimmed = String(rawInput).trim();
  const extracted = extractAndValidateEmbedUrl(trimmed);
  const candidate = extracted.valid && extracted.url ? extracted.url : trimmed;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
    if (FLIPBOOK_HOST_PATTERNS.some((p) => host === p || host.endsWith(`.${p}`))) {
      // Skip Canva edit URLs only when clearly not share/view? No, allow view/watch/embed/design
      if (host.includes('canva.com') && !pathAndQuery.includes('/design/')) {
        return false;
      }
      return true;
    }
    if (/\/(flipbook|flip-book|flip)\b/i.test(pathAndQuery)) {
      return true;
    }
  } catch {
    if (/<iframe/i.test(trimmed)) {
      const lower = trimmed.toLowerCase();
      return FLIPBOOK_HOST_PATTERNS.some((p) => lower.includes(p)) || lower.includes('flipbook');
    }
  }
  return false;
}

export function normalizeFlipbookEmbedUrl(rawInput?: string | null): string {
  if (!rawInput || !String(rawInput).trim()) return '';
  const trimmed = String(rawInput).trim();
  const extracted = extractAndValidateEmbedUrl(trimmed);
  let url = (extracted.valid && extracted.url ? extracted.url : trimmed).trim();

  if (url.startsWith('//')) {
    url = `https:${url}`;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    // Calaméo: https://www.calameo.com/books/<id> -> https://v.calameo.com/?bkcode=<id>
    if (host.includes('calameo.com') && !host.startsWith('v.')) {
      const m = parsed.pathname.match(/\/(?:books|read)\/([a-zA-Z0-9]+)/i);
      if (m && m[1]) {
        return `https://v.calameo.com/?bkcode=${encodeURIComponent(m[1])}`;
      }
    }

    // Yumpu: https://www.yumpu.com/en/document/read/<id>/... -> https://www.yumpu.com/en/embed/view/<id>
    if (host.includes('yumpu.com') && !parsed.pathname.includes('/embed/')) {
      const m = parsed.pathname.match(/\/document\/(?:read|view)\/(\d+)/i);
      if (m && m[1]) {
        return `https://www.yumpu.com/en/embed/view/${m[1]}`;
      }
    }

    // Canva: ensure ?embed on /design/.../view links for clean borderless presentation
    if (host.includes('canva.com') && parsed.pathname.includes('/design/')) {
      if (!parsed.searchParams.has('embed')) {
        if (/\/edit\/?$/i.test(parsed.pathname)) {
          parsed.pathname = parsed.pathname.replace(/\/edit\/?$/i, '/view');
        }
        parsed.searchParams.set('embed', '');
        return parsed.toString().replace(/embed=$/, 'embed');
      }
    }

    // Issuu: preserve e.issuu.com/embed.html, otherwise pass embed mode
    if (host === 'issuu.com' && /\/docs\//i.test(parsed.pathname)) {
      if (!parsed.searchParams.has('mode')) {
        parsed.searchParams.set('mode', 'embed');
      }
      return parsed.toString();
    }

    return parsed.toString();
  } catch {
    return url;
  }
}
