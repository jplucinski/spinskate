import { clamp, lerp, TAU } from '../core/math';
import type { Vec3 } from '../core/vector';
import { turned } from '../game/rider';
import { app, speedAt } from '../game/state';
import { grindFor, tableGrindFor } from '../game/tricks';
import { sensor, TWIST } from '../input/sensor';
import { AXLE, RIDE_HEIGHT, SIZE } from './skateboard-size';

export interface BoardPose {
  /** a point on the board (forward, left, up from the middle of the deck) in the world */
  place: (x: number, y: number, h: number) => Vec3;
  z: number;
  lift: number;
  /** how far the rider's weight presses the board down, 1 = hardest landing; springs back past 0 */
  squash: number;
  /** sideways across a rail or ledge */
  sliding: boolean;
}

/** The weight of a landing: full at once, then a quick damped spring, over in a quarter of a second. */
export function landingSquash() {
  const { impact, phase } = app.run;
  if (phase !== 'roll' && phase !== 'grind') return 0;
  return impact.power * Math.exp(-impact.time * 12) * Math.cos(impact.time * 20);
}

/** Where the board is now. Also remembers the angles in the trick, which the flick starts from. */
export function boardPose(): BoardPose {
  const g = app.run;
  const t = g.trick;
  const pitchTilt = Math.asin(clamp(sensor.forward, -0.7, 0.7));
  const rollTilt = Math.asin(clamp(sensor.left, -0.7, 0.7));
  let roll = 0;
  let yaw = 0;
  let pitch = 0;
  let z = g.z;

  if (g.phase === 'air') {
    /* first the board follows the phone 1:1, then the flick completes the rotation, and at the end you hold it again */
    let hold = 1;
    if (t?.waiting) {
      roll = -sensor.slide * 1.2;
      yaw = sensor.gyro
        ? sensor.twist + Math.sign(sensor.twist) * Math.max(0, Math.abs(sensor.twist) - TWIST.scoop) * 1.1
        : -t.scoop * Math.min(t.time / 0.19, 1) * 0.5;
      hold = 0.5;
    } else if (t) {
      const settle = turned(t, 0.24);
      roll = lerp(t.rollFrom, -t.flip * TAU, t.flip ? turned(t, t.flipTime) : settle);
      yaw = lerp(t.yawFrom, -t.scoop * Math.PI * (t.deep ? 2 : 1), t.scoop ? turned(t, t.spinTime) : settle);
      hold = clamp((clamp(t.time / t.duration, 0, 1) - 0.75) * 4, 0, 1);
    }
    if (t) {
      t.roll = roll;
      t.yaw = yaw;
    }
    const side = t?.side ?? 1;
    const flying = clamp(g.speedZ * 0.08, -0.32, 0.42) * side * (1 - hold * 0.35) - pitchTilt * hold * 0.8;
    pitch = g.hitStop > 0 ? 0.5 * side : flying;
    if (g.hitStop > 0) z += 0.2;
    roll -= rollTilt * hold * 0.8;
  } else if (g.phase !== 'bail') {
    pitch = -pitchTilt;
    roll = -rollTilt * (g.phase === 'grind' ? 0.8 : 0.6);
  }

  const onTable = g.phase === 'grind' && g.grindOn?.kind === 'table';
  const name = onTable ? tableGrindFor : grindFor;
  const grind = g.phase === 'grind' && g.pose && !(onTable && !g.lane) ? name(g.pose, app.stance, g.lane)[0] : '';
  const sliding = grind.includes('slide');
  let turn = 0;
  /* on the edge of a table the nose or the tail lies on it and the rest of the board hangs off */
  if (sliding && onTable) turn = 1.5 * g.lane * (grind === 'Noseslide' ? -1 : 1);
  else if (sliding) turn = 1.5 * clamp(Math.abs(sensor.left) / 0.3, 0.35, 1) * Math.sign(sensor.left || 1);
  else if (grind === 'Crooked') turn = 0.45 * app.stance;
  else if (grind === 'Smith' || grind === 'Salad' || grind === 'Suski') turn = -0.4 * app.stance;
  else if (g.phase === 'roll') turn = clamp((g.speedY / speedAt(g.x)) * 2, -0.6, 0.6);
  g.slideYaw = lerp(g.slideYaw, turn, 0.2);
  yaw += g.slideYaw;
  g.hangOff = lerp(g.hangOff, sliding && onTable ? g.lane * 0.3 * SIZE : 0, 0.2);

  if (g.phase === 'roll' && sensor.gyro) yaw += sensor.twist;
  if (g.phase === 'roll' || (onTable && !g.lane)) {
    z += Math.abs(Math.sin(pitch)) * 0.45 * SIZE;
  }
  if (g.phase === 'bail') {
    const u = Math.min(g.bailTime / 0.7, 1);
    roll = lerp(g.bailRoll, g.bailRoll < 0 ? -3 * Math.PI : 3 * Math.PI, 1 - (1 - u) * (1 - u));
    yaw = g.bailYaw + u * 1.4;
    z += Math.max(0, Math.sin(u * Math.PI)) * 0.6;
  }

  const onRail = g.phase === 'grind' && g.grindOn?.kind === 'rail';
  const target =
    g.phase === 'bail'
      ? 0.12
      : onRail || (onTable && sliding)
        ? sliding
          ? 0.03
          : 0.017 - AXLE * SIZE
        : RIDE_HEIGHT * SIZE;
  const lift = lerp(g.lift ?? RIDE_HEIGHT * SIZE, target, 0.3);
  g.lift = lift;

  const [cr, sr, cp, sp, cy, sy] = [roll, pitch, yaw].flatMap((a) => [Math.cos(a), Math.sin(a)]);
  const place = (x: number, y: number, h: number): Vec3 => {
    const y1 = y * cr - h * sr;
    const h1 = y * sr + h * cr;
    const x1 = x * cp - h1 * sp;
    const h2 = x * sp + h1 * cp;
    return [g.x + (x1 * cy - y1 * sy) * SIZE, g.y + g.hangOff + (x1 * sy + y1 * cy) * SIZE, z + lift + h2 * SIZE];
  };
  return { place, z, lift, squash: landingSquash(), sliding };
}
