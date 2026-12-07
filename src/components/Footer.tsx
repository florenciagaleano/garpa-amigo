import { APP_VERSION } from '@/lib/env';

export function Footer() {
  return (
    <footer className="py-6 text-center text-xs text-stone-500">
      Hecho por Flor · v{APP_VERSION}
    </footer>
  );
}
