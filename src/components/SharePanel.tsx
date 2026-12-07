'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import { inviteUrl } from '@/lib/share';

type Props = { groupName: string; editorToken: string; viewerToken: string | null; onSkip?: () => void };

/** Pantalla "Compartir" con los textos acordados: un link principal y el de "solo ver" abajo. */
export function SharePanel({ groupName, editorToken, viewerToken, onSkip }: Props) {
  const [origin, setOrigin] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState<'editor' | 'viewer' | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);
  const editorUrl = origin ? inviteUrl(origin, editorToken) : '';
  const viewerUrl = origin && viewerToken ? inviteUrl(origin, viewerToken) : '';

  async function share() {
    const text = `Sumate a "${groupName}" en Garpa Amigo para cargar los gastos:`;
    if (navigator.share) {
      try {
        await navigator.share({ title: groupName, text, url: editorUrl });
        track({ name: 'link_compartido', props: { metodo: 'compartir', permiso: 'editor' } });
      } catch {
        // La persona cerró el menú de compartir.
      }
    } else {
      await copy('editor');
    }
  }

  async function copy(kind: 'editor' | 'viewer') {
    await navigator.clipboard.writeText(kind === 'editor' ? editorUrl : viewerUrl);
    setCopied(kind);
    track({ name: 'link_compartido', props: { metodo: 'copiar', permiso: kind } });
    setTimeout(() => setCopied(null), 2000);
  }

  async function showQr() {
    setQr(await QRCode.toDataURL(editorUrl, { margin: 1, width: 260 }));
    track({ name: 'link_compartido', props: { metodo: 'qr', permiso: 'editor' } });
  }

  return (
    <section className="space-y-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="text-lg font-semibold">¿Querés que tus amigos también puedan cargar gastos?</p>
        <p className="mt-1 text-stone-600">Mandales este link.</p>
        <button onClick={share} className="mt-4 w-full rounded-xl bg-marca py-4 text-lg font-semibold text-white active:scale-[0.98]">
          Compartir link
        </button>
        <div className="mt-3 flex gap-3">
          <button onClick={() => copy('editor')} className="flex-1 rounded-xl border border-stone-300 py-3 font-medium">
            {copied === 'editor' ? '¡Copiado!' : 'Copiar'}
          </button>
          <button onClick={showQr} className="flex-1 rounded-xl border border-stone-300 py-3 font-medium">
            Mostrar QR
          </button>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="Código QR para entrar al grupo" className="mx-auto mt-4 rounded-lg" width={260} height={260} />
        )}
      </div>

      {viewerToken && (
        <div className="px-1">
          <p className="text-sm text-stone-700">¿Preferís que solo puedan ver lo que cargás?</p>
          <button onClick={() => copy('viewer')} className="mt-1 text-sm font-medium text-marca underline">
            {copied === 'viewer' ? '¡Copiado!' : 'Copiá este otro link.'}
          </button>
        </div>
      )}

      {onSkip && (
        <button onClick={onSkip} className="w-full text-center text-sm text-stone-400">
          Si vas a cargar todo vos, podés saltear este paso.
        </button>
      )}
    </section>
  );
}
