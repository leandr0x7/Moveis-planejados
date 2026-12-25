/**
 * Catálogo de tipos de móvel e geração determinística das peças.
 *
 * Ao iniciar um projeto o usuário escolhe o tipo de móvel e as medidas
 * externas do módulo (largura × altura × profundidade). A partir disso,
 * `buildTemplatePieces` deriva TODAS as peças com medidas exatas usando
 * apenas aritmética — nenhuma estimativa, nenhum valor "chutado".
 *
 * Construção adotada (padrão da marcenaria brasileira, "caixa fechada"):
 *   - Laterais correm a altura total do módulo.
 *   - Tampo e base ficam ENTRE as laterais (vão = largura - 2 × espessura).
 *   - Fundo encaixa no vão interno.
 *   - Prateleiras ocupam o vão interno, com recuo de profundidade.
 *   - Portas sobrepõem a frente, com folga de dilatação.
 */
import type {
  ComponentInput,
  FrontLayout,
  FurnitureFamilyId,
  FurnitureStyle,
  FurnitureTypeId,
  ModuleDimensions,
  PieceOrientation,
  PieceRole,
} from '../types';

// ---------------------------------------------------------------------------
// Metadados dos papéis estruturais
// ---------------------------------------------------------------------------

export const ROLE_LABELS: Record<PieceRole, string> = {
  lateral: 'Lateral',
  base: 'Base',
  tampo: 'Tampo',
  fundo: 'Fundo',
  prateleira: 'Prateleira',
  porta: 'Porta',
  divisoria: 'Divisória vertical',
  gaveta_frente: 'Frente de gaveta',
  outro: 'Outro (sem encaixe)',
};

export const ROLE_ORIENTATION: Record<PieceRole, PieceOrientation> = {
  lateral: 'vertical',
  divisoria: 'vertical',
  base: 'horizontal',
  tampo: 'horizontal',
  prateleira: 'horizontal',
  fundo: 'frontal',
  porta: 'frontal',
  gaveta_frente: 'frontal',
  outro: 'frontal',
};

export const ROLE_ORDER: PieceRole[] = [
  'lateral',
  'tampo',
  'base',
  'fundo',
  'prateleira',
  'divisoria',
  'porta',
  'gaveta_frente',
  'outro',
];

/** Folga de dilatação usada entre portas / frentes de gaveta, em mm. */
export const DOOR_GAP_MM = 3;

/** Recuo da prateleira em relação à profundidade do módulo, em mm. */
export const SHELF_SETBACK_MM = 20;

/**
 * Limites de uso (não de encaixe): acima disso a peça cabe, mas dá problema.
 * Regra prática para carga leve (~20 kg/m²); ajuste aqui se a oficina usar outra.
 */
const SHELF_SPAN_15MM_LIMIT_MM = 900;
export const MAX_HINGED_DOOR_WIDTH_MM = 600;
export const MAX_SLIDING_DOOR_WIDTH_MM = 1200;
export const MAX_DRAWER_WIDTH_MM = 1200;

/** Maior vão de prateleira sem apoio. A flecha cresce com vão⁴/espessura³, daí o expoente. */
export function maxShelfSpanMm(thicknessMm: number): number {
  return Math.round((SHELF_SPAN_15MM_LIMIT_MM * (thicknessMm / 15) ** 0.75) / 10) * 10;
}

/** Quantas divisórias faltam para nenhum pedaço de um vão passar do limite. */
export function dividersNeeded(spanMm: number, thicknessMm: number): number {
  return Math.max(Math.ceil((spanMm + thicknessMm) / (maxShelfSpanMm(thicknessMm) + thicknessMm)) - 1, 0);
}

/** Largura de cada vão quando `dividers` divisórias repartem o interior por igual. */
export function bayWidthMm(interiorWidthMm: number, thicknessMm: number, dividers: number): number {
  return (interiorWidthMm - dividers * thicknessMm) / (dividers + 1);
}

/** Arredonda medidas para o milímetro inteiro (padrão de corte em marcenaria). */
export function roundMm(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/**
 * Arredonda para baixo. Usado nas medidas que resultam de dividir um vão
 * entre várias peças (portas, frentes de gaveta): arredondar para cima faria
 * a soma passar da abertura e a peça não fecharia.
 */
export function floorMm(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.floor(value);
}

/**
 * Deduz o papel estrutural a partir do nome da peça, para que nomes já
 * usados no dia a dia ("Lateral Esquerda", "Tampo Superior") funcionem sem
 * o usuário precisar preencher o papel manualmente.
 */
export function inferRoleFromName(name: string): PieceRole {
  const normalized = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('lateral') && normalized.includes('gaveta')) return 'outro';
  if (normalized.includes('lateral')) return 'lateral';
  if (normalized.includes('divisoria')) return 'divisoria';
  if (normalized.includes('tampo')) return 'tampo';
  if (normalized.includes('base')) return 'base';
  if (normalized.includes('fundo') && normalized.includes('gaveta')) return 'outro';
  if (normalized.includes('fundo')) return 'fundo';
  if (normalized.includes('prateleira')) return 'prateleira';
  if (normalized.includes('gaveta')) return 'gaveta_frente';
  if (normalized.includes('porta')) return 'porta';
  return 'outro';
}

// ---------------------------------------------------------------------------
// Tipos de móvel
// ---------------------------------------------------------------------------

/** Peça de template: igual a `ComponentInput`, mas sem material definido. */
export type ComponentTemplate = Omit<ComponentInput, 'material_id'>;

export interface FurnitureTypeDefinition {
  id: FurnitureTypeId;
  family: FurnitureFamilyId;
  name: string;
  description: string;
  icon: string;
  /** Foto de referência mostrada ao escolher o modelo (pasta `public/`). */
  reference: string;
  defaultModule: ModuleDimensions;
  /** Quantidade de portas, prateleiras, gavetas e divisórias padrão do gerador. */
  doors: number;
  shelves: number;
  drawers: number;
  dividers: number;
  /** Organização da frente: portas de correr, blocos de gaveta, alinhamentos. */
  layout: FrontLayout;
  /** Altura da frente de cada gaveta quando elas formam um bloco (`layout.drawerAlign`). */
  drawerFrontMm?: number;
  /** Altura fixa das portas (ex.: estante com portas só embaixo). */
  doorHeightMm?: number;
  /** Aparência inicial do modelo; o usuário pode trocar depois. */
  defaultStyle: Partial<FurnitureStyle>;
}

export interface FurnitureFamilyDefinition {
  id: FurnitureFamilyId;
  name: string;
  description: string;
}

export const FURNITURE_FAMILIES: FurnitureFamilyDefinition[] = [
  { id: 'guarda_roupa', name: 'Guarda-roupa', description: 'Quarto e closet' },
  { id: 'armario', name: 'Armário', description: 'Multiuso e garagem' },
  { id: 'cozinha', name: 'Cozinha', description: 'Balcões e aéreos' },
  { id: 'lavanderia', name: 'Lavanderia', description: 'Tanque, aéreo e armário' },
  { id: 'sala', name: 'Sala', description: 'Racks e estantes' },
  { id: 'quarto', name: 'Quarto', description: 'Cômodas e criados' },
  { id: 'banheiro', name: 'Banheiro', description: 'Gabinetes e espelheiras' },
  { id: 'escritorio', name: 'Escritório', description: 'Mesas, armários e estantes' },
  { id: 'personalizado', name: 'Começar vazio', description: 'Monte peça por peça' },
];

const ABRIR: FrontLayout = { doorMode: 'abrir' };

