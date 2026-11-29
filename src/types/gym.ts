export type WeightUnit = 'kg' | 'lb';

export type LoadMode = 'weighted' | 'bodyweight';

export type AppTab =
  | 'inicio'
  | 'entrenamiento'
  | 'rutinas'
  | 'historial'
  | 'progreso'
  | 'ajustes';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export type WeekDay =
  | 'lunes'
  | 'martes'
  | 'miercoles'
  | 'jueves'
  | 'viernes'
  | 'sabado'
  | 'domingo';

export type GroupIconKey =
  | 'dumbbell'
  | 'flame'
  | 'zap'
  | 'shield'
  | 'target'
  | 'heart'
  | 'activity'
  | 'award'
  | 'layers'
  | 'compass';

export interface MuscleGroup {
  id: string;
  name: string;
  normalizedName: string;
  icon: GroupIconKey;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface ExerciseSetRecord {
  id: string;
  reps: number;
  weight: number;
  unit: WeightUnit;
  loadMode: LoadMode;
  completed: boolean;
  note?: string;
  updatedAt: number;
}

export interface Exercise {
  id: string;
  groupId: string;
  name: string;
  plannedSets: number;
  targetReps: string;
  referenceWeight?: number;
  preferredUnit: WeightUnit;
  loadMode: LoadMode;
  equipment?: string;
  notes: string;
  photoId?: string;
  order: number;
  sets: ExerciseSetRecord[];
  createdAt: number;
  updatedAt: number;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  order: number;
  plannedSets: number;
  targetReps: string;
}

export interface Routine {
  id: string;
  name: string;
  days: WeekDay[];
  notes: string;
  exercises: RoutineExercise[];
  createdAt: number;
  updatedAt: number;
}

export interface SessionExerciseSnapshot {
  id: string;
  sourceExerciseId: string;
  name: string;
  groupId: string;
  groupName: string;
  equipment?: string;
  notes: string;
  photoId?: string;
  order: number;
  sets: ExerciseSetRecord[];
}

export interface ActiveSession {
  id: string;
  routineId?: string;
  routineName?: string;
  startedAt: number;
  pausedAt?: number;
  totalPausedMs: number;
  status: 'active' | 'paused';
  exercises: SessionExerciseSnapshot[];
  notes: string;
  updatedAt: number;
}

export interface WorkoutHistoryEntry {
  id: string;
  routineId?: string;
  routineName?: string;
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  muscleGroupNames: string[];
  exercises: SessionExerciseSnapshot[];
  notes: string;
  updatedAt: number;
}

export interface PhotoRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  updatedAt: number;
}

export interface AppSettings {
  id: 'app-settings';
  theme: 'dark' | 'light';
  preferredUnit: WeightUnit;
  showBothUnits: boolean;
  defaultRestSeconds: number;
  autoStartRestTimer: boolean;
  lastBackupAt?: number;
  appVersion: string;
}

export interface BackupManifest {
  formatVersion: number;
  appName: string;
  appVersion: string;
  createdAt: string;
  checksum: string;
  counts: {
    groups: number;
    exercises: number;
    routines: number;
    history: number;
    activeSessions: number;
    photos: number;
  };
}

export interface SerializedPhotoMeta {
  id: string;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  updatedAt: number;
}

export interface BackupDataPayload {
  groups: MuscleGroup[];
  exercises: Exercise[];
  routines: Routine[];
  history: WorkoutHistoryEntry[];
  activeSessions: ActiveSession[];
  settings: AppSettings;
  photosMeta: SerializedPhotoMeta[];
}
