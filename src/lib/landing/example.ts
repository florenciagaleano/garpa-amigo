import { computeBalances, settleAll, type Expense, type Transfer } from '@/lib/calc';

/**
 * Viaje de ejemplo de la landing. Las cuentas las hace el mismo motor que usa la
 * app, así lo que se muestra es exactamente lo que daría con estos gastos.
 */
export const EXAMPLE_PEOPLE = [
  { id: 'ana', name: 'Ana', color: 'coral' },
  { id: 'bruno', name: 'Bruno', color: 'petroleo' },
  { id: 'caro', name: 'Caro', color: 'violeta' },
  { id: 'dani', name: 'Dani', color: 'oliva' },
] as const;

const everyone = EXAMPLE_PEOPLE.map((p) => ({ participantId: p.id }));

export const EXAMPLE_EXPENSES: (Expense & { description: string; emoji: string; payerName: string })[] = [
  {
    id: 'e1', description: 'Cabaña 3 noches', emoji: '🏠', payerName: 'Ana', currency: 'ARS', amountCents: 48_000_000,
    payers: [{ participantId: 'ana', amountCents: 48_000_000 }], splitType: 'iguales', splits: everyone, category: 'alojamiento',
  },
  {
    id: 'e2', description: 'Súper', emoji: '🛒', payerName: 'Bruno', currency: 'ARS', amountCents: 9_600_000,
    payers: [{ participantId: 'bruno', amountCents: 9_600_000 }], splitType: 'iguales', splits: everyone, category: 'super',
  },
  {
    id: 'e3', description: 'Nafta', emoji: '⛽', payerName: 'Caro', currency: 'ARS', amountCents: 6_000_000,
    payers: [{ participantId: 'caro', amountCents: 6_000_000 }], splitType: 'iguales', splits: everyone, category: 'transporte',
  },
  {
    id: 'e4', description: 'Excursión en barco', emoji: '⛵', payerName: 'Dani', currency: 'USD', amountCents: 20_000,
    payers: [{ participantId: 'dani', amountCents: 20_000 }], splitType: 'iguales', splits: everyone, category: 'entradas',
  },
];

export function exampleTransfers(): Transfer[] {
  const summaries = computeBalances(EXAMPLE_PEOPLE.map((p) => p.id), EXAMPLE_EXPENSES);
  return settleAll(summaries);
}

export function examplePerson(id: string) {
  return EXAMPLE_PEOPLE.find((p) => p.id === id)!;
}
