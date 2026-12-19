import type { GelColour, LevelData, PropSpot } from './types.ts';
import type { Masks } from './geometry.ts';

export interface ZoneProgress {
  zoneId: string;
  label: string;
  colour: GelColour;
  correct: number;
  total: number;
  match: number;
}

export interface ZoneCompletionResult {
  completedZoneIds: Set<string>;
  newlyCompletedZoneIds: string[];
  fuel: number;
  allComplete: boolean;
}

export interface GeneratorTick {
  fuel: number;
  beamOn: boolean;
  fail: false;
}

export function zoneProgresses(developed: Uint8Array, masks: Masks, level: LevelData): ZoneProgress[] {
  const stats = level.crownZones.map((zone) => ({
    zoneId: zone.id,
    label: zone.label,
    colour: zone.colour,
    correct: 0,
    total: 0,
    match: 0
  }));
  for (let cell = 0; cell < developed.length; cell++) {
    const index = masks.zoneIndex[cell];
    if (index < 0) continue;
    stats[index].total++;
    if (developed[cell] & masks.target[cell]) stats[index].correct++;
  }
  for (const stat of stats) {
    stat.match = stat.total ? (stat.correct / stat.total) * 100 : 0;
  }
  return stats;
}

export function applyZoneCompletions(
  progresses: ZoneProgress[],
  completedZoneIds: Set<string>,
  fuel: number,
  duration: number,
  topUp: number,
  threshold: number
): ZoneCompletionResult {
  const nextCompleted = new Set(completedZoneIds);
  const newlyCompletedZoneIds: string[] = [];
  let nextFuel = fuel;
  for (const progress of progresses) {
    if (nextCompleted.has(progress.zoneId) || progress.match < threshold) continue;
    nextCompleted.add(progress.zoneId);
    newlyCompletedZoneIds.push(progress.zoneId);
    nextFuel = Math.min(duration, nextFuel + topUp);
  }
  return {
    completedZoneIds: nextCompleted,
    newlyCompletedZoneIds,
    fuel: nextFuel,
    allComplete: progresses.length > 0 && progresses.every((progress) => nextCompleted.has(progress.zoneId))
  };
}

export function tickGenerator(fuel: number, elapsedSeconds: number, beamOn: boolean): GeneratorTick {
  if (!beamOn || fuel <= 0) return { fuel, beamOn, fail: false };
  const nextFuel = Math.max(0, fuel - elapsedSeconds);
  return { fuel: nextFuel, beamOn: nextFuel > 0, fail: false };
}

export function isPropUnlocked(spot: PropSpot, completedZoneIds: ReadonlySet<string>): boolean {
  return !spot.requiresZoneId || completedZoneIds.has(spot.requiresZoneId);
}

export function propsUnlockedByZone(level: LevelData, zoneId: string): PropSpot[] {
  return (level.propSpots ?? []).filter((spot) => spot.requiresZoneId === zoneId);
}
