/**
 * Iluminação e pós-processamento de estúdio, compartilhados por todos os
 * canvas 3D (aba do móvel, cenários e slides sobre a foto).
 *
 * O que separa "maquete" de "foto de catálogo" é a luz, mais do que a
 * geometria: um ambiente de softboxes dá reflexo nos puxadores e nas quinas,
 * a oclusão de ambiente escurece os cantos onde a luz não chega, e o tone
 * mapping cinematográfico evita o branco estourado. Nada aqui baixa arquivo:
 * o ambiente é desenhado com `Lightformer`, e funciona offline.
 */
import { Environment, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

export type RenderQuality = 'rascunho' | 'alta';

/**
 * Sombra suave (VSM): a borda esfumaça em vez de serrilhar, como a luz de um
 * softbox de verdade. O PCF do three tem borda dura e está em desuso.
 */
export const SOFT_SHADOWS = 'variance' as const;

/** Softboxes ao redor da cena: chave, preenchimento, contraluz e rebatida do piso. */
export function StudioEnvironment({ intensity = 0.55 }: { intensity?: number }) {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={intensity}>
      <color attach="background" args={['#a9aeb6']} />
      <Lightformer form="rect" intensity={2.4} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      <Lightformer form="rect" intensity={3} position={[-4, 2.5, 4]} target={[0, 1, 0]} scale={[5, 3, 1]} color="#fff3e2" />
      <Lightformer form="rect" intensity={1.4} position={[5, 1.6, 1]} target={[0, 1, 0]} scale={[4, 3, 1]} color="#e6eeff" />
      <Lightformer form="rect" intensity={1.6} position={[0, 3, -5]} target={[0, 1, 0]} scale={[8, 2, 1]} />
      <Lightformer form="rect" intensity={0.6} position={[0, -1, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} color="#f1e7d6" />
    </Environment>
  );
}

interface KeyLightProps {
  /** Distância de referência, em metros: o tamanho da cena. */
  extent: number;
  /** Direção da luz principal. Padrão: de cima, à frente e à esquerda. */
  position?: [number, number, number];
  intensity?: number;
}

/** Luz principal com sombra suave: dá o sentido de volume e "assenta" o móvel no piso. */
export function KeyLight({ extent, position, intensity = 2.6 }: KeyLightProps) {
  const reach = Math.max(extent, 1.5);
  return (
    <>
      <hemisphereLight args={['#ffffff', '#b8b0a2', 0.12]} />
      <directionalLight
        position={position ?? [-reach * 0.5, reach * 1.55, reach * 1.1]}
        intensity={intensity}
        color="#fff4e4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={0.3}
        shadow-camera-far={reach * 6}
        shadow-radius={7}
        shadow-blurSamples={16}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

interface PostFxProps {
  quality: RenderQuality;
  /** Raio da oclusão de ambiente, em metros. */
  aoRadius?: number;
}

/**
 * Oclusão de ambiente + brilho de LED + anti-serrilhado + tone mapping.
 * No modo rascunho não monta nada: o canvas usa o tone mapping do renderer.
 */
export function PostFx({ quality, aoRadius = 0.45 }: PostFxProps) {
  if (quality === 'rascunho') return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={aoRadius} distanceFalloff={1} intensity={2.6} quality="medium" halfRes />
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1} luminanceSmoothing={0.25} />
      <SMAA />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
