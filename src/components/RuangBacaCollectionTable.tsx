import React from 'react';
import {
  BookOpen,
  Edit3,
  Trash2,
  Eye,
  ExternalLink,
  CheckSquare,
  Square,
  FileSpreadsheet,
  Upload,
  Printer,
  RotateCcw,
  FileText,
  Plus,
} from 'lucide-react';
import { BookCover } from './BookCover';
import { resolveBookDdc } from '../utils/ddcHelper';
import type { SibiBook } from './RuangBacaVirtualSibi';

interface RuangBacaCollectionTableProps {
  books: SibiBook[];
  totalFilteredCount: number;
  startIndex: number;
  selectedIds: Set<string>;
  readStatsMap: Record<string, any>;
  isAdmin: boolean;
  hiddenCount: number;
  formatCategoryLabel: (b: SibiBook) => string;
  formatBookTypeLabel: (b: SibiBook) => string;
  onToggleSelect: (id: string) => void;
  onToggleSelectPage: () => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onReadBook: (b: SibiBook) => void;
  onInspectBook: (b: SibiBook) => void;
  onEditBook: (b: SibiBook) => void;
  onDeleteBook: (b: SibiBook) => void;
  onDeleteSelected: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onOpenImportExcel: () => void;
  onOpenPrintModal: () => void;
  onOpenManualAdd: () => void;
  onRestoreHidden: () => void;
}

