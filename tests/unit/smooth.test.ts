import { expect, it } from 'vitest';
import { createSmoother } from '../../src/input/smooth';

const FRAME = 1 / 60;

it('takes the tremble out of a hand held still', () => {
  const tilt = createSmoother(1.6, 5);
  let most = 0;
  for (let i = 0; i < 240; i++) {
    const shown = tilt.feed(0.02 * (i % 2 ? 1 : -1), FRAME);
    if (i > 60) most = Math.max(most, Math.abs(shown));
  }
  expect(most).toBeLessThan(0.008);
});

it('keeps up with a flick', () => {
  const tilt = createSmoother(1.6, 5);
  let shown = 0;
  /* from level to 0.4 in a tenth of a second, then two frames more */
  for (let i = 1; i <= 8; i++) shown = tilt.feed(Math.min(0.4, 0.4 * (i / 6)), FRAME);
  expect(shown).toBeGreaterThan(0.33);
});
