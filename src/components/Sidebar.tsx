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
  X,
} from 'lucide-react';
import { UserRole, Settings } from '../types';
import { LogoSmasaKudus } from './KopSurat';
import { hasPermission } from '../utils/permissions';
import { db } from '../services/db';
import { DashboardThemePreset, DASHBOARD_THEMES } from '../utils/dashboardTheme';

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
  theme?: DashboardThemePreset;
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
  theme = DASHBOARD_THEMES[0],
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

  const isAllowed = (itemKey: NavItemKey): boolean => {
    switch (itemKey) {
      case 'dashboard':
        return userRole === 'ADMIN' || userRole === 'PETUGAS' || userRole === 'PIMPINAN';
      case 'koleksi':
      case 'stock-opname':
      case 'barcode':
        return hasPermission(userRole, 'book_management');
      case 'anggota':
      case 'kartu-anggota':
      case 'bebas-pustaka':
        return hasPermission(userRole, 'member_management');
      case 'sirkulasi':
      case 'chat-admin':
        return hasPermission(userRole, 'circulation');
      case 'laporan':
        return hasPermission(userRole, 'reporting');
      case 'pengaturan':
      case 'pengguna':
      case 'logs':
      case 'import-export':
      case 'test-runner':
      case 'gas-code':
        return hasPermission(userRole, 'settings');
      case 'kunjungan':
        return hasPermission(userRole, 'manage_visits');
      case 'katalog':
      case 'ruang-baca':
      case 'request-buku':
        return hasPermission(userRole, 'view_catalog');
      default:
        return false;
    }
  };

  const activeMenuStyles: Record<
    NavItemKey,
    { gradient: string; shadow: string; accent: string }
  > = {
    dashboard: {
      gradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 55%, #1D4ED8 100%)',
      shadow: '0 10px 20px -8px rgba(37, 99, 235, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#2563EB',
    },
    koleksi: {
      gradient: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 55%, #4338CA 100%)',
      shadow: '0 10px 20px -8px rgba(79, 70, 229, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#4F46E5',
    },
    anggota: {
      gradient: 'linear-gradient(135deg, #10B981 0%, #059669 55%, #047857 100%)',
      shadow: '0 10px 20px -8px rgba(5, 150, 105, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#059669',
    },
    sirkulasi: {
      gradient: 'linear-gradient(135deg, #06B6D4 0%, #0891B2 55%, #0E7490 100%)',
      shadow: '0 10px 20px -8px rgba(8, 145, 178, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0891B2',
    },
    'chat-admin': {
      gradient: 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 55%, #6D28D9 100%)',
      shadow: '0 10px 20px -8px rgba(124, 58, 237, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#7C3AED',
    },
    kunjungan: {
      gradient: 'linear-gradient(135deg, #F97316 0%, #EA580C 55%, #C2410C 100%)',
      shadow: '0 10px 20px -8px rgba(234, 88, 12, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#EA580C',
    },
    katalog: {
      gradient: 'linear-gradient(135deg, #0EA5E9 0%, #0284C7 55%, #0369A1 100%)',
      shadow: '0 10px 20px -8px rgba(2, 132, 199, 0.58), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0284C7',
    },
    'ruang-baca': {
      gradient: 'linear-gradient(135deg, #D946EF 0%, #C026D3 55%, #A21CAF 100%)',
      shadow: '0 10px 20px -8px rgba(192, 38, 211, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#C026D3',
    },
    'request-buku': {
      gradient: 'linear-gradient(135deg, #F43F5E 0%, #E11D48 55%, #BE123C 100%)',
      shadow: '0 10px 20px -8px rgba(225, 29, 72, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#E11D48',
    },
    'stock-opname': {
      gradient: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 55%, #0F766E 100%)',
      shadow: '0 10px 20px -8px rgba(13, 148, 136, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0D9488',
    },
    'bebas-pustaka': {
      gradient: 'linear-gradient(135deg, #22C55E 0%, #16A34A 55%, #15803D 100%)',
      shadow: '0 10px 20px -8px rgba(22, 163, 74, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#16A34A',
    },
    barcode: {
      gradient: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 55%, #1E40AF 100%)',
      shadow: '0 10px 20px -8px rgba(29, 78, 216, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#1D4ED8',
    },
    'kartu-anggota': {
      gradient: 'linear-gradient(135deg, #A855F7 0%, #9333EA 55%, #7E22CE 100%)',
      shadow: '0 10px 20px -8px rgba(147, 51, 234, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#9333EA',
    },
    laporan: {
      gradient: 'linear-gradient(135deg, #4F46E5 0%, #4338CA 55%, #3730A3 100%)',
      shadow: '0 10px 20px -8px rgba(67, 56, 202, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#4338CA',
    },
    'import-export': {
      gradient: 'linear-gradient(135deg, #0284C7 0%, #0369A1 55%, #075985 100%)',
      shadow: '0 10px 20px -8px rgba(3, 105, 161, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#0369A1',
    },
    pengaturan: {
      gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 55%, #B45309 100%)',
      shadow: '0 10px 20px -8px rgba(217, 119, 6, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#D97706',
    },
    pengguna: {
      gradient: 'linear-gradient(135deg, #10B981 0%, #059669 55%, #065F46 100%)',
      shadow: '0 10px 20px -8px rgba(5, 150, 105, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#059669',
    },
    logs: {
      gradient: 'linear-gradient(135deg, #64748B 0%, #475569 55%, #334155 100%)',
      shadow: '0 10px 20px -8px rgba(71, 85, 105, 0.55), inset 0 1px 0 rgba(255,255,255,0.32)',
      accent: '#475569',
    },
    'test-runner': {
      gradient: 'linear-gradient(135deg, #16A34A 0%, #15803D 55%, #166534 100%)',
      shadow: '0 10px 20px -8px rgba(21, 128, 61, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#15803D',
    },
    'gas-code': {
      gradient: 'linear-gradient(135deg, #7C3AED 0%, #6366F1 55%, #4338CA 100%)',
      shadow: '0 10px 20px -8px rgba(99, 102, 241, 0.56), inset 0 1px 0 rgba(255,255,255,0.35)',
      accent: '#6366F1',
    },
  };

  const navItems: { key: NavItemKey; label: string; icon: React.ReactNode; group?: string }[] = [
    { key: 'dashboard', label: 'Dashboard Statistik', icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
    { key: 'koleksi', label: 'Koleksi & Eksemplar', icon: <BookOpen className="w-[18px] h-[18px]" />, group: 'Katalog & Sirkulasi' },
    { key: 'anggota', label: 'Data Anggota', icon: <Users className="w-[18px] h-[18px]" /> },
    { key: 'sirkulasi', label: 'Sirkulasi (Pinjam/Kembali)', icon: <ArrowLeftRight className="w-[18px] h-[18px]" /> },
    { key: 'chat-admin', label: 'Chat & Bantuan Pemustaka', icon: <MessageSquare className="w-[18px] h-[18px]" /> },
    { key: 'kunjungan', label: 'Kunjungan Presensi', icon: <UserCheck className="w-[18px] h-[18px]" /> },
    { key: 'katalog', label: 'Katalog / OPAC', icon: <Search className="w-[18px] h-[18px]" /> },
    { key: 'ruang-baca', label: 'Ruang Baca Virtual', icon: <BookOpen className="w-[18px] h-[18px]" /> },
    { key: 'request-buku', label: 'Request / Usulan Buku', icon: <MessageSquarePlus className="w-[18px] h-[18px]" /> },
    { key: 'stock-opname', label: 'Stock Opname Barcode', icon: <ClipboardCheck className="w-[18px] h-[18px]" /> },
    { key: 'bebas-pustaka', label: 'Surat Bebas Pustaka', icon: <FileCheck2 className="w-[18px] h-[18px]" />, group: 'Pencetakan & Surat Resmi' },
    { key: 'barcode', label: 'Barcode & Label Buku', icon: <Barcode className="w-[18px] h-[18px]" /> },
    { key: 'kartu-anggota', label: 'Cetak Kartu Anggota', icon: <CreditCard className="w-[18px] h-[18px]" /> },
    { key: 'laporan', label: 'Laporan & Statistik', icon: <BarChart3 className="w-[18px] h-[18px]" />, group: 'Manajemen Sistem' },
    { key: 'import-export', label: 'Import & Backup Data', icon: <UploadCloud className="w-[18px] h-[18px]" /> },
    { key: 'pengaturan', label: 'Pengaturan Perpus', icon: <SettingsIcon className="w-[18px] h-[18px]" /> },
    { key: 'pengguna', label: 'Kelola Pengguna', icon: <ShieldCheck className="w-[18px] h-[18px]" /> },
    { key: 'logs', label: 'Log Aktivitas', icon: <FileText className="w-[18px] h-[18px]" /> },
    { key: 'test-runner', label: 'Pengujian Skenario (20 Test)', icon: <CheckCircle2 className="w-[18px] h-[18px]" />, group: 'Database Google & Deploy' },
    { key: 'gas-code', label: 'Cek Database Google & Cloud', icon: <Code2 className="w-[18px] h-[18px]" /> },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside
        style={{
          background: theme.sidebarBg,
          borderColor: theme.sidebarBorder,
          color: theme.sidebarText,
        }}
        className={`fixed lg:sticky top-0 left-0 z-50 w-[276px] h-[100dvh] max-h-[100dvh] self-start shrink-0 overflow-hidden backdrop-blur-xl flex flex-col transition-transform duration-300 ease-in-out no-print border-r shadow-xl lg:shadow-none ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand header (stuck at top) */}
        <div
          style={{ borderColor: theme.sidebarBorder }}
          className="shrink-0 px-4 py-3.5 border-b flex items-center justify-between"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="orb-3d w-10 h-10 rounded-xl flex items-center justify-center shrink-0 p-1"
              style={{
                background: theme.kpiOrbs[0].bg,
                boxShadow: theme.kpiOrbs[0].shadow,
              }}
            >
              {settings?.webLogoUrl ? (
                <img
                  src={settings.webLogoUrl}
                  alt="Logo"
                  className="w-full h-full rounded-lg object-contain bg-white/95 p-0.5"
                />
              ) : (
                <LogoSmasaKudus className="w-8 h-8 object-contain" />
              )}
            </div>
            <div className="min-w-0">
              <h1
                style={{ color: theme.textPrimary }}
                className="text-[15px] font-extrabold tracking-tight truncate max-w-[164px]"
              >
                {settings?.namaPerpustakaan
                  ? settings.namaPerpustakaan.split(' ')[0] +
                    ' ' +
                    (settings.namaPerpustakaan.split(' ')[1] || '')
                  : 'SIPERPUS'}
              </h1>
              <p
                style={{ color: theme.primary }}
                className="text-xs font-semibold truncate max-w-[164px]"
              >
                {settings?.namaSekolah || 'SMA Negeri 1 Kudus'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            style={{ color: theme.textMuted }}
            className="lg:hidden min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl hover:bg-slate-500/10 cursor-pointer shrink-0"
            aria-label="Tutup menu navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Submenu List Only */}
        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1 text-sm">
          {navItems.map((item) => {
            const allowed = isAllowed(item.key);
            const active = currentTab === item.key;
            const activePalette = activeMenuStyles[item.key];

            return (
              <React.Fragment key={item.key}>
                {item.group && (
                  <div
                    style={{ color: theme.sidebarMuted }}
                    className="pt-4 pb-1.5 px-3 text-[11px] font-extrabold tracking-wider uppercase opacity-80"
                  >
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (allowed) {
                      onSelectTab(item.key);
                      onCloseMobile();
                    }
                  }}
                  disabled={!allowed}
                  style={
                    active
                      ? {
                          background: activePalette.gradient,
                          color: '#FFFFFF',
                          boxShadow: activePalette.shadow,
                        }
                      : undefined
                  }
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] leading-snug transition-all text-left ${
                    active
                      ? 'font-bold translate-x-0.5'
                      : allowed
                      ? theme.isDark
                        ? 'font-medium text-slate-200 hover:bg-slate-800/80 hover:text-white cursor-pointer'
                        : 'font-medium text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 cursor-pointer'
                      : 'text-slate-400 cursor-not-allowed opacity-50'
                  }`}
                  title={!allowed ? `Akses dibatasi untuk role ${userRole}` : item.label}
                >
                  <span
                    style={
                      active
                        ? { color: '#FFFFFF' }
                        : allowed
                        ? { color: activePalette.accent }
                        : undefined
                    }
                    className="shrink-0 transition-transform"
                  >
                    {item.icon}
                  </span>
                  <span className="truncate flex-1">{item.label}</span>
                  {item.key === 'chat-admin' && unreadAdminChat > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                        active ? 'bg-white text-violet-700' : 'bg-rose-500 text-white'
                      }`}
                    >
                      {unreadAdminChat}
                    </span>
                  )}
                  {!allowed && (
                    <span className="text-[10px] font-mono opacity-70">Kunci</span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Bottom 3D Gradient Card & Session Controls (stuck at bottom) */}
        <div
          style={{ borderColor: theme.sidebarBorder }}
          className="shrink-0 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] border-t space-y-2"
        >
          {onGoToPublic && (
            <div
              className="rounded-2xl p-3 text-white relative overflow-hidden"
              style={{
                background: theme.gradientHero,
                boxShadow: theme.kpiOrbs[0].shadow,
              }}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center">
                  <Library className="w-3.5 h-3.5 text-white" />
                </span>
                <span className="text-[13px] font-extrabold tracking-tight">Portal Publik OPAC</span>
              </div>
              <p className="text-[11px] text-white/85 leading-snug mb-2.5">
                Katalog online, ruang baca digital &amp; buku tamu.
              </p>
              <button
                type="button"
                onClick={onGoToPublic}
                className="btn-3d w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-bold cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                <span>Buka Portal</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <div
              style={{
                background: theme.surfaceSubtle,
                borderColor: theme.cardBorder,
              }}
              className="flex-1 px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-xs"
            >
              <span style={{ color: theme.textMuted }}>Role</span>
              <span style={{ color: theme.primary }} className="font-bold uppercase text-[11px]">
                {userRole}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className={`px-3 py-1.5 rounded-xl transition-colors text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                theme.isDark
                  ? 'text-rose-300 border-rose-900/60 hover:bg-rose-950/50'
                  : 'text-rose-600 border-rose-200 hover:bg-rose-50'
              }`}
              title="Keluar Sesi"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
