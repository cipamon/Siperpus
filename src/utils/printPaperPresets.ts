export type PrintPaperMode = 'label' | 'barcode' | 'kartu_inventaris';

export type PrintPaperCategory = 'lembaran' | 'stiker_potong' | 'stiker_utuh' | 'thermal';

export interface PrintPaperPreset {
  id: string;
  name: string;
  shortName: string;
  category: PrintPaperCategory;
  categoryLabel: string;
  description: string;
  paperWidthMm: number;
  paperHeightMm: number;
  /** Default grid configuration per mode */
  cols: number;
  rows: number;
  /** Physical card/sticker size in mm */
  itemWidthMm: number;
  itemHeightMm: number;
  gapXMm: number;
  gapYMm: number;
  marginTopMm: number;
  marginLeftMm?: number; // centered automatically when omitted
  /** Whether factory die-cut sticker (no cut lines needed by default) */
  isDieCut: boolean;
  /** Default cut-line visibility */
  defaultCutLines: boolean;
  /** Modes this preset is designed for */
  recommendedFor: PrintPaperMode[];
  /** Badge highlight text */
  badge?: string;
}

export const PRINT_PAPER_PRESETS: PrintPaperPreset[] = [
  // =========================================================================
  // 1. KERTAS LEMBARAN STANDAR (A4, F4 / FOLIO, A5)
  // =========================================================================
  {
    id: 'a4_label_15',
    name: 'Kertas A4 Standar — Label Punggung (3 × 5)',
    shortName: 'A4 (210 × 297 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas HVS / Stiker A4 utuh, ukuran label punggung lega (62 × 48 mm), 15 label/lembar.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 5,
    itemWidthMm: 62,
    itemHeightMm: 48,
    gapXMm: 4,
    gapYMm: 5,
    marginTopMm: 14,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['label'],
    badge: 'Standar A4',
  },
  {
    id: 'f4_label_18',
    name: 'Kertas F4 / Folio — Label Punggung (3 × 6)',
    shortName: 'F4 / Folio (215 × 330 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas Folio / F4 utuh, muat 18 label punggung (63 × 47 mm) per lembar, hemat kertas.',
    paperWidthMm: 215,
    paperHeightMm: 330,
    cols: 3,
    rows: 6,
    itemWidthMm: 63,
    itemHeightMm: 47,
    gapXMm: 4,
    gapYMm: 4.5,
    marginTopMm: 12,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['label'],
    badge: 'Populer F4',
  },
  {
    id: 'a4_barcode_24',
    name: 'Kertas A4 Standar — Barcode Eksemplar (3 × 8)',
    shortName: 'A4 Barcode (210 × 297 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas HVS / Stiker A4 utuh, 24 barcode ukuran sedang (62 × 30 mm) per lembar.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 8,
    itemWidthMm: 62,
    itemHeightMm: 30,
    gapXMm: 4,
    gapYMm: 3.5,
    marginTopMm: 12,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['barcode'],
    badge: 'Standar A4',
  },
  {
    id: 'f4_barcode_27',
    name: 'Kertas F4 / Folio — Barcode Eksemplar (3 × 9)',
    shortName: 'F4 Barcode (215 × 330 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas Folio / F4 utuh, muat 27 barcode (63 × 31 mm) per lembar.',
    paperWidthMm: 215,
    paperHeightMm: 330,
    cols: 3,
    rows: 9,
    itemWidthMm: 63,
    itemHeightMm: 31,
    gapXMm: 4,
    gapYMm: 3.2,
    marginTopMm: 11,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['barcode'],
    badge: 'Populer F4',
  },
  {
    id: 'a4_kartu_4',
    name: 'Kertas A4 (BC / Buffalo / Manila) — 4 Kartu Inventaris',
    shortName: 'A4 BC/Buffalo (210 × 297 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas Brief Card (BC) / Buffalo / Manila A4, 2 × 2 = 4 kartu buku per lembar siap potong.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 2,
    rows: 2,
    itemWidthMm: 82,
    itemHeightMm: 126,
    gapXMm: 10,
    gapYMm: 12,
    marginTopMm: 16,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['kartu_inventaris'],
    badge: 'Standar A4',
  },
  {
    id: 'f4_kartu_4',
    name: 'Kertas F4 / Folio (BC / Buffalo / Manila) — 4 Kartu Lega',
    shortName: 'F4 BC/Buffalo (215 × 330 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Kertas Folio / F4 (BC / Manila), sangat pas untuk ukuran Standar (7,5×12,5 cm) maupun Besar (9×14 cm).',
    paperWidthMm: 215,
    paperHeightMm: 330,
    cols: 2,
    rows: 2,
    itemWidthMm: 90,
    itemHeightMm: 140,
    gapXMm: 10,
    gapYMm: 14,
    marginTopMm: 18,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['kartu_inventaris'],
    badge: 'Terbaik F4',
  },
  {
    id: 'a5_kartu_2',
    name: 'Kertas A5 / Setengah A4 — 2 Kartu Inventaris',
    shortName: 'A5 (148 × 210 mm)',
    category: 'lembaran',
    categoryLabel: 'Kertas Lembaran (A4 / F4)',
    description: 'Cocok untuk cetak cepat 1–2 kartu buku tanpa membuang setengah lembar kertas BC.',
    paperWidthMm: 148,
    paperHeightMm: 210,
    cols: 1,
    rows: 1,
    itemWidthMm: 90,
    itemHeightMm: 140,
    gapXMm: 0,
    gapYMm: 0,
    marginTopMm: 35,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['kartu_inventaris'],
    badge: 'Hemat',
  },

  // =========================================================================
  // 2. KERTAS STIKER UTUH (HVS / BONTAK / GLOSSY / VINYL A4 & F4 — RAPAT)
  // =========================================================================
  {
    id: 'stiker_a4_utuh_rapat',
    name: 'Stiker A4 Utuh (Camel / Bontak / Glossy / Vinyl) — Rapat',
    shortName: 'Stiker A4 Utuh (210 × 297 mm)',
    category: 'stiker_utuh',
    categoryLabel: 'Stiker Utuh (Potong Manual)',
    description: 'Layout rapat 18 label atau 36 barcode per lembar A4 stiker polos, dilengkapi garis potong presisi.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 6,
    itemWidthMm: 64,
    itemHeightMm: 44,
    gapXMm: 3,
    gapYMm: 3,
    marginTopMm: 9,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['label', 'barcode'],
    badge: 'Hemat Kertas',
  },
  {
    id: 'stiker_f4_utuh_rapat',
    name: 'Stiker F4 Utuh (HVS / Bontak / Chromo) — Rapat',
    shortName: 'Stiker F4 Utuh (215 × 330 mm)',
    category: 'stiker_utuh',
    categoryLabel: 'Stiker Utuh (Potong Manual)',
    description: 'Layout maksimal 21 label atau 40 barcode per lembar stiker F4 polos, siap potong.',
    paperWidthMm: 215,
    paperHeightMm: 330,
    cols: 3,
    rows: 7,
    itemWidthMm: 65,
    itemHeightMm: 43,
    gapXMm: 3,
    gapYMm: 2.8,
    marginTopMm: 8,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['label', 'barcode'],
    badge: 'Kapasitas Maks',
  },
  {
    id: 'stiker_a4_kartu_4',
    name: 'Stiker HVS / Matte A4 — 4 Kartu Tempel',
    shortName: 'Stiker A4 Kartu (210 × 297 mm)',
    category: 'stiker_utuh',
    categoryLabel: 'Stiker Utuh (Potong Manual)',
    description: 'Kertas stiker HVS/Matte A4 yang dapat ditulis pulpen, untuk kartu buku tempel di sampul dalam.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 2,
    rows: 2,
    itemWidthMm: 80,
    itemHeightMm: 125,
    gapXMm: 10,
    gapYMm: 12,
    marginTopMm: 16,
    isDieCut: false,
    defaultCutLines: true,
    recommendedFor: ['kartu_inventaris'],
  },

  // =========================================================================
  // 3. KERTAS STIKER POTONG PABRIK (DIE-CUT SIAP KUPAS & TEMPEL)
  // =========================================================================
  {
    id: 'tj_121',
    name: 'Stiker Tom & Jerry No. 121 (38 × 75 mm · 10 Label)',
    shortName: 'Tom & Jerry 121 (10/lbr)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Favorit perpustakaan! Pas untuk Label Punggung + Call Number + Barcode, langsung kupas tanpa gunting.',
    paperWidthMm: 165,
    paperHeightMm: 215,
    cols: 2,
    rows: 5,
    itemWidthMm: 75,
    itemHeightMm: 38,
    gapXMm: 3,
    gapYMm: 2.5,
    marginTopMm: 7.5,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label', 'barcode'],
    badge: 'Favorit Perpus',
  },
  {
    id: 'tj_103',
    name: 'Stiker Tom & Jerry No. 103 (32 × 64 mm · 12 Label)',
    shortName: 'Tom & Jerry 103 (12/lbr)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Ukuran standar 32 × 64 mm (2 × 6 = 12 stiker/lembar), sangat pas untuk label punggung buku.',
    paperWidthMm: 142,
    paperHeightMm: 210,
    cols: 2,
    rows: 6,
    itemWidthMm: 64,
    itemHeightMm: 32,
    gapXMm: 3,
    gapYMm: 2,
    marginTopMm: 4,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label', 'barcode'],
    badge: 'Paling Umum',
  },
  {
    id: 'tj_107',
    name: 'Stiker Tom & Jerry No. 107 (18 × 50 mm · 30 Label)',
    shortName: 'Tom & Jerry 107 (30/lbr)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Ukuran ramping 18 × 50 mm (3 × 10 = 30 stiker/lembar), khusus cetak Barcode Eksemplar siap tempel.',
    paperWidthMm: 165,
    paperHeightMm: 205,
    cols: 3,
    rows: 10,
    itemWidthMm: 50,
    itemHeightMm: 18,
    gapXMm: 2.5,
    gapYMm: 1.8,
    marginTopMm: 4,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['barcode'],
    badge: 'Khusus Barcode',
  },
  {
    id: 'tj_108',
    name: 'Stiker Tom & Jerry No. 108 (18 × 38 mm · 40 Label)',
    shortName: 'Tom & Jerry 108 (40/lbr)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Ukuran mini 18 × 38 mm (4 × 10 = 40 stiker/lembar), ekonomis untuk barcode buku tipis.',
    paperWidthMm: 165,
    paperHeightMm: 205,
    cols: 4,
    rows: 10,
    itemWidthMm: 38,
    itemHeightMm: 18,
    gapXMm: 2,
    gapYMm: 1.8,
    marginTopMm: 4,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['barcode'],
  },
  {
    id: 'a4_diecut_24',
    name: 'Stiker A4 Die-Cut 24-Up (70 × 37 mm · 3 × 8)',
    shortName: 'Stiker A4 24-Up (70 × 37 mm)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Kertas stiker potong pabrik A4 isi 24 (Avery / Golden Cock / Camel), presisi tinggi untuk printer A4.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 8,
    itemWidthMm: 70,
    itemHeightMm: 37,
    gapXMm: 0,
    gapYMm: 0,
    marginTopMm: 0.5,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label', 'barcode'],
    badge: 'Presisi A4',
  },
  {
    id: 'a4_diecut_21',
    name: 'Stiker A4 Die-Cut 21-Up (63,5 × 38,1 mm · 3 × 7)',
    shortName: 'Stiker A4 21-Up (63,5 × 38,1 mm)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Standar Avery L7160 (3 × 7 = 21 stiker/lembar A4), cocok untuk label punggung & barcode.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 7,
    itemWidthMm: 63.5,
    itemHeightMm: 38.1,
    gapXMm: 2.5,
    gapYMm: 0,
    marginTopMm: 15.1,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label', 'barcode'],
  },
  {
    id: 'a4_diecut_12',
    name: 'Stiker A4 Die-Cut 12-Up (63,5 × 72 mm · 3 × 4)',
    shortName: 'Stiker A4 12-Up (63,5 × 72 mm)',
    category: 'stiker_potong',
    categoryLabel: 'Stiker Siap Kupas (Tom & Jerry / Die-Cut)',
    description: 'Stiker potong pabrik A4 ukuran besar (12/lembar), sangat jelas untuk label punggung + barcode.',
    paperWidthMm: 210,
    paperHeightMm: 297,
    cols: 3,
    rows: 4,
    itemWidthMm: 63.5,
    itemHeightMm: 72,
    gapXMm: 2.5,
    gapYMm: 0,
    marginTopMm: 4.5,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label'],
  },

  // =========================================================================
  // 4. STIKER THERMAL ROLL (PRINTER BARCODE KHUSUS)
  // =========================================================================
  {
    id: 'thermal_60x40',
    name: 'Stiker Thermal Roll 60 × 40 mm (1 Label/Potong)',
    shortName: 'Thermal 60 × 40 mm',
    category: 'thermal',
    categoryLabel: 'Printer Stiker Thermal Roll',
    description: 'Label roll thermal 60 × 40 mm (Xprinter / Blueprint / Zebra), muat Call Number + Barcode lengkap.',
    paperWidthMm: 60,
    paperHeightMm: 40,
    cols: 1,
    rows: 1,
    itemWidthMm: 56,
    itemHeightMm: 36,
    gapXMm: 0,
    gapYMm: 0,
    marginTopMm: 2,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['label', 'barcode'],
    badge: 'Thermal',
  },
  {
    id: 'thermal_50x30',
    name: 'Stiker Thermal Roll 50 × 30 mm (1 Label/Potong)',
    shortName: 'Thermal 50 × 30 mm',
    category: 'thermal',
    categoryLabel: 'Printer Stiker Thermal Roll',
    description: 'Label roll thermal 50 × 30 mm standar toko & perpustakaan, cepat untuk cetak barcode massal.',
    paperWidthMm: 50,
    paperHeightMm: 30,
    cols: 1,
    rows: 1,
    itemWidthMm: 46,
    itemHeightMm: 26,
    gapXMm: 0,
    gapYMm: 0,
    marginTopMm: 2,
    isDieCut: true,
    defaultCutLines: false,
    recommendedFor: ['barcode', 'label'],
    badge: 'Thermal',
  },
];

