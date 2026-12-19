import type { GelColour, LevelData, LightProp, MirrorProp, Rect, Score, Vec } from './types.ts';

export const colourBits: Record<GelColour, number> = {
  gold: 1,
  magenta: 2,
  cyan: 4
};

export function bitForColour(colour: GelColour | undefined): number {
  return colourBits[colour ?? 'gold'];
}

export interface Masks {
  target: Uint8Array;
  hidden: Uint8Array;
  zoneIndex: Int16Array;
  targetTotal: number;
  cellW: number;
  cellH: number;
}

export interface BeamTrace {
  paths: Vec[][];
  cells: Set<number>;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointInRect(p: Vec, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function pointInPolygon(p: Vec, polygon: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses = a.y > p.y !== b.y > p.y;
    if (crosses && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function dilatePolygon(points: Vec[], scale: number): Vec[] {
  const centre = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
  return points.map((p) => ({ x: centre.x + (p.x - centre.x) * scale, y: centre.y + (p.y - centre.y) * scale }));
}

export function createMasks(level: LevelData): Masks {
  const count = level.grid.cols * level.grid.rows;
  const target = new Uint8Array(count);
  const hidden = new Uint8Array(count);
  const zoneIndex = new Int16Array(count);
  zoneIndex.fill(-1);
  const cellW = level.wall.w / level.grid.cols;
  const cellH = level.wall.h / level.grid.rows;
  const hiddenPolygons = level.crownZones.map((zone) => dilatePolygon(zone.points, level.hiddenDilation));
  let targetTotal = 0;

  for (let row = 0; row < level.grid.rows; row++) {
    for (let col = 0; col < level.grid.cols; col++) {
      const p = {
        x: level.wall.x + (col + 0.5) * cellW,
        y: level.wall.y + (row + 0.5) * cellH
      };
      const i = row * level.grid.cols + col;
      if (level.wallSegments && !level.wallSegments.some((segment) => pointInRect(p, segment))) continue;
      const containingZoneIndex = level.crownZones.findIndex((zone) => pointInPolygon(p, zone.points));
      if (containingZoneIndex >= 0) {
        target[i] = bitForColour(level.crownZones[containingZoneIndex].colour);
        zoneIndex[i] = containingZoneIndex;
        targetTotal++;
      }
      if (level.hiddenFill === 'wall' || hiddenPolygons.some((polygon) => pointInPolygon(p, polygon))) {
        hidden[i] = 1;
      }
    }
  }
  return { target, hidden, zoneIndex, targetTotal, cellW, cellH };
}

export function scoreDeveloped(developed: Uint8Array, masks: Masks): Score {
  let correct = 0;
  let wrong = 0;
  for (let i = 0; i < developed.length; i++) {
    if (!developed[i]) continue;
    if (masks.target[i]) {
      if (developed[i] & masks.target[i]) correct++;
    } else if (masks.hidden[i]) wrong++;
  }
  const match = Math.max(0, (correct / masks.targetTotal - (0.55 * wrong) / masks.targetTotal) * 100);
  return { correct, wrong, targetTotal: masks.targetTotal, match };
}

export function mirrorEnds(mirror: MirrorProp): [Vec, Vec] {
  const dx = Math.cos(mirror.angle) * mirror.length * 0.5;
  const dy = Math.sin(mirror.angle) * mirror.length * 0.5;
  return [
    { x: mirror.pos.x - dx, y: mirror.pos.y - dy },
    { x: mirror.pos.x + dx, y: mirror.pos.y + dy }
  ];
}

export function reflectDirection(direction: Vec, mirrorAngle: number): Vec {
  const tangent = { x: Math.cos(mirrorAngle), y: Math.sin(mirrorAngle) };
  const normal = { x: -tangent.y, y: tangent.x };
  const dot = direction.x * normal.x + direction.y * normal.y;
  return {
    x: direction.x - 2 * dot * normal.x,
    y: direction.y - 2 * dot * normal.y
  };
}

function raySegmentIntersection(origin: Vec, direction: Vec, a: Vec, b: Vec): { t: number; point: Vec } | null {
  const edge = { x: b.x - a.x, y: b.y - a.y };
  const denominator = direction.x * edge.y - direction.y * edge.x;
  if (Math.abs(denominator) < 0.000001) return null;
  const delta = { x: a.x - origin.x, y: a.y - origin.y };
  const t = (delta.x * edge.y - delta.y * edge.x) / denominator;
  const u = (delta.x * direction.y - delta.y * direction.x) / denominator;
  if (t <= 3 || u < 0 || u > 1) return null;
  return { t, point: { x: origin.x + direction.x * t, y: origin.y + direction.y * t } };
}

function rayRectIntersection(origin: Vec, direction: Vec, rect: Rect): number | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  for (const axis of ['x', 'y'] as const) {
    const start = axis === 'x' ? rect.x : rect.y;
    const end = axis === 'x' ? rect.x + rect.w : rect.y + rect.h;
    const o = origin[axis];
    const d = direction[axis];
    if (Math.abs(d) < 0.000001) {
      if (o < start || o > end) return null;
      continue;
    }
    let t1 = (start - o) / d;
    let t2 = (end - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  if (tMax <= 0) return null;
  return tMin > 0 ? tMin : null;
}

export function traceBeam(
  level: LevelData,
  masks: Masks,
  light: LightProp,
  mirror: MirrorProp,
  rays = 43,
  stencilOpenings?: Vec[][]
): BeamTrace {
  const paths: Vec[][] = [];
  const cells = new Set<number>();
  const step = Math.min(masks.cellW, masks.cellH) * 0.72;
  const [mirrorA, mirrorB] = mirrorEnds(mirror);

  for (let rayIndex = 0; rayIndex < rays; rayIndex++) {
    const offset = rays === 1 ? 0 : (rayIndex / (rays - 1)) * 2 - 1;
    let angle = light.angle + offset * light.spread;
    let direction = { x: Math.cos(angle), y: Math.sin(angle) };
    let origin = { ...light.pos };
    let remaining = light.range;
    const path: Vec[] = [{ ...origin }];

    for (let bounce = 0; bounce < 2 && remaining > 0; bounce++) {
      const mirrorHit = raySegmentIntersection(origin, direction, mirrorA, mirrorB);
      let blockerHit: number | null = null;
      for (const blocker of level.blockers) {
        const hit = rayRectIntersection(origin, direction, blocker);
        if (hit !== null && (blockerHit === null || hit < blockerHit)) blockerHit = hit;
      }

      const mirrorFirst = mirrorHit !== null && (blockerHit === null || mirrorHit.t < blockerHit);
      const travel = Math.min(remaining, mirrorFirst ? mirrorHit.t : blockerHit ?? remaining);
      for (let travelled = 8; travelled <= travel; travelled += step) {
        const p = { x: origin.x + direction.x * travelled, y: origin.y + direction.y * travelled };
        if (!pointInRect(p, level.wall)) continue;
        const col = Math.floor(((p.x - level.wall.x) / level.wall.w) * level.grid.cols);
        const row = Math.floor(((p.y - level.wall.y) / level.wall.h) * level.grid.rows);
        if (col >= 0 && col < level.grid.cols && row >= 0 && row < level.grid.rows) {
          const cellCentre = {
            x: level.wall.x + (col + 0.5) * masks.cellW,
            y: level.wall.y + (row + 0.5) * masks.cellH
          };
          if (!stencilOpenings || stencilOpenings.some((opening) => pointInPolygon(cellCentre, opening))) {
            cells.add(row * level.grid.cols + col);
          }
        }
      }

      const endDistance = Math.max(0, travel);
      const end = { x: origin.x + direction.x * endDistance, y: origin.y + direction.y * endDistance };
      path.push(end);
      remaining -= endDistance;

      if (!mirrorFirst || remaining <= 0) break;
      direction = reflectDirection(direction, mirror.angle);
      angle = Math.atan2(direction.y, direction.x);
      origin = { x: end.x + direction.x * 0.8, y: end.y + direction.y * 0.8 };
      path.push({ ...origin });
    }
    paths.push(path);
  }
  return { paths, cells };
}
