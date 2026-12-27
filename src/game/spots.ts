import type { GrindName, ManualName, TrickName } from './tricks';

export type City = 'la' | 'philly' | 'sf';

export interface Palette {
  sky: string;
  sun: string;
  wallA: string;
  wallB: string;
  walk: string;
  road: string;
  obstacle: string;
  accent: string;
  mark: string;
  ink: string;
  /** only the city spots have trees */
  leaf?: string;
  /** only the hills look down on the water */
  bay?: string;
}

export type ObstacleKind = 'box' | 'gap' | 'stairs' | 'ledge' | 'rail' | 'table' | 'curb';

export interface ObstacleSpec {
  kind: ObstacleKind;
  /** metres */
  length: number;
  /** the trick to do here for the bonus */
  want: TrickName | GrindName | ManualName;
}

/** Something to grind along both sides of the pavement: extra points for whoever steers there. */
export interface SidesSpec {
  kind: 'sides';
  length: number;
  /** what stands on the left; a ledge has a rail across from it and the other way round, a curb another curb */
  left: 'ledge' | 'rail' | 'curb';
}

export interface Spot {
  name: string;
  /** metres per second on the flat */
  speed: number;
  city?: City;
  /** steepness of the streets; none = flat */
  slope?: number;
  palette: Palette;
  /** obstacles in order, one line from start to finish */
  line: readonly (ObstacleSpec | SidesSpec)[];
  /** tricks to learn in order; such a spot has no end */
  training?: readonly TrickName[];
}

export const STEP_LENGTH = 0.5;

const box = (want: TrickName): ObstacleSpec => ({ kind: 'box', length: 0.6, want });
const gap = (length: number, want: TrickName): ObstacleSpec => ({ kind: 'gap', length, want });
const stairs = (steps: number, want: TrickName): ObstacleSpec => ({
  kind: 'stairs',
  length: steps * STEP_LENGTH,
  want,
});
const ledge = (length: number, want: GrindName): ObstacleSpec => ({ kind: 'ledge', length, want });
const rail = (length: number, want: GrindName): ObstacleSpec => ({ kind: 'rail', length, want });
/** Picnic tables in a row: manuals in the middle, grinds and slides on the edges. */
const table = (length: number, want: GrindName | ManualName): ObstacleSpec => ({ kind: 'table', length, want });
/** Low enough to turn into without an ollie. */
const curbs = (length: number): SidesSpec => ({ kind: 'sides', length, left: 'curb' });
const sides = (length: number, left: SidesSpec['left']): SidesSpec => ({ kind: 'sides', length, left });

