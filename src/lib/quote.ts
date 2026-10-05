/**
 * Orçamento peça por peça — o valor que o CLIENTE vê.
 *
 * `calculator.ts` responde "quanto custa fabricar" (chapas inteiras + ferragens).
 * Este módulo responde "quanto cobro por cada item": cada peça tem um valor de
 * venda, que o usuário pode definir à mão ou deixar o sistema calcular.
 *
 * Valor calculado de uma peça = fatia do custo do material (proporcional à
 * área da peça dentro do custo de chapas do seu material) × (1 + margem).
 * Quando o usuário digita o valor, ele manda: a margem efetiva do projeto passa
 * a ser a diferença entre o que ele cobra e o que gasta, e é mostrada só na
 * versão interna.
 *
 * O total é SEMPRE a soma das linhas, para o cliente conferir a conta na mão.
 */
import { calculateBudget, calculatePieceArea, roundMoney } from './calculator';
import type {
  BudgetResult,
  FurniturePiece,
  Hardware,
  HardwareSelection,
  Material,
  QuoteExtra,
} from '../types';

export type QuoteLineKind = 'peca' | 'ferragem' | 'extra';

export interface QuoteLine {
  kind: QuoteLineKind;
  id: string;
  label: string;
  detail: string;
  quantity: number;
  /** Valor de venda de uma unidade, em reais. */
  unitPrice: number;
  total: number;
  /** True quando o valor foi digitado pelo usuário. */
  isManual: boolean;
}

export interface QuoteResult {
  lines: QuoteLine[];
  /** Soma exata das linhas: o que o cliente paga. */
  total: number;
  /** Custo de fabricação (chapas + ferragens); nunca vai para o cliente. */
  cost: number;
  extrasTotal: number;
  /** Lucro efetivo: total − custo − extras. Só na versão interna. */
  effectiveProfit: number;
  budget: BudgetResult;
}

export interface QuoteParams {
  pieces: FurniturePiece[];
  materials: Material[];
  hardwareSelections: HardwareSelection[];
  hardwareCatalog: Hardware[];
  profitMarginPercent: number;
  extras?: QuoteExtra[];
}

function isValidPrice(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function safeQuantity(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculateQuote(params: QuoteParams): QuoteResult {
  const { pieces, materials, hardwareSelections, hardwareCatalog, extras = [] } = params;
  const budget = calculateBudget(
    pieces,
    materials,
    hardwareSelections,
    hardwareCatalog,
    params.profitMarginPercent,
  );
  const markup = 1 + budget.profitMarginPercent / 100;

  const materialCostById = new Map(budget.materialsBreakdown.map((line) => [line.material_id, line]));

  // Área total por material, para repartir o custo das chapas entre as peças.
  const areaByMaterial = new Map<string, number>();
  for (const piece of pieces) {
    const { totalAreaM2 } = calculatePieceArea(piece.width_mm, piece.height_mm, piece.quantity);
    areaByMaterial.set(piece.material_id, (areaByMaterial.get(piece.material_id) ?? 0) + totalAreaM2);
  }

  const lines: QuoteLine[] = [];

  for (const piece of pieces) {
    const quantity = safeQuantity(piece.quantity);
    const { unitAreaM2 } = calculatePieceArea(piece.width_mm, piece.height_mm, 1);
    const materialLine = materialCostById.get(piece.material_id);
    const materialArea = areaByMaterial.get(piece.material_id) ?? 0;
    const unitCost =
      materialLine && materialArea > 0 ? (materialLine.totalCost / materialArea) * unitAreaM2 : 0;

    const isManual = isValidPrice(piece.unit_price);
    const unitPrice = roundMoney(isManual ? (piece.unit_price as number) : unitCost * markup);

    lines.push({
      kind: 'peca',
      id: piece.id,
      label: piece.name,
      detail: `${Math.round(piece.width_mm)} × ${Math.round(piece.height_mm)}mm`,
      quantity,
      unitPrice,
      total: roundMoney(unitPrice * quantity),
      isManual,
    });
  }

  for (const line of budget.hardwareBreakdown) {
    const unitPrice = roundMoney(line.unitCost * markup);
    lines.push({
      kind: 'ferragem',
      id: line.hardware_id,
      label: line.hardwareName,
      detail: `por ${line.unitType}`,
      quantity: line.quantity,
      unitPrice,
      total: roundMoney(unitPrice * line.quantity),
      isManual: false,
    });
  }

  let extrasTotal = 0;
  for (const extra of extras) {
    if (!isValidPrice(extra.value) || extra.label.trim() === '') continue;
    const value = roundMoney(extra.value);
    extrasTotal += value;
    lines.push({
      kind: 'extra',
      id: extra.id,
      label: extra.label.trim(),
      detail: '',
      quantity: 1,
      unitPrice: value,
      total: value,
      isManual: true,
    });
  }

  const total = roundMoney(lines.reduce((sum, line) => sum + line.total, 0));
  const cost = budget.subtotal;
  extrasTotal = roundMoney(extrasTotal);

  return {
    lines,
    total,
    cost,
    extrasTotal,
    effectiveProfit: roundMoney(total - cost - extrasTotal),
    budget,
  };
}
