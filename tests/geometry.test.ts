import { describe, expect, it } from 'vitest';
import { level1 } from '../src/data/levels.ts';
import { createMasks, pointInPolygon, reflectDirection, scoreDeveloped, traceBeam } from '../src/game/geometry.ts';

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
});
