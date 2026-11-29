import type { ExerciseSetRecord, WeightUnit, WorkoutHistoryEntry } from '../types/gym';
import { convertWeight, roundDisplayWeight } from './units';

export type StatsPeriod = '7d' | '30d' | '90d' | '180d' | 'all';

export interface ExerciseSessionPoint {
  historyId: string;
  dateTimestamp: number;
  dateLabel: string;
  maxWeight: number;
  maxReps: number;
  totalVolume: number;
  totalReps: number;
  setCount: number;
  hasExternalLoad: boolean;
  sets: ExerciseSetRecord[];
}

export interface ExerciseProgressSummary {
  exerciseKey: string;
  exerciseName: string;
  groupName: string;
  sessionCount: number;
  totalSets: number;
  highestWeight: number | null;
  highestReps: number;
  totalVolume: number | null;
  hasExternalLoad: boolean;
  points: ExerciseSessionPoint[];
}

export function getPeriodCutoffMs(period: StatsPeriod, nowMs = Date.now()): number | null {
  const dayMs = 24 * 60 * 60 * 1000;
  switch (period) {
    case '7d':
      return nowMs - 7 * dayMs;
    case '30d':
      return nowMs - 30 * dayMs;
    case '90d':
      return nowMs - 90 * dayMs;
    case '180d':
      return nowMs - 180 * dayMs;
    case 'all':
      return null;
  }
}

export function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export interface AvailableProgressExercise {
  sourceExerciseId: string;
  name: string;
  groupName: string;
  sessionCount: number;
}

export function listTrackedExercisesFromHistory(
  history: WorkoutHistoryEntry[]
): AvailableProgressExercise[] {
  const map = new Map<string, AvailableProgressExercise>();
  for (const entry of history) {
    const seenInSession = new Set<string>();
    for (const ex of entry.exercises) {
      const key = ex.sourceExerciseId || ex.name;
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          sourceExerciseId: key,
          name: ex.name,
          groupName: ex.groupName,
          sessionCount: 0,
        });
      }
      if (!seenInSession.has(key)) {
        seenInSession.add(key);
        map.get(key)!.sessionCount += 1;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function computeExerciseProgress(
  history: WorkoutHistoryEntry[],
  exerciseKey: string,
  displayUnit: WeightUnit,
  period: StatsPeriod,
  nowMs = Date.now()
): ExerciseProgressSummary | null {
  if (!exerciseKey) return null;
  const cutoff = getPeriodCutoffMs(period, nowMs);

  const sortedHistory = [...history].sort((a, b) => a.finishedAt - b.finishedAt);
  const points: ExerciseSessionPoint[] = [];
  let exerciseName = '';
  let groupName = '';
  let totalSets = 0;
  let highestWeight: number | null = null;
  let highestReps = 0;
  let cumulativeVolume = 0;
  let anyExternalLoad = false;

  for (const session of sortedHistory) {
    if (cutoff !== null && session.finishedAt < cutoff) continue;

    const matchingExercises = session.exercises.filter(
      (ex) => (ex.sourceExerciseId || ex.name) === exerciseKey
    );
    if (matchingExercises.length === 0) continue;

    for (const ex of matchingExercises) {
      if (!exerciseName) exerciseName = ex.name;
      if (!groupName) groupName = ex.groupName;

      const validSets = ex.sets.filter((s) => s.completed || s.reps > 0 || s.weight > 0);
      if (validSets.length === 0) continue;

      let sessionMaxWeight = 0;
      let sessionMaxReps = 0;
      let sessionVolume = 0;
      let sessionReps = 0;
      let sessionHasLoad = false;

      for (const s of validSets) {
        const w = convertWeight(s.weight, s.unit, displayUnit);
        const isWeighted = s.loadMode !== 'bodyweight' && s.weight > 0;
        if (isWeighted) {
          sessionHasLoad = true;
          anyExternalLoad = true;
          if (w > sessionMaxWeight) sessionMaxWeight = w;
          sessionVolume += w * s.reps;
        }
        if (s.reps > sessionMaxReps) sessionMaxReps = s.reps;
        sessionReps += s.reps;
      }

      totalSets += validSets.length;
      if (sessionHasLoad) {
        const roundedMax = roundDisplayWeight(sessionMaxWeight);
        if (highestWeight === null || roundedMax > highestWeight) {
          highestWeight = roundedMax;
        }
        cumulativeVolume += sessionVolume;
      }
      if (sessionMaxReps > highestReps) highestReps = sessionMaxReps;

      points.push({
        historyId: session.id,
        dateTimestamp: session.finishedAt,
        dateLabel: formatShortDate(session.finishedAt),
        maxWeight: roundDisplayWeight(sessionMaxWeight),
        maxReps: sessionMaxReps,
        totalVolume: roundDisplayWeight(sessionVolume),
        totalReps: sessionReps,
        setCount: validSets.length,
        hasExternalLoad: sessionHasLoad,
        sets: validSets,
      });
    }
  }

  if (points.length === 0) {
    return null;
  }

  return {
    exerciseKey,
    exerciseName,
    groupName,
    sessionCount: points.length,
    totalSets,
    highestWeight,
    highestReps,
    totalVolume: anyExternalLoad ? roundDisplayWeight(cumulativeVolume) : null,
    hasExternalLoad: anyExternalLoad,
    points,
  };
}
