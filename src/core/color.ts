import { lerp } from './math';

/** Lighten (amount > 0) or darken (< 0) a "#rrggbb" or "rgb(...)" colour. */
export function mix(color: string, amount: number) {
  const n = Number.parseInt(color.slice(1), 16);
  const rgb = color[0] === '#' ? [n >> 16, (n >> 8) & 255, n & 255] : (color.match(/\d+/g) ?? []).map(Number);
  return `rgb(${rgb.map((v) => Math.round(amount > 0 ? lerp(v, 255, amount) : lerp(v, 0, -amount))).join(',')})`;
}

export const CREAM = '#f3ead0';
export const WOOD = '#d9b27a';

/** Spots at dusk have light text on a dark sky. */
export const isDark = (palette: { ink: string }) => palette.ink > '#8';
