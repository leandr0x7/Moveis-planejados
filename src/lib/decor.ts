/**
 * Decoração do interior do móvel: onde cabem roupas, livros e louças.
 *
 * O móvel vazio parece uma maquete; com cabides, livros e pratos ele parece um
 * móvel usado, e o cliente enxerga o tamanho de cada vão. Este módulo só decide
 * ONDE ficam os vãos (compartimentos) e QUE objetos vão neles — a parte de
 * desenhar fica em `FurnitureDecor.tsx`. É puro e determinístico: a mesma peça
 * sempre gera a mesma decoração, para o slide de hoje ser igual ao de amanhã.
 */
import type { Assembly3DResult } from './assembly3d';
import type { FurnitureTypeId } from '../types';

export type DecorKind = 'roupas' | 'livros' | 'louca' | 'nenhum';

export function decorKindFor(type: FurnitureTypeId): DecorKind {
  switch (type) {
    case 'armario_2_portas':
    case 'guarda_roupa_correr':
    case 'guarda_roupa_gavetas':
    case 'guarda_roupa_3_portas':
    case 'guarda_roupa_4_portas':
    case 'guarda_roupa_6_portas':
    case 'guarda_roupa_correr_3':
    case 'guarda_roupa_infantil':
    case 'guarda_roupa_gavetao':
    case 'closet_aberto':
    case 'guarda_roupa_espelhado':
    case 'guarda_roupa_madeirado':
    case 'guarda_roupa_provencal':
    case 'guarda_roupa_solteiro':
    case 'armario_roupeiro_gavetas':
      return 'roupas';
    case 'estante_aberta':
    case 'estante_portas':
    case 'estante_vazada':
    case 'estante_home':
    case 'estante_nichos_escritorio':
    case 'estante_baixa_escritorio':
    case 'armario_nichos':
    case 'painel_nichos_tv':
    case 'painel_nichos_escritorio':
    case 'cabeceira_nichos':
    case 'estante_escritorio':
    case 'armario_escritorio':
    case 'personalizado':
      return 'livros';
    case 'balcao_cozinha':
    case 'balcao_gaveta':
    case 'modulo_aereo':
    case 'buffet_gavetas':
    case 'armario_despensa':
    case 'aparador_sala':
    case 'balcao_pia':
    case 'balcao_gaveteiro':
    case 'balcao_forno':
    case 'aereo_basculante_cozinha':
    case 'aereo_3_portas':
    case 'nicho_aereo_aberto':
    case 'buffet_3_portas':
    case 'cristaleira_sala':
    case 'adega_bar':
      return 'louca';
    default:
      return 'nenhum';
  }
}

/** Vão interno livre, em mm, no sistema do módulo (origem no canto superior esquerdo da frente). */
export interface Compartment {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Vão de cima: é onde fica o varão de roupas penduradas. */
  isTopRow: boolean;
}

/** Menor altura de vão que ainda recebe objetos, em mm. */
const MIN_COMPARTMENT_HEIGHT_MM = 70;

/**
 * Divide o interior do móvel em vãos: as prateleiras cortam na altura e as
 * divisórias na largura. Os vãos ocupados por bloco de gavetas são cortados
 * fora, para a decoração não atravessar uma gaveta.
 */
