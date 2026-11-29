import type { ExerciseSetRecord, LoadMode, WeightUnit } from '../types/gym';

export const KG_TO_LB = 2.2046226218;

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (from === to) return value;
  return from === 'kg' ? value * KG_TO_LB : value / KG_TO_LB;
}

export function roundDisplayWeight(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

export function formatNumberCompact(value: number): string {
  const rounded = roundDisplayWeight(value);
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function formatCounterpartWeight(value: number): string {
  const rounded = roundDisplayWeight(value);
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2);
}

/**
 * Preserves original value and unit without mutating or re-rounding the original input.
 * Calculates counterpart dynamically for display:
 * e.g. 100 lb -> "100 lb | 45.36 kg"
 * e.g. 50 kg -> "50 kg | 110.23 lb"
 */
export function formatDualWeight(
  originalWeight: number,
  originalUnit: WeightUnit,
  loadMode: LoadMode = 'weighted',
  showBothUnits = true
): string {
  if (loadMode === 'bodyweight' && originalWeight === 0) {
    return 'Peso corporal';
  }
  const safeWeight = Number.isFinite(originalWeight) && originalWeight >= 0 ? originalWeight : 0;
  const primary = `${formatNumberCompact(safeWeight)} ${originalUnit}`;
  if (!showBothUnits) {
    return loadMode === 'bodyweight' ? `Corporal + ${primary}` : primary;
  }
  const otherUnit: WeightUnit = originalUnit === 'kg' ? 'lb' : 'kg';
  const converted = convertWeight(safeWeight, originalUnit, otherUnit);
  const secondary = `${formatCounterpartWeight(converted)} ${otherUnit}`;
  const label = `${primary} | ${secondary}`;
  return loadMode === 'bodyweight' ? `Corporal + ${label}` : label;
}

export function getSetWeightInUnit(set: Pick<ExerciseSetRecord, 'weight' | 'unit'>, targetUnit: WeightUnit): number {
  return convertWeight(set.weight, set.unit, targetUnit);
}
