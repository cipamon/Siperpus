import { CustomEbookRuangBaca } from "../types/index";

export interface EbookSunnahCategoryInfo {
  id: number;
  name: string;
  slug: string;
  icon: string;
  description?: string;
}

export const EBOOK_SUNNAH_CATEGORIES: EbookSunnahCategoryInfo[] = [];

export const PRESET_EBOOK_SUNNAH_ALL: CustomEbookRuangBaca[] = [];
