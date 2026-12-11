import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import { Anggota, Settings } from '../types';
import { triggerDataUrlDownload } from './printAndDownload';
import { getPaperPresetById, resolvePaperLayout } from './printPaperPresets';

export interface ParitySignatory {
  key?: string;
  roleLabel?: string;
  prefixLine?: string;
  jabatan: string;
  nama: string;
  nip: string;
  ttdUrl?: string;
  stempelUrl?: string;
  showTtd?: boolean;
  showStempel?: boolean;
  ttdUkuran?: number;
  ttdOffsetX?: number;
  ttdOffsetY?: number;
  stempelUkuran?: number;
  stempelOffsetX?: number;
  stempelOffsetY?: number;
  blockOffsetX?: number;
  blockOffsetY?: number;
}

const A4_W = 1588; // 210mm @ ~192 DPI (crisp 2x Retina)
const A4_H = 2246; // 297mm @ ~192 DPI

function loadImageSafe(src?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src || !src.trim()) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src.trim();
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = String(text || '').trim();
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

function generateBarcodeCanvas(value: string, width = 2.2, height = 56, fontSize = 16): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, value || 'EXP-000000', {
      format: 'CODE128',
      text: value || 'EXP-000000',
      width,
      height,
      fontSize,
      displayValue: true,
      margin: 4,
      background: '#ffffff',
      lineColor: '#0f172a',
      font: 'monospace',
    });
  } catch {
    canvas.width = 260;
    canvas.height = 70;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(value || 'EXP-000000', canvas.width / 2, 42);
    }
  }
  return canvas;
}

/**
 * Shared A4 multi-page image printer via hidden iframe.
 * Guarantees 100% pixel-identical output between Download PNG, Download PDF, and Print.
 */
