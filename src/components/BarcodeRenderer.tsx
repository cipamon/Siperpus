import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeRendererProps {
  value: string;
  text?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  format?: 'CODE128' | 'CODE39' | 'EAN13';
  displayValue?: boolean;
  className?: string;
}

export const BarcodeRenderer: React.FC<BarcodeRendererProps> = ({
  value,
  text,
  width = 1.6,
  height = 42,
  fontSize = 11,
  format = 'CODE128',
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && value) {
      try {
        JsBarcode(svgRef.current, value, {
          format,
          width,
          height,
          displayValue,
          text: text || value,
          fontSize,
          margin: 4,
          background: '#ffffff',
          lineColor: '#0f172a',
          font: 'Arial',
        });
      } catch (err) {
        console.warn('JsBarcode render fallback', err);
      }
    }
  }, [value, text, width, height, fontSize, format, displayValue]);

  if (!value) return null;

  return (
    <div className={`inline-flex flex-col items-center justify-center ${className}`}>
      <svg ref={svgRef} className="max-w-full h-auto" />
    </div>
  );
};

export interface BookLabelProps {
  bukuJudul: string;
  pengarangNama: string;
  ddc: string;
  barcode: string;
  nomorInduk?: string;
  lokasiRak?: string;
}

export const BookLabel: React.FC<BookLabelProps> = ({
  bukuJudul,
  pengarangNama,
  ddc,
  barcode,
  nomorInduk,
  lokasiRak,
}) => {
  // Generate call number standard: DDC / 3 huruf pengarang / 1 huruf pertama judul kecil
  const pengarangCode = (pengarangNama.replace(/^Prof\.|Dr\.|Drs\.|Dra\.|H\.|Hj\./gi, '').trim().slice(0, 3) || 'SMAS').toUpperCase();
  const titleCode = (bukuJudul.trim().slice(0, 1) || 'b').toLowerCase();
  const callNumber = `${ddc || '000'}\n${pengarangCode}\n${titleCode}`;

  return (
    <div className="w-56 p-3 bg-white border-2 border-slate-800 rounded-md text-slate-900 shadow-sm flex flex-col justify-between text-xs print:border-black print:shadow-none print:break-inside-avoid">
      {/* Label Header */}
      <div className="border-b border-slate-300 pb-1 mb-1 text-center">
        <p className="text-[9px] font-black tracking-wider uppercase text-blue-900 print:text-black">PERPUSTAKAAN SMA 1 KUDUS</p>
        <p className="text-[8px] text-slate-500 font-medium">Koleksi Terdaftar</p>
      </div>

      {/* Call Number Spine Label Box */}
      <div className="my-1 py-1 px-2 border border-dashed border-slate-400 bg-slate-50 rounded flex justify-between items-center text-center" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
        <div className="font-bold leading-tight text-left">
          <div className="text-[11px] text-blue-800 font-extrabold print:text-black">{ddc || '000'}</div>
          <div className="text-[10px] text-slate-700">{pengarangCode}</div>
          <div className="text-[10px] text-slate-700">{titleCode}</div>
        </div>
        <div className="text-right text-[8px] text-slate-600">
          <div className="font-semibold text-slate-800">{lokasiRak || 'Rak Utama'}</div>
          <div className="font-bold text-emerald-800">Inv: {barcode}</div>
        </div>
      </div>

      {/* Barcode Render */}
      <div className="flex justify-center -my-1">
        <BarcodeRenderer value={barcode} width={1.2} height={28} fontSize={9} />
      </div>

      <div className="mt-1 pt-1 border-t border-slate-200 text-center">
        <p className="text-[8px] font-medium truncate text-slate-700 max-w-[200px]" title={bukuJudul}>
          {bukuJudul}
        </p>
      </div>
    </div>
  );
};

export interface KartuInventarisBukuProps {
  namaSekolah?: string;
  noInv?: string;
  noBuku?: string;
  pengarangNama?: string;
  bukuJudul?: string;
  isBlank?: boolean;
  paperColor?: 'blue' | 'white';
  cardSize?: 'standar' | 'besar';
}

