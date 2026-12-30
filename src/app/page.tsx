import Image from 'next/image';
import Link from 'next/link';
import { InstallApp } from '@/components/InstallApp';
import { PersonAvatar } from '@/components/PersonAvatar';
import { formatMoney } from '@/lib/calc';
import { EXAMPLE_EXPENSES, EXAMPLE_PEOPLE, examplePerson, exampleTransfers } from '@/lib/landing/example';
import { DESCRIPCION_INICIO, TITULO_INICIO, metadatos } from '@/lib/seo';
import { HomeRedirect } from './HomeRedirect';

export const metadata = metadatos({ titulo: TITULO_INICIO, descripcion: DESCRIPCION_INICIO, ruta: '/', completo: true });

const STEPS = [
  { n: '1', title: 'Armá el grupo', text: 'Ponele nombre y sumá a la gente. No hace falta registrarse ni que nadie se baje nada.' },
  { n: '2', title: 'Cargá los gastos', text: 'Monto, qué fue y quién pagó: en menos de 10 segundos. Entre todos o como quieran dividir.' },
  { n: '3', title: 'Saldá las cuentas', text: 'La app te dice quién le paga a quién, con la menor cantidad de transferencias y el alias a mano.' },
];

const FEATURES = [
  { icon: '💵', title: 'Pesos y dólares', text: 'Cada moneda por separado. Nunca te convierte a un dólar inventado.' },
  { icon: '🔗', title: 'Un link y listo', text: 'Mandalo por WhatsApp: tus amigos cargan o solo miran, como elijas.' },
  { icon: '📵', title: 'Anda sin señal', text: 'En la ruta o en la montaña cargás igual; se sube solo cuando vuelve internet.' },
  { icon: '🔔', title: 'Te avisa, si querés', text: 'Activá los avisos y enterate cuando alguien carga un gasto o se cierran las cuentas.' },
  { icon: '🧾', title: 'PDF y Excel', text: 'El resumen final prolijo para mandar al grupo y que no haya dudas.' },
  { icon: '🧮', title: 'Divisiones de verdad', text: 'Iguales, por montos, por porcentaje o por partes (la pareja cuenta doble).' },
];

const FAQ = [
  { q: '¿Es gratis?', a: 'Sí. Podés crear todos los grupos que quieras sin pagar nada.' },
  { q: '¿Mis amigos tienen que instalar algo?', a: 'No. Abren el link desde el celular, eligen quiénes son y ya pueden ver o cargar gastos.' },
  { q: '¿Necesito crear una cuenta?', a: 'No. Tus grupos quedan guardados en tu celular o tu compu, sin mail ni contraseña.' },
  { q: '¿Qué pasa con los gastos en dólares?', a: 'Se llevan aparte. Al final ves cuánto se debe en pesos y cuánto en dólares, sin mezclar.' },
  { q: '¿Quién ve mis datos?', a: 'Solo la gente que tiene el link del grupo. Está todo explicado en la página de Privacidad.' },
];

