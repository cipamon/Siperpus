import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  X,
  SwitchCamera,
  AlertCircle,
  ScanBarcode,
  CheckCircle2,
  RefreshCw,
  ImageUp,
  ExternalLink,
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (decodedText: string) => void;
  title?: string;
  subtitle?: string;
  continuous?: boolean;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
];

function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {
    // Audio playback optional
  }
}

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess,
  title = 'Scan Barcode & QR via Kamera',
  subtitle = 'Arahkan kamera ke barcode buku atau QR kartu anggota',
  continuous = false,
}) => {
  const rawId = useId();
  const readerElementId = `camera-scanner-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fileReaderElementId = `file-scanner-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const onScanSuccessRef = useRef(onScanSuccess);
  const onCloseRef = useRef(onClose);
  onScanSuccessRef.current = onScanSuccess;
  onCloseRef.current = onClose;

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState('');
  const [isPermissionBlocked, setIsPermissionBlocked] = useState(false);
  const [lastDetected, setLastDetected] = useState('');
  const [fileScanError, setFileScanError] = useState('');
  const [isScanningFile, setIsScanningFile] = useState(false);
  const [restartKey, setRestartKey] = useState(0);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setStatus('starting');
    setErrorMessage('');
    setIsPermissionBlocked(false);
    setLastDetected('');
    setFileScanError('');

    const stopScannerSafe = async (instance: Html5Qrcode | null) => {
      if (!instance) return;
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors if already stopped
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear errors
      }
    };

    const startScanner = async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (cancelled) return;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setIsPermissionBlocked(false);
        setErrorMessage(
          'Browser atau perangkat ini tidak mendukung akses kamera langsung. Gunakan tombol "Foto / Pilih Gambar" di bawah untuk memindai barcode atau QR.'
        );
        setStatus('error');
        return;
      }

      const el = document.getElementById(readerElementId);
      if (!el) return;

      try {
        const html5QrCode = new Html5Qrcode(readerElementId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        const config = {
          fps: 12,
          qrbox: { width: 260, height: 150 },
          aspectRatio: 1.4,
        };

        const handleDecoded = (decodedText: string) => {
          const clean = (decodedText || '').trim();
          if (!clean) return;
          const now = Date.now();
          if (lastScanRef.current.code === clean && now - lastScanRef.current.time < 1800) {
            return;
          }
          lastScanRef.current = { code: clean, time: now };
          playBeepSound();
          setLastDetected(clean);
          onScanSuccessRef.current(clean);

          if (!continuous) {
            stopScannerSafe(html5QrCode).finally(() => {
              if (!cancelled) onCloseRef.current();
            });
          }
        };

        try {
          await html5QrCode.start({ facingMode }, config, handleDecoded, () => {});
        } catch (primaryErr: any) {
          const primaryMsg = String(primaryErr?.message || primaryErr || '').toLowerCase();
          // Only rethrow immediately if explicitly denied permission
          if (
            primaryMsg.includes('notallowed') ||
            primaryMsg.includes('permission denied') ||
            primaryMsg.includes('permission dismissed')
          ) {
            throw primaryErr;
          }
          // Fallback to first available camera (helpful on desktop webcams without facingMode)
          const cameras = await Html5Qrcode.getCameras();
          if (cancelled) return;
          if (!cameras || cameras.length === 0) {
            throw new Error('Tidak ada kamera yang terdeteksi pada perangkat ini.');
          }
          const selectedCam =
            facingMode === 'environment' ? cameras[cameras.length - 1] : cameras[0];
          await html5QrCode.start(selectedCam.id, config, handleDecoded, () => {});
        }

        if (!cancelled) {
          setStatus('active');
        }
      } catch (err: any) {
        if (cancelled) return;
        const msg = String(err?.message || err || '');
        const lower = msg.toLowerCase();
        if (
          lower.includes('permission') ||
          lower.includes('notallowed') ||
          lower.includes('denied') ||
          lower.includes('policy')
        ) {
          setIsPermissionBlocked(true);
          setErrorMessage(
            isInIframe
              ? 'Akses kamera live dibatasi pada tampilan preview atau belum diizinkan browser. Anda dapat langsung membuka aplikasi di Tab Baru, izinkan kamera di browser, atau gunakan tombol "Foto / Pilih Gambar Barcode" di bawah.'
              : 'Izin kamera belum diaktifkan di browser. Klik ikon kamera/gembok pada address bar browser lalu pilih Izinkan, atau gunakan tombol "Foto / Pilih Gambar Barcode" di bawah.'
          );
        } else if (lower.includes('notfound') || lower.includes('tidak ada kamera') || lower.includes('requested device not found')) {
          setIsPermissionBlocked(false);
          setErrorMessage(
            'Kamera tidak ditemukan pada perangkat ini. Anda tetap bisa memindai menggunakan tombol "Foto / Pilih Gambar Barcode", scanner USB, atau ketik kode manual.'
          );
        } else {
          setIsPermissionBlocked(false);
          setErrorMessage(
            msg || 'Gagal menyalakan kamera live. Pastikan tidak ada aplikasi lain yang memakai kamera, atau gunakan tombol "Foto / Pilih Gambar Barcode".'
          );
        }
        setStatus('error');
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      const current = scannerRef.current;
      scannerRef.current = null;
      void stopScannerSafe(current);
    };
  }, [isOpen, facingMode, restartKey, readerElementId, continuous, isInIframe]);

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsScanningFile(true);
    setFileScanError('');
    try {
      const fileScanner = new Html5Qrcode(fileReaderElementId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {}

      const clean = (decodedText || '').trim();
      if (!clean) {
        setFileScanError('Barcode atau QR tidak terbaca pada foto. Pastikan gambar jelas dan fokus.');
        return;
      }

      playBeepSound();
      setLastDetected(clean);
      onScanSuccessRef.current(clean);
      if (!continuous) {
        onCloseRef.current();
      }
    } catch {
      setFileScanError(
        'Barcode atau QR tidak terdeteksi di gambar tersebut. Coba foto ulang lebih dekat dengan pencahayaan terang.'
      );
    } finally {
      setIsScanningFile(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">{title}</h3>
              <p className="text-[11px] text-blue-100 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
            title="Tutup Kamera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden element required by html5-qrcode for image file decoding */}
        <div id={fileReaderElementId} className="hidden" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleScanImageFile}
          className="hidden"
        />

        {/* Scanner Viewport */}
        <div className="p-4 space-y-3 bg-slate-950">
          <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-700 min-h-[260px] flex items-center justify-center">
            <div id={readerElementId} className="w-full" />
            {status === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 text-slate-200 text-xs font-semibold">
                <ScanBarcode className="w-8 h-8 text-cyan-400 animate-pulse" />
                <span>Menyiapkan kamera perangkat...</span>
              </div>
            )}
            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/95 p-5 text-center">
                <AlertCircle className="w-9 h-9 text-rose-400 shrink-0" />
                <p className="text-xs text-slate-200 leading-relaxed max-w-sm">{errorMessage}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRestartKey((k) => k + 1)}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Coba Nyalakan Ulang
                  </button>
                  <button
                    type="button"
                    disabled={isScanningFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageUp className="w-3.5 h-3.5" />
                    <span>{isScanningFile ? 'Membaca Foto...' : 'Foto / Pilih Gambar Barcode'}</span>
                  </button>
                  {isPermissionBlocked && isInIframe && (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Buka di Tab Penuh</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {fileScanError && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
              <span>{fileScanError}</span>
            </div>
          )}

          {lastDetected && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              <span className="truncate">Terdeteksi: {lastDetected}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4 text-cyan-400" />
                <span>{facingMode === 'environment' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
              </button>
              <button
                type="button"
                disabled={isScanningFile}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                title="Ambil foto barcode/QR dari kamera HP atau pilih gambar dari galeri"
              >
                <ImageUp className="w-4 h-4" />
                <span>{isScanningFile ? 'Memindai...' : 'Scan dari Foto'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
            >
              {continuous ? 'Selesai Scan' : 'Tutup'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
