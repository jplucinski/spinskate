/** 1 = regular (left foot forward), -1 = goofy. Goofy mirrors every left/right between the phone and the tables below. */
export type Stance = 1 | -1;

/** Direction along one axis. */
export type Sign = -1 | 0 | 1;

/** 1 = popped off the tail, -1 = off the nose (nollie). Also 1 = left, -1 = right. */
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

/**
 * Key: "forward,over": which end of the board is pressed, and whether the nose points over the obstacle (1) or away from it (-1).
 * With one end pressed the board stands on that truck at an angle; without, it lies across.
 */
const GRINDS = {
  '0,0': ['50-50', 150],
  '1,0': ['Nosegrind', 300],
  '-1,0': ['5-0', 250],
  '1,1': ['Crooked', 400],
  '1,-1': ['Overcrook', 450],
  '-1,1': ['Salad', 450],
  '-1,-1': ['Suski', 400],
} as const satisfies Record<string, Entry>;

/** Across a ledge, a curb or a table: the end that lies on top slides. */
const EDGE_SLIDES = {
  '0,1': ['Noseslide', 350],
  '0,-1': ['Tailslide', 400],
} as const satisfies Record<string, Entry>;

/** Across a rail: the front truck went over it, or the back one. */
const RAIL_SLIDES = {
  '0,1': ['Boardslide', 250],
  '0,-1': ['Lipslide', 300],
} as const satisfies Record<string, Entry>;

type NameIn<T extends Record<string, Entry>> = T[keyof T][0];
type RegularTrick = NameIn<typeof AIR> | NameIn<typeof DEEP>;
export type GrindName = NameIn<typeof GRINDS> | NameIn<typeof EDGE_SLIDES> | NameIn<typeof RAIL_SLIDES>;
export type ManualName = 'Manual' | 'Nose manual';

/** Across a table: 1 = left edge, 0 = the middle, -1 = right edge. */
export type Lane = Sign;
export type TrickName = RegularTrick | 'Nollie' | `Nollie ${Uncapitalize<RegularTrick>}`;

const table = (t: Record<string, Entry>) => t;
const keyOf = (t: Record<string, Entry>, name: string) => Object.keys(t).find((k) => t[k][0] === name);
const pair = (key: string) => key.split(',').map(Number) as [Sign, Sign];

export const isManual = (name: string): name is ManualName => name === 'Manual' || name === 'Nose manual';
const grindKey = (name: string) => keyOf(GRINDS, name) ?? keyOf(EDGE_SLIDES, name) ?? keyOf(RAIL_SLIDES, name);
export const isGrind = (name: string): name is GrindName => grindKey(name) !== undefined;
/** Held with a tilt after an ollie onto something, unlike a trick in the air. */
export const isHeld = (name: string) => isGrind(name) || isManual(name);
export const flipTricks: readonly RegularTrick[] = [...Object.values(AIR), ...Object.values(DEEP)].map(([n]) => n);
/** Everything that can be done on a rail, or on an edge. */
export const grindsOn = (rail: boolean): GrindName[] =>
  [...Object.values(GRINDS), ...Object.values(rail ? RAIL_SLIDES : EDGE_SLIDES)].map(([n]) => n);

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

/**
 * The grind made by a pose of the phone, "forward,turn": an end pressed down, and the phone turned flat, 1 = left. `far` is the side of the edge or rail across from the rider (1 = left):
 * the name follows from how the board lies on the obstacle, so it is the same for regular and goofy.
 */
export function grindFor(pose: string, far: Side, rail: boolean): Entry<GrindName> {
  const [forward, turn] = pose.split(',');
  const key = `${forward},${+turn * far}`;
  return (table(GRINDS)[key] ?? table(rail ? RAIL_SLIDES : EDGE_SLIDES)[key]) as Entry<GrindName>;
}

/** Where on a table a trick is done. Grinds work on both edges; they are asked for from the side where the toes point at the table. */
export const laneFor = (name: string, stance: Stance): Lane => (isManual(name) ? 0 : stance);

/** Can this be done in this lane? */
export const fitsLane = (name: string, lane: Lane) => isManual(name) === !lane;

/** The pose of the phone that makes a grind or a manual. */
export function poseFor(name: string, far: Side): [forward: Sign, turn: Sign] {
  if (isManual(name)) return [name === 'Manual' ? -1 : 1, 0];
  const key = grindKey(name);
  if (!key) throw new Error(`Unknown grind: ${name}`);
  const [forward, over] = pair(key);
  return [forward, (over * far) as Sign];
}

/** "Kickflip" off the nose is a "Nollie kickflip". */
export function nameFrom(base: string, side: Side) {
  if (side > 0) return base;
  return base === 'Ollie' ? 'Nollie' : `Nollie ${base[0].toLowerCase()}${base.slice(1)}`;
}
