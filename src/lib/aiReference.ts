/**
 * Projeto a partir de uma imagem de referência (foto, desenho ou print).
 *
 * A imagem vai para a Edge Function `analisar-referencia`, que devolve o modelo
 * pronto mais parecido, as medidas estimadas e os acabamentos. Nada é desenhado
 * "do zero" pela IA: o sistema monta o modelo escolhido e o usuário ajusta.
 */
import { normalizeStyle } from './finishes';
import { FURNITURE_TYPES } from './furnitureTypes';
import { resizeDataUrl } from './photo';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { FurnitureStyle, FurnitureTypeId, ModuleDimensions } from '../types';

const MAX_UPLOAD_EDGE_PX = 1280;

export interface ReferenceSuggestion {
  furnitureType: FurnitureTypeId;
  name: string;
  summary: string;
  module: ModuleDimensions;
  style: FurnitureStyle;
}

interface RawSuggestion {
  furnitureType?: string;
  name?: string;
  summary?: string;
  width_mm?: number;
  height_mm?: number;
  depth_mm?: number;
  structureFinish?: string;
  frontFinish?: string;
  handle?: FurnitureStyle['handle'];
  handleColor?: string;
  plinth?: FurnitureStyle['plinth'];
  error?: string;
}

async function readErrorMessage(error: unknown): Promise<string | null> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try {
      const body = (await context.json()) as { error?: string };
      return body.error ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function analyzeReferenceImage(imageDataUrl: string): Promise<ReferenceSuggestion> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Entre na sua conta para analisar a imagem com IA.');
  }

  const resized = await resizeDataUrl(imageDataUrl, MAX_UPLOAD_EDGE_PX, 0.85);
  const { data, error } = await supabase.functions.invoke('analisar-referencia', {
    body: { image: resized.dataUrl.split(',')[1] ?? '', mimeType: 'image/jpeg' },
  });

  if (error) {
    throw new Error((await readErrorMessage(error)) ?? 'Não foi possível analisar a imagem agora. Tente de novo.');
  }

  const raw = (data ?? {}) as RawSuggestion;
  const type = FURNITURE_TYPES.find((item) => item.id === raw.furnitureType);
  if (!type) throw new Error(raw.error ?? 'A IA não reconheceu um móvel nessa imagem.');
  // Não reconheceu um modelo pronto parecido: em vez de jogar para "Do zero"
  // (projeto vazio, sem medidas nem corte), mantém a seleção atual e orienta.
  if (type.id === 'personalizado') {
    throw new Error(
      'A IA não achou um modelo pronto parecido com essa imagem. Escolha um modelo abaixo e ajuste as medidas — ou use “Montar por grade” para um closet/estante sob medida.',
    );
  }

  return {
    furnitureType: type.id,
    name: raw.name?.trim() || type.name,
    summary: raw.summary?.trim() ?? '',
    module: {
      width_mm: raw.width_mm ?? type.defaultModule.width_mm,
      height_mm: raw.height_mm ?? type.defaultModule.height_mm,
      depth_mm: raw.depth_mm ?? type.defaultModule.depth_mm,
    },
    style: normalizeStyle(
      {
        structureFinish: raw.structureFinish,
        frontFinish: raw.frontFinish,
        handle: raw.handle,
        handleColor: raw.handleColor,
        plinth: raw.plinth,
      } as Partial<FurnitureStyle>,
      type.defaultStyle,
    ),
  };
}
