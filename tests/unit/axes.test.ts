import { beforeEach, describe, expect, it } from 'vitest';
import { DEG } from '../../src/core/math';
import { cross, normalize, sub } from '../../src/core/vector';
import { flick, pop, step } from '../../src/game/rider';
import { app, startRun } from '../../src/game/state';
import { resetPose, sensor } from '../../src/input/sensor';
import { boardPose } from '../../src/render/skateboard-pose';

const FRAME = 1 / 120;

/** How the deck lies as seen along the ride: front end up, and leaning to a side, in degrees. */
function tilt() {
  const { place } = boardPose();
  const middle = place(0, 0, 0);
  const [x, y, z] = normalize(cross(sub(place(1, 0, 0), middle), sub(place(0, 1, 0), middle)));
  return { front: Math.atan2(-x, z) / DEG, side: Math.atan2(y, z) / DEG };
}

/** Pops a trick and returns the tilt in every frame until just after the landing. */
function tiltsIn(scoop: number, deep = false, hold = () => {}) {
  for (let i = 0; i < 30; i++) {
    app.time += FRAME;
    boardPose();
  }
  pop(1, scoop, deep, 0.8);
  flick(0);
  const tilts: ReturnType<typeof tilt>[] = [];
  for (let i = 0; i < 240 && !(app.run.phase === 'roll' && app.run.sinceLanding > 0.1); i++) {
    step(FRAME);
    hold();
    app.time += FRAME;
    tilts.push(tilt());
  }
  expect(app.run.phase).toBe('roll');
  return tilts;
}

describe('axes of a trick', () => {
  beforeEach(() => {
    Object.assign(app, { mode: 'run', demo: true, stance: 1, time: 1 });
    resetPose();
    startRun(0);
  });

  it.each([
    ['pop shuvit', 1, false],
    ['FS shuvit', -1, false],
    ['360 shuvit', 1, true],
  ])('%s only turns flat: it never leans to a side', (_, scoop, deep) => {
    for (const { side } of tiltsIn(scoop, deep)) expect(Math.abs(side)).toBeLessThan(0.5);
  });

  it('lands a shuvit without the nose jumping', () => {
    const tilts = tiltsIn(1);
    for (let i = 1; i < tilts.length; i++) expect(Math.abs(tilts[i].front - tilts[i - 1].front)).toBeLessThan(5);
  });

  it('follows the phone the same way after half a turn', () => {
    const lean = (scoop: number) => {
      resetPose();
      startRun(0);
      return tiltsIn(scoop, false, () => {
        sensor.left = app.run.phase === 'air' ? 0.3 : 0;
      });
    };
    const [ollie, shuvit] = [lean(0), lean(1)].map((t) => Math.max(...t.map(({ side }) => side)));
    expect(ollie).toBeGreaterThan(5);
    expect(shuvit).toBeCloseTo(ollie, 0);
  });
});
