import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/game/simulate';
import { SPOTS } from '../../src/game/spots';
import { ridePhone } from '../support/ride';

const spots = SPOTS.map(({ name }, spot) => ({ name, spot }));

describe.each([
  ['regular', 1],
  ['goofy', -1],
] as const)('%s', (_, stance) => {
  it.each(spots)('the demo rider does everything asked for on $name', ({ spot }) => {
    expect(simulate(spot, stance)).toMatchObject({ finished: true, bails: 0, missed: [] });
  });

  it.each(spots)('$name can be ridden to the end by moving a phone', ({ spot }) => {
    const ride = ridePhone({ spot, stance });
    expect(ride).toMatchObject({ finished: true, bails: 0 });
    /* a shuvit and a varial are close: allow two mix-ups on a spot */
    expect(ride.missed.length).toBeLessThanOrEqual(2);
  });
});

it('can be ridden in landscape', () => {
  expect(ridePhone({ spot: 1, landscape: true })).toMatchObject({ finished: true, bails: 0 });
});

it('says which landings were clean and which were slams', () => {
  const tones = new Set(ridePhone({ spot: 1, stomps: false }).tones);
  expect(tones).toEqual(new Set(['plain', 'clean', 'slam']));
});

it('slams when a landing off stairs is not stomped', () => {
  const ride = ridePhone({ spot: 1, stomps: false });
  expect(ride.bails).toBeGreaterThan(0);
  expect(ride.messages).toContain('Slam: Stomp the landing');
});
