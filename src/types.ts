/**
 * Tipos centrais do sistema de móveis planejados.
 * Espelham fielmente o schema SQL (ver supabase/schema.sql) para que o
 * TypeScript e o banco de dados nunca divirjam quanto ao formato dos dados.
 */

// ---------------------------------------------------------------------------
// Enums / Unions de domínio
// ---------------------------------------------------------------------------

export type MaterialType = 'mdf' | 'mdp' | 't-mdf';

export type HardwareUnitType = 'pç' | 'par' | 'metro';

/**
 * Papel estrutural da peça dentro do móvel. É o que permite ao motor de
 * montagem (`lib/assembly.ts`) saber ONDE cada peça se encaixa — sem isso
 * uma peça é apenas um retângulo solto sem posição definida.
 */
export type PieceRole =
  | 'lateral'
  | 'base'
  | 'tampo'
  | 'fundo'
  | 'prateleira'
  | 'porta'
  | 'divisoria'
  | 'gaveta_frente'
  | 'outro';

/**
 * Como o painel está orientado dentro do móvel, o que determina seu
 * desenho na vista frontal:
 *   - `vertical`  → painel no sentido da profundidade (lateral, divisória).
 *                   De frente aparece como uma faixa estreita = espessura.
 *   - `horizontal`→ painel deitado (base, tampo, prateleira).
 *                   De frente aparece como uma faixa baixa = espessura.
 *   - `frontal`   → painel paralelo à vista (fundo, porta, frente de gaveta).
 *                   De frente aparece com largura × altura reais.
 */
export type PieceOrientation = 'vertical' | 'horizontal' | 'frontal';

/** Dimensões externas do módulo (a "caixa" do móvel), em milímetros. */
export interface ModuleDimensions {
  width_mm: number;
  height_mm: number;
  depth_mm: number;
}

export type FurnitureTypeId =
  | 'armario_2_portas'
  | 'guarda_roupa_correr'
  | 'guarda_roupa_gavetas'
  | 'balcao_cozinha'
  | 'balcao_gaveta'
  | 'modulo_aereo'
  | 'estante_aberta'
  | 'rack_tv'
  | 'estante_portas'
  | 'comoda_gavetas'
  | 'criado_mudo'
  | 'buffet_gavetas'
  | 'guarda_roupa_4_portas'
  | 'guarda_roupa_6_portas'
  | 'guarda_roupa_correr_3'
  | 'guarda_roupa_infantil'
  | 'guarda_roupa_gavetao'
  | 'closet_aberto'
  | 'guarda_roupa_espelhado'
  | 'guarda_roupa_madeirado'
  | 'guarda_roupa_provencal'
  | 'guarda_roupa_solteiro'
  | 'armario_multiuso'
  | 'armario_lavanderia'
  | 'armario_vassoureiro'
  | 'armario_baixo_2_portas'
  | 'armario_aereo_lavanderia'
  | 'armario_aereo_basculante'
  | 'armario_roupeiro_gavetas'
  | 'armario_ferramentas'
  | 'armario_nichos'
  | 'armario_pia_lavanderia'
  | 'balcao_pia'
  | 'balcao_gaveteiro'
  | 'balcao_forno'
  | 'aereo_basculante_cozinha'
  | 'aereo_3_portas'
  | 'torre_forno_micro'
  | 'armario_geladeira'
  | 'ilha_cozinha'
  | 'balcao_lixeira'
  | 'nicho_aereo_aberto'
  | 'rack_gavetas'
  | 'rack_correr'
  | 'painel_nichos_tv'
  | 'estante_vazada'
  | 'buffet_3_portas'
  | 'cristaleira_sala'
  | 'adega_bar'
  | 'banco_entrada'
  | 'estante_home'
  | 'nichos_parede'
  | 'comoda_6_gavetas'
  | 'criado_suspenso'
  | 'cabeceira_nichos'
  | 'comoda_alta_5'
  | 'comoda_infantil'
  | 'criado_3_gavetas'
  | 'rack_quarto'
  | 'comoda_portas_gavetas'
  | 'banco_bau_cama'
  | 'trocador_infantil'
  | 'gabinete_1_porta'
  | 'gabinete_suspenso'
  | 'gabinete_duplo'
  | 'gabinete_gavetas_b'
  | 'nicho_banheiro'
  | 'aereo_banheiro'
  | 'coluna_aberta_b'
  | 'bancada_aberta_b'
  | 'gabinete_lavabo'
  | 'espelheira_led'
  | 'gaveteiro_escritorio'
  | 'armario_baixo_escritorio'
  | 'estante_nichos_escritorio'
  | 'mesa_gavetas_2'
  | 'armario_suspenso_escritorio'
  | 'credenza'
  | 'arquivo_gavetas'
  | 'estante_baixa_escritorio'
  | 'balcao_atendimento'
  | 'painel_nichos_escritorio'
  | 'guarda_roupa_3_portas'
  | 'sapateira'
  | 'armario_despensa'
  | 'balcao_cooktop'
  | 'painel_suspenso'
  | 'aparador_sala'
  | 'penteadeira'
  | 'gabinete_banheiro'
  | 'espelheira_banheiro'
  | 'coluna_banheiro'
  | 'mesa_escritorio'
  | 'armario_escritorio'
  | 'estante_escritorio'
  | 'personalizado';