export function printPagesIdentical(
  pageDataUrls: string[],
  title: string,
  paperWidthMm = 210,
  paperHeightMm = 297
) {
  if (!pageDataUrls.length) return;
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

  const pagesMarkup = pageDataUrls
    .map(
      (url, idx) =>
        `<div class="print-sheet-page" style="${
          idx < pageDataUrls.length - 1 ? 'page-break-after: always; break-after: page;' : ''
        }"><img src="${url}" alt="Halaman ${idx + 1}" /></div>`
    )
    .join('\n');

  doc.open();
  doc.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: ${paperWidthMm}mm ${paperHeightMm}mm; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; }
    .print-sheet-page { width: ${paperWidthMm}mm; height: ${paperHeightMm}mm; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #ffffff; }
    .print-sheet-page img { width: ${paperWidthMm}mm; height: ${paperHeightMm}mm; object-fit: contain; display: block; }
  </style>
</head>
<body>
  ${pagesMarkup}
</body>
</html>`);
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
      }, 3000);
    }
  }, 420);
}

export function printA4PagesIdentical(pageDataUrls: string[], title: string) {
  printPagesIdentical(pageDataUrls, title, 210, 297);
}

export function downloadPagesAsPdf(
  pageDataUrls: string[],
  filename: string,
  paperWidthMm = 210,
  paperHeightMm = 297
) {
  if (!pageDataUrls.length) return;
  const orientation = paperWidthMm > paperHeightMm ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [paperWidthMm, paperHeightMm],
  });
  pageDataUrls.forEach((dataUrl, idx) => {
    if (idx > 0) pdf.addPage([paperWidthMm, paperHeightMm], orientation);
    pdf.addImage(dataUrl, 'PNG', 0, 0, paperWidthMm, paperHeightMm, undefined, 'FAST');
  });
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function downloadA4PagesAsPdf(pageDataUrls: string[], filename: string) {
  downloadPagesAsPdf(pageDataUrls, filename, 210, 297);
}

// ============================================================================
// 1. SURAT BEBAS PUSTAKA — SINGLE SOURCE OF TRUTH (PREVIEW / PNG / PDF / PRINT)
// ============================================================================

export interface BebasPustakaRenderItem {
  member: Anggota;
  borrowedBooksCount: number;
  totalUnpaidFine: number;
  isEligible: boolean;
}

export interface BebasPustakaRenderParams {
  items: BebasPustakaRenderItem[];
  settings: Settings;
  activeSignatories: ParitySignatory[];
  nomorSuratPrefix: string;
  keperluanSurat: string;
  todayFormatted: string;
}

export async function renderBebasPustakaPages(params: BebasPustakaRenderParams): Promise<string[]> {
  const { items, settings, activeSignatories, nomorSuratPrefix, keperluanSurat, todayFormatted } = params;
  if (!items.length) return [];

  const currentYear = new Date().getFullYear();
  const kopInstansiAtas = settings.kopInstansiAtas || 'PEMERINTAH PROVINSI JAWA TENGAH';
  const kopDinas = settings.kopDinas || 'DINAS PENDIDIKAN DAN KEBUDAYAAN';
  const kopNamaSekolah = settings.kopNamaSekolah || settings.namaSekolah || 'SMA NEGERI 1 KUDUS';
  const kopSubUnit = settings.kopSubUnit || settings.namaPerpustakaan || 'PERPUSTAKAAN SMA NEGERI 1 KUDUS';
  const kopTampilkanSubUnit = settings.kopTampilkanSubUnit !== false;
  const kopAlamat = settings.kopAlamat || settings.alamat || '';
  const kopKontak = settings.kopKontak || (settings.telepon ? `Telepon ${settings.telepon}` : '');
  const kopWebsite = settings.kopWebsite || settings.website || '';
  const kopEmail = settings.kopEmail || settings.email || '';

  const [leftLogoImg, rightLogoImg, loadedSigs] = await Promise.all([
    settings.kopTampilkanLogoKiri !== false ? loadImageSafe(settings.kopLogoKiriUrl) : Promise.resolve(null),
    settings.kopTampilkanLogoKanan !== false ? loadImageSafe(settings.kopLogoKananUrl) : Promise.resolve(null),
    Promise.all(
      activeSignatories.map(async (sig) => ({
        ...sig,
        ttdImg: sig.showTtd ? await loadImageSafe(sig.ttdUrl) : null,
        stempelImg: sig.showStempel ? await loadImageSafe(sig.stempelUrl) : null,
      }))
    ),
  ]);

  const pages: string[] = [];

  for (const item of items) {
    const m = item.member;
    const canvas = document.createElement('canvas');
    canvas.width = A4_W;
    canvas.height = A4_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // White A4 background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, A4_W, A4_H);

    const marginX = 136; // ~18mm
    const contentW = A4_W - marginX * 2;
    const centerX = A4_W / 2;

    // 1. KOP SURAT
    const logoSize = 152;
    const logoY = 92;
    if (leftLogoImg) {
      ctx.drawImage(leftLogoImg, marginX, logoY, logoSize, logoSize);
    }
    if (rightLogoImg) {
      ctx.drawImage(rightLogoImg, A4_W - marginX - logoSize, logoY, logoSize, logoSize);
    }

    let y = 112;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';

    if (kopInstansiAtas) {
      ctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(kopInstansiAtas.toUpperCase(), centerX, y);
      y += 36;
    }
    if (kopDinas) {
      ctx.font = 'bold 31px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(kopDinas.toUpperCase(), centerX, y);
      y += 40;
    }
    ctx.font = '900 38px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(kopNamaSekolah.toUpperCase(), centerX, y);
    y += 34;

    if (kopTampilkanSubUnit && kopSubUnit) {
      ctx.fillStyle = '#1e3a8a';
      ctx.font = 'bold 26px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(kopSubUnit.toUpperCase(), centerX, y);
      ctx.fillStyle = '#0f172a';
      y += 30;
    }

    ctx.font = 'normal 22px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillStyle = '#334155';
    if (kopAlamat) {
      const addrLines = wrapText(ctx, kopAlamat, contentW - 340);
      for (const line of addrLines) {
        ctx.fillText(line, centerX, y);
        y += 28;
      }
    }
    if (kopKontak) {
      ctx.fillText(kopKontak, centerX, y);
      y += 28;
    }
    const webMail = [kopWebsite ? `Laman: ${kopWebsite}` : '', kopEmail ? `Pos-el: ${kopEmail}` : '']
      .filter(Boolean)
      .join('  •  ');
    if (webMail) {
      ctx.fillText(webMail, centerX, y);
      y += 26;
    }

    y = Math.max(y + 10, logoY + logoSize + 18);

    // Double official header line
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(marginX, y);
    ctx.lineTo(A4_W - marginX, y);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, y + 10);
    ctx.lineTo(A4_W - marginX, y + 10);
    ctx.stroke();

    // 2. JUDUL SURAT
    y += 88;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px Georgia, "Times New Roman", serif';
    const judulText = 'SURAT KETERANGAN BEBAS PUSTAKA';
    ctx.fillText(judulText, centerX, y);
    const titleMetrics = ctx.measureText(judulText);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerX - titleMetrics.width / 2, y + 8);
    ctx.lineTo(centerX + titleMetrics.width / 2, y + 8);
    ctx.stroke();

    y += 42;
    ctx.font = 'normal 28px "JetBrains Mono", monospace';
    const nomorSurat = `Nomor: ${nomorSuratPrefix} / ${m.nomorAnggota.replace('AGT-', '')} / ${currentYear}`;
    ctx.fillText(nomorSurat, centerX, y);

    // 3. ISI SURAT
    y += 82;
    ctx.textAlign = 'left';
    ctx.font = 'normal 30px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#0f172a';

    const introLines = wrapText(
      ctx,
      `Yang bertanda tangan di bawah ini, Pengelola Perpustakaan ${kopNamaSekolah}, menerangkan dengan sesungguhnya bahwa:`,
      contentW
    );
    for (const line of introLines) {
      ctx.fillText(line, marginX, y);
      y += 46;
    }

    y += 18;
    const rows: Array<[string, string, boolean]> = [
      ['Nama Lengkap', m.nama.toUpperCase(), true],
      ['Nomor Anggota', m.nomorAnggota, false],
      ['NIS / NIP', m.nisNip || '-', false],
      ['Kategori / Kelas', `${m.jenisAnggota} — ${m.kelas || '-'}`, false],
      ['Keperluan', keperluanSurat, true],
    ];

    const labelX = marginX + 40;
    const colonX = marginX + 350;
    const valX = marginX + 382;
    const valMaxW = A4_W - marginX - valX;

    for (const [label, value, isBoldVal] of rows) {
      ctx.font = 'bold 29px Georgia, "Times New Roman", serif';
      ctx.fillText(label, labelX, y);
      ctx.font = 'normal 29px Georgia, "Times New Roman", serif';
      ctx.fillText(':', colonX, y);
      ctx.font = isBoldVal
        ? 'bold 29px Georgia, "Times New Roman", serif'
        : 'normal 29px Georgia, "Times New Roman", serif';
      const valLines = wrapText(ctx, value, valMaxW);
      for (const vl of valLines) {
        ctx.fillText(vl, valX, y);
        y += 44;
      }
      y += 6;
    }

    y += 24;
    const statusText = item.isEligible
      ? 'BEBAS DARI TANGGUNGAN PINJAMAN BUKU DAN DENDA PERPUSTAKAAN'
      : `MASIH MEMILIKI TANGGUNGAN (${item.borrowedBooksCount} BUKU / DENDA Rp${item.totalUnpaidFine.toLocaleString('id-ID')})`;

    ctx.font = 'normal 30px Georgia, "Times New Roman", serif';
    const bodyLines = wrapText(
      ctx,
      `Berdasarkan data sirkulasi pada Sistem Informasi Perpustakaan ${kopNamaSekolah}, nama tersebut di atas dinyatakan:`,
      contentW
    );
    for (const line of bodyLines) {
      ctx.fillText(line, marginX, y);
      y += 46;
    }

    y += 10;
    // Highlighted status callout
    ctx.fillStyle = item.isEligible ? '#ecfdf5' : '#fff1f2';
    ctx.strokeStyle = item.isEligible ? '#10b981' : '#f43f5e';
    ctx.lineWidth = 3;
    const statusLines = wrapText(ctx, statusText, contentW - 60);
    const boxH = statusLines.length * 42 + 34;
    ctx.beginPath();
    ctx.roundRect(marginX, y - 24, contentW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.isEligible ? '#065f46' : '#9f1239';
    ctx.font = 'bold 29px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    statusLines.forEach((sl, idx) => {
      ctx.fillText(sl, centerX, y + 14 + idx * 42);
    });
    y += boxH + 34;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'normal 30px Georgia, "Times New Roman", serif';
    const closingLines = wrapText(
      ctx,
      'Demikian Surat Keterangan Bebas Pustaka ini diterbitkan dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.',
      contentW
    );
    for (const line of closingLines) {
      ctx.fillText(line, marginX, y);
      y += 46;
    }

    // 4. SIGNATORIES BLOCK
    y += 72;
    const pxScale = 2.0; // convert screen px offsets/sizes cleanly to 2x A4 canvas
    const alignMode = settings.suratTtdAlign || (loadedSigs.length === 1 ? 'right' : 'justify');
    const textAlignMode = settings.suratTtdTextAlign || 'center';
    let maxSigBottomY = y;

    loadedSigs.forEach((sig, sIdx) => {
      const rowIdx = Math.floor(sIdx / 3);
      const colIdx = sIdx % 3;
      const rowStart = rowIdx * 3;
      const rowCount = Math.min(3, loadedSigs.length - rowStart);
      const blockW = Math.min(420, contentW / Math.max(1, rowCount));
      const gap = 42;
      const groupW = rowCount * blockW + Math.max(0, rowCount - 1) * gap;

      let baseCx = marginX + (colIdx + 0.5) * (contentW / rowCount);
      if (alignMode === 'left') {
        baseCx = marginX + colIdx * (blockW + gap) + blockW / 2;
      } else if (alignMode === 'center') {
        baseCx = marginX + (contentW - groupW) / 2 + colIdx * (blockW + gap) + blockW / 2;
      } else if (alignMode === 'right') {
        baseCx = marginX + contentW - groupW + colIdx * (blockW + gap) + blockW / 2;
      } else if (alignMode === 'justify') {
        if (rowCount === 1) {
          baseCx = marginX + contentW - blockW / 2;
        } else {
          const step = (contentW - blockW) / (rowCount - 1);
          baseCx = marginX + blockW / 2 + colIdx * step;
        }
      }

      const cx = baseCx + (sig.blockOffsetX || 0) * pxScale;
      const sy = y + rowIdx * 320 + (sig.blockOffsetY || 0) * pxScale;
      const textX =
        textAlignMode === 'left'
          ? cx - blockW / 2 + 12
          : textAlignMode === 'right'
          ? cx + blockW / 2 - 12
          : cx;

      ctx.textAlign = textAlignMode;
      ctx.fillStyle = '#0f172a';
      ctx.font = 'normal 27px Georgia, "Times New Roman", serif';
      if (sig.prefixLine) {
        ctx.fillText(sig.prefixLine, textX, sy);
      }
      ctx.font = 'bold 27px Georgia, "Times New Roman", serif';
      ctx.fillText(`${sig.jabatan},`, textX, sy + 38);

      const areaCy = sy + 120;
      if (sig.stempelImg) {
        const sh = (sig.stempelUkuran || 72) * pxScale;
        const sRatio = (sig.stempelImg.width || sh) / (sig.stempelImg.height || sh);
        const sw = sh * sRatio;
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.drawImage(
          sig.stempelImg,
          cx - sw / 2 + (sig.stempelOffsetX || 0) * pxScale,
          areaCy - sh / 2 + (sig.stempelOffsetY || 0) * pxScale,
          sw,
          sh
        );
        ctx.restore();
      }
      if (sig.ttdImg) {
        const th = (sig.ttdUkuran || 64) * pxScale;
        const tRatio = (sig.ttdImg.width || th * 1.5) / (sig.ttdImg.height || th);
        const tw = th * tRatio;
        ctx.drawImage(
          sig.ttdImg,
          cx - tw / 2 + (sig.ttdOffsetX || 0) * pxScale,
          areaCy - th / 2 + (sig.ttdOffsetY || 0) * pxScale,
          tw,
          th
        );
      }

      const nameY = sy + 216;
      ctx.font = 'bold 27px Georgia, "Times New Roman", serif';
      ctx.fillText(sig.nama, textX, nameY);
      const nw = ctx.measureText(sig.nama).width;
      const ulStart =
        textAlignMode === 'left' ? textX : textAlignMode === 'right' ? textX - nw : textX - nw / 2;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ulStart, nameY + 6);
      ctx.lineTo(ulStart + nw, nameY + 6);
      ctx.stroke();

      ctx.font = 'normal 24px Georgia, "Times New Roman", serif';
      ctx.fillText(`NIP. ${sig.nip}`, textX, nameY + 36);
      maxSigBottomY = Math.max(maxSigBottomY, nameY + 48);
    });

    // 5. FOOTER QR CODE VERIFIKASI DIGITAL
    const qrPayload = `SMASA-BEBAS-PUSTAKA|${m.nomorAnggota}|${m.nisNip}|${
      item.isEligible ? 'VALID' : 'PENDING'
    }|${new Date().toISOString().split('T')[0]}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 160, margin: 1 });
      const qrImg = await loadImageSafe(qrDataUrl);
      const footerLineY = Math.min(A4_H - 208, Math.max(maxSigBottomY + 42, A4_H - 224));

      // Thin official footer divider
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginX, footerLineY);
      ctx.lineTo(A4_W - marginX, footerLineY);
      ctx.stroke();

      const qrBoxY = footerLineY + 18;
      const qrSize = 104;
      if (qrImg) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(marginX, qrBoxY, qrSize + 12, qrSize + 12, 10);
        ctx.fill();
        ctx.stroke();
        ctx.drawImage(qrImg, marginX + 6, qrBoxY + 6, qrSize, qrSize);
      }

      const textStartX = marginX + qrSize + 30;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 21px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('TERVERIFIKASI DIGITAL', textStartX, qrBoxY + 30);

      ctx.fillStyle = '#475569';
      ctx.font = 'normal 19px "Plus Jakarta Sans", Arial, sans-serif';
      const idPrefix = `ID: ${m.nomorAnggota} • NIS/NIP: ${m.nisNip || '-'} • Status: `;
      ctx.fillText(idPrefix, textStartX, qrBoxY + 62);
      const idPrefixW = ctx.measureText(idPrefix).width;

      ctx.fillStyle = item.isEligible ? '#047857' : '#be123c';
      ctx.font = 'bold 19px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(
        item.isEligible ? 'BEBAS PUSTAKA' : 'BELUM BEBAS',
        textStartX + idPrefixW,
        qrBoxY + 62
      );

      ctx.fillStyle = '#64748b';
      ctx.font = 'normal 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(
        settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus',
        textStartX,
        qrBoxY + 94
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748b';
      ctx.font = 'normal 17px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`Diterbitkan: ${todayFormatted}`, A4_W - marginX, qrBoxY + 54);
      ctx.fillText('Pindai QR untuk validasi keaslian', A4_W - marginX, qrBoxY + 82);
    } catch {}

    pages.push(canvas.toDataURL('image/png'));
  }

  return pages;
}

