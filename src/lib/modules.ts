/**
 * Projeto com vários módulos (uma cozinha, um quarto planejado…).
 *
 * O editor trabalha sempre com UM módulo ativo (os campos do `ProjectState`);
 * os demais ficam guardados aqui. Orçamento, proposta e plano de corte olham
 * o projeto inteiro: juntam as peças de todos os módulos, com o nome do módulo
 * na frente quando há mais de um. As ferragens, os ambientes e os extras são
 * do projeto, não de cada módulo.
 */
import type {
  FurnitureStyle,
  FurniturePiece,
  FurnitureTypeId,
  ManualPlacementMap,
  ModuleDimensions,
} from '../types';
import { getFurnitureType } from './furnitureTypes';
import { buildGrid } from './gridCabinet';
import type { GridSpec } from './gridCabinet';
import { formatDimensions } from './format';
import type { ReportModule } from './report';

export interface StoredModule {
  id: string;
  name: string;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  structuralMaterialId: string;
  manualPositions: ManualPlacementMap;
  style: FurnitureStyle;
  pieces: FurniturePiece[];
  /** Móvel em grade (closet): as peças e as posições saem dela. */
  grid?: GridSpec | null;
}

/**
 * Copia as peças de um módulo com ids novos (o id da peça é único no banco), levando
 * junto as posições manuais. Na grade os ids saem da semente, então a cópia ganha outra.
 */
export function cloneParts<T extends Pick<StoredModule, 'pieces' | 'manualPositions' | 'module' | 'grid'>>(entry: T): T {
  const newId = new Map(entry.pieces.map((piece) => [piece.id, crypto.randomUUID() as string]));
  let grid = entry.grid;
  if (grid) {
    const copy: GridSpec = { ...grid, seed: crypto.randomUUID() };
    const thickness_mm = entry.pieces.find((piece) => piece.role === 'lateral')?.depth_mm ?? 18;
    const before = buildGrid({ spec: grid, ...entry.module, thickness_mm }).pieces;
    const after = buildGrid({ spec: copy, ...entry.module, thickness_mm }).pieces;
    before.forEach((piece, index) => newId.set(piece.id, after[index].id));
    grid = copy;
  }
  return {
    ...entry,
    grid,
    pieces: entry.pieces.map((piece) => ({ ...piece, id: newId.get(piece.id) as string })),
    manualPositions: Object.fromEntries(
      Object.entries(entry.manualPositions).map(([key, position]) => {
        const [id, unit] = key.split('#');
        return [`${newId.get(id) ?? id}#${unit}`, position];
      }),
    ),
  };
}

/** Módulos na ordem em que o usuário vê, com o ativo no seu lugar. */
export function orderedModules(active: StoredModule, others: StoredModule[], activeSlot: number): StoredModule[] {
  const slot = Math.min(Math.max(activeSlot, 0), others.length);
  return [...others.slice(0, slot), active, ...others.slice(slot)];
}

/** Torna ativo o módulo da posição `slot`; os outros ficam guardados na mesma ordem. */
export function activateSlot(
  ordered: StoredModule[],
  slot: number,
): { active: StoredModule; others: StoredModule[]; activeSlot: number } {
  const index = Math.min(Math.max(slot, 0), ordered.length - 1);
  return {
    active: ordered[index],
    others: ordered.filter((_, i) => i !== index),
    activeSlot: index,
  };
}

/**
 * Todas as peças do projeto. Com mais de um módulo, o nome da peça ganha o do
 * módulo ("Cozinha · Porta"), para a proposta, o corte e o orçamento deixarem
 * claro de onde cada uma vem.
 */
export function flattenPieces(ordered: StoredModule[]): FurniturePiece[] {
  if (ordered.length <= 1) return ordered[0]?.pieces ?? [];
  return ordered.flatMap((entry) =>
    entry.pieces.map((piece) => ({ ...piece, name: `${entry.name} · ${piece.name}` })),
  );
}

/** Resumo para a capa da proposta: um módulo mostra o tipo e as medidas; vários, a lista. */
export function describeModules(ordered: StoredModule[]): { typeName: string; label: string; modules: ReportModule[] } {
  const modules = ordered.map((entry) => ({
    name: entry.name,
    size: formatDimensions(entry.module.width_mm, entry.module.height_mm, entry.module.depth_mm),
    pieceIds: entry.pieces.map((piece) => piece.id),
  }));
  if (ordered.length <= 1) {
    const only = ordered[0];
    if (!only) return { typeName: '', label: '', modules };
    return {
      typeName: getFurnitureType(only.furnitureType).name,
      label: modules[0].size,
      modules,
    };
  }
  return {
    typeName: `Conjunto de ${ordered.length} módulos`,
    label: modules.map((entry) => `${entry.name} ${entry.size}`).join(' · '),
    modules,
  };
}

/** O que vai para a coluna `extra_modules` do banco: só os módulos que NÃO são o ativo. */
export interface ExtraModulesRecord {
  activeId: string;
  activeName: string;
  activeSlot: number;
  others: StoredModule[];
}

export function parseExtraModules(value: unknown): ExtraModulesRecord | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<ExtraModulesRecord>;
  if (!Array.isArray(record.others) || record.others.length === 0) return null;
  return {
    activeId: typeof record.activeId === 'string' ? record.activeId : 'm0',
    activeName: typeof record.activeName === 'string' ? record.activeName : '',
    activeSlot: typeof record.activeSlot === 'number' ? record.activeSlot : 0,
    others: record.others.filter((entry) => entry && Array.isArray(entry.pieces)),
  };
}
