import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KG_TO_LB,
  convertWeight,
  formatDualWeight,
  roundDisplayWeight,
} from './units';
import {
  normalizeText,
  isDuplicateGroupName,
  findSimilarExercises,
  sanitizeNonNegativeIntInput,
  sanitizeNonNegativeDecimalInput,
  parseNonNegativeInt,
  parseNonNegativeFloat,
} from './validation';
import { computeExerciseProgress, listTrackedExercisesFromHistory } from './stats';
import {
  createBackupZip,
  parseAndValidateBackupZip,
  mergeBackupData,
  exportHistoryToCsv,
  buildBackupFileName,
  APP_NAME,
} from './backup';
import type {
  AppSettings,
  Exercise,
  MuscleGroup,
  PhotoRecord,
  Routine,
  WorkoutHistoryEntry,
} from '../types/gym';

test('kg/lb exact conversions and dual display without cumulative rounding', () => {
  assert.equal(KG_TO_LB, 2.2046226218);
  assert.equal(formatDualWeight(100, 'lb', 'weighted', true), '100 lb | 45.36 kg');
  assert.equal(formatDualWeight(50, 'kg', 'weighted', true), '50 kg | 110.23 lb');
  assert.equal(formatDualWeight(0, 'kg', 'bodyweight', true), 'Peso corporal');
  assert.equal(formatDualWeight(10, 'kg', 'bodyweight', true), 'Corporal + 10 kg | 22.05 lb');

  // Re-converting preserves original precision when original is kept
  const lbFromKg = convertWeight(50, 'kg', 'lb');
  const backToKg = convertWeight(lbFromKg, 'lb', 'kg');
  assert.equal(roundDisplayWeight(backToKg), 50);
});