/** Grupo em que o modelo aparece na tela de abertura do projeto. */
export type FurnitureFamilyId = 'guarda_roupa' | 'armario' | 'cozinha' | 'lavanderia' | 'sala' | 'quarto' | 'banheiro' | 'escritorio' | 'personalizado';

/**
 * Como a frente do móvel se organiza. É propriedade do MODELO (não do gosto do
 * usuário): muda as medidas das peças, então vem do tipo de móvel.
 */
export interface FrontLayout {
  /** `abrir`: portas lado a lado. `correr`: portas sobrepostas em trilhos. */
  doorMode: 'abrir' | 'correr';
  /** Onde as portas ficam na altura do módulo. Padrão: centralizadas. */
  doorAlign?: 'centro' | 'topo' | 'base';
  /**
   * Quando definido, as frentes de gaveta formam um bloco encostado embaixo ou
   * em cima, com folga de porta entre elas. Ausente = distribuídas no vão.
   */
  drawerAlign?: 'base' | 'topo';
}

export type HandleStyle = 'barra' | 'perfil' | 'cava' | 'botao' | 'nenhum';
/** Um dos nomes prontos (preto, inox…) ou uma cor livre em hexadecimal (#rrggbb). */
export type HandleColor = string;
export type PlinthStyle = 'nenhum' | 'recuado' | 'pes';

/**
 * Aparência do móvel: acabamentos, puxadores e detalhes. Só muda o 3D (e a
 * imagem de IA); não altera peças, medidas nem custo.
 */
export interface FurnitureStyle {
  /** Acabamento do corpo (laterais, tampo, base, prateleiras). */
  structureFinish: string;
  /** Acabamento das portas e frentes de gaveta. */
  frontFinish: string;
  handle: HandleStyle;
  handleColor: HandleColor;
  /** Rodapé: recuado (sombra embaixo) ou pés. Fica ABAIXO da altura do módulo. */
  plinth: PlinthStyle;
  /** Fita de LED (embaixo dos aéreos e nas prateleiras). */
  led: boolean;
  /** Objetos de decoração dentro do móvel (roupas, livros, louças). */
  decor: boolean;
}

// ---------------------------------------------------------------------------
// Entidades de catálogo (tabelas de referência)
// ---------------------------------------------------------------------------

export interface Material {
  id: string;
  name: string;
  /** Espessura da chapa em milímetros (ex: 15, 18, 25). */
  thickness_mm: number;
  /** Custo de aquisição de uma chapa inteira, em BRL. */
  cost_per_sheet: number;
  /** Largura da chapa padrão em milímetros (ex: 2750). */
  sheet_width_mm: number;
  /** Altura/comprimento da chapa padrão em milímetros (ex: 1850). */
  sheet_height_mm: number;
  type: MaterialType;
  /** Dono do item quando é do próprio usuário; `null`/ausente = catálogo base. */
  owner_id?: string | null;
}

export interface Hardware {
  id: string;
  name: string;
  /** Custo unitário conforme `unit_type` (por peça, par ou metro). */
  unit_cost: number;
  unit_type: HardwareUnitType;
  /** Dono do item quando é do próprio usuário; `null`/ausente = catálogo base. */
  owner_id?: string | null;
}