export function getDefaultPaperPresetId(mode: PrintPaperMode): string {
  if (mode === 'kartu_inventaris') return 'a4_kartu_4';
  if (mode === 'barcode') return 'a4_barcode_24';
  return 'a4_label_15';
}

export function getPaperPresetById(id?: string, fallbackMode: PrintPaperMode = 'label'): PrintPaperPreset {
  const found = PRINT_PAPER_PRESETS.find((p) => p.id === id);
  if (found) return found;
  const defId = getDefaultPaperPresetId(fallbackMode);
  return PRINT_PAPER_PRESETS.find((p) => p.id === defId) || PRINT_PAPER_PRESETS[0];
}

/**
 * Returns the effective layout grid for a given preset + mode + kartuCardSize.
 * For example, "Stiker A4 Utuh Rapat" fits 3x6 labels OR 4x9 barcodes,
 * and "A4 / F4 BC" respects kartuCardSize ('standar' 75x125mm vs 'besar' 90x140mm).
 */
export function resolvePaperLayout(
  preset: PrintPaperPreset,
  mode: PrintPaperMode,
  kartuCardSize: 'standar' | 'besar' = 'standar'
): {
  cols: number;
  rows: number;
  itemWidthMm: number;
  itemHeightMm: number;
  gapXMm: number;
  gapYMm: number;
  marginTopMm: number;
  perPage: number;
} {
  if (mode === 'barcode' && preset.id === 'stiker_a4_utuh_rapat') {
    return {
      cols: 4,
      rows: 9,
      itemWidthMm: 48,
      itemHeightMm: 29,
      gapXMm: 2.5,
      gapYMm: 2.5,
      marginTopMm: 8,
      perPage: 36,
    };
  }
  if (mode === 'barcode' && preset.id === 'stiker_f4_utuh_rapat') {
    return {
      cols: 4,
      rows: 10,
      itemWidthMm: 49,
      itemHeightMm: 29.5,
      gapXMm: 2.5,
      gapYMm: 2.2,
      marginTopMm: 8,
      perPage: 40,
    };
  }
  if (mode === 'kartu_inventaris') {
    const targetW = kartuCardSize === 'besar' ? 90 : 75;
    const targetH = kartuCardSize === 'besar' ? 140 : 125;
    if (preset.id === 'a4_kartu_4' || preset.id === 'stiker_a4_kartu_4') {
      return {
        cols: 2,
        rows: 2,
        itemWidthMm: targetW,
        itemHeightMm: targetH,
        gapXMm: kartuCardSize === 'besar' ? 8 : 12,
        gapYMm: kartuCardSize === 'besar' ? 6 : 14,
        marginTopMm: kartuCardSize === 'besar' ? 5.5 : 16,
        perPage: 4,
      };
    }
    if (preset.id === 'f4_kartu_4') {
      return {
        cols: 2,
        rows: 2,
        itemWidthMm: targetW,
        itemHeightMm: targetH,
        gapXMm: 10,
        gapYMm: 14,
        marginTopMm: kartuCardSize === 'besar' ? 18 : 26,
        perPage: 4,
      };
    }
    if (preset.id === 'a5_kartu_2') {
      return {
        cols: 1,
        rows: 1,
        itemWidthMm: targetW,
        itemHeightMm: targetH,
        gapXMm: 0,
        gapYMm: 0,
        marginTopMm: Math.max(8, (preset.paperHeightMm - targetH) / 2),
        perPage: 1,
      };
    }
  }

  return {
    cols: preset.cols,
    rows: preset.rows,
    itemWidthMm: preset.itemWidthMm,
    itemHeightMm: preset.itemHeightMm,
    gapXMm: preset.gapXMm,
    gapYMm: preset.gapYMm,
    marginTopMm: preset.marginTopMm,
    perPage: preset.cols * preset.rows,
  };
}
