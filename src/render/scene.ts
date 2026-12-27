import { CREAM, mix } from '../core/color';
import { clamp, TAU } from '../core/math';
import { dot, normalize, type Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import { isCrossing, type Obstacle } from '../game/course';
import { app, hillAt, pavement, speedAt } from '../game/state';
import { drawBackdrop } from './backdrop';
import { aimCamera, camera } from './camera';
import { canvas, ctx } from './canvas';
import { drawGauge } from './gauge';
import { drawLot, LOT } from './houses';
import { drawGrain, inked, pen } from './ink';
import { drawCableCar, drawObstacle, drawRunUp, HALF_ROAD } from './obstacles';
import { drawProfile } from './profile';
import { fixedRandom } from './random';
import { floor, line, polygon, polyline, sealed } from './shapes';
import { drawSkateboard } from './skateboard';
import { landingSquash } from './skateboard-pose';

export function drawScene() {
  const { width, height } = viewport;
  const g = app.run;
  const { palette, city } = g.spot;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = palette.sky;
  ctx.fillRect(0, 0, width, height);
  if (app.mode === 'end' && !g.training) {
    drawProfile();
    return drawGrain(width, height);
  }

  placeCamera();
  drawOrbits();
  const horizon = horizonLine();
  drawBackdrop(palette, city, horizon, g.cameraX);
  drawGround(horizon);

  const from = g.cameraX - 6;
  const to = g.cameraX + 62;
  /** obstacles already behind the board cover it, so they come last */
  const passed: Obstacle[] = [];
  const obstacle = (o: Obstacle) => {
    /* seen from the right, what stands on that side is in front of the board */
    const inFront = viewport.landscape && o.side < 0 && g.grindOn !== o && o.x < g.x + 1;
    if (o.end < g.x - 0.3 || inFront) passed.push(o);
    else drawObstacle(o, palette, city);
  };

  const all = [...g.obstacles, ...g.sides];
  if (g.heights) drawHill(from, to, obstacle);
  else drawStreet(from, to);
  drawFinishLine();
  if (!g.heights)
    for (const o of all.sort((a, b) => b.x - a.x))
      if (o.end >= from && o.x <= to) {
        drawRunUp(o, palette, from, to);
        obstacle(o);
      }

  pen.plain = true;
  drawTrail();
  drawWave();
  drawGauge();
  pen.plain = false;
  drawSkateboard();
  for (const o of passed) drawObstacle(o, palette, city);
  drawGrain(width, height);
}

function placeCamera() {
  const { width, height, landscape } = viewport;
  const g = app.run;
  const x = g.cameraX;
  /* knees bend on landing */
  const z = g.cameraZ - 0.14 * landingSquash();
  const y = g.y * 0.45;
  /* a filmer rolling right behind the board: low enough to see the next obstacle, and from the side in landscape */
  const back = landscape ? 4.9 : 4.1;
  const ahead = landscape ? 2.6 : 3.4;
  aimCamera(
    [x - back, (landscape ? -4.9 : -0.8) + y, z + (landscape ? 2.6 : 2.9) + (hillAt(x) + hillAt(x - back)) / 2],
    [x + ahead, y, z + (landscape ? 0.7 : 0.25) + hillAt(x + ahead)],
    landscape ? height * 1.95 : width * 1.3,
    width / 2,
    height * (landscape ? 0.58 : 0.66),
  );
  /* wider when fast, closer in slow motion, a kick on every pop */
  camera.focal *= 1 - 0.22 * clamp(speedAt(x) / g.spot.speed - 1, 0, 0.6);
  camera.focal *= 1 + 0.13 * g.slowMotion;
  camera.focal *= 1 + 0.075 * g.punch;
  camera.centerY += height * 0.022 * g.punch * Math.cos(app.time * 70);
}

/** In place of the sun: a small diagram of a planet and its moons. */
function drawOrbits() {
  const { width, height, landscape } = viewport;
  const radius = Math.min(width, height) * 0.19;
  const x = width * (landscape ? 0.68 : 0.32);
  const y = height * (landscape ? 0.2 : 0.25);
  const { ink } = app.run.spot.palette;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  const dot = (u: number, v: number, size: number) => {
    ctx.beginPath();
    ctx.arc(u * radius, v * radius, size * radius, 0, TAU);
    ctx.fill();
  };
  dot(0, 0, 0.17);
  for (const [size, angle, moon] of [
    [0.5, 2.5, 0.035],
    [0.85, 0.4, 0.06],
    [1.3, 3.6, 0.04],
  ]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, size * radius, size * radius * 0.36, 0, 0, TAU);
    ctx.stroke();
    dot(size * Math.cos(angle), size * 0.36 * Math.sin(angle), moon);
  }
  ctx.restore();
}

