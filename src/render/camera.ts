import { cross, dot, normalize, sub, type Vec2, type Vec3 } from '../core/vector';
import { app, hillAt } from '../game/state';

export const camera = {
  position: [0, 0, 0] as Vec3,
  forward: [1, 0, 0] as Vec3,
  right: [0, -1, 0] as Vec3,
  up: [0, 0, 1] as Vec3,
  focal: 1,
  centerX: 0,
  centerY: 0,
  /** fixed hill level for houses, which stay upright and level on a slope */
  level: null as number | null,
};

export function aimCamera(position: Vec3, target: Vec3, focal: number, centerX: number, centerY: number) {
  const forward = normalize(sub(target, position));
  const right = normalize(cross(forward, [0, 0, 1]));
  Object.assign(camera, { position, forward, right, up: cross(right, forward), focal, centerX, centerY });
}

/** The world is computed as if flat; the hill is added here, in projection. */
export function toView(p: Vec3): Vec3 {
  const d = sub(p, camera.position);
  if (app.run.heights) d[2] += camera.level ?? hillAt(p[0]);
  return [dot(d, camera.right), dot(d, camera.up), dot(d, camera.forward)];
}

export const toScreen = (v: Vec3): Vec2 => [
  camera.centerX + (v[0] * camera.focal) / v[2],
  camera.centerY - (v[1] * camera.focal) / v[2],
];

/** The camera in the flat world, as seen from something standing at `x`. */
export function eyeFrom(x: number): Vec3 {
  const [px, py, pz] = camera.position;
  return app.run.heights ? [px, py, pz - (camera.level ?? hillAt(x))] : [px, py, pz];
}
