import React, { useState, useMemo, useEffect } from 'react';
import {
  Barcode as BarcodeIcon,
  Printer,
  CheckSquare,
  Square,
  Search,
  BookOpen,
  FileText,
  X,
  Download,
  Image as ImageIcon,
} from 'lucide-react';
import { DatabaseState } from '../services/db';
import {
  BarcodeRenderer,
  BookLabel,
  KartuInventarisBuku,
} from '../components/BarcodeRenderer';
import {
  downloadBarcodeLabelSheetPng,
  downloadBarcodeLabelSheetPdf,
  printBarcodeLabelSheetIdentical,
  BarcodeLabelSheetItem,
} from '../utils/documentParityPrint';
import { Buku, Pengarang, Rak } from '../types';

interface BarcodeLabelViewProps {
  dbState: DatabaseState;
}

export const BarcodeLabelView: React.FC<BarcodeLabelViewProps> = ({ dbState }) => {
  const { eksemplar, buku, pengarang, rak, settings } = dbState;

  const [mode, setMode] = useState<'label' | 'barcode' | 'kartu_inventaris'>('label');
  const [selectedExemplarIds, setSelectedExemplarIds] = useState<string[]>(
    eksemplar.slice(0, 8).map((e) => e.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBukuId, setFilterBukuId] = useState('');
  const [pickerLimit, setPickerLimit] = useState(60);

  // Pengaturan khusus Kartu Inventaris / Kartu Buku
  const [kartuFillMode, setKartuFillMode] = useState<'terisi' | 'blangko'>('terisi');
  const [kartuPaperColor, setKartuPaperColor] = useState<'blue' | 'white'>('blue');
  const [kartuCardSize, setKartuCardSize] = useState<'standar' | 'besar'>('standar');
  const [kartuBlankCount, setKartuBlankCount] = useState<number>(4);

  const bukuMap = useMemo(() => {
    const m = new Map<string, Buku>();
    for (const b of buku) m.set(b.id, b);
    return m;
  }, [buku]);

  const pengarangMap = useMemo(() => {
    const m = new Map<string, Pengarang>();
    for (const p of pengarang) m.set(p.id, p);
    return m;
  }, [pengarang]);

  const rakMap = useMemo(() => {
    const m = new Map<string, Rak>();
    for (const r of rak) m.set(r.id, r);
    return m;
  }, [rak]);

  const selectedExemplarIdSet = useMemo(
    () => new Set(selectedExemplarIds),
    [selectedExemplarIds]
  );

  useEffect(() => {
    setPickerLimit(60);
  }, [searchQuery, filterBukuId]);

  const filteredExemplars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eksemplar.filter((e) => {
      const book = bukuMap.get(e.bukuId);
      const matchQuery =
        !q ||
        e.barcode.toLowerCase().includes(q) ||
        (e.nomorInduk && e.nomorInduk.toLowerCase().includes(q)) ||
        (book && book.judul.toLowerCase().includes(q));
      const matchBuku = !filterBukuId || e.bukuId === filterBukuId;
      return matchQuery && matchBuku;
    });
  }, [eksemplar, bukuMap, searchQuery, filterBukuId]);

  const allFilteredSelected =
    filteredExemplars.length > 0 &&
    filteredExemplars.every((e) => selectedExemplarIdSet.has(e.id));

  const handleToggleSelect = (id: string) => {
    if (selectedExemplarIdSet.has(id)) {
      setSelectedExemplarIds((prev) => prev.filter((item) => item !== id));
    } else {
      setSelectedExemplarIds((prev) => [...prev, id]);
    }
  };

  const handleSelectAll = () => {
    const filteredIds = filteredExemplars.map((e) => e.id);
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedExemplarIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedExemplarIds((prev) => {
        const merged = new Set(prev);
        filteredIds.forEach((id) => merged.add(id));
        return Array.from(merged);
      });
    }
  };

  const selectedItems = useMemo(
    () => eksemplar.filter((e) => selectedExemplarIdSet.has(e.id)),
    [eksemplar, selectedExemplarIdSet]
  );

  const isBlankKartuMode = mode === 'kartu_inventaris' && kartuFillMode === 'blangko';
  const totalPrintCount = isBlankKartuMode ? kartuBlankCount : selectedItems.length;

  const buildSheetParams = () => {
    const sheetItems: BarcodeLabelSheetItem[] = selectedItems.map((ex) => {
      const book = bukuMap.get(ex.bukuId);
      const author = (book?.pengarangId && pengarangMap.get(book.pengarangId)?.nama) || 'Anonim';
      const rakItem = ex.rakId ? rakMap.get(ex.rakId) : undefined;
      return {
        id: ex.id,
        barcode: ex.barcode,
        nomorInduk: ex.nomorInduk || ex.barcode,
        bukuJudul: book?.judul || 'Judul Buku',
        pengarangNama: author,
        ddc: book?.klasifikasiDdc || '000',
        lokasiRak: rakItem?.namaRak || 'Rak Perpustakaan',
      };
    });
    return {
      mode,
      items: sheetItems,
      namaSekolah: settings.namaSekolah || 'SMA NEGERI 1 KUDUS',
      kartuFillMode,
      kartuPaperColor,
      kartuCardSize,
      kartuBlankCount,
    };
  };

  const handlePrint = () => {
    printBarcodeLabelSheetIdentical(buildSheetParams());
  };

  const handleDownloadPdf = () => {
    downloadBarcodeLabelSheetPdf(buildSheetParams());
  };

  const handleDownloadPng = () => {
    downloadBarcodeLabelSheetPng(buildSheetParams());
  };

  return (
    <div className="space-y-5">
      {/* Top action bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Pencetakan Barcode, Label Punggung &amp; Kartu Inventaris Buku
          </h2>
          <p className="text-xs text-slate-500">
            Cetak label punggung standar DDC, barcode eksemplar, serta Kartu Inventaris / Kartu Buku Perpustakaan {settings.namaSekolah || 'SMA Negeri 1 Kudus'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setMode('label')}
              className={`px-3 py-2 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                mode === 'label'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Label Buku (Call Number)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('barcode')}
              className={`px-3 py-2 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                mode === 'barcode'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
            >
              <BarcodeIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Hanya Barcode</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('kartu_inventaris')}
              className={`px-3 py-2 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                mode === 'kartu_inventaris'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Kartu Inventaris Buku</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={totalPrintCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              title="Unduh lembar persis sama dengan hasil cetak (PNG)"
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Unduh PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={totalPrintCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              title="Unduh lembar persis sama dengan hasil cetak (PDF A4)"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Unduh PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={totalPrintCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>
                Cetak {totalPrintCount}{' '}
                {mode === 'kartu_inventaris'
                  ? 'Kartu'
                  : mode === 'barcode'
                  ? 'Barcode'
                  : 'Label'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Pengaturan Khusus Kartu Inventaris Buku */}
      {mode === 'kartu_inventaris' && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {/* Isian Kartu */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 whitespace-nowrap">Isian Kartu:</span>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setKartuFillMode('terisi')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    kartuFillMode === 'terisi'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Otomatis Data Buku
                </button>
                <button
                  type="button"
                  onClick={() => setKartuFillMode('blangko')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    kartuFillMode === 'blangko'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Blangko Kosong
                </button>
              </div>
            </div>

            {/* Warna Latar */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 whitespace-nowrap">Warna Kertas:</span>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setKartuPaperColor('blue')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    kartuPaperColor === 'blue'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="w-3 h-3 rounded-sm bg-[#bde6fc] border border-sky-400 shrink-0" />
                  <span>Biru Muda (Asli)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setKartuPaperColor('white')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    kartuPaperColor === 'white'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="w-3 h-3 rounded-sm bg-white border border-slate-300 shrink-0" />
                  <span>Putih (Hemat Tinta)</span>
                </button>
              </div>
            </div>

            {/* Ukuran Kartu */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 whitespace-nowrap">Ukuran:</span>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setKartuCardSize('standar')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    kartuCardSize === 'standar'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standar (7,5 × 12,5 cm)
                </button>
                <button
                  type="button"
                  onClick={() => setKartuCardSize('besar')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    kartuCardSize === 'besar'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Besar (9 × 14 cm)
                </button>
              </div>
            </div>

            {/* Jumlah Blangko (khusus mode blangko kosong) */}
            {kartuFillMode === 'blangko' && (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 whitespace-nowrap">Jumlah Blangko:</span>
                <select
                  aria-label="Jumlah Blangko Kartu Inventaris"
                  value={kartuBlankCount}
                  onChange={(e) => setKartuBlankCount(Number(e.target.value))}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-blue-500 cursor-pointer"
                >
                  {[2, 4, 6, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} Kartu
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter toolbar & Picker (disembunyikan saat mode blangko kosong) */}
      {!isBlankKartuMode && (
        <>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari barcode, nomor inventaris, atau judul buku..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-blue-500 focus:bg-white"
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
                aria-label="Filter Judul Buku"
                value={filterBukuId}
                onChange={(e) => setFilterBukuId(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-blue-500 max-w-[240px] cursor-pointer"
              >
                <option value="">Semua Judul Buku ({buku.length})</option>
                {buku.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.judul}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {allFilteredSelected ? (
                  <>
                    <CheckSquare className="w-4 h-4 text-blue-600" />
                    <span>Batal Pilih Semua ({filteredExemplars.length})</span>
                  </>
                ) : (
                  <>
                    <Square className="w-4 h-4 text-slate-400" />
                    <span>Pilih Semua ({filteredExemplars.length})</span>
                  </>
                )}
              </button>

              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedExemplarIds([])}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer whitespace-nowrap"
                >
                  Kosongkan ({selectedItems.length})
                </button>
              )}
            </div>
          </div>

          {/* Checkbox item picker chips */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 no-print">
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Pilih Eksemplar yang Akan Dicetak
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="font-mono tabular-nums text-blue-700">
                {selectedItems.length} terpilih
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="font-mono tabular-nums text-slate-500">
                {filteredExemplars.length} ditampilkan
              </span>
            </p>
            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
              {filteredExemplars.slice(0, pickerLimit).map((ex) => {
                const isSelected = selectedExemplarIdSet.has(ex.id);
                const b = bukuMap.get(ex.bukuId);

                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleToggleSelect(ex.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors text-left flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 border-blue-400 text-blue-900 font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] shrink-0 ${
                        isSelected ? 'bg-blue-600 text-white' : 'border border-slate-400'
                      }`}
                    >
                      {isSelected && '✓'}
                    </span>
                    <span className="tabular-nums">{ex.barcode}</span>
                    <span className="text-[10px] text-slate-400 font-sans truncate max-w-[140px]">
                      ({b?.judul || 'Judul Buku'})
                    </span>
                  </button>
                );
              })}
              {filteredExemplars.length > pickerLimit && (
                <button
                  type="button"
                  onClick={() => setPickerLimit((prev) => prev + 100)}
                  className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                >
                  + Muat {Math.min(100, filteredExemplars.length - pickerLimit)} lagi (dari{' '}
                  {filteredExemplars.length})
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Printable Sheet Grid (Live preview on screen, prints cleanly on paper) */}
      <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200 print:bg-white print:border-none print:p-0 print:m-0">
        <div className="text-center mb-4 no-print">
          <span className="text-xs font-semibold text-slate-500">
            Lembar Pratinjau Cetak (A4)
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="text-slate-800">
              {mode === 'kartu_inventaris'
                ? kartuFillMode === 'blangko'
                  ? `Kartu Inventaris Buku (Blangko Kosong — ${kartuBlankCount} kartu)`
                  : `Kartu Inventaris Buku (${selectedItems.length} eksemplar)`
                : mode === 'barcode'
                ? `Barcode Eksemplar (${selectedItems.length} eksemplar)`
                : `Label Punggung Buku (${selectedItems.length} eksemplar)`}
            </span>
          </span>
        </div>

        <div
          id="printable-area"
          data-print-paper="true"
          className="bg-white p-6 rounded-xl border border-slate-300 min-h-[500px] flex flex-wrap gap-4 items-start justify-start print:border-none print:shadow-none print:p-0 print-paper-preserve"
        >
          {isBlankKartuMode ? (
            Array.from({ length: kartuBlankCount }).map((_, idx) => (
              <KartuInventarisBuku
                key={`blank-inv-${idx}`}
                namaSekolah={settings.namaSekolah || 'SMA NEGERI 1 KUDUS'}
                isBlank={true}
                paperColor={kartuPaperColor}
                cardSize={kartuCardSize}
              />
            ))
          ) : (
            <>
              {selectedItems.map((ex) => {
                const book = bukuMap.get(ex.bukuId);
                const author =
                  (book?.pengarangId && pengarangMap.get(book.pengarangId)?.nama) || 'Anonim';
                const rakItem = ex.rakId ? rakMap.get(ex.rakId) : undefined;

                if (mode === 'kartu_inventaris') {
                  const pengarangCode = (
                    author
                      .replace(/^Prof\.|Dr\.|Drs\.|Dra\.|H\.|Hj\./gi, '')
                      .trim()
                      .slice(0, 3) || 'SMA'
                  ).toUpperCase();
                  const titleCode = ((book?.judul || '').trim().slice(0, 1) || 'b').toLowerCase();
                  const noBukuFormatted = `${book?.klasifikasiDdc || '000'} ${pengarangCode} ${titleCode}`;

                  return (
                    <KartuInventarisBuku
                      key={ex.id}
                      namaSekolah={settings.namaSekolah || 'SMA NEGERI 1 KUDUS'}
                      noInv={ex.nomorInduk || ex.barcode}
                      noBuku={noBukuFormatted}
                      pengarangNama={author}
                      bukuJudul={book?.judul || ''}
                      isBlank={false}
                      paperColor={kartuPaperColor}
                      cardSize={kartuCardSize}
                    />
                  );
                }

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
                    <div className="text-[9px] font-bold text-blue-900 uppercase">
                      PERPUSTAKAAN SMASA KUDUS
                    </div>
                    <BarcodeRenderer value={ex.barcode} width={1.3} height={32} fontSize={9} />
                    <div className="text-[8px] text-slate-600 truncate max-w-[170px] mt-0.5">
                      {book?.judul}
                    </div>
                  </div>
                );
              })}

              {selectedItems.length === 0 && (
                <div className="w-full py-16 text-center text-slate-400 text-xs font-medium">
                  Tidak ada eksemplar yang dipilih. Silakan centang eksemplar pada daftar di atas.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
