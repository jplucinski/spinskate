import { on, type SoundName } from '../core/events';
import { app, speedAt } from '../game/state';
import { playNoise, playSweep, playTone, setRolling } from './engine';

const sounds: Record<SoundName, (power: number) => void> = {
  /* maple crack on concrete and a bass hit */
  pop(power) {
    playTone({ type: 'triangle', from: 620 + 260 * power, to: 240, volume: 0.5 + 0.4 * power, length: 0.07 });
    playTone({ from: 150, to: 48, volume: 0.7 + 0.5 * power, length: 0.14 });
    playNoise({ filter: 'highpass', frequency: 1400, volume: 0.7 + 0.4 * power, length: 0.045 });
  },
  whoosh(power) {
    playSweep(700 + 1500 * power, 0.12 + 0.3 * power, power > 0.8 ? 0.62 : 0.32);
  },
  /* shoes on the grip, one after the other on a big trick */
  catch(power) {
    const volume = 0.35 + 0.45 * power;
    const big = power > 0.8;
    playNoise({ filter: 'bandpass', frequency: big ? 900 : 1100, volume, length: 0.06 });
    if (big) playNoise({ filter: 'bandpass', frequency: 1250, volume, length: 0.06, delay: 0.055 });
  },
  land() {
    playNoise({ filter: 'bandpass', frequency: 480, volume: 0.8, length: 0.1 });
  },
  bail() {
    playNoise({ filter: 'bandpass', frequency: 300, volume: 0.7, length: 0.5 });
  },
  task() {
    playTone({ type: 'triangle', from: 660, volume: 0.18, length: 0.25 });
    playTone({ type: 'triangle', from: 990, volume: 0.18, length: 0.25, delay: 0.09 });
  },
};

export function initSounds() {
  on('sound', ({ name, power }) => {
    if (!app.demo) sounds[name](power);
  });
}

/** Called every frame. */
export function updateRolling() {
  const { phase, x } = app.run;
  const grinding = phase === 'grind';
  const audible = app.mode === 'run' && !app.demo && (phase === 'roll' || grinding);
  setRolling(audible ? (grinding ? 0.16 : 0.07) : 0, grinding ? 3200 : 420 * (speedAt(x) / 5.5) ** 1.5);
}
