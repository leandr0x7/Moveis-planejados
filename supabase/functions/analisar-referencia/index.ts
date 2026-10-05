// Edge Function: cria o projeto a partir de uma imagem de referência (foto, desenho
// ou print) enviada pelo usuário. O Gemini olha a imagem e escolhe o modelo
// pronto mais parecido, estima as medidas e sugere acabamentos. O sistema NÃO
// desenha o móvel da imagem: ele monta o modelo escolhido, que o usuário ajusta.
//
// Segurança: só usuário logado (JWT conferido aqui), cota diária compartilhada com
// os textos de IA, prompt montado no servidor, imagem validada, e a resposta da
// IA é validada contra listas fechadas (nada que a IA escreva vira código ou SQL).

import { createClient } from 'jsr:@supabase/supabase-js@2';

const MODEL = Deno.env.get('GEMINI_TEXT_MODEL') ?? 'gemini-3.1-flash-lite';
const MAX_BASE64_LENGTH = 6_000_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const TYPE_IDS = ["armario_2_portas","guarda_roupa_correr","guarda_roupa_gavetas","balcao_cozinha","balcao_gaveta","modulo_aereo","estante_aberta","rack_tv","estante_portas","comoda_gavetas","criado_mudo","buffet_gavetas","guarda_roupa_3_portas","sapateira","armario_despensa","balcao_cooktop","painel_suspenso","aparador_sala","penteadeira","gabinete_banheiro","espelheira_banheiro","coluna_banheiro","mesa_escritorio","armario_escritorio","estante_escritorio","personalizado"];
const FINISH_IDS = ["branco","off_white","areia","cinza_claro","grafite","preto","verde_salvia","azul_petroleo","terracota","carvalho","amadeirado_claro","freijo","nogueira","cinza_madeira","cimento","bege","rosa_po","lilas","azul_claro","azul_marinho","verde_musgo","verde_escuro","mostarda","vinho","cafe","cinza_chumbo","pinus_claro","cumaru","ebano","marmore","granito","espelho"];
const HANDLES = ['barra', 'perfil', 'cava', 'botao', 'nenhum'];
const HANDLE_COLORS = ['preto', 'inox', 'dourado', 'cobre', 'branco'];
const PLINTHS = ['nenhum', 'recuado', 'pes'];

const TYPE_LINES = "armario_2_portas: Armário 2 portas — Caixa fechada com duas portas e prateleiras internas. (portas 2, gavetas 0; medida padrão 800x2100x560 mm)\nguarda_roupa_correr: Guarda-roupa de correr — Duas portas de correr em trilho, com divisória, varão e prateleiras. (portas 2, gavetas 0; medida padrão 2000x2400x600 mm)\nguarda_roupa_gavetas: Guarda-roupa com gavetas — Três portas em cima e três gavetas embaixo. (portas 3, gavetas 3; medida padrão 1500x2400x550 mm)\nbalcao_cozinha: Balcão de cozinha — Módulo baixo de cozinha com uma porta e prateleira. (portas 1, gavetas 0; medida padrão 800x870x560 mm)\nbalcao_gaveta: Balcão com gaveta — Uma gaveta larga em cima e duas portas embaixo. (portas 2, gavetas 1; medida padrão 1200x870x560 mm)\nmodulo_aereo: Módulo aéreo — Armário suspenso de cozinha, duas portas. (portas 2, gavetas 0; medida padrão 800x700x350 mm)\nestante_aberta: Estante aberta — Sem portas, com prateleiras distribuídas na altura. (portas 0, gavetas 0; medida padrão 900x1800x320 mm)\nrack_tv: Rack para TV — Móvel baixo e comprido, duas portas e prateleira. (portas 2, gavetas 0; medida padrão 1800x550x400 mm)\nestante_portas: Estante com portas — Nichos abertos em cima e duas portas embaixo. (portas 2, gavetas 0; medida padrão 1000x2000x350 mm)\ncomoda_gavetas: Cômoda 4 gavetas — Caixa com frentes de gaveta empilhadas. (portas 0, gavetas 4; medida padrão 800x800x500 mm)\ncriado_mudo: Criado-mudo — Duas gavetas, para o lado da cama. (portas 0, gavetas 2; medida padrão 450x500x400 mm)\nbuffet_gavetas: Buffet com gavetas — Três gavetas em cima e duas portas embaixo. (portas 2, gavetas 3; medida padrão 1600x850x450 mm)\nguarda_roupa_3_portas: Guarda-roupa 3 portas — Três portas altas, divisórias e prateleiras internas. (portas 3, gavetas 0; medida padrão 1500x2400x550 mm)\nsapateira: Sapateira — Módulo estreito com duas portas e muitas prateleiras para calçados. (portas 2, gavetas 0; medida padrão 800x1200x350 mm)\narmario_despensa: Armário despensa — Torre alta de cozinha com duas portas e prateleiras. (portas 2, gavetas 0; medida padrão 700x2100x560 mm)\nbalcao_cooktop: Balcão com gavetas — Balcão baixo só com gavetas grandes, ideal para o cooktop. (portas 0, gavetas 3; medida padrão 900x870x560 mm)\npainel_suspenso: Rack suspenso — Rack fixado na parede, sem pés, com duas portas. (portas 2, gavetas 0; medida padrão 1800x350x350 mm)\naparador_sala: Aparador — Duas gavetas em cima e duas portas embaixo, para a entrada ou sala. (portas 2, gavetas 2; medida padrão 1400x850x400 mm)\npenteadeira: Penteadeira — Bancada baixa com duas gavetas para maquiagem e acessórios. (portas 0, gavetas 2; medida padrão 1000x750x450 mm)\ngabinete_banheiro: Gabinete de banheiro — Gabinete para cuba com uma gaveta e duas portas. (portas 2, gavetas 1; medida padrão 800x600x480 mm)\nespelheira_banheiro: Espelheira — Armário de parede com portas de espelho, para cima da pia. (portas 2, gavetas 0; medida padrão 600x700x150 mm)\ncoluna_banheiro: Coluna de banheiro — Armário alto e estreito com portas embaixo e nichos em cima. (portas 2, gavetas 0; medida padrão 350x1600x300 mm)\nmesa_escritorio: Mesa com gavetas — Mesa de trabalho com três gavetas. (portas 0, gavetas 3; medida padrão 1200x750x600 mm)\narmario_escritorio: Armário de escritório — Armário alto com duas portas e prateleiras para pastas. (portas 2, gavetas 0; medida padrão 900x1800x450 mm)\nestante_escritorio: Estante de escritório — Nichos abertos em cima e duas portas embaixo, para livros e pastas. (portas 2, gavetas 0; medida padrão 1200x2100x350 mm)\npersonalizado: Personalizado — Comece vazio e adicione cada peça manualmente. (portas 0, gavetas 0; medida padrão 800x2100x560 mm)";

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

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.round(Math.min(Math.max(n, min), max));
}

