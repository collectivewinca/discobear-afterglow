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

export interface LightProp {
  pos: Vec;
  angle: number;
  range: number;
  spread: number;
}

export interface MirrorProp {
  pos: Vec;
  angle: number;
  length: number;
}

export interface CrownZone {
  id: string;
  label: string;
  colour: string;
  points: Vec[];
}

export interface LevelData {
  id: string;
  name: string;
  winThreshold: number;
  wall: Rect;
  grid: {
    cols: number;
    rows: number;
  };
  crownZones: CrownZone[];
  hiddenDilation: number;
  blockers: Rect[];
  lightStart: LightProp;
  mirrorStart: MirrorProp;
  lightBounds: Rect;
  mirrorBounds: Rect;
}

export interface Score {
  correct: number;
  wrong: number;
  targetTotal: number;
  match: number;
}
