/**
 * Persistência do projeto no Supabase.
 *
 * Estratégia de gravação: as peças, ferragens e ambientes são REESCRITOS a
 * cada salvamento (apaga e insere). Um projeto tem dezenas de peças, não
 * milhares, e reescrever elimina a classe de bug mais chata desse tipo de
 * tela — o diff parcial que deixa no banco uma peça que já foi removida.
 *
 * As peças são gravadas com o MESMO id que têm na tela, porque as posições
 * manuais são indexadas por `<id da peça>#<unidade>`. Se o banco gerasse
 * outros ids, o móvel voltaria desmontado.
 */
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DEFAULT_CALIBRATION, DEFAULT_FLOOR_PLACEMENT, DEFAULT_LIGHTING } from './perspective';
import { dataUrlToBlob } from './photo';
import { isStage } from './clientStore';
import type { ProjectStage } from './clientStore';
import { parseGrid } from './gridCabinet';
import type { GridSpec } from './gridCabinet';
import { normalizeStyle } from './finishes';
import { getFurnitureType } from './furnitureTypes';
import { cloneParts, orderedModules, parseExtraModules } from './modules';
import type { ExtraModulesRecord } from './modules';
import type { PricingInputs } from './projectTotal';
import { normalizeTerms } from './terms';
import type { CommercialTerms } from './terms';
import { buildPresentationSnapshot, generateShareToken, shareUrlFor } from './presentation';
import type { PresentationSlide, PresentationSnapshot } from './presentation';
import type { ReportModel } from './report';
import type {
  AmbienteScene,
  FurniturePiece,
  FurnitureTypeId,
  HardwareSelection,
  FurnitureStyle,
  ManualPlacementMap,
  ModuleDimensions,
  QuoteExtra,
  RoomSetup,
} from '../types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validade das URLs assinadas das fotos privadas. */
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export interface ProjectSummary {
  id: string;
  name: string;
  clientName: string | null;
  totalCost: number;
  furnitureType: FurnitureTypeId;
  updatedAt: string;
  stage: ProjectStage;
  clientId: string | null;
  /** O que é preciso para recalcular o preço; `null` se o banco não devolveu as peças. */
  pricing: PricingInputs | null;
}

export interface SaveProjectParams {
  projectId: string | null;
  /** Cliente cadastrado (fase7.sql). `undefined` = não mexe. */
  clientId?: string | null;
  /** Grade do módulo ativo (fase7.sql). `undefined` = não mexe; `null` = apaga. */
  grid?: GridSpec | null;
  name: string;
  clientName: string | null;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  structuralMaterialId: string;
  profitMarginPercent: number;
  totalCost: number;
  pieces: FurniturePiece[];
  hardwareSelections: HardwareSelection[];
  manualPositions: ManualPlacementMap;
  scenes: AmbienteScene[];
  quoteExtras: QuoteExtra[];
  showItemPrices: boolean;
  proposalIntro: string;
  /** `undefined` = não mexe na coluna; `null` = apaga; objeto = grava. */
  terms?: CommercialTerms | null;
  /** Módulos além do ativo. `undefined` = não mexe; `null` = apaga; objeto = grava. */
  extraModules?: ExtraModulesRecord | null;
  style: FurnitureStyle;
}

export interface LoadedProject {
  id: string;
  stage: ProjectStage;
  name: string;
  clientName: string | null;
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  structuralMaterialId: string;
  profitMarginPercent: number;
  pieces: FurniturePiece[];
  hardwareSelections: HardwareSelection[];
  manualPositions: ManualPlacementMap;
  scenes: AmbienteScene[];
  quoteExtras: QuoteExtra[];
  showItemPrices: boolean;
  proposalIntro: string;
  /** `null` quando o projeto nunca teve condições salvas. */
  terms: CommercialTerms | null;
  clientId: string | null;
  /** Grade (closet) do módulo ativo; `null` quando o móvel não é em grade. */
  grid: GridSpec | null;
  /** Demais módulos do projeto (o ativo vem nos campos de cima). */
  extraModules: ExtraModulesRecord | null;
  /** Pode vir incompleto (projetos antigos): quem lê normaliza. */
  style: Partial<FurnitureStyle> | null;
}

function client() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado: não é possível salvar nem publicar.');
  }
  return supabase;
}

async function requireUserId(): Promise<string> {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user) throw new Error('Sessão expirada. Entre novamente para salvar.');
  return data.user.id;
}

