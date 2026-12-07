import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  Copy,
  Check,
  ExternalLink,
  Eye,
  Info,
  Sparkles,
} from 'lucide-react';
import {
  MEMBER_TEMPLATE_HEADERS,
  MEMBER_TEMPLATE_SAMPLES,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
} from '../utils/exportImport';

interface TemplatePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TemplatePreviewModal: React.FC<TemplatePreviewModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const [copied, setCopied] = useState(false);

  const csvText =
    MEMBER_TEMPLATE_HEADERS.join(',') +
    '\r\n' +
    MEMBER_TEMPLATE_SAMPLES.map((row) =>
      row.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')
    ).join('\r\n');

  const handleCopy = () => {
    navigator.clipboard.writeText(csvText);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-xl border border-white/20">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <span>Format Template Resmi Biodata Anggota SMASA</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Dapodik & Siswa
                </span>
              </h3>
              <p className="text-xs text-blue-200 mt-0.5">
                Mencakup 20 kolom standar: Nomor Anggota, NIS, NISN, Nama, Kelas, No Absen, TTL, Email, Foto, Alamat, No HP, JK, Status, Wali Kelas, Guru BK, Tgl Daftar, Masa Berlaku, Tahun Ajaran.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Direct Native Link to Excel Endpoint */}
            <a
              href="/api/templates/download?type=member_excel&format=xlsx"
              download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => downloadMemberTemplateExcel()}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh File Excel (.xlsx)</span>
            </a>

            {/* Direct Native Link to CSV Endpoint */}
            <a
              href="/api/templates/download?type=member_csv&format=csv"
              download="Template_Biodata_Massal_Anggota_SMASA.csv"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => downloadMemberTemplateCSV()}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Unduh File CSV (.csv)</span>
            </a>

            {/* 1-Click Copy */}
            <button
              onClick={handleCopy}
              className={`px-3.5 py-2 border rounded-xl font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer ${
                copied
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
              <span>{copied ? 'Teks Template Tersalin!' : 'Salin Format CSV'}</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-500 font-medium">
            Format UTF-8 kompatibel Excel & Google Sheets
          </div>
        </div>

        {/* Content Preview */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Petunjuk Pengisian Massal:</strong> Anda dapat mengunduh berkas Excel di atas, membuka di Microsoft Excel / Google Sheets, mengisi data seluruh siswa atau guru sekolah, lalu mengunggahnya pada menu <strong>Update Biodata Massal</strong> atau <strong>Impor Anggota</strong>.
            </div>
          </div>

          {/* Table Preview */}
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="bg-slate-100 px-4 py-2 border-b border-slate-200 font-bold text-slate-700 text-xs flex items-center justify-between">
              <span>Pratinjau Struktur Kolom & Contoh Baris Template:</span>
              <span className="text-[10px] text-slate-500 font-normal">{MEMBER_TEMPLATE_HEADERS.length} Kolom Standar</span>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold text-[11px] sticky top-0">
                  <tr>
                    <th className="py-2 px-3 border-r border-slate-200">#</th>
                    {MEMBER_TEMPLATE_HEADERS.map((h, i) => (
                      <th key={i} className="py-2 px-3 border-r border-slate-200 whitespace-nowrap bg-slate-50 font-bold text-slate-800">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {MEMBER_TEMPLATE_SAMPLES.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                      <td className="py-2 px-3 text-slate-400 font-mono text-center border-r border-slate-200">
                        {rIdx + 1}
                      </td>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 border-r border-slate-200 whitespace-nowrap font-mono text-[11px] text-slate-700">
                          {String(cell || '-')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Raw CSV Preview Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600 font-semibold">
              <span>Teks Mentah CSV (Bisa Langsung Ditempel / Disalin):</span>
              <button
                onClick={handleCopy}
                className="text-blue-600 hover:underline flex items-center gap-1 font-bold text-[11px] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Semua Baris</span>
              </button>
            </div>
            <textarea
              readOnly
              rows={4}
              value={csvText}
              className="w-full p-2.5 font-mono text-[11px] bg-slate-900 text-emerald-400 rounded-xl border border-slate-800 focus:outline-hidden selection:bg-emerald-700 selection:text-white"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500">
            Jika unduhan otomatis diblokir di browser, gunakan tombol <strong>Salin Format CSV</strong> lalu tempel di Notepad/Excel.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-bold cursor-pointer transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
