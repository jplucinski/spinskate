/* Short and energetic: in with a little overshoot, out faster than in. The board itself is never eased: it moves as the phone does. */

const OVERSHOOT = 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';

/** Asked every time, because it can be switched while the game is open. */
const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Jump in from another size: below 1 grows, above 1 slams down. */
export function pop(element: HTMLElement, from: number) {
  if (isCalm()) return;
  for (const a of element.getAnimations()) a.cancel();
  element.animate([{ transform: `scale(${from})` }, { transform: 'none' }], { duration: 170, easing: OVERSHOOT });
}

export function shake(element: HTMLElement) {
  if (isCalm()) return;
  for (const a of element.getAnimations()) a.cancel();
  const offsets = [0, -12, 11, -8, 5, 0];
  element.animate(
    offsets.map((x) => ({ transform: `translateX(${x}px)` })),
    { duration: 320, easing: 'ease-out' },
  );
}

/** Run a number up to its value, quick at first. */
export function countUp(element: HTMLElement, value: number, format: (n: number) => string, duration = 700) {
  if (isCalm() || value <= 0) return;
  const start = performance.now();
  const frame = () => {
    const left = 1 - Math.min(1, (performance.now() - start) / duration);
    element.textContent = format(Math.round(value * (1 - left ** 3)));
    if (left > 0 && element.isConnected) requestAnimationFrame(frame);
  };
  frame();
}
