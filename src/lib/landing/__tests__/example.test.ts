import { describe, expect, it } from 'vitest';
import { EJEMPLOS, transferencias, vista } from '../example';

const ejemplo = (id: string) => EJEMPLOS.find((e) => e.id === id)!;
const pagos = (id: string) => transferencias(ejemplo(id)).map((t) => `${t.fromId}>${t.toId} ${t.currency} ${t.amountCents}`).sort();

describe('ejemplos de la portada (cuentas hechas a mano)', () => {
  it('Viaje es el primero: es el que viene en la página', () => {
    expect(EJEMPLOS.map((e) => e.id)).toEqual(['viaje', 'asado', 'casa']);
  });

  it('Viaje: pesos y dólares sin mezclar', () => {
    // Pesos: 636.000 → 159.000 cada uno. Dólares: Dani puso 200 → 50 cada uno.
    expect(pagos('viaje')).toEqual([
      'ana>dani USD 5000', 'bruno>ana ARS 6300000', 'bruno>dani USD 5000',
      'caro>ana ARS 9900000', 'caro>dani USD 5000', 'dani>ana ARS 15900000',
    ]);
  });

  it('Asado: Tomi no paga el vino', () => {
    // Tomi: 20.000 + 3.000 + 5.000 = 28.000. El resto suma 8.000 de vino: 36.000.
    // Nico puso 100.000 (+64.000) · Sole 32.000 (-4.000) · Juan 15.000 (-21.000) · Vale 25.000 (-11.000).
    expect(pagos('asado')).toEqual([
      'juan>nico ARS 2100000', 'sole>nico ARS 400000', 'tomi>nico ARS 2800000', 'vale>nico ARS 1100000',
    ]);
    expect(vista(ejemplo('asado')).gastos.map((g) => g.entre)).toEqual(['entre todos', 'todos menos Tomi', 'entre todos', 'entre todos']);
  });

  it('Casa: 1.020.000 entre tres, 340.000 cada uno', () => {
    expect(pagos('casa')).toEqual(['fede>mica ARS 13600000', 'lu>mica ARS 30400000']);
  });

  it('la vista muestra todas las transferencias y separa las monedas', () => {
    for (const e of EJEMPLOS) expect(vista(e).pagos.flat()).toHaveLength(transferencias(e).length);
    expect(vista(ejemplo('viaje')).pagos.map((l) => l.map((p) => p.moneda))).toEqual([['ARS', 'ARS', 'ARS'], ['USD', 'USD', 'USD']]);
  });
});
