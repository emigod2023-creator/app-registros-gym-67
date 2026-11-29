import type { Exercise, MuscleGroup } from '../types/gym';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Normalizes names by trimming, collapsing internal whitespace, lowercasing,
 * and stripping accents/diacritics (e.g. "Tríceps", "triceps", "TRÍCEPS" -> "triceps").
 */
export function normalizeText(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isDuplicateGroupName(
  candidateName: string,
  existingGroups: MuscleGroup[],
  ignoreGroupId?: string
): boolean {
  const normalizedCandidate = normalizeText(candidateName);
  if (!normalizedCandidate) return false;
  return existingGroups.some(
    (g) => g.id !== ignoreGroupId && normalizeText(g.name) === normalizedCandidate
  );
}

export function findSimilarExercises(
  candidateName: string,
  existingExercises: Exercise[],
  ignoreExerciseId?: string
): Exercise[] {
  const normalizedCandidate = normalizeText(candidateName);
  if (!normalizedCandidate) return [];
  return existingExercises.filter((ex) => {
    if (ex.id === ignoreExerciseId) return false;
    const normEx = normalizeText(ex.name);
    return (
      normEx === normalizedCandidate ||
      (normalizedCandidate.length >= 4 &&
        (normEx.includes(normalizedCandidate) || normalizedCandidate.includes(normEx)))
    );
  });
}

/**
 * Sanitizes integer numeric input (reps, planned sets). Rejects letters and negatives.
 */
export function sanitizeNonNegativeIntInput(raw: string): string {
  const digitsOnly = raw.replace(/[^\d]/g, '');
  return digitsOnly;
}

/**
 * Sanitizes decimal weight input. Rejects letters and negative signs, allows a single decimal separator.
 */
export function sanitizeNonNegativeDecimalInput(raw: string): string {
  const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

export function parseNonNegativeInt(raw: string, fallback = 0): number {
  if (raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

export function parseNonNegativeFloat(raw: string, fallback = 0): number {
  if (raw.trim() === '') return fallback;
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}
