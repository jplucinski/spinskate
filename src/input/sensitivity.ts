import { app } from '../game/state';

export type Sense = 'tilt' | 'slide' | 'spin' | 'stomp';
export const SENSES: readonly Sense[] = ['tilt', 'slide', 'spin', 'stomp'];

/** How much a movement is amplified on each level. The middle one leaves it as it is. */
export const GAINS: readonly number[] = [0.6, 0.78, 1, 1.3, 1.65];
export const NORMAL = 2;

/** The player's level for each movement, an index in `GAINS`. */
export const sensitivity: Record<Sense, number> = { tilt: NORMAL, slide: NORMAL, spin: NORMAL, stomp: NORMAL };

/** The demo rider moves the same for everyone, and calibration has to see the movement as it is. */
export const gain = (sense: Sense) => (app.demo || app.mode === 'tune' ? 1 : GAINS[sensitivity[sense]]);

export const isLevel = (level: unknown): level is number =>
  typeof level === 'number' && Number.isInteger(level) && level >= 0 && level < GAINS.length;

export function changeLevel(sense: Sense, by: number) {
  const level = sensitivity[sense] + by;
  if (isLevel(level)) sensitivity[sense] = level;
}

/** The level closest to a wanted gain; half as much and twice as much are equally far. */
export function levelFor(wanted: number) {
  const distance = (g: number) => Math.abs(Math.log(g / wanted));
  return GAINS.reduce((best, g, i) => (distance(g) < distance(GAINS[best]) ? i : best), 0);
}
