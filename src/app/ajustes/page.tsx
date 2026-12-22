import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteData } from './DeleteData';

export const metadata: Metadata = { title: 'Ajustes', robots: { index: false } };

export default function Ajustes() {
  return (
    <div className="pt-8">
      <Link href="/grupos" className="text-sm text-marca">← Tus grupos</Link>
      <h1 className="mt-3 text-2xl font-semibold text-marca-oscuro">Ajustes</h1>
      <DeleteData />
    </div>
  );
}
