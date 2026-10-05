// Prompts da imagem realista. Ficam NO SERVIDOR de propósito: o navegador só
// manda campos estruturados (modo, estilo, descrição do móvel). Se o texto
// livre viesse do cliente, qualquer conta poderia usar a cota de IA para
// gerar imagens que nada têm a ver com móveis.
//
// Sem APIs do Deno aqui: o arquivo também é importado pelos testes locais.

export type RenderMode = 'cena' | 'foto' | 'desenho';
export type RenderStyle = 'claro' | 'aconchegante' | 'sofisticado' | 'escandinavo';

export const RENDER_MODES: RenderMode[] = ['cena', 'foto', 'desenho'];
export const RENDER_STYLES: RenderStyle[] = ['claro', 'aconchegante', 'sofisticado', 'escandinavo'];
export const ASPECTS = ['16:9', '4:3', '3:2', '1:1', '3:4', '2:3', '9:16', '4:5', '5:4'] as const;
export type Aspect = (typeof ASPECTS)[number];

const STYLE_TEXT: Record<RenderStyle, string> = {
  claro:
    'bright and airy, neutral light palette, soft diffused daylight from a window, clean and contemporary',
  aconchegante:
    'warm and cozy, golden soft light, natural textures such as linen, wool and light wood, inviting atmosphere',
  sofisticado:
    'elegant and refined, premium materials, subtle warm accent lighting, rich but restrained palette, upscale interior',
  escandinavo:
    'scandinavian minimalism, light woods, white walls, a few carefully chosen decor items, calm and uncluttered',
};

const ROOM_TEXT: Record<string, string> = {
  sala: 'living room',
  cozinha: 'kitchen',
  quarto: 'bedroom',
  escritorio: 'home office',
  banheiro: 'bathroom',
};

export interface PromptInput {
  mode: RenderMode;
  style: RenderStyle;
  /** Descrição do móvel: tipo, acabamentos, puxadores e medidas. */
  furniture: string;
  /** `sala`, `cozinha`, `quarto`, `escritorio` ou vazio. */
  room: string;
  /** Observação livre do usuário (já saneada e curta). */
  note: string;
}

const FOOTER =
  'Output a single photorealistic image. No people, no text, no logos, no watermarks, no borders.';

export function buildPrompt(input: PromptInput): string {
  const room = ROOM_TEXT[input.room] ?? 'room';
  const style = STYLE_TEXT[input.style];
  const note = input.note ? ` Extra request from the designer: ${input.note}.` : '';

  const keepFurniture =
    `The custom-built furniture piece must stay EXACTLY as designed: same proportions and dimensions, ` +
    `same number and layout of doors, drawers and shelves, same handles, colors and finishes. ` +
    `Do not add, remove, resize or restyle any part of it, and do not invent extra open shelves, niches, ` +
    `cubbies, panels or moldings that are not in the render, and do not add other cabinets or furniture that ` +
    `copy its finish. Furniture spec: ${input.furniture}.`;

  if (input.mode === 'cena') {
    return (
      `You are a professional interior visualization artist. The attached image is a plain 3D render of a ${room} ` +
      `containing a custom-built planned furniture piece. Recreate it as a PHOTOREALISTIC interior photograph. ` +
      `Keep the exact camera angle, framing, room layout, wall and floor colors, and the position of every object. ` +
      `${keepFurniture} If doors or drawers are open, keep them open. ` +
      `Upgrade the realism: real materials (wood grain, matte lacquer, brushed metal), natural window light with soft ` +
      `shadows, gentle reflections, ambient occlusion, subtle depth of field, and tasteful decor that does not hide ` +
      `the furniture. Style: ${style}.${note} ${FOOTER}`
    );
  }

  if (input.mode === 'foto') {
    return (
      `The attached image is a real photo of a ${room} with a custom-built planned furniture piece digitally ` +
      `placed into it. Make the composite photographically seamless: match the lighting, color temperature, ` +
      `perspective and shadows of the room, add realistic contact shadows and subtle reflections, and blend the ` +
      `edges. Keep everything else in the photo unchanged: walls, floor, objects, camera angle and framing. ` +
      `${keepFurniture} Style adjustments must stay subtle and true to the original photo.${note} ${FOOTER}`
    );
  }

  return (
    `The attached image is a photo (or a hand sketch) of a ${room}. Show how this space would look after ` +
    `installing the custom-built planned furniture described below, as a PHOTOREALISTIC interior photograph. ` +
    `Keep the room's architecture, camera angle, walls, floor, windows and doors. Place the furniture where it ` +
    `makes the most sense (against a free wall) at its real scale relative to the room. ` +
    `${keepFurniture} Style: ${style}.${note} ${FOOTER}`
  );
}

/** Limpa a observação do usuário: sem quebras, sem controle, curta. */
export function sanitizeNote(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}
