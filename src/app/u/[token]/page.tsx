import type { Metadata } from 'next';
import { JoinFlow } from './JoinFlow';

// Los links de invitación no se indexan ni se mandan como referencia a otros sitios.
export const metadata: Metadata = {
  title: 'Te invitaron a un grupo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <JoinFlow token={token} />;
}
