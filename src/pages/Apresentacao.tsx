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
import { buildReportPdf, pdfFileName } from '../lib/reportPdf';
import { reportSubtitle } from '../lib/report';
import { ClientResponseForm } from '../components/ProposalResponse';
import {
  ReportFacts,
  ReportNotes,
  ReportSections,
  ReportSummary,
  ReportTermsCard,
  ReportTotal,
} from '../components/ReportBlocks';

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
      buildReportPdf({ report, slides }).save(pdfFileName(report));
    } catch (cause) {
      setPdfError(cause instanceof Error ? cause.message : 'Não foi possível gerar o PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 py-7 text-white">
        <div className="mx-auto max-w-4xl space-y-4 px-4 sm:px-6">
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm text-slate-300">
            <p className="font-semibold">{report.business?.name ? report.business.name : 'Proposta de móvel planejado'}</p>
            {report.business && (report.business.phone || report.business.city) ? (
              <p>{[report.business.phone, report.business.city].filter(Boolean).join(' · ')}</p>
            ) : null}
          </div>
          <div>
            <h1 className="text-3xl font-bold max-sm:text-2xl">{snapshot.projectName}</h1>
            <p className="mt-1 text-sm text-slate-300">{reportSubtitle(report)}</p>
          </div>
          <ReportFacts report={report} />
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-6 sm:px-6">
        {snapshot.slides.length > 0 && slide ? (
          <section>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="relative">
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  className="w-full"
                  style={{ aspectRatio: `${slide.widthPx} / ${slide.heightPx}` }}
                />
                <span className="absolute bottom-2 right-2 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white">
                  Imagem ilustrativa · cor final conforme o material
                </span>
              </div>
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
          <p className="whitespace-pre-line text-base leading-relaxed text-slate-700 max-sm:text-sm">{report.intro}</p>
        ) : null}

        {/* O que é e quanto custa, antes da lista de peças. */}
        <div className="grid items-start gap-5 md:grid-cols-[3fr_2fr]">
          <ReportSummary report={report} />
          <section className="rounded-xl bg-slate-900 p-5 text-white">
            <ReportTotal report={report} />
            <a
              href="#resposta"
              className="mt-4 block rounded-md bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Aprovar ou pedir ajuste
            </a>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={pdfBusy}
              className="mt-2 w-full rounded-md border border-slate-500 px-4 py-2.5 text-sm font-semibold transition hover:bg-slate-800 disabled:opacity-60"
            >
              {pdfBusy ? 'Gerando PDF…' : 'Baixar proposta em PDF'}
            </button>
            {pdfError ? <p className="mt-2 text-xs text-red-300">{pdfError}</p> : null}
          </section>
        </div>

        <ReportSections report={report} />
        <ReportTermsCard report={report} />
        <ReportNotes report={report} />
        {token ? <ClientResponseForm token={token} defaultName={snapshot.clientName ?? ''} /> : null}

        {report.watermark ? (
          <p className="mt-6 text-center text-xs text-slate-400">Proposta gerada com Móveis Planejados</p>
        ) : null}
      </main>
    </div>
  );
}

export default Apresentacao;
