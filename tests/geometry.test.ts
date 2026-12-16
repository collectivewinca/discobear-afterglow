import { describe, expect, it } from 'vitest';
import { level1, level2 } from '../src/data/levels.ts';
import { bitForColour, createMasks, pointInPolygon, reflectDirection, scoreDeveloped, traceBeam } from '../src/game/geometry.ts';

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

  it('can win Level 2 with magenta and cyan gelled beams', () => {
    const masks = createMasks(level2);
    const developed = new Uint8Array(masks.target.length);
    const mirror = structuredClone(level2.mirrorStart);
    mirror.pos = { x: 1450, y: 835 };
    mirror.angle = 0;

    const expose = (colour: 'magenta' | 'cyan', x: number, y: number, degrees: number) => {
      const source = colour === 'magenta' ? level2.lightStart : level2.extraLights![0];
      const light = structuredClone(source);
      light.pos = { x, y };
      light.angle = (degrees * Math.PI) / 180;
      const bit = bitForColour(light.colour);
      for (const cell of traceBeam(level2, masks, light, mirror).cells) {
        if (masks.hidden[cell]) developed[cell] |= bit;
      }
    };

    expose('magenta', 520, 812, -96);
    expose('magenta', 980, 812, -84);
    expect(scoreDeveloped(developed, masks).match).toBeLessThan(level2.winThreshold);
    expose('cyan', 610, 812, -94);
    expose('cyan', 1080, 812, -86);
    const score = scoreDeveloped(developed, masks);
    expect(score.match).toBeGreaterThanOrEqual(level2.winThreshold);
  });
});
