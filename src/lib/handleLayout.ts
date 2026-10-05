/**
 * Onde o puxador fica na frente da porta ou da gaveta.
 *
 * A regra é a que o marceneiro usa na obra: em porta alta o puxador fica a
 * ~1,05 m do chão, do lado oposto à dobradiça; em balcão fica perto do topo;
 * em aéreo, perto da base; em gaveta, no centro da borda de cima. O tamanho
 * acompanha a frente, sem passar de 42 cm. Pura, para poder ser conferida em
 * teste; quem desenha é `components/three/Handle.tsx`.
 */
import type { HandleStyle } from '../types';

export type FreeSide = 'left' | 'right' | 'center';

export interface HandleInput {
  kind: 'porta' | 'gaveta';
  style: HandleStyle;
  /** Frente onde o puxador fica, em metros. */
  width: number;
  height: number;
  /** Lado livre da porta (oposto à dobradiça). Gaveta usa `center`. */
  freeSide: FreeSide;
  /** Altura do centro da frente até o chão, em metros. */
  centerWorldY: number;
  /** Móvel de chão ou aéreo — muda onde o puxador fica na porta. */
  mount: 'floor' | 'wall';
  /** Móvel alto (guarda-roupa) ou baixo (balcão, rack). */
  tall: boolean;
}

export interface HandleLayout {
  /** Centro do puxador na frente, origem no centro da frente, em metros. */
  x: number;
  y: number;
  orientation: 'vertical' | 'horizontal';
  length: number;
}

/** Altura do chão em que o puxador de porta alta fica, em metros. */
export const TALL_HANDLE_HEIGHT_M = 1.05;

const MAX_BAR_LENGTH_M = 0.42;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Onde e de que tamanho é o puxador. Pura, para poder ser conferida em teste. */
export function computeHandleLayout(input: HandleInput): HandleLayout {
  const { kind, style, width, height, freeSide, centerWorldY, mount, tall } = input;

  if (kind === 'gaveta') {
    if (style === 'perfil' || style === 'cava') {
      return {
        x: 0,
        y: Math.max(height / 2 - 0.012, 0),
        orientation: 'horizontal',
        length: Math.max(width - 0.03, 0.05),
      };
    }
    return {
      x: 0,
      y: height >= 0.12 ? height / 2 - 0.045 : 0,
      orientation: 'horizontal',
      length: clamp(width * 0.28, 0.1, 0.32),
    };
  }

  const sideSign = freeSide === 'left' ? -1 : freeSide === 'right' ? 1 : 0;

  if (style === 'perfil') {
    return {
      x: sideSign * (width / 2 - 0.011),
      y: 0,
      orientation: 'vertical',
      length: Math.max(height - 0.05, 0.1),
    };
  }
  if (style === 'cava') {
    return {
      x: sideSign * (width / 2 - 0.008),
      y: 0,
      orientation: 'vertical',
      length: Math.max(height - 0.03, 0.1),
    };
  }

  const x = sideSign * (width / 2 - 0.045);
  const length = tall ? clamp(height * 0.24, 0.22, MAX_BAR_LENGTH_M) : 0.17;

  let y: number;
  if (tall && mount === 'floor') {
    const limit = Math.max(height / 2 - 0.2, 0);
    y = clamp(TALL_HANDLE_HEIGHT_M - centerWorldY, -limit, limit);
  } else if (mount === 'wall') {
    y = -height / 2 + 0.08 + length / 2;
  } else {
    y = height / 2 - 0.08 - length / 2;
  }
  return { x, y, orientation: 'vertical', length };
}
