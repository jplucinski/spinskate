import { clamp, DEG, ease, lerp, TAU } from '../core/math';
import type { Vec2, Vec3 } from '../core/vector';
import { viewport } from '../core/viewport';
import { livePose, type PhonePose, type TuningStep, tuning } from '../input/tuning';
import { $ } from './dom';

/** Two phones on the calibration screen: one shows the movement, the other copies the player's hands. */

type Step = Exclude<TuningStep, 'done'>;

/** One loop of the example, in seconds. */
const LOOP = 2.4;
const LEVEL: PhonePose = { forward: 0, left: 0, slide: 0, yaw: 0, height: 0 };

/** Moves from a to b between two moments. */
const move = (t: number, from: number, to: number, a: number, b: number) => {
  const u = clamp((t - from) / (to - from), 0, 1);
  return lerp(a, b, u * u * (3 - 2 * u));
};

const EXAMPLES: Record<Step, { pose: (t: number) => Partial<PhonePose>; says: [from: number, text: string][] }> = {
  flat: {
    pose: (t) => ({ forward: move(t, 0.3, 1, -0.85, 0) }),
    says: [
      [0, 'Lower it'],
      [1, 'Hold still'],
    ],
  },
  tilt: {
    pose: (t) => ({
      forward:
        t < 1.1 ? move(t, 0.2, 0.6, 0, -0.42) : t < 1.5 ? move(t, 1.1, 1.28, -0.42, 0.3) : move(t, 1.5, 1.8, 0.3, 0),
    }),
    says: [
      [0, 'Tail down'],
      [1.05, 'Flick!'],
      [1.6, 'Level'],
    ],
  },
  slide: {
    pose: (t) => ({ slide: t < 1.2 ? move(t, 0.5, 0.72, 0, 0.55) : move(t, 1.4, 2.1, 0.55, 0) }),
    says: [
      [0, 'Ready'],
      [0.45, 'Slide and stop!'],
      [1.4, 'Back slowly'],
    ],
  },
  spin: {
    pose: (t) => ({ yaw: t < 1.2 ? move(t, 0.5, 0.75, 0, 45 * DEG) : move(t, 1.4, 2.1, 45 * DEG, 0) }),
    says: [
      [0, 'Ready'],
      [0.45, 'Turn!'],
      [1.4, 'Back slowly'],
    ],
  },
  stomp: {
    pose: (t) => ({ height: t < 0.62 ? move(t, 0.5, 0.62, 0, -0.35) : move(t, 0.62, 0.8, -0.35, 0) }),
    says: [
      [0, 'Ready'],
      [0.45, 'Down-up!'],
      [1.1, 'Hold still'],
    ],
  },
};

const canvas = $<HTMLCanvasElement>('#guide');
const ctx = canvas.getContext('2d');

let time = 0;
let shownStep: TuningStep = 'done';
let shownCount = 0;
/** 1 right after a movement was counted */
let flash = 0;
let live: PhonePose = { ...LEVEL };

interface View {
  x: number;
  y: number;
  /** pixels per half a phone */
  size: number;
}

/** Seen from behind and above, as the player sees their own phone. */
function project([forward, left, up]: Vec3, { x, y, size }: View): Vec2 {
  const [sin, cos] = [Math.sin(48 * DEG), Math.cos(48 * DEG)];
  const depth = 1 + (forward * cos - up * sin) * 0.16;
  return [x - (left * size) / depth, y - ((forward * sin + up * cos) * size) / depth];
}

function fill(points: Vec2[], color: string, alpha = 1) {
  if (!ctx) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const p of points) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Rounded rectangle, forward and left of the middle. */
function outline(length: number, width: number, radius: number): Vec2[] {
  const corners: Vec2[] = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  return corners.flatMap(([f, l], c) =>
    Array.from({ length: 5 }, (_, i): Vec2 => {
      const a = ((c + i / 4) * TAU) / 4;
      return [f * (length - radius) + radius * Math.cos(a), l * (width - radius) + radius * Math.sin(a)];
    }),
  );
}

function drawPhone(pose: PhonePose, view: View, colors: { body: string; edge: string; face: string }) {
  const [length, width] = viewport.landscape ? [0.52, 1] : [1, 0.52];
  const pitch = Math.asin(clamp(-pose.forward, -0.98, 0.98));
  const roll = Math.asin(clamp(-pose.left, -0.98, 0.98));
  const [cp, sp, cr, sr, cy, sy] = [pitch, roll, pose.yaw].flatMap((a) => [Math.cos(a), Math.sin(a)]);
  const at = (f: number, l: number, h: number) => {
    const l1 = l * cr - h * sr;
    const h1 = l * sr + h * cr;
    const f1 = f * cp - h1 * sp;
    return project([f1 * cy - l1 * sy, f1 * sy + l1 * cy + pose.slide, f * sp + h1 * cp + pose.height], view);
  };
  const shape = outline(length, width, 0.14);
  const layer = (h: number) => shape.map(([f, l]) => at(f, l, h));

  /* shadow */
  fill(
    shape.map(([f, l]) => project([f * cp * cy - l * sy, f * cp * sy + l * cy + pose.slide, -0.5], view)),
    colors.body,
    0.16,
  );
  const [top, bottom] = [layer(0.05), layer(-0.05)];
  const area = top.reduce((sum, [x, y], i) => {
    const [nx, ny] = top[(i + 1) % top.length];
    return sum + x * ny - nx * y;
  }, 0);
  const screenUp = area < 0;
  fill(screenUp ? bottom : top, colors.edge);
  for (let i = 0; i < shape.length; i++) {
    const j = (i + 1) % shape.length;
    fill([top[i], top[j], bottom[j], bottom[i]], colors.edge);
  }
  fill(screenUp ? top : bottom, colors.body);
  if (!screenUp) return;
  fill(
    outline(length - 0.07, width - 0.07, 0.09).map(([f, l]) => at(f, l, 0.05)),
    colors.face,
  );
  /* which way the board rolls */
  fill(
    [
      [length * 0.68, 0],
      [length * 0.2, 0.13],
      [length * 0.2, -0.13],
    ].map(([f, l]) => at(f, l, 0.05)),
    colors.body,
  );
}

