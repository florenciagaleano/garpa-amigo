import Image from 'next/image';
import Link from 'next/link';

const LINKS = [
  { href: '/?inicio#como', texto: 'Cómo funciona' },
  { href: '/?inicio#guias', texto: 'Guías' },
  { href: '/?inicio#faq', texto: 'Preguntas' },
];

export function Encabezado() {
  return (
    <header className="relative z-10 mx-auto flex h-16 w-full max-w-[1200px] items-center gap-2 px-4 lg:h-20 lg:px-6">
      <Link href="/?inicio" className="flex min-h-11 items-center gap-1.5 font-titulo text-xl font-bold text-marca-oscuro">
        <Image src="/brand/simbolo.png" alt="" width={40} height={40} priority />
        Garpa Amigo
      </Link>
      <nav aria-label="Principal" className="ml-auto flex items-center gap-1 font-medium text-marca-oscuro">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="hidden min-h-11 items-center rounded-lg px-3 hover:underline hover:underline-offset-4 lg:flex">
            {l.texto}
          </Link>
        ))}
        <Link href="/grupos" className="flex min-h-11 items-center rounded-lg px-3 hover:underline hover:underline-offset-4 lg:ml-4">
          Mis grupos
        </Link>
        <Link href="/grupos/nuevo" className="ml-1 hidden min-h-11 items-center rounded-xl bg-marca-oscuro px-5 font-semibold text-white hover:bg-marca lg:flex">
          Crear grupo
        </Link>
      </nav>
    </header>
  );
}
