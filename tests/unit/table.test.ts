import { afterEach, describe, expect, it } from 'vitest';
import { TABLE_EDGE } from '../../src/game/course';
import { pop, step } from '../../src/game/rider';
import { app, startRun } from '../../src/game/state';
import type { Lane, Stance } from '../../src/game/tricks';
import { sensor } from '../../src/input/sensor';
import { FULL_TURN } from '../../src/input/slide-turn';

afterEach(() => {
  Object.assign(sensor, { forward: 0, left: 0, turn: 0, gyro: true });
  Object.assign(app, { mode: 'menu', demo: true, stance: 1 });
});

/** Rides one table in a lane with the phone held in a pose; returns the tricks counted on it. */
function rideTable(lane: Lane, forward: number, turn: number, stance: Stance = 1) {
  Object.assign(app, { mode: 'run', demo: false, stance });
  Object.assign(sensor, { forward: 0, left: 0, turn: 0, gyro: true });
  startRun(1);
  const g = app.run;
  const table = g.obstacles.find((o) => o.kind === 'table');
  if (!table) throw new Error('No table');
  g.x = table.x - 1.9;
  g.y = g.targetY = lane * TABLE_EDGE;
  g.z = table.base;
  pop(1, 0, false);
  while (g.x < table.end - 0.3) {
    if (g.phase === 'grind') Object.assign(sensor, { forward: forward * 0.4, turn: turn * FULL_TURN });
    step(1 / 120);
  }
  return { tricks: g.combo.map((c) => c.name).slice(1), bails: g.bails, done: table.done };
}

describe('the middle of a table', () => {
  it('is for manuals', () => {
    expect(rideTable(0, -1, 0)).toEqual({ tricks: ['Manual'], bails: 0, done: true });
    expect(rideTable(0, 1, 0).tricks).toEqual(['Nose manual']);
  });
  it.each([0, 1, -1])('has no grinds or slides, turned or not (%i)', (turn) => {
    expect(rideTable(0, 0, turn)).toMatchObject({ tricks: [], bails: 0 });
  });
  it('a manual stays one when the phone is turned a little', () => {
    expect(rideTable(0, -1, 1).tricks).toEqual(['Manual']);
  });
});

it('on a rail the name also follows the way the nose points', () => {
  const on = (forward: number, turn: number) => {
    Object.assign(app, { mode: 'run', demo: false, stance: 1 });
    startRun(1);
    const g = app.run;
    const rail = g.obstacles.find((o) => o.kind === 'rail');
    if (!rail) throw new Error('No rail');
    Object.assign(g, { x: rail.x + 1, z: rail.base + rail.height, phase: 'grind', grindOn: rail });
    Object.assign(sensor, { forward: forward * 0.4, turn: turn * FULL_TURN });
    for (let i = 0; i < 60; i++) step(1 / 120);
    return g.combo.at(-1)?.name;
  };
  expect([on(1, 1), on(1, -1), on(-1, 1), on(-1, -1)]).toEqual(['Crooked', 'Overcrook', 'Salad', 'Suski']);
  expect([on(0, 1), on(0, -1)]).toEqual(['Boardslide', 'Lipslide']);
});

describe('the edges of a table', () => {
  it.each([1, -1] as const)('have the grinds and slides on side %i', (lane) => {
    const on = (forward: number, turn: number) => rideTable(lane, forward, turn).tricks.at(-1);
    expect(on(0, 0)).toBe('50-50');
    expect(on(1, 0)).toBe('Nosegrind');
    expect(on(-1, 0)).toBe('5-0');
    /* turned over the table or away from it: that is where the nose goes */
    const over = -lane;
    expect(on(1, over)).toBe('Crooked');
    expect(on(1, -over)).toBe('Overcrook');
    expect(on(-1, over)).toBe('Salad');
    expect(on(-1, -over)).toBe('Suski');
    expect(on(0, over)).toBe('Noseslide');
    expect(on(0, -over)).toBe('Tailslide');
  });
  it('have the same names for goofy', () => {
    expect(rideTable(1, -1, -1, -1).tricks.at(-1)).toBe('Salad');
  });
});
