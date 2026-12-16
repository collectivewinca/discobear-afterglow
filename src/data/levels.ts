import type { LevelData, Vec } from '../game/types.ts';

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

function rectPoints(x: number, y: number, w: number, h: number): Vec[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
  ];
}

const trainBody = [
  { x: 438, y: 386 },
  { x: 1118, y: 386 },
  { x: 1164, y: 452 },
  { x: 1142, y: 514 },
  { x: 466, y: 514 },
  { x: 430, y: 452 }
];

const bridgeDeck = [
  { x: 420, y: 535 },
  { x: 1180, y: 535 },
  { x: 1180, y: 560 },
  { x: 420, y: 560 }
];

const bridgeLeftBrace = [
  { x: 492, y: 560 },
  { x: 526, y: 560 },
  { x: 676, y: 606 },
  { x: 642, y: 606 }
];

const bridgeRightBrace = [
  { x: 1074, y: 560 },
  { x: 1108, y: 560 },
  { x: 958, y: 606 },
  { x: 924, y: 606 }
];

const windowXs = [515, 675, 835, 995];

export const level1: LevelData = {
  id: 'soho-first-lantern',
  name: 'Soho: The First Lantern',
  story:
    "The night before the solstice, Discobear starts the Afterglow Circuit. In a quiet Soho courtyard, the first station waits on the brick wall: a gold crown painted in light that hasn't touched it yet.",
  winText: 'The crown glows gold. The lanterns light, and the path leads on.',
  winThreshold: 85,
  theme: 'courtyard',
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
  blockerLabels: ['crate stack', 'courtyard shelf'],
  lightStart: {
    id: 'white-light',
    pos: { x: 690, y: 810 },
    angle: -Math.PI / 2,
    range: 610,
    spread: (15 * Math.PI) / 180,
    colour: 'gold',
    placed: true
  },
  mirrorStart: {
    id: 'mirror',
    pos: { x: 1115, y: 790 },
    angle: -0.55,
    length: 150,
    placed: true
  },
  lightBounds: { x: 405, y: 742, w: 840, h: 110 },
  mirrorBounds: { x: 365, y: 125, w: 920, h: 720 },
  kitPosition: { x: 565, y: 792 },
  exitX: 1460
};

export const level2: LevelData = {
  id: 'les-night-market',
  name: 'Lower East Side: The Night Market',
  story:
    'The light path leads under the elevated tracks to an empty night market. Two shutters hold the second station, painted in colours that only show when the right light finds them.',
  winText: 'The night train glows across both shutters. String lights switch on along the path.',
  winThreshold: 65,
  theme: 'market',
  wall: { x: 400, y: 180, w: 800, h: 440 },
  wallSegments: [
    { x: 400, y: 180, w: 360, h: 440 },
    { x: 840, y: 180, w: 360, h: 440 }
  ],
  grid: { cols: 100, rows: 55 },
  crownZones: [
    ...windowXs.map((x, index) => ({
      id: `cyan-window-${index + 1}`,
      label: `Cyan train window ${index + 1}`,
      colour: 'cyan' as const,
      points: rectPoints(x, 414, 86, 48)
    })),
    { id: 'cyan-bridge-deck', label: 'Cyan bridge deck', colour: 'cyan', points: bridgeDeck },
    { id: 'cyan-left-brace', label: 'Cyan left bridge brace', colour: 'cyan', points: bridgeLeftBrace },
    { id: 'cyan-right-brace', label: 'Cyan right bridge brace', colour: 'cyan', points: bridgeRightBrace },
    { id: 'magenta-train-body', label: 'Magenta night train body', colour: 'magenta', points: trainBody }
  ],
  hiddenDilation: 1.018,
  blockers: [
    { x: 764, y: 180, w: 72, h: 440 },
    { x: 860, y: 205, w: 305, h: 45 }
  ],
  blockerLabels: ['awning shadow', 'awning shadow'],
  lightStart: {
    id: 'magenta-light',
    pos: { x: 610, y: 812 },
    angle: -Math.PI / 2,
    range: 690,
    spread: (24 * Math.PI) / 180,
    colour: 'magenta',
    placed: false
  },
  extraLights: [
    {
      id: 'cyan-light',
      pos: { x: 990, y: 812 },
      angle: -Math.PI / 2,
      range: 690,
      spread: (24 * Math.PI) / 180,
      colour: 'cyan',
      placed: false
    }
  ],
  mirrorStart: {
    id: 'market-mirror',
    pos: { x: 1235, y: 790 },
    angle: -0.55,
    length: 145,
    placed: false
  },
  lightBounds: { x: 390, y: 720, w: 830, h: 135 },
  mirrorBounds: { x: 385, y: 190, w: 835, h: 650 },
  kitPosition: { x: 800, y: 700 },
  exitX: 1460,
  propSpots: [
    { id: 'magenta-light', label: 'magenta work light', kind: 'light', pos: { x: 215, y: 606 } },
    { id: 'cyan-light', label: 'cyan work light', kind: 'light', pos: { x: 1375, y: 606 } },
    { id: 'market-mirror', label: 'mirror', kind: 'mirror', pos: { x: 800, y: 610 } },
    { id: 'train-stencil-mask', label: 'train stencil mask', kind: 'mask', pos: { x: 1168, y: 492 }, high: true }
  ],
  stalls: [
    { x: 90, y: 635, w: 250, h: 170 },
    { x: 675, y: 635, w: 250, h: 170 },
    { x: 1260, y: 635, w: 250, h: 170 }
  ],
  cart: { x: 990, y: 748, w: 96, h: 58 },
  highShelf: { x: 1115, y: 455, w: 120, h: 92 },
  generator: { pos: { x: 365, y: 790 }, duration: 55 }
};

export const level3Foundation: LevelData = {
  id: 'bushwick-rooftop-circuit',
  name: 'Bushwick: The Rooftop Circuit',
  story:
    'The path climbs a fire escape to a rooftop water-tower wall. Three zones wait for the final relay before sunrise.',
  winText: 'The rooftop relay joins the circuit.',
  winThreshold: 75,
  theme: 'rooftop',
  wall: { x: 360, y: 140, w: 880, h: 540 },
  grid: { cols: 110, rows: 68 },
  crownZones: [
    { id: 'zone-one', label: 'First relay zone', colour: 'gold', points: rectPoints(440, 250, 180, 180) },
    { id: 'zone-two', label: 'Second relay zone', colour: 'magenta', points: rectPoints(710, 250, 180, 180) },
    { id: 'zone-three', label: 'Third relay zone', colour: 'cyan', points: rectPoints(980, 250, 180, 180) }
  ],
  hiddenDilation: 1.02,
  blockers: [],
  lightStart: {
    id: 'rooftop-white-light',
    pos: { x: 620, y: 812 },
    angle: -Math.PI / 2,
    range: 680,
    spread: (20 * Math.PI) / 180,
    colour: 'gold',
    placed: true
  },
  mirrorStart: {
    id: 'rooftop-mirror',
    pos: { x: 1040, y: 790 },
    angle: -0.55,
    length: 145,
    placed: true
  },
  lightBounds: { x: 410, y: 720, w: 800, h: 135 },
  mirrorBounds: { x: 380, y: 150, w: 850, h: 690 },
  generator: { pos: { x: 170, y: 790 }, duration: 70 }
};

export const levels = [level1, level2];
