import type { CrownZone, LevelData, Vec } from '../game/types.ts';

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

const level2Zones: CrownZone[] = [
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
];

export const level2: LevelData = {
  id: 'les-night-market',
  name: 'Lower East Side: The Night Market',
  story:
    'The light path leads under the elevated tracks to an empty night market. Two shutters hold the second station, painted in colours that only show when the right light finds them.',
  winText: 'The night train glows across both shutters. String lights switch on along the path.',
  winThreshold: 63,
  theme: 'market',
  wall: { x: 400, y: 180, w: 800, h: 440 },
  wallSegments: [
    { x: 400, y: 180, w: 360, h: 440 },
    { x: 840, y: 180, w: 360, h: 440 }
  ],
  grid: { cols: 100, rows: 55 },
  crownZones: level2Zones,
  hiddenDilation: 1.04,
  hiddenFill: 'wall',
  blockers: [
    { x: 764, y: 180, w: 72, h: 250 },
    { x: 860, y: 205, w: 305, h: 45 },
    { x: 400, y: 500, w: 360, h: 34 },
    { x: 840, y: 500, w: 360, h: 34 }
  ],
  blockerLabels: ['awning shadow', 'awning shadow', 'awning shadow', 'awning shadow'],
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
  stencilMask: {
    id: 'train-stencil-mask',
    label: 'train stencil mask',
    openings: level2Zones.map((zone) => zone.points)
  },
  stalls: [
    { x: 90, y: 635, w: 250, h: 170 },
    { x: 675, y: 635, w: 250, h: 170 },
    { x: 1260, y: 635, w: 250, h: 170 }
  ],
  cart: { x: 990, y: 748, w: 96, h: 58 },
  highShelf: { x: 1115, y: 455, w: 120, h: 92 },
  generator: { pos: { x: 365, y: 790 }, duration: 55 }
};

const relayZoneOne = [
  { x: 438, y: 302 },
  { x: 502, y: 238 },
  { x: 606, y: 238 },
  { x: 652, y: 302 },
  { x: 652, y: 438 },
  { x: 438, y: 438 }
];

const relayZoneTwo = [
  { x: 710, y: 260 },
  { x: 800, y: 205 },
  { x: 890, y: 260 },
  { x: 890, y: 462 },
  { x: 710, y: 462 }
];

const relayZoneThree = [
  { x: 962, y: 318 },
  { x: 1032, y: 250 },
  { x: 1138, y: 250 },
  { x: 1188, y: 318 },
  { x: 1188, y: 474 },
  { x: 962, y: 474 }
];

export const level3Foundation: LevelData = {
  id: 'bushwick-rooftop-circuit',
  name: 'Bushwick: The Rooftop Circuit',
  story:
    'The lit path leaves the market and climbs a Bushwick fire escape. Above the roofs, three relay murals wait beside the water tower. Discobear carries the colour gels up the iron steps, powers each relay through the dark, and joins them before sunrise.',
  winText: 'The last relay answers. Gold, magenta and cyan run together across the rooftops as sunrise opens the Afterglow Circuit.',
  winThreshold: 62,
  zoneWinThreshold: 62,
  theme: 'rooftop',
  wall: { x: 360, y: 140, w: 880, h: 540 },
  grid: { cols: 110, rows: 68 },
  crownZones: [
    { id: 'zone-one', label: 'Gold water-tower relay', colour: 'gold', points: relayZoneOne },
    { id: 'zone-two', label: 'Magenta antenna relay', colour: 'magenta', points: relayZoneTwo },
    { id: 'zone-three', label: 'Cyan roofline relay', colour: 'cyan', points: relayZoneThree }
  ],
  hiddenDilation: 1.018,
  blockers: [
    { x: 666, y: 238, w: 34, h: 270 },
    { x: 910, y: 205, w: 38, h: 315 },
    { x: 520, y: 455, w: 110, h: 42 },
    { x: 940, y: 468, w: 248, h: 86 }
  ],
  blockerLabels: ['vent shadow', 'pipe shadow', 'bulkhead shadow', 'tower-leg shadow'],
  lightStart: {
    id: 'rooftop-gold-light',
    pos: { x: 520, y: 812 },
    angle: -Math.PI / 2,
    range: 720,
    spread: (20 * Math.PI) / 180,
    colour: 'gold',
    placed: false
  },
  extraLights: [
    {
      id: 'rooftop-magenta-light',
      pos: { x: 810, y: 812 },
      angle: -Math.PI / 2,
      range: 720,
      spread: (20 * Math.PI) / 180,
      colour: 'magenta',
      placed: false
    },
    {
      id: 'rooftop-cyan-light',
      pos: { x: 1090, y: 812 },
      angle: -Math.PI / 2,
      range: 720,
      spread: (20 * Math.PI) / 180,
      colour: 'cyan',
      placed: false
    }
  ],
  mirrorStart: {
    id: 'rooftop-mirror',
    pos: { x: 1040, y: 790 },
    angle: -0.55,
    length: 145,
    placed: false
  },
  lightBounds: { x: 390, y: 700, w: 830, h: 155 },
  mirrorBounds: { x: 380, y: 150, w: 850, h: 690 },
  kitPosition: { x: 245, y: 790 },
  exitX: 1460,
  propSpots: [
    { id: 'rooftop-gold-light', label: 'gold work light', kind: 'light', pos: { x: 165, y: 756 } },
    { id: 'rooftop-magenta-light', label: 'magenta work light', kind: 'light', pos: { x: 255, y: 586 }, requiresZoneId: 'zone-one' },
    { id: 'rooftop-cyan-light', label: 'cyan work light', kind: 'light', pos: { x: 445, y: 416 }, requiresZoneId: 'zone-two' },
    { id: 'rooftop-mirror', label: 'mirror', kind: 'mirror', pos: { x: 575, y: 586 }, requiresZoneId: 'zone-two' }
  ],
  fireEscape: {
    platforms: [
      { x: 80, y: 790, w: 1420, h: 12 },
      { x: 145, y: 620, w: 610, h: 12 },
      { x: 300, y: 450, w: 610, h: 12 }
    ],
    ladders: [
      { x: 205, y: 620, w: 28, h: 170 },
      { x: 385, y: 450, w: 28, h: 170 }
    ]
  },
  relays: [
    { id: 'relay-one', zoneId: 'zone-one', pos: { x: 545, y: 214 }, colour: 'gold' },
    { id: 'relay-two', zoneId: 'zone-two', pos: { x: 800, y: 180 }, colour: 'magenta' },
    { id: 'relay-three', zoneId: 'zone-three', pos: { x: 1075, y: 224 }, colour: 'cyan' }
  ],
  generator: { pos: { x: 105, y: 835 }, duration: 48, topUp: 18 }
};

export const level3 = level3Foundation;
export const levels = [level1, level2, level3];
