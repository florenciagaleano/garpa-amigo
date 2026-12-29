import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, Contact } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacidad', alternates: { canonical: '/privacidad' } };

export default function Privacidad() {
  return (
    <LegalPage title="Política de privacidad" updated="17 de diciembre de 2026">
      <p>
        Garpa Amigo es una app para dividir gastos entre amigos, hecha por Flor. Acá explicamos qué datos se guardan,
        para qué y qué podés hacer con ellos, según la Ley 25.326 de Protección de los Datos Personales.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li><b>Una cuenta anónima</b> por dispositivo: un código al azar, la fecha en que empezaste a usar la app y si
          llegaste directo o por un link que te compartieron (y, en ese caso, de qué grupo). No pedimos mail, teléfono ni contraseña.</li>
        <li><b>Lo que cargás en los grupos</b>: nombre del grupo, nombres o apodos de las personas, gastos, pagos y, si los
          ponés, alias o CBU y mail de cada participante. También un historial de cambios del grupo (qué se cargó, editó o
          borró y cuándo), para que se pueda revisar.</li>
        <li><b>Avisos</b>: si los activás, la dirección técnica que da tu navegador para mandarte notificaciones, qué
          navegador y sistema usás, y qué avisos querés recibir.</li>
        <li><b>Uso de la app</b>: estadísticas sin cookies (por ejemplo, “se creó un grupo”), asociadas al código al azar de
          tu cuenta y no a tu nombre. Nunca se mandan nombres, montos, alias ni el contenido de los gastos.</li>
        <li><b>Datos técnicos</b>: como cualquier sitio, los servicios que usamos reciben tu dirección IP y datos del
          navegador y del dispositivo (por ejemplo, navegador, sistema y tamaño de pantalla). Con eso PostHog puede estimar
          el país y la ciudad aproximados. No los usamos para saber quién sos.</li>
        <li><b>En tu dispositivo</b>: una copia de lo último que viste y los gastos que cargaste sin señal, para poder usar
          la app sin conexión.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <p>
        Solo para que la app funcione: mostrar el grupo a quienes tienen el link, hacer las cuentas, mandar los avisos que
        activaste, evitar abusos (por ejemplo, limitar intentos) y entender qué partes de la app se usan para mejorarla. No
        vendemos ni cedemos datos a terceros. Hoy no mostramos publicidad; si se suma, vamos a actualizar esta política
        antes.
      </p>

      <h2>Quién los ve</h2>
      <p>
        Los datos de un grupo los ve quien tiene su link. El link “solo ver” no muestra alias ni CBU salvo que quien creó el
        grupo lo permita. Cuidá los links como cuidarías una contraseña.
      </p>

      <h2>Dónde se guardan</h2>
      <p>
        En servicios en la nube que usamos para que la app funcione: Supabase (base de datos), Netlify (el sitio) y
        PostHog (estadísticas). Los avisos viajan cifrados por el servicio de notificaciones de tu navegador (Google, Apple
        o Mozilla, según el caso). Pueden estar fuera de Argentina. Todo viaja cifrado (HTTPS).
      </p>

      <h2>Cuánto tiempo</h2>
      <p>
        Hasta que borres tu cuenta o se borre el grupo: no hay un vencimiento automático. Lo que se borra dentro de un
        grupo (un gasto, un pago) queda en el historial del grupo mientras el grupo exista. Los proveedores guardan además
        registros técnicos (por ejemplo, de accesos) según sus propias políticas. Podés borrar todo cuando quieras (ver
        abajo).
      </p>

      <h2>Tus derechos</h2>
      <p>
        Podés borrar tu cuenta y tus datos al instante desde la app: <b>Tus grupos → ⚙️ Ajustes → Borrar mis datos</b>.
        Los grupos que creaste se borran, salvo que alguien más tenga permiso para cargar gastos: en ese caso pasan a esa
        persona. <Link href="/borrar-datos" className="text-marca underline">Qué se borra y qué no</Link>.
      </p>
      <p>
        También podés pedir ver, corregir o borrar tus datos, o que se borre un grupo entero. Para hacerlo,
        <Contact />. Respondemos dentro de los plazos de la ley (10 días para el acceso, 5 días hábiles para
        corregir o borrar).
      </p>
      <p className="text-sm text-stone-500">
        La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la
        atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por
        incumplimiento de las normas vigentes en materia de protección de datos personales.
      </p>
    </LegalPage>
  );
}
