import type { Palette } from '../game/spots';

export type SoundName = 'pop' | 'whoosh' | 'catch' | 'land' | 'bail' | 'task';
export type HapticName =
  'turn' | 'catch' | 'catch2' | 'notch' | 'pop' | 'flick' | 'land' | 'clean' | 'grind' | 'task' | 'bail';

/** How a message should feel. */
export type Tone = 'plain' | 'clean' | 'slam';

/**
 * Everything the game logic tells the outside world. The logic never touches the screen,
 * the speaker or the motor itself, so it runs unchanged in unit tests.
 */
interface GameEvents {
  message: { title: string; detail: string; tone: Tone };
  sound: { name: SoundName; power: number };
  haptic: { name: HapticName; power: number };
  theme: Palette;
  /** the way the phone is held has changed */
  orientation: undefined;
  /** the run reached the end of the spot */
  finish: undefined;
}

type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

const listeners: { [K in keyof GameEvents]: Set<Listener<K>> } = {
  message: new Set(),
  sound: new Set(),
  haptic: new Set(),
  theme: new Set(),
  orientation: new Set(),
  finish: new Set(),
};

/** Subscribe; returns the function that unsubscribes. */
export function on<K extends keyof GameEvents>(event: K, listener: Listener<K>) {
  listeners[event].add(listener);
  return () => {
    listeners[event].delete(listener);
  };
}

/** Listeners run synchronously, in the order they subscribed. */
export function emit<K extends keyof GameEvents>(
  event: K,
  ...[payload]: GameEvents[K] extends undefined ? [] : [GameEvents[K]]
) {
  for (const listener of listeners[event]) listener(payload as GameEvents[K]);
}

export const playSound = (name: SoundName, power = 1) => emit('sound', { name, power });
export const playHaptic = (name: HapticName, power = 1) => emit('haptic', { name, power });
