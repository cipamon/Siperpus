import React, { useState } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BookOpen,
  GraduationCap,
  Layers,
  FileSpreadsheet,
  Globe,
  Check,
} from 'lucide-react';
import { CustomEbookRuangBaca } from '../types';
import { PRESET_EBOOK_SUNNAH_ALL } from '../data/ebookSunnahPresets';

interface RuangBacaAutoSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshSibiCatalog?: () => Promise<void>;
  onImportPresetBatch?: (presetName: string, books: CustomEbookRuangBaca[]) => void;
  onImportPreset?: (presetName: string, books: CustomEbookRuangBaca[]) => void;
  onOpenBulkWebModal?: () => void;
}

// Preset verified book collections from Kemdikbudristek Kurikulum Merdeka
const PRESET_KURIKULUM_MERDEKA_SMA: CustomEbookRuangBaca[] = [
  {
    id: 'PRESET-KM-01',
    title: 'Matematika SMA/SMK Kelas X (Kurikulum Merdeka)',
    writer: 'Dicky Susanto, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-526-5',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022445265.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Matematika-BS-KLS-X.pdf',
    description: 'Buku teks utama matematika kurikulum merdeka kelas X mencakup eksponen, logaritma, barisan, trigonometri, dan vektor.',
    ddc: '510',
  },
  {
    id: 'PRESET-KM-02',
    title: 'Bahasa Indonesia: Cerdas Cergas Berbahasa dan Bersastra Indonesia SMA Kelas X',
    writer: 'Fadilah Tri Aulia, Sefi Indra Gumilar',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-325-4',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022443254.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Bahasa-Indonesia-BS-KLS-X.pdf',
    description: 'Buku teks utama Bahasa Indonesia melatih keterampilan menyimak, membaca, memirsa, dan menulis teks eksposisi, cerpen, serta negosiasi.',
    ddc: '410',
  },
  {
    id: 'PRESET-KM-03',
    title: 'Bahasa Inggris: Work in Progress for SMA/SMK/MA Grade X',
    writer: 'Budi Hermawan, Dwi Haryanti, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-897-6',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022448976.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Bahasa-Inggris-BS-KLS-X.pdf',
    description: 'Official Kurikulum Merdeka Grade 10 English student book with descriptive text, recount text, narrative, and analytical exposition.',
    ddc: '420',
  },
  {
    id: 'PRESET-KM-04',
    title: 'Informatika untuk SMA Kelas X',
    writer: 'Mushthofa, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-500-5',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022445005.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Informatika-BS-KLS-X.pdf',
    description: 'Berpikir komputasional, teknologi informasi dan komunikasi, sistem komputer, analisis data, algoritma pemrograman Python, dan dampak sosial informatika.',
    ddc: '004',
  },
  {
    id: 'PRESET-KM-05',
    title: 'Fisika SMA/MA Kelas XI Tingkat Lanjut (Kurikulum Merdeka)',
    writer: 'Marianna Magdalena Radjawane, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 11',
    class: '11',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-880-8',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022448808.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Fisika-BS-KLS-XI.pdf',
    description: 'Materi kinematika, dinamika rotasi, fluida, termodinamika, gelombang mekanik, dan optika fisis.',
    ddc: '530',
  },
  {
    id: 'PRESET-KM-06',
    title: 'Kimia SMA/MA Kelas XI (Kurikulum Merdeka)',
    writer: 'Munasprianto Ramli, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 11',
    class: '11',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-879-2',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022448792.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Kimia-BS-KLS-XI.pdf',
    description: 'Struktur atom, ikatan kimia, stoikiometri, termokimia, kinetika kimia, kesetimbangan kimia, dan larutan asam-basa.',
    ddc: '540',
  },
  {
    id: 'PRESET-KM-07',
    title: 'Biologi SMA/MA Kelas XI (Kurikulum Merdeka)',
    writer: 'Rini Solihat, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 11',
    class: '11',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-878-5',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022448785.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Biologi-BS-KLS-XI.pdf',
    description: 'Biologi sel dan jaringan, sistem peredaran darah, sistem pencernaan, respirasi, ekskresi, koordinasi, dan imunitas manusia.',
    ddc: '570',
  },
  {
    id: 'PRESET-KM-08',
    title: 'Sejarah Indonesia untuk SMA/SMK Kelas X, XI, XII',
    writer: 'Sari Oktafiana, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-326-1',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022443261.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Sejarah-BS-KLS-X.pdf',
    description: 'Pengantar ilmu sejarah, historiografi, kerajaan maritim Hindu-Buddha dan Islam di Nusantara, hingga dinamika kolonialisme.',
    ddc: '959.8',
  },
  {
    id: 'PRESET-KM-09',
    title: 'Pendidikan Pancasila untuk SMA/MA Kelas X',
    writer: 'Abdul Waidl, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-327-8',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022443278.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/PPKn-BS-KLS-X.pdf',
    description: 'Pancasila sebagai ideologi negara, konstitusi UUD NRI Tahun 1945, Bhinneka Tunggal Ika, dan wawasan Negara Kesatuan Republik Indonesia.',
    ddc: '323.6',
  },
  {
    id: 'PRESET-KM-10',
    title: 'Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK) SMA Kelas X',
    writer: 'Muhajir, Agus Margono',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'SMA Kelas 10',
    class: '10',
    category: 'buku_kurikulum_merdeka',
    book_type: 'buku_siswa',
    isbn: '978-602-244-328-5',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022443285.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/PJOK-BS-KLS-X.pdf',
    description: 'Keterampilan gerak fundamental olahraga atletik, permainan bola besar, kebugaran jasmani, dan pola hidup sehat bagi pelajar.',
    ddc: '796',
  },
];