/**
 * O catálogo local (usado quando o banco está vazio) tem ids que não são UUID,
 * e o banco exige a chave estrangeira. Vale avisar antes de tentar gravar.
 */
function assertCatalogIsFromDatabase(pieces: FurniturePiece[]) {
  const offender = pieces.find((piece) => !UUID_PATTERN.test(piece.material_id));
  if (offender) {
    throw new Error(
      'As peças estão usando o catálogo de exemplo (local). Rode supabase/seed.sql e recarregue a página antes de salvar.',
    );
  }
}

function assertPieceIdsAreUuid(pieces: FurniturePiece[]) {
  const offender = pieces.find((piece) => !UUID_PATTERN.test(piece.id));
  if (offender) {
    throw new Error(
      `A peça "${offender.name}" tem um identificador inválido para o banco. Recrie a peça e salve novamente.`,
    );
  }
}

type Row = Record<string, unknown>;

function pieceFromRow(row: Row): FurniturePiece {
  return {
    id: row.id as string,
    name: row.name as string,
    role: row.role as FurniturePiece['role'],
    width_mm: Number(row.width_mm),
    height_mm: Number(row.height_mm),
    depth_mm: Number(row.depth_mm),
    material_id: row.material_id as string,
    quantity: Number(row.quantity),
    unit_price: row.unit_price === null || row.unit_price === undefined ? null : Number(row.unit_price),
  };
}

function hardwareFromRow(row: Row): HardwareSelection {
  return { hardware_id: row.hardware_id as string, quantity: Number(row.quantity) };
}

function pricingFromRow(row: Row): PricingInputs | null {
  if (!Array.isArray(row.project_components)) return null;
  const furnitureType = row.furniture_type as FurnitureTypeId;
  const extra = parseExtraModules(row.extra_modules);
  const styled = (style: unknown, type: FurnitureTypeId) =>
    normalizeStyle(style as Partial<FurnitureStyle> | null, getFurnitureType(type).defaultStyle);
  return {
    modules: orderedModules(
      {
        id: extra?.activeId ?? 'm-1',
        name: extra?.activeName ?? '',
        furnitureType,
        module: {
          width_mm: Number(row.module_width_mm),
          height_mm: Number(row.module_height_mm),
          depth_mm: Number(row.module_depth_mm),
        },
        structuralMaterialId: '',
        manualPositions: {},
        style: styled(row.style, furnitureType),
        pieces: (row.project_components as Row[]).map(pieceFromRow),
        grid: parseGrid(row.grid),
      },
      (extra?.others ?? []).map((entry) => ({ ...entry, style: styled(entry.style, entry.furnitureType) })),
      extra?.activeSlot ?? 0,
    ),
    hardwareSelections: ((row.project_hardware as Row[] | null) ?? []).map(hardwareFromRow),
    extras: (row.quote_extras as QuoteExtra[] | null) ?? [],
    profitMarginPercent: Number(row.profit_margin_percent ?? 30),
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const base = 'id, name, client_name, total_cost, furniture_type, updated_at, created_at';
  let response: { data: Record<string, unknown>[] | null; error: { message: string } | null } = await client()
    .from('projects')
    .select(
      `${base}, stage, client_id, module_width_mm, module_height_mm, module_depth_mm, profit_margin_percent, quote_extras, style, grid, extra_modules, project_components(*), project_hardware(hardware_id, quantity)`,
    )
    .order('updated_at', { ascending: false })
    .order('created_at', { referencedTable: 'project_components' });
  // Banco sem a fase7.sql: lista sem funil, como antes.
  if (response.error) {
    response = await client().from('projects').select(base).order('updated_at', { ascending: false });
  }
  const { data, error } = response;

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    stage: isStage(row.stage) ? row.stage : ('rascunho' as ProjectStage),
    clientId: (row.client_id as string | null | undefined) ?? null,
    id: row.id as string,
    name: row.name as string,
    clientName: (row.client_name as string | null) ?? null,
    totalCost: Number(row.total_cost ?? 0),
    furnitureType: row.furniture_type as FurnitureTypeId,
    updatedAt: (row.updated_at as string | null) ?? (row.created_at as string),
    pricing: pricingFromRow(row),
  }));
}

/** Imagens já enviadas nesta sessão (dataURL → caminho no bucket). */
const uploadedPaths = new Map<string, string>();

