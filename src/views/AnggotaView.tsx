import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  CreditCard,
  Edit2,
  Trash2,
  Check,
  AlertCircle,
  ShieldAlert,
  UserCheck,
  Calendar,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  UploadCloud,
  X,
  GraduationCap,
} from 'lucide-react';
import { DatabaseState, db, getStudentExpiryByKelas, formatMasaBerlakuDisplay } from '../services/db';
import { Anggota, JenisAnggota, StatusAnggota } from '../types';
import {
  exportToExcel,
  exportToCSV,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
} from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import { ImportAnggotaModal } from '../components/ImportAnggotaModal';
import { BulkPhotoByNameModal } from '../components/BulkPhotoByNameModal';
import { BulkUpdateBiodataAnggotaModal } from '../components/BulkUpdateBiodataAnggotaModal';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { Camera, Sparkles, Eye } from 'lucide-react';
import { MemberPhoto } from '../components/MemberPhoto';
import { hasOfficialMemberPhoto, normalizeMemberPhotoUrl } from '../utils/memberPhotoHelper';

interface AnggotaViewProps {
  dbState: DatabaseState;
  onNavigateToPrintCard: (memberId: string) => void;
}

export const AnggotaView: React.FC<AnggotaViewProps> = ({ dbState, onNavigateToPrintCard }) => {
  const { anggota, kelas, settings } = dbState;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Multi-select state
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberToDelete, setMemberToDelete] = useState<Anggota | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBulkPhotoModalOpen, setIsBulkPhotoModalOpen] = useState(false);
  const [isBulkBiodataModalOpen, setIsBulkBiodataModalOpen] = useState(false);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [isTemplatePreviewOpen, setIsTemplatePreviewOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Anggota | null>(null);
  const [createAccountForMember, setCreateAccountForMember] = useState(true);

  const [formMember, setFormMember] = useState<{
    nomorAnggota: string;
    nisNip: string;
    nisn: string;
    nama: string;
    jenisAnggota: JenisAnggota;
    kelas: string;
    rombel: string;
    jenisKelamin: 'L' | 'P';
    tempatLahir: string;
    tanggalLahir: string;
    agama: string;
    alamat: string;
    noHp: string;
    email: string;
    foto: string;
    tanggalDaftar: string;
    masaBerlaku: string;
    status: StatusAnggota;
    keterangan: string;
  }>({
    nomorAnggota: '',
    nisNip: '',
    nisn: '',
    nama: '',
    jenisAnggota: 'Siswa',
    kelas: 'X-A',
    rombel: '1',
    jenisKelamin: 'L',
    tempatLahir: 'Kudus',
    tanggalLahir: '2008-01-01',
    agama: 'Islam',
    alamat: 'Kudus',
    noHp: '081234567890',
    email: '',
    foto: '',
    tanggalDaftar: new Date().toISOString().split('T')[0],
    masaBerlaku: '2029-06-30',
    status: 'AKTIF',
    keterangan: '',
  });

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  React.useEffect(() => {
    if (errorMessage) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Data Anggota',
        message: errorMessage,
      });
    }
  }, [errorMessage]);

  const filteredMembers = anggota.filter((m) => {
    const matchQuery =
      m.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.nomorAnggota.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.nisNip.includes(searchQuery);
    const matchJenis = !filterJenis || m.jenisAnggota === filterJenis;
    const matchStatus = !filterStatus || m.status === filterStatus;
    return matchQuery && matchJenis && matchStatus;
  });

  // Toggle selection
  const handleToggleSelect = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedMemberIds.length === filteredMembers.length) {
      setSelectedMemberIds([]);
    } else {
      setSelectedMemberIds(filteredMembers.map((m) => m.id));
    }
  };

  // Bulk actions
  const handleConfirmBulkDelete = () => {
    if (selectedMemberIds.length === 0) return;
    const res = db.deleteMembersBatch(selectedMemberIds);
    setSelectedMemberIds([]);
    setIsBulkDeleteModalOpen(false);
    if (res.failed > 0) {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} anggota. (${res.failed} tidak dapat dihapus karena memiliki peminjaman aktif)`);
    } else {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} anggota.`);
    }
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleBulkUpdateStatus = (status: StatusAnggota) => {
    if (selectedMemberIds.length === 0) return;
    const count = db.updateMembersStatusBatch(selectedMemberIds, status);
    setSuccessMessage(`Status ${count} anggota terpilih diubah menjadi ${status}.`);
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleConfirmPromoteAcademicYear = () => {
    const res = db.promoteAcademicYear({ blockWithActiveLoans: true });
    setIsPromoteModalOpen(false);
    setSuccessMessage(
      `Kenaikan Kelas & Kelulusan Massal Berhasil! (${res.promotedXtoXI} Siswa X→XI, ${res.promotedXItoXII} Siswa XI→XII, ${res.graduatedXII} Siswa XII→Alumni${
        res.heldBackLoans > 0 ? `, ${res.heldBackLoans} siswa XII ditahan karena masih meminjam buku` : ''
      }).`
    );
    setTimeout(() => setSuccessMessage(''), 7000);
  };

  // Export handlers
  const handleExportMembers = (type: 'xlsx' | 'csv', onlySelected: boolean) => {
    const targetList = onlySelected
      ? anggota.filter((m) => selectedMemberIds.includes(m.id))
      : filteredMembers;

    if (targetList.length === 0) {
      setErrorMessage('Tidak ada data anggota untuk diexport.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    const headers = ['Nomor Anggota', 'NIS/NIP', 'Nama Lengkap', 'Jenis Anggota', 'Kelas', 'Jenis Kelamin', 'Tanggal Lahir', 'No HP', 'Email', 'Alamat', 'Tanggal Daftar', 'Masa Berlaku', 'Status'];
    const data = targetList.map((m) => [
      m.nomorAnggota,
      m.nisNip,
      m.nama,
      m.jenisAnggota,
      m.kelas || '-',
      m.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan',
      m.tanggalLahir,
      m.noHp,
      m.email,
      m.alamat,
      m.tanggalDaftar,
      formatMasaBerlakuDisplay(m.masaBerlaku, m.kelas, m.jenisAnggota, m.rombel),
      m.status,
    ]);

    const filename = `Data_Anggota_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Anggota Perpustakaan', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleOpenAdd = () => {
    setEditingMember(null);
    const nextNum = anggota.length + 1;
    const autoNo = `AGT-${String(nextNum).padStart(6, '0')}`;
    const defaultKelas = kelas[0]?.namaKelas || 'X-A';
    setFormMember({
      nomorAnggota: autoNo,
      nisNip: '',
      nisn: '',
      nama: '',
      jenisAnggota: 'Siswa',
      kelas: defaultKelas,
      rombel: '1',
      jenisKelamin: 'L',
      tempatLahir: 'Kudus',
      tanggalLahir: '2008-05-15',
      agama: 'Islam',
      alamat: 'Kabupaten Kudus',
      noHp: '',
      email: '',
      foto: '',
      tanggalDaftar: new Date().toISOString().split('T')[0],
      masaBerlaku: getStudentExpiryByKelas(defaultKelas, 'Siswa', '1'),
      status: 'AKTIF',
      keterangan: '',
    });
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (m: Anggota) => {
    setEditingMember(m);
    setFormMember({
      nomorAnggota: m.nomorAnggota,
      nisNip: m.nisNip,
      nisn: m.nisn || '',
      nama: m.nama,
      jenisAnggota: m.jenisAnggota,
      kelas: m.kelas || '',
      rombel: m.rombel || '',
      jenisKelamin: m.jenisKelamin,
      tempatLahir: m.tempatLahir || 'Kudus',
      tanggalLahir: m.tanggalLahir,
      agama: m.agama || 'Islam',
      alamat: m.alamat,
      noHp: m.noHp,
      email: m.email,
      foto: m.foto || '',
      tanggalDaftar: m.tanggalDaftar,
      masaBerlaku: m.masaBerlaku,
      status: m.status,
      keterangan: m.keterangan || '',
    });
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formMember.nama.trim()) {
      setErrorMessage('Nama anggota tidak boleh kosong.');
      return;
    }

    const normalizedForm = {
      ...formMember,
      foto: normalizeMemberPhotoUrl(formMember.foto),
    };

    try {
      if (editingMember) {
        db.updateMember(editingMember.id, normalizedForm);
        setSuccessMessage(`Data anggota "${normalizedForm.nama}" berhasil diperbarui.`);
      } else {
        const created = db.saveMember(normalizedForm, createAccountForMember);
        const userMsg = created.userCreated ? ` dan akun pengguna (${created.userCreated.username}) dibuat` : '';
        setSuccessMessage(`Anggota "${created.nama}" berhasil ditambahkan${userMsg}.`);
      }
      setIsModalOpen(false);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan anggota.');
    }
  };

  const handleConfirmDelete = () => {
    if (!memberToDelete) return;
    try {
      db.deleteMember(memberToDelete.id);
      setSelectedMemberIds((prev) => prev.filter((id) => id !== memberToDelete.id));
      setSuccessMessage(`Anggota "${memberToDelete.nama}" berhasil dihapus.`);
      setMemberToDelete(null);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menghapus anggota.');
      setMemberToDelete(null);
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    if (format === 'xlsx') {
      downloadMemberTemplateExcel();
      voiceNotifier.notify({
        type: 'success',
        title: 'Template Excel Diunduh',
        message: 'Format template Excel biodata anggota (NISN, Alamat, TTL, No HP, Email) berhasil diunduh.',
      });
      setSuccessMessage('Template Excel Biodata Anggota berhasil diunduh.');
    } else {
      downloadMemberTemplateCSV();
      voiceNotifier.notify({
        type: 'success',
        title: 'Template CSV Diunduh',
        message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
      });
      setSuccessMessage('Template CSV Biodata Anggota berhasil diunduh.');
    }
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  return (
    <div className="space-y-5">
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Header action bar with Export & Template */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Direktori Anggota Perpustakaan SMASA</h2>
          <p className="text-xs text-slate-500">
            Total {anggota.length} anggota terdaftar (Siswa, Guru, Tendik, Tamu)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Template Download Toolbar */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs shadow-2xs">
            <span className="text-[11px] font-bold text-slate-600 px-2 flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
              <span>Template:</span>
            </span>
            <a
              href="/api/templates/download?type=member_excel&format=xlsx"
              download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplate('xlsx')}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-emerald-200/60 no-underline"
              title="Unduh Langsung File Template Excel (.xlsx) untuk Input Massal NISN, Alamat, TTL, No HP, Email"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </a>
            <a
              href="/api/templates/download?type=member_csv&format=csv"
              download="Template_Biodata_Massal_Anggota_SMASA.csv"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplate('csv')}
              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-blue-200/60 no-underline"
              title="Unduh Langsung File Template CSV (.csv) untuk Input Massal NISN, Alamat, TTL, No HP, Email"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>CSV</span>
            </a>
            <button
              type="button"
              onClick={() => setIsTemplatePreviewOpen(true)}
              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-slate-200"
              title="Lihat Pratinjau Tabel Kolom & Salin Teks Format CSV"
            >
              <Eye className="w-3 h-3 text-slate-600" />
              <span className="text-[10px]">Lihat & Salin</span>
            </button>
          </div>

          {/* Export Dropdown Toolbar */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs">
            <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
              <Download className="w-3.5 h-3.5" />
              <span>Export:</span>
            </span>
            <button
              onClick={() => handleExportMembers('xlsx', false)}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh data anggota format Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={() => handleExportMembers('csv', false)}
              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh data anggota format CSV"
            >
              <span>CSV</span>
            </button>
          </div>

          <button
            onClick={() => setIsPromoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Promosi Kenaikan Kelas Massal (X ke XI, XI ke XII, dan Kelulusan XII ke Alumni)"
          >
            <GraduationCap className="w-4 h-4 text-amber-600" />
            <span>Kenaikan Kelas Massal</span>
          </button>

          <button
            onClick={() => setIsBulkPhotoModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Masukkan Foto Siswa / Anggota Otomatis Sesuai Namanya (CSV / Excel Indeks Foto / File Foto)"
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span>Masukkan Foto Sesuai Nama</span>
          </button>

          <button
            onClick={() => setIsBulkBiodataModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Tambah & Update Massal Alamat, NISN, Tempat Lahir, Tgl Lahir, No. HP, dan Email (Excel Dapodik / Spreadsheet Grid / Paste)"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>Update Biodata Massal</span>
          </button>

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold rounded-xl shadow-xs transition-all"
            title="Impor anggota dari data Dapodik / Excel / CSV"
          >
            <UploadCloud className="w-4 h-4 text-indigo-600" />
            <span>Impor Anggota</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Anggota Baru</span>
          </button>
        </div>
      </div>

      {/* Multi-Select Floating Toolbar */}
      {selectedMemberIds.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-blue-900 bg-blue-200/80 px-2 py-0.5 rounded-full text-[11px]">
              {selectedMemberIds.length} Anggota Dipilih
            </span>
            <span className="text-slate-600 text-[11px]">Aksi massal data anggota:</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsBulkBiodataModalOpen(true)}
              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Isi atau perbarui alamat, NISN, tempat/tgl lahir, HP, dan email anggota terpilih"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Update Biodata ({selectedMemberIds.length})</span>
            </button>

            <select
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkUpdateStatus(e.target.value as StatusAnggota);
                  e.target.value = '';
                }
              }}
              defaultValue=""
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 text-xs font-semibold"
            >
              <option value="" disabled>
                Ubah Status Terpilih...
              </option>
              <option value="AKTIF">Set ke: AKTIF</option>
              <option value="NONAKTIF">Set ke: NONAKTIF</option>
              <option value="BLOKIR">Set ke: BLOKIR</option>
            </select>

            <button
              onClick={() => handleExportMembers('xlsx', true)}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Terpilih (Excel)</span>
            </button>

            <button
              onClick={() => handleExportMembers('csv', true)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-lg flex items-center gap-1"
            >
              <span>Export Terpilih (CSV)</span>
            </button>

            <button
              onClick={() => setIsBulkDeleteModalOpen(true)}
              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus {selectedMemberIds.length} Anggota</span>
            </button>

            <button
              onClick={() => setSelectedMemberIds([])}
              className="text-slate-500 hover:text-slate-800 text-[11px] underline px-1"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Toolbar filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama anggota, nomor anggota, atau NIS/NIP..."
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-blue-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Hapus pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={filterJenis}
          onChange={(e) => setFilterJenis(e.target.value)}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500"
        >
          <option value="">Semua Kategori</option>
          <option value="Siswa">Siswa</option>
          <option value="Guru">Guru</option>
          <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
          <option value="Umum">Umum / Tamu</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500"
        >
          <option value="">Semua Status</option>
          <option value="AKTIF">AKTIF</option>
          <option value="NONAKTIF">NONAKTIF</option>
          <option value="BLOKIR">BLOKIR</option>
        </select>
      </div>

      {/* Member Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={selectedMemberIds.length > 0 && selectedMemberIds.length === filteredMembers.length}
                    onChange={handleSelectAll}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="Pilih Semua Anggota"
                  />
                </th>
                <th className="py-3 px-3">Anggota & Foto</th>
                <th className="py-3 px-3">Nomor Anggota & NIS/NIP</th>
                <th className="py-3 px-3">Jenis & Kelas</th>
                <th className="py-3 px-3">Kontak & Alamat</th>
                <th className="py-3 px-3">Masa Berlaku</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.map((m) => {
                const statusBadge =
                  m.status === 'AKTIF'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : m.status === 'BLOKIR'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

                const isChecked = selectedMemberIds.includes(m.id);

                return (
                  <tr key={m.id} className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-blue-50/40' : ''}`}>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSelect(m.id)}
                        className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-11 rounded bg-slate-200 border border-slate-300 overflow-hidden shrink-0">
                          <MemberPhoto
                            foto={m.foto}
                            jenisAnggota={m.jenisAnggota}
                            jenisKelamin={m.jenisKelamin}
                            alt={m.nama}
                            className="w-full h-full object-cover object-top"
                            loading="lazy"
                          />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 text-xs">{m.nama}</div>
                          <div className="text-[10px] text-slate-500">
                            JK: {m.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-blue-900 text-xs">{m.nomorAnggota}</div>
                      <div className="font-mono text-[10px] text-slate-500">NIS/NIP: {m.nisNip || '-'}</div>
                      {m.nisn && (
                        <div className="font-mono text-[10px] text-indigo-700 font-semibold">NISN: {m.nisn}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{m.jenisAnggota}</div>
                      <div className="text-[10px] text-slate-500">{m.kelas || '-'}</div>
                      {(m.tempatLahir || m.tanggalLahir) && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {m.tempatLahir ? `${m.tempatLahir}, ` : ''}{m.tanggalLahir || ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 font-medium">{m.noHp || '-'}</div>
                      {m.email && <div className="text-[10px] text-blue-600 truncate max-w-[150px]">{m.email}</div>}
                      <div className="text-[10px] text-slate-400 truncate max-w-[150px]" title={m.alamat}>{m.alamat || '-'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] font-semibold text-emerald-700">
                      {formatMasaBerlakuDisplay(m.masaBerlaku, m.kelas, m.jenisAnggota, m.rombel)}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onNavigateToPrintCard(m.id)}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold flex items-center gap-1"
                          title="Cetak Kartu Anggota Perpustakaan"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>KTA</span>
                        </button>
                        <button
                          onClick={() => handleOpenEdit(m)}
                          className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded"
                          title="Edit anggota"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setMemberToDelete(m)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                          title="Hapus anggota"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredMembers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    Tidak ada data anggota yang sesuai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: FORM ANGGOTA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">
                  {editingMember ? 'Edit Data Anggota' : 'Daftarkan Anggota Perpustakaan Baru'}
                </h3>
                <p className="text-[11px] text-blue-300">SMA Negeri 1 Kudus</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {errorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor Anggota *</label>
                  <input
                    type="text"
                    required
                    value={formMember.nomorAnggota}
                    onChange={(e) => setFormMember({ ...formMember, nomorAnggota: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIS / NIP</label>
                  <input
                    type="text"
                    value={formMember.nisNip}
                    onChange={(e) => setFormMember({ ...formMember, nisNip: e.target.value })}
                    placeholder="NIS siswa atau NIP guru"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={formMember.nama}
                    onChange={(e) => setFormMember({ ...formMember, nama: e.target.value })}
                    placeholder="Nama lengkap civitas sekolah"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Anggota</label>
                  <select
                    value={formMember.jenisAnggota}
                    onChange={(e) => {
                      const nextJenis = e.target.value as JenisAnggota;
                      setFormMember({
                        ...formMember,
                        jenisAnggota: nextJenis,
                        masaBerlaku: getStudentExpiryByKelas(formMember.kelas, nextJenis, formMember.rombel),
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    <option value="Siswa">Siswa</option>
                    <option value="Guru">Guru</option>
                    <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                    <option value="Umum">Umum / Tamu</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kelas / Unit</label>
                  <input
                    type="text"
                    value={formMember.kelas}
                    onChange={(e) => {
                      const nextKelas = e.target.value;
                      setFormMember({
                        ...formMember,
                        kelas: nextKelas,
                        masaBerlaku:
                          formMember.jenisAnggota === 'Siswa'
                            ? getStudentExpiryByKelas(nextKelas, formMember.jenisAnggota, formMember.rombel)
                            : formMember.masaBerlaku,
                      });
                    }}
                    placeholder="Contoh: X-A, XI MIPA 1, XII MIPA 1"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NISN (Khusus Kartu OSIS Siswa)</label>
                  <input
                    type="text"
                    value={formMember.nisn}
                    onChange={(e) => setFormMember({ ...formMember, nisn: e.target.value })}
                    placeholder="Contoh: 0081234567"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Agama</label>
                  <select
                    value={formMember.agama}
                    onChange={(e) => setFormMember({ ...formMember, agama: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="Islam">Islam</option>
                    <option value="Kristen">Kristen</option>
                    <option value="Katolik">Katolik</option>
                    <option value="Hindu">Hindu</option>
                    <option value="Buddha">Buddha</option>
                    <option value="Konghucu">Konghucu</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
                  <select
                    value={formMember.jenisKelamin}
                    onChange={(e) => setFormMember({ ...formMember, jenisKelamin: e.target.value as 'L' | 'P' })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    value={formMember.tempatLahir}
                    onChange={(e) => setFormMember({ ...formMember, tempatLahir: e.target.value })}
                    placeholder="Contoh: Kudus"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={formMember.tanggalLahir}
                    onChange={(e) => setFormMember({ ...formMember, tanggalLahir: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. WhatsApp / HP</label>
                  <input
                    type="tel"
                    value={formMember.noHp}
                    onChange={(e) => setFormMember({ ...formMember, noHp: e.target.value })}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={formMember.email}
                    onChange={(e) => setFormMember({ ...formMember, email: e.target.value })}
                    placeholder="nama@sman1kudus.sch.id"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Alamat Tempat Tinggal</label>
                  <input
                    type="text"
                    value={formMember.alamat}
                    onChange={(e) => setFormMember({ ...formMember, alamat: e.target.value })}
                    placeholder="Alamat domisili di Kudus / sekitarnya"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Masa Berlaku KTA{' '}
                    <span className="text-[10px] font-mono text-emerald-700">
                      ({formatMasaBerlakuDisplay(formMember.masaBerlaku, formMember.kelas, formMember.jenisAnggota, formMember.rombel)})
                    </span>
                  </label>
                  <input
                    type="date"
                    value={formMember.masaBerlaku}
                    onChange={(e) => setFormMember({ ...formMember, masaBerlaku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                  {formMember.jenisAnggota === 'Siswa' && (
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Otomatis: Kelas X (30/06/2029) • XI (30/06/2028) • XII (30/06/2027)
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Keanggotaan</label>
                  <select
                    value={formMember.status}
                    onChange={(e) => setFormMember({ ...formMember, status: e.target.value as StatusAnggota })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    <option value="AKTIF">AKTIF</option>
                    <option value="NONAKTIF">NONAKTIF</option>
                    <option value="BLOKIR">BLOKIR</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    URL Pasfoto Anggota (Mendukung Link Google Drive)
                  </label>
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-16 rounded-lg bg-slate-100 border border-slate-300 overflow-hidden shrink-0 relative shadow-2xs">
                      <MemberPhoto
                        foto={formMember.foto}
                        jenisAnggota={formMember.jenisAnggota}
                        jenisKelamin={formMember.jenisKelamin}
                        alt={formMember.nama || 'Pratinjau Foto'}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="flex-1 space-y-1">
                      <input
                        type="text"
                        value={formMember.foto}
                        onChange={(e) => setFormMember({ ...formMember, foto: e.target.value })}
                        onBlur={(e) => {
                          const normalized = normalizeMemberPhotoUrl(e.target.value);
                          if (normalized !== e.target.value.trim()) {
                            setFormMember((prev) => ({ ...prev, foto: normalized }));
                          }
                        }}
                        placeholder="Tempel link Google Drive (https://drive.google.com/file/d/... atau open?id=...) atau kosongkan untuk foto dummy"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                      />
                      <p className="text-[10px] text-slate-500">
                        {hasOfficialMemberPhoto(formMember.foto)
                          ? 'Menampilkan foto resmi / Google Drive (pastikan akses file "Siapa saja yang memiliki link").'
                          : `Belum ada foto resmi — otomatis menampilkan foto dummy (${formMember.jenisAnggota} ${formMember.jenisKelamin === 'P' ? 'Putri' : 'Putra'}).`}
                      </p>
                    </div>
                  </div>
                </div>

                {!editingMember && (
                  <div className="sm:col-span-2 p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                    <label className="flex items-center gap-2.5 cursor-pointer font-bold text-slate-800 text-xs">
                      <input
                        type="checkbox"
                        checked={createAccountForMember}
                        onChange={(e) => setCreateAccountForMember(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-blue-900 font-extrabold">
                          <span>Sekaligus Buat Akun Pengguna / User Login</span>
                          <span className="px-1.5 py-0.2 bg-blue-200 text-blue-800 text-[10px] rounded uppercase">
                            Otomatis
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-normal mt-0.5">
                          Username: <strong>NIS/NIP</strong>, Password awal: <strong>NIS/NIP</strong>. Pengguna bisa langsung login ke Portal Mandiri.
                        </p>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-xs"
                >
                  Simpan Anggota
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Anggota Modal */}
      {isImportModalOpen && (
        <ImportAnggotaModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* Bulk Photo By Name Modal */}
      {isBulkPhotoModalOpen && (
        <BulkPhotoByNameModal
          isOpen={isBulkPhotoModalOpen}
          onClose={() => setIsBulkPhotoModalOpen(false)}
          anggotaList={anggota}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 6000);
          }}
        />
      )}

      {/* CONFIRM DELETE SINGLE MEMBER MODAL */}
      <ConfirmModal
        isOpen={Boolean(memberToDelete)}
        title="Konfirmasi Hapus Anggota"
        isDanger={true}
        confirmText="Ya, Hapus Anggota"
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDelete}
        message={
          memberToDelete ? (
            <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Nama Lengkap:</span>{' '}
                  <strong className="text-slate-900">{memberToDelete.nama}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Nomor Anggota:</span>{' '}
                  <span className="font-mono font-semibold">{memberToDelete.nomorAnggota}</span>
                </div>
                <div>
                  <span className="text-slate-500">NIS / NIP:</span>{' '}
                  <span className="font-mono">{memberToDelete.nisNip || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Kategori:</span>{' '}
                  <span className="font-bold text-blue-900">{memberToDelete.jenisAnggota}</span>
                </div>
              </div>
              <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
                ⚠️ Catatan: Anggota dengan peminjaman aktif tidak dapat dihapus sebelum semua buku dikembalikan.
              </div>
            </div>
          ) : ''
        }
      />

      {/* CONFIRM BULK DELETE MEMBERS MODAL */}
      <ConfirmModal
        isOpen={isBulkDeleteModalOpen}
        title="Hapus Massal Anggota"
        isDanger={true}
        confirmText={`Hapus ${selectedMemberIds.length} Anggota`}
        onClose={() => setIsBulkDeleteModalOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        message={
          <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-700">
              Apakah Anda yakin ingin menghapus <strong>{selectedMemberIds.length}</strong> anggota terpilih?
            </p>
            <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
              ℹ️ Catatan: Anggota yang masih memiliki peminjaman buku aktif akan otomatis dilewati demi keamanan arsip sirkulasi.
            </div>
          </div>
        }
      />

      {/* CONFIRM ACADEMIC YEAR PROMOTION MODAL */}
      <ConfirmModal
        isOpen={isPromoteModalOpen}
        title="Promosi Kenaikan Kelas & Kelulusan Massal"
        isDanger={false}
        confirmText="Proses Kenaikan Kelas Sekarang"
        onClose={() => setIsPromoteModalOpen(false)}
        onConfirm={handleConfirmPromoteAcademicYear}
        message={
          <div className="space-y-2.5 text-left bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <p className="text-slate-700 font-semibold">
              Fitur ini digunakan setiap pergantian Tahun Ajaran baru untuk memperbarui kelas seluruh siswa secara otomatis:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-600">
              <li>
                Siswa <strong>Kelas X</strong> akan dinaikkan ke <strong>Kelas XI</strong> (masa berlaku KTA disesuaikan).
              </li>
              <li>
                Siswa <strong>Kelas XI</strong> akan dinaikkan ke <strong>Kelas XII</strong>.
              </li>
              <li>
                Siswa <strong>Kelas XII</strong> yang bebas pinjaman akan diubah menjadi <strong>ALUMNI (NONAKTIF)</strong>.
              </li>
            </ul>
            <div className="text-amber-800 bg-amber-50 p-2 rounded-lg text-[11px] border border-amber-200">
              🔒 <strong>Proteksi Sirkulasi:</strong> Siswa Kelas XII yang masih memiliki tanggungan pinjaman buku aktif akan ditahan otomatis hingga buku dikembalikan.
            </div>
          </div>
        }
      />

      {/* BULK UPDATE BIODATA MODAL (Alamat, NISN, Tempat Lahir, Tgl Lahir, HP, Email) */}
      {isBulkBiodataModalOpen && (
        <BulkUpdateBiodataAnggotaModal
          isOpen={isBulkBiodataModalOpen}
          onClose={() => setIsBulkBiodataModalOpen(false)}
          allMembers={anggota}
          initialSelectedMemberIds={selectedMemberIds}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* TEMPLATE PREVIEW & DIRECT COPY MODAL */}
      {isTemplatePreviewOpen && (
        <TemplatePreviewModal
          isOpen={isTemplatePreviewOpen}
          onClose={() => setIsTemplatePreviewOpen(false)}
        />
      )}
    </div>
  );
};
