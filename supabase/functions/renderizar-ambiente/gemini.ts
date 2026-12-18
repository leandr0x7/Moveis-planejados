// Imagem realista pelo Gemini (Nano Banana). É o preferido; precisa de faturamento ativo na conta do Google.

import type { RenderResult } from './higgsfield.ts';

// Tenta na ordem: se um modelo recusa (sem cota, fora do ar), passa para o próximo.
const MODELS = [Deno.env.get('GEMINI_IMAGE_MODEL') ?? 'gemini-nano-banana-3', 'gemini-3.1-flash-image'];
const KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const geminiConfigured = () => KEY !== '';

export async function renderWithGemini(prompt: string, image: string, mimeType: string, aspect: string): Promise<RenderResult> {
  const fail = (status: number, code: string, error: string): RenderResult => ({ ok: false, status, code, error });
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: image } }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } },
  });

  // Pico momentâneo (429 por minuto, 500/503): espera e tenta de novo.
  // Cota zerada ("limit: 0", cota do dia) não passa esperando: vai direto ao próximo modelo.
  let response: Response | null = null;
  let semCota = false;
  let ocupado = false;
  tentativas: for (const model of [...new Set(MODELS)]) {
    for (const delay of [0, 2000, 5000]) {
      if (delay) await wait(delay);
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
        body,
      });
      if (response.ok) break tentativas;
      // O motivo real fica no log da função (Supabase > Edge Functions > Logs).
      const reason = (await response.text()).slice(0, 600);
      console.error(`gemini ${model} ${response.status}: ${reason}`);
      const zerada = /limit: 0|PerDay|free_tier|billing/i.test(reason);
      semCota ||= zerada;
      ocupado ||= response.status === 429 && !zerada;
      if (![429, 500, 503].includes(response.status) || zerada) break;
    }
  }

  if (!response?.ok) {
    if (ocupado) return fail(503, 'busy', 'A IA atingiu o limite de uso por agora. Tente de novo daqui a alguns minutos.');
    if (semCota) {
      return fail(503, 'no_quota', 'A imagem realista está indisponível: a conta de IA do sistema não tem cota para gerar imagens. Avise o suporte.');
    }
    return fail(502, 'upstream', 'A IA não conseguiu gerar a imagem. Tente de novo.');
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const inline = data.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data)?.inlineData;
  if (inline?.data) return { ok: true, image: inline.data, mimeType: inline.mimeType ?? 'image/png' };

  const blocked = data.promptFeedback?.blockReason || /SAFETY|PROHIBITED/.test(data.candidates?.[0]?.finishReason ?? '');
  return blocked
    ? fail(422, 'blocked', 'A IA recusou esta imagem. Tente outra foto ou outro enquadramento.')
    : fail(422, 'empty', 'A IA não devolveu imagem. Tente de novo.');
}
