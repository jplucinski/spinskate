import { mix } from '../core/color';
import type { Vec3 } from '../core/vector';
import type { City, Palette } from '../game/spots';
import { app, hillAt, pavement } from '../game/state';
import { camera } from './camera';
import { spotRandom } from './random';
import { box, line, polygon, polyline } from './shapes';

/** Length of one lot along the street. */
export const LOT = 7;

const WALL_Y = 5.4;
const POLE_Y = 3.9;
const POLE = '#3a332c';

/** One lot: which one, on which side of the street, and the tools to build on it. */
function createLot(index: number, side: 1 | -1, palette: Palette) {
  const wallY = side * WALL_Y;
  return {
    index,
    side,
    palette,
    start: index * LOT,
    wallY,
    random: (k: number) => spotRandom(index * 2 + side + k * 0.37),
    /** box between depths d0 and d1 behind the front wall */
    block(x0: number, x1: number, d0: number, d1: number, z0: number, z1: number, color: string) {
      const u = wallY + side * d0;
      const v = wallY + side * d1;
      box(x0, x1, Math.min(u, v), Math.max(u, v), z0, z1, color);
    },
    /** flat panel on the front wall: window, door, sign */
    pane(x0: number, x1: number, z0: number, z1: number, color: string, out = 0.01) {
      const y = wallY - side * out;
      polygon(
        [
          [x0, y, z0],
          [x1, y, z0],
          [x1, y, z1],
          [x0, y, z1],
        ],
        color,
      );
    },
    /** roller door with its slats, sometimes with a tag sprayed on it */
    shutter(x0: number, x1: number, z: number, height: number, color: string) {
      const y = wallY - side * 0.04;
      this.pane(x0, x1, z, z + height, mix(color, -0.4));
      for (let h = 0.24; h < height; h += 0.24) line([x0, y, z + h], [x1, y, z + h], mix(color, -0.65), 1);
      if (this.random(6) < 0.5) return;
      const step = (x1 - x0 - 0.5) / 21;
      polyline(
        Array.from({ length: 22 }, (_, k): Vec3 => {
          const wave = Math.sin(k * 1.7 + index) * Math.cos(k * 0.6);
          return [x0 + 0.25 + k * step, y - side * 0.02, z + height * 0.5 + 0.38 * wave];
        }),
        index % 3 ? palette.mark : '#ffffff',
        2,
      );
    },
  };
}

type Lot = ReturnType<typeof createLot>;

const builders: Record<City, (lot: Lot) => void> = {
  la: losAngeles,
  philly: philadelphia,
  sf: sanFrancisco,
};

/** What stands along the street, in the city's style. */
export function drawLot(index: number, side: 1 | -1, palette: Palette, city?: City) {
  (city ? builders[city] : trainingYard)(createLot(index, side, palette));
}

/** A wire hanging between two points. */
function wire([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, sag: number) {
  polyline(
    Array.from({ length: 9 }, (_, k): Vec3 => {
      const t = k / 8;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - 4 * sag * t * (1 - t)];
    }),
    POLE,
    1,
  );
}

/** Wooden pole with two arms; the wires run to the next one, two lots away. */
function powerPole({ index, side, start: x, block }: Lot) {
  if (index % 2) return;
  const foot = pavement(x);
  const rise = pavement(x + LOT * 2) - foot;
  const y = side * POLE_Y;
  const depth = POLE_Y - WALL_Y;
  block(x - 0.07, x + 0.07, depth - 0.07, depth + 0.07, foot, foot + 5.7, POLE);
  for (const [up, reach] of [
    [5.3, 0.75],
    [4.7, 0.5],
  ]) {
    line([x, y - reach, foot + up], [x, y + reach, foot + up], POLE, 3);
    for (const end of [-reach, reach]) wire([x, y + end, foot + up], [x + LOT * 2, y + end, foot + up + rise], 0.4);
  }
}

function fence({ start: A, wallY: y, palette }: Lot) {
  const end = A + LOT;
  const height = 2.2;
  const mesh = mix(palette.wallB, -0.3);
  const z = pavement(A + 0.1);
  for (let u = -2; u < LOT; u += 0.5) {
    const from = Math.max(0, -u);
    const to = Math.min(height, LOT - u);
    if (to <= from) continue;
    line([A + u + from, y, z + from], [A + u + to, y, z + to], mesh, 0.6);
    line([A + u + from, y, z + height - from], [A + u + to, y, z + height - to], mesh, 0.6);
  }
  for (let u = 0; u <= LOT; u += 1.75) line([A + u, y, z], [A + u, y, z + height], POLE, 1.5);
  line([A, y, z + height], [end, y, z + height], POLE, 1.5);
}

