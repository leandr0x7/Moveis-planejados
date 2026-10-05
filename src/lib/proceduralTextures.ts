/**
 * Texturas procedurais dos acabamentos: veio de madeira, laminado, cimento.
 *
 * São geradas no navegador, num canvas, sem baixar nenhuma imagem — o 3D abre
 * na hora e continua funcionando offline. Cada textura é um "tile" que se
 * repete sem emenda visível (o ruído é periódico), e o tamanho do tile em
 * metros (`tileSizeM`) faz a escala do veio bater com a de uma chapa real.
 *
 * Só a parte que precisa de `document` fica em `buildFinishCanvas`; o ruído é
 * função pura e pode ser testado sem navegador.
 */
import type { FinishDef } from './finishes';
import type { FloorKind } from '../types';

// ---------------------------------------------------------------------------
// Ruído periódico
// ---------------------------------------------------------------------------

function mod(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/** Hash inteiro → [0, 1). Determinístico: a mesma semente sempre dá o mesmo veio. */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Ruído de valor bilinear que se repete a cada `periodX` × `periodY` células. */
export function tileNoise(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const sx = smooth(x - xi);
  const sy = smooth(y - yi);
  const x0 = mod(xi, periodX);
  const x1 = mod(xi + 1, periodX);
  const y0 = mod(yi, periodY);
  const y1 = mod(yi + 1, periodY);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Soma de oitavas de ruído; ainda periódico se o período dobrar a cada oitava. */
export function fbm(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
  octaves = 4,
): number {
  let total = 0;
  let amplitude = 0.5;
  let sum = 0;
  let fx = x;
  let fy = y;
  let px = periodX;
  let py = periodY;
  for (let octave = 0; octave < octaves; octave += 1) {
    total += tileNoise(fx, fy, px, py, seed + octave * 17) * amplitude;
    sum += amplitude;
    amplitude *= 0.5;
    fx *= 2;
    fy *= 2;
    px *= 2;
    py *= 2;
  }
  return total / sum;
}

// ---------------------------------------------------------------------------
// Cores
// ---------------------------------------------------------------------------

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;
  const number = Number.parseInt(full, 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

// ---------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------

/**
 * Tamanho do lado do tile em metros. Madeira: um tile é uma "chapa" de 70 cm;
 * laminado liso repete mais miúdo porque a variação é só de micro-relevo.
 */
export function tileSizeM(finish: FinishDef): number {
  switch (finish.kind) {
    case 'madeira':
      return 0.7;
    case 'pedra':
      return 0.9;
    default:
      return 0.3;
  }
}

const TILE_PX = 512;

/** Preenche o tile de madeira: veio ao longo do eixo V, anéis ao longo do U. */
function paintWood(data: Uint8ClampedArray, size: number, finish: FinishDef, seed: number) {
  const base = hexToRgb(finish.color);
  const dark = hexToRgb(finish.dark ?? finish.color);
  const rings = finish.rings ?? 5;
  const contrast = finish.contrast ?? 0.6;

  for (let j = 0; j < size; j += 1) {
    const v = j / size;
    for (let i = 0; i < size; i += 1) {
      const u = i / size;
      // Empenamento dos anéis: o veio real ondula, não é reto.
      const warp = fbm(u * 3, v * 1, 3, 1, seed, 3);
      const ring = 0.5 + 0.5 * Math.sin((u * rings + warp * 1.6) * Math.PI * 2);
      const ringShade = ring ** 1.6;
      // Fibras finas, alongadas no sentido do veio.
      const fibre = fbm(u * 70, v * 3, 70, 3, seed + 31, 2);
      // Poros: riscos escuros curtos e esparsos.
      const poreNoise = tileNoise(u * 180, v * 18, 180, 18, seed + 57);
      const pore = poreNoise > 0.82 ? (poreNoise - 0.82) / 0.18 : 0;
      // Variação suave de tom de uma tábua para a outra.
      const tone = 0.94 + 0.12 * fbm(u * 2, v * 1, 2, 1, seed + 91, 2);

      const shade = clamp01((ringShade * 0.5 + fibre * 0.42 + pore * 0.25) * contrast * 1.25);
      const offset = (j * size + i) * 4;
      data[offset] = mix(base[0], dark[0], shade) * tone;
      data[offset + 1] = mix(base[1], dark[1], shade) * tone;
      data[offset + 2] = mix(base[2], dark[2], shade) * tone;
      data[offset + 3] = 255;
    }
  }
}

/** Laminado liso: quase uniforme, com o micro-relevo de uma chapa texturizada. */
function paintSolid(data: Uint8ClampedArray, size: number, finish: FinishDef, seed: number) {
  const base = hexToRgb(finish.color);
  for (let j = 0; j < size; j += 1) {
    const v = j / size;
    for (let i = 0; i < size; i += 1) {
      const u = i / size;
      const grain = tileNoise(u * 128, v * 128, 128, 128, seed) - 0.5;
      const cloud = fbm(u * 3, v * 3, 3, 3, seed + 5, 2) - 0.5;
      const factor = 1 + grain * 0.035 + cloud * 0.02;
      const offset = (j * size + i) * 4;
      data[offset] = base[0] * factor;
      data[offset + 1] = base[1] * factor;
      data[offset + 2] = base[2] * factor;
      data[offset + 3] = 255;
    }
  }
}

/** Cimento queimado: nuvens grandes e grão fino. */
function paintStone(data: Uint8ClampedArray, size: number, finish: FinishDef, seed: number) {
  const base = hexToRgb(finish.color);
  const dark = hexToRgb(finish.dark ?? finish.color);
  for (let j = 0; j < size; j += 1) {
    const v = j / size;
    for (let i = 0; i < size; i += 1) {
      const u = i / size;
      const cloud = fbm(u * 4, v * 4, 4, 4, seed, 4);
      const speck = tileNoise(u * 200, v * 200, 200, 200, seed + 9);
      const shade = clamp01(cloud * 1.3 - 0.15 + (speck - 0.5) * 0.18);
      const offset = (j * size + i) * 4;
      data[offset] = mix(base[0], dark[0], shade);
      data[offset + 1] = mix(base[1], dark[1], shade);
      data[offset + 2] = mix(base[2], dark[2], shade);
      data[offset + 3] = 255;
    }
  }
}

function seedFor(id: string): number {
  let hash = 7;
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash, 31) + id.charCodeAt(index);
  }
  return hash | 0;
}

/**
 * Desenha o tile do acabamento em um canvas. Devolve `null` quando não há DOM
 * (testes, servidor) ou o acabamento é um espelho, que não tem textura.
 */
export function buildFinishCanvas(finish: FinishDef, size = TILE_PX): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || finish.kind === 'espelho') return null;

  // O laminado liso só precisa do micro-relevo: 256px bastam e geram mais rápido.
  const px = finish.kind === 'liso' ? Math.min(size, 256) : size;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const image = context.createImageData(px, px);
  const seed = seedFor(finish.id);
  if (finish.kind === 'madeira') paintWood(image.data, px, finish, seed);
  else if (finish.kind === 'pedra') paintStone(image.data, px, finish, seed);
  else paintSolid(image.data, px, finish, seed);

  context.putImageData(image, 0, 0);
  return canvas;
}

