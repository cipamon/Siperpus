import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Users,
  ArrowLeftRight,
  UserCheck,
  Search,
  Barcode,
  CreditCard,
  BarChart3,
  UploadCloud,
  Settings as SettingsIcon,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Code2,
  LayoutDashboard,
  LogOut,
  Library,
  ExternalLink,
  MessageSquare,
  MessageSquarePlus,
  FileCheck2,
  ClipboardCheck,
} from 'lucide-react';
import { UserRole, Settings } from '../types';
import { LogoSmasaKudus } from './KopSurat';
import { hasPermission, getRoleDisplayName, getRoleBadgeColor } from '../utils/permissions';
import { db } from '../services/db';

export type NavItemKey =
  | 'dashboard'
  | 'koleksi'
  | 'anggota'
  | 'sirkulasi'
  | 'chat-admin'
  | 'kunjungan'
  | 'katalog'
  | 'ruang-baca'
  | 'request-buku'
  | 'stock-opname'
  | 'bebas-pustaka'
  | 'barcode'
  | 'kartu-anggota'
  | 'laporan'
  | 'import-export'
  | 'pengaturan'
  | 'pengguna'
  | 'logs'
  | 'test-runner'
  | 'gas-code';

interface SidebarProps {
  currentTab: NavItemKey;
  onSelectTab: (tab: NavItemKey) => void;
  userRole: UserRole;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
  onGoToPublic?: () => void;
  settings?: Settings;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  userRole,
  isMobileOpen,
  onCloseMobile,
  onLogout,
  onGoToPublic,
  settings,
}) => {
  const [unreadAdminChat, setUnreadAdminChat] = useState<number>(0);

  useEffect(() => {
    const updateUnread = () => {
      setUnreadAdminChat(db.getUnreadChatCountForAdmin());
    };
    updateUnread();
    const interval = setInterval(updateUnread, 3000);
    return () => clearInterval(interval);
  }, []);

  // Role-based Access Control using formal permissions matrix
  const isAllowed = (itemKey: NavItemKey): boolean => {
    switch (itemKey) {
      case 'dashboard':
        return userRole === 'ADMIN' || userRole === 'PETUGAS' || userRole === 'PIMPINAN';

      // 1. Book Management: Admin and Librarian (Petugas)
      case 'koleksi':
      case 'stock-opname':
      case 'barcode':
        return hasPermission(userRole, 'book_management');

      // 2. Member Management: Admin and Librarian (Petugas)
      case 'anggota':
      case 'kartu-anggota':
      case 'bebas-pustaka':
        return hasPermission(userRole, 'member_management');

      // 3. Circulation: Admin and Librarian (Petugas)
      case 'sirkulasi':
      case 'chat-admin':
        return hasPermission(userRole, 'circulation');

      // 4. Reporting: Admin, Librarian, Pimpinan
      case 'laporan':
        return hasPermission(userRole, 'reporting');

      // 5. Settings & System Administration: Strictly Admin only!
      case 'pengaturan':
      case 'pengguna':
      case 'logs':
      case 'import-export':
      case 'test-runner':
      case 'gas-code':
        return hasPermission(userRole, 'settings');

      // 6. Presensi Kunjungan
      case 'kunjungan':
        return hasPermission(userRole, 'manage_visits');

      // 7. General catalog & public services
      case 'katalog':
      case 'ruang-baca':
      case 'request-buku':
        return hasPermission(userRole, 'view_catalog');

      default:
        return false;
    }
  };

  const navItems: { key: NavItemKey; label: string; icon: React.ReactNode; group?: string }[] = [
    { key: 'dashboard', label: 'Dashboard Statistik', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'koleksi', label: 'Koleksi & Eksemplar', icon: <BookOpen className="w-4 h-4" />, group: 'Katalog & Sirkulasi' },
    { key: 'anggota', label: 'Data Anggota', icon: <Users className="w-4 h-4" /> },
    { key: 'sirkulasi', label: 'Sirkulasi (Pinjam/Kembali)', icon: <ArrowLeftRight className="w-4 h-4" /> },
    { key: 'chat-admin', label: 'Chat & Bantuan Pemustaka', icon: <MessageSquare className="w-4 h-4 text-sky-400" /> },
    { key: 'kunjungan', label: 'Kunjungan Presensi', icon: <UserCheck className="w-4 h-4" /> },
    { key: 'katalog', label: 'Katalog / OPAC', icon: <Search className="w-4 h-4" /> },
    { key: 'ruang-baca', label: 'Ruang Baca Virtual', icon: <BookOpen className="w-4 h-4 text-teal-400" /> },
    { key: 'request-buku', label: 'Request / Usulan Buku', icon: <MessageSquarePlus className="w-4 h-4 text-amber-400" /> },
    { key: 'stock-opname', label: 'Stock Opname Barcode', icon: <ClipboardCheck className="w-4 h-4 text-emerald-400" /> },
    { key: 'bebas-pustaka', label: 'Surat Bebas Pustaka', icon: <FileCheck2 className="w-4 h-4 text-sky-400" />, group: 'Pencetakan & Surat Resmi' },
    { key: 'barcode', label: 'Barcode & Label Buku', icon: <Barcode className="w-4 h-4" /> },
    { key: 'kartu-anggota', label: 'Cetak Kartu Anggota', icon: <CreditCard className="w-4 h-4" /> },
    { key: 'laporan', label: 'Laporan & Statistik', icon: <BarChart3 className="w-4 h-4" />, group: 'Manajemen Sistem' },
    { key: 'import-export', label: 'Import & Backup Data', icon: <UploadCloud className="w-4 h-4" /> },
    { key: 'pengaturan', label: 'Pengaturan Perpus', icon: <SettingsIcon className="w-4 h-4" /> },
    { key: 'pengguna', label: 'Kelola Pengguna', icon: <ShieldCheck className="w-4 h-4" /> },
    { key: 'logs', label: 'Log Aktivitas', icon: <FileText className="w-4 h-4" /> },
    { key: 'test-runner', label: 'Pengujian Skenario (20 Test)', icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, group: 'Database Google & Deploy' },
    { key: 'gas-code', label: 'Cek Database Google & Cloud', icon: <Code2 className="w-4 h-4 text-amber-400" /> },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 w-64 bg-slate-900 text-slate-200 flex flex-col transition-transform duration-300 ease-in-out no-print ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } border-r border-slate-800 shadow-xl lg:shadow-none`}
      >
        {/* Brand header */}
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {settings?.webLogoUrl ? (
              <img
                src={settings.webLogoUrl}
                alt="Logo"
                className="w-10 h-10 rounded-xl object-contain bg-white p-1 shadow-md shrink-0"
              />
            ) : (
              <LogoSmasaKudus className="w-10 h-10 object-contain p-0.5 rounded-xl bg-white/10 shrink-0 shadow-md" />
            )}
            <div>
              <h1 className="text-sm font-black tracking-tight text-white uppercase truncate max-w-[150px]">
                {settings?.namaPerpustakaan ? settings.namaPerpustakaan.split(' ')[0] + ' ' + (settings.namaPerpustakaan.split(' ')[1] || '') : 'SIPERPUS'}
              </h1>
              <p className="text-[11px] text-blue-400 font-medium truncate max-w-[150px]">
                {settings?.namaSekolah || 'SMA Negeri 1 Kudus'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation list */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1 text-xs">
          {navItems.map((item) => {
            const allowed = isAllowed(item.key);
            const active = currentTab === item.key;

            return (
              <React.Fragment key={item.key}>
                {item.group && (
                  <div className="pt-3 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {item.group}
                  </div>
                )}
                <button
                  onClick={() => {
                    if (allowed) {
                      onSelectTab(item.key);
                      onCloseMobile();
                    }
                  }}
                  disabled={!allowed}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium transition-all text-left ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm font-semibold'
                      : allowed
                      ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      : 'text-slate-500 cursor-not-allowed opacity-50'
                  }`}
                  title={!allowed ? `Akses dibatasi untuk role ${userRole}` : item.label}
                >
                  <span className={`${active ? 'text-white' : 'text-slate-400'}`}>{item.icon}</span>
                  <span className="truncate flex-1">{item.label}</span>
                  {item.key === 'chat-admin' && unreadAdminChat > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500 text-white animate-pulse">
                      {unreadAdminChat}
                    </span>
                  )}
                  {!allowed && (
                    <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">Kunci</span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Footer info & Logout */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
          {onGoToPublic && (
            <button
              onClick={onGoToPublic}
              className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-900/30 hover:bg-blue-900/50 text-blue-200 transition-colors text-xs font-semibold border border-blue-800/40 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
              <span>Lihat Portal Publik</span>
            </button>
          )}

          <div className="mb-2 px-2 py-1.5 bg-slate-800/50 rounded-lg flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Role Anda:</span>
            <span className="px-2 py-0.5 rounded font-bold uppercase text-[10px] bg-blue-900/60 text-blue-300 border border-blue-700/50">
              {userRole}
            </span>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-rose-300 hover:bg-rose-950/30 hover:text-rose-200 transition-colors text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>
    </>
  );
};
