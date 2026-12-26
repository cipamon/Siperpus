import React, { useEffect, useState } from 'react';
import {
  Loader2,
  Check,
  CloudCheck,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { db } from '../services/db';
import type { PortalContentSyncStatus } from '../types';

interface SyncStatusBadgeProps {
  compact?: boolean;
  onDark?: boolean;
  className?: string;
  hideWhenIdle?: boolean;
}

function formatSyncTime(ts: number | null | undefined): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  compact = false,
  onDark = false,
  className = '',
  hideWhenIdle = false,
}) => {
  const [status, setStatus] = useState<PortalContentSyncStatus>(() =>
    db.getPortalSyncStatus()
  );
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const syncNow = () => setStatus(db.getPortalSyncStatus());
    syncNow();
    const unsub = db.subscribe(syncNow);
    return () => unsub();
  }, []);

  if (hideWhenIdle && status.state === 'idle') {
    return null;
  }

  const timeLabel = formatSyncTime(status.updatedAt);

  const handleRetry = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRetrying(true);
    try {
      await db.pullPortalContentFromServer();
    } finally {
      setIsRetrying(false);
    }
  };

  let icon: React.ReactNode;
  let label: string;
  let toneClass: string;

  switch (status.state) {
    case 'saving':
      icon = <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />;
      label = compact ? 'Sedang menyimpan' : 'Sedang menyimpan...';
      toneClass = onDark
        ? 'bg-sky-400/20 text-sky-50 border-sky-300/35'
        : 'bg-blue-50 text-blue-700 border-blue-200';
      break;
    case 'saved':
      icon = <Check className="w-3.5 h-3.5 shrink-0" />;
      label = 'Tersimpan';
      toneClass = onDark
        ? 'bg-emerald-400/20 text-emerald-50 border-emerald-300/35'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
      break;
    case 'synced':
      icon = <CloudCheck className="w-3.5 h-3.5 shrink-0" />;
      label = compact ? 'Berhasil disinkronkan' : 'Berhasil disinkronkan';
      toneClass = onDark
        ? 'bg-emerald-400/22 text-emerald-50 border-emerald-300/40'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
      break;
    case 'conflict':
      icon = <AlertTriangle className="w-3.5 h-3.5 shrink-0" />;
      label = compact ? 'Konflik digabung' : status.message || 'Konflik digabung otomatis';
      toneClass = onDark
        ? 'bg-amber-400/25 text-amber-50 border-amber-300/45'
        : 'bg-amber-50 text-amber-800 border-amber-200';
      break;
    case 'error':
      icon = <AlertCircle className="w-3.5 h-3.5 shrink-0" />;
      label = compact ? 'Gagal menyimpan' : status.message || 'Gagal menyimpan';
      toneClass = onDark
        ? 'bg-rose-500/30 text-rose-50 border-rose-300/45'
        : 'bg-rose-50 text-rose-700 border-rose-200';
      break;
    default:
      icon = <CloudCheck className="w-3.5 h-3.5 shrink-0 opacity-85" />;
      label = compact ? 'Tersinkron' : 'Berhasil disinkronkan';
      toneClass = onDark
        ? 'bg-white/12 text-blue-50 border-white/20'
        : 'bg-slate-50 text-slate-600 border-slate-200';
      break;
  }

  const tooltip = [
    status.message || label,
    timeLabel ? `Diperbarui ${timeLabel}` : '',
    status.updatedBy ? `oleh ${status.updatedBy}` : '',
    status.revision ? `(Rev #${status.revision})` : '',
    status.state === 'synced' && !status.cloudSynced
      ? '· Tersimpan di server & tab aktif. Hubungkan akun Google agar otomatis sinkron antar Draft & URL Publik.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      title={tooltip}
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap transition-colors ${
        compact ? 'px-2.5 py-1 text-[10px] sm:text-[11px]' : 'px-3 py-1 text-[11px]'
      } ${toneClass} ${className}`}
    >
      {icon}
      <span className="truncate max-w-[190px]">{label}</span>
      {!compact && timeLabel && status.state !== 'saving' && (
        <span className="opacity-70 font-mono tabular-nums text-[10px]">
          {timeLabel}
        </span>
      )}
      {status.state === 'error' && (
        <button
          type="button"
          onClick={handleRetry}
          disabled={isRetrying}
          className={`ml-0.5 inline-flex items-center justify-center rounded-full p-0.5 transition-colors cursor-pointer ${
            onDark ? 'hover:bg-white/20' : 'hover:bg-rose-200/70'
          }`}
          title="Muat ulang status terbaru dari server"
        >
          <RefreshCw className={`w-3 h-3 ${isRetrying ? 'animate-spin' : ''}`} />
        </button>
      )}
    </div>
  );
};
