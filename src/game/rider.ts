import { emit, playHaptic, playSound, type Tone } from '../core/events';
import { clamp, ease, lerp } from '../core/math';
import { gain } from '../input/sensitivity';
import { sensor } from '../input/sensor';
import { SLIDE } from '../input/slide';
import { slideTurn } from '../input/slide-turn';
import { coach } from './coach';
import {
  farSide,
  isGrindable,
  isSmallGap,
  isSolid,
  laneAt,
  type Obstacle,
  SIDE_LINE,
  stepsOf,
  TABLE_EDGE,
} from './course';
import {
  app,
  hillAt,
  LAST_SLAPPY,
  obstacleAt,
  pavement,
  type ScoredTrick,
  sideAt,
  speedAt,
  TO_SIDE,
  type Trick,
} from './state';
import { grindFor, nameFrom, type Side, trickFor } from './tricks';

const FALL = 13;

export function say(title: string, detail = '', tone: Tone = 'plain') {
  app.run.messageAge = 0;
  emit('message', { title, detail, tone });
}

/* ---------- Tricks ---------- */

/** `power` 0-1 comes from the press depth and the flick speed; it sets the pop height and how fast the board turns. */
export function pop(side: Side, scoop: number, deep: boolean, power = 0.7) {
  const g = app.run;
  if (g.phase === 'bail' || g.phase === 'air') return;
  g.popX = g.x;
  g.phase = 'air';
  g.speedZ = 4.2 + 2.1 * power;
  g.airTime = 0;
  g.crest = 0;
  g.drop = null;
  g.stomp = 0;
  g.stompWait = 0;
  g.grindOn = null;
  g.manual = null;
  playSound('pop', power);
  playHaptic('pop', power);
  g.hitStop = 0.03;
  g.punch = power;
  const ground = pavement(g.x);
  g.wave = { x: g.x - 0.75 * side, y: g.y, z: ground > g.z - 0.1 ? ground : g.z, time: 0, power };
  g.trick = {
    name: nameFrom('Ollie', side),
    points: 100,
    side,
    scoop,
    flip: 0,
    deep: deep && scoop !== 0,
    time: 0,
    waiting: true,
    duration: lerp(0.5, 0.3, power),
    flipTime: 0,
    spinTime: 0,
    rollFrom: 0,
    yawFrom: 0,
    roll: 0,
    yaw: 0,
    big: false,
    caught: false,
    halfTurns: 0,
    slow: '',
    stomped: false,
  };
}

/** How well the gesture was made; a missing part means "average", as for the demo rider. */
interface FlickQuality {
  impulse?: number;
  peakSpin?: number;
  quickness?: number;
}

/**
 * The board turns as fast as you flicked: a flip takes its speed from the forward flick and the sideways slide,
 * a shuvit from how fast the phone spins. `spin` null keeps the scoop made on the tail.
 */
export function flick(flip: number, spin: { scoop: number; deep: boolean } | null = null, quality?: FlickQuality) {
  const g = app.run;
  const t = g.trick;
  if (g.phase !== 'air' || !t?.waiting) return;
  if (spin) {
    t.scoop = spin.scoop;
    t.deep = spin.deep && spin.scoop !== 0;
  }
  const [name, points] = trickFor(t.scoop, flip, t.deep, app.stance);
  t.name = nameFrom(name, t.side);
  t.points = points + (t.side < 0 ? 150 : 0);
  t.flip = flip;
  t.time = 0;
  t.waiting = false;
  t.rollFrom = t.roll;
  t.yawFrom = t.yaw;

  const angle = Math.PI * (t.deep ? 2 : 1);
  const q = quality
    ? 0.5 * clamp(((quality.impulse ?? 0.4) - SLIDE.push) / 0.3, 0, 1) + 0.5 * (quality.quickness ?? 1)
    : 0.8;
  t.flipTime = lerp(1.1, 0.24, q);
  t.spinTime = clamp(
    Math.abs(-t.scoop * angle - t.yawFrom) / (1.9 * (quality?.peakSpin || (t.deep ? 9 : 5.5))),
    0.2,
    1.6,
  );
  /* tre flip and the other 360 flips: flip and spin run as one move, a bit more pop, the world slows down until the catch */
  t.big = t.deep && !!flip;
  if (t.big) {
    t.flipTime = t.spinTime = Math.max(t.spinTime, t.flipTime * 0.85, 0.4);
    if (t.flipTime < 0.6) g.speedZ += 0.45;
    g.ribbon = [];
  }
  t.duration = Math.max(flip ? t.flipTime : 0, t.scoop ? t.spinTime : 0, 0.24);
  if (flip || t.scoop) playSound('whoosh', t.big ? 1 : 0.45);
  if (flip) playHaptic('flick');
  say(t.name);
}

