import { afterEach, describe, expect, it } from 'vitest';
import { buildCourse } from '../../src/game/course';
import { step } from '../../src/game/rider';
import { SPOTS } from '../../src/game/spots';
import { app, startRun } from '../../src/game/state';
import { resetPose } from '../../src/input/sensor';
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

  it('has something to grind on both sides at every stop, clear of the obstacles', () => {
    const { obstacles, sides } = buildCourse(SPOTS[spot]);
    for (let i = 0; i < sides.length; i += 2) {
      const kinds = [sides[i].kind, sides[i + 1].kind].sort();
      expect(['curb curb', 'ledge rail']).toContain(kinds.join(' '));
      for (const o of obstacles) expect(o.end < sides[i].x - 5 || o.x > sides[i].end + 5).toBe(true);
    }
  });
});

it('rolls past a ledge on the side without a slam when there was no pop', () => {
  Object.assign(app, { mode: 'run', demo: false });
  startRun(1);
  const g = app.run;
  const ledge = g.sides.find((o) => o.kind === 'ledge' && o.side > 0);
  if (!ledge) throw new Error('No ledge');
  g.x = ledge.x - 5;
  g.y = g.targetY = 1.05;
  g.z = ledge.base;
  while (g.x < ledge.end) step(1 / 120);
  expect(g.bails).toBe(0);
  expect(Math.abs(g.y)).toBeLessThan(0.7);
});

describe('a curb', () => {
  /** Rides beside the first curb on the left, steering to `targetY`. */
  function besideCurb(y: number, targetY: number) {
    Object.assign(app, { mode: 'run', demo: false });
    resetPose();
    startRun(1);
    const g = app.run;
    const curb = g.sides.find((o) => o.kind === 'curb' && o.side > 0);
    if (!curb) throw new Error('No curb');
    Object.assign(g, { x: curb.x + 1, y, targetY, z: curb.base });
    for (let i = 0; i < 60; i++) step(1 / 120);
    return { g, curb };
  }

  it('is ground without an ollie by turning into it', () => {
    const { g, curb } = besideCurb(0.4, 1.05);
    expect(g.phase).toBe('grind');
    expect(g.grindOn).toBe(curb);
    expect(g.combo.map((c) => c.name)).toContain('Slappy');
  });

  it('lets the board roll along when it hardly turns', () => {
    const { g } = besideCurb(0.8, 0.9);
    expect(g.phase).toBe('roll');
    expect(g.y).toBeLessThan(0.85);
    expect(g.bails).toBe(0);
  });

  it('is left by turning away', () => {
    const { g } = besideCurb(0.4, 1.05);
    g.targetY = 0;
    for (let i = 0; i < 60; i++) step(1 / 120);
    expect(g.phase).toBe('roll');
    expect(g.y).toBeLessThan(0.6);
  });
});
