/**
 * A página que o cliente abre: `/p/:token`.
 *
 * Sem login, sem WebGL e sem cálculo: os slides são imagens já compostas e o
 * relatório é o snapshot aprovado. Abre em qualquer celular, e continua
 * mostrando o que foi combinado mesmo que o projeto mude depois.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { isPresentationSnapshot, isValidShareToken } from '../lib/presentation';
import type { PresentationSnapshot } from '../lib/presentation';
import { fetchPresentation } from '../lib/projectStorage';
import { urlToDataUrl } from '../lib/photo';
import { buildReportPdf } from '../lib/reportPdf';
import { formatCurrency, formatDate } from '../lib/format';
import { ClientResponseForm } from '../components/ProposalResponse';

type LoadState =
  | { status: 'carregando' }
  | { status: 'ok'; snapshot: PresentationSnapshot }
  | { status: 'erro'; message: string };

export function Apresentacao() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<LoadState>({ status: 'carregando' });
  const [slideIndex, setSlideIndex] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!token || !isValidShareToken(token)) {
        setState({ status: 'erro', message: 'Link inválido.' });
        return;
      }
      try {
        const snapshot = await fetchPresentation(token);
        if (cancelled) return;
        if (!snapshot || !isPresentationSnapshot(snapshot)) {
          setState({
            status: 'erro',
            message: 'Esta apresentação não está mais disponível. Peça um link novo.',
          });
          return;
        }
        setState({ status: 'ok', snapshot });
      } catch (cause) {
        if (cancelled) return;
        setState({
          status: 'erro',
          message: cause instanceof Error ? cause.message : 'Não foi possível abrir a apresentação.',
        });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state.status === 'carregando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">
        Abrindo apresentação…
      </div>
    );
  }

  if (state.status === 'erro') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="max-w-sm text-center">
          <p className="text-base font-semibold text-slate-800">Apresentação indisponível</p>
          <p className="mt-2 text-sm text-slate-500">{state.message}</p>
        </div>
      </div>
    );
  }

  const { snapshot } = state;
  const { report } = snapshot;
  const slide = snapshot.slides[slideIndex];

  async function handleDownloadPdf() {
    setPdfBusy(true);
    setPdfError(null);
    try {
      // O jsPDF precisa dos bytes da imagem, não da URL.
      const slides = await Promise.all(
        snapshot.slides.map(async (item) => ({
          title: item.title,
          note: item.note,
          imageDataUrl: await urlToDataUrl(item.imageUrl),
          widthPx: item.widthPx,
          heightPx: item.heightPx,
        })),
      );
      const first = slides[0];
      buildReportPdf({
        report,
        slides,
        coverImageDataUrl: first ? first.imageDataUrl : null,
        coverAspect: first ? first.heightPx / first.widthPx : undefined,
      }).save('proposta.pdf');
    } catch (cause) {
      setPdfError(cause instanceof Error ? cause.message : 'Não foi possível gerar o PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 px-6 py-6 text-white">
        <div className="mx-auto max-w-3xl">
          <p className="text-xs uppercase tracking-wide text-slate-400">
            {report.business?.name ? report.business.name : 'Proposta de móvel planejado'}
          </p>
          <h1 className="mt-1 text-2xl font-bold">{snapshot.projectName}</h1>
          <p className="mt-1 text-sm text-slate-300">
            {snapshot.furnitureTypeName} · {snapshot.moduleLabel}
            {snapshot.clientName ? ` · ${snapshot.clientName}` : ''}
          </p>
          {report.business && (report.business.phone || report.business.city) ? (
            <p className="mt-1 text-xs text-slate-400">
              {[report.business.phone, report.business.city].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6">
        {snapshot.slides.length > 0 && slide ? (
          <section className="mt-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <img
                src={slide.imageUrl}
                alt={slide.title}
                className="w-full"
                style={{ aspectRatio: `${slide.widthPx} / ${slide.heightPx}` }}
              />
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{slide.title}</p>
                  {slide.note ? <p className="text-xs text-slate-500">{slide.note}</p> : null}
                </div>
                <p className="shrink-0 text-xs text-slate-400">
                  {slideIndex + 1} / {snapshot.slides.length}
                </p>
              </div>
            </div>

            {snapshot.slides.length > 1 ? (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {snapshot.slides.map((item, index) => (
                  <button
                    key={item.imageUrl}
                    type="button"
                    onClick={() => setSlideIndex(index)}
                    className={`shrink-0 overflow-hidden rounded-lg border-2 transition ${
                      index === slideIndex ? 'border-slate-900' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={item.imageUrl} alt={item.title} className="h-16 w-24 object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {report.intro ? (
          <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{report.intro}</p>
          </section>
        ) : null}

        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <dl className="grid grid-cols-2 gap-4">
            {report.highlights.map((highlight) => (
              <div key={highlight.label}>
                <dt className="text-xs text-slate-500">{highlight.label}</dt>
                <dd className="text-sm font-medium text-slate-800">{highlight.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {report.sections.map((section) => (
          <section
            key={section.id}
            className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-slate-800">{section.title}</h2>
            {section.hint ? <p className="mt-0.5 text-xs text-slate-500">{section.hint}</p> : null}
            {section.rows.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">—</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {section.rows.map((row, index) => (
                  <li
                    key={`${section.id}-${index}`}
                    className="flex items-baseline justify-between gap-3 py-2 text-sm"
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

        <section className="mt-6 rounded-xl bg-slate-900 px-5 py-6 text-white shadow-sm">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm font-medium text-slate-300">{report.finalCostLabel}</span>
            <span className="text-3xl font-bold">{formatCurrency(report.finalCost)}</span>
          </div>
          {report.validUntil ? (
            <p className="mt-2 text-xs text-slate-400">
              Proposta válida até {formatDate(report.validUntil)}.
            </p>
          ) : null}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={pdfBusy}
            className="mt-4 w-full rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-200 disabled:opacity-60"
          >
            {pdfBusy ? 'Gerando PDF…' : 'Baixar proposta em PDF'}
          </button>
          {pdfError ? <p className="mt-2 text-xs text-red-300">{pdfError}</p> : null}
        </section>

        {report.terms ? (
          <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Condições</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              {report.terms.lines.map((line) => (
                <div key={line.label} className="flex justify-between gap-4">
                  <dt className="text-slate-500">{line.label}</dt>
                  <dd className="text-right text-slate-900">{line.value}</dd>
                </div>
              ))}
            </dl>
            {report.terms.inclusions.length > 0 ? (
              <div className="mt-3 text-xs text-slate-600">
                <p className="font-semibold">Incluso no valor</p>
                <ul className="mt-0.5 list-disc pl-4">
                  {report.terms.inclusions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {report.terms.exclusions.length > 0 ? (
              <div className="mt-2 text-xs text-slate-600">
                <p className="font-semibold">Não incluso</p>
                <ul className="mt-0.5 list-disc pl-4">
                  {report.terms.exclusions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}

        <ul className="mt-5 space-y-1 text-xs text-slate-500">
          {report.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
        {token ? <ClientResponseForm token={token} defaultName={snapshot.clientName ?? ''} /> : null}

        {report.watermark ? (
          <p className="mt-6 text-center text-xs text-slate-400">Proposta gerada com Móveis Planejados</p>
        ) : null}
      </main>
    </div>
  );
}

export default Apresentacao;
