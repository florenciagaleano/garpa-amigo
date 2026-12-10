import type { Metadata } from 'next';
import { LegalPage, Contact } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacidad' };

export default function Privacidad() {
  return (
    <LegalPage title="Política de privacidad" updated="10 de diciembre de 2026">
      <p>
        Garpa Amigo es una app para dividir gastos entre amigos, hecha por Flor. Acá explicamos qué datos se guardan,
        para qué y qué podés hacer con ellos, según la Ley 25.326 de Protección de los Datos Personales.
      </p>

      <h2>Qué datos guardamos</h2>
      <ul>
        <li><b>Una cuenta anónima</b> por dispositivo: un código al azar. No pedimos mail, teléfono ni contraseña.</li>
        <li><b>Lo que cargás en los grupos</b>: nombre del grupo, nombres o apodos de las personas, gastos, pagos y, si los
          ponés, alias o CBU y mail de cada participante.</li>
        <li><b>Avisos</b>: si los activás, la dirección técnica que da tu navegador para mandarte notificaciones.</li>
        <li><b>Uso de la app</b>: estadísticas anónimas (por ejemplo, “se creó un grupo”), sin cookies. Nunca se mandan
          nombres, montos, alias ni el contenido de los gastos.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <p>
        Solo para que la app funcione: mostrar el grupo a quienes tienen el link, hacer las cuentas, mandar los avisos que
        activaste y entender qué partes de la app se usan para mejorarla. No vendemos ni cedemos datos a terceros.
      </p>

      <h2>Quién los ve</h2>
      <p>
        Los datos de un grupo los ve quien tiene su link. El link “solo ver” no muestra alias ni CBU salvo que quien creó el
        grupo lo permita. Cuidá los links como cuidarías una contraseña.
      </p>

      <h2>Dónde se guardan</h2>
      <p>
        En servicios en la nube que contratamos para que la app funcione: Supabase (base de datos), Netlify (el sitio) y
        PostHog (estadísticas anónimas). Pueden estar fuera de Argentina. En tu dispositivo también queda una copia de lo
        último que viste, para poder usar la app sin conexión.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Podés pedir ver, corregir o borrar tus datos. Quien creó un grupo puede borrarlo desde sus ajustes. Para cualquier
        otro pedido, <Contact />. Respondemos dentro de los plazos de la ley (10 días para el acceso, 5 días hábiles para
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
