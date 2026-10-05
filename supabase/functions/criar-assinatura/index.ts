// Edge Function: abre o checkout de assinatura no Mercado Pago.
//
// O usuário escolhe plano + duração na tela; esta função confere o preço
// contra a tabela do servidor (nunca confia no valor que o navegador manda),
// cria a "preapproval" (assinatura recorrente) no Mercado Pago e devolve o
// link de pagamento (`init_point`) para o navegador redirecionar.
//
// Publicar:
//   supabase secrets set MP_ACCESS_TOKEN=...   (Suas integrações → Credenciais de produção, no painel do Mercado Pago)
//   supabase secrets set APP_URL=https://seu-dominio-ou-preview
//   supabase functions deploy criar-assinatura

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { isPeriodMonths, isPlanId, totalPriceBRL } from '../_shared/plans.ts';
import type { BillingPeriodMonths, PlanId } from '../_shared/plans.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

const PLAN_NAME: Record<PlanId, string> = { pro: 'Pro', empresarial: 'Empresarial' };

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const mpToken = Deno.env.get('MP_ACCESS_TOKEN');
  if (!mpToken) return json({ error: 'Pagamento ainda não configurado.', code: 'not_configured' }, 503);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) return json({ error: 'Servidor mal configurado.' }, 500);

  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await createClient(supabaseUrl, anonKey).auth.getUser(token);
  if (userError || !userData.user?.email) return json({ error: 'Entre na sua conta para assinar um plano.' }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Corpo inválido.' }, 400);
  }

  const plan = payload.plan;
  const periodMonths = payload.periodMonths;
  if (!isPlanId(plan) || !isPeriodMonths(periodMonths)) {
    return json({ error: 'Plano ou período inválido.' }, 400);
  }

  const amount = totalPriceBRL(plan, periodMonths as BillingPeriodMonths);
  const appUrl = Deno.env.get('APP_URL') ?? request.headers.get('origin') ?? '';
  const externalReference = `${userData.user.id}:${plan}:${periodMonths}`;

  try {
    const response = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${mpToken}` },
      body: JSON.stringify({
        reason: `Móveis Planejados — Plano ${PLAN_NAME[plan]} (${periodMonths} ${periodMonths === 1 ? 'mês' : 'meses'})`,
        external_reference: externalReference,
        payer_email: userData.user.email,
        back_url: appUrl ? `${appUrl}/?planos=ok` : undefined,
        auto_recurring: {
          frequency: periodMonths,
          frequency_type: 'months',
          transaction_amount: amount,
          currency_id: 'BRL',
        },
      }),
    });

    const data = (await response.json()) as { id?: string; init_point?: string; message?: string };
    if (!response.ok || !data.init_point) {
      return json({ error: data.message ?? 'O Mercado Pago recusou o checkout. Tente de novo.', code: 'upstream' }, 502);
    }

    return json({ checkoutUrl: data.init_point });
  } catch {
    return json({ error: 'Falha de conexão com o Mercado Pago.', code: 'network' }, 502);
  }
});
