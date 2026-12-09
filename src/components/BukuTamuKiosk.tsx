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
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Anggota, JenisAnggota, BukuTamuVoiceConfig } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { voiceNotifier, VOICE_PERSONA_PRESETS } from '../utils/voiceNotifier';
import { MemberPhoto } from './MemberPhoto';
import { KopSurat } from './KopSurat';
import { executeReliablePrint } from '../utils/printAndDownload';
import { VoiceOverSettingsModal } from './VoiceOverSettingsModal';

interface BukuTamuKioskProps {
  dbState: DatabaseState;
  onCloseKiosk?: () => void;
  isStandalone?: boolean;
  isAdminOrPetugas?: boolean;
  isAdmin?: boolean;
}

// 1. Aktivitas Perpustakaan: Presensi Mandiri (Siswa, Guru, Tendik)
export const AKTIVITAS_MANDIRI_OPTIONS = [
  'Membaca Buku / Referensi',
  'Meminjam Buku',
  'Mengembalikan Buku',
  'Pelajaran Agama',
  'Konsultasi',
  'Bimbingan Kelompok',
  'Bimbingan Karya Ilmiah',
  'Perwalian',
  'Pendampingan TKA',
  'Mengajar',
  'Diskusi Organisasi',
  'Mengerjakan Tugas / PR',
  'Diskusi Kelompok Belajar',
  'Mengakses Internet',
  'Menggunakan Komputer',
  'Pendampingan Pembelajaran',
  'Bimbingan PPL',
  'Lainnya',
];

// 2. Aktivitas Perpustakaan: Presensi Rombel (Rombongan Belajar / Kelas)
export const AKTIVITAS_ROMBEL_OPTIONS = [
  'Jam Pelajaran',
  'Literasi Kelas',
  'Praktikum Penelitian & Referensi Koleksi',
  'Tugas Kelompok / Diskusi Rombel',
  'Orientasi & Bimbingan Pemustaka',
  'Bedah Buku / Reading Challenge',
  'Peminjaman & Pengembalian Rombongan',
  'Pemutaran Media / Edukasi Non-Buku',
  'Bimbingan Karya Tulis Ilmiah (KTI)',
];

