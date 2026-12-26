import { afterEach, describe, expect, it } from 'vitest';
import { DEG } from '../../src/core/math';
import { gestureFor } from '../../src/game/tricks';
import { deepLimit, flipLimit, scoopLimit } from '../../src/input/intent';
import { GAINS, NORMAL, SENSES, sensitivity } from '../../src/input/sensitivity';
import { ridePhone } from '../support/ride';

const setLevels = (level: number) => {
  for (const sense of SENSES) sensitivity[sense] = level;
};
afterEach(() => setLevels(NORMAL));

/* hands that match the level, as after calibrating */
describe.each([0, NORMAL, 4])('on level %i', (level) => {
  it.each([
    [0.5, 0.02],
    [1, 0.08],
  ])('hands that are %f sloppy still get the tricks they want', (sloppiness, allowed) => {
    setLevels(level);
    let missed = 0;
    let bails = 0;
    let rides = 0;
    for (const seed of [1, 2, 3])
      for (const spot of [1, 2, 3, 4, 5, 6, 7]) {
        const r = ridePhone({ spot, sloppiness, seed, strength: 1 / GAINS[level] });
        missed += r.missed.length;
        bails += r.bails;
        rides++;
      }
    /* about 9 tricks in a ride */
    expect(missed).toBeLessThanOrEqual(rides * 9 * allowed);
    expect(bails).toBe(0);
  });
});

it('a clear movement counts even when another trick is asked for', () => {
  const ollie = gestureFor('Ollie', 1);
  expect(0.21).toBeGreaterThan(flipLimit(ollie, 1));
  expect(40 * DEG).toBeGreaterThan(scoopLimit(ollie, 1));
  expect(75 * DEG).toBeGreaterThan(deepLimit(gestureFor('Pop shuvit', 1)));
});
