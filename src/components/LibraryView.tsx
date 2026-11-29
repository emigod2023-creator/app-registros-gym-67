import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Dumbbell,
  Edit3,
  FolderInput,
  GripVertical,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ActiveSession,
  AppTab,
  Exercise,
  ExerciseSetRecord,
  GroupIconKey,
  LoadMode,
  MuscleGroup,
  WeightUnit,
} from '../types/gym';
import { formatDualWeight } from '../utils/units';
import { normalizeText } from '../utils/validation';
import { ConfirmDialog } from './ConfirmDialog';
import { ExerciseFormModal } from './ExerciseFormModal';
import { GroupFormModal } from './GroupFormModal';
import { GroupIcon } from './GroupIcon';
import { PhotoViewerModal } from './PhotoViewerModal';
import { SetEditorBlock } from './SetEditorBlock';

interface LibraryViewProps {
  groups: MuscleGroup[];
  exercises: Exercise[];
  photoUrls: Record<string, string>;
  preferredUnit: WeightUnit;
  showBothUnits: boolean;
  activeSession: ActiveSession | null;
  onCreateGroup: (name: string, icon: GroupIconKey) => Promise<MuscleGroup>;
  onUpdateGroup: (id: string, name: string, icon: GroupIconKey) => Promise<MuscleGroup>;
  onDeleteGroup: (id: string) => Promise<void>;
  onReorderGroups: (orderedIds: string[]) => Promise<void>;
  onCreateExercise: (input: {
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
  }) => Promise<Exercise>;
  onUpdateExercise: (
    id: string,
    patch: Partial<
      Omit<Exercise, 'id' | 'createdAt'> & {
        photoFile?: File | null;
        removeExistingPhoto?: boolean;
      }
    >
  ) => Promise<Exercise>;
  onDuplicateExercise: (id: string) => Promise<Exercise>;
  onDeleteExercise: (id: string) => Promise<void>;
  onReorderExercisesInGroup: (groupId: string, orderedIds: string[]) => Promise<void>;
  onMoveExerciseToGroup: (exerciseId: string, targetGroupId: string) => Promise<void>;
  onUpdateExerciseSets: (exerciseId: string, sets: ExerciseSetRecord[]) => Promise<void>;
  onSavePhotoFile: (file: File, replaceId?: string) => Promise<unknown>;
  onRemovePhoto: (photoId: string) => Promise<void>;
  onNavigateTab: (tab: AppTab) => void;
  onStartQuickWorkout: () => Promise<void>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  groups,
  exercises,
  photoUrls,
  preferredUnit,
  showBothUnits,
  activeSession,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onReorderGroups,
  onCreateExercise,
  onUpdateExercise,
  onDuplicateExercise,
  onDeleteExercise,
  onReorderExercisesInGroup,
  onMoveExerciseToGroup,
  onUpdateExerciseSets,
  onSavePhotoFile,
  onRemovePhoto,
  onNavigateTab,
  onStartQuickWorkout,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedSetBlocks, setExpandedSetBlocks] = useState<Record<string, boolean>>({});

  // Modals
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<MuscleGroup | null>(null);

  const [exerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [defaultExGroupId, setDefaultExGroupId] = useState<string>('');

  const [moveTargetEx, setMoveTargetEx] = useState<Exercise | null>(null);
  const [moveGroupSelection, setMoveGroupSelection] = useState<string>('');

  const [photoViewerEx, setPhotoViewerEx] = useState<Exercise | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'group' | 'exercise';
    id: string;
    name: string;
  } | null>(null);

  // Drag & drop state
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [draggingExercise, setDraggingExercise] = useState<{
    id: string;
    groupId: string;
  } | null>(null);

  const sortedGroups = useMemo(
    () => [...groups].sort((a, b) => a.order - b.order),
    [groups]
  );

  const normalizedQuery = normalizeText(searchQuery);

  const visibleGroups = useMemo(() => {
    return sortedGroups.filter((g) => {
      if (filterGroupId !== 'all' && g.id !== filterGroupId) return false;
      if (!normalizedQuery) return true;
      const groupMatches = normalizeText(g.name).includes(normalizedQuery);
      const hasMatchingExercise = exercises.some(
        (ex) => ex.groupId === g.id && normalizeText(ex.name).includes(normalizedQuery)
      );
      return groupMatches || hasMatchingExercise;
    });
  }, [exercises, filterGroupId, normalizedQuery, sortedGroups]);

  const isGroupExpanded = (groupId: string) => {
    if (normalizedQuery) return true;
    return expandedGroups[groupId] ?? true;
  };

  const toggleGroupExpand = (groupId: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !(prev[groupId] ?? true),
    }));
  };

  const moveGroupStep = async (groupId: string, dir: -1 | 1) => {
    const idx = sortedGroups.findIndex((g) => g.id === groupId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sortedGroups.length) return;
    const ordered = sortedGroups.map((g) => g.id);
    const [removed] = ordered.splice(idx, 1);
    ordered.splice(target, 0, removed);
    await onReorderGroups(ordered);
  };

  const handleGroupDrop = async (targetGroupId: string) => {
    if (!draggingGroupId || draggingGroupId === targetGroupId) {
      setDraggingGroupId(null);
      return;
    }
    const ordered = sortedGroups.map((g) => g.id);
    const fromIdx = ordered.indexOf(draggingGroupId);
    const toIdx = ordered.indexOf(targetGroupId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggingGroupId(null);
      return;
    }
    const [removed] = ordered.splice(fromIdx, 1);
    ordered.splice(toIdx, 0, removed);
    setDraggingGroupId(null);
    await onReorderGroups(ordered);
  };

  const moveExerciseStep = async (groupId: string, exId: string, dir: -1 | 1) => {
    const list = exercises
      .filter((e) => e.groupId === groupId)
      .sort((a, b) => a.order - b.order);
    const idx = list.findIndex((e) => e.id === exId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    const ordered = list.map((e) => e.id);
    const [removed] = ordered.splice(idx, 1);
    ordered.splice(target, 0, removed);
    await onReorderExercisesInGroup(groupId, ordered);
  };

  const handleExerciseDrop = async (groupId: string, targetExId: string) => {
    if (!draggingExercise || draggingExercise.groupId !== groupId || draggingExercise.id === targetExId) {
      setDraggingExercise(null);
      return;
    }
    const list = exercises
      .filter((e) => e.groupId === groupId)
      .sort((a, b) => a.order - b.order)
      .map((e) => e.id);
    const fromIdx = list.indexOf(draggingExercise.id);
    const toIdx = list.indexOf(targetExId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggingExercise(null);
      return;
    }
    const [removed] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, removed);
    setDraggingExercise(null);
    await onReorderExercisesInGroup(groupId, list);
  };

  return (
    <div className="space-y-6">
      {/* Top Hero / Action Summary */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#121212] dark:text-[#F5F5F5]">
              Biblioteca personal de entrenamiento
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
              {groups.length} {groups.length === 1 ? 'grupo muscular' : 'grupos musculares'}
              <span aria-hidden="true" className="mx-2">·</span>
              {exercises.length} {exercises.length === 1 ? 'ejercicio' : 'ejercicios'}
              <span aria-hidden="true" className="mx-2">·</span>
              Almacenamiento local sin conexión
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingGroup(null);
                setGroupModalOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              <span>Nuevo grupo</span>
            </button>

            {groups.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingExercise(null);
                  setDefaultExGroupId(
                    filterGroupId !== 'all' ? filterGroupId : sortedGroups[0]?.id || ''
                  );
                  setExerciseModalOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Nuevo ejercicio</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeSession) {
                  onNavigateTab('entrenamiento');
                } else {
                  void onStartQuickWorkout();
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-900 dark:bg-[#F5F5F5] text-white dark:text-[#121212] hover:opacity-90 inline-flex items-center gap-2 transition-opacity whitespace-nowrap"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>{activeSession ? 'Continuar sesión' : 'Iniciar entrenamiento'}</span>
            </button>
          </div>
        </div>

        {/* Search & Group Filter Bar */}
        {groups.length > 0 && (
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Buscar ejercicios por nombre"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ejercicio por nombre..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
              />
            </div>

            <div className="sm:w-64">
              <select
                aria-label="Filtrar por grupo muscular"
                value={filterGroupId}
                onChange={(e) => setFilterGroupId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
              >
                <option value="all">Todos los grupos musculares</option>
                {sortedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Empty State when no muscle groups exist */}
      {groups.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-8 sm:p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#FF8A1F]/15 text-[#FF8A1F] flex items-center justify-center mx-auto">
            <Dumbbell className="w-8 h-8" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Tu biblioteca está vacía
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-[#999999] max-w-md mx-auto">
            No cargamos ejercicios de relleno para que organices el gimnasio exactamente a tu manera.
            Crea tu primer grupo muscular para comenzar.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingGroup(null);
              setGroupModalOpen(true);
            }}
            className="mt-6 min-h-[48px] px-6 py-3 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-2 transition-colors"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>Crear primer grupo muscular</span>
          </button>
        </section>
      ) : visibleGroups.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-8 text-center">
          <p className="text-sm text-neutral-600 dark:text-[#999999]">
            No se encontraron grupos ni ejercicios que coincidan con tu búsqueda.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {visibleGroups.map((group, groupIdx) => {
            const groupExercises = exercises
              .filter((e) => e.groupId === group.id)
              .filter(
                (e) =>
                  !normalizedQuery ||
                  normalizeText(e.name).includes(normalizedQuery) ||
                  normalizeText(group.name).includes(normalizedQuery)
              )
              .sort((a, b) => a.order - b.order);

            const expanded = isGroupExpanded(group.id);
            const isDragging = draggingGroupId === group.id;

            return (
              <section
                key={group.id}
                draggable
                onDragStart={() => setDraggingGroupId(group.id)}
                onDragOver={(e) => {
                  if (draggingGroupId) e.preventDefault();
                }}
                onDrop={() => {
                  if (draggingGroupId) void handleGroupDrop(group.id);
                }}
                onDragEnd={() => setDraggingGroupId(null)}
                className={`rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 transition-all duration-200 ${
                  isDragging ? 'shadow-xl scale-[0.99] opacity-80 border-[#FF8A1F]' : ''
                }`}
              >
                {/* Group Header */}
                <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="hidden sm:inline-flex text-neutral-400 cursor-grab active:cursor-grabbing"
                      title="Arrastra para reordenar grupo"
                      aria-hidden="true"
                    >
                      <GripVertical className="w-5 h-5" />
                    </span>

                    <div className="w-11 h-11 rounded-xl bg-[#FF8A1F]/15 text-[#E06D00] dark:text-[#FF8A1F] flex items-center justify-center shrink-0">
                      <GroupIcon icon={group.icon} className="w-5 h-5" />
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleGroupExpand(group.id)}
                      aria-expanded={expanded}
                      className="text-left min-w-0 min-h-[44px] flex flex-col justify-center"
                    >
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#121212] dark:text-[#F5F5F5] truncate">
                          {group.name}
                        </h2>
                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-xs text-neutral-500 dark:text-[#999999]">
                        {groupExercises.length}{' '}
                        {groupExercises.length === 1 ? 'ejercicio' : 'ejercicios'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExercise(null);
                        setDefaultExGroupId(group.id);
                        setExerciseModalOpen(true);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FF8A1F]/15 text-[#E06D00] dark:text-[#FF8A1F] hover:bg-[#FF8A1F]/25 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ejercicio</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void moveGroupStep(group.id, -1)}
                      disabled={groupIdx === 0 || filterGroupId !== 'all' || Boolean(normalizedQuery)}
                      aria-label={`Subir grupo ${group.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#242424] disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void moveGroupStep(group.id, 1)}
                      disabled={
                        groupIdx === visibleGroups.length - 1 ||
                        filterGroupId !== 'all' ||
                        Boolean(normalizedQuery)
                      }
                      aria-label={`Bajar grupo ${group.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#242424] disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroup(group);
                        setGroupModalOpen(true);
                      }}
                      aria-label={`Editar grupo ${group.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F] hover:bg-neutral-100 dark:hover:bg-[#242424] transition-colors"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({ type: 'group', id: group.id, name: group.name })
                      }
                      aria-label={`Eliminar grupo ${group.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Group Exercises List */}
                {expanded && (
                  <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-neutral-100 dark:border-neutral-800/80 space-y-3">
                    {groupExercises.length === 0 ? (
                      <div className="py-5 text-center text-sm text-neutral-500 dark:text-[#999999]">
                        Sin ejercicios en {group.name}. Pulsa <strong>+ Ejercicio</strong> para agregar uno.
                      </div>
                    ) : (
                      groupExercises.map((ex, exIdx) => {
                        const photoUrl = ex.photoId ? photoUrls[ex.photoId] : undefined;
                        const setsOpen = expandedSetBlocks[ex.id] ?? false;
                        const isDraggingEx = draggingExercise?.id === ex.id;

                        return (
                          <article
                            key={ex.id}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setDraggingExercise({ id: ex.id, groupId: group.id });
                            }}
                            onDragOver={(e) => {
                              if (draggingExercise?.groupId === group.id) {
                                e.preventDefault();
                                e.stopPropagation();
                              }
                            }}
                            onDrop={(e) => {
                              if (draggingExercise?.groupId === group.id) {
                                e.stopPropagation();
                                void handleExerciseDrop(group.id, ex.id);
                              }
                            }}
                            onDragEnd={() => setDraggingExercise(null)}
                            className={`rounded-2xl bg-neutral-50 dark:bg-[#242424]/70 border border-neutral-200 dark:border-neutral-800 p-4 transition-all duration-200 ${
                              isDraggingEx ? 'shadow-lg opacity-80 border-[#FF8A1F]' : ''
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <span
                                  className="hidden sm:inline-flex mt-2 text-neutral-400 cursor-grab active:cursor-grabbing shrink-0"
                                  aria-hidden="true"
                                >
                                  <GripVertical className="w-4 h-4" />
                                </span>

                                {photoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => setPhotoViewerEx(ex)}
                                    aria-label={`Ver fotografía de ${ex.name}`}
                                    className="w-14 h-14 rounded-xl overflow-hidden border border-neutral-300 dark:border-neutral-700 shrink-0 hover:border-[#FF8A1F] transition-colors"
                                  >
                                    <img
                                      src={photoUrl}
                                      alt={ex.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <div className="w-14 h-14 rounded-xl bg-neutral-200/70 dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-400 shrink-0">
                                    <ImageIcon className="w-5 h-5" aria-hidden="true" />
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5] truncate">
                                    {ex.name}
                                  </h3>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600 dark:text-[#999999]">
                                    <span className="font-mono-num">
                                      {ex.sets.length} {ex.sets.length === 1 ? 'serie' : 'series'}
                                    </span>
                                    {ex.targetReps && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>Objetivo: {ex.targetReps} reps</span>
                                      </>
                                    )}
                                    {ex.equipment && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{ex.equipment}</span>
                                      </>
                                    )}
                                    {ex.referenceWeight !== undefined && ex.referenceWeight > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono-num">
                                          Ref:{' '}
                                          {formatDualWeight(
                                            ex.referenceWeight,
                                            ex.preferredUnit,
                                            ex.loadMode,
                                            showBothUnits
                                          )}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {ex.notes && (
                                    <p className="mt-1 text-xs text-neutral-500 dark:text-[#A3A3A3] line-clamp-2">
                                      {ex.notes}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSetBlocks((prev) => ({
                                      ...prev,
                                      [ex.id]: !setsOpen,
                                    }))
                                  }
                                  aria-expanded={setsOpen}
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#1B1B1B] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] transition-colors whitespace-nowrap"
                                >
                                  {setsOpen ? 'Ocultar series' : 'Registrar series'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void moveExerciseStep(group.id, ex.id, -1)}
                                  disabled={exIdx === 0}
                                  aria-label={`Subir ${ex.name}`}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white disabled:opacity-30"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void moveExerciseStep(group.id, ex.id, 1)}
                                  disabled={exIdx === groupExercises.length - 1}
                                  aria-label={`Bajar ${ex.name}`}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#121212] dark:hover:text-white disabled:opacity-30"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>

                                {groups.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoveTargetEx(ex);
                                      setMoveGroupSelection(
                                        groups.find((g) => g.id !== ex.groupId)?.id || ex.groupId
                                      );
                                    }}
                                    aria-label={`Mover ${ex.name} a otro grupo`}
                                    title="Cambiar de grupo"
                                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                                  >
                                    <FolderInput className="w-4 h-4" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => void onDuplicateExercise(ex.id)}
                                  aria-label={`Duplicar ${ex.name}`}
                                  title="Duplicar ejercicio"
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExercise(ex);
                                    setDefaultExGroupId(ex.groupId);
                                    setExerciseModalOpen(true);
                                  }}
                                  aria-label={`Editar ${ex.name}`}
                                  title="Editar ejercicio"
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-[#FF8A1F]"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      type: 'exercise',
                                      id: ex.id,
                                      name: ex.name,
                                    })
                                  }
                                  aria-label={`Eliminar ${ex.name}`}
                                  title="Eliminar ejercicio"
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-red-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {setsOpen && (
                              <div className="mt-3">
                                <SetEditorBlock
                                  sets={ex.sets}
                                  defaultUnit={ex.preferredUnit || preferredUnit}
                                  defaultLoadMode={ex.loadMode}
                                  showBothUnits={showBothUnits}
                                  collapsible={false}
                                  onChangeSets={(nextSets) => {
                                    void onUpdateExerciseSets(ex.id, nextSets);
                                  }}
                                />
                              </div>
                            )}
                          </article>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Group Modal */}
      <GroupFormModal
        open={groupModalOpen}
        editingGroup={editingGroup}
        existingGroups={groups}
        onClose={() => setGroupModalOpen(false)}
        onSubmit={async (name, icon) => {
          if (editingGroup) {
            await onUpdateGroup(editingGroup.id, name, icon);
          } else {
            await onCreateGroup(name, icon);
          }
        }}
      />

      {/* Exercise Modal */}
      <ExerciseFormModal
        open={exerciseModalOpen}
        editingExercise={editingExercise}
        defaultGroupId={defaultExGroupId}
        defaultPreferredUnit={preferredUnit}
        groups={sortedGroups}
        existingExercises={exercises}
        photoUrls={photoUrls}
        onClose={() => setExerciseModalOpen(false)}
        onSubmit={async (data) => {
          if (editingExercise) {
            await onUpdateExercise(editingExercise.id, data);
          } else {
            await onCreateExercise(data);
          }
        }}
      />

      {/* Move Exercise Between Groups Dialog */}
      {moveTargetEx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cambiar grupo muscular"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#121212] dark:text-[#F5F5F5]">
              Mover "{moveTargetEx.name}"
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-[#999999]">
              Elige el nuevo grupo muscular para este ejercicio.
            </p>
            <select
              aria-label="Grupo muscular destino"
              value={moveGroupSelection}
              onChange={(e) => setMoveGroupSelection(e.target.value)}
              className="mt-4 w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5]"
            >
              {sortedGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setMoveTargetEx(null)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = moveTargetEx;
                  const gid = moveGroupSelection;
                  setMoveTargetEx(null);
                  void onMoveExerciseToGroup(target.id, gid);
                }}
                className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212]"
              >
                Mover
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      <PhotoViewerModal
        open={Boolean(photoViewerEx && photoViewerEx.photoId && photoUrls[photoViewerEx.photoId])}
        photoUrl={photoViewerEx?.photoId ? photoUrls[photoViewerEx.photoId] : undefined}
        title={photoViewerEx?.name ?? ''}
        onClose={() => setPhotoViewerEx(null)}
        onReplacePhoto={
          photoViewerEx
            ? (file) => {
                void (async () => {
                  const rec = (await onSavePhotoFile(file, photoViewerEx.photoId)) as {
                    id: string;
                  };
                  if (!photoViewerEx.photoId && rec?.id) {
                    await onUpdateExercise(photoViewerEx.id, { photoId: rec.id });
                  }
                })();
              }
            : undefined
        }
        onDeletePhoto={
          photoViewerEx?.photoId
            ? () => {
                const pid = photoViewerEx.photoId!;
                const eid = photoViewerEx.id;
                setPhotoViewerEx(null);
                void (async () => {
                  await onUpdateExercise(eid, { photoId: undefined });
                  await onRemovePhoto(pid);
                })();
              }
            : undefined
        }
      />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.type === 'group'
            ? `Eliminar grupo "${confirmDelete.name}"`
            : `Eliminar ejercicio "${confirmDelete?.name}"`
        }
        description={
          confirmDelete?.type === 'group'
            ? 'Se eliminará este grupo y los ejercicios asociados de la biblioteca. Tu historial pasado permanecerá intacto.'
            : 'Se eliminará este ejercicio de la biblioteca y de las rutinas. Tu historial pasado permanecerá intacto.'
        }
        confirmLabel="Eliminar"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          if (target.type === 'group') {
            void onDeleteGroup(target.id);
          } else {
            void onDeleteExercise(target.id);
          }
        }}
      />
    </div>
  );
};
