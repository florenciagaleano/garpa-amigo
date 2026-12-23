import { describe, expect, it } from 'vitest';
import { buildCsv, buildReport, csvText, excelNumber, fileSlug, type ReportInput } from '../report';

const people = [
  { id: 'f', name: 'Flor', color: 'coral', alias: 'flor.mp' },
  { id: 'b', name: 'Barbi', color: 'azul', alias: null },
  { id: 'j', name: 'Juan', color: 'oliva' },
];

const input: ReportInput = {
  group: { name: 'Bariloche 2027', start_date: '2027-01-10', end_date: '2027-01-17', status: 'activo' },
  people,
  expenses: [
    { spent_on: '2027-01-11', description: 'Nafta', category: 'transporte', currency: 'ARS', amount_cents: 600000,
      payers: [{ participant_id: 'j', amount_cents: 600000 }],
      splits: [{ participant_id: 'f', owed_cents: 300000 }, { participant_id: 'j', owed_cents: 300000 }] },
    { spent_on: '2027-01-10', description: 'Cabaña; "la del lago"', category: 'alojamiento', currency: 'USD', amount_cents: 30000,
      payers: [{ participant_id: 'f', amount_cents: 20000 }, { participant_id: 'b', amount_cents: 10000 }],
      splits: ['f', 'b', 'j'].map((id) => ({ participant_id: id, owed_cents: 10000 })) },
  ],
  balances: [
    { participant_id: 'j', currency: 'ARS', paid: '600000', owed: '300000', sent: '0', received: '0' },
    { participant_id: 'f', currency: 'ARS', paid: '0', owed: '300000', sent: '0', received: '0' },
    { participant_id: 'f', currency: 'USD', paid: '20000', owed: '10000', sent: '0', received: '0' },
    { participant_id: 'b', currency: 'USD', paid: '10000', owed: '10000', sent: '0', received: '0' },
    { participant_id: 'j', currency: 'USD', paid: '0', owed: '10000', sent: '0', received: '0' },
  ],
  totals: [
    { currency: 'ARS', category: 'transporte', total: '600000' },
    { currency: 'USD', category: 'alojamiento', total: '30000' },
  ],
};

describe('informe del grupo', () => {
  it('ordena los gastos por fecha, arma fechas y textos de quién pagó', () => {
    const r = buildReport(input);
    expect(r.dates).toBe('10/01/2027 al 17/01/2027');
    expect(r.expenses.map((e) => e.description)).toEqual(['Cabaña; "la del lago"', 'Nafta']);
    expect(r.expenses[0]!.payerText).toBe('Flor US$ 200, Barbi US$ 100');
    expect(r.expenses[1]!.payerText).toBe('Juan');
  });

  it('calcula transferencias por moneda si el grupo sigue abierto, con el alias de quien cobra', () => {
    const r = buildReport(input);
    const ars = r.currencies.find((c) => c.currency === 'ARS')!;
    expect(ars.transfers).toEqual([expect.objectContaining({ fromName: 'Flor', toName: 'Juan', amount_cents: 300000, toAlias: null })]);
    const usd = r.currencies.find((c) => c.currency === 'USD')!;
    expect(usd.transfers).toEqual([expect.objectContaining({ fromName: 'Juan', toName: 'Flor', amount_cents: 10000, toAlias: 'flor.mp' })]);
    expect(usd.categories).toEqual([{ name: 'Alojamiento', cents: 30000 }]);
  });

  it('si está finalizado usa las transferencias guardadas y cuenta las pagadas', () => {
    const r = buildReport({
      ...input,
      group: { ...input.group, status: 'finalizado' },
      finalTransfers: [
        { from: 'f', to: 'j', currency: 'ARS', amount_cents: 300000, status: 'pagada' },
        { from: 'j', to: 'f', currency: 'USD', amount_cents: 10000, status: 'pendiente' },
      ],
    });
    expect(r.paidCount).toBe(1);
    expect(r.transferCount).toBe(2);
  });
});

