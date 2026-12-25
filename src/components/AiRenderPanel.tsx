/**
 * Painel "Imagem realista com IA": transforma o 3D (ou a foto do cliente com o
 * móvel) em uma imagem de catálogo, para o cliente ver o projeto como ele vai
 * ficar — e não como uma maquete.
 *
 * A IA parte do que o marceneiro montou (medidas, portas, acabamento) e só
 * refina luz, materiais e cenário; mas pode errar detalhes pequenos. Por isso
 * o resultado é uma proposta que o usuário aprova ("Usar no slide"), o 3D
 * original continua guardado, e a tela avisa para conferir antes de enviar.
 */
import { useState } from 'react';
import {
  AiRenderError,
  RENDER_STYLE_OPTIONS,
  isAiRenderAvailable,
  requestRealisticRender,
} from '../lib/aiRender';
import type { RenderMode, RenderStyleId } from '../lib/aiRender';
import { resizeDataUrl } from '../lib/photo';
import type { AmbienteScene, RoomTypeId } from '../types';

interface AiRenderPanelProps {
  scene: AmbienteScene;
  /** `cena`: cenário 3D pronto. `foto`: foto do cliente. */
  sceneKind: 'cena' | 'foto';
  furnitureDescription: string;
  roomType?: RoomTypeId;
  onUpdateScene: (
    id: string,
    patch: Partial<AmbienteScene>,
    label: string,
    coalesceKey?: string,
  ) => void;
  /** Renderiza o 3D do ambiente (sem a imagem de IA) e devolve o JPEG. */
  onCaptureBase: (scene: AmbienteScene) => Promise<string | null>;
}

type PhotoBase = 'composto' | 'so_foto';

const EXAMPLE = [
  { src: '/exemplos/quarto-3d.jpg', label: 'Seu 3D', alt: 'Quarto montado no 3D do sistema' },
  { src: '/exemplos/quarto-ia.jpg', label: 'Com IA', alt: 'O mesmo quarto depois da IA, como uma foto real' },
];

/** Antes e depois: lado a lado; ampliado em tela estreita, um embaixo do outro. */
function ExamplePair({ large = false }: { large?: boolean }) {
  return (
    <span className={`grid w-full ${large ? 'max-w-7xl gap-3 md:grid-cols-2' : 'grid-cols-2 gap-1.5'}`}>
      {EXAMPLE.map((item, index) => (
        <span key={item.src} className="relative block overflow-hidden rounded-md">
          <img
            src={item.src}
            alt={item.alt}
            loading="lazy"
            className={`w-full object-cover ${large ? 'aspect-video' : 'aspect-[4/3]'}`}
          />
          <span
            className={`absolute left-1 top-1 rounded-full px-2 py-0.5 font-semibold text-white ${
              large ? 'text-sm' : 'text-[10px]'
            } ${index ? 'bg-violet-600' : 'bg-slate-900/80'}`}
          >
            {item.label}
          </span>
        </span>
      ))}
    </span>
  );
}

