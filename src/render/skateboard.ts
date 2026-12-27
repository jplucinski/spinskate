import { CREAM, mix, WOOD } from '../core/color';
import { TAU } from '../core/math';
import { cross, dot, mean, normalize, sub, type Vec3 } from '../core/vector';
import { app, obstacleAt, pavement } from '../game/state';
import { eyeFrom } from './camera';
import { pen } from './ink';
import { circle, polygon, polyline, sealed } from './shapes';
import { drawShoes } from './shoes';
import { type BoardPose, boardPose } from './skateboard-pose';
import {
  AXLE,
  BASEPLATE_HALF,
  DECK,
  DECK_HALF,
  FLAT_HALF,
  INCH,
  kick,
  PLY,
  sag,
  TRUCK_X,
  WHEEL_RADIUS,
} from './skateboard-size';

const GRIP = '#23211e';
const GRAPHIC = '#4a4a46';
const ALLOY = '#aeb2b1';

export function drawSkateboard() {
  const g = app.run;
  const pose = boardPose();
  drawRibbon(pose);
  drawShadow(pose);

  /* too many small faces for a line around each */
  pen.outline = false;
  const eye = eyeFrom(g.x);
  const centre = pose.place(0, 0, 0);
  const up = sub(pose.place(0, 0, 1), centre);
  const fromAbove = dot(up, sub(eye, centre)) > 0;
  const chassis = createChassis(pose, eye);
  if (fromAbove) {
    chassis.draw();
    drawDeck(pose, true);
  } else {
    drawDeck(pose, false);
    chassis.draw();
  }
  drawShoes(pose);
  pen.outline = true;
}

/** The path of the nose and tail in a 360 flip. */
function drawRibbon({ place, z }: BoardPose) {
  const g = app.run;
  const t = g.trick;
  if (!g.ribbon) return;
  const end = (x: number): Vec3 => {
    const p = place(x, 0, 0.05);
    return [p[0] - g.x, p[1] - g.y, p[2] - z];
  };
  if (t?.big && !t.waiting && !t.caught) g.ribbon.push([end(0.92), end(-0.92)]);
  else g.ribbon.splice(0, 2);
  if (g.ribbon.length > 16) g.ribbon.shift();
  const n = g.ribbon.length;
  if (!n) {
    g.ribbon = null;
    return;
  }
  if (n < 2) return;
  for (const e of [0, 1] as const) {
    const edge = (sign: number) =>
      (g.ribbon ?? []).map((ends, i): Vec3 => {
        const p = ends[e];
        return [g.x + p[0], g.y + p[1], z + p[2] + (sign * 0.13 * (i + 1)) / n];
      });
    polygon([...edge(1), ...edge(-1).reverse()], e ? g.spot.palette.sun : g.spot.palette.mark);
  }
}

function drawShadow({ place }: BoardPose) {
  const g = app.run;
  if (obstacleAt(g.x)?.kind === 'gap' || g.phase === 'grind') return;
  const ground = pavement(g.x) + 0.014;
  polygon(
    DECK.map(([x, y]): Vec3 => {
      const p = place(x, y, 0);
      return [p[0], p[1], ground];
    }),
    'rgba(25,20,14,.38)',
  );
}

/** Trucks and wheels. Only the faces turned to the camera are drawn, each shaded by its own angle. */
function createChassis({ placeTruck }: BoardPose, eye: Vec3) {
  /** the truck being drawn */
  let end = 1;
  const place = (x: number, y: number, h: number) => placeTruck(end, x, y, h);
  const { phase, x: travelled, spot } = app.run;
  const { mark } = spot.palette;
  const distance = (p: Vec3) => {
    const v = sub(place(...p), eye);
    return dot(v, v);
  };

  const solid = (localFaces: Vec3[][], color: string) => {
    const faces = localFaces.map((f) => f.map((p) => place(...p)));
    const centre = mean(faces.map(mean));
    for (const f of faces) {
      const m = mean(f);
      let n = normalize(cross(sub(f[1], f[0]), sub(f[2], f[1])));
      if (dot(n, sub(m, centre)) < 0) n = [-n[0], -n[1], -n[2]];
      if (dot(n, sub(eye, m)) > 0) sealed(f, mix(color, n[2] * 0.14 - Math.abs(n[0]) * 0.1));
    }
  };
  const prism = (a: Vec3[], b: Vec3[]): Vec3[][] => [
    a,
    b,
    ...a.map((_, i) => {
      const j = (i + 1) % a.length;
      return [a[i], a[j], b[j], b[i]];
    }),
  ];
  const brick = (x: number, h0: number, h1: number, rx: number, ry: number, color: string) => {
    const layer = (h: number): Vec3[] => [
      [x - rx, -ry, h],
      [x + rx, -ry, h],
      [x + rx, ry, h],
      [x - rx, ry, h],
    ];
    solid(prism(layer(h0), layer(h1)), color);
  };

  const wheel = (x: number, d: number) => {
    const inside = d * (DECK_HALF - 1.26 * INCH);
    const outside = d * DECK_HALF;
    const ring = (y: number, radius: number, n = 16) => circle(n, radius, (u, v) => [x + u, y, AXLE + v]);
    solid(prism(ring(inside, WHEEL_RADIUS), ring(outside, WHEEL_RADIUS)), CREAM);
    const face = place(x, outside, AXLE);
    if (dot(sub(face, place(x, inside, AXLE)), sub(eye, face)) <= 0) return;

    const paint = (points: Vec3[], color: string) =>
      polygon(
        points.map((p) => place(...p)),
        color,
      );
    const arc = (radius: number, from: number) =>
      Array.from({ length: 8 }, (_, i): Vec3 => {
        const a = from + (1.9 * i) / 7;
        return [x + radius * Math.cos(a), outside, AXLE + radius * Math.sin(a)];
      });
    const rolled = (-(phase === 'roll' || phase === 'air' ? travelled : 0) / WHEEL_RADIUS) * 0.35;
    paint(ring(outside, WHEEL_RADIUS * 0.86), mix(CREAM, -0.1));
    for (const half of [0, Math.PI])
      paint([...arc(WHEEL_RADIUS * 0.84, rolled + half), ...arc(WHEEL_RADIUS * 0.6, rolled + half).reverse()], mark);
    paint(ring(outside, WHEEL_RADIUS * 0.5), mix(CREAM, -0.28));
    /* bearing and axle nut */
    paint(ring(outside, WHEEL_RADIUS * 0.4, 12), '#b9bcbb');
    paint(ring(outside, WHEEL_RADIUS * 0.17, 8), '#4a4a48');
  };

  const truck = () => {
    const x = TRUCK_X * end;
    const pivot = x - end * 0.042;
    const hanger = (u: number): Vec3[] => [
      [x + u, -0.045, -0.055],
      [x + u, 0.045, -0.055],
      [x + u, 0.16, AXLE + 0.017],
      [x + u, 0.16, AXLE - 0.015],
      [x + u, -0.16, AXLE - 0.015],
      [x + u, -0.16, AXLE + 0.017],
    ];
    const parts: { at: Vec3; draw: () => void }[] = [
      { at: [x, 0, -0.037], draw: () => brick(x, -0.04, -PLY, BASEPLATE_HALF + 0.03, 0.066, '#7d8282') },
      { at: [pivot, 0, -0.07], draw: () => brick(pivot, -0.1, -0.04, 0.022, 0.022, mark) },
      { at: [x, 0, AXLE], draw: () => solid(prism(hanger(-0.024), hanger(0.024)), ALLOY) },
      { at: [x, 0.2, AXLE], draw: () => wheel(x, 1) },
      { at: [x, -0.2, AXLE], draw: () => wheel(x, -1) },
    ];
    const byDistance = parts.map((p) => ({ ...p, away: distance(p.at) })).sort((a, b) => b.away - a.away);
    for (const p of byDistance) p.draw();
  };

  return {
    draw() {
      const away = [-1, 1].map((side) => {
        end = side;
        return distance([TRUCK_X * side, 0, AXLE]);
      });
      for (end of away[1] > away[0] ? [1, -1] : [-1, 1]) truck();
    },
  };
}

