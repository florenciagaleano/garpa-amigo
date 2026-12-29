import { SCRIPT_SPLASH } from '@/lib/splash';
import './splash.css';

/** Pantalla de inicio animada, solo en la app instalada. Se va sola (solo CSS). */
export function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_SPLASH }} />
      <div className="splash" aria-hidden="true">
        <div className="splash-dibujo">
          <i className="splash-g" />
          <i className="splash-estrella" />
        </div>
        <p className="splash-nombre">Garpa Amigo</p>
        <p className="splash-autor">por Flor Galeano</p>
      </div>
    </>
  );
}
