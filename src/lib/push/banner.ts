import type { PushState } from './client';

/** Se guarda en el celular: si cerró el cartel una vez, no se insiste en ningún grupo. */
export const BANNER_KEY = 'garpa:cartel-avisos-cerrado';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Qué cartel mostrar en el grupo. Solo cuando la persona puede hacer algo:
 * activarlos con un toque, o (en iPhone) ver cómo instalar la app.
 */
export function bannerFor(state: PushState | null, dismissed: boolean): 'activar' | 'instalar' | null {
  if (dismissed) return null;
  if (state === 'apagado') return 'activar';
  if (state === 'ios-instalar') return 'instalar';
  return null;
}

export function bannerDismissed(store: () => Store = () => window.localStorage): boolean {
  try {
    return store().getItem(BANNER_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissBanner(store: () => Store = () => window.localStorage) {
  try {
    store().setItem(BANNER_KEY, '1');
  } catch {
    // Sin almacenamiento: el cartel vuelve la próxima vez.
  }
}