const swatchCache = new Map<string, string>();

/** Miniatura do acabamento (dataURL) para os seletores de cor. */
export function finishSwatchUrl(finish: FinishDef, size = 56): string {
  const cached = swatchCache.get(`${finish.id}:${size}`);
  if (cached) return cached;

  let url = '';
  if (typeof document !== 'undefined') {
    if (finish.kind === 'espelho') {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (context) {
        const gradient = context.createLinearGradient(0, 0, size, size);
        gradient.addColorStop(0, '#f4f7f8');
        gradient.addColorStop(0.45, '#b9c4c9');
        gradient.addColorStop(0.55, '#e6eced');
        gradient.addColorStop(1, '#9fadb3');
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
        url = canvas.toDataURL('image/png');
      }
    } else {
      const tile = buildFinishCanvas(finish, 256);
      if (tile) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        canvas.getContext('2d')?.drawImage(tile, 0, 0, size, size);
        url = canvas.toDataURL('image/png');
      }
    }
  }
  swatchCache.set(`${finish.id}:${size}`, url);
  return url;
}

// ---------------------------------------------------------------------------
// Pisos
// ---------------------------------------------------------------------------

/** Lado do tile de piso em metros: 8 réguas de 14 cm, ou 2×2 porcelanatos de 60 cm. */
export function floorTileSizeM(kind: FloorKind): number {
  return kind === 'madeira' ? 1.12 : 1.2;
}

