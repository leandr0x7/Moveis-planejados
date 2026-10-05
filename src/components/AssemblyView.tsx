/**
 * Vista do móvel MONTADO (frontal 2D), com arraste e ímã.
 *
 * Desenha as peças já encaixadas nas posições calculadas por
 * `lib/assembly.ts`, respeitando a ordem de profundidade (fundo atrás,
 * portas na frente). Oferece três modos de leitura:
 *   - externa:   o móvel fechado, como o cliente vê.
 *   - interna:   esconde portas e frentes de gaveta, revelando o interior.
 *   - explodida: afasta as peças para conferir cada encaixe separadamente.
 *
 * Nos modos externa e interna as peças podem ser arrastadas: durante o
 * arraste o ímã alinha a peça às linhas estruturais do módulo e às bordas das
 * outras peças, com linhas-guia mostrando o alinhamento encontrado. No modo
 * explodida o arraste fica desativado, porque ali as peças estão deslocadas
 * de propósito e mover teria significado ambíguo.
 */
import { useMemo, useState } from 'react';
import { Group, Layer, Line, Rect, Stage, Text } from 'react-konva';
import type Konva from 'konva';
import {
  DRAG_SNAP_TOLERANCE_PX,
  FRONT_COVER_ROLES,
  clampToModuleArea,
  placementKey,
  snapDragPosition,
} from '../lib/assembly';
import { ROLE_LABELS } from '../lib/furnitureTypes';
import { colorForPiece } from '../lib/materialColors';
import { useContainerSize } from '../hooks/useContainerSize';
import type {
  AssemblyPlacement,
  AssemblyResult,
  FurniturePiece,
  Material,
  SnapGuide,
} from '../types';

export type AssemblyViewMode = 'externa' | 'interna' | 'explodida';

interface AssemblyViewProps {
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  materials: Material[];
  selectedPieceId: string | null;
  onSelectPiece: (id: string | null) => void;
  /** Chamado ao soltar a peça, com a posição final já ajustada pelo ímã. */
  onMovePlacement: (pieceId: string, unitIndex: number, x_mm: number, y_mm: number) => void;
  /** Devolve uma unidade específica à posição do papel estrutural. */
  onResetPlacement: (pieceId: string, unitIndex: number) => void;
  /** Devolve todas as peças às posições automáticas. */
  onResetAllPlacements: () => void;
}

const CANVAS_PADDING_PX = 56;

const VIEW_MODES: { id: AssemblyViewMode; label: string; hint: string }[] = [
  { id: 'externa', label: 'Por fora', hint: 'Móvel fechado' },
  { id: 'interna', label: 'Por dentro', hint: 'Sem portas' },
  { id: 'explodida', label: 'Explodida', hint: 'Peças afastadas (arraste desativado)' },
];

interface ExplodedPlacement extends AssemblyPlacement {
  drawX_mm: number;
  drawY_mm: number;
  fill: string;
}

/**
 * Deslocamento de cada peça no modo explodida. Cada papel se afasta na
 * direção em que ele realmente é montado: laterais para os lados, tampo para
 * cima, base para baixo, fundo para trás (diagonal) e frentes para a direita.
 */
