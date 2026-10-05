/**
 * Relatório do projeto, em duas versões.
 *
 * A diferença entre elas é uma REGRA DE NEGÓCIO, não estética:
 *
 *   - `interno`: custo de cada chapa, número de chapas, custo das ferragens,
 *     subtotal de fabricação, margem aplicada e a lista de corte da oficina.
 *   - `cliente`: o que compõe o móvel, medidas de cada peça, ferragens inclusas
 *     e o valor final. NUNCA custo de compra e NUNCA a margem.
 *
 * O modelo do cliente é construído sem sequer ler os campos de custo, e o
 * `npm run verify` confere que nenhum valor interno vaza para ele — porque um
 * vazamento desses não quebra a tela, só o orçamento do marceneiro.
 */
import { DEFAULT_CUTTING_KERF_MM, DEFAULT_SHEET_WASTE_FACTOR } from './calculator';
import { ROLE_LABELS, getFurnitureType } from './furnitureTypes';
import { calculateQuote } from './quote';
import type { QuoteLine } from './quote';
import { addDays, formatArea, formatDimensions } from './format';
import { buildReportTerms } from './terms';
import type { CommercialTerms, ReportTerms } from './terms';
import type {
  BudgetResult,
  FurniturePiece,
  FurnitureTypeId,
  Hardware,
  HardwareSelection,
  Material,
  ModuleDimensions,
  PieceRole,
  QuoteExtra,
} from '../types';

export type ReportAudience = 'interno' | 'cliente';

export interface ReportRow {
  label: string;
  detail: string;
  quantity: string;
  /** Em reais. `null` significa "não revelar", que é diferente de zero. */
  unitValue: number | null;
  totalValue: number | null;
}

export interface ReportSection {
  id: string;
  title: string;
  hint: string | null;
  rows: ReportRow[];
  /** Total da seção, ou `null` quando a seção não fala de dinheiro. */
  total: number | null;
  showMoney: boolean;
}

export interface ReportHighlight {
  label: string;
  value: string;
}

export interface InternalTotals {
  materials: number;
  hardware: number;
  /** Valores extras cobrados (montagem, frete…), fora do custo de fabricação. */
  extras: number;
  subtotal: number;
  /** Margem EFETIVA: o que sobra entre o valor cobrado e o custo. */
  marginPercent: number;
  marginValue: number;
}

/** Dados da marcenaria que assina a proposta. Nada aqui é sigiloso. */
export interface BusinessInfo {
  name: string;
  phone: string;
  city: string;
}

export interface ReportModel {
  audience: ReportAudience;
  projectName: string;
  clientName: string | null;
  furnitureTypeName: string;
  moduleLabel: string;
  generatedAt: string;
  validUntil: string | null;
  highlights: ReportHighlight[];
  sections: ReportSection[];
  finalCost: number;
  finalCostLabel: string;
  /** Existe apenas na versão interna; é `null` na do cliente. */
  internalTotals: InternalTotals | null;
  notes: string[];
  /** Quem assina a proposta; `null` quando o perfil não foi preenchido. */
  business: BusinessInfo | null;
  /** Texto de apresentação da proposta (gerado por IA ou escrito à mão). */
  intro: string | null;
  /** "gerado com o sistema" no rodapé — planos grátis e Pro; Empresarial não leva. */
  watermark: boolean;
  /** Prazo, pagamento e aceite. Só na versão do cliente; propostas antigas não têm. */
  terms?: ReportTerms | null;
}

/** Plural dos papéis, para descrever o móvel em linguagem de cliente. */
const ROLE_PLURAL: Record<PieceRole, string> = {
  lateral: 'laterais',
  base: 'bases',
  tampo: 'tampos',
  fundo: 'fundos',
  prateleira: 'prateleiras',
  porta: 'portas',
  divisoria: 'divisórias',
  gaveta_frente: 'frentes de gaveta',
  outro: 'peças complementares',
};

/** Ordem em que os itens aparecem para o cliente: o que ele vê primeiro. */
const CLIENT_ROLE_ORDER: PieceRole[] = [
  'porta',
  'gaveta_frente',
  'prateleira',
  'divisoria',
  'tampo',
  'base',
  'lateral',
  'fundo',
  'outro',
];

export const DEFAULT_VALIDITY_DAYS = 15;