/** Warehouses with roller doors, yards behind chain-link, thin palms. */
function losAngeles(lot: Lot) {
  const { index: i, side, palette, start: A, random, pane } = lot;
  const end = A + LOT;
  const z = pavement(A);
  if (random(5) > 0.3) {
    const wall = [palette.wallB, palette.wallA, mix(palette.wallB, -0.2)][(i * i + (side > 0 ? 0 : 1)) % 3];
    const h = 2.6 + random(1) * 2.6;
    lot.block(A, end, 0, 6, pavement(end), z + h, wall);
    lot.block(A, end, -0.08, 0.15, z + h - 0.18, z + h + 0.12, mix(wall, -0.3));
    lot.shutter(A + 0.6, A + 3.3, z, 2, wall);
    pane(A + 4.4, A + 5.2, z, z + 1.75, mix(wall, -0.6));
    if (h > 3.6)
      for (let u = 0.5; u < 6.2; u += 0.95)
        pane(A + u, A + u + 0.65, z + 2.6, z + 3.15, mix(wall, random(u) > 0.3 ? -0.45 : 0.4));
  } else fence(lot);
  powerPole(lot);
  if (i % 3) return;

  /* a palm in a few strokes */
  const x = A + 5.4;
  const y = side * 4.3;
  const foot = pavement(x);
  const bend = (random(4) - 0.5) * 0.7;
  const top: Vec3 = [x, y + bend, foot + 5.6 + random(3) * 2.2];
  polyline([[x, y, foot], [x, y + bend * 0.35, (foot + top[2]) / 2], top], POLE, 2.5);
  for (let k = 0; k < 9; k++) {
    const a = -0.5 + (k / 8) * (Math.PI + 1);
    const at = (t: number): Vec3 => [
      x + Math.cos(a) * 0.5 * t,
      top[1] + Math.cos(a) * 1.05 * t,
      top[2] + Math.sin(a) * 0.6 * t - 0.75 * t * t,
    ];
    polygon([top, at(0.5), at(1), [at(0.45)[0], at(0.45)[1], at(0.45)[2] - 0.2]], POLE);
  }
}

/** Concrete slabs and flat brick blocks with fire escapes, street lamps. */
function philadelphia(lot: Lot) {
  const { index: i, side, palette, start: A, wallY, random, pane } = lot;
  const end = A + LOT;
  const z = pavement(A);
  const tall = random(9) > 0.5;
  const h = tall ? 7 + random(2) * 6 : 3.8 + random(2) * 1.6;
  const wall = tall ? mix(palette.walk, i % 2 ? 0.1 : -0.12) : i % 2 ? palette.wallA : palette.wallB;
  const inset = tall ? 0.8 : 0;
  lot.block(A + inset / 2, end - inset / 2, inset, 7, pavement(end), z + h, wall);
  if (tall) {
    /* bands of windows and a dark ground floor behind pillars */
    pane(A + 0.6, end - 0.6, z, z + 1.7, mix(wall, -0.6), -inset + 0.01);
    for (let u = 0.6; u < 6.6; u += 1.42) pane(A + u, A + u + 0.24, z, z + 1.7, wall, -inset + 0.03);
    for (let k = 2.2; k < h - 0.5; k += 0.85)
      pane(A + 0.7, end - 0.7, z + k, z + k + 0.42, mix(wall, -0.45), -inset + 0.01);
  } else {
    lot.shutter(A + 0.5, A + 2.9, z, 1.9, wall);
    pane(A + 5.6, A + 6.4, z, z + 1.7, mix(wall, -0.55));
    for (let k = 2.3; k < h - 0.8; k += 1.15)
      for (let u = 0.6; u < 6.4; u += 1.5) pane(A + u, A + u + 0.6, z + k, z + k + 0.75, mix(wall, -0.5));
    /* fire escape */
    const y = wallY - side * 0.4;
    for (let k = 2.2; k < h - 0.8; k += 1.15) {
      const up = z + k;
      line([A + 3.4, y, up], [A + 5.4, y, up], POLE, 2);
      line([A + 3.4, y, up + 0.4], [A + 5.4, y, up + 0.4], POLE, 1);
      line([A + 3.5, y, up], [A + 5.2, y, up + 1.15], POLE, 1.5);
    }
  }
  if (i % 2) return;
  /* street lamp leaning over the road */
  const x = A + 3.5;
  const y = side * POLE_Y;
  const foot = pavement(x);
  polyline(
    [
      [x, y, foot],
      [x, y, foot + 4.4],
      [x, y - side * 0.5, foot + 4.8],
      [x, y - side * 1.5, foot + 4.9],
    ],
    POLE,
    2.5,
  );
  line([x, y - side * 1.4, foot + 4.86], [x, y - side * 1.9, foot + 4.86], POLE, 5);
}

