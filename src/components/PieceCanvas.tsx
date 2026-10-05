/**
 * Área de visualização 2D interativa.
 *
 * Desenha cada peça do projeto como um retângulo proporcional (vista
 * frontal: largura x altura), todas na MESMA escala, para que o desenho
 * reflita fielmente as proporções reais entre as peças. Usa Konva/react-konva
 * (canvas de alta performance) em vez de manipular DOM diretamente.
 *
 * O layout é recalculado a cada render a partir do estado das peças, então
 * qualquer alteração de medida (ex: largura de 500 para 800mm) atualiza o
 * desenho instantaneamente, sem passos manuais.
 */
import { useMemo } from 'react';
import { Layer, Rect, Stage, Text, Group } from 'react-konva';
import { useContainerSize } from '../hooks/useContainerSize';
import type { FurniturePiece, Material } from '../types';

interface PieceCanvasProps {
  pieces: FurniturePiece[];
  materials: Material[];
  selectedPieceId: string | null;
  onSelectPiece: (id: string | null) => void;
}

interface LaidOutPiece {
  piece: FurniturePiece;
  x: number;
  y: number;
  widthPx: number;
  heightPx: number;
  color: string;
}

const CANVAS_PADDING = 24;
const CELL_GAP = 20;
const LABEL_HEIGHT = 34;
const MIN_SCALE = 0.02;
const MAX_SCALE = 0.35;

const MATERIAL_COLORS: Record<string, string> = {
  mdf: '#c9b79c',
  mdp: '#b58a5c',
  't-mdf': '#e8e2d6',
};

function colorForMaterial(material: Material | undefined): string {
  if (!material) return '#d1d5db';
  return MATERIAL_COLORS[material.type] ?? '#d1d5db';
}

/**
 * Calcula um layout em grade "flow" (quebra de linha automática) para as
 * peças, todas desenhadas na mesma escala para preservar proporção real.
 */
function computeLayout(
  pieces: FurniturePiece[],
  materials: Material[],
  containerWidth: number,
  containerHeight: number,
): { items: LaidOutPiece[]; contentHeight: number; scale: number } {
  if (pieces.length === 0) {
    return { items: [], contentHeight: containerHeight, scale: 1 };
  }

  const materialLookup = new Map(materials.map((m) => [m.id, m]));

  const maxWidthMm = Math.max(...pieces.map((p) => p.width_mm), 1);
  const maxHeightMm = Math.max(...pieces.map((p) => p.height_mm), 1);

  const availableWidth = containerWidth - CANVAS_PADDING * 2;
  const availableHeight = containerHeight - CANVAS_PADDING * 2;

  const scaleByWidth = availableWidth / (maxWidthMm + CELL_GAP);
  const scaleByHeight = (availableHeight * 0.7) / (maxHeightMm + LABEL_HEIGHT);
  const rawScale = Math.min(scaleByWidth, scaleByHeight);
  const scale = Math.min(Math.max(rawScale, MIN_SCALE), MAX_SCALE);

  let cursorX = CANVAS_PADDING;
  let cursorY = CANVAS_PADDING;
  let rowMaxHeight = 0;
  const items: LaidOutPiece[] = [];

  for (const piece of pieces) {
    const widthPx = Math.max(piece.width_mm * scale, 18);
    const heightPx = Math.max(piece.height_mm * scale, 18);
    const cellWidth = widthPx + CELL_GAP;
    const cellHeight = heightPx + LABEL_HEIGHT + CELL_GAP;

    if (cursorX + widthPx > containerWidth - CANVAS_PADDING && cursorX > CANVAS_PADDING) {
      cursorX = CANVAS_PADDING;
      cursorY += rowMaxHeight;
      rowMaxHeight = 0;
    }

    items.push({
      piece,
      x: cursorX,
      y: cursorY,
      widthPx,
      heightPx,
      color: colorForMaterial(materialLookup.get(piece.material_id)),
    });

    cursorX += cellWidth;
    rowMaxHeight = Math.max(rowMaxHeight, cellHeight);
  }

  const contentHeight = cursorY + rowMaxHeight + CANVAS_PADDING;

  return { items, contentHeight, scale };
}

export function PieceCanvas({ pieces, materials, selectedPieceId, onSelectPiece }: PieceCanvasProps) {
  const { ref, size } = useContainerSize<HTMLDivElement>();

  const { items, contentHeight } = useMemo(
    () => computeLayout(pieces, materials, size.width, size.height),
    [pieces, materials, size.width, size.height],
  );

  const stageHeight = Math.max(contentHeight, size.height);

  return (
    <div
      ref={ref}
      className="relative h-full w-full overflow-auto rounded-xl border border-slate-200 bg-[radial-gradient(circle,_#e2e8f0_1px,_transparent_1px)] [background-size:16px_16px]"
      onClick={() => onSelectPiece(null)}
    >
      {pieces.length === 0 ? (
        <div className="flex h-full min-h-[360px] items-center justify-center p-8 text-center text-sm text-slate-400">
          Adicione peças no formulário ao lado para visualizar o desenho
          proporcional do móvel aqui.
        </div>
      ) : (
        <Stage width={size.width} height={stageHeight}>
          <Layer>
            {items.map(({ piece, x, y, widthPx, heightPx, color }) => {
              const isSelected = piece.id === selectedPieceId;
              return (
                <Group
                  key={piece.id}
                  x={x}
                  y={y}
                  onClick={(event) => {
                    event.cancelBubble = true;
                    onSelectPiece(piece.id);
                  }}
                  onTap={(event) => {
                    event.cancelBubble = true;
                    onSelectPiece(piece.id);
                  }}
                >
                  <Rect
                    width={widthPx}
                    height={heightPx}
                    fill={color}
                    stroke={isSelected ? '#2563eb' : '#78716c'}
                    strokeWidth={isSelected ? 3 : 1.5}
                    cornerRadius={2}
                    shadowColor="black"
                    shadowBlur={isSelected ? 8 : 2}
                    shadowOpacity={isSelected ? 0.25 : 0.1}
                  />
                  <Text
                    text={piece.name}
                    width={widthPx}
                    align="center"
                    y={heightPx + 6}
                    fontSize={12}
                    fontStyle="600"
                    fill="#1e293b"
                  />
                  <Text
                    text={`${piece.width_mm}×${piece.height_mm}mm ×${piece.quantity}`}
                    width={widthPx}
                    align="center"
                    y={heightPx + 21}
                    fontSize={10.5}
                    fill="#64748b"
                  />
                  {widthPx > 46 && heightPx > 26 ? (
                    <Text
                      text={`${piece.width_mm}×${piece.height_mm}`}
                      width={widthPx}
                      align="center"
                      y={heightPx / 2 - 6}
                      fontSize={11}
                      fill="#44403c"
                    />
                  ) : null}
                </Group>
              );
            })}
          </Layer>
        </Stage>
      )}
    </div>
  );
}
