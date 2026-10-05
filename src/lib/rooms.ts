/**
 * Ambientes 3D pré-definidos: cômodos e objetos prontos.
 *
 * O marceneiro não precisa modelar sala nenhuma: escolhe o tipo de ambiente,
 * o sistema monta o cômodo com os objetos típicos e ele só encaixa o móvel do
 * projeto e arrasta o que quiser. Tudo aqui é dado e geometria simples (sem
 * arquivos de modelo), para o cenário abrir na hora e caber em qualquer
 * celular.
 *
 * Convenção: milímetros, origem no CENTRO do piso, X para a direita, Z para
 * frente (na direção de quem olha) e a parede do fundo em z = -profundidade/2.
 * Um objeto com rotação 0 "olha" para +Z, isto é, para dentro do cômodo.
 */
import type {
  FloorKind,
  ModuleDimensions,
  RoomAssetId,
  RoomCameraView,
  RoomItem,
  RoomSetup,
  RoomTypeId,
} from '../types';

export interface RoomAssetDef {
  id: RoomAssetId;
  label: string;
  /** Pegada no piso e altura, em mm. */
  width_mm: number;
  depth_mm: number;
  height_mm: number;
  /** Altura do chão até a base do objeto (janelas, quadros). */
  elevation_mm?: number;
  /** Objetos de parede nascem encostados na parede do fundo. */
  mount?: 'wall';
  /** Cômodos onde o objeto é sugerido primeiro na biblioteca. */
  rooms: RoomTypeId[];
  /** Grupo na biblioteca de objetos. */
  category: AssetCategoryId;
}

export type AssetCategoryId = 'sala' | 'jantar' | 'cozinha' | 'quarto' | 'escritorio' | 'banheiro' | 'decoracao';

export const ASSET_CATEGORIES: { id: AssetCategoryId; label: string }[] = [
  { id: 'sala', label: 'Sala de estar' },
  { id: 'jantar', label: 'Sala de jantar' },
  { id: 'cozinha', label: 'Cozinha' },
  { id: 'quarto', label: 'Quarto' },
  { id: 'escritorio', label: 'Escritório' },
  { id: 'banheiro', label: 'Banheiro' },
  { id: 'decoracao', label: 'Decoração e estrutura' },
];

