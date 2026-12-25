/**
 * Motor de montagem — transforma uma lista de peças soltas no móvel montado
 * (vista frontal 2D).
 *
 * É puro e determinístico, na mesma linha do `calculator.ts`: recebe peças +
 * medidas do módulo e devolve a posição exata de cada peça em milímetros,
 * a ordem de desenho e os avisos de incompatibilidade. Não desenha nada e
 * não conhece React — quem desenha é o `AssemblyView.tsx`.
 *
 * Sistema de coordenadas: origem no canto SUPERIOR ESQUERDO do módulo,
 * eixo X para a direita, eixo Y para baixo, tudo em milímetros.
 */
import {
  DOOR_GAP_MM,
  MAX_DRAWER_WIDTH_MM,
  MAX_HINGED_DOOR_WIDTH_MM,
  MAX_SLIDING_DOOR_WIDTH_MM,
  ROLE_ORIENTATION,
  SHELF_SETBACK_MM,
  bayWidthMm,
  dividersNeeded,
  isDrawerBoxPart,
  maxShelfSpanMm,
} from './furnitureTypes';
import type {
  AssemblyPlacement,
  AssemblyResult,
  AssemblyWarning,
  ConnectionPoint,
  DragSnapResult,
  FrontLayout,
  FurniturePiece,
  ManualPlacementMap,
  Material,
  ModuleDimensions,
  PieceOrientation,
  PieceRole,
  SnapGuide,
} from '../types';

/** Espessura estrutural assumida quando nenhum material informa a sua. */
export const FALLBACK_THICKNESS_MM = 18;

/**
 * Tolerância do ímã: diferença máxima, em mm, entre a medida informada e a
 * medida ideal do vão para a peça ainda ser considerada "encaixada".
 */
export const DEFAULT_SNAP_TOLERANCE_MM = 3;

/**
 * Ordem de desenho na vista frontal. O fundo fica atrás de tudo e as portas
 * na frente de tudo, exatamente como no móvel real.
 */
const Z_INDEX: Record<PieceRole, number> = {
  fundo: 0,
  outro: 10,
  lateral: 20,
  tampo: 30,
  base: 30,
  prateleira: 40,
  divisoria: 45,
  gaveta_frente: 60,
  porta: 70,
};

/** Papéis que ficam na frente e são escondidos no modo "ver por dentro". */
export const FRONT_COVER_ROLES: PieceRole[] = ['porta', 'gaveta_frente'];

/**
 * Tolerância do ímã durante o arraste, em pixels de tela. Convertida para mm
 * pela escala do canvas, para que o ímã "puxe" sempre na mesma distância
 * visual, independente do zoom.
 */
export const DRAG_SNAP_TOLERANCE_PX = 12;

export interface AssemblyOptions {
  snapToleranceMm?: number;
  /** Força uma espessura estrutural em vez de deduzir do material das laterais. */
  thicknessMm?: number;
  /** Posições definidas por arraste manual, por unidade de peça. */
  manualPositions?: ManualPlacementMap;
  /**
   * Posições exatas por unidade, vindas de um gerador (móvel em grade). Valem no
   * lugar da distribuição automática do papel, sem aviso e sem contar como
   * "movida à mão": o arraste do usuário ainda tem prioridade sobre elas.
   */
  fixedPositions?: ManualPlacementMap;
  /** Não avisa de peças sem papel estrutural (caixas de gaveta de um gerador). */
  quietUnplaced?: boolean;
  /**
   * Organização da frente do modelo (portas de correr, bloco de gavetas,
   * alinhamentos). Ausente = comportamento clássico: portas lado a lado
   * centralizadas e gavetas distribuídas no vão.
   */
  layout?: FrontLayout;
}

/**
 * Chave de uma unidade posicionada. Como uma peça pode ter quantidade > 1,
 * a identidade de cada unidade no canvas é `id da peça` + `índice da unidade`.
 */
export function placementKey(pieceId: string, unitIndex: number): string {
  return `${pieceId}#${unitIndex}`;
}

export function parsePlacementKey(key: string): { pieceId: string; unitIndex: number } | null {
  const separator = key.lastIndexOf('#');
  if (separator <= 0) return null;
  const unitIndex = Number(key.slice(separator + 1));
  if (!Number.isInteger(unitIndex) || unitIndex < 0) return null;
  return { pieceId: key.slice(0, separator), unitIndex };
}

/**
 * Remove do mapa de posições manuais todas as unidades de uma peça — usado
 * quando a peça é excluída ou devolvida ao encaixe automático.
 */
