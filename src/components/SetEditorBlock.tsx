import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CopyPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ExerciseSetRecord, LoadMode, WeightUnit } from '../types/gym';
import { formatDualWeight } from '../utils/units';
import {
  createId,
  parseNonNegativeFloat,
  parseNonNegativeInt,
  sanitizeNonNegativeDecimalInput,
  sanitizeNonNegativeIntInput,
} from '../utils/validation';

interface SetEditorBlockProps {
  sets: ExerciseSetRecord[];
  defaultUnit: WeightUnit;
  defaultLoadMode: LoadMode;
  showBothUnits: boolean;
  onChangeSets: (nextSets: ExerciseSetRecord[]) => void;
  title?: string;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  onSetCompleted?: (set: ExerciseSetRecord) => void;
}

interface DraftRow {
  reps: string;
  weight: string;
}

export const SetEditorBlock: React.FC<SetEditorBlockProps> = ({
  sets,
  defaultUnit,
  defaultLoadMode,
  showBothUnits,
  onChangeSets,
  title = 'Bloque de series',
  collapsible = true,
  defaultExpanded = true,
  onSetCompleted,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});

  // Sync draft values when set IDs change or values are updated externally (e.g. copy previous)
  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, DraftRow> = {};
      for (const s of sets) {
        const existing = prev[s.id];
        if (
          existing &&
          parseNonNegativeInt(existing.reps, 0) === s.reps &&
          parseNonNegativeFloat(existing.weight, 0) === s.weight
        ) {
          next[s.id] = existing;
        } else {
          next[s.id] = {
            reps: String(s.reps),
            weight: String(s.weight),
          };
        }
      }
      return next;
    });
  }, [sets]);

  const updateSet = (setId: string, patch: Partial<ExerciseSetRecord>) => {
    const now = Date.now();
    const next = sets.map((s) => (s.id === setId ? { ...s, ...patch, updatedAt: now } : s));
    onChangeSets(next);
  };

  const handleRepsChange = (setId: string, raw: string) => {
    const clean = sanitizeNonNegativeIntInput(raw);
    setDrafts((prev) => ({
      ...prev,
      [setId]: {
        reps: clean,
        weight: prev[setId]?.weight ?? '0',
      },
    }));
    const numeric = parseNonNegativeInt(clean, 0);
    updateSet(setId, { reps: numeric });
  };

  const handleWeightChange = (setId: string, raw: string) => {
    const clean = sanitizeNonNegativeDecimalInput(raw);
    setDrafts((prev) => ({
      ...prev,
      [setId]: {
        reps: prev[setId]?.reps ?? '0',
        weight: clean,
      },
    }));
    const numeric = parseNonNegativeFloat(clean, 0);
    updateSet(setId, { weight: numeric });
  };

  const addNewSet = () => {
    const last = sets[sets.length - 1];
    const created: ExerciseSetRecord = {
      id: createId('set'),
      reps: last ? last.reps : 0,
      weight: last ? last.weight : 0,
      unit: last ? last.unit : defaultUnit,
      loadMode: last ? last.loadMode : defaultLoadMode,
      completed: false,
      updatedAt: Date.now(),
    };
    onChangeSets([...sets, created]);
    if (!expanded) setExpanded(true);
  };

  const copyPreviousIntoNewSet = () => {
    const last = sets[sets.length - 1];
    if (!last) {
      addNewSet();
      return;
    }
    const created: ExerciseSetRecord = {
      id: createId('set'),
      reps: last.reps,
      weight: last.weight,
      unit: last.unit,
      loadMode: last.loadMode,
      completed: false,
      updatedAt: Date.now(),
    };
    onChangeSets([...sets, created]);
    if (!expanded) setExpanded(true);
  };

  const duplicateSetAt = (idx: number) => {
    const src = sets[idx];
    if (!src) return;
    const copy: ExerciseSetRecord = {
      ...src,
      id: createId('set'),
      completed: false,
      updatedAt: Date.now(),
    };
    const next = [...sets];
    next.splice(idx + 1, 0, copy);
    onChangeSets(next);
  };

  const moveSet = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= sets.length) return;
    const next = [...sets];
    const [removed] = next.splice(idx, 1);
    next.splice(targetIdx, 0, removed);
    onChangeSets(next);
  };

  const deleteSet = (setId: string) => {
    onChangeSets(sets.filter((s) => s.id !== setId));
  };

  const toggleCompleted = (set: ExerciseSetRecord) => {
    const nextCompleted = !set.completed;
    updateSet(set.id, { completed: nextCompleted });
    if (nextCompleted && onSetCompleted) {
      onSetCompleted({ ...set, completed: true });
    }
  };

  const completedCount = sets.filter((s) => s.completed).length;

  return (
    <div className="rounded-2xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800/80">
        <div className="flex items-center gap-3">
          {collapsible ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="flex items-center gap-2 text-sm font-semibold text-[#121212] dark:text-[#F5F5F5] min-h-[36px]"
            >
              {expanded ? (
                <ChevronUp className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              )}
              <span>{title}</span>
            </button>
          ) : (
            <span className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]">{title}</span>
          )}
          <span className="text-xs text-neutral-500 dark:text-[#999999] font-mono-num">
            {completedCount}/{sets.length} listas
          </span>
        </div>

        <div className="flex items-center gap-2">
          {sets.length > 0 && (
            <button
              type="button"
              onClick={copyPreviousIntoNewSet}
              title="Copiar datos de la última serie en una nueva"
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#1B1B1B] text-neutral-700 dark:text-[#E5E5E5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CopyPlus className="w-3.5 h-3.5 text-[#FF8A1F]" aria-hidden="true" />
              <span>Copiar anterior</span>
            </button>
          )}
          <button
            type="button"
            onClick={addNewSet}
            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Agregar serie</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3 sm:p-4 space-y-2.5">
          {sets.length === 0 ? (
            <div className="py-5 text-center text-sm text-neutral-500 dark:text-[#999999]">
              Sin series todavía. Pulsa <strong>Agregar serie</strong> para registrar repeticiones y peso.
            </div>
          ) : (
            sets.map((set, index) => {
              const draft = drafts[set.id] ?? {
                reps: String(set.reps),
                weight: String(set.weight),
              };
              const dualText = formatDualWeight(set.weight, set.unit, set.loadMode, showBothUnits);

              return (
                <div
                  key={set.id}
                  data-testid={`set-row-${index + 1}`}
                  className={`rounded-xl p-3 border transition-colors ${
                    set.completed
                      ? 'bg-emerald-500/10 border-emerald-500/35 dark:bg-emerald-500/10 dark:border-emerald-500/30'
                      : 'bg-white dark:bg-[#1B1B1B] border-neutral-200 dark:border-neutral-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-[#999999] font-mono-num">
                        Serie {index + 1}
                      </span>
                      <span aria-hidden="true" className="text-neutral-400">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSet(set.id, {
                            loadMode: set.loadMode === 'weighted' ? 'bodyweight' : 'weighted',
                          })
                        }
                        className="text-xs font-medium text-[#E06D00] dark:text-[#FF8A1F] hover:underline min-h-[28px] px-1"
                      >
                        {set.loadMode === 'bodyweight' ? 'Peso corporal / asistido' : 'Con carga externa'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSet(index, -1)}
                        disabled={index === 0}
                        aria-label={`Subir serie ${index + 1}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 hover:bg-neutral-100 dark:hover:bg-[#242424] transition-colors"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSet(index, 1)}
                        disabled={index === sets.length - 1}
                        aria-label={`Bajar serie ${index + 1}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 hover:bg-neutral-100 dark:hover:bg-[#242424] transition-colors"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateSetAt(index)}
                        aria-label={`Duplicar serie ${index + 1}`}
                        title="Duplicar serie"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-[#FF8A1F] hover:bg-neutral-100 dark:hover:bg-[#242424] transition-colors"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSet(set.id)}
                        aria-label={`Eliminar serie ${index + 1}`}
                        title="Eliminar serie"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`reps-${set.id}`}
                        className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
                      >
                        Repeticiones
                      </label>
                      <input
                        id={`reps-${set.id}`}
                        type="text"
                        inputMode="numeric"
                        aria-label={`Repeticiones serie ${index + 1}`}
                        value={draft.reps}
                        onChange={(e) => handleRepsChange(set.id, e.target.value)}
                        onBlur={() => {
                          if (draft.reps.trim() === '') {
                            handleRepsChange(set.id, '0');
                          }
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] font-mono-num text-base font-semibold focus:outline-none focus:border-[#FF8A1F]"
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <label
                        htmlFor={`weight-${set.id}`}
                        className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
                      >
                        {set.loadMode === 'bodyweight' ? 'Peso adicional (opcional)' : 'Peso'}
                      </label>
                      <div className="flex items-stretch gap-2">
                        <input
                          id={`weight-${set.id}`}
                          type="text"
                          inputMode="decimal"
                          aria-label={`Peso serie ${index + 1}`}
                          value={draft.weight}
                          onChange={(e) => handleWeightChange(set.id, e.target.value)}
                          onBlur={() => {
                            if (draft.weight.trim() === '' || draft.weight === '.') {
                              handleWeightChange(set.id, '0');
                            }
                          }}
                          className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] font-mono-num text-base font-semibold focus:outline-none focus:border-[#FF8A1F]"
                        />
                        <div
                          className="inline-flex rounded-xl bg-neutral-100 dark:bg-[#242424] p-1 border border-neutral-200 dark:border-neutral-700 shrink-0"
                          role="group"
                          aria-label={`Unidad serie ${index + 1}`}
                        >
                          <button
                            type="button"
                            onClick={() => updateSet(set.id, { unit: 'kg' })}
                            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                              set.unit === 'kg'
                                ? 'bg-[#FF8A1F] text-[#121212]'
                                : 'text-neutral-600 dark:text-[#999999] hover:text-[#121212] dark:hover:text-white'
                            }`}
                          >
                            kg
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSet(set.id, { unit: 'lb' })}
                            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                              set.unit === 'lb'
                                ? 'bg-[#FF8A1F] text-[#121212]'
                                : 'text-neutral-600 dark:text-[#999999] hover:text-[#121212] dark:hover:text-white'
                            }`}
                          >
                            lb
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={() => toggleCompleted(set)}
                        aria-pressed={set.completed}
                        aria-label={`Marcar serie ${index + 1} como ${set.completed ? 'pendiente' : 'realizada'}`}
                        className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                          set.completed
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-neutral-100 dark:bg-[#242424] text-neutral-700 dark:text-[#E5E5E5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F]'
                        }`}
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>{set.completed ? 'Hecha' : 'Completar'}</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className="mt-2 flex items-center justify-between text-xs text-neutral-600 dark:text-[#A3A3A3] font-mono-num"
                    data-testid={`set-dual-${index + 1}`}
                  >
                    <span>Equivalencia: {dualText}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