function pick(value: unknown, allowed: string[], fallback: string): string {
  return typeof value === 'string' && allowed.includes(value) ? value : fallback;
}

const PROMPT =
  'You are a cabinetmaker assistant. The attached image is a photo, hand sketch, screenshot or catalog picture ' +
  'of a piece of built-in / planned furniture that a client wants. Choose the CLOSEST ready-made model from ' +
  'the list below, estimate realistic overall dimensions in millimetres (use visible cues such as doors, ' +
  'countertops, people or objects for scale; if there are none, use the model default), and suggest finishes. ' +
  'If the image is not furniture, choose "personalizado". Names must be in Brazilian Portuguese.\n\n' +
  'Models (id: name — description):\n' + TYPE_LINES + '\n\n' +
  'Finish ids: ' + FINISH_IDS.join(', ') + '. Use "espelho" only for a mirrored front. ' +
  'Handle styles: barra (bar), perfil (full-height profile), cava (integrated finger groove), botao (knob), nenhum (push-to-open). ' +
  'Handle colors: ' + HANDLE_COLORS.join(', ') + '. Plinth: nenhum, recuado (recessed dark plinth), pes (legs).';

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    furnitureType: { type: 'STRING', enum: TYPE_IDS },
    name: { type: 'STRING' },
    summary: { type: 'STRING' },
    width_mm: { type: 'INTEGER' },
    height_mm: { type: 'INTEGER' },
    depth_mm: { type: 'INTEGER' },
    structureFinish: { type: 'STRING', enum: FINISH_IDS },
    frontFinish: { type: 'STRING', enum: FINISH_IDS },
    handle: { type: 'STRING', enum: HANDLES },
    handleColor: { type: 'STRING', enum: HANDLE_COLORS },
    plinth: { type: 'STRING', enum: PLINTHS },
  },
  required: ['furnitureType', 'width_mm', 'height_mm', 'depth_mm', 'structureFinish', 'frontFinish', 'handle', 'handleColor', 'plinth'],
};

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
      ? json({ error: 'Você atingiu o limite de análises de hoje no seu plano. Volta amanhã, ou assine um plano com mais cota.', code: 'quota' }, 429)
      : json({ error: 'Não foi possível verificar a cota.' }, 500);
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: PROMPT }, { inlineData: { mimeType, data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.2, maxOutputTokens: 1000 },
      }),
    });
    if (!response.ok) return json({ error: 'A IA não conseguiu analisar a imagem.', code: 'upstream' }, 502);

    const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ error: 'A IA não devolveu uma sugestão válida. Tente outra imagem.', code: 'empty' }, 502);
    }

    const text = (value: unknown, max: number) =>
      typeof value === 'string' ? value.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '';

    return json({
      furnitureType: pick(parsed.furnitureType, TYPE_IDS, 'personalizado'),
      name: text(parsed.name, 60),
      summary: text(parsed.summary, 240),
      width_mm: clamp(parsed.width_mm, 250, 4000, 800),
      height_mm: clamp(parsed.height_mm, 150, 3000, 2100),
      depth_mm: clamp(parsed.depth_mm, 120, 1000, 560),
      structureFinish: pick(parsed.structureFinish, FINISH_IDS, 'branco'),
      frontFinish: pick(parsed.frontFinish, FINISH_IDS, 'branco'),
      handle: pick(parsed.handle, HANDLES, 'barra'),
      handleColor: pick(parsed.handleColor, HANDLE_COLORS, 'preto'),
      plinth: pick(parsed.plinth, PLINTHS, 'nenhum'),
    });
  } catch {
    return json({ error: 'Falha de conexão com a IA.', code: 'network' }, 502);
  }
});
