import './styles/fonts.css';
import './styles/base.css';
import './styles/hud.css';
import './styles/screens.css';
import './styles/motion.css';
import { initHaptics } from './audio/haptics';
import { initSounds, updateRolling } from './audio/sounds';
import { clamp, ease, lerp } from './core/math';
import { advance, initFlow } from './flow';
import { app, pavement, startRun } from './game/state';
import { initSensors } from './platform/motion-access';
import { loadProgress } from './platform/storage';
import { drawScene } from './render/scene';
import { initHud, updateHud } from './ui/hud';
import { initLayout } from './ui/layout';
import { initTheme } from './ui/theme';

/** Longest step: after a stall the game slows down instead of jumping. */
const MAX_STEP = 0.05;

function followRider(dt: number) {
  const g = app.run;
  const away = g.x - g.cameraX;
  /* after a slam the rider gets up in front of the obstacle: glide back there */
  const gliding = g.phase === 'bail' || (g.sinceLanding < 1 && Math.abs(away) > 1);
  g.cameraX = Math.abs(away) > 0.02 ? lerp(g.cameraX, g.x, ease(dt, 1 / (gliding ? 7 : 22))) : g.x;
  g.cameraZ = lerp(g.cameraZ, pavement(g.cameraX), ease(dt, 1 / 6));
}

let last = 0;

function frame(ms: number) {
  const dt = clamp(ms / 1000 - last, 0, MAX_STEP);
  last = ms / 1000;
  app.time += dt;
  advance(dt);
  followRider(dt);
  if (app.mode === 'run' || app.mode === 'count') updateHud();
  updateRolling();
  drawScene();
  requestAnimationFrame(frame);
}

loadProgress();
initTheme();
initHud();
initSounds();
initHaptics();
initFlow();
initSensors();
startRun();
initLayout();
requestAnimationFrame((ms) => {
  last = ms / 1000;
  frame(ms);
});

/* Doors for the browser tests, opened only by the address */
if (location.hash === '#test') void import('./debug').then(({ exposeInternals }) => exposeInternals());
