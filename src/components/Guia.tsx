import Link from 'next/link';
import type { ReactNode } from 'react';

/** Página de ayuda que también se encuentra en Google. */
export function Guia({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <article className="pt-8 pb-4 leading-relaxed text-stone-700 [&_b]:text-tinta [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-marca-oscuro [&_li]:mt-2 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <Link href="/?inicio" className="text-sm text-marca">← Garpa Amigo</Link>
      <h1 className="mt-3 text-3xl font-bold leading-tight text-marca-oscuro">{titulo}</h1>
      {children}
    </article>
  );
}

export function CrearGrupo() {
  return (
    <Link href="/grupos/nuevo" className="mt-6 block w-full rounded-xl bg-marca py-4 text-center text-lg font-semibold text-white shadow-sm active:scale-[0.98]">
      Crear grupo gratis
    </Link>
  );
}

export function Tabla({ titulo, columnas, filas }: { titulo: string; columnas: string[]; filas: string[][] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl bg-white p-4 shadow-sm">
      <table className="w-full text-sm">
        <caption className="pb-2 text-left font-semibold text-marca-oscuro">{titulo}</caption>
        <thead>
          <tr>{columnas.map((c, i) => <th key={c} scope="col" className={`py-1 font-medium text-stone-500 ${i ? 'text-right' : 'text-left'}`}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f[0]} className="border-t border-stone-100">
              {f.map((v, i) => <td key={i} className={`py-2 tabular-nums ${i ? 'text-right' : 'font-medium text-tinta'}`}>{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
