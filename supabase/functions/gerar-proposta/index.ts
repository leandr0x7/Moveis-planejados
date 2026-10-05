// Edge Function: gera o texto de abertura da proposta com o Gemini.
//
// Usa o mesmo secret da imagem realista (GEMINI_API_KEY), então o usuário
// cadastra UMA chave só:
//   supabase secrets set GEMINI_API_KEY=...
//   supabase functions deploy gerar-proposta
//
// Só usuário LOGADO chama (a chave anônima do app é pública e passaria no
// verify_jwt, então o usuário é conferido aqui), com cota diária. O texto NÃO pode
// citar preço: o valor vem do orçamento, e a IA inventar um número na frente do
// cliente seria pior do que não ter texto.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const MODEL = Deno.env.get('GEMINI_TEXT_MODEL') ?? 'gemini-3.1-flash-lite';
const MAX_FIELD_LENGTH = 200;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function field(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\p{Cc}/gu, ' ').trim().slice(0, MAX_FIELD_LENGTH) : '';
}

const SYSTEM_PROMPT =
  'Você escreve o parágrafo de abertura da proposta comercial de uma marcenaria de móveis planejados, ' +
  'em português do Brasil. Tom caloroso, profissional e direto, em 2 a 4 frases (no máximo 90 palavras). ' +
  'Use SOMENTE os fatos fornecidos: não invente prazos, garantias, preços, marcas nem promessas. ' +
  'Nunca cite valores em dinheiro. Não use markdown nem emojis. Se houver nome do cliente, cumprimente-o. ' +
  'Se houver nome da marcenaria, assine com ele numa linha final.';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'IA não configurada.' }, 503);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Servidor mal configurado.' }, 500);

  // Quem está chamando? O JWT vai explícito: o cliente do servidor não guarda sessão.
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await createClient(supabaseUrl, anonKey).auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'Entre na sua conta para usar a IA.' }, 401);

  const admin = createClient(supabaseUrl, serviceKey);
  const { error: quotaError } = await admin.rpc('consume_ai_text', { p_user: userData.user.id });
  if (quotaError) {
    return quotaError.message.includes('ai_quota_exceeded')
      ? json({ error: 'Você atingiu o limite de textos de hoje no seu plano. Volta amanhã, ou assine um plano com mais cota.' }, 429)
      : json({ error: 'Não foi possível verificar a cota.' }, 500);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Corpo inválido.' }, 400);
  }

  const sceneTitles = Array.isArray(payload.sceneTitles)
    ? payload.sceneTitles.slice(0, 8).map(field).filter(Boolean)
    : [];

  const facts = [
    `Projeto: ${field(payload.projectName)}`,
    `Cliente: ${field(payload.clientName) || '(não informado)'}`,
    `Móvel: ${field(payload.furnitureTypeName)}`,
    `Medidas (L × A × P): ${field(payload.moduleLabel)}`,
    `Composição: ${field(payload.composition) || '(não informada)'}`,
    `Material principal: ${field(payload.materialName)}`,
    `Marcenaria: ${field(payload.businessName) || '(não informada)'}`,
    `Ambientes mostrados: ${sceneTitles.join(', ') || '(nenhum)'}`,
  ].join('\n');

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: `Fatos do projeto:\n${facts}` }] }],
          generationConfig: { maxOutputTokens: 1000, temperature: 0.7 },
        }),
      },
    );

    if (!response.ok) return json({ error: 'Falha ao consultar a IA.' }, 502);

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const result = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('\n')
      .trim();

    if (!result) return json({ error: 'A IA não devolveu texto.' }, 502);
    return json({ text: result });
  } catch {
    return json({ error: 'Falha de conexão com a IA.' }, 502);
  }
});
