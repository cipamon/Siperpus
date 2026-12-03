import React, { useState } from 'react';
import {
  Barcode as BarcodeIcon,
  Printer,
  Copy,
  CheckSquare,
  Square,
  Search,
  BookOpen,
  Filter,
  X,
} from 'lucide-react';
import { DatabaseState } from '../services/db';
import { BarcodeRenderer, BookLabel } from '../components/BarcodeRenderer';
import { Eksemplar } from '../types';

interface BarcodeLabelViewProps {
  dbState: DatabaseState;
}

export const BarcodeLabelView: React.FC<BarcodeLabelViewProps> = ({ dbState }) => {
  const { eksemplar, buku, pengarang, rak, settings } = dbState;

  const [mode, setMode] = useState<'label' | 'barcode'>('label');
  const [selectedExemplarIds, setSelectedExemplarIds] = useState<string[]>(
    eksemplar.slice(0, 8).map((e) => e.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBukuId, setFilterBukuId] = useState('');

  const filteredExemplars = eksemplar.filter((e) => {
    const book = buku.find((b) => b.id === e.bukuId);
    const matchQuery =
      e.barcode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (book && book.judul.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchBuku = !filterBukuId || e.bukuId === filterBukuId;
    return matchQuery && matchBuku;
  });

  const handleToggleSelect = (id: string) => {
    if (selectedExemplarIds.includes(id)) {
      setSelectedExemplarIds(selectedExemplarIds.filter((item) => item !== id));
    } else {
      setSelectedExemplarIds([...selectedExemplarIds, id]);
    }
  };

  const handleSelectAll = () => {
    if (selectedExemplarIds.length === filteredExemplars.length) {
      setSelectedExemplarIds([]);
    } else {
      setSelectedExemplarIds(filteredExemplars.map((e) => e.id));
    }
  };

  const selectedItems = eksemplar.filter((e) => selectedExemplarIds.includes(e.id));

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Pencetakan Barcode & Label Punggung Buku (Call Number)</h2>
          <p className="text-xs text-slate-500">
            Standar DDC perpustakaan sekolah: DDC + 3 huruf pengarang + 1 huruf judul + barcode
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              onClick={() => setMode('label')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                mode === 'label' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Label Buku Lengkap (Call Number)
            </button>
            <button
              onClick={() => setMode('barcode')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                mode === 'barcode' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hanya Barcode Eksemplar
            </button>
          </div>

          <button
            onClick={() => window.print()}
            disabled={selectedItems.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak {selectedItems.length} Label</span>
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari barcode eksemplar atau judul buku..."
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
            value={filterBukuId}
            onChange={(e) => setFilterBukuId(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500 max-w-[200px]"
          >
            <option value="">Semua Judul Buku</option>
            {buku.map((b) => (
              <option key={b.id} value={b.id}>
                {b.judul}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleSelectAll}
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
        >
          {selectedExemplarIds.length === filteredExemplars.length ? (
            <>
              <CheckSquare className="w-4 h-4 text-blue-600" />
              <span>Batal Pilih Semua</span>
            </>
          ) : (
            <>
              <Square className="w-4 h-4 text-slate-400" />
              <span>Pilih Semua ({filteredExemplars.length})</span>
            </>
          )}
        </button>
      </div>

      {/* Checkbox item picker chips */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs no-print">
        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
          Pilih Eksemplar yang Akan Dicetak ({selectedItems.length} terpilih):
        </p>
        <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
          {filteredExemplars.map((ex) => {
            const isSelected = selectedExemplarIds.includes(ex.id);
            const b = buku.find((item) => item.id === ex.bukuId);

            return (
              <button
                key={ex.id}
                onClick={() => handleToggleSelect(ex.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-all text-left flex items-center gap-2 ${
                  isSelected
                    ? 'bg-blue-50 border-blue-400 text-blue-900 font-bold'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] ${isSelected ? 'bg-blue-600 text-white' : 'border border-slate-400'}`}>
                  {isSelected && '✓'}
                </span>
                <span>{ex.barcode}</span>
                <span className="text-[10px] text-slate-400 font-sans truncate max-w-[120px]">({b?.judul})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Printable Sheet Grid (Live preview on screen, prints cleanly on paper) */}
      <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200 shadow-inner print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="text-center mb-4 no-print">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Lembar Preview Cetak (A4 Layout)
          </span>
        </div>

        <div
          id="printable-area"
          className="bg-white p-6 rounded-xl border border-slate-300 shadow-md min-h-[500px] flex flex-wrap gap-4 items-start justify-start print:border-none print:shadow-none print:p-0"
        >
          {selectedItems.map((ex) => {
            const book = buku.find((b) => b.id === ex.bukuId);
            const author = pengarang.find((p) => p.id === book?.pengarangId)?.nama || 'Anonim';
            const rakItem = rak.find((r) => r.id === ex.rakId);

            if (mode === 'label') {
              return (
                <BookLabel
                  key={ex.id}
                  bukuJudul={book?.judul || 'Judul Buku'}
                  pengarangNama={author}
                  ddc={book?.klasifikasiDdc || '000'}
                  barcode={ex.barcode}
                  nomorInduk={ex.nomorInduk}
                  lokasiRak={rakItem?.namaRak || 'Rak Perpustakaan'}
                />
              );
            }

            // Mode barcode only
            return (
              <div
                key={ex.id}
                className="w-48 p-2.5 bg-white border border-slate-800 rounded-md text-center text-xs flex flex-col items-center justify-center print:border-black print:break-inside-avoid"
              >
                <div className="text-[9px] font-bold text-blue-900 uppercase">PERPUSTAKAAN SMASA KUDUS</div>
                <BarcodeRenderer value={ex.barcode} width={1.3} height={32} fontSize={9} />
                <div className="text-[8px] text-slate-600 truncate max-w-[170px] mt-0.5">{book?.judul}</div>
              </div>
            );
          })}

          {selectedItems.length === 0 && (
            <div className="w-full py-16 text-center text-slate-400 text-xs font-medium">
              Tidak ada eksemplar yang dipilih. Silakan centang eksemplar pada daftar di atas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