describe('CSV para Excel', () => {
  it('montos con coma decimal y sin separador de miles', () => {
    expect(excelNumber(123456)).toBe('1234,56');
    expect(excelNumber(5)).toBe('0,05');
    expect(excelNumber(-30000)).toBe('-300,00');
  });

  it('escapa punto y coma, comillas y evita fórmulas', () => {
    expect(csvText('Cabaña; "la del lago"')).toBe('"Cabaña; ""la del lago"""');
    expect(csvText('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvText('+54 9 11')).toBe("'+54 9 11");
    expect(csvText('Súper')).toBe('Súper');
  });

  it('tiene BOM, una columna por persona y las secciones de saldos y transferencias', () => {
    const csv = buildCsv(buildReport(input));
    expect(csv.startsWith('﻿Bariloche 2027\r\n')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines).toContain('Fecha;Descripción;Categoría;Moneda;Monto;Pagó;Le toca a Flor;Le toca a Barbi;Le toca a Juan');
    expect(lines).toContain('11/01/2027;Nafta;Transporte;ARS;6000,00;Juan;3000,00;;3000,00');
    expect(lines).toContain('Saldos en dólares');
    expect(lines).toContain('Juan;Flor;100,00;flor.mp;');
  });

  it('nombre de archivo sin tildes ni símbolos', () => {
    expect(fileSlug('Bariloche 2027 🏔️')).toBe('garpa-amigo-bariloche-2027');
    expect(fileSlug('Ñandú & Cía.')).toBe('garpa-amigo-nandu-cia');
    expect(fileSlug('🍻')).toBe('garpa-amigo-grupo');
  });
});

describe('informe con cuotas', () => {
  // La nafta (Juan puso $6.000, Flor debe $3.000) pasa a ser en 3 cuotas desde el 10/01.
  const conCuotas: ReportInput = {
    ...input,
    expenses: input.expenses.map((x, i) => (i === 0 ? { ...x, installments: 3, first_installment_on: '2027-01-10' } : x)),
  };

  it('texto de cuotas por gasto y "falta vencer" por persona (signo del saldo)', () => {
    const r = buildReport({ ...conCuotas, today: '2027-01-15' });
    expect(r.expenses.find((e) => e.description === 'Nafta')!.installmentsText).toBe('3 cuotas desde 10/01/2027');
    const ars = r.currencies.find((c) => c.currency === 'ARS')!;
    expect(ars.hasLater).toBe(true);
    expect(ars.people.find((p) => p.id === 'f')!.later).toBe(-200_000);
    expect(ars.people.find((p) => p.id === 'j')!.later).toBe(200_000);
    expect(r.currencies.find((c) => c.currency === 'USD')!.hasLater).toBe(false);
  });

  it('Excel: columna Cuotas y "Hoy" + "Falta vencer" que suman el saldo', () => {
    const csv = buildCsv(buildReport({ ...conCuotas, today: '2027-01-15' }));
    expect(csv).toContain('Fecha;Descripción;Categoría;Moneda;Monto;Cuotas;Pagó');
    expect(csv).toContain(';6000,00;3 cuotas desde 10/01/2027;Juan;');
    expect(csv).toContain('Persona;Puso;Le tocaba;Saldo (positivo = le deben);Hoy;Falta vencer');
    expect(csv).toContain('Flor;0,00;3000,00;-3000,00;-1000,00;-2000,00');
  });

  it('con el grupo cerrado no hay "falta vencer" (cada uno paga su parte completa)', () => {
    const r = buildReport({ ...conCuotas, group: { ...conCuotas.group, status: 'finalizado' }, finalTransfers: [], today: '2027-01-15' });
    expect(r.currencies.every((c) => !c.hasLater)).toBe(true);
  });

  it('sin cuotas, el Excel queda exactamente igual que antes', () => {
    expect(buildCsv(buildReport({ ...input, today: '2027-01-15' }))).not.toContain('Cuotas');
  });
});
