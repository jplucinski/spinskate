import { app } from '../game/state';

/* Fixed "random" numbers: the same house is the same on every frame. */
const fraction = (v: number) => v - Math.floor(v);

/** Different on every spot. */
export const spotRandom = (i: number) => fraction(Math.sin(i * 127.1 + app.run.index * 31.7) * 43758.5);

/** The same everywhere. */
export const fixedRandom = (i: number) => fraction(Math.sin(i * 91.7 + 3) * 9301);