function horizonLine() {
  const ahead = normalize([camera.forward[0], camera.forward[1], 0]);
  return camera.centerY - (dot(ahead, camera.up) / dot(ahead, camera.forward)) * camera.focal;
}

function drawGround(horizon: number) {
  const { width, height } = viewport;
  const { spot, heights } = app.run;
  const bay = heights ? spot.palette.bay : undefined;
  ctx.fillStyle = inked(bay ?? spot.palette.walk, bay ? 50 : 0);
  ctx.fillRect(0, horizon, width, Math.max(0, height - horizon));
  if (!bay) return;
  ctx.fillStyle = inked(mix(bay, 0.5), 30);
  for (let k = 0; k < 7; k++)
    ctx.fillRect(width * fixedRandom(k) * 0.9, horizon + 8 + k * 9, 30 + fixedRandom(k + 9) * 60, 2);
}

/** Flat spots: houses from the farthest, then the pavement between the stairs. */
function drawStreet(from: number, to: number) {
  const { landscape } = viewport;
  const g = app.run;
  const { palette, city } = g.spot;
  const x = g.cameraX;

  const first = Math.floor((x - 2) / LOT);
  const lots: number[] = [];
  for (let i = Math.ceil((x + 62) / LOT); i >= first; i--) lots.push(i);
  for (const i of lots) {
    drawLot(i, 1, palette, city);
    if (!landscape) drawLot(i, -1, palette, city);
  }

  const stairs = g.obstacles.filter((o) => o.kind === 'stairs');
  let start = from;
  for (const next of [...stairs, null]) {
    const end = Math.min(to, next?.x ?? to);
    if (end > start) {
      const z = pavement(start + 0.01);
      polygon(floor(start, end, -HALF_ROAD, HALF_ROAD, z), palette.road);
      if (landscape)
        polygon(
          [
            [start, -HALF_ROAD, z],
            [end, -HALF_ROAD, z],
            [end, -HALF_ROAD, z - 0.16],
            [start, -HALF_ROAD, z - 0.16],
          ],
          mix(palette.road, -0.25),
        );
    }
    if (next) start = Math.max(start, next.end);
  }

  const SLAB = 2.5;
  for (let i = Math.ceil(from / SLAB); i * SLAB < to; i++) {
    const q = i * SLAB;
    const z = pavement(q);
    if (stairs.some((o) => q >= o.x && q <= o.end)) continue;
    line([q, -HALF_ROAD, z], [q, HALF_ROAD, z], mix(palette.road, -0.1), 1.5);
    if (city === 'philly' && !stairs.some((o) => q + SLAB > o.x && q < o.end))
      for (let k = 0; k < 4; k++) {
        const y = -HALF_ROAD + k * 0.8;
        const a = q + ((k + i) % 2 ? 0 : 1.25);
        polygon(floor(a, a + 1.25, y, y + 0.8, z), mix(palette.road, -0.07));
      }
    if (city === 'sf') polygon(floor(q, q + 0.32, -HALF_ROAD, HALF_ROAD, z), mix(palette.obstacle, 0.35));
  }
}

/** Length of one slice of the hill. */
const SLICE = 1.75;

