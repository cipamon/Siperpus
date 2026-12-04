import React, { useState } from 'react';
import {
  ArrowRight,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import pixarSirkulasiBarcode from '../assets/images/pixar_sirkulasi_barcode_1796398069383.jpg';
import pixarOpacBooks from '../assets/images/pixar_opac_books_1796269593902.jpg';
import pixarRuangBaca from '../assets/images/pixar_ruang_baca_1796269595512.jpg';
import pixarReferensiRiset from '../assets/images/pixar_referensi_riset_1796398070517.jpg';
import pixarRequestBuku from '../assets/images/pixar_request_buku_1796269598752.jpg';
import pixarJejaringDunia from '../assets/images/pixar_onesearch_id_1796361093180.jpg';
import pixarRuangAc from '../assets/images/pixar_ruang_ac_1796398070875.jpg';
import pixarPojokSantai from '../assets/images/pixar_pojok_santai_1796398072712.jpg';
import pixarRuangDiskusi from '../assets/images/pixar_ruang_diskusi_1796398073851.jpg';
import pixarKioskBukuTamu from '../assets/images/pixar_buku_tamu_1796269595357.jpg';
import pixarWifiDaya from '../assets/images/pixar_wifi_daya_1796398073942.jpg';
import pixarLokerRak from '../assets/images/pixar_loker_rak_1796398098304.jpg';
import pixarDutaLiterasi from '../assets/images/pixar_duta_literasi_1796398098761.jpg';
import pixarGlsPojok from '../assets/images/pixar_gls_pojok_1796398099830.jpg';
import pixarOrientasiKompas from '../assets/images/pixar_orientasi_kompas_1796398099984.jpg';
import pixarHelpdeskAnggota from '../assets/images/pixar_helpdesk_anggota_1796398100781.jpg';
import {
  INDONESIAN_LIBRARY_PORTALS,
  JOURNAL_PORTALS,
  WORLD_REPOSITORY_PORTALS,
} from '../data/externalLibraries';

interface FasilitasLayananSectionProps {
  schoolName?: string;
  maxLoanBooks?: number;
  loanDays?: number;
  /** 'tabbed' keeps Beranda compact & interactive; 'full' shows all groups expanded on Informasi page */
  variant?: 'tabbed' | 'full';
  onGoToOpac?: () => void;
  onGoToRuangBaca?: () => void;
  onGoToBukuTamu?: () => void;
  onGoToRequestBuku?: () => void;
  onGoToJejaring?: () => void;
  onGoToInfo?: () => void;
}

interface FeatureItem {
  id: string;
  title: string;
  meta: string;
  description: string;
  pixarIcon: string;
  surfaceClass: string;
  actionLabel?: string;
  actionKey?: 'opac' | 'ruangbaca' | 'bukutamu' | 'requestbuku' | 'jejaring';
}

export const FasilitasLayananSection: React.FC<FasilitasLayananSectionProps> = ({
  schoolName = 'SMA Negeri 1 Kudus',
  maxLoanBooks = 3,
  loanDays = 7,
  variant = 'tabbed',
  onGoToOpac,
  onGoToRuangBaca,
  onGoToBukuTamu,
  onGoToRequestBuku,
  onGoToJejaring,
  onGoToInfo,
}) => {
  const [activeTab, setActiveTab] = useState<'layanan' | 'sarana' | 'program'>('layanan');

  const layananUnggulan: FeatureItem[] = [
    {
      id: 'sirkulasi',
      title: 'Sirkulasi Otomatis & Barcode',
      meta: `Maks. ${maxLoanBooks} buku · ${loanDays} hari`,
      description:
        'Layanan peminjaman, pengembalian, dan perpanjangan koleksi terintegrasi dengan pemindaian kartu anggota/QR serta barcode eksemplar.',
      pixarIcon: pixarSirkulasiBarcode,
      surfaceClass: 'bg-[#E8F2FF]',
    },
    {
      id: 'opac',
      title: 'Katalog OPAC & Panduan Rak DDC',
      meta: 'Pencarian real-time · 24 jam',
      description:
        'Telusuri ketersediaan buku cetak berdasarkan judul, pengarang, subjek, ISBN, hingga nomor panggil dan lokasi rak fisik secara instan.',
      pixarIcon: pixarOpacBooks,
      surfaceClass: 'bg-[#EEF2FF]',
      actionLabel: 'Buka Katalog OPAC',
      actionKey: 'opac',
    },
    {
      id: 'ruang-baca-virtual',
      title: 'Ruang Baca Virtual & E-Book',
      meta: 'Buku teks & nonteks digital',
      description:
        'Baca dan unduh koleksi buku pelajaran Kurikulum Merdeka, buku pengayaan, serta bahan bacaan literasi langsung dari perangkat Anda.',
      pixarIcon: pixarRuangBaca,
      surfaceClass: 'bg-[#CCFBF1]',
      actionLabel: 'Buka Ruang Baca',
      actionKey: 'ruangbaca',
    },
    {
      id: 'referensi-riset',
      title: 'Layanan Referensi & Bimbingan Riset',
      meta: 'KTI · OSN · UTBK',
      description:
        'Pendampingan penelusuran literatur ilmiah, koleksi kamus/ensiklopedia, rujukan olimpiade, dan penulisan karya tulis ilmiah bagi siswa dan guru.',
      pixarIcon: pixarReferensiRiset,
      surfaceClass: 'bg-[#FEF3C7]',
    },
    {
      id: 'request-bebas-pustaka',
      title: 'Request Buku & Bebas Pustaka',
      meta: 'Usulan daring · Verifikasi cepat',
      description:
        'Warga sekolah dapat mengusulkan judul buku baru untuk pengadaan perpustakaan serta mengurus surat keterangan bebas pustaka secara tertib.',
      pixarIcon: pixarRequestBuku,
      surfaceClass: 'bg-[#DCFCE7]',
      actionLabel: 'Ajukan Request Buku',
      actionKey: 'requestbuku',
    },
    {
      id: 'jejaring-mitra',
      title: 'Jejaring Perpustakaan & Jurnal Ilmiah',
      meta: `${
        INDONESIAN_LIBRARY_PORTALS.length +
        WORLD_REPOSITORY_PORTALS.length +
        JOURNAL_PORTALS.length
      } portal & jurnal terverifikasi`,
      description:
        'Akses satu pintu ke Perpusnas RI, Perpusda Jateng & Kudus, perpustakaan PTN, repositori dunia, serta lebih dari 70 portal jurnal ilmiah nasional dan internasional.',
      pixarIcon: pixarJejaringDunia,
      surfaceClass: 'bg-[#E0F2FE]',
      actionLabel: 'Jelajahi Jejaring Perpus',
      actionKey: 'jejaring',
    },
  ];

  const saranaPenunjang: FeatureItem[] = [
    {
      id: 'ruang-baca-ac',
      title: 'Ruang Baca Ber-AC & Ergonomis',
      meta: 'Nyaman · Pencahayaan optimal',
      description:
        'Area baca luas berpendingin ruangan dengan meja belajar individu, sirkulasi udara baik, dan pencahayaan ramah mata untuk fokus belajar.',
      pixarIcon: pixarRuangAc,
      surfaceClass: 'bg-[#E0F2FE]',
    },
    {
      id: 'pojok-literasi',
      title: 'Pojok Literasi & Area Baca Santai',
      meta: 'Fiksi · Majalah · Koran',
      description:
        'Zona baca santai dilengkapi tempat duduk nyaman untuk menikmati koleksi novel, buku motivasi, terbitan berkala, dan karya siswa.',
      pixarIcon: pixarPojokSantai,
      surfaceClass: 'bg-[#FEF3C7]',
    },
    {
      id: 'ruang-diskusi',
      title: 'Area Diskusi & Belajar Kelompok',
      meta: 'Kolaborasi · Proyek P5 & KIR',
      description:
        'Meja diskusi bersama untuk kerja kelompok, presentasi kecil, bedah buku, dan pembinaan klub literasi maupun ekstrakurikuler ilmiah.',
      pixarIcon: pixarRuangDiskusi,
      surfaceClass: 'bg-[#EEF2FF]',
    },
    {
      id: 'kiosk-opac',
      title: 'Komputer Kiosk OPAC & Buku Tamu',
      meta: 'Presensi QR · Akses katalog',
      description:
        'Perangkat komputer layanan mandiri di area masuk untuk mengisi presensi Buku Tamu digital dan mencari letak buku di rak dengan cepat.',
      pixarIcon: pixarKioskBukuTamu,
      surfaceClass: 'bg-[#DBEAFE]',
      actionLabel: 'Isi Buku Tamu',
      actionKey: 'bukutamu',
    },
    {
      id: 'wifi-daya',
      title: 'Wi-Fi Sekolah & Titik Stop Kontak',
      meta: 'Internet belajar · Isi daya',
      description:
        'Koneksi jaringan internet sekolah untuk penelusuran jurnal dan e-book serta ketersediaan stop kontak di area meja baca laptop.',
      pixarIcon: pixarWifiDaya,
      surfaceClass: 'bg-[#DCFCE7]',
    },
    {
      id: 'loker-rak',
      title: 'Loker Penitipan Tas & Rak DDC',
      meta: 'Tertib · Aman & Terklasifikasi',
      description:
        'Loker penyimpanan tas pemustaka di dekat pintu masuk, pengawasan CCTV ruangan, dan penataan koleksi sistematis kelas DDC 000–999.',
      pixarIcon: pixarLokerRak,
      surfaceClass: 'bg-[#F1F5F9]',
    },
  ];

  const programKhusus: FeatureItem[] = [
    {
      id: 'duta-literasi',
      title: 'Apresiasi Duta Literasi & Pemustaka Teraktif',
      meta: 'Rekap bulanan & semester',
      description:
        'Pemeringkatan otomatis pemustaka paling rajin berkunjung dan meminjam buku sebagai motivasi budaya baca warga sekolah.',
      pixarIcon: pixarDutaLiterasi,
      surfaceClass: 'bg-[#FEF3C7]',
    },
    {
      id: 'gls-pojok-kelas',
      title: 'Gerakan Literasi Sekolah & Pojok Baca Kelas',
      meta: 'Rotasi koleksi · Resensi buku',
      description:
        'Dukungan penyediaan paket bacaan untuk pojok baca kelas, kegiatan 15 menit membaca, lomba resensi, dan pameran buku tematik.',
      pixarIcon: pixarGlsPojok,
      surfaceClass: 'bg-[#DBEAFE]',
    },
    {
      id: 'orientasi-pemustaka',
      title: 'Orientasi Pemustaka & Literasi Informasi',
      meta: 'Siswa baru · Etika riset',
      description:
        'Edukasi pemanfaatan OPAC, membaca label nomor panggil DDC, verifikasi sumber ilmiah, serta tata tertib layanan perpustakaan.',
      pixarIcon: pixarOrientasiKompas,
      surfaceClass: 'bg-[#CCFBF1]',
    },
    {
      id: 'helpdesk-bebas-pustaka',
      title: 'Layanan Helpdesk & Administrasi Keanggotaan',
      meta: 'Kartu anggota · Konsultasi daring',
      description:
        'Pendaftaran anggota mandiri, cetak kartu perpustakaan ber-QR, serta bantuan cepat petugas melalui kanal kontak resmi perpustakaan.',
      pixarIcon: pixarHelpdeskAnggota,
      surfaceClass: 'bg-[#F3E8FF]',
    },
  ];

  const handleAction = (key?: FeatureItem['actionKey']) => {
    if (!key) return;
    if (key === 'opac') onGoToOpac?.();
    else if (key === 'ruangbaca') onGoToRuangBaca?.();
    else if (key === 'bukutamu') onGoToBukuTamu?.();
    else if (key === 'requestbuku') onGoToRequestBuku?.();
    else if (key === 'jejaring') onGoToJejaring?.();
  };

  const renderCards = (items: FeatureItem[], colsClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3') => (
    <div className={`grid ${colsClass} gap-3.5 sm:gap-4`}>
      {items.map((item) => {
        const canTrigger =
          (item.actionKey === 'opac' && Boolean(onGoToOpac)) ||
          (item.actionKey === 'ruangbaca' && Boolean(onGoToRuangBaca)) ||
          (item.actionKey === 'bukutamu' && Boolean(onGoToBukuTamu)) ||
          (item.actionKey === 'requestbuku' && Boolean(onGoToRequestBuku)) ||
          (item.actionKey === 'jejaring' && Boolean(onGoToJejaring));

        return (
          <div
            key={item.id}
            className="group flex flex-col justify-between p-4 rounded-2xl bg-[#F9FBFF] border border-slate-200/80 hover:bg-white hover:border-blue-200 hover:shadow-[0_12px_26px_-14px_rgba(37,99,235,0.22)] hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="space-y-2.5">
              <div className="flex items-start gap-3.5">
                <div
                  className={`relative w-14 h-14 rounded-2xl overflow-hidden shrink-0 ring-1 ring-slate-200/80 shadow-[0_8px_18px_-6px_rgba(15,23,42,0.18)] ${item.surfaceClass}`}
                >
                  <img
                    src={item.pixarIcon}
                    alt={`Ikon 3D ${item.title}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="min-w-0 pt-0.5">
                  <h3 className="text-sm font-extrabold text-slate-900 leading-snug group-hover:text-[#2563EB] transition-colors">
                    {item.title}
                  </h3>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {item.meta}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.description}
              </p>
            </div>

            {canTrigger && item.actionLabel && (
              <div className="pt-3 mt-3 border-t border-slate-200/60">
                <button
                  type="button"
                  onClick={() => handleAction(item.actionKey)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  if (variant === 'full') {
    return (
      <div className="space-y-6">
        {/* 1. Fasilitas & Layanan Unggulan */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
              Layanan Utama Pemustaka
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Fasilitas &amp; <span className="text-[#2563EB]">Layanan Unggulan</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Ragam layanan perpustakaan terpadu {schoolName} untuk mendukung kegiatan belajar, literasi, dan penelitian warga sekolah.
            </p>
          </div>
          {renderCards(layananUnggulan)}
        </section>

        {/* 2. Sarana Penunjang & Zona Ruang */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
              Infrastruktur &amp; Kenyamanan Belajar
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Sarana <span className="text-[#2563EB]">Penunjang &amp; Zona Ruang</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Dukungan fasilitas fisik, ruang baca nyaman, dan perangkat digital yang dirancang agar kegiatan membaca dan diskusi berjalan optimal.
            </p>
          </div>
          {renderCards(saranaPenunjang)}
        </section>

        {/* 3. Program Literasi & Layanan Khusus */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-sm space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
              Penguatan Budaya Baca
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Program Literasi &amp; <span className="text-[#2563EB]">Layanan Khusus</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Inisiatif pembinaan literasi, apresiasi pemustaka aktif, serta pendampingan pemanfaatan sumber informasi sekolah.
            </p>
          </div>
          {renderCards(programKhusus, 'grid-cols-1 sm:grid-cols-2')}
        </section>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="fasilitas-layanan-heading"
      className="bg-white rounded-3xl border border-slate-200/70 shadow-[0_8px_28px_-12px_rgba(14,52,126,0.09)] p-5 sm:p-6 space-y-5"
    >
      {/* Header + Interactive Category Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#2563EB]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Standar Layanan &amp; Kenyamanan Belajar</span>
          </div>
          <h2
            id="fasilitas-layanan-heading"
            className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
          >
            Fasilitas, Layanan Unggulan &amp;{' '}
            <span className="text-[#2563EB]">Sarana Penunjang</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Kenali layanan utama, sarana penunjang ruang baca, dan program literasi yang tersedia bagi seluruh warga {schoolName}.
          </p>
        </div>

        {/* Functional Tab Switcher */}
        <div
          role="tablist"
          aria-label="Kategori Fasilitas dan Layanan Perpustakaan"
          className="inline-flex items-center gap-1 p-1 bg-[#F1F6FF] border border-blue-100 rounded-full self-start lg:self-auto overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {[
            { id: 'layanan' as const, label: 'Layanan Unggulan', count: layananUnggulan.length },
            { id: 'sarana' as const, label: 'Sarana Penunjang', count: saranaPenunjang.length },
            { id: 'program' as const, label: 'Program & Layanan Khusus', count: programKhusus.length },
          ].map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}{' '}
                <span className={`tabular-nums ${selected ? 'text-blue-100' : 'text-slate-400'}`}>
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'layanan' && renderCards(layananUnggulan)}
      {activeTab === 'sarana' && renderCards(saranaPenunjang)}
      {activeTab === 'program' && renderCards(programKhusus, 'grid-cols-1 sm:grid-cols-2')}

      {/* Concise Footer Link */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-500">
          <FileCheck2 className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>
            Seluruh fasilitas dan layanan dapat dimanfaatkan gratis oleh siswa, guru, dan tenaga kependidikan aktif.
          </span>
        </div>
        {onGoToInfo && (
          <button
            type="button"
            onClick={onGoToInfo}
            className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <span>Lihat Profil &amp; Tata Tertib Lengkap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </section>
  );
};
