import { on } from '../core/events';
import { clamp } from '../core/math';
import { currentGoal, directionName, reachableTrick } from '../game/coach';
import { laneAt, type Obstacle } from '../game/course';
import { comboPoints } from '../game/rider';
import { app, chosenSide, nextObstacle, sidesAhead } from '../game/state';
import { fitsLane, type Gesture, isManual } from '../game/tricks';
import { sensor } from '../input/sensor';
import { $, formatScore } from './dom';
import { pop, shake } from './motion';

const score = $('#score b');
const combo = $('#score span');
const hint = $('#hint b');
const hintDetail = $('#hint span');
const message = $('#pop');
const messageTitle = $('#pop b');
const messageDetail = $('#pop span');
const progress = $('#bar i');

const MESSAGE_TIME = 1.5;

export function initHud() {
  on('message', ({ title, detail, tone }) => {
    /* the same trick going on, from the flick to the landing, does not jump in again */
    const isNew = title !== messageTitle.textContent || message.classList.contains('gone');
    if (title && tone === 'slam') shake(messageTitle);
    else if (title && (isNew || tone === 'clean')) pop(messageTitle, tone === 'clean' ? 1.3 : 0.7);
    if (detail && detail !== messageDetail.textContent) pop(messageDetail, 0.8);
    message.classList.toggle('gone', !title);
    messageTitle.textContent = title;
    messageDetail.textContent = detail;
  });
}

function describe({ side, scoop, flip, deep }: Gesture) {
  const end = side > 0 ? 'tail' : 'nose';
  if (scoop && sensor.gyro !== false) {
    const spin = `tap ${end} + spin ${deep ? 'far ' : ''}${directionName(-scoop)}`;
    return flip ? `${spin}, then slide ${directionName(flip)}` : spin;
  }
  const press = scoop ? `${end}, slide ${deep ? 'hard ' : ''}${directionName(scoop)}` : end;
  return `${press}, flick ${flip ? `+ slide ${directionName(flip)}` : side > 0 ? 'forward' : 'back'}`;
}

/** How to hold the phone in a grind. */
function describePose(forward: number, turn: number) {
  const press = forward ? `press the ${forward > 0 ? 'nose' : 'tail'}` : '';
  const across = turn ? `${sensor.gyro === false ? 'lean' : 'turn it'} ${directionName(turn)}` : '';
  return [press, across].filter(Boolean).join(', ') || 'hold it flat and straight';
}

function grindPlace(o?: Obstacle) {
  if (o?.kind === 'rail') return 'rail';
  return o?.kind === 'table' ? 'table' : 'ledge';
}

function currentHint(): [title: string, detail: string] {
  const g = app.run;
  if (g.phase === 'air' && g.drop) return ['Stomp', 'quick down-up to land'];
  const sides = sidesAhead();
  if (sides.length) {
    const chosen = chosenSide();
    const [{ kind }] = sides;
    if (g.phase === 'grind')
      return ['Press or turn', kind === 'curb' ? 'to grind or slide, lean away to drop off' : 'any grind or slide'];
    if (kind === 'curb') return ['Slappy', 'turn into a curb, no ollie'];
    if (chosen) return [`Ollie to ${grindPlace(chosen)}`, 'then any grind or slide'];
    const [left, right] = sides.map(grindPlace);
    return ['Extra points', `${left} on the left, ${right} on the right`];
  }
  const want = reachableTrick();
  const goal = currentGoal();
  if (!want || !goal) return [g.training ? 'All done' : 'Finish', ''];
  if (goal.kind === 'pose') return [want, describePose(goal.forward, goal.turn)];
  const o = nextObstacle();
  if (o?.kind === 'table' && !fitsLane(want, laneAt(g.targetY))) {
    return isManual(want)
      ? ['Steer to the middle', `of the table, then ${want}`]
      : ['Steer left or right', `to an edge of the table, then ${want}`];
  }
  if (goal.toGrind) return [`Ollie to ${grindPlace(o)}`, `then ${want}`];
  const stomp = o?.kind === 'stairs' ? ', then stomp' : '';
  const count = g.training ? ` (${g.training.hits} of 2)` : '';
  return [want, describe(goal.gesture) + stomp + count];
}

/** Called every frame while riding. */
export function updateHud() {
  const g = app.run;
  score.textContent = formatScore(g.score);
  const points = g.combo.length ? comboPoints() : 0;
  combo.textContent = points ? `+${points} (×${g.combo.length})` : g.spot.name;
  if (g.messageAge >= MESSAGE_TIME) message.classList.add('gone');

  const lessons = g.spot.training?.length ?? 1;
  const done = g.training ? (g.training.step + g.training.hits / 2) / lessons : clamp(g.x / g.length, 0, 1);
  progress.style.width = `${done * 100}%`;
  [hint.textContent, hintDetail.textContent] = currentHint();
}
