import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  CreditCard,
  Edit2,
  Trash2,
  Check,
  AlertCircle,
  ShieldAlert,
  UserCheck,
  Calendar,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  UploadCloud,
  X,
  GraduationCap,
  BookOpen,
  Clock,
  RotateCcw,
  Receipt,
  CheckCircle2,
  BookmarkPlus,
  Activity,
  Star,
  MapPin,
} from 'lucide-react';
import { DatabaseState, db, getStudentExpiryByKelas, formatMasaBerlakuDisplay } from '../services/db';
import { Anggota, JenisAnggota, StatusAnggota } from '../types';
import {
  exportToExcel,
  exportToCSV,
  downloadMemberTemplateExcel,
  downloadMemberTemplateCSV,
  MEMBER_TEMPLATE_HEADERS,
} from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import { ImportAnggotaModal } from '../components/ImportAnggotaModal';
import { BulkPhotoByNameModal } from '../components/BulkPhotoByNameModal';
import { BulkUpdateBiodataAnggotaModal } from '../components/BulkUpdateBiodataAnggotaModal';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { MassPromotionModal } from '../components/MassPromotionModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { Camera, Sparkles, Eye } from 'lucide-react';
import { MemberPhoto } from '../components/MemberPhoto';
import { hasOfficialMemberPhoto, normalizeMemberPhotoUrl } from '../utils/memberPhotoHelper';

interface AnggotaViewProps {
  dbState: DatabaseState;
  onNavigateToPrintCard: (memberId: string) => void;
}

