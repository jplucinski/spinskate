import { clamp, DEG, ease } from '../core/math';
import { viewport } from '../core/viewport';
import { gain } from './sensitivity';
import { GRAVITY, now, sensor } from './sensor';
import { slideDetector } from './slide';

/**
 * Flat rotation (axis perpendicular to the screen). An accelerometer cannot see it,
 * so the angle comes from deviceorientation. Positive = counterclockwise.
 */
export function onOrientation({ alpha }: { alpha: number | null }) {
  if (alpha == null) return;
  const time = now();
  if (sensor.alpha != null) {
    const d = (((alpha - sensor.alpha + 540) % 360) - 180) * DEG * gain('spin');
    const dt = clamp(time - sensor.yawTime, 0.004, 0.1);
    sensor.yaw += d;
    sensor.spinRate += (d / dt - sensor.spinRate) * ease(dt, 0.02);
    sensor.spinPeak = Math.max(Math.abs(d) / dt, sensor.spinPeak * Math.exp(-dt / 0.09));
  }
  sensor.alpha = alpha;
  sensor.yawTime = time;
  sensor.gyro = true;
}

/**
 * The motion sensor sits off the rotation axis, so a spin also reads as a sideways push = offset * angular acceleration.
 * The offset depends on the phone and the grip, so it is learned from the player's own spins and subtracted.
 */
export const spinOffset = {
  radius: 0,
  /** outward pull of the spin, in g; it would cancel the press on the tail */
  centripetal: 0,
  /** energy of the spins learned from: small = nothing learned yet */
  evidence: 0,
  correlation: 0,
  velocity: 0,
  rate: 0,
  previousRate: 0,
  landscape: null as boolean | null,

  /** Sideways acceleration without the part caused by the spin. The gains of the player's sensitivity are taken out first: this is physics. */
  remove(raw: number, dt: number) {
    if (this.landscape !== viewport.landscape) {
      this.radius = this.correlation = this.evidence = this.velocity = this.rate = 0;
      this.previousRate = sensor.spinRate / gain('spin');
      this.landscape = viewport.landscape;
    }
    const spinRate = sensor.spinRate / gain('spin');
    this.centripetal += ((this.radius * spinRate * spinRate) / GRAVITY - this.centripetal) * ease(dt, 0.03);
    const angular = (spinRate - this.previousRate) / dt;
    const keep = Math.exp(-dt / 0.22);
    this.previousRate = spinRate;
    this.velocity = (this.velocity + (raw - slideDetector.base / gain('slide')) * dt) * keep;
    this.rate = (this.rate + angular * dt) * keep;
    if (Math.abs(this.rate) > 1.5) {
      const old = Math.exp(-dt / 1.2);
      this.correlation = this.correlation * old + this.velocity * this.rate * dt;
      this.evidence = this.evidence * old + this.rate * this.rate * dt;
      this.radius = clamp(this.correlation / (this.evidence + 0.12), -0.15, 0.15);
    }
    return raw - this.radius * angular;
  },
};
