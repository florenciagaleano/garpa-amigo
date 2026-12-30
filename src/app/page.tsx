import Link from 'next/link';
import { InstallApp } from '@/components/InstallApp';
import { Cinta } from '@/components/portada/Cinta';
import { Ejemplo } from '@/components/portada/Ejemplo';
import { Encabezado } from '@/components/portada/Encabezado';
import { fuenteTitulos } from '@/components/portada/fuente';
import { EJEMPLOS, vista } from '@/lib/landing/example';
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
  return (
    <div className={fuenteTitulos.variable}>
      <HomeRedirect />

      {/* Primera pantalla */}
      <section className="relative overflow-x-clip">
        <Encabezado />
        <div className="mx-auto grid max-w-xl gap-10 px-4 pt-6 lg:max-w-[1200px] lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:items-center lg:gap-14 lg:px-6 lg:pt-8">
          <div>
            <h1 className="text-balance font-titulo text-[2.125rem] font-bold leading-[1.08] tracking-tight text-marca-oscuro sm:text-5xl lg:text-[3.5rem] xl:text-[3.875rem]">
              Dividí los gastos entre amigos sin pelearte
            </h1>
            <p className="mt-4 max-w-[30rem] text-lg leading-relaxed text-stone-700 lg:mt-6 lg:text-xl lg:leading-relaxed">
              Viajes, salidas, la casa compartida. Cargan todos, la app hace las cuentas y te dice quién le garpa a quién.
            </p>
            <Link href="/grupos/nuevo" className="mt-6 flex min-h-14 w-full items-center justify-center rounded-xl bg-marca px-9 text-lg font-semibold text-white shadow-sm transition-colors hover:bg-marca-oscuro active:scale-[0.98] sm:inline-flex sm:w-auto lg:mt-8">
              Crear grupo gratis
            </Link>
            <p className="mt-4 text-sm text-stone-600 lg:text-base">Sin registrarte · En pesos y dólares · Anda sin señal</p>
          </div>
          <div className="relative">
            <Cinta className="pointer-events-none absolute left-1/2 top-1/2 h-[78%] w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2 overflow-visible lg:left-[58%] lg:h-auto lg:w-[165%]" />
            <Ejemplo ejemplos={EJEMPLOS.map(vista)} />
          </div>
        </div>
      </section>

      <div className="relative mx-auto max-w-md px-4 pb-6">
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
    </div>
  );
}
