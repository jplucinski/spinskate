import { sensor } from '../input/sensor';
import { isGrindable, laneAt } from './course';
import { app, chosenSide, nextObstacle, sidesAhead, type Trick, wantedTrick } from './state';
import { fitsLane, type Gesture, gestureFor, isManual, poseFor } from './tricks';

export const directionName = (v: number) => (v > 0 ? 'left' : v < 0 ? 'right' : 'straight');

/** Flatground coach: says what to change in the gesture. */
export function coach(want: string, t: Trick) {
  const q = gestureFor(want, app.stance);
  const spins = sensor.gyro !== false;
  if (q.side !== t.side) return q.side > 0 ? 'Start from the tail' : 'Start from the nose';
  if (q.scoop !== t.scoop) {
    if (spins) return q.scoop ? `Spin the phone ${directionName(-q.scoop)}` : 'Do not spin the phone';
    return q.scoop ? `On the tail, slide ${directionName(q.scoop)}` : 'Do not slide on the tail';
  }
  if (q.flip !== t.flip)
    return q.flip ? `Slide with the flick, ${directionName(q.flip)}` : 'Flick straight, no sliding';
  if (spins) return q.deep ? 'Spin further' : 'Spin less';
  return q.deep ? 'Slide harder on the tail' : 'Slide softer on the tail';
}

/** What to show the player now: a pose to hold on the rail, or a gesture to make. */
export type Goal =
  { kind: 'pose'; forward: number; left: number } | { kind: 'gesture'; gesture: Gesture; toGrind: boolean };

/** The trick asked for or, in the wrong lane of a table, the nearest thing that works there. */
export function reachableTrick() {
  const want = wantedTrick();
  const g = app.run;
  if (!want || g.phase === 'roll' || sidesAhead().length || nextObstacle()?.kind !== 'table') return want;
  const lane = laneAt(g.y);
  if (fitsLane(want, lane, app.stance)) return want;
  if (!lane) return 'Manual';
  return isManual(want) ? '5-0' : want === 'Salad' ? 'Suski' : 'Salad';
}

export function currentGoal(): Goal | null {
  if (sidesAhead().length) {
    const chosen = chosenSide();
    if (!chosen || chosen.kind === 'curb' || app.run.phase !== 'roll') return null;
    return { kind: 'gesture', gesture: gestureFor('Ollie', app.stance), toGrind: true };
  }
  const want = reachableTrick();
  if (!want) return null;
  const o = nextObstacle();
  const toGrind = !!o && isGrindable(o);
  if (toGrind && app.run.phase !== 'roll') {
    const [forward, left] = poseFor(want, app.stance);
    return { kind: 'pose', forward, left };
  }
  return { kind: 'gesture', gesture: gestureFor(toGrind ? 'Ollie' : want, app.stance), toGrind };
}