export const AnggotaView: React.FC<AnggotaViewProps> = ({ dbState, onNavigateToPrintCard }) => {
  const {
    anggota,
    kelas,
    buku = [],
    peminjaman = [],
    pengembalian = [],
    denda = [],
    kunjungan = [],
    requestBuku = [],
    reservasiBuku = [],
    ulasanBuku = [],
  } = dbState;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterKelas, setFilterKelas] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Multi-select state
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberToDelete, setMemberToDelete] = useState<Anggota | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBulkPhotoModalOpen, setIsBulkPhotoModalOpen] = useState(false);
  const [isBulkBiodataModalOpen, setIsBulkBiodataModalOpen] = useState(false);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [isTemplatePreviewOpen, setIsTemplatePreviewOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Anggota | null>(null);
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);
  const [detailPopupTab, setDetailPopupTab] = useState<
    'biodata' | 'sirkulasi' | 'aktivitas' | 'request' | 'all'
  >('biodata');
  const [createAccountForMember, setCreateAccountForMember] = useState(true);

  const detailMember = useMemo(
    () => (detailMemberId ? anggota.find((a) => a.id === detailMemberId) || null : null),
    [detailMemberId, anggota]
  );

  const detailMemberCirculation = useMemo(() => {
    if (!detailMember) {
      return {
        activeItems: [] as Array<{
          key: string;
          nomorPeminjaman: string;
          judul: string;
          barcode: string;
          tanggalPinjam: string;
          tanggalJatuhTempo: string;
          jumlahPerpanjangan: number;
          status: 'DIPINJAM' | 'TERLAMBAT';
          overdueDays: number;
          petugasNama: string;
        }>,
        historyItems: [] as Array<{
          key: string;
          nomorReferensi: string;
          judul: string;
          barcode: string;
          tanggalPinjam: string;
          tanggalKembali: string;
          keterlambatanHari: number;
          totalDenda: number;
          statusDenda: string;
          kondisiBuku: string;
          statusItem: string;
        }>,
        fines: [] as typeof denda,
        requests: [] as typeof requestBuku,
        reservations: [] as typeof reservasiBuku,
        visits: [] as typeof kunjungan,
        visitPurposes: [] as Array<{ keperluan: string; count: number }>,
        reviews: [] as Array<(typeof ulasanBuku)[number] & { judulBuku: string }>,
        allBorrowedBooks: [] as Array<{
          key: string;
          nomorReferensi: string;
          judul: string;
          barcode: string;
          tanggalPinjam: string;
          tanggalKembaliAtauTempo: string;
          status: 'DIPINJAM' | 'TERLAMBAT' | 'KEMBALI' | 'HILANG';
          overdueDays: number;
          kondisiBuku: string;
        }>,
        totalTransactions: 0,
        totalBooksBorrowed: 0,
        overdueCount: 0,
        unpaidFinesTotal: 0,
        totalVisits: 0,
        lastVisitDate: '',
        isBebasTanggungan: true,
      };
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();

    const memberLoans = peminjaman
      .filter(
        (p) =>
          p.anggotaId === detailMember.id ||
          (detailMember.nomorAnggota && p.nomorAnggota === detailMember.nomorAnggota)
      )
      .sort((a, b) => (b.tanggalPinjam || '').localeCompare(a.tanggalPinjam || ''));

    const activeItems: Array<{
      key: string;
      nomorPeminjaman: string;
      judul: string;
      barcode: string;
      tanggalPinjam: string;
      tanggalJatuhTempo: string;
      jumlahPerpanjangan: number;
      status: 'DIPINJAM' | 'TERLAMBAT';
      overdueDays: number;
      petugasNama: string;
    }> = [];

    const returnedFromLoans: Array<{
      key: string;
      nomorReferensi: string;
      judul: string;
      barcode: string;
      tanggalPinjam: string;
      tanggalKembali: string;
      keterlambatanHari: number;
      totalDenda: number;
      statusDenda: string;
      kondisiBuku: string;
      statusItem: string;
    }> = [];

    let totalBooksBorrowed = 0;

    memberLoans.forEach((loan) => {
      const items = loan.items || [];
      totalBooksBorrowed += items.length || loan.jumlahBuku || 0;
      items.forEach((item, idx) => {
        if (item.status === 'DIPINJAM' || item.status === 'TERLAMBAT') {
          const dueMs = item.tanggalJatuhTempo
            ? new Date(`${item.tanggalJatuhTempo}T00:00:00`).getTime()
            : todayMs;
          const overdueDays =
            !Number.isNaN(dueMs) && todayMs > dueMs
              ? Math.floor((todayMs - dueMs) / (1000 * 60 * 60 * 24))
              : 0;
          activeItems.push({
            key: `${loan.id}-${item.idDetail || idx}`,
            nomorPeminjaman: loan.nomorPeminjaman,
            judul: item.judul,
            barcode: item.barcode,
            tanggalPinjam: item.tanggalPinjam || loan.tanggalPinjam,
            tanggalJatuhTempo: item.tanggalJatuhTempo || loan.tanggalJatuhTempo,
            jumlahPerpanjangan: item.jumlahPerpanjangan || 0,
            status: overdueDays > 0 || item.status === 'TERLAMBAT' ? 'TERLAMBAT' : 'DIPINJAM',
            overdueDays,
            petugasNama: loan.petugasNama || '-',
          });
        } else {
          returnedFromLoans.push({
            key: `loan-${loan.id}-${item.idDetail || idx}`,
            nomorReferensi: loan.nomorPeminjaman,
            judul: item.judul,
            barcode: item.barcode,
            tanggalPinjam: item.tanggalPinjam || loan.tanggalPinjam,
            tanggalKembali: item.tanggalKembali || '-',
            keterlambatanHari: 0,
            totalDenda: item.denda || 0,
            statusDenda: item.denda > 0 ? 'ADA DENDA' : 'TIDAK ADA',
            kondisiBuku: item.status === 'HILANG' ? 'HILANG' : 'BAIK',
            statusItem: item.status,
          });
        }
      });
    });

    const memberReturns = pengembalian
      .filter((r) => r.anggotaId === detailMember.id)
      .sort((a, b) => (b.tanggalKembali || '').localeCompare(a.tanggalKembali || ''));

    const returnKeys = new Set(
      memberReturns.map((r) => `${r.peminjamanId}|${r.eksemplarId || r.barcode}`)
    );

    const historyItems = [
      ...memberReturns.map((r) => {
        const linkedLoan = memberLoans.find((l) => l.id === r.peminjamanId);
        return {
          key: r.id,
          nomorReferensi: r.nomorPengembalian || linkedLoan?.nomorPeminjaman || '-',
          judul: r.judulBuku,
          barcode: r.barcode,
          tanggalPinjam: linkedLoan?.tanggalPinjam || '-',
          tanggalKembali: r.tanggalKembali || '-',
          keterlambatanHari: r.keterlambatanHari || 0,
          totalDenda: r.totalDenda || 0,
          statusDenda: r.statusDenda || 'TIDAK ADA',
          kondisiBuku: r.kondisiBuku || 'BAIK',
          statusItem: 'KEMBALI',
        };
      }),
      ...returnedFromLoans.filter((item) => {
        const loanMatch = memberLoans.find((l) => l.nomorPeminjaman === item.nomorReferensi);
        if (!loanMatch) return true;
        return !returnKeys.has(`${loanMatch.id}|${item.barcode}`);
      }),
    ].sort((a, b) => (b.tanggalKembali || '').localeCompare(a.tanggalKembali || ''));

    const memberFines = denda
      .filter((d) => d.anggotaId === detailMember.id)
      .sort((a, b) => (b.tanggalDenda || '').localeCompare(a.tanggalDenda || ''));

    const unpaidFinesTotal = memberFines
      .filter((d) => d.status !== 'LUNAS')
      .reduce((acc, d) => acc + Number(d.sisaDenda || 0), 0);

    const overdueCount = activeItems.filter((i) => i.status === 'TERLAMBAT').length;

    const normText = (s?: string) =>
      String(s || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
    const memberNormName = normText(detailMember.nama);
    const memberNis = normText(detailMember.nisNip);
    const memberNisn = normText(detailMember.nisn);
    const memberNoAgt = normText(detailMember.nomorAnggota);

    // 1. Buku yang di-request oleh anggota
    const memberRequests = requestBuku
      .filter((req) => {
        if (req.anggotaId && req.anggotaId === detailMember.id) return true;
        const reqIdent = normText(req.identitasPengusul || req.nomorIdentitas);
        if (
          reqIdent &&
          ((memberNis && reqIdent === memberNis) ||
            (memberNisn && reqIdent === memberNisn) ||
            (memberNoAgt && reqIdent === memberNoAgt))
        ) {
          return true;
        }
        if (memberNormName && normText(req.namaPengusul) === memberNormName) return true;
        return false;
      })
      .sort((a, b) =>
        (b.tanggal || b.createdAt || '').localeCompare(a.tanggal || a.createdAt || '')
      );

    // 2. Reservasi / antrean buku oleh anggota
    const memberReservations = reservasiBuku
      .filter(
        (rsv) =>
          rsv.anggotaId === detailMember.id ||
          (memberNoAgt && normText(rsv.nomorAnggota) === memberNoAgt) ||
          (memberNis && normText(rsv.nisNip) === memberNis)
      )
      .sort((a, b) =>
        (b.tanggalReservasi || b.createdAt || '').localeCompare(
          a.tanggalReservasi || a.createdAt || ''
        )
      );

    // 3. Riwayat kunjungan ke perpustakaan
    const memberVisits = kunjungan
      .filter(
        (k) =>
          k.anggotaId === detailMember.id ||
          (memberNoAgt && normText(k.nomorAnggota) === memberNoAgt) ||
          (memberNormName && normText(k.nama) === memberNormName)
      )
      .sort((a, b) =>
        `${b.tanggal || ''} ${b.waktuMasuk || ''}`.localeCompare(
          `${a.tanggal || ''} ${a.waktuMasuk || ''}`
        )
      );

    // Rekap keperluan kunjungan
    const visitPurposeMap = new Map<string, number>();
    memberVisits.forEach((v) => {
      const purpose = (v.keperluan || 'Kunjungan Umum').trim();
      visitPurposeMap.set(purpose, (visitPurposeMap.get(purpose) || 0) + 1);
    });
    const visitPurposes = Array.from(visitPurposeMap.entries())
      .map(([keperluan, count]) => ({ keperluan, count }))
      .sort((a, b) => b.count - a.count);

    // 4. Ulasan buku oleh anggota
    const memberReviews = ulasanBuku
      .filter(
        (u) =>
          u.anggotaId === detailMember.id ||
          (memberNoAgt && normText(u.nomorAnggota) === memberNoAgt)
      )
      .map((u) => {
        const matchedBook = buku.find((b) => b.id === u.bukuId);
        return {
          ...u,
          judulBuku: matchedBook?.judul || `Buku (${u.bukuId})`,
        };
      })
      .sort((a, b) =>
        (b.tanggal || b.createdAt || '').localeCompare(a.tanggal || a.createdAt || '')
      );

    // 5. Gabungan seluruh riwayat buku yang pernah dipinjam (aktif + sudah kembali)
    const allBorrowedBooks: Array<{
      key: string;
      nomorReferensi: string;
      judul: string;
      barcode: string;
      tanggalPinjam: string;
      tanggalKembaliAtauTempo: string;
      status: 'DIPINJAM' | 'TERLAMBAT' | 'KEMBALI' | 'HILANG';
      overdueDays: number;
      kondisiBuku: string;
    }> = [
      ...activeItems.map((item) => ({
        key: `active-${item.key}`,
        nomorReferensi: item.nomorPeminjaman,
        judul: item.judul,
        barcode: item.barcode,
        tanggalPinjam: item.tanggalPinjam || '-',
        tanggalKembaliAtauTempo: item.tanggalJatuhTempo || '-',
        status: item.status,
        overdueDays: item.overdueDays,
        kondisiBuku: '-',
      })),
      ...historyItems.map((item) => ({
        key: `hist-${item.key}`,
        nomorReferensi: item.nomorReferensi,
        judul: item.judul,
        barcode: item.barcode,
        tanggalPinjam: item.tanggalPinjam || '-',
        tanggalKembaliAtauTempo: item.tanggalKembali || '-',
        status: (item.statusItem === 'HILANG' ? 'HILANG' : 'KEMBALI') as 'KEMBALI' | 'HILANG',
        overdueDays: item.keterlambatanHari || 0,
        kondisiBuku: item.kondisiBuku || 'BAIK',
      })),
    ].sort((a, b) => (b.tanggalPinjam || '').localeCompare(a.tanggalPinjam || ''));

    return {
      activeItems,
      historyItems,
      fines: memberFines,
      requests: memberRequests,
      reservations: memberReservations,
      visits: memberVisits,
      visitPurposes,
      reviews: memberReviews,
      allBorrowedBooks,
      totalTransactions: memberLoans.length,
      totalBooksBorrowed,
      overdueCount,
      unpaidFinesTotal,
      totalVisits: memberVisits.length,
      lastVisitDate: memberVisits[0]?.tanggal || '',
      isBebasTanggungan: activeItems.length === 0 && unpaidFinesTotal === 0,
    };
  }, [
    detailMember,
    buku,
    peminjaman,
    pengembalian,
    denda,
    kunjungan,
    requestBuku,
    reservasiBuku,
    ulasanBuku,
  ]);

  const [formMember, setFormMember] = useState<{
    nomorAnggota: string;
    nisNip: string;
    nisn: string;
    nama: string;
    jenisAnggota: JenisAnggota;
    kelas: string;
    noAbsen: string;
    rombel: string;
    jenisKelamin: 'L' | 'P';
    tempatLahir: string;
    tanggalLahir: string;
    agama: string;
    alamat: string;
    noHp: string;
    email: string;
    foto: string;
    waliKelas: string;
    guruBk: string;
    tanggalDaftar: string;
    masaBerlaku: string;
    tahunAjaran: string;
    status: StatusAnggota;
    keterangan: string;
  }>({
    nomorAnggota: '',
    nisNip: '',
    nisn: '',
    nama: '',
    jenisAnggota: 'Siswa',
    kelas: 'X-A',
    noAbsen: '',
    rombel: '1',
    jenisKelamin: 'L',
    tempatLahir: 'Kudus',
    tanggalLahir: '2008-01-01',
    agama: 'Islam',
    alamat: 'Kudus',
    noHp: '081234567890',
    email: '',
    foto: '',
    waliKelas: '',
    guruBk: '',
    tanggalDaftar: new Date().toISOString().split('T')[0],
    masaBerlaku: '2029-06-30',
    tahunAjaran: '',
    status: 'AKTIF',
    keterangan: '',
  });

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  React.useEffect(() => {
    if (errorMessage) {
      voiceNotifier.notify({
        type: 'warning',
        title: 'Perhatian Data Anggota',
        message: errorMessage,
      });
    }
  }, [errorMessage]);

  const { availableStudentClasses, totalStudentCount } = useMemo(() => {
    const classMap = new Map<string, { name: string; count: number }>();
    let studentTotal = 0;

    anggota.forEach((m) => {
      if (m.jenisAnggota !== 'Siswa') return;
      studentTotal += 1;
      const rawClass = (m.kelas || '').trim();
      if (!rawClass) return;
      const key = rawClass.toLowerCase();
      const existing = classMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        classMap.set(key, { name: rawClass, count: 1 });
      }
    });

    (kelas || []).forEach((k) => {
      const rawName = (k?.namaKelas || '').trim();
      if (!rawName) return;
      const key = rawName.toLowerCase();
      if (!classMap.has(key)) {
        classMap.set(key, { name: rawName, count: 0 });
      }
    });

    const sorted = Array.from(classMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' })
    );

    return {
      availableStudentClasses: sorted,
      totalStudentCount: studentTotal,
    };
  }, [anggota, kelas]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const normFilterKelas = filterKelas.trim().toLowerCase();
    return anggota.filter((m) => {
      const matchQuery =
        !q ||
        m.nama.toLowerCase().includes(q) ||
        m.nomorAnggota.toLowerCase().includes(q) ||
        m.nisNip.includes(searchQuery) ||
        (m.nisn || '').includes(searchQuery) ||
        (m.nik || '').includes(searchQuery) ||
        (m.noKk || '').includes(searchQuery) ||
        (m.sekolahAsal || '').toLowerCase().includes(q) ||
        (m.kelurahan || '').toLowerCase().includes(q) ||
        (m.kecamatan || '').toLowerCase().includes(q) ||
        (m.dataAyah?.nama || '').toLowerCase().includes(q) ||
        (m.dataIbu?.nama || '').toLowerCase().includes(q) ||
        (m.waliKelas || '').toLowerCase().includes(q);
      const matchJenis = !filterJenis || m.jenisAnggota === filterJenis;
      const matchKelas =
        filterJenis !== 'Siswa' ||
        !normFilterKelas ||
        (m.kelas || '').trim().toLowerCase() === normFilterKelas;
      const matchStatus = !filterStatus || m.status === filterStatus;
      return matchQuery && matchJenis && matchKelas && matchStatus;
    });
  }, [anggota, searchQuery, filterJenis, filterKelas, filterStatus]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterJenis, filterKelas, filterStatus, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMembers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredMembers.slice(start, start + pageSize);
  }, [filteredMembers, safePage, pageSize]);

  const selectedMemberIdSet = useMemo(() => new Set(selectedMemberIds), [selectedMemberIds]);

  // Toggle selection
  const handleToggleSelect = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedMemberIds.length === filteredMembers.length) {
      setSelectedMemberIds([]);
    } else {
      setSelectedMemberIds(filteredMembers.map((m) => m.id));
    }
  };

  // Bulk actions
  const handleConfirmBulkDelete = () => {
    if (selectedMemberIds.length === 0) return;
    const res = db.deleteMembersBatch(selectedMemberIds);
    setSelectedMemberIds([]);
    setIsBulkDeleteModalOpen(false);
    if (res.failed > 0) {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} anggota. (${res.failed} tidak dapat dihapus karena memiliki peminjaman aktif)`);
    } else {
      setSuccessMessage(`Berhasil menghapus ${res.deleted} anggota.`);
    }
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleBulkUpdateStatus = (status: StatusAnggota) => {
    if (selectedMemberIds.length === 0) return;
    const count = db.updateMembersStatusBatch(selectedMemberIds, status);
    setSuccessMessage(`Status ${count} anggota terpilih diubah menjadi ${status}.`);
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleMassPromotionSuccess = (summaryMessage: string) => {
    setSuccessMessage(summaryMessage);
    setTimeout(() => setSuccessMessage(''), 8000);
  };

  // Export handlers
  const handleExportMembers = (type: 'xlsx' | 'csv', onlySelected: boolean) => {
    const targetList = onlySelected
      ? anggota.filter((m) => selectedMemberIds.includes(m.id))
      : filteredMembers;

    if (targetList.length === 0) {
      setErrorMessage('Tidak ada data anggota untuk diexport.');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    const headers = [
      ...MEMBER_TEMPLATE_HEADERS,
      'NIK',
      'Agama',
      'RT',
      'RW',
      'Dusun',
      'Kelurahan/Desa',
      'Kecamatan',
      'Kode Pos',
      'Jenis Tinggal',
      'Alat Transportasi',
      'Telepon',
      'E-Mail Pribadi',
      'SKHUN',
      'Penerima KPS',
      'No. KPS',
      'Nama Ayah',
      'Tahun Lahir Ayah',
      'Pendidikan Ayah',
      'Pekerjaan Ayah',
      'Penghasilan Ayah',
      'NIK Ayah',
      'Nama Ibu',
      'Tahun Lahir Ibu',
      'Pendidikan Ibu',
      'Pekerjaan Ibu',
      'Penghasilan Ibu',
      'NIK Ibu',
      'Nama Wali',
      'Tahun Lahir Wali',
      'Pendidikan Wali',
      'Pekerjaan Wali',
      'Penghasilan Wali',
      'NIK Wali',
      'Rombel Saat Ini',
      'No. Peserta UN',
      'No. Seri Ijazah',
      'Penerima KIP',
      'Nomor KIP',
      'Nama di KIP',
      'Nomor KKS',
      'No. Registrasi Akta Lahir',
      'Bank',
      'Nomor Rekening Bank',
      'Rekening Atas Nama',
      'Layak PIP',
      'Alasan Layak PIP',
      'Kebutuhan Khusus',
      'Sekolah Asal',
      'Anak Ke-',
      'Lintang',
      'Bujur',
      'No. KK',
      'Berat Badan (kg)',
      'Tinggi Badan (cm)',
      'Lingkar Kepala (cm)',
      'Jumlah Saudara Kandung',
      'Jarak Rumah ke Sekolah (km)',
    ];
    const data = targetList.map((m) => [
      m.nomorAnggota || '',
      m.nisNip || '',
      m.nisn || '',
      m.nama || '',
      m.jenisAnggota || 'Siswa',
      m.kelas || '-',
      m.noAbsen || '',
      m.tempatLahir || '',
      m.tanggalLahir || '',
      m.email || '',
      m.foto || '',
      m.alamat || '',
      m.noHp || '',
      m.jenisKelamin || 'L',
      m.status || 'AKTIF',
      m.waliKelas || '',
      m.guruBk || '',
      m.tanggalDaftar || '',
      m.masaBerlaku || '',
      m.tahunAjaran || '',
      m.nik || '',
      m.agama || '',
      m.rt || '',
      m.rw || '',
      m.dusun || '',
      m.kelurahan || '',
      m.kecamatan || '',
      m.kodePos || '',
      m.jenisTinggal || '',
      m.alatTransportasi || '',
      m.telepon || '',
      m.emailPribadi || '',
      m.skhun || '',
      m.penerimaKps || '',
      m.noKps || '',
      m.dataAyah?.nama || '',
      m.dataAyah?.tahunLahir || '',
      m.dataAyah?.jenjangPendidikan || '',
      m.dataAyah?.pekerjaan || '',
      m.dataAyah?.penghasilan || '',
      m.dataAyah?.nik || '',
      m.dataIbu?.nama || '',
      m.dataIbu?.tahunLahir || '',
      m.dataIbu?.jenjangPendidikan || '',
      m.dataIbu?.pekerjaan || '',
      m.dataIbu?.penghasilan || '',
      m.dataIbu?.nik || '',
      m.dataWali?.nama || '',
      m.dataWali?.tahunLahir || '',
      m.dataWali?.jenjangPendidikan || '',
      m.dataWali?.pekerjaan || '',
      m.dataWali?.penghasilan || '',
      m.dataWali?.nik || '',
      m.rombelSaatIni || '',
      m.noPesertaUn || '',
      m.noSeriIjazah || '',
      m.penerimaKip || '',
      m.nomorKip || '',
      m.namaDiKip || '',
      m.nomorKks || '',
      m.noRegistrasiAktaLahir || '',
      m.bank || '',
      m.nomorRekeningBank || '',
      m.rekeningAtasNama || '',
      m.layakPip || '',
      m.alasanLayakPip || '',
      m.kebutuhanKhusus || '',
      m.sekolahAsal || '',
      m.anakKe || '',
      m.lintang || '',
      m.bujur || '',
      m.noKk || '',
      m.beratBadan || '',
      m.tinggiBadan || '',
      m.lingkarKepala || '',
      m.jumlahSaudaraKandung || '',
      m.jarakRumahKm || '',
    ]);

    const filename = `Data_Anggota_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (type === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Anggota Perpustakaan', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleOpenAdd = () => {
    setEditingMember(null);
    const nextNum = anggota.length + 1;
    const autoNo = `AGT-${String(nextNum).padStart(6, '0')}`;
    const defaultKelas = kelas[0]?.namaKelas || 'X-A';
    setFormMember({
      nomorAnggota: autoNo,
      nisNip: '',
      nisn: '',
      nama: '',
      jenisAnggota: 'Siswa',
      kelas: defaultKelas,
      noAbsen: '',
      rombel: '1',
      jenisKelamin: 'L',
      tempatLahir: 'Kudus',
      tanggalLahir: '2008-05-15',
      agama: 'Islam',
      alamat: 'Kabupaten Kudus',
      noHp: '',
      email: '',
      foto: '',
      waliKelas: '',
      guruBk: '',
      tanggalDaftar: new Date().toISOString().split('T')[0],
      masaBerlaku: getStudentExpiryByKelas(defaultKelas, 'Siswa', '1'),
      tahunAjaran: '',
      status: 'AKTIF',
      keterangan: '',
    });
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (m: Anggota) => {
    setEditingMember(m);
    setFormMember({
      nomorAnggota: m.nomorAnggota,
      nisNip: m.nisNip,
      nisn: m.nisn || '',
      nama: m.nama,
      jenisAnggota: m.jenisAnggota,
      kelas: m.kelas || '',
      noAbsen: m.noAbsen || '',
      rombel: m.rombel || '',
      jenisKelamin: m.jenisKelamin,
      tempatLahir: m.tempatLahir || 'Kudus',
      tanggalLahir: m.tanggalLahir,
      agama: m.agama || 'Islam',
      alamat: m.alamat,
      noHp: m.noHp,
      email: m.email,
      foto: m.foto || '',
      waliKelas: m.waliKelas || '',
      guruBk: m.guruBk || '',
      tanggalDaftar: m.tanggalDaftar,
      masaBerlaku: m.masaBerlaku,
      tahunAjaran: m.tahunAjaran || '',
      status: m.status,
      keterangan: m.keterangan || '',
    });
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formMember.nama.trim()) {
      setErrorMessage('Nama anggota tidak boleh kosong.');
      return;
    }

    const normalizedForm = {
      ...formMember,
      foto: normalizeMemberPhotoUrl(formMember.foto),
    };

    try {
      if (editingMember) {
        db.updateMember(editingMember.id, normalizedForm);
        setSuccessMessage(`Data anggota "${normalizedForm.nama}" berhasil diperbarui.`);
      } else {
        const created = db.saveMember(normalizedForm, createAccountForMember);
        const userMsg = created.userCreated ? ` dan akun pengguna (${created.userCreated.username}) dibuat` : '';
        setSuccessMessage(`Anggota "${created.nama}" berhasil ditambahkan${userMsg}.`);
      }
      setIsModalOpen(false);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan anggota.');
    }
  };

  const handleConfirmDelete = () => {
    if (!memberToDelete) return;
    try {
      db.deleteMember(memberToDelete.id);
      setSelectedMemberIds((prev) => prev.filter((id) => id !== memberToDelete.id));
      setSuccessMessage(`Anggota "${memberToDelete.nama}" berhasil dihapus.`);
      setMemberToDelete(null);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menghapus anggota.');
      setMemberToDelete(null);
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    if (format === 'xlsx') {
      downloadMemberTemplateExcel();
      voiceNotifier.notify({
        type: 'success',
        title: 'Template Excel Diunduh',
        message: 'Format template Excel biodata anggota (NISN, Alamat, TTL, No HP, Email) berhasil diunduh.',
      });
      setSuccessMessage('Template Excel Biodata Anggota berhasil diunduh.');
    } else {
      downloadMemberTemplateCSV();
      voiceNotifier.notify({
        type: 'success',
        title: 'Template CSV Diunduh',
        message: 'Format template CSV biodata anggota SMASA berhasil diunduh.',
      });
      setSuccessMessage('Template CSV Biodata Anggota berhasil diunduh.');
    }
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  return (
    <div className="space-y-5">
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Header action bar with Export & Template */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Direktori Anggota Perpustakaan SMASA</h2>
          <p className="text-xs text-slate-500">
            Total {anggota.length} anggota terdaftar (Siswa, Guru, Tendik, Tamu)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Template Download Toolbar */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs shadow-2xs">
            <span className="text-[11px] font-bold text-slate-600 px-2 flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
              <span>Template:</span>
            </span>
            <a
              href="/api/templates/download?type=member_excel&format=xlsx"
              download="Template_Biodata_Massal_Anggota_SMASA.xlsx"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplate('xlsx')}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-emerald-200/60 no-underline"
              title="Unduh Langsung File Template Excel (.xlsx) untuk Input Massal NISN, Alamat, TTL, No HP, Email"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </a>
            <a
              href="/api/templates/download?type=member_csv&format=csv"
              download="Template_Biodata_Massal_Anggota_SMASA.csv"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleDownloadTemplate('csv')}
              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-blue-200/60 no-underline"
              title="Unduh Langsung File Template CSV (.csv) untuk Input Massal NISN, Alamat, TTL, No HP, Email"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>CSV</span>
            </a>
            <button
              type="button"
              onClick={() => setIsTemplatePreviewOpen(true)}
              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-slate-200"
              title="Lihat Pratinjau Tabel Kolom & Salin Teks Format CSV"
            >
              <Eye className="w-3 h-3 text-slate-600" />
              <span className="text-[10px]">Lihat & Salin</span>
            </button>
          </div>

          {/* Export Dropdown Toolbar */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 text-xs">
            <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
              <Download className="w-3.5 h-3.5" />
              <span>Export:</span>
            </span>
            <button
              onClick={() => handleExportMembers('xlsx', false)}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh data anggota format Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={() => handleExportMembers('csv', false)}
              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg transition-colors flex items-center gap-1"
              title="Unduh data anggota format CSV"
            >
              <span>CSV</span>
            </button>
          </div>

          <button
            onClick={() => setIsPromoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Promosi Kenaikan Kelas Massal (X ke XI, XI ke XII, dan Kelulusan XII ke Alumni)"
          >
            <GraduationCap className="w-4 h-4 text-amber-600" />
            <span>Kenaikan Kelas Massal</span>
          </button>

          <button
            onClick={() => setIsBulkPhotoModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Masukkan Foto Siswa / Anggota Otomatis Sesuai Namanya (CSV / Excel Indeks Foto / File Foto)"
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span>Masukkan Foto Sesuai Nama</span>
          </button>

          <button
            onClick={() => setIsBulkBiodataModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            title="Tambah & Update Massal Alamat, NISN, Tempat Lahir, Tgl Lahir, No. HP, dan Email (Excel Dapodik / Spreadsheet Grid / Paste)"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>Update Biodata Massal</span>
          </button>

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold rounded-xl shadow-xs transition-all"
            title="Impor anggota dari data Dapodik / Excel / CSV"
          >
            <UploadCloud className="w-4 h-4 text-indigo-600" />
            <span>Impor Anggota</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Anggota Baru</span>
          </button>
        </div>
      </div>

      {/* Multi-Select Floating Toolbar */}
      {selectedMemberIds.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-blue-900 bg-blue-200/80 px-2 py-0.5 rounded-full text-[11px]">
              {selectedMemberIds.length} Anggota Dipilih
            </span>
            <span className="text-slate-600 text-[11px]">Aksi massal data anggota:</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsBulkBiodataModalOpen(true)}
              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Isi atau perbarui alamat, NISN, tempat/tgl lahir, HP, dan email anggota terpilih"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Update Biodata ({selectedMemberIds.length})</span>
            </button>

            <select
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkUpdateStatus(e.target.value as StatusAnggota);
                  e.target.value = '';
                }
              }}
              defaultValue=""
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 text-xs font-semibold"
            >
              <option value="" disabled>
                Ubah Status Terpilih...
              </option>
              <option value="AKTIF">Set ke: AKTIF</option>
              <option value="NONAKTIF">Set ke: NONAKTIF</option>
              <option value="BLOKIR">Set ke: BLOKIR</option>
            </select>

            <button
              onClick={() => handleExportMembers('xlsx', true)}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Terpilih (Excel)</span>
            </button>

            <button
              onClick={() => handleExportMembers('csv', true)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-lg flex items-center gap-1"
            >
              <span>Export Terpilih (CSV)</span>
            </button>

            <button
              onClick={() => setIsBulkDeleteModalOpen(true)}
              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus {selectedMemberIds.length} Anggota</span>
            </button>

            <button
              onClick={() => setSelectedMemberIds([])}
              className="text-slate-500 hover:text-slate-800 text-[11px] underline px-1"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Toolbar filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama anggota, nomor anggota, atau NIS/NIP..."
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-blue-500 focus:bg-white"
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
          value={filterJenis}
          onChange={(e) => {
            const nextJenis = e.target.value;
            setFilterJenis(nextJenis);
            if (nextJenis !== 'Siswa') {
              setFilterKelas('');
            }
          }}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500 cursor-pointer"
        >
          <option value="">Semua Kategori</option>
          <option value="Siswa">Siswa</option>
          <option value="Guru">Guru</option>
          <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
          <option value="Umum">Umum / Tamu</option>
        </select>

        {filterJenis === 'Siswa' && (
          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            aria-label="Filter Kelas Siswa"
            className="px-3 py-1.5 bg-blue-50/70 border border-blue-200 rounded-lg text-xs font-semibold text-blue-900 focus:outline-blue-500 cursor-pointer"
          >
            <option value="">Semua Kelas ({totalStudentCount})</option>
            {availableStudentClasses.map((kls) => (
              <option key={kls.name} value={kls.name}>
                {kls.name} ({kls.count})
              </option>
            ))}
          </select>
        )}

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500"
        >
          <option value="">Semua Status</option>
          <option value="AKTIF">AKTIF</option>
          <option value="NONAKTIF">NONAKTIF</option>
          <option value="BLOKIR">BLOKIR</option>
        </select>
      </div>

      {/* Member Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={selectedMemberIds.length > 0 && selectedMemberIds.length === filteredMembers.length}
                    onChange={handleSelectAll}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="Pilih Semua Anggota"
                  />
                </th>
                <th className="py-3 px-3">Anggota & Foto</th>
                <th className="py-3 px-3">Nomor Anggota & NIS/NIP</th>
                <th className="py-3 px-3">Jenis & Kelas</th>
                <th className="py-3 px-3">Kontak & Alamat</th>
                <th className="py-3 px-3">Masa Berlaku</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedMembers.map((m) => {
                const statusBadge =
                  m.status === 'AKTIF'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : m.status === 'BLOKIR'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

                const isChecked = selectedMemberIdSet.has(m.id);

                return (
                  <tr key={m.id} className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-blue-50/40' : ''}`}>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSelect(m.id)}
                        className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailPopupTab('biodata');
                            setDetailMemberId(m.id);
                          }}
                          className="w-9 h-11 rounded bg-slate-200 border border-slate-300 overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-blue-500 transition-all"
                          title={`Lihat profil, sirkulasi & informasi ${m.nama}`}
                        >
                          <MemberPhoto
                            foto={m.foto}
                            jenisAnggota={m.jenisAnggota}
                            jenisKelamin={m.jenisKelamin}
                            alt={m.nama}
                            className="w-full h-full object-cover object-top"
                            loading="lazy"
                          />
                        </button>
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setDetailPopupTab('biodata');
                              setDetailMemberId(m.id);
                            }}
                            className="text-left font-bold text-slate-900 hover:text-blue-700 hover:underline text-xs cursor-pointer transition-colors"
                            title="Klik untuk melihat detail informasi, sirkulasi & menu edit anggota"
                          >
                            {m.nama}
                          </button>
                          <div className="text-[10px] text-slate-500">
                            JK: {m.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-blue-900 text-xs">{m.nomorAnggota}</div>
                      <div className="font-mono text-[10px] text-slate-500">NIS/NIP: {m.nisNip || '-'}</div>
                      {m.nisn && (
                        <div className="font-mono text-[10px] text-indigo-700 font-semibold">NISN: {m.nisn}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{m.jenisAnggota}</div>
                      <div className="text-[10px] text-slate-500">
                        {m.kelas || '-'}{m.noAbsen ? ` • Absen ${m.noAbsen}` : ''}
                      </div>
                      {(m.tempatLahir || m.tanggalLahir) && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {m.tempatLahir ? `${m.tempatLahir}, ` : ''}{m.tanggalLahir || ''}
                        </div>
                      )}
                      {m.waliKelas && m.waliKelas !== '-' && (
                        <div className="text-[10px] text-indigo-700 truncate max-w-[160px]" title={`Wali Kelas: ${m.waliKelas}`}>
                          Wali: {m.waliKelas}
                        </div>
                      )}
                      {m.guruBk && m.guruBk !== '-' && (
                        <div className="text-[10px] text-slate-500 truncate max-w-[160px]" title={`Guru BK: ${m.guruBk}`}>
                          BK: {m.guruBk}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 font-medium">{m.noHp || '-'}</div>
                      {m.email && <div className="text-[10px] text-blue-600 truncate max-w-[150px]">{m.email}</div>}
                      <div className="text-[10px] text-slate-400 truncate max-w-[150px]" title={m.alamat}>{m.alamat || '-'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] font-semibold text-emerald-700">
                      <div>{formatMasaBerlakuDisplay(m.masaBerlaku, m.kelas, m.jenisAnggota, m.rombel)}</div>
                      {m.tahunAjaran && (
                        <div className="text-[10px] font-normal text-slate-500">TA {m.tahunAjaran}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onNavigateToPrintCard(m.id)}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold flex items-center gap-1"
                          title="Cetak Kartu Anggota Perpustakaan"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>KTA</span>
                        </button>
                        <button
                          onClick={() => handleOpenEdit(m)}
                          className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded"
                          title="Edit anggota"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setMemberToDelete(m)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                          title="Hapus anggota"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredMembers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    Tidak ada data anggota yang sesuai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Fast Pagination Footer */}
        {filteredMembers.length > 0 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>
                Menampilkan{' '}
                <strong className="text-slate-900">
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredMembers.length)}
                </strong>{' '}
                dari <strong className="text-slate-900">{filteredMembers.length}</strong> anggota
              </span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                aria-label="Jumlah data per halaman"
              >
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
                <option value={100}>100 / hal</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Awal
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <span className="px-2.5 py-1 font-mono font-bold text-slate-800">
                Hal {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Akhir
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: FORM ANGGOTA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">
                  {editingMember ? 'Edit Data Anggota' : 'Daftarkan Anggota Perpustakaan Baru'}
                </h3>
                <p className="text-[11px] text-blue-300">SMA Negeri 1 Kudus</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {errorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor Anggota *</label>
                  <input
                    type="text"
                    required
                    value={formMember.nomorAnggota}
                    onChange={(e) => setFormMember({ ...formMember, nomorAnggota: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIS / NIP</label>
                  <input
                    type="text"
                    value={formMember.nisNip}
                    onChange={(e) => setFormMember({ ...formMember, nisNip: e.target.value })}
                    placeholder="NIS siswa atau NIP guru"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={formMember.nama}
                    onChange={(e) => setFormMember({ ...formMember, nama: e.target.value })}
                    placeholder="Nama lengkap civitas sekolah"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Anggota</label>
                  <select
                    value={formMember.jenisAnggota}
                    onChange={(e) => {
                      const nextJenis = e.target.value as JenisAnggota;
                      setFormMember({
                        ...formMember,
                        jenisAnggota: nextJenis,
                        masaBerlaku: getStudentExpiryByKelas(formMember.kelas, nextJenis, formMember.rombel),
                      });
                    }}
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
                    value={formMember.kelas}
                    onChange={(e) => {
                      const nextKelas = e.target.value;
                      setFormMember({
                        ...formMember,
                        kelas: nextKelas,
                        masaBerlaku:
                          formMember.jenisAnggota === 'Siswa'
                            ? getStudentExpiryByKelas(nextKelas, formMember.jenisAnggota, formMember.rombel)
                            : formMember.masaBerlaku,
                      });
                    }}
                    placeholder="Contoh: X-A, XI MIPA 1, XII MIPA 1"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NISN (Khusus Kartu OSIS Siswa)</label>
                  <input
                    type="text"
                    value={formMember.nisn}
                    onChange={(e) => setFormMember({ ...formMember, nisn: e.target.value })}
                    placeholder="Contoh: 0081234567"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Agama</label>
                  <select
                    value={formMember.agama}
                    onChange={(e) => setFormMember({ ...formMember, agama: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="Islam">Islam</option>
                    <option value="Kristen">Kristen</option>
                    <option value="Katolik">Katolik</option>
                    <option value="Hindu">Hindu</option>
                    <option value="Buddha">Buddha</option>
                    <option value="Konghucu">Konghucu</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
                  <select
                    value={formMember.jenisKelamin}
                    onChange={(e) => setFormMember({ ...formMember, jenisKelamin: e.target.value as 'L' | 'P' })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    value={formMember.tempatLahir}
                    onChange={(e) => setFormMember({ ...formMember, tempatLahir: e.target.value })}
                    placeholder="Contoh: Kudus"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={formMember.tanggalLahir}
                    onChange={(e) => setFormMember({ ...formMember, tanggalLahir: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. WhatsApp / HP</label>
                  <input
                    type="tel"
                    value={formMember.noHp}
                    onChange={(e) => setFormMember({ ...formMember, noHp: e.target.value })}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={formMember.email}
                    onChange={(e) => setFormMember({ ...formMember, email: e.target.value })}
                    placeholder="nama@sman1kudus.sch.id"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Alamat Tempat Tinggal</label>
                  <input
                    type="text"
                    value={formMember.alamat}
                    onChange={(e) => setFormMember({ ...formMember, alamat: e.target.value })}
                    placeholder="Alamat domisili di Kudus / sekitarnya"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Absen</label>
                  <input
                    type="text"
                    value={formMember.noAbsen}
                    onChange={(e) => setFormMember({ ...formMember, noAbsen: e.target.value })}
                    placeholder="Contoh: 01"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Ajaran</label>
                  <input
                    type="text"
                    value={formMember.tahunAjaran}
                    onChange={(e) => setFormMember({ ...formMember, tahunAjaran: e.target.value })}
                    placeholder="Contoh: 2025/2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Wali Kelas</label>
                  <input
                    type="text"
                    value={formMember.waliKelas}
                    onChange={(e) => setFormMember({ ...formMember, waliKelas: e.target.value })}
                    placeholder="Nama Wali Kelas"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Guru BK</label>
                  <input
                    type="text"
                    value={formMember.guruBk}
                    onChange={(e) => setFormMember({ ...formMember, guruBk: e.target.value })}
                    placeholder="Nama Guru BK"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Daftar</label>
                  <input
                    type="date"
                    value={formMember.tanggalDaftar}
                    onChange={(e) => setFormMember({ ...formMember, tanggalDaftar: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Masa Berlaku KTA{' '}
                    <span className="text-[10px] font-mono text-emerald-700">
                      ({formatMasaBerlakuDisplay(formMember.masaBerlaku, formMember.kelas, formMember.jenisAnggota, formMember.rombel)})
                    </span>
                  </label>
                  <input
                    type="date"
                    value={formMember.masaBerlaku}
                    onChange={(e) => setFormMember({ ...formMember, masaBerlaku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                  {formMember.jenisAnggota === 'Siswa' && (
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Otomatis: Kelas X (30/06/2029) • XI (30/06/2028) • XII (30/06/2027)
                    </span>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Status Keanggotaan</label>
                  <select
                    value={formMember.status}
                    onChange={(e) => setFormMember({ ...formMember, status: e.target.value as StatusAnggota })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    <option value="AKTIF">AKTIF</option>
                    <option value="NONAKTIF">NONAKTIF</option>
                    <option value="BLOKIR">BLOKIR</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    URL Pasfoto Anggota (Mendukung Link Google Drive)
                  </label>
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-16 rounded-lg bg-slate-100 border border-slate-300 overflow-hidden shrink-0 relative shadow-2xs">
                      <MemberPhoto
                        foto={formMember.foto}
                        jenisAnggota={formMember.jenisAnggota}
                        jenisKelamin={formMember.jenisKelamin}
                        alt={formMember.nama || 'Pratinjau Foto'}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="flex-1 space-y-1">
                      <input
                        type="text"
                        value={formMember.foto}
                        onChange={(e) => setFormMember({ ...formMember, foto: e.target.value })}
                        onBlur={(e) => {
                          const normalized = normalizeMemberPhotoUrl(e.target.value);
                          if (normalized !== e.target.value.trim()) {
                            setFormMember((prev) => ({ ...prev, foto: normalized }));
                          }
                        }}
                        placeholder="Tempel link Google Drive (https://drive.google.com/file/d/... atau open?id=...) atau kosongkan untuk foto dummy"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                      />
                      <p className="text-[10px] text-slate-500">
                        {hasOfficialMemberPhoto(formMember.foto)
                          ? 'Menampilkan foto resmi / Google Drive (pastikan akses file "Siapa saja yang memiliki link").'
                          : `Belum ada foto resmi — otomatis menampilkan foto dummy (${formMember.jenisAnggota} ${formMember.jenisKelamin === 'P' ? 'Putri' : 'Putra'}).`}
                      </p>
                    </div>
                  </div>
                </div>

                {!editingMember && (
                  <div className="sm:col-span-2 p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                    <label className="flex items-center gap-2.5 cursor-pointer font-bold text-slate-800 text-xs">
                      <input
                        type="checkbox"
                        checked={createAccountForMember}
                        onChange={(e) => setCreateAccountForMember(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-blue-900 font-extrabold">
                          <span>Sekaligus Buat Akun Pengguna / User Login</span>
                          <span className="px-1.5 py-0.2 bg-blue-200 text-blue-800 text-[10px] rounded uppercase">
                            Otomatis
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-normal mt-0.5">
                          Username: <strong>NIS/NIP</strong>, Password awal: <strong>NIS/NIP</strong>. Pengguna bisa langsung login ke Portal Mandiri.
                        </p>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-xs"
                >
                  Simpan Anggota
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: POPUP INFORMASI DETAIL & SIRKULASI ANGGOTA */}
      {detailMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setDetailMemberId(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-6 flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-sm sm:text-base">Informasi Lengkap & Sirkulasi Anggota</h3>
                <p className="text-[11px] text-blue-200">Perpustakaan SMA Negeri 1 Kudus</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailMemberId(null)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Tutup popup informasi anggota"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
              {/* Top Profile Summary */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="w-20 h-24 rounded-xl bg-slate-200 border-2 border-white shadow-sm overflow-hidden shrink-0">
                  <MemberPhoto
                    foto={detailMember.foto}
                    jenisAnggota={detailMember.jenisAnggota}
                    jenisKelamin={detailMember.jenisKelamin}
                    alt={detailMember.nama}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5 w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-extrabold text-base text-slate-900 leading-tight">
                      {detailMember.nama}
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        detailMember.status === 'AKTIF'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : detailMember.status === 'BLOKIR'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {detailMember.status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        detailMemberCirculation.isBebasTanggungan
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}
                    >
                      {detailMemberCirculation.isBebasTanggungan ? 'Bebas Tanggungan' : 'Ada Tanggungan Sirkulasi'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    <span className="font-mono font-bold text-blue-900">{detailMember.nomorAnggota}</span>
                    <span>•</span>
                    <span className="font-semibold text-slate-800">{detailMember.jenisAnggota}</span>
                    {detailMember.kelas && detailMember.kelas !== '-' && (
                      <>
                        <span>•</span>
                        <span>
                          Kelas <strong>{detailMember.kelas}</strong>
                          {detailMember.noAbsen ? ` (Absen ${detailMember.noAbsen})` : ''}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Quick Circulation, Request & Visit Counters */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1.5">
                    <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                      <div className="text-[10px] text-slate-500">Sedang Dipinjam</div>
                      <div className="flex items-baseline gap-1">
                        <span className="font-extrabold text-sm text-blue-700">
                          {detailMemberCirculation.activeItems.length}
                        </span>
                        {detailMemberCirculation.overdueCount > 0 && (
                          <span className="text-[10px] font-bold text-rose-600">
                            ({detailMemberCirculation.overdueCount} telat)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                      <div className="text-[10px] text-slate-500">Total Dipinjam</div>
                      <div className="font-extrabold text-sm text-slate-800">
                        {detailMemberCirculation.totalBooksBorrowed}{' '}
                        <span className="text-[10px] font-normal text-slate-500">buku</span>
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                      <div className="text-[10px] text-slate-500">Request Buku</div>
                      <div className="font-extrabold text-sm text-indigo-700">
                        {detailMemberCirculation.requests.length}
                        {detailMemberCirculation.reservations.length > 0 && (
                          <span className="text-[10px] font-normal text-slate-500">
                            {' '}+{detailMemberCirculation.reservations.length} rsv
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                      <div className="text-[10px] text-slate-500">Kunjungan</div>
                      <div className="font-extrabold text-sm text-emerald-700">
                        {detailMemberCirculation.totalVisits}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg col-span-2 sm:col-span-1">
                      <div className="text-[10px] text-slate-500">Tagihan Denda</div>
                      <div
                        className={`font-extrabold text-sm truncate ${
                          detailMemberCirculation.unpaidFinesTotal > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        Rp{detailMemberCirculation.unpaidFinesTotal.toLocaleString('id-ID')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section Filter Tabs (Horizontal Single Row): Biodata, Sirkulasi, Aktivitas, Request, Semua Informasi */}
              <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2.5">
                <button
                  type="button"
                  onClick={() => setDetailPopupTab('biodata')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    detailPopupTab === 'biodata'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Biodata
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPopupTab('sirkulasi')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    detailPopupTab === 'sirkulasi'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    Sirkulasi ({detailMemberCirculation.activeItems.length}/{detailMemberCirculation.historyItems.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPopupTab('aktivitas')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    detailPopupTab === 'aktivitas'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>
                    Aktivitas ({detailMemberCirculation.visits.length + detailMemberCirculation.totalTransactions})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPopupTab('request')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    detailPopupTab === 'request'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>
                    Request ({detailMemberCirculation.requests.length + detailMemberCirculation.reservations.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPopupTab('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    detailPopupTab === 'all'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua Informasi
                </button>
              </div>

              {/* 1. BIODATA SECTION */}
              {(detailPopupTab === 'all' || detailPopupTab === 'biodata') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Identitas & Akademik */}
                  <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5">
                      Identitas & Akademik
                    </div>
                    <dl className="space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Nomor Anggota</dt>
                        <dd className="font-mono font-bold text-slate-900 text-right">{detailMember.nomorAnggota || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">NIS / NIP</dt>
                        <dd className="font-mono font-semibold text-slate-800 text-right">{detailMember.nisNip || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">NISN</dt>
                        <dd className="font-mono font-semibold text-indigo-700 text-right">{detailMember.nisn || '-'}</dd>
                      </div>
                      {detailMember.nik && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">NIK</dt>
                          <dd className="font-mono font-semibold text-slate-800 text-right">{detailMember.nik}</dd>
                        </div>
                      )}
                      {detailMember.noKk && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">No. KK</dt>
                          <dd className="font-mono text-slate-800 text-right">{detailMember.noKk}</dd>
                        </div>
                      )}
                      {detailMember.noRegistrasiAktaLahir && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">No. Reg. Akta Lahir</dt>
                          <dd className="font-mono text-slate-800 text-right break-all">{detailMember.noRegistrasiAktaLahir}</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Kelas / Rombel</dt>
                        <dd className="font-semibold text-slate-800 text-right">
                          {detailMember.kelas || '-'}
                          {detailMember.rombelSaatIni && detailMember.rombelSaatIni !== detailMember.kelas
                            ? ` (${detailMember.rombelSaatIni})`
                            : ''}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">No. Absen</dt>
                        <dd className="font-mono text-slate-800 text-right">{detailMember.noAbsen || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Wali Kelas</dt>
                        <dd className="font-medium text-slate-800 text-right">{detailMember.waliKelas || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Guru BK</dt>
                        <dd className="font-medium text-slate-800 text-right">{detailMember.guruBk || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Tahun Ajaran</dt>
                        <dd className="font-mono text-slate-800 text-right">{detailMember.tahunAjaran || '-'}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Biodata & Kontak */}
                  <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5">
                      Biodata & Kontak
                    </div>
                    <dl className="space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Jenis Kelamin</dt>
                        <dd className="font-medium text-slate-800 text-right">
                          {detailMember.jenisKelamin === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Tempat, Tgl Lahir</dt>
                        <dd className="font-medium text-slate-800 text-right">
                          {detailMember.tempatLahir || '-'}
                          {detailMember.tanggalLahir ? `, ${detailMember.tanggalLahir}` : ''}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Agama</dt>
                        <dd className="font-medium text-slate-800 text-right">{detailMember.agama || '-'}</dd>
                      </div>
                      {detailMember.telepon && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Telepon Rumah</dt>
                          <dd className="font-mono text-slate-800 text-right">{detailMember.telepon}</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">No. HP / WA</dt>
                        <dd className="font-mono font-semibold text-slate-800 text-right">{detailMember.noHp || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">E-Mail Sekolah</dt>
                        <dd className="text-blue-700 font-medium text-right break-all">{detailMember.email || '-'}</dd>
                      </div>
                      {detailMember.emailPribadi && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">E-Mail Pribadi</dt>
                          <dd className="text-slate-700 font-medium text-right break-all">{detailMember.emailPribadi}</dd>
                        </div>
                      )}
                      {detailMember.kebutuhanKhusus && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Kebutuhan Khusus</dt>
                          <dd className="font-medium text-slate-800 text-right">{detailMember.kebutuhanKhusus}</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Tanggal Daftar</dt>
                        <dd className="font-mono text-slate-800 text-right">{detailMember.tanggalDaftar || '-'}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Masa Berlaku</dt>
                        <dd className="font-mono font-bold text-emerald-700 text-right">
                          {formatMasaBerlakuDisplay(
                            detailMember.masaBerlaku,
                            detailMember.kelas,
                            detailMember.jenisAnggota,
                            detailMember.rombel
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Alamat & Domisili */}
                  <div className="sm:col-span-2 p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      <span>Alamat, Domisili & Transportasi</span>
                    </div>
                    <div className="text-slate-800 font-medium leading-relaxed">{detailMember.alamat || '-'}</div>
                    {(detailMember.rt ||
                      detailMember.rw ||
                      detailMember.dusun ||
                      detailMember.kelurahan ||
                      detailMember.kecamatan ||
                      detailMember.kodePos ||
                      detailMember.jenisTinggal ||
                      detailMember.alatTransportasi ||
                      detailMember.jarakRumahKm !== undefined ||
                      detailMember.lintang ||
                      detailMember.bujur) && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">RT / RW</div>
                          <div className="font-medium text-slate-800">
                            {detailMember.rt || detailMember.rw
                              ? `RT ${detailMember.rt || '-'} / RW ${detailMember.rw || '-'}`
                              : '-'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Dusun</div>
                          <div className="font-medium text-slate-800">{detailMember.dusun || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Kelurahan / Desa</div>
                          <div className="font-medium text-slate-800">{detailMember.kelurahan || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Kecamatan</div>
                          <div className="font-medium text-slate-800">{detailMember.kecamatan || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Kode Pos</div>
                          <div className="font-mono text-slate-800">{detailMember.kodePos || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Jenis Tinggal</div>
                          <div className="font-medium text-slate-800">{detailMember.jenisTinggal || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Alat Transportasi</div>
                          <div className="font-medium text-slate-800">{detailMember.alatTransportasi || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Jarak ke Sekolah</div>
                          <div className="font-medium text-slate-800">
                            {detailMember.jarakRumahKm !== undefined && detailMember.jarakRumahKm !== ''
                              ? `${detailMember.jarakRumahKm} km`
                              : '-'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold uppercase">Koordinat (Lintang, Bujur)</div>
                          <div className="font-mono text-[11px] text-slate-700 break-all">
                            {detailMember.lintang && detailMember.bujur
                              ? `${detailMember.lintang}, ${detailMember.bujur}`
                              : '-'}
                          </div>
                        </div>
                      </div>
                    )}
                    {detailMember.keterangan && (
                      <div className="text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                        <span className="font-semibold text-slate-600">Keterangan:</span> {detailMember.keterangan}
                      </div>
                    )}
                  </div>

                  {/* Data Orang Tua & Wali (Kolom Y - AP) */}
                  {(detailMember.dataAyah || detailMember.dataIbu || detailMember.dataWali) && (
                    <div className="sm:col-span-2 p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        <span>Data Orang Tua & Wali</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                          { label: 'Data Ayah', data: detailMember.dataAyah },
                          { label: 'Data Ibu', data: detailMember.dataIbu },
                          ...(detailMember.dataWali?.nama ? [{ label: 'Data Wali', data: detailMember.dataWali }] : []),
                        ].map((group) => (
                          <div
                            key={group.label}
                            className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5"
                          >
                            <div className="text-[11px] font-bold text-slate-800 border-b border-slate-200/70 pb-1">
                              {group.label}
                            </div>
                            <dl className="space-y-1 text-[11px]">
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">Nama</dt>
                                <dd className="font-semibold text-slate-900 text-right">{group.data?.nama || '-'}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">Tahun Lahir</dt>
                                <dd className="font-mono text-slate-700 text-right">{group.data?.tahunLahir || '-'}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">Jenjang Pendidikan</dt>
                                <dd className="text-slate-800 text-right">{group.data?.jenjangPendidikan || '-'}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">Pekerjaan</dt>
                                <dd className="text-slate-800 text-right">{group.data?.pekerjaan || '-'}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">Penghasilan</dt>
                                <dd className="font-medium text-slate-800 text-right">{group.data?.penghasilan || '-'}</dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-slate-500">NIK</dt>
                                <dd className="font-mono text-slate-700 text-right">{group.data?.nik || '-'}</dd>
                              </div>
                            </dl>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Pendidikan Sebelumnya & Data Fisik (Kolom V, AQ-AS, BE-BN) */}
                  {(detailMember.jenisAnggota === 'Siswa' &&
                    (detailMember.sekolahAsal ||
                      detailMember.anakKe ||
                      detailMember.beratBadan ||
                      detailMember.tinggiBadan ||
                      detailMember.lingkarKepala ||
                      detailMember.jumlahSaudaraKandung !== undefined ||
                      detailMember.skhun ||
                      detailMember.noPesertaUn ||
                      detailMember.noSeriIjazah)) && (
                    <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                        <span>Riwayat Pendidikan & Data Fisik</span>
                      </div>
                      <dl className="space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Sekolah Asal</dt>
                          <dd className="font-semibold text-slate-800 text-right">{detailMember.sekolahAsal || '-'}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Rombel Saat Ini</dt>
                          <dd className="font-mono font-semibold text-slate-800 text-right">
                            {detailMember.rombelSaatIni || detailMember.kelas || '-'}
                          </dd>
                        </div>
                        {detailMember.skhun && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">SKHUN</dt>
                            <dd className="font-mono text-slate-800 text-right">{detailMember.skhun}</dd>
                          </div>
                        )}
                        {detailMember.noPesertaUn && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">No. Peserta UN</dt>
                            <dd className="font-mono text-slate-800 text-right">{detailMember.noPesertaUn}</dd>
                          </div>
                        )}
                        {detailMember.noSeriIjazah && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">No. Seri Ijazah</dt>
                            <dd className="font-mono text-slate-800 text-right">{detailMember.noSeriIjazah}</dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Anak Ke- / Jml. Saudara</dt>
                          <dd className="font-medium text-slate-800 text-right">
                            {detailMember.anakKe ? `Anak ke-${detailMember.anakKe}` : '-'}
                            {detailMember.jumlahSaudaraKandung !== undefined && detailMember.jumlahSaudaraKandung !== ''
                              ? ` • ${detailMember.jumlahSaudaraKandung} saudara kandung`
                              : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Berat / Tinggi Badan</dt>
                          <dd className="font-medium text-slate-800 text-right">
                            {detailMember.beratBadan ? `${detailMember.beratBadan} kg` : '-'} /{' '}
                            {detailMember.tinggiBadan ? `${detailMember.tinggiBadan} cm` : '-'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Lingkar Kepala</dt>
                          <dd className="font-medium text-slate-800 text-right">
                            {detailMember.lingkarKepala ? `${detailMember.lingkarKepala} cm` : '-'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}

                  {/* Bantuan Sosial & Rekening Bank (Kolom W-X, AT-BC) */}
                  {(detailMember.jenisAnggota === 'Siswa' &&
                    (detailMember.penerimaKps ||
                      detailMember.penerimaKip ||
                      detailMember.layakPip ||
                      detailMember.bank ||
                      detailMember.nomorRekeningBank)) && (
                    <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                        <span>Bantuan Pendidikan & Rekening</span>
                      </div>
                      <dl className="space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Penerima KPS</dt>
                          <dd className="font-semibold text-slate-800 text-right">
                            {detailMember.penerimaKps || '-'}
                            {detailMember.noKps ? ` (${detailMember.noKps})` : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Penerima KIP</dt>
                          <dd className="font-semibold text-slate-800 text-right">
                            {detailMember.penerimaKip || '-'}
                            {detailMember.nomorKip ? ` (${detailMember.nomorKip})` : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Terdaftar di KIP</dt>
                          <dd className="font-medium text-slate-800 text-right">{detailMember.namaDiKip || '-'}</dd>
                        </div>
                        {detailMember.nomorKks && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Nomor KKS</dt>
                            <dd className="font-mono text-slate-800 text-right">{detailMember.nomorKks}</dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Layak PIP</dt>
                          <dd className="font-semibold text-slate-800 text-right">{detailMember.layakPip || '-'}</dd>
                        </div>
                        {detailMember.alasanLayakPip && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Alasan Layak PIP</dt>
                            <dd className="font-medium text-slate-800 text-right">{detailMember.alasanLayakPip}</dd>
                          </div>
                        )}
                        {detailMember.bank && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Bank</dt>
                            <dd className="font-semibold text-slate-800 text-right">{detailMember.bank}</dd>
                          </div>
                        )}
                        {detailMember.nomorRekeningBank && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">No. Rekening</dt>
                            <dd className="font-mono text-slate-800 text-right">{detailMember.nomorRekeningBank}</dd>
                          </div>
                        )}
                        {detailMember.rekeningAtasNama && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Atas Nama</dt>
                            <dd className="font-medium text-slate-800 text-right">{detailMember.rekeningAtasNama}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  )}
                </div>
              )}

              {/* 2. SIRKULASI SECTION */}
              {(detailPopupTab === 'all' || detailPopupTab === 'sirkulasi') && (
                <div className="space-y-4">
                  {/* Status Bebas Tanggungan Banner */}
                  <div
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      detailMemberCirculation.isBebasTanggungan
                        ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {detailMemberCirculation.isBebasTanggungan ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <div className="text-[11px] leading-snug">
                        {detailMemberCirculation.isBebasTanggungan ? (
                          <span>
                            <strong>Status Sirkulasi Aman:</strong> Anggota tidak memiliki buku yang belum dikembalikan dan bebas dari tagihan denda.
                          </span>
                        ) : (
                          <span>
                            <strong>Perhatian Sirkulasi:</strong> Anggota memiliki{' '}
                            <strong>{detailMemberCirculation.activeItems.length} buku sedang dipinjam</strong>
                            {detailMemberCirculation.overdueCount > 0
                              ? ` (${detailMemberCirculation.overdueCount} terlambat)`
                              : ''}
                            {detailMemberCirculation.unpaidFinesTotal > 0
                              ? ` serta sisa denda Rp${detailMemberCirculation.unpaidFinesTotal.toLocaleString('id-ID')}`
                              : ''}
                            .
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Buku Sedang Dipinjam */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="font-extrabold text-[11px] uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                        <span>Buku Sedang Dipinjam ({detailMemberCirculation.activeItems.length})</span>
                      </div>
                      <span className="text-[10px] text-slate-500">
                        Total {detailMemberCirculation.totalTransactions} transaksi peminjaman
                      </span>
                    </div>

                    {detailMemberCirculation.activeItems.length === 0 ? (
                      <div className="px-4 py-4 text-center text-slate-400 text-[11px]">
                        Tidak ada buku yang sedang dipinjam saat ini.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {detailMemberCirculation.activeItems.map((item) => (
                          <div
                            key={item.key}
                            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-xs">{item.judul}</div>
                              <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 font-mono">
                                <span>Barcode: {item.barcode}</span>
                                <span>•</span>
                                <span>No: {item.nomorPeminjaman}</span>
                                {item.jumlahPerpanjangan > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-indigo-700 font-sans font-semibold">
                                      Diperpanjang {item.jumlahPerpanjangan}x
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right text-[10px] text-slate-600 font-mono">
                                <div>Pinjam: {item.tanggalPinjam}</div>
                                <div
                                  className={
                                    item.status === 'TERLAMBAT'
                                      ? 'text-rose-600 font-bold'
                                      : 'text-slate-700 font-semibold'
                                  }
                                >
                                  Tempo: {item.tanggalJatuhTempo}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                  item.status === 'TERLAMBAT'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                }`}
                              >
                                {item.status === 'TERLAMBAT'
                                  ? `TELAT ${item.overdueDays} HARI`
                                  : 'DIPINJAM'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Riwayat Pengembalian */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="font-extrabold text-[11px] uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Riwayat Pengembalian ({detailMemberCirculation.historyItems.length})</span>
                      </div>
                    </div>

                    {detailMemberCirculation.historyItems.length === 0 ? (
                      <div className="px-4 py-4 text-center text-slate-400 text-[11px]">
                        Belum ada riwayat pengembalian buku.
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-52 overflow-y-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3 font-bold">Judul Buku & Barcode</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Tgl Pinjam</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Tgl Kembali</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Kondisi</th>
                              <th className="py-2 px-3 font-bold text-right whitespace-nowrap">Denda</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detailMemberCirculation.historyItems.slice(0, 15).map((item) => (
                              <tr key={item.key} className="hover:bg-slate-50/70">
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-slate-800">{item.judul}</div>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    {item.barcode} • {item.nomorReferensi}
                                  </div>
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                                  {item.tanggalPinjam}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                  <div>{item.tanggalKembali}</div>
                                  {item.keterlambatanHari > 0 && (
                                    <div className="text-[10px] text-rose-600 font-sans font-semibold">
                                      Telat {item.keterlambatanHari} hr
                                    </div>
                                  )}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      item.kondisiBuku === 'BAIK'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                  >
                                    {item.kondisiBuku}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                                  {item.totalDenda > 0 ? (
                                    <span
                                      className={
                                        item.statusDenda === 'LUNAS'
                                          ? 'text-emerald-700 font-bold'
                                          : 'text-rose-600 font-bold'
                                      }
                                    >
                                      Rp{item.totalDenda.toLocaleString('id-ID')}{' '}
                                      <span className="text-[9px] font-sans">({item.statusDenda})</span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Catatan Denda (tampil jika ada riwayat denda) */}
                  {detailMemberCirculation.fines.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <div className="font-extrabold text-[11px] uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-rose-600" />
                          <span>Catatan Denda ({detailMemberCirculation.fines.length})</span>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {detailMemberCirculation.fines.map((d) => (
                          <div
                            key={d.id}
                            className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <div className="font-semibold text-slate-800">
                                {d.jenisDenda}{' '}
                                <span className="font-mono text-[10px] text-slate-500">({d.nomorDenda})</span>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Tanggal: {d.tanggalDenda}
                                {d.jumlahHari > 0 ? ` • ${d.jumlahHari} hari` : ''}
                                {d.keterangan ? ` • ${d.keterangan}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="text-right font-mono">
                                <div className="font-bold text-slate-800">
                                  Rp{Number(d.besarDenda || 0).toLocaleString('id-ID')}
                                </div>
                                {d.sisaDenda > 0 && (
                                  <div className="text-[10px] text-rose-600 font-bold">
                                    Sisa: Rp{Number(d.sisaDenda).toLocaleString('id-ID')}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  d.status === 'LUNAS'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                {d.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. AKTIVITAS DI PERPUSTAKAAN SECTION */}
              {(detailPopupTab === 'all' || detailPopupTab === 'aktivitas') && (
                <div className="space-y-4">
                  {/* Ringkasan Jumlah Kedatangan & Jumlah Peminjaman Buku */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Total Kedatangan ke Perpustakaan</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-2xl font-extrabold text-emerald-900">
                            {detailMemberCirculation.visits.length}
                          </span>
                          <span className="text-xs font-semibold text-emerald-700">kali kunjungan</span>
                        </div>
                        <div className="text-[10px] text-emerald-700/80 mt-0.5">
                          {detailMemberCirculation.lastVisitDate
                            ? `Terakhir datang: ${detailMemberCirculation.lastVisitDate}`
                            : 'Belum ada riwayat kedatangan'}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Total Peminjaman Buku</span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-2xl font-extrabold text-blue-900">
                            {detailMemberCirculation.totalTransactions}
                          </span>
                          <span className="text-xs font-semibold text-blue-700">kali peminjaman</span>
                        </div>
                        <div className="text-[10px] text-blue-700/80 mt-0.5">
                          {detailMemberCirculation.totalBooksBorrowed} eksemplar dipinjam •{' '}
                          {detailMemberCirculation.activeItems.length} sedang dipinjam
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Kedatangannya Ngapain Saja & Riwayat Kunjungan */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-[11px] uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          Aktivitas Kedatangan & Keperluan ({detailMemberCirculation.visits.length}x datang)
                        </span>
                      </div>
                      {detailMemberCirculation.lastVisitDate && (
                        <span className="text-[10px] text-slate-500 font-mono">
                          Terakhir: <strong className="text-slate-700">{detailMemberCirculation.lastVisitDate}</strong>
                        </span>
                      )}
                    </div>

                    {detailMemberCirculation.visitPurposes.length > 0 && (
                      <div className="px-4 py-2.5 bg-emerald-50/40 border-b border-slate-100 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-600 mr-1">
                          Kegiatan saat datang:
                        </span>
                        {detailMemberCirculation.visitPurposes.map((vp) => (
                          <span
                            key={vp.keperluan}
                            className="px-2 py-0.5 bg-white border border-emerald-200 text-emerald-800 rounded text-[10px] font-semibold"
                          >
                            {vp.keperluan} ({vp.count}x)
                          </span>
                        ))}
                      </div>
                    )}

                    {detailMemberCirculation.visits.length === 0 ? (
                      <div className="px-4 py-4 text-center text-slate-400 text-[11px]">
                        Belum ada catatan kedatangan ke perpustakaan untuk anggota ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-48 overflow-y-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Tanggal</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Jam Masuk</th>
                              <th className="py-2 px-3 font-bold">Kegiatan / Keperluan di Perpus</th>
                              <th className="py-2 px-3 font-bold text-right whitespace-nowrap">No. Kunjungan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detailMemberCirculation.visits.slice(0, 20).map((v) => (
                              <tr key={v.id} className="hover:bg-slate-50/70">
                                <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {v.tanggal}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                                  {v.waktuMasuk || '-'}
                                </td>
                                <td className="py-2 px-3 text-slate-800 font-medium">
                                  {v.keperluan || 'Kunjungan Perpustakaan'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-[10px] text-slate-400 whitespace-nowrap">
                                  {v.nomorKunjungan || '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Riwayat Buku yang Dipinjam */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-[11px] uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          Riwayat Buku yang Dipinjam ({detailMemberCirculation.allBorrowedBooks.length} buku)
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500">
                        Total {detailMemberCirculation.totalTransactions}x transaksi peminjaman
                      </span>
                    </div>

                    {detailMemberCirculation.allBorrowedBooks.length === 0 ? (
                      <div className="px-4 py-4 text-center text-slate-400 text-[11px]">
                        Anggota ini belum pernah meminjam buku di perpustakaan.
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="py-2 px-3 font-bold">Judul Buku & Barcode</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Tgl Pinjam</th>
                              <th className="py-2 px-3 font-bold whitespace-nowrap">Tgl Kembali / Tempo</th>
                              <th className="py-2 px-3 font-bold text-right whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detailMemberCirculation.allBorrowedBooks.map((item) => {
                              const statusBadge =
                                item.status === 'TERLAMBAT'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : item.status === 'DIPINJAM'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : item.status === 'HILANG'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                              const statusLabel =
                                item.status === 'TERLAMBAT'
                                  ? `TELAT ${item.overdueDays} HR`
                                  : item.status === 'DIPINJAM'
                                  ? 'SEDANG DIPINJAM'
                                  : item.status === 'HILANG'
                                  ? 'HILANG'
                                  : 'SUDAH KEMBALI';
                              return (
                                <tr key={item.key} className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3">
                                    <div className="font-semibold text-slate-800">{item.judul}</div>
                                    <div className="text-[10px] font-mono text-slate-400">
                                      {item.barcode} • {item.nomorReferensi}
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                                    {item.tanggalPinjam}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                    <div>{item.tanggalKembaliAtauTempo}</div>
                                    {item.status === 'KEMBALI' && item.overdueDays > 0 && (
                                      <div className="text-[10px] text-rose-600 font-sans font-semibold">
                                        Telat {item.overdueDays} hr
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge}`}>
                                      {statusLabel}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Ulasan Buku oleh Anggota (tampil jika ada) */}
                  {detailMemberCirculation.reviews.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <div className="font-extrabold text-[11px] uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          <span>Ulasan Buku yang Ditulis ({detailMemberCirculation.reviews.length})</span>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {detailMemberCirculation.reviews.map((rev) => (
                          <div key={rev.id} className="px-4 py-2.5 space-y-1 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">{rev.judulBuku}</span>
                              <span className="font-mono text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                ★ {rev.rating}/5 • {rev.tanggal}
                              </span>
                            </div>
                            <p className="text-slate-600 italic">"{rev.komentar}"</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. REQUEST & RESERVASI BUKU SECTION */}
              {(detailPopupTab === 'all' || detailPopupTab === 'request') && (
                <div className="space-y-4">
                  {/* Daftar Buku yang Di-Request */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="font-extrabold text-[11px] uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                        <BookmarkPlus className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Buku yang Di-Request / Diusulkan ({detailMemberCirculation.requests.length})</span>
                      </div>
                    </div>

                    {detailMemberCirculation.requests.length === 0 ? (
                      <div className="px-4 py-4 text-center text-slate-400 text-[11px]">
                        Anggota ini belum pernah mengajukan request pengadaan buku.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {detailMemberCirculation.requests.map((req) => {
                          const reqBadge =
                            req.status === 'TERSEDIA'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : req.status === 'DISETUJUI' || req.status === 'DALAM_PENGADAAN'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : req.status === 'DITOLAK'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200';
                          return (
                            <div
                              key={req.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-slate-50/70"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-bold text-slate-900 text-xs">{req.judulBuku}</div>
                                <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="font-mono">{req.nomorRequest}</span>
                                  {req.pengarang && (
                                    <>
                                      <span>•</span>
                                      <span>Pengarang: {req.pengarang}</span>
                                    </>
                                  )}
                                  {req.penerbit && (
                                    <>
                                      <span>•</span>
                                      <span>Penerbit: {req.penerbit}</span>
                                    </>
                                  )}
                                  {req.kategoriUsulan && (
                                    <>
                                      <span>•</span>
                                      <span className="text-indigo-700 font-semibold">{req.kategoriUsulan}</span>
                                    </>
                                  )}
                                </div>
                                {req.alasanUsulan && (
                                  <div className="text-[11px] text-slate-600 italic pt-0.5">
                                    "{req.alasanUsulan}"
                                  </div>
                                )}
                                {req.catatanPetugas && (
                                  <div className="text-[10px] text-blue-700 bg-blue-50/70 px-2 py-1 rounded border border-blue-100 mt-1">
                                    <strong>Catatan Petugas:</strong> {req.catatanPetugas}
                                  </div>
                                )}
                              </div>
                              <div className="flex sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${reqBadge}`}>
                                  {req.status.replace(/_/g, ' ')}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  {req.tanggal || (req.createdAt ? req.createdAt.split('T')[0] : '-')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Reservasi / Antrean Buku (tampil jika ada) */}
                  {detailMemberCirculation.reservations.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <div className="font-extrabold text-[11px] uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-blue-600" />
                          <span>Reservasi & Antrean Buku ({detailMemberCirculation.reservations.length})</span>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {detailMemberCirculation.reservations.map((rsv) => (
                          <div
                            key={rsv.id}
                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-xs">{rsv.judulBuku}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {rsv.nomorReservasi} • Tgl: {rsv.tanggalReservasi} • Antrean #{rsv.urutanAntrean || 1}
                                {rsv.batasAmbil ? ` • Batas Ambil: ${rsv.batasAmbil}` : ''}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold border bg-indigo-50 text-indigo-700 border-indigo-200 whitespace-nowrap">
                              {rsv.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer with Edit & KTA actions */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDetailMemberId(null)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              >
                Tutup
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = detailMember.id;
                    setDetailMemberId(null);
                    onNavigateToPrintCard(id);
                  }}
                  className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Cetak KTA</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const memberToEdit = detailMember;
                    setDetailMemberId(null);
                    handleOpenEdit(memberToEdit);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                  <span>Edit Data Anggota</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Anggota Modal */}
      {isImportModalOpen && (
        <ImportAnggotaModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* Bulk Photo By Name Modal */}
      {isBulkPhotoModalOpen && (
        <BulkPhotoByNameModal
          isOpen={isBulkPhotoModalOpen}
          onClose={() => setIsBulkPhotoModalOpen(false)}
          anggotaList={anggota}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 6000);
          }}
        />
      )}

      {/* CONFIRM DELETE SINGLE MEMBER MODAL */}
      <ConfirmModal
        isOpen={Boolean(memberToDelete)}
        title="Konfirmasi Hapus Anggota"
        isDanger={true}
        confirmText="Ya, Hapus Anggota"
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDelete}
        message={
          memberToDelete ? (
            <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Nama Lengkap:</span>{' '}
                  <strong className="text-slate-900">{memberToDelete.nama}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Nomor Anggota:</span>{' '}
                  <span className="font-mono font-semibold">{memberToDelete.nomorAnggota}</span>
                </div>
                <div>
                  <span className="text-slate-500">NIS / NIP:</span>{' '}
                  <span className="font-mono">{memberToDelete.nisNip || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Kategori:</span>{' '}
                  <span className="font-bold text-blue-900">{memberToDelete.jenisAnggota}</span>
                </div>
              </div>
              <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
                ⚠️ Catatan: Anggota dengan peminjaman aktif tidak dapat dihapus sebelum semua buku dikembalikan.
              </div>
            </div>
          ) : ''
        }
      />

      {/* CONFIRM BULK DELETE MEMBERS MODAL */}
      <ConfirmModal
        isOpen={isBulkDeleteModalOpen}
        title="Hapus Massal Anggota"
        isDanger={true}
        confirmText={`Hapus ${selectedMemberIds.length} Anggota`}
        onClose={() => setIsBulkDeleteModalOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        message={
          <div className="space-y-2 text-left bg-slate-50 p-3 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-700">
              Apakah Anda yakin ingin menghapus <strong>{selectedMemberIds.length}</strong> anggota terpilih?
            </p>
            <div className="text-amber-700 bg-amber-50 p-1.5 rounded text-[10px] border border-amber-200">
              ℹ️ Catatan: Anggota yang masih memiliki peminjaman buku aktif akan otomatis dilewati demi keamanan arsip sirkulasi.
            </div>
          </div>
        }
      />

      {/* INTERACTIVE ACADEMIC YEAR PROMOTION & GRADUATION MODAL */}
      {isPromoteModalOpen && (
        <MassPromotionModal
          isOpen={isPromoteModalOpen}
          onClose={() => setIsPromoteModalOpen(false)}
          anggota={anggota}
          peminjaman={peminjaman}
          denda={denda}
          onSuccess={handleMassPromotionSuccess}
        />
      )}

      {/* BULK UPDATE BIODATA MODAL (Alamat, NISN, Tempat Lahir, Tgl Lahir, HP, Email) */}
      {isBulkBiodataModalOpen && (
        <BulkUpdateBiodataAnggotaModal
          isOpen={isBulkBiodataModalOpen}
          onClose={() => setIsBulkBiodataModalOpen(false)}
          allMembers={anggota}
          initialSelectedMemberIds={selectedMemberIds}
          onSuccess={(msg) => {
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 5000);
          }}
        />
      )}

      {/* TEMPLATE PREVIEW & DIRECT COPY MODAL */}
      {isTemplatePreviewOpen && (
        <TemplatePreviewModal
          isOpen={isTemplatePreviewOpen}
          onClose={() => setIsTemplatePreviewOpen(false)}
        />
      )}
    </div>
  );
};
