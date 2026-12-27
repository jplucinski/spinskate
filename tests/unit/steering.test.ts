import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { viewport } from '../../src/core/viewport';
import { pop, step } from '../../src/game/rider';
import { app, startRun } from '../../src/game/state';
import { onMotion } from '../../src/input/motion';
import { resetPose, sensor } from '../../src/input/sensor';
import { slideDetector } from '../../src/input/slide';
import { onOrientation } from '../../src/input/spin';
import { PhoneSimulator } from '../support/phone';

const FRAME = 1 / 60;
let time = 1;

beforeEach(() => {
  time = 1;
  vi.spyOn(performance, 'now').mockImplementation(() => time * 1000);
  Object.assign(viewport, { landscape: false, rotation: 0 });
  Object.assign(app, { mode: 'run', demo: false, stance: 1 });
  Object.assign(sensor, {
    time: 0,
    gravity: [0, 0, 9.81],
    quickTilt: [0, 0],
    alpha: null,
    neutral: [0, 0],
    lastPop: -9,
  });
  resetPose();
  startRun(0);
  slideDetector.reset(0);
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(app, { mode: 'menu', demo: true });
});

/** Rolls for a while; `turned` is the angle at which the phone is held, in degrees. */
function roll(seconds: number, phone: PhoneSimulator, turned = (_: number) => 0) {
  const start = time;
  while (time < start + seconds) {
    time += FRAME;
    const { acceleration, linear, alpha } = phone.sample(time);
    onOrientation({ alpha: (alpha + turned(time - start) + 360) % 360 });
    const [x, y, z] = acceleration;
    onMotion({ accelerationIncludingGravity: { x, y, z }, acceleration: { x: linear[0], y: linear[1], z: linear[2] } });
    step(FRAME);
  }
  return app.run.y;
}

it.each([1, -1])('a small slide moves the board clearly to that side (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  phone.slide(side, 0.14, time);
  expect(roll(1, phone) * side).toBeGreaterThan(0.4);
});

it.each([1, -1])('holding the phone turned steers to that side (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  expect(roll(1, phone, (t) => side * 20 * Math.min(1, t / 0.3)) * side).toBeGreaterThan(0.6);
  expect(app.run.phase).toBe('roll');
});

it('rolls straight when the phone only trembles', () => {
  expect(Math.abs(roll(5, new PhoneSimulator(), (t) => 3 * Math.sin(t * 5)))).toBeLessThan(0.1);
});

it.each([1, -1])('a turn of 16 degrees is enough (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  expect(roll(1, phone, (t) => side * 16 * Math.min(1, t / 0.3)) * side).toBeGreaterThan(0.6);
});

it.each([1, -1])('a quick turn steers at once (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  expect(roll(0.8, phone, (t) => side * 25 * Math.min(1, t / 0.08)) * side).toBeGreaterThan(0.7);
});

it.each([1, -1])('straightening the phone does not steer back (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  const there = roll(0.8, phone, (t) => side * 15 * Math.max(0, Math.min(1, t / 0.2, (0.7 - t) / 0.2))) * side;
  expect(roll(1.5, phone) * side).toBeGreaterThan(there - 0.05);
});

it('steers all the way to an obstacle and right after a landing', () => {
  const phone = new PhoneSimulator();
  startRun(1);
  const g = app.run;
  const [first] = g.obstacles;
  g.x = first.x - 3;
  phone.targetLeft = -0.25;
  expect(roll(0.6, phone)).toBeLessThan(-0.6);
  g.x = 0;
  g.y = g.targetY = 0;
  g.sinceLanding = 0;
  expect(roll(0.7, phone)).toBeLessThan(-0.6);
});

it('keeps steering the same way after an ollie with the phone still turned', () => {
  const phone = new PhoneSimulator();
  startRun(0);
  roll(0.5, phone);
  const turn = (t: number) => -18 * Math.min(1, t / 0.1);
  roll(0.3, phone, turn);
  pop(1, 0, false);
  roll(1.2, phone, () => -18);
  app.run.y = app.run.targetY = 0;
  expect(roll(0.6, phone, () => -18)).toBeLessThan(-0.5);
  const before = app.run.y;
  expect(roll(0.6, phone)).toBeLessThan(before + 0.1);
});

