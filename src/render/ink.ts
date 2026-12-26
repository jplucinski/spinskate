import { isDark, mix } from '../core/color';
import { lerp } from '../core/math';
import type { Palette } from '../game/spots';
import { app } from '../game/state';
import { ctx } from './canvas';

/**
 * The look of the game: every spot is printed with one ink on paper of one colour, plus red.
 * Drawing code picks ordinary colours; here they become tones of the two, paler with distance, and get an outline.
 */

/** How the next shapes are drawn. */
export const pen = {
  /** thin line around every shape */
  outline: true,
  /** obstacles: thicker line and bright tops */
  heavy: false,
  /** colours as given, for the guide under the board */
  plain: false,
};

/** Tones are rounded to this many steps, like the layers of a print. */
const TONES = 9;
/** Metres: haze starts at `near`, and at `far` most of the tone is gone. */
const HAZE = { near: 12, far: 70, most: 0.78 };
const HAZE_STEPS = 8;

type Rgb = [number, number, number];

function parse(color: string): Rgb {
  if (color[0] !== '#') return (color.match(/\d+/g) ?? []).slice(0, 3).map(Number) as Rgb;
  const n = Number.parseInt(color.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const blend = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => lerp(v, b[i], t)) as Rgb;
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(',')})`;
const brightness = ([r, g, b]: Rgb) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;

/** Tones already worked out for the current spot. */
const known = new Map<string, string>();
let inks: { palette: Palette; dark: Rgb; light: Rgb; sky: Rgb; red: Map<string, Rgb>; line: string } | null = null;

function inksFor(palette: Palette) {
  if (inks?.palette === palette) return inks;
  known.clear();
  const sky = parse(palette.sky);
  const night = isDark(palette);
  const red = parse(night ? '#d2512f' : palette.mark);
  inks = {
    palette,
    sky,
    dark: night ? blend(sky, [0, 0, 0], 0.68) : blend(parse(palette.ink), sky, 0.06),
    light: night ? blend(sky, parse(palette.ink), 0.72) : blend(sky, [255, 255, 255], 0.3),
    red: new Map([
      [palette.mark, red],
      [mix(palette.mark, 0.2), blend(red, [255, 255, 255], 0.16)],
      [mix(palette.mark, 0.3), blend(red, [255, 255, 255], 0.3)],
      [mix(palette.mark, -0.2), blend(red, [0, 0, 0], 0.25)],
    ]),
    line: night ? css(blend(sky, [0, 0, 0], 0.75)) : palette.ink,
  };
  return inks;
}

/** The tone printed for a colour seen `depth` metres away. */
export function inked(color: string, depth = 0) {
  if (color.startsWith('rgba')) return color;
  const { dark, light, sky, red } = inksFor(app.run.spot.palette);
  if (pen.plain) {
    const tone = red.get(color);
    return tone ? css(tone) : color;
  }
  const far = Math.min(1, Math.max(0, (depth - HAZE.near) / (HAZE.far - HAZE.near)));
  const step = Math.round(far * HAZE_STEPS);
  const key = color + step;
  let tone = known.get(key);
  if (!tone) {
    const strength = Math.round(brightness(parse(color)) ** 1.35 * TONES) / TONES;
    tone = css(blend(red.get(color) ?? blend(dark, light, strength), sky, (step / HAZE_STEPS) * HAZE.most));
    known.set(key, tone);
  }
  return tone;
}

/** Outlines the current path; far away they would only blur the picture. */
export function outline(depth: number) {
  if (!pen.outline || pen.plain || depth > 34) return;
  ctx.strokeStyle = inksFor(app.run.spot.palette).line;
  ctx.globalAlpha = pen.heavy ? 0.95 : 0.6 * (1 - depth / 40);
  ctx.lineWidth = Math.min(pen.heavy ? 2 : 1.2, (pen.heavy ? 14 : 8) / depth);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

let grain: CanvasPattern | null = null;

function makeGrain() {
  const SIZE = 256;
  const tile = document.createElement('canvas');
  tile.width = tile.height = SIZE;
  const context = tile.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(SIZE, SIZE);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.fill(Math.random() < 0.5 ? 0 : 255, i, i + 3);
    image.data[i + 3] = Math.random() ** 2 * 40;
  }
  context.putImageData(image, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  pattern?.setTransform(new DOMMatrix().scale(0.6));
  return pattern;
}

/** Grain of the paper, moving a few times a second. */
export function drawGrain(width: number, height: number) {
  grain ??= makeGrain();
  if (!grain) return;
  const moment = Math.floor(app.time * 10);
  const [x, y] = [(moment * 57) % 150, (moment * 31) % 150];
  ctx.save();
  ctx.translate(-x, -y);
  ctx.fillStyle = grain;
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}