/** Share of the rotation done, quick at first and easing into the catch. */
export const turned = (t: Trick, duration: number) => {
  const u = clamp(t.time / duration, 0, 1);
  return u * (1.3 - 0.3 * u);
};

/** Still turning at touchdown: too far off is a slam (returns why), nearly there is sketchy (`trick.slow`). */
function underRotated(t: Trick | null) {
  if (!t || t.waiting) return '';
  const flip = t.flip ? turned(t, t.flipTime) : 1;
  const spin = t.scoop ? turned(t, t.spinTime) : 1;
  const least = Math.min(flip, spin);
  t.slow = least < 0.97 ? (flip <= spin ? 'Flick faster' : 'Spin faster') : '';
  return least < 0.72 ? t.slow : '';
}

/** What the rotation feels like: a tick on every half turn, then the catch, back foot and front foot. */
function feelRotation(t: Trick, dt: number) {
  t.time += dt;
  if (t.waiting || t.caught || !(t.flip || t.scoop)) return;
  const done = turned(t, t.duration);
  const half = Math.floor(done * (t.big ? 4 : 2));
  if (done >= 0.97) {
    t.caught = true;
    app.run.punch = t.big ? 0.75 : 0.3;
    playHaptic(t.big ? 'catch2' : 'catch');
    playSound('catch', t.big ? 1 : 0.5);
    if (t.big) say(t.name, 'Caught');
  } else if (half > t.halfTurns) {
    t.halfTurns = half;
    playHaptic('turn');
  }
}

/* ---------- Score ---------- */

export const comboPoints = () => {
  const { combo } = app.run;
  return Math.round((combo.reduce((sum, c) => sum + c.points, 0) * combo.length) / 10) * 10;
};

/** Repeating a trick is worth less each time. */
function addToCombo(name: string, points: number, detail = '', tone: Tone = 'plain'): ScoredTrick {
  const g = app.run;
  const times = (g.used[name] ?? 0) + 1;
  g.used[name] = times;
  const scored = { name, points: points / (1 + 0.35 * (times - 1)) };
  g.combo.push(scored);
  say(name, detail, tone);
  return scored;
}

function bankCombo() {
  const g = app.run;
  if (!g.combo.length) return;
  const points = comboPoints();
  g.score += points;
  say(`+${points}`, g.combo.length > 1 ? `${g.combo.length} tricks in a line` : '');
  g.combo = [];
}

function taskBonus() {
  app.run.score += 500;
  playSound('task');
  playHaptic('task');
}

function completeTask(o: Obstacle | null) {
  if (!o || o.done) return;
  o.done = true;
  taskBonus();
}

/** Over a gap, and not close enough to its far end to make it. */
const isInGap = (o: Obstacle) => {
  const { x } = app.run;
  return o.kind === 'gap' && x > o.x + 0.25 && x < o.end - 0.7;
};