export function computeCompartments(assembly3d: Assembly3DResult): Compartment[] {
  const { module, thickness_mm: t, placements } = assembly3d;
  const width = module.width_mm;
  const height = module.height_mm;

  const shelves = placements
    .filter((placement) => placement.role === 'prateleira')
    .sort((a, b) => a.min.y_mm - b.min.y_mm);

  const dividers = placements
    .filter(
      (placement) =>
        (placement.role === 'divisoria' || placement.role === 'lateral') &&
        placement.center.x_mm > t * 1.5 &&
        placement.center.x_mm < width - t * 1.5,
    )
    .sort((a, b) => a.min.x_mm - b.min.x_mm);

  const drawers = placements.filter((placement) => placement.role === 'gaveta_frente');
  let topLimit = t;
  let bottomLimit = height - t;
  if (drawers.length > 0) {
    const drawerTop = Math.min(...drawers.map((drawer) => drawer.min.y_mm));
    const drawerBottom = Math.max(...drawers.map((drawer) => drawer.min.y_mm + drawer.size.y_mm));
    const middle = height / 2;
    if ((drawerTop + drawerBottom) / 2 > middle) bottomLimit = Math.min(bottomLimit, drawerTop - 4);
    else topLimit = Math.max(topLimit, drawerBottom + 4);
  }

  const rows: { y0: number; y1: number }[] = [];
  let cursor = t;
  for (const shelf of shelves) {
    rows.push({ y0: cursor, y1: shelf.min.y_mm });
    cursor = shelf.min.y_mm + shelf.size.y_mm;
  }
  rows.push({ y0: cursor, y1: height - t });

  const columns: { x0: number; x1: number }[] = [];
  let columnCursor = t;
  for (const divider of dividers) {
    columns.push({ x0: columnCursor, x1: divider.min.x_mm });
    columnCursor = divider.min.x_mm + divider.size.x_mm;
  }
  columns.push({ x0: columnCursor, x1: width - t });

  const result: Compartment[] = [];
  let firstRowKept = true;
  for (const row of rows) {
    const y0 = Math.max(row.y0, topLimit);
    const y1 = Math.min(row.y1, bottomLimit);
    if (y1 - y0 < MIN_COMPARTMENT_HEIGHT_MM) continue;
    for (const column of columns) {
      if (column.x1 - column.x0 < 60) continue;
      result.push({ x0: column.x0, x1: column.x1, y0, y1, isTopRow: firstRowKept });
    }
    firstRowKept = false;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Conteúdo
// ---------------------------------------------------------------------------

/** Gerador pseudo-aleatório determinístico (mulberry32). */
export function makeRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromText(text: string): number {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash, 33) ^ text.charCodeAt(index);
  }
  return hash | 0;
}

export type DecorItem =
  | { type: 'rod'; x0: number; x1: number; y: number }
  | {
      type: 'garment';
      x: number;
      /** Topo da peça (mm, y para baixo) e sua altura. */
      top: number;
      height: number;
      width: number;
      thickness: number;
      color: string;
    }
  | { type: 'folded'; x: number; y: number; width: number; depth: number; height: number; color: string }
  | { type: 'book'; x: number; y: number; width: number; height: number; depth: number; color: string; tilt: number }
  | { type: 'vase'; x: number; y: number; radius: number; height: number; color: string }
  | { type: 'plant'; x: number; y: number; potRadius: number; potHeight: number; leaves: number }
  | { type: 'plates'; x: number; y: number; radius: number; count: number; color: string }
  | { type: 'mug'; x: number; y: number; radius: number; height: number; color: string }
  | { type: 'jar'; x: number; y: number; radius: number; height: number; color: string }
  | { type: 'basket'; x: number; y: number; width: number; depth: number; height: number; color: string };

const CLOTH_COLORS = ['#f0eee8', '#d9d4c7', '#b8b2a4', '#7c8a96', '#2f3b4f', '#8e9b8a', '#c9b59a', '#3b3b3f', '#a3a9b3', '#e7ded0'];
const FOLDED_COLORS = ['#eee9df', '#cfc6b4', '#8a9aa6', '#3c4658', '#a9b8a3', '#d8c7b0'];
const BOOK_COLORS = ['#2f4858', '#8a4b3d', '#d9c9a8', '#5c7a6b', '#c88b3a', '#3a3a3f', '#e8e2d4', '#7a5c7a', '#9fb4c4'];
const CERAMIC_COLORS = ['#f4f1ea', '#cfd8cf', '#d9b8a0', '#e6e0d3', '#8fa494'];

/**
 * Objetos de um vão. As medidas estão em mm e as posições são relativas ao
 * vão (`y` é a altura do chão do vão para cima, `x` a distância da esquerda).
 */
