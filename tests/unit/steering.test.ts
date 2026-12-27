import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { viewport } from '../../src/core/viewport';
import { step } from '../../src/game/rider';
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

it.each([1, -1])('a small turn is enough (%i)', (side) => {
  const phone = new PhoneSimulator();
  roll(1, phone);
  expect(roll(1, phone, (t) => side * 12 * Math.min(1, t / 0.3)) * side).toBeGreaterThan(0.6);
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
