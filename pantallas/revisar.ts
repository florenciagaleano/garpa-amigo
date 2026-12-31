import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';
import { MEDIDAS, type Medida } from './medidas';

/** Alto o ancho mínimo de algo que se toca con el dedo. Los links dentro de un texto no cuentan. */
const MINIMO_TACTIL = 32;
const LETRA_MINIMA = 12;

/** Pone el tamaño de pantalla y simula la franja que ocupan los botones de Android. */
export async function ponerMedida(page: Page, m: Medida) {
  await page.setViewportSize({ width: m.width, height: m.height });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: m.barra } });
  // Dos cuadros: que React y el CSS terminen de acomodarse al tamaño nuevo.
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

/** Problemas de diseño que se pueden medir. Devuelve una lista en castellano; vacía = todo bien. */
export async function problemas(page: Page, m: Medida): Promise<string[]> {
  return page.evaluate(
    ({ barra: alto, tactil, minimo, letra }) => {
      // Solo las webs con viewport-fit=cover dibujan detrás de los botones de Android; en las demás, el navegador deja el lugar.
      const barra = /viewport-fit=cover/.test(document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? '') ? alto : 0;
      const lista = new Set<string>();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const nombre = (e: Element) =>
        `<${e.tagName.toLowerCase()}> "${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
      const oculto = (e: Element) => !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !!e.closest('[aria-hidden="true"]');
      const conScrollPropio = (e: Element) => {
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
        }
        return false;
      };

      const sobra = document.documentElement.scrollWidth - vw;
      if (sobra > 1) lista.add(`La pantalla se desliza de costado (${sobra} px de más)`);

      for (const e of document.body.querySelectorAll('*')) {
        const texto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
        if ((!texto && !e.matches('img, button, input, select, textarea')) || oculto(e)) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if ((r.right > vw + 1 || r.left < -1) && !conScrollPropio(e)) lista.add(`Se sale de la pantalla: ${nombre(e)}`);
        if (texto && parseFloat(getComputedStyle(e).fontSize) < letra) lista.add(`Letra de menos de ${letra} px: ${nombre(e)}`);
        if (e.matches('button') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible') lista.add(`El texto no entra en el botón: ${nombre(e)}`);
      }

      for (const h of document.querySelectorAll('h1')) {
        if (!oculto(h) && h.scrollWidth > h.clientWidth + 1) lista.add(`Título cortado: ${nombre(h)}`);
      }
      const modal = [...document.querySelectorAll('[aria-modal="true"]')].find((d) => !oculto(d));
      for (const e of (modal ?? document).querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary')) {
        if (oculto(e) || e.matches(':disabled')) continue;
        if (e.getBoundingClientRect().height < 2) continue;
        e.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = e.getBoundingClientRect();
        const enTexto = e.tagName === 'A' && getComputedStyle(e).display === 'inline';
        const enEtiqueta = !!e.closest('label');
        if (tactil && !enTexto && !enEtiqueta && (r.height < minimo - 0.5 || r.width < minimo - 0.5)) {
          lista.add(`Muy chico para el dedo (${Math.round(r.width)}×${Math.round(r.height)}): ${nombre(e)}`);
        }
        if (barra && r.bottom > vh - barra + 1) lista.add(`Queda detrás de los botones de Android: ${nombre(e)}`);
        const c = e.getClientRects()[0] ?? r;
        const x = Math.min(Math.max(c.left + c.width / 2, 0), vw - 1);
        const arriba = document.elementFromPoint(x, c.top + c.height / 2);
        if (!arriba || !(e.contains(arriba) || arriba.contains(e))) lista.add(`Tapado${arriba ? ` por ${nombre(arriba)}` : ''}: ${nombre(e)}`);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      return [...lista];
    },
    { barra: m.barra, tactil: m.tipo !== 'compu', minimo: MINIMO_TACTIL, letra: LETRA_MINIMA },
  );
}

/**
 * Portadas en compu: que no sean la versión del celu centrada. Lo que se ve al entrar tiene que ocupar
 * al menos la mitad del ancho (o 900 px en monitores grandes), con el título y un botón o link principal a la vista.
 */
export async function problemasPortada(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const lista: string[] = [];
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const aLaVista = [...document.body.querySelectorAll('h1, h2, p, img, a, button, li')]
      .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[aria-hidden="true"]'))
      .map((e) => {
        const g = document.createRange();
        g.selectNodeContents(e);
        const fondo = getComputedStyle(e).backgroundColor;
        return e.tagName === 'IMG' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(fondo) ? e.getBoundingClientRect() : g.getBoundingClientRect();
      })
      .filter((r) => r.width > 0 && r.height > 0 && r.top < vh && r.bottom > 0);
    const ancho = Math.max(...aLaVista.map((r) => r.right)) - Math.min(...aLaVista.map((r) => r.left));
    const minimo = Math.min(vw / 2, 900);
    if (ancho < minimo) lista.push(`Parece la versión del celu: usa ${Math.round(ancho)} de ${vw} px (mínimo ${Math.round(minimo)})`);
    const h1 = document.querySelector('h1')?.getBoundingClientRect();
    if (!h1 || h1.bottom > vh) lista.push('El título no se ve sin deslizar');
    const botones = [...document.querySelectorAll('main a, main button')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.height >= 44 && r.width >= 120 && r.bottom <= vh;
    });
    if (!botones.length) lista.push('El botón principal no se ve sin deslizar');
    return lista;
  });
}

/** Contraste, nombres de botones y demás accesibilidad básica (WCAG AA). */
export async function accesibilidad(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.flatMap((v) => v.nodes.map((n) => `${v.help}: ${n.html.replace(/\s+/g, ' ').slice(0, 110)}`));
}

/**
 * Recorre todos los tamaños con la pantalla ya abierta: saca la captura (`capturas/<medida>/<pantalla>.png`)
 * y junta los problemas de todos, para ver la lista completa de una sola vez.
 */
export async function revisarEnTodas(page: Page, info: TestInfo, pantalla: string, portada = false) {
  const lista: string[] = [];
  await page.evaluate(() => document.fonts.ready);
  for (const m of MEDIDAS) {
    await ponerMedida(page, m);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const path = `capturas/${m.nombre}/${pantalla}.png`;
    await page.screenshot({ path });
    await info.attach(`${pantalla} · ${m.nombre}`, { path, contentType: 'image/png' });
    const hay = await problemas(page, m);
    if (portada && m.tipo === 'compu') hay.push(...(await problemasPortada(page)));
    if (m.nombre === 'celu-360x780' || m.nombre === 'compu-1366x768') hay.push(...(await accesibilidad(page)));
    lista.push(...hay.map((p) => `[${m.nombre}] ${p}`));
  }
  expect(lista, `${pantalla}:\n- ${lista.join('\n- ')}\n`).toEqual([]);
}
