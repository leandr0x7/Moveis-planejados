/**
 * Geometria de uma peça de MDF: caixa com as quinas levemente arredondadas.
 *
 * As quinas vivas de um `BoxGeometry` não existem em móvel de verdade: a fita
 * de borda e o acabamento sempre deixam um raio de 1 a 2 mm, e é esse raio que
 * pega a luz e faz a peça parecer real (e não um bloco de programa 3D).
 *
 * As UVs são refeitas em metros — cada face usa o tamanho real dela — para o
 * veio da madeira ter a mesma escala em todas as peças, sem esticar nas faces
 * estreitas. `grain` diz para que lado o veio corre: portas e laterais têm o
 * veio na vertical, prateleiras e tampos na horizontal.
 */
import type { BufferGeometry } from 'three';
import { BoxGeometry } from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';

export type GrainDirection = 'vertical' | 'horizontal';

export interface BoardOptions {
  /** Raio das quinas, em metros. */
  radius: number;
  /** Tamanho do tile de textura, em metros. */
  tileM: number;
  grain: GrainDirection;
  /** Deslocamento do veio (em tiles), para peças vizinhas não terem veio idêntico. */
  offset?: [number, number];
}

/** Menor espessura que ainda vale arredondar: abaixo disso a malha vira ruído. */
const MIN_ROUNDABLE_M = 0.004;

export function makeBoardGeometry(
  width: number,
  height: number,
  depth: number,
  options: BoardOptions,
): BufferGeometry {
  const smallest = Math.min(width, height, depth);
  const radius = Math.min(options.radius, smallest / 2 - 0.0002);
  const geometry: BufferGeometry =
    smallest >= MIN_ROUNDABLE_M && radius > 0.0002
      ? new RoundedBoxGeometry(width, height, depth, 2, radius)
      : new BoxGeometry(width, height, depth);

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const [offsetU, offsetV] = options.offset ?? [0, 0];
  const { tileM, grain } = options;

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const nx = Math.abs(normal.getX(index));
    const ny = Math.abs(normal.getY(index));
    const nz = Math.abs(normal.getZ(index));

    // `across` corre atravessando o veio; `along`, no sentido dele.
    let across: number;
    let along: number;
    if (grain === 'vertical') {
      if (nz >= nx && nz >= ny) {
        across = x;
        along = y;
      } else if (nx >= ny) {
        across = z;
        along = y;
      } else {
        across = x;
        along = z;
      }
    } else if (nz >= nx && nz >= ny) {
      across = y;
      along = x;
    } else if (ny >= nx) {
      across = z;
      along = x;
    } else {
      across = y;
      along = z;
    }

    uv.setXY(index, across / tileM + offsetU, along / tileM + offsetV);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** Semente estável a partir de um texto (id da peça) → deslocamento de veio. */
export function grainOffsetFor(seed: string): [number, number] {
  let hash = 11;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash, 33) + seed.charCodeAt(index);
  }
  const a = ((hash >>> 0) % 1000) / 1000;
  const b = (((hash >>> 10) >>> 0) % 1000) / 1000;
  return [a, b];
}
