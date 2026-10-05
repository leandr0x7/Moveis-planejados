/**
 * Plano de corte: onde cada peça fica em cada chapa, fita de borda e etiquetas.
 *
 * Empacota as peças em retângulos livres (MaxRects, melhor encaixe pelo lado
 * curto), com folga de serra entre as peças e giro de 90° permitido — assim o
 * marceneiro compra e corta só as chapas necessárias, e a lista bate com o
 * orçamento. Não considera o sentido do veio: em MDF com veio, confira as
 * peças giradas (marcadas com ↻) antes de cortar.
 */
import { DEFAULT_CUTTING_KERF_MM } from './calculator';
import { ROLE_LABELS } from './furnitureTypes';
import type { FurniturePiece, Material, PieceRole } from '../types';

export interface CutPiece {
  /** Identificador curto para a etiqueta e o plano: P01, P02… */
  label: string;
  pieceId: string;
  name: string;
  role: PieceRole;
  widthMm: number;
  heightMm: number;
  materialId: string;
}

export interface CutPlacement {
  piece: CutPiece;
  x: number;
  y: number;
  /** Medidas já na posição em que a peça é cortada. */
  widthMm: number;
  heightMm: number;
  rotated: boolean;
}

export interface CutSheet {
  /** Número da chapa no projeto, a partir de 1. */
  number: number;
  materialId: string;
  widthMm: number;
  heightMm: number;
  placements: CutPlacement[];
  /** Fração da chapa coberta por peças (0 a 1). */
  utilization: number;
}

export interface CutPlan {
  sheets: CutSheet[];
  /** Peças maiores que a chapa: não dá para cortar do material escolhido. */
  unplaced: CutPiece[];
  /** Metros de fita de borda do projeto inteiro. */
  edgingMeters: number;
  pieceCount: number;
}

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Milímetros de fita de borda de UMA unidade da peça, pelo uso mais comum na
 * marcenaria: portas e frentes levam os 4 lados; as demais, só a borda que
 * fica à vista na frente. `widthMm` é o comprimento horizontal da peça.
 */
export function edgingMmFor(role: PieceRole, widthMm: number, heightMm: number): number {
  switch (role) {
    case 'porta':
    case 'gaveta_frente':
      return 2 * (widthMm + heightMm);
    case 'prateleira':
    case 'tampo':
    case 'base':
      return widthMm;
    case 'lateral':
    case 'divisoria':
      return heightMm;
    default:
      return 0;
  }
}

