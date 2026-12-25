import { beforeEach, describe, expect, it } from 'vitest';
import { slideDetector } from '../../src/input/slide';

const RATE = 60;

/** Feed one second of sideways acceleration; returns the directions of the slides found. */
function detect(signal: (t: number) => number) {
  const found: number[] = [];
  for (let i = 0; i < RATE; i++) {
    const slide = slideDetector.feed(signal(i / RATE), 1 / RATE, 10 + i / RATE);
    if (slide) found.push(slide.dir);
  }
  return found;
}

const push =
  (direction: number, impulse = 0.25, length = 0.22) =>
  (t: number) =>
    t < length ? ((direction * impulse * Math.PI) / length) * Math.sin((t / length) * 2 * Math.PI) : 0;

describe('slide detector', () => {
  beforeEach(() => slideDetector.reset(0));

  it('finds a slide to each side, once', () => {
    expect(detect(push(1))).toEqual([1]);
    slideDetector.reset(0);
    expect(detect(push(-1))).toEqual([-1]);
  });

  it('ignores a tilt, which only pushes one way', () => {
    expect(detect((t) => Math.min(t * 20, 3))).toEqual([]);
  });

  it('ignores vibration, which flips sign every sample', () => {
    expect(detect((t) => (Math.round(t * RATE) % 2 ? 4 : -4))).toEqual([]);
  });

  it('ignores a trembling hand', () => {
    expect(detect(push(1, 0.04))).toEqual([]);
  });
});