/** The trick is over: back on the ground, or locked into a grind. */
function landTrick(onGround: boolean) {
  const g = app.run;
  const t = g.trick;
  if (!t) return;
  g.trick = null;
  const tilt = Math.hypot(sensor.forward, sensor.left);
  const quality = t.slow ? 0.6 : !onGround ? 1 : tilt < 0.16 ? 1.25 : tilt > 0.36 ? 0.6 : 1;

  let detail = '';
  if (onGround) {
    if (quality > 1) detail = t.stomped ? 'Stomped, clean' : 'Clean';
    else if (t.stomped && quality === 1) detail = 'Stomped';
    else if (quality < 1) detail = 'Sketchy';
  }
  if (t.slow) detail = `Sketchy. ${t.slow}`;

  if (g.training && g.spot.training) {
    const want = g.spot.training[g.training.step];
    if (t.name === want) {
      if (++g.training.hits > 1) {
        g.training.step++;
        g.training.hits = 0;
        taskBonus();
        if (g.training.step >= g.spot.training.length) g.finishIn = 1.4;
      }
    } else if (want) detail = coach(want, t);
  }

  if (onGround) playHaptic(quality > 1 ? 'clean' : 'land');
  if (onGround && g.crest > 0.1) {
    t.points += 300;
    detail ||= 'Off the crest';
  }
  g.crest = 0;
  addToCombo(t.name, t.points * quality, detail, onGround && quality > 1 ? 'clean' : 'plain');
  for (const o of g.obstacles)
    if (o.want === t.name && o.x > g.popX - 0.5 && o.x < g.x + 1 && !isInGap(o)) completeTask(o);
}

/** Where to try an obstacle again: far enough to steer and to wind up, but behind the one before it. */
function beforeObstacle(o?: Obstacle | null) {
  const g = app.run;
  if (!o) return g.x + 1;
  const previous = g.obstacles.findLast((p) => p.end < o.x);
  return Math.max(o.x - speedAt(o.x) * 2.3, previous ? previous.end + 1 : 0);
}

/** Always false: the rider is no longer upright. */
function bail(why: string, o?: Obstacle | null): false {
  const g = app.run;
  if (g.phase === 'bail') return false;
  /* came down behind it */
  const missed = g.phase === 'air' ? g.obstacles.findLast((m) => m.x > g.popX && m.x < g.x) : undefined;
  g.ribbon = null;
  g.bailRoll = g.trick?.roll ?? 0;
  g.bailYaw = g.trick?.yaw ?? 0;
  g.phase = 'bail';
  g.bailTime = 0;
  g.bails++;
  g.combo = [];
  g.trick = null;
  g.manual = null;
  sensor.window = null;
  g.respawnX = beforeObstacle(o ?? missed);
  say('Slam', why, 'slam');
  playSound('bail');
  playHaptic('bail');
  return false;
}

/* ---------- One step of time ---------- */

export function step(dt: number) {
  const g = app.run;
  g.messageAge += dt;
  if (g.wave) {
    g.wave.time += dt;
    if (g.wave.time > 0.4) g.wave = null;
  }
  g.impact.time += dt;
  g.punch *= Math.exp(-dt * 11);
  if (g.hitStop > 0) {
    g.hitStop -= dt;
    return;
  }
  steer(dt);
  g.cableCarX -= 3.2 * dt;
  if (g.cableCarX < g.x - 14) g.cableCarX = g.x + 58;
  if (g.finishIn) {
    g.finishIn -= dt;
    if (g.finishIn <= 0 && g.phase === 'roll') {
      g.finishIn = 0;
      bankCombo();
      emit('finish');
      return;
    }
  }
  if (g.phase === 'bail') return slam(dt);

  const previousX = g.x;
  g.x += speedAt(g.x) * dt;
  const o = obstacleAt(g.x);
  if (app.demo && g.drop && g.speedZ < 0) g.stomp = 1;
  const upright =
    g.phase === 'air' ? fly(dt, previousX, o ?? sideAt(g.x, g.y)) : g.phase === 'grind' ? grind(dt) : roll(dt, o);
  if (!upright) return;

  const last = g.path.at(-1);
  if (!last || g.x - last[0] > 0.12) {
    g.path.push([g.x, g.z, g.y]);
    if (g.training && g.path.length > 400) g.path.shift();
  }
  if (g.x >= g.length && g.phase === 'roll') {
    bankCombo();
    emit('finish');
  }
}

