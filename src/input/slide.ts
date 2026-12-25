import { ease } from '../core/math';

/** Speeds in m/s: the least push that counts as a slide, and the least braking that ends it. */
export const SLIDE = { push: 0.1, brake: 0.04 };

export interface Slide {
  dir: number;
  impulse: number;
  time: number;
}

/**
 * Finds the phone being slid in its own plane: a push one way, then braking the other way.
 * A tilt only pushes one way and a vibration flips sign every sample, so both are rejected.
 */
export const createSlideDetector = () => ({
  base: 0,
  accel: 0,
  velocity: 0,
  sign: 0,
  impulse: 0,
  quietFor: 0,
  used: 0,
  pending: null as Slide | null,

  reset(base: number) {
    this.base = base;
    this.accel = this.velocity = this.sign = this.impulse = this.used = 0;
    this.pending = null;
  },

  /** Feed one sample of sideways acceleration; returns the slide when it is complete. */
  feed(raw: number, dt: number, time: number): Slide | null {
    const d = raw - this.base;
    this.base += d * ease(dt, Math.abs(d) < 1 ? 0.35 : 1.2);
    this.accel += (d - this.accel) * ease(dt, 0.018);
    const a = this.accel;
    this.velocity = (this.velocity + a * dt) * Math.exp(-dt / 0.22);

    const sign = a > 0.32 ? 1 : a < -0.32 ? -1 : 0;
    if (sign && sign !== this.sign) {
      if (this.impulse >= SLIDE.push && (!this.used || this.impulse > this.used * 1.7))
        this.pending = {
          dir: this.sign,
          impulse: this.used ? this.impulse - this.used : this.impulse,
          time,
        };
      this.sign = sign;
      this.impulse = 0;
      this.used = 0;
    }
    if (sign) {
      this.impulse += Math.abs(a) * dt;
      this.quietFor = 0;
    } else {
      this.quietFor += dt;
      if (this.quietFor > 0.16) {
        if (this.impulse >= SLIDE.push && !this.used) this.pending = null;
        this.sign = 0;
        this.impulse = 0;
        this.used = 0;
      }
    }

    const p = this.pending;
    if (!p) return null;
    if (time - p.time > 0.28) {
      this.pending = null;
      return null;
    }
    if (this.sign === -p.dir && this.impulse >= Math.max(SLIDE.brake, p.impulse * 0.35)) {
      this.pending = null;
      this.used = p.impulse;
      return p;
    }
    return null;
  },
});

/** The one used while riding. */
export const slideDetector = createSlideDetector();
