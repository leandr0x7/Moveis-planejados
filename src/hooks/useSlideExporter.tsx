/**
 * Gera as imagens dos slides (foto + móvel achatados em um JPEG).
 *
 * É o que alimenta o PDF e o link do cliente. O truque é renderizar cada
 * ambiente em um canvas fora da tela, um por vez: o cliente recebe imagens
 * prontas e não precisa de WebGL no celular para ver a apresentação.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { AmbienteCanvas } from '../components/three/AmbienteCanvas';
import { RoomCanvas } from '../components/three/RoomCanvas';
import type { Assembly3DResult } from '../lib/assembly3d';
import { SLIDE_WIDTH_PX, composeSlideImage, fitImageToWidth } from '../lib/photo';
import type { AmbienteScene, FurnitureStyle, FurnitureTypeId } from '../types';

export interface CapturedSlide {
  sceneId: string;
  title: string;
  note: string;
  /** JPEG em dataURL, com a foto e o móvel já compostos. */
  imageDataUrl: string;
  widthPx: number;
  heightPx: number;
}

/** Largura do canvas fora da tela. O composer reescala para `SLIDE_WIDTH_PX`. */
const OFFSCREEN_WIDTH_PX = 1200;

/** Cenários 3D são renderizados direto no tamanho final do slide, em 16:9. */
const ROOM_SLIDE_WIDTH_PX = 1600;
const ROOM_SLIDE_HEIGHT_PX = 900;

/** Se o canvas não registrar a captura nesse tempo, seguimos sem travar a UI. */
const REGISTER_TIMEOUT_MS = 4000;

/**
 * Espera o próximo quadro. Com um plano de fundo, o navegador para de disparar
 * `requestAnimationFrame` (aba oculta): o limite de tempo evita a exportação
 * ficar pendurada para sempre.
 */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 150);
  });
}

export interface CaptureOptions {
  /**
   * Renderiza o 3D mesmo quando o ambiente tem imagem de IA em uso. É a base
   * para GERAR (ou regerar) a imagem de IA: sem isso ela partiria dela mesma.
   */
  ignoreAi?: boolean;
}

interface UseSlideExporterParams {
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
}

export function useSlideExporter({ assembly3d, style, furnitureType }: UseSlideExporterParams) {
  const [target, setTarget] = useState<AmbienteScene | null>(null);
  // Base da imagem de IA: cômodo fechado, sem o vazio em volta do cenário.
  const [enclosed, setEnclosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const captureRef = useRef<(() => string) | null>(null);
  const waiterRef = useRef<(() => void) | null>(null);

  const registerCapture = useCallback((capture: (() => string) | null) => {
    captureRef.current = capture;
    if (capture && waiterRef.current) {
      const resolve = waiterRef.current;
      waiterRef.current = null;
      resolve();
    }
  }, []);

  const captureAll = useCallback(
    async (scenes: AmbienteScene[], options?: CaptureOptions): Promise<CapturedSlide[]> => {
      const usable = scenes.filter((scene) => scene.photo || scene.room);
      if (usable.length === 0) return [];

      setBusy(true);
      setEnclosed(Boolean(options?.ignoreAi));
      const captured: CapturedSlide[] = [];

      try {
        for (const scene of usable) {
          // Imagem realista de IA em uso: é ela que vale, sem renderizar o 3D.
          if (scene.aiImage?.use && !options?.ignoreAi) {
            const fitted = await fitImageToWidth(scene.aiImage.url, SLIDE_WIDTH_PX);
            captured.push({
              sceneId: scene.id,
              title: scene.title,
              note: scene.note,
              imageDataUrl: fitted.dataUrl,
              widthPx: fitted.width,
              heightPx: fitted.height,
            });
            continue;
          }

          // O canvas é remontado por ambiente (`key` na cena), então esperar o
          // registro da captura é o sinal confiável de que a cena está no ar.
          await new Promise<void>((resolve) => {
            waiterRef.current = resolve;
            setTarget(scene);
            window.setTimeout(() => {
              if (waiterRef.current === resolve) {
                waiterRef.current = null;
                resolve();
              }
            }, REGISTER_TIMEOUT_MS);
          });

          // Dois quadros para as texturas de sombra ficarem prontas.
          await nextFrame();
          await nextFrame();

          const capture = captureRef.current;
          if (!capture) continue;

          if (scene.room) {
            // O cenário 3D já sai pronto do canvas: não há foto para compor.
            captured.push({
              sceneId: scene.id,
              title: scene.title,
              note: scene.note,
              imageDataUrl: capture(),
              widthPx: ROOM_SLIDE_WIDTH_PX,
              heightPx: ROOM_SLIDE_HEIGHT_PX,
            });
            continue;
          }
          if (!scene.photo) continue;

          const overlay = capture();
          const imageDataUrl = await composeSlideImage(scene.photo.url, overlay, SLIDE_WIDTH_PX);
          const aspect = scene.photo.height_px / Math.max(scene.photo.width_px, 1);

          captured.push({
            sceneId: scene.id,
            title: scene.title,
            note: scene.note,
            imageDataUrl,
            widthPx: SLIDE_WIDTH_PX,
            heightPx: Math.round(SLIDE_WIDTH_PX * aspect),
          });
        }
      } finally {
        setTarget(null);
        setBusy(false);
      }

      return captured;
    },
    [],
  );

  const offscreenWidth = target?.room ? ROOM_SLIDE_WIDTH_PX : OFFSCREEN_WIDTH_PX;
  const offscreenHeight = target?.room
    ? ROOM_SLIDE_HEIGHT_PX
    : target?.photo
      ? Math.round((OFFSCREEN_WIDTH_PX * target.photo.height_px) / Math.max(target.photo.width_px, 1))
      : OFFSCREEN_WIDTH_PX;

  // Fora da tela, mas COM layout: `display: none` desligaria o WebGL.
  const element = useMemo(
    () =>
      target && (target.photo || target.room) ? (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: -20000,
            top: 0,
            width: offscreenWidth,
            height: offscreenHeight,
            pointerEvents: 'none',
          }}
        >
          {target.room ? (
            <RoomCanvas
              key={target.id}
              room={target.room}
              enclosed={enclosed}
              assembly3d={assembly3d}
              style={style}
              furnitureType={furnitureType}
              onRegisterCapture={registerCapture}
            />
          ) : (
            <AmbienteCanvas
              key={target.id}
              scene={target}
              assembly3d={assembly3d}
              style={style}
              furnitureType={furnitureType}
              onRegisterCapture={registerCapture}
            />
          )}
        </div>
      ) : null,
    [target, enclosed, offscreenWidth, offscreenHeight, assembly3d, style, furnitureType, registerCapture],
  );

  return { element, captureAll, busy };
}
