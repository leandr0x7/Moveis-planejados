/**
 * Core Engine de cálculo — 100% determinístico, sem IA.
 *
 * Todas as funções aqui são puras (mesma entrada -> mesma saída), não
 * lançam exceções para dados de negócio inválidos (isso é responsabilidade
 * de `validation.ts`) e usam arredondamento controlado para nunca produzir
 * `NaN` ou dízimas de ponto flutuante nos valores exibidos ao usuário.
 */
import type {
  BudgetResult,
  FurniturePiece,
  Hardware,
  HardwareBudgetLine,
  HardwareSelection,
  Material,
  MaterialBudgetLine,
  PieceAreaResult,
  SheetFitResult,
} from '../types';
import { computeCutPlan } from './cutPlan';

// ---------------------------------------------------------------------------
// Constantes de engenharia (parametrizáveis, mas com padrões de mercado)
// ---------------------------------------------------------------------------

/** Espessura do disco de serra / afastamento de segurança entre peças, em mm. */
export const DEFAULT_CUTTING_KERF_MM = 4;

/**
 * Fator de aproveitamento de chapa: nenhum plano de corte real aproveita
 * 100% da grade teórica (sobras irregulares, veios, recortes de topo etc.).
 * 0.85 representa 85% de aproveitamento efetivo — um valor conservador e
 * comum na marcenaria sob medida.
 */
export const DEFAULT_SHEET_WASTE_FACTOR = 0.85;

/** Número de casas decimais usado para valores monetários (BRL). */
const MONEY_DECIMALS = 2;
/** Número de casas decimais usado para áreas (m²). */
const AREA_DECIMALS = 4;

// ---------------------------------------------------------------------------
// Helpers de arredondamento seguro
// ---------------------------------------------------------------------------

/**
 * Arredonda um número para um número fixo de casas decimais usando
 * aritmética de inteiros escalados, evitando os erros clássicos de
 * ponto flutuante (ex: 1.005 * 100 = 100.49999999999999).
 * Retorna 0 para entradas não finitas, nunca NaN.
 */
