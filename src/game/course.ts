import { clamp, lerp } from '../core/math';
import { type ObstacleKind, type ObstacleSpec, type Spot, STEP_LENGTH } from './spots';
import type { Lane, Side, Sign } from './tricks';

export interface Obstacle {
  kind: ObstacleKind;
  index: number;
  x: number;
  end: number;
  length: number;
  height: number;
  /** pavement level in front of it */
  base: number;
  want: ObstacleSpec['want'];
  done: boolean;
  /** the line to grind along, across the pavement */
  y: number;
  /** which way from that line the top of a ledge lies; 0 = a rail */
  over: Sign;
  /** 1 = extra one on the left side of the pavement, -1 = on the right, 0 = in the way. On the sides any grind counts, whatever `want` says. */
  side: Sign;
}

export interface Course {
  obstacles: Obstacle[];
  /** ledges and rails along the sides, in pairs */
  sides: Obstacle[];
  /** height table of the hill, null on flat spots */
  heights: number[] | null;
  length: number;
}

/* San Francisco: 28 m downhill, 7 m of flat crossing, repeat */
const FIRST_CROSSING = 14;
const BLOCK = 35;
const DOWNHILL = 28;

/** Is this point on a flat crossing? */
export function isCrossing(x: number) {
  const q = (((x - FIRST_CROSSING) % BLOCK) + BLOCK) % BLOCK;
  return x < FIRST_CROSSING || q >= DOWNHILL;
}

/* The height table has a sample every half metre and starts this far before zero */
const LEAD = 20;
const SAMPLES = 1600;

function terrain(slope: number) {
  const slopes = Array.from({ length: SAMPLES }, (_, i) => (isCrossing(i / 2 - LEAD + 0.25) ? 0 : -slope));
  const heights = [0];
  for (let i = 1; i < SAMPLES; i++) {
    /* averaging over five samples rounds the edges */
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += slopes[clamp(i - 1 + k, 0, SAMPLES - 1)];
    heights.push(heights[i - 1] + sum / 10);
  }
  return heights;
}

export function hillHeight(heights: number[] | null, x: number) {
  if (!heights) return 0;
  const t = clamp((x + LEAD) * 2, 0, heights.length - 1.001);
  const i = Math.trunc(t);
  return lerp(heights[i], heights[i + 1], t - i);
}

/** You gain speed downhill and lose some on the crossings. */
export const speedOn = (spot: Spot, heights: number[] | null, x: number) =>
  spot.speed * (1 + (1.35 * (hillHeight(heights, x - 9) - hillHeight(heights, x))) / 9);

export const isGrindable = (o: { kind: ObstacleKind }) =>
  o.kind === 'rail' || o.kind === 'ledge' || o.kind === 'table' || o.kind === 'curb';

/** How far from the middle the ledges and rails on the sides are ground. */
export const SIDE_LINE = 1.05;

/** Half the width of a table top, where its edges are. */
export const TABLE_EDGE = 0.5;
/** The lane nearest to this side position. */
export const laneAt = (y: number): Lane => (y > TABLE_EDGE / 2 ? 1 : y < -TABLE_EDGE / 2 ? -1 : 0);
/** The side of the edge or rail across from the rider: 1 = left. */
export const farSide = (o: Obstacle, lane: Lane): Side => ((o.kind === 'table' ? -lane : o.side) || 1) as Side;

/** Narrow enough for the wheels to rattle over. */
export const isSmallGap = (o: { kind: ObstacleKind; length: number }) => o.kind === 'gap' && o.length <= 2.4;
export const stepsOf = (o: { length: number }) => Math.round(o.length / STEP_LENGTH);
export const isSolid = (o: { kind: ObstacleKind }) => o.kind === 'box' || isGrindable(o);

function heightOf({ kind, length }: ObstacleSpec) {
  switch (kind) {
    case 'box':
      return 0.42;
    case 'gap':
      return 0;
    case 'curb':
      return 0.16;
    case 'rail':
      return 0.55;
    case 'ledge':
    case 'table':
      return 0.5;
    case 'stairs':
      return length * 0.32;
  }
}

export function buildCourse(spot: Spot): Course {
  const heights = spot.slope ? terrain(spot.slope) : null;
  const speed = (x: number) => speedOn(spot, heights, x);
  let x = spot.speed * 3.4;
  let base = 0;

  /* on a hill the pop, the obstacle and the landing all fit on one block, with no kink in between */
  const fits = (from: number, to: number) => {
    for (let k = 0; k < 40; k++)
      for (const edge of [FIRST_CROSSING + BLOCK * k, FIRST_CROSSING + DOWNHILL + BLOCK * k])
        if (edge > from && edge < to) return false;
    return true;
  };

  const obstacles: Obstacle[] = [];
  const sides: Obstacle[] = [];
  const place = (spec: ObstacleSpec, side: Sign): Obstacle => ({
    ...spec,
    index: obstacles.length,
    x,
    end: x + spec.length,
    height: heightOf(spec),
    base,
    done: false,
    y: side * SIDE_LINE,
    over: spec.kind === 'ledge' || spec.kind === 'curb' ? side || 1 : 0,
    side,
  });
  for (const spec of spot.line) {
    const room = spec.kind === 'sides' || isGrindable(spec) ? 1 : speed(x) * 0.45;
    if (heights) while (!fits(x - speed(x) * 0.5, x + spec.length + room)) x += 0.5;
    if (spec.kind === 'sides') {
      const { length, left } = spec;
      const right = { ledge: 'rail', rail: 'ledge', curb: 'curb' } as const;
      sides.push(place({ kind: left, length, want: '50-50' }, 1));
      sides.push(place({ kind: right[left], length, want: '50-50' }, -1));
    } else {
      const o = place(spec, 0);
      obstacles.push(o);
      if (o.kind === 'stairs') base -= o.height;
    }
    x += spec.length + speed(x) * 2.9;
  }
  return { obstacles, sides, heights, length: spot.training ? Number.POSITIVE_INFINITY : x + 2 };
}

/** Pavement height without the hill: every stair set takes the line lower. */
export function pavementAt(obstacles: readonly Obstacle[], x: number) {
  let level = 0;
  for (const o of obstacles)
    if (o.kind === 'stairs' && x > o.x) {
      if (x < o.end) {
        const steps = stepsOf(o);
        return o.base - (Math.ceil((x - o.x) / STEP_LENGTH) * o.height) / steps;
      }
      level = o.base - o.height;
    }
  return level;
}
