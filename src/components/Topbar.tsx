import React, { useState, useEffect } from 'react';
import { Menu, ExternalLink, KeyRound, Bell, CheckCircle2, Cloud, RefreshCw } from 'lucide-react';
import { Settings, User, UserRole, ReservasiBuku } from '../types';
import { db } from '../services/db';
import {
  DASHBOARD_THEMES,
  DashboardThemePreset,
} from '../utils/dashboardTheme';
import { getRoleShortLabel } from '../utils/permissions';
import { SyncStatusBadge } from './SyncStatusBadge';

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
  theme?: DashboardThemePreset;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleMobile,
  currentUser,
  settings,
  pageTitle,
  onGoToPublic,
  onOpenChangePassword,
  theme = DASHBOARD_THEMES[0],
}) => {
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState(() => db.getFirestoreSyncStatus());
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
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
    if (isConnectingGoogle) return;
    setIsConnectingGoogle(true);
    try {
      await db.loginWithGoogle();
      setSyncFeedback('Cloud Google berhasil terhubung!');
      setTimeout(() => setSyncFeedback(null), 3500);
    } catch (err: any) {
      setSyncFeedback(err?.message || 'Gagal menghubungkan akun Google');
      setTimeout(() => setSyncFeedback(null), 4000);
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const userRole = currentUser?.role || 'PETUGAS';

  const allReservations: ReservasiBuku[] = db.getState().reservasiBuku || [];
  const readyReservations = allReservations.filter((r) => r.status === 'SIAP_DIAMBIL');

  return (
    <header
      style={{
        background: theme.topbarBg,
        borderColor: theme.topbarBorder,
      }}
      className="sticky top-0 z-30 backdrop-blur-xl border-b pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 pt-safe no-print"
    >
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobile}
          style={{ color: theme.textSecondary }}
          className="lg:hidden min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-500/10 active:scale-95 transition-all cursor-pointer shrink-0"
          aria-label="Buka menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h2
            style={{ color: theme.textPrimary }}
            className="text-[13px] sm:text-base font-extrabold leading-tight truncate"
          >
            {pageTitle}
          </h2>
          <p style={{ color: theme.textMuted }} className="text-[11px] hidden sm:block truncate">
            {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'} ·{' '}
            <span style={{ color: theme.primary }} className="font-semibold">
              {settings.tagline}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        {/* Notifikasi Buku Reservasi Siap Diambil Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsNotificationOpen(!isNotificationOpen);
            }}
            style={
              readyReservations.length === 0
                ? {
                    background: theme.cardBg,
                    borderColor: theme.cardBorder,
                    color: theme.textSecondary,
                  }
                : undefined
            }
            className={`relative min-w-[38px] min-h-[38px] flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer ${
              readyReservations.length > 0
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-300'
                : 'hover:opacity-80'
            }`}
            title={
              readyReservations.length > 0
                ? `${readyReservations.length} Buku Reservasi Siap Diambil!`
                : 'Tidak ada buku reservasi yang menunggu pengambilan'
            }
          >
            <Bell className="w-4 h-4" />
            {readyReservations.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-600 text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-xs">
                {readyReservations.length}
              </span>
            )}
          </button>

          {isNotificationOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-slate-900/20 sm:bg-transparent"
                onClick={() => setIsNotificationOpen(false)}
              />
              <div
                style={{
                  background: theme.cardBg,
                  borderColor: theme.cardBorder,
                  color: theme.textPrimary,
                }}
                className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-auto sm:mt-2 w-auto sm:w-96 rounded-2xl shadow-2xl border p-4 z-50 text-xs"
              >
              <div
                style={{ borderColor: theme.cardBorder }}
                className="flex items-center justify-between pb-2 border-b"
              >
                <span className="font-extrabold flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-emerald-600" />
                  <span>Notifikasi Reservasi Siap Diambil</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-600 font-mono tabular-nums">
                  {readyReservations.length} Buku
                </span>
              </div>

              <div className="mt-3 max-h-64 overflow-y-auto space-y-2">
                {readyReservations.length === 0 ? (
                  <div style={{ color: theme.textMuted }} className="py-6 text-center">
                    Belum ada buku reservasi yang siap diambil saat ini.
                  </div>
                ) : (
                  readyReservations.map((rsv) => (
                    <div
                      key={rsv.id}
                      className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1 text-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <strong className="leading-snug">{rsv.judulBuku}</strong>
                        <span className="text-[10px] font-mono text-emerald-800 font-bold shrink-0">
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
            </>
          )}
        </div>

        {/* Live Portal Content Sync Status (when active) */}
        <SyncStatusBadge compact hideWhenIdle className="hidden lg:inline-flex" />

        {/* Real-time Firestore Autosave Controls */}
        <div className="hidden xl:flex items-center gap-1.5">
          {firestoreStatus.isConnected ? (
            <div className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-700 border border-emerald-500/25 rounded-xl px-2.5 py-1.5 text-[11px]">
              {firestoreStatus.isSyncing || isManualSyncing ? (
                <>
                  <RefreshCw className="w-3 h-3 text-emerald-600 animate-spin" />
                  <span className="font-semibold">Menyimpan...</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-semibold">
                    Cloud Tersinkron
                    {firestoreStatus.lastSyncTime
                      ? ` · ${new Date(firestoreStatus.lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleManualFirestoreSync}
                    className="ml-0.5 p-0.5 hover:bg-emerald-500/20 rounded transition-colors cursor-pointer"
                    title="Simpan ke Cloud Firestore sekarang"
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
              disabled={isConnectingGoogle}
              style={{
                background: theme.primarySoftBg,
                color: theme.primarySoftText,
                borderColor: theme.primaryBorder,
              }}
              className="flex items-center gap-1.5 border rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
              title="Hubungkan akun Google agar data otomatis tersimpan ke Cloud Firestore"
            >
              <Cloud className={`w-3.5 h-3.5 ${isConnectingGoogle ? 'animate-pulse' : ''}`} />
              <span>{isConnectingGoogle ? 'Menghubungkan...' : 'Hubungkan Cloud'}</span>
            </button>
          )}
        </div>

        {syncFeedback && (
          <div className="fixed top-14 right-4 z-50 bg-slate-900 text-white text-xs px-3.5 py-2 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {onGoToPublic && (
          <button
            type="button"
            onClick={onGoToPublic}
            style={{
              background: theme.primarySoftBg,
              color: theme.primarySoftText,
              borderColor: theme.primaryBorder,
            }}
            className="inline-flex items-center gap-1 sm:gap-1.5 min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 border rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Buka tampilan Portal Publik Pemustaka"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Portal</span>
            <span className="hidden sm:inline">Portal Publik</span>
          </button>
        )}

        {onOpenChangePassword && (
          <button
            type="button"
            onClick={onOpenChangePassword}
            style={{
              background: theme.cardBg,
              borderColor: theme.cardBorder,
              color: theme.textSecondary,
            }}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap hover:opacity-85"
            title="Ganti Password & Keamanan Akun"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden lg:inline">Password</span>
          </button>
        )}

        {/* User Profile */}
        <div
          style={{ borderColor: theme.topbarBorder }}
          className="flex items-center gap-2 pl-2 border-l p-0.5"
        >
          <div
            className="orb-3d w-8 h-8 rounded-full text-white flex items-center justify-center font-extrabold text-xs shrink-0"
            style={{
              background: theme.kpiOrbs[0].bg,
              boxShadow: theme.kpiOrbs[0].shadow,
            }}
          >
            {currentUser?.nama.charAt(0) || 'U'}
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div
              style={{ color: theme.textPrimary }}
              className="text-xs font-bold truncate max-w-[120px]"
            >
              {currentUser?.nama || 'Petugas'}
            </div>
            <div style={{ color: theme.textMuted }} className="text-[10px] font-semibold uppercase">
              {getRoleShortLabel(userRole)}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