export const ROOM_ASSETS: Record<RoomAssetId, RoomAssetDef> = {
  sofa: { id: 'sofa', label: 'Sofá', width_mm: 2000, depth_mm: 900, height_mm: 850, rooms: ['sala'], category: 'sala' },
  poltrona: { id: 'poltrona', label: 'Poltrona', width_mm: 850, depth_mm: 850, height_mm: 850, rooms: ['sala', 'quarto'], category: 'sala' },
  mesa_centro: { id: 'mesa_centro', label: 'Mesa de centro', width_mm: 1000, depth_mm: 550, height_mm: 400, rooms: ['sala'], category: 'sala' },
  rack_tv: { id: 'rack_tv', label: 'Rack com TV', width_mm: 1800, depth_mm: 450, height_mm: 1150, rooms: ['sala', 'quarto'], category: 'sala' },
  mesa_jantar: { id: 'mesa_jantar', label: 'Mesa de jantar', width_mm: 1600, depth_mm: 900, height_mm: 760, rooms: ['sala', 'cozinha'], category: 'jantar' },
  cadeira: { id: 'cadeira', label: 'Cadeira', width_mm: 450, depth_mm: 450, height_mm: 900, rooms: ['sala', 'cozinha'], category: 'jantar' },
  geladeira: { id: 'geladeira', label: 'Geladeira', width_mm: 700, depth_mm: 700, height_mm: 1800, rooms: ['cozinha'], category: 'cozinha' },
  fogao: { id: 'fogao', label: 'Fogão', width_mm: 600, depth_mm: 600, height_mm: 900, rooms: ['cozinha'], category: 'cozinha' },
  bancada: { id: 'bancada', label: 'Bancada com pia', width_mm: 1800, depth_mm: 600, height_mm: 900, rooms: ['cozinha'], category: 'cozinha' },
  cama_casal: { id: 'cama_casal', label: 'Cama de casal', width_mm: 1600, depth_mm: 2000, height_mm: 1000, rooms: ['quarto'], category: 'quarto' },
  criado_mudo: { id: 'criado_mudo', label: 'Criado-mudo', width_mm: 450, depth_mm: 400, height_mm: 500, rooms: ['quarto'], category: 'quarto' },
  mesa_escritorio: { id: 'mesa_escritorio', label: 'Mesa de escritório', width_mm: 1400, depth_mm: 700, height_mm: 750, rooms: ['escritorio'], category: 'escritorio' },
  cadeira_escritorio: { id: 'cadeira_escritorio', label: 'Cadeira de escritório', width_mm: 600, depth_mm: 600, height_mm: 1000, rooms: ['escritorio'], category: 'escritorio' },
  tapete: { id: 'tapete', label: 'Tapete', width_mm: 2000, depth_mm: 1400, height_mm: 15, rooms: ['sala', 'quarto'], category: 'decoracao' },
  planta: { id: 'planta', label: 'Planta', width_mm: 400, depth_mm: 400, height_mm: 1200, rooms: ['sala', 'escritorio', 'quarto'], category: 'decoracao' },
  janela: { id: 'janela', label: 'Janela', width_mm: 1200, depth_mm: 100, height_mm: 1200, elevation_mm: 900, mount: 'wall', rooms: ['sala', 'cozinha', 'quarto', 'escritorio'], category: 'decoracao' },
  porta: { id: 'porta', label: 'Porta', width_mm: 900, depth_mm: 100, height_mm: 2100, mount: 'wall', rooms: ['sala', 'cozinha', 'quarto', 'escritorio'], category: 'decoracao' },
  quadro: { id: 'quadro', label: 'Quadro', width_mm: 800, depth_mm: 40, height_mm: 600, elevation_mm: 1300, mount: 'wall', rooms: ['sala', 'quarto', 'escritorio', 'cozinha'], category: 'decoracao' },
  cortina: { id: 'cortina', label: 'Cortina', width_mm: 1900, depth_mm: 120, height_mm: 2450, mount: 'wall', rooms: ['sala', 'quarto', 'escritorio', 'cozinha'], category: 'decoracao' },
  luminaria: { id: 'luminaria', label: 'Luminária de piso', width_mm: 380, depth_mm: 380, height_mm: 1600, rooms: ['sala', 'quarto', 'escritorio'], category: 'decoracao' },
  sofa_2: { id: 'sofa_2', label: 'Sofá 2 lugares', width_mm: 1500, depth_mm: 850, height_mm: 850, rooms: ['sala'], category: 'sala' },
  chaise: { id: 'chaise', label: 'Chaise', width_mm: 1600, depth_mm: 850, height_mm: 850, rooms: ['sala'], category: 'sala' },
  puff: { id: 'puff', label: 'Puff', width_mm: 500, depth_mm: 500, height_mm: 420, rooms: ['sala'], category: 'sala' },
  estante: { id: 'estante', label: 'Estante de livros', width_mm: 900, depth_mm: 350, height_mm: 2000, rooms: ['sala'], category: 'sala' },
  mesa_lateral: { id: 'mesa_lateral', label: 'Mesa lateral', width_mm: 450, depth_mm: 450, height_mm: 550, rooms: ['sala'], category: 'sala' },
  aparador: { id: 'aparador', label: 'Aparador', width_mm: 1500, depth_mm: 400, height_mm: 850, rooms: ['sala'], category: 'sala' },
  vaso_chao: { id: 'vaso_chao', label: 'Vaso de chão', width_mm: 350, depth_mm: 350, height_mm: 800, rooms: ['sala'], category: 'sala' },
  banco_bau: { id: 'banco_bau', label: 'Banco baú', width_mm: 1000, depth_mm: 400, height_mm: 450, rooms: ['sala'], category: 'sala' },
  mesa_redonda: { id: 'mesa_redonda', label: 'Mesa redonda', width_mm: 1100, depth_mm: 1100, height_mm: 760, rooms: ['sala', 'cozinha'], category: 'jantar' },
  buffet: { id: 'buffet', label: 'Buffet', width_mm: 1600, depth_mm: 450, height_mm: 900, rooms: ['sala', 'cozinha'], category: 'jantar' },
  cristaleira: { id: 'cristaleira', label: 'Cristaleira', width_mm: 1000, depth_mm: 400, height_mm: 1900, rooms: ['sala', 'cozinha'], category: 'jantar' },
  carrinho_bar: { id: 'carrinho_bar', label: 'Carrinho de bar', width_mm: 700, depth_mm: 450, height_mm: 900, rooms: ['sala', 'cozinha'], category: 'jantar' },
  banqueta: { id: 'banqueta', label: 'Banqueta', width_mm: 380, depth_mm: 380, height_mm: 700, rooms: ['sala', 'cozinha'], category: 'jantar' },
  cadeira_estofada: { id: 'cadeira_estofada', label: 'Cadeira estofada', width_mm: 480, depth_mm: 520, height_mm: 950, rooms: ['sala', 'cozinha'], category: 'jantar' },
  ilha: { id: 'ilha', label: 'Ilha de cozinha', width_mm: 1500, depth_mm: 800, height_mm: 900, rooms: ['cozinha'], category: 'cozinha' },
  armario_aereo: { id: 'armario_aereo', label: 'Armário aéreo', width_mm: 1200, depth_mm: 350, height_mm: 700, elevation_mm: 1400, mount: 'wall', rooms: ['cozinha'], category: 'cozinha' },
  coifa: { id: 'coifa', label: 'Coifa', width_mm: 600, depth_mm: 500, height_mm: 800, elevation_mm: 1650, mount: 'wall', rooms: ['cozinha'], category: 'cozinha' },
  lava_loucas: { id: 'lava_loucas', label: 'Lava-louças', width_mm: 600, depth_mm: 600, height_mm: 850, rooms: ['cozinha'], category: 'cozinha' },
  maquina_lavar: { id: 'maquina_lavar', label: 'Máquina de lavar', width_mm: 600, depth_mm: 650, height_mm: 850, rooms: ['cozinha'], category: 'cozinha' },
  freezer: { id: 'freezer', label: 'Freezer horizontal', width_mm: 900, depth_mm: 650, height_mm: 850, rooms: ['cozinha'], category: 'cozinha' },
  lixeira: { id: 'lixeira', label: 'Lixeira', width_mm: 300, depth_mm: 300, height_mm: 600, rooms: ['cozinha'], category: 'cozinha' },
  armario_baixo: { id: 'armario_baixo', label: 'Armário baixo', width_mm: 1200, depth_mm: 600, height_mm: 900, rooms: ['cozinha'], category: 'cozinha' },
  torre_forno: { id: 'torre_forno', label: 'Torre de forno', width_mm: 600, depth_mm: 600, height_mm: 2100, rooms: ['cozinha'], category: 'cozinha' },
  cama_solteiro: { id: 'cama_solteiro', label: 'Cama de solteiro', width_mm: 900, depth_mm: 2000, height_mm: 900, rooms: ['quarto'], category: 'quarto' },
  beliche: { id: 'beliche', label: 'Beliche', width_mm: 900, depth_mm: 2000, height_mm: 1650, rooms: ['quarto'], category: 'quarto' },
  comoda: { id: 'comoda', label: 'Cômoda', width_mm: 1000, depth_mm: 450, height_mm: 900, rooms: ['quarto'], category: 'quarto' },
  banco_cama: { id: 'banco_cama', label: 'Banco para pé da cama', width_mm: 1400, depth_mm: 400, height_mm: 450, rooms: ['quarto'], category: 'quarto' },
  penteadeira: { id: 'penteadeira', label: 'Penteadeira', width_mm: 1000, depth_mm: 450, height_mm: 1600, rooms: ['quarto'], category: 'quarto' },
  berco: { id: 'berco', label: 'Berço', width_mm: 700, depth_mm: 1300, height_mm: 900, rooms: ['quarto'], category: 'quarto' },
  cabideiro: { id: 'cabideiro', label: 'Cabideiro', width_mm: 500, depth_mm: 500, height_mm: 1750, rooms: ['quarto'], category: 'quarto' },
  espelho_corpo: { id: 'espelho_corpo', label: 'Espelho de corpo inteiro', width_mm: 500, depth_mm: 40, height_mm: 1600, elevation_mm: 100, mount: 'wall', rooms: ['quarto'], category: 'quarto' },
  arquivo: { id: 'arquivo', label: 'Gaveteiro / arquivo', width_mm: 450, depth_mm: 550, height_mm: 700, rooms: ['escritorio'], category: 'escritorio' },
  mesa_l: { id: 'mesa_l', label: 'Mesa em L', width_mm: 1800, depth_mm: 1500, height_mm: 750, rooms: ['escritorio'], category: 'escritorio' },
  lousa: { id: 'lousa', label: 'Lousa', width_mm: 1200, depth_mm: 40, height_mm: 900, elevation_mm: 1000, mount: 'wall', rooms: ['escritorio'], category: 'escritorio' },
  mesa_reuniao: { id: 'mesa_reuniao', label: 'Mesa de reunião', width_mm: 2000, depth_mm: 1000, height_mm: 760, rooms: ['escritorio'], category: 'escritorio' },
  cadeira_visita: { id: 'cadeira_visita', label: 'Cadeira de visita', width_mm: 500, depth_mm: 500, height_mm: 900, rooms: ['escritorio'], category: 'escritorio' },
  armario_alto: { id: 'armario_alto', label: 'Armário alto', width_mm: 900, depth_mm: 450, height_mm: 1800, rooms: ['escritorio'], category: 'escritorio' },
  vaso_sanitario: { id: 'vaso_sanitario', label: 'Vaso sanitário', width_mm: 400, depth_mm: 700, height_mm: 780, rooms: ['banheiro'], category: 'banheiro' },
  pia_pedestal: { id: 'pia_pedestal', label: 'Pia com coluna', width_mm: 500, depth_mm: 400, height_mm: 950, rooms: ['banheiro'], category: 'banheiro' },
  gabinete_banheiro: { id: 'gabinete_banheiro', label: 'Gabinete com cuba', width_mm: 800, depth_mm: 480, height_mm: 1050, rooms: ['banheiro'], category: 'banheiro' },
  box_chuveiro: { id: 'box_chuveiro', label: 'Box de chuveiro', width_mm: 900, depth_mm: 900, height_mm: 2050, rooms: ['banheiro'], category: 'banheiro' },
  banheira: { id: 'banheira', label: 'Banheira', width_mm: 1700, depth_mm: 750, height_mm: 580, rooms: ['banheiro'], category: 'banheiro' },
  espelho_banheiro: { id: 'espelho_banheiro', label: 'Espelho de banheiro', width_mm: 700, depth_mm: 30, height_mm: 900, elevation_mm: 1100, mount: 'wall', rooms: ['banheiro'], category: 'banheiro' },
  toalheiro: { id: 'toalheiro', label: 'Toalheiro', width_mm: 600, depth_mm: 120, height_mm: 800, elevation_mm: 900, mount: 'wall', rooms: ['banheiro'], category: 'banheiro' },
  cesto_roupa: { id: 'cesto_roupa', label: 'Cesto de roupa', width_mm: 400, depth_mm: 300, height_mm: 600, rooms: ['banheiro'], category: 'banheiro' },
  armario_espelheira: { id: 'armario_espelheira', label: 'Espelheira', width_mm: 600, depth_mm: 150, height_mm: 700, elevation_mm: 1300, mount: 'wall', rooms: ['banheiro'], category: 'banheiro' },
  tapete_banheiro: { id: 'tapete_banheiro', label: 'Tapete de banheiro', width_mm: 600, depth_mm: 400, height_mm: 15, rooms: ['banheiro'], category: 'banheiro' },
  bide: { id: 'bide', label: 'Bidê', width_mm: 400, depth_mm: 600, height_mm: 400, rooms: ['banheiro'], category: 'banheiro' },
  vaso_decorativo: { id: 'vaso_decorativo', label: 'Vaso decorativo', width_mm: 300, depth_mm: 300, height_mm: 650, rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  relogio: { id: 'relogio', label: 'Relógio de parede', width_mm: 500, depth_mm: 30, height_mm: 500, elevation_mm: 1800, mount: 'wall', rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  prateleira: { id: 'prateleira', label: 'Prateleira de parede', width_mm: 1000, depth_mm: 250, height_mm: 330, elevation_mm: 1500, mount: 'wall', rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  ar_condicionado: { id: 'ar_condicionado', label: 'Ar-condicionado', width_mm: 900, depth_mm: 250, height_mm: 300, elevation_mm: 2200, mount: 'wall', rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  ventilador: { id: 'ventilador', label: 'Ventilador de coluna', width_mm: 450, depth_mm: 450, height_mm: 1300, rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  escultura: { id: 'escultura', label: 'Escultura', width_mm: 300, depth_mm: 300, height_mm: 500, rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
  planta_pequena: { id: 'planta_pequena', label: 'Planta pequena', width_mm: 300, depth_mm: 300, height_mm: 500, rooms: ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'], category: 'decoracao' },
};

export const ROOM_ASSET_ORDER: RoomAssetId[] = [
  'sofa',
  'poltrona',
  'mesa_centro',
  'rack_tv',
  'mesa_jantar',
  'cadeira',
  'geladeira',
  'fogao',
  'bancada',
  'cama_casal',
  'criado_mudo',
  'mesa_escritorio',
  'cadeira_escritorio',
  'tapete',
  'planta',
  'luminaria',
  'quadro',
  'cortina',
  'janela',
  'porta',
  'sofa_2',
  'chaise',
  'puff',
  'estante',
  'mesa_lateral',
  'aparador',
  'vaso_chao',
  'banco_bau',
  'mesa_redonda',
  'buffet',
  'cristaleira',
  'carrinho_bar',
  'banqueta',
  'cadeira_estofada',
  'ilha',
  'armario_aereo',
  'coifa',
  'lava_loucas',
  'maquina_lavar',
  'freezer',
  'lixeira',
  'armario_baixo',
  'torre_forno',
  'cama_solteiro',
  'beliche',
  'comoda',
  'banco_cama',
  'penteadeira',
  'berco',
  'cabideiro',
  'espelho_corpo',
  'arquivo',
  'mesa_l',
  'lousa',
  'mesa_reuniao',
  'cadeira_visita',
  'armario_alto',
  'vaso_sanitario',
  'pia_pedestal',
  'gabinete_banheiro',
  'box_chuveiro',
  'banheira',
  'espelho_banheiro',
  'toalheiro',
  'cesto_roupa',
  'armario_espelheira',
  'tapete_banheiro',
  'bide',
  'vaso_decorativo',
  'relogio',
  'prateleira',
  'ar_condicionado',
  'ventilador',
  'escultura',
  'planta_pequena',
];

export interface RoomPreset {
  id: RoomTypeId;
  label: string;
  hint: string;
  width_mm: number;
  depth_mm: number;
  height_mm: number;
  wallColor: string;
  floorColor: string;
  floorKind: FloorKind;
  /** Objetos iniciais; posições relativas à metade do cômodo (-1 a 1). */
  items: { asset: RoomAssetId; fx: number; fz: number; rotationYDeg: number }[];
}

export const ROOM_PRESETS: Record<RoomTypeId, RoomPreset> = {
  sala: {
    id: 'sala',
    label: 'Sala de estar',
    hint: 'Sofá, rack com TV e mesa de centro',
    width_mm: 4500,
    depth_mm: 4000,
    height_mm: 2700,
    wallColor: '#ece7dd',
    floorColor: '#b99a75',
    floorKind: 'madeira',
    items: [
      { asset: 'tapete', fx: 0.05, fz: 0.15, rotationYDeg: 0 },
      { asset: 'sofa', fx: 0.05, fz: 0.62, rotationYDeg: 180 },
      { asset: 'mesa_centro', fx: 0.05, fz: 0.15, rotationYDeg: 0 },
      { asset: 'rack_tv', fx: 0.05, fz: -0.85, rotationYDeg: 0 },
      { asset: 'poltrona', fx: -0.7, fz: 0.2, rotationYDeg: 90 },
      { asset: 'planta', fx: 0.85, fz: -0.8, rotationYDeg: 0 },
      { asset: 'luminaria', fx: -0.88, fz: -0.72, rotationYDeg: 0 },
      { asset: 'janela', fx: 0.6, fz: -1, rotationYDeg: 0 },
      { asset: 'cortina', fx: 0.6, fz: -1, rotationYDeg: 0 },
      { asset: 'quadro', fx: -1, fz: 0.1, rotationYDeg: 90 },
    ],
  },
  cozinha: {
    id: 'cozinha',
    label: 'Cozinha',
    hint: 'Bancada, fogão, geladeira e mesa',
    width_mm: 3800,
    depth_mm: 3200,
    height_mm: 2700,
    wallColor: '#f1efe8',
    floorColor: '#c9c4b8',
    floorKind: 'porcelanato',
    items: [
      { asset: 'bancada', fx: -0.35, fz: -0.85, rotationYDeg: 0 },
      { asset: 'fogao', fx: 0.2, fz: -0.85, rotationYDeg: 0 },
      { asset: 'geladeira', fx: 0.75, fz: -0.85, rotationYDeg: 0 },
      { asset: 'mesa_jantar', fx: -0.1, fz: 0.35, rotationYDeg: 0 },
      { asset: 'cadeira', fx: -0.35, fz: 0.3, rotationYDeg: 90 },
      { asset: 'cadeira', fx: 0.15, fz: 0.3, rotationYDeg: -90 },
      { asset: 'janela', fx: -0.35, fz: -1, rotationYDeg: 0 },
      { asset: 'cortina', fx: -0.35, fz: -1, rotationYDeg: 0 },
    ],
  },
  quarto: {
    id: 'quarto',
    label: 'Quarto',
    hint: 'Cama, criados-mudos e tapete',
    width_mm: 3800,
    depth_mm: 3600,
    height_mm: 2700,
    wallColor: '#e9e4f0',
    floorColor: '#a88a68',
    floorKind: 'madeira',
    items: [
      { asset: 'tapete', fx: 0, fz: -0.1, rotationYDeg: 0 },
      { asset: 'cama_casal', fx: 0, fz: -0.45, rotationYDeg: 0 },
      { asset: 'criado_mudo', fx: -0.42, fz: -0.9, rotationYDeg: 0 },
      { asset: 'criado_mudo', fx: 0.42, fz: -0.9, rotationYDeg: 0 },
      { asset: 'janela', fx: 0.62, fz: -1, rotationYDeg: 0 },
      { asset: 'cortina', fx: 0.62, fz: -1, rotationYDeg: 0 },
      { asset: 'quadro', fx: 0, fz: -1, rotationYDeg: 0 },
      { asset: 'luminaria', fx: -0.88, fz: 0.7, rotationYDeg: 0 },
      { asset: 'porta', fx: -1, fz: 0.5, rotationYDeg: 90 },
    ],
  },
  escritorio: {
    id: 'escritorio',
    label: 'Escritório',
    hint: 'Mesa, cadeira e planta',
    width_mm: 3400,
    depth_mm: 3000,
    height_mm: 2700,
    wallColor: '#e6ebe7',
    floorColor: '#b9a78d',
    floorKind: 'madeira',
    items: [
      { asset: 'mesa_escritorio', fx: 0, fz: -0.75, rotationYDeg: 0 },
      { asset: 'cadeira_escritorio', fx: 0, fz: -0.35, rotationYDeg: 180 },
      { asset: 'planta', fx: 0.85, fz: -0.85, rotationYDeg: 0 },
      { asset: 'luminaria', fx: -0.88, fz: 0.6, rotationYDeg: 0 },
      { asset: 'janela', fx: -0.45, fz: -1, rotationYDeg: 0 },
      { asset: 'cortina', fx: -0.45, fz: -1, rotationYDeg: 0 },
      { asset: 'quadro', fx: 0.35, fz: -1, rotationYDeg: 0 },
    ],
  },
  banheiro: {
    id: 'banheiro',
    label: 'Banheiro',
    hint: 'Vaso, gabinete com cuba e box',
    width_mm: 2600,
    depth_mm: 2400,
    height_mm: 2700,
    wallColor: '#e8eef0',
    floorColor: '#cfd3d4',
    floorKind: 'porcelanato',
    items: [
      { asset: 'gabinete_banheiro', fx: -0.35, fz: -0.9, rotationYDeg: 0 },
      { asset: 'espelho_banheiro', fx: -0.35, fz: -1, rotationYDeg: 0 },
      { asset: 'vaso_sanitario', fx: 0.15, fz: -0.85, rotationYDeg: 0 },
      { asset: 'box_chuveiro', fx: 0.7, fz: -0.6, rotationYDeg: 0 },
      { asset: 'toalheiro', fx: 1, fz: 0.3, rotationYDeg: -90 },
      { asset: 'tapete_banheiro', fx: 0, fz: 0.2, rotationYDeg: 0 },
      { asset: 'cesto_roupa', fx: 0.8, fz: 0.75, rotationYDeg: 0 },
      { asset: 'porta', fx: -1, fz: 0.5, rotationYDeg: 90 },
    ],
  },
};

export const ROOM_TYPE_ORDER: RoomTypeId[] = ['sala', 'cozinha', 'quarto', 'escritorio', 'banheiro'];

export const ROOM_LIMITS = {
  WIDTH_MIN_MM: 1500,
  WIDTH_MAX_MM: 12000,
  DEPTH_MIN_MM: 1500,
  DEPTH_MAX_MM: 12000,
  HEIGHT_MIN_MM: 2200,
  HEIGHT_MAX_MM: 4000,
} as const;

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Pegada de um objeto no piso, considerando o giro (em passos de 90° é exata). */
export function footprintMm(
  widthMm: number,
  depthMm: number,
  rotationYDeg: number,
): { halfX: number; halfZ: number } {
  const radians = (rotationYDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  // Arredonda o resíduo de ponto flutuante (cos 90° ≈ 6e-17) para as
  // medidas continuarem inteiras nos giros de 90°.
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return {
    halfX: round((widthMm * cos + depthMm * sin) / 2),
    halfZ: round((widthMm * sin + depthMm * cos) / 2),
  };
}

/** Mantém o centro do objeto de forma que a pegada inteira fique dentro do cômodo. */
export function clampToRoom(
  x_mm: number,
  z_mm: number,
  halfX: number,
  halfZ: number,
  room: Pick<RoomSetup, 'width_mm' | 'depth_mm'>,
): { x_mm: number; z_mm: number } {
  const limitX = Math.max(room.width_mm / 2 - halfX, 0);
  const limitZ = Math.max(room.depth_mm / 2 - halfZ, 0);
  return {
    x_mm: Math.round(clamp(x_mm, -limitX, limitX)),
    z_mm: Math.round(clamp(z_mm, -limitZ, limitZ)),
  };
}

export function assetFootprint(item: Pick<RoomItem, 'asset' | 'rotationYDeg'>) {
  const def = ROOM_ASSETS[item.asset];
  return footprintMm(def.width_mm, def.depth_mm, item.rotationYDeg);
}

/** Cria um objeto novo perto do centro do cômodo. */
export function createRoomItem(asset: RoomAssetId, room: RoomSetup): RoomItem {
  const def = ROOM_ASSETS[asset];
  const isWallMounted = def.mount === 'wall';
  const base: RoomItem = {
    id: newId(),
    asset,
    x_mm: 0,
    z_mm: isWallMounted ? -room.depth_mm / 2 : 0,
    rotationYDeg: 0,
  };
  const { halfX, halfZ } = footprintMm(def.width_mm, def.depth_mm, 0);
  return { ...base, ...clampToRoom(base.x_mm, base.z_mm, halfX, halfZ, room) };
}

/** Abertura vertical da câmera do cenário, compartilhada com o canvas. */
export const ROOM_CAMERA_FOV_DEG = 45;

/** Câmera que enquadra o cômodo inteiro a partir de um dos cantos da frente. */
export function defaultRoomView(
  room: Pick<RoomSetup, 'width_mm' | 'depth_mm' | 'height_mm'>,
  /** Largura ÷ altura do quadro. O slide é 16:9; o editor mede o dele. */
  aspect = 16 / 9,
): RoomCameraView {
  const w = room.width_mm / 1000;
  const d = room.depth_mm / 1000;
  const h = room.height_mm / 1000;
  const target: [number, number, number] = [-w * 0.03, h * 0.3, 0];

  // Afasta a câmera até a esfera que envolve o cômodo caber no quadro (lente de
  // 45°), a partir de um canto da frente. Proporcional ao tamanho, então uma
  // cozinha pequena e uma sala grande ficam igualmente enquadradas.
  const radius = Math.hypot(w, h, d) / 2;
  // Em quadro estreito o limite é a abertura horizontal, não a vertical.
  const verticalFov = (ROOM_CAMERA_FOV_DEG * Math.PI) / 180;
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(aspect, 0.1));
  const distance = (radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2)) * 0.68;
  const direction: [number, number, number] = [0.5, 0.38, 0.78];
  const length = Math.hypot(...direction);

  return {
    position: [
      target[0] + (direction[0] / length) * distance,
      target[1] + (direction[1] / length) * distance,
      target[2] + (direction[2] / length) * distance,
    ],
    target,
  };
}

/**
 * Monta o cenário de um tipo de ambiente com o móvel do projeto já encostado
 * na parede do fundo, do lado esquerdo — onde há espaço livre na maioria dos
 * presets. O usuário arrasta para onde quiser.
 */
export function createRoomSetup(type: RoomTypeId, furniture: ModuleDimensions): RoomSetup {
  const preset = ROOM_PRESETS[type];
  const base = {
    width_mm: preset.width_mm,
    depth_mm: preset.depth_mm,
    height_mm: preset.height_mm,
  };

  const items: RoomItem[] = preset.items.map((entry) => {
    const def = ROOM_ASSETS[entry.asset];
    const { halfX, halfZ } = footprintMm(def.width_mm, def.depth_mm, entry.rotationYDeg);
    // Objetos na parede do fundo (fz = -1) ou da esquerda (fx = -1) encostam
    // nela, em vez de atravessá-la.
    const x = entry.fx <= -0.999 ? -base.width_mm / 2 + halfX : (entry.fx * base.width_mm) / 2;
    const z = entry.fz <= -0.999 ? -base.depth_mm / 2 + halfZ : (entry.fz * base.depth_mm) / 2;
    return {
      id: newId(),
      asset: entry.asset,
      rotationYDeg: entry.rotationYDeg,
      ...clampToRoom(x, z, halfX, halfZ, base),
    };
  });

  const furnitureHalf = footprintMm(furniture.width_mm, furniture.depth_mm, 0);
  const furniturePosition = clampToRoom(
    -base.width_mm / 2 + furnitureHalf.halfX + 100,
    -base.depth_mm / 2 + furnitureHalf.halfZ,
    furnitureHalf.halfX,
    furnitureHalf.halfZ,
    base,
  );

  const setup: RoomSetup = {
    roomType: type,
    ...base,
    wallColor: preset.wallColor,
    floorColor: preset.floorColor,
    floorKind: preset.floorKind,
    items,
    furniture: { ...furniturePosition, rotationYDeg: 0 },
    view: null,
  };
  return setup;
}

/** Normaliza um cenário vindo do banco, completando o que faltar. */
export function normalizeRoomSetup(value: Partial<RoomSetup> | null | undefined, furniture: ModuleDimensions): RoomSetup {
  const type: RoomTypeId =
    value?.roomType && value.roomType in ROOM_PRESETS ? value.roomType : 'sala';
  const fallback = createRoomSetup(type, furniture);
  return {
    ...fallback,
    ...value,
    roomType: type,
    items: Array.isArray(value?.items) ? (value.items as RoomItem[]) : fallback.items,
    furniture: { ...fallback.furniture, ...(value?.furniture ?? {}) },
    view: value?.view ?? null,
  };
}

/** Distância até a parede em que o objeto "gruda" nela ao ser arrastado. */
export const WALL_SNAP_MM = 150;

/**
 * Posição final de um objeto arrastado: dentro do cômodo, alinhada à grade de
 * 50mm e encostada na parede quando chega perto — assim o móvel fica rente
 * sem o usuário precisar acertar o milímetro.
 */
export function snapToRoom(
  x_mm: number,
  z_mm: number,
  halfX: number,
  halfZ: number,
  room: Pick<RoomSetup, 'width_mm' | 'depth_mm'>,
): { x_mm: number; z_mm: number } {
  const limitX = Math.max(room.width_mm / 2 - halfX, 0);
  const limitZ = Math.max(room.depth_mm / 2 - halfZ, 0);
  let x = Math.round(x_mm / 50) * 50;
  let z = Math.round(z_mm / 50) * 50;

  if (Math.abs(x + limitX) < WALL_SNAP_MM) x = -limitX;
  else if (Math.abs(x - limitX) < WALL_SNAP_MM) x = limitX;
  if (Math.abs(z + limitZ) < WALL_SNAP_MM) z = -limitZ;
  else if (Math.abs(z - limitZ) < WALL_SNAP_MM) z = limitZ;

  return { x_mm: Math.round(clamp(x, -limitX, limitX)), z_mm: Math.round(clamp(z, -limitZ, limitZ)) };
}