function shadeRgb(rgb: [number, number, number], factor: number): [number, number, number] {
  return [rgb[0] * factor, rgb[1] * factor, rgb[2] * factor];
}

/**
 * Tile de piso: régua de madeira com juntas de topo desencontradas, ou
 * porcelanato com rejunte. A cor vem do usuário; o padrão, do tipo de piso.
 */
export function buildFloorCanvas(kind: FloorKind, colorHex: string, size = TILE_PX): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const base = hexToRgb(colorHex);
  const image = context.createImageData(size, size);
  const seed = seedFor(`${kind}:${colorHex}`);

  if (kind === 'madeira') {
    const planks = 8;
    const plankPx = size / planks;
    for (let j = 0; j < size; j += 1) {
      const v = j / size;
      for (let i = 0; i < size; i += 1) {
        const plank = Math.floor(i / plankPx);
        const local = (i - plank * plankPx) / plankPx;
        const joint = hash2(plank, 3, seed) * size;
        const board = plank * 2 + (j >= joint ? 1 : 0);
        const tone = 0.88 + 0.24 * hash2(board, 1, seed);
        const across = local * 5 + board * 0.37;
        const grain = fbm(across, v * 2.2 + board * 0.13, 64, 64, seed + 5, 3);
        const fine = tileNoise(across * 12, v * 60, 4096, 4096, seed + 9);
        // 0,8: a luz do cenário clareia o piso; sem isso a madeira vira bambu.
        let factor = 0.8 * tone * (0.9 + 0.2 * grain + (fine - 0.5) * 0.06);

        // frestas entre réguas e nas juntas de topo
        const edge = Math.min(local, 1 - local) * plankPx;
        if (edge < 1.4) factor *= 0.55;
        else if (edge < 2.4) factor *= 0.85;
        if (Math.abs(j - joint) < 1.4 || j < 1.4) factor *= 0.55;

        const [r, g, b] = shadeRgb(base, factor);
        const offset = (j * size + i) * 4;
        image.data[offset] = r;
        image.data[offset + 1] = g;
        image.data[offset + 2] = b;
        image.data[offset + 3] = 255;
      }
    }
  } else {
    const tiles = 2;
    const tilePx = size / tiles;
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size; i += 1) {
        const tx = Math.floor(i / tilePx);
        const ty = Math.floor(j / tilePx);
        const tone = 0.965 + 0.07 * hash2(tx, ty, seed);
        const cloud = fbm(i / size * 6, j / size * 6, 6, 6, seed + 3, 3);
        const vein = Math.abs(Math.sin((i + j) / size * 9 + cloud * 5)) ** 14;
        let factor = 0.88 * tone * (0.97 + 0.06 * cloud - vein * 0.05);

        const edgeX = Math.min(i - tx * tilePx, (tx + 1) * tilePx - i);
        const edgeY = Math.min(j - ty * tilePx, (ty + 1) * tilePx - j);
        const edge = Math.min(edgeX, edgeY);
        if (edge < 1.6) factor = 0.72; // rejunte

        const [r, g, b] = shadeRgb(base, factor);
        const offset = (j * size + i) * 4;
        image.data[offset] = Math.min(r, 255);
        image.data[offset + 1] = Math.min(g, 255);
        image.data[offset + 2] = Math.min(b, 255);
        image.data[offset + 3] = 255;
      }
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}
