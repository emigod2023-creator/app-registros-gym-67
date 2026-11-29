import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Download,
  Dumbbell,
  History,
  Home,
  Loader2,
  Play,
  Settings,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import type { ActiveSession, AppTab, SaveState } from '../types/gym';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface NavigationProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  saveState: SaveState;
  saveError: string | null;
  activeSession: ActiveSession | null;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'entrenamiento', label: 'Entrenar', icon: Dumbbell },
  { id: 'rutinas', label: 'Rutinas', icon: CalendarDays },
  { id: 'historial', label: 'Historial', icon: History },
  { id: 'progreso', label: 'Progreso', icon: BarChart3 },
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onChangeTab,
  saveState,
  saveError,
  activeSession,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIosGuide, setShowIosGuide] = useState(false);

  return (
    <>
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F7F7F8]/95 dark:bg-[#121212]/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 lg:shrink-0">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt="Logo Gym 67"
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <span className="font-display text-xl xl:text-2xl font-bold tracking-tight text-[#121212] dark:text-[#F5F5F5] whitespace-nowrap truncate lg:overflow-visible">
              App de Registros Gym 67
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-2 xl:gap-4" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[40px] px-2 py-1.5 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border-b-2 ${
                    isActive
                      ? 'border-[#FF8A1F] text-[#E06D00] dark:text-[#FF8A1F]'
                      : 'border-transparent text-neutral-600 dark:text-[#999999] hover:text-[#121212] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.id === 'entrenamiento' ? 'Entrenamiento' : item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {saveState !== 'idle' && (
              <div
                aria-live="polite"
                className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
              >
                {saveState === 'saving' && (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF8A1F]" aria-hidden="true" />
                    <span className="text-neutral-600 dark:text-[#999999]">Guardando...</span>
                  </>
                )}
                {saveState === 'saved' && (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                    <span className="hidden sm:inline text-neutral-600 dark:text-[#999999]">
                      Guardado
                    </span>
                  </>
                )}
                {saveState === 'error' && (
                  <span className="inline-flex items-center gap-1 text-red-500" title={saveError || undefined}>
                    <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Error al guardar</span>
                  </span>
                )}
              </div>
            )}

            {!isOnline && (
              <span
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap"
                title="Funcionando sin conexión a internet"
              >
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sin conexión</span>
              </span>
            )}

            {activeSession && activeTab !== 'entrenamiento' && (
              <button
                type="button"
                onClick={() => onChangeTab('entrenamiento')}
                className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{activeSession.status === 'paused' ? 'En pausa' : 'En curso'}</span>
              </button>
            )}

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => {
                  void install();
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Instalar app</span>
                <span className="sm:hidden">Instalar</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium bg-neutral-200 dark:bg-[#242424] text-[#121212] dark:text-[#F5F5F5] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Instalar</span>
              </button>
            )}

            {!activeSession && activeTab !== 'entrenamiento' && (
              <button
                type="button"
                onClick={() => onChangeTab('entrenamiento')}
                className="hidden sm:inline-flex min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#FF8A1F] text-[#121212] hover:bg-[#e57814] items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Entrenar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Barra de navegación inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1B1B1B]/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 pb-safe"
      >
        <div className="grid grid-cols-6 items-center h-14 max-w-2xl mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center h-full min-w-[44px] px-1 transition-colors ${
                  isActive
                    ? 'text-[#E06D00] dark:text-[#FF8A1F]'
                    : 'text-neutral-500 dark:text-[#999999] hover:text-[#121212] dark:hover:text-[#F5F5F5]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] font-medium mt-0.5 truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* iOS Safari Install Guide */}
      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cómo instalar App de Registros Gym 67 en iPhone o iPad"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#121212] dark:text-[#F5F5F5]">
              Instalar en iPhone / iPad
            </h3>
            <ol className="mt-3 space-y-2 text-sm text-neutral-600 dark:text-[#B0B0B0] list-decimal list-inside">
              <li>Pulsa el botón <strong>Compartir</strong> en la barra de Safari.</li>
              <li>Desplázate y elige <strong>Agregar a inicio</strong>.</li>
              <li>Confirma el nombre <strong>Gym 67</strong> para usarla sin conexión.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#FF8A1F] text-[#121212] font-semibold text-sm"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
