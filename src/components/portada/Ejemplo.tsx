'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { PersonAvatar } from '@/components/PersonAvatar';
import type { VistaEjemplo } from '@/lib/landing/example';

type Persona = VistaEjemplo['personas'][number];

/** "Así queda": el mismo grupo que verías en la app, con tres casos para tocar. */
export function Ejemplo({ ejemplos }: { ejemplos: VistaEjemplo[] }) {
  const [activo, setActivo] = useState(0);
  const [tocado, setTocado] = useState(false); // al cargar aparece quieto; la animación es solo para el cambio
  const botones = useRef<(HTMLButtonElement | null)[]>([]);

  function elegir(i: number) {
    setTocado(true);
    setActivo(i);
  }

  function teclas(e: KeyboardEvent) {
    const n = ejemplos.length;
    const destino = { ArrowRight: (activo + 1) % n, ArrowLeft: (activo + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    elegir(destino);
    botones.current[destino]?.focus();
  }

  return (
    <div data-tarjeta className="relative overflow-hidden rounded-3xl bg-white shadow-xl shadow-marca-oscuro/15">
      <div className="flex items-center justify-between gap-2 border-b border-stone-200 py-2 pl-4 pr-2 sm:pl-5">
        <h2 id="ejemplo" className="font-titulo text-lg font-semibold text-marca-oscuro">Así queda</h2>
        <div role="tablist" aria-labelledby="ejemplo" onKeyDown={teclas} className="flex">
          {ejemplos.map((e, i) => (
            <button key={e.id} ref={(b) => { botones.current[i] = b; }} type="button" role="tab" id={`tab-${e.id}`}
              aria-selected={i === activo} aria-controls={`panel-${e.id}`} tabIndex={i === activo ? 0 : -1} onClick={() => elegir(i)}
              className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition-colors sm:px-4 ${i === activo ? 'bg-marca-oscuro text-white' : 'text-stone-600 hover:bg-stone-100'}`}>
              {e.pestana}
            </button>
          ))}
        </div>
      </div>

      {/* Los tres ocupan el mismo lugar: al cambiar, la página no se mueve. */}
      <div className="grid">
        {ejemplos.map((e, i) => (
          <div key={e.id} role="tabpanel" id={`panel-${e.id}`} aria-labelledby={`tab-${e.id}`}
            className={`col-start-1 row-start-1 flex min-w-0 flex-col ${i !== activo ? 'invisible' : tocado ? 'ejemplo-entra' : ''}`}>
            <div className="flex items-center gap-3 px-4 pt-3 sm:px-5">
              <span aria-hidden className="w-7 shrink-0 text-center text-2xl">{e.emoji}</span>
              <p className="flex-1 font-semibold">{e.nombre}</p>
              <span className="flex -space-x-1.5">
                {e.personas.map((p) => <span key={p.id} className="flex rounded-full ring-2 ring-white"><PersonAvatar name={p.name} color={p.color} size={26} /></span>)}
              </span>
            </div>
            <ul className="flex-1 divide-y divide-stone-100 px-4 py-1 sm:px-5">
              {e.gastos.map((g) => (
                <li key={g.id} className="flex items-center gap-3 py-2">
                  <span aria-hidden className="w-7 shrink-0 text-center text-lg">{g.emoji}</span>
                  <span className="min-w-0 flex-1 text-sm leading-snug">
                    <span className="block font-medium">{g.descripcion}</span>
                    <span className="text-stone-600">Pagó {g.pago} · {g.entre}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{g.monto}</span>
                </li>
              ))}
            </ul>
            <div className="bg-marca-claro/25 px-4 py-3 sm:px-5">
              <p className="font-titulo font-semibold text-marca-oscuro">Quién le paga a quién</p>
              <div className={`mt-1.5 grid gap-x-8 gap-y-2 ${e.pagos.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {e.pagos.map((lista, j) => (
                  <ul key={j} className="space-y-1.5">
                    {lista.map((t) => (
                      <li key={`${t.de.id}-${t.a.id}`} className="flex items-center gap-1.5 text-sm">
                        <Nombre p={t.de} />
                        <span className="text-stone-600"><span aria-hidden>→</span><span className="sr-only">le paga a</span></span>
                        <Nombre p={t.a} />
                        <span className="ml-auto font-semibold tabular-nums">{t.monto}</span>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Nombre({ p }: { p: Persona }) {
  return <span className="flex items-center gap-1"><PersonAvatar name={p.name} color={p.color} size={20} />{p.name}</span>;
}