/** Narrow flats stepping down the hill: bay windows, garages, sharp gables, wires overhead. */
function sanFrancisco(lot: Lot) {
  const { index: i, side, palette, start: A, wallY: y, random, pane } = lot;
  const walls = [palette.wallA, palette.wallB, mix(palette.wallA, 0.3), mix(palette.wallB, -0.25)];
  for (const n of [1, 0]) {
    const a = A + n * 3.5 + 0.04;
    const b = a + 3.42;
    const z = pavement(a);
    const top = z + 3.1 + random(n) * 1.3;
    const wall = walls[(i * 3 + n + (side > 0 ? 0 : 2) + 400) % 4];
    const glass = mix(wall, -0.55);
    if (app.run.heights) {
      /* the plinth follows the slope, the house on it stays level */
      camera.level = null;
      polygon(
        [
          [a, y, 0],
          [b, y, 0],
          [b, y, hillAt(a) - hillAt(b)],
        ],
        mix(wall, -0.5),
      );
      camera.level = hillAt(a);
    }
    lot.block(a, b, 0, 5, pavement(b), top, wall);
    const front = y - side * 0.05;
    if (random(n + 3) > 0.5) {
      const m = (a + b) / 2;
      for (const [edge, shade] of [
        [b, -0.4],
        [a, -0.25],
      ])
        polygon(
          [
            [edge, front, top],
            [edge, y + side * 5, top],
            [m, y + side * 5, top + 1.3],
            [m, front, top + 1.3],
          ],
          mix(wall, shade),
        );
      polygon(
        [
          [a, front, top],
          [b, front, top],
          [m, front, top + 1.3],
        ],
        mix(wall, 0.12),
      );
    } else lot.block(a, b, -0.14, 0.2, top - 0.1, top + 0.3, mix(wall, -0.3));
    lot.shutter(a + 0.25, a + 1.45, z, 1.15, wall);
    lot.block(a + 1.6, b - 0.2, -0.5, 0, z + 1.2, top - 0.3, mix(wall, 0.1));
    for (let up = 1.45; up < top - z - 0.9; up += 1)
      for (const u of [1.75, 2.5]) pane(a + u, a + u + 0.5, z + up, z + up + 0.65, glass, 0.52);
    pane(a + 2.3, a + 2.95, z, z + 1.15, mix(wall, -0.65));
    camera.level = null;
  }
  powerPole(lot);
}

/** The training spot: a plain with concrete walls and a row of pylons. */
function trainingYard(lot: Lot) {
  const { index: i, side, palette, start: A, random } = lot;
  const z = pavement(A);
  if (random(0) > 0.45) {
    const h = 1.2 + random(1) * 2.6;
    const wall = random(2) > 0.5 ? palette.wallA : palette.walk;
    lot.block(A + 0.4, A + 5.6, 0.4, 3.4, z, z + h, wall);
    if (random(3) > 0.5) lot.pane(A + 1, A + 5, z + h * 0.62, z + h * 0.72, mix(wall, -0.55), -0.39);
  }
  if (i % 3) return;

  const x = A + 6.3;
  const y = side * 7.5;
  const H = 9;
  const half = (up: number) => (up < 5 ? 0.9 - up * 0.13 : 0.25);
  const corner = (up: number, sx: number, sy: number): Vec3 => [x + sx * half(up), y + sy * half(up), z + up];
  const levels = [0, 1.7, 3.3, 5, 6.3, 7.6, H];
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1])
      polyline(
        levels.map((up) => corner(up, sx, sy)),
        POLE,
        1.8,
      );
  }
  for (let k = 1; k < levels.length; k++) {
    line(corner(levels[k - 1], -1, -1), corner(levels[k], -1, 1), POLE, 1);
    line(corner(levels[k - 1], -1, 1), corner(levels[k], -1, -1), POLE, 1);
  }
  for (const [up, reach] of [
    [6.3, 1.9],
    [7.6, 1.5],
    [8.8, 1.1],
  ])
    for (const end of [-reach, reach]) {
      line([x, y, z + up + 0.25], [x, y + end, z + up], POLE, 1.8);
      line([x, y, z + up - 0.1], [x, y + end, z + up], POLE, 1.2);
      wire([x, y + end, z + up - 0.3], [x + LOT * 3, y + end, z + up - 0.3], 0.7);
    }
}
