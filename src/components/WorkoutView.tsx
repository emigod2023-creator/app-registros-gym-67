import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Clock,
  CopyPlus,
  Dumbbell,
  History,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveSession,
  AppSettings,
  Exercise,
  MuscleGroup,
  Routine,
  SessionExerciseSnapshot,
  WorkoutHistoryEntry,
} from '../types/gym';
import { formatDualWeight } from '../utils/units';
import { createId, normalizeText } from '../utils/validation';
import { ConfirmDialog } from './ConfirmDialog';
import { PhotoViewerModal } from './PhotoViewerModal';
import { SetEditorBlock } from './SetEditorBlock';

interface WorkoutViewProps {
  activeSession: ActiveSession | null;
  routines: Routine[];
  groups: MuscleGroup[];
  exercises: Exercise[];
  history: WorkoutHistoryEntry[];
  photoUrls: Record<string, string>;
  settings: AppSettings;
  onStartEmpty: () => Promise<ActiveSession>;
  onStartFromRoutine: (routine: Routine) => Promise<ActiveSession>;
  onUpdateSession: (
    sessionId: string,
    updater: (prev: ActiveSession) => ActiveSession
  ) => Promise<void>;
  onAddExercise: (sessionId: string, exercise: Exercise) => Promise<void>;
  onTogglePause: (sessionId: string) => Promise<void>;
  onDiscard: (sessionId: string) => Promise<void>;
  onFinish: (sessionId: string) => Promise<WorkoutHistoryEntry | null>;
  onNavigateToHistory: () => void;
  onNavigateToLibrary: () => void;
}

function formatDurationClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playRestDoneBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio errors
  }
}

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  activeSession,
  routines,
  groups,
  exercises,
  history,
  photoUrls,
  settings,
  onStartEmpty,
  onStartFromRoutine,
  onUpdateSession,
  onAddExercise,
  onTogglePause,
  onDiscard,
  onFinish,
  onNavigateToHistory,
  onNavigateToLibrary,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [finishBanner, setFinishBanner] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{ title: string; url: string } | null>(null);

  // Optional Rest Timer
  const [restTargetSec, setRestTargetSec] = useState(settings.defaultRestSeconds || 90);
  const [restRemainingSec, setRestRemainingSec] = useState(settings.defaultRestSeconds || 90);
  const [restRunning, setRestRunning] = useState(false);

  useEffect(() => {
    setRestTargetSec(settings.defaultRestSeconds || 90);
    if (!restRunning) {
      setRestRemainingSec(settings.defaultRestSeconds || 90);
    }
  }, [settings.defaultRestSeconds, restRunning]);

  useEffect(() => {
    if (!activeSession) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession]);

  useEffect(() => {
    if (!restRunning) return;
    const id = window.setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          playRestDoneBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const elapsedMs = useMemo(() => {
    if (!activeSession) return 0;
    if (activeSession.status === 'paused' && activeSession.pausedAt) {
      return Math.max(0, activeSession.pausedAt - activeSession.startedAt - activeSession.totalPausedMs);
    }
    return Math.max(0, nowMs - activeSession.startedAt - activeSession.totalPausedMs);
  }, [activeSession, nowMs]);

  const lastRecordByExerciseId = useMemo(() => {
    const map = new Map<string, { date: number; snapshot: SessionExerciseSnapshot }>();
    const sorted = [...history].sort((a, b) => b.finishedAt - a.finishedAt);
    for (const h of sorted) {
      for (const ex of h.exercises) {
        if (!map.has(ex.sourceExerciseId)) {
          map.set(ex.sourceExerciseId, { date: h.finishedAt, snapshot: ex });
        }
      }
    }
    return map;
  }, [history]);

  const filteredLibraryExercises = useMemo(() => {
    const q = normalizeText(pickerSearch);
    return exercises
      .filter((e) => !q || normalizeText(e.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [exercises, pickerSearch]);

  const moveSessionExercise = (idx: number, dir: -1 | 1) => {
    if (!activeSession) return;
    const target = idx + dir;
    if (target < 0 || target >= activeSession.exercises.length) return;
    void onUpdateSession(activeSession.id, (prev) => {
      const next = [...prev.exercises];
      const [removed] = next.splice(idx, 1);
      next.splice(target, 0, removed);
      return { ...prev, exercises: next.map((ex, i) => ({ ...ex, order: i })) };
    });
  };

  const removeSessionExercise = (sessionExerciseId: string) => {
    if (!activeSession) return;
    void onUpdateSession(activeSession.id, (prev) => ({
      ...prev,
      exercises: prev.exercises
        .filter((ex) => ex.id !== sessionExerciseId)
        .map((ex, i) => ({ ...ex, order: i })),
    }));
  };

  const applyLastRecordToSessionExercise = (
    sessionExerciseId: string,
    lastSnapshot: SessionExerciseSnapshot
  ) => {
    if (!activeSession) return;
    const now = Date.now();
    void onUpdateSession(activeSession.id, (prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id === sessionExerciseId
          ? {
              ...ex,
              sets: lastSnapshot.sets.map((s) => ({
                ...s,
                id: createId('sset'),
                completed: false,
                updatedAt: now,
              })),
            }
          : ex
      ),
    }));
  };

  // --- No active session screen ---
  if (!activeSession) {
    return (
      <div className="space-y-6">
        {finishBanner && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-500/15 border border-emerald-500/35 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{finishBanner}</span>
            </div>
            <button
              type="button"
              onClick={onNavigateToHistory}
              className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Ver en historial
            </button>
          </div>
        )}

        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Iniciar entrenamiento
          </h1>
          <p className="mt-1.5 text-sm text-neutral-600 dark:text-[#999999]">
            Comienza una sesión libre desde cero o elige una de tus rutinas guardadas. Tu progreso
            se guarda automáticamente en todo momento.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setFinishBanner(null);
                void onStartEmpty();
              }}
              className="min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Entrenamiento libre vacío</span>
            </button>

            {exercises.length === 0 && (
              <button
                type="button"
                onClick={onNavigateToLibrary}
                className="min-h-[48px] px-5 py-3 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 inline-flex items-center gap-2"
              >
                <Dumbbell className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
                <span>Ir a biblioteca de ejercicios</span>
              </button>
            )}
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6">
          <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Iniciar desde una rutina
          </h2>

          {routines.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500 dark:text-[#999999]">
              Aún no tienes rutinas creadas. Puedes crearlas en la sección <strong>Rutinas</strong> o
              empezar un entrenamiento libre ahora mismo.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {routines.map((routine) => (
                <div
                  key={routine.id}
                  className="rounded-2xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5] truncate">
                      {routine.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-[#999999]">
                      {routine.exercises.length}{' '}
                      {routine.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}
                      {routine.days.length > 0 && ` · ${routine.days.join(', ')}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFinishBanner(null);
                      void onStartFromRoutine(routine);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Iniciar</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // --- Active Workout Session View ---
  const completedSetsTotal = activeSession.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );
  const totalSetsCount = activeSession.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  return (
    <div className="space-y-5">
      {/* Active Session Status & Timers */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-[#FF8A1F]/40 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E06D00] dark:text-[#FF8A1F]">
              <span>
                {activeSession.status === 'paused'
                  ? 'Entrenamiento en pausa'
                  : 'Entrenamiento en curso'}
              </span>
              {activeSession.routineName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Rutina: {activeSession.routineName}</span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#121212] dark:text-[#F5F5F5] flex items-center gap-3">
              <span className="font-mono-num" data-testid="workout-stopwatch">
                {formatDurationClock(elapsedMs)}
              </span>
              <span className="text-sm font-sans font-normal text-neutral-500 dark:text-[#999999]">
                {completedSetsTotal}/{totalSetsCount} series realizadas
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onTogglePause(activeSession.id)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 inline-flex items-center gap-2"
            >
              {activeSession.status === 'paused' ? (
                <>
                  <Play className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
                  <span>Continuar</span>
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 inline-flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Descartar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const saved = await onFinish(activeSession.id);
                  if (saved) {
                    setFinishBanner(
                      `Entrenamiento guardado (${saved.exercises.length} ejercicios) en el historial.`
                    );
                  }
                })();
              }}
              className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Finalizar y guardar</span>
            </button>
          </div>
        </div>

        {/* Optional Rest Timer */}
        <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Timer className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
            <span className="text-xs font-medium text-neutral-600 dark:text-[#999999]">
              Descanso opcional:
            </span>
            <span className="font-mono-num text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
              {formatDurationClock(restRemainingSec * 1000)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[60, 90, 120, 180].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setRestTargetSec(sec);
                  setRestRemainingSec(sec);
                  setRestRunning(false);
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono-num font-medium transition-colors ${
                  restTargetSec === sec
                    ? 'bg-[#FF8A1F]/20 text-[#E06D00] dark:text-[#FF8A1F]'
                    : 'bg-neutral-100 dark:bg-[#242424] text-neutral-600 dark:text-[#999999]'
                }`}
              >
                {sec}s
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                if (restRemainingSec === 0) setRestRemainingSec(restTargetSec);
                setRestRunning((r) => !r);
              }}
              aria-label={restRunning ? 'Pausar temporizador de descanso' : 'Iniciar temporizador de descanso'}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 inline-flex items-center gap-1"
            >
              {restRunning ? (
                <>
                  <Square className="w-3 h-3" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Iniciar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setRestRunning(false);
                setRestRemainingSec(restTargetSec);
              }}
              aria-label="Reiniciar temporizador de descanso"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-neutral-100 dark:bg-[#242424] text-neutral-500 hover:text-[#121212] dark:hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Session Notes & Add Exercise Button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <input
          type="text"
          aria-label="Notas generales del entrenamiento"
          value={activeSession.notes}
          onChange={(e) => {
            const val = e.target.value;
            void onUpdateSession(activeSession.id, (prev) => ({ ...prev, notes: val }));
          }}
          placeholder="Notas generales de la sesión (opcional)..."
          className="flex-1 min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 text-sm text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
        />

        <button
          type="button"
          onClick={() => {
            setPickerSearch('');
            setPickerOpen(true);
          }}
          className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Añadir ejercicio</span>
        </button>
      </div>

      {/* Session Exercises */}
      {activeSession.exercises.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-8 text-center">
          <p className="text-sm text-neutral-600 dark:text-[#999999]">
            Esta sesión aún no tiene ejercicios. Pulsa <strong>Añadir ejercicio</strong> para empezar a
            registrar tus series.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {activeSession.exercises.map((ex, idx) => {
            const lastInfo = lastRecordByExerciseId.get(ex.sourceExerciseId);
            const photoUrl = ex.photoId ? photoUrls[ex.photoId] : undefined;

            return (
              <article
                key={ex.id}
                className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoPreview({ title: ex.name, url: photoUrl })}
                        aria-label={`Ver fotografía de ${ex.name}`}
                        className="w-12 h-12 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700 shrink-0"
                      >
                        <img src={photoUrl} alt={ex.name} className="w-full h-full object-cover" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#E06D00] dark:text-[#FF8A1F]">
                        {ex.groupName}
                        {ex.equipment ? ` · ${ex.equipment}` : ''}
                      </div>
                      <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5] truncate">
                        {ex.name}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveSessionExercise(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Subir ${ex.name} en la sesión`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSessionExercise(idx, 1)}
                      disabled={idx === activeSession.exercises.length - 1}
                      aria-label={`Bajar ${ex.name} en la sesión`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSessionExercise(ex.id)}
                      aria-label={`Quitar ${ex.name} de la sesión`}
                      title="Quitar de esta sesión"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Last historical reference */}
                {lastInfo && (
                  <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-neutral-600 dark:text-[#B0B0B0] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#121212] dark:text-[#F5F5F5]">
                        <History className="w-3.5 h-3.5 text-[#FF8A1F]" aria-hidden="true" />
                        Último registro ({new Date(lastInfo.date).toLocaleDateString('es-ES')}):
                      </span>
                      <span className="font-mono-num">
                        {lastInfo.snapshot.sets
                          .map(
                            (s) =>
                              `${s.reps} × ${formatDualWeight(
                                s.weight,
                                s.unit,
                                s.loadMode,
                                settings.showBothUnits
                              )}`
                          )
                          .join(' · ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyLastRecordToSessionExercise(ex.id, lastInfo.snapshot)}
                      className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-white dark:bg-[#1B1B1B] text-[#E06D00] dark:text-[#FF8A1F] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] inline-flex items-center gap-1.5"
                    >
                      <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Usar como referencia</span>
                    </button>
                  </div>
                )}

                <SetEditorBlock
                  sets={ex.sets}
                  defaultUnit={settings.preferredUnit}
                  defaultLoadMode="weighted"
                  showBothUnits={settings.showBothUnits}
                  collapsible={false}
                  title="Series de la sesión"
                  onChangeSets={(nextSets) => {
                    void onUpdateSession(activeSession.id, (prev) => ({
                      ...prev,
                      exercises: prev.exercises.map((item) =>
                        item.id === ex.id ? { ...item, sets: nextSets } : item
                      ),
                    }));
                  }}
                  onSetCompleted={() => {
                    if (settings.autoStartRestTimer) {
                      setRestRemainingSec(restTargetSec);
                      setRestRunning(true);
                    }
                  }}
                />

                <input
                  type="text"
                  aria-label={`Notas para ${ex.name} en esta sesión`}
                  value={ex.notes}
                  onChange={(e) => {
                    const val = e.target.value;
                    void onUpdateSession(activeSession.id, (prev) => ({
                      ...prev,
                      exercises: prev.exercises.map((item) =>
                        item.id === ex.id ? { ...item, notes: val } : item
                      ),
                    }));
                  }}
                  placeholder={`Notas para ${ex.name} en esta sesión...`}
                  className="w-full min-h-[40px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-xs text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
                />
              </article>
            );
          })}
        </div>
      )}

      {/* Exercise Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Añadir ejercicio al entrenamiento"
        >
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="text-lg font-bold text-[#121212] dark:text-[#F5F5F5]">
                Elegir ejercicio de la biblioteca
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Cerrar selector de ejercicios"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800">
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Buscar ejercicio..."
                autoFocus
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredLibraryExercises.length === 0 ? (
                <div className="py-8 text-center text-sm text-neutral-500 dark:text-[#999999]">
                  No hay ejercicios disponibles en tu biblioteca. Crea ejercicios primero en Inicio.
                </div>
              ) : (
                filteredLibraryExercises.map((ex) => {
                  const groupName = groups.find((g) => g.id === ex.groupId)?.name || 'Sin grupo';
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        setPickerOpen(false);
                        void onAddExercise(activeSession.id, ex);
                      }}
                      className="w-full min-h-[54px] px-4 py-2.5 rounded-xl bg-neutral-50 dark:bg-[#242424] hover:border-[#FF8A1F] border border-neutral-200 dark:border-neutral-800 text-left flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5] truncate">
                          {ex.name}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-[#999999]">
                          {groupName} · {ex.plannedSets} series
                        </div>
                      </div>
                      <Plus className="w-5 h-5 text-[#FF8A1F] shrink-0" aria-hidden="true" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <PhotoViewerModal
        open={Boolean(photoPreview)}
        photoUrl={photoPreview?.url}
        title={photoPreview?.title ?? ''}
        onClose={() => setPhotoPreview(null)}
      />

      <ConfirmDialog
        open={confirmDiscard}
        title="Descartar entrenamiento en curso"
        description="Si descartas esta sesión, se perderán los datos no guardados de este entrenamiento activo."
        confirmLabel="Descartar"
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          void onDiscard(activeSession.id);
        }}
      />
    </div>
  );
};
