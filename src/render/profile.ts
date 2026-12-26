import { mix } from '../core/color';
import { TAU } from '../core/math';
import { viewport } from '../core/viewport';
import { isSolid } from '../game/course';
import { app, hillAt, pavement } from '../game/state';
import { ctx } from './canvas';
import { inked } from './ink';

const MARGIN = 22;

/** The end screen: the whole line from the side, with the ride drawn along it. */
export function drawProfile() {
  const { width, height, landscape } = viewport;
  const g = app.run;
  const { palette } = g.spot;
  const lowest = pavement(g.length);
  const scaleX = (width - 2 * MARGIN) / g.length;
  const hillScale = g.heights ? (height * (landscape ? 0.22 : 0.2)) / -hillAt(g.length) : 0;
  const scaleZ = g.heights
    ? Math.min(34, height * 0.07)
    : Math.min(70, (height * (landscape ? 0.3 : 0.25)) / (1.2 - lowest));
  const base = g.heights ? height * (landscape ? 0.5 : 0.4) : height * (landscape ? 0.68 : 0.6) + lowest * scaleZ;
  const screenX = (x: number) => MARGIN + x * scaleX;
  const screenY = (x: number, z: number) => base - z * scaleZ - hillAt(x) * hillScale;
  const end = screenY(g.length, lowest);

  ctx.fillStyle = inked(palette.walk);
  ctx.beginPath();
  ctx.moveTo(0, screenY(0, 0));
  for (let q = 0; q <= g.length; q += 0.25) ctx.lineTo(screenX(q), screenY(q, pavement(q)));
  ctx.lineTo(width, end);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();

  for (const o of g.obstacles) {
    const a = screenX(o.x);
    const b = screenX(o.end);
    const [za, zb] = [screenY(o.x, o.base), screenY(o.end, o.base)];
    const slab = (h: number, color: string) => {
      const right = Math.max(b, a + 3);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a, za + 1);
      ctx.lineTo(right, zb + 1);
      ctx.lineTo(right, zb + h);
      ctx.lineTo(a, za + h);
      ctx.fill();
    };
    if (o.kind === 'gap') slab(12, inked(palette.wallB));
    else if (isSolid(o)) slab(-o.height * scaleZ, inked(palette.wallB));
    ctx.beginPath();
    ctx.arc((a + b) / 2, g.heights ? zb + 24 : end + 26, 5, 0, TAU);
    ctx.fillStyle = o.done ? inked(palette.mark) : inked(mix(palette.walk, -0.3));
    ctx.fill();
  }

  /* the ride draws itself in 1.6 s */
  const drawn = g.x * Math.min(1, (app.time - g.endedAt) / 1.6);
  let penDown = false;
  ctx.strokeStyle = inked(palette.mark);
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const p of g.path) {
    if (!p) {
      penDown = false;
      continue;
    }
    if (p[0] > drawn) break;
    if (penDown) ctx.lineTo(screenX(p[0]), screenY(p[0], p[1]));
    else ctx.moveTo(screenX(p[0]), screenY(p[0], p[1]));
    penDown = true;
  }
  ctx.stroke();
}
