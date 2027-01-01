import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Check,
  RefreshCw,
  Building2,
  FileText,
  Upload,
  Image as ImageIcon,
  RotateCcw,
  Eye,
  Sliders,
  Coins,
  CreditCard,
  Palette,
  Globe,
  MessageSquare,
  Phone,
  Megaphone,
  Trash2,
  Loader2,
  AlertCircle,
  Cloud,
  CloudCheck,
  LayoutTemplate,
  Barcode as BarcodeIcon,
  Download,
  Database,
  FileSpreadsheet,
  HardDrive,
  Laptop,
  Smartphone,
  ExternalLink,
  Sparkles,
  Plus,
  ChevronDown,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  Copy,
  ArrowLeftRight,
} from 'lucide-react';
import { DatabaseState, db, DEFAULT_SIRKULASI_GAS_URL, formatMasaBerlakuDisplay } from '../services/db';
import { Settings, SocialMediaPlatform } from '../types';
import { applyDynamicFavicon } from '../utils/siteIconHelper';
import { KopSurat, LogoJawaTengah, LogoSmasaKudus, LogoKabupatenKudus, LogoPerpustakaanSmasa } from '../components/KopSurat';
import { KTA_TEMPLATES, KTA_COLOR_THEMES } from '../utils/ktaConstants';
import { ExactMemberCardPreview } from '../components/ExactMemberCardPreview';
import { exportToExcel, SheetExportData } from '../utils/exportImport';
import { ConfirmModal } from '../components/ConfirmModal';
import { BukuTamuModeConfigCard } from '../components/BukuTamuModeConfigCard';
import { PortalVisibilityConfigCard } from '../components/PortalVisibilityConfigCard';
import { PortalContentEditorPanel } from '../components/PortalContentEditorPanel';
import { GoogleDriveBackupPanel } from '../components/GoogleDriveBackupPanel';
import {
  SocialBrandLogo,
  SOCIAL_PLATFORM_LIST,
  resolveTataTertibItems,
} from '../components/KontakMedsosLinks';
import heroStudentsSmasaImg from '../assets/images/hero_students_smasa_1796262562417.jpg';
import heroPerpusSmasaImg from '../assets/images/hero_perpus_smasa_1795142537982.jpg';

