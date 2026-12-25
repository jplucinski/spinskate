import { on } from '../core/events';

/** Every spot has its own colours; the interface takes them over. */
export function initTheme() {
  on('theme', ({ sky, ink, accent }) => {
    const { style } = document.documentElement;
    style.setProperty('--bg', sky);
    style.setProperty('--line', ink);
    style.setProperty('--hot', accent);
    style.setProperty('--soft', `${ink}40`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sky);
  });
}
