import { clamp, ease, lerp, TAU } from '../core/math';
import type { Vec3 } from '../core/vector';
import { farSide, isSmallGap, type Obstacle } from '../game/course';
import { turned } from '../game/rider';
import { STEP_LENGTH } from '../game/spots';
import { app, speedAt } from '../game/state';
import { grindFor } from '../game/tricks';
import { gain } from '../input/sensitivity';
import { sensor, TWIST } from '../input/sensor';
import { slideTurn } from '../input/slide-turn';
import { AXLE, FLAT_HALF, kick, PLY, RIDE_HEIGHT, SIZE, TRUCK_X } from './skateboard-size';

export interface BoardPose {
  /** a point on the board (forward, left, up from the middle of the deck) in the world */
  place: (x: number, y: number, h: number) => Vec3;
  /** the same for a point on the front (1) or back (-1) truck: the wheels stay flat while the deck leans, and turn with the lean */
  placeTruck: (end: number, x: number, y: number, h: number) => Vec3;
  z: number;
  lift: number;
  /** how far the rider's weight presses the board down, 1 = hardest landing; springs back past 0 */
  squash: number;
  /** 0-1, how much of the weight is on the deck instead of the trucks: sideways across a rail or ledge */
  sliding: number;
}

/** The weight of a landing: full at once, then a quick damped spring, over in a quarter of a second. */
export function landingSquash() {
  const { impact, phase } = app.run;
  if (phase !== 'roll' && phase !== 'grind') return 0;
  return impact.power * Math.exp(-impact.time * 12) * Math.cos(impact.time * 20);
}

/** The middle of the nose or the tail. */
const END = FLAT_HALF + 0.12;

/** The point of the board (forward, up from the middle of the deck) that lies on the edge in this grind. */
function contactIn(grind: string, on: Obstacle): [x: number, h: number] {
  if (grind === 'Noseslide') return [END, kick(END) - PLY];
  if (grind === 'Tailslide') return [-END, kick(END) - PLY];
  if (grind.includes('slide')) return [0, -PLY];
  /* the axle sits on a rail; on an edge the inner wheels stand on top */
  const h = on.kind === 'rail' ? AXLE - 0.02 : -RIDE_HEIGHT;
  if (grind === 'Nosegrind' || grind === 'Crooked' || grind === 'Overcrook') return [TRUCK_X, h];
  return [grind && grind !== '50-50' ? -TRUCK_X : 0, h];
}

/** How the board lies in one named grind. */
function shapeOf(forward: number, way: number, on: Obstacle) {
  const [grind] = grindFor(`${forward},${way}`, farSide(on, app.run.lane), on.kind === 'rail');
  const [x, h] = contactIn(grind, on);
  const sliding = grind.includes('slide') ? 1 : 0;
  /* the nose turns the way the phone is turned */
  const turn = way * (sliding ? 1.5 : 0.42);
  return [x, h, turn, sliding];
}

/** The named grinds are only points on a map: any tilt and turn in between puts the board in between. */
function grindShape(on: Obstacle) {
  const across = slideTurn();
  const forward = clamp((sensor.forward * gain('tilt')) / 0.3, -1, 1);
  const [f, l] = [Math.sign(forward), Math.sign(across)];
  const [a, b] = [Math.abs(forward), Math.abs(across)];
  const corners: [number, number[]][] = [
    [(1 - a) * (1 - b), shapeOf(0, 0, on)],
    [a * (1 - b), shapeOf(f, 0, on)],
    [(1 - a) * b, shapeOf(0, l, on)],
    [a * b, shapeOf(f, l, on)],
  ];
  return [0, 1, 2, 3].map((i) => corners.reduce((sum, [weight, shape]) => sum + weight * shape[i], 0));
}

/** Joints between the paving slabs and holes small enough to roll over, felt first by the front wheels and then by the back ones. */
function joint(x: number) {
  const d = Math.abs(x / 2.5 - Math.round(x / 2.5)) * 2.5;
  const crack = app.run.obstacles.find((o) => isSmallGap(o) && x > o.x && x < o.end);
  if (crack) return -0.08 * Math.min(1, Math.min(x - crack.x, crack.end - x) / 0.2);
  return 0.016 * Math.max(0, 1 - (d / 0.16) ** 2);
}

/** Rolling, a tail pressed lightly does not lift the nose yet: the weight has to pass the axle first. */
const lifted = (tilt: number) => Math.sign(tilt) * Math.max(0, Math.abs(tilt) - 0.15) * 1.7;

/** To the nearest whole `turn`. */
const wrap = (angle: number, turn: number) => angle - Math.round(angle / turn) * turn;

/**
 * Between two phases (pop, flick, landing, grind) the pose would jump.
 * The jump is kept as an offset and springs back to nothing, a little past it on landings: that is the weight settling on two trucks.
 */
