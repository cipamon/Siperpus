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
import { exportToExcel, exportToCSV, parseUploadedFile } from '../utils/exportImport';
import { db } from '../services/db';
import { User, UserRole } from '../types';

interface ImportUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ImportUserModal: React.FC<ImportUserModalProps> = ({ isOpen, onClose, onSuccess }) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'file' | 'preset' | 'template'>('file');

  // PRESET DATA
  const presetUsers: Array<Omit<User, 'id' | 'createdAt'>> = [
    {
      username: 'pustakawan2',
      password: 'password123',
      nama: 'Ahmad Dahlan, S.Hum.',
      role: 'PETUGAS',
      email: 'ahmad.dahlan@sman1kudus.sch.id',
      status: 'AKTIF',
    },
    {
      username: 'guru_biologi',
      password: 'password123',
      nama: 'Sri Wahyuni, M.Pd.',
      role: 'GURU',
      email: 'sri.wahyuni@guru.sman1kudus.sch.id',
      nisNip: '19800412 200501 2 008',
      kelas: 'Guru Biologi',
      status: 'AKTIF',
    },
    {
      username: 'tendik_lab',
      password: 'password123',
      nama: 'Bambang Sutejo, A.Md.',
      role: 'TENDIK',
      email: 'bambang.sutejo@tendik.sman1kudus.sch.id',
      nisNip: '19870914 201201 1 003',
      kelas: 'Laboran Komputer',
      status: 'AKTIF',
    },
    {
      username: 'siswa_osis',
      password: 'password123',
      nama: 'Zahra Amelia Putri',
      role: 'SISWA',
      email: 'zahra.amelia@siswa.sman1kudus.sch.id',
      nisNip: '12410',
      kelas: 'XI MIPA 2',
      status: 'AKTIF',
    },
    {
      username: 'peneliti_tamu',
      password: 'password123',
      nama: 'Dr. Hendra Gunawan',
      role: 'TAMU',
      email: 'hendra.gunawan@riset.ac.id',
      nisNip: 'TMU-002',
      kelas: 'Peneliti Universitas Diponegoro',
      status: 'AKTIF',
    },
  ];

  const [selectedPresetIndices, setSelectedPresetIndices] = useState<number[]>(
    presetUsers.map((_, i) => i)
  );

  // FILE UPLOAD STATE
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [selectedFileRowIndices, setSelectedFileRowIndices] = useState<number[]>([]);
  const [parsingError, setParsingError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const handleTogglePreset = (idx: number) => {
    setSelectedPresetIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllPreset = () => {
    if (selectedPresetIndices.length === presetUsers.length) {
      setSelectedPresetIndices([]);
    } else {
      setSelectedPresetIndices(presetUsers.map((_, i) => i));
    }
  };

  // HANDLE FILE UPLOAD
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingError('');
    setUploadedFileName(file.name);
    setIsProcessing(true);

    try {
      const { headers, rows } = await parseUploadedFile(file);

      // Find column indices
      const findIdx = (keywords: string[]) =>
        headers.findIndex((h) =>
          keywords.some((k) => h.toLowerCase().includes(k.toLowerCase()))
        );

      const usernameIdx = findIdx(['username', 'user', 'id_user', 'id pengguna']);
      const namaIdx = findIdx(['nama', 'name', 'nama lengkap', 'nama user']);
      const roleIdx = findIdx(['role', 'peran', 'hak akses', 'jenis']);
      const passIdx = findIdx(['password', 'kata sandi', 'pass']);
      const emailIdx = findIdx(['email', 'surel', 'pos-el']);
      const nisNipIdx = findIdx(['nis', 'nip', 'nomor induk', 'nis/nip']);
      const nisnIdx = findIdx(['nisn', 'no nisn']);
      const kelasIdx = findIdx(['kelas', 'unit', 'jabatan', 'departemen']);
      const statusIdx = findIdx(['status', 'keaktifan']);

      if (usernameIdx === -1 && namaIdx === -1 && nisNipIdx === -1) {
        throw new Error(
          'File harus memiliki minimal salah satu kolom: "NIS/NIP", "Username", atau "Nama". Silakan gunakan template yang disediakan.'
        );
      }

      const existingUsers = db.getState().users;

      const structured = rows
        .map((row, index) => {
          const rawUsername = usernameIdx !== -1 ? row[usernameIdx] : '';
          const rawNama = namaIdx !== -1 ? row[namaIdx] : '';
          const rawRole = (roleIdx !== -1 ? row[roleIdx] : 'SISWA').toUpperCase();
          const rawPass = passIdx !== -1 ? row[passIdx] : '';
          const rawEmail = emailIdx !== -1 ? row[emailIdx] : '';
          const rawNisNip = nisNipIdx !== -1 ? row[nisNipIdx] : '';
          const rawNisn = nisnIdx !== -1 ? row[nisnIdx] : '';
          const rawKelas = kelasIdx !== -1 ? row[kelasIdx] : '';
          const rawStatus = (statusIdx !== -1 ? row[statusIdx] : 'AKTIF').toUpperCase();

          if (!rawNama && !rawUsername && !rawNisNip) return null;

          let role: UserRole = 'SISWA';
          if (rawRole.includes('ADMIN')) role = 'ADMIN';
          else if (rawRole.includes('PIMPINAN') || rawRole.includes('KEPALA')) role = 'PIMPINAN';
          else if (rawRole.includes('GURU')) role = 'GURU';
          else if (rawRole.includes('TENDIK') || rawRole.includes('KARYAWAN') || rawRole.includes('TU')) role = 'TENDIK';
          else if (rawRole.includes('SISWA')) role = 'SISWA';
          else if (rawRole.includes('TAMU') || rawRole.includes('UMUM')) role = 'TAMU';

          let username = rawUsername;
          let password = rawPass;

          // Apply credential rules
          if (role === 'GURU' || role === 'TENDIK') {
            const cleanNip = rawNisNip.replace(/\s+/g, '').trim();
            if (!username) username = cleanNip || rawNama.toLowerCase().replace(/\s+/g, '_');
            if (!password) password = cleanNip || `${username}123`;
          } else if (role === 'SISWA') {
            const cleanNis = rawNisNip.trim();
            const cleanNisn = rawNisn.trim();
            if (!username) username = cleanNis || rawNama.toLowerCase().replace(/\s+/g, '_');
            if (!password) password = cleanNisn || cleanNis || `${username}123`;
          } else {
            // TAMU / ADMIN
            if (!username) username = rawNama.toLowerCase().replace(/\s+/g, '_') || 'tamu';
            if (!password) password = 'password123';
          }

          const isDuplicate = existingUsers.some(
            (u) => u.username.toLowerCase() === username.toLowerCase()
          );

          return {
            rowNum: index + 1,
            username,
            nama: rawNama || username,
            password,
            role,
            email: rawEmail || '',
            nisNip: rawNisNip || '',
            nisn: rawNisn || '',
            kelas: rawKelas || '',
            status: rawStatus.includes('NON') ? 'NONAKTIF' : 'AKTIF',
            isDuplicate,
          };
        })
        .filter(Boolean);

      if (structured.length === 0) {
        throw new Error('Tidak ada baris data pengguna yang valid di dalam file.');
      }

      setParsedRows(structured);
      // Select non-duplicates by default
      setSelectedFileRowIndices(
        structured.map((r, i) => (!r?.isDuplicate ? i : -1)).filter((i) => i !== -1)
      );
    } catch (err: any) {
      setParsingError(err.message || 'Gagal memproses file. Pastikan format file sesuai.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleFileRow = (idx: number) => {
    setSelectedFileRowIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSelectAllFile = () => {
    if (selectedFileRowIndices.length === parsedRows.length) {
      setSelectedFileRowIndices([]);
    } else {
      setSelectedFileRowIndices(parsedRows.map((_, i) => i));
    }
  };

  // EXECUTE IMPORT
  const handleExecuteImport = () => {
    try {
      let itemsToImport: Array<Omit<User, 'id' | 'createdAt'>> = [];

      if (activeTab === 'preset') {
        itemsToImport = selectedPresetIndices.map((i) => presetUsers[i]);
      } else if (activeTab === 'file') {
        itemsToImport = selectedFileRowIndices.map((i) => {
          const row = parsedRows[i];
          return {
            username: row.username,
            password: row.password,
            nama: row.nama,
            role: row.role,
            email: row.email,
            nisNip: row.nisNip,
            kelas: row.kelas,
            status: row.status,
          };
        });
      }

      if (itemsToImport.length === 0) {
        setParsingError('Pilih minimal satu akun pengguna untuk diimpor.');
        return;
      }

      const res = db.importUsersBatch(itemsToImport);
      onSuccess(`Berhasil mengimpor ${res.success} akun pengguna (${res.skipped} dilewati/duplikat).`);
      onClose();
    } catch (err: any) {
      setParsingError(err.message || 'Gagal mengimpor data.');
    }
  };

  // DOWNLOAD TEMPLATES
  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    const headers = [
      'Username',
      'Password',
      'Nama Lengkap',
      'Role (ADMIN/PETUGAS/PIMPINAN/GURU/TENDIK/SISWA/TAMU)',
      'Email',
      'NIS/NIP',
      'Kelas/Unit',
      'Status (AKTIF/NONAKTIF)',
    ];

    const sampleData = [
      [
        'budi_guru',
        'guru123',
        'Budi Santoso, S.Pd.',
        'GURU',
        'budi.santoso@guru.sman1kudus.sch.id',
        '19750312 200112 1 002',
        'Guru Fisika',
        'AKTIF',
      ],
      [
        'siti_tendik',
        'tendik123',
        'Siti Rohmah, A.Md.',
        'TENDIK',
        'siti.rohmah@tendik.sman1kudus.sch.id',
        '19820415 200801 2 007',
        'Tata Usaha',
        'AKTIF',
      ],
      [
        'anisa_siswa',
        'siswa123',
        'Anisa Rahmawati',
        'SISWA',
        'anisa.rahma@siswa.sman1kudus.sch.id',
        '12347',
        'XII MIPA 1',
        'AKTIF',
      ],
      [
        'tamu_alumni',
        'tamu123',
        'Rizki Perdana (Alumni)',
        'TAMU',
        'rizki.p@gmail.com',
        'TMU-003',
        'Alumni Angkatan 2020',
        'AKTIF',
      ],
    ];

    const filename = `Template_Import_Pengguna_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Pengguna', headers, data: sampleData }]);
    } else {
      exportToCSV(filename, headers, sampleData);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-xs">
              <UploadCloud className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Import Akun Pengguna Masal</h3>
              <p className="text-[11px] text-blue-300">
                Impor akun staf, guru, tendik, siswa, atau tamu dari Excel / CSV
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-2 gap-2 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('file')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer ${
              activeTab === 'file'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Unggah File Excel / CSV
          </button>
          <button
            onClick={() => setActiveTab('preset')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer ${
              activeTab === 'preset'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Paket Akun Bawaan (Preset)
          </button>
          <button
            onClick={() => setActiveTab('template')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer ${
              activeTab === 'template'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Unduh Format Template
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {parsingError && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{parsingError}</span>
            </div>
          )}

          {/* TAB 1: FILE UPLOAD */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 text-center bg-slate-50/50 hover:bg-blue-50/20 transition-all">
                <input
                  type="file"
                  id="user-file-upload"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <label htmlFor="user-file-upload" className="cursor-pointer block space-y-2">
                  <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 mx-auto flex items-center justify-center">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div className="font-bold text-slate-800 text-sm">
                    {uploadedFileName ? uploadedFileName : 'Pilih File Excel (.xlsx) atau CSV (.csv)'}
                  </div>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Klik untuk memilih file spreadsheet data akun pengguna di komputer Anda.
                  </p>
                </label>
              </div>

              {/* Preview Parsed Rows */}
              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      Pratinjau Data ({selectedFileRowIndices.length} dari {parsedRows.length} akun dipilih)
                    </span>
                    <button
                      onClick={handleSelectAllFile}
                      className="text-blue-600 hover:underline font-bold"
                    >
                      {selectedFileRowIndices.length === parsedRows.length
                        ? 'Batalkan Pilih Semua'
                        : 'Pilih Semua'}
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 text-[10px] uppercase">
                        <tr>
                          <th className="py-2 px-3 w-8">Pilih</th>
                          <th className="py-2 px-3">Username</th>
                          <th className="py-2 px-3">Nama</th>
                          <th className="py-2 px-3">Role</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedRows.map((row, idx) => {
                          const isSelected = selectedFileRowIndices.includes(idx);
                          return (
                            <tr
                              key={idx}
                              onClick={() => handleToggleFileRow(idx)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                isSelected ? 'bg-blue-50/40' : ''
                              } ${row.isDuplicate ? 'opacity-60 bg-amber-50/30' : ''}`}
                            >
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleFileRow(idx)}
                                  className="rounded text-blue-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-2 px-3 font-mono font-bold text-slate-800">
                                @{row.username}
                                {row.isDuplicate && (
                                  <span className="ml-1 text-[9px] text-amber-700 font-sans font-bold bg-amber-100 px-1 py-0.2 rounded">
                                    Duplikat
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-900">{row.nama}</td>
                              <td className="py-2 px-3 font-bold text-slate-700">{row.role}</td>
                              <td className="py-2 px-3 text-slate-500">{row.email || '-'}</td>
                              <td className="py-2 px-3">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  {row.status}
                                </span>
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

          {/* TAB 2: PRESET USERS */}
          {activeTab === 'preset' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Pilih Akun Contoh yang Ingin Ditambahkan ({selectedPresetIndices.length} dipilih)
                </span>
                <button
                  onClick={handleSelectAllPreset}
                  className="text-blue-600 hover:underline font-bold"
                >
                  {selectedPresetIndices.length === presetUsers.length
                    ? 'Batalkan Pilih Semua'
                    : 'Pilih Semua'}
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {presetUsers.map((user, idx) => {
                  const isSelected = selectedPresetIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      onClick={() => handleTogglePreset(idx)}
                      className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleTogglePreset(idx)}
                          className="rounded text-blue-600 cursor-pointer"
                        />
                        <div>
                          <div className="font-bold text-slate-900">{user.nama}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            @{user.username} • {user.email} • {user.kelas || user.nisNip}
                          </div>
                        </div>
                      </div>

                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        {user.role}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: TEMPLATE DOWNLOAD */}
          {activeTab === 'template' && (
            <div className="space-y-4 p-2 text-center">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                <Download className="w-7 h-7" />
              </div>
              <h4 className="font-bold text-sm text-slate-900">
                Unduh Format Template Spreadsheet Akun Pengguna
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Gunakan template resmi ini untuk mengisi data pengguna baru secara masal sesuai dengan format kolom yang didukung sistem (Username, Password, Nama, Role, Email, NIS/NIP, Kelas, Status).
              </p>

              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('xlsx')}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-2 cursor-pointer shadow-sm transition-all"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Unduh Format Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate('csv')}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-2 cursor-pointer shadow-sm transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Format CSV (.csv)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Tutup
          </button>

          {activeTab !== 'template' && (
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={
                (activeTab === 'preset' && selectedPresetIndices.length === 0) ||
                (activeTab === 'file' && selectedFileRowIndices.length === 0)
              }
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                Impor{' '}
                {activeTab === 'preset'
                  ? selectedPresetIndices.length
                  : selectedFileRowIndices.length}{' '}
                Akun Terpilih
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
