import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode as QrCodeIcon,
  X,
  Download,
  Copy,
  Check,
  UserCheck,
  BookOpen,
  Sparkles,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import { Anggota, Settings } from '../types';
import { db } from '../services/db';
import { voiceNotifier } from '../utils/voiceNotifier';
import { MemberPhoto } from './MemberPhoto';

interface QrMemberModalProps {
  anggota: Anggota | null;
  settings: Settings;
  onClose: () => void;
}

export const QrMemberModal: React.FC<QrMemberModalProps> = ({
  anggota,
  settings,
  onClose,
}) => {
  const [payloadMode, setPayloadMode] = useState<'id' | 'nisNip' | 'structured'>('id');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [checkInFeedback, setCheckInFeedback] = useState<string>('');
  const [visitPurpose, setVisitPurpose] = useState('Membaca Buku & Belajar Mandiri');

  const rawNisNip =
    anggota?.nisNip && anggota.nisNip.trim() !== '-'
      ? anggota.nisNip.replace(/\s+/g, '')
      : anggota?.id || '';

  const qrValue = !anggota
    ? ''
    : payloadMode === 'id'
    ? anggota.id || anggota.nomorAnggota
    : payloadMode === 'nisNip'
    ? rawNisNip || anggota.id
    : `SMASA-KTA|${anggota.id}|${anggota.nomorAnggota}|${rawNisNip}`;

  useEffect(() => {
    if (!qrValue) return;
    let mounted = true;
    QRCode.toDataURL(qrValue, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [qrValue]);

  if (!anggota) return null;

  const handleCopyPayload = () => {
    navigator.clipboard?.writeText(qrValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR_KTA_${anggota.id}_${anggota.nama.replace(/\s+/g, '_')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleQuickEntranceCheckIn = () => {
    try {
      const visit = db.recordVisit(
        anggota.nama,
        anggota.jenisAnggota,
        visitPurpose,
        anggota.id
      );
      setCheckInFeedback(
        `Check-In Pintu Masuk Berhasil! Kunjungan ${visit.nomorKunjungan} tercatat pada pukul ${visit.waktuMasuk}.`
      );
      try {
        voiceNotifier.welcomeVisitor(anggota.nama, settings?.namaSekolah || 'SMA Negeri 1 Kudus');
      } catch {}
      setTimeout(() => setCheckInFeedback(''), 5000);
    } catch (err: any) {
      setCheckInFeedback(err.message || 'Gagal mencatat check-in.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 my-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-sm">
              <QrCodeIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                QR Code Check-In & Checkout Anggota
              </h3>
              <p className="text-[11px] text-slate-500">
                {settings.namaPerpustakaan} • Scan Pintu Masuk & Sirkulasi
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Member Identity Banner */}
        <div className="p-3.5 bg-slate-900 text-white rounded-2xl flex items-center gap-3.5">
          <div className="w-12 h-14 rounded-xl bg-slate-800 border border-white/20 overflow-hidden shrink-0 flex items-center justify-center font-bold text-sm text-amber-300">
            <MemberPhoto
              foto={anggota.foto}
              jenisAnggota={anggota.jenisAnggota}
              jenisKelamin={anggota.jenisKelamin}
              alt={anggota.nama}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-white truncate">{anggota.nama}</div>
            <div className="text-[11px] font-mono text-amber-300 font-bold mt-0.5">
              ID: {anggota.id} • NIS/NIP: {anggota.nisNip || '-'}
            </div>
            <div className="text-[10px] text-blue-200 mt-0.5">
              {anggota.jenisAnggota} • {anggota.kelas || '-'}
            </div>
          </div>
        </div>

        {/* Payload Mode Selector */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
            Data ID yang Disimpan dalam QR Code:
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'id', label: 'ID Anggota' },
              { id: 'nisNip', label: 'NIS / NIP' },
              { id: 'structured', label: 'ID + NIS Lengkap' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPayloadMode(opt.id as any)}
                className={`py-1.5 px-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                  payloadMode === opt.id
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Large Scannable QR Code Display */}
        <div className="flex flex-col items-center justify-center p-5 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl space-y-2.5">
          <div className="w-52 h-52 bg-white p-3 rounded-2xl shadow-md border border-slate-200 flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code ${anggota.nama}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full bg-slate-100 animate-pulse rounded-xl" />
            )}
          </div>

          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 rounded-full text-xs font-mono font-bold text-slate-800 shadow-2xs">
              <span>{qrValue}</span>
              <button
                type="button"
                onClick={handleCopyPayload}
                className="text-blue-600 hover:text-blue-800 ml-1 cursor-pointer"
                title="Salin data QR"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1.5">
              Arahkan QR Code ini ke pemindai (scanner) pintu masuk perpustakaan atau meja sirkulasi untuk check-in/checkout instan.
            </p>
          </div>
        </div>

        {/* Fast Check-In Action at Library Entrance */}
        <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Simulasi / Check-In Cepat Pintu Masuk</span>
            </span>
          </div>
          <div className="flex gap-2">
            <select
              value={visitPurpose}
              onChange={(e) => setVisitPurpose(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-white border border-emerald-300 rounded-xl text-xs text-slate-800 font-medium"
            >
              <option value="Membaca Buku & Belajar Mandiri">Membaca Buku & Belajar Mandiri</option>
              <option value="Peminjaman / Pengembalian Buku">Peminjaman / Pengembalian Buku</option>
              <option value="Mengerjakan Tugas / Diskusi">Mengerjakan Tugas / Diskusi</option>
              <option value="Penelusuran Referensi / Katalog">Penelusuran Referensi / Katalog</option>
            </select>
            <button
              type="button"
              onClick={handleQuickEntranceCheckIn}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Check-In Sekarang</span>
            </button>
          </div>
          {checkInFeedback && (
            <div className="p-2 bg-white border border-emerald-300 rounded-xl text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{checkInFeedback}</span>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDownloadQr}
            className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Gambar QR (PNG)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
