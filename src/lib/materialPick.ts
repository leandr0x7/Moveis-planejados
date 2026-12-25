/**
 * Escolha automática de material: qual chapa é a padrão, qual vai no fundo e
 * qual espessura cada peça gerada recebe. Sem acesso a banco, para o
 * `npm run verify` conseguir testar.
 */
import type { FurniturePiece, Material } from '../types';

/** Chapa até esta espessura é de fundo: não serve de estrutura. */
export const MAX_BACK_THICKNESS_MM = 6;

/**
 * Material padrão de um projeto NOVO. Prefere um material-base de estrutura
 * (MDF/MDP branco de 15–18mm), não o item que o usuário acabou de cadastrar.
 * Antes caía em `materials[0]`, que — por "próprios primeiro" — virava o último
 * material criado: configuração silenciosa que o documento apontou.
 */
export function pickDefaultMaterialId(materials: Material[]): string {
  if (materials.length === 0) return '';
  const base = materials.filter((item) => !item.owner_id);
  const pool = base.length > 0 ? base : materials;
  const preferred =
    pool.find((item) => /branco/i.test(item.name) && item.thickness_mm >= 15 && item.thickness_mm <= 18) ??
    pool.find((item) => item.thickness_mm >= 15 && item.thickness_mm <= 18) ??
    pool[0];
  return preferred?.id ?? materials[0]?.id ?? '';
}

/**
 * Material do FUNDO (costas): o fundo não é estrutural e, na prática da oficina,
 * sai em chapa fina (6mm), bem mais barata que os 15–18mm da estrutura. Procura
 * uma chapa de até 6mm (preferindo MDF); se não houver nenhuma fina no catálogo,
 * devolve '' e o fundo continua no material da estrutura (comportamento antigo).
 */
export function pickBackMaterialId(materials: Material[]): string {
  const thin = materials.filter((item) => item.thickness_mm > 0 && item.thickness_mm <= MAX_BACK_THICKNESS_MM);
  if (thin.length === 0) return '';
  const preferred =
    thin.find((item) => !item.owner_id && item.type === 'mdf') ??
    thin.find((item) => !item.owner_id) ??
    thin.find((item) => item.type === 'mdf') ??
    thin[0];
  return preferred?.id ?? '';
}

/** Materiais que servem de estrutura; mantém o já escolhido, mesmo que seja fino. */
export function structuralMaterials(materials: Material[], currentId: string): Material[] {
  return materials.filter((item) => item.thickness_mm > MAX_BACK_THICKNESS_MM || item.id === currentId);
}

/**
 * Põe material numa peça gerada: fundo na chapa fina, resto na estrutura (ou
 * `keepId`, o material que a peça já tinha). A espessura acompanha o material:
 * sem isso o fundo sairia "MDF 6mm" com 15mm na lista de peças e no 3D.
 */
export function withMaterial<T extends Pick<FurniturePiece, 'role' | 'depth_mm'>>(
  piece: T,
  materials: Material[],
  structuralId: string,
  keepId?: string,
): T & { material_id: string } {
  const material_id = keepId ?? ((piece.role === 'fundo' && pickBackMaterialId(materials)) || structuralId);
  const thickness = materials.find((item) => item.id === material_id)?.thickness_mm;
  return { ...piece, material_id, depth_mm: thickness ?? piece.depth_mm };
}
