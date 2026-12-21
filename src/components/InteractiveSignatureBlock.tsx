import React, { useState, useRef, useEffect } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Columns2,
  Move,
  RotateCcw,
} from 'lucide-react';
import {
  PejabatPenandatangan,
  Settings,
  SignatureAlignMode,
  SignatureTextAlign,
} from '../types';

export interface SignatoryTransformPatch {
  ttdUkuran: number;
  ttdOffsetX: number;
  ttdOffsetY: number;
  stempelUkuran: number;
  stempelOffsetX: number;
  stempelOffsetY: number;
  blockOffsetX: number;
  blockOffsetY: number;
}

export interface InteractiveSignatoryItem extends SignatoryTransformPatch {
  key: string;
  roleLabel: string;
  prefixLine: string;
  jabatan: string;
  nama: string;
  nip: string;
  ttdUrl?: string;
  stempelUrl?: string;
  showTtd: boolean;
  showStempel: boolean;
}

export function buildSignatorySettingsPatch(
  settings: Settings,
  defaultPetugasList: PejabatPenandatangan[],
  sigKey: string,
  patch: Partial<SignatoryTransformPatch>
): Partial<Settings> {
  if (sigKey === 'kepsek') {
    const out: Partial<Settings> = {};
    if (patch.ttdUkuran !== undefined) out.kepsekTtdUkuran = patch.ttdUkuran;
    if (patch.ttdOffsetX !== undefined) out.kepsekTtdOffsetX = patch.ttdOffsetX;
    if (patch.ttdOffsetY !== undefined) out.kepsekTtdOffsetY = patch.ttdOffsetY;
    if (patch.stempelUkuran !== undefined) out.kepsekStempelUkuran = patch.stempelUkuran;
    if (patch.stempelOffsetX !== undefined) out.kepsekStempelOffsetX = patch.stempelOffsetX;
    if (patch.stempelOffsetY !== undefined) out.kepsekStempelOffsetY = patch.stempelOffsetY;
    if (patch.blockOffsetX !== undefined) out.kepsekBlockOffsetX = patch.blockOffsetX;
    if (patch.blockOffsetY !== undefined) out.kepsekBlockOffsetY = patch.blockOffsetY;
    return out;
  }

  if (
    sigKey === 'kepala_perpus' ||
    sigKey === 'default_perpus' ||
    sigKey === 'kepala_perpus_default'
  ) {
    const out: Partial<Settings> = {};
    if (patch.ttdUkuran !== undefined) out.kepalaPerpusTtdUkuran = patch.ttdUkuran;
    if (patch.ttdOffsetX !== undefined) out.kepalaPerpusTtdOffsetX = patch.ttdOffsetX;
    if (patch.ttdOffsetY !== undefined) out.kepalaPerpusTtdOffsetY = patch.ttdOffsetY;
    if (patch.stempelUkuran !== undefined) out.kepalaPerpusStempelUkuran = patch.stempelUkuran;
    if (patch.stempelOffsetX !== undefined) out.kepalaPerpusStempelOffsetX = patch.stempelOffsetX;
    if (patch.stempelOffsetY !== undefined) out.kepalaPerpusStempelOffsetY = patch.stempelOffsetY;
    if (patch.blockOffsetX !== undefined) out.kepalaPerpusBlockOffsetX = patch.blockOffsetX;
    if (patch.blockOffsetY !== undefined) out.kepalaPerpusBlockOffsetY = patch.blockOffsetY;
    return out;
  }

  if (sigKey.startsWith('petugas_')) {
    const idx = Number(sigKey.replace('petugas_', ''));
    const nextList = defaultPetugasList.map((p, i) =>
      i === idx ? { ...p, ...patch } : p
    );
    return { petugasPenandatangan: nextList };
  }

  return {};
}

