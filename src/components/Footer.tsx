import Link from 'next/link';
import { APP_VERSION } from '@/lib/env';

export function Footer() {
  return (
    <footer className="space-y-1 py-6 text-center text-xs text-stone-500">
      <nav className="[&_a]:px-1.5">
        <Link href="/?inicio" className="hover:text-marca">Inicio</Link>
        <Link href="/privacidad" className="hover:text-marca">Privacidad</Link>
        <Link href="/terminos" className="hover:text-marca">Términos</Link>
        <Link href="/borrar-datos" className="hover:text-marca">Borrar mis datos</Link>
      </nav>
      <p>Hecho por Flor · v{APP_VERSION}</p>
    </footer>
  );
}
