import Link from 'next/link';

export const metadata = { title: 'Sin conexión', robots: { index: false } };

/** Se muestra cuando no hay señal y la página no estaba guardada en el celular. */
export default function SinConexion() {
  return (
    <div className="mt-20 space-y-4 text-center">
      <p className="text-5xl">📵</p>
      <h1 className="text-xl font-semibold text-marca-oscuro">Estás sin conexión</h1>
      <p className="text-stone-600">Los grupos que ya abriste en este celular se pueden ver y cargarles gastos sin señal.</p>
      <Link href="/grupos" className="inline-block rounded-xl bg-marca px-5 py-3 font-semibold text-white">Ir a mis grupos</Link>
    </div>
  );
}
