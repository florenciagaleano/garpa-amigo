import Image from 'next/image';
import Link from 'next/link';

// Página provisoria: la landing de verdad llega en la etapa 8.
export default function Home() {
  return (
    <section className="pt-12 text-center">
      <Image src="/brand/logo.png" alt="Garpa Amigo" width={220} height={220} priority className="mx-auto" />
      <p className="mt-2 text-lg text-marca-oscuro">Dividí los gastos del viaje sin pelearte.</p>
      <div className="mt-10 space-y-3">
        <Link href="/grupos/nuevo" className="block w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white">
          Crear grupo gratis
        </Link>
        <Link href="/grupos" className="block w-full rounded-xl border border-stone-300 bg-white py-4 font-medium">
          Mis grupos
        </Link>
      </div>
      <p className="mt-6 text-sm text-stone-500">Sin registrarte. En pesos y dólares.</p>
    </section>
  );
}
