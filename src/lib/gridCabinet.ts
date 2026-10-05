/**
 * Móvel em grade: um closet, guarda-roupa ou estante de parede a parede,
 * descrito por COLUNAS (da esquerda para a direita) e, em cada coluna, uma
 * pilha de CÉLULAS (de cima para baixo): nicho, cabide, gavetas ou porta.
 *
 * Do desenho do cliente à lista de corte, o caminho é só geometria de
 * retângulos, sem IA e sem arredondar "no olho":
 *   - o vão interno é dividido entre as colunas (largura em mm ou "auto");
 *   - cada coluna divide a sua altura entre as células (altura em mm ou "auto");
 *   - entre colunas vai uma divisória; entre células da mesma coluna, uma prateleira;
 *   - cada célula gera as peças dela (portas, frentes e caixas de gaveta).
 *
 * Tudo é puro e determinístico. As peças saem com identificador fixo (derivado
 * da estrutura), então ao editar a grade o valor que o usuário já digitou em
 * uma peça se mantém quando ela continua existindo.
 *
 * Sistema de coordenadas: o mesmo de `assembly.ts` — origem no canto superior
 * esquerdo da frente do módulo, X para a direita, Y para baixo, em mm.
 */
import { DOOR_GAP_MM, SHELF_SETBACK_MM } from './furnitureTypes';
import { placementKey } from './assembly';
import type { ManualPlacementMap, PieceRole } from '../types';

export type CellType = 'nicho' | 'cabide' | 'gavetas' | 'porta';

export interface GridCell {
  type: CellType;
  /** Altura da célula em mm; `null` = divide o que sobrar com as outras "auto". */
  height_mm: number | null;
  /** Só para `gavetas`: quantas frentes empilhadas. */
  drawers: number;
}

export interface GridColumn {
  /** Largura livre do vão em mm; `null` = divide o que sobrar com as outras "auto". */
  width_mm: number | null;
  cells: GridCell[];
}

export interface GridSpec {
  /**
   * Origem dos identificadores das peças. Fica gravada junto da grade: sem ela,
   * abrir o projeto de novo geraria outros ids e as posições não achariam as peças.
   */
  seed?: string;
  columns: GridColumn[];
  /** Com painel de fundo (costas). */
  back: boolean;
}

export const CELL_LABELS: Record<CellType, string> = {
  nicho: 'Nicho',
  cabide: 'Cabide',
  gavetas: 'Gavetas',
  porta: 'Porta',
};

/** Menores medidas que ainda fazem sentido de marcenaria. */
export const GRID_MIN = { COLUMN_MM: 150, CELL_MM: 100, DRAWER_FRONT_MM: 80 } as const;

/** Folga lateral da corrediça telescópica, por lado, em mm. */
const SLIDE_CLEARANCE_MM = 13;
/** Comprimentos de corrediça de linha, do maior ao menor. */
const SLIDE_LENGTHS_MM = [550, 500, 450, 400, 350, 300, 250];

export interface GridPieceDef {
  /** Identificador estável (UUID derivado da estrutura). */
  id: string;
  name: string;
  role: PieceRole;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
  quantity: number;
}

export interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GridCellRect extends GridRect {
  column: number;
  index: number;
  type: CellType;
  drawers: number;
}

export interface GridBuild {
  pieces: GridPieceDef[];
  /** Posição exata de cada unidade (portas, gavetas, prateleiras, divisórias). */
  positions: ManualPlacementMap;
  cells: GridCellRect[];
  /** Divisórias e prateleiras, para desenhar a prévia. */
  panels: (GridRect & { kind: 'divisoria' | 'prateleira' })[];
  errors: string[];
  /** Metros de varão de cabide. */
  rodMeters: number;
  drawerCount: number;
}

