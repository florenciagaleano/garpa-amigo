import Link from 'next/link';
import { CrearGrupo, Guia, Tabla } from '@/components/Guia';
import { formatMoney } from '@/lib/calc';
import { CENA, PROPINA, repartoCena } from '@/lib/landing/cena';
import { metadatos } from '@/lib/seo';

export const metadata = metadatos({
  titulo: 'Cómo dividir la cuenta entre amigos',
  descripcion: 'En partes iguales o según lo que consumió cada uno, con la propina bien repartida. Con un ejemplo y las cuentas hechas.',
  ruta: '/dividir-la-cuenta',
});

export default function DividirLaCuenta() {
  const reparto = repartoCena();
  const cuenta = CENA.reduce((s, p) => s + p.consumo, 0);
  const pesos = (c: number) => formatMoney(c, 'ARS');
  return (
    <Guia titulo="Cómo dividir la cuenta entre amigos">
      <p>Hay dos formas de dividir la cuenta de un bar, un restaurante o un asado: <b>en partes iguales</b> o <b>por lo que consumió cada uno</b>.</p>

      <h2>En partes iguales</h2>
      <p>Sumá la cuenta y la propina y dividí por la cantidad de personas. Es lo más rápido y conviene cuando todos pidieron más o menos lo mismo.</p>
      <p>Si la cuenta fue de {pesos(cuenta)}, la propina de {pesos(PROPINA)} y son {CENA.length}, cada uno pone <b>{pesos((cuenta + PROPINA) / CENA.length)}</b>.</p>

      <h2>Por lo que consumió cada uno</h2>
      <p>Conviene cuando alguien no tomó alcohol, comió menos o llegó para el postre. Anotá cuánto pidió cada uno y repartí la propina en la misma proporción: quien consumió más, deja más propina.</p>
      <Tabla
        titulo="La misma cena, por consumo"
        columnas={['', 'Consumió', 'Propina', 'Pone']}
        filas={reparto.map((p) => [p.nombre, pesos(p.consumo), pesos(p.propina), pesos(p.total)])}
      />
      <p>Lo que compartieron, como una entrada o una botella, dividilo solo entre quienes lo consumieron.</p>

      <h2>Si pagó una sola persona</h2>
      <p>Cada uno le devuelve su parte. Si en la misma salida otro pagó el taxi o el helado, no hagan transferencias cruzadas: sumen todo y paguen solo la diferencia.</p>

      <h2>Cómo hacerlo con Garpa Amigo</h2>
      <ol>
        <li>Creá un grupo y pasales el link a tus amigos. No tienen que registrarse.</li>
        <li>Cargá el gasto y quién lo pagó. Por defecto se divide en partes iguales.</li>
        <li>Para cambiarlo, en <b>Entre quiénes</b> tocá <b>Cambiar</b>, elegí <b>Montos</b> y poné cuánto le toca a cada uno.</li>
        <li>La app te dice quién le paga a quién.</li>
      </ol>
      <CrearGrupo />
      <p>¿Se van varios días? Mirá <Link href="/dividir-gastos-de-viaje" className="text-marca underline">cómo dividir los gastos de un viaje</Link>.</p>
    </Guia>
  );
}