export function buildResetAllSignatoriesPatch(
  defaultPetugasList: PejabatPenandatangan[]
): Partial<Settings> {
  return {
    suratTtdAlign: undefined,
    suratTtdTextAlign: 'center',
    kepsekTtdUkuran: 64,
    kepsekTtdOffsetX: 0,
    kepsekTtdOffsetY: 0,
    kepsekStempelUkuran: 72,
    kepsekStempelOffsetX: -28,
    kepsekStempelOffsetY: 0,
    kepsekBlockOffsetX: 0,
    kepsekBlockOffsetY: 0,
    kepalaPerpusTtdUkuran: 64,
    kepalaPerpusTtdOffsetX: 0,
    kepalaPerpusTtdOffsetY: 0,
    kepalaPerpusStempelUkuran: 72,
    kepalaPerpusStempelOffsetX: -28,
    kepalaPerpusStempelOffsetY: 0,
    kepalaPerpusBlockOffsetX: 0,
    kepalaPerpusBlockOffsetY: 0,
    petugasPenandatangan: defaultPetugasList.map((p) => ({
      ...p,
      ttdUkuran: 64,
      ttdOffsetX: 0,
      ttdOffsetY: 0,
      stempelUkuran: 72,
      stempelOffsetX: -28,
      stempelOffsetY: 0,
      blockOffsetX: 0,
      blockOffsetY: 0,
    })),
  };
}

export function resolveActiveSignatories(
  settings: Settings,
  tanggalLabel?: string
): InteractiveSignatoryItem[] {
  const todayText =
    tanggalLabel ||
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  const kotaTitimangsa = settings.ktaKotaTitimangsa || 'Kudus';
  const globalShowTtd = settings.suratTampilkanTtdDigital !== false;
  const globalShowStempel = settings.suratTampilkanStempelDigital !== false;
  const list: InteractiveSignatoryItem[] = [];

  if (settings.kepsekAktifDiSurat) {
    list.push({
      key: 'kepsek',
      roleLabel: 'Kepala Sekolah',
      prefixLine: 'Mengetahui,',
      jabatan: settings.jabatanKepalaSekolah || `Kepala ${settings.namaSekolah || 'SMA Negeri 1 Kudus'}`,
      nama: settings.kepalaSekolah || 'Nur Afifuddin, S.Pd., M.Pd.',
      nip: settings.nipKepalaSekolah || '-',
      ttdUrl: settings.ttdKepalaSekolahUrl,
      stempelUrl: settings.stempelKepalaSekolahUrl,
      showTtd: globalShowTtd && settings.kepsekTampilkanTtd !== false,
      showStempel: globalShowStempel && settings.kepsekTampilkanStempel !== false,
      ttdUkuran: settings.kepsekTtdUkuran ?? 64,
      ttdOffsetX: settings.kepsekTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepsekTtdOffsetY ?? 0,
      stempelUkuran: settings.kepsekStempelUkuran ?? 72,
      stempelOffsetX: settings.kepsekStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepsekStempelOffsetY ?? 0,
      blockOffsetX: settings.kepsekBlockOffsetX ?? 0,
      blockOffsetY: settings.kepsekBlockOffsetY ?? 0,
    });
  }

  if (settings.kepalaPerpusAktifDiSurat !== false) {
    list.push({
      key: 'kepala_perpus',
      roleLabel: 'Kepala Perpustakaan',
      prefixLine: `${kotaTitimangsa}, ${todayText}`,
      jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
      nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      nip: settings.nipKepalaPerpustakaan || '-',
      ttdUrl: settings.ttdKepalaPerpustakaanUrl,
      stempelUrl: settings.stempelKepalaPerpustakaanUrl,
      showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
      showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
      ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
      ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
      stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
      stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
      blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
      blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
    });
  }

  const petugasList = Array.isArray(settings.petugasPenandatangan)
    ? settings.petugasPenandatangan
    : [];

  petugasList.forEach((ptg, idx) => {
    if (ptg.aktifDiSurat) {
      list.push({
        key: `petugas_${idx}`,
        roleLabel: `Petugas ${idx + 1}`,
        prefixLine: list.length === 0 ? `${kotaTitimangsa}, ${todayText}` : 'Petugas Perpustakaan,',
        jabatan: ptg.jabatan || `Petugas Perpustakaan ${idx + 1}`,
        nama: ptg.nama || `Petugas ${idx + 1}`,
        nip: ptg.nip || '-',
        ttdUrl: ptg.ttdUrl,
        stempelUrl: ptg.stempelUrl,
        showTtd: globalShowTtd && ptg.tampilkanTtd !== false,
        showStempel: globalShowStempel && Boolean(ptg.tampilkanStempel),
        ttdUkuran: ptg.ttdUkuran ?? 64,
        ttdOffsetX: ptg.ttdOffsetX ?? 0,
        ttdOffsetY: ptg.ttdOffsetY ?? 0,
        stempelUkuran: ptg.stempelUkuran ?? 72,
        stempelOffsetX: ptg.stempelOffsetX ?? -28,
        stempelOffsetY: ptg.stempelOffsetY ?? 0,
        blockOffsetX: ptg.blockOffsetX ?? 0,
        blockOffsetY: ptg.blockOffsetY ?? 0,
      });
    }
  });

  if (list.length === 0) {
    list.push({
      key: 'default_perpus',
      roleLabel: 'Kepala Perpustakaan',
      prefixLine: `${kotaTitimangsa}, ${todayText}`,
      jabatan: settings.jabatanKepalaPerpustakaan || 'Kepala Perpustakaan',
      nama: settings.kepalaPerpustakaan || 'Drs. Eko Nur Budi, M.Pd',
      nip: settings.nipKepalaPerpustakaan || '-',
      ttdUrl: settings.ttdKepalaPerpustakaanUrl,
      stempelUrl: settings.stempelKepalaPerpustakaanUrl,
      showTtd: globalShowTtd && settings.kepalaPerpusTampilkanTtd !== false,
      showStempel: globalShowStempel && settings.kepalaPerpusTampilkanStempel !== false,
      ttdUkuran: settings.kepalaPerpusTtdUkuran ?? 64,
      ttdOffsetX: settings.kepalaPerpusTtdOffsetX ?? 0,
      ttdOffsetY: settings.kepalaPerpusTtdOffsetY ?? 0,
      stempelUkuran: settings.kepalaPerpusStempelUkuran ?? 72,
      stempelOffsetX: settings.kepalaPerpusStempelOffsetX ?? -28,
      stempelOffsetY: settings.kepalaPerpusStempelOffsetY ?? 0,
      blockOffsetX: settings.kepalaPerpusBlockOffsetX ?? 0,
      blockOffsetY: settings.kepalaPerpusBlockOffsetY ?? 0,
    });
  }

  return list;
}

