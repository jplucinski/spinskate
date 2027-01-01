import { DEG } from '../core/math';
import { app, wantedTrick } from '../game/state';
import { type Gesture, gestureFor, isHeld } from '../game/tricks';
import { TWIST } from './sensor';
import { SLIDE } from './slide';

/**
 * No hand moves in one direction only: every ollie also drifts sideways and turns a little.
 * So a slide or a spin has to be a clear one to change the trick, and an unclear one goes to the trick being asked for.
 * A clear wrong movement still makes the wrong trick. A typical flip slides 0.24 m/s, a shuvit turns 20° and a 360 turns 35°.
 * While another trick is asked for, a turn has to be bigger: hands turn up to 25° in a plain ollie, and some turn 40° for a shuvit.
 */
const FLIP = { asked: SLIDE.push, free: 0.15, notAsked: 0.19 };
const SCOOP = { asked: TWIST.scoop, free: TWIST.scoop, notAsked: 30 * DEG };
const DEEP = { asked: TWIST.deep, free: TWIST.deep, notAsked: 60 * DEG };

const pick = (limits: typeof FLIP, asked: boolean | undefined) =>
  asked === undefined ? limits.free : asked ? limits.asked : limits.notAsked;

/** The gesture the course or the coach is waiting for; rails and tables are entered with an ollie. */
export function askedGesture(): Gesture | null {
  const want = wantedTrick();
  return want ? gestureFor(isHeld(want) ? 'Ollie' : want, app.stance) : null;
}

/** The weakest slide in this direction that flips the board, m/s. */
export const flipLimit = (asked: Gesture | null, direction: number) =>
  pick(FLIP, asked ? asked.flip === direction : undefined);

/** The smallest turn that scoops the board. `twist` is positive counterclockwise, a scoop is the other way round. */
export const scoopLimit = (asked: Gesture | null, twist: number) =>
  pick(SCOOP, asked ? asked.scoop === -Math.sign(twist) : undefined);

/** The smallest turn that makes it a 360. */
export const deepLimit = (asked: Gesture | null) => pick(DEEP, asked?.scoop ? asked.deep : undefined);