export function AiRenderPanel({
  scene,
  sceneKind,
  furnitureDescription,
  roomType,
  onUpdateScene,
  onCaptureBase,
}: AiRenderPanelProps) {
  const [style, setStyle] = useState<RenderStyleId>('claro');
  const [note, setNote] = useState('');
  const [photoBase, setPhotoBase] = useState<PhotoBase>('composto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showExample, setShowExample] = useState(false);

  const available = isAiRenderAvailable();
  const result = scene.aiImage ?? null;

  async function handleGenerate() {
    setBusy(true);
    setError(null);
    try {
      let mode: RenderMode;
      let image: string | null;

      if (sceneKind === 'cena') {
        mode = 'cena';
        image = await onCaptureBase(scene);
      } else if (photoBase === 'composto') {
        mode = 'foto';
        image = await onCaptureBase(scene);
      } else {
        mode = 'desenho';
        image = scene.photo?.url ?? null;
      }
      if (!image) throw new AiRenderError('Não consegui preparar a imagem de partida.', 'base');

      const response = await requestRealisticRender({
        mode,
        style,
        image,
        furniture: furnitureDescription,
        room: roomType,
        note,
      });

      // A IA devolve PNG grande; JPEG a 2000px é o que cabe no slide e no PDF.
      const jpeg = await resizeDataUrl(response.imageDataUrl, 2000, 0.9);
      onUpdateScene(
        scene.id,
        {
          aiImage: {
            url: jpeg.dataUrl,
            storagePath: null,
            use: true,
            style,
            createdAt: new Date().toISOString(),
          },
        },
        'imagem realista com IA',
      );
      setRemaining(response.remaining);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível gerar a imagem.');
    } finally {
      setBusy(false);
    }
  }

  function setUse(use: boolean) {
    if (!result) return;
    onUpdateScene(
      scene.id,
      { aiImage: { ...result, use } },
      use ? 'usar imagem de IA' : 'voltar ao 3D',
      `ambiente:${scene.id}:ia-uso`,
    );
  }

  return (
    <section className="space-y-3 border-t border-slate-100 pt-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Imagem realista (IA)
        </h3>
        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
          novo
        </span>
      </div>
      <p className="text-xs text-slate-500">
        A IA transforma este ambiente numa imagem de catálogo, mantendo o seu móvel como projetado
        {sceneKind === 'cena' ? ' e o ângulo que está na tela agora' : ''}.
      </p>

      {!result ? (
        <button
          type="button"
          onClick={() => setShowExample(true)}
          className="block w-full rounded-lg border border-slate-200 p-1.5 text-left transition hover:border-violet-400"
        >
          <ExamplePair />
          <span className="mt-1.5 block text-center text-[11px] font-medium text-violet-700">
            Veja um exemplo. Toque para ampliar
          </span>
        </button>
      ) : null}

      {!available ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          A IA precisa de conta: entre com o seu login. No modo local ela fica desligada.
        </p>
      ) : null}

      {sceneKind === 'foto' ? (
        <div className="space-y-1.5 text-xs text-slate-600">
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`base-${scene.id}`}
              checked={photoBase === 'composto'}
              onChange={() => setPhotoBase('composto')}
              className="mt-0.5 accent-slate-900"
            />
            <span>
              <span className="font-medium text-slate-800">Foto + meu móvel calibrado</span>
              <span className="block text-slate-500">Mais fiel: a IA só integra luz e sombra.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`base-${scene.id}`}
              checked={photoBase === 'so_foto'}
              onChange={() => setPhotoBase('so_foto')}
              className="mt-0.5 accent-slate-900"
            />
            <span>
              <span className="font-medium text-slate-800">Só a foto ou desenho</span>
              <span className="block text-slate-500">
                A IA escolhe onde colocar o móvel. Use a observação abaixo para orientar.
              </span>
            </span>
          </label>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1.5">
        {RENDER_STYLE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setStyle(option.id)}
            title={option.hint}
            aria-pressed={style === option.id}
            className={`rounded-md border px-2 py-1.5 text-xs font-medium transition ${
              style === option.id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-600 hover:border-slate-400'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <textarea
        value={note}
        maxLength={240}
        rows={2}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Observação opcional. Ex.: piso de madeira clara, cortina de linho."
        className="w-full resize-none rounded-md border border-slate-300 px-2 py-1.5 text-xs"
      />

      <button
        type="button"
        onClick={() => void handleGenerate()}
        disabled={busy || !available}
        className="w-full rounded-md bg-violet-600 py-2 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
      >
        {busy ? 'Gerando… leva até 1 minuto' : result ? 'Gerar outra imagem' : 'Gerar imagem realista'}
      </button>

      {remaining !== null ? (
        <p className="text-center text-xs text-slate-400">
          Você ainda pode gerar {remaining} imagem(ns).
        </p>
      ) : null}
      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

      {result ? (
        <div className="space-y-2 rounded-lg border border-slate-200 p-2">
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="relative block w-full overflow-hidden rounded-md"
            aria-label="Ampliar a imagem gerada"
          >
            <img src={result.url} alt="Imagem realista gerada por IA" className="w-full object-cover" />
            <span className="absolute bottom-1.5 right-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white">
              Imagem ilustrativa
            </span>
          </button>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={result.use}
              onChange={(event) => setUse(event.target.checked)}
              className="accent-slate-900"
            />
            Usar no slide, no PDF e no link do cliente
          </label>
          <p className="text-[11px] leading-snug text-slate-400">
            A IA pode mudar pequenos detalhes e a tonalidade da cor. É imagem ilustrativa: a cor final
            segue o material orçado. Confira o móvel (portas, gavetas, puxadores) antes de enviar ao
            cliente. O seu 3D continua guardado.
          </p>
          <button
            type="button"
            onClick={() => onUpdateScene(scene.id, { aiImage: null }, 'remover imagem de IA')}
            className="text-xs font-medium text-red-500 hover:text-red-700"
          >
            Remover imagem de IA
          </button>
        </div>
      ) : null}

      {showExample ? (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-slate-950/90 p-4 sm:p-6"
          onClick={() => setShowExample(false)}
          role="presentation"
        >
          <ExamplePair large />
          <p className="max-w-2xl text-center text-sm text-slate-200">
            Você monta o ambiente em 3D e a IA devolve como se fosse uma foto: luzes acesas, sol, tecidos e madeira de
            verdade. O ângulo e o móvel são os do seu projeto.
          </p>
          <button
            type="button"
            autoFocus
            className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {zoomed && result ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6"
          onClick={() => setZoomed(false)}
          role="presentation"
        >
          <img
            src={result.url}
            alt="Imagem realista gerada por IA, ampliada"
            className="max-h-full max-w-full rounded-lg shadow-2xl"
          />
        </div>
      ) : null}
    </section>
  );
}
