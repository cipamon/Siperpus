import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  Trash2,
  X,
  Check,
  Printer,
  Download,
  RefreshCw,
  User,
  Sparkles,
} from 'lucide-react';
import { Anggota, Settings } from '../types';
import { db } from '../services/db';
import { KartuAnggota, KTA_TEMPLATES } from './KartuAnggota';
import { MemberPhoto } from './MemberPhoto';
import { hasOfficialMemberPhoto, normalizeMemberPhotoUrl } from '../utils/memberPhotoHelper';
import {
  downloadMemberCardPng,
  printMemberCardsIdentical,
} from '../utils/printAndDownload';

interface MemberPhotoStudioModalProps {
  anggota: Anggota | null;
  settings: Settings;
  onClose: () => void;
}

const PHOTO_BACKGROUNDS = [
  { id: 'original', label: 'Asli / Tanpa Latar', color: 'transparent' },
  { id: 'red', label: 'Merah Pasfoto (#dc2626)', color: '#dc2626' },
  { id: 'blue', label: 'Biru Pasfoto (#1d4ed8)', color: '#1d4ed8' },
  { id: 'navy', label: 'Navy Resmi (#1e3a8a)', color: '#1e3a8a' },
  { id: 'white', label: 'Putih Bersih (#ffffff)', color: '#ffffff' },
];

