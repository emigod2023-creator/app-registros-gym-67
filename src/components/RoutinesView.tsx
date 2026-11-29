import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Copy,
  Edit3,
  GripVertical,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Exercise, MuscleGroup, Routine, RoutineExercise, WeekDay } from '../types/gym';
import { createId, parseNonNegativeInt, sanitizeNonNegativeIntInput } from '../utils/validation';
import { ConfirmDialog } from './ConfirmDialog';

interface RoutinesViewProps {
  routines: Routine[];
  exercises: Exercise[];
  groups: MuscleGroup[];
  onCreateRoutine: (input: {
    name: string;
    days: WeekDay[];
    notes: string;
    exercises: RoutineExercise[];
  }) => Promise<Routine>;
  onUpdateRoutine: (
    id: string,
    patch: Partial<Omit<Routine, 'id' | 'createdAt'>>
  ) => Promise<Routine>;
  onDuplicateRoutine: (id: string) => Promise<void>;
  onDeleteRoutine: (id: string) => Promise<void>;
  onLaunchWorkoutFromRoutine: (routine: Routine) => Promise<void>;
}

const WEEK_DAYS: { key: WeekDay; label: string; short: string }[] = [
  { key: 'lunes', label: 'Lunes', short: 'Lun' },
  { key: 'martes', label: 'Martes', short: 'Mar' },
  { key: 'miercoles', label: 'Miércoles', short: 'Mié' },
  { key: 'jueves', label: 'Jueves', short: 'Jue' },
  { key: 'viernes', label: 'Viernes', short: 'Vie' },
  { key: 'sabado', label: 'Sábado', short: 'Sáb' },
  { key: 'domingo', label: 'Domingo', short: 'Dom' },
];

