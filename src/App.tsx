import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { db, DatabaseState } from './services/db';
import type { NavItemKey } from './components/Sidebar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { voiceNotifier } from './utils/voiceNotifier';
import { applyDynamicFavicon } from './utils/siteIconHelper';
import { lazyNamed } from './utils/lazyWithRetry';
import { DASHBOARD_THEMES } from './utils/dashboardTheme';
import {
  LayoutDashboard,
  ArrowLeftRight,
  BookOpen,
  UserCheck,
  Menu,
} from 'lucide-react';
import { User, UserRole } from './types';

// Keep public landing view static for instant First Contentful Paint
import { PortalPublikView } from './views/PortalPublikView';

// Resilient code-split lazy shell & views (automatic retry on transient chunk errors)
const Sidebar = lazyNamed(() => import('./components/Sidebar'), 'Sidebar');
const Topbar = lazyNamed(() => import('./components/Topbar'), 'Topbar');
const ChangePasswordModal = lazyNamed(() => import('./components/ChangePasswordModal'), 'ChangePasswordModal');
const VoiceNotificationCenter = lazyNamed(() => import('./components/VoiceNotificationCenter'), 'VoiceNotificationCenter');
const LoginView = lazyNamed(() => import('./views/LoginView'), 'LoginView');
const LayananMandiriView = lazyNamed(() => import('./views/LayananMandiriView'), 'LayananMandiriView');
const DashboardView = lazyNamed(() => import('./views/DashboardView'), 'DashboardView');
const KoleksiView = lazyNamed(() => import('./views/KoleksiView'), 'KoleksiView');
const AnggotaView = lazyNamed(() => import('./views/AnggotaView'), 'AnggotaView');
const SirkulasiView = lazyNamed(() => import('./views/SirkulasiView'), 'SirkulasiView');
const KunjunganView = lazyNamed(() => import('./views/KunjunganView'), 'KunjunganView');
const BarcodeLabelView = lazyNamed(() => import('./views/BarcodeLabelView'), 'BarcodeLabelView');
const KartuAnggotaView = lazyNamed(() => import('./views/KartuAnggotaView'), 'KartuAnggotaView');
const LaporanView = lazyNamed(() => import('./views/LaporanView'), 'LaporanView');
const ImportExportView = lazyNamed(() => import('./views/ImportExportView'), 'ImportExportView');
const PengaturanView = lazyNamed(() => import('./views/PengaturanView'), 'PengaturanView');
const PenggunaView = lazyNamed(() => import('./views/PenggunaView'), 'PenggunaView');
const LogAktivitasView = lazyNamed(() => import('./views/LogAktivitasView'), 'LogAktivitasView');
const GasCodeView = lazyNamed(() => import('./views/GasCodeView'), 'GasCodeView');
const RequestBukuView = lazyNamed(() => import('./views/RequestBukuView'), 'RequestBukuView');
const BebasPustakaView = lazyNamed(() => import('./views/BebasPustakaView'), 'BebasPustakaView');
const StockOpnameView = lazyNamed(() => import('./views/StockOpnameView'), 'StockOpnameView');
const RuangBacaAdminView = lazyNamed(() => import('./views/RuangBacaAdminView'), 'RuangBacaAdminView');
const ChatAdminView = lazyNamed(() => import('./views/ChatAdminView'), 'ChatAdminView');

const PageLoaderFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen = false }) => (
  <div
    className={`w-full flex items-center justify-center ${
      fullScreen ? 'min-h-[100dvh] bg-slate-50' : 'py-20'
    }`}
  >
    <div className="flex flex-col items-center gap-3">
      <div className="w-9 h-9 rounded-full border-[3px] border-blue-200 border-t-blue-600 animate-spin" />
      <p className="text-xs font-semibold text-slate-500">Memuat halaman...</p>
    </div>
  </div>
);

const STALE_REACT_RELOAD_KEY = 'siperpus_stale_react_reload_ts';

function isStaleReactInstanceError(error: Error | null | undefined): boolean {
  const msg = String(error?.message || '');
  return (
    msg.includes('Invalid hook call') ||
    /Cannot read properties of null \(reading '(?:useState|useEffect|useContext|useMemo|useRef|useCallback|useReducer)'\)/.test(
      msg
    )
  );
}

class ViewErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Gagal memuat tampilan halaman.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[SIPERPUS ViewErrorBoundary]', error, info);
    if (typeof window !== 'undefined' && isStaleReactInstanceError(error)) {
      try {
        const lastReload = Number(sessionStorage.getItem(STALE_REACT_RELOAD_KEY) || '0');
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15000) {
          sessionStorage.setItem(STALE_REACT_RELOAD_KEY, String(Date.now()));
          window.location.reload();
        }
      } catch {}
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full py-16 flex items-center justify-center">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Halaman Gagal Ditampilkan</h3>
            <p className="text-xs text-slate-600">
              Terjadi kendala saat menampilkan halaman ini. Data perpustakaan Anda tetap aman.
            </p>
            <p className="text-[11px] font-mono text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 break-words">
              {this.state.message}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onReset?.();
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Muat Ulang Aplikasi
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type AppMode = 'public' | 'login' | 'admin';

