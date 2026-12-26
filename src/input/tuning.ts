import { playHaptic } from '../core/events';
import { DEG } from '../core/math';
import { dot, dot2, type Vec2, type Vec3 } from '../core/vector';
import { GAINS, levelFor, type Sense, sensitivity } from './sensitivity';
import { boardAxes, calibrate, quickForward, sensor } from './sensor';
import { createSlideDetector } from './slide';

/** A movement of this size is right for the middle level. Tilt: sine; slide: m/s; spin: degrees; stomp: m/s². */
const TYPICAL: Record<Sense, number> = { tilt: 0.4, slide: 0.24, spin: 40, stomp: 5 };

export const REPEATS = 3;
const REST = 0.35;
const MOST_SENSITIVE = GAINS[GAINS.length - 1];

export type TuningStep = 'flat' | Sense | 'done';

/** Calibration: the player makes each movement a few times, and the levels are set to fit. */
export const tuning = {
  step: 'done' as TuningStep,
  sizes: [] as number[],
  /** seconds since something was last felt */
  quietFor: 0,
};

const slides = createSlideDetector();
let resting = 0;
/** the movement going on: its size so far and how long it has lasted */
let peak = 0;
let lasted = 0;
let yawBase = 0;

export function startTuning() {
  sensor.flatFor = 0;
  enter('flat');
}

export function stopTuning() {
  enter('done');
}

function enter(step: TuningStep) {
  tuning.step = step;
  tuning.sizes = [];
  tuning.quietFor = 0;
  resting = REST;
  peak = lasted = 0;
  yawBase = sensor.yaw;
}

function next(): TuningStep {
  switch (tuning.step) {
    case 'flat':
      return 'tilt';
    case 'tilt':
      return 'slide';
    case 'slide':
      /* a phone without a gyroscope cannot feel a spin */
      return sensor.gyro ? 'spin' : 'stomp';
    case 'spin':
      return 'stomp';
    default:
      return 'done';
  }
}

/** One sample of the sensor while calibrating. */
export function feedTuning(accel: Vec3, moving: Vec2, dt: number, time: number) {
  const { step } = tuning;
  if (step === 'done') return;
  if (step === 'flat') {
    if (sensor.flatFor < 1) return;
    calibrate();
    slides.reset(dot2(moving, boardAxes().left));
    enter(next());
    return;
  }
  tuning.quietFor += dt;
  /* always fed, so that it knows the current tilt when its turn comes */
  const slide = slides.feed(dot2(moving, boardAxes().left) * MOST_SENSITIVE, dt, time);
  if (resting > 0) {
    resting -= dt;
    yawBase = sensor.yaw;
    return;
  }
  const size = step === 'slide' ? (slide?.impulse ?? 0) / MOST_SENSITIVE : measure[step](accel, dt);
  if (size > 0) record(step, size);
}

/** Each returns the size of a movement when it is complete, 0 until then. */
const measure: Record<Exclude<Sense, 'slide'>, (accel: Vec3, dt: number) => number> = {
  tilt(_, dt) {
    const depth = -quickForward();
    if (depth > 0.12) {
      peak = Math.max(peak, depth);
      lasted += dt;
      return 0;
    }
    return depth < 0.03 && lasted > 0 ? complete(0.08) : 0;
  },
  spin(_, dt) {
    const turned = Math.abs(sensor.yaw - yawBase) / DEG;
    if (Math.abs(sensor.spinRate) > 0.5) {
      peak = Math.max(peak, turned);
      lasted += dt;
      return 0;
    }
    const size = turned > 10 && lasted > 0 ? complete(0) : 0;
    yawBase = sensor.yaw;
    peak = lasted = 0;
    return size;
  },
  stomp(accel, dt) {
    const m = Math.hypot(...sensor.gravity) || 1;
    const jolt = Math.abs(dot(accel, sensor.gravity) / m - m);
    if (jolt > 1.6) peak = Math.max(peak, jolt);
    if (peak > 0) lasted += dt;
    return lasted > 0.2 ? complete(0) : 0;
  },
};

function complete(shortest: number) {
  const size = lasted > shortest ? peak : 0;
  peak = lasted = 0;
  return size;
}

function record(sense: Sense, size: number) {
  tuning.sizes.push(size);
  tuning.quietFor = 0;
  resting = REST;
  playHaptic('notch');
  if (tuning.sizes.length < REPEATS) return;
  /* the middle one, so a single odd movement does not matter */
  const middle = tuning.sizes.toSorted((a, b) => a - b)[Math.floor(REPEATS / 2)];
  sensitivity[sense] = levelFor(TYPICAL[sense] / middle);
  playHaptic('clean');
  enter(next());
}
