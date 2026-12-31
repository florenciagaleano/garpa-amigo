/** La cinta plegada del logo, en grande, detrás del ejemplo. Se dibuja una sola vez al entrar. */
export function Cinta({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 800 700" fill="none" strokeWidth="150" strokeLinecap="round" strokeLinejoin="round" preserveAspectRatio="none" className={className}>
      <path pathLength="1" className="cinta cinta-3 stroke-marca-claro" d="M430 610 L1500 -27" />
      <path pathLength="1" className="cinta cinta-2 stroke-marca-oscuro" d="M110 330 L430 610" />
      <path pathLength="1" className="cinta cinta-1 stroke-sol" d="M900 -143 L160 235 Q70 285 110 330" />
    </svg>
  );
}
