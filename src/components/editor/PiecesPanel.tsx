/**
 * Coluna de peças do passo "Montar": a lista do que compõe o móvel e o
 * formulário para acrescentar mais. O formulário fica recolhido quando já há
 * peças, para a lista ser o foco.
 */
import { useState } from 'react';
import { ROLE_LABELS, ROLE_ORDER } from '../../lib/furnitureTypes';
import type { FrontSpec } from '../../lib/furnitureTypes';
import { formatCurrency } from '../../lib/format';
import { parsePiecesCsv } from '../../lib/importPieces';
import type { ImportedPiece } from '../../lib/importPieces';
import type {
  AssemblyWarning,
  ComponentInput,
  FurniturePiece,
  FurnitureStyle,
  Material,
  ModuleDimensions,
  PieceRole,
} from '../../types';
import { PieceForm } from './PieceForm';
import { StylePicker } from './StylePicker';

interface PiecesPanelProps {
  pieces: FurniturePiece[];
  materials: Material[];
  module: ModuleDimensions;
  frontSpec: FrontSpec;
  style: FurnitureStyle;
  hasFronts: boolean;
  onChangeStyle: (patch: Partial<FurnitureStyle>) => void;
  structuralThickness: number;
  defaultMaterialId: string;
  selectedPieceId: string | null;
  warnings: AssemblyWarning[];
  movedPieceIds: Set<string>;
  /** Valor de venda de uma unidade de cada peça, para mostrar no cartão. */
  unitPriceByPieceId: Map<string, number>;
  onSelect: (id: string | null) => void;
  onAdd: (piece: ComponentInput) => void;
  /** Peças vindas de um CSV: o painel só lê o arquivo, quem cria as peças é o editor. */
  onImportPieces: (pieces: ImportedPiece[]) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRotate: (id: string) => void;
  onChangeRole: (id: string, role: PieceRole) => void;
  onResetPiecePlacements: (id: string) => void;
  onResetAllPlacements: () => void;
}

