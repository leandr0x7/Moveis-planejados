/**
 * Relatório na tela, com alternância entre a versão interna e a do cliente.
 *
 * A versão exibida é a MESMA que vai para o PDF e para o link — o botão de
 * alternar troca a audiência do modelo, não a formatação, então não existe a
 * possibilidade de mandar ao cliente algo diferente do que apareceu aqui.
 */
import { reportSubtitle } from '../lib/report';
import type { ReportAudience, ReportModel } from '../lib/report';
import { formatCurrency } from '../lib/format';
import { ReportFacts, ReportNotes, ReportSections, ReportSummary, ReportTermsCard, ReportTotal } from './ReportBlocks';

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

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50 p-5 max-sm:p-3">
        <header className="space-y-3 rounded-xl bg-slate-900 p-5 text-white">
          <div>
            <h2 className="text-xl font-bold">{report.projectName}</h2>
            <p className="mt-0.5 text-sm text-slate-300">{reportSubtitle(report)}</p>
          </div>
          <ReportFacts report={report} />
        </header>
        {report.watermark ? (
          <p className="text-xs text-slate-500">
            Esta proposta leva "gerado com Móveis Planejados" no rodapé — some no plano Empresarial.
          </p>
        ) : null}

        {report.intro ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{report.intro}</p>
        ) : null}

        <ReportSummary report={report} />
        <ReportSections report={report} />

        {report.internalTotals ? (
          <section className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-5 text-sm">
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

        <section className="rounded-xl bg-slate-900 p-5 text-white">
          <ReportTotal report={report} />
        </section>
        <ReportTermsCard report={report} />
        <ReportNotes report={report} />
      </div>
    </div>
  );
}
