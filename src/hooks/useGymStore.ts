import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STORES,
  clearAllLocalData,
  commitFullDatabaseSnapshot,
  deleteRecord,
  loadAllLocalData,
  putManyRecords,
  putRecord,
  replaceStoreRecords,
  requestAndInspectStorage,
  type StorageStatusInfo,
} from '../db/indexedDb';
import type {
  ActiveSession,
  AppSettings,
  Exercise,
  ExerciseSetRecord,
  GroupIconKey,
  LoadMode,
  MuscleGroup,
  PhotoRecord,
  Routine,
  RoutineExercise,
  SaveState,
  SessionExerciseSnapshot,
  WeightUnit,
  WorkoutHistoryEntry,
} from '../types/gym';
import {
  createBackupZip,
  mergeBackupData,
  type ParsedBackupPackage,
} from '../utils/backup';
import { compressImageFileToPhotoRecord } from '../utils/images';
import { createId, isDuplicateGroupName, normalizeText } from '../utils/validation';

export function useGymStore() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);

  const [groups, setGroups] = useState<MuscleGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [storageInfo, setStorageInfo] = useState<StorageStatusInfo>({
    persisted: false,
    supported: false,
    usageBytes: null,
    quotaBytes: null,
  });

  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const photoUrlsRef = useRef<Record<string, string>>({});

  const syncPhotoUrls = useCallback((nextPhotos: PhotoRecord[]) => {
    const nextMap: Record<string, string> = {};
    const prevMap = photoUrlsRef.current;

    for (const p of nextPhotos) {
      if (prevMap[p.id]) {
        nextMap[p.id] = prevMap[p.id];
      } else {
        nextMap[p.id] = URL.createObjectURL(p.blob);
      }
    }

    for (const [oldId, url] of Object.entries(prevMap)) {
      if (!nextMap[oldId]) {
        URL.revokeObjectURL(url);
      }
    }

    photoUrlsRef.current = nextMap;
    setPhotoUrls(nextMap);
  }, []);

  useEffect(() => {
    return () => {
      for (const url of Object.values(photoUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const applyThemeClass = useCallback((theme: 'dark' | 'light') => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#121212' : '#F7F7F8');
    }
  }, []);

  const refreshStorageInfo = useCallback(async () => {
    const info = await requestAndInspectStorage();
    setStorageInfo(info);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await loadAllLocalData();
        if (!mounted) return;
        setGroups(data.groups);
        setExercises(data.exercises);
        setRoutines(data.routines);
        setActiveSessions(data.activeSessions);
        setHistory(data.history);
        setPhotos(data.photos);
        setSettings(data.settings);
        applyThemeClass(data.settings.theme);
        syncPhotoUrls(data.photos);
        const info = await requestAndInspectStorage();
        if (mounted) setStorageInfo(info);
      } catch (err) {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : 'Error al cargar la base de datos local.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [applyThemeClass, syncPhotoUrls]);

  const runPersistedWrite = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    setSaveState('saving');
    setSaveError(null);
    try {
      const result = await operation();
      setSaveState('saved');
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar en IndexedDB';
      setSaveState('error');
      setSaveError(msg);
      throw err;
    }
  }, []);

  // --- Settings ---
  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next: AppSettings = { ...settings, ...patch, id: 'app-settings' };
      setSettings(next);
      if (patch.theme) {
        applyThemeClass(patch.theme);
      }
      await runPersistedWrite(() => putRecord(STORES.SETTINGS, next));
    },
    [applyThemeClass, runPersistedWrite, settings]
  );

  // --- Muscle Groups ---
  const createGroup = useCallback(
    async (name: string, icon: GroupIconKey): Promise<MuscleGroup> => {
      const trimmed = name.trim().replace(/\s+/g, ' ');
      if (!trimmed) {
        throw new Error('El nombre del grupo muscular es obligatorio.');
      }
      if (isDuplicateGroupName(trimmed, groups)) {
        throw new Error(`Ya existe un grupo muscular llamado "${trimmed}".`);
      }
      const now = Date.now();
      const maxOrder = groups.reduce((acc, g) => Math.max(acc, g.order), -1);
      const created: MuscleGroup = {
        id: createId('grp'),
        name: trimmed,
        normalizedName: normalizeText(trimmed),
        icon,
        order: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...groups, created].sort((a, b) => a.order - b.order);
      setGroups(next);
      await runPersistedWrite(() => putRecord(STORES.GROUPS, created));
      return created;
    },
    [groups, runPersistedWrite]
  );

  const updateGroup = useCallback(
    async (groupId: string, name: string, icon: GroupIconKey): Promise<MuscleGroup> => {
      const trimmed = name.trim().replace(/\s+/g, ' ');
      if (!trimmed) {
        throw new Error('El nombre del grupo muscular es obligatorio.');
      }
      if (isDuplicateGroupName(trimmed, groups, groupId)) {
        throw new Error(`Ya existe otro grupo muscular llamado "${trimmed}".`);
      }
      const existing = groups.find((g) => g.id === groupId);
      if (!existing) throw new Error('Grupo no encontrado.');
      const updated: MuscleGroup = {
        ...existing,
        name: trimmed,
        normalizedName: normalizeText(trimmed),
        icon,
        updatedAt: Date.now(),
      };
      const next = groups.map((g) => (g.id === groupId ? updated : g));
      setGroups(next);
      await runPersistedWrite(() => putRecord(STORES.GROUPS, updated));
      return updated;
    },
    [groups, runPersistedWrite]
  );

  const deleteGroup = useCallback(
    async (groupId: string) => {
      const relatedExercises = exercises.filter((e) => e.groupId === groupId);
      const relatedPhotoIds = new Set(
        relatedExercises.map((e) => e.photoId).filter((id): id is string => Boolean(id))
      );

      const nextGroups = groups
        .filter((g) => g.id !== groupId)
        .map((g, idx) => ({ ...g, order: idx }));
      const nextExercises = exercises.filter((e) => e.groupId !== groupId);
      const nextPhotos = photos.filter((p) => !relatedPhotoIds.has(p.id));

      setGroups(nextGroups);
      setExercises(nextExercises);
      if (relatedPhotoIds.size > 0) {
        setPhotos(nextPhotos);
        syncPhotoUrls(nextPhotos);
      }

      await runPersistedWrite(async () => {
        await deleteRecord(STORES.GROUPS, groupId);
        await putManyRecords(STORES.GROUPS, nextGroups);
        for (const ex of relatedExercises) {
          await deleteRecord(STORES.EXERCISES, ex.id);
        }
        for (const pid of relatedPhotoIds) {
          await deleteRecord(STORES.PHOTOS, pid);
        }
      });
    },
    [exercises, groups, photos, runPersistedWrite, syncPhotoUrls]
  );

  const reorderGroups = useCallback(
    async (orderedIds: string[]) => {
      const map = new Map(groups.map((g) => [g.id, g]));
      const now = Date.now();
      const reordered: MuscleGroup[] = orderedIds
        .map((id, idx) => {
          const item = map.get(id);
          return item ? { ...item, order: idx, updatedAt: now } : null;
        })
        .filter((g): g is MuscleGroup => g !== null);

      setGroups(reordered);
      await runPersistedWrite(() => putManyRecords(STORES.GROUPS, reordered));
    },
    [groups, runPersistedWrite]
  );

  // --- Photos ---
  const savePhotoFile = useCallback(
    async (file: File, replaceId?: string): Promise<PhotoRecord> => {
      const record = await compressImageFileToPhotoRecord(file, replaceId);
      if (replaceId && photoUrlsRef.current[replaceId]) {
        URL.revokeObjectURL(photoUrlsRef.current[replaceId]);
        delete photoUrlsRef.current[replaceId];
      }
      const nextPhotos = [...photos.filter((p) => p.id !== record.id), record];
      setPhotos(nextPhotos);
      syncPhotoUrls(nextPhotos);
      await runPersistedWrite(() => putRecord(STORES.PHOTOS, record));
      refreshStorageInfo();
      return record;
    },
    [photos, refreshStorageInfo, runPersistedWrite, syncPhotoUrls]
  );

  const removePhoto = useCallback(
    async (photoId: string) => {
      const nextPhotos = photos.filter((p) => p.id !== photoId);
      setPhotos(nextPhotos);
      syncPhotoUrls(nextPhotos);
      await runPersistedWrite(() => deleteRecord(STORES.PHOTOS, photoId));
    },
    [photos, runPersistedWrite, syncPhotoUrls]
  );

  // --- Exercises ---
  const createExercise = useCallback(
    async (input: {
      groupId: string;
      name: string;
      plannedSets: number;
      targetReps: string;
      referenceWeight?: number;
      preferredUnit: WeightUnit;
      loadMode: LoadMode;
      equipment?: string;
      notes: string;
      photoFile?: File | null;
    }): Promise<Exercise> => {
      const trimmed = input.name.trim().replace(/\s+/g, ' ');
      if (!trimmed) {
        throw new Error('El nombre del ejercicio es obligatorio.');
      }

      let photoId: string | undefined;
      if (input.photoFile) {
        const photoRec = await savePhotoFile(input.photoFile);
        photoId = photoRec.id;
      }

      const now = Date.now();
      const groupExercises = exercises.filter((e) => e.groupId === input.groupId);
      const maxOrder = groupExercises.reduce((acc, e) => Math.max(acc, e.order), -1);

      const initialSetsCount = Math.max(0, input.plannedSets);
      const defaultSets: ExerciseSetRecord[] = Array.from({ length: initialSetsCount }, () => ({
        id: createId('set'),
        reps: Number.parseInt(input.targetReps, 10) || 0,
        weight: input.loadMode === 'bodyweight' ? 0 : input.referenceWeight ?? 0,
        unit: input.preferredUnit,
        loadMode: input.loadMode,
        completed: false,
        updatedAt: now,
      }));

      const created: Exercise = {
        id: createId('ex'),
        groupId: input.groupId,
        name: trimmed,
        plannedSets: input.plannedSets,
        targetReps: input.targetReps.trim(),
        referenceWeight: input.referenceWeight,
        preferredUnit: input.preferredUnit,
        loadMode: input.loadMode,
        equipment: input.equipment?.trim() || undefined,
        notes: input.notes.trim(),
        photoId,
        order: maxOrder + 1,
        sets: defaultSets,
        createdAt: now,
        updatedAt: now,
      };

      const next = [...exercises, created];
      setExercises(next);
      await runPersistedWrite(() => putRecord(STORES.EXERCISES, created));
      return created;
    },
    [exercises, runPersistedWrite, savePhotoFile]
  );

  const updateExercise = useCallback(
    async (
      exerciseId: string,
      patch: Partial<
        Omit<Exercise, 'id' | 'createdAt'> & {
          photoFile?: File | null;
          removeExistingPhoto?: boolean;
        }
      >
    ): Promise<Exercise> => {
      const existing = exercises.find((e) => e.id === exerciseId);
      if (!existing) throw new Error('Ejercicio no encontrado.');

      let nextPhotoId = existing.photoId;
      if (patch.removeExistingPhoto && existing.photoId) {
        await removePhoto(existing.photoId);
        nextPhotoId = undefined;
      }
      if (patch.photoFile) {
        const photoRec = await savePhotoFile(patch.photoFile, existing.photoId);
        nextPhotoId = photoRec.id;
      }

      const { photoFile: _pf, removeExistingPhoto: _rm, ...cleanPatch } = patch;
      const updated: Exercise = {
        ...existing,
        ...cleanPatch,
        name: cleanPatch.name !== undefined ? cleanPatch.name.trim().replace(/\s+/g, ' ') : existing.name,
        photoId: nextPhotoId,
        updatedAt: Date.now(),
      };

      if (!updated.name) {
        throw new Error('El nombre del ejercicio es obligatorio.');
      }

      const next = exercises.map((e) => (e.id === exerciseId ? updated : e));
      setExercises(next);
      await runPersistedWrite(() => putRecord(STORES.EXERCISES, updated));
      return updated;
    },
    [exercises, removePhoto, runPersistedWrite, savePhotoFile]
  );

  const duplicateExercise = useCallback(
    async (exerciseId: string): Promise<Exercise> => {
      const src = exercises.find((e) => e.id === exerciseId);
      if (!src) throw new Error('Ejercicio no encontrado.');
      const now = Date.now();
      const groupExercises = exercises.filter((e) => e.groupId === src.groupId);
      const maxOrder = groupExercises.reduce((acc, e) => Math.max(acc, e.order), -1);

      let duplicatedPhotoId: string | undefined;
      if (src.photoId) {
        const srcPhoto = photos.find((p) => p.id === src.photoId);
        if (srcPhoto) {
          const clonedPhoto: PhotoRecord = {
            ...srcPhoto,
            id: createId('photo'),
            updatedAt: now,
          };
          const nextPhotos = [...photos, clonedPhoto];
          setPhotos(nextPhotos);
          syncPhotoUrls(nextPhotos);
          await runPersistedWrite(() => putRecord(STORES.PHOTOS, clonedPhoto));
          duplicatedPhotoId = clonedPhoto.id;
        }
      }

      const copy: Exercise = {
        ...src,
        id: createId('ex'),
        name: `${src.name} (copia)`,
        photoId: duplicatedPhotoId,
        order: maxOrder + 1,
        sets: src.sets.map((s) => ({ ...s, id: createId('set'), completed: false, updatedAt: now })),
        createdAt: now,
        updatedAt: now,
      };
      const next = [...exercises, copy];
      setExercises(next);
      await runPersistedWrite(() => putRecord(STORES.EXERCISES, copy));
      return copy;
    },
    [exercises, photos, runPersistedWrite, syncPhotoUrls]
  );

  const deleteExercise = useCallback(
    async (exerciseId: string) => {
      const target = exercises.find((e) => e.id === exerciseId);
      if (!target) return;
      const nextExercises = exercises.filter((e) => e.id !== exerciseId);
      setExercises(nextExercises);

      // Remove from routines as well without deleting history snapshots
      const nextRoutines = routines.map((r) => ({
        ...r,
        exercises: r.exercises
          .filter((re) => re.exerciseId !== exerciseId)
          .map((re, idx) => ({ ...re, order: idx })),
      }));
      setRoutines(nextRoutines);

      if (target.photoId) {
        await removePhoto(target.photoId);
      }

      await runPersistedWrite(async () => {
        await deleteRecord(STORES.EXERCISES, exerciseId);
        await putManyRecords(STORES.ROUTINES, nextRoutines);
      });
    },
    [exercises, removePhoto, routines, runPersistedWrite]
  );

  const reorderExercisesInGroup = useCallback(
    async (groupId: string, orderedExerciseIds: string[]) => {
      const now = Date.now();
      const orderMap = new Map(orderedExerciseIds.map((id, idx) => [id, idx]));
      const updatedItems: Exercise[] = [];
      const nextExercises = exercises.map((e) => {
        if (e.groupId === groupId && orderMap.has(e.id)) {
          const item = { ...e, order: orderMap.get(e.id)!, updatedAt: now };
          updatedItems.push(item);
          return item;
        }
        return e;
      });
      setExercises(nextExercises);
      await runPersistedWrite(() => putManyRecords(STORES.EXERCISES, updatedItems));
    },
    [exercises, runPersistedWrite]
  );

  const moveExerciseToGroup = useCallback(
    async (exerciseId: string, targetGroupId: string) => {
      const ex = exercises.find((e) => e.id === exerciseId);
      if (!ex || ex.groupId === targetGroupId) return;
      const targetCount = exercises.filter((e) => e.groupId === targetGroupId).length;
      await updateExercise(exerciseId, { groupId: targetGroupId, order: targetCount });
    },
    [exercises, updateExercise]
  );

  const updateExerciseSets = useCallback(
    async (exerciseId: string, sets: ExerciseSetRecord[]) => {
      await updateExercise(exerciseId, { sets });
    },
    [updateExercise]
  );

  // --- Routines ---
  const createRoutine = useCallback(
    async (input: {
      name: string;
      days: Routine['days'];
      notes: string;
      exercises: RoutineExercise[];
    }): Promise<Routine> => {
      const trimmed = input.name.trim().replace(/\s+/g, ' ');
      if (!trimmed) throw new Error('El nombre de la rutina es obligatorio.');
      const now = Date.now();
      const created: Routine = {
        id: createId('rtn'),
        name: trimmed,
        days: input.days,
        notes: input.notes.trim(),
        exercises: input.exercises.map((re, idx) => ({ ...re, order: idx })),
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...routines];
      setRoutines(next);
      await runPersistedWrite(() => putRecord(STORES.ROUTINES, created));
      return created;
    },
    [routines, runPersistedWrite]
  );

  const updateRoutine = useCallback(
    async (routineId: string, patch: Partial<Omit<Routine, 'id' | 'createdAt'>>) => {
      const existing = routines.find((r) => r.id === routineId);
      if (!existing) throw new Error('Rutina no encontrada.');
      const updated: Routine = {
        ...existing,
        ...patch,
        name: patch.name !== undefined ? patch.name.trim().replace(/\s+/g, ' ') : existing.name,
        exercises: (patch.exercises ?? existing.exercises).map((re, idx) => ({ ...re, order: idx })),
        updatedAt: Date.now(),
      };
      if (!updated.name) throw new Error('El nombre de la rutina es obligatorio.');
      const next = routines.map((r) => (r.id === routineId ? updated : r));
      setRoutines(next);
      await runPersistedWrite(() => putRecord(STORES.ROUTINES, updated));
      return updated;
    },
    [routines, runPersistedWrite]
  );

  const duplicateRoutine = useCallback(
    async (routineId: string) => {
      const src = routines.find((r) => r.id === routineId);
      if (!src) return;
      const now = Date.now();
      const copy: Routine = {
        ...src,
        id: createId('rtn'),
        name: `${src.name} (copia)`,
        exercises: src.exercises.map((re, idx) => ({ ...re, id: createId('re'), order: idx })),
        createdAt: now,
        updatedAt: now,
      };
      const next = [copy, ...routines];
      setRoutines(next);
      await runPersistedWrite(() => putRecord(STORES.ROUTINES, copy));
    },
    [routines, runPersistedWrite]
  );

  const deleteRoutine = useCallback(
    async (routineId: string) => {
      const next = routines.filter((r) => r.id !== routineId);
      setRoutines(next);
      await runPersistedWrite(() => deleteRecord(STORES.ROUTINES, routineId));
    },
    [routines, runPersistedWrite]
  );

  // --- Active Workout Sessions ---
  const buildSnapshotFromExercise = useCallback(
    (ex: Exercise, order: number, plannedSetsOverride?: number): SessionExerciseSnapshot => {
      const now = Date.now();
      const groupName = groups.find((g) => g.id === ex.groupId)?.name || 'Sin grupo';

      // Create independent sets for this session (using existing sets or planned count)
      const count = plannedSetsOverride ?? (ex.sets.length > 0 ? ex.sets.length : Math.max(1, ex.plannedSets));
      const sets: ExerciseSetRecord[] = Array.from({ length: count }, (_, idx) => {
        const template = ex.sets[idx] ?? ex.sets[ex.sets.length - 1];
        return {
          id: createId('sset'),
          reps: template ? template.reps : Number.parseInt(ex.targetReps, 10) || 0,
          weight: template
            ? template.weight
            : ex.loadMode === 'bodyweight'
              ? 0
              : ex.referenceWeight ?? 0,
          unit: template ? template.unit : ex.preferredUnit,
          loadMode: template ? template.loadMode : ex.loadMode,
          completed: false,
          updatedAt: now,
        };
      });

      return {
        id: createId('sex'),
        sourceExerciseId: ex.id,
        name: ex.name,
        groupId: ex.groupId,
        groupName,
        equipment: ex.equipment,
        notes: ex.notes,
        photoId: ex.photoId,
        order,
        sets,
      };
    },
    [groups]
  );

  const startEmptyWorkout = useCallback(async (): Promise<ActiveSession> => {
    const now = Date.now();
    const session: ActiveSession = {
      id: createId('act'),
      startedAt: now,
      totalPausedMs: 0,
      status: 'active',
      exercises: [],
      notes: '',
      updatedAt: now,
    };
    const next = [session, ...activeSessions];
    setActiveSessions(next);
    await runPersistedWrite(() => putRecord(STORES.ACTIVE_SESSIONS, session));
    return session;
  }, [activeSessions, runPersistedWrite]);

  const startWorkoutFromRoutine = useCallback(
    async (routine: Routine): Promise<ActiveSession> => {
      const now = Date.now();
      const sortedRoutineExercises = [...routine.exercises].sort((a, b) => a.order - b.order);
      const snapshots: SessionExerciseSnapshot[] = [];

      sortedRoutineExercises.forEach((re) => {
        const ex = exercises.find((item) => item.id === re.exerciseId);
        if (ex) {
          snapshots.push(buildSnapshotFromExercise(ex, snapshots.length, re.plannedSets));
        }
      });

      const session: ActiveSession = {
        id: createId('act'),
        routineId: routine.id,
        routineName: routine.name,
        startedAt: now,
        totalPausedMs: 0,
        status: 'active',
        exercises: snapshots,
        notes: routine.notes || '',
        updatedAt: now,
      };
      const next = [session, ...activeSessions];
      setActiveSessions(next);
      await runPersistedWrite(() => putRecord(STORES.ACTIVE_SESSIONS, session));
      return session;
    },
    [activeSessions, buildSnapshotFromExercise, exercises, runPersistedWrite]
  );

  const updateActiveSession = useCallback(
    async (sessionId: string, updater: (prev: ActiveSession) => ActiveSession) => {
      const current = activeSessions.find((s) => s.id === sessionId);
      if (!current) return;
      const updated = { ...updater(current), updatedAt: Date.now() };
      const next = activeSessions.map((s) => (s.id === sessionId ? updated : s));
      setActiveSessions(next);
      await runPersistedWrite(() => putRecord(STORES.ACTIVE_SESSIONS, updated));
    },
    [activeSessions, runPersistedWrite]
  );

  const addExerciseToActiveSession = useCallback(
    async (sessionId: string, exercise: Exercise) => {
      await updateActiveSession(sessionId, (prev) => {
        const snapshot = buildSnapshotFromExercise(exercise, prev.exercises.length);
        return {
          ...prev,
          exercises: [...prev.exercises, snapshot],
        };
      });
    },
    [buildSnapshotFromExercise, updateActiveSession]
  );

  const togglePauseActiveSession = useCallback(
    async (sessionId: string) => {
      const now = Date.now();
      await updateActiveSession(sessionId, (prev) => {
        if (prev.status === 'active') {
          return { ...prev, status: 'paused', pausedAt: now };
        }
        const pausedDuration = prev.pausedAt ? Math.max(0, now - prev.pausedAt) : 0;
        return {
          ...prev,
          status: 'active',
          pausedAt: undefined,
          totalPausedMs: prev.totalPausedMs + pausedDuration,
        };
      });
    },
    [updateActiveSession]
  );

  const discardActiveSession = useCallback(
    async (sessionId: string) => {
      const next = activeSessions.filter((s) => s.id !== sessionId);
      setActiveSessions(next);
      await runPersistedWrite(() => deleteRecord(STORES.ACTIVE_SESSIONS, sessionId));
    },
    [activeSessions, runPersistedWrite]
  );

  const finishActiveSession = useCallback(
    async (sessionId: string): Promise<WorkoutHistoryEntry | null> => {
      const session = activeSessions.find((s) => s.id === sessionId);
      if (!session) return null;

      const now = Date.now();
      const extraPaused =
        session.status === 'paused' && session.pausedAt ? Math.max(0, now - session.pausedAt) : 0;
      const durationMs = Math.max(0, now - session.startedAt - session.totalPausedMs - extraPaused);

      const groupNames = Array.from(
        new Set(session.exercises.map((ex) => ex.groupName).filter(Boolean))
      );

      // Deep-clone exercise snapshots & sets so history stays 100% immutable from library/routine changes
      const frozenExercises: SessionExerciseSnapshot[] = session.exercises.map((ex, idx) => ({
        ...ex,
        order: idx,
        sets: ex.sets.map((s) => ({ ...s })),
      }));

      const entry: WorkoutHistoryEntry = {
        id: createId('hist'),
        routineId: session.routineId,
        routineName: session.routineName,
        startedAt: session.startedAt,
        finishedAt: now,
        durationMs,
        muscleGroupNames: groupNames,
        exercises: frozenExercises,
        notes: session.notes,
        updatedAt: now,
      };

      const nextActive = activeSessions.filter((s) => s.id !== sessionId);
      const nextHistory = [entry, ...history].sort((a, b) => b.finishedAt - a.finishedAt);

      setActiveSessions(nextActive);
      setHistory(nextHistory);

      await runPersistedWrite(async () => {
        await putRecord(STORES.HISTORY, entry);
        await deleteRecord(STORES.ACTIVE_SESSIONS, sessionId);
      });

      return entry;
    },
    [activeSessions, history, runPersistedWrite]
  );

  // --- History ---
  const updateHistoryEntry = useCallback(
    async (entryId: string, updater: (prev: WorkoutHistoryEntry) => WorkoutHistoryEntry) => {
      const existing = history.find((h) => h.id === entryId);
      if (!existing) return;
      const updated = { ...updater(existing), updatedAt: Date.now() };
      const next = history
        .map((h) => (h.id === entryId ? updated : h))
        .sort((a, b) => b.finishedAt - a.finishedAt);
      setHistory(next);
      await runPersistedWrite(() => putRecord(STORES.HISTORY, updated));
    },
    [history, runPersistedWrite]
  );

  const deleteHistoryEntry = useCallback(
    async (entryId: string) => {
      const next = history.filter((h) => h.id !== entryId);
      setHistory(next);
      await runPersistedWrite(() => deleteRecord(STORES.HISTORY, entryId));
    },
    [history, runPersistedWrite]
  );

  // --- Backup & Restore ---
  const exportFullBackupZip = useCallback(async () => {
    const now = new Date();
    const result = await createBackupZip({
      groups,
      exercises,
      routines,
      history,
      activeSessions,
      settings,
      photos,
      createdAt: now,
    });
    const updatedSettings: AppSettings = {
      ...settings,
      lastBackupAt: now.getTime(),
    };
    setSettings(updatedSettings);
    await runPersistedWrite(() => putRecord(STORES.SETTINGS, updatedSettings));
    return result;
  }, [activeSessions, exercises, groups, history, photos, routines, runPersistedWrite, settings]);

  const restoreFromParsedBackup = useCallback(
    async (parsed: ParsedBackupPackage, mode: 'replace' | 'merge') => {
      if (mode === 'replace') {
        const snapshot = {
          groups: [...parsed.payload.groups].sort((a, b) => a.order - b.order),
          exercises: [...parsed.payload.exercises].sort((a, b) => a.order - b.order),
          routines: [...parsed.payload.routines].sort((a, b) => b.updatedAt - a.updatedAt),
          activeSessions: [...parsed.payload.activeSessions],
          history: [...parsed.payload.history].sort((a, b) => b.finishedAt - a.finishedAt),
          photos: parsed.photos,
          settings: {
            ...DEFAULT_SETTINGS,
            ...parsed.payload.settings,
            id: 'app-settings' as const,
            appVersion: DEFAULT_SETTINGS.appVersion,
          },
        };

        await runPersistedWrite(() => commitFullDatabaseSnapshot(snapshot));
        setGroups(snapshot.groups);
        setExercises(snapshot.exercises);
        setRoutines(snapshot.routines);
        setActiveSessions(snapshot.activeSessions);
        setHistory(snapshot.history);
        setPhotos(snapshot.photos);
        setSettings(snapshot.settings);
        applyThemeClass(snapshot.settings.theme);
        syncPhotoUrls(snapshot.photos);
        await refreshStorageInfo();

        return {
          mode: 'replace' as const,
          addedCounts: {
            groups: snapshot.groups.length,
            exercises: snapshot.exercises.length,
            routines: snapshot.routines.length,
            history: snapshot.history.length,
            photos: snapshot.photos.length,
          },
          skippedDuplicates: 0,
        };
      }

      const merged = mergeBackupData(
        { groups, exercises, routines, history, activeSessions, photos },
        parsed
      );
      const snapshot = {
        groups: merged.groups.sort((a, b) => a.order - b.order),
        exercises: merged.exercises.sort((a, b) => a.order - b.order),
        routines: merged.routines.sort((a, b) => b.updatedAt - a.updatedAt),
        activeSessions: merged.activeSessions,
        history: merged.history.sort((a, b) => b.finishedAt - a.finishedAt),
        photos: merged.photos,
        settings,
      };

      await runPersistedWrite(() => commitFullDatabaseSnapshot(snapshot));
      setGroups(snapshot.groups);
      setExercises(snapshot.exercises);
      setRoutines(snapshot.routines);
      setActiveSessions(snapshot.activeSessions);
      setHistory(snapshot.history);
      setPhotos(snapshot.photos);
      syncPhotoUrls(snapshot.photos);
      await refreshStorageInfo();

      return {
        mode: 'merge' as const,
        addedCounts: merged.addedCounts,
        skippedDuplicates: merged.skippedDuplicates,
      };
    },
    [
      activeSessions,
      applyThemeClass,
      exercises,
      groups,
      history,
      photos,
      refreshStorageInfo,
      routines,
      runPersistedWrite,
      settings,
      syncPhotoUrls,
    ]
  );

  const resetEverything = useCallback(async () => {
    await runPersistedWrite(() => clearAllLocalData());
    setGroups([]);
    setExercises([]);
    setRoutines([]);
    setActiveSessions([]);
    setHistory([]);
    setPhotos([]);
    setSettings(DEFAULT_SETTINGS);
    applyThemeClass(DEFAULT_SETTINGS.theme);
    syncPhotoUrls([]);
    await refreshStorageInfo();
  }, [applyThemeClass, refreshStorageInfo, runPersistedWrite, syncPhotoUrls]);

  return {
    loading,
    loadError,
    saveState,
    saveError,
    groups,
    exercises,
    routines,
    activeSessions,
    history,
    photos,
    photoUrls,
    settings,
    storageInfo,
    refreshStorageInfo,
    updateSettings,
    createGroup,
    updateGroup,
    deleteGroup,
    reorderGroups,
    createExercise,
    updateExercise,
    duplicateExercise,
    deleteExercise,
    reorderExercisesInGroup,
    moveExerciseToGroup,
    updateExerciseSets,
    savePhotoFile,
    removePhoto,
    createRoutine,
    updateRoutine,
    duplicateRoutine,
    deleteRoutine,
    startEmptyWorkout,
    startWorkoutFromRoutine,
    updateActiveSession,
    addExerciseToActiveSession,
    togglePauseActiveSession,
    discardActiveSession,
    finishActiveSession,
    updateHistoryEntry,
    deleteHistoryEntry,
    exportFullBackupZip,
    restoreFromParsedBackup,
    resetEverything,
    replaceAllRoutinesDirect: (r: Routine[]) => replaceStoreRecords(STORES.ROUTINES, r),
  };
}