export const KartuInventarisBuku: React.FC<KartuInventarisBukuProps> = ({
  namaSekolah = 'SMA NEGERI 1 KUDUS',
  noInv = '',
  noBuku = '',
  pengarangNama = '',
  bukuJudul = '',
  isBlank = false,
  paperColor = 'blue',
  cardSize = 'standar',
}) => {
  const isLarge = cardSize === 'besar';
  const bgClass = paperColor === 'blue' ? 'bg-[#bde6fc]' : 'bg-white';
  const sizeClass = isLarge ? 'w-[340px] px-4 py-4' : 'w-[285px] px-3 py-3';
  const rowHeightClass = isLarge ? 'h-[26px]' : 'h-[22px]';

  const displayInv = isBlank ? '' : noInv;
  const displayNoBuku = isBlank ? '' : noBuku;
  const displayPengarang = isBlank ? '' : pengarangNama;
  const displayJudul = isBlank ? '' : bukuJudul;

  // Split long title neatly across 2 dotted lines just like the physical card
  let judulLine1 = displayJudul;
  let judulLine2 = '';
  const maxCharsLine1 = isLarge ? 30 : 25;
  if (displayJudul.length > maxCharsLine1) {
    const cutIdx = displayJudul.lastIndexOf(' ', maxCharsLine1);
    const splitAt = cutIdx > 8 ? cutIdx : maxCharsLine1;
    judulLine1 = displayJudul.slice(0, splitAt).trim();
    judulLine2 = displayJudul.slice(splitAt).trim();
  }

  return (
    <div
      className={`${sizeClass} ${bgClass} text-slate-950 border border-slate-400/80 shadow-xs select-none print:shadow-none print:break-inside-avoid print:border-slate-500`}
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      {/* Header Judul Sekolah & Perpustakaan */}
      <div className="text-center mb-3">
        <div
          className={`font-extrabold tracking-wide uppercase leading-tight text-slate-950 ${
            isLarge ? 'text-[17px]' : 'text-[14.5px]'
          }`}
        >
          {namaSekolah.toUpperCase()}
        </div>
        <div
          className={`font-extrabold tracking-wider uppercase leading-tight text-slate-950 ${
            isLarge ? 'text-[16px]' : 'text-[13.5px]'
          }`}
        >
          PERPUSTAKAAN
        </div>
      </div>

      {/* Identitas Buku: No. Inv., No. Buku, Pengarang, Judul buku */}
      <div className={`space-y-1.5 font-sans text-slate-950 mb-2.5 ${isLarge ? 'text-[12px]' : 'text-[10.5px]'}`}>
        {/* Baris 1: No. Inv. & No. Buku */}
        <div className="flex items-end gap-1">
          <span className={`font-bold shrink-0 ${isLarge ? 'w-[68px]' : 'w-[58px]'}`}>No. Inv.</span>
          <span className="font-bold shrink-0">:</span>
          <span className="flex-1 min-w-0 border-b border-dotted border-slate-950 px-1 font-semibold leading-tight truncate">
            {displayInv || '\u00A0'}
          </span>
          <span className="font-bold shrink-0 ml-1">No. Buku :</span>
          <span className="w-[62px] shrink-0 border-b border-dotted border-slate-950 px-1 font-semibold leading-tight truncate">
            {displayNoBuku || '\u00A0'}
          </span>
        </div>

        {/* Baris 2: Pengarang */}
        <div className="flex items-end gap-1">
          <span className={`font-bold shrink-0 ${isLarge ? 'w-[68px]' : 'w-[58px]'}`}>Pengarang</span>
          <span className="font-bold shrink-0">:</span>
          <span className="flex-1 min-w-0 border-b border-dotted border-slate-950 px-1 font-semibold leading-tight truncate">
            {displayPengarang || '\u00A0'}
          </span>
        </div>

        {/* Baris 3: Judul buku (baris 1) */}
        <div className="flex items-end gap-1">
          <span className={`font-bold shrink-0 ${isLarge ? 'w-[68px]' : 'w-[58px]'}`}>Judul buku</span>
          <span className="font-bold shrink-0">:</span>
          <span className="flex-1 min-w-0 border-b border-dotted border-slate-950 px-1 font-semibold leading-tight truncate">
            {judulLine1 || '\u00A0'}
          </span>
        </div>

        {/* Baris 4: Judul buku (baris 2) */}
        <div className="flex items-end gap-1">
          <span className={`shrink-0 ${isLarge ? 'w-[68px]' : 'w-[58px]'}`}>&nbsp;</span>
          <span className="shrink-0">&nbsp;</span>
          <span className="flex-1 min-w-0 border-b border-dotted border-slate-950 px-1 font-semibold leading-tight truncate">
            {judulLine2 || '\u00A0'}
          </span>
        </div>
      </div>

      {/* Garis Ganda Pemisah */}
      <div className="border-t-[2px] border-b-[2px] border-slate-950 h-[5px] mb-0" />

      {/* Tabel Riwayat Peminjaman Buku (12 Baris, persis format asli) */}
      <table className="w-full border-collapse table-fixed text-slate-950">
        <thead>
          <tr className={isLarge ? 'text-[12px]' : 'text-[10.5px]'}>
            <th
              rowSpan={2}
              className="w-[43%] font-bold text-center py-1 border-r-[1.5px] border-b-[1.5px] border-slate-950 align-middle"
            >
              Nama
            </th>
            <th
              colSpan={2}
              className="w-[42%] font-bold text-center py-0.5 border-r-[1.5px] border-b-[1.5px] border-slate-950"
            >
              Tanggal
            </th>
            <th
              rowSpan={2}
              className="w-[15%] font-bold text-center py-1 border-b-[1.5px] border-slate-950 align-middle"
            >
              Paraf
            </th>
          </tr>
          <tr className={isLarge ? 'text-[11px]' : 'text-[9.5px]'}>
            <th className="w-[21%] font-bold text-center py-0.5 border-r-[1.5px] border-b-[1.5px] border-slate-950">
              Pinjam
            </th>
            <th className="w-[21%] font-bold text-center py-0.5 border-r-[1.5px] border-b-[1.5px] border-slate-950">
              Kembali
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 12 }).map((_, rowIdx) => (
            <tr key={rowIdx} className={rowHeightClass}>
              <td
                className={`border-r-[1.5px] border-slate-950 ${
                  rowIdx === 11 ? 'border-b-[2px]' : 'border-b-[1.25px]'
                }`}
              />
              <td
                className={`border-r-[1.5px] border-slate-950 ${
                  rowIdx === 11 ? 'border-b-[2px]' : 'border-b-[1.25px]'
                }`}
              />
              <td
                className={`border-r-[1.5px] border-slate-950 ${
                  rowIdx === 11 ? 'border-b-[2px]' : 'border-b-[1.25px]'
                }`}
              />
              <td
                className={`border-slate-950 ${
                  rowIdx === 11 ? 'border-b-[2px]' : 'border-b-[1.25px]'
                }`}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

