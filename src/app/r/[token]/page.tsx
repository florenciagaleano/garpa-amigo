import type { Metadata } from 'next';
import { SummaryView } from './SummaryView';

// Resumen de solo lectura: no se indexa ni se manda como referencia a otros sitios.
export const metadata: Metadata = {
  title: 'Resumen del grupo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function SummaryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SummaryView token={token} />;
}
