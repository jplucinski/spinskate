import { on } from '../core/events';
import { DEG } from '../core/math';
import { viewport } from '../core/viewport';
import { sensor } from '../input/sensor';
import { canvas } from '../render/canvas';
import { $ } from './dom';

const stage = $('#stage');
const MAX_DENSITY = 2.5;

/** The page's rotation: what the browser reports and what it really is. */
let page: { reported: number; wide: boolean; angle: number } | null = null;

function pageRotation() {
  const reported = screen.orientation?.angle ?? window.orientation ?? 0;
  const wide = innerWidth > innerHeight;
  if (page && page.reported === reported && page.wide !== wide) {
    /* some browsers rotate the page but do not report the new angle inside a frame: detect it from the proportions */
    const up = (angle: number) =>
      Math.sin(angle * DEG) * sensor.gravityPeak[0] + Math.cos(angle * DEG) * sensor.gravityPeak[1];
    const a = (page.angle + 90) % 360;
    const b = (page.angle + 270) % 360;
    page = { reported, wide, angle: up(a) >= up(b) ? a : b };
  } else if (!page || page.reported !== reported || page.wide !== wide) page = { reported, wide, angle: reported };
  return page.angle;
}

/** Turns the stage to face the player, whatever the browser did with the page. */
export function layout() {
  const rotation = pageRotation();
  const turn = ((((viewport.rotation ?? rotation) - rotation) % 360) + 360) % 360;
  const swapped = turn % 180 !== 0;
  const width = swapped ? innerHeight : innerWidth;
  const height = swapped ? innerWidth : innerHeight;
  viewport.width = width;
  viewport.height = height;
  viewport.landscape = width > height;
  viewport.rotation ??= rotation;

  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.style.transform = `translate(-50%,-50%) rotate(${turn}deg)`;
  stage.classList.toggle('landscape', viewport.landscape);
  const density = Math.min(devicePixelRatio || 1, MAX_DENSITY);
  canvas.width = width * density;
  canvas.height = height * density;
}

export function initLayout() {
  on('orientation', layout);
  addEventListener('resize', layout);
  screen.orientation?.addEventListener?.('change', layout);
  layout();
}