/** Seven-ply deck: three visible veneers on the edge, grip on top, graphic below. The bent nose and tail catch the light differently. */
function drawDeck({ place, squash }: BoardPose, fromAbove: boolean) {
  const layer = (h: number) =>
    DECK.map(([x, y]) => place(x, y, kick(x) + sag(x, squash) + h + Math.max(0, Math.abs(y) - 0.08) * 0.09));
  const layers = [-PLY, -PLY / 3, PLY / 3, PLY].map(layer);
  const veneers = [WOOD, app.run.spot.palette.mark, mix(WOOD, 0.18)];
  const face = fromAbove ? layers[3] : layers[0];
  sealed(fromAbove ? layers[0] : layers[3], WOOD, 1);
  for (let k = 0; k < 3; k++) {
    const q = fromAbove ? k : 2 - k;
    for (let i = 0; i < DECK.length; i++) {
      const n = (i + 1) % DECK.length;
      sealed([layers[q][i], layers[q][n], layers[q + 1][n], layers[q + 1][i]], veneers[q]);
    }
  }

  const color = fromAbove ? GRIP : GRAPHIC;
  const surface = fromAbove ? PLY : -PLY;
  const section = (from: number, to: number, c: string) =>
    sealed(
      face.filter((_, i) => DECK[i][0] >= from && DECK[i][0] <= to),
      c,
      0.8,
    );
  const paint = (points: [number, number][], c: string, h = surface) =>
    polygon(
      points.map(([x, y]) => place(x, y, h + sag(x, squash))),
      c,
    );
  const spot = (x: number, y: number, radius: number, n: number, c: string, h = surface) =>
    polygon(
      Array.from({ length: n }, (_, i) =>
        place(x + radius * Math.cos((i / n) * TAU), y + radius * Math.sin((i / n) * TAU), h),
      ),
      c,
    );

  polygon(face, color);
  polyline([...face, face[0]], '#000000', 1.2);
  section(FLAT_HALF - 0.001, 2, mix(color, fromAbove ? 0.045 : 0.12));
  section(-2, -FLAT_HALF + 0.001, mix(color, fromAbove ? 0.045 : -0.12));
  if (fromAbove) {
    paint(
      [
        [-FLAT_HALF, -0.08],
        [-0.3, -0.08],
        [0.3, -0.08],
        [FLAT_HALF, -0.08],
        [FLAT_HALF, 0.08],
        [0.3, 0.08],
        [-0.3, 0.08],
        [-FLAT_HALF, 0.08],
      ],
      mix(color, -0.1),
    );
    /* eight bolts */
    for (const end of [-1, 1])
      for (const u of [-BASEPLATE_HALF, BASEPLATE_HALF])
        for (const y of [-0.81 * INCH, 0.81 * INCH]) spot(TRUCK_X * end + u, y, 0.012, 6, '#a9aaa6', surface + 0.002);
    return;
  }
  spot(0, 0, 0.19, 20, CREAM);
  spot(0, 0, 0.12, 20, app.run.spot.palette.mark);
  for (const d of [-1, 1])
    paint(
      [
        [0.22 * d, 0],
        [0.3 * d, 0.1],
        [0.54 * d, 0.1],
        [0.62 * d, 0],
        [0.54 * d, -0.1],
        [0.3 * d, -0.1],
      ],
      CREAM,
    );
}
