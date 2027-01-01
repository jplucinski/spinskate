import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEG } from '../../src/core/math';
import { viewport } from '../../src/core/viewport';
import { step } from '../../src/game/rider';
import { app, startRun } from '../../src/game/state';
import { onMotion } from '../../src/input/motion';
import { resetPose, sensor } from '../../src/input/sensor';
import { slideDetector } from '../../src/input/slide';
import { onOrientation } from '../../src/input/spin';
import { boardPose } from '../../src/render/skateboard-pose';
import { PhoneSimulator } from '../support/phone';

/* A grind is steered around z, the axis that stands upright on the street: turn the phone flat and the board turns with it. */

const FRAME = 1 / 60;
let time = 1;
let phone: PhoneSimulator;

beforeEach(() => {
  time = 1;
  vi.spyOn(performance, 'now').mockImplementation(() => time * 1000);
  Object.assign(app, { mode: 'run', demo: false, stance: 1 });
});
afterEach(() => {
  vi.restoreAllMocks();
  sensor.gyro = null;
  Object.assign(app, { mode: 'menu', demo: true });
});

function hold(seconds: number, gyro = true) {
  for (const end = time + seconds; time < end; ) {
    time += FRAME;
    const { acceleration, linear, alpha } = phone.sample(time);
    if (gyro) onOrientation({ alpha });
    const [x, y, z] = acceleration;
    onMotion({ accelerationIncludingGravity: { x, y, z }, acceleration: { x: linear[0], y: linear[1], z: linear[2] } });
    step(FRAME);
    app.time += FRAME;
    boardPose();
  }
}

/** Puts the board on the first obstacle of this kind, with the phone held straight. */
function grindOn(kind: 'rail' | 'curb', { landscape = false, gyro = true } = {}) {
  Object.assign(viewport, { landscape, rotation: 0 });
  Object.assign(sensor, { time: 0, gravity: [0, 0, 9.81], quickTilt: [0, 0], neutral: [0, 0], alpha: null });
  Object.assign(sensor, { lastPop: -9, mutedUntil: 0, gyro: null });
  phone = new PhoneSimulator(landscape);
  resetPose();
  startRun(1);
  slideDetector.reset(0);
  const g = app.run;
  hold(0.5, gyro);
  const o = [...g.obstacles, ...g.sides].find((a) => a.kind === kind && (kind === 'rail' || a.side > 0));
  if (!o) throw new Error(`No ${kind}`);
  const y = kind === 'curb' ? o.y : 0;
  Object.assign(g, { x: o.x + 0.3, y, targetY: y, z: o.base + o.height, phase: 'grind', grindOn: o, pose: null });
  hold(0.1, gyro);
  return o;
}

/** Where the nose points, degrees to the left. */
function heading() {
  const { place } = boardPose();
  const [a, b] = [place(0, 0, 0), place(1, 0, 0)];
  return Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG;
}

describe.each([false, true])('in a grind, landscape %s', (landscape) => {
  it.each([1, -1])('turning the phone turns the board across, the same way (%i)', (way) => {
    grindOn('rail', { landscape });
    phone.targetTurn = way * 35;
    hold(0.6);
    expect(app.run.grind?.name).toBe(way > 0 ? 'Boardslide' : 'Lipslide');
    expect(heading() * way).toBeGreaterThan(75);
  });

  it.each([1, -1])('leaning the phone does not (%i)', (way) => {
    grindOn('rail', { landscape });
    phone.targetLeft = way * 0.4;
    hold(0.6);
    expect(app.run.grind?.name).toBe('50-50');
    expect(Math.abs(heading())).toBeLessThan(5);
  });
});

it('the tail pressed and the phone turned is an angled grind, not a shuvit', () => {
  grindOn('rail');
  phone.targetForward = -0.4;
  phone.targetTurn = 35;
  hold(0.6);
  expect(app.run.phase).toBe('grind');
  expect(app.run.grind?.name).toBe('Salad');
});

it('an ollie out of a slide is no shuvit when the phone comes back straight', () => {
  grindOn('rail');
  phone.targetTurn = 35;
  hold(0.5);
  phone.targetForward = -0.4;
  hold(0.3);
  phone.targetForward = 0.4;
  phone.targetTurn = 0;
  hold(0.15);
  phone.targetForward = 0;
  hold(0.25);
  expect(app.run.phase).toBe('air');
  expect(app.run.trick).toMatchObject({ name: 'Ollie', scoop: 0, waiting: false });
});

it('after a slide the phone can come back without steering the board away', () => {
  const o = grindOn('rail');
  phone.targetTurn = 35;
  hold(0.4);
  app.run.x = o.end - 0.1;
  hold(0.5);
  phone.targetTurn = 0;
  hold(1.5);
  expect(Math.abs(app.run.y)).toBeLessThan(0.15);
});

describe('on a curb', () => {
  it('turning the phone slides and stays on it', () => {
    grindOn('curb');
    phone.targetTurn = -35;
    hold(0.6);
    expect(app.run.phase).toBe('grind');
    expect(app.run.grind?.name).toMatch(/slide/);
  });
  it('leaning away drops off', () => {
    grindOn('curb');
    phone.targetLeft = -0.3;
    hold(0.6);
    expect(app.run.phase).toBe('roll');
  });
});

it('a phone without a gyroscope leans instead', () => {
  grindOn('rail', { gyro: false });
  phone.targetLeft = 0.4;
  hold(0.6, false);
  expect(app.run.grind?.name).toBe('Boardslide');
});
