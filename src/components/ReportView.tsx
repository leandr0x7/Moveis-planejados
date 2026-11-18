/**
 * Relatório na tela, com alternância entre a versão interna e a do cliente.
 *
 * A versão exibida é a MESMA que vai para o PDF e para o link — o botão de
 * alternar troca a audiência do modelo, não a formatação, então não existe a
 * possibilidade de mandar ao cliente algo diferente do que apareceu aqui.
 */
import type { ReportAudience, ReportModel } from '../lib/report';
import { formatCurrency, formatDate } from '../lib/format';

interface ReportViewProps {
  report: ReportModel;
  audience: ReportAudience;
  onChangeAudience: (audience: ReportAudience) => void;
}

const AUDIENCE_TABS: { id: ReportAudience; label: string; hint: string }[] = [
  { id: 'interno', label: 'Interno (oficina)', hint: 'Custos, chapas, margem e lista de corte' },
  { id: 'cliente', label: 'Cliente', hint: 'Escopo e valor final, sem custos internos' },
];

export function ReportView({ report, audience, onChangeAudience }: ReportViewProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white max-md:h-[75vh]">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          {AUDIENCE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              title={tab.hint}
              onClick={() => onChangeAudience(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                audience === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {audience === 'interno' ? (
          <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
            Uso interno — não enviar ao cliente
          </span>
        ) : (
          <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            Sem custo de compra nem lucro
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <header className="border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900">{report.projectName}</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {report.furnitureTypeName} · {report.moduleLabel}
            {report.clientName ? ` · cliente: ${report.clientName}` : ''}
          </p>
          {report.watermark ? (
            <p className="mt-1 text-xs text-slate-400">
              Esta proposta leva "gerado com Móveis Planejados" no rodapé — some no plano Empresarial.
            </p>
          ) : null}
          <p className="mt-1 text-xs text-slate-400">
            Emitido em {formatDate(report.generatedAt)}
            {report.validUntil ? ` · válido até ${formatDate(report.validUntil)}` : ''}
          </p>
        </header>

        {report.intro ? (
          <p className="whitespace-pre-line border-b border-slate-100 py-4 text-sm leading-relaxed text-slate-700">
            {report.intro}
          </p>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 border-b border-slate-100 py-4 sm:grid-cols-3">
          {report.highlights.map((highlight) => (
            <div key={highlight.label}>
              <dt className="text-xs text-slate-500">{highlight.label}</dt>
              <dd className="text-sm font-medium text-slate-800">{highlight.value}</dd>
            </div>
          ))}
        </dl>

        {report.sections.map((section) => (
          <section key={section.id} className="border-b border-slate-100 py-4">
            <h3 className="text-sm font-semibold text-slate-800">{section.title}</h3>
            {section.hint ? <p className="mt-0.5 text-xs text-slate-500">{section.hint}</p> : null}

            {section.rows.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">Nada listado nesta seção.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-50">
                {section.rows.map((row, index) => (
                  <li
                    key={`${section.id}-${row.label}-${index}`}
                    className="flex items-baseline justify-between gap-3 py-1.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <span className="block text-xs text-slate-500">{row.detail}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs text-slate-500">{row.quantity}</span>
                      {section.showMoney && row.totalValue !== null ? (
                        <span className="block font-medium text-slate-800">
                          {formatCurrency(row.totalValue)}
                          {row.unitValue !== null ? (
                            <span className="ml-1 text-xs font-normal text-slate-400">
                              ({formatCurrency(row.unitValue)} un.)
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {section.showMoney && section.total !== null ? (
              <p className="mt-2 text-right text-sm font-semibold text-slate-800">
                Subtotal: {formatCurrency(section.total)}
              </p>
            ) : null}
          </section>
        ))}

        {report.internalTotals ? (
          <section className="space-y-1.5 border-b border-slate-100 py-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Chapas</span>
              <span>{formatCurrency(report.internalTotals.materials)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Ferragens</span>
              <span>{formatCurrency(report.internalTotals.hardware)}</span>
            </div>
            <div className="flex justify-between font-medium text-slate-800">
              <span>Custo de fabricação</span>
              <span>{formatCurrency(report.internalTotals.subtotal)}</span>
            </div>
            {report.internalTotals.extras > 0 ? (
              <div className="flex justify-between text-slate-600">
                <span>Serviços cobrados (montagem, frete…)</span>
                <span>{formatCurrency(report.internalTotals.extras)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-slate-600">
              <span>Lucro sobre o custo ({report.internalTotals.marginPercent}%)</span>
              <span>{formatCurrency(report.internalTotals.marginValue)}</span>
            </div>
          </section>
        ) : null}

        <section className="flex items-baseline justify-between gap-4 py-4">
          <span className="text-base font-semibold text-slate-900">{report.finalCostLabel}</span>
          <span className="text-2xl font-bold text-slate-900">
            {formatCurrency(report.finalCost)}
          </span>
        </section>

        {report.terms ? (
          <section className="mb-4 rounded-lg border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Condições</h3>
            <dl className="mt-2 space-y-1 text-sm">
              {report.terms.lines.map((line) => (
                <div key={line.label} className="flex justify-between gap-4">
                  <dt className="text-slate-500">{line.label}</dt>
                  <dd className="text-right text-slate-900">{line.value}</dd>
                </div>
              ))}
            </dl>
            {report.terms.inclusions.length > 0 ? (
              <p className="mt-3 text-xs text-slate-600">
                <strong>Incluso:</strong> {report.terms.inclusions.join(' · ')}
              </p>
            ) : null}
            {report.terms.exclusions.length > 0 ? (
              <p className="mt-1 text-xs text-slate-600">
                <strong>Não incluso:</strong> {report.terms.exclusions.join(' · ')}
              </p>
            ) : null}
          </section>
        ) : null}

        <ul className="space-y-1 pb-2 text-xs text-slate-500">
          {report.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
