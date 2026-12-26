import { unlockAudio } from './audio/engine';
import { on } from './core/events';
import { clamp, ease, lerp } from './core/math';
import { dot2 } from './core/vector';
import { demoRider } from './game/demo';
import { say, step } from './game/rider';
import { SPOTS } from './game/spots';
import { app, startRun } from './game/state';
import { boardAxes, calibrate, releaseFeet, resetPose, sensor } from './input/sensor';
import { slideDetector } from './input/slide';
import { startTuning, stopTuning, tuning } from './input/tuning';
import { requestMotion } from './platform/motion-access';
import { enterFullscreen, keepAwake } from './platform/screen';
import { saveProgress } from './platform/storage';
import { reloadIfStale, watchForUpdates } from './platform/updates';
import { $, $$, show } from './ui/dom';
import { initMenu, menu, showNotice, updateMenu } from './ui/menu';
import { banner, hud, results, setCountdown, setRing, showCountdown, showPause, showResults } from './ui/overlays';
import { hideSensitivity, initSensitivity, showSensitivity, showTuning, updateTuning } from './ui/sensitivity';

/* The way through the game: menu -> pause ("Ready") -> count -> run -> end -> count... */

const LAST_SPOT = SPOTS.length - 1;
/** seconds the phone has to lie flat or stand up to be understood */
const HOLD = { start: 1, next: 3, pause: 0.4 };
/** the end screen ignores the phone for this long */
const RESULTS_DELAY = 2.5;

let countdown = 0;
let tiltedFor = 0;

function toMenu() {
  app.mode = 'menu';
  app.demo = true;
  resetPose();
  show(hud, false);
  show(banner, false);
  show(results, false);
  showNotice(null);
  show(menu, true);
  startRun();
  say('');
  updateMenu();
  reloadIfStale();
}

const noSensorText = () =>
  navigator.maxTouchPoints > 0
    ? 'No sensor data. Open this page in Safari or Chrome, not in an app, and allow motion.'
    : 'Open this page on a phone. A computer has no motion sensor.';

async function play() {
  unlockAudio();
  showNotice(null);
  if (!(await requestMotion())) {
    showNotice(noSensorText());
    return;
  }
  void enterFullscreen();
  app.demo = false;
  resetPose();
  startRun();
  void keepAwake();
  say('');
  show(menu, false);
  pause('Ready');
}

async function tune() {
  unlockAudio();
  if (!(await requestMotion())) return showSensitivity(noSensorText());
  /* closed while the browser was asking for the sensor */
  if (app.mode !== 'menu') return;
  app.mode = 'tune';
  void keepAwake();
  startTuning();
  showTuning();
}

function endTuning(text = '') {
  stopTuning();
  saveProgress();
  app.mode = 'menu';
  showSensitivity(text);
}

function pause(title = 'Paused') {
  app.mode = 'pause';
  sensor.flatFor = 0;
  sensor.window = null;
  showPause(title);
}

function count() {
  calibrate();
  app.mode = 'count';
  countdown = 3;
  tiltedFor = 0;
  sensor.gyro ??= false;
  show(menu, false);
  show(results, false);
  show(hud, true);
  showCountdown();
}

function finish() {
  if (app.demo) return startRun();
  const g = app.run;
  app.mode = 'end';
  g.endedAt = app.time;
  sensor.flatFor = 0;

  const total = g.spot.training?.length ?? g.obstacles.length;
  const done = g.training ? total : g.obstacles.filter((o) => o.done).length;
  const needed = Math.ceil(total / 2);
  const passed = done >= needed;
  const isLast = g.index === LAST_SPOT;
  const isRecord = g.score > (app.bests[g.index] ?? 0);
  if (isRecord) app.bests[g.index] = g.score;
  if (passed) app.spot = isLast ? 1 : g.index + 1;
  saveProgress();
  showResults({ passed, done, total, needed, isRecord, isLast });
}

export function initFlow() {
  initMenu(play);
  $('#sensitivity').onclick = () => {
    show(menu, false);
    showSensitivity();
  };
  initSensitivity(
    tune,
    () => {
      hideSensitivity();
      show(menu, true);
    },
    () => endTuning(),
  );
  for (const b of $$('.tomenu')) b.onclick = toMenu;
  on('finish', finish);
  /* never in the middle of a ride */
  watchForUpdates(() => app.mode === 'menu');
  addEventListener('pointerdown', unlockAudio);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (!app.demo) void keepAwake();
    } else if (app.mode === 'run' && !app.demo) pause();
  });
}

/** One frame of the current mode; `dt` in seconds. */
export function advance(dt: number) {
  switch (app.mode) {
    case 'menu':
      demoRider();
      step(dt / 2);
      step(dt / 2);
      break;
    case 'tune':
      updateTuning(dt);
      if (tuning.step === 'done') endTuning('Done. These levels fit your hands.');
      break;
    case 'pause':
      if (sensor.flatFor > HOLD.start) count();
      break;
    case 'count':
      advanceCountdown(dt);
      break;
    case 'run':
      ride(dt);
      break;
    case 'end':
      waitForNext();
      break;
  }
}

function advanceCountdown(dt: number) {
  const shown = Math.ceil(countdown);
  countdown -= dt * 1.3;
  /* the count waits until the phone is flat; held at an angle for long, that angle becomes level */
  if (Math.hypot(sensor.forward, sensor.left) > 0.17) {
    countdown = Math.max(countdown, 1);
    tiltedFor += dt;
    if (tiltedFor > 4) {
      tiltedFor = 0;
      calibrate();
    }
  } else tiltedFor = 0;
  setCountdown(shown);
  if (countdown > 0) return;
  app.mode = 'run';
  show(banner, false);
  calibrate();
  releaseFeet();
  slideDetector.reset(dot2(sensor.gravity, boardAxes().left));
}

function ride(dt: number) {
  const g = app.run;
  /* a 360 flip slows the world down until the catch */
  const big = g.phase === 'air' && !!g.trick?.big && !g.trick.caught;
  g.slowMotion = lerp(g.slowMotion, big ? 1 : 0, ease(dt, 1 / (big ? 16 : 9)));
  const h = (dt * (1 - 0.42 * g.slowMotion)) / 2;
  step(h);
  if (isRiding()) step(h);
  if (isRiding() && sensor.uprightFor > HOLD.pause) pause();
}

/** Asked again after every step, because the step may end the run. */
const isRiding = () => app.mode === 'run';

/** The end screen: hold the phone flat to go on. */
function waitForNext() {
  const ready = app.time - app.run.endedAt > RESULTS_DELAY;
  if (!ready) sensor.flatFor = 0;
  const share = sensor.flatFor / HOLD.next;
  setRing(clamp(share, 0, 1));
  if (share < 1) return;
  startRun();
  count();
}
