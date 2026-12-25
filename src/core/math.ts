export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Share of the way to cover in `dt` seconds when easing with time constant `tau`. */
export const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
