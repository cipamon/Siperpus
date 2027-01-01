import React, { useState } from 'react';
import {
  MessageSquarePlus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  BookOpen,
  Trash2,
  PlusCircle,
  Send,
  Filter,
  UserCheck,
  Sparkles,
  Check,
  X,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { RequestBuku, StatusRequestBuku } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import {
  BookRequestCoverField,
  REQUEST_BUKU_KATEGORI_OPTIONS,
  REQUEST_BUKU_KATEGORI_LAINNYA,
} from '../components/BookRequestCoverField';

interface RequestBukuViewProps {
  dbState: DatabaseState;
  onNavigateToKoleksi?: () => void;
}

export const RequestBukuView: React.FC<RequestBukuViewProps> = ({
  dbState,
  onNavigateToKoleksi,
}) => {
  const { requestBuku = [], currentUser } = dbState;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [catatanInput, setCatatanInput] = useState<string>('');
  const [statusInput, setStatusInput] = useState<StatusRequestBuku>('DISETUJUI');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form tambah usulan oleh petugas/admin secara langsung
  const [showAddModal, setShowAddModal] = useState(false);
  const [newNama, setNewNama] = useState('');
  const [newIdentitas, setNewIdentitas] = useState('');
  const [newJenis, setNewJenis] = useState<'Siswa' | 'Guru' | 'Tenaga Kependidikan' | 'Umum'>('Siswa');
  const [newKelas, setNewKelas] = useState('');
  const [newJudul, setNewJudul] = useState('');
  const [newPengarang, setNewPengarang] = useState('');
  const [newPenerbit, setNewPenerbit] = useState('');
  const [newKategori, setNewKategori] = useState('Fiksi / Novel & Sastra');
  const [newKategoriCustom, setNewKategoriCustom] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [newAlasan, setNewAlasan] = useState('');

  const pendingCount = requestBuku.filter((r) => r.status === 'MENUNGGU').length;
  const approvedCount = requestBuku.filter((r) => r.status === 'DISETUJUI').length;
  const availableCount = requestBuku.filter((r) => r.status === 'TERSEDIA').length;
  const rejectedCount = requestBuku.filter((r) => r.status === 'DITOLAK').length;

  const filteredRequests = requestBuku.filter((req) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      req.judulBuku.toLowerCase().includes(q) ||
      (req.pengarang || '').toLowerCase().includes(q) ||
      req.namaPengusul.toLowerCase().includes(q) ||
      (req.nomorIdentitas || '').toLowerCase().includes(q) ||
      req.nomorRequest.toLowerCase().includes(q);
    const matchStatus = filterStatus === 'ALL' || req.status === filterStatus;
    const matchJenis = filterJenis === 'ALL' || req.jenisPemustaka === filterJenis;
    return matchSearch && matchStatus && matchJenis;
  });

  const handleOpenAction = (req: RequestBuku, defaultStatus: StatusRequestBuku) => {
    setEditingId(req.id);
    setStatusInput(defaultStatus);
    setCatatanInput(
      req.catatanPetugas ||
        (defaultStatus === 'DISETUJUI'
          ? 'Usulan disetujui dan masuk daftar pengadaan koleksi perpustakaan.'
          : defaultStatus === 'TERSEDIA'
          ? 'Buku telah tersedia di rak perpustakaan dan siap dipinjam.'
          : defaultStatus === 'DITOLAK'
          ? 'Mohon maaf, usulan buku belum dapat dipenuhi pada periode pengadaan ini.'
          : '')
    );
  };

  const handleSaveStatus = (id: string) => {
    try {
      const updated = db.updateBookRequestStatus(id, statusInput, catatanInput);
      setEditingId(null);
      setNotice({
        type: 'success',
        text: `Status usulan buku "${updated.judulBuku}" berhasil diperbarui menjadi ${statusInput}.`,
      });
      voiceNotifier.notify({
        type: 'success',
        title: 'Status Request Buku Diperbarui',
        message: `Usulan buku "${updated.judulBuku}" oleh ${updated.namaPengusul} diubah menjadi ${statusInput}.`,
        voiceText: `Status usulan buku ${updated.judulBuku} berhasil diperbarui menjadi ${statusInput.toLowerCase()}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Gagal memperbarui status request buku.' });
    }
  };

  const handleDeleteRequest = (req: RequestBuku) => {
    try {
      db.deleteBookRequest(req.id);
      setNotice({
        type: 'success',
        text: `Data usulan buku "${req.judulBuku}" (${req.nomorRequest}) telah dihapus.`,
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Gagal menghapus data usulan buku.' });
    }
  };

  const handleExportRequests = (format: 'xlsx' | 'csv') => {
    const headers = [
      'No. Request',
      'Tanggal',
      'Nama Pengusul',
      'NIS/NIP/Identitas',
      'Jenis Pemustaka',
      'Kelas / Jabatan',
      'Judul Buku',
      'Pengarang',
      'Penerbit',
      'Kategori Usulan',
      'Alasan / Kebutuhan',
      'Sumber Request',
      'Status',
      'Catatan Petugas',
    ];
    const data = filteredRequests.map((r) => [
      r.nomorRequest,
      r.tanggal,
      r.namaPengusul,
      r.nomorIdentitas || '-',
      r.jenisPemustaka,
      r.kelasAtauJabatan || '-',
      r.judulBuku,
      r.pengarang || '-',
      r.penerbit || '-',
      r.kategoriUsulan || '-',
      r.alasanUsulan || '-',
      r.sumberRequest,
      r.status,
      r.catatanPetugas || '-',
    ]);
    const filename = `Data_Request_Buku_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Request Buku', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  const handleCreateManualRequest = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const resolvedKategori =
        newKategori === REQUEST_BUKU_KATEGORI_LAINNYA
          ? newKategoriCustom.trim() || 'Lainnya'
          : newKategori;
      const created = db.createBookRequest({
        namaPengusul: newNama,
        identitasPengusul: newIdentitas,
        jenisPengusul: newJenis,
        kelasJabatan: newKelas,
        judulBuku: newJudul,
        pengarang: newPengarang,
        penerbit: newPenerbit,
        kategoriUsulan: resolvedKategori,
        coverUrl: newCoverUrl,
        alasanUsulan: newAlasan,
      });
      setShowAddModal(false);
      setNewNama('');
      setNewIdentitas('');
      setNewKelas('');
      setNewJudul('');
      setNewPengarang('');
      setNewPenerbit('');
      setNewKategoriCustom('');
      setNewCoverUrl('');
      setNewAlasan('');
      setNotice({
        type: 'success',
        text: `Usulan buku "${created.judulBuku}" berhasil dicatat dengan nomor ${created.nomorRequest}.`,
      });
      voiceNotifier.notify({
        type: 'success',
        title: 'Usulan Buku Baru Dicatat',
        message: `Request buku "${created.judulBuku}" oleh ${created.namaPengusul} berhasil disimpan.`,
        voiceText: `Usulan buku ${created.judulBuku} berhasil disimpan.`,
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Gagal menyimpan usulan buku.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 rounded-3xl p-6 sm:p-7 text-white shadow-lg border border-indigo-800/40 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-semibold">
            <MessageSquarePlus className="w-3.5 h-3.5 text-amber-300" />
            <span>Manajemen Pengadaan & Aspirasi Literasi Pemustaka</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Daftar Request & Usulan Buku Baru
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100/90 leading-relaxed">
            Kelola seluruh usulan pengadaan buku yang dikirimkan oleh Siswa, Guru, Tendik, maupun Pengunjung dari <strong>Display Publik (OPAC)</strong> dan <strong>Dashboard Layanan Mandiri User</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => handleExportRequests('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Unduh Excel (.xlsx)</span>
          </button>
          <button
            onClick={() => handleExportRequests('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh CSV (.csv)</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Input Usulan Manual</span>
          </button>
          {onNavigateToKoleksi && (
            <button
              onClick={onNavigateToKoleksi}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/15 transition-all cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-blue-300" />
              <span>Buka Koleksi Buku</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600 font-bold px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div
          onClick={() => setFilterStatus('MENUNGGU')}
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            filterStatus === 'MENUNGGU' ? 'border-amber-400 ring-2 ring-amber-500/20' : 'border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Menunggu Review</span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-amber-600">{pendingCount}</div>
          <p className="mt-0.5 text-[11px] text-slate-500">Perlu verifikasi petugas/admin</p>
        </div>

        <div
          onClick={() => setFilterStatus('DISETUJUI')}
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            filterStatus === 'DISETUJUI' ? 'border-blue-400 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Disetujui Pengadaan</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-blue-600">{approvedCount}</div>
          <p className="mt-0.5 text-[11px] text-slate-500">Masuk daftar beli / pengadaan</p>
        </div>

        <div
          onClick={() => setFilterStatus('TERSEDIA')}
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            filterStatus === 'TERSEDIA' ? 'border-emerald-400 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Sudah Tersedia</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600">{availableCount}</div>
          <p className="mt-0.5 text-[11px] text-slate-500">Sudah masuk katalog & rak</p>
        </div>

        <div
          onClick={() => setFilterStatus('ALL')}
          className={`bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition-all ${
            filterStatus === 'ALL' ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200 hover:border-indigo-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Usulan</span>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">{requestBuku.length}</div>
          <p className="mt-0.5 text-[11px] text-slate-500">{rejectedCount} usulan ditolak</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul buku, pengarang, nama pengusul, NIS/NIP, atau nomor request..."
            className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Hapus pencarian"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold">
            <Filter className="w-3.5 h-3.5" />
            <span>Status:</span>
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">Semua Status ({requestBuku.length})</option>
            <option value="MENUNGGU">Menunggu ({pendingCount})</option>
            <option value="DISETUJUI">Disetujui ({approvedCount})</option>
            <option value="TERSEDIA">Sudah Tersedia ({availableCount})</option>
            <option value="DITOLAK">Ditolak ({rejectedCount})</option>
          </select>

          <select
            value={filterJenis}
            onChange={(e) => setFilterJenis(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">Semua Pemustaka</option>
            <option value="SISWA">Siswa</option>
            <option value="GURU">Guru</option>
            <option value="TENDIK">Tendik / Karyawan</option>
            <option value="UMUM">Pengunjung Umum</option>
          </select>
        </div>
      </div>

      {/* Request Table / List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Daftar Usulan Buku Pemustaka ({filteredRequests.length} Data)
          </h3>
          <span className="text-[11px] text-slate-500">
            Klik tombol aksi pada tiap baris untuk menyetujui, menandai tersedia, atau menolak usulan
          </span>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <MessageSquarePlus className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">Belum Ada Data Request Buku</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Belum ada usulan buku yang sesuai dengan pencarian/filter. Pemustaka dapat mengajukan request buku melalui menu <strong>Request Buku</strong> di Portal Publik maupun Dashboard User.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRequests.map((req) => {
              const isEditing = editingId === req.id;
              return (
                <div key={req.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    {/* Left Info */}
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      {req.coverUrl && (
                        <img
                          src={req.coverUrl}
                          alt={req.judulBuku}
                          className="w-14 h-20 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                          {req.nomorRequest}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            req.status === 'MENUNGGU'
                              ? 'bg-amber-100 text-amber-800'
                              : req.status === 'DISETUJUI'
                              ? 'bg-blue-100 text-blue-800'
                              : req.status === 'TERSEDIA'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {req.status === 'MENUNGGU'
                            ? '⏳ MENUNGGU VERIFIKASI'
                            : req.status === 'DISETUJUI'
                            ? '✅ DISETUJUI PENGADAAN'
                            : req.status === 'TERSEDIA'
                            ? '📚 SUDAH TERSEDIA DI RAK'
                            : '❌ DITOLAK'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                          {req.sumberRequest === 'PORTAL_PUBLIK' ? '🌐 Display Publik' : '👤 Dashboard User'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          • Diajukan: {req.tanggal} ({req.waktu})
                        </span>
                      </div>

                      <div>
                        <h4 className="text-base font-black text-slate-900">{req.judulBuku}</h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-1">
                          <span>
                            <strong>Pengarang:</strong> {req.pengarang || '-'}
                          </span>
                          <span>
                            <strong>Penerbit:</strong> {req.penerbit || '-'}
                          </span>
                          {req.tahunTerbit && (
                            <span>
                              <strong>Tahun:</strong> {req.tahunTerbit}
                            </span>
                          )}
                          {req.isbn && (
                            <span>
                              <strong>ISBN:</strong> {req.isbn}
                            </span>
                          )}
                          <span className="text-blue-700 font-semibold">
                            <strong>Kategori:</strong> {req.kategoriUsulan || 'Umum'}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-slate-700">
                          <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                          <span>
                            <strong>Pengusul:</strong> {req.namaPengusul}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            {req.jenisPemustaka}
                          </span>
                          {req.nomorIdentitas && (
                            <span className="text-slate-500">
                              (ID/NIS/NIP: <strong>{req.nomorIdentitas}</strong>)
                            </span>
                          )}
                          {req.kelasAtauJabatan && (
                            <span className="text-slate-500">
                              • Kelas/Unit: <strong>{req.kelasAtauJabatan}</strong>
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 italic pt-1">
                          "{req.alasanUsulan || 'Untuk menunjang referensi belajar dan literasi di perpustakaan.'}"
                        </p>
                      </div>

                      {req.catatanPetugas && (
                        <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs text-blue-900 flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Tanggapan Petugas ({req.diprosesOleh || 'Admin'}): </span>
                            <span>{req.catatanPetugas}</span>
                            {req.tanggalDiproses && (
                              <span className="text-[10px] text-blue-600 ml-2">({req.tanggalDiproses})</span>
                            )}
                          </div>
                        </div>
                      )}
                      </div>
                    </div>

                    {/* Right Action Buttons */}
                    <div className="flex flex-wrap lg:flex-col items-end gap-2 shrink-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => handleOpenAction(req, 'DISETUJUI')}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          onClick={() => handleOpenAction(req, 'TERSEDIA')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Tandai Tersedia</span>
                        </button>
                        <button
                          onClick={() => handleOpenAction(req, 'DITOLAK')}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>
                        {currentUser?.role === 'ADMIN' && (
                          <button
                            onClick={() => handleDeleteRequest(req)}
                            title="Hapus Usulan"
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inline Editor for Status & Catatan Petugas */}
                  {isEditing && (
                    <div className="mt-4 pt-4 border-t border-slate-200 bg-slate-50 p-4 rounded-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-xs font-bold text-slate-800">
                          Tindak Lanjut Usulan: <span className="text-blue-600">{req.judulBuku}</span>
                        </h5>
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-semibold text-slate-600">Status Baru:</label>
                          <select
                            value={statusInput}
                            onChange={(e) => setStatusInput(e.target.value as StatusRequestBuku)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                          >
                            <option value="MENUNGGU">MENUNGGU</option>
                            <option value="DISETUJUI">DISETUJUI PENGADAAN</option>
                            <option value="TERSEDIA">SUDAH TERSEDIA DI RAK</option>
                            <option value="DITOLAK">DITOLAK</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Catatan / Tanggapan Petugas (Ditampilkan ke Pemustaka):
                        </label>
                        <textarea
                          rows={2}
                          value={catatanInput}
                          onChange={(e) => setCatatanInput(e.target.value)}
                          placeholder="Tulis catatan tindak lanjut untuk pemustaka..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          onClick={() => handleSaveStatus(req.id)}
                          className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Simpan Keputusan</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Input Usulan Manual oleh Petugas/Admin */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-black text-slate-900">Catat Usulan Buku Baru</h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateManualRequest} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nama Pengusul *</label>
                  <input
                    type="text"
                    required
                    value={newNama}
                    onChange={(e) => setNewNama(e.target.value)}
                    placeholder="Nama Siswa / Guru"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">NIS / NIP / Identitas</label>
                  <input
                    type="text"
                    value={newIdentitas}
                    onChange={(e) => setNewIdentitas(e.target.value)}
                    placeholder="Contoh: 24001"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori Pemustaka</label>
                  <select
                    value={newJenis}
                    onChange={(e) => setNewJenis(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Siswa">Siswa</option>
                    <option value="Guru">Guru</option>
                    <option value="Tenaga Kependidikan">Tendik</option>
                    <option value="Umum">Umum</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kelas / Jabatan</label>
                  <input
                    type="text"
                    value={newKelas}
                    onChange={(e) => setNewKelas(e.target.value)}
                    placeholder="Contoh: XI MIPA 1 / Guru Biologi"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Buku yang Diusulkan *</label>
                <input
                  type="text"
                  required
                  value={newJudul}
                  onChange={(e) => setNewJudul(e.target.value)}
                  placeholder="Masukkan judul lengkap buku"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pengarang / Penulis</label>
                  <input
                    type="text"
                    value={newPengarang}
                    onChange={(e) => setNewPengarang(e.target.value)}
                    placeholder="Nama penulis"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Penerbit</label>
                  <input
                    type="text"
                    value={newPenerbit}
                    onChange={(e) => setNewPenerbit(e.target.value)}
                    placeholder="Nama penerbit"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategori Koleksi</label>
                <select
                  value={newKategori}
                  onChange={(e) => setNewKategori(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                >
                  {REQUEST_BUKU_KATEGORI_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  <option value={REQUEST_BUKU_KATEGORI_LAINNYA}>
                    Lainnya (ketik sendiri)
                  </option>
                </select>
                {newKategori === REQUEST_BUKU_KATEGORI_LAINNYA && (
                  <input
                    type="text"
                    required
                    value={newKategoriCustom}
                    onChange={(e) => setNewKategoriCustom(e.target.value)}
                    placeholder="Ketik kategori buku sendiri..."
                    className="mt-2 w-full px-3 py-2 rounded-xl border border-blue-400"
                  />
                )}
              </div>
              <BookRequestCoverField
                value={newCoverUrl}
                onChange={setNewCoverUrl}
              />
              <div>
                <label className="block font-bold text-slate-700 mb-1">Alasan / Kebutuhan Pengadaan</label>
                <textarea
                  rows={2}
                  value={newAlasan}
                  onChange={(e) => setNewAlasan(e.target.value)}
                  placeholder="Alasan mengusulkan buku ini..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-md cursor-pointer"
                >
                  Simpan Usulan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
