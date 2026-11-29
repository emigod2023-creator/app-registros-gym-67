import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { WeightUnit, WorkoutHistoryEntry } from '../types/gym';
import {
  computeExerciseProgress,
  listTrackedExercisesFromHistory,
  type ExerciseSessionPoint,
  type StatsPeriod,
} from '../utils/stats';
import { formatDualWeight, formatNumberCompact } from '../utils/units';

interface ProgressViewProps {
  history: WorkoutHistoryEntry[];
  preferredUnit: WeightUnit;
  showBothUnits: boolean;
}

const PERIOD_OPTIONS: { key: StatsPeriod; label: string }[] = [
  { key: '7d', label: 'Semana' },
  { key: '30d', label: 'Mes' },
  { key: '90d', label: '3 meses' },
  { key: '180d', label: '6 meses' },
  { key: 'all', label: 'Todo' },
];

interface SimpleLineChartProps {
  title: string;
  unitLabel: string;
  points: ExerciseSessionPoint[];
  valueAccessor: (p: ExerciseSessionPoint) => number;
  accentHex?: string;
}

const SimpleLineChart: React.FC<SimpleLineChartProps> = ({
  title,
  unitLabel,
  points,
  valueAccessor,
  accentHex = '#FF8A1F',
}) => {
  const values = points.map(valueAccessor);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || Math.max(1, maxVal * 0.2);
  const yMin = Math.max(0, minVal - range * 0.15);
  const yMax = maxVal + range * 0.15;
  const yRange = yMax - yMin || 1;

  const width = 640;
  const height = 220;
  const padL = 52;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
    const val = valueAccessor(p);
    const y = padT + plotH - ((val - yMin) / yRange) * plotH;
    return { x, y, val, label: p.dateLabel };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints =
    coords.length >= 2
      ? `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${polylinePoints} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`
      : '';

  const yTicks = [yMin, yMin + yRange / 2, yMax];

  return (
    <div className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5]">{title}</h3>
        <span className="text-xs font-mono-num text-neutral-500 dark:text-[#999999]">
          {unitLabel}
        </span>
      </div>

      {points.length < 2 ? (
        <div className="py-8 text-center text-xs text-neutral-500 dark:text-[#999999]">
          Se necesitan al menos 2 sesiones registradas en este periodo para trazar la gráfica de
          evolución.
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={title}
          >
            {yTicks.map((tick, idx) => {
              const y = padT + plotH - ((tick - yMin) / yRange) * plotH;
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-neutral-200 dark:text-neutral-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    className="fill-neutral-500 dark:fill-neutral-400 font-mono-num"
                  >
                    {formatNumberCompact(tick)}
                  </text>
                </g>
              );
            })}

            {areaPoints && (
              <polygon points={areaPoints} fill={accentHex} fillOpacity="0.14" />
            )}

            <polyline
              fill="none"
              stroke={accentHex}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />

            {coords.map((c, idx) => (
              <g key={idx}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r="5"
                  fill={accentHex}
                  stroke="#121212"
                  strokeWidth="2"
                />
                <title>{`${c.label}: ${formatNumberCompact(c.val)} ${unitLabel}`}</title>
                {(idx === 0 ||
                  idx === coords.length - 1 ||
                  coords.length <= 7 ||
                  idx % Math.ceil(coords.length / 6) === 0) && (
                  <text
                    x={c.x}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="11"
                    className="fill-neutral-500 dark:fill-neutral-400 font-mono-num"
                  >
                    {c.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
};

export const ProgressView: React.FC<ProgressViewProps> = ({
  history,
  preferredUnit,
  showBothUnits,
}) => {
  const trackedExercises = useMemo(() => listTrackedExercisesFromHistory(history), [history]);
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>('');
  const [period, setPeriod] = useState<StatsPeriod>('all');
  const [displayUnit, setDisplayUnit] = useState<WeightUnit>(preferredUnit);

  useEffect(() => {
    setDisplayUnit(preferredUnit);
  }, [preferredUnit]);

  useEffect(() => {
    if (trackedExercises.length === 0) {
      setSelectedExerciseKey('');
      return;
    }
    const stillExists = trackedExercises.some((e) => e.sourceExerciseId === selectedExerciseKey);
    if (!stillExists) {
      setSelectedExerciseKey(trackedExercises[0].sourceExerciseId);
    }
  }, [selectedExerciseKey, trackedExercises]);

  const summary = useMemo(
    () => computeExerciseProgress(history, selectedExerciseKey, displayUnit, period),
    [displayUnit, history, period, selectedExerciseKey]
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#121212] dark:text-[#F5F5F5]">
              Progreso y estadísticas
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
              Evolución calculada exclusivamente con los entrenamientos reales guardados.
            </p>
          </div>

          <div
            className="inline-flex rounded-xl bg-neutral-100 dark:bg-[#242424] p-1 border border-neutral-200 dark:border-neutral-700 self-start"
            role="group"
            aria-label="Unidad de visualización en gráficas"
          >
            <button
              type="button"
              onClick={() => setDisplayUnit('kg')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-bold transition-colors ${
                displayUnit === 'kg'
                  ? 'bg-[#FF8A1F] text-[#121212]'
                  : 'text-neutral-600 dark:text-[#999999]'
              }`}
            >
              Ver en kg
            </button>
            <button
              type="button"
              onClick={() => setDisplayUnit('lb')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-bold transition-colors ${
                displayUnit === 'lb'
                  ? 'bg-[#FF8A1F] text-[#121212]'
                  : 'text-neutral-600 dark:text-[#999999]'
              }`}
            >
              Ver en lb
            </button>
          </div>
        </div>

        {trackedExercises.length > 0 && (
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
            <div className="flex-1 max-w-md">
              <label
                htmlFor="progress-ex-select"
                className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1"
              >
                Ejercicio
              </label>
              <select
                id="progress-ex-select"
                value={selectedExerciseKey}
                onChange={(e) => setSelectedExerciseKey(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-700 text-sm font-medium text-[#121212] dark:text-[#F5F5F5]"
              >
                {trackedExercises.map((ex) => (
                  <option key={ex.sourceExerciseId} value={ex.sourceExerciseId}>
                    {ex.name} ({ex.groupName} · {ex.sessionCount}{' '}
                    {ex.sessionCount === 1 ? 'sesión' : 'sesiones'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-neutral-500 dark:text-[#999999] mb-1">
                Periodo
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPeriod(opt.key)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      period === opt.key
                        ? 'bg-[#FF8A1F] text-[#121212]'
                        : 'bg-neutral-100 dark:bg-[#242424] text-neutral-600 dark:text-[#999999] border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {trackedExercises.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FF8A1F]/15 text-[#FF8A1F] flex items-center justify-center mx-auto">
            <BarChart3 className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Sin datos suficientes todavía
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-[#999999] max-w-md mx-auto">
            Completa y guarda entrenamientos para visualizar gráficas reales de peso máximo,
            repeticiones y volumen acumulado.
          </p>
        </section>
      ) : !summary ? (
        <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-8 text-center">
          <p className="text-sm text-neutral-600 dark:text-[#999999]">
            No hay registros para este ejercicio dentro del periodo seleccionado.
          </p>
        </section>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4">
              <div className="text-xs text-neutral-500 dark:text-[#999999]">Mayor peso</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                {summary.highestWeight !== null
                  ? `${formatNumberCompact(summary.highestWeight)} ${displayUnit}`
                  : 'Peso corporal'}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4">
              <div className="text-xs text-neutral-500 dark:text-[#999999]">Máx. repeticiones</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                {summary.highestReps}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4">
              <div className="text-xs text-neutral-500 dark:text-[#999999]">Entrenamientos</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                {summary.sessionCount}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-4">
              <div className="text-xs text-neutral-500 dark:text-[#999999]">Volumen acumulado</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
                {summary.totalVolume !== null
                  ? `${formatNumberCompact(summary.totalVolume)} ${displayUnit}`
                  : 'N/A'}
              </div>
            </div>
          </section>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {summary.hasExternalLoad && (
              <SimpleLineChart
                title="Evolución del peso máximo"
                unitLabel={displayUnit}
                points={summary.points}
                valueAccessor={(p) => p.maxWeight}
              />
            )}

            <SimpleLineChart
              title="Evolución de repeticiones máximas"
              unitLabel="reps"
              points={summary.points}
              valueAccessor={(p) => p.maxReps}
              accentHex="#22C55E"
            />

            {summary.hasExternalLoad && (
              <div className="lg:col-span-2">
                <SimpleLineChart
                  title="Evolución del volumen de entrenamiento"
                  unitLabel={displayUnit}
                  points={summary.points}
                  valueAccessor={(p) => p.totalVolume}
                  accentHex="#3B82F6"
                />
              </div>
            )}
          </div>

          {/* Series History Table */}
          <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5">
            <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5] mb-3">
              Historial de series de {summary.exerciseName}
            </h3>
            <div className="space-y-3">
              {[...summary.points].reverse().map((pt) => (
                <div
                  key={pt.historyId}
                  className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[#E06D00] dark:text-[#FF8A1F] font-mono-num">
                    {new Date(pt.dateTimestamp).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <div className="font-mono-num text-[#121212] dark:text-[#E5E5E5]">
                    {pt.sets
                      .map(
                        (s) =>
                          `${s.reps} × ${formatDualWeight(
                            s.weight,
                            s.unit,
                            s.loadMode,
                            showBothUnits
                          )}`
                      )
                      .join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
