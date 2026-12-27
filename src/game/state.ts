import { emit } from '../core/events';
import type { Vec3 } from '../core/vector';
import { buildCourse, hillHeight, type Obstacle, pavementAt, SIDE_LINE, speedOn } from './course';
import { SPOTS, type Spot } from './spots';
import type { Lane, Side, Stance } from './tricks';

export type Mode = 'menu' | 'tune' | 'pause' | 'count' | 'run' | 'end';

/** The trick in the air. Angles in radians, times in seconds. */
export interface Trick {
  name: string;
  points: number;
  side: Side;
  scoop: number;
  flip: number;
  deep: boolean;
  /** time since the pop, then since the flick */
  time: number;
  /** popped, the flick has not come yet */
  waiting: boolean;
  duration: number;
  flipTime: number;
  spinTime: number;
  /** where the board was when the flick came */
  rollFrom: number;
  yawFrom: number;
  /** where the board is drawn now */
  roll: number;
  yaw: number;
  /** a 360 flip: slow motion, ribbon, double catch */
  big: boolean;
  caught: boolean;
  halfTurns: number;
  /** what was too slow, if anything */
  slow: '' | 'Flick faster' | 'Spin faster' | 'Stomp the landing';
  stomped: boolean;
}

export interface ScoredTrick {
  name: string;
  points: number;
}

/** One ride down a spot. x = along the line, y = across it, z = up. */
export interface Run {
  spot: Spot;
  index: number;
  obstacles: Obstacle[];
  sides: Obstacle[];
  heights: number[] | null;
  length: number;
  phase: 'roll' | 'air' | 'grind' | 'bail';

  x: number;
  y: number;
  z: number;
  speedY: number;
  /** sideways acceleration */
  accelY: number;
  speedZ: number;
  /** where the steering is heading */
  targetY: number;

  trick: Trick | null;
  popX: number;
  airTime: number;
  sinceLanding: number;
  /** height won by popping off a crest */
  crest: number;
  /** stairs being jumped, how they were landed and the grace left after touchdown */
  drop: Obstacle | null;
  stomp: number;
  stompWait: number;
  stompCue: boolean;

  grindOn: Obstacle | null;
  /** which part of a table the board is on */
  lane: Lane;
  pose: string | null;
  candidatePose: string | null;
  poseTime: number;
  poseHeld: number;
  grind: ScoredTrick | null;
  grindTick: number;

  manual: ScoredTrick | null;
  manualTime: number;
  flatTime: number;
  /** how long the phone has been tilted too far */
  tiltedTime: number;

  combo: ScoredTrick[];
  used: Record<string, number>;
  score: number;
  bails: number;
  bailTime: number;
  bailRoll: number;
  bailYaw: number;
  respawnX: number;

  training: { step: number; hits: number } | null;
  /** counts down to the end once the last training trick is done */
  finishIn: number;
  endedAt: number;
  /** last obstacle the demo rider popped at */
  botPoppedAt: Obstacle | null;

  path: (Vec3 | null)[];
  messageAge: number;

  /* only for the eye */
  cameraX: number;
  cameraZ: number;
  cableCarX: number;
  hitStop: number;
  punch: number;
  slowMotion: number;
  wave: { x: number; y: number; z: number; time: number; power: number } | null;
  ribbon: [Vec3, Vec3][] | null;
  /** the last touchdown: how long ago and how hard, 0-1 */
  impact: { time: number; power: number };
  slideYaw: number;
  /** the point of the board that lies on the edge in a grind, and how much of it is there yet, 0-1 */
  contact: { x: number; h: number; share: number };
  /** what is left of the jump between two phases of the ride; springs back to zero */
  settle: { phase: string; time: number; shown: number[]; off: number[]; speed: number[] };
  /** the stairs being rolled down without an ollie, and the step reached */
  steps: Obstacle | null;
  lastStep: number;
  /** the last small gap rolled over */
  rattled: Obstacle | null;
  /** the deck leaning over its wheels, radians */
  lean: number;
}

