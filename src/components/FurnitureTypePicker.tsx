/**
 * Tela de abertura do projeto: escolha do modelo, das medidas e do acabamento.
 *
 * O usuário escolhe um grupo (guarda-roupa, cozinha, sala, quarto), vê até 3
 * modelos com foto de referência e uma prévia 3D do que será gerado, ajusta
 * medidas e acabamento, e cria. As peças saem com as medidas exatas dos vãos.
 */
import { Suspense, lazy, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { computeAssembly, resolveStructuralThickness } from '../lib/assembly';
import { computeAssembly3D } from '../lib/assembly3d';
import { analyzeReferenceImage } from '../lib/aiReference';
import { differsFromMaterial, normalizeStyle, withMaterialColors } from '../lib/finishes';
import { structuralMaterials, withMaterial } from '../lib/materialPick';
import { readPhotoFile } from '../lib/photo';
import {
  FURNITURE_FAMILIES,
  ROLE_LABELS,
  buildTemplatePieces,
  getFamilyTypes,
  getFurnitureType,
} from '../lib/furnitureTypes';
import { validateModuleDimensions } from '../lib/validation';
import type {
  FurnitureFamilyId,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  Material,
  ModuleDimensions,
} from '../types';
import { StylePicker } from './editor/StylePicker';
import { HelpButton } from './HelpDialog';

const ModelPreview3D = lazy(() => import('./ModelPreview3D'));

export interface ProjectSetup {
  projectName: string;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  materialId: string;
  generatePieces: boolean;
  style: FurnitureStyle;
  /** Ao adicionar módulo: quantos módulos iguais criar (para preencher um vão). */
  repeat?: number;
}

interface FurnitureTypePickerProps {
  /** A tela está adicionando um módulo a um projeto que já existe. */
  addingModule?: boolean;
  /** Aviso junto do botão de criar (ex.: quantos projetos do teste grátis restam). */
  createNote?: string;
  /** Monta a estrutura exata do desenho enviado (por grade), em vez de escolher um modelo pronto. */
  onBuildFromDrawing?: (imageDataUrl: string) => void;
  materials: Material[];
  initialProjectName: string;
  initialFurnitureType: FurnitureTypeId;
  initialModule: ModuleDimensions;
  initialMaterialId: string;
  initialStyle?: FurnitureStyle;
  canCancel: boolean;
  onCancel: () => void;
  onConfirm: (setup: ProjectSetup) => void;
}

function parseNumberInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '') return NaN;
  return Number(normalized);
}

type PreviewTab = 'referencia' | '3d' | 'imagem';