// ---------------------------------------------------------------------------
// Entidades de projeto (persistidas por usuário)
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  user_id: string;
  name: string;
  total_cost: number;
  created_at: string;
  furniture_type: FurnitureTypeId;
  module_width_mm: number;
  module_height_mm: number;
  module_depth_mm: number;
}

export interface ProjectComponent {
  id: string;
  project_id: string;
  name: string;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
  material_id: string;
  quantity: number;
  role: PieceRole;
}

// ---------------------------------------------------------------------------
// Modelos de trabalho usados pela engine de cálculo e pelo builder da UI.
// São um superconjunto de `ProjectComponent`, usados antes da persistência
// (ainda não têm project_id definitivo e carregam um id temporário de UI).
// ---------------------------------------------------------------------------

export interface ComponentInput {
  name: string;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
  material_id: string;
  quantity: number;
  role: PieceRole;
  /**
   * Valor de VENDA de uma unidade, definido pelo usuário. `null`/ausente =
   * o sistema calcula (custo do material da peça + margem).
   */
  unit_price?: number | null;
}

export interface FurniturePiece extends ComponentInput {
  /** Identificador local (UUID) gerado no cliente antes da persistência. */
  id: string;
}

export interface HardwareSelection {
  hardware_id: string;
  quantity: number;
}

// ---------------------------------------------------------------------------
// Resultados de cálculo
// ---------------------------------------------------------------------------

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface PieceAreaResult {
  /** Área de uma única unidade da peça, em m². */
  unitAreaM2: number;
  /** Área total considerando a quantidade da peça, em m². */
  totalAreaM2: number;
}

export interface SheetFitResult {
  /** Quantas unidades da peça cabem em uma chapa inteira, já considerando serra e desperdício. */
  piecesPerSheet: number;
  /** Se a peça, em qualquer orientação, cabe fisicamente na chapa. */
  fits: boolean;
  /** Indica se a peça precisou ser rotacionada 90° para otimizar o encaixe. */
  rotated: boolean;
  /** Quantidade bruta de peças por chapa (grade geométrica, sem fator de desperdício). */
  rawPiecesPerSheet: number;
}

export interface MaterialBudgetLine {
  material_id: string;
  materialName: string;
  totalAreaM2: number;
  /** Quantidade total de peças (somando quantity) que usam este material. */
  totalPieceCount: number;
  sheetsNeeded: number;
  costPerSheet: number;
  totalCost: number;
}

export interface HardwareBudgetLine {
  hardware_id: string;
  hardwareName: string;
  unitType: HardwareUnitType;
  quantity: number;
  unitCost: number;
  totalCost: number;
}

export interface BudgetResult {
  generatedAt: string;
  materialsBreakdown: MaterialBudgetLine[];
  hardwareBreakdown: HardwareBudgetLine[];
  totalSheetsCost: number;
  totalHardwareCost: number;
  /** Custo de fabricação (chapas + ferragens), sem margem de lucro. */
  subtotal: number;
  profitMarginPercent: number;
  profitMarginValue: number;
  /** Preço final sugerido ao cliente (subtotal + margem). */
  finalCost: number;
  totalAreaM2: number;
  totalPieceCount: number;
}

// ---------------------------------------------------------------------------
// Montagem do móvel (vista frontal 2D)
// ---------------------------------------------------------------------------

/**
 * Ponto de conexão de uma peça montada — onde outra peça pode "grudar".
 * Serve de base para o arraste com ímã (fase seguinte): ao mover uma peça,
 * basta procurar o ponto de conexão compatível mais próximo.
 */
export interface ConnectionPoint {
  id: string;
  /** Coordenadas em mm, no sistema do módulo (origem no canto superior esquerdo). */
  x_mm: number;
  y_mm: number;
  /** Face do painel onde o ponto está. */
  side: 'topo' | 'base' | 'esquerda' | 'direita';
  /** Papéis que podem se conectar neste ponto. */
  accepts: PieceRole[];
}

/**
 * Posição definida manualmente pelo usuário ao arrastar uma peça, em mm no
 * sistema de coordenadas do módulo. Sobrescreve a posição automática que o
 * papel estrutural daria àquela unidade.
 */
export interface ManualPlacement {
  x_mm: number;
  y_mm: number;
}

/**
 * Mapa de posições manuais, indexado por `placementKey(pieceId, unitIndex)` —
 * a chave é por UNIDADE, então mover a segunda prateleira de um conjunto de
 * três não desloca as outras duas.
 */
