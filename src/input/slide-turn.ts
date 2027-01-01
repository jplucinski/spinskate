import { clamp, DEG } from '../core/math';
import { app } from '../game/state';
import { gain } from './sensitivity';
import { sensor } from './sensor';

/** The phone turned flat this far lays the board all the way across. */
export const FULL_TURN = 28 * DEG;

/**
 * How far the board is turned in a grind, around the axis that stands upright on the street: 1 = nose all the way to the left, -1 = to the right.
 * It follows the phone turned flat. Only a phone without a gyroscope, which cannot feel that, leans instead.
 */
export const slideTurn = () =>
  clamp(app.demo || sensor.gyro ? sensor.turn / FULL_TURN : (sensor.left * gain('tilt')) / 0.3, -1, 1);
