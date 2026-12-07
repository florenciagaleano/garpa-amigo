const BG: Record<string, string> = {
  coral: 'bg-p-coral',
  naranja: 'bg-p-naranja',
  mostaza: 'bg-p-mostaza',
  oliva: 'bg-p-oliva',
  verde_agua: 'bg-p-verde_agua',
  petroleo: 'bg-p-petroleo',
  azul: 'bg-p-azul',
  indigo: 'bg-p-indigo',
  violeta: 'bg-p-violeta',
  fucsia: 'bg-p-fucsia',
  rosa: 'bg-p-rosa',
  pizarra: 'bg-p-pizarra',
};

/** Círculo de color con la inicial de la persona. */
export function PersonAvatar({ name, color, size = 40 }: { name: string; color: string | null; size?: number }) {
  return (
    <span
      aria-hidden
      className={`${BG[color ?? ''] ?? 'bg-p-pizarra'} inline-flex shrink-0 items-center justify-center rounded-full font-medium text-white`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