function arrow(points: Vec3[], view: View, color: string) {
  if (!ctx) return;
  const p = points.map((q) => project(q, view));
  const [x, y] = p[p.length - 1];
  const [px, py] = p[p.length - 2];
  const angle = Math.atan2(y - py, x - px);
  const head = view.size * 0.2;
  ctx.strokeStyle = color;
  ctx.lineWidth = view.size * 0.085;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const q of p) ctx.lineTo(...q);
  ctx.stroke();
  fill(
    [0, 2.35, -2.35].map((a) => [x + Math.cos(angle + a) * head, y + Math.sin(angle + a) * head]),
    color,
  );
}

function drawArrow(step: Step, view: View, color: string) {
  const side = viewport.landscape ? 1.3 : 0.85;
  const ahead = viewport.landscape ? 0.52 : 1;
  const curve = (at: (u: number) => Vec3) => Array.from({ length: 12 }, (_, i) => at(i / 11));
  if (step === 'tilt')
    arrow(
      curve((u) => [lerp(-ahead, ahead * 0.8, u), -side, 0.45 * Math.sin(u * Math.PI)]),
      view,
      color,
    );
  if (step === 'slide')
    arrow(
      [
        [-ahead - 0.3, -0.5, 0],
        [-ahead - 0.3, 0.7, 0],
      ],
      view,
      color,
    );
  if (step === 'spin') {
    const r = 1.25;
    arrow(
      curve((u) => [r * Math.cos(-0.45 + u), r * Math.sin(-0.45 + u), 0]),
      view,
      color,
    );
  }
  if (step === 'stomp')
    arrow(
      [
        [0, -side - 0.1, 0.5],
        [0, -side - 0.1, -0.3],
      ],
      view,
      color,
    );
}

function label(text: string, x: number, y: number, size: number, color: string) {
  if (!ctx) return;
  ctx.fillStyle = color;
  ctx.font = `800 ${size}px "Archivo Variable", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawGuide(dt: number) {
  const { step, sizes } = tuning;
  if (!ctx || step === 'done') return;
  if (step !== shownStep) {
    time = 0;
    /* the last movement of a step moves on to the next one */
    if (shownStep !== 'done' && shownStep !== 'flat') flash = 1;
    shownStep = step;
    shownCount = 0;
  }
  if (sizes.length > shownCount) flash = 1;
  shownCount = sizes.length;
  time += dt;
  flash = Math.max(0, flash - dt / 0.5);

  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const density = Math.min(devicePixelRatio || 1, 2.5);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const { style } = document.documentElement;
  const [ink, paper, hot] = ['--line', '--bg', '--hot'].map((name) => style.getPropertyValue(name));
  /* one above the other on a tall screen, side by side on a wide one */
  const stacked = height > width;
  const cell = stacked ? { width, height: height / 2 } : { width: width / 2, height };
  const size = Math.min(cell.width / (viewport.landscape ? 3.5 : 3), (cell.height - 34) / 2.5);
  const place = (n: number): View => ({
    x: cell.width * (stacked ? 0.5 : n + 0.5),
    y: (stacked ? cell.height * n : 0) + (cell.height - 24) / 2,
    size,
  });
  const captionSize = Math.min(20, cell.width / 8.5);
  const caption = (view: View, text: string, color: string) =>
    label(text, view.x, view.y + (cell.height - 24) / 2 + 8, captionSize, color);

  const example = EXAMPLES[step];
  const t = time % LOOP;
  const guide = place(0);
  drawArrow(step, guide, hot);
  drawPhone({ ...LEVEL, ...example.pose(t) }, guide, { body: ink, edge: hot, face: paper });
  const says = example.says.findLast(([from]) => t >= from)?.[1] ?? '';

  const target = livePose();
  const k = ease(dt, 0.03);
  for (const key of Object.keys(live) as (keyof PhonePose)[]) live[key] = lerp(live[key], target[key], k);
  const own = place(1);
  const counted = flash > 0;
  drawPhone(live, own, { body: ink, edge: ink, face: counted ? hot : paper });
  caption(guide, says, hot);
  caption(own, counted ? 'Got it!' : 'You', counted ? hot : ink);
}

export function resetGuide() {
  shownStep = 'done';
  flash = 0;
  live = { ...LEVEL };
}
