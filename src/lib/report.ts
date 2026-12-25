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
import { DEFAULT_CUTTING_KERF_MM } from './calculator';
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
  /** Título da coluna do meio; ausente = "Detalhe" (propostas antigas). */
  detailLabel?: string;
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

export interface ReportModule {
  name: string;
  size: string;
  pieceIds: string[];
}

/** Subtítulo da proposta. Num conjunto, as medidas de cada módulo vão no resumo: aqui não cabem. */
export function reportSubtitle(report: ReportModel): string {
  return /^Conjunto de \d+ módulos$/.test(report.furnitureTypeName)
    ? report.furnitureTypeName
    : `${report.furnitureTypeName} · ${report.moduleLabel}`;
}

/** Forma de pagamento, para aparecer junto do valor. */
export function paymentLine(report: ReportModel): string | null {
  return report.terms?.lines.find((line) => line.label === 'Forma de pagamento')?.value ?? null;
}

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
  /** Os módulos, quando há mais de um: cada um vira uma seção da proposta. */
  modules?: ReportModule[];
  /** Injetável para o relatório ser reproduzível nos testes. */
  generatedAt?: string;
}

/**
 * "Valor inclui…" só com o que está no orçamento: prometer montagem ou ferragem
 * que não foi cobrada vira prejuízo do marceneiro.
 */
