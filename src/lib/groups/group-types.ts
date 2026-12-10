import type { GroupType } from './api';

/** Tipos de grupo con su emoji sugerido (para crear y para ajustes). */
export const GROUP_TYPES: { value: GroupType; label: string; emoji: string }[] = [
  { value: 'viaje', label: 'Viaje', emoji: '✈️' },
  { value: 'salida', label: 'Salida', emoji: '🍻' },
  { value: 'casa', label: 'Casa', emoji: '🏠' },
  { value: 'proyecto', label: 'Proyecto', emoji: '🧩' },
  { value: 'otro', label: 'Otro', emoji: '💸' },
];
