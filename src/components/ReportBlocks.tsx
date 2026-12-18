/**
 * Partes da proposta, usadas tanto na prévia do marceneiro (`ReportView`)
 * quanto na página do cliente (`/p/:token`): as duas mostram a mesma coisa.
 */
import { paymentLine } from '../lib/report';
import type { ReportModel, ReportSection } from '../lib/report';
import { formatCurrency, formatDate } from '../lib/format';

const card = 'rounded-xl border border-slate-200 bg-white p-5 max-sm:p-4';
const cell = 'py-2 pl-3 text-right whitespace-nowrap max-sm:hidden';

/** Cliente e datas, lado a lado. */
export function ReportFacts({ report }: { report: ReportModel }) {
  const facts = [
    ['Cliente', report.clientName],
    ['Emitido em', formatDate(report.generatedAt)],
    ['Válido até', report.validUntil ? formatDate(report.validUntil) : null],
  ].filter(([, value]) => value);
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-slate-400">{label}</dt>
          <dd className="text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportSummary({ report }: { report: ReportModel }) {
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-slate-900">Resumo</h2>
      <dl className="mt-2 divide-y divide-slate-100 text-sm">
        {report.highlights.map((item, index) => (
          <div key={`${item.label}-${index}`} className="grid grid-cols-[2fr_3fr] gap-4 py-2">
            <dt className="text-slate-500">{item.label}</dt>
            <dd className="font-medium text-slate-900">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SectionCard({ section, showSubtotal }: { section: ReportSection; showSubtotal: boolean }) {
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-slate-900">{section.title}</h2>
      {section.hint ? <p className="mt-0.5 text-xs text-slate-500">{section.hint}</p> : null}
      {section.rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400">Nada listado nesta seção.</p>
      ) : (
        // Larguras fixas: as colunas ficam alinhadas de uma seção para a outra.
        <table className="mt-3 w-full text-sm sm:table-fixed">
          <thead className="border-b border-slate-200 text-xs text-slate-500 max-sm:sr-only">
            <tr>
              <th className="pb-1.5 text-left font-medium">Item</th>
              <th className={`pb-1.5 pl-3 text-left font-medium ${section.showMoney ? 'w-[24%]' : 'w-[32%]'}`}>{section.detailLabel ?? 'Detalhe'}</th>
              <th className={`pb-1.5 pl-3 text-right font-medium ${section.showMoney ? 'w-[13%]' : 'w-[34%]'}`}>Qtd.</th>
              {section.showMoney ? (
                <>
                  <th className="w-[17%] pb-1.5 pl-3 text-right font-medium">Unitário</th>
                  <th className="w-[17%] pb-1.5 pl-3 text-right font-medium">Total</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {section.rows.map((row, index) => (
              <tr key={`${row.label}-${index}`} className="align-baseline">
                <td className="py-2 text-slate-900">
                  {row.label}
                  {/* No celular só sobram nome e total; o resto desce para baixo do nome. */}
                  <span className="block text-xs text-slate-500 sm:hidden">
                    {[row.detail, /^\d+$/.test(row.quantity) ? `${row.quantity} un.` : row.quantity].filter(Boolean).join(' · ')}
                  </span>
                </td>
                <td className="py-2 pl-3 text-slate-500 max-sm:hidden">{row.detail}</td>
                <td className={`${cell} text-slate-700`}>{row.quantity}</td>
                {section.showMoney ? (
                  <>
                    <td className={`${cell} text-slate-500`}>
                      {row.unitValue === null ? '—' : formatCurrency(row.unitValue)}
                    </td>
                    <td className="py-2 pl-3 text-right font-medium whitespace-nowrap text-slate-900">
                      {row.totalValue === null ? '—' : formatCurrency(row.totalValue)}
                    </td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {showSubtotal && section.showMoney && section.total !== null ? (
        <p className="mt-1 flex justify-between border-t border-slate-200 pt-2 text-sm">
          <span className="text-slate-500">Subtotal</span>
          <span className="font-semibold text-slate-900">{formatCurrency(section.total)}</span>
        </p>
      ) : null}
    </section>
  );
}

export function ReportSections({ report }: { report: ReportModel }) {
  // Com uma seção só, o subtotal repetiria o total logo abaixo.
  const showSubtotal = report.sections.filter((section) => section.showMoney && section.total !== null).length > 1;
  return (
    <>
      {report.sections.map((section) => (
        <SectionCard key={section.id} section={section} showSubtotal={showSubtotal} />
      ))}
    </>
  );
}

export function ReportTotal({ report }: { report: ReportModel }) {
  const payment = paymentLine(report);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-sm font-medium">{report.finalCostLabel}</span>
        <span className="text-2xl font-bold whitespace-nowrap">{formatCurrency(report.finalCost)}</span>
      </div>
      {payment ? <p className="mt-1 text-xs opacity-70">{payment}</p> : null}
    </div>
  );
}

export function ReportTermsCard({ report }: { report: ReportModel }) {
  const { terms } = report;
  if (!terms) return null;
  const lists = [
    ['Incluso no valor', terms.inclusions],
    ['Não incluso', terms.exclusions],
  ] as const;
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-slate-900">Condições</h2>
      <dl className="mt-2 divide-y divide-slate-100 text-sm">
        {terms.lines.map((line) => (
          <div key={line.label} className="grid grid-cols-[2fr_3fr] gap-4 py-2">
            <dt className="text-slate-500">{line.label}</dt>
            <dd className="text-slate-900">{line.value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {lists.map(([title, items]) =>
          items.length > 0 ? (
            <div key={title} className="mt-3 text-sm text-slate-700">
              <p className="font-medium text-slate-900">{title}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </div>
    </section>
  );
}

export function ReportNotes({ report }: { report: ReportModel }) {
  return (
    <ul className="space-y-1 text-xs text-slate-500">
      {report.notes.map((note) => (
        <li key={note}>· {note}</li>
      ))}
    </ul>
  );
}