export async function downloadBebasPustakaPng(params: BebasPustakaRenderParams) {
  const pages = await renderBebasPustakaPages(params);
  const dateStr = new Date().toISOString().split('T')[0];
  pages.forEach((dataUrl, idx) => {
    const m = params.items[idx]?.member;
    const suffix = m ? m.nama.replace(/\s+/g, '_') : `Hal_${idx + 1}`;
    triggerDataUrlDownload(dataUrl, `Surat_Bebas_Pustaka_${suffix}_${dateStr}.png`);
  });
}

export async function downloadBebasPustakaPdfIdentical(params: BebasPustakaRenderParams) {
  const pages = await renderBebasPustakaPages(params);
  const dateStr = new Date().toISOString().split('T')[0];
  const fileSuffix =
    params.items.length === 1
      ? params.items[0].member.nama.replace(/\s+/g, '_')
      : `${params.items.length}_Siswa_Kolektif`;
  downloadA4PagesAsPdf(pages, `Surat_Bebas_Pustaka_${fileSuffix}_${dateStr}.pdf`);
}

export async function printBebasPustakaIdentical(params: BebasPustakaRenderParams) {
  const pages = await renderBebasPustakaPages(params);
  const title =
    params.items.length === 1
      ? `Surat_Bebas_Pustaka_${params.items[0].member.nama}`
      : `Surat_Bebas_Pustaka_${params.items.length}_Siswa`;
  printA4PagesIdentical(pages, title);
}

