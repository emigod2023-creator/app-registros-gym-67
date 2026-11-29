import JSZip from 'jszip';
import type {
  ActiveSession,
  AppSettings,
  BackupDataPayload,
  BackupManifest,
  Exercise,
  MuscleGroup,
  PhotoRecord,
  Routine,
  SerializedPhotoMeta,
  WorkoutHistoryEntry,
} from '../types/gym';
import { formatDualWeight } from './units';

export const BACKUP_FORMAT_VERSION = 1;
export const APP_NAME = 'App de Registros Gym 67';
export const APP_VERSION = '1.0.0';

export function computeSimpleChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildBackupFileName(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `Gym67_Respaldo_${year}-${month}-${day}.zip`;
}

function getExtensionForMime(mimeType: string): string {
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('png')) return 'png';
  return 'jpg';
}

export async function createBackupZip(params: {
  groups: MuscleGroup[];
  exercises: Exercise[];
  routines: Routine[];
  history: WorkoutHistoryEntry[];
  activeSessions: ActiveSession[];
  settings: AppSettings;
  photos: PhotoRecord[];
  createdAt?: Date;
}): Promise<{ blob: Blob; fileName: string; manifest: BackupManifest }> {
  const zip = new JSZip();
  const nowDate = params.createdAt ?? new Date();
  const photosFolder = zip.folder('photos');

  const photosMeta: SerializedPhotoMeta[] = [];
  for (const photo of params.photos) {
    const ext = getExtensionForMime(photo.mimeType);
    const fileName = `${photo.id}.${ext}`;
    photosMeta.push({
      id: photo.id,
      fileName,
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      sizeBytes: photo.sizeBytes,
      updatedAt: photo.updatedAt,
    });
    photosFolder?.file(fileName, photo.blob);
  }

  const payload: BackupDataPayload = {
    groups: params.groups,
    exercises: params.exercises,
    routines: params.routines,
    history: params.history,
    activeSessions: params.activeSessions,
    settings: params.settings,
    photosMeta,
  };

  const dataJson = JSON.stringify(payload, null, 2);
  const checksum = computeSimpleChecksum(dataJson);

  const manifest: BackupManifest = {
    formatVersion: BACKUP_FORMAT_VERSION,
    appName: APP_NAME,
    appVersion: params.settings.appVersion || APP_VERSION,
    createdAt: nowDate.toISOString(),
    checksum,
    counts: {
      groups: params.groups.length,
      exercises: params.exercises.length,
      routines: params.routines.length,
      history: params.history.length,
      activeSessions: params.activeSessions.length,
      photos: params.photos.length,
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('data.json', dataJson);

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    blob,
    fileName: buildBackupFileName(nowDate),
    manifest,
  };
}

export interface ParsedBackupPackage {
  manifest: BackupManifest;
  payload: BackupDataPayload;
  photos: PhotoRecord[];
  warnings: string[];
}

export async function parseAndValidateBackupZip(
  fileInput: Blob | ArrayBuffer | Uint8Array
): Promise<ParsedBackupPackage> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(fileInput);
  } catch {
    throw new Error('El archivo seleccionado no es un paquete ZIP válido.');
  }

  const manifestFile = zip.file('manifest.json');
  const dataFile = zip.file('data.json');

  if (!manifestFile || !dataFile) {
    throw new Error('El archivo ZIP no corresponde a un respaldo válido de App de Registros Gym 67.');
  }

  const manifestText = await manifestFile.async('string');
  const dataText = await dataFile.async('string');

  let manifest: BackupManifest;
  let payload: BackupDataPayload;

  try {
    manifest = JSON.parse(manifestText) as BackupManifest;
    payload = JSON.parse(dataText) as BackupDataPayload;
  } catch {
    throw new Error('Los datos internos del respaldo están dañados o tienen formato incorrecto.');
  }

  if (manifest.appName !== APP_NAME || typeof manifest.formatVersion !== 'number') {
    throw new Error('Este respaldo no pertenece a App de Registros Gym 67.');
  }

  if (manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('La versión de este respaldo es más reciente que la aplicación instalada.');
  }

  const expectedChecksum = computeSimpleChecksum(dataText);
  if (manifest.checksum !== expectedChecksum) {
    throw new Error('La comprobación de integridad falló. El archivo pudo haberse alterado o dañado.');
  }

  if (
    !Array.isArray(payload.groups) ||
    !Array.isArray(payload.exercises) ||
    !Array.isArray(payload.routines) ||
    !Array.isArray(payload.history) ||
    !Array.isArray(payload.activeSessions) ||
    !payload.settings
  ) {
    throw new Error('Faltan estructuras obligatorias dentro del respaldo.');
  }

  const warnings: string[] = [];
  const groupIds = new Set(payload.groups.map((g) => g.id));
  for (const ex of payload.exercises) {
    if (!groupIds.has(ex.groupId)) {
      warnings.push(`El ejercicio "${ex.name}" hace referencia a un grupo faltante.`);
    }
  }

  const photos: PhotoRecord[] = [];
  const photosMeta = Array.isArray(payload.photosMeta) ? payload.photosMeta : [];
  for (const meta of photosMeta) {
    const photoEntry = zip.file(`photos/${meta.fileName}`);
    if (!photoEntry) {
      warnings.push(`No se encontró el archivo de fotografía "${meta.fileName}".`);
      continue;
    }
    const blobData = await photoEntry.async('blob');
    const typedBlob = new Blob([blobData], { type: meta.mimeType || 'image/jpeg' });
    photos.push({
      id: meta.id,
      blob: typedBlob,
      mimeType: meta.mimeType || 'image/jpeg',
      width: meta.width,
      height: meta.height,
      sizeBytes: typedBlob.size || meta.sizeBytes,
      updatedAt: meta.updatedAt,
    });
  }

  return {
    manifest,
    payload,
    photos,
    warnings,
  };
}

