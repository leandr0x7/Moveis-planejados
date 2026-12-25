/**
 * O estúdio: dono do estado do projeto e da navegação entre as telas.
 *
 * Telas:
 *   - início     `HomeScreen`, com os projetos salvos e "Novo projeto";
 *   - abertura   `FurnitureTypePicker`, tipo de móvel e medidas do módulo;
 *   - editor     quatro passos, em ordem de trabalho:
 *       1. Montar    peças + móvel em 3D/2D          (`PiecesPanel`)
 *       2. Preços    quanto cobrar por cada item     (`PricingStep`)
 *       3. Ambiente  o móvel na foto ou no cenário 3D (`ApresentacaoWorkspace`)
 *       4. Proposta  texto, PDF e link do cliente     (`ApresentacaoWorkspace`)
 *
 * Toda alteração estrutural passa por `commit`, do `useHistoryState`, o que
 * torna qualquer ação reversível por Ctrl+Z / botão Desfazer — inclusive os
 * ajustes dos ambientes e dos preços.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearManualPositionsForPiece,
  computeAssembly,
  manuallyMovedPieceIds,
  placementKey,
  resolveStructuralThickness,
} from '../lib/assembly';
import { askConfirm } from '../lib/ask';
import { LOCAL_HARDWARE, LOCAL_MATERIALS } from '../lib/catalogData';
import { differsFromMaterial, getFinish, normalizeStyle, withMaterialColors } from '../lib/finishes';
import { loadCatalog } from '../lib/catalogStore';
import { pickDefaultMaterialId, withMaterial } from '../lib/materialPick';
import { formatCurrency } from '../lib/format';
import {
  ROLE_LABELS,
  buildTemplatePieces,
  frontSpecFor,
  getFurnitureType,
} from '../lib/furnitureTypes';
import {
  DEFAULT_CALIBRATION,
  DEFAULT_FLOOR_PLACEMENT,
  DEFAULT_LIGHTING,
} from '../lib/perspective';
import { EMPTY_BUSINESS, asBusinessInfo, loadBusinessProfile, saveBusinessProfile } from '../lib/profileStore';
import { GRATIS_SUBSCRIPTION, isProjectLimitError, loadSubscription } from '../lib/subscription';
import { PLAN_DEFS, TRIAL_PROJECTS } from '../lib/plans';
import { isSettled, listClients } from '../lib/clientStore';
import type { ImportedPiece } from '../lib/importPieces';
import { suggestHardware } from '../lib/hardwareSuggest';
import type { HardwareSuggestion } from '../lib/hardwareSuggest';
import type { ClientRecord, ProjectStage } from '../lib/clientStore';
import { DEFAULT_TERMS, isDefaultTerms } from '../lib/terms';
import { activateSlot, describeModules, flattenPieces, orderedModules } from '../lib/modules';
import { buildGrid } from '../lib/gridCabinet';
import type { GridSpec } from '../lib/gridCabinet';
import { GridEditor } from './GridEditor';
import type { GridApply } from './GridEditor';
import type { StoredModule } from '../lib/modules';
import type { CommercialTerms } from '../lib/terms';
import type { SubscriptionState } from '../lib/subscription';
import { loadProject, saveProject } from '../lib/projectStorage';
import { calculateQuote } from '../lib/quote';
import type { BusinessInfo } from '../lib/report';
import { ROOM_PRESETS, createRoomSetup } from '../lib/rooms';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { useHistoryState } from '../hooks/useHistoryState';
import { useSession } from '../hooks/useSession';
import type {
  AmbientePhoto,
  AmbienteScene,
  ComponentInput,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  Hardware,
  HardwareSelection,
  ManualPlacementMap,
  Material,
  ModuleDimensions,
  PieceRole,
  QuoteExtra,
  RoomTypeId,
} from '../types';
import { AssemblyView } from './AssemblyView';
import { FurnitureTypePicker } from './FurnitureTypePicker';
import type { ProjectSetup } from './FurnitureTypePicker';
import { HomeScreen } from './HomeScreen';
import { PieceCanvas } from './PieceCanvas';
import { HelpButton } from './HelpDialog';
import { CutPlanView } from './CutPlanView';
import { PlansDialog } from './PlansDialog';
import { SettingsDialog } from './SettingsDialog';
import type { SettingsTab } from './SettingsDialog';
import { PiecesPanel } from './editor/PiecesPanel';
import { PricingStep } from './editor/PricingStep';

// O `three` é maior que todo o resto do app: só é baixado quando o usuário
// abre a aba 3D ou os ambientes.
const Furniture3D = lazy(() => import('./Furniture3D'));
const ApresentacaoWorkspace = lazy(() => import('./ApresentacaoWorkspace'));

type Screen = 'inicio' | 'abertura' | 'editor';
type Step = 'montar' | 'precos' | 'ambiente' | 'proposta';
type CanvasTab = 'montado' | 'pecas' | '3d' | 'corte';

const STEPS: { id: Step; label: string }[] = [
  { id: 'montar', label: 'Montar' },
  { id: 'precos', label: 'Preços' },
  { id: 'ambiente', label: 'Ambiente' },
  { id: 'proposta', label: 'Proposta' },
];

const CANVAS_TABS: { id: CanvasTab; label: string }[] = [
  { id: '3d', label: '3D' },
  { id: 'montado', label: 'Montado 2D' },
  { id: 'pecas', label: 'Lista de peças' },
  { id: 'corte', label: 'Corte' },
];

/**
 * Estado versionado do projeto. Tudo que está aqui entra no histórico de
 * desfazer/refazer; o que fica fora (nome, cliente, margem, texto da proposta)
 * são preferências e textos, não estrutura do móvel.
 */
interface ProjectState {
  /** Módulo ativo: id e nome. Os outros ficam em `otherModules`. */
  moduleId: string;
  moduleName: string;
  otherModules: StoredModule[];
  /** Posição do módulo ativo na lista inteira (0 = primeiro). */
  activeSlot: number;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  structuralMaterialId: string;
  pieces: FurniturePiece[];
  /** Móvel em grade (closet): descreve colunas e células; as peças saem dela. */
  grid: GridSpec | null;
  /** `null` = automático: segue as ferragens sugeridas pelas peças até o usuário mexer nelas. */
  hardwareSelections: HardwareSelection[] | null;
  manualPositions: ManualPlacementMap;
  scenes: AmbienteScene[];
  quoteExtras: QuoteExtra[];
  /** Acabamento, puxador e detalhes: só aparência. */
  style: FurnitureStyle;
}

const INITIAL_PROJECT: ProjectState = {
  moduleId: 'm-1',
  moduleName: getFurnitureType('armario_2_portas').name,
  otherModules: [],
  activeSlot: 0,
  furnitureType: 'armario_2_portas',
  module: getFurnitureType('armario_2_portas').defaultModule,
  structuralMaterialId: '',
  pieces: [],
  grid: null,
  hardwareSelections: null,
  manualPositions: {},
  scenes: [],
  quoteExtras: [],
  style: normalizeStyle(getFurnitureType('armario_2_portas').defaultStyle),
};

const DEFAULT_PROJECT_NAME = 'Novo Projeto';

/** O módulo ativo do projeto, na forma em que fica guardado na lista de módulos. */
function storedOf(state: ProjectState): StoredModule {
  return {
    id: state.moduleId,
    name: state.moduleName,
    furnitureType: state.furnitureType,
    module: state.module,
    structuralMaterialId: state.structuralMaterialId,
    manualPositions: state.manualPositions,
    style: state.style,
    pieces: state.pieces,
    grid: state.grid,
  };
}