export const FURNITURE_TYPES: FurnitureTypeDefinition[] = [
  {
    id: 'armario_2_portas',
    family: 'guarda_roupa',
    name: 'Armário 2 portas',
    description: 'Caixa fechada com duas portas e prateleiras internas.',
    icon: '🚪',
    reference: '/referencias/armario_2_portas.jpg',
    defaultModule: { width_mm: 800, height_mm: 2100, depth_mm: 560 },
    doors: 2,
    shelves: 3,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: { structureFinish: 'branco', frontFinish: 'branco', handle: 'barra', handleColor: 'preto' },
  },
  {
    id: 'guarda_roupa_correr',
    family: 'guarda_roupa',
    name: 'Guarda-roupa de correr',
    description: 'Duas portas de correr em trilho, com divisória, varão e prateleiras.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_correr.jpg',
    defaultModule: { width_mm: 2000, height_mm: 2400, depth_mm: 600 },
    doors: 2,
    shelves: 2,
    drawers: 0,
    dividers: 1,
    layout: { doorMode: 'correr' },
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_gavetas',
    family: 'guarda_roupa',
    name: 'Guarda-roupa com gavetas',
    description: 'Três portas em cima e três gavetas embaixo.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_gavetas.jpg',
    defaultModule: { width_mm: 1500, height_mm: 2400, depth_mm: 550 },
    doors: 3,
    shelves: 1,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'topo', drawerAlign: 'base' },
    drawerFrontMm: 200,
    defaultStyle: {
      structureFinish: 'verde_salvia',
      frontFinish: 'verde_salvia',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_cozinha',
    family: 'cozinha',
    name: 'Balcão de cozinha',
    description: 'Módulo baixo de cozinha com uma porta e prateleira.',
    icon: '🍽️',
    reference: '/referencias/balcao_cozinha.jpg',
    defaultModule: { width_mm: 800, height_mm: 870, depth_mm: 560 },
    doors: 1,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_gaveta',
    family: 'cozinha',
    name: 'Balcão com gaveta',
    description: 'Uma gaveta larga em cima e duas portas embaixo.',
    icon: '🍽️',
    reference: '/referencias/balcao_gaveta.jpg',
    defaultModule: { width_mm: 1200, height_mm: 870, depth_mm: 560 },
    doors: 2,
    shelves: 1,
    drawers: 1,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 180,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'grafite',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'modulo_aereo',
    family: 'cozinha',
    name: 'Módulo aéreo',
    description: 'Armário suspenso de cozinha, duas portas.',
    icon: '🔝',
    reference: '/referencias/modulo_aereo.jpg',
    defaultModule: { width_mm: 800, height_mm: 700, depth_mm: 350 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'barra',
      handleColor: 'preto',
      led: true,
    },
  },
  {
    id: 'estante_aberta',
    family: 'sala',
    name: 'Estante aberta',
    description: 'Sem portas, com prateleiras distribuídas na altura.',
    icon: '📚',
    reference: '/referencias/estante_aberta.jpg',
    defaultModule: { width_mm: 900, height_mm: 1800, depth_mm: 320 },
    doors: 0,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: { structureFinish: 'carvalho', frontFinish: 'carvalho', plinth: 'recuado' },
  },
  {
    id: 'rack_tv',
    family: 'sala',
    name: 'Rack para TV',
    description: 'Móvel baixo e comprido, duas portas e prateleira.',
    icon: '📺',
    reference: '/referencias/rack_tv.jpg',
    defaultModule: { width_mm: 1800, height_mm: 550, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'estante_portas',
    family: 'sala',
    name: 'Estante com portas',
    description: 'Nichos abertos em cima e duas portas embaixo.',
    icon: '🗄️',
    reference: '/referencias/estante_portas.jpg',
    defaultModule: { width_mm: 1000, height_mm: 2000, depth_mm: 350 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base' },
    doorHeightMm: 700,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'comoda_gavetas',
    family: 'quarto',
    name: 'Cômoda 4 gavetas',
    description: 'Caixa com frentes de gaveta empilhadas.',
    icon: '🗄️',
    reference: '/referencias/comoda_gavetas.jpg',
    defaultModule: { width_mm: 800, height_mm: 800, depth_mm: 500 },
    doors: 0,
    shelves: 0,
    drawers: 4,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'botao',
      handleColor: 'cobre',
      plinth: 'pes',
    },
  },
  {
    id: 'criado_mudo',
    family: 'quarto',
    name: 'Criado-mudo',
    description: 'Duas gavetas, para o lado da cama.',
    icon: '🛏️',
    reference: '/referencias/criado_mudo.jpg',
    defaultModule: { width_mm: 450, height_mm: 500, depth_mm: 400 },
    doors: 0,
    shelves: 0,
    drawers: 2,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'buffet_gavetas',
    family: 'quarto',
    name: 'Buffet com gavetas',
    description: 'Três gavetas em cima e duas portas embaixo.',
    icon: '🗄️',
    reference: '/referencias/buffet_gavetas.jpg',
    defaultModule: { width_mm: 1600, height_mm: 850, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 150,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'guarda_roupa_3_portas',
    family: 'guarda_roupa',
    name: 'Guarda-roupa 3 portas',
    description: 'Três portas altas, divisórias e prateleiras internas.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_3_portas.jpg',
    defaultModule: { width_mm: 1500, height_mm: 2400, depth_mm: 550 },
    doors: 3,
    shelves: 3,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'freijo',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'sapateira',
    family: 'guarda_roupa',
    name: 'Sapateira',
    description: 'Módulo estreito com duas portas e muitas prateleiras para calçados.',
    icon: '👟',
    reference: '/referencias/sapateira.jpg',
    defaultModule: { width_mm: 800, height_mm: 1200, depth_mm: 350 },
    doors: 2,
    shelves: 5,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'botao',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_despensa',
    family: 'cozinha',
    name: 'Armário despensa',
    description: 'Torre alta de cozinha com duas portas e prateleiras.',
    icon: '🥫',
    reference: '/referencias/armario_despensa.jpg',
    defaultModule: { width_mm: 700, height_mm: 2100, depth_mm: 560 },
    doors: 2,
    shelves: 5,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_salvia',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_cooktop',
    family: 'cozinha',
    name: 'Balcão com gavetas',
    description: 'Balcão baixo só com gavetas grandes, ideal para o cooktop.',
    icon: '🍳',
    reference: '/referencias/balcao_cooktop.jpg',
    defaultModule: { width_mm: 900, height_mm: 870, depth_mm: 560 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 250,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'painel_suspenso',
    family: 'sala',
    name: 'Rack suspenso',
    description: 'Rack fixado na parede, sem pés, com duas portas.',
    icon: '📺',
    reference: '/referencias/painel_suspenso.jpg',
    defaultModule: { width_mm: 1800, height_mm: 350, depth_mm: 350 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'off_white',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'aparador_sala',
    family: 'sala',
    name: 'Aparador',
    description: 'Duas gavetas em cima e duas portas embaixo, para a entrada ou sala.',
    icon: '🖼️',
    reference: '/referencias/aparador_sala.jpg',
    defaultModule: { width_mm: 1400, height_mm: 850, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 140,
    defaultStyle: {
      structureFinish: 'freijo',
      frontFinish: 'freijo',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'penteadeira',
    family: 'quarto',
    name: 'Penteadeira',
    description: 'Bancada baixa com duas gavetas para maquiagem e acessórios.',
    icon: '💄',
    reference: '/referencias/penteadeira.jpg',
    defaultModule: { width_mm: 1000, height_mm: 750, depth_mm: 450 },
    doors: 0,
    shelves: 0,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'topo' },
    drawerFrontMm: 160,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'rosa_po',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'gabinete_banheiro',
    family: 'banheiro',
    name: 'Gabinete de banheiro',
    description: 'Gabinete para cuba com uma gaveta e duas portas.',
    icon: '🚿',
    reference: '/referencias/gabinete_banheiro.jpg',
    defaultModule: { width_mm: 800, height_mm: 600, depth_mm: 480 },
    doors: 2,
    shelves: 1,
    drawers: 1,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 140,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'amadeirado_claro',
      handle: 'perfil',
      handleColor: 'inox',
      plinth: 'pes',
    },
  },
  {
    id: 'espelheira_banheiro',
    family: 'banheiro',
    name: 'Espelheira',
    description: 'Armário de parede com portas de espelho, para cima da pia.',
    icon: '🪞',
    reference: '/referencias/espelheira_banheiro.jpg',
    defaultModule: { width_mm: 600, height_mm: 700, depth_mm: 150 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'espelho',
      handle: 'nenhum',
      handleColor: 'inox',
      plinth: 'nenhum',
    },
  },
  {
    id: 'coluna_banheiro',
    family: 'banheiro',
    name: 'Coluna de banheiro',
    description: 'Armário alto e estreito com portas embaixo e nichos em cima.',
    icon: '🧴',
    reference: '/referencias/coluna_banheiro.jpg',
    defaultModule: { width_mm: 350, height_mm: 1600, depth_mm: 300 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base' },
    doorHeightMm: 700,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'azul_claro',
      handle: 'botao',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'mesa_escritorio',
    family: 'escritorio',
    name: 'Mesa com gavetas',
    description: 'Mesa de trabalho com três gavetas.',
    icon: '💻',
    reference: '/referencias/mesa_escritorio.jpg',
    defaultModule: { width_mm: 1200, height_mm: 750, depth_mm: 600 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 200,
    defaultStyle: {
      structureFinish: 'cinza_claro',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'armario_escritorio',
    family: 'escritorio',
    name: 'Armário de escritório',
    description: 'Armário alto com duas portas e prateleiras para pastas.',
    icon: '🗂️',
    reference: '/referencias/armario_escritorio.jpg',
    defaultModule: { width_mm: 900, height_mm: 1800, depth_mm: 450 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'cinza_claro',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'estante_escritorio',
    family: 'escritorio',
    name: 'Estante de escritório',
    description: 'Nichos abertos em cima e duas portas embaixo, para livros e pastas.',
    icon: '📚',
    reference: '/referencias/estante_escritorio.jpg',
    defaultModule: { width_mm: 1200, height_mm: 2100, depth_mm: 350 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base' },
    doorHeightMm: 800,
    defaultStyle: {
      structureFinish: 'cinza_madeira',
      frontFinish: 'cinza_madeira',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_4_portas',
    family: 'guarda_roupa',
    name: 'Guarda-roupa 4 portas',
    description: 'Quatro portas de abrir, divisória central e prateleiras internas.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_4_portas.jpg',
    defaultModule: { width_mm: 2000, height_mm: 2400, depth_mm: 600 },
    doors: 4,
    shelves: 3,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'cinza_claro',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_6_portas',
    family: 'guarda_roupa',
    name: 'Guarda-roupa 6 portas',
    description: 'Parede inteira: seis portas, duas divisórias e prateleiras.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_6_portas.jpg',
    defaultModule: { width_mm: 2700, height_mm: 2400, depth_mm: 600 },
    doors: 6,
    shelves: 4,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'areia',
      frontFinish: 'areia',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_correr_3',
    family: 'guarda_roupa',
    name: 'Guarda-roupa de correr 3 portas',
    description: 'Três portas de correr em trilho, duas divisórias internas.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_correr_3.jpg',
    defaultModule: { width_mm: 2700, height_mm: 2400, depth_mm: 650 },
    doors: 3,
    shelves: 3,
    drawers: 0,
    dividers: 2,
    layout: { doorMode: 'correr' },
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'grafite',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_infantil',
    family: 'guarda_roupa',
    name: 'Guarda-roupa infantil',
    description: 'Duas portas e duas gavetas, na altura de quem é pequeno.',
    icon: '🧸',
    reference: '/referencias/guarda_roupa_infantil.jpg',
    defaultModule: { width_mm: 1200, height_mm: 2000, depth_mm: 500 },
    doors: 2,
    shelves: 3,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'topo', drawerAlign: 'base' },
    drawerFrontMm: 200,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'azul_claro',
      handle: 'botao',
      handleColor: 'branco',
      plinth: 'pes',
    },
  },
  {
    id: 'guarda_roupa_gavetao',
    family: 'guarda_roupa',
    name: 'Guarda-roupa casal com gavetas',
    description: 'Duas portas altas e três gavetas grandes embaixo.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_gavetao.jpg',
    defaultModule: { width_mm: 1800, height_mm: 2400, depth_mm: 600 },
    doors: 2,
    shelves: 2,
    drawers: 3,
    dividers: 1,
    layout: { doorMode: 'abrir', doorAlign: 'topo', drawerAlign: 'base' },
    drawerFrontMm: 220,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'freijo',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'closet_aberto',
    family: 'guarda_roupa',
    name: 'Closet aberto',
    description: 'Sem portas: prateleiras e divisórias, tudo à vista.',
    icon: '👗',
    reference: '/referencias/closet_aberto.jpg',
    defaultModule: { width_mm: 2400, height_mm: 2400, depth_mm: 550 },
    doors: 0,
    shelves: 6,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_espelhado',
    family: 'guarda_roupa',
    name: 'Guarda-roupa de correr espelhado',
    description: 'Duas portas de correr com espelho de ponta a ponta.',
    icon: '🪞',
    reference: '/referencias/guarda_roupa_espelhado.jpg',
    defaultModule: { width_mm: 1800, height_mm: 2400, depth_mm: 600 },
    doors: 2,
    shelves: 2,
    drawers: 0,
    dividers: 1,
    layout: { doorMode: 'correr' },
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'espelho',
      handle: 'perfil',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_madeirado',
    family: 'guarda_roupa',
    name: 'Guarda-roupa madeirado',
    description: 'Três portas em madeira escura com puxador de perfil.',
    icon: '🌰',
    reference: '/referencias/guarda_roupa_madeirado.jpg',
    defaultModule: { width_mm: 1500, height_mm: 2400, depth_mm: 550 },
    doors: 3,
    shelves: 2,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'cumaru',
      frontFinish: 'cumaru',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'guarda_roupa_provencal',
    family: 'guarda_roupa',
    name: 'Guarda-roupa provençal',
    description: 'Estilo clássico: portas brancas, puxador de botão e pés.',
    icon: '🏡',
    reference: '/referencias/guarda_roupa_provencal.jpg',
    defaultModule: { width_mm: 1500, height_mm: 2400, depth_mm: 550 },
    doors: 3,
    shelves: 3,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'off_white',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'guarda_roupa_solteiro',
    family: 'guarda_roupa',
    name: 'Guarda-roupa solteiro',
    description: 'Compacto, duas portas e quatro prateleiras.',
    icon: '🚪',
    reference: '/referencias/guarda_roupa_solteiro.jpg',
    defaultModule: { width_mm: 900, height_mm: 2100, depth_mm: 500 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'pinus_claro',
      frontFinish: 'pinus_claro',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_multiuso',
    family: 'armario',
    name: 'Armário multiuso',
    description: 'Duas portas e quatro prateleiras: serve em qualquer cômodo.',
    icon: '🗄️',
    reference: '/referencias/armario_multiuso.jpg',
    defaultModule: { width_mm: 900, height_mm: 1800, depth_mm: 450 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_salvia',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_lavanderia',
    family: 'armario',
    name: 'Armário de lavanderia',
    description: 'Alto e estreito, para produtos de limpeza e roupa de cama.',
    icon: '🧺',
    reference: '/referencias/armario_lavanderia.jpg',
    defaultModule: { width_mm: 800, height_mm: 2000, depth_mm: 400 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_vassoureiro',
    family: 'armario',
    name: 'Vassoureiro',
    description: 'Uma porta alta com prateleiras: vassoura, aspirador e produtos.',
    icon: '🧹',
    reference: '/referencias/armario_vassoureiro.jpg',
    defaultModule: { width_mm: 500, height_mm: 2100, depth_mm: 500 },
    doors: 1,
    shelves: 2,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'grafite',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_baixo_2_portas',
    family: 'armario',
    name: 'Armário baixo 2 portas',
    description: 'Duas portas e uma prateleira, na altura da bancada.',
    icon: '🗄️',
    reference: '/referencias/armario_baixo_2_portas.jpg',
    defaultModule: { width_mm: 800, height_mm: 850, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'azul_marinho',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'armario_aereo_lavanderia',
    family: 'armario',
    name: 'Aéreo de lavanderia',
    description: 'Armário suspenso de duas portas, acima do tanque.',
    icon: '🔝',
    reference: '/referencias/armario_aereo_lavanderia.jpg',
    defaultModule: { width_mm: 1000, height_mm: 600, depth_mm: 350 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'botao',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'armario_aereo_basculante',
    family: 'armario',
    name: 'Aéreo basculante',
    description: 'Portas que abrem para cima, ideais para vãos baixos.',
    icon: '🔝',
    reference: '/referencias/armario_aereo_basculante.jpg',
    defaultModule: { width_mm: 1200, height_mm: 400, depth_mm: 350 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'cinza_claro',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'armario_roupeiro_gavetas',
    family: 'armario',
    name: 'Roupeiro com gavetas',
    description: 'Duas portas e três gavetas: guardar roupa e cama.',
    icon: '🗃️',
    reference: '/referencias/armario_roupeiro_gavetas.jpg',
    defaultModule: { width_mm: 1000, height_mm: 1800, depth_mm: 500 },
    doors: 2,
    shelves: 2,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'topo', drawerAlign: 'base' },
    drawerFrontMm: 220,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_ferramentas',
    family: 'armario',
    name: 'Armário de ferramentas',
    description: 'Duas portas e prateleiras fortes para garagem e oficina.',
    icon: '🔧',
    reference: '/referencias/armario_ferramentas.jpg',
    defaultModule: { width_mm: 900, height_mm: 1800, depth_mm: 400 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'cinza_chumbo',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_nichos',
    family: 'armario',
    name: 'Armário de nichos',
    description: 'Aberto, com nichos para organizar caixas e cestos.',
    icon: '🧺',
    reference: '/referencias/armario_nichos.jpg',
    defaultModule: { width_mm: 1000, height_mm: 1200, depth_mm: 350 },
    doors: 0,
    shelves: 3,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_pia_lavanderia',
    family: 'armario',
    name: 'Armário sob tanque',
    description: 'Duas portas e prateleira abaixo da pia da lavanderia.',
    icon: '🧼',
    reference: '/referencias/armario_pia_lavanderia.jpg',
    defaultModule: { width_mm: 1200, height_mm: 850, depth_mm: 500 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_pia',
    family: 'cozinha',
    name: 'Balcão de pia',
    description: 'Duas portas e prateleira, para a cuba e a lixeira.',
    icon: '🚰',
    reference: '/referencias/balcao_pia.jpg',
    defaultModule: { width_mm: 1200, height_mm: 870, depth_mm: 560 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_gaveteiro',
    family: 'cozinha',
    name: 'Gaveteiro de cozinha',
    description: 'Quatro gavetas fundas para panelas e utensílios.',
    icon: '🍳',
    reference: '/referencias/balcao_gaveteiro.jpg',
    defaultModule: { width_mm: 600, height_mm: 870, depth_mm: 560 },
    doors: 0,
    shelves: 0,
    drawers: 4,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 200,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'grafite',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_forno',
    family: 'cozinha',
    name: 'Balcão para forno',
    description: 'Gaveta em cima e porta embaixo, ao lado do forno embutido.',
    icon: '🔥',
    reference: '/referencias/balcao_forno.jpg',
    defaultModule: { width_mm: 600, height_mm: 870, depth_mm: 560 },
    doors: 1,
    shelves: 1,
    drawers: 1,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 160,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_escuro',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'aereo_basculante_cozinha',
    family: 'cozinha',
    name: 'Aéreo basculante de cozinha',
    description: 'Porta que abre para cima, perto da coifa.',
    icon: '🔝',
    reference: '/referencias/aereo_basculante_cozinha.jpg',
    defaultModule: { width_mm: 800, height_mm: 400, depth_mm: 350 },
    doors: 1,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'aereo_3_portas',
    family: 'cozinha',
    name: 'Aéreo 3 portas com LED',
    description: 'Três portas e fita de LED sob o móvel.',
    icon: '💡',
    reference: '/referencias/aereo_3_portas.jpg',
    defaultModule: { width_mm: 1200, height_mm: 700, depth_mm: 350 },
    doors: 3,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'off_white',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'nenhum',
      led: true,
    },
  },
  {
    id: 'torre_forno_micro',
    family: 'cozinha',
    name: 'Torre de forno e micro-ondas',
    description: 'Torre alta com portas e prateleiras ao redor dos eletros.',
    icon: '🍽️',
    reference: '/referencias/torre_forno_micro.jpg',
    defaultModule: { width_mm: 600, height_mm: 2100, depth_mm: 560 },
    doors: 2,
    shelves: 3,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'carvalho',
      handle: 'barra',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'armario_geladeira',
    family: 'cozinha',
    name: 'Armário sobre a geladeira',
    description: 'Duas portas acima da geladeira, aproveitando o pé-direito.',
    icon: '🧊',
    reference: '/referencias/armario_geladeira.jpg',
    defaultModule: { width_mm: 700, height_mm: 500, depth_mm: 560 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'nenhum',
    },
  },
  {
    id: 'ilha_cozinha',
    family: 'cozinha',
    name: 'Ilha de cozinha',
    description: 'Gavetas em cima e portas embaixo, com tampo para refeições.',
    icon: '🏝️',
    reference: '/referencias/ilha_cozinha.jpg',
    defaultModule: { width_mm: 1500, height_mm: 900, depth_mm: 700 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 180,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_lixeira',
    family: 'cozinha',
    name: 'Balcão com lixeira',
    description: 'Porta e gaveta estreitas, com espaço para a lixeira.',
    icon: '🗑️',
    reference: '/referencias/balcao_lixeira.jpg',
    defaultModule: { width_mm: 450, height_mm: 870, depth_mm: 560 },
    doors: 1,
    shelves: 0,
    drawers: 1,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 180,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'azul_petroleo',
      handle: 'botao',
      handleColor: 'cobre',
      plinth: 'recuado',
    },
  },
  {
    id: 'nicho_aereo_aberto',
    family: 'cozinha',
    name: 'Nicho aéreo aberto',
    description: 'Prateleiras abertas para pratos e vasos.',
    icon: '🍶',
    reference: '/referencias/nicho_aereo_aberto.jpg',
    defaultModule: { width_mm: 900, height_mm: 400, depth_mm: 250 },
    doors: 0,
    shelves: 1,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'rack_gavetas',
    family: 'sala',
    name: 'Rack com gavetas',
    description: 'Duas gavetas em cima e duas portas embaixo, para TV.',
    icon: '📺',
    reference: '/referencias/rack_gavetas.jpg',
    defaultModule: { width_mm: 1800, height_mm: 500, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 140,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'rack_correr',
    family: 'sala',
    name: 'Rack de portas de correr',
    description: 'Portas de correr: não ocupam espaço ao abrir.',
    icon: '📺',
    reference: '/referencias/rack_correr.jpg',
    defaultModule: { width_mm: 1600, height_mm: 500, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: { doorMode: 'correr' },
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'painel_nichos_tv',
    family: 'sala',
    name: 'Painel de TV com nichos',
    description: 'Painel na parede com nichos para decoração e equipamentos.',
    icon: '🖼️',
    reference: '/referencias/painel_nichos_tv.jpg',
    defaultModule: { width_mm: 2400, height_mm: 1200, depth_mm: 300 },
    doors: 0,
    shelves: 2,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'estante_vazada',
    family: 'sala',
    name: 'Estante vazada divisória',
    description: 'Estante aberta dos dois lados para separar ambientes.',
    icon: '📚',
    reference: '/referencias/estante_vazada.jpg',
    defaultModule: { width_mm: 1200, height_mm: 1800, depth_mm: 350 },
    doors: 0,
    shelves: 4,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'preto',
      frontFinish: 'preto',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'buffet_3_portas',
    family: 'sala',
    name: 'Buffet 3 portas',
    description: 'Três portas e duas prateleiras: louças e toalhas de mesa.',
    icon: '🍷',
    reference: '/referencias/buffet_3_portas.jpg',
    defaultModule: { width_mm: 1800, height_mm: 850, depth_mm: 450 },
    doors: 3,
    shelves: 2,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'freijo',
      frontFinish: 'freijo',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'cristaleira_sala',
    family: 'sala',
    name: 'Cristaleira',
    description: 'Alta, com portas e prateleiras para taças e louças finas.',
    icon: '🥂',
    reference: '/referencias/cristaleira_sala.jpg',
    defaultModule: { width_mm: 800, height_mm: 1800, depth_mm: 400 },
    doors: 2,
    shelves: 4,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_salvia',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'adega_bar',
    family: 'sala',
    name: 'Armário bar e adega',
    description: 'Duas portas e prateleiras para garrafas e copos.',
    icon: '🍾',
    reference: '/referencias/adega_bar.jpg',
    defaultModule: { width_mm: 900, height_mm: 1500, depth_mm: 450 },
    doors: 2,
    shelves: 3,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'grafite',
      frontFinish: 'vinho',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'banco_entrada',
    family: 'sala',
    name: 'Banco com sapateira',
    description: 'Banco baixo com duas portas, para a entrada da casa.',
    icon: '👟',
    reference: '/referencias/banco_entrada.jpg',
    defaultModule: { width_mm: 1000, height_mm: 450, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'estante_home',
    family: 'sala',
    name: 'Estante home theater',
    description: 'Parede inteira: nichos em cima e portas embaixo.',
    icon: '🎬',
    reference: '/referencias/estante_home.jpg',
    defaultModule: { width_mm: 2400, height_mm: 2400, depth_mm: 400 },
    doors: 2,
    shelves: 3,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    doorHeightMm: 700,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'nichos_parede',
    family: 'sala',
    name: 'Nichos de parede',
    description: 'Pequeno nicho decorativo com divisórias.',
    icon: '🖼️',
    reference: '/referencias/nichos_parede.jpg',
    defaultModule: { width_mm: 1000, height_mm: 300, depth_mm: 250 },
    doors: 0,
    shelves: 1,
    drawers: 0,
    dividers: 2,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'comoda_6_gavetas',
    family: 'quarto',
    name: 'Cômoda 6 gavetas',
    description: 'Larga, com seis gavetas para roupa dobrada.',
    icon: '🗃️',
    reference: '/referencias/comoda_6_gavetas.jpg',
    defaultModule: { width_mm: 1200, height_mm: 900, depth_mm: 500 },
    doors: 0,
    shelves: 0,
    drawers: 6,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 130,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'criado_suspenso',
    family: 'quarto',
    name: 'Criado-mudo suspenso',
    description: 'Gaveta única, fixado na parede ao lado da cama.',
    icon: '🛏️',
    reference: '/referencias/criado_suspenso.jpg',
    defaultModule: { width_mm: 450, height_mm: 250, depth_mm: 350 },
    doors: 0,
    shelves: 0,
    drawers: 1,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 190,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'cabeceira_nichos',
    family: 'quarto',
    name: 'Cabeceira com nichos',
    description: 'Painel atrás da cama, com nichos nas laterais.',
    icon: '🛏️',
    reference: '/referencias/cabeceira_nichos.jpg',
    defaultModule: { width_mm: 1800, height_mm: 1000, depth_mm: 250 },
    doors: 0,
    shelves: 1,
    drawers: 0,
    dividers: 3,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'comoda_alta_5',
    family: 'quarto',
    name: 'Cômoda alta 5 gavetas',
    description: 'Alta e estreita, para pouco espaço.',
    icon: '🗃️',
    reference: '/referencias/comoda_alta_5.jpg',
    defaultModule: { width_mm: 700, height_mm: 1100, depth_mm: 450 },
    doors: 0,
    shelves: 0,
    drawers: 5,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 180,
    defaultStyle: {
      structureFinish: 'cinza_claro',
      frontFinish: 'amadeirado_claro',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'comoda_infantil',
    family: 'quarto',
    name: 'Cômoda infantil',
    description: 'Três gavetas baixas em tom suave.',
    icon: '🧸',
    reference: '/referencias/comoda_infantil.jpg',
    defaultModule: { width_mm: 800, height_mm: 750, depth_mm: 400 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 200,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'rosa_po',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'criado_3_gavetas',
    family: 'quarto',
    name: 'Criado-mudo 3 gavetas',
    description: 'Mais alto, com três gavetas.',
    icon: '🛏️',
    reference: '/referencias/criado_3_gavetas.jpg',
    defaultModule: { width_mm: 500, height_mm: 600, depth_mm: 400 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 150,
    defaultStyle: {
      structureFinish: 'cinza_madeira',
      frontFinish: 'cinza_madeira',
      handle: 'botao',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'rack_quarto',
    family: 'quarto',
    name: 'Rack de quarto',
    description: 'Baixo, com duas portas, para a TV em frente à cama.',
    icon: '📺',
    reference: '/referencias/rack_quarto.jpg',
    defaultModule: { width_mm: 1500, height_mm: 450, depth_mm: 400 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'branco',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'comoda_portas_gavetas',
    family: 'quarto',
    name: 'Cômoda com portas e gavetas',
    description: 'Gavetas em cima e portas embaixo.',
    icon: '🗄️',
    reference: '/referencias/comoda_portas_gavetas.jpg',
    defaultModule: { width_mm: 1000, height_mm: 850, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 160,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'azul_marinho',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'banco_bau_cama',
    family: 'quarto',
    name: 'Banco baú de pé de cama',
    description: 'Banco comprido com duas portas para guardar mantas.',
    icon: '🛏️',
    reference: '/referencias/banco_bau_cama.jpg',
    defaultModule: { width_mm: 1500, height_mm: 450, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'cinza_claro',
      frontFinish: 'cinza_claro',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'trocador_infantil',
    family: 'quarto',
    name: 'Trocador infantil',
    description: 'Gavetas em cima e portas embaixo, altura de troca.',
    icon: '👶',
    reference: '/referencias/trocador_infantil.jpg',
    defaultModule: { width_mm: 1000, height_mm: 950, depth_mm: 500 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 160,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'areia',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'gabinete_1_porta',
    family: 'banheiro',
    name: 'Gabinete 1 porta',
    description: 'Compacto, uma porta e prateleira interna.',
    icon: '🚿',
    reference: '/referencias/gabinete_1_porta.jpg',
    defaultModule: { width_mm: 600, height_mm: 600, depth_mm: 450 },
    doors: 1,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'amadeirado_claro',
      handle: 'perfil',
      handleColor: 'inox',
      plinth: 'pes',
    },
  },
  {
    id: 'gabinete_suspenso',
    family: 'banheiro',
    name: 'Gabinete suspenso',
    description: 'Fixado na parede, deixa o piso livre.',
    icon: '🚿',
    reference: '/referencias/gabinete_suspenso.jpg',
    defaultModule: { width_mm: 800, height_mm: 500, depth_mm: 420 },
    doors: 2,
    shelves: 0,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'gabinete_duplo',
    family: 'banheiro',
    name: 'Gabinete duplo',
    description: 'Duas cubas: portas embaixo e gavetas em cima.',
    icon: '🚿',
    reference: '/referencias/gabinete_duplo.jpg',
    defaultModule: { width_mm: 1400, height_mm: 600, depth_mm: 480 },
    doors: 4,
    shelves: 0,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 140,
    defaultStyle: {
      structureFinish: 'off_white',
      frontFinish: 'nogueira',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'gabinete_gavetas_b',
    family: 'banheiro',
    name: 'Gabinete de gavetas',
    description: 'Três gavetas fundas, tudo à mão.',
    icon: '🚿',
    reference: '/referencias/gabinete_gavetas_b.jpg',
    defaultModule: { width_mm: 800, height_mm: 550, depth_mm: 450 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 150,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'azul_petroleo',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'pes',
    },
  },
  {
    id: 'nicho_banheiro',
    family: 'banheiro',
    name: 'Nicho de banheiro',
    description: 'Estreito e aberto, para toalhas e cestos.',
    icon: '🧴',
    reference: '/referencias/nicho_banheiro.jpg',
    defaultModule: { width_mm: 300, height_mm: 600, depth_mm: 150 },
    doors: 0,
    shelves: 2,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'aereo_banheiro',
    family: 'banheiro',
    name: 'Aéreo de banheiro',
    description: 'Armário suspenso de duas portas, acima do vaso.',
    icon: '🔝',
    reference: '/referencias/aereo_banheiro.jpg',
    defaultModule: { width_mm: 600, height_mm: 600, depth_mm: 250 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'botao',
      handleColor: 'inox',
      plinth: 'nenhum',
    },
  },
  {
    id: 'coluna_aberta_b',
    family: 'banheiro',
    name: 'Coluna aberta',
    description: 'Alta e estreita, com prateleiras abertas.',
    icon: '🧴',
    reference: '/referencias/coluna_aberta_b.jpg',
    defaultModule: { width_mm: 300, height_mm: 1700, depth_mm: 300 },
    doors: 0,
    shelves: 5,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'branco',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'bancada_aberta_b',
    family: 'banheiro',
    name: 'Bancada com prateleira',
    description: 'Aberta, com cuba de apoio e divisória.',
    icon: '🚿',
    reference: '/referencias/bancada_aberta_b.jpg',
    defaultModule: { width_mm: 1000, height_mm: 850, depth_mm: 450 },
    doors: 0,
    shelves: 1,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'gabinete_lavabo',
    family: 'banheiro',
    name: 'Gabinete de lavabo',
    description: 'Pequeno, para o lavabo social.',
    icon: '🚿',
    reference: '/referencias/gabinete_lavabo.jpg',
    defaultModule: { width_mm: 500, height_mm: 550, depth_mm: 350 },
    doors: 1,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_salvia',
      handle: 'botao',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'espelheira_led',
    family: 'banheiro',
    name: 'Espelheira com LED',
    description: 'Duas portas de espelho e luz embutida.',
    icon: '🪞',
    reference: '/referencias/espelheira_led.jpg',
    defaultModule: { width_mm: 800, height_mm: 700, depth_mm: 150 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'espelho',
      handle: 'nenhum',
      handleColor: 'inox',
      plinth: 'nenhum',
      led: true,
    },
  },
  {
    id: 'gaveteiro_escritorio',
    family: 'escritorio',
    name: 'Gaveteiro',
    description: 'Três gavetas, para ficar sob a mesa.',
    icon: '🗃️',
    reference: '/referencias/gaveteiro_escritorio.jpg',
    defaultModule: { width_mm: 450, height_mm: 650, depth_mm: 500 },
    doors: 0,
    shelves: 0,
    drawers: 3,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 190,
    defaultStyle: {
      structureFinish: 'cinza_claro',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'armario_baixo_escritorio',
    family: 'escritorio',
    name: 'Armário baixo',
    description: 'Duas portas e uma prateleira, para impressora e pastas.',
    icon: '🗄️',
    reference: '/referencias/armario_baixo_escritorio.jpg',
    defaultModule: { width_mm: 1200, height_mm: 750, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'cinza_chumbo',
      handle: 'barra',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'estante_nichos_escritorio',
    family: 'escritorio',
    name: 'Estante de nichos',
    description: 'Aberta, com cinco níveis de prateleira.',
    icon: '📚',
    reference: '/referencias/estante_nichos_escritorio.jpg',
    defaultModule: { width_mm: 1000, height_mm: 1800, depth_mm: 300 },
    doors: 0,
    shelves: 5,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'cinza_madeira',
      frontFinish: 'cinza_madeira',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'mesa_gavetas_2',
    family: 'escritorio',
    name: 'Mesa com 2 gavetas',
    description: 'Mesa de trabalho com duas gavetas largas.',
    icon: '💻',
    reference: '/referencias/mesa_gavetas_2.jpg',
    defaultModule: { width_mm: 1400, height_mm: 750, depth_mm: 650 },
    doors: 0,
    shelves: 0,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'topo' },
    drawerFrontMm: 180,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'carvalho',
      handle: 'perfil',
      handleColor: 'preto',
      plinth: 'pes',
    },
  },
  {
    id: 'armario_suspenso_escritorio',
    family: 'escritorio',
    name: 'Armário suspenso',
    description: 'Duas portas acima da mesa, sem ocupar o chão.',
    icon: '🔝',
    reference: '/referencias/armario_suspenso_escritorio.jpg',
    defaultModule: { width_mm: 1400, height_mm: 400, depth_mm: 350 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'cinza_claro',
      handle: 'cava',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'credenza',
    family: 'escritorio',
    name: 'Credenza executiva',
    description: 'Portas e gavetas: o móvel de apoio da sala do chefe.',
    icon: '💼',
    reference: '/referencias/credenza.jpg',
    defaultModule: { width_mm: 1600, height_mm: 750, depth_mm: 450 },
    doors: 2,
    shelves: 1,
    drawers: 2,
    dividers: 0,
    layout: { doorMode: 'abrir', doorAlign: 'base', drawerAlign: 'topo' },
    drawerFrontMm: 160,
    defaultStyle: {
      structureFinish: 'nogueira',
      frontFinish: 'nogueira',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'pes',
    },
  },
  {
    id: 'arquivo_gavetas',
    family: 'escritorio',
    name: 'Arquivo de gavetas',
    description: 'Quatro gavetas altas para pastas suspensas.',
    icon: '🗂️',
    reference: '/referencias/arquivo_gavetas.jpg',
    defaultModule: { width_mm: 450, height_mm: 1300, depth_mm: 500 },
    doors: 0,
    shelves: 0,
    drawers: 4,
    dividers: 0,
    layout: { doorMode: 'abrir', drawerAlign: 'base' },
    drawerFrontMm: 280,
    defaultStyle: {
      structureFinish: 'cinza_chumbo',
      frontFinish: 'cinza_chumbo',
      handle: 'perfil',
      handleColor: 'inox',
      plinth: 'recuado',
    },
  },
  {
    id: 'estante_baixa_escritorio',
    family: 'escritorio',
    name: 'Estante baixa',
    description: 'Altura de mesa, para livros e decoração.',
    icon: '📚',
    reference: '/referencias/estante_baixa_escritorio.jpg',
    defaultModule: { width_mm: 1200, height_mm: 900, depth_mm: 300 },
    doors: 0,
    shelves: 2,
    drawers: 0,
    dividers: 1,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'carvalho',
      frontFinish: 'carvalho',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'recuado',
    },
  },
  {
    id: 'balcao_atendimento',
    family: 'escritorio',
    name: 'Balcão de atendimento',
    description: 'Alto, com duas portas, para recepção.',
    icon: '🛎️',
    reference: '/referencias/balcao_atendimento.jpg',
    defaultModule: { width_mm: 1200, height_mm: 1050, depth_mm: 500 },
    doors: 2,
    shelves: 1,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'branco',
      frontFinish: 'verde_escuro',
      handle: 'barra',
      handleColor: 'dourado',
      plinth: 'recuado',
    },
  },
  {
    id: 'painel_nichos_escritorio',
    family: 'escritorio',
    name: 'Painel de nichos',
    description: 'Faixa de nichos na parede atrás da mesa.',
    icon: '🖼️',
    reference: '/referencias/painel_nichos_escritorio.jpg',
    defaultModule: { width_mm: 1800, height_mm: 600, depth_mm: 250 },
    doors: 0,
    shelves: 1,
    drawers: 0,
    dividers: 3,
    layout: ABRIR,
    defaultStyle: {
      structureFinish: 'cinza_madeira',
      frontFinish: 'cinza_madeira',
      handle: 'nenhum',
      handleColor: 'preto',
      plinth: 'nenhum',
    },
  },
  {
    id: 'personalizado',
    family: 'personalizado',
    name: 'Personalizado',
    description: 'Comece vazio e adicione cada peça manualmente.',
    icon: '✏️',
    reference: '',
    defaultModule: { width_mm: 800, height_mm: 2100, depth_mm: 560 },
    doors: 0,
    shelves: 0,
    drawers: 0,
    dividers: 0,
    layout: ABRIR,
    defaultStyle: {},
  },
];

export function getFurnitureType(id: FurnitureTypeId): FurnitureTypeDefinition {
  const found = FURNITURE_TYPES.find((type) => type.id === id);
  return found ?? FURNITURE_TYPES[FURNITURE_TYPES.length - 1];
}

export function getFamilyTypes(family: FurnitureFamilyId): FurnitureTypeDefinition[] {
  // Lavanderia é um atalho: os modelos dela também aparecem em Armário.
  return FURNITURE_TYPES.filter((type) => (family === 'lavanderia' ? type.id.includes('lavanderia') : type.family === family));
}

/**
 * O que a organização da frente exige das medidas das peças. Vem do tipo de
 * móvel, mas é passado à parte para que o formulário de peça avulsa e o
 * gerador usem a MESMA regra.
 */
export interface FrontSpec {
  layout: FrontLayout;
  drawerCount: number;
  drawerFrontMm?: number;
  doorHeightMm?: number;
}

export function frontSpecFor(type: FurnitureTypeDefinition): FrontSpec {
  return {
    layout: type.layout,
    drawerCount: type.drawers,
    drawerFrontMm: type.drawerFrontMm,
    doorHeightMm: type.doorHeightMm,
  };
}

/** Altura ocupada pelo bloco de gavetas encostado em cima ou embaixo (0 = sem bloco). */
function drawerBankMm(spec: FrontSpec | undefined): number {
  if (!spec?.layout.drawerAlign || !spec.drawerFrontMm) return 0;
  return spec.drawerCount * (spec.drawerFrontMm + DOOR_GAP_MM);
}

/**
 * Divisórias que o gerador usa: as do modelo, mais as que faltarem para a
 * prateleira não envergar. Prefere a quantidade que alinha com as portas (com 3
 * portas, 2 divisórias): é nela que a porta do meio prende a dobradiça.
 */
export function plannedDividers(
  type: FurnitureTypeDefinition,
  module: ModuleDimensions,
  thicknessMm: number,
): number {
  // Gavetas espalhadas pela altura toda: não há onde a divisória passar.
  if (type.shelves <= 0 || (type.drawers > 0 && !type.layout.drawerAlign)) return type.dividers;
  const needed = dividersNeeded(module.width_mm - thicknessMm * 2, thicknessMm);
  if (needed <= type.dividers) return type.dividers;
  if (type.layout.doorMode === 'abrir') {
    for (let count = needed; count < needed + type.doors; count += 1) {
      const bays = count + 1;
      if (type.doors % bays === 0 || bays % type.doors === 0) return count;
    }
  }
  return needed;
}

/** Quanto uma porta de correr passa por cima da vizinha, em mm. */
export const SLIDING_OVERLAP_MM = 50;

/** Folga vertical das portas de correr para trilho e cantoneira, em mm. */
export const SLIDING_HEIGHT_CLEARANCE_MM = 30;

/**
 * Altura das portas quando elas dividem a frente com um bloco de gavetas ou
 * ocupam só uma faixa. `undefined` = porta de altura cheia.
 */
function doorHeightForSpec(
  spec: FrontSpec | undefined,
  moduleHeight: number,
  thickness: number,
): number | undefined {
  if (!spec) return undefined;
  if (spec.doorHeightMm) return spec.doorHeightMm;

  const align = spec.layout.drawerAlign;
  if (!align || !spec.drawerFrontMm || spec.drawerCount <= 0) return undefined;

  const bank = spec.drawerCount * (spec.drawerFrontMm + DOOR_GAP_MM);
  const doorAlign = spec.layout.doorAlign;
  if ((align === 'base' && doorAlign === 'topo') || (align === 'topo' && doorAlign === 'base')) {
    // O bloco de gavetas ocupa uma ponta; a porta vai da folga seguinte até a outra ponta.
    return moduleHeight - thickness - bank - DOOR_GAP_MM - DOOR_GAP_MM;
  }
  return undefined;
}

/**
 * Medidas exatas que uma peça precisa ter para encaixar no módulo, dado seu
 * papel estrutural e quantas unidades dividem o mesmo vão (ex: 2 portas
 * dividem a largura da frente).
 *
 * Esta é a ÚNICA fonte da matemática de encaixe: tanto a geração automática
 * de peças (`buildTemplatePieces`) quanto o botão "usar medidas do vão" no
 * formulário consomem esta função, então as duas nunca divergem.
 */
export function suggestDimensionsForRole(
  role: PieceRole,
  module: ModuleDimensions,
  thicknessMm: number,
  quantity = 1,
  spec?: FrontSpec,
): { width_mm: number; height_mm: number; depth_mm: number } | null {
  const width = module.width_mm;
  const height = module.height_mm;
  const depth = module.depth_mm;
  const thickness = thicknessMm > 0 ? thicknessMm : 18;
  const units = Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 1;

  const interiorWidth = width - thickness * 2;
  const interiorHeight = height - thickness * 2;

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(depth) ||
    interiorWidth <= 0 ||
    interiorHeight <= 0
  ) {
    return null;
  }

  const panel = (widthValue: number, heightValue: number) => ({
    width_mm: roundMm(widthValue),
    height_mm: roundMm(heightValue),
    depth_mm: roundMm(thickness),
  });

  switch (role) {
    case 'lateral':
      return panel(depth, height);
    case 'tampo':
    case 'base':
      return panel(interiorWidth, depth);
    case 'fundo':
      return panel(interiorWidth, interiorHeight);
    case 'prateleira':
      return panel(interiorWidth, Math.max(depth - SHELF_SETBACK_MM, 100));
    case 'divisoria':
      // Com bloco de gavetas a divisória para nele: a gaveta ocupa a largura toda.
      return panel(Math.max(depth - SHELF_SETBACK_MM, 100), Math.max(interiorHeight - drawerBankMm(spec), 100));
    case 'porta': {
      if (spec?.layout.doorMode === 'correr') {
        // Portas de correr se sobrepõem: cada uma é um pouco mais larga que a fração.
        const slidingWidth = Math.ceil((width + SLIDING_OVERLAP_MM * (units - 1)) / units);
        return panel(slidingWidth, height - SLIDING_HEIGHT_CLEARANCE_MM);
      }
      const totalGap = DOOR_GAP_MM * (units + 1);
      const doorWidth = floorMm((width - totalGap) / units);
      if (doorWidth <= 0) return null;
      const doorHeight = doorHeightForSpec(spec, height, thickness);
      if (doorHeight !== undefined && doorHeight <= 0) return null;
      return panel(doorWidth, doorHeight ?? height - DOOR_GAP_MM * 2);
    }
    case 'gaveta_frente': {
      if (spec?.layout.drawerAlign && spec.drawerFrontMm) {
        return panel(interiorWidth - DOOR_GAP_MM * 2, spec.drawerFrontMm);
      }
      const totalGap = DOOR_GAP_MM * (units + 1);
      const frontHeight = floorMm((interiorHeight - totalGap) / units);
      if (frontHeight <= 0) return null;
      return panel(interiorWidth - DOOR_GAP_MM * 2, frontHeight);
    }
    default:
      return null;
  }
}

/** Comprimentos de corrediça disponíveis, em mm (maior primeiro). */
const SLIDE_LENGTHS_MM = [550, 500, 450, 400, 350, 300, 250];
/** Folga lateral para a corrediça, por lado, em mm. */
const SLIDE_CLEARANCE_MM = 13;

/**
 * Nomes das peças que formam a CAIXA da gaveta (laterais, traseira e fundo),
 * que ficam atrás da frente. Não aparecem na montagem 2D (o papel é `outro`),
 * mas entram na lista de corte e no custo — é a marcenaria real da gaveta.
 */
export const DRAWER_BOX_PART_NAMES = ['Lateral de gaveta', 'Traseira de gaveta', 'Fundo de gaveta'] as const;
const DRAWER_BOX_NAME_SET = new Set<string>(DRAWER_BOX_PART_NAMES);

/** True quando a peça `outro` é parte de caixa de gaveta (gerada, não um esquecimento do usuário). */
export function isDrawerBoxPart(name: string): boolean {
  return DRAWER_BOX_NAME_SET.has(name);
}

/**
 * Peças da caixa de UMA gaveta, dadas a largura interna do vão, a altura da
 * frente e a profundidade do módulo. Mesma geometria do closet em grade.
 */
function drawerBoxTemplates(
  interiorWidthMm: number,
  drawerFrontHeightMm: number,
  depthMm: number,
  thicknessMm: number,
): ComponentTemplate[] {
  const t = thicknessMm;
  const slideLength =
    SLIDE_LENGTHS_MM.find((length) => length <= depthMm - 50) ?? SLIDE_LENGTHS_MM[SLIDE_LENGTHS_MM.length - 1];
  const boxW = Math.max(interiorWidthMm - 2 * SLIDE_CLEARANCE_MM, 80);
  const boxH = Math.max(drawerFrontHeightMm - 50, 60);
  return [
    { name: 'Lateral de gaveta', role: 'outro', quantity: 2, width_mm: roundMm(slideLength), height_mm: roundMm(boxH), depth_mm: roundMm(t) },
    { name: 'Traseira de gaveta', role: 'outro', quantity: 1, width_mm: roundMm(Math.max(boxW - 2 * t, 40)), height_mm: roundMm(Math.max(boxH - 20, 40)), depth_mm: roundMm(t) },
    { name: 'Fundo de gaveta', role: 'outro', quantity: 1, width_mm: roundMm(Math.max(boxW - 10, 40)), height_mm: roundMm(Math.max(slideLength - 10, 40)), depth_mm: roundMm(t) },
  ];
}

/**
 * Gera a lista de peças de um móvel a partir do tipo, das medidas do módulo
 * e da espessura do material. Puro e determinístico: as mesmas entradas
 * sempre produzem exatamente a mesma lista de corte.
 */
export function buildTemplatePieces(
  typeId: FurnitureTypeId,
  module: ModuleDimensions,
  thicknessMm: number,
): ComponentTemplate[] {
  const type = getFurnitureType(typeId);
  if (typeId === 'personalizado') return [];

  const thickness = thicknessMm > 0 ? thicknessMm : 18;
  const dividers = plannedDividers(type, module, thickness);

  const planned: { name: string; role: PieceRole; quantity: number }[] = [
    { name: 'Lateral', role: 'lateral', quantity: 2 },
    { name: 'Tampo', role: 'tampo', quantity: 1 },
    { name: 'Base', role: 'base', quantity: 1 },
    { name: 'Fundo', role: 'fundo', quantity: 1 },
  ];

  if (type.shelves > 0) {
    planned.push({ name: 'Prateleira', role: 'prateleira', quantity: type.shelves * (dividers + 1) });
  }
  if (dividers > 0) {
    planned.push({ name: 'Divisória', role: 'divisoria', quantity: dividers });
  }
  if (type.doors > 0) {
    planned.push({
      name:
        type.layout.doorMode === 'correr'
          ? 'Porta de correr'
          : type.doors > 1
            ? 'Porta'
            : 'Porta única',
      role: 'porta',
      quantity: type.doors,
    });
  }
  if (type.drawers > 0) {
    planned.push({ name: 'Frente de gaveta', role: 'gaveta_frente', quantity: type.drawers });
  }

  const spec = frontSpecFor(type);
  const pieces: ComponentTemplate[] = [];
  for (const item of planned) {
    const dimensions = suggestDimensionsForRole(item.role, module, thickness, item.quantity, spec);
    if (!dimensions) continue;
    // Com divisória, a prateleira é cortada por vão: inteira ela atravessaria a divisória.
    if (item.role === 'prateleira' && dividers > 0) {
      dimensions.width_mm = floorMm(bayWidthMm(module.width_mm - thickness * 2, thickness, dividers));
    }
    pieces.push({
      name: item.name,
      role: item.role,
      quantity: item.quantity,
      ...dimensions,
    });

    // Cada gaveta ganha a caixa completa (2 laterais + traseira + fundo), para
    // a lista de corte e o custo baterem com a gaveta que a oficina monta.
    if (item.role === 'gaveta_frente' && item.quantity > 0) {
      const interiorWidth = module.width_mm - thickness * 2;
      for (const box of drawerBoxTemplates(interiorWidth, dimensions.height_mm, module.depth_mm, thickness)) {
        pieces.push({ ...box, quantity: box.quantity * item.quantity });
      }
    }
  }

  return pieces;
}
