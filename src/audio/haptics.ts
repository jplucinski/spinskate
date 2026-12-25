import { type HapticName, on } from '../core/events';
import { app } from '../game/state';
import { now, sensor } from '../input/sensor';
import { audible, playTone } from './engine';

interface Pulse {
  /** milliseconds: on, off, on... */
  pattern: number | number[];
  /** the speaker thump used when there is no motor */
  frequency: number;
  volume: number;
}

const PULSES: Record<HapticName, Pulse> = {
  turn: { pattern: 7, frequency: 110, volume: 0.3 },
  catch: { pattern: 14, frequency: 80, volume: 0.5 },
  catch2: { pattern: [20, 34, 30], frequency: 58, volume: 1.3 },
  notch: { pattern: 8, frequency: 70, volume: 0.25 },
  pop: { pattern: 50, frequency: 52, volume: 1.4 },
  flick: { pattern: 10, frequency: 95, volume: 0.35 },
  land: { pattern: 26, frequency: 50, volume: 0.8 },
  clean: { pattern: [16, 28, 30], frequency: 48, volume: 1 },
  grind: { pattern: 7, frequency: 120, volume: 0.18 },
  task: { pattern: [12, 40, 12, 40, 24], frequency: 80, volume: 0.6 },
  bail: { pattern: [60, 40, 90], frequency: 38, volume: 1 },
};

/** The motor on Android, a low speaker thump where there is none (iPhone). */
export function initHaptics() {
  on('haptic', ({ name, power }) => {
    if (app.demo) return;
    const { frequency, volume, ...pulse } = PULSES[name];
    const pattern = name === 'pop' ? Math.round(38 + 32 * power) : pulse.pattern;
    const length = name === 'pop' ? 70 : [pattern].flat().reduce((a, b) => a + b);
    sensor.mutedUntil = now() + 0.07 + length / 1000;
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
    if (audible())
      playTone({ from: frequency * 2, to: frequency, slide: 0.03, volume, length: name === 'grind' ? 0.03 : 0.11 });
  });
}
