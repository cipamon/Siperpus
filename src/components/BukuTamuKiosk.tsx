import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  BookOpen,
  Calendar,
  Clock,
  Users,
  GraduationCap,
  UserCheck,
  Briefcase,
  Search,
  Send,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Check,
  X,
  CheckCircle2,
  QrCode,
  Camera,
  CameraOff,
  Building2,
  IdCard,
  CheckSquare,
  Square,
  BarChart3,
  Award,
  TrendingUp,
  RotateCcw,
  Printer,
  Laptop,
  School,
  Presentation,
  Sparkles,
  Filter,
  Mic,
  Trash2,
  Crown,
  ShieldCheck,
  History,
  Lock,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota, JenisAnggota, BukuTamuVoiceConfig } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { voiceNotifier, VOICE_PERSONA_PRESETS } from '../utils/voiceNotifier';
import { MemberPhoto } from './MemberPhoto';
import { KopSurat } from './KopSurat';
import { executeReliablePrint } from '../utils/printAndDownload';
import { VoiceOverSettingsModal } from './VoiceOverSettingsModal';
import {
  formatNamaGelarEYD,
  formatKategoriRingkas,
  formatTanggalJamRiwayat,
} from '../utils/formatNamaEYD';
import { resolveLoggedInIdentity } from '../utils/loggedInIdentity';

interface BukuTamuKioskProps {
  dbState: DatabaseState;
  onCloseKiosk?: () => void;
  isStandalone?: boolean;
  isAdminOrPetugas?: boolean;
  isAdmin?: boolean;
}

export const AKTIVITAS_LAINNYA_VALUE = '__LAINNYA__';
export const AKTIVITAS_LAINNYA_LABEL = 'Lainnya (ketik sendiri)';

// 1. Aktivitas Perpustakaan: Presensi Mandiri (Siswa, Guru, Tendik, Staff, PPL) — Persis sama dengan Embed
export const AKTIVITAS_MANDIRI_OPTIONS = [
  'Membaca Buku/Refrensi',
  'Meminjam/Mengembalikan Buku',
  'Membaca Majalah/Koran/Surat Kabar',
  'Pendampingan Pembelajaran',
  'Pelajaran Agama',
  'Pendampingan TKA',
  'Konsultasi',
  'Bimbingan Kelompok',
  'Bimbingan Karya Tulis Ilmiah (KTI)',
  'Kokurikuler',
  'Perwalian',
  'Mengajar',
  'Diskusi Organisasi',
  'Diskusi Kelompok Belajar',
  'Mengerjakan Tugas/PR',
  'Mengakses Internet',
  'Menggunakan Komputer',
  'Bimbingan PPL',
];

// 2. Aktivitas Perpustakaan: Presensi Rombel (Rombongan Belajar / Kelas) — Persis sama dengan Embed
export const AKTIVITAS_ROMBEL_OPTIONS = [
  'Jam Pelajaran',
  'Literasi Kelas',
  'Pelajaran Agama',
  'Praktikum Penelitian & Referensi Koleksi',
  'Tugas Kelompok/Diskusi Rombel',
  'Orientasi & Bimbingan Pemustaka',
  'Bedah Buku/Reading Challenge',
  'Peminjaman & Pengembalian Rombongan',
  'Pemutaran Media / Edukasi Non-Buku',
  'Bimbingan Karya Tulis Ilmiah (KTI)',
];

// 3. Aktivitas Perpustakaan: Presensi Umum / Tamu Sekolah — Persis sama dengan Embed
export const AKTIVITAS_UMUM_OPTIONS = [
  'Studi Banding / Kunjungan Dinas',
  'Riset / Penelitian / Tesis',
  'Penggunaan Fasilitas WiFi / Ruang Baca',
  'Membaca Surat Kabar / Majalah / Koran',
  'Konsultasi Koleksi & Bibliografi',
  'Kunjungan Alumni / Tamu Sekolah',
];

// Alias for backward compatibility
export const AKTIVITAS_PERPUSTAKAAN_OPTIONS = AKTIVITAS_MANDIRI_OPTIONS;

