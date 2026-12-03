import React, { useState } from 'react';
import {
  X,
  UploadCloud,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Download,
  Check,
} from 'lucide-react';
import { exportToExcel, exportToCSV, parseUploadedFile } from '../utils/exportImport';
import { db } from '../services/db';

interface ImportKunjunganModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportKunjunganModal: React.FC<ImportKunjunganModalProps> = ({ isOpen, onClose, onSuccess }) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'file' | 'template'>('file');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [parsingError, setParsingError] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setParsingError('');

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0) throw new Error('File tidak memiliki data presensi.');

      const mapped = parsed.rows.map((cols, idx) => {
        const nama = cols[0] || '';
        const jenis = cols[1] || 'Siswa';
        const keperluan = cols[2] || 'Membaca Buku';
        const noAnggota = cols[3] || '';
        const tgl = cols[4] || new Date().toISOString().split('T')[0];
        const waktu = cols[5] || '08:30:00';
        const kelas = cols[6] || '-';

        const isValid = Boolean(nama && nama.trim().length > 0);
        return {
          rowNum: idx + 2,
          nama,
          jenis,
          keperluan,
          noAnggota,
          tgl,
          waktu,
          kelas,
          isValid,
        };
      });

      setParsedRows(mapped);
      const valids = mapped.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
      setSelectedIndices(valids);
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses file presensi.');
      setParsedRows([]);
    }
  };

  const handleToggleRow = (idx: number) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAll = () => {
    const valids = parsedRows.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
    if (selectedIndices.length === valids.length) {
      setSelectedIndices([]);
    } else {
      setSelectedIndices(valids);
    }
  };

  const handleExecuteImport = () => {
    const toImport = parsedRows
      .filter((r, idx) => selectedIndices.includes(idx) && r.isValid)
      .map((r) => ({
        nomorKunjungan: '',
        tanggal: r.tgl,
        waktuMasuk: r.waktu,
        nama: r.nama,
        jenisPengunjung: r.jenis,
        nomorAnggota: r.noAnggota || undefined,
        kelas: r.kelas !== '-' ? r.kelas : undefined,
        keperluan: r.keperluan,
      }));

    if (toImport.length === 0) {
      alert('Pilih data yang valid untuk diimpor.');
      return;
    }

    const res = db.importVisits(toImport);
    onSuccess(`Import Presensi Berhasil! ${res.success} catatan riwayat kunjungan berhasil ditambahkan.`);
    onClose();
  };

  const handleDownloadTemplateExcel = () => {
    const headers = ['NAMA_PENGUNJUNG', 'JENIS_PENGUNJUNG', 'KEPERLUAN', 'NOMOR_ANGGOTA_ATAU_NIS', 'TANGGAL', 'WAKTU_MASUK', 'KELAS'];
    const today = new Date().toISOString().split('T')[0];
    const sampleData = [
      ['Rangga Sasana', 'Siswa', 'Membaca dan meminjam buku paket Fisika', 'AGT-000001', today, '08:15:00', 'XI MIPA 1'],
      ['Siti Khodijah, M.Pd.', 'Guru', 'Peminjaman koleksi referensi sejarah', 'AGT-000002', today, '09:30:00', '-'],
    ];
    exportToExcel('Template_Import_Kunjungan_SMASA', [{ sheetName: 'Presensi', headers, data: sampleData }]);
  };

  const handleDownloadTemplateCSV = () => {
    const headers = ['NAMA_PENGUNJUNG', 'JENIS_PENGUNJUNG', 'KEPERLUAN', 'NOMOR_ANGGOTA_ATAU_NIS', 'TANGGAL', 'WAKTU_MASUK', 'KELAS'];
    const today = new Date().toISOString().split('T')[0];
    const sampleData = [
      ['Rangga Sasana', 'Siswa', 'Membaca dan meminjam buku paket Fisika', 'AGT-000001', today, '08:15:00', 'XI MIPA 1'],
      ['Siti Khodijah, M.Pd.', 'Guru', 'Peminjaman koleksi referensi sejarah', 'AGT-000002', today, '09:30:00', '-'],
    ];
    exportToCSV('Template_Import_Kunjungan_SMASA', headers, sampleData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-xl">
              <UserCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">Menu Impor Riwayat Presensi Kunjungan</h3>
              <p className="text-[11px] text-blue-200">Perpustakaan SMA Negeri 1 Kudus • Format Excel / CSV</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-200 bg-slate-50 text-xs">
          <button
            onClick={() => setActiveTab('file')}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 ${
              activeTab === 'file' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-blue-600" />
            <span>1. Unggah File Presensi (Excel .xlsx / CSV)</span>
          </button>
          <button
            onClick={() => setActiveTab('template')}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 ${
              activeTab === 'template' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'
            }`}
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>2. Unduh Template</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 text-xs">
          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/40 rounded-2xl p-6 text-center transition-all cursor-pointer relative">
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <div className="flex flex-col items-center">
                  <div className="p-3 bg-white shadow-xs rounded-2xl border border-slate-200 mb-2">
                    <FileSpreadsheet className="w-8 h-8 text-emerald-600" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-900">
                    {uploadedFileName ? uploadedFileName : 'Pilih atau Tarik File Excel (.xlsx) / CSV Presensi ke sini'}
                  </h4>
                  <p className="text-slate-500 text-[11px] mt-1 max-w-md">
                    Cocok untuk memasukkan rekap kunjungan manual atau ekspor mesin absensi RFID/Barcode pemustaka.
                  </p>
                </div>
              </div>

              {parsingError && (
                <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{parsingError}</span>
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="font-extrabold text-slate-900">
                      Pratinjau ({parsedRows.length} baris, {selectedIndices.length} terpilih)
                    </span>
                    <button
                      onClick={handleSelectAll}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold"
                    >
                      Pilih Semua Valid
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs border border-slate-200">
                      <thead className="bg-slate-100 font-bold text-slate-700 text-[11px]">
                        <tr>
                          <th className="py-1.5 px-2 text-center w-8">#</th>
                          <th className="py-1.5 px-2">Nama</th>
                          <th className="py-1.5 px-2">Kategori</th>
                          <th className="py-1.5 px-2">Keperluan</th>
                          <th className="py-1.5 px-2">Tanggal</th>
                          <th className="py-1.5 px-2">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {parsedRows.map((r, idx) => (
                          <tr key={idx} className={selectedIndices.includes(idx) ? 'bg-blue-50/40' : 'bg-white'}>
                            <td className="py-1.5 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={selectedIndices.includes(idx)}
                                disabled={!r.isValid}
                                onChange={() => handleToggleRow(idx)}
                                className="w-3.5 h-3.5 rounded text-blue-600"
                              />
                            </td>
                            <td className="py-1.5 px-2 font-bold text-slate-900">{r.nama}</td>
                            <td className="py-1.5 px-2 text-slate-600">{r.jenis}</td>
                            <td className="py-1.5 px-2 text-slate-600">{r.keperluan}</td>
                            <td className="py-1.5 px-2 font-mono text-slate-600">{r.tgl}</td>
                            <td className="py-1.5 px-2 font-mono text-slate-600">{r.waktu}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'template' && (
            <div className="space-y-4 max-w-xl mx-auto py-2">
              <div className="text-center">
                <FileSpreadsheet className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
                <h4 className="font-extrabold text-base text-slate-900">Template Impor Presensi Kunjungan</h4>
                <p className="text-slate-600 text-xs mt-1">
                  Unduh template berikut untuk mencatat riwayat kunjungan pemustaka.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleDownloadTemplateExcel}
                  className="p-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs"
                >
                  <div className="p-2.5 bg-emerald-600 text-white rounded-xl">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-emerald-950 text-xs">Unduh Template Excel (.xlsx)</div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">Format tabel Excel</div>
                  </div>
                </button>

                <button
                  onClick={handleDownloadTemplateCSV}
                  className="p-4 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs"
                >
                  <div className="p-2.5 bg-blue-600 text-white rounded-xl">
                    <Download className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-blue-950 text-xs">Unduh Template CSV (.csv)</div>
                    <div className="text-[11px] text-blue-700 mt-0.5">Format CSV UTF-8</div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            Terpilih: <strong className="text-slate-800">{selectedIndices.length}</strong> baris presensi
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold"
            >
              Tutup
            </button>
            {activeTab === 'file' && (
              <button
                onClick={handleExecuteImport}
                disabled={selectedIndices.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Impor {selectedIndices.length} Presensi</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
