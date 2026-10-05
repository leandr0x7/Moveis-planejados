// Edge Function: imagem realista do ambiente com o Gemini.
//
// Publicar (o secret é o único passo manual):
//   supabase secrets set GEMINI_API_KEY=...
//   supabase functions deploy renderizar-ambiente
//
// Segurança:
//   - verify_jwt ligado: só usuário logado chama.
//   - cota diária por usuário (tabela ai_usage, fase5.sql), reservada ANTES de
//     chamar o Gemini e devolvida se a IA falhar. Cada imagem custa dinheiro
//     da chave e o cadastro é aberto.
//   - o prompt é montado aqui (prompts.ts); o navegador só manda campos
//     estruturados, nunca texto livre para o modelo.
//   - tamanho da imagem e tipo de arquivo validados.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  ASPECTS,
  RENDER_MODES,
  RENDER_STYLES,
  buildPrompt,
  sanitizeNote,
} from './prompts.ts';
import type { Aspect, RenderMode, RenderStyle } from './prompts.ts';

const MODEL = Deno.env.get('GEMINI_IMAGE_MODEL') ?? 'gemini-3.1-flash-image';

/** ~4,5 MB de imagem em base64. O navegador reduz antes de enviar. */
const MAX_BASE64_LENGTH = 6_000_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ROOMS = ['', 'sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'];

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

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '';
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiKey) return json({ error: 'A IA de imagem ainda não foi configurada.', code: 'not_configured' }, 503);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Servidor mal configurado.' }, 500);

  // Quem está chamando?
  // O JWT vai explícito para `getUser`: o cliente do servidor não guarda sessão.
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const userClient = createClient(supabaseUrl, anonKey);
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'Entre na sua conta para gerar imagens.' }, 401);
  const userId = userData.user.id;

  // Entrada
  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Corpo inválido.' }, 400);
  }

  const mode = payload.mode as RenderMode;
  const style = payload.style as RenderStyle;
  const aspect = payload.aspect as Aspect;
  const mimeType = text(payload.mimeType, 30);
  const image = typeof payload.image === 'string' ? payload.image : '';
  const room = text(payload.room, 20);

  if (!RENDER_MODES.includes(mode) || !RENDER_STYLES.includes(style) || !ASPECTS.includes(aspect)) {
    return json({ error: 'Parâmetros inválidos.' }, 400);
  }
  if (!ALLOWED_MIME.includes(mimeType) || !ROOMS.includes(room)) {
    return json({ error: 'Tipo de imagem ou ambiente inválido.' }, 400);
  }
  if (image.length < 1000 || image.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) {
    return json({ error: 'Imagem inválida ou grande demais.' }, 400);
  }

  const prompt = buildPrompt({
    mode,
    style,
    room,
    furniture: text(payload.furniture, 600) || 'a custom-built planned furniture piece',
    note: sanitizeNote(payload.note),
  });

  // Cota: reserva antes de gastar com a IA.
  const admin = createClient(supabaseUrl, serviceKey);
  const { data: remaining, error: quotaError } = await admin.rpc('consume_ai_render', { p_user: userId });
  if (quotaError) {
    if (quotaError.message.includes('ai_quota_exceeded')) {
      return json(
        { error: 'Você usou as imagens de IA de hoje no seu plano. A cota volta amanhã, ou assine um plano com mais cota.', code: 'quota' },
        429,
      );
    }
    return json({ error: 'Não foi possível verificar a cota.' }, 500);
  }

  async function refund() {
    await admin.rpc('refund_ai_render', { p_user: userId });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: image } }] }],
          generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } },
        }),
      },
    );

    if (!response.ok) {
      await refund();
      if (response.status === 429) {
        return json({ error: 'A IA está muito ocupada agora. Tente de novo em instantes.', code: 'busy' }, 503);
      }
      return json({ error: 'A IA não conseguiu gerar a imagem.', code: 'upstream' }, 502);
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };

    const part = data.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data);
    if (!part?.inlineData?.data) {
      await refund();
      const blocked = data.promptFeedback?.blockReason || /SAFETY|PROHIBITED/.test(data.candidates?.[0]?.finishReason ?? '');
      return json(
        {
          error: blocked
            ? 'A IA recusou esta imagem. Tente outra foto ou outro enquadramento.'
            : 'A IA não devolveu imagem. Tente de novo.',
          code: blocked ? 'blocked' : 'empty',
        },
        422,
      );
    }

    return json({
      image: part.inlineData.data,
      mimeType: part.inlineData.mimeType ?? 'image/png',
      remaining,
    });
  } catch {
    await refund();
    return json({ error: 'Falha de conexão com a IA.', code: 'network' }, 502);
  }
});
