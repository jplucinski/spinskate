import { describe, expect, it } from 'vitest';
import { buildCourse, hillHeight, isCrossing, isGrindable, pavementAt, speedOn } from '../../src/game/course';
import { SPOTS } from '../../src/game/spots';
import { isHeld } from '../../src/game/tricks';

describe.each(SPOTS.map((spot) => ({ name: spot.name, spot })))('$name', ({ spot }) => {
  const { obstacles, heights } = buildCourse(spot);

  it('asks for grinds or manuals on rails, ledges and tables, and for flips everywhere else', () => {
    for (const o of obstacles) expect(isHeld(o.want)).toBe(isGrindable(o));
  });

  it('leaves at least two seconds between obstacles', () => {
    obstacles.slice(1).forEach((o, i) => {
      const previous = obstacles[i];
      expect((o.x - previous.end) / speedOn(spot, heights, previous.end)).toBeGreaterThan(2);
    });
  });

  it('goes down by the height of all the stairs', () => {
    const drop = obstacles.filter((o) => o.kind === 'stairs').reduce((sum, o) => sum + o.height, 0);
    expect(pavementAt(obstacles, 1e6)).toBeCloseTo(-drop);
  });

  it.runIf(spot.slope)('keeps every obstacle on one block of the hill', () => {
    for (const o of obstacles) expect(isCrossing(o.x)).toBe(isCrossing(o.end));
  });
});

describe('hills', () => {
  it('are faster downhill than on the crossing', () => {
    const spot = SPOTS[7];
    const { heights } = buildCourse(spot);
    expect(hillHeight(heights, 40)).toBeLessThan(hillHeight(heights, 14));
    expect(speedOn(spot, heights, 38)).toBeGreaterThan(speedOn(spot, heights, 5) * 1.2);
  });
});