export const MemberPhotoStudioModal: React.FC<MemberPhotoStudioModalProps> = ({
  anggota,
  settings,
  onClose,
}) => {
  const [photoDataUrl, setPhotoDataUrl] = useState<string>(anggota?.foto || '');
  const [driveUrlInput, setDriveUrlInput] = useState<string>(
    anggota?.foto && /^https?:\/\//i.test(anggota.foto) ? anggota.foto : ''
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedBg, setSelectedBg] = useState<string>('original');
  const [selectedTemplate, setSelectedTemplate] = useState<Settings['ktaTemplate']>(
    settings.ktaTemplate || (anggota?.jenisAnggota === 'Siswa' ? 'osis_siswa' : 'klasik')
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  useEffect(() => {
    setPhotoDataUrl(anggota?.foto || '');
    setDriveUrlInput(anggota?.foto && /^https?:\/\//i.test(anggota.foto) ? anggota.foto : '');
    setSelectedTemplate(settings.ktaTemplate || 'klasik');
    setSavedNotice(false);
    stopCamera();
    return () => {
      stopCamera();
    };
  }, [anggota, settings.ktaTemplate]);

  if (!anggota) return null;

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 800 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      setCameraError(
        'Kamera tidak dapat diakses. Silakan gunakan tombol "Unggah File Foto Diri" dari komputer atau HP Anda.'
      );
    }
  };

  /**
   * Crop & resize any image or video frame into a crisp 3:4 portrait (360x480) JPEG/PNG Data URL
   */
  const processPortraitImage = (source: HTMLImageElement | HTMLVideoElement, bgHex: string) => {
    const targetW = 360;
    const targetH = 480;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    if (bgHex && bgHex !== 'transparent') {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, targetW, targetH);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const srcW =
      source instanceof HTMLVideoElement ? source.videoWidth || 640 : source.naturalWidth || source.width;
    const srcH =
      source instanceof HTMLVideoElement ? source.videoHeight || 480 : source.naturalHeight || source.height;

    const targetRatio = targetW / targetH;
    const srcRatio = srcW / srcH;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (srcRatio > targetRatio) {
      sw = srcH * targetRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / targetRatio;
      sy = (srcH - sh) / 2;
    }

    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);

    // Subtle studio frame if background color is chosen
    if (bgHex && bgHex !== 'transparent') {
      ctx.strokeStyle = bgHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, targetW, targetH);
    }

    return canvas.toDataURL('image/jpeg', 0.9);
  };

  const handleCaptureCamera = () => {
    if (!videoRef.current) return;
    const bgObj = PHOTO_BACKGROUNDS.find((b) => b.id === selectedBg);
    const dataUrl = processPortraitImage(videoRef.current, bgObj?.color || 'transparent');
    if (dataUrl) {
      setPhotoDataUrl(dataUrl);
      db.updateMember(anggota.id, { foto: dataUrl });
      setSavedNotice(true);
    }
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const bgObj = PHOTO_BACKGROUNDS.find((b) => b.id === selectedBg);
        const dataUrl = processPortraitImage(img, bgObj?.color || 'transparent');
        setPhotoDataUrl(dataUrl);
        db.updateMember(anggota.id, { foto: dataUrl });
        setSavedNotice(true);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl('');
    setDriveUrlInput('');
    db.updateMember(anggota.id, { foto: '' });
    setSavedNotice(true);
  };

  const handleApplyDriveUrl = () => {
    const normalized = normalizeMemberPhotoUrl(driveUrlInput);
    setPhotoDataUrl(normalized);
    setDriveUrlInput(normalized);
    db.updateMember(anggota.id, { foto: normalized });
    setSavedNotice(true);
  };

  const handleSaveAndClose = () => {
    setIsSaving(true);
    const normalized = normalizeMemberPhotoUrl(photoDataUrl);
    db.updateMember(anggota.id, { foto: normalized });
    setIsSaving(false);
    onClose();
  };

  const previewMember: Anggota = {
    ...anggota,
    foto: photoDataUrl,
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 my-6 space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">
                Pasfoto Diri & Cetak / Unduh Kartu Anggota
              </h3>
              <p className="text-xs text-slate-500">
                Anggota: <strong className="text-slate-800">{anggota.nama}</strong> ({anggota.nomorAnggota} • NIS/NIP:{' '}
                {anggota.nisNip || '-'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload / Camera Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start bg-slate-50 p-4 rounded-2xl border border-slate-200">
          {/* Left: Current Photo / Camera View */}
          <div className="md:col-span-4 flex flex-col items-center gap-2">
            <div className="w-36 h-48 rounded-2xl bg-white border-2 border-slate-300 shadow-sm overflow-hidden flex items-center justify-center relative">
              {isCameraOpen ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <>
                  <MemberPhoto
                    foto={photoDataUrl}
                    jenisAnggota={anggota.jenisAnggota}
                    jenisKelamin={anggota.jenisKelamin}
                    alt={anggota.nama}
                    className="w-full h-full object-cover object-top"
                  />
                  {!hasOfficialMemberPhoto(photoDataUrl) && (
                    <div className="absolute bottom-0 inset-x-0 bg-slate-900/75 text-white text-[9.5px] font-bold text-center py-1 px-1">
                      Foto Dummy Otomatis
                    </div>
                  )}
                </>
              )}
            </div>

            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <Check className="w-3 h-3" /> Foto tersimpan di kartu
              </span>
            )}
          </div>

          {/* Right: Action Buttons */}
          <div className="md:col-span-8 space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">
                1. Masukkan / Ganti Foto Diri Anggota
              </label>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs cursor-pointer transition-all">
                  <Upload className="w-4 h-4" />
                  <span>Unggah File Foto Diri (JPG/PNG)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {!isCameraOpen ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl font-bold cursor-pointer transition-all"
                  >
                    <Camera className="w-4 h-4 text-indigo-600" />
                    <span>Ambil Foto dari Kamera</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureCamera}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Jepret & Gunakan Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-3 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}

                {hasOfficialMemberPhoto(photoDataUrl) && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Foto Resmi</span>
                  </button>
                )}
              </div>

              {/* Google Drive / URL Direct Input */}
              <div className="mt-2.5 flex flex-col sm:flex-row gap-1.5">
                <input
                  type="text"
                  value={driveUrlInput}
                  onChange={(e) => setDriveUrlInput(e.target.value)}
                  placeholder="Atau tempel link foto Google Drive (https://drive.google.com/file/d/...)"
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleApplyDriveUrl}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-[11px] font-bold cursor-pointer shrink-0 transition-all"
                >
                  Pakai Link Drive
                </button>
              </div>

              {cameraError && (
                <p className="mt-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {cameraError}
                </p>
              )}
            </div>

            {/* Frame / Background option */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Bingkai / Latar Pasfoto Otomatis Saat Unggah:</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PHOTO_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setSelectedBg(bg.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${
                      selectedBg === bg.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Direct Download & Print Card Section */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">
                  2. Pilih Jenis Kartu yang Ingin Diunduh / Dicetak:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {KTA_TEMPLATES.map((tpl) => {
                    const active = selectedTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl.id)}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                        title={tpl.desc}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadMemberCardPng(
                      previewMember,
                      { ...settings, ktaTemplate: selectedTemplate },
                      undefined,
                      selectedTemplate
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs cursor-pointer transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Kartu PNG (Depan &amp; Belakang)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadMemberCardPng(
                      previewMember,
                      { ...settings, ktaTemplate: selectedTemplate },
                      false,
                      selectedTemplate
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl font-bold cursor-pointer transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Sisi Depan Saja</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    printMemberCardsIdentical(
                      [previewMember],
                      { ...settings, ktaTemplate: selectedTemplate },
                      settings.ktaSusunanCetak !== 'depan_saja',
                      `Kartu_Anggota_${previewMember.nomorAnggota}_${previewMember.nama}`,
                      selectedTemplate
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs cursor-pointer transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kartu Ini</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Card Preview & Isolated Print Area */}
        <div className="bg-slate-100 p-4 rounded-2xl border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
            <span>
              Pratinjau Hasil Kartu:{' '}
              <strong className="text-blue-700">
                {KTA_TEMPLATES.find((t) => t.id === selectedTemplate)?.label}
              </strong>
            </span>
            <span className="text-blue-700">Siap Unduh &amp; Cetak</span>
          </div>
          <div
            id="single-member-card-print-area"
            className="bg-white p-5 rounded-xl border border-slate-200 flex justify-center overflow-x-auto"
          >
            <KartuAnggota
              anggota={previewMember}
              settings={{ ...settings, ktaTemplate: selectedTemplate }}
              showBack={settings.ktaSusunanCetak !== 'depan_saja'}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSaveAndClose}
            disabled={isSaving}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>Simpan Foto Diri & Selesai</span>
          </button>
        </div>
      </div>
    </div>
  );
};
