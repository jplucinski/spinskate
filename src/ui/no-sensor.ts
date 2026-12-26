import { isIOS, type MotionAnswer } from '../platform/motion-access';
import { $, show } from './dom';

/** Shown when there is no motion data: why, what to do about it, and a button to ask again. */
const screen = $('#nosensor');
const title = $('#nosensor h2');
const text = $('#nosensor p');
const steps = $('#nosensor ol');
const askAgain = $<HTMLButtonElement>('#askagain');

type Problem = Exclude<MotionAnswer, 'ready'>;

const REASONS: Record<Problem, [title: string, text: string]> = {
  refused: ['Motion is off', 'The game needs the motion sensor. Ask again and choose Allow.'],
  blocked: ['Motion is blocked', 'The browser remembers a No and does not ask any more. To turn motion on:'],
  unavailable: ['No motion here', 'This app does not share the motion sensor. Open the game in Safari or Chrome.'],
  silent: ['No sensor data', 'Motion may be turned off for this page. Ask again, or check:'],
};

function stepsFor(problem: Problem) {
  if (navigator.maxTouchPoints === 0) return ['Open this page on a phone. A computer has no motion sensor.'];
  if (problem === 'refused' || problem === 'unavailable') return [];
  if (isIOS())
    return ['Close Safari completely: swipe it away in the app switcher.', 'Open the game again and choose Allow.'];
  return ['In Chrome open Settings, Site settings, Motion sensors.', 'Allow them, then come back and ask again.'];
}

let retry: () => void = () => {};
let back: () => void = () => {};

/** `onAsk` runs from the tap, as iOS requires. */
export function showNoSensor(problem: Problem, onAsk: () => void, onBack: () => void) {
  [title.textContent, text.textContent] = REASONS[problem];
  steps.replaceChildren(
    ...stepsFor(problem).map((step) => {
      const item = document.createElement('li');
      item.textContent = step;
      return item;
    }),
  );
  askAgain.disabled = false;
  retry = onAsk;
  back = onBack;
  show(screen, true);
}

export const hideNoSensor = () => show(screen, false);

askAgain.onclick = () => {
  askAgain.disabled = true;
  retry();
};
$('#nosensorback').onclick = () => {
  hideNoSensor();
  back();
};
