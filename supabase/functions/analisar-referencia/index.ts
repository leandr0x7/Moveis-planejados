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

const TYPE_IDS = ["armario_2_portas","guarda_roupa_correr","guarda_roupa_gavetas","balcao_cozinha","balcao_gaveta","modulo_aereo","estante_aberta","rack_tv","estante_portas","comoda_gavetas","criado_mudo","buffet_gavetas","guarda_roupa_3_portas","sapateira","armario_despensa","balcao_cooktop","painel_suspenso","aparador_sala","penteadeira","gabinete_banheiro","espelheira_banheiro","coluna_banheiro","mesa_escritorio","armario_escritorio","estante_escritorio","guarda_roupa_4_portas","guarda_roupa_6_portas","guarda_roupa_correr_3","guarda_roupa_infantil","guarda_roupa_gavetao","closet_aberto","guarda_roupa_espelhado","guarda_roupa_madeirado","guarda_roupa_provencal","guarda_roupa_solteiro","armario_multiuso","armario_lavanderia","armario_vassoureiro","armario_baixo_2_portas","armario_aereo_lavanderia","armario_aereo_basculante","armario_roupeiro_gavetas","armario_ferramentas","armario_nichos","armario_pia_lavanderia","balcao_pia","balcao_gaveteiro","balcao_forno","aereo_basculante_cozinha","aereo_3_portas","torre_forno_micro","armario_geladeira","ilha_cozinha","balcao_lixeira","nicho_aereo_aberto","rack_gavetas","rack_correr","painel_nichos_tv","estante_vazada","buffet_3_portas","cristaleira_sala","adega_bar","banco_entrada","estante_home","nichos_parede","comoda_6_gavetas","criado_suspenso","cabeceira_nichos","comoda_alta_5","comoda_infantil","criado_3_gavetas","rack_quarto","comoda_portas_gavetas","banco_bau_cama","trocador_infantil","gabinete_1_porta","gabinete_suspenso","gabinete_duplo","gabinete_gavetas_b","nicho_banheiro","aereo_banheiro","coluna_aberta_b","bancada_aberta_b","gabinete_lavabo","espelheira_led","gaveteiro_escritorio","armario_baixo_escritorio","estante_nichos_escritorio","mesa_gavetas_2","armario_suspenso_escritorio","credenza","arquivo_gavetas","estante_baixa_escritorio","balcao_atendimento","painel_nichos_escritorio","personalizado"];
const FINISH_IDS = ["branco","off_white","areia","cinza_claro","grafite","preto","verde_salvia","azul_petroleo","terracota","carvalho","amadeirado_claro","freijo","nogueira","cinza_madeira","cimento","bege","rosa_po","lilas","azul_claro","azul_marinho","verde_musgo","verde_escuro","mostarda","vinho","cafe","cinza_chumbo","pinus_claro","cumaru","ebano","marmore","granito","espelho"];
const HANDLES = ['barra', 'perfil', 'cava', 'botao', 'nenhum'];
const HANDLE_COLORS = ['preto', 'inox', 'dourado', 'cobre', 'branco'];
const PLINTHS = ['nenhum', 'recuado', 'pes'];