export type ManualPlacementMap = Record<string, ManualPlacement>;

/** Linha-guia exibida durante o arraste, mostrando com o que a peça alinhou. */
export interface SnapGuide {
  axis: 'x' | 'y';
  position_mm: number;
}

export interface DragSnapResult {
  x_mm: number;
  y_mm: number;
  guides: SnapGuide[];
  /** True quando o ímã puxou a peça para algum alinhamento. */
  snapped: boolean;
}

export interface AssemblyPlacement {
  /** Id da peça de origem (`FurniturePiece.id`). */
  pieceId: string;
  pieceName: string;
  role: PieceRole;
  orientation: PieceOrientation;
  /**
   * Índice da unidade quando a peça tem quantidade > 1 (ex: prateleira ×3
   * gera 3 placements com unitIndex 0, 1 e 2).
   */
  unitIndex: number;
  /** Posição na vista frontal, em mm, origem no canto superior esquerdo do módulo. */
  x_mm: number;
  y_mm: number;
  /** Tamanho ocupado na vista frontal, em mm (já considera a orientação). */
  frontWidth_mm: number;
  frontHeight_mm: number;
  /** Ordem de desenho: quanto maior, mais na frente (fundo atrás, porta na frente). */
  zIndex: number;
  /** True quando a medida da peça bate com o vão onde ela encaixa. */
  snapped: boolean;
  /** True quando a posição vem de um arraste manual, não do papel estrutural. */
  isManual: boolean;
  connectionPoints: ConnectionPoint[];
}

export interface AssemblyWarning {
  pieceId: string | null;
  severity: 'erro' | 'aviso';
  message: string;
}

// ---------------------------------------------------------------------------
// Ambientes: o móvel encaixado na foto real do cliente
// ---------------------------------------------------------------------------

/**
 * Calibração da câmera que reproduz a foto do ambiente. São os três números
 * que fazem o móvel virtual "pertencer" à foto: a abertura da lente, a altura
 * de quem fotografou e onde está a linha do horizonte na imagem.
 */
export interface CameraCalibration {
  /** Abertura VERTICAL da lente, em graus. */
  fovDeg: number;
  /** Altura da câmera em relação ao piso, em mm. */
  heightMm: number;
  /** Posição da linha do horizonte na foto: 0 = topo, 1 = base. */
  horizonFraction: number;
}

/** Posição do móvel no piso do ambiente, em relação ao eixo da câmera. */
export interface FloorPlacement {
  /** Deslocamento lateral: negativo para a esquerda, positivo para a direita. */
  offsetXMm: number;
  /** Distância entre a câmera e as costas do móvel, em mm. */
  distanceMm: number;
  /** Giro do móvel em torno do eixo vertical, em graus. */
  rotationYDeg: number;
}

/** Ajustes de luz do slide, para acompanhar a iluminação da foto. */
export interface SceneLighting {
  keyIntensity: number;
  ambientIntensity: number;
  /** De onde vem a luz principal, em graus (0 = frente, 90 = direita). */
  keyAzimuthDeg: number;
  shadowOpacity: number;
}

/** Imagem realista gerada por IA para o slide. */
export interface AiImage {
  /** dataURL (enquanto local) ou URL assinada do Storage (depois de salvo). */
  url: string;
  storagePath: string | null;
  /** Se está valendo no slide, PDF e link (o usuário pode voltar ao 3D). */
  use: boolean;
  /** Estilo escolhido na geração, para reexibir. */
  style: string;
  createdAt: string;
}

export interface AmbientePhoto {
  /** dataURL (enquanto local) ou URL pública do Storage (depois de salvo). */
  url: string;
  width_px: number;
  height_px: number;
  /** Caminho no bucket, quando já foi enviado para o Supabase. */
  storagePath: string | null;
}

/** Valor extra do orçamento definido pelo usuário (montagem, frete, projeto). */
export interface QuoteExtra {
  id: string;
  label: string;
  value: number;
}

// ---------------------------------------------------------------------------
// Ambientes 3D pré-definidos (sala, cozinha…): alternativa à foto do cliente
// ---------------------------------------------------------------------------

export type RoomTypeId = 'sala' | 'cozinha' | 'quarto' | 'escritorio' | 'banheiro';

