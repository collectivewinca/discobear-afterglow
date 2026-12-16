export interface Vec {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type GelColour = 'gold' | 'magenta' | 'cyan';

export interface LightProp {
  pos: Vec;
  angle: number;
  range: number;
  spread: number;
  colour?: GelColour;
  id?: string;
  placed?: boolean;
}

export interface MirrorProp {
  pos: Vec;
  angle: number;
  length: number;
  id?: string;
  placed?: boolean;
}

export interface CrownZone {
  id: string;
  label: string;
  colour: GelColour;
  points: Vec[];
}

export interface PropSpot {
  id: string;
  label: string;
  kind: 'light' | 'mirror' | 'mask';
  pos: Vec;
  high?: boolean;
}

export interface GeneratorData {
  pos: Vec;
  duration: number;
}

export interface LevelData {
  id: string;
  name: string;
  story: string;
  winText: string;
  winThreshold: number;
  theme: 'courtyard' | 'market' | 'rooftop';
  wall: Rect;
  wallSegments?: Rect[];
  grid: {
    cols: number;
    rows: number;
  };
  crownZones: CrownZone[];
  hiddenDilation: number;
  blockers: Rect[];
  blockerLabels?: string[];
  lightStart: LightProp;
  extraLights?: LightProp[];
  mirrorStart: MirrorProp;
  lightBounds: Rect;
  mirrorBounds: Rect;
  kitPosition?: Vec;
  exitX?: number;
  propSpots?: PropSpot[];
  stalls?: Rect[];
  cart?: Rect;
  highShelf?: Rect;
  generator?: GeneratorData;
}

export interface Score {
  correct: number;
  wrong: number;
  targetTotal: number;
  match: number;
}
