import { SPOTS } from '../game/spots';
import { app } from '../game/state';
import { isLevel, SENSES, sensitivity } from '../input/sensitivity';

/* These names are in players' browsers already: changing them loses their records. */
const KEYS = { spot: 'npAt2', goofy: 'npGoofy', bests: 'npBests', sensitivity: 'npSense' };

/** Storage can be blocked (private mode, embedded page); the game then simply forgets. */
export function loadProgress() {
  try {
    const spot = Number(localStorage.getItem(KEYS.spot));
    if (Number.isInteger(spot) && SPOTS[spot]) app.spot = spot;
    app.stance = localStorage.getItem(KEYS.goofy) === '1' ? -1 : 1;
    const bests: unknown = JSON.parse(localStorage.getItem(KEYS.bests) ?? '{}');
    if (bests && typeof bests === 'object')
      for (const [i, score] of Object.entries(bests))
        if (SPOTS[Number(i)] && Number(score) > 0) app.bests[Number(i)] = Number(score);
    const levels = JSON.parse(localStorage.getItem(KEYS.sensitivity) ?? '{}');
    for (const sense of SENSES) if (isLevel(levels?.[sense])) sensitivity[sense] = levels[sense];
  } catch {}
}

export function saveProgress() {
  try {
    localStorage.setItem(KEYS.spot, String(app.spot));
    localStorage.setItem(KEYS.goofy, app.stance < 0 ? '1' : '0');
    localStorage.setItem(KEYS.bests, JSON.stringify(app.bests));
    localStorage.setItem(KEYS.sensitivity, JSON.stringify(sensitivity));
  } catch {}
}