// 3. Aktivitas Perpustakaan: Presensi Umum / Tamu Sekolah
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

  const localTodayStr = useMemo(() => {
    const year = currentTime.getFullYear();
    const month = String(currentTime.getMonth() + 1).padStart(2, '0');
    const day = String(currentTime.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, [currentTime]);

  const isoTodayStr = useMemo(() => {
    return currentTime.toISOString().split('T')[0];
  }, [currentTime]);

  const todayStr = localTodayStr;

  const isMatchToday = (k?: { tanggal?: string; createdAt?: string } | null) => {
    if (!k) return false;
    return (
      k.tanggal === localTodayStr ||
      k.tanggal === isoTodayStr ||
      Boolean(k.createdAt && (k.createdAt.startsWith(localTodayStr) || k.createdAt.startsWith(isoTodayStr)))
    );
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

  // --- STATE 1: PRESENSI MANDIRI ---
  const [mandiriIdentifier, setMandiriIdentifier] = useState('');
  const [mandiriNama, setMandiriNama] = useState('');
  const [mandiriKategori, setMandiriKategori] = useState<string>('');
  const [mandiriKelasUnit, setMandiriKelasUnit] = useState('');
  const [mandiriAktivitas, setMandiriAktivitas] = useState(AKTIVITAS_MANDIRI_OPTIONS[0]);
  const [matchedMember, setMatchedMember] = useState<Anggota | null>(null);
  const [lookupFeedback, setLookupFeedback] = useState<{ type: 'found' | 'not_found'; text: string } | null>(null);

  // Camera Scanner State for Mandiri
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // --- STATE 2: PRESENSI ROMBEL KELAS ---
  const [selectedRombelKelas, setSelectedRombelKelas] = useState('');
  const [selectedRombelIds, setSelectedRombelIds] = useState<string[]>([]);
  const [rombelSearch, setRombelSearch] = useState('');
  const [rombelAktivitas, setRombelAktivitas] = useState(AKTIVITAS_ROMBEL_OPTIONS[0]);

  // --- STATE 3: PRESENSI TAMU / UMUM ---
  const [tamuNama, setTamuNama] = useState('');
  const [tamuGender, setTamuGender] = useState<'L' | 'P'>('L');
  const [tamuNoHp, setTamuNoHp] = useState('');
  const [tamuInstansi, setTamuInstansi] = useState('');
  const [tamuAktivitas, setTamuAktivitas] = useState(AKTIVITAS_UMUM_OPTIONS[0]);

  // Audio, Voice Over & Fullscreen controls
  const [isAudioEnabled, setIsAudioEnabled] = useState<boolean>(() => voiceNotifier.getAudioEnabled());
  const [voiceConfig, setVoiceConfig] = useState<BukuTamuVoiceConfig>(() => voiceNotifier.getConfig());
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSyncingGas, setIsSyncingGas] = useState(false);
  const kioskRef = useRef<HTMLDivElement>(null);

  // Otomatis tarik data kunjungan terbaru dari Apps Script saat Kiosk Buku Tamu dibuka
  useEffect(() => {
    if (settings?.bukuTamuGasUrl && settings?.bukuTamuGasAutoSync !== false) {
      void db.pullVisitsFromBukuTamuGas({ force: false }).catch(() => {});
    }
  }, [settings?.bukuTamuGasUrl, settings?.bukuTamuGasAutoSync]);

  const handleManualGasSync = async () => {
    if (isSyncingGas) return;
    setIsSyncingGas(true);
    try {
      const res = await db.syncBukuTamuGasBidirectional();
      voiceNotifier.notify({
        type: res.ok ? 'success' : 'warning',
        title: res.ok ? 'Sinkronisasi Buku Tamu Berhasil' : 'Perlu Pengaturan Akses Apps Script',
        message: res.message,
      });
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
  const [filterDate, setFilterDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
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

  const applyMatchedMember = (found: Anggota | null, showNotFoundAlert = false) => {
    if (found) {
      setMatchedMember(found);
      setMandiriNama(found.nama);
      setMandiriKategori(found.jenisAnggota);
      const unitOrClass =
        found.kelas && found.kelas !== '-'
          ? found.kelas
          : found.keterangan && found.keterangan.trim()
          ? found.keterangan
          : found.jenisAnggota === 'Guru'
          ? 'Guru Mata Pelajaran'
          : found.jenisAnggota === 'Tenaga Kependidikan'
          ? 'Tenaga Kependidikan'
          : 'Siswa SMASA';
      setMandiriKelasUnit(unitOrClass);
      setLookupFeedback({
        type: 'found',
        text: `Data ditemukan: ${found.nama} (${found.jenisAnggota} • ${unitOrClass})`,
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

  const handleMandiriIdentifierChange = (val: string) => {
    setMandiriIdentifier(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setMatchedMember(null);
      setMandiriNama('');
      setMandiriKategori('');
      setMandiriKelasUnit('');
      setLookupFeedback(null);
      return;
    }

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
    } else {
      setMatchedMember(null);
      setLookupFeedback(null);
    }
  };

  const handleClickCariMandiri = () => {
    if (!mandiriIdentifier.trim()) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Masukkan NIS / NIP / NISN',
        message: 'Silakan ketik atau scan Nomor Anggota / NIS / NISN / NIP terlebih dahulu.',
      });
      return;
    }
    const found = findMemberByQuery(mandiriIdentifier);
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

    const newVisit = db.recordVisit(
      finalName,
      finalKategori,
      mandiriAktivitas,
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

    setMandiriIdentifier('');
    setMandiriNama('');
    setMandiriKategori('');
    setMandiriKelasUnit('');
    setMatchedMember(null);
    setLookupFeedback(null);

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

    const created = db.recordVisitsRombelBatch(
      selectedRombelIds,
      selectedRombelKelas,
      rombelAktivitas
    );

    const nowTime = new Date().toTimeString().split(' ')[0];
    setSuccessModalInfo({
      title: `Presensi Rombel ${selectedRombelKelas} Berhasil!`,
      subtitle: `Tercatat kehadiran ${created.length} siswa rombongan belajar kelas ${selectedRombelKelas}.`,
      waktu: `${nowTime} WIB`,
      kategoriKelas: `Rombel Kelas ${selectedRombelKelas} (${created.length} Siswa)`,
      keperluan: rombelAktivitas,
      count: created.length,
      namaUser: `Kelas ${selectedRombelKelas}`,
    });

    if (isAudioEnabled) {
      const namaSekolahAtauPerpus = settings?.namaSekolah || 'SMA Negeri 1 Kudus';
      voiceNotifier.welcomeVisitor(`Rombongan Belajar Kelas ${selectedRombelKelas}`, namaSekolahAtauPerpus);
    }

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
        message: 'Silakan isi Instansi / Asal / Alamat pengunjung terlebih dahulu.',
      });
      return;
    }

    const newVisit = db.recordVisit(
      tamuNama.trim(),
      'Umum',
      tamuAktivitas,
      undefined,
      tamuInstansi.trim(),
      tamuNoHp.trim() || undefined,
      tamuInstansi.trim(),
      tamuGender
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

    setTamuNama('');
    setTamuNoHp('');
    setTamuInstansi('');
    setTamuGender('L');
    setTamuAktivitas('Studi Banding / Kunjungan Dinas');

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
      const iso = d.toISOString().split('T')[0];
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
  }, [kunjungan, localTodayStr, isoTodayStr]);

  const sortedTodayVisits = useMemo(() => {
    return [...todayVisits].sort((a, b) => {
      const timeA = a.waktuMasuk || '00:00:00';
      const timeB = b.waktuMasuk || '00:00:00';
      return timeB.localeCompare(timeA);
    });
  }, [todayVisits]);

  const activeDayVisits = useMemo(() => {
    if (!filterDate || filterDate === localTodayStr || filterDate === isoTodayStr) {
      return sortedTodayVisits;
    }
    return kunjungan
      .filter((k) => k.tanggal === filterDate)
      .sort((a, b) => (b.waktuMasuk || '').localeCompare(a.waktuMasuk || ''));
  }, [kunjungan, filterDate, localTodayStr, isoTodayStr, sortedTodayVisits]);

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
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'ALL' | 'Siswa' | 'Guru' | 'Umum'>('ALL');
  const [feedViewMode, setFeedViewMode] = useState<'sync' | 'hari' | 'semua' | 'kustom'>('sync');
  const [feedCustomStartDate, setFeedCustomStartDate] = useState<string>(todayStr);
  const [feedCustomEndDate, setFeedCustomEndDate] = useState<string>(todayStr);
  const [feedSearch, setFeedSearch] = useState<string>('');

  // Synchronized visits for active period
  const periodVisits = useMemo(() => {
    if (activePeriod === 'hari') {
      return kunjungan.filter(isMatchToday);
    }
    if (activePeriod === 'minggu') {
      const now = new Date(currentTime);
      const past7 = new Date(now);
      past7.setDate(past7.getDate() - 6);
      const y = past7.getFullYear();
      const m = String(past7.getMonth() + 1).padStart(2, '0');
      const d = String(past7.getDate()).padStart(2, '0');
      const past7Str = `${y}-${m}-${d}`;
      return kunjungan.filter((k) => k.tanggal && k.tanggal >= past7Str && k.tanggal <= todayStr);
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

  // Backward compatibility alias for heroVisits and analyticsVisits
  const heroVisits = periodVisits;
  const analyticsVisits = periodVisits;

  // Distinct classes that visited during active period
  const periodClasses = useMemo(() => {
    const classSet = new Set<string>();
    periodVisits.forEach((k) => {
      const isStudent =
        k.jenisPengunjung === 'Siswa' ||
        (!['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(k.jenisPengunjung));
      const cls = (k.kelas || '').trim();
      if (isStudent && cls && cls !== '-' && cls.toLowerCase() !== 'siswa' && cls.toLowerCase() !== 'umum') {
        classSet.add(cls);
      }
    });
    return Array.from(classSet).sort();
  }, [periodVisits]);

  // Guru, Staff, PPL that visited during active period
  const periodGuruStaff = useMemo(() => {
    const map = new Map<string, { nama: string; jabatan: string; count: number }>();
    periodVisits.forEach((k) => {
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
            jabatan: k.kelas || k.jenisPengunjung,
            count: 1,
          });
        }
      }
    });
    return Array.from(map.values());
  }, [periodVisits]);

  // Umum / Tamu that visited during active period
  const periodUmum = useMemo(() => {
    const map = new Map<string, { nama: string; instansi: string; count: number }>();
    periodVisits.forEach((k) => {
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
  }, [periodVisits]);

  // Dynamic Chart points based on activePeriod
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
      // Past 7 days
      const daysArr: Array<{ key: string; label: string; count: number }> = [];
      const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
      const now = new Date(currentTime);
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;
        const label = `${dayNames[d.getDay()]} (${day}/${m})`;
        const count = periodVisits.filter((v) => v.tanggal === iso).length;
        daysArr.push({ key: iso, label, count });
      }
      return daysArr;
    }

    if (activePeriod === 'bulan') {
      // 5 blocks across the month
      const weeksArr = [
        { key: 'w1', label: 'Mg 1 (1-7)', count: 0 },
        { key: 'w2', label: 'Mg 2 (8-14)', count: 0 },
        { key: 'w3', label: 'Mg 3 (15-21)', count: 0 },
        { key: 'w4', label: 'Mg 4 (22-28)', count: 0 },
        { key: 'w5', label: 'Mg 5 (29+)', count: 0 },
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

  const totalTerdata = useMemo(() => {
    return periodVisits.length;
  }, [periodVisits]);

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

  // Cubic bezier spline path builder for smooth curve
  const chartSvgWidth = 460;
  const chartSvgHeight = 190;
  const cPadLeft = 32;
  const cPadRight = 18;
  const cPadTop = 20;
  const cPadBottom = 28;
  const cPlotW = chartSvgWidth - cPadLeft - cPadRight;
  const cPlotH = chartSvgHeight - cPadTop - cPadBottom;
  const maxChartCount = Math.max(10, ...dynamicChartData.map((d) => d.count));

  const chartPoints = dynamicChartData.map((d, i) => {
    const divisor = dynamicChartData.length > 1 ? dynamicChartData.length - 1 : 1;
    const x = cPadLeft + (i / divisor) * cPlotW;
    const y = cPadTop + cPlotH - (d.count / maxChartCount) * cPlotH;
    return { x, y, label: d.label, count: d.count, key: d.key };
  });

  const chartCurvePath = useMemo(() => {
    if (chartPoints.length < 2) return '';
    let d = `M ${chartPoints[0].x},${chartPoints[0].y}`;
    for (let i = 0; i < chartPoints.length - 1; i++) {
      const p0 = chartPoints[i === 0 ? i : i - 1];
      const p1 = chartPoints[i];
      const p2 = chartPoints[i + 1];
      const p3 = chartPoints[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;

      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
    }
    return d;
  }, [chartPoints]);

  const chartAreaPath = useMemo(() => {
    if (!chartCurvePath || chartPoints.length === 0) return '';
    const bottomY = cPadTop + cPlotH;
    return `${chartCurvePath} L ${chartPoints[chartPoints.length - 1].x},${bottomY} L ${chartPoints[0].x},${bottomY} Z`;
  }, [chartCurvePath, chartPoints, cPadTop, cPlotH]);

  // Filtered feed visitors in Informasi Kedatangan Pengunjung & Tamu
  const feedVisits = useMemo(() => {
    let baseList = periodVisits;
    if (feedViewMode === 'hari') {
      baseList = todayVisits;
    } else if (feedViewMode === 'semua') {
      baseList = kunjungan;
    } else if (feedViewMode === 'kustom') {
      baseList = kunjungan.filter((k) => {
        if (!k.tanggal) return false;
        if (feedCustomStartDate && k.tanggal < feedCustomStartDate) return false;
        if (feedCustomEndDate && k.tanggal > feedCustomEndDate) return false;
        return true;
      });
    }

    return baseList.filter((v) => {
      // Category filter
      if (selectedCategoryFilter !== 'ALL') {
        const cat = resolveCategoryLabel(v.jenisPengunjung);
        if (selectedCategoryFilter === 'Siswa' && cat !== 'Siswa') return false;
        if (selectedCategoryFilter === 'Guru' && (cat !== 'Guru' && cat !== 'Tendik')) return false;
        if (selectedCategoryFilter === 'Umum' && cat !== 'Umum') return false;
      }
      // Point filter if user clicked a chart point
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
      // Search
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
  }, [periodVisits, feedViewMode, todayVisits, kunjungan, selectedCategoryFilter, selectedChartPointFilter, activePeriod, feedSearch, feedCustomStartDate, feedCustomEndDate]);

  // Real Top 5 Murid Terbanyak Kunjungan (Akumulasi All-Time)
  const topStudentsToDisplay = useMemo(() => {
    const map = new Map<string, { nama: string; kelas: string; count: number }>();
    kunjungan
      .filter(
        (v) =>
          v.jenisPengunjung === 'Siswa' ||
          !['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(v.jenisPengunjung)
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
            kelas: v.kelas || 'Siswa',
            count: 1,
          });
        }
      });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [kunjungan]);

  return (
    <div
      ref={kioskRef}
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#eef2ff] overflow-y-auto p-4 sm:p-6'
          : 'w-full p-4 sm:p-6 bg-[#f1f5f9] rounded-3xl'
      }`}
    >
      <div className="max-w-[1500px] mx-auto space-y-6">
        {/* ============================================================= */}
        {/* HEADER BIRU RESMI BUKU TAMU PERPUSTAKAAN DIGITAL              */}
        {/* ============================================================= */}
        <div className="bg-gradient-to-r from-[#1746c9] via-[#1a56db] to-[#1e40af] text-white p-5 sm:p-6 rounded-3xl shadow-lg border border-blue-400/25 flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden">
          {/* Efek Radial Glow Halus di Sudut Kanan */}
          <div className="absolute right-0 top-0 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

          {/* Sisi Kiri: Ikon Buku Emas & Identitas Perpustakaan */}
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <BookOpen className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Buku Tamu Perpustakaan Digital
              </h2>
              <p className="text-xs sm:text-sm font-bold text-white tracking-wider uppercase mt-0.5">
                {settings.namaPerpustakaan
                  ? settings.namaPerpustakaan.toUpperCase()
                  : settings.namaSekolah
                  ? `PERPUSTAKAAN ${settings.namaSekolah.toUpperCase()}`
                  : 'PERPUSTAKAAN SMA NEGERI 1 KUDUS'}
              </p>
              <p className="text-[11px] sm:text-xs text-blue-100/90 italic font-medium mt-0.5">
                "{settings.tagline || 'Bersinergi • Berinovasi • Berprestasi'}"
              </p>
            </div>
          </div>

          {/* Sisi Kanan: Widget Jam Digital WIB, Tanggal & Tombol Audio/Fullscreen */}
          <div className="flex items-center gap-3 relative z-10 self-start md:self-center flex-wrap">
            {/* Box Widget Tanggal & Jam WIB */}
            <div className="bg-[#0f2c85]/70 backdrop-blur-md border border-white/15 rounded-2xl px-5 py-2.5 shadow-inner flex flex-col justify-center min-w-[210px]">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-100">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                <span>{dateFormatted}</span>
              </div>
              <div className="flex items-center gap-2 font-mono font-black text-amber-400 text-base sm:text-lg mt-0.5 tracking-wide">
                <Clock className="w-4 h-4 text-amber-400" />
                <span>{timeFormatted} WIB</span>
              </div>
            </div>

            {/* Tombol Audio Sapaan (Mute / Unmute) */}
            <button
              type="button"
              onClick={handleToggleAudio}
              className="w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer shadow-sm shrink-0"
              title={isAudioEnabled ? 'Matikan Suara Sapaan' : 'Aktifkan Suara Sapaan'}
            >
              {isAudioEnabled ? (
                <Volume2 className="w-5 h-5 text-amber-300" />
              ) : (
                <VolumeX className="w-5 h-5 text-slate-300" />
              )}
            </button>

            {/* Tombol Pilihan Suara Voice Over */}
            <button
              type="button"
              onClick={() => setIsVoiceModalOpen(true)}
              className="h-11 px-3 sm:px-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center gap-2 transition-all cursor-pointer shadow-sm shrink-0 group"
              title="Pilih karakter suara voice over & format kalimat sapaan"
            >
              <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
                <Mic className="w-4 h-4" />
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-[10px] text-blue-200 font-bold uppercase leading-none">Voice Over</div>
                <div className="text-xs font-black text-white leading-tight">
                  {VOICE_PERSONA_PRESETS[voiceConfig.persona]?.label || 'Wanita Ramah'}
                </div>
              </div>
            </button>

            {/* Tombol Fullscreen / Layar Penuh Kiosk */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer shadow-sm shrink-0"
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Kiosk)'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-5 h-5 text-white" />
              ) : (
                <Maximize2 className="w-5 h-5 text-white" />
              )}
            </button>
          </div>
        </div>

        {/* Quick Kiosk Action Bar: Cetak Laporan, Unduh Excel, Unduh CSV, Reset Data (Hanya Muncul di Admin Saja) */}
        {isAdmin && (
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Layanan Presensi Mandiri &amp; Rombel Siswa
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-black">
                {kunjungan.length} Data Tersimpan
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black">
                {totalHariIni} Hadir Hari Ini
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {settings?.bukuTamuGasUrl && (
                <button
                  type="button"
                  disabled={isSyncingGas}
                  onClick={handleManualGasSync}
                  className="px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-55 text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Tarik isi & kirim data kunjungan 2 arah ke Google Apps Script"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGas ? 'animate-spin' : ''}`} />
                  <span>{isSyncingGas ? 'Menyinkronkan...' : 'Sinkron 2 Arah'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePrintOfficialReport}
                className="px-3.5 py-2 bg-[#232b76] hover:bg-[#1a205c] text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Cetak Laporan Kunjungan dengan Kop Surat Resmi"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Laporan (PDF)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportVisitors('xlsx')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Unduh Data Kunjungan format Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Unduh Excel</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportVisitors('csv')}
                className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="Unduh Data Kunjungan format CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Pilihan Karakter Suara & Format Sapaan Voice Over"
              >
                <Mic className="w-3.5 h-3.5 text-indigo-600" />
                <span>Pilihan Voice Over</span>
              </button>

              <button
                type="button"
                onClick={() => setIsResetModalOpen(true)}
                className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                title="Reset / Kosongkan Data Presensi"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                <span>Reset Presensi</span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ============================================================= */}
          {/* SISI KIRI (5 COLS): FORM PRESENSI & RIWAYAT KEDATANGAN         */}
          {/* ============================================================= */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-5">
          {/* 1. TOP 3 TABS: Mandiri | Rombel Kelas | Umum */}
          <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveMode('mandiri')}
              className={`py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 font-black text-xs transition-all cursor-pointer ${
                activeMode === 'mandiri'
                  ? 'bg-[#1e2b6e] text-white shadow-md'
                  : 'bg-[#f4f7f6] hover:bg-white text-slate-700'
              }`}
            >
              <IdCard
                className={`w-5 h-5 ${
                  activeMode === 'mandiri' ? 'text-amber-400' : 'text-amber-500'
                }`}
              />
              <span>Mandiri</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('rombel')}
              className={`py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 font-black text-xs transition-all cursor-pointer ${
                activeMode === 'rombel'
                  ? 'bg-[#1e2b6e] text-white shadow-md'
                  : 'bg-[#f4f7f6] hover:bg-white text-slate-700'
              }`}
            >
              <Users
                className={`w-5 h-5 ${
                  activeMode === 'rombel' ? 'text-emerald-300' : 'text-emerald-600'
                }`}
              />
              <span>Rombel Kelas</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('umum')}
              className={`py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 font-black text-xs transition-all cursor-pointer ${
                activeMode === 'umum'
                  ? 'bg-[#1e2b6e] text-white shadow-md'
                  : 'bg-[#fcf7f2] hover:bg-white text-slate-700'
              }`}
            >
              <Building2
                className={`w-5 h-5 ${
                  activeMode === 'umum' ? 'text-amber-300' : 'text-amber-600'
                }`}
              />
              <span>Umum</span>
            </button>
          </div>

          {/* 2. FORM PRESENSI SESUAI MODE */}
          {activeMode === 'mandiri' && (
            <form onSubmit={handleSubmitMandiri} className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-800">
                  <QrCode className="w-4 h-4 text-[#1e2b6e]" />
                  <span>Scan / Input NIS/NIP</span>
                </div>

                <button
                  type="button"
                  onClick={toggleCameraScanner}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#eff6ff] hover:bg-[#dbeafe] text-[#1e2b6e] border border-blue-200 transition-all cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isCameraOpen ? 'Tutup Kamera' : 'Buka Kamera'}</span>
                </button>
              </div>

              {isCameraOpen && (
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

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  NOMOR ANGGOTA / NIS / NIP
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={mandiriIdentifier}
                    onChange={(e) => handleMandiriIdentifierChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleClickCariMandiri();
                      }
                    }}
                    placeholder="Scan Barcode Kartu / Ketik NIS..."
                    className="w-full pl-4 pr-20 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#1e2b6e] transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleClickCariMandiri}
                    className="absolute right-1.5 px-4 py-2 bg-[#1e2b6e] hover:bg-[#162050] text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    Cari
                  </button>
                </div>

                {lookupFeedback && (
                  <div
                    className={`mt-2 px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-2.5 ${
                      lookupFeedback.type === 'found'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {lookupFeedback.type === 'found' && matchedMember ? (
                      <div className="w-8 h-9 rounded-lg overflow-hidden border border-emerald-300 shadow-2xs shrink-0 bg-white">
                        <MemberPhoto
                          foto={matchedMember.foto}
                          jenisAnggota={matchedMember.jenisAnggota}
                          jenisKelamin={matchedMember.jenisKelamin}
                          alt={matchedMember.nama}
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
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  NAMA LENGKAP
                </label>
                <input
                  type="text"
                  required
                  value={mandiriNama}
                  onChange={(e) => setMandiriNama(e.target.value)}
                  placeholder="Nama Siswa / Guru / Staff / PPL"
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#1e2b6e] transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                    KATEGORI
                  </label>
                  <input
                    type="text"
                    value={mandiriKategori}
                    onChange={(e) => setMandiriKategori(e.target.value)}
                    placeholder="Siswa / Guru / Staff / PPL"
                    className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#1e2b6e]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                    KELAS / UNIT
                  </label>
                  <input
                    type="text"
                    value={mandiriKelasUnit}
                    onChange={(e) => setMandiriKelasUnit(e.target.value)}
                    placeholder="X MIPA 1 / Tata Usaha"
                    className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#1e2b6e]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  AKTIVITAS DI PERPUSTAKAAN <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={mandiriAktivitas}
                  onChange={(e) => setMandiriAktivitas(e.target.value)}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:bg-white focus:border-[#1e2b6e] cursor-pointer"
                >
                  {AKTIVITAS_MANDIRI_OPTIONS.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  className="w-full py-3.5 px-5 bg-[#1e2b6e] hover:bg-[#162050] text-white font-black text-xs sm:text-sm rounded-2xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.99]"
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
            <form onSubmit={handleSubmitRombel} className="space-y-4">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  PILIH KELAS ROMBONGAN BELAJAR <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={selectedRombelKelas}
                  onChange={(e) => handleSelectRombelClass(e.target.value)}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-300 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
                >
                  <option value="">-- Pilih Kelas Rombel --</option>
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
                  <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleToggleAllRombelStudents}
                      className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      {selectedRombelIds.length === studentsInSelectedClass.length &&
                      studentsInSelectedClass.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                      <span>
                        Pilih Semua ({selectedRombelIds.length}/{studentsInSelectedClass.length} Siswa)
                      </span>
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/60">
                    {filteredRombelStudents.map((siswa, idx) => {
                      const isChecked = selectedRombelIds.includes(siswa.id);
                      return (
                        <label
                          key={siswa.id}
                          onClick={() => handleToggleRombelStudent(siswa.id)}
                          className={`px-3 py-2 flex items-center justify-between gap-3 text-xs cursor-pointer select-none ${
                            isChecked ? 'bg-emerald-50/70' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="w-4 h-4 rounded text-emerald-600 focus:ring-0 cursor-pointer"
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
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  AKTIVITAS DI PERPUSTAKAAN <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={rombelAktivitas}
                  onChange={(e) => setRombelAktivitas(e.target.value)}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
                >
                  {AKTIVITAS_ROMBEL_OPTIONS.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={!selectedRombelKelas || selectedRombelIds.length === 0}
                  className="w-full py-3.5 px-5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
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
            <form onSubmit={handleSubmitUmum} className="space-y-4">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  NAMA LENGKAP <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={tamuNama}
                  onChange={(e) => setTamuNama(e.target.value)}
                  placeholder="Nama Lengkap Pengunjung"
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-[#1e2b6e] transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                    JENIS KELAMIN
                  </label>
                  <select
                    value={tamuGender}
                    onChange={(e) => setTamuGender(e.target.value as 'L' | 'P')}
                    className="w-full px-3.5 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-[#1e2b6e] cursor-pointer"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                    NO. KONTAK / HP
                  </label>
                  <input
                    type="text"
                    value={tamuNoHp}
                    onChange={(e) => setTamuNoHp(e.target.value)}
                    placeholder="0812xxxx"
                    className="w-full px-3.5 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-[#1e2b6e]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  INSTANSI / ASAL / ALAMAT <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={tamuInstansi}
                  onChange={(e) => setTamuInstansi(e.target.value)}
                  placeholder="Contoh: Dinas Pendidikan / Wali Murid / Umum"
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-[#1e2b6e] transition-all"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                  AKTIVITAS DI PERPUSTAKAAN <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={tamuAktivitas}
                  onChange={(e) => setTamuAktivitas(e.target.value)}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-[#1e2b6e] cursor-pointer"
                >
                  {AKTIVITAS_UMUM_OPTIONS.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  className="w-full py-3.5 px-5 bg-[#f5820b] hover:bg-[#e07200] text-slate-950 font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4 fill-slate-950" />
                  <span>Simpan Presensi Umum</span>
                </button>
              </div>
            </form>
          )}

          {/* 3. INFORMASI KEDATANGAN PENGUNJUNG & TAMU (SINKRON & RESPONSIF) */}
          <div className="rounded-2xl border border-slate-200/90 p-4 bg-white space-y-3 shadow-2xs">
            {/* Header with Title and Live Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <Clock className="w-4 h-4 text-[#1e2b6e]" />
                <h3 className="font-black text-xs text-slate-800">
                  Informasi Kedatangan Pengunjung &amp; Tamu
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white font-black text-[10px] self-start sm:self-center shadow-2xs">
                {feedVisits.length} Pengunjung
              </span>
            </div>

            {/* View Mode Switcher: Sinkron Periode | Hari Ini | Semua | Kustom */}
            <div className="flex items-center justify-between gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold overflow-x-auto">
              <button
                type="button"
                onClick={() => setFeedViewMode('sync')}
                className={`flex-1 py-1 px-2 rounded-lg transition-all cursor-pointer text-center whitespace-nowrap ${
                  feedViewMode === 'sync'
                    ? 'bg-white text-blue-900 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Mengikuti pilihan periode di diagram & grafik"
              >
                Sinkron Periode ({activePeriod})
              </button>
              <button
                type="button"
                onClick={() => setFeedViewMode('hari')}
                className={`flex-1 py-1 px-2 rounded-lg transition-all cursor-pointer text-center whitespace-nowrap ${
                  feedViewMode === 'hari'
                    ? 'bg-white text-blue-900 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hari Ini ({todayVisits.length})
              </button>
              <button
                type="button"
                onClick={() => setFeedViewMode('semua')}
                className={`flex-1 py-1 px-2 rounded-lg transition-all cursor-pointer text-center whitespace-nowrap ${
                  feedViewMode === 'semua'
                    ? 'bg-white text-blue-900 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({kunjungan.length})
              </button>
              <button
                type="button"
                onClick={() => setFeedViewMode('kustom')}
                className={`flex-1 py-1 px-2 rounded-lg transition-all cursor-pointer text-center whitespace-nowrap ${
                  feedViewMode === 'kustom'
                    ? 'bg-white text-blue-900 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Pilih rentang tanggal khusus untuk mengecek data kedatangan pengunjung"
              >
                Kustom
              </button>
            </div>

            {/* Custom Range Picker for Visitor Feed */}
            {feedViewMode === 'kustom' && (
              <div className="bg-blue-50/80 border border-blue-200/90 rounded-xl p-2.5 space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-[11px] font-bold text-blue-950">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    Cek Data Pengunjung Rentang Tanggal:
                  </span>
                  <span className="text-[10px] bg-blue-200 text-blue-950 px-2 py-0.5 rounded-full font-extrabold">
                    {feedVisits.length} Data
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={feedCustomStartDate}
                    onChange={(e) => setFeedCustomStartDate(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs font-mono font-bold text-slate-800 shadow-2xs focus:outline-blue-600"
                  />
                  <span className="text-slate-500 text-xs font-bold">s/d</span>
                  <input
                    type="date"
                    value={feedCustomEndDate}
                    onChange={(e) => setFeedCustomEndDate(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs font-mono font-bold text-slate-800 shadow-2xs focus:outline-blue-600"
                  />
                </div>
              </div>
            )}

            {/* Quick Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[10px] font-extrabold">
              {(['ALL', 'Siswa', 'Guru', 'Umum'] as const).map((cat) => {
                const isActive = selectedCategoryFilter === cat;
                const label =
                  cat === 'ALL'
                    ? 'Semua Kategori'
                    : cat === 'Guru'
                    ? 'Guru & Tendik'
                    : cat === 'Umum'
                    ? 'Umum / Tamu'
                    : 'Siswa';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-[#1e2b6e] text-white border-[#1e2b6e] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Active Point Filter Chip (if user clicked a bar/point on chart) */}
            {selectedChartPointFilter && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 flex items-center justify-between text-xs text-amber-900 font-bold">
                <span className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-amber-600" />
                  Filter Titik Grafik: <strong>{selectedChartPointFilter}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedChartPointFilter(null)}
                  className="text-amber-800 hover:text-amber-950 underline text-[11px] cursor-pointer"
                >
                  Reset Filter Titik
                </button>
              </div>
            )}

            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
                placeholder="Cari nama, kelas, NIS, atau instansi..."
                className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-blue-600 transition-all font-medium"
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

            {/* Visitor List (Full scrollable stream, no arbitrary 10 slice cut-off) */}
            {feedVisits.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 space-y-1">
                <Users className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500 font-medium">
                  {feedSearch || selectedChartPointFilter || selectedCategoryFilter !== 'ALL'
                    ? 'Tidak ada pengunjung yang sesuai filter pencarian.'
                    : 'Belum ada kedatangan pengunjung pada periode ini.'}
                </p>
                <p className="text-[10px] text-slate-400">
                  Presensi yang baru disimpan akan langsung muncul di sini secara otomatis.
                </p>
              </div>
            ) : (
              <div className="max-h-64 sm:max-h-72 overflow-y-auto divide-y divide-slate-100 pr-1 space-y-1">
                {feedVisits.map((v) => {
                  const isSiswa = v.jenisPengunjung === 'Siswa' || (!['Guru', 'Tenaga Kependidikan', 'Umum', 'Tamu'].includes(v.jenisPengunjung));
                  const isGuru = v.jenisPengunjung === 'Guru' || v.jenisPengunjung === 'Tenaga Kependidikan';
                  return (
                    <div
                      key={v.id}
                      className="py-2.5 px-2 rounded-xl hover:bg-slate-50/90 transition-colors flex items-center justify-between text-xs gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900 truncate max-w-[190px]">
                            {v.nama}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shrink-0 ${
                              isSiswa
                                ? 'bg-blue-100 text-blue-700'
                                : isGuru
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {v.kelas || v.asalInstansi || v.jenisPengunjung}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                          <span>{v.waktuMasuk ? v.waktuMasuk.slice(0, 5) : '--:--'} WIB</span>
                          <span>•</span>
                          <span>{v.tanggal}</span>
                          {isMatchToday(v) && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 rounded-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Hari ini
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-1 rounded-lg shrink-0 truncate max-w-[130px] border border-slate-200/60">
                        {v.keperluan}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ============================================================= */}
        {/* SISI KANAN (7 COLS): HERO, SUMMARY, LEADERBOARD & CHARTS      */}
        {/* ============================================================= */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. TOP HERO CARD (DARK NAVY) */}
          <div className="bg-[#101838] rounded-3xl p-6 text-white shadow-md relative overflow-hidden flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-amber-400 font-black text-xs uppercase tracking-wider">
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                  <span>
                    {activePeriod === 'hari' && 'TOTAL PENGUNJUNG HARI INI'}
                    {activePeriod === 'minggu' && 'TOTAL PENGUNJUNG MINGGU INI (7 HARI TERAKHIR)'}
                    {activePeriod === 'bulan' && 'TOTAL PENGUNJUNG BULAN INI'}
                    {activePeriod === 'tahun' && 'TOTAL PENGUNJUNG TAHUN INI'}
                    {activePeriod === 'kustom' && `TOTAL PENGUNJUNG (${customStartDate} s/d ${customEndDate})`}
                  </span>
                </div>
                <div className="text-5xl font-black text-white mt-1.5 tracking-tight">
                  {periodVisits.length}
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  {settings.namaPerpustakaan || 'Perpustakaan SMA Negeri 1 Kudus'}
                </div>
              </div>

              {/* Period Filter Pills (Synchronized across all analytics & feeds) */}
              <div className="bg-[#0b1026] p-1 rounded-full border border-white/10 flex items-center gap-1 self-start sm:self-center overflow-x-auto max-w-full">
                {(['hari', 'minggu', 'bulan', 'tahun', 'kustom'] as const).map((p) => {
                  const labels = {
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
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#f59e0b] text-slate-950 shadow-xs font-black'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {labels[p]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. THREE SUMMARY CARDS (KELAS, GURU/STAFF/PPL, UMUM) - SYNCHRONIZED */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Kelas Datang */}
            <div className="rounded-2xl border border-blue-200/90 bg-[#eff6ff] p-4.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-black text-xs sm:text-sm text-blue-950">
                  <School className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Kelas Datang</span>
                </div>
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                  {periodClasses.length}
                </span>
              </div>
              <p className="text-xs text-slate-600 italic pt-1 truncate" title={periodClasses.join(', ')}>
                {periodClasses.length === 0
                  ? 'Belum ada kelas berkunjung pada periode ini.'
                  : `${periodClasses.join(', ')}`}
              </p>
            </div>

            {/* Guru, Staff & PPL */}
            <div className="rounded-2xl border border-emerald-200/90 bg-[#f0fdf4] p-4.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-black text-xs sm:text-sm text-emerald-950">
                  <Presentation className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Guru, Staff &amp; PPL</span>
                </div>
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                  {periodGuruStaff.length}
                </span>
              </div>
              <p className="text-xs text-slate-600 italic pt-1 truncate" title={periodGuruStaff.map((g) => g.nama).join(', ')}>
                {periodGuruStaff.length === 0
                  ? 'Belum ada guru, staff atau PPL berkunjung.'
                  : `${periodGuruStaff.map((g) => g.nama).join(', ')}`}
              </p>
            </div>

            {/* Umum Datang */}
            <div className="rounded-2xl border border-amber-200/90 bg-[#fffbeb] p-4.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-black text-xs sm:text-sm text-amber-950">
                  <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Umum Datang</span>
                </div>
                <span className="w-6 h-6 rounded-full bg-amber-500 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                  {periodUmum.length}
                </span>
              </div>
              <p className="text-xs text-slate-600 italic pt-1 truncate" title={periodUmum.map((u) => u.nama).join(', ')}>
                {periodUmum.length === 0
                  ? 'Belum ada pengunjung umum.'
                  : `${periodUmum.map((u) => u.nama).join(', ')}`}
              </p>
            </div>
          </div>

          {/* 3. LEADERBOARD CARD (TOP 5 ALL-TIME) */}
          <div className="bg-white rounded-3xl border border-amber-200/90 shadow-2xs p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-xs sm:text-sm text-amber-950">
                <Award className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Murid Terbanyak Kunjungan (Akumulasi All-Time)</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px]">
                Top 5
              </span>
            </div>

            <div className="space-y-2 pt-1">
              {topStudentsToDisplay.length === 0 ? (
                <div className="py-6 px-4 text-center text-xs text-amber-900/60 italic bg-amber-50/50 rounded-2xl border border-amber-200/50">
                  Belum ada rekaman kunjungan murid. Data akan tampil otomatis saat murid melakukan presensi.
                </div>
              ) : (
                topStudentsToDisplay.map((s, idx) => (
                  <div
                    key={idx}
                    className="bg-[#fffdf7] hover:bg-[#fff9eb] border border-amber-200/70 rounded-xl px-3.5 py-2 flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center justify-center w-6 text-xs font-black text-amber-700">
                        {idx === 0 ? (
                          <span className="text-base" title="Peringkat 1">
                            👑
                          </span>
                        ) : (
                          <span className="text-slate-500 font-bold">#{idx + 1}</span>
                        )}
                      </div>
                      <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                        <UserCheck className="w-3.5 h-3.5 text-white" />
                      </div>
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {s.nama} ({s.kelas})
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-amber-100/90 text-amber-900 font-extrabold text-[11px] shrink-0 border border-amber-200/60">
                      {s.count} Kunjungan
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 4. DIAGRAM ANALYTICS & GRAFIK TREN KUNJUNGAN CARD (RESPONSIF & SINKRON) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900 leading-tight">
                    Diagram Analytics &amp; Grafik Tren Kunjungan
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Visualisasi grafik frekuensi pemustaka &amp; statistik presisi real-time
                  </p>
                </div>
              </div>

              {/* Time Filter Pills (Synchronized with activePeriod) */}
              <div className="bg-slate-100 p-1 rounded-full border border-slate-200 flex items-center gap-1 self-start sm:self-center overflow-x-auto">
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
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#111827] text-white shadow-xs font-black'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {labels[f]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Range Date Pickers (Shown when activePeriod === 'kustom') */}
            {activePeriod === 'kustom' && (
              <div className="bg-indigo-50/70 border border-indigo-200/90 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in duration-150">
                <span className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  Pilih Rentang Tanggal Kustom (Cek Data):
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-indigo-200 rounded-xl font-mono text-xs font-bold text-slate-800 shadow-2xs focus:outline-blue-600"
                  />
                  <span className="text-slate-500 font-bold">s/d</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-indigo-200 rounded-xl font-mono text-xs font-bold text-slate-800 shadow-2xs focus:outline-blue-600"
                  />
                  <span className="px-2.5 py-1 rounded-xl bg-indigo-100 text-indigo-900 font-extrabold text-[11px]">
                    {periodVisits.length} Kunjungan
                  </span>
                </div>
              </div>
            )}

            {/* 3 Metrics Box */}
            <div className="bg-[#f0f7ff] border border-blue-100 rounded-2xl p-4 grid grid-cols-3 divide-x divide-blue-200/70 text-center">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                  TOTAL TERDATA
                </span>
                <span className="text-xl sm:text-2xl font-black text-slate-900 mt-1 block">
                  {totalTerdata} Pemustaka
                </span>
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                  PUNCAK KUNJUNGAN
                </span>
                <span className="text-xl sm:text-2xl font-black text-emerald-600 mt-1 block">
                  {puncakKunjungan.count > 0 ? `${puncakKunjungan.time} (${puncakKunjungan.count})` : '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                  RATA-RATA
                </span>
                <span className="text-xl sm:text-2xl font-black text-amber-500 mt-1 block">
                  {rataRata} {rataRataUnit}
                </span>
              </div>
            </div>

            {/* 2 Charts Side-by-Side */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
              {/* Left Chart: Multi-Period Dynamic Spline (8 cols) */}
              <div className="md:col-span-8 rounded-2xl border border-slate-200/80 p-4 bg-white flex flex-col justify-between relative">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      Grafik Kunjungan{' '}
                      {activePeriod === 'hari'
                        ? 'Hari Ini (Per-Jam)'
                        : activePeriod === 'minggu'
                        ? 'Mingguan (7 Hari)'
                        : activePeriod === 'bulan'
                        ? 'Bulanan (Per-Minggu)'
                        : activePeriod === 'tahun'
                        ? 'Tahunan (12 Bulan)'
                        : `Kustom (${customStartDate} s/d ${customEndDate})`}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-100">
                    {activePeriod === 'hari'
                      ? 'Hari Ini (07.00 - 16.00 WIB)'
                      : activePeriod === 'minggu'
                      ? '7 Hari Terakhir'
                      : activePeriod === 'bulan'
                      ? 'Bulan Berjalan'
                      : activePeriod === 'tahun'
                      ? 'Tahun Berjalan'
                      : 'Rentang Kustom'}
                  </span>
                </div>

                {/* Floating Interactive Tooltip */}
                {hoveredChartPoint && (
                  <div
                    className="absolute z-20 pointer-events-none px-3 py-1.5 bg-slate-900 text-white text-xs rounded-xl shadow-lg border border-slate-700 font-bold -translate-x-1/2 -translate-y-full transition-all"
                    style={{ left: `${(hoveredChartPoint.x / 460) * 100}%`, top: `${(hoveredChartPoint.y / 200) * 100}%` }}
                  >
                    <div className="text-[10px] text-amber-300 font-mono">{hoveredChartPoint.label}</div>
                    <div>{hoveredChartPoint.count} Pengunjung</div>
                  </div>
                )}

                {/* Smooth SVG Area Chart */}
                <div className="w-full pt-2">
                  <svg viewBox="0 0 460 200" className="w-full h-44 overflow-visible">
                    <defs>
                      <linearGradient id="hourlyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#818cf8" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#c7d2fe" stopOpacity="0.05" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines */}
                    {[0, 2, 4, 6, 8, 10, 12, 14].map((val) => {
                      const y = 165 - (val / 16) * 145;
                      return (
                        <g key={val}>
                          <line x1={32} y1={y} x2={445} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                          <text
                            x={26}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-400 text-[9px] font-mono"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {/* Area Gradient */}
                    {chartAreaPath && <path d={chartAreaPath} fill="url(#hourlyAreaGrad)" />}

                    {/* Spline Curve */}
                    {chartCurvePath && <path d={chartCurvePath} fill="none" stroke="#3730a3" strokeWidth="2.8" />}

                    {/* Circular Points with hover & click handler */}
                    {chartPoints.map((pt, idx) => {
                      const isHovered = hoveredChartPoint?.label === pt.label;
                      const isSelected = selectedChartPointFilter === pt.key;
                      return (
                        <g
                          key={idx}
                          className="cursor-pointer transition-transform"
                          onMouseEnter={() => setHoveredChartPoint(pt)}
                          onMouseLeave={() => setHoveredChartPoint(null)}
                          onClick={() => {
                            if (selectedChartPointFilter === pt.key) {
                              setSelectedChartPointFilter(null);
                            } else {
                              setSelectedChartPointFilter(pt.key);
                            }
                          }}
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSelected ? 6.5 : isHovered ? 6 : 4.5}
                            fill={isSelected ? '#10b981' : isHovered ? '#fbbf24' : '#facc15'}
                            stroke={isSelected ? '#064e3b' : '#1e1b4b'}
                            strokeWidth={isSelected ? 2.8 : 2.2}
                          />
                          <text
                            x={pt.x}
                            y={185}
                            textAnchor="middle"
                            className={`text-[9px] font-mono font-bold ${
                              isSelected ? 'fill-emerald-700 font-black' : isHovered ? 'fill-slate-900' : 'fill-slate-500'
                            }`}
                          >
                            {pt.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                  {totalTerdata === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center italic mt-1">
                      Belum ada aktivitas presensi pada periode ini. Klik titik grafik untuk menyaring daftar kehadiran.
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 text-center font-medium mt-1">
                      Arahkan kursor atau klik titik grafik untuk menyaring informasi kedatangan di sisi kiri.
                    </p>
                  )}
                </div>
              </div>

              {/* Right Chart: Donut Composition (4 cols) */}
              <div className="md:col-span-4 rounded-2xl border border-slate-200/80 p-4 bg-white flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Komposisi Pengunjung</span>
                  </div>
                  {selectedCategoryFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter('ALL')}
                      className="text-[10px] text-blue-600 hover:underline font-bold cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>

                {/* SVG Donut */}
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
                          strokeWidth="15"
                        />
                      ) : (
                        <>
                          {/* Siswa segment (Blue) */}
                          {visitorComposition.pSiswa > 0 && (
                            <circle
                              cx="50"
                              cy="50"
                              r="34"
                              fill="transparent"
                              stroke="#2563eb"
                              strokeWidth={selectedCategoryFilter === 'Siswa' ? '18' : '15'}
                              strokeDasharray={`${visitorComposition.pSiswa * 213.63} 213.63`}
                              strokeDashoffset="0"
                              className="cursor-pointer transition-all hover:opacity-80"
                              onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Siswa' ? 'ALL' : 'Siswa')}
                            />
                          )}
                          {/* Guru/Staff segment (Green) */}
                          {visitorComposition.pGuru > 0 && (
                            <circle
                              cx="50"
                              cy="50"
                              r="34"
                              fill="transparent"
                              stroke="#16a34a"
                              strokeWidth={selectedCategoryFilter === 'Guru' ? '18' : '15'}
                              strokeDasharray={`${visitorComposition.pGuru * 213.63} 213.63`}
                              strokeDashoffset={`-${visitorComposition.pSiswa * 213.63}`}
                              className="cursor-pointer transition-all hover:opacity-80"
                              onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Guru' ? 'ALL' : 'Guru')}
                            />
                          )}
                          {/* Umum segment (Amber) */}
                          {visitorComposition.pUmum > 0 && (
                            <circle
                              cx="50"
                              cy="50"
                              r="34"
                              fill="transparent"
                              stroke="#f59e0b"
                              strokeWidth={selectedCategoryFilter === 'Umum' ? '18' : '15'}
                              strokeDasharray={`${visitorComposition.pUmum * 213.63} 213.63`}
                              strokeDashoffset={`-${(visitorComposition.pSiswa + visitorComposition.pGuru) * 213.63}`}
                              className="cursor-pointer transition-all hover:opacity-80"
                              onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Umum' ? 'ALL' : 'Umum')}
                            />
                          )}
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-base font-black text-slate-800">
                        {visitorComposition.total}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                        {selectedCategoryFilter !== 'ALL' ? selectedCategoryFilter : 'Total'}
                      </span>
                    </div>
                  </div>

                  {/* Interactive Legend with click to filter */}
                  <div className="space-y-1.5 mt-3 text-[11px] font-semibold text-slate-600 w-full px-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Siswa' ? 'ALL' : 'Siswa')}
                      className={`w-full flex items-center justify-between p-1 rounded-lg transition-colors cursor-pointer ${
                        selectedCategoryFilter === 'Siswa' ? 'bg-blue-50 font-black' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 shrink-0"></span>
                        <span className="text-left">Siswa</span>
                      </div>
                      <span className="font-bold text-slate-800">
                        {visitorComposition.siswa} ({Math.round(visitorComposition.pSiswa * 100)}%)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Guru' ? 'ALL' : 'Guru')}
                      className={`w-full flex items-center justify-between p-1 rounded-lg transition-colors cursor-pointer ${
                        selectedCategoryFilter === 'Guru' ? 'bg-emerald-50 font-black' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0"></span>
                        <span className="text-left">Guru &amp; Tendik</span>
                      </div>
                      <span className="font-bold text-slate-800">
                        {visitorComposition.guruStaff} ({Math.round(visitorComposition.pGuru * 100)}%)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === 'Umum' ? 'ALL' : 'Umum')}
                      className={`w-full flex items-center justify-between p-1 rounded-lg transition-colors cursor-pointer ${
                        selectedCategoryFilter === 'Umum' ? 'bg-amber-50 font-black' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 shrink-0"></span>
                        <span className="text-left">Tamu / Umum</span>
                      </div>
                      <span className="font-bold text-slate-800">
                        {visitorComposition.umum} ({Math.round(visitorComposition.pUmum * 100)}%)
                      </span>
                    </button>
                  </div>
                </div>

                <div className="text-[10px] text-slate-400 text-center font-medium pt-2 border-t border-slate-100">
                  Klik kategori untuk menyaring daftar kehadiran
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
                      <td className="py-1.5 px-2 border-r border-black font-bold uppercase">
                        {v.nama}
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
