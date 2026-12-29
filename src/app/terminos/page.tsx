import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, Contact } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Términos', alternates: { canonical: '/terminos' } };

export default function Terminos() {
  return (
    <LegalPage title="Términos de uso" updated="17 de diciembre de 2026">
      <p>Al usar Garpa Amigo aceptás estas condiciones. Son cortas, prometido.</p>

      <h2>Qué es</h2>
      <p>
        Una herramienta para anotar gastos compartidos y calcular quién le debe a quién. No mueve plata, no es un banco ni
        una billetera virtual: los pagos los hacen las personas por su cuenta (transferencia, efectivo, etc.).
      </p>

      <h2>Las cuentas</h2>
      <p>
        La app hace los cálculos con lo que se carga. Si un gasto está mal cargado, el resultado va a estar mal: revisen
        entre ustedes antes de transferir. Los montos en pesos y en dólares se calculan por separado y nunca se convierten.
      </p>

      <h2>Uso responsable</h2>
      <ul>
        <li>No cargues datos de otras personas que no quieran estar en el grupo.</li>
        <li>No uses la app para nada ilegal ni para molestar a otros.</li>
        <li>Cuidá los links de tus grupos: quien los tenga puede ver (o cargar) gastos.</li>
      </ul>

      <h2>Disponibilidad</h2>
      <p>
        Hacemos lo posible para que funcione siempre y no se pierda nada, pero la app se ofrece “como está”, sin garantías.
        Te recomendamos descargar el PDF o el Excel al cerrar cada grupo. Hoy es gratis; si en el futuro hay funciones
        pagas, se va a avisar antes y lo que ya hiciste no se pierde.
      </p>

      <h2>Tu cuenta</h2>
      <p>
        No hace falta registrarse: cada dispositivo tiene una cuenta anónima. Si borrás la app o los datos del navegador
        sin haber guardado los links de tus grupos, podés perder el acceso. Podés borrar tu cuenta cuando quieras desde
        Ajustes (<Link href="/borrar-datos" className="text-marca underline">cómo y qué se borra</Link>).
      </p>

      <h2>Datos personales</h2>
      <p>Se tratan según la <Link href="/privacidad" className="text-marca underline">política de privacidad</Link>.</p>

      <h2>Contacto</h2>
      <p>Si tenés una duda o un reclamo, <Contact />.</p>
    </LegalPage>
  );
}
