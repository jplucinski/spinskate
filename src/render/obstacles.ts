import { CREAM, mix } from '../core/color';
import { lerp } from '../core/math';
import type { Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import { isSmallGap, type Obstacle, TABLE_EDGE } from '../game/course';
import { type City, type Palette, STEP_LENGTH } from '../game/spots';
import { app, speedAt } from '../game/state';
import { fitsLane, type Lane } from '../game/tricks';
import { pen } from './ink';
import { box, floor, line, polygon } from './shapes';

/** Half the width of the pavement. */
export const HALF_ROAD = 1.6;
/** dark sides under bright tops */
const OBSTACLE = '#5c5c5c';

export function drawObstacle(o: Obstacle, palette: Palette, city?: City) {
  /* red = done */
  const color = o.done ? palette.mark : OBSTACLE;
  pen.heavy = true;
  switch (o.kind) {
    case 'gap':
      polygon(floor(o.x, o.end, -HALF_ROAD, HALF_ROAD, o.base), isSmallGap(o) ? mix(palette.wallB, -0.45) : '#141210');
      polygon(floor(o.x, o.end, HALF_ROAD, 1.25, o.base), mix(palette.wallB, -0.25));
      break;
    case 'stairs':
      drawStairs(o, palette, color);
      break;
    case 'box':
      if (o.index % 2) drawCones(o, palette, color);
      else drawBox(o, color);
      break;
    case 'ledge':
      drawLedge(o, palette, color, city);
      break;
    case 'table':
      drawTable(o, color);
      break;
    case 'curb':
      drawCurb(o, palette, color);
      break;
    case 'rail':
      drawRail(o, color);
      break;
  }
  pen.heavy = false;
}

/**
 * Arrows where to pop, and lines leading to them. Only the part between `from` and `to`:
 * a hill is drawn in slices, and each slice covers what was painted there before.
 */
export function drawRunUp(o: Obstacle, palette: Palette, from: number, to: number) {
  if ((o.kind === 'curb' ? o.end : o.x) < app.run.x - 0.5) return;
  const z = o.base;
  const speed = speedAt(o.x);
  const color = mix(palette.road, -0.3);
  const starts = (x: number) => x >= from && x < to;
  const strip = (x0: number, x1: number, y0: number, y1: number, c: string) => {
    const [a, b] = [Math.max(x0, from), Math.min(x1, to)];
    if (b > a) polygon(floor(a, b, y0, y1, z), c);
  };
  /* an arrow along the line to take */
  const lane = (y: number, c: string) => {
    const tip = o.x - speed * 0.4;
    strip(o.x - speed * 1.9, tip, y - 0.05, y + 0.05, c);
    if (starts(tip))
      polygon(
        [
          [tip, y - 0.17, z],
          [tip + 0.7, y, z],
          [tip, y + 0.17, z],
        ],
        c,
      );
  };
  if (o.kind === 'curb') {
    /* arrows turning into it */
    for (const u of [0.08, 0.4]) {
      const q = lerp(o.x, o.end, u);
      if (!starts(q)) continue;
      const point = (along: number, across: number): Vec3 => [
        q + along * 0.96 - across * 0.28,
        o.side * (0.2 + along * 0.28 + across * 0.96),
        z,
      ];
      polygon([point(0, -0.05), point(1.2, -0.05), point(1.2, 0.05), point(0, 0.05)], color);
      polygon([point(1.2, -0.17), point(1.9, 0), point(1.2, 0.17)], color);
    }
    return;
  }
  if (o.side) return lane(o.y, color);
  if (o.kind === 'table') {
    for (const l of [1, 0, -1] as Lane[]) lane(l * TABLE_EDGE, fitsLane(o.want, l) ? palette.mark : color);
    return;
  }
  for (let i = 0; i < 4; i++) {
    const q = o.x - speed * lerp(0.42, 0.16, i / 3);
    if (starts(q))
      polygon(
        [
          [q - 0.24, -0.7, z],
          [q, -0.7, z],
          [q + 0.26, 0, z],
          [q, 0.7, z],
          [q - 0.24, 0.7, z],
          [q + 0.02, 0, z],
        ],
        color,
      );
  }
  for (const y of [-1.05, 0.95]) strip(o.x - speed * 1.1, o.x - speed * 0.5, y, y + 0.1, color);
}

function drawStairs(o: Obstacle, palette: Palette, color: string) {
  const z = o.base;
  const bottom = z - o.height;
  const steps = Math.round(o.length / STEP_LENGTH);
  const rise = o.height / steps;
  for (let i = steps - 1; i >= 0; i--) {
    const q = o.x + i * STEP_LENGTH;
    box(
      q,
      q + STEP_LENGTH,
      -HALF_ROAD,
      HALF_ROAD,
      bottom,
      z - (i + 1) * rise,
      mix(palette.road, i % 2 ? -0.16 : -0.24),
    );
  }
  polygon(floor(o.x - 0.16, o.x, -HALF_ROAD, HALF_ROAD, z), color);
  /* handrail */
  const y = HALF_ROAD;
  line([o.x, y, z], [o.x, y, z + 0.75], palette.ink, 4);
  line([o.end, y, bottom], [o.end, y, bottom + 0.75], palette.ink, 4);
  line([o.x, y, z + 0.75], [o.end, y, bottom + 0.75], palette.ink, 5);
}

/** Three traffic cones side by side. */
function drawCones(o: Obstacle, palette: Palette, color: string) {
  const z = o.base;
  const m = (o.x + o.end) / 2;
  for (const y of [0.55, 0, -0.55]) {
    const point = (u: number, h: number): Vec3 => (viewport.landscape ? [m + u, y, z + h] : [m, y + u, z + h]);
    const band = (bottom: number, top: number, h0: number, h1: number, c: string) =>
      polygon([point(-bottom, h0), point(bottom, h0), point(top, h1), point(-top, h1)], c);
    box(m - 0.24, m + 0.24, y - 0.24, y + 0.24, z, z + 0.05, mix(palette.mark, -0.2));
    band(0.17, 0.045, 0.05, 0.56, color);
    band(0.125, 0.09, 0.2, 0.33, CREAM);
  }
}

function drawBox(o: Obstacle, color: string) {
  box(o.x, o.end, -0.8, 0.8, o.base, o.base + o.height, color);
  box(o.x - 0.02, o.end + 0.02, -0.82, 0.82, o.base + 0.17, o.base + 0.25, CREAM);
}

/** The board grinds along its edge at `o.y`; the rest lies to the side. */
function drawLedge(o: Obstacle, palette: Palette, color: string, city?: City) {
  const z = o.base;
  const top = z + o.height;
  const depth = o.side ? HALF_ROAD - Math.abs(o.y) : 1.1;
  const [near, far] = [o.y, o.y + o.over * depth];
  /* from the right, the ground side of a ledge on the right is turned away */
  const showsFace = !viewport.landscape || o.over > 0;
  const block = (x0: number, x1: number, inset: number, z0: number, z1: number, c: string) => {
    const [a, b] = [near + o.over * inset, far - o.over * inset];
    box(x0, x1, Math.min(a, b), Math.max(a, b), z0, z1, c);
  };
  if (city === 'philly') {
    /* granite with a lighter cap */
    block(o.x + 0.05, o.end - 0.05, 0.06, z, top - 0.1, color);
    block(o.x, o.end, 0, top - 0.1, top, color);
  } else if (city === 'sf') {
    /* concrete waterfront blocks */
    block(o.x, o.end, 0, z, top, color);
    const joint = mix(OBSTACLE, -0.5);
    for (let q = o.x + 2.2; q < o.end - 0.2; q += 2.2) {
      line([q, near, top], [q, far, top], joint, 2);
      if (showsFace) line([q, near, z], [q, near, top], joint, 2);
    }
  } else {
    block(o.x, o.end, 0, z, top, color);
    /* a painted kerb */
    if (showsFace) line([o.x, near, top - 0.12], [o.end, near, top - 0.12], mix(palette.wallB, -0.3), 2);
  }
}

/** A low kerb, dark with wax where it is ground. */
function drawCurb(o: Obstacle, palette: Palette, color: string) {
  const z = o.base;
  const top = z + o.height;
  const far = HALF_ROAD * o.side;
  box(o.x, o.end, Math.min(o.y, far), Math.max(o.y, far), z, top, color);
  const joint = mix(OBSTACLE, -0.5);
  for (let q = o.x + 2; q < o.end - 0.5; q += 2) line([q, o.y, top], [q, far, top], joint, 1.5);
  if (o.done) return;
  const wax = o.y + 0.13 * o.side;
  polygon(floor(o.x + 1, o.end - 1, Math.min(o.y, wax), Math.max(o.y, wax), top + 0.002), mix(palette.wallB, -0.35));
}

/** Schoolyard picnic tables in a row. */
function drawTable(o: Obstacle, color: string) {
  const z = o.base;
  const top = z + o.height;
  const count = Math.round(o.length / 3.4);
  const w = o.length / count;
  const bench = mix(color, -0.12);
  for (let i = count - 1; i >= 0; i--) {
    const a = o.x + i * w;
    const b = a + w - 0.06;
    box(a + 0.05, b - 0.05, 0.72, 1.02, z + 0.2, z + 0.28, bench);
    for (const q of [b - 0.6, a + 0.45]) box(q, q + 0.14, -0.8, 0.8, z, top - 0.09, mix(color, -0.35));
    box(a, b, -TABLE_EDGE, TABLE_EDGE, top - 0.09, top, color);
    /* the planks show where the middle ends */
    for (const y of [-0.25, 0.25]) line([a, y, top + 0.002], [b, y, top + 0.002], mix(color, -0.35), 2);
    box(a + 0.05, b - 0.05, -1.02, -0.72, z + 0.2, z + 0.28, bench);
  }
}

function drawRail(o: Obstacle, color: string) {
  const top = o.base + o.height;
  const posts = Math.round(o.length / 3);
  for (let i = posts; i >= 0; i--) {
    const q = lerp(o.x + 0.2, o.end - 0.2, i / posts);
    box(q - 0.05, q + 0.05, o.y - 0.05, o.y + 0.05, o.base, top - 0.05, mix(color, -0.25));
  }
  box(o.x, o.end, o.y - 0.07, o.y + 0.07, top - 0.1, top, color);
}

/** Cable car climbing the hill on the other side of the street. */
export function drawCableCar(x: number) {
  const length = 3.8;
  const red = app.run.spot.palette.mark;
  const y0 = 2;
  const y1 = 3.25;
  box(x, x + length, y0 + 0.1, y1 - 0.1, 0.12, 0.35, '#3a2c25');
  box(x, x + length, y0, y1, 0.35, 0.95, red);
  box(x - 0.02, x + length + 0.02, y0 - 0.02, y1 + 0.02, 0.78, 0.86, '#e8c069');
  box(x + 0.15, x + length - 0.15, y0 + 0.08, y1 - 0.08, 0.95, 1.75, '#5b3a2a');
  for (let i = 0; i < 5; i++) {
    const [a, b, y] = [x + 0.3 + i * 0.68, x + 0.8 + i * 0.68, y0 + 0.07];
    polygon(
      [
        [a, y, 1.05],
        [b, y, 1.05],
        [b, y, 1.62],
        [a, y, 1.62],
      ],
      CREAM,
    );
  }
  if (!viewport.landscape)
    for (const y of [y0 + 0.2, y0 + 0.72])
      polygon(
        [
          [x + 0.13, y, 1.05],
          [x + 0.13, y + 0.36, 1.05],
          [x + 0.13, y + 0.36, 1.62],
          [x + 0.13, y, 1.62],
        ],
        CREAM,
      );
  box(x - 0.12, x + length + 0.12, y0 - 0.08, y1 + 0.08, 1.75, 1.87, CREAM);
  box(x + 0.4, x + length - 0.4, y0 + 0.3, y1 - 0.3, 1.87, 2.08, red);
}
