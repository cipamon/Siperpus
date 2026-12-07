import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { db, DatabaseState } from './services/db';
import { NavItemKey, Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { VoiceNotificationCenter } from './components/VoiceNotificationCenter';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { voiceNotifier } from './utils/voiceNotifier';
import { applyDynamicFavicon } from './utils/siteIconHelper';
import { User, UserRole } from './types';

// Eagerly load Public Portal for instant first paint; lazy-load all other views on demand
import { PortalPublikView } from './views/PortalPublikView';

const LoginView = lazy(() => import('./views/LoginView').then((m) => ({ default: m.LoginView })));
const DashboardView = lazy(() => import('./views/DashboardView').then((m) => ({ default: m.DashboardView })));
const KoleksiView = lazy(() => import('./views/KoleksiView').then((m) => ({ default: m.KoleksiView })));
const AnggotaView = lazy(() => import('./views/AnggotaView').then((m) => ({ default: m.AnggotaView })));
const SirkulasiView = lazy(() => import('./views/SirkulasiView').then((m) => ({ default: m.SirkulasiView })));
const KunjunganView = lazy(() => import('./views/KunjunganView').then((m) => ({ default: m.KunjunganView })));
const KatalogOpacView = lazy(() => import('./views/KatalogOpacView').then((m) => ({ default: m.KatalogOpacView })));
const BarcodeLabelView = lazy(() => import('./views/BarcodeLabelView').then((m) => ({ default: m.BarcodeLabelView })));
const KartuAnggotaView = lazy(() => import('./views/KartuAnggotaView').then((m) => ({ default: m.KartuAnggotaView })));
const LaporanView = lazy(() => import('./views/LaporanView').then((m) => ({ default: m.LaporanView })));
const ImportExportView = lazy(() => import('./views/ImportExportView').then((m) => ({ default: m.ImportExportView })));
const PengaturanView = lazy(() => import('./views/PengaturanView').then((m) => ({ default: m.PengaturanView })));
const PenggunaView = lazy(() => import('./views/PenggunaView').then((m) => ({ default: m.PenggunaView })));
const LogAktivitasView = lazy(() => import('./views/LogAktivitasView').then((m) => ({ default: m.LogAktivitasView })));
const TestRunnerView = lazy(() => import('./views/TestRunnerView').then((m) => ({ default: m.TestRunnerView })));
const GasCodeView = lazy(() => import('./views/GasCodeView').then((m) => ({ default: m.GasCodeView })));
const LayananMandiriView = lazy(() => import('./views/LayananMandiriView').then((m) => ({ default: m.LayananMandiriView })));
const RequestBukuView = lazy(() => import('./views/RequestBukuView').then((m) => ({ default: m.RequestBukuView })));
const BebasPustakaView = lazy(() => import('./views/BebasPustakaView').then((m) => ({ default: m.BebasPustakaView })));
const StockOpnameView = lazy(() => import('./views/StockOpnameView').then((m) => ({ default: m.StockOpnameView })));
const RuangBacaAdminView = lazy(() => import('./views/RuangBacaAdminView').then((m) => ({ default: m.RuangBacaAdminView })));
const ChatAdminView = lazy(() => import('./views/ChatAdminView').then((m) => ({ default: m.ChatAdminView })));

const ViewLoader: React.FC = () => (
  <div className="w-full py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
    <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-medium">Memuat halaman...</span>
  </div>
);

type AppMode = 'public' | 'login' | 'admin';

export default function App() {
  const [dbState, setDbState] = useState<DatabaseState>(db.getState());
  const [appMode, setAppMode] = useState<AppMode>('public');
  const [currentTab, setCurrentTab] = useState<NavItemKey>('dashboard');
  const prevTabRef = useRef<NavItemKey>('dashboard');
  const tabTransitionClass = useMemo(() => {
    const prev = prevTabRef.current;
    if (prev === currentTab) return 'catalog-enter-fade';
    if (prev === 'katalog' && currentTab === 'ruang-baca') return 'catalog-enter-from-right';
    if (prev === 'ruang-baca' && currentTab === 'katalog') return 'catalog-enter-from-left';
    return 'catalog-enter-fade';
  }, [currentTab]);

  useEffect(() => {
    prevTabRef.current = currentTab;
  }, [currentTab]);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [preSelectedMemberId, setPreSelectedMemberId] = useState<string | null>(null);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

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
      // Settings (pengaturan, pengguna, logs, import-export, test-runner, gas-code) are strictly Admin-only.
      const settingsTabs: NavItemKey[] = ['pengaturan', 'pengguna', 'logs', 'import-export', 'test-runner', 'gas-code'];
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
    katalog: 'Katalog Publik OPAC',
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
    'test-runner': 'Pengujian Otomatis 20 Skenario',
    'gas-code': 'Cek Database Google Cloud & Penjelajah Tabel Live',
  };

  // 1. PUBLIC PORTAL (Accessible by everyone)
  if (appMode === 'public') {
    return (
      <>
        <OfflineIndicator />
        <PortalPublikView
          dbState={dbState}
          onGoToLogin={() => setAppMode('login')}
          onGoToAdmin={() => setAppMode('admin')}
          onGoToPengaturan={() => {
            setAppMode('admin');
            setCurrentTab('pengaturan');
          }}
        />
        <VoiceNotificationCenter />
      </>
    );
  }

  // 2. LOGIN PAGE (For staff/librarian/admin/principal authentication)
  if (appMode === 'login') {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<ViewLoader />}>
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
        <VoiceNotificationCenter />
      </>
    );
  }

  // 3. PEMUSTAKA SELF-SERVICE (Siswa, Guru, Tendik, Tamu)
  if (currentUser && ['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(currentUser.role)) {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<ViewLoader />}>
          <LayananMandiriView
            dbState={dbState}
            currentUser={currentUser}
            onLogout={handleLogout}
            onGoToPublic={() => setAppMode('public')}
            onSwitchUser={handleSwitchUserRole}
          />
        </Suspense>
        <VoiceNotificationCenter />
      </>
    );
  }

  // 4. ADMIN / LIBRARIAN DASHBOARD AREA
  // Fallback if accessed without user
  if (!currentUser) {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<ViewLoader />}>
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
        <VoiceNotificationCenter />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-slate-50 flex flex-col">
      <OfflineIndicator />
      <div className="flex-1 flex">
        {/* Sidebar Navigation */}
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
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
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
          />

          <main className="flex-1 p-3.5 sm:p-6 lg:p-7 w-full min-w-0 overflow-x-clip">
            <div key={currentTab} className={`${tabTransitionClass} w-full max-w-[1600px] mx-auto`}>
            <Suspense fallback={<ViewLoader />}>
            {currentTab === 'dashboard' && (
              <DashboardView dbState={dbState} onNavigate={(tab) => setCurrentTab(tab)} />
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

            {currentTab === 'katalog' && <KatalogOpacView dbState={dbState} />}

            {currentTab === 'ruang-baca' && <RuangBacaAdminView dbState={dbState} />}

            {currentTab === 'request-buku' && (
              <RequestBukuView
                dbState={dbState}
                onNavigateToKoleksi={() => setCurrentTab('koleksi')}
              />
            )}

            {currentTab === 'stock-opname' && <StockOpnameView dbState={dbState} />}

            {currentTab === 'bebas-pustaka' && <BebasPustakaView dbState={dbState} />}

            {currentTab === 'barcode' && <BarcodeLabelView dbState={dbState} />}

            {currentTab === 'kartu-anggota' && (
              <KartuAnggotaView dbState={dbState} preSelectedMemberId={preSelectedMemberId} />
            )}

            {currentTab === 'laporan' && <LaporanView dbState={dbState} />}

            {currentTab === 'import-export' && <ImportExportView dbState={dbState} />}

            {currentTab === 'pengaturan' && <PengaturanView dbState={dbState} />}

            {currentTab === 'pengguna' && <PenggunaView dbState={dbState} />}

            {currentTab === 'logs' && <LogAktivitasView dbState={dbState} />}

            {currentTab === 'test-runner' && <TestRunnerView />}

            {currentTab === 'gas-code' && <GasCodeView dbState={dbState} />}
            </Suspense>
            </div>
          </main>
        </div>
      </div>

      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        user={currentUser}
      />

      <VoiceNotificationCenter />
    </div>
  );
}

