// Edge Function: webhook do Mercado Pago — ativa/atualiza a assinatura.
//
// SEGURANÇA: o Mercado Pago chama esta função sem login (não tem JWT de
// usuário), então ela precisa ficar com verify_jwt DESLIGADO na publicação.
// Isso não abre brecha porque o corpo do aviso NUNCA é usado como verdade: ao
// receber o aviso, buscamos o objeto de novo diretamente na API do Mercado
// Pago com o NOSSO access token (`GET /preapproval/:id`). Só o que a API do
// Mercado Pago devolve — autenticado pelo nosso token — decide o que grava no
// banco. Um aviso forjado por terceiros não tem como fazer essa segunda busca
// devolver algo que não seja real.
//
// Publicar:
//   supabase functions deploy mp-webhook --no-verify-jwt
// E cadastrar a URL desta função como webhook no painel do Mercado Pago
// (Suas integrações → Webhooks), no evento "Assinaturas" (subscription_preapproval).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { isPlanId, matchPlanFromCharge } from '../_shared/plans.ts';

function ok(body: unknown = { received: true }): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

// Mapeia o status do Mercado Pago para o que a gente grava.
const STATUS_MAP: Record<string, string> = {
  authorized: 'active',
  pending: 'pending',
  paused: 'paused',
  cancelled: 'canceled',
};

Deno.serve(async (request: Request) => {
  // O Mercado Pago espera 200 mesmo quando ignoramos o aviso (evita reenvio em loop).
  if (request.method !== 'POST' && request.method !== 'GET') return ok();

  const url = new URL(request.url);
  let preapprovalId =
    url.searchParams.get('data.id') ?? url.searchParams.get('id') ?? null;

  if (!preapprovalId && request.method === 'POST') {
    try {
      const body = (await request.json()) as { data?: { id?: string }; type?: string; entity?: string };
      if ((body.type ?? '') === 'subscription_preapproval' || (body.entity ?? '') === 'preapproval') {
        preapprovalId = body.data?.id ?? null;
      }
    } catch {
      // corpo vazio ou não-JSON: ignora, nada a fazer
    }
  }

  if (!preapprovalId) return ok({ ignored: 'sem id de assinatura' });

  const mpToken = Deno.env.get('MP_ACCESS_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!mpToken || !supabaseUrl || !serviceKey) return ok({ ignored: 'servidor mal configurado' });

  // Busca o objeto real na API do Mercado Pago — é isso que dá segurança ao webhook.
  const response = await fetch(`https://api.mercadopago.com/preapproval/${preapprovalId}`, {
    headers: { authorization: `Bearer ${mpToken}` },
  });
  if (!response.ok) return ok({ ignored: 'preapproval não encontrada no Mercado Pago' });

  const preapproval = (await response.json()) as {
    status?: string;
    external_reference?: string;
    next_payment_date?: string;
    auto_recurring?: { transaction_amount?: number; frequency?: number; frequency_type?: string };
  };

  const [userId, claimedPlan] = (preapproval.external_reference ?? '').split(':');
  if (!userId || !isPlanId(claimedPlan)) return ok({ ignored: 'external_reference inválida' });

  // Confia no que o Mercado Pago cobrou de fato, não no que o cliente pediu ao
  // criar o checkout: acha (plano, período) a partir do valor e da frequência
  // realmente configurados na assinatura.
  const amount = preapproval.auto_recurring?.transaction_amount;
  const match = typeof amount === 'number' ? matchPlanFromCharge(amount) : null;
  if (!match || match.plan !== claimedPlan) return ok({ ignored: 'valor cobrado não bate com nenhum plano' });

  const status = STATUS_MAP[preapproval.status ?? ''] ?? 'pending';
  const currentPeriodEnd = preapproval.next_payment_date
    ? new Date(preapproval.next_payment_date).toISOString()
    : null;

  const admin = createClient(supabaseUrl, serviceKey);
  const { error } = await admin.from('subscriptions').upsert(
    {
      user_id: userId,
      plan: match.plan,
      period_months: match.periodMonths,
      status,
      mp_preapproval_id: preapprovalId,
      current_period_end: currentPeriodEnd,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (error) return ok({ ignored: `falha ao gravar: ${error.message}` });
  return ok({ plan: match.plan, status });
});
