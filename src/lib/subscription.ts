/**
 * Assinatura do usuário: qual plano está ativo, e o checkout para assinar ou
 * trocar de plano.
 *
 * A verdade sobre o plano mora no banco (`subscriptions`, gravada só pelo
 * webhook do Mercado Pago). Este arquivo só lê o que já está lá e chama as
 * Edge Functions que abrem/cancelam o checkout — nunca decide um plano
 * sozinho no navegador.
 */
import { PLAN_LIMITS } from './plans';
import type { PlanId, PlanLimits } from './plans';
import type { BillingPeriodMonths } from './plans';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export interface SubscriptionState {
  plan: PlanId;
  status: 'active' | 'pending' | 'paused' | 'canceled' | null;
  periodMonths: BillingPeriodMonths | null;
  currentPeriodEnd: string | null;
  /** true quando o usuário é convidado de equipe (não é dono da assinatura). */
  isTeamMember: boolean;
  limits: PlanLimits;
  /** Projetos já criados no teste grátis (apagar não devolve). `null` = ainda não se sabe: não mostrar número. */
  trialUsed: number | null;
  email: string | null;
}

export const GRATIS_SUBSCRIPTION: SubscriptionState = {
  plan: 'gratis',
  status: null,
  periodMonths: null,
  currentPeriodEnd: null,
  isTeamMember: false,
  limits: PLAN_LIMITS.gratis,
  trialUsed: null,
  email: null,
};

/**
 * Estado da assinatura do usuário logado. Sem Supabase configurado (modo
 * local) todo mundo fica no grátis — checkout e cota só existem com backend.
 */
export async function loadSubscription(): Promise<SubscriptionState> {
  if (!isSupabaseConfigured || !supabase) return GRATIS_SUBSCRIPTION;

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return GRATIS_SUBSCRIPTION;

  // Convite de equipe pendente com este e-mail? Vincula automaticamente ao logar.
  try {
    await supabase.rpc('accept_pending_workspace_invites');
  } catch {
    // Sem convite pendente ou função ainda não publicada: segue normalmente.
  }

  const { data: membership } = await supabase
    .from('workspace_members')
    .select('owner_id')
    .eq('member_user_id', auth.user.id)
    .eq('status', 'active')
    .maybeSingle();

  const billedTo = (membership?.owner_id as string | undefined) ?? auth.user.id;

  const { data } = await supabase
    .from('subscriptions')
    .select('plan, status, period_months, current_period_end')
    .eq('user_id', billedTo)
    .maybeSingle();

  const active =
    data?.status === 'active' && (!data.current_period_end || new Date(data.current_period_end as string) > new Date());
  const plan = (active && (data.plan as PlanId)) || 'gratis';

  const { data: trial, error: trialError } = await supabase
    .from('trial_usage')
    .select('projects_created')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  return {
    plan,
    status: (data?.status as SubscriptionState['status']) ?? null,
    periodMonths: (data?.period_months as BillingPeriodMonths | undefined) ?? null,
    currentPeriodEnd: (data?.current_period_end as string | null | undefined) ?? null,
    isTeamMember: Boolean(membership),
    limits: PLAN_LIMITS[plan],
    trialUsed: trialError ? null : ((trial?.projects_created as number | undefined) ?? 0),
    email: auth.user.email ?? null,
  };
}

/** Abre o checkout do Mercado Pago para o plano escolhido; devolve a URL para redirecionar. */
export async function startCheckout(plan: PlanId, periodMonths: BillingPeriodMonths): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Entre na sua conta para assinar um plano.');
  }
  const { data, error } = await supabase.functions.invoke('criar-assinatura', {
    body: { plan, periodMonths },
  });
  if (error || !data?.checkoutUrl) {
    throw new Error((data as { error?: string } | null)?.error ?? 'Não foi possível abrir o checkout agora.');
  }
  return data.checkoutUrl as string;
}

export async function cancelSubscription(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error } = await supabase.functions.invoke('cancelar-assinatura', { body: {} });
  if (error) throw new Error((data as { error?: string } | null)?.error ?? 'Não foi possível cancelar agora.');
}

// ---------------------------------------------------------------------------
// Equipe (plano Empresarial)
// ---------------------------------------------------------------------------

export interface TeamMember {
  id: string;
  invitedEmail: string;
  status: 'pending' | 'active';
}

export async function loadTeamMembers(): Promise<TeamMember[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data } = await supabase
    .from('workspace_members')
    .select('id, invited_email, status')
    .eq('owner_id', auth.user.id)
    .order('created_at', { ascending: true });
  return (data ?? []).map((row) => ({
    id: row.id as string,
    invitedEmail: row.invited_email as string,
    status: row.status as 'pending' | 'active',
  }));
}

export async function inviteTeamMember(email: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) throw new Error('Disponível só com a conta conectada.');
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sessão expirada. Entre novamente.');
  const { error } = await supabase
    .from('workspace_members')
    .insert({ owner_id: auth.user.id, invited_email: email.trim().toLowerCase() });
  if (error) throw new Error(error.message.includes('duplicate') ? 'Esse e-mail já foi convidado.' : error.message);
}

export async function removeTeamMember(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('workspace_members').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** Mensagem amigável para o erro `project_limit_reached` levantado pelo banco. */
export function isProjectLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('project_limit_reached') || message.includes('trial_limit_reached');
}
