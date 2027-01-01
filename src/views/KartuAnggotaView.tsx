import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Printer,
  Search,
  CheckSquare,
  Square,
  X,
  Edit3,
  Upload,
  Trash2,
  LayoutTemplate,
  Barcode as BarcodeIcon,
  QrCode as QrCodeIcon,
  Download,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota } from '../types';
import {
  PERPUS_KTA_TEMPLATES,
  KTA_CARD_SIZES,
  KTA_PRINT_LAYOUTS,
  normalizeKtaPrintLayout,
} from '../utils/ktaConstants';
import { normalizeKelasUnitOption, matchesKelasUnitOption } from '../utils/kelasUnitOption';
import { ExactMemberCardPreview } from '../components/ExactMemberCardPreview';
import { QrMemberModal } from '../components/QrMemberModal';
import { MemberPhotoStudioModal } from '../components/MemberPhotoStudioModal';
import {
  downloadMemberCardPng,
  printMemberCardsIdentical,
} from '../utils/printAndDownload';

interface KartuAnggotaViewProps {
  dbState: DatabaseState;
  preSelectedMemberId?: string | null;
}

export const KartuAnggotaView: React.FC<KartuAnggotaViewProps> = ({
  dbState,
  preSelectedMemberId,
}) => {
  const { anggota, settings } = dbState;

  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(
    preSelectedMemberId ? [preSelectedMemberId] : anggota.slice(0, 4).map((a) => a.id)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterKelas, setFilterKelas] = useState('');
  const [pickerLimit, setPickerLimit] = useState(60);
  const selectedMemberIdSet = React.useMemo(() => new Set(selectedMemberIds), [selectedMemberIds]);
  const [qrModalMember, setQrModalMember] = useState<Anggota | null>(null);
  const [photoModalMember, setPhotoModalMember] = useState<Anggota | null>(null);
  const [uploadErrorNotice, setUploadErrorNotice] = useState('');

  const [activeKtaSubmenu, setActiveKtaSubmenu] = useState<
    'anggota' | 'paket' | 'isian_ttd' | null
  >('anggota');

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
    ktaPerpusTtdAlign: (settings.ktaPerpusTtdAlign === 'center' ? 'center' : 'left') as 'left' | 'center',
    ktaPerpusBioOffsetX: settings.ktaPerpusBioOffsetX ?? 0,
    ktaPerpusBioOffsetY: settings.ktaPerpusBioOffsetY ?? 0,
    ktaPerpusQrOffsetX: settings.ktaPerpusQrOffsetX ?? 0,
    ktaPerpusQrOffsetY: settings.ktaPerpusQrOffsetY ?? 0,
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
    ktaSusunanCetak: normalizeKtaPrintLayout(settings.ktaSusunanCetak, 'perpus_depan_belakang'),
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
        ktaPerpusTtdAlign: (settings.ktaPerpusTtdAlign === 'left' || settings.ktaPerpusTtdAlign === 'center')
          ? settings.ktaPerpusTtdAlign
          : prev.ktaPerpusTtdAlign,
        ktaPerpusBioOffsetX: settings.ktaPerpusBioOffsetX ?? prev.ktaPerpusBioOffsetX,
        ktaPerpusBioOffsetY: settings.ktaPerpusBioOffsetY ?? prev.ktaPerpusBioOffsetY,
        ktaPerpusQrOffsetX: settings.ktaPerpusQrOffsetX ?? prev.ktaPerpusQrOffsetX,
        ktaPerpusQrOffsetY: settings.ktaPerpusQrOffsetY ?? prev.ktaPerpusQrOffsetY,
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
        ktaSusunanCetak: normalizeKtaPrintLayout(
          settings.ktaSusunanCetak,
          prev.ktaSusunanCetak || 'perpus_depan_belakang'
        ),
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

  // Quick update helper for instant template/theme/barcode switching (debounced server write)
  const handleQuickUpdateSetting = (partial: Partial<typeof ktaForm>) => {
    setKtaForm((prev) => ({ ...prev, ...partial }));
    db.updateSettingsDraft({
      ...partial,
    });
  };

  // Unified image upload handler for logo, background, TTD & stempel fields
  const handleUploadCardImageField = (
    field: keyof typeof ktaForm,
    e: React.ChangeEvent<HTMLInputElement>,
    extraPatch?: Partial<typeof ktaForm>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setUploadErrorNotice(
        `Ukuran file "${file.name}" melebihi batas 5 MB. Silakan gunakan gambar yang lebih kecil.`
      );
      setTimeout(() => setUploadErrorNotice(''), 6000);
      return;
    }
    setUploadErrorNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      handleQuickUpdateSetting({
        ...extraPatch,
        [field]: reader.result as string,
      } as Partial<typeof ktaForm>);
    };
    reader.readAsDataURL(file);
  };



  const availableKelasOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of anggota) {
      if (filterJenis && m.jenisAnggota !== filterJenis) continue;
      const k = normalizeKelasUnitOption(m.kelas, m.jenisAnggota);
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

  const { filteredMembers, isClassSearchActive } = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qCompact = q.replace(/[\s\-_./]+/g, '');
    const targetKelas = filterKelas.trim().toLowerCase();
    let hasClassMatch = Boolean(targetKelas);
    const list = anggota.filter((m) => {
      const classFields = [m.kelas, m.rombel, m.rombelSaatIni]
        .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== '-'))
        .map((v) => v.trim().toLowerCase());
      const byClassQuery =
        Boolean(q) &&
        classFields.some(
          (c) => c.includes(q) || (qCompact.length >= 2 && c.replace(/[\s\-_./]+/g, '').includes(qCompact))
        );
      if (byClassQuery) hasClassMatch = true;
      const matchQuery =
        !q ||
        m.nama.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        (m.nisNip && m.nisNip.toLowerCase().includes(q)) ||
        byClassQuery;
      const matchJenis = !filterJenis || m.jenisAnggota === filterJenis;
      const matchKelas =
        !targetKelas ||
        matchesKelasUnitOption(filterKelas, m.kelas, m.jenisAnggota, [m.rombel, m.rombelSaatIni]);
      return matchQuery && matchJenis && matchKelas;
    });
    return { filteredMembers: list, isClassSearchActive: hasClassMatch };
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
  const currentPerpusTemplate = 'klasik' as const;
  const currentCardSize = 'cr80' as const;
  const currentPrintLayout = normalizeKtaPrintLayout(settings.ktaSusunanCetak);
  const currentIncludeBack = true;
  const effectiveCardSettings = React.useMemo(
    () => ({
      ...settings,
      ktaTemplate: 'klasik' as const,
      ktaUkuranKartu: 'cr80' as const,
      ktaSusunanCetak: 'perpus_depan_belakang' as const,
    }),
    [settings]
  );

  return (
    <div className="space-y-5">
      {/* Header bar: bulk actions only */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Rancangan, Template &amp; Cetak Kartu Perpustakaan (KTA)
          </h2>
          <p className="text-xs text-slate-500">
            Pilih paket cetak, gaya kartu, logo &amp; TTD di panel bawah, lalu cetak atau unduh kartu terpilih.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">

          {selectedList.length > 0 && (
            <button
              type="button"
              onClick={() => {
                selectedList.forEach((m, idx) => {
                  setTimeout(() => {
                    downloadMemberCardPng(m, effectiveCardSettings, currentIncludeBack);
                  }, idx * 250);
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              title="Unduh Hasil Kartu Anggota Terpilih sesuai Ukuran & Tata Letak sebagai Gambar PNG"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh {selectedList.length} Kartu (PNG)</span>
            </button>
          )}

          <button
            onClick={() =>
              printMemberCardsIdentical(
                selectedList,
                effectiveCardSettings,
                currentIncludeBack,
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

      {uploadErrorNotice && (
        <div className="p-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-bold flex items-center justify-between gap-2 no-print">
          <span>{uploadErrorNotice}</span>
          <button
            type="button"
            onClick={() => setUploadErrorNotice('')}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* UNIFIED ALL-VISIBLE CLICK-TO-SWITCH SUBMENU WORKSPACE */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden no-print">
        {/* Non-scrolling submenu bar showing all 3 submenus at once */}
        <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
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
          <div className="p-4 space-y-3">
            {/* Row 1: 3-column equal active format summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {KTA_PRINT_LAYOUTS.map((ly) => (
                <div
                  key={ly.id}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-blue-200 bg-blue-50/70"
                >
                  <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-blue-700">
                      Paket Cetak &amp; Unduh
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">
                      {ly.label}
                    </div>
                    <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {ly.desc}
                    </div>
                  </div>
                </div>
              ))}

              {PERPUS_KTA_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/80"
                >
                  <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <LayoutTemplate className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                      Gaya Desain Kartu
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">
                      {tpl.label}
                    </div>
                    <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {tpl.desc}
                    </div>
                  </div>
                </div>
              ))}

              {KTA_CARD_SIZES.map((sz) => (
                <div
                  key={sz.id}
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60"
                >
                  <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-700">
                      Ukuran Fisik Cetak
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">
                      {sz.label}
                    </div>
                    <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {sz.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Row 2: Balanced interactive controls */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              {/* Mode QR Code & Barcode */}
              <div className="lg:col-span-5 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <QrCodeIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Mode QR Code &amp; Barcode</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'barcode_dan_qr', label: 'Barcode + QR' },
                    { id: 'qr_saja', label: 'QR Saja' },
                    { id: 'barcode_saja', label: 'Barcode 1D' },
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
                      className={`px-2 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer text-center whitespace-nowrap ${
                        (settings.ktaModeKode || 'barcode_dan_qr') === m.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sumber Barcode */}
              <div className="lg:col-span-3 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <BarcodeIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Sumber Barcode</span>
                </span>
                <select
                  value={ktaForm.ktaSumberBarcode}
                  onChange={(e) =>
                    handleQuickUpdateSetting({ ktaSumberBarcode: e.target.value as any })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="nisNip">NIS / NIP</option>
                  <option value="nomorAnggota">Nomor Anggota</option>
                  <option value="nisn">NISN</option>
                </select>
              </div>

              {/* Elemen Kartu */}
              <div className="lg:col-span-4 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Elemen yang Ditampilkan</span>
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { key: 'ktaTampilkanFoto' as const, label: 'Foto' },
                    { key: 'ktaTampilkanNomorAnggota' as const, label: 'No. Anggota' },
                    { key: 'ktaTampilkanMasaBerlaku' as const, label: 'Masa Berlaku' },
                    { key: 'ktaTampilkanWatermark' as const, label: 'Watermark' },
                  ].map((opt) => {
                    const checked = ktaForm[opt.key] !== false;
                    return (
                      <label
                        key={opt.key}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-white border-blue-300 text-slate-900'
                            : 'bg-slate-100/70 border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            handleQuickUpdateSetting({ [opt.key]: e.target.checked })
                          }
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="truncate">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Submenu 3: Pengaturan Isian Teks, Ukuran Elemen & Tanda Tangan (TTD) / Stempel di Setiap Kartu */}
        {activeKtaSubmenu === 'isian_ttd' && (
          <div className="p-4 space-y-3">
          <div className="pb-3 border-b border-slate-200">
            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Edit3 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Pengaturan Isian Teks, Ukuran Elemen, TTD &amp; Stempel — Kartu Perpustakaan (KTA)</span>
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Atur kop/header, tata tertib, ukuran teks &amp; pasfoto, pejabat penandatangan, TTD, serta stempel kartu perpustakaan.
            </p>
          </div>

          <div className="max-h-[460px] overflow-y-auto pr-1 space-y-3">

          {/* Pengaturan Kartu Perpustakaan (KTA) */}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Inisial / Watermark Kartu
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaInisialLogo}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaInisialLogo: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Judul Tata Tertib (Sisi Belakang)
                    </label>
                    <input
                      type="text"
                      value={ktaForm.ktaJudulTataTertib}
                      onChange={(e) =>
                        handleQuickUpdateSetting({ ktaJudulTataTertib: e.target.value })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                    Isi Tata Tertib Kartu (1 baris per poin)
                  </label>
                  <textarea
                    rows={3}
                    value={Array.isArray(ktaForm.ktaTataTertib) ? ktaForm.ktaTataTertib.join('\n') : ''}
                    onChange={(e) =>
                      handleQuickUpdateSetting({
                        ktaTataTertib: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                      })
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  />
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
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-200/70 text-[10.5px]">
                  <span className="text-blue-900 font-semibold">
                    Tips: Seret langsung <strong>Biodata</strong>, <strong>QR Code</strong>, atau <strong>TTD / QR TTD</strong> di pratinjau kartu untuk memindahkan posisinya secara bebas.
                  </span>
                  {(ktaForm.ktaPerpusBioOffsetX !== 0 ||
                    ktaForm.ktaPerpusBioOffsetY !== 0 ||
                    ktaForm.ktaPerpusQrOffsetX !== 0 ||
                    ktaForm.ktaPerpusQrOffsetY !== 0 ||
                    ktaForm.ktaPerpusTtdOffsetX !== 0 ||
                    ktaForm.ktaPerpusTtdOffsetY !== 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickUpdateSetting({
                          ktaPerpusBioOffsetX: 0,
                          ktaPerpusBioOffsetY: 0,
                          ktaPerpusQrOffsetX: 0,
                          ktaPerpusQrOffsetY: 0,
                          ktaPerpusTtdOffsetX: 0,
                          ktaPerpusTtdOffsetY: 0,
                        })
                      }
                      className="px-2 py-0.5 rounded bg-white border border-blue-300 text-blue-700 hover:bg-blue-50 font-bold cursor-pointer whitespace-nowrap"
                    >
                      Reset Semua Posisi
                    </button>
                  )}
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
                        min={-120}
                        max={120}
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
                        min={-80}
                        max={80}
                        value={ktaForm.ktaPerpusTtdOffsetY}
                        onChange={(e) =>
                          handleQuickUpdateSetting({ ktaPerpusTtdOffsetY: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                    <span className="text-[10.5px] font-semibold text-slate-600">
                      Perataan Blok TTD
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 gap-0.5">
                      {(
                        [
                          { id: 'left', label: 'Rata Kiri' },
                          { id: 'center', label: 'Rata Tengah' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleQuickUpdateSetting({ ktaPerpusTtdAlign: opt.id })}
                          className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer ${
                            ktaForm.ktaPerpusTtdAlign === opt.id
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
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
                  (isClassSearchActive ? filteredMembers : filteredMembers.slice(0, pickerLimit)).map((m) => {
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
                {!isClassSearchActive && filteredMembers.length > pickerLimit && (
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
            Pratinjau Cetak &amp; Unduh KTA • Paket:{' '}
            <strong className="text-amber-700">
              {KTA_PRINT_LAYOUTS.find((l) => l.id === currentPrintLayout)?.label}
            </strong>{' '}
            • Gaya:{' '}
            <strong className="text-blue-700">
              {PERPUS_KTA_TEMPLATES.find((t) => t.id === currentPerpusTemplate)?.label}
            </strong>{' '}
            • Ukuran:{' '}
            <strong className="text-indigo-700">
              {KTA_CARD_SIZES.find((s) => s.id === currentCardSize)?.label}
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
                <ExactMemberCardPreview
                  anggota={m}
                  settings={effectiveCardSettings}
                  showBack={currentIncludeBack}
                  onClickQr={(member) => setQrModalMember(member)}
                  onClickPhoto={(member) => setPhotoModalMember(member)}
                  onUpdateOffsets={handleQuickUpdateSetting}
                />
              </div>

              <div className="no-print flex flex-wrap items-center justify-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => downloadMemberCardPng(m, effectiveCardSettings, currentIncludeBack)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  title="Unduh Kartu Anggota ini sesuai Paket Aktif sebagai Gambar PNG"
                >
                  <Download className="w-3 h-3" />
                  <span>Unduh Kartu (PNG)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    printMemberCardsIdentical(
                      [m],
                      effectiveCardSettings,
                      currentIncludeBack,
                      `Kartu_Anggota_${m.nomorAnggota}_${m.nama}`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  title="Cetak Kartu Anggota Ini Saja"
                >
                  <Printer className="w-3 h-3" />
                  <span>Cetak</span>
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

    </div>
  );
};