/** UUID v4 determinístico a partir de um texto (hash de 128 bits, não criptográfico). */
export function uuidFromKey(key: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < key.length; i += 1) {
    const code = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
    h3 = Math.imul(h3 ^ code, 2246822519);
    h4 = Math.imul(h4 ^ code, 3266489917);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h3 ^ (h3 >>> 13), 3266489909);
  h3 = Math.imul(h3 ^ (h3 >>> 16), 2246822507) ^ Math.imul(h4 ^ (h4 >>> 13), 3266489909);
  h4 = Math.imul(h4 ^ (h4 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = [h1, h2, h3, h4].map((value) => (value >>> 0).toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Divide `total` mm entre itens: os de medida fixa ficam como estão e os
 * "auto" (`null`) dividem o resto igualmente (o último leva a sobra de
 * arredondamento, então a soma fecha exatamente).
 */
export function resolveSizes(
  total: number,
  items: (number | null)[],
  minimum: number,
  label: string,
): { sizes: number[]; error: string | null } {
  const fixedSum = items.reduce<number>((sum, item) => sum + (item ?? 0), 0);
  const flexCount = items.filter((item) => item === null).length;
  const remaining = total - fixedSum;

  if (flexCount === 0) {
    const sizes = items.map((item) => item ?? 0);
    if (Math.abs(remaining) > 1) {
      return {
        sizes,
        error:
          remaining > 0
            ? `${label}: faltam ${Math.round(remaining)} mm para fechar o vão de ${Math.round(total)} mm. Deixe uma como "auto".`
            : `${label}: passam ${Math.round(-remaining)} mm do vão de ${Math.round(total)} mm.`,
      };
    }
    // Sobra de 1 mm: vai para o último item, para a soma fechar.
    if (sizes.length > 0) sizes[sizes.length - 1] += Math.round(remaining);
    return { sizes, error: null };
  }

  const each = Math.floor(remaining / flexCount);
  if (each < minimum) {
    return {
      sizes: items.map((item) => item ?? Math.max(each, 0)),
      error: `${label}: não sobra espaço (cada "auto" ficaria com ${Math.round(Math.max(each, 0))} mm; o mínimo é ${minimum} mm).`,
    };
  }

  let lastFlex = -1;
  items.forEach((item, index) => {
    if (item === null) lastFlex = index;
  });
  const sizes = items.map((item) => item ?? each);
  sizes[lastFlex] += remaining - each * flexCount;
  return { sizes, error: null };
}

interface BuildInput {
  spec: GridSpec;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
  /** Espessura do material estrutural, em mm. */
  thickness_mm: number;
  /** Substitui `spec.seed` (testes). */
  seed?: string;
}

interface Group {
  name: string;
  role: PieceRole;
  width_mm: number;
  height_mm: number;
  units: { x: number; y: number }[];
  /** Peça sem posição própria: o motor 2D encaixa sozinho (laterais, tampo…). */
  auto: boolean;
}

export function buildGrid(input: BuildInput): GridBuild {
  const { spec } = input;
  const seed = input.seed ?? spec.seed ?? 'grade';
  const t = Math.max(Math.round(input.thickness_mm), 1);
  const W = Math.round(input.width_mm);
  const H = Math.round(input.height_mm);
  const D = Math.round(input.depth_mm);
  const errors: string[] = [];
  const result: GridBuild = {
    pieces: [],
    positions: {},
    cells: [],
    panels: [],
    errors,
    rodMeters: 0,
    drawerCount: 0,
  };

  const columnCount = spec.columns.length;
  const interiorW = W - 2 * t;
  const interiorH = H - 2 * t;
  if (columnCount === 0) {
    errors.push('Adicione ao menos uma coluna.');
    return result;
  }
  if (!(W > 0 && H > 0 && D > 0) || interiorW <= 0 || interiorH <= 0) {
    errors.push('Informe largura, altura e profundidade do vão.');
    return result;
  }

  const widths = resolveSizes(
    interiorW - (columnCount - 1) * t,
    spec.columns.map((column) => column.width_mm),
    GRID_MIN.COLUMN_MM,
    'Colunas',
  );
  if (widths.error) errors.push(widths.error);

  const groups = new Map<string, Group>();
  const addUnit = (
    name: string,
    role: PieceRole,
    width: number,
    height: number,
    x: number,
    y: number,
    auto = false,
  ) => {
    const key = `${role}|${name}|${width}x${height}`;
    const group = groups.get(key) ?? { name, role, width_mm: width, height_mm: height, units: [], auto };
    group.units.push({ x, y });
    groups.set(key, group);
  };

  // --- Caixa: só as duas laterais são de ponta a ponta (o motor 2D as encaixa sozinho).
  // Tampo, base e fundo saem por coluna: uma peça de 3 m não cabe numa chapa de 2,75 m,
  // e na oficina elas já são cortadas e emendadas sobre as divisórias.
  addUnit('Lateral', 'lateral', D, H, 0, 0, true);
  addUnit('Lateral', 'lateral', D, H, W - t, 0, true);

  const slideLength = SLIDE_LENGTHS_MM.find((length) => length <= D - 50) ?? SLIDE_LENGTHS_MM[SLIDE_LENGTHS_MM.length - 1];

  let cursorX = t;
  spec.columns.forEach((column, columnIndex) => {
    const columnW = widths.sizes[columnIndex];
    const cellCount = column.cells.length;
    const label = `Coluna ${columnIndex + 1}`;

    if (cellCount === 0) {
      errors.push(`${label}: adicione ao menos uma célula.`);
    }

    // Altura mínima de cada célula: gavetas pedem espaço para as frentes.
    const heights = resolveSizes(
      interiorH - Math.max(cellCount - 1, 0) * t,
      column.cells.map((cell) => cell.height_mm),
      GRID_MIN.CELL_MM,
      `${label} (alturas)`,
    );
    if (heights.error && cellCount > 0) errors.push(heights.error);

    addUnit('Tampo', 'tampo', columnW, D, cursorX, 0);
    addUnit('Base', 'base', columnW, D, cursorX, H - t);
    if (spec.back) addUnit('Fundo', 'fundo', columnW, interiorH, cursorX, t);

    let cursorY = t;
    column.cells.forEach((cell, cellIndex) => {
      const cellH = heights.sizes[cellIndex];
      const rect: GridCellRect = {
        x: cursorX,
        y: cursorY,
        w: columnW,
        h: cellH,
        column: columnIndex,
        index: cellIndex,
        type: cell.type,
        drawers: cell.type === 'gavetas' ? Math.max(Math.round(cell.drawers), 1) : 0,
      };
      result.cells.push(rect);

      if (cell.type === 'cabide') result.rodMeters += columnW / 1000;

      if (cell.type === 'porta') {
        addUnit('Porta', 'porta', columnW - 2 * (DOOR_GAP_MM - 1), cellH - 2 * (DOOR_GAP_MM - 1), cursorX + (DOOR_GAP_MM - 1), cursorY + (DOOR_GAP_MM - 1));
      }

      if (cell.type === 'gavetas') {
        const count = rect.drawers;
        const frontH = Math.floor((cellH - DOOR_GAP_MM * (count + 1)) / count);
        if (frontH < GRID_MIN.DRAWER_FRONT_MM) {
          errors.push(`${label}: ${count} gaveta(s) em ${Math.round(cellH)} mm ficam com frente de ${Math.max(frontH, 0)} mm (mínimo ${GRID_MIN.DRAWER_FRONT_MM} mm).`);
        } else {
          result.drawerCount += count;
          const frontW = columnW - 2 * DOOR_GAP_MM;
          const boxW = columnW - 2 * SLIDE_CLEARANCE_MM;
          const boxH = Math.max(frontH - 50, 60);
          for (let drawer = 0; drawer < count; drawer += 1) {
            addUnit('Frente de gaveta', 'gaveta_frente', frontW, frontH, cursorX + DOOR_GAP_MM, cursorY + DOOR_GAP_MM + drawer * (frontH + DOOR_GAP_MM));
            // Caixa da gaveta: não aparece na montagem (fica atrás da frente), mas entra no corte e no custo.
            addUnit('Lateral de gaveta', 'outro', slideLength, boxH, 0, 0);
            addUnit('Lateral de gaveta', 'outro', slideLength, boxH, 0, 0);
            addUnit('Traseira de gaveta', 'outro', boxW - 2 * t, boxH - 20, 0, 0);
            addUnit('Fundo de gaveta', 'outro', boxW - 10, slideLength - 10, 0, 0);
          }
        }
      }

      cursorY += cellH;
      if (cellIndex < cellCount - 1) {
        // Prateleira entre esta célula e a seguinte.
        addUnit('Prateleira', 'prateleira', columnW, Math.max(D - SHELF_SETBACK_MM, 100), cursorX, cursorY);
        result.panels.push({ kind: 'prateleira', x: cursorX, y: cursorY, w: columnW, h: t });
        cursorY += t;
      }
    });

    cursorX += columnW;
    if (columnIndex < columnCount - 1) {
      addUnit('Divisória', 'divisoria', Math.max(D - SHELF_SETBACK_MM, 100), interiorH, cursorX, t);
      result.panels.push({ kind: 'divisoria', x: cursorX, y: t, w: t, h: interiorH });
      cursorX += t;
    }
  });

  // --- Agrupa unidades iguais em uma peça com quantidade ------------------
  const counters = new Map<string, number>();
  for (const group of groups.values()) {
    const family = `${group.role}|${group.name}`;
    const order = counters.get(family) ?? 0;
    counters.set(family, order + 1);
    const id = uuidFromKey(`${seed}|${family}|${order}`);
    result.pieces.push({
      id,
      name: group.name,
      role: group.role,
      width_mm: group.width_mm,
      height_mm: group.height_mm,
      depth_mm: t,
      quantity: group.units.length,
    });
    if (!group.auto && group.role !== 'outro') {
      group.units.forEach((unit, unitIndex) => {
        result.positions[placementKey(id, unitIndex)] = { x_mm: unit.x, y_mm: unit.y };
      });
    }
  }

  result.rodMeters = Math.round(result.rodMeters * 100) / 100;
  return result;
}

/** Uma parede lida de um desenho: só frações, sem medida nenhuma. */
export interface DrawingWall {
  name: string;
  columns: { width_fraction: number; cells: { type: CellType; height_fraction: number; count: number }[] }[];
}

/**
 * Frações → medidas reais. Todas as colunas e células ficam com a medida
 * calculada, exceto a última de cada lista (que fica "auto" e absorve o
 * arredondamento), para a soma fechar o vão.
 */
export function wallToSpec(
  wall: DrawingWall,
  module: { width_mm: number; height_mm: number },
  thicknessMm: number,
): GridSpec {
  const t = Math.max(thicknessMm, 1);
  const columnCount = wall.columns.length;
  const clearWidth = module.width_mm - 2 * t - Math.max(columnCount - 1, 0) * t;

  const widths = wall.columns.map((column) => Math.round(column.width_fraction * clearWidth));

  return {
    back: true,
    columns: wall.columns.map((column, columnIndex) => {
      const cellCount = column.cells.length;
      const clearHeight = module.height_mm - 2 * t - Math.max(cellCount - 1, 0) * t;
      return {
        width_mm: columnIndex === columnCount - 1 ? null : widths[columnIndex],
        cells: column.cells.map((cell, cellIndex) => ({
          type: cell.type,
          height_mm: cellIndex === cellCount - 1 ? null : Math.max(Math.round(cell.height_fraction * clearHeight), 100),
          drawers: cell.type === 'gavetas' ? Math.max(cell.count, 1) : 1,
        })),
      };
    }),
  };
}

/** Lê a grade vinda do banco: descarta o que não tem a forma esperada. */
export function parseGrid(value: unknown): GridSpec | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<GridSpec>;
  if (!Array.isArray(raw.columns) || raw.columns.length === 0) return null;
  const types: CellType[] = ['nicho', 'cabide', 'gavetas', 'porta'];
  const size = (item: unknown) => (typeof item === 'number' && Number.isFinite(item) && item > 0 ? item : null);
  return {
    seed: typeof raw.seed === 'string' ? raw.seed : undefined,
    back: raw.back !== false,
    columns: raw.columns.map((column) => ({
      width_mm: size(column?.width_mm),
      cells: Array.isArray(column?.cells)
        ? column.cells.map((cell) => ({
            type: types.includes(cell?.type) ? cell.type : 'nicho',
            height_mm: size(cell?.height_mm),
            drawers: Math.min(Math.max(Math.round(Number(cell?.drawers)) || 1, 1), 12),
          }))
        : [],
    })),
  };
}

/** Exemplos para começar: o usuário ajusta colunas e células depois. */
export const GRID_PRESETS: { id: string; label: string; description: string; spec: GridSpec }[] = [
  {
    id: 'closet_3',
    label: 'Closet 3 colunas',
    description: 'Cabide com gavetas, nichos e cabide duplo.',
    spec: {
      back: true,
      columns: [
        { width_mm: null, cells: [{ type: 'nicho', height_mm: 400, drawers: 1 }, { type: 'cabide', height_mm: null, drawers: 1 }, { type: 'gavetas', height_mm: 500, drawers: 3 }] },
        { width_mm: null, cells: [{ type: 'nicho', height_mm: null, drawers: 1 }, { type: 'nicho', height_mm: null, drawers: 1 }, { type: 'nicho', height_mm: null, drawers: 1 }, { type: 'nicho', height_mm: null, drawers: 1 }] },
        { width_mm: null, cells: [{ type: 'nicho', height_mm: 400, drawers: 1 }, { type: 'cabide', height_mm: null, drawers: 1 }, { type: 'gavetas', height_mm: 500, drawers: 3 }] },
      ],
    },
  },
  {
    id: 'estante_parede',
    label: 'Estante de parede',
    description: '4 colunas de nichos com portas embaixo.',
    spec: {
      back: true,
      columns: [0, 1, 2, 3].map(() => ({
        width_mm: null,
        cells: [
          { type: 'nicho' as const, height_mm: null, drawers: 1 },
          { type: 'nicho' as const, height_mm: null, drawers: 1 },
          { type: 'porta' as const, height_mm: 700, drawers: 1 },
        ],
      })),
    },
  },
  {
    id: 'guarda_roupa_gavetas',
    label: 'Guarda-roupa com gavetas',
    description: '2 colunas de cabide e uma de gavetas e prateleiras.',
    spec: {
      back: true,
      columns: [
        { width_mm: null, cells: [{ type: 'cabide', height_mm: null, drawers: 1 }, { type: 'nicho', height_mm: 350, drawers: 1 }] },
        { width_mm: 600, cells: [{ type: 'nicho', height_mm: null, drawers: 1 }, { type: 'gavetas', height_mm: 700, drawers: 4 }] },
        { width_mm: null, cells: [{ type: 'cabide', height_mm: null, drawers: 1 }, { type: 'nicho', height_mm: 350, drawers: 1 }] },
      ],
    },
  },
];
