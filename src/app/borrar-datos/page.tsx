import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, Contact } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Borrar mis datos',
  description: 'Cómo borrar tu cuenta y tus datos de Garpa Amigo.',
};

/**
 * Página pública que pide Google Play ("URL para borrar la cuenta"): tiene que
 * nombrar la app y a quien la hace, explicar los pasos y qué se borra y qué no.
 */
export default function BorrarDatos() {
  return (
    <LegalPage title="Borrar tu cuenta y tus datos de Garpa Amigo" updated="17 de diciembre de 2026">
      <p>
        Garpa Amigo (app para dividir gastos, hecha por Flor) no te pide mail ni contraseña: cada celular tiene una cuenta
        anónima. Podés borrarla junto con tus datos cuando quieras, de dos maneras.
      </p>

      <h2>Desde la app (al instante)</h2>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Abrí Garpa Amigo en el celular que usás.</li>
        <li>En <b>Tus grupos</b>, tocá el engranaje <b>⚙️ (Ajustes)</b>.</li>
        <li>Tocá <b>Borrar mis datos</b> y después <b>Sí, borrar todo</b>.</li>
      </ol>
      <p>
        <Link href="/ajustes" className="text-marca underline">Ir a Ajustes</Link> (abrilo desde el mismo celular o
        navegador con el que usás la app).
      </p>

      <h2>Por mail (si ya no tenés el celular)</h2>
      <p>
        Si perdiste el celular o borraste la app, <Contact /> con el asunto “Borrar mis datos” y contanos el nombre de los
        grupos y con qué nombre aparecías, para poder encontrarlos. Lo resolvemos dentro de los 5 días hábiles que fija la
        Ley 25.326.
      </p>

      <h2>Qué se borra</h2>
      <ul>
        <li>Tu cuenta anónima.</li>
        <li>Los grupos que creaste, con sus gastos, pagos, personas, alias o CBU y links. Si en el grupo hay alguien más con
          permiso para cargar gastos, el grupo no se borra: pasa a esa persona, para no borrarles las cuentas a los demás.</li>
        <li>Tu lugar en los grupos de otras personas (dejás de verlos).</li>
        <li>Tus avisos (notificaciones) y sus preferencias.</li>
        <li>Lo que la app guardó en tu celular (la copia para usar sin conexión).</li>
      </ul>

      <h2>Qué queda</h2>
      <ul>
        <li>En los grupos de otras personas quedan los gastos y pagos que cargaste y tu nombre como participante, porque
          son parte de las cuentas de todo el grupo. Ya no quedan asociados a tu cuenta. Si querés que cambien tu nombre ahí,
          pedíselo a quien creó el grupo o escribinos. El alias, CBU y mail que cargaste para vos sí se borran.</li>
        <li>Las estadísticas de uso de la app (por ejemplo, “se cargó un gasto”) quedan asociadas al código al azar de tu
          cuenta, sin nombres, montos ni alias. Si querés que borremos también esas, escribinos.</li>
      </ul>
      <p>Lo que borrás desde la app se borra de la base en el momento. Hoy no hay copias de seguridad aparte.</p>
      <p>
        Más detalles en la <Link href="/privacidad" className="text-marca underline">política de privacidad</Link>.
      </p>
    </LegalPage>
  );
}
