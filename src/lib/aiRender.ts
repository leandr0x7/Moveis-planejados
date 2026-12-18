/**
 * Imagem realista do ambiente, gerada por IA (Gemini) numa Edge Function.
 *
 * O navegador só manda a imagem base e CAMPOS estruturados (modo, estilo,
 * descrição do móvel): o texto do prompt é montado no servidor, e a chave da
 * API nunca sai de lá. A função exige login e tem cota diária por usuário.
 *
 * Três modos, conforme a imagem de partida:
 *   - `cena`    o 3D de um cenário pronto → vira foto de catálogo;
 *   - `foto`    a foto do cliente com o móvel 3D já encaixado → integra luz e sombra;
 *   - `desenho` foto ou desenho do ambiente, sem móvel → a IA mostra o móvel nele.
 */
import { describeStyleForAi } from './finishes';
import { getFurnitureType } from './furnitureTypes';
import { nearestAspect, resizeDataUrl } from './photo';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { FurniturePiece, FurnitureStyle, FurnitureTypeId, ModuleDimensions, RoomTypeId } from '../types';

export type RenderMode = 'cena' | 'foto' | 'desenho';
export type RenderStyleId = 'claro' | 'aconchegante' | 'sofisticado' | 'escandinavo';

export const RENDER_STYLE_OPTIONS: { id: RenderStyleId; label: string; hint: string }[] = [
  { id: 'claro', label: 'Claro e moderno', hint: 'Luz do dia, paleta neutra' },
  { id: 'aconchegante', label: 'Aconchegante', hint: 'Luz quente, texturas naturais' },
  { id: 'sofisticado', label: 'Sofisticado', hint: 'Materiais nobres, luz de destaque' },
  { id: 'escandinavo', label: 'Escandinavo', hint: 'Madeira clara, minimalista' },
];

/** Maior lado da imagem enviada: acima disso só encarece e demora, sem ganho. */
const MAX_UPLOAD_EDGE_PX = 1536;

export class AiRenderError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'AiRenderError';
    this.code = code;
  }
}

export interface RenderRequest {
  mode: RenderMode;
  style: RenderStyleId;
  /** Imagem de partida em dataURL. */
  image: string;
  furniture: string;
  room?: RoomTypeId;
  note?: string;
}

export interface RenderResponse {
  imageDataUrl: string;
  /** Quantas imagens ainda restam (hoje no plano pago, no total no teste grátis). */
  remaining: number | null;
}

export function isAiRenderAvailable(): boolean {
  return isSupabaseConfigured && supabase !== null;
}

/** Descrição do móvel para a IA: modelo, medidas, composição e acabamento. */
export function describeFurnitureForAi(params: {
  furnitureType: FurnitureTypeId;
  module: ModuleDimensions;
  style: FurnitureStyle;
  pieces: FurniturePiece[];
}): string {
  const type = getFurnitureType(params.furnitureType);
  const count = (role: FurniturePiece['role']) =>
    params.pieces.filter((piece) => piece.role === role).reduce((sum, piece) => sum + piece.quantity, 0);

  const doors = count('porta');
  const drawers = count('gaveta_frente');
  const shelves = count('prateleira');
  const doorKind = type.layout.doorMode === 'correr' ? 'sliding doors' : 'hinged doors';

  // Como a frente se organiza: é o que a IA mais costuma "reinventar".
  let front: string;
  if (doors > 0 && drawers > 0) {
    front =
      type.layout.drawerAlign === 'topo'
        ? `${drawers} stacked drawers along the top and ${doors} ${doorKind} below them`
        : `${doors} ${doorKind} side by side in the upper part and ${drawers} stacked drawers directly below them, with no open shelves or gaps between`;
  } else if (doors > 0) {
    front =
      type.layout.doorAlign === 'base'
        ? `open shelves in the upper part and ${doors} ${doorKind} only in the lower part`
        : `${doors} ${doorKind} covering the whole front`;
  } else if (drawers > 0) {
    front = `${drawers} drawers stacked, filling the whole front`;
  } else {
    front = 'open shelving with no doors';
  }

  const size = `${Math.round(params.module.width_mm)} x ${Math.round(params.module.height_mm)} x ${Math.round(
    params.module.depth_mm,
  )} mm (W x H x D)`;
  const base = describeStyleForAi(params.style, type.name);
  const inside = shelves > 0 ? `; ${shelves} internal shelves` : '';
  return `${base}; ${size}; front layout: ${front}${inside}`;
}

interface ErrorBody {
  error?: string;
  code?: string;
}

async function readErrorBody(error: unknown): Promise<ErrorBody> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try {
      return (await context.json()) as ErrorBody;
    } catch {
      return {};
    }
  }
  return {};
}

export async function requestRealisticRender(request: RenderRequest): Promise<RenderResponse> {
  if (!supabase || !isSupabaseConfigured) {
    throw new AiRenderError('Entre na sua conta para gerar imagens com IA.', 'offline');
  }

  const resized = await resizeDataUrl(request.image, MAX_UPLOAD_EDGE_PX, 0.86);
  const base64 = resized.dataUrl.split(',')[1] ?? '';

  const { data, error } = await supabase.functions.invoke('renderizar-ambiente', {
    body: {
      mode: request.mode,
      style: request.style,
      image: base64,
      mimeType: 'image/jpeg',
      aspect: nearestAspect(resized.width, resized.height),
      furniture: request.furniture,
      room: request.room ?? '',
      note: request.note ?? '',
    },
  });

  if (error) {
    const body = await readErrorBody(error);
    const status = (error as { context?: Response }).context?.status;
    if (body.error) throw new AiRenderError(body.error, body.code ?? 'erro');
    if (status === 404) {
      throw new AiRenderError('A IA de imagem ainda não foi publicada neste projeto.', 'not_deployed');
    }
    throw new AiRenderError('Não foi possível falar com a IA agora. Tente de novo.', 'network');
  }

  const payload = data as { image?: string; mimeType?: string; remaining?: number } | null;
  if (!payload?.image) throw new AiRenderError('A IA não devolveu imagem. Tente de novo.', 'empty');

  return {
    imageDataUrl: `data:${payload.mimeType ?? 'image/png'};base64,${payload.image}`,
    remaining: typeof payload.remaining === 'number' ? payload.remaining : null,
  };
}
