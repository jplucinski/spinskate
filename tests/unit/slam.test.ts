import { afterEach, describe, expect, it } from 'vitest';
import { isSmallGap, type Obstacle, speedOn } from '../../src/game/course';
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
      if (o.kind === 'stairs' || isSmallGap(o)) continue;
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

it('asks for the same stairs again when the landing off many steps was not stomped', () => {
  const ride = ridePhone({ spot: 1, stomps: false, limit: 90 });
  expect(ride.finished).toBe(false);
  expect(ride.bails).toBeGreaterThan(2);
  expect(ride.missed).toEqual(['stairs Kickflip']);
  expect(ride.messages).toContain('Ollie: Sketchy. Stomp the landing');
});

describe('without an ollie', () => {
  /** Rolls straight at the first obstacle of a kind. */
  function rollAt(spot: number, fits: (o: Obstacle) => boolean) {
    Object.assign(app, { mode: 'run', demo: false });
    resetPose();
    startRun(spot);
    const g = app.run;
    const o = g.obstacles.find(fits);
    if (!o) throw new Error('No such obstacle');
    Object.assign(g, { x: o.x - 1, z: o.base });
    let last = g.z;
    let biggestStep = 0;
    const names = new Set<string>();
    while (g.x < o.end + 1 && !g.bails) {
      step(1 / 120);
      biggestStep = Math.max(biggestStep, Math.abs(g.z - last));
      last = g.z;
      for (const c of g.combo) names.add(c.name);
    }
    return { g, o, biggestStep, names: [...names] };
  }

  it('a small gap can be rolled over, but does not count', () => {
    const { g, o } = rollAt(1, isSmallGap);
    expect(g.bails).toBe(0);
    expect(o.done).toBe(false);
  });

  it('a big gap is a slam', () => {
    expect(rollAt(3, (o) => o.kind === 'gap' && !isSmallGap(o)).g.bails).toBe(1);
  });

  it.each([1, 2, 4, 5, 6])('stairs are a firecracker, a quick way past (spot %i)', (spot) => {
    const { g, o, biggestStep, names } = rollAt(spot, (s) => s.kind === 'stairs');
    expect(g.bails).toBe(0);
    expect(names).toEqual(['Firecracker']);
    expect(o.done).toBe(false);
    expect(g.z).toBeCloseTo(o.base - o.height);
    expect(biggestStep).toBeLessThan(0.1);
  });
});
