import { clamp, DEG } from '../core/math';
import type { Vec2, Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import type { Gesture, Side } from '../game/tricks';

export const GRAVITY = 9.81;

/** Flat rotation of the phone that counts as a shuvit, and as a 360. */
export const TWIST = { scoop: 20 * DEG, deep: 50 * DEG };

/** The back foot pressing the tail (or the nose). */
export interface Press {
  side: Side;
  held: number;
  depth: number;
  lastSeen: number;
  scoop: number;
  flip: number;
  strong: boolean;
  /** strength of the sideways slide, m/s; unset until one was made */
  impulse?: number;
  /** turned within these angles the phone has not spun yet */
  still: Vec2;
  /** furthest flat rotation since the press began */
  twist: number;
  peakSpin?: number;
}

/** After the pop: the short time in which the front foot can still flick. */
export interface FlickWindow {
  /** what the course wanted when the board was popped */
  asked: Gesture | null;
  end: number;
  extended: boolean;
  scoop: number;
  flip: number;
  impulse?: number;
  still: Vec2;
  twist: number;
  peakSpin?: number;
  /** 0-1, speed of the forward flick */
  quickness: number;
}

/** Everything known about the phone. The demo rider writes `forward`, `left`, `slide` and `twist` instead of the player. */
export const sensor = {
  /** motion events are arriving */
  ready: false,
  /** iOS reports the axes with the opposite sign */
  sign: 1,
  time: 0,

  /** the phone tells gravity and movement apart by itself */
  fused: false,
  gravity: [0, 0, GRAVITY] as Vec3,
  /** strongest recent gravity on the two flat axes; tells which way the page was turned */
  gravityPeak: [0, 0] as Vec2,
  /** faster, rougher tilt used for the flick */
  quickTilt: [0, 0] as Vec2,
  /** the tilt that counts as level */
  neutral: [0, 0] as Vec2,

  /** how long the phone has been lying flat, standing up, upside down, held still */
  flatFor: 0,
  uprightFor: 0,
  flippedFor: 0,
  stillFor: 0,

  /** tilt of the board, sine of the angle */
  forward: 0,
  left: 0,
  /** sideways slide shown on the board */
  slide: 0,

  /** is there a rotation sensor? null = not known yet */
  gyro: null as boolean | null,
  alpha: null as number | null,
  yaw: 0,
  yawTime: 0,
  yawBase: 0,
  /** flat rotation since the press, radians */
  twist: 0,
  /** which way is straight ahead when steering by turning the phone */
  headingBase: 0,
  /** turned flat from straight ahead, radians; lays the board across in a grind */
  turn: 0,
  /** when the phone was last held turned in a grind */
  turnedAt: -9,
  /** steering now: 1 = hard left, -1 = hard right */
  steer: 0,
  /** when the phone was last spun for a shuvit */
  spunAt: -9,
  spinPeak: 0,
  spinRate: 0,

  press: null as Press | null,
  window: null as FlickWindow | null,
  lastPop: -9,
  /** our own vibration shakes the sensor: jolts before this time are ignored */
  mutedUntil: 0,
};

export const now = () => performance.now() / 1000;

/** Unit vectors "forward" and "left" of the board in the phone's axes, for the way it is held. */
export function boardAxes(): { forward: Vec2; left: Vec2 } {
  const a = (viewport.rotation || 0) * DEG;
  const right: Vec2 = [Math.cos(a), -Math.sin(a)];
  const up: Vec2 = [Math.sin(a), Math.cos(a)];
  return viewport.landscape ? { forward: right, left: up } : { forward: up, left: [-right[0], -right[1]] };
}

/** Take the current position of the phone as level. */
export function calibrate() {
  const m = Math.hypot(...sensor.gravity) || 1;
  sensor.neutral = [sensor.gravity[0] / m, sensor.gravity[1] / m];
}

/** Tilt forward from level, quick enough for a flick. */
export function quickForward() {
  const { forward } = boardAxes();
  const [x, y] = sensor.quickTilt;
  return -((x - sensor.neutral[0]) * forward[0] + (y - sensor.neutral[1]) * forward[1]);
}

export function releaseFeet() {
  sensor.headingBase = sensor.yaw;
  sensor.steer = sensor.turn = 0;
  sensor.turnedAt = -9;
  sensor.spunAt = -9;
  sensor.press = null;
  sensor.window = null;
}

/** Level board, nothing pressed. */
export function resetPose() {
  releaseFeet();
  sensor.forward = sensor.left = sensor.slide = sensor.twist = 0;
}

/** Tilt from neutral on the phone's own axes. */
export const tiltFromNeutral = (): Vec2 => [
  clamp(sensor.gravity[0] / GRAVITY, -1, 1) - sensor.neutral[0],
  clamp(sensor.gravity[1] / GRAVITY, -1, 1) - sensor.neutral[1],
];
