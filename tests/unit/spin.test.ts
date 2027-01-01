import { describe, expect, it } from 'vitest';
import { DEG } from '../../src/core/math';
import { gestureFor } from '../../src/game/tricks';
import { deepLimit, scoopLimit } from '../../src/input/intent';
import { ridePhone } from '../support/ride';

it('a shuvit takes 15 degrees and a 360 takes 25', () => {
  for (const asked of [null, gestureFor('FS shuvit', 1)]) expect(scoopLimit(asked, 1)).toBeCloseTo(15 * DEG);
  for (const asked of [null, gestureFor('360 flip', 1)]) expect(deepLimit(asked)).toBeCloseTo(25 * DEG);
});

/* just past the limits, and the board still comes all the way round */
describe.each([
  [17, 28],
  [22, 36],
])('turning the phone by %i and %i degrees', (shuvit, deep) => {
  it.each([1, 2, 3, 4, 5, 6, 7])('makes the shuvits and the 360s asked for on spot %i', (spot) => {
    const ride = ridePhone({ spot, spins: [shuvit, deep] });
    expect(ride).toMatchObject({ finished: true, bails: 0 });
    expect(ride.missed).toEqual([]);
    expect(ride.messages.join()).not.toContain('Spin faster');
  });
});
