// PROTOTYPE: three looks on the real scene
import { app } from '../game/state';
import { ctx } from './canvas';

export type Look = '' | 'print' | 'video' | 'sect';
export const look = { name: '' as Look, raw: false };
Object.assign(window, { look });

const rgb = (c: string) => {
  if (c[0] === '#') {
    const n = Number.parseInt(c.slice(1, 7), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  return (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
};
const css = (v: number[]) => `rgb(${v.map((x) => Math.round(Math.max(0, Math.min(255, x)))).join(',')})`;
const blend = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (v: number[]) => (0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2]) / 255;

const tiles: Record<string, CanvasPattern> = {};
function tile(key: string, size: number, paint: (x: CanvasRenderingContext2D) => void) {
  if (!tiles[key]) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d') as CanvasRenderingContext2D;
    paint(x);
    tiles[key] = ctx.createPattern(c, 'repeat') as CanvasPattern;
    tiles[key].setTransform(new DOMMatrix().scale(0.5));
  }
  return tiles[key];
}
const dots = (ink: string, radius: number) =>
  tile(`dots${ink}${radius}`, 10, (x) => {
    x.fillStyle = ink;
    for (const [a, b] of [
      [0, 0],
      [10, 0],
      [0, 10],
      [10, 10],
      [5, 5],
    ]) {
      x.beginPath();
      x.arc(a, b, radius, 0, 7);
      x.fill();
    }
  });
const noise = (strength: number) =>
  tile(`noise${strength}`, 256, (x) => {
    const d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = Math.random() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = Math.random() ** 2 * strength;
    }
    x.putImageData(d, 0, 0);
  });

/** What to fill a shape with; the second one goes on top. */
export function tint(color: string, depth: number): [string, CanvasPattern | null] {
  if (!look.name || color.startsWith('rgba')) return [color, null];
  const { palette } = app.run.spot;
  const v = rgb(color);
  const l = lum(v);
  const ink = rgb('#1f1b18');
  const sat = Math.max(...v) - Math.min(...v);
  if (look.name === 'print') {
    if (look.raw) return [color, null];
    const paper = rgb(palette.road);
    const mid = rgb(palette.wallB);
    if (sat > 95 && v[0] > v[2] + 85 && l < 0.5 && color !== palette.wallB) return [css(rgb(palette.mark)), null];
    if (color === palette.walk) return [css(paper), dots(css(mid), 3)];
    if (l > 0.74) return [css(paper), null];
    if (l > 0.6) return [css(paper), dots(css(mid), 2)];
    if (l > 0.44) return [css(mid), null];
    if (l > 0.3) return [css(mid), dots(css(ink), 2.6)];
    return [css(ink), null];
  }
  if (look.name === 'video') {
    const grey = [l * 255, l * 255, l * 255];
    let c = blend(v, grey, look.raw ? 0.1 : 0.42);
    c = c.map((x) => (x / 255) ** 1.25 * 235);
    return [
      css(
        look.raw
          ? c
          : blend(c, blend(rgb(palette.sky), [120, 118, 112], 0.35), Math.min(0.75, Math.max(0, depth - 8) / 60)),
      ),
      null,
    ];
  }
  if (look.raw) return [color, null];
  const base = rgb(palette.sky);
  const accent = sat > 110 && v[0] > v[2] + 70 && l < 0.5;
  if (accent) return [css(rgb(palette.mark)), null];
  return [css(blend(ink, blend(base, [255, 255, 255], 0.12), Math.min(1, 0.12 + Math.round(l * 6) / 6))), null];
}

export function drawSky(width: number, height: number, horizon: number) {
  const { palette } = app.run.spot;
  const sky = rgb(palette.sky);
  if (look.name === 'video') {
    const g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, css(blend(sky, [70, 74, 78], 0.62)));
    g.addColorStop(0.75, css(blend(sky, [140, 134, 124], 0.4)));
    g.addColorStop(1, css(blend(sky, rgb(palette.sun), 0.25)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
  if (look.name === 'print') {
    ctx.fillStyle = palette.sky;
    ctx.fillRect(0, 0, width, height);
    [0.6, 1, 1.5, 2, 2.6].forEach((r, i) => {
      ctx.fillStyle = dots(palette.sun, r);
      ctx.fillRect(0, (horizon * i) / 5, width, horizon / 5 + 1);
    });
  }
  if (look.name === 'sect') {
    ctx.fillStyle = css(blend(sky, [255, 255, 255], 0.12));
    ctx.fillRect(0, 0, width, height);
  }
}

export function finish(width: number, height: number) {
  if (!look.name) return;
  ctx.fillStyle = noise(look.name === 'video' ? 60 : 34);
  ctx.save();
  ctx.translate(-Math.random() * 100, -Math.random() * 100);
  ctx.fillRect(0, 0, width + 100, height + 100);
  ctx.restore();
  if (look.name !== 'video') return;
  ctx.fillStyle = 'rgba(0,0,0,.09)';
  for (let y = 0; y < height; y += 3) ctx.fillRect(0, y, width, 1);
  const g = ctx.createRadialGradient(width / 2, height * 0.55, height * 0.28, width / 2, height * 0.55, height * 0.66);
  g.addColorStop(0, 'rgba(10,8,6,0)');
  g.addColorStop(1, 'rgba(10,8,6,.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}
