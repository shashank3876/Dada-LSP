/**
 * Identity verification & fuzzy matching helpers used by the FinBox-free KYC & BRE pipeline.
 */

const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'smt', 'kumari', 'late']);

export function normalizePersonName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !HONORIFICS.has(token))
    .sort()
    .join(' ');
}

function bigrams(str: string): string[] {
  const clean = str.replace(/\s+/g, '');
  if (clean.length < 2) return [clean];
  const pairs: string[] = [];
  for (let i = 0; i < clean.length - 1; i++) {
    pairs.push(clean.slice(i, i + 2));
  }
  return pairs;
}

/**
 * Computes Sørensen–Dice token-sorted similarity score (0 to 100) resilient to
 * Indian name ordering differences (e.g. "Kumar Rajesh" vs "Shri Rajesh Kumar").
 */
export function calculateNameSimilarity(nameA: string, nameB: string): number {
  const normA = normalizePersonName(nameA);
  const normB = normalizePersonName(nameB);

  if (!normA || !normB) return 0;
  if (normA === normB) return 100;

  // Handle initial expansion edge case, e.g. "rajesh k" vs "rajesh kumar"
  const tokensA = normA.split(' ');
  const tokensB = normB.split(' ');
  if (tokensA.length === tokensB.length && tokensA.length >= 2) {
    let allTokensCompatible = true;
    let exactTokenMatches = 0;
    for (let i = 0; i < tokensA.length; i++) {
      const a = tokensA[i];
      const b = tokensB[i];
      if (a === b) {
        exactTokenMatches++;
      } else if ((a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b))) {
        // Initial matches full name token
      } else {
        allTokensCompatible = false;
      }
    }
    if (allTokensCompatible && exactTokenMatches >= 1) {
      return 90;
    }
  }

  const bgA = bigrams(normA);
  const bgB = bigrams(normB);
  const counts = new Map<string, number>();

  for (const bg of bgA) {
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }

  let intersection = 0;
  for (const bg of bgB) {
    const count = counts.get(bg) || 0;
    if (count > 0) {
      intersection++;
      counts.set(bg, count - 1);
    }
  }

  return Math.round(((2 * intersection) / (bgA.length + bgB.length)) * 100);
}

export function isValidPanFormat(pan: string): boolean {
  if (!pan) return false;
  return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan.trim().toUpperCase());
}

export function isValidIfscFormat(ifsc: string): boolean {
  if (!ifsc) return false;
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.trim().toUpperCase());
}
