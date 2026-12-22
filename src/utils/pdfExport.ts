import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PejabatPenandatangan, Settings } from '../types';

export type ReportPaperSize = 'a4' | 'f4' | 'letter' | 'legal' | 'a3' | 'a5';
export type ReportOrientation = 'portrait' | 'landscape';

export interface ReportPaperSpec {
  id: ReportPaperSize;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
}

export const REPORT_PAPER_SIZES: Record<ReportPaperSize, ReportPaperSpec> = {
  a4: { id: 'a4', label: 'A4 (210 × 297 mm)', shortLabel: 'A4', widthMm: 210, heightMm: 297 },
  f4: { id: 'f4', label: 'F4 / Folio (215 × 330 mm)', shortLabel: 'F4 / Folio', widthMm: 215, heightMm: 330 },
  letter: { id: 'letter', label: 'Letter / Quarto (216 × 279 mm)', shortLabel: 'Letter', widthMm: 215.9, heightMm: 279.4 },
  legal: { id: 'legal', label: 'Legal (216 × 356 mm)', shortLabel: 'Legal', widthMm: 215.9, heightMm: 355.6 },
  a3: { id: 'a3', label: 'A3 (297 × 420 mm)', shortLabel: 'A3', widthMm: 297, heightMm: 420 },
  a5: { id: 'a5', label: 'A5 (148 × 210 mm)', shortLabel: 'A5', widthMm: 148, heightMm: 210 },
};

export const REPORT_PAPER_LIST: ReportPaperSpec[] = [
  REPORT_PAPER_SIZES.a4,
  REPORT_PAPER_SIZES.f4,
  REPORT_PAPER_SIZES.letter,
  REPORT_PAPER_SIZES.legal,
  REPORT_PAPER_SIZES.a3,
  REPORT_PAPER_SIZES.a5,
];

export interface PDFReportOptions {
  title: string;
  periodLabel: string;
  dateRange: string;
  settings: Settings;
  operatorName?: string;
  columns: string[];
  data: any[][];
  summaryBadges?: { label: string; value: string | number }[];
  orientation?: ReportOrientation;
  paperSize?: ReportPaperSize;
}

interface ResolvedReportSignatory {
  key: string;
  roleLabel: string;
  prefixLine: string;
  jabatan: string;
  nama: string;
  nip: string;
  ttdUrl?: string;
  stempelUrl?: string;
  showTtd: boolean;
  showStempel: boolean;
  ttdUkuran: number;
  ttdOffsetX: number;
  ttdOffsetY: number;
  stempelUkuran: number;
  stempelOffsetX: number;
  stempelOffsetY: number;
  blockOffsetX: number;
  blockOffsetY: number;
}

const loadImageAsPngDataUrl = (src?: string): Promise<string | null> =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width || 160;
        canvas.height = img.height || 160;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
          return;
        }
      } catch {}
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

/**
 * Generate and download standard official school library PDF document
 * with Kop Surat logos, active signatories, digital TTD & Stempel, and exact sizes/positions
 */
