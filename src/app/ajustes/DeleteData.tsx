'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, ErrorBox } from '@/components/ui';
import { deleteMyData } from '@/lib/account/client';
import type { DeleteResult } from '@/lib/account/delete';
import { supabaseBrowser } from '@/lib/supabase/client';

type Step = 'cargando' | 'sin-datos' | 'inicio' | 'confirmar' | 'borrando' | 'listo';

/** "Borrar mis datos": requisito de Google Play y derecho de la Ley 25.326. */
export function DeleteData() {
  const [step, setStep] = useState<Step>('cargando');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DeleteResult | null>(null);

  useEffect(() => {
    // Sin sesión no hay nada guardado de este celular (no creamos una para borrarla).
    supabaseBrowser().auth.getUser()
      .then(({ data }) => setStep(data.user ? 'inicio' : 'sin-datos'))
      .catch(() => setStep('inicio'));
  }, []);

  async function run() {
    setStep('borrando');
    setError(null);
    try {
      setResult(await deleteMyData());
      setStep('listo');
    } catch (e) {
      setError((e as Error).message);
      setStep('confirmar');
    }
  }

  return (
    <section className="mt-6 space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold">Tus datos</h2>

      {step === 'cargando' && <p className="text-stone-500">Cargando…</p>}

      {step === 'sin-datos' && (
        <p className="text-stone-600">No hay datos tuyos guardados desde este celular.</p>
      )}

      {step === 'inicio' && (
        <>
          <p className="text-stone-600">
            Podés borrar todo lo que Garpa Amigo guarda de vos desde este celular.{' '}
            <Link href="/borrar-datos" className="text-marca underline">Qué se borra y qué no</Link>.
          </p>
          <Button variant="danger" className="w-full" onClick={() => setStep('confirmar')}>Borrar mis datos</Button>
        </>
      )}

      {(step === 'confirmar' || step === 'borrando') && (
        <>
          <p className="font-medium">¿Seguro? No se puede deshacer.</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
            <li>Los grupos que creaste se borran, salvo que alguien más tenga permiso para cargar gastos: en ese caso el grupo pasa a esa persona.</li>
            <li>Salís de los grupos de otras personas. Los gastos que cargaste ahí quedan, porque son del grupo.</li>
            <li>Se borran tus avisos y se borra todo lo guardado en este celular.</li>
          </ul>
          {error && <ErrorBox>{error}</ErrorBox>}
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={step === 'borrando'} onClick={() => setStep('inicio')}>Cancelar</Button>
            <Button variant="danger" className="flex-1" disabled={step === 'borrando'} onClick={run}>
              {step === 'borrando' ? 'Borrando…' : 'Sí, borrar todo'}
            </Button>
          </div>
        </>
      )}

      {step === 'listo' && result && (
        <div className="space-y-2 text-stone-700">
          <p className="font-medium">Listo, borramos tus datos.</p>
          <p className="text-sm">
            Grupos borrados: {result.grupos_borrados}. Grupos que pasaron a otra persona: {result.grupos_pasados}.
          </p>
          {!result.cuenta_borrada && (
            <p className="text-sm text-stone-500">
              Tus datos ya no están. La cuenta anónima quedó vacía (sin nada adentro).
            </p>
          )}
          <Link href="/?inicio" className="inline-block text-marca underline">Volver al inicio</Link>
        </div>
      )}
    </section>
  );
}
