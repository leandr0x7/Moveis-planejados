/**
 * Passo "Preços": quanto cobrar por cada item.
 *
 * Cada peça mostra o valor que o sistema calculou (custo do material + lucro
 * desejado) e o usuário pode sobrescrever com o valor dele. O total é sempre
 * a soma das linhas, e é o mesmo que o cliente vai ver na proposta.
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { calculateQuote } from '../../lib/quote';
import { formatCurrency } from '../../lib/format';
import type { HardwareSuggestion } from '../../lib/hardwareSuggest';
import { MAX_BACK_THICKNESS_MM } from '../../lib/materialPick';
import { validateHardwareSelection, validateProfitMargin } from '../../lib/validation';
import type {
  FurniturePiece,
  Hardware,
  HardwareSelection,
  Material,
  QuoteExtra,
} from '../../types';

interface PricingStepProps {
  pieces: FurniturePiece[];
  materials: Material[];
  hardwareSelections: HardwareSelection[];
  hardwareCatalog: Hardware[];
  profitMarginPercent: number;
  extras: QuoteExtra[];
  showItemPrices: boolean;
  onChangePieceUnitPrice: (pieceId: string, price: number | null) => void;
  onChangeMargin: (value: number) => void;
  onAddHardware: (selection: HardwareSelection) => void;
  /** Ferragens sugeridas pelo projeto (dobradiças, corrediças…). */
  hardwareSuggestions: HardwareSuggestion[];
  /** Aplica as sugestões: define a quantidade de cada uma (não soma à que já existe). */
  onApplyHardware: (suggestions: HardwareSuggestion[]) => void;
  onRemoveHardware: (hardwareId: string) => void;
  onAddExtra: (label: string, value: number) => void;
  onUpdateExtra: (id: string, patch: Partial<Pick<QuoteExtra, 'label' | 'value'>>) => void;
  onRemoveExtra: (id: string) => void;
  onToggleShowItemPrices: (value: boolean) => void;
  onOpenCatalog: () => void;
}

function parseMoney(raw: string): number {
  const normalized = raw.replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
  if (normalized === '') return NaN;
  return Number(normalized);
}

function moneyToInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/** Campo de valor em reais: confirma ao sair do campo ou com Enter. */
function MoneyInput({
  value,
  placeholder,
  onCommit,
  className = '',
  ariaLabel,
}: {
  value: number | null;
  placeholder?: string;
  onCommit: (value: number | null) => void;
  className?: string;
  ariaLabel: string;
}) {
  const [text, setText] = useState(value === null ? '' : moneyToInput(value));

  useEffect(() => {
    setText(value === null ? '' : moneyToInput(value));
  }, [value]);

  function commit() {
    if (text.trim() === '') {
      onCommit(null);
      return;
    }
    const parsed = parseMoney(text);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setText(value === null ? '' : moneyToInput(value));
      return;
    }
    onCommit(Math.round(parsed * 100) / 100);
  }

  return (
    <input
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      className={`w-28 rounded-md border border-slate-300 px-2 py-1.5 text-right text-sm ${className}`}
    />
  );
}

const cardClass = 'min-w-0 rounded-xl border border-slate-200 bg-white p-5 max-md:p-4';