// ============================================================================
// 2. BARCODE, LABEL PUNGGUNG & KARTU INVENTARIS — 100% IDENTICAL PRINT & DOWNLOAD
// ============================================================================

export interface BarcodeLabelSheetItem {
  id: string;
  barcode: string;
  nomorInduk: string;
  bukuJudul: string;
  pengarangNama: string;
  ddc: string;
  lokasiRak: string;
}

export interface BarcodeLabelSheetParams {
  mode: 'label' | 'barcode' | 'kartu_inventaris';
  items: BarcodeLabelSheetItem[];
  namaSekolah: string;
  kartuFillMode: 'terisi' | 'blangko';
  kartuPaperColor: 'blue' | 'white';
  kartuCardSize: 'standar' | 'besar';
  kartuBlankCount: number;
  paperPresetId?: string;
  showCutLines?: boolean;
  startOffset?: number;
}

function drawBookLabelCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  item: BarcodeLabelSheetItem,
  namaSekolah: string,
  drawOuterBorder: boolean
) {
  const baseW = 466;
  const baseH = 340;
  const scaleX = w / baseW;
  const scaleY = h / baseH;

  const pengarangCode = (
    item.pengarangNama
      .replace(/^Prof\.|Dr\.|Drs\.|Dra\.|H\.|Hj\./gi, '')
      .trim()
      .slice(0, 3) || 'SMA'
  ).toUpperCase();
  const titleCode = ((item.bukuJudul || '').trim().slice(0, 1) || 'b').toLowerCase();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = drawOuterBorder ? '#0f172a' : '#cbd5e1';
  ctx.lineWidth = drawOuterBorder ? 3.5 : 1.5;
  ctx.beginPath();
  ctx.roundRect(0, 0, baseW, baseH, 12);
  ctx.fill();
  ctx.stroke();

  // Header
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`PERPUSTAKAAN ${namaSekolah.toUpperCase()}`.slice(0, 34), baseW / 2, 30);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Koleksi Terdaftar', baseW / 2, 49);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 60);
  ctx.lineTo(baseW - 18, 60);
  ctx.stroke();

  // Call number box
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#94a3b8';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(18, 70, baseW - 36, 94, 8);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e40af';
  ctx.font = '900 24px monospace';
  ctx.fillText(item.ddc || '000', 32, 99);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 21px monospace';
  ctx.fillText(pengarangCode, 32, 126);
  ctx.fillText(titleCode, 32, 151);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText((item.lokasiRak || 'Rak Utama').slice(0, 20), baseW - 30, 108);
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(`Inv: ${item.barcode}`, baseW - 30, 138);

  // Barcode
  const bcCanvas = generateBarcodeCanvas(item.barcode, 2.0, 54, 17);
  const bcW = Math.min(baseW - 40, bcCanvas.width);
  const bcH = Math.min(92, (bcCanvas.height / bcCanvas.width) * bcW);
  ctx.drawImage(bcCanvas, (baseW - bcW) / 2, 174, bcW, bcH);

  // Footer title
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, baseH - 40);
  ctx.lineTo(baseW - 18, baseH - 40);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
  const shortTitle = item.bukuJudul.length > 36 ? `${item.bukuJudul.slice(0, 35)}…` : item.bukuJudul;
  ctx.fillText(shortTitle, baseW / 2, baseH - 15);

  ctx.restore();
}

function drawBarcodeOnlyCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  item: BarcodeLabelSheetItem,
  namaSekolah: string,
  drawOuterBorder: boolean
) {
  const baseW = 466;
  const baseH = 220;
  const scaleX = w / baseW;
  const scaleY = h / baseH;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = drawOuterBorder ? '#0f172a' : '#cbd5e1';
  ctx.lineWidth = drawOuterBorder ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(0, 0, baseW, baseH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`PERPUSTAKAAN ${namaSekolah.toUpperCase()}`.slice(0, 32), baseW / 2, 30);

  const bcCanvas = generateBarcodeCanvas(item.barcode, 2.2, 64, 19);
  const bcW = Math.min(baseW - 34, bcCanvas.width);
  const bcH = Math.min(118, (bcCanvas.height / bcCanvas.width) * bcW);
  ctx.drawImage(bcCanvas, (baseW - bcW) / 2, 42, bcW, bcH);

  ctx.fillStyle = '#475569';
  ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
  const shortTitle = item.bukuJudul.length > 34 ? `${item.bukuJudul.slice(0, 33)}…` : item.bukuJudul;
  ctx.fillText(shortTitle, baseW / 2, baseH - 16);

  ctx.restore();
}

function drawKartuInventarisCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    namaSekolah: string;
    noInv: string;
    noBuku: string;
    pengarangNama: string;
    bukuJudul: string;
    isBlank: boolean;
    paperColor: 'blue' | 'white';
  }
) {
  const baseW = 620;
  const baseH = 960;
  const scaleX = w / baseW;
  const scaleY = h / baseH;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  ctx.fillStyle = opts.paperColor === 'blue' ? '#bde6fc' : '#ffffff';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.fillRect(0, 0, baseW, baseH);
  ctx.strokeRect(0, 0, baseW, baseH);

  const pad = 28;
  const innerW = baseW - pad * 2;
  let cy = 48;

  ctx.fillStyle = '#020617';
  ctx.textAlign = 'center';
  ctx.font = '900 32px Georgia, "Times New Roman", serif';
  ctx.fillText(opts.namaSekolah.toUpperCase(), baseW / 2, cy);
  cy += 36;
  ctx.font = '900 30px Georgia, "Times New Roman", serif';
  ctx.fillText('PERPUSTAKAAN', baseW / 2, cy);

  cy += 42;
  ctx.textAlign = 'left';
  ctx.font = 'bold 21px "Plus Jakarta Sans", Arial, sans-serif';

  const drawDottedField = (
    label: string,
    val: string,
    fx: number,
    fy: number,
    fw: number,
    labelW: number
  ) => {
    if (label) {
      ctx.font = 'bold 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(label, fx, fy);
      ctx.fillText(':', fx + labelW, fy);
    }
    const lineStart = fx + labelW + 14;
    const lineEnd = fx + fw;
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    if (!opts.isBlank && val) {
      ctx.fillText(val.slice(0, Math.floor((lineEnd - lineStart) / 10.5)), lineStart + 4, fy - 2);
    }
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lineStart, fy + 4);
    ctx.lineTo(lineEnd, fy + 4);
    ctx.stroke();
    ctx.restore();
  };

  // Row 1: No. Inv & No. Buku
  const leftPartW = innerW * 0.56;
  drawDottedField('No. Inv.', opts.noInv, pad, cy, leftPartW, 108);
  drawDottedField('No. Buku', opts.noBuku, pad + leftPartW + 10, cy, innerW - leftPartW - 10, 102);
  cy += 38;

  // Row 2: Pengarang
  drawDottedField('Pengarang', opts.pengarangNama, pad, cy, innerW, 120);
  cy += 38;

  // Row 3 & 4: Judul buku split across 2 lines
  let j1 = opts.bukuJudul;
  let j2 = '';
  if (j1.length > 30) {
    const cut = j1.lastIndexOf(' ', 30);
    const idx = cut > 8 ? cut : 30;
    j2 = j1.slice(idx).trim();
    j1 = j1.slice(0, idx).trim();
  }
  drawDottedField('Judul buku', j1, pad, cy, innerW, 120);
  cy += 38;
  drawDottedField('', j2, pad, cy, innerW, 120);
  cy += 22;

  // Double horizontal divider
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pad, cy);
  ctx.lineTo(baseW - pad, cy);
  ctx.stroke();
  cy += 8;
  ctx.beginPath();
  ctx.moveTo(pad, cy);
  ctx.lineTo(baseW - pad, cy);
  ctx.stroke();

  // Table header (Nama | Tanggal (Pinjam | Kembali) | Paraf)
  const tableTop = cy;
  const tableBottom = baseH - pad;
  const col1 = innerW * 0.43;
  const col2a = innerW * 0.21;
  const col2b = innerW * 0.21;
  const x0 = pad;
  const x1 = x0 + col1;
  const x2 = x1 + col2a;
  const x3 = x2 + col2b;
  const x4 = x0 + innerW;
  const hdrH1 = 36;
  const hdrH2 = 34;
  const bodyTop = tableTop + hdrH1 + hdrH2;

  ctx.fillStyle = '#020617';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Nama', (x0 + x1) / 2, tableTop + 44);
  ctx.fillText('Tanggal', (x1 + x3) / 2, tableTop + 26);
  ctx.fillText('Paraf', (x3 + x4) / 2, tableTop + 44);
  ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Pinjam', (x1 + x2) / 2, tableTop + hdrH1 + 24);
  ctx.fillText('Kembali', (x2 + x3) / 2, tableTop + hdrH1 + 24);

  // Header lines
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, tableTop + hdrH1);
  ctx.lineTo(x3, tableTop + hdrH1);
  ctx.moveTo(x0, bodyTop);
  ctx.lineTo(x4, bodyTop);
  ctx.stroke();

  // 12 rows
  const rowCount = 12;
  const rowH = (tableBottom - bodyTop) / rowCount;
  for (let r = 1; r <= rowCount; r++) {
    const ry = bodyTop + r * rowH;
    ctx.lineWidth = r === rowCount ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x0, ry);
    ctx.lineTo(x4, ry);
    ctx.stroke();
  }

  // Vertical column dividers
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, tableTop);
  ctx.lineTo(x1, tableBottom);
  ctx.moveTo(x2, tableTop + hdrH1);
  ctx.lineTo(x2, tableBottom);
  ctx.moveTo(x3, tableTop);
  ctx.lineTo(x3, tableBottom);
  ctx.stroke();

  ctx.restore();
}