function settle(phase: string, target: number[], dt: number) {
  const s = app.run.settle;
  const inAir = phase === 'pop' || phase === 'wait' || phase === 'trick' || phase === 'bail';
  if (phase !== s.phase) {
    const jump = s.shown.map((v, i) => v - target[i]);
    /* back on something, a board turned by half looks the same; in the air the turn has to go on from where it was */
    s.off =
      phase === 'bail' || s.phase === 'bail' || !s.phase
        ? target.map(() => 0)
        : [jump[0], jump[1], jump[2], jump[3], wrap(jump[4], TAU), inAir ? jump[5] : wrap(jump[5], Math.PI)];
    s.speed = target.map(() => 0);
    s.phase = phase;
  }
  const [stiff, damping] = inAir ? [42, 1] : [30, 0.62];
  /* in small steps, a stiff spring blows up in big ones */
  for (let left = dt; left > 1e-6; left -= 0.005) {
    const h = Math.min(left, 0.005);
    for (let i = 0; i < target.length; i++) {
      const bounce = i === 3 ? 1 : damping;
      s.speed[i] += (-stiff * stiff * s.off[i] - 2 * bounce * stiff * s.speed[i]) * h;
      s.off[i] += s.speed[i] * h;
    }
  }
  s.shown = target.map((v, i) => v + s.off[i]);
  return s.shown;
}

/** Angles of the board in radians. x = the way it rides, y = to the left, z = up. */
interface Turns {
  /** around y: the front end up */
  pitch: number;
  /** around x: the left side up */
  roll: number;
  /** around z: where it points on the ground or in a grind; pitch and roll turn with it */
  yaw: number;
  /** around its own length, in a trick */
  flip: number;
  /** around z, in a trick; pitch and roll stay with the ride, or half a shuvit would turn nose up into a lean */
  spin: number;
}

/** Turns a point of the board: first the trick, then the tilt, then the direction. */
function rotation({ pitch, roll, yaw, flip, spin }: Turns) {
  const [cf, sf, cs, ss, cr, sr, cp, sp, cy, sy] = [flip, spin, roll, pitch, yaw].flatMap((a) => [
    Math.cos(a),
    Math.sin(a),
  ]);
  return (x: number, y: number, h: number): Vec3 => {
    const [y1, h1] = [y * cf - h * sf, y * sf + h * cf];
    const [x2, y2] = [x * cs - y1 * ss, x * ss + y1 * cs];
    const [y3, h3] = [y2 * cr - h1 * sr, y2 * sr + h1 * cr];
    const [x4, h4] = [x2 * cp - h3 * sp, x2 * sp + h3 * cp];
    return [(x4 * cy - y3 * sy) * SIZE, (x4 * sy + y3 * cy) * SIZE, h4 * SIZE];
  };
}

/** The deck leans around this height, between the baseplates and the axles. */
const LEAN_AXIS = AXLE * 0.6;

