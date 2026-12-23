'use client';

import type { Category, Currency, SplitType, Transfer } from '../calc/types';
import type { InstallmentExpenseRow } from './installments-view';
import type { BalanceRow, TotalRow } from '../calc/balances';
import { ensureSession, supabaseBrowser } from '../supabase/client';
import type { ExpensePayload } from './expense-form';
import type { ReportExpense } from './report';

/** Acceso a datos del grupo. Todo pasa por las reglas RLS de la base. */

export type Role = 'owner' | 'editor' | 'viewer';
export type GroupType = 'viaje' | 'salida' | 'casa' | 'proyecto' | 'otro';

export interface Group {
  id: string; name: string; emoji: string; type: GroupType; status: 'activo' | 'finalizado';
  default_currency: Currency; share_contacts_with_viewers: boolean;
  start_date: string | null; end_date: string | null; finalized_at?: string | null;
}
export interface Participant { id: string; name: string; color: string | null; default_shares: number; sort_order: number; archived_at: string | null }
export interface Contact { participant_id: string; alias_cbu: string | null; email: string | null }
export interface ExpenseRow {
  id: string; description: string; category: Category | null; spent_on: string; currency: Currency;
  amount_cents: number; split_type: SplitType; created_at: string;
  expense_payers: { participant_id: string; amount_cents: number }[];
  installments?: number | null; first_installment_on?: string | null;
}
export interface ExpenseDetail extends ExpenseRow {
  expense_splits: { participant_id: string; input_value: number; owed_cents: number }[];
  created_by_participant: string | null; version: number;
  installments: number | null; first_installment_on: string | null;
}
export interface SettlementRow { id: string; from_participant: string; to_participant: string; currency: Currency; amount_cents: number; paid_on: string; note: string | null }
export interface HistoryRow { id: number; action: string; actor_participant: string | null; created_at: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }

export const PAGE_SIZE = 30;

function fail(error: { message: string } | null): never | void {
  if (error) throw new Error(friendly(error.message));
}

/** Traduce errores técnicos a algo entendible. */
export function friendly(msg: string): string {
  if (/fetch|network|Failed to/i.test(msg)) return 'No hay conexión. Probá de nuevo cuando tengas señal.';
  if (/duplicate key.*participants_group_name/i.test(msg)) return 'Ya hay una persona con ese nombre en el grupo.';
  if (/row-level security|permission denied/i.test(msg)) return 'No tenés permiso para hacer eso en este grupo.';
  return msg;
}

export async function myGroups() {
  const uid = await ensureSession();
  const { data, error } = await supabaseBrowser()
    .from('group_members')
    .select('role, participant_id, groups(id, name, emoji, type, status, created_at)')
    .eq('user_id', uid);
  fail(error);
  type Row = { role: Role; groups: (Group & { created_at: string }) | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.groups)
    .map((r) => ({ ...r.groups!, role: r.role }))
    .sort((a, b) => (a.status === b.status ? b.created_at.localeCompare(a.created_at) : a.status === 'activo' ? -1 : 1));
}

export async function createGroup(input: {
  name: string; type: GroupType; emoji: string; currency: Currency; participants: string[]; myName: string;
}): Promise<string> {
  await ensureSession();
  const { data, error } = await supabaseBrowser().rpc('create_group', {
    p_name: input.name, p_type: input.type, p_emoji: input.emoji, p_default_currency: input.currency,
    p_participants: input.participants, p_my_name: input.myName,
  });
  fail(error);
  return data as string;
}

export async function loadGroupBundle(groupId: string) {
  const uid = await ensureSession();
  const sb = supabaseBrowser();
  const [g, p, m, c, l, b, t] = await Promise.all([
    sb.from('groups').select('id, name, emoji, type, status, default_currency, share_contacts_with_viewers, start_date, end_date, finalized_at').eq('id', groupId).maybeSingle(),
    sb.from('participants').select('id, name, color, default_shares, sort_order, archived_at').eq('group_id', groupId).order('sort_order').order('created_at'),
    sb.from('group_members').select('role, participant_id').eq('group_id', groupId).eq('user_id', uid).maybeSingle(),
    sb.from('participant_contacts').select('participant_id, alias_cbu, email'),
    sb.from('share_links').select('kind, token').eq('group_id', groupId).is('revoked_at', null),
    sb.rpc('group_balances', { gid: groupId }),
    sb.rpc('group_totals', { gid: groupId }),
  ]);
  for (const r of [g, p, m, b, t]) fail(r.error);
  const participants = (p.data ?? []) as Participant[];
  const ids = new Set(participants.map((x) => x.id));
  return {
    group: g.data as Group | null,
    participants,
    me: m.data as { role: Role; participant_id: string | null } | null,
    contacts: ((c.data ?? []) as Contact[]).filter((x) => ids.has(x.participant_id)),
    links: (l.data ?? []) as { kind: 'editor' | 'viewer' | 'resumen'; token: string }[],
    balanceRows: (b.data ?? []) as BalanceRow[],
    totalRows: (t.data ?? []) as TotalRow[],
  };
}

