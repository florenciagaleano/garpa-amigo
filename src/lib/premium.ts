/**
 * Funciones que a futuro van a ser premium (decisión de Flor): descargar el PDF y
 * los links para compartir. Hoy todo es gratis: cuando exista el premium, el
 * candado se pone acá, en un solo lugar, sin tocar las pantallas.
 */
export type PremiumFeature = 'pdf' | 'excel' | 'share_links';

export function canUse(_feature: PremiumFeature, _group?: { is_premium?: boolean }): boolean {
  return true;
}