/** Torna `active` o módulo ativo do projeto, com os demais guardados em `others`. */
function withActive(state: ProjectState, active: StoredModule, others: StoredModule[], activeSlot: number): ProjectState {
  return {
    ...state,
    moduleId: active.id,
    moduleName: active.name,
    otherModules: others,
    activeSlot,
    furnitureType: active.furnitureType,
    module: active.module,
    structuralMaterialId: active.structuralMaterialId,
    manualPositions: active.manualPositions,
    style: active.style,
    pieces: active.pieces,
    grid: active.grid ?? null,
  };
}

function CanvasLoading({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
      {label}
    </div>
  );
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const AUTOSAVE_DELAY_MS = 1500;

/** Compara por referência: o estado do projeto é imutável, então nada mudou = mesmo objeto. */
function sameValues(a: unknown[], b: unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

export function FurnitureBuilder() {
  const [materials, setMaterials] = useState<Material[]>(LOCAL_MATERIALS);
  const [hardwareCatalog, setHardwareCatalog] = useState<Hardware[]>(LOCAL_HARDWARE);
  const [business, setBusiness] = useState<BusinessInfo>(EMPTY_BUSINESS);
  const [subscription, setSubscription] = useState<SubscriptionState>(GRATIS_SUBSCRIPTION);
  const [showPlans, setShowPlans] = useState(false);

  const {
    state: project,
    commit,
    reset,
    undo,
    redo,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
  } = useHistoryState<ProjectState>(INITIAL_PROJECT);
  const {
    moduleId,
    moduleName,
    otherModules,
    activeSlot,
    furnitureType,
    module,
    structuralMaterialId,
    pieces,
    grid,
    hardwareSelections: chosenHardware,
    manualPositions,
    scenes,
    quoteExtras,
    style,
  } = project;

  const [screen, setScreen] = useState<Screen>('inicio');
  const [step, setStep] = useState<Step>('montar');
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('3d');
  // No celular a montagem mostra um painel por vez: a lista de peças ou o desenho.
  const [mobilePane, setMobilePane] = useState<'pecas' | 'desenho'>('desenho');
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  /** De onde veio a tela de abertura: define para onde "Cancelar" volta. */
  const [openedFromEditor, setOpenedFromEditor] = useState(false);
  // A tela de abertura está criando um módulo novo (e não trocando o do projeto).
  const [addingModule, setAddingModule] = useState(false);
  // Editor de grade aberto: criando um módulo novo ou refazendo o ativo.
  const [gridEditor, setGridEditor] = useState<'add' | 'replace' | null>(null);
  // Desenho enviado na tela de novo projeto, para o editor de grade ler ao abrir.
  const [gridDrawing, setGridDrawing] = useState<string | undefined>(undefined);
  const [gridInDb, setGridInDb] = useState(false);

  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [profitMarginPercent, setProfitMarginPercent] = useState(30);
  // Marceneiro geralmente não quer expor o valor peça a peça: começa oculto.
  const [showItemPrices, setShowItemPrices] = useState(false);
  const [proposalIntro, setProposalIntro] = useState('');
  const [terms, setTerms] = useState<CommercialTerms>(DEFAULT_TERMS);
  // O projeto já tem `terms` gravado no banco (para poder apagar ao voltar ao padrão).
  const [termsInDb, setTermsInDb] = useState(false);
  const [extraInDb, setExtraInDb] = useState(false);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientInDb, setClientInDb] = useState(false);
  const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
  const [clientName, setClientName] = useState('');

  const [projectId, setProjectId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [stage, setStage] = useState<ProjectStage | null>(null);
  const { session } = useSession();

  // Tudo o que vai para o banco. `savedValues` é a última versão gravada; `null` = o que
  // está na tela agora acabou de ser aberto (ou limpo) e conta como salvo.
  const values = [
    project,
    projectName,
    clientName,
    clientId,
    profitMarginPercent,
    showItemPrices,
    proposalIntro,
    terms,
  ];
  const [savedValues, setSavedValues] = useState<unknown[] | null>(null);
  const dirty = savedValues !== null && !sameValues(values, savedValues);
  // Venda encerrada só salva no botão, para não trocar o valor combinado sem querer.
  const autosaves = isSupabaseConfigured && session !== null && !isSettled(stage);

  // Lidos depois de um `await`, quando os valores do render já ficaram velhos.
  const projectIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const failedValues = useRef<unknown[] | null>(null);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const saveNow = useRef<() => Promise<string>>(() => Promise.reject(new Error('Projeto ainda não carregado.')));

  const reloadCatalog = useCallback(async () => {
    try {
      const catalog = await loadCatalog();
      setMaterials(catalog.materials);
      setHardwareCatalog(catalog.hardware);
    } catch {
      // Mantém o catálogo que já está na tela.
    }
  }, []);

  const reloadSubscription = useCallback(() => {
    loadSubscription()
      .then(setSubscription)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void reloadCatalog();
    loadBusinessProfile()
      .then(setBusiness)
      .catch(() => undefined);
    reloadSubscription();
    // Voltando do checkout (outra aba/janela), o plano novo aparece sem recarregar.
    window.addEventListener('focus', reloadSubscription);
    return () => window.removeEventListener('focus', reloadSubscription);
  }, [reloadCatalog, reloadSubscription]);

  // Recarrega ao trocar de tela: o cliente cadastrado na tela inicial já aparece na proposta.
  useEffect(() => {
    void listClients().then(setClients);
  }, [screen]);

  // Ctrl+Z desfaz e Ctrl+Shift+Z (ou Ctrl+Y) refaz. Dentro de campos de texto
  // o atalho é deixado para o próprio navegador, que desfaz a digitação.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const materialLookup = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  // Material padrão de projeto novo: base de estrutura, não o último cadastrado.
  const defaultMaterialId = useMemo(() => pickDefaultMaterialId(materials), [materials]);

  const structuralThickness = useMemo(
    () =>
      resolveStructuralThickness(
        pieces,
        materials,
        materialLookup.get(structuralMaterialId)?.thickness_mm,
      ),
    [pieces, materials, materialLookup, structuralMaterialId],
  );

  const typeDefinition = getFurnitureType(furnitureType);
  const frontSpec = useMemo(() => frontSpecFor(typeDefinition), [typeDefinition]);

  // Móvel em grade: as posições exatas das peças saem da própria grade.
  const gridBuild = useMemo(
    () =>
      grid
        ? buildGrid({
            spec: grid,
            width_mm: module.width_mm,
            height_mm: module.height_mm,
            depth_mm: module.depth_mm,
            thickness_mm: structuralThickness,
          })
        : null,
    [grid, module, structuralThickness],
  );

  const gridRods = useMemo(
    () =>
      gridBuild?.cells
        .filter((cell) => cell.type === 'cabide')
        .map((cell) => ({ x_mm: cell.x + 15, y_mm: cell.y + 60, length_mm: cell.w - 30 })),
    [gridBuild],
  );

  const assembly = useMemo(
    () =>
      computeAssembly(pieces, module, materials, {
        thicknessMm: structuralThickness,
        manualPositions,
        fixedPositions: gridBuild?.positions,
        quietUnplaced: Boolean(gridBuild),
        layout: frontSpec.layout,
      }),
    [pieces, module, materials, structuralThickness, manualPositions, frontSpec, gridBuild],
  );

  // Corpo e frentes podem ser de chapas diferentes: cada um se compara com a sua.
  const materialOf = (roles: PieceRole[]) =>
    materialLookup.get(pieces.find((piece) => roles.includes(piece.role))?.material_id ?? structuralMaterialId);
  const bodyMaterial = materialOf(['lateral']);
  const frontMaterial = materialOf(['porta', 'gaveta_frente']);
  const hasFronts = pieces.some((piece) => piece.role === 'porta' || piece.role === 'gaveta_frente');
  const offColor = differsFromMaterial(style.structureFinish, bodyMaterial)
    ? { part: 'o corpo', finish: style.structureFinish, material: bodyMaterial }
    : hasFronts && differsFromMaterial(style.frontFinish, frontMaterial)
      ? { part: 'as frentes', finish: style.frontFinish, material: frontMaterial }
      : null;

  const movedPieceIds = useMemo(() => manuallyMovedPieceIds(manualPositions), [manualPositions]);

  // Projeto inteiro: todos os módulos na ordem, e as peças de todos juntas.
  const allModules = useMemo(
    () =>
      orderedModules(
        { id: moduleId, name: moduleName, furnitureType, module, structuralMaterialId, manualPositions, style, pieces, grid },
        otherModules,
        activeSlot,
      ),
    [moduleId, moduleName, furnitureType, module, structuralMaterialId, manualPositions, style, pieces, grid, otherModules, activeSlot],
  );
  const allPieces = useMemo(() => flattenPieces(allModules), [allModules]);
  const moduleSummary = useMemo(
    () => (allModules.length > 1 ? describeModules(allModules) : null),
    [allModules],
  );

  const hardwareSuggestions = useMemo(
    () => suggestHardware(allModules, hardwareCatalog, materials),
    [allModules, hardwareCatalog, materials],
  );
  // Ferragens entram no orçamento sozinhas, em qualquer aba, e acompanham as peças.
  // A primeira mudança manual (adicionar, remover, recalcular) congela a lista.
  const autoHardware = useMemo<HardwareSelection[]>(
    () => hardwareSuggestions.map(({ hardware_id, quantity }) => ({ hardware_id, quantity })),
    [hardwareSuggestions],
  );
  const hardwareSelections = chosenHardware ?? autoHardware;

  const quote = useMemo(
    () =>
      calculateQuote({
        pieces: allPieces,
        materials,
        hardwareSelections,
        hardwareCatalog,
        profitMarginPercent,
        extras: quoteExtras,
      }),
    [allPieces, materials, hardwareSelections, hardwareCatalog, profitMarginPercent, quoteExtras],
  );

  const unitPriceByPieceId = useMemo(
    () =>
      new Map(quote.lines.filter((line) => line.kind === 'peca').map((line) => [line.id, line.unitPrice])),
    [quote],
  );

  const businessInfo = useMemo(() => asBusinessInfo(business), [business]);

  // -------------------------------------------------------------------------
  // Início e abertura de projeto
  // -------------------------------------------------------------------------

  /** Salva o que falta antes de trocar de projeto. `false` = a pessoa preferiu ficar. */
  async function finishCurrent(): Promise<boolean> {
    await saveQueue.current;
    if (dirtyRef.current && autosaves && (await handleSaveProject(true))) return true;
    if (!dirtyRef.current) return true;
    return askConfirm({
      title: `Descartar as alterações de "${projectName}"?`,
      body: 'Elas ainda não foram salvas. Para guardar, cancele, volte ao projeto e clique em Salvar.',
      action: 'Descartar',
      danger: true,
    });
  }

  function clearProject() {
    reset(() => INITIAL_PROJECT, 'novo projeto');
    projectIdRef.current = null;
    setProjectId(null);
    setStage(null);
    setSavedValues(null);
    setProjectName(DEFAULT_PROJECT_NAME);
    setClientName('');
    setProposalIntro('');
    setTerms(DEFAULT_TERMS);
    setTermsInDb(false);
    setExtraInDb(false);
    setGridInDb(false);
    setClientId(null);
    setClientInDb(false);
    setShowItemPrices(false);
    setSelectedPieceId(null);
    setSavedAt(null);
    setSaveError(null);
  }

  async function handleNewProject() {
    if (!(await finishCurrent())) return;
    clearProject();
    setOpenedFromEditor(false);
    setScreen('abertura');
  }

  /** Guarda o módulo ativo na lista e abre o novo no seu lugar. */
  function handleConfirmAddModule(setup: ProjectSetup) {
    const thickness = materialLookup.get(setup.materialId)?.thickness_mm ?? 18;
    const name = getFurnitureType(setup.furnitureType).name;
    commit((previous) => {
      const ordered = orderedModules(storedOf(previous), previous.otherModules, previous.activeSlot);
      const sameType = ordered.filter((entry) => entry.furnitureType === setup.furnitureType).length;
      const created: StoredModule[] = Array.from({ length: Math.max(setup.repeat ?? 1, 1) }, (_, index) => ({
        id: generateId(),
        name: sameType + index > 0 ? `${name} ${sameType + index + 1}` : name,
        furnitureType: setup.furnitureType,
        module: setup.module,
        structuralMaterialId: setup.materialId,
        manualPositions: {},
        style: setup.style,
        grid: null,
        pieces: setup.generatePieces
          ? buildTemplatePieces(setup.furnitureType, setup.module, thickness).map((template) => ({
              ...withMaterial(template, materials, setup.materialId),
              id: generateId(),
            }))
          : [],
      }));
      const next = activateSlot([...ordered, ...created], ordered.length);
      return withActive(previous, next.active, next.others, next.activeSlot);
    }, `adicionar módulo ${name}`);
    setAddingModule(false);
    setSelectedPieceId(null);
    setStep('montar');
    setCanvasTab('3d');
    setScreen('editor');
  }

  function switchToSlot(slot: number, label: string) {
    commit((previous) => {
      const ordered = orderedModules(storedOf(previous), previous.otherModules, previous.activeSlot);
      const next = activateSlot(ordered, slot);
      return withActive(previous, next.active, next.others, next.activeSlot);
    }, label);
    setSelectedPieceId(null);
  }

  async function handleRemoveModule() {
    if (otherModules.length === 0) return;
    const sure = await askConfirm({
      title: `Remover o módulo "${moduleName}"?`,
      body: 'As peças dele saem junto. Dá para voltar atrás em Desfazer.',
      action: 'Remover',
      danger: true,
    });
    if (!sure) return;
    commit((previous) => {
      // Os outros seguem na ordem; o vizinho passa a ser o ativo.
      const remaining = previous.otherModules;
      const next = activateSlot(remaining, Math.min(previous.activeSlot, remaining.length - 1));
      return withActive(previous, next.active, next.others, next.activeSlot);
    }, `remover módulo ${moduleName}`);
    setSelectedPieceId(null);
  }

  function handleRenameModule(name: string) {
    commit((previous) => ({ ...previous, moduleName: name }), 'renomear módulo', 'modulo-nome');
  }

  /**
   * Aplica uma grade (closet): gera as peças e guarda a descrição. `add` cria um
   * módulo novo; `replace` refaz o módulo ativo, mantendo o preço e o material
   * das peças que continuam existindo.
   */
  function handleApplyGrid(input: GridApply) {
    // Projeto ainda vazio: a grade vira o móvel do projeto, sem deixar um módulo vazio para trás.
    const result: GridApply =
      input.mode === 'add' && pieces.length === 0 && otherModules.length === 0 && !grid ? { ...input, mode: 'replace' } : input;
    const spec: GridSpec = { ...result.spec, seed: result.spec.seed || generateId() };
    const build = buildGrid({
      spec,
      width_mm: result.module.width_mm,
      height_mm: result.module.height_mm,
      depth_mm: result.module.depth_mm,
      thickness_mm: materialLookup.get(result.materialId)?.thickness_mm ?? 18,
    });
    const makePieces = (previousPieces: FurniturePiece[]): FurniturePiece[] => {
      const before = new Map(previousPieces.map((piece) => [piece.id, piece]));
      return build.pieces.map((piece) => ({
        ...withMaterial(piece, materials, result.materialId, before.get(piece.id)?.material_id),
        unit_price: before.get(piece.id)?.unit_price ?? null,
      }));
    };
    const gridStyle = withMaterialColors(normalizeStyle({ ...result.style, decor: false }), materialLookup.get(result.materialId));

    commit((previous) => {
      if (result.mode === 'replace') {
        return {
          ...previous,
          moduleName: result.name || previous.moduleName,
          furnitureType: 'personalizado',
          module: result.module,
          structuralMaterialId: result.materialId,
          style: previous.grid ? previous.style : gridStyle,
          manualPositions: {},
          grid: spec,
          pieces: makePieces(previous.grid ? previous.pieces : []),
        };
      }
      const ordered = orderedModules(storedOf(previous), previous.otherModules, previous.activeSlot);
      const created: StoredModule = {
        id: generateId(),
        name: result.name || 'Closet',
        furnitureType: 'personalizado',
        module: result.module,
        structuralMaterialId: result.materialId,
        manualPositions: {},
        style: gridStyle,
        grid: spec,
        pieces: makePieces([]),
      };
      const next = activateSlot([...ordered, created], ordered.length);
      return withActive(previous, next.active, next.others, next.activeSlot);
    }, result.mode === 'replace' ? 'editar grade' : 'adicionar closet em grade');

    setGridEditor(null);
    setGridDrawing(undefined);
    setSelectedPieceId(null);
    setStep('montar');
    setCanvasTab('3d');
  }

  function handleConfirmSetup(setup: ProjectSetup) {
    if (addingModule) {
      handleConfirmAddModule(setup);
      return;
    }
    setProjectName(setup.projectName);

    commit((previous) => {
      if (!setup.generatePieces) {
        return {
          ...previous,
          moduleName: getFurnitureType(setup.furnitureType).name,
          furnitureType: setup.furnitureType,
          module: setup.module,
          structuralMaterialId: setup.materialId,
          style: setup.style,
          grid: null,
        };
      }

      const thickness = materialLookup.get(setup.materialId)?.thickness_mm ?? 18;
      const templates = buildTemplatePieces(setup.furnitureType, setup.module, thickness);
      return {
        ...previous,
        moduleName: getFurnitureType(setup.furnitureType).name,
        furnitureType: setup.furnitureType,
        module: setup.module,
        structuralMaterialId: setup.materialId,
        style: setup.style,
        grid: null,
        pieces: templates.map((template) => ({
          ...withMaterial(template, materials, setup.materialId),
          id: generateId(),
        })),
        manualPositions: {},
      };
    }, `gerar ${getFurnitureType(setup.furnitureType).name}`);

    setSelectedPieceId(null);
    setStep('montar');
    // Abre direto no 3D depois de gerar — era fácil gerar o móvel e ficar
    // só na planta 2D sem perceber que o volume existia.
    setCanvasTab('3d');
    setScreen('editor');
  }

  async function handleOpenProject(id: string) {
    if (!(await finishCurrent())) return;
    setSaving(true);
    setSaveError(null);
    try {
      const loaded = await loadProject(id);
      projectIdRef.current = loaded.id;
      setProjectId(loaded.id);
      setStage(loaded.stage);
      setSavedValues(null);
      setSavedAt(null);
      setProjectName(loaded.name);
      setClientName(loaded.clientName ?? '');
      setProfitMarginPercent(loaded.profitMarginPercent);
      setShowItemPrices(loaded.showItemPrices);
      setProposalIntro(loaded.proposalIntro);
      setTerms(loaded.terms ?? DEFAULT_TERMS);
      setTermsInDb(loaded.terms !== null);
      setExtraInDb(loaded.extraModules !== null);
      setGridInDb(loaded.grid !== null);
      setClientId(loaded.clientId);
      setClientInDb(loaded.clientId !== null);
      setSelectedPieceId(null);
      reset(
        () => ({
          moduleId: loaded.extraModules?.activeId ?? 'm-1',
          moduleName: loaded.extraModules?.activeName || getFurnitureType(loaded.furnitureType).name,
          otherModules: (loaded.extraModules?.others ?? []).map((entry) => ({
            ...entry,
            style: normalizeStyle(entry.style, getFurnitureType(entry.furnitureType).defaultStyle),
          })),
          activeSlot: loaded.extraModules?.activeSlot ?? 0,
          grid: loaded.grid,
          furnitureType: loaded.furnitureType,
          module: loaded.module,
          structuralMaterialId: loaded.structuralMaterialId,
          pieces: loaded.pieces,
          hardwareSelections: loaded.hardwareSelections.length > 0 ? loaded.hardwareSelections : null,
          manualPositions: loaded.manualPositions,
          scenes: loaded.scenes,
          quoteExtras: loaded.quoteExtras,
          style: normalizeStyle(loaded.style, getFurnitureType(loaded.furnitureType).defaultStyle),
        }),
        `abrir ${loaded.name}`,
      );
      setStep('montar');
      setCanvasTab('3d');
      setScreen('editor');
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Falha ao abrir o projeto.');
    } finally {
      setSaving(false);
    }
  }

  // -------------------------------------------------------------------------
  // Peças
  // -------------------------------------------------------------------------

  function handleAddPiece(candidate: ComponentInput) {
    const newPiece: FurniturePiece = { id: generateId(), ...candidate };
    commit(
      (previous) => ({ ...previous, pieces: [...previous.pieces, newPiece] }),
      `adicionar ${newPiece.name}`,
    );
    setSelectedPieceId(newPiece.id);
  }

  function handleImportPieces(rows: ImportedPiece[]) {
    const materialId = structuralMaterialId || defaultMaterialId;
    const thickness = materialLookup.get(materialId)?.thickness_mm ?? 18;
    const created: FurniturePiece[] = rows.map((row) => ({
      id: generateId(),
      name: row.name,
      role: row.role,
      width_mm: row.width_mm,
      height_mm: row.height_mm,
      depth_mm: thickness,
      material_id: materialId,
      quantity: row.quantity,
    }));
    commit((previous) => ({ ...previous, pieces: [...previous.pieces, ...created] }), `importar ${created.length} peças`);
  }

  function handleRemovePiece(id: string) {
    const removed = pieces.find((piece) => piece.id === id);
    commit(
      (previous) => ({
        ...previous,
        pieces: previous.pieces.filter((piece) => piece.id !== id),
        manualPositions: clearManualPositionsForPiece(previous.manualPositions, id),
      }),
      `remover ${removed?.name ?? 'peça'}`,
    );
    setSelectedPieceId((current) => (current === id ? null : current));
  }

  function handleDuplicatePiece(id: string) {
    const source = pieces.find((piece) => piece.id === id);
    if (!source) return;
    commit(
      (previous) => {
        const original = previous.pieces.find((piece) => piece.id === id);
        if (!original) return previous;
        return { ...previous, pieces: [...previous.pieces, { ...original, id: generateId() }] };
      },
      `duplicar ${source.name}`,
    );
  }

  /** Gira a peça 90°: largura e altura trocam de lugar. */
  function handleRotatePiece(id: string) {
    const target = pieces.find((piece) => piece.id === id);
    commit(
      (previous) => ({
        ...previous,
        pieces: previous.pieces.map((piece) =>
          piece.id === id ? { ...piece, width_mm: piece.height_mm, height_mm: piece.width_mm } : piece,
        ),
        manualPositions: clearManualPositionsForPiece(previous.manualPositions, id),
      }),
      `girar ${target?.name ?? 'peça'}`,
    );
  }

  function handleChangePieceRole(id: string, role: PieceRole) {
    const target = pieces.find((piece) => piece.id === id);
    commit(
      (previous) => ({
        ...previous,
        pieces: previous.pieces.map((piece) => (piece.id === id ? { ...piece, role } : piece)),
      }),
      `papel de ${target?.name ?? 'peça'} → ${ROLE_LABELS[role]}`,
    );
  }

  function handleChangePieceUnitPrice(id: string, price: number | null) {
    const target = allPieces.find((piece) => piece.id === id);
    commit(
      (previous) => ({
        ...previous,
        pieces: previous.pieces.map((piece) =>
          piece.id === id ? { ...piece, unit_price: price } : piece,
        ),
        otherModules: previous.otherModules.map((entry) => ({
          ...entry,
          pieces: entry.pieces.map((piece) => (piece.id === id ? { ...piece, unit_price: price } : piece)),
        })),
      }),
      `valor de ${target?.name ?? 'peça'}`,
      `preco:${id}`,
    );
  }

  function handleMovePlacement(pieceId: string, unitIndex: number, x_mm: number, y_mm: number) {
    const moved = pieces.find((piece) => piece.id === pieceId);
    const key = placementKey(pieceId, unitIndex);
    commit(
      (previous) => ({
        ...previous,
        manualPositions: {
          ...previous.manualPositions,
          [key]: { x_mm: Math.round(x_mm), y_mm: Math.round(y_mm) },
        },
      }),
      `mover ${moved?.name ?? 'peça'}`,
    );
  }

  function handleResetPlacement(pieceId: string, unitIndex: number) {
    const target = pieces.find((piece) => piece.id === pieceId);
    const key = placementKey(pieceId, unitIndex);
    commit(
      (previous) => {
        if (!(key in previous.manualPositions)) return previous;
        const next = { ...previous.manualPositions };
        delete next[key];
        return { ...previous, manualPositions: next };
      },
      `voltar ${target?.name ?? 'peça'} ao encaixe`,
    );
  }

  function handleResetPiecePlacements(pieceId: string) {
    const target = pieces.find((piece) => piece.id === pieceId);
    commit(
      (previous) => ({
        ...previous,
        manualPositions: clearManualPositionsForPiece(previous.manualPositions, pieceId),
      }),
      `voltar ${target?.name ?? 'peça'} ao encaixe`,
    );
  }

  function handleResetAllPlacements() {
    commit(
      (previous) => ({ ...previous, manualPositions: {} }),
      'restaurar posições automáticas',
    );
  }

  // -------------------------------------------------------------------------
  // Preços: ferragens, extras e margem
  // -------------------------------------------------------------------------

  function handleAddHardware(candidate: HardwareSelection) {
    const hardwareName =
      hardwareCatalog.find((item) => item.id === candidate.hardware_id)?.name ?? 'ferragem';

    commit((previous) => {
      const current = previous.hardwareSelections ?? autoHardware;
      const existingIndex = current.findIndex(
        (selection) => selection.hardware_id === candidate.hardware_id,
      );
      if (existingIndex >= 0) {
        const next = [...current];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + candidate.quantity,
        };
        return { ...previous, hardwareSelections: next };
      }
      return { ...previous, hardwareSelections: [...current, candidate] };
    }, `adicionar ${hardwareName}`);
  }

  function handleApplyHardware(suggestions: HardwareSuggestion[]) {
    commit((previous) => {
      const byId = new Map((previous.hardwareSelections ?? autoHardware).map((selection) => [selection.hardware_id, selection]));
      for (const item of suggestions) byId.set(item.hardware_id, { hardware_id: item.hardware_id, quantity: item.quantity });
      return { ...previous, hardwareSelections: [...byId.values()] };
    }, 'aplicar ferragens sugeridas');
  }

  function handleRemoveHardware(hardwareId: string) {
    const hardwareName = hardwareCatalog.find((item) => item.id === hardwareId)?.name ?? 'ferragem';
    commit(
      (previous) => ({
        ...previous,
        hardwareSelections: (previous.hardwareSelections ?? autoHardware).filter(
          (selection) => selection.hardware_id !== hardwareId,
        ),
      }),
      `remover ${hardwareName}`,
    );
  }

  function handleAddExtra(label: string, value: number) {
    commit(
      (previous) => ({
        ...previous,
        quoteExtras: [...previous.quoteExtras, { id: generateId(), label, value }],
      }),
      `adicionar ${label}`,
    );
  }

  function handleUpdateExtra(id: string, patch: Partial<Pick<QuoteExtra, 'label' | 'value'>>) {
    commit(
      (previous) => ({
        ...previous,
        quoteExtras: previous.quoteExtras.map((extra) =>
          extra.id === id ? { ...extra, ...patch } : extra,
        ),
      }),
      'editar serviço',
      `extra:${id}`,
    );
  }

  function handleRemoveExtra(id: string) {
    const label = quoteExtras.find((extra) => extra.id === id)?.label ?? 'serviço';
    commit(
      (previous) => ({
        ...previous,
        quoteExtras: previous.quoteExtras.filter((extra) => extra.id !== id),
      }),
      `remover ${label}`,
    );
  }

  function handleChangeStyle(patch: Partial<FurnitureStyle>) {
    commit((previous) => ({ ...previous, style: { ...previous.style, ...patch } }), 'acabamento', 'estilo');
  }

  function handleMarginChange(value: number) {
    // Guarda o valor digitado como está (inclusive negativo), para o aviso de
    // margem negativa aparecer em vez de ser zerado em silêncio. O cálculo trata
    // margem negativa como 0, então nada quebra; o teto de 500% é respeitado.
    if (!Number.isFinite(value)) return setProfitMarginPercent(0);
    setProfitMarginPercent(Math.min(value, 500));
  }

  // -------------------------------------------------------------------------
  // Ambientes (slides da apresentação)
  // -------------------------------------------------------------------------

  function handleAddScene(photo: AmbientePhoto) {
    const scene: AmbienteScene = {
      id: generateId(),
      title: `Ambiente ${scenes.length + 1}`,
      note: '',
      photo,
      camera: { ...DEFAULT_CALIBRATION },
      placement: { ...DEFAULT_FLOOR_PLACEMENT },
      lighting: { ...DEFAULT_LIGHTING },
    };
    commit(
      (previous) => ({ ...previous, scenes: [...previous.scenes, scene] }),
      `adicionar ${scene.title}`,
    );
  }

  function handleAddRoomScene(type: RoomTypeId) {
    const scene: AmbienteScene = {
      id: generateId(),
      title: ROOM_PRESETS[type].label,
      note: '',
      photo: null,
      camera: { ...DEFAULT_CALIBRATION },
      placement: { ...DEFAULT_FLOOR_PLACEMENT },
      lighting: { ...DEFAULT_LIGHTING },
      room: createRoomSetup(type, module),
    };
    commit(
      (previous) => ({ ...previous, scenes: [...previous.scenes, scene] }),
      `adicionar ${scene.title}`,
    );
  }

  function handleUpdateScene(
    id: string,
    patch: Partial<AmbienteScene>,
    label: string,
    coalesceKey?: string,
  ) {
    commit(
      (previous) => ({
        ...previous,
        scenes: previous.scenes.map((scene) => (scene.id === id ? { ...scene, ...patch } : scene)),
      }),
      label,
      coalesceKey,
    );
  }

  function handleRemoveScene(id: string) {
    const title = scenes.find((scene) => scene.id === id)?.title ?? 'ambiente';
    commit(
      (previous) => ({ ...previous, scenes: previous.scenes.filter((scene) => scene.id !== id) }),
      `remover ${title}`,
    );
  }

  function handleReorderScene(id: string, direction: -1 | 1) {
    commit((previous) => {
      const index = previous.scenes.findIndex((scene) => scene.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.scenes.length) return previous;
      const reordered = [...previous.scenes];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return { ...previous, scenes: reordered };
    }, 'reordenar ambientes');
  }

  // -------------------------------------------------------------------------
  // Persistência
  // -------------------------------------------------------------------------

  /** Um salvamento por vez: dois juntos criariam o projeto novo em dobro. */
  function persistProject(): Promise<string> {
    const run = saveQueue.current.then(() => saveNow.current());
    saveQueue.current = run.catch(() => undefined);
    return run;
  }

  /**
   * Salva e devolve o id do projeto. Publicar depende disso: o link do cliente
   * aponta para um projeto que precisa existir no banco.
   */
  async function writeProject(): Promise<string> {
    const savedId = await saveProject({
      projectId: projectIdRef.current,
      clientId: clientId !== null ? clientId : clientInDb ? null : undefined,
      grid: grid !== null ? grid : gridInDb ? null : undefined,
      name: projectName,
      clientName: clientName.trim() === '' ? null : clientName.trim(),
      furnitureType,
      module,
      structuralMaterialId,
      // Já corrigida: o campo aceita "-" e números fora da faixa enquanto a pessoa digita.
      profitMarginPercent: quote.budget.profitMarginPercent,
      totalCost: quote.total,
      pieces,
      extraModules:
        otherModules.length > 0
          ? { activeId: moduleId, activeName: moduleName, activeSlot, others: otherModules }
          : extraInDb
            ? null
            : undefined,
      hardwareSelections,
      manualPositions,
      scenes,
      quoteExtras,
      showItemPrices,
      proposalIntro,
      terms: !isDefaultTerms(terms) ? terms : termsInDb ? null : undefined,
      style,
    });
    setTermsInDb(!isDefaultTerms(terms));
    setExtraInDb(otherModules.length > 0);
    setClientInDb(clientId !== null);
    setGridInDb(grid !== null);

    dirtyRef.current = false;
    failedValues.current = null;
    setSavedValues(values);
    setSavedAt(new Date().toISOString());
    setSaveError(null);
    if (projectIdRef.current === null) {
      projectIdRef.current = savedId;
      setProjectId(savedId);
      // Aqui, e não no botão Salvar: publicar o link também cria projeto e gasta o teste grátis.
      reloadSubscription();
    }
    return savedId;
  }

  /** `auto`: não abre janela por cima de quem está trabalhando; só mostra o aviso. */
  async function handleSaveProject(auto = false): Promise<boolean> {
    setSaving(true);
    try {
      await persistProject();
      return true;
    } catch (cause) {
      failedValues.current = values;
      const limit = cause instanceof Error && isProjectLimitError(cause);
      if (limit && !auto) setShowPlans(true);
      setSaveError(
        limit
          ? subscription.plan === 'gratis'
            ? 'Seu teste grátis acabou (3 projetos). Assine um plano para salvar novos projetos.'
            : `Seu plano ${PLAN_DEFS[subscription.plan].name} chegou no limite de projetos salvos. Apague um projeto ou assine um plano com mais espaço.`
          : cause instanceof Error && /fetch|network|load failed/i.test(cause.message)
            ? 'Sem conexão: as últimas alterações ainda não foram salvas. Vamos tentar de novo quando a internet voltar.'
            : `Não foi possível salvar.${cause instanceof Error ? ` ${cause.message}` : ''}`,
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    saveNow.current = writeProject;
    dirtyRef.current = dirty;
  });

  // Projeto recém-aberto: o que está na tela vira a referência do que está salvo.
  useEffect(() => {
    if (savedValues === null) setSavedValues(values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedValues]);

  // Salva sozinho pouco depois da última alteração; projeto recém-criado e saída do editor, na hora.
  // Se falhou, só tenta de novo quando algo mudar, a internet voltar ou no botão.
  useEffect(() => {
    if (!dirty || !autosaves || saving || screen === 'abertura') return undefined;
    if (failedValues.current && sameValues(failedValues.current, values)) {
      const retry = () => void handleSaveProject(true);
      window.addEventListener('online', retry);
      return () => window.removeEventListener('online', retry);
    }
    const timer = window.setTimeout(
      () => void handleSaveProject(true),
      projectId !== null && screen === 'editor' ? AUTOSAVE_DELAY_MS : 0,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...values, dirty, autosaves, saving, screen, projectId]);

  // Fechar a aba com alteração pendente: o navegador pergunta antes.
  useEffect(() => {
    if (!dirty || !isSupabaseConfigured) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function handleSaveBusiness(next: BusinessInfo) {
    await saveBusinessProfile(next);
    setBusiness(next);
  }

  // -------------------------------------------------------------------------
  // Telas
  // -------------------------------------------------------------------------

  const settingsDialog =
    settingsTab !== null ? (
      <SettingsDialog
        initialTab={settingsTab}
        materials={materials}
        hardware={hardwareCatalog}
        business={business}
        showTeamTab={subscription.plan === 'empresarial'}
        onSaveBusiness={handleSaveBusiness}
        onCatalogChanged={() => void reloadCatalog()}
        onClose={() => setSettingsTab(null)}
      />
    ) : null;

  const plansDialog = showPlans ? (
    <PlansDialog
      subscription={subscription}
      onClose={() => setShowPlans(false)}
      onChanged={() => {
        reloadSubscription();
        setShowPlans(false);
      }}
    />
  ) : null;

  if (screen === 'inicio') {
    return (
      <>
        <HomeScreen
          draftName={pieces.length > 0 || projectId ? projectName : null}
          onContinueDraft={() => setScreen('editor')}
          onNew={() => void handleNewProject()}
          onOpen={(id) => void handleOpenProject(id)}
          onOpenSettings={setSettingsTab}
          onOpenPlans={() => setShowPlans(true)}
          subscription={subscription}
          materials={materials}
          hardware={hardwareCatalog}
          onLimit={() => setShowPlans(true)}
          onDuplicated={reloadSubscription}
          onRenamed={(id, name) => {
            if (id !== projectIdRef.current) return;
            setProjectName(name);
            // O nome novo já está no banco; não conta como alteração pendente.
            if (!dirty) setSavedValues(null);
          }}
          onDeleted={(id) => {
            // O projeto aberto na memória não existe mais: sem isto, salvar daria erro.
            if (id === projectIdRef.current) clearProject();
          }}
          onStageChanged={(id, next) => {
            if (id === projectIdRef.current) setStage(next);
          }}
          savedAt={savedAt}
          draftUnsaved={dirty && isSupabaseConfigured}
          notice={saveError}
        />
        {settingsDialog}
        {plansDialog}
      </>
    );
  }

  if (screen === 'abertura') {
    return (
      <FurnitureTypePicker
        addingModule={addingModule}
        onBuildFromDrawing={(imageUrl) => {
          setGridDrawing(imageUrl);
          setAddingModule(false);
          setGridEditor('add');
          setStep('montar');
          setScreen('editor');
        }}
        materials={materials}
        initialProjectName={projectName}
        initialFurnitureType={furnitureType}
        initialModule={module}
        initialMaterialId={structuralMaterialId || defaultMaterialId}
        initialStyle={openedFromEditor ? style : undefined}
        createNote={
          projectId !== null || addingModule || openedFromEditor || !session || subscription.plan !== 'gratis' || subscription.trialUsed === null
            ? undefined
            : subscription.trialUsed < TRIAL_PROJECTS
              ? `Este será o projeto ${subscription.trialUsed + 1} de ${TRIAL_PROJECTS} do seu teste grátis.`
              : 'Seu teste grátis acabou: dá para montar este projeto, mas não para salvar.'
        }
        canCancel
        onCancel={() => {
          setAddingModule(false);
          setScreen(openedFromEditor ? 'editor' : 'inicio');
        }}
        onConfirm={handleConfirmSetup}
      />
    );
  }

  const stepIndex = STEPS.findIndex((item) => item.id === step);

  return (
    <div className="flex h-screen w-full flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-slate-200 bg-white px-5 py-2.5 max-md:px-3">
        <div className="flex min-w-0 items-center gap-3 max-md:w-full">
          <button
            type="button"
            onClick={() => setScreen('inicio')}
            title="Voltar aos projetos"
            aria-label="Voltar aos projetos"
            className="rounded-md px-2 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            ←<span className="max-md:hidden"> Projetos</span>
          </button>
          <div className="min-w-0">
            <input
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              aria-label="Nome do projeto"
              className="w-full max-w-[16rem] border-none bg-transparent text-base font-semibold text-slate-900 outline-none focus:underline"
            />
            <p className="truncate text-xs text-slate-500">
              {typeDefinition.name} · {Math.round(module.width_mm)}×{Math.round(module.height_mm)}×
              {Math.round(module.depth_mm)}mm
            </p>
          </div>
        </div>

        <nav
          aria-label="Passos do projeto"
          className="flex items-center gap-1 max-md:order-last max-md:grid max-md:w-full max-md:grid-cols-4"
        >
          {STEPS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              aria-current={step === item.id ? 'step' : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition max-md:justify-center max-md:gap-1 max-md:px-1 max-md:text-xs ${
                step === item.id
                  ? 'bg-slate-900 text-white'
                  : index < stepIndex
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] max-[380px]:hidden ${
                  step === item.id ? 'bg-white text-slate-900' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {index + 1}
              </span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 max-md:-mx-3 max-md:w-[calc(100%+1.5rem)] max-md:overflow-x-auto max-md:px-3 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Desfazer"
            title={canUndo ? `Desfazer: ${undoLabel} (Ctrl+Z)` : 'Nada para desfazer'}
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          >
            ↶<span className="max-md:hidden"> Desfazer</span>
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Refazer"
            title={canRedo ? `Refazer: ${redoLabel} (Ctrl+Shift+Z)` : 'Nada para refazer'}
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          >
            ↷<span className="max-md:hidden"> Refazer</span>
          </button>
          {isSupabaseConfigured ? (
            <button
              type="button"
              onClick={() => void handleSaveProject()}
              disabled={saving}
              title={
                savedAt
                  ? `Salvo às ${new Date(savedAt).toLocaleTimeString('pt-BR')}`
                  : autosaves
                    ? 'O projeto é salvo sozinho a cada alteração'
                    : undefined
              }
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                dirty && (!autosaves || saveError)
                  ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              {saving || (dirty && autosaves && !saveError)
                ? 'Salvando…'
                : dirty
                  ? 'Não salvo · Salvar'
                  : projectId
                    ? 'Salvo ✓'
                    : 'Salvar'}
            </button>
          ) : null}
          <HelpButton topic={step} />
          <button
            type="button"
            onClick={() => setShowPlans(true)}
            title="Ver e assinar planos"
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            {subscription.plan === 'gratis'
              ? subscription.trialUsed === null
                ? 'Teste grátis'
                : `Teste grátis: ${Math.min(subscription.trialUsed, TRIAL_PROJECTS)} de ${TRIAL_PROJECTS} usados`
              : PLAN_DEFS[subscription.plan].name}
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('materiais')}
            title="Materiais, ferragens e seus dados"
            aria-label="Configurações"
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            ⚙<span className="max-md:hidden"> Configurações</span>
          </button>
        </div>
      </header>

      {saveError ? (
        <p className="border-b border-red-200 bg-red-50 px-5 py-1.5 text-xs text-red-700">{saveError}</p>
      ) : null}

      {dirty && isSettled(stage) ? (
        <p className="border-b border-amber-200 bg-amber-50 px-5 py-1.5 text-xs text-amber-800 max-md:px-3">
          Este projeto está como {stage}, por isso não salva sozinho. Se você salvar, o valor passa a ser{' '}
          {formatCurrency(quote.total)}.
        </p>
      ) : null}

      {offColor && step !== 'precos' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-5 py-1.5 text-xs text-amber-800 max-md:px-3">
          <span>
            As imagens mostram {offColor.part} em {getFinish(offColor.finish).name}, mas o orçamento usa {offColor.material?.name}.
          </span>
          <button
            type="button"
            onClick={() => handleChangeStyle(withMaterialColors({ frontFinish: style.frontFinish }, bodyMaterial, frontMaterial))}
            className="font-semibold underline"
          >
            Usar a cor do material
          </button>
        </div>
      ) : null}

      {step === 'montar' ? (
        <div className="flex min-h-0 flex-1 overflow-hidden max-md:flex-col">
          <div className="flex shrink-0 gap-1 border-b border-slate-200 bg-white p-2 md:hidden" role="tablist" aria-label="Painel">
            {(
              [
                ['desenho', 'Desenho 3D / 2D'],
                ['pecas', `Peças (${pieces.length}) e acabamento`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mobilePane === id}
                onClick={() => setMobilePane(id)}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold ${
                  mobilePane === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className={`${mobilePane === 'pecas' ? 'flex' : 'hidden'} min-h-0 md:flex max-md:flex-1 max-md:[&>aside]:w-full max-md:[&>aside]:flex-1 max-md:[&>aside]:border-r-0`}
          >
          <PiecesPanel
            pieces={pieces}
            materials={materials}
            module={module}
            frontSpec={frontSpec}
            style={style}
            hasFronts={typeDefinition.doors > 0 || typeDefinition.drawers > 0 || furnitureType === 'personalizado'}
            onChangeStyle={handleChangeStyle}
            structuralThickness={structuralThickness}
            defaultMaterialId={structuralMaterialId || defaultMaterialId}
            selectedPieceId={selectedPieceId}
            warnings={assembly.warnings}
            movedPieceIds={movedPieceIds}
            unitPriceByPieceId={unitPriceByPieceId}
            onSelect={setSelectedPieceId}
            onAdd={handleAddPiece}
            onImportPieces={handleImportPieces}
            onRemove={handleRemovePiece}
            onDuplicate={handleDuplicatePiece}
            onRotate={handleRotatePiece}
            onChangeRole={handleChangePieceRole}
            onResetPiecePlacements={handleResetPiecePlacements}
            onResetAllPlacements={handleResetAllPlacements}
          />
          </div>

          <main
            className={`${mobilePane === 'desenho' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col gap-3 p-4 md:flex max-md:p-3`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {allModules.map((entry, index) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => (index === activeSlot ? undefined : switchToSlot(index, `abrir módulo ${entry.name}`))}
                  aria-pressed={index === activeSlot}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    index === activeSlot
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {entry.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setAddingModule(true);
                  setOpenedFromEditor(true);
                  setScreen('abertura');
                }}
                title="Adicionar outro móvel a este projeto (ex.: mais um balcão da cozinha)"
                className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-medium text-slate-600 hover:border-slate-500"
              >
                + Módulo
              </button>
              <button
                type="button"
                onClick={() => setGridEditor('add')}
                title="Closet, estante ou guarda-roupa de parede a parede, montado por colunas"
                className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-medium text-slate-600 hover:border-slate-500"
              >
                + Closet sob medida
              </button>
              {grid ? (
                <button
                  type="button"
                  onClick={() => setGridEditor('replace')}
                  className="rounded-full bg-sky-600 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Editar grade
                </button>
              ) : null}
              {allModules.length > 1 ? (
                <>
                  <input
                    value={moduleName}
                    onChange={(event) => handleRenameModule(event.target.value)}
                    aria-label="Nome do módulo"
                    className="ml-2 w-40 rounded-md border border-slate-200 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveModule}
                    className="text-xs font-medium text-red-500 hover:text-red-700"
                  >
                    Remover módulo
                  </button>
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 max-md:gap-2">
              <div className="flex gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 max-md:w-full">
                {CANVAS_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCanvasTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition max-md:flex-1 ${
                      canvasTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setOpenedFromEditor(true);
                    setScreen('abertura');
                  }}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Trocar móvel ou medidas
                </button>
                <button
                  type="button"
                  onClick={() => setStep('precos')}
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                  title="Definir os valores"
                >
                  {formatCurrency(quote.total)} · Definir preços →
                </button>
              </div>
            </div>

            <div className="relative min-h-0 flex-1">
              <div className="absolute inset-0">
                {canvasTab === 'montado' ? (
                  <AssemblyView
                    assembly={assembly}
                    pieces={pieces}
                    materials={materials}
                    selectedPieceId={selectedPieceId}
                    onSelectPiece={setSelectedPieceId}
                    onMovePlacement={handleMovePlacement}
                    onResetPlacement={handleResetPlacement}
                    onResetAllPlacements={handleResetAllPlacements}
                  />
                ) : null}

                {canvasTab === '3d' ? (
                  <Suspense fallback={<CanvasLoading label="Carregando visualização 3D…" />}>
                    <Furniture3D
                      assembly={assembly}
                      pieces={pieces}
                      style={style}
                      furnitureType={furnitureType}
                      selectedPieceId={selectedPieceId}
                      onSelectPiece={setSelectedPieceId}
                      rods={gridRods}
                    />
                  </Suspense>
                ) : null}

                {canvasTab === 'corte' ? (
                  <CutPlanView
                    pieces={allPieces}
                    materials={materials}
                    projectName={projectName}
                    onAddExtra={handleAddExtra}
                  />
                ) : null}

                {canvasTab === 'pecas' ? (
                  <PieceCanvas
                    pieces={pieces}
                    materials={materials}
                    selectedPieceId={selectedPieceId}
                    onSelectPiece={setSelectedPieceId}
                  />
                ) : null}
              </div>
            </div>
          </main>
        </div>
      ) : null}

      {step === 'precos' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <PricingStep
            pieces={allPieces}
            materials={materials}
            hardwareSelections={hardwareSelections}
            hardwareCatalog={hardwareCatalog}
            profitMarginPercent={profitMarginPercent}
            extras={quoteExtras}
            showItemPrices={showItemPrices}
            onChangePieceUnitPrice={handleChangePieceUnitPrice}
            onChangeMargin={handleMarginChange}
            onAddHardware={handleAddHardware}
            hardwareSuggestions={hardwareSuggestions}
            onApplyHardware={handleApplyHardware}
            onRemoveHardware={handleRemoveHardware}
            onAddExtra={handleAddExtra}
            onUpdateExtra={handleUpdateExtra}
            onRemoveExtra={handleRemoveExtra}
            onToggleShowItemPrices={setShowItemPrices}
            onOpenCatalog={() => setSettingsTab('materiais')}
          />
        </div>
      ) : null}

      {step === 'ambiente' || step === 'proposta' ? (
        <div className="min-h-0 flex-1 overflow-hidden p-5 max-md:overflow-y-auto max-md:p-2">
          <Suspense fallback={<CanvasLoading label="Carregando…" />}>
            <ApresentacaoWorkspace
              view={step}
              assembly={assembly}
              moduleSummary={moduleSummary}
              projectId={projectId}
              clients={clients}
              onPickClient={setClientId}
              pieces={allPieces}
              materials={materials}
              hardwareSelections={hardwareSelections}
              hardwareCatalog={hardwareCatalog}
              furnitureType={furnitureType}
              style={style}
              module={module}
              projectName={projectName}
              profitMarginPercent={profitMarginPercent}
              extras={quoteExtras}
              showItemPrices={showItemPrices}
              business={businessInfo}
              intro={proposalIntro}
              onChangeIntro={setProposalIntro}
              terms={terms}
              onChangeTerms={setTerms}
              scenes={scenes}
              clientName={clientName}
              onChangeClientName={setClientName}
              onPersistProject={isSupabaseConfigured ? persistProject : null}
              onOpenBusinessSettings={() => setSettingsTab('marcenaria')}
              watermark={subscription.limits.watermark}
              onAddScene={handleAddScene}
              onAddRoomScene={handleAddRoomScene}
              onUpdateScene={handleUpdateScene}
              onRemoveScene={handleRemoveScene}
              onReorderScene={handleReorderScene}
            />
          </Suspense>
        </div>
      ) : null}

      {gridEditor ? (
        <GridEditor
          key={`${gridEditor}-${gridDrawing ? 'desenho' : 'livre'}`}
          mode={gridEditor}
          initialDrawing={gridDrawing}
          materials={materials}
          defaultMaterialId={structuralMaterialId || defaultMaterialId}
          initial={
            gridEditor === 'replace' && grid
              ? { name: moduleName, module, materialId: structuralMaterialId, spec: grid }
              : null
          }
          onApply={handleApplyGrid}
          onCancel={() => {
            setGridEditor(null);
            setGridDrawing(undefined);
          }}
        />
      ) : null}
      {settingsDialog}
      {plansDialog}
    </div>
  );
}
