import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { Anggota, Denda, Peminjaman, Pengembalian, Settings } from '../types';
import {
  formatMasaBerlakuDisplay,
  getTanggalPersetujuanKartu,
  getMemberCardIdentityInfo,
} from '../services/db';
import {
  getDummyMemberPhoto,
  hasOfficialMemberPhoto,
  normalizeMemberPhotoUrl,
} from './memberPhotoHelper';
import {
  REPORT_PAPER_SIZES,
  ReportOrientation,
  ReportPaperSize,
} from './pdfExport';

/**
 * Helper to trigger browser file download from a data URL
 */
export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const proxiedImageCache = new Map<string, string>();
const loadedImageCache = new Map<string, HTMLImageElement>();
const failedImageCooldownUntil = new Map<string, number>();
const inFlightProxyRequests = new Map<string, Promise<string | null>>();

const FAILED_IMAGE_COOLDOWN_MS = 5 * 60 * 1000;
const PROXY_RATE_LIMIT_COOLDOWN_MS = 45 * 1000;
const MAX_CONCURRENT_PROXY_REQUESTS = 3;
let activeProxyRequests = 0;
let proxyRateLimitedUntil = 0;
const proxyQueue: Array<() => void> = [];

function isGoogleDriveLikeUrl(url: string): boolean {
  return /(drive\.google\.com|docs\.google\.com|googleusercontent\.com|drive\.usercontent\.google\.com)/i.test(
    url
  );
}

function getCanonicalImageCacheKey(url: string): string {
  const trimmed = url.trim();
  if (isGoogleDriveLikeUrl(trimmed)) {
    const m =
      trimmed.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) ||
      trimmed.match(/drive\.google\.com\/open\?id=([^&#]+)/i) ||
      trimmed.match(/drive\.google\.com\/uc\?id=([^&#]+)/i) ||
      trimmed.match(/drive\.google\.com\/thumbnail\?id=([^&#]+)/i) ||
      trimmed.match(/lh3\.googleusercontent\.com\/d\/([^=/?#]+)/i) ||
      trimmed.match(/drive\.usercontent\.google\.com\/download\?id=([^&#]+)/i) ||
      trimmed.match(/[?&]id=([a-zA-Z0-9_-]{20,})/i);
    if (m && m[1]) {
      return `gdrive:${m[1]}`;
    }
  }
  return trimmed;
}

function runWithProxySlot<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const execute = () => {
      activeProxyRequests++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeProxyRequests = Math.max(0, activeProxyRequests - 1);
          const next = proxyQueue.shift();
          if (next) next();
        });
    };
    if (activeProxyRequests < MAX_CONCURRENT_PROXY_REQUESTS) {
      execute();
    } else {
      proxyQueue.push(execute);
    }
  });
}

function fetchViaImageProxy(url: string): Promise<string | null> {
  const cacheKey = getCanonicalImageCacheKey(url);
  const cached = proxiedImageCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const failedUntil = failedImageCooldownUntil.get(cacheKey) || 0;
  if (Date.now() < failedUntil || Date.now() < proxyRateLimitedUntil) {
    return Promise.resolve(null);
  }

  const existing = inFlightProxyRequests.get(cacheKey);
  if (existing) return existing;

  const promise = runWithProxySlot(async () => {
    if (Date.now() < proxyRateLimitedUntil) return null;
    try {
      const res = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
      if (res.status === 429) {
        proxyRateLimitedUntil = Date.now() + PROXY_RATE_LIMIT_COOLDOWN_MS;
        return null;
      }
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json?.dataUrl) {
          proxiedImageCache.set(cacheKey, json.dataUrl);
          return String(json.dataUrl);
        }
      }
      failedImageCooldownUntil.set(cacheKey, Date.now() + FAILED_IMAGE_COOLDOWN_MS);
      return null;
    } catch {
      failedImageCooldownUntil.set(cacheKey, Date.now() + 60 * 1000);
      return null;
    }
  }).finally(() => {
    inFlightProxyRequests.delete(cacheKey);
  });

  inFlightProxyRequests.set(cacheKey, promise);
  return promise;
}

function decodeHtmlImage(targetSrc: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!targetSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = targetSrc;
  });
}

/**
 * Helper to load an image safely for Canvas drawing (cached, deduplicated, and throttled /api/image-proxy)
 */
async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src || !src.trim()) return null;
  const trimmed = src.trim();
  const cacheKey = getCanonicalImageCacheKey(trimmed);

  const cachedImg = loadedImageCache.get(cacheKey);
  if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
    return cachedImg;
  }

  const cachedDataUrl = proxiedImageCache.get(cacheKey);
  if (cachedDataUrl) {
    const img = await decodeHtmlImage(cachedDataUrl);
    if (img) {
      loadedImageCache.set(cacheKey, img);
      return img;
    }
  }

  // Google Drive URLs fail CORS in Canvas — go straight through the cached & throttled proxy
  if (isGoogleDriveLikeUrl(trimmed)) {
    const proxied = await fetchViaImageProxy(trimmed);
    if (proxied) {
      const img = await decodeHtmlImage(proxied);
      if (img) {
        loadedImageCache.set(cacheKey, img);
        return img;
      }
    }
    return null;
  }

  const directImg = await decodeHtmlImage(trimmed);
  if (directImg) {
    if (loadedImageCache.size > 300) {
      const firstKey = loadedImageCache.keys().next().value;
      if (firstKey) loadedImageCache.delete(firstKey);
    }
    loadedImageCache.set(cacheKey, directImg);
    return directImg;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const proxied = await fetchViaImageProxy(trimmed);
    if (proxied) {
      const img = await decodeHtmlImage(proxied);
      if (img) {
        loadedImageCache.set(cacheKey, img);
        return img;
      }
    }
  }

  return null;
}

/**
 * Loads a member's official photo (handling Google Drive share/view links via cached proxy)
 * and automatically falls back to the appropriate Siswa/Siswi, Guru, or TU dummy portrait.
 */
async function loadMemberPhotoForCanvas(anggota: Anggota): Promise<HTMLImageElement | null> {
  if (hasOfficialMemberPhoto(anggota.foto)) {
    const normalizedUrl = normalizeMemberPhotoUrl(anggota.foto);
    if (normalizedUrl) {
      const officialImg = await loadImageSafe(normalizedUrl);
      if (officialImg) return officialImg;
    }
    if (
      anggota.foto &&
      anggota.foto.trim() !== normalizedUrl &&
      getCanonicalImageCacheKey(anggota.foto) !== getCanonicalImageCacheKey(normalizedUrl || '')
    ) {
      const rawImg = await loadImageSafe(anggota.foto.trim());
      if (rawImg) return rawImg;
    }
  }
  const dummyPath = getDummyMemberPhoto(anggota.jenisAnggota, anggota.jenisKelamin);
  return loadImageSafe(dummyPath);
}

/**
 * Generate a 1D Barcode as an HTMLCanvasElement using JsBarcode
 */
function generateBarcodeCanvas(value: string, textLabel?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, value || '00000', {
      format: 'CODE128',
      text: textLabel || value,
      width: 2.5,
      height: 54,
      fontSize: 15,
      font: 'Arial',
      fontOptions: 'bold',
      textMargin: 3,
      displayValue: true,
      margin: 4,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
  } catch {
    const ctx = canvas.getContext('2d');
    canvas.width = 220;
    canvas.height = 50;
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 220, 50);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
      ctx.fillText(textLabel || value, 10, 30);
    }
  }
  return canvas;
}

export interface ReliablePrintPageOptions {
  paperSize?: ReportPaperSize;
  orientation?: ReportOrientation;
  marginMm?: number;
}

/**
 * Opens a dedicated standalone print window or prints via hidden iframe so printing works reliably inside any iframe/browser.
 */
export function executeReliablePrint(
  printableElementId: string = 'printable-area',
  title: string = 'Cetak Dokumen SIPERPUS SMASA',
  pageOptions?: ReliablePrintPageOptions
) {
  const el = document.getElementById(printableElementId);
  if (!el) {
    window.print();
    return;
  }

  // First create a hidden iframe to trigger crisp isolated printing without leaving the page
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  // Collect all stylesheets from current document
  const styleNodes = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((node) => node.outerHTML)
    .join('\n');

  let pageRuleCss = '';
  if (pageOptions?.paperSize || pageOptions?.orientation) {
    const spec = REPORT_PAPER_SIZES[pageOptions.paperSize || 'a4'] || REPORT_PAPER_SIZES.a4;
    const isLandscape = pageOptions.orientation === 'landscape';
    const wMm = isLandscape ? spec.heightMm : spec.widthMm;
    const hMm = isLandscape ? spec.widthMm : spec.heightMm;
    const marginMm = pageOptions.marginMm ?? (spec.id === 'a5' ? 7 : 10);
    pageRuleCss = `
      @page {
        size: ${wMm}mm ${hMm}mm;
        margin: ${marginMm}mm;
      }
    `;
  }

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${styleNodes}
        <style>
          ${pageRuleCss}
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          html, body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: ${pageRuleCss ? '0' : '12px'} !important;
            width: 100% !important;
            height: auto !important;
            min-height: auto !important;
            overflow: visible !important;
            font-family: Arial, Helvetica, sans-serif;
          }
          .overflow-x-auto,
          .overflow-y-auto,
          .overflow-hidden,
          .overflow-auto {
            overflow: visible !important;
            max-height: none !important;
            height: auto !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          thead {
            display: table-header-group;
          }
          tbody {
            display: table-row-group;
          }
          tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          td, th {
            word-break: break-word;
            overflow-wrap: anywhere;
          }
          .no-print {
            display: none !important;
          }
          .print-only {
            display: block !important;
          }
        </style>
      </head>
      <body>
        <div>${el.innerHTML}</div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2000);
    }
  }, 450);
}

/**
 * Word-wrap helper for Canvas text rendering
 */
function wrapCanvasTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !current) {
      current = test;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Print a single rendered receipt Data URL via isolated hidden iframe at exact physical paper width,
 * guaranteeing 100% pixel-identical output between "Unduh PNG" and "Cetak Struk".
 */
function printReceiptImageDataUrl(
  dataUrl: string,
  widthMm: number,
  title: string
) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          @page {
            margin: 4mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 4mm 0 !important;
            display: flex;
            justify-content: center;
            align-items: flex-start;
          }
          .receipt-img {
            width: ${widthMm}mm;
            max-width: 100%;
            height: auto;
            display: block;
          }
        </style>
      </head>
      <body>
        <img class="receipt-img" src="${dataUrl}" alt="${title}" />
      </body>
    </html>
  `);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  };

  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.onload = () => setTimeout(triggerPrint, 120);
    img.onerror = () => setTimeout(triggerPrint, 250);
  } else {
    setTimeout(triggerPrint, 200);
  }
}

const RECEIPT_MONO_FONT = 'Arial, Helvetica, sans-serif';
const RECEIPT_SANS_FONT = 'Arial, Helvetica, sans-serif';

/**
 * Shared high-DPI renderer for Bukti Peminjaman Slip (80mm thermal style).
 * Matches <BuktiPeminjamanSlip /> 100% so Preview, Unduh PNG, and Cetak Struk are identical.
 */
export function renderLoanReceiptDataUrl(
  peminjaman: Peminjaman,
  settings: Settings
): string {
  const scale = 3;
  const logicalW = 302; // 80mm at 96dpi (~302px)
  const padX = 16;
  const padY = 16;
  const innerW = logicalW - padX * 2;

  // Measure dynamic height first using an offscreen context
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return '';

  mctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  const alamatLines = wrapCanvasTextLines(
    mctx,
    settings.alamat || 'Jl. Pramuka No. 41 Kudus',
    innerW - 8
  );

  mctx.font = `600 10px ${RECEIPT_MONO_FONT}`;
  const itemWrapped = peminjaman.items.map((item, idx) => ({
    item,
    titleLines: wrapCanvasTextLines(mctx, `${idx + 1}. ${item.judul}`, innerW),
  }));

  mctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  const footerNoteLines = wrapCanvasTextLines(
    mctx,
    'Harap kembalikan buku tepat waktu sebelum tanggal jatuh tempo.',
    innerW - 8
  );

  // Compute exact vertical height
  let calcH = padY;
  // Header: school name + library name + alamat + telp + divider
  calcH += 16 + 15 + alamatLines.length * 12 + 13 + 10;
  // Metadata: 7 rows * 15px + vertical padding
  calcH += 8 + 7 * 15.5 + 8;
  // Book list title + items + divider
  calcH += 10 + 16;
  itemWrapped.forEach(({ titleLines }) => {
    calcH += titleLines.length * 13 + 14 + 8;
  });
  calcH += 6;
  // Barcode section
  calcH += 8 + 46 + 10;
  // Footer
  calcH += 10 + footerNoteLines.length * 12 + 16 + 16 + padY;

  const logicalH = Math.ceil(calcH);
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  // White thermal slip background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Subtle crisp outer border matching preview
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, logicalW - 1, logicalH - 1);

  const drawDashedDivider = (yPos: number) => {
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, yPos);
    ctx.lineTo(logicalW - padX, yPos);
    ctx.stroke();
    ctx.restore();
  };

  let y = padY;

  // --- HEADER ---
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 13px ${RECEIPT_MONO_FONT}`;
  ctx.fillText((settings.namaSekolah || 'SMA NEGERI 1 KUDUS').toUpperCase(), logicalW / 2, y);
  y += 17;

  ctx.fillStyle = '#1e3a8a';
  ctx.font = `700 11px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus', logicalW / 2, y);
  y += 15;

  ctx.fillStyle = '#475569';
  ctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  alamatLines.forEach((line) => {
    ctx.fillText(line, logicalW / 2, y);
    y += 12;
  });

  if (settings.telepon) {
    ctx.fillText(`Telp: ${settings.telepon}`, logicalW / 2, y);
    y += 13;
  } else {
    y += 6;
  }

  y += 4;
  drawDashedDivider(y);
  y += 9;

  // --- METADATA ROWS ---
  const metaRows: Array<{ label: string; value: string; bold?: boolean; rose?: boolean }> = [
    { label: 'No. Transaksi', value: peminjaman.nomorPeminjaman, bold: true },
    { label: 'Tanggal Pinjam', value: peminjaman.tanggalPinjam },
    { label: 'Jatuh Tempo', value: peminjaman.tanggalJatuhTempo, bold: true, rose: true },
    { label: 'Peminjam', value: peminjaman.namaAnggota, bold: true },
    {
      label: 'No. Anggota / NIS',
      value: `${peminjaman.nomorAnggota} (${peminjaman.nisNip || '-'})`,
    },
    { label: 'Kelas', value: peminjaman.kelas || '-' },
    { label: 'Petugas', value: peminjaman.petugasNama || settings.pustakawan || 'Petugas' },
  ];

  metaRows.forEach((row) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = row.rose ? '#be123c' : '#475569';
    ctx.font = `${row.rose ? '700' : '400'} 10px ${RECEIPT_MONO_FONT}`;
    ctx.fillText(row.label, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.rose ? '#be123c' : '#0f172a';
    ctx.font = `${row.bold || row.rose ? '700' : '400'} 10px ${RECEIPT_MONO_FONT}`;
    let valText = String(row.value || '-');
    const maxValW = innerW * 0.62;
    while (valText.length > 4 && ctx.measureText(valText).width > maxValW) {
      valText = valText.slice(0, -2) + '…';
    }
    ctx.fillText(valText, logicalW - padX, y);
    y += 15.5;
  });

  y += 5;
  drawDashedDivider(y);
  y += 10;

  // --- BOOK LIST ---
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 10px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(`DAFTAR BUKU DIPINJAM (${peminjaman.items.length})`, padX, y);
  y += 16;

  itemWrapped.forEach(({ item, titleLines }) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 10px ${RECEIPT_MONO_FONT}`;
    titleLines.forEach((line) => {
      ctx.fillText(line, padX, y);
      y += 13;
    });

    ctx.fillStyle = '#475569';
    ctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
    ctx.fillText(`Barcode: ${item.barcode}`, padX, y + 1);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#047857';
    ctx.font = `600 9px ${RECEIPT_MONO_FONT}`;
    ctx.fillText(`[${item.status}]`, logicalW - padX, y + 1);
    ctx.textAlign = 'left';
    y += 20;
  });

  drawDashedDivider(y);
  y += 8;

  // --- BARCODE ---
  const bcCanvas = document.createElement('canvas');
  try {
    JsBarcode(bcCanvas, peminjaman.nomorPeminjaman || '00000', {
      format: 'CODE128',
      width: 2.2,
      height: 54,
      fontSize: 18,
      displayValue: true,
      margin: 4,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
  } catch {
    // Fallback handled below
  }
  if (bcCanvas.width > 0 && bcCanvas.height > 0) {
    const drawH = 44;
    const drawW = Math.min(innerW - 8, (bcCanvas.width / bcCanvas.height) * drawH);
    ctx.drawImage(bcCanvas, (logicalW - drawW) / 2, y, drawW, drawH);
  }
  y += 52;

  drawDashedDivider(y);
  y += 10;

  // --- FOOTER ---
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  footerNoteLines.forEach((line) => {
    ctx.fillText(line, logicalW / 2, y);
    y += 12;
  });

  y += 4;
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 9.5px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(
    `Denda Rp${(settings.tarifDendaPerHari || 1000).toLocaleString('id-ID')} / hari / buku`,
    logicalW / 2,
    y
  );
  y += 16;

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 8px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(`Dicetak: ${new Date().toLocaleString('id-ID')}`, logicalW / 2, y);

  return canvas.toDataURL('image/png');
}

/**
 * Render and download Bukti Peminjaman Slip as high-resolution PNG (identical to Print & Preview)
 */
export async function downloadLoanReceiptPng(peminjaman: Peminjaman, settings: Settings) {
  const dataUrl = renderLoanReceiptDataUrl(peminjaman, settings);
  if (!dataUrl) return;
  triggerDataUrlDownload(
    dataUrl,
    `Bukti_Peminjaman_${peminjaman.nomorPeminjaman}_${peminjaman.namaAnggota.replace(/\s+/g, '_')}.png`
  );
}

/**
 * Print Bukti Peminjaman Slip using the exact same high-DPI canvas image as downloadLoanReceiptPng
 */
export function printLoanReceiptIdentical(peminjaman: Peminjaman, settings: Settings) {
  const dataUrl = renderLoanReceiptDataUrl(peminjaman, settings);
  if (!dataUrl) return;
  printReceiptImageDataUrl(dataUrl, 80, `Bukti_Peminjaman_${peminjaman.nomorPeminjaman}`);
}

/**
 * Shared high-DPI renderer for Bukti Pengembalian Slip (80mm thermal style).
 * Matches <BuktiPengembalianSlip /> 100% so Preview, Unduh PNG, and Cetak Struk are identical.
 */
export function renderReturnReceiptDataUrl(
  pengembalian: Pengembalian,
  settings: Settings
): string {
  const scale = 3;
  const logicalW = 302;
  const padX = 16;
  const padY = 16;
  const innerW = logicalW - padX * 2;

  const hasDenda = pengembalian.totalDenda > 0;
  const logicalH = hasDenda ? 364 : 338;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, logicalW - 1, logicalH - 1);

  const drawDashedDivider = (yPos: number) => {
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, yPos);
    ctx.lineTo(logicalW - padX, yPos);
    ctx.stroke();
    ctx.restore();
  };

  let y = padY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 13px ${RECEIPT_MONO_FONT}`;
  ctx.fillText((settings.namaSekolah || 'SMA NEGERI 1 KUDUS').toUpperCase(), logicalW / 2, y);
  y += 17;

  ctx.fillStyle = '#065f46';
  ctx.font = `700 11px ${RECEIPT_MONO_FONT}`;
  ctx.fillText('BUKTI PENGEMBALIAN BUKU', logicalW / 2, y);
  y += 15;

  ctx.fillStyle = '#475569';
  ctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus', logicalW / 2, y);
  y += 16;

  drawDashedDivider(y);
  y += 10;

  const rows: Array<{ label: string; value: string; bold?: boolean; rose?: boolean }> = [
    { label: 'No. Pengembalian', value: pengembalian.nomorPengembalian, bold: true },
    { label: 'Tanggal Kembali', value: pengembalian.tanggalKembali },
    { label: 'Peminjam', value: pengembalian.namaAnggota, bold: true },
    { label: 'Buku', value: pengembalian.judulBuku, bold: true },
    { label: 'Barcode', value: pengembalian.barcode },
    { label: 'Kondisi Buku', value: pengembalian.kondisiBuku, bold: true },
    {
      label: 'Keterlambatan',
      value: `${pengembalian.keterlambatanHari} hari`,
      bold: pengembalian.keterlambatanHari > 0,
      rose: pengembalian.keterlambatanHari > 0,
    },
  ];

  rows.forEach((row) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = `400 10px ${RECEIPT_MONO_FONT}`;
    ctx.fillText(row.label, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.rose ? '#e11d48' : '#0f172a';
    ctx.font = `${row.bold ? '700' : '400'} 10px ${RECEIPT_MONO_FONT}`;
    let valText = String(row.value || '-');
    const maxValW = innerW * 0.58;
    while (valText.length > 4 && ctx.measureText(valText).width > maxValW) {
      valText = valText.slice(0, -2) + '…';
    }
    ctx.fillText(valText, logicalW - padX, y);
    y += 17;
  });

  if (hasDenda) {
    ctx.fillStyle = '#fff1f2';
    ctx.fillRect(padX, y, innerW, 20);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#be123c';
    ctx.font = `700 10px ${RECEIPT_MONO_FONT}`;
    ctx.fillText('Total Denda', padX + 5, y + 5);
    ctx.textAlign = 'right';
    ctx.fillText(`Rp${pengembalian.totalDenda.toLocaleString('id-ID')}`, logicalW - padX - 5, y + 5);
    y += 26;
  }

  y += 4;
  drawDashedDivider(y);
  y += 8;

  const bcCanvas = document.createElement('canvas');
  try {
    JsBarcode(bcCanvas, pengembalian.nomorPengembalian || '00000', {
      format: 'CODE128',
      width: 2.2,
      height: 54,
      fontSize: 18,
      displayValue: true,
      margin: 4,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
  } catch {}
  if (bcCanvas.width > 0 && bcCanvas.height > 0) {
    const drawH = 44;
    const drawW = Math.min(innerW - 8, (bcCanvas.width / bcCanvas.height) * drawH);
    ctx.drawImage(bcCanvas, (logicalW - drawW) / 2, y, drawW, drawH);
  }
  y += 52;

  drawDashedDivider(y);
  y += 10;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = `400 9px ${RECEIPT_MONO_FONT}`;
  const noteLines = wrapCanvasTextLines(
    ctx,
    'Terima kasih telah membaca dan mengembalikan buku perpustakaan.',
    innerW - 8
  );
  noteLines.forEach((line) => {
    ctx.fillText(line, logicalW / 2, y);
    y += 12;
  });
  ctx.fillText(`Petugas: ${pengembalian.petugasNama || settings.pustakawan || 'Petugas'}`, logicalW / 2, y + 4);

  return canvas.toDataURL('image/png');
}

/**
 * Render and download Bukti Pengembalian Slip as high-resolution PNG (identical to Print & Preview)
 */
export async function downloadReturnReceiptPng(pengembalian: Pengembalian, settings: Settings) {
  const dataUrl = renderReturnReceiptDataUrl(pengembalian, settings);
  if (!dataUrl) return;
  triggerDataUrlDownload(
    dataUrl,
    `Bukti_Pengembalian_${pengembalian.nomorPengembalian}_${pengembalian.namaAnggota.replace(/\s+/g, '_')}.png`
  );
}

/**
 * Print Bukti Pengembalian Slip using the exact same high-DPI canvas image as downloadReturnReceiptPng
 */
export function printReturnReceiptIdentical(pengembalian: Pengembalian, settings: Settings) {
  const dataUrl = renderReturnReceiptDataUrl(pengembalian, settings);
  if (!dataUrl) return;
  printReceiptImageDataUrl(dataUrl, 80, `Bukti_Pengembalian_${pengembalian.nomorPengembalian}`);
}

/**
 * Shared high-DPI renderer for Bukti Pembayaran Denda Slip (90mm official receipt).
 * Matches <BuktiPembayaranDendaSlip /> 100% so Preview, Unduh PNG, and Cetak Struk are identical.
 */
export function renderFineReceiptDataUrl(denda: Denda, settings: Settings): string {
  const scale = 3;
  const logicalW = 340; // 90mm at 96dpi (~340px)
  const logicalH = 330;
  const padX = 20;
  const padY = 18;
  const innerW = logicalW - padX * 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, logicalW - 2, logicalH - 2);

  let y = padY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 14px ${RECEIPT_SANS_FONT}`;
  ctx.fillText((settings.namaSekolah || 'SMA NEGERI 1 KUDUS').toUpperCase(), logicalW / 2, y);
  y += 18;

  ctx.fillStyle = '#1e3a8a';
  ctx.font = `700 11.5px ${RECEIPT_SANS_FONT}`;
  ctx.fillText(settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus', logicalW / 2, y);
  y += 15;

  ctx.fillStyle = '#475569';
  ctx.font = `400 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText('KUDUS - JAWA TENGAH', logicalW / 2, y);
  y += 16;

  // Black badge
  const badgeW = 210;
  const badgeH = 22;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect((logicalW - badgeW) / 2, y, badgeW, badgeH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 10.5px ${RECEIPT_MONO_FONT}`;
  ctx.fillText('KUITANSI PEMBAYARAN DENDA', logicalW / 2, y + 6);
  y += badgeH + 10;

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(logicalW - padX, y);
  ctx.stroke();
  y += 12;

  const infoRows: Array<{ label: string; value: string; mono?: boolean; bold?: boolean }> = [
    { label: 'No. Kuitansi :', value: denda.nomorDenda, mono: true, bold: true },
    { label: 'Telah Terima Dari :', value: denda.namaAnggota, bold: true },
    {
      label: 'Jenis Denda :',
      value: `${denda.jenisDenda}${denda.jumlahHari > 0 ? ` (${denda.jumlahHari} hari)` : ''}`,
      bold: true,
    },
    {
      label: 'Tanggal Bayar :',
      value: denda.tanggalBayar || new Date().toLocaleDateString('id-ID'),
    },
  ];

  infoRows.forEach((row) => {
    const fontFamily = row.mono ? RECEIPT_MONO_FONT : RECEIPT_SANS_FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = `400 11px ${fontFamily}`;
    ctx.fillText(row.label, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = `${row.bold ? '700' : '400'} 11px ${fontFamily}`;
    ctx.fillText(String(row.value), logicalW - padX, y);
    y += 18;
  });

  // Highlighted amount box
  y += 4;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(padX, y, innerW, 30);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX, y, innerW, 30);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 11px ${RECEIPT_MONO_FONT}`;
  ctx.fillText('JUMLAH DIBAYAR :', padX + 10, y + 9);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#065f46';
  ctx.font = `800 13px ${RECEIPT_MONO_FONT}`;
  ctx.fillText(`Rp${denda.dendaDibayar.toLocaleString('id-ID')}`, logicalW - padX - 10, y + 8);
  y += 38;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = `400 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText('Sisa Tanggungan :', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#be123c';
  ctx.font = `700 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText(`Rp${denda.sisaDenda.toLocaleString('id-ID')} (${denda.status})`, logicalW - padX, y);
  y += 20;

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(logicalW - padX, y);
  ctx.stroke();
  y += 10;

  // Signatures
  const leftCenter = padX + innerW * 0.25;
  const rightCenter = padX + innerW * 0.75;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `400 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText('Pembayar,', leftCenter, y + 12);
  ctx.fillText(`Kudus, ${new Date().toLocaleDateString('id-ID')}`, rightCenter, y);
  ctx.fillText('Petugas Perpustakaan,', rightCenter, y + 13);

  ctx.font = `600 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText(`( ${denda.namaAnggota} )`, leftCenter, y + 52);
  ctx.fillStyle = '#172554';
  ctx.font = `700 10px ${RECEIPT_SANS_FONT}`;
  ctx.fillText(`( ${denda.petugasNama || settings.pustakawan || 'Petugas'} )`, rightCenter, y + 52);

  return canvas.toDataURL('image/png');
}

/**
 * Render and download Bukti Pembayaran Denda Slip as high-resolution PNG (identical to Print & Preview)
 */
export async function downloadFineReceiptPng(denda: Denda, settings: Settings) {
  const dataUrl = renderFineReceiptDataUrl(denda, settings);
  if (!dataUrl) return;
  triggerDataUrlDownload(
    dataUrl,
    `Kuitansi_Denda_${denda.nomorDenda}_${denda.namaAnggota.replace(/\s+/g, '_')}.png`
  );
}

/**
 * Print Bukti Pembayaran Denda Slip using the exact same high-DPI canvas image as downloadFineReceiptPng
 */
export function printFineReceiptIdentical(denda: Denda, settings: Settings) {
  const dataUrl = renderFineReceiptDataUrl(denda, settings);
  if (!dataUrl) return;
  printReceiptImageDataUrl(dataUrl, 90, `Kuitansi_Denda_${denda.nomorDenda}`);
}

/**
 * Official SMA Negeri 1 Kudus SVG Data URL for Canvas rendering when no custom logo URL is uploaded.
 * Matches <LogoSmasaKudus /> in KopSurat.tsx.
 */
const DEFAULT_SMASA_LOGO_SVG_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg viewBox="0 0 160 160" width="160" height="160" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M80 8L106 18L132 30L144 58L140 88L124 116L98 140L80 148L62 140L36 116L20 88L16 58L28 30L54 18L80 8Z" fill="#800020" stroke="#FACC15" stroke-width="3.5"/>
    <path d="M80 14L102 23L125 34L135 60L131 85L118 110L95 132L80 139L65 132L42 110L29 85L25 60L35 34L58 23L80 14Z" fill="#991B1B" stroke="#FDE047" stroke-width="1.2"/>
    <path d="M80 22C104 22 122 38 122 68C122 96 102 118 80 128C58 118 38 96 38 68C38 38 56 22 80 22Z" fill="#FACC15"/>
    <path d="M80 26C85 36 92 44 98 50C90 52 86 54 80 60C74 54 70 52 62 50C68 44 75 36 80 26Z" fill="#DC2626"/>
    <path d="M80 32C83 39 88 45 92 49C86 50 84 52 80 55C76 52 74 50 68 49C72 45 77 39 80 32Z" fill="#EA580C"/>
    <text x="80" y="65" text-anchor="middle" fill="#881337" font-size="16" font-family="Arial, Helvetica, sans-serif" font-weight="900" letter-spacing="1">SMA</text>
    <path d="M48 78C60 69 73 71 80 75C87 71 100 69 112 78C106 94 90 96 80 97C70 96 54 94 48 78Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
    <path d="M80 75V97" stroke="#0F172A" stroke-width="1.6"/>
    <path d="M54 82C62 76 72 78 77 80" stroke="#64748B" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M54 86C62 80 72 82 77 84" stroke="#64748B" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M83 80C88 78 98 76 106 82" stroke="#64748B" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M83 84C88 82 98 80 106 86" stroke="#64748B" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M42 98C60 93 100 93 118 98C117 114 102 128 80 136C58 128 43 114 42 98Z" fill="#0F172A" stroke="#FACC15" stroke-width="1.8"/>
    <text x="80" y="110" text-anchor="middle" fill="#F8FAFC" font-size="8.5" font-family="Arial, Helvetica, sans-serif" font-weight="bold" letter-spacing="1.2">NEGERI 1</text>
    <text x="80" y="124" text-anchor="middle" fill="#FACC15" font-size="12.5" font-family="Arial, Helvetica, sans-serif" font-weight="900" letter-spacing="2">KUDUS</text>
  </svg>`);

/**
 * Official Coat of Arms of Pemerintah Provinsi Jawa Tengah SVG Data URL for Canvas rendering
 * Matches <LogoProvinsiJawaTengah /> in KopSurat.tsx.
 */
const DEFAULT_PROVINSI_JATENG_LOGO_SVG_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg viewBox="0 0 160 160" width="160" height="160" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M80 10C106 12 128 28 136 56C142 84 130 114 106 130L80 142L54 130C30 114 18 84 24 56C32 28 54 12 80 10Z" fill="#DC2626" stroke="#1E293B" stroke-width="2.2"/>
    <path d="M80 17C102 19 121 33 128 58C133 82 123 108 102 122L80 132L58 122C37 108 27 82 32 58C39 33 58 19 80 17Z" fill="#84CC16" stroke="#FACC15" stroke-width="2"/>
    <polygon points="36,92 62,64 82,88 100,64 124,92" fill="#14532D"/>
    <path d="M70 92L74 68H86L90 92H70Z" fill="#0F172A"/>
    <polygon points="77,68 80,44 83,68" fill="#0F172A"/>
    <path d="M38 92H122C118 108 102 119 80 124C58 119 42 108 38 92Z" fill="#0284C7"/>
    <path d="M46 100C58 97 68 103 80 100C92 97 102 103 114 100" stroke="#FDE047" stroke-width="1.6"/>
    <path d="M52 108C62 106 70 110 80 108C90 106 98 110 108 108" stroke="#FFFFFF" stroke-width="1.4"/>
    <path d="M40 90C34 68 40 44 58 30" stroke="#FACC15" stroke-width="4" stroke-linecap="round"/>
    <path d="M120 90C126 68 120 44 102 30" stroke="#15803D" stroke-width="4" stroke-linecap="round"/>
    <polygon points="80,19 83,27 91,27.5 85,32 87,40 80,35.5 73,40 75,32 69,27.5 77,27" fill="#FACC15" stroke="#854D0E" stroke-width="0.9"/>
    <rect x="44" y="122" width="72" height="10" rx="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2"/>
    <text x="80" y="129" text-anchor="middle" fill="#0F172A" font-size="6.2" font-family="Arial, Helvetica, sans-serif" font-weight="900" letter-spacing="0.8">JAWA TENGAH</text>
    <path d="M30 135C52 143 108 143 130 135L126 144C104 150 56 150 34 144L30 135Z" fill="#F8FAFC" stroke="#0F172A" stroke-width="1"/>
  </svg>`);

/**
 * Helper to draw a rounded rectangle path on Canvas
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Helper to draw an image with object-fit: cover inside a box
 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / (img.height || 1);
  const boxRatio = w / (h || 1);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Helper to draw an image or canvas with object-fit: contain inside a box (zero stretching/squashing)
 */
function drawImageContain(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  alignX: 'left' | 'center' | 'right' = 'center',
  alignY: 'top' | 'center' | 'bottom' = 'center'
) {
  const srcW = source.width || 1;
  const srcH = source.height || 1;
  const scale = Math.min(maxW / srcW, maxH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx =
    alignX === 'left' ? x : alignX === 'right' ? x + maxW - drawW : x + (maxW - drawW) / 2;
  const dy =
    alignY === 'top' ? y : alignY === 'bottom' ? y + maxH - drawH : y + (maxH - drawH) / 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();
}

/**
 * Render Member Card (Kartu Anggota - Front & Back) to a high-resolution PNG Data URL
 * Fully matches the chosen template (klasik, modern, minimalis, emas, vertikal),
 * card size (cr80, id2, b4_badge), print layout (perpus_depan_belakang, atas_bawah, depan_saja, combo),
 * color theme, member photo, NIS/NIP 1D Barcode, and Member ID QR Code.
 * Both Download (Unduh Kartu) and Print (Cetak Kartu) use this exact renderer so their output is 100% identical.
 */
export async function renderMemberCardDataUrl(
  anggota: Anggota,
  settings: Settings,
  includeBackOverride?: boolean,
  options?: {
    transparentBackdrop?: boolean;
    templateOverride?: Settings['ktaTemplate'];
    onlyBack?: boolean;
  }
): Promise<{
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  template: string;
  ukuranKartu: string;
}> {
  const configuredLayout =
    settings.ktaSusunanCetak === 'depan_saja' ? 'depan_saja' : 'perpus_depan_belakang';
  const rawSusunan =
    includeBackOverride === false ? 'depan_saja' : configuredLayout;

  const ukuranKartu = 'cr80';
  const sizeScale = 1.0;

  const template = options?.templateOverride || settings.ktaTemplate || 'klasik';
  const susunanCetak = includeBackOverride === false ? 'depan_saja' : rawSusunan;

  const isOnlyBack = Boolean(options?.onlyBack);
  const includeFront = !isOnlyBack;
  const includeBack = isOnlyBack || susunanCetak !== 'depan_saja';
  const isStackedVertically = false;
  const isPortrait = template === 'vertikal' || template === 'id_guru_disdikbud';
  const showBothSides = includeFront && includeBack;

  // Physical mm dimensions for printing
  const singleWMm = (isPortrait ? 53.98 : 85.6) * sizeScale;
  const singleHMm = (isPortrait ? 85.6 : 53.98) * sizeScale;
  const gapMm = showBothSides ? 3.5 : 0;
  const totalWidthMm =
    showBothSides && !isStackedVertically ? +(singleWMm * 2 + gapMm).toFixed(2) : +singleWMm.toFixed(2);
  const totalHeightMm =
    showBothSides && isStackedVertically ? +(singleHMm * 2 + gapMm).toFixed(2) : +singleHMm.toFixed(2);

  // Base pixel dimensions (high-DPI ~200 DPI at 1x, scaled further for crispness)
  const dpiMultiplier = 1.5;
  const baseW = isPortrait ? 436 : 680;
  const baseH = isPortrait ? 690 : 428;
  const gap = showBothSides ? 28 : 0;
  const pad = options?.transparentBackdrop ? 4 : 24;

  const totalBaseW = showBothSides && !isStackedVertically ? baseW * 2 + gap + pad * 2 : baseW + pad * 2;
  const totalBaseH = showBothSides && isStackedVertically ? baseH * 2 + gap + pad * 2 : baseH + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalBaseW * sizeScale * dpiMultiplier);
  canvas.height = Math.round(totalBaseH * sizeScale * dpiMultiplier);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', widthMm: totalWidthMm, heightMm: totalHeightMm, template, ukuranKartu };
  }

  ctx.scale(sizeScale * dpiMultiplier, sizeScale * dpiMultiplier);

  if (!options?.transparentBackdrop) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, totalBaseW, totalBaseH);
  }

  // Canvas word-wrap helper
  const wrapCanvasLines = (text: string, maxWidthPx: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidthPx && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.length > 0 ? lines : [''];
  };

  // Canvas justified text (rata kanan-kiri) helper
  const drawJustifiedCanvasLine = (
    lineText: string,
    x: number,
    y: number,
    maxWidth: number,
    isLastLine: boolean
  ) => {
    const words = lineText.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1 || isLastLine) {
      ctx.textAlign = 'left';
      ctx.fillText(lineText, x, y);
      return;
    }

    const totalWordsWidth = words.reduce((acc, w) => acc + ctx.measureText(w).width, 0);
    const remainingSpace = maxWidth - totalWordsWidth;
    // If the line has excessive remaining space (> 42%), left-align naturally to prevent awkward over-stretching
    if (remainingSpace > maxWidth * 0.42) {
      ctx.textAlign = 'left';
      ctx.fillText(lineText, x, y);
      return;
    }

    const spaceWidth = remainingSpace / (words.length - 1);
    let curX = x;
    ctx.textAlign = 'left';
    words.forEach((w) => {
      ctx.fillText(w, curX, y);
      curX += ctx.measureText(w).width + spaceWidth;
    });
  };

  // Theme colors matching KTA_COLOR_THEMES in KartuAnggota.tsx
  const themeKey = settings.ktaWarnaTema || 'blue';
  const themePalette: Record<
    string,
    { primary: string; middle: string; secondary: string; accent: string; badge: string; textDark: string }
  > = {
    blue: { primary: '#1e3a8a', middle: '#1e40af', secondary: '#172554', accent: '#fde047', badge: '#172554', textDark: '#1e3a8a' },
    emerald: { primary: '#022c22', middle: '#115e59', secondary: '#020617', accent: '#6ee7b7', badge: '#022c22', textDark: '#064e3b' },
    indigo: { primary: '#1e1b4b', middle: '#312e81', secondary: '#020617', accent: '#fde047', badge: '#1e1b4b', textDark: '#312e81' },
    purple: { primary: '#3b0764', middle: '#4a044e', secondary: '#020617', accent: '#fde047', badge: '#2e1065', textDark: '#4c1d95' },
    maroon: { primary: '#4c0519', middle: '#7f1d1d', secondary: '#020617', accent: '#fde047', badge: '#4c0519', textDark: '#881337' },
    teal: { primary: '#042f2e', middle: '#155e75', secondary: '#020617', accent: '#a5f3fc', badge: '#042f2e', textDark: '#134e4a' },
    gold: { primary: '#0a0a0a', middle: '#1c1917', secondary: '#0a0a0a', accent: '#fbbf24', badge: '#171717', textDark: '#1c1917' },
    slate: { primary: '#0f172a', middle: '#1e293b', secondary: '#09090b', accent: '#fde047', badge: '#020617', textDark: '#0f172a' },
  };
  const pal = themePalette[themeKey] || themePalette.blue;
  const isMinimalis = template === 'minimalis';
  const isGold = template === 'emas';
  const isModern = template === 'modern';

  const showFoto = settings.ktaTampilkanFoto !== false;
  const showNomorAnggota = settings.ktaTampilkanNomorAnggota !== false;
  const showMasaBerlaku = settings.ktaTampilkanMasaBerlaku !== false;
  const showWatermark = settings.ktaTampilkanWatermark !== false;
  const watermarkText = settings.ktaInisialLogo || 'SMASA';

  const modeKode = settings.ktaModeKode || 'barcode_dan_qr';
  const showQrCode = settings.ktaTampilkanQrCode !== false && modeKode !== 'barcode_saja';
  const showBarcode1D = modeKode !== 'qr_saja';

  const headerSekolah = settings.ktaHeaderSekolah || settings.namaSekolah || 'SMA NEGERI 1 KUDUS';
  const headerPerpus = settings.ktaHeaderPerpus || settings.namaPerpustakaan || 'PERPUSTAKAAN SEKOLAH';
  const tagline = settings.ktaTagline || settings.tagline || 'Bersinergi • Berinovasi • Berprestasi';
  const teksFooter = settings.ktaTeksFooter || 'KARTU ANGGOTA PERPUSTAKAAN';

  const normJenis = (anggota.jenisAnggota || '').trim().toLowerCase();
  const isSiswa = normJenis === 'siswa';
  const rawNisNip = anggota.nisNip && anggota.nisNip.trim() !== '-' ? anggota.nisNip.trim() : '';
  const rawNisn = anggota.nisn && anggota.nisn.trim() !== '-' ? anggota.nisn.trim() : '';
  const rawNomorAnggota = anggota.nomorAnggota?.trim() || anggota.id;
  const barcodeSource = settings.ktaSumberBarcode || 'nisNip';

  // Student NIS extraction: prioritize clean NIS number without slashes
  let studentNis = rawNisNip;
  if (studentNis.includes('/')) {
    const parts = studentNis.split('/').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 1) studentNis = parts[0];
  }
  if (!studentNis) {
    studentNis = rawNomorAnggota;
  }

  // Student NISN extraction (for student identity table in OSIS card)
  let studentNisn = rawNisn;
  if (rawNisNip.includes('/')) {
    const parts = rawNisNip.split('/').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2 && !studentNisn) studentNisn = parts[1];
  }

  let barcodeRawSource = isSiswa ? studentNis : (rawNisNip || rawNomorAnggota);
  let barcodeSourceLabel = isSiswa ? 'NIS' : 'NIS/NIP';
  if (barcodeSource === 'nomorAnggota') {
    barcodeRawSource = rawNomorAnggota;
    barcodeSourceLabel = 'NO. ANGGOTA';
  } else if (barcodeSource === 'nisn') {
    // Pada siswa, barcode tetap menggunakan NIS sesuai permintaan pengguna
    barcodeRawSource = isSiswa ? studentNis : (rawNisn || rawNisNip || rawNomorAnggota);
    barcodeSourceLabel = isSiswa ? 'NIS' : (rawNisn ? 'NISN' : 'ID');
  } else {
    barcodeRawSource = isSiswa ? studentNis : (rawNisNip || rawNomorAnggota);
    barcodeSourceLabel = isSiswa ? 'NIS' : (rawNisNip ? 'NIP' : 'ID');
  }

  // Bersihkan teks barcode dari label dan slash
  let cleanBarcodeText = barcodeRawSource;
  if (cleanBarcodeText.includes('/')) {
    cleanBarcodeText = cleanBarcodeText.split('/')[0].trim();
  }
  cleanBarcodeText =
    cleanBarcodeText.replace(/^(NIS\/NIP|NIS|NISN|NIP|NO\.?\s*ANGGOTA)[:\s]*/i, '').trim() ||
    barcodeRawSource;

  const barcodeRaw = cleanBarcodeText.replace(/\s+/g, '') || rawNomorAnggota;
  const barcodeText = cleanBarcodeText;
  const qrMemberIdValue = anggota.nomorAnggota || anggota.id || barcodeRaw;
  const identityInfo = getMemberCardIdentityInfo(anggota);
  const titimangsaInfo = getTanggalPersetujuanKartu(
    anggota.kelas,
    anggota.jenisAnggota,
    anggota.rombel,
    settings.ktaKotaTitimangsa || 'Kudus'
  );

  const memberPhotoImg = await loadMemberPhotoForCanvas(anggota);
  const customBgImg = await loadImageSafe(settings.ktaBgImageUrl || '');
  const logoSrc =
    settings.ktaLogoUrl ||
    (settings.ktaGunakanLogoWeb !== false ? settings.webLogoUrl : '') ||
    settings.kopLogoKananUrl ||
    DEFAULT_SMASA_LOGO_SVG_DATA_URL;
  const logoImg = (await loadImageSafe(logoSrc)) || (await loadImageSafe(DEFAULT_SMASA_LOGO_SVG_DATA_URL));

  let qrImg: HTMLImageElement | null = null;
  if (showQrCode) {
    try {
      const qrDataUrl = await QRCode.toDataURL(qrMemberIdValue, {
        width: 160,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      qrImg = await loadImageSafe(qrDataUrl);
    } catch {}
  }

  const xFront = pad;
  const yFront = pad;
  const cardRadius = 24;

  // =========================================================================
  // DRAW FRONT CARD (PORTRAIT OR HORIZONTAL)
  // =========================================================================
  if (includeFront) {
    if (template === 'osis_siswa') {
    // KARTU OSIS SISWA RESMI PEMPROV JATENG (680 x 428 Horizontal)
    const pemprovSrc =
      settings.ktaLogoPemprovUrl ||
      settings.kopLogoKiriUrl ||
      DEFAULT_PROVINSI_JATENG_LOGO_SVG_DATA_URL;
    const jatengLogoImg =
      (await loadImageSafe(pemprovSrc)) ||
      (await loadImageSafe(DEFAULT_PROVINSI_JATENG_LOGO_SVG_DATA_URL));
    const osisRightLogoImg = await loadImageSafe(
      settings.ktaLogoOsisUrl || settings.ktaLogoUrl || ''
    );
    const kepsekTtdImg = await loadImageSafe(
      settings.ktaOsisTtdUrl || settings.ttdKepalaSekolahUrl || ''
    );
    const kepsekStempelImg = await loadImageSafe(
      settings.ktaOsisStempelUrl || settings.stempelKepalaSekolahUrl || ''
    );
    const kepsekNama =
      settings.ktaOsisNamaPenandatangan ||
      settings.kepalaSekolah ||
      'Nur Afifuddin, S.Pd., M.Pd.';
    const kepsekNip =
      settings.ktaOsisNipPenandatangan ||
      settings.nipKepalaSekolah ||
      '19691119 199512 1 003';
    const kepsekJabatan =
      settings.ktaOsisJabatanPenandatangan ||
      settings.jabatanKepalaSekolah ||
      'Kepala SMA Negeri 1 Kudus';
    const osisShowTtd = settings.ktaOsisTampilkanTtd !== false;
    const osisShowStempel = settings.ktaOsisTampilkanStempel !== false;
    const osisTtdScale = (settings.ktaOsisTtdUkuran || 100) / 100;
    const osisTtdX = (settings.ktaOsisTtdOffsetX || 0) * 1.8;
    const osisTtdY = (settings.ktaOsisTtdOffsetY || 0) * 1.8;
    const osisStempelScale = (settings.ktaOsisStempelUkuran || 100) / 100;
    const osisStempelX = (settings.ktaOsisStempelOffsetX || 0) * 1.8;
    const osisStempelY = (settings.ktaOsisStempelOffsetY || 0) * 1.8;

    ctx.save();
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.clip();

    // Light Sky Blue Gradient Background matching reference photo
    const bgGrad = ctx.createLinearGradient(xFront, yFront, xFront + baseW, yFront + baseH);
    bgGrad.addColorStop(0, '#d8ecfa');
    bgGrad.addColorStop(0.5, '#c7e2f6');
    bgGrad.addColorStop(1, '#b6d8f2');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(xFront, yFront, baseW, baseH);

    // Subtle horizontal wave lines watermark
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.08)';
    ctx.lineWidth = 2;
    for (let wy = yFront + 12; wy < yFront + baseH; wy += 12) {
      ctx.beginPath();
      ctx.moveTo(xFront, wy);
      ctx.lineTo(xFront + baseW, wy);
      ctx.stroke();
    }

    const osisInstansiAtas =
      settings.ktaOsisInstansiAtas ||
      settings.kopInstansiAtas ||
      'PEMERINTAH PROVINSI JAWA TENGAH';
    const osisDinas =
      settings.ktaOsisDinas ||
      settings.kopDinas ||
      'DINAS PENDIDIKAN DAN KEBUDAYAAN';
    const osisAlamatSekolah =
      settings.ktaOsisAlamatSekolah ||
      'Jl. Pramuka No.41, Nganguk, Mlati Lor, Kec. Kota Kudus, Kabupaten Kudus 59319';
    const osisKontakSekolah =
      settings.ktaOsisKontakSekolah ||
      `Telp./Fax. (0291) 431368 Email : ${settings.email || 'sma1kds@yahoo.co.id'} Website : ${settings.website || 'http://sma1kudus.sch.id'}`;
    const osisTeksBerlaku =
      settings.ktaOsisTeksBerlaku || 'BERLAKU SELAMA\nMENJADI SISWA';
    const osisHeaderScale = (settings.ktaOsisUkuranTeksHeader || 100) / 100;
    const osisBioScale = (settings.ktaOsisUkuranTeksBiodata || 100) / 100;
    const osisFotoScale = (settings.ktaOsisUkuranFoto || 100) / 100;

    // Top Header: Pemprov Jateng / Custom Logo Left + Centered Text + Optional Logo Kanan
    if (jatengLogoImg) {
      ctx.drawImage(jatengLogoImg, xFront + 22, yFront + 14, 70, 70);
    }
    if (osisRightLogoImg) {
      ctx.drawImage(osisRightLogoImg, xFront + baseW - 76, yFront + 16, 52, 52);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${+(13.5 * osisHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      osisInstansiAtas.toUpperCase(),
      xFront + baseW / 2 + 12,
      yFront + 26
    );
    ctx.font = `800 ${+(13 * osisHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      osisDinas.toUpperCase(),
      xFront + baseW / 2 + 12,
      yFront + 43
    );
    ctx.fillStyle = '#020617';
    ctx.font = `900 ${+(20 * osisHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(headerSekolah.toUpperCase(), xFront + baseW / 2 + 12, yFront + 65);

    ctx.fillStyle = '#1e293b';
    ctx.font = `600 ${+(9.8 * osisHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      osisAlamatSekolah,
      xFront + baseW / 2 + 12,
      yFront + 79
    );
    ctx.font = `600 ${+(9.5 * osisHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      osisKontakSekolah,
      xFront + baseW / 2 + 12,
      yFront + 92
    );

    // Blue Geometric Batik Ornament Ribbon
    const ribbonY = yFront + 100;
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(xFront + 14, ribbonY, baseW - 28, 10);
    for (let ox = xFront + 24; ox < xFront + baseW - 20; ox += 22) {
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(ox, ribbonY + 5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Left: Blue-background Student Photo + "BERLAKU SELAMA MENJADI SISWA"
    const pW = Math.round(136 * osisFotoScale);
    const pH = Math.round(172 * osisFotoScale);
    const pX = xFront + 24;
    const pY = yFront + 122;
    ctx.save();
    traceRoundedRect(ctx, pX, pY, pW, pH, 6);
    ctx.clip();
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(pX, pY, pW, pH);
    if (memberPhotoImg) {
      drawImageCover(ctx, memberPhotoImg, pX, pY, pW, pH);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
      ctx.fillText('FOTO SISWA', pX + pW / 2, pY + pH / 2 + 4);
    }
    ctx.restore();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, pX, pY, pW, pH, 6);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${+(10 * osisBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    const berlakuLines = osisTeksBerlaku.split('\n');
    berlakuLines.forEach((bLine, bIdx) => {
      ctx.fillText(bLine.toUpperCase(), pX + pW / 2, pY + pH + 15 + bIdx * 12);
    });

    // Center: Student Identity Fields (NISN, Nama, TTL, Alamat, Agama, Kelamin)
    const kotaLahir = anggota.tempatLahir || 'Kudus';
    let formattedTtl = `${kotaLahir}, ${anggota.tanggalLahir || '-'}`;
    if (anggota.tanggalLahir) {
      const dt = new Date(anggota.tanggalLahir);
      if (!isNaN(dt.getTime())) {
        formattedTtl = `${kotaLahir}, ${dt.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}`;
      }
    }
    const nisnTableDisplay = isSiswa ? studentNisn : (rawNisn || rawNisNip || rawNomorAnggota);
    const agamaVal = anggota.agama || 'Islam';
    const kelaminVal = anggota.jenisKelamin === 'P' ? 'Perempuan' : 'Laki-laki';

    const osisRows: Array<[string, string, boolean]> = [
      ['NISN', nisnTableDisplay, true],
      ['Nama', anggota.nama, true],
      ['TTL', formattedTtl, false],
      ['Alamat', anggota.alamat || 'Kabupaten Kudus', false],
      ['Agama', agamaVal, false],
      ['Kelamin', kelaminVal, false],
    ];

    const colLblX = xFront + Math.max(136, pW) + 42;
    const colColonX = colLblX + Math.round(62 * osisBioScale);
    const colValX = colColonX + 10;
    let curY = yFront + 138;

    ctx.textAlign = 'left';
    osisRows.forEach(([lbl, val, isBold]) => {
      ctx.fillStyle = '#0f172a';
      ctx.font = `bold ${+(13 * osisBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(lbl, colLblX, curY);
      ctx.fillText(':', colColonX, curY);

      ctx.font = isBold
        ? `800 ${+(13.2 * osisBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`
        : `600 ${+(12.8 * osisBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      const maxValWidth = baseW - (colValX - xFront) - 88;
      if (lbl === 'Alamat' && ctx.measureText(val).width > maxValWidth) {
        const words = val.split(/\s+/);
        let l1 = '';
        let l2 = '';
        words.forEach((w) => {
          const test = l1 ? `${l1} ${w}` : w;
          if (ctx.measureText(test).width <= maxValWidth) {
            l1 = test;
          } else {
            l2 = l2 ? `${l2} ${w}` : w;
          }
        });
        ctx.fillText(l1, colValX, curY);
        if (l2) {
          curY += Math.round(16 * osisBioScale);
          ctx.fillText(l2.length > 36 ? l2.slice(0, 36) + '...' : l2, colValX, curY);
        }
      } else {
        const cleanVal = val.length > 34 ? val.slice(0, 34) + '...' : val;
        ctx.fillText(cleanVal, colValX, curY);
      }
      curY += Math.round(23 * osisBioScale);
    });

    // Right: Red-White Flag + "INDONESIA"
    const flagX = xFront + baseW - 80;
    const flagY = yFront + 126;
    const flagW = 58;
    const flagH = 38;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(flagX, flagY, flagW, flagH / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(flagX, flagY + flagH / 2, flagW, flagH / 2);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(flagX, flagY, flagW, flagH);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '900 9.5px Arial, Helvetica, sans-serif';
    ctx.fillText('INDONESIA', flagX + flagW / 2, flagY + flagH + 12);

    // Bottom Left: Barcode Box (Uses student NIS)
    const bcBoxX = xFront + 22;
    const bcBoxY = yFront + baseH - 82;
    ctx.fillStyle = '#ffffff';
    traceRoundedRect(ctx, bcBoxX, bcBoxY, 270, 66, 6);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const osisBcCanvas = generateBarcodeCanvas(
      studentNis.replace(/\s+/g, '') || barcodeRaw,
      studentNis
    );
    ctx.drawImage(osisBcCanvas, bcBoxX + 6, bcBoxY + 4, 258, 58);

    // Bottom Right: Principal Signature + School Stamp (Per-Card OSIS Settings)
    const sigCenterX = xFront + baseW - 145;
    const sigTopY = yFront + baseH - 96;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11.5px Arial, Helvetica, sans-serif';
    ctx.fillText(kepsekJabatan, sigCenterX, sigTopY);

    // School Stamp (Left of signature)
    if (osisShowStempel) {
      if (kepsekStempelImg) {
        const stW = 62 * osisStempelScale;
        const stH = 62 * osisStempelScale;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.drawImage(
          kepsekStempelImg,
          sigCenterX - 64 - stW / 2 + osisStempelX,
          sigTopY + 33 - stH / 2 + osisStempelY,
          stW,
          stH
        );
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(sigCenterX - 66 + osisStempelX, sigTopY + 32 + osisStempelY);
        ctx.scale(osisStempelScale, osisStempelScale);
        ctx.rotate((-10 * Math.PI) / 180);
        ctx.strokeStyle = 'rgba(49, 46, 129, 0.78)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(49, 46, 129, 0.82)';
        ctx.font = '900 5px Arial, Helvetica, sans-serif';
        ctx.fillText('PEMPROV JATENG', 0, -9);
        ctx.fillText('SMAN 1 KUDUS', 0, 2);
        ctx.fillText('DINAS PENDIDIKAN', 0, 12);
        ctx.restore();
      }
    }

    // Principal Signature
    if (osisShowTtd) {
      if (kepsekTtdImg) {
        const tW = 90 * osisTtdScale;
        const tH = 44 * osisTtdScale;
        ctx.drawImage(
          kepsekTtdImg,
          sigCenterX - tW / 2 + osisTtdX,
          sigTopY + 28 - tH / 2 + osisTtdY,
          tW,
          tH
        );
      } else {
        ctx.save();
        ctx.translate(sigCenterX + osisTtdX, sigTopY + 34 + osisTtdY);
        ctx.scale(osisTtdScale, osisTtdScale);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold italic 16px Arial, Helvetica, sans-serif';
        ctx.fillText('ttd', 0, 0);
        ctx.restore();
      }
    }

    ctx.fillStyle = '#020617';
    ctx.font = '800 12px Arial, Helvetica, sans-serif';
    ctx.fillText(kepsekNama, sigCenterX, sigTopY + 60);
    // Underline Principal Name
    const nameW = ctx.measureText(kepsekNama).width;
    ctx.fillRect(sigCenterX - nameW / 2, sigTopY + 62, nameW, 1.2);

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 10.5px Arial, Helvetica, sans-serif';
    ctx.fillText(`NIP. ${kepsekNip}`, sigCenterX, sigTopY + 75);

    ctx.restore();

    // Outer Border
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.stroke();
  } else if (template === 'id_guru_disdikbud') {
    // KARTU ID GURU & KARYAWAN DISDIKBUD PEMPROV JATENG (436 x 690 Vertical)
    const pemprovSrc =
      settings.ktaLogoPemprovUrl ||
      settings.kopLogoKiriUrl ||
      DEFAULT_PROVINSI_JATENG_LOGO_SVG_DATA_URL;
    const jatengLogoImg =
      (await loadImageSafe(pemprovSrc)) ||
      (await loadImageSafe(DEFAULT_PROVINSI_JATENG_LOGO_SVG_DATA_URL));
    const rightLogoImg = await loadImageSafe(
      settings.ktaLogoOsisUrl || settings.ktaLogoUrl || ''
    );
    const idCardShowTtdDepan = settings.ktaIdCardTampilkanTtdDepan ?? false;
    const idCardTtdImg = await loadImageSafe(
      settings.ktaIdCardTtdUrl || settings.ttdKepalaSekolahUrl || ''
    );
    const idCardStempelImg = await loadImageSafe(
      settings.ktaIdCardStempelUrl || settings.stempelKepalaSekolahUrl || ''
    );
    const idCardJabatan =
      settings.ktaIdCardJabatanPenandatangan ||
      settings.jabatanKepalaSekolah ||
      'Kepala SMA Negeri 1 Kudus';
    const idCardNama =
      settings.ktaIdCardNamaPenandatangan ||
      settings.kepalaSekolah ||
      'Nur Afifuddin, S.Pd., M.Pd.';
    const idCardNip =
      settings.ktaIdCardNipPenandatangan ||
      settings.nipKepalaSekolah ||
      '19691119 199512 1 003';
    const idCardShowTtd = settings.ktaIdCardTampilkanTtd !== false;
    const idCardShowStempel = settings.ktaIdCardTampilkanStempel !== false;
    const idCardTtdScale = (settings.ktaIdCardTtdUkuran || 100) / 100;
    const idCardTtdX = (settings.ktaIdCardTtdOffsetX || 0) * 1.8;
    const idCardTtdY = (settings.ktaIdCardTtdOffsetY || 0) * 1.8;
    const idCardStempelScale = (settings.ktaIdCardStempelUkuran || 100) / 100;
    const idCardStempelX = (settings.ktaIdCardStempelOffsetX || 0) * 1.8;
    const idCardStempelY = (settings.ktaIdCardStempelOffsetY || 0) * 1.8;

    ctx.save();
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.clip();

    // Clean Off-White / Silver Metallic Vertical Gradient
    const gGrad = ctx.createLinearGradient(xFront, yFront, xFront, yFront + baseH);
    gGrad.addColorStop(0, '#f8fafc');
    gGrad.addColorStop(0.5, '#f1f5f9');
    gGrad.addColorStop(1, '#e8eef6');
    ctx.fillStyle = gGrad;
    ctx.fillRect(xFront, yFront, baseW, baseH);

    const idCardInstansiBaris1 =
      settings.ktaIdCardInstansiBaris1 || 'PEMERINTAH PROVINSI';
    const idCardInstansiBaris2 =
      settings.ktaIdCardInstansiBaris2 || 'JAWA TENGAH';
    const idCardPitaTeks =
      settings.ktaIdCardPitaTeks && settings.ktaIdCardPitaTeks !== 'DISDIKBUD'
        ? settings.ktaIdCardPitaTeks
        : 'DINAS PENDIDIKAN';
    const idCardHeaderScale = (settings.ktaIdCardUkuranTeksHeader || 100) / 100;
    const idCardPitaScale = (settings.ktaIdCardUkuranTeksPita || 100) / 100;
    const idCardNamaScale = (settings.ktaIdCardUkuranTeksNama || 100) / 100;
    const idCardFotoScale = (settings.ktaIdCardUkuranFoto || 100) / 100;

    // Top Header: Pemprov Jateng Emblem Left + PEMERINTAH PROVINSI JAWA TENGAH
    if (jatengLogoImg) {
      ctx.drawImage(jatengLogoImg, xFront + 28, yFront + 28, 86, 86);
    }
    if (rightLogoImg) {
      ctx.drawImage(rightLogoImg, xFront + baseW - 88, yFront + 36, 64, 64);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${+(19 * idCardHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      idCardInstansiBaris1.toUpperCase(),
      rightLogoImg ? xFront + baseW / 2 + 10 : xFront + 266,
      yFront + 64
    );
    ctx.font = `900 ${+(20 * idCardHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      idCardInstansiBaris2.toUpperCase(),
      rightLogoImg ? xFront + baseW / 2 + 10 : xFront + 266,
      yFront + 90
    );

    // Black & Gold "DINAS PENDIDIKAN" Banner
    const bandY = yFront + 132;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(xFront, bandY, baseW, 4);
    ctx.fillRect(xFront, bandY + 7, baseW, 46);

    ctx.fillStyle = '#eab308';
    ctx.textAlign = 'center';
    const basePitaFont = idCardPitaTeks.length > 13 ? 25 : 30;
    ctx.font = `900 ${+(basePitaFont * idCardPitaScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(idCardPitaTeks.toUpperCase(), xFront + baseW / 2, bandY + 39);

    // Centered Portrait Photo with Rounded Corners
    const pW = Math.round((idCardShowTtdDepan ? 186 : 216) * idCardFotoScale);
    const pH = Math.round((idCardShowTtdDepan ? 240 : 278) * idCardFotoScale);
    const pX = xFront + (baseW - pW) / 2;
    const pY = idCardShowTtdDepan ? yFront + 196 : yFront + 216;

    ctx.save();
    traceRoundedRect(ctx, pX, pY, pW, pH, 16);
    ctx.clip();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(pX, pY, pW, pH);
    if (memberPhotoImg) {
      drawImageCover(ctx, memberPhotoImg, pX, pY, pW, pH);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px Arial, Helvetica, sans-serif';
      ctx.fillText('FOTO PEGAWAI', xFront + baseW / 2, pY + pH / 2 + 5);
    }
    ctx.restore();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, pX, pY, pW, pH, 16);
    ctx.stroke();

    // Bottom Identity: Bold Name & NIP (+ Optional Front Signature Block)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090b';
    ctx.font = `900 ${+((idCardShowTtdDepan ? 20 : 22) * idCardNamaScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    const cleanGuruName =
      anggota.nama.length > 28 ? anggota.nama.slice(0, 28) + '...' : anggota.nama;
    const nameY = idCardShowTtdDepan ? yFront + 474 : yFront + 566;
    ctx.fillText(cleanGuruName, xFront + baseW / 2, nameY);

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 ${+((idCardShowTtdDepan ? 15 : 17) * idCardNamaScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(`NIP. ${rawNisNip || anggota.nomorAnggota}`, xFront + baseW / 2, nameY + 26);

    if (idCardShowTtdDepan) {
      const fSigCenterX = xFront + baseW / 2;
      const fSigTopY = nameY + 52;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xFront + 60, fSigTopY - 12);
      ctx.lineTo(xFront + baseW - 60, fSigTopY - 12);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px Arial, Helvetica, sans-serif';
      ctx.fillText(idCardJabatan, fSigCenterX, fSigTopY);

      if (idCardShowStempel) {
        if (idCardStempelImg) {
          const stW = 54 * idCardStempelScale;
          const stH = 54 * idCardStempelScale;
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(
            idCardStempelImg,
            fSigCenterX - 58 - stW / 2 + idCardStempelX,
            fSigTopY + 26 - stH / 2 + idCardStempelY,
            stW,
            stH
          );
          ctx.restore();
        }
      }

      if (idCardShowTtd) {
        if (idCardTtdImg) {
          const tW = 82 * idCardTtdScale;
          const tH = 40 * idCardTtdScale;
          ctx.drawImage(
            idCardTtdImg,
            fSigCenterX - tW / 2 + idCardTtdX,
            fSigTopY + 24 - tH / 2 + idCardTtdY,
            tW,
            tH
          );
        } else {
          ctx.save();
          ctx.translate(fSigCenterX + idCardTtdX, fSigTopY + 28 + idCardTtdY);
          ctx.scale(idCardTtdScale, idCardTtdScale);
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold italic 14px Arial, Helvetica, sans-serif';
          ctx.fillText('ttd', 0, 0);
          ctx.restore();
        }
      }

      ctx.fillStyle = '#020617';
      ctx.font = '800 11.5px Arial, Helvetica, sans-serif';
      ctx.fillText(idCardNama, fSigCenterX, fSigTopY + 52);
      const nw = ctx.measureText(idCardNama).width;
      ctx.fillRect(fSigCenterX - nw / 2, fSigTopY + 54, nw, 1.1);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 10px Arial, Helvetica, sans-serif';
      ctx.fillText(`NIP. ${idCardNip}`, fSigCenterX, fSigTopY + 66);
    }

    ctx.restore();

    // Outer Border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.stroke();
  } else if (isPortrait) {
    // Portrait Lanyard Card (436 x 690)
    ctx.save();
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.clip();

    const grad = ctx.createLinearGradient(xFront, yFront, xFront, yFront + baseH);
    grad.addColorStop(0, pal.primary);
    grad.addColorStop(0.5, pal.middle);
    grad.addColorStop(1, pal.secondary);
    ctx.fillStyle = grad;
    ctx.fillRect(xFront, yFront, baseW, baseH);

    if (customBgImg) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      drawImageCover(ctx, customBgImg, xFront, yFront, baseW, baseH);
      ctx.restore();
    }

    // Lanyard Slot Hole
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    traceRoundedRect(ctx, xFront + baseW / 2 - 36, yFront + 16, 72, 12, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (showWatermark) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.textAlign = 'center';
      ctx.font = '900 68px Arial, Helvetica, sans-serif';
      ctx.fillText(watermarkText, xFront + baseW / 2, yFront + 240);
    }

    // Logo Circle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(xFront + baseW / 2, yFront + 68, 28, 0, Math.PI * 2);
    ctx.fill();
    if (logoImg) {
      ctx.drawImage(logoImg, xFront + baseW / 2 - 23, yFront + 45, 46, 46);
    }

    const perpusHeaderScale = (settings.ktaPerpusUkuranTeksHeader || 100) / 100;
    const perpusBioScale = (settings.ktaPerpusUkuranTeksBiodata || 100) / 100;
    const perpusFotoScale = (settings.ktaPerpusUkuranFoto || 100) / 100;

    // Header
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.accent;
    ctx.font = `800 ${+(16 * perpusHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(headerSekolah.toUpperCase(), xFront + baseW / 2, yFront + 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${+(14 * perpusHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(headerPerpus, xFront + baseW / 2, yFront + 141);

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(xFront + 28, yFront + 154, baseW - 56, 1.5);

    // Photo Box Centered
    const pW = Math.round(154 * perpusFotoScale);
    const pH = Math.round(200 * perpusFotoScale);
    const pX = xFront + (baseW - pW) / 2;
    const pY = yFront + 174;

    if (showFoto) {
      ctx.save();
      traceRoundedRect(ctx, pX, pY, pW, pH, 12);
      ctx.clip();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(pX, pY, pW, pH);

      if (memberPhotoImg) {
        drawImageCover(ctx, memberPhotoImg, pX, pY, pW, pH);
      } else {
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'center';
        ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
        ctx.fillText('FOTO 2×3', xFront + baseW / 2, pY + pH / 2 + 4);
      }

      ctx.fillStyle = pal.badge;
      ctx.fillRect(pX, pY + pH - 26, pW, 26);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px Arial, Helvetica, sans-serif';
      ctx.fillText(anggota.jenisAnggota.toUpperCase(), xFront + baseW / 2, pY + pH - 9);
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3.5;
      traceRoundedRect(ctx, pX, pY, pW, pH, 12);
      ctx.stroke();
    }

    // Identity Text Below Photo - adaptive full name display without truncation
    let idY = showFoto ? pY + pH + 28 : yFront + 242;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';

    const rawMemberName = (anggota.nama || '').trim();
    let nameFontSize = +(19 * perpusBioScale).toFixed(1);
    if (rawMemberName.length > 34) {
      nameFontSize = +(14.5 * perpusBioScale).toFixed(1);
    } else if (rawMemberName.length > 24) {
      nameFontSize = +(16.5 * perpusBioScale).toFixed(1);
    }
    ctx.font = `800 ${nameFontSize}px Arial, Helvetica, sans-serif`;
    const nameLines = wrapCanvasLines(rawMemberName, baseW - 52);
    const nameLineHeight = Math.round(nameFontSize * 1.18);
    nameLines.forEach((nLine, nIdx) => {
      ctx.fillText(nLine, xFront + baseW / 2, idY + nIdx * nameLineHeight);
    });
    idY += (nameLines.length - 1) * nameLineHeight + 24;

    if (showNomorAnggota) {
      ctx.fillStyle = '#dbeafe';
      ctx.font = `bold ${+(13 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(`No. Anggota: ${anggota.nomorAnggota}`, xFront + baseW / 2, idY);
      idY += 22;
    }

    ctx.fillStyle = '#fcd34d';
    ctx.font = `bold ${+(13.5 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(`${identityInfo.idLabel}: ${identityInfo.idValue}`, xFront + baseW / 2, idY);

    idY += 21;
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${+(13 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(
      `Kelas / Unit: ${anggota.kelas || (anggota.jenisAnggota === 'Umum' ? 'Masyarakat Umum' : '-')}`,
      xFront + baseW / 2,
      idY
    );

    if (showMasaBerlaku) {
      idY += 20;
      ctx.fillStyle = '#6ee7b7';
      ctx.font = `600 ${+(12.5 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(
        `Berlaku: ${formatMasaBerlakuDisplay(anggota.masaBerlaku, anggota.kelas, anggota.jenisAnggota, anggota.rombel)}`,
        xFront + baseW / 2,
        idY
      );
    }

    // Bottom White Box for Barcode + QR
    const fY = yFront + baseH - 120;
    ctx.fillStyle = '#ffffff';
    traceRoundedRect(ctx, xFront + 18, fY, baseW - 36, 102, 12);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (showBarcode1D) {
      const bcCanvas = generateBarcodeCanvas(barcodeRaw, barcodeText);
      const bcW = showQrCode ? baseW - 156 : baseW - 56;
      ctx.drawImage(bcCanvas, xFront + 26, fY + 8, bcW, 68);
      ctx.fillStyle = '#172554';
      ctx.textAlign = 'center';
      ctx.font = '800 10.5px Arial, Helvetica, sans-serif';
      ctx.fillText(teksFooter.toUpperCase(), xFront + 26 + bcW / 2, fY + 91);
    }

    if (showQrCode && qrImg) {
      const qrSize = showBarcode1D ? 82 : 90;
      const qrX = showBarcode1D ? xFront + baseW - 112 : xFront + baseW - 120;
      ctx.drawImage(qrImg, qrX, fY + 10, qrSize, qrSize);
      if (!showBarcode1D) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#172554';
        ctx.font = '800 13.5px Arial, Helvetica, sans-serif';
        ctx.fillText(teksFooter.toUpperCase(), xFront + 32, fY + 38);
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 13px Arial, Helvetica, sans-serif';
        ctx.fillText(`ID: ${qrMemberIdValue}`, xFront + 32, fY + 60);
        ctx.fillStyle = '#64748b';
        ctx.font = '11px Arial, Helvetica, sans-serif';
        ctx.fillText('Scan QR Pintu Masuk', xFront + 32, fY + 80);
      }
    }

    ctx.restore();

    // Card Border
    ctx.strokeStyle = isGold ? '#fbbf24' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.stroke();
  } else {
    // Horizontal Card (680 x 428) — Klasik, Modern, Minimalis, Emas
    ctx.save();
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.clip();

    if (isMinimalis) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(xFront, yFront, baseW, baseH);
    } else {
      const grad = ctx.createLinearGradient(xFront, yFront, xFront + baseW, yFront + baseH);
      grad.addColorStop(0, pal.primary);
      grad.addColorStop(0.5, pal.middle);
      grad.addColorStop(1, pal.secondary);
      ctx.fillStyle = grad;
      ctx.fillRect(xFront, yFront, baseW, baseH);
    }

    if (customBgImg) {
      ctx.save();
      ctx.globalAlpha = isMinimalis ? 0.15 : 0.25;
      drawImageCover(ctx, customBgImg, xFront, yFront, baseW, baseH);
      ctx.restore();
    }

    if (isModern) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.moveTo(xFront + baseW - 180, yFront);
      ctx.lineTo(xFront + baseW, yFront);
      ctx.lineTo(xFront + baseW, yFront + 180);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (isGold) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.38)';
      ctx.lineWidth = 2;
      traceRoundedRect(ctx, xFront + 12, yFront + 12, baseW - 24, baseH - 24, 16);
      ctx.stroke();
    }

    if (showWatermark) {
      ctx.fillStyle = isMinimalis ? 'rgba(15,23,42,0.05)' : 'rgba(255,255,255,0.055)';
      ctx.textAlign = 'right';
      ctx.font = '900 54px Arial, Helvetica, sans-serif';
      ctx.fillText(watermarkText, xFront + baseW - 22, yFront + 68);
    }

    // Header Band
    if (isMinimalis) {
      const hGrad = ctx.createLinearGradient(xFront, yFront, xFront + baseW, yFront + 88);
      hGrad.addColorStop(0, pal.primary);
      hGrad.addColorStop(0.5, pal.middle);
      hGrad.addColorStop(1, pal.secondary);
      ctx.fillStyle = hGrad;
      ctx.fillRect(xFront, yFront, baseW, 88);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(xFront + 20, yFront + 88, baseW - 40, 1.5);
    }

    // Logo Circle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(xFront + 50, yFront + 45, 28, 0, Math.PI * 2);
    ctx.fill();
    if (logoImg) {
      drawImageContain(ctx, logoImg, xFront + 26, yFront + 21, 48, 48, 'center', 'center');
    }

    const perpusHeaderScale = (settings.ktaPerpusUkuranTeksHeader || 100) / 100;
    const perpusBioScale = (settings.ktaPerpusUkuranTeksBiodata || 100) / 100;
    const perpusFotoScale = (settings.ktaPerpusUkuranFoto || 100) / 100;

    // Header Text
    ctx.textAlign = 'left';
    ctx.fillStyle = isGold ? '#fcd34d' : pal.accent;
    ctx.font = `800 ${+(18.5 * perpusHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(headerSekolah.toUpperCase(), xFront + 88, yFront + 35);

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${+(15 * perpusHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(headerPerpus, xFront + 88, yFront + 56);

    ctx.fillStyle = isMinimalis ? 'rgba(255,255,255,0.85)' : '#bfdbfe';
    ctx.font = `${+(11.5 * perpusHeaderScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
    ctx.fillText(tagline, xFront + 88, yFront + 74);

    if (isModern || isMinimalis) {
      ctx.fillStyle = '#fbbf24';
      traceRoundedRect(
        ctx,
        xFront + baseW - 144,
        yFront + 26,
        120,
        28,
        isModern ? 14 : 6
      );
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = '900 11.5px Arial, Helvetica, sans-serif';
      ctx.fillText(anggota.jenisAnggota.toUpperCase(), xFront + baseW - 84, yFront + 44);
    }

    // Body: Photo + Member Details + QR
    const photoX = xFront + 24;
    const photoY = yFront + 104;
    const photoW = Math.round(138 * perpusFotoScale);
    const photoH = Math.round(184 * perpusFotoScale);
    const photoRadius = isModern ? 12 : 8;

    if (showFoto) {
      ctx.save();
      traceRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
      ctx.clip();
      ctx.fillStyle = isMinimalis ? '#f1f5f9' : '#e2e8f0';
      ctx.fillRect(photoX, photoY, photoW, photoH);

      if (memberPhotoImg) {
        drawImageCover(ctx, memberPhotoImg, photoX, photoY, photoW, photoH);
      } else {
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'center';
        ctx.font = 'bold 12px Arial, Helvetica, sans-serif';
        ctx.fillText('FOTO 2×3', photoX + photoW / 2, photoY + photoH / 2 + 4);
      }

      ctx.restore();

      ctx.strokeStyle = isGold ? '#fcd34d' : isMinimalis ? '#cbd5e1' : 'rgba(255,255,255,0.88)';
      ctx.lineWidth = isMinimalis ? 2 : 3;
      traceRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius);
      ctx.stroke();
    }

    const bioOffsetX = Number(settings.ktaPerpusBioOffsetX || 0);
    const bioOffsetY = Number(settings.ktaPerpusBioOffsetY || 0);
    const baseInfoX = showFoto ? photoX + Math.max(138, photoW) + 20 : xFront + 28;
    const infoX = baseInfoX + bioOffsetX;
    let infoY = yFront + 126 + bioOffsetY;
    ctx.textAlign = 'left';

    ctx.fillStyle = isMinimalis ? pal.textDark : isGold ? '#fde68a' : '#ffffff';
    const maxNameWidth = baseW - (baseInfoX - xFront) - (showQrCode ? 124 : 28);
    const rawMemberName = (anggota.nama || '').trim();
    let nameFontSize = +(20 * perpusBioScale).toFixed(1);
    if (rawMemberName.length > 34) {
      nameFontSize = +(15.5 * perpusBioScale).toFixed(1);
    } else if (rawMemberName.length > 24) {
      nameFontSize = +(17.5 * perpusBioScale).toFixed(1);
    }
    ctx.font = `800 ${nameFontSize}px Arial, Helvetica, sans-serif`;
    const nameLines = wrapCanvasLines(rawMemberName, maxNameWidth);
    const nameLineHeight = Math.round(nameFontSize * 1.18);
    nameLines.forEach((nLine, nIdx) => {
      ctx.fillText(nLine, infoX, infoY + nIdx * nameLineHeight);
    });

    if (isMinimalis) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(infoX, infoY + (nameLines.length - 1) * nameLineHeight + 8, maxNameWidth, 2);
    }

    infoY += (nameLines.length - 1) * nameLineHeight + 8;

    const detailRows: Array<[string, string, string]> = [];
    if (showNomorAnggota) {
      detailRows.push(['No Anggota', anggota.nomorAnggota, isMinimalis ? '#334155' : '#ffffff']);
    }
    detailRows.push([
      identityInfo.idLabel,
      identityInfo.idValue,
      isMinimalis ? '#0f172a' : '#fcd34d',
    ]);
    detailRows.push([
      'Kelas / Unit',
      anggota.kelas || (anggota.jenisAnggota === 'Umum' ? 'Masyarakat Umum' : '-'),
      isMinimalis ? '#1e293b' : '#ffffff',
    ]);
    if (showMasaBerlaku) {
      detailRows.push([
        'Masa Berlaku',
        formatMasaBerlakuDisplay(anggota.masaBerlaku, anggota.kelas, anggota.jenisAnggota, anggota.rombel),
        isMinimalis ? '#047857' : '#6ee7b7',
      ]);
    }

    const colonX = infoX + Math.round(108 * perpusBioScale);
    const valueX = colonX + Math.round(10 * perpusBioScale);
    infoY += Math.round(30 * perpusBioScale);
    detailRows.forEach(([lbl, val, valColor]) => {
      ctx.fillStyle = isMinimalis ? '#64748b' : '#bfdbfe';
      ctx.font = `600 ${+(13.5 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(lbl, infoX, infoY);

      ctx.fillStyle = isMinimalis ? '#94a3b8' : '#93c5fd';
      ctx.font = `600 ${+(13.5 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(':', colonX, infoY);

      ctx.fillStyle = valColor;
      ctx.font = `bold ${+(14 * perpusBioScale).toFixed(1)}px Arial, Helvetica, sans-serif`;
      ctx.fillText(val, valueX, infoY);
      infoY += Math.round(28 * perpusBioScale);
    });

    // Right QR Code on Body
    if (showQrCode && qrImg) {
      const qrOffsetX = Number(settings.ktaPerpusQrOffsetX || 0);
      const qrOffsetY = Number(settings.ktaPerpusQrOffsetY || 0);
      const qrBoxX = xFront + baseW - 116 + qrOffsetX;
      const qrBoxY = yFront + 124 + qrOffsetY;
      ctx.fillStyle = '#ffffff';
      traceRoundedRect(ctx, qrBoxX - 4, qrBoxY - 4, 96, 96, 8);
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.drawImage(qrImg, qrBoxX, qrBoxY, 88, 88);

      ctx.fillStyle = isMinimalis ? '#64748b' : '#fde68a';
      ctx.textAlign = 'center';
      ctx.font = 'bold 10.5px Arial, Helvetica, sans-serif';
      ctx.fillText(
        isMinimalis ? 'QR CHECK-IN' : `ID: ${qrMemberIdValue}`,
        qrBoxX + 44,
        qrBoxY + 107
      );
    }

    // Footer Barcode Strip
    const footerY = yFront + baseH - 96;
    if (isMinimalis) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(xFront, footerY, baseW, 96);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xFront, footerY);
      ctx.lineTo(xFront + baseW, footerY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      traceRoundedRect(ctx, xFront + 18, footerY - 6, baseW - 36, 82, 10);
      ctx.fill();
      ctx.strokeStyle = isGold ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    if (showBarcode1D) {
      const bcCanvas = generateBarcodeCanvas(barcodeRaw, barcodeText);
      drawImageContain(ctx, bcCanvas, xFront + 28, footerY + 2, 360, 66, 'left', 'center');
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 13.5px Arial, Helvetica, sans-serif';
      ctx.fillText(
        isMinimalis
          ? `ID Anggota: ${qrMemberIdValue} • ${barcodeRawSource || '-'}`
          : `QR CHECK-IN ID: ${qrMemberIdValue} • ${barcodeRawSource}`,
        xFront + 30,
        footerY + 40
      );
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = isMinimalis ? '#334155' : pal.textDark;
    ctx.font = '800 11.5px Arial, Helvetica, sans-serif';
    ctx.fillText(teksFooter.toUpperCase(), xFront + baseW - 30, footerY + 40);

    ctx.restore();

    // Outer Border of Horizontal Card
    ctx.strokeStyle = isGold ? '#fbbf24' : isMinimalis ? '#cbd5e1' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = isGold || isMinimalis ? 3 : 2;
    traceRoundedRect(ctx, xFront, yFront, baseW, baseH, cardRadius);
    ctx.stroke();
  }
}

  // =========================================================================
  // DRAW BACK OF CARD (IF INCLUDE BACK IS ACTIVE)
  // =========================================================================
  if (includeBack) {
    const xBack = isOnlyBack ? pad : isStackedVertically ? xFront : xFront + baseW + gap;
    const yBack = isOnlyBack ? pad : isStackedVertically ? yFront + baseH + gap : yFront;

    ctx.save();
    traceRoundedRect(ctx, xBack, yBack, baseW, baseH, cardRadius);
    ctx.clip();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(xBack, yBack, baseW, baseH);

    if (isPortrait) {
      // Lanyard slot indicator on vertical back card
      ctx.fillStyle = '#e2e8f0';
      traceRoundedRect(ctx, xBack + baseW / 2 - 36, yBack + 18, 72, 12, 6);
      ctx.fill();
    }

    // Header Title on Back matching KartuAnggota.tsx
    const titleY = isPortrait ? yBack + 54 : yBack + 36;
    ctx.fillStyle = pal.textDark;
    ctx.textAlign = 'center';
    ctx.font = isPortrait ? '800 14.5px Arial, Helvetica, sans-serif' : '800 15.5px Arial, Helvetica, sans-serif';
    ctx.fillText(
      (settings.ktaJudulTataTertib || 'TATA TERTIB ANGGOTA PERPUSTAKAAN').toUpperCase(),
      xBack + baseW / 2,
      titleY
    );

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xBack + 24, titleY + 10);
    ctx.lineTo(xBack + baseW - 24, titleY + 10);
    ctx.stroke();

    const defaultRules = [
      `Kartu ini adalah bukti sah keanggotaan Perpustakaan ${headerSekolah} dan wajib dibawa serta ditunjukkan saat berkunjung, membaca di tempat, maupun melakukan transaksi sirkulasi bahan pustaka.`,
      'Kartu tanda anggota bersifat pribadi, tidak dapat dipinjamkan, dialihkan, atau dipindahtangankan kepada pihak lain dalam bentuk apapun demi keamanan data transaksi pemustaka.',
      `Peminjaman koleksi maksimal ${settings.maksimalBukuPinjam || 3} eksemplar buku selama ${settings.lamaPeminjamanHari || 7} hari kalender dan dapat diperpanjang secara mandiri melalui aplikasi atau konfirmasi langsung kepada petugas sirkulasi.`,
      'Keterlambatan pengembalian buku pinjaman dikenakan sanksi denda administrasi sesuai peraturan tata tertib yang berlaku di lingkungan perpustakaan sekolah.',
      'Peminjam berkewajiban merawat keutuhan bahan pustaka; buku rusak, robek, tercoret, atau hilang wajib diganti dengan judul dan edisi yang sama atau senilai.',
      'Seluruh pemustaka wajib memelihara ketertiban, ketenangan, kebersihan, serta kesopanan di seluruh area perpustakaan fisik maupun akses layanan ruang baca digital.',
      'Apabila kartu anggota hilang atau mengalami kerusakan fisik, pemustaka wajib segera melapor ke bagian layanan sirkulasi untuk penonaktifan dan penerbitan kartu pengganti.',
    ];

    const isOldShortRules =
      Array.isArray(settings.ktaTataTertib) &&
      settings.ktaTataTertib.length <= 6 &&
      settings.ktaTataTertib.some((r) => String(r).includes('selama menjadi civitas akademika'));

    const rules =
      Array.isArray(settings.ktaTataTertib) && settings.ktaTataTertib.length > 0 && !isOldShortRules
        ? settings.ktaTataTertib
        : defaultRules;

    const sigBoxY = yBack + baseH - (isPortrait ? 114 : 104);
    const rulesTopY = titleY + (isPortrait ? 30 : 28);
    const rulesBottomLimit = sigBoxY - 16;

    const numColX = xBack + 24;
    const textColX = xBack + (isPortrait ? 44 : 46);
    const maxTextWidth = baseW - (isPortrait ? 68 : 70);

    // Pre-measure wrapped lines so we can adapt font size if vertical space is tight
    let fontSize = isPortrait ? 12 : 11.5;
    let lineHeight = isPortrait ? 16 : 14.5;
    let itemGap = isPortrait ? 5.5 : 3.5;

    ctx.font = `${fontSize}px Arial, Helvetica, sans-serif`;
    const activeRules = rules
      .slice(0, 7)
      .map((r) => String(r).replace(/^\s*\d+[\.\)]\s*/, '').trim());

    let wrappedItems = activeRules.map((r) => wrapCanvasLines(r, maxTextWidth));
    let totalLinesCount = wrappedItems.reduce((acc, lines) => acc + lines.length, 0);
    let totalNeededHeight =
      totalLinesCount * lineHeight + Math.max(0, activeRules.length - 1) * itemGap;

    if (totalNeededHeight > rulesBottomLimit - rulesTopY) {
      fontSize = isPortrait ? 11 : 10.5;
      lineHeight = isPortrait ? 14.5 : 13.5;
      itemGap = isPortrait ? 3.5 : 2;
      ctx.font = `${fontSize}px Arial, Helvetica, sans-serif`;
      wrappedItems = activeRules.map((r) => wrapCanvasLines(r, maxTextWidth));
    }

    let currentRuleY = rulesTopY;
    wrappedItems.forEach((lines, idx) => {
      if (currentRuleY > rulesBottomLimit) return;
      // Draw bullet number in bold primary color (hanging indent)
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.textDark;
      ctx.font = `bold ${fontSize}px Arial, Helvetica, sans-serif`;
      ctx.fillText(`${idx + 1}.`, numColX, currentRuleY);

      // Draw wrapped lines aligned cleanly and right-left justified (rapi kanan-kiri)
      ctx.fillStyle = '#334155';
      ctx.font = `${fontSize}px Arial, Helvetica, sans-serif`;
      lines.forEach((line, lineIdx) => {
        if (currentRuleY + lineIdx * lineHeight <= rulesBottomLimit + 4) {
          const isLastLine = lineIdx === lines.length - 1;
          drawJustifiedCanvasLine(
            line,
            textColX,
            currentRuleY + lineIdx * lineHeight,
            maxTextWidth,
            isLastLine
          );
        }
      });

      currentRuleY += lines.length * lineHeight + itemGap;
    });

    // Footer Signature & QR on Back
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xBack + 24, sigBoxY - 10);
    ctx.lineTo(xBack + baseW - 24, sigBoxY - 10);
    ctx.stroke();

    if (showQrCode && qrImg) {
      const qrBoxH = isPortrait ? 86 : 74;
      const qrBoxW = 74;
      ctx.fillStyle = '#ffffff';
      traceRoundedRect(ctx, xBack + 24, sigBoxY - 2, qrBoxW, qrBoxH, 8);
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.drawImage(qrImg, xBack + 27, sigBoxY + 1, 68, 68);
      if (isPortrait) {
        ctx.fillStyle = '#334155';
        ctx.textAlign = 'center';
        ctx.font = 'bold 9.5px Arial, Helvetica, sans-serif';
        ctx.fillText(qrMemberIdValue, xBack + 61, sigBoxY + 80);
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748b';
        ctx.font = '11.5px Arial, Helvetica, sans-serif';
        ctx.fillText(headerPerpus, xBack + 110, sigBoxY + 18);
        ctx.fillText(
          `Tanggal Persetujuan: ${titimangsaInfo.tanggalText}`,
          xBack + 110,
          sigBoxY + 36
        );
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 11px Arial, Helvetica, sans-serif';
        ctx.fillText(
          isMinimalis ? `ID: ${qrMemberIdValue}` : `ID Check-In: ${qrMemberIdValue}`,
          xBack + 110,
          sigBoxY + 54
        );
      }
    } else if (!isPortrait) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748b';
      ctx.font = '11.5px Arial, Helvetica, sans-serif';
      ctx.fillText(headerPerpus, xBack + 24, sigBoxY + 18);
      ctx.fillText(
        `Tanggal Persetujuan: ${titimangsaInfo.tanggalText}`,
        xBack + 24,
        sigBoxY + 36
      );
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 11px Arial, Helvetica, sans-serif';
      ctx.fillText(`ID Check-In: ${qrMemberIdValue}`, xBack + 24, sigBoxY + 54);
    }

    // Per-card Back Signature & Stamp Resolution
    const isOsisBack = template === 'osis_siswa';
    const isIdCardBack = template === 'id_guru_disdikbud';

    const backJabatan = isOsisBack
      ? settings.ktaOsisJabatanPenandatangan ||
        settings.jabatanKepalaSekolah ||
        'Kepala SMA Negeri 1 Kudus'
      : isIdCardBack
      ? settings.ktaIdCardJabatanPenandatangan ||
        settings.jabatanKepalaSekolah ||
        'Kepala SMA Negeri 1 Kudus'
      : settings.ktaJabatanPenandatangan || 'Kepala Perpustakaan,';

    const backNama = isOsisBack
      ? settings.ktaOsisNamaPenandatangan ||
        settings.kepalaSekolah ||
        'Nur Afifuddin, S.Pd., M.Pd.'
      : isIdCardBack
      ? settings.ktaIdCardNamaPenandatangan ||
        settings.kepalaSekolah ||
        'Nur Afifuddin, S.Pd., M.Pd.'
      : settings.ktaNamaPenandatangan ||
        settings.kepalaPerpustakaan ||
        'Drs. Eko Nur Budi, M.Pd';

    const backNip = isOsisBack
      ? settings.ktaOsisNipPenandatangan ||
        settings.nipKepalaSekolah ||
        '19691119 199512 1 003'
      : isIdCardBack
      ? settings.ktaIdCardNipPenandatangan ||
        settings.nipKepalaSekolah ||
        '19691119 199512 1 003'
      : settings.ktaNipPenandatangan ||
        settings.nipKepalaPerpustakaan ||
        '19690921 199802 1 001';

    const backTtdUrl = isOsisBack
      ? settings.ktaOsisTtdUrl || settings.ttdKepalaSekolahUrl || ''
      : isIdCardBack
      ? settings.ktaIdCardTtdUrl || settings.ttdKepalaSekolahUrl || ''
      : settings.ktaPerpusTtdUrl || settings.ttdKepalaPerpustakaanUrl || '';

    const backStempelUrl = isOsisBack
      ? settings.ktaOsisStempelUrl || settings.stempelKepalaSekolahUrl || ''
      : isIdCardBack
      ? settings.ktaIdCardStempelUrl || settings.stempelKepalaSekolahUrl || ''
      : settings.ktaPerpusStempelUrl ||
        settings.stempelKepalaPerpustakaanUrl ||
        settings.stempelKepalaSekolahUrl ||
        '';

    const backShowTtd = isOsisBack
      ? settings.ktaOsisTampilkanTtd !== false
      : isIdCardBack
      ? settings.ktaIdCardTampilkanTtd !== false
      : settings.ktaPerpusTampilkanTtd !== false;

    const backShowStempel = isOsisBack
      ? settings.ktaOsisTampilkanStempel !== false
      : isIdCardBack
      ? settings.ktaIdCardTampilkanStempel !== false
      : settings.ktaPerpusTampilkanStempel !== false;

    const backTtdScale =
      ((isOsisBack
        ? settings.ktaOsisTtdUkuran
        : isIdCardBack
        ? settings.ktaIdCardTtdUkuran
        : settings.ktaPerpusTtdUkuran) || 100) / 100;
    const backTtdX =
      ((isOsisBack
        ? settings.ktaOsisTtdOffsetX
        : isIdCardBack
        ? settings.ktaIdCardTtdOffsetX
        : settings.ktaPerpusTtdOffsetX) || 0) * 1.8;
    const backTtdY =
      ((isOsisBack
        ? settings.ktaOsisTtdOffsetY
        : isIdCardBack
        ? settings.ktaIdCardTtdOffsetY
        : settings.ktaPerpusTtdOffsetY) || 0) * 1.8;

    const backStempelScale =
      ((isOsisBack
        ? settings.ktaOsisStempelUkuran
        : isIdCardBack
        ? settings.ktaIdCardStempelUkuran
        : settings.ktaPerpusStempelUkuran) || 100) / 100;
    const backStempelX =
      ((isOsisBack
        ? settings.ktaOsisStempelOffsetX
        : isIdCardBack
        ? settings.ktaIdCardStempelOffsetX
        : settings.ktaPerpusStempelOffsetX) || 0) * 1.8;
    const backStempelY =
      ((isOsisBack
        ? settings.ktaOsisStempelOffsetY
        : isIdCardBack
        ? settings.ktaIdCardStempelOffsetY
        : settings.ktaPerpusStempelOffsetY) || 0) * 1.8;

    const backTtdImg = await loadImageSafe(backTtdUrl);
    const backStempelImg = await loadImageSafe(backStempelUrl);

    const backTtdAlign =
      !isOsisBack && !isIdCardBack && settings.ktaPerpusTtdAlign !== 'center' ? 'left' : 'center';
    const sigIsLeft = backTtdAlign === 'left';
    const sigAnchorX = sigIsLeft
      ? isPortrait
        ? xBack + baseW - 210
        : xBack + baseW - 215
      : isPortrait
      ? xBack + baseW - 145
      : xBack + baseW - 155;

    ctx.textAlign = sigIsLeft ? 'left' : 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '11px Arial, Helvetica, sans-serif';
    ctx.fillText(
      titimangsaInfo.fullTitimangsa,
      sigAnchorX,
      sigBoxY + (isPortrait ? 6 : 0)
    );

    ctx.fillStyle = '#1e293b';
    ctx.font = '11.5px Arial, Helvetica, sans-serif';
    ctx.fillText(backJabatan, sigAnchorX, sigBoxY + (isPortrait ? 20 : 14));

    const sigAreaTop = sigBoxY + (isPortrait ? 24 : 18);
    const sigAreaBottom = sigBoxY + (isPortrait ? 62 : 55);
    const sigAreaHeight = Math.max(24, sigAreaBottom - sigAreaTop);

    if (backShowStempel && backStempelImg) {
      const stSize = 56 * backStempelScale;
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawImageContain(
        ctx,
        backStempelImg,
        sigIsLeft
          ? sigAnchorX - 18 + backStempelX
          : sigAnchorX - 56 - stSize / 2 + backStempelX,
        sigAreaTop + sigAreaHeight / 2 - stSize / 2 + backStempelY,
        stSize,
        stSize,
        'center',
        'center'
      );
      ctx.restore();
    }

    if (backShowTtd) {
      if (backTtdImg) {
        const tMaxW = 104 * backTtdScale;
        const tMaxH = Math.max(sigAreaHeight, 44 * backTtdScale);
        drawImageContain(
          ctx,
          backTtdImg,
          sigIsLeft ? sigAnchorX + backTtdX : sigAnchorX - tMaxW / 2 + backTtdX,
          sigAreaTop + sigAreaHeight / 2 - tMaxH / 2 + backTtdY,
          tMaxW,
          tMaxH,
          sigIsLeft ? 'left' : 'center',
          'center'
        );
      } else {
        ctx.save();
        ctx.translate(sigAnchorX + backTtdX, sigAreaTop + sigAreaHeight / 2 + 5 + backTtdY);
        ctx.scale(backTtdScale, backTtdScale);
        ctx.textAlign = sigIsLeft ? 'left' : 'center';
        ctx.fillStyle = pal.textDark;
        ctx.font = 'bold italic 13.5px Arial, Helvetica, sans-serif';
        ctx.fillText('ttd', 0, 0);
        ctx.restore();
      }
    }

    ctx.fillStyle = pal.textDark;
    ctx.font = '800 12px Arial, Helvetica, sans-serif';
    ctx.fillText(backNama, sigAnchorX, sigBoxY + (isPortrait ? 72 : 66));
    const bNameW = ctx.measureText(backNama).width;
    ctx.fillRect(
      sigIsLeft ? sigAnchorX : sigAnchorX - bNameW / 2,
      sigBoxY + (isPortrait ? 74 : 68),
      bNameW,
      1.1
    );

    ctx.fillStyle = '#334155';
    ctx.font = '10.5px Arial, Helvetica, sans-serif';
    ctx.fillText(`NIP. ${backNip}`, sigAnchorX, sigBoxY + (isPortrait ? 86 : 80));

    ctx.restore();

    // Outer Border of Back Card
    ctx.strokeStyle = isGold ? '#f59e0b' : '#cbd5e1';
    ctx.lineWidth = isGold || isMinimalis ? 3 : 2;
    traceRoundedRect(ctx, xBack, yBack, baseW, baseH, cardRadius);
    ctx.stroke();
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthMm: totalWidthMm,
    heightMm: totalHeightMm,
    template,
    ukuranKartu,
  };
}

/**
 * Render and download Member Card (Kartu Anggota - Front & Back) as a high-resolution PNG image
 */
export async function downloadMemberCardPng(
  anggota: Anggota,
  settings: Settings,
  includeBackOverride?: boolean,
  templateOverride?: Settings['ktaTemplate'],
  options?: { onlyBack?: boolean }
) {
  const { dataUrl, template, ukuranKartu } = await renderMemberCardDataUrl(
    anggota,
    settings,
    includeBackOverride,
    { transparentBackdrop: true, templateOverride, onlyBack: options?.onlyBack }
  );
  if (!dataUrl) return;
  const sideLabel = options?.onlyBack ? '_BELAKANG' : includeBackOverride === false ? '_DEPAN' : '_LENGKAP';
  triggerDataUrlDownload(
    dataUrl,
    `Kartu_Anggota_${template.toUpperCase()}_${ukuranKartu.toUpperCase()}_${anggota.nomorAnggota}_${anggota.nama.replace(/\s+/g, '_')}${sideLabel}.png`
  );
}

/**
 * Print 1 or more Member Cards (Kartu Anggota) using the exact same high-resolution PNG rendering
 * as `downloadMemberCardPng`, guaranteeing 100% identical visual appearance between "Unduh Kartu" and "Cetak Kartu".
 */
export async function printMemberCardsIdentical(
  members: Anggota[],
  settings: Settings,
  includeBackOverride?: boolean,
  title: string = 'Cetak_Kartu_Anggota_Perpustakaan_SMASA',
  templateOverride?: Settings['ktaTemplate'],
  options?: { onlyBack?: boolean }
) {
  if (!members || members.length === 0) return;

  const renderedCards = await Promise.all(
    members.map((m) =>
      renderMemberCardDataUrl(m, settings, includeBackOverride, {
        transparentBackdrop: true,
        templateOverride,
        onlyBack: options?.onlyBack,
      })
    )
  );

  const validCards = renderedCards.filter((c) => Boolean(c.dataUrl));
  if (validCards.length === 0) {
    executeReliablePrint('printable-area', title);
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    executeReliablePrint('printable-area', title);
    return;
  }

  const cardsHtml = validCards
    .map(
      (c) => `
      <div class="kta-print-item" style="width: ${c.widthMm}mm; height: ${c.heightMm}mm;">
        <img src="${c.dataUrl}" alt="KTA" style="width: 100%; height: 100%; object-fit: contain; display: block;" />
      </div>
    `
    )
    .join('\n');

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          @page {
            margin: 8mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 4mm !important;
            font-family: Arial, Helvetica, sans-serif;
          }
          .kta-print-grid {
            display: flex;
            flex-wrap: wrap;
            gap: 6mm;
            align-items: flex-start;
            justify-content: center;
          }
          .kta-print-item {
            page-break-inside: avoid;
            break-inside: avoid;
          }
        </style>
      </head>
      <body>
        <div class="kta-print-grid">
          ${cardsHtml}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  }, 350);
}