export async function saveProject(params: SaveProjectParams): Promise<string> {
  const db = client();
  const userId = await requireUserId();

  assertCatalogIsFromDatabase(params.pieces);
  assertPieceIdsAreUuid(params.pieces);

  const projectRow = {
    user_id: userId,
    name: params.name.trim() === '' ? 'Projeto sem nome' : params.name.trim(),
    client_name: params.clientName,
    furniture_type: params.furnitureType,
    module_width_mm: params.module.width_mm,
    module_height_mm: params.module.height_mm,
    module_depth_mm: params.module.depth_mm,
    structural_material_id: UUID_PATTERN.test(params.structuralMaterialId)
      ? params.structuralMaterialId
      : null,
    // O banco recusa lucro negativo; o cálculo já trata como 0.
    profit_margin_percent: Math.max(params.profitMarginPercent, 0),
    total_cost: Number(params.totalCost.toFixed(2)),
    manual_positions: params.manualPositions,
    quote_extras: params.quoteExtras,
    show_item_prices: params.showItemPrices,
    proposal_intro: params.proposalIntro,
    // A coluna `terms` vem da fase7.sql: só é enviada quando há o que gravar, para o
    // salvamento não quebrar em banco que ainda não rodou a migração.
    ...(params.terms !== undefined ? { terms: params.terms } : {}),
    ...(params.clientId !== undefined ? { client_id: params.clientId } : {}),
    ...(params.grid !== undefined ? { grid: params.grid } : {}),
    // Coluna `extra_modules` (fase7.sql): só vai quando o projeto tem mais de um módulo.
    ...(params.extraModules !== undefined ? { extra_modules: params.extraModules } : {}),
    style: params.style,
    updated_at: new Date().toISOString(),
  };

  let projectId = params.projectId;

  if (projectId) {
    const { error } = await db.from('projects').update(projectRow).eq('id', projectId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await db.from('projects').insert(projectRow).select('id').single();
    if (error) throw new Error(error.message);
    projectId = data.id as string;
  }

  const resolvedProjectId = projectId;

  // As fotos e as imagens de IA vão para o bucket privado; cada uma só sobe uma vez.
  const upload = async (image: { url: string; storagePath: string | null } | null | undefined, name: string, title: string) => {
    if (!image) return null;
    if (image.storagePath) return image.storagePath;
    const known = uploadedPaths.get(image.url);
    if (known?.startsWith(`${userId}/`)) return known;
    if (!image.url.startsWith('data:')) return null;
    // Nome único: trocar a foto e desfazer não pode encontrar o arquivo antigo sobrescrito.
    // ponytail: a foto trocada fica no bucket; limpar órfãs se o espaço pesar.
    const path = `${userId}/${resolvedProjectId}/${name}-${Date.now()}.jpg`;
    const { error } = await db.storage
      .from('ambientes')
      .upload(path, dataUrlToBlob(image.url), { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(`Falha ao enviar a imagem de "${title}": ${error.message}`);
    uploadedPaths.set(image.url, path);
    return path;
  };

  const sceneRows: Row[] = [];
  for (const [index, scene] of params.scenes.entries()) {
    sceneRows.push({
      project_id: resolvedProjectId,
      position: index,
      title: scene.title,
      note: scene.note,
      photo_path: await upload(scene.photo, scene.id, scene.title),
      photo_width_px: scene.photo?.width_px ?? null,
      photo_height_px: scene.photo?.height_px ?? null,
      camera: scene.camera,
      placement: scene.placement,
      lighting: scene.lighting,
      room: scene.room ?? null,
      ai_image_path: await upload(scene.aiImage, `${scene.id}-ia`, scene.title),
      ai_image_use: scene.aiImage?.use ?? true,
      ai_image_style: scene.aiImage?.style ?? null,
    });
  }

  // Grava o novo ANTES de apagar o antigo. O salvamento é automático e frequente: se a
  // internet cair ou a aba fechar no meio, pode sobrar linha (o próximo salvamento limpa),
  // mas nunca faltar peça.
  const tables = ['project_components', 'project_hardware', 'project_scenes'] as const;
  const before = await Promise.all(tables.map((table) => db.from(table).select('id').eq('project_id', resolvedProjectId)));
  for (const response of before) if (response.error) throw new Error(response.error.message);

  const writes = await Promise.all([
    params.pieces.length === 0
      ? null
      : db.from('project_components').upsert(
          params.pieces.map((piece) => ({
            id: piece.id,
            project_id: resolvedProjectId,
            name: piece.name,
            role: piece.role,
            width_mm: piece.width_mm,
            height_mm: piece.height_mm,
            depth_mm: piece.depth_mm,
            material_id: piece.material_id,
            quantity: piece.quantity,
            unit_price: piece.unit_price ?? null,
          })),
        ),
    params.hardwareSelections.length === 0
      ? null
      : db.from('project_hardware').insert(
          params.hardwareSelections.map((selection) => ({
            project_id: resolvedProjectId,
            hardware_id: selection.hardware_id,
            quantity: selection.quantity,
          })),
        ),
    sceneRows.length === 0 ? null : db.from('project_scenes').insert(sceneRows),
  ]);
  for (const write of writes) if (write?.error) throw new Error(write.error.message);

  const kept = new Set(params.pieces.map((piece) => piece.id));
  for (const [index, table] of tables.entries()) {
    const stale = (before[index].data ?? []).map((row) => row.id as string).filter((id) => !kept.has(id));
    // Em lotes: a lista de ids vai na URL.
    for (let at = 0; at < stale.length; at += 100) {
      const { error } = await db.from(table).delete().in('id', stale.slice(at, at + 100));
      if (error) throw new Error(error.message);
    }
  }

  return resolvedProjectId;
}

export async function loadProject(projectId: string): Promise<LoadedProject> {
  const db = client();

  const [projectResponse, componentsResponse, hardwareResponse, scenesResponse] = await Promise.all([
    db.from('projects').select('*').eq('id', projectId).single(),
    db.from('project_components').select('*').eq('project_id', projectId).order('created_at'),
    db.from('project_hardware').select('*').eq('project_id', projectId),
    db.from('project_scenes').select('*').eq('project_id', projectId).order('position'),
  ]);

  if (projectResponse.error) throw new Error(projectResponse.error.message);
  if (componentsResponse.error) throw new Error(componentsResponse.error.message);
  if (hardwareResponse.error) throw new Error(hardwareResponse.error.message);
  if (scenesResponse.error) throw new Error(scenesResponse.error.message);

  const project = projectResponse.data;

  const scenes: AmbienteScene[] = [];
  for (const row of scenesResponse.data ?? []) {
    const photoPath = row.photo_path as string | null;
    let photoUrl: string | null = null;

    if (photoPath) {
      const { data } = await db.storage
        .from('ambientes')
        .createSignedUrl(photoPath, SIGNED_URL_TTL_SECONDS);
      photoUrl = data?.signedUrl ?? null;
    }

    const aiPath = (row.ai_image_path as string | null) ?? null;
    let aiUrl: string | null = null;
    if (aiPath) {
      const { data } = await db.storage.from('ambientes').createSignedUrl(aiPath, SIGNED_URL_TTL_SECONDS);
      aiUrl = data?.signedUrl ?? null;
    }

    scenes.push({
      id: row.id as string,
      title: row.title as string,
      note: (row.note as string | null) ?? '',
      photo:
        photoUrl && photoPath
          ? {
              url: photoUrl,
              width_px: Number(row.photo_width_px ?? 1600),
              height_px: Number(row.photo_height_px ?? 1200),
              storagePath: photoPath,
            }
          : null,
      camera: { ...DEFAULT_CALIBRATION, ...(row.camera as object) },
      placement: { ...DEFAULT_FLOOR_PLACEMENT, ...(row.placement as object) },
      lighting: { ...DEFAULT_LIGHTING, ...(row.lighting as object) },
      room: (row.room as RoomSetup | null) ?? null,
      aiImage:
        aiUrl && aiPath
          ? {
              url: aiUrl,
              storagePath: aiPath,
              use: (row.ai_image_use as boolean | null) ?? true,
              style: (row.ai_image_style as string | null) ?? '',
              createdAt: (row.created_at as string | null) ?? '',
            }
          : null,
    });
  }

  return {
    id: project.id as string,
    stage: isStage(project.stage) ? project.stage : 'rascunho',
    name: project.name as string,
    clientName: (project.client_name as string | null) ?? null,
    furnitureType: project.furniture_type as FurnitureTypeId,
    module: {
      width_mm: Number(project.module_width_mm),
      height_mm: Number(project.module_height_mm),
      depth_mm: Number(project.module_depth_mm),
    },
    structuralMaterialId: (project.structural_material_id as string | null) ?? '',
    profitMarginPercent: Number(project.profit_margin_percent ?? 30),
    pieces: (componentsResponse.data ?? []).map(pieceFromRow),
    hardwareSelections: (hardwareResponse.data ?? []).map(hardwareFromRow),
    manualPositions: (project.manual_positions as ManualPlacementMap | null) ?? {},
    scenes,
    quoteExtras: (project.quote_extras as QuoteExtra[] | null) ?? [],
    showItemPrices: (project.show_item_prices as boolean | null) ?? false,
    proposalIntro: (project.proposal_intro as string | null) ?? '',
    terms: project.terms ? normalizeTerms(project.terms as Partial<CommercialTerms>) : null,
    clientId: (project.client_id as string | null | undefined) ?? null,
    grid: parseGrid(project.grid),
    extraModules: parseExtraModules(project.extra_modules),
    style: (project.style as Partial<FurnitureStyle> | null) ?? null,
  };
}

/** Copia o projeto inteiro (menos agenda, pagamentos e links) e devolve o id da cópia. */
export async function duplicateProject(projectId: string, totalCost: number): Promise<string> {
  const source = await loadProject(projectId);
  return saveProject({
    ...source,
    ...cloneParts(source),
    projectId: null,
    name: `${source.name} (cópia)`,
    totalCost,
    clientId: source.clientId ?? undefined,
    terms: source.terms ?? undefined,
    extraModules: source.extraModules
      ? { ...source.extraModules, others: source.extraModules.others.map(cloneParts) }
      : undefined,
    style: normalizeStyle(source.style, getFurnitureType(source.furnitureType).defaultStyle),
  });
}

export async function renameProject(projectId: string, name: string): Promise<void> {
  const { error } = await client().from('projects').update({ name }).eq('id', projectId);
  if (error) throw new Error(error.message);
}

/** Apaga o projeto; peças, ambientes, agenda, pagamentos e links saem junto (cascade no banco). */
export async function deleteProject(projectId: string): Promise<void> {
  const { data, error } = await client().from('projects').delete().eq('id', projectId).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Não foi possível excluir este projeto.');
}

export interface ActiveShare {
  token: string;
  createdAt: string;
  inPortfolio: boolean;
}

/** Links do cliente que ainda funcionam, do mais novo para o mais antigo. */
export async function listActiveShares(projectId: string): Promise<ActiveShare[]> {
  const { data, error } = await client()
    .from('project_shares')
    .select('token, created_at, in_portfolio')
    .eq('project_id', projectId)
    .eq('revoked', false)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    token: row.token as string,
    createdAt: row.created_at as string,
    inPortfolio: Boolean(row.in_portfolio),
  }));
}

