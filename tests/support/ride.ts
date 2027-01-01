import { vi } from 'vitest';
import { on, type Tone } from '../../src/core/events';
import { viewport } from '../../src/core/viewport';
import { farSide, isGrindable, laneAt, type Obstacle } from '../../src/game/course';
import { step } from '../../src/game/rider';
import { app, nextObstacle, pavement, sidesAhead, speedAt, startRun, TO_SIDE, wantedTrick } from '../../src/game/state';
import { type Gesture, gestureFor, laneFor, poseFor, type Stance } from '../../src/game/tricks';
import { onMotion } from '../../src/input/motion';
import { sensitivity } from '../../src/input/sensitivity';
import { calibrate, resetPose, sensor } from '../../src/input/sensor';
import { slideDetector } from '../../src/input/slide';
import { onOrientation } from '../../src/input/spin';
import { startTuning, type TuningStep, tuning } from '../../src/input/tuning';
import { PhoneSimulator } from './phone';

const FRAME = 1 / 60;

export interface RideOptions {
  spot: number;
  stance?: Stance;
  landscape?: boolean;
  /** knock the phone on every landing off stairs */
  stomps?: boolean;
  /** how hard this player moves the phone, 1 = average */
  strength?: number;
  /** 0 = every movement is clean; 1 = a real hand that also drifts sideways, turns a little and is never twice the same */
  sloppiness?: number;
  seed?: number;
  /** how far the phone turns for a shuvit and for a 360, degrees */
  spins?: [shuvit: number, deep: number];
  /** whether the phone reports movement without gravity */
  fused?: boolean;
  /** steer to the ledges and rails on this side */
  side?: 1 | -1;
  /** seconds */
  limit?: number;
}

/** Rides a spot the way a player would: only by moving a simulated phone. */
export function ridePhone({
  spot,
  stance = 1,
  landscape = false,
  stomps = true,
  strength = 1,
  sloppiness = 0,
  seed = 1,
  spins = [40, 75],
  fused = true,
  side,
  limit = 90,
}: RideOptions) {
  let time = 1;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => time * 1000);
  const phone = new PhoneSimulator(landscape, strength);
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
    const { acceleration, linear, alpha } = phone.sample(time);
    onOrientation({ alpha });
    const [x, y, z] = acceleration;
    onMotion({
      accelerationIncludingGravity: { x, y, z },
      acceleration: fused ? { x: linear[0], y: linear[1], z: linear[2] } : null,
    });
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

  const player = createPlayer(phone, stomps, sloppiness, seed, spins, side);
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
    sidesMissed: run.sides.filter((o) => o.side === side && !o.done).length,
    missed: run.obstacles.filter((o) => !o.done).map((o) => `${o.kind} ${o.want}`),
  };
}

/** Adds what a hand does without meaning to. */
function createHand(phone: PhoneSimulator, sloppiness: number, seed: number, spins: [number, number]) {
  let state = seed * 7919;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const either = () => (random() < 0.5 ? -1 : 1);
  const about = (size: number) => size * (1 + (random() - 0.5) * 0.6 * sloppiness);
  return (q: Gesture, time: number) => {
    phone.crooked = (random() - 0.5) * 0.7 * sloppiness;
    if (q.scoop) phone.twist(-q.scoop * about(spins[q.deep ? 1 : 0]), time + 0.03);
    else if (sloppiness) phone.twist(either() * random() * 26 * sloppiness, time + random() * 0.08);
    if (q.flip) phone.slide(q.flip, about(q.scoop ? 0.35 : 0.24), time + (q.scoop ? 0.2 : 0));
    else if (sloppiness) phone.slide(either(), random() * 0.17 * sloppiness, time + random() * 0.1);
  };
}

