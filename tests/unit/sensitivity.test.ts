import { beforeEach, describe, expect, it } from 'vitest';
import { NORMAL, sensitivity } from '../../src/input/sensitivity';
import { ridePhone, tunePhone } from '../support/ride';

beforeEach(() => {
  Object.assign(sensitivity, { tilt: NORMAL, slide: NORMAL, spin: NORMAL, stomp: NORMAL });
});

it('calibration leaves an average player on the middle level', () => {
  expect(tunePhone(1)).toMatchObject({ finished: true, levels: { tilt: 2, slide: 2, spin: 2, stomp: 2 } });
});

describe.each([
  ['gentle', 0.65],
  ['strong', 1.6],
])('a %s player', (_, strength) => {
  it('rides better after calibrating', () => {
    /* slams and tricks missed on four spots */
    const mistakes = () =>
      [0, 1, 2, 4].reduce((sum, spot) => {
        const { bails, missed } = ridePhone({ spot, strength });
        return sum + bails + missed.length;
      }, 0);
    const before = mistakes();
    expect(tunePhone(strength).finished).toBe(true);
    const after = mistakes();
    expect(after).toBeLessThan(before / 2);
    expect(after).toBeLessThanOrEqual(2);
  });
});
