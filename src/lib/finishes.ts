/**
 * Acabamentos, puxadores e estilo do móvel.
 *
 * A vista 3D e a imagem de IA usam estes dados para mostrar o móvel como ele
 * sai da marcenaria: cor lisa, madeira com veio, espelho, e puxadores de
 * verdade. Nada aqui muda medida, peça ou custo — é só a aparência.
 *
 * Os tons (`color`, `dark`) são os de catálogos de MDF brasileiros, escolhidos
 * para ficarem reconhecíveis ao lado da amostra física.
 */
import type {
  FurnitureStyle,
  FurnitureTypeId,
  HandleColor,
  HandleStyle,
  Material,
  PlinthStyle,
} from '../types';

export type FinishKind = 'liso' | 'madeira' | 'pedra' | 'espelho';

export interface FinishDef {
  id: string;
  name: string;
  kind: FinishKind;
  /** Cor de base, em hexadecimal. */
  color: string;
  /** Cor dos veios (madeira) ou das manchas (pedra). */
  dark?: string;
  /** Anéis de crescimento por tile de textura: mais anéis, veio mais fechado. */
  rings?: number;
  /** Intensidade do veio, de 0 a 1. */
  contrast?: number;
  roughness: number;
  /** Brilho de verniz/laca por cima da cor, de 0 a 1. */
  clearcoat?: number;
}

export const FINISHES: FinishDef[] = [
  { id: 'branco', name: 'Branco', kind: 'liso', color: '#f2f1ed', roughness: 0.55, clearcoat: 0.1 },
  { id: 'off_white', name: 'Off-white', kind: 'liso', color: '#e6dfd0', roughness: 0.55, clearcoat: 0.1 },
  { id: 'areia', name: 'Areia', kind: 'liso', color: '#d3c2a6', roughness: 0.6 },
  { id: 'cinza_claro', name: 'Cinza claro', kind: 'liso', color: '#c6c8ca', roughness: 0.55 },
  { id: 'grafite', name: 'Grafite', kind: 'liso', color: '#3e4247', roughness: 0.5, clearcoat: 0.12 },
  { id: 'preto', name: 'Preto fosco', kind: 'liso', color: '#212224', roughness: 0.6 },
  { id: 'verde_salvia', name: 'Verde sálvia', kind: 'liso', color: '#8ea58a', roughness: 0.55, clearcoat: 0.08 },
  { id: 'azul_petroleo', name: 'Azul petróleo', kind: 'liso', color: '#2f5661', roughness: 0.5, clearcoat: 0.1 },
  { id: 'terracota', name: 'Terracota', kind: 'liso', color: '#b4664b', roughness: 0.6 },
  { id: 'carvalho', name: 'Carvalho', kind: 'madeira', color: '#c39a6b', dark: '#8b6038', rings: 5, contrast: 0.7, roughness: 0.62, clearcoat: 0.12 },
  { id: 'amadeirado_claro', name: 'Madeira clara', kind: 'madeira', color: '#dbbd93', dark: '#ad8a58', rings: 4, contrast: 0.55, roughness: 0.6, clearcoat: 0.1 },
  { id: 'freijo', name: 'Freijó', kind: 'madeira', color: '#b98f59', dark: '#72502c', rings: 6, contrast: 0.8, roughness: 0.6, clearcoat: 0.12 },
  { id: 'nogueira', name: 'Nogueira', kind: 'madeira', color: '#6c4b35', dark: '#38251a', rings: 5, contrast: 0.75, roughness: 0.55, clearcoat: 0.15 },
  { id: 'cinza_madeira', name: 'Madeira cinza', kind: 'madeira', color: '#9c9489', dark: '#6b655c', rings: 5, contrast: 0.6, roughness: 0.68 },
  { id: 'cimento', name: 'Cimento', kind: 'pedra', color: '#aaa9a5', dark: '#8a8984', roughness: 0.8 },
  { id: 'bege', name: 'Bege', kind: 'liso', color: '#cdbca0', roughness: 0.6 },
  { id: 'rosa_po', name: 'Rosa pó', kind: 'liso', color: '#d9b8b0', roughness: 0.6 },
  { id: 'lilas', name: 'Lilás', kind: 'liso', color: '#b7a8c9', roughness: 0.6 },
  { id: 'azul_claro', name: 'Azul claro', kind: 'liso', color: '#a9c0d0', roughness: 0.55 },
  { id: 'azul_marinho', name: 'Azul marinho', kind: 'liso', color: '#243a5a', roughness: 0.5, clearcoat: 0.1 },
  { id: 'verde_musgo', name: 'Verde musgo', kind: 'liso', color: '#4f5f3f', roughness: 0.6 },
  { id: 'verde_escuro', name: 'Verde escuro', kind: 'liso', color: '#2f4a3c', roughness: 0.5, clearcoat: 0.1 },
  { id: 'mostarda', name: 'Mostarda', kind: 'liso', color: '#c99a2e', roughness: 0.6 },
  { id: 'vinho', name: 'Vinho', kind: 'liso', color: '#6b2b36', roughness: 0.5, clearcoat: 0.1 },
  { id: 'cafe', name: 'Café', kind: 'liso', color: '#4a3428', roughness: 0.6 },
  { id: 'cinza_chumbo', name: 'Cinza chumbo', kind: 'liso', color: '#5a5e63', roughness: 0.55 },
  { id: 'pinus_claro', name: 'Pinus claro', kind: 'madeira', color: '#e3c99b', dark: '#c19f66', rings: 4, contrast: 0.5, roughness: 0.62 },
  { id: 'cumaru', name: 'Cumaru', kind: 'madeira', color: '#8f5e3b', dark: '#55361f', rings: 5, contrast: 0.75, roughness: 0.58, clearcoat: 0.12 },
  { id: 'ebano', name: 'Ébano', kind: 'madeira', color: '#3a2c24', dark: '#1c1511', rings: 6, contrast: 0.6, roughness: 0.5, clearcoat: 0.15 },
  { id: 'marmore', name: 'Mármore branco', kind: 'pedra', color: '#e8e6e2', dark: '#b9b5ae', roughness: 0.3, clearcoat: 0.3 },
  { id: 'granito', name: 'Granito preto', kind: 'pedra', color: '#2c2d2f', dark: '#0f1011', roughness: 0.35, clearcoat: 0.3 },
  { id: 'espelho', name: 'Espelho', kind: 'espelho', color: '#cdd6da', roughness: 0.03 },
];

