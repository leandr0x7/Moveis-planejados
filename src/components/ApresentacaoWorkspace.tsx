/**
 * O que o cliente vê: os ambientes (passo "Ambiente") e a proposta (passo
 * "Proposta"), com a entrega — apresentar na tela, baixar o PDF ou publicar o
 * link.
 *
 * Todas as saídas consomem as mesmas fontes: `computeAssembly` para a
 * geometria e `calculateQuote` (via `buildReport`) para os valores. Não existe
 * caminho em que a imagem mostre um móvel e o orçamento cobre outro.
 */
import { Suspense, lazy, useMemo, useState } from 'react';
import { generateProposalText } from '../lib/ai';
import { describeFurnitureForAi } from '../lib/aiRender';
import { computeAssembly3D } from '../lib/assembly3d';
import { publishPresentation, setSharePortfolio } from '../lib/projectStorage';
import { buildReport } from '../lib/report';
import type { BusinessInfo, ReportAudience } from '../lib/report';
import { downloadReportPdf } from '../lib/reportPdf';
import { useSlideExporter } from '../hooks/useSlideExporter';
import type { ClientRecord } from '../lib/clientStore';
import { ClientResponsesList } from './ProposalResponse';
import { TermsForm } from './TermsForm';
import { isDefaultTerms } from '../lib/terms';
import type { CommercialTerms } from '../lib/terms';
import { ReportView } from './ReportView';
import type {
  AmbientePhoto,
  AmbienteScene,
  AssemblyResult,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  Hardware,
  HardwareSelection,
  Material,
  ModuleDimensions,
  QuoteExtra,
  RoomTypeId,
} from '../types';

const AmbienteEditor = lazy(() => import('./AmbienteEditor'));
const SlideShow = lazy(() => import('./SlideShow'));

export type PresentationView = 'ambiente' | 'proposta';

export interface ApresentacaoWorkspaceProps {
  view: PresentationView;
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  materials: Material[];
  hardwareSelections: HardwareSelection[];
  hardwareCatalog: Hardware[];
  furnitureType: FurnitureTypeId;
  style: FurnitureStyle;
  module: ModuleDimensions;
  projectName: string;
  profitMarginPercent: number;
  extras: QuoteExtra[];
  showItemPrices: boolean;
  business: BusinessInfo | null;
  /** Do plano do usuário: leva "gerado com o sistema" na proposta. */
  watermark: boolean;
  intro: string;
  onChangeIntro: (value: string) => void;
  terms: CommercialTerms;
  onChangeTerms: (terms: CommercialTerms) => void;
  /** Projeto com vários módulos: resumo do conjunto para a capa da proposta. */
  moduleSummary: { typeName: string; label: string } | null;
  /** Para mostrar as respostas do cliente ao link publicado. */
  projectId: string | null;
  /** Clientes cadastrados, para completar o nome e ligar o projeto ao cadastro. */
  clients: ClientRecord[];
  onPickClient: (clientId: string | null) => void;
  scenes: AmbienteScene[];
  clientName: string;
  onChangeClientName: (value: string) => void;
  /**
   * Salva o projeto e devolve o id. Publicar sempre salva antes: o link tem que
   * apontar para um projeto que existe, e o snapshot tem que corresponder ao
   * que ficou gravado.
   */
  onPersistProject: (() => Promise<string>) | null;
  onOpenBusinessSettings: () => void;
  onAddScene: (photo: AmbientePhoto) => void;
  onAddRoomScene: (type: RoomTypeId) => void;
  onUpdateScene: (
    id: string,
    patch: Partial<AmbienteScene>,
    label: string,
    coalesceKey?: string,
  ) => void;
  onRemoveScene: (id: string) => void;
  onReorderScene: (id: string, direction: -1 | 1) => void;
}