/** Where the board is now. Also remembers the angles in the trick, which the flick starts from. */
export function boardPose(): BoardPose {
  const g = app.run;
  const t = g.trick;
  const dt = clamp(app.time - g.settle.time, 0, 0.05);
  g.settle.time = app.time;
  const pitchTilt = Math.asin(clamp(sensor.forward, -0.7, 0.7));
  const rollTilt = Math.asin(clamp(sensor.left, -0.7, 0.7));
  const on = g.phase === 'grind' && !(g.grindOn?.kind === 'table' && !g.lane) ? g.grindOn : null;
  const popping = g.phase === 'air' && g.hitStop > 0;
  const onWheels = g.phase === 'roll' || popping || (g.phase === 'grind' && !on);
  let roll = 0;
  let yaw = 0;
  let pitch = 0;
  let flip = 0;
  let spin = 0;
  let lean = 0;
  let turn = 0;
  let sliding = 0;
  let bump = 0;
  const c = g.contact;

  if (g.phase === 'air') {
    /* first the board follows the phone 1:1, then the flick completes the rotation, and at the end you hold it again */
    let hold = 1;
    if (t?.waiting) {
      flip = -sensor.slide * 1.8;
      spin = sensor.gyro
        ? sensor.twist + Math.sign(sensor.twist) * Math.max(0, Math.abs(sensor.twist) - TWIST.scoop) * 1.1
        : -t.scoop * Math.min(t.time / 0.19, 1) * 0.5;
      hold = 0.5;
    } else if (t) {
      const steady = turned(t, 0.24);
      flip = lerp(t.rollFrom, -t.flip * TAU, t.flip ? turned(t, t.flipTime) : steady);
      spin = lerp(t.yawFrom, -t.scoop * Math.PI * (t.deep ? 2 : 1), t.scoop ? turned(t, t.spinTime) : steady);
      hold = clamp((clamp(t.time / t.duration, 0, 1) - 0.75) * 4, 0, 1);
    }
    if (t) {
      t.roll = flip;
      t.yaw = spin;
    }
    const side = t?.side ?? 1;
    const flying = clamp(g.speedZ * 0.08, -0.32, 0.42) * side * (1 - hold * 0.35) - pitchTilt * hold * 0.8;
    /* the harder the pop, the steeper */
    pitch = popping ? (0.32 + 0.25 * g.punch) * side : flying;
    roll = -rollTilt * hold * 0.8;
  } else if (on) {
    const [x, h, across, slide] = grindShape(on);
    pitch = -pitchTilt;
    roll = -rollTilt * 0.5 * slide;
    lean = -rollTilt * 0.7 * (1 - slide);
    turn = across;
    sliding = slide;
    const k = c.share < 0.5 ? 1 : ease(dt, 0.05);
    c.x = lerp(c.x, x, k);
    c.h = lerp(c.h, h, k);
  } else if (g.phase !== 'bail') {
    pitch = -lifted(pitchTilt);
    lean = clamp(-rollTilt * 0.5 - g.accelY * 0.008 - sensor.steer * 0.12, -0.34, 0.34);
    if (g.steps) {
      /* down the edges of the steps, the tail slapping every one of them */
      pitch = -Math.atan2(g.steps.height, g.steps.length) * 0.85;
      bump = 0.05 * Math.abs(Math.sin(((g.x - g.steps.x) / STEP_LENGTH) * Math.PI));
    } else if (g.phase === 'roll') {
      turn = Math.atan2(g.speedY, speedAt(g.x)) + sensor.steer * 0.15;
      const [front, back] = [joint(g.x + TRUCK_X * SIZE), joint(g.x - TRUCK_X * SIZE)];
      pitch += (front - back) / (2 * TRUCK_X * SIZE);
      bump = (front + back) / 2;
    }
  }
  g.slideYaw = lerp(g.slideYaw, turn, ease(dt, 0.06));
  g.lean = lerp(g.lean, lean, ease(dt, 0.05));
  yaw += g.slideYaw;
  /* on four wheels the board cannot spin on the spot, on two it can */
  const onTwo = clamp(Math.abs(pitch) / 0.2, 0, 1);
  if (g.phase === 'roll' && sensor.gyro) yaw += sensor.twist * lerp(0.2, 1, onTwo);

  let z = g.z;
  if (g.phase === 'bail') {
    const u = Math.min(g.bailTime / 0.7, 1);
    flip = lerp(g.bailRoll, g.bailRoll < 0 ? -3 * Math.PI : 3 * Math.PI, 1 - (1 - u) * (1 - u));
    spin = g.bailYaw + u * 1.4;
    z += Math.max(0, Math.sin(u * Math.PI)) * 0.6;
  }

  /* the point the board stands on: the edge in a grind, the lowest axle on the ground */
  const end = g.steps ? 0 : -Math.sign(pitch) * TRUCK_X;
  if (onWheels) {
    c.x = end * onTwo;
    c.h = -RIDE_HEIGHT;
  }
  c.share = on || onWheels ? (onWheels ? 1 : lerp(c.share, 1, ease(dt, 0.05))) : lerp(c.share, 0, ease(dt, 0.05));
  const standing = rotation({ pitch, roll, yaw, flip, spin })(onWheels ? end : c.x, 0, c.h);
  const free = g.phase === 'bail' ? 0.12 : RIDE_HEIGHT * SIZE;
  const height = z + bump + (on || onWheels ? -standing[2] : free);

  const shown = settle(
    popping ? 'pop' : g.phase === 'air' ? (t?.waiting ? 'wait' : 'trick') : g.steps ? 'steps' : g.phase,
    [pitch, roll, yaw, height, flip, spin],
    dt,
  );
  const rotate = rotation({ pitch: shown[0], roll: shown[1], yaw: shown[2], flip: shown[4], spin: shown[5] });
  const touching = rotate(c.x, 0, c.h);
  const ahead = (c.x * SIZE - touching[0]) * c.share;
  const aside = -touching[1] * c.share;
  const at = ([dx, dy, dz]: Vec3): Vec3 => [g.x + ahead + dx, g.y + aside + dy, shown[3] + dz];

  const [cl, sl] = [Math.cos(g.lean), Math.sin(g.lean)];
  const place = (x: number, y: number, h: number) =>
    at(rotate(x, y * cl - (h - LEAN_AXIS) * sl, LEAN_AXIS + y * sl + (h - LEAN_AXIS) * cl));
  const placeTruck = (end: number, x: number, y: number, h: number) => {
    const steer = -end * g.lean * 0.7;
    const u = x - end * TRUCK_X;
    return at(
      rotate(end * TRUCK_X + u * Math.cos(steer) - y * Math.sin(steer), u * Math.sin(steer) + y * Math.cos(steer), h),
    );
  };
  return { place, placeTruck, z: shown[3], lift: 0, squash: landingSquash(), sliding };
}
