/**
 * Fotos dos ambientes: leitura, redução e composição dos slides.
 *
 * Foto de celular hoje tem 4000px de largura e vários MB. Guardar isso cru
 * estouraria a memória do navegador, o PDF e o upload, sem ganho nenhum de
 * qualidade para uma apresentação — então toda foto é reduzida na entrada.
 */
import type { AmbientePhoto } from '../types';

/** Maior lado que uma foto de ambiente pode ter depois de reduzida. */
export const MAX_PHOTO_EDGE_PX = 1920;

/** Largura do slide composto (foto + móvel) usado no PDF e no link. */
export const SLIDE_WIDTH_PX = 1600;

const JPEG_QUALITY = 0.88;

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Necessário para conseguir desenhar no canvas fotos vindas do Storage.
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível carregar a imagem do ambiente.'));
    image.src = url;
  });
}

function drawToCanvas(
  image: HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.round(width), 1);
  canvas.height = Math.max(Math.round(height), 1);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Navegador sem suporte a canvas 2D.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Lê o arquivo escolhido pelo usuário e devolve a foto já reduzida, junto com
 * as medidas em pixels — que definem o enquadramento (aspecto) da cena 3D.
 */
export async function readPhotoFile(file: File): Promise<AmbientePhoto> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Escolha um arquivo de imagem (JPG ou PNG).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = longestEdge > MAX_PHOTO_EDGE_PX ? MAX_PHOTO_EDGE_PX / longestEdge : 1;
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    const canvas = drawToCanvas(image, width, height);

    return {
      url: canvas.toDataURL('image/jpeg', JPEG_QUALITY),
      width_px: width,
      height_px: height,
      storagePath: null,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Achata a foto e o render do móvel em uma única imagem.
 *
 * É o que garante que o cliente veja exatamente o que foi aprovado: o slide
 * publicado é um JPEG, não uma cena 3D que precisaria ser recalculada no
 * celular dele.
 */
export async function composeSlideImage(
  photoUrl: string,
  overlayUrl: string,
  targetWidthPx = SLIDE_WIDTH_PX,
): Promise<string> {
  const [photo, overlay] = await Promise.all([loadImage(photoUrl), loadImage(overlayUrl)]);
  const aspect = photo.naturalHeight / Math.max(photo.naturalWidth, 1);
  const width = Math.max(Math.round(targetWidthPx), 1);
  const height = Math.max(Math.round(width * aspect), 1);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Navegador sem suporte a canvas 2D.');

  context.drawImage(photo, 0, 0, width, height);
  context.drawImage(overlay, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/**
 * Baixa uma imagem e devolve como dataURL.
 *
 * O jsPDF não aceita URL remota em `addImage` — precisa dos bytes. É o caminho
 * usado quando o cliente baixa o PDF a partir do link publicado, onde as
 * imagens estão no Storage.
 */
export async function urlToDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;

  const response = await fetch(url);
  if (!response.ok) throw new Error('Não foi possível baixar a imagem da apresentação.');
  const blob = await response.blob();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Falha ao ler a imagem baixada.'));
    reader.readAsDataURL(blob);
  });
}

/** Converte um dataURL em Blob, para enviar ao Supabase Storage. */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  if (!base64) throw new Error('Imagem inválida.');
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Reduz uma imagem (dataURL ou URL) para no máximo `maxEdgePx` no maior lado e
 * a devolve como JPEG. Usada antes de enviar à IA: a foto do celular tem
 * milhões de pixels a mais do que o modelo usa, e isso só demora e encarece.
 */
export async function resizeDataUrl(
  source: string,
  maxEdgePx: number,
  quality = 0.88,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const image = await loadImage(source);
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = longest > maxEdgePx ? maxEdgePx / longest : 1;
  const width = Math.max(Math.round(image.naturalWidth * scale), 1);
  const height = Math.max(Math.round(image.naturalHeight * scale), 1);
  const canvas = drawToCanvas(image, width, height);
  return { dataUrl: canvas.toDataURL('image/jpeg', quality), width, height };
}

/**
 * Coloca uma imagem já pronta (a da IA) na largura do slide, mantendo a
 * proporção, e devolve as medidas finais para o slide saber o aspecto.
 */
export async function fitImageToWidth(
  source: string,
  targetWidthPx = SLIDE_WIDTH_PX,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const image = await loadImage(source);
  const width = Math.max(Math.round(targetWidthPx), 1);
  const height = Math.max(Math.round((width * image.naturalHeight) / Math.max(image.naturalWidth, 1)), 1);
  const canvas = drawToCanvas(image, width, height);
  return { dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY), width, height };
}

const SUPPORTED_ASPECTS: { label: string; ratio: number }[] = [
  { label: '16:9', ratio: 16 / 9 },
  { label: '3:2', ratio: 3 / 2 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '5:4', ratio: 5 / 4 },
  { label: '1:1', ratio: 1 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '3:4', ratio: 3 / 4 },
  { label: '2:3', ratio: 2 / 3 },
  { label: '9:16', ratio: 9 / 16 },
];

/** Proporção aceita pela IA mais próxima da imagem de partida. */
export function nearestAspect(width: number, height: number): string {
  const ratio = width / Math.max(height, 1);
  let best = SUPPORTED_ASPECTS[0];
  for (const option of SUPPORTED_ASPECTS) {
    if (Math.abs(option.ratio - ratio) < Math.abs(best.ratio - ratio)) best = option;
  }
  return best.label;
}
