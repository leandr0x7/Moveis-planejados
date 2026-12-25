/**
 * Aba "Corte": como as peças se encaixam nas chapas, fita de borda, etiquetas
 * e exportação. Recalcula a cada mudança nas peças.
 */
import { useMemo, useState } from 'react';
import { computeCutPlan, cutListCsv } from '../lib/cutPlan';
import { buildCutPlanDxf } from '../lib/cutPlanDxf';
import { downloadCutPlanPdf, downloadLabelsPdf } from '../lib/cutPlanPdf';
import { formatCurrency } from '../lib/format';
import type { FurniturePiece, Material } from '../types';

interface CutPlanViewProps {
  pieces: FurniturePiece[];
  materials: Material[];
  projectName: string;
  /** Joga a fita de borda no orçamento como um serviço cobrado. */
  onAddExtra: (label: string, value: number) => void;
}

/** Sobra de fita de borda: o rolo perde nas pontas e nos cortes. */
const EDGING_WASTE = 1.1;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function CutPlanView({ pieces, materials, projectName, onAddExtra }: CutPlanViewProps) {
  const plan = useMemo(() => computeCutPlan(pieces, materials), [pieces, materials]);
  const [current, setCurrent] = useState(0);
  const [edgingPrice, setEdgingPrice] = useState('');

  const materialById = useMemo(() => new Map(materials.map((material) => [material.id, material])), [materials]);
  const sheet = plan.sheets[Math.min(current, Math.max(plan.sheets.length - 1, 0))];

  if (plan.pieceCount === 0) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Adicione peças para ver o plano de corte.
      </div>
    );
  }

  const average = plan.sheets.length
    ? plan.sheets.reduce((sum, item) => sum + item.utilization, 0) / plan.sheets.length
    : 0;
  const edgingWithWaste = plan.edgingMeters * EDGING_WASTE;
  const pricePerMeter = Number(edgingPrice.replace(',', '.'));
  const edgingCost = Number.isFinite(pricePerMeter) && pricePerMeter > 0 ? edgingWithWaste * pricePerMeter : 0;

  const button = 'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50';

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-700">
        <span>
          <strong>{plan.sheets.length}</strong> chapa(s)
        </span>
        <span>
          <strong>{plan.pieceCount}</strong> peças
        </span>
        <span>
          aproveitamento médio <strong>{Math.round(average * 100)}%</strong>
        </span>
        <span>
          fita de borda <strong>{plan.edgingMeters.toFixed(2).replace('.', ',')} m</strong>
        </span>
      </div>

      {plan.unplaced.length > 0 ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
          {plan.unplaced.length} peça(s) não cabem na chapa do material escolhido:{' '}
          {plan.unplaced.map((piece) => `${piece.label} (${piece.name} ${piece.widthMm}×${piece.heightMm})`).join(', ')}.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => downloadCutPlanPdf(plan, materials, projectName)}>
          Baixar plano de corte (PDF)
        </button>
        <button type="button" className={button} onClick={() => downloadLabelsPdf(plan, materials, projectName)}>
          Baixar etiquetas (PDF)
        </button>
        <button
          type="button"
          className={button}
          onClick={() => download('lista-de-corte.csv', cutListCsv(plan, materials), 'text/csv;charset=utf-8')}
        >
          Lista de corte (CSV)
        </button>
        <button
          type="button"
          className={button}
          title="Contornos das chapas e peças, para CNC e softwares de corte"
          onClick={() => download('plano-de-corte.dxf', buildCutPlanDxf(plan), 'application/dxf')}
        >
          Exportar DXF (CNC)
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span>
          Fita de borda com 10% de sobra: <strong>{edgingWithWaste.toFixed(1).replace('.', ',')} m</strong>. Preço por metro (R$):
        </span>
        <input
          value={edgingPrice}
          onChange={(event) => setEdgingPrice(event.target.value)}
          inputMode="decimal"
          placeholder="Ex.: 2,50"
          className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs"
        />
        <button
          type="button"
          disabled={edgingCost <= 0}
          onClick={() =>
            onAddExtra(`Fita de borda (${edgingWithWaste.toFixed(1).replace('.', ',')} m)`, Math.round(edgingCost * 100) / 100)
          }
          className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
        >
          {edgingCost > 0 ? `Cobrar ${formatCurrency(edgingCost)} no orçamento` : 'Cobrar no orçamento'}
        </button>
      </div>

      {sheet ? (
        <>
          <div className="flex flex-wrap gap-1">
            {plan.sheets.map((item, index) => (
              <button
                key={item.number}
                type="button"
                onClick={() => setCurrent(index)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  sheet.number === item.number ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Chapa {item.number} · {Math.round(item.utilization * 100)}%
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            {materialById.get(sheet.materialId)?.name} — {sheet.widthMm} × {sheet.heightMm} mm · {sheet.placements.length} peças
          </p>

          <svg
            viewBox={`0 0 ${sheet.widthMm} ${sheet.heightMm}`}
            className="w-full max-w-4xl rounded-md border border-slate-300 bg-slate-50"
            role="img"
            aria-label={`Chapa ${sheet.number}`}
          >
            {sheet.placements.map((placement) => {
              const size = `${placement.widthMm}×${placement.heightMm}`;
              // Cabe também na largura: em peça estreita o texto saía da peça e da chapa.
              const fontSize = Math.min(sheet.widthMm / 60, placement.heightMm / 3.2, placement.widthMm / (size.length * 0.62 + 0.8));
              return (
                <g key={`${placement.piece.label}`}>
                  <rect
                    x={placement.x}
                    y={placement.y}
                    width={placement.widthMm}
                    height={placement.heightMm}
                    fill={placement.rotated ? '#fef3c7' : '#e2e8f0'}
                    stroke="#334155"
                    strokeWidth={Math.max(sheet.widthMm / 900, 1)}
                  />
                  {fontSize > sheet.widthMm / 250 ? (
                    <text x={placement.x + fontSize * 0.4} y={placement.y + fontSize * 1.2} fontSize={fontSize} fill="#0f172a">
                      <tspan fontWeight="bold">{placement.piece.label}</tspan>
                      <tspan x={placement.x + fontSize * 0.4} dy={fontSize * 1.15}>
                        {size}
                      </tspan>
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {sheet.placements.some((placement) => placement.rotated) ? (
            <p className="text-xs text-amber-700">Peças em amarelo estão giradas 90°: confira o sentido do veio antes de cortar.</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
