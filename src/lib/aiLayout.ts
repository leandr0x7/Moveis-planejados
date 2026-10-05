/**
 * Ler o desenho de um closet com IA.
 *
 * A imagem vai para a Edge Function `ler-desenho`, que devolve só a ESTRUTURA
 * em frações (largura de cada coluna, altura de cada célula). Aqui as frações
 * viram milímetros a partir das medidas que o marceneiro digitou — a IA não
 * enxerga escala — e o resultado cai no editor de grade para ele conferir.
 */
import type { DrawingWall } from './gridCabinet';
export type { DrawingWall } from './gridCabinet';
import { resizeDataUrl } from './photo';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const MAX_UPLOAD_EDGE_PX = 1280;

export interface DrawingReading {
  walls: DrawingWall[];
  /** 0 a 1: o quanto a IA diz ter certeza. */
  confidence: number;
  /** O que a IA não conseguiu distinguir. */
  unclear: string;
}

async function readErrorMessage(error: unknown): Promise<string | null> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try {
      return ((await context.json()) as { error?: string }).error ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function readDrawing(imageDataUrl: string): Promise<DrawingReading> {
  if (!supabase || !isSupabaseConfigured) throw new Error('Entre na sua conta para a IA ler o desenho.');

  const resized = await resizeDataUrl(imageDataUrl, MAX_UPLOAD_EDGE_PX, 0.85);
  const { data, error } = await supabase.functions.invoke('ler-desenho', {
    body: { image: resized.dataUrl.split(',')[1] ?? '', mimeType: 'image/jpeg' },
  });
  if (error) throw new Error((await readErrorMessage(error)) ?? 'Não foi possível ler o desenho agora. Tente de novo.');

  const reading = data as Partial<DrawingReading> | null;
  if (!reading?.walls?.length) throw new Error('A IA não encontrou um móvel nesse desenho.');
  return {
    walls: reading.walls,
    confidence: reading.confidence ?? 0.5,
    unclear: reading.unclear ?? '',
  };
}