export const SPOTS: readonly Spot[] = [
  {
    name: 'Flat',
    speed: 4.6,
    palette: {
      sky: '#dccb9c',
      sun: '#dd9438',
      wallA: '#8c9150',
      wallB: '#6d7540',
      walk: '#b9a768',
      road: '#efe4c4',
      obstacle: '#3f7f7a',
      accent: '#a8381a',
      mark: '#b9441f',
      ink: '#2b2722',
    },
    line: [],
    training: [
      'Ollie',
      'Kickflip',
      'Heelflip',
      'Pop shuvit',
      'FS shuvit',
      'Varial kickflip',
      'Hardflip',
      'Varial heelflip',
      'Inward heelflip',
      'Nollie',
      '360 flip',
    ],
  },
  {
    name: 'LA, schoolyard',
    speed: 5.4,
    city: 'la',
    palette: {
      sky: '#f0c790',
      sun: '#e67a3c',
      wallA: '#dba077',
      wallB: '#bd7354',
      walk: '#c99c68',
      road: '#e4dac4',
      obstacle: '#2f7f86',
      accent: '#7d2310',
      mark: '#a8381a',
      ink: '#33201a',
      leaf: '#55703f',
    },
    line: [
      gap(1.6, 'Ollie'),
      curbs(14),
      box('Ollie'),
      sides(8, 'ledge'),
      stairs(3, 'Ollie'),
      table(10, 'Manual'),
      gap(2, 'Kickflip'),
      sides(8, 'rail'),
      stairs(4, 'Ollie'),
      curbs(14),
      rail(11, 'Boardslide'),
      box('Heelflip'),
      sides(8, 'ledge'),
      table(10, 'Nosegrind'),
      stairs(6, 'Kickflip'),
    ],
  },
  {
    name: 'Philly, plaza',
    speed: 5.8,
    city: 'philly',
    palette: {
      sky: '#bcc4bd',
      sun: '#eadfc0',
      wallA: '#97503b',
      wallB: '#74382b',
      walk: '#918d82',
      road: '#ddd7c8',
      obstacle: '#59636a',
      accent: '#7a2415',
      mark: '#a8381a',
      ink: '#231f1e',
      leaf: '#c98a2e',
    },
    line: [
      box('Kickflip'),
      curbs(14),
      stairs(4, 'Ollie'),
      sides(8, 'rail'),
      ledge(11, '50-50'),
      gap(2, 'Heelflip'),
      ledge(10, 'Nosegrind'),
      sides(9, 'ledge'),
      curbs(15),
      stairs(5, 'Pop shuvit'),
      ledge(11, '5-0'),
      gap(2.4, 'FS shuvit'),
      sides(9, 'rail'),
      ledge(11, 'Noseslide'),
      stairs(7, 'Heelflip'),
    ],
  },
  {
    name: 'SF, hills',
    speed: 5.8,
    city: 'sf',
    slope: 0.2,
    palette: {
      sky: '#abc5c6',
      sun: '#f3e8cb',
      wallA: '#d9b46c',
      wallB: '#8faa8e',
      walk: '#8fa596',
      road: '#e6dfcb',
      obstacle: '#b5482c',
      accent: '#83270f',
      mark: '#a8381a',
      ink: '#1f2b2d',
      leaf: '#3f5e4c',
      bay: '#6f9aa3',
    },
    line: [
      box('Kickflip'),
      gap(2.2, 'Ollie'),
      sides(9, 'ledge'),
      ledge(13, '5-0'),
      gap(2.4, 'Heelflip'),
      curbs(15),
      rail(13, 'Lipslide'),
      gap(2.6, 'Pop shuvit'),
      box('FS shuvit'),
      sides(9, 'rail'),
      ledge(13, 'Crooked'),
      gap(3, 'Kickflip'),
      box('Nollie'),
    ],
  },
  {
    name: 'LA, dusk',
    speed: 6.8,
    city: 'la',
    palette: {
      sky: '#43303f',
      sun: '#e0863c',
      wallA: '#69495a',
      wallB: '#523947',
      walk: '#73535a',
      road: '#bfa898',
      obstacle: '#d9953f',
      accent: '#f2b84e',
      mark: '#6e1f14',
      ink: '#f6ead6',
      leaf: '#2e2832',
    },
    line: [
      gap(2.4, 'Kickflip'),
      curbs(16),
      stairs(5, 'FS shuvit'),
      sides(10, 'rail'),
      table(13, 'Tailslide'),
      stairs(6, 'Heelflip'),
      rail(12, 'Crooked'),
      box('Varial kickflip'),
      sides(10, 'ledge'),
      curbs(16),
      gap(3, 'Pop shuvit'),
      table(13, 'Salad'),
      stairs(8, 'Hardflip'),
      sides(10, 'rail'),
      rail(12, 'Boardslide'),
      table(13, 'Suski'),
      gap(2.6, 'FS shuvit'),
    ],
  },
  {
    name: 'Philly, autumn',
    speed: 7.2,
    city: 'philly',
    palette: {
      sky: '#dcaa62',
      sun: '#f5e3b5',
      wallA: '#84412e',
      wallB: '#602f25',
      walk: '#927349',
      road: '#e8d8b2',
      obstacle: '#3f5a55',
      accent: '#5a170b',
      mark: '#8a2612',
      ink: '#2a160f',
      leaf: '#b9481f',
    },
    line: [
      box('Varial heelflip'),
      curbs(16),
      ledge(12, 'Suski'),
      stairs(6, 'Varial kickflip'),
      sides(10, 'ledge'),
      ledge(11, 'Tailslide'),
      gap(2.8, 'Varial kickflip'),
      stairs(7, '360 shuvit'),
      sides(10, 'rail'),
      curbs(17),
      ledge(12, 'Crooked'),
      box('Inward heelflip'),
      gap(3.2, 'Heelflip'),
      sides(11, 'ledge'),
      ledge(12, 'Noseslide'),
      stairs(9, 'Kickflip'),
    ],
  },
  {
    name: 'SF, waterfront',
    speed: 7.8,
    city: 'sf',
    palette: {
      sky: '#5a7480',
      sun: '#efe2bf',
      wallA: '#4a6470',
      wallB: '#374e59',
      walk: '#6c858c',
      road: '#d3a78c',
      obstacle: '#8f9a90',
      accent: '#ffd98a',
      mark: '#6b1c10',
      ink: '#f6efdc',
      leaf: '#2c4640',
    },
    line: [
      stairs(6, 'Kickflip'),
      curbs(17),
      ledge(12, 'Salad'),
      gap(3, 'Hardflip'),
      sides(11, 'rail'),
      stairs(7, '360 flip'),
      rail(13, 'Lipslide'),
      box('Hardflip'),
      sides(11, 'ledge'),
      curbs(18),
      stairs(8, 'Inward heelflip'),
      ledge(13, 'Tailslide'),
      gap(3, 'Nollie heelflip'),
      sides(12, 'rail'),
      rail(14, 'Crooked'),
      stairs(10, 'Laser flip'),
    ],
  },
  {
    name: 'SF, hill bomb',
    speed: 7,
    city: 'sf',
    slope: 0.31,
    palette: {
      sky: '#e8c691',
      sun: '#d9682f',
      wallA: '#c98f55',
      wallB: '#7f9a86',
      walk: '#93906a',
      road: '#dcd2b6',
      obstacle: '#33605f',
      accent: '#7a2110',
      mark: '#a8381a',
      ink: '#2c2019',
      leaf: '#4a5a34',
      bay: '#5b8a8b',
    },
    line: [
      gap(3, 'Kickflip'),
      rail(14, '50-50'),
      gap(3.2, 'Varial heelflip'),
      sides(13, 'rail'),
      ledge(14, 'Noseslide'),
      box('360 flip'),
      curbs(17),
      gap(3.4, 'Pop shuvit'),
      rail(14, 'Overcrook'),
      gap(3.4, 'Hardflip'),
      sides(13, 'ledge'),
      ledge(14, 'Tailslide'),
      gap(3.8, 'Laser flip'),
    ],
  },
];
