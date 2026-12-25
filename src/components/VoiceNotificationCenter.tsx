import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  BellRing,
} from 'lucide-react';
import { voiceNotifier, VoiceNotificationPayload } from '../utils/voiceNotifier';

export const VoiceNotificationCenter: React.FC<{ hasWideBottomNav?: boolean }> = ({
  hasWideBottomNav = false,
}) => {
  const [notifications, setNotifications] = useState<VoiceNotificationPayload[]>([]);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(voiceNotifier.getAudioEnabled());
  const [hasChatButton, setHasChatButton] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const timeouts: NodeJS.Timeout[] = [];

    const unsubscribe = voiceNotifier.subscribe((notif) => {
      if (!isMounted) return;
      const t1 = setTimeout(() => {
        if (!isMounted) return;
        setNotifications((prev) => [notif, ...prev.slice(0, 2)]);
      }, 0);
      const t2 = setTimeout(() => {
        if (!isMounted) return;
        setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
      }, 6500);
      timeouts.push(t1, t2);
    });

    const checkChat = () => {
      if (isMounted) {
        setHasChatButton(Boolean(document.getElementById('floating-chat-button')));
      }
    };
    checkChat();
    const observer =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver(checkChat)
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    return () => {
      isMounted = false;
      timeouts.forEach(clearTimeout);
      observer?.disconnect();
      unsubscribe();
    };
  }, []);

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    voiceNotifier.setAudioEnabled(next);
    if (next) {
      voiceNotifier.speak('Notifikasi suara perpustakaan diaktifkan.');
    }
  };

  const handleDismiss = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <>
      {/* Toast Notification Popups (Floats cleanly above the bottom action buttons) */}
      {notifications.length > 0 && (
        <div className={`${hasWideBottomNav ? 'floating-toast-bottom-portal' : 'floating-toast-bottom'} fixed right-[max(0.75rem,env(safe-area-inset-right))] lg:right-4 z-50 flex flex-col items-end gap-2.5 max-w-md w-[min(100%-1.5rem,28rem)] pointer-events-none no-print`}>
          {notifications.map((notif) => {
            let styleBox =
              'bg-slate-900/95 border-blue-500/50 text-white shadow-2xl ring-1 ring-blue-400/30';
            let iconEl = <BellRing className="w-5 h-5 text-blue-400 shrink-0" />;
            let badgeLabel = 'INFORMASI';
            let badgeStyle = 'bg-blue-500/20 text-blue-300 border-blue-400/30';

            if (notif.type === 'success') {
              styleBox =
                'bg-emerald-950/95 border-emerald-500/60 text-white shadow-2xl ring-1 ring-emerald-400/30';
              iconEl = <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />;
              badgeLabel = 'PENYIMPANAN & TRANSAKSI BERHASIL';
              badgeStyle = 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';
            } else if (notif.type === 'warning') {
              styleBox =
                'bg-amber-950/95 border-amber-500/60 text-white shadow-2xl ring-1 ring-amber-400/30';
              iconEl = <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />;
              badgeLabel = 'PERHATIAN SISTEM';
              badgeStyle = 'bg-amber-500/20 text-amber-200 border-amber-400/40';
            } else if (notif.type === 'error') {
              styleBox =
                'bg-rose-950/95 border-rose-500/60 text-white shadow-2xl ring-1 ring-rose-400/30';
              iconEl = <XCircle className="w-5 h-5 text-rose-400 shrink-0" />;
              badgeLabel = 'PERHATIAN / PERINGATAN';
              badgeStyle = 'bg-rose-500/20 text-rose-200 border-rose-400/40';
            } else if (notif.type === 'welcome') {
              styleBox =
                'bg-gradient-to-r from-blue-950/95 via-indigo-950/95 to-slate-900/95 border-blue-400/60 text-white shadow-2xl ring-1 ring-blue-400/40';
              iconEl = <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />;
              badgeLabel = 'UCAPAN SELAMAT DATANG';
              badgeStyle = 'bg-amber-400/20 text-amber-200 border-amber-300/40';
            }

            return (
              <div
                key={notif.id}
                className={`pointer-events-auto w-full p-4 rounded-2xl border backdrop-blur-md transition-all duration-300 flex items-start gap-3 ${styleBox}`}
              >
                <div className="mt-0.5">{iconEl}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span
                      className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${badgeStyle}`}
                    >
                      {badgeLabel}
                    </span>
                    {audioEnabled && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-300 font-semibold">
                        <Volume2 className="w-3 h-3 text-emerald-400 animate-pulse" />
                        <span>Suara Aktif</span>
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-xs sm:text-sm text-white leading-snug">
                    {notif.title}
                  </h4>
                  <p className="text-[11px] text-slate-200 mt-0.5 leading-relaxed">{notif.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDismiss(notif.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Tutup notifikasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Audio Toggle Button: Kecil & sejajar adaptif dengan tombol chat */}
      <div
        className={`${hasWideBottomNav ? 'floating-action-bottom-portal' : 'floating-action-bottom'} fixed ${
          hasChatButton
            ? 'right-[max(56px,calc(44px+env(safe-area-inset-right)))] sm:right-[max(60px,calc(48px+env(safe-area-inset-right)))] lg:right-[64px]'
            : 'right-[max(0.75rem,env(safe-area-inset-right))] lg:right-4'
        } z-40 no-print transition-all duration-300`}
      >
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-label={audioEnabled ? 'Matikan Notifikasi Suara' : 'Aktifkan Notifikasi Suara'}
          title={
            audioEnabled
              ? 'Suara Notifikasi: Aktif (Klik untuk membisukan)'
              : 'Suara Notifikasi: Nonaktif (Klik untuk mengaktifkan)'
          }
          className={`relative group pointer-events-auto w-9 h-9 sm:w-10 sm:h-10 rounded-full shadow-lg border flex items-center justify-center transition-all duration-200 cursor-pointer opacity-90 hover:opacity-100 hover:scale-105 active:scale-95 ${
            audioEnabled
              ? 'bg-slate-900/95 hover:bg-slate-800 text-emerald-400 border-emerald-500/40 shadow-emerald-950/30 ring-1 ring-emerald-500/20'
              : 'bg-slate-900/90 hover:bg-slate-800 text-slate-400 border-slate-700 shadow-slate-950/30'
          }`}
        >
          {audioEnabled ? (
            <>
              <Volume2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-emerald-400" />
              <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-emerald-400 border-[1.5px] border-slate-900 rounded-full shadow-xs">
                <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75"></span>
              </span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-400" />
              <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-slate-500 border-[1.5px] border-slate-900 rounded-full shadow-xs"></span>
            </>
          )}
        </button>
      </div>
    </>
  );
};
