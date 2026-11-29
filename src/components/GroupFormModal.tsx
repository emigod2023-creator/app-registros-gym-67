import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { GroupIconKey, MuscleGroup } from '../types/gym';
import { isDuplicateGroupName } from '../utils/validation';
import { GROUP_ICON_OPTIONS, GroupIcon } from './GroupIcon';

interface GroupFormModalProps {
  open: boolean;
  editingGroup: MuscleGroup | null;
  existingGroups: MuscleGroup[];
  onClose: () => void;
  onSubmit: (name: string, icon: GroupIconKey) => Promise<void>;
}

export const GroupFormModal: React.FC<GroupFormModalProps> = ({
  open,
  editingGroup,
  existingGroups,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<GroupIconKey>('dumbbell');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editingGroup?.name ?? '');
      setIcon(editingGroup?.icon ?? 'dumbbell');
      setError(null);
      setSubmitting(false);
    }
  }, [open, editingGroup]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('Escribe un nombre para el grupo muscular.');
      return;
    }
    if (isDuplicateGroupName(trimmed, existingGroups, editingGroup?.id)) {
      setError(`El grupo "${trimmed}" ya existe (sin distinguir mayúsculas ni acentos).`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(trimmed, icon);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el grupo.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-form-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3
            id="group-form-title"
            className="text-xl font-bold text-[#121212] dark:text-[#F5F5F5]"
          >
            {editingGroup ? 'Editar grupo muscular' : 'Nuevo grupo muscular'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de grupo"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#242424]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="group-name-input"
              className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-1.5"
            >
              Nombre del grupo
            </label>
            <input
              id="group-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ej. Pecho, Espalda, Pierna, Tríceps"
              autoFocus
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-[#121212] dark:text-[#F5F5F5] focus:outline-none focus:border-[#FF8A1F]"
            />
            {error && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-500">
                {error}
              </p>
            )}
          </div>

          <div>
            <span className="block text-sm font-medium text-neutral-700 dark:text-[#E5E5E5] mb-2">
              Icono del grupo
            </span>
            <div className="grid grid-cols-5 gap-2">
              {GROUP_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setIcon(opt.key)}
                  aria-label={opt.label}
                  aria-pressed={icon === opt.key}
                  title={opt.label}
                  className={`min-h-[46px] flex items-center justify-center rounded-xl border transition-colors ${
                    icon === opt.key
                      ? 'bg-[#FF8A1F] text-[#121212] border-[#FF8A1F]'
                      : 'bg-neutral-50 dark:bg-[#242424] text-neutral-600 dark:text-[#A3A3A3] border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F]'
                  }`}
                >
                  <GroupIcon icon={opt.key} className="w-5 h-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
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
              {submitting ? 'Guardando...' : editingGroup ? 'Guardar cambios' : 'Crear grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