function describeInclusions(hasHardware: boolean, extras: QuoteExtra[]): string {
  const hasInstall = extras.some((extra) => extra.value > 0 && /montagem|instala/i.test(extra.label));
  const items = ['material', ...(hasHardware ? ['ferragens'] : []), 'corte sob medida', ...(hasInstall ? ['montagem do móvel'] : [])];
  return `Valor inclui ${new Intl.ListFormat('pt-BR').format(items)}.`;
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

/** O material que ocupa mais área nas peças. */
function mainMaterial(pieces: FurniturePiece[], materials: Material[]): Material | undefined {
  const areaByMaterial = new Map<string, number>();
  for (const piece of pieces) {
    const area = piece.width_mm * piece.height_mm * Math.max(piece.quantity, 0);
    areaByMaterial.set(piece.material_id, (areaByMaterial.get(piece.material_id) ?? 0) + area);
  }
  const bestId = [...areaByMaterial].sort((a, b) => b[1] - a[1])[0]?.[0];
  return materials.find((material) => material.id === bestId);
}

function materialLabel(material: Material | undefined): string {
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
  modules: ReportModule[],
): ReportSection[] {
  const materialById = new Map(materials.map((material) => [material.id, material]));

  return [
    {
      id: 'chapas',
      title: 'Chapas por material',
      hint: `Chapas pelo plano de corte otimizado · folga de serra: ${DEFAULT_CUTTING_KERF_MM}mm.`,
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
      // Um móvel de cada vez: é assim que a oficina separa as peças.
      rows: (modules.length > 1
        ? modules.flatMap((module) => sortedForClient(pieces.filter((piece) => module.pieceIds.includes(piece.id))))
        : sortedForClient(pieces)
      ).map((piece) => {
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

interface ClientSectionsParams {
  lines: QuoteLine[];
  pieces: FurniturePiece[];
  materials: Material[];
  modules: ReportModule[];
  /** Desligado, nenhuma linha leva valor: o cliente vê só o total. */
  showPrices: boolean;
}

/**
 * Seções do cliente: uma por módulo (ou uma só, "Peças do seu móvel"), depois
 * ferragens e serviços. Material e nome do módulo ficam no título da seção; a
 * linha só traz o que muda de uma peça para a outra.
 */
function buildClientSections({ lines, pieces, materials, modules, showPrices }: ClientSectionsParams): ReportSection[] {
  const lineById = new Map(lines.filter((line) => line.kind === 'peca').map((line) => [line.id, line]));

  const section = (
    id: string,
    title: string,
    hint: string | null,
    rows: { line: QuoteLine; label: string; detail: string }[],
    detailLabel?: string,
  ): ReportSection => ({
    id,
    title,
    hint,
    detailLabel,
    showMoney: showPrices,
    rows: rows.map(({ line, label, detail }) => ({
      label,
      detail,
      quantity: `${line.quantity}`,
      unitValue: showPrices ? line.unitPrice : null,
      totalValue: showPrices ? line.total : null,
    })),
    total: showPrices ? rows.reduce((sum, { line }) => sum + line.total, 0) : null,
  });

  const pieceSection = (id: string, title: string, size: string | null, own: FurniturePiece[], prefix: string) => {
    const main = mainMaterial(own, materials);
    const rows = sortedForClient(own).flatMap((piece) => {
      const line = lineById.get(piece.id);
      if (!line) return [];
      const label = piece.name.startsWith(prefix) ? piece.name.slice(prefix.length) : piece.name;
      const material = piece.material_id === main?.id ? null : materials.find((entry) => entry.id === piece.material_id);
      return [{ line, label, detail: [line.detail, material?.name].filter(Boolean).join(' · ') }];
    });
    return section(id, title, [size, materialLabel(main)].filter(Boolean).join(' · '), rows, 'Medidas');
  };

  const sections =
    modules.length > 1
      ? modules.map((module, index) =>
          pieceSection(
            `modulo-${index + 1}`,
            module.name,
            module.size,
            pieces.filter((piece) => module.pieceIds.includes(piece.id)),
            `${module.name} · `,
          ),
        )
      : [pieceSection('composicao', 'Peças do seu móvel', null, pieces, '')];

  const others = (kind: QuoteLine['kind']) =>
    lines.filter((line) => line.kind === kind).map((line) => ({ line, label: line.label, detail: showPrices ? line.detail : 'incluso no valor' }));
  const hardware = others('ferragem');
  const services = others('extra');
  if (hardware.length > 0) sections.push(section('ferragens-inclusas', 'Ferragens e acessórios', null, hardware));
  if (services.length > 0) sections.push(section('servicos', 'Serviços', null, services));

  return sections.filter((entry) => entry.rows.length > 0);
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
  const modules = params.modules ?? [];
  const generatedAt = params.generatedAt ?? budget.generatedAt;
  const typeName = params.furnitureTypeName ?? getFurnitureType(furnitureType).name;
  const moduleLabel = params.moduleLabel ?? formatDimensions(module.width_mm, module.height_mm, module.depth_mm);
  const sizeHighlights: ReportHighlight[] =
    modules.length > 1
      ? modules.map((entry) => ({ label: entry.name, value: entry.size }))
      : [{ label: 'Medidas (L × A × P)', value: moduleLabel }];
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
        ...sizeHighlights,
        { label: 'Material', value: materialLabel(mainMaterial(pieces, materials)) },
        { label: 'Composição', value: describeComposition(pieces) || 'A definir' },
      ],
      sections: buildClientSections({ lines: quote.lines, pieces, materials, modules, showPrices: showItemPrices }),
      finalCost: quote.total,
      finalCostLabel: 'Investimento total',
      internalTotals: null,
      notes: [
        // Com condições comerciais, a validade já está lá.
        ...(terms ? [] : [`Proposta válida por ${validityDays} dias.`]),
        describeInclusions(budget.totalHardwareCost > 0, extras),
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
      ...sizeHighlights,
      { label: 'Peças', value: `${budget.totalPieceCount}` },
      { label: 'Chapas', value: `${totalSheets}` },
      { label: 'Área total', value: formatArea(budget.totalAreaM2) },
    ],
    sections: buildInternalSections(budget, pieces, materials, modules),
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
      `Nº de chapas pelo plano de corte otimizado (encaixe real das peças). Folga de serra: ${DEFAULT_CUTTING_KERF_MM}mm.`,
      'A margem é o que sobra entre o valor cobrado e o custo de fabricação (chapas + ferragens).',
      'Documento interno: não enviar ao cliente.',
    ],
    business,
    intro,
    watermark: false,
    terms: null,
  };
}
