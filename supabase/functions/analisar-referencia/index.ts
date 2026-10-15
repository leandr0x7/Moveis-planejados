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

const TYPE_LINES = "armario_2_portas: Armário 2 portas — Caixa fechada com duas portas e prateleiras internas. (portas 2, gavetas 0; medida padrão 800x2100x560 mm)\nguarda_roupa_correr: Guarda-roupa de correr — Duas portas de correr em trilho, com divisória, varão e prateleiras. (portas 2, gavetas 0; medida padrão 2000x2400x600 mm)\nguarda_roupa_gavetas: Guarda-roupa com gavetas — Três portas em cima e três gavetas embaixo. (portas 3, gavetas 3; medida padrão 1500x2400x550 mm)\nbalcao_cozinha: Balcão de cozinha — Módulo baixo de cozinha com uma porta e prateleira. (portas 1, gavetas 0; medida padrão 800x870x560 mm)\nbalcao_gaveta: Balcão com gaveta — Uma gaveta larga em cima e duas portas embaixo. (portas 2, gavetas 1; medida padrão 1200x870x560 mm)\nmodulo_aereo: Módulo aéreo — Armário suspenso de cozinha, duas portas. (portas 2, gavetas 0; medida padrão 800x700x350 mm)\nestante_aberta: Estante aberta — Sem portas, com prateleiras distribuídas na altura. (portas 0, gavetas 0; medida padrão 900x1800x320 mm)\nrack_tv: Rack para TV — Móvel baixo e comprido, duas portas e prateleira. (portas 2, gavetas 0; medida padrão 1800x550x400 mm)\nestante_portas: Estante com portas — Nichos abertos em cima e duas portas embaixo. (portas 2, gavetas 0; medida padrão 1000x2000x350 mm)\ncomoda_gavetas: Cômoda 4 gavetas — Caixa com frentes de gaveta empilhadas. (portas 0, gavetas 4; medida padrão 800x800x500 mm)\ncriado_mudo: Criado-mudo — Duas gavetas, para o lado da cama. (portas 0, gavetas 2; medida padrão 450x500x400 mm)\nbuffet_gavetas: Buffet com gavetas — Três gavetas em cima e duas portas embaixo. (portas 2, gavetas 3; medida padrão 1600x850x450 mm)\nguarda_roupa_3_portas: Guarda-roupa 3 portas — Três portas altas, divisórias e prateleiras internas. (portas 3, gavetas 0; medida padrão 1500x2400x550 mm)\nsapateira: Sapateira — Módulo estreito com duas portas e muitas prateleiras para calçados. (portas 2, gavetas 0; medida padrão 800x1200x350 mm)\narmario_despensa: Armário despensa — Torre alta de cozinha com duas portas e prateleiras. (portas 2, gavetas 0; medida padrão 700x2100x560 mm)\nbalcao_cooktop: Balcão com gavetas — Balcão baixo só com gavetas grandes, ideal para o cooktop. (portas 0, gavetas 3; medida padrão 900x870x560 mm)\npainel_suspenso: Rack suspenso — Rack fixado na parede, sem pés, com duas portas. (portas 2, gavetas 0; medida padrão 1800x350x350 mm)\naparador_sala: Aparador — Duas gavetas em cima e duas portas embaixo, para a entrada ou sala. (portas 2, gavetas 2; medida padrão 1400x850x400 mm)\npenteadeira: Penteadeira — Bancada baixa com duas gavetas para maquiagem e acessórios. (portas 0, gavetas 2; medida padrão 1000x750x450 mm)\ngabinete_banheiro: Gabinete de banheiro — Gabinete para cuba com uma gaveta e duas portas. (portas 2, gavetas 1; medida padrão 800x600x480 mm)\nespelheira_banheiro: Espelheira — Armário de parede com portas de espelho, para cima da pia. (portas 2, gavetas 0; medida padrão 600x700x150 mm)\ncoluna_banheiro: Coluna de banheiro — Armário alto e estreito com portas embaixo e nichos em cima. (portas 2, gavetas 0; medida padrão 350x1600x300 mm)\nmesa_escritorio: Mesa com gavetas — Mesa de trabalho com três gavetas. (portas 0, gavetas 3; medida padrão 1200x750x600 mm)\narmario_escritorio: Armário de escritório — Armário alto com duas portas e prateleiras para pastas. (portas 2, gavetas 0; medida padrão 900x1800x450 mm)\nestante_escritorio: Estante de escritório — Nichos abertos em cima e duas portas embaixo, para livros e pastas. (portas 2, gavetas 0; medida padrão 1200x2100x350 mm)\nguarda_roupa_4_portas: Guarda-roupa 4 portas — Quatro portas de abrir, divisória central e prateleiras internas. (portas 4, gavetas 0; medida padrão 2000x2400x600 mm)\nguarda_roupa_6_portas: Guarda-roupa 6 portas — Parede inteira: seis portas, duas divisórias e prateleiras. (portas 6, gavetas 0; medida padrão 2700x2400x600 mm)\nguarda_roupa_correr_3: Guarda-roupa de correr 3 portas — Três portas de correr em trilho, duas divisórias internas. (portas 3, gavetas 0; medida padrão 2700x2400x650 mm)\nguarda_roupa_infantil: Guarda-roupa infantil — Duas portas e duas gavetas, na altura de quem é pequeno. (portas 2, gavetas 2; medida padrão 1200x2000x500 mm)\nguarda_roupa_gavetao: Guarda-roupa casal com gavetas — Duas portas altas e três gavetas grandes embaixo. (portas 2, gavetas 3; medida padrão 1800x2400x600 mm)\ncloset_aberto: Closet aberto — Sem portas: prateleiras e divisórias, tudo à vista. (portas 0, gavetas 0; medida padrão 2400x2400x550 mm)\nguarda_roupa_espelhado: Guarda-roupa de correr espelhado — Duas portas de correr com espelho de ponta a ponta. (portas 2, gavetas 0; medida padrão 1800x2400x600 mm)\nguarda_roupa_madeirado: Guarda-roupa madeirado — Três portas em madeira escura com puxador de perfil. (portas 3, gavetas 0; medida padrão 1500x2400x550 mm)\nguarda_roupa_provencal: Guarda-roupa provençal — Estilo clássico: portas brancas, puxador de botão e pés. (portas 3, gavetas 0; medida padrão 1500x2400x550 mm)\nguarda_roupa_solteiro: Guarda-roupa solteiro — Compacto, duas portas e quatro prateleiras. (portas 2, gavetas 0; medida padrão 900x2100x500 mm)\narmario_multiuso: Armário multiuso — Duas portas e quatro prateleiras: serve em qualquer cômodo. (portas 2, gavetas 0; medida padrão 900x1800x450 mm)\narmario_lavanderia: Armário de lavanderia — Alto e estreito, para produtos de limpeza e roupa de cama. (portas 2, gavetas 0; medida padrão 800x2000x400 mm)\narmario_vassoureiro: Vassoureiro — Uma porta alta com prateleiras: vassoura, aspirador e produtos. (portas 1, gavetas 0; medida padrão 500x2100x500 mm)\narmario_baixo_2_portas: Armário baixo 2 portas — Duas portas e uma prateleira, na altura da bancada. (portas 2, gavetas 0; medida padrão 800x850x450 mm)\narmario_aereo_lavanderia: Aéreo de lavanderia — Armário suspenso de duas portas, acima do tanque. (portas 2, gavetas 0; medida padrão 1000x600x350 mm)\narmario_aereo_basculante: Aéreo basculante — Portas que abrem para cima, ideais para vãos baixos. (portas 2, gavetas 0; medida padrão 1200x400x350 mm)\narmario_roupeiro_gavetas: Roupeiro com gavetas — Duas portas e três gavetas: guardar roupa e cama. (portas 2, gavetas 3; medida padrão 1000x1800x500 mm)\narmario_ferramentas: Armário de ferramentas — Duas portas e prateleiras fortes para garagem e oficina. (portas 2, gavetas 0; medida padrão 900x1800x400 mm)\narmario_nichos: Armário de nichos — Aberto, com nichos para organizar caixas e cestos. (portas 0, gavetas 0; medida padrão 1000x1200x350 mm)\narmario_pia_lavanderia: Armário sob tanque — Duas portas e prateleira abaixo da pia da lavanderia. (portas 2, gavetas 0; medida padrão 1200x850x500 mm)\nbalcao_pia: Balcão de pia — Duas portas e prateleira, para a cuba e a lixeira. (portas 2, gavetas 0; medida padrão 1200x870x560 mm)\nbalcao_gaveteiro: Gaveteiro de cozinha — Quatro gavetas fundas para panelas e utensílios. (portas 0, gavetas 4; medida padrão 600x870x560 mm)\nbalcao_forno: Balcão para forno — Gaveta em cima e porta embaixo, ao lado do forno embutido. (portas 1, gavetas 1; medida padrão 600x870x560 mm)\naereo_basculante_cozinha: Aéreo basculante de cozinha — Porta que abre para cima, perto da coifa. (portas 1, gavetas 0; medida padrão 800x400x350 mm)\naereo_3_portas: Aéreo 3 portas com LED — Três portas e fita de LED sob o móvel. (portas 3, gavetas 0; medida padrão 1200x700x350 mm)\ntorre_forno_micro: Torre de forno e micro-ondas — Torre alta com portas e prateleiras ao redor dos eletros. (portas 2, gavetas 0; medida padrão 600x2100x560 mm)\narmario_geladeira: Armário sobre a geladeira — Duas portas acima da geladeira, aproveitando o pé-direito. (portas 2, gavetas 0; medida padrão 700x500x560 mm)\nilha_cozinha: Ilha de cozinha — Gavetas em cima e portas embaixo, com tampo para refeições. (portas 2, gavetas 2; medida padrão 1500x900x700 mm)\nbalcao_lixeira: Balcão com lixeira — Porta e gaveta estreitas, com espaço para a lixeira. (portas 1, gavetas 1; medida padrão 450x870x560 mm)\nnicho_aereo_aberto: Nicho aéreo aberto — Prateleiras abertas para pratos e vasos. (portas 0, gavetas 0; medida padrão 900x400x250 mm)\nrack_gavetas: Rack com gavetas — Duas gavetas em cima e duas portas embaixo, para TV. (portas 2, gavetas 2; medida padrão 1800x500x400 mm)\nrack_correr: Rack de portas de correr — Portas de correr: não ocupam espaço ao abrir. (portas 2, gavetas 0; medida padrão 1600x500x400 mm)\npainel_nichos_tv: Painel de TV com nichos — Painel na parede com nichos para decoração e equipamentos. (portas 0, gavetas 0; medida padrão 2400x1200x300 mm)\nestante_vazada: Estante vazada divisória — Estante aberta dos dois lados para separar ambientes. (portas 0, gavetas 0; medida padrão 1200x1800x350 mm)\nbuffet_3_portas: Buffet 3 portas — Três portas e duas prateleiras: louças e toalhas de mesa. (portas 3, gavetas 0; medida padrão 1800x850x450 mm)\ncristaleira_sala: Cristaleira — Alta, com portas e prateleiras para taças e louças finas. (portas 2, gavetas 0; medida padrão 800x1800x400 mm)\nadega_bar: Armário bar e adega — Duas portas e prateleiras para garrafas e copos. (portas 2, gavetas 0; medida padrão 900x1500x450 mm)\nbanco_entrada: Banco com sapateira — Banco baixo com duas portas, para a entrada da casa. (portas 2, gavetas 0; medida padrão 1000x450x400 mm)\nestante_home: Estante home theater — Parede inteira: nichos em cima e portas embaixo. (portas 2, gavetas 0; medida padrão 2400x2400x400 mm)\nnichos_parede: Nichos de parede — Pequeno nicho decorativo com divisórias. (portas 0, gavetas 0; medida padrão 1000x300x250 mm)\ncomoda_6_gavetas: Cômoda 6 gavetas — Larga, com seis gavetas para roupa dobrada. (portas 0, gavetas 6; medida padrão 1200x900x500 mm)\ncriado_suspenso: Criado-mudo suspenso — Gaveta única, fixado na parede ao lado da cama. (portas 0, gavetas 1; medida padrão 450x250x350 mm)\ncabeceira_nichos: Cabeceira com nichos — Painel atrás da cama, com nichos nas laterais. (portas 0, gavetas 0; medida padrão 1800x1000x250 mm)\ncomoda_alta_5: Cômoda alta 5 gavetas — Alta e estreita, para pouco espaço. (portas 0, gavetas 5; medida padrão 700x1100x450 mm)\ncomoda_infantil: Cômoda infantil — Três gavetas baixas em tom suave. (portas 0, gavetas 3; medida padrão 800x750x400 mm)\ncriado_3_gavetas: Criado-mudo 3 gavetas — Mais alto, com três gavetas. (portas 0, gavetas 3; medida padrão 500x600x400 mm)\nrack_quarto: Rack de quarto — Baixo, com duas portas, para a TV em frente à cama. (portas 2, gavetas 0; medida padrão 1500x450x400 mm)\ncomoda_portas_gavetas: Cômoda com portas e gavetas — Gavetas em cima e portas embaixo. (portas 2, gavetas 2; medida padrão 1000x850x450 mm)\nbanco_bau_cama: Banco baú de pé de cama — Banco comprido com duas portas para guardar mantas. (portas 2, gavetas 0; medida padrão 1500x450x450 mm)\ntrocador_infantil: Trocador infantil — Gavetas em cima e portas embaixo, altura de troca. (portas 2, gavetas 2; medida padrão 1000x950x500 mm)\ngabinete_1_porta: Gabinete 1 porta — Compacto, uma porta e prateleira interna. (portas 1, gavetas 0; medida padrão 600x600x450 mm)\ngabinete_suspenso: Gabinete suspenso — Fixado na parede, deixa o piso livre. (portas 2, gavetas 0; medida padrão 800x500x420 mm)\ngabinete_duplo: Gabinete duplo — Duas cubas: portas embaixo e gavetas em cima. (portas 4, gavetas 2; medida padrão 1400x600x480 mm)\ngabinete_gavetas_b: Gabinete de gavetas — Três gavetas fundas, tudo à mão. (portas 0, gavetas 3; medida padrão 800x550x450 mm)\nnicho_banheiro: Nicho de banheiro — Estreito e aberto, para toalhas e cestos. (portas 0, gavetas 0; medida padrão 300x600x150 mm)\naereo_banheiro: Aéreo de banheiro — Armário suspenso de duas portas, acima do vaso. (portas 2, gavetas 0; medida padrão 600x600x250 mm)\ncoluna_aberta_b: Coluna aberta — Alta e estreita, com prateleiras abertas. (portas 0, gavetas 0; medida padrão 300x1700x300 mm)\nbancada_aberta_b: Bancada com prateleira — Aberta, com cuba de apoio e divisória. (portas 0, gavetas 0; medida padrão 1000x850x450 mm)\ngabinete_lavabo: Gabinete de lavabo — Pequeno, para o lavabo social. (portas 1, gavetas 0; medida padrão 500x550x350 mm)\nespelheira_led: Espelheira com LED — Duas portas de espelho e luz embutida. (portas 2, gavetas 0; medida padrão 800x700x150 mm)\ngaveteiro_escritorio: Gaveteiro — Três gavetas, para ficar sob a mesa. (portas 0, gavetas 3; medida padrão 450x650x500 mm)\narmario_baixo_escritorio: Armário baixo — Duas portas e uma prateleira, para impressora e pastas. (portas 2, gavetas 0; medida padrão 1200x750x450 mm)\nestante_nichos_escritorio: Estante de nichos — Aberta, com cinco níveis de prateleira. (portas 0, gavetas 0; medida padrão 1000x1800x300 mm)\nmesa_gavetas_2: Mesa com 2 gavetas — Mesa de trabalho com duas gavetas largas. (portas 0, gavetas 2; medida padrão 1400x750x650 mm)\narmario_suspenso_escritorio: Armário suspenso — Duas portas acima da mesa, sem ocupar o chão. (portas 2, gavetas 0; medida padrão 1400x400x350 mm)\ncredenza: Credenza executiva — Portas e gavetas: o móvel de apoio da sala do chefe. (portas 2, gavetas 2; medida padrão 1600x750x450 mm)\narquivo_gavetas: Arquivo de gavetas — Quatro gavetas altas para pastas suspensas. (portas 0, gavetas 4; medida padrão 450x1300x500 mm)\nestante_baixa_escritorio: Estante baixa — Altura de mesa, para livros e decoração. (portas 0, gavetas 0; medida padrão 1200x900x300 mm)\nbalcao_atendimento: Balcão de atendimento — Alto, com duas portas, para recepção. (portas 2, gavetas 0; medida padrão 1200x1050x500 mm)\npainel_nichos_escritorio: Painel de nichos — Faixa de nichos na parede atrás da mesa. (portas 0, gavetas 0; medida padrão 1800x600x250 mm)\npersonalizado: Personalizado — Comece vazio e adicione cada peça manualmente. (portas 0, gavetas 0; medida padrão 800x2100x560 mm)";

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
