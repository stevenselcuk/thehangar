/** Pure helpers for the onboarding identity flow. */

export const NAME_MIN = 2;
export const NAME_MAX = 24;

/** Trim and collapse internal whitespace. */
export const normalizeName = (raw: string): string => raw.trim().replace(/\s+/g, ' ');

/** Returns an error message, or null when the name is acceptable. */
export const validateName = (raw: string): string | null => {
  const name = normalizeName(raw);
  if (name.length < NAME_MIN) return `Minimum ${NAME_MIN} characters.`;
  if (name.length > NAME_MAX) return `Maximum ${NAME_MAX} characters.`;
  return null;
};

/** "Jane Q. Public" -> "JQP"; "Ozzy" -> "OZ". Max three letters. */
export const deriveInitials = (raw: string): string => {
  const words = normalizeName(raw)
    .split(' ')
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (words.length === 0) return '--';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
};

/** Small deterministic string hash (FNV-1a). */
export const hashString = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** Auth code printed under the barcode. Safe for any unicode (no btoa). */
export const authCode = (name: string, employeeId: string): string =>
  `AUTH-${hashString(`${name}|${employeeId}`).toString(16).toUpperCase().padStart(8, '0')}`;

/** Bar widths (1-4px) for a deterministic barcode derived from the seed. */
export const barcodeBars = (seed: string, count = 36): number[] => {
  let h = hashString(seed) || 1;
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    // xorshift32
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    bars.push((h % 4) + 1);
  }
  return bars;
};
