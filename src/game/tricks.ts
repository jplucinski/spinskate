/** 1 = regular (left foot forward), -1 = goofy. Goofy mirrors every left/right between the phone and the tables below. */
export type Stance = 1 | -1;

/** Direction along one axis. */
export type Sign = -1 | 0 | 1;

/** 1 = popped off the tail, -1 = off the nose (nollie). */
export type Side = 1 | -1;

type Entry<N extends string = string> = readonly [name: N, points: number];

/**
 * Key: "scoop,flip".
 * Scoop is the back foot: 1 = backside (clockwise), -1 = frontside.
 * Flip is the front foot: 1 = flick to the left, -1 = to the right.
 */
const AIR = {
  '0,0': ['Ollie', 100],
  '0,1': ['Kickflip', 300],
  '0,-1': ['Heelflip', 300],
  '1,0': ['Pop shuvit', 250],
  '-1,0': ['FS shuvit', 300],
  '1,1': ['Varial kickflip', 500],
  '-1,-1': ['Varial heelflip', 500],
  '-1,1': ['Hardflip', 600],
  '1,-1': ['Inward heelflip', 600],
} as const satisfies Record<string, Entry>;

/** The same keys with the board spinning a full 360. */
const DEEP = {
  '1,0': ['360 shuvit', 500],
  '-1,0': ['FS 360 shuvit', 550],
  '1,1': ['360 flip', 900],
  '-1,-1': ['Laser flip', 900],
  '-1,1': ['360 hardflip', 1100],
  '1,-1': ['360 inward heel', 1100],
} as const satisfies Record<string, Entry>;

/** Key: "ball forward,ball left". The ball rolls to the low side of the tilt. */
const GRINDS = {
  '0,0': ['50-50', 150],
  '1,0': ['Nosegrind', 300],
  '-1,0': ['5-0', 250],
  '0,1': ['Boardslide', 250],
  '0,-1': ['Lipslide', 300],
  '1,1': ['Noseslide', 350],
  '1,-1': ['Crooked', 400],
  '-1,1': ['Tailslide', 400],
  '-1,-1': ['Smith', 400],
} as const satisfies Record<string, Entry>;

/** What the edge of a table adds. The nose turned over the table is a salad, turned away from it a suski. */
const TABLE = { Salad: 450, Suski: 450 } as const;

type NameIn<T extends Record<string, Entry>> = T[keyof T][0];
type RegularTrick = NameIn<typeof AIR> | NameIn<typeof DEEP>;
export type GrindName = NameIn<typeof GRINDS> | keyof typeof TABLE;
export type ManualName = 'Manual' | 'Nose manual';

/** Across a table: 1 = left edge, 0 = the middle, -1 = right edge. */
export type Lane = Sign;
export type TrickName = RegularTrick | 'Nollie' | `Nollie ${Uncapitalize<RegularTrick>}`;

const table = (t: Record<string, Entry>) => t;
const keyOf = (t: Record<string, Entry>, name: string) => Object.keys(t).find((k) => t[k][0] === name);
const pair = (key: string) => key.split(',').map(Number) as [Sign, Sign];

export const isManual = (name: string): name is ManualName => name === 'Manual' || name === 'Nose manual';
export const isGrind = (name: string): name is GrindName => keyOf(GRINDS, name) !== undefined || name in TABLE;
/** Held with a tilt after an ollie onto something, unlike a trick in the air. */
export const isHeld = (name: string) => isGrind(name) || isManual(name);
export const flipTricks: readonly RegularTrick[] = [...Object.values(AIR), ...Object.values(DEEP)].map(([n]) => n);
export const grindNames: readonly GrindName[] = Object.values(GRINDS).map(([n]) => n);

/** What the phone has to do for a trick. Scoop and flip are already mirrored for the stance. */
export interface Gesture {
  side: Side;
  scoop: Sign;
  flip: Sign;
  /** spin all the way round */
  deep: boolean;
}

export function gestureFor(name: string, stance: Stance): Gesture {
  const side: Side = name.startsWith('Nollie') ? -1 : 1;
  let base = name;
  if (side < 0) {
    base = name.slice('Nollie '.length) || 'ollie';
    base = base[0].toUpperCase() + base.slice(1);
  }
  const shallow = keyOf(AIR, base);
  const key = shallow ?? keyOf(DEEP, base);
  if (!key) throw new Error(`Unknown trick: ${name}`);
  const [scoop, flip] = pair(key);
  return { side, scoop: (scoop * stance) as Sign, flip: (flip * stance) as Sign, deep: !shallow };
}

/** The trick a gesture makes. */
export function trickFor(scoop: number, flip: number, deep: boolean, stance: Stance): Entry {
  const key = `${scoop * stance},${flip * stance}`;
  return (deep && table(DEEP)[key]) || table(AIR)[key];
}

/** The grind made by a pose of the phone, "forward,left". */
export function grindFor(pose: string, stance: Stance): Entry {
  const [forward, left] = pose.split(',');
  return table(GRINDS)[`${forward},${+left * stance}`];
}

/** The same on an edge of a table, where leaning to a side always picks the nose or the tail. */
export function tableGrindFor(pose: string, stance: Stance, lane: Lane): Entry<GrindName> {
  const [name, points] = grindFor(pose, stance);
  if (name !== 'Smith') return [name as GrindName, points];
  const onTable = lane === stance ? 'Salad' : 'Suski';
  return [onTable, TABLE[onTable]];
}

/** Where on a table a trick is done. Most grinds work on both edges; those are asked for from the side where the toes point at the table. */
export const laneFor = (name: string, stance: Stance): Lane =>
  isManual(name) ? 0 : name === 'Suski' ? (-stance as Lane) : stance;

/** Can this be done in this lane? */
export const fitsLane = (name: string, lane: Lane, stance: Stance) =>
  name in TABLE || isManual(name) ? laneFor(name, stance) === lane : lane !== 0;

/** The pose of the phone that makes a grind or a manual. */
export function poseFor(name: string, stance: Stance): [forward: Sign, left: Sign] {
  if (isManual(name)) return [name === 'Manual' ? -1 : 1, 0];
  const key = keyOf(GRINDS, name in TABLE ? 'Smith' : name);
  if (!key) throw new Error(`Unknown grind: ${name}`);
  const [forward, left] = pair(key);
  return [forward, (left * stance) as Sign];
}

/** "Kickflip" off the nose is a "Nollie kickflip". */
export function nameFrom(base: string, side: Side) {
  if (side > 0) return base;
  return base === 'Ollie' ? 'Nollie' : `Nollie ${base[0].toLowerCase()}${base.slice(1)}`;
}
