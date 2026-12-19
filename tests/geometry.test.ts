import { describe, expect, it } from 'vitest';
import { level1, level2, level3 } from '../src/data/levels.ts';
import {
  bitForColour,
  createMasks,
  pointInPolygon,
  pointInRect,
  reflectDirection,
  scoreDeveloped,
  traceBeam
} from '../src/game/geometry.ts';
import { applyZoneCompletions, isPropUnlocked, propsUnlockedByZone, tickGenerator, zoneProgresses } from '../src/game/progression.ts';
import { climbLadderY, withinLadderVerticalRange } from '../src/game/traversal.ts';
import type { GelColour, LevelData } from '../src/game/types.ts';

type Level2RouteStep = [GelColour, number, number, number, number?, number?, number?];

function exposeLevel2(
  developed: Uint8Array,
  colour: GelColour,
  x: number,
  y: number,
  degrees: number,
  mirrorConfig?: { x: number; y: number; degrees: number },
  useStencil = true
): void {
  const masks = createMasks(level2);
  const source = colour === 'magenta' ? level2.lightStart : level2.extraLights![0];
  const light = structuredClone(source);
  light.pos = { x, y };
  light.angle = (degrees * Math.PI) / 180;
  const mirror = structuredClone(level2.mirrorStart);
  if (mirrorConfig) {
    mirror.pos = { x: mirrorConfig.x, y: mirrorConfig.y };
    mirror.angle = (mirrorConfig.degrees * Math.PI) / 180;
  } else {
    mirror.pos = { x: -1000, y: -1000 };
  }
  const bit = bitForColour(light.colour);
  for (const cell of traceBeam(level2, masks, light, mirror, 43, useStencil ? level2.stencilMask?.openings : undefined).cells) {
    if (masks.hidden[cell]) developed[cell] |= bit;
  }
}

function runLevel2Route(route: Level2RouteStep[], useMirror: boolean, useStencil = true) {
  const masks = createMasks(level2);
  const developed = new Uint8Array(masks.target.length);
  for (const [colour, x, y, degrees, mx, my, mirrorDegrees] of route) {
    exposeLevel2(
      developed,
      colour,
      x,
      y,
      degrees,
      useMirror && mx !== undefined && my !== undefined && mirrorDegrees !== undefined
        ? { x: mx, y: my, degrees: mirrorDegrees }
        : undefined,
      useStencil
    );
  }
  return scoreDeveloped(developed, masks);
}

const level2MirrorRoute: Level2RouteStep[] = [
  ['magenta', 793, 743, -91, 793, 464, -131],
  ['cyan', 742, 743, -57, 844, 487, 61],
  ['magenta', 809, 750, -106, 829, 441, -46],
  ['cyan', 784, 776, -79, 757, 511, 129],
  ['magenta', 767, 758, -89, 817, 454, 133],
  ['cyan', 812, 818, -97, 806, 496, -132]
];

function exposeLevel3(
  developed: Uint8Array,
  lightIndex: number,
  x: number,
  y: number,
  degrees: number,
  mirrorConfig?: { x: number; y: number; degrees: number }
): void {
  const masks = createMasks(level3);
  const source = [level3.lightStart, ...(level3.extraLights ?? [])][lightIndex];
  const light = structuredClone(source);
  light.pos = { x, y };
  light.angle = (degrees * Math.PI) / 180;
  const mirror = structuredClone(level3.mirrorStart);
  if (mirrorConfig) {
    mirror.pos = { x: mirrorConfig.x, y: mirrorConfig.y };
    mirror.angle = (mirrorConfig.degrees * Math.PI) / 180;
  } else {
    mirror.pos = { x: -1000, y: -1000 };
  }
  const bit = bitForColour(light.colour);
  for (const cell of traceBeam(level3, masks, light, mirror).cells) {
    if (masks.hidden[cell]) developed[cell] |= bit;
  }
}

function exposeLevel3Route(
  developed: Uint8Array,
  route: Array<[number, number, number, number, number?, number?, number?]>
): void {
  for (const [lightIndex, x, y, degrees, mx, my, mirrorDegrees] of route) {
    exposeLevel3(
      developed,
      lightIndex,
      x,
      y,
      degrees,
      mx !== undefined && my !== undefined && mirrorDegrees !== undefined
        ? { x: mx, y: my, degrees: mirrorDegrees }
        : undefined
    );
  }
}

const level3GoldMagentaRoute: Array<[number, number, number, number]> = [
  [0, 390, 812, -90],
  [0, 690, 812, -110],
  [1, 900, 812, -105]
];

const level3MirrorWinRoute: Array<[number, number, number, number, number?, number?, number?]> = [
  ...level3GoldMagentaRoute,
  [2, 1190, 720, -92, 1230, 410, 55]
];

