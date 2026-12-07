import type { Metadata } from 'next';
import { GroupView } from './GroupView';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupView groupId={id} />;
}
