import { SPOTS } from '../game/spots';
import { app, startRun } from '../game/state';
import { saveProgress } from '../platform/storage';
import { $, $$, formatScore, show } from './dom';

export const menu = $('#menu');
const howTo = $('#how');
const notice = $('#msg');
const play = $<HTMLButtonElement>('#play');
const stances = $$<HTMLButtonElement>('#stance button');

/** Spot cards in the colours of each spot; the one picked plays behind the menu. */
const cards = SPOTS.map(({ name, palette }, i) => {
  const card = document.createElement('button');
  const best = document.createElement('small');
  card.append(name, best);
  card.style.background = palette.sky;
  card.style.color = palette.ink;
  card.onclick = () => {
    app.spot = i;
    saveProgress();
    startRun();
    updateMenu();
  };
  return { card, best };
});

export function updateMenu() {
  cards.forEach(({ card, best }, i) => {
    card.setAttribute('aria-pressed', String(i === app.spot));
    best.textContent = app.bests[i] ? `Best ${formatScore(app.bests[i])}` : i ? '' : 'Learn the tricks';
  });
  for (const b of stances) b.setAttribute('aria-pressed', String(Number(b.dataset.stance) === app.stance));
}

export function showNotice(text: string | null) {
  notice.textContent = text;
  show(notice, text !== null);
}

export function initMenu(onPlay: () => Promise<void>) {
  $('#spots').append(...cards.map(({ card }) => card));
  for (const b of stances)
    b.onclick = () => {
      app.stance = b.dataset.stance === '-1' ? -1 : 1;
      saveProgress();
      updateMenu();
    };
  $('#howto').onclick = () => {
    show(menu, false);
    show(howTo, true);
  };
  $('#version').textContent = `Version ${__VERSION__} (${__COMMIT__})`;
  $('#back').onclick = () => {
    show(howTo, false);
    show(menu, true);
  };
  play.onclick = async () => {
    if (play.disabled) return;
    play.disabled = true;
    try {
      await onPlay();
    } finally {
      play.disabled = false;
    }
  };
  updateMenu();
}
