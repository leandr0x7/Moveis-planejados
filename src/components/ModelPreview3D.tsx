/**
 * Prévia 3D pequena do modelo escolhido, usada na tela de abertura do projeto.
 *
 * Mostra o móvel COM o acabamento e o puxador escolhidos, antes de o projeto
 * existir. Usa o mesmo `FurnitureModel` do editor: o que aparece aqui é o que
 * o usuário vai ter depois de gerar.
 */
import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import type { Assembly3DResult } from '../lib/assembly3d';
import { MM_TO_M } from '../lib/assembly3d';
import { furnitureLiftM } from '../lib/finishes';
import { FurnitureModel } from './three/FurnitureModel';
import { KeyLight, PostFx, SOFT_SHADOWS, StudioEnvironment } from './three/StudioLighting';
import { getPlainMaterial } from './three/finishMaterials';
import type { FurnitureStyle, FurnitureTypeId } from '../types';

interface ModelPreview3DProps {
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
}

export function ModelPreview3D({ assembly3d, style, furnitureType }: ModelPreview3DProps) {
  const [open, setOpen] = useState(false);
  const { module } = assembly3d;
  const widthM = module.width_mm * MM_TO_M;
  const heightM = module.height_mm * MM_TO_M;
  const depthM = module.depth_mm * MM_TO_M;
  const liftM = furnitureLiftM(style, furnitureType);
  const totalHeight = heightM + liftM;
  const biggest = Math.max(widthM, totalHeight, depthM, 0.3);

  const cameraKey = `${module.width_mm}x${module.height_mm}x${module.depth_mm}:${liftM}`;
  const target = useMemo<[number, number, number]>(() => [0, totalHeight / 2, depthM / 2], [totalHeight, depthM]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#e9ebef]">
      <Canvas
        shadows={SOFT_SHADOWS}
        frameloop="demand"
        dpr={[1, 1.5]}
        flat
        gl={{ antialias: false, alpha: false }}
      >
        <color attach="background" args={['#e9ebef']} />
        <PerspectiveCamera
          key={cameraKey}
          makeDefault
          fov={36}
          near={0.05}
          far={100}
          position={[biggest * 1.05, Math.max(totalHeight * 0.68, Math.min(totalHeight * 1.5, 1.6)), depthM + biggest * 1.55]}
        />
        <OrbitControls
          makeDefault
          target={target}
          enablePan={false}
          enableDamping
          minDistance={biggest * 0.9}
          maxDistance={biggest * 4}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
        <StudioEnvironment />
        <KeyLight extent={biggest * 2.2} />

        <mesh position={[0, (Math.max(totalHeight, 2.2) * 1.4) / 2, -0.012]} receiveShadow material={getPlainMaterial('#e3ded5', 0.95)}>
          <boxGeometry args={[Math.max(widthM * 5, 7), Math.max(totalHeight, 2.2) * 1.4, 0.02]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.001, 2]} receiveShadow material={getPlainMaterial('#d7d1c6', 0.82)}>
          <planeGeometry args={[Math.max(widthM * 5, 7), 8]} />
        </mesh>
        <ContactShadows
          position={[0, 0.002, depthM / 2]}
          scale={Math.max(widthM, depthM) * 4}
          opacity={0.4}
          blur={2.6}
          far={Math.max(totalHeight * 0.5, 0.6)}
          resolution={512}
          color="#1c1914"
        />

        <FurnitureModel
          assembly3d={assembly3d}
          style={style}
          furnitureType={furnitureType}
          open={open ? 1 : 0}
        />
        <PostFx quality="alta" aoRadius={Math.max(biggest * 0.18, 0.3)} />
      </Canvas>

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="absolute bottom-3 left-3 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm hover:bg-white"
      >
        {open ? 'Fechar portas e gavetas' : 'Abrir portas e gavetas'}
      </button>
      <p className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-white/80 px-2.5 py-1 text-[11px] text-slate-500">
        Arraste para girar
      </p>
    </div>
  );
}

export default ModelPreview3D;
