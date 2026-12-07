import Image from 'next/image';

// Página provisoria: la landing de verdad llega en la etapa 8.
export default function Home() {
  return (
    <section className="pt-12 text-center">
      <Image src="/brand/logo.png" alt="Garpá Amigo" width={220} height={220} priority className="mx-auto" />
      <p className="mt-2 text-lg text-marca-oscuro">Dividí los gastos del viaje sin pelearte.</p>
      <p className="mt-8 text-sm text-stone-500">Estamos armando la app. Muy pronto vas a poder crear tu grupo acá.</p>
    </section>
  );
}
