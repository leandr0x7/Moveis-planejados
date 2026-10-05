/**
 * Materiais do three.js para cada acabamento e cor de puxador.
 *
 * Ficam em cache no módulo: o mesmo "Carvalho" é usado por todas as peças (e
 * por todos os canvas — editor, slide, exportação), então a textura é gerada
 * uma vez só. Materiais e texturas compartilhados nunca são descartados pelo
 * R3F, porque ele só descarta o que criou; eles vivem enquanto a página viver.
 */
import { CanvasTexture, MeshPhysicalMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { HANDLE_COLORS, getFinish, isHexColor } from '../../lib/finishes';
import { buildFinishCanvas, buildFloorCanvas } from '../../lib/proceduralTextures';
import type { FloorKind, HandleColor } from '../../types';

const finishCache = new Map<string, MeshPhysicalMaterial>();
const handleCache = new Map<string, MeshPhysicalMaterial>();

/**
 * @param variant `fundo` escurece um pouco o material: o painel de fundo fica
 *                na sombra da caixa e costuma ser de MDF mais fino e cru.
 */
export function getFinishMaterial(finishId: string, variant: 'normal' | 'fundo' = 'normal'): MeshPhysicalMaterial {
  const key = `${finishId}:${variant}`;
  const cached = finishCache.get(key);
  if (cached) return cached;

  const finish = getFinish(finishId);
  let material: MeshPhysicalMaterial;

  if (finish.kind === 'espelho') {
    material = new MeshPhysicalMaterial({
      color: finish.color,
      metalness: 1,
      roughness: 0.04,
      envMapIntensity: 1.6,
    });
  } else {
    const canvas = buildFinishCanvas(finish);
    let map: CanvasTexture | null = null;
    if (canvas) {
      map = new CanvasTexture(canvas);
      map.wrapS = RepeatWrapping;
      map.wrapT = RepeatWrapping;
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
    }
    material = new MeshPhysicalMaterial({
      color: variant === 'fundo' ? '#cfcfcf' : '#ffffff',
      map,
      roughness: finish.roughness,
      metalness: 0,
      clearcoat: finish.clearcoat ?? 0,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.85,
    });
    if (!map) material.color.set(finish.color);
  }

  finishCache.set(key, material);
  return material;
}

export function getHandleMaterial(color: HandleColor): MeshPhysicalMaterial {
  const cached = handleCache.get(color);
  if (cached) return cached;

  const def = HANDLE_COLORS.find((item) => item.id === color) ?? (isHexColor(color) ? { color } : HANDLE_COLORS[0]);
  const isWhite = color === 'branco';
  const isBlack = color === 'preto';
  const material = new MeshPhysicalMaterial({
    color: def.color,
    metalness: isWhite ? 0.05 : isBlack ? 0.55 : 1,
    roughness: isWhite ? 0.45 : isBlack ? 0.38 : 0.22,
    envMapIntensity: 1.3,
  });
  handleCache.set(color, material);
  return material;
}

const floorCache = new Map<string, MeshPhysicalMaterial>();

/** Piso de madeira ou porcelanato, na cor escolhida. A escala vem das UVs do piso. */
export function getFloorMaterial(kind: FloorKind, color: string): MeshPhysicalMaterial {
  const key = `${kind}:${color}`;
  const cached = floorCache.get(key);
  if (cached) return cached;

  const canvas = buildFloorCanvas(kind, color);
  let map: CanvasTexture | null = null;
  if (canvas) {
    map = new CanvasTexture(canvas);
    map.wrapS = RepeatWrapping;
    map.wrapT = RepeatWrapping;
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
  }
  const material = new MeshPhysicalMaterial({
    color: map ? '#ffffff' : color,
    map,
    roughness: kind === 'madeira' ? 0.58 : 0.22,
    clearcoat: kind === 'madeira' ? 0.12 : 0.45,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.8,
  });
  floorCache.set(key, material);
  return material;
}

const plainCache = new Map<string, MeshPhysicalMaterial>();

/** Material liso simples (rodapé, varão, vidro…), com cache por cor e brilho. */
export function getPlainMaterial(color: string, roughness = 0.6, metalness = 0): MeshPhysicalMaterial {
  const key = `${color}:${roughness}:${metalness}`;
  const cached = plainCache.get(key);
  if (cached) return cached;
  const material = new MeshPhysicalMaterial({ color, roughness, metalness, envMapIntensity: 0.9 });
  plainCache.set(key, material);
  return material;
}

let ledMaterial: MeshPhysicalMaterial | null = null;

/** Fita de LED: emissiva acima de 1 para o bloom fazer o brilho. */
export function getLedMaterial(): MeshPhysicalMaterial {
  if (!ledMaterial) {
    ledMaterial = new MeshPhysicalMaterial({
      color: '#fff1d0',
      emissive: '#ffd58a',
      emissiveIntensity: 5,
      roughness: 0.4,
      toneMapped: false,
    });
  }
  return ledMaterial;
}
