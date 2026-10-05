/**
 * Motor de montagem 3D — dá volume ao móvel já montado em 2D.
 *
 * Não recalcula nada: consome o `AssemblyResult` de `assembly.ts`, que já é
 * verificado peça por peça, e apenas completa o eixo que a vista frontal não
 * tem — a profundidade. X, Y, largura e altura vêm intactos do motor 2D, então
 * as duas vistas nunca podem divergir.
 *
 * Sistema de coordenadas (mm): origem no canto SUPERIOR ESQUERDO da FRENTE do
 * módulo, X para a direita, Y para baixo, Z para o fundo. É o mesmo do motor
 * 2D, só com Z acrescentado.
 *
 * A conversão para a cena do Three.js (metros, Y para cima) fica em
 * `toScenePoint`, e é lá que o móvel passa a ficar apoiado no piso, centrado
 * na largura e com as costas no plano da parede.
 */
import type {
  AssemblyPlacement,
  AssemblyResult,
  FrontLayout,
  FurniturePiece,
  ModuleDimensions,
  PieceRole,
} from '../types';

export interface Vec3Mm {
  x_mm: number;
  y_mm: number;
  z_mm: number;
}

export interface Placement3D {
  /** Mesma chave de unidade do motor 2D (`placementKey`). */
  key: string;
  pieceId: string;
  pieceName: string;
  role: PieceRole;
  unitIndex: number;
  /** Dimensões da caixa em mm. */
  size: Vec3Mm;
  /** Canto de menor coordenada da caixa, em mm. */
  min: Vec3Mm;
  /** Centro da caixa em mm — é o que o Three.js usa para posicionar a malha. */
  center: Vec3Mm;
  snapped: boolean;
  isManual: boolean;
}

export interface Assembly3DResult {
  module: ModuleDimensions;
  /** Organização da frente (portas de correr etc.), herdada da montagem 2D. */
  layout?: FrontLayout;
  thickness_mm: number;
  placements: Placement3D[];
  bounds: { min: Vec3Mm; max: Vec3Mm };
}

/** Fator de conversão de milímetros para metros, a unidade da cena 3D. */
export const MM_TO_M = 0.001;

/** Folga entre dois trilhos de portas de correr, em mm. */
const SLIDING_TRACK_GAP_MM = 3;

/**
 * Papéis que sobrepõem a frente do módulo, como porta de sobrepor: ficam
 * ANTES da face frontal, em Z negativo.
 */
const FRONT_OVERLAY_ROLES: PieceRole[] = ['porta', 'gaveta_frente'];

/**
 * Papéis que correm a profundidade inteira da caixa, da frente ao fundo.
 */
const FULL_DEPTH_ROLES: PieceRole[] = ['lateral', 'tampo', 'base'];

