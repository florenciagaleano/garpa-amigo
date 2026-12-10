'use client';

import { useEffect, useState } from 'react';
import { ensureSession, supabaseBrowser } from '@/lib/supabase/client';

interface Metrics {
  groups_per_day: { day: string; count: number }[];
  groups_total: number;
  groups_active: number;
  groups_active_7d: number;
  groups_finalized: number;
  avg_people: number;
  avg_expenses: number;
  expenses_total: number;
  users_total: number;
  users_7d: number;
  users_premium: number;
  groups_premium: number;
  by_link: number;
  by_link_created_group: number;
  push_subscribers: number;
}

/**
 * Panel interno con métricas. El permiso lo controla la base (admin_metrics
 * falla si la cuenta no es superadmin): conocer la URL no alcanza.
 */
export function AdminView() {
  const [m, setM] = useState<Metrics | null>(null);
  const [denied, setDenied] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const uid = await ensureSession();
      const { data, error } = await supabaseBrowser().rpc('admin_metrics');
      if (error) return setDenied(uid);
      setM(data as Metrics);
    })().catch(() => setDenied(''));
  }, []);

  if (denied !== null) {
    return (
      <div className="mt-16 space-y-3 text-center">
        <p className="text-lg font-medium">No tenés acceso a esta página.</p>
        {denied && <p className="break-all text-xs text-stone-400">Código de cuenta: {denied}</p>}
      </div>
    );
  }
  if (!m) return <p className="mt-16 text-center text-stone-500">Cargando…</p>;

  const max = Math.max(1, ...m.groups_per_day.map((d) => d.count));
  const viral = m.by_link > 0 ? Math.round((m.by_link_created_group / m.by_link) * 100) : 0;
  const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

  return (
    <div className="space-y-6 pb-10 pt-6">
      <h1 className="text-2xl font-semibold text-marca-oscuro">Panel</h1>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Grupos creados por día</h2>
          <span className="text-sm text-stone-500">últimos 30 días</span>
        </div>
        <div className="mt-4 flex h-32 items-end gap-[2px]" role="img"
          aria-label={`Grupos creados por día. Total en 30 días: ${m.groups_per_day.reduce((a, d) => a + d.count, 0)}`}>
          {m.groups_per_day.map((d) => (
            <div key={d.day} className="group relative flex h-full flex-1 items-end" title={`${fmtDay(d.day)}: ${d.count}`}>
              <div className="w-full rounded-t bg-marca group-hover:bg-marca-oscuro"
                style={{ height: d.count ? `${Math.max(4, (d.count / max) * 100)}%` : 0 }} />
              <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-stone-800 px-1.5 py-0.5 text-xs text-white group-hover:block">
                {fmtDay(d.day)}: {d.count}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between border-t border-stone-200 pt-1 text-xs text-stone-500">
          <span>{fmtDay(m.groups_per_day[0]!.day)}</span>
          <span>hoy</span>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Stat label="Grupos" value={m.groups_total} />
        <Stat label="Activos" value={m.groups_active} hint={`${m.groups_active_7d} con gastos esta semana`} />
        <Stat label="Finalizados" value={m.groups_finalized} />
        <Stat label="Gastos cargados" value={m.expenses_total} />
        <Stat label="Personas por grupo" value={m.avg_people} hint="promedio" />
        <Stat label="Gastos por grupo" value={m.avg_expenses} hint="promedio" />
        <Stat label="Usuarios" value={m.users_total} hint={`${m.users_7d} nuevos esta semana`} />
        <Stat label="Con avisos activados" value={m.push_subscribers} />
        <Stat label="Premium" value={m.users_premium} hint={`${m.groups_premium} grupos premium`} />
        <Stat label="Crecimiento viral" value={`${viral}%`}
          hint={`${m.by_link_created_group} de ${m.by_link} que entraron por un link crearon su grupo`} />
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}