function createPlayer(
  phone: PhoneSimulator,
  stomps: boolean,
  sloppiness: number,
  seed: number,
  spins: [number, number],
  side?: 1 | -1,
) {
  const move = createHand(phone, sloppiness, seed, spins);
  let gesture: Gesture | null = null;
  let flickedAt = -9;
  let knockedAt = -9;
  let popped: Obstacle | null = null;
  let steeredAt = -9;

  const press = (q: Gesture) => {
    gesture = q;
    /* for a shuvit the tail is only tapped while the phone spins */
    if (!q.scoop) phone.targetForward = -q.side * 0.38;
  };
  const go = (q: Gesture, time: number) => {
    gesture = q;
    flickedAt = time;
    move(q, time);
  };

  return (time: number) => {
    const g = app.run;
    phone.targetForward = phone.targetLeft = phone.targetTurn = 0;
    if (g.phase === 'bail') popped = null;
    const nearGround = g.speedZ < 0 && g.z - pavement(g.x) < 0.35;
    if (stomps && g.drop && !g.stomp && nearGround && time - knockedAt > 0.5) {
      knockedAt = time;
      phone.knock(time);
    }

    const extra = side && sidesAhead().find((o) => o.side === side);
    const curb = extra && extra.kind === 'curb';
    const o = extra && !(curb && g.phase === 'roll') ? extra : nextObstacle();
    const want = wantedTrick();
    if (extra && g.phase === 'roll' && g.sinceLanding > 0.5 && time - steeredAt > 0.6)
      if (g.targetY * side < (curb ? 0.95 : TO_SIDE) && (curb || extra.x - g.x > speedAt(g.x) * 1.2)) {
        steeredAt = time;
        phone.slide(side, 0.3, time);
      }
    /* back to the middle after a side, the way a player would: by leaning */
    if (!extra && g.phase === 'roll' && o?.kind !== 'table' && Math.abs(g.targetY) > 0.3)
      phone.targetLeft = -Math.sign(g.targetY) * 0.2;
    if (g.training && want) {
      const since = time - flickedAt;
      const q = gestureFor(want, app.stance);
      if (since > 2.3) go(q, time);
      else if (since > 1.5) press(q);
    } else if (o) {
      const away = (o.x - g.x) / speedAt(g.x);
      if (o.kind === 'table' && g.phase === 'roll' && away > 1.15 && time - steeredAt > 0.6) {
        const way = laneFor(o.want, app.stance) - laneAt(g.targetY);
        if (way && g.sinceLanding > 0.4) {
          steeredAt = time;
          phone.slide(Math.sign(way), 0.15, time);
        }
      }
      if (g.phase === 'grind') {
        phone.crooked = 0;
        const [forward, turn] = poseFor(o.want, farSide(o, laneAt(g.y)));
        phone.targetForward = forward * 0.4;
        phone.targetTurn = turn * 35;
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

/** Goes through the whole calibration with a simulated player. */
export function tunePhone(strength: number) {
  let time = 1;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => time * 1000);
  const phone = new PhoneSimulator(false, strength);
  Object.assign(viewport, { landscape: false, rotation: 0 });
  Object.assign(app, { mode: 'tune', demo: true });
  Object.assign(sensor, { time: 0, gravity: [0, 0, 9.81], quickTilt: [0, 0], mutedUntil: 0, alpha: null });
  resetPose();
  startTuning();
  const sizes: Partial<Record<TuningStep, number[]>> = {};
  let movedAt = time;
  for (const end = time + 40; time < end && tuning.step !== 'done'; time += FRAME) {
    const since = time - movedAt;
    phone.targetForward = 0;
    if (tuning.step === 'tilt') phone.targetForward = since < 0.7 ? 0 : since < 1.1 ? -0.38 : since < 1.3 ? 0.4 : 0;
    if (since > 1.8) {
      movedAt = time;
      if (tuning.step === 'slide') phone.slide(tuning.sizes.length % 2 ? 1 : -1, 0.24, time);
      if (tuning.step === 'spin') phone.twist(40, time);
      if (tuning.step === 'stomp') phone.knock(time);
    }
    const { acceleration, alpha } = phone.sample(time);
    onOrientation({ alpha });
    const [x, y, z] = acceleration;
    onMotion({ accelerationIncludingGravity: { x, y, z } });
    sizes[tuning.step] = [...tuning.sizes];
  }
  clock.mockRestore();
  app.mode = 'menu';
  return { finished: tuning.step === 'done', levels: { ...sensitivity }, sizes };
}
