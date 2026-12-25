/**
 * Montar por grade: o marceneiro descreve o closet (ou estante, guarda-roupa)
 * de parede a parede por colunas e células, vê o desenho na hora e confere
 * quanto material vai gastar. É também a tela de CONFERÊNCIA do que a IA ler
 * de um desenho: o que ela errar, o usuário corrige aqui.
 */
import { useEffect, useMemo, useState } from 'react';
import { readDrawing } from '../lib/aiLayout';
import type { DrawingReading } from '../lib/aiLayout';
import { computeAssembly } from '../lib/assembly';
import { computeCutPlan } from '../lib/cutPlan';
import { formatCurrency } from '../lib/format';
import { CELL_LABELS, GRID_PRESETS, buildGrid, wallToSpec } from '../lib/gridCabinet';
import { structuralMaterials, withMaterial } from '../lib/materialPick';
import { readPhotoFile } from '../lib/photo';
import type { CellType, GridCell, GridColumn, GridSpec } from '../lib/gridCabinet';
import type { FurniturePiece, FurnitureStyle, Material, ModuleDimensions } from '../types';

export interface GridApply {
  /** `add` cria um módulo novo; `replace` refaz o módulo ativo. */
  mode: 'add' | 'replace';
  name: string;
  module: ModuleDimensions;
  materialId: string;
  spec: GridSpec;
  style: Partial<FurnitureStyle>;
}

interface GridEditorProps {
  mode: 'add' | 'replace';
  materials: Material[];
  initial?: { name: string; module: ModuleDimensions; materialId: string; spec: GridSpec } | null;
  defaultMaterialId: string;
  /** Desenho já enviado (na tela de novo projeto): a IA lê assim que o editor abre. */
  initialDrawing?: string;
  onApply: (result: GridApply) => void;
  onCancel: () => void;
}

/** Linha do formulário: textos, para o usuário poder apagar e digitar. */
interface DraftCell {
  type: CellType;
  height: string;
  drawers: string;
}
interface DraftColumn {
  width: string;
  cells: DraftCell[];
}

const CELL_TYPES: CellType[] = ['nicho', 'cabide', 'gavetas', 'porta'];

const CELL_FILL: Record<CellType, string> = {
  nicho: '#f1f5f9',
  cabide: '#e0f2fe',
  gavetas: '#fef3c7',
  porta: '#dbeafe',
};

function toDraft(spec: GridSpec): DraftColumn[] {
  return spec.columns.map((column) => ({
    width: column.width_mm === null ? '' : String(column.width_mm),
    cells: column.cells.map((cell) => ({
      type: cell.type,
      height: cell.height_mm === null ? '' : String(cell.height_mm),
      drawers: String(cell.drawers),
    })),
  }));
}

