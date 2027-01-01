import { CREAM, isDark, mix } from '../core/color';
import { clamp, lerp } from '../core/math';
import { normalize, sub, type Vec2, type Vec3 } from '../core/vector';
import { currentGoal, type Goal } from '../game/coach';
import { app, pavement } from '../game/state';
import type { Gesture } from '../game/tricks';
import { gain } from '../input/sensitivity';
import { sensor, TWIST } from '../input/sensor';
import { slideTurn } from '../input/slide-turn';
import { disc, polygon, polyline } from './shapes';

const RADIUS = 1.6;
/** the pad on the street; fits around the board */
const PAD = 0.84;
/** how far the dot moves for a tilt of 1 */
const SCALE = 2.6;

/** last positions of the dot */
const trace: Vec2[] = [];

/** Where the dot should start (press) and end (flick), forward and left of the board. */
function gesturePath({ side, scoop, flip, deep }: Gesture): [from: Vec2, to: Vec2] {
  const slideOnTail = scoop && sensor.gyro === false;
  const spin = scoop && sensor.gyro !== false;
  const from: Vec2 = slideOnTail
    ? deep
      ? [-side * 1.13, scoop * 1.13]
      : [-side * 0.95, scoop * 0.92]
    : [-side * 1.15, 0];
  const to: Vec2 = spin ? [side * 0.1, flip * 1.45] : [side * (flip ? 1.05 : 1.45), flip * 1.08];
  return [from, to];
}

/** The press is right: now flick. */
function isPressed({ side, scoop }: Gesture) {
  if (app.run.phase === 'air') return true;
  return (
    sensor.forward * -side > 0.24 / gain('tilt') &&
    (!scoop || app.demo || !!sensor.gyro || sensor.press?.scoop === scoop)
  );
}

/** The pad under the skateboard: dot = phone tilt, arrow = gesture to do, arc = spin or turn to do. */
export function drawGauge() {
  const g = app.run;
  if (g.phase === 'bail' || app.mode === 'end') return;
  const { palette } = g.spot;
  const dark = isDark(palette);
  const z = (g.phase === 'grind' ? g.z : pavement(g.x)) + 0.012;
  const at = (forward: number, left: number, lift = 0): Vec3 => [g.x + forward * PAD, g.y + left * PAD, z + lift];

  disc(g.x, g.y, z, (RADIUS + 0.14) * PAD, dark ? 'rgba(20,20,18,.22)' : 'rgba(43,39,34,.15)', 40);
  const goal = currentGoal();
  if (goal) drawGoal(goal, palette.mark, at);

  const across = g.phase === 'grind' ? (sensor.gyro || app.demo ? 0 : sensor.left) : sensor.slide;
  const dot = (forward: number, left: number) => {
    const scale = SCALE * (g.phase === 'grind' ? gain('tilt') : 1);
    let [a, b] = [forward * SCALE * gain('tilt'), left * scale];
    const m = Math.hypot(a, b);
    if (m > RADIUS) {
      a *= RADIUS / m;
      b *= RADIUS / m;
    }
    return at(a, b);
  };
  trace.push([sensor.forward, across]);
  if (trace.length > 14) trace.shift();
  if (trace.length > 1)
    polyline(
      trace.map((t) => dot(...t)),
      CREAM,
      5,
    );
  const [x, y] = dot(sensor.forward, across);
  disc(x, y, z, 0.2, dark ? '#1d1c1a' : palette.ink);
  disc(x, y, z, 0.13, CREAM);
}

type Place = (forward: number, left: number, lift?: number) => Vec3;

function drawGoal(goal: Goal, mark: string, at: Place) {
  const faded = mix(mark, 0.3);
  if (goal.kind === 'pose') {
    /* a turn is an arc around the pad; without a gyroscope it is a lean, a place for the dot */
    const turns = goal.turn !== 0 && (app.demo || !!sensor.gyro);
    const across = turns ? 0 : goal.turn;
    const reach = goal.forward && across ? 0.9 : 1.05;
    const [x, y, z] = at(goal.forward * reach, across * reach);
    disc(x, y, z, 0.34, mark);
    if (turns) drawArcs(goal.turn, 0, 0.95, clamp(slideTurn() * goal.turn, 0, 1) * 0.95, mark, at);
    return;
  }
  const q = goal.gesture;
  const pressed = isPressed(q);
  const [from, to] = gesturePath(q);
  const [a, b] = [at(...from), at(...to)];
  const spins = q.scoop !== 0 && sensor.gyro !== false;
  if (!spins || q.flip) {
    const d = normalize(sub(b, a));
    const point = (o: Vec3, along: number, across: number): Vec3 => [
      o[0] + d[0] * along - d[1] * across,
      o[1] + d[1] * along + d[0] * across,
      o[2],
    ];
    polygon(
      [
        point(a, 0, -0.09),
        point(a, 0, 0.09),
        point(b, -0.42, 0.09),
        point(b, -0.42, 0.27),
        point(b, 0.06, 0),
        point(b, -0.42, -0.27),
        point(b, -0.42, -0.09),
      ],
      pressed ? mark : faded,
    );
  }
  disc(a[0], a[1], a[2], 0.27, pressed ? faded : mark);
  if (spins) drawSpin(q, mark, at);
}

/** The arcs fill up as the phone spins. */
function drawSpin(q: Gesture, mark: string, at: Place) {
  const way = -q.scoop;
  const width = q.deep ? 1.75 : 0.95;
  drawArcs(
    way,
    q.side > 0 ? Math.PI : 0,
    width,
    clamp((sensor.twist * way) / (q.deep ? TWIST.deep : TWIST.scoop), 0, 1) * width,
    mark,
    at,
  );
}

/** Two arrows around the pad, `width` long; `done` of it is filled. */
function drawArcs(way: number, start: number, width: number, done: number, mark: string, at: Place) {
  const faded = mix(mark, 0.3);
  const radius = RADIUS + 0.32;
  const point = (r: number, t: number) => at(r * Math.cos(start + way * t), r * Math.sin(start + way * t), 0.004);
  const arc = (half: number, color: string, t0: number, t1: number) => {
    const n = 14;
    const edge = (r: number) => Array.from({ length: n + 1 }, (_, i) => point(r, lerp(t0, t1, i / n)));
    polygon([...edge(radius + half), ...edge(radius - half).reverse()], color);
  };
  for (const half of [0, Math.PI]) {
    const t = 0.12 + half;
    arc(0.09, faded, t, t + width);
    polygon([point(radius + 0.27, t + width), point(radius - 0.27, t + width), point(radius, t + width + 0.26)], faded);
    if (done > 0.05) arc(0.13, mark, t, t + done);
  }
}