export const RuangBacaCollectionTable: React.FC<RuangBacaCollectionTableProps> = ({
  books,
  totalFilteredCount,
  startIndex,
  selectedIds,
  readStatsMap,
  isAdmin,
  hiddenCount,
  formatCategoryLabel,
  formatBookTypeLabel,
  onToggleSelect,
  onToggleSelectPage,
  onSelectAllFiltered,
  onClearSelection,
  onReadBook,
  onInspectBook,
  onEditBook,
  onDeleteBook,
  onDeleteSelected,
  onExportExcel,
  onExportCsv,
  onOpenImportExcel,
  onOpenPrintModal,
  onOpenManualAdd,
  onRestoreHidden,
}) => {
  const allOnPageSelected =
    books.length > 0 && books.every((b) => selectedIds.has(b.id));
  const selectedCount = selectedIds.size;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Management Action Bar */}
      <div className="px-4 py-3.5 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Selection status & select helpers */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleSelectPage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold cursor-pointer transition-all whitespace-nowrap"
          >
            {allOnPageSelected ? (
              <CheckSquare className="w-3.5 h-3.5 text-[#0B428A]" />
            ) : (
              <Square className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{allOnPageSelected ? 'Batal Halaman Ini' : 'Pilih Halaman Ini'}</span>
          </button>

          {totalFilteredCount > books.length && selectedCount < totalFilteredCount && (
            <button
              type="button"
              onClick={onSelectAllFiltered}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B428A] border border-blue-200 font-bold cursor-pointer transition-all whitespace-nowrap"
            >
              <span>Pilih Semua Filter ({totalFilteredCount.toLocaleString('id-ID')})</span>
            </button>
          )}

          {selectedCount > 0 && (
            <>
              <span className="px-2.5 py-1 rounded-lg bg-[#0B428A] text-white font-extrabold tabular-nums">
                {selectedCount.toLocaleString('id-ID')} dipilih
              </span>
              <button
                type="button"
                onClick={onClearSelection}
                className="text-slate-500 hover:text-slate-800 font-semibold underline cursor-pointer"
              >
                Bersihkan
              </button>
            </>
          )}
        </div>

        {/* Right: CRUD, Export, Import, Print Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenManualAdd}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B428A] hover:bg-[#093570] text-white font-bold text-xs shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          )}

          {isAdmin && selectedCount > 0 && (
            <button
              type="button"
              onClick={onDeleteSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus ({selectedCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            title={
              selectedCount > 0
                ? `Ekspor ${selectedCount} e-book terpilih ke Excel`
                : `Ekspor ${totalFilteredCount} e-book sesuai filter ke Excel`
            }
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Ekspor Excel{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer transition-all whitespace-nowrap"
            title="Ekspor ke format CSV"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenImportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-[#0B428A] border border-blue-200 font-bold text-xs cursor-pointer transition-all whitespace-nowrap"
              title="Impor koleksi e-book dari file Excel atau CSV"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Impor Excel/CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPrintModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            title={
              selectedCount > 0
                ? `Cetak / PDF ${selectedCount} e-book terpilih`
                : `Cetak / PDF daftar e-book (${totalFilteredCount} judul)`
            }
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
          </button>

          {isAdmin && hiddenCount > 0 && (
            <button
              type="button"
              onClick={onRestoreHidden}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs cursor-pointer transition-all whitespace-nowrap"
              title="Pulihkan e-book bawaan katalog yang pernah dihapus"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Pulihkan ({hiddenCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold uppercase text-[11px] tracking-wide border-b border-slate-200">
            <tr>
              <th className="py-3 px-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={onToggleSelectPage}
                  className="rounded border-slate-300 text-[#0B428A] focus:ring-[#0B428A] cursor-pointer"
                  aria-label="Pilih semua e-book di halaman ini"
                />
              </th>
              <th className="py-3 px-2 w-10 text-center">No</th>
              <th className="py-3 px-2 w-14">Cover</th>
              <th className="py-3 px-3 min-w-[240px]">Judul E-Book &amp; Penerbit</th>
              <th className="py-3 px-3 w-40">Penulis</th>
              <th className="py-3 px-2.5 w-24">DDC</th>
              <th className="py-3 px-2.5 w-20 text-center">Kelas</th>
              <th className="py-3 px-3 w-36">Sumber / Kategori</th>
              <th className="py-3 px-2.5 w-16 text-center">Dibaca</th>
              <th className="py-3 px-3 w-36 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {books.map((b, idx) => {
              const isSelected = selectedIds.has(b.id);
              const ddcInfo = resolveBookDdc(b);
              const catLabel = formatCategoryLabel(b);
              const typeLabel = formatBookTypeLabel(b);
              const readCount = readStatsMap[b.id]?.readCount || 0;

              return (
                <tr
                  key={`tbl-${b.id}-${idx}`}
                  className={`transition-colors ${
                    isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(b.id)}
                      className="rounded border-slate-300 text-[#0B428A] focus:ring-[#0B428A] cursor-pointer"
                      aria-label={`Pilih ${b.title}`}
                    />
                  </td>
                  <td className="py-2.5 px-2 text-center font-semibold text-slate-400 tabular-nums">
                    {startIndex + idx + 1}
                  </td>
                  <td className="py-2 px-2">
                    <button
                      type="button"
                      onClick={() => onInspectBook(b)}
                      className="w-10 aspect-[2/3] rounded-lg overflow-hidden shadow-2xs ring-1 ring-slate-200 bg-slate-100 block cursor-pointer hover:ring-blue-400 transition-all"
                      title="Lihat detail & sampul"
                    >
                      <BookCover
                        coverUrl={b.image}
                        pdfUrl={b.attachment}
                        title={b.title}
                        author={b.writer}
                        category={catLabel}
                        ddc={ddcInfo.code}
                        publisher={b.publisher}
                        year={b.published_year}
                        size="sm"
                        className="!w-full !h-full rounded-lg"
                      />
                    </button>
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => onInspectBook(b)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="font-extrabold text-slate-900 group-hover:text-[#0B428A] transition-colors line-clamp-2 leading-snug">
                        {b.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="truncate max-w-[200px]">{b.publisher || '-'}</span>
                        <span>·</span>
                        <span className="tabular-nums">{b.published_year || '-'}</span>
                        {b.isbn && b.isbn !== '-' && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[10px]">ISBN {b.isbn}</span>
                          </>
                        )}
                      </div>
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 font-medium">
                    <div className="line-clamp-2">{b.writer || '-'}</div>
                  </td>
                  <td className="py-2.5 px-2.5">
                    <span className="font-mono font-bold text-[11px] text-slate-800">
                      {ddcInfo.code}
                    </span>
                    <div className="text-[10px] text-slate-500 truncate max-w-[96px]">
                      {ddcInfo.name}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 text-center font-semibold text-slate-700">
                    {b.class && b.class !== 'Umum' ? `Kls ${b.class}` : 'Umum'}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-800 text-[11px] truncate max-w-[140px]">
                      {typeLabel}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                      {catLabel}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 text-center tabular-nums font-bold text-slate-700">
                    {readCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Eye className="w-3 h-3" />
                        {readCount}
                      </span>
                    ) : (
                      <span className="text-slate-300">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onReadBook(b)}
                        className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0B428A] cursor-pointer transition-colors"
                        title="Baca E-Book"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                      </button>

                      {b.attachment && (
                        <a
                          href={b.attachment}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                          title="Buka Tautan Asli"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditBook(b)}
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer transition-colors"
                            title="Edit E-Book"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteBook(b)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                            title="Hapus E-Book"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
