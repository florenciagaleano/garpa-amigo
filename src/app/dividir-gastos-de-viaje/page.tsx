import Link from 'next/link';
import { CrearGrupo, Guia, Tabla } from '@/components/Guia';
import { formatMoney } from '@/lib/calc';
import { EJEMPLOS, transferencias } from '@/lib/landing/example';
import { metadatos } from '@/lib/seo';

export const metadata = metadatos({
  titulo: 'Cómo dividir los gastos de un viaje con amigos',
  descripcion: 'Qué anotar, cómo manejar pesos y dólares y cómo saldar todo con pocas transferencias. Con un ejemplo y las cuentas hechas.',
  ruta: '/dividir-gastos-de-viaje',
});

const VIAJE = EJEMPLOS.find((e) => e.id === 'viaje')!;
const nombre = (id: string) => VIAJE.personas.find((p) => p.id === id)!.name;

export default function GastosDeViaje() {
  return (
    <Guia titulo="Cómo dividir los gastos de un viaje con amigos">
      <p>No hace falta un pozo común ni dividir cada ticket en el momento. Alcanza con <b>anotar quién pagó cada cosa</b> y hacer las cuentas una sola vez, al final.</p>

      <h2>Antes de salir</h2>
      <ul>
        <li>Pónganse de acuerdo en qué se divide entre todos: alojamiento, nafta, súper. Los gustos personales van aparte.</li>
        <li>Definan qué hacen si alguien se suma un día después o viaja en pareja.</li>
        <li>Elijan un solo lugar para anotar, que todos puedan ver.</li>
      </ul>

      <h2>Durante el viaje</h2>
      <ul>
        <li>Anoten cada gasto en el momento: cuánto fue, quién pagó y entre quiénes se divide.</li>
        <li>Lleven los pesos y los dólares por separado. Así nadie discute a qué dólar se convierte.</li>
        <li>Si algo lo usaron solo algunos, como una excursión, divídanlo entre ellos.</li>
      </ul>

      <h2>Al volver: quién le paga a quién</h2>
      <p>Para cada persona, resten lo que le tocaba de lo que puso. A quien le da positivo, le deben; a quien le da negativo, debe. Con esos saldos, armen las transferencias: cada persona que debe le paga a quien le deben.</p>
      <p>Por ejemplo, cuatro amigos dividen todo en partes iguales:</p>
      <Tabla
        titulo="Lo que pagó cada uno"
        columnas={['Gasto', 'Pagó', 'Monto']}
        filas={VIAJE.gastos.map((e) => [e.description, nombre(e.payers[0]!.participantId), formatMoney(e.amountCents, e.currency)])}
      />
      <div className="mt-4 rounded-2xl bg-marca-claro/15 p-4">
        <h3 className="font-semibold text-marca-oscuro">Así se salda</h3>
        <ul>
          {transferencias(VIAJE).map((t) => (
            <li key={`${t.currency}-${t.fromId}-${t.toId}`}>
              {nombre(t.fromId)} le paga <b>{formatMoney(t.amountCents, t.currency)}</b> a {nombre(t.toId)}
            </li>
          ))}
        </ul>
      </div>

      <h2>Con Garpa Amigo</h2>
      <p>Creás el grupo, mandás el link por WhatsApp y todos cargan sus gastos desde el celu, incluso sin señal. No hay que registrarse, y las cuentas del final las hace la app.</p>
      <CrearGrupo />
      <p>¿Es solo una salida? Mirá <Link href="/dividir-la-cuenta" className="text-marca underline">cómo dividir la cuenta entre amigos</Link>.</p>
    </Guia>
  );
}
