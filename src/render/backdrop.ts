import { mix } from '../core/color';
import { lerp, TAU } from '../core/math';
import { viewport } from '../core/viewport';
import type { City, Palette } from '../game/spots';
import { ctx } from './canvas';
import { look, tint } from './look';
import { fixedRandom } from './random';

const BRIDGE = '#b3472d';

/** The skyline, drawn flat on the horizon at screen height `horizon`. `x` is the camera's place on the line. */
export function drawBackdrop(palette: Palette, city: City | undefined, horizon: number, x: number) {
  const { width, height, landscape } = viewport;
  const unit = Math.min(width, height) / 100;
  const middle = width * (landscape ? 0.5 : 0.62);

  const shape = (color: string, ...points: [x: number, up: number][]) => {
    ctx.fillStyle = tint(color, 50)[0];
    ctx.beginPath();
    points.forEach(([a, up], i) => {
      if (i) ctx.lineTo(a, horizon - up * unit);
      else ctx.moveTo(a, horizon - up * unit);
    });
    ctx.fill();
  };
  const hills = (color: string, size: number, frequency: number, offset: number) => {
    ctx.fillStyle = tint(color, 50)[0];
    ctx.beginPath();
    ctx.moveTo(0, horizon + 2);
    for (let q = 0; q <= width + 8; q += 8) {
      const t = (q / unit) * frequency + offset + x * 0.05;
      ctx.lineTo(q, horizon - unit * size * (1 + 0.45 * Math.sin(t) + 0.3 * Math.sin(t * 2.3 + 1)));
    }
    ctx.lineTo(width + 8, horizon + 2);
    ctx.fill();
  };
  const block = (color: string, left: number, w: number, h: number, up = 0) => {
    ctx.fillStyle = tint(color, 50)[0];
    ctx.fillRect(left, horizon - (h + up) * unit, w, h * unit + 1);
  };

  function losAngeles() {
    hills(mix(palette.wallB, 0.25), 13, 0.035, 1);
    hills(palette.wallB, 7, 0.06, 4);
    for (let i = 0; i < 9; i++)
      block(mix(palette.wallB, -0.12), middle + (i - 4) * 3.4 * unit, 2.8 * unit, 6 + fixedRandom(i) * 13);
  }

  function philadelphia() {
    const far = mix(palette.walk, 0.18);
    for (let i = 0; i < 13; i++)
      block(
        i % 2 ? far : mix(palette.wallB, 0.2),
        middle + (i - 6.5) * 6 * unit,
        5 * unit,
        8 + fixedRandom(i + 3) * 16,
      );
    /* city hall with a clock tower */
    const wall = mix(palette.road, -0.22);
    const trim = mix(palette.road, -0.4);
    block(wall, middle - 9 * unit, 18 * unit, 11);
    block(wall, middle - 3 * unit, 6 * unit, 27);
    block(trim, middle - 3.6 * unit, 7.2 * unit, 1.4, 26);
    shape(
      trim,
      [middle - 2.6 * unit, 28],
      [middle + 2.6 * unit, 28],
      [middle + 0.5 * unit, 36],
      [middle - 0.5 * unit, 36],
    );
    block(trim, middle - 0.35 * unit, 0.7 * unit, 4, 36);
    ctx.fillStyle = palette.sun;
    ctx.beginPath();
    ctx.arc(middle, horizon - 22 * unit, 1.7 * unit, 0, TAU);
    ctx.fill();
  }

  function sanFrancisco() {
    hills(mix(palette.walk, 0.18), 9, 0.05, 2);
    const y = (up: number) => horizon - up * unit;
    const [near, far] = [middle - 26 * unit, middle + 20 * unit];
    /* red suspension bridge: main cable, hangers, deck, towers */
    ctx.strokeStyle = tint(BRIDGE, 50)[0];
    ctx.lineWidth = unit * 0.8;
    ctx.beginPath();
    ctx.moveTo(near - 34 * unit, y(7));
    ctx.quadraticCurveTo(near - 10 * unit, y(9), near, y(31));
    ctx.quadraticCurveTo((near + far) / 2, y(-12), far, y(31));
    ctx.quadraticCurveTo(far + 10 * unit, y(9), far + 34 * unit, y(7));
    ctx.stroke();
    ctx.lineWidth = unit * 0.3;
    ctx.beginPath();
    for (let k = 1; k < 12; k++) {
      const v = k / 12;
      const q = lerp(near, far, v);
      ctx.moveTo(q, y(31 * (1 - v) ** 2 + 2 * v * (1 - v) * -12 + 31 * v * v));
      ctx.lineTo(q, y(7));
    }
    ctx.stroke();
    block(BRIDGE, 0, width, 1.3, 6.4);
    for (const tower of [near, far]) {
      block(BRIDGE, tower - 2.1 * unit, 1.3 * unit, 33);
      block(BRIDGE, tower + 0.8 * unit, 1.3 * unit, 33);
      for (const up of [13, 20, 27]) block(BRIDGE, tower - 2 * unit, 4 * unit, 1.3, up);
    }
    if (look.name) return;
    /* fog */
    ctx.fillStyle = mix(palette.sky, 0.28);
    for (const [left, up, w] of [
      [-10, 4.5, 60],
      [45, 3, 70],
      [10, 11, 34],
    ]) {
      ctx.beginPath();
      ctx.ellipse(left * unit + width * 0.2, y(up), w * unit * 0.6, 2.2 * unit, 0, 0, TAU);
      ctx.fill();
    }
  }

  if (city === 'la') losAngeles();
  else if (city === 'philly') philadelphia();
  else if (city === 'sf') sanFrancisco();
  else hills(mix(palette.wallB, 0.22), 8, 0.045, 1);
}
