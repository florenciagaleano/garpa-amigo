import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { InstallApp } from '@/components/InstallApp';
import { PersonAvatar } from '@/components/PersonAvatar';
import { computeBalances, formatMoney } from '@/lib/calc';
import { repartoCena } from '@/lib/landing/cena';
import { EJEMPLOS, transferencias } from '@/lib/landing/example';

const ANCHO = 'mx-auto w-full max-w-xl px-4 lg:max-w-[1200px] lg:px-6';
const AIRE = 'py-14 lg:py-24';

function Titulo({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="text-balance font-titulo text-[1.75rem] font-bold leading-tight tracking-tight text-marca-oscuro lg:text-[2.75rem]">{children}</h2>;
}

/* ---------- Cómo funciona ---------- */

const PASOS = [
  { n: 1, title: 'Armá el grupo', text: 'Ponele nombre y sumá a la gente. No hace falta registrarse ni que nadie se baje nada.', foto: 'compartir', alt: 'Pantalla para compartir el link del grupo' },
  { n: 2, title: 'Cargá los gastos', text: 'Monto, qué fue y quién pagó: en menos de 10 segundos. Entre todos o como quieran dividir.', foto: 'cargar', alt: 'Pantalla de nuevo gasto con el monto, qué fue y quién pagó' },
  { n: 3, title: 'Saldá las cuentas', text: 'La app te dice quién le paga a quién, con la menor cantidad de transferencias y el alias a mano.', foto: 'finalizar', alt: 'Resumen final con quién le paga a quién' },
];

export function ComoFunciona() {
  return (
    <section id="como" aria-labelledby="como-titulo" className={`relative bg-white ${AIRE}`}>
      <div className={ANCHO}>
        <Titulo id="como-titulo">Cómo funciona</Titulo>
        <ol className="mt-8 grid gap-12 lg:mt-12 lg:grid-cols-3 lg:gap-8">
          {PASOS.map((p) => (
            <li key={p.n} className="flex flex-col sm:flex-row sm:items-center sm:gap-6 lg:flex-col lg:items-stretch lg:gap-0">
              {/* Recorte de la app: sigue por debajo del borde, como si asomara. */}
              <div className="overflow-hidden rounded-3xl bg-marca-claro/35 px-6 pt-6 sm:w-1/2 sm:shrink-0 lg:w-auto lg:px-8 lg:pt-8">
                <Image src={`/portada/${p.foto}.webp`} alt={p.alt} width={780} height={820} sizes="(min-width: 1024px) 310px, 90vw"
                  className="h-auto w-full [border-radius:6.6%_6.6%_0_0/6.3%_6.3%_0_0] shadow-lg shadow-marca-oscuro/20" />
              </div>
              <div className="mt-5 flex gap-3">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sol font-titulo text-lg font-bold text-marca-oscuro">{p.n}</span>
                <div>
                  <h3 className="font-titulo text-xl font-semibold leading-9 text-marca-oscuro">{p.title}</h3>
                  <p className="mt-1 leading-relaxed text-stone-700">{p.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Franja ---------- */

/** Franja a todo el ancho. Cuando esté la foto, va de fondo; mientras tanto, la cinta del logo. */
export function Franja() {
  return (
    <section aria-label="Garpa se ocupa de las cuentas" className="relative overflow-hidden bg-sol">
      <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="xMaxYMid slice" fill="none" strokeWidth="120" strokeLinecap="round" className="absolute inset-x-0 bottom-0 h-60 w-full overflow-visible lg:h-full">
        <path className="stroke-marca-claro" d="M1010 330 L1400 98" />
        <path className="stroke-marca-oscuro" d="M790 138 L1010 330" />
        <path className="stroke-white" d="M1200 -105 L790 138" />
      </svg>
      <div className={`relative ${ANCHO} pb-72 pt-14 lg:py-32`}>
        <p className="font-titulo text-[2rem] font-bold leading-[1.1] tracking-tight text-marca-oscuro sm:text-5xl lg:max-w-[36rem] lg:text-[3.5rem]">
          <span className="block">Ustedes disfruten.</span> De las cuentas se ocupa Garpa.
        </p>
      </div>
    </section>
  );
}

/* ---------- Pensada para acá ---------- */

const CHICAS = [
  { icon: '📵', title: 'Anda sin señal', text: 'En la ruta o en la montaña cargás igual; se sube solo cuando vuelve internet.' },
  { icon: '🔔', title: 'Te avisa, si querés', text: 'Activá los avisos y enterate cuando alguien carga un gasto o se cierran las cuentas.' },
  { icon: '🧾', title: 'PDF y Excel', text: 'El resumen final prolijo para mandar al grupo y que no haya dudas.' },
  { icon: '🧮', title: 'Divisiones de verdad', text: 'Iguales, por montos, por porcentaje o por partes (la pareja cuenta doble).' },
];

const VIAJE = EJEMPLOS.find((e) => e.id === 'viaje')!;
const nombre = (id: string) => VIAJE.personas.find((p) => p.id === id)!.name;

/** Dani puso la excursión en dólares y debe pesos: el caso donde se nota que no se mezclan. */
function saldosDeDani() {
  return computeBalances(VIAJE.personas.map((p) => p.id), VIAJE.gastos)
    .map((s) => ({ moneda: s.currency, saldo: s.people.find((p) => p.participantId === 'dani')!.balanceCents }));
}

export function Pensada() {
  const dani = VIAJE.personas.find((p) => p.id === 'dani')!;
  return (
    <section aria-labelledby="que" className={AIRE}>
      <div className={ANCHO}>
        <Titulo id="que">Pensada para acá</Titulo>
        <div className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col rounded-3xl bg-white p-6 lg:col-span-7 lg:p-9">
            <h3 className="font-titulo text-2xl font-semibold text-marca-oscuro lg:text-[1.75rem]">Pesos y dólares</h3>
            <p className="mt-2 max-w-md text-lg leading-relaxed text-stone-700">Cada moneda por separado. Nunca te convierte a un dólar inventado.</p>
            <div className="mt-8 lg:mt-auto lg:pt-10">
              <p className="flex items-center gap-2 font-medium"><PersonAvatar name={dani.name} color={dani.color} size={28} />El saldo de Dani en {VIAJE.nombre}</p>
              <ul className="mt-3 grid grid-cols-2 gap-3">
                {saldosDeDani().map((s) => (
                  <li key={s.moneda} className={`rounded-2xl p-4 lg:p-5 ${s.saldo < 0 ? 'bg-en-contra-fondo text-en-contra' : 'bg-a-favor-fondo text-green-800'}`}>
                    <span className="block text-sm font-medium">{s.saldo < 0 ? 'Debe' : 'Le deben'}</span>
                    <span className="mt-1 block whitespace-nowrap font-titulo text-[1.375rem] font-bold tabular-nums sm:text-3xl lg:text-4xl">{formatMoney(Math.abs(s.saldo), s.moneda)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-col rounded-3xl bg-marca-claro/45 p-6 lg:col-span-5 lg:p-9">
            <h3 className="font-titulo text-2xl font-semibold text-marca-oscuro lg:text-[1.75rem]">Un link y listo</h3>
            <p className="mt-2 text-lg leading-relaxed text-stone-800">Mandalo por WhatsApp: tus amigos cargan o solo miran, como elijas.</p>
            <div aria-label="Ejemplo de invitación" role="img" className="mt-8 ml-auto max-w-xs rounded-2xl rounded-br-sm bg-white p-4 shadow-md shadow-marca-oscuro/10 lg:mt-auto">
              <p>Sumate a “{VIAJE.nombre}” en Garpa Amigo para cargar los gastos:</p>
              <p className="mt-1 break-all text-marca underline">garpa-amigo.netlify.app/u/…</p>
            </div>
            <p className="mt-3 mr-auto rounded-2xl rounded-bl-sm bg-marca-oscuro px-4 py-3 text-white">¡Listo! Ya cargué la nafta ⛽</p>
          </div>
        </div>
        <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
          {CHICAS.map((f) => (
            <li key={f.title}>
              <span aria-hidden className="text-3xl">{f.icon}</span>
              <h3 className="mt-2 font-titulo text-xl font-semibold text-marca-oscuro">{f.title}</h3>
              <p className="mt-1 leading-relaxed text-stone-700">{f.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Guías ---------- */

export function Guias() {
  const mayor = transferencias(VIAJE).filter((t) => t.currency === 'ARS').sort((a, b) => b.amountCents - a.amountCents)[0]!;
  const cena = repartoCena();
  const menos = cena.reduce((a, b) => (b.total < a.total ? b : a));
  const mas = cena.reduce((a, b) => (b.total > a.total ? b : a));
  const guias = [
    {
      href: '/dividir-gastos-de-viaje', color: 'bg-marca-claro/35', titulo: 'Cómo dividir los gastos de un viaje',
      dato: formatMoney(mayor.amountCents, 'ARS'),
      texto: `Eso le termina pagando ${nombre(mayor.fromId)} a ${nombre(mayor.toId)}, que puso la cabaña. Mirá cómo sale la cuenta, con pesos y dólares.`,
    },
    {
      href: '/dividir-la-cuenta', color: 'bg-sol/35', titulo: 'Cómo dividir la cuenta entre amigos',
      dato: `${formatMoney(menos.total, 'ARS')} o ${formatMoney(mas.total, 'ARS')}`,
      texto: `Lo que pone ${menos.nombre} y lo que pone ${mas.nombre} en la misma cena, si cada uno paga lo que pidió. ¿Y la propina?`,
    },
  ];
  return (
    <section id="guias" aria-labelledby="guias-titulo" className={`bg-white ${AIRE}`}>
      <div className={ANCHO}>
        <Titulo id="guias-titulo">Guías para no hacer cuentas de más</Titulo>
        <div className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-2 lg:gap-6">
          {guias.map((g) => (
            <Link key={g.href} href={g.href} className={`group flex flex-col rounded-3xl p-6 lg:p-9 ${g.color}`}>
              <span className="font-titulo text-3xl font-bold tracking-tight text-marca-oscuro lg:text-[2.75rem] lg:leading-tight">{g.dato}</span>
              <span className="mt-3 text-lg leading-relaxed text-stone-800">{g.texto}</span>
              <span className="mt-6 flex items-end justify-between gap-4 font-titulo text-xl font-semibold text-marca-oscuro underline-offset-4 group-hover:underline lg:mt-auto lg:pt-8">
                {g.titulo}
                <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Preguntas e instalar ---------- */

const FAQ = [
  { q: '¿Es gratis?', a: 'Sí. Podés crear todos los grupos que quieras sin pagar nada.' },
  { q: '¿Mis amigos tienen que instalar algo?', a: 'No. Abren el link desde el celular, eligen quiénes son y ya pueden ver o cargar gastos.' },
  { q: '¿Necesito crear una cuenta?', a: 'No. Tus grupos quedan guardados en tu celular o tu compu, sin mail ni contraseña.' },
  { q: '¿Qué pasa con los gastos en dólares?', a: 'Se llevan aparte. Al final ves cuánto se debe en pesos y cuánto en dólares, sin mezclar.' },
  { q: '¿Quién ve mis datos?', a: 'Solo la gente que tiene el link del grupo. Está todo explicado en la página de Privacidad.' },
];

export function PreguntasEInstalar() {
  return (
    <div className={`${ANCHO} ${AIRE} grid gap-14 lg:grid-cols-12 lg:gap-16`}>
      <section id="faq" aria-labelledby="faq-titulo" className="lg:col-span-7">
        <Titulo id="faq-titulo">Preguntas</Titulo>
        <div className="mt-6 divide-y divide-stone-300 border-y border-stone-300 lg:mt-8">
          {FAQ.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="text-2xl leading-none text-marca transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="pb-5 pr-10 leading-relaxed text-stone-700">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
      <section aria-labelledby="instalar" className="self-start rounded-3xl bg-white p-6 lg:col-span-5 lg:p-9">
        <h2 id="instalar" className="font-titulo text-2xl font-semibold leading-tight text-marca-oscuro lg:text-[1.75rem]">Instalala en el celu y la compu</h2>
        <p className="mt-2 mb-5 leading-relaxed text-stone-700">Queda con su ícono, se abre al toque y funciona sin conexión. No pasa por ninguna tienda.</p>
        <InstallApp />
      </section>
    </div>
  );
}

/* ---------- Cierre ---------- */

export function Cierre() {
  return (
    <section className="bg-marca-oscuro text-white">
      <div className={`${ANCHO} flex flex-col gap-8 py-16 lg:flex-row lg:items-center lg:justify-between lg:py-24`}>
        <div>
          <h2 className="font-titulo text-4xl font-bold tracking-tight lg:text-[3.5rem] lg:leading-tight">¿Arrancamos?</h2>
          <p className="mt-2 text-lg lg:text-xl">Es gratis y no te pide registrarte.</p>
        </div>
        <Link href="/grupos/nuevo" className="flex min-h-14 items-center justify-center rounded-xl bg-sol px-9 text-lg font-semibold text-marca-oscuro transition-colors hover:bg-white active:scale-[0.98]">
          Crear grupo gratis
        </Link>
      </div>
    </section>
  );
}
