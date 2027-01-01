import { DEG } from '../../src/core/math';
import type { Vec2, Vec3 } from '../../src/core/vector';

const G = 9.81;

interface Timed {
  start: number;
  length: number;
  size: number;
}

/**
 * A phone in the hands of a player: tilts with some lag, slides, flat spins, noise,
 * and a sensor sitting 5 cm off the rotation axis, as in a real phone.
 */
export class PhoneSimulator {
  /** where the hands are taking it: sine of the tilt, forward and left */
  targetForward = 0;
  targetLeft = 0;
  /** turned flat and held there, degrees to the left */
  targetTurn = 0;
  upright = false;
  /** hands do not tip the phone perfectly straight: how much it leans left for each bit it tips forward */
  crooked = 0;

  private forward = 0;
  private left = 0;
  private turn = 0;
  private turnRate = 0;
  private fused: Vec2 = [0, 0];
  private slides: Timed[] = [];
  private twists: Timed[] = [];
  private knockedAt = -9;
  private seed = 7;

  /** `strength` 1 = average hands */
  constructor(
    private readonly landscape = false,
    private readonly strength = 1,
  ) {}

  slide(direction: number, impulse: number, time: number, length = 0.2) {
    this.slides.push({ start: time, length, size: (direction * impulse * this.strength * Math.PI) / length });
  }

  twist(degrees: number, time: number, length = 0.22) {
    this.twists.push({ start: time, length, size: degrees * this.strength * DEG });
  }

  /** a quick down-up */
  knock(time: number) {
    this.knockedAt = time;
  }

  /** What the browser would report at this moment. */
  sample(time: number): { acceleration: Vec3; linear: Vec3; alpha: number } {
    if (this.upright) return { acceleration: this.noisy([0, 8, 5.6]), linear: [0, 0, 0], alpha: this.alpha(0) };

    const forward = this.forward + (this.targetForward * this.strength - this.forward) * 0.28;
    const jerk = (forward - this.forward) * 6;
    this.forward = forward;
    this.left += (this.targetLeft * this.strength - this.left) * 0.28;

    const left = this.left + this.forward * this.crooked;

    let sideways = 0;
    this.slides = this.slides.filter((s) => time - s.start < s.length);
    for (const s of this.slides)
      if (time > s.start) sideways += s.size * Math.sin(((time - s.start) / s.length) * 2 * Math.PI);

    /* a spin turns the phone, holds for half a second and comes back slowly */
    let yaw = 0;
    let rate = 0;
    let angular = 0;
    this.twists = this.twists.filter((t) => time - t.start < t.length + 1.2);
    for (const t of this.twists) {
      const u = (time - t.start) / t.length;
      if (u <= 0) continue;
      const back = (time - t.start - t.length - 0.5) / 0.4;
      yaw += t.size * (u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u)) * (back > 0 ? Math.max(0, 1 - back) : 1);
      if (u < 1) {
        rate += ((t.size * Math.PI) / 2 / t.length) * Math.sin(Math.PI * u);
        angular += ((t.size * Math.PI ** 2) / 2 / t.length ** 2) * Math.cos(Math.PI * u);
      }
    }
    const turn = this.turn + (this.targetTurn * this.strength * DEG - this.turn) * 0.15;
    const turnRate = (turn - this.turn) * 60;
    yaw += turn;
    rate += turnRate;
    angular += (turnRate - this.turnRate) * 60;
    this.turn = turn;
    this.turnRate = turnRate;
    const offset = 0.05;
    sideways += angular * offset;

    const alongBoard = -this.forward * G - jerk - rate * rate * offset;
    const acrossBoard = -left * G + sideways;
    const k = (time - this.knockedAt) / 0.18;
    const knock = k > 0 && k < 1 ? 6 * this.strength * Math.sin(k * 2 * Math.PI) : 0;
    const down = Math.sqrt(1 - this.forward ** 2 - left ** 2) * G + knock;
    const [x, y]: Vec2 = this.landscape ? [alongBoard, acrossBoard] : [-acrossBoard, alongBoard];
    const acceleration = this.noisy([x, y, down]);
    /* the phone knows its tilt from the gyroscope, a moment late */
    this.fused = this.fused.map((v, i) => v + ([this.forward, left][i] - v) * 0.6) as Vec2;
    const [f, l] = this.fused.map((v) => v * G);
    const gravity: Vec2 = this.landscape ? [-f, -l] : [l, -f];
    const linear: Vec3 = [acceleration[0] - gravity[0], acceleration[1] - gravity[1], knock];
    return { acceleration, linear, alpha: this.alpha(yaw) };
  }

  private noisy = (a: Vec3): Vec3 => [a[0] + this.noise(0.6), a[1] + this.noise(0.6), a[2] + this.noise(0.6)];
  private alpha = (yaw: number) => (((yaw / DEG + 3 + this.noise(0.12)) % 360) + 360) % 360;

  /** repeatable, so a failing test fails every time */
  private noise(size: number) {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed / 2147483647 - 0.5) * size;
  }
}