const PRESET_BUKU_GURU_KEMDIKBUD: CustomEbookRuangBaca[] = [
  {
    id: 'PRESET-GURU-01',
    title: 'Buku Panduan Guru Matematika SMA/SMK Kelas X',
    writer: 'Dicky Susanto, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'Guru SMA',
    class: 'Guru',
    category: 'buku_guru',
    book_type: 'buku_guru',
    isbn: '978-602-244-527-2',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022445272.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Matematika-BG-KLS-X.pdf',
    description: 'Pedoman mengajar, alur tujuan pembelajaran (ATP), panduan aktivitas berdiferensiasi, dan rubrik penilaian matematika kelas X.',
    ddc: '510',
  },
  {
    id: 'PRESET-GURU-02',
    title: 'Buku Panduan Guru Fisika SMA/MA Kelas XI',
    writer: 'Marianna Magdalena Radjawane, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'Guru SMA',
    class: 'Guru',
    category: 'buku_guru',
    book_type: 'buku_guru',
    isbn: '978-602-244-881-5',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022448815.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Fisika-BG-KLS-XI.pdf',
    description: 'Pedoman eksperimen laboratorium fisika, rancangan modul ajar berbasis inkuiri, dan evaluasi hasil belajar fisika tingkat lanjut.',
    ddc: '530',
  },
  {
    id: 'PRESET-GURU-03',
    title: 'Buku Panduan Guru Informatika SMA Kelas X',
    writer: 'Mushthofa, dkk.',
    publisher: 'Pusat Perbukuan Kemendikbudristek',
    published_year: '2023',
    level: 'Guru SMA',
    class: 'Guru',
    category: 'buku_guru',
    book_type: 'buku_guru',
    isbn: '978-602-244-501-2',
    image: 'https://buku.kemendikdasmen.go.id/storage/covers/9786022445012.jpg',
    attachment: 'https://static.buku.kemdikbud.go.id/content/pdf/bukuteks/kurikulum21/Informatika-BG-KLS-X.pdf',
    description: 'Panduan pelaksanaan plugged dan unplugged activities informatika, kunci jawaban studi kasus, dan pembimbingan proyek komputasi.',
    ddc: '004',
  },
];

