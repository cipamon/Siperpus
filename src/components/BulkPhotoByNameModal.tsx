import React, { useState } from 'react';
import {
  X,
  UploadCloud,
  Camera,
  FileSpreadsheet,
  Images,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
  Check,
  UserCheck,
  Download,
} from 'lucide-react';
import { Anggota } from '../types';
import { db } from '../services/db';
import { formatDriveCoverUrl } from '../services/smasaCatalogSync';
import { parseUploadedFile, exportToCSV, exportToExcel } from '../utils/exportImport';

interface BulkPhotoByNameModalProps {
  isOpen: boolean;
  onClose: () => void;
  anggotaList: Anggota[];
  onSuccess?: (message: string) => void;
}

interface MatchedPhotoCandidate {
  rowNum: number;
  inputNama: string;
  inputNis: string;
  inputKelas: string;
  rawFotoUrl: string;
  formattedFotoUrl: string;
  matchedMember: Anggota | null;
  selected: boolean;
}

export const BulkPhotoByNameModal: React.FC<BulkPhotoByNameModalProps> = ({
  isOpen,
  onClose,
  anggotaList,
  onSuccess,
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'csv_index' | 'multi_files' | 'paste_text'>('csv_index');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [rawPasteText, setRawPasteText] = useState('');
  const [candidates, setCandidates] = useState<MatchedPhotoCandidate[]>([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [showOnlyMatched, setShowOnlyMatched] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultBanner, setResultBanner] = useState<{
    matchedCount: number;
    unmatchedCount: number;
  } | null>(null);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);

  const normalizeName = (s: string) =>
    String(s || '')
      .toUpperCase()
      .replace(/\.(JPG|JPEG|PNG|WEBP|GIF|BMP|HEIC)$/i, '')
      .replace(/^\d+[\s._-]*/, '')
      .replace(/[`'’‘"]/g, '')
      .replace(/[^A-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const findMatchingMember = (
    inputNama: string,
    inputNis: string,
    inputKelas: string
  ): Anggota | null => {
    const cleanNis = String(inputNis || '').trim().toLowerCase();
    const normNama = normalizeName(inputNama);
    const cleanKelas = String(inputKelas || '').trim().toUpperCase();

    if (cleanNis) {
      const byNis = anggotaList.find(
        (a) =>
          (a.nisNip && a.nisNip.trim().toLowerCase() === cleanNis) ||
          (a.nomorAnggota && a.nomorAnggota.trim().toLowerCase() === cleanNis)
      );
      if (byNis) return byNis;
    }

    if (!normNama) return null;

    // 1. Exact normalized name match
    const exactMatches = anggotaList.filter((a) => normalizeName(a.nama) === normNama);
    if (exactMatches.length === 1) return exactMatches[0];
    if (exactMatches.length > 1) {
      return (
        exactMatches.find((a) => cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas) ||
        exactMatches[0]
      );
    }

    // 2. Check if inputNama contains NIS in filename e.g. "22262_ADAWIYYATUN NAJLA"
    const nisInNameMatch = String(inputNama || '').match(/\b(\d{4,18})\b/);
    if (nisInNameMatch) {
      const extractedNis = nisInNameMatch[1];
      const byExtractedNis = anggotaList.find(
        (a) => a.nisNip && a.nisNip.replace(/\s+/g, '') === extractedNis
      );
      if (byExtractedNis) return byExtractedNis;
    }

    // 3. Fuzzy / token matching
    if (normNama.length >= 4) {
      const rowTokens = normNama.split(' ').filter((t) => t.length >= 2);
      let bestCandidate: Anggota | null = null;
      let bestScore = 0;

      for (const a of anggotaList) {
        const candNorm = normalizeName(a.nama);
        if (!candNorm) continue;
        if (candNorm.includes(normNama) || normNama.includes(candNorm)) {
          const kelasBonus = cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.2 : 0;
          const score = 0.9 + kelasBonus;
          if (score > bestScore) {
            bestScore = score;
            bestCandidate = a;
          }
          continue;
        }

        const candTokens = candNorm.split(' ').filter((t) => t.length >= 2);
        if (rowTokens.length > 0 && candTokens.length > 0) {
          const matchedTokens = rowTokens.filter((rt) => candTokens.includes(rt)).length;
          const ratio = matchedTokens / Math.max(rowTokens.length, candTokens.length);
          const firstMatch = rowTokens[0] === candTokens[0];
          if (ratio >= 0.75 || (firstMatch && matchedTokens >= 2 && ratio >= 0.6)) {
            const kelasBonus = cleanKelas && (a.kelas || '').toUpperCase() === cleanKelas ? 0.15 : 0;
            const score = ratio + kelasBonus;
            if (score > bestScore) {
              bestScore = score;
              bestCandidate = a;
            }
          }
        }
      }
      if (bestCandidate && bestScore >= 0.75) {
        return bestCandidate;
      }
    }

    return null;
  };

  const extractColumnsFromMatrix = (headers: string[], rows: string[][]): MatchedPhotoCandidate[] => {
    const normHeaders = headers.map((h) =>
      String(h || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '_')
    );

    const findColIdx = (patterns: string[]) =>
      normHeaders.findIndex((h) => patterns.some((p) => h.includes(p)));

    const nameIdx = findColIdx(['NAMA', 'SISWA', 'ANGGOTA', 'NAMA_LENGKAP', 'NAMA_SISWA', 'FILE']);
    const nisIdx = findColIdx(['NIS', 'NIP', 'NOMOR_INDUK', 'NO_ANGGOTA']);
    const kelasIdx = findColIdx(['KELAS', 'ROMBEL', 'UNIT']);
    const fotoIdx = findColIdx(['FOTO', 'URL', 'LINK', 'DRIVE', 'GAMBAR', 'PHOTO', 'IMAGE', 'INDEKS']);

    const list: MatchedPhotoCandidate[] = [];

    // Check if the first row (headers) itself is actually data (e.g. headerless CSV)
    const headerHasUrl = headers.some(
      (h) => /^https?:\/\//i.test(String(h || '').trim()) || String(h || '').includes('drive.google.com')
    );
    const allRows = headerHasUrl ? [headers, ...rows] : rows;

    allRows.forEach((cols, idx) => {
      if (!cols || cols.length === 0 || cols.every((c) => !c || !String(c).trim())) return;

      // Auto-detect URL column in this row if fotoIdx not found or empty
      let rawFotoUrl = fotoIdx !== -1 && cols[fotoIdx] ? String(cols[fotoIdx]).trim() : '';
      let detectedFotoCol = fotoIdx;
      if (
        !rawFotoUrl ||
        (!/^https?:\/\//i.test(rawFotoUrl) &&
          !rawFotoUrl.startsWith('data:image/') &&
          !rawFotoUrl.includes('drive.google.com'))
      ) {
        const urlColIdx = cols.findIndex((c) => {
          const val = String(c || '').trim();
          return (
            /^https?:\/\//i.test(val) ||
            val.startsWith('data:image/') ||
            val.includes('drive.google.com') ||
            /^[a-zA-Z0-9_-]{25,45}$/.test(val) // raw Google Drive File ID
          );
        });
        if (urlColIdx !== -1) {
          detectedFotoCol = urlColIdx;
          const rawVal = String(cols[urlColIdx]).trim();
          rawFotoUrl = /^[a-zA-Z0-9_-]{25,45}$/.test(rawVal)
            ? `https://drive.google.com/open?id=${rawVal}`
            : rawVal;
        }
      }

      if (!rawFotoUrl) return;

      let inputNama = nameIdx !== -1 && cols[nameIdx] ? String(cols[nameIdx]).trim() : '';
      let inputNis = nisIdx !== -1 && cols[nisIdx] ? String(cols[nisIdx]).trim() : '';
      let inputKelas = kelasIdx !== -1 && cols[kelasIdx] ? String(cols[kelasIdx]).trim() : '';

      // If name wasn't found via header, inspect remaining columns in this row
      if (!inputNama) {
        for (let c = 0; c < cols.length; c++) {
          if (c === detectedFotoCol) continue;
          const val = String(cols[c] || '').trim();
          if (!val) continue;
          if (/^\d{1,3}$/.test(val)) continue; // row number (NO)
          if (/^(X|XI|XII)\b/i.test(val) && val.length <= 10) {
            if (!inputKelas) inputKelas = val;
            continue;
          }
          if (/^\d{4,18}$/.test(val)) {
            if (!inputNis) inputNis = val;
            continue;
          }
          if (/[A-Za-z]{3,}/.test(val) && !/^https?:\/\//i.test(val)) {
            inputNama = val;
            break;
          }
        }
      }

      const formattedFotoUrl = formatDriveCoverUrl(rawFotoUrl);
      const matchedMember = findMatchingMember(inputNama, inputNis, inputKelas);

      list.push({
        rowNum: idx + 1,
        inputNama: inputNama || matchedMember?.nama || '-',
        inputNis: inputNis || matchedMember?.nisNip || '-',
        inputKelas: inputKelas || matchedMember?.kelas || '-',
        rawFotoUrl,
        formattedFotoUrl,
        matchedMember,
        selected: Boolean(matchedMember),
      });
    });

    return list;
  };

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    setErrorMsg('');
    setResultBanner(null);

    try {
      const parsed = await parseUploadedFile(file);
      const extracted = extractColumnsFromMatrix(parsed.headers, parsed.rows);
      if (extracted.length === 0) {
        setErrorMsg(
          'Tidak ditemukan kolom link foto / URL Google Drive pada file tersebut. Pastikan file memiliki kolom Nama Siswa dan Link Foto.'
        );
        setCandidates([]);
        return;
      }
      setCandidates(extracted);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membaca file indeks foto.');
      setCandidates([]);
    }
  };

  const compressImageFileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 480;
          const maxH = 640;
          let w = img.width;
          let h = img.height;
          if (w > maxW || h > maxH) {
            const ratio = Math.min(maxW / w, maxH / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.84));
          } else {
            resolve(String(reader.result || ''));
          }
        };
        img.onerror = () => reject(new Error('Gagal membaca gambar'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('Gagal membaca file'));
      reader.readAsDataURL(file);
    });

  const handleMultipleImageFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;

    setIsProcessingFiles(true);
    setErrorMsg('');
    setResultBanner(null);
    setUploadedFileName(`${files.length} file foto dipilih`);

    try {
      const list: MatchedPhotoCandidate[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const baseName = f.name.replace(/\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i, '').trim();
        const dataUrl = await compressImageFileToDataUrl(f);
        const matchedMember = findMatchingMember(baseName, baseName, '');
        list.push({
          rowNum: i + 1,
          inputNama: baseName,
          inputNis: matchedMember?.nisNip || '-',
          inputKelas: matchedMember?.kelas || '-',
          rawFotoUrl: f.name,
          formattedFotoUrl: dataUrl,
          matchedMember,
          selected: Boolean(matchedMember),
        });
      }
      setCandidates(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses file foto.');
    } finally {
      setIsProcessingFiles(false);
    }
  };

  const handleParsePastedText = () => {
    setErrorMsg('');
    setResultBanner(null);
    if (!rawPasteText.trim()) {
      setErrorMsg('Tempelkan isi tabel CSV / Google Sheets Indeks Foto Siswa terlebih dahulu.');
      return;
    }

    const lines = rawPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;

    const parseDelimited = (line: string): string[] => {
      if (line.includes('\t')) {
        return line.split('\t').map((c) => c.trim());
      }
      const res: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if ((ch === ',' || ch === ';') && !inQuotes) {
          res.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };

    const firstRow = parseDelimited(lines[0]);
    const restRows = lines.slice(1).map(parseDelimited);
    const extracted = extractColumnsFromMatrix(firstRow, restRows);
    if (extracted.length === 0) {
      setErrorMsg(
        'Tidak ditemukan pasangan Nama Siswa dan URL Foto pada teks yang ditempelkan.'
      );
      return;
    }
    setCandidates(extracted);
  };

  const handleApplyMatchedPhotos = () => {
    const selectedRows = candidates.filter((c) => c.selected && c.matchedMember);
    if (selectedRows.length === 0) {
      setErrorMsg('Pilih minimal 1 siswa/anggota yang cocok untuk disimpan fotonya.');
      return;
    }

    const res = db.batchUpdateMemberPhotosByNameAndNis(
      selectedRows.map((c) => ({
        nama: c.matchedMember!.nama,
        nisNip: c.matchedMember!.nisNip,
        nomorAnggota: c.matchedMember!.nomorAnggota,
        kelas: c.matchedMember!.kelas,
        foto: c.formattedFotoUrl,
      }))
    );

    const unmatchedTotal = candidates.filter((c) => !c.matchedMember).length;
    setResultBanner({
      matchedCount: res.matchedCount,
      unmatchedCount: unmatchedTotal,
    });

    if (onSuccess) {
      onSuccess(
        `Berhasil memasukkan ${res.matchedCount} foto anggota sesuai namanya ke database & Kartu Anggota!`
      );
    }
  };

  const handleDownloadSampleCsv = () => {
    const headers = ['NO', 'NIS', 'NAMA_SISWA', 'KELAS', 'LINK_FOTO'];
    const sampleStudents = anggotaList
      .filter((a) => a.jenisAnggota === 'Siswa')
      .slice(0, 10)
      .map((a, idx) => [
        idx + 1,
        a.nisNip,
        a.nama,
        a.kelas || 'XI F 1',
        a.foto || 'https://drive.google.com/open?id=CONTOH_ID_FOTO_DRIVE',
      ]);
    exportToCSV('Template_Indeks_Foto_Siswa_SMASA', headers, sampleStudents);
  };

  const handleDownloadSampleExcel = () => {
    const headers = ['NO', 'NIS', 'NAMA_SISWA', 'KELAS', 'LINK_FOTO'];
    const sampleStudents = anggotaList
      .filter((a) => a.jenisAnggota === 'Siswa')
      .slice(0, 20)
      .map((a, idx) => [
        idx + 1,
        a.nisNip,
        a.nama,
        a.kelas || 'XI F 1',
        a.foto || 'https://drive.google.com/open?id=CONTOH_ID_FOTO_DRIVE',
      ]);
    exportToExcel('Template_Indeks_Foto_Siswa_SMASA', [
      { sheetName: 'Indeks Foto Siswa', headers, data: sampleStudents },
    ]);
  };

  const matchedCount = candidates.filter((c) => Boolean(c.matchedMember)).length;
  const unmatchedCount = candidates.length - matchedCount;
  const selectedCount = candidates.filter((c) => c.selected && Boolean(c.matchedMember)).length;

  const filteredCandidates = candidates.filter((c) => {
    if (showOnlyMatched && !c.matchedMember) return false;
    if (!filterQuery.trim()) return true;
    const q = filterQuery.toLowerCase();
    return (
      c.inputNama.toLowerCase().includes(q) ||
      c.inputNis.toLowerCase().includes(q) ||
      c.inputKelas.toLowerCase().includes(q) ||
      (c.matchedMember?.nama || '').toLowerCase().includes(q) ||
      (c.matchedMember?.kelas || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-400/20 border border-amber-300/40 rounded-xl">
              <Camera className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight">
                Masukkan Foto Siswa / Anggota Otomatis Sesuai Namanya
              </h3>
              <p className="text-[11px] text-blue-200">
                Cocokkan otomatis dari file CSV/Excel (misal: <strong>Indeks Foto Siswa - Kelas XI XII.csv</strong>), unggah banyak file foto sekaligus, atau tempel tabel Google Sheets.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-3 border-b border-slate-200 bg-slate-50 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('csv_index')}
              className={`pb-3 px-3.5 font-extrabold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'csv_index'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>1. Unggah File CSV / Excel Indeks Foto</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('multi_files')}
              className={`pb-3 px-3.5 font-extrabold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'multi_files'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Images className="w-4 h-4 text-amber-600" />
              <span>2. Unggah Banyak File Foto (Nama File = Nama Siswa)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('paste_text')}
              className={`pb-3 px-3.5 font-extrabold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'paste_text'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>3. Tempel (Copy-Paste) Tabel CSV / Spreadsheet</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 pb-2">
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3 text-blue-600" />
              <span>Format CSV</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSampleExcel}
              className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3 text-emerald-600" />
              <span>Format Excel</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {resultBanner && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-3 text-emerald-950 shadow-2xs">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-extrabold text-sm">
                    Berhasil Memasukkan {resultBanner.matchedCount} Foto Siswa / Anggota Sesuai Namanya!
                  </div>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Seluruh foto telah otomatis dipasang pada data anggota, Kartu Perpustakaan (KTA), Kartu OSIS Siswa, dan Kartu ID Card.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs shrink-0 cursor-pointer"
              >
                Selesai &amp; Lihat Kartu
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{errorMsg}</span>
            </div>
          )}

          {activeTab === 'csv_index' && (
            <div className="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 hover:bg-blue-50/70 rounded-2xl p-6 text-center transition-all cursor-pointer relative">
              <input
                type="file"
                accept=".csv, .xlsx, .xls"
                onChange={handleSpreadsheetUpload}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <div className="flex flex-col items-center">
                <div className="p-3 bg-white shadow-xs rounded-2xl border border-blue-200 mb-2.5">
                  <FileSpreadsheet className="w-8 h-8 text-blue-600" />
                </div>
                <h4 className="font-extrabold text-sm text-slate-900">
                  {uploadedFileName
                    ? `File Terpilih: ${uploadedFileName}`
                    : 'Klik atau Tarik File "Indeks Foto Siswa - Kelas XI XII.csv" / Excel (.xlsx) ke Sini'}
                </h4>
                <p className="text-slate-600 text-[11px] mt-1 max-w-xl">
                  Sistem otomatis mendeteksi kolom <strong>Nama Siswa</strong>, <strong>NIS/NIP</strong>, <strong>Kelas</strong>, serta <strong>Link Foto (Google Drive / URL Gambar)</strong> dan mencocokkannya langsung dengan nama anggota di database.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'multi_files' && (
            <div className="border-2 border-dashed border-amber-300 hover:border-amber-500 bg-amber-50/40 hover:bg-amber-50/70 rounded-2xl p-6 text-center transition-all cursor-pointer relative">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleMultipleImageFilesUpload}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <div className="flex flex-col items-center">
                <div className="p-3 bg-white shadow-xs rounded-2xl border border-amber-200 mb-2.5">
                  <Images className="w-8 h-8 text-amber-600" />
                </div>
                <h4 className="font-extrabold text-sm text-slate-900">
                  {isProcessingFiles
                    ? 'Memproses & Mencocokkan Nama File Foto...'
                    : uploadedFileName
                    ? uploadedFileName
                    : 'Pilih Banyak File Pasfoto Sekaligus (JPG / PNG / WEBP)'}
                </h4>
                <p className="text-slate-600 text-[11px] mt-1 max-w-xl">
                  Beri nama file foto sesuai <strong>Nama Siswa</strong> (contoh: <code>ADAWIYYATUN NAJLA.jpg</code> atau <code>ADITYA RAFI WIBOWO.png</code>) atau <strong>NIS</strong>. Sistem otomatis memasangkan foto ke masing-masing siswa sesuai namanya.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'paste_text' && (
            <div className="space-y-2.5">
              <label className="block font-extrabold text-slate-800">
                Tempelkan Baris Data CSV / Google Sheets Indeks Foto Siswa:
              </label>
              <textarea
                rows={5}
                value={rawPasteText}
                onChange={(e) => setRawPasteText(e.target.value)}
                placeholder={`Contoh:\nNAMA,KELAS,LINK_FOTO\nADAWIYYATUN NAJLA',XI F 1,https://drive.google.com/open?id=...\nADITYA RAFI WIBOWO,XII F 1,https://drive.google.com/open?id=...`}
                className="w-full p-3 rounded-xl border border-slate-300 font-mono text-[11px] bg-slate-50 focus:bg-white focus:outline-blue-600"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParsePastedText}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Cocokkan Nama &amp; Pratinjau Foto</span>
                </button>
              </div>
            </div>
          )}

          {/* Preview & Matching Table */}
          {candidates.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-xs flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{matchedCount} Nama Cocok</span>
                  </span>
                  {unmatchedCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-xs">
                      {unmatchedCount} Belum Cocok
                    </span>
                  )}
                  <span className="text-slate-500 text-[11px]">
                    ({selectedCount} dipilih untuk disimpan)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Cari nama / kelas..."
                      className="pl-8 pr-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                    />
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOnlyMatched}
                      onChange={(e) => setShowOnlyMatched(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>Hanya yang cocok</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      const allMatchedSelected = candidates
                        .filter((c) => c.matchedMember)
                        .every((c) => c.selected);
                      setCandidates((prev) =>
                        prev.map((c) => ({
                          ...c,
                          selected: c.matchedMember ? !allMatchedSelected : false,
                        }))
                      );
                    }}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    Pilih Semua yang Cocok
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-extrabold text-[10.5px] uppercase sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-2.5 text-center w-9">Pilih</th>
                      <th className="py-2 px-2.5 w-14">Foto</th>
                      <th className="py-2 px-2.5">Nama di File Indeks</th>
                      <th className="py-2 px-2.5">Cocok dengan Anggota Database</th>
                      <th className="py-2 px-2.5">NIS / NIP</th>
                      <th className="py-2 px-2.5">Kelas</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {filteredCandidates.map((item, idx) => {
                      const realIdx = candidates.indexOf(item);
                      return (
                        <tr
                          key={idx}
                          className={
                            item.matchedMember
                              ? item.selected
                                ? 'bg-blue-50/35 hover:bg-blue-50/60'
                                : 'bg-white hover:bg-slate-50'
                              : 'bg-amber-50/30'
                          }
                        >
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              disabled={!item.matchedMember}
                              onChange={() =>
                                setCandidates((prev) =>
                                  prev.map((c, i) =>
                                    i === realIdx ? { ...c, selected: !c.selected } : c
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer"
                            />
                          </td>
                          <td className="py-1.5 px-2.5">
                            <div className="w-9 h-11 rounded bg-slate-200 border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                              <img
                                src={item.formattedFotoUrl}
                                alt={item.inputNama}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            </div>
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-800">
                            {item.inputNama}
                          </td>
                          <td className="py-2 px-2.5">
                            {item.matchedMember ? (
                              <div className="font-extrabold text-blue-950">
                                {item.matchedMember.nama}
                              </div>
                            ) : (
                              <select
                                value=""
                                onChange={(e) => {
                                  const found = anggotaList.find((a) => a.id === e.target.value);
                                  if (found) {
                                    setCandidates((prev) =>
                                      prev.map((c, i) =>
                                        i === realIdx
                                          ? { ...c, matchedMember: found, selected: true }
                                          : c
                                      )
                                    );
                                  }
                                }}
                                className="px-2 py-1 bg-white border border-amber-300 rounded text-[10.5px] text-slate-700 max-w-[220px]"
                              >
                                <option value="">-- Pilih Manual Nama Siswa --</option>
                                {anggotaList.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.nama} ({a.kelas || a.jenisAnggota})
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-slate-600">
                            {item.matchedMember?.nisNip || item.inputNis}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-700">
                            {item.matchedMember?.kelas || item.inputKelas}
                          </td>
                          <td className="py-2 px-2.5">
                            {item.matchedMember ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                Cocok
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                Pilih Manual
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-600">
            {candidates.length > 0 ? (
              <span>
                Siap memasukkan foto untuk{' '}
                <strong className="text-blue-900">{selectedCount}</strong> anggota yang cocok sesuai namanya.
              </span>
            ) : (
              <span>
                Mendukung link foto Google Drive (otomatis dikonversi agar tampil di Kartu OSIS, KTA &amp; Kartu ID).
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>

            <button
              type="button"
              onClick={handleApplyMatchedPhotos}
              disabled={selectedCount === 0}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-extrabold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Simpan &amp; Masukkan {selectedCount} Foto Sesuai Nama</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
