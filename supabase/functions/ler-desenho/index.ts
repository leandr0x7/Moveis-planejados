// Edge Function: lê o DESENHO de um closet/guarda-roupa/estante e devolve a
// estrutura em grade (colunas e células), que o sistema transforma em peças.
//
// A IA só descreve o que vê, em frações (largura de cada coluna, altura de cada
// célula). Medidas reais, peças, cortes e preços saem de código no navegador
// (`src/lib/gridCabinet.ts`): a IA não calcula nada que vire dinheiro.
//
// Segurança: só usuário logado (JWT conferido aqui), cota diária compartilhada
// com os textos de IA, prompt montado no servidor, imagem validada, e a resposta
// é normalizada contra listas e limites fechados.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const MODEL = Deno.env.get('GEMINI_TEXT_MODEL') ?? 'gemini-3.1-flash-lite';
const MAX_BASE64_LENGTH = 6_000_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const CELL_TYPES = ['nicho', 'cabide', 'gavetas', 'porta', 'vazio'];

const MAX_WALLS = 4;
const MAX_COLUMNS = 12;
const MAX_CELLS = 12;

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

const PROMPT =
  "You are a cabinetmaker's assistant. The image is a sketch or drawing of a built-in wardrobe, closet or shelving unit.\n" +
  'Extract its STRUCTURE as a grid, as seen from the front. Describe the unit as vertical COLUMNS from left to right ' +
  '(width as a fraction 0..1 of the whole unit; the fractions sum to 1). Each column is a vertical stack of CELLS from ' +
  'top to bottom (height as a fraction 0..1 of the column; the fractions sum to 1). Cell types: "nicho" (open shelf ' +
  'compartment), "cabide" (hanging rod compartment), "gavetas" (a block of drawers; give "count"), "porta" (a door ' +
  'covering the cell), "vazio". If a wide compartment spans several narrow ones, prefer the columns that run the full ' +
  'height. If the drawing is in perspective with several walls (for example L-shaped), return one wall per visible ' +
  'wall, left to right. Give a confidence from 0 to 1 and list in "unclear" anything you could not tell. Names in Brazilian Portuguese.';

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    walls: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          columns: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                width_fraction: { type: 'NUMBER' },
                cells: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      type: { type: 'STRING', enum: CELL_TYPES },
                      height_fraction: { type: 'NUMBER' },
                      count: { type: 'INTEGER' },
                    },
                    required: ['type', 'height_fraction'],
                  },
                },
              },
              required: ['width_fraction', 'cells'],
            },
          },
        },
        required: ['name', 'columns'],
      },
    },
    confidence: { type: 'NUMBER' },
    unclear: { type: 'STRING' },
  },
  required: ['walls', 'confidence'],
};

function fraction(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, 0.02), 1) : 0.02;
}

/** Ajusta as frações para somarem 1. */
function normalize(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  return values.map((value) => Math.round((value / total) * 10000) / 10000);
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '';
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'IA não configurada.', code: 'not_configured' }, 503);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Servidor mal configurado.' }, 500);

  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await createClient(supabaseUrl, anonKey).auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'Entre na sua conta para usar a IA.' }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Corpo inválido.' }, 400);
  }

  const mimeType = typeof payload.mimeType === 'string' ? payload.mimeType : '';
  const image = typeof payload.image === 'string' ? payload.image : '';
  if (!ALLOWED_MIME.includes(mimeType)) return json({ error: 'Use uma imagem JPG, PNG ou WebP.' }, 400);
  if (image.length < 1000 || image.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) {
    return json({ error: 'Imagem inválida ou grande demais.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { error: quotaError } = await admin.rpc('consume_ai_text', { p_user: userData.user.id });
  if (quotaError) {
    return quotaError.message.includes('ai_quota_exceeded')
      ? json({ error: 'Você atingiu o limite de leituras de hoje no seu plano. Volta amanhã, ou assine um plano com mais cota.', code: 'quota' }, 429)
      : json({ error: 'Não foi possível verificar a cota.' }, 500);
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: PROMPT }, { inlineData: { mimeType, data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.1, maxOutputTokens: 4000 },
      }),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, 600);
      console.error(`gemini ${MODEL} ${response.status}: ${reason}`);
      if (/limit: 0|free_tier|billing/i.test(reason)) {
        return json(
          { error: 'A leitura do desenho por IA está sem cota: a conta Gemini do sistema está no plano gratuito. Ative o faturamento na conta Google para usar a IA.', code: 'no_quota' },
          503,
        );
      }
      if (response.status === 429) {
        return json({ error: 'A IA atingiu o limite de uso por agora. Tente de novo daqui a alguns minutos.', code: 'busy' }, 503);
      }
      return json({ error: 'A IA não conseguiu ler o desenho.', code: 'upstream' }, 502);
    }

    const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('');
    let parsed: { walls?: unknown[]; confidence?: unknown; unclear?: unknown };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ error: 'A IA não devolveu uma leitura válida. Tente outra imagem.', code: 'empty' }, 502);
    }

    const walls = (Array.isArray(parsed.walls) ? parsed.walls : []).slice(0, MAX_WALLS).map((wall, wallIndex) => {
      const w = (wall ?? {}) as { name?: unknown; columns?: unknown[] };
      const columns = (Array.isArray(w.columns) ? w.columns : []).slice(0, MAX_COLUMNS).map((column) => {
        const c = (column ?? {}) as { width_fraction?: unknown; cells?: unknown[] };
        const cells = (Array.isArray(c.cells) ? c.cells : []).slice(0, MAX_CELLS).map((cell) => {
          const x = (cell ?? {}) as { type?: unknown; height_fraction?: unknown; count?: unknown };
          const type = CELL_TYPES.includes(x.type as string) ? (x.type as string) : 'nicho';
          const count = typeof x.count === 'number' && Number.isFinite(x.count) ? Math.min(Math.max(Math.round(x.count), 1), 12) : 1;
          return { type: type === 'vazio' ? 'nicho' : type, height_fraction: fraction(x.height_fraction), count };
        });
        const heights = normalize(cells.map((cell) => cell.height_fraction));
        return {
          width_fraction: fraction(c.width_fraction),
          cells: cells.map((cell, index) => ({ type: cell.type, height_fraction: heights[index], count: cell.count })),
        };
      });
      const widths = normalize(columns.map((column) => column.width_fraction));
      return {
        name: cleanText(w.name, 40) || `Parede ${wallIndex + 1}`,
        columns: columns
          .map((column, index) => ({ ...column, width_fraction: widths[index] }))
          .filter((column) => column.cells.length > 0),
      };
    }).filter((wall) => wall.columns.length > 0);

    if (walls.length === 0) return json({ error: 'Não achei um móvel nesse desenho. Tente uma imagem mais nítida.', code: 'empty' }, 422);

    const confidence = typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence) ? Math.min(Math.max(parsed.confidence, 0), 1) : 0.5;
    return json({ walls, confidence, unclear: cleanText(parsed.unclear, 400) });
  } catch {
    return json({ error: 'Falha de conexão com a IA.', code: 'network' }, 502);
  }
});