export interface BuildReportParams {
  audience: ReportAudience;
  projectName: string;
  clientName?: string | null;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  pieces: FurniturePiece[];
  materials: Material[];
  hardwareSelections: HardwareSelection[];
  hardwareCatalog: Hardware[];
  profitMarginPercent: number;
  validityDays?: number;
  /** Itens extras do orçamento (montagem, frete…). */
  extras?: QuoteExtra[];
  /**
   * Mostra ao cliente o valor de cada peça. Desligado, o cliente vê só o total.
   * Padrão: ligado, porque orçamento detalhado passa mais credibilidade.
   */
  showItemPrices?: boolean;
  business?: BusinessInfo | null;
  intro?: string | null;
  /** Vem do plano do usuário (`subscription.limits.watermark`). Padrão: sem marca. */
  watermark?: boolean;
  /** Condições comerciais; a validade daqui vale mais que `validityDays`. */
  terms?: CommercialTerms | null;
  /** Projeto com vários módulos: nome e medidas do conjunto, no lugar das de um móvel só. */
  furnitureTypeName?: string;
  moduleLabel?: string;
  /** Injetável para o relatório ser reproduzível nos testes. */
  generatedAt?: string;
}

/**
 * Descreve a composição do móvel: "2 portas · 3 prateleiras · 1 fundo".
 */
export function describeComposition(pieces: FurniturePiece[]): string {
  const byRole = new Map<PieceRole, number>();
  for (const piece of pieces) {
    const quantity = Number.isFinite(piece.quantity) ? Math.max(Math.floor(piece.quantity), 0) : 0;
    byRole.set(piece.role, (byRole.get(piece.role) ?? 0) + quantity);
  }

  const parts: string[] = [];
  for (const role of CLIENT_ROLE_ORDER) {
    const count = byRole.get(role);
    if (!count) continue;
    const label = count === 1 ? ROLE_LABELS[role].toLowerCase() : ROLE_PLURAL[role];
    parts.push(`${count} ${label}`);
  }

  return parts.join(' · ');
}