export type RoomAssetId =
  | 'sofa'
  | 'poltrona'
  | 'mesa_centro'
  | 'rack_tv'
  | 'mesa_jantar'
  | 'cadeira'
  | 'geladeira'
  | 'fogao'
  | 'bancada'
  | 'cama_casal'
  | 'criado_mudo'
  | 'mesa_escritorio'
  | 'cadeira_escritorio'
  | 'tapete'
  | 'planta'
  | 'janela'
  | 'porta'
  | 'quadro'
  | 'cortina'
  | 'luminaria'
  | 'sofa_2'
  | 'chaise'
  | 'puff'
  | 'estante'
  | 'mesa_lateral'
  | 'aparador'
  | 'vaso_chao'
  | 'banco_bau'
  | 'mesa_redonda'
  | 'buffet'
  | 'cristaleira'
  | 'carrinho_bar'
  | 'banqueta'
  | 'cadeira_estofada'
  | 'ilha'
  | 'armario_aereo'
  | 'coifa'
  | 'lava_loucas'
  | 'maquina_lavar'
  | 'freezer'
  | 'lixeira'
  | 'armario_baixo'
  | 'torre_forno'
  | 'cama_solteiro'
  | 'beliche'
  | 'comoda'
  | 'banco_cama'
  | 'penteadeira'
  | 'berco'
  | 'cabideiro'
  | 'espelho_corpo'
  | 'arquivo'
  | 'mesa_l'
  | 'lousa'
  | 'mesa_reuniao'
  | 'cadeira_visita'
  | 'armario_alto'
  | 'vaso_sanitario'
  | 'pia_pedestal'
  | 'gabinete_banheiro'
  | 'box_chuveiro'
  | 'banheira'
  | 'espelho_banheiro'
  | 'toalheiro'
  | 'cesto_roupa'
  | 'armario_espelheira'
  | 'tapete_banheiro'
  | 'bide'
  | 'vaso_decorativo'
  | 'relogio'
  | 'prateleira'
  | 'ar_condicionado'
  | 'ventilador'
  | 'escultura'
  | 'planta_pequena';

/** Tipo de piso do cômodo: muda a textura (a cor continua sendo escolhida). */
export type FloorKind = 'madeira' | 'porcelanato';

/** Um objeto do cenário. Coordenadas em mm; origem no centro do piso. */
export interface RoomItem {
  id: string;
  asset: RoomAssetId;
  x_mm: number;
  z_mm: number;
  rotationYDeg: number;
}

export interface RoomCameraView {
  position: [number, number, number];
  target: [number, number, number];
}

/** Cenário 3D: o cômodo, os objetos e onde o móvel do projeto está. */
export interface RoomSetup {
  roomType: RoomTypeId;
  width_mm: number;
  depth_mm: number;
  height_mm: number;
  wallColor: string;
  floorColor: string;
  /** Padrão do piso. Ausente = o do tipo de ambiente. */
  floorKind?: FloorKind;
  items: RoomItem[];
  /** Posição do móvel do projeto no cômodo. */
  furniture: { x_mm: number; z_mm: number; rotationYDeg: number };
  /** Portas e gavetas abertas no slide (mostra o interior do móvel). */
  open?: boolean;
  /** Ângulo salvo para o slide; `null` = enquadramento automático. */
  view: RoomCameraView | null;
}

/** Um ambiente configurado = um slide da apresentação. */
export interface AmbienteScene {
  id: string;
  title: string;
  note: string;
  photo: AmbientePhoto | null;
  /** Presente quando o ambiente é um cenário 3D (e não uma foto). */
  room?: RoomSetup | null;
  /** Versão realista gerada por IA; quando `use`, substitui o slide. */
  aiImage?: AiImage | null;
  camera: CameraCalibration;
  placement: FloorPlacement;
  lighting: SceneLighting;
}

export interface AssemblyResult {
  module: ModuleDimensions;
  /** Organização da frente usada na montagem (portas de correr, blocos de gaveta…). */
  layout?: FrontLayout;
  /** Espessura estrutural usada nos cálculos de encaixe, em mm. */
  thickness_mm: number;
  placements: AssemblyPlacement[];
  warnings: AssemblyWarning[];
  /** Peças sem papel estrutural definido, que não entram na montagem. */
  unplacedPieceIds: string[];
  /** Vão interno livre do módulo, em mm (útil para prateleiras e gavetas). */
  interior: { width_mm: number; height_mm: number };
}
