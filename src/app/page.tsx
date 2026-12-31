import Link from 'next/link';
import { Cinta } from '@/components/portada/Cinta';
import { Ejemplo } from '@/components/portada/Ejemplo';
import { Encabezado } from '@/components/portada/Encabezado';
import { fuenteTitulos } from '@/components/portada/fuente';
import { Cierre, ComoFunciona, Franja, Guias, Pensada, PreguntasEInstalar } from '@/components/portada/Secciones';
import { EJEMPLOS, vista } from '@/lib/landing/example';
import { DESCRIPCION_INICIO, TITULO_INICIO, metadatos } from '@/lib/seo';
import { HomeRedirect } from './HomeRedirect';

export const metadata = metadatos({ titulo: TITULO_INICIO, descripcion: DESCRIPCION_INICIO, ruta: '/', completo: true });

export default function Home() {
  return (
    <div className={fuenteTitulos.variable}>
      <HomeRedirect />

      {/* Primera pantalla */}
      <section className="relative overflow-x-clip">
        <Encabezado />
        <div className="mx-auto grid max-w-xl gap-10 px-4 pb-14 pt-6 lg:max-w-[1200px] lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:items-center lg:gap-14 lg:px-6 lg:pb-16 lg:pt-8">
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
            <p className="mt-4 text-sm text-stone-600 lg:text-base"><span className="whitespace-nowrap">Gratis y sin registrarte ·</span> <span className="whitespace-nowrap">En pesos y dólares ·</span> <span className="whitespace-nowrap">Anda sin señal</span></p>
          </div>
          <div className="relative">
            <Cinta className="pointer-events-none absolute left-1/2 top-1/2 h-[78%] w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2 overflow-visible lg:left-[58%] lg:h-auto lg:w-[165%]" />
            <Ejemplo ejemplos={EJEMPLOS.map(vista)} />
          </div>
        </div>
      </section>

      <ComoFunciona />
      <Franja />
      <Pensada />
      <Guias />
      <PreguntasEInstalar />
      <Cierre />
    </div>
  );
}
