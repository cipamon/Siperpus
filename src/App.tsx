import React, { useState, useEffect, useRef, useMemo } from 'react';
import { db, DatabaseState } from './services/db';
import { NavItemKey, Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { VoiceNotificationCenter } from './components/VoiceNotificationCenter';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { voiceNotifier } from './utils/voiceNotifier';
import { applyDynamicFavicon } from './utils/siteIconHelper';
import { User, UserRole } from './types';
import { hasPermission } from './utils/permissions';

// Views
import { PortalPublikView } from './views/PortalPublikView';
import { LoginView } from './views/LoginView';
import { DashboardView } from './views/DashboardView';
import { KoleksiView } from './views/KoleksiView';
import { AnggotaView } from './views/AnggotaView';
import { SirkulasiView } from './views/SirkulasiView';
import { KunjunganView } from './views/KunjunganView';
import { KatalogOpacView } from './views/KatalogOpacView';
import { BarcodeLabelView } from './views/BarcodeLabelView';
import { KartuAnggotaView } from './views/KartuAnggotaView';
import { LaporanView } from './views/LaporanView';
import { ImportExportView } from './views/ImportExportView';
import { PengaturanView } from './views/PengaturanView';
import { PenggunaView } from './views/PenggunaView';
import { LogAktivitasView } from './views/LogAktivitasView';
import { TestRunnerView } from './views/TestRunnerView';
import { GasCodeView } from './views/GasCodeView';
import { LayananMandiriView } from './views/LayananMandiriView';
import { RequestBukuView } from './views/RequestBukuView';
import { BebasPustakaView } from './views/BebasPustakaView';
import { StockOpnameView } from './views/StockOpnameView';
import { RuangBacaAdminView } from './views/RuangBacaAdminView';
import { ChatAdminView } from './views/ChatAdminView';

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
        <VoiceNotificationCenter />
      </>
    );
  }

  // 3. PEMUSTAKA SELF-SERVICE (Siswa, Guru, Tendik, Tamu)
  if (currentUser && ['SISWA', 'GURU', 'TENDIK', 'TAMU'].includes(currentUser.role)) {
    return (
      <>
        <OfflineIndicator />
        <LayananMandiriView
          dbState={dbState}
          currentUser={currentUser}
          onLogout={handleLogout}
          onGoToPublic={() => setAppMode('public')}
          onSwitchUser={handleSwitchUserRole}
        />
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