export function safeRound(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function roundMoney(value: number): number {
  return safeRound(value, MONEY_DECIMALS);
}

export function roundArea(value: number): number {
  return safeRound(value, AREA_DECIMALS);
}

// ---------------------------------------------------------------------------
// A. Cálculo de área e aproveitamento de chapa
// ---------------------------------------------------------------------------

const MM2_PER_M2 = 1_000_000;

/**
 * Calcula a área (em m²) de uma peça a partir das dimensões em milímetros.
 * Usa apenas largura x altura (a face de maior superfície), que é o que
 * efetivamente consome área de chapa.
 */
export function calculatePieceArea(
  widthMm: number,
  heightMm: number,
  quantity = 1,
): PieceAreaResult {
  const safeWidth = Number.isFinite(widthMm) && widthMm > 0 ? widthMm : 0;
  const safeHeight = Number.isFinite(heightMm) && heightMm > 0 ? heightMm : 0;
  const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;

  const unitAreaM2 = roundArea((safeWidth * safeHeight) / MM2_PER_M2);
  const totalAreaM2 = roundArea(unitAreaM2 * safeQuantity);

  return { unitAreaM2, totalAreaM2 };
}

/**
 * Estima quantas unidades de uma peça (widthMm x heightMm) cabem em uma
 * chapa padrão, testando as duas orientações possíveis (peça na orientação
 * original e rotacionada 90°) e escolhendo a que resulta em mais peças por
 * chapa. Aplica a folga da serra (`kerfMm`) entre peças e um fator de
 * desperdício (`wasteFactor`) sobre o resultado geométrico bruto.
 */
export function calculateSheetFit(
  pieceWidthMm: number,
  pieceHeightMm: number,
  sheetWidthMm: number,
  sheetHeightMm: number,
  kerfMm: number = DEFAULT_CUTTING_KERF_MM,
  wasteFactor: number = DEFAULT_SHEET_WASTE_FACTOR,
): SheetFitResult {
  const width = Number.isFinite(pieceWidthMm) && pieceWidthMm > 0 ? pieceWidthMm : 0;
  const height = Number.isFinite(pieceHeightMm) && pieceHeightMm > 0 ? pieceHeightMm : 0;
  const sheetWidth = Number.isFinite(sheetWidthMm) && sheetWidthMm > 0 ? sheetWidthMm : 0;
  const sheetHeight = Number.isFinite(sheetHeightMm) && sheetHeightMm > 0 ? sheetHeightMm : 0;
  const kerf = Number.isFinite(kerfMm) && kerfMm >= 0 ? kerfMm : 0;
  const clampedWaste = Number.isFinite(wasteFactor)
    ? Math.min(Math.max(wasteFactor, 0), 1)
    : 1;

  if (width === 0 || height === 0 || sheetWidth === 0 || sheetHeight === 0) {
    return { piecesPerSheet: 0, fits: false, rotated: false, rawPiecesPerSheet: 0 };
  }

  const columnsNormal = Math.floor(sheetWidth / (width + kerf));
  const rowsNormal = Math.floor(sheetHeight / (height + kerf));
  const normalCount = Math.max(columnsNormal, 0) * Math.max(rowsNormal, 0);

  const columnsRotated = Math.floor(sheetWidth / (height + kerf));
  const rowsRotated = Math.floor(sheetHeight / (width + kerf));
  const rotatedCount = Math.max(columnsRotated, 0) * Math.max(rowsRotated, 0);

  const rotated = rotatedCount > normalCount;
  const rawPiecesPerSheet = rotated ? rotatedCount : normalCount;

  if (rawPiecesPerSheet <= 0) {
    return { piecesPerSheet: 0, fits: false, rotated: false, rawPiecesPerSheet: 0 };
  }

  const effectivePieces = Math.max(1, Math.floor(rawPiecesPerSheet * clampedWaste));

  return {
    piecesPerSheet: effectivePieces,
    fits: true,
    rotated,
    rawPiecesPerSheet,
  };
}

/**
 * Dado um total de unidades necessárias e quantas cabem por chapa,
 * devolve o número inteiro de chapas a comprar (arredondamento sempre
 * para cima: nunca se compra "meia chapa").
 */
export function calculateSheetsNeeded(totalUnits: number, piecesPerSheet: number): number {
  if (!Number.isFinite(totalUnits) || totalUnits <= 0) return 0;
  if (!Number.isFinite(piecesPerSheet) || piecesPerSheet <= 0) return 0;
  return Math.ceil(totalUnits / piecesPerSheet);
}

// ---------------------------------------------------------------------------
// B. Orçamento consolidado
// ---------------------------------------------------------------------------

function buildMaterialLookup(materials: Material[]): Map<string, Material> {
  return new Map(materials.map((material) => [material.id, material]));
}

function buildHardwareLookup(hardwareCatalog: Hardware[]): Map<string, Hardware> {
  return new Map(hardwareCatalog.map((hardware) => [hardware.id, hardware]));
}

/**
 * Agrupa peças por material e calcula, para cada grupo, a área total,
 * o número de chapas necessárias e o custo correspondente.
 *
 * O número de chapas vem do MESMO encaixe (nesting) do plano de corte
 * (`computeCutPlan`): o marceneiro compra as chapas que o plano usa, não uma
 * contagem por tipo de peça — que superdimensiona, porque cada tipo passava a
 * exigir pelo menos uma chapa inteira só para ele. Assim o custo bate com a
 * lista de corte que vai para a oficina.
 */
export function calculateMaterialsBreakdown(
  pieces: FurniturePiece[],
  materials: Material[],
  kerfMm: number = DEFAULT_CUTTING_KERF_MM,
): MaterialBudgetLine[] {
  const materialLookup = buildMaterialLookup(materials);
  const groups = new Map<string, FurniturePiece[]>();

  for (const piece of pieces) {
    const key = piece.material_id;
    const list = groups.get(key);
    if (list) {
      list.push(piece);
    } else {
      groups.set(key, [piece]);
    }
  }

  // Chapas reais por material: o plano de corte encaixa todas as peças e
  // devolve as chapas que realmente serão compradas.
  const plan = computeCutPlan(pieces, materials, kerfMm);
  const sheetsByMaterial = new Map<string, number>();
  for (const sheet of plan.sheets) {
    sheetsByMaterial.set(sheet.materialId, (sheetsByMaterial.get(sheet.materialId) ?? 0) + 1);
  }
  // Peça que não cabe na chapa do material: conta como uma chapa (conservador),
  // para o custo não sumir quando algo não encaixa. A validação já alerta o caso.
  for (const unit of plan.unplaced) {
    sheetsByMaterial.set(unit.materialId, (sheetsByMaterial.get(unit.materialId) ?? 0) + 1);
  }

  const lines: MaterialBudgetLine[] = [];

  for (const [materialId, groupPieces] of groups) {
    const material = materialLookup.get(materialId);

    if (!material) {
      lines.push({
        material_id: materialId,
        materialName: 'Material desconhecido (removido do catálogo)',
        totalAreaM2: 0,
        totalPieceCount: groupPieces.reduce((sum, p) => sum + p.quantity, 0),
        sheetsNeeded: 0,
        costPerSheet: 0,
        totalCost: 0,
      });
      continue;
    }

    let totalAreaM2 = 0;
    let totalPieceCount = 0;

    for (const piece of groupPieces) {
      const { totalAreaM2: pieceArea } = calculatePieceArea(
        piece.width_mm,
        piece.height_mm,
        piece.quantity,
      );
      totalAreaM2 += pieceArea;
      totalPieceCount += piece.quantity;
    }

    const sheetsNeeded = sheetsByMaterial.get(materialId) ?? 0;

    lines.push({
      material_id: materialId,
      materialName: material.name,
      totalAreaM2: roundArea(totalAreaM2),
      totalPieceCount,
      sheetsNeeded,
      costPerSheet: roundMoney(material.cost_per_sheet),
      totalCost: roundMoney(sheetsNeeded * material.cost_per_sheet),
    });
  }

  return lines.sort((a, b) => a.materialName.localeCompare(b.materialName, 'pt-BR'));
}

/**
 * Calcula o custo de cada ferragem selecionada com base no catálogo.
 */
export function calculateHardwareBreakdown(
  hardwareSelections: HardwareSelection[],
  hardwareCatalog: Hardware[],
): HardwareBudgetLine[] {
  const lookup = buildHardwareLookup(hardwareCatalog);
  const lines: HardwareBudgetLine[] = [];

  for (const selection of hardwareSelections) {
    const hardware = lookup.get(selection.hardware_id);
    const quantity = Number.isFinite(selection.quantity) && selection.quantity > 0
      ? selection.quantity
      : 0;

    if (!hardware) {
      lines.push({
        hardware_id: selection.hardware_id,
        hardwareName: 'Ferragem desconhecida (removida do catálogo)',
        unitType: 'pç',
        quantity,
        unitCost: 0,
        totalCost: 0,
      });
      continue;
    }

    lines.push({
      hardware_id: hardware.id,
      hardwareName: hardware.name,
      unitType: hardware.unit_type,
      quantity,
      unitCost: roundMoney(hardware.unit_cost),
      totalCost: roundMoney(hardware.unit_cost * quantity),
    });
  }

  return lines.sort((a, b) => a.hardwareName.localeCompare(b.hardwareName, 'pt-BR'));
}

/**
 * Função principal do motor: recebe as peças do projeto, as ferragens
 * selecionadas, os catálogos de referência e a margem de lucro desejada,
 * e devolve um orçamento consolidado e detalhado.
 *
 * @param profitMarginPercent Margem de lucro em percentual (ex: 30 = 30%).
 */
export function calculateBudget(
  pieces: FurniturePiece[],
  materials: Material[],
  hardwareSelections: HardwareSelection[],
  hardwareCatalog: Hardware[],
  profitMarginPercent: number,
  options?: { kerfMm?: number; wasteFactor?: number },
): BudgetResult {
  const kerfMm = options?.kerfMm ?? DEFAULT_CUTTING_KERF_MM;
  const safeMarginPercent = Number.isFinite(profitMarginPercent) && profitMarginPercent >= 0
    ? profitMarginPercent
    : 0;

  const materialsBreakdown = calculateMaterialsBreakdown(pieces, materials, kerfMm);
  const hardwareBreakdown = calculateHardwareBreakdown(hardwareSelections, hardwareCatalog);

  const totalSheetsCost = roundMoney(
    materialsBreakdown.reduce((sum, line) => sum + line.totalCost, 0),
  );
  const totalHardwareCost = roundMoney(
    hardwareBreakdown.reduce((sum, line) => sum + line.totalCost, 0),
  );
  const subtotal = roundMoney(totalSheetsCost + totalHardwareCost);
  const profitMarginValue = roundMoney(subtotal * (safeMarginPercent / 100));
  const finalCost = roundMoney(subtotal + profitMarginValue);

  const totalAreaM2 = roundArea(
    materialsBreakdown.reduce((sum, line) => sum + line.totalAreaM2, 0),
  );
  const totalPieceCount = materialsBreakdown.reduce((sum, line) => sum + line.totalPieceCount, 0);

  return {
    generatedAt: new Date().toISOString(),
    materialsBreakdown,
    hardwareBreakdown,
    totalSheetsCost,
    totalHardwareCost,
    subtotal,
    profitMarginPercent: safeMarginPercent,
    profitMarginValue,
    finalCost,
    totalAreaM2,
    totalPieceCount,
  };
}
