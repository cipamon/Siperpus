import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  FolderPlus,
  RefreshCw,
  Upload,
  ExternalLink,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  FileCode,
  BookOpen,
  Database,
  File,
  LogOut,
  Loader2,
} from 'lucide-react';
import { Settings } from '../types';
import { db } from '../services/db';
import {
  auth,
  connectGoogleDriveAccount,
  clearGoogleDriveAccessToken,
  hasGoogleDriveAccessToken,
  subscribeGoogleDriveToken,
} from '../services/firebaseClient';
import {
  ALL_DRIVE_SUBFOLDERS,
  DEFAULT_GOOGLE_DRIVE_FOLDER_ID,
  DEFAULT_GOOGLE_DRIVE_FOLDER_URL,
  DriveFileSummary,
  DriveFolderCategory,
  DriveFolderOverview,
  backupDatabaseJsonToDrive,
  deleteDriveFile,
  ensureAllDriveSubfolders,
  formatDriveFileSize,
  listDriveRootOverview,
  parseDriveFolderId,
  uploadFileToGoogleDrive,
} from '../services/googleDriveStorage';
import { ConfirmModal } from './ConfirmModal';

interface GoogleDriveBackupPanelProps {
  settings: Settings;
  onUpdateSettings: (partial: Partial<Settings>) => void;
}

function getCategoryIcon(category?: string) {
  switch (category) {
    case 'Foto':
      return <ImageIcon className="w-4 h-4 text-emerald-400" />;
    case 'Buku':
      return <BookOpen className="w-4 h-4 text-sky-400" />;
    case 'PDF':
      return <FileText className="w-4 h-4 text-rose-400" />;
    case 'Spreadsheet':
      return <FileSpreadsheet className="w-4 h-4 text-lime-400" />;
    case 'Doc':
      return <FileText className="w-4 h-4 text-blue-400" />;
    case 'HTML':
      return <FileCode className="w-4 h-4 text-teal-400" />;
    case 'Backup':
      return <Database className="w-4 h-4 text-amber-400" />;
    default:
      return <File className="w-4 h-4 text-slate-300" />;
  }
}