/** Tira o link do ar: o cliente deixa de abrir a proposta. */
export async function revokeShare(token: string): Promise<void> {
  const { data, error } = await client().from('project_shares').update({ revoked: true }).eq('token', token).select('token');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Não foi possível despublicar este link.');
}

export interface PublishParams {
  projectId: string;
  /** Precisa ser o relatório na versão do CLIENTE. */
  report: ReportModel;
  slides: { title: string; note: string; imageDataUrl: string; widthPx: number; heightPx: number }[];
  clientName: string | null;
  expiresInDays: number | null;
}

export interface PublishResult {
  token: string;
  url: string;
}

export async function publishPresentation(params: PublishParams): Promise<PublishResult> {
  const db = client();
  const userId = await requireUserId();
  const token = generateShareToken();

  const published: PresentationSlide[] = [];
  for (const [index, slide] of params.slides.entries()) {
    const path = `${userId}/${token}/${String(index + 1).padStart(2, '0')}.jpg`;
    const { error } = await db.storage
      .from('apresentacoes')
      .upload(path, dataUrlToBlob(slide.imageDataUrl), {
        contentType: 'image/jpeg',
        upsert: true,
      });
    if (error) throw new Error(`Falha ao publicar a imagem de "${slide.title}": ${error.message}`);

    const { data } = db.storage.from('apresentacoes').getPublicUrl(path);
    published.push({
      title: slide.title,
      note: slide.note,
      imageUrl: data.publicUrl,
      widthPx: slide.widthPx,
      heightPx: slide.heightPx,
    });
  }

  // Levanta antes de gravar se a audiência estiver errada.
  const snapshot = buildPresentationSnapshot({ report: params.report, slides: published });

  const expiresAt =
    params.expiresInDays === null
      ? null
      : new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await db.from('project_shares').insert({
    project_id: params.projectId,
    user_id: userId,
    token,
    client_name: params.clientName,
    snapshot,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);

  // Publicou: o projeto passa de rascunho a enviado no funil (sem a fase7.sql, ignora).
  try {
    await db.from('projects').update({ stage: 'enviado' }).eq('id', params.projectId).eq('stage', 'rascunho');
  } catch {
    // coluna ainda não existe
  }

  return { token, url: shareUrlFor(token) };
}

/**
 * Busca a apresentação pública. Passa pela função `security definer`, que é o
 * único caminho de leitura sem login — a tabela em si não é legível por anon.
 */
export async function fetchPresentation(token: string): Promise<PresentationSnapshot | null> {
  const { data, error } = await client().rpc('get_apresentacao', { share_token: token });
  if (error) throw new Error(error.message);
  return (data as PresentationSnapshot | null) ?? null;
}

// ---------------------------------------------------------------------------
// Resposta do cliente à proposta (aprovar / pedir ajuste)
// ---------------------------------------------------------------------------

export interface ProposalResponse {
  id: string;
  status: 'aprovado' | 'ajuste';
  clientName: string;
  message: string | null;
  createdAt: string;
}

const RESPONSE_ERRORS: Record<string, string> = {
  nome_obrigatorio: 'Informe seu nome.',
  link_indisponivel: 'Este link não está mais disponível.',
  limite_de_respostas: 'Esta proposta já recebeu respostas demais. Fale direto com o marceneiro.',
};

/** Chamada pública (sem login) da página do cliente. */
export async function submitProposalResponse(
  token: string,
  status: 'aprovado' | 'ajuste',
  name: string,
  message: string,
): Promise<void> {
  const { error } = await client().rpc('responder_apresentacao', {
    share_token: token,
    p_status: status,
    p_name: name.trim(),
    p_message: message.trim() === '' ? null : message.trim(),
  });
  if (error) {
    const known = Object.keys(RESPONSE_ERRORS).find((code) => error.message.includes(code));
    throw new Error(known ? RESPONSE_ERRORS[known] : 'Não foi possível enviar sua resposta agora.');
  }
}

/** Respostas de todos os links publicados do projeto, da mais nova para a mais antiga. */
export async function listProposalResponses(projectId: string): Promise<ProposalResponse[]> {
  const { data, error } = await client()
    .from('proposal_responses')
    .select('id, status, client_name, message, created_at, project_shares!inner(project_id)')
    .eq('project_shares.project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    status: row.status as 'aprovado' | 'ajuste',
    clientName: row.client_name as string,
    message: (row.message as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export interface UnreadResponse {
  id: string;
  status: 'aprovado' | 'ajuste';
  clientName: string;
  message: string | null;
  createdAt: string;
  projectId: string;
  projectName: string;
}

/** Respostas de clientes ainda não vistas (sino da tela inicial). Banco sem fase9.sql: lista vazia. */
export async function listUnreadResponses(): Promise<UnreadResponse[]> {
  const { data, error } = await client()
    .from('proposal_responses')
    .select('id, status, client_name, message, created_at, project_shares!inner(project_id, projects(name))')
    .is('read_at', null)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) return [];
  return (data ?? []).map((row) => {
    const share = row.project_shares as unknown as { project_id: string; projects: { name: string } | null };
    return {
      id: row.id as string,
      status: row.status as 'aprovado' | 'ajuste',
      clientName: row.client_name as string,
      message: (row.message as string | null) ?? null,
      createdAt: row.created_at as string,
      projectId: share.project_id,
      projectName: share.projects?.name ?? 'Projeto',
    };
  });
}

export async function markResponsesRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await client().rpc('marcar_respostas_lidas', { p_ids: ids });
}

/** Muda a etapa do projeto no funil de vendas. */
export async function setProjectStage(projectId: string, stage: ProjectStage): Promise<void> {
  const { error } = await client().from('projects').update({ stage }).eq('id', projectId);
  if (error) throw new Error(error.message);
}

/** Mostra (ou tira) o link publicado do portfólio público do marceneiro. */
export async function setSharePortfolio(token: string, show: boolean): Promise<void> {
  const { error } = await client().from('project_shares').update({ in_portfolio: show }).eq('token', token);
  if (error) {
    throw new Error(
      /column|schema cache/i.test(error.message)
        ? 'O portfólio ainda não foi ativado no banco (rode supabase/fase7.sql).'
        : error.message,
    );
  }
}
