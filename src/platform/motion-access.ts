import { onMotion } from '../input/motion';
import { now, sensor } from '../input/sensor';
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

/** What came of asking: motion data, a No, a No the browser remembers, a place without sensors, or nothing at all. */
export type MotionAnswer = 'ready' | 'refused' | 'blocked' | 'unavailable' | 'silent';

/** Data arrived within the last second; the permission can be taken back while the game is open. */
const isLive = () => sensor.ready && now() - sensor.time < 1;

/** A No that comes back faster than anyone can tap was remembered from before. */
const REMEMBERED = 0.3;

async function askArtifact() {
  if (!artifact) return undefined;
  const state = await artifact.state('motion').catch(() => undefined);
  if (state !== 'granted' && state !== 'unavailable') await artifact.request(['motion']);
  return state;
}

/** Ask for the sensors and wait for the first sample. Call it from a tap; it can be called again after a No. */
export async function requestMotion(): Promise<MotionAnswer> {
  if (isLive()) return 'ready';
  const asked = now();
  let refused = false;
  let state: string | undefined;
  try {
    state = await askArtifact();
    const [motion] = await Promise.all([
      askable('DeviceMotionEvent')?.requestPermission?.(),
      askable('DeviceOrientationEvent')
        ?.requestPermission?.()
        .catch(() => undefined),
    ]);
    refused = motion === 'denied';
  } catch {
    refused = true;
  }
  const answeredIn = now() - asked;
  if (!refused) for (let i = 0; i < 13 && !isLive(); i++) await wait(100);
  if (isLive()) return 'ready';
  if (state === 'unavailable') return 'unavailable';
  if (refused) return answeredIn < REMEMBERED ? 'blocked' : 'refused';
  return 'silent';
}
