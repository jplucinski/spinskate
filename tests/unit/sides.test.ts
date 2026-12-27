import { afterEach, describe, expect, it } from 'vitest';
import { buildCourse } from '../../src/game/course';
import { step } from '../../src/game/rider';
import { SPOTS } from '../../src/game/spots';
import { app, startRun } from '../../src/game/state';
import { ridePhone } from '../support/ride';

afterEach(() => {
  Object.assign(app, { mode: 'menu', demo: true });
});

describe.each(SPOTS.map(({ name }, spot) => ({ name, spot })).slice(1))('$name', ({ spot }) => {
  it.each([1, -1] as const)('the ledges and rails on side %i can be ground by moving a phone', (side) => {
    const ride = ridePhone({ spot, side });
    expect(ride).toMatchObject({ finished: true, bails: 0, sidesMissed: 0 });
    /* a shuvit and a varial are close: allow two mix-ups on a spot */
    expect(ride.missed.length).toBeLessThanOrEqual(2);
  });

  it('has a ledge and a rail at every stop, clear of the obstacles', () => {
    const { obstacles, sides } = buildCourse(SPOTS[spot]);
    for (let i = 0; i < sides.length; i += 2) {
      expect([sides[i].kind, sides[i + 1].kind].sort()).toEqual(['ledge', 'rail']);
      for (const o of obstacles) expect(o.end < sides[i].x - 5 || o.x > sides[i].end + 5).toBe(true);
    }
  });
});

it('rolls past a ledge on the side without a slam when there was no pop', () => {
  Object.assign(app, { mode: 'run', demo: false });
  startRun(1);
  const g = app.run;
  const [ledge] = g.sides;
  g.x = ledge.x - 5;
  g.y = g.targetY = 1.05;
  g.z = ledge.base;
  while (g.x < ledge.end) step(1 / 120);
  expect(g.bails).toBe(0);
  expect(Math.abs(g.y)).toBeLessThan(0.7);
});
