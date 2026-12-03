import React, { useState } from 'react';
import {
  RefreshCw,
  Database,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Link2,
  Sparkles,
  X,
  UploadCloud,
  Check,
  BookOpen,
} from 'lucide-react';
import { syncSmasaCatalogFromCsv } from '../services/catalogSyncService';
import { RAW_SMASA_BOOKS_CSV } from '../data/smasaBooksData';

interface SyncKatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const SyncKatalogModal: React.FC<SyncKatalogModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'preset' | 'paste' | 'sheet' | 'file'>('preset');
  const [csvContent, setCsvContent] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSyncPresetSmasa = () => {
    setIsProcessing(true);
    setErrorMsg('');

    setTimeout(() => {
      try {
        const result = syncSmasaCatalogFromCsv(RAW_SMASA_BOOKS_CSV);
        onSuccess(
          `Sinkronisasi Katalog SMASA Berhasil! Ditambahkan ${result.booksAdded} judul buku baru & ${result.exemplarsAdded} eksemplar fisik. (${result.skipped} buku sudah ada dilewati).`
        );
        onClose();
      } catch (err: any) {
        setErrorMsg(err.message || 'Gagal menyinkronkan data katalog.');
      } finally {
        setIsProcessing(false);
      }
    }, 350);
  };

  const handleSyncCsv = () => {
    if (!csvContent.trim()) {
      setErrorMsg('Teks data CSV tidak boleh kosong.');
      return;
    }

    setIsProcessing(true);
    setErrorMsg('');

    setTimeout(() => {
      try {
        const result = syncSmasaCatalogFromCsv(csvContent);
        onSuccess(
          `Sinkronisasi Selesai! Berhasil menambahkan ${result.booksAdded} judul buku baru dan ${result.exemplarsAdded} eksemplar fisik. (${result.skipped} buku telah ada dilewati)`
        );
        onClose();
      } catch (err: any) {
        setErrorMsg(err.message || 'Gagal menyinkronkan data katalog.');
      } finally {
        setIsProcessing(false);
      }
    }, 300);
  };

  const handleFetchAndSyncGoogleSheet = async () => {
    if (!sheetUrl.trim()) {
      setErrorMsg('Masukkan URL Google Sheets / CSV publik.');
      return;
    }

    setIsProcessing(true);
    setErrorMsg('');

    try {
      // Convert standard Google Spreadsheet edit link to export format CSV
      let exportUrl = sheetUrl.trim();
      const match = exportUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        exportUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      }

      const res = await fetch(exportUrl);
      if (!res.ok) {
        throw new Error(
          'Tidak dapat mengunduh sheet. Pastikan sheet diatur ke "Siapa saja yang memiliki link dapat melihat".'
        );
      }

      const text = await res.text();
      const result = syncSmasaCatalogFromCsv(text);
      onSuccess(
        `Sinkronisasi Google Sheets Berhasil! Ditambahkan ${result.booksAdded} buku baru & ${result.exemplarsAdded} eksemplar.`
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menghubungkan ke Google Sheet. Anda juga dapat menyalin-tempel teks CSV langsung.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvContent(text);
      setActiveTab('paste');
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <RefreshCw className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-black text-base">Sinkronisasi Katalog Perpustakaan SMASA</h3>
              <p className="text-[11px] text-blue-200">
                Ambil dan perbarui data dari Google Sheets / Form Katalog Buku
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3 gap-2 text-xs font-bold text-slate-600 overflow-x-auto">
          <button
            onClick={() => setActiveTab('preset')}
            className={`pb-3 px-3 border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
              activeTab === 'preset' ? 'border-amber-500 text-amber-800' : 'border-transparent hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Katalog Resmi SMASA (140+ Judul)</span>
          </button>

          <button
            onClick={() => setActiveTab('paste')}
            className={`pb-3 px-3 border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
              activeTab === 'paste' ? 'border-blue-600 text-blue-700' : 'border-transparent hover:text-slate-900'
            }`}
          >
            <Database className="w-4 h-4 text-blue-600" />
            <span>Tempel Data CSV / Spreadsheet</span>
          </button>

          <button
            onClick={() => setActiveTab('sheet')}
            className={`pb-3 px-3 border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
              activeTab === 'sheet' ? 'border-blue-600 text-blue-700' : 'border-transparent hover:text-slate-900'
            }`}
          >
            <Link2 className="w-4 h-4 text-emerald-600" />
            <span>Link Google Sheets Otomatis</span>
          </button>

          <button
            onClick={() => setActiveTab('file')}
            className={`pb-3 px-3 border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
              activeTab === 'file' ? 'border-blue-600 text-blue-700' : 'border-transparent hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-indigo-600" />
            <span>Unggah File CSV</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 text-xs space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'preset' && (
            <div className="space-y-4">
              <div className="p-4 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-yellow-500/10 border border-amber-300/60 rounded-2xl">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-xs">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-900 text-sm">
                      Koleksi Data Asli Perpustakaan SMA Negeri 1 Kudus
                    </h4>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Tersedia dataset resmi berisi <strong>140+ judul buku</strong> dari Google Form / Spreadsheet Perpustakaan SMASA.
                      Mencakup pengarang, penerbit, DDC, ISBN, nomor rak riil di sekolah (Rak Kayu Fiksi, Rak Besi Selatan, Loker Abu, dll.), dan link foto cover Google Drive resmi.
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Sumber Data: Google Form "INPUT DATA BUKU (Jawaban)"</span>
                  <span className="font-bold text-emerald-700">140+ Koleksi Siap Sinkron</span>
                </div>
                <div className="text-[11px] text-slate-600 space-y-1">
                  <p>✓ Menghindari duplikasi secara otomatis jika buku sudah pernah diimpor.</p>
                  <p>✓ Mengelompokkan pengarang, penerbit, dan kategori DDC secara otomatis.</p>
                  <p>✓ Membangun eksemplar fisik sesuai jumlah buku dan rak penempatan.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'paste' && (
            <div className="space-y-3">
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-blue-900 leading-relaxed">
                <strong>Format Sinkronisasi:</strong> Paste baris tabel katalog (kolom: <em>Timestamp, JUDUL BUKU, PENGARANG, TAHUN TERBIT, PENERBIT, DDC, ISBN, JUMLAH BUKU, LOKASI RAK, KLASIFIKASI, COVER BUKU</em>). Sistem akan memproses dan membuat judul buku, pengarang, penerbit, lokasi rak, serta eksemplar fisik secara otomatis!
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tempel Baris CSV / Spreadsheet:
                </label>
                <textarea
                  rows={8}
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  placeholder="Timestamp,JUDUL BUKU,PENGARANG,TAHUN TERBIT,PENERBIT,DDC,ISBN,JUMLAH BUKU,LOKASI RAK,KALSIFIKASI BUKU,COVER BUKU..."
                  className="w-full p-3 font-mono text-[11px] bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-blue-500 shadow-2xs leading-relaxed"
                />
              </div>
            </div>
          )}

          {activeTab === 'sheet' && (
            <div className="space-y-3">
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-emerald-950 leading-relaxed">
                <strong>Sinkronisasi Langsung dari Google Spreadsheet:</strong> Masukkan URL Google Sheets yang berisi rekaman formulir katalog buku. Pastikan pengaturan akses spreadsheet dibuka untuk publik (<em>Anyone with the link can view</em>).
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  URL Google Spreadsheet:
                </label>
                <input
                  type="url"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1xxxx/edit..."
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-emerald-500 shadow-2xs"
                />
              </div>
            </div>
          )}

          {activeTab === 'file' && (
            <div className="space-y-3">
              <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 rounded-2xl p-6 text-center transition-all cursor-pointer relative">
                <input
                  type="file"
                  accept=".csv, .txt"
                  onChange={handleFileUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <FileSpreadsheet className="w-10 h-10 text-indigo-600 mx-auto mb-2" />
                <h4 className="font-bold text-slate-800 text-sm">Pilih File CSV Katalog SMASA</h4>
                <p className="text-slate-500 text-[11px] mt-1">
                  File CSV hasil ekspor Google Forms / Google Sheets Perpustakaan
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Batal
          </button>

          {activeTab === 'preset' ? (
            <button
              onClick={handleSyncPresetSmasa}
              disabled={isProcessing}
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isProcessing ? 'Menyinkronkan Koleksi SMASA...' : 'Sinkronkan 140+ Buku SMASA Sekarang'}</span>
            </button>
          ) : activeTab === 'paste' ? (
            <button
              onClick={handleSyncCsv}
              disabled={isProcessing || !csvContent.trim()}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isProcessing ? 'Memproses Sinkronisasi...' : 'Sinkronkan Sekarang'}</span>
            </button>
          ) : activeTab === 'sheet' ? (
            <button
              onClick={handleFetchAndSyncGoogleSheet}
              disabled={isProcessing || !sheetUrl.trim()}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isProcessing ? 'Mengunduh & Sinkron...' : 'Hubungkan & Sinkron'}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