function createRun(index: number): Run {
  const spot = SPOTS[index];
  return {
    spot,
    index,
    ...buildCourse(spot),
    phase: 'roll',
    x: 0,
    y: 0,
    z: 0,
    speedY: 0,
    accelY: 0,
    speedZ: 0,
    targetY: 0,
    trick: null,
    popX: 0,
    airTime: 0,
    sinceLanding: 9,
    crest: 0,
    drop: null,
    stomp: 0,
    stompWait: 0,
    stompCue: false,
    grindOn: null,
    lane: 0,
    pose: '0,0',
    candidatePose: null,
    poseTime: 0,
    poseHeld: 0,
    grind: null,
    grindTick: 0,
    manual: null,
    manualTime: 0,
    flatTime: 0,
    tiltedTime: 0,
    combo: [],
    used: {},
    score: 0,
    bails: 0,
    bailTime: 0,
    bailRoll: 0,
    bailYaw: 0,
    respawnX: 0,
    training: spot.training ? { step: 0, hits: 0 } : null,
    finishIn: 0,
    endedAt: 0,
    botPoppedAt: null,
    path: [[0, 0, 0]],
    messageAge: 0,
    cameraX: 0,
    cameraZ: 0,
    cableCarX: 46,
    hitStop: 0,
    punch: 0,
    slowMotion: 0,
    wave: null,
    ribbon: null,
    impact: { time: 9, power: 0 },
    slideYaw: 0,
    contact: { x: 0, h: 0, share: 0 },
    settle: { phase: '', time: 0, shown: [0, 0, 0, 0], off: [0, 0, 0, 0], speed: [0, 0, 0, 0] },
    steps: null,
    lastStep: -1,
    rattled: null,
    lean: 0,
  };
}

/** The one mutable state of the app. `run` is replaced on every start, so read it fresh in each function. */
export const app = {
  mode: 'menu' as Mode,
  /** the demo rider is on the board, not the player */
  demo: true,
  spot: 0,
  stance: 1 as Stance,
  bests: {} as Record<number, number>,
  time: 0,
  run: createRun(0),
};

export function startRun(index = app.spot) {
  app.run = createRun(index);
  emit('theme', app.run.spot.palette);
}

/* The current run's track */
export const hillAt = (x: number) => hillHeight(app.run.heights, x);
export const speedAt = (x: number) => speedOn(app.run.spot, app.run.heights, x);
export const pavement = (x: number) => pavementAt(app.run.obstacles, x);
export const obstacleAt = (x: number) => app.run.obstacles.find((o) => x >= o.x && x <= o.end);
/** The ledge or rail on a side of the pavement that a board at `y` is in line with. */
export const sideAt = (x: number, y: number) =>
  app.run.sides.find((o) => x >= o.x && x <= o.end && Math.abs(y - o.y) < 0.35);
export const nextObstacle = () => app.run.obstacles.find((o) => o.end > app.run.x);

/** Not worth getting onto a curb this close to its end, metres. */
export const LAST_SLAPPY = 2;

/** Closer to a side than this, the steering goes for what stands there. */
export const TO_SIDE = SIDE_LINE * 0.6;

/** The ledge and the rail on the sides, while they are what comes next. */
export function sidesAhead(): Obstacle[] {
  const g = app.run;
  if (g.phase === 'grind') return g.grindOn?.side ? [g.grindOn] : [];
  const next = nextObstacle()?.x ?? Number.POSITIVE_INFINITY;
  /* a curb can still be turned into while riding along it */
  return g.sides.filter((o) => (o.kind === 'curb' ? o.end - LAST_SLAPPY : o.x) > g.x && o.x < next).slice(0, 2);
}

/** The one of them the board is steering for. */
export const chosenSide = () => sidesAhead().find((o) => app.run.targetY * o.side > TO_SIDE);

/** The trick being asked for right now. */
export function wantedTrick(): string | undefined {
  const { training, spot } = app.run;
  if (sidesAhead().length) return chosenSide()?.kind === 'curb' || !chosenSide() ? undefined : 'Ollie';
  return training ? spot.training?.[training.step] : nextObstacle()?.want;
}
