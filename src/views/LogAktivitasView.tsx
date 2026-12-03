import React, { useState } from 'react';
import { FileText, Search, Filter, Shield, FileSpreadsheet, Download, X } from 'lucide-react';
import { DatabaseState } from '../services/db';
import { exportToExcel, exportToCSV } from '../utils/exportImport';

interface LogAktivitasViewProps {
  dbState: DatabaseState;
}

export const LogAktivitasView: React.FC<LogAktivitasViewProps> = ({ dbState }) => {
  const { logs } = dbState;
  const [searchQuery, setSearchQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  const filteredLogs = logs.filter((l) => {
    const matchQ =
      l.aktivitas.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.keterangan.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.idData && l.idData.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchMod = !moduleFilter || l.modul === moduleFilter;
    return matchQ && matchMod;
  });

  const handleExportLogs = (format: 'xlsx' | 'csv') => {
    const headers = ['ID Log', 'Waktu (Timestamp)', 'Nama Pengguna', 'Role', 'Modul', 'Aktivitas', 'ID Data', 'Keterangan'];
    const data = filteredLogs.map((l) => [
      l.id,
      new Date(l.timestamp).toLocaleString('id-ID'),
      l.userName,
      l.role,
      l.modul,
      l.aktivitas,
      l.idData || '-',
      l.keterangan,
    ]);
    const filename = `Log_Aktivitas_SMASA_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      exportToExcel(filename, [{ sheetName: 'Log Aktivitas', headers, data }]);
    } else {
      exportToCSV(filename, headers, data);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Audit Trail & Log Aktivitas Sistem</h2>
          <p className="text-xs text-slate-500">
            Merekam seluruh jejak perubahan data, sirkulasi buku, pembayaran denda, dan otentikasi pengguna secara realtime.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportLogs('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Unduh Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportLogs('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh CSV (.csv)</span>
          </button>
        </div>
      </div>

      {/* Toolbar filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari aktivitas, nama pengguna, atau keterangan log..."
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-blue-500"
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
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500"
        >
          <option value="">Semua Modul</option>
          <option value="SIRKULASI">SIRKULASI</option>
          <option value="KOLEKSI">KOLEKSI</option>
          <option value="ANGGOTA">ANGGOTA</option>
          <option value="DENDA">DENDA</option>
          <option value="KUNJUNGAN">KUNJUNGAN</option>
          <option value="AUTH">AUTH</option>
          <option value="PENGATURAN">PENGATURAN</option>
          <option value="DATABASE">DATABASE</option>
        </select>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
            <tr>
              <th className="py-3 px-4">Waktu (Timestamp)</th>
              <th className="py-3 px-3">Pengguna & Role</th>
              <th className="py-3 px-3">Modul</th>
              <th className="py-3 px-3">Aktivitas</th>
              <th className="py-3 px-3">Keterangan / Rincian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLogs.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50 font-mono text-[11px]">
                <td className="py-3 px-4 text-slate-500">
                  {new Date(l.timestamp).toLocaleString('id-ID')}
                </td>
                <td className="py-3 px-3">
                  <div className="font-bold text-slate-900 font-sans">{l.userName}</div>
                  <div className="text-[10px] text-slate-400">[{l.role}]</div>
                </td>
                <td className="py-3 px-3">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                    {l.modul}
                  </span>
                </td>
                <td className="py-3 px-3 font-bold text-blue-900">
                  {l.aktivitas}
                </td>
                <td className="py-3 px-3 font-sans text-slate-700">
                  {l.keterangan}
                  {l.idData && <span className="ml-1 text-slate-400 font-mono text-[10px]">({l.idData})</span>}
                </td>
              </tr>
            ))}

            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400 text-xs font-sans">
                  Tidak ada catatan log aktivitas yang sesuai.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
