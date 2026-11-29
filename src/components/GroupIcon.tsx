import React from 'react';
import {
  Activity,
  Award,
  Compass,
  Dumbbell,
  Flame,
  Heart,
  Layers,
  Shield,
  Target,
  Zap,
} from 'lucide-react';
import type { GroupIconKey } from '../types/gym';

export const GROUP_ICON_OPTIONS: { key: GroupIconKey; label: string }[] = [
  { key: 'dumbbell', label: 'Mancuerna' },
  { key: 'flame', label: 'Fuerza' },
  { key: 'zap', label: 'Potencia' },
  { key: 'shield', label: 'Core / Estabilidad' },
  { key: 'target', label: 'Enfoque' },
  { key: 'heart', label: 'Cardio' },
  { key: 'activity', label: 'Rendimiento' },
  { key: 'award', label: 'Marca' },
  { key: 'layers', label: 'Volumen' },
  { key: 'compass', label: 'Movilidad' },
];

export const GroupIcon: React.FC<{ icon: GroupIconKey; className?: string }> = ({
  icon,
  className = 'w-5 h-5',
}) => {
  switch (icon) {
    case 'flame':
      return <Flame className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'target':
      return <Target className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'activity':
      return <Activity className={className} aria-hidden="true" />;
    case 'award':
      return <Award className={className} aria-hidden="true" />;
    case 'layers':
      return <Layers className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'dumbbell':
    default:
      return <Dumbbell className={className} aria-hidden="true" />;
  }
};
