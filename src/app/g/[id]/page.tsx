import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GroupView } from './GroupView';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<p className="mt-16 text-center text-stone-500">Cargando…</p>}>
      <GroupView groupId={id} />
    </Suspense>
  );
}
