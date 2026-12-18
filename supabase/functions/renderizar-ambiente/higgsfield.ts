// Imagem realista pela API da Higgsfield (https://docs.higgsfield.ai).
// Fluxo: pede URL de upload -> envia a foto -> cria o pedido -> consulta até terminar -> baixa a imagem.
// Secrets: HIGGSFIELD_KEY_ID, HIGGSFIELD_KEY_SECRET; opcional HIGGSFIELD_MODEL (padrão GPT Image 2.5 Flare, o mais realista dos testados) e HIGGSFIELD_QUALITY.

import { decodeBase64, encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { NEGATIVE_PROMPT } from './prompts.ts';

const API = 'https://api.higgsfield.ai';
const MODEL = Deno.env.get('HIGGSFIELD_MODEL') ?? 'marketing-studio/image/flare';
// Só para modelos com nível de qualidade (Marketing Studio, Grok): mais alto = mais caro e lento.
const QUALITY = Deno.env.get('HIGGSFIELD_QUALITY') ?? 'medium';
// A função do Supabase tem limite de tempo; acima disso o pedido é cancelado.
const TIMEOUT_MS = 110_000;

export type RenderResult =
  | { ok: true; image: string; mimeType: string }
  | { ok: false; status: number; code: string; error: string };

// Tolera o que costuma vir colado junto: espaços, aspas, quebra de linha, ou "id:segredo" num campo só.
const clean = (value: string | undefined) => (value ?? '').trim().replace(/^["']|["']$/g, '').trim();
function credentials(): [string, string] {
  const id = clean(Deno.env.get('HIGGSFIELD_KEY_ID'));
  const secret = clean(Deno.env.get('HIGGSFIELD_KEY_SECRET'));
  // A chave completa "id:segredo" colada em qualquer um dos dois campos.
  const full = [secret, id].find((value) => value.includes(':'));
  if (full) {
    const [left, ...rest] = full.split(':');
    return [left.trim(), rest.join(':').trim()];
  }
  return [id, secret];
}

export function higgsfieldConfigured(): boolean {
  const [id, secret] = credentials();
  return Boolean(id && secret);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Os modelos da Higgsfield não aceitam 4:5 nem 5:4: usa o mais próximo.
const ASPECT_FIX: Record<string, string> = { '4:5': '3:4', '5:4': '4:3' };

export async function renderWithHiggsfield(prompt: string, imageBase64: string, mimeType: string, aspect: string): Promise<RenderResult> {
  const [keyId, keySecret] = credentials();
  const auth = { Authorization: `Key ${keyId}:${keySecret}` };
  const fail = (status: number, code: string, error: string): RenderResult => ({ ok: false, status, code, error });

  // A documentação ainda aceita os cabeçalhos antigos: se o atual der 401, tenta eles uma vez.
  let legacy = false;
  async function api(path: string, init: RequestInit = {}): Promise<Response> {
    const credentialHeaders = legacy ? { 'hf-api-key': keyId, 'hf-secret': keySecret } : auth;
    const response = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
      ...init,
      headers: { ...credentialHeaders, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
    if (response.status === 401 && !legacy) {
      legacy = true;
      return api(path, init);
    }
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      console.error(`higgsfield ${path} ${response.status} ${response.headers.get('x-correlation-id') ?? ''}: ${detail}`);
    }
    return response;
  }

  function fromStatus(status: number): RenderResult {
    if (status === 401) {
      // Só o formato, nunca o valor: ajuda a ver se o segredo veio trocado ou cortado.
      const shape = (v: string) => `${v.length} chars${v.includes(':') ? ', tem ":"' : ''}${/\s/.test(v) ? ', tem espaço' : ''}`;
      console.error(`higgsfield credenciais: id=${shape(keyId)} secret=${shape(keySecret)}`);
    }
    if (status === 401) return fail(503, 'not_configured', 'A IA de imagem está com a chave inválida. Avise o suporte.');
    if (status === 403) return fail(503, 'no_quota', 'A imagem realista está indisponível: a conta de IA do sistema está sem créditos. Avise o suporte.');
    if (status === 429) return fail(503, 'busy', 'A IA atingiu o limite de uso por agora. Tente de novo daqui a alguns minutos.');
    return fail(502, 'upstream', 'A IA não conseguiu gerar a imagem. Tente de novo.');
  }

  // 1-2. Sobe a foto: a API só recebe imagem por URL.
  const slot = await api('/files/generate-upload-url', { method: 'POST', body: JSON.stringify({ content_type: mimeType }) });
  if (!slot.ok) return fromStatus(slot.status);
  const { upload_url, public_url, upload_headers } = (await slot.json()) as {
    upload_url: string;
    public_url: string;
    upload_headers: Record<string, string>;
  };
  // Sem as credenciais: a URL de upload já é assinada.
  const put = await fetch(upload_url, { method: 'PUT', headers: upload_headers, body: decodeBase64(imageBase64) });
  if (!put.ok) {
    console.error(`higgsfield upload ${put.status}`);
    return fail(502, 'upstream', 'Não foi possível enviar a imagem para a IA. Tente de novo.');
  }

  // 3. Cria o pedido.
  const isQwen = MODEL.includes('qwen');
  const submit = await api(`/${MODEL}`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      prompt,
      image_urls: [public_url],
      resolution: isQwen ? '2k' : '1k',
      aspect_ratio: ASPECT_FIX[aspect] ?? aspect,
      // O prompt já é detalhado: sem "melhorar" o texto, o móvel fica como foi desenhado.
      ...(isQwen ? { prompt_extend: false, enable_thinking: false, negative_prompt: NEGATIVE_PROMPT } : { quality: QUALITY }),
      ...(MODEL.startsWith('marketing-studio') ? { enhance_prompt: false } : {}),
    }),
  });
  if (!submit.ok) return fromStatus(submit.status);
  const job = (await submit.json()) as { request_id: string; status_url: string; cancel_url?: string };

  // 4. Consulta: começa em 2 s e vai até 10 s entre consultas (recomendação da documentação).
  const deadline = Date.now() + TIMEOUT_MS;
  let delay = 2000;
  while (Date.now() < deadline) {
    await wait(delay + Math.random() * 500);
    delay = Math.min(delay * 1.5, 10_000);
    const check = await api(job.status_url);
    if (!check.ok) {
      if (check.status >= 500) continue;
      return fromStatus(check.status);
    }
    const state = (await check.json()) as { status: string; images?: { url: string }[]; error?: string };
    if (state.status === 'completed' && state.images?.[0]?.url) {
      // 5. Baixa a imagem pronta (a Higgsfield guarda por 7 dias; a tela recebe em base64 como no Gemini).
      const file = await fetch(state.images[0].url);
      if (!file.ok) return fail(502, 'upstream', 'A IA gerou a imagem, mas não foi possível baixá-la. Tente de novo.');
      return {
        ok: true,
        image: encodeBase64(new Uint8Array(await file.arrayBuffer())),
        mimeType: file.headers.get('content-type') ?? 'image/png',
      };
    }
    if (state.status === 'nsfw') {
      return fail(422, 'blocked', 'A IA recusou esta imagem. Tente outra foto ou outro enquadramento.');
    }
    if (state.status === 'failed' || state.status === 'canceled') {
      console.error(`higgsfield ${job.request_id} ${state.status}: ${state.error ?? ''}`);
      return fail(502, 'upstream', 'A IA não conseguiu gerar a imagem. Tente de novo.');
    }
  }

  // Passou do tempo: cancela se ainda estiver na fila (falhas e cancelados não são cobrados).
  if (job.cancel_url) await api(job.cancel_url, { method: 'POST' }).catch(() => undefined);
  return fail(504, 'timeout', 'A IA demorou demais para gerar a imagem. Tente de novo.');
}