/**
 * Sliding the phone sideways moves the board across the pavement, further the harder you slide.
 * In a grind it is pulled onto the edge.
 */
function steer(dt: number) {
  const g = app.run;
  const o = g.grindOn;
  if (g.phase === 'grind' && o) {
    const edge = o.kind === 'table' ? g.lane * TABLE_EDGE : o.y;
    /* turning away from a curb takes the board off it; a little turn is forgotten */
    if (o.kind === 'curb' && (edge - g.targetY) * o.side > 0.55) return dropOff(o);
    g.targetY = o.kind === 'curb' ? lerp(g.targetY, edge, ease(dt, 0.6)) : edge;
    g.speedY = g.accelY = 0;
    g.y = lerp(g.y, edge, ease(dt, 0.055));
    return;
  }
  const { target, near } = g.phase === 'air' ? flightTarget() : steeringTarget();
  /* a spring, so that the board leans into a turn and out of it instead of jumping aside */
  const stiff = near ? 9 : 11;
  const flying = (g.phase === 'air' && !near) || g.phase === 'bail';
  g.accelY = flying ? -g.speedY * 12 : stiff * stiff * (target - g.y) - 2 * stiff * g.speedY;
  g.speedY += g.accelY * dt;
  g.y += g.speedY * dt;
  if (g.phase === 'roll') touchCurb();
}

/** The wheels meet a curb when the middle of the board is this far from the middle of the pavement. */
const CURB_FACE = SIDE_LINE - 0.22;

/** Turned into a curb: with enough sideways speed the trucks slap up onto it, otherwise the wheels bump and roll along. */
function touchCurb() {
  const g = app.run;
  const side = Math.sign(g.y);
  if (Math.abs(g.y) < CURB_FACE) return;
  const o = g.sides.find((c) => c.kind === 'curb' && c.side === side && g.x > c.x - 0.3 && g.x < c.end);
  if (!o) return;
  const into = g.speedY * side;
  if (into > 0.5 && g.sinceLanding > 0.25 && g.x > o.x && g.x < o.end - LAST_SLAPPY) {
    addToCombo('Slappy', 200);
    g.punch = clamp(into, 0.4, 1);
    lockIn(o, o.base + o.height);
    g.targetY = o.y;
    return;
  }
  g.y = CURB_FACE * side;
  if (into > 0) g.speedY *= -0.25;
}

function dropOff(o: Obstacle) {
  const g = app.run;
  g.phase = 'roll';
  g.grindOn = null;
  g.sinceLanding = 0;
  g.flatTime = 0;
  g.tiltedTime = 0;
  g.speedY = -0.8 * o.side;
  g.impact = { time: 0, power: 0.35 };
  playSound('land');
  playHaptic('land');
}

/** In the air the board is drawn to what it is about to land on: a ledge, a rail, the nearest lane of a table. */
function flightTarget() {
  const g = app.run;
  const main = g.obstacles.find((o) => isGrindable(o) && o.x - g.x < speedAt(g.x) * 0.9 && o.end > g.x);
  if (main) return { target: main.kind === 'table' ? laneAt(g.targetY) * TABLE_EDGE : 0, near: true };
  const side = g.sides.find((o) => o.x - g.x < speedAt(g.x) * 0.9 && o.end > g.x && g.targetY * o.side > TO_SIDE);
  return side ? { target: side.y, near: true } : { target: g.targetY, near: false };
}

