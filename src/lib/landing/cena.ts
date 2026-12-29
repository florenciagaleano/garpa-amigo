import { allocate } from '@/lib/calc';

/** Cena de ejemplo de la guía "dividir la cuenta": la propina se reparte según lo que consumió cada uno. */
export const CENA = [
  { nombre: 'Ana', consumo: 1_500_000 },
  { nombre: 'Bruno', consumo: 2_500_000 },
  { nombre: 'Caro', consumo: 2_000_000 },
] as const;
export const PROPINA = 600_000;

export function repartoCena() {
  const propina = allocate(PROPINA, CENA.map((p) => p.consumo));
  return CENA.map((p, i) => ({ ...p, propina: propina[i]!, total: p.consumo + propina[i]! }));
}
