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
  ChevronDown,
  ChevronUp,
  Layers,
  Scissors,
  Sparkles,
  Check,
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
  renderBarcodeLabelSheetPages,
  BarcodeLabelSheetItem,
} from '../utils/documentParityPrint';
import {
  PRINT_PAPER_PRESETS,
  PrintPaperCategory,
  getDefaultPaperPresetId,
  getPaperPresetById,
  resolvePaperLayout,
} from '../utils/printPaperPresets';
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

  // Pengaturan Kertas Cetak & Stiker Siap Pakai
  const [paperPresetId, setPaperPresetId] = useState<string>(getDefaultPaperPresetId('label'));
  const [paperCategoryFilter, setPaperCategoryFilter] = useState<'ALL' | PrintPaperCategory>('ALL');
  const [showCutLines, setShowCutLines] = useState<boolean>(true);
  const [startOffset, setStartOffset] = useState<number>(0);
  const [isPaperPanelCollapsed, setIsPaperPanelCollapsed] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<'sheet' | 'cards'>('sheet');

  // Pengaturan khusus Kartu Inventaris / Kartu Buku
  const [kartuFillMode, setKartuFillMode] = useState<'terisi' | 'blangko'>('terisi');
  const [kartuPaperColor, setKartuPaperColor] = useState<'blue' | 'white'>('blue');
  const [kartuCardSize, setKartuCardSize] = useState<'standar' | 'besar'>('standar');
  const [kartuBlankCount, setKartuBlankCount] = useState<number>(4);
  const [isKartuSettingsCollapsed, setIsKartuSettingsCollapsed] = useState(false);
  const [isPickerCollapsed, setIsPickerCollapsed] = useState(false);

  const activePreset = useMemo(
    () => getPaperPresetById(paperPresetId, mode),
    [paperPresetId, mode]
  );

  const activeLayout = useMemo(
    () => resolvePaperLayout(activePreset, mode, kartuCardSize),
    [activePreset, mode, kartuCardSize]
  );

  // Daftar preset kertas yang cocok untuk mode aktif
  const modeCompatiblePresets = useMemo(
    () => PRINT_PAPER_PRESETS.filter((p) => p.recommendedFor.includes(mode)),
    [mode]
  );

  const filteredPaperPresets = useMemo(() => {
    if (paperCategoryFilter === 'ALL') return modeCompatiblePresets;
    return modeCompatiblePresets.filter((p) => p.category === paperCategoryFilter);
  }, [modeCompatiblePresets, paperCategoryFilter]);

  const availableCategories = useMemo(() => {
    const set = new Set<PrintPaperCategory>();
    modeCompatiblePresets.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [modeCompatiblePresets]);

  // Saat berpindah mode (Label / Barcode / Kartu Inventaris), pilih otomatis kertas default yang cocok
  const handleChangeMode = (nextMode: 'label' | 'barcode' | 'kartu_inventaris') => {
    setMode(nextMode);
    setPaperCategoryFilter('ALL');
    const current = PRINT_PAPER_PRESETS.find((p) => p.id === paperPresetId);
    if (!current || !current.recommendedFor.includes(nextMode)) {
      const nextPreset = getPaperPresetById(getDefaultPaperPresetId(nextMode), nextMode);
      setPaperPresetId(nextPreset.id);
      setShowCutLines(nextPreset.defaultCutLines);
      setStartOffset(0);
    }
  };

  const handleSelectPaperPreset = (presetId: string) => {
    const preset = getPaperPresetById(presetId, mode);
    setPaperPresetId(preset.id);
    setShowCutLines(preset.defaultCutLines);
    const nextLayout = resolvePaperLayout(preset, mode, kartuCardSize);
    if (startOffset >= nextLayout.perPage) {
      setStartOffset(0);
    }
  };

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
  const totalPagesNeeded =
    totalPrintCount > 0
      ? Math.ceil((totalPrintCount + Math.min(startOffset, Math.max(0, activeLayout.perPage - 1))) / activeLayout.perPage)
      : 0;

  const sheetParams = useMemo(() => {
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
      paperPresetId: activePreset.id,
      showCutLines,
      startOffset,
    };
  }, [
    selectedItems,
    bukuMap,
    pengarangMap,
    rakMap,
    mode,
    settings.namaSekolah,
    kartuFillMode,
    kartuPaperColor,
    kartuCardSize,
    kartuBlankCount,
    activePreset.id,
    showCutLines,
    startOffset,
  ]);

  // Live WYSIWYG Sheet Preview (persis 100% sama dengan hasil Cetak, PDF, dan PNG)
  const [previewSheetUrls, setPreviewSheetUrls] = useState<string[]>([]);
  const [activePreviewPage, setActivePreviewPage] = useState(0);

  useEffect(() => {
    if (previewStyle !== 'sheet' || totalPrintCount === 0) {
      setPreviewSheetUrls([]);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const urls = renderBarcodeLabelSheetPages(sheetParams);
        setPreviewSheetUrls(urls);
        setActivePreviewPage((prev) => (prev >= urls.length ? 0 : prev));
      } catch {
        setPreviewSheetUrls([]);
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [sheetParams, previewStyle, totalPrintCount]);

  const handlePrint = () => {
    printBarcodeLabelSheetIdentical(sheetParams);
  };

  const handleDownloadPdf = () => {
    downloadBarcodeLabelSheetPdf(sheetParams);
  };

  const handleDownloadPng = () => {
    downloadBarcodeLabelSheetPng(sheetParams);
  };

  const categoryTabLabel = (cat: PrintPaperCategory) => {
    if (cat === 'lembaran') return 'Kertas A4 / F4 / A5';
    if (cat === 'stiker_potong') return 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)';
    if (cat === 'stiker_utuh') return 'Stiker Utuh A4 / F4';
    return 'Thermal Roll';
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
            Pilih kertas A4, F4/Folio, stiker potong siap tempel (Tom &amp; Jerry / Die-Cut), atau thermal roll — hasil cetak, PDF &amp; PNG 100% presisi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => handleChangeMode('label')}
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
              onClick={() => handleChangeMode('barcode')}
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
              onClick={() => handleChangeMode('kartu_inventaris')}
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
              title={`Unduh lembar PNG (${activePreset.shortName})`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Unduh PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={totalPrintCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              title={`Unduh PDF ukuran asli ${activePreset.paperWidthMm} × ${activePreset.paperHeightMm} mm`}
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

      {/* PANEL PENGATURAN KERTAS CETAK & STIKER SIAP PAKAI (A4, F4, TOM & JERRY, DIE-CUT, THERMAL) */}
      <div className="bg-white rounded-xl border border-slate-200 no-print overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 whitespace-nowrap">
              <Layers className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Kertas Cetak &amp; Jenis Stiker</span>
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-blue-700 truncate">
              {activePreset.shortName}
            </span>
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              ({activeLayout.cols}×{activeLayout.rows} = {activeLayout.perPage}/lembar · {activeLayout.itemWidthMm}×{activeLayout.itemHeightMm} mm)
            </span>
            {totalPagesNeeded > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
                {totalPagesNeeded} Lembar
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsPaperPanelCollapsed((prev) => !prev)}
            aria-expanded={!isPaperPanelCollapsed}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
          >
            {isPaperPanelCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Ubah Kertas</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Ciutkan</span>
              </>
            )}
          </button>
        </div>

        {!isPaperPanelCollapsed && (
          <div className="p-4 space-y-3.5">
            {/* Filter Kategori Kertas + Opsi Garis Potong & Posisi Mulai Stiker */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaperCategoryFilter('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border ${
                    paperCategoryFilter === 'ALL'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua Cocok ({modeCompatiblePresets.length})
                </button>
                {availableCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPaperCategoryFilter(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border ${
                      paperCategoryFilter === cat
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {categoryTabLabel(cat)}
                  </button>
                ))}
              </div>

              {/* Opsi Praktis: Garis Potong & Mulai dari Kotak ke-N (untuk sisa lembar stiker) */}
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {!activePreset.isDieCut && (
                  <label className="inline-flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showCutLines}
                      onChange={(e) => setShowCutLines(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <Scissors className="w-3.5 h-3.5 text-slate-500" />
                    <span>Garis Potong</span>
                  </label>
                )}

                {activeLayout.perPage > 1 && (
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-slate-600 font-semibold whitespace-nowrap">
                      Mulai Kotak ke-:
                    </span>
                    <select
                      aria-label="Mulai cetak dari posisi kotak ke"
                      value={startOffset}
                      onChange={(e) => setStartOffset(Number(e.target.value))}
                      className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-blue-500 cursor-pointer"
                      title="Lewati kotak stiker yang sudah terpakai di lembar pertama"
                    >
                      {Array.from({ length: activeLayout.perPage }).map((_, idx) => (
                        <option key={idx} value={idx}>
                          #{idx + 1} {idx === 0 ? '(Awal Lembar)' : `(Lewati ${idx})`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Grid Pilihan Preset Kertas & Stiker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredPaperPresets.map((preset) => {
                const isSelected = preset.id === activePreset.id;
                const layoutInfo = resolvePaperLayout(preset, mode, kartuCardSize);

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPaperPreset(preset.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/20'
                        : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 leading-snug">
                          {preset.name}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {preset.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : preset.isDieCut
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {preset.badge}
                            </span>
                          )}
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {preset.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
                      <span className="text-slate-600 font-semibold">
                        Kertas {preset.paperWidthMm}×{preset.paperHeightMm} mm
                      </span>
                      <span className="text-blue-700 font-bold">
                        {layoutInfo.cols}×{layoutInfo.rows} ({layoutInfo.perPage}/lbr) · {layoutInfo.itemWidthMm}×{layoutInfo.itemHeightMm} mm
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Pengaturan Khusus Kartu Inventaris Buku */}
      {mode === 'kartu_inventaris' && (
        <div className="bg-white rounded-xl border border-slate-200 no-print overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span className="font-bold text-slate-700 whitespace-nowrap">
                Pengaturan Kartu Inventaris
              </span>
              {isKartuSettingsCollapsed && (
                <span className="text-[11px] text-slate-500 truncate">
                  · {kartuFillMode === 'blangko' ? `Blangko (${kartuBlankCount})` : 'Otomatis Data Buku'} ·{' '}
                  {kartuPaperColor === 'blue' ? 'Biru Muda' : 'Putih'} ·{' '}
                  {kartuCardSize === 'standar' ? 'Standar' : 'Besar'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsKartuSettingsCollapsed((prev) => !prev)}
              aria-expanded={!isKartuSettingsCollapsed}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              {isKartuSettingsCollapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Buka</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Ciutkan</span>
                </>
              )}
            </button>
          </div>

          {!isKartuSettingsCollapsed && (
            <div className="p-4 flex flex-wrap items-center justify-between gap-4">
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
                      {[1, 2, 4, 6, 8, 12].map((n) => (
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
        </div>
      )}

      {/* Filter toolbar & Picker (disembunyikan saat mode blangko kosong, dapat diciutkan) */}
      {!isBlankKartuMode && (
        <div className="bg-white rounded-xl border border-slate-200 no-print overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="font-bold text-slate-700">Pilih Eksemplar yang Akan Dicetak</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono tabular-nums font-bold text-blue-700">
                {selectedItems.length} terpilih
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono tabular-nums text-slate-500">
                {filteredExemplars.length} ditampilkan
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsPickerCollapsed((prev) => !prev)}
              aria-expanded={!isPickerCollapsed}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              {isPickerCollapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Buka Filter &amp; Pilihan</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Ciutkan</span>
                </>
              )}
            </button>
          </div>

          {!isPickerCollapsed && (
            <div className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1 pt-1 border-t border-slate-100">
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
          )}
        </div>
      )}

      {/* Printable Sheet Preview (Live WYSIWYG matching selected F4 / A4 / Sticker / Thermal paper) */}
      <div className="bg-slate-100 p-4 sm:p-6 rounded-2xl border border-slate-200 print:bg-white print:border-none print:p-0 print:m-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 no-print">
          <div className="text-xs font-semibold text-slate-600 flex flex-wrap items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Lembar Pratinjau Cetak:</span>
            <span className="font-bold text-slate-900">{activePreset.shortName}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-slate-600">
              {activePreset.paperWidthMm} × {activePreset.paperHeightMm} mm
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-blue-700 font-bold">
              {totalPrintCount} item ({totalPagesNeeded} halaman)
            </span>
          </div>

          <div className="inline-flex bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setPreviewStyle('sheet')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                previewStyle === 'sheet'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pratinjau Kertas ({activePreset.shortName.split(' ')[0]})
            </button>
            <button
              type="button"
              onClick={() => setPreviewStyle('cards')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                previewStyle === 'cards'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tampilan Kartu
            </button>
          </div>
        </div>

        {totalPrintCount === 0 ? (
          <div className="bg-white rounded-xl border border-slate-300 py-16 text-center text-slate-400 text-xs font-medium">
            Tidak ada eksemplar yang dipilih. Silakan centang eksemplar pada daftar di atas.
          </div>
        ) : previewStyle === 'sheet' ? (
          <div className="space-y-4">
            {previewSheetUrls.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 no-print">
                {previewSheetUrls.map((_, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => setActivePreviewPage(pIdx)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                      activePreviewPage === pIdx
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Hal. {pIdx + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-center">
              <div
                data-print-paper="true"
                className="bg-white rounded-xl border border-slate-300 shadow-md overflow-hidden print-paper-preserve"
                style={{
                  width:
                    activePreset.paperWidthMm <= 80
                      ? 'min(100%, 360px)'
                      : activePreset.paperWidthMm <= 170
                      ? 'min(100%, 560px)'
                      : 'min(100%, 720px)',
                }}
              >
                {previewSheetUrls[activePreviewPage] ? (
                  <img
                    src={previewSheetUrls[activePreviewPage]}
                    alt={`Pratinjau Cetak ${activePreset.name} Halaman ${activePreviewPage + 1}`}
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="py-20 text-center text-xs text-slate-400">
                    Menyiapkan pratinjau lembar cetak {activePreset.shortName}...
                  </div>
                )}
              </div>
            </div>

            <p className="text-center text-[11px] text-slate-500 no-print">
              Pratinjau di atas identik 100% dengan hasil <strong>Cetak</strong>, <strong>Unduh PDF</strong>, dan <strong>Unduh PNG</strong>.
              {activePreset.isDieCut
                ? ' Pastikan skala cetak printer diatur ke 100% / Actual Size (jangan Fit to Page) agar presisi dengan stiker.'
                : ' Gunakan skala cetak 100% / Actual Size sesuai ukuran kertas yang dipilih.'}
            </p>
          </div>
        ) : (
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
              selectedItems.map((ex) => {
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
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