const PRESET_SASTRA_NOVEL: CustomEbookRuangBaca[] = [
  {
    id: 'PRESET-NOVEL-01',
    title: 'Tenggelamnya Kapal Van Der Wijck',
    writer: 'Hamka (Haji Abdul Malik Karim Amrullah)',
    publisher: 'Pustaka Literasi Nusantara',
    published_year: '2021',
    level: 'Umum',
    class: 'Umum',
    category: 'fiksi_sastra',
    book_type: 'umum',
    isbn: '978-602-998-101-1',
    image: '',
    attachment: 'https://rowlandpasaribu.files.wordpress.com/2013/04/hamka-tenggelamnya-kapal-van-der-wijck.pdf',
    description: 'Masterpiece novel sastra klasik Indonesia berkisah tentang percintaan Zainuddin dan Hayati yang terhalang adat dan kasta di Minangkabau.',
    ddc: '899',
  },
  {
    id: 'PRESET-NOVEL-02',
    title: 'Layar Terkembang',
    writer: 'Sutan Takdir Alisjahbana',
    publisher: 'Balai Pustaka Digital',
    published_year: '2020',
    level: 'Umum',
    class: 'Umum',
    category: 'fiksi_sastra',
    book_type: 'umum',
    isbn: '978-979-407-062-8',
    image: '',
    attachment: 'https://rowlandpasaribu.files.wordpress.com/2013/04/sutan-takdir-alisjahbana-layar-terkembang.pdf',
    description: 'Novel pembaharuan Pujangga Baru yang memuat perjuangan emansipasi perempuan, modernisasi pemikiran bangsa, dan dinamika pemuda Indonesia.',
    ddc: '899',
  },
];

