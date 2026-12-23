import { formatMoney } from '../calc/money';
import type { Currency } from '../calc/types';

/** Lo que devuelve la base para cada aviso (ver claim_notifications). */
export type PushPayload =
  | { kind: 'gasto_nuevo'; group_id: string; group_name: string; emoji: string; actor_name: string;
      description: string; amount_cents: number; currency: Currency; installments?: number | null }
  | { kind: 'grupo_finalizado'; group_id: string; group_name: string; emoji: string;
      pays: Debt[]; gets: Debt[] }
  | { kind: 'recordatorio_deuda'; group_id: string; group_name: string; emoji: string;
      to_name: string; amount_cents: number; currency: Currency };

interface Debt { name: string; amount_cents: number; currency: Currency }

export interface PushMessage { title: string; body: string; url: string; tag: string }

const money = (d: { amount_cents: number; currency: Currency }) => formatMoney(d.amount_cents, d.currency);

function list(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
}

/** Arma el texto del aviso, en castellano y sin datos de más. */
export function buildMessage(p: PushPayload): PushMessage {
  const title = `${p.emoji ? `${p.emoji} ` : ''}${p.group_name}`;
  const url = `/g/${p.group_id}`;
  const tag = `grupo-${p.group_id}`;
  switch (p.kind) {
    case 'gasto_nuevo':
      return { title, url, tag, body: `${p.actor_name} cargó "${p.description}": ${money(p)}${p.installments ? ` en ${p.installments} cuotas` : ''}` };
    case 'grupo_finalizado': {
      let body: string;
      if (p.pays.length > 0) body = `Se finalizó el grupo: tenés que pagarle ${list(p.pays.map((d) => `${money(d)} a ${d.name}`))}.`;
      else if (p.gets.length > 0) body = `Se finalizó el grupo: te tienen que pagar ${list(p.gets.map((d) => `${d.name} ${money(d)}`))}.`;
      else body = 'Se finalizó el grupo. Estás al día: no le debés nada a nadie.';
      return { title, url, tag, body };
    }
    case 'recordatorio_deuda':
      return { title, url, tag: `recordatorio-${p.group_id}`,
        body: `Te quedó pendiente pagarle ${money(p)} a ${p.to_name}. Cuando lo hagas, marcalo como pagado.` };
  }
}
