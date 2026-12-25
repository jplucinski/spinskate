export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const dot2 = (a: Vec2 | Vec3, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec3): Vec3 => {
  const m = Math.hypot(...a);
  return [a[0] / m, a[1] / m, a[2] / m];
};
export const mean = (points: Vec3[]): Vec3 => {
  const n = points.length;
  return points.reduce<Vec3>((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
};