function intersects(a: FreeRect, b: FreeRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function contains(outer: FreeRect, inner: FreeRect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/** Corta os retângulos livres que a peça recém colocada atravessa. */
function splitFree(free: FreeRect[], used: FreeRect): FreeRect[] {
  const next: FreeRect[] = [];
  for (const rect of free) {
    if (!intersects(rect, used)) {
      next.push(rect);
      continue;
    }
    if (used.x > rect.x) next.push({ x: rect.x, y: rect.y, w: used.x - rect.x, h: rect.h });
    if (used.x + used.w < rect.x + rect.w) {
      next.push({ x: used.x + used.w, y: rect.y, w: rect.x + rect.w - (used.x + used.w), h: rect.h });
    }
    if (used.y > rect.y) next.push({ x: rect.x, y: rect.y, w: rect.w, h: used.y - rect.y });
    if (used.y + used.h < rect.y + rect.h) {
      next.push({ x: rect.x, y: used.y + used.h, w: rect.w, h: rect.y + rect.h - (used.y + used.h) });
    }
  }
  // Remove retângulos que cabem inteiros dentro de outro.
  return next.filter((a, i) => !next.some((b, j) => i !== j && contains(b, a) && (!contains(a, b) || j < i)));
}

interface OpenSheet {
  free: FreeRect[];
  placements: CutPlacement[];
}

/** Melhor posição para uma peça numa chapa: menor sobra do lado curto. */
function findSpot(sheet: OpenSheet, w: number, h: number): { rect: FreeRect; rotated: boolean } | null {
  let best: { rect: FreeRect; rotated: boolean; short: number; long: number } | null = null;
  for (const free of sheet.free) {
    for (const rotated of [false, true]) {
      const pw = rotated ? h : w;
      const ph = rotated ? w : h;
      if (pw > free.w || ph > free.h) continue;
      const short = Math.min(free.w - pw, free.h - ph);
      const long = Math.max(free.w - pw, free.h - ph);
      if (!best || short < best.short || (short === best.short && long < best.long)) {
        best = { rect: { x: free.x, y: free.y, w: pw, h: ph }, rotated, short, long };
      }
    }
  }
  return best ? { rect: best.rect, rotated: best.rotated } : null;
}

export function computeCutPlan(
  pieces: FurniturePiece[],
  materials: Material[],
  kerfMm: number = DEFAULT_CUTTING_KERF_MM,
): CutPlan {
  const materialById = new Map(materials.map((material) => [material.id, material]));

  // Uma entrada por unidade física da peça, numerada na ordem do projeto.
  const units: CutPiece[] = [];
  let counter = 0;
  for (const piece of pieces) {
    const quantity = Number.isFinite(piece.quantity) ? Math.max(Math.floor(piece.quantity), 0) : 0;
    for (let i = 0; i < quantity; i += 1) {
      counter += 1;
      units.push({
        label: `P${String(counter).padStart(2, '0')}`,
        pieceId: piece.id,
        name: piece.name,
        role: piece.role,
        widthMm: piece.width_mm,
        heightMm: piece.height_mm,
        materialId: piece.material_id,
      });
    }
  }

  const sheets: CutSheet[] = [];
  const unplaced: CutPiece[] = [];
  let edgingMm = 0;
  for (const unit of units) edgingMm += edgingMmFor(unit.role, unit.widthMm, unit.heightMm);

  const byMaterial = new Map<string, CutPiece[]>();
  for (const unit of units) {
    const list = byMaterial.get(unit.materialId) ?? [];
    list.push(unit);
    byMaterial.set(unit.materialId, list);
  }

  for (const [materialId, list] of byMaterial) {
    const material = materialById.get(materialId);
    if (!material) {
      unplaced.push(...list);
      continue;
    }
    const sheetW = material.sheet_width_mm;
    const sheetH = material.sheet_height_mm;
    // A folga de serra é somada à peça e à chapa: a última peça da fila não perde serra na borda.
    const open: OpenSheet[] = [];
    const ordered = [...list].sort(
      (a, b) => Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm) || b.widthMm * b.heightMm - a.widthMm * a.heightMm,
    );

    for (const unit of ordered) {
      const w = unit.widthMm + kerfMm;
      const h = unit.heightMm + kerfMm;
      const fitsSheet =
        (unit.widthMm <= sheetW && unit.heightMm <= sheetH) || (unit.heightMm <= sheetW && unit.widthMm <= sheetH);
      if (!fitsSheet) {
        unplaced.push(unit);
        continue;
      }

      let placed = false;
      for (const sheet of open) {
        const spot = findSpot(sheet, w, h);
        if (!spot) continue;
        sheet.placements.push({
          piece: unit,
          x: spot.rect.x,
          y: spot.rect.y,
          widthMm: spot.rotated ? unit.heightMm : unit.widthMm,
          heightMm: spot.rotated ? unit.widthMm : unit.heightMm,
          rotated: spot.rotated,
        });
        sheet.free = splitFree(sheet.free, spot.rect);
        placed = true;
        break;
      }
      if (placed) continue;

      const fresh: OpenSheet = { free: [{ x: 0, y: 0, w: sheetW + kerfMm, h: sheetH + kerfMm }], placements: [] };
      const spot = findSpot(fresh, w, h);
      if (!spot) {
        unplaced.push(unit);
        continue;
      }
      fresh.placements.push({
        piece: unit,
        x: spot.rect.x,
        y: spot.rect.y,
        widthMm: spot.rotated ? unit.heightMm : unit.widthMm,
        heightMm: spot.rotated ? unit.widthMm : unit.heightMm,
        rotated: spot.rotated,
      });
      fresh.free = splitFree(fresh.free, spot.rect);
      open.push(fresh);
    }

    for (const sheet of open) {
      const used = sheet.placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0);
      sheets.push({
        number: 0,
        materialId,
        widthMm: sheetW,
        heightMm: sheetH,
        placements: sheet.placements,
        utilization: used / (sheetW * sheetH),
      });
    }
  }

  sheets.forEach((sheet, index) => {
    sheet.number = index + 1;
  });

  return {
    sheets,
    unplaced,
    edgingMeters: Math.round(edgingMm) / 1000,
    pieceCount: units.length,
  };
}

/** Lista de corte em CSV (abre no Excel e em otimizadores como CutList). */
export function cutListCsv(plan: CutPlan, materials: Material[]): string {
  const materialName = new Map(materials.map((material) => [material.id, material.name]));
  const rows = [['Etiqueta', 'Peça', 'Tipo', 'Material', 'Comprimento (mm)', 'Largura (mm)', 'Chapa', 'Girada']];
  for (const sheet of plan.sheets) {
    for (const placement of sheet.placements) {
      const piece = placement.piece;
      rows.push([
        piece.label,
        piece.name,
        ROLE_LABELS[piece.role],
        materialName.get(piece.materialId) ?? '',
        String(piece.widthMm),
        String(piece.heightMm),
        String(sheet.number),
        placement.rotated ? 'sim' : 'não',
      ]);
    }
  }
  const escape = (cell: string) => (/[";\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
  // Ponto e vírgula e BOM: o Excel brasileiro abre direto, com acentos corretos.
  return `﻿${rows.map((row) => row.map(escape).join(';')).join('\r\n')}`;
}
