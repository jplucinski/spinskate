import { playHaptic } from '../core/events';
import { clamp, DEG, ease } from '../core/math';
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

/** How a phone is held: tilts are sines, slide and height in halves of a phone, yaw in radians. */
export interface PhonePose {
  forward: number;
  left: number;
  slide: number;
  yaw: number;
  height: number;
}

const slides = createSlideDetector();
/** up and down, m/s², smoothed */
let bounce = 0;
/** follows the phone slowly, so that it is drawn straight again after a turn */
let yawShown = 0;
let resting = 0;
/** the movement going on: its size so far and how long it has lasted */
let peak = 0;
let lasted = 0;
let yawBase = 0;

/** The player's phone right now, for the picture. */
export function livePose(): PhonePose {
  const { left } = boardAxes();
  const [x, y] = sensor.quickTilt;
  return {
    forward: quickForward(),
    left: -((x - sensor.neutral[0]) * left[0] + (y - sensor.neutral[1]) * left[1]),
    slide: clamp((slides.velocity / MOST_SENSITIVE) * 3, -0.8, 0.8),
    yaw: sensor.yaw - yawShown,
    height: clamp(bounce * 0.06, -0.4, 0.4),
  };
}

export function startTuning() {
  yawShown = sensor.yaw;
  bounce = 0;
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
  const m = Math.hypot(...sensor.gravity) || 1;
  bounce += (dot(accel, sensor.gravity) / m - m - bounce) * ease(dt, 0.03);
  yawShown += (sensor.yaw - yawShown) * ease(dt, Math.abs(sensor.spinRate) > 0.5 ? 6 : 0.7);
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