export async function exportReportToPDF(options: PDFReportOptions): Promise<void> {
  const {
    title,
    periodLabel,
    dateRange,
    settings,
    columns,
    data,
    summaryBadges = [],
    orientation = 'portrait',
    paperSize = 'a4',
  } = options;

  const paperSpec = REPORT_PAPER_SIZES[paperSize] || REPORT_PAPER_SIZES.a4;
  const isCompactPaper = paperSize === 'a5';
  const pageMarginX = isCompactPaper ? 10 : 14;
  const logoSizeMm = isCompactPaper ? 14 : 19;

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [paperSpec.widthMm, paperSpec.heightMm],
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let currentY = isCompactPaper ? 11 : 14;

  // Preload Kop Surat Logos
  const [leftLogoData, rightLogoData] = await Promise.all([
    settings.kopTampilkanLogoKiri !== false
      ? loadImageAsPngDataUrl(settings.kopLogoKiriUrl)
      : Promise.resolve(null),
    settings.kopTampilkanLogoKanan !== false
      ? loadImageAsPngDataUrl(settings.kopLogoKananUrl)
      : Promise.resolve(null),
  ]);

  if (leftLogoData) {
    try {
      doc.addImage(leftLogoData, 'PNG', pageMarginX, isCompactPaper ? 8 : 10, logoSizeMm, logoSizeMm);
    } catch {}
  }
  if (rightLogoData) {
    try {
      doc.addImage(
        rightLogoData,
        'PNG',
        pageWidth - pageMarginX - logoSizeMm,
        isCompactPaper ? 8 : 10,
        logoSizeMm,
        logoSizeMm
      );
    } catch {}
  }

  // 1. KOP SURAT
  const instansiAtas = settings.kopInstansiAtas ?? 'PEMERINTAH PROVINSI JAWA TENGAH';
  const dinas = settings.kopDinas ?? 'DINAS PENDIDIKAN';
  const namaSekolah = (
    settings.kopNamaSekolah ||
    settings.namaSekolah ||
    'SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS'
  ).toUpperCase();
  const subUnit = settings.kopSubUnit ?? 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR';
  const alamat =
    settings.kopAlamat ||
    settings.alamat ||
    'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah, Kode Pos 59319';
  const kontak = settings.kopKontak || 'Telepon 0291-431368, Faksimile 0291-431368';
  const website = settings.kopWebsite || settings.website || 'http://sma1kudus.sch.id';
  const email = settings.kopEmail || settings.email || 'sma1kds@yahoo.co.id';

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);
  if (instansiAtas) {
    doc.setFontSize(8.5);
    doc.text(instansiAtas.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
    currentY += 4.5;
  }

  if (dinas) {
    doc.setFontSize(10.5);
    doc.text(dinas.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
    currentY += 5;
  }

  doc.setFontSize(12.5);
  doc.text(namaSekolah, pageWidth / 2, currentY, { align: 'center' });
  currentY += 4;

  if (settings.kopTampilkanSubUnit !== false && subUnit) {
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    doc.text(subUnit.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
    currentY += 3.8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 60);
  doc.text(alamat, pageWidth / 2, currentY, { align: 'center' });
  currentY += 3.2;

  const contactText = `${kontak} | Laman ${website} | Pos-el ${email}`;
  doc.text(contactText, pageWidth / 2, currentY, { align: 'center' });
  currentY += 3;

  // Garis ganda Kop Surat
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.9);
  doc.line(pageMarginX, currentY, pageWidth - pageMarginX, currentY);
  currentY += 0.8;
  doc.setLineWidth(0.3);
  doc.line(pageMarginX, currentY, pageWidth - pageMarginX, currentY);
  currentY += 6;

  // 2. JUDUL LAPORAN & METADATA
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isCompactPaper ? 9.5 : 11);
  doc.setTextColor(15, 23, 42);
  doc.text(title.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
  currentY += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isCompactPaper ? 7 : 8);
  doc.setTextColor(70, 70, 70);
  const subText = `Periode: ${periodLabel} (${dateRange})  |  Total: ${data.length} Baris  |  Dicetak: ${new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}`;
  doc.text(subText, pageWidth / 2, currentY, { align: 'center' });
  currentY += 5;

  // 3. SUMMARY BADGES (IF ANY)
  if (summaryBadges.length > 0) {
    const badgeCount = Math.min(summaryBadges.length, 4);
    const startX = pageMarginX;
    const totalAvailWidth = pageWidth - pageMarginX * 2;
    const badgeWidth = totalAvailWidth / badgeCount;

    summaryBadges.slice(0, badgeCount).forEach((b, idx) => {
      const bx = startX + idx * badgeWidth;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, currentY, badgeWidth - 2, 9, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isCompactPaper ? 5.5 : 6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(b.label.toUpperCase(), bx + 2, currentY + 3.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isCompactPaper ? 7 : 8);
      doc.setTextColor(15, 23, 42);
      doc.text(String(b.value), bx + 2, currentY + 7.2);
    });

    currentY += 12;
  }

  // 4. DATA TABLE
  const tableHeaders = ['No', ...columns];
  const tableRows = data.map((row, idx) => [idx + 1, ...row]);
  const tableFontSize = isCompactPaper ? 6.5 : paperSize === 'a3' ? 8.5 : 7.5;

  autoTable(doc, {
    startY: currentY,
    head: [tableHeaders],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: tableFontSize,
      cellPadding: isCompactPaper ? 1.4 : 2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
      overflow: 'linebreak',
      valign: 'top',
    },
    headStyles: {
      fillColor: [30, 58, 138], // Navy blue SMASA
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: tableFontSize,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: isCompactPaper ? 8 : 10 },
    },
    margin: { left: pageMarginX, right: pageMarginX, bottom: isCompactPaper ? 24 : 35 },
    didDrawPage: () => {
      const str = `Halaman ${doc.getNumberOfPages()} • SIPERPUS SMA Negeri 1 Kudus`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(str, pageWidth / 2, doc.internal.pageSize.getHeight() - 8, { align: 'center' });
    },
  });

  // 5. RESOLVE ACTIVE SIGNATORIES & TTD/STEMPEL SETTINGS
  const showTtdGlobal = settings.suratTampilkanTtdDigital !== false;
  const showStempelGlobal = settings.suratTampilkanStempelDigital !== false;
  const todayDateStr = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  const kota = settings.ktaKotaTitimangsa || 'Kudus';

  const defaultPetugas: PejabatPenandatangan[] =
    Array.isArray(settings.petugasPenandatangan) && settings.petugasPenandatangan.length > 0
      ? settings.petugasPenandatangan
      : [
          {
            id: 'petugas_1',
            jabatan: 'Pustakawan / Petugas Sirkulasi 1',
            nama: settings.pustakawan || 'Nurul Hidayati, S.I.Pust.',
            nip: settings.nipPustakawan || '19851120 201101 2 015',
            ttdUrl: '',
            stempelUrl: '',
            aktifDiSurat: false,
            tampilkanTtd: true,
            tampilkanStempel: false,
          },
          {
            id: 'petugas_2',
            jabatan: 'Petugas Layanan Koleksi & Referensi 2',
            nama: 'Ahmad Fauzi, A.Md.',
            nip: '19900412 201903 1 007',
            ttdUrl: '',
            stempelUrl: '',
            aktifDiSurat: false,
            tampilkanTtd: true,
            tampilkanStempel: false,
          },
          {
            id: 'petugas_3',
            jabatan: 'Petugas Administrasi & Bebas Pustaka 3',
            nama: 'Rina Kusuma Wardhani, S.Hum.',
            nip: '19930824 202221 2 011',
            ttdUrl: '',
            stempelUrl: '',
            aktifDiSurat: false,
            tampilkanTtd: true,
            tampilkanStempel: false,
          },
        ];

  const signList: ResolvedReportSignatory[] = [];

  if (settings.kepsekAktifDiSurat) {
    signList.push({
      key: 'kepsek',
      roleLabel: 'Kepala Sekolah',
      prefixLine: 'Mengetahui,',
      jabatan: settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
      nama: settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
      nip: settings.nipKepalaSekolah || '19691119 199512 1 003',
      ttdUrl: settings.ttdKepalaSekolahUrl,
      stempelUrl: settings.stempelKepalaSekolahUrl,
      showTtd: showTtdGlobal && settings.kepsekTampilkanTtd !== false,
      showStempel: showStempelGlobal && settings.kepsekTampilkanStempel !== false,
      ttdUkuran: settings.kepsekTtdUkuran ?? 64,
      ttdOffsetX: settings.kepsekTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepsekTtdOffsetY ?? 0,
      stempelUkuran: settings.kepsekStempelUkuran ?? 72,
      stempelOffsetX: settings.kepsekStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepsekStempelOffsetY ?? 0,
      blockOffsetX: settings.kepsekBlockOffsetX ?? 0,
      blockOffsetY: settings.kepsekBlockOffsetY ?? 0,
    });
  }

  if (settings.kepalaPerpusAktifDiSurat !== false) {
    signList.push({
      key: 'kepala_perpus',
      roleLabel: 'Kepala Perpustakaan',
      prefixLine: `${kota}, ${todayDateStr}`,
      jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
      nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      nip: settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
      ttdUrl: settings.ttdKepalaPerpustakaanUrl,
      stempelUrl: settings.stempelKepalaPerpustakaanUrl,
      showTtd: showTtdGlobal && settings.kepalaPerpusTampilkanTtd !== false,
      showStempel: showStempelGlobal && settings.kepalaPerpusTampilkanStempel !== false,
      ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
      ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
      stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
      stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
      blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
      blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
    });
  }

  defaultPetugas.forEach((ptg, idx) => {
    if (ptg.aktifDiSurat) {
      signList.push({
        key: `petugas_${idx}`,
        roleLabel: `Petugas ${idx + 1}`,
        prefixLine: signList.length === 0 ? `${kota}, ${todayDateStr}` : 'Petugas Perpustakaan,',
        jabatan: ptg.jabatan || `Petugas Perpustakaan ${idx + 1}`,
        nama: ptg.nama || '-',
        nip: ptg.nip || '-',
        ttdUrl: ptg.ttdUrl,
        stempelUrl: ptg.stempelUrl,
        showTtd: showTtdGlobal && ptg.tampilkanTtd !== false,
        showStempel: showStempelGlobal && Boolean(ptg.tampilkanStempel),
        ttdUkuran: ptg.ttdUkuran ?? 64,
        ttdOffsetX: ptg.ttdOffsetX ?? 0,
        ttdOffsetY: ptg.ttdOffsetY ?? 0,
        stempelUkuran: ptg.stempelUkuran ?? 72,
        stempelOffsetX: ptg.stempelOffsetX ?? -28,
        stempelOffsetY: ptg.stempelOffsetY ?? 0,
        blockOffsetX: ptg.blockOffsetX ?? 0,
        blockOffsetY: ptg.blockOffsetY ?? 0,
      });
    }
  });

  if (signList.length === 0) {
    signList.push({
      key: 'default_perpus',
      roleLabel: 'Kepala Perpustakaan',
      prefixLine: `${kota}, ${todayDateStr}`,
      jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
      nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      nip: settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
      ttdUrl: settings.ttdKepalaPerpustakaanUrl,
      stempelUrl: settings.stempelKepalaPerpustakaanUrl,
      showTtd: showTtdGlobal && settings.kepalaPerpusTampilkanTtd !== false,
      showStempel: showStempelGlobal && settings.kepalaPerpusTampilkanStempel !== false,
      ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
      ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
      stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
      stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
      blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
      blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
    });
  }

  const sigAssets = await Promise.all(
    signList.map(async (sig) => ({
      ...sig,
      ttdData: sig.showTtd ? await loadImageAsPngDataUrl(sig.ttdUrl) : null,
      stempelData: sig.showStempel ? await loadImageAsPngDataUrl(sig.stempelUrl) : null,
    }))
  );

  // @ts-ignore
  let finalY = (doc as any).lastAutoTable?.finalY || currentY + 40;
  const pageHeight = doc.internal.pageSize.getHeight();
  const rowsNeeded = Math.ceil(sigAssets.length / 3);
  const blockHeight = rowsNeeded * 38;

  if (finalY + blockHeight > pageHeight - 12) {
    doc.addPage();
    finalY = 20;
  } else {
    finalY += 8;
  }

  const marginX = pageMarginX;
  const usableWidth = pageWidth - marginX * 2;
  const pxToMm = 0.264583;
  const alignMode = settings.suratTtdAlign || (sigAssets.length === 1 ? 'right' : 'justify');
  const textAlignMode = settings.suratTtdTextAlign || 'center';

  sigAssets.forEach((sig, sIdx) => {
    const rowIdx = Math.floor(sIdx / 3);
    const colIdx = sIdx % 3;
    const rowStart = rowIdx * 3;
    const rowCount = Math.min(3, sigAssets.length - rowStart);
    const blockW = Math.min(56, usableWidth / Math.max(1, rowCount));
    const gap = 6;
    const groupW = rowCount * blockW + Math.max(0, rowCount - 1) * gap;

    let baseCenterX = marginX + (colIdx + 0.5) * (usableWidth / rowCount);
    if (alignMode === 'left') {
      baseCenterX = marginX + colIdx * (blockW + gap) + blockW / 2;
    } else if (alignMode === 'center') {
      baseCenterX = marginX + (usableWidth - groupW) / 2 + colIdx * (blockW + gap) + blockW / 2;
    } else if (alignMode === 'right') {
      baseCenterX = marginX + usableWidth - groupW + colIdx * (blockW + gap) + blockW / 2;
    } else if (alignMode === 'justify') {
      if (rowCount === 1) {
        baseCenterX = marginX + blockW / 2;
      } else {
        const step = (usableWidth - blockW) / (rowCount - 1);
        baseCenterX = marginX + blockW / 2 + colIdx * step;
      }
    }

    const centerX = baseCenterX + (sig.blockOffsetX || 0) * pxToMm;
    const baseY = finalY + rowIdx * 38 + (sig.blockOffsetY || 0) * pxToMm;
    const textX =
      textAlignMode === 'left'
        ? centerX - blockW / 2 + 2
        : textAlignMode === 'right'
        ? centerX + blockW / 2 - 2
        : centerX;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(50, 50, 50);
    doc.text(sig.prefixLine, textX, baseY, { align: textAlignMode });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(sig.jabatan, textX, baseY + 4, { align: textAlignMode });

    const areaCenterY = baseY + 14;
    if (sig.stempelData) {
      try {
        const sHmm = sig.stempelUkuran * pxToMm;
        const sWmm = sHmm;
        const sX = centerX - sWmm / 2 + sig.stempelOffsetX * pxToMm;
        const sY = areaCenterY - sHmm / 2 + sig.stempelOffsetY * pxToMm;
        doc.addImage(sig.stempelData, 'PNG', sX, sY, sWmm, sHmm);
      } catch {}
    }
    if (sig.ttdData) {
      try {
        const tHmm = sig.ttdUkuran * pxToMm;
        const tWmm = tHmm * 1.55;
        const tX = centerX - tWmm / 2 + sig.ttdOffsetX * pxToMm;
        const tY = areaCenterY - tHmm / 2 + sig.ttdOffsetY * pxToMm;
        doc.addImage(sig.ttdData, 'PNG', tX, tY, tWmm, tHmm);
      } catch {}
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(sig.nama, textX, baseY + 24, { align: textAlignMode });
    const nameW = doc.getTextWidth(sig.nama);
    const lineStartX =
      textAlignMode === 'left'
        ? textX
        : textAlignMode === 'right'
        ? textX - nameW
        : textX - nameW / 2;
    doc.setLineWidth(0.25);
    doc.line(lineStartX, baseY + 24.8, lineStartX + nameW, baseY + 24.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(70, 70, 70);
    doc.text(`NIP. ${sig.nip}`, textX, baseY + 28.5, { align: textAlignMode });
  });

  // Save PDF
  const cleanTitle = title.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${cleanTitle}_SMASA.pdf`);
}
