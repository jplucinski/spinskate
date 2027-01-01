import { CREAM, mix } from '../core/color';
import { clamp, lerp } from '../core/math';
import type { Vec2, Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import { app, pavement } from '../game/state';
import { sensor } from '../input/sensor';
import { slideTurn } from '../input/slide-turn';
import { line, polygon, polyline, sealed } from './shapes';
import type { BoardPose } from './skateboard-pose';
import { INCH, kick, PLY, SIZE, sag } from './skateboard-size';

const SUEDE = '#5b5650';
const SOLE: Vec2[] = [
  [-0.2, -0.085],
  [-0.06, -0.075],
  [0.1, -0.1],
  [0.24, -0.085],
  [0.31, 0],
  [0.24, 0.085],
  [0.1, 0.1],
  [-0.06, 0.075],
  [-0.2, 0.085],
  [-0.24, 0],
];
const ANKLE: Vec2[] = [
  [-0.19, -0.07],
  [-0.04, -0.07],
  [-0.04, 0.07],
  [-0.19, 0.07],
];

type Foot = 'front' | 'back';

/** Two shoes, toes right for regular and left for goofy. */
export function drawShoes(pose: BoardPose) {
  const g = app.run;
  const angle = g.slideYaw * 0.35 * pose.sliding;
  const shift = footShift();
  const feet: Foot[] = viewport.landscape ? ['back', 'front'] : ['front', 'back'];
  for (const foot of feet) {
    const toes = (foot === 'back' ? -0.1 : 0.3) - Math.PI / 2;
    drawShoe(
      footPosition(foot, pose, shift),
      angle + (foot === 'back' ? 0 : shift * 0.25) + app.stance * toes,
      pose.squash,
    );
  }
}

/** The feet slide on the deck along with the phone. */
const footShift = () => clamp((app.run.phase === 'grind' ? slideTurn() * 0.3 : sensor.slide) * 2, -1, 1);

function footPosition(foot: Foot, { place, z, lift, squash }: BoardPose, shift: number): Vec3 {
  const g = app.run;
  const t = g.trick;
  const back = foot === 'back';
  const lean = clamp(-sensor.forward * 2.6, -1, 1);
  const x = back
    ? -0.56 - Math.max(0, lean) * 0.12 + Math.max(0, -lean) * 0.26
    : 0.3 - Math.max(0, lean) * 0.06 + Math.max(0, -lean) * 0.37;

  if (g.phase === 'roll' || g.phase === 'grind')
    return place(x, shift * (back ? 0.05 : 0.07), PLY + kick(x) + sag(x, squash));
  if (g.phase === 'bail') {
    /* step off to the side */
    const q = Math.min(1, g.bailTime / 0.5);
    return [
      g.x + x * SIZE,
      g.y - 0.95 * q * app.stance,
      lerp(z + 0.3, pavement(g.x) + 0.02, q) + Math.sin(q * Math.PI) * 0.4,
    ];
  }
  if (!t) return place(x, 0, PLY + 0.005 + kick(x));

  const d = t.side;
  const flicks = d > 0 ? !back : back;
  if (t.waiting) {
    if (!flicks) return place(x, 0, PLY + 0.005 + kick(x));
    /* the front foot slides up the grip to the edge of the nose... */
    const u = (t.time / 0.19) * 0.25;
    return place(x + 0.3 * d * u * 4 * 0.8, clamp(sensor.slide * 0.5, -0.2, 0.2), PLY + 0.005 + kick(x + 0.24 * d));
  }
  /* ...and leaves right next to the board */
  const k = Math.sin(Math.PI * (0.25 + 0.75 * clamp(t.time / (t.duration + 0.06), 0, 1)));
  const spinning = (t.flip || t.scoop) && t.time < t.duration;
  const clearance = spinning ? (t.big ? 0.48 : t.flip ? 0.3 : 0.13) : 0.07;
  return [
    g.x + (x + (flicks ? 0.24 * d * k : 0)) * SIZE,
    g.y + (flicks ? t.flip * 0.24 : t.scoop * 0.16) * k * SIZE,
    z + lift + 0.05 + clearance * Math.min(1, k * 1.5),
  ];
}

/** A landing presses the shoe flat and wide. */
function drawShoe(at: Vec3, angle: number, squash: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const scale = (12 * INCH * SIZE) / 0.605;
  const wide = 1 + 0.14 * squash;
  const tall = 1 - 0.38 * squash;
  const place = (along: number, across: number, h: number): Vec3 => {
    const u = (along - 0.035) * scale * wide;
    const w = across * scale * wide;
    return [at[0] + u * c - w * s, at[1] + u * s + w * c, at[2] + h * scale * tall];
  };
  const sole = (size: number, h: number) => SOLE.map(([u, w]) => place(u * size, w * size, h));
  const wall = (lower: Vec3[], upper: Vec3[], color: string) =>
    lower.forEach((_, i) => {
      const j = (i + 1) % lower.length;
      sealed([lower[i], lower[j], upper[j], upper[i]], color, 1);
    });

  const rubber = sole(1.1, 0.05);
  const upper = sole(0.92, 0.14);
  const cuff = ANKLE.map(([u, w]) => place(u - 0.01, w * 1.05, 0.3));
  wall(sole(1.1, 0), rubber, CREAM);
  polygon(rubber, CREAM);
  polyline([...rubber, rubber[0]], '#000000', 1);
  wall(rubber, upper, mix(SUEDE, -0.18));
  polygon(upper, SUEDE);
  polyline([...upper, upper[0]], '#000000', 1);
  /* laces */
  for (const u of [0.03, 0.09, 0.15]) line(place(u, -0.05, 0.145), place(u, 0.05, 0.145), CREAM, 2);
  wall(
    ANKLE.map(([u, w]) => place(u, w, 0.14)),
    cuff,
    CREAM,
  );
  polygon(cuff, mix(CREAM, -0.2));
}