export function PiecesPanel({
  pieces,
  materials,
  module,
  frontSpec,
  style,
  hasFronts,
  onChangeStyle,
  structuralThickness,
  defaultMaterialId,
  selectedPieceId,
  warnings,
  movedPieceIds,
  unitPriceByPieceId,
  onSelect,
  onAdd,
  onImportPieces,
  onRemove,
  onDuplicate,
  onRotate,
  onChangeRole,
  onResetPiecePlacements,
  onResetAllPlacements,
}: PiecesPanelProps) {
  const [formOpen, setFormOpen] = useState(pieces.length === 0);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(false);

  const materialById = new Map(materials.map((material) => [material.id, material]));
  const warningsByPiece = new Map<string, number>();
  for (const warning of warnings) {
    if (!warning.pieceId) continue;
    warningsByPiece.set(warning.pieceId, (warningsByPiece.get(warning.pieceId) ?? 0) + 1);
  }

  return (
    <aside className="flex w-[340px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-800">Peças ({pieces.length})</h2>
        <button
          type="button"
          onClick={() => setFormOpen((current) => !current)}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700"
        >
          {formOpen ? 'Fechar' : '+ Nova peça'}
        </button>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <label className="cursor-pointer font-medium text-slate-600 underline hover:text-slate-900" title="Colunas: Peça;Comprimento;Largura;Quantidade">
          Importar lista de peças (CSV)
          <input
            type="file"
            accept=".csv,.txt,text/csv"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              void file.text().then((text) => {
                const result = parsePiecesCsv(text);
                if (result.pieces.length > 0) onImportPieces(result.pieces);
                setImportMessage(
                  result.pieces.length > 0
                    ? `${result.pieces.length} peça(s) importada(s).${result.errors.length ? ` ${result.errors.length} linha(s) ignorada(s): ${result.errors.slice(0, 2).join(' ')}` : ''}`
                    : result.errors[0] ?? 'Nenhuma peça encontrada.',
                );
              });
            }}
          />
        </label>
      </div>
      {importMessage ? <p className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700">{importMessage}</p> : null}

      <div className="rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setStyleOpen((current) => !current)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-800"
        >
          Acabamento e detalhes
          <span className="text-slate-400">{styleOpen ? '▾' : '▸'}</span>
        </button>
        {styleOpen ? (
          <div className="border-t border-slate-100 p-4">
            <StylePicker style={style} onChange={onChangeStyle} hasFronts={hasFronts} />
          </div>
        ) : null}
      </div>

      {formOpen ? (
        <PieceForm
          materials={materials}
          module={module}
          frontSpec={frontSpec}
          structuralThickness={structuralThickness}
          defaultMaterialId={defaultMaterialId}
          onAdd={onAdd}
        />
      ) : null}

      {warnings.length === 0 ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          Todas as peças encaixam no móvel.
        </p>
      ) : (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <button
            type="button"
            onClick={() => setWarningsOpen((current) => !current)}
            className="flex w-full items-center justify-between font-medium"
          >
            <span>{warnings.length} observação(ões) de encaixe</span>
            <span>{warningsOpen ? '▾' : '▸'}</span>
          </button>
          {warningsOpen ? (
            <ul className="mt-2 space-y-1.5">
              {warnings.map((warning, index) => (
                <li key={`${warning.pieceId ?? 'geral'}-${index}`}>{warning.message}</li>
              ))}
            </ul>
          ) : null}
          {warningsOpen && movedPieceIds.size > 0 ? (
            <button
              type="button"
              onClick={onResetAllPlacements}
              className="mt-2 w-full rounded border border-amber-300 py-1 font-medium hover:bg-amber-100"
            >
              Restaurar posições automáticas
            </button>
          ) : null}
        </div>
      )}

      {pieces.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          Nenhuma peça ainda. Adicione a primeira.
        </p>
      ) : (
        <ul className="space-y-2">
          {pieces.map((piece) => {
            const isSelected = piece.id === selectedPieceId;
            const unitPrice = unitPriceByPieceId.get(piece.id);
            const pieceWarnings = warningsByPiece.get(piece.id) ?? 0;
            return (
              <li
                key={piece.id}
                onClick={() => onSelect(isSelected ? null : piece.id)}
                className={`cursor-pointer rounded-lg border bg-white px-3 py-2 text-sm transition ${
                  isSelected ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium text-slate-800">{piece.name}</span>
                  <span className="shrink-0 text-xs text-slate-500">×{piece.quantity}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {piece.width_mm} × {piece.height_mm} mm · {materialById.get(piece.material_id)?.name ?? '—'}
                </p>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{ROLE_LABELS[piece.role]}</span>
                  {unitPrice !== undefined ? (
                    <span className="font-medium text-slate-700">{formatCurrency(unitPrice)}</span>
                  ) : null}
                </div>
                {pieceWarnings > 0 ? (
                  <p className="mt-1 text-xs text-amber-600">{pieceWarnings} observação(ões) de encaixe</p>
                ) : null}

                {isSelected ? (
                  <div
                    className="mt-2 space-y-2 border-t border-slate-100 pt-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <select
                      value={piece.role}
                      onChange={(event) => onChangeRole(piece.id, event.target.value as PieceRole)}
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                    >
                      {ROLE_ORDER.map((role) => (
                        <option key={role} value={role}>
                          Encaixa como: {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => onRotate(piece.id)}
                        title="Troca largura por altura (gira a peça 90°)"
                        className="font-medium text-slate-600 hover:text-slate-900"
                      >
                        ⟳ Girar 90°
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(piece.id)}
                        className="font-medium text-slate-600 hover:text-slate-900"
                      >
                        Duplicar
                      </button>
                      {movedPieceIds.has(piece.id) ? (
                        <button
                          type="button"
                          onClick={() => onResetPiecePlacements(piece.id)}
                          className="font-medium text-sky-700 hover:text-sky-900"
                        >
                          Voltar ao encaixe
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onRemove(piece.id)}
                        className="ml-auto font-medium text-red-500 hover:text-red-700"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