export async function loadExpenses(groupId: string, page: number, currency?: Currency) {
  const from = page * PAGE_SIZE;
  await ensureSession();
  let q = supabaseBrowser()
    .from('expenses')
    .select('id, description, category, spent_on, currency, amount_cents, split_type, created_at, installments, first_installment_on, expense_payers(participant_id, amount_cents)')
    .eq('group_id', groupId)
    .is('deleted_at', null);
  if (currency) q = q.eq('currency', currency);
  const { data, error } = await q
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  fail(error);
  return (data ?? []) as ExpenseRow[];
}

/** Ajustes del grupo (solo quien lo creó; la base lo controla con RLS). */
export async function updateGroup(groupId: string, fields: Partial<Pick<Group,
  'name' | 'emoji' | 'type' | 'default_currency' | 'share_contacts_with_viewers' | 'start_date' | 'end_date'>>) {
  const { error } = await supabaseBrowser().from('groups').update(fields).eq('id', groupId);
  fail(error);
}

export interface FinalTransfer {
  id: string; from_participant: string; to_participant: string; currency: Currency; amount_cents: number;
  status: 'pendiente' | 'pagada'; paid_at: string | null;
}

export async function loadFinalTransfers(groupId: string) {
  await ensureSession();
  const { data, error } = await supabaseBrowser()
    .from('final_transfers')
    .select('id, from_participant, to_participant, currency, amount_cents, status, paid_at')
    .eq('group_id', groupId)
    .order('currency').order('amount_cents', { ascending: false });
  fail(error);
  return (data ?? []) as FinalTransfer[];
}

/** Finaliza con las transferencias mínimas; la base verifica que salden todo. */
export async function finalizeGroup(groupId: string, transfers: Transfer[]) {
  const { error } = await supabaseBrowser().rpc('finalize_group', {
    p_group: groupId,
    p_transfers: transfers.map((t) => ({ from: t.fromId, to: t.toId, currency: t.currency, amount_cents: t.amountCents })),
  });
  fail(error);
}

export async function reopenGroup(groupId: string) {
  const { error } = await supabaseBrowser().rpc('reopen_group', { p_group: groupId });
  fail(error);
}

export async function markFinalTransfer(id: string, paid: boolean) {
  const { error } = await supabaseBrowser().rpc('mark_final_transfer', { p_id: id, p_paid: paid });
  fail(error);
}

/** Gastos en cuotas del grupo (para "Hoy" y "Falta vencer" en Saldos). */
export async function loadInstallmentExpenses(groupId: string) {
  await ensureSession();
  const { data, error } = await supabaseBrowser()
    .from('expenses')
    .select('id, currency, amount_cents, installments, first_installment_on, payers:expense_payers(participant_id, amount_cents), splits:expense_splits(participant_id, owed_cents)')
    .eq('group_id', groupId)
    .is('deleted_at', null)
    .not('installments', 'is', null)
    .limit(1000);
  fail(error);
  return (data ?? []) as unknown as InstallmentExpenseRow[];
}

/** Todos los gastos con quién pagó y cómo se dividió, para exportar. */
export async function loadExpensesForExport(groupId: string) {
  await ensureSession();
  const all: ReportExpense[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseBrowser()
      .from('expenses')
      .select('spent_on, description, category, currency, amount_cents, installments, first_installment_on, payers:expense_payers(participant_id, amount_cents), splits:expense_splits(participant_id, owed_cents)')
      .eq('group_id', groupId)
      .is('deleted_at', null)
      .order('spent_on').order('created_at')
      .range(from, from + 999);
    fail(error);
    all.push(...((data ?? []) as unknown as ReportExpense[]));
    if (!data || data.length < 1000) return all;
  }
}

/** Resumen público del link /r/[token] (no necesita sesión). */
export async function loadPublicSummary(token: string) {
  const { data, error } = await supabaseBrowser().rpc('group_summary', { p_token: token });
  fail(error);
  return data as PublicSummary | null;
}

export interface PublicSummary {
  group: { name: string; emoji: string; status: 'activo' | 'finalizado'; start_date: string | null; end_date: string | null; finalized_at: string | null };
  participants: { id: string; name: string; color: string | null; alias: string | null }[];
  balances: BalanceRow[];
  totals: TotalRow[];
  transfers: { from: string; to: string; currency: Currency; amount_cents: number; status: 'pendiente' | 'pagada' }[];
}

