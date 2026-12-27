import { afterEach, describe, expect, it } from 'vitest';
import { speedOn } from '../../src/game/course';
import { step } from '../../src/game/rider';
import { SPOTS } from '../../src/game/spots';
import { app, startRun } from '../../src/game/state';
import { resetPose } from '../../src/input/sensor';
import { ridePhone } from '../support/ride';

afterEach(() => {
  Object.assign(app, { mode: 'menu', demo: true });
});

describe.each(SPOTS.map(({ name }, spot) => ({ name, spot })).slice(1))('$name', ({ spot }) => {
  it('puts you back in front of the obstacle you slammed on, with time to try again', () => {
    Object.assign(app, { mode: 'run', demo: false });
    resetPose();
    startRun(spot);
    const g = app.run;
    for (const [i, o] of g.obstacles.entries()) {
      g.x = o.x - 1;
      g.phase = 'roll';
      const { bails } = g;
      for (let k = 0; k < 600 && !(g.bails > bails && g.phase === 'roll'); k++) step(1 / 120);
      expect(g.bails).toBe(bails + 1);
      expect(g.x).toBeLessThan(o.x - speedOn(g.spot, g.heights, g.x) * 1.5);
      if (i) expect(g.x).toBeGreaterThan(g.obstacles[i - 1].end);
      g.targetY = 0;
    }
  });
});

it('asks for the same stairs again when the landing was not stomped', () => {
  const ride = ridePhone({ spot: 1, stomps: false, limit: 40 });
  expect(ride.finished).toBe(false);
  expect(ride.bails).toBeGreaterThan(2);
  expect(ride.missed).toContain('stairs Ollie');
});