export function renderBarcodeLabelSheetPages(params: BarcodeLabelSheetParams): string[] {
  const {
    mode,
    items,
    namaSekolah,
    kartuFillMode,
    kartuPaperColor,
    kartuCardSize,
    kartuBlankCount,
    paperPresetId,
    showCutLines,
    startOffset = 0,
  } = params;

  const preset = getPaperPresetById(paperPresetId, mode);
  const layout = resolvePaperLayout(preset, mode, kartuCardSize);
  const isBlankKartu = mode === 'kartu_inventaris' && kartuFillMode === 'blangko';

  const rawQueue: Array<{ empty?: boolean; blank?: boolean; item?: BarcodeLabelSheetItem }> = isBlankKartu
    ? Array.from({ length: Math.max(1, kartuBlankCount) }).map(() => ({ blank: true }))
    : items.map((item) => ({ item }));

  if (!rawQueue.length) return [];

  const safeOffset = Math.max(0, Math.min(Math.max(0, layout.perPage - 1), Math.floor(startOffset)));
  const renderQueue: Array<{ empty?: boolean; blank?: boolean; item?: BarcodeLabelSheetItem }> = [
    ...Array.from({ length: safeOffset }).map(() => ({ empty: true })),
    ...rawQueue,
  ];

  // Higher DPI on small thermal/mini sticker rolls for razor-sharp barcode scanning
  const pxPerMm = preset.paperWidthMm <= 80 ? 12 : 7.56;
  const canvasW = Math.round(preset.paperWidthMm * pxPerMm);
  const canvasH = Math.round(preset.paperHeightMm * pxPerMm);

  const cardW = layout.itemWidthMm * pxPerMm;
  const cardH = layout.itemHeightMm * pxPerMm;
  const gapX = layout.gapXMm * pxPerMm;
  const gapY = layout.gapYMm * pxPerMm;
  const marginTop = layout.marginTopMm * pxPerMm;

  const gridW = layout.cols * cardW + (layout.cols - 1) * gapX;
  const startX =
    preset.marginLeftMm !== undefined
      ? preset.marginLeftMm * pxPerMm
      : Math.max(4, (canvasW - gridW) / 2);
  const startY = marginTop;

  const effectiveCutLines = showCutLines !== undefined ? showCutLines : preset.defaultCutLines;
  const pages: string[] = [];

  for (let start = 0; start < renderQueue.length; start += layout.perPage) {
    const chunk = renderQueue.slice(start, start + layout.perPage);
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Subtle dashed cut-guides around each slot when printing on uncut sheets (HVS/A4/F4/Stiker Utuh)
    if (effectiveCutLines && !preset.isDieCut) {
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([6, 5]);
      for (let i = 0; i < chunk.length; i++) {
        if (chunk[i].empty) continue;
        const col = i % layout.cols;
        const row = Math.floor(i / layout.cols);
        const x = startX + col * (cardW + gapX);
        const y = startY + row * (cardH + gapY);
        const bleed = Math.min(gapX, gapY) > 4 ? 3 : 0;
        ctx.strokeRect(x - bleed, y - bleed, cardW + bleed * 2, cardH + bleed * 2);
      }
      ctx.restore();
    }

    chunk.forEach((entry, idx) => {
      if (entry.empty) return;
      const col = idx % layout.cols;
      const row = Math.floor(idx / layout.cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      if (mode === 'kartu_inventaris') {
        const item = entry.item;
        const author = item?.pengarangNama || '';
        const pengarangCode = (
          author
            .replace(/^Prof\.|Dr\.|Drs\.|Dra\.|H\.|Hj\./gi, '')
            .trim()
            .slice(0, 3) || 'SMA'
        ).toUpperCase();
        const titleCode = ((item?.bukuJudul || '').trim().slice(0, 1) || 'b').toLowerCase();
        const noBuku = item ? `${item.ddc || '000'} ${pengarangCode} ${titleCode}` : '';

        drawKartuInventarisCard(ctx, x, y, cardW, cardH, {
          namaSekolah: namaSekolah || 'SMA NEGERI 1 KUDUS',
          noInv: item ? item.nomorInduk || item.barcode : '',
          noBuku,
          pengarangNama: author,
          bukuJudul: item?.bukuJudul || '',
          isBlank: Boolean(entry.blank),
          paperColor: kartuPaperColor,
        });
      } else if (mode === 'label' && entry.item) {
        drawBookLabelCard(
          ctx,
          x,
          y,
          cardW,
          cardH,
          entry.item,
          namaSekolah || 'SMA NEGERI 1 KUDUS',
          !preset.isDieCut
        );
      } else if (entry.item) {
        drawBarcodeOnlyCard(
          ctx,
          x,
          y,
          cardW,
          cardH,
          entry.item,
          namaSekolah || 'SMA NEGERI 1 KUDUS',
          !preset.isDieCut
        );
      }
    });

    pages.push(canvas.toDataURL('image/png'));
  }

  return pages;
}

export function downloadBarcodeLabelSheetPng(params: BarcodeLabelSheetParams) {
  const pages = renderBarcodeLabelSheetPages(params);
  const preset = getPaperPresetById(params.paperPresetId, params.mode);
  const dateStr = new Date().toISOString().split('T')[0];
  const baseName =
    params.mode === 'kartu_inventaris'
      ? `Kartu_Inventaris_${preset.id}`
      : params.mode === 'barcode'
      ? `Barcode_Eksemplar_${preset.id}`
      : `Label_Punggung_${preset.id}`;
  pages.forEach((url, idx) => {
    const pageSuffix = pages.length > 1 ? `_Hal_${idx + 1}` : '';
    triggerDataUrlDownload(url, `${baseName}${pageSuffix}_${dateStr}.png`);
  });
}

export function downloadBarcodeLabelSheetPdf(params: BarcodeLabelSheetParams) {
  const pages = renderBarcodeLabelSheetPages(params);
  const preset = getPaperPresetById(params.paperPresetId, params.mode);
  const dateStr = new Date().toISOString().split('T')[0];
  const baseName =
    params.mode === 'kartu_inventaris'
      ? `Kartu_Inventaris_${preset.id}`
      : params.mode === 'barcode'
      ? `Barcode_Eksemplar_${preset.id}`
      : `Label_Punggung_${preset.id}`;
  downloadPagesAsPdf(
    pages,
    `${baseName}_${dateStr}.pdf`,
    preset.paperWidthMm,
    preset.paperHeightMm
  );
}

export function printBarcodeLabelSheetIdentical(params: BarcodeLabelSheetParams) {
  const pages = renderBarcodeLabelSheetPages(params);
  const preset = getPaperPresetById(params.paperPresetId, params.mode);
  const title =
    params.mode === 'kartu_inventaris'
      ? `Cetak_Kartu_Inventaris_${preset.shortName}`
      : params.mode === 'barcode'
      ? `Cetak_Barcode_${preset.shortName}`
      : `Cetak_Label_Buku_${preset.shortName}`;
  printPagesIdentical(pages, title, preset.paperWidthMm, preset.paperHeightMm);
}