export async function loadSettlements(groupId: string) {
  await ensureSession();
  const { data, error } = await supabaseBrowser()
    .from('settlements')
    .select('id, from_participant, to_participant, currency, amount_cents, paid_on, note')
    .eq('group_id', groupId)
    .is('deleted_at', null)
    .order('paid_on', { ascending: false });
  fail(error);
  return (data ?? []) as SettlementRow[];
}

export async function loadExpenseDetail(expenseId: string) {
  const sb = supabaseBrowser();
  const [e, h] = await Promise.all([
    sb.from('expenses')
      .select('id, description, category, spent_on, currency, amount_cents, split_type, created_at, version, created_by_participant, deleted_at, installments, first_installment_on, expense_payers(participant_id, amount_cents), expense_splits(participant_id, input_value, owed_cents)')
      .eq('id', expenseId).maybeSingle(),
    sb.from('audit_log').select('id, action, actor_participant, created_at, before, after')
      .eq('entity_id', expenseId).order('created_at', { ascending: false }).limit(50),
  ]);
  fail(e.error);
  fail(h.error);
  return { expense: e.data as (ExpenseDetail & { deleted_at: string | null }) | null, history: (h.data ?? []) as HistoryRow[] };
}

export async function saveExpense(payload: ExpensePayload) {
  const { error } = await supabaseBrowser().rpc('save_expense', { p: payload });
  fail(error);
}

export async function setExpenseDeleted(expenseId: string, deleted: boolean) {
  const { error } = await supabaseBrowser().rpc('set_expense_deleted', { p_expense: expenseId, p_deleted: deleted });
  fail(error);
}

export async function addParticipant(groupId: string, name: string, sortOrder: number) {
  const { data, error } = await supabaseBrowser()
    .from('participants').insert({ group_id: groupId, name: name.trim(), sort_order: sortOrder }).select('id').single();
  fail(error);
  return (data as { id: string }).id;
}

export async function updateParticipant(id: string, fields: { name?: string; default_shares?: number; archived_at?: string | null }) {
  const { error } = await supabaseBrowser().from('participants').update(fields).eq('id', id);
  fail(error);
}

export async function saveContact(participantId: string, aliasCbu: string, email: string) {
  const sb = supabaseBrowser();
  const fields = { alias_cbu: aliasCbu.trim() || null, email: email.trim() || null };
  const { data, error } = await sb.from('participant_contacts')
    .update({ ...fields, updated_at: new Date().toISOString() }).eq('participant_id', participantId).select('participant_id');
  fail(error);
  if (!data || data.length === 0) {
    const ins = await sb.from('participant_contacts').insert({ participant_id: participantId, ...fields });
    fail(ins.error);
  }
}

export async function claimParticipant(groupId: string, participantId: string | null) {
  const { error } = await supabaseBrowser().rpc('claim_participant', { p_group: groupId, p_participant: participantId });
  fail(error);
}

export async function addSettlement(s: {
  id: string; groupId: string; from: string; to: string; currency: Currency; amountCents: number; paidOn: string; note?: string;
}) {
  const uid = await ensureSession();
  const { error } = await supabaseBrowser().from('settlements').insert({
    id: s.id, group_id: s.groupId, from_participant: s.from, to_participant: s.to, currency: s.currency,
    amount_cents: s.amountCents, paid_on: s.paidOn, note: s.note?.trim() || null, created_by_user: uid,
  });
  fail(error);
}

export async function deleteSettlement(id: string) {
  const { error } = await supabaseBrowser().from('settlements').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  fail(error);
}

/** Avisa cuando otra persona cambia algo en el grupo (Supabase Realtime). */
export function subscribeToGroup(groupId: string, onChange: () => void) {
  const sb = supabaseBrowser();
  let channel: ReturnType<typeof sb.channel> | undefined;
  let cancelled = false;
  // Primero la sesión: si nos suscribimos sin el token de la persona, Supabase
  // filtra todo por RLS y no llega ningún aviso.
  void (async () => {
    await ensureSession();
    const { data } = await sb.auth.getSession();
    if (data.session) await sb.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = openGroupChannel(sb, groupId, onChange);
  })().catch((e: Error) => console.warn('[tiempo real]', e.message));
  return () => {
    cancelled = true;
    if (channel) void sb.removeChannel(channel);
  };
}

function openGroupChannel(sb: ReturnType<typeof supabaseBrowser>, groupId: string, onChange: () => void) {
  const filter = `group_id=eq.${groupId}`;
  return sb
    .channel(`grupo-${groupId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'participants', filter }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'final_transfers', filter }, onChange)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${groupId}` }, onChange)
    .subscribe((status, err) => {
      if (status !== 'SUBSCRIBED') console.warn('[tiempo real]', status, err?.message ?? '');
      else console.info('[tiempo real] conectado');
    });
}
