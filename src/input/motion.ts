import { emit, playHaptic } from '../core/events';
import { clamp, DEG, ease, lerp } from '../core/math';
import { dot, dot2, type Vec2, type Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import { flick, pop } from '../game/rider';
import { app } from '../game/state';
import { askedGesture, deepLimit, flipLimit, scoopLimit } from './intent';
import { gain } from './sensitivity';
import {
  boardAxes,
  type FlickWindow,
  GRAVITY,
  now,
  type Press,
  quickForward,
  sensor,
  TWIST,
  tiltFromNeutral,
} from './sensor';
import { SLIDE, type Slide, slideDetector } from './slide';
import { createSmoother } from './smooth';
import { spinOffset } from './spin';
import { feedTuning } from './tuning';

/** Tilts are sines of the angle, times are seconds. */
const LIMITS = {
  /** jolt along gravity that counts as a stomp, m/s² */
  stomp: 3,
  /** below this the board lies flat; leaning into a turn tips the phone a little too, so then it takes more */
  press: 0.25,
  pressLeaning: 0.3,
  /** past level on the other side: the forward flick */
  cross: 0.08,
  /** from the press to there, seconds; slower is a hand levelling out */
  flickTime: 0.28,
  /** without a gyroscope: a slide this strong on the tail is a 360 */
  strongSlide: 0.45,
  flickWindow: 0.27,
};

const STEER = {
  /** how far from the middle of the pavement the board can go */
  edge: 1.05,
  /** a slide moves the board at least this far, or this many times its impulse */
  slideLeast: 0.25,
  slide: 3.6,
  /** the phone leaned to a side like a deck on its trucks, sine of the angle; the same limits as for turning */
  leanFree: 0.05,
  leanFull: 0.26,
  /** turns up to `free` do nothing, from `full` on the board moves sideways at `speed` m/s */
  free: 6 * DEG,
  full: 18 * DEG,
  speed: 3,
};

interface MotionSample {
  /** movement alone, which the phone works out with its gyroscope; missing on phones without one */
  acceleration?: { x: number | null; y: number | null; z: number | null } | null;
  accelerationIncludingGravity: { x: number | null; y: number | null; z: number | null } | null;
}

const smoothForward = createSmoother(1.6, 5);
const smoothLeft = createSmoother(1.6, 5);

const isPicking = () => app.mode === 'menu' || app.mode === 'pause';

export function onMotion(event: MotionSample) {
  const raw = event.accelerationIncludingGravity;
  if (raw?.x == null || raw.z == null) return;
  const time = now();
  const dt = clamp(time - sensor.time, 0.001, 0.05);
  sensor.time = time;
  sensor.ready = true;

  const accel: Vec3 = [raw.x * sensor.sign, (raw.y ?? 0) * sensor.sign, raw.z * sensor.sign];
  const own = event.acceleration;
  /* gravity alone, if the phone knows it: then a push or a jolt does not look like a tilt */
  sensor.fused = own?.x != null && own.y != null && own.z != null;
  const pull: Vec3 = [
    accel[0] - (own?.x ?? 0) * sensor.sign,
    accel[1] - (own?.y ?? 0) * sensor.sign,
    accel[2] - (own?.z ?? 0) * sensor.sign,
  ];
  if (!trackPosition(accel, sensor.fused ? pull : accel, dt)) return;
  if (hearsStomp(accel, time)) {
    app.run.stomp = app.run.airTime || 0.01;
    playHaptic('pop', 0.6);
  }
  /* without gravity, a phone that also leans to the side is not taken for one that slides */
  const moving: Vec2 =
    own?.x != null && own.y != null ? [own.x * sensor.sign, own.y * sensor.sign] : [accel[0], accel[1]];
  if (app.mode === 'tune') feedTuning(accel, moving, dt, time);
  if (app.demo) return;
  readTilt(dt, isQuiet(accel));
  if (app.mode === 'run') readFeet(moving, dt, time);
}

/** Which way is down, and is the phone flat, upright or upside down? Returns false when the axes had to be turned over. */
function trackPosition(accel: Vec3, pull: Vec3, dt: number) {
  const k = ease(dt, sensor.fused ? 0.025 : 0.07);
  for (let i = 0; i < 3; i++) sensor.gravity[i] += (pull[i] - sensor.gravity[i]) * k;
  /* constant g: sideways motion must not distort the front/back tilt */
  const quick = ease(dt, sensor.fused ? 0.02 : 0.04);
  for (let i = 0; i < 2; i++) sensor.quickTilt[i] += (pull[i] / GRAVITY - sensor.quickTilt[i]) * quick;
  const fade = Math.exp(-dt / 1.2);
  for (let i = 0; i < 2; i++) {
    sensor.gravityPeak[i] *= fade;
    if (Math.abs(sensor.gravity[i]) > Math.abs(sensor.gravityPeak[i])) sensor.gravityPeak[i] = sensor.gravity[i];
  }

  const G = sensor.gravity;
  const cos = G[2] / (Math.hypot(...G) || 1);
  const quiet = isQuiet(accel);

  /* the sign of the axes was guessed from the browser; fix it if the guess was wrong */
  sensor.flippedFor = cos < -0.93 && quiet ? sensor.flippedFor + dt : 0;
  if (sensor.flippedFor > 0.7) {
    sensor.sign *= -1;
    sensor.gravity = [-G[0], -G[1], -G[2]];
    sensor.quickTilt = [-sensor.quickTilt[0], -sensor.quickTilt[1]];
    sensor.flippedFor = 0;
    if (viewport.rotation != null && app.mode === 'menu') viewport.rotation = (viewport.rotation + 180) % 360;
    emit('orientation');
    return false;
  }
  sensor.flatFor = cos > 0.92 && quiet ? sensor.flatFor + dt : Math.max(0, sensor.flatFor - dt * 3);
  sensor.uprightFor = cos < 0.42 ? sensor.uprightFor + dt : 0;

  /* portrait/landscape is only picked in the menu and on pause, with the phone held still; it is locked while riding */
  const still = isPicking() && quiet && Math.hypot(G[0], G[1]) > 6 && Math.abs(Math.hypot(...accel) - GRAVITY) < 1.5;
  sensor.stillFor = still ? sensor.stillFor + dt : 0;
  if (sensor.stillFor > 0.45) {
    const rotation = (Math.round(Math.atan2(G[0], G[1]) / (Math.PI / 2)) * 90 + 360) % 360;
    if (rotation !== viewport.rotation) {
      viewport.rotation = rotation;
      emit('orientation');
    }
  }
  return true;
}

const isQuiet = (accel: Vec3) => {
  const G = sensor.gravity;
  return Math.hypot(accel[0] - G[0], accel[1] - G[1], accel[2] - G[2]) < 1.1;
};

/** Stomp: a quick up-down of the phone, or a knock on it, seen as a jolt along gravity. Only listened for while dropping off stairs. */
function hearsStomp(accel: Vec3, time: number) {
  const g = app.run;
  if (app.mode !== 'run' || app.demo || g.phase !== 'air' || !g.drop || g.stomp) return false;
  if (time <= sensor.mutedUntil || !(g.speedZ < 0 || g.stompWait)) return false;
  const m = Math.hypot(...sensor.gravity) || 1;
  return Math.abs(dot(accel, sensor.gravity) / m - m) > LIMITS.stomp / gain('stomp');
}

function readTilt(dt: number, quiet: boolean) {
  const axes = boardAxes();
  const tilt = tiltFromNeutral();
  sensor.forward = smoothForward.feed(-dot2(tilt, axes.forward), dt);
  sensor.left = smoothLeft.feed(-dot2(tilt, axes.left), dt);
  if (app.mode !== 'run' || app.run.phase !== 'roll' || !quiet) return;
  /* the centre re-tunes itself, so that hands which sink or rise during a ride do not end up on the tail or the nose */
  const recentre = (axis: Vec2, seconds: number) => {
    const off = (dot2(tilt, axis) * dt) / seconds;
    sensor.neutral[0] += axis[0] * off;
    sensor.neutral[1] += axis[1] * off;
  };
  if (Math.abs(sensor.forward) < 0.2 / gain('tilt')) recentre(axes.forward, 2);
  /* sideways only when nearly level: a longer lean is a turn */
  if (Math.abs(sensor.left) < 0.06) recentre(axes.left, 4);
}

/**
 * Two feet. The back foot presses the tail by tilting, and spinning the phone flat is the scoop.
 * The front foot flicks forward, with or without a sideways slide.
 */
function readFeet(moving: Vec2, dt: number, time: number) {
  const g = app.run;
  const axes = boardAxes();
  const sideways = dot2(moving, axes.left);
  const steady = sensor.gyro ? spinOffset.remove(sideways, dt) : sideways;
  const slide = rejectSpin(slideDetector.feed(steady * gain('slide'), dt, time));
  const sincePop = time - sensor.lastPop;
  const forward = (quickForward() - (sensor.gyro && !sensor.fused ? spinOffset.centripetal : 0)) * gain('tilt');

  if (sensor.gyro) {
    if (!sensor.press && !sensor.window && (sensor.spinPeak < 0.7 || sincePop < 0.9))
      sensor.yawBase += (sensor.yaw - sensor.yawBase) * ease(dt, 0.12);
    sensor.twist = clamp(sensor.yaw - sensor.yawBase, -2.4, 2.4);
  }
  const lean = sensor.gyro
    ? 0
    : sensor.press
      ? sensor.press.scoop * 0.36
      : sensor.window
        ? sensor.window.scoop * 0.12
        : 0;
  sensor.slide = lerp(sensor.slide, clamp(lean + slideDetector.velocity * 0.95, -0.6, 0.6), ease(dt, 0.05));

  steer(dt, time);
  if (sensor.window) return waitForFlick(sensor.window, slide, time);

  if (slide && !sensor.press && (g.phase === 'roll' || onCurb())) {
    steerTo(g.targetY + slide.dir * Math.max(STEER.slideLeast, slide.impulse * STEER.slide));
    playHaptic('notch');
  }
  const canPop = (g.phase === 'roll' && g.sinceLanding > 0.12) || g.phase === 'grind';
  if (!canPop || sincePop < 0.5) {
    sensor.press = null;
    return;
  }
  readPress(forward, slide, dt, time);
}

/** Leaning away takes the board off a curb; turning lays it across. */
const onCurb = () => app.run.phase === 'grind' && app.run.grindOn?.kind === 'curb';

const steerTo = (y: number) => {
  app.run.targetY = clamp(y, -STEER.edge, STEER.edge);
};

/** -1 to 1. Gentle at first, so that a trembling hand hardly shows. */
const strengthOf = (v: number, free: number, full: number) =>
  Math.sign(v) * clamp((Math.abs(v) - free) / (full - free), 0, 1) ** 1.3;

/**
 * Leaning the phone to a side turns the board, as on trucks. Turning the phone flat, like a handlebar, does the same.
 * A press or a jump only holds the steering for a moment. In a grind turning lays the board across instead.
 */
function steer(dt: number, time: number) {
  const { phase, targetY, sinceLanding } = app.run;
  const isPressing = !!sensor.press && (sensor.press.held < 0.5 || sensor.spinPeak > 2.5);
  const isFree = !isPressing && !sensor.window;
  /* in a grind a lean picks the grind; after it and after a landing there is a moment to level out */
  const leans = isFree && ((phase === 'roll' && sinceLanding > 0.25) || (sensor.gyro && onCurb()));
  const lean = leans ? strengthOf(sensor.left * gain('tilt'), STEER.leanFree, STEER.leanFull) : 0;
  const turn = sensor.gyro ? turnedBy(dt, time, isFree && phase === 'roll') : 0;
  const strength = clamp(lean + strengthOf(turn, STEER.free, STEER.full), -1, 1);
  sensor.steer += (strength - sensor.steer) * ease(dt, 0.04);
  if (strength) steerTo(targetY + strength * STEER.speed * dt);
}

/** How far the phone is turned from straight ahead, radians. */
function turnedBy(dt: number, time: number, isFree: boolean) {
  const { phase } = app.run;
  const grinds = phase === 'grind';
  /* after a shuvit or a slide the phone comes back from wherever it was, and that is the new straight ahead */
  const isSpinning =
    (time - sensor.spunAt < 0.9 && !sensor.window) || (!grinds && time - sensor.turnedAt < 0.9) || phase === 'bail';
  const turn = sensor.yaw - sensor.headingBase;
  sensor.turn = turn;
  if (grinds && Math.abs(turn) > STEER.free) sensor.turnedAt = time;
  /* nothing tells which way is straight ahead, so it follows the hand: a phone left a bit askew must not steer for long */
  if (isSpinning) sensor.headingBase += turn * ease(dt, 0.12);
  else if (isFree) sensor.headingBase += turn * ease(dt, 2.5);
  return isFree && !isSpinning ? turn : 0;
}

/** Spinning the phone looks like a small slide, so near a spin a slide has to be stronger to count. */
function rejectSpin(slide: Slide | null) {
  if (!slide || !sensor.gyro) return slide;
  /* close calls during a spin go to the trick being asked for */
  const asked = askedGesture();
  const strictness = asked?.flip === slide.dir ? (asked.scoop ? 0.7 : 0.35) : asked?.scoop && !asked.flip ? 1.5 : 1;
  const perSpin = spinOffset.evidence > 1.5 ? 0.045 : 0.07;
  const leak = (sensor.spinPeak / gain('spin')) * gain('slide') * perSpin * strictness;
  return slide.impulse < SLIDE.push + leak ? null : slide;
}

function trackTwist(foot: Press | FlickWindow) {
  const twist = sensor.yaw - clamp(sensor.yaw, ...foot.still);
  if (Math.abs(twist) > Math.abs(foot.twist)) foot.twist = twist;
  if (Math.abs(foot.twist) > TWIST.scoop) sensor.spunAt = now();
  foot.peakSpin = Math.max(foot.peakSpin || 0, Math.abs(sensor.spinRate));
}

/** The board is in the air: collect the slide and the spin, then make the trick. */
function waitForFlick(w: FlickWindow, slide: Slide | null, time: number) {
  if (slide && !w.flip && slide.impulse >= flipLimit(w.asked, slide.dir)) {
    w.flip = slide.dir;
    w.impulse = slide.impulse;
  }
  if (!sensor.gyro) {
    if (w.flip || time > w.end) {
      sensor.window = null;
      flick(w.flip, null, w);
    }
    return;
  }
  trackTwist(w);
  const twist = Math.abs(w.twist);
  const deep = deepLimit(w.asked);
  if (sensor.spinPeak > 1.2 && twist > deep * 0.7 && twist < deep && !w.extended) {
    w.extended = true;
    w.end += 0.08;
  }
  if (time > w.end || (w.flip && (time > w.end - 0.12 || twist > deep + 0.12))) {
    sensor.window = null;
    const scoop = twist > scoopLimit(w.asked, w.twist) ? -Math.sign(w.twist) : 0;
    /* an ollie with a crooked hand: straight ahead stays where it was */
    if (!scoop) sensor.spunAt = -9;
    flick(w.flip, { scoop, deep: twist > deep }, w);
  }
}

/** The back foot: a press, then either a forward flick or a tap with a spin pops the board. */
function readPress(forward: number, slide: Slide | null, dt: number, time: number) {
  const press = sensor.press;
  const least = LIMITS.press + LIMITS.pressLeaning * Math.abs(sensor.left);
  const side = forward < -least ? 1 : forward > least + 0.05 ? -1 : 0;

  /* in a grind a turn angles the board and is no scoop */
  if (press && sensor.gyro && app.run.phase !== 'grind') trackTwist(press);
  if (press && slide) {
    if (!sensor.gyro && side === press.side) {
      /* no gyroscope: a slide with the tail down stands in for the scoop */
      press.scoop = clamp(press.scoop + slide.dir, -1, 1);
      press.strong = press.scoop !== 0 && slide.impulse > LIMITS.strongSlide;
      press.peakSpin = slide.impulse * 13;
      playHaptic('flick');
    } else if (side !== press.side && slide.impulse >= flipLimit(askedGesture(), slide.dir)) {
      press.flip = slide.dir;
      press.impulse = slide.impulse;
    }
  }

  if (press) {
    const sinceSeen = time - press.lastSeen;
    if (
      press.held >= (press.side > 0 ? 0.12 : 0.2) &&
      sinceSeen < LIMITS.flickTime &&
      forward * press.side > LIMITS.cross
    ) {
      const w = openWindow(press, time, LIMITS.flickWindow, clamp(1.3 - sinceSeen / 0.1, 0, 1));
      w.scoop = press.scoop;
      w.flip = sensor.gyro ? press.flip : 0;
      w.impulse = press.impulse;
      const speed = clamp(1.1 - sinceSeen / 0.3, 0, 1);
      pop(press.side, press.scoop, press.strong, speed * 0.65 + clamp(Math.abs(press.depth) / 0.65, 0, 1) * 0.35);
      if (press.flip && !sensor.gyro) {
        sensor.window = null;
        flick(press.flip, null, w);
      }
      return;
    }
    /* shuvit: tap the tail down while spinning the phone; the scoop itself pops, no forward flick needed. In a grind that is a pose. */
    if (
      sensor.gyro &&
      app.run.phase !== 'grind' &&
      side === press.side &&
      press.held >= 0.04 &&
      Math.abs(press.twist) > scoopLimit(askedGesture(), press.twist) &&
      sensor.spinPeak > 1
    ) {
      openWindow(press, time, LIMITS.flickWindow + 0.04, clamp((press.peakSpin ?? 0) / 2.5, 0, 1));
      pop(press.side, -Math.sign(press.twist), false, clamp(sensor.spinPeak / 4.5, 0.35, 1));
      return;
    }
  }

  if (side) {
    let p = press;
    if (p?.side !== side) {
      p = sensor.press = {
        side,
        held: 0,
        depth: forward,
        lastSeen: time,
        scoop: 0,
        flip: 0,
        strong: false,
        still: [sensor.yawBase, sensor.yawBase],
        twist: 0,
      };
      playHaptic('notch');
    }
    p.held += dt;
    p.lastSeen = time;
    p.depth += (forward - p.depth) * ease(dt, 0.08);
  } else if (press && time - press.lastSeen > 0.4) sensor.press = null;
}

function openWindow(press: Press, time: number, length: number, quickness: number) {
  sensor.press = null;
  sensor.lastPop = time;
  const grinds = app.run.phase === 'grind';
  const { yaw, headingBase } = sensor;
  const w: FlickWindow = {
    end: time + length,
    extended: false,
    scoop: 0,
    flip: 0,
    /* out of a slide the phone comes back to straight: that is no shuvit yet */
    still: grinds ? [Math.min(yaw, headingBase), Math.max(yaw, headingBase)] : press.still,
    twist: grinds ? 0 : press.twist,
    peakSpin: grinds ? 0 : press.peakSpin,
    quickness,
    asked: askedGesture(),
  };
  sensor.window = w;
  return w;
}
