import { vi } from 'vitest';
import { on, type Tone } from '../../src/core/events';
import { viewport } from '../../src/core/viewport';
import { isGrindable, type Obstacle } from '../../src/game/course';
import { step } from '../../src/game/rider';
import { app, nextObstacle, pavement, speedAt, startRun, wantedTrick } from '../../src/game/state';
import { type Gesture, gestureFor, poseFor, type Stance } from '../../src/game/tricks';
import { onMotion } from '../../src/input/motion';
import { calibrate, resetPose, sensor } from '../../src/input/sensor';
import { slideDetector } from '../../src/input/slide';
import { onOrientation } from '../../src/input/spin';
import { PhoneSimulator } from './phone';

const FRAME = 1 / 60;

export interface RideOptions {
  spot: number;
  stance?: Stance;
  landscape?: boolean;
  /** knock the phone on every landing off stairs */
  stomps?: boolean;
  /** seconds */
  limit?: number;
}

/** Rides a spot the way a player would: only by moving a simulated phone. */
export function ridePhone({ spot, stance = 1, landscape = false, stomps = true, limit = 90 }: RideOptions) {
  let time = 1;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => time * 1000);
  const phone = new PhoneSimulator(landscape);
  const messages: string[] = [];
  const tones: Tone[] = [];
  let finished = false;
  const stop = [
    on('finish', () => {
      finished = true;
    }),
    on('message', ({ title, detail, tone }) => {
      messages.push(detail ? `${title}: ${detail}` : title);
      tones.push(tone);
    }),
  ];
  const readSensors = () => {
    const { acceleration, alpha } = phone.sample(time);
    onOrientation({ alpha });
    const [x, y, z] = acceleration;
    onMotion({ accelerationIncludingGravity: { x, y, z } });
  };

  Object.assign(viewport, { landscape, rotation: 0 });
  Object.assign(app, { mode: 'count', demo: false, stance });
  Object.assign(sensor, { time: 0, gravity: [0, 0, 9.81], quickTilt: [0, 0], lastPop: -9, mutedUntil: 0, alpha: null });
  resetPose();
  startRun(spot);
  /* a second of lying flat, as in the countdown */
  for (const end = time + 1; time < end; time += FRAME) readSensors();
  calibrate();
  slideDetector.reset(0);
  app.mode = 'run';

  const player = createPlayer(phone, stomps);
  const deadline = time + limit;
  while (!finished && time < deadline) {
    time += FRAME;
    player(time);
    readSensors();
    step(FRAME / 2);
    if (!finished) step(FRAME / 2);
  }
  for (const off of stop) off();
  clock.mockRestore();
  app.mode = 'menu';
  app.demo = true;
  const { run } = app;
  return {
    finished,
    bails: run.bails,
    score: run.score,
    messages,
    tones,
    missed: run.obstacles.filter((o) => !o.done).map((o) => `${o.kind} ${o.want}`),
  };
}

function createPlayer(phone: PhoneSimulator, stomps: boolean) {
  let gesture: Gesture | null = null;
  let flickedAt = -9;
  let knockedAt = -9;
  let popped: Obstacle | null = null;

  const press = (q: Gesture) => {
    gesture = q;
    /* for a shuvit the tail is only tapped while the phone spins */
    if (!q.scoop) phone.targetForward = -q.side * 0.38;
  };
  const go = (q: Gesture, time: number) => {
    gesture = q;
    flickedAt = time;
    if (q.scoop) phone.twist(-q.scoop * (q.deep ? 75 : 40), time + 0.03);
    if (q.flip) phone.slide(q.flip, q.scoop ? 0.35 : 0.24, time + (q.scoop ? 0.2 : 0));
  };

  return (time: number) => {
    const g = app.run;
    phone.targetForward = phone.targetLeft = 0;
    const nearGround = g.speedZ < 0 && g.z - pavement(g.x) < 0.35;
    if (stomps && g.drop && !g.stomp && nearGround && time - knockedAt > 0.5) {
      knockedAt = time;
      phone.knock(time);
    }

    const o = nextObstacle();
    const want = wantedTrick();
    if (g.training && want) {
      const since = time - flickedAt;
      const q = gestureFor(want, app.stance);
      if (since > 2.3) go(q, time);
      else if (since > 1.5) press(q);
    } else if (o) {
      const away = (o.x - g.x) / speedAt(g.x);
      if (g.phase === 'grind') {
        const [forward, left] = poseFor(o.want, app.stance);
        phone.targetForward = forward * 0.4;
        phone.targetLeft = left * 0.4;
      } else if (g.phase === 'roll' && away > 0 && away < 1.15) {
        const q = gestureFor(isGrindable(o) ? 'Ollie' : o.want, app.stance);
        if (away > 0.42) press(q);
        else if (popped !== o) {
          popped = o;
          go(q, time);
        }
      }
    }
    if (gesture && time - flickedAt < (gesture.scoop ? 0.24 : 0.2))
      phone.targetForward = gesture.side * (gesture.scoop ? -0.4 : 0.4);
  };
}