export interface MergeSummary {
  groups: MuscleGroup[];
  exercises: Exercise[];
  routines: Routine[];
  history: WorkoutHistoryEntry[];
  activeSessions: ActiveSession[];
  photos: PhotoRecord[];
  addedCounts: {
    groups: number;
    exercises: number;
    routines: number;
    history: number;
    photos: number;
  };
  skippedDuplicates: number;
}

export function mergeBackupData(
  current: {
    groups: MuscleGroup[];
    exercises: Exercise[];
    routines: Routine[];
    history: WorkoutHistoryEntry[];
    activeSessions: ActiveSession[];
    photos: PhotoRecord[];
  },
  incoming: ParsedBackupPackage
): MergeSummary {
  let skippedDuplicates = 0;

  const groupById = new Map(current.groups.map((g) => [g.id, g]));
  const groupByNorm = new Map(current.groups.map((g) => [g.normalizedName, g]));
  const groupIdRemap = new Map<string, string>();
  let addedGroups = 0;

  for (const g of incoming.payload.groups) {
    if (groupById.has(g.id)) {
      skippedDuplicates += 1;
    } else if (groupByNorm.has(g.normalizedName)) {
      const existing = groupByNorm.get(g.normalizedName)!;
      groupIdRemap.set(g.id, existing.id);
      skippedDuplicates += 1;
    } else {
      groupById.set(g.id, g);
      groupByNorm.set(g.normalizedName, g);
      addedGroups += 1;
    }
  }

  const exById = new Map(current.exercises.map((e) => [e.id, e]));
  let addedExercises = 0;
  for (const ex of incoming.payload.exercises) {
    if (exById.has(ex.id)) {
      skippedDuplicates += 1;
    } else {
      const mappedGroupId = groupIdRemap.get(ex.groupId) ?? ex.groupId;
      exById.set(ex.id, { ...ex, groupId: mappedGroupId });
      addedExercises += 1;
    }
  }

  const routineById = new Map(current.routines.map((r) => [r.id, r]));
  let addedRoutines = 0;
  for (const r of incoming.payload.routines) {
    if (routineById.has(r.id)) {
      skippedDuplicates += 1;
    } else {
      routineById.set(r.id, r);
      addedRoutines += 1;
    }
  }

  const historyById = new Map(current.history.map((h) => [h.id, h]));
  let addedHistory = 0;
  for (const h of incoming.payload.history) {
    if (historyById.has(h.id)) {
      skippedDuplicates += 1;
    } else {
      historyById.set(h.id, h);
      addedHistory += 1;
    }
  }

  const activeById = new Map(current.activeSessions.map((a) => [a.id, a]));
  for (const a of incoming.payload.activeSessions) {
    if (!activeById.has(a.id)) {
      activeById.set(a.id, a);
    }
  }

  const photoById = new Map(current.photos.map((p) => [p.id, p]));
  let addedPhotos = 0;
  for (const p of incoming.photos) {
    if (!photoById.has(p.id)) {
      photoById.set(p.id, p);
      addedPhotos += 1;
    }
  }

  return {
    groups: Array.from(groupById.values()),
    exercises: Array.from(exById.values()),
    routines: Array.from(routineById.values()),
    history: Array.from(historyById.values()),
    activeSessions: Array.from(activeById.values()),
    photos: Array.from(photoById.values()),
    addedCounts: {
      groups: addedGroups,
      exercises: addedExercises,
      routines: addedRoutines,
      history: addedHistory,
      photos: addedPhotos,
    },
    skippedDuplicates,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportHistoryToCsv(history: WorkoutHistoryEntry[]): string {
  const headers = [
    'Fecha',
    'Hora inicio',
    'Hora fin',
    'Duracion (min)',
    'Rutina',
    'Grupo muscular',
    'Ejercicio',
    'Serie',
    'Repeticiones',
    'Peso original',
    'Unidad',
    'Equivalencia kg/lb',
    'Completada',
    'Notas ejercicio',
    'Notas sesion',
  ];

  const rows: string[] = [headers.join(',')];

  const sorted = [...history].sort((a, b) => b.finishedAt - a.finishedAt);
  for (const entry of sorted) {
    const startDate = new Date(entry.startedAt);
    const endDate = new Date(entry.finishedAt);
    const dateStr = startDate.toLocaleDateString('es-ES');
    const startStr = startDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const endStr = endDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const durationMin = Math.round(entry.durationMs / 60000);

    for (const ex of entry.exercises) {
      ex.sets.forEach((s, idx) => {
        const dual = formatDualWeight(s.weight, s.unit, s.loadMode, true);
        rows.push(
          [
            dateStr,
            startStr,
            endStr,
            durationMin,
            entry.routineName || 'Libre',
            ex.groupName,
            ex.name,
            idx + 1,
            s.reps,
            s.weight,
            s.unit,
            dual,
            s.completed ? 'Si' : 'No',
            ex.notes || '',
            entry.notes || '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }
  }

  return rows.join('\n');
}
