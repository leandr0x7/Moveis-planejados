/**
 * Clientes do marceneiro e etapas do funil de vendas.
 *
 * Os clientes só existem com o Supabase configurado (guardam telefone e
 * histórico de projetos). Sem ele, o nome do cliente continua sendo um campo
 * de texto do projeto, como antes.
 */
import { isSupabaseConfigured, supabase } from './supabaseClient';

export type ProjectStage = 'rascunho' | 'enviado' | 'negociando' | 'fechado' | 'perdido';

export const STAGES: { id: ProjectStage; label: string; badge: string }[] = [
  { id: 'rascunho', label: 'Rascunho', badge: 'bg-slate-100 text-slate-600' },
  { id: 'enviado', label: 'Enviado', badge: 'bg-blue-100 text-blue-700' },
  { id: 'negociando', label: 'Negociando', badge: 'bg-amber-100 text-amber-700' },
  { id: 'fechado', label: 'Fechado', badge: 'bg-emerald-100 text-emerald-700' },
  { id: 'perdido', label: 'Perdido', badge: 'bg-red-100 text-red-700' },
];

/** Venda encerrada: o valor combinado não muda sozinho quando o catálogo muda. */
export function isSettled(stage: ProjectStage | null): boolean {
  return stage === 'fechado' || stage === 'perdido';
}

export function isStage(value: unknown): value is ProjectStage {
  return STAGES.some((stage) => stage.id === value);
}

export interface ClientRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
}

export type ClientInput = Omit<ClientRecord, 'id'>;

function db() {
  if (!isSupabaseConfigured || !supabase) throw new Error('Clientes só funcionam com a conta conectada.');
  return supabase;
}

export async function listClients(): Promise<ClientRecord[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.from('clients').select('id, name, phone, email, notes').order('name');
  // Tabela ainda não criada (fase7.sql): a tela segue sem clientes cadastrados.
  if (error) return [];
  return (data ?? []) as ClientRecord[];
}

async function ownerId(): Promise<string> {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new Error('Sessão expirada. Entre novamente.');
  // Convidado de equipe grava no nome do dono (a regra do banco exige).
  const { data: owner } = await db().rpc('effective_owner', { p_user: data.user.id });
  return (owner as string | null) ?? data.user.id;
}

export async function createClientRecord(input: ClientInput): Promise<ClientRecord> {
  const { data, error } = await db()
    .from('clients')
    .insert({ ...input, name: input.name.trim(), user_id: await ownerId() })
    .select('id, name, phone, email, notes')
    .single();
  if (error) throw new Error(error.message);
  return data as ClientRecord;
}

export async function updateClientRecord(id: string, input: ClientInput): Promise<void> {
  const { error } = await db().from('clients').update({ ...input, name: input.name.trim() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteClientRecord(id: string): Promise<void> {
  const { error } = await db().from('clients').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