const TYPE_LINES = "armario_2_portas: Armário 2 portas (2 portas, 0 gavetas, 800x2100x560 mm)\nguarda_roupa_correr: Guarda-roupa de correr (2 portas, 0 gavetas, 2000x2400x600 mm)\nguarda_roupa_gavetas: Guarda-roupa com gavetas (3 portas, 3 gavetas, 1500x2400x550 mm)\nbalcao_cozinha: Balcão de cozinha (1 portas, 0 gavetas, 800x870x560 mm)\nbalcao_gaveta: Balcão com gaveta (2 portas, 1 gavetas, 1200x870x560 mm)\nmodulo_aereo: Módulo aéreo (2 portas, 0 gavetas, 800x700x350 mm)\nestante_aberta: Estante aberta (0 portas, 0 gavetas, 900x1800x320 mm)\nrack_tv: Rack para TV (2 portas, 0 gavetas, 1800x550x400 mm)\nestante_portas: Estante com portas (2 portas, 0 gavetas, 1000x2000x350 mm)\ncomoda_gavetas: Cômoda 4 gavetas (0 portas, 4 gavetas, 800x800x500 mm)\ncriado_mudo: Criado-mudo (0 portas, 2 gavetas, 450x500x400 mm)\nbuffet_gavetas: Buffet com gavetas (2 portas, 3 gavetas, 1600x850x450 mm)\nguarda_roupa_3_portas: Guarda-roupa 3 portas (3 portas, 0 gavetas, 1500x2400x550 mm)\nsapateira: Sapateira (2 portas, 0 gavetas, 800x1200x350 mm)\narmario_despensa: Armário despensa (2 portas, 0 gavetas, 700x2100x560 mm)\nbalcao_cooktop: Balcão com gavetas (0 portas, 3 gavetas, 900x870x560 mm)\npainel_suspenso: Rack suspenso (2 portas, 0 gavetas, 1800x350x350 mm)\naparador_sala: Aparador (2 portas, 2 gavetas, 1400x850x400 mm)\npenteadeira: Penteadeira (0 portas, 2 gavetas, 1000x750x450 mm)\ngabinete_banheiro: Gabinete de banheiro (2 portas, 1 gavetas, 800x600x480 mm)\nespelheira_banheiro: Espelheira (2 portas, 0 gavetas, 600x700x150 mm)\ncoluna_banheiro: Coluna de banheiro (2 portas, 0 gavetas, 350x1600x300 mm)\nmesa_escritorio: Mesa com gavetas (0 portas, 3 gavetas, 1200x750x600 mm)\narmario_escritorio: Armário de escritório (2 portas, 0 gavetas, 900x1800x450 mm)\nestante_escritorio: Estante de escritório (2 portas, 0 gavetas, 1200x2100x350 mm)\nguarda_roupa_4_portas: Guarda-roupa 4 portas (4 portas, 0 gavetas, 2000x2400x600 mm)\nguarda_roupa_6_portas: Guarda-roupa 6 portas (6 portas, 0 gavetas, 2700x2400x600 mm)\nguarda_roupa_correr_3: Guarda-roupa de correr 3 portas (3 portas, 0 gavetas, 2700x2400x650 mm)\nguarda_roupa_infantil: Guarda-roupa infantil (2 portas, 2 gavetas, 1200x2000x500 mm)\nguarda_roupa_gavetao: Guarda-roupa casal com gavetas (2 portas, 3 gavetas, 1800x2400x600 mm)\ncloset_aberto: Closet aberto (0 portas, 0 gavetas, 2400x2400x550 mm)\nguarda_roupa_espelhado: Guarda-roupa de correr espelhado (2 portas, 0 gavetas, 1800x2400x600 mm)\nguarda_roupa_madeirado: Guarda-roupa madeirado (3 portas, 0 gavetas, 1500x2400x550 mm)\nguarda_roupa_provencal: Guarda-roupa provençal (3 portas, 0 gavetas, 1500x2400x550 mm)\nguarda_roupa_solteiro: Guarda-roupa solteiro (2 portas, 0 gavetas, 900x2100x500 mm)\narmario_multiuso: Armário multiuso (2 portas, 0 gavetas, 900x1800x450 mm)\narmario_lavanderia: Armário de lavanderia (2 portas, 0 gavetas, 800x2000x400 mm)\narmario_vassoureiro: Vassoureiro (1 portas, 0 gavetas, 500x2100x500 mm)\narmario_baixo_2_portas: Armário baixo 2 portas (2 portas, 0 gavetas, 800x850x450 mm)\narmario_aereo_lavanderia: Aéreo de lavanderia (2 portas, 0 gavetas, 1000x600x350 mm)\narmario_aereo_basculante: Aéreo basculante (2 portas, 0 gavetas, 1200x400x350 mm)\narmario_roupeiro_gavetas: Roupeiro com gavetas (2 portas, 3 gavetas, 1000x1800x500 mm)\narmario_ferramentas: Armário de ferramentas (2 portas, 0 gavetas, 900x1800x400 mm)\narmario_nichos: Armário de nichos (0 portas, 0 gavetas, 1000x1200x350 mm)\narmario_pia_lavanderia: Armário sob tanque (2 portas, 0 gavetas, 1200x850x500 mm)\nbalcao_pia: Balcão de pia (2 portas, 0 gavetas, 1200x870x560 mm)\nbalcao_gaveteiro: Gaveteiro de cozinha (0 portas, 4 gavetas, 600x870x560 mm)\nbalcao_forno: Balcão para forno (1 portas, 1 gavetas, 600x870x560 mm)\naereo_basculante_cozinha: Aéreo basculante de cozinha (1 portas, 0 gavetas, 800x400x350 mm)\naereo_3_portas: Aéreo 3 portas com LED (3 portas, 0 gavetas, 1200x700x350 mm)\ntorre_forno_micro: Torre de forno e micro-ondas (2 portas, 0 gavetas, 600x2100x560 mm)\narmario_geladeira: Armário sobre a geladeira (2 portas, 0 gavetas, 700x500x560 mm)\nilha_cozinha: Ilha de cozinha (2 portas, 2 gavetas, 1500x900x700 mm)\nbalcao_lixeira: Balcão com lixeira (1 portas, 1 gavetas, 450x870x560 mm)\nnicho_aereo_aberto: Nicho aéreo aberto (0 portas, 0 gavetas, 900x400x250 mm)\nrack_gavetas: Rack com gavetas (2 portas, 2 gavetas, 1800x500x400 mm)\nrack_correr: Rack de portas de correr (2 portas, 0 gavetas, 1600x500x400 mm)\npainel_nichos_tv: Painel de TV com nichos (0 portas, 0 gavetas, 2400x1200x300 mm)\nestante_vazada: Estante vazada divisória (0 portas, 0 gavetas, 1200x1800x350 mm)\nbuffet_3_portas: Buffet 3 portas (3 portas, 0 gavetas, 1800x850x450 mm)\ncristaleira_sala: Cristaleira (2 portas, 0 gavetas, 800x1800x400 mm)\nadega_bar: Armário bar e adega (2 portas, 0 gavetas, 900x1500x450 mm)\nbanco_entrada: Banco com sapateira (2 portas, 0 gavetas, 1000x450x400 mm)\nestante_home: Estante home theater (2 portas, 0 gavetas, 2400x2400x400 mm)\nnichos_parede: Nichos de parede (0 portas, 0 gavetas, 1000x300x250 mm)\ncomoda_6_gavetas: Cômoda 6 gavetas (0 portas, 6 gavetas, 1200x900x500 mm)\ncriado_suspenso: Criado-mudo suspenso (0 portas, 1 gavetas, 450x250x350 mm)\ncabeceira_nichos: Cabeceira com nichos (0 portas, 0 gavetas, 1800x1000x250 mm)\ncomoda_alta_5: Cômoda alta 5 gavetas (0 portas, 5 gavetas, 700x1100x450 mm)\ncomoda_infantil: Cômoda infantil (0 portas, 3 gavetas, 800x750x400 mm)\ncriado_3_gavetas: Criado-mudo 3 gavetas (0 portas, 3 gavetas, 500x600x400 mm)\nrack_quarto: Rack de quarto (2 portas, 0 gavetas, 1500x450x400 mm)\ncomoda_portas_gavetas: Cômoda com portas e gavetas (2 portas, 2 gavetas, 1000x850x450 mm)\nbanco_bau_cama: Banco baú de pé de cama (2 portas, 0 gavetas, 1500x450x450 mm)\ntrocador_infantil: Trocador infantil (2 portas, 2 gavetas, 1000x950x500 mm)\ngabinete_1_porta: Gabinete 1 porta (1 portas, 0 gavetas, 600x600x450 mm)\ngabinete_suspenso: Gabinete suspenso (2 portas, 0 gavetas, 800x500x420 mm)\ngabinete_duplo: Gabinete duplo (4 portas, 2 gavetas, 1400x600x480 mm)\ngabinete_gavetas_b: Gabinete de gavetas (0 portas, 3 gavetas, 800x550x450 mm)\nnicho_banheiro: Nicho de banheiro (0 portas, 0 gavetas, 300x600x150 mm)\naereo_banheiro: Aéreo de banheiro (2 portas, 0 gavetas, 600x600x250 mm)\ncoluna_aberta_b: Coluna aberta (0 portas, 0 gavetas, 300x1700x300 mm)\nbancada_aberta_b: Bancada com prateleira (0 portas, 0 gavetas, 1000x850x450 mm)\ngabinete_lavabo: Gabinete de lavabo (1 portas, 0 gavetas, 500x550x350 mm)\nespelheira_led: Espelheira com LED (2 portas, 0 gavetas, 800x700x150 mm)\ngaveteiro_escritorio: Gaveteiro (0 portas, 3 gavetas, 450x650x500 mm)\narmario_baixo_escritorio: Armário baixo (2 portas, 0 gavetas, 1200x750x450 mm)\nestante_nichos_escritorio: Estante de nichos (0 portas, 0 gavetas, 1000x1800x300 mm)\nmesa_gavetas_2: Mesa com 2 gavetas (0 portas, 2 gavetas, 1400x750x650 mm)\narmario_suspenso_escritorio: Armário suspenso (2 portas, 0 gavetas, 1400x400x350 mm)\ncredenza: Credenza executiva (2 portas, 2 gavetas, 1600x750x450 mm)\narquivo_gavetas: Arquivo de gavetas (0 portas, 4 gavetas, 450x1300x500 mm)\nestante_baixa_escritorio: Estante baixa (0 portas, 0 gavetas, 1200x900x300 mm)\nbalcao_atendimento: Balcão de atendimento (2 portas, 0 gavetas, 1200x1050x500 mm)\npainel_nichos_escritorio: Painel de nichos (0 portas, 0 gavetas, 1800x600x250 mm)\npersonalizado: Personalizado (0 portas, 0 gavetas, 800x2100x560 mm)";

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
    if (!response.ok) {
      const reason = (await response.text()).slice(0, 600);
      console.error(`gemini ${MODEL} ${response.status}: ${reason}`);
      if (/limit: 0|free_tier|billing/i.test(reason)) {
        return json(
          { error: 'A análise por IA está sem cota: a conta Gemini do sistema está no plano gratuito. Ative o faturamento na conta Google para usar a IA.', code: 'no_quota' },
          503,
        );
      }
      if (response.status === 429) {
        return json({ error: 'A IA atingiu o limite de uso por agora. Tente de novo daqui a alguns minutos.', code: 'busy' }, 503);
      }
      return json({ error: 'A IA não conseguiu analisar a imagem.', code: 'upstream' }, 502);
    }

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
