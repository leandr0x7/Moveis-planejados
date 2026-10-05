/**
 * O pacote que vai para o cliente.
 *
 * O snapshot é IMUTÁVEL de propósito: o cliente aprovou um móvel, um valor e
 * um conjunto de imagens, e é isso que o link tem que continuar mostrando
 * mesmo que o projeto siga sendo editado depois. Republicar gera outro
 * snapshot, não altera o antigo.
 *
 * A regra dura está em `buildPresentationSnapshot`: só relatório de CLIENTE
 * pode ser publicado. Um snapshot com a versão interna significaria custo de
 * compra e margem em uma URL pública, e por isso a função recusa em vez de
 * "dar um jeito".
 */
import type { ReportModel } from './report';

export const PRESENTATION_SNAPSHOT_VERSION = 1;

export interface PresentationSlide {
  title: string;
  note: string;
  /** URL pública da imagem já composta (foto + móvel). */
  imageUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface PresentationSnapshot {
  version: number;
  projectName: string;
  clientName: string | null;
  furnitureTypeName: string;
  moduleLabel: string;
  publishedAt: string;
  slides: PresentationSlide[];
  /** Sempre a versão do cliente do relatório. */
  report: ReportModel;
}

export interface BuildSnapshotParams {
  report: ReportModel;
  slides: PresentationSlide[];
  publishedAt?: string;
}

export function buildPresentationSnapshot(params: BuildSnapshotParams): PresentationSnapshot {
  const { report, slides } = params;

  if (report.audience !== 'cliente') {
    throw new Error(
      'Só a versão do cliente pode ser publicada: a versão interna contém custo de compra e margem.',
    );
  }
  if (report.internalTotals !== null) {
    throw new Error('Relatório com totais internos não pode ser publicado.');
  }

  return {
    version: PRESENTATION_SNAPSHOT_VERSION,
    projectName: report.projectName,
    clientName: report.clientName,
    furnitureTypeName: report.furnitureTypeName,
    moduleLabel: report.moduleLabel,
    publishedAt: params.publishedAt ?? new Date().toISOString(),
    slides,
    report,
  };
}

const TOKEN_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/**
 * Token do link público. Não usa letras e números ambíguos (l/1, o/0) porque
 * esse link é ditado por telefone e digitado à mão com frequência.
 *
 * 24 caracteres do alfabeto acima dão ~120 bits: não é adivinhável por
 * tentativa, o que importa porque o token é a única credencial da página.
 */
export function generateShareToken(length = 24): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let token = '';
  for (const byte of bytes) {
    token += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
  }
  return token;
}

/** Verifica o formato antes de ir ao banco, para não consultar lixo. */
export function isValidShareToken(token: string): boolean {
  return /^[abcdefghijkmnpqrstuvwxyz23456789]{16,64}$/.test(token);
}

export function shareUrlFor(token: string, origin?: string): string {
  const base = origin ?? (typeof window === 'undefined' ? '' : window.location.origin);
  return `${base}/p/${token}`;
}

/**
 * Confere se o snapshot recebido do banco tem o formato esperado. A página do
 * cliente é pública e o dado vem de fora, então não confiamos no formato.
 */
export function isPresentationSnapshot(value: unknown): value is PresentationSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<PresentationSnapshot>;
  return (
    typeof candidate.projectName === 'string' &&
    Array.isArray(candidate.slides) &&
    typeof candidate.report === 'object' &&
    candidate.report !== null &&
    (candidate.report as ReportModel).audience === 'cliente'
  );
}
