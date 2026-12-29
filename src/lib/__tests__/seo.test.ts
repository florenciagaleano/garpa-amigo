import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { repartoCena } from '@/lib/landing/cena';
import { DESCRIPCION_INICIO, RUTAS_PUBLICAS, TITULO_INICIO } from '../seo';

describe('Google', () => {
  it('el mapa del sitio tiene solo páginas públicas que existen, nunca grupos', () => {
    const rutas = sitemap().map((p) => new URL(p.url).pathname);
    expect(rutas).toEqual([...RUTAS_PUBLICAS]);
    for (const r of rutas) {
      expect(existsSync(`src/app${r === '/' ? '' : r}/page.tsx`)).toBe(true);
      expect(r).not.toMatch(/^\/(g|u|r|grupos|admin|ajustes)(\/|$)/);
    }
    expect(robots().sitemap).toMatch(/^https:\/\/.+\/sitemap\.xml$/);
  });
  it('título y descripción entran en el resultado de Google', () => {
    expect(TITULO_INICIO.length).toBeLessThanOrEqual(60);
    expect(DESCRIPCION_INICIO.length).toBeLessThanOrEqual(160);
  });
  it('la cena de ejemplo está bien repartida (cuenta hecha a mano)', () => {
    expect(repartoCena().map((p) => [p.propina, p.total])).toEqual([[150_000, 1_650_000], [250_000, 2_750_000], [200_000, 2_200_000]]);
  });
});