interface PengaturanViewProps {
  dbState: DatabaseState;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({ dbState }) => {
  const [formSettings, setFormSettings] = useState<Settings>({
    ...dbState.settings,
    kopInstansiAtas: dbState.settings.kopInstansiAtas ?? 'PEMERINTAH PROVINSI JAWA TENGAH',
    kopDinas: dbState.settings.kopDinas ?? 'DINAS PENDIDIKAN',
    kopNamaSekolah: dbState.settings.kopNamaSekolah || dbState.settings.namaSekolah || 'SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS',
    kopSubUnit: dbState.settings.kopSubUnit ?? 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR',
    kopAlamat: dbState.settings.kopAlamat || dbState.settings.alamat || 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah,',
    kopKontak: dbState.settings.kopKontak ?? 'Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368,',
    kopWebsite: dbState.settings.kopWebsite || dbState.settings.website || 'http://sma1kudus.sch.id',
    kopEmail: dbState.settings.kopEmail || dbState.settings.email || 'sma1kds@yahoo.co.id',
    kopLogoKiriUrl: dbState.settings.kopLogoKiriUrl ?? '',
    kopLogoKananUrl: dbState.settings.kopLogoKananUrl ?? '',
    kopTampilkanLogoKiri: dbState.settings.kopTampilkanLogoKiri ?? true,
    kopTampilkanLogoKanan: dbState.settings.kopTampilkanLogoKanan ?? true,
    kopTampilkanSubUnit: dbState.settings.kopTampilkanSubUnit ?? true,
    // KTA Settings
    ktaHeaderSekolah: dbState.settings.ktaHeaderSekolah || dbState.settings.namaSekolah || 'SMA NEGERI 1 KUDUS',
    ktaHeaderPerpus: dbState.settings.ktaHeaderPerpus || dbState.settings.namaPerpustakaan || 'PERPUSTAKAAN SEKOLAH',
    ktaTagline: dbState.settings.ktaTagline || dbState.settings.tagline || 'Bersinergi • Berinovasi • Berprestasi',
    ktaInisialLogo: dbState.settings.ktaInisialLogo || 'SMASA',
    ktaKotaTitimangsa: dbState.settings.ktaKotaTitimangsa || 'Kudus',
    ktaJabatanPenandatangan: dbState.settings.ktaJabatanPenandatangan || 'Kepala Perpustakaan,',
    ktaNamaPenandatangan: dbState.settings.ktaNamaPenandatangan || dbState.settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
    ktaNipPenandatangan: dbState.settings.ktaNipPenandatangan || dbState.settings.nipKepalaPerpustakaan || '19690921 199802 1 001',
    ktaJudulTataTertib: dbState.settings.ktaJudulTataTertib || 'TATA TERTIB ANGGOTA PERPUSTAKAAN',
    ktaTataTertib: dbState.settings.ktaTataTertib || [
      'Kartu ini berlaku selama menjadi civitas akademika SMA Negeri 1 Kudus.',
      'Kartu anggota tidak dapat dipindahtangankan kepada orang lain.',
      'Wajib menunjukkan kartu ini saat meminjam buku dan berkunjung.',
      'Maksimal peminjaman 3 eksemplar selama 7 hari kalender.',
      'Keterlambatan pengembalian dikenakan denda sesuai ketentuan.',
      'Buku yang rusak atau hilang wajib diganti sesuai aturan perpustakaan.',
    ],
    ktaTeksFooter: dbState.settings.ktaTeksFooter || 'KARTU ANGGOTA PERPUSTAKAAN',
    ktaWarnaTema: dbState.settings.ktaWarnaTema || 'blue',
    ktaLogoUrl: dbState.settings.ktaLogoUrl ?? '',
    ktaGunakanLogoWeb: dbState.settings.ktaGunakanLogoWeb ?? true,
    // Logo Web & Informasi Display Publik
    googleAppsScriptUrl:
      dbState.settings.googleAppsScriptUrl ||
      'https://script.google.com/macros/s/AKfycbxVjdd_qGqoBFtUz4LoDO0RkS3_9TBtNP68SEYB3zbPK1-bTxh-Tgc4ongVfJHrWcu4SQ/exec',
    webLogoUrl: dbState.settings.webLogoUrl ?? '',
    siteIconUrl:
      dbState.settings.siteIconUrl ||
      dbState.settings.logoUrl ||
      '/assets/aistudio/image_0dc2c5e9.png',
    publikPengumumanRunning: dbState.settings.publikPengumumanRunning ?? 'Selamat Datang di Perpustakaan SMA Negeri 1 Kudus • Layanan Sirkulasi & Presensi Mandiri Tersedia • Harap Membawa Kartu Tanda Anggota (KTA)',
    publikTampilkanRunningText: dbState.settings.publikTampilkanRunningText ?? true,
    portalMenuVisibility: dbState.settings.portalMenuVisibility ?? {},
    portalHeroCardVisibility: dbState.settings.portalHeroCardVisibility ?? {},
    publikHeroBadge: dbState.settings.publikHeroBadge ?? '',
    publikTampilkanHeroBadge: dbState.settings.publikTampilkanHeroBadge ?? true,
    publikHeroJudul: dbState.settings.publikHeroJudul ?? 'Literasi Unggul',
    publikHeroSubjudul: dbState.settings.publikHeroSubjudul ?? 'untuk Masa Depan Cerah',
    publikHeroDeskripsi: dbState.settings.publikHeroDeskripsi ?? 'Temukan ribuan koleksi buku pelajaran, ensiklopedia referensi, karya sastra, serta layanan mandiri peminjaman dan perpanjangan bagi seluruh warga sekolah.',
    publikHeroCaption: dbState.settings.publikHeroCaption ?? 'Langkah Kecil, Wawasan Luas',
    publikHeroBgUrl: dbState.settings.publikHeroBgUrl ?? '',
    publikHeroBgPosition: dbState.settings.publikHeroBgPosition ?? 'kanan',
    publikHeroOverlay: dbState.settings.publikHeroOverlay ?? 'sedang',
    publikHeroShowSearch: dbState.settings.publikHeroShowSearch ?? true,
    publikHeroCtaUtamaLabel: dbState.settings.publikHeroCtaUtamaLabel ?? 'Jelajahi Katalog OPAC',
    publikHeroCtaKeduaLabel: dbState.settings.publikHeroCtaKeduaLabel ?? 'Ruang Baca Virtual',
    publikAboutImgUrl: dbState.settings.publikAboutImgUrl ?? '',
    publikJamLayanan: dbState.settings.publikJamLayanan ?? 'Senin - Jumat (07.00 - 16.00 WIB)',
    publikJamLayananDetail: dbState.settings.publikJamLayananDetail ?? 'Sabtu, Minggu & Hari Libur Nasional: Tutup',
    publikSambutan: dbState.settings.publikSambutan ?? 'Perpustakaan SMA Negeri 1 Kudus hadir sebagai pusat literasi dan inovasi pembelajaran digital bagi civitas akademika SMASA Kudus yang unggul dan berprestasi.',
    publikWhatsappHelpdesk: dbState.settings.publikWhatsappHelpdesk ?? '081234567890',
    publikInstagram: dbState.settings.publikInstagram ?? '@perpus_smasakudus',
    publikTataTertib: dbState.settings.publikTataTertib ?? [
      'Semua siswa, guru, dan tenaga kependidikan SMASA Kudus secara otomatis memiliki hak akses peminjaman koleksi.',
      'Peminjaman mandiri maksimal 3 eksemplar buku selama 7 hari kalender dan dapat diperpanjang 1 kali secara mandiri.',
      'Wajib menjaga ketertiban, kebersihan, dan kesopanan saat berkunjung ke ruangan perpustakaan.',
      'Keterlambatan pengembalian buku dikenakan denda sesuai ketentuan sekolah. Buku rusak atau hilang wajib diperbaiki atau diganti judul yang sama.',
    ],
    bukuTamuMode: dbState.settings.bukuTamuMode ?? 'bawaan',
    bukuTamuEmbedUrl: dbState.settings.bukuTamuEmbedUrl ?? '',
    bukuTamuEmbedDataUrl: dbState.settings.bukuTamuEmbedDataUrl ?? '',
    bukuTamuEmbedJudul: dbState.settings.bukuTamuEmbedJudul ?? 'Buku Tamu Digital Perpustakaan',
    bukuTamuEmbedDeskripsi:
      dbState.settings.bukuTamuEmbedDeskripsi ??
      'Silakan isi formulir buku tamu perpustakaan di bawah ini untuk mencatat kehadiran Anda.',
    bukuTamuEmbedTinggi: dbState.settings.bukuTamuEmbedTinggi ?? 780,
    bukuTamuGasUrl:
      dbState.settings.bukuTamuGasUrl ??
      'https://script.google.com/macros/s/AKfycbwJRbAzl9cQ0sRUqr4Cezg8joRZorydEtJFYL5EPaOIG5jjvJHMUXBRgdXMD97ccsZE/exec',
    bukuTamuGasAutoSync: dbState.settings.bukuTamuGasAutoSync ?? true,
    sirkulasiGasUrl: dbState.settings.sirkulasiGasUrl ?? DEFAULT_SIRKULASI_GAS_URL,
    sirkulasiGasToken: dbState.settings.sirkulasiGasToken ?? '',
    sirkulasiGasAutoSync: dbState.settings.sirkulasiGasAutoSync ?? true,
    jabatanKepalaSekolah: dbState.settings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus',
    ttdKepalaSekolahUrl: dbState.settings.ttdKepalaSekolahUrl ?? '',
    stempelKepalaSekolahUrl: dbState.settings.stempelKepalaSekolahUrl ?? '',
    kepsekAktifDiSurat: dbState.settings.kepsekAktifDiSurat ?? false,
    kepsekTampilkanTtd: dbState.settings.kepsekTampilkanTtd ?? true,
    kepsekTampilkanStempel: dbState.settings.kepsekTampilkanStempel ?? true,
    kepsekTtdUkuran: dbState.settings.kepsekTtdUkuran ?? 64,
    kepsekTtdOffsetX: dbState.settings.kepsekTtdOffsetX ?? 0,
    kepsekTtdOffsetY: dbState.settings.kepsekTtdOffsetY ?? 0,
    kepsekStempelUkuran: dbState.settings.kepsekStempelUkuran ?? 72,
    kepsekStempelOffsetX: dbState.settings.kepsekStempelOffsetX ?? -28,
    kepsekStempelOffsetY: dbState.settings.kepsekStempelOffsetY ?? 0,
    jabatanKepalaPerpustakaan: dbState.settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
    ttdKepalaPerpustakaanUrl: dbState.settings.ttdKepalaPerpustakaanUrl ?? '',
    stempelKepalaPerpustakaanUrl: dbState.settings.stempelKepalaPerpustakaanUrl ?? '',
    kepalaPerpusAktifDiSurat: dbState.settings.kepalaPerpusAktifDiSurat ?? true,
    kepalaPerpusTampilkanTtd: dbState.settings.kepalaPerpusTampilkanTtd ?? true,
    kepalaPerpusTampilkanStempel: dbState.settings.kepalaPerpusTampilkanStempel ?? true,
    kepalaPerpusTtdUkuran: dbState.settings.kepalaPerpusTtdUkuran ?? 64,
    kepalaPerpusTtdOffsetX: dbState.settings.kepalaPerpusTtdOffsetX ?? 0,
    kepalaPerpusTtdOffsetY: dbState.settings.kepalaPerpusTtdOffsetY ?? 0,
    kepalaPerpusStempelUkuran: dbState.settings.kepalaPerpusStempelUkuran ?? 72,
    kepalaPerpusStempelOffsetX: dbState.settings.kepalaPerpusStempelOffsetX ?? -28,
    kepalaPerpusStempelOffsetY: dbState.settings.kepalaPerpusStempelOffsetY ?? 0,
    suratTampilkanTtdDigital: dbState.settings.suratTampilkanTtdDigital ?? true,
    suratTampilkanStempelDigital: dbState.settings.suratTampilkanStempelDigital ?? true,
    petugasPenandatangan:
      Array.isArray(dbState.settings.petugasPenandatangan) &&
      dbState.settings.petugasPenandatangan.length > 0
        ? dbState.settings.petugasPenandatangan.map((p) => ({
            ...p,
            ttdUkuran: p.ttdUkuran ?? 64,
            ttdOffsetX: p.ttdOffsetX ?? 0,
            ttdOffsetY: p.ttdOffsetY ?? 0,
            stempelUkuran: p.stempelUkuran ?? 72,
            stempelOffsetX: p.stempelOffsetX ?? -28,
            stempelOffsetY: p.stempelOffsetY ?? 0,
          }))
        : [
            {
              id: 'petugas_1',
              jabatan: 'Pustakawan',
              nama: dbState.settings.pustakawan || 'Moch. Solikhin, A.Md',
              nip: dbState.settings.nipPustakawan || '19800525 202521 1 065',
              ttdUrl: '',
              stempelUrl: '',
              aktifDiSurat: false,
              tampilkanTtd: true,
              tampilkanStempel: false,
              ttdUkuran: 64,
              ttdOffsetX: 0,
              ttdOffsetY: 0,
              stempelUkuran: 72,
              stempelOffsetX: -28,
              stempelOffsetY: 0,
            },
            {
              id: 'petugas_2',
              jabatan: 'Petugas',
              nama: 'Saiful Amri',
              nip: '19840824 202521 1 067',
              ttdUrl: '',
              stempelUrl: '',
              aktifDiSurat: false,
              tampilkanTtd: true,
              tampilkanStempel: false,
              ttdUkuran: 64,
              ttdOffsetX: 0,
              ttdOffsetY: 0,
              stempelUkuran: 72,
              stempelOffsetX: -28,
              stempelOffsetY: 0,
            },
            {
              id: 'petugas_3',
              jabatan: 'Petugas',
              nama: 'Rifa Irwan Sani, S.Pd.',
              nip: '19890210 202221 1 009',
              ttdUrl: '',
              stempelUrl: '',
              aktifDiSurat: false,
              tampilkanTtd: true,
              tampilkanStempel: false,
              ttdUkuran: 64,
              ttdOffsetX: 0,
              ttdOffsetY: 0,
              stempelUkuran: 72,
              stempelOffsetX: -28,
              stempelOffsetY: 0,
            },
          ],
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [restoreDiffInfo, setRestoreDiffInfo] = useState<{
    tableDiffs: { label: string; currentCount: number; incomingCount: number; diff: number }[];
    settingsDiffs: { key: string; currentVal: string; incomingVal: string }[];
  } | null>(null);
  const lastAppliedTimestampRef = React.useRef<number>(Number(dbState.settings?._settingsUpdatedAt || 0));
  const lastAppliedPortalRevRef = React.useRef<number>(Number(dbState.settings?.publikContentRevision || 0));

  useEffect(() => {
    const incomingRev = Number(dbState.settings?.publikContentRevision || 0);
    if (incomingRev <= lastAppliedPortalRevRef.current) return;
    lastAppliedPortalRevRef.current = incomingRev;
    setFormSettings((prev) => ({
      ...prev,
      namaPerpustakaan: dbState.settings.namaPerpustakaan,
      tagline: dbState.settings.tagline,
      webLogoUrl: dbState.settings.webLogoUrl,
      publikPengumumanRunning: dbState.settings.publikPengumumanRunning,
      publikTampilkanRunningText: dbState.settings.publikTampilkanRunningText,
      publikHeroBadge: dbState.settings.publikHeroBadge,
      publikTampilkanHeroBadge: dbState.settings.publikTampilkanHeroBadge,
      publikHeroJudul: dbState.settings.publikHeroJudul,
      publikHeroSubjudul: dbState.settings.publikHeroSubjudul,
      publikHeroDeskripsi: dbState.settings.publikHeroDeskripsi,
      publikHeroCaption: dbState.settings.publikHeroCaption,
      publikHeroBgUrl: dbState.settings.publikHeroBgUrl,
      publikHeroBgPosition: dbState.settings.publikHeroBgPosition,
      publikHeroOverlay: dbState.settings.publikHeroOverlay,
      publikHeroShowSearch: dbState.settings.publikHeroShowSearch,
      publikHeroCtaUtamaLabel: dbState.settings.publikHeroCtaUtamaLabel,
      publikHeroCtaKeduaLabel: dbState.settings.publikHeroCtaKeduaLabel,
      publikHeroFormat: dbState.settings.publikHeroFormat,
      publikAboutImgUrl: dbState.settings.publikAboutImgUrl,
      publikAboutEyebrow: dbState.settings.publikAboutEyebrow,
      publikAboutJudul: dbState.settings.publikAboutJudul,
      publikAboutSubjudul: dbState.settings.publikAboutSubjudul,
      publikAboutDeskripsi: dbState.settings.publikAboutDeskripsi,
      publikJamLayanan: dbState.settings.publikJamLayanan,
      publikJamLayananDetail: dbState.settings.publikJamLayananDetail,
      publikSambutan: dbState.settings.publikSambutan,
      publikWhatsappHelpdesk: dbState.settings.publikWhatsappHelpdesk,
      publikTelepon: dbState.settings.publikTelepon,
      publikInstagram: dbState.settings.publikInstagram,
      portalMenuVisibility: dbState.settings.portalMenuVisibility,
      portalHeroCardVisibility: dbState.settings.portalHeroCardVisibility,
      publikIsPublished: dbState.settings.publikIsPublished,
      publikContentRevision: dbState.settings.publikContentRevision,
      publikContentUpdatedAt: dbState.settings.publikContentUpdatedAt,
      publikContentUpdatedBy: dbState.settings.publikContentUpdatedBy,
      portalContentEditorUserIds: dbState.settings.portalContentEditorUserIds,
    }));
  }, [dbState.settings?.publikContentRevision, dbState.settings]);

  const [firestoreStatus, setFirestoreStatus] = useState(() => db.getFirestoreSyncStatus());
  const [isManualFirestoreSaving, setIsManualFirestoreSaving] = useState(false);
  const [firestoreAutosaveMsg, setFirestoreAutosaveMsg] = useState<string | null>(null);
  const [activeSettingsSection, setActiveSettingsSection] = useState<string>('pengaturan-identitas');
  const [isSubmenuCollapsed, setIsSubmenuCollapsed] = useState(false);
  const settingsContentRef = React.useRef<HTMLDivElement | null>(null);
  const [isSirkulasiGasTesting, setIsSirkulasiGasTesting] = useState(false);
  const [isSirkulasiGasSyncing, setIsSirkulasiGasSyncing] = useState(false);
  const [showSirkulasiToken, setShowSirkulasiToken] = useState(false);
  const [copiedSirkulasiWebhook, setCopiedSirkulasiWebhook] = useState(false);
  const [sirkulasiGasNotice, setSirkulasiGasNotice] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const webSirkulasiWebhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/gas-sync` : '/api/gas-sync';

  const handleTestSirkulasiGas = async () => {
    setIsSirkulasiGasTesting(true);
    setSirkulasiGasNotice(null);
    try {
      const res = await db.pingSirkulasiGas({
        customUrl: formSettings.sirkulasiGasUrl,
        customToken: formSettings.sirkulasiGasToken,
      });
      setSirkulasiGasNotice({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
    } finally {
      setIsSirkulasiGasTesting(false);
    }
  };

  const handleSyncSirkulasiGasNow = async () => {
    setIsSirkulasiGasSyncing(true);
    setSirkulasiGasNotice(null);
    try {
      db.updateSettings({
        sirkulasiGasUrl: (formSettings.sirkulasiGasUrl || '').trim(),
        sirkulasiGasToken: (formSettings.sirkulasiGasToken || '').trim(),
        sirkulasiGasAutoSync: formSettings.sirkulasiGasAutoSync ?? true,
      });
      const res = await db.syncSirkulasiGasBidirectional({
        customUrl: formSettings.sirkulasiGasUrl,
        customToken: formSettings.sirkulasiGasToken,
        includeMaster: true,
      });
      setSirkulasiGasNotice({
        type: !res.ok ? 'error' : res.webhookRecommended ? 'info' : 'success',
        message: res.message,
      });
    } finally {
      setIsSirkulasiGasSyncing(false);
    }
  };

  const handleCopySirkulasiWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webSirkulasiWebhookUrl);
      setCopiedSirkulasiWebhook(true);
      setTimeout(() => setCopiedSirkulasiWebhook(false), 2500);
    } catch {}
  };

  const settingsMenuItems = [
    { id: 'pengaturan-identitas', num: '1', label: 'Identitas Sekolah', icon: Building2 },
    { id: 'pengaturan-siteicon', num: '2', label: 'Site Icon & Favicon', icon: Sparkles },
    { id: 'pengaturan-kop', num: '3', label: 'Kop Surat Resmi', icon: FileText },
    { id: 'pengaturan-kta', num: '4', label: 'Kartu Anggota (KTA)', icon: CreditCard },
    { id: 'pengaturan-publik', num: '5', label: 'Portal Publik & Medsos', icon: Globe },
    { id: 'pengaturan-pejabat', num: '6', label: 'Pejabat, TTD & Stempel', icon: LayoutTemplate },
    { id: 'pengaturan-sirkulasi', num: '7', label: 'Aturan Sirkulasi & Denda', icon: Sliders },
    { id: 'pengaturan-gas', num: '8', label: 'Integrasi Google Sheets', icon: FileSpreadsheet },
    { id: 'pengaturan-backup', num: '9', label: 'Backup & Restore', icon: Database },
  ] as const;

  const activeSectionIndex = settingsMenuItems.findIndex((s) => s.id === activeSettingsSection);

  const handleSelectSettingsSection = (sectionId: string) => {
    setActiveSettingsSection(sectionId);
    if (settingsContentRef.current) {
      settingsContentRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    const unsub = db.subscribe(() => {
      setFirestoreStatus(db.getFirestoreSyncStatus());
    });
    return () => unsub();
  }, []);

  const handleManualFirestoreAutosave = async () => {
    setIsManualFirestoreSaving(true);
    setFirestoreAutosaveMsg('Sedang melakukan autosave 6 shard ke Google Cloud Firestore...');
    try {
      const res = await db.triggerManualFirestoreAutosave();
      setFirestoreAutosaveMsg(res.message);
      setTimeout(() => setFirestoreAutosaveMsg(null), 5000);
    } catch (e: any) {
      setFirestoreAutosaveMsg(e?.message || 'Gagal menyimpan ke Firestore');
      setTimeout(() => setFirestoreAutosaveMsg(null), 5000);
    } finally {
      setIsManualFirestoreSaving(false);
    }
  };

  const handleConnectGoogleForAutosave = async () => {
    try {
      await db.loginWithGoogle();
    } catch (err: any) {
      console.warn('Google connect error:', err);
    }
  };

  // Pemulihan otomatis dimatikan: form pengaturan dikunci dan hanya diperbarui jika Admin menyimpan perubahan secara eksplisit
  useEffect(() => {
    const incomingTime = Number(dbState?.settings?._settingsUpdatedAt || 0);
    if (
      dbState?.settings &&
      incomingTime > lastAppliedTimestampRef.current
    ) {
      lastAppliedTimestampRef.current = incomingTime;
      setFormSettings((prev) => ({
        ...prev,
        ...dbState.settings,
      }));
    }
  }, [dbState?.settings]);

  // File Upload Handler for Web Logo
  const handleUploadWebLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Ukuran file logo maksimal 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormSettings((prev) => ({
        ...prev,
        webLogoUrl: reader.result as string,
      }));
    };
    reader.readAsDataURL(file);
  };

  // File Upload Handler for Hero Banner Background Photo (auto-compressed for crisp cloud sync)
  const [heroUploadNotice, setHeroUploadNotice] = useState<string | null>(null);
  const handleUploadHeroBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setHeroUploadNotice('Ukuran file foto maksimal 10 MB.');
      return;
    }

    setHeroUploadNotice('Memproses dan mengoptimalkan foto banner...');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxWidth = 1440;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setFormSettings((prev) => ({
            ...prev,
            publikHeroBgUrl: compressed,
          }));
          setHeroUploadNotice('Foto banner hero berhasil dimuat. Klik "Simpan Perubahan" agar tampil di Portal Publik.');
        } else {
          setFormSettings((prev) => ({
            ...prev,
            publikHeroBgUrl: reader.result as string,
          }));
          setHeroUploadNotice('Foto banner hero berhasil dimuat.');
        }
      };
      img.onerror = () => {
        setHeroUploadNotice('Format gambar tidak dapat dibaca. Gunakan JPG, PNG, atau WebP.');
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // File Upload Handler for Site Icon / Favicon
  const handleUploadSiteIcon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Ukuran file site icon maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setFormSettings((prev) => ({
        ...prev,
        siteIconUrl: dataUrl,
      }));
      applyDynamicFavicon(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectSiteIconPreset = (url: string) => {
    setFormSettings((prev) => ({
      ...prev,
      siteIconUrl: url,
    }));
    applyDynamicFavicon(url);
  };

  const handleResetSiteIcon = () => {
    setFormSettings((prev) => ({
      ...prev,
      siteIconUrl: '/assets/aistudio/image_0dc2c5e9.png',
    }));
    applyDynamicFavicon('/assets/aistudio/image_0dc2c5e9.png');
  };

  // File Upload Handler for KTA Logo
  const handleUploadKtaLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Ukuran file logo KTA maksimal 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormSettings((prev) => ({
        ...prev,
        ktaLogoUrl: reader.result as string,
        ktaGunakanLogoWeb: false,
      }));
    };
    reader.readAsDataURL(file);
  };

  // File Upload Handlers for Left and Right Logos (Converts to Data URL Base64)
  const handleUploadLogoKiri = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setFormSettings((prev) => ({
        ...prev,
        kopLogoKiriUrl: reader.result as string,
        kopTampilkanLogoKiri: true,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleUploadLogoKanan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setFormSettings((prev) => ({
        ...prev,
        kopLogoKananUrl: reader.result as string,
        kopTampilkanLogoKanan: true,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleResetKopSurat = () => {
    setFormSettings((prev) => ({
      ...prev,
      kopInstansiAtas: 'PEMERINTAH PROVINSI JAWA TENGAH',
      kopDinas: 'DINAS PENDIDIKAN',
      kopNamaSekolah: 'SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS',
      kopSubUnit: 'UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR',
      kopAlamat: 'Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah,',
      kopKontak: 'Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368,',
      kopWebsite: 'http://sma1kudus.sch.id',
      kopEmail: 'sma1kds@yahoo.co.id',
      kopLogoKiriUrl: '',
      kopLogoKananUrl: '',
      kopTampilkanLogoKiri: true,
      kopTampilkanLogoKanan: true,
      kopTampilkanSubUnit: true,
    }));
  };

  const handleResetKta = () => {
    setFormSettings((prev) => ({
      ...prev,
      ktaHeaderSekolah: prev.namaSekolah || 'SMA NEGERI 1 KUDUS',
      ktaHeaderPerpus: prev.namaPerpustakaan || 'PERPUSTAKAAN SEKOLAH',
      ktaTagline: prev.tagline || 'Bersinergi • Berinovasi • Berprestasi',
      ktaInisialLogo: 'SMASA',
      ktaKotaTitimangsa: 'Kudus',
      ktaJabatanPenandatangan: 'Kepala Perpustakaan,',
      ktaNamaPenandatangan: prev.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      ktaNipPenandatangan: prev.nipKepalaPerpustakaan || '19690921 199802 1 001',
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
      ktaSumberBarcode: 'nisNip',
      ktaBgImageUrl: '',
      ktaTampilkanFoto: true,
      ktaTampilkanNomorAnggota: true,
      ktaTampilkanMasaBerlaku: true,
      ktaTampilkanWatermark: true,
      ktaLogoUrl: '',
      ktaGunakanLogoWeb: true,
    }));
  };

  const sampleMember = dbState.anggota[0] || {
    id: 'PREVIEW-000',
    nomorAnggota: 'AGT-000000',
    nisNip: '-',
    nama: 'Contoh Nama Anggota',
    jenisAnggota: 'Siswa' as const,
    kelas: '-',
    jenisKelamin: 'L' as const,
    tanggalLahir: '2008-01-01',
    alamat: '-',
    noHp: '-',
    email: '-',
    tanggalDaftar: '2026-01-01',
    masaBerlaku: '',
    status: 'AKTIF' as const,
    foto: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveError('');
    try {
      const liveSettings = db.getState().settings;
      const livePortalRev = Number(liveSettings?.publikContentRevision || 0);
      const mergedToSave: Partial<Settings> = {
        ...formSettings,
        ...(livePortalRev >= lastAppliedPortalRevRef.current
          ? {
              publikHeroFormat: liveSettings.publikHeroFormat,
              publikAboutEyebrow: liveSettings.publikAboutEyebrow,
              publikAboutJudul: liveSettings.publikAboutJudul,
              publikAboutSubjudul: liveSettings.publikAboutSubjudul,
              publikAboutDeskripsi: liveSettings.publikAboutDeskripsi,
              publikIsPublished: liveSettings.publikIsPublished,
              publikContentRevision: liveSettings.publikContentRevision,
              publikContentUpdatedAt: liveSettings.publikContentUpdatedAt,
              publikContentUpdatedBy: liveSettings.publikContentUpdatedBy,
              portalContentEditorUserIds: liveSettings.portalContentEditorUserIds,
            }
          : {}),
        ...(Array.isArray(liveSettings?.karyaSiswaGuru) && liveSettings.karyaSiswaGuru.length > 0
          ? { karyaSiswaGuru: liveSettings.karyaSiswaGuru }
          : {}),
      };
      const saved = await db.updateSettings(mergedToSave);
      lastAppliedTimestampRef.current = Number(saved._settingsUpdatedAt || Date.now());
      lastAppliedPortalRevRef.current = Number(saved.publikContentRevision || 0);
      setFormSettings(saved);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 5000);
    } catch (err: any) {
      setSaveError(err.message || 'Gagal menyimpan perubahan ke database server');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadFullBackupJson = () => {
    const fullState: DatabaseState = {
      ...dbState,
      settings: formSettings,
    };
    const backupPayload = {
      ...fullState,
      _backupMetadata: {
        appName: 'SIPERPUS SMA Negeri 1 Kudus',
        version: '3.0-FULL-ARCHIVE',
        exportedAt: new Date().toISOString(),
        includesAllDataInformationAndSettings: true,
      },
    };
    const jsonStr = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SIPERPUS_SMASA_Full_Backup_Database_Info_Pengaturan_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadFullDatabaseExcel = () => {
    const s = formSettings;
    const toSheet = (sheetName: string, rows: Record<string, any>[]): SheetExportData => {
      if (rows.length === 0) {
        return { sheetName, headers: ['No', 'Keterangan'], data: [[1, 'Belum ada data']] };
      }
      const headers = Object.keys(rows[0]);
      const data = rows.map((r) => headers.map((h) => r[h] ?? ''));
      return { sheetName, headers, data };
    };

    const settingsRows = Object.entries(s).map(([key, val], idx) => ({
      'No': idx + 1,
      'Parameter Pengaturan / Informasi': key,
      'Nilai / Konfigurasi': Array.isArray(val) ? val.join(' | ') : typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? ''),
    }));

    const pengarangMap = new Map(dbState.pengarang.map((p) => [p.id, p.nama]));
    const penerbitMap = new Map(dbState.penerbit.map((p) => [p.id, p.nama]));
    const kategoriMap = new Map(dbState.kategori.map((k) => [k.id, k.nama]));
    const rakMap = new Map(dbState.rak.map((r) => [r.id, r.namaRak || r.kodeRak]));
    const exByBook = new Map<string, { total: number; tersedia: number; rakIds: Set<string> }>();
    for (const e of dbState.eksemplar) {
      const entry = exByBook.get(e.bukuId) || { total: 0, tersedia: 0, rakIds: new Set<string>() };
      entry.total += 1;
      if (e.status === 'TERSEDIA') entry.tersedia += 1;
      if (e.rakId) entry.rakIds.add(rakMap.get(e.rakId) || e.rakId);
      exByBook.set(e.bukuId, entry);
    }

    exportToExcel(
      `SIPERPUS_SMASA_Full_Database_18_Sheets_${new Date().toISOString().split('T')[0]}`,
      [
        toSheet('PENGATURAN_INFO', settingsRows),
        toSheet(
          'BUKU',
          dbState.buku.map((b, i) => {
            const exStats = exByBook.get(b.id);
            return {
              'No': i + 1,
              'ID Buku': b.id,
              'ISBN': b.isbn,
              'Judul Buku': b.judul,
              'Pengarang': pengarangMap.get(b.pengarangId) || b.pengarangId || '',
              'Penerbit': penerbitMap.get(b.penerbitId) || b.penerbitId || '',
              'Tahun Terbit': b.tahunTerbit,
              'Kategori': kategoriMap.get(b.kategoriId) || b.kategoriId || '',
              'Nomor Panggil': b.klasifikasiDdc || '',
              'Rak': exStats ? Array.from(exStats.rakIds).join(', ') : '',
              'Total Eksemplar': exStats?.total || 0,
              'Tersedia': exStats?.tersedia || 0,
              'Cover URL': b.coverUrl || '',
            };
          })
        ),
        toSheet(
          'EKSEMPLAR',
          dbState.eksemplar.map((e, i) => ({
            'No': i + 1,
            'ID Eksemplar': e.id,
            'ID Buku': e.bukuId,
            'Kode Inventaris': e.nomorInduk || e.barcode || '',
            'Barcode': e.barcode,
            'Status': e.status,
            'Kondisi': e.kondisi,
            'Sumber Perolehan': e.sumberPengadaan || '',
            'Tanggal Masuk': e.createdAt || String(e.tahunPengadaan || ''),
          }))
        ),
        toSheet(
          'ANGGOTA',
          dbState.anggota.map((a, i) => ({
            'No': i + 1,
            'ID Anggota': a.id,
            'Nomor Anggota': a.nomorAnggota,
            'NIS / NIP': a.nisNip,
            'Nama Lengkap': a.nama,
            'Jenis Anggota': a.jenisAnggota,
            'Kelas / Jabatan': a.kelas || a.rombel || '',
            'Jenis Kelamin': a.jenisKelamin,
            'Telepon / WA': a.noHp || '',
            'Email': a.email,
            'Alamat': a.alamat,
            'Masa Berlaku': formatMasaBerlakuDisplay(a.masaBerlaku),
            'Status': a.status,
          }))
        ),
        toSheet(
          'PEMINJAMAN',
          dbState.peminjaman.map((p, i) => ({
            'No': i + 1,
            'Kode Transaksi': p.nomorPeminjaman || p.id,
            'ID Anggota': p.anggotaId,
            'ID Buku': (p.items || []).map((it) => it.bukuId).filter(Boolean).join(', '),
            'ID Eksemplar': (p.items || []).map((it) => it.eksemplarId || it.barcode).filter(Boolean).join(', '),
            'Tanggal Pinjam': p.tanggalPinjam,
            'Jatuh Tempo': p.tanggalJatuhTempo,
            'Tanggal Kembali': (p.items || []).map((it) => it.tanggalKembali || '').filter(Boolean).join(', '),
            'Status': p.status,
            'Denda': (p.items || []).reduce((sum, it) => sum + Number(it.denda || 0), 0),
          }))
        ),
        toSheet(
          'PENGEMBALIAN',
          dbState.pengembalian.map((r, i) => ({
            'No': i + 1,
            'ID Pengembalian': r.id,
            'ID Peminjaman': r.peminjamanId,
            'Tanggal Kembali': r.tanggalKembali,
            'Terlambat (Hari)': r.keterlambatanHari,
            'Kondisi Buku': r.kondisiBuku,
            'Total Denda': r.totalDenda,
            'Status Bayar': r.statusDenda,
          }))
        ),
        toSheet(
          'DENDA',
          dbState.denda.map((d, i) => ({
            'No': i + 1,
            'ID Denda': d.id,
            'ID Anggota': d.anggotaId,
            'Jenis Denda': d.jenisDenda,
            'Jumlah (Rp)': d.besarDenda,
            'Dibayar (Rp)': d.dendaDibayar,
            'Status': d.status,
            'Tanggal': d.tanggalDenda,
            'Keterangan': d.keterangan || '',
          }))
        ),
        toSheet(
          'KUNJUNGAN',
          dbState.kunjungan.map((k, i) => ({
            'No': i + 1,
            'ID Kunjungan': k.id,
            'NIS / NIP': k.nomorAnggota || '',
            'Nama': k.nama,
            'Kelas / Jabatan': k.kelas || k.asalInstansi || '',
            'Keperluan': k.keperluan,
            'Tanggal': k.tanggal,
            'Waktu Masuk': k.waktuMasuk,
          }))
        ),
        toSheet(
          'REQUEST_BUKU',
          (dbState.requestBuku || []).map((req, i) => ({
            'No': i + 1,
            'Tanggal': req.tanggal || '',
            'Nama Pemohon': req.namaPengusul,
            'Judul Buku': req.judulBuku,
            'Pengarang': req.pengarang || '-',
            'Kategori': req.kategoriUsulan || '-',
            'Status': req.status,
          }))
        ),
        toSheet(
          'RESERVASI_BUKU',
          (dbState.reservasiBuku || []).map((res: any, i) => ({
            'No': i + 1,
            'Kode Antrean': res.kodeAntrean || res.nomorReservasi,
            'Nama Anggota': res.namaAnggota,
            'Judul Buku': res.judulBuku,
            'Tanggal Reservasi': res.tanggalReservasi,
            'Status': res.status,
          }))
        ),
        toSheet(
          'USERS',
          (dbState.users || []).map((u: any, i) => ({
            'No': i + 1,
            'Username': u.username,
            'Nama Lengkap': u.nama,
            'Role': u.role,
            'NIP': u.nip || u.nisNip || '-',
            'Email': u.email || '-',
            'Status': u.status,
          }))
        ),
        toSheet('PENGARANG', (dbState.pengarang || []).map((v: any, i) => ({ 'No': i + 1, 'Nama Pengarang': v.nama || v }))),
        toSheet('PENERBIT', (dbState.penerbit || []).map((v: any, i) => ({ 'No': i + 1, 'Nama Penerbit': v.nama || v }))),
        toSheet('KATEGORI', (dbState.kategori || []).map((v: any, i) => ({ 'No': i + 1, 'Nama Kategori': v.nama || v }))),
        toSheet('SUBJEK', (dbState.subjek || []).map((v: any, i) => ({ 'No': i + 1, 'Subjek DDC': v.nama || v }))),
        toSheet('RAK', (dbState.rak || []).map((v: any, i) => ({ 'No': i + 1, 'Lokasi Rak': v.nama || v }))),
        toSheet('KELAS', (dbState.kelas || []).map((v: any, i) => ({ 'No': i + 1, 'Kelas / Jabatan': v.nama || v }))),
        toSheet(
          'LOGS',
          (dbState.logs || []).map((l: any, i) => ({
            'No': i + 1,
            'Waktu': l.timestamp,
            'User': l.userName || l.user,
            'Aksi': l.aktivitas || l.aksi,
            'Detail': l.keterangan || l.detail,
          }))
        ),
      ]
    );
  };

  const handleRestoreBackupJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const rawParsed = JSON.parse(content);
        const parsed =
          rawParsed?.databaseState && rawParsed.databaseState.buku ? rawParsed.databaseState : rawParsed;
        if (!parsed.buku || !parsed.anggota || !parsed.settings) {
          setSaveError('Format file backup tidak valid: Data buku/anggota/pengaturan tidak ditemukan.');
          return;
        }

        const compareCols: { key: keyof DatabaseState; label: string }[] = [
          { key: 'buku', label: 'Koleksi Judul Buku' },
          { key: 'eksemplar', label: 'Inventaris Eksemplar' },
          { key: 'anggota', label: 'Data Anggota' },
          { key: 'users', label: 'Akun Pengguna' },
          { key: 'peminjaman', label: 'Transaksi Peminjaman' },
          { key: 'pengembalian', label: 'Transaksi Pengembalian' },
          { key: 'denda', label: 'Data Denda' },
          { key: 'kunjungan', label: 'Presensi Buku Tamu' },
          { key: 'requestBuku', label: 'Usulan Buku Baru' },
          { key: 'reservasiBuku', label: 'Antrean Reservasi' },
        ];

        const tableDiffs = compareCols.map((c) => {
          const cur = Array.isArray(dbState[c.key]) ? (dbState[c.key] as any[]).length : 0;
          const inc = Array.isArray(parsed[c.key]) ? (parsed[c.key] as any[]).length : 0;
          return { label: c.label, currentCount: cur, incomingCount: inc, diff: inc - cur };
        });

        const settingsDiffs: { key: string; currentVal: string; incomingVal: string }[] = [];
        const curS = formSettings as any;
        const incS = parsed.settings || ({} as any);
        Object.keys(incS).forEach((k) => {
          if (k === '_settingsUpdatedAt') return;
          const v1 = Array.isArray(curS[k]) ? curS[k].join(' | ') : String(curS[k] ?? '');
          const v2 = Array.isArray(incS[k]) ? incS[k].join(' | ') : String(incS[k] ?? '');
          if (v1 !== v2) {
            settingsDiffs.push({
              key: k,
              currentVal: v1.length > 55 ? `${v1.slice(0, 55)}...` : v1 || '(Kosong)',
              incomingVal: v2.length > 55 ? `${v2.slice(0, 55)}...` : v2 || '(Kosong)',
            });
          }
        });

        setRestoreDiffInfo({ tableDiffs, settingsDiffs });
        setPendingRestoreJson(content);
      } catch (err: any) {
        setSaveError(err.message || 'Gagal membaca file backup database');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestoreJson = () => {
    if (!pendingRestoreJson) return;
    try {
      db.restoreFullDatabase(pendingRestoreJson);
      const updated = db.getState().settings;
      setFormSettings(updated);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 5000);
    } catch (err: any) {
      setSaveError(err.message || 'Gagal memulihkan file backup database');
    } finally {
      setPendingRestoreJson(null);
      setRestoreDiffInfo(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full max-w-[1440px] mx-auto lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {/* PINNED TOP HEADER BAR (NON-SCROLLING) */}
      <div className="shrink-0 bg-white px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 text-blue-600 shrink-0" />
            <h2 className="text-base font-bold text-slate-900 truncate">
              Pengaturan &amp; Kustomisasi Perpustakaan
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih menu pengaturan di samping untuk mengubah identitas, dokumen resmi, portal publik, aturan sirkulasi, atau backup data.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSaveAll()}
            disabled={isSaving}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Semua Perubahan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="shrink-0 px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">
            Semua perubahan pengaturan berhasil disimpan permanen ke server database terpusat.
          </span>
        </div>
      )}

      {saveError && (
        <div className="shrink-0 px-4 py-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">
            {saveError}
          </span>
        </div>
      )}

      {/* SPLIT WORKSPACE: MENU TETAP TERLIHAT SEMUA (TIDAK GULIR), ISI SUBMENU YANG BERGULIR */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
        {/* MENU PENGATURAN (DAPAT DICIUTKAN) */}
        <aside
          aria-label="Menu Pengaturan Perpustakaan"
          className={`shrink-0 w-full ${
            isSubmenuCollapsed ? 'lg:w-[68px]' : 'lg:w-64 xl:w-72'
          } bg-white rounded-2xl border border-slate-200 p-3 flex flex-col self-start lg:self-stretch transition-all duration-200`}
        >
          <div
            className={`flex items-center justify-between gap-2 ${
              isSubmenuCollapsed
                ? 'px-1 lg:justify-center lg:pb-2 lg:mb-2 lg:border-b lg:border-slate-100'
                : 'px-2 pb-2 mb-2 border-b border-slate-100'
            }`}
          >
            <div className={`min-w-0 flex items-center gap-2 ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                Menu Pengaturan
              </span>
              {isSubmenuCollapsed ? (
                <span className="lg:hidden text-[11px] font-semibold text-blue-600 truncate">
                  · {settingsMenuItems[activeSectionIndex]?.num}. {settingsMenuItems[activeSectionIndex]?.label}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-slate-400">
                  {settingsMenuItems.length}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsSubmenuCollapsed((prev) => !prev)}
              aria-expanded={!isSubmenuCollapsed}
              title={isSubmenuCollapsed ? 'Buka Menu Pengaturan' : 'Ciutkan Menu Pengaturan'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              <span className="hidden lg:inline-flex items-center gap-1">
                {isSubmenuCollapsed ? (
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                ) : (
                  <>
                    <PanelLeftClose className="w-3.5 h-3.5" />
                    <span>Ciutkan</span>
                  </>
                )}
              </span>
              <span className="inline-flex lg:hidden items-center gap-1">
                {isSubmenuCollapsed ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Ciutkan</span>
                  </>
                )}
              </span>
            </button>
          </div>

          <nav
            className={`${
              isSubmenuCollapsed ? 'hidden lg:grid' : 'grid'
            } grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5 lg:gap-1`}
          >
            {settingsMenuItems.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSettingsSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  title={`${sec.num}. ${sec.label}`}
                  onClick={() => handleSelectSettingsSection(sec.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center ${
                    isSubmenuCollapsed
                      ? 'lg:justify-center lg:px-0 px-3 gap-2.5 lg:gap-0'
                      : 'gap-2.5 px-3'
                  } py-2 rounded-xl text-left text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 bg-slate-50/60 lg:bg-transparent border border-slate-200/70 lg:border-transparent'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className={`truncate whitespace-nowrap ${isSubmenuCollapsed ? 'lg:hidden' : ''}`}>
                    {sec.num}. {sec.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* AREA SUBMENU & ISI (BERGULIR MANDIRI SESUAI MENU YANG DIKLIK) */}
        <div
          ref={settingsContentRef}
          className="flex-1 min-w-0 lg:h-full lg:overflow-y-auto lg:pr-1 pb-4"
        >
          <form onSubmit={handleSaveAll} className="space-y-5 text-xs">
        {/* ================================================================= */}
        {/* 0. IDENTITAS UTAMA PERPUSTAKAAN & SEKOLAH                         */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-identitas' && (
        <div id="pengaturan-identitas" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-wider mb-2">
                Identitas Utama Aplikasi & Display Publik
              </div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <span>Identitas Utama Perpustakaan & Nama Sekolah</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Edit nama resmi unit perpustakaan, nama sekolah, motto/tagline, alamat, dan kontak utama yang tampil di seluruh sistem (Header Buku Tamu, Footer Portal Publik, Layanan Mandiri, Topbar, dan KTA).
              </p>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-900 max-w-sm">
              <span className="font-bold block">💡 Info Pengeditan Teks:</span>
              Jika nama perpustakaan atau nama sekolah di footer/buku tamu terlihat kembar atau berulang, pastikan <strong>Nama Unit Perpustakaan</strong> dan <strong>Nama Resmi Sekolah</strong> diisi terpisah sesuai peruntukannya.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Nama Unit Perpustakaan <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formSettings.namaPerpustakaan || ''}
                onChange={(e) => setFormSettings({ ...formSettings, namaPerpustakaan: e.target.value })}
                placeholder="Contoh: Perpustakaan SMA Negeri 1 Kudus"
                className="w-full px-3.5 py-2.5 bg-slate-50/60 focus:bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Nama unit perpustakaan yang tampil di Buku Tamu Kiosk, Portal Publik, Layanan Mandiri, dan Cetak Bukti.
              </span>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Nama Resmi Sekolah / Lembaga Induk <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formSettings.namaSekolah || ''}
                onChange={(e) => setFormSettings({ ...formSettings, namaSekolah: e.target.value })}
                placeholder="Contoh: SMA Negeri 1 Kudus"
                className="w-full px-3.5 py-2.5 bg-slate-50/60 focus:bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Nama sekolah induk (bukan nama perpustakaan). Contoh: <em>SMA Negeri 1 Kudus</em>.
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Motto / Slogan Perpustakaan (Tagline)
              </label>
              <input
                type="text"
                value={formSettings.tagline || ''}
                onChange={(e) => setFormSettings({ ...formSettings, tagline: e.target.value })}
                placeholder="Contoh: Bersinergi • Berinovasi • Berprestasi"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Slogan yang tampil di Topbar aplikasi dan Header Buku Tamu Digital.
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nomor Pokok Sekolah Nasional (NPSN)
              </label>
              <input
                type="text"
                value={formSettings.npsn || ''}
                onChange={(e) => setFormSettings({ ...formSettings, npsn: e.target.value })}
                placeholder="Contoh: 20317540"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                NPSN resmi sekolah untuk keperluan pelaporan dan display publik.
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nomor Pokok Perpustakaan (NPP)
              </label>
              <input
                type="text"
                value={formSettings.npp || ''}
                onChange={(e) => setFormSettings({ ...formSettings, npp: e.target.value })}
                placeholder="Contoh: 3319021E2000006"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-semibold text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                NPP resmi perpustakaan dari Perpustakaan Nasional RI (Perpusnas) untuk profil, kop surat &amp; pelaporan.
              </span>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Alamat Lengkap Perpustakaan & Sekolah
              </label>
              <input
                type="text"
                value={formSettings.alamat || ''}
                onChange={(e) => setFormSettings({ ...formSettings, alamat: e.target.value })}
                placeholder="Contoh: Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah, Kode Pos 59319"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nomor Telepon Perpustakaan / Sekolah
              </label>
              <input
                type="text"
                value={formSettings.telepon || ''}
                onChange={(e) => setFormSettings({ ...formSettings, telepon: e.target.value })}
                placeholder="Contoh: 0291-431368"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Email Resmi Perpustakaan / Sekolah
              </label>
              <input
                type="email"
                value={formSettings.email || ''}
                onChange={(e) => setFormSettings({ ...formSettings, email: e.target.value })}
                placeholder="Contoh: sma1kds@yahoo.co.id"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-blue-500 shadow-2xs"
              />
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 0.B PENGATURAN SITE ICON (FAVICON & TAB BROWSER)                  */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-siteicon' && (
        <div id="pengaturan-siteicon" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Favicon Browser & Shortcut PWA</span>
              </div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-600" />
                <span>Pengaturan Site Icon & Favicon Website</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Atur lambang icon website (favicon) yang tampil di tab browser pengunjung, daftar bookmark/favorit, serta ikon aplikasi saat diinstall ke layar utama handphone atau komputer (PWA).
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetSiteIcon}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0"
              title="Kembalikan icon ke logo resmi Perpustakaan SMA Negeri 1 Kudus"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset ke Standar</span>
            </button>
          </div>

          {/* TWO COLUMN: LIVE SIMULATION VS UPLOAD CONTROLS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT: INTERACTIVE LIVE PREVIEW MOCKUPS */}
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                <Eye className="w-4 h-4 text-indigo-600" />
                <span>Pratinjau Langsung (Live Simulation):</span>
              </span>

              {/* 1. Desktop Browser Tab Mockup */}
              <div className="bg-slate-900 rounded-2xl p-3 shadow-md border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold px-1">
                  <div className="flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Tampilan Tab Browser Desktop</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                </div>

                {/* Simulated Tab */}
                <div className="bg-slate-800/90 rounded-xl p-1 flex items-center">
                  <div className="bg-white rounded-lg px-3 py-1.5 flex items-center gap-2 max-w-[280px] shadow-xs">
                    <img
                      src={formSettings.siteIconUrl || '/assets/aistudio/image_0dc2c5e9.png'}
                      alt="Favicon"
                      className="w-4 h-4 object-contain rounded-xs shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/aistudio/image_0dc2c5e9.png';
                      }}
                    />
                    <span className="text-[11px] font-bold text-slate-800 truncate">
                      {formSettings.namaPerpustakaan
                        ? `SIPERPUS - ${formSettings.namaPerpustakaan}`
                        : 'SIPERPUS SMASA KUDUS'}
                    </span>
                    <span className="text-slate-400 hover:text-slate-700 text-xs font-bold ml-auto cursor-default">
                      ×
                    </span>
                  </div>
                </div>

                {/* Simulated Address Bar */}
                <div className="bg-slate-950/80 rounded-lg px-3 py-1 text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                  <span className="text-emerald-400">🔒</span>
                  <span className="truncate">https://siperpus.sman1kudus.sch.id</span>
                </div>
              </div>

              {/* 2. Mobile Home Screen / PWA Icon Mockup */}
              <div className="bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-300 rounded-2xl p-4 shadow-inner flex items-center justify-around gap-4">
                <div className="text-center space-y-1.5">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-700">
                    <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Ikon Layar HP (PWA)</span>
                  </div>
                  <div className="inline-block p-1 bg-white rounded-2xl shadow-lg ring-1 ring-slate-300">
                    <img
                      src={formSettings.siteIconUrl || '/assets/aistudio/image_0dc2c5e9.png'}
                      alt="PWA Icon"
                      className="w-14 h-14 object-contain rounded-xl"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/aistudio/image_0dc2c5e9.png';
                      }}
                    />
                  </div>
                  <p className="text-[10px] font-extrabold text-slate-800">SIPERPUS</p>
                </div>

                <div className="text-xs text-slate-600 space-y-1 max-w-[180px]">
                  <p className="font-bold text-slate-900">Otomatis Terhubung</p>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Ikon ini otomatis digunakan saat pemustaka menginstall aplikasi ke Android, iPhone, iPad, atau Windows.
                  </p>
                </div>
              </div>
            </div>

            {/* RIGHT: UPLOAD, URL, AND PRESET CONTROLS */}
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Sumber & Kustomisasi Icon:
              </span>

              {/* Current Icon Box & Upload Button */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row items-center gap-4">
                {/* Checkerboard Preview Box */}
                <div className="relative group shrink-0">
                  <div
                    className="w-20 h-20 rounded-2xl border-2 border-slate-300 p-2 shadow-xs flex items-center justify-center overflow-hidden"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                      backgroundSize: '12px 12px',
                      backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                    }}
                  >
                    <img
                      src={formSettings.siteIconUrl || '/assets/aistudio/image_0dc2c5e9.png'}
                      alt="Site Icon Preview"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/aistudio/image_0dc2c5e9.png';
                      }}
                    />
                  </div>
                  <span className="absolute -bottom-2 inset-x-0 mx-auto w-max px-1.5 py-0.5 rounded-full bg-slate-900 text-white text-[9px] font-bold shadow-xs">
                    Aktif
                  </span>
                </div>

                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <p className="text-xs font-bold text-slate-800">
                    Ganti Icon dengan File Sendiri
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Format didukung: <strong>.svg, .png, .ico, .webp, .jpg</strong> (Disarankan berdimensi persegi rasio 1:1, misal 512×512 atau 192×192 px, transparan).
                  </p>
                  <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start pt-1">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload File Icon</span>
                      <input
                        type="file"
                        accept="image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/webp"
                        onChange={handleUploadSiteIcon}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => applyDynamicFavicon(formSettings.siteIconUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                      title="Tes & perbarui tab browser saat ini seketika"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tes di Tab Sekarang</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* URL Direct Input */}
              <div className="space-y-1">
                <label className="block font-bold text-slate-700 text-xs">
                  Atau Masukkan URL / Path File Icon:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={formSettings.siteIconUrl || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormSettings({ ...formSettings, siteIconUrl: val });
                      applyDynamicFavicon(val);
                    }}
                    placeholder="/assets/aistudio/image_0dc2c5e9.png atau https://domain.sch.id/favicon.png"
                    className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-indigo-500 shadow-2xs"
                  />
                  {(formSettings.webLogoUrl || formSettings.kopLogoKananUrl || formSettings.logoUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        const schoolLogo =
                          formSettings.webLogoUrl ||
                          formSettings.kopLogoKananUrl ||
                          formSettings.logoUrl;
                        if (schoolLogo) {
                          handleSelectSiteIconPreset(schoolLogo);
                        }
                      }}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                      title="Gunakan logo sekolah resmi sebagai icon tab browser"
                    >
                      Pakai Logo Sekolah
                    </button>
                  )}
                </div>
              </div>

              {/* One-Click Presets */}
              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                  Pilihan Cepat (Icon Presets Bawaan SMASA):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectSiteIconPreset('/assets/aistudio/image_0dc2c5e9.png')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      formSettings.siteIconUrl === '/assets/aistudio/image_0dc2c5e9.png' ||
                      formSettings.siteIconUrl === '/icon.svg'
                        ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img
                      src="/assets/aistudio/image_0dc2c5e9.png"
                      alt="Logo Resmi Perpustakaan"
                      className="w-7 h-7 object-contain rounded-md shrink-0"
                    />
                    <div className="overflow-hidden">
                      <p className="font-bold text-[11px] text-slate-800 truncate">Logo Resmi</p>
                      <p className="text-[9px] text-slate-500 truncate">PNG Transparan</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectSiteIconPreset('/apple-touch-icon-perpus.png')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      formSettings.siteIconUrl === '/apple-touch-icon-perpus.png' ||
                      formSettings.siteIconUrl === '/apple-touch-icon.png'
                        ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img src="/apple-touch-icon-perpus.png" alt="Preset Apple" className="w-7 h-7 object-contain rounded-md shrink-0" />
                    <div className="overflow-hidden">
                      <p className="font-bold text-[11px] text-slate-800 truncate">Apple Touch</p>
                      <p className="text-[9px] text-slate-500 truncate">180×180 px HD</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectSiteIconPreset('/pwa-perpus-192x192.png')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      formSettings.siteIconUrl === '/pwa-perpus-192x192.png' ||
                      formSettings.siteIconUrl === '/pwa-192x192.png'
                        ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img src="/pwa-perpus-192x192.png" alt="Preset PWA" className="w-7 h-7 object-contain rounded-md shrink-0" />
                    <div className="overflow-hidden">
                      <p className="font-bold text-[11px] text-slate-800 truncate">PWA 192px</p>
                      <p className="text-[9px] text-slate-500 truncate">Android Ready</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectSiteIconPreset('/pwa-perpus-maskable-512x512.png')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      formSettings.siteIconUrl === '/pwa-perpus-maskable-512x512.png' ||
                      formSettings.siteIconUrl === '/pwa-maskable-512x512.png'
                        ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img src="/pwa-perpus-maskable-512x512.png" alt="Preset 512" className="w-7 h-7 object-contain rounded-md shrink-0" />
                    <div className="overflow-hidden">
                      <p className="font-bold text-[11px] text-slate-800 truncate">Maskable 512</p>
                      <p className="text-[9px] text-slate-500 truncate">Ultra HD</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 1. KUSTOMISASI KOP SURAT RESMI & LOGO                             */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-kop' && (
        <div id="pengaturan-kop" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <span>Kustomisasi Kop Surat Resmi & Logo Sekolah</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Kop surat dan logo ini akan otomatis dicetak pada laporan sirkulasi, ekspor PDF resmi, slip bukti peminjaman/pengembalian, dan surat bebas pustaka.
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetKopSurat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0"
              title="Kembalikan format teks dan logo kop ke standar bawaan SMA 1 Kudus"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset ke Standar Resmi</span>
            </button>
          </div>

          {/* LIVE PREVIEW OF KOP SURAT */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider">
                <Eye className="w-4 h-4 text-blue-600" />
                <span>Pratinjau Langsung (Live Preview Kop Surat):</span>
              </span>
              <span className="text-[10px] text-slate-500 italic">
                *Tampilan di bawah akan selalu otomatis menyesuaikan saat Anda mengubah teks atau logo
              </span>
            </div>

            <div className="p-4 sm:p-6 bg-slate-50 border border-slate-300 rounded-2xl overflow-x-auto shadow-inner">
              <KopSurat settings={formSettings} />
            </div>
          </div>

          {/* EDIT LOGO KIRI & KANAN */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* LOGO KIRI */}
            <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-blue-600" />
                  <span>Logo Kiri (Instansi / Provinsi)</span>
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={formSettings.kopTampilkanLogoKiri}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kopTampilkanLogoKiri: e.target.checked })
                    }
                    className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <span>Tampilkan Logo</span>
                </label>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-20 h-20 bg-white border border-slate-300 rounded-xl flex items-center justify-center p-1 shrink-0 shadow-xs">
                  {formSettings.kopLogoKiriUrl ? (
                    <img
                      src={formSettings.kopLogoKiriUrl}
                      alt="Logo Kiri"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <LogoJawaTengah className="w-16 h-16 object-contain" />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <p className="text-[11px] text-slate-500">
                    {formSettings.kopLogoKiriUrl
                      ? 'Menggunakan gambar logo kustom'
                      : 'Menggunakan logo default (Pemerintah Provinsi Jawa Tengah)'}
                  </p>

                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Gambar</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogoKiri}
                        className="hidden"
                      />
                    </label>

                    {formSettings.kopLogoKiriUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({ ...formSettings, kopLogoKiriUrl: '' })
                        }
                        className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Gunakan Default
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Atau Masukkan URL Gambar Logo Kiri:
                </label>
                <input
                  type="text"
                  value={formSettings.kopLogoKiriUrl || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopLogoKiriUrl: e.target.value })
                  }
                  placeholder="https://... (URL gambar logo kiri)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            {/* LOGO KANAN */}
            <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-blue-600" />
                  <span>Logo Kanan (Sekolah / Perpustakaan)</span>
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={formSettings.kopTampilkanLogoKanan}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kopTampilkanLogoKanan: e.target.checked })
                    }
                    className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <span>Tampilkan Logo</span>
                </label>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-20 h-20 bg-white border border-slate-300 rounded-xl flex items-center justify-center p-1 shrink-0 shadow-xs">
                  {formSettings.kopLogoKananUrl ? (
                    <img
                      src={formSettings.kopLogoKananUrl}
                      alt="Logo Kanan"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <LogoSmasaKudus className="w-16 h-16 object-contain" />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <p className="text-[11px] text-slate-500">
                    {formSettings.kopLogoKananUrl
                      ? 'Menggunakan gambar logo kustom'
                      : 'Menggunakan logo default (SMA Negeri 1 Kudus)'}
                  </p>

                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Gambar</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogoKanan}
                        className="hidden"
                      />
                    </label>

                    {formSettings.kopLogoKananUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({ ...formSettings, kopLogoKananUrl: '' })
                        }
                        className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Gunakan Default
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Atau Masukkan URL Gambar Logo Kanan:
                </label>
                <input
                  type="text"
                  value={formSettings.kopLogoKananUrl || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopLogoKananUrl: e.target.value })
                  }
                  placeholder="https://... (URL gambar logo kanan)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* EDIT TEKS KOP SURAT */}
          <div className="pt-2 border-t border-slate-200 space-y-4">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
              Pengaturan Teks & Baris Kop Surat:
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Baris 1: Pemerintah / Instansi Induk
                </label>
                <input
                  type="text"
                  value={formSettings.kopInstansiAtas || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopInstansiAtas: e.target.value })
                  }
                  placeholder="Contoh: PEMERINTAH PROVINSI JAWA TENGAH"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Baris 2: Dinas / Cabang Wilayah
                </label>
                <input
                  type="text"
                  value={formSettings.kopDinas || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopDinas: e.target.value })
                  }
                  placeholder="Contoh: DINAS PENDIDIKAN"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Baris 3: Nama Lengkap Sekolah / Lembaga
                </label>
                <input
                  type="text"
                  value={formSettings.kopNamaSekolah || ''}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      kopNamaSekolah: e.target.value,
                    })
                  }
                  placeholder="Contoh: SEKOLAH MENENGAH ATAS NEGERI 1 KUDUS"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold uppercase text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    Sub-Header Unit Perpustakaan
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={formSettings.kopTampilkanSubUnit}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, kopTampilkanSubUnit: e.target.checked })
                      }
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Tampilkan Sub-Header Unit</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={formSettings.kopSubUnit || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopSubUnit: e.target.value })
                  }
                  placeholder="Contoh: UNIT PERPUSTAKAAN & PUSAT SUMBER BELAJAR"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-blue-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Alamat Jalan & Wilayah
                </label>
                <input
                  type="text"
                  value={formSettings.kopAlamat || ''}
                  onChange={(e) =>
                    setFormSettings({
                      ...formSettings,
                      kopAlamat: e.target.value,
                      alamat: e.target.value,
                    })
                  }
                  placeholder="Contoh: Jalan Pramuka Nomor 41, Kota Kudus, Kabupaten Kudus, Jawa Tengah,"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kode Pos, Telepon & Faksimile
                </label>
                <input
                  type="text"
                  value={formSettings.kopKontak || ''}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, kopKontak: e.target.value })
                  }
                  placeholder="Contoh: Kode Pos 59319 Telepon 0291-431368, Faksimile 0291-431368,"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Laman / Website
                  </label>
                  <input
                    type="text"
                    value={formSettings.kopWebsite || ''}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        kopWebsite: e.target.value,
                        website: e.target.value,
                      })
                    }
                    placeholder="http://sma1kudus.sch.id"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pos-el (Email)
                  </label>
                  <input
                    type="email"
                    value={formSettings.kopEmail || ''}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        kopEmail: e.target.value,
                        email: e.target.value,
                      })
                    }
                    placeholder="sma1kds@yahoo.co.id"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 2. KUSTOMISASI INFORMASI & DESAIN KARTU TANDA ANGGOTA (KTA)       */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-kta' && (
        <div id="pengaturan-kta" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-blue-600" />
                <span>Kustomisasi Informasi & Desain Kartu Tanda Anggota (KTA)</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Admin dapat mengatur teks judul kartu, inisial logo, teks footer, tata tertib pemustaka, serta penandatangan pada KTA digital.
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetKta}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0"
              title="Kembalikan informasi KTA ke format standar SMA 1 Kudus"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset KTA ke Standar</span>
            </button>
          </div>

          {/* LIVE PREVIEW OF KTA */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider">
                <Eye className="w-4 h-4 text-blue-600" />
                <span>Pratinjau Langsung KTA (Sisi Depan & Belakang):</span>
              </span>
              <span className="text-[10px] text-slate-500 italic">
                *Otomatis terupdate saat Anda mengetik atau mengubah tema warna
              </span>
            </div>

            <div className="p-4 sm:p-6 bg-slate-50 border border-slate-300 rounded-2xl overflow-x-auto shadow-inner flex flex-wrap justify-center gap-6">
              <ExactMemberCardPreview
                anggota={sampleMember}
                settings={{
                  ...formSettings,
                  ktaTemplate: 'klasik',
                  ktaUkuranKartu: 'cr80',
                  ktaSusunanCetak: 'perpus_depan_belakang',
                }}
                showBack={true}
              />
            </div>
          </div>

          {/* PILIHAN TEMPLATE RANCANGAN & SUMBER BARCODE KTA */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-xs text-slate-800 uppercase tracking-wider">
                  <LayoutTemplate className="w-4 h-4 text-blue-600" />
                  <span>Pilihan Template / Rancangan Kartu:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {KTA_TEMPLATES.map((tpl) => {
                    const active = (formSettings.ktaTemplate || 'klasik') === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setFormSettings({ ...formSettings, ktaTemplate: tpl.id })}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                        title={tpl.desc}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-xs text-slate-800 uppercase tracking-wider">
                  <BarcodeIcon className="w-4 h-4 text-emerald-600" />
                  <span>Data Barcode Kartu Anggota:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'nisNip', label: 'NIS / NIP (Standar Utama)' },
                    { id: 'nomorAnggota', label: 'Nomor Anggota (AGT)' },
                    { id: 'nisn', label: 'NISN Siswa' },
                  ].map((src) => {
                    const active = (formSettings.ktaSumberBarcode || 'nisNip') === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setFormSettings({ ...formSettings, ktaSumberBarcode: src.id as any })}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {src.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-xs text-slate-800 uppercase tracking-wider">
                <Palette className="w-4 h-4 text-blue-600" />
                <span>Pilihan Warna Tema Kartu Anggota:</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {KTA_COLOR_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFormSettings({ ...formSettings, ktaWarnaTema: t.id })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      (formSettings.ktaWarnaTema || 'blue') === t.id
                        ? 'bg-white shadow-xs border-blue-600 ring-2 ring-blue-500/20 text-slate-900'
                        : 'bg-slate-100 hover:bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${t.color}`} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Opsi Tampilan Elemen Rancangan */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.ktaTampilkanFoto !== false}
                  onChange={(e) => setFormSettings({ ...formSettings, ktaTampilkanFoto: e.target.checked })}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Tampilkan Pasfoto 2×3</span>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.ktaTampilkanNomorAnggota !== false}
                  onChange={(e) => setFormSettings({ ...formSettings, ktaTampilkanNomorAnggota: e.target.checked })}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Tampilkan Baris No. Anggota</span>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.ktaTampilkanMasaBerlaku !== false}
                  onChange={(e) => setFormSettings({ ...formSettings, ktaTampilkanMasaBerlaku: e.target.checked })}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Tampilkan Masa Berlaku</span>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.ktaTampilkanWatermark !== false}
                  onChange={(e) => setFormSettings({ ...formSettings, ktaTampilkanWatermark: e.target.checked })}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Tampilkan Watermark Inisial</span>
              </label>
            </div>
          </div>

          {/* FORM EDIT INFORMASI DEPAN & BELAKANG KTA */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* SISI DEPAN KTA */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
              <h4 className="font-bold text-xs text-blue-900 uppercase tracking-wider border-b border-slate-200 pb-2 flex items-center justify-between">
                <span>Informasi Sisi Depan KTA</span>
                <span className="text-[10px] text-slate-500 lowercase font-normal">(kartu identitas)</span>
              </h4>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Header Nama Sekolah di KTA
                  </label>
                  <input
                    type="text"
                    value={formSettings.ktaHeaderSekolah || ''}
                    onChange={(e) => setFormSettings({ ...formSettings, ktaHeaderSekolah: e.target.value })}
                    placeholder="Contoh: SMA NEGERI 1 KUDUS"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Header Unit Perpustakaan
                  </label>
                  <input
                    type="text"
                    value={formSettings.ktaHeaderPerpus || ''}
                    onChange={(e) => setFormSettings({ ...formSettings, ktaHeaderPerpus: e.target.value })}
                    placeholder="Contoh: PERPUSTAKAAN SEKOLAH"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Semboyan / Tagline KTA
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaTagline || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaTagline: e.target.value })}
                      placeholder="Contoh: Bersinergi • Berinovasi"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Inisial / Watermark Logo
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaInisialLogo || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaInisialLogo: e.target.value })}
                      placeholder="Contoh: SMASA"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Teks Label Barcode Footer
                  </label>
                  <input
                    type="text"
                    value={formSettings.ktaTeksFooter || ''}
                    onChange={(e) => setFormSettings({ ...formSettings, ktaTeksFooter: e.target.value })}
                    placeholder="Contoh: KARTU ANGGOTA PERPUSTAKAAN"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Logo Khusus KTA (Opsional)
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{formSettings.ktaLogoUrl ? 'Ganti Logo KTA' : 'Upload Logo KTA'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadKtaLogo}
                        className="hidden"
                      />
                    </label>
                    {formSettings.ktaLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setFormSettings({ ...formSettings, ktaLogoUrl: '', ktaGunakanLogoWeb: true })}
                        className="text-rose-600 hover:underline text-[11px] font-semibold cursor-pointer"
                      >
                        Hapus Logo Khusus
                      </button>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 mt-2 text-[11px] text-slate-600 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={formSettings.ktaGunakanLogoWeb !== false}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaGunakanLogoWeb: e.target.checked })}
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Gunakan Logo Web Utama otomatis jika logo khusus KTA tidak diupload</span>
                  </label>
                </div>
              </div>
            </div>

            {/* SISI BELAKANG KTA */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
              <h4 className="font-bold text-xs text-blue-900 uppercase tracking-wider border-b border-slate-200 pb-2 flex items-center justify-between">
                <span>Informasi Sisi Belakang KTA</span>
                <span className="text-[10px] text-slate-500 lowercase font-normal">(tata tertib & legalisasi)</span>
              </h4>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Judul Tata Tertib Belakang Kartu
                  </label>
                  <input
                    type="text"
                    value={formSettings.ktaJudulTataTertib || ''}
                    onChange={(e) => setFormSettings({ ...formSettings, ktaJudulTataTertib: e.target.value })}
                    placeholder="Contoh: TATA TERTIB ANGGOTA PERPUSTAKAAN"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Poin Tata Tertib (1 Baris = 1 Poin Nomor):
                  </label>
                  <textarea
                    rows={4}
                    value={Array.isArray(formSettings.ktaTataTertib) ? formSettings.ktaTataTertib.join('\n') : ''}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        ktaTataTertib: e.target.value.split('\n').filter((line) => line.trim().length > 0),
                      })
                    }
                    placeholder="Ketik poin aturan kartu per baris..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-[11px] leading-relaxed resize-none focus:bg-white"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    Tips: Tekan Enter untuk membuat poin nomor tata tertib baru.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kota Titimangsa
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaKotaTitimangsa || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaKotaTitimangsa: e.target.value })}
                      placeholder="Contoh: Kudus"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penandatangan
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaJabatanPenandatangan || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaJabatanPenandatangan: e.target.value })}
                      placeholder="Contoh: Kepala Perpustakaan,"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Penandatangan
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaNamaPenandatangan || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaNamaPenandatangan: e.target.value })}
                      placeholder="Nama lengkap pejabat..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NIP Penandatangan
                    </label>
                    <input
                      type="text"
                      value={formSettings.ktaNipPenandatangan || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, ktaNipPenandatangan: e.target.value })}
                      placeholder="19740815..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 3. KUSTOMISASI LOGO WEB & INFORMASI DISPLAY PUBLIK / PORTAL       */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-publik' && (
        <div id="pengaturan-publik" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-600" />
                <span>Kustomisasi Logo Web & Informasi Display Publik / Portal</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Admin dapat mengganti logo aplikasi utama, running text pengumuman, jam operasional, serta pesan pada layar portal publik.
              </p>
            </div>
          </div>

          {/* EDITOR KONTEN TERINTEGRASI (SINKRONISASI DUA ARAH DRAFT <-> PUBLIK) */}
          <PortalContentEditorPanel
            mode="draft"
            settings={dbState.settings}
            currentUser={dbState.currentUser}
            users={dbState.users}
          />

          {/* UPLOAD LOGO UTAMA WEB */}
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-blue-600" />
                <span>Logo Utama Aplikasi / Web</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Tampil di Portal Publik, Sidebar Navigasi, Halaman Login, dan Layanan Mandiri
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="relative group">
                <div className="w-24 sm:w-28 bg-white border-2 border-slate-300 rounded-2xl flex items-center justify-center p-1.5 shadow-sm overflow-hidden">
                  {formSettings.webLogoUrl ? (
                    <img
                      src={formSettings.webLogoUrl}
                      alt="Logo Web"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <LogoPerpustakaanSmasa size="sm" variant="transparent" />
                  )}
                </div>
                {formSettings.webLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setFormSettings({ ...formSettings, webLogoUrl: '' })}
                    className="absolute -top-2 -right-2 p-1.5 bg-rose-600 text-white rounded-full text-xs shadow-md hover:bg-rose-700 cursor-pointer"
                    title="Hapus logo kustom dan kembalikan ke logo bawaan SMASA"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2 flex-1 text-center sm:text-left">
                <p className="text-xs text-slate-700 font-semibold">
                  {formSettings.webLogoUrl
                    ? 'Logo kustom sekolah saat ini aktif digunakan.'
                    : 'Saat ini menggunakan Logo Resmi Bawaan SMA Negeri 1 Kudus.'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Format gambar yang didukung: PNG transparan, JPG, atau WebP (disarankan resolusi 200×200 pixel atau lebih tinggi, maksimal 5MB).
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{formSettings.webLogoUrl ? 'Ganti File Logo' : 'Upload File Logo Baru'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadWebLogo}
                      className="hidden"
                    />
                  </label>

                  {formSettings.webLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setFormSettings({ ...formSettings, webLogoUrl: '' })}
                      className="px-3 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      Kembalikan ke Logo Default
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* PENGUMUMAN RUNNING TEXT */}
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-amber-600" />
                <span>Pengumuman Teks Berjalan (*Running Text*) di Portal Publik</span>
              </span>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formSettings.publikTampilkanRunningText !== false}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, publikTampilkanRunningText: e.target.checked })
                  }
                  className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                />
                <span>Aktifkan Running Text</span>
              </label>
            </div>

            <textarea
              rows={2}
              value={formSettings.publikPengumumanRunning || ''}
              onChange={(e) =>
                setFormSettings({ ...formSettings, publikPengumumanRunning: e.target.value })
              }
              placeholder="Contoh: Selamat Datang di Perpustakaan SMASA Kudus • Pengembalian buku paket paling lambat akhir semester..."
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:outline-blue-500 shadow-2xs resize-none"
            />
            <span className="text-[10px] text-slate-400 block">
              Teks ini akan berjalan di bilah atas paling mencolok pada layar Portal Publik bagi seluruh siswa dan pengunjung.
            </span>
          </div>

          {/* PENGATURAN TAYANG / SEMBUNYI MENU NAVIGASI & KARTU LAYANAN BERANDA */}
          <PortalVisibilityConfigCard
            formSettings={formSettings}
            onUpdate={(patch) => setFormSettings((prev) => ({ ...prev, ...patch }))}
          />

          {/* INFORMASI HERO & DISPLAY UTAMA */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="font-bold text-xs text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Pengaturan Teks Banner Hero Beranda</span>
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setFormSettings((prev) => ({
                      ...prev,
                      publikHeroBadge: '',
                      publikTampilkanHeroBadge: true,
                      publikHeroJudul: 'Literasi Unggul',
                      publikHeroSubjudul: 'untuk Masa Depan Cerah',
                      publikHeroDeskripsi:
                        'Temukan ribuan koleksi buku pelajaran, ensiklopedia referensi, karya sastra, serta layanan mandiri peminjaman dan perpanjangan bagi seluruh warga sekolah.',
                      publikHeroCaption: 'Langkah Kecil, Wawasan Luas',
                      publikHeroCtaUtamaLabel: 'Jelajahi Katalog OPAC',
                      publikHeroCtaKeduaLabel: 'Ruang Baca Virtual',
                      publikHeroBgUrl: '',
                      publikHeroBgPosition: 'kanan',
                      publikHeroOverlay: 'sedang',
                      publikHeroShowSearch: true,
                    }))
                  }
                  className="text-[11px] font-bold text-slate-500 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                  title="Kembalikan seluruh teks & gaya Hero ke standar"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default</span>
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-semibold text-slate-700">
                      Teks Lencana Sambutan Atas (Opsional)
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formSettings.publikTampilkanHeroBadge !== false}
                        onChange={(e) =>
                          setFormSettings({ ...formSettings, publikTampilkanHeroBadge: e.target.checked })
                        }
                        className="w-3.5 h-3.5 accent-blue-600 rounded"
                      />
                      <span>
                        {formSettings.publikTampilkanHeroBadge !== false ? 'Tampilkan' : 'Disembunyikan'}
                      </span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={formSettings.publikHeroBadge || ''}
                    disabled={formSettings.publikTampilkanHeroBadge === false}
                    onChange={(e) => setFormSettings({ ...formSettings, publikHeroBadge: e.target.value })}
                    placeholder={`Otomatis: Selamat Datang di ${formSettings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}`}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Judul Utama Hero (Baris 1)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikHeroJudul || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikHeroJudul: e.target.value })}
                      placeholder="Contoh: Literasi Unggul"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Judul Sorotan Biru Muda (Baris 2)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikHeroSubjudul ?? ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikHeroSubjudul: e.target.value })}
                      placeholder="Contoh: untuk Masa Depan Cerah"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-blue-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deskripsi Ringkas Banner Hero
                  </label>
                  <textarea
                    rows={3}
                    value={formSettings.publikHeroDeskripsi || ''}
                    onChange={(e) => setFormSettings({ ...formSettings, publikHeroDeskripsi: e.target.value })}
                    placeholder="Deskripsi sambutan singkat di bawah judul hero..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Label Tombol Utama (Biru)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikHeroCtaUtamaLabel ?? ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikHeroCtaUtamaLabel: e.target.value })}
                      placeholder="Jelajahi Katalog OPAC"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Label Tombol Kedua (Transparan)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikHeroCtaKeduaLabel ?? ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikHeroCtaKeduaLabel: e.target.value })}
                      placeholder="Ruang Baca Virtual"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kutipan Kanan Bawah Hero (Pisahkan koma)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikHeroCaption ?? ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikHeroCaption: e.target.value })}
                      placeholder="Langkah Kecil, Wawasan Luas (kosongkan untuk sembunyi)"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs italic"
                    />
                  </div>
                  <label className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSettings.publikHeroShowSearch !== false}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, publikHeroShowSearch: e.target.checked })
                      }
                      className="rounded text-blue-600 cursor-pointer"
                    />
                    <span>Tampilkan Bar Pencarian Cepat</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jam Layanan (Buka)
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikJamLayanan || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikJamLayanan: e.target.value })}
                      placeholder="Senin - Jumat (07.00 - 16.00 WIB)"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Keterangan Libur
                    </label>
                    <input
                      type="text"
                      value={formSettings.publikJamLayananDetail || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikJamLayananDetail: e.target.value })}
                      placeholder="Sabtu & Minggu: Tutup"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              {/* PENGATURAN FOTO LATAR BELAKANG & OVERLAY HERO */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h4 className="font-bold text-xs text-blue-900 uppercase tracking-wider border-b border-slate-200 pb-2 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-blue-600" />
                  <span>Foto Latar &amp; Gaya Visual Banner Hero</span>
                </h4>

                <div className="flex flex-wrap gap-2">
                  {[
                    { value: '', label: 'Foto Siswa SMASA (Default)' },
                    { value: 'preset:gedung', label: 'Foto Gedung Perpus' },
                    { value: 'none', label: 'Polos Biru Royal' },
                  ].map((preset) => {
                    const isActive = (formSettings.publikHeroBgUrl || '') === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setFormSettings({ ...formSettings, publikHeroBgUrl: preset.value });
                          setHeroUploadNotice(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                          isActive
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Foto Banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadHeroBgImage}
                      className="hidden"
                    />
                  </label>

                  <input
                    type="text"
                    value={
                      formSettings.publikHeroBgUrl &&
                      !formSettings.publikHeroBgUrl.startsWith('data:') &&
                      formSettings.publikHeroBgUrl !== 'none' &&
                      formSettings.publikHeroBgUrl !== 'preset:gedung'
                        ? formSettings.publikHeroBgUrl
                        : ''
                    }
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, publikHeroBgUrl: e.target.value })
                    }
                    placeholder="Atau tempel URL foto / link Google Drive..."
                    className="flex-1 min-w-[180px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                </div>

                {heroUploadNotice && (
                  <p className="text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-1.5">
                    {heroUploadNotice}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Fokus Posisi Foto
                    </label>
                    <select
                      value={formSettings.publikHeroBgPosition || 'kanan'}
                      onChange={(e) =>
                        setFormSettings({
                          ...formSettings,
                          publikHeroBgPosition: e.target.value as 'kanan' | 'tengah' | 'atas',
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                    >
                      <option value="kanan">Fokus Kanan (Standar Split)</option>
                      <option value="tengah">Tengah Penuh</option>
                      <option value="atas">Fokus Bagian Atas</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tingkat Overlay Biru
                    </label>
                    <select
                      value={formSettings.publikHeroOverlay || 'sedang'}
                      onChange={(e) =>
                        setFormSettings({
                          ...formSettings,
                          publikHeroOverlay: e.target.value as 'terang' | 'sedang' | 'gelap',
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                    >
                      <option value="terang">Terang (Foto Lebih Menonjol)</option>
                      <option value="sedang">Sedang (Seimbang - Default)</option>
                      <option value="gelap">Gelap (Teks Kontras Tinggi)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* PESAN SAMBUTAN, KONTAK TELEPON, MEDSOS & INFORMASI */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
                <h4 className="font-bold text-xs text-blue-900 uppercase tracking-wider border-b border-slate-200 pb-2 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                  <span>Sambutan, Telepon, Media Sosial &amp; Informasi Publik</span>
                </h4>

                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pesan Sambutan Kepala Perpustakaan
                    </label>
                    <textarea
                      rows={2}
                      value={formSettings.publikSambutan || ''}
                      onChange={(e) => setFormSettings({ ...formSettings, publikSambutan: e.target.value })}
                      placeholder="Pesan sambutan bagi pemustaka di tab Informasi Layanan..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs resize-none"
                    />
                  </div>

                  {/* Telepon & Media Sosial Resmi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="telepon" className="w-3.5 h-3.5" />
                        <span>Nomor Telepon</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikTelepon ?? formSettings.telepon ?? ''}
                        onChange={(e) =>
                          setFormSettings({
                            ...formSettings,
                            publikTelepon: e.target.value,
                            telepon: e.target.value,
                          })
                        }
                        placeholder="(0291) 431368"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="whatsapp" className="w-3.5 h-3.5" />
                        <span>WhatsApp Layanan</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikWhatsappHelpdesk || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikWhatsappHelpdesk: e.target.value })}
                        placeholder="0895712539010"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="instagram" className="w-3.5 h-3.5" />
                        <span>Instagram</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikInstagram || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikInstagram: e.target.value })}
                        placeholder="@perpus_smasakudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="facebook" className="w-3.5 h-3.5" />
                        <span>Facebook</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikFacebook || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikFacebook: e.target.value })}
                        placeholder="Perpustakaan SMAN 1 Kudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="youtube" className="w-3.5 h-3.5" />
                        <span>YouTube</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikYoutube || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikYoutube: e.target.value })}
                        placeholder="@smasakudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="tiktok" className="w-3.5 h-3.5" />
                        <span>TikTok</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikTiktok || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikTiktok: e.target.value })}
                        placeholder="@perpus_smasakudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="twitter" className="w-3.5 h-3.5" />
                        <span>X (Twitter)</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikTwitter || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikTwitter: e.target.value })}
                        placeholder="@smasakudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="telegram" className="w-3.5 h-3.5" />
                        <span>Telegram</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.publikTelegram || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, publikTelegram: e.target.value })}
                        placeholder="@perpus_smasakudus"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="email" className="w-3.5 h-3.5" />
                        <span>Email Perpustakaan</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.email || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, email: e.target.value })}
                        placeholder="perpus@sman1kudus.sch.id"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <SocialBrandLogo platform="website" className="w-3.5 h-3.5" />
                        <span>Website</span>
                      </label>
                      <input
                        type="text"
                        value={formSettings.website || ''}
                        onChange={(e) => setFormSettings({ ...formSettings, website: e.target.value })}
                        placeholder="https://sman1kudus.sch.id"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                  </div>

                  {/* Akun Media Sosial Tambahan */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-slate-700">
                        Akun Media Sosial / Kontak Tambahan
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            publikMedsosList: [
                              ...(formSettings.publikMedsosList || []),
                              { id: `medsos-${Date.now()}`, platform: 'threads', label: '', url: '' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tambah Medsos</span>
                      </button>
                    </div>
                    {(formSettings.publikMedsosList || []).map((item, idx) => (
                      <div key={item.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-slate-200">
                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <SocialBrandLogo platform={item.platform} className="w-4 h-4 shrink-0" />
                          <select
                            value={item.platform}
                            onChange={(e) => {
                              const next = [...(formSettings.publikMedsosList || [])];
                              next[idx] = { ...item, platform: e.target.value as SocialMediaPlatform };
                              setFormSettings({ ...formSettings, publikMedsosList: next });
                            }}
                            className="w-full px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-semibold"
                          >
                            {SOCIAL_PLATFORM_LIST.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) => {
                            const next = [...(formSettings.publikMedsosList || [])];
                            next[idx] = { ...item, label: e.target.value };
                            setFormSettings({ ...formSettings, publikMedsosList: next });
                          }}
                          placeholder="Username / Nomor"
                          className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                        />
                        <input
                          type="text"
                          value={item.url || ''}
                          onChange={(e) => {
                            const next = [...(formSettings.publikMedsosList || [])];
                            next[idx] = { ...item, url: e.target.value };
                            setFormSettings({ ...formSettings, publikMedsosList: next });
                          }}
                          placeholder="Tautan URL (opsional)"
                          className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFormSettings({
                              ...formSettings,
                              publikMedsosList: (formSettings.publikMedsosList || []).filter((_, i) => i !== idx),
                            })
                          }
                          className="sm:col-span-1 p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                          title="Hapus akun ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Tata Tertib Dinamis (Tambah / Kurangi) */}
                  {(() => {
                    const currentRules = resolveTataTertibItems(formSettings);
                    const updateRules = (nextRules: typeof currentRules) => {
                      setFormSettings({
                        ...formSettings,
                        publikTataTertibItems: nextRules,
                        publikTataTertib: nextRules.map((r) => r.isi),
                      });
                    };
                    return (
                      <div className="space-y-2 pt-2 border-t border-slate-200">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[11px] text-slate-700">
                            Tata Tertib &amp; Peraturan ({currentRules.length} Poin)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateRules([
                                ...currentRules,
                                {
                                  id: `rule-${Date.now()}`,
                                  judul: `Ketentuan Layanan ${currentRules.length + 1}`,
                                  isi: '',
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah Poin</span>
                          </button>
                        </div>
                        <div className="space-y-2">
                          {currentRules.map((rule, idx) => (
                            <div key={rule.id || idx} className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-extrabold text-slate-500 shrink-0">{idx + 1}.</span>
                                <input
                                  type="text"
                                  value={rule.judul}
                                  onChange={(e) => {
                                    const next = [...currentRules];
                                    next[idx] = { ...rule, judul: e.target.value };
                                    updateRules(next);
                                  }}
                                  placeholder="Judul poin tata tertib..."
                                  className="flex-1 px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-bold"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateRules(currentRules.filter((_, i) => i !== idx))}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                                  title="Hapus poin ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <textarea
                                rows={2}
                                value={rule.isi}
                                onChange={(e) => {
                                  const next = [...currentRules];
                                  next[idx] = { ...rule, isi: e.target.value };
                                  updateRules(next);
                                }}
                                placeholder="Isi aturan perpustakaan..."
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] resize-none"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Informasi Tambahan Dinamis (Tambah / Kurangi) */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-slate-700">
                        Informasi Tambahan ({(formSettings.publikInformasiTambahan || []).length} Kartu)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            publikInformasiTambahan: [
                              ...(formSettings.publikInformasiTambahan || []),
                              { id: `info-${Date.now()}`, judul: '', isi: '' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tambah Informasi</span>
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(formSettings.publikInformasiTambahan || []).map((info, idx) => (
                        <div key={info.id || idx} className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={info.judul}
                              onChange={(e) => {
                                const next = [...(formSettings.publikInformasiTambahan || [])];
                                next[idx] = { ...info, judul: e.target.value };
                                setFormSettings({ ...formSettings, publikInformasiTambahan: next });
                              }}
                              placeholder="Judul informasi (misal: Layanan Bebas Pustaka, Alur KTA...)"
                              className="flex-1 px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setFormSettings({
                                  ...formSettings,
                                  publikInformasiTambahan: (formSettings.publikInformasiTambahan || []).filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                              title="Hapus informasi ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={info.isi}
                            onChange={(e) => {
                              const next = [...(formSettings.publikInformasiTambahan || [])];
                              next[idx] = { ...info, isi: e.target.value };
                              setFormSettings({ ...formSettings, publikInformasiTambahan: next });
                            }}
                            placeholder="Uraian informasi yang ditampilkan ke pemustaka..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] resize-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* LIVE PREVIEW DISPLAY PUBLIK & BANNER HERO */}
          <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-3 text-white">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5 uppercase tracking-wider">
                <Eye className="w-4 h-4 text-amber-400" />
                <span>Pratinjau Langsung Banner Hero Portal Publik:</span>
              </span>
              <span className="text-[10px] text-slate-400">
                *Klik tombol &quot;Simpan Perubahan&quot; untuk menerapkan ke Portal Publik &amp; sinkronisasi Cloud
              </span>
            </div>

            {/* Running Text Preview */}
            {formSettings.publikTampilkanRunningText !== false && formSettings.publikPengumumanRunning && (
              <div className="bg-gradient-to-r from-blue-900 to-indigo-950 p-2 rounded-xl border border-blue-800 flex items-center gap-2 overflow-hidden text-xs">
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase shrink-0">
                  PENGUMUMAN
                </span>
                <span className="text-blue-100 font-medium truncate">
                  {formSettings.publikPengumumanRunning}
                </span>
              </div>
            )}

            {/* Split Royal-Blue Hero Live Preview (100% Sinkron dengan Portal Publik) */}
            {(() => {
              const previewBgRaw = (formSettings.publikHeroBgUrl || '').trim();
              const previewBgSrc =
                previewBgRaw === 'none'
                  ? ''
                  : previewBgRaw === 'preset:gedung'
                  ? heroPerpusSmasaImg
                  : previewBgRaw || heroStudentsSmasaImg;
              const previewPosClass =
                formSettings.publikHeroBgPosition === 'tengah'
                  ? 'object-center'
                  : formSettings.publikHeroBgPosition === 'atas'
                  ? 'object-top'
                  : 'object-[82%_18%]';
              const previewOverlayClass =
                formSettings.publikHeroOverlay === 'terang'
                  ? 'bg-gradient-to-r from-[#072463]/95 via-[#0D3E99]/68 to-transparent'
                  : formSettings.publikHeroOverlay === 'gelap'
                  ? 'bg-gradient-to-r from-[#072463] via-[#0A307B]/94 to-[#0D3E99]/45'
                  : 'bg-gradient-to-r from-[#072463] via-[#0D3E99]/86 to-transparent';
              return (
                <div className="relative rounded-2xl overflow-hidden bg-[#092C74] border border-blue-800/60 p-5 sm:p-6 min-h-[210px]">
                  {previewBgSrc && (
                    <img
                      src={previewBgSrc}
                      alt="Pratinjau Background Hero"
                      className={`absolute inset-0 w-full h-full object-cover ${previewPosClass}`}
                    />
                  )}
                  <div className={`absolute inset-0 ${previewOverlayClass}`} />
                  <div className="relative z-10 max-w-md space-y-2.5 text-left">
                    {formSettings.publikTampilkanHeroBadge !== false && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[10px] font-semibold text-blue-50">
                        <span>
                          {(formSettings.publikHeroBadge || '').trim() ||
                            `Selamat Datang di ${formSettings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}`}
                        </span>
                      </div>
                    )}
                    <h4 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-tight">
                      {(formSettings.publikHeroJudul || '').trim() || 'Literasi Unggul'}
                      {(formSettings.publikHeroSubjudul ?? '').trim() && (
                        <>
                          <br />
                          <span className="text-[#93C5FD]">{formSettings.publikHeroSubjudul}</span>
                        </>
                      )}
                    </h4>
                    <p className="text-[11px] text-blue-100/90 leading-relaxed line-clamp-2">
                      {formSettings.publikHeroDeskripsi ||
                        'Temukan ribuan koleksi buku pelajaran dan layanan mandiri peminjaman.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="px-3.5 py-1.5 rounded-full bg-[#2563EB] text-white text-[11px] font-bold">
                        {(formSettings.publikHeroCtaUtamaLabel || '').trim() || 'Jelajahi Katalog OPAC'} →
                      </span>
                      <span className="px-3.5 py-1.5 rounded-full bg-white/15 border border-white/30 text-white text-[11px] font-bold">
                        {(formSettings.publikHeroCtaKeduaLabel || '').trim() || 'Ruang Baca Virtual'}
                      </span>
                    </div>
                    {formSettings.publikHeroShowSearch !== false && (
                      <div className="bg-white/95 rounded-xl px-3 py-1.5 text-[10px] text-slate-400 flex items-center justify-between max-w-xs">
                        <span>OPAC · E-Book · Cek Pinjam — Cari buku...</span>
                        <span className="px-2 py-0.5 rounded-lg bg-[#0B3584] text-white font-bold">Cari</span>
                      </div>
                    )}
                  </div>
                  {(formSettings.publikHeroCaption || '').trim() && (
                    <div className="hidden sm:block absolute right-5 bottom-4 z-10 text-right text-white/95 italic font-bold text-xs drop-shadow">
                      {formSettings.publikHeroCaption}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

            {/* PENGATURAN MENU RUANG BACA VIRTUAL (SIBI KEMENDIKDASMEN) DI DISPLAY PUBLIK */}
            <div className="p-5 bg-teal-50/60 border border-teal-200 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-teal-200/80">
                <div>
                  <span className="px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-black uppercase">
                    Menu Ruang Baca Virtual
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 mt-1">
                    Pengaturan Menu Ruang Baca Virtual
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Atur status menu, kewajiban login pemustaka, judul banner, jenjang default SIBI, serta izin tombol Baca &amp; Unduh PDF saat cover diklik.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-teal-300 rounded-xl text-xs font-bold text-teal-900 cursor-pointer shadow-2xs">
                    <input
                      type="checkbox"
                      checked={formSettings.ruangBacaAktif !== false}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, ruangBacaAktif: e.target.checked })
                      }
                      className="rounded text-teal-600 cursor-pointer"
                    />
                    <span>Tampilkan Menu Ruang Baca</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 border border-amber-300 rounded-xl text-xs font-bold text-amber-950 cursor-pointer shadow-2xs">
                    <input
                      type="checkbox"
                      checked={formSettings.ruangBacaWajibLogin !== false}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, ruangBacaWajibLogin: e.target.checked })
                      }
                      className="rounded text-amber-600 cursor-pointer"
                    />
                    <span>Wajib Login untuk Akses</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Judul Header Ruang Baca Virtual
                  </label>
                  <input
                    type="text"
                    value={
                      formSettings.ruangBacaJudul ??
                      'Ruang Baca Virtual (E-Book SIBI Kemendikdasmen)'
                    }
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, ruangBacaJudul: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kategori Katalog Default Saat Dibuka
                  </label>
                  <select
                    value={formSettings.ruangBacaJenjangDefault || 'ALL'}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        ruangBacaJenjangDefault: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                  >
                    <option value="ALL">Semua Koleksi (Seluruh Sumber E-Book &amp; Koleksi Digital)</option>
                    <option value="DBUKU_ISPARMO">Koleksi D-BUKUSEKOLAH Isparmo (1.054 Buku PDF Kemendikdasmen)</option>
                    <option value="SEJARAH_INDONESIA">Koleksi Sejarah Indonesia (Dinamika Kebangsaan Jilid I–V &amp; SNI Jilid I–VI)</option>
                    <option value="EBOOK_SUNNAH">Koleksi E-Book Sunnah &amp; Keislaman</option>
                    <option value="SMA_SMK">SIBI SMA / MA / SMK (Kelas X, XI, XII)</option>
                    <option value="SMADA">Koleksi E-Book SMAN 2 PPU (255 Buku Mapel &amp; Novel)</option>
                    <option value="UIMEDAN">Koleksi E-Book Fiksi &amp; Literasi UI Medan (104 Buku)</option>
                    <option value="ROWLAND">Koleksi E-Book Rowland Pasaribu (572 Buku)</option>
                    <option value="NONTEKS">SIBI Buku Nonteks &amp; Literasi Umum</option>
                    <option value="SMP">SIBI SMP / MTs</option>
                    <option value="SD">SIBI SD / MI</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deskripsi / Subjudul Ruang Baca Virtual
                  </label>
                  <textarea
                    rows={2}
                    value={
                      formSettings.ruangBacaSubjudul ??
                      'Koleksi buku elektronik resmi dari Sistem Informasi Perbukuan Indonesia (SIBI) — Pusat Perbukuan Kemendikdasmen. Klik pada cover buku untuk memunculkan pilihan Baca E-Book secara langsung atau Unduh PDF gratis.'
                    }
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, ruangBacaSubjudul: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs resize-none"
                  />
                </div>

                <div className="md:col-span-2 flex flex-wrap items-center gap-4 pt-1">
                  <span className="font-bold text-slate-700">
                    Pilihan Saat Cover Buku Diklik:
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSettings.ruangBacaIzinkanBaca !== false}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, ruangBacaIzinkanBaca: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span>Aktifkan Pilihan Baca Buku (E-Reader)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSettings.ruangBacaIzinkanUnduh !== false}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, ruangBacaIzinkanUnduh: e.target.checked })
                      }
                      className="rounded text-emerald-600"
                    />
                    <span>Aktifkan Pilihan Unduh PDF</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSettings.ruangBacaTampilkanLinkSibi !== false}
                      onChange={(e) =>
                        setFormSettings({
                          ...formSettings,
                          ruangBacaTampilkanLinkSibi: e.target.checked,
                        })
                      }
                      className="rounded text-teal-600"
                    />
                    <span>Tampilkan Tautan Portal Resmi SIBI</span>
                  </label>
                </div>
              </div>
            </div>

            {/* PENGATURAN MODE TAMPIL BUKU TAMU PUBLIK (BAWAAN WEB VS SEMATAN EKSTERNAL) */}
            <BukuTamuModeConfigCard
              settings={formSettings}
              onChange={(patch) => setFormSettings((prev) => ({ ...prev, ...patch }))}
            />
          </div>
        )}

        {/* ================================================================= */}
        {/* 4. PENGATURAN PEJABAT PENANDATANGAN, TTD & STEMPEL DIGITAL        */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-pejabat' && (
        <div id="pengaturan-pejabat" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
          <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <span>Pengaturan Tanda Tangan (TTD) &amp; Stempel Pejabat &amp; Petugas Perpustakaan</span>
              </h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Kelola identitas, unggah gambar <strong>Tanda Tangan (TTD)</strong> dan <strong>Stempel Digital</strong> untuk <strong>Kepala Sekolah</strong>, <strong>Kepala Perpustakaan</strong>, serta <strong>3 Petugas Perpustakaan</strong>. Centang pejabat/petugas yang ingin dimasukkan ke dalam Surat Bebas Pustaka &amp; Laporan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.suratTampilkanTtdDigital !== false}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, suratTampilkanTtdDigital: e.target.checked })
                  }
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Sertakan Gambar TTD di Surat</span>
              </label>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSettings.suratTampilkanStempelDigital !== false}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, suratTampilkanStempelDigital: e.target.checked })
                  }
                  className="rounded text-indigo-600 cursor-pointer"
                />
                <span>Sertakan Stempel di Surat</span>
              </label>
            </div>
          </div>

          {/* BARIS 1: KEPALA SEKOLAH & KEPALA PERPUSTAKAAN */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* KARTU 1: KEPALA SEKOLAH */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black uppercase">
                    Pejabat Utama 1
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 mt-1">Kepala Sekolah</h4>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 cursor-pointer shadow-2xs">
                  <input
                    type="checkbox"
                    checked={Boolean(formSettings.kepsekAktifDiSurat)}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kepsekAktifDiSurat: e.target.checked })
                    }
                    className="rounded text-blue-600 cursor-pointer"
                  />
                  <span>Masukkan dalam Surat</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Label Jabatan</label>
                  <input
                    type="text"
                    value={formSettings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus'}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, jabatanKepalaSekolah: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
                  <input
                    type="text"
                    value={formSettings.kepalaSekolah}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kepalaSekolah: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
                  <input
                    type="text"
                    value={formSettings.nipKepalaSekolah}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, nipKepalaSekolah: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {/* Upload, Ukuran & Posisi TTD & Stempel Kepala Sekolah */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                {/* TTD Kepsek */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">Tanda Tangan (TTD)</span>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formSettings.kepsekTampilkanTtd !== false}
                        onChange={(e) =>
                          setFormSettings({ ...formSettings, kepsekTampilkanTtd: e.target.checked })
                        }
                        className="rounded text-blue-600"
                      />
                      <span>Tampilkan</span>
                    </label>
                  </div>
                  <div className="h-20 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                    {formSettings.ttdKepalaSekolahUrl ? (
                      <img
                        src={formSettings.ttdKepalaSekolahUrl}
                        alt="TTD Kepala Sekolah"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">Belum ada gambar TTD</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Insert TTD</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () =>
                            setFormSettings((prev) => ({
                              ...prev,
                              ttdKepalaSekolahUrl: reader.result as string,
                              kepsekTampilkanTtd: true,
                            }));
                          reader.readAsDataURL(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {formSettings.ttdKepalaSekolahUrl && (
                      <button
                        type="button"
                        onClick={() => setFormSettings({ ...formSettings, ttdKepalaSekolahUrl: '' })}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                        title="Hapus TTD"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Pengaturan Ukuran & Posisi TTD Kepsek */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Ukuran &amp; Posisi TTD</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            kepsekTtdUkuran: 64,
                            kepsekTtdOffsetX: 0,
                            kepsekTtdOffsetY: 0,
                          })
                        }
                        className="text-[9px] text-blue-600 hover:underline font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600">
                        <span>Ukuran (Tinggi):</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formSettings.kepsekTtdUkuran ?? 64} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={130}
                        value={formSettings.kepsekTtdUkuran ?? 64}
                        onChange={(e) =>
                          setFormSettings({ ...formSettings, kepsekTtdUkuran: Number(e.target.value) })
                        }
                        className="w-full h-1.5 accent-blue-600 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Kiri/Kanan (X):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepsekTtdOffsetX ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-80}
                          max={80}
                          value={formSettings.kepsekTtdOffsetX ?? 0}
                          onChange={(e) =>
                            setFormSettings({ ...formSettings, kepsekTtdOffsetX: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-blue-600 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Atas/Bawah (Y):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepsekTtdOffsetY ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={formSettings.kepsekTtdOffsetY ?? 0}
                          onChange={(e) =>
                            setFormSettings({ ...formSettings, kepsekTtdOffsetY: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-blue-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stempel Kepsek */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">Stempel Sekolah</span>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formSettings.kepsekTampilkanStempel !== false}
                        onChange={(e) =>
                          setFormSettings({ ...formSettings, kepsekTampilkanStempel: e.target.checked })
                        }
                        className="rounded text-indigo-600"
                      />
                      <span>Tampilkan</span>
                    </label>
                  </div>
                  <div className="h-20 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                    {formSettings.stempelKepalaSekolahUrl ? (
                      <img
                        src={formSettings.stempelKepalaSekolahUrl}
                        alt="Stempel Sekolah"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">Belum ada gambar Stempel</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Insert Stempel</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () =>
                            setFormSettings((prev) => ({
                              ...prev,
                              stempelKepalaSekolahUrl: reader.result as string,
                              kepsekTampilkanStempel: true,
                            }));
                          reader.readAsDataURL(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {formSettings.stempelKepalaSekolahUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({ ...formSettings, stempelKepalaSekolahUrl: '' })
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                        title="Hapus Stempel"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Pengaturan Ukuran & Posisi Stempel Kepsek */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Ukuran &amp; Posisi Stempel</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            kepsekStempelUkuran: 72,
                            kepsekStempelOffsetX: -28,
                            kepsekStempelOffsetY: 0,
                          })
                        }
                        className="text-[9px] text-indigo-600 hover:underline font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600">
                        <span>Ukuran (Diameter):</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formSettings.kepsekStempelUkuran ?? 72} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={24}
                        max={360}
                        value={formSettings.kepsekStempelUkuran ?? 72}
                        onChange={(e) =>
                          setFormSettings({ ...formSettings, kepsekStempelUkuran: Number(e.target.value) })
                        }
                        className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Kiri/Kanan (X):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepsekStempelOffsetX ?? -28}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={formSettings.kepsekStempelOffsetX ?? -28}
                          onChange={(e) =>
                            setFormSettings({ ...formSettings, kepsekStempelOffsetX: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Atas/Bawah (Y):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepsekStempelOffsetY ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-120}
                          max={120}
                          value={formSettings.kepsekStempelOffsetY ?? 0}
                          onChange={(e) =>
                            setFormSettings({ ...formSettings, kepsekStempelOffsetY: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pratinjau Langsung Posisi & Ukuran TTD + Stempel Kepala Sekolah */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center overflow-hidden">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Simulasi Posisi &amp; Ukuran TTD + Stempel di Surat
                </div>
                <p className="text-[11px] font-bold text-slate-800 relative z-30">
                  {formSettings.jabatanKepalaSekolah || 'Kepala SMA Negeri 1 Kudus'},
                </p>
                <div className="relative min-h-28 w-64 mx-auto my-2 flex items-center justify-center select-none">
                  {formSettings.kepsekTampilkanStempel !== false && formSettings.stempelKepalaSekolahUrl && (
                    <img
                      src={formSettings.stempelKepalaSekolahUrl}
                      alt="Preview Stempel Kepsek"
                      style={{
                        height: `${formSettings.kepsekStempelUkuran ?? 72}px`,
                        width: `${formSettings.kepsekStempelUkuran ?? 72}px`,
                        transform: `translate(${formSettings.kepsekStempelOffsetX ?? -28}px, ${formSettings.kepsekStempelOffsetY ?? 0}px)`,
                      }}
                      className="absolute object-contain opacity-85 z-10 pointer-events-none"
                    />
                  )}
                  {formSettings.kepsekTampilkanTtd !== false && formSettings.ttdKepalaSekolahUrl && (
                    <img
                      src={formSettings.ttdKepalaSekolahUrl}
                      alt="Preview TTD Kepsek"
                      style={{
                        height: `${formSettings.kepsekTtdUkuran ?? 64}px`,
                        transform: `translate(${formSettings.kepsekTtdOffsetX ?? 0}px, ${formSettings.kepsekTtdOffsetY ?? 0}px)`,
                      }}
                      className="absolute object-contain z-20 pointer-events-none"
                    />
                  )}
                </div>
                <p className="text-[11px] font-bold underline text-slate-900">{formSettings.kepalaSekolah}</p>
                <p className="text-[10px] text-slate-600">NIP. {formSettings.nipKepalaSekolah}</p>
              </div>
            </div>

            {/* KARTU 2: KEPALA PERPUSTAKAAN */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black uppercase">
                    Pejabat Utama 2
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 mt-1">Kepala Perpustakaan</h4>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 cursor-pointer shadow-2xs">
                  <input
                    type="checkbox"
                    checked={formSettings.kepalaPerpusAktifDiSurat !== false}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kepalaPerpusAktifDiSurat: e.target.checked })
                    }
                    className="rounded text-blue-600 cursor-pointer"
                  />
                  <span>Masukkan dalam Surat</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Label Jabatan</label>
                  <input
                    type="text"
                    value={formSettings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan'}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, jabatanKepalaPerpustakaan: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Kepala Perpustakaan</label>
                  <input
                    type="text"
                    value={formSettings.kepalaPerpustakaan}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, kepalaPerpustakaan: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP Kepala Perpustakaan</label>
                  <input
                    type="text"
                    value={formSettings.nipKepalaPerpustakaan}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, nipKepalaPerpustakaan: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {/* Upload, Ukuran & Posisi TTD & Stempel Kepala Perpustakaan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                {/* TTD Kepala Perpus */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">Tanda Tangan (TTD)</span>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formSettings.kepalaPerpusTampilkanTtd !== false}
                        onChange={(e) =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusTampilkanTtd: e.target.checked,
                          })
                        }
                        className="rounded text-blue-600"
                      />
                      <span>Tampilkan</span>
                    </label>
                  </div>
                  <div className="h-20 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                    {formSettings.ttdKepalaPerpustakaanUrl ? (
                      <img
                        src={formSettings.ttdKepalaPerpustakaanUrl}
                        alt="TTD Kepala Perpus"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">Belum ada gambar TTD</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Insert TTD</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () =>
                            setFormSettings((prev) => ({
                              ...prev,
                              ttdKepalaPerpustakaanUrl: reader.result as string,
                              kepalaPerpusTampilkanTtd: true,
                            }));
                          reader.readAsDataURL(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {formSettings.ttdKepalaPerpustakaanUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({ ...formSettings, ttdKepalaPerpustakaanUrl: '' })
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                        title="Hapus TTD"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Pengaturan Ukuran & Posisi TTD Kepala Perpus */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Ukuran &amp; Posisi TTD</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusTtdUkuran: 64,
                            kepalaPerpusTtdOffsetX: 0,
                            kepalaPerpusTtdOffsetY: 0,
                          })
                        }
                        className="text-[9px] text-blue-600 hover:underline font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600">
                        <span>Ukuran (Tinggi):</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formSettings.kepalaPerpusTtdUkuran ?? 64} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={130}
                        value={formSettings.kepalaPerpusTtdUkuran ?? 64}
                        onChange={(e) =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusTtdUkuran: Number(e.target.value),
                          })
                        }
                        className="w-full h-1.5 accent-blue-600 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Kiri/Kanan (X):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepalaPerpusTtdOffsetX ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-80}
                          max={80}
                          value={formSettings.kepalaPerpusTtdOffsetX ?? 0}
                          onChange={(e) =>
                            setFormSettings({
                              ...formSettings,
                              kepalaPerpusTtdOffsetX: Number(e.target.value),
                            })
                          }
                          className="w-full h-1.5 accent-blue-600 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Atas/Bawah (Y):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepalaPerpusTtdOffsetY ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={formSettings.kepalaPerpusTtdOffsetY ?? 0}
                          onChange={(e) =>
                            setFormSettings({
                              ...formSettings,
                              kepalaPerpusTtdOffsetY: Number(e.target.value),
                            })
                          }
                          className="w-full h-1.5 accent-blue-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stempel Kepala Perpus */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">Stempel Perpustakaan</span>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formSettings.kepalaPerpusTampilkanStempel !== false}
                        onChange={(e) =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusTampilkanStempel: e.target.checked,
                          })
                        }
                        className="rounded text-indigo-600"
                      />
                      <span>Tampilkan</span>
                    </label>
                  </div>
                  <div className="h-20 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                    {formSettings.stempelKepalaPerpustakaanUrl ? (
                      <img
                        src={formSettings.stempelKepalaPerpustakaanUrl}
                        alt="Stempel Perpustakaan"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">Belum ada gambar Stempel</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Insert Stempel</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () =>
                            setFormSettings((prev) => ({
                              ...prev,
                              stempelKepalaPerpustakaanUrl: reader.result as string,
                              kepalaPerpusTampilkanStempel: true,
                            }));
                          reader.readAsDataURL(file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {formSettings.stempelKepalaPerpustakaanUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({ ...formSettings, stempelKepalaPerpustakaanUrl: '' })
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                        title="Hapus Stempel"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Pengaturan Ukuran & Posisi Stempel Kepala Perpus */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Ukuran &amp; Posisi Stempel</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusStempelUkuran: 72,
                            kepalaPerpusStempelOffsetX: -28,
                            kepalaPerpusStempelOffsetY: 0,
                          })
                        }
                        className="text-[9px] text-indigo-600 hover:underline font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-600">
                        <span>Ukuran (Diameter):</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formSettings.kepalaPerpusStempelUkuran ?? 72} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={24}
                        max={360}
                        value={formSettings.kepalaPerpusStempelUkuran ?? 72}
                        onChange={(e) =>
                          setFormSettings({
                            ...formSettings,
                            kepalaPerpusStempelUkuran: Number(e.target.value),
                          })
                        }
                        className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Kiri/Kanan (X):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepalaPerpusStempelOffsetX ?? -28}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={formSettings.kepalaPerpusStempelOffsetX ?? -28}
                          onChange={(e) =>
                            setFormSettings({
                              ...formSettings,
                              kepalaPerpusStempelOffsetX: Number(e.target.value),
                            })
                          }
                          className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600">
                          <span>Geser Atas/Bawah (Y):</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formSettings.kepalaPerpusStempelOffsetY ?? 0}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-120}
                          max={120}
                          value={formSettings.kepalaPerpusStempelOffsetY ?? 0}
                          onChange={(e) =>
                            setFormSettings({
                              ...formSettings,
                              kepalaPerpusStempelOffsetY: Number(e.target.value),
                            })
                          }
                          className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pratinjau Langsung Posisi & Ukuran TTD + Stempel Kepala Perpustakaan */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-center overflow-hidden">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Simulasi Posisi &amp; Ukuran TTD + Stempel di Surat
                </div>
                <p className="text-[11px] font-bold text-slate-800 relative z-30">
                  {formSettings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan'},
                </p>
                <div className="relative min-h-28 w-64 mx-auto my-2 flex items-center justify-center select-none">
                  {formSettings.kepalaPerpusTampilkanStempel !== false &&
                    formSettings.stempelKepalaPerpustakaanUrl && (
                      <img
                        src={formSettings.stempelKepalaPerpustakaanUrl}
                        alt="Preview Stempel Kepala Perpus"
                        style={{
                          height: `${formSettings.kepalaPerpusStempelUkuran ?? 72}px`,
                          width: `${formSettings.kepalaPerpusStempelUkuran ?? 72}px`,
                          transform: `translate(${formSettings.kepalaPerpusStempelOffsetX ?? -28}px, ${formSettings.kepalaPerpusStempelOffsetY ?? 0}px)`,
                        }}
                        className="absolute object-contain opacity-85 z-10 pointer-events-none"
                      />
                    )}
                  {formSettings.kepalaPerpusTampilkanTtd !== false &&
                    formSettings.ttdKepalaPerpustakaanUrl && (
                      <img
                        src={formSettings.ttdKepalaPerpustakaanUrl}
                        alt="Preview TTD Kepala Perpus"
                        style={{
                          height: `${formSettings.kepalaPerpusTtdUkuran ?? 64}px`,
                          transform: `translate(${formSettings.kepalaPerpusTtdOffsetX ?? 0}px, ${formSettings.kepalaPerpusTtdOffsetY ?? 0}px)`,
                        }}
                        className="absolute object-contain z-20 pointer-events-none"
                      />
                    )}
                </div>
                <p className="text-[11px] font-bold underline text-slate-900">
                  {formSettings.kepalaPerpustakaan}
                </p>
                <p className="text-[10px] text-slate-600">NIP. {formSettings.nipKepalaPerpustakaan}</p>
              </div>
            </div>
          </div>

          {/* BARIS 2: 3 PETUGAS PERPUSTAKAAN / PUSTAKAWAN */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  Kolom Petugas Perpustakaan / Pustakawan (Petugas 1, 2, &amp; 3)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Anda dapat mengisi hingga 3 petugas perpustakaan lengkap dengan TTD, Stempel, Ukuran &amp; Posisinya, serta memilih petugas mana saja yang ikut ditampilkan di dalam surat.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(formSettings.petugasPenandatangan || []).map((ptg, idx) => {
                const updatePetugas = (patch: Partial<typeof ptg>) => {
                  const list = [...(formSettings.petugasPenandatangan || [])];
                  list[idx] = { ...list[idx], ...patch };
                  const extra: Partial<Settings> = { petugasPenandatangan: list };
                  if (idx === 0) {
                    if (patch.nama !== undefined) extra.pustakawan = patch.nama;
                    if (patch.nip !== undefined) extra.nipPustakawan = patch.nip;
                  }
                  setFormSettings({ ...formSettings, ...extra });
                };

                return (
                  <div
                    key={ptg.id || idx}
                    className={`p-4 rounded-2xl border space-y-3 transition-all ${
                      ptg.aktifDiSurat
                        ? 'bg-emerald-50/40 border-emerald-300 shadow-xs'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                          Petugas {idx + 1}
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(ptg.aktifDiSurat)}
                          onChange={(e) => updatePetugas({ aktifDiSurat: e.target.checked })}
                          className="rounded text-emerald-600 cursor-pointer"
                        />
                        <span>Masukkan di Surat</span>
                      </label>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Jabatan Petugas {idx + 1}
                        </label>
                        <input
                          type="text"
                          value={ptg.jabatan}
                          onChange={(e) => updatePetugas({ jabatan: e.target.value })}
                          placeholder={`Petugas Perpustakaan ${idx + 1}`}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nama Lengkap Petugas {idx + 1}
                        </label>
                        <input
                          type="text"
                          value={ptg.nama}
                          onChange={(e) => updatePetugas({ nama: e.target.value })}
                          placeholder="Nama lengkap & gelar..."
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          NIP / NIY Petugas {idx + 1}
                        </label>
                        <input
                          type="text"
                          value={ptg.nip}
                          onChange={(e) => updatePetugas({ nip: e.target.value })}
                          placeholder="19851120..."
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>

                    {/* Upload, Ukuran & Posisi TTD & Stempel Petugas */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
                      {/* TTD Petugas */}
                      <div className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-800">TTD</span>
                          <label className="flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={ptg.tampilkanTtd !== false}
                              onChange={(e) => updatePetugas({ tampilkanTtd: e.target.checked })}
                              className="rounded text-blue-600"
                            />
                            <span>Tampil</span>
                          </label>
                        </div>
                        <div className="h-16 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                          {ptg.ttdUrl ? (
                            <img
                              src={ptg.ttdUrl}
                              alt={`TTD Petugas ${idx + 1}`}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[9px] text-slate-400 text-center">Kosong</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold cursor-pointer">
                            <Upload className="w-2.5 h-2.5" />
                            <span>Insert</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () =>
                                  updatePetugas({
                                    ttdUrl: reader.result as string,
                                    tampilkanTtd: true,
                                  });
                                reader.readAsDataURL(file);
                              }}
                              className="hidden"
                            />
                          </label>
                          {ptg.ttdUrl && (
                            <button
                              type="button"
                              onClick={() => updatePetugas({ ttdUrl: '' })}
                              className="p-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Slider Ukuran & Posisi TTD Petugas */}
                        <div className="pt-1.5 border-t border-slate-100 space-y-1 text-[9px]">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Ukuran:</span>
                            <span className="font-mono font-bold">{ptg.ttdUkuran ?? 64}px</span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={130}
                            value={ptg.ttdUkuran ?? 64}
                            onChange={(e) => updatePetugas({ ttdUkuran: Number(e.target.value) })}
                            className="w-full h-1 accent-blue-600 cursor-pointer"
                          />
                          <div className="flex justify-between">
                            <span className="text-slate-600">Posisi X:</span>
                            <span className="font-mono font-bold">{ptg.ttdOffsetX ?? 0}px</span>
                          </div>
                          <input
                            type="range"
                            min={-80}
                            max={80}
                            value={ptg.ttdOffsetX ?? 0}
                            onChange={(e) => updatePetugas({ ttdOffsetX: Number(e.target.value) })}
                            className="w-full h-1 accent-blue-600 cursor-pointer"
                          />
                          <div className="flex justify-between">
                            <span className="text-slate-600">Posisi Y:</span>
                            <span className="font-mono font-bold">{ptg.ttdOffsetY ?? 0}px</span>
                          </div>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            value={ptg.ttdOffsetY ?? 0}
                            onChange={(e) => updatePetugas({ ttdOffsetY: Number(e.target.value) })}
                            className="w-full h-1 accent-blue-600 cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Stempel Petugas */}
                      <div className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-800">Stempel</span>
                          <label className="flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(ptg.tampilkanStempel)}
                              onChange={(e) => updatePetugas({ tampilkanStempel: e.target.checked })}
                              className="rounded text-indigo-600"
                            />
                            <span>Tampil</span>
                          </label>
                        </div>
                        <div className="h-16 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                          {ptg.stempelUrl ? (
                            <img
                              src={ptg.stempelUrl}
                              alt={`Stempel Petugas ${idx + 1}`}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[9px] text-slate-400 text-center">Kosong</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold cursor-pointer">
                            <Upload className="w-2.5 h-2.5" />
                            <span>Insert</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () =>
                                  updatePetugas({
                                    stempelUrl: reader.result as string,
                                    tampilkanStempel: true,
                                  });
                                reader.readAsDataURL(file);
                              }}
                              className="hidden"
                            />
                          </label>
                          {ptg.stempelUrl && (
                            <button
                              type="button"
                              onClick={() => updatePetugas({ stempelUrl: '' })}
                              className="p-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Slider Ukuran & Posisi Stempel Petugas */}
                        <div className="pt-1.5 border-t border-slate-100 space-y-1 text-[9px]">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Ukuran:</span>
                            <span className="font-mono font-bold">{ptg.stempelUkuran ?? 72}px</span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={360}
                            value={ptg.stempelUkuran ?? 72}
                            onChange={(e) => updatePetugas({ stempelUkuran: Number(e.target.value) })}
                            className="w-full h-1 accent-indigo-600 cursor-pointer"
                          />
                          <div className="flex justify-between">
                            <span className="text-slate-600">Posisi X:</span>
                            <span className="font-mono font-bold">{ptg.stempelOffsetX ?? -28}px</span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            value={ptg.stempelOffsetX ?? -28}
                            onChange={(e) => updatePetugas({ stempelOffsetX: Number(e.target.value) })}
                            className="w-full h-1 accent-indigo-600 cursor-pointer"
                          />
                          <div className="flex justify-between">
                            <span className="text-slate-600">Posisi Y:</span>
                            <span className="font-mono font-bold">{ptg.stempelOffsetY ?? 0}px</span>
                          </div>
                          <input
                            type="range"
                            min={-120}
                            max={120}
                            value={ptg.stempelOffsetY ?? 0}
                            onChange={(e) => updatePetugas({ stempelOffsetY: Number(e.target.value) })}
                            className="w-full h-1 accent-indigo-600 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Pratinjau Posisi & Ukuran Petugas */}
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 text-center overflow-hidden">
                      <div className="text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                        Simulasi Posisi &amp; Ukuran
                      </div>
                      <p className="text-[10px] font-bold text-slate-800 truncate relative z-30">{ptg.jabatan},</p>
                      <div className="relative min-h-24 w-52 mx-auto my-1 flex items-center justify-center select-none">
                        {ptg.tampilkanStempel && ptg.stempelUrl && (
                          <img
                            src={ptg.stempelUrl}
                            alt={`Preview Stempel Petugas ${idx + 1}`}
                            style={{
                              height: `${ptg.stempelUkuran ?? 72}px`,
                              width: `${ptg.stempelUkuran ?? 72}px`,
                              transform: `translate(${ptg.stempelOffsetX ?? -28}px, ${ptg.stempelOffsetY ?? 0}px)`,
                            }}
                            className="absolute object-contain opacity-85 z-10 pointer-events-none"
                          />
                        )}
                        {ptg.tampilkanTtd !== false && ptg.ttdUrl && (
                          <img
                            src={ptg.ttdUrl}
                            alt={`Preview TTD Petugas ${idx + 1}`}
                            style={{
                              height: `${ptg.ttdUkuran ?? 64}px`,
                              transform: `translate(${ptg.ttdOffsetX ?? 0}px, ${ptg.ttdOffsetY ?? 0}px)`,
                            }}
                            className="absolute object-contain z-20 pointer-events-none"
                          />
                        )}
                      </div>
                      <p className="text-[10px] font-bold underline text-slate-900 truncate">{ptg.nama}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 3. ATURAN SIRKULASI & DENDA                                       */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-sirkulasi' && (
        <div id="pengaturan-sirkulasi" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              <span>Parameter Sirkulasi & Besaran Denda Standar</span>
            </h3>
            <p className="text-slate-500 text-[11px]">
              Durasi dasar peminjaman dan tarif denda keterlambatan buku.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Lama Peminjaman Standar (Hari)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={formSettings.lamaPeminjamanHari}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, lamaPeminjamanHari: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Maksimal Buku Pinjam (Standar)
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={formSettings.maksimalBukuPinjam}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, maksimalBukuPinjam: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Tarif Denda per Hari (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={formSettings.tarifDendaPerHari}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, tarifDendaPerHari: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Maksimal Kali Perpanjangan
              </label>
              <input
                type="number"
                min="0"
                max="5"
                value={formSettings.maksimalPerpanjangan}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    maksimalPerpanjangan: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Denda Standar Buku Rusak (Rp)
              </label>
              <input
                type="number"
                value={formSettings.dendaBukuRusak}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, dendaBukuRusak: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Denda Standar Buku Hilang (Rp)
              </label>
              <input
                type="number"
                value={formSettings.dendaBukuHilang}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, dendaBukuHilang: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 5. INTEGRASI OTOMATIS GOOGLE SHEETS & GOOGLE APPS SCRIPT          */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-gas' && (
        <div id="pengaturan-gas" className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="pb-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-600" />
                <span>Integrasi Otomatis Google Sheets &amp; Google Apps Script</span>
              </h3>
              <p className="text-slate-500 text-[11px]">
                Setiap penambahan atau pembaruan data Buku, Eksemplar, Anggota, Sirkulasi, dan Kunjungan otomatis dikirim ke URL Web App Google Apps Script di bawah ini.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              AUTO-SYNC AKTIF
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                URL Deployment Google Apps Script Web App (<code className="font-mono">/exec</code>)
              </label>
              <input
                type="url"
                value={formSettings.googleAppsScriptUrl || ''}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, googleAppsScriptUrl: e.target.value })
                }
                placeholder="https://script.google.com/macros/s/AKfycbx.../exec"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Tautan Google Spreadsheet (Opsional - untuk Referensi Cepat)
              </label>
              <input
                type="url"
                value={formSettings.googleSheetsUrl || ''}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, googleSheetsUrl: e.target.value })
                }
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
              />
            </div>
          </div>

          {/* Integrasi Khusus Sinkronisasi 2 Arah Sirkulasi <-> Google Apps Script */}
          <div className="mt-5 pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                  <span>Sinkronisasi 2 Arah Sirkulasi ↔ Google Apps Script</span>
                </h4>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Menyelaraskan transaksi Peminjaman, Pengembalian, Perpanjangan, Denda, dan status Eksemplar antara Web SIPERPUS dengan aplikasi GAS Sirkulasi.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formSettings.sirkulasiGasAutoSync ?? true}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, sirkulasiGasAutoSync: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Auto-Sync saat Transaksi</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  URL Web App GAS Sirkulasi (<code className="font-mono">/exec</code>)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={formSettings.sirkulasiGasUrl || ''}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, sirkulasiGasUrl: e.target.value })
                    }
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
                  />
                  {formSettings.sirkulasiGasUrl?.startsWith('https://') && (
                    <a
                      href={formSettings.sirkulasiGasUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka GAS</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sync Secret Token (Opsional — Samakan dengan Token di GAS)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type={showSirkulasiToken ? 'text' : 'password'}
                      value={formSettings.sirkulasiGasToken || ''}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, sirkulasiGasToken: e.target.value })
                      }
                      placeholder="Kosongkan jika belum diatur di GAS"
                      className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-mono text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSirkulasiToken((v) => !v)}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
                      title={showSirkulasiToken ? 'Sembunyikan token' : 'Tampilkan token'}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Endpoint Webhook Web (Isi ke kolom <code className="font-mono">WEB_SYNC_URL</code> di GAS)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={webSirkulasiWebhookUrl}
                      className="flex-1 px-3 py-2 border border-slate-200 bg-slate-50 rounded-xl text-xs font-mono text-slate-700 select-all"
                    />
                    <button
                      type="button"
                      onClick={handleCopySirkulasiWebhook}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      {copiedSirkulasiWebhook ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSirkulasiWebhook ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleTestSirkulasiGas}
                  disabled={isSirkulasiGasTesting || isSirkulasiGasSyncing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isSirkulasiGasTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>Uji Koneksi GAS (Ping)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncSirkulasiGasNow}
                  disabled={isSirkulasiGasTesting || isSirkulasiGasSyncing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isSirkulasiGasSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Sinkronkan Sirkulasi 2 Arah Sekarang</span>
                </button>
              </div>

              {sirkulasiGasNotice && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    sirkulasiGasNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : sirkulasiGasNotice.type === 'info'
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {sirkulasiGasNotice.message}
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* ================================================================= */}
        {/* 6. BACKUP PENUH & UNDUH SELURUH DATA, INFORMASI & PENGATURAN       */}
        {/* ================================================================= */}
        {activeSettingsSection === 'pengaturan-backup' && (
        <div className="space-y-5">
        <div id="pengaturan-backup" className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-800 text-white space-y-5">
          <div className="pb-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-emerald-400" />
                <span>Backup Data &amp; Unduh Database Lengkap (Data + Informasi + Pengaturan)</span>
              </h3>
              <p className="text-slate-300 text-xs mt-1">
                Seluruh koleksi buku, eksemplar, anggota, sirkulasi, denda, buku tamu, usulan buku, antrean reservasi, data master, log sistem, hingga pengaturan kop surat, KTA, logo, dan informasi portal publik disertakan secara utuh.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
              18 TABEL + FULL SETTINGS
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={handleDownloadFullBackupJson}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Unduh Backup Penuh (.JSON)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadFullDatabaseExcel}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-xs font-bold shadow-md transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Unduh Database Lengkap (.XLSX 18 Sheet)</span>
            </button>

            <label className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-2xl text-xs font-bold transition-all cursor-pointer">
              <Upload className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Pulihkan (Restore) File Backup (.JSON)</span>
              <input
                type="file"
                accept=".json"
                onChange={handleRestoreBackupJson}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* AUTOSAVE CLOUD FIRESTORE STATUS & KONTROL */}
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="absolute -right-12 -bottom-12 w-48 h-48 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-indigo-500/20 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5 text-sky-400" />
                <h3 className="font-black text-base tracking-wide text-white">
                  Autosave Real-Time ke Google Cloud Firestore
                </h3>
              </div>
              <p className="text-slate-300 text-xs mt-1">
                Data katalog, eksemplar, anggota, transaksi sirkulasi, kunjungan, serta konfigurasi pengaturan otomatis tersimpan di latar belakang ke Google Cloud Firestore setiap kali ada perubahan data.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {firestoreStatus.isConnected ? (
                <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>AUTOSAVE AKTIF</span>
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>BELUM TERHUBUNG GOOGLE</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3 space-y-1">
              <span className="text-slate-400 font-medium">Status Koneksi Akun:</span>
              <p className="font-bold text-white truncate">
                {firestoreStatus.authUser?.email ? `Terhubung: ${firestoreStatus.authUser.email}` : 'Belum Login Akun Google'}
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-3 space-y-1">
              <span className="text-slate-400 font-medium">Sinkronisasi Terakhir:</span>
              <p className="font-bold text-emerald-400">
                {firestoreStatus.lastSyncTime
                  ? new Date(firestoreStatus.lastSyncTime).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'medium',
                    })
                  : 'Menunggu sinkronisasi pertama'}
              </p>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-3 space-y-1">
              <span className="text-slate-400 font-medium">Shard Tersimpan (6 Shard):</span>
              <p className="font-bold text-sky-300">
                Katalog • Eksemplar • Anggota • Sirkulasi • Kunjungan • Pengaturan
              </p>
            </div>
          </div>

          {firestoreAutosaveMsg && (
            <div className="mt-4 p-3 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs flex items-center gap-2">
              <CloudCheck className="w-4 h-4 text-sky-300 shrink-0" />
              <span>{firestoreAutosaveMsg}</span>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {firestoreStatus.isConnected ? (
              <button
                type="button"
                onClick={handleManualFirestoreAutosave}
                disabled={isManualFirestoreSaving || firestoreStatus.isSyncing}
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isManualFirestoreSaving || firestoreStatus.isSyncing ? 'animate-spin' : ''}`} />
                <span>Simpan &amp; Autosave ke Firestore Sekarang</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogleForAutosave}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Hubungkan Akun Google untuk Mengaktifkan Autosave Firestore</span>
              </button>
            )}
          </div>
        </div>

        <GoogleDriveBackupPanel
          settings={formSettings}
          onUpdateSettings={(partial) => setFormSettings((prev) => ({ ...prev, ...partial }))}
        />
        </div>
        )}

        {/* SECTION FOOTER NAVIGATION & SUBMIT BUTTON */}
        <div className="bg-white px-5 py-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeSectionIndex <= 0}
              onClick={() => {
                if (activeSectionIndex > 0) {
                  handleSelectSettingsSection(settingsMenuItems[activeSectionIndex - 1].id);
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={activeSectionIndex >= settingsMenuItems.length - 1}
              onClick={() => {
                if (activeSectionIndex < settingsMenuItems.length - 1) {
                  handleSelectSettingsSection(settingsMenuItems[activeSectionIndex + 1].id);
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Berikutnya
            </button>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menyimpan Semua Perubahan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Simpan Semua Perubahan</span>
              </>
            )}
          </button>
        </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingRestoreJson)}
        title="Konfirmasi Perbedaan Data Backup & Pengaturan"
        isDanger={true}
        icon="warning"
        confirmText="Ya, Pulihkan & Terapkan Data Backup"
        onClose={() => {
          setPendingRestoreJson(null);
          setRestoreDiffInfo(null);
        }}
        onConfirm={handleConfirmRestoreJson}
        message={
          <div className="space-y-3 text-left text-xs">
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-amber-900 space-y-1">
              <p className="font-bold">
                Ditemukan perbedaan antara Database Saat Ini dan File Backup yang diunggah.
              </p>
              <p className="text-[11px]">
                Periksa rincian perubahan jumlah data dan parameter pengaturan di bawah ini sebelum memulihkan:
              </p>
            </div>

            {restoreDiffInfo && (
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y divide-slate-100">
                {restoreDiffInfo.tableDiffs.map((item, idx) => (
                  <div
                    key={idx}
                    className={`px-3 py-1.5 flex items-center justify-between text-[11px] ${
                      item.diff !== 0 ? 'bg-amber-50/70 font-semibold' : ''
                    }`}
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-slate-500">DB: {item.currentCount}</span>
                      <span>→</span>
                      <span className="text-slate-900 font-bold">Backup: {item.incomingCount}</span>
                      {item.diff !== 0 ? (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            item.diff > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.diff > 0 ? `+${item.diff}` : item.diff}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
                          Sama
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {restoreDiffInfo.settingsDiffs.length > 0 && (
                  <div className="p-2.5 bg-blue-50/60 space-y-1">
                    <div className="font-bold text-[10px] text-blue-900 uppercase">
                      Perbedaan Pengaturan ({restoreDiffInfo.settingsDiffs.length} Parameter):
                    </div>
                    {restoreDiffInfo.settingsDiffs.slice(0, 10).map((s, i) => (
                      <div key={i} className="text-[10px] text-slate-700">
                        • <strong>{s.key}:</strong>{' '}
                        <span className="line-through text-rose-600">{s.currentVal}</span>{' '}
                        <span className="text-emerald-700 font-semibold">→ {s.incomingVal}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        }
      />
    </div>
  );
};
