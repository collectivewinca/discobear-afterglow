import type { LevelData } from '../game/types.ts';

const crownLeft = [
  { x: 556, y: 592 },
  { x: 582, y: 334 },
  { x: 724, y: 493 },
  { x: 812, y: 418 },
  { x: 812, y: 592 }
];

const crownCentre = [
  { x: 812, y: 592 },
  { x: 812, y: 418 },
  { x: 832, y: 254 },
  { x: 852, y: 418 },
  { x: 852, y: 592 }
];

const crownRight = [
  { x: 852, y: 592 },
  { x: 852, y: 418 },
  { x: 940, y: 493 },
  { x: 1082, y: 334 },
  { x: 1108, y: 592 }
];

export const level1: LevelData = {
  id: 'soho-crown',
  name: 'Level 1 — Soho Crown Wall',
  winThreshold: 85,
  wall: { x: 350, y: 110, w: 960, h: 600 },
  grid: { cols: 120, rows: 75 },
  crownZones: [
    { id: 'left-point', label: 'Left crown point', colour: 'gold', points: crownLeft },
    { id: 'centre-point', label: 'Centre crown point', colour: 'gold', points: crownCentre },
    { id: 'right-point', label: 'Right crown point', colour: 'gold', points: crownRight }
  ],
  hiddenDilation: 1.025,
  blockers: [
    { x: 764, y: 286, w: 54, h: 286 },
    { x: 1010, y: 474, w: 124, h: 42 }
  ],
  lightStart: {
    pos: { x: 690, y: 810 },
    angle: -Math.PI / 2,
    range: 610,
    spread: (15 * Math.PI) / 180
  },
  mirrorStart: {
    pos: { x: 1115, y: 790 },
    angle: -0.55,
    length: 150
  },
  lightBounds: { x: 405, y: 742, w: 840, h: 110 },
  mirrorBounds: { x: 365, y: 125, w: 920, h: 720 }
};