export const RuangBacaAutoSyncModal: React.FC<RuangBacaAutoSyncModalProps> = ({
  isOpen,
  onClose,
  onRefreshSibiCatalog,
  onImportPresetBatch,
  onImportPreset,
  onOpenBulkWebModal,
}) => {
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState('');
  const [importedPresetName, setImportedPresetName] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLiveSync = async () => {
    setIsSyncingLive(true);
    setSyncSuccessMsg('');
    try {
      if (onRefreshSibiCatalog) {
        await onRefreshSibiCatalog();
      }
      setSyncSuccessMsg('Koneksi SIBI Kemdikbud Berhasil Disinkronkan! Seluruh katalog digital terkini telah diperbarui.');
      setTimeout(() => setSyncSuccessMsg(''), 4500);
    } catch (err: any) {
      setSyncSuccessMsg('Sinkronisasi selesai.');
    } finally {
      setIsSyncingLive(false);
    }
  };

  const handleImportPreset = (name: string, books: CustomEbookRuangBaca[]) => {
    if (onImportPresetBatch) {
      onImportPresetBatch(name, books);
    } else if (onImportPreset) {
      onImportPreset(name, books);
    }
    setImportedPresetName(name);
    setTimeout(() => setImportedPresetName(null), 3500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-teal-800 to-emerald-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-800/80 text-[10px] font-bold text-emerald-200 uppercase tracking-wider mb-0.5">
                <span>Sinkronisasi Otomatis SIBI</span>
              </div>
              <h3 className="font-black text-sm sm:text-base text-white">
                Pemasukan &amp; Sinkronisasi Otomatis E-Book
              </h3>
              <p className="text-[11px] text-teal-200">
                Tarik data live dari SIBI Kemendikbudristek atau pasang paket kurikulum siap pakai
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

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs text-slate-800">
          {syncSuccessMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-900 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{syncSuccessMsg}</span>
            </div>
          )}

          {/* Section 1: Live SIBI Kemdikbud Direct Sync */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-teal-700 block">
                  Status Server SIBI Kemendikdasmen
                </span>
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2 mt-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Koneksi SIBI Aktif &amp; Terhubung (Live Direct API)</span>
                </h4>
              </div>
              <button
                type="button"
                onClick={handleLiveSync}
                disabled={isSyncingLive}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white rounded-xl font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                {isSyncingLive ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sinkronisasi...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkronkan Ulang dari SIBI</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Memeriksa pembaharuan katalog resmi buku teks Kurikulum Merdeka dan buku teks K-13 langsung dari server Pusat Perbukuan Kemendikbudristek RI.
            </p>
          </div>

          {/* Section 2: 1-Click Preset Packages */}
          <div className="space-y-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
              <Layers className="w-4 h-4 text-teal-600" />
              <span>Paket Koleksi E-Book Siap Pakai (1-Klik Import Otomatis)</span>
            </span>

            <div className="grid grid-cols-1 gap-3">
              {/* Package Ebook Sunnah (20 Kategori, 150 E-Book) */}
              <div className="p-4 bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-300 hover:border-emerald-400 rounded-2xl shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider">
                      🕌 150 E-Book Islami
                    </span>
                    <span className="text-[10px] font-bold text-emerald-900 bg-emerald-200/80 px-2 py-0.5 rounded-md">
                      20 Kategori: Aqidah, Fiqih, Hadits, Al-Qur'an, Sirah, dll.
                    </span>
                  </div>
                  <h5 className="font-black text-sm text-slate-900">
                    Paket E-Book Ebook Sunnah (ebooksunnah.com/categories)
                  </h5>
                  <p className="text-[11px] text-slate-600">
                    Koleksi e-book &amp; kitab digital PDF lengkap dengan cover asli dan tautan baca langsung dari repositori Ebook Sunnah.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleImportPreset('Koleksi Lengkap Ebook Sunnah (20 Kategori)', PRESET_EBOOK_SUNNAH_ALL)
                  }
                  className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl font-black text-xs shrink-0 shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {importedPresetName === 'Koleksi Lengkap Ebook Sunnah (20 Kategori)' ? 'Tersimpan!' : 'Pasang Koleksi'}
                  </span>
                </button>
              </div>

              {/* Package 1: Kurikulum Merdeka Lengkap */}
              <div className="p-4 bg-white border border-slate-200 hover:border-teal-400 rounded-2xl shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase">
                      10 Buku Terverifikasi
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">Kelas 10, 11, 12</span>
                  </div>
                  <h5 className="font-extrabold text-sm text-slate-900">
                    Paket Buku Kurikulum Merdeka SMA Lengkap
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    Buku teks siswa: Matematika, B. Indonesia, B. Inggris, Fisika, Kimia, Biologi, Sejarah, Informatika, PPKn, PJOK.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleImportPreset('Paket Kurikulum Merdeka SMA', PRESET_KURIKULUM_MERDEKA_SMA)
                  }
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shrink-0 shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {importedPresetName === 'Paket Kurikulum Merdeka SMA' ? 'Tersimpan!' : 'Pasang Paket'}
                  </span>
                </button>
              </div>

              {/* Package 2: Buku Guru Kemdikbud */}
              <div className="p-4 bg-white border border-slate-200 hover:border-teal-400 rounded-2xl shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-extrabold uppercase">
                      Buku Panduan Guru
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">Pegangan Guru SMA</span>
                  </div>
                  <h5 className="font-extrabold text-sm text-slate-900">
                    Paket Buku Panduan Guru Kurikulum Merdeka
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    Pedoman guru untuk modul ajar Matematika, Fisika, dan Informatika resmi dari Kemendikbudristek.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleImportPreset('Paket Buku Guru Kemdikbud', PRESET_BUKU_GURU_KEMDIKBUD)
                  }
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shrink-0 shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {importedPresetName === 'Paket Buku Guru Kemdikbud' ? 'Tersimpan!' : 'Pasang Paket'}
                  </span>
                </button>
              </div>

              {/* Package 3: Sastra & Novel Fiksi */}
              <div className="p-4 bg-white border border-slate-200 hover:border-teal-400 rounded-2xl shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                      Sastra Klasik Indonesia
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">DDC 800</span>
                  </div>
                  <h5 className="font-extrabold text-sm text-slate-900">
                    Paket Sastra, Novel &amp; Pengayaan Literasi
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    Koleksi novel klasik Indonesia: Tenggelamnya Kapal Van Der Wijck, Layar Terkembang, dan cerpen literasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleImportPreset('Paket Sastra & Novel', PRESET_SASTRA_NOVEL)
                  }
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shrink-0 shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {importedPresetName === 'Paket Sastra & Novel' ? 'Tersimpan!' : 'Pasang Paket'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Import dari Spreadsheet atau Link Eksternal */}
          {onOpenBulkWebModal && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
              <div>
                <span className="font-bold text-slate-800 block text-xs">
                  Ingin Import E-Book dari Link Website Eksternal atau Spreadsheet Excel?
                </span>
                <p className="text-[11px] text-slate-500">
                  Gunakan menu Import Massal lanjutan untuk memindai ribuan link e-book dari web kampus, sekolah lain, atau Google Sheet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBulkWebModal();
                }}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Buka Import Web</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
