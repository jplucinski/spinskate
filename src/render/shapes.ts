import { mix } from '../core/color';
import { lerp, TAU } from '../core/math';
import type { Vec3 } from '../core/vector';
import { eyeFrom, toScreen, toView } from './camera';
import { ctx } from './canvas';
import { look, tint } from './look';

/** Nothing closer to the camera than this is drawn. */
const NEAR = 0.4;

interface Stroke {
  color: string;
  width: number;
}

function clipToNear(view: Vec3[], open: boolean) {
  const kept: Vec3[] = [];
  view.forEach((a, i) => {
    const b = view[(i + 1) % view.length];
    if (a[2] > NEAR) kept.push(a);
    if (open && i === view.length - 1) return;
    if (a[2] > NEAR !== b[2] > NEAR) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      kept.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), NEAR + 1e-4]);
    }
  });
  return kept;
}

function draw(points: Vec3[], fill: string | null, stroke: Stroke | null, open: boolean) {
  const visible = clipToNear(points.map(toView), open);
  if (visible.length < 2) return;
  ctx.beginPath();
  visible.forEach((v, i) => {
    const [x, y] = toScreen(v);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  if (!open) ctx.closePath();
  const depth = visible.reduce((s, v) => s + v[2], 0) / visible.length;
  if (fill) {
    const [flat, over] = tint(fill, depth);
    ctx.fillStyle = flat;
    ctx.fill();
    if (over) {
      ctx.fillStyle = over;
      ctx.fill();
    }
    if (look.name === 'sect' && !look.raw && depth < 26 && !fill.startsWith('rgba')) {
      ctx.strokeStyle = 'rgba(31,27,24,.55)';
      ctx.lineWidth = Math.min(1.1, 9 / depth);
      ctx.stroke();
      return;
    }
  }
  if (stroke) {
    ctx.strokeStyle = tint(stroke.color, depth)[0];
    ctx.lineWidth = stroke.width;
    ctx.stroke();
  }
}

export const polygon = (points: Vec3[], fill: string) => draw(points, fill, null, false);

/** With a hairline in its own colour, so that neighbours leave no gap. */
export const sealed = (points: Vec3[], fill: string, width = 0.6) => draw(points, fill, { color: fill, width }, false);

export const polyline = (points: Vec3[], color: string, width: number) => draw(points, null, { color, width }, true);

export const line = (a: Vec3, b: Vec3, color: string, width: number) => polyline([a, b], color, width);

/** Flat rectangle lying at height z. */
export const floor = (x0: number, x1: number, y0: number, y1: number, z: number): Vec3[] => [
  [x0, y0, z],
  [x1, y0, z],
  [x1, y1, z],
  [x0, y1, z],
];

/** Points of a circle; `place` puts them in the world. */
export const circle = (n: number, radius: number, place: (u: number, v: number) => Vec3): Vec3[] =>
  Array.from({ length: n }, (_, i) => place(radius * Math.cos((i / n) * TAU), radius * Math.sin((i / n) * TAU)));

export const disc = (x: number, y: number, z: number, radius: number, color: string, n = 28) =>
  polygon(
    circle(n, radius, (u, v) => [x + u, y + v, z]),
    color,
  );

/** Solid without outlines: light top, side, darker front. Only the faces turned to the camera. */
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) {
  const eye = eyeFrom((x0 + x1) / 2);
  const side = (y: number): Vec3[] => [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ];
  const front = (x: number): Vec3[] => [
    [x, y0, z0],
    [x, y1, z0],
    [x, y1, z1],
    [x, y0, z1],
  ];
  if (eye[1] > y1) sealed(side(y1), color, 0.7);
  if (eye[1] < y0) sealed(side(y0), color, 0.7);
  if (eye[0] < x0) sealed(front(x0), mix(color, -0.2), 0.7);
  if (eye[0] > x1) sealed(front(x1), mix(color, -0.2), 0.7);
  if (eye[2] > z1) sealed(floor(x0, x1, y0, y1, z1), mix(color, 0.2), 0.7);
}
