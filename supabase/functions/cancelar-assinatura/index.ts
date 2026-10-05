// Edge Function: cancela a assinatura do usuário logado no Mercado Pago e
// marca o registro local como cancelado. O plano continua valendo até o fim
// do período já pago (`current_period_end`); só não recobra no mês seguinte.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const mpToken = Deno.env.get('MP_ACCESS_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!mpToken || !supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Servidor mal configurado.' }, 500);

  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'Entre na sua conta.' }, 401);

  const { data: subscription } = await userClient
    .from('subscriptions')
    .select('mp_preapproval_id, status')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (!subscription?.mp_preapproval_id) return json({ error: 'Você não tem assinatura ativa.' }, 404);
  if (subscription.status === 'canceled') return json({ ok: true });

  const response = await fetch(`https://api.mercadopago.com/preapproval/${subscription.mp_preapproval_id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${mpToken}` },
    body: JSON.stringify({ status: 'cancelled' }),
  });
  if (!response.ok) return json({ error: 'O Mercado Pago não conseguiu cancelar agora. Tente de novo.' }, 502);

  const admin = createClient(supabaseUrl, serviceKey);
  const { error } = await admin
    .from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('user_id', userData.user.id);

  if (error) return json({ error: 'Cancelado no Mercado Pago, mas falhou salvar aqui. Fale com o suporte.' }, 500);
  return json({ ok: true });
});
