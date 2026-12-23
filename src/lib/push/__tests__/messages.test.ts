import { describe, expect, it } from 'vitest';
import { buildMessage } from '../messages';

const g = { group_id: 'g1', group_name: 'Bariloche', emoji: '🏔️' };

describe('texto de los avisos', () => {
  it('gasto nuevo', () => {
    const m = buildMessage({ ...g, kind: 'gasto_nuevo', actor_name: 'Ana', description: 'Cena', amount_cents: 4500000, currency: 'ARS' });
    expect(m.title).toBe('🏔️ Bariloche');
    expect(m.body).toBe('Ana cargó "Cena": $ 45.000');
    const c = buildMessage({ ...g, kind: 'gasto_nuevo', actor_name: 'Ana', description: 'Pasajes', amount_cents: 12000000, currency: 'ARS', installments: 6 });
    expect(c.body).toBe('Ana cargó "Pasajes": $ 120.000 en 6 cuotas');
    expect(m.url).toBe('/g/g1');
  });

  it('grupo finalizado: cuánto tenés que pagar y a quién, en cada moneda', () => {
    const m = buildMessage({ ...g, kind: 'grupo_finalizado', gets: [], pays: [
      { name: 'Ana', amount_cents: 1250050, currency: 'ARS' },
      { name: 'Juan', amount_cents: 2000, currency: 'USD' },
    ] });
    expect(m.body).toBe('Se finalizó el grupo: tenés que pagarle $ 12.500,50 a Ana y US$ 20 a Juan.');
  });

  it('grupo finalizado: te deben o estás al día', () => {
    const gets = buildMessage({ ...g, kind: 'grupo_finalizado', pays: [], gets: [{ name: 'Barbi', amount_cents: 300000, currency: 'ARS' }] });
    expect(gets.body).toBe('Se finalizó el grupo: te tienen que pagar Barbi $ 3.000.');
    const none = buildMessage({ ...g, kind: 'grupo_finalizado', pays: [], gets: [] });
    expect(none.body).toContain('Estás al día');
  });

  it('recordatorio', () => {
    const m = buildMessage({ ...g, kind: 'recordatorio_deuda', to_name: 'Flor', amount_cents: 300000, currency: 'ARS' });
    expect(m.body).toBe('Te quedó pendiente pagarle $ 3.000 a Flor. Cuando lo hagas, marcalo como pagado.');
  });
});
