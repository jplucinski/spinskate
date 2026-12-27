import { ease, TAU } from '../core/math';

/**
 * One euro filter: smooths a lot while the hand is still and hardly at all while it moves,
 * so the board does not tremble and does not lag either.
 * `calm` is the cut-off in Hz at rest, `eager` adds Hz for every unit per second of movement.
 */
export function createSmoother(calm: number, eager: number) {
  let value = 0;
  let raw = 0;
  let speed = 0;
  return {
    reset(to = 0) {
      value = raw = to;
      speed = 0;
    },
    feed(next: number, dt: number) {
      speed += ((next - raw) / dt - speed) * ease(dt, 0.03);
      raw = next;
      value += (next - value) * ease(dt, 1 / (TAU * (calm + eager * Math.abs(speed))));
      return value;
    },
  };
}