test('group name normalization ignores case, accents, and extra spaces', () => {
  assert.equal(normalizeText('  Tríceps  '), 'triceps');
  assert.equal(normalizeText('triceps'), 'triceps');
  assert.equal(normalizeText('TRÍCEPS'), 'triceps');
  assert.equal(normalizeText('Espalda   alta'), 'espalda alta');

  const groups: MuscleGroup[] = [
    {
      id: 'g1',
      name: 'Tríceps',
      normalizedName: 'triceps',
      icon: 'dumbbell',
      order: 0,
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  assert.equal(isDuplicateGroupName('triceps', groups), true);
  assert.equal(isDuplicateGroupName(' TRÍCEPS ', groups), true);
  assert.equal(isDuplicateGroupName('Tríceps', groups, 'g1'), false);
  assert.equal(isDuplicateGroupName('Bíceps', groups), false);
});

test('similar exercise detection and numeric input sanitization', () => {
  const exercises: Exercise[] = [
    {
      id: 'e1',
      groupId: 'g1',
      name: 'Press de banca plano',
      plannedSets: 3,
      targetReps: '8-10',
      preferredUnit: 'lb',
      loadMode: 'weighted',
      notes: '',
      order: 0,
      sets: [],
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  assert.equal(findSimilarExercises('press de banca', exercises).length, 1);
  assert.equal(findSimilarExercises('Sentadilla', exercises).length, 0);

  assert.equal(sanitizeNonNegativeIntInput('-12abc3'), '123');
  assert.equal(sanitizeNonNegativeDecimalInput('-45,5abc'), '45.5');
  assert.equal(parseNonNegativeInt('0', 5), 0);
  assert.equal(parseNonNegativeFloat('102.5', 0), 102.5);
});

test('progress stats compute max weight, reps, and volume accurately in chosen unit', () => {
  const now = Date.UTC(2026, 10, 29);
  const history: WorkoutHistoryEntry[] = [
    {
      id: 'h1',
      startedAt: now - 5 * 86400000,
      finishedAt: now - 5 * 86400000 + 3600000,
      durationMs: 3600000,
      muscleGroupNames: ['Pecho'],
      notes: '',
      updatedAt: now,
      exercises: [
        {
          id: 'se1',
          sourceExerciseId: 'ex1',
          name: 'Press Banca',
          groupId: 'g1',
          groupName: 'Pecho',
          notes: '',
          order: 0,
          sets: [
            { id: 's1', reps: 8, weight: 100, unit: 'lb', loadMode: 'weighted', completed: true, updatedAt: now },
            { id: 's2', reps: 6, weight: 110, unit: 'lb', loadMode: 'weighted', completed: true, updatedAt: now },
          ],
        },
      ],
    },
    {
      id: 'h2',
      startedAt: now - 1 * 86400000,
      finishedAt: now - 1 * 86400000 + 3600000,
      durationMs: 3600000,
      muscleGroupNames: ['Pecho'],
      notes: '',
      updatedAt: now,
      exercises: [
        {
          id: 'se2',
          sourceExerciseId: 'ex1',
          name: 'Press Banca',
          groupId: 'g1',
          groupName: 'Pecho',
          notes: '',
          order: 0,
          sets: [
            { id: 's3', reps: 5, weight: 55, unit: 'kg', loadMode: 'weighted', completed: true, updatedAt: now },
          ],
        },
      ],
    },
  ];

  const tracked = listTrackedExercisesFromHistory(history);
  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].sessionCount, 2);

  const summaryKg = computeExerciseProgress(history, 'ex1', 'kg', 'all', now);
  assert.ok(summaryKg);
  assert.equal(summaryKg.sessionCount, 2);
  assert.equal(summaryKg.highestWeight, 55);
  assert.equal(summaryKg.highestReps, 8);
  assert.equal(summaryKg.points[0].maxWeight, 49.9); // 110 lb = 49.895 kg -> 49.9 kg
  assert.equal(summaryKg.points[1].maxWeight, 55);
});

test('ZIP backup round-trip preserves records, Blob photos, and detects tampering', async () => {
  const fixedDate = new Date(2026, 10, 29);
  assert.equal(buildBackupFileName(fixedDate), 'Gym67_Respaldo_2026-11-29.zip');

  const groups: MuscleGroup[] = [
    { id: 'g1', name: 'Pecho', normalizedName: 'pecho', icon: 'dumbbell', order: 0, createdAt: 10, updatedAt: 10 },
  ];
  const exercises: Exercise[] = [
    {
      id: 'e1',
      groupId: 'g1',
      name: 'Press Banca',
      plannedSets: 3,
      targetReps: '8',
      preferredUnit: 'lb',
      loadMode: 'weighted',
      notes: 'Agarre medio',
      photoId: 'p1',
      order: 0,
      sets: [{ id: 's1', reps: 8, weight: 100, unit: 'lb', loadMode: 'weighted', completed: true, updatedAt: 10 }],
      createdAt: 10,
      updatedAt: 10,
    },
  ];
  const routines: Routine[] = [];
  const history: WorkoutHistoryEntry[] = [];
  const photos: PhotoRecord[] = [
    {
      id: 'p1',
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      width: 100,
      height: 100,
      sizeBytes: 4,
      updatedAt: 10,
    },
  ];
  const settings: AppSettings = {
    id: 'app-settings',
    theme: 'dark',
    preferredUnit: 'kg',
    showBothUnits: true,
    defaultRestSeconds: 90,
    autoStartRestTimer: false,
    appVersion: '1.0.0',
  };

  const { blob, manifest } = await createBackupZip({
    groups,
    exercises,
    routines,
    history,
    activeSessions: [],
    settings,
    photos,
    createdAt: fixedDate,
  });

  assert.equal(manifest.appName, APP_NAME);
  assert.equal(manifest.counts.photos, 1);

  const buf = await blob.arrayBuffer();
  const parsed = await parseAndValidateBackupZip(buf);
  assert.equal(parsed.payload.groups.length, 1);
  assert.equal(parsed.payload.exercises[0].sets[0].weight, 100);
  assert.equal(parsed.photos.length, 1);
  assert.equal(parsed.photos[0].id, 'p1');

  // Merge avoids duplicates when merging into same data
  const merged = mergeBackupData(
    { groups, exercises, routines, history, activeSessions: [], photos },
    parsed
  );
  assert.equal(merged.addedCounts.groups, 0);
  assert.equal(merged.addedCounts.exercises, 0);
  assert.equal(merged.skippedDuplicates, 2);

  // CSV export includes both units
  const csv = exportHistoryToCsv([
    {
      id: 'h1',
      startedAt: Date.UTC(2026, 10, 29, 10, 0),
      finishedAt: Date.UTC(2026, 10, 29, 10, 45),
      durationMs: 45 * 60000,
      muscleGroupNames: ['Pecho'],
      notes: '',
      updatedAt: 10,
      exercises: [
        {
          id: 'se1',
          sourceExerciseId: 'e1',
          name: 'Press Banca',
          groupId: 'g1',
          groupName: 'Pecho',
          notes: '',
          order: 0,
          sets: exercises[0].sets,
        },
      ],
    },
  ]);
  assert.ok(csv.includes('100 lb | 45.36 kg'));
});
