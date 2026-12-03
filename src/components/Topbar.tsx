import React, { useState, useEffect } from 'react';
import { Menu, ExternalLink, KeyRound, ShieldCheck, Bell, CheckCircle2, ChevronDown, Cloud, RefreshCw } from 'lucide-react';
import { Settings, User, UserRole, ReservasiBuku } from '../types';
import { PWAInstallButton, KioskFullscreenButton } from './PWAInstallButton';
import { RolePermissionsModal } from './RolePermissionsModal';
import { getRoleDisplayName, getRoleBadgeColor } from '../utils/permissions';
import { db } from '../services/db';

interface TopbarProps {
  onToggleMobile: () => void;
  currentUser: User | null;
  settings: Settings;
  onSwitchUser: (role: UserRole) => void;
  users: User[];
  isDemoData: boolean;
  onResetDemo: () => void;
  onClearDemo: () => void;
  pageTitle: string;
  onGoToPublic?: () => void;
  onOpenDatabaseCheck?: () => void;
  onOpenChangePassword?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleMobile,
  currentUser,
  settings,
  onSwitchUser,
  users,
  pageTitle,
  onGoToPublic,
  onOpenDatabaseCheck,
  onOpenChangePassword,
}) => {
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState(() => db.getFirestoreSyncStatus());
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsub = db.subscribe(() => {
      setFirestoreStatus(db.getFirestoreSyncStatus());
    });
    return () => unsub();
  }, []);

  const handleManualFirestoreSync = async () => {
    setIsManualSyncing(true);
    setSyncFeedback('Menyimpan ke Firestore...');
    try {
      const res = await db.triggerManualFirestoreAutosave();
      setSyncFeedback(res.message);
      setTimeout(() => setSyncFeedback(null), 3500);
    } catch (e: any) {
      setSyncFeedback(e?.message || 'Gagal menyimpan');
      setTimeout(() => setSyncFeedback(null), 3500);
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      await db.loginWithGoogle();
    } catch (err: any) {
      console.warn('Google connect:', err);
    }
  };

  const userRole = currentUser?.role || 'PETUGAS';
  const roleStyle = getRoleBadgeColor(userRole);

  // Active reservations ready for pickup across the library
  const allReservations: ReservasiBuku[] = db.getState().reservasiBuku || [];
  const readyReservations = allReservations.filter((r) => r.status === 'SIAP_DIAMBIL');

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-2.5 flex items-center justify-between no-print shadow-xs">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobile}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
          aria-label="Buka menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <h2 className="text-base font-bold text-slate-900 leading-tight">{pageTitle}</h2>
          <p className="text-[11px] text-slate-500 hidden sm:block">
            {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} •{' '}
            <span className="text-blue-600 font-medium">{settings.tagline}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Role Permissions Matrix Modal Button */}
        <button
          type="button"
          onClick={() => setIsPermissionsModalOpen(true)}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer border border-slate-200"
          title="Lihat Definisi Role & Matriks Izin Akses (Admin, Librarian, Student)"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
          <span>Matriks Hak Akses</span>
        </button>

        {/* Notifikasi Buku Reservasi Siap Diambil Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsNotificationOpen(!isNotificationOpen)}
            className={`relative p-2 rounded-xl transition-all cursor-pointer ${
              readyReservations.length > 0
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-300'
                : 'text-slate-500 hover:bg-slate-100'
            }`}
            title={
              readyReservations.length > 0
                ? `${readyReservations.length} Buku Reservasi Siap Diambil!`
                : 'Tidak ada buku reservasi yang menunggu pengambilan'
            }
          >
            <Bell className={`w-4 h-4 ${readyReservations.length > 0 ? 'text-emerald-600 animate-pulse' : ''}`} />
            {readyReservations.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-600 text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-xs">
                {readyReservations.length}
              </span>
            )}
          </button>

          {/* Notification Dropdown Popover */}
          {isNotificationOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-emerald-600" />
                  <span>Notifikasi Reservasi Siap Diambil</span>
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {readyReservations.length} Buku
                </span>
              </div>

              <div className="mt-3 max-h-64 overflow-y-auto space-y-2">
                {readyReservations.length === 0 ? (
                  <div className="py-6 text-center text-slate-400">
                    Belum ada buku reservasi yang siap diambil saat ini.
                  </div>
                ) : (
                  readyReservations.map((rsv) => (
                    <div
                      key={rsv.id}
                      className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-slate-900 leading-snug">{rsv.judulBuku}</strong>
                        <span className="text-[10px] font-mono bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded font-bold shrink-0">
                          {rsv.barcode || 'TERSEDIA'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Pemesan: <strong className="text-slate-800">{rsv.namaAnggota}</strong> ({rsv.kelas || rsv.jenisAnggota})
                      </div>
                      <div className="text-[10px] text-emerald-800 font-semibold flex items-center justify-between">
                        <span>No: {rsv.nomorReservasi}</span>
                        <span>Batas Ambil: {rsv.batasAmbil || '3 hari'}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Real-time Firestore Autosave Status & Controls */}
        <div className="hidden lg:flex items-center gap-1.5">
          {firestoreStatus.isConnected ? (
            <div className="flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200/80 rounded-xl px-2.5 py-1 text-[11px] shadow-2xs">
              {firestoreStatus.isSyncing || isManualSyncing ? (
                <>
                  <RefreshCw className="w-3 h-3 text-emerald-600 animate-spin" />
                  <span className="font-semibold text-emerald-700">Autosave Firestore...</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-semibold">
                    Autosave Firestore Aktif
                    {firestoreStatus.lastSyncTime
                      ? ` (${new Date(firestoreStatus.lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleManualFirestoreSync}
                    className="ml-1 p-0.5 hover:bg-emerald-200/60 rounded text-emerald-800 transition-colors cursor-pointer"
                    title="Klik untuk Simpan ke Cloud Firestore sekarang"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConnectGoogle}
              className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
              title="Hubungkan akun Google agar seluruh data dan pengaturan otomatis tersimpan ke Cloud Firestore setiap ada perubahan"
            >
              <Cloud className="w-3.5 h-3.5 text-blue-600" />
              <span>Autosave Firestore: Hubungkan Google</span>
            </button>
          )}

          {/* Cloud Database Inspector & Sheet Sync */}
          {onOpenDatabaseCheck && (
            <button
              type="button"
              onClick={onOpenDatabaseCheck}
              className="flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-[11px] font-bold transition-colors cursor-pointer"
              title="Buka Pusat Status & Cek Shard Firestore"
            >
              <span>Cek Shard</span>
            </button>
          )}
        </div>

        {/* Sync Feedback Toast */}
        {syncFeedback && (
          <div className="fixed top-14 right-4 z-50 bg-slate-900 text-white text-xs px-3.5 py-2 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {/* Link to Public Portal */}
        {onGoToPublic && (
          <button
            onClick={onGoToPublic}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
            title="Buka tampilan Portal Publik Pemustaka"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">Portal Publik</span>
          </button>
        )}

        {/* Change Password Button */}
        {onOpenChangePassword && (
          <button
            type="button"
            onClick={onOpenChangePassword}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
            title="Ganti Password & Keamanan Akun"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden lg:inline">Ganti Password</span>
          </button>
        )}

        {/* User Role Switcher & Badge */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsRoleDropdownOpen(!isRoleDropdownOpen)}
            className="flex items-center gap-2 pl-2 border-l border-slate-200 hover:bg-slate-50 p-1 rounded-xl transition-all cursor-pointer"
            title="Klik untuk beralih peran (Admin, Librarian, Student)"
          >
            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs border border-blue-200 shrink-0">
              {currentUser?.nama.charAt(0) || 'U'}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-bold text-slate-800 truncate max-w-[120px]">
                {currentUser?.nama || 'Petugas'}
              </div>
              <div className="flex items-center gap-1">
                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded border ${roleStyle.bg} ${roleStyle.border}`}>
                  {userRole}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </div>
            </div>
          </button>

          {/* Quick Role Switcher Dropdown */}
          {isRoleDropdownOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-slate-100">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Beralih Role Akun (Testing Akses):
                </span>
                <span className="text-xs font-bold text-slate-800">
                  {currentUser?.nama} ({userRole})
                </span>
              </div>

              <div className="py-1 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onSwitchUser('ADMIN');
                    setIsRoleDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer ${
                    userRole === 'ADMIN' ? 'bg-rose-50 text-rose-900 font-bold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <span>🛡️</span>
                      <span>Admin (Full Access)</span>
                    </div>
                    <div className="text-[10px] text-slate-500">Semua fitur termasuk Pengaturan & Akun</div>
                  </div>
                  {userRole === 'ADMIN' && <CheckCircle2 className="w-4 h-4 text-rose-600 shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSwitchUser('PETUGAS');
                    setIsRoleDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer ${
                    userRole === 'PETUGAS' ? 'bg-indigo-50 text-indigo-900 font-bold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <span>⚡</span>
                      <span>Librarian (Pustakawan)</span>
                    </div>
                    <div className="text-[10px] text-slate-500">Koleksi, Anggota, Sirkulasi, Laporan</div>
                  </div>
                  {userRole === 'PETUGAS' && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSwitchUser('SISWA');
                    setIsRoleDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer ${
                    userRole === 'SISWA' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <span>🎓</span>
                      <span>Student (Siswa)</span>
                    </div>
                    <div className="text-[10px] text-slate-500">Katalog OPAC, Reservasi Buku, Mandiri</div>
                  </div>
                  {userRole === 'SISWA' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsRoleDropdownOpen(false);
                    setIsPermissionsModalOpen(true);
                  }}
                  className="w-full text-center py-1.5 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  Lihat Rincian Hak Akses Lengkap →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Role Permissions Matrix Modal */}
      <RolePermissionsModal
        isOpen={isPermissionsModalOpen}
        onClose={() => setIsPermissionsModalOpen(false)}
        currentRole={userRole}
        onSwitchRole={(role) => onSwitchUser(role)}
      />
    </header>
  );
};
