import type { Vec2 } from '../core/vector';

/*
 * Everything is to scale: deck 8.25 x 32, wheelbase 14.25, nose 7, tail 6.5 (inches),
 * 52 mm wheels, 53 mm trucks, EU 43 shoes.
 */
export const INCH = 0.0575;

/** The board and the shoes next to the street; they shrink together and keep their proportions. */
export const SIZE = 0.78;

const WHEELBASE_HALF = (14.25 / 2) * INCH;
export const BASEPLATE_HALF = (2.125 / 2) * INCH;
/** centre of a truck */
export const TRUCK_X = WHEELBASE_HALF + BASEPLATE_HALF;
export const DECK_HALF = (8.25 / 2) * INCH;
const NOSE_END = WHEELBASE_HALF + 2 * BASEPLATE_HALF + 7 * INCH;
const TAIL_END = WHEELBASE_HALF + 2 * BASEPLATE_HALF + 6.5 * INCH;
/** where the flat part ends and the nose and tail bend up */
export const FLAT_HALF = WHEELBASE_HALF + 2 * BASEPLATE_HALF + 0.5 * INCH;
/** half the thickness of the deck */
export const PLY = 0.014;
export const WHEEL_RADIUS = 1.02 * INCH;
/** height of the axle, below the deck */
export const AXLE = -(PLY + 2.09 * INCH);
export const RIDE_HEIGHT = WHEEL_RADIUS - AXLE;

const TIP = 0.29;

/** Outline of the deck, seen from above. */
export const DECK: readonly Vec2[] = [1, -1].flatMap((d) => {
  const n = 12;
  const centre = (d > 0 ? NOSE_END : TAIL_END) - TIP;
  const points: Vec2[] = [
    [d * 0.3, -d * DECK_HALF],
    [d * FLAT_HALF, -d * DECK_HALF],
  ];
  for (let i = 0; i <= n; i++) {
    const t = -Math.PI / 2 + (Math.PI * i) / n;
    if (centre > FLAT_HALF || Math.cos(t) * TIP > FLAT_HALF - centre)
      points.push([d * (centre + TIP * Math.cos(t)), d * DECK_HALF * Math.sin(t)]);
  }
  points.push([d * FLAT_HALF, d * DECK_HALF], [d * 0.3, d * DECK_HALF]);
  return points;
});

/** How far the middle of the deck sags between the trucks under a full landing. */
const FLEX = 0.055;

export const sag = (x: number, squash: number) => -FLEX * squash * Math.max(0, 1 - (x / TRUCK_X) ** 2);

/** How far the nose and tail rise at `x`. */
export function kick(x: number) {
  const k = Math.max(0, Math.abs(x) - FLAT_HALF);
  return k < 0.1 ? k * k * 2 : k * 0.4 - 0.02;
}
