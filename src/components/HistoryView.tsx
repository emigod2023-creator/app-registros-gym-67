import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  Eye,
  History,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { WorkoutHistoryEntry } from '../types/gym';
import { formatDualWeight } from '../utils/units';
import { ConfirmDialog } from './ConfirmDialog';
import { SetEditorBlock } from './SetEditorBlock';

interface HistoryViewProps {
  history: WorkoutHistoryEntry[];
  showBothUnits: boolean;
  onUpdateHistoryEntry: (
    id: string,
    updater: (prev: WorkoutHistoryEntry) => WorkoutHistoryEntry
  ) => Promise<void>;
  onDeleteHistoryEntry: (id: string) => Promise<void>;
}

function formatDurationLabel(ms: number): string {
  const totalMins = Math.max(1, Math.round(ms / 60000));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0) return `${hrs} h ${mins} min`;
  return `${mins} min`;
}

function toDateInputString(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  showBothUnits,
  onUpdateHistoryEntry,
  onDeleteHistoryEntry,
}) => {
  const [dateFilter, setDateFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [exerciseFilter, setExerciseFilter] = useState('all');

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<WorkoutHistoryEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WorkoutHistoryEntry | null>(null);

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => b.finishedAt - a.finishedAt),
    [history]
  );

  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    for (const h of sortedHistory) {
      for (const g of h.muscleGroupNames) {
        if (g) set.add(g);
      }
      for (const ex of h.exercises) {
        if (ex.groupName) set.add(ex.groupName);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [sortedHistory]);

  const availableExercises = useMemo(() => {
    const set = new Set<string>();
    for (const h of sortedHistory) {
      for (const ex of h.exercises) {
        if (ex.name) set.add(ex.name);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [sortedHistory]);

  const filteredHistory = useMemo(() => {
    return sortedHistory.filter((entry) => {
      if (dateFilter && toDateInputString(entry.finishedAt) !== dateFilter) {
        return false;
      }
      if (groupFilter !== 'all') {
        const hasGroup =
          entry.muscleGroupNames.includes(groupFilter) ||
          entry.exercises.some((ex) => ex.groupName === groupFilter);
        if (!hasGroup) return false;
      }
      if (exerciseFilter !== 'all') {
        const hasEx = entry.exercises.some((ex) => ex.name === exerciseFilter);
        if (!hasEx) return false;
      }
      return true;
    });
  }, [dateFilter, exerciseFilter, groupFilter, sortedHistory]);

  const selectedEntry = useMemo(
    () => sortedHistory.find((h) => h.id === selectedEntryId) ?? null,
    [selectedEntryId, sortedHistory]
  );

  const startExplicitEdit = (entry: WorkoutHistoryEntry) => {
    setEditingDraft(JSON.parse(JSON.stringify(entry)) as WorkoutHistoryEntry);
  };

  const saveExplicitEdit = async () => {
    if (!editingDraft) return;
    const savedId = editingDraft.id;
    const copy = editingDraft;
    setEditingDraft(null);
    await onUpdateHistoryEntry(savedId, () => copy);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#121212] dark:text-[#F5F5F5]">
              Historial de entrenamientos
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
              Registros completos ordenados del más reciente al más antiguo.
            </p>
          </div>
          <span className="text-sm font-mono-num font-semibold text-[#E06D00] dark:text-[#FF8A1F]">
            {history.length} {history.length === 1 ? 'sesión' : 'sesiones'}
          </span>
        </div>

        {history.length > 0 && (
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="hist-date-filter"
                className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
              >
                Buscar por fecha
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="hist-date-filter"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    aria-label="Limpiar filtro de fecha"
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-neutral-100 dark:bg-[#242424] text-neutral-500"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="hist-group-filter"
                className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
              >
                Filtrar por grupo
              </label>
              <select
                id="hist-group-filter"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
              >
                <option value="all">Todos los grupos</option>
                {availableGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="hist-ex-filter"
                className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
              >
                Filtrar por ejercicio
              </label>
              <select
                id="hist-ex-filter"
                value={exerciseFilter}
                onChange={(e) => setExerciseFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
              >
                <option value="all">Todos los ejercicios</option>
                {availableExercises.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {history.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FF8A1F]/15 text-[#FF8A1F] flex items-center justify-center mx-auto">
            <History className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Aún no hay entrenamientos guardados
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-[#999999] max-w-md mx-auto">
            Cuando finalices una sesión en la pestaña Entrenar, aparecerá aquí con todas sus series,
            pesos en kg/lb y duración.
          </p>
        </section>
      ) : filteredHistory.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-8 text-center">
          <p className="text-sm text-neutral-600 dark:text-[#999999]">
            No hay sesiones que coincidan con los filtros seleccionados.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filteredHistory.map((entry) => {
            const start = new Date(entry.startedAt);
            const end = new Date(entry.finishedAt);
            const totalSets = entry.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

            return (
              <article
                key={entry.id}
                className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-[#999999]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#E06D00] dark:text-[#FF8A1F]">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        {start.toLocaleDateString('es-ES', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} –{' '}
                        {end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {formatDurationLabel(entry.durationMs)}
                      </span>
                    </div>

                    <h2 className="mt-1 font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                      {entry.routineName ? entry.routineName : 'Entrenamiento libre'}
                    </h2>

                    <p className="mt-1 text-xs text-neutral-600 dark:text-[#999999]">
                      {entry.muscleGroupNames.length > 0
                        ? entry.muscleGroupNames.join(', ')
                        : 'Sin grupos asignados'}
                      <span aria-hidden="true" className="mx-2">·</span>
                      <span className="font-mono-num">
                        {entry.exercises.length}{' '}
                        {entry.exercises.length === 1 ? 'ejercicio' : 'ejercicios'} · {totalSets}{' '}
                        {totalSets === 1 ? 'serie' : 'series'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedEntryId(entry.id)}
                      className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold bg-[#FF8A1F]/15 text-[#E06D00] dark:text-[#FF8A1F] hover:bg-[#FF8A1F]/25 inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ver detalle</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startExplicitEdit(entry)}
                      aria-label="Editar sesión histórica"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDelete(entry)}
                      aria-label="Eliminar sesión del historial"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Compact preview of exercises and sets */}
                {entry.exercises.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-1.5">
                    {entry.exercises.map((ex) => (
                      <div
                        key={ex.id}
                        className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs"
                      >
                        <span className="font-medium text-[#121212] dark:text-[#E5E5E5]">
                          {ex.name}{' '}
                          <span className="text-neutral-500 dark:text-[#999999]">
                            ({ex.groupName})
                          </span>
                        </span>
                        <span className="font-mono-num text-neutral-600 dark:text-[#A3A3A3]">
                          {ex.sets
                            .map(
                              (s) =>
                                `${s.reps}×${formatDualWeight(
                                  s.weight,
                                  s.unit,
                                  s.loadMode,
                                  showBothUnits
                                )}`
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Full Detail Modal */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Detalle completo del entrenamiento"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {selectedEntry.routineName || 'Entrenamiento libre'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-[#999999]">
                  {new Date(selectedEntry.startedAt).toLocaleString('es-ES')} · Duración:{' '}
                  {formatDurationLabel(selectedEntry.durationMs)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntryId(null)}
                aria-label="Cerrar detalle"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {selectedEntry.notes && (
                <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3 text-sm text-neutral-700 dark:text-[#E5E5E5]">
                  <strong>Notas de sesión:</strong> {selectedEntry.notes}
                </div>
              )}

              {selectedEntry.exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 p-4"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5]">
                      {ex.name}
                    </h4>
                    <span className="text-xs text-[#E06D00] dark:text-[#FF8A1F] font-medium">
                      {ex.groupName}
                    </span>
                  </div>
                  {ex.notes && (
                    <p className="text-xs text-neutral-500 dark:text-[#A3A3A3] mb-2">{ex.notes}</p>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-[#999999]">
                          <th className="py-1.5 pr-3">Serie</th>
                          <th className="py-1.5 pr-3 text-right">Reps</th>
                          <th className="py-1.5 pr-3 text-right">Peso (kg / lb)</th>
                          <th className="py-1.5 text-right">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200/60 dark:divide-neutral-800 font-mono-num">
                        {ex.sets.map((s, idx) => (
                          <tr key={s.id}>
                            <td className="py-2 pr-3 font-sans">Serie {idx + 1}</td>
                            <td className="py-2 pr-3 text-right font-semibold">{s.reps}</td>
                            <td className="py-2 pr-3 text-right">
                              {formatDualWeight(s.weight, s.unit, s.loadMode, true)}
                            </td>
                            <td className="py-2 text-right font-sans">
                              {s.completed ? 'Realizada' : 'Pendiente'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = selectedEntry;
                  setSelectedEntryId(null);
                  startExplicitEdit(target);
                }}
                className="min-h-[42px] px-4 rounded-xl text-xs font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
              >
                Editar registro
              </button>
              <button
                type="button"
                onClick={() => setSelectedEntryId(null)}
                className="min-h-[42px] px-4 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212]"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Historical Record Editor Modal */}
      {editingDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar entrenamiento histórico"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="text-lg font-bold text-[#121212] dark:text-[#F5F5F5]">
                Editar registro histórico
              </h3>
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                aria-label="Cancelar edición histórica"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1">
                  Notas de la sesión
                </label>
                <input
                  type="text"
                  value={editingDraft.notes}
                  onChange={(e) =>
                    setEditingDraft((prev) => (prev ? { ...prev, notes: e.target.value } : null))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5]"
                />
              </div>

              {editingDraft.exercises.map((ex) => (
                <div key={ex.id} className="space-y-2">
                  <div className="text-sm font-bold text-[#121212] dark:text-[#F5F5F5]">
                    {ex.name} <span className="text-xs font-normal text-neutral-500">({ex.groupName})</span>
                  </div>
                  <SetEditorBlock
                    sets={ex.sets}
                    defaultUnit="kg"
                    defaultLoadMode="weighted"
                    showBothUnits={true}
                    collapsible={false}
                    onChangeSets={(nextSets) =>
                      setEditingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              exercises: prev.exercises.map((item) =>
                                item.id === ex.id ? { ...item, sets: nextSets } : item
                              ),
                            }
                          : null
                      )
                    }
                  />
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void saveExplicitEdit()}
                className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] inline-flex items-center gap-2"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Guardar cambios</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Eliminar registro del historial"
        description="Esta acción eliminará permanentemente esta sesión del historial guardado."
        confirmLabel="Eliminar"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          if (selectedEntryId === id) setSelectedEntryId(null);
          void onDeleteHistoryEntry(id);
        }}
      />
    </div>
  );
};
