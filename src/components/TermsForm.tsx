/** Formulário das condições comerciais da proposta (prazo, pagamento, validade, incluso). */
import { describePayment, normalizeTerms } from '../lib/terms';
import type { CommercialTerms } from '../lib/terms';

interface TermsFormProps {
  terms: CommercialTerms;
  onChange: (terms: CommercialTerms) => void;
  /** Total da proposta, só para mostrar a prévia do pagamento. */
  total: number;
}

const input = 'w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm';

export function TermsForm({ terms, onChange, total }: TermsFormProps) {
  const set = (patch: Partial<CommercialTerms>) => onChange({ ...terms, ...patch });
  const num = (raw: string) => (raw.trim() === '' ? null : Number(raw));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-900">Condições comerciais</h3>
      <p className="mt-0.5 text-xs text-slate-500">Prazo e pagamento por escrito: o cliente sabe o que combinou.</p>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
        <label>
          Produção e entrega (dias úteis)
          <input
            type="number"
            min={0}
            value={terms.deliveryDays ?? ''}
            onChange={(e) => set({ deliveryDays: num(e.target.value) })}
            placeholder="Ex.: 30"
            className={input}
          />
        </label>
        <label>
          Montagem (dias úteis)
          <input
            type="number"
            min={0}
            value={terms.installDays ?? ''}
            onChange={(e) => set({ installDays: num(e.target.value) })}
            placeholder="Ex.: 2"
            className={input}
          />
        </label>
        <label>
          Entrada (%)
          <input
            type="number"
            min={0}
            max={100}
            value={terms.downPaymentPercent}
            onChange={(e) => set({ downPaymentPercent: Number(e.target.value) })}
            className={input}
          />
        </label>
        <label>
          Parcelas do saldo
          <input
            type="number"
            min={1}
            max={12}
            value={terms.installments}
            onChange={(e) => set({ installments: Number(e.target.value) })}
            className={input}
          />
        </label>
        <label className="col-span-2">
          Validade da proposta (dias)
          <input
            type="number"
            min={1}
            max={180}
            value={terms.validityDays}
            onChange={(e) => set({ validityDays: Number(e.target.value) })}
            className={input}
          />
        </label>
      </div>

      <p className="mt-2 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
        {describePayment(total, normalizeTerms(terms))}
      </p>

      <label className="mt-3 block text-xs text-slate-600">
        Incluso no valor (um por linha)
        <textarea
          rows={3}
          value={terms.inclusions}
          onChange={(e) => set({ inclusions: e.target.value })}
          placeholder={'Frete\nMontagem no local\nFerragens com amortecedor'}
          className={`${input} resize-none`}
        />
      </label>
      <label className="mt-2 block text-xs text-slate-600">
        Não incluso (um por linha)
        <textarea
          rows={3}
          value={terms.exclusions}
          onChange={(e) => set({ exclusions: e.target.value })}
          placeholder={'Pontos de elétrica e hidráulica\nRetirada de móvel antigo'}
          className={`${input} resize-none`}
        />
      </label>

      <label className="mt-3 flex items-center gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={terms.requireAcceptance}
          onChange={(e) => set({ requireAcceptance: e.target.checked })}
          className="accent-slate-900"
        />
        Campo de aceite (assinatura e data) no PDF
      </label>
    </section>
  );
}
