/** WCAG contrast helpers for the Theme Studio. Accepts #rgb, #rrggbb (alpha is ignored). */

export function toHex6(hex: string): string | null {
  const m = hex.trim().match(/^#([0-9a-f]{3,8})$/i);
  if (!m) return null;
  let h = m[1]!.toLowerCase();
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  else if (h.length === 8) h = h.slice(0, 6);
  else if (h.length !== 6) return null;
  return `#${h}`;
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const h = toHex6(hex);
  if (!h) return 0;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** "AAA" ≥ 7, "AA" ≥ 4.5, "AA large" ≥ 3, otherwise "Low". */
export function contrastGrade(ratio: number): 'AAA' | 'AA' | 'AA large' | 'Low' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'Low';
}
