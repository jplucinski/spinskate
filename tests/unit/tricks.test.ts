import { describe, expect, it } from 'vitest';
import { SPOTS } from '../../src/game/spots';
import { flipTricks, gestureFor, grindFor, grindsOn, nameFrom, poseFor, trickFor } from '../../src/game/tricks';

describe('tricks', () => {
  it.each(flipTricks)('%s: the gesture shown makes the trick asked for, in both stances', (name) => {
    for (const stance of [1, -1] as const) {
      const { scoop, flip, deep } = gestureFor(name, stance);
      expect(trickFor(scoop, flip, deep, stance)[0]).toBe(name);
    }
  });

  it.each([true, false])('the pose shown makes the grind asked for, on both sides (rail: %s)', (rail) => {
    for (const name of grindsOn(rail))
      for (const far of [1, -1] as const) expect(grindFor(poseFor(name, far).join(), far, rail)[0]).toBe(name);
  });

  it('are only asked for where they can be done', () => {
    for (const { line } of SPOTS)
      for (const o of line)
        if (o.kind === 'rail' || o.kind === 'ledge') expect(grindsOn(o.kind === 'rail')).toContain(o.want);
  });

  it('mirrors left and right for goofy, but not the tail', () => {
    expect(gestureFor('Kickflip', 1)).toMatchObject({ side: 1, flip: 1 });
    expect(gestureFor('Kickflip', -1)).toMatchObject({ side: 1, flip: -1 });
  });

  it('pops nollies off the nose', () => {
    expect(gestureFor('Nollie', 1)).toMatchObject({ side: -1, scoop: 0, flip: 0 });
    expect(gestureFor('Nollie heelflip', 1)).toMatchObject({ side: -1, flip: -1 });
    expect(nameFrom('Heelflip', -1)).toBe('Nollie heelflip');
    expect(nameFrom('Ollie', -1)).toBe('Nollie');
  });

  it('refuses an unknown name', () => {
    expect(() => gestureFor('Christ air', 1)).toThrow('Unknown trick');
  });
});
