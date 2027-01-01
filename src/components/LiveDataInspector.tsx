import React, { useEffect, useMemo, useState } from 'react';
import {
  Database,
  RefreshCw,
  Search,
  FileSpreadsheet,
  Download,
  Pencil,
  Trash2,
  X,
  Check,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Code2,
  ListChecks,
  Wifi,
  WifiOff,
  Save,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { exportToCSV, exportToExcel } from '../utils/exportImport';
import { HorizontalSubmenuBar } from './HorizontalSubmenuBar';

export type InspectorTableKey =
  | 'PENGATURAN_INFO'
  | 'BUKU'
  | 'EKSEMPLAR'
  | 'ANGGOTA'
  | 'USERS'
  | 'PEMINJAMAN'
  | 'PENGEMBALIAN'
  | 'DENDA'
  | 'KUNJUNGAN'
  | 'REQUEST_BUKU'
  | 'RESERVASI_BUKU'
  | 'FEEDBACK_LAYANAN'
  | 'ULASAN_BUKU'
  | 'CHAT_PESAN'
  | 'KARYA_SISWA_GURU'
  | 'CUSTOM_EBOOK'
  | 'PENGARANG'
  | 'PENERBIT'
  | 'KATEGORI'
  | 'SUBJEK'
  | 'RAK'
  | 'KELAS'
  | 'LOGS';

interface TableRowEntry {
  id: string;
  label: string;
  cells: string[];
  raw: Record<string, any>;
  searchBlob: string;
}

interface LiveDataInspectorProps {
  state: DatabaseState;
  onNotice: (notice: { type: 'success' | 'error'; message: string }) => void;
}

const TABLE_TO_COLLECTION: Record<InspectorTableKey, string> = {
  PENGATURAN_INFO: 'settings',
  BUKU: 'buku',
  EKSEMPLAR: 'eksemplar',
  ANGGOTA: 'anggota',
  USERS: 'users',
  PEMINJAMAN: 'peminjaman',
  PENGEMBALIAN: 'pengembalian',
  DENDA: 'denda',
  KUNJUNGAN: 'kunjungan',
  REQUEST_BUKU: 'requestBuku',
  RESERVASI_BUKU: 'reservasiBuku',
  FEEDBACK_LAYANAN: 'feedbackLayanan',
  ULASAN_BUKU: 'ulasanBuku',
  CHAT_PESAN: 'chatPesan',
  KARYA_SISWA_GURU: 'karyaSiswaGuru',
  CUSTOM_EBOOK: 'ruangBacaCustomBooks',
  PENGARANG: 'pengarang',
  PENERBIT: 'penerbit',
  KATEGORI: 'kategori',
  SUBJEK: 'subjek',
  RAK: 'rak',
  KELAS: 'kelas',
  LOGS: 'logs',
};

const READONLY_FIELDS = new Set(['id', 'createdAt', 'updatedAt']);

function formatCellValue(value: any, maxLen = 96): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (Array.isArray(value)) {
    const text = value
      .map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item)))
      .join('; ');
    return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text || '-';
  }
  if (typeof value === 'object') {
    const text = JSON.stringify(value);
    return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
  }
  const str = String(value);
  return str.length > maxLen ? `${str.slice(0, maxLen)}…` : str;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Belum tersinkron';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const LiveDataInspector: React.FC<LiveDataInspectorProps> = ({ state, onNotice }) => {
  const {
    buku = [],
    eksemplar = [],
    anggota = [],
    peminjaman = [],
    pengembalian = [],
    kunjungan = [],
    requestBuku = [],
    reservasiBuku = [],
    feedbackLayanan = [],
    ulasanBuku = [],
    chatPesan = [],
    denda = [],
    users = [],
    pengarang = [],
    penerbit = [],
    kategori = [],
    subjek = [],
    rak = [],
    kelas = [],
    logs = [],
    settings,
  } = state;

  const karyaList = useMemo(
    () => (Array.isArray(settings?.karyaSiswaGuru) ? settings.karyaSiswaGuru : []),
    [settings?.karyaSiswaGuru]
  );
  const customEbooks = useMemo(
    () => (Array.isArray(settings?.ruangBacaCustomBooks) ? settings.ruangBacaCustomBooks : []),
    [settings?.ruangBacaCustomBooks]
  );

  const [selectedTable, setSelectedTable] = useState<InspectorTableKey>('BUKU');
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Selection state (keyed by record ID)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Edit modal state
  const [editingRow, setEditingRow] = useState<TableRowEntry | null>(null);
  const [editMode, setEditMode] = useState<'form' | 'json'>('form');
  const [editDraft, setEditDraft] = useState<Record<string, any>>({});
  const [editJsonText, setEditJsonText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete modal state
  const [deleteTargetIds, setDeleteTargetIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDeleteActiveTable = selectedTable !== 'PENGATURAN_INFO';

  // Reset pagination & selections whenever switching table or search changes
  useEffect(() => {
    setSelectedIds(new Set());
    setCurrentPage(1);
  }, [selectedTable]);

  useEffect(() => {
    setCurrentPage(1);
  }, [tableSearch, pageSize]);

  // Lookup maps for rich relational display
  const maps = useMemo(() => {
    const pengarangMap = new Map<string, string>();
    pengarang.forEach((p) => pengarangMap.set(p.id, p.nama));
    const penerbitMap = new Map<string, string>();
    penerbit.forEach((p) => penerbitMap.set(p.id, p.nama));
    const kategoriMap = new Map<string, string>();
    kategori.forEach((k) => kategoriMap.set(k.id, k.nama));
    const bukuTitleMap = new Map<string, string>();
    buku.forEach((b) => bukuTitleMap.set(b.id, b.judul));
    const rakMap = new Map<string, string>();
    rak.forEach((r) => rakMap.set(r.id, r.namaRak || r.kodeRak || r.id));

    const eksTotalByBook = new Map<string, number>();
    const eksAvailByBook = new Map<string, number>();
    const eksByRak = new Map<string, number>();
    eksemplar.forEach((e) => {
      eksTotalByBook.set(e.bukuId, (eksTotalByBook.get(e.bukuId) || 0) + 1);
      if (e.status === 'TERSEDIA') {
        eksAvailByBook.set(e.bukuId, (eksAvailByBook.get(e.bukuId) || 0) + 1);
      }
      if (e.rakId) {
        eksByRak.set(e.rakId, (eksByRak.get(e.rakId) || 0) + 1);
      }
    });

    const bookCountByAuthor = new Map<string, number>();
    const bookCountByPublisher = new Map<string, number>();
    const bookCountByCategory = new Map<string, number>();
    buku.forEach((b) => {
      if (b.pengarangId) bookCountByAuthor.set(b.pengarangId, (bookCountByAuthor.get(b.pengarangId) || 0) + 1);
      if (b.penerbitId) bookCountByPublisher.set(b.penerbitId, (bookCountByPublisher.get(b.penerbitId) || 0) + 1);
      if (b.kategoriId) bookCountByCategory.set(b.kategoriId, (bookCountByCategory.get(b.kategoriId) || 0) + 1);
    });

    const memberCountByClass = new Map<string, number>();
    anggota.forEach((a) => {
      if (a.kelas) {
        const key = a.kelas.trim().toLowerCase();
        memberCountByClass.set(key, (memberCountByClass.get(key) || 0) + 1);
      }
    });

    const anggotaById = new Map<string, { nama: string; kelas?: string }>();
    anggota.forEach((a) => anggotaById.set(a.id, { nama: a.nama, kelas: a.kelas }));

    return {
      pengarangMap,
      penerbitMap,
      kategoriMap,
      bukuTitleMap,
      rakMap,
      eksTotalByBook,
      eksAvailByBook,
      eksByRak,
      bookCountByAuthor,
      bookCountByPublisher,
      bookCountByCategory,
      memberCountByClass,
      anggotaById,
    };
  }, [buku, eksemplar, anggota, pengarang, penerbit, kategori, rak]);

  const tableTabs: { key: InspectorTableKey; label: string; count: number }[] = useMemo(
    () => [
      { key: 'BUKU', label: 'BUKU', count: buku.length },
      { key: 'EKSEMPLAR', label: 'EKSEMPLAR', count: eksemplar.length },
      { key: 'ANGGOTA', label: 'ANGGOTA', count: anggota.length },
      { key: 'USERS', label: 'USERS', count: users.length },
      { key: 'PEMINJAMAN', label: 'PEMINJAMAN', count: peminjaman.length },
      { key: 'PENGEMBALIAN', label: 'PENGEMBALIAN', count: pengembalian.length },
      { key: 'DENDA', label: 'DENDA', count: denda.length },
      { key: 'KUNJUNGAN', label: 'KUNJUNGAN', count: kunjungan.length },
      { key: 'REQUEST_BUKU', label: 'REQUEST BUKU', count: requestBuku.length },
      { key: 'RESERVASI_BUKU', label: 'RESERVASI OPAC', count: reservasiBuku.length },
      { key: 'FEEDBACK_LAYANAN', label: 'KRITIK & SARAN', count: feedbackLayanan.length },
      { key: 'ULASAN_BUKU', label: 'ULASAN BUKU', count: ulasanBuku.length },
      { key: 'CHAT_PESAN', label: 'CHAT PESAN', count: chatPesan.length },
      { key: 'KARYA_SISWA_GURU', label: 'KARYA SISWA & GURU', count: karyaList.length },
      { key: 'CUSTOM_EBOOK', label: 'E-BOOK KUSTOM', count: customEbooks.length },
      { key: 'PENGARANG', label: 'PENGARANG', count: pengarang.length },
      { key: 'PENERBIT', label: 'PENERBIT', count: penerbit.length },
      { key: 'KATEGORI', label: 'KATEGORI', count: kategori.length },
      { key: 'SUBJEK', label: 'SUBJEK', count: subjek.length },
      { key: 'RAK', label: 'RAK', count: rak.length },
      { key: 'KELAS', label: 'KELAS', count: kelas.length },
      { key: 'PENGATURAN_INFO', label: 'PENGATURAN & INFO', count: Object.keys(settings || {}).length },
      { key: 'LOGS', label: 'LOG AKTIVITAS', count: logs.length },
    ],
    [
      buku.length,
      eksemplar.length,
      anggota.length,
      users.length,
      peminjaman.length,
      pengembalian.length,
      denda.length,
      kunjungan.length,
      requestBuku.length,
      reservasiBuku.length,
      feedbackLayanan.length,
      ulasanBuku.length,
      chatPesan.length,
      karyaList.length,
      customEbooks.length,
      pengarang.length,
      penerbit.length,
      kategori.length,
      subjek.length,
      rak.length,
      kelas.length,
      settings,
      logs.length,
    ]
  );

  const grandTotalRecords = useMemo(
    () => tableTabs.reduce((acc, t) => acc + t.count, 0),
    [tableTabs]
  );

  // Build full rich rows for active table
  const tableMeta = useMemo((): { headers: string[]; entries: TableRowEntry[]; totalCount: number } => {
    const mk = (id: string, label: string, cells: string[], raw: Record<string, any>, extraSearch = ''): TableRowEntry => ({
      id,
      label,
      cells,
      raw,
      searchBlob: `${id} ${label} ${cells.join(' ')} ${extraSearch}`.toLowerCase(),
    });

    switch (selectedTable) {
      case 'BUKU': {
        const headers = ['ID Buku', 'Judul Buku', 'Pengarang', 'Penerbit', 'Kategori', 'ISBN', 'DDC', 'Tahun', 'Harga', 'Stok', 'Sumber', 'Kunci', 'Update'];
        const entries = buku.map((b) => {
          const authName = maps.pengarangMap.get(b.pengarangId) || '-';
          const pubName = maps.penerbitMap.get(b.penerbitId) || '-';
          const catName = maps.kategoriMap.get(b.kategoriId) || '-';
          const total = maps.eksTotalByBook.get(b.id) || 0;
          const avail = maps.eksAvailByBook.get(b.id) || 0;
          return mk(
            b.id,
            b.judul,
            [
              b.id,
              b.judul,
              authName,
              pubName,
              catName,
              b.isbn || '-',
              b.klasifikasiDdc || '-',
              String(b.tahunTerbit || '-'),
              `Rp${(Number(b.harga) || 0).toLocaleString('id-ID')}`,
              `${avail}/${total} Eks`,
              b.sumber || '-',
              b.infoLocked ? 'Terkunci' : 'Terbuka',
              b.updatedAt ? b.updatedAt.split('T')[0] : '-',
            ],
            b as any,
            `${b.subjudul || ''} ${b.keterangan || ''}`
          );
        });
        return { headers, entries, totalCount: buku.length };
      }
      case 'EKSEMPLAR': {
        const headers = ['ID', 'Barcode', 'No. Induk', 'Judul Buku', 'Rak', 'Thn Pengadaan', 'Sumber', 'Harga', 'Kondisi', 'Status'];
        const entries = eksemplar.map((e) =>
          mk(
            e.id,
            `${e.barcode} (${maps.bukuTitleMap.get(e.bukuId) || '-'})`,
            [
              e.id,
              e.barcode || '-',
              e.nomorInduk || '-',
              maps.bukuTitleMap.get(e.bukuId) || '-',
              maps.rakMap.get(e.rakId) || e.rakId || '-',
              String(e.tahunPengadaan || '-'),
              e.sumberPengadaan || '-',
              `Rp${(Number(e.harga) || 0).toLocaleString('id-ID')}`,
              e.kondisi || '-',
              e.status || '-',
            ],
            e as any
          )
        );
        return { headers, entries, totalCount: eksemplar.length };
      }
      case 'ANGGOTA': {
        const headers = ['ID', 'No. Anggota', 'NIS / NIP', 'NISN', 'Nama Lengkap', 'Jenis', 'Kelas / Unit', 'No. HP', 'Email', 'Berlaku', 'Status'];
        const entries = anggota.map((a) =>
          mk(
            a.id,
            `${a.nama} (${a.nomorAnggota})`,
            [
              a.id,
              a.nomorAnggota || '-',
              a.nisNip || '-',
              a.nisn || '-',
              a.nama,
              a.jenisAnggota || '-',
              a.kelas || '-',
              a.noHp || '-',
              a.email || '-',
              a.masaBerlaku || '-',
              a.status || '-',
            ],
            a as any,
            a.alamat || ''
          )
        );
        return { headers, entries, totalCount: anggota.length };
      }
      case 'USERS': {
        const headers = ['ID', 'Username', 'Password', 'Nama Pengguna', 'Role', 'NIS / NIP', 'Email', 'Kelas / Unit', 'Status'];
        const entries = users.map((u) =>
          mk(
            u.id,
            `${u.nama} (@${u.username})`,
            [
              u.id,
              u.username,
              u.password ? '••••••' : '-',
              u.nama,
              u.role,
              u.nisNip || '-',
              u.email || '-',
              u.kelas || '-',
              u.status || '-',
            ],
            u as any,
            u.nisn || ''
          )
        );
        return { headers, entries, totalCount: users.length };
      }
      case 'PEMINJAMAN': {
        const headers = ['No. Pinjam', 'Peminjam', 'No. Anggota', 'Kelas', 'Tgl Pinjam', 'Jatuh Tempo', 'Jml', 'Daftar Buku', 'Status'];
        const entries = peminjaman.map((p) =>
          mk(
            p.id,
            `${p.nomorPeminjaman} — ${p.namaAnggota}`,
            [
              p.nomorPeminjaman,
              p.namaAnggota,
              p.nomorAnggota || '-',
              p.kelas || '-',
              p.tanggalPinjam || '-',
              p.tanggalJatuhTempo || '-',
              String(p.jumlahBuku || (p.items || []).length),
              (p.items || []).map((i) => `${i.judul} (${i.barcode})`).join('; ') || '-',
              p.status || '-',
            ],
            p as any
          )
        );
        return { headers, entries, totalCount: peminjaman.length };
      }
      case 'PENGEMBALIAN': {
        const headers = ['No. Kembali', 'Peminjam', 'Judul Buku', 'Barcode', 'Tgl Kembali', 'Kondisi', 'Terlambat', 'Denda'];
        const entries = pengembalian.map((r) =>
          mk(
            r.id,
            `${r.nomorPengembalian} — ${r.namaAnggota}`,
            [
              r.nomorPengembalian,
              r.namaAnggota,
              r.judulBuku,
              r.barcode,
              r.tanggalKembali,
              r.kondisiBuku || '-',
              `${r.keterlambatanHari ?? (r as any).hariTerlambat ?? 0} hari`,
              `Rp${(Number(r.totalDenda) || 0).toLocaleString('id-ID')}`,
            ],
            r as any
          )
        );
        return { headers, entries, totalCount: pengembalian.length };
      }
      case 'DENDA': {
        const headers = ['No. Denda', 'Tanggal', 'Peminjam', 'Jenis Denda', 'Total', 'Dibayar', 'Sisa', 'Status', 'Keterangan'];
        const entries = denda.map((d) =>
          mk(
            d.id,
            `${d.nomorDenda} — ${d.namaAnggota}`,
            [
              d.nomorDenda,
              d.tanggalDenda || '-',
              d.namaAnggota,
              d.jenisDenda,
              `Rp${(Number(d.besarDenda) || 0).toLocaleString('id-ID')}`,
              `Rp${(Number(d.dendaDibayar) || 0).toLocaleString('id-ID')}`,
              `Rp${(Number(d.sisaDenda) || 0).toLocaleString('id-ID')}`,
              d.status,
              formatCellValue(d.keterangan, 60),
            ],
            d as any
          )
        );
        return { headers, entries, totalCount: denda.length };
      }
      case 'KUNJUNGAN': {
        const headers = ['ID', 'Tanggal', 'Waktu', 'Nama Pemustaka', 'No. Anggota', 'Jenis', 'Kelas / Unit', 'Keperluan'];
        const entries = kunjungan.map((k) =>
          mk(
            k.id,
            `${k.nama} (${k.tanggal || '-'})`,
            [
              k.id,
              k.tanggal || '-',
              k.waktuMasuk || '--:--',
              k.nama,
              k.nomorAnggota || '-',
              k.jenisPengunjung || (k as any).jenisAnggota || '-',
              k.kelas || '-',
              k.keperluan || '-',
            ],
            k as any
          )
        );
        return { headers, entries, totalCount: kunjungan.length };
      }
      case 'REQUEST_BUKU': {
        const headers = ['No. Request', 'Tanggal', 'Pengusul', 'Identitas', 'Jenis / Kelas', 'Judul Buku', 'Pengarang', 'Penerbit', 'Status', 'Catatan'];
        const entries = requestBuku.map((rb) =>
          mk(
            rb.id,
            `${rb.nomorRequest} — ${rb.judulBuku}`,
            [
              rb.nomorRequest,
              rb.tanggal || (rb.createdAt ? rb.createdAt.split('T')[0] : '-'),
              rb.namaPengusul,
              rb.identitasPengusul || '-',
              `${rb.jenisPengusul || rb.jenisPemustaka || '-'} (${rb.kelasJabatan || rb.kelasAtauJabatan || '-'})`,
              rb.judulBuku,
              rb.pengarang || '-',
              rb.penerbit || '-',
              rb.status,
              formatCellValue(rb.catatanPetugas, 50),
            ],
            rb as any
          )
        );
        return { headers, entries, totalCount: requestBuku.length };
      }
      case 'RESERVASI_BUKU': {
        const headers = ['No. Reservasi', 'Tanggal', 'Antrean', 'Pemustaka', 'Kelas', 'Judul Buku', 'Barcode', 'Estimasi', 'Status'];
        const entries = reservasiBuku.map((r) =>
          mk(
            r.id,
            `${r.nomorReservasi} — ${r.namaAnggota}`,
            [
              r.nomorReservasi,
              r.tanggalReservasi,
              `#${r.urutanAntrean}`,
              r.namaAnggota,
              r.kelas || '-',
              r.judulBuku,
              r.barcode || '-',
              r.estimasiTersedia || '-',
              r.status,
            ],
            r as any
          )
        );
        return { headers, entries, totalCount: reservasiBuku.length };
      }
      case 'FEEDBACK_LAYANAN': {
        const headers = ['ID', 'Tanggal', 'Nama Publik', 'Nama Asli (Admin)', 'Kelas/Unit Asli', 'Anonim', 'Kategori', 'Rating', 'Aspek', 'Jenis', 'Pesan', 'Status', 'Tanggapan'];
        const entries = feedbackLayanan.map((f) => {
          const fallbackMember = f.anggotaId ? maps.anggotaById.get(f.anggotaId) : undefined;
          const realName = f.namaAsli || fallbackMember?.nama || f.nama;
          const realUnit = f.kelasUnitAsli || fallbackMember?.kelas || f.kelasUnit || '-';
          return mk(
            f.id,
            `${realName} (${f.jenis} ${f.rating}★)`,
            [
              f.id,
              f.createdAt ? f.createdAt.split('T')[0] : '-',
              f.nama,
              realName,
              realUnit,
              f.anonim ? 'Ya (Anonim)' : 'Tidak',
              f.kategoriPemustaka || '-',
              `${f.rating} ★`,
              f.aspek || '-',
              f.jenis,
              formatCellValue(f.pesan, 70),
              f.status,
              formatCellValue(f.tanggapanPetugas, 50),
            ],
            f as any,
            `${f.pesan || ''} ${f.tanggapanPetugas || ''} ${f.userIdAsli || ''}`
          );
        });
        return { headers, entries, totalCount: feedbackLayanan.length };
      }
      case 'ULASAN_BUKU': {
        const headers = ['ID', 'Judul Buku', 'Pengulas', 'Role / Kelas', 'Rating', 'Komentar', 'Tanggal'];
        const entries = ulasanBuku.map((u: any) =>
          mk(
            u.id,
            `${u.namaPengulas || u.nama || 'Anonim'} (${u.rating || 0}★)`,
            [
              u.id,
              maps.bukuTitleMap.get(u.bukuId) || u.judulBuku || u.bukuId || '-',
              u.namaPengulas || u.nama || '-',
              `${u.role || u.jenisAnggota || '-'}${u.kelas ? ` • ${u.kelas}` : ''}`,
              `${u.rating || 0} ★`,
              formatCellValue(u.komentar || u.ulasan || u.pesan, 90),
              u.createdAt ? String(u.createdAt).split('T')[0] : u.tanggal || '-',
            ],
            u
          )
        );
        return { headers, entries, totalCount: ulasanBuku.length };
      }
      case 'CHAT_PESAN': {
        const headers = ['ID', 'Session ID', 'Pengirim', 'Role', 'Penerima', 'Pesan', 'Waktu', 'Dibaca'];
        const entries = chatPesan.map((m) =>
          mk(
            m.id,
            `${m.senderName} → ${m.recipient}`,
            [
              m.id,
              m.sessionId,
              m.senderName,
              m.senderRole,
              m.recipient,
              formatCellValue(m.text, 80),
              m.timestamp ? m.timestamp.replace('T', ' ').slice(0, 19) : '-',
              `Adm:${m.isReadByAdmin ? '✓' : '•'} Usr:${m.isReadByUser ? '✓' : '•'}`,
            ],
            m as any
          )
        );
        return { headers, entries, totalCount: chatPesan.length };
      }
      case 'KARYA_SISWA_GURU': {
        const headers = ['ID', 'Judul Karya', 'Pembuat', 'Peran', 'Jenis Media', 'Kategori', 'Tautan', 'Tanggal'];
        const entries = karyaList.map((k: any) =>
          mk(
            k.id,
            k.judul || k.id,
            [
              k.id,
              k.judul || '-',
              k.namaPembuat || k.penulis || '-',
              k.peranPembuat || k.role || '-',
              k.mediaType || k.jenisMedia || '-',
              k.kategori || '-',
              formatCellValue(k.url || k.fileUrl || k.embedUrl, 45),
              k.createdAt ? String(k.createdAt).split('T')[0] : '-',
            ],
            k
          )
        );
        return { headers, entries, totalCount: karyaList.length };
      }
      case 'CUSTOM_EBOOK': {
        const headers = ['ID', 'Judul E-Book', 'Penulis', 'Kategori', 'Format', 'Tautan', 'Tanggal'];
        const entries = customEbooks.map((e: any) =>
          mk(
            e.id,
            e.judul || e.title || e.id,
            [
              e.id,
              e.judul || e.title || '-',
              e.penulis || e.author || '-',
              e.kategori || e.category || '-',
              e.format || '-',
              formatCellValue(e.url || e.fileUrl || e.linkBaca, 45),
              e.createdAt ? String(e.createdAt).split('T')[0] : '-',
            ],
            e
          )
        );
        return { headers, entries, totalCount: customEbooks.length };
      }
      case 'PENGARANG': {
        const headers = ['ID Pengarang', 'Nama Pengarang', 'Jumlah Buku', 'Keterangan / Asal'];
        const entries = pengarang.map((p) =>
          mk(
            p.id,
            p.nama,
            [p.id, p.nama, String(maps.bookCountByAuthor.get(p.id) || 0), p.keterangan || '-'],
            p as any
          )
        );
        return { headers, entries, totalCount: pengarang.length };
      }
      case 'PENERBIT': {
        const headers = ['ID Penerbit', 'Nama Penerbit', 'Kota Terbit', 'Jumlah Buku', 'Keterangan'];
        const entries = penerbit.map((p) =>
          mk(
            p.id,
            p.nama,
            [p.id, p.nama, p.kota || '-', String(maps.bookCountByPublisher.get(p.id) || 0), p.keterangan || '-'],
            p as any
          )
        );
        return { headers, entries, totalCount: penerbit.length };
      }
      case 'KATEGORI': {
        const headers = ['ID Kategori', 'Nama Kategori', 'Kode', 'Jumlah Buku'];
        const entries = kategori.map((k) =>
          mk(
            k.id,
            k.nama,
            [k.id, k.nama, k.kode || (k as any).keterangan || '-', String(maps.bookCountByCategory.get(k.id) || 0)],
            k as any
          )
        );
        return { headers, entries, totalCount: kategori.length };
      }
      case 'SUBJEK': {
        const headers = ['ID Subjek', 'Nama Subjek', 'Kode DDC', 'Keterangan'];
        const entries = subjek.map((s) =>
          mk(s.id, s.nama, [s.id, s.nama, s.kodeDdc || '-', (s as any).keterangan || '-'], s as any)
        );
        return { headers, entries, totalCount: subjek.length };
      }
      case 'RAK': {
        const headers = ['ID Rak', 'Kode Rak', 'Nama Rak', 'Lokasi', 'Jml Eksemplar', 'Keterangan'];
        const entries = rak.map((r) =>
          mk(
            r.id,
            r.namaRak || r.kodeRak,
            [r.id, r.kodeRak || '-', r.namaRak || '-', r.lokasi || '-', String(maps.eksByRak.get(r.id) || 0), r.keterangan || '-'],
            r as any
          )
        );
        return { headers, entries, totalCount: rak.length };
      }
      case 'KELAS': {
        const headers = ['ID Kelas', 'Nama Kelas', 'Tingkat', 'Jurusan', 'Wali Kelas', 'Jml Anggota'];
        const entries = kelas.map((kl) =>
          mk(
            kl.id,
            kl.namaKelas,
            [
              kl.id,
              kl.namaKelas,
              String(kl.tingkat || '-'),
              kl.jurusan || '-',
              kl.waliKelas || '-',
              String(maps.memberCountByClass.get((kl.namaKelas || '').trim().toLowerCase()) || 0),
            ],
            kl as any
          )
        );
        return { headers, entries, totalCount: kelas.length };
      }
      case 'PENGATURAN_INFO': {
        const headers = ['Parameter Pengaturan', 'Tipe Data', 'Isi / Nilai Pengaturan & Informasi'];
        const entries = Object.entries(settings || {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, val]) => {
            const typeLabel = Array.isArray(val)
              ? `Array (${val.length})`
              : val === null
              ? 'Null'
              : typeof val === 'object'
              ? `Object (${Object.keys(val).length})`
              : typeof val;
            return mk(key, key, [key, typeLabel, formatCellValue(val, 160)], { key, value: val });
          });
        return { headers, entries, totalCount: entries.length };
      }
      case 'LOGS': {
        const headers = ['ID', 'Waktu', 'Pengguna', 'Role', 'Modul', 'Aksi', 'Deskripsi'];
        const entries = logs.map((l) =>
          mk(
            l.id,
            `${l.modul} • ${l.aktivitas || (l as any).aksi || '-'}`,
            [
              l.id,
              l.timestamp ? l.timestamp.replace('T', ' ').slice(0, 19) : '-',
              l.userName || (l as any).namaUser || '-',
              l.role || '-',
              l.modul || '-',
              l.aktivitas || (l as any).aksi || '-',
              formatCellValue(l.keterangan || (l as any).deskripsi, 100),
            ],
            l as any
          )
        );
        return { headers, entries, totalCount: logs.length };
      }
    }
  }, [
    selectedTable,
    buku,
    eksemplar,
    anggota,
    users,
    peminjaman,
    pengembalian,
    denda,
    kunjungan,
    requestBuku,
    reservasiBuku,
    feedbackLayanan,
    ulasanBuku,
    chatPesan,
    karyaList,
    customEbooks,
    pengarang,
    penerbit,
    kategori,
    subjek,
    rak,
    kelas,
    settings,
    logs,
    maps,
  ]);

  const filteredEntries = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return tableMeta.entries;
    return tableMeta.entries.filter((e) => e.searchBlob.includes(q));
  }, [tableMeta.entries, tableSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageEntries = filteredEntries.slice(startIdx, startIdx + pageSize);

  const allPageSelected =
    pageEntries.length > 0 && pageEntries.every((row) => selectedIds.has(row.id));

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageEntries.forEach((row) => next.delete(row.id));
      } else {
        pageEntries.forEach((row) => next.add(row.id));
      }
      return next;
    });
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRefreshSync = async () => {
    setIsRefreshing(true);
    try {
      await db.pullFromServer(true);
      onNotice({
        type: 'success',
        message: `Data Live Inspector berhasil disinkronkan dari server pusat (${grandTotalRecords.toLocaleString('id-ID')} rekaman).`,
      });
    } catch (err: any) {
      onNotice({
        type: 'error',
        message: err?.message || 'Gagal menyinkronkan data dari server.',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleExportActive = (format: 'xlsx' | 'csv') => {
    try {
      const filename = `TABEL_${selectedTable}_SMASA_${new Date().toISOString().split('T')[0]}`;
      const rows = filteredEntries.map((e) => e.cells);
      if (format === 'xlsx') {
        exportToExcel(filename, [{ sheetName: selectedTable.slice(0, 31), headers: tableMeta.headers, data: rows }]);
      } else {
        exportToCSV(filename, tableMeta.headers, rows);
      }
      onNotice({
        type: 'success',
        message: `Tabel ${selectedTable} (${rows.length.toLocaleString('id-ID')} baris) berhasil diunduh ke .${format.toUpperCase()}.`,
      });
    } catch (err: any) {
      onNotice({
        type: 'error',
        message: err?.message || `Gagal mengunduh tabel ${selectedTable}.`,
      });
    }
  };

  const openEditModal = (row: TableRowEntry) => {
    const draftCopy = JSON.parse(JSON.stringify(row.raw || {}));
    setEditingRow(row);
    setEditDraft(draftCopy);
    setEditJsonText(JSON.stringify(draftCopy, null, 2));
    setEditMode('form');
    setEditError(null);
  };

  const handleSwitchEditMode = (nextMode: 'form' | 'json') => {
    setEditError(null);
    if (nextMode === 'json') {
      setEditJsonText(JSON.stringify(editDraft, null, 2));
      setEditMode('json');
    } else {
      try {
        const parsed = JSON.parse(editJsonText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setEditError('JSON harus berupa objek ({ ... }).');
          return;
        }
        setEditDraft(parsed);
        setEditMode('form');
      } catch (err: any) {
        setEditError(`Format JSON tidak valid: ${err?.message || 'Periksa tanda kutip/koma.'}`);
      }
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRow) return;
    setEditError(null);
    let payload: Record<string, any> = editDraft;
    if (editMode === 'json') {
      try {
        const parsed = JSON.parse(editJsonText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setEditError('JSON harus berupa objek ({ ... }).');
          return;
        }
        payload = parsed;
      } catch (err: any) {
        setEditError(`Format JSON tidak valid: ${err?.message || 'Periksa sintaks JSON.'}`);
        return;
      }
    }

    setIsSaving(true);
    try {
      const collectionKey = TABLE_TO_COLLECTION[selectedTable];
      const res = await db.inspectorUpdateRecord(collectionKey, editingRow.id, payload);
      if (!res.success) {
        setEditError(res.error || 'Gagal menyimpan perubahan.');
        return;
      }
      setEditingRow(null);
      onNotice({
        type: 'success',
        message: `Rekaman "${editingRow.label}" pada tabel ${selectedTable} berhasil diperbarui${
          res.synced ? ' & tersinkron ke server.' : ' (disimpan lokal).'
        }`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetIds || deleteTargetIds.length === 0) return;
    setIsDeleting(true);
    try {
      const collectionKey = TABLE_TO_COLLECTION[selectedTable];
      const res = await db.inspectorDeleteRecords(collectionKey, deleteTargetIds);
      if (!res.success) {
        onNotice({ type: 'error', message: res.error || 'Gagal menghapus data.' });
        return;
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        deleteTargetIds.forEach((id) => next.delete(id));
        return next;
      });
      setDeleteTargetIds(null);
      onNotice({
        type: 'success',
        message: `${res.deletedCount} rekaman berhasil dihapus dari tabel ${selectedTable}${
          res.synced ? ' & tersinkron ke server.' : ' (disimpan lokal).'
        }`,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const renderFormField = (key: string, value: any) => {
    const isReadonly = selectedTable === 'PENGATURAN_INFO' ? key === 'key' : READONLY_FIELDS.has(key);

    if (typeof value === 'boolean') {
      return (
        <label
          key={key}
          className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
        >
          <span className="text-xs font-bold text-slate-700 font-mono">{key}</span>
          <input
            type="checkbox"
            checked={value}
            disabled={isReadonly}
            onChange={(e) => setEditDraft((prev) => ({ ...prev, [key]: e.target.checked }))}
            className="w-4 h-4 accent-blue-600 cursor-pointer"
          />
        </label>
      );
    }

    if (typeof value === 'number') {
      return (
        <div key={key} className="space-y-1">
          <label className="block text-[11px] font-bold text-slate-600 font-mono">{key}</label>
          <input
            type="number"
            value={Number.isFinite(value) ? value : 0}
            disabled={isReadonly}
            onChange={(e) =>
              setEditDraft((prev) => ({
                ...prev,
                [key]: e.target.value === '' ? 0 : Number(e.target.value),
              }))
            }
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
      );
    }

    if (value !== null && typeof value === 'object') {
      return (
        <div key={key} className="space-y-1 sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600 font-mono">
            {key} <span className="text-slate-400 font-sans font-normal">(JSON objek/array)</span>
          </label>
          <textarea
            rows={4}
            defaultValue={JSON.stringify(value, null, 2)}
            disabled={isReadonly}
            onBlur={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                setEditDraft((prev) => ({ ...prev, [key]: parsed }));
                setEditError(null);
              } catch {
                setEditError(`Nilai JSON pada kolom "${key}" tidak valid.`);
              }
            }}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-[11px] font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
      );
    }

    const strVal = value === null || value === undefined ? '' : String(value);
    const isMultiline = strVal.length > 90 || strVal.includes('\n');

    return (
      <div key={key} className={`space-y-1 ${isMultiline ? 'sm:col-span-2' : ''}`}>
        <label className="block text-[11px] font-bold text-slate-600 font-mono">
          {key}
          {isReadonly && <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-400">(otomatis)</span>}
        </label>
        {isMultiline ? (
          <textarea
            rows={3}
            value={strVal}
            disabled={isReadonly}
            onChange={(e) => setEditDraft((prev) => ({ ...prev, [key]: e.target.value }))}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        ) : (
          <input
            type="text"
            value={strVal}
            disabled={isReadonly}
            onChange={(e) => setEditDraft((prev) => ({ ...prev, [key]: e.target.value }))}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header & Global Controls */}
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Penjelajah Isi Tabel Database Perpustakaan (Live Data Inspector)</span>
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                db.isServerConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {db.isServerConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{db.isServerConnected ? `Tersinkron • rev ${db.getServerRevision()}` : 'Offline Lokal'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Menampilkan <strong>{tableTabs.length} tabel</strong> ({grandTotalRecords.toLocaleString('id-ID')} total rekaman) • Sinkron terakhir:{' '}
            <span className="font-semibold text-slate-700">{formatSyncTime(db.lastServerSync)}</span>. Pilih baris untuk mengedit atau menghapus secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleRefreshSync}
            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            title="Tarik ulang data terbaru langsung dari server pusat"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Menyinkronkan…' : 'Sinkronkan'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportActive('xlsx')}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title={`Unduh Tabel ${selectedTable} ke Excel (.xlsx)`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportActive('csv')}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title={`Unduh Tabel ${selectedTable} ke CSV (.csv)`}
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>CSV (.csv)</span>
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder={`Cari di ${selectedTable}…`}
              className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-blue-500 w-56"
            />
            {tableSearch && (
              <button
                type="button"
                onClick={() => setTableSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Hapus kata kunci"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Selector Submenu */}
      <div className="px-4 py-2 bg-white border-b border-slate-200 text-xs">
        <HorizontalSubmenuBar ariaLabel="Submenu Tabel Database">
          {tableTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedTable(tab.key)}
              className={`px-3 py-1.5 rounded-lg font-bold text-[11px] transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                selectedTable === tab.key
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                  selectedTable === tab.key
                    ? 'bg-blue-800 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count.toLocaleString('id-ID')}
              </span>
            </button>
          ))}
        </HorizontalSubmenuBar>
      </div>

      {/* Contextual Selection Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-blue-900">
            <ListChecks className="w-4 h-4 text-blue-600" />
            <span>{selectedIds.size.toLocaleString('id-ID')} baris dipilih pada tabel {selectedTable}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
            >
              Batal Pilihan
            </button>
            {canDeleteActiveTable && (
              <button
                type="button"
                onClick={() => setDeleteTargetIds(Array.from(selectedIds))}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedIds.size})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Table Rows */}
      <div className="overflow-x-auto max-h-[520px]">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold sticky top-0 z-10">
            <tr>
              <th className="py-2.5 px-2.5 w-9 text-center">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectAllOnPage}
                  aria-label="Pilih semua baris di halaman ini"
                  className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                />
              </th>
              <th className="py-2.5 px-2.5 w-10 text-center">#</th>
              {tableMeta.headers.map((h, i) => (
                <th key={i} className="py-2.5 px-3 whitespace-nowrap">
                  {h}
                </th>
              ))}
              <th className="py-2.5 px-3 text-right whitespace-nowrap sticky right-0 bg-slate-100 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageEntries.map((row, idx) => {
              const isSelected = selectedIds.has(row.id);
              return (
                <tr
                  key={`${row.id}-${idx}`}
                  className={`transition-colors ${
                    isSelected ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-slate-50/90'
                  }`}
                >
                  <td className="py-2 px-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectRow(row.id)}
                      aria-label={`Pilih baris ${row.label}`}
                      className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                    />
                  </td>
                  <td className="py-2 px-2.5 text-center font-mono text-[10px] text-slate-400 tabular-nums">
                    {startIdx + idx + 1}
                  </td>
                  {row.cells.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2 px-3 max-w-[260px] truncate ${
                        cIdx === 0 ? 'font-mono font-bold text-blue-900' : ''
                      }`}
                      title={cell}
                    >
                      {cell}
                    </td>
                  ))}
                  <td
                    className={`py-2 px-3 text-right whitespace-nowrap sticky right-0 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)] ${
                      isSelected ? 'bg-blue-50/95' : 'bg-white'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 cursor-pointer transition-colors"
                        title={`Edit ${row.label}`}
                        aria-label={`Edit ${row.label}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteActiveTable && (
                        <button
                          type="button"
                          onClick={() => setDeleteTargetIds([row.id])}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 cursor-pointer transition-colors"
                          title={`Hapus ${row.label}`}
                          aria-label={`Hapus ${row.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {pageEntries.length === 0 && (
              <tr>
                <td
                  colSpan={tableMeta.headers.length + 3}
                  className="py-10 text-center text-slate-400 text-xs"
                >
                  Tidak ada data pada tabel {selectedTable} yang sesuai pencarian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Pagination & Metadata */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Menampilkan{' '}
            <strong>
              {filteredEntries.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filteredEntries.length)}
            </strong>{' '}
            dari <strong>{filteredEntries.length.toLocaleString('id-ID')}</strong> hasil
            {tableSearch.trim() ? ` (total tabel: ${tableMeta.totalCount.toLocaleString('id-ID')})` : ''}
          </span>
          <select
            aria-label="Jumlah baris per halaman"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer"
          >
            <option value={25}>25 / hal</option>
            <option value={50}>50 / hal</option>
            <option value={100}>100 / hal</option>
            <option value={200}>200 / hal</option>
          </select>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Halaman pertama"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-semibold tabular-nums">
              Hal {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Halaman terakhir"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="font-mono text-[10px] text-slate-400 hidden md:inline">
            /api/db/{TABLE_TO_COLLECTION[selectedTable]}
          </span>
        </div>
      </div>

      {/* Edit Record Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  Edit Rekaman • {selectedTable}
                </div>
                <h4 className="font-bold text-sm text-slate-900 truncate">{editingRow.label}</h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup modal edit"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleSwitchEditMode('form')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                  editMode === 'form'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Formulir Field</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchEditMode('json')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                  editMode === 'json'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>JSON Raw</span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              {editMode === 'form' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(editDraft).map(([k, v]) => renderFormField(k, v))}
                </div>
              ) : (
                <textarea
                  rows={16}
                  value={editJsonText}
                  onChange={(e) => setEditJsonText(e.target.value)}
                  className="w-full p-3 bg-slate-900 text-emerald-300 font-mono text-[11px] rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Perubahan langsung disinkronkan ke server pusat</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveEdit}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Menyimpan…' : 'Simpan & Sinkronkan'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetIds && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-slate-900">
                    Hapus {deleteTargetIds.length} Rekaman dari {selectedTable}?
                  </h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Data yang dihapus akan dicatat sebagai penghapusan permanen (tombstone) dan langsung disinkronkan ke server pusat agar tidak muncul kembali.
                  </p>
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl max-h-28 overflow-y-auto text-[11px] font-mono text-slate-700 space-y-0.5">
                {deleteTargetIds.slice(0, 8).map((id) => {
                  const found = tableMeta.entries.find((e) => e.id === id);
                  return (
                    <div key={id} className="truncate">
                      • {id} {found ? `— ${found.label}` : ''}
                    </div>
                  );
                })}
                {deleteTargetIds.length > 8 && (
                  <div className="text-slate-500">…dan {deleteTargetIds.length - 8} rekaman lainnya</div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetIds(null)}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Menghapus…' : `Hapus (${deleteTargetIds.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
