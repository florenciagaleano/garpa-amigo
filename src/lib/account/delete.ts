import { z } from 'zod';

/** Lo que manda la app para borrar los datos: una confirmación explícita. */
export const deleteBody = z.object({ confirm: z.literal('BORRAR') });

export type DeleteResult = { grupos_borrados: number; grupos_pasados: number; cuenta_borrada: boolean };

/**
 * Solo aceptamos pedidos que vienen de la propia app: si el navegador manda
 * Origin, tiene que ser el mismo sitio (además las cookies de sesión son SameSite=Lax).
 */
export function sameOrigin(req: Request): boolean {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}
