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
  { id: 'cozinha', name: 'Cozinha', description: 'Balcões e aéreos' },
  { id: 'sala', name: 'Sala', description: 'Racks e estantes' },
  { id: 'quarto', name: 'Quarto', description: 'Cômodas e criados' },
  { id: 'banheiro', name: 'Banheiro', description: 'Gabinetes e espelheiras' },
  { id: 'escritorio', name: 'Escritório', description: 'Mesas, armários e estantes' },
  { id: 'personalizado', name: 'Do zero', description: 'Monte peça por peça' },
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
  return FURNITURE_TYPES.filter((type) => type.family === family);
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
      return panel(Math.max(depth - SHELF_SETBACK_MM, 100), interiorHeight);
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

  const planned: { name: string; role: PieceRole; quantity: number }[] = [
    { name: 'Lateral', role: 'lateral', quantity: 2 },
    { name: 'Tampo', role: 'tampo', quantity: 1 },
    { name: 'Base', role: 'base', quantity: 1 },
    { name: 'Fundo', role: 'fundo', quantity: 1 },
  ];

  if (type.shelves > 0) {
    planned.push({ name: 'Prateleira', role: 'prateleira', quantity: type.shelves });
  }
  if (type.dividers > 0) {
    planned.push({ name: 'Divisória', role: 'divisoria', quantity: type.dividers });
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
    pieces.push({
      name: item.name,
      role: item.role,
      quantity: item.quantity,
      ...dimensions,
    });
  }

  return pieces;
}
