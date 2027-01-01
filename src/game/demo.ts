import { lerp } from '../core/math';
import { sensor } from '../input/sensor';
import { FULL_TURN } from '../input/slide-turn';
import { farSide, isGrindable, laneAt, SIDE_LINE, TABLE_EDGE } from './course';
import { flick, pop } from './rider';
import { app, nextObstacle, speedAt } from './state';
import { type Gesture, gestureFor, laneFor, poseFor } from './tricks';

/** `across` is a slide of the phone, in a grind a turn: 1 = as far as it goes to the left. */
function moveTo(forward: number, across: number, k: number) {
  const g = app.run;
  if (g.phase !== 'roll' || g.sinceLanding < 0.9) sensor.twist *= 0.9;
  const grinding = g.phase === 'grind';
  sensor.forward = lerp(sensor.forward, forward, k);
  sensor.left = lerp(sensor.left, 0, k);
  sensor.turn = lerp(sensor.turn, grinding ? across * FULL_TURN : 0, k);
  sensor.slide = lerp(sensor.slide, grinding ? 0 : across, k);
}

function windUp(q: Gesture, press: number) {
  sensor.twist = lerp(sensor.twist, -q.scoop * (q.deep ? 1.1 : 0.6), 0.08);
  moveTo(-q.side * press, 0, 0.15);
}

function doTrick(q: Gesture) {
  pop(q.side, q.scoop, q.deep);
  flick(q.flip);
}

/** The demo rider behind the menu: does every trick asked for, moving the board the way a player would. */
export function demoRider() {
  const g = app.run;
  const lesson = g.training && g.spot.training?.[g.training.step];
  if (lesson) return practise(gestureFor(lesson, app.stance));

  if (g.phase === 'grind' && g.grindOn?.kind === 'curb') return moveTo(Math.sin(g.x * 0.45) * 0.4, 0, 0.1);
  const curb = g.sides.find((c) => c.kind === 'curb' && c.side > 0 && c.x < g.x + 4 && c.end > g.x);
  if (curb && g.phase === 'roll') g.targetY = g.x < curb.end - 6 ? SIDE_LINE : 0;
  const o = nextObstacle();
  if (!o) return moveTo(0, 0, 0.15);
  const toGrind = isGrindable(o);
  if (o.kind === 'table') g.targetY = laneFor(o.want, app.stance) * TABLE_EDGE;
  if (toGrind && g.phase === 'grind') {
    const [forward, turn] = poseFor(o.want, farSide(o, laneAt(g.y)));
    return moveTo(forward * 0.4, turn, 0.3);
  }
  const q = gestureFor(toGrind ? 'Ollie' : o.want, app.stance);
  const away = (o.x - g.x) / speedAt(g.x);
  if (g.phase === 'roll' && away > 0 && away < 1) {
    if (away > (toGrind ? 0.33 : 0.3)) return windUp(q, 0.38);
    if (g.botPoppedAt !== o) {
      g.botPoppedAt = o;
      doTrick(q);
    }
  }
  /* `doTrick` may have changed the phase */
  const { phase, airTime, trick } = app.run;
  if (phase === 'air' && airTime < 0.14 && trick) return moveTo(trick.side * 0.35, trick.flip * 0.4, 0.35);
  moveTo(0, 0, 0.15);
}

function practise(q: Gesture) {
  const g = app.run;
  if (g.phase === 'air') return g.airTime < 0.14 ? moveTo(q.side * 0.35, q.flip * 0.4, 0.35) : moveTo(0, 0, 0.15);
  if (g.sinceLanding < 0.9) {
    g.targetY = Math.sin(g.x * 0.35) * 0.7;
    return moveTo(0, 0, 0.1);
  }
  if (g.sinceLanding < 1.7) return windUp(q, 0.36);
  doTrick(q);
}