export const RoutinesView: React.FC<RoutinesViewProps> = ({
  routines,
  exercises,
  groups,
  onCreateRoutine,
  onUpdateRoutine,
  onDuplicateRoutine,
  onDeleteRoutine,
  onLaunchWorkoutFromRoutine,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);

  const [name, setName] = useState('');
  const [days, setDays] = useState<WeekDay[]>([]);
  const [notes, setNotes] = useState('');
  const [routineExercises, setRoutineExercises] = useState<RoutineExercise[]>([]);
  const [selectedExToAdd, setSelectedExToAdd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Routine | null>(null);

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const openCreateModal = () => {
    setEditingRoutine(null);
    setName('');
    setDays([]);
    setNotes('');
    setRoutineExercises([]);
    setSelectedExToAdd(exercises[0]?.id || '');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (r: Routine) => {
    setEditingRoutine(r);
    setName(r.name);
    setDays([...r.days]);
    setNotes(r.notes);
    setRoutineExercises([...r.exercises].sort((a, b) => a.order - b.order));
    setSelectedExToAdd(exercises[0]?.id || '');
    setError(null);
    setModalOpen(true);
  };

  const toggleDay = (d: WeekDay) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]));
  };

  const addExerciseToDraft = () => {
    if (!selectedExToAdd) return;
    const ex = exerciseMap.get(selectedExToAdd);
    if (!ex) return;
    const item: RoutineExercise = {
      id: createId('re'),
      exerciseId: ex.id,
      order: routineExercises.length,
      plannedSets: Math.max(1, ex.plannedSets),
      targetReps: ex.targetReps || '8-12',
    };
    setRoutineExercises((prev) => [...prev, item]);
  };

  const moveDraftExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= routineExercises.length) return;
    const next = [...routineExercises];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setRoutineExercises(next.map((item, i) => ({ ...item, order: i })));
  };

  const handleDraftDrop = (targetIdx: number) => {
    if (draggingIdx === null || draggingIdx === targetIdx) {
      setDraggingIdx(null);
      return;
    }
    const next = [...routineExercises];
    const [removed] = next.splice(draggingIdx, 1);
    next.splice(targetIdx, 0, removed);
    setDraggingIdx(null);
    setRoutineExercises(next.map((item, i) => ({ ...item, order: i })));
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('El nombre de la rutina es obligatorio.');
      return;
    }

    try {
      if (editingRoutine) {
        await onUpdateRoutine(editingRoutine.id, {
          name: trimmed,
          days,
          notes,
          exercises: routineExercises,
        });
      } else {
        await onCreateRoutine({
          name: trimmed,
          days,
          notes,
          exercises: routineExercises,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la rutina.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Rutinas personalizadas
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
            Plantillas reutilizables para iniciar entrenamientos sin alterar la rutina base.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nueva rutina</span>
        </button>
      </section>

      {routines.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FF8A1F]/15 text-[#FF8A1F] flex items-center justify-center mx-auto">
            <CalendarDays className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            No hay rutinas creadas
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-[#999999] max-w-md mx-auto">
            Agrupa ejercicios de tu biblioteca en rutinas por día o sin días asignados.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212]"
          >
            Crear primera rutina
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {routines.map((routine) => {
            const ordered = [...routine.exercises].sort((a, b) => a.order - b.order);

            return (
              <article
                key={routine.id}
                className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5] truncate">
                        {routine.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-[#999999]">
                        {ordered.length} {ordered.length === 1 ? 'ejercicio' : 'ejercicios'}
                        {routine.days.length > 0 &&
                          ` · ${routine.days
                            .map((d) => WEEK_DAYS.find((w) => w.key === d)?.short ?? d)
                            .join(', ')}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onDuplicateRoutine(routine.id)}
                        aria-label={`Duplicar rutina ${routine.name}`}
                        title="Duplicar rutina"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(routine)}
                        aria-label={`Editar rutina ${routine.name}`}
                        title="Editar rutina"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(routine)}
                        aria-label={`Eliminar rutina ${routine.name}`}
                        title="Eliminar rutina"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {routine.notes && (
                    <p className="mt-2 text-xs text-neutral-600 dark:text-[#A3A3A3]">
                      {routine.notes}
                    </p>
                  )}

                  {ordered.length > 0 && (
                    <ul className="mt-4 space-y-1.5 border-t border-neutral-100 dark:border-neutral-800 pt-3">
                      {ordered.map((re, idx) => {
                        const ex = exerciseMap.get(re.exerciseId);
                        if (!ex) return null;
                        const gName = groupMap.get(ex.groupId) || '';
                        return (
                          <li
                            key={re.id}
                            className="flex items-center justify-between text-xs text-neutral-700 dark:text-[#E5E5E5]"
                          >
                            <span className="truncate">
                              {idx + 1}. {ex.name}{' '}
                              <span className="text-neutral-500 dark:text-[#999999]">
                                ({gName})
                              </span>
                            </span>
                            <span className="font-mono-num text-neutral-500 dark:text-[#999999] shrink-0 ml-2">
                              {re.plannedSets} × {re.targetReps || '-'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void onLaunchWorkoutFromRoutine(routine)}
                  className="w-full min-h-[44px] rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Iniciar entrenamiento</span>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Routine Editor Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="routine-modal-title"
        >
          <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <h3
                id="routine-modal-title"
                className="text-xl font-bold text-[#121212] dark:text-[#F5F5F5]"
              >
                {editingRoutine ? 'Editar rutina' : 'Nueva rutina'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario de rutina"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRoutine} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label
                  htmlFor="routine-name"
                  className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
                >
                  Nombre de la rutina *
                </label>
                <input
                  id="routine-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ej. Empuje A, Pierna Fuerza, Full Body"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5">
                  Días de la semana (opcional)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((d) => {
                    const selected = days.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => toggleDay(d.key)}
                        aria-pressed={selected}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-[#FF8A1F] text-[#121212]'
                            : 'bg-neutral-100 dark:bg-[#242424] text-neutral-600 dark:text-[#999999] border border-neutral-200 dark:border-neutral-700'
                        }`}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="routine-notes"
                  className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
                >
                  Notas (opcional)
                </label>
                <input
                  id="routine-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Indicaciones o enfoque de la rutina"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5">
                  Ejercicios de la rutina
                </span>
                {exercises.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-[#999999]">
                    Primero crea ejercicios en la pestaña Inicio para añadirlos a tus rutinas.
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <select
                      aria-label="Seleccionar ejercicio para añadir a la rutina"
                      value={selectedExToAdd}
                      onChange={(e) => setSelectedExToAdd(e.target.value)}
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} ({groupMap.get(ex.groupId) || 'Grupo'})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={addExerciseToDraft}
                      className="min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-neutral-900 dark:bg-[#F5F5F5] text-white dark:text-[#121212] shrink-0"
                    >
                      Añadir
                    </button>
                  </div>
                )}

                <div className="mt-3 space-y-2">
                  {routineExercises.map((re, idx) => {
                    const ex = exerciseMap.get(re.exerciseId);
                    return (
                      <div
                        key={re.id}
                        draggable
                        onDragStart={() => setDraggingIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDraftDrop(idx)}
                        onDragEnd={() => setDraggingIdx(null)}
                        className="rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
                            <span className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5] truncate">
                              {ex?.name ?? 'Ejercicio eliminado'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveDraftExercise(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Subir ejercicio en rutina"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-500 disabled:opacity-30"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveDraftExercise(idx, 1)}
                              disabled={idx === routineExercises.length - 1}
                              aria-label="Bajar ejercicio en rutina"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-500 disabled:opacity-30"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRoutineExercises((prev) =>
                                  prev.filter((item) => item.id !== re.id)
                                )
                              }
                              aria-label="Quitar ejercicio de la rutina"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-red-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-neutral-500 dark:text-[#999999]">
                              Series planeadas
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={String(re.plannedSets)}
                              onChange={(e) => {
                                const val = parseNonNegativeInt(
                                  sanitizeNonNegativeIntInput(e.target.value),
                                  0
                                );
                                setRoutineExercises((prev) =>
                                  prev.map((item) =>
                                    item.id === re.id ? { ...item, plannedSets: val } : item
                                  )
                                );
                              }}
                              className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-700 text-xs font-mono-num text-[#121212] dark:text-[#F5F5F5]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-neutral-500 dark:text-[#999999]">
                              Reps objetivo
                            </label>
                            <input
                              type="text"
                              value={re.targetReps}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRoutineExercises((prev) =>
                                  prev.map((item) =>
                                    item.id === re.id ? { ...item, targetReps: val } : item
                                  )
                                );
                              }}
                              className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-700 text-xs font-mono-num text-[#121212] dark:text-[#F5F5F5]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-500">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212]"
                >
                  {editingRoutine ? 'Guardar cambios' : 'Crear rutina'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Eliminar rutina "${confirmDelete?.name}"`}
        description="Se eliminará la plantilla de rutina. Los ejercicios de tu biblioteca y tu historial permanecerán intactos."
        confirmLabel="Eliminar"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          void onDeleteRoutine(id);
        }}
      />
    </div>
  );
};
