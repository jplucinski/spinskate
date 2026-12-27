import { afterEach, describe, expect, it } from 'vitest';
import { TABLE_EDGE } from '../../src/game/course';
import { pop, step } from '../../src/game/rider';
import { app, startRun } from '../../src/game/state';
import { type Lane, laneFor, type Stance } from '../../src/game/tricks';
import { sensor } from '../../src/input/sensor';

afterEach(() => {
  Object.assign(sensor, { forward: 0, left: 0 });
  Object.assign(app, { mode: 'menu', demo: true, stance: 1 });
});

/** Rides one table in a lane with the phone held in a pose; returns the tricks counted on it. */
function rideTable(lane: Lane, forward: number, left: number, stance: Stance = 1) {
  Object.assign(app, { mode: 'run', demo: false, stance });
  Object.assign(sensor, { forward: 0, left: 0 });
  startRun(1);
  const g = app.run;
  const table = g.obstacles.find((o) => o.kind === 'table');
  if (!table) throw new Error('No table');
  g.x = table.x - 1.9;
  g.y = g.targetY = lane * TABLE_EDGE;
  g.z = table.base;
  pop(1, 0, false);
  while (g.x < table.end - 0.3) {
    if (g.phase === 'grind') Object.assign(sensor, { forward: forward * 0.4, left: left * 0.4 });
    step(1 / 120);
  }
  return { tricks: g.combo.map((c) => c.name).slice(1), bails: g.bails, done: table.done };
}

describe('the middle of a table', () => {
  it('is for manuals', () => {
    expect(rideTable(0, -1, 0)).toEqual({ tricks: ['Manual'], bails: 0, done: true });
    expect(rideTable(0, 1, 0).tricks).toEqual(['Nose manual']);
  });
  it.each([
    [0, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
  ])('has no grinds or slides (%i, %i)', (forward, left) => {
    expect(rideTable(0, forward, left)).toMatchObject({ tricks: [], bails: 0 });
  });
});

describe('the edges of a table', () => {
  it.each([1, -1] as const)('have the grinds and slides on side %i', (lane) => {
    const on = (forward: number, left: number) => rideTable(lane, forward, left).tricks.at(-1);
    expect(on(0, 0)).toBe('50-50');
    expect(on(1, 0)).toBe('Nosegrind');
    expect(on(-1, 0)).toBe('5-0');
    expect(on(1, -1)).toBe('Crooked');
    expect(on(1, 1)).toBe('Noseslide');
    expect(on(-1, 1)).toBe('Tailslide');
    expect(on(-1, -1)).toBe(lane > 0 ? 'Salad' : 'Suski');
  });
  it('take a lean without a tilt as one on the nose', () => {
    expect(rideTable(1, 0, 1).tricks.at(-1)).toBe('Noseslide');
    expect(rideTable(1, 0, -1).tricks.at(-1)).toBe('Crooked');
  });
  it.each([1, -1] as const)('have a salad and a suski for stance %i where the game asks for them', (stance) => {
    for (const name of ['Salad', 'Suski'])
      expect(rideTable(laneFor(name, stance), -1, -stance, stance).tricks.at(-1)).toBe(name);
  });
});
