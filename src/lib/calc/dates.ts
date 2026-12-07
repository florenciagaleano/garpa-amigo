export const TIME_ZONE = 'America/Argentina/Buenos_Aires';

/** Fecha de hoy en Buenos Aires como 'AAAA-MM-DD' (formato de la base de datos). */
export function todayInBuenosAires(now: Date = new Date()): string {
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 'AAAA-MM-DD' → 'dd/mm/aaaa'. */
export function formatDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new Error(`Fecha inválida: ${isoDate}`);
  return `${m[3]}/${m[2]}/${m[1]}`;
}