/** Downhill: terrain, street, houses and obstacles slice by slice from the farthest, so a crest hides what is behind it. */
function drawHill(from: number, to: number, obstacle: (o: Obstacle) => void) {
  const { landscape } = viewport;
  const g = app.run;
  const { palette, city } = g.spot;
  const all = [...g.obstacles, ...g.sides];
  const first = Math.floor(from / SLICE);
  const last = Math.ceil(to / SLICE);
  const far = -45;

  const ground = (k: number) => {
    const q = k * SLICE;
    const end = q + SLICE + 0.02;
    const crossing = isCrossing(q + 0.8);
    const shade = crossing ? 0 : -0.08;
    const strip = (y0: number, y1: number, color: string) => sealed(floor(q, end, y0, y1, 0), color);
    strip(far, 45, mix(palette.walk, shade));
    if (crossing && q > 7) strip(far, 45, mix(palette.road, -0.2));
    else strip(HALF_ROAD, 3.75, mix(palette.road, -0.3 + shade));
    strip(-HALF_ROAD, HALF_ROAD, mix(palette.road, crossing ? 0.12 : shade * 0.6));
    if (!crossing && k % 2 === 0) polygon(floor(q, q + 0.3, -HALF_ROAD, HALF_ROAD, 0), mix(palette.obstacle, 0.4));
    /* zebra crossing */
    if (crossing && q > 7) for (let y = -1.3; y < 1.4; y += 0.65) strip(y, y + 0.3, mix(palette.road, -0.2));
    /* cable car tracks */
    for (const y of [2.2, 3]) line([q, y, 0.01], [end, y, 0.01], mix(palette.road, -0.5), landscape ? 2 : 1.5);
    for (const o of all) if (o.x > q && o.x < q + 30) drawRunUp(o, palette, q, q + SLICE);
  };
  const houses = (k: number, side: 1 | -1) => {
    const q = k * SLICE;
    if (q % LOT === 0 && !isCrossing(q + 3)) drawLot(q / LOT, side, palette, city);
  };
  const things = (k: number) => {
    const q = k * SLICE;
    if (g.cableCarX >= q && g.cableCarX < q + SLICE) drawCableCar(g.cableCarX);
    for (const o of all) if (o.x >= q && o.x < q + SLICE) obstacle(o);
  };

  for (let k = last; k >= first - 3; k--) {
    ground(k);
    houses(k, 1);
    /* in landscape the camera stands there */
    if (!landscape) houses(k, -1);
    things(k);
  }
}

/** Chequered line. */
function drawFinishLine() {
  const g = app.run;
  if (!Number.isFinite(g.length) || (g.heights && g.length >= g.cameraX + 30)) return;
  const z = pavement(g.length);
  const size = 0.4;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 2; j++) {
      const x = g.length + j * size;
      const y = -HALF_ROAD + i * size;
      polygon(floor(x, x + size, y, y + size, z), (i + j) % 2 ? g.spot.palette.mark : CREAM);
    }
}

/** The line left behind the board, broken where it slammed. */
function drawTrail() {
  const { path, spot } = app.run;
  let segment: Vec3[] = [];
  const flush = () => {
    if (segment.length > 1) polyline(segment, spot.palette.mark, 4);
    segment = [];
  };
  for (const p of path.slice(-140)) {
    if (p) segment.push([p[0], p[2], p[1] + 0.012]);
    else flush();
  }
  flush();
}

/** Splinters flying out from a pop or a stomp. */
function drawWave() {
  const { wave: w, spot } = app.run;
  if (!w) return;
  const u = w.time / 0.4;
  const radius = 0.3 + (1.1 + w.power) * (1 - (1 - u) * (1 - u));
  const thick = 0.3 * (1 - u);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    const at = (d: number, turn: number): Vec3 => [
      w.x + Math.cos(a + turn) * d,
      w.y + Math.sin(a + turn) * d,
      w.z + 0.02,
    ];
    polygon(
      [at(radius, -0.1), at(radius + thick * 2.2, 0), at(radius, 0.1), at(radius - thick * 0.6, 0)],
      spot.palette.mark,
    );
  }
}