function safeDimension(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Quanto a peça avança em profundidade. O significado das medidas muda com a
 * orientação — a mesma regra que `frontFootprint` usa para saber o que
 * aparece de frente, aqui usada para saber o que sobra para o fundo:
 *   - painel em pé (lateral, divisória): a "largura" cadastrada é a profundidade;
 *   - painel deitado (tampo, base, prateleira): a "altura" cadastrada é a profundidade;
 *   - painel de frente (fundo, porta, gaveta): a profundidade é a espessura.
 */
export function depthExtentMm(
  placement: AssemblyPlacement,
  piece: FurniturePiece | undefined,
  thicknessMm: number,
  moduleDepthMm: number,
): number {
  const fallback = safeDimension(moduleDepthMm) || thicknessMm;
  if (!piece) return placement.orientation === 'frontal' ? thicknessMm : fallback;

  if (placement.orientation === 'vertical') {
    return safeDimension(piece.width_mm) || fallback;
  }
  if (placement.orientation === 'horizontal') {
    return safeDimension(piece.height_mm) || fallback;
  }
  return safeDimension(piece.depth_mm) || thicknessMm;
}

/**
 * Onde a peça começa em profundidade. Reproduz a construção real:
 * laterais/tampo/base correm a caixa inteira, fundo e prateleiras alinham
 * com as costas (o que gera naturalmente o recuo frontal da prateleira), e
 * portas e frentes de gaveta sobrepõem a frente.
 */
export function depthStartMm(
  role: PieceRole,
  depthExtent: number,
  moduleDepthMm: number,
  /** Trilho da porta de correr (0 = o mais próximo do móvel). */
  slidingTrack?: number,
): number {
  if (role === 'porta' && slidingTrack !== undefined) {
    // Cada trilho fica uma espessura (mais a folga) à frente do anterior.
    return -depthExtent - slidingTrack * (depthExtent + SLIDING_TRACK_GAP_MM);
  }
  if (FRONT_OVERLAY_ROLES.includes(role)) return -depthExtent;
  if (FULL_DEPTH_ROLES.includes(role)) return 0;
  return safeDimension(moduleDepthMm) - depthExtent;
}

/**
 * Dá volume a cada peça posicionada. Peças sem papel estrutural não chegam
 * aqui: o motor 2D já as separa em `unplacedPieceIds`.
 */
export function computeAssembly3D(
  assembly: AssemblyResult,
  pieces: FurniturePiece[],
): Assembly3DResult {
  const pieceById = new Map(pieces.map((piece) => [piece.id, piece]));
  const thickness = assembly.thickness_mm;
  const moduleDepth = safeDimension(assembly.module.depth_mm);

  const placements: Placement3D[] = assembly.placements.map((placement) => {
    const piece = pieceById.get(placement.pieceId);
    const depthExtent = depthExtentMm(placement, piece, thickness, moduleDepth);
    const sliding = assembly.layout?.doorMode === 'correr' && placement.role === 'porta';
    const startZ = depthStartMm(
      placement.role,
      depthExtent,
      moduleDepth,
      sliding ? placement.unitIndex % 2 : undefined,
    );

    const size: Vec3Mm = {
      x_mm: Math.max(placement.frontWidth_mm, 0),
      y_mm: Math.max(placement.frontHeight_mm, 0),
      z_mm: Math.max(depthExtent, 0),
    };
    const min: Vec3Mm = {
      x_mm: placement.x_mm,
      y_mm: placement.y_mm,
      z_mm: startZ,
    };

    return {
      key: `${placement.pieceId}#${placement.unitIndex}`,
      pieceId: placement.pieceId,
      pieceName: placement.pieceName,
      role: placement.role,
      unitIndex: placement.unitIndex,
      size,
      min,
      center: {
        x_mm: min.x_mm + size.x_mm / 2,
        y_mm: min.y_mm + size.y_mm / 2,
        z_mm: min.z_mm + size.z_mm / 2,
      },
      snapped: placement.snapped,
      isManual: placement.isManual,
    };
  });

  return {
    module: assembly.module,
    layout: assembly.layout,
    thickness_mm: thickness,
    placements,
    bounds: boundsOf(placements, assembly.module),
  };
}

/**
 * Caixa envolvente de tudo que será desenhado, incluindo o módulo — usada
 * para enquadrar a câmera sem cortar peças que passem das medidas.
 */
export function boundsOf(
  placements: Placement3D[],
  module: ModuleDimensions,
): { min: Vec3Mm; max: Vec3Mm } {
  const min: Vec3Mm = { x_mm: 0, y_mm: 0, z_mm: 0 };
  const max: Vec3Mm = {
    x_mm: safeDimension(module.width_mm),
    y_mm: safeDimension(module.height_mm),
    z_mm: safeDimension(module.depth_mm),
  };

  for (const placement of placements) {
    min.x_mm = Math.min(min.x_mm, placement.min.x_mm);
    min.y_mm = Math.min(min.y_mm, placement.min.y_mm);
    min.z_mm = Math.min(min.z_mm, placement.min.z_mm);
    max.x_mm = Math.max(max.x_mm, placement.min.x_mm + placement.size.x_mm);
    max.y_mm = Math.max(max.y_mm, placement.min.y_mm + placement.size.y_mm);
    max.z_mm = Math.max(max.z_mm, placement.min.z_mm + placement.size.z_mm);
  }

  return { min, max };
}

/**
 * Converte um ponto do móvel (mm) para a cena 3D (metros).
 *
 * Além da unidade, muda a referência: na cena o móvel fica centrado na
 * largura, APOIADO no piso (y = 0) e com as costas no plano z = 0, que é onde
 * a parede está. Assim, encostar o móvel na parede é a posição natural, e não
 * uma coincidência de números.
 */
export function toScenePoint(point: Vec3Mm, module: ModuleDimensions): [number, number, number] {
  return [
    (point.x_mm - safeDimension(module.width_mm) / 2) * MM_TO_M,
    (safeDimension(module.height_mm) - point.y_mm) * MM_TO_M,
    (safeDimension(module.depth_mm) - point.z_mm) * MM_TO_M,
  ];
}

/** Converte um tamanho em mm para metros, sem mexer em referência. */
export function toSceneSize(size: Vec3Mm): [number, number, number] {
  return [
    Math.max(size.x_mm * MM_TO_M, 0.0005),
    Math.max(size.y_mm * MM_TO_M, 0.0005),
    Math.max(size.z_mm * MM_TO_M, 0.0005),
  ];
}

/**
 * Deslocamento da vista explodida, em mm. Cada papel se afasta na direção em
 * que é realmente montado: laterais para os lados, tampo para cima, base para
 * baixo, fundo para trás, prateleiras e frentes para a frente.
 */
export function explodeOffsetMm(
  placement: Placement3D,
  module: ModuleDimensions,
  amountMm: number,
): Vec3Mm {
  if (amountMm <= 0) return { x_mm: 0, y_mm: 0, z_mm: 0 };

  const towardsLeft = placement.center.x_mm < safeDimension(module.width_mm) / 2;

  switch (placement.role) {
    case 'lateral':
      return { x_mm: towardsLeft ? -amountMm : amountMm, y_mm: 0, z_mm: 0 };
    case 'tampo':
      return { x_mm: 0, y_mm: -amountMm, z_mm: 0 };
    case 'base':
      return { x_mm: 0, y_mm: amountMm, z_mm: 0 };
    case 'fundo':
      return { x_mm: 0, y_mm: 0, z_mm: amountMm };
    case 'prateleira':
      return { x_mm: 0, y_mm: 0, z_mm: -amountMm * 1.2 };
    case 'divisoria':
      return { x_mm: 0, y_mm: 0, z_mm: -amountMm * 0.6 };
    case 'porta':
    case 'gaveta_frente':
      return {
        x_mm: towardsLeft ? -amountMm * 0.5 : amountMm * 0.5,
        y_mm: 0,
        z_mm: -amountMm * 2.2,
      };
    default:
      return { x_mm: 0, y_mm: 0, z_mm: 0 };
  }
}

/** Centro da peça já com a explosão aplicada. */
export function explodedCenter(
  placement: Placement3D,
  module: ModuleDimensions,
  amountMm: number,
): Vec3Mm {
  const offset = explodeOffsetMm(placement, module, amountMm);
  return {
    x_mm: placement.center.x_mm + offset.x_mm,
    y_mm: placement.center.y_mm + offset.y_mm,
    z_mm: placement.center.z_mm + offset.z_mm,
  };
}
