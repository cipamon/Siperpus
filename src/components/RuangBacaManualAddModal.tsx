import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Upload,
  Link as LinkIcon,
  Save,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Layers,
  GraduationCap,
  FileText,
  Tag,
  Image as ImageIcon,
} from 'lucide-react';
import { CustomEbookRuangBaca } from '../types';
import { DDC_MAIN_CLASSES } from '../utils/ddcHelper';
import { formatDriveCoverUrl } from '../services/pdfThumbnailService';
import { isFlipbookUrl, normalizeFlipbookEmbedUrl } from '../utils/karyaEmbedHelper';

interface RuangBacaManualAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (book: CustomEbookRuangBaca, isEdit?: boolean) => void;
  schoolName?: string;
  initialBook?: {
    id: string;
    title: string;
    writer?: string;
    publisher?: string;
    published_year?: string;
    level?: string;
    class?: string;
    category?: string;
    book_type?: string;
    isbn?: string;
    image?: string;
    attachment?: string;
    sibiUrl?: string;
    sourceUrl?: string;
    description?: string;
    ddc?: string;
    externalWebSource?: string;
  } | null;
}

export const RuangBacaManualAddModal: React.FC<RuangBacaManualAddModalProps> = ({
  isOpen,
  onClose,
  onSave,
  schoolName = 'SMA Negeri 1 Kudus',
  initialBook = null,
}) => {
  const isEditMode = Boolean(initialBook?.id);

  const deriveMainDdc = (code?: string) => {
    const clean = String(code || '500').trim();
    const first = clean.charAt(0);
    return /^[0-9]$/.test(first) ? `${first}00` : '500';
  };

  const normalizeBookType = (bt?: string): 'buku_siswa' | 'buku_guru' | 'umum' => {
    const lower = String(bt || '').toLowerCase();
    if (lower.includes('guru')) return 'buku_guru';
    if (lower.includes('siswa')) return 'buku_siswa';
    return 'umum';
  };

  const [title, setTitle] = useState(initialBook?.title || '');
  const [writer, setWriter] = useState(initialBook?.writer || '');
  const [publisher, setPublisher] = useState(initialBook?.publisher || schoolName);
  const [year, setYear] = useState(initialBook?.published_year || new Date().getFullYear().toString());
  const [ddcClass, setDdcClass] = useState(deriveMainDdc(initialBook?.ddc));
  const [customDdc, setCustomDdc] = useState(initialBook?.ddc || '500');
  const [bookClass, setBookClass] = useState(initialBook?.class || '10');
  const [category, setCategory] = useState(initialBook?.category || 'buku_kurikulum_merdeka');
  const [bookType, setBookType] = useState<'buku_siswa' | 'buku_guru' | 'umum'>(
    normalizeBookType(initialBook?.book_type)
  );
  const [attachment, setAttachment] = useState(initialBook?.attachment || initialBook?.sibiUrl || '');
  const [image, setImage] = useState(initialBook?.image || '');
  const [isbn, setIsbn] = useState(initialBook?.isbn || '-');
  const [description, setDescription] = useState(initialBook?.description || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setTitle(initialBook?.title || '');
      setWriter(initialBook?.writer || '');
      setPublisher(initialBook?.publisher || schoolName);
      setYear(initialBook?.published_year || new Date().getFullYear().toString());
      setDdcClass(deriveMainDdc(initialBook?.ddc));
      setCustomDdc(initialBook?.ddc || '500');
      setBookClass(initialBook?.class || '10');
      setCategory(initialBook?.category || 'buku_kurikulum_merdeka');
      setBookType(normalizeBookType(initialBook?.book_type));
      setAttachment(initialBook?.attachment || initialBook?.sibiUrl || '');
      setImage(initialBook?.image || '');
      setIsbn(initialBook?.isbn || '-');
      setDescription(initialBook?.description || '');
      setErrorMsg('');
    }
  }, [isOpen, initialBook, schoolName]);

  if (!isOpen) return null;

  const handleDdcClassChange = (mainCode: string) => {
    setDdcClass(mainCode);
    setCustomDdc(mainCode);
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Format file cover harus berupa gambar (JPG, PNG, WebP).');
      return;
    }
    setIsUploadingCover(true);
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
        setImage(driveUploaded.thumbnailUrl);
        setIsUploadingCover(false);
        setErrorMsg('');
        return;
      }
    } catch {}
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result as string);
      setIsUploadingCover(false);
      setErrorMsg('');
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file gambar cover.');
      setIsUploadingCover(false);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('File buku digital harus berekstensi .pdf.');
      return;
    }
    setIsUploadingPdf(true);
    try {
      const { tryAutoUploadToDrive } = await import('../services/googleDriveStorage');
      const driveUploaded = await tryAutoUploadToDrive({
        file,
        fileName: file.name,
        mimeType: 'application/pdf',
        category: 'Buku',
        makePublicReadable: true,
      });
      if (driveUploaded?.embedPreviewUrl) {
        setAttachment(driveUploaded.embedPreviewUrl);
        setIsUploadingPdf(false);
        setErrorMsg('');
        return;
      }
    } catch {}
    // Fallback local upload limit 25MB for browser storage safety
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('Ukuran file PDF lokal melebihi batas 25MB. Hubungkan Google Drive di Pengaturan > Backup & Restore untuk mengunggah file besar langsung ke Drive.');
      setIsUploadingPdf(false);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment(reader.result as string);
      setIsUploadingPdf(false);
      setErrorMsg('');
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file PDF.');
      setIsUploadingPdf(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!title.trim()) {
      setErrorMsg('Judul buku wajib diisi.');
      return;
    }
    if (!attachment.trim()) {
      setErrorMsg('Link file PDF atau file buku digital wajib dimasukkan.');
      return;
    }

    let finalAttachment = attachment.trim();
    if (isFlipbookUrl(finalAttachment)) {
      finalAttachment = normalizeFlipbookEmbedUrl(finalAttachment);
    } else {
      // Convert Google Drive view/edit link to clean direct preview if needed
      const driveMatch = finalAttachment.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
      if (driveMatch && driveMatch[1]) {
        finalAttachment = `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
      }
    }

    const savedBook: CustomEbookRuangBaca = {
      id: initialBook?.id || `CUSTOM-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: title.trim(),
      writer: writer.trim() || 'Penulis / Tim Pengembang',
      publisher: publisher.trim() || schoolName,
      published_year: year.trim() || new Date().getFullYear().toString(),
      level: initialBook?.level || (bookClass === 'Guru' ? 'Guru SMA' : `SMA Kelas ${bookClass}`),
      class: bookClass,
      category: category.trim() || 'buku_kurikulum_merdeka',
      book_type: bookType,
      isbn: isbn.trim() || '-',
      image: formatDriveCoverUrl(image.trim()) || (finalAttachment.includes('drive.google.com') ? formatDriveCoverUrl(finalAttachment) : ''),
      attachment: finalAttachment,
      sibiUrl: initialBook?.sibiUrl || finalAttachment,
      sourceUrl: initialBook?.sourceUrl || finalAttachment,
      externalWebSource: initialBook?.externalWebSource,
      importedAt: Date.now(),
      description: description.trim(),
      ddc: customDdc.trim() || ddcClass,
      accessCount: 0,
      lastReadAt: new Date().toISOString(),
    };

    onSave(savedBook, isEditMode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header Modal */}
        <div className="p-5 bg-gradient-to-r from-[#092C61] to-[#1458B5] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-xs">
              <BookOpen className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5">
                {isEditMode ? 'Edit Data E-Book' : 'Pemasukan Manual'}
              </div>
              <h3 className="font-black text-sm sm:text-base text-white">
                {isEditMode ? 'Edit Koleksi Buku Digital / E-Book' : 'Tambah Buku Digital / E-Book Manual'}
              </h3>
              <p className="text-[11px] text-blue-200">
                {isEditMode
                  ? 'Perbarui judul, penulis, penerbit, klasifikasi DDC, tautan PDF, atau cover sampul e-book'
                  : 'Masukkan e-book lokal, modul ajar, materi kurikulum merdeka, atau karya literasi sekolah'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs text-slate-800">
          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-bold">{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Data Identitas Buku */}
          <div className="space-y-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>1. Identitas Buku Digital</span>
            </span>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Judul E-Book / Materi Digital <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Modul Ajar Fisika Gelombang Elektromagnetik SMA Kelas XI"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-blue-500 shadow-2xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Penulis / Pengarang</label>
                <input
                  type="text"
                  value={writer}
                  onChange={(e) => setWriter(e.target.value)}
                  placeholder="Contoh: Tim Guru Fisika SMASA"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Penerbit</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="Contoh: SMA Negeri 1 Kudus / Kemdikbud"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tahun Terbit</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2025"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Klasifikasi DDC & Kategori */}
          <div className="space-y-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <Tag className="w-4 h-4 text-blue-600" />
              <span>2. Klasifikasi DDC &amp; Kelompok Koleksi</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Klasifikasi Utama DDC (000 - 900)
                </label>
                <select
                  value={ddcClass}
                  onChange={(e) => handleDdcClassChange(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-blue-500 shadow-2xs"
                >
                  {DDC_MAIN_CLASSES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Pilih kelompok bidang ilmu menurut standar Dewey Decimal Classification.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nomor DDC Spesifik (Bisa Disesuaikan)
                </label>
                <input
                  type="text"
                  value={customDdc}
                  onChange={(e) => setCustomDdc(e.target.value)}
                  placeholder="Contoh: 510 (Matematika) atau 899 (Sastra)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Kode spesifik seperti 530 (Fisika), 004 (Informatika), 813 (Novel).
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelas / Sasaran</label>
                <select
                  value={bookClass}
                  onChange={(e) => setBookClass(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                >
                  {bookClass && !['10', '11', '12', 'Guru', 'Umum'].includes(bookClass) && (
                    <option value={bookClass}>{bookClass}</option>
                  )}
                  <option value="10">Kelas X (Sepuluh)</option>
                  <option value="11">Kelas XI (Sebelas)</option>
                  <option value="12">Kelas XII (Dua Belas)</option>
                  <option value="Guru">Guru / Tenaga Pendidik</option>
                  <option value="Umum">Umum / Semua Jenjang</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelompok Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                >
                  {category &&
                    ![
                      'buku_kurikulum_merdeka',
                      'buku_k13',
                      'buku_guru',
                      'fiksi_sastra',
                      'referensi_umum',
                      'non_teks',
                      'koleksi_sekolah',
                    ].includes(category) && <option value={category}>{category}</option>}
                  <option value="buku_kurikulum_merdeka">Buku Kurikulum Merdeka</option>
                  <option value="buku_k13">Buku Teks K-13</option>
                  <option value="buku_guru">Buku Panduan Guru</option>
                  <option value="fiksi_sastra">Fiksi, Sastra &amp; Novel</option>
                  <option value="referensi_umum">Referensi &amp; Ensiklopedia</option>
                  <option value="non_teks">Buku Non-Teks &amp; Literasi</option>
                  <option value="koleksi_sekolah">Koleksi Lokal Perpustakaan</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tipe Buku</label>
                <select
                  value={bookType}
                  onChange={(e) => setBookType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                >
                  <option value="buku_siswa">Buku Siswa / Pemustaka</option>
                  <option value="buku_guru">Buku Panduan Guru</option>
                  <option value="umum">Umum</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Sumber File PDF & Cover */}
          <div className="space-y-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <LinkIcon className="w-4 h-4 text-blue-600" />
              <span>3. File Buku Digital (PDF / Flipbook) &amp; Sampul</span>
            </span>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-800">
                  Tautan PDF / Google Drive / Flipbook / Embed &lt;iframe&gt; <span className="text-rose-500">*</span>
                </label>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer transition-colors">
                  <Upload className="w-3 h-3 text-slate-600" />
                  <span>{isUploadingPdf ? 'Membaca PDF...' : 'Upload File PDF'}</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleUploadPdf}
                    className="hidden"
                    disabled={isUploadingPdf}
                  />
                </label>
              </div>
              <input
                type="text"
                required
                value={attachment}
                onChange={(e) => setAttachment(e.target.value)}
                placeholder="Contoh: https://online.fliphtml5.com/... atau https://drive.google.com/file/d/.../view atau link .pdf"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Mendukung Flipbook (FlipHTML5, AnyFlip, Heyzine, PubHTML5, Flipsnack, Issuu, Calaméo, Yumpu, Canva, kode &lt;iframe&gt;), Google Drive, tautan PDF langsung, atau file PDF lokal.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Gambar Cover / Sampul</label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer transition-colors">
                    <ImageIcon className="w-3 h-3 text-slate-600" />
                    <span>{isUploadingCover ? 'Membaca...' : 'Upload Gambar'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadCover}
                      className="hidden"
                      disabled={isUploadingCover}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://.../cover.jpg atau upload gambar"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Kosongkan bila ingin menggunakan cover grafis otomatis bawaan sistem.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">ISBN (Opsional)</label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="978-602-xxx-xxx-x"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-blue-500 shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Sinopsis / Ringkasan Isi Buku
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tuliskan ringkasan materi, capaian pembelajaran, atau deskripsi singkat buku ini..."
                className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-blue-500 shadow-2xs"
              />
            </div>
          </div>

          {/* Footer Modal Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#0B428A] hover:bg-[#093570] text-white font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isEditMode ? 'Simpan Perubahan' : 'Simpan ke Ruang Baca'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