export default function Home() {
  const transfers = exampleTransfers();

  return (
    <div className="pb-6">
      <HomeRedirect />

      {/* Portada */}
      <section className="pt-6 text-center">
        <Image src="/brand/logo.png" alt="Garpa Amigo" width={170} height={170} priority className="mx-auto" />
        <h1 className="mt-4 text-3xl font-bold leading-tight text-marca-oscuro">
          Dividí los gastos<br />entre amigos sin pelearte
        </h1>
        <p className="mt-3 text-lg text-stone-600">
          Viajes, salidas, la casa compartida. Cargan todos, la app hace las cuentas y te dice quién le garpa a quién.
        </p>
        <Link href="/grupos/nuevo" className="mt-8 block w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white shadow-sm active:scale-[0.98]">
          Crear grupo gratis
        </Link>
        <p className="mt-3 text-sm text-stone-500">Sin registrarte · En pesos y dólares · Anda sin señal</p>
        <Link href="/grupos" className="mt-2 inline-block py-2 text-sm font-medium text-marca">Ya tengo grupos →</Link>
      </section>

      {/* Ejemplo */}
      <section className="mt-12" aria-labelledby="ejemplo">
        <h2 id="ejemplo" className="text-center text-sm font-semibold uppercase tracking-wide text-stone-500">Así queda</h2>
        <div className="mt-3 overflow-hidden rounded-3xl bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-stone-100 px-4 py-3">
            <span className="text-3xl">🏔️</span>
            <div className="flex-1">
              <p className="font-semibold">Bariloche con amigos</p>
              <div className="mt-1 flex -space-x-1.5">
                {EXAMPLE_PEOPLE.map((p) => (
                  <span key={p.id} className="rounded-full ring-2 ring-white"><PersonAvatar name={p.name} color={p.color} size={24} /></span>
                ))}
              </div>
            </div>
          </div>
          <ul className="divide-y divide-stone-100 px-4">
            {EXAMPLE_EXPENSES.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5">
                <span className="text-xl">{e.emoji}</span>
                <span className="flex-1">
                  <span className="block text-sm font-medium">{e.description}</span>
                  <span className="text-xs text-stone-500">Pagó {e.payerName} · entre todos</span>
                </span>
                <span className="text-sm font-semibold">{formatMoney(e.amountCents, e.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="bg-marca-claro/15 px-4 py-3">
            <p className="text-sm font-semibold text-marca-oscuro">Quién le paga a quién</p>
            <ul className="mt-2 space-y-1.5">
              {transfers.map((t) => (
                <li key={`${t.currency}-${t.fromId}-${t.toId}`} className="flex items-center gap-2 text-sm">
                  <PersonAvatar name={examplePerson(t.fromId).name} color={examplePerson(t.fromId).color} size={22} />
                  <span>{examplePerson(t.fromId).name}</span>
                  <span className="text-stone-400">→</span>
                  <PersonAvatar name={examplePerson(t.toId).name} color={examplePerson(t.toId).color} size={22} />
                  <span className="flex-1">{examplePerson(t.toId).name}</span>
                  <span className="font-semibold">{formatMoney(t.amountCents, t.currency)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-stone-500">Pesos y dólares por separado, con la menor cantidad de transferencias.</p>
          </div>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="mt-12" aria-labelledby="como">
        <h2 id="como" className="text-2xl font-semibold text-marca-oscuro">Cómo funciona</h2>
        <ol className="mt-4 space-y-4">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sol font-bold text-marca-oscuro">{s.n}</span>
              <span>
                <span className="block font-semibold">{s.title}</span>
                <span className="text-stone-600">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Qué tiene */}
      <section className="mt-12" aria-labelledby="que">
        <h2 id="que" className="text-2xl font-semibold text-marca-oscuro">Pensada para acá</h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl bg-white p-4 shadow-sm">
              <span className="text-2xl">{f.icon}</span>
              <p className="mt-1 font-semibold">{f.title}</p>
              <p className="mt-1 text-sm text-stone-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Instalar */}
      <section className="mt-12 rounded-3xl bg-white p-5 shadow-sm" aria-labelledby="instalar">
        <h2 id="instalar" className="text-xl font-semibold text-marca-oscuro">📲 Instalala en el celu y la compu</h2>
        <p className="mt-1 mb-4 text-stone-600">Queda con su ícono, se abre al toque y funciona sin conexión. No pasa por ninguna tienda.</p>
        <InstallApp />
      </section>

      {/* Preguntas */}
      <section className="mt-12" aria-labelledby="faq">
        <h2 id="faq" className="text-2xl font-semibold text-marca-oscuro">Preguntas</h2>
        <div className="mt-4 space-y-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl bg-white px-4 py-3 shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
                {f.q}
                <span className="text-stone-400 transition group-open:rotate-45">＋</span>
              </summary>
              <p className="mt-2 text-stone-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Guías */}
      <section className="mt-12" aria-labelledby="guias">
        <h2 id="guias" className="text-2xl font-semibold text-marca-oscuro">Guías</h2>
        <ul className="mt-4 space-y-2">
          <li><Link href="/dividir-gastos-de-viaje" className="block rounded-2xl bg-white px-4 py-3 font-medium text-marca shadow-sm">Cómo dividir los gastos de un viaje →</Link></li>
          <li><Link href="/dividir-la-cuenta" className="block rounded-2xl bg-white px-4 py-3 font-medium text-marca shadow-sm">Cómo dividir la cuenta entre amigos →</Link></li>
        </ul>
      </section>

      {/* Cierre */}
      <section className="mt-12 text-center">
        <p className="text-xl font-semibold text-marca-oscuro">¿Arrancamos?</p>
        <Link href="/grupos/nuevo" className="mt-4 block w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white shadow-sm active:scale-[0.98]">
          Crear grupo gratis
        </Link>
      </section>
    </div>
  );
}