/** Is a board rolling here in the way of the obstacle, or does it pass beside it? */
function isInTheWay(o: Obstacle, y: number) {
  if (o.kind === 'rail') return Math.abs(y) < 0.3;
  if (o.kind === 'ledge') return y > -0.3;
  return Math.abs(y) < (o.kind === 'table' ? 0.8 : 0.95);
}

/** On the ground the board goes where it is steered, right up to the pop. Only what stands on the sides guides it. */
function steeringTarget() {
  const g = app.run;
  const speed = speedAt(g.x);
  const isNear = (o: Obstacle) => o.x - g.x < speed * 1.1 && o.end > g.x - 0.6;
  /* a ledge in the middle reaches to the left side: there is no way past it there */
  if (g.obstacles.find(isNear)?.kind === 'ledge') g.targetY = Math.min(g.targetY, 0);
  const side = g.sides.find(isNear);
  if (!side) return { target: g.targetY, near: false };
  if (side.kind === 'curb') {
    /* roll up beside it, then the way is open to turn in */
    const beside = CURB_FACE - 0.08;
    const isAhead = side.x > g.x;
    return {
      target: isAhead && side.x - g.x < speed * 0.5 ? clamp(g.targetY, -beside, beside) : g.targetY,
      near: false,
    };
  }
  /* too late to pop: roll past it, no harm done */
  if (g.phase === 'roll' && side.x - g.x < speed * 0.2) g.targetY = clamp(g.targetY, -0.5, 0.5);
  const target = Math.abs(g.targetY) > TO_SIDE ? Math.sign(g.targetY) * SIDE_LINE : clamp(g.targetY, -0.5, 0.5);
  return { target, near: true };
}

/** Tumble, then get up in front of the same obstacle. */
function slam(dt: number) {
  const g = app.run;
  g.bailTime += dt;
  g.x += (g.bailTime < 0.5 ? 2 : 0) * dt * (obstacleAt(g.x + 0.3) ? 0 : 1);
  g.z = Math.max(pavement(g.x), g.z - 4 * dt);
  if (g.bailTime <= 1.2) return;
  g.x = g.respawnX;
  g.y = g.targetY;
  g.speedY = 0;
  g.drop = null;
  g.grindOn = null;
  g.steps = null;
  g.stompWait = 0;
  g.botPoppedAt = null;
  g.z = pavement(g.x);
  g.phase = 'roll';
  g.sinceLanding = 0;
  g.tiltedTime = 0;
  g.path.push(null);
}

/* The three phases return false when the rider went down, or is still waiting for the stomp. */

function fly(dt: number, previousX: number, o?: Obstacle) {
  const g = app.run;
  g.airTime += dt;
  if (o?.kind === 'stairs' && g.drop !== o) {
    g.drop = o;
    g.stomp = 0;
    g.stompCue = false;
  }
  if (g.drop && !g.stompCue && g.speedZ < 0 && !app.demo) {
    g.stompCue = true;
    say(g.trick?.name ?? 'Ollie', 'Stomp: quick down-up');
  }
  g.speedZ -= FALL * dt;
  if (g.heights) {
    /* the board flies straight on while the street bends away under it */
    const bend = (hillAt(g.x + 0.25) - hillAt(g.x - 0.25) - hillAt(previousX + 0.25) + hillAt(previousX - 0.25)) * 2;
    g.speedZ -= bend * speedAt(g.x);
    if (bend < 0) g.crest -= bend;
  }
  g.z += g.speedZ * dt;
  if (g.trick) feelRotation(g.trick, dt);

  if (o && isSolid(o) && g.z <= o.base + o.height && previousX < o.end - 0.1) {
    const top = o.base + o.height;
    if (g.speedZ < 0 && g.z > top - 0.34 && o.kind !== 'box') {
      const why = underRotated(g.trick);
      if (why) return bail(why, o);
      lockIn(o, top);
    } else if (g.z < top - 0.24 && o.kind !== 'curb')
      return bail(o.kind === 'box' ? 'Pop earlier' : 'Pop onto it earlier', o);
  }
  const ground = pavement(g.x);
  if (g.phase === 'air' && g.z <= ground && g.speedZ < 0) {
    if (o?.kind === 'stairs' && g.x < o.end - 0.3) {
      const why = underRotated(g.trick);
      if (why) return bail(why, o);
      /* came down on the steps: roll down the rest */
      g.trick = null;
      g.phase = 'roll';
      return rollDown(o);
    }
    if (o && isInGap(o) && !isSmallGap(o)) return bail('Too short', o);
    return touchDown(dt, ground, o);
  }
  return true;
}

