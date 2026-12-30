'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Páginas que ocupan todo el ancho en la compu. El resto (la app) sigue en una columna de celular. */
const ANCHAS = ['/'];

export function Marco({ children }: { children: ReactNode }) {
  const ancha = ANCHAS.includes(usePathname());
  return (
    <div className={ancha ? 'flex min-h-dvh flex-col' : 'mx-auto flex min-h-dvh max-w-md flex-col px-4'}>
      {children}
    </div>
  );
}
