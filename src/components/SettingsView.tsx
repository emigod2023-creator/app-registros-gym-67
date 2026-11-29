import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Info,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { StorageStatusInfo } from '../db/indexedDb';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type {
  AppSettings,
  Exercise,
  MuscleGroup,
  PhotoRecord,
  Routine,
  WorkoutHistoryEntry,
} from '../types/gym';
import {
  APP_NAME,
  APP_VERSION,
  exportHistoryToCsv,
  parseAndValidateBackupZip,
  type ParsedBackupPackage,
} from '../utils/backup';
import { formatBytes } from '../utils/images';
import { parseNonNegativeInt, sanitizeNonNegativeIntInput } from '../utils/validation';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  settings: AppSettings;
  storageInfo: StorageStatusInfo;
  groups: MuscleGroup[];
  exercises: Exercise[];
  routines: Routine[];
  history: WorkoutHistoryEntry[];
  photos: PhotoRecord[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshStorage: () => Promise<void>;
  onExportBackupZip: () => Promise<{ blob: Blob; fileName: string }>;
  onRestoreBackup: (
    parsed: ParsedBackupPackage,
    mode: 'replace' | 'merge'
  ) => Promise<{
    mode: 'replace' | 'merge';
    addedCounts: {
      groups: number;
      exercises: number;
      routines: number;
      history: number;
      photos: number;
    };
    skippedDuplicates: number;
  }>;
  onResetAllData: () => Promise<void>;
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  storageInfo,
  groups,
  exercises,
  routines,
  history,
  photos,
  onUpdateSettings,
  onRefreshStorage,
  onExportBackupZip,
  onRestoreBackup,
  onResetAllData,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [busyBackup, setBusyBackup] = useState(false);

  const [pendingRestore, setPendingRestore] = useState<ParsedBackupPackage | null>(null);
  const [downloadSafetyBeforeReplace, setDownloadSafetyBeforeReplace] = useState(true);

  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);

  const handleDownloadZip = async () => {
    setBusyBackup(true);
    setBackupStatus(null);
    try {
      const { blob, fileName } = await onExportBackupZip();
      triggerFileDownload(blob, fileName);
      setBackupStatus({
        type: 'success',
        message: `Paquete de traslado generado y descargado (${fileName}).`,
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo generar el respaldo ZIP.',
      });
    } finally {
      setBusyBackup(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportHistoryToCsv(history);
    const dateStr = new Date().toISOString().slice(0, 10);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerFileDownload(blob, `Gym67_Historial_${dateStr}.csv`);
    setBackupStatus({
      type: 'success',
      message: `Historial exportado en formato CSV (${history.length} sesiones).`,
    });
  };

  const handleExportJson = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const payload = {
      appName: APP_NAME,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      groups,
      exercises,
      routines,
      history,
      settings,
      photosCount: photos.length,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerFileDownload(blob, `Gym67_Datos_${dateStr}.json`);
    setBackupStatus({
      type: 'success',
      message: 'Datos estructurados exportados en JSON.',
    });
  };

  const handlePickRestoreZip = async (file?: File) => {
    if (!file) return;
    setBusyBackup(true);
    setBackupStatus(null);
    try {
      const parsed = await parseAndValidateBackupZip(file);
      setPendingRestore(parsed);
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al validar el archivo ZIP.',
      });
    } finally {
      setBusyBackup(false);
    }
  };

  const executeRestore = async (mode: 'replace' | 'merge') => {
    if (!pendingRestore) return;
    setBusyBackup(true);
    setBackupStatus(null);
    try {
      if (mode === 'replace' && downloadSafetyBeforeReplace && (groups.length > 0 || history.length > 0)) {
        const safety = await onExportBackupZip();
        triggerFileDownload(safety.blob, `Seguridad_${safety.fileName}`);
      }
      const res = await onRestoreBackup(pendingRestore, mode);
      setPendingRestore(null);
      setBackupStatus({
        type: 'success',
        message:
          res.mode === 'replace'
            ? `Restauración completa exitosa: ${res.addedCounts.groups} grupos, ${res.addedCounts.exercises} ejercicios, ${res.addedCounts.history} sesiones y ${res.addedCounts.photos} fotos.`
            : `Fusión completada: +${res.addedCounts.groups} grupos, +${res.addedCounts.exercises} ejercicios, +${res.addedCounts.history} sesiones, +${res.addedCounts.photos} fotos (${res.skippedDuplicates} elementos ya existentes omitidos).`,
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Falló la restauración. Tus datos anteriores permanecen intactos.',
      });
    } finally {
      setBusyBackup(false);
    }
  };

  const photosTotalBytes = photos.reduce((acc, p) => acc + p.sizeBytes, 0);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#121212] dark:text-[#F5F5F5]">
          Ajustes y respaldos locales
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
          Personaliza la apariencia, unidades predeterminadas y gestiona tus copias de seguridad sin
          depender de servidores ni cuentas.
        </p>
      </section>

      {/* BACKUP AND PHONE TRANSFER SECTION (HIGHEST PRIORITY) */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border-2 border-[#FF8A1F]/40 p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FF8A1F]/15 text-[#FF8A1F] flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
              Copias de seguridad y traslado de teléfono
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-[#999999]">
              Genera un único archivo ZIP con todos tus grupos, ejercicios, series en kg/lb,
              fotografías locales, rutinas, historial y ajustes para moverlo por cable USB,
              Bluetooth o Quick Share a otro teléfono sin internet.
            </p>
          </div>
        </div>

        {settings.lastBackupAt && (
          <p className="text-xs text-neutral-500 dark:text-[#999999]">
            Última copia de seguridad creada:{' '}
            <strong className="text-[#121212] dark:text-[#F5F5F5]">
              {new Date(settings.lastBackupAt).toLocaleString('es-ES')}
            </strong>
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5]">
                Exportar paquete completo de traslado
              </h3>
              <p className="mt-1 text-xs text-neutral-600 dark:text-[#999999]">
                Incluye {groups.length} {groups.length === 1 ? 'grupo' : 'grupos'},{' '}
                {exercises.length} {exercises.length === 1 ? 'ejercicio' : 'ejercicios'},{' '}
                {routines.length} {routines.length === 1 ? 'rutina' : 'rutinas'},{' '}
                {history.length} {history.length === 1 ? 'sesión' : 'sesiones'} y{' '}
                {photos.length} {photos.length === 1 ? 'fotografía original' : 'fotografías originales'}.
              </p>
            </div>
            <button
              type="button"
              disabled={busyBackup}
              onClick={() => void handleDownloadZip()}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl text-sm font-bold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Descargar todos mis datos</span>
            </button>
          </div>

          <div className="rounded-2xl bg-neutral-50 dark:bg-[#242424] border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#121212] dark:text-[#F5F5F5]">
                Importar paquete en otro teléfono
              </h3>
              <p className="mt-1 text-xs text-neutral-600 dark:text-[#999999]">
                Selecciona un archivo ZIP generado por App de Registros Gym 67 para inspeccionar su
                contenido y restaurarlo por completo o fusionarlo.
              </p>
            </div>
            <label className="w-full min-h-[48px] px-4 py-3 rounded-xl text-sm font-bold bg-neutral-900 dark:bg-[#F5F5F5] text-white dark:text-[#121212] hover:opacity-90 cursor-pointer inline-flex items-center justify-center gap-2 transition-opacity">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Restaurar datos desde otro teléfono</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                disabled={busyBackup}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  void handlePickRestoreZip(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {/* Additional exports */}
        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] inline-flex items-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
            <span>Exportar historial a CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] border border-neutral-200 dark:border-neutral-700 hover:border-[#FF8A1F] inline-flex items-center gap-2"
          >
            <FileText className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
            <span>Exportar datos en JSON</span>
          </button>
        </div>

        {backupStatus && (
          <div
            role="status"
            className={`rounded-xl p-3.5 text-xs font-medium flex items-start gap-2.5 ${
              backupStatus.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30'
            }`}
          >
            {backupStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{backupStatus.message}</span>
          </div>
        )}
      </section>

      {/* Preferences: Theme, Units, Timers */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
          Apariencia y preferencias
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]">
                Tema de la interfaz
              </div>
              <div className="text-xs text-neutral-500 dark:text-[#999999]">
                Modo oscuro por defecto o modo claro
              </div>
            </div>
            <div className="inline-flex rounded-xl bg-neutral-200 dark:bg-[#1B1B1B] p-1">
              <button
                type="button"
                onClick={() => void onUpdateSettings({ theme: 'dark' })}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  settings.theme === 'dark'
                    ? 'bg-[#FF8A1F] text-[#121212]'
                    : 'text-neutral-600 dark:text-[#999999]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                onClick={() => void onUpdateSettings({ theme: 'light' })}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                  settings.theme === 'light'
                    ? 'bg-[#FF8A1F] text-[#121212]'
                    : 'text-neutral-600 dark:text-[#999999]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Claro</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]">
                Unidad preferida
              </div>
              <div className="text-xs text-neutral-500 dark:text-[#999999]">
                No altera los valores ya guardados
              </div>
            </div>
            <div className="inline-flex rounded-xl bg-neutral-200 dark:bg-[#1B1B1B] p-1">
              <button
                type="button"
                onClick={() => void onUpdateSettings({ preferredUnit: 'kg' })}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold ${
                  settings.preferredUnit === 'kg'
                    ? 'bg-[#FF8A1F] text-[#121212]'
                    : 'text-neutral-600 dark:text-[#999999]'
                }`}
              >
                kg
              </button>
              <button
                type="button"
                onClick={() => void onUpdateSettings({ preferredUnit: 'lb' })}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold ${
                  settings.preferredUnit === 'lb'
                    ? 'bg-[#FF8A1F] text-[#121212]'
                    : 'text-neutral-600 dark:text-[#999999]'
                }`}
              >
                lb
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]">
                Mostrar ambas unidades (kg | lb)
              </div>
              <div className="text-xs text-neutral-500 dark:text-[#999999]">
                Muestra simultáneamente el equivalente calculado
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showBothUnits}
              onClick={() => void onUpdateSettings({ showBothUnits: !settings.showBothUnits })}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold transition-colors ${
                settings.showBothUnits
                  ? 'bg-[#FF8A1F] text-[#121212]'
                  : 'bg-neutral-200 dark:bg-[#1B1B1B] text-neutral-600 dark:text-[#999999]'
              }`}
            >
              {settings.showBothUnits ? 'Activado' : 'Desactivado'}
            </button>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-4 flex items-center justify-between gap-3">
            <div>
              <label
                htmlFor="rest-default-sec"
                className="text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]"
              >
                Descanso por defecto (seg)
              </label>
              <div className="text-xs text-neutral-500 dark:text-[#999999]">
                Temporizador opcional entre series
              </div>
            </div>
            <input
              id="rest-default-sec"
              type="text"
              inputMode="numeric"
              value={String(settings.defaultRestSeconds)}
              onChange={(e) => {
                const val = parseNonNegativeInt(
                  sanitizeNonNegativeIntInput(e.target.value),
                  90
                );
                void onUpdateSettings({ defaultRestSeconds: val });
              }}
              className="w-20 min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-700 text-center font-mono-num text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]"
            />
          </div>
        </div>
      </section>

      {/* Storage & PWA Status */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
            Almacenamiento local e instalación PWA
          </h2>
          <button
            type="button"
            onClick={() => void onRefreshStorage()}
            className="min-h-[38px] px-3 rounded-xl text-xs font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
          >
            Actualizar estado
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3.5">
            <div className="flex items-center gap-2 text-neutral-500 dark:text-[#999999]">
              <ShieldCheck className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              <span>Almacenamiento persistente</span>
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[#121212] dark:text-[#F5F5F5]">
              {storageInfo.persisted ? 'Concedido por el navegador' : 'Estándar local'}
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3.5">
            <div className="flex items-center gap-2 text-neutral-500 dark:text-[#999999]">
              <HardDrive className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              <span>Uso estimado</span>
            </div>
            <div className="mt-1.5 text-sm font-semibold font-mono-num text-[#121212] dark:text-[#F5F5F5]">
              {storageInfo.usageBytes !== null ? formatBytes(storageInfo.usageBytes) : 'Disponible'}
              {storageInfo.quotaBytes ? ` / ${formatBytes(storageInfo.quotaBytes)}` : ''}
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3.5">
            <div className="flex items-center gap-2 text-neutral-500 dark:text-[#999999]">
              <Database className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
              <span>Fotografías guardadas</span>
            </div>
            <div className="mt-1.5 text-sm font-semibold font-mono-num text-[#121212] dark:text-[#F5F5F5]">
              {photos.length} ({formatBytes(photosTotalBytes)})
            </div>
          </div>
        </div>

        {!isInstalled && isInstallable && (
          <div className="rounded-xl bg-[#FF8A1F]/15 border border-[#FF8A1F]/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#121212] dark:text-[#F5F5F5]">
              Instala <strong>{APP_NAME}</strong> en tu pantalla de inicio para abrirla como
              aplicación independiente sin conexión.
            </div>
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-[42px] px-4 rounded-xl text-xs font-bold bg-[#FF8A1F] text-[#121212]"
            >
              Instalar aplicación
            </button>
          </div>
        )}

        {isIOS && !isInstalled && (
          <p className="text-xs text-neutral-500 dark:text-[#999999]">
            En iPhone/iPad: abre el menú Compartir en Safari y selecciona "Agregar a inicio" para
            instalar Gym 67 sin conexión.
          </p>
        )}
      </section>

      {/* App Info & Danger Zone */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-[#FF8A1F] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="text-xs text-neutral-600 dark:text-[#999999] space-y-1">
            <div className="text-sm font-bold text-[#121212] dark:text-[#F5F5F5]">
              {APP_NAME} (v{APP_VERSION})
            </div>
            <p>
              Privacidad total: sin cuentas, sin publicidad, sin analíticas y sin sincronización en
              la nube. Cada dispositivo conserva su propia base de datos local en IndexedDB.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setResetStep(1)}
          className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          <span>Borrar todos los datos</span>
        </button>
      </section>

      {/* Restore Preview & Mode Modal */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar restauración de respaldo"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-2xl font-bold text-[#121212] dark:text-[#F5F5F5]">
              Respaldo validado correctamente
            </h3>
            <p className="text-xs text-neutral-500 dark:text-[#999999]">
              Creado el {new Date(pendingRestore.manifest.createdAt).toLocaleString('es-ES')} ·
              Versión {pendingRestore.manifest.appVersion}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono-num">
              <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3">
                <div className="font-sans text-neutral-500">Grupos</div>
                <div className="text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {pendingRestore.payload.groups.length}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3">
                <div className="font-sans text-neutral-500">Ejercicios</div>
                <div className="text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {pendingRestore.payload.exercises.length}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3">
                <div className="font-sans text-neutral-500">Rutinas</div>
                <div className="text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {pendingRestore.payload.routines.length}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3">
                <div className="font-sans text-neutral-500">Historial</div>
                <div className="text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {pendingRestore.payload.history.length}
                </div>
              </div>
              <div className="rounded-xl bg-neutral-50 dark:bg-[#242424] p-3">
                <div className="font-sans text-neutral-500">Fotografías</div>
                <div className="text-base font-bold text-[#121212] dark:text-[#F5F5F5]">
                  {pendingRestore.photos.length}
                </div>
              </div>
            </div>

            {pendingRestore.warnings.length > 0 && (
              <div className="rounded-xl bg-amber-500/15 p-3 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                {pendingRestore.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-[#B0B0B0]">
              <input
                type="checkbox"
                checked={downloadSafetyBeforeReplace}
                onChange={(e) => setDownloadSafetyBeforeReplace(e.target.checked)}
              />
              <span>Descargar copia de seguridad de los datos actuales antes de reemplazar</span>
            </label>

            <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium bg-neutral-100 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyBackup}
                onClick={() => void executeRestore('merge')}
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-neutral-900 dark:bg-[#F5F5F5] text-white dark:text-[#121212]"
              >
                Fusionar datos
              </button>
              <button
                type="button"
                disabled={busyBackup}
                onClick={() => void executeRestore('replace')}
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-[#FF8A1F] text-[#121212]"
              >
                Restaurar completamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Double Confirmation for Deleting All Data */}
      <ConfirmDialog
        open={resetStep === 1}
        title="¿Borrar todos los datos locales?"
        description="Esta acción eliminará grupos musculares, ejercicios, series, fotografías, rutinas e historial de este dispositivo."
        confirmLabel="Continuar"
        danger
        onCancel={() => setResetStep(0)}
        onConfirm={() => setResetStep(2)}
      />

      <ConfirmDialog
        open={resetStep === 2}
        title="Confirmación final obligatoria"
        description="No se podrá recuperar la información a menos que tengas un paquete ZIP de respaldo. ¿Confirmas el borrado completo?"
        confirmLabel="Sí, borrar todo"
        danger
        onCancel={() => setResetStep(0)}
        onConfirm={() => {
          setResetStep(0);
          void onResetAllData();
        }}
      />
    </div>
  );
};
