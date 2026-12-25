import { app } from './game/state';
import { sensor } from './input/sensor';
import { spinOffset } from './input/spin';

export function exposeInternals() {
  Object.assign(window, { spinskate: { app, sensor, spinOffset } });
}
