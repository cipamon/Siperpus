/**
 * Sensitive, instant, zero-dependency fuzzy search helper for OPAC & E-Book catalogs.
 * Handles:
 * - Case, punctuation, and accent/diacritic insensitivity
 * - Multi-word & out-of-order token matching (e.g. "laskar andrea")
 * - Indonesian school Roman numeral / digit equivalence (X <-> 10, XI <-> 11, XII <-> 12, I-VI <-> 1-6)
 * - Partial word / prefix matching (e.g. "matem" -> "Matematika")
 * - Light typo tolerance (1 edit / adjacent swap for tokens >= 4 chars)
 * - Relevance scoring so best matches always appear first
 */

const ROMAN_DIGIT_EQUIV: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
  xi: '11',
  xii: '12',
  '1': 'i',
  '2': 'ii',
  '3': 'iii',
  '4': 'iv',
  '5': 'v',
  '6': 'vi',
  '7': 'vii',
  '8': 'viii',
  '9': 'ix',
  '10': 'x',
  '11': 'xi',
  '12': 'xii',
};

export function normalizeSearchText(raw?: string | number | null): string {
  if (raw == null) return '';
  return String(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function tokenizeSearchQuery(rawQuery: string): string[] {
  const norm = normalizeSearchText(rawQuery);
  if (!norm) return [];
  return Array.from(new Set(norm.split(' ').filter(Boolean)));
}

/**
 * Checks if query token `a` is within 1 edit (insert/delete/substitute/transpose)
 * of target word `b`. Fast early exit for length difference > 1.
 */
function isWithinOneEdit(a: string, b: string): boolean {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la < 4 || lb < 4) return false;

  // Allow fuzzy match against word prefix of equal/near length for long words (e.g. "matemtika" vs "matematika")
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    edits++;
    if (edits > 1) return false;

    // Adjacent transposition (e.g. "sejrah" -> "sejarah", "fiiska" -> "fisika")
    if (i + 1 < la && j + 1 < lb && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2;
      j += 2;
      continue;
    }

    if (la > lb) {
      i++;
    } else if (lb > la) {
      j++;
    } else {
      i++;
      j++;
    }
  }
  if (i < la || j < lb) edits++;
  return edits <= 1;
}

export interface PreparedSearchQuery {
  rawLower: string;
  normalized: string;
  tokens: string[];
  tokenEquivs: string[][];
}

export function prepareSensitiveQuery(rawQuery: string): PreparedSearchQuery | null {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return null;
  const tokens = Array.from(new Set(normalized.split(' ').filter(Boolean)));
  if (tokens.length === 0) return null;
  const tokenEquivs = tokens.map((t) => {
    const eq = ROMAN_DIGIT_EQUIV[t];
    return eq ? [t, eq] : [t];
  });
  return {
    rawLower: rawQuery.toLowerCase().trim(),
    normalized,
    tokens,
    tokenEquivs,
  };
}

/**
 * Returns relevance score (>0 = match, 0 = no match).
 * `primaryText` should be the book title; `secondaryText` should combine author, publisher, subject, ISBN, DDC, etc.
 */
export function scoreSensitiveMatch(
  prepared: PreparedSearchQuery,
  primaryText: string,
  secondaryText = '',
  allowFuzzy = true
): number {
  const normPrimary = normalizeSearchText(primaryText);
  const normSecondary = secondaryText ? normalizeSearchText(secondaryText) : '';
  const combined = normSecondary ? `${normPrimary} ${normSecondary}` : normPrimary;
  if (!combined) return 0;

  let score = 0;

  // Fast exact / phrase bonuses on title
  if (normPrimary === prepared.normalized) {
    return 1000;
  }
  if (normPrimary.startsWith(prepared.normalized)) {
    score += 260;
  } else if (normPrimary.includes(prepared.normalized)) {
    score += 180;
  } else if (combined.includes(prepared.normalized)) {
    score += 110;
  }

  // Lazy word split only when needed
  let primaryWords: string[] | null = null;
  let allWords: string[] | null = null;

  let matchedCount = 0;
  let titleTokenHits = 0;
  let fuzzyHits = 0;

  for (let i = 0; i < prepared.tokens.length; i++) {
    const variants = prepared.tokenEquivs[i];
    const primaryTok = prepared.tokens[i];
    let matched = false;

    // 1. Fast substring check for normal tokens (>=2 chars) or word-boundary check for 1-char / Roman tokens
    if (variants.length > 1 || primaryTok.length === 1) {
      if (!primaryWords) primaryWords = normPrimary ? normPrimary.split(' ') : [];
      if (!allWords) allWords = combined.split(' ');
      if (variants.some((v) => primaryWords!.includes(v))) {
        matched = true;
        titleTokenHits++;
        score += 36;
      } else if (variants.some((v) => allWords!.includes(v))) {
        matched = true;
        score += 18;
      } else if (primaryTok.length >= 2 && normPrimary.includes(primaryTok)) {
        matched = true;
        titleTokenHits++;
        score += 20;
      } else if (primaryTok.length >= 2 && combined.includes(primaryTok)) {
        matched = true;
        score += 10;
      }
    } else if (normPrimary.includes(primaryTok)) {
      matched = true;
      titleTokenHits++;
      // Boost prefix/word-start match
      if (normPrimary.startsWith(primaryTok) || normPrimary.includes(` ${primaryTok}`)) {
        score += 42;
      } else {
        score += 24;
      }
    } else if (normSecondary.includes(primaryTok)) {
      matched = true;
      if (normSecondary.startsWith(primaryTok) || normSecondary.includes(` ${primaryTok}`)) {
        score += 20;
      } else {
        score += 12;
      }
    }

    // 2. Fuzzy 1-edit check for typo tolerance (tokens >= 4 chars only)
    if (!matched && allowFuzzy && primaryTok.length >= 4) {
      if (!allWords) allWords = combined.split(' ');
      const fuzzyWordHit = allWords.some((w) => {
        if (w.length < 4) return false;
        if (Math.abs(w.length - primaryTok.length) <= 1 && isWithinOneEdit(primaryTok, w)) {
          return true;
        }
        // Check against prefix of longer word (e.g. "matemtika" vs "matematika")
        if (w.length > primaryTok.length && isWithinOneEdit(primaryTok, w.slice(0, primaryTok.length))) {
          return true;
        }
        return false;
      });
      if (fuzzyWordHit) {
        matched = true;
        fuzzyHits++;
        score += 8;
      }
    }

    if (matched) matchedCount++;
  }

  // Require ALL tokens to match so multi-word searches stay crisp and accurate
  if (matchedCount < prepared.tokens.length) {
    return 0;
  }

  if (titleTokenHits === prepared.tokens.length) {
    score += 65;
  }
  if (fuzzyHits === 0) {
    score += 15;
  }

  return score;
}
