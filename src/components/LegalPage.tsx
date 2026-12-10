import Link from 'next/link';
import type { ReactNode } from 'react';

/** Mail de contacto para pedidos de datos y reclamos (se carga en Netlify). */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export function Contact() {
  return CONTACT_EMAIL ? (
    <>escribinos a <a href={`mailto:${CONTACT_EMAIL}`} className="text-marca underline">{CONTACT_EMAIL}</a></>
  ) : (
    <>escribile a Flor por el mismo medio por el que te llegó la app</>
  );
}

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="pt-8 pb-4 leading-relaxed text-stone-700 [&_b]:text-tinta [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-marca-oscuro [&_li]:mt-1 [&_p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <Link href="/?inicio" className="text-sm text-marca">← Garpa Amigo</Link>
      <h1 className="mt-3 text-2xl font-semibold text-marca-oscuro">{title}</h1>
      <p className="text-sm text-stone-500">Última actualización: {updated}</p>
      {children}
    </article>
  );
}