export function FurnitureTypePicker({
  addingModule = false,
  createNote,
  onBuildFromDrawing,
  materials,
  initialProjectName,
  initialFurnitureType,
  initialModule,
  initialMaterialId,
  initialStyle,
  canCancel,
  onCancel,
  onConfirm,
}: FurnitureTypePickerProps) {
  const [projectName, setProjectName] = useState(initialProjectName);
  const [furnitureType, setFurnitureType] = useState<FurnitureTypeId>(initialFurnitureType);
  const [family, setFamily] = useState<FurnitureFamilyId>(getFurnitureType(initialFurnitureType).family);
  const [materialId, setMaterialId] = useState(initialMaterialId || materials[0]?.id || '');
  const [width, setWidth] = useState(String(initialModule.width_mm));
  const [height, setHeight] = useState(String(initialModule.height_mm));
  const [depth, setDepth] = useState(String(initialModule.depth_mm));
  const [style, setStyle] = useState<FurnitureStyle>(
    () =>
      initialStyle ??
      withMaterialColors(
        normalizeStyle(getFurnitureType(initialFurnitureType).defaultStyle),
        materials.find((item) => item.id === materialId),
      ),
  );
  // Enquanto o usuário não escolhe uma cor à mão, corpo e frentes acompanham o
  // material (quem pede MDF Branco vê o móvel branco).
  const [styleTouched, setStyleTouched] = useState(() => {
    const current = materials.find((item) => item.id === materialId);
    return Boolean(
      initialStyle &&
        (differsFromMaterial(initialStyle.structureFinish, current) || differsFromMaterial(initialStyle.frontFinish, current)),
    );
  });
  const [previewTab, setPreviewTab] = useState<PreviewTab>('referencia');
  const [errors, setErrors] = useState<string[]>([]);
  const [repeat, setRepeat] = useState('1');
  const [gap, setGap] = useState('');
  // Referência enviada pelo usuário (desenho ou foto) e o estado da análise por IA.
  const [refImage, setRefImage] = useState<string | null>(null);
  const [refBusy, setRefBusy] = useState(false);
  const [refMessage, setRefMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const material = materials.find((item) => item.id === materialId);
  const thickness = material?.thickness_mm ?? 18;

  const widthMm = parseNumberInput(width);
  const heightMm = parseNumberInput(height);
  const depthMm = parseNumberInput(depth);

  const module = useMemo<ModuleDimensions>(
    () => ({ width_mm: widthMm, height_mm: heightMm, depth_mm: depthMm }),
    [widthMm, heightMm, depthMm],
  );

  const selected = getFurnitureType(furnitureType);

  const preview = useMemo(() => {
    const check = validateModuleDimensions(module, thickness);
    if (!check.valid) return [];
    return buildTemplatePieces(furnitureType, module, thickness);
  }, [furnitureType, module, thickness]);

  // Montagem 3D da prévia: as mesmas funções do editor, com peças provisórias.
  const previewResult = useMemo(() => {
    if (preview.length === 0) return null;
    const pieces: FurniturePiece[] = preview.map((piece, index) => ({
      ...withMaterial(piece, materials, materialId),
      id: `preview-${index}`,
    }));
    const assembly = computeAssembly(pieces, module, materials, {
      thicknessMm: resolveStructuralThickness(pieces, materials, thickness),
      layout: selected.layout,
    });
    return { assembly3d: computeAssembly3D(assembly, pieces), warnings: assembly.warnings };
  }, [preview, module, materials, materialId, thickness, selected.layout]);

  const addedDividers = (preview.find((piece) => piece.role === 'divisoria')?.quantity ?? 0) - selected.dividers;
  const totalPieces = preview.reduce((sum, piece) => sum + piece.quantity, 0);
  const familyTypes = getFamilyTypes(family);

  function handleSelectFamily(next: FurnitureFamilyId) {
    // Trocar de aba só FILTRA os modelos daquele ambiente. O modelo escolhido e
    // as medidas digitadas continuam até o usuário clicar em outro modelo — assim
    // ninguém perde a seleção só por espiar outra aba.
    setFamily(next);
  }

  function handleSelectType(id: FurnitureTypeId) {
    const definition = getFurnitureType(id);
    setFurnitureType(id);
    setWidth(String(definition.defaultModule.width_mm));
    setHeight(String(definition.defaultModule.height_mm));
    setDepth(String(definition.defaultModule.depth_mm));
    // Puxador, base e LED seguem o modelo; as cores, o material orçado — ou as que
    // o usuário já escolheu à mão.
    const colored = withMaterialColors(normalizeStyle(definition.defaultStyle), material);
    setStyle((current) =>
      styleTouched
        ? {
            ...colored,
            structureFinish: current.structureFinish,
            frontFinish: [colored.frontFinish, current.frontFinish].includes('espelho') ? colored.frontFinish : current.frontFinish,
          }
        : colored,
    );
    setPreviewTab('referencia');
    setErrors([]);
  }

  function handleSelectMaterial(id: string) {
    setMaterialId(id);
    if (styleTouched) return;
    const picked = materials.find((item) => item.id === id);
    setStyle((current) => withMaterialColors(current, picked));
  }

  async function handleReferenceFile(file: File | undefined) {
    if (!file) return;
    setRefMessage(null);
    setRefBusy(true);
    try {
      const photo = await readPhotoFile(file);
      setRefImage(photo.url);
      setPreviewTab('imagem');
      const suggestion = await analyzeReferenceImage(photo.url);
      const definition = getFurnitureType(suggestion.furnitureType);
      setFurnitureType(suggestion.furnitureType);
      setFamily(definition.family);
      setWidth(String(suggestion.module.width_mm));
      setHeight(String(suggestion.module.height_mm));
      setDepth(String(suggestion.module.depth_mm));
      setStyle(suggestion.style);
      setStyleTouched(true);
      if (projectName.trim() === '') setProjectName(suggestion.name);
      setErrors([]);
      setRefMessage({
        ok: true,
        text: `Sugestão: ${definition.name}, ${suggestion.module.width_mm}×${suggestion.module.height_mm}×${suggestion.module.depth_mm} mm. ${suggestion.summary} Confira e ajuste abaixo.`,
      });
    } catch (error) {
      setRefMessage({ ok: false, text: error instanceof Error ? error.message : 'Não foi possível analisar a imagem.' });
    } finally {
      setRefBusy(false);
    }
  }

  function handleStyleChange(patch: Partial<FurnitureStyle>) {
    setStyle((current) => ({ ...current, ...patch }));
    if (patch.structureFinish || patch.frontFinish) setStyleTouched(true);
    // Mexeu no acabamento: o que interessa agora é ver o 3D, não a foto.
    setPreviewTab('3d');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const collected: string[] = [];
    if (projectName.trim().length === 0) collected.push('Dê um nome ao projeto.');
    if (!materialId) collected.push('Selecione o material estrutural.');
    collected.push(...validateModuleDimensions(module, thickness).errors);

    if (collected.length > 0) {
      setErrors(collected);
      return;
    }

    onConfirm({
      projectName: projectName.trim(),
      furnitureType,
      module,
      materialId,
      generatePieces: furnitureType !== 'personalizado',
      style,
      repeat: addingModule ? Math.min(Math.max(Math.round(Number(repeat)) || 1, 1), 12) : undefined,
    });
  }

  const showsFronts = selected.doors > 0 || selected.drawers > 0 || furnitureType === 'personalizado';

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5 max-md:px-4 max-md:py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
              MP
            </div>
            <p className="text-base font-semibold text-slate-900">Novo projeto</p>
          </div>
          <div className="flex items-center gap-2">
            <HelpButton topic="modelo" className="!text-sm !px-3" />
            {canCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
            ) : null}
          </div>
        </div>
        {/* Categorias num menu superior fixo: rola para o lado no celular. */}
        <nav
          className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-6 pb-3 max-md:px-4 [&>button]:shrink-0"
          role="tablist"
          aria-label="Grupos de móveis"
        >
          {FURNITURE_FAMILIES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === family}
              onClick={() => {
                handleSelectFamily(item.id);
                document.getElementById('modelos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                item.id === family ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.name}
            </button>
          ))}
        </nav>
      </header>

      <form
        onSubmit={handleSubmit}
        className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_440px] max-md:px-4 max-md:py-5 max-lg:pb-24"
      >
        <div className="space-y-8">
          <section>
            <h1 className="text-2xl font-bold text-slate-900">O que você vai construir?</h1>
            <p className="mt-1 text-sm text-slate-500">
              Escolha o modelo. As peças saem com as medidas exatas dos vãos — depois é só ajustar e
              mostrar ao cliente.
            </p>
            <div className="mt-5">
              <label htmlFor="project-name" className="mb-1.5 block text-xs font-medium text-slate-600">
                Nome do projeto
              </label>
              <input
                id="project-name"
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                placeholder="Ex.: Guarda-roupa da Maria"
                className="w-full max-w-md rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">Tem um desenho ou foto de referência?</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Envie a imagem e a IA escolhe o modelo mais parecido, estima as medidas e sugere as cores. Você
              confere e ajusta tudo antes de criar.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label
                className={`inline-flex cursor-pointer items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700 ${
                  refBusy ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {refBusy ? 'Analisando a imagem…' : refImage ? 'Enviar outra imagem' : 'Enviar imagem'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={refBusy}
                  onChange={(event) => {
                    void handleReferenceFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
              {refImage ? (
                <img src={refImage} alt="Sua referência" className="h-12 w-16 rounded-md object-cover" />
              ) : null}
            </div>
            {refMessage ? (
              <p className={`mt-2 text-xs ${refMessage.ok ? 'text-emerald-700' : 'text-red-600'}`}>{refMessage.text}</p>
            ) : null}
            {refImage && onBuildFromDrawing ? (
              <div className="mt-3 rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-600">
                  O modelo acima é só o mais parecido. Se o seu móvel é um closet, guarda-roupa ou estante de parede a parede, a IA pode montar a estrutura exata do desenho: colunas, nichos, cabides, gavetas e portas.
                </p>
                <button
                  type="button"
                  onClick={() => onBuildFromDrawing(refImage)}
                  className="mt-2 rounded-md bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Montar a estrutura do desenho (sob medida)
                </button>
              </div>
            ) : null}
          </section>

          <section id="modelos" className="scroll-mt-36">
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {familyTypes.map((type) => {
                const active = type.id === furnitureType;
                return (
                  <li key={type.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectType(type.id)}
                      aria-pressed={active}
                      className={`group block w-full overflow-hidden rounded-2xl border-2 bg-white text-left shadow-sm transition ${
                        active ? 'border-slate-900 shadow-md' : 'border-transparent hover:border-slate-300'
                      }`}
                    >
                      {type.reference ? (
                        <img
                          src={type.reference}
                          alt={`Referência: ${type.name}`}
                          loading="lazy"
                          className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-100 text-4xl">
                          {type.icon}
                        </div>
                      )}
                      <div className="p-4">
                        <p className="text-sm font-semibold text-slate-900">{type.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{type.description}</p>
                        {type.id !== 'personalizado' ? (
                          <p className="mt-2 text-xs font-medium text-slate-400">
                            {type.defaultModule.width_mm} × {type.defaultModule.height_mm} ×{' '}
                            {type.defaultModule.depth_mm} mm
                          </p>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-slate-400">
              As fotos são de referência, para inspirar o estilo. O móvel gerado segue as suas
              medidas e o acabamento que você escolher.
            </p>
          </section>

          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Acabamento</h2>
            <p className="mb-4 text-xs text-slate-500">
              As cores acompanham o material escolhido em “Medidas”. Trocar aqui muda só a aparência no
              3D e nas imagens, não o orçamento.
            </p>
            <StylePicker style={style} onChange={handleStyleChange} hasFronts={showsFronts} />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="flex gap-1 border-b border-slate-100 p-2">
              {(
                [
                  ['referencia', 'Referência'],
                  ['imagem', 'Sua imagem'],
                  ['3d', 'Prévia 3D'],
                ] as const
              )
                .filter(([id]) => id !== 'imagem' || refImage)
                .map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreviewTab(id)}
                  disabled={id === 'referencia' && !selected.reference}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                    previewTab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="aspect-[4/3] w-full bg-slate-100">
              {previewTab === 'imagem' && refImage ? (
                <img src={refImage} alt="Sua referência" className="h-full w-full object-contain" />
              ) : previewTab === 'referencia' && selected.reference ? (
                <img src={selected.reference} alt={selected.name} className="h-full w-full object-cover" />
              ) : previewResult ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">
                      Montando a prévia 3D…
                    </div>
                  }
                >
                  <ModelPreview3D assembly3d={previewResult.assembly3d} style={style} furnitureType={furnitureType} />
                </Suspense>
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-500">
                  {furnitureType === 'personalizado'
                    ? 'No personalizado você adiciona cada peça depois.'
                    : 'Ajuste as medidas para ver a prévia.'}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Medidas · {selected.name}</h2>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {(
                [
                  ['Largura', width, setWidth],
                  ['Altura', height, setHeight],
                  ['Profund.', depth, setDepth],
                ] as const
              ).map(([label, value, setter]) => (
                <div key={label}>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{label} (mm)</label>
                  <input
                    inputMode="decimal"
                    value={value}
                    onChange={(event) => setter(event.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
                  />
                </div>
              ))}
            </div>

            {addingModule ? (
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-medium text-slate-700">Preencher um vão com módulos iguais</p>
                <div className="mt-2 flex flex-wrap items-end gap-3">
                  <label>
                    Vão total (mm)
                    <input
                      inputMode="decimal"
                      value={gap}
                      onChange={(event) => {
                        const value = event.target.value;
                        setGap(value);
                        const total = parseNumberInput(value);
                        const current = parseNumberInput(width);
                        if (total > 0 && current > 0) {
                          // Quantos módulos de até a largura atual cabem, e a largura que fecha o vão.
                          const count = Math.max(Math.ceil(total / current), 1);
                          setRepeat(String(count));
                          setWidth(String(Math.floor(total / count)));
                        }
                      }}
                      placeholder="Ex.: 3200"
                      className="mt-0.5 block w-28 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                    />
                  </label>
                  <label>
                    Quantidade de módulos
                    <input
                      inputMode="numeric"
                      value={repeat}
                      onChange={(event) => setRepeat(event.target.value)}
                      className="mt-0.5 block w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-slate-500">
                  Digite o vão e a largura máxima de cada módulo (campo Largura): o sistema calcula a quantidade e ajusta a largura.
                </p>
              </div>
            ) : null}

            <label className="mb-1 mt-3 block text-xs font-medium text-slate-600">Material estrutural</label>
            <select
              value={materialId}
              onChange={(event) => handleSelectMaterial(event.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
            >
              {structuralMaterials(materials, materialId).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.thickness_mm}mm)
                </option>
              ))}
            </select>

            {previewResult && (addedDividers > 0 || previewResult.warnings.length > 0) ? (
              <ul className="mt-3 space-y-1 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                {addedDividers > 0 ? (
                  <li>
                    Incluímos {addedDividers} divisória{addedDividers > 1 ? 's' : ''} para a prateleira não envergar nesta largura.
                  </li>
                ) : null}
                {previewResult.warnings.map((warning, index) => (
                  <li key={index}>{warning.message}</li>
                ))}
              </ul>
            ) : null}

            {preview.length > 0 ? (
              <details className="mt-4 rounded-lg bg-slate-50 px-3 py-2">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                  Lista de corte · {totalPieces} peças
                </summary>
                <ul className="mt-2 space-y-1 text-xs">
                  {preview.map((piece) => (
                    <li
                      key={`${piece.role}-${piece.name}`}
                      className="flex justify-between gap-3 border-b border-slate-100 py-1 last:border-0"
                    >
                      <span className="text-slate-700">
                        {ROLE_LABELS[piece.role]}
                        {piece.quantity > 1 ? ` ×${piece.quantity}` : ''}
                      </span>
                      <span className="shrink-0 text-slate-500">
                        {piece.width_mm}×{piece.height_mm}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>

          {errors.length > 0 ? (
            <ul className="space-y-1 rounded-md bg-red-50 p-3 text-xs text-red-700">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : null}

          {createNote ? <p className="text-center text-xs text-slate-500">{createNote}</p> : null}
          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 max-lg:fixed max-lg:inset-x-4 max-lg:bottom-4 max-lg:z-20 max-lg:w-auto max-lg:shadow-lg"
          >
            {furnitureType === 'personalizado' ? 'Começar vazio' : 'Criar projeto'}
          </button>
        </aside>
      </form>
    </div>
  );
}