const MONTH_OPTIONS = [
  { value: '1', label: 'Januari' },
  { value: '2', label: 'Februari' },
  { value: '3', label: 'Maret' },
  { value: '4', label: 'April' },
  { value: '5', label: 'Mei' },
  { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' },
  { value: '8', label: 'Agustus' },
  { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

export const BukuTamuKiosk: React.FC<BukuTamuKioskProps> = ({
  dbState,
  onCloseKiosk,
  isAdminOrPetugas = false,
  isAdmin: propIsAdmin,
}) => {
  const { kunjungan, anggota, kelas = [], settings } = dbState;

  // Real-time Clock
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toLocalDateStr = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const localTodayStr = useMemo(() => toLocalDateStr(currentTime), [currentTime]);

  const todayStr = localTodayStr;

  const isMatchToday = (k?: { tanggal?: string; createdAt?: string } | null) => {
    if (!k) return false;
    if (k.tanggal && k.tanggal.trim()) {
      return k.tanggal.trim() === localTodayStr;
    }
    return Boolean(k.createdAt && k.createdAt.startsWith(localTodayStr));
  };

  // =========================================================================
  // 3 PILIHAN TAB PRESENSI: 'mandiri' | 'rombel' | 'umum'
  // =========================================================================
  const [activeMode, setActiveMode] = useState<'mandiri' | 'rombel' | 'umum'>('mandiri');

  // Strict check: Admin only for exports / control buttons in Data Kunjungan
  const currentUser = dbState.currentUser;
  const isAdmin = propIsAdmin !== undefined
    ? propIsAdmin
    : (currentUser?.role === 'ADMIN' || isAdminOrPetugas);
  const loggedInIdentity = useMemo(
    () => (currentUser && !isAdminOrPetugas ? resolveLoggedInIdentity(currentUser, anggota) : null),
    [currentUser, isAdminOrPetugas, anggota]
  );
  const isIdentityLocked = Boolean(loggedInIdentity);

  // --- STATE 1: PRESENSI MANDIRI ---
  const [mandiriIdentifier, setMandiriIdentifier] = useState('');
  const [mandiriNama, setMandiriNama] = useState('');
  const [mandiriKategori, setMandiriKategori] = useState<string>('');
  const [mandiriKelasUnit, setMandiriKelasUnit] = useState('');
  const [mandiriAktivitas, setMandiriAktivitas] = useState('');
  const [mandiriAktivitasLainnya, setMandiriAktivitasLainnya] = useState('');
  const [matchedMember, setMatchedMember] = useState<Anggota | null>(null);
  const [lookupFeedback, setLookupFeedback] = useState<{ type: 'found' | 'not_found'; text: string } | null>(null);
  const [isMandiriDropdownOpen, setIsMandiriDropdownOpen] = useState(false);
  const mandiriSearchContainerRef = useRef<HTMLDivElement | null>(null);

  // Camera Scanner State for Mandiri
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        mandiriSearchContainerRef.current &&
        !mandiriSearchContainerRef.current.contains(e.target as Node)
      ) {
        setIsMandiriDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // --- STATE 2: PRESENSI ROMBEL KELAS ---
  const [selectedRombelKelas, setSelectedRombelKelas] = useState('');
  const [selectedRombelIds, setSelectedRombelIds] = useState<string[]>([]);
  const [rombelSearch, setRombelSearch] = useState('');
  const [rombelAktivitas, setRombelAktivitas] = useState('');
  const [rombelAktivitasLainnya, setRombelAktivitasLainnya] = useState('');

  // --- STATE 3: PRESENSI TAMU / UMUM ---
  const [tamuNama, setTamuNama] = useState('');
  const [tamuGender, setTamuGender] = useState<'' | 'L' | 'P'>('');
  const [tamuNoHp, setTamuNoHp] = useState('');
  const [tamuInstansi, setTamuInstansi] = useState('');
  const [tamuAktivitas, setTamuAktivitas] = useState('');
  const [tamuAktivitasLainnya, setTamuAktivitasLainnya] = useState('');

  const applyLockedIdentityToForms = () => {
    if (!loggedInIdentity) return;
    setMandiriIdentifier(loggedInIdentity.identitas);
    setMandiriNama(loggedInIdentity.nama);
    setMandiriKategori(loggedInIdentity.jenisAnggota);
    setMandiriKelasUnit(loggedInIdentity.kelasUnit === '-' ? loggedInIdentity.jenisAnggota : loggedInIdentity.kelasUnit);
    setMatchedMember(loggedInIdentity.matchedMember);
    setIsMandiriDropdownOpen(false);
    setLookupFeedback({
      type: 'found',
      text: `Identitas terkunci otomatis sesuai akun login Anda: ${loggedInIdentity.nama} (${loggedInIdentity.jenisAnggota}${
        loggedInIdentity.kelasUnit && loggedInIdentity.kelasUnit !== '-'
          ? ` • ${loggedInIdentity.kelasUnit}`
          : ''
      }).`,
    });
    setTamuNama(loggedInIdentity.nama);
    setTamuGender(loggedInIdentity.jenisKelamin || '');
    setTamuNoHp(loggedInIdentity.noHp || '');
    setTamuInstansi(
      loggedInIdentity.kelasUnit && loggedInIdentity.kelasUnit !== '-'
        ? `${settings?.namaSekolah || 'SMA Negeri 1 Kudus'} (${loggedInIdentity.kelasUnit})`
        : settings?.namaSekolah || 'SMA Negeri 1 Kudus'
    );
  };

  useEffect(() => {
    if (!loggedInIdentity) return;
    applyLockedIdentityToForms();
  }, [loggedInIdentity, settings?.namaSekolah]);

  // Audio, Voice Over, Admin Tools & Fullscreen controls
  const [isAudioEnabled, setIsAudioEnabled] = useState<boolean>(() => voiceNotifier.getAudioEnabled());
  const [voiceConfig, setVoiceConfig] = useState<BukuTamuVoiceConfig>(() => voiceNotifier.getConfig());
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isAdminToolbarOpen, setIsAdminToolbarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSyncingGas, setIsSyncingGas] = useState(false);
  const [syncCountdown, setSyncCountdown] = useState(60);
  const kioskRef = useRef<HTMLDivElement>(null);

  // Live countdown indicator matching embed topbar + background auto-sync every 60s
  useEffect(() => {
    const t = window.setInterval(() => {
      setSyncCountdown((prev) => {
        if (prev <= 1) {
          if (settings?.bukuTamuEmbedDataUrl?.trim()) {
            void db.syncEmbedVisitsToWeb({ force: true }).catch(() => {});
          } else if (settings?.bukuTamuGasUrl && settings?.bukuTamuGasAutoSync !== false) {
            void db.pullVisitsFromBukuTamuGas({ force: false }).catch(() => {});
          }
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [settings?.bukuTamuEmbedDataUrl, settings?.bukuTamuGasUrl, settings?.bukuTamuGasAutoSync]);

  // Otomatis tarik data kunjungan terbaru dari Apps Script / Spreadsheet saat Kiosk Buku Tamu dibuka
  useEffect(() => {
    if (settings?.bukuTamuEmbedDataUrl?.trim()) {
      void db.syncEmbedVisitsToWeb({ force: false }).catch(() => {});
    } else if (settings?.bukuTamuGasUrl && settings?.bukuTamuGasAutoSync !== false) {
      void db.pullVisitsFromBukuTamuGas({ force: false }).catch(() => {});
    }
  }, [settings?.bukuTamuEmbedDataUrl, settings?.bukuTamuGasUrl, settings?.bukuTamuGasAutoSync]);

  const handleManualGasSync = async () => {
    if (isSyncingGas) return;
    setIsSyncingGas(true);
    try {
      if (settings?.bukuTamuEmbedDataUrl?.trim()) {
        const res = await db.syncEmbedVisitsToWeb({ force: true });
        setSyncCountdown(60);
        voiceNotifier.notify({
          type: res.ok ? 'success' : 'warning',
          title: res.ok ? 'Sinkronisasi Data Berhasil' : 'Sinkronisasi Belum Berhasil',
          message: res.ok
            ? `Data kunjungan terbaru tersinkron (${res.added > 0 ? `+${res.added} baru, ` : ''}total ${res.totalKunjungan} catatan).`
            : res.message || 'Gagal menyinkronkan data dari sumber spreadsheet.',
        });
      } else {
        const res = await db.syncBukuTamuGasBidirectional();
        setSyncCountdown(60);
        voiceNotifier.notify({
          type: res.ok ? 'success' : 'warning',
          title: res.ok ? 'Sinkronisasi Buku Tamu Berhasil' : 'Perlu Pengaturan Akses Apps Script',
          message: res.message,
        });
      }
    } finally {
      setIsSyncingGas(false);
    }
  };

  // Sync voice config if settings from server change
  useEffect(() => {
    if (settings?.bukuTamuVoiceConfig) {
      const updated = voiceNotifier.updateConfig(settings.bukuTamuVoiceConfig);
      setVoiceConfig(updated);
      setIsAudioEnabled(updated.enabled);
    }
  }, [settings?.bukuTamuVoiceConfig]);

  const handleToggleAudio = () => {
    const next = !isAudioEnabled;
    setIsAudioEnabled(next);
    voiceNotifier.setAudioEnabled(next);
    setVoiceConfig((prev) => ({ ...prev, enabled: next }));
    if (next) {
      voiceNotifier.speak('Suara notifikasi sapaan perpustakaan aktif.');
    }
  };

  const handleSaveVoiceConfig = (newCfg: BukuTamuVoiceConfig) => {
    setVoiceConfig(newCfg);
    setIsAudioEnabled(newCfg.enabled);
    if (isAdmin) {
      db.updateSettingsDraft({
        bukuTamuVoiceConfig: newCfg,
        _settingsUpdatedAt: Date.now(),
      });
      db.pushToServer(true).catch(() => {});
    }
  };

  // Success modal state
  const [successModalInfo, setSuccessModalInfo] = useState<{
    title: string;
    subtitle: string;
    waktu: string;
    kategoriKelas: string;
    keperluan: string;
    foto?: string;
    jenisAnggota?: string;
    jenisKelamin?: string;
    namaUser?: string;
    count?: number;
  } | null>(null);

  // Reset modal state
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const handleResetToFreshSample = () => {
    db.resetVisitsToFreshSample();
    setIsResetModalOpen(false);
    setFilterDate(todayStr);
    setFilterRangeMode(false);
    voiceNotifier.notify({
      type: 'success',
      title: 'Reset Presensi Berhasil',
      message: 'Data contoh presensi kunjungan aktif hari ini berhasil dimuat.',
    });
  };

  const handleClearAllVisits = () => {
    db.clearAllVisits();
    setIsResetModalOpen(false);
    setFilterDate(todayStr);
    setFilterRangeMode(false);
    voiceNotifier.notify({
      type: 'info',
      title: 'Presensi Dikosongkan',
      message: 'Seluruh riwayat presensi kunjungan telah dibersihkan.',
    });
  };

  // =========================================================================
  // FILTER STATISTIK & LOG KUNJUNGAN (TANGGAL, BULAN, TAHUN, KATEGORI, SEARCH)
  // Default: Hanya menampilkan data presensi kunjungan HARI INI
  // =========================================================================
  const [filterDate, setFilterDate] = useState<string>(() => toLocalDateStr(new Date()));
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');
  const [filterRangeMode, setFilterRangeMode] = useState<boolean>(false);
  const [filterMonth, setFilterMonth] = useState<string>('ALL');
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [filterKategori, setFilterKategori] = useState<string>('ALL');
  const [tableSearch, setTableSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleResetFilters = () => {
    setFilterDate(todayStr);
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterRangeMode(false);
    setFilterMonth('ALL');
    setFilterYear('ALL');
    setFilterKategori('ALL');
    setTableSearch('');
  };

  const handleShowTodayOnly = () => {
    setFilterDate(todayStr);
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterRangeMode(false);
    setFilterMonth('ALL');
    setFilterYear('ALL');
    setTableSearch('');
  };

  const handleShowRangeMode = () => {
    setFilterRangeMode(true);
    setFilterDate('');
    if (!filterStartDate) setFilterStartDate(todayStr);
    if (!filterEndDate) setFilterEndDate(todayStr);
    setTableSearch('');
  };

  const handleShowAllHistory = () => {
    setFilterDate('');
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterRangeMode(false);
    setFilterMonth('ALL');
    setFilterYear('ALL');
    setFilterKategori('ALL');
    setTableSearch('');
  };

  // =========================================================================
  // MEMBER LOOKUP (AUTO ON TYPE / SCAN + CLICK "CARI")
  // =========================================================================
  const findMemberByQuery = (rawInput: string): Anggota | null => {
    const rawTrimmed = rawInput.trim();
    if (!rawTrimmed) return null;

    const extracted = rawTrimmed.startsWith('SMASA-KTA|')
      ? rawTrimmed.split('|')[1] || rawTrimmed
      : rawTrimmed;
    const q = extracted.trim().toLowerCase();
    const qNoSpace = q.replace(/\s+/g, '');

    const exact = anggota.find(
      (a) =>
        a.nisNip.toLowerCase() === q ||
        a.nisNip.replace(/\s+/g, '').toLowerCase() === qNoSpace ||
        (a.nisn && a.nisn.trim().toLowerCase() === q) ||
        a.nomorAnggota.toLowerCase() === q ||
        a.id.toLowerCase() === q ||
        a.nama.toLowerCase() === q
    );
    if (exact) return exact;

    if (q.length >= 4) {
      const partial = anggota.find(
        (a) =>
          a.nisNip.replace(/\s+/g, '').toLowerCase().includes(qNoSpace) ||
          (a.nisn && a.nisn.toLowerCase().includes(q)) ||
          a.nomorAnggota.toLowerCase().includes(q) ||
          a.nama.toLowerCase().includes(q)
      );
      if (partial) return partial;
    }

    return null;
  };

  const resolveMemberUnitLabel = (m: Anggota): string => {
    if (m.kelas && m.kelas.trim() && m.kelas.trim() !== '-') return m.kelas.trim();
    if (m.keterangan && m.keterangan.trim()) return m.keterangan.trim();
    if (m.jenisAnggota === 'Guru') return 'Guru Mata Pelajaran';
    if (m.jenisAnggota === 'Tenaga Kependidikan') return 'Staff / Tata Usaha';
    return 'Siswa SMASA';
  };

  const mandiriSuggestions = useMemo(() => {
    const raw = mandiriIdentifier.trim();
    if (!raw) return [];
    const extracted = raw.startsWith('SMASA-KTA|') ? raw.split('|')[1] || raw : raw;
    const q = extracted.trim().toLowerCase();
    const qCompact = q.replace(/[\s\-_./]+/g, '');
    if (!q) return [];

    const scored: Array<{ member: Anggota; score: number; byClass: boolean }> = [];
    for (const a of anggota) {
      const namaLower = (a.nama || '').toLowerCase();
      const nisLower = (a.nisNip || '').toLowerCase();
      const nisNoSpace = nisLower.replace(/\s+/g, '');
      const nisnLower = (a.nisn || '').toLowerCase();
      const noAgtLower = (a.nomorAnggota || '').toLowerCase();
      const classFields = [a.kelas, a.rombel, a.rombelSaatIni]
        .filter((v): v is string => Boolean(v && v.trim() && v.trim() !== '-'))
        .map((v) => v.trim().toLowerCase());
      const classExact = classFields.some(
        (c) => c === q || (qCompact.length >= 2 && c.replace(/[\s\-_./]+/g, '') === qCompact)
      );
      const classPartial =
        !classExact &&
        classFields.some(
          (c) => c.includes(q) || (qCompact.length >= 2 && c.replace(/[\s\-_./]+/g, '').includes(qCompact))
        );

      let score = 0;
      let byClass = false;
      if (nisLower === q || nisNoSpace === qCompact || nisnLower === q || noAgtLower === q) {
        score = 100;
      } else if (namaLower.startsWith(q)) {
        score = 85;
      } else if (classExact) {
        score = 75;
        byClass = true;
      } else if (namaLower.split(/\s+/).some((w) => w.startsWith(q))) {
        score = 65;
      } else if (nisLower.includes(q) || nisNoSpace.includes(qCompact) || nisnLower.includes(q) || noAgtLower.includes(q)) {
        score = 55;
      } else if (namaLower.includes(q)) {
        score = 45;
      } else if (classPartial) {
        score = 25;
        byClass = true;
      }

      if (score > 0) {
        scored.push({ member: a, score, byClass });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (a.member.nama || '').localeCompare(b.member.nama || '', 'id');
    });

    const hasClassMatch = scored.some((s) => s.byClass);
    return (hasClassMatch ? scored : scored.slice(0, 20)).map((s) => s.member);
  }, [mandiriIdentifier, anggota]);

  const applyMatchedMember = (found: Anggota | null, showNotFoundAlert = false) => {
    if (found) {
      const formattedName = formatNamaGelarEYD(found.nama);
      setMatchedMember(found);
      setMandiriNama(formattedName);
      setMandiriKategori(found.jenisAnggota);
      const unitOrClass = resolveMemberUnitLabel(found);
      setMandiriKelasUnit(unitOrClass);
      setLookupFeedback({
        type: 'found',
        text: `Data ditemukan: ${formattedName} (${formatKategoriRingkas(found.jenisAnggota)} • ${unitOrClass})`,
      });
    } else {
      setMatchedMember(null);
      if (showNotFoundAlert) {
        setLookupFeedback({
          type: 'not_found',
          text: 'Data NIS/NIP/NISN belum ditemukan di database anggota. Anda tetap dapat mengisi Nama Lengkap, Kategori, dan Kelas/Unit di bawah.',
        });
      } else {
        setLookupFeedback(null);
      }
    }
  };

  const handleSelectMandiriSuggestion = (member: Anggota) => {
    if (isIdentityLocked) return;
    const formattedName = formatNamaGelarEYD(member.nama);
    setMandiriIdentifier(formattedName);
    setIsMandiriDropdownOpen(false);
    applyMatchedMember(member, false);
  };

  const handleClearMandiriSearch = () => {
    if (isIdentityLocked) return;
    setMandiriIdentifier('');
    setMatchedMember(null);
    setMandiriNama('');
    setMandiriKategori('');
    setMandiriKelasUnit('');
    setLookupFeedback(null);
    setIsMandiriDropdownOpen(false);
  };

  const handleMandiriIdentifierChange = (val: string) => {
    if (isIdentityLocked) return;
    setMandiriIdentifier(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setMatchedMember(null);
      setMandiriNama('');
      setMandiriKategori('');
      setMandiriKelasUnit('');
      setLookupFeedback(null);
      setIsMandiriDropdownOpen(false);
      return;
    }

    setIsMandiriDropdownOpen(true);

    const rawExtracted = trimmed.startsWith('SMASA-KTA|')
      ? trimmed.split('|')[1] || trimmed
      : trimmed;
    const q = rawExtracted.trim().toLowerCase();
    const qNoSpace = q.replace(/\s+/g, '');

    const exact = anggota.find(
      (a) =>
        a.nisNip.toLowerCase() === q ||
        a.nisNip.replace(/\s+/g, '').toLowerCase() === qNoSpace ||
        (a.nisn && a.nisn.trim().toLowerCase() === q) ||
        a.nomorAnggota.toLowerCase() === q ||
        a.id.toLowerCase() === q
    );

    if (exact) {
      applyMatchedMember(exact, false);
      setIsMandiriDropdownOpen(false);
    } else {
      setMatchedMember(null);
      setLookupFeedback(null);
    }
  };

  const handleClickCariMandiri = () => {
    if (isIdentityLocked) return;
    if (!mandiriIdentifier.trim()) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Masukkan NIS / NIP / NISN',
        message: 'Silakan ketik atau scan Nomor Anggota / NIS / NISN / NIP terlebih dahulu.',
      });
      return;
    }
    const found = findMemberByQuery(mandiriIdentifier) || mandiriSuggestions[0] || null;
    if (found) {
      setIsMandiriDropdownOpen(false);
    }
    applyMatchedMember(found, true);
  };

  // =========================================================================
  // CAMERA BARCODE / QR SCANNER FOR MANDIRI
  // =========================================================================
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const toggleCameraScanner = async () => {
    if (isCameraOpen) {
      stopCamera();
      return;
    }
    setCameraError('');
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if ('BarcodeDetector' in window) {
        const Detector = (window as any).BarcodeDetector;
        const detector = new Detector({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13'],
        });
        const interval = setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            clearInterval(interval);
            return;
          }
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes && barcodes.length > 0) {
              const rawVal = barcodes[0].rawValue;
              if (rawVal) {
                clearInterval(interval);
                stopCamera();
                handleMandiriIdentifierChange(rawVal);
                const found = findMemberByQuery(rawVal);
                applyMatchedMember(found, true);
              }
            }
          } catch {}
        }, 400);
      }
    } catch (err: any) {
      setCameraError(
        'Kamera tidak dapat diakses di perangkat ini. Anda tetap dapat menggunakan alat Barcode Scanner USB atau mengetik NIS/NIP lalu klik Cari.'
      );
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // =========================================================================
  // ROMBEL KELAS: LIST OF CLASSES & STUDENTS IN SELECTED CLASS
  // =========================================================================
  const EXCLUDED_ROMBEL_CLASSES = useMemo(
    () => new Set(['x-1', 'xi mipa 1', 'xii mipa 1']),
    []
  );

  const availableClassList = useMemo(() => {
    const classSet = new Set<string>();
    anggota.forEach((a) => {
      if (
        a.jenisAnggota === 'Siswa' &&
        a.kelas &&
        a.kelas.trim() &&
        a.kelas.trim() !== '-' &&
        !a.kelas.toLowerCase().includes('guru') &&
        !a.kelas.toLowerCase().includes('tamu') &&
        !a.kelas.toLowerCase().includes('tata usaha')
      ) {
        const c = a.kelas.trim();
        if (!EXCLUDED_ROMBEL_CLASSES.has(c.toLowerCase())) {
          classSet.add(c);
        }
      }
    });
    kelas.forEach((k) => {
      if (k.namaKelas && k.namaKelas.trim()) {
        const c = k.namaKelas.trim();
        if (!EXCLUDED_ROMBEL_CLASSES.has(c.toLowerCase())) {
          classSet.add(c);
        }
      }
    });

    // Only include classes that actually have registered students (count > 0)
    const validClasses = Array.from(classSet).filter((kls) => {
      const target = kls.trim().toLowerCase();
      if (EXCLUDED_ROMBEL_CLASSES.has(target)) return false;
      const count = anggota.filter(
        (a) =>
          a.jenisAnggota === 'Siswa' &&
          ((a.kelas && a.kelas.trim().toLowerCase() === target) ||
            (a.rombel && a.rombel.trim().toLowerCase() === target))
      ).length;
      return count > 0;
    });

    return validClasses.sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true })
    );
  }, [anggota, kelas, EXCLUDED_ROMBEL_CLASSES]);

  const studentsInSelectedClass = useMemo(() => {
    if (!selectedRombelKelas) return [];
    const target = selectedRombelKelas.trim().toLowerCase();
    const list = anggota
      .filter(
        (a) =>
          (a.kelas && a.kelas.trim().toLowerCase() === target) ||
          (a.rombel && a.rombel.trim().toLowerCase() === target)
      )
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    return list;
  }, [anggota, selectedRombelKelas]);

  const filteredRombelStudents = useMemo(() => {
    const q = rombelSearch.trim().toLowerCase();
    if (!q) return studentsInSelectedClass;
    return studentsInSelectedClass.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisNip.toLowerCase().includes(q) ||
        (s.nisn && s.nisn.toLowerCase().includes(q))
    );
  }, [studentsInSelectedClass, rombelSearch]);

  const handleSelectRombelClass = (kls: string) => {
    setSelectedRombelKelas(kls);
    setRombelSearch('');
    if (!kls) {
      setSelectedRombelIds([]);
      return;
    }
    const target = kls.trim().toLowerCase();
    const matchingIds = anggota
      .filter(
        (a) =>
          (a.kelas && a.kelas.trim().toLowerCase() === target) ||
          (a.rombel && a.rombel.trim().toLowerCase() === target)
      )
      .map((a) => a.id);
    setSelectedRombelIds(matchingIds);
  };

  const handleToggleRombelStudent = (id: string) => {
    setSelectedRombelIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllRombelStudents = () => {
    if (selectedRombelIds.length === studentsInSelectedClass.length) {
      setSelectedRombelIds([]);
    } else {
      setSelectedRombelIds(studentsInSelectedClass.map((s) => s.id));
    }
  };

  // =========================================================================
  // SUBMIT HANDLERS FOR ALL 3 MODES
  // =========================================================================
  const handleSubmitMandiri = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandiriIdentifier.trim() && !mandiriNama.trim()) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Identitas Belum Diisi',
        message: 'Masukkan Nomor Anggota / NIS / NISN / NIP atau Nama Lengkap terlebih dahulu.',
      });
      return;
    }
    if (!mandiriAktivitas) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Pilih Aktivitas',
        message: 'Silakan pilih aktivitas di perpustakaan terlebih dahulu.',
      });
      return;
    }

    const finalName =
      mandiriNama.trim() || (matchedMember ? matchedMember.nama : mandiriIdentifier.trim());
    const finalKategori: JenisAnggota =
      (mandiriKategori as JenisAnggota) ||
      (matchedMember ? matchedMember.jenisAnggota : 'Siswa');
    const finalKelas =
      mandiriKelasUnit.trim() ||
      (matchedMember?.kelas && matchedMember.kelas !== '-'
        ? matchedMember.kelas
        : finalKategori);

    const targetMember =
      matchedMember ||
      anggota.find(
        (a) =>
          (mandiriIdentifier.trim() &&
            (a.nisNip.toLowerCase() === mandiriIdentifier.trim().toLowerCase() ||
              (a.nisn && a.nisn.trim().toLowerCase() === mandiriIdentifier.trim().toLowerCase()) ||
              a.nomorAnggota.toLowerCase() === mandiriIdentifier.trim().toLowerCase() ||
              a.id.toLowerCase() === mandiriIdentifier.trim().toLowerCase())) ||
          (finalName && a.nama.trim().toLowerCase() === finalName.trim().toLowerCase())
      );
    const memberPhoto =
      targetMember?.foto && targetMember.foto.trim() !== '' ? targetMember.foto : undefined;

    const resolvedMandiriAktivitas =
      mandiriAktivitas === AKTIVITAS_LAINNYA_VALUE
        ? mandiriAktivitasLainnya.trim() || 'Lainnya'
        : mandiriAktivitas;

    const newVisit = db.recordVisit(
      finalName,
      finalKategori,
      resolvedMandiriAktivitas,
      targetMember ? targetMember.id : mandiriIdentifier.trim() || undefined,
      settings?.namaSekolah || 'SMA Negeri 1 Kudus',
      targetMember?.noHp || undefined,
      finalKelas,
      targetMember?.jenisKelamin
    );

    setSuccessModalInfo({
      title: `Selamat Datang, ${newVisit.nama}!`,
      subtitle: 'Presensi Mandiri Perpustakaan berhasil disimpan.',
      waktu: `${newVisit.waktuMasuk} WIB`,
      kategoriKelas: `${newVisit.jenisPengunjung} • ${newVisit.kelas || '-'}`,
      keperluan: newVisit.keperluan,
      foto: memberPhoto,
      jenisAnggota: targetMember?.jenisAnggota || finalKategori,
      jenisKelamin: targetMember?.jenisKelamin,
      namaUser: newVisit.nama,
    });

    if (isAudioEnabled) {
      const namaSekolahAtauPerpus = settings?.namaSekolah || 'SMA Negeri 1 Kudus';
      voiceNotifier.welcomeVisitor(newVisit.nama, namaSekolahAtauPerpus);
    }

    if (isIdentityLocked && loggedInIdentity) {
      applyLockedIdentityToForms();
    } else {
      setMandiriIdentifier('');
      setMandiriNama('');
      setMandiriKategori('');
      setMandiriKelasUnit('');
      setMatchedMember(null);
      setLookupFeedback(null);
    }
    setMandiriAktivitas('');
    setMandiriAktivitasLainnya('');

    setTimeout(() => setSuccessModalInfo(null), 5000);
  };

  const handleSubmitRombel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRombelKelas) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Pilih Kelas Rombel',
        message: 'Silakan pilih kelas terlebih dahulu.',
      });
      return;
    }
    if (selectedRombelIds.length === 0) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Pilih Siswa Rombel',
        message: 'Pilih minimal 1 siswa dari daftar kelas untuk disimpan presensinya.',
      });
      return;
    }
    if (!rombelAktivitas) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Pilih Aktivitas',
        message: 'Silakan pilih aktivitas di perpustakaan terlebih dahulu.',
      });
      return;
    }

    const resolvedRombelAktivitas =
      rombelAktivitas === AKTIVITAS_LAINNYA_VALUE
        ? rombelAktivitasLainnya.trim() || 'Lainnya'
        : rombelAktivitas;

    const created = db.recordVisitsRombelBatch(
      selectedRombelIds,
      selectedRombelKelas,
      resolvedRombelAktivitas
    );

    const nowTime = new Date().toTimeString().split(' ')[0];
    setSuccessModalInfo({
      title: `Presensi Rombel ${selectedRombelKelas} Berhasil!`,
      subtitle: `Tercatat kehadiran ${created.length} siswa rombongan belajar kelas ${selectedRombelKelas}.`,
      waktu: `${nowTime} WIB`,
      kategoriKelas: `Rombel Kelas ${selectedRombelKelas} (${created.length} Siswa)`,
      keperluan: resolvedRombelAktivitas,
      count: created.length,
      namaUser: `Kelas ${selectedRombelKelas}`,
    });

    if (isAudioEnabled) {
      const namaSekolahAtauPerpus = settings?.namaSekolah || 'SMA Negeri 1 Kudus';
      voiceNotifier.welcomeVisitor(`Rombongan Belajar Kelas ${selectedRombelKelas}`, namaSekolahAtauPerpus);
    }

    setRombelAktivitas('');
    setRombelAktivitasLainnya('');
    setTimeout(() => setSuccessModalInfo(null), 5000);
  };

  const handleSubmitUmum = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tamuNama.trim()) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Nama Lengkap Wajib Diisi',
        message: 'Silakan isi Nama Lengkap Pengunjung terlebih dahulu.',
      });
      return;
    }
    if (!tamuInstansi.trim()) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Instansi / Asal Wajib Diisi',
        message: 'Silakan isi Asal Instansi / Alamat pengunjung terlebih dahulu.',
      });
      return;
    }
    if (!tamuAktivitas) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Pilih Keperluan Kunjungan',
        message: 'Silakan pilih keperluan kunjungan terlebih dahulu.',
      });
      return;
    }

    const resolvedTamuAktivitas =
      tamuAktivitas === AKTIVITAS_LAINNYA_VALUE
        ? tamuAktivitasLainnya.trim() || 'Lainnya'
        : tamuAktivitas;

    const newVisit = db.recordVisit(
      tamuNama.trim(),
      'Umum',
      resolvedTamuAktivitas,
      undefined,
      tamuInstansi.trim(),
      tamuNoHp.trim() || undefined,
      tamuInstansi.trim(),
      tamuGender || undefined
    );

    const namaSekolahAtauPerpus = settings?.namaSekolah || 'SMA Negeri 1 Kudus';

    setSuccessModalInfo({
      title: `Selamat Datang, ${newVisit.nama}!`,
      subtitle: `Terima kasih atas kunjungan Anda di Perpustakaan ${namaSekolahAtauPerpus}.`,
      waktu: `${newVisit.waktuMasuk} WIB`,
      kategoriKelas: `Tamu / Umum • ${tamuInstansi.trim()}`,
      keperluan: newVisit.keperluan,
      namaUser: newVisit.nama,
    });

    if (isAudioEnabled) {
      voiceNotifier.welcomeVisitor(newVisit.nama, namaSekolahAtauPerpus);
    }

    if (isIdentityLocked && loggedInIdentity) {
      applyLockedIdentityToForms();
    } else {
      setTamuNama('');
      setTamuNoHp('');
      setTamuInstansi('');
      setTamuGender('');
    }
    setTamuAktivitas('');
    setTamuAktivitasLainnya('');

    setTimeout(() => setSuccessModalInfo(null), 5000);
  };

  // =========================================================================
  // CLOCK, FILTERED STATS, RANKINGS & CHARTS
  // =========================================================================
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      kioskRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const dayName = days[currentTime.getDay()];
  const dateFormatted = `${dayName}, ${currentTime.getDate()} ${months[currentTime.getMonth()]} ${currentTime.getFullYear()}`;
  const timeFormatted = currentTime.toTimeString().split(' ')[0].replace(/:/g, '.');

  // Available years in visit history + current year
  const availableYears = useMemo(() => {
    const yrSet = new Set<string>([String(currentTime.getFullYear()), '2026', '2025']);
    kunjungan.forEach((k) => {
      if (k.tanggal && k.tanggal.length >= 4) {
        yrSet.add(k.tanggal.slice(0, 4));
      }
    });
    return Array.from(yrSet).sort((a, b) => b.localeCompare(a));
  }, [kunjungan, currentTime]);

  // Helper to resolve visitor category into Siswa | Guru | Tendik | Umum
  const resolveCategoryLabel = (jenis: JenisAnggota): 'Siswa' | 'Guru' | 'Tendik' | 'Umum' => {
    if (jenis === 'Siswa') return 'Siswa';
    if (jenis === 'Guru') return 'Guru';
    if (jenis === 'Tenaga Kependidikan') return 'Tendik';
    return 'Umum';
  };

  // Filtered visits based on Filter Statistik & Log Kunjungan
  const filteredVisitsByCriteria = useMemo(() => {
    return kunjungan.filter((v) => {
      if (filterRangeMode) {
        if (filterStartDate && v.tanggal < filterStartDate) return false;
        if (filterEndDate && v.tanggal > filterEndDate) return false;
      } else {
        if (filterDate && v.tanggal !== filterDate) return false;
      }
      if (filterMonth !== 'ALL') {
        const m = parseInt(v.tanggal.split('-')[1] || '0', 10);
        if (String(m) !== filterMonth) return false;
      }
      if (filterYear !== 'ALL') {
        const y = v.tanggal.split('-')[0] || '';
        if (y !== filterYear) return false;
      }
      if (filterKategori !== 'ALL') {
        const cat = resolveCategoryLabel(v.jenisPengunjung);
        if (cat !== filterKategori) return false;
      }
      return true;
    });
  }, [kunjungan, filterDate, filterStartDate, filterEndDate, filterRangeMode, filterMonth, filterYear, filterKategori]);

  // Displayed table visitors (also applies search box)
  const displayedVisitors = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return filteredVisitsByCriteria;
    return filteredVisitsByCriteria.filter(
      (v) =>
        v.nama.toLowerCase().includes(q) ||
        (v.kelas && v.kelas.toLowerCase().includes(q)) ||
        (v.asalInstansi && v.asalInstansi.toLowerCase().includes(q)) ||
        v.keperluan.toLowerCase().includes(q) ||
        (v.nomorAnggota && v.nomorAnggota.toLowerCase().includes(q))
    );
  }, [filteredVisitsByCriteria, tableSearch]);

  // Top KPI Cards
  const totalHariIni = useMemo(
    () => kunjungan.filter((k) => k.tanggal === todayStr).length,
    [kunjungan, todayStr]
  );
  const totalKunjunganFiltered = filteredVisitsByCriteria.length;
  const totalSiswaFiltered = filteredVisitsByCriteria.filter(
    (k) => k.jenisPengunjung === 'Siswa'
  ).length;
  const totalGuruStaffFiltered = filteredVisitsByCriteria.filter(
    (k) =>
      k.jenisPengunjung === 'Guru' ||
      k.jenisPengunjung === 'Tenaga Kependidikan' ||
      k.jenisPengunjung === 'Umum'
  ).length;

  // --- ANALYTICS 1: TREN KUNJUNGAN HARIAN (LAST 7 DAYS OR FILTERED DATES) ---
  const dailyTrendData = useMemo(() => {
    const mapCount = new Map<string, number>();

    // Default: build last 7 days so the line chart always has clean date ticks
    for (let i = 6; i >= 0; i--) {
      const d = new Date(currentTime.getTime() - i * 86400000);
      const iso = toLocalDateStr(d);
      mapCount.set(iso, 0);
    }

    // Biarkan grafik 7 hari tetap memiliki konteks 7 hari jika filter tanggal tunggal aktif
    const trendSource = filterDate
      ? kunjungan.filter(
          (v) =>
            filterKategori === 'ALL' ||
            resolveCategoryLabel(v.jenisPengunjung) === filterKategori
        )
      : filteredVisitsByCriteria;

    trendSource.forEach((v) => {
      if (v.tanggal) {
        mapCount.set(v.tanggal, (mapCount.get(v.tanggal) || 0) + 1);
      }
    });

    const sortedDates = Array.from(mapCount.keys()).sort();
    const recentDates = sortedDates.slice(-7);
    return recentDates.map((iso) => {
      const parts = iso.split('-');
      const shortLabel = parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
      return {
        date: iso,
        label: shortLabel,
        count: mapCount.get(iso) || 0,
      };
    });
  }, [filteredVisitsByCriteria, currentTime]);

  // --- ANALYTICS 2: DISTRIBUSI KATEGORI PENGUNJUNG (DONUT CHART) ---
  const categoryDistribution = useMemo(() => {
    const counts = {
      Siswa: 0,
      Guru: 0,
      Tendik: 0,
      Umum: 0,
    };
    filteredVisitsByCriteria.forEach((v) => {
      const cat = resolveCategoryLabel(v.jenisPengunjung);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const total = counts.Siswa + counts.Guru + counts.Tendik + counts.Umum;
    return {
      items: [
        { label: 'Siswa', count: counts.Siswa, color: '#2563eb' },
        { label: 'Guru', count: counts.Guru, color: '#059669' },
        { label: 'Tendik', count: counts.Tendik, color: '#f59e0b' },
        { label: 'Umum', count: counts.Umum, color: '#7c3aed' },
      ],
      total,
    };
  }, [filteredVisitsByCriteria]);

  // --- ANALYTICS 3: STATISTIK AKTIVITAS KUNJUNGAN (HORIZONTAL BAR CHART) ---
  const activityDistribution = useMemo(() => {
    const actMap = new Map<string, number>();
    filteredVisitsByCriteria.forEach((v) => {
      const key = (v.keperluan || 'Lainnya').trim();
      actMap.set(key, (actMap.get(key) || 0) + 1);
    });
    const arr = Array.from(actMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
    const maxCount = arr.reduce((m, item) => Math.max(m, item.count), 1);
    return { items: arr, maxCount };
  }, [filteredVisitsByCriteria]);

  // --- ANALYTICS 4: PERINGKAT KUNJUNGAN TERAKTIF (SISWA, GURU/STAFF, KELAS/ROMBEL) ---
  const topSiswaList = useMemo(() => {
    const map = new Map<string, { nama: string; kelas: string; count: number }>();
    filteredVisitsByCriteria
      .filter((v) => v.jenisPengunjung === 'Siswa' || !['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(v.jenisPengunjung))
      .forEach((v) => {
        const key = (v.nomorAnggota && v.nomorAnggota !== '-' ? v.nomorAnggota : v.nama)
          .trim()
          .toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, {
            nama: v.nama,
            kelas: v.kelas || 'Siswa',
            count: 1,
          });
        }
      });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredVisitsByCriteria]);

  const topGuruStaffList = useMemo(() => {
    const map = new Map<string, { nama: string; jabatan: string; count: number }>();
    filteredVisitsByCriteria
      .filter(
        (v) =>
          v.jenisPengunjung === 'Guru' || v.jenisPengunjung === 'Tenaga Kependidikan'
      )
      .forEach((v) => {
        const key = (v.nomorAnggota && v.nomorAnggota !== '-' ? v.nomorAnggota : v.nama)
          .trim()
          .toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, {
            nama: v.nama,
            jabatan: v.kelas || v.jenisPengunjung,
            count: 1,
          });
        }
      });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredVisitsByCriteria]);

  const topKelasList = useMemo(() => {
    const map = new Map<string, { kelas: string; count: number }>();
    filteredVisitsByCriteria
      .filter(
        (v) =>
          v.jenisPengunjung === 'Siswa' &&
          v.kelas &&
          v.kelas.trim() !== '-' &&
          v.kelas.trim() !== ''
      )
      .forEach((v) => {
        const kls = v.kelas!.trim();
        const key = kls.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, { kelas: kls, count: 1 });
        }
      });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredVisitsByCriteria]);

  // --- REKAP KEHADIRAN HARIAN REAL-TIME & SINKRON (KELAS, GURU/STAFF/PPL, UMUM) ---
  const todayVisits = useMemo(() => {
    return kunjungan.filter(isMatchToday);
  }, [kunjungan, localTodayStr]);

  const sortedTodayVisits = useMemo(() => {
    return [...todayVisits].sort((a, b) => {
      const timeA = a.waktuMasuk || '00:00:00';
      const timeB = b.waktuMasuk || '00:00:00';
      return timeB.localeCompare(timeA);
    });
  }, [todayVisits]);

  const activeDayVisits = useMemo(() => {
    if (!filterDate || filterDate === localTodayStr) {
      return sortedTodayVisits;
    }
    return kunjungan
      .filter((k) => k.tanggal === filterDate)
      .sort((a, b) => (b.waktuMasuk || '').localeCompare(a.waktuMasuk || ''));
  }, [kunjungan, filterDate, localTodayStr, sortedTodayVisits]);

  const uniqueClassesToday = useMemo(() => {
    const classSet = new Set<string>();
    todayVisits.forEach((k) => {
      const isStudent =
        k.jenisPengunjung === 'Siswa' ||
        (!['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(k.jenisPengunjung));
      const cls = (k.kelas || '').trim();
      if (isStudent && cls && cls !== '-' && cls.toLowerCase() !== 'siswa' && cls.toLowerCase() !== 'umum') {
        classSet.add(cls);
      }
    });
    return Array.from(classSet).sort();
  }, [todayVisits]);

  const guruStaffToday = useMemo(() => {
    const map = new Map<string, { nama: string; jabatan: string; count: number }>();
    todayVisits.forEach((k) => {
      const isGuruStaff =
        k.jenisPengunjung === 'Guru' ||
        k.jenisPengunjung === 'Tenaga Kependidikan' ||
        (k.keperluan && k.keperluan.toLowerCase().includes('ppl')) ||
        (k.nama && k.nama.toLowerCase().includes('ppl'));
      if (isGuruStaff) {
        const key = k.nama.trim().toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, {
            nama: k.nama.trim(),
            jabatan: k.kelas || k.jenisPengunjung || 'Guru / Staff',
            count: 1,
          });
        }
      }
    });
    return Array.from(map.values());
  }, [todayVisits]);

  const umumToday = useMemo(() => {
    const map = new Map<string, { nama: string; instansi: string; count: number }>();
    todayVisits.forEach((k) => {
      const rawJenis = String(k.jenisPengunjung || '').trim();
      const isUmum =
        rawJenis === 'Umum' ||
        rawJenis === 'Tamu' ||
        rawJenis === 'Alumni';
      if (isUmum) {
        const key = k.nama.trim().toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, {
            nama: k.nama.trim(),
            instansi: k.asalInstansi || k.kelas || 'Umum',
            count: 1,
          });
        }
      }
    });
    return Array.from(map.values());
  }, [todayVisits]);

  const handleRefreshData = async () => {
    setIsRefreshing(true);
    try {
      await db.pullFromFirestore();
    } catch {}
    setTimeout(() => setIsRefreshing(false), 400);
  };

  const handleExportVisitors = (format: 'xlsx' | 'csv') => {
    const listToExport = displayedVisitors.length > 0 ? displayedVisitors : kunjungan;
    if (listToExport.length === 0) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Data Kosong',
        message: 'Belum ada data kunjungan untuk diunduh.',
      });
      return;
    }

    const headers = [
      'No. Kunjungan',
      'Tanggal',
      'Waktu Masuk',
      'Nama Pengunjung',
      'NIS / NIP / No. Anggota',
      'Kategori',
      'Kelas / Unit / Instansi',
      'Aktivitas / Keperluan',
    ];

    const data = listToExport.map((v) => [
      v.nomorKunjungan,
      v.tanggal,
      v.waktuMasuk,
      v.nama,
      resolveMemberNis(v),
      resolveCategoryLabel(v.jenisPengunjung),
      v.kelas || v.asalInstansi || '-',
      v.keperluan,
    ]);

    const filename = `Laporan_Kunjungan_Perpustakaan_SMASA_${todayStr}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Kunjungan Perpustakaan', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  // Build readable period description for official printed report
  const activeFilterPeriodLabel = useMemo(() => {
    const parts: string[] = [];
    if (filterDate) {
      parts.push(filterDate === todayStr ? `Hari Ini (${filterDate})` : `Tanggal ${filterDate}`);
    } else {
      const mObj = MONTH_OPTIONS.find((m) => m.value === filterMonth);
      const mText = mObj ? `Bulan ${mObj.label}` : 'Semua Bulan';
      const yText = filterYear !== 'ALL' ? `Tahun ${filterYear}` : 'Semua Tahun';
      parts.push(`${mText} - ${yText}`);
    }
    const catText = filterKategori !== 'ALL' ? `Kategori: ${filterKategori}` : 'Kategori: Semua';
    return `${parts.join(' ')} (${catText})`;
  }, [filterDate, filterMonth, filterYear, filterKategori]);

  const handlePrintOfficialReport = () => {
    executeReliablePrint(
      'printable-kunjungan-report',
      `Laporan Kunjungan & Aktivitas Perpustakaan - ${settings.namaSekolah || 'SMA Negeri 1 Kudus'}`
    );
  };

  // Helper to resolve member NIS/NIP for table display
  const resolveMemberNis = (v: typeof kunjungan[number]) => {
    if (v.anggotaId) {
      const m = anggota.find((a) => a.id === v.anggotaId);
      if (m && m.nisNip) return m.nisNip;
    }
    if (v.nomorAnggota && v.nomorAnggota !== '-') return v.nomorAnggota;
    return '-';
  };

  // Short date label matching embed topbar: "Sab, 12 Des 2026"
  const shortDays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
  const compactDateTimeFormatted = `${shortDays[currentTime.getDay()]}, ${currentTime.getDate()} ${shortMonths[currentTime.getMonth()]} ${currentTime.getFullYear()}, ${timeFormatted} WIB`;

  // Fast member lookup map for circular avatars in Riwayat Kedatangan
  const memberLookupMap = useMemo(() => {
    const byKey = new Map<string, Anggota>();
    anggota.forEach((a) => {
      if (a.id) byKey.set(a.id.toLowerCase(), a);
      if (a.nomorAnggota) byKey.set(a.nomorAnggota.toLowerCase(), a);
      if (a.nisNip) byKey.set(a.nisNip.toLowerCase(), a);
      if (a.nama) byKey.set(`name:${a.nama.trim().toLowerCase()}`, a);
    });
    return byKey;
  }, [anggota]);

  // SVG Line Chart coordinates calculation
  // =========================================================================
  // HOURLY & PERIOD TREND & ANALYTICS STATE - SYNCHRONIZED & DYNAMIC
  // =========================================================================
  type KioskPeriod = 'hari' | 'minggu' | 'bulan' | 'tahun' | 'kustom';
  const [activePeriod, setActivePeriod] = useState<KioskPeriod>('hari');
  const [customStartDate, setCustomStartDate] = useState<string>(todayStr);
  const [customEndDate, setCustomEndDate] = useState<string>(todayStr);
  const [hoveredChartPoint, setHoveredChartPoint] = useState<{ x: number; y: number; label: string; count: number; dateRange?: string } | null>(null);
  const [selectedChartPointFilter, setSelectedChartPointFilter] = useState<string | null>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'ALL' | 'Siswa' | 'Guru' | 'Staff' | 'PPL' | 'Umum'>('ALL');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [isFeedFilterOpen, setIsFeedFilterOpen] = useState<boolean>(false);
  const [feedSearch, setFeedSearch] = useState<string>('');

  // Synchronized visits for active period
  const periodVisits = useMemo(() => {
    if (activePeriod === 'hari') {
      return kunjungan.filter(isMatchToday);
    }
    if (activePeriod === 'minggu') {
      const startOfWeek = new Date(currentTime);
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      const startStr = toLocalDateStr(startOfWeek);
      const endStr = toLocalDateStr(endOfWeek);
      return kunjungan.filter((k) => k.tanggal && k.tanggal >= startStr && k.tanggal <= endStr);
    }
    if (activePeriod === 'bulan') {
      const monthPrefix = todayStr.slice(0, 7);
      return kunjungan.filter((k) => k.tanggal && k.tanggal.startsWith(monthPrefix));
    }
    if (activePeriod === 'tahun') {
      const yearPrefix = todayStr.slice(0, 4);
      return kunjungan.filter((k) => k.tanggal && k.tanggal.startsWith(yearPrefix));
    }
    if (activePeriod === 'kustom') {
      return kunjungan.filter((k) => {
        if (!k.tanggal) return false;
        if (customStartDate && k.tanggal < customStartDate) return false;
        if (customEndDate && k.tanggal > customEndDate) return false;
        return true;
      });
    }
    return kunjungan;
  }, [kunjungan, activePeriod, todayStr, currentTime, customStartDate, customEndDate, isMatchToday]);

  // Dynamic Chart points based on activePeriod (exact short day labels like Min..Sab in embed)
  const dynamicChartData = useMemo(() => {
    if (activePeriod === 'hari') {
      const hours = ['07.00', '08.00', '09.00', '10.00', '11.00', '12.00', '13.00', '14.00', '15.00', '16.00'];
      const counts: Record<string, number> = {};
      hours.forEach((h) => (counts[h] = 0));
      periodVisits.forEach((v) => {
        if (v.waktuMasuk) {
          const hourPrefix = v.waktuMasuk.split(':')[0];
          const key = `${hourPrefix.padStart(2, '0')}.00`;
          if (counts[key] !== undefined) {
            counts[key] += 1;
          }
        }
      });
      return hours.map((h) => ({ key: h, label: h, count: counts[h] }));
    }

    if (activePeriod === 'minggu') {
      const daysArr: Array<{ key: string; label: string; count: number }> = [];
      const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
      const startOfWeek = new Date(currentTime);
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const iso = toLocalDateStr(d);
        const label = dayNames[d.getDay()];
        const count = periodVisits.filter((v) => v.tanggal === iso).length;
        daysArr.push({ key: iso, label, count });
      }
      return daysArr;
    }

    if (activePeriod === 'bulan') {
      const weeksArr = [
        { key: 'w1', label: 'Mg 1', count: 0 },
        { key: 'w2', label: 'Mg 2', count: 0 },
        { key: 'w3', label: 'Mg 3', count: 0 },
        { key: 'w4', label: 'Mg 4', count: 0 },
        { key: 'w5', label: 'Mg 5', count: 0 },
      ];
      periodVisits.forEach((v) => {
        if (v.tanggal) {
          const dayNum = parseInt(v.tanggal.split('-')[2] || '1', 10);
          if (dayNum <= 7) weeksArr[0].count++;
          else if (dayNum <= 14) weeksArr[1].count++;
          else if (dayNum <= 21) weeksArr[2].count++;
          else if (dayNum <= 28) weeksArr[3].count++;
          else weeksArr[4].count++;
        }
      });
      return weeksArr;
    }

    if (activePeriod === 'tahun') {
      const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
      return mNames.map((name, idx) => {
        const mStr = String(idx + 1).padStart(2, '0');
        const count = periodVisits.filter((v) => v.tanggal && v.tanggal.split('-')[1] === mStr).length;
        return { key: mStr, label: name, count };
      });
    }

    if (activePeriod === 'kustom') {
      const map = new Map<string, number>();
      periodVisits.forEach((v) => {
        if (v.tanggal) {
          map.set(v.tanggal, (map.get(v.tanggal) || 0) + 1);
        }
      });
      const sorted = Array.from(map.keys()).sort();
      if (sorted.length === 0) {
        return [{ key: todayStr, label: todayStr, count: 0 }];
      }
      return sorted.map((iso) => {
        const parts = iso.split('-');
        const label = parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
        return { key: iso, label, count: map.get(iso) || 0 };
      });
    }

    return [];
  }, [activePeriod, periodVisits, currentTime, todayStr]);

  const totalTerdata = useMemo(() => periodVisits.length, [periodVisits]);

  const puncakKunjungan = useMemo(() => {
    let max = { time: '-', count: 0 };
    dynamicChartData.forEach((h) => {
      if (h.count > max.count) {
        max = { time: h.label, count: h.count };
      }
    });
    return max;
  }, [dynamicChartData]);

  const rataRata = useMemo(() => {
    if (totalTerdata === 0 || dynamicChartData.length === 0) return '0';
    return (totalTerdata / dynamicChartData.length).toFixed(1);
  }, [totalTerdata, dynamicChartData]);

  const rataRataUnit = useMemo(() => {
    if (activePeriod === 'hari') return '/ Jam';
    if (activePeriod === 'minggu') return '/ Hari';
    if (activePeriod === 'bulan') return '/ Minggu';
    if (activePeriod === 'tahun') return '/ Bulan';
    return '/ Hari';
  }, [activePeriod]);

  // Visitor composition for donut chart
  const visitorComposition = useMemo(() => {
    let siswa = 0;
    let guruStaff = 0;
    let umum = 0;

    periodVisits.forEach((v) => {
      const jp = String(v.jenisPengunjung || '').trim();
      if (
        jp === 'Guru' ||
        jp === 'Tenaga Kependidikan' ||
        jp === 'Staff' ||
        jp === 'PPL' ||
        (v.keperluan && v.keperluan.toLowerCase().includes('ppl')) ||
        (v.nama && v.nama.toLowerCase().includes('ppl'))
      ) {
        guruStaff += 1;
      } else if (jp === 'Umum' || jp === 'Tamu' || jp === 'Alumni') {
        umum += 1;
      } else {
        siswa += 1;
      }
    });

    const total = siswa + guruStaff + umum;
    const pSiswa = total > 0 ? siswa / total : 0;
    const pGuru = total > 0 ? guruStaff / total : 0;
    const pUmum = total > 0 ? umum / total : 0;

    return {
      siswa,
      guruStaff,
      umum,
      total,
      pSiswa,
      pGuru,
      pUmum,
    };
  }, [periodVisits]);

  // Dynamic nice Y-axis scale + clamped cubic bezier spline path
  const chartSvgWidth = 460;
  const chartSvgHeight = 192;
  const cPadLeft = 36;
  const cPadRight = 18;
  const cPadTop = 16;
  const cPadBottom = 26;
  const cPlotW = chartSvgWidth - cPadLeft - cPadRight;
  const cPlotH = chartSvgHeight - cPadTop - cPadBottom;

  const { niceMaxChart, yAxisTicks } = useMemo(() => {
    const rawMax = Math.max(0, ...dynamicChartData.map((d) => d.count));
    if (rawMax <= 10) {
      return { niceMaxChart: 10, yAxisTicks: [0, 2, 4, 6, 8, 10] };
    }
    const targetTicks = 6;
    const roughStep = rawMax / targetTicks;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    const niceStep =
      norm <= 1 ? 1 * mag : norm <= 2 ? 2 * mag : norm <= 5 ? 5 * mag : 10 * mag;
    const niceMax = Math.ceil(rawMax / niceStep) * niceStep;
    const ticks: number[] = [];
    for (let v = 0; v <= niceMax; v += niceStep) {
      ticks.push(v);
    }
    return { niceMaxChart: Math.max(niceStep, niceMax), yAxisTicks: ticks };
  }, [dynamicChartData]);

  const chartPoints = dynamicChartData.map((d, i) => {
    const divisor = dynamicChartData.length > 1 ? dynamicChartData.length - 1 : 1;
    const x = cPadLeft + (i / divisor) * cPlotW;
    const y = cPadTop + cPlotH - (d.count / niceMaxChart) * cPlotH;
    return { x, y, label: d.label, count: d.count, key: d.key };
  });

  const chartCurvePath = useMemo(() => {
    if (chartPoints.length < 2) return '';
    const minY = cPadTop;
    const maxY = cPadTop + cPlotH;
    const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
    let d = `M ${chartPoints[0].x},${chartPoints[0].y}`;
    for (let i = 0; i < chartPoints.length - 1; i++) {
      const p0 = chartPoints[i === 0 ? i : i - 1];
      const p1 = chartPoints[i];
      const p2 = chartPoints[i + 1];
      const p3 = chartPoints[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);

      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

      d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  }, [chartPoints, cPadTop, cPlotH]);

  const chartAreaPath = useMemo(() => {
    if (!chartCurvePath || chartPoints.length === 0) return '';
    const bottomY = cPadTop + cPlotH;
    return `${chartCurvePath} L ${chartPoints[chartPoints.length - 1].x},${bottomY} L ${chartPoints[0].x},${bottomY} Z`;
  }, [chartCurvePath, chartPoints, cPadTop, cPlotH]);

  // Class options for Riwayat Kedatangan dropdown
  const feedClassOptions = useMemo(() => {
    const clsSet = new Set<string>(availableClassList);
    periodVisits.forEach((v) => {
      const kls = (v.kelas || '').trim();
      const cat = resolveCategoryLabel(v.jenisPengunjung);
      if (
        cat === 'Siswa' &&
        kls &&
        kls !== '-' &&
        !kls.toLowerCase().includes('guru') &&
        !kls.toLowerCase().includes('staff') &&
        !kls.toLowerCase().includes('tata usaha') &&
        kls.toLowerCase() !== 'siswa' &&
        kls.toLowerCase() !== 'umum'
      ) {
        clsSet.add(kls);
      }
    });
    return Array.from(clsSet).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [availableClassList, periodVisits]);

  // Filtered & newest-first sorted visitor feed synchronized with activePeriod
  const feedVisits = useMemo(() => {
    const filtered = periodVisits.filter((v) => {
      if (selectedCategoryFilter !== 'ALL') {
        const rawJenis = String(v.jenisPengunjung || '').trim().toLowerCase();
        const kelasLower = String(v.kelas || '').trim().toLowerCase();
        const keperluanLower = String(v.keperluan || '').trim().toLowerCase();
        const namaLower = String(v.nama || '').trim().toLowerCase();
        const isPpl =
          rawJenis === 'ppl' ||
          kelasLower.includes('ppl') ||
          keperluanLower.includes('ppl') ||
          namaLower.includes('(ppl)') ||
          namaLower.includes(' ppl');
        const cat = resolveCategoryLabel(v.jenisPengunjung);

        if (selectedCategoryFilter === 'Siswa' && (cat !== 'Siswa' || isPpl)) return false;
        if (selectedCategoryFilter === 'Guru' && cat !== 'Guru') return false;
        if (selectedCategoryFilter === 'Staff' && cat !== 'Tendik' && rawJenis !== 'staff') return false;
        if (selectedCategoryFilter === 'PPL' && !isPpl) return false;
        if (selectedCategoryFilter === 'Umum' && cat !== 'Umum') return false;
      }
      if (selectedClassFilter !== 'ALL') {
        if ((v.kelas || '').trim().toLowerCase() !== selectedClassFilter.trim().toLowerCase()) {
          return false;
        }
      }
      if (selectedChartPointFilter) {
        if (activePeriod === 'hari') {
          const hr = v.waktuMasuk ? `${v.waktuMasuk.split(':')[0].padStart(2, '0')}.00` : '';
          if (hr !== selectedChartPointFilter) return false;
        } else if (activePeriod === 'minggu' || activePeriod === 'kustom') {
          if (v.tanggal !== selectedChartPointFilter) return false;
        } else if (activePeriod === 'tahun') {
          const m = v.tanggal ? v.tanggal.split('-')[1] : '';
          if (m !== selectedChartPointFilter) return false;
        }
      }
      if (feedSearch.trim()) {
        const q = feedSearch.trim().toLowerCase();
        const match =
          v.nama.toLowerCase().includes(q) ||
          (v.kelas && v.kelas.toLowerCase().includes(q)) ||
          (v.asalInstansi && v.asalInstansi.toLowerCase().includes(q)) ||
          (v.keperluan && v.keperluan.toLowerCase().includes(q)) ||
          (v.nomorAnggota && v.nomorAnggota.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const dateCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.waktuMasuk || '').localeCompare(a.waktuMasuk || '');
    });
  }, [
    periodVisits,
    selectedCategoryFilter,
    selectedClassFilter,
    selectedChartPointFilter,
    activePeriod,
    feedSearch,
  ]);

  const activePeriodBadgeLabel = useMemo(() => {
    if (activePeriod === 'hari') return 'Hari Ini';
    if (activePeriod === 'minggu') return 'Minggu Ini';
    if (activePeriod === 'bulan') return 'Bulan Ini';
    if (activePeriod === 'tahun') return 'Tahun Ini';
    return 'Kustom';
  }, [activePeriod]);

  // Real Top 5 Murid Terbanyak Kunjungan (Akumulasi All-Time) with member photo lookup
  const topStudentsToDisplay = useMemo(() => {
    const map = new Map<
      string,
      { nama: string; kelas: string; count: number; foto?: string; jenisKelamin?: 'L' | 'P' }
    >();
    kunjungan
      .filter(
        (v) =>
          v.jenisPengunjung === 'Siswa' ||
          !['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(v.jenisPengunjung)
      )
      .forEach((v) => {
        const normName = (v.nama || '').trim().replace(/\s+/g, ' ').toLowerCase();
        if (!normName) return;
        const normKelas = (v.kelas || '').trim().replace(/\s+/g, ' ').toLowerCase();
        const key = `${normName}|${normKelas}`;
        const existing = map.get(key);
        const matched =
          (v.anggotaId ? memberLookupMap.get(v.anggotaId.toLowerCase()) : undefined) ||
          (v.nomorAnggota ? memberLookupMap.get(v.nomorAnggota.toLowerCase()) : undefined) ||
          memberLookupMap.get(`name:${normName}`);
        if (existing) {
          existing.count += 1;
          if (!existing.foto && matched?.foto) existing.foto = matched.foto;
          if (!existing.jenisKelamin && (matched?.jenisKelamin || v.jenisKelamin)) {
            existing.jenisKelamin = matched?.jenisKelamin || v.jenisKelamin;
          }
        } else {
          map.set(key, {
            nama: v.nama,
            kelas: v.kelas || 'Siswa',
            count: 1,
            foto: matched?.foto,
            jenisKelamin: matched?.jenisKelamin || v.jenisKelamin,
          });
        }
      });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [kunjungan, memberLookupMap]);

  return (
    <div
      ref={kioskRef}
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#f1f5fb] overflow-y-auto p-3 sm:p-5'
          : 'w-full p-3 sm:p-5 bg-[#f1f5fb] rounded-3xl'
      }`}
    >
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* ============================================================= */}
        {/* TOP NAVBAR BIRU RESMI (PERSIS SAMA DENGAN TAMPILAN EMBED)     */}
        {/* ============================================================= */}
        <div className="bg-gradient-to-r from-[#162768] via-[#1c3688] to-[#1a43b8] text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl shadow-md border border-blue-400/20 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Sisi Kiri: Logo Ikon + Judul Emas + Subjudul */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 shadow-inner">
              <BookOpen className="w-5 h-5 text-amber-400" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#162768]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-amber-400 tracking-wide uppercase truncate leading-tight">
                {settings.namaPerpustakaan
                  ? settings.namaPerpustakaan.toUpperCase()
                  : settings.namaSekolah
                  ? `PERPUSTAKAAN ${settings.namaSekolah.toUpperCase()}`
                  : 'PERPUSTAKAAN SMA NEGERI 1 KUDUS'}
              </h2>
              <p className="text-[11px] text-blue-100/85 font-medium truncate mt-0.5">
                Presensi Mandiri, Rombel, Staff/PPL, Pengunjung Umum &amp; Dashboard Real-Time
              </p>
            </div>
          </div>

          {/* Sisi Kanan: Pill Toolbar Identik Embed + Kontrol Audio/Voice/Fullscreen */}
          <div className="flex items-center gap-2 flex-wrap">
            {onCloseKiosk && (
              <button
                type="button"
                onClick={onCloseKiosk}
                className="px-3 py-1.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 border border-emerald-400/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                title="Kembali ke daftar perpustakaan"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Perpustakaan</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSyncingGas}
              onClick={handleManualGasSync}
              className="px-3 py-1.5 rounded-xl bg-[#2563eb]/85 hover:bg-[#3b82f6] disabled:opacity-60 border border-blue-300/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
              title="Sinkronkan data kunjungan terbaru"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGas ? 'animate-spin' : ''}`} />
              <span>{isSyncingGas ? 'Sync...' : 'Sync Data'}</span>
            </button>

            <div
              className="px-2.5 py-1.5 rounded-xl bg-[#10205c]/75 border border-white/15 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5"
              title="Sinkronisasi otomatis berjalan"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-mono">{syncCountdown}s Sync</span>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-[#0d1a4a]/85 border border-white/15 text-white text-xs font-mono font-bold inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="whitespace-nowrap">{compactDateTimeFormatted}</span>
            </div>

            <button
              type="button"
              onClick={handleToggleAudio}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
              title={isAudioEnabled ? 'Matikan Suara Sapaan' : 'Aktifkan Suara Sapaan'}
            >
              {isAudioEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-300" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsVoiceModalOpen(true)}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-emerald-300 flex items-center justify-center transition-all cursor-pointer shrink-0"
              title={`Voice Over: ${VOICE_PERSONA_PRESETS[voiceConfig.persona]?.label || 'Wanita Ramah'}`}
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Kiosk)'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsAdminToolbarOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                title="Buka atau tutup tombol cetak, export & reset admin"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Dashboard Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Admin Toolbar (Hanya tampil saat tombol Dashboard Admin diklik oleh Admin) */}
        {isAdmin && isAdminToolbarOpen && (
          <div className="bg-white px-4 py-3 rounded-2xl border border-amber-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Alat Pengelola Buku Tamu
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-black">
                {kunjungan.length} Total Data
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black">
                {totalHariIni} Hadir Hari Ini
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handlePrintOfficialReport}
                className="px-3 py-1.5 bg-[#1e3a8a] hover:bg-[#172e6e] text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Laporan (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportVisitors('xlsx')}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Unduh Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportVisitors('csv')}
                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Voice Over</span>
              </button>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(true)}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Presensi</span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* ============================================================= */}
          {/* SISI KIRI (5 COLS): FORM PRESENSI & RIWAYAT KEDATANGAN        */}
          {/* ============================================================= */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
            {/* 1. TOP 3 TABS: Mandiri | Rombel Kelas | Umum */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#f4f6fa] rounded-2xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => setActiveMode('mandiri')}
                className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 font-extrabold text-xs transition-all cursor-pointer ${
                  activeMode === 'mandiri'
                    ? 'bg-gradient-to-r from-[#1e3a8a] to-[#2563eb] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <IdCard
                  className={`w-4 h-4 ${
                    activeMode === 'mandiri' ? 'text-white' : 'text-blue-700'
                  }`}
                />
                <span>Mandiri</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMode('rombel')}
                className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 font-extrabold text-xs transition-all cursor-pointer ${
                  activeMode === 'rombel'
                    ? 'bg-gradient-to-r from-[#1e3a8a] to-[#2563eb] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Users
                  className={`w-4 h-4 ${
                    activeMode === 'rombel' ? 'text-white' : 'text-emerald-600'
                  }`}
                />
                <span>Rombel Kelas</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMode('umum')}
                className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 font-extrabold text-xs transition-all cursor-pointer ${
                  activeMode === 'umum'
                    ? 'bg-gradient-to-r from-[#1e3a8a] to-[#2563eb] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Building2
                  className={`w-4 h-4 ${
                    activeMode === 'umum' ? 'text-white' : 'text-amber-500'
                  }`}
                />
                <span>Umum</span>
              </button>
            </div>

            {/* 2. FORM PRESENSI SESUAI MODE */}
            {activeMode === 'mandiri' && (
              <form onSubmit={handleSubmitMandiri} className="space-y-3.5">
                <div className="flex items-center justify-between pt-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <QrCode className="w-4 h-4 text-[#1e3a8a]" />
                    <span>Scan / Input NIS / NIP / NISN</span>
                  </div>

                  {isIdentityLocked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      <Lock className="w-3 h-3" />
                      <span>Terkunci ke Akun Login</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={toggleCameraScanner}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50/70 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-all cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isCameraOpen ? 'Tutup Kamera' : 'Buka Kamera'}</span>
                    </button>
                  )}
                </div>

                {!isIdentityLocked && isCameraOpen && (
                  <div className="p-3 bg-slate-900 rounded-2xl text-white space-y-2">
                    <video
                      ref={videoRef}
                      className="w-full h-44 object-cover rounded-xl bg-black"
                      playsInline
                      muted
                    />
                    {cameraError ? (
                      <p className="text-[11px] text-amber-300">{cameraError}</p>
                    ) : (
                      <p className="text-[11px] text-center text-blue-200">
                        Arahkan QR Code / Barcode Kartu Tanda Anggota ke kamera...
                      </p>
                    )}
                  </div>
                )}

                <div ref={mandiriSearchContainerRef} className="relative">
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    <span>NOMOR ANGGOTA / NIS / NIP / NISN</span>
                    {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        value={mandiriIdentifier}
                        readOnly={isIdentityLocked}
                        onFocus={() => {
                          if (!isIdentityLocked && mandiriIdentifier.trim()) setIsMandiriDropdownOpen(true);
                        }}
                        onChange={(e) => handleMandiriIdentifierChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (isIdentityLocked) return;
                          if (e.key === 'Escape') {
                            setIsMandiriDropdownOpen(false);
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            handleClickCariMandiri();
                          }
                        }}
                        placeholder="Scan Barcode Kartu / Ketik Nama, NIS, NIP, NISN..."
                        className={`w-full pl-3.5 pr-9 py-2.5 border-2 rounded-2xl text-xs sm:text-sm font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none transition-all ${
                          isIdentityLocked
                            ? 'bg-slate-100/90 border-slate-200 text-slate-700 cursor-not-allowed'
                            : 'bg-white border-slate-200 focus:border-[#2563eb] text-slate-900 focus:ring-2 focus:ring-blue-100'
                        }`}
                      />
                      {!isIdentityLocked && mandiriIdentifier && (
                        <button
                          type="button"
                          onClick={handleClearMandiriSearch}
                          aria-label="Hapus pencarian"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-400 hover:bg-slate-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {!isIdentityLocked && (
                      <button
                        type="button"
                        onClick={handleClickCariMandiri}
                        className="px-5 py-2.5 bg-gradient-to-r from-[#1e3a8a] to-[#2563eb] hover:brightness-110 text-white font-extrabold text-xs sm:text-sm rounded-2xl shadow-xs transition-all cursor-pointer shrink-0"
                      >
                        Cari
                      </button>
                    )}
                  </div>

                  {/* Live Autocomplete Dropdown (Identik Referensi: Foto Proporsional + Nama EYD + • Kategori (Unit)) */}
                  {isMandiriDropdownOpen && mandiriIdentifier.trim().length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                      {mandiriSuggestions.length > 0 ? (
                        <div>
                          <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                            Menampilkan {mandiriSuggestions.length} data yang cocok
                          </div>
                          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                          {mandiriSuggestions.map((m) => {
                            const formattedName = formatNamaGelarEYD(m.nama);
                            const catRingkas = formatKategoriRingkas(m.jenisAnggota);
                            const unitLabel = resolveMemberUnitLabel(m);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleSelectMandiriSuggestion(m)}
                                className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/75 transition-colors flex items-center gap-3 cursor-pointer"
                              >
                                <div className="w-10 h-11 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 shadow-2xs">
                                  <MemberPhoto
                                    foto={m.foto}
                                    jenisAnggota={m.jenisAnggota}
                                    jenisKelamin={m.jenisKelamin}
                                    alt={formattedName}
                                    className="w-full h-full object-cover object-top"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs sm:text-[13px] font-extrabold text-slate-900 truncate leading-snug">
                                    {formattedName}
                                  </div>
                                  <div className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                                    • {catRingkas} ({unitLabel})
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                          </div>
                        </div>
                      ) : (
                        <div className="px-4 py-3 text-xs text-slate-500 text-center">
                          Tidak ditemukan anggota yang cocok untuk "{mandiriIdentifier.trim()}".
                        </div>
                      )}
                    </div>
                  )}

                  {lookupFeedback && (
                    <div
                      className={`mt-2 px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-2.5 ${
                        lookupFeedback.type === 'found'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {lookupFeedback.type === 'found' && matchedMember ? (
                        <div className="w-9 h-10 rounded-lg overflow-hidden border border-emerald-300 shadow-2xs shrink-0 bg-white">
                          <MemberPhoto
                            foto={matchedMember.foto}
                            jenisAnggota={matchedMember.jenisAnggota}
                            jenisKelamin={matchedMember.jenisKelamin}
                            alt={formatNamaGelarEYD(matchedMember.nama)}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                      ) : (
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            lookupFeedback.type === 'found' ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <span className="flex-1 leading-snug">{lookupFeedback.text}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    <span>NAMA LENGKAP <span className="text-rose-500">*</span></span>
                    <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  </label>
                  <input
                    type="text"
                    required
                    readOnly
                    tabIndex={-1}
                    value={mandiriNama}
                    placeholder="Nama Siswa / Guru / Staff / PPL"
                    title="Terisi otomatis dan terkunci dari hasil scan/pencarian anggota"
                    className="w-full px-3.5 py-2.5 bg-slate-100/90 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 placeholder:text-slate-400 placeholder:font-normal cursor-not-allowed select-none focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                      <span>KATEGORI</span>
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    </label>
                    <select
                      disabled
                      value={mandiriKategori}
                      title="Terisi otomatis dan terkunci dari hasil scan/pencarian anggota"
                      className={`w-full px-3.5 py-2.5 bg-slate-100/90 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold cursor-not-allowed focus:outline-none disabled:opacity-100 ${
                        mandiriKategori ? 'text-slate-700' : 'text-slate-400 font-normal'
                      }`}
                    >
                      <option value="">-- Pilih Kategori --</option>
                      <option value="Siswa">Siswa</option>
                      <option value="Guru">Guru</option>
                      <option value="Tenaga Kependidikan">Staff / TU</option>
                      <option value="PPL">PPL</option>
                      <option value="Umum">Umum</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                      <span>KELAS / UNIT</span>
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    </label>
                    <input
                      type="text"
                      readOnly
                      tabIndex={-1}
                      value={mandiriKelasUnit}
                      placeholder="Kelas / Unit"
                      title="Terisi otomatis dan terkunci dari hasil scan/pencarian anggota"
                      className="w-full px-3.5 py-2.5 bg-slate-100/90 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 placeholder:text-slate-400 placeholder:font-normal cursor-not-allowed select-none focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    AKTIVITAS DI PERPUSTAKAAN <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={mandiriAktivitas}
                    onChange={(e) => {
                      setMandiriAktivitas(e.target.value);
                      if (e.target.value !== AKTIVITAS_LAINNYA_VALUE) setMandiriAktivitasLainnya('');
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <option value="">-- Pilih Aktivitas --</option>
                    {AKTIVITAS_MANDIRI_OPTIONS.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                    <option value={AKTIVITAS_LAINNYA_VALUE}>{AKTIVITAS_LAINNYA_LABEL}</option>
                  </select>
                  {mandiriAktivitas === AKTIVITAS_LAINNYA_VALUE && (
                    <input
                      type="text"
                      required
                      value={mandiriAktivitasLainnya}
                      onChange={(e) => setMandiriAktivitasLainnya(e.target.value)}
                      placeholder="Ketik aktivitas Anda di perpustakaan..."
                      className="mt-2 w-full px-3.5 py-2.5 bg-blue-50/40 border border-blue-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563eb]"
                    />
                  )}
                </div>

                <div className="pt-0.5">
                  <button
                    type="submit"
                    className="w-full py-3 px-5 bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb] hover:brightness-110 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center font-black text-xs">
                      ✓
                    </span>
                    <span>Simpan Presensi Mandiri</span>
                  </button>
                </div>
              </form>
            )}

            {activeMode === 'rombel' && (
              <form onSubmit={handleSubmitRombel} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    PILIH ROMBEL KELAS <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={selectedRombelKelas}
                    onChange={(e) => handleSelectRombelClass(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <option value="">-- Pilih Rombel Kelas --</option>
                    {availableClassList.map((kls) => {
                      const count = anggota.filter(
                        (a) =>
                          (a.kelas && a.kelas.trim().toLowerCase() === kls.toLowerCase()) ||
                          (a.rombel && a.rombel.trim().toLowerCase() === kls.toLowerCase())
                      ).length;
                      return (
                        <option key={kls} value={kls}>
                          Kelas {kls} ({count} Siswa)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedRombelKelas && (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/60">
                    <div className="p-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleToggleAllRombelStudents}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        {selectedRombelIds.length === studentsInSelectedClass.length &&
                        studentsInSelectedClass.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-blue-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                        <span>
                          Pilih Semua ({selectedRombelIds.length}/{studentsInSelectedClass.length} Siswa)
                        </span>
                      </button>
                    </div>

                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/60">
                      {filteredRombelStudents.map((siswa) => {
                        const isChecked = selectedRombelIds.includes(siswa.id);
                        return (
                          <label
                            key={siswa.id}
                            onClick={() => handleToggleRombelStudent(siswa.id)}
                            className={`px-3 py-2 flex items-center justify-between gap-3 text-xs cursor-pointer select-none ${
                              isChecked ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-4 h-4 rounded text-blue-600 focus:ring-0 cursor-pointer"
                              />
                              <span className="font-bold text-slate-900 truncate">{siswa.nama}</span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isChecked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {isChecked ? 'Hadir' : 'Absen'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    AKTIVITAS DI PERPUSTAKAAN <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={rombelAktivitas}
                    onChange={(e) => {
                      setRombelAktivitas(e.target.value);
                      if (e.target.value !== AKTIVITAS_LAINNYA_VALUE) setRombelAktivitasLainnya('');
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <option value="">-- Pilih Aktivitas --</option>
                    {AKTIVITAS_ROMBEL_OPTIONS.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                    <option value={AKTIVITAS_LAINNYA_VALUE}>{AKTIVITAS_LAINNYA_LABEL}</option>
                  </select>
                  {rombelAktivitas === AKTIVITAS_LAINNYA_VALUE && (
                    <input
                      type="text"
                      required
                      value={rombelAktivitasLainnya}
                      onChange={(e) => setRombelAktivitasLainnya(e.target.value)}
                      placeholder="Ketik aktivitas rombel lainnya..."
                      className="mt-2 w-full px-3.5 py-2.5 bg-blue-50/40 border border-blue-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563eb]"
                    />
                  )}
                </div>

                <div className="pt-0.5">
                  <button
                    type="submit"
                    disabled={!selectedRombelKelas || selectedRombelIds.length === 0}
                    className="w-full py-3 px-5 bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb] hover:brightness-110 disabled:opacity-40 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center font-black text-xs">
                      ✓
                    </span>
                    <span>Simpan Presensi Rombel ({selectedRombelIds.length} Siswa)</span>
                  </button>
                </div>
              </form>
            )}

            {activeMode === 'umum' && (
              <form onSubmit={handleSubmitUmum} className="space-y-3.5">
                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    <span>NAMA LENGKAP TAMU <span className="text-rose-500">*</span></span>
                    {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={isIdentityLocked}
                    value={tamuNama}
                    onChange={(e) => {
                      if (isIdentityLocked) return;
                      setTamuNama(e.target.value);
                    }}
                    placeholder="Contoh: Drs. Ahmad Fauzi, M.Pd."
                    className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none transition-all ${
                      isIdentityLocked
                        ? 'bg-slate-100/90 text-slate-700 cursor-not-allowed'
                        : 'bg-white text-slate-900 focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                      <span>JENIS KELAMIN</span>
                      {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                    </label>
                    <select
                      value={tamuGender}
                      disabled={isIdentityLocked}
                      onChange={(e) => {
                        if (isIdentityLocked) return;
                        setTamuGender(e.target.value as '' | 'L' | 'P');
                      }}
                      className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none ${
                        isIdentityLocked
                          ? 'bg-slate-100/90 text-slate-700 cursor-not-allowed disabled:opacity-100'
                          : 'bg-white text-slate-800 focus:border-[#2563eb] cursor-pointer'
                      }`}
                    >
                      <option value="">-- Pilih Jenis Kelamin --</option>
                      <option value="L">Laki-laki (L)</option>
                      <option value="P">Perempuan (P)</option>
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                      <span>NOMOR KONTAK / HP</span>
                      {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                    </label>
                    <input
                      type="text"
                      readOnly={isIdentityLocked}
                      value={tamuNoHp}
                      onChange={(e) => {
                        if (isIdentityLocked) return;
                        setTamuNoHp(e.target.value);
                      }}
                      placeholder="08xxxxxxxxxx"
                      className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none ${
                        isIdentityLocked
                          ? 'bg-slate-100/90 text-slate-700 cursor-not-allowed'
                          : 'bg-white text-slate-900 focus:border-[#2563eb]'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    <span>ASAL INSTANSI / ALAMAT <span className="text-rose-500">*</span></span>
                    {isIdentityLocked && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={isIdentityLocked}
                    value={tamuInstansi}
                    onChange={(e) => {
                      if (isIdentityLocked) return;
                      setTamuInstansi(e.target.value);
                    }}
                    placeholder="Contoh: Dinas Pendidikan / Alumni / Umum"
                    className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none transition-all ${
                      isIdentityLocked
                        ? 'bg-slate-100/90 text-slate-700 cursor-not-allowed'
                        : 'bg-white text-slate-900 focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                    KEPERLUAN KUNJUNGAN <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={tamuAktivitas}
                    onChange={(e) => {
                      setTamuAktivitas(e.target.value);
                      if (e.target.value !== AKTIVITAS_LAINNYA_VALUE) setTamuAktivitasLainnya('');
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <option value="">-- Pilih Keperluan Kunjungan --</option>
                    {AKTIVITAS_UMUM_OPTIONS.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                    <option value={AKTIVITAS_LAINNYA_VALUE}>{AKTIVITAS_LAINNYA_LABEL}</option>
                  </select>
                  {tamuAktivitas === AKTIVITAS_LAINNYA_VALUE && (
                    <input
                      type="text"
                      required
                      value={tamuAktivitasLainnya}
                      onChange={(e) => setTamuAktivitasLainnya(e.target.value)}
                      placeholder="Ketik keperluan kunjungan lainnya..."
                      className="mt-2 w-full px-3.5 py-2.5 bg-blue-50/40 border border-blue-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563eb]"
                    />
                  )}
                </div>

                <div className="pt-0.5">
                  <button
                    type="submit"
                    className="w-full py-3 px-5 bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb] hover:brightness-110 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center font-black text-xs">
                      ✓
                    </span>
                    <span>Simpan Presensi Umum</span>
                  </button>
                </div>
              </form>
            )}

            {/* 3. RIWAYAT KEDATANGAN PENGUNJUNG & TAMU */}
            <div className="rounded-2xl border border-slate-200/85 p-3.5 sm:p-4 bg-[#fbfcfe] space-y-3">
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <History className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                  <h3 className="font-extrabold text-xs sm:text-[13px] text-slate-900 truncate">
                    Riwayat Kedatangan Pengunjung &amp; Tamu
                  </h3>
                </div>
                <span className="px-3 py-0.5 rounded-full bg-[#1d4ed8] text-white font-extrabold text-[11px] shrink-0 shadow-2xs whitespace-nowrap">
                  {feedVisits.length} {activePeriodBadgeLabel}
                </span>
              </div>

              <p className="text-[11px] text-slate-400 leading-snug -mt-1">
                Menampilkan 5–6 kedatangan awal (Gulir ke bawah untuk melihat seluruhnya)
              </p>

              {/* Row 1: Period Filter Buttons + Dark Filter Toggle */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['hari', 'minggu', 'bulan', 'tahun', 'kustom'] as const).map((p) => {
                  const labels: Record<KioskPeriod, string> = {
                    hari: 'Hari Ini',
                    minggu: 'Mingguan',
                    bulan: 'Bulanan',
                    tahun: 'Tahunan',
                    kustom: 'Kustom',
                  };
                  const isActive = activePeriod === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setActivePeriod(p);
                        setSelectedChartPointFilter(null);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
                        isActive
                          ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm shadow-blue-600/25'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900 shadow-2xs'
                      }`}
                    >
                      {labels[p]}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setIsFeedFilterOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
                    isFeedFilterOpen ||
                    selectedCategoryFilter !== 'ALL' ||
                    selectedClassFilter !== 'ALL' ||
                    feedSearch.trim()
                      ? 'bg-[#1e3a8a] text-white border-[#1e3a8a] shadow-sm'
                      : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900 shadow-xs'
                  }`}
                >
                  <Filter className="w-3 h-3" />
                  <span>Filter</span>
                  {(selectedCategoryFilter !== 'ALL' ||
                    selectedClassFilter !== 'ALL' ||
                    feedSearch.trim()) && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  )}
                </button>
              </div>

              {/* Collapsible Filter Panel: Category Pills + Kelas Dropdown + Search (muncul saat tombol Filter ditekan) */}
              {isFeedFilterOpen && (
                <div className="space-y-2 pt-0.5 animate-in fade-in duration-150">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['ALL', 'Siswa', 'Guru', 'Staff', 'PPL', 'Umum'] as const).map((cat) => {
                      const isActive = selectedCategoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategoryFilter(cat);
                            if (cat !== 'ALL' && cat !== 'Siswa') {
                              setSelectedClassFilter('ALL');
                            }
                          }}
                          className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
                            isActive
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          {cat === 'ALL' ? 'Semua' : cat}
                        </button>
                      );
                    })}

                    <select
                      value={selectedClassFilter}
                      onChange={(e) => setSelectedClassFilter(e.target.value)}
                      aria-label="Filter Kelas"
                      className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-white border border-blue-200 text-[#1d4ed8] focus:outline-none focus:border-[#2563eb] cursor-pointer"
                    >
                      <option value="ALL">Kelas: Semua</option>
                      {feedClassOptions.map((cls) => (
                        <option key={cls} value={cls}>
                          Kelas: {cls}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={feedSearch}
                      onChange={(e) => setFeedSearch(e.target.value)}
                      placeholder="Cari nama pengunjung, kelas, aktivitas, atau nomor anggota..."
                      className="w-full pl-8 pr-8 py-2 bg-white border border-slate-200 focus:border-[#2563eb] rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    {feedSearch && (
                      <button
                        type="button"
                        onClick={() => setFeedSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Custom Date Range if Kustom */}
              {activePeriod === 'kustom' && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-2 flex items-center gap-2">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="flex-1 px-2 py-1 bg-white border border-blue-200 rounded-lg text-[11px] font-mono font-bold text-slate-800"
                  />
                  <span className="text-slate-500 text-[11px] font-bold">s/d</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="flex-1 px-2 py-1 bg-white border border-blue-200 rounded-lg text-[11px] font-mono font-bold text-slate-800"
                  />
                </div>
              )}

              {/* Active Chart Point Filter Chip */}
              {(selectedChartPointFilter || selectedClassFilter !== 'ALL') && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-900 font-bold">
                  <span className="flex items-center gap-1.5 truncate">
                    <Filter className="w-3 h-3 text-amber-600 shrink-0" />
                    Filter aktif:
                    {selectedClassFilter !== 'ALL' ? ` Kelas ${selectedClassFilter}` : ''}
                    {selectedClassFilter !== 'ALL' && selectedChartPointFilter ? ' • ' : ''}
                    {selectedChartPointFilter ? ` ${selectedChartPointFilter}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChartPointFilter(null);
                      setSelectedClassFilter('ALL');
                      setSelectedCategoryFilter('ALL');
                      setFeedSearch('');
                    }}
                    className="text-amber-800 hover:text-amber-950 underline shrink-0 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}

              {/* Visitor Stream Cards (Foto Kotak Proporsional + Nama EYD + Subjudul + Pill Tanggal & Jam) */}
              {feedVisits.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-2xl bg-white border border-dashed border-slate-200 space-y-1">
                  <Users className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-500 font-medium">
                    Belum ada kedatangan pengunjung pada filter ini.
                  </p>
                </div>
              ) : (
                <div className="max-h-[430px] overflow-y-auto space-y-2.5 pr-1">
                  {feedVisits.slice(0, 150).map((v) => {
                    const matched =
                      (v.anggotaId && memberLookupMap.get(v.anggotaId.toLowerCase())) ||
                      (v.nomorAnggota && memberLookupMap.get(v.nomorAnggota.toLowerCase())) ||
                      memberLookupMap.get(`name:${v.nama.trim().toLowerCase()}`);
                    const displayName = formatNamaGelarEYD(v.nama);
                    const catLabel = formatKategoriRingkas(v.jenisPengunjung);
                    const kelasLabel = v.kelas || v.asalInstansi || '-';
                    const dateTimePill = formatTanggalJamRiwayat(v.tanggal, v.waktuMasuk);

                    return (
                      <div
                        key={v.id}
                        className="bg-white border border-slate-200/85 hover:border-blue-200 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 shadow-2xs transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-12 rounded-xl overflow-hidden border border-slate-200 bg-blue-50 shrink-0 shadow-2xs">
                            <MemberPhoto
                              foto={matched?.foto}
                              jenisAnggota={matched?.jenisAnggota || v.jenisPengunjung}
                              jenisKelamin={matched?.jenisKelamin || v.jenisKelamin}
                              alt={displayName}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-[13px] font-extrabold text-slate-900 truncate leading-snug">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {catLabel} • {kelasLabel} • {v.keperluan}
                            </div>
                          </div>
                        </div>

                        <span className="px-3 py-1.5 rounded-xl bg-blue-50/85 border border-blue-100 text-[#1d4ed8] font-mono font-bold text-[11px] shrink-0 whitespace-nowrap">
                          {dateTimePill}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Status Bar (Identik Embed) */}
            <div className="flex items-center justify-between pt-1 text-[11px]">
              <span className="font-semibold text-emerald-600">
                Terkoneksi Database Perpustakaan
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-500 font-bold text-[10px]">
                Live Sync
              </span>
            </div>
          </div>

          {/* ============================================================= */}
          {/* SISI KANAN (7 COLS): HERO, SUMMARY, LEADERBOARD & ANALYTICS   */}
          {/* ============================================================= */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. TOP HERO CARD (DEEP NAVY TO ROYAL BLUE GRADIENT) */}
            <div className="bg-gradient-to-r from-[#0e1b4d] via-[#132973] to-[#1a43b8] rounded-3xl p-5 sm:p-6 text-white shadow-md relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative z-10">
                <div className="flex items-center gap-1.5 text-amber-400 font-black text-[11px] uppercase tracking-wider">
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                  <span>
                    {activePeriod === 'hari' && 'TOTAL PENGUNJUNG HARI INI'}
                    {activePeriod === 'minggu' && 'TOTAL PENGUNJUNG MINGGU INI'}
                    {activePeriod === 'bulan' && 'TOTAL PENGUNJUNG BULAN INI'}
                    {activePeriod === 'tahun' && 'TOTAL PENGUNJUNG TAHUN INI'}
                    {activePeriod === 'kustom' && `TOTAL PENGUNJUNG (${customStartDate} s/d ${customEndDate})`}
                  </span>
                </div>
                <div className="text-5xl font-black text-white mt-1.5 tracking-tight leading-none">
                  {periodVisits.length}
                </div>
                <div className="text-xs text-blue-100/85 mt-2 font-medium">
                  {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                </div>
              </div>

              {/* Period Switcher Pill Group (Identik Embed: Hari Ini | Minggu Ini | Bulan Ini | Tahun Ini) */}
              <div className="relative z-10 bg-[#0b153d]/70 p-1 rounded-full border border-white/15 flex items-center gap-1 self-start sm:self-center flex-wrap">
                {(['hari', 'minggu', 'bulan', 'tahun'] as const).map((p) => {
                  const labels = {
                    hari: 'Hari Ini',
                    minggu: 'Minggu Ini',
                    bulan: 'Bulan Ini',
                    tahun: 'Tahun Ini',
                  };
                  const isActive = activePeriod === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setActivePeriod(p);
                        setSelectedChartPointFilter(null);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#f59e0b] text-slate-950 shadow-xs font-black'
                          : 'text-blue-100 hover:text-white'
                      }`}
                    >
                      {labels[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. THREE WHITE BORDERED SUMMARY CARDS (KELAS, GURU/STAFF/PPL, UMUM) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* Kelas Datang */}
              <div className="rounded-2xl border border-blue-200/85 bg-white p-4 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-xs text-slate-800">
                    <School className="w-4 h-4 text-[#2563eb] shrink-0" />
                    <span>Kelas Datang</span>
                  </div>
                  <span className="w-6 h-6 rounded-full bg-[#2563eb] text-white font-black text-xs flex items-center justify-center shrink-0">
                    {uniqueClassesToday.length}
                  </span>
                </div>
                <p
                  className="text-[11px] text-slate-400 italic truncate"
                  title={uniqueClassesToday.join(', ')}
                >
                  {uniqueClassesToday.length === 0
                    ? 'Belum ada kelas berkunjung hari ini.'
                    : uniqueClassesToday.join(', ')}
                </p>
              </div>

              {/* Guru, Staff & PPL */}
              <div className="rounded-2xl border border-emerald-200/85 bg-white p-4 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-xs text-slate-800">
                    <Presentation className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Guru, Staff &amp; PPL</span>
                  </div>
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                    {guruStaffToday.length}
                  </span>
                </div>
                <p
                  className="text-[11px] text-slate-400 italic truncate"
                  title={guruStaffToday.map((g) => g.nama).join(', ')}
                >
                  {guruStaffToday.length === 0
                    ? 'Belum ada guru, staff atau PPL berkunjung.'
                    : guruStaffToday.map((g) => g.nama).join(', ')}
                </p>
              </div>

              {/* Umum Datang */}
              <div className="rounded-2xl border border-amber-200/85 bg-white p-4 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-xs text-slate-800">
                    <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Umum Datang</span>
                  </div>
                  <span className="w-6 h-6 rounded-full bg-amber-500 text-white font-black text-xs flex items-center justify-center shrink-0">
                    {umumToday.length}
                  </span>
                </div>
                <p
                  className="text-[11px] text-slate-400 italic truncate"
                  title={umumToday.map((u) => u.nama).join(', ')}
                >
                  {umumToday.length === 0
                    ? 'Belum ada pengunjung umum.'
                    : umumToday.map((u) => u.nama).join(', ')}
                </p>
              </div>
            </div>

            {/* 3. LEADERBOARD CARD (TOP 5 ALL-TIME — IDENTIK EMBED) */}
            <div className="bg-[#fffdf6] rounded-3xl border border-amber-200/90 shadow-2xs p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm text-slate-900">
                  <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Murid Terbanyak Kunjungan (Akumulasi All-Time)</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200/80 font-extrabold text-[11px] shrink-0">
                  Top 5
                </span>
              </div>

              <div className="space-y-2 pt-0.5">
                {topStudentsToDisplay.length === 0 ? (
                  <div className="py-5 px-4 text-center text-xs text-amber-900/60 italic bg-white rounded-2xl border border-amber-200/60">
                    Belum ada rekaman kunjungan murid.
                  </div>
                ) : (
                  topStudentsToDisplay.map((s, idx) => (
                    <div
                      key={idx}
                      className="bg-white hover:bg-amber-50/40 border border-amber-200/75 rounded-xl px-3 py-2 flex items-center justify-between gap-2.5 shadow-2xs transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {idx === 0 ? (
                          <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-2xs">
                            <Crown className="w-3.5 h-3.5" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-black text-[11px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </div>
                        )}
                        <div
                          className={`w-8 aspect-[3/4] rounded-lg overflow-hidden shrink-0 bg-slate-100 shadow-2xs ${
                            idx === 0
                              ? 'ring-2 ring-amber-400 border border-white'
                              : 'border border-slate-200'
                          }`}
                        >
                          <MemberPhoto
                            foto={s.foto}
                            jenisAnggota="Siswa"
                            jenisKelamin={s.jenisKelamin}
                            alt={s.nama}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <span className="text-xs font-extrabold text-slate-800 truncate">
                          {formatNamaGelarEYD(s.nama)} ({s.kelas})
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 font-extrabold text-[11px] shrink-0 whitespace-nowrap">
                        {s.count} Kunjungan
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 4. DIAGRAM ANALYTICS & GRAFIK TREN KUNJUNGAN CARD (IDENTIK EMBED) */}
            <div className="bg-white rounded-3xl border border-slate-200/85 shadow-sm p-4 sm:p-5 space-y-4">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#2563eb] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                      Diagram Analytics &amp; Grafik Tren Kunjungan
                    </h3>
                    <p className="text-[11px] text-slate-400 font-medium">
                      Visualisasi grafik frekuensi pemustaka &amp; statistik presisi
                    </p>
                  </div>
                </div>

                {/* Period Filter Pills */}
                <div className="bg-slate-50 p-1 rounded-xl border border-slate-200 flex items-center gap-1 self-start sm:self-center flex-wrap">
                  {(['hari', 'minggu', 'bulan', 'tahun', 'kustom'] as const).map((f) => {
                    const labels = {
                      hari: 'Hari Ini',
                      minggu: 'Mingguan',
                      bulan: 'Bulanan',
                      tahun: 'Tahunan',
                      kustom: 'Kustom',
                    };
                    const isActive = activePeriod === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => {
                          setActivePeriod(f);
                          setSelectedChartPointFilter(null);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'bg-[#2563eb] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {labels[f]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Range Date Pickers */}
              {activePeriod === 'kustom' && (
                <div className="bg-blue-50/70 border border-blue-200/90 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-blue-950 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                    Rentang Tanggal Kustom:
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg font-mono text-xs font-bold text-slate-800"
                    />
                    <span className="text-slate-500 font-bold">s/d</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg font-mono text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>
              )}

              {/* 3 Separate Metric Cards (Identik Embed) */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-[#f8fafc] border border-slate-200/80 rounded-2xl p-3">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    TOTAL TERDATA
                  </span>
                  <span className="text-base sm:text-xl font-black text-slate-900 mt-1 block">
                    {totalTerdata} Pemustaka
                  </span>
                </div>
                <div className="bg-[#f8fafc] border border-slate-200/80 rounded-2xl p-3">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    PUNCAK KUNJUNGAN
                  </span>
                  <span className="text-base sm:text-xl font-black text-emerald-600 mt-1 block">
                    {puncakKunjungan.count > 0 ? `${puncakKunjungan.time} (${puncakKunjungan.count})` : '-'}
                  </span>
                </div>
                <div className="bg-[#f8fafc] border border-slate-200/80 rounded-2xl p-3">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    RATA-RATA
                  </span>
                  <span className="text-base sm:text-xl font-black text-amber-500 mt-1 block">
                    {rataRata} {rataRataUnit}
                  </span>
                </div>
              </div>

              {/* 2 Charts Side-by-Side */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* Left Chart: Dynamic-Scale Smooth Area Spline (7 cols) */}
                <div className="md:col-span-7 rounded-2xl border border-slate-200/80 p-3.5 bg-white flex flex-col justify-between relative">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <TrendingUp className="w-3.5 h-3.5 text-[#2563eb]" />
                      <span>
                        Grafik Tren Kunjungan{' '}
                        {activePeriod === 'hari'
                          ? 'Hari Ini'
                          : activePeriod === 'minggu'
                          ? 'Mingguan'
                          : activePeriod === 'bulan'
                          ? 'Bulanan'
                          : activePeriod === 'tahun'
                          ? 'Tahunan'
                          : 'Kustom'}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-100">
                      Rekapitulasi Periode
                    </span>
                  </div>

                  {hoveredChartPoint && (
                    <div
                      className="absolute z-20 pointer-events-none px-2.5 py-1 bg-slate-900 text-white text-[11px] rounded-xl shadow-lg border border-slate-700 font-bold -translate-x-1/2 -translate-y-full"
                      style={{
                        left: `${(hoveredChartPoint.x / chartSvgWidth) * 100}%`,
                        top: `${Math.max(18, (hoveredChartPoint.y / chartSvgHeight) * 100)}%`,
                      }}
                    >
                      <div className="text-[10px] text-amber-300 font-mono">{hoveredChartPoint.label}</div>
                      <div>{hoveredChartPoint.count} Pengunjung</div>
                    </div>
                  )}

                  <div className="w-full pt-1">
                    <svg viewBox={`0 0 ${chartSvgWidth} ${chartSvgHeight}`} className="w-full h-44 overflow-visible">
                      <defs>
                        <linearGradient id="embedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.04" />
                        </linearGradient>
                      </defs>

                      {/* Dynamic Horizontal Grid Lines */}
                      {yAxisTicks.map((val) => {
                        const y = cPadTop + cPlotH - (val / niceMaxChart) * cPlotH;
                        return (
                          <g key={val}>
                            <line
                              x1={cPadLeft}
                              y1={y}
                              x2={chartSvgWidth - cPadRight}
                              y2={y}
                              stroke="#f1f5f9"
                              strokeWidth="1"
                            />
                            <text
                              x={cPadLeft - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-400 text-[9px] font-mono"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {chartAreaPath && <path d={chartAreaPath} fill="url(#embedAreaGrad)" />}
                      {chartCurvePath && (
                        <path d={chartCurvePath} fill="none" stroke="#2563eb" strokeWidth="2.4" />
                      )}

                      {chartPoints.map((pt, idx) => {
                        const isHovered = hoveredChartPoint?.label === pt.label;
                        const isSelected = selectedChartPointFilter === pt.key;
                        return (
                          <g
                            key={idx}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredChartPoint(pt)}
                            onMouseLeave={() => setHoveredChartPoint(null)}
                            onClick={() =>
                              setSelectedChartPointFilter(
                                selectedChartPointFilter === pt.key ? null : pt.key
                              )
                            }
                          >
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isSelected ? 6 : isHovered ? 5.5 : 4}
                              fill={isSelected ? '#10b981' : '#f59e0b'}
                              stroke="#1e293b"
                              strokeWidth="2"
                            />
                            <text
                              x={pt.x}
                              y={chartSvgHeight - 6}
                              textAnchor="middle"
                              className={`text-[9px] font-semibold ${
                                isSelected
                                  ? 'fill-emerald-700 font-black'
                                  : isHovered
                                  ? 'fill-slate-900'
                                  : 'fill-slate-500'
                              }`}
                            >
                              {pt.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Right Chart: Komposisi Pengunjung Donut (5 cols) */}
                <div className="md:col-span-5 rounded-2xl border border-slate-200/80 p-3.5 bg-white flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <BarChart3 className="w-3.5 h-3.5 text-[#2563eb]" />
                      <span>Komposisi Pengunjung</span>
                    </div>
                    {selectedCategoryFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryFilter('ALL')}
                        className="text-[10px] text-blue-600 hover:underline font-bold cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col items-center justify-center my-auto py-2">
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        {visitorComposition.total === 0 ? (
                          <circle
                            cx="50"
                            cy="50"
                            r="34"
                            fill="transparent"
                            stroke="#e2e8f0"
                            strokeWidth="16"
                          />
                        ) : (
                          <>
                            {visitorComposition.pSiswa > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                fill="transparent"
                                stroke="#2563eb"
                                strokeWidth={selectedCategoryFilter === 'Siswa' ? '18' : '16'}
                                strokeDasharray={`${visitorComposition.pSiswa * 213.63} 213.63`}
                                strokeDashoffset="0"
                                className="cursor-pointer transition-all hover:opacity-85"
                                onClick={() =>
                                  setSelectedCategoryFilter(
                                    selectedCategoryFilter === 'Siswa' ? 'ALL' : 'Siswa'
                                  )
                                }
                              />
                            )}
                            {visitorComposition.pGuru > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                fill="transparent"
                                stroke="#16a34a"
                                strokeWidth={selectedCategoryFilter === 'Guru' ? '18' : '16'}
                                strokeDasharray={`${visitorComposition.pGuru * 213.63} 213.63`}
                                strokeDashoffset={`-${visitorComposition.pSiswa * 213.63}`}
                                className="cursor-pointer transition-all hover:opacity-85"
                                onClick={() =>
                                  setSelectedCategoryFilter(
                                    selectedCategoryFilter === 'Guru' ? 'ALL' : 'Guru'
                                  )
                                }
                              />
                            )}
                            {visitorComposition.pUmum > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                fill="transparent"
                                stroke="#f59e0b"
                                strokeWidth={selectedCategoryFilter === 'Umum' ? '18' : '16'}
                                strokeDasharray={`${visitorComposition.pUmum * 213.63} 213.63`}
                                strokeDashoffset={`-${(visitorComposition.pSiswa + visitorComposition.pGuru) * 213.63}`}
                                className="cursor-pointer transition-all hover:opacity-85"
                                onClick={() =>
                                  setSelectedCategoryFilter(
                                    selectedCategoryFilter === 'Umum' ? 'ALL' : 'Umum'
                                  )
                                }
                              />
                            )}
                          </>
                        )}
                      </svg>
                    </div>

                    {/* Compact Horizontal Legend Identik Embed */}
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 mt-3 text-[11px] font-semibold text-slate-600">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCategoryFilter(
                            selectedCategoryFilter === 'Siswa' ? 'ALL' : 'Siswa'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 cursor-pointer ${
                          selectedCategoryFilter === 'Siswa' ? 'text-blue-700 font-black' : ''
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#2563eb] shrink-0" />
                        <span>Siswa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCategoryFilter(
                            selectedCategoryFilter === 'Guru' ? 'ALL' : 'Guru'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 cursor-pointer ${
                          selectedCategoryFilter === 'Guru' ? 'text-emerald-700 font-black' : ''
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0" />
                        <span>Guru / Staff / PPL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCategoryFilter(
                            selectedCategoryFilter === 'Umum' ? 'ALL' : 'Umum'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 cursor-pointer ${
                          selectedCategoryFilter === 'Umum' ? 'text-amber-700 font-black' : ''
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 shrink-0" />
                        <span>Tamu / Umum</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-[10px] text-slate-400 text-center font-medium pt-2 border-t border-slate-100">
                    Distribusi Siswa, Guru, Staff, PPL, Tamu
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* DOKUMEN CETAK LAPORAN KUNJUNGAN RESMI (DENGAN KOP SURAT)          */}
      {/* ================================================================= */}
      <div id="printable-kunjungan-report" className="hidden print:block bg-white text-black p-6">
        <div className="max-w-5xl mx-auto space-y-5 text-black">
          {/* Kop Surat Resmi dari Pengaturan */}
          <KopSurat settings={settings} />

          {/* Judul Laporan */}
          <div className="text-center pt-1 pb-2">
            <h2 className="text-base sm:text-lg font-black uppercase tracking-wide underline decoration-2 underline-offset-4 text-black">
              LAPORAN KUNJUNGAN &amp; AKTIVITAS PERPUSTAKAAN
            </h2>
            <p className="text-xs font-semibold text-slate-700 mt-1">
              Periode Filter: {activeFilterPeriodLabel}
            </p>
          </div>

          {/* 1. Ringkasan Statistik Kunjungan */}
          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              1. RINGKASAN STATISTIK KUNJUNGAN
            </h3>
            <div className="grid grid-cols-5 border border-black text-center text-xs">
              <div className="p-2.5 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-slate-700">TOTAL KUNJUNGAN</div>
                <div className="text-lg font-black text-black mt-0.5">{categoryDistribution.total}</div>
              </div>
              <div className="p-2.5 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-slate-700">SISWA</div>
                <div className="text-lg font-black text-black mt-0.5">
                  {categoryDistribution.items.find((i) => i.label === 'Siswa')?.count || 0}
                </div>
              </div>
              <div className="p-2.5 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-slate-700">GURU</div>
                <div className="text-lg font-black text-black mt-0.5">
                  {categoryDistribution.items.find((i) => i.label === 'Guru')?.count || 0}
                </div>
              </div>
              <div className="p-2.5 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-slate-700">TENDIK / STAFF</div>
                <div className="text-lg font-black text-black mt-0.5">
                  {categoryDistribution.items.find((i) => i.label === 'Tendik')?.count || 0}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-700">UMUM / TAMU</div>
                <div className="text-lg font-black text-black mt-0.5">
                  {categoryDistribution.items.find((i) => i.label === 'Umum')?.count || 0}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Peringkat Kunjungan Teraktif */}
          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              2. PERINGKAT KUNJUNGAN TERAKTIF
            </h3>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="border border-black p-2.5">
                <div className="font-black text-[11px] uppercase border-b border-black pb-1 mb-1.5">
                  Top 5 Siswa Teraktif
                </div>
                {topSiswaList.length === 0 ? (
                  <div className="text-[11px] italic text-slate-600">- Belum ada data -</div>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[11px]">
                    {topSiswaList.map((s, i) => (
                      <li key={i} className="truncate">
                        <span className="font-bold">{s.nama}</span> ({s.kelas}) — <strong>{s.count}x</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="border border-black p-2.5">
                <div className="font-black text-[11px] uppercase border-b border-black pb-1 mb-1.5">
                  Top 5 Guru &amp; Staff Teraktif
                </div>
                {topGuruStaffList.length === 0 ? (
                  <div className="text-[11px] italic text-slate-600">- Belum ada data -</div>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[11px]">
                    {topGuruStaffList.map((g, i) => (
                      <li key={i} className="truncate">
                        <span className="font-bold">{g.nama}</span> ({g.jabatan}) — <strong>{g.count}x</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="border border-black p-2.5">
                <div className="font-black text-[11px] uppercase border-b border-black pb-1 mb-1.5">
                  Top 5 Kelas / Rombel Teraktif
                </div>
                {topKelasList.length === 0 ? (
                  <div className="text-[11px] italic text-slate-600">- Belum ada data -</div>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[11px]">
                    {topKelasList.map((k, i) => (
                      <li key={i} className="truncate">
                        <span className="font-bold">{k.kelas}</span> — <strong>{k.count} Kunjungan</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>

          {/* 3. Daftar Hadir Pengunjung Perpustakaan */}
          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              3. DAFTAR HADIR PENGUNJUNG PERPUSTAKAAN ({displayedVisitors.length} DATA)
            </h3>
            <table className="w-full text-left text-[11px] border border-black border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-black font-bold text-black">
                  <th className="py-1.5 px-2 border-r border-black w-8 text-center">No</th>
                  <th className="py-1.5 px-2 border-r border-black w-28">Tanggal &amp; Jam</th>
                  <th className="py-1.5 px-2 border-r border-black w-28">NIS / NIP</th>
                  <th className="py-1.5 px-2 border-r border-black">Nama Lengkap</th>
                  <th className="py-1.5 px-2 border-r border-black w-20">Kategori</th>
                  <th className="py-1.5 px-2 border-r border-black w-28">Kelas / Unit</th>
                  <th className="py-1.5 px-2">Aktivitas / Keperluan</th>
                </tr>
              </thead>
              <tbody>
                {displayedVisitors.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-600 italic">
                      Tidak ada data kunjungan pada periode filter ini.
                    </td>
                  </tr>
                ) : (
                  displayedVisitors.map((v, idx) => (
                    <tr key={v.id} className="border-b border-black">
                      <td className="py-1.5 px-2 border-r border-black text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2 border-r border-black font-mono">
                        {v.tanggal} {v.waktuMasuk.slice(0, 5)}
                      </td>
                      <td className="py-1.5 px-2 border-r border-black font-mono">
                        {resolveMemberNis(v)}
                      </td>
                      <td className="py-1.5 px-2 border-r border-black font-bold">
                        {formatNamaGelarEYD(v.nama)}
                      </td>
                      <td className="py-1.5 px-2 border-r border-black">
                        {resolveCategoryLabel(v.jenisPengunjung)}
                      </td>
                      <td className="py-1.5 px-2 border-r border-black">
                        {v.kelas || v.asalInstansi || v.jenisPengunjung}
                      </td>
                      <td className="py-1.5 px-2">{v.keperluan}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Tanda Tangan Pengesahan */}
          <div className="pt-6 grid grid-cols-2 text-center text-xs leading-relaxed break-inside-avoid">
            <div>
              <p>Mengetahui,</p>
              <p className="font-bold">Kepala {settings.namaSekolah || 'SMA Negeri 1 Kudus'}</p>
              <div className="h-16 flex items-end justify-center font-bold underline">
                {settings.kepalaSekolah || '........................................'}
              </div>
              <div className="text-[11px]">NIP. {settings.nipKepalaSekolah || '........................'}</div>
            </div>

            <div>
              <p>
                Kudus, {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}
              </p>
              <p className="font-bold">Kepala Perpustakaan</p>
              <div className="h-16 flex items-end justify-center font-bold underline">
                {settings.kepalaPerpustakaan || '........................................'}
              </div>
              <div className="text-[11px]">NIP. {settings.nipKepalaPerpustakaan || '........................'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. SUCCESS MODAL POPUP                                            */}
      {/* ================================================================= */}
      {successModalInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md p-7 text-center space-y-4">
            {/* Foto Pengunjung / Anggota (Foto Resmi/Drive atau Dummy Otomatis), atau Centang Hijau untuk Rombel */}
            {successModalInfo.foto || successModalInfo.jenisAnggota ? (
              <div className="relative mx-auto w-24 h-24">
                <div className="w-24 h-24 rounded-full overflow-hidden shadow-lg border-4 border-emerald-500 ring-4 ring-emerald-100 bg-white">
                  <MemberPhoto
                    foto={successModalInfo.foto}
                    jenisAnggota={successModalInfo.jenisAnggota}
                    jenisKelamin={successModalInfo.jenisKelamin}
                    alt={successModalInfo.namaUser || 'Foto Pengunjung'}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md ring-2 ring-white">
                  <Check className="w-5 h-5 stroke-[3]" />
                </div>
              </div>
            ) : (
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <Check className="w-9 h-9 stroke-[3]" />
              </div>
            )}

            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-0.5 rounded-full">
                Presensi Berhasil Disimpan
              </span>
              <h3 className="text-xl font-black text-slate-950 pt-1">
                {successModalInfo.title}
              </h3>
              <p className="text-xs text-slate-500">
                {successModalInfo.subtitle}
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left text-xs space-y-1.5 font-medium">
              <div className="flex justify-between">
                <span className="text-slate-500">Waktu Masuk:</span>
                <span className="font-mono font-bold text-slate-900">
                  {successModalInfo.waktu}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kategori / Kelas:</span>
                <span className="font-bold text-blue-700 text-right">
                  {successModalInfo.kategoriKelas}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Aktivitas:</span>
                <span className="text-slate-800 font-semibold text-right">
                  {successModalInfo.keperluan}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSuccessModalInfo(null)}
              className="w-full py-3 bg-[#232b76] hover:bg-[#1a205c] text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all"
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 6. RESET PRESENSI MODAL (ADMIN ONLY)                              */}
      {/* ================================================================= */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <RotateCcw className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">Kelola &amp; Reset Data Presensi Kunjungan</h3>
                  <p className="text-xs text-slate-500">Pilih opsi reset data presensi perpustakaan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Anda dapat mereset data presensi kembali ke format contoh lengkap aktif SMA Negeri 1 Kudus (dengan pengunjung hari ini untuk pengujian cetak/unduh), atau mengosongkan seluruh rekaman untuk memulai pencatatan dari nol.
            </p>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleResetToFreshSample}
                className="w-full p-4 rounded-2xl border-2 border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 text-left transition-all cursor-pointer flex items-start gap-3 group"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5 group-hover:scale-105 transition-transform">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-blue-950">1. Reset &amp; Muat Data Contoh Lengkap (Disarankan)</div>
                  <div className="text-[11px] text-blue-800/80 mt-0.5 leading-snug">
                    Memuat rekaman presensi realistis hari ini untuk Siswa, Guru, Tendik, dan Tamu Umum. Seluruh grafik, peringkat, cetak PDF, dan unduh Excel langsung terisi dan siap diuji.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleClearAllVisits}
                className="w-full p-4 rounded-2xl border-2 border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 text-left transition-all cursor-pointer flex items-start gap-3 group"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5 group-hover:scale-105 transition-transform">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-rose-950">2. Kosongkan Seluruh Data Presensi (0 Data)</div>
                  <div className="text-[11px] text-rose-800/80 mt-0.5 leading-snug">
                    Menghapus seluruh rekaman presensi kunjungan untuk memulai pencatatan pengunjung baru dari nol secara bersih.
                  </div>
                </div>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pilihan Karakter Voice Over & Format Sapaan */}
      <VoiceOverSettingsModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        schoolName={settings?.namaSekolah || 'SMA Negeri 1 Kudus'}
        onSave={handleSaveVoiceConfig}
      />
    </div>
  );
};
