import React, { useRef, useState } from 'react';
import { Upload, Link2, X, Image as ImageIcon } from 'lucide-react';

export const REQUEST_BUKU_KATEGORI_OPTIONS = [
  'Buku Pelajaran / Kurikulum',
  'Persiapan Olimpiade / SNBT',
  'Fiksi / Novel & Sastra',
  'Sains & Teknologi Terapan',
  'Referensi / Ensiklopedia',
  'Pengembangan Diri & Motivasi',
  'Sejarah, Budaya & Agama',
] as const;

export const REQUEST_BUKU_KATEGORI_LAINNYA = '__LAINNYA__';

interface BookRequestCoverFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

/**
 * Reusable cover input for Request / Usulan Buku forms.
 * Supports either uploading an image file (auto-compressed to keep storage light)
 * or pasting an external cover image URL, with live preview.
 */
export const BookRequestCoverField: React.FC<BookRequestCoverFieldProps> = ({
  value,
  onChange,
  label = 'Cover Buku (Opsional: Unggah File atau Link)',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [imgError, setImgError] = useState(false);

  const isDataUrl = value.startsWith('data:image/');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setImgError(false);

    if (!file.type.startsWith('image/')) {
      setUploadError('File harus berupa gambar (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran file maksimal 10 MB.');
      e.target.value = '';
      return;
    }

    setIsProcessing(true);
    try {
      const { tryAutoUploadToDrive } = await import('../services/googleDriveStorage');
      const driveUploaded = await tryAutoUploadToDrive({
        file,
        fileName: file.name,
        mimeType: file.type,
        category: 'Foto',
        makePublicReadable: true,
      });
      if (driveUploaded?.thumbnailUrl) {
        onChange(driveUploaded.thumbnailUrl);
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    } catch {}
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 480;
          const maxHeight = 680;
          let { width, height } = img;
          const ratio = Math.min(1, maxWidth / width, maxHeight / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            onChange(String(reader.result || ''));
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            onChange(canvas.toDataURL('image/jpeg', 0.8));
          }
        } catch {
          onChange(String(reader.result || ''));
        } finally {
          setIsProcessing(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      img.onerror = () => {
        setUploadError('Gagal membaca gambar. Coba file lain atau gunakan link cover.');
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      setUploadError('Gagal memuat file gambar.');
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <label className="block font-bold text-slate-700">{label}</label>
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div className="flex-1 w-full space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 rounded-xl font-bold text-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isProcessing ? 'Memproses...' : 'Unggah File Cover'}</span>
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setUploadError('');
                  setImgError(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>

          <div className="relative">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={isDataUrl ? '' : value}
              onChange={(e) => {
                setUploadError('');
                setImgError(false);
                onChange(e.target.value);
              }}
              placeholder={
                isDataUrl
                  ? 'File cover sudah diunggah (ketik URL untuk mengganti)...'
                  : 'Atau tempel link gambar cover (https://...)...'
              }
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-blue-500 text-xs"
            />
          </div>

          {uploadError && (
            <p className="text-[11px] font-semibold text-rose-600">{uploadError}</p>
          )}
          {!uploadError && imgError && value && (
            <p className="text-[11px] font-semibold text-amber-700">
              Preview link tidak dapat dimuat. Pastikan tautan mengarah langsung ke file gambar.
            </p>
          )}
        </div>

        <div className="w-16 h-22 rounded-xl border border-slate-300 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
          {value && !imgError ? (
            <img
              src={value}
              alt="Preview cover buku"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="text-center px-1 text-slate-400">
              <ImageIcon className="w-4 h-4 mx-auto mb-0.5" />
              <span className="text-[9px] leading-tight block">Cover</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