export function clearManualPositionsForPiece(
  manualPositions: ManualPlacementMap,
  pieceId: string,
): ManualPlacementMap {
  const next: ManualPlacementMap = {};
  for (const [key, value] of Object.entries(manualPositions)) {
    if (parsePlacementKey(key)?.pieceId !== pieceId) next[key] = value;
  }
  return next;
}

/** Ids das peças que têm ao menos uma unidade posicionada manualmente. */
export function manuallyMovedPieceIds(manualPositions: ManualPlacementMap): Set<string> {
  const ids = new Set<string>();
  for (const key of Object.keys(manualPositions)) {
    const parsed = parsePlacementKey(key);
    if (parsed) ids.add(parsed.pieceId);
  }
  return ids;
}

interface PieceUnit {
  piece: FurniturePiece;
  unitIndex: number;
}

// ---------------------------------------------------------------------------
// Helpers geométricos
// ---------------------------------------------------------------------------

function safeDimension(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Tamanho que a peça ocupa na vista frontal. Depende da orientação:
 * um painel deitado (prateleira) aparece de frente como uma faixa de altura
 * igual à sua espessura, não à sua profundidade real.
 */
export function frontFootprint(
  orientation: PieceOrientation,
  piece: FurniturePiece,
  thicknessMm: number,
): { frontWidth_mm: number; frontHeight_mm: number } {
  const width = safeDimension(piece.width_mm);
  const height = safeDimension(piece.height_mm);
  const panelThickness = safeDimension(piece.depth_mm) || thicknessMm;

  if (orientation === 'vertical') {
    return { frontWidth_mm: panelThickness, frontHeight_mm: height };
  }
  if (orientation === 'horizontal') {
    return { frontWidth_mm: width, frontHeight_mm: panelThickness };
  }
  return { frontWidth_mm: width, frontHeight_mm: height };
}

/** Expande as peças em unidades individuais (quantidade 3 → 3 unidades). */
function expandUnits(pieces: FurniturePiece[]): PieceUnit[] {
  const units: PieceUnit[] = [];
  for (const piece of pieces) {
    const quantity = Number.isFinite(piece.quantity) ? Math.floor(piece.quantity) : 0;
    for (let unitIndex = 0; unitIndex < Math.max(quantity, 0); unitIndex += 1) {
      units.push({ piece, unitIndex });
    }
  }
  return units;
}

/**
 * Deduz a espessura estrutural do módulo: prioriza o material das laterais
 * (é ela que define os vãos internos), com fallback para o material mais
 * usado no projeto.
 */
export function resolveStructuralThickness(
  pieces: FurniturePiece[],
  materials: Material[],
  override?: number,
): number {
  if (override && override > 0) return override;

  const lookup = new Map(materials.map((material) => [material.id, material]));

  const lateral = pieces.find((piece) => piece.role === 'lateral');
  const lateralThickness = lateral ? lookup.get(lateral.material_id)?.thickness_mm : undefined;
  if (lateralThickness && lateralThickness > 0) return lateralThickness;

  for (const piece of pieces) {
    const thickness = lookup.get(piece.material_id)?.thickness_mm;
    if (thickness && thickness > 0) return thickness;
  }

  return FALLBACK_THICKNESS_MM;
}

/**
 * Pontos de conexão (o "ímã") de uma peça posicionada: o ponto médio de cada
 * uma das quatro faces, com a lista de papéis que encostam naquela face.
 * A fase de arraste usa isso para grudar a peça no encaixe mais próximo.
 */
function buildConnectionPoints(
  placementId: string,
  orientation: PieceOrientation,
  x: number,
  y: number,
  frontWidth: number,
  frontHeight: number,
): ConnectionPoint[] {
  const horizontalNeighbours: PieceRole[] =
    orientation === 'vertical' ? ['prateleira', 'tampo', 'base'] : ['lateral', 'divisoria'];
  const verticalNeighbours: PieceRole[] =
    orientation === 'horizontal' ? ['lateral', 'divisoria'] : ['tampo', 'base'];

  return [
    {
      id: `${placementId}:topo`,
      x_mm: x + frontWidth / 2,
      y_mm: y,
      side: 'topo',
      accepts: verticalNeighbours,
    },
    {
      id: `${placementId}:base`,
      x_mm: x + frontWidth / 2,
      y_mm: y + frontHeight,
      side: 'base',
      accepts: verticalNeighbours,
    },
    {
      id: `${placementId}:esquerda`,
      x_mm: x,
      y_mm: y + frontHeight / 2,
      side: 'esquerda',
      accepts: horizontalNeighbours,
    },
    {
      id: `${placementId}:direita`,
      x_mm: x + frontWidth,
      y_mm: y + frontHeight / 2,
      side: 'direita',
      accepts: horizontalNeighbours,
    },
  ];
}

/**
 * Alertas de uso: a peça encaixa, mas o móvel não funciona bem — prateleira que
 * enverga, porta e gaveta largas demais. Olha as posições finais, então vale também para
 * grade, peça avulsa e peça arrastada. Um aviso por peça, não por unidade.
 */
export function feasibilityWarnings(
  placements: AssemblyPlacement[],
  doorMode: FrontLayout['doorMode'] = 'abrir',
): AssemblyWarning[] {
  const worst = new Map<string, { span: number; warning: AssemblyWarning }>();
  const report = (placement: AssemblyPlacement, span: number, message: string) => {
    if (span <= (worst.get(placement.pieceId)?.span ?? 0)) return;
    worst.set(placement.pieceId, { span, warning: { pieceId: placement.pieceId, severity: 'aviso', message } });
  };
  const uprights = placements.filter((item) => item.role === 'divisoria' || item.role === 'lateral');

  for (const item of placements) {
    if (item.role === 'prateleira') {
      const thickness = item.frontHeight_mm;
      const end = item.x_mm + item.frontWidth_mm;
      const middleY = item.y_mm + thickness / 2;
      const supports = uprights
        .filter((up) => up.y_mm <= middleY && up.y_mm + up.frontHeight_mm >= middleY && up.x_mm > item.x_mm && up.x_mm < end)
        .sort((a, b) => a.x_mm - b.x_mm);
      let cursor = item.x_mm;
      let span = 0;
      for (const up of supports) {
        span = Math.max(span, up.x_mm - cursor);
        cursor = up.x_mm + up.frontWidth_mm;
      }
      span = Math.round(Math.max(span, end - cursor));
      const limit = maxShelfSpanMm(thickness);
      if (span > limit) {
        const missing = dividersNeeded(span, thickness);
        report(item, span, `${item.pieceName}: ${span}mm sem apoio pode envergar (limite de ${limit}mm em ${thickness}mm). Adicione ${missing} divisória${missing > 1 ? 's' : ''} ou use chapa mais grossa.`);
      }
    }
    if (item.role === 'gaveta_frente' && item.frontWidth_mm > MAX_DRAWER_WIDTH_MM) {
      const width = Math.round(item.frontWidth_mm);
      report(item, width, `${item.pieceName}: ${width}mm de largura (limite de ${MAX_DRAWER_WIDTH_MM}mm) torce na corrediça e emperra. Divida em dois módulos ou em gavetas lado a lado.`);
    }
    if (item.role === 'porta') {
      const width = Math.round(item.frontWidth_mm);
      const sliding = doorMode === 'correr';
      const limit = sliding ? MAX_SLIDING_DOOR_WIDTH_MM : MAX_HINGED_DOOR_WIDTH_MM;
      // Porta bem mais larga que alta abre para cima (basculante): não pesa na dobradiça lateral.
      const flap = !sliding && width >= item.frontHeight_mm * 2;
      if (width > limit && !flap) {
        report(item, width, `${item.pieceName}: ${width}mm de largura (limite de ${limit}mm) ${sliding ? 'pesa no trilho' : 'força a dobradiça e tende a ceder'}. Divida em mais portas.`);
      }
    }
  }
  return [...worst.values()].map((entry) => entry.warning);
}

// ---------------------------------------------------------------------------
// Motor principal
// ---------------------------------------------------------------------------

/**
 * Monta o móvel: posiciona cada peça conforme seu papel estrutural e as
 * medidas do módulo, e reporta o que não encaixa.
 */
export function computeAssembly(
  pieces: FurniturePiece[],
  module: ModuleDimensions,
  materials: Material[],
  options?: AssemblyOptions,
): AssemblyResult {
  const tolerance = options?.snapToleranceMm ?? DEFAULT_SNAP_TOLERANCE_MM;
  const thickness = resolveStructuralThickness(pieces, materials, options?.thicknessMm);

  const moduleWidth = safeDimension(module.width_mm);
  const moduleHeight = safeDimension(module.height_mm);
  const moduleDepth = safeDimension(module.depth_mm);

  const interiorWidth = Math.max(moduleWidth - thickness * 2, 0);
  const interiorHeight = Math.max(moduleHeight - thickness * 2, 0);

  const warnings: AssemblyWarning[] = [];
  const placements: AssemblyPlacement[] = [];
  const unplacedPieceIds: string[] = [];

  const structural = pieces.filter((piece) => piece.role !== 'outro');
  for (const piece of pieces) {
    // Peças de caixa de gaveta são `outro` de propósito (ficam atrás da frente):
    // não entram na montagem nem contam como "esquecimento de papel".
    if (piece.role === 'outro' && !isDrawerBoxPart(piece.name)) unplacedPieceIds.push(piece.id);
  }

  if (moduleWidth === 0 || moduleHeight === 0) {
    warnings.push({
      pieceId: null,
      severity: 'erro',
      message: 'Defina as medidas do módulo para montar o móvel.',
    });
    return {
      module,
      layout: options?.layout,
      thickness_mm: thickness,
      placements,
      warnings,
      unplacedPieceIds,
      interior: { width_mm: interiorWidth, height_mm: interiorHeight },
    };
  }

  const unitsByRole = new Map<PieceRole, PieceUnit[]>();
  for (const unit of expandUnits(structural)) {
    const list = unitsByRole.get(unit.piece.role);
    if (list) {
      list.push(unit);
    } else {
      unitsByRole.set(unit.piece.role, [unit]);
    }
  }

  function addPlacement(unit: PieceUnit, x: number, y: number, expectedFit: boolean) {
    const orientation = ROLE_ORIENTATION[unit.piece.role];
    const { frontWidth_mm, frontHeight_mm } = frontFootprint(orientation, unit.piece, thickness);
    const placementId = placementKey(unit.piece.id, unit.unitIndex);

    // Uma posição de arraste manual substitui a posição automática do papel,
    // mas nunca as medidas nem a ordem de profundidade da peça.
    const manual = options?.manualPositions?.[placementId];
    const fixed = options?.fixedPositions?.[placementId];
    const finalX = manual ? manual.x_mm : fixed ? fixed.x_mm : x;
    const finalY = manual ? manual.y_mm : fixed ? fixed.y_mm : y;

    if (manual) {
      const escapesLeft = finalX < -tolerance;
      const escapesTop = finalY < -tolerance;
      const escapesRight = finalX + frontWidth_mm > moduleWidth + tolerance;
      const escapesBottom = finalY + frontHeight_mm > moduleHeight + tolerance;
      if (escapesLeft || escapesTop || escapesRight || escapesBottom) {
        warnings.push({
          pieceId: unit.piece.id,
          severity: 'aviso',
          message: `${unit.piece.name}: movida para fora do módulo. Use "voltar ao encaixe" para recolocá-la na posição estrutural.`,
        });
      }
    }

    placements.push({
      pieceId: unit.piece.id,
      pieceName: unit.piece.name,
      role: unit.piece.role,
      orientation,
      unitIndex: unit.unitIndex,
      x_mm: finalX,
      y_mm: finalY,
      frontWidth_mm,
      frontHeight_mm,
      zIndex: Z_INDEX[unit.piece.role],
      snapped: expectedFit || Boolean(fixed),
      isManual: Boolean(manual),
      connectionPoints: buildConnectionPoints(
        placementId,
        orientation,
        finalX,
        finalY,
        frontWidth_mm,
        frontHeight_mm,
      ),
    });
  }

  function withinTolerance(actual: number, expected: number): boolean {
    return Math.abs(safeDimension(actual) - expected) <= tolerance;
  }

  /** A unidade tem posição própria vinda de um gerador: as medidas dela não seguem o vão do módulo. */
  function isFixed(unit: PieceUnit): boolean {
    return Boolean(options?.fixedPositions?.[placementKey(unit.piece.id, unit.unitIndex)]);
  }

  function warnDimension(
    unit: PieceUnit,
    label: string,
    actual: number,
    expected: number,
  ): boolean {
    if (expected <= 0 || isFixed(unit)) return true;
    if (withinTolerance(actual, expected)) return true;
    warnings.push({
      pieceId: unit.piece.id,
      severity: 'aviso',
      message: `${unit.piece.name}: ${label} de ${safeDimension(actual)}mm; o vão pede ${Math.round(expected)}mm.`,
    });
    return false;
  }

  // --- Laterais: a primeira à esquerda, a segunda à direita ---------------
  const laterals = unitsByRole.get('lateral') ?? [];
  laterals.forEach((unit, index) => {
    const fitsHeight = warnDimension(unit, 'altura', unit.piece.height_mm, moduleHeight);
    const fitsDepth = moduleDepth > 0
      ? warnDimension(unit, 'largura (profundidade do móvel)', unit.piece.width_mm, moduleDepth)
      : true;

    if (index === 0) {
      addPlacement(unit, 0, 0, fitsHeight && fitsDepth);
      return;
    }
    if (index === 1) {
      addPlacement(unit, moduleWidth - thickness, 0, fitsHeight && fitsDepth);
      return;
    }

    // Laterais extras viram divisórias internas distribuídas no vão.
    const extraIndex = index - 1;
    const extraCount = laterals.length - 2;
    const centerX = thickness + (interiorWidth * extraIndex) / (extraCount + 1);
    addPlacement(unit, centerX - thickness / 2, thickness, fitsHeight && fitsDepth);
    warnings.push({
      pieceId: unit.piece.id,
      severity: 'aviso',
      message: `${unit.piece.name}: há mais de 2 laterais; a extra foi posicionada como divisória interna.`,
    });
  });

  if (laterals.length === 0) {
    warnings.push({
      pieceId: null,
      severity: 'aviso',
      message: 'Módulo sem laterais: adicione 2 peças com papel "Lateral" para fechar a caixa.',
    });
  }

  // --- Tampo e base: entre as laterais -----------------------------------
  for (const role of ['tampo', 'base'] as const) {
    const units = unitsByRole.get(role) ?? [];
    units.forEach((unit, index) => {
      const fits = warnDimension(unit, 'largura', unit.piece.width_mm, interiorWidth);
      const y = role === 'tampo' ? 0 : moduleHeight - thickness;
      addPlacement(unit, thickness, y, fits);
      if (index > 0 && !isFixed(unit)) {
        warnings.push({
          pieceId: unit.piece.id,
          severity: 'aviso',
          message: `${unit.piece.name}: há mais de um ${role}; as peças extras ficam sobrepostas na montagem.`,
        });
      }
    });
    if (units.length === 0) {
      warnings.push({
        pieceId: null,
        severity: 'aviso',
        message: `Módulo sem ${role}: a caixa fica aberta ${role === 'tampo' ? 'em cima' : 'embaixo'}.`,
      });
    }
  }

  // --- Fundo: preenche o vão interno -------------------------------------
  const backs = unitsByRole.get('fundo') ?? [];
  backs.forEach((unit) => {
    const fitsWidth = warnDimension(unit, 'largura', unit.piece.width_mm, interiorWidth);
    const fitsHeight = warnDimension(unit, 'altura', unit.piece.height_mm, interiorHeight);
    addPlacement(unit, thickness, thickness, fitsWidth && fitsHeight);
  });

  // --- Divisórias verticais: repartem o vão interno em partes iguais ------
  // Bloco de gavetas encostado em cima ou embaixo: a divisória e as prateleiras
  // por vão ficam no espaço que sobra.
  const drawerAlign = options?.layout?.drawerAlign;
  const drawerBank = drawerAlign
    ? (unitsByRole.get('gaveta_frente') ?? []).reduce((sum, unit) => sum + safeDimension(unit.piece.height_mm) + DOOR_GAP_MM, 0)
    : 0;
  const freeHeight = Math.max(interiorHeight - drawerBank, 0);
  const freeTop = drawerAlign === 'topo' ? thickness + drawerBank : thickness;

  const dividers = unitsByRole.get('divisoria') ?? [];
  const bayWidth = bayWidthMm(interiorWidth, thickness, dividers.length);
  dividers.forEach((unit, index) => {
    // Inteira também vale: é como os projetos salvos antes foram gerados.
    const full = withinTolerance(unit.piece.height_mm, interiorHeight);
    const fits = full || warnDimension(unit, 'altura', unit.piece.height_mm, freeHeight);
    addPlacement(unit, thickness + bayWidth * (index + 1) + thickness * index, full ? thickness : freeTop, fits);
  });

  // --- Prateleiras: distribuídas na altura interna ------------------------
  // Com divisória, a prateleira pode ser cortada por vão: aí cada linha tem uma
  // unidade por vão. Prateleira inteira continua ocupando a linha sozinha.
  const shelves = unitsByRole.get('prateleira') ?? [];
  const fitsBay = (unit: PieceUnit) => dividers.length > 0 && withinTolerance(unit.piece.width_mm, bayWidth);
  const bayShelves = shelves.filter(fitsBay);
  const fullShelves = shelves.filter((unit) => !fitsBay(unit));
  const shelfRows = fullShelves.length + Math.ceil(bayShelves.length / (dividers.length + 1));
  const rowsTop = bayShelves.length > 0 ? freeTop : thickness;
  const rowsHeight = bayShelves.length > 0 ? freeHeight : interiorHeight;
  [...fullShelves, ...bayShelves].forEach((unit, index) => {
    const bayIndex = index - fullShelves.length;
    const row = bayIndex < 0 ? index : fullShelves.length + Math.floor(bayIndex / (dividers.length + 1));
    const column = bayIndex < 0 ? 0 : bayIndex % (dividers.length + 1);
    const fits = bayIndex >= 0 || warnDimension(unit, 'largura', unit.piece.width_mm, interiorWidth);
    if (moduleDepth > 0 && safeDimension(unit.piece.height_mm) > moduleDepth) {
      warnings.push({
        pieceId: unit.piece.id,
        severity: 'erro',
        message: `${unit.piece.name}: profundidade de ${unit.piece.height_mm}mm passa da profundidade do módulo (${moduleDepth}mm).`,
      });
    }
    const centerY = rowsTop + (rowsHeight * (row + 1)) / (shelfRows + 1);
    addPlacement(unit, thickness + column * (bayWidth + thickness), centerY - thickness / 2, fits);
  });

  // --- Frentes de gaveta: empilhadas de baixo para cima -------------------
  const drawerFronts = unitsByRole.get('gaveta_frente') ?? [];
  const totalDrawerHeight = drawerFronts.reduce(
    (sum, unit) => sum + safeDimension(unit.piece.height_mm),
    0,
  );
  if (drawerFronts.length > 0 && !drawerFronts.every(isFixed) && totalDrawerHeight > interiorHeight + tolerance) {
    warnings.push({
      pieceId: drawerFronts[0].piece.id,
      severity: 'erro',
      message: `As frentes de gaveta somam ${Math.round(totalDrawerHeight)}mm de altura e não cabem no vão interno de ${Math.round(interiorHeight)}mm.`,
    });
  }
  const layout = options?.layout;
  // Em bloco (encostado embaixo ou em cima) a folga é a de porta; sem bloco, o
  // espaço que sobra é dividido entre as gavetas, como sempre foi.
  const drawerGap = drawerFronts.length > 0
    ? drawerAlign
      ? DOOR_GAP_MM
      : Math.max((interiorHeight - totalDrawerHeight) / (drawerFronts.length + 1), 0)
    : 0;
  let drawerCursorY = drawerAlign === 'topo' ? thickness : moduleHeight - thickness;
  drawerFronts.forEach((unit) => {
    const frontHeight = safeDimension(unit.piece.height_mm);
    const frontWidth = safeDimension(unit.piece.width_mm);
    let y: number;
    if (drawerAlign === 'topo') {
      y = drawerCursorY + drawerGap;
      drawerCursorY = y + frontHeight;
    } else {
      drawerCursorY -= drawerGap + frontHeight;
      y = drawerCursorY;
    }
    const x = thickness + Math.max((interiorWidth - frontWidth) / 2, 0);
    addPlacement(unit, x, y, withinTolerance(frontWidth, interiorWidth - 6));
  });

  // --- Portas: divididas na largura da frente ----------------------------
  const doors = unitsByRole.get('porta') ?? [];
  const doorMode = layout?.doorMode ?? 'abrir';
  const doorAlign = layout?.doorAlign ?? 'centro';
  const totalDoorWidth = doors.reduce((sum, unit) => sum + safeDimension(unit.piece.width_mm), 0);

  /** Posição vertical da porta, conforme o alinhamento do modelo. */
  function doorY(doorHeight: number): number {
    if (doorAlign === 'topo') return DOOR_GAP_MM;
    if (doorAlign === 'base') return Math.max(moduleHeight - doorHeight - DOOR_GAP_MM, 0);
    return Math.max((moduleHeight - doorHeight) / 2, 0);
  }

  function warnDoorHeight(unit: PieceUnit, doorHeight: number) {
    if (doorHeight <= moduleHeight + tolerance) return;
    warnings.push({
      pieceId: unit.piece.id,
      severity: 'erro',
      message: `${unit.piece.name}: altura de ${doorHeight}mm passa da altura do módulo (${moduleHeight}mm).`,
    });
  }

  if (doorMode === 'correr') {
    // Portas de correr se sobrepõem: espalhadas da esquerda à direita, cada uma
    // em seu trilho. Somadas precisam cobrir a frente inteira, senão sobra vão.
    if (doors.length > 0 && !doors.every(isFixed) && totalDoorWidth < moduleWidth - tolerance) {
      warnings.push({
        pieceId: doors[0].piece.id,
        severity: 'aviso',
        message: `As portas de correr somam ${Math.round(totalDoorWidth)}mm e não cobrem a frente do módulo (${moduleWidth}mm).`,
      });
    }
    doors.forEach((unit, index) => {
      const doorWidth = safeDimension(unit.piece.width_mm);
      const doorHeight = safeDimension(unit.piece.height_mm);
      const x =
        doors.length > 1
          ? (index * Math.max(moduleWidth - doorWidth, 0)) / (doors.length - 1)
          : Math.max((moduleWidth - doorWidth) / 2, 0);
      addPlacement(unit, x, doorY(doorHeight), doorHeight <= moduleHeight + tolerance);
      warnDoorHeight(unit, doorHeight);
    });
  } else {
    if (doors.length > 0 && !doors.every(isFixed) && totalDoorWidth > moduleWidth + tolerance) {
      warnings.push({
        pieceId: doors[0].piece.id,
        severity: 'erro',
        message: `As portas somam ${Math.round(totalDoorWidth)}mm de largura e passam da frente do módulo (${moduleWidth}mm).`,
      });
    }
    const doorGap = doors.length > 0
      ? Math.max((moduleWidth - totalDoorWidth) / (doors.length + 1), 0)
      : 0;
    let doorCursorX = 0;
    doors.forEach((unit) => {
      const doorWidth = safeDimension(unit.piece.width_mm);
      const doorHeight = safeDimension(unit.piece.height_mm);
      doorCursorX += doorGap;
      addPlacement(unit, doorCursorX, doorY(doorHeight), doorHeight <= moduleHeight + tolerance);
      doorCursorX += doorWidth;
      warnDoorHeight(unit, doorHeight);
    });
  }

  if (unplacedPieceIds.length > 0 && !options?.quietUnplaced) {
    warnings.push({
      pieceId: null,
      severity: 'aviso',
      message: `${unplacedPieceIds.length} peça(s) sem papel estrutural não aparecem na montagem. Defina o papel para encaixá-las.`,
    });
  }

  warnings.push(...feasibilityWarnings(placements, doorMode));

  placements.sort((a, b) => a.zIndex - b.zIndex || a.unitIndex - b.unitIndex);

  return {
    module,
    layout,
    thickness_mm: thickness,
    placements,
    warnings,
    unplacedPieceIds,
    interior: { width_mm: interiorWidth, height_mm: interiorHeight },
  };
}

/**
 * Medida ideal de profundidade de uma prateleira para um módulo — usada pelo
 * formulário para sugerir valores já encaixados.
 */
export function suggestedShelfDepth(moduleDepthMm: number): number {
  return Math.max(safeDimension(moduleDepthMm) - SHELF_SETBACK_MM, 100);
}

// ---------------------------------------------------------------------------
// Arraste com ímã
// ---------------------------------------------------------------------------

/**
 * Prioridade de um alinhamento. Um alinhamento de prioridade menor sempre
 * vence, mesmo que esteja mais distante: grudar na face interna da lateral é
 * o que o marceneiro espera, e não pode ser roubado por uma coincidência de
 * centro com a borda de uma porta que passe 1mm mais perto.
 */
const SNAP_PRIORITY = {
  /** Bordas e faces internas do módulo — a estrutura da caixa. */
  ESTRUTURA: 0,
  /** Bordas das outras peças já posicionadas. */
  BORDA_DE_PECA: 1,
  /** Centros (do módulo e das peças) — útil, mas nunca prioritário. */
  CENTRO: 2,
} as const;

export interface SnapLine {
  position_mm: number;
  priority: number;
}

/**
 * Linhas de alinhamento disponíveis para o ímã: as linhas estruturais do
 * módulo, as bordas das outras peças já posicionadas e os centros. É contra
 * essas linhas que a peça arrastada "gruda".
 */
export function collectSnapLines(
  assembly: AssemblyResult,
  excludeKey: string,
): { xLines: SnapLine[]; yLines: SnapLine[] } {
  const { module, thickness_mm: thickness } = assembly;
  const moduleWidth = safeDimension(module.width_mm);
  const moduleHeight = safeDimension(module.height_mm);

  const xLines: SnapLine[] = [
    { position_mm: 0, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: thickness, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleWidth - thickness, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleWidth, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleWidth / 2, priority: SNAP_PRIORITY.CENTRO },
  ];
  const yLines: SnapLine[] = [
    { position_mm: 0, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: thickness, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleHeight - thickness, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleHeight, priority: SNAP_PRIORITY.ESTRUTURA },
    { position_mm: moduleHeight / 2, priority: SNAP_PRIORITY.CENTRO },
  ];

  for (const placement of assembly.placements) {
    if (placementKey(placement.pieceId, placement.unitIndex) === excludeKey) continue;
    xLines.push(
      { position_mm: placement.x_mm, priority: SNAP_PRIORITY.BORDA_DE_PECA },
      { position_mm: placement.x_mm + placement.frontWidth_mm, priority: SNAP_PRIORITY.BORDA_DE_PECA },
      { position_mm: placement.x_mm + placement.frontWidth_mm / 2, priority: SNAP_PRIORITY.CENTRO },
    );
    yLines.push(
      { position_mm: placement.y_mm, priority: SNAP_PRIORITY.BORDA_DE_PECA },
      { position_mm: placement.y_mm + placement.frontHeight_mm, priority: SNAP_PRIORITY.BORDA_DE_PECA },
      { position_mm: placement.y_mm + placement.frontHeight_mm / 2, priority: SNAP_PRIORITY.CENTRO },
    );
  }

  return { xLines, yLines };
}

/**
 * Encontra o melhor ajuste que alinha uma das arestas da peça (início, centro
 * ou fim) a alguma linha disponível: primeiro pela prioridade do alinhamento,
 * depois pela menor distância.
 */
function bestSnapDelta(
  position: number,
  size: number,
  lines: SnapLine[],
  toleranceMm: number,
): { delta: number; line: number } | null {
  const edges = [
    { offset: 0, priority: SNAP_PRIORITY.ESTRUTURA },
    { offset: size, priority: SNAP_PRIORITY.ESTRUTURA },
    { offset: size / 2, priority: SNAP_PRIORITY.CENTRO },
  ];

  let best: { delta: number; line: number; priority: number } | null = null;

  for (const edge of edges) {
    for (const line of lines) {
      if (!Number.isFinite(line.position_mm)) continue;
      const delta = line.position_mm - (position + edge.offset);
      if (Math.abs(delta) > toleranceMm) continue;

      const priority = Math.max(edge.priority, line.priority);
      const isBetter =
        !best ||
        priority < best.priority ||
        (priority === best.priority && Math.abs(delta) < Math.abs(best.delta));

      if (isBetter) best = { delta, line: line.position_mm, priority };
    }
  }

  return best ? { delta: best.delta, line: best.line } : null;
}

/**
 * Aplica o ímã a uma peça sendo arrastada: ajusta X e Y de forma independente
 * (como nas ferramentas de design) e devolve as linhas-guia que devem ser
 * desenhadas para o usuário entender a que ela se alinhou.
 */
export function snapDragPosition(
  dragged: { x_mm: number; y_mm: number; frontWidth_mm: number; frontHeight_mm: number },
  assembly: AssemblyResult,
  excludeKey: string,
  toleranceMm: number,
): DragSnapResult {
  const { xLines, yLines } = collectSnapLines(assembly, excludeKey);
  const tolerance = Number.isFinite(toleranceMm) && toleranceMm > 0 ? toleranceMm : 0;

  const guides: SnapGuide[] = [];

  const snapX = bestSnapDelta(dragged.x_mm, dragged.frontWidth_mm, xLines, tolerance);
  const snapY = bestSnapDelta(dragged.y_mm, dragged.frontHeight_mm, yLines, tolerance);

  if (snapX) guides.push({ axis: 'x', position_mm: snapX.line });
  if (snapY) guides.push({ axis: 'y', position_mm: snapY.line });

  return {
    x_mm: dragged.x_mm + (snapX?.delta ?? 0),
    y_mm: dragged.y_mm + (snapY?.delta ?? 0),
    guides,
    snapped: guides.length > 0,
  };
}

/**
 * Impede que a peça seja arrastada para longe demais e "desapareça" do
 * enquadramento: limita a posição a uma margem de meio módulo ao redor dele.
 */
export function clampToModuleArea(
  x_mm: number,
  y_mm: number,
  frontWidth_mm: number,
  frontHeight_mm: number,
  module: ModuleDimensions,
): { x_mm: number; y_mm: number } {
  const moduleWidth = safeDimension(module.width_mm);
  const moduleHeight = safeDimension(module.height_mm);
  const marginX = moduleWidth * 0.5;
  const marginY = moduleHeight * 0.5;

  const minX = -marginX;
  const maxX = Math.max(moduleWidth + marginX - frontWidth_mm, minX);
  const minY = -marginY;
  const maxY = Math.max(moduleHeight + marginY - frontHeight_mm, minY);

  return {
    x_mm: Math.min(Math.max(x_mm, minX), maxX),
    y_mm: Math.min(Math.max(y_mm, minY), maxY),
  };
}
