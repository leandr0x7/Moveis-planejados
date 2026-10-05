/**
 * Agenda da obra e financeiro por projeto (tabelas da fase7.sql).
 *
 * Tudo aqui exige o Supabase configurado e o usuário logado. Se as tabelas
 * ainda não existem, as funções lançam `OpsUnavailableError` e a tela mostra
 * como ativar, em vez de quebrar.
 */
import { isSupabaseConfigured, supabase } from './supabaseClient';

export class OpsUnavailableError extends Error {
  constructor() {
    super('Este recurso ainda não foi ativado no banco (rode supabase/fase7.sql).');
  }
}

export type EventKind = 'visita' | 'medicao' | 'corte' | 'montagem' | 'entrega' | 'outro';

export const EVENT_KINDS: { id: EventKind; label: string }[] = [
  { id: 'visita', label: 'Visita' },
  { id: 'medicao', label: 'Medição' },
  { id: 'corte', label: 'Corte' },
  { id: 'montagem', label: 'Montagem' },
  { id: 'entrega', label: 'Entrega' },
  { id: 'outro', label: 'Outro' },
];

export interface ProjectEvent {
  id: string;
  projectId: string;
  kind: EventKind;
  title: string;
  date: string;
  notes: string;
  done: boolean;
}

export type PaymentKind = 'receita' | 'custo';

export interface ProjectPayment {
  id: string;
  projectId: string;
  kind: PaymentKind;
  description: string;
  amount: number;
  dueDate: string | null;
  paid: boolean;
}

function db() {
  if (!isSupabaseConfigured || !supabase) throw new Error('Disponível só com a conta conectada.');
  return supabase;
}

async function userId(): Promise<string> {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new Error('Sessão expirada. Entre novamente.');
  return data.user.id;
}

/** Erro de "tabela não existe" do PostgREST vira a mensagem de ativação. */
function fail(error: { message: string }): never {
  if (/relation|schema cache|does not exist/i.test(error.message)) throw new OpsUnavailableError();
  throw new Error(error.message);
}

// --------------------------- agenda ---------------------------------------

function toEvent(row: Record<string, unknown>): ProjectEvent {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    kind: row.kind as EventKind,
    title: (row.title as string) ?? '',
    date: row.event_date as string,
    notes: (row.notes as string) ?? '',
    done: Boolean(row.done),
  };
}

export async function listEvents(): Promise<ProjectEvent[]> {
  const { data, error } = await db().from('project_events').select('*').order('event_date');
  if (error) fail(error);
  return (data ?? []).map(toEvent);
}

export async function addEvent(input: Omit<ProjectEvent, 'id' | 'done'>): Promise<void> {
  const { error } = await db().from('project_events').insert({
    project_id: input.projectId,
    user_id: await userId(),
    kind: input.kind,
    title: input.title.trim(),
    event_date: input.date,
    notes: input.notes.trim(),
  });
  if (error) fail(error);
}

export async function setEventDone(id: string, done: boolean): Promise<void> {
  const { error } = await db().from('project_events').update({ done }).eq('id', id);
  if (error) fail(error);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await db().from('project_events').delete().eq('id', id);
  if (error) fail(error);
}

// --------------------------- financeiro -----------------------------------

function toPayment(row: Record<string, unknown>): ProjectPayment {
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    kind: row.kind as PaymentKind,
    description: (row.description as string) ?? '',
    amount: Number(row.amount),
    dueDate: (row.due_date as string | null) ?? null,
    paid: Boolean(row.paid),
  };
}

export async function listPayments(): Promise<ProjectPayment[]> {
  const { data, error } = await db().from('project_payments').select('*').order('created_at');
  if (error) fail(error);
  return (data ?? []).map(toPayment);
}

export async function addPayment(input: Omit<ProjectPayment, 'id'>): Promise<void> {
  const { error } = await db().from('project_payments').insert({
    project_id: input.projectId,
    user_id: await userId(),
    kind: input.kind,
    description: input.description.trim(),
    amount: Math.round(input.amount * 100) / 100,
    due_date: input.dueDate,
    paid: input.paid,
  });
  if (error) fail(error);
}

export async function setPaymentPaid(id: string, paid: boolean): Promise<void> {
  const { error } = await db().from('project_payments').update({ paid }).eq('id', id);
  if (error) fail(error);
}

export async function deletePayment(id: string): Promise<void> {
  const { error } = await db().from('project_payments').delete().eq('id', id);
  if (error) fail(error);
}
