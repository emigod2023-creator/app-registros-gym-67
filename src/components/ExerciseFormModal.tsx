import React, { useEffect, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import type { Exercise, LoadMode, MuscleGroup, WeightUnit } from '../types/gym';
import { formatDualWeight } from '../utils/units';
import {
  findSimilarExercises,
  parseNonNegativeFloat,
  parseNonNegativeInt,
  sanitizeNonNegativeDecimalInput,
  sanitizeNonNegativeIntInput,
} from '../utils/validation';

interface ExerciseFormModalProps {
  open: boolean;
  editingExercise: Exercise | null;
  defaultGroupId: string;
  defaultPreferredUnit: WeightUnit;
  groups: MuscleGroup[];
  existingExercises: Exercise[];
  photoUrls: Record<string, string>;
  onClose: () => void;
  onSubmit: (data: {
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
    removeExistingPhoto?: boolean;
  }) => Promise<void>;
}

export const ExerciseFormModal: React.FC<ExerciseFormModalProps> = ({
  open,
  editingExercise,
  defaultGroupId,
  defaultPreferredUnit,
  groups,
  existingExercises,
  photoUrls,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [groupId, setGroupId] = useState('');
  const [plannedSets, setPlannedSets] = useState('3');
  const [targetReps, setTargetReps] = useState('8-12');
  const [referenceWeight, setReferenceWeight] = useState('');
  const [preferredUnit, setPreferredUnit] = useState<WeightUnit>(defaultPreferredUnit);
  const [loadMode, setLoadMode] = useState<LoadMode>('weighted');
  const [equipment, setEquipment] = useState('');
  const [notes, setNotes] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingExercise) {
      setName(editingExercise.name);
      setGroupId(editingExercise.groupId);
      setPlannedSets(String(editingExercise.plannedSets));
      setTargetReps(editingExercise.targetReps);
      setReferenceWeight(
        editingExercise.referenceWeight !== undefined
          ? String(editingExercise.referenceWeight)
          : ''
      );
      setPreferredUnit(editingExercise.preferredUnit);
      setLoadMode(editingExercise.loadMode);
      setEquipment(editingExercise.equipment ?? '');
      setNotes(editingExercise.notes);
      setPhotoPreviewUrl(
        editingExercise.photoId ? photoUrls[editingExercise.photoId] ?? null : null
      );
    } else {
      setName('');
      setGroupId(defaultGroupId || groups[0]?.id || '');
      setPlannedSets('3');
      setTargetReps('8-12');
      setReferenceWeight('');
      setPreferredUnit(defaultPreferredUnit);
      setLoadMode('weighted');
      setEquipment('');
      setNotes('');
      setPhotoPreviewUrl(null);
    }
    setPhotoFile(null);
    setRemoveExistingPhoto(false);
    setError(null);
    setSubmitting(false);
  }, [open, editingExercise, defaultGroupId, defaultPreferredUnit, groups, photoUrls]);

  useEffect(() => {
    if (!photoFile) return;
    const objUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photoFile]);

  if (!open) return null;

  const similarMatches = findSimilarExercises(name, existingExercises, editingExercise?.id);
  const parsedRefWeight = referenceWeight.trim()
    ? parseNonNegativeFloat(referenceWeight, 0)
    : undefined;

  const handleFilePick = (file?: File) => {
    if (!file) return;
    setPhotoFile(file);
    setRemoveExistingPhoto(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('El nombre del ejercicio es obligatorio.');
      return;
    }
    if (!groupId) {
      setError('Selecciona un grupo muscular.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        groupId,
        name: trimmed,
        plannedSets: parseNonNegativeInt(plannedSets, 0),
        targetReps: targetReps.trim(),
        referenceWeight: parsedRefWeight,
        preferredUnit,
        loadMode,
        equipment: equipment.trim() || undefined,
        notes: notes.trim(),
        photoFile,
        removeExistingPhoto,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el ejercicio.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-form-title"
    >
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <h3
            id="exercise-form-title"
            className="text-xl font-bold text-[#121212] dark:text-[#F5F5F5]"
          >
            {editingExercise ? 'Editar ejercicio' : 'Nuevo ejercicio'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de ejercicio"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#242424]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label
              htmlFor="ex-name"
              className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
            >
              Nombre del ejercicio *
            </label>
            <input
              id="ex-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ej. Press de banca con barra"
              autoFocus
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
            />
            {similarMatches.length > 0 && (
              <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                Aviso: ya existe un ejercicio similar ({similarMatches.map((m) => m.name).join(', ')}). Puedes conservarlo si lo necesitas.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="ex-group"
                className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
              >
                Grupo muscular *
              </label>
              <select
                id="ex-group"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ex-equipment"
                className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
              >
                Equipamiento (opcional)
              </label>
              <input
                id="ex-equipment"
                type="text"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                placeholder="Ej. Barra olímpica, mancuernas, polea"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="ex-planned-sets"
                className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
              >
                Series planeadas
              </label>
              <input
                id="ex-planned-sets"
                type="text"
                inputMode="numeric"
                value={plannedSets}
                onChange={(e) => setPlannedSets(sanitizeNonNegativeIntInput(e.target.value))}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] font-mono-num focus:outline-none focus:border-[#FF8A1F]"
              />
            </div>

            <div>
              <label
                htmlFor="ex-target-reps"
                className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
              >
                Repeticiones objetivo
              </label>
              <input
                id="ex-target-reps"
                type="text"
                value={targetReps}
                onChange={(e) => setTargetReps(e.target.value)}
                placeholder="Ej. 8-12 o 10"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] font-mono-num focus:outline-none focus:border-[#FF8A1F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <span className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5">
                Tipo de carga
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700">
                <button
                  type="button"
                  onClick={() => setLoadMode('weighted')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    loadMode === 'weighted'
                      ? 'bg-[#FF8A1F] text-[#121212]'
                      : 'text-neutral-600 dark:text-[#999999]'
                  }`}
                >
                  Con peso
                </button>
                <button
                  type="button"
                  onClick={() => setLoadMode('bodyweight')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    loadMode === 'bodyweight'
                      ? 'bg-[#FF8A1F] text-[#121212]'
                      : 'text-neutral-600 dark:text-[#999999]'
                  }`}
                >
                  Peso corporal
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="ex-ref-weight"
                className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
              >
                Peso de referencia (opcional)
              </label>
              <div className="flex items-stretch gap-2">
                <input
                  id="ex-ref-weight"
                  type="text"
                  inputMode="decimal"
                  value={referenceWeight}
                  onChange={(e) => setReferenceWeight(sanitizeNonNegativeDecimalInput(e.target.value))}
                  placeholder="0"
                  className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] font-mono-num focus:outline-none focus:border-[#FF8A1F]"
                />
                <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-[#242424] p-1 border border-neutral-200 dark:border-neutral-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreferredUnit('kg')}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                      preferredUnit === 'kg'
                        ? 'bg-[#FF8A1F] text-[#121212]'
                        : 'text-neutral-600 dark:text-[#999999]'
                    }`}
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreferredUnit('lb')}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold ${
                      preferredUnit === 'lb'
                        ? 'bg-[#FF8A1F] text-[#121212]'
                        : 'text-neutral-600 dark:text-[#999999]'
                    }`}
                  >
                    lb
                  </button>
                </div>
              </div>
              {parsedRefWeight !== undefined && parsedRefWeight > 0 && (
                <p className="mt-1 text-xs text-neutral-500 dark:text-[#999999] font-mono-num">
                  {formatDualWeight(parsedRefWeight, preferredUnit, loadMode, true)}
                </p>
              )}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5">
              Fotografía local (opcional)
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {photoPreviewUrl && !removeExistingPhoto ? (
                <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700 shrink-0">
                  <img
                    src={photoPreviewUrl}
                    alt="Vista previa del ejercicio"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFile(null);
                      setPhotoPreviewUrl(null);
                      setRemoveExistingPhoto(true);
                    }}
                    aria-label="Quitar fotografía"
                    className="absolute top-1 right-1 w-7 h-7 rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}

              <label className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-neutral-800 dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] cursor-pointer inline-flex items-center gap-2 transition-colors">
                <ImagePlus className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
                <span>Elegir de galería</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleFilePick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>

              <label className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-neutral-800 dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] cursor-pointer inline-flex items-center gap-2 transition-colors">
                <Camera className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
                <span>Tomar foto</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleFilePick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor="ex-notes"
              className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
            >
              Notas personales
            </label>
            <textarea
              id="ex-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Altura del asiento, agarre, ritmo de bajada..."
              className="w-full p-3 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-500">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-neutral-800 dark:text-[#F5F5F5] hover:bg-neutral-200 dark:hover:bg-[#2F2F2F] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Guardando...' : editingExercise ? 'Guardar cambios' : 'Crear ejercicio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