function sortedForClient(pieces: FurniturePiece[]): FurniturePiece[] {
  return [...pieces].sort((a, b) => {
    const orderA = CLIENT_ROLE_ORDER.indexOf(a.role);
    const orderB = CLIENT_ROLE_ORDER.indexOf(b.role);
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

function mainMaterialName(pieces: FurniturePiece[], materials: Material[]): string {
  const byId = new Map(materials.map((material) => [material.id, material]));
  const areaByMaterial = new Map<string, number>();

  for (const piece of pieces) {
    const area = piece.width_mm * piece.height_mm * Math.max(piece.quantity, 0);
    areaByMaterial.set(piece.material_id, (areaByMaterial.get(piece.material_id) ?? 0) + area);
  }

  let bestId: string | null = null;
  let bestArea = -1;
  for (const [materialId, area] of areaByMaterial) {
    if (area > bestArea) {
      bestArea = area;
      bestId = materialId;
    }
  }

  const material = bestId ? byId.get(bestId) : undefined;
  if (!material) return 'Material não definido';
  // Muitos nomes já trazem a espessura ("MDF Branco 18mm"): não repete.
  return material.name.includes(`${material.thickness_mm}mm`)
    ? material.name
    : `${material.name} (${material.thickness_mm}mm)`;
}

function buildInternalSections(
  budget: BudgetResult,
  pieces: FurniturePiece[],
  materials: Material[],
): ReportSection[] {
  const materialById = new Map(materials.map((material) => [material.id, material]));

  return [
    {
      id: 'chapas',
      title: 'Chapas por material',
      hint: `Aproveitamento considerado: ${Math.round(DEFAULT_SHEET_WASTE_FACTOR * 100)}% · folga de serra: ${DEFAULT_CUTTING_KERF_MM}mm.`,
      showMoney: true,
      rows: budget.materialsBreakdown.map((line) => ({
        label: line.materialName,
        detail: `${line.sheetsNeeded} chapa(s) · ${formatArea(line.totalAreaM2)}`,
        quantity: `${line.totalPieceCount} peça(s)`,
        unitValue: line.costPerSheet,
        totalValue: line.totalCost,
      })),
      total: budget.totalSheetsCost,
    },
    {
      id: 'ferragens',
      title: 'Ferragens',
      hint: null,
      showMoney: true,
      rows: budget.hardwareBreakdown.map((line) => ({
        label: line.hardwareName,
        detail: `unidade: ${line.unitType}`,
        quantity: `${line.quantity} ${line.unitType}`,
        unitValue: line.unitCost,
        totalValue: line.totalCost,
      })),
      total: budget.totalHardwareCost,
    },
    {
      id: 'corte',
      title: 'Lista de corte',
      hint: 'Medidas finais de cada peça, já com os descontos de encaixe.',
      showMoney: false,
      rows: sortedForClient(pieces).map((piece) => {
        const material = materialById.get(piece.material_id);
        return {
          label: piece.name,
          detail: `${ROLE_LABELS[piece.role]} · ${material?.name ?? 'material não definido'}`,
          quantity: `${piece.quantity} × ${formatDimensions(piece.width_mm, piece.height_mm, piece.depth_mm)}`,
          unitValue: null,
          totalValue: null,
        };
      }),
      total: null,
    },
  ];
}

function priced(lines: QuoteLine[]): ReportRow[] {
  return lines.map((line) => ({
    label: line.label,
    detail: line.detail,
    quantity: `${line.quantity}`,
    unitValue: line.unitPrice,
    totalValue: line.total,
  }));
}

function sumOf(lines: QuoteLine[]): number {
  return lines.reduce((sum, line) => sum + line.total, 0);
}

/** Seções do cliente COM o valor de cada item (versão detalhada). */
function buildPricedClientSections(
  quoteLines: QuoteLine[],
  pieces: FurniturePiece[],
  materials: Material[],
): ReportSection[] {
  const materialById = new Map(materials.map((material) => [material.id, material]));
  const pieceById = new Map(pieces.map((piece) => [piece.id, piece]));
  const pieceLines = quoteLines.filter((line) => line.kind === 'peca');
  const hardwareLines = quoteLines.filter((line) => line.kind === 'ferragem');
  const extraLines = quoteLines.filter((line) => line.kind === 'extra');

  const sortedPieceLines = [...pieceLines].sort((a, b) => {
    const pieceA = pieceById.get(a.id);
    const pieceB = pieceById.get(b.id);
    const orderA = pieceA ? CLIENT_ROLE_ORDER.indexOf(pieceA.role) : 99;
    const orderB = pieceB ? CLIENT_ROLE_ORDER.indexOf(pieceB.role) : 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.label.localeCompare(b.label, 'pt-BR');
  });

  const sections: ReportSection[] = [
    {
      id: 'composicao',
      title: 'Peças do seu móvel',
      hint: 'Todas as peças são cortadas sob medida para o seu ambiente.',
      showMoney: true,
      rows: sortedPieceLines.map((line) => {
        const piece = pieceById.get(line.id);
        const material = piece ? materialById.get(piece.material_id) : undefined;
        const kind = piece ? ROLE_LABELS[piece.role] : '';
        return {
          label: line.label,
          detail: [kind, material?.name, line.detail].filter(Boolean).join(' · '),
          quantity: `${line.quantity}`,
          unitValue: line.unitPrice,
          totalValue: line.total,
        };
      }),
      total: sumOf(pieceLines),
    },
  ];

  if (hardwareLines.length > 0) {
    sections.push({
      id: 'ferragens-inclusas',
      title: 'Ferragens e acessórios',
      hint: null,
      showMoney: true,
      rows: priced(hardwareLines),
      total: sumOf(hardwareLines),
    });
  }

  if (extraLines.length > 0) {
    sections.push({
      id: 'servicos',
      title: 'Serviços',
      hint: null,
      showMoney: true,
      rows: priced(extraLines),
      total: sumOf(extraLines),
    });
  }

  return sections;
}

function buildClientSections(
  pieces: FurniturePiece[],
  materials: Material[],
  hardwareSelections: HardwareSelection[],
  hardwareCatalog: Hardware[],
  extraLines: QuoteLine[],
): ReportSection[] {
  const materialById = new Map(materials.map((material) => [material.id, material]));
  const hardwareById = new Map(hardwareCatalog.map((hardware) => [hardware.id, hardware]));

  const sections: ReportSection[] = [
    {
      id: 'composicao',
      title: 'O que compõe o seu móvel',
      hint: 'Todas as peças são cortadas sob medida para o seu ambiente.',
      showMoney: false,
      rows: sortedForClient(pieces).map((piece) => {
        const material = materialById.get(piece.material_id);
        return {
          label: piece.name,
          detail: `${ROLE_LABELS[piece.role]}${material ? ` · ${material.name}` : ''}`,
          quantity: `${piece.quantity} × ${formatDimensions(piece.width_mm, piece.height_mm)}`,
          unitValue: null,
          totalValue: null,
        };
      }),
      total: null,
    },
    {
      id: 'ferragens-inclusas',
      title: 'Ferragens e acessórios inclusos',
      hint: hardwareSelections.length === 0 ? 'Nenhuma ferragem incluída neste orçamento.' : null,
      showMoney: false,
      rows: hardwareSelections.map((selection) => {
        const hardware = hardwareById.get(selection.hardware_id);
        return {
          label: hardware?.name ?? 'Ferragem',
          detail: 'incluída no valor',
          quantity: `${selection.quantity} ${hardware?.unit_type ?? 'pç'}`,
          unitValue: null,
          totalValue: null,
        };
      }),
      total: null,
    },
  ];

  // Sem o detalhe por peça, os serviços continuam visíveis: o total do cliente
  // os inclui, e um valor que ele não consegue explicar gera desconfiança.
  if (extraLines.length > 0) {
    sections.push({
      id: 'servicos',
      title: 'Serviços inclusos',
      hint: null,
      showMoney: false,
      rows: extraLines.map((line) => ({
        label: line.label,
        detail: 'incluído no valor',
        quantity: '1',
        unitValue: null,
        totalValue: null,
      })),
      total: null,
    });
  }

  return sections;
}

/**
 * Monta o relatório. O orçamento vem de `calculateBudget`, então os números
 * daqui são exatamente os mesmos do painel de orçamento da tela.
 */
export function buildReport(params: BuildReportParams): ReportModel {
  const {
    audience,
    projectName,
    clientName = null,
    furnitureType,
    module,
    pieces,
    materials,
    hardwareSelections,
    hardwareCatalog,
    profitMarginPercent,
    terms = null,
    extras = [],
    showItemPrices = true,
    business = null,
    intro = null,
    watermark = false,
  } = params;

  const validityDays = terms?.validityDays ?? params.validityDays ?? DEFAULT_VALIDITY_DAYS;
  const quote = calculateQuote({
    pieces,
    materials,
    hardwareSelections,
    hardwareCatalog,
    profitMarginPercent,
    extras,
  });
  const budget = quote.budget;
  const extraLines = quote.lines.filter((line) => line.kind === 'extra');
  const generatedAt = params.generatedAt ?? budget.generatedAt;
  const typeName = params.furnitureTypeName ?? getFurnitureType(furnitureType).name;
  const moduleLabel = params.moduleLabel ?? formatDimensions(module.width_mm, module.height_mm, module.depth_mm);
  const totalSheets = budget.materialsBreakdown.reduce((sum, line) => sum + line.sheetsNeeded, 0);

  if (audience === 'cliente') {
    return {
      audience,
      projectName,
      clientName,
      furnitureTypeName: typeName,
      moduleLabel,
      generatedAt,
      validUntil: addDays(generatedAt, validityDays),
      highlights: [
        { label: 'Móvel', value: typeName },
        { label: 'Medidas (L × A × P)', value: moduleLabel },
        { label: 'Material', value: mainMaterialName(pieces, materials) },
        { label: 'Composição', value: describeComposition(pieces) || 'A definir' },
      ],
      sections: showItemPrices
        ? buildPricedClientSections(quote.lines, pieces, materials)
        : buildClientSections(pieces, materials, hardwareSelections, hardwareCatalog, extraLines),
      finalCost: quote.total,
      finalCostLabel: 'Investimento total',
      internalTotals: null,
      notes: [
        `Proposta válida por ${validityDays} dias.`,
        'Valor inclui material, ferragens, corte sob medida e montagem do móvel.',
        'As imagens são simulações do móvel no seu ambiente; pode haver pequena variação de tonalidade do material.',
      ],
      business,
      intro,
      watermark: audience === 'cliente' && watermark,
      terms: terms ? buildReportTerms(quote.total, terms) : null,
    };
  }

  return {
    audience,
    projectName,
    clientName,
    furnitureTypeName: typeName,
    moduleLabel,
    generatedAt,
    validUntil: null,
    highlights: [
      { label: 'Móvel', value: typeName },
      { label: 'Medidas (L × A × P)', value: moduleLabel },
      { label: 'Peças', value: `${budget.totalPieceCount}` },
      { label: 'Chapas', value: `${totalSheets}` },
      { label: 'Área total', value: formatArea(budget.totalAreaM2) },
    ],
    sections: buildInternalSections(budget, pieces, materials),
    finalCost: quote.total,
    finalCostLabel: 'Preço final cobrado',
    internalTotals: {
      materials: budget.totalSheetsCost,
      hardware: budget.totalHardwareCost,
      extras: quote.extrasTotal,
      subtotal: budget.subtotal,
      marginPercent:
        budget.subtotal > 0 ? Math.round((quote.effectiveProfit / budget.subtotal) * 1000) / 10 : 0,
      marginValue: quote.effectiveProfit,
    },
    notes: [
      `Aproveitamento de chapa: ${Math.round(DEFAULT_SHEET_WASTE_FACTOR * 100)}%. Folga de serra: ${DEFAULT_CUTTING_KERF_MM}mm.`,
      'A margem é o que sobra entre o valor cobrado e o custo de fabricação (chapas + ferragens).',
      'Documento interno: não enviar ao cliente.',
    ],
    business,
    intro,
    watermark: false,
    terms: null,
  };
}
