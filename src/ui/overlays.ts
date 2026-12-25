import { clamp } from '../core/math';
import { SPOTS } from '../game/spots';
import { app } from '../game/state';
import { $, formatScore, show } from './dom';
import { countUp, pop } from './motion';

export const hud = $('#hud');
export const banner = $('#big');
export const results = $('#end');
const bannerTitle = $('#big b');
const bannerText = $('#big p');
const bannerButtons = $('#bigrow');
const ring = document.querySelector<SVGCircleElement>('#end .ring circle:last-child');

/** Length of the ring's outline. */
const RING = 113;

const stanceName = () => (app.stance > 0 ? 'regular' : 'goofy');

/** "Ready" or "Paused": waits for the phone to be laid flat. */
export function showPause(title: string) {
  banner.className = 'text';
  bannerTitle.textContent = title;
  bannerText.textContent = `Lay the phone flat to ride: ${app.run.spot.name}, ${stanceName()}.`;
  show(bannerButtons, true);
  show(banner, true);
}

export function showCountdown() {
  banner.className = '';
  bannerText.textContent = `${app.run.spot.name}, ${stanceName()}`;
  show(bannerButtons, false);
  show(banner, true);
}

export function setCountdown(seconds: number) {
  const digit = String(Math.max(1, seconds));
  if (bannerTitle.textContent === digit) return;
  bannerTitle.textContent = digit;
  pop(bannerTitle, 1.6);
}

export interface Results {
  passed: boolean;
  done: number;
  total: number;
  needed: number;
  isRecord: boolean;
  isLast: boolean;
}

export function showResults({ passed, done, total, needed, isRecord, isLast }: Results) {
  const g = app.run;
  const cleared = g.training ? 'Flat mastered' : isLast ? 'Last spot done' : `Cleared: ${g.spot.name}`;
  $('#end h2').textContent = passed ? cleared : `Try again: ${g.spot.name}`;
  const numbers: [string, string][] = [
    [formatScore(g.score), 'points'],
    [`${done} of ${total}`, g.training ? 'tricks' : 'tasks'],
    [String(g.bails), 'slams'],
    [formatScore(app.bests[g.index] ?? 0), isRecord ? 'new best' : 'best here'],
  ];
  $('#end .nums').replaceChildren(
    ...numbers.map(([value, label]) => {
      const cell = document.createElement('div');
      const strong = document.createElement('b');
      strong.textContent = value;
      cell.append(strong, label);
      return cell;
    }),
  );
  $('#end .go span').textContent = passed
    ? `Keep it flat. Next: ${SPOTS[app.spot].name}`
    : `You need ${needed} tasks. Keep it flat to retry.`;
  show(hud, false);
  show(results, true);
  const points = $('#end .nums b');
  countUp(points, g.score, formatScore);
  $('#end .nums div:last-child').classList.toggle('record', isRecord);
}

/** How long the phone has been held flat on the end screen, 0-1. */
export function setRing(share: number) {
  if (ring) ring.style.strokeDashoffset = String(RING * (1 - clamp(share, 0, 1)));
}