/** Tilting further than this for long is a slam. Players who tilt a lot get more room. */
const tiltLimit = (limit: number) => Math.min(0.95, limit / Math.min(1, gain('tilt')));

function lockIn(o: Obstacle, top: number) {
  const g = app.run;
  landTrick(false);
  g.phase = 'grind';
  playHaptic('land');
  g.grindOn = o;
  g.lane = o.kind === 'table' ? laneAt(g.y) : 0;
  g.manualTime = 0;
  g.z = top;
  g.impact = { time: 0, power: 0.4 };
  g.pose = null;
  g.poseTime = 0;
  g.poseHeld = 0;
  g.grind = null;
  g.tiltedTime = 0;
  playSound('land');
}

function touchDown(dt: number, ground: number, o?: Obstacle) {
  const g = app.run;
  g.z = ground;
  const why = g.stompWait ? '' : underRotated(g.trick);
  if (why) return bail(why, o);
  /* off stairs you have to stomp the landing: a short grace after touchdown, then it is a slam */
  if (g.drop && !g.stomp) {
    g.stompWait += dt;
    g.speedZ = -0.01;
    if (g.stompWait < 0.4) return false;
    if (stepsOf(g.drop) > 5) return bail('Stomp the landing', g.drop);
    /* a few steps can be landed without it, just not nicely */
    if (g.trick) g.trick.slow = 'Stomp the landing';
  }
  g.impact = { time: 0, power: g.drop ? 1 : 0.55 };
  if (g.drop) {
    g.wave = { x: g.x, y: g.y, z: ground, time: 0, power: 1 };
    g.punch = 0.9;
    if (g.trick) {
      g.trick.points += 150;
      g.trick.stomped = true;
    }
    g.drop = null;
  }
  g.stompWait = 0;
  if (!g.trick) playHaptic('land');
  landTrick(true);
  g.phase = 'roll';
  g.sinceLanding = 0;
  g.flatTime = 0;
  g.tiltedTime = 0;
  playSound('land');
  return true;
}

function grind(dt: number) {
  const g = app.run;
  const o = g.grindOn;
  if (!o) return true;
  const { forward, left } = sensor;
  g.tiltedTime = Math.hypot(forward, left) > tiltLimit(0.8) ? g.tiltedTime + dt : 0;
  if (g.tiltedTime > 0.8) return bail('Too much tilt', o);
  if (o.kind === 'table' && !g.lane) {
    if (balance(dt, 0.3) && g.manual?.name === o.want && g.manualTime > 0.75) completeTask(o);
    return rollOff(o);
  }

  /* a pose once taken is easier to keep than to enter */
  const [poseForward, poseTurn] = (g.pose || '0,0').split(',').map(Number);
  const axis = (v: number, held: number) => (v > (held > 0 ? 0.63 : 0.9) ? 1 : v < -(held < 0 ? 0.63 : 0.9) ? -1 : 0);
  const pose = `${axis((forward * gain('tilt')) / 0.3, poseForward)},${axis(slideTurn(), poseTurn)}`;
  const named = (p: string) => grindFor(p, farSide(o, g.lane), o.kind === 'rail');
  if (pose !== g.candidatePose) {
    g.candidatePose = pose;
    g.poseTime = 0;
  }
  g.poseTime += dt;
  if (g.poseTime > 0.2 && pose !== g.pose) {
    g.pose = pose;
    g.poseHeld = 0;
    g.grind = addToCombo(...named(pose));
  }
  if (g.grind && g.pose) {
    g.poseHeld += dt;
    g.grind.points += 220 * dt;
    g.grindTick += dt;
    if (g.grindTick > 0.1) {
      g.grindTick = 0;
      playHaptic('grind');
    }
    if (g.poseHeld > 0.35 && (o.side || named(g.pose)[0] === o.want)) completeTask(o);
  }
  return rollOff(o);
}

