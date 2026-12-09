import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Barcode as BarcodeIcon,
  CheckCircle2,
  AlertTriangle,
  Search,
  FileSpreadsheet,
  Printer,
  Trash2,
  RefreshCw,
  BookOpen,
  Layers,
  X,
  Check,
  ShieldCheck,
  Camera,
} from 'lucide-react';
import { DatabaseState, db } from '../services/db';
import { Eksemplar, KondisiBuku } from '../types';
import { exportToExcel, exportToCSV } from '../utils/exportImport';
import { voiceNotifier } from '../utils/voiceNotifier';
import { HorizontalSubmenuBar } from '../components/HorizontalSubmenuBar';
import { CameraBarcodeScannerModal } from '../components/CameraBarcodeScannerModal';

interface StockOpnameRecord {
  barcode: string;
  scannedAt: string;
  kondisiScan: KondisiBuku;
  catatan?: string;
}

const OPNAME_STORAGE_KEY = 'siperpus_stock_opname_session_v1';

interface StockOpnameViewProps {
  dbState: DatabaseState;
}

export const StockOpnameView: React.FC<StockOpnameViewProps> = ({ dbState }) => {
  const { buku, eksemplar, rak, pengarang } = dbState;

  const [scannedList, setScannedList] = useState<StockOpnameRecord[]>(() => {
    try {
      const saved = localStorage.getItem(OPNAME_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [scanInput, setScanInput] = useState('');
  const [scanKondisi, setScanKondisi] = useState<KondisiBuku>('BAIK');
  const [filterTab, setFilterTab] = useState<'SCANNED' | 'UNSCANNED_TERSEDIA' | 'DIPINJAM' | 'ALL'>('SCANNED');
  const [filterRak, setFilterRak] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const scanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(OPNAME_STORAGE_KEY, JSON.stringify(scannedList));
    } catch {}
  }, [scannedList]);

  const scannedSet = useMemo(() => {
    const s = new Set<string>();
    scannedList.forEach((r) => s.add(r.barcode.toUpperCase()));
    return s;
  }, [scannedList]);

  const processBarcodeScan = (rawCode: string) => {
    const raw = rawCode.trim().toUpperCase();
    if (!raw) return;

    const matchedEx = eksemplar.find(
      (ex) => ex.barcode.toUpperCase() === raw || ex.nomorInduk.toUpperCase() === raw || ex.id.toUpperCase() === raw
    );

    if (!matchedEx) {
      const msg = `Kode Barcode "${raw}" tidak terdaftar dalam database eksemplar.`;
      setFeedbackMsg({ type: 'error', text: msg });
      voiceNotifier.notify({
        type: 'warning',
        title: 'Barcode Tidak Dikenali',
        message: msg,
      });
      setScanInput('');
      scanInputRef.current?.focus();
      return;
    }

    const book = buku.find((b) => b.id === matchedEx.bukuId);
    const alreadyScanned = scannedSet.has(matchedEx.barcode.toUpperCase());

    const newRecord: StockOpnameRecord = {
      barcode: matchedEx.barcode,
      scannedAt: new Date().toISOString(),
      kondisiScan: scanKondisi,
    };

    setScannedList((prev) => [
      newRecord,
      ...prev.filter((r) => r.barcode.toUpperCase() !== matchedEx.barcode.toUpperCase()),
    ]);

    if (matchedEx.kondisi !== scanKondisi) {
      db.updateExemplar(matchedEx.id, { kondisi: scanKondisi });
    }

    const msg = `${alreadyScanned ? '[Pindai Ulang]' : '[Tercatat di Rak]'} ${matchedEx.barcode} — "${
      book?.judul || 'Buku'
    }" (Kondisi: ${scanKondisi})`;
    setFeedbackMsg({ type: 'success', text: msg });
    setScanInput('');
    scanInputRef.current?.focus();
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processBarcodeScan(scanInput);
  };

  const handleResetSession = () => {
    setScannedList([]);
    localStorage.removeItem(OPNAME_STORAGE_KEY);
    setFeedbackMsg({
      type: 'warning',
      text: 'Sesi Stock Opname berhasil direset. Siap memulai pemindaian inventaris baru.',
    });
  };

  const handleMarkAllTersediaAsVerified = () => {
    const now = new Date().toISOString();
    const records: StockOpnameRecord[] = eksemplar
      .filter((e) => e.status === 'TERSEDIA')
      .map((e) => ({
        barcode: e.barcode,
        scannedAt: now,
        kondisiScan: e.kondisi || 'BAIK',
      }));
    setScannedList(records);
    setFeedbackMsg({
      type: 'success',
      text: `Seluruh ${records.length} eksemplar berstatus TERSEDIA telah ditandai terverifikasi di rak.`,
    });
  };

  // Statistics
  const totalEksemplar = eksemplar.length;
  const totalScanned = scannedSet.size;
  const totalBorrowed = eksemplar.filter((e) => e.status === 'DIPINJAM').length;
  const totalUnscannedAvailable = eksemplar.filter(
    (e) => e.status === 'TERSEDIA' && !scannedSet.has(e.barcode.toUpperCase())
  ).length;

  const displayedExemplars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eksemplar.filter((ex) => {
      if (filterRak !== 'ALL' && ex.rakId !== filterRak) return false;
      const isScanned = scannedSet.has(ex.barcode.toUpperCase());
      if (filterTab === 'SCANNED' && !isScanned) return false;
      if (filterTab === 'UNSCANNED_TERSEDIA' && (isScanned || ex.status !== 'TERSEDIA')) return false;
      if (filterTab === 'DIPINJAM' && ex.status !== 'DIPINJAM') return false;

      if (!q) return true;
      const book = buku.find((b) => b.id === ex.bukuId);
      return (
        ex.barcode.toLowerCase().includes(q) ||
        ex.nomorInduk.toLowerCase().includes(q) ||
        (book && book.judul.toLowerCase().includes(q))
      );
    });
  }, [eksemplar, buku, filterRak, filterTab, scannedSet, searchQuery]);

  const handleExportOpname = (format: 'xlsx' | 'csv') => {
    const headers = [
      'Kode Eksemplar / Barcode',
      'Judul Buku',
      'Pengarang',
      'Lokasi Rak',
      'Status Sistem',
      'Status Stock Opname',
      'Kondisi Fisik',
      'Waktu Pindai',
    ];
    const rows = eksemplar.map((ex) => {
      const book = buku.find((b) => b.id === ex.bukuId);
      const author = book ? pengarang.find((p) => p.id === book.pengarangId)?.nama || '-' : '-';
      const rakName = rak.find((r) => r.id === ex.rakId)?.namaRak || ex.rakId;
      const scanRec = scannedList.find((r) => r.barcode.toUpperCase() === ex.barcode.toUpperCase());
      const opnameStatus = scanRec
        ? 'DITEMUKAN DI RAK (TERVERIFIKASI)'
        : ex.status === 'DIPINJAM'
        ? 'SEDANG DIPINJAM ANGGOTA'
        : 'BELUM DIPINDAI / BELUM DITEMUKAN';

      return [
        ex.barcode,
        book?.judul || '-',
        author,
        rakName,
        ex.status,
        opnameStatus,
        scanRec?.kondisiScan || ex.kondisi,
        scanRec ? new Date(scanRec.scannedAt).toLocaleString('id-ID') : '-',
      ];
    });

    const filename = `Laporan_Stock_Opname_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Stock Opname', headers, data: rows }]);
    } else {
      exportToCSV(filename, headers, rows);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Eksemplar Terdaftar</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{totalEksemplar.toLocaleString('id-ID')}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Dari {buku.length} judul koleksi buku</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">Sudah Dipindai (Ada di Rak)</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{totalScanned.toLocaleString('id-ID')}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">
            {totalEksemplar > 0 ? Math.round((totalScanned / totalEksemplar) * 100) : 0}% terverifikasi fisik
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-xs">
          <div className="text-[11px] font-bold text-amber-700 uppercase">Belum Dipindai (Status Tersedia)</div>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {totalUnscannedAvailable.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-amber-600 mt-0.5">Menunggu pemeriksaan rak</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-xs">
          <div className="text-[11px] font-bold text-blue-700 uppercase">Sedang Dipinjam Pemustaka</div>
          <div className="text-2xl font-black text-blue-700 mt-1">{totalBorrowed.toLocaleString('id-ID')}</div>
          <div className="text-[11px] text-blue-600 mt-0.5">Tercatat di sirkulasi aktif</div>
        </div>
      </div>

      {/* Scanner Box */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <BarcodeIcon className="w-4 h-4 text-blue-600" />
              <span>Pemindai Barcode Stock Opname (Inventarisasi Tahunan)</span>
            </h3>
            <p className="text-xs text-slate-500">
              Arahkan USB/Wireless Barcode Scanner ke label barcode buku di rak (otomatis menyimpan kondisi & waktu pindai)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Pindai barcode buku langsung menggunakan kamera HP atau Laptop"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Kamera</span>
            </button>
            <button
              type="button"
              onClick={handleMarkAllTersediaAsVerified}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Verifikasi cepat seluruh eksemplar berstatus TERSEDIA"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Verifikasi Semua Rak</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportOpname('xlsx')}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Unduh Berita Acara (Excel)</span>
            </button>
            <button
              type="button"
              onClick={handleResetSession}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Sesi</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleScanSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 relative">
            <BarcodeIcon className="w-4 h-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan atau ketik Kode Eksemplar (contoh: EXP-000001) lalu tekan Enter..."
              className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-blue-600"
              autoFocus
            />
            {scanInput && (
              <button
                type="button"
                onClick={() => setScanInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <select
              value={scanKondisi}
              onChange={(e) => setScanKondisi(e.target.value as KondisiBuku)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
            >
              <option value="BAIK">Kondisi Fisik: BAIK</option>
              <option value="RUSAK RINGAN">Kondisi: RUSAK RINGAN</option>
              <option value="RUSAK BERAT">Kondisi: RUSAK BERAT</option>
              <option value="HILANG">Kondisi: HILANG</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Catat Scan</span>
            </button>
          </div>
        </form>

        {feedbackMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : feedbackMsg.type === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <span>{feedbackMsg.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Filter Tabs & Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <HorizontalSubmenuBar ariaLabel="Submenu Stock Opname" className="flex-1">
            <button
              type="button"
              onClick={() => setFilterTab('SCANNED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                filterTab === 'SCANNED'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Sudah Dipindai ({totalScanned})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('UNSCANNED_TERSEDIA')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                filterTab === 'UNSCANNED_TERSEDIA'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Belum Dipindai ({totalUnscannedAvailable})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('DIPINJAM')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                filterTab === 'DIPINJAM'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Sedang Dipinjam ({totalBorrowed})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                filterTab === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Semua Eksemplar ({totalEksemplar})
            </button>
          </HorizontalSubmenuBar>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari barcode / judul..."
                className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={filterRak}
              onChange={(e) => setFilterRak(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs max-w-[180px]"
            >
              <option value="ALL">Semua Lokasi Rak</option>
              {rak.slice(0, 60).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.namaRak}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[480px]">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold sticky top-0">
              <tr>
                <th className="py-2.5 px-3">Barcode / No. Inventaris</th>
                <th className="py-2.5 px-3">Judul Buku</th>
                <th className="py-2.5 px-3">Lokasi Rak</th>
                <th className="py-2.5 px-3">Status Sirkulasi</th>
                <th className="py-2.5 px-3">Kondisi Fisik</th>
                <th className="py-2.5 px-3">Status Stock Opname</th>
                <th className="py-2.5 px-3 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedExemplars.slice(0, 150).map((ex) => {
                const book = buku.find((b) => b.id === ex.bukuId);
                const rakObj = rak.find((r) => r.id === ex.rakId);
                const scanRec = scannedList.find((r) => r.barcode.toUpperCase() === ex.barcode.toUpperCase());

                return (
                  <tr key={ex.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{ex.barcode}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{book?.judul || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{rakObj?.namaRak || ex.rakId}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ex.status === 'TERSEDIA'
                            ? 'bg-emerald-50 text-emerald-700'
                            : ex.status === 'DIPINJAM'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{scanRec?.kondisiScan || ex.kondisi}</td>
                    <td className="py-2.5 px-3">
                      {scanRec ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Terverifikasi ({new Date(scanRec.scannedAt).toLocaleTimeString('id-ID')})</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Belum Dipindai</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {!scanRec ? (
                        <button
                          type="button"
                          onClick={() => {
                            setScannedList((prev) => [
                              {
                                barcode: ex.barcode,
                                scannedAt: new Date().toISOString(),
                                kondisiScan: ex.kondisi || 'BAIK',
                              },
                              ...prev,
                            ]);
                          }}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                        >
                          Tandai Ada di Rak
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setScannedList((prev) =>
                              prev.filter((r) => r.barcode.toUpperCase() !== ex.barcode.toUpperCase())
                            )
                          }
                          className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded text-[10px] font-semibold cursor-pointer"
                        >
                          Batalkan
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

              {displayedExemplars.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Tidak ada eksemplar pada kategori filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CameraBarcodeScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScanSuccess={(code) => processBarcodeScan(code)}
        title="Scan Barcode Stock Opname"
        subtitle="Mode pindai berkelanjutan — arahkan ke barcode buku di rak satu per satu"
        continuous={true}
      />
    </div>
  );
};