const FINISH_BY_ID = new Map(FINISHES.map((finish) => [finish.id, finish]));

export const DEFAULT_FINISH_ID = 'branco';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Cor livre escolhida no seletor (#rrggbb). */
export function isHexColor(value: string | undefined): value is string {
  return !!value && HEX_COLOR.test(value);
}

const customFinishes = new Map<string, FinishDef>();

export function getFinish(id: string | undefined): FinishDef {
  if (isHexColor(id)) {
    const key = id.toLowerCase();
    let custom = customFinishes.get(key);
    if (!custom) {
      custom = { id: key, name: `Cor ${key}`, kind: 'liso', color: key, roughness: 0.55, clearcoat: 0.08 };
      customFinishes.set(key, custom);
    }
    return custom;
  }
  return (id ? FINISH_BY_ID.get(id) : undefined) ?? (FINISH_BY_ID.get(DEFAULT_FINISH_ID) as FinishDef);
}

/** Acabamentos que fazem sentido no corpo do móvel (espelho só em frente). */
export const STRUCTURE_FINISHES = FINISHES.filter((finish) => finish.kind !== 'espelho');

// ---------------------------------------------------------------------------
// Puxadores
// ---------------------------------------------------------------------------

export const HANDLE_STYLES: { id: HandleStyle; label: string }[] = [
  { id: 'barra', label: 'Barra' },
  { id: 'perfil', label: 'Perfil' },
  { id: 'cava', label: 'Cava' },
  { id: 'botao', label: 'Botão' },
  { id: 'nenhum', label: 'Sem puxador' },
];

export const HANDLE_COLORS: { id: HandleColor; label: string; color: string }[] = [
  { id: 'preto', label: 'Preto', color: '#1c1c1f' },
  { id: 'inox', label: 'Inox', color: '#c9cdd1' },
  { id: 'dourado', label: 'Dourado', color: '#c8a24c' },
  { id: 'cobre', label: 'Cobre', color: '#b87350' },
  { id: 'branco', label: 'Branco', color: '#f1f1ef' },
];

export const PLINTH_STYLES: { id: PlinthStyle; label: string }[] = [
  { id: 'nenhum', label: 'Sem rodapé' },
  { id: 'recuado', label: 'Rodapé recuado' },
  { id: 'pes', label: 'Pés' },
];

/** Altura do rodapé/pés, em mm. Vem por CIMA das medidas do módulo. */
export const PLINTH_HEIGHT_MM = 80;

/** Altura em que um módulo aéreo é fixado na parede, em metros. */
export const WALL_MOUNT_HEIGHT_M = 1.4;

/** Módulos fixados na parede (sem rodapé) e a altura da base deles, em metros. */
const WALL_MOUNT_M: Partial<Record<FurnitureTypeId, number>> = {
  modulo_aereo: WALL_MOUNT_HEIGHT_M,
  espelheira_banheiro: 1.25,
  painel_suspenso: 0.35,
  armario_aereo_lavanderia: 1.4,
  armario_aereo_basculante: 1.5,
  aereo_basculante_cozinha: 1.4,
  aereo_3_portas: 1.4,
  armario_geladeira: 1.8,
  nicho_aereo_aberto: 1.3,
  painel_nichos_tv: 0.5,
  nichos_parede: 1.5,
  criado_suspenso: 0.5,
  cabeceira_nichos: 0.7,
  gabinete_suspenso: 0.5,
  nicho_banheiro: 1,
  aereo_banheiro: 1.4,
  espelheira_led: 1.2,
  armario_suspenso_escritorio: 1.3,
  painel_nichos_escritorio: 1,
};

export function isWallMounted(furnitureType: FurnitureTypeId): boolean {
  return furnitureType in WALL_MOUNT_M;
}

/** Esquemas de cor prontos: corpo + frente + puxador combinando. */
export const COLOR_SCHEMES: { id: string; label: string; structure: string; front: string; handleColor: HandleColor }[] = [
  { id: 'escandinavo', label: 'Escandinavo', structure: 'branco', front: 'amadeirado_claro', handleColor: 'inox' },
  { id: 'industrial', label: 'Industrial', structure: 'grafite', front: 'cimento', handleColor: 'cobre' },
  { id: 'classico', label: 'Clássico', structure: 'off_white', front: 'off_white', handleColor: 'dourado' },
  { id: 'natural', label: 'Natural', structure: 'freijo', front: 'carvalho', handleColor: 'preto' },
  { id: 'noturno', label: 'Noturno', structure: 'preto', front: 'nogueira', handleColor: 'dourado' },
  { id: 'jardim', label: 'Jardim', structure: 'off_white', front: 'verde_salvia', handleColor: 'dourado' },
  { id: 'mar', label: 'Mar', structure: 'branco', front: 'azul_marinho', handleColor: 'cobre' },
  { id: 'terra', label: 'Terra', structure: 'areia', front: 'terracota', handleColor: 'preto' },
  { id: 'vinho', label: 'Elegante', structure: 'cinza_claro', front: 'vinho', handleColor: 'inox' },
  { id: 'moderno', label: 'Moderno', structure: 'branco', front: 'grafite', handleColor: 'preto' },
];

/** Quanto o móvel sobe do piso: rodapé/pés, ou a altura de fixação do aéreo. */
export function furnitureLiftM(style: FurnitureStyle, furnitureType: FurnitureTypeId): number {
  const mounted = WALL_MOUNT_M[furnitureType];
  if (mounted !== undefined) return mounted;
  return style.plinth === 'nenhum' ? 0 : PLINTH_HEIGHT_MM / 1000;
}

// ---------------------------------------------------------------------------
// Estilo padrão
// ---------------------------------------------------------------------------

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Palavras do nome comercial que não batem com o nome de um acabamento. */
const FINISH_KEYWORDS: [string, string][] = [
  ['preto', 'preto'],
  ['cinza', 'cinza_claro'],
  ['amadeirado', 'freijo'],
  ['off', 'off_white'],
  ['verde', 'verde_salvia'],
  ['azul', 'azul_petroleo'],
  ['rosa', 'rosa_po'],
  ['compensado', 'pinus_claro'],
  ['pinus', 'pinus_claro'],
];

/** Acabamento que o NOME do material indica; `null` quando o nome não diz a cor. */
function knownMaterialFinish(material: Pick<Material, 'name'>): string | null {
  const name = plain(material.name);
  const exact = STRUCTURE_FINISHES.filter((finish) => name.includes(plain(finish.name))).sort(
    (a, b) => b.name.length - a.name.length,
  )[0];
  return exact?.id ?? FINISH_KEYWORDS.find(([word]) => name.includes(word))?.[1] ?? null;
}

/** Acabamento sugerido a partir do nome do material do catálogo. */
export function finishFromMaterial(material: Pick<Material, 'name' | 'type'> | undefined): string {
  if (!material) return DEFAULT_FINISH_ID;
  return knownMaterialFinish(material) ?? (material.type === 'mdp' ? 'freijo' : DEFAULT_FINISH_ID);
}

/** Pinta corpo e frentes na cor do material orçado. Espelho não é chapa: continua espelho. */
export function withMaterialColors<T extends Partial<FurnitureStyle>>(
  style: T,
  structure: Pick<Material, 'name' | 'type'> | undefined,
  front: Pick<Material, 'name' | 'type'> | undefined = structure,
): T & Pick<FurnitureStyle, 'structureFinish' | 'frontFinish'> {
  return {
    ...style,
    structureFinish: finishFromMaterial(structure),
    frontFinish: style.frontFinish === 'espelho' ? 'espelho' : finishFromMaterial(front),
  };
}

/** Distância em RGB a partir da qual duas cores são claramente diferentes para o cliente. */
const COLOR_DIFFERENCE = 60;

/** True quando a cor mostrada não é a do material orçado (ignora material sem cor no nome). */
export function differsFromMaterial(finishId: string, material: Pick<Material, 'name'> | undefined): boolean {
  const expected = material ? knownMaterialFinish(material) : null;
  if (!expected || finishId === 'espelho') return false;
  const rgb = (id: string) => [1, 3, 5].map((at) => parseInt(getFinish(id).color.slice(at, at + 2), 16));
  const [a, b] = [rgb(finishId), rgb(expected)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > COLOR_DIFFERENCE;
}

export const BASE_STYLE: FurnitureStyle = {
  structureFinish: 'branco',
  frontFinish: 'branco',
  handle: 'barra',
  handleColor: 'preto',
  plinth: 'nenhum',
  led: false,
  decor: true,
};

function knownFinish(id: string): boolean {
  return FINISH_BY_ID.has(id) || isHexColor(id);
}

/** Junta o estilo salvo (possivelmente antigo ou incompleto) com o padrão. */
export function normalizeStyle(
  value: Partial<FurnitureStyle> | null | undefined,
  fallback: Partial<FurnitureStyle> = {},
): FurnitureStyle {
  const merged = { ...BASE_STYLE, ...fallback, ...(value ?? {}) };
  return {
    ...merged,
    structureFinish: knownFinish(merged.structureFinish) ? merged.structureFinish : DEFAULT_FINISH_ID,
    frontFinish: knownFinish(merged.frontFinish) ? merged.frontFinish : DEFAULT_FINISH_ID,
  };
}

/** Nomes dos acabamentos em inglês: o prompt da IA de imagem é em inglês. */
const FINISH_EN: Record<string, string> = {
  branco: 'matte white',
  off_white: 'off-white',
  areia: 'sand beige',
  cinza_claro: 'light grey',
  grafite: 'graphite grey',
  preto: 'matte black',
  verde_salvia: 'sage green',
  azul_petroleo: 'petrol blue',
  terracota: 'terracotta',
  carvalho: 'natural oak wood grain',
  amadeirado_claro: 'light wood grain',
  freijo: 'warm freijó wood grain',
  nogueira: 'dark walnut wood grain',
  cinza_madeira: 'grey driftwood grain',
  cimento: 'burnt concrete',
  espelho: 'mirror',
  bege: 'beige',
  rosa_po: 'dusty pink',
  lilas: 'lilac',
  azul_claro: 'light blue',
  azul_marinho: 'navy blue',
  verde_musgo: 'moss green',
  verde_escuro: 'deep forest green',
  mostarda: 'mustard yellow',
  vinho: 'burgundy',
  cafe: 'coffee brown',
  cinza_chumbo: 'charcoal grey',
  pinus_claro: 'pale pine wood grain',
  cumaru: 'rich cumaru wood grain',
  ebano: 'dark ebony wood grain',
  marmore: 'white marble',
  granito: 'black granite',
};

const HANDLE_COLOR_EN: Record<string, string> = {
  preto: 'matte black',
  inox: 'brushed stainless steel',
  dourado: 'brass gold',
  cobre: 'copper',
  branco: 'white',
};

/** Descrição do móvel para o prompt da IA de imagem (em inglês). */
export function describeStyleForAi(style: FurnitureStyle, typeName: string): string {
  const structure = FINISH_EN[style.structureFinish] ?? getFinish(style.structureFinish).name.toLowerCase();
  const front = FINISH_EN[style.frontFinish] ?? getFinish(style.frontFinish).name.toLowerCase();
  const color = HANDLE_COLOR_EN[style.handleColor] ?? `custom color ${style.handleColor}`;
  const handle: Record<HandleStyle, string> = {
    barra: `bar handles in ${color}`,
    perfil: `slim full-height aluminium profile handles in ${color}`,
    cava: 'integrated finger-pull grooves (no visible handles)',
    botao: `round knobs in ${color}`,
    nenhum: 'handle-less push-to-open fronts',
  };
  const plinth: Record<PlinthStyle, string> = {
    nenhum: '',
    recuado: ' with a recessed dark plinth',
    pes: ' raised on slim legs',
  };
  return `${typeName}: carcass in ${structure}, doors/drawer fronts in ${front}, ${handle[style.handle]}${plinth[style.plinth]}${style.led ? ', with warm LED strip lighting' : ''}`;
}

/** Estilos que cada modelo herda ao ser criado. Ver `furnitureTypes.ts`. */
export type TypeStyleDefaults = Partial<FurnitureStyle>;
export type TypeStyleMap = Partial<Record<FurnitureTypeId, TypeStyleDefaults>>;