/** Off the far end. */
function rollOff(o: Obstacle) {
  const g = app.run;
  if (g.x > o.end) {
    g.phase = 'air';
    g.manual = null;
    g.speedZ = o.kind === 'curb' ? 0.7 : 1.2;
    g.popX = g.x;
    g.grindOn = null;
    g.airTime = 0;
  }
  return true;
}

function roll(dt: number, o?: Obstacle) {
  const g = app.run;
  const { forward, left } = sensor;
  g.sinceLanding += dt;
  if (o?.kind === 'stairs') return rollDown(o);
  if (g.steps) {
    g.steps = null;
    g.impact = { time: 0, power: 0.7 };
    playSound('land');
    playHaptic('land');
  }
  g.z = pavement(g.x);
  if (o && isSmallGap(o)) {
    if (g.rattled !== o) {
      g.rattled = o;
      playSound('land', 0.4);
      playHaptic('land');
    }
  } else if (o && (isSolid(o) ? isInTheWay(o, g.y) : isInGap(o)))
    return bail('Press the tail and flick before the obstacle', o);
  g.tiltedTime = Math.abs(left) > tiltLimit(0.72) || Math.abs(forward) > tiltLimit(0.8) ? g.tiltedTime + dt : 0;
  if (g.tiltedTime > 0.9) return bail('Land flat');

  if (g.sinceLanding <= 0.45 || !balance(dt, 0.8)) {
    g.manual = null;
    g.manualTime = 0;
    g.flatTime += dt;
    if (g.flatTime > 0.7) bankCombo();
    return true;
  }
  g.flatTime = 0;
  return true;
}

/** Firecracker: down the stairs without an ollie, the board slapping every step. A quick way past, so the stairs do not count as done. */
function rollDown(o: Obstacle) {
  const g = app.run;
  if (g.steps !== o) {
    g.steps = o;
    g.drop = null;
    g.stompWait = 0;
    g.manual = null;
    g.manualTime = 0;
    g.lastStep = -1;
    addToCombo('Firecracker', 100);
  }
  const down = clamp((g.x - o.x) / o.length, 0, 1);
  g.z = o.base - o.height * down;
  g.flatTime = 0;
  g.tiltedTime = 0;
  const n = Math.floor(down * stepsOf(o));
  if (n !== g.lastStep) {
    g.lastStep = n;
    playSound('catch', 0.5);
    playHaptic('grind');
  }
  return true;
}

/** A manual: tilted forward or back and not to a side. It counts after `least` seconds. Returns whether it is held. */
function balance(dt: number, least: number) {
  const g = app.run;
  const { forward, left } = sensor;
  /* clearly more than riding flat, but once up it is easier to keep up; a lean is a turn */
  const [tip, lean] = g.manual ? [0.22, 0.3] : [0.3, 0.2];
  if (Math.abs(forward) <= tip / gain('tilt') || Math.abs(left) >= lean / gain('tilt')) {
    g.manual = null;
    g.manualTime = 0;
    return false;
  }
  const name = forward > 0 ? 'Nose manual' : 'Manual';
  g.manualTime += dt;
  if (g.manualTime > least && g.manual?.name !== name) g.manual = addToCombo(name, 60);
  if (g.manual) g.manual.points += 160 * dt;
  return true;
}