interface InteractiveSignatureBlockProps {
  settings: Settings;
  signatories: InteractiveSignatoryItem[];
  onUpdateTransform?: (sigKey: string, patch: Partial<SignatoryTransformPatch>) => void;
  onUpdateLayout?: (patch: {
    suratTtdAlign?: SignatureAlignMode;
    suratTtdTextAlign?: SignatureTextAlign;
  }) => void;
  onResetAll?: () => void;
  interactive?: boolean;
  showToolbar?: boolean;
  className?: string;
  textSizeClass?: string;
  jabatanSuffix?: string;
  formalSerif?: boolean;
}

type DragAction =
  | {
      kind: 'block';
      sigKey: string;
      startX: number;
      startY: number;
      initX: number;
      initY: number;
    }
  | {
      kind: 'ttd-move' | 'stempel-move';
      sigKey: string;
      startX: number;
      startY: number;
      initX: number;
      initY: number;
    }
  | {
      kind: 'ttd-resize' | 'stempel-resize';
      sigKey: string;
      corner: 'tl' | 'tr' | 'bl' | 'br';
      startX: number;
      startY: number;
      initSize: number;
    };

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(val)));

export const InteractiveSignatureBlock: React.FC<InteractiveSignatureBlockProps> = ({
  settings,
  signatories,
  onUpdateTransform,
  onUpdateLayout,
  onResetAll,
  interactive = true,
  showToolbar = true,
  className = 'mt-8 pt-6 border-t border-slate-200',
  textSizeClass = 'text-xs',
  jabatanSuffix = '',
  formalSerif = false,
}) => {
  const defaultAlign: SignatureAlignMode =
    settings.suratTtdAlign || (signatories.length === 1 ? 'right' : 'justify');
  const textAlign: SignatureTextAlign = settings.suratTtdTextAlign || 'center';

  const [liveDrafts, setLiveDrafts] = useState<Record<string, Partial<SignatoryTransformPatch>>>({});
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [activeDragKind, setActiveDragKind] = useState<string | null>(null);
  const dragRef = useRef<DragAction | null>(null);
  const latestPatchRef = useRef<{ sigKey: string; patch: Partial<SignatoryTransformPatch> } | null>(null);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const action = dragRef.current;
      if (!action) return;

      const dx = e.clientX - action.startX;
      const dy = e.clientY - action.startY;
      let patch: Partial<SignatoryTransformPatch> = {};

      if (action.kind === 'block') {
        patch = {
          blockOffsetX: clamp(action.initX + dx, -360, 360),
          blockOffsetY: clamp(action.initY + dy, -12, 180),
        };
      } else if (action.kind === 'ttd-move') {
        patch = {
          ttdOffsetX: clamp(action.initX + dx, -280, 280),
          ttdOffsetY: clamp(action.initY + dy, -160, 160),
        };
      } else if (action.kind === 'stempel-move') {
        patch = {
          stempelOffsetX: clamp(action.initX + dx, -280, 280),
          stempelOffsetY: clamp(action.initY + dy, -160, 160),
        };
      } else if (action.kind === 'ttd-resize' || action.kind === 'stempel-resize') {
        const signX = action.corner === 'tr' || action.corner === 'br' ? 1 : -1;
        const signY = action.corner === 'bl' || action.corner === 'br' ? 1 : -1;
        const delta = Math.round((dx * signX + dy * signY) * 0.65);
        const maxSize = action.kind === 'stempel-resize' ? 360 : 240;
        const nextSize = clamp(action.initSize + delta, 24, maxSize);
        patch =
          action.kind === 'ttd-resize'
            ? { ttdUkuran: nextSize }
            : { stempelUkuran: nextSize };
      }

      latestPatchRef.current = { sigKey: action.sigKey, patch };
      setLiveDrafts((prev) => ({
        ...prev,
        [action.sigKey]: { ...(prev[action.sigKey] || {}), ...patch },
      }));
    };

    const handlePointerUp = () => {
      const action = dragRef.current;
      if (!action) return;
      dragRef.current = null;
      setActiveDragKind(null);

      const pending = latestPatchRef.current;
      latestPatchRef.current = null;
      if (pending && onUpdateTransform) {
        onUpdateTransform(pending.sigKey, pending.patch);
      }
      setLiveDrafts((prev) => {
        const copy = { ...prev };
        delete copy[action.sigKey];
        return copy;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [onUpdateTransform]);

  const startAction = (e: React.PointerEvent, action: DragAction, selectId: string) => {
    if (!interactive) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = action;
    latestPatchRef.current = null;
    setSelectedItem(selectId);
    setActiveDragKind(`${action.sigKey}:${action.kind}`);
  };

  const containerJustifyClass =
    defaultAlign === 'left'
      ? 'justify-start'
      : defaultAlign === 'center'
      ? 'justify-center'
      : defaultAlign === 'right'
      ? 'justify-end'
      : defaultAlign === 'around'
      ? 'justify-around'
      : 'justify-between';

  const blockTextAlignClass =
    textAlign === 'left'
      ? 'text-left items-start'
      : textAlign === 'right'
      ? 'text-right items-end'
      : 'text-center items-center';

  const alignOptions: Array<{ id: SignatureAlignMode; label: string; icon: React.ReactNode }> = [
    { id: 'left', label: 'Left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
    { id: 'center', label: 'Center', icon: <AlignCenter className="w-3.5 h-3.5" /> },
    { id: 'right', label: 'Right', icon: <AlignRight className="w-3.5 h-3.5" /> },
    { id: 'justify', label: 'Justify', icon: <AlignJustify className="w-3.5 h-3.5" /> },
    { id: 'around', label: 'Seimbang', icon: <Columns2 className="w-3.5 h-3.5" /> },
  ];

  const textAlignOptions: Array<{ id: SignatureTextAlign; label: string; icon: React.ReactNode }> = [
    { id: 'left', label: 'Kiri', icon: <AlignLeft className="w-3 h-3" /> },
    { id: 'center', label: 'Tengah', icon: <AlignCenter className="w-3 h-3" /> },
    { id: 'right', label: 'Kanan', icon: <AlignRight className="w-3 h-3" /> },
  ];

  const renderCornerHandles = (
    sigKey: string,
    kind: 'ttd-resize' | 'stempel-resize',
    currentSize: number,
    accentClass: string,
    selectId: string
  ) => {
    const corners: Array<{
      id: 'tl' | 'tr' | 'bl' | 'br';
      posClass: string;
      cursorClass: string;
    }> = [
      { id: 'tl', posClass: '-top-1.5 -left-1.5', cursorClass: 'cursor-nwse-resize' },
      { id: 'tr', posClass: '-top-1.5 -right-1.5', cursorClass: 'cursor-nesw-resize' },
      { id: 'bl', posClass: '-bottom-1.5 -left-1.5', cursorClass: 'cursor-nesw-resize' },
      { id: 'br', posClass: '-bottom-1.5 -right-1.5', cursorClass: 'cursor-nwse-resize' },
    ];
    return corners.map((c) => (
      <span
        key={c.id}
        onPointerDown={(e) =>
          startAction(
            e,
            {
              kind,
              sigKey,
              corner: c.id,
              startX: e.clientX,
              startY: e.clientY,
              initSize: currentSize,
            },
            selectId
          )
        }
        title="Tarik sudut untuk memperbesar / memperkecil"
        className={`no-print absolute ${c.posClass} w-3 h-3 rounded-full bg-white border-2 ${accentClass} ${c.cursorClass} shadow-xs touch-none z-40 transition-transform hover:scale-125`}
      />
    ));
  };

  return (
    <div
      className={`${className} print:break-inside-avoid`}
      onClick={() => setSelectedItem(null)}
    >
      {/* Interactive Layout & Alignment Toolbar (Strictly hidden on print) */}
      {interactive && showToolbar && (
        <div
          className="no-print mb-4 p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-600 uppercase tracking-wider text-[10px]">
              Posisi TTD:
            </span>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 gap-0.5">
              {alignOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateLayout?.({ suratTtdAlign: opt.id })}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    defaultAlign === opt.id
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title={`Rata ${opt.label}`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <span className="font-bold text-slate-600 uppercase tracking-wider text-[10px] ml-1">
              Teks:
            </span>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 gap-0.5">
              {textAlignOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateLayout?.({ suratTtdTextAlign: opt.id })}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    textAlign === opt.id
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title={`Teks rata ${opt.label}`}
                >
                  {opt.icon}
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-slate-500 hidden xl:inline">
              Seret blok / gambar TTD &amp; stempel untuk geser bebas; tarik sudut untuk besar-kecilkan
            </span>
            {onResetAll && (
              <button
                type="button"
                onClick={onResetAll}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 font-bold cursor-pointer transition-colors"
                title="Kembalikan semua posisi blok, TTD, dan stempel ke standar"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Posisi</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Printable & Interactive Signatories Row */}
      <div
        className={`flex flex-wrap gap-6 leading-relaxed ${textSizeClass} ${containerJustifyClass}`}
      >
        {signatories.map((rawSig) => {
          const draft = liveDrafts[rawSig.key] || {};
          const sig: InteractiveSignatoryItem = {
            ...rawSig,
            ttdUkuran: draft.ttdUkuran ?? rawSig.ttdUkuran,
            ttdOffsetX: draft.ttdOffsetX ?? rawSig.ttdOffsetX,
            ttdOffsetY: draft.ttdOffsetY ?? rawSig.ttdOffsetY,
            stempelUkuran: draft.stempelUkuran ?? rawSig.stempelUkuran,
            stempelOffsetX: draft.stempelOffsetX ?? rawSig.stempelOffsetX,
            stempelOffsetY: draft.stempelOffsetY ?? rawSig.stempelOffsetY,
            blockOffsetX: draft.blockOffsetX ?? rawSig.blockOffsetX,
            blockOffsetY: draft.blockOffsetY ?? rawSig.blockOffsetY,
          };

          const blockSelectId = `block:${sig.key}`;
          const ttdSelectId = `ttd:${sig.key}`;
          const stempelSelectId = `stempel:${sig.key}`;
          const isBlockDragging = activeDragKind === `${sig.key}:block`;
          const isTtdActive =
            selectedItem === ttdSelectId ||
            activeDragKind === `${sig.key}:ttd-move` ||
            activeDragKind === `${sig.key}:ttd-resize`;
          const isStempelActive =
            selectedItem === stempelSelectId ||
            activeDragKind === `${sig.key}:stempel-move` ||
            activeDragKind === `${sig.key}:stempel-resize`;

          return (
            <div
              key={sig.key}
              style={{
                transform:
                  sig.blockOffsetX || sig.blockOffsetY
                    ? `translate(${sig.blockOffsetX}px, ${Math.max(-12, sig.blockOffsetY)}px)`
                    : undefined,
                ...(formalSerif
                  ? {
                      fontFamily: '"Times New Roman", Tinos, "Liberation Serif", Times, serif',
                      fontVariantNumeric: 'lining-nums tabular-nums',
                    }
                  : {}),
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                setSelectedItem(blockSelectId);
              }}
              className={`group/sig relative flex flex-col justify-between min-w-[215px] max-w-[300px] px-2 py-1.5 rounded-xl transition-shadow ${blockTextAlignClass} ${
                interactive
                  ? selectedItem === blockSelectId || isBlockDragging
                    ? 'ring-1 ring-dashed ring-blue-400 bg-blue-50/20 print:ring-0 print:bg-transparent'
                    : 'hover:ring-1 hover:ring-dashed hover:ring-slate-300 print:ring-0'
                  : ''
              }`}
            >
              {/* Floating Block Drag Handle (hidden on print) */}
              {interactive && (
                <div
                  onPointerDown={(e) =>
                    startAction(
                      e,
                      {
                        kind: 'block',
                        sigKey: sig.key,
                        startX: e.clientX,
                        startY: e.clientY,
                        initX: sig.blockOffsetX,
                        initY: sig.blockOffsetY,
                      },
                      blockSelectId
                    )
                  }
                  className={`no-print absolute -top-3.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-white text-[9px] font-bold shadow-sm cursor-move touch-none select-none z-30 transition-opacity ${
                    selectedItem === blockSelectId || isBlockDragging
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/sig:opacity-100'
                  }`}
                  title="Seret untuk memindahkan posisi blok tanda tangan ini secara bebas"
                >
                  <Move className="w-2.5 h-2.5" />
                  <span>
                    {isBlockDragging
                      ? `X:${sig.blockOffsetX} Y:${sig.blockOffsetY}`
                      : 'Geser Blok'}
                  </span>
                  {(sig.blockOffsetX !== 0 || sig.blockOffsetY !== 0) && !isBlockDragging && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateTransform?.(sig.key, { blockOffsetX: 0, blockOffsetY: 0 });
                      }}
                      className="ml-0.5 text-amber-300 hover:text-white cursor-pointer"
                      title="Reset posisi blok ini"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Header lines (also draggable to move block) */}
              <div
                onPointerDown={
                  interactive
                    ? (e) =>
                        startAction(
                          e,
                          {
                            kind: 'block',
                            sigKey: sig.key,
                            startX: e.clientX,
                            startY: e.clientY,
                            initX: sig.blockOffsetX,
                            initY: sig.blockOffsetY,
                          },
                          blockSelectId
                        )
                    : undefined
                }
                className={interactive ? 'cursor-move touch-none select-none' : ''}
              >
                <p className={formalSerif ? 'text-slate-900 min-h-[18px]' : 'text-slate-600 min-h-[16px]'}>
                  {sig.prefixLine || '\u00A0'}
                </p>
                <p className="font-bold text-slate-900">
                  {sig.jabatan}
                  {jabatanSuffix}
                </p>
              </div>

              {/* Interactive TTD & Stempel Canvas Area */}
              <div className="relative h-24 w-52 my-1 flex items-center justify-center select-none overflow-visible">
                {/* Stempel Digital */}
                {sig.showStempel && sig.stempelUrl && (
                  <div
                    style={{
                      transform: `translate(${sig.stempelOffsetX}px, ${sig.stempelOffsetY}px)`,
                      width: `${sig.stempelUkuran}px`,
                      height: `${sig.stempelUkuran}px`,
                    }}
                    onPointerDown={
                      interactive
                        ? (e) =>
                            startAction(
                              e,
                              {
                                kind: 'stempel-move',
                                sigKey: sig.key,
                                startX: e.clientX,
                                startY: e.clientY,
                                initX: sig.stempelOffsetX,
                                initY: sig.stempelOffsetY,
                              },
                              stempelSelectId
                            )
                        : undefined
                    }
                    className={`group/stempel absolute z-10 flex items-center justify-center ${
                      interactive
                        ? `cursor-move touch-none ${
                            isStempelActive
                              ? 'ring-2 ring-indigo-500 ring-offset-1 rounded-sm print:ring-0'
                              : 'hover:ring-1 hover:ring-dashed hover:ring-indigo-400 rounded-sm print:ring-0'
                          }`
                        : 'pointer-events-none'
                    }`}
                    title={interactive ? 'Seret untuk menggeser stempel, tarik sudut untuk besar-kecilkan' : undefined}
                  >
                    <img
                      src={sig.stempelUrl}
                      alt={`Stempel ${sig.roleLabel}`}
                      draggable={false}
                      className="w-full h-full object-contain opacity-85 pointer-events-none select-none"
                    />
                    {interactive && (
                      <>
                        <span
                          className={`no-print absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[8px] font-bold whitespace-nowrap pointer-events-none transition-opacity ${
                            isStempelActive ? 'opacity-100' : 'opacity-0 group-hover/stempel:opacity-100'
                          }`}
                        >
                          Stempel • {sig.stempelUkuran}px
                        </span>
                        <div
                          className={
                            isStempelActive
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/stempel:opacity-100 transition-opacity'
                          }
                        >
                          {renderCornerHandles(
                            sig.key,
                            'stempel-resize',
                            sig.stempelUkuran,
                            'border-indigo-600',
                            stempelSelectId
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TTD Digital */}
                {sig.showTtd && sig.ttdUrl && (
                  <div
                    style={{
                      transform: `translate(${sig.ttdOffsetX}px, ${sig.ttdOffsetY}px)`,
                      height: `${sig.ttdUkuran}px`,
                    }}
                    onPointerDown={
                      interactive
                        ? (e) =>
                            startAction(
                              e,
                              {
                                kind: 'ttd-move',
                                sigKey: sig.key,
                                startX: e.clientX,
                                startY: e.clientY,
                                initX: sig.ttdOffsetX,
                                initY: sig.ttdOffsetY,
                              },
                              ttdSelectId
                            )
                        : undefined
                    }
                    className={`group/ttd absolute z-20 inline-flex items-center justify-center ${
                      interactive
                        ? `cursor-move touch-none ${
                            isTtdActive
                              ? 'ring-2 ring-blue-600 ring-offset-1 rounded-sm print:ring-0'
                              : 'hover:ring-1 hover:ring-dashed hover:ring-blue-400 rounded-sm print:ring-0'
                          }`
                        : 'pointer-events-none'
                    }`}
                    title={interactive ? 'Seret untuk menggeser TTD, tarik sudut untuk besar-kecilkan' : undefined}
                  >
                    <img
                      src={sig.ttdUrl}
                      alt={`TTD ${sig.roleLabel}`}
                      draggable={false}
                      style={{ height: `${sig.ttdUkuran}px` }}
                      className="w-auto max-w-none object-contain pointer-events-none select-none"
                    />
                    {interactive && (
                      <>
                        <span
                          className={`no-print absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[8px] font-bold whitespace-nowrap pointer-events-none transition-opacity ${
                            isTtdActive ? 'opacity-100' : 'opacity-0 group-hover/ttd:opacity-100'
                          }`}
                        >
                          TTD • {sig.ttdUkuran}px
                        </span>
                        <div
                          className={
                            isTtdActive
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/ttd:opacity-100 transition-opacity'
                          }
                        >
                          {renderCornerHandles(
                            sig.key,
                            'ttd-resize',
                            sig.ttdUkuran,
                            'border-blue-600',
                            ttdSelectId
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Name & NIP (also draggable to move block) */}
              <div
                onPointerDown={
                  interactive
                    ? (e) =>
                        startAction(
                          e,
                          {
                            kind: 'block',
                            sigKey: sig.key,
                            startX: e.clientX,
                            startY: e.clientY,
                            initX: sig.blockOffsetX,
                            initY: sig.blockOffsetY,
                          },
                          blockSelectId
                        )
                    : undefined
                }
                className={interactive ? 'cursor-move touch-none select-none' : ''}
              >
                <div className="font-bold underline text-slate-900">{sig.nama}</div>
                <div
                  className={
                    formalSerif
                      ? 'text-[12px] text-slate-800 mt-0.5'
                      : 'font-mono text-[11px] text-slate-600'
                  }
                >
                  NIP. {sig.nip}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