export default function App() {
  const [dbState, setDbState] = useState<DatabaseState>(db.getState());
  const [appMode, setAppMode] = useState<AppMode>('public');
  const [currentTab, setCurrentTab] = useState<NavItemKey>('dashboard');
  const tabTransitionClass = 'catalog-enter-fade';
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [preSelectedMemberId, setPreSelectedMemberId] = useState<string | null>(null);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const activeTheme = DASHBOARD_THEMES[0];

  // Subscribe to DB updates & welcome visitor once
  useEffect(() => {
    const unsubscribe = db.subscribe(() => {
      setDbState({ ...db.getState() });
    });
    const timer = setTimeout(() => {
      voiceNotifier.greetWebVisitorOnce(
        db.getState().settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'
      );
    }, 500);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // Dynamically synchronize browser tab favicon & apple touch icon with settings.siteIconUrl
  useEffect(() => {
    applyDynamicFavicon(dbState.settings.siteIconUrl || dbState.settings.logoUrl);
  }, [dbState.settings.siteIconUrl, dbState.settings.logoUrl]);

  const currentUser = dbState.currentUser;
  const userRole = currentUser?.role || 'PETUGAS';

  // Role Permissions Guard for routes/tabs
  useEffect(() => {
    if (userRole === 'PETUGAS') {
      // Petugas (Librarian) has access to book management, member management, circulation, reporting, and visits.
      // Settings (pengaturan, pengguna, logs, import-export, gas-code) are strictly Admin-only.
      const settingsTabs: NavItemKey[] = ['pengaturan', 'pengguna', 'logs', 'import-export', 'gas-code'];
      if (settingsTabs.includes(currentTab)) {
        setCurrentTab('dashboard');
      }
    }
  }, [userRole, currentTab]);

  // Role Switcher
  const handleSwitchUserRole = (targetRole: UserRole) => {
    const userToSwitch = dbState.users.find((u) => u.role === targetRole) || dbState.users[0];
    db.setCurrentUser(userToSwitch);
  };

  const handleLogout = () => {
    db.logout();
    setAppMode('public');
  };

  const pageTitles: Record<NavItemKey, string> = {
    dashboard: 'Dashboard Statistik Perpustakaan',
    koleksi: 'Koleksi Buku & Eksemplar Fisik',
    anggota: 'Data Anggota Perpustakaan',
    sirkulasi: 'Sirkulasi (Peminjaman & Pengembalian)',
    'chat-admin': 'Pusat Layanan Chat & Pesan Pemustaka',
    kunjungan: 'Presensi Kunjungan Pemustaka',
    'ruang-baca': 'Manajemen & Pengaturan Ruang Baca Virtual',
    'request-buku': 'Manajemen Request & Usulan Buku Pemustaka',
    'stock-opname': 'Stock Opname & Inventarisasi Barcode Koleksi',
    'bebas-pustaka': 'Cetak Surat Keterangan Bebas Pustaka Resmi',
    barcode: 'Pencetakan Barcode & Label Buku',
    'kartu-anggota': 'Pencetakan Kartu Tanda Anggota',
    laporan: 'Laporan Sirkulasi & Statistik',
    'import-export': 'Import & Backup Data',
    pengaturan: 'Pengaturan Perpustakaan',
    pengguna: 'Kelola Akun & Hak Akses',
    logs: 'Log Aktivitas Sistem',
    'gas-code': 'Cek Database Google Cloud & Penjelajah Tabel Live',
  };

  // 1. PUBLIC PORTAL (Accessible by everyone)
  if (appMode === 'public') {
    return (
      <>
        <OfflineIndicator />
        <PortalPublikView
          dbState={dbState}
          onGoToLogin={() => {
            db.ensureFullDatabaseLoaded().catch(() => {});
            setAppMode('login');
          }}
          onGoToAdmin={() => {
            db.ensureFullDatabaseLoaded().catch(() => {});
            setAppMode('admin');
          }}
          onGoToPengaturan={() => {
            db.ensureFullDatabaseLoaded().catch(() => {});
            setAppMode('admin');
            setCurrentTab('pengaturan');
          }}
        />
        <Suspense fallback={null}>
          <VoiceNotificationCenter />
        </Suspense>
      </>
    );
  }

  // 2. LOGIN PAGE (For staff/librarian/admin/principal authentication)
  if (appMode === 'login') {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<PageLoaderFallback fullScreen />}>
          <LoginView
            dbState={dbState}
            onLoginSuccess={(user: User) => {
              voiceNotifier.notify({
                type: 'welcome',
                title: `Selamat Datang, ${user.nama}!`,
                message: `Anda berhasil masuk ke Sistem Informasi Perpustakaan SMA Negeri 1 Kudus sebagai ${user.role}.`,
                voiceText: `Selamat datang ${user.nama} di Sistem Informasi Perpustakaan SMA Negeri 1 Kudus.`,
              });
              setAppMode('admin');
            }}
            onBackToPublic={() => setAppMode('public')}
          />
        </Suspense>
        <Suspense fallback={null}>
          <VoiceNotificationCenter />
        </Suspense>
      </>
    );
  }

  // 3. PEMUSTAKA SELF-SERVICE (Siswa, Guru, Tendik, Tamu)
  if (currentUser && ['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(currentUser.role)) {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<PageLoaderFallback fullScreen />}>
          <LayananMandiriView
            dbState={dbState}
            currentUser={currentUser}
            onLogout={handleLogout}
            onGoToPublic={() => setAppMode('public')}
            onSwitchUser={handleSwitchUserRole}
            theme={activeTheme}
          />
        </Suspense>
        <Suspense fallback={null}>
          <VoiceNotificationCenter />
        </Suspense>
      </>
    );
  }

  // 4. ADMIN / LIBRARIAN DASHBOARD AREA
  // Fallback if accessed without user
  if (!currentUser) {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<PageLoaderFallback fullScreen />}>
          <LoginView
            dbState={dbState}
            onLoginSuccess={(user: User) => {
              voiceNotifier.notify({
                type: 'welcome',
                title: `Selamat Datang, ${user.nama}!`,
                message: `Anda berhasil masuk ke Sistem Informasi Perpustakaan SMA Negeri 1 Kudus sebagai ${user.role}.`,
                voiceText: `Selamat datang ${user.nama} di Sistem Informasi Perpustakaan SMA Negeri 1 Kudus.`,
              });
              setAppMode('admin');
            }}
            onBackToPublic={() => setAppMode('public')}
          />
        </Suspense>
        <Suspense fallback={null}>
          <VoiceNotificationCenter />
        </Suspense>
      </>
    );
  }

  return (
    <div
      data-admin-theme={activeTheme.id}
      data-dark={activeTheme.isDark ? 'true' : 'false'}
      style={
        {
          background: activeTheme.canvasStyle,
          '--t3d-card-bg': activeTheme.cardBg,
          '--t3d-card-border': activeTheme.cardBorder,
          '--t3d-card-shadow': activeTheme.cardShadow,
          '--t3d-card-hover-shadow': activeTheme.cardHoverShadow,
          '--t3d-accent': activeTheme.primary,
          '--t3d-accent-soft': activeTheme.primarySoftBg,
        } as React.CSSProperties
      }
      className="min-h-[100dvh] w-full overflow-x-clip flex flex-col transition-colors duration-300"
    >
      <OfflineIndicator />
      <div className="flex-1 flex">
        {/* Sidebar Navigation */}
        <Suspense fallback={null}>
          <Sidebar
            currentTab={currentTab}
            onSelectTab={(tab) => {
              setCurrentTab(tab);
              setPreSelectedMemberId(null);
            }}
            userRole={userRole}
            isMobileOpen={isMobileOpen}
            onCloseMobile={() => setIsMobileOpen(false)}
            onLogout={handleLogout}
            onGoToPublic={() => setAppMode('public')}
            settings={dbState.settings}
            theme={activeTheme}
          />
        </Suspense>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <Suspense fallback={<div className="h-14 border-b border-slate-200/70 bg-white/80" />}>
            <Topbar
              onToggleMobile={() => setIsMobileOpen(!isMobileOpen)}
              currentUser={currentUser}
              settings={dbState.settings}
              onSwitchUser={handleSwitchUserRole}
              users={dbState.users}
              isDemoData={dbState.isDemoData}
              onResetDemo={() => db.resetToDemo()}
              onClearDemo={() => db.clearAllDemoData()}
              pageTitle={pageTitles[currentTab] || 'SIPERPUS SMASA'}
              onGoToPublic={() => setAppMode('public')}
              onOpenDatabaseCheck={() => setCurrentTab('gas-code')}
              onOpenChangePassword={() => setIsChangePasswordOpen(true)}
              theme={activeTheme}
            />
          </Suspense>

          <main className="flex-1 p-3 sm:p-6 lg:p-7 pb-24 lg:pb-7 w-full min-w-0 overflow-x-clip">
            <div key={currentTab} className={`${tabTransitionClass} w-full max-w-[1600px] mx-auto`}>
            <ViewErrorBoundary key={currentTab}>
            <Suspense fallback={<PageLoaderFallback />}>
            {currentTab === 'dashboard' && (
              <DashboardView
                dbState={dbState}
                onNavigate={(tab) => setCurrentTab(tab)}
                theme={activeTheme}
              />
            )}

            {currentTab === 'koleksi' && (
              <KoleksiView
                dbState={dbState}
                onNavigateToBarcode={(barcode) => {
                  setCurrentTab('barcode');
                }}
              />
            )}

            {currentTab === 'anggota' && (
              <AnggotaView
                dbState={dbState}
                onNavigateToPrintCard={(memberId) => {
                  setPreSelectedMemberId(memberId);
                  setCurrentTab('kartu-anggota');
                }}
              />
            )}

            {currentTab === 'sirkulasi' && <SirkulasiView dbState={dbState} />}

            {currentTab === 'chat-admin' && <ChatAdminView currentUser={currentUser} />}

            {currentTab === 'kunjungan' && <KunjunganView dbState={dbState} />}

            {currentTab === 'ruang-baca' && <RuangBacaAdminView dbState={dbState} />}

            {currentTab === 'request-buku' && (
              <RequestBukuView
                dbState={dbState}
                onNavigateToKoleksi={() => setCurrentTab('koleksi')}
              />
            )}

            {currentTab === 'stock-opname' && <StockOpnameView dbState={dbState} />}

            {currentTab === 'bebas-pustaka' && (
              <BebasPustakaView
                dbState={dbState}
                onNavigateToSirkulasi={() => setCurrentTab('sirkulasi')}
              />
            )}

            {currentTab === 'barcode' && <BarcodeLabelView dbState={dbState} />}

            {currentTab === 'kartu-anggota' && (
              <KartuAnggotaView dbState={dbState} preSelectedMemberId={preSelectedMemberId} />
            )}

            {currentTab === 'laporan' && <LaporanView dbState={dbState} />}

            {currentTab === 'import-export' && <ImportExportView dbState={dbState} />}

            {currentTab === 'pengaturan' && <PengaturanView dbState={dbState} />}

            {currentTab === 'pengguna' && <PenggunaView dbState={dbState} />}

            {currentTab === 'logs' && <LogAktivitasView dbState={dbState} />}

            {currentTab === 'gas-code' && <GasCodeView dbState={dbState} />}
            </Suspense>
            </ViewErrorBoundary>
            </div>
          </main>
        </div>
      </div>

      {/* Mobile & Tablet Thumb-Zone Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Navigasi Cepat Perangkat"
        style={{
          background: activeTheme.topbarBg,
          borderColor: activeTheme.topbarBorder,
        }}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl border-t shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.22)] pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-[58px] px-1">
          {[
            { key: 'dashboard' as NavItemKey, label: 'Beranda', icon: LayoutDashboard },
            { key: 'sirkulasi' as NavItemKey, label: 'Sirkulasi', icon: ArrowLeftRight },
            { key: 'koleksi' as NavItemKey, label: 'Koleksi', icon: BookOpen },
            { key: 'kunjungan' as NavItemKey, label: 'Kunjungan', icon: UserCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setCurrentTab(item.key);
                  setPreSelectedMemberId(null);
                  setIsMobileOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{ color: active ? activeTheme.primary : activeTheme.textMuted }}
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer"
              >
                <span
                  style={
                    active
                      ? { background: activeTheme.primarySoftBg, color: activeTheme.primary }
                      : undefined
                  }
                  className="w-9 h-7 rounded-lg flex items-center justify-center transition-colors"
                >
                  <Icon className="w-[19px] h-[19px]" />
                </span>
                <span className={`text-[10px] leading-none tracking-tight ${active ? 'font-extrabold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            style={{ color: isMobileOpen ? activeTheme.primary : activeTheme.textMuted }}
            className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl active:scale-95 transition-transform cursor-pointer"
          >
            <span
              style={
                isMobileOpen
                  ? { background: activeTheme.primarySoftBg, color: activeTheme.primary }
                  : undefined
              }
              className="w-9 h-7 rounded-lg flex items-center justify-center transition-colors"
            >
              <Menu className="w-[19px] h-[19px]" />
            </span>
            <span className={`text-[10px] leading-none tracking-tight ${isMobileOpen ? 'font-extrabold' : 'font-semibold'}`}>
              Menu
            </span>
          </button>
        </div>
      </nav>

      {isChangePasswordOpen && (
        <Suspense fallback={null}>
          <ChangePasswordModal
            isOpen={isChangePasswordOpen}
            onClose={() => setIsChangePasswordOpen(false)}
            user={currentUser}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <VoiceNotificationCenter />
      </Suspense>
    </div>
  );
}

