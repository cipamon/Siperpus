import React, { useState } from 'react';
import {
  ShieldCheck,
  Plus,
  UserPlus,
  Edit2,
  Trash2,
  Check,
  AlertCircle,
  Key,
  Download,
  Upload,
  FileSpreadsheet,
  Search,
  Filter,
  CheckSquare,
  Square,
  AlertTriangle,
  Lock,
  UserCheck,
  RefreshCw,
  GraduationCap,
  Briefcase,
  Users,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { User, UserRole } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { ImportUserModal } from '../components/ImportUserModal';

interface PenggunaViewProps {
  dbState: DatabaseState;
}

export const PenggunaView: React.FC<PenggunaViewProps> = ({ dbState }) => {
  const { users, currentUser, anggota } = dbState;

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Selection state
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  // Form state
  const [formUser, setFormUser] = useState({
    username: '',
    password: '',
    nama: '',
    role: 'SISWA' as UserRole,
    email: '',
    nisNip: '',
    nisn: '',
    kelas: '',
    status: 'AKTIF' as 'AKTIF' | 'NONAKTIF',
  });

  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filtered users list
  const filteredUsers = users.filter((u) => {
    if (filterRole !== 'ALL' && u.role !== filterRole) return false;
    if (filterStatus !== 'ALL' && u.status !== filterStatus) return false;
    if (!searchQuery.trim()) return true;

    const q = searchQuery.toLowerCase();
    return (
      u.nama.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.nisNip && u.nisNip.toLowerCase().includes(q)) ||
      (u.nisn && u.nisn.toLowerCase().includes(q)) ||
      (u.kelas && u.kelas.toLowerCase().includes(q))
    );
  });

  // Selection handlers
  const handleToggleSelect = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedUserIds.length === filteredUsers.length) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(filteredUsers.map((u) => u.id));
    }
  };

  // Add / Edit Handlers
  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormUser({
      username: '',
      password: '',
      nama: '',
      role: 'SISWA',
      email: '',
      nisNip: '',
      nisn: '',
      kelas: '',
      status: 'AKTIF',
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (u: User) => {
    setEditingUser(u);
    setFormUser({
      username: u.username,
      password: u.password || '',
      nama: u.nama,
      role: u.role,
      email: u.email || '',
      nisNip: u.nisNip || '',
      nisn: u.nisn || '',
      kelas: u.kelas || '',
      status: u.status,
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Helper when changing role or NIP/NIS/NISN
  const handleRoleChange = (newRole: UserRole) => {
    let newUsername = formUser.username;
    let newPassword = formUser.password;

    if (newRole === 'GURU' || newRole === 'TENDIK') {
      const cleanNip = formUser.nisNip.replace(/\s+/g, '').trim();
      if (cleanNip) {
        newUsername = cleanNip;
        newPassword = cleanNip;
      }
    } else if (newRole === 'SISWA') {
      const cleanNis = formUser.nisNip.trim();
      const cleanNisn = formUser.nisn.trim();
      if (cleanNis) newUsername = cleanNis;
      if (cleanNisn) newPassword = cleanNisn;
    }

    setFormUser({
      ...formUser,
      role: newRole,
      username: newUsername,
      password: newPassword,
    });
  };

  const handleNisNipChange = (val: string) => {
    const nextForm = { ...formUser, nisNip: val };

    if (formUser.role === 'GURU' || formUser.role === 'TENDIK') {
      // Rule: Guru & Karyawan username = NIP, password = NIP
      const clean = val.replace(/\s+/g, '').trim();
      nextForm.username = clean;
      nextForm.password = clean;
    } else if (formUser.role === 'SISWA') {
      // Rule: Siswa username = NIS
      nextForm.username = val.trim();
    }

    setFormUser(nextForm);
  };

  const handleNisnChange = (val: string) => {
    const nextForm = { ...formUser, nisn: val };

    if (formUser.role === 'SISWA') {
      // Rule: Siswa password = NISN
      nextForm.password = val.trim();
    }

    setFormUser(nextForm);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      let finalUsername = formUser.username.trim();
      let finalPassword = formUser.password.trim();

      // Enforce user's exact specification
      if (formUser.role === 'GURU' || formUser.role === 'TENDIK') {
        const cleanNip = formUser.nisNip.replace(/\s+/g, '').trim();
        if (cleanNip) {
          finalUsername = cleanNip;
          if (!finalPassword) finalPassword = cleanNip;
        }
      } else if (formUser.role === 'SISWA') {
        const cleanNis = formUser.nisNip.trim();
        const cleanNisn = formUser.nisn.trim();
        if (cleanNis) finalUsername = cleanNis;
        if (cleanNisn && !finalPassword) finalPassword = cleanNisn;
      }

      if (!finalUsername) {
        throw new Error('Username / NIS / NIP tidak boleh kosong.');
      }
      if (!finalPassword) {
        finalPassword = `${finalUsername}123`;
      }

      if (editingUser) {
        db.updateUser(editingUser.id, {
          username: finalUsername,
          password: finalPassword,
          nama: formUser.nama.trim(),
          role: formUser.role,
          email: formUser.email.trim(),
          nisNip: formUser.nisNip.trim(),
          nisn: formUser.nisn.trim(),
          kelas: formUser.kelas.trim(),
          status: formUser.status,
        });
        setSuccessMsg(`Akun pengguna "${formUser.nama}" berhasil diperbarui.`);
      } else {
        db.saveUser({
          username: finalUsername,
          password: finalPassword,
          nama: formUser.nama.trim(),
          role: formUser.role,
          email: formUser.email.trim(),
          nisNip: formUser.nisNip.trim(),
          nisn: formUser.nisn.trim(),
          kelas: formUser.kelas.trim(),
          status: formUser.status,
        });
        setSuccessMsg(`Akun pengguna "${formUser.nama}" berhasil dibuat.`);
      }
      setIsModalOpen(false);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyimpan akun pengguna.');
    }
  };

  // Sync Accounts from Anggota Table
  const handleSyncFromAnggota = () => {
    try {
      const res = db.syncUsersFromAnggota();
      setSuccessMsg(
        `Berhasil menyinkronkan akun dari data anggota! ${res.created} akun baru dibuat, ${res.updated} akun disesuaikan (Guru & Karyawan: NIP, Siswa: NIS & NISN).`
      );
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyinkronkan data akun.');
    }
  };

  // Delete Single Handlers
  const handleConfirmDeleteSingle = () => {
    if (!deleteTarget) return;
    setErrorMsg('');

    try {
      db.deleteUser(deleteTarget.id);
      setSelectedUserIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setSuccessMsg(`Akun pengguna "${deleteTarget.nama}" (@${deleteTarget.username}) berhasil dihapus.`);
      setDeleteTarget(null);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menghapus pengguna.');
      setDeleteTarget(null);
    }
  };

  // Bulk Delete Handlers
  const handleConfirmBulkDelete = () => {
    if (selectedUserIds.length === 0) return;
    setErrorMsg('');

    try {
      const res = db.deleteUsersBatch(selectedUserIds);
      setSelectedUserIds([]);
      setIsBulkDeleteModalOpen(false);
      setSuccessMsg(`Berhasil menghapus ${res.deletedCount} akun pengguna terpilih.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menghapus akun terpilih.');
      setIsBulkDeleteModalOpen(false);
    }
  };

  // Export Handlers
  const handleExportUsers = (format: 'xlsx' | 'csv', onlySelected = false) => {
    const targetUsers = onlySelected
      ? users.filter((u) => selectedUserIds.includes(u.id))
      : filteredUsers;

    if (targetUsers.length === 0) {
      setErrorMsg('Tidak ada data akun pengguna untuk diekspor.');
      return;
    }

    const headers = [
      'ID User',
      'Username / ID Login',
      'Nama Lengkap',
      'Role',
      'NIS / NIP',
      'NISN',
      'Kelas / Unit Kerja',
      'Email',
      'Status',
      'Terakhir Masuk',
      'Tanggal Dibuat',
    ];

    const data = targetUsers.map((u) => [
      u.id,
      u.username,
      u.nama,
      u.role,
      u.nisNip || '-',
      u.nisn || '-',
      u.kelas || '-',
      u.email || '-',
      u.status,
      u.lastLogin ? new Date(u.lastLogin).toLocaleString('id-ID') : 'Belum pernah',
      new Date(u.createdAt).toLocaleString('id-ID'),
    ]);

    const filename = `Data_Pengguna_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Pengguna', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }

    setSuccessMsg(`Berhasil mengekspor ${targetUsers.length} data akun pengguna (${format.toUpperCase()}).`);
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl text-xs flex items-center gap-2 shadow-xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-2xl text-xs flex items-center gap-2 shadow-xs">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      {/* Header & Main Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <span>Manajemen Pengguna & Hak Akses (RBAC)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Format resmi kredensial: <strong>Guru & Karyawan = NIP</strong>, <strong>Siswa = NIS & NISN</strong>, <strong>Tamu = Dibuatkan Admin</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Sync from Anggota Button */}
          <button
            onClick={handleSyncFromAnggota}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer"
            title="Sinkronkan seluruh akun otomatis dari data anggota sekolah"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sinkronkan dari Data Anggota</span>
          </button>

          {/* Export Dropdown / Buttons */}
          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-xl p-0.5 shadow-2xs">
            <button
              onClick={() => handleExportUsers('xlsx', selectedUserIds.length > 0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg text-xs font-bold transition-all cursor-pointer"
              title="Unduh data pengguna dalam format Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            <div className="w-[1px] h-4 bg-slate-200" />
            <button
              onClick={() => handleExportUsers('csv', selectedUserIds.length > 0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-blue-700 hover:bg-blue-50 rounded-lg text-xs font-bold transition-all cursor-pointer"
              title="Unduh data pengguna dalam format CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>

          {/* Import Button */}
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Impor pengguna dari file Excel / CSV"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Akun</span>
          </button>

          {/* Add User Button */}
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Akun</span>
          </button>
        </div>
      </div>

      {/* POLICY EXPLANATION CARDS (GURU, KARYAWAN, SISWA, TAMU) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
        <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 font-bold">
            <Briefcase className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-emerald-950">Guru & Karyawan (Tendik)</div>
            <div className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
              • Username = <strong>NIP</strong><br />
              • Password = <strong>NIP</strong><br />
              <span className="text-emerald-700">Untuk kemudahan presensi & sirkulasi buku ajar.</span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0 font-bold">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-blue-950">Siswa SMASA</div>
            <div className="text-[11px] text-blue-800 mt-0.5 leading-relaxed">
              • Username = <strong>NIS</strong> (Nomor Induk Siswa)<br />
              • Password = <strong>NISN</strong> (Nomor Induk Siswa Nasional)<br />
              <span className="text-blue-700">Memudahkan siswa login mandiri tanpa lupa sandi.</span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 font-bold">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-amber-950">Tamu & Pemustaka Umum</div>
            <div className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
              • Username = <strong>Dibuatkan Admin</strong><br />
              • Password = <strong>Dibuatkan Admin</strong><br />
              <span className="text-amber-700">Bebas dikustomisasi oleh pengelola perpustakaan.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Bulk Action Bar when items selected */}
      {selectedUserIds.length > 0 && (
        <div className="bg-blue-900 text-white p-3.5 rounded-2xl shadow-lg flex items-center justify-between gap-3 text-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-3">
            <span className="font-bold flex items-center gap-1.5 bg-blue-800 px-3 py-1 rounded-xl">
              <CheckSquare className="w-4 h-4 text-blue-300" />
              <span>{selectedUserIds.length} Akun Dipilih</span>
            </span>
            <button
              onClick={() => setSelectedUserIds([])}
              className="text-blue-200 hover:text-white underline text-[11px] cursor-pointer"
            >
              Batalkan Pilihan
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExportUsers('xlsx', true)}
              className="px-3 py-1.5 bg-blue-800 hover:bg-blue-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Terpilih</span>
            </button>

            <button
              onClick={() => setIsBulkDeleteModalOpen(true)}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus ({selectedUserIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, username, NIS, NISN, NIP, atau email..."
            className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-blue-500 font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Hapus pencarian"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-600 font-medium">Role:</span>
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
            >
              <option value="ALL">Semua Role ({users.length})</option>
              <option value="ADMIN">ADMIN</option>
              <option value="PETUGAS">PETUGAS</option>
              <option value="PIMPINAN">PIMPINAN</option>
              <option value="GURU">GURU (User/Pass: NIP)</option>
              <option value="TENDIK">TENDIK (User/Pass: NIP)</option>
              <option value="SISWA">SISWA (User: NIS, Pass: NISN)</option>
              <option value="TAMU">TAMU (Admin Created)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">Status:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl bg-white text-xs font-medium"
            >
              <option value="ALL">Semua Status</option>
              <option value="AKTIF">AKTIF</option>
              <option value="NONAKTIF">NONAKTIF</option>
            </select>
          </div>
        </div>
      </div>

      {/* User Table with Selection Checkboxes */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredUsers.length > 0 &&
                      selectedUserIds.length === filteredUsers.length
                    }
                    onChange={handleSelectAll}
                    className="rounded text-blue-600 cursor-pointer"
                    title="Pilih Semua / Batalkan Semua"
                  />
                </th>
                <th className="py-3 px-4">Nama & Kredensial Login</th>
                <th className="py-3 px-3">Role Hak Akses</th>
                <th className="py-3 px-3">Identitas (NIS/NIP & NISN)</th>
                <th className="py-3 px-3">Kelas / Unit Kerja</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Tidak ada akun pengguna yang cocok dengan kriteria pencarian atau filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelected = selectedUserIds.includes(u.id);
                  const isCurrentUser = currentUser?.id === u.id;

                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isSelected ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(u.id)}
                          className="rounded text-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{u.nama}</span>
                          {isCurrentUser && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-blue-100 text-blue-800">
                              (Anda)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 mt-0.5 flex items-center gap-2">
                          <span className="font-bold text-blue-700">User: @{u.username}</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500">
                            Pass: {u.role === 'GURU' || u.role === 'TENDIK' ? 'NIP' : u.role === 'SISWA' ? (u.nisn ? `NISN (${u.nisn})` : 'NISN') : 'Admin Set'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase border ${
                            u.role === 'ADMIN'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : u.role === 'PETUGAS'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : u.role === 'PIMPINAN'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : u.role === 'GURU'
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : u.role === 'TENDIK'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : u.role === 'TAMU'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        <div>
                          {u.role === 'GURU' || u.role === 'TENDIK' ? 'NIP: ' : 'NIS: '}
                          <strong>{u.nisNip || '-'}</strong>
                        </div>
                        {u.role === 'SISWA' && u.nisn && (
                          <div className="text-[10px] text-blue-700">
                            NISN: <strong>{u.nisn}</strong>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 font-medium">
                        {u.kelas || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">
                        {u.email || '-'}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            u.status === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEdit(u)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit akun pengguna"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => setDeleteTarget(u)}
                            disabled={isCurrentUser}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              isCurrentUser
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            }`}
                            title={
                              isCurrentUser
                                ? 'Tidak dapat menghapus akun Anda sendiri'
                                : 'Hapus akun pengguna'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL USER FORM (ADD / EDIT) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
              <div>
                <h3 className="font-bold text-sm">
                  {editingUser ? 'Edit Akun Pengguna' : 'Buat Akun Pengguna Baru'}
                </h3>
                <p className="text-[11px] text-blue-300">
                  Format Kredensial: Guru/Tendik (NIP), Siswa (NIS/NISN), Tamu (Admin Set)
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Role Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Pilih Role Hak Akses *</label>
                <select
                  value={formUser.role}
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-slate-50 focus:bg-white focus:outline-blue-500"
                >
                  <option value="SISWA">🎓 SISWA (Username: NIS, Password: NISN)</option>
                  <option value="GURU">👨‍🏫 GURU (Username: NIP, Password: NIP)</option>
                  <option value="TENDIK">🏢 TENDIK / KARYAWAN (Username: NIP, Password: NIP)</option>
                  <option value="TAMU">👥 TAMU / UMUM (Username & Password dibuatkan Admin)</option>
                  <option value="PETUGAS">⚡ PETUGAS (Pustakawan Sirkulasi)</option>
                  <option value="ADMIN">🛡️ ADMIN (Administrator Master)</option>
                  <option value="PIMPINAN">👑 PIMPINAN (Kepala Sekolah / Pengawas)</option>
                </select>
              </div>

              {/* Dynamic Guidance Banner Based On Role */}
              {formUser.role === 'GURU' || formUser.role === 'TENDIK' ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-[11px] space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Ketentuan Akun Guru & Karyawan:</span>
                  </div>
                  <p>
                    Username dan Password otomatis diisi menggunakan <strong>NIP</strong>. Ketikkan NIP pada kolom di bawah ini.
                  </p>
                </div>
              ) : formUser.role === 'SISWA' ? (
                <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl text-[11px] space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-700" />
                    <span>Ketentuan Akun Siswa SMASA:</span>
                  </div>
                  <p>
                    Username menggunakan <strong>NIS</strong> dan Password menggunakan <strong>NISN</strong>.
                  </p>
                </div>
              ) : formUser.role === 'TAMU' ? (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-[11px] space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-amber-700" />
                    <span>Ketentuan Akun Tamu / Umum:</span>
                  </div>
                  <p>
                    Username dan Password <strong>dibuatkan dan ditentukan langsung oleh Admin</strong> perpustakaan.
                  </p>
                </div>
              ) : null}

              {/* Identity Inputs (NIS / NIP and NISN) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap Pengguna *
                  </label>
                  <input
                    type="text"
                    required
                    value={formUser.nama}
                    onChange={(e) => setFormUser({ ...formUser, nama: e.target.value })}
                    placeholder="Contoh: Budi Santoso, S.Pd. atau Amanda Putri"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {formUser.role === 'GURU' || formUser.role === 'TENDIK'
                      ? 'NIP (Nomor Induk Pegawai) *'
                      : formUser.role === 'SISWA'
                      ? 'NIS (Nomor Induk Siswa) *'
                      : 'NIS / NIP / No. KTA'}
                  </label>
                  <input
                    type="text"
                    required={formUser.role === 'GURU' || formUser.role === 'TENDIK' || formUser.role === 'SISWA'}
                    value={formUser.nisNip}
                    onChange={(e) => handleNisNipChange(e.target.value)}
                    placeholder={
                      formUser.role === 'GURU' || formUser.role === 'TENDIK'
                        ? 'Contoh: 197503122001121002'
                        : 'Contoh: 12345'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                  />
                </div>

                {formUser.role === 'SISWA' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NISN (Nomor Induk Siswa Nasional) *
                    </label>
                    <input
                      type="text"
                      required
                      value={formUser.nisn}
                      onChange={(e) => handleNisnChange(e.target.value)}
                      placeholder="Contoh: 0061234567"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kelas / Unit Kerja / Asal
                    </label>
                    <input
                      type="text"
                      value={formUser.kelas}
                      onChange={(e) => setFormUser({ ...formUser, kelas: e.target.value })}
                      placeholder="Contoh: Guru Fisika / Tata Usaha / Alumni"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                )}

                {/* Username Input */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Username / ID Login *
                  </label>
                  <input
                    type="text"
                    required
                    value={formUser.username}
                    onChange={(e) => setFormUser({ ...formUser, username: e.target.value })}
                    placeholder="Username untuk masuk"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold text-blue-900 bg-slate-50"
                  />
                  <span className="text-[10px] text-slate-400">
                    {formUser.role === 'GURU' || formUser.role === 'TENDIK'
                      ? 'Otomatis diisi NIP'
                      : formUser.role === 'SISWA'
                      ? 'Otomatis diisi NIS'
                      : 'Dibuatkan Admin'}
                  </span>
                </div>

                {/* Password Input */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kata Sandi (Password) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formUser.password}
                    onChange={(e) => setFormUser({ ...formUser, password: e.target.value })}
                    placeholder="Kata sandi akun"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold text-blue-900 bg-slate-50"
                  />
                  <span className="text-[10px] text-slate-400">
                    {formUser.role === 'GURU' || formUser.role === 'TENDIK'
                      ? 'Otomatis diisi NIP'
                      : formUser.role === 'SISWA'
                      ? 'Otomatis diisi NISN'
                      : 'Dibuatkan Admin'}
                  </span>
                </div>

                {formUser.role === 'SISWA' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kelas Siswa</label>
                    <input
                      type="text"
                      value={formUser.kelas}
                      onChange={(e) => setFormUser({ ...formUser, kelas: e.target.value })}
                      placeholder="Contoh: XII MIPA 1"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Akun</label>
                  <select
                    value={formUser.status}
                    onChange={(e) =>
                      setFormUser({
                        ...formUser,
                        status: e.target.value as 'AKTIF' | 'NONAKTIF',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium"
                  >
                    <option value="AKTIF">AKTIF (Dapat Masuk)</option>
                    <option value="NONAKTIF">NONAKTIF (Dinonaktifkan)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Email (Opsional)</label>
                  <input
                    type="email"
                    value={formUser.email}
                    onChange={(e) => setFormUser({ ...formUser, email: e.target.value })}
                    placeholder="nama@sman1kudus.sch.id"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  {editingUser ? 'Perbarui Akun' : 'Simpan Akun Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM SINGLE DELETE MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Konfirmasi Hapus Akun</h3>
              <p className="text-xs text-slate-600 mt-1">
                Apakah Anda yakin ingin menghapus akun <strong>{deleteTarget.nama}</strong> (@{deleteTarget.username})? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSingle}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                Ya, Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM BULK DELETE MODAL */}
      {isBulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Hapus Akun Masal</h3>
              <p className="text-xs text-slate-600 mt-1">
                Apakah Anda yakin ingin menghapus <strong>{selectedUserIds.length}</strong> akun pengguna yang telah Anda pilih?
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                Ya, Hapus Semua Terpilih
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT USER MODAL */}
      {isImportModalOpen && (
        <ImportUserModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMsg(msg);
            setTimeout(() => setSuccessMsg(''), 4000);
          }}
        />
      )}
    </div>
  );
};
