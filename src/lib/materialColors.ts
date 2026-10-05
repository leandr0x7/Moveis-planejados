/**
 * Paleta única dos materiais e dos papéis estruturais.
 *
 * A vista 2D (`AssemblyView`), a vista 3D (`Furniture3D`) e os slides de
 * ambiente usam a MESMA cor para a mesma peça — se o marceneiro reconhece
 * uma prateleira na planta, reconhece a mesma prateleira na apresentação.
 */
import type { MaterialType, PieceRole } from '../types';

export const MATERIAL_COLORS: Record<MaterialType, string> = {
  mdf: '#c9b79c',
  mdp: '#b58a5c',
  't-mdf': '#ece7dd',
};

/** Cor usada quando o material da peça não está no catálogo. */
export const FALLBACK_MATERIAL_COLOR = '#d1d5db';

/**
 * Tons por papel, que vencem a cor do material: o fundo é mais claro por
 * ficar na sombra da caixa e as frentes são um pouco mais quentes, como
 * acontece com as peças que levam acabamento.
 */
export const ROLE_TINT: Partial<Record<PieceRole, string>> = {
  fundo: '#e2d9c8',
  porta: '#d8c7a8',
  gaveta_frente: '#d8c7a8',
};

export function colorForPiece(materialType: string | undefined, role: PieceRole): string {
  const tint = ROLE_TINT[role];
  if (tint) return tint;
  if (materialType && materialType in MATERIAL_COLORS) {
    return MATERIAL_COLORS[materialType as MaterialType];
  }
  return FALLBACK_MATERIAL_COLOR;
}
