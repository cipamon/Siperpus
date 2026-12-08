import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Printer,
  Search,
  CheckSquare,
  Square,
  Check,
  X,
  Palette,
  RotateCcw,
  Edit3,
  Upload,
  Image as ImageIcon,
  Trash2,
  Eye,
  Loader2,
  LayoutTemplate,
  Barcode as BarcodeIcon,
  Sliders,
  QrCode as QrCodeIcon,
  Camera,
  Download,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota } from '../types';
import {
  KartuAnggota,
  KTA_TEMPLATES,
  KTA_COLOR_THEMES,
  KTA_CARD_SIZES,
  KTA_PRINT_LAYOUTS,
} from '../components/KartuAnggota';
import { QrMemberModal } from '../components/QrMemberModal';
import { MemberPhotoStudioModal } from '../components/MemberPhotoStudioModal';
import { BulkPhotoByNameModal } from '../components/BulkPhotoByNameModal';
import {
  downloadMemberCardPng,
  printMemberCardsIdentical,
} from '../utils/printAndDownload';
import { hasOfficialMemberPhoto } from '../utils/memberPhotoHelper';

interface KartuAnggotaViewProps {
  dbState: DatabaseState;
  preSelectedMemberId?: string | null;
}

export const KartuAnggotaView: React.FC<KartuAnggotaViewProps> = ({
  dbState,
  preSelectedMemberId,
}) => {
  const { anggota, settings, currentUser } = dbState;
  const isStaffOrAdmin =
    !currentUser ||
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'PETUGAS' ||
    currentUser.role === 'PIMPINAN';

  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(
    preSelectedMemberId ? [preSelectedMemberId] : anggota.slice(0, 4).map((a) => a.id)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterKelas, setFilterKelas] = useState('');
  const [pickerLimit, setPickerLimit] = useState(60);
  const [showBackOfCard, setShowBackOfCard] = useState(true);
  const selectedMemberIdSet = React.useMemo(() => new Set(selectedMemberIds), [selectedMemberIds]);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingKta, setIsSavingKta] = useState(false);
  const [qrModalMember, setQrModalMember] = useState<Anggota | null>(null);
  const [photoModalMember, setPhotoModalMember] = useState<Anggota | null>(null);
  const [isBulkPhotoModalOpen, setIsBulkPhotoModalOpen] = useState(false);
  const [bulkPhotoNotice, setBulkPhotoNotice] = useState('');

  const [activeKtaSubmenu, setActiveKtaSubmenu] = useState<
    'anggota' | 'paket' | 'logo_tema' | 'isian_ttd' | null
  >('anggota');
  const [activeTtdCardTab, setActiveTtdCardTab] = useState<'perpus' | 'osis' | 'id_card'>('perpus');

  // KTA Edit Form state
  const [ktaForm, setKtaForm] = useState({
    ktaHeaderSekolah: settings.ktaHeaderSekolah || settings.namaSekolah || 'SMA NEGERI 1 KUDUS',
    ktaHeaderPerpus: settings.ktaHeaderPerpus || settings.namaPerpustakaan || 'PERPUSTAKAAN SEKOLAH',
    ktaTagline: settings.ktaTagline || settings.tagline || 'Bersinergi • Berinovasi • Berprestasi',
    ktaInisialLogo: settings.ktaInisialLogo || 'SMASA',
    ktaLogoUrl: settings.ktaLogoUrl || '',
    ktaLogoPemprovUrl: settings.ktaLogoPemprovUrl || '',
    ktaLogoOsisUrl: settings.ktaLogoOsisUrl || '',
    ktaGunakanLogoWeb: settings.ktaGunakanLogoWeb ?? true,
    ktaKotaTitimangsa: settings.ktaKotaTitimangsa || 'Kudus',
    // TTD & Stempel Kartu Perpustakaan (KTA)
    ktaJabatanPenandatangan: settings.ktaJabatanPenandatangan || 'Kepala Perpustakaan,',
    ktaNamaPenandatangan: settings.ktaNamaPenandatangan || settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
    ktaNipPenandatangan: settings.ktaNipPenandatangan || settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
    ktaPerpusTtdUrl: settings.ktaPerpusTtdUrl || settings.ttdKepalaPerpustakaanUrl || '',
    ktaPerpusStempelUrl: settings.ktaPerpusStempelUrl || settings.stempelKepalaPerpustakaanUrl || '',
    ktaPerpusTampilkanTtd: settings.ktaPerpusTampilkanTtd ?? true,
    ktaPerpusTampilkanStempel: settings.ktaPerpusTampilkanStempel ?? true,
    ktaPerpusTtdUkuran: settings.ktaPerpusTtdUkuran ?? 100,
    ktaPerpusTtdOffsetX: settings.ktaPerpusTtdOffsetX ?? 0,
    ktaPerpusTtdOffsetY: settings.ktaPerpusTtdOffsetY ?? 0,
    ktaPerpusStempelUkuran: settings.ktaPerpusStempelUkuran ?? 100,
    ktaPerpusStempelOffsetX: settings.ktaPerpusStempelOffsetX ?? 0,
    ktaPerpusStempelOffsetY: settings.ktaPerpusStempelOffsetY ?? 0,
    // TTD & Stempel Kartu OSIS Siswa
    ktaOsisJabatanPenandatangan: settings.ktaOsisJabatanPenandatangan || settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
    ktaOsisNamaPenandatangan: settings.ktaOsisNamaPenandatangan || settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
    ktaOsisNipPenandatangan: settings.ktaOsisNipPenandatangan || settings.nipKepalaSekolah || '19691119 199512 1 003',
    ktaOsisTtdUrl: settings.ktaOsisTtdUrl || settings.ttdKepalaSekolahUrl || '',
    ktaOsisStempelUrl: settings.ktaOsisStempelUrl || settings.stempelKepalaSekolahUrl || '',
    ktaOsisTampilkanTtd: settings.ktaOsisTampilkanTtd ?? true,
    ktaOsisTampilkanStempel: settings.ktaOsisTampilkanStempel ?? true,
    ktaOsisTtdUkuran: settings.ktaOsisTtdUkuran ?? 100,
    ktaOsisTtdOffsetX: settings.ktaOsisTtdOffsetX ?? 0,
    ktaOsisTtdOffsetY: settings.ktaOsisTtdOffsetY ?? 0,
    ktaOsisStempelUkuran: settings.ktaOsisStempelUkuran ?? 100,
    ktaOsisStempelOffsetX: settings.ktaOsisStempelOffsetX ?? 0,
    ktaOsisStempelOffsetY: settings.ktaOsisStempelOffsetY ?? 0,
    // TTD & Stempel Kartu ID Card (Guru / Karyawan)
    ktaIdCardJabatanPenandatangan: settings.ktaIdCardJabatanPenandatangan || settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
    ktaIdCardNamaPenandatangan: settings.ktaIdCardNamaPenandatangan || settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
    ktaIdCardNipPenandatangan: settings.ktaIdCardNipPenandatangan || settings.nipKepalaSekolah || '19691119 199512 1 003',
    ktaIdCardTtdUrl: settings.ktaIdCardTtdUrl || settings.ttdKepalaSekolahUrl || '',
    ktaIdCardStempelUrl: settings.ktaIdCardStempelUrl || settings.stempelKepalaSekolahUrl || '',
    ktaIdCardTampilkanTtd: settings.ktaIdCardTampilkanTtd ?? true,
    ktaIdCardTampilkanStempel: settings.ktaIdCardTampilkanStempel ?? true,
    ktaIdCardTampilkanTtdDepan: settings.ktaIdCardTampilkanTtdDepan ?? false,
    ktaIdCardTtdUkuran: settings.ktaIdCardTtdUkuran ?? 100,
    ktaIdCardTtdOffsetX: settings.ktaIdCardTtdOffsetX ?? 0,
    ktaIdCardTtdOffsetY: settings.ktaIdCardTtdOffsetY ?? 0,
    ktaIdCardStempelUkuran: settings.ktaIdCardStempelUkuran ?? 100,
    ktaIdCardStempelOffsetX: settings.ktaIdCardStempelOffsetX ?? 0,
    ktaIdCardStempelOffsetY: settings.ktaIdCardStempelOffsetY ?? 0,
    // Pengaturan Isian Teks & Ukuran Elemen Kartu (Kartu Perpus, Kartu OSIS, Kartu ID)
    ktaOsisInstansiAtas:
      settings.ktaOsisInstansiAtas ||
      settings.kopInstansiAtas ||
      'PEMERINTAH PROVINSI JAWA TENGAH',
    ktaOsisDinas:
      settings.ktaOsisDinas ||
      settings.kopDinas ||
      'DINAS PENDIDIKAN DAN KEBUDAYAAN',
    ktaOsisAlamatSekolah:
      settings.ktaOsisAlamatSekolah ||
      'Jl. Pramuka No.41, Nganguk, Mlati Lor, Kec. Kota Kudus, Kabupaten Kudus 59319',
    ktaOsisKontakSekolah:
      settings.ktaOsisKontakSekolah ||
      `Telp./Fax. (0291) 431368 Email : ${settings.email || 'sma1kds@yahoo.co.id'} Website : ${settings.website || 'http://sma1kudus.sch.id'}`,
    ktaOsisTeksBerlaku:
      settings.ktaOsisTeksBerlaku || 'BERLAKU SELAMA\nMENJADI SISWA',
    ktaOsisUkuranTeksHeader: settings.ktaOsisUkuranTeksHeader ?? 100,
    ktaOsisUkuranTeksBiodata: settings.ktaOsisUkuranTeksBiodata ?? 100,
    ktaOsisUkuranFoto: settings.ktaOsisUkuranFoto ?? 100,
    ktaIdCardInstansiBaris1:
      settings.ktaIdCardInstansiBaris1 || 'PEMERINTAH PROVINSI',
    ktaIdCardInstansiBaris2:
      settings.ktaIdCardInstansiBaris2 || 'JAWA TENGAH',
    ktaIdCardPitaTeks:
      settings.ktaIdCardPitaTeks && settings.ktaIdCardPitaTeks !== 'DISDIKBUD'
        ? settings.ktaIdCardPitaTeks
        : 'DINAS PENDIDIKAN',
    ktaIdCardUkuranTeksHeader: settings.ktaIdCardUkuranTeksHeader ?? 100,
    ktaIdCardUkuranTeksPita: settings.ktaIdCardUkuranTeksPita ?? 100,
    ktaIdCardUkuranTeksNama: settings.ktaIdCardUkuranTeksNama ?? 100,
    ktaIdCardUkuranFoto: settings.ktaIdCardUkuranFoto ?? 100,
    ktaPerpusUkuranTeksHeader: settings.ktaPerpusUkuranTeksHeader ?? 100,
    ktaPerpusUkuranTeksBiodata: settings.ktaPerpusUkuranTeksBiodata ?? 100,
    ktaPerpusUkuranFoto: settings.ktaPerpusUkuranFoto ?? 100,
    ktaJudulTataTertib: settings.ktaJudulTataTertib || 'TATA TERTIB ANGGOTA PERPUSTAKAAN',
    ktaTataTertib: settings.ktaTataTertib || [
      'Kartu ini berlaku selama menjadi civitas akademika SMA Negeri 1 Kudus.',
      'Kartu anggota tidak dapat dipindahtangankan kepada orang lain.',
      'Wajib menunjukkan kartu ini saat meminjam buku dan berkunjung.',
      'Maksimal peminjaman 3 eksemplar selama 7 hari kalender.',
      'Keterlambatan pengembalian dikenakan denda sesuai ketentuan.',
      'Buku yang rusak atau hilang wajib diganti sesuai aturan perpustakaan.',
    ],
    ktaTeksFooter: settings.ktaTeksFooter || 'KARTU ANGGOTA PERPUSTAKAAN',
    ktaWarnaTema: settings.ktaWarnaTema || 'blue',
    ktaTemplate: (settings.ktaTemplate || 'klasik') as
      | 'klasik'
      | 'modern'
      | 'minimalis'
      | 'emas'
      | 'vertikal'
      | 'osis_siswa'
      | 'id_guru_disdikbud',
    ktaUkuranKartu: (settings.ktaUkuranKartu || 'cr80') as 'cr80' | 'id2' | 'b4_badge',
    ktaSusunanCetak: (settings.ktaSusunanCetak || 'perpus_depan_belakang') as
      | 'perpus_depan_belakang'
      | 'perpus_dan_osis'
      | 'perpus_dan_id_card'
      | 'id_card_saja'
      | 'osis_saja'
      | 'berdampingan'
      | 'atas_bawah'
      | 'depan_saja'
      | 'kartu_osis'
      | 'kartu_id_card',
    ktaSumberBarcode: (settings.ktaSumberBarcode || 'nisNip') as 'nisNip' | 'nomorAnggota' | 'nisn',
    ktaModeKode: (settings.ktaModeKode || 'barcode_dan_qr') as 'barcode_dan_qr' | 'qr_saja' | 'barcode_saja',
    ktaTampilkanQrCode: settings.ktaTampilkanQrCode ?? true,
    ktaBgImageUrl: settings.ktaBgImageUrl || '',
    ktaTampilkanFoto: settings.ktaTampilkanFoto ?? true,
    ktaTampilkanNomorAnggota: settings.ktaTampilkanNomorAnggota ?? true,
    ktaTampilkanMasaBerlaku: settings.ktaTampilkanMasaBerlaku ?? true,
    ktaTampilkanWatermark: settings.ktaTampilkanWatermark ?? true,
  });

  // Keep form in sync when settings change
  useEffect(() => {
    if (settings) {
      setKtaForm((prev) => ({
        ...prev,
        ktaHeaderSekolah: settings.ktaHeaderSekolah || settings.namaSekolah || prev.ktaHeaderSekolah,
        ktaHeaderPerpus: settings.ktaHeaderPerpus || settings.namaPerpustakaan || prev.ktaHeaderPerpus,
        ktaTagline: settings.ktaTagline || settings.tagline || prev.ktaTagline,
        ktaInisialLogo: settings.ktaInisialLogo || prev.ktaInisialLogo,
        ktaLogoUrl: settings.ktaLogoUrl ?? prev.ktaLogoUrl,
        ktaLogoPemprovUrl: settings.ktaLogoPemprovUrl ?? prev.ktaLogoPemprovUrl,
        ktaLogoOsisUrl: settings.ktaLogoOsisUrl ?? prev.ktaLogoOsisUrl,
        ktaGunakanLogoWeb: settings.ktaGunakanLogoWeb ?? prev.ktaGunakanLogoWeb,
        ktaKotaTitimangsa: settings.ktaKotaTitimangsa || prev.ktaKotaTitimangsa,
        ktaJabatanPenandatangan: settings.ktaJabatanPenandatangan || prev.ktaJabatanPenandatangan,
        ktaNamaPenandatangan: settings.ktaNamaPenandatangan || settings.kepalaPerpustakaan || prev.ktaNamaPenandatangan,
        ktaNipPenandatangan: settings.ktaNipPenandatangan || settings.nipKepalaPerpustakaan || prev.ktaNipPenandatangan,
        ktaPerpusTtdUrl: settings.ktaPerpusTtdUrl ?? settings.ttdKepalaPerpustakaanUrl ?? prev.ktaPerpusTtdUrl,
        ktaPerpusStempelUrl: settings.ktaPerpusStempelUrl ?? settings.stempelKepalaPerpustakaanUrl ?? prev.ktaPerpusStempelUrl,
        ktaPerpusTampilkanTtd: settings.ktaPerpusTampilkanTtd ?? prev.ktaPerpusTampilkanTtd,
        ktaPerpusTampilkanStempel: settings.ktaPerpusTampilkanStempel ?? prev.ktaPerpusTampilkanStempel,
        ktaPerpusTtdUkuran: settings.ktaPerpusTtdUkuran ?? prev.ktaPerpusTtdUkuran,
        ktaPerpusTtdOffsetX: settings.ktaPerpusTtdOffsetX ?? prev.ktaPerpusTtdOffsetX,
        ktaPerpusTtdOffsetY: settings.ktaPerpusTtdOffsetY ?? prev.ktaPerpusTtdOffsetY,
        ktaPerpusStempelUkuran: settings.ktaPerpusStempelUkuran ?? prev.ktaPerpusStempelUkuran,
        ktaPerpusStempelOffsetX: settings.ktaPerpusStempelOffsetX ?? prev.ktaPerpusStempelOffsetX,
        ktaPerpusStempelOffsetY: settings.ktaPerpusStempelOffsetY ?? prev.ktaPerpusStempelOffsetY,
        ktaOsisJabatanPenandatangan: settings.ktaOsisJabatanPenandatangan || settings.jabatanKepalaSekolah || prev.ktaOsisJabatanPenandatangan,
        ktaOsisNamaPenandatangan: settings.ktaOsisNamaPenandatangan || settings.kepalaSekolah || prev.ktaOsisNamaPenandatangan,
        ktaOsisNipPenandatangan: settings.ktaOsisNipPenandatangan || settings.nipKepalaSekolah || prev.ktaOsisNipPenandatangan,
        ktaOsisTtdUrl: settings.ktaOsisTtdUrl ?? settings.ttdKepalaSekolahUrl ?? prev.ktaOsisTtdUrl,
        ktaOsisStempelUrl: settings.ktaOsisStempelUrl ?? settings.stempelKepalaSekolahUrl ?? prev.ktaOsisStempelUrl,
        ktaOsisTampilkanTtd: settings.ktaOsisTampilkanTtd ?? prev.ktaOsisTampilkanTtd,
        ktaOsisTampilkanStempel: settings.ktaOsisTampilkanStempel ?? prev.ktaOsisTampilkanStempel,
        ktaOsisTtdUkuran: settings.ktaOsisTtdUkuran ?? prev.ktaOsisTtdUkuran,
        ktaOsisTtdOffsetX: settings.ktaOsisTtdOffsetX ?? prev.ktaOsisTtdOffsetX,
        ktaOsisTtdOffsetY: settings.ktaOsisTtdOffsetY ?? prev.ktaOsisTtdOffsetY,
        ktaOsisStempelUkuran: settings.ktaOsisStempelUkuran ?? prev.ktaOsisStempelUkuran,
        ktaOsisStempelOffsetX: settings.ktaOsisStempelOffsetX ?? prev.ktaOsisStempelOffsetX,
        ktaOsisStempelOffsetY: settings.ktaOsisStempelOffsetY ?? prev.ktaOsisStempelOffsetY,
        ktaIdCardJabatanPenandatangan: settings.ktaIdCardJabatanPenandatangan || settings.jabatanKepalaSekolah || prev.ktaIdCardJabatanPenandatangan,
        ktaIdCardNamaPenandatangan: settings.ktaIdCardNamaPenandatangan || settings.kepalaSekolah || prev.ktaIdCardNamaPenandatangan,
        ktaIdCardNipPenandatangan: settings.ktaIdCardNipPenandatangan || settings.nipKepalaSekolah || prev.ktaIdCardNipPenandatangan,
        ktaIdCardTtdUrl: settings.ktaIdCardTtdUrl ?? settings.ttdKepalaSekolahUrl ?? prev.ktaIdCardTtdUrl,
        ktaIdCardStempelUrl: settings.ktaIdCardStempelUrl ?? settings.stempelKepalaSekolahUrl ?? prev.ktaIdCardStempelUrl,
        ktaIdCardTampilkanTtd: settings.ktaIdCardTampilkanTtd ?? prev.ktaIdCardTampilkanTtd,
        ktaIdCardTampilkanStempel: settings.ktaIdCardTampilkanStempel ?? prev.ktaIdCardTampilkanStempel,
        ktaIdCardTampilkanTtdDepan: settings.ktaIdCardTampilkanTtdDepan ?? prev.ktaIdCardTampilkanTtdDepan,
        ktaIdCardTtdUkuran: settings.ktaIdCardTtdUkuran ?? prev.ktaIdCardTtdUkuran,
        ktaIdCardTtdOffsetX: settings.ktaIdCardTtdOffsetX ?? prev.ktaIdCardTtdOffsetX,
        ktaIdCardTtdOffsetY: settings.ktaIdCardTtdOffsetY ?? prev.ktaIdCardTtdOffsetY,
        ktaIdCardStempelUkuran: settings.ktaIdCardStempelUkuran ?? prev.ktaIdCardStempelUkuran,
        ktaIdCardStempelOffsetX: settings.ktaIdCardStempelOffsetX ?? prev.ktaIdCardStempelOffsetX,
        ktaIdCardStempelOffsetY: settings.ktaIdCardStempelOffsetY ?? prev.ktaIdCardStempelOffsetY,
        ktaOsisInstansiAtas: settings.ktaOsisInstansiAtas || settings.kopInstansiAtas || prev.ktaOsisInstansiAtas,
        ktaOsisDinas: settings.ktaOsisDinas || settings.kopDinas || prev.ktaOsisDinas,
        ktaOsisAlamatSekolah: settings.ktaOsisAlamatSekolah || prev.ktaOsisAlamatSekolah,
        ktaOsisKontakSekolah: settings.ktaOsisKontakSekolah || prev.ktaOsisKontakSekolah,
        ktaOsisTeksBerlaku: settings.ktaOsisTeksBerlaku || prev.ktaOsisTeksBerlaku,
        ktaOsisUkuranTeksHeader: settings.ktaOsisUkuranTeksHeader ?? prev.ktaOsisUkuranTeksHeader,
        ktaOsisUkuranTeksBiodata: settings.ktaOsisUkuranTeksBiodata ?? prev.ktaOsisUkuranTeksBiodata,
        ktaOsisUkuranFoto: settings.ktaOsisUkuranFoto ?? prev.ktaOsisUkuranFoto,
        ktaIdCardInstansiBaris1: settings.ktaIdCardInstansiBaris1 || prev.ktaIdCardInstansiBaris1,
        ktaIdCardInstansiBaris2: settings.ktaIdCardInstansiBaris2 || prev.ktaIdCardInstansiBaris2,
        ktaIdCardPitaTeks:
          settings.ktaIdCardPitaTeks && settings.ktaIdCardPitaTeks !== 'DISDIKBUD'
            ? settings.ktaIdCardPitaTeks
            : prev.ktaIdCardPitaTeks,
        ktaIdCardUkuranTeksHeader: settings.ktaIdCardUkuranTeksHeader ?? prev.ktaIdCardUkuranTeksHeader,
        ktaIdCardUkuranTeksPita: settings.ktaIdCardUkuranTeksPita ?? prev.ktaIdCardUkuranTeksPita,
        ktaIdCardUkuranTeksNama: settings.ktaIdCardUkuranTeksNama ?? prev.ktaIdCardUkuranTeksNama,
        ktaIdCardUkuranFoto: settings.ktaIdCardUkuranFoto ?? prev.ktaIdCardUkuranFoto,
        ktaPerpusUkuranTeksHeader: settings.ktaPerpusUkuranTeksHeader ?? prev.ktaPerpusUkuranTeksHeader,
        ktaPerpusUkuranTeksBiodata: settings.ktaPerpusUkuranTeksBiodata ?? prev.ktaPerpusUkuranTeksBiodata,
        ktaPerpusUkuranFoto: settings.ktaPerpusUkuranFoto ?? prev.ktaPerpusUkuranFoto,
        ktaJudulTataTertib: settings.ktaJudulTataTertib || prev.ktaJudulTataTertib,
        ktaTataTertib: settings.ktaTataTertib || prev.ktaTataTertib,
        ktaTeksFooter: settings.ktaTeksFooter || prev.ktaTeksFooter,
        ktaWarnaTema: settings.ktaWarnaTema || prev.ktaWarnaTema,
        ktaTemplate: (settings.ktaTemplate || prev.ktaTemplate || 'klasik') as any,
        ktaUkuranKartu: (settings.ktaUkuranKartu || prev.ktaUkuranKartu || 'cr80') as any,
        ktaSusunanCetak: (settings.ktaSusunanCetak || prev.ktaSusunanCetak || 'perpus_depan_belakang') as any,
        ktaSumberBarcode: (settings.ktaSumberBarcode || prev.ktaSumberBarcode || 'nisNip') as any,
        ktaModeKode: (settings.ktaModeKode || prev.ktaModeKode || 'barcode_dan_qr') as any,
        ktaTampilkanQrCode: settings.ktaTampilkanQrCode ?? prev.ktaTampilkanQrCode,
        ktaBgImageUrl: settings.ktaBgImageUrl ?? prev.ktaBgImageUrl,
        ktaTampilkanFoto: settings.ktaTampilkanFoto ?? prev.ktaTampilkanFoto,
        ktaTampilkanNomorAnggota: settings.ktaTampilkanNomorAnggota ?? prev.ktaTampilkanNomorAnggota,
        ktaTampilkanMasaBerlaku: settings.ktaTampilkanMasaBerlaku ?? prev.ktaTampilkanMasaBerlaku,
        ktaTampilkanWatermark: settings.ktaTampilkanWatermark ?? prev.ktaTampilkanWatermark,
      }));
    }
  }, [settings]);

  // Quick update helper for instant template/theme/barcode switching on main toolbar
  const handleQuickUpdateSetting = (partial: Partial<typeof ktaForm>) => {
    setKtaForm((prev) => ({ ...prev, ...partial }));
    db.updateSettings({
      ...settings,
      ...partial,
    });
  };

  // Generic image file upload helper for per-card TTD & Stempel
  const handleUploadCardImageField = (
    field: keyof typeof ktaForm,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleQuickUpdateSetting({
        [field]: reader.result as string,
      } as Partial<typeof ktaForm>);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadKtaLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      handleQuickUpdateSetting({
        ktaLogoUrl: dataUrl,
        ktaGunakanLogoWeb: false,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadLogoPemprov = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleQuickUpdateSetting({
        ktaLogoPemprovUrl: reader.result as string,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadLogoOsis = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleQuickUpdateSetting({
        ktaLogoOsisUrl: reader.result as string,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadKtaBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleQuickUpdateSetting({
        ktaBgImageUrl: reader.result as string,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleResetKtaToDefault = () => {
    const defaults: typeof ktaForm = {
      ktaHeaderSekolah: settings.namaSekolah || 'SMA NEGERI 1 KUDUS',
      ktaHeaderPerpus: settings.namaPerpustakaan || 'PERPUSTAKAAN SEKOLAH',
      ktaTagline: settings.tagline || 'Bersinergi • Berinovasi • Berprestasi',
      ktaInisialLogo: 'SMASA',
      ktaLogoUrl: '',
      ktaLogoPemprovUrl: '',
      ktaLogoOsisUrl: '',
      ktaGunakanLogoWeb: true,
      ktaKotaTitimangsa: 'Kudus',
      ktaJabatanPenandatangan: 'Kepala Perpustakaan,',
      ktaNamaPenandatangan: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      ktaNipPenandatangan: settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
      ktaPerpusTtdUrl: settings.ttdKepalaPerpustakaanUrl || '',
      ktaPerpusStempelUrl: settings.stempelKepalaPerpustakaanUrl || '',
      ktaPerpusTampilkanTtd: true,
      ktaPerpusTampilkanStempel: true,
      ktaPerpusTtdUkuran: 100,
      ktaPerpusTtdOffsetX: 0,
      ktaPerpusTtdOffsetY: 0,
      ktaPerpusStempelUkuran: 100,
      ktaPerpusStempelOffsetX: 0,
      ktaPerpusStempelOffsetY: 0,
      ktaOsisJabatanPenandatangan: settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
      ktaOsisNamaPenandatangan: settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
      ktaOsisNipPenandatangan: settings.nipKepalaSekolah || '19691119 199512 1 003',
      ktaOsisTtdUrl: settings.ttdKepalaSekolahUrl || '',
      ktaOsisStempelUrl: settings.stempelKepalaSekolahUrl || '',
      ktaOsisTampilkanTtd: true,
      ktaOsisTampilkanStempel: true,
      ktaOsisTtdUkuran: 100,
      ktaOsisTtdOffsetX: 0,
      ktaOsisTtdOffsetY: 0,
      ktaOsisStempelUkuran: 100,
      ktaOsisStempelOffsetX: 0,
      ktaOsisStempelOffsetY: 0,
      ktaIdCardJabatanPenandatangan: settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
      ktaIdCardNamaPenandatangan: settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
      ktaIdCardNipPenandatangan: settings.nipKepalaSekolah || '19691119 199512 1 003',
      ktaIdCardTtdUrl: settings.ttdKepalaSekolahUrl || '',
      ktaIdCardStempelUrl: settings.stempelKepalaSekolahUrl || '',
      ktaIdCardTampilkanTtd: true,
      ktaIdCardTampilkanStempel: true,
      ktaIdCardTampilkanTtdDepan: false,
      ktaIdCardTtdUkuran: 100,
      ktaIdCardTtdOffsetX: 0,
      ktaIdCardTtdOffsetY: 0,
      ktaIdCardStempelUkuran: 100,
      ktaIdCardStempelOffsetX: 0,
      ktaIdCardStempelOffsetY: 0,
      ktaOsisInstansiAtas: settings.kopInstansiAtas || 'PEMERINTAH PROVINSI JAWA TENGAH',
      ktaOsisDinas: settings.kopDinas || 'DINAS PENDIDIKAN DAN KEBUDAYAAN',
      ktaOsisAlamatSekolah:
        'Jl. Pramuka No.41, Nganguk, Mlati Lor, Kec. Kota Kudus, Kabupaten Kudus 59319',
      ktaOsisKontakSekolah: `Telp./Fax. (0291) 431368 Email : ${settings.email || 'sma1kds@yahoo.co.id'} Website : ${settings.website || 'http://sma1kudus.sch.id'}`,
      ktaOsisTeksBerlaku: 'BERLAKU SELAMA\nMENJADI SISWA',
      ktaOsisUkuranTeksHeader: 100,
      ktaOsisUkuranTeksBiodata: 100,
      ktaOsisUkuranFoto: 100,
      ktaIdCardInstansiBaris1: 'PEMERINTAH PROVINSI',
      ktaIdCardInstansiBaris2: 'JAWA TENGAH',
      ktaIdCardPitaTeks: 'DINAS PENDIDIKAN',
      ktaIdCardUkuranTeksHeader: 100,
      ktaIdCardUkuranTeksPita: 100,
      ktaIdCardUkuranTeksNama: 100,
      ktaIdCardUkuranFoto: 100,
      ktaPerpusUkuranTeksHeader: 100,
      ktaPerpusUkuranTeksBiodata: 100,
      ktaPerpusUkuranFoto: 100,
      ktaJudulTataTertib: 'TATA TERTIB ANGGOTA PERPUSTAKAAN',
      ktaTataTertib: [
        'Kartu ini berlaku selama menjadi civitas akademika SMA Negeri 1 Kudus.',
        'Kartu anggota tidak dapat dipindahtangankan kepada orang lain.',
        'Wajib menunjukkan kartu ini saat meminjam buku dan berkunjung.',
        'Maksimal peminjaman 3 eksemplar selama 7 hari kalender.',
        'Keterlambatan pengembalian dikenakan denda sesuai ketentuan.',
        'Buku yang rusak atau hilang wajib diganti sesuai aturan perpustakaan.',
      ],
      ktaTeksFooter: 'KARTU ANGGOTA PERPUSTAKAAN',
      ktaWarnaTema: 'blue',
      ktaTemplate: 'klasik',
      ktaUkuranKartu: 'cr80',
      ktaSusunanCetak: 'perpus_depan_belakang',
      ktaSumberBarcode: 'nisNip',
      ktaModeKode: 'barcode_dan_qr',
      ktaTampilkanQrCode: true,
      ktaBgImageUrl: '',
      ktaTampilkanFoto: true,
      ktaTampilkanNomorAnggota: true,
      ktaTampilkanMasaBerlaku: true,
      ktaTampilkanWatermark: true,
    };
    setKtaForm(defaults);
  };

  const handleSaveKtaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingKta(true);
    try {
      await db.updateSettings({
        ...settings,
        ...ktaForm,
      });
      setIsEditModalOpen(false);
    } finally {
      setIsSavingKta(false);
    }
  };

  const availableKelasOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of anggota) {
      if (filterJenis && m.jenisAnggota !== filterJenis) continue;
      const k = (m.kelas || '').trim();
      if (!k) continue;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'id-ID', { numeric: true, sensitivity: 'base' }))
      .map(([kelas, count]) => ({ kelas, count }));
  }, [anggota, filterJenis]);

  useEffect(() => {
    if (filterKelas && !availableKelasOptions.some((o) => o.kelas === filterKelas)) {
      setFilterKelas('');
    }
  }, [availableKelasOptions, filterKelas]);

  useEffect(() => {
    setPickerLimit(60);
  }, [searchQuery, filterJenis, filterKelas]);

  const filteredMembers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return anggota.filter((m) => {
      const matchQuery =
        !q ||
        m.nama.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        (m.nisNip && m.nisNip.toLowerCase().includes(q)) ||
        (m.kelas && m.kelas.toLowerCase().includes(q));
      const matchJenis = !filterJenis || m.jenisAnggota === filterJenis;
      const matchKelas = !filterKelas || (m.kelas || '').trim() === filterKelas;
      return matchQuery && matchJenis && matchKelas;
    });
  }, [anggota, searchQuery, filterJenis, filterKelas]);

  const allFilteredSelected =
    filteredMembers.length > 0 && filteredMembers.every((m) => selectedMemberIdSet.has(m.id));

  const handleToggleSelect = (id: string) => {
    if (selectedMemberIdSet.has(id)) {
      setSelectedMemberIds((prev) => prev.filter((item) => item !== id));
    } else {
      setSelectedMemberIds((prev) => [...prev, id]);
    }
  };

  const handleSelectAll = () => {
    const filteredIds = filteredMembers.map((m) => m.id);
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedMemberIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedMemberIds((prev) => {
        const merged = new Set(prev);
        filteredIds.forEach((id) => merged.add(id));
        return Array.from(merged);
      });
    }
  };

  const selectedList = anggota.filter((m) => selectedMemberIdSet.has(m.id));
  const currentTemplate = settings.ktaTemplate || 'klasik';
  const currentTheme = settings.ktaWarnaTema || 'blue';
  const currentCardSize = settings.ktaUkuranKartu || 'cr80';
  const currentPrintLayout = settings.ktaSusunanCetak || (showBackOfCard ? 'berdampingan' : 'depan_saja');
  const currentBarcodeSource = settings.ktaSumberBarcode || 'nisNip';

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Rancangan, Template & Cetak Kartu Perpustakaan (KTA)
          </h2>
          <p className="text-xs text-slate-500">
            Pilih template rancangan kartu, sesuaikan warna & tata tertib, serta cetak dengan barcode berbasis <strong>NIS / NIP</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {selectedList.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setPhotoModalMember(selectedList[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-xl text-xs font-bold transition-all border border-amber-300 shadow-2xs cursor-pointer"
                title="Masukkan / Ganti Foto Diri Anggota pada Kartu"
              >
                <Camera className="w-3.5 h-3.5 text-amber-600" />
                <span>Masukkan Foto Diri</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  selectedList.forEach((m, idx) => {
                    setTimeout(() => {
                      downloadMemberCardPng(
                        m,
                        settings,
                        currentPrintLayout !== 'depan_saja' && showBackOfCard
                      );
                    }, idx * 250);
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                title="Unduh Hasil Kartu Anggota Terpilih sesuai Ukuran & Tata Letak sebagai Gambar PNG"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh {selectedList.length} Kartu (PNG)</span>
              </button>

              <button
                type="button"
                onClick={() => setQrModalMember(selectedList[0])}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-all border border-emerald-200 shadow-2xs cursor-pointer"
                title="Buka QR Code Check-In / Checkout Pintu Masuk Perpustakaan"
              >
                <QrCodeIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>QR Check-In</span>
              </button>
            </>
          )}

          {isStaffOrAdmin && (
            <>
              <button
                type="button"
                onClick={() => setIsBulkPhotoModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-xl text-xs font-bold transition-all border border-emerald-300 shadow-2xs cursor-pointer"
                title="Masukkan Foto Siswa / Anggota Otomatis Sesuai Namanya (CSV / Excel Indeks Foto / Banyak File Foto)"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-600" />
                <span>Masukkan Foto Sesuai Nama (Massal)</span>
              </button>

              <button
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 rounded-xl text-xs font-bold transition-all border border-indigo-200 shadow-2xs cursor-pointer"
                title="Buka Studio Rancangan, Template, Logo, Background & Tata Tertib KTA"
              >
                <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Ubah Rancangan & Template KTA</span>
              </button>
            </>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-700 bg-white px-3 py-2 rounded-xl border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={showBackOfCard && currentPrintLayout !== 'depan_saja'}
              onChange={(e) => {
                setShowBackOfCard(e.target.checked);
                handleQuickUpdateSetting({
                  ktaSusunanCetak: e.target.checked ? 'berdampingan' : 'depan_saja',
                });
              }}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <span className="font-semibold">Tampilkan Sisi Belakang</span>
          </label>

          <button
            onClick={() =>
              printMemberCardsIdentical(
                selectedList,
                settings,
                currentPrintLayout !== 'depan_saja' && showBackOfCard,
                'Cetak_Kartu_Anggota_Perpustakaan_SMASA'
              )
            }
            disabled={selectedList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak {selectedList.length} Kartu</span>
          </button>
        </div>
      </div>

      {bulkPhotoNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bulkPhotoNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkPhotoNotice('')}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* UNIFIED ALL-VISIBLE CLICK-TO-SWITCH SUBMENU WORKSPACE */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden no-print">
        {/* Non-scrolling submenu bar showing all 4 submenus at once */}
        <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 flex-1">
            {[
              {
                id: 'anggota' as const,
                label: 'Pilih Anggota',
                count: selectedList.length,
                icon: CheckSquare,
              },
              {
                id: 'paket' as const,
                label: 'Paket & Template',
                icon: LayoutTemplate,
              },
              {
                id: 'logo_tema' as const,
                label: 'Logo & Warna Tema',
                icon: Palette,
              },
              {
                id: 'isian_ttd' as const,
                label: 'Teks, TTD & Stempel',
                icon: Edit3,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeKtaSubmenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setActiveKtaSubmenu((prev) => (prev === item.id ? null : item.id))
                  }
                  className={`flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`}
                  />
                  <span className="truncate">{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`ml-auto text-[11px] font-mono tabular-nums shrink-0 ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      ({item.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setActiveKtaSubmenu((prev) => (prev ? null : 'anggota'))}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={
              activeKtaSubmenu
                ? 'Sembunyikan panel sub menu agar pratinjau kartu lebih luas'
                : 'Tampilkan panel sub menu pengaturan kartu'
            }
          >
            {activeKtaSubmenu ? (
              <>
                <ChevronUp className="w-4 h-4 shrink-0" />
                <span>Tutup Panel</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4 shrink-0" />
                <span>Buka Panel</span>
              </>
            )}
          </button>
        </div>

        {/* Submenu 2: Paket, Template, Ukuran & Tata Letak */}
        {activeKtaSubmenu === 'paket' && (
          <div className="p-4 space-y-4 max-h-[520px] overflow-y-auto">
        {/* Highlighted 4 Primary Card Print/Download Combination Options */}
        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-blue-950 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <span>Pilihan Paket Cetak &amp; Unduh Kartu (Pilih Salah Satu):</span>
              </span>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Pilih kombinasi kartu yang akan ditampilkan, dicetak, dan diunduh: <strong>Kartu Perpus Depan Belakang</strong>, <strong>Kartu Perpus dengan Kartu OSIS</strong>, <strong>Kartu Perpus dengan Kartu ID</strong>, atau <strong>Kartu ID Saja</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowBackOfCard(true);
                setActiveTtdCardTab('perpus');
                handleQuickUpdateSetting({
                  ktaSusunanCetak: 'perpus_depan_belakang',
                  ktaTemplate:
                    currentTemplate === 'osis_siswa' || currentTemplate === 'id_guru_disdikbud'
                      ? 'klasik'
                      : currentTemplate,
                });
              }}
              className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                currentPrintLayout === 'perpus_depan_belakang' || currentPrintLayout === 'berdampingan'
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                  : 'bg-white hover:bg-blue-50 text-slate-800 border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>1. Kartu Perpus Depan Belakang</span>
              </div>
              <span
                className={`text-[10px] leading-tight ${
                  currentPrintLayout === 'perpus_depan_belakang' || currentPrintLayout === 'berdampingan'
                    ? 'text-blue-100'
                    : 'text-slate-500'
                }`}
              >
                KTA Perpustakaan sisi depan &amp; tata tertib sisi belakang
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBackOfCard(true);
                setActiveTtdCardTab('osis');
                handleQuickUpdateSetting({
                  ktaSusunanCetak: 'perpus_dan_osis',
                });
              }}
              className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                currentPrintLayout === 'perpus_dan_osis'
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sm ring-2 ring-sky-500/20'
                  : 'bg-white hover:bg-sky-50 text-sky-950 border-sky-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>2. Kartu Perpus dengan Kartu OSIS</span>
              </div>
              <span
                className={`text-[10px] leading-tight ${
                  currentPrintLayout === 'perpus_dan_osis' ? 'text-sky-100' : 'text-slate-500'
                }`}
              >
                Sisi kiri Kartu Perpus (KTA) + sisi kanan Kartu OSIS Siswa
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBackOfCard(true);
                setActiveTtdCardTab('id_card');
                handleQuickUpdateSetting({
                  ktaSusunanCetak: 'perpus_dan_id_card',
                });
              }}
              className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                currentPrintLayout === 'perpus_dan_id_card'
                  ? 'bg-indigo-700 text-white border-indigo-700 shadow-sm ring-2 ring-indigo-500/20'
                  : 'bg-white hover:bg-indigo-50 text-indigo-950 border-indigo-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>3. Kartu Perpus dengan Kartu ID</span>
              </div>
              <span
                className={`text-[10px] leading-tight ${
                  currentPrintLayout === 'perpus_dan_id_card' ? 'text-indigo-100' : 'text-slate-500'
                }`}
              >
                Sisi kiri Kartu Perpus (KTA) + sisi kanan Kartu ID DINAS PENDIDIKAN
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBackOfCard(false);
                setActiveTtdCardTab('id_card');
                handleQuickUpdateSetting({
                  ktaSusunanCetak: 'id_card_saja',
                  ktaTemplate: 'id_guru_disdikbud',
                });
              }}
              className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                currentPrintLayout === 'id_card_saja'
                  ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-sm ring-2 ring-amber-500/30'
                  : 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <CreditCard className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                <span>4. Kartu ID Saja</span>
              </div>
              <span
                className={`text-[10px] leading-tight ${
                  currentPrintLayout === 'id_card_saja' ? 'text-amber-200/90' : 'text-slate-500'
                }`}
              >
                Hanya mencetak / mengunduh Kartu ID Guru &amp; Karyawan
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-1.5 flex-1">
            <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-blue-600" />
              <span>Pilih Semua Template / Rancangan Tata Letak Kartu:</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {KTA_TEMPLATES.map((tpl) => {
                const active = currentTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleQuickUpdateSetting({ ktaTemplate: tpl.id })}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title={tpl.desc}
                  >
                    <span>{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 shrink-0">
            <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <QrCodeIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Mode QR Code & Barcode:</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'barcode_dan_qr', label: 'Barcode + QR ID' },
                { id: 'qr_saja', label: 'QR Code Saja' },
                { id: 'barcode_saja', label: 'Barcode 1D Saja' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    handleQuickUpdateSetting({
                      ktaModeKode: m.id as any,
                      ktaTampilkanQrCode: m.id !== 'barcode_saja',
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                    (settings.ktaModeKode || 'barcode_dan_qr') === m.id
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Card Physical Size & Print/Download Layout Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 border-b border-slate-100 pb-3">
          <div className="space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
              <span>Ukuran Fisik Cetak & Unduh Kartu:</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KTA_CARD_SIZES.map((sz) => {
                const active = currentCardSize === sz.id;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => handleQuickUpdateSetting({ ktaUkuranKartu: sz.id })}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title={sz.desc}
                  >
                    {sz.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5 text-amber-600" />
              <span>Tata Letak Sisi Cetak &amp; Unduh:</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KTA_PRINT_LAYOUTS.map((ly) => {
                const active =
                  currentPrintLayout === ly.id ||
                  (ly.id === 'perpus_depan_belakang' && currentPrintLayout === 'berdampingan');
                return (
                  <button
                    key={ly.id}
                    type="button"
                    onClick={() => {
                      if (ly.id === 'osis_saja') {
                        setShowBackOfCard(false);
                        setActiveTtdCardTab('osis');
                        handleQuickUpdateSetting({
                          ktaSusunanCetak: 'osis_saja',
                          ktaTemplate: 'osis_siswa',
                        });
                      } else if (ly.id === 'id_card_saja') {
                        setShowBackOfCard(false);
                        setActiveTtdCardTab('id_card');
                        handleQuickUpdateSetting({
                          ktaSusunanCetak: 'id_card_saja',
                          ktaTemplate: 'id_guru_disdikbud',
                        });
                      } else if (ly.id === 'perpus_dan_osis') {
                        setShowBackOfCard(true);
                        setActiveTtdCardTab('osis');
                        handleQuickUpdateSetting({
                          ktaSusunanCetak: 'perpus_dan_osis',
                        });
                      } else if (ly.id === 'perpus_dan_id_card') {
                        setShowBackOfCard(true);
                        setActiveTtdCardTab('id_card');
                        handleQuickUpdateSetting({
                          ktaSusunanCetak: 'perpus_dan_id_card',
                        });
                      } else {
                        setShowBackOfCard(ly.id !== 'depan_saja');
                        setActiveTtdCardTab('perpus');
                        handleQuickUpdateSetting({ ktaSusunanCetak: ly.id });
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title={ly.desc}
                  >
                    {ly.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
          </div>
        )}

        {/* Submenu 3: Logo & Warna Tema */}
        {activeKtaSubmenu === 'logo_tema' && (
          <div className="p-4 space-y-4">
        {/* Row 3: Masukkan Logo yang Dibutuhkan (Logo Pemprov/Instansi, Logo Sekolah/KTA, Logo OSIS/Kanan) */}
        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              <span>Masukkan Logo yang Dibutuhkan pada Kartu (KTA, Kartu OSIS &amp; Kartu ID Card):</span>
            </span>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Unggah logo yang dibutuhkan (otomatis tersimpan &amp; tampil saat pratinjau, cetak, maupun unduh PNG).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1. Logo Pemprov / Instansi (Kiri pada Kartu OSIS & Kartu ID Card) */}
            <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              {settings.ktaLogoPemprovUrl && (
                <img
                  src={settings.ktaLogoPemprovUrl}
                  alt="Logo Pemprov"
                  className="w-5 h-5 object-contain rounded"
                />
              )}
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-800 hover:text-sky-950 cursor-pointer">
                <Upload className="w-3 h-3 text-sky-600" />
                <span>
                  {settings.ktaLogoPemprovUrl
                    ? 'Ganti Logo Pemprov / Instansi'
                    : 'Masukkan Logo Pemprov / Instansi'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLogoPemprov}
                  className="hidden"
                />
              </label>
              {settings.ktaLogoPemprovUrl && (
                <button
                  type="button"
                  onClick={() => handleQuickUpdateSetting({ ktaLogoPemprovUrl: '' })}
                  className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                  title="Reset ke Logo Pemprov Jawa Tengah Bawaan"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* 2. Logo Sekolah / Perpustakaan (KTA) */}
            <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              {settings.ktaLogoUrl && (
                <img
                  src={settings.ktaLogoUrl}
                  alt="Logo Sekolah"
                  className="w-5 h-5 object-contain rounded"
                />
              )}
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 hover:text-blue-950 cursor-pointer">
                <Upload className="w-3 h-3 text-blue-600" />
                <span>
                  {settings.ktaLogoUrl ? 'Ganti Logo Sekolah / KTA' : 'Masukkan Logo Sekolah / KTA'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadKtaLogo}
                  className="hidden"
                />
              </label>
              {settings.ktaLogoUrl && (
                <button
                  type="button"
                  onClick={() =>
                    handleQuickUpdateSetting({ ktaLogoUrl: '', ktaGunakanLogoWeb: true })
                  }
                  className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                  title="Reset ke Logo SMASA Kudus Bawaan"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* 3. Logo OSIS / Kanan Kartu */}
            <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              {settings.ktaLogoOsisUrl && (
                <img
                  src={settings.ktaLogoOsisUrl}
                  alt="Logo OSIS"
                  className="w-5 h-5 object-contain rounded"
                />
              )}
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-800 hover:text-indigo-950 cursor-pointer">
                <Upload className="w-3 h-3 text-indigo-600" />
                <span>
                  {settings.ktaLogoOsisUrl
                    ? 'Ganti Logo OSIS / Kanan'
                    : 'Masukkan Logo OSIS / Kanan'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLogoOsis}
                  className="hidden"
                />
              </label>
              {settings.ktaLogoOsisUrl && (
                <button
                  type="button"
                  onClick={() => handleQuickUpdateSetting({ ktaLogoOsisUrl: '' })}
                  className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                  title="Hapus Logo OSIS / Kanan"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

            {/* Color Theme Quick Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1 mr-1">
                  <Palette className="w-3.5 h-3.5 text-blue-600" />
                  <span>Warna Tema:</span>
                </span>
                {KTA_COLOR_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleQuickUpdateSetting({ ktaWarnaTema: t.id })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      currentTheme === t.id
                        ? 'bg-white border-blue-600 text-slate-900 ring-2 ring-blue-500/20'
                        : 'bg-slate-50 hover:bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full shrink-0 ${t.color}`} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Kustomisasi Teks, Logo & Background...</span>
              </button>
            </div>
          </div>
        )}

        {/* Submenu 4: Pengaturan Isian Teks, Ukuran Elemen & Tanda Tangan (TTD) / Stempel di Setiap Kartu */}
        {activeKtaSubmenu === 'isian_ttd' && (
          <div className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Edit3 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Pengaturan Isian Teks, Ukuran Elemen, TTD &amp; Stempel</span>
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Pilih jenis kartu di samping untuk mengatur kop/header, ukuran teks &amp; pasfoto, pejabat penandatangan, TTD, serta stempel.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 shrink-0">
              {[
                { id: 'perpus', label: '1. Kartu Perpus (KTA)' },
                { id: 'osis', label: '2. Kartu OSIS Siswa' },
                { id: 'id_card', label: '3. Kartu ID Card' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTtdCardTab(tab.id as any)}
                  className={`px-3 py-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTtdCardTab === tab.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[460px] overflow-y-auto pr-1 space-y-3">

          {/* Tab 1: Pengaturan Kartu Perpustakaan (KTA) */}
          {activeTtdCardTab === 'perpus' && (
            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-3">
              {/* Pengaturan Isian & Ukuran Kartu Perpustakaan */}
              <div className="p-2.5 bg-blue-50/50 rounded-lg border border-blue-200/80 space-y-2.5">
                <div className="text-[11px] font-extrabold text-blue-950">
                  Isian Teks &amp; Ukuran Elemen Kartu Perpustakaan (KTA)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Nama Sekolah
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaHeaderSekolah}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaHeaderSekolah: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Nama Unit Perpustakaan
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaHeaderPerpus}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaHeaderPerpus: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-semibold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Semboyan / Tagline
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaTagline}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaTagline: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Label Footer Kartu
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaTeksFooter}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaTeksFooter: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-semibold bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[10px]">
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Header ({ktaForm.ktaPerpusUkuranTeksHeader}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={135}
                      value={ktaForm.ktaPerpusUkuranTeksHeader}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaPerpusUkuranTeksHeader: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Biodata ({ktaForm.ktaPerpusUkuranTeksBiodata}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={135}
                      value={ktaForm.ktaPerpusUkuranTeksBiodata}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaPerpusUkuranTeksBiodata: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Pasfoto Kartu Perpus ({ktaForm.ktaPerpusUkuranFoto}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={130}
                      value={ktaForm.ktaPerpusUkuranFoto}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaPerpusUkuranFoto: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Jabatan Penandatangan Kartu Perpus
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaJabatanPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaJabatanPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Nama Pejabat Kartu Perpus
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaNamaPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaNamaPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    NIP Pejabat Kartu Perpus
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaNipPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaNipPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {/* TTD Kartu Perpus */}
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaPerpusTampilkanTtd !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTampilkanTtd: e.target.checked })
                        }
                        className="rounded text-blue-600"
                      />
                      <span>Tampilkan TTD di Kartu Perpus</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaPerpusTtdUrl && (
                        <img
                          src={ktaForm.ktaPerpusTtdUrl}
                          alt="TTD Perpus"
                          className="h-6 w-12 object-contain bg-white border border-slate-200 rounded px-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{ktaForm.ktaPerpusTtdUrl ? 'Ganti TTD' : 'Upload TTD'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaPerpusTtdUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaPerpusTtdUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaPerpusTtdUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus TTD Kartu Perpus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaPerpusTtdUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={180}
                        value={ktaForm.ktaPerpusTtdUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTtdUkuran: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaPerpusTtdOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaPerpusTtdOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTtdOffsetX: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaPerpusTtdOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaPerpusTtdOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTtdOffsetY: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Stempel Kartu Perpus */}
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaPerpusTampilkanStempel !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTampilkanStempel: e.target.checked })
                        }
                        className="rounded text-indigo-600"
                      />
                      <span>Tampilkan Stempel di Kartu Perpus</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaPerpusStempelUrl && (
                        <img
                          src={ktaForm.ktaPerpusStempelUrl}
                          alt="Stempel Perpus"
                          className="h-6 w-6 object-contain bg-white border border-slate-200 rounded p-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {ktaForm.ktaPerpusStempelUrl ? 'Ganti Stempel' : 'Upload Stempel'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaPerpusStempelUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaPerpusStempelUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaPerpusStempelUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus Stempel Kartu Perpus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaPerpusStempelUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={300}
                        value={ktaForm.ktaPerpusStempelUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaPerpusStempelUkuran: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaPerpusStempelOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaPerpusStempelOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaPerpusStempelOffsetX: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaPerpusStempelOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaPerpusStempelOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaPerpusStempelOffsetY: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Pengaturan Kartu OSIS Siswa */}
          {activeTtdCardTab === 'osis' && (
            <div className="bg-white p-3 rounded-xl border border-sky-200 space-y-3">
              {/* Pengaturan Isian & Ukuran Kartu OSIS Siswa */}
              <div className="p-2.5 bg-sky-50/70 rounded-lg border border-sky-200 space-y-2.5">
                <div className="text-[11px] font-extrabold text-sky-950">
                  Isian Teks Kop &amp; Ukuran Elemen Kartu OSIS Siswa
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Instansi Atas (Baris 1)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaOsisInstansiAtas}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaOsisInstansiAtas: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Nama Dinas (Baris 2)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaOsisDinas}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaOsisDinas: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Nama Sekolah (Baris 3)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaHeaderSekolah}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaHeaderSekolah: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-black bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Alamat Sekolah di Kop Kartu OSIS
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaOsisAlamatSekolah}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaOsisAlamatSekolah: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Telp / Email / Website di Kop OSIS
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaOsisKontakSekolah}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaOsisKontakSekolah: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Keterangan Bawah Foto Siswa
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaOsisTeksBerlaku.replace(/\n/g, ' ')}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaOsisTeksBerlaku: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-semibold bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[10px]">
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Kop OSIS ({ktaForm.ktaOsisUkuranTeksHeader}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={135}
                      value={ktaForm.ktaOsisUkuranTeksHeader}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaOsisUkuranTeksHeader: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Biodata Siswa ({ktaForm.ktaOsisUkuranTeksBiodata}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={135}
                      value={ktaForm.ktaOsisUkuranTeksBiodata}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaOsisUkuranTeksBiodata: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Pasfoto Kartu OSIS ({ktaForm.ktaOsisUkuranFoto}%)
                    </span>
                    <input
                      type="range"
                      min={75}
                      max={130}
                      value={ktaForm.ktaOsisUkuranFoto}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaOsisUkuranFoto: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Jabatan Penandatangan Kartu OSIS
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaOsisJabatanPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaOsisJabatanPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Nama Kepala Sekolah / Pejabat Kartu OSIS
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaOsisNamaPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaOsisNamaPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    NIP Pejabat Kartu OSIS
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaOsisNipPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaOsisNipPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {/* TTD Kartu OSIS */}
                <div className="p-2.5 bg-sky-50/60 rounded-lg border border-sky-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaOsisTampilkanTtd !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaOsisTampilkanTtd: e.target.checked })
                        }
                        className="rounded text-sky-600"
                      />
                      <span>Tampilkan TTD di Kartu OSIS</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaOsisTtdUrl && (
                        <img
                          src={ktaForm.ktaOsisTtdUrl}
                          alt="TTD OSIS"
                          className="h-6 w-12 object-contain bg-white border border-slate-200 rounded px-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{ktaForm.ktaOsisTtdUrl ? 'Ganti TTD OSIS' : 'Upload TTD OSIS'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaOsisTtdUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaOsisTtdUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaOsisTtdUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus TTD Kartu OSIS"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaOsisTtdUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={180}
                        value={ktaForm.ktaOsisTtdUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaOsisTtdUkuran: Number(e.target.value) })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaOsisTtdOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaOsisTtdOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaOsisTtdOffsetX: Number(e.target.value) })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaOsisTtdOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaOsisTtdOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaOsisTtdOffsetY: Number(e.target.value) })
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Stempel Kartu OSIS */}
                <div className="p-2.5 bg-sky-50/60 rounded-lg border border-sky-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaOsisTampilkanStempel !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaOsisTampilkanStempel: e.target.checked })
                        }
                        className="rounded text-indigo-600"
                      />
                      <span>Tampilkan Stempel di Kartu OSIS</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaOsisStempelUrl && (
                        <img
                          src={ktaForm.ktaOsisStempelUrl}
                          alt="Stempel OSIS"
                          className="h-6 w-6 object-contain bg-white border border-slate-200 rounded p-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {ktaForm.ktaOsisStempelUrl ? 'Ganti Stempel' : 'Upload Stempel'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaOsisStempelUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaOsisStempelUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaOsisStempelUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus Stempel Kartu OSIS"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaOsisStempelUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={300}
                        value={ktaForm.ktaOsisStempelUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaOsisStempelUkuran: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaOsisStempelOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaOsisStempelOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaOsisStempelOffsetX: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaOsisStempelOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaOsisStempelOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaOsisStempelOffsetY: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Pengaturan Kartu ID Card (Guru / Karyawan DINAS PENDIDIKAN) */}
          {activeTtdCardTab === 'id_card' && (
            <div className="bg-white p-3 rounded-xl border border-amber-300 space-y-3">
              {/* Pengaturan Isian & Ukuran Kartu ID Card */}
              <div className="p-2.5 bg-amber-50/60 rounded-lg border border-amber-200 space-y-2.5">
                <div className="text-[11px] font-extrabold text-amber-950">
                  Isian Teks &amp; Ukuran Elemen Kartu ID Card (Guru &amp; Karyawan DINAS PENDIDIKAN)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Header Baris 1 (Atas)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaIdCardInstansiBaris1}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaIdCardInstansiBaris1: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Header Baris 2 (Provinsi/Daerah)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaIdCardInstansiBaris2}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaIdCardInstansiBaris2: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Teks Pita Hitam-Emas (Utama)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaIdCardPitaTeks}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaIdCardPitaTeks: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-amber-400 rounded text-xs font-black bg-slate-900 text-amber-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-[10px]">
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Header ({ktaForm.ktaIdCardUkuranTeksHeader}%)
                    </span>
                    <input
                      type="range"
                      min={70}
                      max={140}
                      value={ktaForm.ktaIdCardUkuranTeksHeader}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaIdCardUkuranTeksHeader: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Teks Pita ({ktaForm.ktaIdCardUkuranTeksPita}%)
                    </span>
                    <input
                      type="range"
                      min={65}
                      max={140}
                      value={ktaForm.ktaIdCardUkuranTeksPita}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaIdCardUkuranTeksPita: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Nama &amp; NIP ({ktaForm.ktaIdCardUkuranTeksNama}%)
                    </span>
                    <input
                      type="range"
                      min={70}
                      max={140}
                      value={ktaForm.ktaIdCardUkuranTeksNama}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaIdCardUkuranTeksNama: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">
                      Ukuran Pasfoto Kartu ID ({ktaForm.ktaIdCardUkuranFoto}%)
                    </span>
                    <input
                      type="range"
                      min={70}
                      max={130}
                      value={ktaForm.ktaIdCardUkuranFoto}
                      onChange={(e) =>
                        handleQuickUpdateSetting({
                          ktaIdCardUkuranFoto: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="text-[11px] font-extrabold text-slate-800">
                  Pejabat Penandatangan Kartu ID Card (Guru &amp; Karyawan DINAS PENDIDIKAN)
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-900 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(ktaForm.ktaIdCardTampilkanTtdDepan)}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaIdCardTampilkanTtdDepan: e.target.checked })
                    }
                    className="rounded text-amber-600"
                  />
                  <span>Tampilkan Blok TTD &amp; Stempel di Sisi Depan Kartu ID</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Jabatan Penandatangan Kartu ID
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaIdCardJabatanPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaIdCardJabatanPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    Nama Pejabat Kartu ID
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaIdCardNamaPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaIdCardNamaPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                    NIP Pejabat Kartu ID
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaIdCardNipPenandatangan}
                    onChange={(e) =>
                      handleQuickUpdateSetting({ ktaIdCardNipPenandatangan: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {/* TTD Kartu ID Card */}
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaIdCardTampilkanTtd !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaIdCardTampilkanTtd: e.target.checked })
                        }
                        className="rounded text-amber-600"
                      />
                      <span>Tampilkan TTD di Kartu ID</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaIdCardTtdUrl && (
                        <img
                          src={ktaForm.ktaIdCardTtdUrl}
                          alt="TTD ID Card"
                          className="h-6 w-12 object-contain bg-white border border-slate-200 rounded px-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{ktaForm.ktaIdCardTtdUrl ? 'Ganti TTD ID' : 'Upload TTD ID'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaIdCardTtdUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaIdCardTtdUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaIdCardTtdUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus TTD Kartu ID"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaIdCardTtdUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={180}
                        value={ktaForm.ktaIdCardTtdUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaIdCardTtdUkuran: Number(e.target.value) })
                        }
                        className="w-full accent-amber-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaIdCardTtdOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaIdCardTtdOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaIdCardTtdOffsetX: Number(e.target.value) })
                        }
                        className="w-full accent-amber-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaIdCardTtdOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaIdCardTtdOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaIdCardTtdOffsetY: Number(e.target.value) })
                        }
                        className="w-full accent-amber-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Stempel Kartu ID Card */}
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ktaForm.ktaIdCardTampilkanStempel !== false}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaIdCardTampilkanStempel: e.target.checked })
                        }
                        className="rounded text-indigo-600"
                      />
                      <span>Tampilkan Stempel di Kartu ID</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {ktaForm.ktaIdCardStempelUrl && (
                        <img
                          src={ktaForm.ktaIdCardStempelUrl}
                          alt="Stempel ID Card"
                          className="h-6 w-6 object-contain bg-white border border-slate-200 rounded p-0.5"
                        />
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10.5px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {ktaForm.ktaIdCardStempelUrl ? 'Ganti Stempel' : 'Upload Stempel'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadCardImageField('ktaIdCardStempelUrl', e)}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaIdCardStempelUrl && (
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaIdCardStempelUrl: '' })}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus Stempel Kartu ID"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Ukuran ({ktaForm.ktaIdCardStempelUkuran}%)
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={300}
                        value={ktaForm.ktaIdCardStempelUkuran}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaIdCardStempelUkuran: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser X ({ktaForm.ktaIdCardStempelOffsetX}px)
                      </span>
                      <input
                        type="range"
                        min={-40}
                        max={40}
                        value={ktaForm.ktaIdCardStempelOffsetX}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaIdCardStempelOffsetX: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-600">
                        Geser Y ({ktaForm.ktaIdCardStempelOffsetY}px)
                      </span>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={ktaForm.ktaIdCardStempelOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({
                            ktaIdCardStempelOffsetY: Number(e.target.value),
                          })
                        }
                        className="w-full accent-indigo-600"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          </div>
          </div>
        )}

        {/* Submenu 1: Pilih Anggota */}
        {activeKtaSubmenu === 'anggota' && (
          <div className="p-4 space-y-3">
            {/* Selector & Filter toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama anggota, NIS/NIP, kelas, atau KTA..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-blue-500 focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Hapus pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter Kategori Anggota"
                  value={filterJenis}
                  onChange={(e) => setFilterJenis(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-blue-500 focus:bg-white cursor-pointer"
                >
                  <option value="">Semua Kategori</option>
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                  <option value="Umum">Umum / Tamu</option>
                </select>

                <select
                  aria-label="Filter Per Kelas atau Unit"
                  value={filterKelas}
                  onChange={(e) => setFilterKelas(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-blue-500 focus:bg-white cursor-pointer min-w-[180px]"
                >
                  <option value="">
                    Semua Kelas / Unit ({availableKelasOptions.length})
                  </option>
                  {availableKelasOptions.map((opt) => (
                    <option key={opt.kelas} value={opt.kelas}>
                      {opt.kelas} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={filteredMembers.length === 0}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:text-slate-400 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {allFilteredSelected ? (
                    <>
                      <CheckSquare className="w-4 h-4 text-blue-600" />
                      <span>
                        Batal Pilih{filterKelas ? ` ${filterKelas}` : ' Semua'} ({filteredMembers.length})
                      </span>
                    </>
                  ) : (
                    <>
                      <Square className="w-4 h-4 text-slate-400" />
                      <span>
                        Pilih Semua{filterKelas ? ` ${filterKelas}` : ''} ({filteredMembers.length})
                      </span>
                    </>
                  )}
                </button>

                {selectedList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMemberIds([])}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer whitespace-nowrap"
                  >
                    Kosongkan ({selectedList.length})
                  </button>
                )}
              </div>
            </div>

            {/* Member picker chips */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-xs font-semibold text-slate-700">
                  Pilih Anggota yang Akan Dicetak Kartunya
                  {filterKelas && (
                    <>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-900">{filterKelas}</span>
                    </>
                  )}
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono tabular-nums text-blue-700">
                    {selectedList.length} terpilih
                  </span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {filteredMembers.length} ditampilkan
                  </span>
                </p>

                {(searchQuery || filterJenis || filterKelas) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterJenis('');
                      setFilterKelas('');
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pr-1">
                {filteredMembers.length === 0 ? (
                  <div className="w-full py-6 text-center text-xs text-slate-400">
                    Tidak ada anggota yang sesuai dengan filter kelas/unit atau kata kunci pencarian.
                  </div>
                ) : (
                  filteredMembers.slice(0, pickerLimit).map((m) => {
                    const isSelected = selectedMemberIdSet.has(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleToggleSelect(m.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors text-left flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white' : 'border border-slate-400'
                          }`}
                        >
                          {isSelected && '✓'}
                        </span>
                        <span>{m.nama}</span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          ({m.nisNip || m.nomorAnggota}
                          {!filterKelas && m.kelas ? ` · ${m.kelas}` : ''})
                        </span>
                      </button>
                    );
                  })
                )}
                {filteredMembers.length > pickerLimit && (
                  <button
                    type="button"
                    onClick={() => setPickerLimit((prev) => prev + 100)}
                    className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                  >
                    + Muat {Math.min(100, filteredMembers.length - pickerLimit)} lagi (dari {filteredMembers.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Printable Sheet View */}
      <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200 shadow-inner print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="text-center mb-4 no-print">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pratinjau Cetak & Unduh KTA • Template:{' '}
            <strong className="text-blue-700">
              {KTA_TEMPLATES.find((t) => t.id === currentTemplate)?.label}
            </strong>{' '}
            • Ukuran:{' '}
            <strong className="text-indigo-700">
              {KTA_CARD_SIZES.find((s) => s.id === currentCardSize)?.label}
            </strong>{' '}
            • Susunan:{' '}
            <strong className="text-amber-700">
              {KTA_PRINT_LAYOUTS.find((l) => l.id === currentPrintLayout)?.label}
            </strong>
          </span>
        </div>

        <div
          id="printable-area"
          className="bg-white p-8 rounded-xl border border-slate-300 shadow-md min-h-[500px] flex flex-wrap gap-6 items-start justify-center print:border-none print:shadow-none print:p-0"
        >
          {selectedList.map((m) => (
            <div key={m.id} className="flex flex-col items-center gap-2.5 print:break-inside-avoid">
              <div id={`member-card-print-${m.id}`}>
                <KartuAnggota
                  anggota={m}
                  settings={settings}
                  showBack={showBackOfCard}
                  onClickQr={(member) => setQrModalMember(member)}
                  onClickPhoto={(member) => setPhotoModalMember(member)}
                />
              </div>

              <div className="no-print flex flex-wrap items-center justify-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPhotoModalMember(m)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                  title="Masukkan atau Ganti Foto Diri Anggota"
                >
                  <Camera className="w-3 h-3 text-amber-600" />
                  <span>{hasOfficialMemberPhoto(m.foto) ? 'Ganti Foto Diri' : 'Masukkan Foto Diri'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadMemberCardPng(
                      m,
                      settings,
                      currentPrintLayout !== 'depan_saja' && showBackOfCard
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  title="Unduh Kartu Anggota ini sesuai Template Aktif sebagai Gambar PNG"
                >
                  <Download className="w-3 h-3" />
                  <span>Unduh Kartu (PNG)</span>
                </button>

                {m.jenisAnggota === 'Siswa' ? (
                  <button
                    type="button"
                    onClick={() =>
                      downloadMemberCardPng(
                        m,
                        settings,
                        currentPrintLayout !== 'depan_saja' && showBackOfCard,
                        'osis_siswa'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                    title="Unduh Langsung Kartu OSIS Siswa (Resmi Pemprov Jateng)"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh Kartu OSIS</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      downloadMemberCardPng(
                        m,
                        settings,
                        currentPrintLayout !== 'depan_saja' && showBackOfCard,
                        'id_guru_disdikbud'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                    title="Unduh Langsung Kartu ID Guru & Karyawan (DINAS PENDIDIKAN)"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh Kartu ID</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    printMemberCardsIdentical(
                      [m],
                      settings,
                      currentPrintLayout !== 'depan_saja' && showBackOfCard,
                      `Kartu_Anggota_${m.nomorAnggota}_${m.nama}`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  title="Cetak Kartu Anggota Ini Saja"
                >
                  <Printer className="w-3 h-3" />
                  <span>Cetak</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQrModalMember(m)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                >
                  <QrCodeIcon className="w-3 h-3 text-amber-300" />
                  <span>QR ID</span>
                </button>
              </div>
            </div>
          ))}

          {selectedList.length === 0 && (
            <div className="w-full py-16 text-center text-slate-400 text-xs">
              Belum ada anggota yang dipilih untuk dicetak.
            </div>
          )}
        </div>
      </div>

      {/* Modal Studio Rancangan & Template KTA */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 my-8 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Studio Rancangan & Template Kartu Perpustakaan (KTA)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ubah template tata letak, warna tema, gambar latar, sumber barcode (NIS/NIP), dan teks kartu.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveKtaSettings} className="space-y-4 text-xs">
              {/* Live Preview Inside Modal */}
              <div className="p-4 bg-slate-100 border border-slate-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 uppercase">
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    <span>Pratinjau Langsung Rancangan KTA (Depan & Belakang)</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleResetKtaToDefault}
                    className="text-[11px] text-slate-600 hover:text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1 font-semibold cursor-pointer"
                    title="Kembalikan ke rancangan standar"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Rancangan</span>
                  </button>
                </div>
                <div className="overflow-x-auto flex justify-center py-3">
                  <KartuAnggota
                    anggota={
                      anggota[0] || {
                        id: 'AGT-000001',
                        nomorAnggota: 'AGT-000001',
                        nisNip: '12345',
                        nama: 'Muhammad Arya Pratama',
                        jenisAnggota: 'Siswa',
                        kelas: 'XII MIPA 1',
                        jenisKelamin: 'L',
                        tanggalLahir: '2008-05-12',
                        alamat: 'Kudus',
                        noHp: '081234567890',
                        email: 'siswa@sman1kudus.sch.id',
                        tanggalDaftar: '2026-01-01',
                        masaBerlaku: '2027-06-30',
                        status: 'AKTIF',
                        foto: '',
                        createdAt: '',
                        updatedAt: '',
                      }
                    }
                    settings={{ ...settings, ...ktaForm }}
                    showBack={true}
                  />
                </div>
              </div>

              {/* 1. PILIHAN TEMPLATE, UKURAN, SUSUNAN CETAK & BARCODE */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <LayoutTemplate className="w-3.5 h-3.5 text-blue-600" />
                      <span>Template Tata Letak Kartu</span>
                    </label>
                    <select
                      value={ktaForm.ktaTemplate}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaTemplate: e.target.value as any })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                    >
                      {KTA_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.label} — {tpl.desc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Ukuran Fisik Cetak & Unduh</span>
                    </label>
                    <select
                      value={ktaForm.ktaUkuranKartu}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaUkuranKartu: e.target.value as any })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                    >
                      {KTA_CARD_SIZES.map((sz) => (
                        <option key={sz.id} value={sz.id}>
                          {sz.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <LayoutTemplate className="w-3.5 h-3.5 text-amber-600" />
                      <span>Tata Letak Sisi Cetak / Unduh</span>
                    </label>
                    <select
                      value={ktaForm.ktaSusunanCetak}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaSusunanCetak: e.target.value as any })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                    >
                      {KTA_PRINT_LAYOUTS.map((ly) => (
                        <option key={ly.id} value={ly.id}>
                          {ly.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <BarcodeIcon className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Data Barcode pada Kartu</span>
                    </label>
                    <select
                      value={ktaForm.ktaSumberBarcode}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaSumberBarcode: e.target.value as any })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                    >
                      <option value="nisNip">NIS / NIP Anggota (Standar Utama)</option>
                      <option value="nomorAnggota">Nomor Anggota (AGT-...)</option>
                      <option value="nisn">NISN Siswa</option>
                    </select>
                  </div>
                </div>

                {/* Elemen Tampilan Rancangan */}
                <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ktaForm.ktaTampilkanFoto !== false}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaTampilkanFoto: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span>Tampilkan Pasfoto 2×3</span>
                  </label>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ktaForm.ktaTampilkanNomorAnggota !== false}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaTampilkanNomorAnggota: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span>Tampilkan Baris No. Anggota</span>
                  </label>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ktaForm.ktaTampilkanMasaBerlaku !== false}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaTampilkanMasaBerlaku: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span>Tampilkan Masa Berlaku</span>
                  </label>

                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ktaForm.ktaTampilkanWatermark !== false}
                      onChange={(e) =>
                        setKtaForm({ ...ktaForm, ktaTampilkanWatermark: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span>Tampilkan Watermark Inisial</span>
                  </label>
                </div>
              </div>

              {/* 2. TEMA WARNA, LOGO & GAMBAR BACKGROUND KUSTOM */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-800 mb-1.5">Warna Tema KTA</label>
                  <div className="flex flex-wrap gap-1.5">
                    {KTA_COLOR_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setKtaForm({ ...ktaForm, ktaWarnaTema: t.id })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${
                          ktaForm.ktaWarnaTema === t.id
                            ? 'border-blue-600 bg-white text-blue-900 ring-2 ring-blue-500/20'
                            : 'border-slate-200 bg-slate-100 hover:bg-white text-slate-600'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${t.color}`} />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Masukkan Logo &amp; Latar Kustom Kartu (KTA / OSIS / ID Card)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-[11px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {ktaForm.ktaLogoPemprovUrl
                            ? 'Ganti Logo Pemprov/Instansi'
                            : 'Logo Pemprov/Instansi'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLogoPemprov}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaLogoPemprovUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setKtaForm((prev) => ({ ...prev, ktaLogoPemprovUrl: '' }))
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                          title="Hapus logo Pemprov/Instansi kustom"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-[11px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{ktaForm.ktaLogoUrl ? 'Ganti Logo Sekolah' : 'Logo Sekolah/KTA'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadKtaLogo}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaLogoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setKtaForm((prev) => ({ ...prev, ktaLogoUrl: '', ktaGunakanLogoWeb: true }))
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                          title="Hapus logo khusus KTA"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-[11px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{ktaForm.ktaLogoOsisUrl ? 'Ganti Logo OSIS' : 'Logo OSIS/Kanan'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLogoOsis}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaLogoOsisUrl && (
                        <button
                          type="button"
                          onClick={() => setKtaForm((prev) => ({ ...prev, ktaLogoOsisUrl: '' }))}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                          title="Hapus logo OSIS/Kanan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-[11px] font-bold cursor-pointer">
                        <ImageIcon className="w-3 h-3" />
                        <span>{ktaForm.ktaBgImageUrl ? 'Ganti Background' : 'Upload Background'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadKtaBg}
                          className="hidden"
                        />
                      </label>
                      {ktaForm.ktaBgImageUrl && (
                        <button
                          type="button"
                          onClick={() => setKtaForm((prev) => ({ ...prev, ktaBgImageUrl: '' }))}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                          title="Hapus background kustom"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. TEKS HEADER SISI DEPAN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Sekolah di KTA
                  </label>
                  <input
                    type="text"
                    required
                    value={ktaForm.ktaHeaderSekolah}
                    onChange={(e) => setKtaForm({ ...ktaForm, ktaHeaderSekolah: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Unit Perpustakaan
                  </label>
                  <input
                    type="text"
                    required
                    value={ktaForm.ktaHeaderPerpus}
                    onChange={(e) => setKtaForm({ ...ktaForm, ktaHeaderPerpus: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Semboyan / Tagline KTA
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaTagline}
                    onChange={(e) => setKtaForm({ ...ktaForm, ktaTagline: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Inisial Watermark
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaInisialLogo}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaInisialLogo: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Label Footer
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaTeksFooter}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaTeksFooter: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* 4. TATA TERTIB & PENANDATANGAN */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Judul Tata Tertib (Sisi Belakang)
                  </label>
                  <input
                    type="text"
                    value={ktaForm.ktaJudulTataTertib}
                    onChange={(e) => setKtaForm({ ...ktaForm, ktaJudulTataTertib: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Poin Tata Tertib (1 baris per poin nomor):
                  </label>
                  <textarea
                    rows={4}
                    value={Array.isArray(ktaForm.ktaTataTertib) ? ktaForm.ktaTataTertib.join('\n') : ''}
                    onChange={(e) =>
                      setKtaForm({
                        ...ktaForm,
                        ktaTataTertib: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-[11px] leading-relaxed resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kota</label>
                    <input
                      type="text"
                      value={ktaForm.ktaKotaTitimangsa}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaKotaTitimangsa: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                    <input
                      type="text"
                      value={ktaForm.ktaJabatanPenandatangan}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaJabatanPenandatangan: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nama Pejabat</label>
                    <input
                      type="text"
                      value={ktaForm.ktaNamaPenandatangan}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaNamaPenandatangan: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">NIP Pejabat</label>
                    <input
                      type="text"
                      value={ktaForm.ktaNipPenandatangan}
                      onChange={(e) => setKtaForm({ ...ktaForm, ktaNipPenandatangan: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingKta}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingKta ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Simpan Rancangan & Template KTA</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Check-In & Checkout Modal */}
      <QrMemberModal
        anggota={qrModalMember}
        settings={settings}
        onClose={() => setQrModalMember(null)}
      />

      {/* Studio Foto Diri & Unduh/Cetak Kartu Anggota Modal */}
      <MemberPhotoStudioModal
        anggota={
          photoModalMember
            ? anggota.find((a) => a.id === photoModalMember.id) || photoModalMember
            : null
        }
        settings={settings}
        onClose={() => setPhotoModalMember(null)}
      />

      {/* Masukkan Foto Massal Sesuai Nama Modal */}
      {isBulkPhotoModalOpen && (
        <BulkPhotoByNameModal
          isOpen={isBulkPhotoModalOpen}
          onClose={() => setIsBulkPhotoModalOpen(false)}
          anggotaList={anggota}
          onSuccess={(msg) => {
            setBulkPhotoNotice(msg);
            setTimeout(() => setBulkPhotoNotice(''), 7000);
          }}
        />
      )}
    </div>
  );
};