function explodeOffset(
  placement: AssemblyPlacement,
  moduleWidthMm: number,
  amountMm: number,
): { dx: number; dy: number } {
  const pieceCenterX = placement.x_mm + placement.frontWidth_mm / 2;
  const towardsLeft = pieceCenterX < moduleWidthMm / 2;

  switch (placement.role) {
    case 'lateral':
      return { dx: towardsLeft ? -amountMm : amountMm, dy: 0 };
    case 'divisoria':
      return { dx: 0, dy: amountMm * 0.5 };
    case 'tampo':
      return { dx: 0, dy: -amountMm };
    case 'base':
      return { dx: 0, dy: amountMm };
    case 'prateleira':
      return { dx: amountMm * 1.5, dy: 0 };
    case 'fundo':
      return { dx: -amountMm * 1.5, dy: -amountMm * 0.5 };
    case 'porta':
      return { dx: towardsLeft ? -amountMm * 2 : amountMm * 2, dy: 0 };
    case 'gaveta_frente':
      return { dx: amountMm * 2, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}

function colorForPlacement(
  placement: AssemblyPlacement,
  materialTypeByPieceId: Map<string, string>,
): string {
  return colorForPiece(materialTypeByPieceId.get(placement.pieceId), placement.role);
}

export function AssemblyView({
  assembly,
  pieces,
  materials,
  selectedPieceId,
  onSelectPiece,
  onMovePlacement,
  onResetPlacement,
  onResetAllPlacements,
}: AssemblyViewProps) {
  const { ref, size } = useContainerSize<HTMLDivElement>();
  const [mode, setMode] = useState<AssemblyViewMode>('externa');
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  const dragEnabled = mode !== 'explodida';

  const materialTypeByPieceId = useMemo(() => {
    const materialLookup = new Map(materials.map((material) => [material.id, material.type]));
    return new Map(
      pieces.map((piece) => [piece.id, materialLookup.get(piece.material_id) ?? 'mdf']),
    );
  }, [pieces, materials]);

  const { visible, bounds } = useMemo(() => {
    const moduleWidth = assembly.module.width_mm;
    const moduleHeight = assembly.module.height_mm;
    const explodeAmount = mode === 'explodida'
      ? Math.max(moduleWidth, moduleHeight) * 0.12
      : 0;

    const filtered = assembly.placements.filter(
      (placement) => mode !== 'interna' || !FRONT_COVER_ROLES.includes(placement.role),
    );

    const items: ExplodedPlacement[] = filtered.map((placement) => {
      const { dx, dy } = explodeAmount > 0
        ? explodeOffset(placement, moduleWidth, explodeAmount)
        : { dx: 0, dy: 0 };
      return {
        ...placement,
        drawX_mm: placement.x_mm + dx,
        drawY_mm: placement.y_mm + dy,
        fill: colorForPlacement(placement, materialTypeByPieceId),
      };
    });

    let minX = 0;
    let minY = 0;
    let maxX = moduleWidth;
    let maxY = moduleHeight;
    for (const item of items) {
      minX = Math.min(minX, item.drawX_mm);
      minY = Math.min(minY, item.drawY_mm);
      maxX = Math.max(maxX, item.drawX_mm + item.frontWidth_mm);
      maxY = Math.max(maxY, item.drawY_mm + item.frontHeight_mm);
    }

    return { visible: items, bounds: { minX, minY, maxX, maxY } };
  }, [assembly, mode, materialTypeByPieceId]);

  const contentWidthMm = Math.max(bounds.maxX - bounds.minX, 1);
  const contentHeightMm = Math.max(bounds.maxY - bounds.minY, 1);

  const scale = Math.min(
    (size.width - CANVAS_PADDING_PX * 2) / contentWidthMm,
    (size.height - CANVAS_PADDING_PX * 2) / contentHeightMm,
  );
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 0.1;

  const offsetX = (size.width - contentWidthMm * safeScale) / 2 - bounds.minX * safeScale;
  const offsetY = (size.height - contentHeightMm * safeScale) / 2 - bounds.minY * safeScale;

  const toPx = (mm: number) => mm * safeScale;
  const toMm = (px: number) => px / safeScale;
  const moduleWidthPx = toPx(assembly.module.width_mm);
  const moduleHeightPx = toPx(assembly.module.height_mm);
  const snapToleranceMm = toMm(DRAG_SNAP_TOLERANCE_PX);

  const errorCount = assembly.warnings.filter((warning) => warning.severity === 'erro').length;
  const noticeCount = assembly.warnings.length - errorCount;

  const manualPlacements = assembly.placements.filter((placement) => placement.isManual);
  const selectedManual = manualPlacements.find(
    (placement) => placement.pieceId === selectedPieceId,
  );

  function handleDragMove(placement: AssemblyPlacement, node: Konva.Node) {
    const key = placementKey(placement.pieceId, placement.unitIndex);
    const clamped = clampToModuleArea(
      toMm(node.x()),
      toMm(node.y()),
      placement.frontWidth_mm,
      placement.frontHeight_mm,
      assembly.module,
    );
    const result = snapDragPosition(
      {
        x_mm: clamped.x_mm,
        y_mm: clamped.y_mm,
        frontWidth_mm: placement.frontWidth_mm,
        frontHeight_mm: placement.frontHeight_mm,
      },
      assembly,
      key,
      snapToleranceMm,
    );

    node.position({ x: toPx(result.x_mm), y: toPx(result.y_mm) });
    setGuides(result.guides);
  }

  function handleDragEnd(placement: AssemblyPlacement, node: Konva.Node) {
    setGuides([]);
    setDraggingKey(null);
    onMovePlacement(placement.pieceId, placement.unitIndex, toMm(node.x()), toMm(node.y()));
  }

  return (
    <div
      ref={ref}
      className="relative h-full w-full overflow-hidden rounded-xl border border-[var(--line)] bg-[#e7e1d4]"
      onClick={() => onSelectPiece(null)}
    >
      <div className="pointer-events-auto absolute left-4 top-4 z-10 flex gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        {VIEW_MODES.map((viewMode) => (
          <button
            key={viewMode.id}
            type="button"
            title={viewMode.hint}
            onClick={(event) => {
              event.stopPropagation();
              setMode(viewMode.id);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              mode === viewMode.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {viewMode.label}
          </button>
        ))}
      </div>

      <div className="pointer-events-none absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
        {assembly.warnings.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-sm">
            {errorCount > 0 ? (
              <span className="font-medium text-red-600">{errorCount} erro(s) de encaixe</span>
            ) : null}
            {errorCount > 0 && noticeCount > 0 ? <span className="text-slate-300"> · </span> : null}
            {noticeCount > 0 ? <span className="text-amber-600">{noticeCount} aviso(s)</span> : null}
          </div>
        ) : null}
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 shadow-sm">
          {dragEnabled
            ? 'Arraste as peças para reposicionar — o ímã alinha ao encaixe'
            : 'Arraste desativado na vista explodida'}
        </div>
      </div>

      {manualPlacements.length > 0 ? (
        <div className="pointer-events-auto absolute bottom-4 left-4 z-10 flex items-center gap-3 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs shadow-sm">
          <span className="text-slate-600">
            {manualPlacements.length} peça(s) movida(s) manualmente
          </span>
          {selectedManual ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onResetPlacement(selectedManual.pieceId, selectedManual.unitIndex);
              }}
              className="rounded-md bg-blue-600 px-2.5 py-1 font-medium text-white transition hover:bg-blue-700"
            >
              Voltar “{selectedManual.pieceName}” ao encaixe
            </button>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onResetAllPlacements();
            }}
            className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Restaurar todas
          </button>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-400">
          Nenhuma peça com papel estrutural definido. Escolha um tipo de móvel
          ou defina o papel das peças (lateral, base, tampo…) para ver o móvel
          montado.
        </div>
      ) : (
        <Stage width={size.width} height={size.height}>
          <Layer>
            <Group x={offsetX} y={offsetY}>
              <Rect
                width={moduleWidthPx}
                height={moduleHeightPx}
                stroke="#94a3b8"
                strokeWidth={1}
                dash={[6, 4]}
              />
              <Text
                text={`${Math.round(assembly.module.width_mm)}mm`}
                width={moduleWidthPx}
                align="center"
                y={-22}
                fontSize={12}
                fill="#64748b"
              />
              <Text
                text={`${Math.round(assembly.module.height_mm)}mm`}
                x={-46}
                y={moduleHeightPx / 2 - 7}
                width={40}
                align="right"
                fontSize={12}
                fill="#64748b"
              />
              <Line points={[-14, 0, -14, moduleHeightPx]} stroke="#cbd5e1" strokeWidth={1} />

              {visible.map((placement) => {
                const key = placementKey(placement.pieceId, placement.unitIndex);
                const isSelected = placement.pieceId === selectedPieceId;
                const isDragging = draggingKey === key;
                const widthPx = Math.max(toPx(placement.frontWidth_mm), 2);
                const heightPx = Math.max(toPx(placement.frontHeight_mm), 2);
                const showLabel = widthPx > 54 && heightPx > 20;

                const strokeColor = isSelected
                  ? '#2563eb'
                  : placement.isManual
                    ? '#0ea5e9'
                    : placement.snapped
                      ? '#78716c'
                      : '#f59e0b';

                return (
                  <Group
                    key={key}
                    x={toPx(placement.drawX_mm)}
                    y={toPx(placement.drawY_mm)}
                    draggable={dragEnabled}
                    onDragStart={(event) => {
                      event.cancelBubble = true;
                      setDraggingKey(key);
                      onSelectPiece(placement.pieceId);
                    }}
                    onDragMove={(event) => handleDragMove(placement, event.target)}
                    onDragEnd={(event) => handleDragEnd(placement, event.target)}
                    onClick={(event) => {
                      event.cancelBubble = true;
                      onSelectPiece(placement.pieceId);
                    }}
                    onTap={(event) => {
                      event.cancelBubble = true;
                      onSelectPiece(placement.pieceId);
                    }}
                    onMouseEnter={(event) => {
                      const stage = event.target.getStage();
                      if (stage && dragEnabled) stage.container().style.cursor = 'grab';
                    }}
                    onMouseLeave={(event) => {
                      const stage = event.target.getStage();
                      if (stage) stage.container().style.cursor = 'default';
                    }}
                  >
                    <Rect
                      width={widthPx}
                      height={heightPx}
                      fill={placement.fill}
                      opacity={
                        isDragging ? 0.8 : placement.role === 'porta' && mode === 'externa' ? 0.94 : 1
                      }
                      stroke={strokeColor}
                      strokeWidth={isSelected || isDragging ? 2.5 : placement.snapped ? 1 : 2}
                      dash={placement.snapped ? undefined : [5, 3]}
                      shadowColor="black"
                      shadowBlur={isSelected || isDragging ? 10 : 3}
                      shadowOpacity={isSelected || isDragging ? 0.3 : 0.12}
                    />
                    {showLabel ? (
                      <Text
                        text={ROLE_LABELS[placement.role]}
                        width={widthPx}
                        height={heightPx}
                        align="center"
                        verticalAlign="middle"
                        fontSize={11}
                        fill="#44403c"
                      />
                    ) : null}
                    {placement.isManual ? (
                      <Rect x={3} y={3} width={6} height={6} cornerRadius={3} fill="#0ea5e9" />
                    ) : null}
                  </Group>
                );
              })}

              {guides.map((guide) => (
                <Line
                  key={`${guide.axis}-${guide.position_mm}`}
                  points={
                    guide.axis === 'x'
                      ? [
                          toPx(guide.position_mm),
                          toPx(bounds.minY) - 20,
                          toPx(guide.position_mm),
                          toPx(bounds.maxY) + 20,
                        ]
                      : [
                          toPx(bounds.minX) - 20,
                          toPx(guide.position_mm),
                          toPx(bounds.maxX) + 20,
                          toPx(guide.position_mm),
                        ]
                  }
                  stroke="#2563eb"
                  strokeWidth={1}
                  dash={[4, 4]}
                  listening={false}
                />
              ))}
            </Group>
          </Layer>
        </Stage>
      )}
    </div>
  );
}
