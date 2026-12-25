import { on } from '../core/events';
import { demoRider } from './demo';
import { step } from './rider';
import { app, startRun } from './state';
import type { Stance } from './tricks';

/** Let the demo rider do a whole spot without drawing anything. */
export function simulate(spot: number, stance: Stance = app.stance) {
  const before = { mode: app.mode, demo: app.demo, stance: app.stance };
  let finished = false;
  Object.assign(app, { mode: 'menu', demo: true, stance });
  startRun(spot);
  const run = app.run;
  const off = on('finish', () => {
    finished = true;
  });
  for (let i = 0; i < 20_000 && !finished; i++) {
    demoRider();
    step(1 / 120);
  }
  off();
  Object.assign(app, before);
  return {
    finished,
    bails: run.bails,
    score: run.score,
    missed: run.obstacles.filter((o) => !o.done).map((o) => `${o.kind} ${o.want}`),
  };
}
