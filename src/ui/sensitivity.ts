import { changeLevel, GAINS, SENSES, type Sense, sensitivity } from '../input/sensitivity';
import { REPEATS, type TuningStep, tuning } from '../input/tuning';
import { saveProgress } from '../platform/storage';
import { $, show } from './dom';
import { drawGuide, resetGuide } from './guide';
import { pop } from './motion';

const screen = $('#sense');
const levels = $('#levels');
const notice = $('#sensemsg');
const tuneScreen = $('#tune');
const tuneTitle = $('#tune h2');
const tuneText = $('#tune p');
const tuneCount = $('#tune b');

const ROWS: Record<Sense, [name: string, use: string]> = {
  tilt: ['Tilt', 'ollies, grinds'],
  slide: ['Slide', 'flips, steering'],
  spin: ['Spin', 'shuvits, steering'],
  stomp: ['Stomp', 'landing off stairs'],
};

const STEPS: Record<Exclude<TuningStep, 'done'>, [title: string, text: string]> = {
  flat: ['Lay it flat', 'Hold the phone still, the way you ride.'],
  tilt: ['Ollie', 'Tip the phone back, then flick it forward.'],
  slide: ['Slide', 'Slide the phone quickly to a side and stop.'],
  spin: ['Spin', 'Keep it flat and turn it quickly, like a key.'],
  stomp: ['Stomp', 'Move the phone quickly down and up.'],
};
/** seconds without a movement before the screen asks for a bigger one */
const PATIENCE = 6;

const rows = SENSES.map((sense) => {
  const [name, use] = ROWS[sense];
  const row = document.createElement('div');
  const label = document.createElement('span');
  const strong = document.createElement('b');
  const small = document.createElement('small');
  const meter = document.createElement('span');
  meter.className = 'meter';
  meter.setAttribute('role', 'img');
  meter.append(...GAINS.map(() => document.createElement('i')));
  const button = (text: string, by: number, what: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ghost';
    b.textContent = text;
    b.setAttribute('aria-label', `${name}: ${what} sensitive`);
    b.onclick = () => {
      changeLevel(sense, by);
      saveProgress();
      updateLevels();
    };
    return b;
  };
  const less = button('−', -1, 'less');
  const more = button('+', 1, 'more');
  strong.textContent = name;
  small.textContent = use;
  label.append(strong, small);
  row.append(label, less, meter, more);
  levels.append(row);
  return { sense, name, meter, less, more };
});

function updateLevels() {
  for (const { sense, name, meter, less, more } of rows) {
    const level = sensitivity[sense];
    meter.setAttribute('aria-label', `${name}: ${level + 1} of ${GAINS.length}`);
    [...meter.children].forEach((pip, i) => {
      pip.classList.toggle('on', i <= level);
    });
    less.disabled = level === 0;
    more.disabled = level === GAINS.length - 1;
  }
}

export function showSensitivity(text = '') {
  notice.textContent = text;
  show(notice, !!text);
  show(tuneScreen, false);
  show(screen, true);
  updateLevels();
}

export function hideSensitivity() {
  show(screen, false);
  show(tuneScreen, false);
}

export function showTuning() {
  show(screen, false);
  resetGuide();
  show(tuneScreen, true);
}

/** Called every frame while calibrating. */
export function updateTuning(dt: number) {
  if (tuning.step === 'done') return;
  drawGuide(dt);
  const [title, text] = STEPS[tuning.step];
  tuneTitle.textContent = title;
  tuneText.textContent = tuning.quietFor > PATIENCE ? `Nothing felt yet. Do it quicker and bigger.` : text;
  const count = tuning.step === 'flat' ? '' : `${tuning.sizes.length} of ${REPEATS}`;
  if (tuneCount.textContent === count) return;
  tuneCount.textContent = count;
  pop(tuneCount, 1.3);
}

export function initSensitivity(onCalibrate: () => void, onBack: () => void, onCancel: () => void) {
  $('#calibrate').onclick = onCalibrate;
  $('#senseback').onclick = onBack;
  $('#tunecancel').onclick = onCancel;
  updateLevels();
}
