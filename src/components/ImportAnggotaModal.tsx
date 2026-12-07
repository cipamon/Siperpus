import React, { useState } from 'react';
import {
  X,
  UploadCloud,
  Users,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  Sparkles,
  Check,
} from 'lucide-react';
import {
  exportToExcel,
  exportToCSV,
  parseUploadedFile,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
  findMemberColumnIndexes,
  normalizeJenisAnggota,
  normalizeStatusAnggota,
  normalizeJenisKelamin,
} from '../utils/exportImport';
import { db, getStudentExpiryByKelas, normalizeDateInput } from '../services/db';
import { voiceNotifier } from '../utils/voiceNotifier';

interface ImportAnggotaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportAnggotaModal: React.FC<ImportAnggotaModalProps> = ({ isOpen, onClose, onSuccess }) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'preset' | 'file' | 'template'>('preset');
  const [autoCreateAccounts, setAutoCreateAccounts] = useState(true);

  // PRESET DATA
  const presetMembers = [
    { nama: 'Achmad Fauzi Maulana', nisNip: '12401', nisn: '0081240101', jenisAnggota: 'Siswa', kelas: 'X-A', rombel: '1', jenisKelamin: 'L', noHp: '08123456701', tempatLahir: 'Kudus', tanggalLahir: '2008-05-12', alamat: 'Jl. Pemuda No. 10, Kudus' },
    { nama: 'Amanda Putri Lestari', nisNip: '12402', nisn: '0081240102', jenisAnggota: 'Siswa', kelas: 'X-A', rombel: '1', jenisKelamin: 'P', noHp: '08123456702', tempatLahir: 'Kudus', tanggalLahir: '2008-07-24', alamat: 'Jl. Menara No. 5, Kudus' },
    { nama: 'Bagas Aditya Pratama', nisNip: '12403', nisn: '0081240103', jenisAnggota: 'Siswa', kelas: 'X-B', rombel: '2', jenisKelamin: 'L', noHp: '08123456703', tempatLahir: 'Semarang', tanggalLahir: '2008-03-18', alamat: 'Perum Kudus Asri B-12' },
    { nama: 'Cantika Dewi Maharani', nisNip: '12404', nisn: '0081240104', jenisAnggota: 'Siswa', kelas: 'X-B', rombel: '2', jenisKelamin: 'P', noHp: '08123456704', tempatLahir: 'Pati', tanggalLahir: '2008-09-02', alamat: 'Jl. Sunan Kudus No. 22' },
    { nama: 'Dinda Ayu Permatasari', nisNip: '12405', nisn: '0071240105', jenisAnggota: 'Siswa', kelas: 'XI MIPA 1', rombel: '1', jenisKelamin: 'P', noHp: '08123456705', tempatLahir: 'Kudus', tanggalLahir: '2007-11-15', alamat: 'Jl. Veteran No. 18, Kudus' },
    { nama: 'Drs. H. Mulyono, M.Si.', nisNip: '19700315 199512 1 002', nisn: '', jenisAnggota: 'Guru', kelas: '-', rombel: '-', jenisKelamin: 'L', noHp: '081399887766', tempatLahir: 'Kudus', tanggalLahir: '1970-03-15', alamat: 'Perum Kudus Permai A-01' },
    { nama: 'Siti Rahmawati, S.Pd.', nisNip: '19820718 200801 2 015', nisn: '', jenisAnggota: 'Guru', kelas: '-', rombel: '-', jenisKelamin: 'P', noHp: '081399887755', tempatLahir: 'Jepara', tanggalLahir: '1982-07-18', alamat: 'Jl. Kudus-Jepara KM 4' },
    { nama: 'Joko Widodo, A.Ma.', nisNip: '19850410 201001 1 009', nisn: '', jenisAnggota: 'Tenaga Kependidikan', kelas: '-', rombel: '-', jenisKelamin: 'L', noHp: '081399887744', tempatLahir: 'Kudus', tanggalLahir: '1985-04-10', alamat: 'Jl. Agil Kusumadya Kudus' },
  ];

  const [selectedPresetIndices, setSelectedPresetIndices] = useState<number[]>(presetMembers.map((_, i) => i));

  // FILE UPLOAD STATE
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [selectedFileRowIndices, setSelectedFileRowIndices] = useState<number[]>([]);
  const [parsingError, setParsingError] = useState('');
  const [uploadedHasBiodataCols, setUploadedHasBiodataCols] = useState(true);

  const handleTogglePreset = (idx: number) => {
    setSelectedPresetIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllPreset = () => {
    if (selectedPresetIndices.length === presetMembers.length) {
      setSelectedPresetIndices([]);
    } else {
      setSelectedPresetIndices(presetMembers.map((_, i) => i));
    }
  };

  const handleExecutePresetImport = () => {
    const toImport = presetMembers
      .filter((_, idx) => selectedPresetIndices.includes(idx))
      .map((m) => ({
        nomorAnggota: '',
        nisNip: m.nisNip,
        nisn: m.nisn || '',
        nama: m.nama,
        jenisAnggota: m.jenisAnggota as any,
        kelas: m.kelas,
        rombel: m.rombel,
        jenisKelamin: m.jenisKelamin as any,
        tempatLahir: m.tempatLahir || 'Kudus',
        tanggalLahir: m.tanggalLahir || '2008-05-15',
        alamat: m.alamat || 'Kudus, Jawa Tengah',
        noHp: m.noHp,
        email: `${m.nama.toLowerCase().replace(/[^a-z]/g, '')}@sman1kudus.sch.id`,
        foto: '',
        tanggalDaftar: new Date().toISOString().split('T')[0],
        masaBerlaku: getStudentExpiryByKelas(m.kelas, m.jenisAnggota, m.rombel),
        status: 'AKTIF' as any,
        keterangan: 'Impor Data Kolektif SMASA',
      }));

    const res = db.importMembers(toImport, { createAccounts: autoCreateAccounts });
    const accMsg = autoCreateAccounts ? ` dan ${res.accountsCreated} akun pengguna login aktif dibuat.` : '.';
    onSuccess(`Import Berhasil! ${res.success} anggota (${res.skipped} dilewati duplikat)${accMsg}`);
    onClose();
  };

  // Upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setParsingError('');

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0 && parsed.headers.length === 0) throw new Error('File kosong.');

      const colsMap = findMemberColumnIndexes(parsed.headers);
      const {
        nomorAnggotaCol,
        nisCol,
        nisnCol,
        namaCol: nameCol,
        jenisCol,
        kelasCol,
        noAbsenCol,
        tempatLahirCol: tempatCol,
        tanggalLahirCol: tglLahirCol,
        emailCol,
        fotoCol,
        alamatCol,
        noHpCol: hpCol,
        jkCol,
        statusCol,
        waliKelasCol,
        guruBkCol,
        tanggalDaftarCol,
        masaBerlakuCol,
        tahunAjaranCol,
        hasAnyBiodataCol,
      } = colsMap;
      setUploadedHasBiodataCols(hasAnyBiodataCol);

      const getVal = (cols: any[], colIdx: number) =>
        colIdx !== -1 && cols[colIdx] !== undefined && cols[colIdx] !== null
          ? String(cols[colIdx]).trim()
          : '';

      const mapped = parsed.rows
        .map((cols, idx) => {
          if (!cols || cols.every((c) => !c || !String(c).trim())) return null;

          // Detect photo URL in any column if fotoCol wasn't matched
          let rawFoto = getVal(cols, fotoCol);
          let detectedFotoIdx = fotoCol;
          if (!rawFoto && fotoCol === -1) {
            const urlIdx = cols.findIndex((c) => {
              const v = String(c || '').trim();
              return /^https?:\/\//i.test(v) || v.includes('drive.google.com') || v.startsWith('data:image/');
            });
            if (urlIdx !== -1) {
              detectedFotoIdx = urlIdx;
              rawFoto = String(cols[urlIdx]).trim();
            }
          }

          const nomorAnggota = getVal(cols, nomorAnggotaCol);
          let nama = getVal(cols, nameCol);
          let nisNip = getVal(cols, nisCol);
          const nisn = getVal(cols, nisnCol);
          let kelas = getVal(cols, kelasCol);
          const noAbsen = getVal(cols, noAbsenCol);
          const tempatLahir = getVal(cols, tempatCol);
          const rawTglLahir = getVal(cols, tglLahirCol);
          const tanggalLahir = rawTglLahir ? normalizeDateInput(rawTglLahir) : '';
          const alamat = getVal(cols, alamatCol);
          const email = getVal(cols, emailCol);
          const waliKelas = getVal(cols, waliKelasCol);
          const guruBk = getVal(cols, guruBkCol);
          const rawTglDaftar = getVal(cols, tanggalDaftarCol);
          const tanggalDaftar = rawTglDaftar ? normalizeDateInput(rawTglDaftar) : '';
          const rawMasaBerlaku = getVal(cols, masaBerlakuCol);
          const masaBerlaku = rawMasaBerlaku ? normalizeDateInput(rawMasaBerlaku) : '';
          const tahunAjaran = getVal(cols, tahunAjaranCol);

          // Fallback positional or smart column detection only when headers were not recognized
          if (!nama && nameCol === -1) {
            if (!hasAnyBiodataCol && fotoCol === -1 && cols.length >= 2 && !/^https?:\/\//i.test(cols[1] || '')) {
              nama = String(cols[0] || '').trim();
              nisNip = nisNip || String(cols[1] || '').trim();
              kelas = kelas || String(cols[3] || '').trim();
            } else {
              for (let c = 0; c < cols.length; c++) {
                if (c === detectedFotoIdx) continue;
                const val = String(cols[c] || '').trim();
                if (!val || /^\d{1,3}$/.test(val)) continue;
                if (/^(X|XI|XII)\b/i.test(val) && val.length <= 10) {
                  if (!kelas) kelas = val;
                  continue;
                }
                if (/^\d{4,18}$/.test(val)) {
                  if (!nisNip) nisNip = val;
                  continue;
                }
                if (/[A-Za-z]{3,}/.test(val) && !/^https?:\/\//i.test(val)) {
                  nama = val;
                  break;
                }
              }
            }
          }

          const rawJenis =
            jenisCol !== -1
              ? getVal(cols, jenisCol)
              : !hasAnyBiodataCol && cols[2] && ['Siswa', 'Guru', 'Tenaga Kependidikan', 'Umum'].includes(String(cols[2]).trim())
              ? String(cols[2]).trim()
              : 'Siswa';
          const jenis = normalizeJenisAnggota(rawJenis);

          const rawJk =
            jkCol !== -1
              ? getVal(cols, jkCol)
              : !hasAnyBiodataCol && cols[4] && ['L', 'P', 'Laki-laki', 'Perempuan'].includes(String(cols[4]).trim())
              ? String(cols[4]).trim()
              : 'L';
          const jk = normalizeJenisKelamin(rawJk);

          const noHp =
            hpCol !== -1
              ? getVal(cols, hpCol)
              : !hasAnyBiodataCol && cols[5] && !/^https?:\/\//i.test(cols[5])
              ? String(cols[5]).trim()
              : '';

          const rawStatus =
            statusCol !== -1
              ? getVal(cols, statusCol)
              : !hasAnyBiodataCol && cols[6] && ['AKTIF', 'NONAKTIF', 'BLOKIR'].includes(String(cols[6]).trim().toUpperCase())
              ? String(cols[6]).trim().toUpperCase()
              : 'AKTIF';
          const status = normalizeStatusAnggota(rawStatus);

          const isValid = Boolean((nama && nama.trim().length > 0) || (nisNip && nisNip.trim().length > 0));
          return {
            rowNum: idx + 2,
            nomorAnggota,
            nama,
            nisNip,
            nisn,
            jenis,
            kelas: kelas || '-',
            noAbsen,
            jk,
            tempatLahir,
            tanggalLahir,
            alamat,
            noHp,
            email,
            status,
            foto: rawFoto,
            waliKelas,
            guruBk,
            tanggalDaftar,
            masaBerlaku,
            tahunAjaran,
            isValid,
          };
        })
        .filter(Boolean) as any[];

      setParsedRows(mapped);
      const valids = mapped.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
      setSelectedFileRowIndices(valids);
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses file anggota.');
      setParsedRows([]);
    }
  };

  const handleToggleFileRow = (idx: number) => {
    setSelectedFileRowIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllFile = () => {
    const valids = parsedRows.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
    if (selectedFileRowIndices.length === valids.length) {
      setSelectedFileRowIndices([]);
    } else {
      setSelectedFileRowIndices(valids);
    }
  };

  const handleExecuteFileImport = () => {
    const selectedRows = parsedRows.filter((r, idx) => selectedFileRowIndices.includes(idx) && r.isValid);
    if (selectedRows.length === 0) {
      setParsingError('Pilih minimal satu baris anggota yang valid.');
      return;
    }

    // If the file is primarily a photo index (every selected row has a photo URL), run smart name/NIS photo matching first
    const rowsWithPhoto = selectedRows.filter((r) => r.foto && String(r.foto).trim().length > 0);
    let photoMatchedCount = 0;
    if (rowsWithPhoto.length > 0) {
      const photoRes = db.batchUpdateMemberPhotosByNameAndNis(
        rowsWithPhoto.map((r) => ({
          nama: r.nama,
          nisNip: r.nisNip,
          kelas: r.kelas !== '-' ? r.kelas : undefined,
          foto: r.foto,
        }))
      );
      photoMatchedCount = photoRes.matchedCount;
    }

    // Only treat as a photo-index-only file when there are NO biodata columns in the uploaded sheet
    const isPhotoIndexOnly =
      !uploadedHasBiodataCols &&
      rowsWithPhoto.length === selectedRows.length &&
      selectedRows.every((r) => !r.nisNip || photoMatchedCount > 0);

    if (isPhotoIndexOnly && photoMatchedCount > 0) {
      onSuccess(
        `Berhasil! ${photoMatchedCount} foto siswa/anggota telah dimasukkan sesuai namanya ke Kartu Anggota & Database.`
      );
      onClose();
      return;
    }

    const toImport = selectedRows.map((r) => ({
      nomorAnggota: r.nomorAnggota || '',
      nisNip: r.nisNip,
      nisn: r.nisn || '',
      nama: r.nama,
      jenisAnggota: r.jenis,
      kelas: r.kelas && r.kelas !== '-' ? r.kelas : r.jenis === 'Siswa' ? 'X-A' : '-',
      noAbsen: r.noAbsen || '',
      rombel: '1',
      jenisKelamin: r.jk,
      tempatLahir: r.tempatLahir || 'Kudus',
      tanggalLahir: r.tanggalLahir || '2008-01-01',
      alamat: r.alamat || 'Kudus, Jawa Tengah',
      noHp: r.noHp,
      email: r.email || '',
      foto: r.foto || '',
      waliKelas: r.waliKelas || '',
      guruBk: r.guruBk || '',
      tanggalDaftar: r.tanggalDaftar || new Date().toISOString().split('T')[0],
      masaBerlaku:
        r.masaBerlaku ||
        getStudentExpiryByKelas(r.kelas === '-' ? 'X-A' : r.kelas, r.jenis, '1'),
      tahunAjaran: r.tahunAjaran || '',
      status: r.status,
      keterangan: 'Import file ' + uploadedFileName,
    }));

    const res = db.importMembers(toImport, { createAccounts: autoCreateAccounts });
    const accMsg = autoCreateAccounts && res.accountsCreated > 0 ? ` (${res.accountsCreated} akun login dibuat)` : '';
    const fotoMsg = photoMatchedCount > 0 ? `, serta ${photoMatchedCount} foto anggota berhasil dipasangkan sesuai namanya` : '';
    onSuccess(
      `Import Berhasil! ${res.success} anggota baru ditambahkan, ${res.updated} anggota diperbarui${fotoMsg}${accMsg}.`
    );
    onClose();
  };

  // Templates
  const handleDownloadTemplateExcel = () => {
    downloadMemberTemplateExcel();
    voiceNotifier.notify({
      type: 'success',
      title: 'Template Excel Diunduh',
      message: 'Format template Excel biodata anggota SMASA (NISN, Alamat, TTL, No HP, Email) berhasil diunduh.',
    });
  };

  const handleDownloadTemplateCSV = () => {
    downloadMemberTemplateCSV();
    voiceNotifier.notify({
      type: 'success',
      title: 'Template CSV Diunduh',
      message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-xl">
              <Users className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">Menu Impor Data Anggota Pemustaka</h3>
              <p className="text-[11px] text-blue-200">
                Pendaftaran Massal Siswa, Guru & Tenaga Kependidikan SMASA Kudus
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-200 bg-slate-50 text-xs">
          <button
            onClick={() => setActiveTab('preset')}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'preset'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>1. Paket Pendaftaran Siswa & Guru SMASA</span>
          </button>

          <button
            onClick={() => setActiveTab('file')}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'file'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-blue-600" />
            <span>2. Unggah File (Excel .xlsx / CSV)</span>
          </button>

          <button
            onClick={() => setActiveTab('template')}
            className={`pb-3 px-3 font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'template'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>3. Unduh Template</span>
          </button>
        </div>

        {/* Account Creation Option Banner (Applies to all imports) */}
        <div className="mx-6 mt-4 p-3 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl flex items-center justify-between gap-3 text-xs shadow-2xs">
          <label className="flex items-start sm:items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoCreateAccounts}
              onChange={(e) => setAutoCreateAccounts(e.target.checked)}
              className="w-4 h-4 mt-0.5 sm:mt-0 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-900">
                  Sekaligus Buat Akun Pengguna / User Login Otomatis
                </span>
                <span className="px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-extrabold tracking-wide uppercase">
                  Fitur Aktif
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Username = <strong>NIS/NIP</strong>, Password awal = <strong>NIS/NIP</strong>. Siswa & guru langsung memiliki akun login ke Portal Perpustakaan Mandiri.
              </p>
            </div>
          </label>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 text-xs">
          {activeTab === 'preset' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-blue-900 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>Pendaftaran Cepat Anggota:</strong> Pilih data siswa baru dan guru SMASA berikut untuk langsung dimasukkan ke database anggota dan siap dicetak kartu anggotanya (KTA).
                </div>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="font-extrabold text-slate-900 text-xs">
                  Daftar Anggota Siap Diimpor ({presetMembers.length} Orang)
                </span>
                <button
                  onClick={handleSelectAllPreset}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700"
                >
                  {selectedPresetIndices.length === presetMembers.length ? 'Batal Pilih Semua' : 'Pilih Semua'}
                </button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {presetMembers.map((m, idx) => {
                  const isChecked = selectedPresetIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      onClick={() => handleTogglePreset(idx)}
                      className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                        isChecked
                          ? 'bg-white border-blue-300 shadow-xs ring-1 ring-blue-400/30'
                          : 'bg-white/60 border-slate-200 opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                        />
                        <div>
                          <div className="font-bold text-slate-900">{m.nama}</div>
                          <div className="text-[11px] text-slate-500 flex gap-2 mt-0.5">
                            <span>NIS/NIP: <strong className="font-mono text-slate-700">{m.nisNip}</strong></span>
                            <span>• Kategori: <strong className="text-blue-700">{m.jenisAnggota}</strong></span>
                            {m.kelas !== '-' && <span>• Kelas: <strong>{m.kelas}</strong></span>}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        AKTIF
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                    {uploadedFileName ? uploadedFileName : 'Pilih atau Tarik File Excel (.xlsx) / CSV ke sini'}
                  </h4>
                  <p className="text-slate-500 text-[11px] mt-1 max-w-2xl">
                    Format 20 Kolom: Nomor Anggota, NIS, NISN, Nama, Jenis Anggota, Kelas, No Absen, Tempat Lahir, Tanggal Lahir, Email, Foto, ALAMAT, NO_HP, JENIS_KELAMIN, Status, Wali Kelas, Guru BK, Tanggal Daftar, Masa Berlaku, Tahun Ajaran
                  </p>
                </div>
              </div>

              {/* Quick Template Download Bar */}
              <div className="p-3 bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-200/80 rounded-xl flex items-center justify-between gap-3 flex-wrap shadow-2xs">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-slate-700 font-bold text-[11px]">
                    Belum punya file? Unduh format template resmi (NISN, Alamat, TTL, No HP, Email):
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/api/templates/download?type=member_excel&format=xlsx"
                    download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDownloadTemplateExcel()}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Template Excel (.xlsx)</span>
                  </a>
                  <a
                    href="/api/templates/download?type=member_csv&format=csv"
                    download="Template_Biodata_Massal_Anggota_SMASA.csv"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleDownloadTemplateCSV()}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Template CSV (.csv)</span>
                  </a>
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
                      Pratinjau {parsedRows.length} Calon Anggota ({selectedFileRowIndices.length} terpilih)
                    </span>
                    <button
                      onClick={handleSelectAllFile}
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
                          <th className="py-1.5 px-2">No. Anggota & Nama</th>
                          <th className="py-1.5 px-2">NIS / NISN</th>
                          <th className="py-1.5 px-2">Kategori, Kelas & Absen</th>
                          <th className="py-1.5 px-2">TTL & Alamat</th>
                          <th className="py-1.5 px-2">Kontak (HP & Email)</th>
                          <th className="py-1.5 px-2">Wali Kelas, BK & TA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {parsedRows.map((r, idx) => {
                          const isChecked = selectedFileRowIndices.includes(idx);
                          return (
                            <tr key={idx} className={isChecked ? 'bg-blue-50/40' : 'bg-white'}>
                              <td className="py-1.5 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={!r.isValid}
                                  onChange={() => handleToggleFileRow(idx)}
                                  className="w-3.5 h-3.5 rounded text-blue-600"
                                />
                              </td>
                              <td className="py-1.5 px-2 font-bold text-slate-900">
                                {r.nomorAnggota && (
                                  <div className="font-mono text-[10px] text-blue-700">{r.nomorAnggota}</div>
                                )}
                                <div>{r.nama}</div>
                                <div className="text-[10px] text-slate-500 font-normal">
                                  JK: {r.jk} • {r.status}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 font-mono text-[10px]">
                                <div className="text-slate-800">NIS: {r.nisNip || '-'}</div>
                                {r.nisn && <div className="text-indigo-700 font-bold">NISN: {r.nisn}</div>}
                              </td>
                              <td className="py-1.5 px-2 text-slate-600">
                                <div>{r.jenis}</div>
                                <div className="text-[10px] text-slate-500">
                                  {r.kelas}{r.noAbsen ? ` • Absen ${r.noAbsen}` : ''}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-slate-700 max-w-[150px]">
                                <div className="truncate">{r.tempatLahir || '-'}{r.tanggalLahir ? `, ${r.tanggalLahir}` : ''}</div>
                                <div className="text-[10px] text-slate-500 truncate" title={r.alamat}>{r.alamat || '-'}</div>
                              </td>
                              <td className="py-1.5 px-2 text-slate-700">
                                <div className="font-mono">{r.noHp || '-'}</div>
                                {r.email && <div className="text-[10px] text-blue-600 truncate max-w-[120px]">{r.email}</div>}
                              </td>
                              <td className="py-1.5 px-2 text-slate-700 text-[10px]">
                                {r.waliKelas && <div className="truncate max-w-[120px]">Wali: {r.waliKelas}</div>}
                                {r.guruBk && <div className="truncate max-w-[120px] text-slate-500">BK: {r.guruBk}</div>}
                                {(r.tahunAjaran || r.masaBerlaku) && (
                                  <div className="text-emerald-700 font-mono">
                                    {r.tahunAjaran ? `TA ${r.tahunAjaran}` : ''}{r.tahunAjaran && r.masaBerlaku ? ' • ' : ''}{r.masaBerlaku || ''}
                                  </div>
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
          )}

          {activeTab === 'template' && (
            <div className="space-y-4 max-w-xl mx-auto py-2">
              <div className="text-center">
                <FileSpreadsheet className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
                <h4 className="font-extrabold text-base text-slate-900">Template Impor Anggota Resmi</h4>
                <p className="text-slate-600 text-xs mt-1">
                  Unduh template ini untuk mengisi daftar siswa atau guru dari aplikasi dapodik atau tata usaha sekolah.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <a
                  href="/api/templates/download?type=member_excel&format=xlsx"
                  download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleDownloadTemplateExcel()}
                  className="p-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs no-underline cursor-pointer"
                >
                  <div className="p-2.5 bg-emerald-600 text-white rounded-xl">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-emerald-950 text-xs">Unduh Template Excel (.xlsx)</div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">Format tabel Microsoft Excel</div>
                  </div>
                </a>

                <a
                  href="/api/templates/download?type=member_csv&format=csv"
                  download="Template_Biodata_Massal_Anggota_SMASA.csv"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleDownloadTemplateCSV()}
                  className="p-4 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-xl text-left transition-all flex items-center gap-3 shadow-xs no-underline cursor-pointer"
                >
                  <div className="p-2.5 bg-blue-600 text-white rounded-xl">
                    <Download className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-bold text-blue-950 text-xs">Unduh Template CSV (.csv)</div>
                    <div className="text-[11px] text-blue-700 mt-0.5">Format CSV UTF-8</div>
                  </div>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            {activeTab === 'preset' && (
              <span>Terpilih: <strong className="text-slate-800">{selectedPresetIndices.length}</strong> anggota</span>
            )}
            {activeTab === 'file' && (
              <span>Terpilih: <strong className="text-slate-800">{selectedFileRowIndices.length}</strong> baris valid</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold"
            >
              Tutup
            </button>

            {activeTab === 'preset' && (
              <button
                onClick={handleExecutePresetImport}
                disabled={selectedPresetIndices.length === 0}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Impor {selectedPresetIndices.length} Anggota</span>
              </button>
            )}

            {activeTab === 'file' && (
              <button
                onClick={handleExecuteFileImport}
                disabled={selectedFileRowIndices.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Impor {selectedFileRowIndices.length} Baris Valid</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
