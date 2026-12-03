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
          font: 'JetBrains Mono',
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
      <div className="my-1 py-1 px-2 border border-dashed border-slate-400 bg-slate-50 rounded flex justify-between items-center text-center">
        <div className="font-mono font-bold leading-tight text-left">
          <div className="text-[11px] text-blue-800 font-extrabold print:text-black">{ddc || '000'}</div>
          <div className="text-[10px] text-slate-700">{pengarangCode}</div>
          <div className="text-[10px] text-slate-700">{titleCode}</div>
        </div>
        <div className="text-right text-[8px] text-slate-600 font-sans">
          <div className="font-semibold text-slate-800">{lokasiRak || 'Rak Utama'}</div>
          <div className="font-mono font-bold text-emerald-800">Inv: {barcode}</div>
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