export const GoogleDriveBackupPanel: React.FC<GoogleDriveBackupPanelProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const configuredFolderUrl =
    settings.googleDriveFolderUrl || DEFAULT_GOOGLE_DRIVE_FOLDER_URL;
  const configuredFolderId = parseDriveFolderId(
    settings.googleDriveFolderId || configuredFolderUrl || DEFAULT_GOOGLE_DRIVE_FOLDER_ID
  );

  const [folderInput, setFolderInput] = useState(configuredFolderUrl);
  const [hasDriveToken, setHasDriveToken] = useState(hasGoogleDriveAccessToken());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingOverview, setIsLoadingOverview] = useState(false);
  const [isSettingUpFolders, setIsSettingUpFolders] = useState(false);
  const [isBackingUpNow, setIsBackingUpNow] = useState(false);
  const [isUploadingManual, setIsUploadingManual] = useState(false);
  const [overview, setOverview] = useState<DriveFolderOverview | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DriveFileSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const manualFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFolderInput(settings.googleDriveFolderUrl || DEFAULT_GOOGLE_DRIVE_FOLDER_URL);
  }, [settings.googleDriveFolderUrl]);

  useEffect(() => {
    return subscribeGoogleDriveToken((active) => {
      setHasDriveToken(active);
      if (!active) {
        setOverview(null);
      }
    });
  }, []);

  const loadOverview = useCallback(
    async (folderIdOverride?: string) => {
      const targetId = parseDriveFolderId(folderIdOverride || configuredFolderId);
      setIsLoadingOverview(true);
      try {
        const data = await listDriveRootOverview(targetId);
        setOverview(data);
        if (data.error) {
          setNotice({ type: 'error', text: data.error });
        }
      } catch (err: any) {
        setNotice({ type: 'error', text: err?.message || 'Gagal membaca folder Google Drive.' });
      } finally {
        setIsLoadingOverview(false);
      }
    },
    [configuredFolderId]
  );

  useEffect(() => {
    if (hasDriveToken) {
      loadOverview(configuredFolderId);
    }
  }, [hasDriveToken, configuredFolderId, loadOverview]);

  const handleConnectGoogleDrive = async () => {
    setIsConnecting(true);
    setNotice(null);
    try {
      const { user } = await connectGoogleDriveAccount();
      setHasDriveToken(true);
      setNotice({
        type: 'success',
        text: `Google Drive berhasil terhubung dengan akun ${user.email || 'Google'}.`,
      });
      await loadOverview(configuredFolderId);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Gagal menghubungkan Google Drive. Izinkan popup lalu coba lagi.',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectDrive = () => {
    clearGoogleDriveAccessToken();
    setOverview(null);
    setNotice({
      type: 'info',
      text: 'Koneksi sesi Google Drive diputuskan. Klik Sign in with Google untuk menghubungkan kembali.',
    });
  };

  const handleSaveFolderConfig = async () => {
    const trimmed = folderInput.trim() || DEFAULT_GOOGLE_DRIVE_FOLDER_URL;
    const nextId = parseDriveFolderId(trimmed);
    const nextUrl = trimmed.includes('drive.google.com')
      ? trimmed
      : `https://drive.google.com/drive/folders/${nextId}`;
    onUpdateSettings({
      googleDriveFolderId: nextId,
      googleDriveFolderUrl: nextUrl,
    });
    await db.updateSettings({
      googleDriveFolderId: nextId,
      googleDriveFolderUrl: nextUrl,
    });
    setNotice({
      type: 'success',
      text: `Folder utama Google Drive disimpan (${nextId}).`,
    });
    if (hasDriveToken) {
      await loadOverview(nextId);
    }
  };

  const handleEnsureSubfolders = async () => {
    setIsSettingUpFolders(true);
    setNotice(null);
    try {
      await ensureAllDriveSubfolders(configuredFolderId);
      setNotice({
        type: 'success',
        text: `Semua subfolder (${ALL_DRIVE_SUBFOLDERS.join(', ')}) siap digunakan di Google Drive.`,
      });
      await loadOverview(configuredFolderId);
    } catch (err: any) {
      if (err?.message === 'NEEDS_REAUTH') {
        setHasDriveToken(false);
        setNotice({ type: 'error', text: 'Sesi Google Drive berakhir. Silakan masuk ulang dengan Google.' });
      } else {
        setNotice({ type: 'error', text: err?.message || 'Gagal menyiapkan subfolder di Google Drive.' });
      }
    } finally {
      setIsSettingUpFolders(false);
    }
  };

  const handleManualDatabaseBackup = async () => {
    setIsBackingUpNow(true);
    setNotice(null);
    try {
      const fullPayload = {
        app: 'SIPERPUS SMA Negeri 1 Kudus',
        exportedAt: new Date().toISOString(),
        data: db.getState(),
      };
      const uploaded = await backupDatabaseJsonToDrive(
        JSON.stringify(fullPayload, null, 2),
        configuredFolderId
      );
      const nowIso = new Date().toISOString();
      onUpdateSettings({
        googleDriveLastSyncAt: nowIso,
        googleDriveLastBackupFile: uploaded.name,
        googleDriveLastBackupFileId: uploaded.id,
      });
      await db.updateSettings({
        googleDriveLastSyncAt: nowIso,
        googleDriveLastBackupFile: uploaded.name,
        googleDriveLastBackupFileId: uploaded.id,
      });
      setNotice({
        type: 'success',
        text: `Backup database "${uploaded.name}" berhasil disimpan ke subfolder Backup di Google Drive.`,
      });
      await loadOverview(configuredFolderId);
    } catch (err: any) {
      if (err?.message === 'NEEDS_REAUTH') {
        setHasDriveToken(false);
        setNotice({ type: 'error', text: 'Sesi Google Drive berakhir. Silakan masuk ulang dengan Google.' });
      } else {
        setNotice({ type: 'error', text: err?.message || 'Gagal mencadangkan database ke Google Drive.' });
      }
    } finally {
      setIsBackingUpNow(false);
    }
  };

  const handleManualFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingManual(true);
    setNotice(null);
    try {
      const uploadedNames: string[] = [];
      for (const file of files) {
        const res = await uploadFileToGoogleDrive({
          file,
          fileName: file.name,
          mimeType: file.type,
          rootFolderId: configuredFolderId,
          autoOrganize: settings.googleDriveAutoOrganize !== false,
          makePublicReadable: true,
        });
        uploadedNames.push(`${res.name} → ${res.category}/`);
      }
      const nowIso = new Date().toISOString();
      onUpdateSettings({ googleDriveLastSyncAt: nowIso });
      await db.updateSettings({ googleDriveLastSyncAt: nowIso });
      setNotice({
        type: 'success',
        text: `Berhasil mengunggah ${uploadedNames.length} file ke Google Drive: ${uploadedNames.join(', ')}.`,
      });
      await loadOverview(configuredFolderId);
    } catch (err: any) {
      if (err?.message === 'NEEDS_REAUTH') {
        setHasDriveToken(false);
        setNotice({ type: 'error', text: 'Sesi Google Drive berakhir. Silakan masuk ulang dengan Google.' });
      } else {
        setNotice({ type: 'error', text: err?.message || 'Gagal mengunggah file ke Google Drive.' });
      }
    } finally {
      setIsUploadingManual(false);
      if (manualFileInputRef.current) manualFileInputRef.current.value = '';
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setIsDeleting(true);
    try {
      await deleteDriveFile(target.id);
      setPendingDelete(null);
      setNotice({
        type: 'success',
        text: `File "${target.name}" berhasil dihapus dari Google Drive.`,
      });
      await loadOverview(configuredFolderId);
    } catch (err: any) {
      setPendingDelete(null);
      if (err?.message === 'NEEDS_REAUTH') {
        setHasDriveToken(false);
        setNotice({ type: 'error', text: 'Sesi Google Drive berakhir. Silakan masuk ulang dengan Google.' });
      } else {
        setNotice({ type: 'error', text: err?.message || 'Gagal menghapus file di Google Drive.' });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const autoBackupEnabled = settings.googleDriveAutoBackup !== false;
  const autoOrganizeEnabled = settings.googleDriveAutoOrganize !== false;

  return (
    <div className="bg-gradient-to-br from-slate-900 via-emerald-950/80 to-slate-900 border border-emerald-500/30 rounded-3xl p-6 text-white shadow-xl space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-emerald-500/20 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-emerald-400" />
            <h3 className="font-black text-base tracking-wide text-white">
              Penyimpanan &amp; Auto-Backup Google Drive
            </h3>
          </div>
          <p className="text-slate-300 text-xs mt-1">
            Simpan file unggahan secara otomatis ke subfolder Google Drive sesuai jenis file (Foto, Buku, PDF, Spreadsheet, Doc, HTML, Backup) untuk meringankan beban web.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasDriveToken ? (
            <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>DRIVE TERHUBUNG</span>
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>PERLU KONEKSI GOOGLE</span>
            </span>
          )}
        </div>
      </div>

      {/* Folder Utama Configuration */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-slate-200">
          Folder Utama Google Drive
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={folderInput}
            onChange={(e) => setFolderInput(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
            className="flex-1 px-3.5 py-2.5 bg-slate-950/60 border border-white/15 rounded-xl text-xs text-white font-mono placeholder:text-slate-500 focus:outline-emerald-400"
          />
          <button
            type="button"
            onClick={handleSaveFolderConfig}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shrink-0"
          >
            Simpan Folder
          </button>
          <a
            href={`https://drive.google.com/drive/folders/${configuredFolderId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-xl text-xs font-bold transition-colors shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka Folder</span>
          </a>
        </div>
      </div>

      {/* Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition-colors">
          <input
            type="checkbox"
            checked={autoBackupEnabled}
            onChange={(e) => {
              const val = e.target.checked;
              onUpdateSettings({ googleDriveAutoBackup: val });
              db.updateSettings({ googleDriveAutoBackup: val });
            }}
            className="mt-0.5 rounded accent-emerald-500"
          />
          <div>
            <div className="font-bold text-white">Auto-Backup Database ke Drive</div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              Otomatis mencadangkan snapshot database (.json) ke subfolder <strong>Backup/</strong> saat ada perubahan data.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition-colors">
          <input
            type="checkbox"
            checked={autoOrganizeEnabled}
            onChange={(e) => {
              const val = e.target.checked;
              onUpdateSettings({ googleDriveAutoOrganize: val });
              db.updateSettings({ googleDriveAutoOrganize: val });
            }}
            className="mt-0.5 rounded accent-emerald-500"
          />
          <div>
            <div className="font-bold text-white">Klasifikasi Otomatis Subfolder</div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              Mengelompokkan unggahan ke folder <strong>Foto</strong>, <strong>Buku</strong>, <strong>PDF</strong>, <strong>Spreadsheet</strong>, <strong>Doc</strong>, <strong>HTML</strong>, <strong>Backup</strong>, atau <strong>Lainnya</strong>.
            </div>
          </div>
        </label>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
            notice.type === 'success'
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
              : notice.type === 'error'
              ? 'bg-rose-500/20 border-rose-400/40 text-rose-100'
              : 'bg-sky-500/20 border-sky-400/40 text-sky-100'
          }`}
        >
          {notice.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Signed-Out State with Official-Style "Sign in with Google" Button */}
      {!hasDriveToken ? (
        <div className="p-5 rounded-2xl bg-white/5 border border-white/15 flex flex-col items-center text-center gap-3">
          <p className="text-xs text-slate-200 max-w-lg leading-relaxed">
            Hubungkan akun Google Anda untuk mengaktifkan penyimpanan langsung, pembuatan subfolder otomatis, dan pencadangan real-time ke folder Google Drive di atas. File unggahan baru akan dialihkan langsung ke Drive agar kapasitas web tetap ringan.
          </p>
          <button
            type="button"
            onClick={handleConnectGoogleDrive}
            disabled={isConnecting}
            className="gsi-material-button inline-flex items-center gap-3 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 rounded-full border border-slate-300 shadow-md text-xs font-semibold cursor-pointer disabled:opacity-60 transition-all"
          >
            <div className="w-4 h-4 shrink-0">
              <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            </div>
            <span>{isConnecting ? 'Menghubungkan...' : 'Sign in with Google'}</span>
          </button>
          {settings.googleDriveLastSyncAt && (
            <p className="text-[11px] text-slate-400">
              Pencadangan terakhir: {new Date(settings.googleDriveLastSyncAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
              {settings.googleDriveLastBackupFile ? ` (${settings.googleDriveLastBackupFile})` : ''}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleEnsureSubfolders}
              disabled={isSettingUpFolders}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              {isSettingUpFolders ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderPlus className="w-3.5 h-3.5" />}
              <span>Siapkan Subfolder Otomatis</span>
            </button>

            <button
              type="button"
              onClick={handleManualDatabaseBackup}
              disabled={isBackingUpNow}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              {isBackingUpNow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              <span>Backup Database Sekarang</span>
            </button>

            <input
              ref={manualFileInputRef}
              type="file"
              multiple
              onChange={handleManualFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => manualFileInputRef.current?.click()}
              disabled={isUploadingManual}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 disabled:opacity-60 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              {isUploadingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Unggah File ke Drive</span>
            </button>

            <button
              type="button"
              onClick={() => loadOverview(configuredFolderId)}
              disabled={isLoadingOverview}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOverview ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>

            <button
              type="button"
              onClick={handleDisconnectDrive}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Putuskan Sesi</span>
            </button>
          </div>

          {/* Account & Sync Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3">
              <div className="text-slate-400">Akun Google Aktif</div>
              <div className="font-bold text-white truncate mt-0.5">{auth.currentUser?.email || 'Terhubung'}</div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3">
              <div className="text-slate-400">Folder Utama</div>
              <div className="font-bold text-emerald-300 truncate mt-0.5">
                {overview?.rootFolderName || configuredFolderId}
              </div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3">
              <div className="text-slate-400">Cadangan Terakhir</div>
              <div className="font-bold text-white truncate mt-0.5">
                {settings.googleDriveLastSyncAt
                  ? new Date(settings.googleDriveLastSyncAt).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : 'Belum ada cadangan'}
              </div>
            </div>
          </div>

          {/* Live Subfolders */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-200">Subfolder di Google Drive</div>
            {isLoadingOverview ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 rounded-xl bg-white/10 animate-pulse" />
                ))}
              </div>
            ) : overview?.subfolders && overview.subfolders.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {overview.subfolders.map((sf) => (
                  <a
                    key={sf.id}
                    href={sf.webViewLink || `https://drive.google.com/drive/folders/${sf.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                  >
                    {getCategoryIcon(sf.name as DriveFolderCategory)}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{sf.name}</div>
                      <div className="text-[10px] text-slate-400">{sf.fileCount} file</div>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Belum ada subfolder di folder ini. Klik &quot;Siapkan Subfolder Otomatis&quot; untuk membuatnya.</span>
              </div>
            )}
          </div>

          {/* Live Recent Files */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-200">File Terbaru di Google Drive</div>
            {isLoadingOverview ? (
              <div className="space-y-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-11 rounded-xl bg-white/10 animate-pulse" />
                ))}
              </div>
            ) : overview?.recentFiles && overview.recentFiles.length > 0 ? (
              <div className="max-h-64 overflow-y-auto divide-y divide-white/10 rounded-2xl border border-white/10 bg-slate-950/40">
                {overview.recentFiles.map((file) => (
                  <div key={file.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {getCategoryIcon(file.category)}
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{file.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {file.category || 'Lainnya'} • {formatDriveFileSize(file.size)}
                          {file.modifiedTime
                            ? ` • ${new Date(file.modifiedTime).toLocaleDateString('id-ID')}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                        title="Buka di Google Drive"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(file)}
                        className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-200 cursor-pointer"
                        title="Hapus file dari Google Drive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-400">
                Belum ada file tersimpan di folder Google Drive ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory confirmation modal before deleting any user file from Google Drive */}
      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Hapus File dari Google Drive?"
        message={
          pendingDelete ? (
            <>
              Anda yakin ingin menghapus file <strong>&quot;{pendingDelete.name}&quot;</strong> dari folder Google Drive? Tindakan ini tidak dapat dibatalkan.
            </>
          ) : (
            ''
          )
        }
        confirmText={isDeleting ? 'Menghapus...' : 'Ya, Hapus dari Drive'}
        cancelText="Batal"
        isDanger
        onConfirm={handleConfirmDeleteFile}
        onClose={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
      />
    </div>
  );
};
