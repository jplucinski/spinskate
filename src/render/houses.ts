import { CREAM, mix } from '../core/color';
import type { Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import type { City, Palette } from '../game/spots';
import { app, hillAt, pavement } from '../game/state';
import { camera, toView } from './camera';
import { spotRandom } from './random';
import { box, circle, line, polygon, polyline } from './shapes';

/** Length of one lot along the street. */
export const LOT = 7;

/** One lot: which one, on which side of the street, and the tools to build on it. */
function createLot(index: number, side: 1 | -1, palette: Palette) {
  const { landscape } = viewport;
  const wallY = side * (landscape ? 9 : 5.4);
  return {
    index,
    side,
    palette,
    landscape,
    start: index * LOT,
    wallY,
    treeY: side * (landscape ? 6.6 : 3.7),
    random: (k: number) => spotRandom(index * 2 + side + k * 0.37),
    /** box between depths d0 and d1 behind the front wall */
    block(x0: number, x1: number, d0: number, d1: number, z0: number, z1: number, color: string) {
      const u = wallY + side * d0;
      const v = wallY + side * d1;
      box(x0, x1, Math.min(u, v), Math.max(u, v), z0, z1, color);
    },
    /** flat panel on the front wall: window, door, cornice */
    pane(x0: number, x1: number, z0: number, z1: number, color: string, out = 0) {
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
    /** point of a flat tree that always faces the camera */
    treePoint: (x: number, y: number, u: number, z: number): Vec3 => (landscape ? [x + u, y, z] : [x, y + u, z]),
    leaf(x: number, z: number, width: number, height: number, color: string, lean = 0) {
      const y = this.treeY;
      const half: [number, number][] = [];
      for (let n = 0; n <= 16; n++) {
        const t = n / 16;
        half.push([Math.sin(Math.PI * t) * width * (1 - 0.25 * t), t]);
      }
      const outline = [...half, ...half.map(([u, t]): [number, number] => [-u, t]).reverse()];
      polygon(
        outline.map(([u, t]) => this.treePoint(x, y, u + lean * t, z + t * height)),
        color,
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

/** A house and a tree in the city's style. */
export function drawLot(index: number, side: 1 | -1, palette: Palette, city?: City) {
  (city ? builders[city] : trainingYard)(createLot(index, side, palette));
}

/** Low stucco houses with tiled roofs, and palms. */
function losAngeles(lot: Lot) {
  const { index: i, side, palette, landscape, start: A, wallY: y, random, pane } = lot;
  const leaf = palette.leaf ?? palette.wallB;
  const end = A + 5.2;
  const z = pavement(A);
  const h = (1.7 + random(1) * 1.1) * (landscape ? 0.95 : 1);
  const wall = [palette.wallA, palette.wallB, mix(palette.wallA, 0.25)][(i * i) % 3];
  lot.block(A, end, 0, 4.5, pavement(end), z + h, wall);
  lot.block(A - 0.15, end + 0.15, -0.25, 4.6, z + h, z + h + 0.22, mix(palette.wallB, -0.18));
  pane(A + 0.5, A + 1.3, z, z + 1.15, mix(wall, -0.35));
  for (const u of [1.9, 3.4]) pane(A + u, A + u + 1, z + 0.55, z + 1.15, mix(wall, 0.3));
  if (i % 2)
    polygon(
      [
        [A + 1.7, y, z + 1.35],
        [A + 4.6, y, z + 1.35],
        [A + 4.6, y - side * 0.7, z + 1.1],
        [A + 1.7, y - side * 0.7, z + 1.1],
      ],
      palette.obstacle,
    );

  /* palm */
  const tx = A + 6.1;
  const ty = lot.treeY;
  const tz = pavement(tx);
  const H = (3.7 + random(3) * 1.6) * (landscape ? 0.78 : 1);
  const bend = 0.35 * (random(4) - 0.5) * 2;
  const top = lot.treePoint(tx, ty, bend, tz + H);
  const trunk = landscape ? 5 : Math.max(1.5, (2.2 * camera.focal) / Math.max(6, toView(top)[2]) / 60);
  polyline([[tx, ty, tz], lot.treePoint(tx, ty, bend * 0.4, tz + H * 0.5), top], mix(leaf, -0.3), trunk);
  for (let k = 0; k < 7; k++) {
    const a = -0.35 + (k / 6) * (Math.PI + 0.7);
    const reach = 1.15;
    const rib = (t: number) => [Math.cos(a) * reach * t, Math.sin(a) * reach * 0.75 * t - 0.75 * t * t];
    const outline: [number, number][] = [];
    for (let n = 0; n <= 6; n++) {
      const [t, up] = rib(n / 6);
      outline.push([t, up + 0.13 * Math.sin((Math.PI * n) / 6)]);
    }
    for (let n = 6; n >= 0; n--) {
      const [t, up] = rib(n / 6);
      outline.push([t, up - 0.09 * Math.sin((Math.PI * n) / 6)]);
    }
    polygon(
      outline.map(([u, v]): Vec3 => (landscape ? [top[0] + u, ty, top[2] + v] : [tx, top[1] + u, top[2] + v])),
      k % 2 ? leaf : mix(leaf, 0.14),
    );
  }
}

/** Brick rowhouses with cornices and stoops, and some high-rises. */
function philadelphia(lot: Lot) {
  const { index: i, side, palette, landscape, start: A, wallY, random, pane } = lot;
  const leaf = palette.leaf ?? palette.wallB;
  if (random(9) > 0.72) {
    const h = (6 + random(2) * 4) * (landscape ? 0.72 : 1);
    const z = pavement(A);
    lot.block(A + 0.6, A + 6.4, 1.2, 6, pavement(A + 6.4), z + h, mix(palette.obstacle, 0.12));
    const y = wallY + side * 1.2;
    for (let k = 1; k < h - 0.5; k += 0.8)
      polygon(
        [
          [A + 1, y, z + k],
          [A + 6, y, z + k],
          [A + 6, y, z + k + 0.35],
          [A + 1, y, z + k + 0.35],
        ],
        mix(palette.obstacle, 0.3),
      );
  } else
    for (const n of [1, 0]) {
      const a = A + n * 3.5;
      const b = a + 3.5;
      const z = pavement(a);
      const h = (3.1 + random(n) * 0.9) * (landscape ? 0.86 : 1);
      const wall = [palette.wallA, palette.wallB, mix(palette.wallA, -0.12), mix(palette.wallB, 0.12)][
        (i * 3 + n + 99) % 4
      ];
      const glass = mix(wall, -0.4);
      lot.block(a, b, 0, 4.5, pavement(b), z + h, wall);
      lot.block(a, b, -0.18, 0.2, z + h - 0.12, z + h + 0.14, CREAM);
      pane(a + 0.35, a + 1.05, z + 0.3, z + 1.35, palette.obstacle);
      lot.block(a + 0.25, a + 1.15, -0.55, 0, pavement(b), z + 0.28, mix(palette.road, -0.2));
      const window = (u: number, z0: number, z1: number) => {
        pane(a + u, a + u + 0.6, z + z0, z + z1, glass);
        pane(a + u - 0.06, a + u + 0.66, z + z1, z + z1 + 0.12, CREAM);
      };
      for (const u of [1.5, 2.5]) window(u, 0.55, 1.35);
      for (const u of [0.45, 1.5, 2.5]) window(u, 1.9, 2.6);
    }

  const tx = A + 3.5;
  const ty = lot.treeY;
  const tz = pavement(tx);
  line([tx, ty, tz], [tx, ty, tz + 1.4], mix(palette.wallB, -0.35), landscape ? 5 : 3);
  const crown = (u: number, up: number, radius: number, color: string) =>
    polygon(
      circle(18, radius, (d, v) => lot.treePoint(tx, ty, u + d, tz + up + v)),
      color,
    );
  crown(-0.25, 1.75, 0.6, mix(leaf, -0.14));
  crown(0.3, 1.95, 0.55, leaf);
  crown(0, 2.4, 0.42, mix(leaf, 0.18));
}

/** Victorian houses: bay window, gable, pastels. */
function sanFrancisco(lot: Lot) {
  const { index: i, side, palette, landscape, start: A, wallY: y, random, pane } = lot;
  const leaf = palette.leaf ?? palette.wallB;
  const colors = [
    palette.wallA,
    palette.wallB,
    mix(palette.obstacle, 0.35),
    mix(palette.sun, -0.08),
    mix(palette.wallA, -0.2),
    mix(palette.wallB, 0.3),
  ];
  for (const n of [1, 0]) {
    const a = A + n * 3.5 + 0.05;
    const b = a + 3.35;
    const m = (a + b) / 2;
    const z = pavement(a);
    const top = z + (2.9 + random(n) * 0.8) * (landscape ? 0.86 : 1);
    const wall = colors[(i * 2 + n + 600) % 6];
    const glass = mix(wall, -0.42);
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
    lot.block(a, b, 0, 4.5, pavement(b), top, wall);
    const front = y - side * 0.08;
    const back = y + side * 4.5;
    const near = [a, -0.3];
    const far = [b, -0.38];
    for (const [edge, shade] of landscape ? [near, far] : [far, near])
      polygon(
        [
          [edge, front, top],
          [edge, back, top],
          [m, back, top + 1.15],
          [m, front, top + 1.15],
        ],
        mix(wall, shade),
      );
    const gable = (inset: number, bottom: number, tip: number, color: string) =>
      polygon(
        [
          [a + inset, front, top + bottom],
          [b - inset, front, top + bottom],
          [m, front, top + tip],
        ],
        color,
      );
    gable(-0.08, 0, 1.25, CREAM);
    gable(0.25, 0.1, 1.02, wall);
    polygon(
      circle(14, 0.17, (u, v) => [m + u, front, top + 0.42 + v]),
      glass,
    );
    lot.block(a + 1.35, b - 0.3, -0.45, 0, z + 0.45, top - 0.25, mix(wall, 0.16));
    for (const up of [0.75, 1.75])
      for (const u of [1.5, 2.3]) pane(a + u, a + u + 0.55, z + up, z + up + 0.65, glass, 0.46);
    pane(a + 0.35, a + 1, z + 0.1, z + 1.2, palette.obstacle);
    pane(a, b, top - 0.13, top, CREAM, 0.02);
    camera.level = null;
  }

  const tx = A + 6.9;
  const tz = pavement(tx);
  line([tx, lot.treeY, tz], [tx, lot.treeY, tz + 0.6], mix(leaf, -0.3), landscape ? 5 : 3);
  lot.leaf(tx, tz + 0.35, 0.42, 2.3, leaf);
  lot.leaf(tx, tz + 0.35, 0.2, 2.1, mix(leaf, 0.14), 0.12);
}

/** The flat training spot: plain blocks and tall leaves. */
function trainingYard(lot: Lot) {
  const { index: i, side, palette, landscape, start: A, random } = lot;
  const h = (2.6 + random(0) * (landscape ? 2.6 : 6)) * (landscape ? 0.72 : 1);
  const end = A + 4.4 + spotRandom(i + 9 * side) * 1.4;
  const z = pavement(A);
  const wall = random(0) > 0.5 ? palette.wallA : palette.wallB;
  lot.block(A, end, 0, 5, pavement(end), z + h, wall);
  const glass = mix(wall, 0.16);
  for (let k = 0.8; k < h - 0.7; k += 1.05)
    for (let m = A + 0.5; m < end - 0.7; m += 1.1)
      if (spotRandom(m * 3 + k) > 0.25) lot.pane(m, m + 0.65, z + k, z + k + 0.55, glass);

  const tx = end + 0.9;
  const tz = pavement(tx);
  const H = 1.9 + spotRandom(i * 5 + side) * 0.9;
  line([tx, lot.treeY, tz], [tx, lot.treeY, tz + 1.2], mix(palette.wallB, -0.25), landscape ? 4 : 3);
  lot.leaf(tx, tz + 0.7, 0.62, H, palette.wallB, -0.25);
  lot.leaf(tx, tz + 0.7, 0.45, H * 0.72, mix(palette.wallA, 0.18), 0.35);
}
