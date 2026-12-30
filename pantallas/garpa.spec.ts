import { expect, test, type Page } from '@playwright/test';
import { GRUPO, simularSupabase } from './datos';
import { MEDIDAS } from './medidas';
import { ponerMedida, problemasPortada, revisarEnTodas } from './revisar';

async function abrirGrupo(page: Page, boton?: string) {
  await page.goto(`/g/${GRUPO}`);
  await expect(page.getByText('Cabaña con vista')).toBeVisible();
  if (boton) await page.getByRole('button', { name: boton, exact: true }).click();
}

const PANTALLAS: { nombre: string; abrir: (p: Page) => Promise<unknown> }[] = [
  { nombre: 'portada', abrir: (p) => p.goto('/?inicio') },
  { nombre: 'guia-viaje', abrir: (p) => p.goto('/dividir-gastos-de-viaje') },
  { nombre: 'guia-cuenta', abrir: (p) => p.goto('/dividir-la-cuenta') },
  { nombre: 'privacidad', abrir: (p) => p.goto('/privacidad') },
  { nombre: 'terminos', abrir: (p) => p.goto('/terminos') },
  { nombre: 'borrar-datos', abrir: (p) => p.goto('/borrar-datos') },
  { nombre: 'ajustes', abrir: (p) => p.goto('/ajustes') },
  { nombre: 'grupo-nuevo', abrir: (p) => p.goto('/grupos/nuevo') },
  { nombre: 'mis-grupos', abrir: async (p) => { await p.goto('/grupos'); await expect(p.getByText('Villa La Angostura')).toBeVisible(); } },
  { nombre: 'invitacion', abrir: async (p) => { await p.goto(`/u/${'a'.repeat(64)}`); await expect(p.getByText('Villa La Angostura')).toBeVisible(); } },
  { nombre: 'resumen', abrir: async (p) => { await p.goto(`/r/${'c'.repeat(64)}`); await expect(p.getByText('Cada uno').first()).toBeVisible(); } },
  { nombre: 'grupo-gastos', abrir: (p) => abrirGrupo(p) },
  { nombre: 'grupo-saldos', abrir: (p) => abrirGrupo(p, 'saldos') },
  { nombre: 'grupo-personas', abrir: (p) => abrirGrupo(p, 'personas') },
  { nombre: 'grupo-gasto-nuevo', abrir: (p) => abrirGrupo(p, 'Cargar gasto') },
  { nombre: 'grupo-compartir', abrir: (p) => abrirGrupo(p, 'Compartir') },
  { nombre: 'grupo-ajustes', abrir: (p) => abrirGrupo(p, 'Ajustes del grupo') },
];

for (const pantalla of PANTALLAS) {
  test(pantalla.nombre, async ({ page }, info) => {
    await simularSupabase(page);
    await ponerMedida(page, MEDIDAS[1]!);
    await pantalla.abrir(page);
    await revisarEnTodas(page, info, pantalla.nombre);
  });
}

test('la portada en compu no es la del celu', async ({ page }) => {
  // PENDIENTE: hoy usa 416 px de 1440. Cuando se mergee el rediseño (feat/portada-nueva) esto va a avisar
  // "Expected to fail, but passed": ahí borrá la línea de abajo y el control queda puesto para siempre.
  test.fail();
  await page.goto('/?inicio');
  const lista: string[] = [];
  for (const m of MEDIDAS.filter((x) => x.tipo === 'compu')) {
    await ponerMedida(page, m);
    lista.push(...(await problemasPortada(page)).map((p) => `[${m.nombre}] ${p}`));
  }
  expect(lista).toEqual([]);
});