describe('geometry and scoring', () => {
  it('detects points inside a polygon', () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 }
    ];
    expect(pointInPolygon({ x: 2, y: 2 }, triangle)).toBe(true);
    expect(pointInPolygon({ x: 9, y: 9 }, triangle)).toBe(false);
  });

  it('reflects a horizontal ray off a vertical mirror', () => {
    const reflected = reflectDirection({ x: 1, y: 0 }, Math.PI / 2);
    expect(reflected.x).toBeCloseTo(-1);
    expect(reflected.y).toBeCloseTo(0);
  });

  it('scores correct crown coverage and penalises overspray', () => {
    const masks = createMasks(level1);
    const developed = new Uint8Array(masks.target.length);
    let correct = 0;
    let wrong = 0;
    for (let i = 0; i < masks.target.length; i++) {
      if (masks.target[i] && correct < Math.floor(masks.targetTotal / 2)) {
        developed[i] = 1;
        correct++;
      } else if (!masks.target[i] && masks.hidden[i] && wrong < 10) {
        developed[i] = 1;
        wrong++;
      }
    }
    const score = scoreDeveloped(developed, masks);
    expect(score.correct).toBe(correct);
    expect(score.wrong).toBe(10);
    expect(score.match).toBeLessThan(50);
    expect(score.match).toBeGreaterThan(40);
  });

  it('traces the work light onto hidden paint cells', () => {
    const masks = createMasks(level1);
    const mirror = structuredClone(level1.mirrorStart);
    mirror.pos = { x: 1450, y: 830 };
    const trace = traceBeam(level1, masks, level1.lightStart, mirror);
    const litHidden = [...trace.cells].filter((cell) => masks.hidden[cell]).length;
    expect(trace.paths.length).toBeGreaterThan(20);
    expect(litHidden).toBeGreaterThan(20);
  });

  it('stops reflected beams at blockers close to the mirror', () => {
    const closeBlockerLevel = {
      ...level1,
      wall: { x: 0, y: 0, w: 100, h: 100 },
      grid: { cols: 10, rows: 10 },
      blockers: [{ x: 51, y: 45, w: 20, h: 10 }]
    };
    const masks = createMasks(closeBlockerLevel);
    const light = { pos: { x: 50, y: 90 }, angle: -Math.PI / 2, range: 50, spread: 0 };
    const mirror = { pos: { x: 50, y: 50 }, angle: -Math.PI / 4, length: 20 };
    const trace = traceBeam(closeBlockerLevel, masks, light, mirror, 1);
    const end = trace.paths[0][trace.paths[0].length - 1];
    expect(end.x).toBeCloseTo(51, 1);
    expect(end.y).toBeCloseTo(50, 1);
  });

  it('clips traced beam cells to the stencil mask openings', () => {
    const stencilLevel: LevelData = {
      ...level1,
      wall: { x: 0, y: 0, w: 100, h: 100 },
      grid: { cols: 10, rows: 10 },
      crownZones: [],
      blockers: []
    };
    const masks = createMasks(stencilLevel);
    const opening = [
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 80, y: 80 },
      { x: 20, y: 80 }
    ];
    const light = { pos: { x: 50, y: 145 }, angle: -Math.PI / 2, range: 140, spread: (28 * Math.PI) / 180 };
    const mirror = { pos: { x: -1000, y: -1000 }, angle: 0, length: 20 };
    const clipped = traceBeam(stencilLevel, masks, light, mirror, 43, [opening]);
    const unclipped = traceBeam(stencilLevel, masks, light, mirror, 43);
    expect(clipped.cells.size).toBeGreaterThan(0);
    expect(unclipped.cells.size).toBeGreaterThan(clipped.cells.size);
    for (const cell of clipped.cells) {
      const col = cell % stencilLevel.grid.cols;
      const row = Math.floor(cell / stencilLevel.grid.cols);
      const centre = { x: (col + 0.5) * masks.cellW, y: (row + 0.5) * masks.cellH };
      expect(pointInRect(centre, { x: 20, y: 20, w: 60, h: 60 })).toBe(true);
    }
  });

  it('can win Level 1 with direct beams and one mirror bounce', () => {
    const masks = createMasks(level1);
    const developed = new Uint8Array(masks.target.length);
    const parkedMirror = structuredClone(level1.mirrorStart);
    parkedMirror.pos = { x: 1235, y: 835 };
    parkedMirror.angle = 0;

    const expose = (x: number, y: number, degrees: number, mirror = parkedMirror) => {
      const light = structuredClone(level1.lightStart);
      light.pos = { x, y };
      light.angle = (degrees * Math.PI) / 180;
      for (const cell of traceBeam(level1, masks, light, mirror).cells) {
        if (masks.hidden[cell]) developed[cell] = 1;
      }
    };

    expose(1130, 810, -125);
    expose(850, 810, -125);
    expose(710, 810, -45);

    const bounceMirror = structuredClone(level1.mirrorStart);
    bounceMirror.pos = { x: 993.1179856948302, y: 434.6109057555975 };
    bounceMirror.angle = (-42.30312842098857 * Math.PI) / 180;
    expose(943.5313018354672, 779.0303908093784, -95.1961820658859, bounceMirror);
    expect(scoreDeveloped(developed, masks).match).toBeLessThan(level1.winThreshold);

    expose(640, 810, -55);
    expect(scoreDeveloped(developed, masks).match).toBeGreaterThanOrEqual(level1.winThreshold);
  });

  it('does not count the market shutter gap as paintable wall', () => {
    const masks = createMasks(level2);
    const col = Math.floor(((800 - level2.wall.x) / level2.wall.w) * level2.grid.cols);
    const row = Math.floor(((450 - level2.wall.y) / level2.wall.h) * level2.grid.rows);
    const cell = row * level2.grid.cols + col;
    expect(masks.target[cell]).toBe(0);
    expect(masks.hidden[cell]).toBe(0);
  });

  it('keeps the Level 2 mirrorless route below the win threshold', () => {
    const score = runLevel2Route(level2MirrorRoute, false);
    expect(score.match).toBeLessThan(level2.winThreshold);
  });

  it('keeps magenta-only Level 2 coverage below the win threshold', () => {
    const magentaOnly = level2MirrorRoute.filter(([colour]) => colour === 'magenta');
    const score = runLevel2Route(magentaOnly, true);
    expect(score.match).toBeLessThan(level2.winThreshold);
  });

  it('can win Level 2 with stencil, mirror and cyan/magenta gels with headroom', () => {
    const score = runLevel2Route(level2MirrorRoute, true, true);
    expect(score.match).toBeGreaterThanOrEqual(level2.winThreshold);
    expect(score.match - level2.winThreshold).toBeGreaterThan(5);
    expect(score.wrong).toBe(0);
  });

  it('keeps the Level 2 route below the win threshold without the stencil mask', () => {
    const score = runLevel2Route(level2MirrorRoute, true, false);
    expect(score.match).toBeLessThan(level2.winThreshold);
    expect(score.wrong).toBeGreaterThan(0);
  });

  it('makes the Level 2 stencil shape useful rather than cosmetic', () => {
    const clipped = runLevel2Route(level2MirrorRoute, true, true);
    const unclipped = runLevel2Route(level2MirrorRoute, true, false);
    expect(clipped.match).toBeGreaterThan(unclipped.match);
    expect(clipped.wrong).toBe(0);
    expect(clipped.wrong).toBeLessThan(unclipped.wrong);
  });

  it('treats the whole Level 2 shutter wall as hidden paint so unmasked beams overspray', () => {
    expect(level2.hiddenFill).toBe('wall');
    const masks = createMasks(level2);
    let hiddenNotTarget = 0;
    for (let i = 0; i < masks.target.length; i++) {
      if (masks.hidden[i] && !masks.target[i]) hiddenNotTarget++;
    }
    expect(hiddenNotTarget).toBeGreaterThan(masks.targetTotal);
  });

  it('unlocks Level 3 props in relay order', () => {
    const spots = Object.fromEntries((level3.propSpots ?? []).map((spot) => [spot.id, spot]));
    expect(isPropUnlocked(spots['rooftop-gold-light'], new Set())).toBe(true);
    expect(isPropUnlocked(spots['rooftop-magenta-light'], new Set())).toBe(false);
    expect(isPropUnlocked(spots['rooftop-cyan-light'], new Set())).toBe(false);
    expect(isPropUnlocked(spots['rooftop-mirror'], new Set())).toBe(false);

    const afterOne = new Set(['zone-one']);
    expect(isPropUnlocked(spots['rooftop-magenta-light'], afterOne)).toBe(true);
    expect(isPropUnlocked(spots['rooftop-cyan-light'], afterOne)).toBe(false);
    expect(isPropUnlocked(spots['rooftop-mirror'], afterOne)).toBe(false);
    expect(propsUnlockedByZone(level3, 'zone-one').map((spot) => spot.id)).toEqual(['rooftop-magenta-light']);

    const afterTwo = new Set(['zone-one', 'zone-two']);
    expect(isPropUnlocked(spots['rooftop-cyan-light'], afterTwo)).toBe(true);
    expect(isPropUnlocked(spots['rooftop-mirror'], afterTwo)).toBe(true);
    expect(propsUnlockedByZone(level3, 'zone-two').map((spot) => spot.id)).toEqual([
      'rooftop-cyan-light',
      'rooftop-mirror'
    ]);
  });

  it('can win Level 3 by lighting all three relay zones with the mirror', () => {
    const masks = createMasks(level3);
    const developed = new Uint8Array(masks.target.length);
    exposeLevel3Route(developed, level3MirrorWinRoute);
    const progresses = zoneProgresses(developed, masks, level3);
    expect(progresses).toHaveLength(3);
    for (const progress of progresses) {
      expect(progress.match).toBeGreaterThanOrEqual(level3.zoneWinThreshold ?? level3.winThreshold);
    }
    const result = applyZoneCompletions(
      progresses,
      new Set<string>(),
      10,
      level3.generator!.duration,
      level3.generator!.topUp!,
      level3.zoneWinThreshold ?? level3.winThreshold
    );
    expect(result.allComplete).toBe(true);
    expect(result.newlyCompletedZoneIds).toHaveLength(3);
  });

  it('keeps Level 3 unwinnable without the mirror', () => {
    const masks = createMasks(level3);
    const developed = new Uint8Array(masks.target.length);
    exposeLevel3Route(developed, [
      ...level3GoldMagentaRoute,
      [2, 1190, 720, -92],
      [2, 990, 812, -80],
      [2, 1100, 812, -90],
      [2, 1220, 700, -90]
    ]);
    const progresses = zoneProgresses(developed, masks, level3);
    expect(progresses[0].match).toBeGreaterThanOrEqual(level3.zoneWinThreshold ?? level3.winThreshold);
    expect(progresses[1].match).toBeGreaterThanOrEqual(level3.zoneWinThreshold ?? level3.winThreshold);
    expect(progresses[2].match).toBeLessThan(level3.zoneWinThreshold ?? level3.winThreshold);
    const result = applyZoneCompletions(
      progresses,
      new Set<string>(),
      10,
      level3.generator!.duration,
      level3.generator!.topUp!,
      level3.zoneWinThreshold ?? level3.winThreshold
    );
    expect(result.allComplete).toBe(false);
    expect(result.completedZoneIds.has('zone-three')).toBe(false);
  });

  it('tops up generator fuel once for each completed Level 3 zone', () => {
    const masks = createMasks(level3);
    const developed = new Uint8Array(masks.target.length);
    const completed = new Set<string>();
    let fuel = 10;
    const threshold = level3.zoneWinThreshold ?? level3.winThreshold;
    const duration = level3.generator!.duration;
    const topUp = level3.generator!.topUp!;
    const completeWith = (
      route: Array<[number, number, number, number, number?, number?, number?]>,
      expectedZone: string,
      expectedFuel: number
    ) => {
      exposeLevel3Route(developed, route);
      const result = applyZoneCompletions(zoneProgresses(developed, masks, level3), completed, fuel, duration, topUp, threshold);
      expect(result.newlyCompletedZoneIds).toEqual([expectedZone]);
      expect(result.fuel).toBeCloseTo(expectedFuel);
      fuel = result.fuel;
      for (const zone of result.completedZoneIds) completed.add(zone);
    };

    completeWith(
      [
        [0, 390, 812, -90],
        [0, 690, 812, -110]
      ],
      'zone-one',
      28
    );
    completeWith([[1, 900, 812, -105]], 'zone-two', 46);
    completeWith([[2, 1190, 720, -92, 1230, 410, 55]], 'zone-three', duration);
    expect(completed.size).toBe(3);
  });

  it('running out of generator fuel darkens lights without a fail state', () => {
    const tick = tickGenerator(0.5, 1, true);
    expect(tick.fuel).toBe(0);
    expect(tick.beamOn).toBe(false);
    expect(tick.fail).toBe(false);
    const restarted = tickGenerator(level3.generator!.duration, 0.1, true);
    expect(restarted.fail).toBe(false);
    expect(restarted.fuel).toBeGreaterThan(0);
  });

  it('climbs both rooftop ladders exactly in both directions, including the y=621 case', () => {
    const ladders = level3.fireEscape!.ladders;
    const climb = (ladderIndex: number, startY: number, stepY: number, direction: number, targetY: number) => {
      const ladder = ladders[ladderIndex];
      let y = startY;
      for (let step = 0; step < 100 && y !== targetY; step++) {
        y = climbLadderY(y, stepY, ladder, direction);
      }
      expect(y).toBe(targetY);
    };

    for (const [index, ladder] of ladders.entries()) {
      const bottomY = ladder.y + ladder.h;
      expect(withinLadderVerticalRange(bottomY + 0.98, ladder)).toBe(true);
      expect(withinLadderVerticalRange(ladder.y - 0.98, ladder)).toBe(true);
      climb(index, bottomY + 0.98, -4.73, -1, ladder.y);
      climb(index, ladder.y - 0.98, 4.73, 1, bottomY);
    }

    expect(ladders[1].y).toBe(450);
    expect(ladders[1].y + ladders[1].h).toBe(620);
    expect(withinLadderVerticalRange(621, ladders[1])).toBe(true);
    climb(1, 621, -4.73, -1, 450);
  });
});
