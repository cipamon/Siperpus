import React, { useState } from 'react';
import {
  X,
  Printer,
  FileDown,
  FileSpreadsheet,
  BookOpen,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Settings } from '../types';
import { executeReliablePrint } from '../utils/printAndDownload';
import { exportReportToPDF } from '../utils/pdfExport';
import { resolveBookDdc } from '../utils/ddcHelper';

export interface PrintableEbookItem {
  id: string;
  title: string;
  writer: string;
  publisher: string;
  published_year: string;
  class: string;
  category: string;
  book_type?: string;
  isbn?: string;
  attachment?: string;
  image?: string;
  sourceLabel?: string;
  ddc?: string;
  readCount?: number;
}

interface RuangBacaCollectionPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  books: PrintableEbookItem[];
  settings?: Settings;
  subtitle?: string;
}

export const RuangBacaCollectionPrintModal: React.FC<RuangBacaCollectionPrintModalProps> = ({
  isOpen,
  onClose,
  books,
  settings,
  subtitle = 'Daftar Koleksi E-Book Ruang Baca Virtual',
}) => {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [includeLinks, setIncludeLinks] = useState(false);
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [statusNotice, setStatusNotice] = useState('');

  if (!isOpen) return null;

  const schoolName = settings?.namaSekolah || 'SMA NEGERI 1 KUDUS';
  const libraryName = settings?.namaPerpustakaan || 'PERPUSTAKAAN DIGITAL ePerpus SMASA';
  const address = settings?.kopAlamat || settings?.alamat || 'Jl. Pramuka No. 41 Kudus, Jawa Tengah';
  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handlePrintNow = () => {
    executeReliablePrint(
      'ruang-baca-ebook-print-area',
      `Daftar Koleksi E-Book - ${schoolName}`
    );
  };

  const handleDownloadPdf = async () => {
    if (!settings || books.length === 0) return;
    setIsGeneratingPdf(true);
    try {
      const columns = includeLinks
        ? ['No', 'DDC', 'Judul E-Book', 'Penulis', 'Penerbit', 'Tahun', 'Kelas', 'Sumber', 'Tautan PDF']
        : ['No', 'DDC', 'Judul E-Book', 'Penulis', 'Penerbit', 'Tahun', 'Kelas', 'Kategori / Sumber'];

      const rows = books.map((b, idx) => {
        const ddcCode = b.ddc || resolveBookDdc(b as any).code;
        if (includeLinks) {
          return [
            idx + 1,
            ddcCode,
            b.title || '-',
            b.writer || '-',
            b.publisher || '-',
            b.published_year || '-',
            b.class || 'Umum',
            b.sourceLabel || b.category || '-',
            b.attachment || '-',
          ];
        }
        return [
          idx + 1,
          ddcCode,
          b.title || '-',
          b.writer || '-',
          b.publisher || '-',
          b.published_year || '-',
          b.class || 'Umum',
          b.sourceLabel || b.category || '-',
        ];
      });

      await exportReportToPDF({
        title: 'DAFTAR KOLEKSI E-BOOK RUANG BACA VIRTUAL',
        periodLabel: subtitle,
        dateRange: `Dicetak pada ${todayFormatted}`,
        settings,
        columns,
        data: rows,
        summaryBadges: [
          { label: 'Total E-Book', value: books.length.toLocaleString('id-ID') },
          { label: 'Tanggal Cetak', value: todayFormatted },
        ],
        orientation,
      });

      setStatusNotice('File PDF resmi berhasil diunduh.');
      setTimeout(() => setStatusNotice(''), 3500);
    } catch {
      setStatusNotice('Gagal membuat PDF. Gunakan tombol Cetak Langsung sebagai alternatif.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleExportExcelQuick = () => {
    if (books.length === 0) return;
    const rows = books.map((b, idx) => ({
      No: idx + 1,
      DDC: b.ddc || resolveBookDdc(b as any).code,
      'Judul E-Book': b.title || '-',
      'Penulis / Pengarang': b.writer || '-',
      Penerbit: b.publisher || '-',
      'Tahun Terbit': b.published_year || '-',
      Kelas: b.class || 'Umum',
      'Kategori / Mata Pelajaran': b.category || '-',
      Sumber: b.sourceLabel || '-',
      ISBN: b.isbn || '-',
      'Link PDF / E-Book (Wajib)': b.attachment || '-',
      'Link Cover Buku (Opsional)': b.image || '-',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 10 },
      { wch: 45 },
      { wch: 26 },
      { wch: 26 },
      { wch: 12 },
      { wch: 12 },
      { wch: 24 },
      { wch: 20 },
      { wch: 18 },
      { wch: 45 },
      { wch: 35 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar E-Book');
    XLSX.writeFile(wb, `Daftar_Koleksi_EBook_${new Date().toISOString().slice(0, 10)}.xlsx`);
    setStatusNotice('File Excel (.xlsx) berhasil diunduh.');
    setTimeout(() => setStatusNotice(''), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#092C61] to-[#1458B5] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5 text-sky-200" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base text-white truncate">
                Cetak &amp; Pratinjau Daftar Koleksi E-Book
              </h3>
              <p className="text-[11px] text-blue-200 truncate">
                {subtitle} · <strong className="text-white tabular-nums">{books.length.toLocaleString('id-ID')}</strong> judul siap cetak
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/12 border border-white/20 text-[11px] font-semibold text-white cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeLinks}
                onChange={(e) => setIncludeLinks(e.target.checked)}
                className="rounded text-blue-600 cursor-pointer"
              />
              <span>Sertakan Link PDF</span>
            </label>

            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'landscape' | 'portrait')}
              className="px-2.5 py-1.5 rounded-xl bg-white/12 border border-white/20 text-[11px] font-semibold text-white focus:outline-none cursor-pointer"
            >
              <option value="landscape" className="text-slate-900">Landscape (A4)</option>
              <option value="portrait" className="text-slate-900">Portrait (A4)</option>
            </select>

            <button
              type="button"
              onClick={handleExportExcelQuick}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs border border-white/20 cursor-pointer transition-all whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf || books.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs border border-white/20 cursor-pointer transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {isGeneratingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>Unduh PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrintNow}
              disabled={books.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#0B428A] font-extrabold text-xs shadow-xs cursor-pointer transition-all disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Sekarang</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/75 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer transition-colors"
              title="Tutup Pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {statusNotice && (
          <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Printable Preview Sheet */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-100">
          <div
            id="ruang-baca-ebook-print-area"
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 max-w-5xl mx-auto text-slate-900"
          >
            {/* Institutional Header / Kop */}
            <div className="border-b-2 border-slate-900 pb-4 mb-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {settings?.kopLogoKiriUrl ? (
                  <img
                    src={settings.kopLogoKiriUrl}
                    alt="Logo Instansi"
                    className="w-14 h-14 object-contain shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-[#0B428A] text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {settings?.kopInstansiAtas || 'PEMERINTAH PROVINSI JAWA TENGAH'}
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-slate-950 leading-tight">
                    {schoolName} — {libraryName}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{address}</div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[11px] font-semibold text-slate-500">Tanggal Cetak</div>
                <div className="text-xs font-bold text-slate-900">{todayFormatted}</div>
                <div className="text-[11px] text-[#0B428A] font-bold mt-0.5 tabular-nums">
                  Total: {books.length.toLocaleString('id-ID')} E-Book
                </div>
              </div>
            </div>

            <div className="text-center mb-5">
              <h1 className="text-base font-extrabold uppercase tracking-wide text-slate-950">
                DAFTAR KOLEKSI E-BOOK RUANG BACA VIRTUAL
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>
            </div>

            {/* Print Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 border-y border-slate-300">
                    <th className="py-2 px-2 text-center border border-slate-300 w-9 font-bold">No</th>
                    <th className="py-2 px-2 text-center border border-slate-300 w-16 font-bold">DDC</th>
                    <th className="py-2 px-2.5 text-left border border-slate-300 font-bold">Judul E-Book</th>
                    <th className="py-2 px-2.5 text-left border border-slate-300 w-36 font-bold">Penulis</th>
                    <th className="py-2 px-2.5 text-left border border-slate-300 w-36 font-bold">Penerbit</th>
                    <th className="py-2 px-2 text-center border border-slate-300 w-14 font-bold">Tahun</th>
                    <th className="py-2 px-2 text-center border border-slate-300 w-16 font-bold">Kelas</th>
                    <th className="py-2 px-2 text-left border border-slate-300 w-32 font-bold">Sumber / Kategori</th>
                    {includeLinks && (
                      <th className="py-2 px-2 text-left border border-slate-300 w-44 font-bold">Tautan PDF</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {books.map((b, idx) => {
                    const ddcCode = b.ddc || resolveBookDdc(b as any).code;
                    return (
                      <tr key={b.id} className="even:bg-slate-50/70">
                        <td className="py-1.5 px-2 text-center border border-slate-300 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 text-center border border-slate-300 font-mono font-bold">
                          {ddcCode}
                        </td>
                        <td className="py-1.5 px-2.5 border border-slate-300 font-semibold text-slate-900">
                          {b.title}
                        </td>
                        <td className="py-1.5 px-2.5 border border-slate-300 text-slate-700">
                          {b.writer || '-'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-slate-300 text-slate-700">
                          {b.publisher || '-'}
                        </td>
                        <td className="py-1.5 px-2 text-center border border-slate-300 tabular-nums">
                          {b.published_year || '-'}
                        </td>
                        <td className="py-1.5 px-2 text-center border border-slate-300">
                          {b.class || 'Umum'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-slate-700">
                          {b.sourceLabel || b.category || '-'}
                        </td>
                        {includeLinks && (
                          <td className="py-1.5 px-2 border border-slate-300 font-mono text-[9px] break-all text-slate-600">
                            {b.attachment || '-'}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Signature Footer */}
            <div className="mt-8 flex justify-end text-xs">
              <div className="text-center w-64">
                <div>Kudus, {todayFormatted}</div>
                <div className="font-semibold mt-0.5">
                  {settings?.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan'}
                </div>
                <div className="h-14" />
                <div className="font-bold underline">
                  {settings?.kepalaPerpustakaan || '........................................'}
                </div>
                {settings?.nipKepalaPerpustakaan && (
                  <div className="text-[11px] text-slate-600">
                    NIP. {settings.nipKepalaPerpustakaan}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
