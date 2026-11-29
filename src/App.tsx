import { useState } from 'react';
import { HistoryView } from './components/HistoryView';
import { LibraryView } from './components/LibraryView';
import { Navigation } from './components/Navigation';
import { ProgressView } from './components/ProgressView';
import { RoutinesView } from './components/RoutinesView';
import { SettingsView } from './components/SettingsView';
import { WorkoutView } from './components/WorkoutView';
import { useGymStore } from './hooks/useGymStore';
import type { AppTab } from './types/gym';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const store = useGymStore();

  const currentActiveSession = store.activeSessions[0] ?? null;

  if (store.loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F7F7F8] dark:bg-[#121212] text-[#121212] dark:text-[#F5F5F5] p-6">
        <div className="text-center space-y-2">
          <div className="font-display text-3xl font-bold text-[#FF8A1F]">
            App de Registros Gym 67
          </div>
          <p className="text-sm text-neutral-500 dark:text-[#999999]">
            Cargando base de datos local...
          </p>
        </div>
      </div>
    );
  }

  if (store.loadError) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F7F7F8] dark:bg-[#121212] text-[#121212] dark:text-[#F5F5F5] p-6">
        <div className="max-w-md rounded-2xl bg-white dark:bg-[#1B1B1B] border border-red-500/40 p-6 text-center space-y-3">
          <h1 className="font-display text-2xl font-bold text-red-500">
            Error al abrir almacenamiento local
          </h1>
          <p className="text-sm text-neutral-600 dark:text-[#999999]">{store.loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F8] dark:bg-[#121212] text-[#121212] dark:text-[#F5F5F5] transition-colors duration-200">
      <Navigation
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        saveState={store.saveState}
        saveError={store.saveError}
        activeSession={currentActiveSession}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
        {activeTab === 'inicio' && (
          <LibraryView
            groups={store.groups}
            exercises={store.exercises}
            photoUrls={store.photoUrls}
            preferredUnit={store.settings.preferredUnit}
            showBothUnits={store.settings.showBothUnits}
            activeSession={currentActiveSession}
            onCreateGroup={store.createGroup}
            onUpdateGroup={store.updateGroup}
            onDeleteGroup={store.deleteGroup}
            onReorderGroups={store.reorderGroups}
            onCreateExercise={store.createExercise}
            onUpdateExercise={store.updateExercise}
            onDuplicateExercise={store.duplicateExercise}
            onDeleteExercise={store.deleteExercise}
            onReorderExercisesInGroup={store.reorderExercisesInGroup}
            onMoveExerciseToGroup={store.moveExerciseToGroup}
            onUpdateExerciseSets={store.updateExerciseSets}
            onSavePhotoFile={store.savePhotoFile}
            onRemovePhoto={store.removePhoto}
            onNavigateTab={setActiveTab}
            onStartQuickWorkout={async () => {
              await store.startEmptyWorkout();
              setActiveTab('entrenamiento');
            }}
          />
        )}

        {activeTab === 'entrenamiento' && (
          <WorkoutView
            activeSession={currentActiveSession}
            routines={store.routines}
            groups={store.groups}
            exercises={store.exercises}
            history={store.history}
            photoUrls={store.photoUrls}
            settings={store.settings}
            onStartEmpty={store.startEmptyWorkout}
            onStartFromRoutine={store.startWorkoutFromRoutine}
            onUpdateSession={store.updateActiveSession}
            onAddExercise={store.addExerciseToActiveSession}
            onTogglePause={store.togglePauseActiveSession}
            onDiscard={store.discardActiveSession}
            onFinish={store.finishActiveSession}
            onNavigateToHistory={() => setActiveTab('historial')}
            onNavigateToLibrary={() => setActiveTab('inicio')}
          />
        )}

        {activeTab === 'rutinas' && (
          <RoutinesView
            routines={store.routines}
            exercises={store.exercises}
            groups={store.groups}
            onCreateRoutine={store.createRoutine}
            onUpdateRoutine={store.updateRoutine}
            onDuplicateRoutine={store.duplicateRoutine}
            onDeleteRoutine={store.deleteRoutine}
            onLaunchWorkoutFromRoutine={async (routine) => {
              await store.startWorkoutFromRoutine(routine);
              setActiveTab('entrenamiento');
            }}
          />
        )}

        {activeTab === 'historial' && (
          <HistoryView
            history={store.history}
            showBothUnits={store.settings.showBothUnits}
            onUpdateHistoryEntry={store.updateHistoryEntry}
            onDeleteHistoryEntry={store.deleteHistoryEntry}
          />
        )}

        {activeTab === 'progreso' && (
          <ProgressView
            history={store.history}
            preferredUnit={store.settings.preferredUnit}
            showBothUnits={store.settings.showBothUnits}
          />
        )}

        {activeTab === 'ajustes' && (
          <SettingsView
            settings={store.settings}
            storageInfo={store.storageInfo}
            groups={store.groups}
            exercises={store.exercises}
            routines={store.routines}
            history={store.history}
            photos={store.photos}
            onUpdateSettings={store.updateSettings}
            onRefreshStorage={store.refreshStorageInfo}
            onExportBackupZip={store.exportFullBackupZip}
            onRestoreBackup={store.restoreFromParsedBackup}
            onResetAllData={store.resetEverything}
          />
        )}
      </main>
    </div>
  );
}