function parseMm(raw: string): number | null {
  const value = Number(raw.replace(',', '.'));
  return raw.trim() !== '' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

function toSpec(columns: DraftColumn[], back: boolean, seed?: string): GridSpec {
  return {
    seed,
    back,
    columns: columns.map(
      (column): GridColumn => ({
        width_mm: parseMm(column.width),
        cells: column.cells.map(
          (cell): GridCell => ({
            type: cell.type,
            height_mm: parseMm(cell.height),
            drawers: Math.min(Math.max(Math.round(Number(cell.drawers)) || 1, 1), 12),
          }),
        ),
      }),
    ),
  };
}

const input = 'w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm';

export function GridEditor({ mode, materials, initial, defaultMaterialId, initialDrawing, onApply, onCancel }: GridEditorProps) {
  const [name, setName] = useState(initial?.name ?? 'Closet');
  const [width, setWidth] = useState(String(initial?.module.width_mm ?? 3000));
  const [height, setHeight] = useState(String(initial?.module.height_mm ?? 2400));
  const [depth, setDepth] = useState(String(initial?.module.depth_mm ?? 550));
  const [materialId, setMaterialId] = useState(initial?.materialId || defaultMaterialId || materials[0]?.id || '');
  const [back, setBack] = useState(initial?.spec.back ?? true);
  const [columns, setColumns] = useState<DraftColumn[]>(() => toDraft(initial?.spec ?? GRID_PRESETS[0].spec));
  // Leitura do desenho por IA: a resposta fica guardada para escolher a parede.
  const [drawing, setDrawing] = useState<{ image: string; reading: DrawingReading; wall: number } | null>(null);
  const [drawingBusy, setDrawingBusy] = useState(false);
  const [drawingError, setDrawingError] = useState<string | null>(null);

  const material = materials.find((item) => item.id === materialId);
  const thickness = material?.thickness_mm ?? 18;
  const moduleDims: ModuleDimensions = {
    width_mm: Number(width.replace(',', '.')) || 0,
    height_mm: Number(height.replace(',', '.')) || 0,
    depth_mm: Number(depth.replace(',', '.')) || 0,
  };

  const spec = useMemo(() => toSpec(columns, back, initial?.spec.seed), [columns, back, initial?.spec.seed]);
  const build = useMemo(
    () =>
      buildGrid({
        spec,
        width_mm: moduleDims.width_mm,
        height_mm: moduleDims.height_mm,
        depth_mm: moduleDims.depth_mm,
        thickness_mm: thickness,
        seed: 'previa',
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spec, moduleDims.width_mm, moduleDims.height_mm, moduleDims.depth_mm, thickness],
  );

  const summary = useMemo(() => {
    if (build.errors.length > 0 || !material) return null;
    const pieces: FurniturePiece[] = build.pieces.map((piece) => withMaterial(piece, materials, material.id));
    const plan = computeCutPlan(pieces, materials);
    const used = materials
      .map((item) => ({ item, count: plan.sheets.filter((sheet) => sheet.materialId === item.id).length }))
      .filter((entry) => entry.count > 0);
    return {
      pieceCount: pieces.reduce((sum, piece) => sum + piece.quantity, 0),
      sheets: used.map((entry) => `${entry.count} chapa(s) de ${entry.item.name}`).join(' + '),
      cost: used.reduce((sum, entry) => sum + entry.count * entry.item.cost_per_sheet, 0),
      edging: plan.edgingMeters,
      unplaced: plan.unplaced.length,
      alerts: computeAssembly(pieces, moduleDims, materials, {
        thicknessMm: thickness,
        fixedPositions: build.positions,
        quietUnplaced: true,
      }).warnings,
    };
    // As medidas do vão já entram por `build`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, material, materials]);

  function patchColumn(index: number, patch: Partial<DraftColumn>) {
    setColumns((current) => current.map((column, i) => (i === index ? { ...column, ...patch } : column)));
  }

  function patchCell(columnIndex: number, cellIndex: number, patch: Partial<DraftCell>) {
    setColumns((current) =>
      current.map((column, i) =>
        i === columnIndex
          ? { ...column, cells: column.cells.map((cell, j) => (j === cellIndex ? { ...cell, ...patch } : cell)) }
          : column,
      ),
    );
  }

  function moveColumn(index: number, direction: -1 | 1) {
    setColumns((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function analyzeDrawing(imageUrl: string) {
    setDrawingBusy(true);
    setDrawingError(null);
    try {
      const reading = await readDrawing(imageUrl);
      setDrawing({ image: imageUrl, reading, wall: 0 });
      setColumns(toDraft(wallToSpec(reading.walls[0], moduleDims, thickness)));
    } catch (cause) {
      setDrawingError(cause instanceof Error ? cause.message : 'Não foi possível ler o desenho.');
    } finally {
      setDrawingBusy(false);
    }
  }

  async function handleDrawingFile(file: File | undefined) {
    if (!file) return;
    try {
      await analyzeDrawing((await readPhotoFile(file)).url);
    } catch (cause) {
      setDrawingError(cause instanceof Error ? cause.message : 'Não foi possível ler o desenho.');
    }
  }

  // Veio da tela de novo projeto com o desenho já escolhido: lê uma vez ao abrir.
  useEffect(() => {
    if (initialDrawing) void analyzeDrawing(initialDrawing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function chooseWall(index: number) {
    if (!drawing) return;
    setDrawing({ ...drawing, wall: index });
    setColumns(toDraft(wallToSpec(drawing.reading.walls[index], moduleDims, thickness)));
  }

  const canApply = build.errors.length === 0 && moduleDims.width_mm > 0 && Boolean(material) && (summary?.unplaced ?? 0) === 0;

  const W = Math.max(moduleDims.width_mm, 1);
  const H = Math.max(moduleDims.height_mm, 1);
  const label = Math.max(W / 55, 24);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
        <div>
          <h1 className="text-base font-semibold text-slate-900">
            {mode === 'add' ? 'Novo móvel sob medida' : 'Editar medidas'}
          </h1>
          <p className="text-xs text-slate-500">
            Descreva as colunas e o que tem em cada uma: o sistema desenha, calcula cada peça e o material.
          </p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
          Cancelar
        </button>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:overflow-hidden">
        <div className="space-y-3 lg:overflow-y-auto lg:pr-1">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <label className="block text-xs font-medium text-slate-600">
              Nome do módulo
              <input value={name} onChange={(event) => setName(event.target.value)} className={`${input} mt-1`} />
            </label>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-medium text-slate-600">
              {(
                [
                  ['Largura (mm)', width, setWidth],
                  ['Altura (mm)', height, setHeight],
                  ['Profund. (mm)', depth, setDepth],
                ] as const
              ).map(([text, value, setter]) => (
                <label key={text}>
                  {text}
                  <input inputMode="decimal" value={value} onChange={(event) => setter(event.target.value)} className={`${input} mt-1`} />
                </label>
              ))}
            </div>
            <label className="mt-3 block text-xs font-medium text-slate-600">
              Material da estrutura
              <select value={materialId} onChange={(event) => setMaterialId(event.target.value)} className={`${input} mt-1`}>
                {structuralMaterials(materials, materialId).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={back} onChange={(event) => setBack(event.target.checked)} className="accent-slate-900" />
              Com fundo (costas)
            </label>
          </section>

          {mode === 'add' ? (
            <section className="rounded-xl border border-dashed border-slate-300 bg-white p-4">
              <p className="text-sm font-semibold text-slate-900">Tem um desenho do cliente?</p>
              <p className="mt-0.5 text-xs text-slate-500">
                A IA lê as colunas e o que tem em cada uma. Digite antes a largura, altura e profundidade reais: o desenho não tem escala.
                Depois confira e corrija aqui embaixo.
              </p>
              <label
                className={`mt-2 inline-flex cursor-pointer items-center rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700 ${
                  drawingBusy ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {drawingBusy ? 'Lendo o desenho…' : drawing ? 'Ler outro desenho' : 'Enviar desenho ou foto'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={drawingBusy}
                  onChange={(event) => {
                    void handleDrawingFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
              {drawingError ? <p className="mt-2 text-xs text-red-600">{drawingError}</p> : null}
              {drawing ? (
                <div className="mt-3 space-y-2">
                  <img src={drawing.image} alt="Desenho enviado" className="max-h-40 rounded-md border border-slate-200 object-contain" />
                  <p className="text-xs text-emerald-700">
                    Leitura pronta (confiança da IA: {Math.round(drawing.reading.confidence * 100)}%). Compare o desenho acima com a prévia ao lado e corrija o que estiver diferente.
                  </p>
                  {drawing.reading.unclear ? <p className="text-xs text-amber-700">A IA ficou em dúvida: {drawing.reading.unclear}</p> : null}
                  <button
                    type="button"
                    onClick={() => chooseWall(drawing.wall)}
                    className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Refazer com as medidas digitadas acima
                  </button>
                  {drawing.reading.walls.length > 1 ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-600">O desenho tem {drawing.reading.walls.length} paredes. Carregar:</span>
                      {drawing.reading.walls.map((wall, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => chooseWall(index)}
                          className={`rounded-full px-2.5 py-1 font-medium ${drawing.wall === index ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                        >
                          {wall.name}
                        </button>
                      ))}
                      <span className="w-full text-slate-500">Cada parede vira um módulo: monte uma, aplique e use "+ Closet sob medida" para a outra.</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

          {mode === 'add' ? (
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-600">Começar de um exemplo</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {GRID_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => setColumns(toDraft(preset.spec))}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-400"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {columns.map((column, columnIndex) => (
            <section key={columnIndex} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">Coluna {columnIndex + 1}</p>
                <div className="flex items-center gap-2 text-xs">
                  <button type="button" onClick={() => moveColumn(columnIndex, -1)} disabled={columnIndex === 0} className="text-slate-500 hover:text-slate-900 disabled:opacity-30" aria-label="Mover para a esquerda">
                    ←
                  </button>
                  <button type="button" onClick={() => moveColumn(columnIndex, 1)} disabled={columnIndex === columns.length - 1} className="text-slate-500 hover:text-slate-900 disabled:opacity-30" aria-label="Mover para a direita">
                    →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setColumns((current) => [...current.slice(0, columnIndex + 1), { ...column, cells: column.cells.map((cell) => ({ ...cell })) }, ...current.slice(columnIndex + 1)])
                    }
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => setColumns((current) => current.filter((_, i) => i !== columnIndex))}
                    disabled={columns.length === 1}
                    className="font-medium text-red-500 hover:text-red-700 disabled:opacity-30"
                  >
                    Remover
                  </button>
                </div>
              </div>

              <label className="mt-2 block text-xs font-medium text-slate-600">
                Largura do vão (mm) — vazio = automático
                <input inputMode="decimal" value={column.width} onChange={(event) => patchColumn(columnIndex, { width: event.target.value })} placeholder="auto" className={`${input} mt-1`} />
              </label>

              <p className="mt-3 text-xs font-medium text-slate-600">Células, de cima para baixo</p>
              <ul className="mt-1 space-y-1.5">
                {column.cells.map((cell, cellIndex) => (
                  <li key={cellIndex} className="flex items-center gap-1.5">
                    <select
                      value={cell.type}
                      onChange={(event) => patchCell(columnIndex, cellIndex, { type: event.target.value as CellType })}
                      aria-label="Tipo da célula"
                      className="rounded-md border border-slate-300 px-1.5 py-1.5 text-sm"
                    >
                      {CELL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {CELL_LABELS[type]}
                        </option>
                      ))}
                    </select>
                    <input
                      inputMode="decimal"
                      value={cell.height}
                      onChange={(event) => patchCell(columnIndex, cellIndex, { height: event.target.value })}
                      placeholder="altura auto"
                      aria-label="Altura da célula em mm"
                      className="w-24 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    {cell.type === 'gavetas' ? (
                      <input
                        inputMode="numeric"
                        value={cell.drawers}
                        onChange={(event) => patchCell(columnIndex, cellIndex, { drawers: event.target.value })}
                        aria-label="Quantidade de gavetas"
                        title="Quantidade de gavetas"
                        className="w-12 rounded-md border border-slate-300 px-2 py-1.5 text-center text-sm"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => patchColumn(columnIndex, { cells: column.cells.filter((_, j) => j !== cellIndex) })}
                      className="ml-auto text-xs text-red-500 hover:text-red-700"
                      aria-label="Remover célula"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => patchColumn(columnIndex, { cells: [...column.cells, { type: 'nicho', height: '', drawers: '1' }] })}
                className="mt-2 text-xs font-medium text-slate-600 underline hover:text-slate-900"
              >
                + célula
              </button>
            </section>
          ))}

          <button
            type="button"
            onClick={() => setColumns((current) => [...current, { width: '', cells: [{ type: 'nicho', height: '', drawers: '1' }] }])}
            className="w-full rounded-xl border border-dashed border-slate-300 py-3 text-sm font-medium text-slate-600 hover:border-slate-500"
          >
            + coluna
          </button>
        </div>

        <div className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <svg viewBox={`${-label * 0.5} ${-label * 2} ${W + label} ${H + label * 2.6}`} className="w-full max-h-[60vh]" role="img" aria-label="Prévia do móvel">
              <rect x={0} y={0} width={W} height={H} fill="#cbd5e1" />
              {build.cells.map((cell) => (
                <g key={`${cell.column}-${cell.index}`}>
                  <rect x={cell.x} y={cell.y} width={cell.w} height={cell.h} fill={CELL_FILL[cell.type]} stroke="#94a3b8" strokeWidth={Math.max(W / 1500, 1)} />
                  {cell.type === 'cabide' ? <line x1={cell.x + 20} x2={cell.x + cell.w - 20} y1={cell.y + 60} y2={cell.y + 60} stroke="#475569" strokeWidth={Math.max(W / 300, 6)} strokeLinecap="round" /> : null}
                  {cell.type === 'gavetas'
                    ? Array.from({ length: cell.drawers }, (_, drawer) => {
                        const each = cell.h / cell.drawers;
                        return <rect key={drawer} x={cell.x + 6} y={cell.y + drawer * each + 4} width={cell.w - 12} height={each - 8} fill="#fde68a" stroke="#a16207" strokeWidth={Math.max(W / 1500, 1)} rx={6} />;
                      })
                    : null}
                  {cell.type === 'porta' ? <rect x={cell.x + 4} y={cell.y + 4} width={cell.w - 8} height={cell.h - 8} fill="#bfdbfe" stroke="#1d4ed8" strokeWidth={Math.max(W / 1500, 1)} /> : null}
                  <text x={cell.x + cell.w / 2} y={cell.y + cell.h / 2 + label * 0.35} fontSize={label * 0.8} textAnchor="middle" fill="#334155">
                    {Math.round(cell.h)}
                  </text>
                </g>
              ))}
              {build.panels.map((panel, index) => (
                <rect key={index} x={panel.x} y={panel.y} width={panel.w} height={panel.h} fill="#475569" />
              ))}
              {build.cells
                .filter((cell) => cell.index === 0)
                .map((cell) => (
                  <text key={cell.column} x={cell.x + cell.w / 2} y={-label * 0.5} fontSize={label} textAnchor="middle" fill="#0f172a" fontWeight="bold">
                    {Math.round(cell.w)}
                  </text>
                ))}
            </svg>
            <p className="mt-1 text-center text-xs text-slate-500">
              {Math.round(moduleDims.width_mm)} × {Math.round(moduleDims.height_mm)} × {Math.round(moduleDims.depth_mm)} mm · medidas dos vãos em mm
            </p>
          </section>

          {build.errors.length > 0 ? (
            <ul className="space-y-1 rounded-xl bg-red-50 p-3 text-xs text-red-700">
              {build.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : null}

          {summary ? (
            <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
              <p>
                <strong>{summary.pieceCount}</strong> peças · {summary.sheets} · fita de borda{' '}
                <strong>{summary.edging.toFixed(1).replace('.', ',')} m</strong>
              </p>
              <p className="mt-1">
                Material estimado: <strong>{formatCurrency(summary.cost)}</strong>
                <span className="text-xs text-slate-500"> (chapas inteiras; o valor de venda sai na aba Preços)</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {build.drawerCount} gaveta(s) · {build.rodMeters.toFixed(1).replace('.', ',')} m de varão
              </p>
              {summary.alerts.length > 0 ? (
                <ul className="mt-2 space-y-1 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
                  {summary.alerts.map((alert, index) => (
                    <li key={index}>{alert.message}</li>
                  ))}
                  <li className="text-amber-700">Aqui, uma divisória a mais é uma coluna a mais.</li>
                </ul>
              ) : null}
              {summary.unplaced > 0 ? (
                <p className="mt-2 text-xs text-red-600">{summary.unplaced} peça(s) maiores que a chapa do material: use outro material ou divida o vão.</p>
              ) : null}
            </section>
          ) : null}

          <button
            type="button"
            disabled={!canApply}
            onClick={() =>
              onApply({
                mode,
                name: name.trim(),
                module: moduleDims,
                materialId,
                spec,
                style: { structureFinish: 'branco', frontFinish: 'branco', handle: 'cava', handleColor: 'preto', plinth: 'recuado' },
              })
            }
            className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
          >
            {mode === 'add' ? 'Criar móvel' : 'Aplicar mudanças'}
          </button>
          {mode === 'replace' ? (
            <p className="text-xs text-slate-500">
              As peças são refeitas pela grade. O valor e o material que você definiu nas peças que continuam existindo são mantidos.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