it('a rail can be passed on the side, and an ollie next to it still lands on it', () => {
  for (const jumps of [false, true]) {
    startRun(1);
    const g = app.run;
    const rail = g.obstacles.find((o) => o.kind === 'rail');
    if (!rail) throw new Error('No rail');
    Object.assign(g, { x: rail.x - 1.9, y: -0.9, targetY: -0.9, z: rail.base });
    if (jumps) pop(1, 0, false);
    let grinds = false;
    while (g.x < rail.end) {
      step(1 / 120);
      grinds ||= g.phase === 'grind' && Math.abs(g.y) < 0.05;
    }
    expect([g.bails, grinds]).toEqual([0, jumps]);
  }
});

describe('leaning the phone like a board', () => {
  it.each([1, -1])('steers to that side, more the further it leans (%i)', (side) => {
    const ride = (lean: number) => {
      const phone = new PhoneSimulator();
      startRun(0);
      resetPose();
      roll(1, phone);
      phone.targetLeft = lean * side;
      return roll(0.5, phone) * side;
    };
    const [little, more, most] = [ride(0.1), ride(0.17), ride(0.25)];
    expect(little).toBeGreaterThan(0.05);
    expect(more).toBeGreaterThan(little + 0.2);
    expect(most).toBeGreaterThan(more + 0.2);
  });

  it('works without a gyroscope', () => {
    const phone = new PhoneSimulator();
    for (let i = 0; i < 90; i++) {
      phone.targetLeft = i > 45 ? 0.25 : 0;
      time += FRAME;
      const [x, y, z] = phone.sample(time).acceleration;
      onMotion({ accelerationIncludingGravity: { x, y, z } });
      step(FRAME);
    }
    expect(app.run.y).toBeGreaterThan(0.5);
  });

  it('stays where it was steered when the phone is level again', () => {
    const phone = new PhoneSimulator();
    roll(1, phone);
    phone.targetLeft = 0.2;
    const there = roll(0.4, phone);
    phone.targetLeft = 0;
    expect(roll(2, phone)).toBeGreaterThan(there - 0.05);
  });
});

it('a phone left a bit askew after a shuvit does not steer the board away', () => {
  const phone = new PhoneSimulator();
  startRun(0);
  roll(0.5, phone);
  expect(Math.abs(roll(5, phone, (t) => 7 * Math.min(1, t / 0.1)))).toBeLessThan(0.15);
});

describe('riding flat', () => {
  /** Rolls for ten seconds with the hands doing something; returns what the game took for a trick. */
  function ride(hands: (t: number, phone: PhoneSimulator) => void) {
    const phone = new PhoneSimulator();
    startRun(0);
    resetPose();
    roll(1, phone);
    const start = time;
    const seen = new Set<string>();
    let furthest = 0;
    while (time < start + 10) {
      hands(time - start, phone);
      furthest = Math.max(furthest, Math.abs(roll(FRAME / 2, phone)));
      if (app.run.phase !== 'roll') seen.add(app.run.phase);
      if (app.run.manual) seen.add('manual');
    }
    return { seen: [...seen], furthest };
  }

  it.each([1, -1])('hands that slowly sink or rise do not pop or start a manual (%i)', (way) => {
    const { seen } = ride((t, phone) => {
      phone.targetForward = (way * 0.4 * t) / 10;
    });
    expect(seen).toEqual([]);
  });

  it('carving from side to side with an unsteady hand only steers', () => {
    const { seen, furthest } = ride((t, phone) => {
      phone.targetLeft = 0.25 * Math.sin(t * 2.5);
      phone.targetForward = 0.2 * Math.sin(t * 3.7);
    });
    expect(seen).toEqual([]);
    expect(furthest).toBeGreaterThan(0.5);
  });

  it('a clear press still is a manual', () => {
    const { seen } = ride((_, phone) => {
      phone.targetForward = -0.38;
    });
    expect(seen).toEqual(['manual']);
  });
});
