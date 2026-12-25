import { mustAskForMotion } from './motion-access';

type Lockable = ScreenOrientation & { lock?: (type: OrientationType) => Promise<void> };

/** Android: full screen with rotation locked, if the browser allows it. */
export async function enterFullscreen() {
  if (mustAskForMotion() || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen();
    await (screen.orientation as Lockable).lock?.(screen.orientation.type);
  } catch {}
}

/** Nobody touches the screen while riding, so it would go dark. */
export async function keepAwake() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {}
}