export function PricingStep({
  pieces,
  materials,
  hardwareSelections,
  hardwareCatalog,
  profitMarginPercent,
  extras,
  showItemPrices,
  onChangePieceUnitPrice,
  onChangeMargin,
  onAddHardware,
  hardwareSuggestions,
  onApplyHardware,
  onRemoveHardware,
  onAddExtra,
  onUpdateExtra,
  onRemoveExtra,
  onToggleShowItemPrices,
  onOpenCatalog,
}: PricingStepProps) {
  const [hardwareId, setHardwareId] = useState(hardwareCatalog[0]?.id ?? '');
  const [hardwareQty, setHardwareQty] = useState('1');
  const [hardwareErrors, setHardwareErrors] = useState<string[]>([]);
  const [extraLabel, setExtraLabel] = useState('');
  const [extraValue, setExtraValue] = useState('');
  // Texto próprio: num campo numérico controlado, digitar "-10" virava "010" (10%).
  const [marginText, setMarginText] = useState(String(profitMarginPercent).replace('.', ','));

  const quote = useMemo(
    () =>
      calculateQuote({
        pieces,
        materials,
        hardwareSelections,
        hardwareCatalog,
        profitMarginPercent,
        extras,
      }),
    [pieces, materials, hardwareSelections, hardwareCatalog, profitMarginPercent, extras],
  );

  const pieceLines = quote.lines.filter((line) => line.kind === 'peca');
  const hardwareLines = quote.lines.filter((line) => line.kind === 'ferragem');
  const totalSheets = quote.budget.materialsBreakdown.reduce((sum, line) => sum + line.sheetsNeeded, 0);

  useEffect(() => {
    if (hardwareId === '' && hardwareCatalog.length > 0) setHardwareId(hardwareCatalog[0].id);
  }, [hardwareCatalog, hardwareId]);

  function handleAddHardware(event: FormEvent) {
    event.preventDefault();
    const selection: HardwareSelection = {
      hardware_id: hardwareId,
      quantity: Number(hardwareQty.replace(',', '.')),
    };
    const result = validateHardwareSelection(selection);
    if (!result.valid) {
      setHardwareErrors(result.errors);
      return;
    }
    setHardwareErrors([]);
    onAddHardware(selection);
    setHardwareQty('1');
  }

  function handleAddExtra(event: FormEvent) {
    event.preventDefault();
    const value = parseMoney(extraValue);
    if (extraLabel.trim() === '' || !Number.isFinite(value) || value < 0) return;
    onAddExtra(extraLabel.trim(), Math.round(value * 100) / 100);
    setExtraLabel('');
    setExtraValue('');
  }

  const marginCheck = validateProfitMargin(marginText.trim() === '' ? 0 : Number(marginText.replace(',', '.')));
  const thinSheet = quote.budget.materialsBreakdown.find((line) => {
    const thickness = materials.find((item) => item.id === line.material_id)?.thickness_mm ?? 0;
    return line.sheetsNeeded > 0 && thickness > 0 && thickness <= MAX_BACK_THICKNESS_MM;
  });

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 p-6 max-md:gap-3 max-md:p-3 lg:grid-cols-[1fr_320px] [&>*]:min-w-0">
      <div className="space-y-5 max-md:space-y-3">
        <section className={cardClass}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-base font-semibold text-slate-900">Peças</h2>
            <p className="text-xs text-slate-500">
              Deixe em branco para o sistema calcular, ou digite o seu valor.
            </p>
          </div>
          {pieces.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Adicione peças no passo “Montar”.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Peça</th>
                  <th className="pb-2 text-right font-medium">Qtd.</th>
                  <th className="pb-2 text-right font-medium"><span className="max-sm:hidden">Valor unitário</span><span className="sm:hidden">Valor un.</span></th>
                  <th className="pb-2 text-right font-medium max-sm:hidden">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pieceLines.map((line) => {
                  const piece = pieces.find((item) => item.id === line.id);
                  return (
                    <tr key={line.id}>
                      <td className="py-2 pr-3">
                        <span className="font-medium text-slate-800">{line.label}</span>
                        <span className="block text-xs text-slate-500">{line.detail}</span>
                        <span className="block text-xs font-medium text-slate-700 sm:hidden">Total {formatCurrency(line.total)}</span>
                      </td>
                      <td className="py-2 text-right text-slate-600">{line.quantity}</td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <MoneyInput
                            ariaLabel={`Valor unitário de ${line.label}`}
                            value={piece?.unit_price ?? null}
                            placeholder={moneyToInput(line.unitPrice)}
                            onCommit={(price) => onChangePieceUnitPrice(line.id, price)}
                            className={line.isManual ? 'border-slate-900 bg-amber-50' : ''}
                          />
                          {line.isManual ? (
                            <button
                              type="button"
                              title="Voltar ao valor calculado"
                              onClick={() => onChangePieceUnitPrice(line.id, null)}
                              className="text-xs text-slate-400 hover:text-slate-700"
                            >
                              ↺
                            </button>
                          ) : (
                            <span className="w-3 text-xs text-slate-300" title="Calculado pelo sistema">
                              •
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 text-right font-medium text-slate-800 max-sm:hidden">
                        {formatCurrency(line.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className={cardClass}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Ferragens</h2>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
            >
              Editar meus preços de custo
            </button>
          </div>

          {hardwareSuggestions.length > 0 ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Ferragens sugeridas pelo seu projeto</p>
              <ul className="mt-1.5 space-y-0.5">
                {hardwareSuggestions.map((item) => (
                  <li key={item.hardware_id}>
                    <strong>
                      {item.quantity} × {item.name}
                    </strong>{' '}
                    <span className="text-amber-800">— {item.reason}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-amber-800">
                Já entram no total automaticamente. Mudou as peças? Recalcule as quantidades.
              </p>
              <button
                type="button"
                onClick={() => onApplyHardware(hardwareSuggestions)}
                className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
              >
                Recalcular pelas peças
              </button>
            </div>
          ) : null}

          <form onSubmit={handleAddHardware} className="mt-3 flex gap-2">
            <select
              value={hardwareId}
              onChange={(event) => setHardwareId(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-2 text-sm"
            >
              {hardwareCatalog.map((hardware) => (
                <option key={hardware.id} value={hardware.id}>
                  {hardware.name} ({hardware.unit_type})
                </option>
              ))}
            </select>
            <input
              inputMode="decimal"
              value={hardwareQty}
              onChange={(event) => setHardwareQty(event.target.value)}
              aria-label="Quantidade de ferragens"
              className="w-16 rounded-md border border-slate-300 px-2 py-2 text-center text-sm"
            />
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Adicionar
            </button>
          </form>
          {hardwareErrors.length > 0 ? (
            <ul className="mt-2 space-y-1 rounded-md bg-red-50 p-2 text-xs text-red-600">
              {hardwareErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : null}

          {hardwareLines.length > 0 ? (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {hardwareLines.map((line) => (
                <li key={line.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-medium text-slate-800">{line.label}</span>
                    <span className="block text-xs text-slate-500">
                      {line.quantity} × {formatCurrency(line.unitPrice)} ({line.detail})
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="font-medium text-slate-800">{formatCurrency(line.total)}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveHardware(line.id)}
                      className="text-xs font-medium text-red-500 hover:text-red-700"
                    >
                      Remover
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-400">Nenhuma ferragem adicionada.</p>
          )}
        </section>

        <section className={cardClass}>
          <h2 className="text-base font-semibold text-slate-900">Serviços e extras</h2>
          <p className="text-xs text-slate-500">Montagem, frete, projeto… entram no total do cliente.</p>

          {extras.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {extras.map((extra) => (
                <li key={extra.id} className="flex items-center gap-2">
                  <input
                    value={extra.label}
                    onChange={(event) => onUpdateExtra(extra.id, { label: event.target.value })}
                    aria-label="Nome do serviço"
                    className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <MoneyInput
                    ariaLabel={`Valor de ${extra.label}`}
                    value={extra.value}
                    onCommit={(value) => onUpdateExtra(extra.id, { value: value ?? 0 })}
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveExtra(extra.id)}
                    className="text-xs font-medium text-red-500 hover:text-red-700"
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <form onSubmit={handleAddExtra} className="mt-3 flex gap-2 max-sm:flex-wrap">
            <input
              value={extraLabel}
              onChange={(event) => setExtraLabel(event.target.value)}
              placeholder="Ex.: Montagem e instalação"
              aria-label="Nome do serviço"
              className="min-w-0 flex-1 max-sm:basis-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
            />
            <input
              inputMode="decimal"
              value={extraValue}
              onChange={(event) => setExtraValue(event.target.value)}
              placeholder="R$"
              aria-label="Valor do serviço"
              className="w-28 max-sm:flex-1 rounded-md border border-slate-300 px-2.5 py-2 text-right text-sm"
            />
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Adicionar
            </button>
          </form>
        </section>
      </div>

      <aside className="h-fit space-y-4 lg:sticky lg:top-6">
        <section className="rounded-xl bg-slate-900 p-5 text-white">
          <p className="text-xs uppercase tracking-wide text-slate-400">Valor para o cliente</p>
          <p className="mt-1 text-3xl font-bold">{formatCurrency(quote.total)}</p>
          <p className="mt-1 text-xs text-slate-400">Soma de todas as peças, ferragens e extras.</p>
        </section>

        <section className={cardClass}>
          <h3 className="text-sm font-semibold text-slate-900">Como o preço é formado</h3>
          <p className="mt-0.5 text-xs text-slate-500">Só você vê esta conta.</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between text-slate-700">
              <dt>
                Chapas
                <span className="ml-1 text-xs text-slate-400">
                  {totalSheets} {totalSheets === 1 ? 'chapa' : 'chapas'}
                </span>
              </dt>
              <dd className="font-medium">{formatCurrency(quote.budget.totalSheetsCost)}</dd>
            </div>
            {quote.budget.materialsBreakdown.length > 0 ? (
              <ul className="-mt-1 space-y-0.5 pl-1 text-xs text-slate-400">
                {quote.budget.materialsBreakdown.map((line) => (
                  <li key={line.material_id} className="flex justify-between gap-2">
                    <span className="truncate">
                      {line.sheetsNeeded} × {formatCurrency(line.costPerSheet)} · {line.materialName}
                    </span>
                    <span className="shrink-0">{formatCurrency(line.totalCost)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {thinSheet ? (
              <p className="text-xs text-slate-500">
                {thinSheet.materialName} é a chapa fina do fundo. Ela é comprada à parte, então a
                chapa inteira entra no custo mesmo quando sobra.
              </p>
            ) : null}
            <div className="flex justify-between text-slate-700">
              <dt>+ Ferragens</dt>
              <dd className="font-medium">{formatCurrency(quote.budget.totalHardwareCost)}</dd>
            </div>
            {quote.extrasTotal > 0 ? (
              <div className="flex justify-between text-slate-700">
                <dt>+ Serviços e extras</dt>
                <dd className="font-medium">{formatCurrency(quote.extrasTotal)}</dd>
              </div>
            ) : null}
            <div
              className={`flex justify-between font-medium ${
                quote.effectiveProfit < 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              <dt>+ Lucro</dt>
              <dd>{formatCurrency(quote.effectiveProfit)}</dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-slate-200 pt-2 text-slate-900">
              <dt className="font-semibold">= Total do cliente</dt>
              <dd className="font-bold">{formatCurrency(quote.total)}</dd>
            </div>
          </dl>
          {quote.effectiveProfit < 0 ? (
            <p className="mt-3 rounded-md bg-red-50 px-2.5 py-2 text-xs text-red-600">
              Atenção: com estes valores você vende abaixo do custo.
            </p>
          ) : null}

          <label className="mt-4 block text-xs font-medium text-slate-600">
            Lucro desejado sobre o custo (%)
            <input
              inputMode="decimal"
              value={marginText}
              onChange={(event) => {
                setMarginText(event.target.value);
                onChangeMargin(Number(event.target.value.replace(',', '.')));
              }}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <p className="mt-1 text-xs text-slate-400">
            Vale para as peças que você deixou em branco e para as ferragens.
          </p>
          {!marginCheck.valid ? (
            <p className="mt-1 text-xs text-red-600">
              {marginCheck.errors[0]} O preço está calculado com {quote.budget.profitMarginPercent}%.
            </p>
          ) : null}
        </section>

        <section className={cardClass}>
          <label className="flex items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={showItemPrices}
              onChange={(event) => onToggleShowItemPrices(event.target.checked)}
              className="mt-0.5 accent-slate-900"
            />
            <span>
              Mostrar o valor de cada peça ao cliente
              <span className="block text-xs text-slate-500">
                Um orçamento detalhado passa mais confiança. Desmarcado, o cliente vê só o total.
              </span>
            </span>
          </label>
        </section>
      </aside>
    </div>
  );
}
