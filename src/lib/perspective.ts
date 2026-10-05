/**
 * Perspectiva — a matemática que faz o móvel "pertencer" à foto.
 *
 * Tratamos a foto como o que ela é: a projeção de uma câmera pinhole. Se a
 * câmera virtual tiver a mesma abertura de lente, a mesma altura e a mesma
 * inclinação da câmera que tirou a foto, um móvel de 2,10m desenhado a 3m de
 * distância aparece exatamente do tamanho que apareceria se estivesse lá.
 *
 * Tudo aqui é puro e determinístico, e entra no `npm run verify`. Nada de
 * "ajustar até ficar bonito" escondido em constante mágica: o único ajuste
 * subjetivo é o usuário arrastar a linha do horizonte, e daí para frente é
 * trigonometria.
 *
 * Convenção da cena (a mesma de `assembly3d.ts`): metros, Y para cima, câmera
 * na origem do plano horizontal olhando para -Z. O móvel fica em Z negativo,
 * à frente da câmera.
 */
import type { CameraCalibration, FloorPlacement, SceneLighting } from '../types';

export const MM_TO_M = 0.001;

export const DEFAULT_CALIBRATION: CameraCalibration = {
  // 55° na vertical corresponde ao enquadramento típico de câmera de celular.
  fovDeg: 55,
  // Altura dos olhos de um adulto segurando o celular.
  heightMm: 1500,
  horizonFraction: 0.5,
};

export const DEFAULT_FLOOR_PLACEMENT: FloorPlacement = {
  offsetXMm: 0,
  distanceMm: 2600,
  rotationYDeg: 0,
};

export const DEFAULT_LIGHTING: SceneLighting = {
  keyIntensity: 1.1,
  ambientIntensity: 0.75,
  keyAzimuthDeg: -35,
  shadowOpacity: 0.4,
};

export const CALIBRATION_LIMITS = {
  FOV_MIN_DEG: 20,
  FOV_MAX_DEG: 100,
  HEIGHT_MIN_MM: 300,
  HEIGHT_MAX_MM: 3000,
  DISTANCE_MIN_MM: 300,
  DISTANCE_MAX_MM: 15000,
} as const;

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

/** Mantém a calibração dentro de valores fisicamente plausíveis. */
export function normalizeCalibration(calibration: CameraCalibration): CameraCalibration {
  return {
    fovDeg: clamp(calibration.fovDeg, CALIBRATION_LIMITS.FOV_MIN_DEG, CALIBRATION_LIMITS.FOV_MAX_DEG),
    heightMm: clamp(
      calibration.heightMm,
      CALIBRATION_LIMITS.HEIGHT_MIN_MM,
      CALIBRATION_LIMITS.HEIGHT_MAX_MM,
    ),
    // O horizonte pode cair fora da foto (em fotos bem inclinadas), então a
    // faixa é maior que 0..1 — mas não infinita, senão a câmera capota.
    horizonFraction: clamp(calibration.horizonFraction, -1.5, 2.5),
  };
}

/** Metade da abertura vertical, em tangente — aparece em toda projeção. */
function tanHalfFov(fovDeg: number): number {
  const fov = clamp(fovDeg, CALIBRATION_LIMITS.FOV_MIN_DEG, CALIBRATION_LIMITS.FOV_MAX_DEG);
  return Math.tan(degToRad(fov) / 2);
}

/**
 * Inclinação da câmera deduzida da linha do horizonte.
 *
 * Numa câmera pinhole, o horizonte (as retas do piso no infinito) projeta em
 * `ndcY = tan(inclinação) / tan(fov/2)`. Como a fração vertical da foto é
 * `0.5 - ndcY/2`, invertendo dá a fórmula abaixo. Resultado em radianos,
 * NEGATIVO quando a câmera olha para baixo.
 */
export function pitchFromHorizon(horizonFraction: number, fovDeg: number): number {
  return Math.atan((2 * horizonFraction - 1) * tanHalfFov(fovDeg));
}

/** Inverso de `pitchFromHorizon`: onde o horizonte aparece dada a inclinação. */
export function horizonFromPitch(pitchRad: number, fovDeg: number): number {
  return 0.5 + Math.tan(pitchRad) / (2 * tanHalfFov(fovDeg));
}

/** Posição da câmera na cena, em metros. Fica no eixo vertical da origem. */
export function cameraPositionM(calibration: CameraCalibration): [number, number, number] {
  return [0, normalizeCalibration(calibration).heightMm * MM_TO_M, 0];
}

/**
 * Transformação do móvel na cena, em metros. O móvel nasce com as costas em
 * z = 0 (ver `toScenePoint`), então empurrá-lo para -distância deixa as costas
 * exatamente a essa distância da câmera — que é como o marceneiro pensa
 * ("o armário fica a 3 metros, encostado naquela parede").
 */
export function furnitureTransformM(placement: FloorPlacement): {
  position: [number, number, number];
  rotationY: number;
} {
  const distance = clamp(
    placement.distanceMm,
    CALIBRATION_LIMITS.DISTANCE_MIN_MM,
    CALIBRATION_LIMITS.DISTANCE_MAX_MM,
  );
  const offsetX = Number.isFinite(placement.offsetXMm) ? placement.offsetXMm : 0;

  return {
    position: [offsetX * MM_TO_M, 0, -distance * MM_TO_M],
    rotationY: degToRad(Number.isFinite(placement.rotationYDeg) ? placement.rotationYDeg : 0),
  };
}

