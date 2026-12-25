import { onMotion } from '../input/motion';
import { sensor } from '../input/sensor';
import { onOrientation } from '../input/spin';

/** iOS only: the sensors have to be asked for, from a tap. */
type Askable = { requestPermission?: () => Promise<string> };

const askable = (name: 'DeviceMotionEvent' | 'DeviceOrientationEvent') =>
  (window as unknown as Record<string, Askable | undefined>)[name];

export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

/** True where the browser wants to be asked; such a browser has no full screen with a rotation lock either. */
export const mustAskForMotion = () => !!askable('DeviceMotionEvent')?.requestPermission;

let artifact: ClaudePermissions | undefined;

export function initSensors() {
  sensor.sign = isIOS() ? -1 : 1;
  addEventListener('devicemotion', onMotion);
  addEventListener('deviceorientation', onOrientation);
  window.claude
    ?.use?.('permissions')
    .then((p) => {
      artifact = p;
    })
    .catch(() => {});
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function askArtifact() {
  if (!artifact) return;
  const state = await artifact.state('motion').catch(() => undefined);
  if (state !== 'granted' && state !== 'unavailable') await artifact.request(['motion']);
}

/** Ask for the sensors and wait for the first sample. False = no data. Call it from a tap. */
export async function requestMotion() {
  if (sensor.ready) return true;
  try {
    await askArtifact();
    await Promise.all([
      askable('DeviceMotionEvent')?.requestPermission?.(),
      askable('DeviceOrientationEvent')
        ?.requestPermission?.()
        .catch(() => undefined),
    ]);
  } catch {
    /* refused: no samples will come */
  }
  for (let i = 0; i < 13 && !sensor.ready; i++) await wait(100);
  return sensor.ready;
}
