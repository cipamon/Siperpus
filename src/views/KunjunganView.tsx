import React, { useState, useMemo } from 'react';
import {
  UserCheck,
  Search,
  Barcode as BarcodeIcon,
  Plus,
  Clock,
  Calendar,
  Check,
  Sparkles,
  Users,
  Filter,
  FileSpreadsheet,
  Download,
  Trash2,
  Edit2,
  CheckSquare,
  Square,
  UploadCloud,
  X,
  Printer,
  BarChart3,
  TrendingUp,
  GraduationCap,
  Briefcase,
  Building2,
  FileText,
  Volume2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Globe,
  Camera,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { JenisAnggota, Kunjungan, Settings } from '../types';
import { exportToExcel, exportToCSV, parseUploadedFile } from '../utils/exportImport';
import { ImportKunjunganModal } from '../components/ImportKunjunganModal';
import { BukuTamuKiosk } from '../components/BukuTamuKiosk';
import { BukuTamuModeConfigCard } from '../components/BukuTamuModeConfigCard';
import { CameraBarcodeScannerModal } from '../components/CameraBarcodeScannerModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { KopSurat } from '../components/KopSurat';
import {
  InteractiveSignatureBlock,
  resolveActiveSignatories,
} from '../components/InteractiveSignatureBlock';
import { HorizontalSubmenuBar } from '../components/HorizontalSubmenuBar';
import { executeReliablePrint } from '../utils/printAndDownload';
import { voiceNotifier } from '../utils/voiceNotifier';
import {
  useEmbeddedGuestVisits,
  mergeKunjunganBySource,
  getDefaultVisitSourceMode,
  getVisitSourceLabel,
  VisitSourceMode,
} from '../hooks/useEmbeddedGuestVisits';

interface KunjunganViewProps {
  dbState: DatabaseState;
}

type SubTabKunjungan = 'kiosk' | 'presensi' | 'riwayat' | 'export-import' | 'statistik' | 'tampilan-publik';

export const KunjunganView: React.FC<KunjunganViewProps> = ({ dbState }) => {
  const { kunjungan, anggota, settings, currentUser } = dbState;
  const isAdmin = currentUser?.role === 'ADMIN';

  // Sub Tab Navigation matching Ruang Baca Admin
  const [activeSubTab, setActiveSubTab] = useState<SubTabKunjungan>('kiosk');

  // Pengaturan Mode Tampilan Publik Buku Tamu (Bawaan Web vs Sematan Eksternal)
  const [bukuTamuDraft, setBukuTamuDraft] = useState<Settings>(settings);
  const [isSavingBukuTamuMode, setIsSavingBukuTamuMode] = useState(false);
  const [bukuTamuSaveMsg, setBukuTamuSaveMsg] = useState('');

  const [isSyncingGas, setIsSyncingGas] = useState(false);
  const [gasSyncBanner, setGasSyncBanner] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    setBukuTamuDraft(settings);
  }, [settings]);

  // Otomatis tarik data kunjungan terbaru dari Google Apps Script saat membuka menu Buku Tamu
  React.useEffect(() => {
    if (settings.bukuTamuGasUrl && settings.bukuTamuGasAutoSync !== false) {
      void db.pullVisitsFromBukuTamuGas({ force: false }).catch(() => {});
    }
  }, [settings.bukuTamuGasUrl, settings.bukuTamuGasAutoSync]);

  const handleSyncBukuTamuGasNow = async () => {
    setIsSyncingGas(true);
    setGasSyncBanner(null);
    try {
      const res = await db.syncBukuTamuGasBidirectional();
      setGasSyncBanner({ ok: res.ok, text: res.message });
      setTimeout(() => setGasSyncBanner(null), 9000);
    } finally {
      setIsSyncingGas(false);
    }
  };

  const handleSaveBukuTamuMode = async () => {
    if (!isAdmin) return;
    setIsSavingBukuTamuMode(true);
    try {
      await db.updateSettings({
        bukuTamuMode: bukuTamuDraft.bukuTamuMode || 'bawaan',
        bukuTamuEmbedUrl: bukuTamuDraft.bukuTamuEmbedUrl || '',
        bukuTamuEmbedDataUrl: bukuTamuDraft.bukuTamuEmbedDataUrl || '',
        bukuTamuEmbedJudul: bukuTamuDraft.bukuTamuEmbedJudul || 'Buku Tamu Digital Perpustakaan',
        bukuTamuEmbedDeskripsi: bukuTamuDraft.bukuTamuEmbedDeskripsi || '',
        bukuTamuEmbedTinggi: bukuTamuDraft.bukuTamuEmbedTinggi || 780,
        bukuTamuGasUrl: (bukuTamuDraft.bukuTamuGasUrl ?? '').trim(),
        bukuTamuGasAutoSync: bukuTamuDraft.bukuTamuGasAutoSync !== false,
      });
      setBukuTamuSaveMsg('Pengaturan tampilan & sinkronisasi 2 arah Buku Tamu berhasil disimpan.');
      setTimeout(() => setBukuTamuSaveMsg(''), 4500);
    } finally {
      setIsSavingBukuTamuMode(false);
    }
  };

  // Quick Presensi State
  const [scanOrIdInput, setScanOrIdInput] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestType, setGuestType] = useState<JenisAnggota>('Siswa');
  const [guestPurpose, setGuestPurpose] = useState('Membaca buku dan mengerjakan tugas');
  const [guestKelas, setGuestKelas] = useState('');
  const [isCameraScanOpen, setIsCameraScanOpen] = useState(false);

  // Embedded guestbook visits integration
  const embedded = useEmbeddedGuestVisits(settings, anggota);
  const [visitSourceMode, setVisitSourceMode] = useState<VisitSourceMode>(() => getDefaultVisitSourceMode(settings));
  const userChoseSourceRef = React.useRef(false);

  React.useEffect(() => {
    if (!userChoseSourceRef.current) {
      setVisitSourceMode(getDefaultVisitSourceMode(settings));
    }
  }, [settings.bukuTamuMode, settings.bukuTamuEmbedDataUrl]);

  const handleSelectVisitSource = (mode: VisitSourceMode) => {
    userChoseSourceRef.current = true;
    setVisitSourceMode(mode);
    setSelectedVisitIds([]);
  };

  const allMergedKunjungan = useMemo(
    () => mergeKunjunganBySource(kunjungan, embedded.embedVisits, 'semua'),
    [kunjungan, embedded.embedVisits]
  );

  const activeKunjungan = useMemo(
    () =>
      visitSourceMode === 'semua'
        ? allMergedKunjungan
        : mergeKunjunganBySource(kunjungan, embedded.embedVisits, visitSourceMode),
    [allMergedKunjungan, kunjungan, embedded.embedVisits, visitSourceMode]
  );

  // Table Filter & Search State
  const [filterPeriod, setFilterPeriod] = useState<'today' | 'range' | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<'ALL' | JenisAnggota>('ALL');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-selection state (admin only)
  const [selectedVisitIds, setSelectedVisitIds] = useState<string[]>([]);
  const [visitToDelete, setVisitToDelete] = useState<{ id: string; nama: string } | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  // Modals & Feedback
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<Kunjungan | null>(null);
  const [successMsg, setSuccessMsg] = useState('');

  // Inline Import State for export-import tab
  const [importFileName, setImportFileName] = useState('');
  const [importParsedRows, setImportParsedRows] = useState<any[]>([]);
  const [importSelectedIndices, setImportSelectedIndices] = useState<number[]>([]);
  const [importError, setImportError] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // Reset Presensi Modal State
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const handleResetToFreshSample = () => {
    db.resetVisitsToFreshSample();
    setIsResetModalOpen(false);
    setSelectedVisitIds([]);
    setSuccessMsg('Berhasil mereset dan memuat data contoh presensi kunjungan aktif hari ini.');
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  const handleClearAllVisits = () => {
    db.clearAllVisits();
    setIsResetModalOpen(false);
    setSelectedVisitIds([]);
    setSuccessMsg('Seluruh data presensi kunjungan berhasil dikosongkan.');
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  const todayStr = new Date().toISOString().split('T')[0];

  // Matched member lookup for Quick Presensi
  const matchedMember = useMemo(() => {
    const val = scanOrIdInput.trim().toLowerCase();
    if (!val) return null;
    return (
      anggota.find(
        (a) =>
          a.nomorAnggota.toLowerCase() === val ||
          (a.nisNip && a.nisNip.toLowerCase() === val) ||
          (a.nisn && a.nisn.toLowerCase() === val)
      ) || null
    );
  }, [scanOrIdInput, anggota]);

  const handleScanOrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = scanOrIdInput.trim();
    const finalName = matchedMember ? matchedMember.nama : guestName.trim();

    if (!identifier && !finalName) {
      alert('Masukkan nomor anggota/NIS atau nama pengunjung.');
      return;
    }

    try {
      const finalType = matchedMember ? matchedMember.jenisAnggota : guestType;
      const recorded = db.recordVisit(
        finalName || 'Siswa SMASA',
        finalType,
        guestPurpose,
        identifier || (matchedMember ? matchedMember.nomorAnggota : undefined)
      );

      // If custom class entered for non-member
      if (!matchedMember && guestKelas.trim()) {
        db.updateVisit(recorded.id, { kelas: guestKelas.trim() });
      }

      const welcomeText = `Selamat datang di Perpustakaan SMASA, ${recorded.nama}! Kunjungan Anda telah tercatat.`;
      setSuccessMsg(welcomeText);
      try {
        const namaSekolahAtauPerpus = dbState.settings?.namaSekolah || 'SMA Negeri 1 Kudus';
        voiceNotifier.welcomeVisitor(recorded.nama, namaSekolahAtauPerpus);
      } catch (e) {
        // audio fail silent
      }

      setScanOrIdInput('');
      setGuestName('');
      setGuestKelas('');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(err.message || 'Gagal mencatat presensi kunjungan.');
    }
  };

  const filteredKunjungan = activeKunjungan.filter((k) => {
    let matchPeriod = true;
    if (filterPeriod === 'today') {
      matchPeriod = k.tanggal === todayStr;
    } else if (filterPeriod === 'range') {
      if (filterStartDate && (!k.tanggal || k.tanggal < filterStartDate)) matchPeriod = false;
      if (filterEndDate && (!k.tanggal || k.tanggal > filterEndDate)) matchPeriod = false;
    }
    const matchCategory = filterCategory === 'ALL' ? true : k.jenisPengunjung === filterCategory;
    const matchSearch =
      !searchQuery ||
      k.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (k.nomorAnggota && k.nomorAnggota.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (k.kelas && k.kelas.toLowerCase().includes(searchQuery.toLowerCase())) ||
      k.keperluan.toLowerCase().includes(searchQuery.toLowerCase());
    return matchPeriod && matchCategory && matchSearch;
  });

  const editableFilteredVisits = filteredKunjungan.filter((k) => k.sumberData === 'web');

  const totalHariIni = activeKunjungan.filter((k) => k.tanggal === todayStr).length;
  const recentTodayVisits = activeKunjungan.filter((k) => k.tanggal === todayStr).slice(0, 8);

  // Stats calculation
  const stats = useMemo(() => {
    const todayVisits = activeKunjungan.filter((k) => k.tanggal === todayStr);
    const siswaCount = activeKunjungan.filter((k) => k.jenisPengunjung === 'Siswa').length;
    const guruCount = activeKunjungan.filter((k) => k.jenisPengunjung === 'Guru').length;
    const tendikCount = activeKunjungan.filter((k) => k.jenisPengunjung === 'Tenaga Kependidikan').length;
    const umumCount = activeKunjungan.filter((k) => k.jenisPengunjung === 'Umum').length;

    // Purpose grouping
    const purposeCounts: Record<string, number> = {};
    activeKunjungan.forEach((k) => {
      const p = k.keperluan || 'Lainnya';
      purposeCounts[p] = (purposeCounts[p] || 0) + 1;
    });
    const sortedPurposes = Object.entries(purposeCounts).sort((a, b) => b[1] - a[1]);

    return {
      today: todayVisits.length,
      total: activeKunjungan.length,
      siswa: siswaCount,
      guru: guruCount,
      tendik: tendikCount,
      umum: umumCount,
      topPurposes: sortedPurposes.slice(0, 5),
    };
  }, [activeKunjungan, todayStr]);

  // Checkbox helpers (only web visits are locally editable/deletable)
  const handleToggleSelect = (id: string) => {
    setSelectedVisitIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedVisitIds.length === editableFilteredVisits.length && editableFilteredVisits.length > 0) {
      setSelectedVisitIds([]);
    } else {
      setSelectedVisitIds(editableFilteredVisits.map((k) => k.id));
    }
  };

  // Bulk Delete
  const handleConfirmBulkDelete = () => {
    if (selectedVisitIds.length === 0) return;
    const res = db.deleteVisitsBatch(selectedVisitIds);
    setSelectedVisitIds([]);
    setIsBulkDeleteModalOpen(false);
    setSuccessMsg(`Berhasil menghapus ${res.deleted} catatan kunjungan.`);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleConfirmDeleteSingle = () => {
    if (!visitToDelete) return;
    db.deleteVisit(visitToDelete.id);
    setSelectedVisitIds((prev) => prev.filter((id) => id !== visitToDelete.id));
    setSuccessMsg(`Catatan kunjungan ${visitToDelete.nama} telah dihapus.`);
    setVisitToDelete(null);
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // Edit visit save
  const handleSaveEditVisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVisit) return;
    try {
      db.updateVisit(editingVisit.id, {
        nama: editingVisit.nama,
        jenisPengunjung: editingVisit.jenisPengunjung,
        kelas: editingVisit.kelas,
        keperluan: editingVisit.keperluan,
      });
      setSuccessMsg('Data kunjungan berhasil diperbarui.');
      setEditingVisit(null);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      alert(err.message || 'Gagal memperbarui data kunjungan.');
    }
  };

  // Export handlers
  const handleExport = (type: 'xlsx' | 'csv', onlySelected: boolean) => {
    const list = onlySelected
      ? activeKunjungan.filter((k) => selectedVisitIds.includes(k.id))
      : filteredKunjungan;

    if (list.length === 0) {
      alert('Tidak ada data kunjungan untuk diexport.');
      return;
    }

    const headers = [
      'No. Kunjungan',
      'Tanggal',
      'Waktu Masuk',
      'Nama Pengunjung',
      'Kategori',
      'Kelas',
      'Keperluan',
      'No. Anggota',
      'Sumber Data',
    ];
    const data = list.map((k) => [
      k.nomorKunjungan,
      k.tanggal || '-',
      k.waktuMasuk || '-',
      k.nama,
      k.jenisPengunjung,
      k.kelas || '-',
      k.keperluan,
      k.nomorAnggota || '-',
      k.sumberData === 'embed' ? 'Sematan (Embed)' : 'Web Aplikasi',
    ]);

    const filename = `Presensi_Kunjungan_SMASA_${visitSourceMode}_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Presensi Kunjungan', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  // Template download helpers
  const handleDownloadTemplateExcel = () => {
    const headers = ['NAMA_PENGUNJUNG', 'JENIS_PENGUNJUNG', 'KEPERLUAN', 'NOMOR_ANGGOTA_ATAU_NIS', 'TANGGAL', 'WAKTU_MASUK', 'KELAS'];
    const sampleData = [
      ['Rangga Sasana', 'Siswa', 'Membaca dan meminjam buku paket Fisika', 'AGT-000001', todayStr, '08:15:00', 'XI MIPA 1'],
      ['Siti Khodijah, M.Pd.', 'Guru', 'Peminjaman koleksi referensi sejarah', 'AGT-000002', todayStr, '09:30:00', '-'],
      ['Drs. Budi Santoso', 'Tenaga Kependidikan', 'Konsultasi literatur arsip', 'AGT-000003', todayStr, '10:00:00', 'Tata Usaha'],
      ['Ir. H. Wardoyo', 'Umum', 'Studi banding perpustakaan sekolah', '-', todayStr, '11:15:00', 'Pengawas Diknas'],
    ];
    exportToExcel('Template_Import_Presensi_SMASA', [{ sheetName: 'Presensi', headers, data: sampleData }]);
  };

  const handleDownloadTemplateCSV = () => {
    const headers = ['NAMA_PENGUNJUNG', 'JENIS_PENGUNJUNG', 'KEPERLUAN', 'NOMOR_ANGGOTA_ATAU_NIS', 'TANGGAL', 'WAKTU_MASUK', 'KELAS'];
    const sampleData = [
      ['Rangga Sasana', 'Siswa', 'Membaca dan meminjam buku paket Fisika', 'AGT-000001', todayStr, '08:15:00', 'XI MIPA 1'],
      ['Siti Khodijah, M.Pd.', 'Guru', 'Peminjaman koleksi referensi sejarah', 'AGT-000002', todayStr, '09:30:00', '-'],
      ['Drs. Budi Santoso', 'Tenaga Kependidikan', 'Konsultasi literatur arsip', 'AGT-000003', todayStr, '10:00:00', 'Tata Usaha'],
      ['Ir. H. Wardoyo', 'Umum', 'Studi banding perpustakaan sekolah', '-', todayStr, '11:15:00', 'Pengawas Diknas'],
    ];
    exportToCSV('Template_Import_Presensi_SMASA', headers, sampleData);
  };

  // Inline Import file handler
  const handleInlineFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    setImportError('');

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0) throw new Error('File tidak memiliki baris data presensi.');

      const mapped = parsed.rows.map((cols, idx) => {
        const nama = cols[0] || '';
        const jenis = cols[1] || 'Siswa';
        const keperluan = cols[2] || 'Membaca Buku';
        const noAnggota = cols[3] || '';
        const tgl = cols[4] || todayStr;
        const waktu = cols[5] || '08:00:00';
        const kelas = cols[6] || '-';

        const isValid = Boolean(nama && nama.trim().length > 0);
        return {
          rowNum: idx + 2,
          nama,
          jenis,
          keperluan,
          noAnggota,
          tgl,
          waktu,
          kelas,
          isValid,
        };
      });

      setImportParsedRows(mapped);
      const valids = mapped.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
      setImportSelectedIndices(valids);
    } catch (err: any) {
      setImportError(err.message || 'Gagal memproses file presensi.');
      setImportParsedRows([]);
    }
  };

  const handleExecuteInlineImport = () => {
    const toImport = importParsedRows
      .filter((r, idx) => importSelectedIndices.includes(idx) && r.isValid)
      .map((r) => ({
        nomorKunjungan: '',
        tanggal: r.tgl,
        waktuMasuk: r.waktu,
        nama: r.nama,
        jenisPengunjung: r.jenis,
        nomorAnggota: r.noAnggota || undefined,
        kelas: r.kelas !== '-' ? r.kelas : undefined,
        keperluan: r.keperluan,
      }));

    if (toImport.length === 0) {
      alert('Pilih baris data yang valid untuk diimpor.');
      return;
    }

    setIsImporting(true);
    try {
      const res = db.importVisits(toImport);
      setSuccessMsg(`Import Berhasil! ${res.success} catatan riwayat presensi berhasil ditambahkan.`);
      setImportParsedRows([]);
      setImportFileName('');
      setImportSelectedIndices([]);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      alert(err.message || 'Gagal menyimpan data import presensi.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Feedback Banner */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-2xl text-xs flex items-center justify-between gap-3 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 font-black" />
            </div>
            <div>
              <span className="font-extrabold">{successMsg}</span>
              <p className="text-[11px] text-emerald-700 mt-0.5">Data telah tersimpan di sistem perpustakaan.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="p-1 text-emerald-600 hover:text-emerald-900 rounded-lg hover:bg-emerald-100/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header Card - Exactly styled like Ruang Baca Virtual */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-700 via-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/15">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Buku Tamu Perpustakaan SMASA
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                ● Presensi Aktif
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-blue-600" /> Kiosk &amp; Mandiri
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {totalHariIni} Hari Ini
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
                {activeKunjungan.length} Total Rekaman
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Pencatatan presensi pemustaka mandiri, rombel kelas, tamu umum, pemindaian barcode KTA/NIS, rekapitulasi data, serta cetak laporan resmi.
            </p>
          </div>
        </div>

        {/* Header Right Context Actions */}
        <div className="flex items-center gap-2 self-start lg:self-center shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() =>
              executeReliablePrint(
                'printable-kelola-kunjungan',
                `Laporan Kunjungan & Aktivitas Perpustakaan - ${settings.namaSekolah || 'SMA Negeri 1 Kudus'}`
              )
            }
            className="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs"
            title="Cetak Laporan Kunjungan lengkap dengan Kop Surat Resmi"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Cetak Laporan</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveSubTab('export-import')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs"
              title="Menu Ekspor & Impor Presensi"
            >
              <UploadCloud className="w-4 h-4 text-indigo-600" />
              <span>Impor Presensi</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsResetModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 shadow-2xs"
              title="Reset / Kosongkan Data Presensi"
            >
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Reset Presensi</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSubTab(activeSubTab === 'kiosk' ? 'riwayat' : 'kiosk')}
            className={`px-4 py-2 rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'kiosk'
                ? 'bg-blue-600 text-white shadow-blue-600/20'
                : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 shadow-amber-500/20'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>{activeSubTab === 'kiosk' ? 'Tutup Layar Kiosk' : 'Buka Layar Kiosk (Full)'}</span>
          </button>
        </div>
      </div>

      {/* Dedicated Tab Navigation Bar - Identical horizontal segmented design */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <HorizontalSubmenuBar ariaLabel="Submenu Kunjungan Presensi" className="flex-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('kiosk')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'kiosk'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Layar Kiosk Buku Tamu</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                activeSubTab === 'kiosk' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-900'
              }`}
            >
              LIVE
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('presensi')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'presensi'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BarcodeIcon className="w-3.5 h-3.5" />
            <span>Presensi Cepat / Scan</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                activeSubTab === 'presensi' ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-900'
              }`}
            >
              SCAN
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('riwayat')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'riwayat'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Daftar Rekaman Kunjungan</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeSubTab === 'riwayat' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-900'
              }`}
            >
              {activeKunjungan.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('export-import')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'export-import'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export &amp; Import Excel / CSV</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                activeSubTab === 'export-import' ? 'bg-white/25 text-white' : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              XLSX / CSV
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('statistik')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'statistik'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Statistik &amp; Rekap</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                activeSubTab === 'statistik' ? 'bg-white/25 text-white' : 'bg-violet-100 text-violet-900'
              }`}
            >
              GRAFIK
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveSubTab('tampilan-publik')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'tampilan-publik'
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 font-extrabold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Tampilan Publik</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                  activeSubTab === 'tampilan-publik' ? 'bg-white/25 text-white' : 'bg-sky-100 text-sky-900'
                }`}
              >
                {settings.bukuTamuMode === 'embed'
                  ? 'EMBED'
                  : settings.bukuTamuMode === 'keduanya'
                  ? '2 MODE'
                  : 'WEB'}
              </span>
            </button>
          )}
        </HorizontalSubmenuBar>

        {/* Dynamic Context Info */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>
            {activeSubTab === 'kiosk' && 'Mode Kiosk Interaktif Mandiri & Rombel Siswa'}
            {activeSubTab === 'presensi' && `Hari Ini: ${totalHariIni} pengunjung telah tercatat`}
            {activeSubTab === 'riwayat' && `Menampilkan ${filteredKunjungan.length} dari ${kunjungan.length} catatan`}
            {activeSubTab === 'export-import' && 'Export/Import Data Kunjungan (.xlsx & .csv)'}
            {activeSubTab === 'statistik' && 'Ringkasan kehadiran harian & analitik perpustakaan'}
            {activeSubTab === 'tampilan-publik' && 'Atur mode Buku Tamu publik: Bawaan Web atau Sematan Eksternal'}
          </span>
        </div>
      </div>

      {/* SUB-TAB 6: PENGATURAN TAMPILAN BUKU TAMU PUBLIK (ADMIN ONLY) */}
      {activeSubTab === 'tampilan-publik' && isAdmin && (
        <div className="animate-in fade-in duration-200">
          <BukuTamuModeConfigCard
            settings={bukuTamuDraft}
            onChange={(patch) => setBukuTamuDraft((prev) => ({ ...prev, ...patch }))}
            onSaveDirect={handleSaveBukuTamuMode}
            isSaving={isSavingBukuTamuMode}
            saveMessage={bukuTamuSaveMsg}
          />
        </div>
      )}

      {/* SUB-TAB 1: KIOSK INTERAKTIF MANDIRI & ROMBEL */}
      {activeSubTab === 'kiosk' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <BukuTamuKiosk
            dbState={dbState}
            isAdminOrPetugas={isAdmin}
            isAdmin={isAdmin}
            onCloseKiosk={() => setActiveSubTab('riwayat')}
          />
        </div>
      )}

      {/* SUB-TAB 2: PRESENSI CEPAT / SCAN */}
      {activeSubTab === 'presensi' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Form Card */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <BarcodeIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Presensi Cepat / Scan Barcode KTA</h3>
                  <p className="text-xs text-slate-500">Scan kartu anggota, ketik NIS/NIP, atau masukkan nama tamu untuk presensi instan.</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-slate-600 block">Tanggal Hari Ini</span>
                <span className="text-xs font-mono font-bold text-blue-700">{todayStr}</span>
              </div>
            </div>

            <form onSubmit={handleScanOrSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Scan / KTA Input */}
                <div className="md:col-span-4 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Scan Barcode / Nomor Anggota / NIS
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <BarcodeIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={scanOrIdInput}
                        onChange={(e) => setScanOrIdInput(e.target.value)}
                        placeholder="Contoh: AGT-000001 atau NIS..."
                        autoFocus
                        className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-blue-500 focus:bg-white shadow-2xs"
                      />
                      {scanOrIdInput && (
                        <button
                          type="button"
                          onClick={() => setScanOrIdInput('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCameraScanOpen(true)}
                      className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
                      title="Scan QR / Barcode Kartu Anggota via Kamera"
                    >
                      <Camera className="w-4 h-4" />
                      <span className="hidden sm:inline">Kamera</span>
                    </button>
                  </div>
                  {matchedMember ? (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs flex items-center gap-2 text-emerald-900 animate-in fade-in duration-150">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-extrabold">{matchedMember.nama}</span>
                        <span className="text-[11px] text-emerald-700 ml-1.5">
                          ({matchedMember.jenisAnggota} {matchedMember.kelas ? `• Kelas ${matchedMember.kelas}` : ''})
                        </span>
                      </div>
                    </div>
                  ) : scanOrIdInput.trim() ? (
                    <p className="text-[11px] text-slate-400">
                      ID tidak ditemukan di database anggota; nama tamu manual dapat diisi di samping.
                    </p>
                  ) : null}
                </div>

                {/* Nama Lengkap Tamu (Fallback jika bukan scan KTA) */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Atau Nama Lengkap (Tamu/Umum)
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    disabled={Boolean(matchedMember)}
                    placeholder={matchedMember ? matchedMember.nama : 'Ketik nama lengkap...'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-blue-500 focus:bg-white shadow-2xs"
                  />
                </div>

                {/* Kategori Pengunjung */}
                <div className="md:col-span-2 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Kategori</label>
                  <select
                    value={matchedMember ? matchedMember.jenisAnggota : guestType}
                    onChange={(e) => setGuestType(e.target.value as JenisAnggota)}
                    disabled={Boolean(matchedMember)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 disabled:bg-slate-100 focus:outline-blue-500 focus:bg-white shadow-2xs"
                  >
                    <option value="Siswa">Siswa</option>
                    <option value="Guru">Guru</option>
                    <option value="Tenaga Kependidikan">Tendik</option>
                    <option value="Umum">Umum / Tamu</option>
                  </select>
                </div>

                {/* Keperluan Kunjungan */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Keperluan</label>
                  <select
                    value={guestPurpose}
                    onChange={(e) => setGuestPurpose(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-blue-500 focus:bg-white shadow-2xs"
                  >
                    <option value="Membaca buku dan mengerjakan tugas">Membaca / Belajar Mandiri</option>
                    <option value="Peminjaman dan pengembalian buku">Sirkulasi Pinjam / Kembali</option>
                    <option value="Riset literatur tugas akhir / KIR">Riset Ilmiah / KIR SMASA</option>
                    <option value="Diskusi kelompok belajar">Diskusi Kelompok</option>
                    <option value="Kunjungan umum / studi banding">Tamu Umum / Studi Banding</option>
                  </select>
                </div>
              </div>

              {/* Action row */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                  Presensi dilengkapi dengan audio sapaan selamat datang otomatis.
                </span>

                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs shadow-md shadow-blue-600/20 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Presensi Sekarang</span>
                </button>
              </div>
            </form>
          </div>

          {/* Recent Today Visitors */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Presensi Hari Ini ({totalHariIni} Pengunjung)</h3>
                <p className="text-xs text-slate-500">Daftar pengunjung terbaru yang melakukan presensi pada hari ini.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubTab('riwayat')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
              >
                <span>Lihat Seluruh Riwayat</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Jam Masuk</th>
                    <th className="py-2.5 px-3">Nama Pemustaka</th>
                    <th className="py-2.5 px-3">Kategori &amp; Kelas</th>
                    <th className="py-2.5 px-3">Keperluan</th>
                    <th className="py-2.5 px-3">No. Anggota / NIS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTodayVisits.map((k) => (
                    <tr key={k.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{k.waktuMasuk}</td>
                      <td className="py-2.5 px-3 font-bold text-blue-900">{k.nama}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {k.jenisPengunjung}
                        </span>
                        {k.kelas && <span className="ml-1.5 text-slate-600 font-medium">{k.kelas}</span>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{k.keperluan}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{k.nomorAnggota || '-'}</td>
                    </tr>
                  ))}
                  {recentTodayVisits.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Belum ada pengunjung presensi pada hari ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DAFTAR REKAMAN & RIWAYAT KUNJUNGAN */}
      {activeSubTab === 'riwayat' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Action Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
            {/* Sumber Data Kunjungan Selector (Web vs Sematan/Embed vs Semua) */}
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-blue-950 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                  <span>Sumber Data:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-blue-200">
                  <button
                    type="button"
                    onClick={() => handleSelectVisitSource('semua')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      visitSourceMode === 'semua'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Semua Sumber ({allMergedKunjungan.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectVisitSource('embed')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      visitSourceMode === 'embed'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Sematan / Embed ({embedded.embedVisits.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectVisitSource('web')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      visitSourceMode === 'web'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Web Aplikasi ({kunjungan.length})
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {embedded.hasEmbedSource ? (
                  <>
                    {embedded.error ? (
                      <span className="text-[11px] text-rose-700 font-semibold">{embedded.error}</span>
                    ) : (
                      <span className="text-[11px] text-blue-800 font-medium">
                        {embedded.isLoading
                          ? 'Memuat data sematan...'
                          : `Sumber sematan: ${embedded.embedSourceHost || 'Aktif'}`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={embedded.refresh}
                      disabled={embedded.isLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      title="Tarik ulang data terbaru dari tautan sumber Buku Tamu Sematan"
                    >
                      <RefreshCw className={`w-3 h-3 ${embedded.isLoading ? 'animate-spin' : ''}`} />
                      <span>Segarkan Sematan</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('tampilan-publik')}
                    className="text-[11px] text-amber-900 font-bold underline hover:text-amber-700 cursor-pointer"
                  >
                    Atur tautan sumber data sematan di tab Pengaturan Tampilan Publik →
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFilterPeriod('today')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterPeriod === 'today' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Hari Ini ({totalHariIni})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterPeriod('range');
                      if (!filterStartDate) setFilterStartDate(todayStr);
                      if (!filterEndDate) setFilterEndDate(todayStr);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterPeriod === 'range' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Rentang Tanggal
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPeriod('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filterPeriod === 'all' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Semua Riwayat ({activeKunjungan.length})
                  </button>
                </div>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as 'ALL' | JenisAnggota)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Kategori</option>
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                  <option value="Umum">Umum</option>
                </select>

                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, kelas, NIS..."
                    className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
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
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {settings.bukuTamuGasUrl && (
                  <button
                    type="button"
                    disabled={isSyncingGas}
                    onClick={handleSyncBukuTamuGasNow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-55 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
                    title="Tarik isi & kirim data kunjungan 2 arah dengan Google Apps Script"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGas ? 'animate-spin' : ''}`} />
                    <span>{isSyncingGas ? 'Menyinkronkan...' : 'Sinkron Apps Script'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    executeReliablePrint(
                      'printable-kelola-kunjungan',
                      `Laporan Kunjungan & Aktivitas Perpustakaan - ${settings.namaSekolah || 'SMA Negeri 1 Kudus'}`
                    )
                  }
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#232b76] hover:bg-[#1a205c] text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
                  title="Cetak Laporan Kunjungan lengkap dengan Kop Surat Resmi"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak (PDF)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExport('xlsx', false)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer"
                  title="Unduh presensi format Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExport('csv', false)}
                  className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                  title="Unduh presensi format CSV"
                >
                  CSV
                </button>

                {isAdmin && (
                  <button
                    onClick={() => setActiveSubTab('export-import')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                    title="Impor rekaman presensi kunjungan dari file Excel / CSV (Khusus Admin)"
                  >
                    <UploadCloud className="w-4 h-4 text-indigo-600" />
                    <span>Impor Presensi</span>
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                    title="Reset / Kosongkan Data Presensi"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>Reset Data</span>
                  </button>
                )}
              </div>
            </div>

            {gasSyncBanner && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-start justify-between gap-2 ${
                  gasSyncBanner.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-2">
                  {gasSyncBanner.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <span>{gasSyncBanner.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGasSyncBanner(null)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                  aria-label="Tutup pesan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Panel Rentang Tanggal Custom */}
            {filterPeriod === 'range' && (
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-3 bg-slate-50/70 p-3 rounded-xl border border-slate-200 animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-full sm:w-auto">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Dari Tanggal (Mulai)
                    </label>
                    <input
                      type="date"
                      value={filterStartDate}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="w-full sm:w-auto px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-blue-500 shadow-2xs"
                    />
                  </div>

                  <div className="hidden sm:block text-slate-400 font-bold self-center pt-4">s/d</div>

                  <div className="w-full sm:w-auto">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Sampai Tanggal (Selesai)
                    </label>
                    <input
                      type="date"
                      value={filterEndDate}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="w-full sm:w-auto px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-blue-500 shadow-2xs"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 sm:pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterStartDate(todayStr);
                        setFilterEndDate(todayStr);
                      }}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Hari Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 7);
                        setFilterStartDate(d.toISOString().split('T')[0]);
                        setFilterEndDate(todayStr);
                      }}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      7 Hari Terakhir
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                        setFilterStartDate(firstDay);
                        setFilterEndDate(todayStr);
                      }}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Bulan Ini
                    </button>
                  </div>
                </div>

                <div className="text-[11px] font-bold text-blue-900 bg-blue-100/70 px-3 py-1.5 rounded-lg shrink-0">
                  Menampilkan {filteredKunjungan.length} kunjungan
                </div>
              </div>
            )}

            {/* Floating Bulk Action Bar (Khusus Admin) */}
            {isAdmin && selectedVisitIds.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-xl flex items-center justify-between text-xs animate-in fade-in duration-200">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-blue-900 bg-blue-200/80 px-2 py-0.5 rounded-full text-[11px]">
                    {selectedVisitIds.length} Kunjungan Dipilih
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleExport('xlsx', true)}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                  >
                    Export Excel Terpilih
                  </button>
                  <button
                    onClick={() => handleExport('csv', true)}
                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold rounded-lg text-xs"
                  >
                    Export CSV Terpilih
                  </button>
                  <button
                    onClick={() => setIsBulkDeleteModalOpen(true)}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus {selectedVisitIds.length} Rekaman</span>
                  </button>
                  <button
                    onClick={() => setSelectedVisitIds([])}
                    className="text-slate-500 hover:text-slate-800 text-[11px] underline px-1 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Log Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                  <tr>
                    {isAdmin && (
                      <th className="py-3 px-3 text-center w-10">
                        <input
                          type="checkbox"
                          checked={
                            editableFilteredVisits.length > 0 &&
                            selectedVisitIds.length === editableFilteredVisits.length
                          }
                          onChange={handleSelectAll}
                          className="w-4 h-4 rounded text-blue-600"
                        />
                      </th>
                    )}
                    <th className="py-3 px-3">Waktu &amp; Tanggal</th>
                    <th className="py-3 px-3">Nama Pemustaka</th>
                    <th className="py-3 px-3">Kategori &amp; Kelas</th>
                    <th className="py-3 px-3">Keperluan Kunjungan</th>
                    <th className="py-3 px-3">No. KTA / NIS</th>
                    {isAdmin && <th className="py-3 px-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredKunjungan.map((k) => {
                    const isEmbedRow = k.sumberData === 'embed';
                    const isSelected = !isEmbedRow && selectedVisitIds.includes(k.id);
                    return (
                      <tr key={k.id} className={`hover:bg-slate-50/80 ${isSelected ? 'bg-blue-50/40' : ''}`}>
                        {isAdmin && (
                          <td className="py-3 px-3 text-center">
                            {isEmbedRow ? (
                              <span
                                className="inline-block w-2 h-2 rounded-full bg-indigo-400"
                                title="Data dari Buku Tamu Sematan"
                              />
                            ) : (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelect(k.id)}
                                className="w-4 h-4 rounded text-blue-600"
                              />
                            )}
                          </td>
                        )}
                        <td className="py-3 px-3 font-mono">
                          <div className="font-bold text-slate-900">{k.waktuMasuk || '-'}</div>
                          <div className="text-[10px] text-slate-400">{k.tanggal || '-'}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-blue-900">{k.nama}</span>
                            {isEmbedRow && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold">
                                Sematan
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[10px]">
                            {k.jenisPengunjung}
                          </span>
                          {k.kelas && <span className="ml-1.5 font-semibold text-slate-600">{k.kelas}</span>}
                        </td>
                        <td className="py-3 px-3 text-slate-700">{k.keperluan}</td>
                        <td className="py-3 px-3 font-mono text-slate-500">{k.nomorAnggota || '-'}</td>
                        {isAdmin && (
                          <td className="py-3 px-3 text-right space-x-1">
                            {isEmbedRow ? (
                              <span
                                className="text-[10px] font-semibold text-slate-400"
                                title="Data berasal dari Buku Tamu Sematan (dikelola pada sumber spreadsheet)"
                              >
                                Sematan
                              </span>
                            ) : (
                              <>
                                <button
                                  onClick={() => setEditingVisit(k)}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                  title="Edit data presensi"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setVisitToDelete({ id: k.id, nama: k.nama })}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                                  title="Hapus presensi"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {filteredKunjungan.length === 0 && (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 5} className="py-10 text-center text-slate-400 text-xs">
                        Tidak ditemukan rekaman presensi kunjungan untuk pencarian / filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: EXPORT & IMPORT EXCEL / CSV DENGAN TEMPLATE RESMI */}
      {activeSubTab === 'export-import' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Section 1: Template Unduhan */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Format Template Impor Presensi Kunjungan</h3>
                  <p className="text-xs text-slate-500">Unduh template berstandar untuk mengisi data kunjungan secara massal.</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplateExcel}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download Template Excel (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTemplateCSV}
                  className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Template CSV</span>
                </button>
              </div>
            </div>

            {/* Explanation table of columns */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="font-bold text-slate-800 block mb-1">Kolom 1 - 3</span>
                <ul className="text-slate-600 space-y-1 text-[11px]">
                  <li>• <strong className="text-slate-900">NAMA_PENGUNJUNG</strong>: Nama lengkap pemustaka (Wajib)</li>
                  <li>• <strong className="text-slate-900">JENIS_PENGUNJUNG</strong>: Siswa, Guru, Tenaga Kependidikan, atau Umum</li>
                  <li>• <strong className="text-slate-900">KEPERLUAN</strong>: Aktivitas di perpustakaan</li>
                </ul>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="font-bold text-slate-800 block mb-1">Kolom 4 - 5</span>
                <ul className="text-slate-600 space-y-1 text-[11px]">
                  <li>• <strong className="text-slate-900">NOMOR_ANGGOTA_ATAU_NIS</strong>: No. Anggota KTA atau NIS</li>
                  <li>• <strong className="text-slate-900">TANGGAL</strong>: Format YYYY-MM-DD (contoh: 2026-10-18)</li>
                </ul>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="font-bold text-slate-800 block mb-1">Kolom 6 - 7</span>
                <ul className="text-slate-600 space-y-1 text-[11px]">
                  <li>• <strong className="text-slate-900">WAKTU_MASUK</strong>: Jam presensi HH:mm:ss</li>
                  <li>• <strong className="text-slate-900">KELAS</strong>: Rombel atau unit kerja (opsional)</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Section 2: Unggah & Pratinjau File */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Unggah File Presensi (Excel .xlsx / CSV)</h3>
                <p className="text-xs text-slate-500">Pilih file spreadsheet yang sudah diisi untuk divalidasi dan diimpor ke sistem.</p>
              </div>
            </div>

            <div className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/70 p-6 rounded-2xl text-center transition-colors">
              <UploadCloud className="w-8 h-8 text-blue-600 mx-auto mb-2" />
              <label className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all">
                Pilih File Excel / CSV
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleInlineFileImport}
                  className="hidden"
                />
              </label>
              <p className="text-[11px] text-slate-500 mt-2">
                Format yang didukung: <strong>.xlsx</strong>, <strong>.xls</strong>, atau <strong>.csv</strong>
              </p>
              {importFileName && (
                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-blue-100 text-blue-900 rounded-lg text-xs font-bold">
                  <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                  <span>File Terpilih: {importFileName}</span>
                </div>
              )}
            </div>

            {importError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {/* Parsed Preview Table */}
            {importParsedRows.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-700">
                    Pratinjau: {importParsedRows.length} Baris Terbaca • {importSelectedIndices.length} Baris Dipilih
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const valids = importParsedRows.map((r, i) => (r.isValid ? i : -1)).filter((i) => i !== -1);
                        setImportSelectedIndices(importSelectedIndices.length === valids.length ? [] : valids);
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold"
                    >
                      Pilih Semua Valid
                    </button>
                    <button
                      type="button"
                      onClick={handleExecuteInlineImport}
                      disabled={isImporting || importSelectedIndices.length === 0}
                      className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Eksekusi Impor Data</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0">
                      <tr>
                        <th className="p-2 text-center w-8">#</th>
                        <th className="p-2">Nama</th>
                        <th className="p-2">Kategori</th>
                        <th className="p-2">Keperluan</th>
                        <th className="p-2">Tanggal</th>
                        <th className="p-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {importParsedRows.map((row, idx) => (
                        <tr key={idx} className={row.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/50'}>
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={importSelectedIndices.includes(idx)}
                              disabled={!row.isValid}
                              onChange={() =>
                                setImportSelectedIndices((prev) =>
                                  prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                                )
                              }
                            />
                          </td>
                          <td className="p-2 font-bold text-slate-900">{row.nama}</td>
                          <td className="p-2">{row.jenis}</td>
                          <td className="p-2 text-slate-600">{row.keperluan}</td>
                          <td className="p-2 font-mono">{row.tgl}</td>
                          <td className="p-2">
                            {row.isValid ? (
                              <span className="text-emerald-700 font-bold">Valid</span>
                            ) : (
                              <span className="text-rose-600 font-bold">Nama Kosong</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Ekspor Seluruh Data */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Ekspor Seluruh Rekaman Presensi</h3>
                <p className="text-xs text-slate-500">Simpan cadangan data kunjungan pemustaka ke format Excel atau CSV.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleExport('xlsx', false)}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ekspor Seluruh Rekaman ke Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('csv', false)}
                className="px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Ekspor ke File CSV (.csv)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: STATISTIK & REKAPITULASI */}
      {activeSubTab === 'statistik' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Source Selector for Statistics */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                <span>Sumber Statistik:</span>
              </span>
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('semua')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    visitSourceMode === 'semua' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua Sumber
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('embed')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    visitSourceMode === 'embed' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Sematan / Embed ({embedded.embedVisits.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectVisitSource('web')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    visitSourceMode === 'web' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Web Aplikasi ({kunjungan.length})
                </button>
              </div>
            </div>
            {embedded.hasEmbedSource && (
              <button
                type="button"
                onClick={embedded.refresh}
                disabled={embedded.isLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${embedded.isLoading ? 'animate-spin' : ''}`} />
                <span>Segarkan Sematan</span>
              </button>
            )}
          </div>

          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                <span>Hari Ini</span>
                <Clock className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{stats.today}</div>
              <p className="text-[11px] text-slate-400">Pengunjung presensi tanggal {todayStr}</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                <span>Siswa</span>
                <GraduationCap className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{stats.siswa}</div>
              <p className="text-[11px] text-slate-400">
                {stats.total > 0 ? Math.round((stats.siswa / stats.total) * 100) : 0}% dari seluruh kunjungan
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                <span>Guru &amp; Tendik</span>
                <Briefcase className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{stats.guru + stats.tendik}</div>
              <p className="text-[11px] text-slate-400">Guru ({stats.guru}) • Tenaga Kependidikan ({stats.tendik})</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                <span>Tamu Umum</span>
                <Building2 className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">{stats.umum}</div>
              <p className="text-[11px] text-slate-400">Pengunjung luar &amp; studi banding</p>
            </div>
          </div>

          {/* Breakdown & Top Purposes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Breakdown Card */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Distribusi Kategori Pemustaka</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Siswa</span>
                    <span>{stats.siswa} ({stats.total > 0 ? Math.round((stats.siswa / stats.total) * 100) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${stats.total > 0 ? (stats.siswa / stats.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Guru</span>
                    <span>{stats.guru} ({stats.total > 0 ? Math.round((stats.guru / stats.total) * 100) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full"
                      style={{ width: `${stats.total > 0 ? (stats.guru / stats.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Tenaga Kependidikan</span>
                    <span>{stats.tendik} ({stats.total > 0 ? Math.round((stats.tendik / stats.total) * 100) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{ width: `${stats.total > 0 ? (stats.tendik / stats.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Tamu Umum</span>
                    <span>{stats.umum} ({stats.total > 0 ? Math.round((stats.umum / stats.total) * 100) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${stats.total > 0 ? (stats.umum / stats.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Top Purposes Card */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <span>Tujuan &amp; Aktivitas Terbanyak</span>
              </h3>

              <div className="space-y-2.5 text-xs">
                {stats.topPurposes.map(([purpose, count], i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-150 rounded-xl">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-200 font-bold text-slate-700 flex items-center justify-center text-[10px]">
                        {i + 1}
                      </span>
                      <span className="font-semibold text-slate-800">{purpose}</span>
                    </div>
                    <span className="font-extrabold text-blue-900 bg-blue-100 px-2 py-0.5 rounded-full text-[11px]">
                      {count} kali
                    </span>
                  </div>
                ))}
                {stats.topPurposes.length === 0 && (
                  <p className="text-slate-400 text-xs py-4 text-center">Belum ada data aktivitas presensi tercatat.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Visit Modal */}
      {editingVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h4 className="font-extrabold text-sm text-slate-900">Edit Data Presensi Kunjungan</h4>
              <button onClick={() => setEditingVisit(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditVisit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Pemustaka</label>
                <input
                  type="text"
                  value={editingVisit.nama}
                  onChange={(e) => setEditingVisit({ ...editingVisit, nama: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kategori Pemustaka</label>
                <select
                  value={editingVisit.jenisPengunjung}
                  onChange={(e) => setEditingVisit({ ...editingVisit, jenisPengunjung: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  <option value="Siswa">Siswa</option>
                  <option value="Guru">Guru</option>
                  <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
                  <option value="Umum">Umum / Tamu</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelas / Unit</label>
                <input
                  type="text"
                  value={editingVisit.kelas || ''}
                  onChange={(e) => setEditingVisit({ ...editingVisit, kelas: e.target.value })}
                  placeholder="Contoh: X-A atau Guru Matematika"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keperluan Kunjungan</label>
                <input
                  type="text"
                  value={editingVisit.keperluan}
                  onChange={(e) => setEditingVisit({ ...editingVisit, keperluan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingVisit(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {isImportModalOpen && (
        <ImportKunjunganModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMsg(msg);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* CONFIRM DELETE SINGLE VISIT MODAL */}
      <ConfirmModal
        isOpen={Boolean(visitToDelete)}
        title="Konfirmasi Hapus Presensi"
        isDanger={true}
        confirmText="Ya, Hapus"
        onClose={() => setVisitToDelete(null)}
        onConfirm={handleConfirmDeleteSingle}
        message={
          visitToDelete ? (
            <p className="text-xs text-slate-700">
              Apakah Anda yakin ingin menghapus catatan presensi kunjungan atas nama{' '}
              <strong>{visitToDelete.nama}</strong>?
            </p>
          ) : ''
        }
      />

      {/* CONFIRM BULK DELETE VISITS MODAL */}
      <ConfirmModal
        isOpen={isBulkDeleteModalOpen}
        title="Hapus Massal Presensi Kunjungan"
        isDanger={true}
        confirmText={`Hapus ${selectedVisitIds.length} Presensi`}
        onClose={() => setIsBulkDeleteModalOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        message={
          <p className="text-xs text-slate-700">
            Apakah Anda yakin ingin menghapus <strong>{selectedVisitIds.length}</strong> catatan presensi kunjungan yang dipilih?
          </p>
        }
      />

      {/* RESET PRESENSI MODAL (ADMIN ONLY) */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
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

      {/* PRINTABLE OFFICIAL REPORT FOR MANAGEMENT MODE */}
      <div id="printable-kelola-kunjungan" className="hidden print:block bg-white text-black p-6">
        <div className="max-w-5xl mx-auto space-y-5 text-black">
          <KopSurat settings={settings} />
          <div className="text-center pt-1 pb-2">
            <h2 className="text-base sm:text-lg font-black uppercase tracking-wide underline decoration-2 underline-offset-4 text-black">
              LAPORAN KUNJUNGAN &amp; AKTIVITAS PERPUSTAKAAN
            </h2>
            <p className="text-xs font-semibold text-slate-700 mt-1">
              Periode:{' '}
              {filterPeriod === 'today'
                ? `Hari Ini (${todayStr})`
                : filterPeriod === 'range'
                ? `${filterStartDate || 'Awal'} s.d. ${filterEndDate || 'Sekarang'}`
                : 'Semua Riwayat Kunjungan'}{' '}
              • Sumber: {getVisitSourceLabel(visitSourceMode)}
              {filterCategory !== 'ALL' ? ` • Kategori: ${filterCategory}` : ''} • Total {filteredKunjungan.length} Data
            </p>
          </div>

          <table className="w-full text-left text-[11px] border border-black border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-black font-bold text-black">
                <th className="py-1.5 px-2 border-r border-black w-8 text-center">No</th>
                <th className="py-1.5 px-2 border-r border-black w-28">Tanggal &amp; Jam</th>
                <th className="py-1.5 px-2 border-r border-black w-28">No. KTA / NIS</th>
                <th className="py-1.5 px-2 border-r border-black">Nama Pemustaka</th>
                <th className="py-1.5 px-2 border-r border-black w-24">Kategori</th>
                <th className="py-1.5 px-2 border-r border-black w-28">Kelas / Unit</th>
                <th className="py-1.5 px-2 border-r border-black">Aktivitas / Keperluan</th>
                <th className="py-1.5 px-2 w-20">Sumber</th>
              </tr>
            </thead>
            <tbody>
              {filteredKunjungan.map((k, idx) => (
                <tr key={k.id} className="border-b border-black">
                  <td className="py-1.5 px-2 border-r border-black text-center font-mono">{idx + 1}</td>
                  <td className="py-1.5 px-2 border-r border-black font-mono">
                    {k.tanggal || '-'} {(k.waktuMasuk || '').slice(0, 5)}
                  </td>
                  <td className="py-1.5 px-2 border-r border-black font-mono">{k.nomorAnggota || '-'}</td>
                  <td className="py-1.5 px-2 border-r border-black font-bold uppercase">{k.nama}</td>
                  <td className="py-1.5 px-2 border-r border-black">{k.jenisPengunjung}</td>
                  <td className="py-1.5 px-2 border-r border-black">{k.kelas || '-'}</td>
                  <td className="py-1.5 px-2 border-r border-black">{k.keperluan}</td>
                  <td className="py-1.5 px-2">{k.sumberData === 'embed' ? 'Sematan' : 'Web'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <InteractiveSignatureBlock
            settings={settings}
            signatories={resolveActiveSignatories(
              settings,
              new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })
            )}
            interactive={false}
            showToolbar={false}
            className="pt-6"
            textSizeClass="text-xs"
          />
        </div>
      </div>

      <CameraBarcodeScannerModal
        isOpen={isCameraScanOpen}
        onClose={() => setIsCameraScanOpen(false)}
        onScanSuccess={(rawCode) => {
          const clean = rawCode.startsWith('SMASA-KTA|')
            ? rawCode.split('|')[1] || rawCode
            : rawCode.trim();
          setScanOrIdInput(clean);
          const found = anggota.find(
            (a) =>
              a.nomorAnggota.toLowerCase() === clean.toLowerCase() ||
              (a.nisNip && a.nisNip.toLowerCase() === clean.toLowerCase()) ||
              (a.nisn && a.nisn.toLowerCase() === clean.toLowerCase())
          );
          if (found) {
            const recorded = db.recordVisit(found.nama, found.jenisAnggota, guestPurpose, found.nomorAnggota);
            setSuccessMsg(`Selamat datang di Perpustakaan SMASA, ${recorded.nama}! Presensi tercatat otomatis via kamera.`);
            try {
              voiceNotifier.welcomeVisitor(recorded.nama, dbState.settings?.namaSekolah || 'SMA Negeri 1 Kudus');
            } catch {}
            setScanOrIdInput('');
            setTimeout(() => setSuccessMsg(''), 5000);
          }
        }}
        title="Scan Kamera Presensi Kunjungan"
        subtitle="Arahkan kamera ke QR Code atau Barcode Kartu Anggota (KTA)"
      />
    </div>
  );
};
