import React, { useState } from 'react';
import { ShieldCheck, BookOpen, Users, ArrowLeftRight, BarChart3, Settings as SettingsIcon, Check, X, Info } from 'lucide-react';
import { UserRole } from '../types';
import { PERMISSION_DEFINITIONS, ROLE_PERMISSIONS, getRoleDisplayName, hasPermission } from '../utils/permissions';

interface RolePermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole?: UserRole;
  onSwitchRole?: (role: UserRole) => void;
}

export const RolePermissionsModal: React.FC<RolePermissionsModalProps> = ({
  isOpen,
  onClose,
  currentRole = 'ADMIN',
  onSwitchRole,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>(currentRole);

  if (!isOpen) return null;

  const coreRoles: { role: UserRole; label: string; desc: string; icon: string }[] = [
    {
      role: 'ADMIN',
      label: 'Admin (Administrator)',
      desc: 'Hak akses penuh ke seluruh modul: Koleksi, Anggota, Sirkulasi, Laporan, Pengaturan Sistem, Kelola Akun, dan Log.',
      icon: '🛡️',
    },
    {
      role: 'PETUGAS',
      label: 'Librarian (Pustakawan / Petugas)',
      desc: 'Mengelola buku, eksemplar, barcode, anggota, transaksi sirkulasi, reservasi, dan laporan. Dibatasi dari Pengaturan Sistem & Akun.',
      icon: '⚡',
    },
    {
      role: 'SISWA',
      label: 'Student (Siswa / Siswi)',
      desc: 'Akses pemustaka: Pencarian Katalog OPAC, Reservasi Buku (jika seluruh eksemplar dipinjam), Peminjaman Mandiri, Kartu OSIS, dan Notifikasi.',
      icon: '🎓',
    },
  ];

  const featureGroups = [
    {
      title: 'Book Management (Manajemen Koleksi Buku)',
      icon: <BookOpen className="w-4 h-4 text-blue-600" />,
      features: [
        { name: 'Katalog & Pencarian OPAC', permission: 'view_catalog' as const },
        { name: 'Kelola Data Buku & Klasifikasi DDC', permission: 'book_management' as const },
        { name: 'Kelola Eksemplar & Barcode Label', permission: 'book_management' as const },
        { name: 'Stock Opname Inventarisasi Koleksi', permission: 'book_management' as const },
      ],
    },
    {
      title: 'Member Management (Manajemen Data Anggota)',
      icon: <Users className="w-4 h-4 text-emerald-600" />,
      features: [
        { name: 'Kelola Direktori Anggota (Tambah/Edit/Hapus)', permission: 'member_management' as const },
        { name: 'Pencetakan Kartu Tanda Anggota (KTA/OSIS)', permission: 'member_management' as const },
        { name: 'Penerbitan Surat Bebas Pustaka Resmi', permission: 'member_management' as const },
      ],
    },
    {
      title: 'Circulation & Reservation (Sirkulasi & Reservasi)',
      icon: <ArrowLeftRight className="w-4 h-4 text-indigo-600" />,
      features: [
        { name: 'Transaksi Pinjam & Kembali Meja Sirkulasi', permission: 'circulation' as const },
        { name: 'Perpanjangan Masa Pinjam & Denda Keterlambatan', permission: 'circulation' as const },
        { name: 'Pemesanan / Reservasi Buku (Saat Semua Eksemplar Dipinjam)', permission: 'reserve_books' as const },
        { name: 'Kelola & Eksekusi Antrean Reservasi Buku', permission: 'circulation' as const },
        { name: 'Layanan Mandiri Peminjaman & Riwayat Siswa', permission: 'view_own_loans' as const },
      ],
    },
    {
      title: 'Reporting (Laporan & Statistik)',
      icon: <BarChart3 className="w-4 h-4 text-amber-600" />,
      features: [
        { name: 'Laporan Rekapitulasi Sirkulasi Harian & Bulanan', permission: 'reporting' as const },
        { name: 'Grafik Statistik Kunjungan & Tren Pemustaka', permission: 'reporting' as const },
        { name: 'Ekspor Data ke Microsoft Excel (.xlsx) & CSV', permission: 'reporting' as const },
        { name: 'Cetak Laporan Resmi dengan Kop Surat', permission: 'reporting' as const },
      ],
    },
    {
      title: 'Settings & Administration (Pengaturan & Sistem)',
      icon: <SettingsIcon className="w-4 h-4 text-rose-600" />,
      features: [
        { name: 'Pengaturan Identitas Perpustakaan & Aturan Denda', permission: 'settings' as const },
        { name: 'Kustomisasi Kop Surat, Logo, & Pejabat TTD', permission: 'settings' as const },
        { name: 'Kelola Akun Pengguna & Hak Akses Role', permission: 'settings' as const },
        { name: 'Log Audit Aktivitas Sistem & Keamanan', permission: 'settings' as const },
        { name: 'Backup, Restore, & Sinkronisasi Database Google', permission: 'settings' as const },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-xl">
              <ShieldCheck className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">Definisi Role &amp; Matriks Hak Akses Pengguna</h3>
              <p className="text-xs text-slate-400">
                Spesifikasi izin akses fitur untuk Admin, Librarian (Petugas), dan Student (Siswa)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs">
          {/* Role selector tabs */}
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
              Pilih Role untuk Meninjau Hak Akses:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {coreRoles.map((r) => {
                const isActive = selectedRole === r.role;
                return (
                  <button
                    key={r.role}
                    type="button"
                    onClick={() => setSelectedRole(r.role)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/80 border-blue-400 shadow-xs ring-2 ring-blue-500/20'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-lg">{r.icon}</span>
                      {isActive && (
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-600 text-white">
                          Dipilih
                        </span>
                      )}
                    </div>
                    <div className="font-black text-slate-900 text-xs">{r.label}</div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed line-clamp-2">
                      {r.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick role switch action */}
          {onSwitchRole && currentRole !== selectedRole && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-center justify-between gap-3 text-amber-950">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Ingin beralih peran ke <strong>{getRoleDisplayName(selectedRole)}</strong> sekarang?
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSwitchRole(selectedRole);
                  onClose();
                }}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs shadow-xs cursor-pointer transition-all shrink-0"
              >
                Ganti Peran Ini
              </button>
            </div>
          )}

          {/* Permissions breakdown by module */}
          <div className="space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">
              Daftar Izin Fitur untuk Role: <span className="text-blue-700">{getRoleDisplayName(selectedRole)}</span>
            </h4>

            <div className="space-y-3">
              {featureGroups.map((group) => (
                <div key={group.title} className="rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-100/80 px-4 py-2.5 font-extrabold text-slate-800 flex items-center gap-2 text-xs">
                    {group.icon}
                    <span>{group.title}</span>
                  </div>
                  <div className="divide-y divide-slate-100 bg-white">
                    {group.features.map((feat) => {
                      const allowed = hasPermission(selectedRole, feat.permission);
                      return (
                        <div
                          key={feat.name}
                          className="px-4 py-2 flex items-center justify-between gap-3 hover:bg-slate-50/50"
                        >
                          <span className={allowed ? 'text-slate-800 font-medium' : 'text-slate-400 line-through'}>
                            {feat.name}
                          </span>
                          {allowed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Diizinkan</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                              <X className="w-3 h-3 text-rose-600" />
                              <span>Dilarang</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            Peran aktif saat ini: <strong>{getRoleDisplayName(currentRole)}</strong>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