const secondaryButton =
  'rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export function ApresentacaoWorkspace({
  view,
  assembly,
  pieces,
  materials,
  hardwareSelections,
  hardwareCatalog,
  furnitureType,
  style,
  module,
  projectName,
  profitMarginPercent,
  extras,
  showItemPrices,
  business,
  watermark,
  intro,
  onChangeIntro,
  terms,
  onChangeTerms,
  moduleSummary,
  projectId,
  clients,
  onPickClient,
  scenes,
  clientName,
  onChangeClientName,
  onPersistProject,
  onOpenBusinessSettings,
  onAddScene,
  onAddRoomScene,
  onUpdateScene,
  onRemoveScene,
  onReorderScene,
}: ApresentacaoWorkspaceProps) {
  const [audience, setAudience] = useState<ReportAudience>('cliente');
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [portfolioMessage, setPortfolioMessage] = useState<string | null>(null);
  const [introBusy, setIntroBusy] = useState(false);
  const [introSource, setIntroSource] = useState<'ia' | 'modelo' | null>(null);

  const assembly3d = useMemo(() => computeAssembly3D(assembly, pieces), [assembly, pieces]);
  const { element: exporterElement, captureAll, busy } = useSlideExporter({
    assembly3d,
    style,
    furnitureType,
  });

  const furnitureDescription = useMemo(
    () => describeFurnitureForAi({ furnitureType, module, style, pieces }),
    [furnitureType, module, style, pieces],
  );

  /** O 3D do ambiente como imagem, ignorando a imagem de IA (que parte dele). */
  async function captureSceneBase(scene: AmbienteScene): Promise<string | null> {
    const slides = await captureAll([scene], { ignoreAi: true });
    return slides[0]?.imageDataUrl ?? null;
  }

  const cleanClientName = clientName.trim() === '' ? null : clientName.trim();
  const cleanIntro = intro.trim() === '' ? null : intro.trim();

  function reportFor(target: ReportAudience) {
    return buildReport({
      audience: target,
      projectName,
      clientName: cleanClientName,
      furnitureType,
      module,
      pieces,
      materials,
      hardwareSelections,
      hardwareCatalog,
      profitMarginPercent,
      extras,
      showItemPrices,
      business,
      watermark,
      intro: cleanIntro,
      terms: isDefaultTerms(terms) ? null : terms,
      furnitureTypeName: moduleSummary?.typeName,
      moduleLabel: moduleSummary?.label,
    });
  }

  const report = reportFor(audience);

  const presentable = scenes.filter((scene) => scene.photo || scene.room);

  /**
   * O relatório publicado é SEMPRE o do cliente, independente da aba aberta na
   * tela. Publicar o que estivesse selecionado seria um jeito silencioso de
   * mandar custo de compra e lucro para uma URL pública.
   */
  async function handlePublish() {
    if (!onPersistProject) return;
    setError(null);
    setShareUrl(null);
    try {
      setStatus('Salvando o projeto…');
      const savedProjectId = await onPersistProject();

      setStatus('Gerando as imagens da apresentação…');
      const slides = await captureAll(scenes);

      setStatus('Publicando…');
      const clientReport = audience === 'cliente' ? report : reportFor('cliente');
      const result = await publishPresentation({
        projectId: savedProjectId,
        report: clientReport,
        slides: slides.map((slide) => ({
          title: slide.title,
          note: slide.note,
          imageDataUrl: slide.imageDataUrl,
          widthPx: slide.widthPx,
          heightPx: slide.heightPx,
        })),
        clientName: clientReport.clientName,
        expiresInDays: null,
      });

      setShareUrl(result.url);
      setStatus(null);
    } catch (cause) {
      setStatus(null);
      setError(cause instanceof Error ? cause.message : 'Não foi possível publicar.');
    }
  }

  async function handleDownloadPdf() {
    setError(null);
    try {
      setStatus(
        presentable.length > 0
          ? `Gerando ${presentable.length} imagem(ns) de ambiente…`
          : 'Gerando PDF…',
      );
      const slides = await captureAll(scenes);
      const first = slides[0];
      downloadReportPdf({
        report,
        slides,
        coverImageDataUrl: first ? first.imageDataUrl : null,
        coverAspect: first ? first.heightPx / first.widthPx : undefined,
      });
      setStatus(null);
    } catch (cause) {
      setStatus(null);
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o PDF.');
    }
  }

  async function handleGenerateIntro() {
    setIntroBusy(true);
    setError(null);
    try {
      const clientReport = reportFor('cliente');
      const highlight = (label: string) =>
        clientReport.highlights.find((item) => item.label === label)?.value ?? '';
      const result = await generateProposalText({
        projectName,
        clientName: cleanClientName,
        furnitureTypeName: clientReport.furnitureTypeName,
        moduleLabel: clientReport.moduleLabel,
        composition: highlight('Composição'),
        materialName: highlight('Material'),
        businessName: business?.name ? business.name : null,
        sceneTitles: presentable.map((scene) => scene.title),
      });
      onChangeIntro(result.text);
      setIntroSource(result.source);
    } finally {
      setIntroBusy(false);
    }
  }

  const working = busy || status !== null;

  if (view === 'ambiente') {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 max-md:h-auto">
        {exporterElement}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            Coloque o móvel na foto do cliente ou em um cenário 3D pronto (sala, cozinha…).
          </p>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            disabled={presentable.length === 0}
            className={secondaryButton}
          >
            Apresentar em tela cheia
          </button>
        </div>
        <div className="min-h-0 flex-1 max-md:flex-none">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-400">
                Carregando editor de ambientes…
              </div>
            }
          >
            <AmbienteEditor
              assembly={assembly}
              pieces={pieces}
              style={style}
              furnitureType={furnitureType}
              scenes={scenes}
              activeSceneId={activeSceneId}
              onSelectScene={setActiveSceneId}
              onAddScene={onAddScene}
              onAddRoomScene={onAddRoomScene}
              onUpdateScene={onUpdateScene}
              onRemoveScene={onRemoveScene}
              onReorderScene={onReorderScene}
              furnitureDescription={furnitureDescription}
              onCaptureScene={captureSceneBase}
            />
          </Suspense>
        </div>

        {presenting ? (
          <Suspense fallback={null}>
            <SlideShow
              scenes={scenes}
              assembly={assembly}
              pieces={pieces}
              style={style}
              furnitureType={furnitureType}
              projectName={projectName}
              onClose={() => setPresenting(false)}
            />
          </Suspense>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 max-md:h-auto">
      {exporterElement}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Cliente
          <input
            value={clientName}
            list="clientes-cadastrados"
            onChange={(event) => {
              onChangeClientName(event.target.value);
              const typed = event.target.value.trim().toLowerCase();
              onPickClient(clients.find((client) => client.name.toLowerCase() === typed)?.id ?? null);
            }}
            placeholder="nome do cliente"
            className="w-48 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <datalist id="clientes-cadastrados">
            {clients.map((client) => (
              <option key={client.id} value={client.name} />
            ))}
          </datalist>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPresenting(true)}
            disabled={presentable.length === 0}
            className={secondaryButton}
          >
            Apresentar
          </button>
          <button type="button" onClick={handleDownloadPdf} disabled={working} className={secondaryButton}>
            {working ? 'Gerando…' : 'Baixar PDF'}
          </button>
          {onPersistProject ? (
            <button
              type="button"
              onClick={handlePublish}
              disabled={working}
              title="Gera um link público com as imagens e o orçamento do cliente"
              className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Publicar link para o cliente
            </button>
          ) : null}
        </div>
      </div>

      {status ? <p className="rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-700">{status}</p> : null}
      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {shareUrl ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <span className="font-medium">Link do cliente:</span>
          <a href={shareUrl} target="_blank" rel="noreferrer" className="truncate underline">
            {shareUrl}
          </a>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(shareUrl)}
            className="rounded border border-emerald-300 px-2 py-0.5 font-medium transition hover:bg-emerald-100"
          >
            copiar
          </button>
          <label className="flex items-center gap-1.5" title="Mostra a imagem e o nome do trabalho (sem preço) no seu portfólio público">
            <input
              type="checkbox"
              onChange={(event) => {
                const token = shareUrl.split('/').pop() ?? '';
                setPortfolioMessage(null);
                void setSharePortfolio(token, event.target.checked).catch((cause: unknown) => {
                  event.target.checked = !event.target.checked;
                  setPortfolioMessage(cause instanceof Error ? cause.message : 'Não foi possível atualizar.');
                });
              }}
              className="accent-emerald-700"
            />
            Mostrar no meu portfólio
          </label>
          {portfolioMessage ? <span className="text-red-600">{portfolioMessage}</span> : null}
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_320px] max-md:flex-none">
        <ReportView report={report} audience={audience} onChangeAudience={setAudience} />

        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto max-md:overflow-visible">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">Texto de abertura</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Um parágrafo no topo da proposta. Gere com IA e ajuste como quiser.
            </p>
            <textarea
              value={intro}
              onChange={(event) => {
                onChangeIntro(event.target.value);
                setIntroSource(null);
              }}
              rows={7}
              placeholder="Ex.: Olá, Maria! Preparamos o projeto do seu armário…"
              className="mt-2 w-full resize-none rounded-md border border-slate-300 px-2.5 py-2 text-sm"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleGenerateIntro}
                disabled={introBusy}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {introBusy ? 'Escrevendo…' : intro.trim() ? 'Escrever de novo com IA' : 'Escrever com IA'}
              </button>
              {intro.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    onChangeIntro('');
                    setIntroSource(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Limpar
                </button>
              ) : null}
            </div>
            {introSource === 'modelo' ? (
              <p className="mt-2 text-xs text-amber-700">
                A IA não respondeu; usei um texto-modelo. Edite à vontade.
              </p>
            ) : null}
          </section>

          <ClientResponsesList projectId={projectId} />

          <TermsForm terms={terms} onChange={onChangeTerms} total={report.finalCost} />

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">Assinatura</h3>
            {business ? (
              <p className="mt-1 text-sm text-slate-600">
                {business.name}
                {business.phone ? ` · ${business.phone}` : ''}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                A proposta ainda não tem o seu nome (ou o da marcenaria).
              </p>
            )}
            <button
              type="button"
              onClick={onOpenBusinessSettings}
              className="mt-2 text-xs font-medium text-slate-600 underline hover:text-slate-900"
            >
              {business ? 'Editar dados' : 'Preencher meus dados'}
            </button>
          </section>
        </aside>
      </div>

      {presenting ? (
        <Suspense fallback={null}>
          <SlideShow
            scenes={scenes}
            assembly={assembly}
            pieces={pieces}
            style={style}
            furnitureType={furnitureType}
            projectName={projectName}
            onClose={() => setPresenting(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

export default ApresentacaoWorkspace;