export function itemsForCompartment(
  kind: DecorKind,
  compartment: Compartment,
  random: () => number,
  index: number,
): DecorItem[] {
  const width = compartment.x1 - compartment.x0;
  const height = compartment.y1 - compartment.y0;
  const items: DecorItem[] = [];

  if (kind === 'roupas') {
    if (compartment.isTopRow && height >= 650 && width >= 250) {
      // Vão de cima: varão com cabides e roupas penduradas.
      const rodY = compartment.y0 + 70;
      items.push({ type: 'rod', x0: compartment.x0 + 6, x1: compartment.x1 - 6, y: rodY });
      const hangerCount = Math.max(Math.floor((width - 80) / 62), 1);
      for (let hanger = 0; hanger < hangerCount; hanger += 1) {
        if (random() < 0.14) continue;
        const garmentHeight = Math.min(600 + random() * 350, height - 260);
        items.push({
          type: 'garment',
          x: compartment.x0 + 40 + hanger * 62 + (random() - 0.5) * 6,
          top: rodY + 30,
          height: Math.max(garmentHeight, 200),
          width: 340 + random() * 60,
          thickness: 34 + random() * 14,
          color: CLOTH_COLORS[Math.floor(random() * CLOTH_COLORS.length)],
        });
      }
    } else if (height >= 110) {
      // Vão baixo: pilhas de roupa dobrada.
      const stackWidth = 320;
      const stacks = Math.max(Math.floor((width - 40) / (stackWidth + 30)), 1);
      for (let stack = 0; stack < stacks; stack += 1) {
        const pieces = Math.min(Math.floor((height - 20) / 55), 2 + Math.floor(random() * 4));
        for (let piece = 0; piece < pieces; piece += 1) {
          items.push({
            type: 'folded',
            x: compartment.x0 + 20 + stack * (stackWidth + 30) + stackWidth / 2,
            y: compartment.y1 - (piece * 52 + 26),
            width: stackWidth - random() * 24,
            depth: 300 + random() * 40,
            height: 48 + random() * 6,
            color: FOLDED_COLORS[Math.floor(random() * FOLDED_COLORS.length)],
          });
        }
      }
    }
    return items;
  }

  if (kind === 'livros') {
    if (index % 4 === 3) return items; // um vão vazio de vez em quando, como na vida real
    let cursor = compartment.x0 + 24;
    const limit = compartment.x1 - 24;
    const bookRow = random() < 0.8 && height >= 160;
    if (bookRow) {
      const rowWidth = (limit - cursor) * (0.4 + random() * 0.45);
      const end = cursor + rowWidth;
      while (cursor < end) {
        const thickness = 16 + random() * 26;
        const bookHeight = Math.min(height - 30, 170 + random() * 130);
        items.push({
          type: 'book',
          x: cursor + thickness / 2,
          y: compartment.y1 - bookHeight / 2,
          width: thickness,
          height: bookHeight,
          depth: 150 + random() * 60,
          color: BOOK_COLORS[Math.floor(random() * BOOK_COLORS.length)],
          tilt: 0,
        });
        cursor += thickness + 1.5;
      }
    }
    // Objeto de destaque no espaço que sobrou.
    if (limit - cursor > 90) {
      const x = cursor + 40 + random() * Math.max(limit - cursor - 100, 0);
      const pick = random();
      if (pick < 0.4 && height >= 260) {
        items.push({ type: 'plant', x, y: compartment.y1, potRadius: 42, potHeight: 80, leaves: 6 });
      } else if (pick < 0.75) {
        const vaseHeight = Math.min(height - 40, 130 + random() * 110);
        items.push({
          type: 'vase',
          x,
          y: compartment.y1,
          radius: 34 + random() * 14,
          height: vaseHeight,
          color: CERAMIC_COLORS[Math.floor(random() * CERAMIC_COLORS.length)],
        });
      } else if (height >= 200) {
        items.push({
          type: 'basket',
          x,
          y: compartment.y1,
          width: 220,
          depth: 200,
          height: Math.min(height - 40, 140),
          color: '#b9986a',
        });
      }
    }
    return items;
  }

  if (kind === 'louca') {
    if (height < 130) return items;
    let cursor = compartment.x0 + 60;
    const limit = compartment.x1 - 60;
    while (cursor < limit - 40) {
      const pick = random();
      if (pick < 0.4) {
        items.push({
          type: 'plates',
          x: cursor + 130,
          y: compartment.y1,
          radius: 125,
          count: 3 + Math.floor(random() * 4),
          color: CERAMIC_COLORS[Math.floor(random() * CERAMIC_COLORS.length)],
        });
        cursor += 290;
      } else if (pick < 0.75) {
        for (let mug = 0; mug < 3 && cursor < limit - 40; mug += 1) {
          items.push({
            type: 'mug',
            x: cursor + 42,
            y: compartment.y1,
            radius: 40,
            height: 90,
            color: CERAMIC_COLORS[Math.floor(random() * CERAMIC_COLORS.length)],
          });
          cursor += 100;
        }
        cursor += 30;
      } else {
        items.push({
          type: 'jar',
          x: cursor + 55,
          y: compartment.y1,
          radius: 55,
          height: Math.min(height - 30, 150 + random() * 60),
          color: '#e7e1d3',
        });
        cursor += 140;
      }
    }
  }

  return items;
}
