'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/lib/analytics';
import { loadSnapshot } from '@/lib/offline/store';

/**
 * Si en este dispositivo ya hay grupos, la portada lleva directo a "Tus grupos"
 * (así la app instalada abre donde importa). Con `/?inicio` se ve igual la landing.
 */
export function HomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).has('inicio');
    const groups = loadSnapshot<unknown[]>('mis-grupos')?.data;
    if (!forced && Array.isArray(groups) && groups.length > 0) {
      router.replace('/grupos');
      return;
    }
    track({ name: 'landing_visitada' });
  }, [router]);
  return null;
}
