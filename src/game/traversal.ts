import { clamp } from './geometry.ts';
import type { Rect } from './types.ts';

export const LADDER_VERTICAL_TOLERANCE = 4;

export function withinLadderVerticalRange(y: number, ladder: Rect): boolean {
  return y >= ladder.y - LADDER_VERTICAL_TOLERANCE && y <= ladder.y + ladder.h + LADDER_VERTICAL_TOLERANCE;
}

export function climbLadderY(y: number, stepY: number, ladder: Rect, direction: number): number {
  const endY = direction < 0 ? ladder.y : ladder.y + ladder.h;
  const nextY = clamp(y + stepY, ladder.y, ladder.y + ladder.h);
  return Math.abs(nextY - endY) <= LADDER_VERTICAL_TOLERANCE ? endY : nextY;
}