/**
 * Direção do raio que sai da câmera e passa por um ponto da foto.
 * Fração 0..1, com (0,0) no canto superior esquerdo. Não normalizada — o que
 * importa é a direção, e não normalizar mantém a conta exata.
 */
function rayThroughPhoto(
  xFraction: number,
  yFraction: number,
  calibration: CameraCalibration,
  photoAspect: number,
): { x: number; y: number; z: number } {
  const tanHalf = tanHalfFov(calibration.fovDeg);
  const aspect = Number.isFinite(photoAspect) && photoAspect > 0 ? photoAspect : 1;
  const pitch = pitchFromHorizon(calibration.horizonFraction, calibration.fovDeg);

  const ndcX = 2 * xFraction - 1;
  const ndcY = 1 - 2 * yFraction;

  // Espaço da câmera: olhando para -Z.
  const cameraX = ndcX * tanHalf * aspect;
  const cameraY = ndcY * tanHalf;
  const cameraZ = -1;

  // Gira em torno de X pela inclinação da câmera.
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  return {
    x: cameraX,
    y: cameraY * cos - cameraZ * sin,
    z: cameraY * sin + cameraZ * cos,
  };
}

/**
 * Onde, no piso, está o ponto que o usuário clicou na foto.
 *
 * Devolve `null` quando o clique cai acima da linha do horizonte: ali o piso
 * nunca aparece, e qualquer número que devolvêssemos seria invenção.
 */
export function floorPointFromPhoto(
  xFraction: number,
  yFraction: number,
  calibration: CameraCalibration,
  photoAspect: number,
): { offsetXMm: number; distanceMm: number } | null {
  const safe = normalizeCalibration(calibration);
  const ray = rayThroughPhoto(xFraction, yFraction, safe, photoAspect);

  // Só há interseção com o piso se o raio estiver descendo.
  if (ray.y >= -1e-9) return null;

  const t = -(safe.heightMm * MM_TO_M) / ray.y;
  const pointZ = t * ray.z;
  if (pointZ >= 0) return null;

  return {
    offsetXMm: (t * ray.x) / MM_TO_M,
    distanceMm: -pointZ / MM_TO_M,
  };
}

/** Inverso de `floorPointFromPhoto`: onde um ponto do piso aparece na foto. */
export function photoPointFromFloor(
  offsetXMm: number,
  distanceMm: number,
  calibration: CameraCalibration,
  photoAspect: number,
): { xFraction: number; yFraction: number } | null {
  const safe = normalizeCalibration(calibration);
  const tanHalf = tanHalfFov(safe.fovDeg);
  const aspect = Number.isFinite(photoAspect) && photoAspect > 0 ? photoAspect : 1;
  const pitch = pitchFromHorizon(safe.horizonFraction, safe.fovDeg);

  // Vetor da câmera até o ponto, em metros.
  const vx = offsetXMm * MM_TO_M;
  const vy = -safe.heightMm * MM_TO_M;
  const vz = -distanceMm * MM_TO_M;

  // Rotação inversa da inclinação, voltando ao espaço da câmera.
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  const cameraY = vy * cos + vz * sin;
  const cameraZ = -vy * sin + vz * cos;

  // Atrás da câmera não existe projeção.
  if (cameraZ >= -1e-9) return null;

  const ndcX = vx / (-cameraZ * tanHalf * aspect);
  const ndcY = cameraY / (-cameraZ * tanHalf);

  return { xFraction: (ndcX + 1) / 2, yFraction: (1 - ndcY) / 2 };
}

/**
 * Largura aparente, em fração da foto, de um objeto de largura conhecida a uma
 * dada distância. Serve de conferência: se a escala parece errada, é a
 * calibração (lente ou altura) que está fora, não o móvel.
 */
export function apparentWidthFraction(
  widthMm: number,
  distanceMm: number,
  calibration: CameraCalibration,
  photoAspect: number,
): number {
  const safe = normalizeCalibration(calibration);
  const aspect = Number.isFinite(photoAspect) && photoAspect > 0 ? photoAspect : 1;
  const distance = Math.max(distanceMm, 1);
  const halfWidthAtDistance = 2 * distance * tanHalfFov(safe.fovDeg) * aspect;
  return widthMm / halfWidthAtDistance;
}

/** Posição da luz principal na cena, em metros, a partir do azimute. */
export function keyLightPositionM(
  lighting: SceneLighting,
  distanceMm: number,
  heightMm: number,
): [number, number, number] {
  const azimuth = degToRad(Number.isFinite(lighting.keyAzimuthDeg) ? lighting.keyAzimuthDeg : 0);
  const radius = Math.max(distanceMm, 1000) * MM_TO_M;
  return [
    Math.sin(azimuth) * radius,
    Math.max(heightMm * MM_TO_M * 1.6, 2),
    -Math.max(distanceMm, 1000) * MM_TO_M + Math.cos(azimuth) * radius,
  ];
}
