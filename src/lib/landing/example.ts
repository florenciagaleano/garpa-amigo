import { computeBalances, formatMoney, settleAll, type Currency, type Expense, type Transfer } from '@/lib/calc';

/**
 * Grupos de ejemplo de la landing. Las cuentas las hace el mismo motor que usa la
 * app, así lo que se muestra es exactamente lo que daría con estos gastos.
 */
export interface EjemploPersona { id: string; name: string; color: string }
type Gasto = Expense & { description: string; emoji: string };
export interface Ejemplo { id: string; pestana: string; emoji: string; nombre: string; personas: EjemploPersona[]; gastos: Gasto[] }

/** Un gasto que pagó una persona y se divide en partes iguales. `sin`: quiénes no participan. */
function gasto(personas: EjemploPersona[], g: { emoji: string; que: string; pago: string; monto: number; moneda?: Currency; sin?: string[] }): Gasto {
  return {
    id: g.que, description: g.que, emoji: g.emoji, currency: g.moneda ?? 'ARS', amountCents: g.monto,
    payers: [{ participantId: g.pago, amountCents: g.monto }], splitType: 'iguales', category: null,
    splits: personas.filter((p) => !g.sin?.includes(p.id)).map((p) => ({ participantId: p.id })),
  };
}

const VIAJE: EjemploPersona[] = [
  { id: 'ana', name: 'Ana', color: 'coral' },
  { id: 'bruno', name: 'Bruno', color: 'petroleo' },
  { id: 'caro', name: 'Caro', color: 'violeta' },
  { id: 'dani', name: 'Dani', color: 'oliva' },
];
const ASADO: EjemploPersona[] = [
  { id: 'nico', name: 'Nico', color: 'azul' },
  { id: 'sole', name: 'Sole', color: 'rosa' },
  { id: 'juan', name: 'Juan', color: 'verde_agua' },
  { id: 'vale', name: 'Vale', color: 'mostaza' },
  { id: 'tomi', name: 'Tomi', color: 'indigo' },
];
const CASA: EjemploPersona[] = [
  { id: 'mica', name: 'Mica', color: 'fucsia' },
  { id: 'fede', name: 'Fede', color: 'naranja' },
  { id: 'lu', name: 'Lu', color: 'petroleo' },
];

export const EJEMPLOS: Ejemplo[] = [
  {
    id: 'viaje', pestana: 'Viaje', emoji: '🏔️', nombre: 'Bariloche con amigos', personas: VIAJE,
    gastos: [
      gasto(VIAJE, { emoji: '🏠', que: 'Cabaña 3 noches', pago: 'ana', monto: 48_000_000 }),
      gasto(VIAJE, { emoji: '🛒', que: 'Súper', pago: 'bruno', monto: 9_600_000 }),
      gasto(VIAJE, { emoji: '⛽', que: 'Nafta', pago: 'caro', monto: 6_000_000 }),
      gasto(VIAJE, { emoji: '⛵', que: 'Excursión en barco', pago: 'dani', monto: 20_000, moneda: 'USD' }),
    ],
  },
  {
    id: 'asado', pestana: 'Asado', emoji: '🔥', nombre: 'Asado del domingo', personas: ASADO,
    gastos: [
      gasto(ASADO, { emoji: '🥩', que: 'Carne y carbón', pago: 'nico', monto: 10_000_000 }),
      gasto(ASADO, { emoji: '🍷', que: 'Vino y fernet', pago: 'sole', monto: 3_200_000, sin: ['tomi'] }),
      gasto(ASADO, { emoji: '🥗', que: 'Pan y ensaladas', pago: 'juan', monto: 1_500_000 }),
      gasto(ASADO, { emoji: '🍨', que: 'Helado', pago: 'vale', monto: 2_500_000 }),
    ],
  },
  {
    id: 'casa', pestana: 'Casa', emoji: '🛋️', nombre: 'El depto, diciembre', personas: CASA,
    gastos: [
      gasto(CASA, { emoji: '🔑', que: 'Alquiler', pago: 'mica', monto: 78_000_000 }),
      gasto(CASA, { emoji: '🏢', que: 'Expensas', pago: 'fede', monto: 12_000_000 }),
      gasto(CASA, { emoji: '📶', que: 'Internet', pago: 'lu', monto: 3_600_000 }),
      gasto(CASA, { emoji: '🛒', que: 'Súper', pago: 'fede', monto: 8_400_000 }),
    ],
  },
];

export function transferencias(e: Ejemplo): Transfer[] {
  return settleAll(computeBalances(e.personas.map((p) => p.id), e.gastos));
}

/** Todo listo para mostrar: se arma en el servidor, el navegador no baja el motor de cálculo. */
export function vista(e: Ejemplo) {
  const persona = (id: string) => e.personas.find((p) => p.id === id)!;
  const pagos = transferencias(e).map((t) => ({ de: persona(t.fromId), a: persona(t.toId), moneda: t.currency, monto: formatMoney(t.amountCents, t.currency) }));
  const pesos = pagos.filter((p) => p.moneda === 'ARS');
  const dolares = pagos.filter((p) => p.moneda === 'USD');
  const mitad = Math.ceil(pesos.length / 2);
  return {
    id: e.id, pestana: e.pestana, emoji: e.emoji, nombre: e.nombre, personas: e.personas,
    gastos: e.gastos.map((g) => {
      const afuera = e.personas.filter((p) => !g.splits.some((s) => s.participantId === p.id));
      return {
        id: g.id, emoji: g.emoji, descripcion: g.description, pago: persona(g.payers[0]!.participantId).name,
        entre: afuera.length ? `todos menos ${afuera.map((p) => p.name).join(' y ')}` : 'entre todos',
        monto: formatMoney(g.amountCents, g.currency),
      };
    }),
    /** Una columna por moneda; si hay una sola moneda, se parte en dos. */
    pagos: dolares.length ? [pesos, dolares] : [pesos.slice(0, mitad), pesos.slice(mitad)].filter((l) => l.length > 0),
  };
}
export type VistaEjemplo = ReturnType<typeof vista>;
